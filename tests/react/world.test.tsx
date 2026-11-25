// @vitest-environment jsdom
import { Particle, World } from "decaf-physics/react";
import { act, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, expect, test } from "vitest";
import { fakeBrowser, translation } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;
let root: Root | undefined;

beforeEach(() => {
  browser = fakeBrowser();
  root = undefined;
  // A 400 × 300 World at the top-left of the page, with one 20 × 20 element
  // near its middle.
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

function unmount() {
  act(() => root!.unmount());
}

const element = (selector: string) => document.querySelector(selector);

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

  // A recreated particle would start again from its Home, at rest.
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
