// @vitest-environment jsdom
// A World inside an ancestor scaled by a CSS transform, as on a zoomed editor
// canvas or in a scaled section of a page. The engine's numbers are in the
// World element's own pixels, so it runs exactly as it does unscaled.
import { Attractor, getWorld, Particle, World } from "decaf-physics/react";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import {
  element,
  fakeBrowser,
  frames,
  mount,
  translation,
  unmount,
} from "./browser.js";

/**
 * A fresh page, with its clock at zero, scaled by `scale`: a 400 × 300 World
 * 100 px down it, with a 20 × 20 element centred at (200, 150) in the World
 * and a 40 × 30 one centred at (300, 50).
 */
function page(scale: number) {
  // Undoes the last page's fakes first, as happens after each test.
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  const browser = fakeBrowser();
  for (const [selector, box] of Object.entries(laidOut)) {
    browser.layout(selector, box);
  }
  browser.scalePage(scale);
  return browser;
}

const laidOut: Record<string, Box> = {
  "[data-world]": { x: 0, y: 100, width: 400, height: 300 },
  "#a": { x: 190, y: 240, width: 20, height: 20 },
  "#b": { x: 280, y: 135, width: 40, height: 30 },
  // An Attractor's 10 × 10 element, centred 80 px left of a.
  "#target": { x: 115, y: 245, width: 10, height: 10 },
};

type Box = { x: number; y: number; width: number; height: number };

/** The page as a test drives it while a World runs on it. */
type Page = {
  /** Where a point in the World, in its own pixels, is on screen now. */
  toScreen(x: number, y: number): { x: number; y: number };
  /** Scales the page to `factor`, as zooming a canvas does: nothing hears of it. */
  zoom(factor: number): void;
  /** Lays the element matching `selector` out again, telling observers. */
  relayout(selector: string): void;
};

/**
 * Mounts `ui` on a page scaled by `scale` and runs it for a second, calling
 * `drive` before each frame. Returns what the World reports, and what it
 * writes to each element, after every frame.
 */
function run(
  scale: number,
  ui: ReactNode,
  drive: (frame: number, page: Page) => void = () => {},
) {
  const browser = page(scale);
  let current = scale;
  const driven: Page = {
    toScreen: (x, y) => ({ x: x * current, y: (y + 100) * current }),
    zoom(factor) {
      current = factor;
      browser.scalePage(factor);
    },
    relayout: (selector) => browser.resize(selector, laidOut[selector]!),
  };
  mount(ui);
  const world = getWorld(element("[data-world]"))!;
  const seen = [];
  for (let i = 0; i < 60; i++) {
    drive(i, driven);
    frames(1);
    seen.push({
      particles: world.particles.map(({ x, y, radius }) => ({ x, y, radius })),
      a: translation(element("#a")),
      b: translation(element("#b")),
    });
  }
  unmount();
  return seen;
}

const falling = (
  <World data-world gravity={{ x: 3000, y: 2000 }}>
    <Particle id="a">a</Particle>
    <Particle id="b">b</Particle>
  </World>
);

test.each([2, 0.5])(
  "inside an ancestor scaled by %s, a World runs as it does unscaled",
  (scale) => {
    const unscaled = run(1, falling);
    // Unscaled, each has half its longer side as radius, and they reach the
    // World's right and bottom edges without passing them.
    expect(unscaled[0]!.particles.map((p) => p.radius)).toEqual([10, 20]);
    const all = unscaled.flatMap((frame) => frame.particles);
    expect(Math.max(...all.map((p) => p.x + p.radius))).toBeCloseTo(400, 0);
    expect(Math.max(...all.map((p) => p.y + p.radius))).toBeCloseTo(300, 0);

    expect(run(scale, falling)).toEqual(unscaled);
  },
);

/** Moves the mouse to a point on screen. */
function mouseTo({ x, y }: { x: number; y: number }) {
  const event = new PointerEvent("pointermove", {
    clientX: x,
    clientY: y,
    pointerType: "mouse",
    bubbles: true,
  });
  act(() => document.body.dispatchEvent(event));
}

