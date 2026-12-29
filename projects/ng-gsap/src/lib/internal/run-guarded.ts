/**
 * Runs `fn` through `enter` — something that hands a function to gsap, such as
 * `context.add` — without ever letting an exception unwind through gsap itself.
 *
 * gsap points a module-level "current context" at the running context and
 * restores it on the line *after* calling the function, with no `finally`. An
 * exception skips that line, so from then on every unrelated tween in the app is
 * recorded in the wrong context and reverted along with it. Holding the error
 * until gsap has returned keeps that bookkeeping intact.
 */
export function runGuarded<R>(enter: (guarded: () => R | undefined) => void, fn: () => R): R {
  let result!: R;
  let failed = false;
  let failure: unknown;

  enter(() => {
    try {
      return (result = fn());
    } catch (error) {
      failed = true;
      failure = error;
      return undefined;
    }
  });

  if (failed) {
    throw failure;
  }
  return result;
}
