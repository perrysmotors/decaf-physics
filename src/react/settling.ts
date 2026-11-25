// When a World has settled its loop sleeps, so an idle page uses no CPU, and
// input wakes it. Anything that keeps particles moving with no input of its
// own, such as wander or a moving Attractor, keeps the World awake instead.

import type { Particle, World } from "decaf-physics";
import type { Loop } from "./loop.js";

/** What a World reports to whoever started it. Neither is called per frame. */
export type WorldEvents = {
  /** The World has settled and its loop has gone to sleep. */
  onSettle?: () => void;
  /** A settled World has been woken by input. */
  onWake?: () => void;
};

export type Settling = {
  /** Called after every frame: puts the loop to sleep once settled. */
  check(elapsed: number): void;
  /** Input arrived: runs the loop again, reporting a wake if it slept. */
  wake(): void;
  /**
   * Keeps the World from settling until the returned release is called. Each
   * holder is counted, so several can hold at once.
   */
  keepAwake(): () => void;
};

/** How fast, in px/s, a particle may move and still count as still. */
const STILL = 1;
/** How long, in seconds, a World must stay still to settle. */
const SETTLE_AFTER = 0.5;

/**
 * Whether every particle that can move has moved less than `STILL` allows
 * since the last frame. Fixed particles are left out, since only their owner
 * moves them.
 *
 * This measures where particles are from frame to frame, not the engine's
 * `isStill`, which reads how far each moved in the last Step from its previous
 * position. A particle resting on a bouncing edge has its previous position
 * put back beyond the edge on every Step, so it never reads as still there,
 * though it does not move.
 */
function stillSince(
  world: World,
  seen: WeakMap<Particle, { x: number; y: number }>,
  elapsed: number,
): boolean {
  const limit = STILL * elapsed;
  let still = true;
  for (const particle of world.particles) {
    if (particle.fixed) continue;
    const last = seen.get(particle);
    if (!last) {
      seen.set(particle, { x: particle.x, y: particle.y });
      still = false;
      continue;
    }
    const dx = particle.x - last.x;
    const dy = particle.y - last.y;
    if (dx * dx + dy * dy > limit * limit) still = false;
    last.x = particle.x;
    last.y = particle.y;
  }
  return still;
}

/**
 * Watches `world` for settling. `restless` says whether anything in it moves
 * by itself, which also keeps it awake.
 */
export function watchSettling(
  world: World,
  loop: Loop | undefined,
  events: WorldEvents,
  restless: () => boolean,
): Settling {
  let asleep = false;
  let stillFor = 0;
  let holders = 0;
  // Where each particle was at the end of the last frame.
  const seen = new WeakMap<Particle, { x: number; y: number }>();

  function wake() {
    stillFor = 0;
    if (!asleep) return;
    asleep = false;
    loop?.wake();
    events.onWake?.();
  }

  return {
    check(elapsed) {
      stillFor = stillSince(world, seen, elapsed) ? stillFor + elapsed : 0;
      if (stillFor < SETTLE_AFTER || holders > 0 || restless()) return;
      asleep = true;
      loop?.sleep();
      events.onSettle?.();
    },
    wake,
    keepAwake() {
      holders++;
      wake();
      let held = true;
      return () => {
        if (!held) return;
        held = false;
        holders--;
        // Let go, the World may now settle in its own time.
        wake();
      };
    },
  };
}
