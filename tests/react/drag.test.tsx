// @vitest-environment jsdom
import { Particle, World } from "decaf-physics/react";
import { act, StrictMode, type ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import {
  element,
  fakeBrowser,
  mount,
  rerender,
  translation,
  unmount,
} from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  // A 400 × 300 World at the top-left of the page, with one 20 × 20 element
  // centred on (200, 150).
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
});

/** Sends a pointer event of `type` at viewport point (x, y) to `target`. */
function pointer(
  target: EventTarget,
  type: string,
  x: number,
  y: number,
  pointerType = "mouse",
) {
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        pointerId: 1,
        pointerType,
        isPrimary: true,
        button: type === "pointermove" ? -1 : 0,
      }),
    );
  });
}

const draggable = (props: { fixed?: boolean } = {}) => (
  <World data-world gravity={{ x: 0, y: 1000 }}>
    <Particle id="a" draggable {...props}>
      <a href="#somewhere">a</a>
    </Particle>
  </World>
);

test("a held particle follows the pointer exactly, and falls once released", () => {
  mount(draggable());
  browser.frame();

  pointer(element("#a"), "pointerdown", 200, 150);
  for (const [x, y] of [
    [210, 140],
    [230, 120],
    [250, 100],
  ] as const) {
    pointer(element("#a"), "pointermove", x, y);
    browser.frame();
  }
  // Held still for a while: gravity does not pull it off the pointer.
  for (let i = 0; i < 10; i++) browser.frame();
  expect(translation(element("#a"))).toEqual({ x: 50, y: -50 });

  pointer(element("#a"), "pointerup", 250, 100);
  for (let i = 0; i < 10; i++) browser.frame();
  const released = translation(element("#a"));
  // Dropped where it was held, so it falls straight down.
  expect(released.x).toBeCloseTo(50, 5);
  expect(released.y).toBeGreaterThan(-45);
});

test("in a still World a draggable particle is not picked up", () => {
  mount(
    <World data-world still>
      <Particle id="a" draggable>
        a
      </Particle>
    </World>,
  );

  pointer(element("#a"), "pointerdown", 200, 150);

  expect(browser.leftRunning().listeners).toBe(0);
});

test.each([
  ["", (ui: ReactNode) => ui],
  [" under StrictMode", (ui: ReactNode) => <StrictMode>{ui}</StrictMode>],
])("unmounting mid-drag removes the drag listeners%s", (_, wrap) => {
  mount(wrap(draggable()));
  browser.frame();
  const before = browser.leftRunning().listeners;

  pointer(element("#a"), "pointerdown", 200, 150);
  expect(browser.leftRunning().listeners).toBeGreaterThan(before);

  unmount();
  expect(browser.leftRunning().listeners).toBe(0);
});

test("a held particle pushes others out of its way", () => {
  browser.layout("#b", { x: 260, y: 140, width: 20, height: 20 });
  mount(
    <World data-world>
      <Particle id="a" draggable>
        a
      </Particle>
      <Particle id="b">b</Particle>
    </World>,
  );
  browser.frame();

  pointer(element("#a"), "pointerdown", 200, 150);
  for (let x = 210; x <= 270; x += 10) {
    pointer(element("#a"), "pointermove", x, 150);
    browser.frame();
  }
  for (let i = 0; i < 10; i++) browser.frame();

  // a is where the pointer is; b has been shoved right, not a held back.
  expect(translation(element("#a")).x).toBe(70);
  expect(translation(element("#b")).x).toBeGreaterThan(5);
});

test("only a draggable particle claims touches; others let the page scroll", () => {
  mount(
    <World data-world>
      <Particle id="a" draggable>
        a
      </Particle>
      <Particle id="b">b</Particle>
    </World>,
  );

  expect(element("#a").style.touchAction).toBe("none");
  expect(element("#b").style.touchAction).toBe("");
});

test("tapping a draggable particle shows no tap highlight on iOS", () => {
  // jsdom drops -webkit- properties, so the call is what can be seen.
  const set = vi.spyOn(CSSStyleDeclaration.prototype, "setProperty");
  mount(draggable());

  expect(set).toHaveBeenCalledWith(
    "-webkit-tap-highlight-color",
    "transparent",
  );
  set.mockRestore();
});

