import { isFixed, shareOf, type Particle } from "./particle.js";
import type { Force } from "./world.js";

export type SpringOptions = {
  /** The distance apart the spring pulls towards. Defaults to the distance when made. */
  length?: number;
  /**
   * How many times a second the spring bounces when pulled out and let go,
   * whatever the particles' masses or the timestep. Zero is slack. Defaults
   * to 4.
   *
   * A spring keeps its momentum, swinging past its length and back: only
   * World drag settles it. Very high values are held to the stiffest
   * a Step can take, so a spring never goes unsteady.
   */
  stiffness?: number;
};

/**
 * A Force pulling two particles towards `length` apart. The pull is shared by
 * mass, so the lighter end moves further; fixed particles never move.
 *
 * The options object is read on every Step, so change it to retune the spring.
 */
export function spring(
  a: Particle,
  b: Particle,
  options: SpringOptions = {},
): Force {
  const initialLength = Math.hypot(b.x - a.x, b.y - a.y);
  return (_world, dt) => {
    const length = options.length ?? initialLength;
    const pull = pullPerPixel(options.stiffness, dt);
    if (pull === 0 || (isFixed(a) && isFixed(b))) return;

    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    // Coincident ends have no direction between them, so pick one that is
    // always the same, keeping results deterministic and free of NaN.
    if (distance > 0) {
      dx /= distance;
      dy /= distance;
    } else {
      dx = 1;
      dy = 0;
    }

    // The acceleration closing the gap is shared by mass. Each end's force is
    // its mass times its share, so the two are equal and opposite.
    const acceleration = (distance - length) * pull;
    const shareA = shareOf(a, b);
    const shareB = 1 - shareA;
    if (shareA > 0) {
      a.fx += dx * acceleration * shareA * a.mass;
      a.fy += dy * acceleration * shareA * a.mass;
    }
    if (shareB > 0) {
      b.fx -= dx * acceleration * shareB * b.mass;
      b.fy -= dy * acceleration * shareB * b.mass;
    }
  };
}

export type TetherOptions = {
  /**
   * As for a spring: how many times a second the particle bounces about its
   * Home, whatever its mass. Zero is off. Defaults to 4.
   */
  stiffness?: number;
};

/**
 * A Force that is a spring of no length between a particle and its Home, so
 * it springs back after being pushed. A fixed particle is never moved.
 *
 * The home and options objects are read on every Step, so move the home to
 * move where the particle returns to.
 */
export function tether(
  particle: Particle,
  home: { x: number; y: number },
  options: TetherOptions = {},
): Force {
  return (_world, dt) => {
    if (isFixed(particle)) return;
    const pull = pullPerPixel(options.stiffness, dt) * particle.mass;
    particle.fx += (home.x - particle.x) * pull;
    particle.fy += (home.y - particle.y) * pull;
  };
}

/**
 * The most a spring may turn its bounce through in one Step, in radians.
 * Verlet goes unsteady when a particle's springs together turn it through
 * more than π a Step. Held well below that, a particle stays steady in up to
 * about eight springs at once, at any stiffness or Step length.
 */
const MOST_TURN_PER_STEP = 0.7;

/**
 * The acceleration towards the spring's length for each px away from it, in
 * px/s² per px, so that the spring bounces `stiffness` times a second.
 *
 * A plain 2π·stiffness, squared, would make Verlet bounce slightly faster
 * than asked at long Steps. Writing it with a sine undoes that exactly, so
 * the bounce keeps time whatever the Step length.
 */
function pullPerPixel(stiffness = 4, dt: number): number {
  if (!(stiffness > 0)) return 0;
  const turn = Math.min(2 * Math.PI * stiffness * dt, MOST_TURN_PER_STEP);
  const perStep = 2 * Math.sin(turn / 2);
  return (perStep * perStep) / (dt * dt);
}
