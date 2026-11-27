// @vitest-environment jsdom
// The registry on its own: Members, the "pointed at" join, the World lookup
// and Listings, against stand-in running Worlds.
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
  type MockInstance,
} from "vitest";
import {
  findWorld,
  listWorld,
  memberOf,
  pointedAt,
  WORLD_ATTRIBUTE,
  type Listing,
  type Member,
} from "../../src/react/registry.js";
import type { RunningWorld } from "../../src/react/running-world.js";

// What joined and left which World, in order.
let events: string[] = [];
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  events = [];
  document.body.replaceChildren();
});

const labels = new WeakMap<RunningWorld, string>();

/** A stand-in running World, known in `events` by `label`. */
function world(label: string): RunningWorld {
  // The registry itself only wakes a World; the joins here touch nothing.
  const stub = {
    wake: () => events.push(`wake ${label}`),
  } as Partial<RunningWorld> as RunningWorld;
  labels.set(stub, label);
  return stub;
}

/** A join that records joining and leaving, as `who`. */
function joinAs(who: string) {
  return (running: RunningWorld) => {
    const label = labels.get(running);
    events.push(`${who} joins ${label}`);
    return () => events.push(`${who} leaves ${label}`);
  };
}

/** A World element in the page, with a child element inside it. */
function worldElement() {
  const element = document.createElement("div");
  element.setAttribute(WORLD_ATTRIBUTE, "");
  const child = document.createElement("div");
  element.append(child);
  document.body.append(element);
  return { element, child };
}

function list(element: Element, running: RunningWorld): Listing {
  const listing = listWorld(element, running);
  cleanups.push(listing.close);
  return listing;
}

function track(member: Member): Member {
  cleanups.push(member.leave);
  return member;
}

test("a Member joins a World listed before it", () => {
  const { element, child } = worldElement();
  const w1 = world("w1");
  list(element, w1);
  const member = track(memberOf(child, undefined, joinAs("a")));

  expect(events).toEqual(["a joins w1"]);
  expect(member.world()).toBe(w1);
});

test("a Member joined first is handed its World when it is listed", () => {
  const { element, child } = worldElement();
  const member = track(memberOf(child, undefined, joinAs("a")));
  expect(member.world()).toBeUndefined();

  const w1 = world("w1");
  list(element, w1);

  expect(events).toEqual(["a joins w1"]);
  expect(member.world()).toBe(w1);
});

test("closing a World sends its Members back to wait, and they join the next one listed", () => {
  const { element, child } = worldElement();
  const listing = list(element, world("w1"));
  const member = track(memberOf(child, undefined, joinAs("a")));

  listing.close();
  expect(member.world()).toBeUndefined();
  expect(findWorld(element)).toBeUndefined();

  const w2 = world("w2");
  list(element, w2);
  expect(events).toEqual(["a joins w1", "a leaves w1", "a joins w2"]);
  expect(member.world()).toBe(w2);
});

test("closing twice does nothing the second time", () => {
  const { element, child } = worldElement();
  const listing = list(element, world("w1"));
  listing.rename("hero");
  track(memberOf(child, undefined, joinAs("a")));
  track(pointedAt("hero", joinAs("b")));

  listing.close();
  listing.close();

  expect(events).toEqual([
    "a joins w1",
    "b joins w1",
    "a leaves w1",
    "b leaves w1",
  ]);
});

test("listing a second World on an element that already has one throws, leaving the first and its Members as they were", () => {
  const { element, child } = worldElement();
  const w1 = world("w1");
  list(element, w1);
  const member = track(memberOf(child, undefined, joinAs("a")));

  expect(() => listWorld(element, world("w2"))).toThrow(
    "decaf-physics: this element already has a running World",
  );

  expect(events).toEqual(["a joins w1"]);
  expect(member.world()).toBe(w1);
  expect(findWorld(element)).toBe(w1);
});

test("an element can be listed again once its World has closed", () => {
  const { element } = worldElement();
  list(element, world("w1")).close();
  const w2 = world("w2");

  expect(() => list(element, w2)).not.toThrow();
  expect(findWorld(element)).toBe(w2);
});

test("a closed World is not listed under a name it is then given", () => {
  const { element } = worldElement();
  const listing = list(element, world("w1"));
  listing.close();

  listing.rename("hero");

  expect(findWorld("hero")).toBeUndefined();
});

