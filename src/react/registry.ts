// Where attached elements and Attractors find their running World (see ADR
// 0001: Worlds are found through the DOM, not React context).
//
// A running World is registered under a key: its World element, and its name
// if it has one. Anything taking part in a World joins by key and is handed
// the World while it runs. React runs a child's effects before its parent's,
// so a Particle usually joins before its World has started: it waits here
// until the World arrives, and is handed the World again if it stops and
// starts again, as it does under StrictMode.

import type { RunningWorld } from "./running-world.js";

/** What a World is registered under. */
export type WorldKey = Element | string;

/** The attribute that marks a World element. */
export const WORLD_ATTRIBUTE = "data-decaf-world";

/**
 * The key of the World an element belongs to: its nearest World element
 * above it, not counting the element itself.
 */
export function worldKeyFor(element: Element): WorldKey | undefined {
  return element.parentElement?.closest(`[${WORLD_ATTRIBUTE}]`) ?? undefined;
}

/**
 * The key for a World element or any element inside one (the element
 * itself counts if it is one), or for a World name.
 */
export function keyForElementOrName(
  elementOrName: Element | string,
): WorldKey | undefined {
  if (typeof elementOrName === "string") return elementOrName;
  return elementOrName.closest(`[${WORLD_ATTRIBUTE}]`) ?? undefined;
}

/**
 * Takes part in a World that has started, returning what to do when it
 * stops or is left.
 */
type Join = (world: RunningWorld) => () => void;

type Membership = { join: Join; leave?: () => void };

const worlds = new Map<WorldKey, RunningWorld>();
// Everything that joined each key, whether or not its World runs.
const members = new Map<WorldKey, Set<Membership>>();

/** Registers a running World, handing it to everything waiting for its key. */
export function openWorld(key: WorldKey, world: RunningWorld): void {
  worlds.set(key, world);
  for (const member of members.get(key) ?? []) {
    member.leave = member.join(world);
  }
}

/** Unregisters a World; what joined it waits for its return. */
export function closeWorld(key: WorldKey, world: RunningWorld): void {
  if (worlds.get(key) !== world) return;
  for (const member of members.get(key) ?? []) {
    member.leave?.();
    member.leave = undefined;
  }
  worlds.delete(key);
}

/**
 * Calls `join` with the World under `key` whenever it runs, now if it already
 * does. Returns a function that leaves it for good.
 */
export function joinWorld(key: WorldKey, join: Join): () => void {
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

/** The World running under `key`, if any. */
export function findWorld(key: WorldKey): RunningWorld | undefined {
  return worlds.get(key);
}
