// A page for the Framer tests to render on. jsdom does no layout and lacks
// the observers a World uses, so this stands in for both: no-op observers
// animation frames, queued until a test runs them, and layout boxes given by
// CSS selector, or by an element's inline absolute position inside its
// parent, as offset sizes and as boxes on screen, unscaled. It also stands in
// for what Tilt needs: a phone's readings, the main pointer and the
// reduced-motion preference. It stands apart from
// `tests/react/`, as the Framer folder is a consumer of the package of its
// own.

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, vi } from "vitest";
// Internal, never exported from the package: the Tilt store lasts the whole
// page, so each fresh page empties it, as the React harness does. The name
// is the tests' alone, given in `vitest.config.ts` and `tsconfig.json`.
import { resetTilt } from "decaf-physics/internal/tilt";

type Box = { x: number; y: number; width: number; height: number };

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

class Unobserved {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

const boxes = new Map<string, Box>();
let root: Root | undefined;

/**
 * A fresh, empty page, with nothing laid out and Tilt off. The main pointer
 * is a finger, as on a phone, but the page has no Tilt sensor until a test
 * adds one. Returns handles to run frames and drive Tilt.
 */
export function fakePage() {
  clearPage();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("ResizeObserver", Unobserved);
  vi.stubGlobal("IntersectionObserver", Unobserved);

  // Animation frames: queued, then run when a test says time has passed.
  let nextFrame = 1;
  let now = 0;
  const frames = new Map<number, FrameRequestCallback>();
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(nextFrame, callback);
    return nextFrame++;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  // The page's clock keeps the frames' time, as a browser's does, so time
  // passes only as frames run.
  vi.spyOn(performance, "now").mockImplementation(() => now);
  /** Runs `count` animation frames, a 60th of a second apart. */
  function frame(count = 1) {
    for (let i = 0; i < count; i++) {
      now += 1000 / 60;
      const due = [...frames.values()];
      frames.clear();
      act(() => due.forEach((callback) => callback(now)));
    }
  }

  // The tab's session storage, fresh for each page: jsdom's own would carry
  // a remembered Tilt from one test to the next.
  vi.stubGlobal("sessionStorage", memoryStorage());
  // No Tilt sensor until a test adds one, whatever jsdom provides.
  vi.stubGlobal("DeviceMotionEvent", undefined);

  // The main pointer, and the reduced-motion preference. Tilt checks them
  // when first read, so a test sets them before mounting anything.
  let pointer: "fine" | "coarse" = "coarse";
  let reducedMotion = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches:
      (query.includes("prefers-reduced-motion") && reducedMotion) ||
      query.includes(`(pointer: ${pointer})`),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));

  const boxOf = (element: Element): Box => {
    let box: Box | undefined;
    for (const [selector, given] of boxes) {
      if (element.matches(selector)) box = given;
    }
    return box ?? positioned(element) ?? { x: 0, y: 0, width: 0, height: 0 };
  };
  // An element given no box but positioned absolutely sits inside its
  // parent's box, as a browser lays it out: at its px `left` and `top`, or
  // the corner, and its px `width` and `height`, or the parent's.
  const positioned = (element: Element): Box | undefined => {
    const { parentElement } = element;
    const { style } = element as HTMLElement;
    if (style?.position !== "absolute" || !parentElement) return undefined;
    const parent = boxOf(parentElement);
    const px = (value: string, otherwise: number) =>
      value.endsWith("px") ? parseFloat(value) : otherwise;
    return {
      x: parent.x + px(style.left, 0),
      y: parent.y + px(style.top, 0),
      width: px(style.width, parent.width),
      height: px(style.height, parent.height),
    };
  };
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return DOMRect.fromRect(boxOf(this));
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
    function (this: HTMLElement) {
      return boxOf(this).width;
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return boxOf(this).height;
    },
  );

  /**
   * Gives the page a `DeviceMotionEvent`, the browser's source of Tilt
   * readings. With `permission`, it has a `requestPermission` that answers
   * so, as iOS and newer Chrome on Android do; without, it needs none, as on
   * older Android.
   */
  function addTiltSensor({
    permission,
  }: { permission?: "granted" | "denied" } = {}) {
    const requestPermission = permission
      ? vi.fn(() => Promise.resolve(permission))
      : undefined;
    class FakeDeviceMotionEvent extends Event {}
    vi.stubGlobal(
      "DeviceMotionEvent",
      Object.assign(FakeDeviceMotionEvent, { requestPermission }),
    );
    return { requestPermission };
  }

  /**
   * Sends one Tilt reading: the phone's `accelerationIncludingGravity`, in
   * m/s² along its own axes (x to its right, y to its top, z out of its
   * screen). Standing upright, it reads `{ x: 0, y: 9.81, z: 0 }`.
   */
  function tilt(reading: { x: number; y: number; z: number }) {
    act(() => {
      window.dispatchEvent(
        Object.assign(new Event("devicemotion"), {
          accelerationIncludingGravity: reading,
        }),
      );
    });
  }

  return {
    frame,
    addTiltSensor,
    tilt,
    /** Makes the main pointer a mouse or trackpad, or a finger again. */
    setPointer(next: "fine" | "coarse") {
      pointer = next;
    },
    preferReducedMotion() {
      reducedMotion = true;
    },
  };
}

/** Lays out the element matching `selector`, from the page's top-left corner. */
export function layout(selector: string, box: Box) {
  boxes.set(selector, box);
}

/** Renders `ui` into a fresh container on the page. */
export function mount(ui: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  act(() => {
    root = createRoot(container);
    root.render(ui);
  });
}

/** Renders `ui` again in place of what was mounted, as a changed control does. */
export function rerender(ui: ReactNode) {
  act(() => root!.render(ui));
}

/** A browser's `Storage`, kept in memory. */
function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, String(value)),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
  };
}

afterEach(clearPage);

function clearPage() {
  act(() => root?.unmount());
  root = undefined;
  resetTilt();
  boxes.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
}
