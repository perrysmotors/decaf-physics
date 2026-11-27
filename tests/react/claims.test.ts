// @vitest-environment jsdom
// Claims on their own: strong claims, adopting claims, and when an adopting
// claim is live or let go. No World and no React: what an adopting claim does
// while its element is free is a stand-in that records what it is told.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  claimToAdopt,
  claimToMove,
  claimToPull,
  type Mover,
} from "../../src/react/claims.js";

// What every stand-in was told, in order.
let events: string[] = [];
// The Mover each stand-in was given most recently.
const movers = new Map<string, Mover>();
const cleanups: (() => void)[] = [];
// The MutationObservers watching something now.
const observing = new Set<MutationObserver>();

beforeEach(() => {
  class CountedMutationObserver extends MutationObserver {
    override observe(target: Node, options?: MutationObserverInit) {
      observing.add(this);
      super.observe(target, options);
    }
    override disconnect() {
      observing.delete(this);
      super.disconnect();
    }
  }
  vi.stubGlobal("MutationObserver", CountedMutationObserver);
});

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  events = [];
  movers.clear();
  observing.clear();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

/** What Adoption would do while `who`'s element is free, recorded. */
function whileFree(who: string) {
  return (mover: Mover) => {
    events.push(`${who} free`);
    movers.set(who, mover);
    return () => events.push(`${who} let go`);
  };
}

function adopt(element: HTMLElement, who: string) {
  const claim = claimToAdopt(element, whileFree(who));
  cleanups.push(claim.release);
  return claim;
}

function pull(element: Element) {
  const claim = claimToPull(element);
  cleanups.push(claim.release);
  return claim;
}

function move(element: HTMLElement) {
  const claim = claimToMove(element);
  cleanups.push(() => claim.release());
  return claim;
}

/** `count` elements in the page, each a child of the last. */
function nested(count: number): HTMLElement[] {
  const elements: HTMLElement[] = [];
  let parent: HTMLElement = document.body;
  for (let i = 0; i < count; i++) {
    const element = document.createElement("div");
    parent.append(element);
    elements.push(element);
    parent = element;
  }
  return elements;
}

/** Lets the next microtask run, when a change made through the DOM is noticed. */
const microtask = () => new Promise<void>((resolve) => queueMicrotask(resolve));

test("an adopting claim on a free element is live, and what it does while free starts within the call", () => {
  const [a] = nested(1);

  const claim = claimToAdopt(a!, whileFree("a"));
  cleanups.push(claim.release);

  expect(claim.live).toBe(true);
  expect(events).toEqual(["a free"]);
});

test("an adopting claim on an element holding a strong claim, or inside one, starts let go", () => {
  const [a, b, inner] = nested(3);
  pull(a!);
  move(inner!);

  expect(adopt(a!, "a").live).toBe(false);
  expect(adopt(b!, "b").live).toBe(false);
  expect(events).toEqual([]);
});

test.each([
  ["a particle's", (element: HTMLElement) => claimToMove(element)],
  ["an Attractor's", (element: HTMLElement) => claimToPull(element)],
])(
  "%s strong claim inside lets the element go within the claiming call, and frees it within the release",
  (_, claim) => {
    const [a, inner] = nested(2);
    const adopting = adopt(a!, "a");

    const strong = claim(inner!);
    expect(adopting.live).toBe(false);
    expect(events).toEqual(["a free", "a let go"]);

    strong.release();
    expect(adopting.live).toBe(true);
    expect(events).toEqual(["a free", "a let go", "a free"]);
  },
);

test("a strong claim on the element itself lets it go, and freeing it takes it back", () => {
  const [a] = nested(1);
  const adopting = adopt(a!, "a");

  const strong = claimToMove(a!);
  expect(adopting.live).toBe(false);

  strong.release({ keepPlace: true });
  expect(adopting.live).toBe(true);
  expect(events).toEqual(["a free", "a let go", "a free"]);
});

test("a let-go element's Mover stops writing before what it did while free is stopped", () => {
  const [a, inner] = nested(2);
  const adopting = claimToAdopt(a!, (mover) => {
    mover.move(12, 7);
    return () => {
      // Too late: the place it was let go in is kept.
      mover.move(0, 0);
      events.push(`stopped at ${a!.style.translate}`);
    };
  });
  cleanups.push(adopting.release);

  pull(inner!);

  expect(events).toEqual(["stopped at 12px 7px"]);
  expect(a!.style.translate).toBe("12px 7px");
});

