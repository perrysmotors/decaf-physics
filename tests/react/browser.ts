// Stand-ins for the parts of a browser jsdom does not provide or cannot
// measure: animation frames, resize and intersection observers, layout boxes,
// the reduced-motion preference and pointer kind, session and local storage,
// and a phone's Tilt readings and screen rotation. Each test calls
// `fakeBrowser()` and gets handles to drive them and to see what was left
// running. Each call starts a fresh page, with its clock at zero and a fresh
// Tilt store, so a test can compare runs on two pages by calling it once for
// each, or reload a page by passing it as `reloading`. Below it are the
// helpers every test uses to render and to run frames.

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, vi } from "vitest";
// Internal, never exported from the package: the store lasts the whole page.
import { resetTilt } from "../../src/react/tilt.js";

type Box = { x: number; y: number; width: number; height: number };

// React only checks for this flag to know that `act` is in use.
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

export function fakeBrowser({
  reloading,
}: {
  /**
   * The page this one reloads: the tab's session storage carries over, as
   * a browser keeps it across reloads of the same tab.
   */
  reloading?: { sessionStorage: FakeStorage };
} = {}) {
  clearPage();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;

  // Storage: the tab's session, fresh unless this page reloads another, and
  // the site's, always fresh.
  const sessionStorage = reloading?.sessionStorage ?? new FakeStorage();
  sessionStorage.broken = false;
  const localStorage = new FakeStorage();
  vi.stubGlobal("sessionStorage", sessionStorage);
  vi.stubGlobal("localStorage", localStorage);
  /** Makes every use of session storage throw, as a blocked one does. */
  function breakSessionStorage() {
    sessionStorage.broken = true;
  }

  // Animation frames: queued, then run when a test says time has passed.
  let nextFrame = 1;
  const frames = new Map<number, FrameRequestCallback>();
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(nextFrame, callback);
    return nextFrame++;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  let now = 0;

  /** Runs one animation frame, `ms` after the last. */
  function frame(ms = 1000 / 60) {
    now += ms;
    const due = [...frames.values()];
    frames.clear();
    act(() => due.forEach((callback) => callback(now)));
  }
  runFrame = frame;

  // Observers: each records what it watches until it is disconnected.
  const resizeObservers = new Set<FakeResizeObserver>();
  class FakeResizeObserver {
    watching = new Set<Element>();
    constructor(public callback: ResizeObserverCallback) {
      resizeObservers.add(this);
    }
    observe(target: Element) {
      this.watching.add(target);
    }
    unobserve(target: Element) {
      this.watching.delete(target);
    }
    disconnect() {
      this.watching.clear();
      resizeObservers.delete(this);
    }
  }
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);

  const intersectionObservers = new Set<FakeIntersectionObserver>();
  class FakeIntersectionObserver {
    watching = new Set<Element>();
    constructor(public callback: IntersectionObserverCallback) {
      intersectionObservers.add(this);
    }
    observe(target: Element) {
      this.watching.add(target);
    }
    unobserve(target: Element) {
      this.watching.delete(target);
    }
    disconnect() {
      this.watching.clear();
      intersectionObservers.delete(this);
    }
    takeRecords() {
      return [];
    }
  }
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);

  // Mutation observers are jsdom's own, counted while they observe.
  const mutationObservers = new Set<MutationObserver>();
  class CountedMutationObserver extends MutationObserver {
    override observe(target: Node, options?: MutationObserverInit) {
      mutationObservers.add(this);
      super.observe(target, options);
    }
    override disconnect() {
      mutationObservers.delete(this);
      super.disconnect();
    }
  }
  vi.stubGlobal("MutationObserver", CountedMutationObserver);

  // Layout boxes, found by CSS selector so they can be given before React
  // has rendered anything, or, for an element given none, from its inline
  // absolute position inside its parent's box. As in a browser, an element's box on screen
  // includes any `transform` and `translate` written on it or on the
  // elements it sits inside, and the whole page can be scaled
  // by a CSS transform from the viewport's top-left corner, as a zoomed
  // editor canvas is. `offsetWidth` and `offsetHeight` stay in the element's
  // own pixels, rounded to whole ones.
  const boxes = new Map<string, Box>();
  let pageScale = 1;
  function laidOut(element: HTMLElement): Box {
    let box: Box | undefined;
    for (const [selector, given] of boxes) {
      if (element.matches(selector)) box = given;
    }
    return box ?? positioned(element) ?? { x: 0, y: 0, width: 0, height: 0 };
  }
  // An element given no box but positioned absolutely sits inside its
  // parent's box, as a browser lays it out: at its px `left` and `top`, or
  // the corner, and its px `width` and `height`, or the parent's.
  function positioned(element: HTMLElement): Box | undefined {
    const { style, parentElement } = element;
    if (style.position !== "absolute" || !parentElement) return undefined;
    const parent = laidOut(parentElement);
    const px = (value: string, otherwise: number) =>
      value.endsWith("px") ? parseFloat(value) : otherwise;
    return {
      x: parent.x + px(style.left, 0),
      y: parent.y + px(style.top, 0),
      width: px(style.width, parent.width),
      height: px(style.height, parent.height),
    };
  }
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const box = laidOut(this);
      // Each corner is moved by the element's own transform and translate,
      // then by each of the elements it sits inside, innermost first.
      let corners = [
        { x: box.x, y: box.y },
        { x: box.x + box.width, y: box.y },
        { x: box.x, y: box.y + box.height },
        { x: box.x + box.width, y: box.y + box.height },
      ];
      for (
        let at: HTMLElement | null = this as HTMLElement;
        at;
        at = at.parentElement
      ) {
        const move = transformOf(at, laidOut(at));
        const { x, y } = translation(at);
        corners = corners.map((corner) => {
          const moved = move(corner);
          return { x: moved.x + x, y: moved.y + y };
        });
      }
      const xs = corners.map((corner) => corner.x * pageScale);
      const ys = corners.map((corner) => corner.y * pageScale);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return DOMRect.fromRect({
        x,
        y,
        width: Math.max(...xs) - x,
        height: Math.max(...ys) - y,
      });
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
    function (this: HTMLElement) {
      return Math.round(laidOut(this).width);
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return Math.round(laidOut(this).height);
    },
  );

  // A browser computes `transform` as one matrix. jsdom gives back the text
  // written, so a list of functions is resolved here, with percentages of the
  // element's layout box. A single `matrix()` or `matrix3d()` is left as
  // written.
  const computedStyle = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
    const style = computedStyle(element, pseudo);
    const transform = resolveTransform(
      style.transform,
      laidOut(element as HTMLElement),
    );
    return new Proxy(style, {
      get: (target, property) =>
        property === "transform" ? transform : Reflect.get(target, property),
    });
  });

  /** Sets where layout puts the element matching `selector`, unscaled. */
  function layout(selector: string, box: Box) {
    boxes.set(selector, box);
  }

  /**
   * Scales the whole page on screen by `factor`, as `transform: scale()` on
   * an ancestor of everything does. No resize observer hears of it.
   */
  function scalePage(factor: number) {
    pageScale = factor;
  }

  /** Lays an element out again and tells whoever watches its size. */
  function resize(selector: string, box: Box) {
    layout(selector, box);
    const element = document.querySelector(selector);
    for (const observer of [...resizeObservers]) {
      if (element && observer.watching.has(element)) {
        act(() =>
          observer.callback(
            [{ target: element } as ResizeObserverEntry],
            observer as unknown as ResizeObserver,
          ),
        );
      }
    }
  }

  /**
   * Scrolls an element into or out of view. `visible` is how much of its
   * height is in view, from 0 to 1; in view means all of it.
   */
  function scroll(selector: string, inView: boolean, visible = 1) {
    const element = document.querySelector(selector);
    const shown = inView ? visible : 0;
    for (const observer of [...intersectionObservers]) {
      if (element && observer.watching.has(element)) {
        const box = element.getBoundingClientRect();
        const entry = {
          target: element,
          isIntersecting: inView,
          intersectionRatio: shown,
          boundingClientRect: box,
          intersectionRect: DOMRect.fromRect({
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height * shown,
          }),
          rootBounds: null,
        };
        act(() =>
          observer.callback(
            [entry as never],
            observer as unknown as IntersectionObserver,
          ),
        );
      }
    }
  }

  // The reduced-motion preference, and whether the main pointer is a mouse or
  // trackpad (fine) or a finger (coarse, as on a phone).
  let reducedMotion = false;
  let finePointer = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches:
      (query.includes("prefers-reduced-motion") && reducedMotion) ||
      (query.includes("pointer: fine") && finePointer),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  function preferReducedMotion() {
    reducedMotion = true;
  }
  /** Sets the main pointer: "fine" for a mouse or trackpad, as on a desktop. */
  function setPointer(next: "fine" | "coarse") {
    finePointer = next === "fine";
  }

  // Listeners on the document and window, counted by type.
  const listeners = new Map<string, number>();
  for (const target of [document, window]) {
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    vi.spyOn(target, "addEventListener").mockImplementation((type, ...rest) => {
      listeners.set(type, (listeners.get(type) ?? 0) + 1);
      add(type, ...rest);
    });
    vi.spyOn(target, "removeEventListener").mockImplementation(
      (type, ...rest) => {
        listeners.set(type, (listeners.get(type) ?? 0) - 1);
        remove(type, ...rest);
      },
    );
  }

  /**
   * Gives the page a `DeviceMotionEvent`, the browser's source of Tilt
   * readings. With `permission`, it has a `requestPermission` that answers
   * so, as iOS and newer Chrome on Android do once the visitor has chosen;
   * without, it needs none, as on older Android. With `ios`, the browser is
   * one on an iPhone. Returns that `requestPermission`, to check how it was
   * called.
   */
  function addTiltSensor({
    permission,
    ios = false,
  }: { permission?: "granted" | "denied"; ios?: boolean } = {}) {
    // Only iOS browsers know this property.
    vi.stubGlobal("CSS", {
      supports: (property: string) =>
        ios && property === "-webkit-touch-callout",
    });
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

  /** Takes away `DeviceMotionEvent`, as a browser with no Tilt readings. */
  function removeTiltSensor() {
    vi.stubGlobal("DeviceMotionEvent", undefined);
  }

  /**
   * Sends one Tilt reading: the phone's `accelerationIncludingGravity`, in
   * m/s² along its own axes (x to its right, y to its top, z out of its
   * screen). Lying flat, screen up, it reads `{ x: 0, y: 0, z: 9.81 }`;
   * standing upright, `{ x: 0, y: 9.81, z: 0 }`.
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

  /** Turns the screen to `angle` degrees, as `screen.orientation.angle`. */
  function rotateScreen(angle: 0 | 90 | 180 | 270) {
    vi.stubGlobal("screen", { orientation: { angle } });
  }

  /** How many listeners of `type` are on the document and window. */
  function listening(type: string) {
    return listeners.get(type) ?? 0;
  }

  /** What is still running: queued frames, live observers and listeners. */
  function leftRunning() {
    return {
      frames: frames.size,
      resizeObservers: [...resizeObservers].filter((o) => o.watching.size)
        .length,
      intersectionObservers: [...intersectionObservers].filter(
        (o) => o.watching.size,
      ).length,
      listeners: [...listeners.values()].reduce((sum, n) => sum + n, 0),
    };
  }

  /** Hides or shows the tab. */
  function setTabHidden(hidden: boolean) {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => (hidden ? "hidden" : "visible"),
    });
    act(() => document.dispatchEvent(new Event("visibilitychange")));
  }

  return {
    frame,
    layout,
    scalePage,
    resize,
    scroll,
    preferReducedMotion,
    setPointer,
    leftRunning,
    setTabHidden,
    sessionStorage,
    localStorage,
    breakSessionStorage,
    addTiltSensor,
    removeTiltSensor,
    tilt,
    rotateScreen,
    listening,
    frameQueued: () => frames.size > 0,
    /** How many mutation observers are observing. */
    mutationObservers: () => mutationObservers.size,
  };
}

