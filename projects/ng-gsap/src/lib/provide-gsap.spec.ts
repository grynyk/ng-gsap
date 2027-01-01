import { EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  replaceMatchMedia,
  stubLiveMatchMedia,
  stubMatchMedia,
} from '../../spec-helpers/match-media';
import { provideGsap } from './provide-gsap';

const settle = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('provideGsap', () => {
  afterEach(() => {
    gsap.defaults({ duration: 0.5, ease: 'power1.out' });
    gsap.globalTimeline.timeScale(1);
  });

  it('applies configured defaults to future tweens', () => {
    TestBed.configureTestingModule({ providers: [provideGsap({ defaults: { duration: 2.5 } })] });
    TestBed.inject(EnvironmentInjector);

    const tween = gsap.to({}, {});
    expect(tween.duration()).toBe(2.5);
    tween.kill();
  });

  it('applies gsap.config()', () => {
    const before = gsap.config().autoSleep;
    TestBed.configureTestingModule({ providers: [provideGsap({ config: { autoSleep: 77 } })] });
    TestBed.inject(EnvironmentInjector);

    expect(gsap.config().autoSleep).toBe(77);
    gsap.config({ autoSleep: before });
  });

  it('registers effects', () => {
    TestBed.configureTestingModule({
      providers: [
        provideGsap({
          effects: [
            {
              name: 'nudge',
              effect: (targets, config) => gsap.to(targets, { x: config.by, duration: 1 }),
              defaults: { by: 12 },
            },
          ],
        }),
      ],
    });
    TestBed.inject(EnvironmentInjector);

    const tween: gsap.core.Tween = gsap.effects['nudge']({ x: 0 });
    expect(tween.vars['x']).toBe(12);
    tween.kill();
  });

  it('registers configured plugins', () => {
    const restore = stubMatchMedia(false);
    TestBed.configureTestingModule({ providers: [provideGsap({ plugins: [ScrollTrigger] })] });

    TestBed.inject(EnvironmentInjector);

    // gsap's own registry, so this asserts real registration rather than "we called a function".
    // `globals()` is real API that its .d.ts happens not to declare.
    const registered = (gsap.core as unknown as { globals(): Record<string, unknown> }).globals();
    expect(registered['ScrollTrigger']).toBe(ScrollTrigger);
    restore();
  });

  it('leaves playback speed alone when respectReducedMotion is off', () => {
    const restore = stubMatchMedia(true);
    TestBed.configureTestingModule({ providers: [provideGsap({})] });

    TestBed.inject(EnvironmentInjector);

    expect(gsap.globalTimeline.timeScale()).toBe(1);
    restore();
  });

  it('collapses playback when reduced motion is requested, and restores it on teardown', () => {
    const restore = stubMatchMedia(true);
    TestBed.configureTestingModule({
      providers: [provideGsap({ respectReducedMotion: true })],
    });

    TestBed.inject(EnvironmentInjector);
    expect(gsap.globalTimeline.timeScale()).toBeGreaterThan(1);

    TestBed.resetTestingModule();
    expect(gsap.globalTimeline.timeScale()).toBe(1);
    restore();
  });

  it('stays at normal speed when reduced motion is not requested by the OS', () => {
    const restore = stubMatchMedia(false);
    TestBed.configureTestingModule({
      providers: [provideGsap({ respectReducedMotion: true })],
    });

    TestBed.inject(EnvironmentInjector);

    expect(gsap.globalTimeline.timeScale()).toBe(1);
    restore();
  });

  it('does nothing for reduced motion where matchMedia does not exist', () => {
    const restore = replaceMatchMedia(undefined);
    TestBed.configureTestingModule({
      providers: [provideGsap({ respectReducedMotion: true })],
    });

    // Server-side rendering and jsdom both land here; it must not throw.
    expect(() => TestBed.inject(EnvironmentInjector)).not.toThrow();
    expect(gsap.globalTimeline.timeScale()).toBe(1);
    restore();
  });

  it('follows the OS setting changing mid-session', () => {
    const media = stubLiveMatchMedia(false);
    TestBed.configureTestingModule({
      providers: [provideGsap({ respectReducedMotion: true })],
    });
    TestBed.inject(EnvironmentInjector);
    expect(gsap.globalTimeline.timeScale()).toBe(1);

    media.set(true);
    expect(gsap.globalTimeline.timeScale()).toBeGreaterThan(1);

    media.set(false);
    expect(gsap.globalTimeline.timeScale()).toBe(1);

    media.restore();
  });

  describe('endless loops under reduced motion', () => {
    let media: ReturnType<typeof stubLiveMatchMedia>;
    let el: HTMLElement;

    /** Counts how many different looks `el` goes through, ignoring the first frame. */
    async function countLooks(): Promise<number> {
      const looks = new Set<string>();
      await settle(40);
      for (let i = 0; i < 10; i++) {
        await settle(16);
        looks.add(el.style.cssText);
      }
      return looks.size;
    }

    function start(reduced: boolean): void {
      media = stubLiveMatchMedia(reduced);
      TestBed.configureTestingModule({ providers: [provideGsap({ respectReducedMotion: true })] });
      TestBed.inject(EnvironmentInjector);
    }

    beforeEach(() => {
      el = document.createElement('div');
      el.style.opacity = '0.9';
      document.body.append(el);
    });

    afterEach(() => {
      gsap.killTweensOf(el);
      el.remove();
      media.restore();
    });

    const loops: [string, () => gsap.core.Animation][] = [
      ['to()', () => gsap.to(el, { opacity: 0.2, duration: 1, repeat: -1, yoyo: true })],
      ['from()', () => gsap.from(el, { opacity: 0, duration: 1, repeat: -1 })],
      [
        'fromTo()',
        () => gsap.fromTo(el, { opacity: 0 }, { opacity: 0.5, duration: 1, repeat: -1 }),
      ],
      ['a timeline', () => gsap.timeline({ repeat: -1 }).to(el, { opacity: 0.2, duration: 1 })],
      [
        'a stagger that repeats per element',
        () => gsap.to([el], { opacity: 0.2, duration: 1, stagger: { each: 0.1, repeat: -1 } }),
      ],
    ];

    for (const [name, create] of loops) {
      it(`rests ${name} on the element's own styles, then plays it once motion is allowed`, async () => {
        start(true);
        const loop = create();

        expect(await countLooks()).toBe(1);
        expect(el.style.opacity).toBe('0.9');

        media.set(false);
        expect(await countLooks()).toBeGreaterThan(1);
        loop.revert();
      });
    }

    it('stops a loop that is already playing when the setting is turned on', async () => {
      start(false);
      const loop = gsap.to(el, { opacity: 0.2, duration: 0.3, repeat: -1 });
      expect(await countLooks()).toBeGreaterThan(1);

      media.set(true);
      expect(await countLooks()).toBe(1);
      expect(el.style.opacity).toBe('0.9');
      loop.revert();
    });

    it('still finishes everything around a loop inside a timeline', async () => {
      start(true);
      const intro = { x: 0 };
      const timeline = gsap
        .timeline()
        .to(intro, { x: 100, duration: 1 })
        .add(gsap.timeline().to(el, { opacity: 0.2, duration: 1, repeat: -1 }));

      expect(await countLooks()).toBe(1);
      expect(intro.x).toBe(100);
      expect(el.style.opacity).toBe('0.9');

      // By now the intro is done and gsap has let go of the timeline.
      media.set(false);
      expect(await countLooks()).toBeGreaterThan(1);
      timeline.revert();
    });

    it('keeps gsap time running forward when the setting is turned off', async () => {
      start(true);
      // Sped up, gsap's clock is well ahead by the time this timeline is created.
      await settle(100);
      const title = { y: 0 };
      const timeline = gsap
        .timeline()
        .from(title, { y: 40, duration: 1 })
        .to(el, { opacity: 0.2, duration: 1, repeat: -1 });
      await settle(60);
      const before = gsap.globalTimeline.time();

      media.set(false);
      expect(gsap.globalTimeline.time()).toBeGreaterThanOrEqual(before);
      expect(await countLooks()).toBeGreaterThan(1);
      expect(title.y).toBe(0);
      timeline.revert();
    });

    it('keeps later animations playing when the setting is turned off while nothing runs', async () => {
      start(true);
      await settle(100);

      media.set(false);
      const tween = gsap.to({}, { duration: 10 });
      await settle(100);
      expect(tween.time()).toBeGreaterThan(0);
      tween.kill();
    });

    it('starts a loop from the beginning once motion is allowed', async () => {
      start(true);
      const loop = gsap.to(el, { opacity: 0.2, duration: 1, repeat: -1 });
      await settle(100); // about 10 seconds for gsap

      media.set(false);
      expect(loop.totalTime()).toBe(0);
      await settle(40);
      expect(loop.totalTime()).toBeLessThan(1);
      loop.revert();
    });

    it('does not bring back a timeline that was killed in the meantime', async () => {
      start(true);
      const timeline = gsap
        .timeline()
        .to({}, { duration: 1000 })
        .to(el, { opacity: 0.2, duration: 1, repeat: -1 }, 0);
      await settle(40);
      timeline.kill();

      media.set(false);
      expect(await countLooks()).toBe(1);
      expect(timeline.parent).toBeNull();
    });

    it('leaves paused loops alone and keeps their speed', async () => {
      start(true);
      const loop = gsap.to(el, { opacity: 0.2, duration: 1, repeat: -1, paused: true });
      loop.timeScale(2);
      await settle(40);
      expect(loop.timeScale()).toBe(2);

      loop.play();
      expect(await countLooks()).toBe(1);
      expect(el.style.opacity).toBe('0.9');

      loop.pause();
      media.set(false);
      expect(await countLooks()).toBe(1);
      expect(loop.timeScale()).toBe(2);

      loop.play();
      expect(await countLooks()).toBeGreaterThan(1);
      loop.revert();
    });

    it('stays put when something else changes the speed of a held loop', async () => {
      start(true);
      const loop = gsap.to(el, { opacity: 0.2, duration: 1, repeat: -1 });
      await settle(40);

      loop.timeScale(3);
      expect(await countLooks()).toBe(1);

      media.set(false);
      expect(loop.timeScale()).toBe(3);
      loop.revert();
    });

    it('lets a held loop be reverted by its context', async () => {
      start(true);
      const ctx = gsap.context(() => {
        gsap.from(el, { opacity: 0, duration: 1, repeat: -1 });
      });
      await settle(40);
      ctx.revert();

      media.set(false);
      expect(await countLooks()).toBe(1);
      expect(el.style.opacity).toBe('0.9');
      expect(gsap.getTweensOf(el).length).toBe(0);
    });

    it('plays loops again once the app is destroyed', async () => {
      start(true);
      const loop = gsap.to(el, { opacity: 0.2, duration: 0.3, repeat: -1 });
      expect(await countLooks()).toBe(1);

      TestBed.resetTestingModule();
      expect(await countLooks()).toBeGreaterThan(1);
      loop.revert();
    });
  });
});
