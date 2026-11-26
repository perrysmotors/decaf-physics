import type { Particle } from "./particle.js";

/**
 * Anything that pushes particles during a Step. It is called once per Step
 * and does its own looping, adding to each particle's accumulated force.
 */
export type Force = (world: World, dt: number) => void;

/**
 * Anything that corrects particle positions after they have moved. It is
 * called once per Step and does its own looping.
 */
export type Constraint = (world: World, dt: number) => void;

/**
 * One independent simulation. A plain object: add and remove particles,
 * Forces and Constraints by changing its arrays.
 */
export type World = {
  particles: Particle[];
  forces: Force[];
  constraints: Constraint[];
  /**
   * The resistance that slows every particle, and the reason a World settles.
   * Zero is none; at 1 a coasting particle loses about two thirds of its
   * speed each second.
   */
  drag: number;
  /**
   * Returns the next number from 0 up to, but not including, 1. Anything
   * random in the simulation draws from here and never from `Math.random`,
   * so a World with the same seed always plays out the same way.
   */
  random: () => number;
};

export type WorldOptions = {
  drag?: number;
  /** Starts the World's random numbers. The same seed gives the same sequence. */
  seed?: number;
};

export function createWorld(options: WorldOptions = {}): World {
  return {
    particles: [],
    forces: [],
    constraints: [],
    drag: options.drag ?? 0,
    random: seededRandom(options.seed ?? 1),
  };
}

/** Mulberry32: a tiny, well-mixed generator with 32 bits of state. */
function seededRandom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
