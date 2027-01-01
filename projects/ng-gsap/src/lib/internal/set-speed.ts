import type { gsap } from 'gsap';

/**
 * Changes the speed of an animation without moving its playhead.
 *
 * `timeScale()` alone does that only for an animation that is midway. Since gsap 3.15.1
 * one that hasn't started or has nothing left to play keeps its old start time, and at
 * the new speed that puts it somewhere else: gsap's own clock jumped back by minutes,
 * and everything created after that waited for it to catch up.
 */
export function setSpeed(animation: gsap.core.Animation, speed: number): void {
  const time = animation.totalTime();
  animation.timeScale(speed);
  animation.totalTime(time, true);
}
