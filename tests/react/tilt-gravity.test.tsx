// @vitest-environment jsdom
import { Particle, useTilt, World, type WorldProps } from "decaf-physics/react";
import { act } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { element, fakeBrowser, frames, mount, translation } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  browser.addTiltSensor();
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
});

const G = 9.81;
const FLAT = { x: 0, y: 0, z: G };
const UPRIGHT = { x: 0, y: G, z: 0 };
// Upright, turned 30° so its left side is lower.
const LEANING_LEFT = { x: G / 2, y: G * Math.cos(Math.PI / 6), z: 0 };
// Leaning back 60° from upright, halfway to flat by the screen's share.
const LEANING_BACK = { x: 0, y: G / 2, z: G * Math.cos(Math.PI / 6) };

function TiltButton() {
  const { state, toggle } = useTilt();
  return (
    <button id="tilt" onClick={toggle}>
      {state}
    </button>
  );
}
const press = () => act(() => element("#tilt").click());

/**
 * A World following Tilt at 1000 px/s², falling at its own gravity of 500
 * px/s² otherwise, with a Tilt button. No drag, edges or collisions, so the
 * particle moves under gravity alone and its gravity can be measured.
 */
const scene = (world: WorldProps = {}) => (
  <>
    <TiltButton />
    <World
      data-world
      tilt={1000}
      gravity={{ x: 0, y: 500 }}
      drag={0}
      edges="none"
      collisions={false}
      {...world}
    >
      <Particle id="a">a</Particle>
    </World>
  </>
);

/**
 * The particle's gravity, in px/s², from how its position changes over two
 * half-seconds: under constant gravity the change grows by gravity × time².
 * Smoothing is given a second to finish first.
 */
function measuredGravity() {
  frames(60);
  const T = 30;
  const t = T / 60;
  const p0 = translation(element("#a"));
  frames(T);
  const p1 = translation(element("#a"));
  frames(T);
  const p2 = translation(element("#a"));
  return {
    x: (p2.x - 2 * p1.x + p0.x) / t ** 2,
    y: (p2.y - 2 * p1.y + p0.y) / t ** 2,
  };
}

/** Within a few px/s² of `expected`. */
function expectGravity(expected: { x: number; y: number }) {
  const { x, y } = measuredGravity();
  expect(Math.abs(x - expected.x)).toBeLessThan(5);
  expect(Math.abs(y - expected.y)).toBeLessThan(5);
}

test("a World following Tilt uses its own gravity while Tilt is Off", () => {
  mount(scene());
  browser.tilt(UPRIGHT);

  expectGravity({ x: 0, y: 500 });
});

test("a World following Tilt uses its own gravity until the first reading", () => {
  mount(scene());
  press();

  expectGravity({ x: 0, y: 500 });
});

describe("while Tilt is On", () => {
  beforeEach(() => {
    mount(scene());
    press();
  });

  test("a phone lying flat gives no gravity", () => {
    browser.tilt(FLAT);
    expectGravity({ x: 0, y: 0 });
  });

  test("a phone standing upright gives gravity of the Tilt strength, down the screen", () => {
    browser.tilt(UPRIGHT);
    expectGravity({ x: 0, y: 1000 });
  });

  test("gravity follows the lean, pulling harder the further it leans", () => {
    browser.tilt(LEANING_LEFT);
    expectGravity({ x: -500, y: 866 });

    browser.tilt(LEANING_BACK);
    expectGravity({ x: 0, y: 500 });
  });

  test("turning Tilt Off returns the World to its own gravity", () => {
    browser.tilt(UPRIGHT);
    press();
    expectGravity({ x: 0, y: 500 });
  });

  // The same lean, the screen's left side 30° lower, as read in each
  // rotation of the screen: the phone's axes turn with it.
  test.each([
    { angle: 0, reading: { x: 4.905, y: 8.496, z: 0 } },
    { angle: 90, reading: { x: 8.496, y: -4.905, z: 0 } },
    { angle: 180, reading: { x: -4.905, y: -8.496, z: 0 } },
    { angle: 270, reading: { x: -8.496, y: 4.905, z: 0 } },
  ] as const)(
    "gravity is corrected for the screen turned $angle°",
    ({ angle, reading }) => {
      browser.rotateScreen(angle);
      browser.tilt(reading);
      expectGravity({ x: -500, y: 866 });
    },
  );
});

