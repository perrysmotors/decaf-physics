// Where attached elements find their running World (see ADR 0001: Worlds are
// found through the DOM, not React context).
//
// A running World is registered under a key: its World element. An
// attachment asks for a World by key and is handed to it while it runs.
// React runs a child's effects before its parent's, so a Particle usually
// asks before its World has started: it waits here until the World arrives,
// and is handed back here if the World stops and starts again, as it does
// under StrictMode.

import type { Attached, RunningWorld } from "./running-world.js";

/** What a World is registered under. */
export type WorldKey = Element | string;

/** The attribute that marks a World element. */
export const WORLD_ATTRIBUTE = "data-decaf-world";

/** The key of the World an element belongs to: its nearest World element. */
export function worldKeyFor(element: Element): WorldKey | undefined {
  return element.parentElement?.closest(`[${WORLD_ATTRIBUTE}]`) ?? undefined;
}

const worlds = new Map<WorldKey, RunningWorld>();
// Every attachment that asked for each key, whether or not its World runs.
const members = new Map<WorldKey, Set<Attached>>();

/** Registers a running World, handing it everything waiting for its key. */
export function openWorld(key: WorldKey, world: RunningWorld): void {
  worlds.set(key, world);
  for (const attached of members.get(key) ?? []) world.add(attached);
}

/** Unregisters a World, taking back its attachments to wait for its return. */
export function closeWorld(key: WorldKey, world: RunningWorld): void {
  if (worlds.get(key) !== world) return;
  for (const attached of members.get(key) ?? []) world.remove(attached);
  worlds.delete(key);
}

/** Hands an attachment to the World under `key`, now or once it opens. */
export function enterWorld(key: WorldKey, attached: Attached): void {
  let group = members.get(key);
  if (!group) members.set(key, (group = new Set()));
  group.add(attached);
  worlds.get(key)?.add(attached);
}

/** Takes an attachment out of its World, or stops it waiting. */
export function exitWorld(key: WorldKey, attached: Attached): void {
  const group = members.get(key);
  if (!group?.delete(attached)) return;
  if (group.size === 0) members.delete(key);
  worlds.get(key)?.remove(attached);
}

/** The World running under `key`, if any. */
export function findWorld(key: WorldKey): RunningWorld | undefined {
  return worlds.get(key);
}
