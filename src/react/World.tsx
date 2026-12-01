import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";
import type { PointerMode } from "./pointer.js";
import { adoptChildren, type Adoption } from "./adopt.js";
import type { AttachOptions } from "./attach.js";
import { WORLD_ATTRIBUTE } from "./registry.js";
import {
  startWorld,
  type Edges,
  type RunningWorld,
  type WorldSettings,
} from "./running-world.js";
import type { WorldEvents } from "./settling.js";

export type WorldProps = ComponentPropsWithoutRef<"div"> & {
  /** How quickly particles slow down. Zero is none. Defaults to 1. */
  drag?: number;
  /** In px/s², y pointing down. Defaults to none. */
  gravity?: { x: number; y: number };
  /**
   * Follows Tilt: while Tilt is On, gravity comes from the phone's lean, with
   * this strength in px/s² when it stands upright and none when it lies
   * flat. A negative strength pulls away from the floor instead, so things
   * rise like bubbles. `gravity` applies while Tilt is Off, and before its
   * first reading. Turn Tilt on with `useTilt`. Defaults to not following.
   */
  tilt?: number;
  /** What happens at the World element's bounds. Defaults to bounce. */
  edges?: Edges;
  /** Whether particles collide with each other. Defaults to true. */
  collisions?: boolean;
  /** A name that Attractors and Particles outside the World element can find it by. */
  name?: string;
  /** A force that follows the mouse, or a finger while it is down. Defaults to none. */
  pointer?: PointerMode;
  /** The pointer's pull or push at its centre, in px/s². Defaults to 2000. */
  pointerStrength?: number;
  /** How far the pointer reaches, in px. Defaults to 150. */
  pointerReach?: number;
  /**
   * Holds every particle at its Home until the World is first well in view
   * (half of it, or half the screen), so its opening motion is seen. Read
   * when the World starts. Defaults to off: the World starts as soon as any
   * of it shows.
   */
  startInView?: boolean;
  /**
   * Runs no simulation: every element stays in its layout position, as when
   * reduced motion is preferred, and no pointer can pick a particle up. The
   * particles are still measured, so `getWorld` reports each at its Home with
   * its radius, as for drawing guides in an editor. Changing it starts the
   * World afresh. Defaults to off.
   */
  still?: boolean;
  /**
   * Makes each direct child a particle, given these default particle options
   * or the defaults when true. Defaults to off.
   */
  adopt?: boolean | AttachOptions;
} & WorldEvents;

const NO_GRAVITY = { x: 0, y: 0 };

/**
 * A World element: its box is the World's bounds, and Particles anywhere
 * inside it take part. It owns one simulation, which runs outside React: the
 * element renders once and the World's loop moves the particles.
 */
export function World({
  drag = 1,
  gravity = NO_GRAVITY,
  tilt,
  edges = "bounce",
  collisions = true,
  name,
  pointer = "none",
  pointerStrength = 2000,
  pointerReach = 150,
  startInView = false,
  still = false,
  adopt = false,
  onSettle,
  onWake,
  children,
  ...rest
}: WorldProps) {
  const ref = useRef<HTMLDivElement>(null);
  const world = useRef<RunningWorld>(null);
  const settings: WorldSettings = {
    drag,
    gravity,
    tilt,
    edges,
    collisions,
    name,
    pointer: {
      mode: pointer,
      strength: pointerStrength,
      reach: pointerReach,
    },
  };

  // The latest callbacks, kept up to date without waking the World.
  const events = useRef<WorldEvents>({});
  useEffect(() => {
    events.current = { onSettle, onWake };
  });

  // Started with the settings of the render that mounted it; later changes
  // arrive through the effect after this one. Only becoming still or moving
  // again starts it afresh.
  useEffect(() => {
    const running = startWorld(ref.current!, settings, {
      still: still || prefersReducedMotion(),
      startInView,
      onSettle: () => events.current.onSettle?.(),
      onWake: () => events.current.onWake?.(),
    });
    world.current = running;
    return () => {
      running.stop();
      world.current = null;
    };
  }, [still]);

  // A changed prop mutates the running World; nothing is rebuilt.
  useEffect(() => {
    world.current?.update(settings);
  }, [
    drag,
    gravity.x,
    gravity.y,
    tilt,
    edges,
    collisions,
    name,
    pointer,
    pointerStrength,
    pointerReach,
  ]);

  // Adoption runs after the effects of any Particles inside, so they are
  // already attached and are skipped. Only turning it off and on adopts the
  // children afresh; changed options update the adopted particles in place.
  const adopting = adopt === false ? undefined : adopt === true ? {} : adopt;
  // The latest callbacks, kept up to date without waking the World.
  const adoptedCollided = useRef(adopting?.onCollide);
  const adoptedBounced = useRef(adopting?.onBounce);
  useEffect(() => {
    adoptedCollided.current = adopting?.onCollide;
    adoptedBounced.current = adopting?.onBounce;
  });
  const adoptOptions: AttachOptions = {
    ...adopting,
    onCollide: (collision) => adoptedCollided.current?.(collision),
    onBounce: (bounce) => adoptedBounced.current?.(bounce),
  };
  const adoption = useRef<Adoption>(null);
  useEffect(() => {
    if (!adopting) return;
    const started = adoptChildren(ref.current!, adoptOptions);
    adoption.current = started;
    return () => {
      started();
      adoption.current = null;
    };
  }, [adopting !== undefined]);
  // Functions are left out of the key; the callback is followed above.
  useEffect(() => {
    adoption.current?.update(adoptOptions);
  }, [JSON.stringify(adopting)]);

  return (
    <div {...rest} {...{ [WORLD_ATTRIBUTE]: "" }} ref={ref}>
      {children}
    </div>
  );
}

function prefersReducedMotion(): boolean {
  if (typeof matchMedia !== "function") return false;
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}
