// The single attachment primitive. Everything that makes a DOM element a
// particle, from the Particle component to a World adopting its children,
// calls this; measuring and registering happen nowhere else.

import { createParticle, tether, wander, type Particle } from "decaf-physics";
import { startDragging, type Dragging } from "./drag.js";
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

/** The attribute that marks an attached element. */
export const PARTICLE_ATTRIBUTE = "data-decaf-particle";

/**
 * Makes `element` a particle in the World it sits inside. The element is
 * measured relative to the World element, a particle is created where it is
 * drawn, and from then on the World's loop moves the element by writing its
 * CSS `translate`. Nothing else sets `translate` while a particle is
 * attached; an inline one already there when it attaches is taken as its
 * offset, so the particle starts there, still, with that offset left out of
 * its Home.
 *
 * Call it from an effect, never during render. The World need not be running
 * yet: the element joins it once it starts.
 */
export function attachParticle(
  element: HTMLElement,
  options: AttachOptions = {},
): Attachment {
  const particle = createParticle();
  let current = options;
  // Half the element's larger side, used unless a radius is given.
  let automaticRadius = 0;
  const home = { x: 0, y: 0 };
  // The offset last written to `translate`. One already written inline, as
  // by an attachment that let the element go where it was, is taken as this
  // one's own, so the particle starts there.
  const shown = offsetIn(element);
  // Read by the particle's own Forces on every Step.
  const wanderOptions = { strength: 0 };
  const tetherOptions = { stiffness: 0 };
  let dragging: Dragging | undefined;
  // Set while `world` changes, so only a rename, not the World stopping,
  // ends a hold.
  let renaming = false;
  // Set once detaching with `keepPlace`, so leaving the World keeps the
  // element's `translate`.
  let keepingPlace = false;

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

  function write(x: number, y: number) {
    if (x === shown.x && y === shown.y) return;
    shown.x = x;
    shown.y = y;
    element.style.translate = x === 0 && y === 0 ? "" : `${x}px ${y}px`;
  }

  // Measures the element's Home and size again, moving the particle by as
  // much as its Home moved, so it keeps its offset from it.
  function measure(worldElement: HTMLElement) {
    const box = boxIn(worldElement, element);
    // The box includes the offset this attachment wrote, so take it off.
    const x = box.x - shown.x;
    const y = box.y - shown.y;
    particle.x += x - home.x;
    particle.px += x - home.x;
    particle.y += y - home.y;
    particle.py += y - home.y;
    home.x = x;
    home.y = y;
    automaticRadius = Math.max(box.width, box.height) / 2;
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
      particle.x = particle.px = home.x + shown.x;
      particle.y = particle.py = home.y + shown.y;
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
      write(
        Math.round((x - home.x) * 100) / 100,
        Math.round((y - home.y) * 100) / 100,
      );
    },
    hide() {
      if (!keepingPlace) write(0, 0);
    },
    get restless() {
      return wanderOptions.strength !== 0;
    },
    collided() {
      current.onCollide?.();
    },
  };

  apply();
  element.setAttribute(PARTICLE_ATTRIBUTE, "");
  const member = memberOf(element, options.world, (world) => {
    world.add(moved);
    return () => {
      // Renamed mid-hold, the hold has nothing to follow and would keep the
      // old World awake: it ends without a throw, and dragging starts again.
      if (renaming && dragging?.holding) {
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
      renaming = true;
      member.rename(options.world);
      renaming = false;
      member.wake();
    },
    detach({ keepPlace = false } = {}) {
      keepingPlace = keepPlace;
      dragging?.stop();
      dragging = undefined;
      member.leave();
      moved.hide();
      element.removeAttribute(PARTICLE_ATTRIBUTE);
    },
  };
}

/**
 * The offset in px an element's inline `translate` holds, or none. A
 * `translate` from a stylesheet is not read: it stays part of Home.
 */
function offsetIn(element: HTMLElement): { x: number; y: number } {
  const parts = element.style.translate.split(" ").filter(Boolean);
  if (parts.length === 0 || !parts.every((part) => part.endsWith("px"))) {
    return { x: 0, y: 0 };
  }
  const [x = 0, y = 0] = parts.map((part) => parseFloat(part));
  return { x, y };
}

/** Clamps `value` to `min`–`max`, unless the range is empty. */
function within(value: number, min: number, max: number): number {
  return min > max ? value : Math.min(Math.max(value, min), max);
}
