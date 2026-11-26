import type { Force } from "decaf-physics";
import { joinWorld, keyForElementOrName } from "./registry.js";

/**
 * Adds `force` to the World running for a World element, or for any element
 * inside one, or for a World `name`, and wakes it. The Force is kept in
 * whichever World runs there: added when it starts, before or after this
 * call, and again if it starts afresh. Returns a remover, safe to call more
 * than once or after the World has gone, that can be returned from an
 * effect as it is. An element in no World element adds nothing, as `getWorld`
 * finds nothing for it.
 */
export function addForce(
  elementOrName: Element | string,
  force: Force,
): () => void {
  const key = keyForElementOrName(elementOrName);
  return key ? joinWorld(key, (world) => world.addForce(force)) : () => {};
}
