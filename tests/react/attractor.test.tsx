// @vitest-environment jsdom
import { Attractor, getWorld, Particle, World } from "decaf-physics/react";
import { StrictMode, type ReactNode } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  element,
  fakeBrowser,
  frames,
  mount,
  rerender,
  translation,
  unmount,
} from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  // A 400 × 300 World with a 20 × 20 element centred at (200, 150), and an
  // Attractor whose 10 × 10 element is centred 100 px to its right.
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
  browser.layout("#target", { x: 295, y: 145, width: 10, height: 10 });
});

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

test("a World adopting its children leaves an Attractor alone", () => {
  mount(
    <World data-world adopt>
      <div id="a">a</div>
      <Attractor id="target" strength={2000} radius={200} />
    </World>,
  );
  frames(10);

  expect(getWorld(element("[data-world]")!)!.particles).toHaveLength(1);
  expect(translation(element("#a")).x).toBeGreaterThan(1);
  expect((element("#target") as HTMLElement).style.translate).toBe("");
});

test("a World adopting its children leaves a child holding an Attractor alone", () => {
  // As Framer renders a code component instance: inside a container of its own.
  mount(
    <World data-world adopt>
      <div id="a">a</div>
      <div id="holder">
        <Attractor id="target" strength={2000} radius={200} />
      </div>
    </World>,
  );
  frames(10);

  expect(getWorld(element("[data-world]")!)!.particles).toHaveLength(1);
  expect(translation(element("#a")).x).toBeGreaterThan(1);
  expect((element("#holder") as HTMLElement).style.translate).toBe("");
});

