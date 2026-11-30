// A page for the Framer tests to render on. jsdom does no layout and lacks
// the observers a World uses, so this stands in for both: no-op observers
// and animation frames, and layout boxes given by CSS selector, or by an
// element's inline absolute position inside its parent, as offset sizes and
// as boxes on screen, unscaled. It stands apart from
// `tests/react/`, as the Framer folder is a consumer of the package of its
// own.

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, vi } from "vitest";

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

/** A fresh, empty page, with nothing laid out. */
export function fakePage() {
  clearPage();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("ResizeObserver", Unobserved);
  vi.stubGlobal("IntersectionObserver", Unobserved);
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});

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

afterEach(clearPage);

function clearPage() {
  act(() => root?.unmount());
  root = undefined;
  boxes.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
}
