// The Claims on elements: what an attachment or an Attractor holds on its
// element while it lasts. Internal: it is not exported from the package.

/** A particle's Claim moves its element; an Attractor's Claim only pulls. */
export type ClaimKind = "particle" | "attractor";

export type Claim = {
  /** Gives the Claim up. Safe to call more than once. */
  release(): void;
};

/** Present on an element while it holds at least one particle Claim. */
export const PARTICLE_ATTRIBUTE = "data-decaf-particle";
/** Present on an element while it holds at least one Attractor Claim. */
export const ATTRACTOR_ATTRIBUTE = "data-decaf-attractor";

const attributes: Record<ClaimKind, string> = {
  particle: PARTICLE_ATTRIBUTE,
  attractor: ATTRACTOR_ATTRIBUTE,
};

// How many Claims of each kind every element holds. Weakly held, so a
// Claim never keeps an element alive.
const counts = new WeakMap<Element, Record<ClaimKind, number>>();

/**
 * Makes a Claim of `kind` on `element`. Claims are counted: the element's
 * attribute for that kind is present while at least one is held.
 */
export function claim(element: Element, kind: ClaimKind): Claim {
  let held = counts.get(element);
  if (!held) {
    held = { particle: 0, attractor: 0 };
    counts.set(element, held);
  }
  const count = held;
  count[kind] += 1;
  // Written on every Claim, not only the first, so that a change watcher
  // looking at the attribute hears about each one.
  element.setAttribute(attributes[kind], "");

  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      count[kind] -= 1;
      if (count[kind] === 0) element.removeAttribute(attributes[kind]);
    },
  };
}