// iOS reports its readings the other way round from the spec: lying flat,
// screen up, it reads `{ x: 0, y: 0, z: -9.81 }`. Found on a real iPhone,
// where both axes were reversed.
describe("on an iPhone, whose readings point down", () => {
  beforeEach(async () => {
    browser.addTiltSensor({ permission: "granted", ios: true });
    mount(scene());
    await act(async () => element("#tilt").click());
  });

  test("a phone standing upright gives gravity down the screen", () => {
    browser.tilt({ x: 0, y: -G, z: 0 });
    expectGravity({ x: 0, y: 1000 });
  });

  test("a phone leaning left pulls things left", () => {
    browser.tilt({ x: -G / 2, y: -G * Math.cos(Math.PI / 6), z: 0 });
    expectGravity({ x: -500, y: 866 });
  });
});

// Chrome on Android gained `requestPermission` too, so having it does not make
// a browser iOS. Found on a real phone, where things fell upwards.
test("on an Android phone that asks for permission, readings still point up", async () => {
  browser.addTiltSensor({ permission: "granted" });
  mount(scene());
  await act(async () => element("#tilt").click());

  browser.tilt(LEANING_LEFT);
  expectGravity({ x: -500, y: 866 });
});

describe("a negative Tilt strength", () => {
  beforeEach(() => {
    mount(scene({ tilt: -1000 }));
    press();
  });

  test("pulls up the screen while the phone stands upright, as bubbles rise", () => {
    browser.tilt(UPRIGHT);
    expectGravity({ x: 0, y: -1000 });
  });

  test("pulls towards the high side as the phone leans", () => {
    browser.tilt(LEANING_LEFT);
    expectGravity({ x: 500, y: -866 });
  });
});

test("a World not following Tilt keeps its own gravity while Tilt is On", () => {
  mount(scene({ tilt: undefined }));
  press();
  browser.tilt(UPRIGHT);

  expectGravity({ x: 0, y: 500 });
});

test("readings do not re-render React components", () => {
  let renders = 0;
  function Counted() {
    renders++;
    useTilt();
    return null;
  }
  mount(
    <>
      {scene()}
      <Counted />
    </>,
  );
  press();
  const before = renders;

  for (let i = 0; i < 10; i++) {
    browser.tilt(i % 2 ? UPRIGHT : LEANING_LEFT);
    frames(1);
  }

  expect(renders).toBe(before);
});

describe("a settled World following Tilt", () => {
  const onSettle = vi.fn();
  const onWake = vi.fn();
  // A World that floats until Tilt is On, with a particle at its centre.
  const floating = (tilt = 1000) =>
    scene({
      tilt,
      gravity: { x: 0, y: 0 },
      drag: 1,
      edges: "bounce",
      onSettle,
      onWake,
    });
  // Upright, leaning left by `share` of the Tilt strength across the screen.
  const leaning = (share: number) => ({
    x: G * share,
    y: G * Math.sqrt(1 - share ** 2),
    z: 0,
  });

  beforeEach(() => {
    onSettle.mockReset();
    onWake.mockReset();
  });
  // Mounts the floating World and lets it settle.
  function settled(tilt?: number) {
    mount(floating(tilt));
    frames(60);
    expect(onSettle).toHaveBeenCalledTimes(1);
  }

  test("wakes when Tilt turns On, though its gravity stays the same until a reading", () => {
    settled();
    press();
    expect(onWake).toHaveBeenCalledTimes(1);
  });

  test("wakes when Tilt turns Off", () => {
    settled();
    press();
    browser.tilt(FLAT);
    frames(60);
    expect(onSettle).toHaveBeenCalledTimes(2);

    press();
    expect(onWake).toHaveBeenCalledTimes(2);
  });

  // A negative strength has the same thresholds, by its size.
  test.each([1000, -1000])(
    "stays asleep for small changes in Tilt, and wakes for larger ones (strength %d)",
    (tilt) => {
      settled(tilt);
      press();
      browser.tilt(FLAT);
      frames(60);
      expect(onSettle).toHaveBeenCalledTimes(2);
      onWake.mockReset();

      // 1% of the Tilt strength: too little to wake for.
      browser.tilt({ x: G * 0.01, y: 0, z: G });
      expect(onWake).not.toHaveBeenCalled();
      expect(browser.frameQueued()).toBe(false);

      // 5%: enough.
      browser.tilt({ x: G * 0.05, y: 0, z: G });
      expect(onWake).toHaveBeenCalledTimes(1);
    },
  );

  test("wakes when the phone leans past the threshold from where it slept", () => {
    settled();
    press();
    browser.tilt(leaning(0.5));
    // Slid into the corner, and settled there.
    frames(900);
    expect(onSettle).toHaveBeenCalledTimes(2);
    onWake.mockReset();

    browser.tilt(leaning(0.51));
    expect(onWake).not.toHaveBeenCalled();
    browser.tilt(leaning(0.6));
    expect(onWake).toHaveBeenCalledTimes(1);
  });
});
