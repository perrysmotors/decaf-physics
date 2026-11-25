import type { World } from "decaf-physics";
import { findWorld, WORLD_ATTRIBUTE } from "./registry.js";

/**
 * The engine World running for a World element, or for any element inside
 * one, or for a World `name`. Use it to add your own Forces and Constraints,
 * such as a Spring between two particles. Call it from an effect or event
 * handler, never during render; it returns undefined until the World starts.
 */
export function getWorld(elementOrName: Element | string): World | undefined {
  const key =
    typeof elementOrName === "string"
      ? elementOrName
      : elementOrName.closest(`[${WORLD_ATTRIBUTE}]`);
  return key ? findWorld(key)?.engine : undefined;
}
