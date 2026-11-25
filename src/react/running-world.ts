// A World running on the page: the engine World, the bounds and settings it
// reads live, the elements attached to it, and the loop that moves them.

import {
  advance,
  collide,
  createTimestep,
  createWorld,
  edges,
  gravity,
  step,
  type Bounds,
  type Constraint,
  type Force,
  type Particle,
  type World,
} from "decaf-physics";
import { startLoop, type Loop } from "./loop.js";
import { startPointer, type PointerSettings } from "./pointer.js";
import { closeWorld, openWorld } from "./registry.js";
import { watchSettling, type WorldEvents } from "./settling.js";

/** What happens at the World's bounds: nothing, bounce or wrap. */
export type Edges = "none" | "bounce" | "wrap";

export type WorldSettings = {
  drag: number;
  /** In px/s², y pointing down. */
  gravity: { x: number; y: number };
  edges: Edges;
  collisions: boolean;
  /** Registers the World under this name too, for elements outside it. */
  name?: string;
  /** The built-in pointer force. Defaults to none. */
  pointer?: PointerSettings;
};

const NO_POINTER: PointerSettings = { mode: "none", strength: 0, radius: 0 };

/** One element attached to a World, as the World sees it. */
export type Attached = {
  readonly element: HTMLElement;
  readonly particle: Particle;
  /** Where layout placed the element's centre, relative to the World element. */
  readonly home: { x: number; y: number };
  /** The particle's own Force (wander), run on every Step. */
  readonly force: Force;
  /** The particle's own Constraint (tether), run on every Step. */
  readonly constraint: Constraint;
  /** Measures the element again, returning how far its Home moved. */
  measure(worldElement: Element): { x: number; y: number };
  /**
   * Moves the element to the particle, blending its last two positions, and
   * keeping it within `bounds` when given, as they are while bouncing.
   */
  show(fraction: number, bounds?: Bounds): void;
  /** Puts the element back in its layout position. */
  hide(): void;
  /** Whether the particle moves by itself (wanders), so the World never settles. */
  readonly restless: boolean;
  /** Called once when the particle starts touching another. */
  collided(): void;
};

export type RunningWorld = {
  readonly engine: World;
  readonly element: HTMLElement;
  /** Whether the World runs no simulation, leaving everything in layout. */
  readonly still: boolean;
  add(attached: Attached): void;
  remove(attached: Attached): void;
  /** Changes settings in place; nothing is rebuilt. */
  update(settings: WorldSettings): void;
  /**
   * Calls `callback` at the start of every frame, before the World steps,
   * until the returned function is called.
   */
  everyFrame(callback: () => void): () => void;
  /**
   * Like `everyFrame`, but also called on every frame while the World is
   * settled, when nothing else runs, to notice anything that should wake it,
   * as an Attractor watches its element. It should read the page and never
   * write to it. Frames are asked for only while the World is in view.
   */
  watch(callback: () => void): () => void;
  stop(): void;
  /** Input arrived: a settled World wakes. Call it for anything that moves particles. */
  wake(): void;
  /**
   * Keeps the World awake, never settling, until the returned release is
   * called, as for a moving Attractor or a held particle. Holders are counted.
   */
  keepAwake(): () => void;
};

/**
 * Starts a World on `element` and registers it, so attachments inside it
 * join. With `still` set, as when reduced motion is preferred, no loop runs
 * and elements stay in their layout positions. With `startInView`, nothing
 * moves until the element is first well in view.
 */
