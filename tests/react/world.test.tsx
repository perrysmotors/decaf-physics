// @vitest-environment jsdom
import { getWorld, Particle, World } from "decaf-physics/react";
import { StrictMode, type ReactNode } from "react";
import { beforeEach, describe, expect, test } from "vitest";
import { startWorld } from "../../src/react/running-world.js";
import {
  element,
  fakeBrowser,
  mount,
  rerender,
  translation,
  unmount,
} from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  // A 400 × 300 World at the top-left of the page, with one 20 × 20 element
  // near its middle.
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
});

test("a Particle in a World falls under gravity, moved by translate alone", () => {
  mount(
    <World data-world gravity={{ x: 0, y: 1000 }}>
      <Particle id="a">a</Particle>
    </World>,
  );

  for (let i = 0; i < 10; i++) browser.frame();

  const moved = translation(element("#a"));
  expect(moved.x).toBe(0);
  expect(moved.y).toBeGreaterThan(5);
  expect((element("#a") as HTMLElement).style.transform).toBe("");
});

test("a bouncing particle is never drawn outside the World's bounds", () => {
  mount(
    <World data-world gravity={{ x: 20000, y: 0 }}>
      <Particle id="a">a</Particle>
    </World>,
  );

  // Frames that do not line up with Steps, so drawing blends two positions.
  for (let i = 0; i < 120; i++) {
    browser.frame(10);
    const box = element("#a")!.getBoundingClientRect();
    expect(box.x + box.width).toBeLessThanOrEqual(400);
  }
});

const nothingRunning = {
  frames: 0,
  resizeObservers: 0,
  intersectionObservers: 0,
  listeners: 0,
};

test.each([
  ["", (ui: ReactNode) => ui],
  [" under StrictMode", (ui: ReactNode) => <StrictMode>{ui}</StrictMode>],
])("unmounting leaves no loops or listeners%s", (_, wrap) => {
  mount(
    wrap(
      <World data-world gravity={{ x: 0, y: 1000 }}>
        <Particle id="a">a</Particle>
      </World>,
    ),
  );
  browser.frame();
  expect(browser.leftRunning().frames).toBe(1);
  expect(browser.leftRunning().intersectionObservers).toBe(1);
  expect(browser.leftRunning().listeners).toBe(1);

  unmount();

  expect(browser.leftRunning()).toEqual(nothingRunning);
});

test("a World refused because its element already has one starts nothing", () => {
  mount(<World data-world gravity={{ x: 0, y: 1000 }} />);
  browser.frame();

  expect(() =>
    startWorld(element("[data-world]"), {
      drag: 1,
      gravity: { x: 0, y: 0 },
      edges: "bounce",
      collisions: true,
    }),
  ).toThrow("already has a running World");
  unmount();

  expect(browser.leftRunning()).toEqual(nothingRunning);
});

test("under StrictMode one loop runs and the particle still moves", () => {
  mount(
    <StrictMode>
      <World data-world gravity={{ x: 0, y: 1000 }}>
        <Particle id="a">a</Particle>
      </World>
    </StrictMode>,
  );
  for (let i = 0; i < 10; i++) browser.frame();

  expect(browser.leftRunning().frames).toBe(1);
  expect(browser.leftRunning().resizeObservers).toBe(1);
  expect(translation(element("#a")).y).toBeGreaterThan(5);
});

test("changing a Particle's option keeps the particle where it is", () => {
  const scene = (mass: number) => (
    <World data-world gravity={{ x: 0, y: 1000 }}>
      <Particle id="a" mass={mass}>
        a
      </Particle>
    </World>
  );
  mount(scene(1));
  for (let i = 0; i < 20; i++) browser.frame();
  const before = translation(element("#a")).y;
  expect(before).toBeGreaterThan(20);

  rerender(scene(2));
  browser.frame();

  // A recreated particle would start again from its Home, not moving.
  expect(translation(element("#a")).y).toBeGreaterThan(before);
});

test("a fixed Particle stays put, and is released by changing the option", () => {
  const scene = (fixed: boolean) => (
    <World data-world gravity={{ x: 0, y: 1000 }}>
      <Particle id="a" fixed={fixed}>
        a
      </Particle>
    </World>
  );
  mount(scene(true));
  for (let i = 0; i < 10; i++) browser.frame();
  expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });

  rerender(scene(false));
  for (let i = 0; i < 10; i++) browser.frame();
  expect(translation(element("#a")).y).toBeGreaterThan(5);
});

