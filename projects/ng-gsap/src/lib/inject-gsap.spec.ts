import type { ElementRef } from '@angular/core';
import { Component, ErrorHandler, Injector, NgZone, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { stubMatchMedia } from '../../spec-helpers/match-media';
import { injectGSAP } from './inject-gsap';

@Component({
  selector: 'test-host',
  template: `<div #box></div>`,
})
class TestHost {
  box = viewChild.required<ElementRef<HTMLElement>>('box');
  open = signal(false);
  calls = 0;

  gsapHandle = injectGSAP(
    () => {
      this.calls++;
      gsap.to(this.box().nativeElement, { x: this.open() ? 100 : 0, duration: 1 });
    },
    { scope: this.box },
  );
}

describe('injectGSAP', () => {
  it('runs the callback once after the first render', async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.calls).toBe(1);
    expect(gsap.getTweensOf(fixture.componentInstance.box().nativeElement).length).toBe(1);
  });

  it('re-runs automatically when a signal read inside the callback changes — no dependency array needed', async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.componentInstance.box().nativeElement;
    expect(fixture.componentInstance.calls).toBe(2);
    // the previous run's tween was reverted, so exactly one (the new) tween remains
    expect(gsap.getTweensOf(el).length).toBe(1);
  });

  it('reverts the gsap context — and everything it created — on destroy', async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.componentInstance.box().nativeElement;
    fixture.destroy();

    expect(gsap.getTweensOf(el).length).toBe(0);
  });

  it('contextSafe tracks tweens created outside the reactive callback in the same context', async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.componentInstance.box().nativeElement;
    const onClick = fixture.componentInstance.gsapHandle.contextSafe(() =>
      gsap.to(el, { rotation: 90, duration: 1 }),
    );
    onClick();

    expect(gsap.getTweensOf(el).length).toBe(2);

    fixture.destroy();
    expect(gsap.getTweensOf(el).length).toBe(0);
  });

  describe('scope', () => {
    it('accepts a plain Element', async () => {
      const host = document.createElement('div');
      host.innerHTML = '<div class="scoped"></div>';
      document.body.appendChild(host);

      const injector: Injector = TestBed.inject(Injector);
      TestBed.runInInjectionContext(() =>
        injectGSAP(() => void gsap.to('.scoped', { x: 10, duration: 1 }), {
          scope: host,
          injector,
        }),
      );
      TestBed.tick();

      expect(gsap.getTweensOf(host.querySelector('.scoped')).length).toBe(1);
      host.remove();
    });

    it('accepts a plain ElementRef', async () => {
      const host = document.createElement('div');
      host.innerHTML = '<div class="scoped-ref"></div>';
      document.body.appendChild(host);

      const injector: Injector = TestBed.inject(Injector);
      TestBed.runInInjectionContext(() =>
        injectGSAP(() => void gsap.to('.scoped-ref', { x: 10, duration: 1 }), {
          scope: { nativeElement: host } as ElementRef<Element>,
          injector,
        }),
      );
      TestBed.tick();

      expect(gsap.getTweensOf(host.querySelector('.scoped-ref')).length).toBe(1);
      host.remove();
    });

    it('runs unscoped when no scope is given', async () => {
      const injector: Injector = TestBed.inject(Injector);
      const callback = vi.fn();

      TestBed.runInInjectionContext(() => injectGSAP(callback, { injector }));
      TestBed.tick();

      expect(callback).toHaveBeenCalled();
    });

    it('waits for a scope signal to resolve rather than running unscoped', async () => {
      const injector: Injector = TestBed.inject(Injector);
      const host = document.createElement('div');
      host.innerHTML = '<div class="late"></div>';
      document.body.appendChild(host);
      const scope = signal<Element | undefined>(undefined);
      const callback = vi.fn(() => void gsap.to('.late', { x: 10, duration: 1 }));

      TestBed.runInInjectionContext(() => injectGSAP(callback, { scope, injector }));
      TestBed.tick();

      // Running now would let '.late' match anywhere in the document.
      expect(callback).not.toHaveBeenCalled();

      scope.set(host);
      TestBed.tick();

      expect(callback).toHaveBeenCalledTimes(1);
      expect(gsap.getTweensOf(host.querySelector('.late')).length).toBe(1);
      host.remove();
    });
  });

  it('contextSafe calls straight through before the context exists', () => {
    const injector: Injector = TestBed.inject(Injector);
    const handle = TestBed.runInInjectionContext(() => injectGSAP(() => undefined, { injector }));

    // No render has happened yet, so there is no context to add to — the
    // wrapper must still call the function rather than swallowing it.
    expect(handle.context()).toBeUndefined();
    expect(handle.contextSafe((value: number) => value * 2)(21)).toBe(42);
  });

  describe('cleanup return', () => {
    it('runs a returned function before each re-run and on destroy', async () => {
      const log: string[] = [];

      @Component({ template: '' })
      class CleanupHost {
        step = signal(0);
        anim = injectGSAP(() => {
          const step = this.step();
          log.push(`run ${step}`);
          return () => {
            log.push(`clean ${step}`);
          };
        });
      }

      const fixture = TestBed.createComponent(CleanupHost);
      await fixture.whenStable();
      fixture.componentInstance.step.set(1);
      await fixture.whenStable();
      expect(log).toEqual(['run 0', 'clean 0', 'run 1']);

      fixture.destroy();
      expect(log).toEqual(['run 0', 'clean 0', 'run 1', 'clean 1']);
    });

    it('still accepts a concise callback that returns its tween', async () => {
      const target = { x: 0 };

      @Component({ template: '' })
      class ConciseHost {
        anim = injectGSAP(() => gsap.to(target, { x: 1, duration: 1 }));
      }

      const fixture = TestBed.createComponent(ConciseHost);
      await fixture.whenStable();
      expect(gsap.getTweensOf(target).length).toBe(1);
      fixture.destroy();
      expect(gsap.getTweensOf(target).length).toBe(0);
    });
  });

  describe('revertOnUpdate: false', () => {
    // Tweens are 1000s long, so a real frame in between can't move them noticeably.
    @Component({ template: `<div #box style="opacity: 0.9"></div>` })
    class FadeHost {
      box = viewChild.required<ElementRef<HTMLElement>>('box');
      target = signal(0.1);
      log: string[] = [];
      tween!: gsap.core.Tween;

      anim = injectGSAP(
        () => {
          const opacity = this.target();
          this.tween = gsap.to(this.box().nativeElement, { opacity, duration: 1000 });
          return () => {
            this.log.push(`clean ${opacity}, now ${this.target()}`);
          };
        },
        { revertOnUpdate: false },
      );
    }

    async function createFade() {
      const fixture = TestBed.createComponent(FadeHost);
      await fixture.whenStable();
      const host = fixture.componentInstance;
      const el = host.box().nativeElement;
      return { fixture, host, el, opacity: () => Number(el.style.opacity) };
    }

    it('carries on from where the element is instead of starting over', async () => {
      const { fixture, host, el, opacity } = await createFade();
      const first = host.tween.progress(0.5);
      const midway = opacity();
      expect(midway).toBeLessThan(0.9);
      expect(midway).toBeGreaterThan(0.1);

      host.target.set(0.8);
      await fixture.whenStable();
      expect(host.tween).not.toBe(first);
      expect(opacity()).toBeCloseTo(midway, 1);
      // The first tween would otherwise keep pulling towards its own target.
      expect(gsap.getTweensOf(el)).toEqual([host.tween]);
      expect(first.isActive()).toBe(false);

      host.tween.progress(1);
      expect(opacity()).toBe(0.8);
    });

    it('puts everything back on destroy, however often it re-ran', async () => {
      const { fixture, host, el, opacity } = await createFade();
      for (const target of [0.7, 0.3, 0.5]) {
        host.tween.progress(0.5);
        host.target.set(target);
        await fixture.whenStable();
      }
      host.anim
        .contextSafe(() => gsap.to(el, { opacity: 0, duration: 1000 }))()
        .progress(1);
      expect(opacity()).toBe(0);

      fixture.destroy();
      expect(opacity()).toBe(0.9);
      expect(gsap.getTweensOf(el).length).toBe(0);
      expect(host.anim.context()).toBeUndefined();
    });

    it('still calls a returned function every time, without tracking what it reads', async () => {
      const { fixture, host } = await createFade();
      host.target.set(0.5);
      await fixture.whenStable();
      expect(host.log).toEqual(['clean 0.1, now 0.5']);

      fixture.destroy();
      expect(host.log).toEqual(['clean 0.1, now 0.5', 'clean 0.5, now 0.5']);
    });

    it('does not re-run because of a signal only the returned function reads', async () => {
      const unrelated = signal(0);
      let runs = 0;

      @Component({ template: '' })
      class CleanupReadsHost {
        step = signal(0);
        anim = injectGSAP(
          () => {
            this.step();
            runs++;
            return () => unrelated();
          },
          { revertOnUpdate: false },
        );
      }

      const fixture = TestBed.createComponent(CleanupReadsHost);
      await fixture.whenStable();
      fixture.componentInstance.step.set(1);
      await fixture.whenStable();
      expect(runs).toBe(2);

      unrelated.set(1);
      await fixture.whenStable();
      expect(runs).toBe(2);
    });

    it('stops timelines as a whole and starts scroll-driven animations over', async () => {
      const restoreMedia = stubMatchMedia(false);
      gsap.registerPlugin(ScrollTrigger);
      const target = { x: 0, y: 0 };
      const scrolled = { x: 0 };
      const timelines: gsap.core.Timeline[] = [];

      @Component({ template: '<div #box></div>' })
      class MixedHost {
        box = viewChild.required<ElementRef<HTMLElement>>('box');
        step = signal(0);
        anim = injectGSAP(
          () => {
            const x = this.step() ? 0 : 100;
            const trigger = this.box().nativeElement;
            timelines.push(
              gsap
                .timeline()
                .to(target, { x, duration: 1000 })
                .add(gsap.timeline().to(target, { y: x, duration: 1000 }), 0),
            );
            gsap
              .timeline({ scrollTrigger: { trigger, scrub: true } })
              .to(scrolled, { x: 1, duration: 1 });
          },
          { revertOnUpdate: false },
        );
      }

      const fixture = TestBed.createComponent(MixedHost);
      await fixture.whenStable();
      timelines[0].progress(0.5);
      const midway = { ...target };
      expect(midway.x).toBeGreaterThan(0);
      expect(midway.y).toBeGreaterThan(0);

      fixture.componentInstance.step.set(1);
      await fixture.whenStable();
      expect(target.x).toBeCloseTo(midway.x, 0);
      expect(target.y).toBeCloseTo(midway.y, 0);
      expect(timelines[0].isActive()).toBe(false);
      expect(ScrollTrigger.getAll().length).toBe(1);

      fixture.destroy();
      expect(target).toEqual(expect.objectContaining({ x: 0, y: 0 }));
      expect(ScrollTrigger.getAll().length).toBe(0);
      restoreMedia();
    });

    it('starts over when the scope element is replaced', async () => {
      const outside = { x: 0 };

      @Component({
        template: `@if (shown()) {
          <div #scope></div>
        }`,
      })
      class ReplacedScopeHost {
        shown = signal(true);
        scope = viewChild<ElementRef<HTMLElement>>('scope');
        tween!: gsap.core.Tween;
        anim = injectGSAP(
          () => {
            this.tween = gsap.to(outside, { x: 100, duration: 1000 });
          },
          { scope: this.scope, revertOnUpdate: false },
        );
      }

      const fixture = TestBed.createComponent(ReplacedScopeHost);
      await fixture.whenStable();
      const { shown, anim } = fixture.componentInstance;
      const first = anim.context();
      fixture.componentInstance.tween.progress(0.5);
      expect(outside.x).toBeGreaterThan(0);

      shown.set(false);
      await fixture.whenStable();
      expect(anim.context()).toBeUndefined();
      expect(outside.x).toBe(0);

      shown.set(true);
      await fixture.whenStable();
      expect(anim.context()).toBeDefined();
      expect(anim.context()).not.toBe(first);
      expect(gsap.getTweensOf(outside).length).toBe(1);
    });

    it('reverts everything when a re-run throws, and recovers on the next one', async () => {
      const target = { x: 0 };
      const handleError = vi.fn();

      @Component({ template: '' })
      class FailingHost {
        step = signal(0);
        tween!: gsap.core.Tween;
        anim = injectGSAP(
          () => {
            const step = this.step();
            this.tween = gsap.to(target, { x: 100, duration: 1000 });
            if (step === 1) {
              throw new Error('second run failed');
            }
          },
          { revertOnUpdate: false },
        );
      }

      TestBed.configureTestingModule({
        rethrowApplicationErrors: false,
        providers: [{ provide: ErrorHandler, useValue: { handleError } }],
      });
      const fixture = TestBed.createComponent(FailingHost);
      await fixture.whenStable();
      const host = fixture.componentInstance;
      host.tween.progress(0.5);

      host.step.set(1);
      await fixture.whenStable();
      expect(handleError).toHaveBeenCalledTimes(1);
      expect(target.x).toBe(0);
      expect(gsap.getTweensOf(target).length).toBe(0);
      expect(host.anim.context()).toBeUndefined();

      host.step.set(2);
      await fixture.whenStable();
      expect(gsap.getTweensOf(target)).toEqual([host.tween]);
      expect(host.anim.context()).toBeDefined();
    });
  });

  describe('when a function throws', () => {
    /** gsap records every tween created while a context is current. */
    function isRecordedIn(context: gsap.Context): boolean {
      const stray = gsap.to({ x: 0 }, { x: 1, duration: 1 });
      const recorded = context['getTweens']().includes(stray);
      stray.kill();
      return recorded;
    }

    it('reverts what the callback had created and surfaces the error', async () => {
      const target = { x: 0 };
      const handleError = vi.fn();
      let context!: gsap.Context;

      @Component({ template: '' })
      class ThrowingHost {
        anim = injectGSAP((self) => {
          context = self;
          gsap.to(target, { x: 1, duration: 1 });
          throw new Error('callback failed');
        });
      }

      TestBed.configureTestingModule({
        rethrowApplicationErrors: false,
        providers: [{ provide: ErrorHandler, useValue: { handleError } }],
      });
      const fixture = TestBed.createComponent(ThrowingHost);
      await fixture.whenStable();

      expect(handleError).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'callback failed' }),
      );
      expect(gsap.getTweensOf(target).length).toBe(0);
      expect(isRecordedIn(context)).toBe(false);
      expect(fixture.componentInstance.anim.context()).toBeUndefined();
    });

    it('rethrows from contextSafe, keeping existing animations and releasing the context', async () => {
      const fixture = TestBed.createComponent(TestHost);
      await fixture.whenStable();
      const { gsapHandle, box } = fixture.componentInstance;

      const handler = gsapHandle.contextSafe(() => {
        throw new Error('handler failed');
      });

      expect(handler).toThrow('handler failed');
      expect(gsap.getTweensOf(box().nativeElement).length).toBe(1);
      expect(isRecordedIn(gsapHandle.context()!)).toBe(false);
    });
  });

  it('contextSafe wakes the ticker outside the Angular zone but keeps the handler inside', async () => {
    const fixture = TestBed.createComponent(TestHost);
    await fixture.whenStable();
    const log: string[] = [];
    const zone = TestBed.inject(NgZone);
    vi.spyOn(NgZone, 'isInAngularZone').mockReturnValue(true);
    vi.spyOn(gsap.ticker, 'wake').mockImplementation(() => void log.push('wake'));
    vi.spyOn(zone, 'runOutsideAngular').mockImplementation((fn) => {
      log.push('leave zone');
      const result = fn();
      log.push('back in zone');
      return result;
    });

    fixture.componentInstance.gsapHandle.contextSafe(() => log.push('handler'))();

    expect(log).toEqual(['leave zone', 'wake', 'back in zone', 'handler']);
    vi.restoreAllMocks();
  });
});
