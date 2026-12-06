// The single attachment primitive. Everything that makes a DOM element a
// particle, from the Particle component to a World adopting its children,
// calls `startMoving`; measuring and registering happen nowhere else.
// `attachParticle` pairs it with a particle's strong claim; Adoption pairs it
// with an adopting claim.

import {
  createParticle,
  tether,
  wander,
  type Bounce,
  type Collision,
  type Particle,
} from "decaf-physics";
import { startDragging, type Dragging } from "./drag.js";
import { claimToMove, type Mover } from "./claims.js";
import { layoutBoxIn } from "./measure.js";
import { memberOf } from "./registry.js";
import type { MovedElement, RunningWorld } from "./running-world.js";

/** The radius, in World pixels, at which a density is the particle's mass. */
const MASS_RADIUS = 50;
/** The power of the radius that mass grows with when given a density. */
const MASS_POWER = 2;

/**
 * A particle's mass is given directly, or comes from a Density and the size
 * of its collision circle (ADR 0008); not both. Neither is mass 1.
 */
export type MassOptions =
  | {
      /** Defaults to 1. */
      mass?: number;
      density?: never;
    }
  | {
      /**
       * Gives the particle a mass that grows with its collision circle's
       * area: `density × (radius / 50)²`, so density 1 is mass 1 for a
       * 100 px circle. Zero or less makes it fixed, as with `mass`.
       */
      density?: number;
      mass?: never;
    };

