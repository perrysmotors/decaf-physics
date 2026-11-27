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

/** A particle's Claim: the only thing that writes its element's `translate`. */
export type ParticleClaim = {
  /** The offset in px the element is drawn at now, from its layout position. */
  readonly offset: { readonly x: number; readonly y: number };
  /** Draws the element `x`, `y` px from its layout position, while held. */
  move(x: number, y: number): void;
  /**
   * Gives the Claim up, putting the element back in its layout position or,
   * with `keepPlace`, leaving it where it is. Either way it returns the place
   * the element was left in. Safe to call more than once.
   */
  release(options?: { keepPlace?: boolean }): KeptPlace;
};

/** Where a released particle Claim left its element. */
export type KeptPlace = {
  /**
   * Puts the element back in its layout position, unless it, or something
   * inside it, has a particle Claim now: its `translate` then belongs to
   * that particle, or a particle inside it measured its Home with it on.
   */
  putBack(): void;
};

/**
 * Makes a particle Claim on `element`, which moves it by writing its CSS
 * `translate`. The Claim starts from the offset already on the element, an
 * inline `translate` in px, so an element let go where it was stays there.
 */
export function claimToMove(element: HTMLElement): ParticleClaim {
  // Read before the Claim is made, which may let another go.
  const offset = offsetIn(element);
  const held = claim(element, "particle");
  let live = true;

  function move(x: number, y: number) {
    if (!live || (x === offset.x && y === offset.y)) return;
    offset.x = x;
    offset.y = y;
    element.style.translate = x === 0 && y === 0 ? "" : `${x}px ${y}px`;
  }

  const kept: KeptPlace = {
    putBack() {
      if (!movedInside(element)) element.style.translate = "";
    },
  };

  return {
    offset,
    move,
    release({ keepPlace = false } = {}) {
      if (!live) return kept;
      if (!keepPlace) move(0, 0);
      // Released before anyone is told, so the Claim writes nothing more.
      live = false;
      held.release();
      return kept;
    },
  };
}

// Whether `element`, or something inside it, holds a particle Claim now.
function movedInside(element: Element): boolean {
  const selector = `[${PARTICLE_ATTRIBUTE}]`;
  return element.matches(selector) || element.querySelector(selector) !== null;
}

/**
 * The offset in px an element's inline `translate` holds, or none. A
 * `translate` from a stylesheet is not read: it stays part of Home.
 */
function offsetIn(element: HTMLElement): { x: number; y: number } {
  const parts = element.style.translate.split(" ").filter(Boolean);
  if (parts.length === 0 || !parts.every((part) => part.endsWith("px"))) {
    return { x: 0, y: 0 };
  }
  const [x = 0, y = 0] = parts.map((part) => parseFloat(part));
  return { x, y };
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