test("a touch drags a particle too", () => {
  mount(draggable());
  browser.frame();

  pointer(element("#a"), "pointerdown", 200, 150, "touch");
  pointer(element("#a"), "pointermove", 230, 120, "touch");
  browser.frame();

  expect(translation(element("#a"))).toEqual({ x: 30, y: -30 });
});

test("a click on the content's link still goes through, but not one ending a drag", () => {
  mount(draggable());
  browser.frame();
  const clicks: boolean[] = [];
  document.addEventListener("click", (event) => {
    clicks.push(event.defaultPrevented);
    event.preventDefault();
  });
  const link = element("#a a");

  // A press and release in place is an ordinary click.
  pointer(link, "pointerdown", 200, 150);
  pointer(link, "pointerup", 200, 150);
  act(() => link.click());

  // A drag ending over the link is not.
  pointer(link, "pointerdown", 200, 150);
  pointer(link, "pointermove", 240, 150);
  browser.frame();
  pointer(link, "pointerup", 240, 150);
  act(() => link.click());

  expect(clicks).toEqual([false]);
});

test("a tap inside a draggable particle ends on what was tapped, but a drag does not", () => {
  mount(draggable());
  browser.frame();
  const particle = element("#a");
  const link = element("#a a");
  // A browser sends a captured pointer's events to the element holding the
  // capture; jsdom has no capture, so the particle's is modelled here.
  let captured: Element | undefined;
  particle.setPointerCapture = () => {
    captured = particle;
  };
  // Whether a press on the link, moved to `moveTo` if given, ends on the
  // link: a tap gesture such as Framer's counts only if it does.
  function endsOnLink(moveTo?: number) {
    captured = undefined;
    pointer(link, "pointerdown", 200, 150);
    if (moveTo !== undefined) {
      pointer(link, "pointermove", moveTo, 150);
      browser.frame();
    }
    const ended = captured ?? link;
    pointer(ended, "pointerup", moveTo ?? 200, 150);
    return link.contains(ended);
  }

  expect(endsOnLink()).toBe(true);
  expect(endsOnLink(240)).toBe(false);
});

test("a drag that leaves the particle's element is followed, and ends wherever it is released", () => {
  mount(
    <World data-world>
      <Particle id="a" draggable>
        a
      </Particle>
    </World>,
  );
  browser.frame();

  pointer(element("#a"), "pointerdown", 200, 150);
  // Off the element from the first move, before the drag takes the pointer.
  for (const x of [202, 260, 300]) {
    pointer(document.body, "pointermove", x, 150);
    browser.frame();
  }
  for (let i = 0; i < 5; i++) browser.frame();
  expect(translation(element("#a"))).toEqual({ x: 100, y: 0 });

  pointer(document.body, "pointerup", 300, 150);
  pointer(document.body, "pointermove", 350, 150);
  for (let i = 0; i < 10; i++) browser.frame();
  // Let go: the pointer no longer moves it.
  expect(translation(element("#a"))).toEqual({ x: 100, y: 0 });
});

test("let go while moving, a particle is thrown in the direction it was moving", () => {
  mount(
    <World data-world>
      <Particle id="a" draggable>
        a
      </Particle>
    </World>,
  );
  browser.frame();

  pointer(element("#a"), "pointerdown", 200, 150);
  for (let x = 205; x <= 240; x += 5) {
    pointer(element("#a"), "pointermove", x, 150);
    browser.frame();
  }
  pointer(element("#a"), "pointerup", 240, 150);
  for (let i = 0; i < 10; i++) browser.frame();

  // Moving 5 px a frame when let go, it carries on to the right.
  expect(translation(element("#a")).x).toBeGreaterThan(60);
  expect(translation(element("#a")).y).toBeCloseTo(0, 5);
});

