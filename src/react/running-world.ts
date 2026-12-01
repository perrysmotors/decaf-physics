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
  type Bounce,
  type Bounds,
  type Collision,
  type Constraint,
  type EdgeMode,
  type Force,
  type Particle,
  type World,
} from "decaf-physics";
import { startLoop, type Loop } from "./loop.js";
import { sizeOf } from "./measure.js";
import { startPointer, type PointerSettings } from "./pointer.js";
import { checkUnlisted, listWorld } from "./registry.js";
import { removeFrom } from "./remove-from.js";
import { tiltGravity, tiltState, watchTilt } from "./tilt.js";
import { watchSettling, type Waking, type WorldEvents } from "./settling.js";

/** What happens at the World's bounds: nothing, bounce or wrap. */
export type Edges = "none" | EdgeMode;

export type WorldSettings = {
  drag: number;
  /** In px/s², y pointing down. */
  gravity: { x: number; y: number };
  edges: Edges;
  collisions: boolean;
  /** Lists the World under this name too, for elements outside it. */
  name?: string;
  /** The built-in pointer force. Defaults to none. */
  pointer?: PointerSettings;
  /**
   * Follows Tilt while it is On, with this gravity in px/s² when the phone
   * stands upright, in place of `gravity`; negative pulls away from the
   * floor. Defaults to not following.
   */
  tilt?: number;
};

/** How long Tilt gravity takes to follow a reading most of the way, in seconds. */
const TILT_SMOOTHING = 0.1;
/** The share of Tilt strength that Tilt gravity must change by to wake a settled World. */
const TILT_WAKE = 0.02;

const NO_POINTER: PointerSettings = { mode: "none", strength: 0, reach: 0 };

/** An element moved as a particle by an attachment, as the World sees it. */
export type MovedElement = {
  readonly element: HTMLElement;
  readonly particle: Particle;
  /** The particle's own Forces (wander and tether), run on every Step. */
  readonly force: Force;
  /**
   * The element's layout may have changed, as the World element or the
   * element resized: it measures its Home and size again, relative to the
   * World element, and decides for itself whether the particle moves too.
   */
  relayout(worldElement: HTMLElement): void;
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
  collided(collision: Collision): void;
  /** Called once each time the particle bounces off the World's edge. */
  bounced(bounce: Bounce): void;
};

export type RunningWorld = {
  readonly engine: World;
  readonly element: HTMLElement;
  /** Whether the World runs no simulation, leaving everything in layout. */
  readonly still: boolean;
  add(attached: MovedElement): void;
  remove(attached: MovedElement): void;
  /** Changes settings in place; nothing is rebuilt. */
  update(settings: WorldSettings): void;
  /**
   * Calls `callback` at the start of every frame, before the World steps,
   * with the seconds since the last frame, until the returned function is
   * called. Frames run only while the World runs: none before it starts in
   * view, while it is out of sight or settled, and the first after a pause
   * reports no time passing.
   */
  everyFrame(callback: (elapsed: number) => void): () => void;
  /**
   * Like `everyFrame`, but also called on every frame while the World is
   * settled, when nothing else runs, to notice anything that should wake it,
   * as an Attractor watches its element. It should read the page and never
   * write to it. Frames are asked for only while the World is in view.
   */
  watch(callback: () => void): () => void;
  stop(): void;
  /**
   * Input arrived: a settled World wakes. Call it for anything that moves
   * particles; quietly for a change to the World's setup.
   */
  wake(waking?: Waking): void;
  /**
   * Adds `force` to the engine World and wakes it. The returned remover
   * takes it out and wakes the World again, unless the World is stopping;
   * calling it more than once does nothing.
   */
  addForce(force: Force): () => void;
  /**
   * Keeps the World awake, never settling, until the returned release is
   * called, as for a moving Attractor or a held particle. Holders are counted.
   */
  keepAwake(): () => void;
};

