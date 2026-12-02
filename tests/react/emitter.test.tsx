// @vitest-environment jsdom
// An Emitter makes its own particles: plain circles, each a random Size from
// a range and one of a set of colours, from a seed.
import {
  Emitter,
  Particle,
  getWorld,
  World,
  type EmitterProps,
  type WorldProps,
} from "decaf-physics/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { element, fakeBrowser, frames, mount, rerender } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

/** A fresh page, with the World and the Emitter's box laid out. */
function lay() {
  browser = fakeBrowser();
  browser.layout("[data-world]", { x: 0, y: 0, width: 600, height: 400 });
  browser.layout("[data-emitter]", { x: 100, y: 50, width: 300, height: 200 });
}

beforeEach(lay);

/** A World with `world`'s props, holding one Emitter with `props`. */
function emit(props: EmitterProps = {}, world: WorldProps = {}) {
  mount(
    <World data-world {...world}>
      <Emitter data-emitter {...props} />
    </World>,
  );
}

const particles = () =>
  getWorld(document.querySelector("[data-world]")!)!.particles;

/** The circles drawn. */
const circleElements = () =>
  [...document.querySelectorAll<HTMLElement>("[data-emitter] *")].filter(
    (circle) => circle.style.borderRadius === "50%",
  );

/** The circles drawn, as their colour and width. */
const circles = () =>
  circleElements().map(({ style }) => ({
    color: style.background,
    width: style.width,
  }));

test("makes as many particles as it is told, each radius within half the Size range", () => {
  emit({ count: 40, minSize: 10, maxSize: 30 });

  expect(particles()).toHaveLength(40);
  for (const { radius } of particles()) {
    expect(radius).toBeGreaterThanOrEqual(5);
    expect(radius).toBeLessThanOrEqual(15);
  }
  // Spread across the range, not all one Size.
  const radii = particles().map(({ radius }) => radius);
  expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(5);
});

test("draws each particle as a circle, as wide as its Size, in one of the colours", () => {
  emit({ count: 30, minSize: 10, maxSize: 30, colors: ["red", "blue"] });

  const drawn = circles();
  expect(drawn).toHaveLength(30);
  expect(new Set(drawn.map(({ color }) => color))).toEqual(
    new Set(["red", "blue"]),
  );
  const ascending = (values: number[]) => values.sort((p, q) => p - q);
  const halfWidths = ascending(drawn.map(({ width }) => parseFloat(width) / 2));
  const radii = ascending(particles().map(({ radius }) => radius));
  halfWidths.forEach((half, i) => expect(half).toBeCloseTo(radii[i]!, 2));
});

