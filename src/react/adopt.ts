// Adoption: a container's element children become particles without a
// wrapper each. It holds an adopting claim on each child and says what to do
// while the child is free; Claims decides when it is (see ADR 0005), and the
// moving itself is `startMoving`'s.

import type { Particle } from "decaf-physics";
import { startMoving, type AttachOptions, type Moving } from "./attach.js";
import { claimToAdopt, type AdoptingClaim } from "./claims.js";

/** What `adoptChildren` returns: call it to stop adopting. */
export type Adoption = {
  /**
   * Detaches every adopted child and stops watching for more. Children it
   * let go are put back in their layout positions too, unless one is or holds
   * an element attached now.
   */
  (): void;
  /**
   * Changes the options of every adopted child in place, keeping each
   * particle where it is, and adopts children added later with them.
   */
  update(options: AttachOptions): void;
  /** The particles of the children adopted now, in the order they were adopted. */
  readonly particles: readonly Particle[];
};

/** A child's adopting claim, and its particle while it is free. */
type Adopted = { claim?: AdoptingClaim; moving?: Moving };

/**
 * Attaches each element child of `container` as a particle with `options`,
 * one level deep, and keeps doing so as children are added or removed. Each
 * adopted element is moved itself. A child that is, or contains, an element
 * already attached, or an Attractor, is skipped and keeps its own settings.
 * One that comes to hold either later is let go where it is, keeping its
 * `translate`, within the call that attached it. A child that no longer is
 * or holds either, whenever that happens, is adopted with the current
 * options, starting where it is and not moving.
 *
 * Call it from an effect, never during render. Returns a cleanup that
 * detaches every adopted child and stops watching, and that also carries
 * `update`, to change the options of every adopted child in place.
 */
export function adoptChildren(
  container: HTMLElement,
  options: AttachOptions = {},
): Adoption {
  // Each child adopted now, in the order it last went live.
  const adopted = new Map<HTMLElement, Adopted>();

  // A Map keeps the order keys were first set, so a child taken back is
  // taken out and put in again to be listed after the others.
  function listLast(child: HTMLElement, entry: Adopted) {
    adopted.delete(child);
    adopted.set(child, entry);
  }

  // Claims decides when the child is free; while it is, it is a particle.
  function adopt(child: Node) {
    if (!(child instanceof HTMLElement)) return;
    const entry: Adopted = {};
    adopted.set(child, entry);
    entry.claim = claimToAdopt(child, (mover) => {
      // Removed and freed before the observer has heard of it.
      if (child.parentNode !== container) return () => {};
      const moving = startMoving(child, options, mover);
      entry.moving = moving;
      listLast(child, entry);
      return () => {
        entry.moving = undefined;
        moving.leave();
      };
    });
  }

  // A child removed from the container goes back to its layout position.
  function remove(child: Node) {
    if (!(child instanceof HTMLElement)) return;
    const entry = adopted.get(child);
    adopted.delete(child);
    entry?.claim?.release();
  }

  for (const child of container.children) adopt(child);

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      record.removedNodes.forEach(remove);
      record.addedNodes.forEach((node) => {
        if (node.parentNode === container) adopt(node);
      });
    }
  });
  observer.observe(container, { childList: true });

  function stop() {
    observer.disconnect();
    const entries = [...adopted.values()];
    adopted.clear();
    for (const { claim } of entries) claim?.release();
  }

  const adoption = Object.assign(stop, {
    update(next: AttachOptions) {
      options = next;
      for (const { moving } of adopted.values()) moving?.update(next);
    },
  });
  // A getter, which Object.assign would read once rather than copy.
  return Object.defineProperty(adoption, "particles", {
    get: () =>
      [...adopted.values()].flatMap(({ moving }) =>
        moving ? [moving.particle] : [],
      ),
  }) as Adoption;
}
