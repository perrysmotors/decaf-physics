// The claims on elements: what an attachment, an Attractor or Adoption holds
// on its element while it lasts. Claims alone decides when an adopting claim
// is live and when it is let go (see ADR 0005). Internal: nothing here is
// exported from the package.

import { removeFrom } from "./remove-from.js";

/** Writes an element's `translate`, starting from the offset already on it. */
export type Mover = {
  /** The offset in px the element is drawn at now, from its layout position. */
  readonly offset: { readonly x: number; readonly y: number };
  /** Draws the element `x`, `y` px from its layout position. */
  move(x: number, y: number): void;
};

/**
 * A particle's strong claim: while it lasts, the only thing that writes its
 * element's `translate`.
 */
export type ParticleClaim = Mover & {
  /**
   * Gives the claim up, putting the element back in its layout position or,
   * with `keepPlace`, leaving it where it is. Safe to call more than once.
   */
  release(options?: { keepPlace?: boolean }): KeptPlace;
};

/** An adopting claim: live while its element is free, let go otherwise. */
export type AdoptingClaim = {
  /** Whether the element is free now, and moved by what the claim was given. */
  readonly live: boolean;
  /**
   * Gives the claim up, stopping what it does if it is live. An element it
   * was ever live on is put back in its layout position, unless a particle
   * claim is on or inside it now. Safe to call more than once.
   */
  release(): void;
};

// The attributes are only an index, so a claim inside an element can be found
// with a selector. An element has the particle attribute while it holds a
// particle claim or a live adopting claim, and the Attractor attribute while
// it holds an Attractor's claim.
const PARTICLE_ATTRIBUTE = "data-decaf-particle";
const ATTRACTOR_ATTRIBUTE = "data-decaf-attractor";
const ANY_CLAIM = `[${PARTICLE_ATTRIBUTE}], [${ATTRACTOR_ATTRIBUTE}]`;
const PARTICLE_CLAIM = `[${PARTICLE_ATTRIBUTE}]`;

type Adopting = {
  readonly whileFree: (mover: Mover) => () => void;
  live: boolean;
  everLive: boolean;
  released: boolean;
  // While live: stops the Mover it was given, and what it was given to do.
  stopWriting?: () => void;
  stop?: () => void;
};

/** Every claim one element holds. */
type ClaimsOn = {
  particle: number;
  attractor: number;
  /** In the order they were made: only the first can be live. */
  adopting: Adopting[];
};

// Weakly keyed, so a claim never keeps an element alive.
const claimsOnElements = new WeakMap<Element, ClaimsOn>();

function claimsOn(element: Element): ClaimsOn {
  let claims = claimsOnElements.get(element);
  if (!claims) {
    claims = { particle: 0, attractor: 0, adopting: [] };
    claimsOnElements.set(element, claims);
  }
  return claims;
}

/**
 * Makes a particle's strong claim on `element`, which moves it by writing its
 * CSS `translate`. The claim starts from the offset already on the element,
 * an inline `translate` in px, so an element let go where it was stays there.
 * An adopting claim it lets go is let go within this call.
 */
export function claimToMove(element: HTMLElement): ParticleClaim {
  const give = strongClaim(element, "particle");
  // Whatever this let go has stopped writing, so this starts where it left.
  const writing = startWriting(element);
  let released = false;
  const kept = keptPlace(element);
  return {
    offset: writing.mover.offset,
    move: writing.mover.move,
    release({ keepPlace = false } = {}) {
      if (released) return kept;
      released = true;
      if (!keepPlace) writing.mover.move(0, 0);
      writing.stop();
      give();
      return kept;
    },
  };
}

/**
 * Makes an Attractor's strong claim on `element`, which only says it pulls.
 * An adopting claim it lets go is let go within this call.
 */
export function claimToPull(element: Element): { release(): void } {
  return { release: strongClaim(element, "attractor") };
}

/**
 * Makes an adopting claim on `element`. Each time it goes live, `whileFree`
 * is called with a new Mover, starting from the offset on the element then,
 * and what it returns is called each time the claim is let go: the Mover has
 * stopped writing by then, so the element stays where it was. A claim that
 * starts out live calls `whileFree` within this call, the one thing a claim
 * does while it is being made.
 *
 * It is let go while a strong claim is on the element, a strong claim or a
 * live adopting claim is inside it, or an earlier adopting claim on it is
 * live, and is live otherwise. A let-go claim counts for nothing. A claim
 * moved into or out of the element through the DOM is noticed on the next
 * microtask.
 */
export function claimToAdopt(
  element: HTMLElement,
  whileFree: (mover: Mover) => () => void,
): AdoptingClaim {
  const claims = claimsOn(element);
  const adopting: Adopting = {
    whileFree,
    live: false,
    everLive: false,
    released: false,
  };
  claims.adopting.push(adopting);
  watch(element);
  changed(element);

  return {
    get live() {
      return adopting.live;
    },
    release() {
      if (adopting.released) return;
      adopting.released = true;
      if (adopting.live) letGo(element, claims, adopting);
      removeFrom(claims.adopting, adopting);
      // A particle inside measured its Home with the element's offset on,
      // and one on the element owns its `translate` now.
      if (adopting.everLive && !holdsParticleClaim(element)) {
        element.style.translate = "";
      }
      changed(element);
      unwatch(element);
    },
  };
}

// Makes a strong claim of `kind`, returning what gives it up.
function strongClaim(
  element: Element,
  kind: "particle" | "attractor",
): () => void {
  const claims = claimsOn(element);
  claims[kind] += 1;
  index(element, claims);
  changed(element);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    claims[kind] -= 1;
    index(element, claims);
    changed(element);
  };
}

