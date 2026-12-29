import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CodePreview } from '../../shared/code-preview/code-preview';
import { DocPage } from '../../shared/doc-page/doc-page';

const HOST_SCOPE = `injectGSAP(() => {
  gsap.from('.title', { autoAlpha: 0, y: 12 });
}, { scope: inject(ElementRef) });`;

const CLEANUP = `injectGSAP(() => {
  const tick = () => this.draw();
  gsap.ticker.add(tick);

  return () => gsap.ticker.remove(tick);
});`;

const PLUGIN_LOCAL = `import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(SplitText);

@Component({ /* ... */ })
export class Headline {}`;

const EFFECTS = `// app.config.ts
provideGsap({
  effects: [
    {
      name: 'fadeUp',
      effect: (targets, config) => gsap.from(targets, { autoAlpha: 0, y: config.y }),
      defaults: { y: 24 },
    },
  ],
});

// any component
injectGSAP(() => {
  gsap.effects['fadeUp']('.card', { y: 40 });
}, { scope: this.list });`;

const TESTING = `import { advanceGsap, provideGsapTesting } from 'ng-gsap/testing';

beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideGsapTesting()] });
});

it('slides the box in', async () => {
  // Box runs gsap.to('.box', { x: 220, duration: 1, ease: 'none' })
  const fixture = TestBed.createComponent(Box);
  await fixture.whenStable(); // the tween exists now

  advanceGsap(500);

  expect(gsap.getProperty('.box', 'x')).toBe(110); // halfway, exactly
});`;

const ROUTER = `import { provideGsapRouteTransitions } from 'ng-gsap/router';

providers: [
  provideRouter(routes),
  provideGsap(),
  provideGsapRouteTransitions({
    enter: ({ element }) => gsap.from(element, { autoAlpha: 0, y: 24, duration: 0.4 }),
    leave: ({ element }) => gsap.to(element, { autoAlpha: 0, duration: 0.3 }),
  }),
]`;

const REDUCED_MOTION = `provideGsap({ respectReducedMotion: true });`;

const SMOOTH_SCROLL = `import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { injectGSAP } from 'ng-gsap';

export class App {
  constructor() {
    injectGSAP(() => {
      const lenis = new Lenis();
      const stopSync = lenis.on('scroll', ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000); // ticker time is in seconds
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      return () => {
        gsap.ticker.remove(tick);
        gsap.ticker.lagSmoothing(500, 33); // GSAP's defaults
        stopSync();
        lenis.destroy();
      };
    });
  }
}`;

@Component({
  selector: 'app-guides',
  imports: [DocPage, CodePreview, RouterLink],
  templateUrl: './guides.html',
})
export class Guides {
  protected readonly hostScope = HOST_SCOPE;
  protected readonly cleanup = CLEANUP;
  protected readonly pluginLocal = PLUGIN_LOCAL;
  protected readonly effects = EFFECTS;
  protected readonly testing = TESTING;
  protected readonly router = ROUTER;
  protected readonly reducedMotion = REDUCED_MOTION;
  protected readonly smoothScroll = SMOOTH_SCROLL;
}