test("changing a World's gravity changes the running World in place", () => {
  const scene = (down: number) => (
    <World data-world gravity={{ x: 0, y: down }}>
      <Particle id="a">a</Particle>
    </World>
  );
  mount(scene(1000));
  for (let i = 0; i < 10; i++) browser.frame();
  const fell = translation(element("#a")).y;

  // Gravity reversed: the particle carries on from where it is, then rises.
  rerender(scene(-3000));
  browser.frame();
  expect(translation(element("#a")).y).toBeGreaterThan(fell - 5);
  for (let i = 0; i < 30; i++) browser.frame();
  expect(translation(element("#a")).y).toBeLessThan(fell);
});

test("with reduced motion preferred no loop runs and elements stay in layout", () => {
  browser.preferReducedMotion();
  mount(
    <World data-world gravity={{ x: 0, y: 1000 }}>
      <Particle id="a">a</Particle>
    </World>,
  );

  expect(browser.frameQueued()).toBe(false);
  expect((element("#a") as HTMLElement).style.translate).toBe("");
});

describe("a still World", () => {
  test("runs no simulation, yet has each particle at its Home with its radius", () => {
    mount(
      <World data-world still gravity={{ x: 0, y: 1000 }}>
        <Particle id="a">a</Particle>
        <Particle id="b" radius={30}>
          b
        </Particle>
      </World>,
    );
    browser.frame();

    expect(browser.frameQueued()).toBe(false);
    expect((element("#a") as HTMLElement).style.translate).toBe("");
    const particles = getWorld(element("[data-world]")!)!.particles;
    expect(particles.map(({ x, y, radius }) => ({ x, y, radius }))).toEqual([
      { x: 200, y: 150, radius: 10 },
      { x: 0, y: 0, radius: 30 },
    ]);
  });

  test("follows its elements' layout as they resize", () => {
    mount(
      <World data-world still>
        <Particle id="a">a</Particle>
      </World>,
    );

    browser.resize("#a", { x: 100, y: 100, width: 60, height: 40 });

    const [particle] = getWorld(element("[data-world]")!)!.particles;
    expect(particle).toMatchObject({ x: 130, y: 120, radius: 30 });
  });

  test("made still while running, puts its elements back in layout and stops", () => {
    const scene = (still: boolean) => (
      <World data-world still={still} gravity={{ x: 0, y: 1000 }}>
        <Particle id="a">a</Particle>
      </World>
    );
    mount(scene(false));
    for (let i = 0; i < 10; i++) browser.frame();
    expect(translation(element("#a")).y).toBeGreaterThan(5);

    rerender(scene(true));

    expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });
    expect(browser.frameQueued()).toBe(false);
  });
});

test("the loop pauses while the World is offscreen or the tab is hidden", () => {
  mount(
    <World data-world gravity={{ x: 0, y: 1000 }}>
      <Particle id="a">a</Particle>
    </World>,
  );
  browser.frame();

  browser.scroll("[data-world]", false);
  expect(browser.frameQueued()).toBe(false);
  browser.scroll("[data-world]", true);
  expect(browser.frameQueued()).toBe(true);

  browser.setTabHidden(true);
  expect(browser.frameQueued()).toBe(false);
  browser.setTabHidden(false);
  expect(browser.frameQueued()).toBe(true);
});

describe("start in view", () => {
  const scene = (
    <World data-world gravity={{ x: 0, y: 1000 }} startInView>
      <Particle id="a">a</Particle>
    </World>
  );

  test("the World waits, asking for no frames, until it is scrolled into view", () => {
    mount(scene);
    for (let i = 0; i < 10; i++) browser.frame();

    expect(browser.frameQueued()).toBe(false);
    expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });

    browser.scroll("[data-world]", true);
    for (let i = 0; i < 10; i++) browser.frame();

    expect(translation(element("#a")).y).toBeGreaterThan(5);
  });

  test("a sliver showing at the edge of the screen does not start it; half of it does", () => {
    mount(scene);

    browser.scroll("[data-world]", true, 0.1);
    expect(browser.frameQueued()).toBe(false);

    browser.scroll("[data-world]", true, 0.5);
    expect(browser.frameQueued()).toBe(true);
  });

  test("once started, it pauses offscreen and carries on in view as usual", () => {
    mount(scene);
    browser.scroll("[data-world]", true);
    browser.frame();

    browser.scroll("[data-world]", true, 0.1);
    expect(browser.frameQueued()).toBe(true);
    browser.scroll("[data-world]", false);
    expect(browser.frameQueued()).toBe(false);
    browser.scroll("[data-world]", true, 0.1);
    expect(browser.frameQueued()).toBe(true);
  });

  test("a World taller than the screen starts once it fills half the screen", () => {
    browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 3000 });
    mount(scene);

    // A fifth of 3000px is more than half of jsdom's 768px-high window.
    browser.scroll("[data-world]", true, 0.2);

    expect(browser.frameQueued()).toBe(true);
  });
});

