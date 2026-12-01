// What makes a DOM element an Attractor. The Attractor component calls this,
// and so can anything else that has an element: no React is needed.

import { attract, type AttractOptions, type Force } from "decaf-physics";
import { claimToPull } from "./claims.js";
import { boxIn } from "./measure.js";
import { memberOf } from "./registry.js";
import type { RunningWorld } from "./running-world.js";

export type AttractorOptions = {
  /**
   * The pull at the element's centre, in px/s², fading to nothing at the
   * edge of its reach, or the pull everywhere when `reach` is `Infinity`.
   * Negative pushes away instead. Defaults to 2000.
   */
  strength?: number;
  /**
   * How far the pull reaches from the element's centre, in px. `Infinity`
   * pulls every particle in the World at full strength, however far away.
   * Defaults to 200.
   */
  reach?: number;
  /** The name of the World to pull in, used when the element is not inside a World element. */
  world?: string;
};

export type AttachedAttractor = {
  /** Changes the running pull in place, moving it if `world` changes. */
  update(options: AttractorOptions): void;
  /** Takes the pull out of its World. Safe to call more than once. */
  detach(): void;
};

/**
 * Adds an attraction Force to the World `element` belongs to, aimed every
 * frame at the element's centre. The element is measured every frame, so
 * anything that moves it moves the pull. It never moves the element.
 *
 * Call it from an effect or event handler, never during render. The World
 * need not be running yet: the pull joins it once it starts.
 */
export function attachAttractor(
  element: HTMLElement,
  options: AttractorOptions = {},
): AttachedAttractor {
  // Read live by the Force. The target is overwritten every frame from the
  // element's box: it is never the source of the position.
  const target = { x: 0, y: 0 };
  const settings: AttractOptions = { strength: 0, reach: 0 };
  const force: Force = attract(target, settings);

  function apply(next: AttractorOptions) {
    settings.strength = next.strength ?? 2000;
    settings.reach = next.reach ?? 200;
  }
  apply(options);

  function join(world: RunningWorld) {
    const removeForce = world.addForce(force);
    const follow = () => {
      const { x, y } = boxIn(world.element, element);
      // While the element moves the World is kept from settling, and a
      // settled World is woken when it starts moving again.
      if (x !== target.x || y !== target.y) world.wake();
      target.x = x;
      target.y = y;
    };
    follow();
    const stopFollowing = world.watch(follow);

    return () => {
      stopFollowing();
      removeForce();
    };
  }

  // Made for as long as the pull lasts, so adoption lets go of the element.
  const attractorClaim = claimToPull(element);
  const member = memberOf(element, options.world, join);

  return {
    update(next) {
      apply(next);
      member.rename(next.world);
      member.wake({ quietly: true });
    },
    detach() {
      member.leave();
      attractorClaim.release();
    },
  };
}
