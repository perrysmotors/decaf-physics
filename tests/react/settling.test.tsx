// @vitest-environment jsdom
import {
  Attractor,
  getWorld,
  Particle,
  World,
  type ParticleProps,
  type WorldProps,
} from "decaf-physics/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeBrowser, translation } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;
let root: Root | undefined;

beforeEach(() => {
  browser = fakeBrowser();
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
  browser.layout("#b", { x: 100, y: 140, width: 20, height: 20 });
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

// One second of frames is plenty for a World with nothing moving to settle.
const SETTLE = 60;

test("a World with nothing moving settles after about half a second and asks for no more frames", () => {
  const onSettle = vi.fn();
  mount(
    <World data-world onSettle={onSettle}>
      <Particle id="a">a</Particle>
    </World>,
  );

  frames(20);
  expect(browser.frameQueued()).toBe(true);
  expect(onSettle).not.toHaveBeenCalled();

  frames(20);
  expect(browser.frameQueued()).toBe(false);
  expect(onSettle).toHaveBeenCalledTimes(1);

  frames(SETTLE);
  expect(onSettle).toHaveBeenCalledTimes(1);
});

test("a World settles once its particles come to rest", () => {
  const onSettle = vi.fn();
  mount(
    <World data-world onSettle={onSettle} gravity={{ x: 0, y: 1000 }}>
      <Particle id="a">a</Particle>
    </World>,
  );

  frames(30);
  expect(onSettle).not.toHaveBeenCalled();

  // Fallen and resting on the floor.
  frames(300);
  expect(onSettle).toHaveBeenCalledTimes(1);
  expect(browser.frameQueued()).toBe(false);
  const box = element("#a")!.getBoundingClientRect();
  expect(box.y + box.height).toBeCloseTo(300, 0);
});

describe("a settled World wakes", () => {
  const onSettle = vi.fn();
  const onWake = vi.fn();
  beforeEach(() => {
    onSettle.mockReset();
    onWake.mockReset();
  });

  const scene = (
    world: WorldProps = {},
    a: ParticleProps = {},
    more?: ReactNode,
  ) => (
    <World data-world onSettle={onSettle} onWake={onWake} {...world}>
      <Particle id="a" {...a}>
        a
      </Particle>
      {more}
    </World>
  );

  test.each<[string, () => void]>([
    [
      "when a World prop changes",
      () => rerender(scene({ gravity: { x: 0, y: 1000 } })),
    ],
    ["when a Particle option changes", () => rerender(scene({}, { mass: 2 }))],
    [
      "when a particle attaches",
      () => rerender(scene({}, {}, <Particle id="b">b</Particle>)),
    ],
    [
      "when the World resizes",
      () =>
        browser.resize("[data-world]", {
          x: 0,
          y: 0,
          width: 600,
          height: 300,
        }),
    ],
  ])("%s", (_, input) => {
    mount(scene());
    frames(SETTLE);
    expect(browser.frameQueued()).toBe(false);
    expect(onSettle).toHaveBeenCalledTimes(1);

    input();

    expect(browser.frameQueued()).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
    // Awake, then settled again once nothing more happens.
    frames(SETTLE * 10);
    expect(onSettle).toHaveBeenCalledTimes(2);
    expect(browser.frameQueued()).toBe(false);
  });
});

test("waking a World that is awake reports nothing", () => {
  const onWake = vi.fn();
  const scene = (down: number) => (
    <World data-world onWake={onWake} gravity={{ x: 0, y: down }}>
      <Particle id="a">a</Particle>
    </World>
  );
  mount(scene(1000));
  frames(5);
  rerender(scene(500));
  frames(5);
  expect(onWake).not.toHaveBeenCalled();
});

test("after sleeping, a World picks up without jumping", () => {
  const scene = (down: number) => (
    <World data-world edges="none" gravity={{ x: 0, y: down }}>
      <Particle id="a">a</Particle>
    </World>
  );
  mount(scene(0));
  frames(SETTLE);
  expect(browser.frameQueued()).toBe(false);

  rerender(scene(1000));
  browser.frame(60_000);
  expect(translation(element("#a")).y).toBeLessThan(5);
});

test("a World with a wandering particle never settles", () => {
  const onSettle = vi.fn();
  mount(
    <World data-world onSettle={onSettle}>
      <Particle id="a" wander={0.001}>
        a
      </Particle>
    </World>,
  );

  frames(SETTLE * 5);
  expect(browser.frameQueued()).toBe(true);
  expect(onSettle).not.toHaveBeenCalled();
});

test("picking up a particle wakes the World, which stays awake until it is let go", () => {
  const onSettle = vi.fn();
  const onWake = vi.fn();
  mount(
    <World data-world onSettle={onSettle} onWake={onWake}>
      <Particle id="a" draggable>
        a
      </Particle>
    </World>,
  );
  frames(SETTLE);
  expect(onSettle).toHaveBeenCalledTimes(1);

  const press = (type: string) =>
    act(() => {
      element("#a")!.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          clientX: 200,
          clientY: 150,
          pointerId: 1,
          isPrimary: true,
          button: 0,
        }),
      );
    });

  press("pointerdown");
  expect(onWake).toHaveBeenCalledTimes(1);
  // Held still: nothing moves, but the World does not settle under the pointer.
  frames(SETTLE * 3);
  expect(browser.frameQueued()).toBe(true);
  expect(onSettle).toHaveBeenCalledTimes(1);

  press("pointerup");
  frames(SETTLE * 3);
  expect(onSettle).toHaveBeenCalledTimes(2);
  expect(browser.frameQueued()).toBe(false);
});

