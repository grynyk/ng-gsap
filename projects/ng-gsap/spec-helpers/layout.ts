/**
 * Shared spec helper — not part of the published package.
 *
 * jsdom reports every element as 0×0, and code that skips what isn't visible then
 * skips everything. This stacks elements 40px apart by their position among their
 * siblings: enough for the logic to run there. What it looks like is up to the
 * Chromium run, which has the real thing.
 */

/** `false` in jsdom, where nothing has a size or a position. */
export const hasLayout = !navigator.userAgent.includes('jsdom');

const SIZE = { width: 100, height: 40 };

/** Fakes a layout where there is none, and returns the teardown. */
export function fakeLayout(): () => void {
  if (hasLayout) {
    return () => undefined;
  }
  const original = Element.prototype.getBoundingClientRect;

  Element.prototype.getBoundingClientRect = function (this: Element) {
    const index = this.parentElement ? [...this.parentElement.children].indexOf(this) : 0;
    const top = index * SIZE.height;
    const rect = { x: 0, y: top, left: 0, top, right: SIZE.width, bottom: top + SIZE.height };
    const box = this.isConnected ? { ...rect, ...SIZE } : { ...rect, width: 0, height: 0 };
    return { ...box, toJSON: () => box };
  };

  return () => {
    Element.prototype.getBoundingClientRect = original;
  };
}
