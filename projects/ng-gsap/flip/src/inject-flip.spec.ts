import type { ElementRef, TemplateRef, ViewRef } from '@angular/core';
import {
  Component,
  ErrorHandler,
  Injector,
  ViewContainerRef,
  effect,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { Flip } from 'gsap/Flip';
import { provideGsap } from 'ng-gsap';
import { fakeLayout, hasLayout } from '../../spec-helpers/layout';
import { stubMatchMedia } from '../../spec-helpers/match-media';
import { advanceGsap, provideGsapTesting } from '../../testing/src/provide-gsap-testing';
import type { InjectFlipOptions } from './inject-flip';
import { injectFlip } from './inject-flip';

/** Read by the hosts when they are created, so set it before `render()`. */
let options: InjectFlipOptions = {};

@Component({
  selector: 'flip-list',
  styles: `
    .list {
      width: 300px;
    }
    .list.wide .card {
      width: 200px;
    }
    .card {
      width: 100px;
      height: 40px;
    }
  `,
  template: `<div class="list" [class.wide]="wide()">
    @for (item of items(); track item) {
      <div class="card" [id]="item">{{ item }}</div>
    }
  </div>`,
})
class List {
  items = signal(['a', 'b', 'c']);
  wide = signal(false);
  flip = injectFlip('.card', () => [this.items(), this.wide()], {
    duration: 1,
    ease: 'none',
    ...options,
  });
}

const query = <T extends HTMLElement>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`No element matches ${selector}`);
  }
  return element;
};
const all = (selector = '.card') => [...document.querySelectorAll<HTMLElement>(selector)];
const names = (selector?: string) => all(selector).map((el) => el.textContent.trim());
// jsdom has no computed opacity unless it is set.
const opacity = (el: Element) => Number(getComputedStyle(el).opacity || 1);
/** How far the element's Flip is. `Flip.isFlipping()` is no use while gsap is paused. */
const progress = (target: string | Element) => Flip.getByTarget(target)?.progress();
const box = (target: string | Element) => {
  const el = typeof target === 'string' ? query(target) : target;
  const { left, top, width, height } = el.getBoundingClientRect();
  return { left, top, width, height };
};

type Box = ReturnType<typeof box>;

/** Flip measures from whole-pixel offsets, so it can be half a pixel out. */
function expectSameBox(actual: Box, expected: Box, tolerance = 0.5): void {
  for (const side of ['left', 'top', 'width', 'height'] as const) {
    expect(
      Math.abs(actual[side] - expected[side]),
      `${side}: ${actual[side]} instead of ${expected[side]}`,
    ).toBeLessThanOrEqual(tolerance);
  }
}

async function render<T>(type: new () => T): Promise<ComponentFixture<T>> {
  const fixture = TestBed.createComponent(type);
  await fixture.whenStable();
  return fixture;
}

