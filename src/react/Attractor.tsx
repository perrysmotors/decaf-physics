import { attract, type AttractOptions, type Force } from "decaf-physics";
import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";
import { joinWorld, worldKeyFor } from "./registry.js";
import { removeFrom } from "./remove-from.js";
import type { RunningWorld } from "./running-world.js";

export type AttractorOptions = {
  /**
   * The pull at the element's centre, in px/s², fading to nothing at the
   * radius. Negative pushes away instead. Defaults to 2000.
   */
  strength?: number;
  /** How far the pull reaches from the element's centre, in px. Defaults to 200. */
  radius?: number;
  /** The name of the World to pull in, used when the element is not inside a World element. */
  world?: string;
};

/** The attribute that marks an Attractor's element, so adoption skips it. */
export const ATTRACTOR_ATTRIBUTE = "data-decaf-attractor";

export type AttractorProps = ComponentPropsWithoutRef<"div"> & AttractorOptions;

/**
 * Pulls the particles of its World towards wherever its element is on
 * screen, or pushes them away. The element is measured every frame, so CSS
 * animation, layout or anything else that moves it moves the pull. It never
 * moves itself and is not a particle.
 */
export function Attractor({
  strength,
  radius,
  world,
  children,
  ...rest
}: AttractorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const attractor = useRef<AttachedAttractor>(null);
  const options: AttractorOptions = { strength, radius, world };

  // Attached with the options of the render that mounted it; later changes
  // arrive through the effect after this one.
  useEffect(() => {
    const attached = attachAttractor(ref.current!, options);
    attractor.current = attached;
    return () => {
      attached.detach();
      attractor.current = null;
    };
  }, []);

  // A changed option mutates the running Force; nothing is recreated.
  useEffect(() => {
    attractor.current?.update(options);
  }, [strength, radius]);

  return (
    <div {...rest} {...{ [ATTRACTOR_ATTRIBUTE]: "" }} ref={ref}>
      {children}
    </div>
  );
}

type AttachedAttractor = {
  update(options: AttractorOptions): void;
  detach(): void;
};

/**
 * Adds an attraction Force to the World `element` belongs to, aimed every
 * frame at the element's centre.
 */
function attachAttractor(
  element: HTMLElement,
  options: AttractorOptions,
): AttachedAttractor {
  // Read live by the Force. The target is overwritten every frame from the
  // element's box: it is never the source of the position.
  const target = { x: 0, y: 0 };
  const settings: AttractOptions = { strength: 0, radius: 0 };
  const force: Force = attract(target, settings);

  function apply(next: AttractorOptions) {
    settings.strength = next.strength ?? 2000;
    settings.radius = next.radius ?? 200;
  }
  apply(options);

  let joined: RunningWorld | undefined;
  function join(world: RunningWorld) {
    joined = world;
    world.engine.forces.push(force);
    const follow = () => {
      const box = element.getBoundingClientRect();
      const origin = world.element.getBoundingClientRect();
      const x = box.x + box.width / 2 - origin.x;
      const y = box.y + box.height / 2 - origin.y;
      // While the element moves the World is kept from settling, and a
      // settled World is woken when it starts moving again.
      if (x !== target.x || y !== target.y) world.wake();
      target.x = x;
      target.y = y;
    };
    follow();
    const stopFollowing = world.watch(follow);
    world.wake();

    return () => {
      joined = undefined;
      removeFrom(world.engine.forces, force);
      stopFollowing();
      world.wake();
    };
  }

  const key = worldKeyFor(element) ?? options.world;
  const leave = key ? joinWorld(key, join) : undefined;

  return {
    update(next) {
      apply(next);
      joined?.wake();
    },
    detach() {
      leave?.();
    },
  };
}