test("an element holding two Attractors stays let go until both are released", () => {
  const [a, inner] = nested(2);
  const adopting = adopt(a!, "a");
  const first = pull(inner!);
  const second = pull(inner!);

  first.release();
  first.release();
  expect(adopting.live).toBe(false);

  second.release();
  expect(adopting.live).toBe(true);
});

test("a live adopting claim inside an outer one lets the outer go, and it stays let go while the inner one is let go", () => {
  const [a, b, inner] = nested(3);
  const outer = adopt(a!, "a");

  const nestedClaim = adopt(b!, "b");
  expect(nestedClaim.live).toBe(true);
  expect(outer.live).toBe(false);
  expect(events).toEqual(["a free", "b free", "a let go"]);

  // b is let go by the claim inside it, which keeps a let go too.
  const strong = pull(inner!);
  expect(nestedClaim.live).toBe(false);
  // b goes live again before a is looked at, so a is never taken back.
  strong.release();
  expect(nestedClaim.live).toBe(true);
  expect(outer.live).toBe(false);
  expect(events).toEqual([
    "a free",
    "b free",
    "a let go",
    "b let go",
    "b free",
  ]);

  nestedClaim.release();
  expect(outer.live).toBe(true);
});

test("an outer adopting claim made after a live one inside it starts let go, and is never live", () => {
  const [a, b] = nested(2);
  adopt(b!, "b");

  const outer = adopt(a!, "a");

  expect(outer.live).toBe(false);
  expect(events).toEqual(["b free"]);
});

test("a let-go adopting claim counts for nothing: it does not keep the element round it from being put back", () => {
  const [a, b, inner] = nested(3);
  const outer = adopt(a!, "a");
  movers.get("a")!.move(12, 7);
  // b is let go by the Attractor inside it, and a with it.
  pull(inner!);
  adopt(b!, "b");
  expect(outer.live).toBe(false);

  outer.release();

  expect(a!.style.translate).toBe("");
});

test("of two adopting claims on one element, the first keeps it; the second goes live once the first is released", () => {
  const [a] = nested(1);
  const first = claimToAdopt(a!, whileFree("first"));
  const second = adopt(a!, "second");
  expect(first.live).toBe(true);
  expect(second.live).toBe(false);

  first.release();

  expect(second.live).toBe(true);
  expect(events).toEqual(["first free", "first let go", "second free"]);
});

test("a strong claim moved into or out of an element through the DOM is noticed on the next microtask", async () => {
  const [a] = nested(1);
  const outside = document.createElement("span");
  document.body.append(outside);
  pull(outside);
  const adopting = adopt(a!, "a");

  a!.append(outside);
  expect(adopting.live).toBe(true);
  await microtask();
  expect(adopting.live).toBe(false);

  document.body.append(outside);
  await microtask();
  expect(adopting.live).toBe(true);
});

test("an element holding a claim that leaves one adopted element for another in one batch lets only the second go", async () => {
  const [a] = nested(1);
  const b = document.createElement("div");
  document.body.append(b);
  const moved = document.createElement("span");
  a!.append(moved);
  pull(moved);
  const first = adopt(a!, "a");
  const second = adopt(b, "b");
  expect(first.live).toBe(false);

  b.append(moved);
  await microtask();

  expect(first.live).toBe(true);
  expect(second.live).toBe(false);
});

test("an element let go and freed again is given a new Mover, starting where it was let go", () => {
  const [a, inner] = nested(2);
  adopt(a!, "a");
  movers.get("a")!.move(12, 7);

  const strong = pull(inner!);
  strong.release();

  const mover = movers.get("a")!;
  expect(mover.offset).toEqual({ x: 12, y: 7 });
  mover.move(20, 7);
  expect(a!.style.translate).toBe("20px 7px");
});

test.each([
  ["an inline translate in px", "30px 40px", { x: 30, y: 40 }],
  ["an inline translate in px, x only", "30px", { x: 30, y: 0 }],
  ["an inline translate not in px", "50% 10px", { x: 0, y: 0 }],
  ["no inline translate", "", { x: 0, y: 0 }],
])("the offset is read from %s", (_, translate, offset) => {
  const [a] = nested(1);
  const b = document.body.appendChild(document.createElement("div"));
  a!.style.translate = translate;
  b.style.translate = translate;

  adopt(a!, "a");

  expect(movers.get("a")!.offset).toEqual(offset);
  expect(move(b).offset).toEqual(offset);
});

