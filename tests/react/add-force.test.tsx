// @vitest-environment jsdom
import { addForce, getWorld, Particle, World } from "decaf-physics/react";
import { beforeEach, expect, test, vi } from "vitest";
import {
  element,
  fakeBrowser,
  frames,
  mount,
  rerender,
  unmount,
} from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
});

test("a Force added by name before its World starts runs once it starts", () => {
  const force = vi.fn();
  const remove = addForce("hero", force);

  mount(
    <World data-world name="hero">
      <Particle id="a">a</Particle>
    </World>,
  );
  frames(5);

  expect(force).toHaveBeenCalled();
  remove();
});

test("a Force stays in its World when it starts again because `still` changed", () => {
  const scene = (still: boolean) => (
    <World data-world still={still}>
      <Particle id="a">a</Particle>
    </World>
  );
  mount(scene(false));
  const force = vi.fn();
  const remove = addForce(element("[data-world]"), force);
  frames(10);
  expect(force).toHaveBeenCalled();

  rerender(scene(true));
  force.mockClear();
  frames(10);
  expect(force).not.toHaveBeenCalled();

  rerender(scene(false));
  // Added once the new World runs, as a measure of how often it steps.
  const fresh = vi.fn();
  const removeFresh = addForce(element("[data-world]"), fresh);
  frames(10);
  // Running in the new World, once.
  expect(force.mock.calls[0]![0]).toBe(getWorld(element("[data-world]")));
  expect(force.mock.calls.length).toBe(fresh.mock.calls.length);
  remove();
  removeFresh();
});

test("removing a Force stops it; removing it again does nothing", () => {
  mount(
    <World data-world>
      <Particle id="a">a</Particle>
    </World>,
  );
  const force = vi.fn();
  const remove = addForce(element("[data-world]"), force);
  frames(2);
  expect(force).toHaveBeenCalled();

  remove();
  remove();
  force.mockClear();
  frames(5);
  expect(force).not.toHaveBeenCalled();
});

test("a Force added twice runs twice, and each remover takes out only its own copy", () => {
  mount(
    <World data-world>
      <Particle id="a">a</Particle>
    </World>,
  );
  const once = vi.fn();
  const removeOnce = addForce(element("[data-world]"), once);
  const twice = vi.fn();
  const removeFirst = addForce(element("[data-world]"), twice);
  const removeSecond = addForce(element("[data-world]"), twice);
  frames(5);
  expect(twice.mock.calls.length).toBe(once.mock.calls.length * 2);

  removeFirst();
  removeFirst();
  once.mockClear();
  twice.mockClear();
  frames(5);
  expect(twice.mock.calls.length).toBe(once.mock.calls.length);

  removeSecond();
  removeOnce();
});

test("removing a Force after its World has gone does nothing", () => {
  mount(<World data-world name="hero" />);
  const remove = addForce("hero", vi.fn());
  unmount();

  expect(() => {
    remove();
    remove();
  }).not.toThrow();
});

test("a World unmounting with a Force in it is not woken by the Force leaving", () => {
  const onWake = vi.fn();
  mount(
    <World data-world onWake={onWake}>
      <Particle id="a">a</Particle>
    </World>,
  );
  const remove = addForce(element("[data-world]"), vi.fn());
  frames(60);
  expect(browser.frameQueued()).toBe(false);

  unmount();
  expect(onWake).not.toHaveBeenCalled();
  expect(browser.frameQueued()).toBe(false);
  remove();
});

test("with two Worlds of one name, a Force added by name reaches only the active one", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  browser.layout("#b", { x: 190, y: 140, width: 20, height: 20 });
  mount(
    <>
      <World data-world id="first" name="hero">
        <Particle id="a">a</Particle>
      </World>
      <World data-world id="second" name="hero">
        <Particle id="b">b</Particle>
      </World>
    </>,
  );
  const force = vi.fn();
  const remove = addForce("hero", force);
  frames(5);

  const active = getWorld(element("#first"));
  expect(getWorld("hero")).toBe(active);
  expect(getWorld(element("#second"))).not.toBe(active);
  expect(force).toHaveBeenCalled();
  for (const [world] of force.mock.calls) expect(world).toBe(active);
  remove();
  warn.mockRestore();
});

test("a Force added by element and one added by name reach the same World as getWorld", () => {
  mount(
    <World data-world name="hero">
      <Particle id="a">a</Particle>
    </World>,
  );
  const byElement = vi.fn();
  const byName = vi.fn();
  const removeByElement = addForce(element("#a"), byElement);
  const removeByName = addForce("hero", byName);
  frames(5);

  const world = getWorld("hero");
  expect(byElement.mock.calls[0]![0]).toBe(world);
  expect(byName.mock.calls[0]![0]).toBe(world);
  removeByElement();
  removeByName();
});
