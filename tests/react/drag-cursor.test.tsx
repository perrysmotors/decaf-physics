// @vitest-environment jsdom
// A Draggable particle that can be picked up shows the open hand, and the
// closed hand while held, wherever no cursor was chosen for it. jsdom
// computes `cursor` from stylesheets and inherits it from ancestors, as a
// browser does, so a designer's choice is tested here in full.
import { Emitter, Particle, World } from "decaf-physics/react";
import { act } from "react";
import { beforeEach, expect, test } from "vitest";
import { element, fakeBrowser, mount, rerender, unmount } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  // Stylesheets added by earlier tests, and Framer's class on `<body>`.
  document.head.querySelectorAll("style").forEach((sheet) => sheet.remove());
  document.body.className = "";
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
});

/** Sends a primary mouse pointer event of `type` to `target`. */
function pointer(target: EventTarget, type: string) {
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: 200,
        clientY: 150,
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
        button: type === "pointermove" ? -1 : 0,
      }),
    );
  });
}

/** Adds a stylesheet to the page. */
function style(css: string) {
  const sheet = document.createElement("style");
  sheet.textContent = css;
  document.head.append(sheet);
}

const cursor = (selector: string) => element(selector).style.cursor;

test("a Draggable particle shows grab, and grabbing from press to release", () => {
  mount(
    <World data-world>
      <Particle id="a" draggable />
    </World>,
  );
  expect(cursor("#a")).toBe("grab");

  pointer(element("#a"), "pointerdown");
  expect(cursor("#a")).toBe("grabbing");
  pointer(element("#a"), "pointermove");
  expect(cursor("#a")).toBe("grabbing");
  pointer(element("#a"), "pointerup");
  expect(cursor("#a")).toBe("grab");
});

test("a particle that is not Draggable gets no cursor of ours", () => {
  mount(
    <World data-world>
      <Particle id="a" />
    </World>,
  );
  expect(cursor("#a")).toBe("");
});

test("a particle in a still World shows no grab, until the World runs", () => {
  const ui = (still: boolean) => (
    <World data-world still={still}>
      <Particle id="a" draggable />
    </World>
  );
  mount(ui(true));
  expect(cursor("#a")).toBe("");

  rerender(ui(false));
  expect(cursor("#a")).toBe("grab");
  rerender(ui(true));
  expect(cursor("#a")).toBe("");
});

test("a cursor from a stylesheet is kept, also while held", () => {
  style(".chosen { cursor: pointer }");
  mount(
    <World data-world>
      <Particle id="a" className="chosen" draggable />
    </World>,
  );
  expect(cursor("#a")).toBe("");

  pointer(element("#a"), "pointerdown");
  expect(cursor("#a")).toBe("");
  expect(getComputedStyle(element("#a")).cursor).toBe("pointer");
});

test("an inline cursor is kept", () => {
  mount(
    <World data-world>
      <Particle id="a" style={{ cursor: "crosshair" }} draggable />
    </World>,
  );
  pointer(element("#a"), "pointerdown");
  expect(cursor("#a")).toBe("crosshair");
});

test("a cursor of none chosen for the element is kept", () => {
  style("#a { cursor: none }");
  mount(
    <World data-world>
      <Particle id="a" draggable />
    </World>,
  );
  expect(getComputedStyle(element("#a")).cursor).toBe("none");
});

test("a cursor on an ancestor is kept", () => {
  mount(
    <World data-world style={{ cursor: "help" }}>
      <Particle id="a" draggable />
    </World>,
  );
  expect(cursor("#a")).toBe("");
  expect(getComputedStyle(element("#a")).cursor).toBe("help");
});

test("Framer's class for a replacing custom cursor is not taken as a choice, and stays on", () => {
  style("body.framer-cursor-none * { cursor: none !important }");
  document.body.classList.add("framer-cursor-none");
  mount(
    <World data-world>
      <Particle id="a" draggable />
    </World>,
  );
  expect(cursor("#a")).toBe("grab");
  expect(document.body.classList).toContain("framer-cursor-none");
});

test("turning Draggable off puts the element's inline cursor back; so does unmounting", () => {
  const ui = (draggable: boolean) => (
    <World data-world>
      <Particle id="a" style={{ cursor: "auto" }} draggable={draggable} />
    </World>
  );
  mount(ui(true));
  expect(cursor("#a")).toBe("grab");
  rerender(ui(false));
  expect(cursor("#a")).toBe("auto");

  rerender(ui(true));
  const a = element("#a");
  expect(a.style.cursor).toBe("grab");
  unmount();
  expect(a.style.cursor).toBe("auto");
});

test("a layer adopted with Draggable on shows grab", () => {
  mount(
    <World data-world adopt={{ draggable: true }}>
      <div id="a" />
    </World>,
  );
  expect(cursor("#a")).toBe("grab");
});

test("Emitted particles with Draggable on show grab, unless the Emitter has a cursor", () => {
  browser.layout("[data-emitter]", { x: 100, y: 50, width: 200, height: 200 });
  const circles = () =>
    [...document.querySelectorAll<HTMLElement>("[data-emitter] *")].filter(
      (circle) => circle.style.borderRadius === "50%",
    );
  const ui = (chosen?: string) => (
    <World data-world>
      <Emitter data-emitter count={3} draggable style={{ cursor: chosen }} />
    </World>
  );
  mount(ui());
  expect(circles().map(({ style }) => style.cursor)).toEqual([
    "grab",
    "grab",
    "grab",
  ]);

  unmount();
  mount(ui("pointer"));
  expect(circles().map(({ style }) => style.cursor)).toEqual(["", "", ""]);
});

// Safari computes `auto` for a link and shows its hand anyway, where Chrome,
// Firefox and jsdom compute `pointer`. The stylesheet makes jsdom compute it
// as Safari does.
test("an adopted link, or a particle inside one, keeps the link's cursor, even computed as auto", () => {
  style("a { cursor: auto }");
  mount(
    <World data-world adopt={{ draggable: true }}>
      <a id="a" href="#somewhere">
        a
      </a>
      <a href="#elsewhere">
        <Particle id="b" draggable />
      </a>
    </World>,
  );
  expect(cursor("#a")).toBe("");
  expect(cursor("#b")).toBe("");
});
