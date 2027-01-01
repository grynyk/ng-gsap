import { EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { advanceGsap, provideGsapTesting } from './provide-gsap-testing';

// Past the end by a wide margin: gsap remembers how long its global timeline was
// in earlier tests, and a small overshoot can fit inside that and hide a bug.
const FAR_PAST_THE_END = 60_000;

describe('provideGsapTesting', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideGsapTesting()] });
    TestBed.inject(EnvironmentInjector); // force the environment initializer to run
  });

  it('advances animations by exactly the time asked for', () => {
    const tween = gsap.to({}, { duration: 1 });
    expect(tween.progress()).toBe(0);

    advanceGsap(500);

    expect(tween.progress()).toBe(0.5);
    tween.kill();
  });

  it('accumulates across calls and completes on the frame it should', () => {
    const onComplete = vi.fn();
    const tween = gsap.to({}, { duration: 1, onComplete });

    advanceGsap(250);
    advanceGsap(250);
    expect(tween.progress()).toBe(0.5);
    expect(onComplete).not.toHaveBeenCalled();

    advanceGsap(500);
    expect(tween.progress()).toBe(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    tween.kill();
  });

  it('advances nothing on its own — real time no longer moves animations', async () => {
    const tween = gsap.to({}, { duration: 1 });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(tween.progress()).toBe(0);
    tween.kill();
  });

  it('stays exact across many calls instead of accumulating float drift', () => {
    const tween = gsap.to({}, { duration: 10 });

    for (let i = 0; i < 20; i++) {
      advanceGsap(100);
    }

    // 20 × 100ms of a 10s tween. Accumulating `time() + delta` in seconds drifts
    // here; accumulating whole milliseconds and dividing once does not.
    expect(tween.time()).toBe(2);
    expect(tween.progress()).toBe(0.2);
    tween.kill();
  });

  it('stays exact for an animation created after advancing past the end of the last one', () => {
    const first = gsap.to({}, { duration: 1 });
    advanceGsap(FAR_PAST_THE_END);
    expect(first.progress()).toBe(1);

    const second = gsap.to({}, { duration: 1 });
    expect(second.progress()).toBe(0);

    advanceGsap(500);
    expect(second.progress()).toBe(0.5);
    second.kill();
  });

  it('does not carry over time advanced after the running animation was killed', () => {
    const killed = gsap.to({}, { duration: 10 });
    advanceGsap(500);
    killed.kill();
    advanceGsap(FAR_PAST_THE_END);

    const next = gsap.to({}, { duration: 1 });
    advanceGsap(500);

    expect(next.progress()).toBe(0.5);
    next.kill();
  });

  it('stays exact across many calls after advancing past the end', () => {
    gsap.to({}, { duration: 1 });
    advanceGsap(FAR_PAST_THE_END);

    const tween = gsap.to({}, { duration: 10 });
    for (let i = 0; i < 20; i++) {
      advanceGsap(100);
    }

    expect(tween.time()).toBe(2);
    expect(tween.progress()).toBe(0.2);
    tween.kill();
  });

  it('reaches the end of a tween that was slowed down', () => {
    // Makes gsap forget how long its timeline was in earlier tests, which would hide this.
    gsap.to({}, { duration: 1 }).kill();
    gsap.to({}, { duration: 1.2 });
    advanceGsap(0);
    const slow = gsap.to({}, { duration: 1 });
    slow.timeScale(0.5);

    advanceGsap(1500);
    expect(slow.progress()).toBe(0.75);

    advanceGsap(500);
    expect(slow.progress()).toBe(1);
  });

  it('advances a tween with a negative delay created before any time has passed', () => {
    const tween = gsap.to({}, { duration: 1, delay: -0.5 });

    advanceGsap(100);
    expect(tween.progress()).toBe(0.6);

    advanceGsap(100);
    expect(tween.progress()).toBe(0.7);
    tween.kill();
  });

  it('stays exact across many calls with a negative delay', () => {
    const tween = gsap.to({}, { duration: 10, delay: -0.7 });

    for (let i = 0; i < 20; i++) {
      advanceGsap(100);
    }

    expect(tween.time()).toBe(2.7);
    expect(tween.progress()).toBe(0.27);
    tween.kill();
  });

  it('handles a negative delay when something else makes gsap measure its timeline first', () => {
    const tween = gsap.to({}, { duration: 1, delay: -0.5 });
    gsap.globalTimeline.totalDuration(); // gsap shifts its clock here, outside advanceGsap

    advanceGsap(100);

    expect(tween.progress()).toBe(0.6);
    tween.kill();
  });

  it('handles a negative delay on a tween created as the last animation completes', () => {
    // Makes gsap forget how long its timeline was in earlier tests. The seek below
    // has to land exactly on the end, because that is when gsap shifts mid-seek.
    gsap.to({}, { duration: 1 }).kill();
    let next: gsap.core.Tween | undefined;
    gsap.to(
      {},
      {
        duration: 0.1,
        onComplete: () => {
          next = gsap.to({}, { duration: 1, delay: -0.5 });
        },
      },
    );

    advanceGsap(100);
    expect(next?.progress()).toBe(0.5);

    advanceGsap(100);
    expect(next?.progress()).toBe(0.6);
    next?.kill();
  });

  it('does not lose time to rounding when advanced in fractions of a millisecond', () => {
    const tween = gsap.to({}, { duration: 1 });
    const longer = gsap.to({}, { duration: 10 });

    for (let i = 0; i < 30; i++) {
      advanceGsap(1000 / 30);
    }

    expect(tween.progress()).toBe(1);
    longer.kill();
  });

  it('starts every test environment from a zero clock', () => {
    expect(gsap.globalTimeline.time()).toBe(0);
  });

  it('refuses to run backwards', () => {
    expect(() => advanceGsap(-1)).toThrow(/backwards/);
  });

  it('resumes normal playback when the test environment is torn down', () => {
    expect(gsap.globalTimeline.paused()).toBe(true);

    TestBed.resetTestingModule();

    expect(gsap.globalTimeline.paused()).toBe(false);
  });
});