export type AttachOptions = MassOptions & {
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
   * Called when the particle starts touching another, with the Collision and
   * its closing speed: once per Collision, not on every Step they stay
   * touching. It is called from the World's loop, outside React, and causes
   * no render by itself.
   */
  onCollide?: (collision: Collision) => void;
  /**
   * Called when the particle hits the World's edge and is sent back, with
   * how fast it hit and which edge: once per hit, never while it rests
   * against the edge. Only while the World's edges bounce. It is called from
   * the World's loop, outside React, and causes no render by itself.
   */
  onBounce?: (bounce: Bounce) => void;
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
 * CSS `translate`, in the element's own pixels, so it is drawn where its
 * particle is even inside a scaled frame (see ADR 0007). An inline
 * `translate` already there when it attaches is taken as its offset, so the
 * particle starts there, still, with that offset left out of its Home. Two
 * particle attachments on one element at once are not supported.
 *
 * Call it from an effect, never during render. The World need not be running
 * yet: the element joins it once it starts.
 */
export function attachParticle(
  element: HTMLElement,
  options: AttachOptions = {},
): Attachment {
  const particleClaim = claimToMove(element);
  const moving = startMoving(element, options, particleClaim);
  return {
    particle: moving.particle,
    update: moving.update,
    detach({ keepPlace = false } = {}) {
      // Left first, so no claim freed by the release starts dragging the
      // element before this one has stopped.
      moving.leave();
      particleClaim.release({ keepPlace });
    },
  };
}

/** An element moving as a particle, from `startMoving`. */
export type Moving = {
  /** The particle the element follows. */
  readonly particle: Particle;
  /** Changes the existing particle's options in place. */
  update(options: AttachOptions): void;
  /**
   * Stops dragging and leaves the World, writing nothing: what the element's
   * `translate` is left at is for whatever gave the Mover to decide.
   */
  leave(): void;
};

/**
 * Makes a particle for `element` and has it join the World the element sits
 * inside, drawing the element through `mover`, which starts from the offset
 * already on it. It knows nothing of claims: whatever gave the Mover decides
 * when it ends.
 */
export function startMoving(
  element: HTMLElement,
  options: AttachOptions,
  mover: Mover,
): Moving {
  const particle = createParticle();
  let current = options;
  // Half the element's larger side, used unless a radius is given.
  let automaticRadius = 0;
  const home = { x: 0, y: 0 };
  // How many World pixels each of the element's own takes on screen, which
  // its `translate` is in. Measured with its Home, and never more often.
  let scale = { x: 1, y: 1 };
  // Read by the particle's own Forces on every Step.
  const wanderOptions = { strength: 0 };
  const tetherOptions = { stiffness: 0 };
  let dragging: Dragging | undefined;
  // The running World joined now, if any.
  let joinedWorld: RunningWorld | undefined;
  // Whether the element is outside the World element it joined, as one
  // joined by name can be. Decided on each join, and kept while joined.
  let outside = false;

  function apply() {
    particle.radius = current.radius ?? automaticRadius;
    particle.mass = massOf(current, particle.radius);
    particle.collides = current.collides ?? true;
    wanderOptions.strength = current.wander ?? 0;
    tetherOptions.stiffness = current.tether ?? 0;
    // A held particle stays fixed until it is let go.
    particle.fixed = (current.fixed ?? false) || !!dragging?.holding;
    if (current.draggable && !dragging) {
      dragging = startDragging(
        element,
        particle,
        joinedWorld,
        () => current.fixed ?? false,
      );
    } else if (!current.draggable && dragging) {
      dragging.stop();
      dragging = undefined;
    }
  }

  // Where the element's Home is in the World, the radius its size gives, and
  // the scale its `translate` is drawn at.
  function measureIn(worldElement: HTMLElement) {
    // Its layout box, leaving out any effect its own transform is playing.
    const box = layoutBoxIn(worldElement, element);
    return {
      // The box includes the offset the element is drawn at, so take it off,
      // in World pixels.
      at: {
        x: box.x - mover.offset.x * box.scaleX,
        y: box.y - mover.offset.y * box.scaleY,
      },
      radius: Math.max(box.width, box.height) / 2,
      scale: { x: box.scaleX, y: box.scaleY },
    };
  }

  // Measures the element's Home, size and scale again, moving the particle
  // by as much as its Home moved, so it keeps its offset from it.
  function measure(worldElement: HTMLElement) {
    const { at, radius, scale: measured } = measureIn(worldElement);
    scale = measured;
    particle.x += at.x - home.x;
    particle.px += at.x - home.x;
    particle.y += at.y - home.y;
    particle.py += at.y - home.y;
    home.x = at.x;
    home.y = at.y;
    automaticRadius = radius;
    apply();
  }

  // Measures the element's Home, size and scale again, leaving the particle
  // where it is in the World, and says whether any of them changed.
  function rehome(worldElement: HTMLElement) {
    const { at, radius, scale: measured } = measureIn(worldElement);
    // Less than `show` would draw is no move.
    const shifted =
      toHundredths(at.x - home.x) !== 0 || toHundredths(at.y - home.y) !== 0;
    const resized = radius !== automaticRadius;
    const rescaled = measured.x !== scale.x || measured.y !== scale.y;
    if (shifted) {
      home.x = at.x;
      home.y = at.y;
    }
    if (resized) {
      automaticRadius = radius;
      apply();
    }
    scale = measured;
    return shifted || resized || rescaled;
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
    relayout(worldElement) {
      // An element inside the World moves with its Home, as its layout in
      // the World changed; one outside it stays where it is in the World,
      // as it does when the page moves it.
      if (outside) rehome(worldElement);
      else measure(worldElement);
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
      // In the element's own pixels, and rounded to a hundredth of one, so
      // an element that is not moving is not written to at all.
      mover.move(
        toHundredths((x - home.x) / scale.x),
        toHundredths((y - home.y) / scale.y),
      );
    },
    hide() {
      // Leaving writes nothing; a World stopping puts the element back.
      if (!left) mover.move(0, 0);
    },
    get restless() {
      return wanderOptions.strength !== 0;
    },
    collided(collision) {
      current.onCollide?.(collision);
    },
    bounced(bounce) {
      current.onBounce?.(bounce);
    },
  };

  apply();
  let left = false;
  const member = memberOf(element, options.world, (world) => {
    outside = !world.element.contains(element);
    // Placed where the element is drawn, not moving: at its Home, unless it
    // started with an inline offset.
    measure(world.element);
    particle.x = particle.px = home.x + mover.offset.x * scale.x;
    particle.y = particle.py = home.y + mover.offset.y * scale.y;
    world.add(moved);
    joinedWorld = world;
    dragging?.joined(world);
    // An element outside the World can be anywhere on the page, and the
    // page can move it relative to the World without resizing anything,
    // which no observer hears of. Its Home is looked at on every frame.
    const stopWatching = outside
      ? world.watch(() => {
          if (rehome(world.element)) world.wake();
        })
      : undefined;
    return () => {
      // Left mid-hold, for whatever reason, the hold has nothing to follow
      // and would keep the old World awake: it ends without a throw, and
      // dragging starts again.
      if (dragging?.holding) {
        dragging.stop();
        dragging = undefined;
        apply();
      }
      joinedWorld = undefined;
      dragging?.joined(undefined);
      stopWatching?.();
      world.remove(moved);
    };
  });

  return {
    particle,
    update(options) {
      current = options;
      apply();
      member.rename(options.world);
      member.wake({ quietly: true });
    },
    leave() {
      left = true;
      dragging?.stop();
      dragging = undefined;
      member.leave();
    },
  };
}

/**
 * The mass `options` give a particle whose collision radius is `radius`, in
 * World pixels. A mass, when given, wins over a density; the radius counts as
 * at least 1 px, so a density never makes a particle fixed.
 */
function massOf(options: AttachOptions, radius: number): number {
  if (options.mass !== undefined) return options.mass;
  if (options.density === undefined) return 1;
  return options.density * (Math.max(radius, 1) / MASS_RADIUS) ** MASS_POWER;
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