// Sets an element's attributes from the claims it holds.
function index(element: Element, claims: ClaimsOn) {
  const moved = claims.particle > 0 || claims.adopting.some((a) => a.live);
  element.toggleAttribute(PARTICLE_ATTRIBUTE, moved);
  element.toggleAttribute(ATTRACTOR_ATTRIBUTE, claims.attractor > 0);
}

// Elements whose claims changed, to look at in turn, with all their ancestors.
const changes: Element[] = [];
let looking = false;

/**
 * Looks again at the adopting claims on `element` and on each element above
 * it, nearest first, since a claim going live or being let go changes only
 * what is above it. A change made while looking, from inside `whileFree` or
 * what it returned, waits its turn.
 */
function changed(element: Element) {
  legacyListeners.forEach((listener) => listener(element));
  changes.push(element);
  if (looking) return;
  looking = true;
  try {
    for (let next = changes.shift(); next; next = changes.shift()) {
      for (let at: Element | null = next; at; at = at.parentElement) {
        decide(at);
      }
    }
  } finally {
    looking = false;
  }
}

// Makes the first adopting claim on `element` live if it is free, and lets it
// go if not. Decided from the page as it is now.
function decide(element: Element) {
  const claims = claimsOnElements.get(element);
  const [first] = claims?.adopting ?? [];
  if (!claims || !first || !(element instanceof HTMLElement)) return;
  const free =
    claims.particle === 0 &&
    claims.attractor === 0 &&
    element.querySelector(ANY_CLAIM) === null;
  if (first.live && !free) letGo(element, claims, first);
  else if (!first.live && free) goLive(element, claims, first);
}

function goLive(element: HTMLElement, claims: ClaimsOn, adopting: Adopting) {
  adopting.live = true;
  adopting.everLive = true;
  index(element, claims);
  const writing = startWriting(element);
  adopting.stopWriting = writing.stop;
  const stop = adopting.whileFree(writing.mover);
  // Released while it was starting.
  if (adopting.live) adopting.stop = stop;
  else stop();
}

function letGo(element: Element, claims: ClaimsOn, adopting: Adopting) {
  adopting.live = false;
  // First, so the element keeps the place it was let go in.
  adopting.stopWriting?.();
  adopting.stopWriting = undefined;
  index(element, claims);
  const stop = adopting.stop;
  adopting.stop = undefined;
  stop?.();
}

// Whether `element`, or something inside it, holds a particle claim or a
// live adopting claim now.
function holdsParticleClaim(element: Element): boolean {
  return (
    element.matches(PARTICLE_CLAIM) ||
    element.querySelector(PARTICLE_CLAIM) !== null
  );
}

// One observer watches every element holding an adopting claim, and all
// inside it, for elements moved in or out.
let observer: MutationObserver | undefined;
const watched = new Set<Element>();
const WATCHING: MutationObserverInit = { childList: true, subtree: true };

function watch(element: Element) {
  watched.add(element);
  observer ??= new MutationObserver(noticed);
  observer.observe(element, WATCHING);
}

// Stops watching `element` once it holds no adopting claim. An observer
// cannot stop watching one element, so it starts again on the rest.
function unwatch(element: Element) {
  if (!observer || claimsOn(element).adopting.length > 0) return;
  watched.delete(element);
  // Taken first, since disconnecting drops them.
  const records = observer.takeRecords();
  observer.disconnect();
  if (watched.size === 0) observer = undefined;
  for (const other of watched) observer?.observe(other, WATCHING);
  noticed(records);
}

function noticed(records: MutationRecord[]) {
  const targets = new Set(records.map((record) => record.target));
  for (const target of targets) {
    if (target instanceof Element) changed(target);
  }
}

/** A Mover for `element`, and what stops it writing. */
function startWriting(element: HTMLElement): {
  mover: Mover;
  stop(): void;
} {
  const offset = offsetIn(element);
  let writing = true;
  return {
    mover: {
      offset,
      move(x, y) {
        if (!writing || (x === offset.x && y === offset.y)) return;
        offset.x = x;
        offset.y = y;
        element.style.translate = x === 0 && y === 0 ? "" : `${x}px ${y}px`;
      },
    },
    stop() {
      writing = false;
    },
  };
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

// Legacy, until Adoption holds adopting claims: deleted then.

export type ClaimKind = "particle" | "attractor";
export type KeptPlace = { putBack(): void };
const legacyListeners = new Set<(element: Element) => void>();

function keptPlace(element: HTMLElement): KeptPlace {
  return {
    putBack() {
      if (!holdsParticleClaim(element)) element.style.translate = "";
    },
  };
}

export function claim(element: Element, kind: ClaimKind): { release(): void } {
  return { release: strongClaim(element, kind) };
}

export function onClaimChange(
  listener: (element: Element) => void,
): () => void {
  legacyListeners.add(listener);
  return () => legacyListeners.delete(listener);
}

export function isClaimed(element: Element): boolean {
  return strongClaimsOn(element) > 0;
}

export function isClaimedMoreThanOnce(element: Element): boolean {
  return strongClaimsOn(element) > 1;
}

function strongClaimsOn(element: Element): number {
  const claims = claimsOnElements.get(element);
  return claims ? claims.particle + claims.attractor : 0;
}

export function holdsClaimInside(element: Element): boolean {
  return element.querySelector(ANY_CLAIM) !== null;
}
