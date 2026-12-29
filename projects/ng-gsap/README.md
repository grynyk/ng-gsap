# ng-gsap

[![npm](https://img.shields.io/npm/v/ng-gsap?color=brightgreen&label=npm)](https://www.npmjs.com/package/ng-gsap)
[![CI](https://github.com/grynyk/ng-gsap/actions/workflows/ci.yml/badge.svg)](https://github.com/grynyk/ng-gsap/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-7c4dff)](https://github.com/grynyk/ng-gsap/blob/main/LICENSE)

**[GSAP](https://gsap.com) for Angular, driven by signals.** Read a signal in your animation and it
re-runs when that signal changes. Cleanup and SSR are sorted.

**[Docs and live examples →](https://grynyk.github.io/ng-gsap/)**

*Keywords: Angular GSAP, gsap/angular, ng-gsap, ngx-gsap.*

## Install

```bash
ng add ng-gsap
```

That installs `gsap` and adds `provideGsap()` to your app config. Prefer doing it yourself?

```bash
npm install ng-gsap gsap
```

```ts
// app.config.ts
providers: [
  provideGsap({
    plugins: [ScrollTrigger],
    defaults: { ease: 'power2.out', duration: 0.6 },
    respectReducedMotion: true,
  }),
];
```

| ng-gsap | Angular | gsap  |
| ------- | ------- | ----- |
| 1.1+    | 21+     | 3.12+ |
| 1.0     | 22+     | 3.12+ |

## Your first animation

```ts
import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { injectGSAP } from 'ng-gsap';

@Component({
  selector: 'app-cards',
  template: `
    <button (click)="add()">Add</button>
    <div #list>
      @for (card of cards(); track card) {
        <div class="card">{{ card }}</div>
      }
    </div>
  `,
})
export class Cards {
  private list = viewChild.required<ElementRef>('list');
  protected cards = signal(['One', 'Two', 'Three']);

  constructor() {
    injectGSAP(() => {
      this.cards(); // read it, and this re-runs when it changes
      gsap.from('.card', { y: 24, autoAlpha: 0, stagger: 0.05 });
    }, { scope: this.list });
  }

  protected add(): void {
    this.cards.update((cards) => [...cards, `Card ${cards.length + 1}`]);
  }
}
```

When it runs:

- **First render:** once the elements exist.
- **A signal you read changes:** after Angular updates the DOM. The previous run is reverted first.
- **Destroy:** everything is reverted.
- **On the server:** never.

`scope` keeps `'.card'` inside this component. Without it, the selector matches the whole page.

## Replay or toggle?

| You want to | Do this |
| --- | --- |
| Replay from the start when data changes | Read the signal inside `injectGSAP` |
| Move to match a signal, like open and closed | Same, with `revertOnUpdate: false` |
| React to an event, like a click | Animate from a `contextSafe` handler |
| Glide a list or grid to its new layout | Use [`injectFlip`](#injectflip) |

**Match a signal.** Flip `open` halfway through and the panel turns around from where it is:

```ts
private panel = injectGSAP(() => {
  gsap.to('.panel', { x: this.open() ? 220 : 0 });
}, { scope: this.stage, revertOnUpdate: false });
```

- **Use `to()`.** A `from()` ends wherever the element is right now, which may be halfway.
- **Give entrances and loops their own `injectGSAP`,** or they start again on every change.
- **These still start over:** ScrollTrigger, Flip, and anything inside `gsap.matchMedia()`.

**React to an event.** Wrap any handler that makes a tween, so it's cleaned up with the component. Only
setting a signal? No wrapper needed.

```ts
protected spin = this.panel.contextSafe((event: MouseEvent) => {
  gsap.to(event.target, { rotate: '+=180' });
});
```

## What gets cleaned up

| Handled for you | Yours to remove |
| --- | --- |
| Tweens, timelines, `ScrollTrigger`, `Observer`, `Draggable`, `SplitText` | `gsap.ticker` callbacks, `addEventListener` |

For the right-hand column, return a function. It runs before each re-run and on destroy:

```ts
injectGSAP(() => {
  const tick = () => this.draw();
  gsap.ticker.add(tick);
  return () => gsap.ticker.remove(tick);
});
```

## API

| Export | From | Use it to |
| --- | --- | --- |
| `injectGSAP` | `ng-gsap` | Run GSAP code in a component |
| `provideGsap` | `ng-gsap` | Set up plugins and defaults for the whole app |
| `animationSignals` | `ng-gsap` | Show a tween's progress in a template |
| `gsapScrub` | `ng-gsap` | Hook a slider up to a timeline |
| `injectFlip` | `ng-gsap/flip` | Glide lists and grids to their new layout |
| `injectScrollTrigger` | `ng-gsap/scroll-trigger` | Read scroll position as signals |
| `provideGsapRouteTransitions` | `ng-gsap/router` | Animate route changes |
| `provideGsapTesting`, `advanceGsap` | `ng-gsap/testing` | Test animations without waiting |

Calling one outside an injection context? Pass `{ injector }`.

### `provideGsap`

```ts
provideGsap({
  plugins: [ScrollTrigger],           // gsap.registerPlugin()
  defaults: { duration: 0.6 },        // gsap.defaults()
  config: { nullTargetWarn: false },  // gsap.config()
  effects: [fadeUp],                  // gsap.registerEffect() for each
  respectReducedMotion: true,         // off by default
});
```

With `respectReducedMotion` on, and the OS asking for less motion:

- **Animations** jump to their end state.
- **Endless loops** (`repeat: -1`) don't play. The element stays how your CSS draws it.
- **Setting turned off again?** Everything plays normally, loops included.

### `animationSignals`

```ts
private timeline = gsap.timeline();
protected playback = animationSignals(this.timeline);
// <progress [value]="playback.progress()"></progress>
```

Gives you `progress()`, `isActive()` and `duration()`.

### `gsapScrub`

```ts
private timeline = gsap.timeline({ paused: true });
protected progress = gsapScrub(this.timeline);
// <input type="range" min="0" max="1" step="0.001" [(ngModel)]="progress" />
```

Drag the slider and the timeline seeks. Play the timeline and the slider follows.

Both helpers kill the animation on destroy. Sharing it with something else? Pass
`{ killOnDestroy: false }`.

### `injectFlip`

```ts
import { injectFlip } from 'ng-gsap/flip';

protected cards = signal(['One', 'Two', 'Three']);

constructor() {
  injectFlip('.card', () => this.cards(), { duration: 0.5 });
}
```

Change `cards`, and every `.card` glides to its new place. New ones fade in, removed ones fade out.

- **Second argument:** the signals that change the layout. More than one? Return an array:
  `() => [this.cards(), this.large()]`.
- **First render:** nothing animates. Use `injectGSAP` for an entrance.
- **Changed again halfway?** Everything carries on from where it is.
- **You can pass:** any `Flip.from()` option, like `ease`, `stagger` or `scale`. The plugin is
  registered for you.

| Option | Default | Change it to |
| --- | --- | --- |
| `enter` | Fade in | `(cards) => gsap.from(cards, { y: 20 })`, or `false` for no animation |
| `leave` | Fade out | `(cards) => gsap.to(cards, { x: 80, autoAlpha: 0 })`, or `false` |
| `scope` | This component | An element, or a `viewChild()` signal |

With `scale: true`, the default fades scale too.

- **Return your animation** from `leave`: the card is removed when it ends.
- **In e2e tests:** a removed card stays in the DOM until then, so selectors can still match it. It has
  the `inert` attribute.
- **Using `animate.leave`?** Pick one or the other for an element, not both.
- **Hundreds of cards?** Add `simple: true` if nothing is rotated or scaled. Measuring 200 cards went
  from about 90 ms to 15 ms.

### `injectScrollTrigger`

```ts
protected scroll = injectScrollTrigger({
  trigger: this.section, // element, ElementRef, or a viewChild() signal
  start: 'top center',
  end: 'bottom center',
});
// <div [style.opacity]="scroll.progress()">
```

- **You get:** `progress()`, `isActive()`, `direction()` and `instance()` for calls like `refresh()`.
- **You can pass:** any ScrollTrigger option, `pin` included. The plugin is registered for you.
- **Your `animation` stays yours:** it's never killed here, so create it inside `injectGSAP`.
- **On the server and in jsdom:** it does nothing, and `isSupported` is `false`.

### `provideGsapRouteTransitions`

```ts
providers: [
  provideRouter(routes),
  provideGsap(),
  provideGsapRouteTransitions({
    enter: ({ element }) => gsap.from(element, { autoAlpha: 0, y: 24, duration: 0.4 }),
    leave: ({ element }) => gsap.to(element, { autoAlpha: 0, duration: 0.3 }),
  }),
];
```

- **You receive:** `{ element, depth, from, to }`. `depth` is `0` for the top-level outlet; `from` and
  `to` are URLs.
- **Nested routes:** only the view that changed animates.
- **Param-only changes:** nothing animates, because Angular reuses the component.
- **`leave` gets a copy of the old page**, since the router removes the real one straight away. Canvas
  contents, video position and typed form input aren't copied.
- **In e2e tests:** that copy is briefly in the DOM, so selectors can match twice.

| Option | Default | Change it to |
| --- | --- | --- |
| `skipInitialTransition` | `true` | Animate the first page too (`false`) |
| `outletSelector` | `'router-outlet'` | Pick one of several sibling outlets |

### `provideGsapTesting` and `advanceGsap`

```ts
TestBed.configureTestingModule({ providers: [provideGsapTesting()] });

const tween = gsap.to(box, { x: 100, duration: 1 });
advanceGsap(500);
expect(tween.progress()).toBe(0.5); // exactly, every run
```

- **Fake timers don't work on GSAP.** It keeps its own reference to the real clock.
- **`gsap.set()` does nothing here**, because GSAP is paused. Set the style directly.

### Tokens and types

Read the active config with the `GSAP_CONFIG` and `GSAP_ROUTE_TRANSITIONS` tokens. Every option and
return type is exported.

## Versioning

[SemVer](https://semver.org). Breaking changes only land in a major release, for every entry point.

## License

MIT
