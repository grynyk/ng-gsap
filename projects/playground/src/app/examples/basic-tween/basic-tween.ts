import type { ElementRef } from '@angular/core';
import { Component, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { injectGSAP } from 'ng-gsap';
import { CodePreview } from '../../shared/code-preview/code-preview';
import { ExamplePage } from '../../shared/example-page/example-page';

const SNIPPET = `private container = viewChild.required<ElementRef>('container');
protected open = signal(false); // the click flips this

constructor() {
  // reads no signals, so it plays once
  injectGSAP(() => {
    gsap.from('.box', { scale: 0, ease: 'back.out(2)' });
  }, { scope: this.container });

  // follows \`open\`, starting from wherever the box is right now
  injectGSAP(() => {
    gsap.to('.box', { x: this.open() ? 220 : 0, rotate: this.open() ? 90 : 0 });
  }, { scope: this.container, revertOnUpdate: false });
}`;

@Component({
  selector: 'app-basic-tween',
  imports: [CodePreview, ExamplePage],
  templateUrl: './basic-tween.html',
  styleUrl: './basic-tween.scss',
})
export class BasicTween {
  protected readonly snippet = SNIPPET;
  private readonly container = viewChild.required<ElementRef<HTMLElement>>('container');
  protected readonly open = signal(false);

  constructor() {
    injectGSAP(
      () => {
        gsap.from('.box', { scale: 0, ease: 'back.out(2)' });
      },
      { scope: this.container },
    );

    injectGSAP(
      () => {
        gsap.to('.box', { x: this.open() ? 220 : 0, rotate: this.open() ? 90 : 0 });
      },
      { scope: this.container, revertOnUpdate: false },
    );
  }

  protected toggle(): void {
    this.open.update((open) => !open);
  }
}