export function startWorld(
  element: HTMLElement,
  initial: WorldSettings,
  {
    still = false,
    startInView = false,
    ...events
  }: { still?: boolean; startInView?: boolean } & WorldEvents = {},
): RunningWorld {
  // A fresh seed per mount: chosen here, in an effect, never during render.
  const engine = createWorld({ seed: Math.floor(Math.random() * 2 ** 32) });
  const settings: WorldSettings = {
    ...initial,
    gravity: { ...initial.gravity },
  };
  const bounds: Bounds = { x: 0, y: 0, width: 0, height: 0 };
  const attachments = new Set<Attached>();
  // The name the World is registered under, besides its element.
  let name: string | undefined;

  // Forces and Constraints read `settings` and `bounds` on every Step, so a
  // change takes effect without replacing any of them.
  engine.forces.push(gravity(settings.gravity));
  const reportCollision = (a: Particle, b: Particle) => {
    for (const attached of attachments) {
      if (attached.particle === a || attached.particle === b) {
        attached.collided();
      }
    }
  };
  // Made afresh each time collisions are turned on: one left over from
  // before would remember pairs as still touching and miss their Collision.
  let collisions: Constraint | undefined;
  const bounce = edges(bounds, "bounce");
  const wrap = edges(bounds, "wrap");
  engine.constraints.push((world, dt) => {
    if (!settings.collisions) {
      collisions = undefined;
      return;
    }
    collisions ??= collide({ onCollide: reportCollision });
    collisions(world, dt);
  });
  engine.constraints.push((world, dt) => {
    if (settings.edges === "bounce") bounce(world, dt);
    if (settings.edges === "wrap") wrap(world, dt);
  });
  // Each attached particle's own Force and Constraint.
  engine.forces.push((world, dt) => {
    for (const attached of attachments) attached.force(world, dt);
  });
  engine.constraints.push((world, dt) => {
    for (const attached of attachments) attached.constraint(world, dt);
  });

  function measureBounds() {
    const box = element.getBoundingClientRect();
    bounds.width = box.width;
    bounds.height = box.height;
  }

  // Re-measures an element, keeping its particle's offset from Home.
  function remeasure(attached: Attached) {
    const moved = attached.measure(element);
    const { particle } = attached;
    particle.x += moved.x;
    particle.px += moved.x;
    particle.y += moved.y;
    particle.py += moved.y;
  }

  // One observer watches the World element and every attached element.
  const resizes = new ResizeObserver((entries) => {
    const resized = new Set(entries.map((entry) => entry.target));
    if (resized.has(element)) measureBounds();
    for (const attached of attachments) {
      if (resized.has(element) || resized.has(attached.element)) {
        remeasure(attached);
      }
    }
    settling.wake();
  });
  resizes.observe(element);
  measureBounds();

  const timestep = createTimestep();
  const frameCallbacks = new Set<() => void>();
  function everyFrame(callback: () => void) {
    frameCallbacks.add(callback);
    return () => frameCallbacks.delete(callback);
  }
  function frame(elapsed: number) {
    for (const callback of frameCallbacks) callback();
    const fraction = advance(timestep, elapsed, (dt) => step(engine, dt));
    const keepTo = settings.edges === "bounce" ? bounds : undefined;
    for (const attached of attachments) attached.show(fraction, keepTo);
    settling.check(elapsed);
  }
  const loop: Loop | undefined = still
    ? undefined
    : startLoop(element, frame, { startInView });
  let stopped = false;
  const settling = watchSettling(engine, loop, events, () =>
    [...attachments].some((attached) => attached.restless),
  );
  // Nothing moves when still, so the pointer is not listened to.
  const pointer = still
    ? undefined
    : startPointer(element, engine, everyFrame, settling.wake);

  const running: RunningWorld = {
    engine,
    element,
    still,
    add(attached) {
      if (attachments.has(attached)) return;
      attachments.add(attached);
      attached.measure(element);
      const { particle, home } = attached;
      particle.x = particle.px = home.x;
      particle.y = particle.py = home.y;
      engine.particles.push(particle);
      resizes.observe(attached.element);
      settling.wake();
    },
    remove(attached) {
      if (!attachments.delete(attached)) return;
      const index = engine.particles.indexOf(attached.particle);
      if (index >= 0) engine.particles.splice(index, 1);
      resizes.unobserve(attached.element);
      attached.hide();
      // Others may now have room to move; but a World stopping stays asleep.
      if (!stopped) settling.wake();
    },
    update(next) {
      engine.drag = next.drag;
      settings.gravity.x = next.gravity.x;
      settings.gravity.y = next.gravity.y;
      settings.edges = next.edges;
      settings.collisions = next.collisions;
      pointer?.update(next.pointer ?? NO_POINTER);
      if (next.name !== name) {
        if (name) closeWorld(name, running);
        name = next.name;
        if (name) openWorld(name, running);
      }
      settling.wake();
    },
    everyFrame,
    // A still World has no loop, and nothing to watch for.
    watch: (callback) => loop?.watch(callback) ?? (() => {}),
    // A World being stopped is not woken by what leaves it.
    wake: () => {
      if (!stopped) settling.wake();
    },
    keepAwake: () => settling.keepAwake(),
    stop() {
      stopped = true;
      closeWorld(element, running);
      if (name) closeWorld(name, running);
      loop?.stop();
      pointer?.stop();
      resizes.disconnect();
    },
  };
  running.update(settings);
  openWorld(element, running);
  return running;
}