describe("one World per name", () => {
  let warn: MockInstance<typeof console.warn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => warn.mockRestore());

  /** A World listed under its own element and then under `name`. */
  function named(label: string, name: string) {
    const running = world(label);
    const { element } = worldElement();
    const listing = list(element, running);
    listing.rename(name);
    return { running, element, listing };
  }

  test("of two Worlds opened under one name, the first is the one Members join and the name finds", () => {
    const first = named("w1", "hero");
    named("w2", "hero");
    const member = track(pointedAt("hero", joinAs("a")));

    expect(events).toEqual(["a joins w1"]);
    expect(member.world()).toBe(first.running);
    expect(findWorld("hero")).toBe(first.running);
  });

  test("closing the active World hands the name to the one waiting, and Members joined by name join it", () => {
    const first = named("w1", "hero");
    const second = named("w2", "hero");
    const member = track(pointedAt("hero", joinAs("a")));

    first.listing.close();

    expect(events).toEqual(["a joins w1", "a leaves w1", "a joins w2"]);
    expect(member.world()).toBe(second.running);
    expect(findWorld("hero")).toBe(second.running);
  });

  test("closing a waiting World changes nothing for the active one", () => {
    const first = named("w1", "hero");
    const second = named("w2", "hero");
    const member = track(pointedAt("hero", joinAs("a")));

    second.listing.close();

    expect(events).toEqual(["a joins w1"]);
    expect(member.world()).toBe(first.running);
    expect(findWorld("hero")).toBe(first.running);
    expect(findWorld(second.element)).toBeUndefined();

    // Nor does it come back when the active one closes.
    first.listing.close();
    expect(findWorld("hero")).toBeUndefined();
  });

  test("a waiting World is still found through its own element", () => {
    named("w1", "hero");
    const second = named("w2", "hero");
    const inside = document.createElement("div");
    second.element.append(inside);

    const member = track(memberOf(inside, "hero", joinAs("a")));

    expect(events).toEqual(["a joins w2"]);
    expect(findWorld(second.element)).toBe(second.running);
    expect(member.world()).toBe(second.running);
  });

  test("a World renamed onto a taken name waits for it, and renamed off again hands nothing over", () => {
    const first = named("w1", "hero");
    const other = named("w2", "calm");
    track(pointedAt("hero", joinAs("a")));
    track(pointedAt("calm", joinAs("b")));

    other.listing.rename("hero");
    expect(findWorld("hero")).toBe(first.running);
    expect(findWorld("calm")).toBeUndefined();

    other.listing.rename("calm");
    expect(findWorld("hero")).toBe(first.running);
    expect(findWorld("calm")).toBe(other.running);
    expect(events).toEqual([
      "a joins w1",
      "b joins w2",
      "b leaves w2",
      "b joins w2",
    ]);
  });

  test("the active World renamed off its name hands the name to the one waiting there", () => {
    const first = named("w1", "hero");
    const second = named("w2", "hero");
    track(pointedAt("hero", joinAs("a")));
    track(pointedAt("calm", joinAs("b")));

    first.listing.rename("calm");

    expect(findWorld("hero")).toBe(second.running);
    expect(findWorld("calm")).toBe(first.running);
    expect(events).toEqual([
      "a joins w1",
      "a leaves w1",
      "a joins w2",
      "b joins w1",
    ]);
  });

  test("each clash warns once, naming the name", () => {
    const first = named("w1", "hero");
    expect(warn).not.toHaveBeenCalled();

    named("w2", "hero");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'decaf-physics: a World called "hero" is already running; this one waits until it stops',
    );

    // Taking over, or renaming without a clash, is not another one.
    first.listing.close();
    named("w3", "calm");
    expect(warn).toHaveBeenCalledTimes(1);

    named("w4", "hero");
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

test("a Member leaving twice leaves once", () => {
  const { element, child } = worldElement();
  list(element, world("w1"));
  const member = track(memberOf(child, undefined, joinAs("a")));

  member.leave();
  member.leave();

  expect(events).toEqual(["a joins w1", "a leaves w1"]);
  expect(member.world()).toBeUndefined();
});

test("a Member renaming while no World runs under either name joins the World later listed under the new one", () => {
  const outside = document.createElement("div");
  document.body.append(outside);
  const member = track(memberOf(outside, "old", joinAs("a")));

  member.rename("new");
  expect(events).toEqual([]);
  expect(member.world()).toBeUndefined();

  list(worldElement().element, world("w1")).rename("old");
  expect(events).toEqual([]);

  const w2 = world("w2");
  list(worldElement().element, w2).rename("new");
  expect(events).toEqual(["a joins w2"]);
  expect(member.world()).toBe(w2);
});

test("a listed World renaming: Members joined by its old name leave it, and those joined by its new name join it", () => {
  const { element } = worldElement();
  const w1 = world("w1");
  const listing = list(element, w1);
  listing.rename("old");
  track(pointedAt("old", joinAs("a")));
  track(pointedAt("new", joinAs("b")));

  listing.rename("new");

  expect(events).toEqual(["a joins w1", "a leaves w1", "b joins w1"]);
  expect(findWorld("old")).toBeUndefined();
  expect(findWorld("new")).toBe(w1);
});

test("a World element wins over a name", () => {
  const inside = worldElement();
  const w1 = world("w1");
  list(inside.element, w1);
  list(worldElement().element, world("w2")).rename("hero");

  const member = track(memberOf(inside.child, "hero", joinAs("a")));
  member.rename("other");

  expect(events).toEqual(["a joins w1"]);
  expect(member.world()).toBe(w1);
  expect(findWorld(inside.child)).toBe(w1);
});

test("pointing at a World element counts the element itself", () => {
  const { element } = worldElement();
  const w1 = world("w1");
  list(element, w1);

  const member = track(pointedAt(element, joinAs("a")));

  expect(events).toEqual(["a joins w1"]);
  expect(member.world()).toBe(w1);
});

test("a Member wakes the World it is in, and nothing while none runs", () => {
  const { element, child } = worldElement();
  const member = track(memberOf(child, undefined, joinAs("a")));
  member.wake();
  expect(events).toEqual([]);

  list(element, world("w1"));
  member.wake();
  expect(events).toEqual(["a joins w1", "wake w1"]);
});
