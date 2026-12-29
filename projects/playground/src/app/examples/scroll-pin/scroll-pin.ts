import type { ElementRef } from '@angular/core';
import { Component, computed, viewChild } from '@angular/core';
import { injectScrollTrigger } from 'ng-gsap/scroll-trigger';
import { CodePreview } from '../../shared/code-preview/code-preview';
import { ExamplePage } from '../../shared/example-page/example-page';

interface Chapter {
  title: string;
  body: string;
}

const CHAPTERS: Chapter[] = [
  {
    title: 'Scroll down',
    body: "The page keeps moving. This panel doesn't.",
  },
  {
    title: 'Signals drive it',
    body: 'progress() picks the chapter and its fade.',
  },
  {
    title: 'Keep scrolling',
    body: 'ScrollTrigger does the pinning. ng-gsap hands you the numbers.',
  },
  {
    title: "You're through",
    body: 'The panel lets go here, and the page carries on.',
  },
];

/**
 * Fraction of the scroll held at each end so the first and last chapters get a
 * moment on screen. Without it they peak only at progress 0 and 1 exactly —
 * which is to say, never.
 */
const HOLD = 0.12;

const SNIPPET = `private story = viewChild.required<ElementRef>('story');

protected scroll = injectScrollTrigger({
  trigger: this.story,
  start: 'top top+=48', // pin 48px below the top
  end: '+=200%',        // stay pinned for two screens of scrolling
  pin: true,
});

// 0 is the first chapter, 3 the last. HOLD keeps both on screen a bit longer
private position = computed(() => {
  const eased = (this.scroll.progress() - HOLD) / (1 - HOLD * 2);
  return Math.min(1, Math.max(0, eased)) * (CHAPTERS.length - 1);
});

// neighbours crossfade and always add up to 1
protected opacityFor(index: number): number {
  return Math.max(0, 1 - Math.abs(this.position() - index));
}`;

@Component({
  selector: 'app-scroll-pin',
  imports: [CodePreview, ExamplePage],
  templateUrl: './scroll-pin.html',
  styleUrl: './scroll-pin.scss',
})
export class ScrollPin {
  protected readonly snippet = SNIPPET;
  protected readonly chapters = CHAPTERS;
  private readonly story = viewChild.required<ElementRef<HTMLElement>>('story');

  protected readonly scroll = injectScrollTrigger({
    trigger: this.story,
    start: 'top top+=48',
    end: '+=200%',
    pin: true,
  });

  /**
   * Raw progress remapped onto the chapter indices, with a hold at each end.
   * 0 → first chapter, CHAPTERS.length - 1 → last.
   */
  private readonly position = computed(() => {
    const eased = (this.scroll.progress() - HOLD) / (1 - HOLD * 2);
    return Math.min(1, Math.max(0, eased)) * (this.chapters.length - 1);
  });

  protected readonly activeIndex = computed(() => Math.round(this.position()));

  protected opacityFor(index: number): number {
    return Math.max(0, 1 - Math.abs(this.position() - index));
  }
}
