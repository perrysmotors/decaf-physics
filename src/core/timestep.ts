/**
 * Turns real elapsed time into fixed Steps. A plain object: it holds the step
 * length and the time not yet spent on a Step.
 */
export type Timestep = {
  /** The length of every Step, in seconds. */
  step: number;
  /**
   * The most elapsed time one call will spend, in seconds. Anything beyond it,
   * such as the minute a tab spent hidden, is dropped rather than caught up.
   */
  maxFrame: number;
  /** Time left over from earlier calls, always less than one step. */
  carried: number;
};

export type TimestepOptions = {
  /**
   * The Step length, in seconds. Defaults to 1/60. Collide is tuned for that
   * default and plays out differently at other lengths (ADR 0004); everything
   * else plays out the same.
   */
  step?: number;
  maxFrame?: number;
};

export function createTimestep(options: TimestepOptions = {}): Timestep {
  return {
    step: options.step ?? 1 / 60,
    maxFrame: options.maxFrame ?? 0.25,
    carried: 0,
  };
}

/**
 * Spends `elapsed` seconds on fixed Steps, calling `tick` once per Step with
 * the step length, and returns how far the leftover time reaches into the
 * next Step, from 0 up to 1.
 */
export function advance(
  timestep: Timestep,
  elapsed: number,
  tick: (dt: number) => void,
): number {
  // A clock that steps backwards counts as no time passing.
  const spent = Math.min(Math.max(elapsed, 0), timestep.maxFrame);
  timestep.carried += spent;
  while (timestep.carried >= timestep.step) {
    tick(timestep.step);
    timestep.carried -= timestep.step;
  }
  return timestep.carried / timestep.step;
}
