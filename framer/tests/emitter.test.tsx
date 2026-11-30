// @vitest-environment jsdom
// The Framer Emitter: its controls reach the React layer, the canvas shows
// every particle where it starts, and a World's Layers settings never reach
// what it makes, wherever it sits.
import { getWorld } from "decaf-physics/react";
import type { ComponentProps } from "react";
import { act } from "react";
import { beforeEach, expect, test } from "vitest";
import Emitter from "../src/Emitter.js";
import World from "../src/World.js";
import { setStatic } from "./framer.js";
import { fakePage, layout, mount } from "./page.js";

// The Emitter's box, found by the layer its particles are drawn in, and
// those particles' circles.
const EMITTER = ":has(> [data-decaf-emitter])";
const CIRCLES = "[data-decaf-emitter] > *";

beforeEach(() => {
  setStatic(false);
  fakePage();
  layout("[data-decaf-world]", { x: 0, y: 0, width: 600, height: 400 });
  layout("#stage", { x: 0, y: 0, width: 600, height: 400 });
  layout(EMITTER, { x: 100, y: 100, width: 200, height: 100 });
  layout("#b", { x: 450, y: 50, width: 40, height: 40 });
});

type EmitterProps = ComponentProps<typeof Emitter>;

const particles = () =>
  getWorld(document.querySelector("[data-decaf-world]")!)!.particles;

/** An Emitter with `props` inside a Stage, beside an adopted layer `#b`. */
function inStage(props: EmitterProps, layers = { massMode: "set", mass: 9 }) {
  mount(
    <World
      particles={layers as never}
      stage={
        <div id="stage">
          <div id="b" />
          {/* As in Framer, where a component instance sits in a container. */}
          <div>
            <Emitter {...props} />
          </div>
        </div>
      }
    />,
  );
}

/** Lets adoption hear of the children added. */
async function observed() {
  await act(async () => {});
}

test("a new Emitter makes 30 particles, with mass by size at density 1", async () => {
  inStage({});
  await observed();

  const emitted = particles().filter(({ mass }) => mass !== 9);
  expect(emitted).toHaveLength(30);
  for (const { radius, mass } of emitted) {
    expect(mass).toBeCloseTo((radius / 50) ** 2, 9);
  }
});

test("with Mass set, every particle takes that mass", async () => {
  inStage({ count: 5, massMode: "set", mass: 3 });
  await observed();

  expect(
    particles()
      .map(({ mass }) => mass)
      .sort(),
  ).toEqual([3, 3, 3, 3, 3, 9]);
});

test("inside a Stage beside adopted layers, each particle moves once, with the Emitter's settings", async () => {
  inStage({ count: 6, density: 2, collides: false });
  await observed();

  expect(particles()).toHaveLength(7);
  const emitted = particles().filter(({ mass }) => mass !== 9);
  expect(emitted).toHaveLength(6);
  expect(emitted.every(({ collides }) => !collides)).toBe(true);
});

test.each([
  ["as it is", (emitter: React.ReactNode) => emitter],
  ["in a container", (emitter: React.ReactNode) => <div>{emitter}</div>],
])(
  "connected as the Stage %s, it is not adopted, and each particle moves once",
  async (_, wrap) => {
    layout(EMITTER, { x: 0, y: 0, width: 600, height: 400 });
    mount(
      <World
        particles={{ massMode: "set", mass: 9 }}
        stage={wrap(<Emitter count={8} />)}
      />,
    );
    await observed();

    expect(particles()).toHaveLength(8);
    expect(particles().some(({ mass }) => mass === 9)).toBe(false);
    // Filling the World, so centred means the World's centre.
    for (const { x, y } of particles()) {
      expect(x).toBeCloseTo(300, 5);
      expect(y).toBeCloseTo(200, 5);
    }
  },
);

test.each(["all", "overTime"] as const)(
  "on the canvas, with Mount %s, every particle shows where it starts",
  (mountSetting) => {
    setStatic(true);
    inStage({ count: 12, start: "random", mount: mountSetting });

    const circles = [...document.querySelectorAll<HTMLElement>(CIRCLES)];
    expect(circles).toHaveLength(12);
    const emitted = particles().filter(({ mass }) => mass !== 9);
    expect(emitted).toHaveLength(12);
    for (const { x, y, radius, px, py } of emitted) {
      expect(x - radius).toBeGreaterThanOrEqual(100 - 1e-9);
      expect(x + radius).toBeLessThanOrEqual(300 + 1e-9);
      expect(y - radius).toBeGreaterThanOrEqual(100 - 1e-9);
      expect(y + radius).toBeLessThanOrEqual(200 + 1e-9);
      expect({ px, py }).toEqual({ px: x, py: y });
    }
  },
);

test("in preview, with Mount All at once, Duration makes no difference", async () => {
  inStage({ count: 7, mount: "all", duration: 30 });
  await observed();

  expect(particles().filter(({ mass }) => mass !== 9)).toHaveLength(7);
});

test("in preview, with Mount Over time, none show before the World has run", async () => {
  inStage({ count: 7, mount: "overTime" });
  await observed();

  expect(particles().filter(({ mass }) => mass !== 9)).toHaveLength(0);
});

test("the colours given are the ones drawn, and none gives grey", () => {
  inStage({ count: 20, colors: ["red", "blue"] });
  const drawn = () =>
    new Set(
      [...document.querySelectorAll<HTMLElement>(CIRCLES)].map(
        ({ style }) => style.background,
      ),
    );
  expect(drawn()).toEqual(new Set(["red", "blue"]));

  fakePage();
  layout(EMITTER, { x: 100, y: 100, width: 200, height: 100 });
  inStage({ count: 5, colors: [] });
  expect(drawn().size).toBe(1);
});

test("on the canvas, an Emitter outside any World shows every particle, even Over time", () => {
  setStatic(true);
  mount(<Emitter count={9} mount="overTime" world="hero" />);

  expect(document.querySelectorAll(CIRCLES)).toHaveLength(9);
});