/**
 * A browser's `Storage`, kept in memory. While `broken`, every use throws,
 * as a browser's does when the visitor blocks storage.
 */
class FakeStorage implements Storage {
  broken = false;
  private items = new Map<string, string>();
  private check() {
    if (this.broken) throw new DOMException("Blocked", "SecurityError");
  }
  get length() {
    this.check();
    return this.items.size;
  }
  key(index: number) {
    this.check();
    return [...this.items.keys()][index] ?? null;
  }
  getItem(key: string) {
    this.check();
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.check();
    this.items.set(key, String(value));
  }
  removeItem(key: string) {
    this.check();
    this.items.delete(key);
  }
  clear() {
    this.check();
    this.items.clear();
  }
}

// The latest fake browser's frame, and what the test has rendered.
let runFrame: ((ms?: number) => void) | undefined;
let root: Root | undefined;

/** Renders `ui` into a fresh container on the page. */
export function mount(ui: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  act(() => {
    root = createRoot(container);
    root.render(ui);
  });
}

/** Renders `ui` again in place of what was mounted. */
export function rerender(ui: ReactNode) {
  act(() => root!.render(ui));
}

/**
 * Renders `ui` again and waits for mutation observers, whose callbacks run
 * as a microtask, as adoption's does when children are added or removed.
 */
