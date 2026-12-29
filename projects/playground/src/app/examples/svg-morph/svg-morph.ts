import type { ElementRef } from '@angular/core';
import { Component, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { injectGSAP } from 'ng-gsap';
import { CodePreview } from '../../shared/code-preview/code-preview';
import { ExamplePage } from '../../shared/example-page/example-page';

gsap.registerPlugin(MorphSVGPlugin, MotionPathPlugin);

const SNIPPET = `gsap.registerPlugin(MorphSVGPlugin, MotionPathPlugin);

protected stop = signal(0);
private previous = 0;

injectGSAP(() => {
  const from = STOPS[this.previous];
  const to = STOPS[this.stop()]; // read it, so picking a shape re-runs this
  const shape = this.shape().nativeElement;
  const track = this.track().nativeElement;

  // the last run was reverted, so start again from where it ended
  shape.setAttribute('d', from.path);
  gsap.timeline({ defaults: { duration: 1.1, ease: 'power2.inOut' } })
    .to(shape, {
      motionPath: {
        path: track, align: track, alignOrigin: [0.5, 0.5],
        start: from.at, end: to.at,
      },
    })
    .to(shape, { morphSVG: to.path }, 0);

  this.previous = this.stop();
});`;

interface Stop {
  label: string;
  /** Position along the track, 0 to 1. */
  at: number;
  /** Drawn around the start of the track, which is where the shape first appears. */
  path: string;
}

const STOPS: Stop[] = [
  { label: 'Square', at: 0, path: 'M36,116 H84 V164 H36 Z' },
  {
    label: 'Circle',
    at: 0.5,
    path: 'M60,114 C74.4,114 86,125.6 86,140 C86,154.4 74.4,166 60,166 C45.6,166 34,154.4 34,140 C34,125.6 45.6,114 60,114 Z',
  },
  {
    label: 'Star',
    at: 1,
    path: 'M60,108 L68.2,128.7 L90.4,130.1 L73.3,144.3 L78.8,165.9 L60,154 L41.2,165.9 L46.7,144.3 L29.6,130.1 L51.8,128.7 Z',
  },
];

@Component({
  selector: 'app-svg-morph',
  imports: [CodePreview, ExamplePage],
  templateUrl: './svg-morph.html',
  styleUrl: './svg-morph.scss',
})
export class SvgMorph {
  protected readonly snippet = SNIPPET;
  protected readonly stops = STOPS;
  protected readonly stop = signal(0);
  private readonly shape = viewChild.required<ElementRef<SVGPathElement>>('shape');
  private readonly track = viewChild.required<ElementRef<SVGPathElement>>('track');

  /** Where the last run ended, which is where the next one starts. */
  private previous = 0;

  constructor() {
    injectGSAP(() => {
      const from = STOPS[this.previous];
      const to = STOPS[this.stop()];
      const shape = this.shape().nativeElement;
      const track = this.track().nativeElement;

      shape.setAttribute('d', from.path);
      gsap
        .timeline({ defaults: { duration: 1.1, ease: 'power2.inOut' } })
        .to(shape, {
          motionPath: {
            path: track,
            align: track,
            alignOrigin: [0.5, 0.5],
            start: from.at,
            end: to.at,
          },
        })
        .to(shape, { morphSVG: to.path }, 0);

      this.previous = this.stop();
    });
  }
}
