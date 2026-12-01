// @vitest-environment jsdom
// A World's Tilt controls: set to Follow, the World takes its gravity from
// the phone's lean while Tilt is on, at its Tilt Strength when the phone
// stands upright; set to Ignore, Tilt leaves it alone.
import { act, type ComponentProps } from "react";
import { beforeEach, expect, test } from "vitest";
import Tilt from "../src/Tilt.js";
import World from "../src/World.js";
import { controlsOf, isShown, setStatic } from "./framer.js";
import { fakePage, layout, mount } from "./page.js";

let page: ReturnType<typeof fakePage>;

beforeEach(() => {
  setStatic(false);
  page = fakePage();
  page.addTiltSensor();
  layout("[data-decaf-world]", { x: 0, y: 0, width: 600, height: 400 });
  layout("#stage", { x: 0, y: 0, width: 600, height: 400 });
  layout("#a", { x: 290, y: 190, width: 20, height: 20 });
});

const UPRIGHT = { x: 0, y: 9.81, z: 0 };

/**
 * A World with no gravity of its own adopting one layer, beside a Tilt
 * button that has been pressed, with the phone standing upright.
 */
function tiltedWorld(props: Partial<ComponentProps<typeof World>>) {
  mount(
    <>
      <Tilt />
      <World
        gravity={0}
        drag={0}
        edges="none"
        collisions={false}
        stage={
          <div id="stage">
            <div id="a" />
          </div>
        }
        {...props}
      />
    </>,
  );
  act(() => document.querySelector("button")!.click());
  page.tilt(UPRIGHT);
}

/**
 * The adopted layer's gravity, in px/s² down the screen, from how its
 * position changes over two half-seconds once smoothing has finished: under
 * constant gravity the change grows by gravity × time².
 */
function measuredGravity() {
  // Where the layer is drawn, between Steps as the World draws it.
  const y = () =>
    parseFloat(
      document
        .querySelector<HTMLElement>("#a")!
        .style.translate.split(" ")[1] ?? "0",
    );
  page.frame(60);
  const y0 = y();
  page.frame(30);
  const y1 = y();
  page.frame(30);
  const y2 = y();
  return (y2 - 2 * y1 + y0) / 0.5 ** 2;
}

test("a World set to Follow falls down the screen at its Tilt Strength while the phone stands upright", () => {
  tiltedWorld({ tilt: "follow", tiltStrength: 2000 });

  expect(Math.abs(measuredGravity() - 2000)).toBeLessThan(10);
});

test("a World set to Follow with a negative Tilt Strength rises up the screen while the phone stands upright", () => {
  tiltedWorld({ tilt: "follow", tiltStrength: -1500 });

  expect(Math.abs(measuredGravity() + 1500)).toBeLessThan(10);
});

test("a World set to Follow falls at 1000 px/s² by default", () => {
  tiltedWorld({ tilt: "follow" });

  expect(Math.abs(measuredGravity() - 1000)).toBeLessThan(10);
});

test("a World set to Ignore keeps its own gravity whatever the phone does", () => {
  tiltedWorld({ tilt: "ignore", tiltStrength: 2000, gravity: 500 });

  expect(Math.abs(measuredGravity() - 500)).toBeLessThan(10);
});

test("a World ignores Tilt by default", () => {
  tiltedWorld({ gravity: 500 });

  expect(Math.abs(measuredGravity() - 500)).toBeLessThan(10);
});

test("the Tilt control is a segmented Ignore | Follow, just after Direction", () => {
  const controls = controlsOf(World);
  const names = Object.keys(controls);

  expect(names.indexOf("tilt")).toBe(names.indexOf("direction") + 1);
  expect(names.indexOf("tiltStrength")).toBe(names.indexOf("tilt") + 1);
  expect(controls.tilt).toMatchObject({
    title: "Tilt",
    defaultValue: "ignore",
    options: ["ignore", "follow"],
    optionTitles: ["Ignore", "Follow"],
    displaySegmentedControl: true,
  });
  expect(controls.tiltStrength).toMatchObject({
    title: "Tilt Strength",
    defaultValue: 1000,
    min: -5000,
    max: 5000,
  });
});

test("Tilt Strength shows only while the World follows Tilt", () => {
  expect(isShown(World, "tiltStrength", { tilt: "follow" })).toBe(true);
  expect(isShown(World, "tiltStrength", { tilt: "ignore" })).toBe(false);
  expect(isShown(World, "tiltStrength", {})).toBe(false);
});

test("Direction shows whenever Gravity is not 0, whatever Tilt is set to", () => {
  for (const tilt of ["ignore", "follow"]) {
    expect(isShown(World, "direction", { tilt, gravity: 500 })).toBe(true);
    expect(isShown(World, "direction", { tilt, gravity: 0 })).toBe(false);
  }
});