test("a throw survives a frame that ran two Steps after the last move", () => {
  mount(
    <World data-world>
      <Particle id="a" draggable>
        a
      </Particle>
    </World>,
  );
  browser.frame();

  pointer(element("#a"), "pointerdown", 200, 150);
  for (let x = 210; x <= 240; x += 10) {
    pointer(element("#a"), "pointermove", x, 150);
    // A slow frame: two Steps run, the second with no pointer movement.
    browser.frame(1000 / 30);
  }
  pointer(element("#a"), "pointerup", 240, 150);
  for (let i = 0; i < 10; i++) browser.frame();

  expect(translation(element("#a")).x).toBeGreaterThan(60);
});

test("a particle held still before being let go is not thrown", () => {
  mount(
    <World data-world>
      <Particle id="a" draggable>
        a
      </Particle>
    </World>,
  );
  browser.frame();

  pointer(element("#a"), "pointerdown", 200, 150);
  for (let x = 205; x <= 240; x += 5) {
    pointer(element("#a"), "pointermove", x, 150);
    browser.frame();
  }
  for (let i = 0; i < 5; i++) browser.frame();
  pointer(element("#a"), "pointerup", 240, 150);
  for (let i = 0; i < 10; i++) browser.frame();

  expect(translation(element("#a"))).toEqual({ x: 40, y: 0 });
});

test("a particle that was fixed before it was held stays fixed after", () => {
  mount(draggable({ fixed: true }));
  browser.frame();

  pointer(element("#a"), "pointerdown", 200, 150);
  pointer(element("#a"), "pointermove", 240, 150);
  browser.frame();
  pointer(element("#a"), "pointerup", 240, 150);
  for (let i = 0; i < 10; i++) browser.frame();

  // Left where it was put: neither thrown nor falling.
  expect(translation(element("#a"))).toEqual({ x: 40, y: 0 });
});

test("renaming the World of a held particle lets it go without a throw, and the old World settles", () => {
  browser.layout("[data-calm]", { x: 0, y: 0, width: 400, height: 300 });
  const onSettle = vi.fn();
  const scene = (world: string) => (
    <>
      <World data-world name="hero" onSettle={onSettle} />
      <World data-calm name="calm" />
      <Particle id="a" draggable world={world}>
        a
      </Particle>
    </>
  );
  mount(scene("hero"));
  browser.frame();

  pointer(element("#a"), "pointerdown", 200, 150);
  for (let x = 205; x <= 240; x += 5) {
    pointer(element("#a"), "pointermove", x, 150);
    browser.frame();
  }
  rerender(scene("calm"));
  for (let i = 0; i < 60; i++) browser.frame();

  // At its Home in the new World, not thrown on from where it was held.
  expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });
  expect(onSettle).toHaveBeenCalled();
  // Still draggable there.
  pointer(element("#a"), "pointerdown", 200, 150);
  pointer(element("#a"), "pointermove", 230, 150);
  browser.frame();
  expect(translation(element("#a"))).toEqual({ x: 30, y: 0 });
});

test("a World stopping and starting again lets a held particle go without a throw", () => {
  const scene = (still: boolean) => (
    <World data-world still={still}>
      <Particle id="a" draggable>
        a
      </Particle>
    </World>
  );
  mount(scene(false));
  browser.frame();

  pointer(element("#a"), "pointerdown", 200, 150);
  for (let x = 205; x <= 240; x += 5) {
    pointer(element("#a"), "pointermove", x, 150);
    browser.frame();
  }
  rerender(scene(true));
  rerender(scene(false));
  browser.frame();
  const letGo = translation(element("#a"));
  // Dragging on: the hold has ended, so the pointer no longer moves it.
  for (let x = 245; x <= 280; x += 5) {
    pointer(element("#a"), "pointermove", x, 150);
    browser.frame();
  }
  pointer(element("#a"), "pointerup", 280, 150);
  for (let i = 0; i < 60; i++) browser.frame();

  // Not thrown: it stays where it was let go.
  const after = translation(element("#a"));
  expect(Math.abs(after.x - letGo.x)).toBeLessThan(1);
  expect(Math.abs(after.y - letGo.y)).toBeLessThan(1);
  // And it can be picked up and dragged again.
  pointer(element("#a"), "pointerdown", 200 + after.x, 150 + after.y);
  pointer(element("#a"), "pointermove", 230 + after.x, 150 + after.y);
  browser.frame();
  expect(translation(element("#a")).x).toBeCloseTo(after.x + 30, 5);
});
