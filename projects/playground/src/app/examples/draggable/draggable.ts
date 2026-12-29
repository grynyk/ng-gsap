import type { ElementRef } from '@angular/core';
import { Component, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { Draggable } from 'gsap/Draggable';
import { InertiaPlugin } from 'gsap/InertiaPlugin';
import { injectGSAP } from 'ng-gsap';
import { CodePreview } from '../../shared/code-preview/code-preview';
import { ExamplePage } from '../../shared/example-page/example-page';

gsap.registerPlugin(Draggable, InertiaPlugin);

/** Side of one grid square in px. The stylesheet draws the same size. */
const CELL = 48;

const SNIPPET = `gsap.registerPlugin(Draggable, InertiaPlugin);

protected position = signal({ x: 0, y: 0 });

private anim = injectGSAP(() => {
  const puck = this.puck().nativeElement;
  const report = () => this.position.set({
    x: Math.round(Number(gsap.getProperty(puck, 'x'))),
    y: Math.round(Number(gsap.getProperty(puck, 'y'))),
  });

  Draggable.create(puck, {
    type: 'x,y',
    bounds: this.stage().nativeElement,
    inertia: true, // keeps going at the speed you let go
    snap: { x: (x) => this.snapX(x), y: (y) => this.snapY(y) },
    onDrag: report,
    onThrowUpdate: report,
  });
  // no cleanup: the Draggable is killed with the component
}, { scope: this.stage });`;

@Component({
  selector: 'app-draggable',
  imports: [CodePreview, ExamplePage],
  templateUrl: './draggable.html',
  styleUrl: './draggable.scss',
})
export class DraggableExample {
  protected readonly snippet = SNIPPET;
  protected readonly position = signal({ x: 0, y: 0 });
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly puck = viewChild.required<ElementRef<HTMLElement>>('puck');

  private readonly anim = injectGSAP(
    () => {
      Draggable.create(this.puck().nativeElement, {
        type: 'x,y',
        bounds: this.stage().nativeElement,
        inertia: true,
        edgeResistance: 0.7,
        snap: {
          x: (x: number) => this.toGrid(x, this.stage().nativeElement.clientWidth),
          y: (y: number) => this.toGrid(y, this.stage().nativeElement.clientHeight),
        },
        onDrag: () => this.report(),
        onThrowUpdate: () => this.report(),
      });
    },
    { scope: this.stage },
  );

  /** The same movement without a pointer, for keyboard users. */
  protected readonly moveSomewhere = this.anim.contextSafe(() => {
    const { clientWidth, clientHeight } = this.stage().nativeElement;
    gsap.to(this.puck().nativeElement, {
      x: this.toGrid(gsap.utils.random(0, clientWidth), clientWidth),
      y: this.toGrid(gsap.utils.random(0, clientHeight), clientHeight),
      overwrite: true,
      onUpdate: () => this.report(),
    });
  });

  /** Nearest grid line that keeps the whole puck inside an edge of `size` px. */
  private toGrid(value: number, size: number): number {
    const last = Math.floor(size / CELL) - 1;
    return gsap.utils.clamp(0, last, Math.round(value / CELL)) * CELL;
  }

  private report(): void {
    const puck = this.puck().nativeElement;
    this.position.set({
      x: Math.round(Number(gsap.getProperty(puck, 'x'))),
      y: Math.round(Number(gsap.getProperty(puck, 'y'))),
    });
  }
}
