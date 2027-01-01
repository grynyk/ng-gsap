import { gsap } from 'gsap';
import { setSpeed } from './set-speed';

type Animation = gsap.core.Animation;

// gsap gives anything that repeats forever a duration of 1e10 seconds.
const FOREVER = 1e9;

function isTimeline(animation: Animation): animation is gsap.core.Timeline {
  return 'getChildren' in animation;
}

function isEndless(animation: Animation): boolean {
  // A tween can also hide its loop: with `stagger: { each: 0.1, repeat: -1 }` every
  // element repeats while the tween itself reports no repeat. Its duration gives
  // it away. A timeline that merely contains a loop is not endless in itself.
  return (
    animation.repeat() === -1 || (!isTimeline(animation) && animation.totalDuration() >= FOREVER)
  );
}

function outermost(animation: Animation): Animation {
  let top = animation;
  while (top.parent) {
    top = top.parent;
  }
  return top;
}

/**
 * Keeps every endless loop at rest, with its targets back on their own styles,
 * until the returned function is called. Then they start playing.
 *
 * Reduced motion speeds everything up so that it lands on its end state at once.
 * A loop has no end state: sped up, it flashes instead.
 */
export function holdEndlessLoops(): () => void {
  const speeds = new Map<Animation, number>();

  const holdLoopsIn = (timeline: gsap.core.Timeline) => {
    for (const animation of timeline.getChildren(false, true, true)) {
      if (animation.paused() || animation.timeScale() === 0) {
        continue;
      }
      if (isEndless(animation)) {
        // Speed rather than `pause()`, which belongs to the app: a loop the user
        // paused has to stay paused after we let go.
        speeds.set(animation, animation.timeScale());
        animation.timeScale(0);
        animation.revert({ kill: false, suppressEvents: true });
      } else if (isTimeline(animation)) {
        holdLoopsIn(animation);
      }
    }
  };

  // Killed and reverted loops lose their parent. Touching their speed after that
  // would make gsap adopt them again.
  const forgetDeadLoops = () => {
    speeds.forEach((_, loop) => loop.parent || speeds.delete(loop));
  };

  const tick = () => {
    forgetDeadLoops();
    holdLoopsIn(gsap.globalTimeline);
  };

  // Prioritised, so it runs before gsap renders: a new loop never gets a frame.
  gsap.ticker.add(tick, false, true);

  return () => {
    gsap.ticker.remove(tick);
    forgetDeadLoops();
    speeds.forEach((speed, loop) => {
      const top = outermost(loop);
      // With its loop held, a timeline finishes, and gsap drops what has finished.
      // One that was killed halfway is gone for good.
      const finished = top !== gsap.globalTimeline && top.progress() === 1;

      if (loop.timeScale() === 0) {
        setSpeed(loop, speed);
      }
      if (finished) {
        // Adding a child again is how gsap notices that a finished timeline has
        // more to play.
        for (
          let child: Animation = loop;
          child.parent && child.parent !== gsap.globalTimeline;
          child = child.parent
        ) {
          child.totalDuration();
          child.parent.add(child, child.startTime() - child.delay());
        }
      }
    });
  };
}
