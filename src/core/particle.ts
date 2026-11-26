/**
 * A circular body: the only kind of body there is. It is a plain object of
 * numbers, meant to be read and changed directly.
 *
 * Units are CSS pixels and seconds, with y pointing down.
 */
export type Particle = {
  /** Position. */
  x: number;
  y: number;
  /**
   * Position at the previous Step. Verlet integration keeps no velocity: how
   * far the particle moved last Step is its velocity.
   */
  px: number;
  py: number;
  /** Force accumulated by Forces during the current Step, then cleared. */
  fx: number;
  fy: number;
  /** A particle without mass (zero or less) is treated as fixed. */
  mass: number;
  radius: number;
  /** A fixed particle never moves, but others still collide with it. */
  fixed: boolean;
  /** Whether the particle takes part in collisions. */
  collides: boolean;
};

export type ParticleOptions = {
  x?: number;
  y?: number;
  mass?: number;
  radius?: number;
  fixed?: boolean;
  collides?: boolean;
};

/**
 * Whether nothing in the simulation may move the particle: it is fixed, or it
 * has no mass to be pushed by. Only its owner moves it.
 */
export function isFixed(particle: Particle): boolean {
  return particle.fixed || !(particle.mass > 0);
}

/**
 * The share of a correction between two particles that `a` takes, from 0 to
 * 1; `b` takes the rest. The lighter particle moves further, and a fixed one
 * leaves it all to the other. Callers leave a pair that are both fixed alone.
 */
export function shareOf(a: Particle, b: Particle): number {
  if (isFixed(a)) return 0;
  if (isFixed(b)) return 1;
  return b.mass / (a.mass + b.mass);
}

/** Makes a particle that is not moving. Add it to a World by pushing it onto `world.particles`. */
export function createParticle(options: ParticleOptions = {}): Particle {
  const { x = 0, y = 0 } = options;
  return {
    x,
    y,
    px: x,
    py: y,
    fx: 0,
    fy: 0,
    mass: options.mass ?? 1,
    radius: options.radius ?? 0,
    fixed: options.fixed ?? false,
    collides: options.collides ?? true,
  };
}
