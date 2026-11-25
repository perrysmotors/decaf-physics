// @vitest-environment jsdom
import { Particle, World } from "decaf-physics/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, expect, test } from "vitest";
import { fakeBrowser, translation } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;
let root: Root | undefined;

beforeEach(() => {
  browser = fakeBrowser();
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
});

function mount(ui: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  act(() => {
    root = createRoot(container);
    root.render(ui);
  });
}

function rerender(ui: ReactNode) {
  act(() => root!.render(ui));
}

function frames(count: number) {
  for (let i = 0; i < count; i++) browser.frame();
}

const element = (selector: string) => document.querySelector(selector);
const distanceFromHome = (selector: string) => {
  const { x, y } = translation(element(selector));
  return Math.hypot(x, y);
};

test("a tethered Particle is held near its Home and returns to it", () => {
  const scene = (down: number, tether: number) => (
    <World data-world edges="none" gravity={{ x: 0, y: down }}>
      <Particle id="a" tether={tether}>
        a
      </Particle>
    </World>
  );
  mount(scene(1000, 20));
  frames(60);
  // Pulled down a little by gravity, but held: untethered it would have
  // fallen hundreds of px in a second.
  expect(translation(element("#a")).y).toBeGreaterThan(0.5);
  expect(translation(element("#a")).y).toBeLessThan(20);

  // Gravity off: it springs back to its Home.
  rerender(scene(0, 20));
  frames(120);
  expect(distanceFromHome("#a")).toBeLessThan(0.1);
});

test("a tether of zero is off, and changing it retunes the running particle", () => {
  const scene = (tether: number) => (
    <World data-world edges="none" gravity={{ x: 0, y: 1000 }}>
      <Particle id="a" tether={tether}>
        a
      </Particle>
    </World>
  );
  mount(scene(0));
  frames(30);
  const fallen = translation(element("#a")).y;
  expect(fallen).toBeGreaterThan(50);

  // Tethered now: pulled back from where it had fallen, not restarted.
  rerender(scene(20));
  frames(120);
  expect(translation(element("#a")).y).toBeLessThan(20);
});

test("when the World resizes, the tether pulls towards the new Home", () => {
  mount(
    <World data-world edges="none">
      <Particle id="a" tether={20}>
        a
      </Particle>
    </World>,
  );
  frames(5);

  // Layout moves the element 100 px right. A tether still pulling towards
  // the old Home would hold it 100 px left of the new one.
  browser.layout("#a", { x: 290, y: 140, width: 20, height: 20 });
  browser.resize("[data-world]", { x: 0, y: 0, width: 600, height: 300 });
  frames(120);
  expect(distanceFromHome("#a")).toBeLessThan(0.1);
  expect(element("#a")!.getBoundingClientRect().x).toBeCloseTo(290, 1);
});

test("a wandering Particle drifts, and a wander of zero is off", () => {
  const scene = (wander: number) => (
    <World data-world edges="none">
      <Particle id="a" wander={wander}>
        a
      </Particle>
    </World>
  );
  mount(scene(0));
  frames(60);
  expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });

  rerender(scene(400));
  frames(60);
  expect(distanceFromHome("#a")).toBeGreaterThan(10);
});
