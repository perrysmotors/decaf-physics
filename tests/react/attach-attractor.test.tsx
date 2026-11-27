// @vitest-environment jsdom
import {
  adoptChildren,
  attachAttractor,
  getWorld,
  Particle,
  World,
  type AttachedAttractor,
} from "decaf-physics/react";
import { act } from "react";
import { beforeEach, expect, test } from "vitest";
import {
  element,
  fakeBrowser,
  frames,
  mount,
  translation,
  unmount,
} from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  // A 400 × 300 World with a 20 × 20 particle centred at (200, 150), and a
  // 10 × 10 element centred 100 px to its right.
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
  browser.layout("#target", { x: 295, y: 145, width: 10, height: 10 });
});

/** Mounts a World with one particle, and puts a plain element in it. */
function mountWorld() {
  mount(
    <World data-world>
      <Particle id="a">a</Particle>
    </World>,
  );
  const target = document.createElement("div");
  target.id = "target";
  element("[data-world]")!.append(target);
  return target;
}

test("an element attached with attachAttractor pulls the particles of its World", () => {
  const target = mountWorld();
  const attractor = attachAttractor(target, { strength: 2000, radius: 200 });
  frames(10);

  const moved = translation(element("#a"));
  expect(moved.x).toBeGreaterThan(1);
  expect(moved.y).toBeCloseTo(0, 5);
  attractor.detach();
});

test("update changes the running pull in place", () => {
  const target = mountWorld();
  // Beyond the radius: nothing happens.
  const attractor = attachAttractor(target, { strength: 2000, radius: 50 });
  frames(10);
  expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });

  attractor.update({ strength: 2000, radius: 200 });
  frames(10);

  expect(translation(element("#a")).x).toBeGreaterThan(1);
  attractor.detach();
});

test("detach takes the pull out of its World", () => {
  const target = mountWorld();
  const forces = getWorld(element("[data-world]")!)!.forces.length;
  const attractor = attachAttractor(target, { strength: 2000, radius: 200 });
  expect(getWorld(element("[data-world]")!)!.forces).toHaveLength(forces + 1);

  attractor.detach();
  frames(10);

  expect(getWorld(element("[data-world]")!)!.forces).toHaveLength(forces);
  expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });
});

test("detaching after the World has gone does nothing", () => {
  const target = mountWorld();
  const attractor = attachAttractor(target);
  unmount();

  expect(() => {
    attractor.detach();
    attractor.detach();
  }).not.toThrow();
});

test("adoption skips an element attached with attachAttractor", () => {
  mount(<World data-world />);
  const world = element("[data-world]") as HTMLElement;
  const a = document.createElement("div");
  const target = document.createElement("div");
  world.append(a, target);
  const attractor = attachAttractor(target);

  const adoption = adoptChildren(world);

  expect(adoption.particles).toHaveLength(1);
  expect(target.hasAttribute("data-decaf-particle")).toBe(false);
  adoption();
  attractor.detach();
});

test("an element attached with attachAttractor just after it was added is let go by adoption", async () => {
  mount(<World data-world />);
  const world = element("[data-world]") as HTMLElement;
  const adoption = adoptChildren(world);

  // The observer adopts the new child first, then its own code attaches it,
  // as an Attractor's effect can run after the observer has seen it added.
  const holder = document.createElement("div");
  const target = document.createElement("div");
  holder.append(target);
  await act(async () => world.append(holder));
  expect(adoption.particles).toHaveLength(1);
  let attractor: AttachedAttractor | undefined;
  await act(async () => {
    attractor = attachAttractor(target);
  });

  expect(adoption.particles).toHaveLength(0);
  expect(holder.hasAttribute("data-decaf-particle")).toBe(false);
  expect(holder.style.translate).toBe("");
  adoption();
  attractor!.detach();
});

test("a child attached with attachAttractor just after it was added is let go by adoption, keeping its mark", async () => {
  mount(<World data-world />);
  const world = element("[data-world]") as HTMLElement;
  const adoption = adoptChildren(world);

  const target = document.createElement("div");
  await act(async () => world.append(target));
  expect(adoption.particles).toHaveLength(1);
  let attractor: AttachedAttractor | undefined;
  await act(async () => {
    attractor = attachAttractor(target);
  });

  expect(adoption.particles).toHaveLength(0);
  expect(target.hasAttribute("data-decaf-particle")).toBe(false);
  expect(target.hasAttribute("data-decaf-attractor")).toBe(true);
  adoption();
  attractor!.detach();
  expect(target.hasAttribute("data-decaf-attractor")).toBe(false);
});

test("with two Attractors on one element, its attribute stays until the last is detached", () => {
  const target = mountWorld();
  const first = attachAttractor(target);
  const second = attachAttractor(target);

  first.detach();
  first.detach();
  expect(target.hasAttribute("data-decaf-attractor")).toBe(true);

  second.detach();
  expect(target.hasAttribute("data-decaf-attractor")).toBe(false);
});
