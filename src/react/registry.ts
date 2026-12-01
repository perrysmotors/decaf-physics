// How an Attachment, an Attractor or an added Force takes part in a World,
// found through the DOM (see ADR 0001: Worlds are found through the DOM, not
// React context).
//
// A running World is listed under a key: its World element, and its name if
// it has one. A name means one World at a time: the first World to start
// under it. Any others with that name queue behind it, and the next takes
// over when it closes. Anything taking part in a World joins as a Member,
// which works out the key and is handed the World while it runs. React runs a
// child's effects before its parent's, so a Particle usually joins before its
// World has started: it waits here until the World arrives, and is handed the
// World again if it stops and starts again, as it does under StrictMode.

import type { RunningWorld } from "./running-world.js";
import type { Waking } from "./settling.js";

/** What a World is listed under. */
type WorldKey = Element | string;

/** The attribute that marks a World element. */
export const WORLD_ATTRIBUTE = "data-decaf-world";

/**
 * Takes part in a World that has started, returning what to do when it
 * stops or is left.
 */
type Join = (world: RunningWorld) => () => void;

/** Something taking part in a World, whether or not that World runs yet. */
export type Member = {
  /** The World running now, if any. */
  world(): RunningWorld | undefined;
  /** Wakes the World; does nothing if none is running. */
  wake(waking?: Waking): void;
  /**
   * Changes the World name, leaving the old World and joining the new one.
   * Does nothing if the key stays the same, as it does for an element inside
   * a World element.
   */
  rename(name: string | undefined): void;
  /** Leaves for good. Safe to call more than once. */
  leave(): void;
};

type Membership = { join: Join; leave?: () => void };

const worlds = new Map<WorldKey, RunningWorld>();
// Everything that joined each key, whether or not its World runs.
const members = new Map<WorldKey, Set<Membership>>();
// The Worlds that opened under each name, in order. The first is the active
// one, listed in `worlds`; the rest wait their turn.
const queues = new Map<string, RunningWorld[]>();

/**
 * How a running World is listed, the World-side counterpart of a Member.
 * It is listed under its World element from the start, and under its name
 * while it has one.
 */
export type Listing = {
  /** Leaves the old name and takes the new one. Does nothing if unchanged. */
  rename(name: string | undefined): void;
  /** Takes the World out of the registry. Safe to call more than once. */
  close(): void;
};

/**
 * Throws if `element` already has a running World. An element holds one
 * World at a time, since the Members there could not be in both. Names
 * queue, but elements cannot clash: a `<World>` lists only its own element,
 * and React stops a World before starting another there. Called before a
 * World starts anything, so a refused World leaves nothing running.
 */
export function checkUnlisted(element: Element): void {
  if (worlds.has(element)) {
    throw new Error(
      "decaf-physics: this element already has a running World; stop it before starting another",
    );
  }
}

/**
 * Lists a running World under its World element, handing it to everything
 * waiting there. It is listed under a name once it is given one. Throws, as
 * `checkUnlisted` does, if the element already has a running World.
 */
export function listWorld(element: Element, world: RunningWorld): Listing {
  checkUnlisted(element);
  let name: string | undefined;
  let closed = false;
  openKey(element, world);
  return {
    rename(next) {
      if (closed || next === name) return;
      if (name) closeName(name, world);
      name = next;
      if (name) openName(name, world);
    },
    close() {
      if (closed) return;
      closed = true;
      closeKey(element, world);
      if (name) closeName(name, world);
      name = undefined;
    },
  };
}

/**
 * Queues a World under `name`. The first in the queue is the one listed under
 * the name; the others wait for it to close.
 */
function openName(name: string, world: RunningWorld): void {
  let queue = queues.get(name);
  if (!queue) queues.set(name, (queue = []));
  queue.push(world);
  if (queue.length === 1) openKey(name, world);
  // Warned in every build: the one likely to see it is a designer whose
  // component is placed twice on a published page.
  else
    console.warn(
      `decaf-physics: a World called "${name}" is already running; this one waits until it stops`,
    );
}

/**
 * Takes a World out of the queue under `name`, handing the name to the next
 * if it was the active one.
 */
function closeName(name: string, world: RunningWorld): void {
  const queue = queues.get(name);
  const index = queue?.indexOf(world) ?? -1;
  if (!queue || index < 0) return;
  queue.splice(index, 1);
  if (index > 0) return;
  closeKey(name, world);
  if (queue.length > 0) openKey(name, queue[0]!);
  else queues.delete(name);
}

/** Lists a World under `key`, handing it to everything waiting for it. */
function openKey(key: WorldKey, world: RunningWorld): void {
  worlds.set(key, world);
  for (const member of members.get(key) ?? []) {
    member.leave = member.join(world);
  }
}

/** Takes a World off `key`; what joined it waits for its return. */
function closeKey(key: WorldKey, world: RunningWorld): void {
  if (worlds.get(key) !== world) return;
  for (const member of members.get(key) ?? []) {
    member.leave?.();
    member.leave = undefined;
  }
  worlds.delete(key);
}

/**
 * Joins the World `element` is in: its nearest World element above it, not
 * counting the element itself, or else the World called `name`.
 */
export function memberOf(
  element: Element,
  name: string | undefined,
  join: Join,
): Member {
  const parent = element.parentElement;
  return joinMember(parent ? worldElementOf(parent) : undefined, name, join);
}

/**
 * Joins the World a World element, any element inside one, or a World name
 * points at. The element itself counts if it is a World element.
 */
export function pointedAt(elementOrName: Element | string, join: Join): Member {
  const key = keyPointedAt(elementOrName);
  return typeof key === "string"
    ? joinMember(undefined, key, join)
    : joinMember(key, undefined, join);
}

/** The World a World element, any element inside one, or a name points at. */
export function findWorld(
  elementOrName: Element | string,
): RunningWorld | undefined {
  const key = keyPointedAt(elementOrName);
  return key ? worlds.get(key) : undefined;
}

function keyPointedAt(elementOrName: Element | string): WorldKey | undefined {
  return typeof elementOrName === "string"
    ? elementOrName
    : worldElementOf(elementOrName);
}

/** The nearest World element, counting `element` itself. */
function worldElementOf(element: Element): Element | undefined {
  return element.closest(`[${WORLD_ATTRIBUTE}]`) ?? undefined;
}

// A World element, when there is one, wins over the name.
function joinMember(
  worldElement: Element | undefined,
  name: string | undefined,
  join: Join,
): Member {
  let key: WorldKey | undefined = worldElement ?? name;
  let leaveKey = key ? joinKey(key, join) : undefined;
  let left = false;

  const member: Member = {
    world: () => (key ? worlds.get(key) : undefined),
    wake: (waking) => member.world()?.wake(waking),
    rename(next) {
      const nextKey = worldElement ?? next;
      if (left || nextKey === key) return;
      leaveKey?.();
      key = nextKey;
      leaveKey = key ? joinKey(key, join) : undefined;
    },
    leave() {
      left = true;
      leaveKey?.();
      leaveKey = undefined;
      key = undefined;
    },
  };
  return member;
}

/**
 * Calls `join` with the World under `key` whenever it runs, now if it already
 * does. Returns a function that leaves it for good.
 */
function joinKey(key: WorldKey, join: Join): () => void {
  const member: Membership = { join };
  let group = members.get(key);
  if (!group) members.set(key, (group = new Set()));
  group.add(member);
  const world = worlds.get(key);
  if (world) member.leave = join(world);

  return () => {
    if (!group.delete(member)) return;
    if (group.size === 0) members.delete(key);
    member.leave?.();
    member.leave = undefined;
  };
}
