// When a World has settled its loop sleeps, so a page whose Worlds have all
// settled uses no CPU, and input wakes it. Anything that keeps particles
// moving with no input of its own, such as wander or a moving Attractor, keeps
// the World awake instead.

import { isStill, type World } from "decaf-physics";
import type { Loop } from "./loop.js";

/** What a World reports to whoever started it. Neither is called per frame. */
export type WorldEvents = {
  /** The World has settled and its loop has gone to sleep. */
  onSettle?: () => void;
  /**
   * A settled World has been woken by input. A change to its setup wakes it
   * quietly, with no call: see `Waking`.
   */
  onWake?: () => void;
};

/** How a settled World is woken. */
export type Waking = {
  /**
   * Wakes it without calling `onWake`, for a change to its setup: its
   * settings, a particle's or an Attractor's options, or a resize. Whoever
   * made the change knows of it already, and code that changes a World's
   * settings in `onSettle` would otherwise hear `onWake` at once, undoing
   * the change before anything moved.
   */
  quietly?: boolean;
};

export type Settling = {
  /** Called after every frame: puts the loop to sleep once settled. */
  check(elapsed: number): void;
  /** Input arrived: runs the loop again, reporting a wake if it slept. */
  wake(waking?: Waking): void;
  /**
   * Keeps the World from settling until the returned release is called. Each
   * holder is counted, so several can hold at once.
   */
  keepAwake(): () => void;
};

/**
 * How far, in px, a particle may move in one Step and still count as still:
 * about 1 px/s at the usual 60 Steps a second.
 */
const STILL = 0.02;
/** How long, in seconds, a World must stay still to settle. */
const SETTLE_AFTER = 0.5;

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

  function wake({ quietly = false }: Waking = {}) {
    stillFor = 0;
    if (!asleep) return;
    asleep = false;
    loop?.wake();
    if (!quietly) events.onWake?.();
  }

  return {
    check(elapsed) {
      stillFor = isStill(world, STILL) ? stillFor + elapsed : 0;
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
