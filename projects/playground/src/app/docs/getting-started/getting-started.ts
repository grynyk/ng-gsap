import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CodePreview } from '../../shared/code-preview/code-preview';
import { DocPage } from '../../shared/doc-page/doc-page';

const INSTALL = `ng add ng-gsap`;

const INSTALL_MANUAL = `npm install ng-gsap gsap`;

const PROVIDE = `import { ApplicationConfig } from '@angular/core';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { provideGsap } from 'ng-gsap';

export const appConfig: ApplicationConfig = {
  providers: [
    provideGsap({
      plugins: [ScrollTrigger],
      defaults: { ease: 'power2.out', duration: 0.6 },
      respectReducedMotion: true,
    }),
  ],
};`;

const FIRST = `import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { injectGSAP } from 'ng-gsap';

@Component({
  selector: 'app-cards',
  template: \`
    <button (click)="add()">Add</button>
    <div #list>
      @for (card of cards(); track card) {
        <div class="card">{{ card }}</div>
      }
    </div>
  \`,
})
export class Cards {
  private list = viewChild.required<ElementRef>('list');
  protected cards = signal(['One', 'Two', 'Three']);

  constructor() {
    injectGSAP(() => {
      this.cards(); // read it, and this re-runs when it changes
      gsap.from('.card', { y: 24, autoAlpha: 0, stagger: 0.05 });
    }, { scope: this.list });
  }

  protected add(): void {
    this.cards.update((cards) => [...cards, \`Card \${cards.length + 1}\`]);
  }
}`;

const FOLLOW = `private panel = injectGSAP(() => {
  gsap.to('.panel', { x: this.open() ? 220 : 0 });
}, { scope: this.stage, revertOnUpdate: false });`;

const REACT = `protected spin = this.panel.contextSafe((event: MouseEvent) => {
  gsap.to(event.target, { rotate: '+=180' });
});`;

@Component({
  selector: 'app-getting-started',
  imports: [DocPage, CodePreview, RouterLink],
  templateUrl: './getting-started.html',
})
export class GettingStarted {
  protected readonly install = INSTALL;
  protected readonly installManual = INSTALL_MANUAL;
  protected readonly provide = PROVIDE;
  protected readonly first = FIRST;
  protected readonly follow = FOLLOW;
  protected readonly react = REACT;
}