test.each([2, 0.5])(
  "inside an ancestor scaled by %s, the pointer pulls towards where it is",
  (scale) => {
    const attracting = (
      <World data-world pointer="attract" pointerRadius={200}>
        <Particle id="a">a</Particle>
        <Particle id="b">b</Particle>
      </World>
    );
    // The mouse rests 80 px left of a, level with it, and out of b's reach.
    const rest = (frame: number, { toScreen }: Page) => {
      if (frame === 0) mouseTo(toScreen(120, 150));
    };
    const unscaled = run(1, attracting, rest);
    expect(unscaled.at(-1)!.a.x).toBeLessThan(-1);
    expect(unscaled.at(-1)!.a.y).toBeCloseTo(0, 5);

    expect(run(scale, attracting, rest)).toEqual(unscaled);
  },
);

/** Sends a pointer event of `type` at a point on screen to `target`. */
function press(
  target: EventTarget,
  type: string,
  at: { x: number; y: number },
) {
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: at.x,
        clientY: at.y,
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
        button: type === "pointermove" ? -1 : 0,
      }),
    );
  });
}

test.each([2, 0.5])(
  "inside an ancestor scaled by %s, a dragged particle follows the pointer and is thrown",
  (scale) => {
    const draggable = (
      <World data-world gravity={{ x: 0, y: 1000 }}>
        <Particle id="a" draggable>
          a
        </Particle>
        <Particle id="b">b</Particle>
      </World>
    );
    // Picked up 5 px off its centre, carried up and left, then let go.
    const carry = (frame: number, { toScreen }: Page) => {
      const a = element("#a");
      if (frame === 0) press(a, "pointerdown", toScreen(205, 150));
      if (frame >= 1 && frame <= 5) {
        press(a, "pointermove", toScreen(205 - frame * 10, 150 - frame * 10));
      }
      if (frame === 6) press(a, "pointerup", toScreen(155, 100));
    };
    const unscaled = run(1, draggable, carry);
    // Unscaled, it is held exactly 50 px up and left of its Home, keeping
    // the point it was picked up by under the pointer.
    expect(unscaled[5]!.a).toEqual({ x: -50, y: -50 });

    expect(run(scale, draggable, carry)).toEqual(unscaled);
  },
);

test.each([2, 0.5])(
  "inside an ancestor scaled by %s, an Attractor pulls towards its own centre",
  (scale) => {
    const attracting = (
      <World data-world>
        <Particle id="a">a</Particle>
        <Particle id="b">b</Particle>
        <Attractor id="target" strength={2000} radius={200} />
      </World>
    );
    const unscaled = run(1, attracting);
    // Unscaled, a is pulled straight left; b is out of reach.
    expect(unscaled.at(-1)!.a.x).toBeLessThan(-1);
    expect(unscaled.at(-1)!.a.y).toBeCloseTo(0, 5);
    expect(unscaled.at(-1)!.b).toEqual({ x: 0, y: 0 });

    expect(run(scale, attracting)).toEqual(unscaled);
  },
);

test("zooming while a World runs changes nothing, even once it measures again", () => {
  const attracting = (
    <World data-world pointer="attract" pointerRadius={200}>
      <Particle id="a">a</Particle>
      <Particle id="b">b</Particle>
    </World>
  );
  // The mouse rests 80 px left of a; later b is laid out again, which makes
  // the World measure every element afresh.
  const rest = (frame: number, { toScreen, relayout }: Page) => {
    if (frame === 0) mouseTo(toScreen(120, 150));
    if (frame === 40) relayout("#b");
  };
  const unscaled = run(1, attracting, rest);

  // Zoomed in, and later out, with the mouse kept where it was in the World.
  const zoomed = run(1, attracting, (frame, page) => {
    if (frame === 20) page.zoom(2);
    if (frame === 50) page.zoom(0.5);
    if (frame === 20 || frame === 50) mouseTo(page.toScreen(120, 150));
    rest(frame, page);
  });
  expect(zoomed).toEqual(unscaled);
});
