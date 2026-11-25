// @vitest-environment jsdom
import { Attractor, getWorld, Particle, World } from "decaf-physics/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, expect, test } from "vitest";
import { fakeBrowser, translation } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;
let root: Root | undefined;

beforeEach(() => {
  browser = fakeBrowser();
  root = undefined;
  // A 400 × 300 World with a 20 × 20 element centred at (200, 150), and an
  // Attractor whose 10 × 10 element is centred 100 px to its right.
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
  browser.layout("#target", { x: 295, y: 145, width: 10, height: 10 });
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

const element = (selector: string) => document.querySelector(selector);

function frames(count: number) {
  for (let i = 0; i < count; i++) browser.frame();
}

test("an Attractor pulls particles towards its element", () => {
  mount(
    <World data-world>
      <Particle id="a">a</Particle>
      <Attractor id="target" strength={2000} radius={200} />
    </World>,
  );
  frames(10);

  const moved = translation(element("#a"));
  expect(moved.x).toBeGreaterThan(1);
  expect(moved.y).toBeCloseTo(0, 5);
});

test("a negative strength pushes particles away", () => {
  mount(
    <World data-world>
      <Particle id="a">a</Particle>
      <Attractor id="target" strength={-2000} radius={200} />
    </World>,
  );
  frames(10);

  expect(translation(element("#a")).x).toBeLessThan(-1);
});

test("the pull follows its element wherever it moves on screen", () => {
  mount(
    <World data-world>
      <Particle id="a">a</Particle>
      <Attractor id="target" strength={2000} radius={200} />
    </World>,
  );
  frames(10);
  const pulledRight = translation(element("#a")).x;

  // Something else (a CSS animation, say) moves the element to the left.
  browser.layout("#target", { x: 95, y: 145, width: 10, height: 10 });
  frames(60);

  expect(translation(element("#a")).x).toBeLessThan(pulledRight);
  expect(translation(element("#a")).x).toBeLessThan(0);
});

test("changing strength or radius changes the running pull in place", () => {
  const scene = (strength: number, radius: number) => (
    <World data-world>
      <Particle id="a">a</Particle>
      <Attractor id="target" strength={strength} radius={radius} />
    </World>
  );
  mount(scene(2000, 50));
  frames(10);
  // Beyond the radius: nothing happens.
  expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });
  const forces = getWorld(element("[data-world]")!)!.forces.length;

  rerender(scene(2000, 200));
  frames(10);
  expect(translation(element("#a")).x).toBeGreaterThan(1);

  rerender(scene(-2000, 200));
  frames(30);
  expect(translation(element("#a")).x).toBeLessThan(0);
  // The same Force throughout: none added or replaced.
  expect(getWorld(element("[data-world]")!)!.forces).toHaveLength(forces);
});
