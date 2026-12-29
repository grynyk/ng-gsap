import { gsap } from 'gsap';

type Animation = gsap.core.Animation;

/**
 * The stopped animations of every earlier run, as a single entry in the context.
 *
 * gsap reverts what is in a context by start time, and seeking an animation moves
 * its start time. Mixed together, a tween from the third run could then have the
 * last word and "restore" the value it found halfway through the second. Undone run
 * by run, newest first, the first run always has the last word.
 */
class EarlierRuns {
  private readonly runs: gsap.Context[] = [];

  add(animations: Animation[]): void {
    if (animations.length) {
      const run = gsap.context(() => undefined);
      run['data'] = animations;
      this.runs.push(run);
    }
  }

  /** Called by gsap when the context is reverted, after the current run's tweens. */
  revert(): void {
    while (this.runs.length) {
      this.runs.pop()?.revert();
    }
  }
}

/**
 * Whether something other than time decides where the animation is: a ScrollTrigger,
 * or Flip, which has to be reverted to clean up the layout it borrowed. "Where it
 * stopped" means nothing for these.
 */
function isDriven(animation: Animation): boolean {
  for (let current: Animation | null = animation; current; current = current.parent) {
    if (current.scrollTrigger || current.data === 'isFlip') {
      return true;
    }
  }
  return false;
}

/**
 * Clears `context` for another run, but leaves its tweens and timelines stopped
 * where they are. Everything else in it is reverted as usual: ScrollTriggers,
 * Observers, Draggables, split text, and the functions registered as cleanup.
 *
 * Reverting the context later still takes every element back to where it started.
 */
export function stopInPlace(context: gsap.Context): void {
  let earlier = new EarlierRuns();
  const stopped = new Set<Animation>();
  const rest: unknown[] = [];

  for (const item of context['data'] as unknown[]) {
    if (item instanceof EarlierRuns) {
      earlier = item;
    } else if (item instanceof gsap.core.Animation && !isDriven(item)) {
      stopped.add(item);
    } else {
      rest.push(item);
    }
  }

  stopped.forEach((animation) => {
    const parent = animation.parent;
    // Children stop along with the timeline they are in.
    if (parent && !stopped.has(parent)) {
      animation.pause();
      // Not `kill()`: that drops the recorded start values, and with them the way back.
      parent.remove(animation);
    }
  });

  context['data'] = rest;
  context.revert();
  earlier.add([...stopped]);
  context['data'] = [earlier];
}
