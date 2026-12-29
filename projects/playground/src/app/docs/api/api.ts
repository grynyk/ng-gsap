import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CodePreview } from '../../shared/code-preview/code-preview';
import { DocPage } from '../../shared/doc-page/doc-page';

const INJECT_GSAP = `private anim = injectGSAP(() => {
  this.cards(); // read it, and this re-runs when it changes
  gsap.from('.card', { y: 24, autoAlpha: 0 });

  return () => {}; // optional: your own cleanup
}, { scope: this.list });`;

const CONTEXT_SAFE = `// makes a tween, so wrap it
protected spin = this.anim.contextSafe((event: MouseEvent) => {
  gsap.to(event.target, { rotate: '+=180' });
});

// only sets a signal, so don't
protected add(): void {
  this.cards.update((cards) => [...cards, 'New']);
}`;

const PROVIDE_GSAP = `provideGsap({
  plugins: [ScrollTrigger],                        // gsap.registerPlugin()
  defaults: { ease: 'power2.out', duration: 0.6 }, // gsap.defaults()
  config: { nullTargetWarn: false },               // gsap.config()
  effects: [fadeUp],                               // gsap.registerEffect() for each
  respectReducedMotion: true,                      // off by default
});`;

const ANIMATION_SIGNALS = `private timeline = gsap.timeline();
protected playback = animationSignals(this.timeline);

// <progress [value]="playback.progress()"></progress>`;

const GSAP_SCRUB = `private timeline = gsap.timeline({ paused: true });
protected progress = gsapScrub(this.timeline);

// <input type="range" min="0" max="1" step="0.001" [(ngModel)]="progress" />`;

const FLIP = `import { injectFlip } from 'ng-gsap/flip';

protected cards = signal(['One', 'Two', 'Three']);

constructor() {
  injectFlip('.card', () => this.cards(), { duration: 0.5 });
}`;

const FLIP_CUSTOM = `injectFlip('.card', () => [this.cards(), this.large()], {
  enter: (cards) => gsap.from(cards, { autoAlpha: 0, y: 20 }),
  leave: (cards) => gsap.to(cards, { autoAlpha: 0, x: 80 }),
  scope: this.grid,
});`;

const SCROLL_TRIGGER = `import { injectScrollTrigger } from 'ng-gsap/scroll-trigger';

protected scroll = injectScrollTrigger({
  trigger: this.section, // element, ElementRef, or a viewChild() signal
  start: 'top center',
  end: 'bottom center',
});

// <div [style.opacity]="scroll.progress()">`;

const ROUTER = `import { provideGsapRouteTransitions } from 'ng-gsap/router';

provideGsapRouteTransitions({
  enter: ({ element, depth }) =>
    gsap.from(element, { autoAlpha: 0, y: depth === 0 ? 24 : 12, duration: 0.4 }),
  leave: ({ element }) => gsap.to(element, { autoAlpha: 0, duration: 0.3 }),
});`;

const TESTING = `import { advanceGsap, provideGsapTesting } from 'ng-gsap/testing';

TestBed.configureTestingModule({ providers: [provideGsapTesting()] });

const tween = gsap.to(box, { x: 100, duration: 1 });
advanceGsap(500);
expect(tween.progress()).toBe(0.5); // exactly, every run`;

@Component({
  selector: 'app-api',
  imports: [DocPage, CodePreview, RouterLink],
  templateUrl: './api.html',
})
export class Api {
  protected readonly injectGsap = INJECT_GSAP;
  protected readonly contextSafe = CONTEXT_SAFE;
  protected readonly provideGsap = PROVIDE_GSAP;
  protected readonly animationSignals = ANIMATION_SIGNALS;
  protected readonly gsapScrub = GSAP_SCRUB;
  protected readonly flip = FLIP;
  protected readonly flipCustom = FLIP_CUSTOM;
  protected readonly scrollTrigger = SCROLL_TRIGGER;
  protected readonly router = ROUTER;
  protected readonly testing = TESTING;
}
