import {
  DestroyRef,
  ElementRef,
  EnvironmentInjector,
  Injector,
  assertInInjectionContext,
  effect,
  inject,
  isSignal,
  signal,
  untracked,
} from '@angular/core';
import type { CreateEffectOptions } from '@angular/core';
import { gsap } from 'gsap';
import { Flip } from 'gsap/Flip';
import type { GsapScope } from 'ng-gsap';
import { injectGSAP } from 'ng-gsap';

/** Animates `elements` in or out. Return the tween or timeline. */
export type FlipAnimation = (elements: Element[]) => gsap.core.Animation;

/** Everything `Flip.from()` takes, such as `duration`, `ease`, `stagger` or `scale`, and: */
export interface InjectFlipOptions extends Flip.FromToVars {
  /**
   * Animates elements that are new since the last change. Fades them in by default,
   * and scales them up too with `scale: true`; `false` shows them at once.
   */
  enter?: FlipAnimation | false;
  /**
   * Animates elements that are gone since the last change, then removes them. Fades
   * them out by default, and scales them down too with `scale: true`; `false` removes
   * them at once.
   *
   * These are the original elements, so images, canvas contents and typed input
   * survive. They are taken out of the layout and made `inert` in the meantime.
   */
  leave?: FlipAnimation | false;
  /**
   * Where to look for the selector. Defaults to the component's own element.
   *
   * A `viewChild()` signal that hasn't resolved yet makes it wait, as in `injectGSAP`.
   */
  scope?: GsapScope;
  /** Required only when calling outside an injection context. */
  injector?: Injector;
  /** Decided by the selector. */
  targets?: never;
  /** Use `enter`. */
  onEnter?: never;
  /** Use `leave`. */
  onLeave?: never;
}

type StyledElement = HTMLElement | SVGElement;

/** The page as it was just before Angular changed it. */
interface Snapshot {
  readonly root: ParentNode;
  readonly state: Flip.FlipState;
  readonly styles: { readonly element: Element; readonly parent: ParentNode }[];
}

/** Elements that Angular has removed, and that are back in the page to animate out. */
interface Exit {
  readonly items: ExitItem[];
  readonly styles: Element[];
  context?: gsap.Context;
}

interface ExitItem {
  readonly element: StyledElement;
  /** Sits before the element for as long as it is ours to remove. */
  readonly marker: Comment;
  readonly attributes: (readonly [name: string, value: string | null])[];
}

const EXIT_ATTRIBUTES = ['style', 'inert', 'aria-hidden'];

function resolveRoot(scope: GsapScope): ParentNode | undefined {
  if (!scope) {
    return document;
  }
  const value = isSignal(scope) ? scope() : scope;
  return value instanceof Element ? value : value?.nativeElement;
}

function stylesIn(root: ParentNode): Snapshot['styles'] {
  const tags = (root.getRootNode() as ParentNode).querySelectorAll('style, link[rel="stylesheet"]');
  return Array.from(tags, (element) => ({ element, parent: element.parentNode as ParentNode }));
}

/**
 * Angular drops a component's styles along with its last instance, which would leave
 * the elements on their way out unstyled. Returns the ones it had to put back.
 */
function restoreStyles(styles: Snapshot['styles']): Element[] {
  const restored: Element[] = [];
  let next: Element | null = null;

  // Backwards, so that each one finds its old neighbour: the order decides which rule wins.
  for (const { element, parent } of [...styles].reverse()) {
    if (!element.isConnected) {
      parent.insertBefore(element, next?.parentNode === parent ? next : null);
      restored.push(element);
    }
    next = element;
  }
  return restored;
}

function finishExit(exit: Exit): void {
  exit.context?.revert();
  for (const { element, marker, attributes } of exit.items) {
    if (isLeaving({ element, marker })) {
      element.remove();
    } else {
      // Angular has put it back into the page, so hand it over the way it was.
      for (const [name, value] of attributes) {
        if (value === null) {
          element.removeAttribute(name);
        } else {
          element.setAttribute(name, value);
        }
      }
      // The transform gsap remembers is the one from the exit.
      element._gsap['uncache'] = true;
    }
    marker.remove();
  }
  exit.styles.forEach((style) => style.remove());
}