test("a translate from a stylesheet is not read as an offset", () => {
  const style = document.createElement("style");
  style.textContent = "div { translate: 30px 40px; }";
  document.head.append(style);
  const [a] = nested(1);

  adopt(a!, "a");

  expect(movers.get("a")!.offset).toEqual({ x: 0, y: 0 });
  style.remove();
});

test("releasing an adopting claim that was ever live puts its element back", () => {
  const [a, inner] = nested(2);
  const adopting = adopt(a!, "a");
  movers.get("a")!.move(12, 7);
  // Let go, keeping its place, before it is released.
  const strong = pull(inner!);

  adopting.release();

  expect(a!.style.translate).toBe("");
  strong.release();
  expect(events).toEqual(["a free", "a let go"]);
});

test("releasing an adopting claim that was never live leaves its element's translate alone", () => {
  const [a, inner] = nested(2);
  a!.style.translate = "5px 5px";
  pull(inner!);
  const adopting = adopt(a!, "a");

  adopting.release();

  expect(a!.style.translate).toBe("5px 5px");
});

test.each([
  ["on", (a: HTMLElement) => a],
  ["inside", (_: HTMLElement, inner: HTMLElement) => inner],
])(
  "releasing an adopting claim leaves its element where it is while a particle claim is %s it",
  (_, target) => {
    const [a, inner] = nested(2);
    const adopting = adopt(a!, "a");
    movers.get("a")!.move(12, 7);
    move(target(a!, inner!));

    adopting.release();

    expect(a!.style.translate).toBe("12px 7px");
  },
);

test("releasing a live adopting claim stops what it does while free", () => {
  const [a] = nested(1);
  const adopting = adopt(a!, "a");

  adopting.release();

  expect(adopting.live).toBe(false);
  expect(events).toEqual(["a free", "a let go"]);
});

test("a second release does nothing", () => {
  const [a, b] = nested(2);
  const outer = adopt(a!, "a");
  const first = claimToAdopt(b!, whileFree("b first"));
  const second = adopt(b!, "b second");
  const particle = move(document.body.appendChild(document.createElement("i")));

  first.release();
  movers.get("b second")!.move(3, 4);
  first.release();
  particle.release();
  particle.release();

  expect(second.live).toBe(true);
  expect(outer.live).toBe(false);
  expect(b!.style.translate).toBe("3px 4px");
  expect(events).toEqual([
    "a free",
    "b first free",
    "a let go",
    "b first let go",
    "b second free",
  ]);
});

test("releasing a particle claim puts its element back, or with keepPlace leaves it", () => {
  const [a, b] = nested(2);
  const first = claimToMove(a!);
  const second = claimToMove(b!);
  first.move(3, 4);
  second.move(3, 4);

  first.release();
  second.release({ keepPlace: true });
  first.move(5, 5);

  expect(a!.style.translate).toBe("");
  expect(b!.style.translate).toBe("3px 4px");
});

test("no observers are left once every adopting claim is released", () => {
  const [a, b] = nested(2);
  const first = claimToAdopt(a!, whileFree("a"));
  const second = claimToAdopt(b!, whileFree("b"));
  expect(observing.size).toBe(1);

  first.release();
  expect(observing.size).toBe(1);
  second.release();

  expect(observing.size).toBe(0);
});

test("an element released from watching is no longer looked at, while the rest still are", async () => {
  const [a] = nested(1);
  const b = document.createElement("div");
  document.body.append(b);
  const first = claimToAdopt(a!, whileFree("a"));
  const second = adopt(b, "b");
  first.release();
  const strong = document.createElement("span");
  pull(strong);

  b.append(strong);
  await microtask();

  expect(second.live).toBe(false);
});

test("a particle claim made while Claims is deciding stops the adopting claim on its element writing at once", () => {
  const [a] = nested(1);
  const b = document.body.appendChild(document.createElement("div"));
  adopt(a!, "a");
  movers.get("a")!.move(12, 7);
  let offset: { x: number; y: number } | undefined;

  // b's whileFree runs while Claims is deciding, so a is let go only after.
  const adopting = claimToAdopt(b, () => {
    const strong = claimToMove(a!);
    cleanups.push(() => strong.release());
    offset = { ...strong.offset };
    movers.get("a")!.move(30, 30);
    return () => {};
  });
  cleanups.push(adopting.release);

  expect(offset).toEqual({ x: 12, y: 7 });
  expect(a!.style.translate).toBe("12px 7px");
  expect(events).toEqual(["a free", "a let go"]);
});
