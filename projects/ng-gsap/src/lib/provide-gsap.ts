import type { EnvironmentProviders } from '@angular/core';
import {
  DestroyRef,
  InjectionToken,
  NgZone,
  inject,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from '@angular/core';
import { gsap } from 'gsap';
import { holdEndlessLoops } from './internal/hold-endless-loops';
import { setSpeed } from './internal/set-speed';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// Rather than cancelling animations outright (which strands elements on their
// `from` values), reduced motion runs the global timeline fast enough that every
// tween lands on its end state within a frame. Callbacks and ScrollTrigger
// scrubs keep working; only the perceived motion goes away. Endless loops have no
// end state to land on, so those are held at rest instead.
const REDUCED_MOTION_TIME_SCALE = 100;

/** A reusable animation, as accepted by `gsap.registerEffect()`. */
export interface GsapEffect {
  /** Call it as `gsap.effects.<name>(targets, config)`. */
  name: string;
  // `any`, because each effect narrows `targets` and `config` to its own shape.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  effect: (targets: any, config: any) => gsap.core.Animation;
  /** Merged under the config passed at each call. */
  defaults?: Record<string, unknown>;
  /** Also adds the effect as a method on every timeline. */
  extendTimeline?: boolean;
}

export interface GsapConfig {
  /** Plugins to register once, app-wide (e.g. ScrollTrigger, Flip, SplitText). */
  plugins?: object[];
  /** Applied via `gsap.defaults()` so every tween and timeline inherits them. */
  defaults?: gsap.TweenVars;
  /** Applied via `gsap.config()`, e.g. `{ nullTargetWarn: false }`. */
  config?: gsap.GSAPConfig;
  /** Registered via `gsap.registerEffect()`, once, app-wide. */
  effects?: GsapEffect[];
  /**
   * While the OS reports `prefers-reduced-motion: reduce`, animations jump to
   * their end state and endless loops (`repeat: -1`) don't play. Everything plays
   * normally again if the user changes that setting mid-session. Off by default so
   * it stays an explicit choice.
   */
  respectReducedMotion?: boolean;
}

export const GSAP_CONFIG = new InjectionToken<GsapConfig>('ng-gsap.config');

function watchReducedMotion(): void {
  // No matchMedia on the server or under jsdom — nothing to honour there.
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return;
  }

  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  let releaseLoops: (() => void) | undefined;

  const apply = (reduced: boolean) => {
    // Changing the speed clamps gsap's clock to the end of its last animation. While
    // every loop is held that is long past, and the clock would jump back. So let the
    // loops go first, and ask for the duration, which older versions don't refresh.
    releaseLoops?.();
    gsap.globalTimeline.totalDuration();
    setSpeed(gsap.globalTimeline, reduced ? REDUCED_MOTION_TIME_SCALE : 1);
    releaseLoops = reduced ? holdEndlessLoops() : undefined;
  };
  const sync = () => apply(query.matches);

  // Outside the zone, because this can wake gsap's ticker, and a ticker woken inside
  // it triggers change detection on every frame.
  inject(NgZone).runOutsideAngular(() => {
    sync();
    query.addEventListener('change', sync);
  });

  inject(DestroyRef).onDestroy(() => {
    query.removeEventListener('change', sync);
    apply(false);
  });
}

/**
 * App-wide GSAP setup: registers plugins and effects, and applies config and
 * default tween vars once, at bootstrap. Only pass the plugins you actually use so
 * the rest stay tree-shaken out of your bundle.
 *
 * @example
 * providers: [
 *   provideGsap({
 *     plugins: [ScrollTrigger],
 *     defaults: { ease: 'power2.out', duration: 0.6 },
 *     respectReducedMotion: true,
 *   }),
 * ]
 */
export function provideGsap(options: GsapConfig = {}): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: GSAP_CONFIG, useValue: options },
    provideEnvironmentInitializer(() => {
      const { plugins, config, defaults, effects, respectReducedMotion } = inject(GSAP_CONFIG);

      if (plugins?.length) {
        gsap.registerPlugin(...plugins);
      }
      if (config) {
        gsap.config(config);
      }
      if (defaults) {
        gsap.defaults(defaults);
      }
      effects?.forEach((effect) => gsap.registerEffect(effect));
      if (respectReducedMotion) {
        watchReducedMotion();
      }
    }),
  ]);
}