/**
 * Whether the element is still where the exit put it, at the end of its parent. Angular
 * would put it back further up, in front of an anchor of its own.
 *
 * Not simply `previousSibling`: to measure an element without a size, gsap takes it out
 * of the page for a moment, and other nodes can end up in between.
 */
function isLeaving({ element, marker }: Pick<ExitItem, 'element' | 'marker'>): boolean {
  return (
    element.parentNode === marker.parentNode &&
    !!(marker.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)
  );
}

/**
 * gsap saves the first write of a new tween for its next tick. When Angular renders in
 * an animation frame that tick can be a frame away, and a new element would show for
 * that long before it starts to fade in. Seeking anything makes gsap catch up.
 */
function renderNow(): void {
  gsap.timeline({ paused: true }).totalTime(0);
}

/**
 * Moves elements smoothly to their new place whenever a signal changes the layout,
 * with GSAP's Flip plugin. New elements fade in and removed ones fade out.
 *
 * `signals` reads whatever changes the layout. When one of those changes, the elements
 * matching `selector` are measured before Angular updates the page, and animated from
 * there afterwards. Another change halfway carries on from wherever they are.
 *
 * Nothing animates on the first render: use `injectGSAP` for an entrance. Flip is
 * registered for you, everything is cleaned up on destroy, and nothing runs on the
 * server.
 *
 * @example
 * protected cards = signal(['One', 'Two', 'Three']);
 *
 * constructor() {
 *   injectFlip('.card', () => this.cards(), { duration: 0.5 });
 * }
 *
 * @example
 * injectFlip('.card', () => [this.cards(), this.large()], {
 *   enter: (cards) => gsap.from(cards, { autoAlpha: 0, y: 20 }),
 *   leave: false,
 * });
 */
