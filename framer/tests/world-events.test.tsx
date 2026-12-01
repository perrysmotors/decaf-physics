// @vitest-environment jsdom
// A World's events: On Settle fires when everything in it has stopped, and
// On Wake when a settled World starts moving again. Each shows in the
// property panel as an event, for changing a variant.
import { act } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import Tilt from "../src/Tilt.js";
import World from "../src/World.js";
import { controlsOf, setStatic } from "./framer.js";
import { fakePage, layout, mount, rerender } from "./page.js";

let page: ReturnType<typeof fakePage>;

beforeEach(() => {
  setStatic(false);
  page = fakePage();
  page.addTiltSensor();
  layout("[data-decaf-world]", { x: 0, y: 0, width: 600, height: 400 });
  layout("#stage", { x: 0, y: 0, width: 600, height: 400 });
  layout("#a", { x: 290, y: 190, width: 20, height: 20 });
});

/**
 * A World with no gravity following Tilt, adopting one layer, beside a
 * Tilt button. Pressing the button wakes it.
 */
function followingWorld(events: {
  onSettle?: () => void;
  onWake?: () => void;
}) {
  mount(
    <>
      <Tilt />
      <World
        gravity={0}
        tilt="follow"
        stage={
          <div id="stage">
            <div id="a" />
          </div>
        }
        {...events}
      />
    </>,
  );
}

const press = () => act(() => document.querySelector("button")!.click());

test("On Wake fires once when a settled World is woken", () => {
  const onSettle = vi.fn();
  const onWake = vi.fn();
  followingWorld({ onSettle, onWake });
  page.frame(60);
  expect(onSettle).toHaveBeenCalledTimes(1);
  expect(onWake).not.toHaveBeenCalled();

  press();
  expect(onWake).toHaveBeenCalledTimes(1);
});

test("On Wake does not fire for a World that has not settled", () => {
  const onWake = vi.fn();
  followingWorld({ onWake });
  page.frame(5);
  press();
  page.frame(5);
  expect(onWake).not.toHaveBeenCalled();
});

test("a change to the World's settings wakes it without On Wake", () => {
  // As when On Settle changes to a variant with another Direction: the
  // layers fall the new way, and settle again, with no On Wake between.
  const onSettle = vi.fn();
  const onWake = vi.fn();
  const world = (direction: number) => (
    <World
      gravity={1000}
      direction={direction}
      stage={
        <div id="stage">
          <div id="a" />
        </div>
      }
      onSettle={onSettle}
      onWake={onWake}
    />
  );
  mount(world(180));
  page.frame(600);
  expect(onSettle).toHaveBeenCalledTimes(1);

  rerender(world(0));
  page.frame(600);
  expect(onWake).not.toHaveBeenCalled();
  expect(onSettle).toHaveBeenCalledTimes(2);
});

test("On Settle and On Wake are events in the property panel", () => {
  const controls = controlsOf(World);
  expect(controls.onSettle).toMatchObject({
    type: "EventHandler",
    title: "On Settle",
  });
  expect(controls.onWake).toMatchObject({
    type: "EventHandler",
    title: "On Wake",
  });
});