test("after a pause the World carries on without jumping", () => {
  mount(
    <World data-world gravity={{ x: 0, y: 1000 }}>
      <Particle id="a">a</Particle>
    </World>,
  );
  for (let i = 0; i < 5; i++) browser.frame();
  const before = translation(element("#a")).y;

  browser.setTabHidden(true);
  browser.setTabHidden(false);
  browser.frame(60_000);

  expect(translation(element("#a")).y).toBeLessThan(before + 5);
});

test("when the World resizes, a particle keeps its offset from its new Home", () => {
  const scene = (fixed: boolean) => (
    <World data-world gravity={{ x: 0, y: 1000 }}>
      <Particle id="a" fixed={fixed}>
        a
      </Particle>
    </World>
  );
  mount(scene(false));
  for (let i = 0; i < 10; i++) browser.frame();
  // Held where it has fallen to, so only the resize can move it.
  rerender(scene(true));
  browser.frame();
  const offset = translation(element("#a"));
  expect(offset.y).toBeGreaterThan(5);

  // The World widens and layout moves the element 100 px to the right.
  browser.layout("#a", { x: 290, y: 140, width: 20, height: 20 });
  browser.resize("[data-world]", { x: 0, y: 0, width: 600, height: 300 });
  for (let i = 0; i < 5; i++) browser.frame();

  expect(translation(element("#a"))).toEqual(offset);
  expect(element("#a")!.getBoundingClientRect().x).toBe(290 + offset.x);
});

test("the World's edges keep particles inside it", () => {
  mount(
    <World data-world gravity={{ x: 0, y: 1000 }}>
      <Particle id="a">a</Particle>
    </World>,
  );
  for (let i = 0; i < 300; i++) browser.frame();

  // Resting on the floor: its centre is one radius above the World's bottom.
  const box = element("#a")!.getBoundingClientRect();
  expect(box.y + box.height).toBeCloseTo(300, 0);
});

test("edges and collisions can be turned off and on while the World runs", () => {
  // a and b overlap, a above b.
  browser.layout("#b", { x: 190, y: 150, width: 20, height: 20 });
  const scene = (on: boolean) => (
    <World
      data-world
      edges={on ? "bounce" : "none"}
      collisions={on}
      gravity={{ x: 0, y: 1000 }}
    >
      <Particle id="a">a</Particle>
      <Particle id="b">b</Particle>
    </World>
  );
  mount(scene(false));
  for (let i = 0; i < 60; i++) browser.frame();
  // Both fell together, through the floor.
  expect(translation(element("#a")).y).toBeCloseTo(
    translation(element("#b")).y,
    5,
  );
  expect(element("#b")!.getBoundingClientRect().y).toBeGreaterThan(300);

  rerender(scene(true));
  for (let i = 0; i < 300; i++) browser.frame();
  const a = element("#a")!.getBoundingClientRect();
  const b = element("#b")!.getBoundingClientRect();
  // Back inside, and no longer overlapping (side by side or stacked, since
  // the floor brought both back to the same place).
  expect(Math.max(a.y + a.height, b.y + b.height)).toBeCloseTo(300, 0);
  expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(19);
});

describe("radius", () => {
  // Two 20 × 20 elements whose centres are 25 px apart: with automatic radii
  // of 10 they are not touching.
  beforeEach(() => {
    browser.layout("#a", { x: 100, y: 140, width: 20, height: 20 });
    browser.layout("#b", { x: 125, y: 140, width: 20, height: 20 });
  });

  const scene = (radius?: number) => (
    <World data-world>
      <Particle id="a" radius={radius}>
        a
      </Particle>
      <Particle id="b" radius={radius}>
        b
      </Particle>
    </World>
  );

  test("is automatically half the element's larger side, following its size", () => {
    mount(scene());
    for (let i = 0; i < 10; i++) browser.frame();
    expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });

    // Text reflows: a is now 40 wide around the same centre, so its radius
    // is 20 and the two overlap and are pushed apart.
    browser.resize("#a", { x: 90, y: 140, width: 40, height: 20 });
    for (let i = 0; i < 10; i++) browser.frame();
    expect(translation(element("#a")).x).toBeLessThan(0);
    expect(translation(element("#b")).x).toBeGreaterThan(0);
  });

  test("given manually, overrides the element's size", () => {
    mount(scene(5));
    browser.resize("#a", { x: 90, y: 140, width: 40, height: 20 });
    for (let i = 0; i < 10; i++) browser.frame();
    expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });

    // Made large, the two overlap.
    rerender(scene(30));
    for (let i = 0; i < 10; i++) browser.frame();
    expect(translation(element("#b")).x).toBeGreaterThan(0);
  });
});