export async function rerenderAndObserve(ui: ReactNode) {
  await act(async () => root!.render(ui));
}

/** Unmounts what was mounted, if anything still is. */
export function unmount() {
  act(() => root?.unmount());
  root = undefined;
}

/** Runs `count` animation frames, a 60th of a second apart. */
export function frames(count: number) {
  for (let i = 0; i < count; i++) runFrame!();
}

/** The element matching `selector`, which the test expects to be there. */
export const element = (selector: string) =>
  document.querySelector<HTMLElement>(selector)!;

afterEach(clearPage);

/**
 * Unmounts what was rendered and undoes every fake. Worlds can be registered
 * by name for the whole page, and the Tilt store is the page's own, so
 * nothing one page mounted or turned on is left for the next.
 */
function clearPage() {
  unmount();
  resetTilt();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => "visible",
  });
}

/**
 * What the element's own `transform`, `rotate` and `scale` do to a point on
 * the page, given the element's layout box, `box`. A browser's box on screen
 * includes them, applied as CSS does: `rotate`, then `scale`, then
 * `transform`, innermost last. Its `transform` is
 * computed as a browser does (see `resolveTransform`), `matrix()` or
 * `matrix3d()`, whose 2D part is used. A test writes `rotate` in degrees and
 * `scale` as one or two numbers. Its `transform-origin` is the centre unless
 * a test writes one in px.
 */
