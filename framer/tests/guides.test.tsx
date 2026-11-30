// @vitest-environment jsdom
// The guide circles the Framer components draw on the canvas. Their
// `framer` import is the stand-in in `./framer.ts` (see `vitest.config.ts`).
// A Particle's circle is sized in layout pixels, which the canvas zoom does
// not change; the World's are the engine's numbers, in the World's own
// pixels (see `tests/react/scaled.test.tsx`).
import { act } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import Force from "../src/Force.js";
import Particle from "../src/Particle.js";
import type { ParticleSettings } from "../src/shared.js";
import World from "../src/World.js";
import { setStatic } from "./framer.js";
import { fakePage, layout, mount, rerender } from "./page.js";

// The Particle's wrapper, round the layer `#a`.
const WRAPPER = ":has(> #a)";

beforeEach(() => {
  setStatic(true);
  fakePage();
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  return () => vi.useRealTimers();
});

/** Lets a quarter of a second pass: long enough for every guide to look again. */
function later() {
  act(() => vi.advanceTimersByTime(250));
}

/** The guide circles on the page, as their boxes are written. */
function circles() {
  return [...document.querySelectorAll<HTMLElement>("[data-decaf-guide]")].map(
    ({ style }) => ({
      left: style.left,
      top: style.top,
      width: style.width,
      height: style.height,
      border: style.borderStyle,
    }),
  );
}

test("a Particle outside any World draws its collision circle, Size across, centred on its box", () => {
  mount(<Particle sizeMode="manual" size={100} layer={<div id="a" />} />);

  expect(circles()).toEqual([
    {
      left: "calc(50% - 50px)",
      top: "calc(50% - 50px)",
      width: "100px",
      height: "100px",
      border: "dashed",
    },
  ]);
});

test("a Particle joined to a World by name draws its circle too", () => {
  mount(
    <Particle
      world="hero"
      sizeMode="manual"
      size={40}
      layer={<div id="a" />}
    />,
  );

  expect(circles()).toMatchObject([{ width: "40px", border: "dashed" }]);
});

test("with Circle Auto, the circle is as wide as the box's longer side, and follows a resize", () => {
  layout(WRAPPER, { x: 0, y: 0, width: 120, height: 80 });
  mount(<Particle layer={<div id="a" />} />);
  expect(circles()[0]).toMatchObject({ width: "120px", height: "120px" });

  layout(WRAPPER, { x: 0, y: 0, width: 60, height: 200 });
  later();

  expect(circles()).toEqual([
    {
      left: "calc(50% - 100px)",
      top: "calc(50% - 100px)",
      width: "200px",
      height: "200px",
      border: "dashed",
    },
  ]);
});

test("a Particle with Collides off draws a dotted circle", () => {
  mount(<Particle collides={false} layer={<div id="a" />} />);

  expect(circles()).toMatchObject([{ border: "dotted" }]);
});

test("turning Collides back on makes the circle dashed again", () => {
  mount(<Particle collides={false} layer={<div id="a" />} />);
  rerender(<Particle collides layer={<div id="a" />} />);

  expect(circles()).toMatchObject([{ border: "dashed" }]);
});

test("nothing is drawn in preview or on a published site", () => {
  setStatic(false);
  layout("#b", { x: 80, y: 90, width: 40, height: 20 });
  mount(
    <>
      <Particle sizeMode="manual" size={100} layer={<div id="a" />} />
      <World stage={<div id="stage">{<div id="b" />}</div>} />
    </>,
  );
  later();

  expect(document.querySelector("#a")).not.toBeNull();
  expect(circles()).toEqual([]);
});

test("a Particle inside a World's Stage shows exactly one circle, its own", () => {
  mount(
    <World
      stage={
        <div id="stage">
          {/* As in Framer, where a component instance sits in a container. */}
          <div>
            <Particle sizeMode="manual" size={60} layer={<div id="a" />} />
          </div>
        </div>
      }
    />,
  );
  later();

  expect(circles()).toEqual([
    {
      left: "calc(50% - 30px)",
      top: "calc(50% - 30px)",
      width: "60px",
      height: "60px",
      border: "dashed",
    },
  ]);
});

/**
 * A 400 × 300 World at (50, 40) on the page, its Stage filling it, with two
 * adopted layers, b (40 × 20) and c (20 × 60), and a Particle with Collides off.
 */
function stageWithLayers(settings: Partial<ParticleSettings>, adopt = true) {
  layout("[data-decaf-world]", { x: 50, y: 40, width: 400, height: 300 });
  layout("#stage", { x: 50, y: 40, width: 400, height: 300 });
  layout("#b", { x: 130, y: 130, width: 40, height: 20 });
  layout("#c", { x: 340, y: 210, width: 20, height: 60 });
  mount(
    <World
      adopt={adopt}
      particles={settings}
      stage={
        <div id="stage">
          <div id="b" />
          <div id="c" />
          <div>
            <Particle collides={false} layer={<div id="a" />} />
          </div>
        </div>
      }
    />,
  );
  later();
}

test("adopted layers get their circles from the World, centred on each", () => {
  stageWithLayers({});

  expect(circles()).toEqual([
    // The Particle's own, inside the Stage, dotted as its Collides is off.
    expect.objectContaining({ border: "dotted" }),
    {
      left: "80px",
      top: "80px",
      width: "40px",
      height: "40px",
      border: "dashed",
    },
    {
      left: "270px",
      top: "170px",
      width: "60px",
      height: "60px",
      border: "dashed",
    },
  ]);
});

test("adopted layers get half their Size as their radius, so circles Size across, and dotted circles with Layers Collides off", () => {
  stageWithLayers({ sizeMode: "manual", size: 30, collides: false });

  expect(circles().slice(1)).toEqual([
    {
      left: "85px",
      top: "85px",
      width: "30px",
      height: "30px",
      border: "dotted",
    },
    {
      left: "285px",
      top: "185px",
      width: "30px",
      height: "30px",
      border: "dotted",
    },
  ]);
});

test("with Adopt Layers off, only Particles show circles", () => {
  stageWithLayers({}, false);

  expect(circles()).toEqual([expect.objectContaining({ border: "dotted" })]);
});

test("a Force with Reach Limited draws a Reach circle of its Distance, centred on it, and one round its own box", () => {
  mount(<Force reach="limited" distance={150} />);

  expect(circles()).toEqual([
    {
      left: "calc(50% - 150px)",
      top: "calc(50% - 150px)",
      width: "300px",
      height: "300px",
      border: "dashed",
    },
    { left: "0px", top: "0px", width: "", height: "", border: "dashed" },
  ]);
});

test("a Force with Reach Unlimited draws only the circle round its own box", () => {
  mount(<Force reach="unlimited" distance={150} />);

  expect(circles()).toEqual([
    { left: "0px", top: "0px", width: "", height: "", border: "dashed" },
  ]);
});
