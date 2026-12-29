import type { ElementRef } from '@angular/core';
import { Component, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { Observer } from 'gsap/Observer';
import { injectGSAP } from 'ng-gsap';
import { CodePreview } from '../../shared/code-preview/code-preview';
import { ExamplePage } from '../../shared/example-page/example-page';

gsap.registerPlugin(Observer);

const SNIPPET = `gsap.registerPlugin(Observer);

protected index = signal(0);
private shown = 0;

constructor() {
  // In: swipe, drag or trackpad, and index() changes
  injectGSAP(() => {
    Observer.create({
      target: this.stage().nativeElement,
      type: 'wheel,touch,pointer',
      wheelSpeed: -1, // make scrolling right mean the same as dragging left
      tolerance: 30,
      onLeft: () => this.go(1),
      onRight: () => this.go(-1),
    });
  });

  // Out: index() changes, and the track slides
  injectGSAP(() => {
    const index = this.index();
    gsap.fromTo('.track',
      { xPercent: -100 * this.shown },
      { xPercent: -100 * index, duration: 0.6, ease: 'power3.inOut' },
    );
    this.shown = index;
  }, { scope: this.stage });
}`;

const SECTIONS = [
  { title: 'Observe', text: 'One stream for touch, mouse and trackpad' },
  { title: 'Signal', text: 'A gesture only writes index()' },
  { title: 'Animate', text: 'The track follows the signal' },
  { title: 'Clean up', text: 'The Observer dies with the component' },
];

@Component({
  selector: 'app-observer-sections',
  imports: [CodePreview, ExamplePage],
  templateUrl: './observer-sections.html',
  styleUrl: './observer-sections.scss',
})
export class ObserverSections {
  protected readonly snippet = SNIPPET;
  protected readonly sections = SECTIONS;
  protected readonly index = signal(0);
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');

  /** Section on screen before the current change: where the next slide starts. */
  private shown = 0;
  private slide?: gsap.core.Tween;

  constructor() {
    injectGSAP(() => {
      Observer.create({
        target: this.stage().nativeElement,
        type: 'wheel,touch,pointer',
        wheelSpeed: -1,
        tolerance: 30,
        onLeft: () => this.swipe(1),
        onRight: () => this.swipe(-1),
      });
    });

    injectGSAP(
      () => {
        const index = this.index();
        this.slide = gsap.fromTo(
          '.track',
          { xPercent: -100 * this.shown },
          { xPercent: -100 * index, duration: 0.6, ease: 'power3.inOut' },
        );
        this.shown = index;
      },
      { scope: this.stage },
    );
  }

  protected go(step: number): void {
    this.index.update((index) => gsap.utils.clamp(0, SECTIONS.length - 1, index + step));
  }

  /** One long swipe reports several times; let it move a single section. */
  private swipe(step: number): void {
    if (!this.slide?.isActive()) {
      this.go(step);
    }
  }
}
