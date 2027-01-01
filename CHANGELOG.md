# Changelog

All notable changes to `ng-gsap` are documented here. This project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

From 1.0.0 the public API is stable: no breaking change to any documented export lands outside a major
release. That covers every entry point — `ng-gsap`, `ng-gsap/flip`, `ng-gsap/router`,
`ng-gsap/scroll-trigger` and `ng-gsap/testing` — and the exported tokens and types.

## [1.2.0] — Unreleased

### Added

- **`ng-gsap/flip`** — `injectFlip('.card', () => this.cards())`. Change a signal, and lists and grids
  glide to their new layout. New elements fade in, removed ones fade out, and another change halfway
  carries on from where everything is. Takes any `Flip.from()` option, plus `enter`, `leave` and `scope`.

### Changed

- The Flip grid example uses `injectFlip`, and can add and remove tiles.

### Fixed

- gsap 3.15.1: `advanceGsap` could stop short of the end of an animation slowed down with `timeScale()`.
- `advanceGsap` past the end of the last animation made the next one start too far along: after
  `advanceGsap(2000)` on a 1s tween, a new 1s tween was already finished 500ms in, not halfway.
- `advanceGsap` was wrong for a tween with a negative delay created before any time had passed: with
  `delay: -0.5`, `advanceGsap(100)` put a 1s tween at 0.1, not 0.6.

## [1.1.1] — 2027-01-01

### Fixed

- gsap 3.15.1: with `respectReducedMotion: true`, turning reduced motion off while the app is open could
  freeze every animation that started after it, for minutes.

## [1.1.0] — 2026-12-29

### Added

- Angular **21** support. The peer range is now `>=21.0.0`.
- `injectGSAP` accepts `revertOnUpdate: false`: when a signal changes, the previous animations stop
  where they are instead of being reverted, so `gsap.to()` carries on from there. Everything still
  goes back to its original state on destroy.
- `provideGsap` accepts `config` (`gsap.config()`) and `effects` (`gsap.registerEffect()`), with a new
  exported `GsapEffect` type.
- Return a function from the `injectGSAP` callback to clean up event listeners and `gsap.ticker`
  callbacks. It runs before each re-run and on destroy.
- Four examples: pointer follower, morph along a path, drag and throw, swipe sections.
- Guides on plugins, cleanup and effects.

### Changed

- README and docs rewritten: shorter, with more examples.

### Fixed

- With `respectReducedMotion`, endless loops (`repeat: -1`) ran 100× too fast and flashed. They now stay
  at rest while the OS asks for less motion, and play if that setting is turned off again.
- An error thrown inside `injectGSAP` or a `contextSafe` handler left gsap's current context pointing
  at that component, so unrelated tweens created later could be reverted along with it. A callback
  that throws now also reverts whatever it had already created.
- `animationSignals().isActive` stayed `true` after `pause()`.
- In zone.js applications, a `contextSafe` handler that woke gsap's idle ticker made every following
  frame trigger change detection.
- Docs: the headline example snapped back instead of animating when it closed.
- Docs: pages no longer scroll sideways on narrow screens.

## [1.0.1] — 2026-10-24

### Changed

- README: a compatibility table for Angular and `gsap` versions, a static license badge (the
  npm-backed one could show "package not found") and a green version badge. No code changes.

## [1.0.0] — 2026-10-24

First stable release.

### Added

- **`injectGSAP`** — the core primitive. Runs a callback inside a `gsap.context()` driven by an
  Angular render effect. You never list what an animation depends on: Angular tracks the signals you
  read, and the context reverts itself before every re-run and again on destroy. A `scope` signal that
  has not resolved yet makes the callback wait for the element rather than run unscoped against the
  whole document.
- **`provideGsap`** — app-wide plugin registration, `gsap.defaults()`, and opt-in
  `respectReducedMotion`, which collapses animation to its end state while the OS asks for reduced
  motion, follows the setting changing mid-session, and restores normal playback on teardown. The
  configuration is readable through the `GSAP_CONFIG` token.
- **`animationSignals`** — a tween or timeline's `progress` / `isActive` / `duration` as readonly
  signals, with `killOnDestroy` for animations whose lifetime belongs elsewhere.
- **`gsapScrub`** — a writable signal bound both ways to a timeline's progress.
- **`ng-gsap/scroll-trigger`** — `injectScrollTrigger`, exposing scroll position as signals and
  accepting the full `ScrollTrigger.StaticVars` surface. A `trigger` signal is waited for and the
  trigger re-created when it changes; an `animation` passed in is detached, never killed, so its owner
  keeps control of it. Where ScrollTrigger cannot run — server-side rendering, or jsdom, neither of
  which has layout to measure — the handle stays inert (`isSupported === false`) instead of throwing,
  so components using it remain unit-testable.
- **`ng-gsap/router`** — `provideGsapRouteTransitions`, animating routed views in and out app-wide
  without touching a component. Nested routes animate at the outlet depth that actually changed, and
  a navigation that swaps no view animates nothing. Leave snapshots are removed when the animation
  completes, reverse-completes or is killed, or at once when it is already finished. Errors thrown by
  a transition callback are reported through Angular's `ErrorHandler` and never disable later
  transitions. The configuration is readable through the `GSAP_ROUTE_TRANSITIONS` token.
  `@angular/router` is an optional peer dependency.
- **`ng-gsap/testing`** — `provideGsapTesting` and `advanceGsap`, which freeze GSAP and advance it by
  an exact number of milliseconds. Fake timers cannot drive GSAP, so this seeks the global timeline
  instead of faking the clock.
- **`ng add ng-gsap`** — installs `gsap` and wires `provideGsap()` into the application config using
  the Angular CLI's own AST helpers.

### Notes

- Requires Angular **22+** and `gsap` **3.12 or any later 3.x**, both peer dependencies. `gsap` is
  never bundled.
- `ng-gsap/router` clears the identity transform a finished enter animation leaves behind. Any
  transform other than `none` makes an element the containing block for `position: fixed`
  descendants, which would otherwise silently break ScrollTrigger pins inside a routed view. It writes
  to the style declaration directly rather than through `gsap.set()`, so it also works while
  `ng-gsap/testing` has the global timeline paused.
- Where the library chains onto callbacks you set on your own animations (`onUpdate`, `onComplete`,
  …), your callback still receives its `callbackScope` and params unchanged.
- Verified in five independent ways before release: unit tests in jsdom and in real headless
  Chromium, prerendered server output, the production build driven in a browser, and the published
  tarball installed into a freshly generated Angular application.

[1.0.1]: https://github.com/grynyk/ng-gsap/releases/tag/v1.0.1
[1.0.0]: https://github.com/grynyk/ng-gsap/releases/tag/v1.0.0