describe('injectFlip', () => {
  const errors: unknown[] = [];
  let restoreLayout: () => void;

  beforeEach(() => {
    options = {};
    errors.length = 0;
    restoreLayout = fakeLayout();
    TestBed.configureTestingModule({
      providers: [
        provideGsapTesting(),
        { provide: ErrorHandler, useValue: { handleError: (e: unknown) => errors.push(e) } },
      ],
      rethrowApplicationErrors: false,
    });
  });

  afterEach(() => {
    restoreLayout();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.querySelectorAll('.stray').forEach((el) => el.remove());
  });

  describe('moving', () => {
    it('leaves the first render alone', async () => {
      await render(List);

      expect(all().map(progress)).toEqual([undefined, undefined, undefined]);
      expect(all().map((el) => el.getAttribute('style'))).toEqual([null, null, null]);
    });

    it('animates a change, and leaves no styles behind', async () => {
      const fixture = await render(List);
      const { items } = fixture.componentInstance;

      items.set(['c', 'a', 'b']);
      await fixture.whenStable();

      expect(names()).toEqual(['c', 'a', 'b']);
      expect(progress('#a')).toBe(0);
      advanceGsap(500);
      expect(progress('#a')).toBeCloseTo(0.5);
      advanceGsap(600);

      expect(progress('#a')).toBe(1);
      expect(all().map((el) => el.getAttribute('style') || null)).toEqual([null, null, null]);
    });

    it('starts over from the next change', async () => {
      const fixture = await render(List);
      const { items } = fixture.componentInstance;

      for (const order of [
        ['c', 'a', 'b'],
        ['b', 'c', 'a'],
        ['a', 'b', 'c'],
      ]) {
        items.set(order);
        await fixture.whenStable();
        advanceGsap(300);
        expect(progress('#a')).toBeCloseTo(0.3);
      }
    });

    it('passes Flip.from() options through', async () => {
      const onComplete = vi.fn();
      options = { duration: 0.2, onComplete };
      const fixture = await render(List);

      fixture.componentInstance.items.set(['c', 'a', 'b']);
      await fixture.whenStable();
      expect(Flip.getByTarget('#a')?.duration()).toBeCloseTo(0.2);
      advanceGsap(300);

      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('leaves other components alone', async () => {
      const first = await render(List);
      const second = await render(List);
      const [ours, theirs] = [first, second].map(
        (f) => f.nativeElement.querySelector('.card') as HTMLElement,
      );

      first.componentInstance.items.set(['b', 'a', 'c']);
      await first.whenStable();

      expect(progress(ours)).toBe(0);
      expect(progress(theirs)).toBeUndefined();
    });
  });

  describe('new elements', () => {
    it('fades them in by default, along with the move', async () => {
      const fixture = await render(List);

      fixture.componentInstance.items.set(['new', 'a', 'b', 'c']);
      await fixture.whenStable();

      expect(opacity(query('#new'))).toBe(0);
      advanceGsap(500);
      expect(opacity(query('#new'))).toBeCloseTo(0.5);
      advanceGsap(600);
      expect(opacity(query('#new'))).toBe(1);
      expect(query('#new').getAttribute('style') || null).toBeNull();
    });

    it('scales as well with scale: true, in both directions', async () => {
      options = { scale: true };
      const fixture = await render(List);
      const removed = query('#a');

      fixture.componentInstance.items.set(['new', 'b', 'c']);
      await fixture.whenStable();
      advanceGsap(500);

      expect(gsap.getProperty('#new', 'scale')).toBeCloseTo(0.9);
      if (hasLayout) {
        expect(gsap.getProperty(removed, 'scale')).toBeCloseTo(0.9);
      }
    });

    it('hands only the new ones to enter()', async () => {
      const enter = vi.fn((elements: Element[]) => gsap.from(elements, { autoAlpha: 0 }));
      options = { enter };
      const fixture = await render(List);
      expect(enter).not.toHaveBeenCalled();

      fixture.componentInstance.items.set(['x', 'a', 'y', 'b', 'c']);
      await fixture.whenStable();

      expect(enter).toHaveBeenCalledTimes(1);
      expect(enter.mock.calls[0][0]).toEqual([query('#x'), query('#y')]);
    });

    it('has them hidden before the browser can paint, whatever enter() does', async () => {
      options = { enter: (elements) => gsap.from(elements, { opacity: 0, duration: 1 }) };
      const fixture = await render(List);

      fixture.componentInstance.items.set(['new', 'a', 'b', 'c']);
      TestBed.tick();

      expect(opacity(query('#new'))).toBe(0);
    });

    it('shows them at once with enter: false', async () => {
      options = { enter: false };
      const fixture = await render(List);

      fixture.componentInstance.items.set(['new', 'a', 'b', 'c']);
      await fixture.whenStable();

      expect(opacity(query('#new'))).toBe(1);
    });

    it('fills an empty list', async () => {
      const fixture = await render(List);
      const { items } = fixture.componentInstance;
      items.set([]);
      await fixture.whenStable();
      advanceGsap(1000);

      items.set(['x', 'y']);
      await fixture.whenStable();
      advanceGsap(500);

      expect(all().map(opacity)).toEqual([expect.closeTo(0.5), expect.closeTo(0.5)]);
    });

    it('reports a throwing enter(), shows the element, and works the next time', async () => {
      const enter = vi.fn((elements: Element[]) => gsap.from(elements, { opacity: 0 }));
      enter.mockImplementationOnce(() => {
        throw new Error('enter failed');
      });
      options = { enter };
      const fixture = await render(List);
      const { items } = fixture.componentInstance;

      items.set(['new', 'a', 'b', 'c']);
      await fixture.whenStable();
      expect(errors).toEqual([new Error('enter failed')]);
      expect(opacity(query('#new'))).toBe(1);

      items.set(['newer', 'new', 'a', 'b', 'c']);
      await fixture.whenStable();
      expect(errors.length).toBe(1);
      expect(opacity(query('#newer'))).toBe(0);
    });

    it('does not re-run for a signal that only a callback reads', async () => {
      const distance = signal(20);
      const enter = vi.fn((elements: Element[]) => gsap.from(elements, { y: distance() }));
      const leave = vi.fn((elements: Element[]) => gsap.to(elements, { y: distance() }));
      options = { enter, leave };
      const fixture = await render(List);
      fixture.componentInstance.items.set(['new', 'b', 'c']);
      await fixture.whenStable();
      advanceGsap(200);

      distance.set(40);
      await fixture.whenStable();

      expect(enter).toHaveBeenCalledTimes(1);
      expect(leave).toHaveBeenCalledTimes(1);
      expect(progress('#b')).toBeCloseTo(0.2);
    });
  });

  describe('removed elements', () => {
    it('fades out the original element, then removes it', async () => {
      const fixture = await render(List);
      const removed = query('#b');
      const parent = removed.parentElement;

      fixture.componentInstance.items.set(['a', 'c']);
      await fixture.whenStable();

      expect(removed.parentElement).toBe(parent);
      expect(removed.hasAttribute('inert')).toBe(true);
      expect(removed.getAttribute('aria-hidden')).toBe('true');
      expect(removed.style.position).toBe('absolute');
      expect(opacity(removed)).toBe(1);
      advanceGsap(500);
      expect(opacity(removed)).toBeCloseTo(0.5);
      advanceGsap(600);

      expect(removed.isConnected).toBe(false);
      expect(names()).toEqual(['a', 'c']);
    });

    it('still removes it when gsap has shuffled the nodes around it', async () => {
      const fixture = await render(List);
      const removed = query('#b');
      fixture.componentInstance.items.set(['a', 'c']);
      await fixture.whenStable();

      // What gsap does to elements it can't measure: out of the page, and back again.
      removed.before(query('#c'));
      advanceGsap(1000);

      expect(removed.isConnected).toBe(false);
    });

    it('leaves nothing else in the DOM', async () => {
      const fixture = await render(List);
      const list = query('.list');
      const before = list.childNodes.length;

      fixture.componentInstance.items.set(['a', 'c']);
      await fixture.whenStable();
      advanceGsap(1100);

      expect(list.childNodes.length).toBe(before - 1);
    });

    it('removes them at once with leave: false', async () => {
      options = { leave: false };
      const fixture = await render(List);

      fixture.componentInstance.items.set(['a', 'c']);
      await fixture.whenStable();

      expect(names()).toEqual(['a', 'c']);
    });

    it('waits for the animation leave() returns', async () => {
      const leave = vi.fn((elements: Element[]) => gsap.to(elements, { y: 50, duration: 3 }));
      options = { leave };
      const fixture = await render(List);
      const removed = [query('#a'), query('#c')];

      fixture.componentInstance.items.set(['b']);
      await fixture.whenStable();

      expect(leave).toHaveBeenCalledTimes(1);
      expect(leave.mock.calls[0][0]).toEqual(removed);
      advanceGsap(2900);
      expect(removed.every((el) => el.isConnected)).toBe(true);
      advanceGsap(200);
      expect(removed.some((el) => el.isConnected)).toBe(false);
    });

    it('is not cut short by another change', async () => {
      const leave = vi.fn((elements: Element[]) =>
        gsap.to(elements, { opacity: 0, duration: 1, ease: 'none' }),
      );
      options = { leave };
      const fixture = await render(List);
      const { items } = fixture.componentInstance;
      const removed = query('#b');

      items.set(['a', 'c']);
      await fixture.whenStable();
      advanceGsap(400);
      items.set(['c', 'a']);
      await fixture.whenStable();

      expect(removed.isConnected).toBe(true);
      expect(opacity(removed)).toBeCloseTo(0.6);
      advanceGsap(400);
      expect(opacity(removed)).toBeCloseTo(0.2);
      advanceGsap(300);
      expect(removed.isConnected).toBe(false);
      expect(leave).toHaveBeenCalledTimes(1);
    });

    it('lets an item come back while its old element is still leaving', async () => {
      const fixture = await render(List);
      const { items } = fixture.componentInstance;
      const old = query('#b');

      items.set(['a', 'c']);
      await fixture.whenStable();
      advanceGsap(400);
      items.set(['a', 'b', 'c']);
      await fixture.whenStable();

      expect(names()).toEqual(['a', 'b', 'c', 'b']);
      advanceGsap(700);
      expect(old.isConnected).toBe(false);
      advanceGsap(500);
      expect(names()).toEqual(['a', 'b', 'c']);
      expect(opacity(query('#b'))).toBe(1);
    });

    it('empties a list', async () => {
      const fixture = await render(List);

      fixture.componentInstance.items.set([]);
      await fixture.whenStable();
      expect(names()).toEqual(['a', 'b', 'c']);
      advanceGsap(1100);

      expect(names()).toEqual([]);
    });

    it('reports a throwing leave(), and removes the element', async () => {
      options = {
        leave: () => {
          throw new Error('leave failed');
        },
      };
      const fixture = await render(List);

      fixture.componentInstance.items.set(['c', 'a']);
      await fixture.whenStable();

      expect(errors).toEqual([new Error('leave failed')]);
      expect(names()).toEqual(['c', 'a']);
      expect(all().map((el) => el.style.position)).toEqual(['', '']);
    });

    it('skips an element nobody could see', async () => {
      const fixture = await render(List);
      const hidden = query('#b');
      hidden.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);

      fixture.componentInstance.items.set(['a', 'c']);
      await fixture.whenStable();

      expect(hidden.isConnected).toBe(false);
    });

    it('copes with leave() destroying the component when it is done', async () => {
      options = {
        leave: (elements) =>
          gsap.to(elements, { opacity: 0, duration: 1, onComplete: () => fixture.destroy() }),
      };
      const fixture = await render(List);
      const removed = query('#b');
      fixture.componentInstance.items.set(['a', 'c']);
      await fixture.whenStable();

      advanceGsap(1000);

      expect(errors).toEqual([]);
      expect(removed.isConnected).toBe(false);
      expect(fixture.componentRef.hostView.destroyed).toBe(true);
    });

    it('takes them along when the component is destroyed', async () => {
      const fixture = await render(List);
      const removed = query('#b');
      const list = query('.list');
      fixture.componentInstance.items.set(['c', 'a']);
      await fixture.whenStable();
      advanceGsap(300);

      fixture.destroy();

      expect(list.contains(removed)).toBe(false);
      expect(gsap.globalTimeline.getChildren()).toEqual([]);
    });
  });

  describe('surroundings', () => {
    it('works with a signal that comes from a required input', async () => {
      @Component({
        selector: 'flip-child',
        template: `@for (item of items(); track item) {
          <div class="card" [id]="item">{{ item }}</div>
        }`,
      })
      class Child {
        items = input.required<string[]>();
        flip = injectFlip('.card', () => this.items(), { duration: 1, ease: 'none' });
      }
      @Component({ imports: [Child], template: `<flip-child [items]="items()" />` })
      class Parent {
        items = signal(['a', 'b', 'c']);
      }
      const fixture = await render(Parent);

      fixture.componentInstance.items.set(['new', 'c', 'a']);
      await fixture.whenStable();

      expect(errors).toEqual([]);
      expect(names()).toEqual(['new', 'c', 'a', 'b']);
      expect(opacity(query('#new'))).toBe(0);
      expect(progress('#a')).toBe(0);
    });

    it('waits for a scope inside @if, and does not animate its first appearance', async () => {
      const enter = vi.fn((elements: Element[]) => gsap.from(elements, { opacity: 0 }));

      @Component({
        template: `@if (open()) {
          <div #grid>
            @for (item of items(); track item) {
              <div class="card">{{ item }}</div>
            }
          </div>
        }`,
      })
      class Conditional {
        grid = viewChild<ElementRef<HTMLElement>>('grid');
        open = signal(false);
        items = signal(['a', 'b']);
        flip = injectFlip('.card', () => [this.open(), this.items()], { scope: this.grid, enter });
      }
      const fixture = await render(Conditional);
      const { open, items } = fixture.componentInstance;

      open.set(true);
      await fixture.whenStable();
      expect(names()).toEqual(['a', 'b']);
      expect(enter).not.toHaveBeenCalled();

      items.set(['a', 'b', 'c']);
      await fixture.whenStable();
      expect(enter).toHaveBeenCalledTimes(1);

      open.set(false);
      await fixture.whenStable();
      expect(names()).toEqual([]);
    });

    it('skips an element whose parent is gone too', async () => {
      @Component({
        template: `@if (open()) {
          <div><div class="card">a</div></div>
        }`,
      })
      class Wrapped {
        open = signal(true);
        flip = injectFlip('.card', () => this.open());
      }
      const fixture = await render(Wrapped);

      fixture.componentInstance.open.set(false);
      await fixture.whenStable();

      expect(names()).toEqual([]);
    });

    it('morphs between two elements with the same data-flip-id', async () => {
      const leave = vi.fn((elements: Element[]) => gsap.to(elements, { opacity: 0 }));

      @Component({
        template: `@if (open()) {
            <div class="card" data-flip-id="hero">big</div>
          } @else {
            <div class="card" data-flip-id="hero">small</div>
          }
          <p></p>`,
      })
      class Morph {
        open = signal(false);
        flip = injectFlip('.card', () => this.open(), { leave });
      }
      const fixture = await render(Morph);

      fixture.componentInstance.open.set(true);
      await fixture.whenStable();

      expect(names()).toEqual(['big']);
      expect(progress('.card')).toBe(0);
      expect(leave).not.toHaveBeenCalled();
    });

    it('lets go of an element that Angular puts back itself', async () => {
      @Component({
        template: `<div>
          <ng-template #tpl><div class="card" style="color: red">a</div></ng-template>
          <ng-container #slot />
        </div>`,
      })
      class Recycled {
        tpl = viewChild.required<TemplateRef<unknown>>('tpl');
        slot = viewChild.required('slot', { read: ViewContainerRef });
        shown = signal(true);
        view?: ViewRef;
        flip = injectFlip('.card', () => this.shown(), { duration: 1 });
        // Detaches the view and inserts the same one again, as virtual scrolling does.
        recycle = effect(() => {
          if (this.shown()) {
            this.view ??= this.tpl().createEmbeddedView({});
            this.slot().insert(this.view);
          } else {
            this.slot().detach();
          }
        });
      }
      const fixture = await render(Recycled);
      const { shown } = fixture.componentInstance;
      const card = query('.card');

      shown.set(false);
      await fixture.whenStable();
      expect(card.hasAttribute('inert')).toBe(true);
      advanceGsap(300);
      shown.set(true);
      await fixture.whenStable();

      expect(card.hasAttribute('inert')).toBe(false);
      expect(card.style.position).toBe('');
      advanceGsap(2000);
      expect(card.isConnected).toBe(true);
      expect(card.getAttribute('style')).toMatch(/^color: red;?$/);
    });

    it('keeps the styles of a child component whose last instance just left', async () => {
      @Component({
        selector: 'flip-badge',
        styles: `
          :host {
            display: block;
            height: 40px;
            color: rgb(1, 2, 3);
          }
        `,
        template: `badge`,
      })
      class Badge {}
      @Component({
        imports: [Badge],
        template: `<div>
          @for (item of items(); track item) {
            <flip-badge class="card" />
          }
        </div>`,
      })
      class Badges {
        items = signal([1, 2]);
        flip = injectFlip('.card', () => this.items(), { duration: 1 });
      }
      const styles = () =>
        [...document.head.querySelectorAll('style')].filter((el) =>
          el.textContent.includes('rgb(1, 2, 3)'),
        );
      const fixture = await render(Badges);
      expect(styles().length).toBe(1);
      const next = document.createElement('style');
      next.className = 'stray';
      styles()[0].after(next);

      fixture.componentInstance.items.set([]);
      await fixture.whenStable();

      expect(all().length).toBe(2);
      expect(styles()[0].nextSibling).toBe(next); // the order decides which rule wins
      expect(all().map((el) => getComputedStyle(el).color)).toEqual([
        'rgb(1, 2, 3)',
        'rgb(1, 2, 3)',
      ]);
      advanceGsap(1100);
      expect(styles()).toEqual([]);
    });

    it('takes an injector, and searches the whole page when that has no element', async () => {
      const card = document.createElement('div');
      card.className = 'card stray';
      document.body.append(card);
      const enter = vi.fn((elements: Element[]) => gsap.from(elements, { opacity: 0 }));
      const count = signal(1);
      injectFlip('.card', count, { injector: TestBed.inject(Injector), enter });
      TestBed.tick();

      const added = card.cloneNode() as HTMLElement;
      count.set(2);
      card.after(added);
      TestBed.tick();

      // Added before the measurement, so it was there all along: it moves, it doesn't enter.
      expect(enter).not.toHaveBeenCalled();
      expect(progress(card)).toBe(0);
    });

    it("uses gsap's defaults, and any element as the scope", async () => {
      const list = document.createElement('div');
      list.className = 'stray';
      list.innerHTML = '<div class="card">a</div>';
      document.body.append(list);
      const count = signal(1);
      injectFlip('.card', count, { injector: TestBed.inject(Injector), scope: list });
      TestBed.tick();
      const [old] = all();

      const swap = effect(
        () => {
          if (count() > 1) {
            list.innerHTML = '<div class="card">b</div>';
          }
        },
        { injector: TestBed.inject(Injector) },
      );
      count.set(2);
      TestBed.tick();

      expect(names()).toEqual(['b', 'a']);
      advanceGsap(250);
      expect(opacity(old)).toBeGreaterThan(0);
      expect(opacity(old)).toBeLessThan(1);
      advanceGsap(250); // 0.5s, unless you say otherwise
      expect(names()).toEqual(['b']);
      swap.destroy();
    });

    it('animates your own props along', async () => {
      options = { props: 'color' };
      const fixture = await render(List);
      const card = query('#a');
      card.style.color = 'rgb(0, 0, 0)';
      const { items } = fixture.componentInstance;
      const recolor = effect(
        () => {
          if (items().length === 2) {
            card.style.color = 'rgb(200, 0, 0)';
          }
        },
        { injector: TestBed.inject(Injector) },
      );

      items.set(['a', 'b']);
      await fixture.whenStable();
      advanceGsap(500);

      expect(getComputedStyle(card).color).toBe('rgb(100, 0, 0)');
      recolor.destroy();
    });

    it('asks for an injector outside an injection context', () => {
      expect(() => injectFlip('.card', () => 0)).toThrow(/NG0203/);
    });
  });

  describe('settings', () => {
    it('never measures on the server', async () => {
      vi.stubGlobal('ngServerMode', true); // what Angular itself checks
      const getState = vi.spyOn(Flip, 'getState');
      const fixture = await render(List);

      fixture.componentInstance.items.set(['c', 'a']);
      await fixture.whenStable();

      expect(names()).toEqual(['c', 'a']);
      expect(getState).not.toHaveBeenCalled();
    });
  });

  // jsdom has no layout, so where things are only means something in a browser.
  describe.skipIf(!hasLayout)('layout', () => {
    it('glides from the old place to the new one', async () => {
      const fixture = await render(List);
      const from = box('#a');
      const to = box('#c');

      fixture.componentInstance.items.set(['c', 'b', 'a']);
      await fixture.whenStable();

      expectSameBox(box('#a'), from);
      advanceGsap(500);
      expectSameBox(box('#a'), { ...from, top: (from.top + to.top) / 2 });
      advanceGsap(600);
      expectSameBox(box('#a'), to);
    });

    it('animates size, from any of several signals', async () => {
      const fixture = await render(List);
      const { items, wide } = fixture.componentInstance;

      wide.set(true);
      items.set(['b', 'a', 'c']);
      await fixture.whenStable();

      expect(box('#a').width).toBeCloseTo(100, 0);
      advanceGsap(500);
      expect(box('#a').width).toBeCloseTo(150, 0);
      expect(box('#a').top).toBeCloseTo(box('#b').top, 0);
      advanceGsap(600);
      expect(box('#a').width).toBe(200);
    });

    for (const [name, setting] of Object.entries({
      'by default': {},
      'with scale: true': { scale: true },
      'with simple: true': { simple: true },
    })) {
      it(`does not jump when interrupted, ${name}`, async () => {
        options = setting;
        const fixture = await render(List);
        const { items, wide } = fixture.componentInstance;
        items.set(['new', 'c', 'b', 'a']);
        wide.set(true);
        await fixture.whenStable();
        advanceGsap(300);
        const ids = ['#a', '#b', '#c', '#new'];
        const before = ids.map(box);
        expect(before[3].width).toBeCloseTo('scale' in setting ? 172 : 200, 0);

        items.set(['a', 'new', 'b', 'c']);
        await fixture.whenStable();

        ids.forEach((id, i) => expectSameBox(box(id), before[i]));
        expect(opacity(query('#new'))).toBeCloseTo(0.3);
        advanceGsap(1100);
        expect(all().map((el) => el.getAttribute('style') || null)).toEqual(ids.map(() => null));
      });
    }

    it('fades out from where a moving element was', async () => {
      const fixture = await render(List);
      const { items, wide } = fixture.componentInstance;
      items.set(['c', 'b', 'a']);
      wide.set(true);
      await fixture.whenStable();
      advanceGsap(300);
      const removed = query('#a');
      const before = box(removed);

      items.set(['c', 'b']);
      await fixture.whenStable();

      expect(removed.isConnected).toBe(true);
      expectSameBox(box(removed), before);
    });

    it('fades out from where a fade-in had got to', async () => {
      const fixture = await render(List);
      const { items } = fixture.componentInstance;
      items.set(['new', 'a', 'b', 'c']);
      await fixture.whenStable();
      advanceGsap(400);
      const removed = query('#new');
      const before = box(removed);

      items.set(['a', 'b', 'c']);
      await fixture.whenStable();

      expect(opacity(removed)).toBeCloseTo(0.4);
      expectSameBox(box(removed), before);
    });

    it('sees the old layout when a parent changes it in the same tick', async () => {
      const open = signal(false);

      @Component({
        selector: 'flip-below',
        template: `<div class="card" style="height: 40px">a</div>`,
      })
      class Below {
        flip = injectFlip('.card', open, { duration: 1, ease: 'none' });
      }
      @Component({
        imports: [Below],
        template: `<div [style.height.px]="open() ? 200 : 0"></div>
          <flip-below />`,
      })
      class Parent {
        open = open;
      }
      const fixture = await render(Parent);
      const before = box('.card');

      open.set(true);
      await fixture.whenStable();

      expectSameBox(box('.card'), before);
      advanceGsap(500);
      expectSameBox(box('.card'), { ...before, top: before.top + 100 });
    });

    const containers = {
      static: '',
      'positioned with borders': 'position: relative; border: 7px solid; padding: 11px;',
      scrolled: 'position: relative; border: 3px solid; height: 70px; overflow: auto;',
      'scrolled, not positioned': 'height: 70px; overflow: auto;',
      grid: 'display: grid; grid-template-columns: 1fr 1fr; gap: 9px;',
      'centered flex': 'display: flex; justify-content: center; align-items: end; height: 120px;',
      transformed: 'transform: translate(13px, 5px) scale(0.5);',
    };

    for (const [name, style] of Object.entries(containers)) {
      it(`keeps a removed element in place: ${name}`, async () => {
        @Component({
          template: `<div class="box" [style]="style">
            @for (item of items(); track item) {
              <div class="card" style="height: 40px; margin: 5px; min-width: 50px">{{ item }}</div>
            }
          </div>`,
        })
        class Box {
          style = style;
          items = signal([1, 2, 3, 4]);
          flip = injectFlip('.card', () => this.items(), { duration: 1 });
        }
        const fixture = await render(Box);
        query('.box').scrollTop = 25;
        const removed = all()[1];
        const before = box(removed);

        fixture.componentInstance.items.set([1, 3, 4]);
        await fixture.whenStable();

        expect(removed.isConnected).toBe(true);
        expectSameBox(box(removed), before);
      });
    }

    it('handles lists inside lists', async () => {
      @Component({
        styles: `
          .card {
            padding: 10px;
            width: 200px;
          }
          .card .card {
            width: 100px;
          }
        `,
        template: `@for (group of groups(); track group.name) {
          <div class="card" [id]="group.name">
            @for (item of group.items; track item) {
              <div class="card" [id]="item">{{ item }}</div>
            }
          </div>
        }`,
      })
      class Nested {
        groups = signal([
          { name: 'one', items: ['a', 'b'] },
          { name: 'two', items: ['c', 'd'] },
        ]);
        flip = injectFlip('.card', () => this.groups(), { duration: 1, nested: true });
      }
      const fixture = await render(Nested);
      const ids = ['#one', '#two', '#a', '#c', '#d'];
      const before = ids.map(box);
      const removed = query('#b');
      const removedBox = box(removed);

      fixture.componentInstance.groups.set([
        { name: 'two', items: ['d', 'c'] },
        { name: 'one', items: ['a'] },
      ]);
      await fixture.whenStable();

      ids.forEach((id, i) => expectSameBox(box(id), before[i]));
      expectSameBox(box(removed), removedBox);
      advanceGsap(1100);
      expect(removed.isConnected).toBe(false);

      // The whole group leaves as one: what's inside isn't animated separately.
      const group = query('#one');
      fixture.componentInstance.groups.set([{ name: 'two', items: ['d', 'c'] }]);
      await fixture.whenStable();
      expect(group.isConnected).toBe(true);
      expect(query('#a').hasAttribute('inert')).toBe(false);
    });

    it('keeps what was drawn on a canvas, and does not reload an image', async () => {
      const pixel =
        'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

      @Component({
        template: `<div>
          @for (item of items(); track item) {
            <div class="card">
              <canvas width="10" height="10"></canvas><img alt="" [src]="src" />
            </div>
          }
        </div>`,
      })
      class Media {
        src = pixel;
        items = signal([1]);
        flip = injectFlip('.card', () => this.items(), { duration: 1 });
      }
      const fixture = await render(Media);
      const context = query<HTMLCanvasElement>('canvas').getContext('2d');
      context?.fillRect(0, 0, 10, 10);
      const image = query<HTMLImageElement>('img');
      await image.decode();

      fixture.componentInstance.items.set([]);
      await fixture.whenStable();

      expect(image.isConnected && image.complete && image.naturalWidth).toBe(1);
      expect(context?.canvas.isConnected).toBe(true);
      expect(context?.getImageData(5, 5, 1, 1).data[3]).toBe(255);
    });

    it('does not replay a CSS entrance on the way out', async () => {
      @Component({
        styles: `
          @keyframes pop {
            from {
              transform: translateX(500px);
            }
          }
          .card {
            height: 40px;
            animation: pop 1s;
          }
        `,
        template: `<div>
          @for (item of items(); track item) {
            <div class="card">{{ item }}</div>
          }
        </div>`,
      })
      class Popping {
        items = signal([1]);
        flip = injectFlip('.card', () => this.items(), { duration: 1 });
      }
      const fixture = await render(Popping);
      const removed = query('.card');
      removed.getAnimations().forEach((animation) => animation.finish());
      const before = box(removed);

      fixture.componentInstance.items.set([]);
      await fixture.whenStable();

      expectSameBox(box(removed), before);
      expect(removed.getAnimations()).toEqual([]);
    });
  });
});

// Real time, because these are about gsap's own clock.
describe('injectFlip on the real clock', () => {
  let restoreLayout: () => void;

  beforeEach(() => {
    options = {};
    restoreLayout = fakeLayout();
  });
  afterEach(() => restoreLayout());

  it('jumps to the new layout with reduced motion', async () => {
    const restoreMotion = stubMatchMedia(true);
    TestBed.configureTestingModule({ providers: [provideGsap({ respectReducedMotion: true })] });
    const fixture = await render(List);

    fixture.componentInstance.items.set(['new', 'c', 'a']);
    await fixture.whenStable();
    await vi.waitFor(() => expect(names()).toEqual(['new', 'c', 'a']), { timeout: 500 });

    await vi.waitFor(() => expect(opacity(query('#new'))).toBe(1), { timeout: 500 });
    TestBed.resetTestingModule();
    restoreMotion();
  });

  it('cleans up even when there is nothing to animate', async () => {
    options = { enter: false };
    const fixture = await render(List);
    fixture.componentInstance.items.set([]);
    await fixture.whenStable();

    fixture.componentInstance.items.set(['new']);
    await fixture.whenStable();

    await vi.waitFor(() => expect(query('#new').getAttribute('style') || null).toBeNull(), {
      timeout: 500,
    });
  });
});