describe("outside its World", () => {
  test.each([
    ["", (ui: ReactNode) => ui],
    [" under StrictMode", (ui: ReactNode) => <StrictMode>{ui}</StrictMode>],
  ])("an Attractor finds its World by name%s", (_, wrap) => {
    // Rendered first, so it asks for the World before the World starts.
    mount(
      wrap(
        <>
          <Attractor id="target" world="hero" strength={2000} radius={200} />
          <World data-world name="hero">
            <Particle id="a">a</Particle>
          </World>
        </>,
      ),
    );
    frames(10);

    expect(translation(element("#a")).x).toBeGreaterThan(1);
  });

  test("a Particle joins a World by name", () => {
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    mount(
      <>
        <World data-world name="hero" gravity={{ x: 0, y: 1000 }} />
        <Particle id="b" world="hero">
          b
        </Particle>
      </>,
    );
    frames(10);

    expect(translation(element("#b")).y).toBeGreaterThan(5);
    expect(getWorld("hero")!.particles).toHaveLength(1);
  });

  test("a Particle joined by name moves to the World with its new name, arriving at its Home", () => {
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    browser.layout("[data-calm]", { x: 0, y: 0, width: 400, height: 300 });
    const scene = (world: string) => (
      <>
        <World data-world name="hero" gravity={{ x: 0, y: 1000 }} />
        <World data-calm name="calm" />
        <Particle id="b" world={world}>
          b
        </Particle>
      </>
    );
    mount(scene("hero"));
    frames(10);
    expect(translation(element("#b")).y).toBeGreaterThan(5);

    rerender(scene("calm"));
    frames(10);

    expect(getWorld("hero")!.particles).toHaveLength(0);
    expect(getWorld("calm")!.particles).toHaveLength(1);
    // Placed at its Home, with no speed carried over from the falling.
    expect(translation(element("#b"))).toEqual({ x: 0, y: 0 });
  });

  test("with two Worlds of one name, a Particle joined by it is in the first only, and moves to the second at its Home when the first goes", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    browser.layout("[data-second]", { x: 0, y: 0, width: 400, height: 300 });
    const scene = (both: boolean) => (
      <>
        {both && <World data-world name="hero" gravity={{ x: 0, y: 1000 }} />}
        <World data-second name="hero" gravity={{ x: 0, y: 1000 }} />
        <Particle id="b" world="hero">
          b
        </Particle>
      </>
    );
    mount(scene(true));
    const first = getWorld(element("[data-world]")!)!;
    const second = getWorld(element("[data-second]")!)!;
    frames(10);

    expect(first.particles).toHaveLength(1);
    expect(second.particles).toHaveLength(0);
    expect(getWorld("hero")).toBe(first);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(translation(element("#b")).y).toBeGreaterThan(5);

    rerender(scene(false));

    expect(second.particles).toHaveLength(1);
    expect(getWorld("hero")).toBe(second);
    expect(translation(element("#b"))).toEqual({ x: 0, y: 0 });
    warn.mockRestore();
  });

  test("a Particle joined by name is drawn where its particle is after the page moves its World without resizing anything", () => {
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    mount(
      <>
        <World data-world name="hero" />
        <Particle id="b" world="hero">
          b
        </Particle>
      </>,
    );
    frames(120);
    const world = getWorld("hero")!;
    expect(world.particles[0]!.y).toBeCloseTo(50, 5);

    // Something above the World grows, pushing it 100 px down the page; the
    // Particle, elsewhere on the page, stays put. Neither changes size.
    browser.layout("[data-world]", { x: 0, y: 100, width: 400, height: 300 });
    frames(2);

    // The particle stays where it was in the World, and is drawn there.
    expect(world.particles[0]!.y).toBeCloseTo(50, 5);
    expect(translation(element("#b"))).toEqual({ x: 0, y: 100 });
  });

  test("a Particle joined by name stays where it is in the World when its World resizes and moves at once", () => {
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    mount(
      <>
        <World data-world name="hero" />
        <Particle id="b" world="hero">
          b
        </Particle>
      </>,
    );
    frames(120);
    const world = getWorld("hero")!;

    // The World grows and is pushed 100 px down the page in one change.
    browser.resize("[data-world]", { x: 0, y: 100, width: 400, height: 400 });
    frames(2);

    expect(world.particles[0]!.y).toBeCloseTo(50, 5);
    expect(translation(element("#b"))).toEqual({ x: 0, y: 100 });
  });

  test("a Particle whose World name is cleared leaves its World, back in its layout position", () => {
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    const scene = (world?: string) => (
      <>
        <World data-world name="hero" gravity={{ x: 0, y: 1000 }} />
        <Particle id="b" world={world}>
          b
        </Particle>
      </>
    );
    mount(scene("hero"));
    frames(10);
    expect(translation(element("#b")).y).toBeGreaterThan(5);

    // As Framer sends a World control left empty.
    rerender(scene(undefined));
    frames(10);

    expect(getWorld("hero")!.particles).toHaveLength(0);
    expect(element("#b").style.translate).toBe("");
  });

  test("an Attractor joined by name moves its pull to the World with its new name", () => {
    browser.layout("[data-calm]", { x: 0, y: 0, width: 400, height: 300 });
    browser.layout("#c", { x: 190, y: 140, width: 20, height: 20 });
    const scene = (world: string) => (
      <>
        <Attractor id="target" world={world} strength={2000} radius={200} />
        <World data-world name="hero">
          <Particle id="a">a</Particle>
        </World>
        <World data-calm name="calm">
          <Particle id="c">c</Particle>
        </World>
      </>
    );
    mount(scene("hero"));
    const forces = getWorld("calm")!.forces.length;
    frames(10);
    expect(translation(element("#c"))).toEqual({ x: 0, y: 0 });

    rerender(scene("calm"));
    frames(10);

    expect(getWorld("hero")!.forces).toHaveLength(forces);
    expect(getWorld("calm")!.forces).toHaveLength(forces + 1);
    expect(translation(element("#c")).x).toBeGreaterThan(1);
  });

  test("an ancestor World element still wins once the name changes", () => {
    const scene = (world: string) => (
      <>
        <World name="elsewhere" />
        <World name="other" />
        <World data-world>
          <Particle id="a" world={world}>
            a
          </Particle>
        </World>
      </>
    );
    mount(scene("elsewhere"));

    rerender(scene("other"));

    expect(getWorld(element("#a")!)!.particles).toHaveLength(1);
    expect(getWorld("elsewhere")!.particles).toHaveLength(0);
    expect(getWorld("other")!.particles).toHaveLength(0);
  });

  test("an ancestor World element wins over a name", () => {
    mount(
      <>
        <World name="elsewhere" />
        <World data-world>
          <Particle id="a" world="elsewhere">
            a
          </Particle>
        </World>
      </>,
    );

    expect(getWorld(element("#a")!)!.particles).toHaveLength(1);
    expect(getWorld("elsewhere")!.particles).toHaveLength(0);
  });
});

