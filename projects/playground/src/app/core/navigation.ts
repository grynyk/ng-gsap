export interface NavItem {
  readonly path: string;
  readonly label: string;
  /** One-line summary, shown on the home page cards. */
  readonly summary: string;
}

export interface NavSection {
  readonly title: string;
  readonly items: readonly NavItem[];
}

/**
 * Single source of truth for the sidebar, the home page index, and the
 * end-to-end tests. Adding an example here and in app.routes.ts is all it takes
 * for it to appear everywhere.
 */
export const NAV_SECTIONS: readonly NavSection[] = [
  {
    title: 'Docs',
    items: [
      {
        path: '/docs/getting-started',
        label: 'Getting started',
        summary: 'Install it and animate something',
      },
      {
        path: '/docs/api',
        label: 'API reference',
        summary: 'Every function: what it does and when it runs',
      },
      {
        path: '/docs/guides',
        label: 'Guides',
        summary: 'Plugins, cleanup, testing, SSR, routes, smooth scrolling',
      },
    ],
  },
  {
    title: 'Core',
    items: [
      {
        path: '/basic-tween',
        label: 'Basic tween',
        summary: 'A box that slides out and back',
      },
      {
        path: '/timeline',
        label: 'Timeline',
        summary: 'Change a value and the timeline rebuilds',
      },
      {
        path: '/context-safe',
        label: 'Event handlers',
        summary: 'When to use contextSafe, and when to skip it',
      },
      {
        path: '/scrubber',
        label: 'Two-way scrubber',
        summary: 'A slider that seeks and follows a timeline',
      },
      {
        path: '/list',
        label: 'Signal-driven list',
        summary: 'Animate rows in and out',
      },
      {
        path: '/pointer-follow',
        label: 'Pointer follower',
        summary: 'Smooth cursor trails with gsap.quickTo',
      },
    ],
  },
  {
    title: 'Scroll',
    items: [
      {
        path: '/scroll-progress',
        label: 'ScrollTrigger progress',
        summary: 'Read scroll position as signals',
      },
      {
        path: '/scroll-pin',
        label: 'Pinned scroll story',
        summary: 'Pin a section and fade through chapters',
      },
      {
        path: '/smooth-scroll',
        label: 'Smooth scrolling',
        summary: 'Lenis and ScrollTrigger, in sync',
      },
    ],
  },
  {
    title: 'Plugins',
    items: [
      {
        path: '/text-reveal',
        label: 'Text reveal',
        summary: 'Words slide up, line by line, with SplitText',
      },
      {
        path: '/flip-grid',
        label: 'Flip grid',
        summary: 'Shuffle, add and remove tiles, and watch them glide',
      },
      {
        path: '/svg-draw',
        label: 'SVG draw-in',
        summary: 'A line that draws itself',
      },
      {
        path: '/svg-morph',
        label: 'Morph along a path',
        summary: 'One shape turns into another on the move',
      },
      {
        path: '/draggable',
        label: 'Drag and throw',
        summary: 'Fling it and it lands on a grid',
      },
      {
        path: '/observer-sections',
        label: 'Swipe sections',
        summary: 'Swipe, drag or scroll through panels',
      },
    ],
  },
];

export const EXAMPLE_SECTIONS = NAV_SECTIONS.filter((section) => section.title !== 'Docs');