test("pointer input wakes a settled World with a pointer force", () => {
  const onWake = vi.fn();
  mount(
    <World data-world pointer="repel" onWake={onWake}>
      <Particle id="a">a</Particle>
    </World>,
  );
  frames(SETTLE);
  expect(browser.frameQueued()).toBe(false);

  act(() => {
    window.dispatchEvent(
      new PointerEvent("pointermove", {
        clientX: 210,
        clientY: 150,
        pointerType: "mouse",
      }),
    );
  });

  expect(onWake).toHaveBeenCalledTimes(1);
  expect(browser.frameQueued()).toBe(true);
});

test("a moving Attractor keeps the World awake; once it stops, the World settles", () => {
  const onSettle = vi.fn();
  browser.layout("#target", { x: 295, y: 145, width: 10, height: 10 });
  mount(
    <World data-world onSettle={onSettle}>
      <Particle id="a">a</Particle>
      <Attractor id="target" strength={10} radius={20} />
    </World>,
  );

  // Moved a little every frame, as by a CSS animation, far from the particle.
  for (let i = 0; i < SETTLE * 3; i++) {
    browser.layout("#target", {
      x: 295 + (i % 10),
      y: 145,
      width: 10,
      height: 10,
    });
    browser.frame();
  }
  expect(onSettle).not.toHaveBeenCalled();
  expect(browser.frameQueued()).toBe(true);

  // Standing still, it is no reason to stay awake.
  frames(SETTLE);
  expect(onSettle).toHaveBeenCalledTimes(1);
});

describe("collisions", () => {
  // a and b side by side, centres 25 px apart: with radii of 10 they are not
  // touching. Text in a reflows to 40 px wide, its radius becomes 20, and the
  // two overlap. a is pushed away and stays touching for a few Steps while
  // the overlap is resolved: one contact.
  beforeEach(() => {
    browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
    browser.layout("#b", { x: 215, y: 140, width: 20, height: 20 });
  });
  const reflow = () =>
    browser.resize("#a", { x: 180, y: 140, width: 40, height: 20 });

  test("onCollide fires once per contact, for both particles", () => {
    const onCollideA = vi.fn();
    const onCollideB = vi.fn();
    mount(
      <World data-world>
        <Particle id="a" onCollide={onCollideA}>
          a
        </Particle>
        <Particle id="b" fixed onCollide={onCollideB}>
          b
        </Particle>
      </World>,
    );
    frames(SETTLE);
    expect(onCollideA).not.toHaveBeenCalled();

    reflow();
    frames(SETTLE * 3);
    expect(translation(element("#a")).x).toBeLessThan(-10);
    expect(onCollideA).toHaveBeenCalledTimes(1);
    expect(onCollideB).toHaveBeenCalledTimes(1);
  });

  test("a pair that starts touching again after collisions are turned off and on is reported again", () => {
    // b is fixed just below a, and a falls onto it and stays touching.
    browser.layout("#b", { x: 190, y: 165, width: 20, height: 20 });
    const onCollide = vi.fn();
    const scene = (collisions: boolean) => (
      <World data-world collisions={collisions} gravity={{ x: 0, y: 1000 }}>
        <Particle id="a" onCollide={onCollide}>
          a
        </Particle>
        <Particle id="b" fixed>
          b
        </Particle>
      </World>
    );
    mount(scene(true));
    frames(SETTLE);
    expect(onCollide).toHaveBeenCalledTimes(1);

    // Off while touching: a falls away from b. It is then put back on b.
    rerender(scene(false));
    frames(10);
    const a = getWorld(element("#a")!)!.particles.find((p) => !p.fixed)!;
    a.x = a.px = 200;
    a.y = a.py = 160;

    // On again: they have just started touching.
    rerender(scene(true));
    browser.frame();
    expect(onCollide).toHaveBeenCalledTimes(2);
  });

  test("the latest onCollide is called, and changing it does not wake the World", () => {
    const first = vi.fn();
    const second = vi.fn();
    const onWake = vi.fn();
    const scene = (onCollide: () => void) => (
      <World data-world onWake={onWake}>
        <Particle id="a" onCollide={onCollide}>
          a
        </Particle>
        <Particle id="b" fixed>
          b
        </Particle>
      </World>
    );
    mount(scene(first));
    frames(SETTLE);
    expect(browser.frameQueued()).toBe(false);

    rerender(scene(second));
    expect(browser.frameQueued()).toBe(false);
    expect(onWake).not.toHaveBeenCalled();

    reflow();
    frames(SETTLE);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  test("no frame, collision, settle or wake re-renders anything", () => {
    let renders = 0;
    function Counted() {
      renders++;
      return <span>a</span>;
    }
    const onCollide = vi.fn();
    const onSettle = vi.fn();
    const onWake = vi.fn();
    mount(
      <World data-world onSettle={onSettle} onWake={onWake}>
        <Particle id="a" onCollide={onCollide}>
          <Counted />
        </Particle>
        <Particle id="b" fixed>
          b
        </Particle>
      </World>,
    );
    const afterMount = renders;

    frames(SETTLE);
    reflow();
    frames(SETTLE * 10);

    expect(onCollide).toHaveBeenCalledTimes(1);
    expect(onSettle).toHaveBeenCalledTimes(2);
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(renders).toBe(afterMount);
  });
});
