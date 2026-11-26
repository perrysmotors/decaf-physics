import type { World } from "decaf-physics";
import { findWorld, keyForElementOrName } from "./registry.js";

/**
 * The engine World running for a World element, or for any element inside
 * one, or for a World `name`, as for reading its particles. To add a Force,
 * use `addForce`, which wakes the World and keeps the Force across restarts.
 * Call it from an effect or event handler, never during render; it returns
 * undefined until the World starts, and a new engine World if it starts
 * again.
 */
export function getWorld(elementOrName: Element | string): World | undefined {
  const key = keyForElementOrName(elementOrName);
  return key ? findWorld(key)?.engine : undefined;
}