test("with no colours, every particle is a neutral grey", () => {
  emit({ count: 5, colors: [] });

  expect(new Set(circles().map(({ color }) => color)).size).toBe(1);
  expect(circles()[0]!.color).toMatch(/^(#|rgb)/);
});

test("the same seed makes the same particles; another seed, different ones", () => {
  const made = (seed: number) => {
    lay();
    emit({
      count: 10,
      seed,
      start: "random",
      colors: ["red", "green", "blue"],
    });
    return {
      particles: particles().map(({ x, y, radius }) => ({ x, y, radius })),
      circles: circles(),
    };
  };

  const first = made(7);
  expect(made(7)).toEqual(first);
  expect(made(8)).not.toEqual(first);
});

test("centred, every particle starts at the centre of the Emitter's box", () => {
  emit({ count: 8, start: "center" });

  for (const { x, y } of particles()) {
    expect(x).toBeCloseTo(250, 5);
    expect(y).toBeCloseTo(150, 5);
  }
});

test("at random, every circle starts wholly inside the box, spread across it", () => {
  emit({ count: 50, start: "random", minSize: 10, maxSize: 40 });

  for (const { x, y, radius } of particles()) {
    expect(x - radius).toBeGreaterThanOrEqual(100 - 1e-9);
    expect(x + radius).toBeLessThanOrEqual(400 + 1e-9);
    expect(y - radius).toBeGreaterThanOrEqual(50 - 1e-9);
    expect(y + radius).toBeLessThanOrEqual(250 + 1e-9);
  }
  const xs = particles().map(({ x }) => x);
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(150);
});

test("at random, a circle wider than the box starts centred across it", () => {
  browser.layout("[data-emitter]", { x: 100, y: 50, width: 50, height: 200 });
  emit({ count: 10, start: "random", minSize: 60, maxSize: 80 });

  for (const { x, y, radius } of particles()) {
    expect(x).toBeCloseTo(125, 5);
    expect(y - radius).toBeGreaterThanOrEqual(50 - 1e-9);
    expect(y + radius).toBeLessThanOrEqual(250 + 1e-9);
  }
});

test("an Emitter with no size yet makes its particles once it is laid out, even in a moving World", () => {
  browser.layout("[data-emitter]", { x: 0, y: 0, width: 0, height: 0 });
  emit({ count: 5, start: "center" });
  frames(5);
  expect(particles()).toHaveLength(0);

  browser.resize("[data-emitter]", { x: 100, y: 50, width: 300, height: 200 });

  expect(particles()).toHaveLength(5);
  for (const { x, y } of particles()) {
    expect(x).toBeCloseTo(250, 5);
    expect(y).toBeCloseTo(150, 5);
  }
});

test("particles start still, and overlapping ones ease apart", () => {
  emit({ count: 10, start: "center", minSize: 20, maxSize: 20 });
  for (const particle of particles()) {
    expect(particle.px).toBe(particle.x);
    expect(particle.py).toBe(particle.y);
  }

  frames(60);

  const spread = particles().map(({ x }) => x);
  expect(Math.max(...spread) - Math.min(...spread)).toBeGreaterThan(20);
});

describe("over time", () => {
  // Five particles across one second: one at once, then one every quarter.
  const overTime: EmitterProps = { count: 5, mount: "overTime", duration: 1 };
  const QUARTER = 15;

  test("particles arrive evenly spaced across the duration, the first at once", () => {
    emit(overTime);
    expect(particles()).toHaveLength(0);

    frames(1);
    expect(particles()).toHaveLength(1);
    frames(QUARTER - 1);
    expect(particles()).toHaveLength(1);
    frames(1);
    expect(particles()).toHaveLength(2);
    frames(2 * QUARTER);
    expect(particles()).toHaveLength(4);
    frames(QUARTER);
    expect(particles()).toHaveLength(5);
    frames(4 * QUARTER);
    expect(particles()).toHaveLength(5);
  });

  test("none arrive before a World waiting to start in view has started", () => {
    emit(overTime, { startInView: true });
    browser.scroll("[data-world]", true, 0.2);
    frames(120);
    expect(particles()).toHaveLength(0);

    browser.scroll("[data-world]", true);
    frames(1);
    expect(particles()).toHaveLength(1);
  });

  test("arriving pauses while the World is off-screen or the tab is hidden", () => {
    emit(overTime);
    frames(QUARTER + 1);
    expect(particles()).toHaveLength(2);

    browser.scroll("[data-world]", false);
    frames(120);
    browser.scroll("[data-world]", true);
    frames(1);
    expect(particles()).toHaveLength(2);

    browser.setTabHidden(true);
    frames(120);
    browser.setTabHidden(false);
    frames(1);
    expect(particles()).toHaveLength(2);

    frames(QUARTER);
    expect(particles()).toHaveLength(3);
  });

  test("the World does not settle until the last particle has arrived, and settles after", () => {
    const onSettle = vi.fn();
    emit(
      { ...overTime, duration: 3, start: "random", minSize: 4, maxSize: 4 },
      { onSettle },
    );

    // Nothing moves, but more are still to come.
    frames(3 * 60 - 2);
    expect(onSettle).not.toHaveBeenCalled();
    expect(particles().length).toBeLessThan(5);

    frames(60);
    expect(particles()).toHaveLength(5);
    expect(onSettle).toHaveBeenCalledTimes(1);
    expect(browser.frameQueued()).toBe(false);
  });

  test("a single particle arrives as soon as the World runs", () => {
    emit({ ...overTime, count: 1 });

    frames(1);
    expect(particles()).toHaveLength(1);
  });

  test("a still World shows every particle at once", () => {
    browser.preferReducedMotion();
    emit(overTime);

    expect(particles()).toHaveLength(5);
  });
});

test("given a density, each particle's mass grows with the area of its circle", () => {
  emit({ count: 10, minSize: 20, maxSize: 200, density: 2 });

  for (const { radius, mass } of particles()) {
    expect(mass).toBeCloseTo(2 * (radius / 50) ** 2, 9);
  }
});

test("given a mass, every particle has it, whatever its Size", () => {
  emit({ count: 10, minSize: 20, maxSize: 200, mass: 3 });

  expect(new Set(particles().map(({ mass }) => mass))).toEqual(new Set([3]));
});

test("a tethered particle springs back to where it started", () => {
  emit({ count: 1, start: "random", tether: 2 });
  const [particle] = particles();
  const started = { x: particle!.x, y: particle!.y };

  particle!.x += 60;
  particle!.px += 60;
  frames(600);

  expect(particle!.x).toBeCloseTo(started.x, 0);
  expect(particle!.y).toBeCloseTo(started.y, 0);
});

test("an Emitter outside any World joins the World it names", () => {
  mount(
    <>
      <World data-world name="hero" />
      <Emitter data-emitter world="hero" count={6} />
    </>,
  );

  expect(particles()).toHaveLength(6);
});

test("a World adopting its children adopts neither the Emitter nor its particles", async () => {
  const props: EmitterProps = {
    count: 4,
    mount: "overTime",
    duration: 1,
    mass: 2,
  };
  browser.layout("#beside", { x: 450, y: 50, width: 40, height: 40 });
  mount(
    <World data-world adopt={{ mass: 9 }}>
      <div id="beside" />
      <Emitter data-emitter {...props} />
    </World>,
  );
  // Adoption hears of new children after a microtask.
  await Promise.resolve();
  expect(particles().map(({ mass }) => mass)).toEqual([9]);

  frames(61);
  await Promise.resolve();

  expect(
    particles()
      .map(({ mass }) => mass)
      .sort(),
  ).toEqual([2, 2, 2, 2, 9]);
  expect(element("[data-emitter]").style.translate).toBe("");
});

test("emitted circles are hidden from assistive technology, and let clicks through unless draggable", () => {
  emit({ count: 3 });
  for (const circle of circleElements()) {
    expect(circle.getAttribute("aria-hidden")).toBe("true");
    expect(circle.style.pointerEvents).toBe("none");
  }

  lay();
  emit({ count: 3, draggable: true });
  for (const circle of circleElements()) {
    expect(circle.style.pointerEvents).toBe("auto");
  }
});

describe("Collisions and Bounces", () => {
  /** Whether `particle` is one of the circles the Emitter drew. */
  const isCircle = (particle: HTMLElement) =>
    circleElements().includes(particle);

  test("an emitted particle's Bounce reaches onBounce, with its speed and the particle's element", () => {
    // One circle about 150 px above the floor, falling.
    browser.layout("[data-emitter]", { x: 290, y: 230, width: 20, height: 20 });
    const onBounce = vi.fn();
    emit(
      { count: 1, minSize: 20, maxSize: 20, onBounce },
      { gravity: { x: 0, y: 1000 } },
    );
    frames(60);

    expect(onBounce).toHaveBeenCalled();
    const [bounce, particle] = onBounce.mock.calls[0]!;
    expect(bounce.edge).toBe("bottom");
    expect(bounce.speed).toBeGreaterThan(400);
    expect(isCircle(particle)).toBe(true);
  });

  test("an emitted particle's Collision reaches onCollide, with its Closing speed and the particle's element", () => {
    // One circle falling 150 px onto a fixed Particle, with no edges.
    browser.layout("[data-emitter]", { x: 290, y: 30, width: 20, height: 20 });
    browser.layout("[data-below]", { x: 290, y: 200, width: 20, height: 20 });
    const onCollide = vi.fn();
    mount(
      <World data-world gravity={{ x: 0, y: 1000 }} edges="none">
        <Emitter
          data-emitter
          count={1}
          minSize={20}
          maxSize={20}
          onCollide={onCollide}
        />
        <Particle data-below fixed />
      </World>,
    );
    frames(60);

    expect(onCollide).toHaveBeenCalledTimes(1);
    const [collision, particle] = onCollide.mock.calls[0]!;
    expect(collision.speed).toBeGreaterThan(400);
    expect(isCircle(particle)).toBe(true);
  });

  test("a changed callback is the one called, and the particles are neither remade nor moved", () => {
    browser.layout("[data-emitter]", { x: 290, y: 230, width: 20, height: 20 });
    const first = vi.fn();
    const second = vi.fn();
    const scene = (onBounce: () => void) => (
      <World data-world gravity={{ x: 0, y: 1000 }}>
        <Emitter
          data-emitter
          count={1}
          minSize={20}
          maxSize={20}
          onBounce={onBounce}
        />
      </World>
    );
    mount(scene(first));
    frames(5);
    const [before] = particles();
    const fallen = before!.y;

    rerender(scene(second));
    const [after] = particles();
    expect(after).toBe(before);
    expect(after!.y).toBe(fallen);

    frames(60);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalled();
  });
});
