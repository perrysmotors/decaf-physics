// @vitest-environment jsdom
import { Particle, World, type WorldProps } from "decaf-physics/react";
import { act, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fakeBrowser, translation } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;
let root: Root | undefined;

beforeEach(() => {
  browser = fakeBrowser();
  root = undefined;
  // A 400 × 300 World 100 px down the page, with a 20 × 20 element centred
  // at (200, 150) in the World, which is (200, 250) on screen.
  browser.layout("[data-world]", { x: 0, y: 100, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 240, width: 20, height: 20 });
});

afterEach(() => {
  act(() => root?.unmount());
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

const scene = (props: WorldProps) => (
  <World data-world {...props}>
    <Particle id="a">a</Particle>
  </World>
);

/** Moves the mouse to a point on screen, over `target` (the page by default). */
function mouseTo(x: number, y: number, target: EventTarget = document.body) {
  const event = new PointerEvent("pointermove", {
    clientX: x,
    clientY: y,
    pointerType: "mouse",
    bubbles: true,
    cancelable: true,
  });
  act(() => target.dispatchEvent(event));
}

/** Sends a touch event with the fingers at the given screen points. */
function touch(type: string, ...points: { x: number; y: number }[]) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const touches = points.map(({ x, y }) => ({ clientX: x, clientY: y }));
  Object.defineProperty(event, "touches", { value: touches });
  act(() => document.body.dispatchEvent(event));
  return event;
}

describe("with the mouse", () => {
  test("attract pulls particles towards the pointer", () => {
    mount(scene({ pointer: "attract", pointerRadius: 200 }));
    mouseTo(300, 250);
    frames(10);

    const moved = translation(element("#a"));
    expect(moved.x).toBeGreaterThan(1);
    expect(moved.y).toBeCloseTo(0, 5);
  });

  test("repel pushes particles away from the pointer", () => {
    mount(scene({ pointer: "repel", pointerRadius: 200 }));
    mouseTo(200, 300);
    frames(10);

    const moved = translation(element("#a"));
    expect(moved.x).toBeCloseTo(0, 5);
    expect(moved.y).toBeLessThan(-1);
  });

  test("the pointer reaches only as far as its radius", () => {
    mount(scene({ pointer: "attract", pointerRadius: 50 }));
    mouseTo(300, 250);
    frames(10);

    expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });
  });

  test("it works over elements that sit above the World", () => {
    mount(
      <>
        {scene({ pointer: "attract", pointerRadius: 200 })}
        <div id="overlay" />
      </>,
    );
    mouseTo(300, 250, element("#overlay")!);
    frames(10);

    expect(translation(element("#a")).x).toBeGreaterThan(1);
  });

  test("it stops when the pointer leaves the window", () => {
    mount(scene({ pointer: "attract", pointerRadius: 200 }));
    mouseTo(300, 250);
    act(() =>
      document.body.dispatchEvent(
        new PointerEvent("pointerout", {
          pointerType: "mouse",
          bubbles: true,
          relatedTarget: null,
        }),
      ),
    );
    frames(10);

    expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });
  });

  test("none, the default, leaves particles alone", () => {
    mount(scene({}));
    mouseTo(300, 250);
    frames(10);

    expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });
  });

  test("the mode, strength and radius can change while the World runs", () => {
    mount(scene({ pointer: "none" }));
    mouseTo(300, 250);
    frames(10);
    expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });

    rerender(scene({ pointer: "attract", pointerRadius: 50 }));
    mouseTo(300, 250);
    frames(10);
    expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });

    rerender(scene({ pointer: "attract", pointerRadius: 200 }));
    frames(10);
    const pulled = translation(element("#a")).x;
    expect(pulled).toBeGreaterThan(1);

    rerender(
      scene({ pointer: "repel", pointerRadius: 200, pointerStrength: 8000 }),
    );
    frames(30);
    expect(translation(element("#a")).x).toBeLessThan(pulled);
  });
});

describe("with touch", () => {
  test("it acts only while a finger is down", () => {
    mount(scene({ pointer: "attract", pointerRadius: 200 }));

    // A touch that has already lifted by the next frame does nothing.
    touch("touchstart", { x: 300, y: 250 });
    touch("touchend");
    frames(10);
    expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });

    touch("touchstart", { x: 300, y: 250 });
    frames(10);
    expect(translation(element("#a")).x).toBeGreaterThan(1);
  });

  test("it follows the finger as it moves", () => {
    mount(scene({ pointer: "attract", pointerRadius: 200 }));
    touch("touchstart", { x: 200, y: 250 });
    touch("touchmove", { x: 200, y: 350 });
    frames(10);

    expect(translation(element("#a")).y).toBeGreaterThan(1);
  });

  test("it never prevents scrolling", () => {
    mount(scene({ pointer: "repel", pointerRadius: 200 }));

    for (const type of ["touchstart", "touchmove", "touchend"]) {
      expect(touch(type, { x: 200, y: 250 }).defaultPrevented).toBe(false);
    }
    expect((element("[data-world]") as HTMLElement).style.touchAction).toBe("");
  });
});

describe("listeners", () => {
  // The loop's own listener for the tab being hidden.
  const loopListeners = 1;

  test.each([
    ["", (ui: ReactNode) => ui],
    [" under StrictMode", (ui: ReactNode) => <StrictMode>{ui}</StrictMode>],
  ])("are removed on unmount%s", (_, wrap) => {
    mount(wrap(scene({ pointer: "attract" })));
    expect(browser.leftRunning().listeners).toBeGreaterThan(loopListeners);

    act(() => root!.unmount());
    root = undefined;

    expect(browser.leftRunning()).toEqual({
      frames: 0,
      resizeObservers: 0,
      intersectionObservers: 0,
      listeners: 0,
    });
  });

  test("are removed while the World is offscreen", () => {
    mount(scene({ pointer: "attract", pointerRadius: 200 }));
    expect(browser.leftRunning().listeners).toBeGreaterThan(loopListeners);

    browser.scroll("[data-world]", false);
    expect(browser.leftRunning().listeners).toBe(loopListeners);

    browser.scroll("[data-world]", true);
    mouseTo(300, 250);
    frames(10);
    expect(translation(element("#a")).x).toBeGreaterThan(1);
  });

  test("are not added when the mode is none", () => {
    mount(scene({ pointer: "none" }));
    expect(browser.leftRunning().listeners).toBe(loopListeners);
  });
});
