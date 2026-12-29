import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EXAMPLE_SECTIONS } from '../core/navigation';
import { CodePreview } from '../shared/code-preview/code-preview';

const SNIPPET = `private list = viewChild.required<ElementRef>('list');
protected cards = signal(['One', 'Two', 'Three']);

injectGSAP(() => {
  this.cards(); // read it, and this re-runs when it changes
  gsap.from('.card', { y: 24, autoAlpha: 0, stagger: 0.05 });
}, { scope: this.list });`;

@Component({
  selector: 'app-home',
  imports: [RouterLink, CodePreview],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  protected readonly snippet = SNIPPET;
  protected readonly sections = EXAMPLE_SECTIONS;
}
