import { Component, signal } from '@angular/core';
import { injectFlip } from 'ng-gsap/flip';
import { CodePreview } from '../../shared/code-preview/code-preview';
import { ExamplePage } from '../../shared/example-page/example-page';

interface Tile {
  id: number;
  label: string;
  hue: number;
}

const TILES: Tile[] = [
  { id: 1, label: 'Tween', hue: 84 },
  { id: 2, label: 'Timeline', hue: 200 },
  { id: 3, label: 'Ease', hue: 280 },
  { id: 4, label: 'Stagger', hue: 20 },
  { id: 5, label: 'Scrub', hue: 340 },
  { id: 6, label: 'Pin', hue: 160 },
  { id: 7, label: 'Morph', hue: 40 },
  { id: 8, label: 'Flip', hue: 260 },
  { id: 9, label: 'Context', hue: 110 },
];

function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const SNIPPET = `import { injectFlip } from 'ng-gsap/flip';

protected tiles = signal<Tile[]>(TILES);
protected large = signal(false);

constructor() {
  // whenever one of these changes, every .tile glides to its new place
  injectFlip('.tile', () => [this.tiles(), this.large()], {
    duration: 0.6,
    ease: 'power2.inOut',
    stagger: 0.03,
    scale: true,
  });
}

// the handlers only change signals
protected shuffle(): void {
  this.tiles.update((tiles) => shuffle(tiles));
}

protected remove(): void {
  this.tiles.update((tiles) => tiles.slice(1));
}`;

@Component({
  selector: 'app-flip-grid',
  imports: [CodePreview, ExamplePage],
  templateUrl: './flip-grid.html',
  styleUrl: './flip-grid.scss',
})
export class FlipGrid {
  protected readonly snippet = SNIPPET;

  protected readonly tiles = signal<Tile[]>(TILES);
  protected readonly large = signal(false);
  private nextId = TILES.length + 1;

  constructor() {
    injectFlip('.tile', () => [this.tiles(), this.large()], {
      duration: 0.6,
      ease: 'power2.inOut',
      stagger: 0.03,
      scale: true,
    });
  }

  protected shuffle(): void {
    this.tiles.update((tiles) => shuffle(tiles));
  }

  protected sortAlpha(): void {
    this.tiles.update((tiles) => [...tiles].sort((a, b) => a.label.localeCompare(b.label)));
  }

  protected toggleSize(): void {
    this.large.update((large) => !large);
  }

  protected add(): void {
    const id = this.nextId++;
    this.tiles.update((tiles) => [{ id, label: `New ${id}`, hue: (id * 47) % 360 }, ...tiles]);
  }

  protected remove(): void {
    this.tiles.update((tiles) => tiles.slice(1));
  }
}
