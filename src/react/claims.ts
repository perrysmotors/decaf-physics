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

// Told about every Claim made or released, as it happens.
const listeners = new Set<(element: Element) => void>();

function changed(element: Element) {
  // A copy, so a listener may stop listening while it is told.
  for (const listener of [...listeners]) listener(element);
}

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
  if (count[kind] === 1) element.setAttribute(attributes[kind], "");
  changed(element);

  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      count[kind] -= 1;
      if (count[kind] === 0) element.removeAttribute(attributes[kind]);
      changed(element);
    },
  };
}

/**
 * Calls `listener` with the element, synchronously, each time a Claim on it
 * is made or released. Returns a function that stops it.
 */
export function onClaimChange(
  listener: (element: Element) => void,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** How many Claims, of either kind, `element` holds now. */
export function claimsOn(element: Element): number {
  const held = counts.get(element);
  return held ? held.particle + held.attractor : 0;
}

/** Whether any element inside `element`, not counting itself, holds a Claim. */
export function holdsClaimInside(element: Element): boolean {
  return (
    element.querySelector(
      `[${PARTICLE_ATTRIBUTE}], [${ATTRACTOR_ATTRIBUTE}]`,
    ) !== null
  );
}