/**
 * Starts a World on `element` and lists it, so attachments inside it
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
  // Checked before anything starts: a World refused here leaves no loop,
  // observer or listener behind, since nothing could stop them.
  checkUnlisted(element);
  // A fresh seed per mount: chosen here, in an effect, never during render.
  const engine = createWorld({ seed: Math.floor(Math.random() * 2 ** 32) });
  const settings: WorldSettings = {
    ...initial,
    gravity: { ...initial.gravity },
  };
  const bounds: Bounds = { x: 0, y: 0, width: 0, height: 0 };
  const attachments = new Set<MovedElement>();

  // Forces and Constraints read `settings` and `bounds` on every Step, so a
  // change takes effect without replacing any of them. Gravity is the
  // World's own, or Tilt gravity while following Tilt.
  const appliedGravity = { ...settings.gravity };
  engine.forces.push(gravity(appliedGravity));
  const reportCollision = (a: Particle, b: Particle, collision: Collision) => {
    for (const attached of attachments) {
      if (attached.particle === a || attached.particle === b) {
        attached.collided(collision);
      }
    }
  };
  // Made afresh each time collisions are turned on: one left over from
  // before would remember pairs as still touching and miss their Collision.
  let collisions: Constraint | undefined;
  const reportBounce = (particle: Particle, bounce: Bounce) => {
    for (const attached of attachments) {
      if (attached.particle === particle) attached.bounced(bounce);
    }
  };
  const bounce = edges(bounds, "bounce", { onBounce: reportBounce });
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
  // Each attached particle's own Forces.
  engine.forces.push((world, dt) => {
    for (const attached of attachments) attached.force(world, dt);
  });

  function measureBounds() {
    const size = sizeOf(element);
    bounds.width = size.width;
    bounds.height = size.height;
  }

  // One observer watches the World element and every attached element.
  const resizes = new ResizeObserver((entries) => {
    const resized = new Set(entries.map((entry) => entry.target));
    if (resized.has(element)) measureBounds();
    for (const attached of attachments) {
      if (resized.has(element) || resized.has(attached.element)) {
        attached.relayout(element);
      }
    }
    settling.wake({ quietly: true });
  });
  resizes.observe(element);
  measureBounds();

  const timestep = createTimestep();
  const frameCallbacks = new Set<(elapsed: number) => void>();
  function everyFrame(callback: (elapsed: number) => void) {
    frameCallbacks.add(callback);
    return () => frameCallbacks.delete(callback);
  }
  /** Tilt gravity in px/s², or undefined while the World uses its own. */
  function tiltTarget(): { x: number; y: number } | undefined {
    const share = settings.tilt === undefined ? undefined : tiltGravity();
    if (!share) return undefined;
    return { x: share.x * settings.tilt!, y: share.y * settings.tilt! };
  }
  // Whether `appliedGravity` is Tilt gravity, so it is smoothed rather than set.
  let tilting = false;
  function applyGravity(elapsed: number) {
    const target = tiltTarget();
    if (!target) {
      tilting = false;
      appliedGravity.x = settings.gravity.x;
      appliedGravity.y = settings.gravity.y;
      return;
    }
    // Switching to Tilt gravity takes it at once; after that it is smoothed.
    const follow = tilting ? 1 - Math.exp(-elapsed / TILT_SMOOTHING) : 1;
    tilting = true;
    appliedGravity.x += (target.x - appliedGravity.x) * follow;
    appliedGravity.y += (target.y - appliedGravity.y) * follow;
  }

  function frame(elapsed: number) {
    applyGravity(elapsed);
    for (const callback of frameCallbacks) callback(elapsed);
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
  // Tilt turning On or Off swaps the World's gravity, which wakes it however
  // close the two are. While Tilt stays On, only a reading that moves Tilt
  // gravity well away from what the World is using wakes it, so a phone on a
  // table lets it settle.
  let tiltOn = tiltState() === "on";
  const stopTilt = still
    ? undefined
    : watchTilt(() => {
        const wasOn = tiltOn;
        tiltOn = tiltState() === "on";
        if (settings.tilt === undefined) return;
        if (tiltOn !== wasOn) return running.wake();
        const target = tiltTarget();
        if (!target) return;
        const moved = Math.hypot(
          target.x - appliedGravity.x,
          target.y - appliedGravity.y,
        );
        if (!tilting || moved > TILT_WAKE * Math.abs(settings.tilt))
          running.wake();
      });

  const running: RunningWorld = {
    engine,
    element,
    still,
    add(attached) {
      if (attachments.has(attached)) return;
      attachments.add(attached);
      engine.particles.push(attached.particle);
      resizes.observe(attached.element);
      settling.wake();
    },
    remove(attached) {
      if (!attachments.delete(attached)) return;
      removeFrom(engine.particles, attached.particle);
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
      settings.tilt = next.tilt;
      applyGravity(0);
      pointer?.update(next.pointer ?? NO_POINTER);
      listing.rename(next.name);
      settling.wake({ quietly: true });
    },
    everyFrame,
    // A still World has no loop, and nothing to watch for.
    watch: (callback) => loop?.watch(callback) ?? (() => {}),
    // A World being stopped is not woken by what leaves it.
    wake: (waking) => {
      if (!stopped) settling.wake(waking);
    },
    addForce(force) {
      engine.forces.push(force);
      running.wake();
      let added = true;
      return () => {
        if (!added) return;
        added = false;
        // Particles the Force was holding may now move.
        removeFrom(engine.forces, force);
        running.wake();
      };
    },
    keepAwake: () => settling.keepAwake(),
    stop() {
      stopped = true;
      listing.close();
      loop?.stop();
      pointer?.stop();
      stopTilt?.();
      resizes.disconnect();
    },
  };
  // Listed under its element now, and under its name by `update`.
  const listing = listWorld(element, running);
  running.update(settings);
  return running;
}
