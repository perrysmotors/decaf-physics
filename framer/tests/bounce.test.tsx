// @vitest-environment jsdom
// On Bounce: a Particle hitting the World's edge. Framer's events carry no
// data, so a designer can't ignore the tiny bounces of a layer settling; a
// hit below a minimum speed fires nothing.
import { beforeEach, expect, test, vi } from "vitest";
import Particle from "../src/Particle.js";
import World from "../src/World.js";
import { controlsOf, setStatic } from "./framer.js";
import { fakePage, layout, mount } from "./page.js";

let page: ReturnType<typeof fakePage>;

beforeEach(() => {
  setStatic(false);
  page = fakePage();
  layout("[data-decaf-world]", { x: 0, y: 0, width: 600, height: 400 });
  layout("#stage", { x: 0, y: 0, width: 600, height: 400 });
});

/** A Particle `gap` px above the floor of a World with gravity 1000. */
function droppedFrom(gap: number, onBounce: () => void) {
  layout(":has(> #a)", { x: 290, y: 380 - gap, width: 20, height: 20 });
  mount(
    <World
      gravity={1000}
      stage={
        <div id="stage">
          <Particle layer={<div id="a" />} onBounce={onBounce} />
        </div>
      }
    />,
  );
  page.frame(120);
}

test("On Bounce fires when a dropped Particle hits the floor hard", () => {
  const onBounce = vi.fn();
  // Lands at about 550 px/s.
  droppedFrom(150, onBounce);
  expect(onBounce).toHaveBeenCalled();
});

test("On Bounce ignores a hit below the minimum speed", () => {
  const onBounce = vi.fn();
  // Lands at about 60 px/s.
  droppedFrom(2, onBounce);
  expect(onBounce).not.toHaveBeenCalled();
});

test("On Bounce is an event in the property panel, after On Collide", () => {
  const controls = controlsOf(Particle);
  expect(controls.onBounce).toMatchObject({
    type: "EventHandler",
    title: "On Bounce",
  });
  const names = Object.keys(controls);
  expect(names.indexOf("onBounce")).toBe(names.indexOf("onCollide") + 1);
});

test("On Collide fires with no data, as Framer's events carry none", () => {
  const onCollide = vi.fn();
  // Two Particles placed overlapping touch on the first Step.
  layout(":has(> #a)", { x: 290, y: 190, width: 20, height: 20 });
  layout(":has(> #b)", { x: 300, y: 190, width: 20, height: 20 });
  mount(
    <World
      gravity={0}
      stage={
        <div id="stage">
          <Particle layer={<div id="a" />} onCollide={onCollide} />
          <Particle layer={<div id="b" />} />
        </div>
      }
    />,
  );
  page.frame(10);

  expect(onCollide).toHaveBeenCalledTimes(1);
  expect(onCollide).toHaveBeenCalledWith();
});