function transformOf(
  element: HTMLElement,
  box: Box,
): (point: { x: number; y: number }) => { x: number; y: number } {
  const style = getComputedStyle(element);
  const values = /^matrix(?:3d)?\((.*)\)$/
    .exec(style.transform)?.[1]
    ?.split(",")
    .map(Number);
  const own = !values
    ? [1, 0, 0, 1, 0, 0]
    : values.length === 16
      ? [
          values[0]!,
          values[1]!,
          values[4]!,
          values[5]!,
          values[12]!,
          values[13]!,
        ]
      : values;
  const turn = style.rotate.endsWith("deg")
    ? (parseFloat(style.rotate) * Math.PI) / 180
    : 0;
  const [sx = 1, sy = sx] =
    style.scale && style.scale !== "none"
      ? style.scale.split(" ").map(Number)
      : [];
  const rotated = [
    Math.cos(turn),
    Math.sin(turn),
    -Math.sin(turn),
    Math.cos(turn),
    0,
    0,
  ];
  const [a, b, c, d, e, f] = times(
    times(rotated, [sx, 0, 0, sy, 0, 0]),
    own,
  ) as [number, number, number, number, number, number];
  const [ox = box.width / 2, oy = box.height / 2] = style.transformOrigin
    .split(" ")
    .map((part) => (part.endsWith("px") ? parseFloat(part) : undefined));
  const originX = box.x + ox;
  const originY = box.y + oy;
  return ({ x, y }) => ({
    x: originX + a * (x - originX) + c * (y - originY) + e,
    y: originY + b * (x - originX) + d * (y - originY) + f,
  });
}

/**
 * A `transform` as a browser computes it: `none`, a single `matrix()` or
 * `matrix3d()` as written, or a list of `matrix()`, `translate()`,
 * `translateX()`, `translateY()` and `scale()` as one `matrix()`, with
 * percentages of `box`. A list with any other function is left as written.
 */
function resolveTransform(value: string, box: Box): string {
  if (value === "" || value === "none") return "none";
  if (/^matrix(3d)?\([^)]*\)$/.test(value)) return value;
  const length = (part: string, size: number) =>
    part.endsWith("%") ? (parseFloat(part) / 100) * size : parseFloat(part);
  let matrix = [1, 0, 0, 1, 0, 0];
  for (const [, name, list = ""] of value.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const args = list.split(",").map((part) => part.trim());
    const [first = "0", second] = args;
    const step =
      name === "matrix"
        ? args.map(Number)
        : name === "translate"
          ? [
              1,
              0,
              0,
              1,
              length(first, box.width),
              length(second ?? "0", box.height),
            ]
          : name === "translateX"
            ? [1, 0, 0, 1, length(first, box.width), 0]
            : name === "translateY"
              ? [1, 0, 0, 1, 0, length(first, box.height)]
              : name === "scale"
                ? [Number(first), 0, 0, Number(second ?? first), 0, 0]
                : undefined;
    // Anything else is left as written, which reads as no transform.
    if (!step) return value;
    matrix = times(matrix, step);
  }
  return `matrix(${matrix.join(", ")})`;
}

/** The 2D matrix `p` then `q`, as CSS composes `p q`: `q` applies first. */
function times(p: number[], q: number[]): number[] {
  const [pa = 1, pb = 0, pc = 0, pd = 1, pe = 0, pf = 0] = p;
  const [qa = 1, qb = 0, qc = 0, qd = 1, qe = 0, qf = 0] = q;
  return [
    pa * qa + pc * qb,
    pb * qa + pd * qb,
    pa * qc + pc * qd,
    pb * qc + pd * qd,
    pa * qe + pc * qf + pe,
    pb * qe + pd * qf + pf,
  ];
}

/** Where an element has been moved to by `translate`, in px. */
export function translation(element: Element | null): {
  x: number;
  y: number;
} {
  const value = (element as HTMLElement | null)?.style.translate ?? "";
  const [x = 0, y = 0] = (value || "0px 0px")
    .split(" ")
    .map((part) => parseFloat(part));
  return { x, y };
}
