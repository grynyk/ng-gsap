import type { ElementRef } from '@angular/core';
import { Component, viewChild } from '@angular/core';
import { injectScrollTrigger } from 'ng-gsap/scroll-trigger';
import { CodePreview } from '../../shared/code-preview/code-preview';
import { ExamplePage } from '../../shared/example-page/example-page';

const SNIPPET = `private section = viewChild.required<ElementRef>('section');

protected scrollTrigger = injectScrollTrigger({
  trigger: this.section,
  start: 'top top',
  end: 'bottom bottom',
  scrub: true,
});
// <div [style.width.%]="scrollTrigger.progress() * 100"></div>`;

@Component({
  selector: 'app-scroll-progress',
  imports: [CodePreview, ExamplePage],
  templateUrl: './scroll-progress.html',
  styleUrl: './scroll-progress.scss',
})
export class ScrollProgress {
  protected readonly snippet = SNIPPET;
  private readonly section = viewChild.required<ElementRef<HTMLElement>>('section');

  protected readonly scrollTrigger = injectScrollTrigger({
    trigger: this.section,
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
  });
}
