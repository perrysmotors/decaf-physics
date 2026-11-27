// The single attachment primitive. Everything that makes a DOM element a
// particle, from the Particle component to a World adopting its children,
// calls this; measuring and registering happen nowhere else.

import { createParticle, tether, wander, type Particle } from "decaf-physics";
import { startDragging, type Dragging } from "./drag.js";
import { claimToMove, type KeptPlace } from "./claims.js";
import { boxIn } from "./measure.js";
import { memberOf } from "./registry.js";
import type { MovedElement } from "./running-world.js";

export type AttachOptions = {
  /** Defaults to 1. */
  mass?: number;
  /** The collision radius in px. Leave it out to use half the element's larger side. */
  radius?: number;
  /** Whether the particle collides with others. Defaults to true. */
  collides?: boolean;
  /** A fixed particle never moves, but others still collide with it. */
  fixed?: boolean;
  /** How hard the particle drifts about, in px/s². Zero, the default, is off. */
  wander?: number;
  /**
   * How many times a second the particle bounces about its Home when pushed
   * away, until drag settles it. Zero, the default, is off.
   */
  tether?: number;
  /**
   * Called when the particle starts touching another: once per contact, not
   * on every frame they stay touching. It is called from the World's loop,
   * outside React, and causes no render by itself.
   */
  onCollide?: () => void;
  /**
   * Whether a pointer can pick the particle up and throw it. A draggable
   * element claims touches on it, so the page does not scroll from there.
   */
  draggable?: boolean;
  /** The name of the World to join, used when the element is not inside a World element. */
  world?: string;
};

export type Attachment = {
  /** The particle the element follows. */
  readonly particle: Particle;
  /** Changes the existing particle's options in place. */
  update(options: AttachOptions): void;
  /**
   * Ends the attachment, putting the element back in its layout position,
   * or, with `keepPlace`, leaving its `translate` so it stays where it is.
   */
  detach(options?: DetachOptions): void;
};

export type DetachOptions = {
  /** Leaves the element's `translate` as it is, instead of clearing it. */
  keepPlace?: boolean;
};

/**
 * Makes `element` a particle in the World it sits inside. The element is
 * measured relative to the World element, a particle is created where it is
 * drawn, and from then on the World's loop moves the element by writing its
 * CSS `translate`. An inline `translate` already there when it attaches is
 * taken as its offset, so the particle starts there, still, with that offset
 * left out of its Home. Two particle attachments on one element at once are
 * not supported, except as `adoptChildren` lets a child go.
 *
 * Call it from an effect, never during render. The World need not be running
 * yet: the element joins it once it starts.
 */
export function attachParticle(
  element: HTMLElement,
  options: AttachOptions = {},
): Attachment {
  return attachParticleKeepingPlace(element, options);
}

/** An attachment whose detach returns the place it left its element in. */
export type KeepingAttachment = Omit<Attachment, "detach"> & {
  detach(options?: DetachOptions): KeptPlace;
};

/**
 * `attachParticle`, with a detach that returns the place it left the element
 * in, for Adoption to put each child it lets go back from later. Internal:
 * it is not exported from the package.
 */
