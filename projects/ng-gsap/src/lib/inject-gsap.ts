import type { ElementRef, Signal } from '@angular/core';
import {
  DestroyRef,
  Injector,
  NgZone,
  afterRenderEffect,
  assertInInjectionContext,
  inject,
  isSignal,
  signal,
  untracked,
} from '@angular/core';
import { gsap } from 'gsap';
import { runGuarded } from './internal/run-guarded';
import { stopInPlace } from './internal/stop-in-place';

export type GsapScopeElement = ElementRef<Element> | Element;
export type GsapScope = GsapScopeElement | Signal<GsapScopeElement | undefined | null> | undefined;

export interface InjectGsapOptions {
  /**
   * Element — or a signal of one, e.g. from `viewChild()` — that scopes every
   * selector string used inside the callback, so `'.box'` only ever matches
   * inside this component.
   *
   * A signal that hasn't resolved yet (an optional `viewChild()` inside an
   * `@if`, say) makes the callback wait: it runs as soon as the element exists
   * rather than running unscoped against the whole document.
   */
  scope?: GsapScope;
  /**
   * What happens to the previous run's animations when a signal changes.
   *
   * - `true` (default): they are reverted, so every run starts from the original
   *   styles. Right for anything that plays from the start, like an entrance.
   * - `false`: they stop where they are, so `gsap.to()` carries on from there. Right
   *   for anything that follows state, like a panel that opens and closes.
   *
   * Either way, everything goes back to its original state on destroy.
   */
  revertOnUpdate?: boolean;
  /** Required only when calling outside an injection context. */
  injector?: Injector;
}

export interface GsapHandle {
  /**
   * The `gsap.Context` currently backing the callback, or `undefined` before the
   * first render and after destroy. For imperative escape hatches; you rarely
   * need it.
   */
  readonly context: Signal<gsap.Context | undefined>;
  /**
   * Wraps a function created outside the reactive callback — a `(click)`
   * handler, a timer, a subscription — so the tweens it creates join the same
   * context and get reverted with everything else.
   *
   * Only needed for functions that *create animations*. Plain signal writes
   * don't need it: the callback re-runs and cleans up after itself anyway.
   */
  contextSafe<Args extends unknown[], R>(fn: (...args: Args) => R): (...args: Args) => R;
}

function resolveScope(scope: GsapScope): Element | undefined {
  const value = isSignal(scope) ? scope() : scope;
  if (!value) {
    return undefined;
  }
  return value instanceof Element ? value : value.nativeElement;
}

/**
 * Runs `callback` inside a `gsap.context()` wired to Angular's reactivity.
 *
 * **Every signal you read inside the callback becomes a live dependency.** Read
 * one, and the callback re-runs whenever it changes — there is no dependency
 * list to declare, and therefore none to forget. Everything the callback creates
 * belongs to a context that is reverted before each re-run and again on destroy,
 * so there is no teardown to write either.
 *
 * That covers tweens, timelines, ScrollTrigger, Observer, Draggable and SplitText.
 * gsap doesn't track `gsap.ticker` callbacks or your own event listeners: return a
 * function from the callback to remove those. It runs at the same moments, before
 * each re-run and on destroy.
 *
 * It runs in the `write` phase of the render lifecycle, which means the DOM is
 * already laid out, nothing thrashes layout, and the whole thing no-ops during
 * server-side rendering without an `isPlatformBrowser` check in sight.
 *
 * Reverting before every re-run is deliberate: a change re-animates from a
 * clean slate instead of layering new tweens over old ones. For something that
 * follows state, such as a panel that opens and closes, pass
 * `revertOnUpdate: false`: the previous animations stop where they are, and
 * `gsap.to()` carries on from there.
 *
 * @example
 * private list = viewChild.required<ElementRef>('list');
 * protected cards = signal(['One', 'Two', 'Three']);
 *
 * private anim = injectGSAP(() => {
 *   this.cards(); // read here, so this re-runs whenever it changes
 *   gsap.from('.card', { y: 24, autoAlpha: 0, stagger: 0.05 });
 * }, { scope: this.list });
 *
 * @example
 * protected open = signal(false);
 *
 * private anim = injectGSAP(
 *   () => gsap.to('.panel', { x: this.open() ? 220 : 0 }),
 *   { scope: this.host, revertOnUpdate: false },
 * );
 */
export function injectGSAP(
  callback: (context: gsap.Context) => void,
  options: InjectGsapOptions = {},
): GsapHandle {
  if (!options.injector) {
    assertInInjectionContext(injectGSAP);
  }
  const injector = options.injector ?? inject(Injector);

  const zone = injector.get(NgZone);

  const revertOnUpdate = options.revertOnUpdate ?? true;

  let activeContext: gsap.Context | undefined;
  let activeScope: Element | undefined;
  const context = signal<gsap.Context | undefined>(undefined);

  const dispose = () => {
    activeContext?.revert();
    activeContext = undefined;
    context.set(undefined);
  };

  if (!revertOnUpdate) {
    injector.get(DestroyRef).onDestroy(dispose);
  }

  afterRenderEffect(
    {
      write: (onCleanup) => {
        const scope = resolveScope(options.scope);
        // An unresolved scope signal would leave every selector matching the
        // whole document. Reading it above made it a dependency, so this simply
        // runs once the element exists.
        const waiting = isSignal(options.scope) && !scope;

        // Only still set with `revertOnUpdate: false`. Untracked, because this calls
        // the function returned from the previous run, and whatever that reads is
        // not a dependency.
        const previous = activeContext;
        if (previous) {
          untracked(() => (waiting || scope !== activeScope ? dispose() : stopInPlace(previous)));
        }
        if (waiting) {
          return;
        }

        // Created empty and filled afterwards, so that a callback that throws
        // halfway still leaves us holding the context to revert.
        const ctx = activeContext ?? gsap.context(() => undefined, scope);
        try {
          runGuarded(
            // Whatever the callback returns goes back to gsap, which keeps a
            // returned function and calls it on revert.
            (guarded) => ctx.add(guarded),
            () => callback(ctx) as unknown,
          );
        } catch (error) {
          activeContext = ctx;
          untracked(dispose);
          throw error;
        }
        activeContext = ctx;
        activeScope = scope;
        context.set(ctx);

        if (revertOnUpdate) {
          onCleanup(dispose);
        }
      },
    },
    { injector },
  );

  return {
    context: context.asReadonly(),
    contextSafe:
      <Args extends unknown[], R>(fn: (...args: Args) => R) =>
      (...args: Args): R => {
        // gsap's ticker falls asleep when idle, and its requestAnimationFrame loop
        // belongs to whichever zone wakes it. Woken by a tween created in a
        // zone.js event handler, it would trigger change detection every frame.
        // Only the loop moves out; `fn` stays in the zone, so anything it does
        // still updates the view.
        if (NgZone.isInAngularZone()) {
          zone.runOutsideAngular(() => gsap.ticker.wake());
        }

        const context = activeContext;
        if (!context) {
          return fn(...args);
        }
        return runGuarded(
          // The result belongs to the caller. Not returning it to gsap keeps a
          // returned function from being mistaken for a cleanup.
          (guarded) => context.add(() => void guarded()),
          () => fn(...args),
        );
      },
  };
}
