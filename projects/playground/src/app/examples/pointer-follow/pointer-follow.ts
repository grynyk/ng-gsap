import type { ElementRef } from '@angular/core';
import { Component, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { injectGSAP } from 'ng-gsap';
import { CodePreview } from '../../shared/code-preview/code-preview';
import { ExamplePage } from '../../shared/example-page/example-page';

const SNIPPET = `injectGSAP(() => {
  const stage = this.stage().nativeElement;

  // one reusable tween per axis
  const moveX = gsap.utils.toArray<HTMLElement>('.dot').map((dot, i) =>
    gsap.quickTo(dot, 'x', { duration: 0.25 + i * 0.15, ease: 'power3' }));
  const moveY = gsap.utils.toArray<HTMLElement>('.dot').map((dot, i) =>
    gsap.quickTo(dot, 'y', { duration: 0.25 + i * 0.15, ease: 'power3' }));

  const follow = (event: PointerEvent) => {
    const { left, top, width, height } = stage.getBoundingClientRect();
    moveX.forEach((move) => move(event.clientX - left - width / 2));
    moveY.forEach((move) => move(event.clientY - top - height / 2));
  };
  stage.addEventListener('pointermove', follow);

  // your listener, your cleanup
  return () => stage.removeEventListener('pointermove', follow);
}, { scope: this.stage });`;

@Component({
  selector: 'app-pointer-follow',
  imports: [CodePreview, ExamplePage],
  templateUrl: './pointer-follow.html',
  styleUrl: './pointer-follow.scss',
})
export class PointerFollow {
  protected readonly snippet = SNIPPET;
  protected readonly dots = [0, 1, 2, 3];
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');

  constructor() {
    injectGSAP(
      () => {
        const stage = this.stage().nativeElement;
        const dots = gsap.utils.toArray<HTMLElement>('.dot');
        const vars = (i: number) => ({ duration: 0.25 + i * 0.15, ease: 'power3' });
        const moveX = dots.map((dot, i) => gsap.quickTo(dot, 'x', vars(i)));
        const moveY = dots.map((dot, i) => gsap.quickTo(dot, 'y', vars(i)));

        const moveTo = (x: number, y: number) => {
          moveX.forEach((move) => move(x));
          moveY.forEach((move) => move(y));
        };
        const follow = (event: PointerEvent) => {
          const { left, top, width, height } = stage.getBoundingClientRect();
          moveTo(event.clientX - left - width / 2, event.clientY - top - height / 2);
        };
        const recentre = () => moveTo(0, 0);

        // pointerdown as well, so a tap works on a touch screen
        stage.addEventListener('pointermove', follow);
        stage.addEventListener('pointerdown', follow);
        stage.addEventListener('pointerleave', recentre);

        return () => {
          stage.removeEventListener('pointermove', follow);
          stage.removeEventListener('pointerdown', follow);
          stage.removeEventListener('pointerleave', recentre);
        };
      },
      { scope: this.stage },
    );
  }
}