export function injectFlip(
  selector: string,
  signals: () => unknown,
  options: InjectFlipOptions = {},
): void {
  if (!options.injector) {
    assertInInjectionContext(injectFlip);
  }
  const { enter, leave, scope: ownScope, injector: ownInjector, ...flipVars } = options;
  const injector = ownInjector ?? inject(Injector);
  const scope = ownScope ?? injector.get(ElementRef, undefined, { optional: true }) ?? undefined;

  const { duration, ease } = flipVars;
  const fade: gsap.TweenVars = {
    opacity: 0,
    // Otherwise Flip animates the real width and height, and interrupting an element
    // that is still scaling in would push its neighbours around.
    ...(flipVars.scale && { scale: 0.8 }),
    // gsap takes an explicit `undefined` at its word, instead of using its default.
    ...(duration !== undefined && { duration }),
    ...(ease !== undefined && { ease }),
  };
  const animateIn = enter ?? ((elements) => gsap.from(elements, { ...fade }));
  const animateOut = leave ?? ((elements) => gsap.to(elements, { ...fade }));

  // Opacity too, so that a fade that gets interrupted carries on from where it was.
  const props = flipVars.props ? `${flipVars.props},opacity` : 'opacity';

  const rendered = signal(false);
  const exits = new Set<Exit>();
  let before: Snapshot | undefined;

  const finish = (exit: Exit) => {
    exits.delete(exit);
    finishExit(exit);
  };

  const findTargets = (root: ParentNode): Element[] => {
    const leaving = [...exits].flatMap((exit) => exit.items);
    return Array.from(root.querySelectorAll(selector)).filter(
      (target) => !leaving.some(({ element }) => element.contains(target)),
    );
  };

  const measure = () => {
    const root = resolveRoot(scope);
    // Whoever measures first saw the page before anything moved.
    if (root && !before) {
      before = {
        root,
        state: Flip.getState(findTargets(root), { props, simple: flipVars.simple }),
        styles: animateOut ? stylesIn(root) : [],
      };
    }
  };

  /** Measures on every change. Runs before Angular updates the views below `options.injector`. */
  const watch = (effectOptions: CreateEffectOptions) => {
    let subscribed = false;
    return effect(() => {
      // Not before the first render: a required input would throw, and there is
      // nothing to measure. This also keeps it from ever running on the server.
      if (!rendered()) {
        return;
      }
      signals();
      // The first run only subscribes. Measured now, the layout would be out of date
      // by the time something changes.
      if (subscribed) {
        untracked(measure);
      }
      subscribed = true;
    }, effectOptions);
  };

  const animateExit = (states: Flip.ElementState[], { root, state, styles }: Snapshot) => {
    const exit: Exit = { items: [], styles: restoreStyles(styles) };
    exits.add(exit);
    let failure: { error: unknown } | undefined;

    exit.context = gsap.context(() => {
      // gsap doesn't survive an exception in here: see `runGuarded` in ng-gsap.
      try {
        for (const { element, parent } of states as (Flip.ElementState & {
          element: StyledElement;
        })[]) {
          const marker = document.createComment('');
          exit.items.push({
            element,
            marker,
            attributes: EXIT_ATTRIBUTES.map((name) => [name, element.getAttribute(name)]),
          });
          // Last, where it shifts no `:nth-child()` and paints where it used to.
          parent?.append(marker, element);
          // A CSS entrance would start again, now that the element is back.
          element.style.animation = 'none';
          Flip.fit(element, state, { absolute: true, props, simple: flipVars.simple });
          element.setAttribute('inert', '');
          element.setAttribute('aria-hidden', 'true');
        }
        gsap
          .timeline({ onComplete: () => finish(exit) })
          .add((animateOut as FlipAnimation)(states.map(({ element }) => element)), 0);
      } catch (error) {
        failure = { error };
      }
    }, root);

    if (failure) {
      finish(exit);
      throw failure.error;
    }
  };

  const animateRemoved = (context: gsap.Context, snapshot: Snapshot, targets: Element[]) => {
    const ids = new Set(targets.map((target) => target.getAttribute('data-flip-id')));
    const gone = snapshot.state.elementStates.filter(
      ({ element, parent, bounds, id }) =>
        !element.isConnected &&
        parent?.isConnected &&
        bounds.width &&
        bounds.height &&
        // Another element carries on under its id, so Flip morphs into that one.
        !ids.has(id),
    );
    if (gone.length) {
      // Out of `context`, which is reverted on the next change. An exit runs its course.
      context.ignore(() => animateExit(gone, snapshot));
    }
  };

  const animate = (context: gsap.Context, snapshot: Snapshot) => {
    exits.forEach((exit) => exit.items.every(isLeaving) || finish(exit));

    const targets = findTargets(snapshot.root);
    Flip.from(snapshot.state, {
      ...flipVars,
      props,
      targets,
      onEnter: animateIn ? (elements) => animateIn(elements) : undefined,
    });
    if (animateOut) {
      animateRemoved(context, snapshot, targets);
    }
    renderNow();
  };

  injectGSAP(
    (context) => {
      signals();
      untracked(() => {
        if (!rendered()) {
          gsap.registerPlugin(Flip);
          rendered.set(true);
        }
        const snapshot = before;
        before = undefined;
        if (snapshot && snapshot.root === resolveRoot(scope)) {
          animate(context, snapshot);
        }
      });
    },
    { scope, injector },
  );

  // Twice, because neither sees everything. An effect outside of any component runs
  // before all of them, so also before a parent that moves this one. But a signal
  // that comes from an input only changes later on, while that parent updates.
  const early = watch({ injector: injector.get(EnvironmentInjector), manualCleanup: true });
  watch({ injector });

  injector.get(DestroyRef).onDestroy(() => {
    early.destroy();
    exits.forEach(finish);
  });
}