export function attachParticleKeepingPlace(
  element: HTMLElement,
  options: AttachOptions = {},
): KeepingAttachment {
  const particle = createParticle();
  let current = options;
  // Half the element's larger side, used unless a radius is given.
  let automaticRadius = 0;
  const home = { x: 0, y: 0 };
  // Read by the particle's own Forces on every Step.
  const wanderOptions = { strength: 0 };
  const tetherOptions = { stiffness: 0 };
  let dragging: Dragging | undefined;

  function apply() {
    particle.mass = current.mass ?? 1;
    particle.radius = current.radius ?? automaticRadius;
    particle.collides = current.collides ?? true;
    wanderOptions.strength = current.wander ?? 0;
    tetherOptions.stiffness = current.tether ?? 0;
    // A held particle stays fixed until it is let go.
    particle.fixed = (current.fixed ?? false) || !!dragging?.holding;
    if (current.draggable && !dragging) {
      dragging = startDragging(
        element,
        particle,
        () => member.world(),
        () => current.fixed ?? false,
      );
    } else if (!current.draggable && dragging) {
      dragging.stop();
      dragging = undefined;
    }
  }

  // Where the element's Home is in the World, and the radius its size gives.
  function measureIn(worldElement: HTMLElement) {
    const box = boxIn(worldElement, element);
    return {
      // The box includes the offset the element is drawn at, so take it off.
      at: {
        x: box.x - particleClaim.offset.x,
        y: box.y - particleClaim.offset.y,
      },
      radius: Math.max(box.width, box.height) / 2,
    };
  }

  // Measures the element's Home and size again, moving the particle by as
  // much as its Home moved, so it keeps its offset from it.
  function measure(worldElement: HTMLElement) {
    const { at, radius } = measureIn(worldElement);
    particle.x += at.x - home.x;
    particle.px += at.x - home.x;
    particle.y += at.y - home.y;
    particle.py += at.y - home.y;
    home.x = at.x;
    home.y = at.y;
    automaticRadius = radius;
    apply();
  }

  const drift = wander(particle, wanderOptions);
  const pullHome = tether(particle, home, tetherOptions);
  const moved: MovedElement = {
    element,
    particle,
    force(world, dt) {
      drift(world, dt);
      pullHome(world, dt);
    },
    measure,
    placeWhereShown(worldElement) {
      measure(worldElement);
      // Where the element is shown, which is its Home unless it started
      // with an offset.
      particle.x = particle.px = home.x + particleClaim.offset.x;
      particle.y = particle.py = home.y + particleClaim.offset.y;
    },
    rehome(worldElement) {
      const { at, radius } = measureIn(worldElement);
      // Less than `show` would draw is no move.
      const moved =
        toHundredths(at.x - home.x) !== 0 || toHundredths(at.y - home.y) !== 0;
      const resized = radius !== automaticRadius;
      if (moved) {
        home.x = at.x;
        home.y = at.y;
      }
      if (resized) {
        automaticRadius = radius;
        apply();
      }
      return moved || resized;
    },
    show(fraction, bounds) {
      // A fixed particle is not stepped, so its previous position says
      // nothing about where it has been: it is shown where it is.
      const blend = particle.fixed ? 1 : fraction;
      let x = particle.px + (particle.x - particle.px) * blend;
      let y = particle.py + (particle.y - particle.py) * blend;
      // A bounce sends a particle back by putting its previous position
      // beyond the edge, which drawing must not blend towards.
      if (bounds) {
        const { radius } = particle;
        x = within(x, bounds.x + radius, bounds.x + bounds.width - radius);
        y = within(y, bounds.y + radius, bounds.y + bounds.height - radius);
      }
      // Rounded to a hundredth of a pixel, so an element that is not moving
      // is not written to at all.
      particleClaim.move(toHundredths(x - home.x), toHundredths(y - home.y));
    },
    hide() {
      particleClaim.move(0, 0);
    },
    get restless() {
      return wanderOptions.strength !== 0;
    },
    collided() {
      current.onCollide?.();
    },
  };

  apply();
  // The only writer of the element's `translate`, starting from the offset
  // already on it, as one an attachment that let the element go left there.
  const particleClaim = claimToMove(element);
  const member = memberOf(element, options.world, (world) => {
    world.add(moved);
    return () => {
      // Left mid-hold, for whatever reason, the hold has nothing to follow
      // and would keep the old World awake: it ends without a throw, and
      // dragging starts again.
      if (dragging?.holding) {
        dragging.stop();
        dragging = undefined;
        apply();
      }
      world.remove(moved);
    };
  });

  return {
    particle,
    update(options) {
      current = options;
      apply();
      member.rename(options.world);
      member.wake();
    },
    detach({ keepPlace = false } = {}) {
      dragging?.stop();
      dragging = undefined;
      // Released first, so leaving the World writes nothing.
      const kept = particleClaim.release({ keepPlace });
      member.leave();
      return kept;
    },
  };
}

/**
 * `value` rounded to a hundredth of a pixel: as finely as an element's
 * offset is written, and so the smallest change worth noticing.
 */
function toHundredths(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Clamps `value` to `min`–`max`, unless the range is empty. */
function within(value: number, min: number, max: number): number {
  return min > max ? value : Math.min(Math.max(value, min), max);
}