test("getWorld finds the engine World by element or by name", () => {
  mount(
    <World data-world name="hero">
      <Particle id="a">a</Particle>
    </World>,
  );

  const byName = getWorld("hero");
  expect(byName?.particles).toHaveLength(1);
  expect(getWorld(element("[data-world]")!)).toBe(byName);
  expect(getWorld(element("#a")!)).toBe(byName);
  expect(getWorld("nowhere")).toBeUndefined();

  unmount();
  expect(getWorld("hero")).toBeUndefined();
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

describe("a settled World with an Attractor", () => {
  // Plenty of frames for a World with nothing moving to settle.
  const SETTLE = 60;
  // Out of the particle's reach where it starts: a is 100 px away.
  const scene = (
    events: { onSettle?: () => void; onWake?: () => void } = {},
  ) => (
    <World data-world {...events}>
      <Particle id="a">a</Particle>
      <Attractor id="target" strength={2000} radius={50} />
    </World>
  );
  const moveTarget = (x: number) =>
    browser.layout("#target", { x, y: 145, width: 10, height: 10 });

  test("wakes when the Attractor's element starts moving, and the pull follows it", () => {
    const onSettle = vi.fn();
    const onWake = vi.fn();
    mount(scene({ onSettle, onWake }));
    frames(SETTLE);
    expect(onSettle).toHaveBeenCalledTimes(1);

    // Dragged, or started looping, next to the particle.
    moveTarget(225);
    frames(30);

    expect(onWake).toHaveBeenCalledTimes(1);
    expect(translation(element("#a")).x).toBeGreaterThan(1);
  });

  test("while settled and the Attractor stands still, it runs no Steps and writes no styles", () => {
    const onSettle = vi.fn();
    mount(scene({ onSettle }));
    frames(SETTLE);
    expect(onSettle).toHaveBeenCalledTimes(1);

    let steps = 0;
    getWorld(element("[data-world]")!)!.forces.push(() => steps++);
    const style = (element("#a") as HTMLElement).style.cssText;
    frames(SETTLE);

    expect(steps).toBe(0);
    expect((element("#a") as HTMLElement).style.cssText).toBe(style);
  });

  test("it watches nothing while the World is offscreen or the tab is hidden", () => {
    mount(scene());
    frames(SETTLE);

    browser.scroll("[data-world]", false);
    expect(browser.frameQueued()).toBe(false);
    browser.scroll("[data-world]", true);
    browser.setTabHidden(true);
    expect(browser.frameQueued()).toBe(false);

    // Back in view, it notices the Attractor has moved.
    browser.setTabHidden(false);
    moveTarget(225);
    frames(30);
    expect(translation(element("#a")).x).toBeGreaterThan(1);
  });

  test.each([
    ["", (ui: ReactNode) => ui],
    [" under StrictMode", (ui: ReactNode) => <StrictMode>{ui}</StrictMode>],
  ])("unmounting it leaves nothing running%s", (_, wrap) => {
    mount(wrap(scene()));
    frames(SETTLE);
    unmount();

    expect(browser.leftRunning()).toEqual({
      frames: 0,
      resizeObservers: 0,
      intersectionObservers: 0,
      listeners: 0,
    });
  });
});
