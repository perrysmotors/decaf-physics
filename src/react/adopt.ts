// Adoption: a container's element children become particles without a
// wrapper each. It only decides which children to attach and when; the
// attaching itself is `attachParticle`'s.

import type { Particle } from "decaf-physics";
import {
  attachParticleKeepingPlace,
  type AttachOptions,
  type KeepingAttachment,
} from "./attach.js";
import {
  holdsClaimInside,
  isClaimed,
  isClaimedMoreThanOnce,
  onClaimChange,
  type KeptPlace,
} from "./claims.js";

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
  const adopted = new Map<HTMLElement, KeepingAttachment>();
  // The place each child let go was left in, to put it back in later.
  const keptPlaces = new Map<HTMLElement, KeptPlace>();

  function adopt(child: HTMLElement) {
    // A let-go child adopted again starts from the offset it was left at.
    keptPlaces.delete(child);
    adopted.set(child, attachParticleKeepingPlace(child, options));
  }

  // A let-go child stays where it was. It is no longer adopted by the time
  // Adoption hears its own Claim on the child released, so that changes
  // nothing.
  function letGo(child: HTMLElement, attachment: KeepingAttachment) {
    adopted.delete(child);
    keptPlaces.set(child, attachment.detach({ keepPlace: true }));
  }

  // Decided from the page as it is now, never from who made a Claim. An
  // Attractor pulls; it is never a particle itself, nor is a child holding
  // one, as Framer's container round a component instance is.
  function decide(child: Element) {
    if (!(child instanceof HTMLElement)) return;
    const inside = holdsClaimInside(child);
    const attachment = adopted.get(child);
    if (attachment) {
      // Adoption's own Claim is one; any other lets the child go.
      if (isClaimedMoreThanOnce(child) || inside) letGo(child, attachment);
    } else if (!isClaimed(child) && !inside) {
      adopt(child);
    }
  }

  // A child removed from the container goes back to its layout position.
  function remove(child: Node) {
    if (!(child instanceof HTMLElement)) return;
    keptPlaces.get(child)?.putBack();
    keptPlaces.delete(child);
    const attachment = adopted.get(child);
    if (!attachment) return;
    adopted.delete(child);
    attachment.detach();
  }

  // The direct child of the container that is or holds `node`, if any.
  function directChild(node: Node): Element | null {
    let current: Node | null = node;
    while (current && current.parentNode !== container) {
      current = current.parentNode;
    }
    return current as Element | null;
  }

  for (const child of container.children) decide(child);

  // Told as each Claim is made or released, within the call that makes or
  // releases it. Adoption's own attach is told before the child is recorded
  // as adopted, when the child holds only that Claim, and changes nothing.
  const stopHearing = onClaimChange((element) => {
    const child = directChild(element);
    if (child) decide(child);
  });

  const observer = new MutationObserver((records) => {
    // Children a node was added to or removed from, which may have brought
    // a Claim inside them, or taken the last one out.
    const affected = new Set<Element>();
    for (const record of records) {
      record.removedNodes.forEach(remove);
      record.addedNodes.forEach((node) => {
        if (node.parentNode === container) decide(node as Element);
      });
      if (record.target !== container) {
        const child = directChild(record.target);
        if (child) affected.add(child);
      }
    }
    for (const child of affected) decide(child);
  });
  observer.observe(container, { childList: true, subtree: true });

  function stop() {
    stopHearing();
    observer.disconnect();
    for (const attachment of adopted.values()) attachment.detach();
    adopted.clear();
    for (const kept of keptPlaces.values()) kept.putBack();
    keptPlaces.clear();
  }

  const adoption = Object.assign(stop, {
    update(next: AttachOptions) {
      options = next;
      for (const attachment of adopted.values()) attachment.update(next);
    },
  });
  // A getter, which Object.assign would read once rather than copy.
  return Object.defineProperty(adoption, "particles", {
    get: () => [...adopted.values()].map(({ particle }) => particle),
  }) as Adoption;
}
