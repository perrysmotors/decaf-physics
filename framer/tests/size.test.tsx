// @vitest-environment jsdom
// A particle's Size: the circle's width, edge to edge, as the glossary has
// it. With Circle Manual, the engine is given half the Size as the particle's
// radius; with Circle Auto, the radius fits the layer's longer side.
import { getWorld } from "decaf-physics/react";
import { beforeEach, expect, test } from "vitest";
import Particle from "../src/Particle.js";
import type { ParticleSettings } from "../src/shared.js";
import World from "../src/World.js";
import { setStatic } from "./framer.js";
import { fakePage, layout, mount } from "./page.js";

beforeEach(() => {
  setStatic(false);
  fakePage();
  layout("[data-decaf-world]", { x: 0, y: 0, width: 600, height: 400 });
  layout("#stage", { x: 0, y: 0, width: 600, height: 400 });
  // The Particle's wrapper, 120 × 80, and two adopted layers.
  layout(":has(> #a)", { x: 50, y: 50, width: 120, height: 80 });
  layout("#b", { x: 300, y: 50, width: 40, height: 20 });
  layout("#c", { x: 400, y: 200, width: 20, height: 60 });
});

/**
 * A World adopting `#b` and `#c` with `particles`, round a Particle holding
 * `#a` with `own`, and its engine particles: the Particle's, then the
 * adopted layers', in the order they are placed left to right.
 */
function particles(
  own: Partial<ParticleSettings>,
  layers: Partial<ParticleSettings> = {},
) {
  mount(
    <World
      particles={layers}
      stage={
        <div id="stage">
          <Particle {...own} layer={<div id="a" />} />
          <div id="b" />
          <div id="c" />
        </div>
      }
    />,
  );
  const world = getWorld(document.querySelector("[data-decaf-world]")!)!;
  return [...world.particles].sort((one, other) => one.x - other.x);
}

test("a Particle with Circle Manual and Size 100 gets radius 50", () => {
  const [particle] = particles({ sizeMode: "manual", size: 100 });

  expect(particle!.radius).toBe(50);
});

test("adopted layers under Layers with Circle Manual and Size 30 get radius 15", () => {
  const [, b, c] = particles({}, { sizeMode: "manual", size: 30 });

  expect([b!.radius, c!.radius]).toEqual([15, 15]);
});

test("with Circle Auto, the radius still fits the layer's longer side", () => {
  const radii = particles({}, {}).map(({ radius }) => radius);

  expect(radii).toEqual([60, 20, 30]);
});

test("mass By size, Density 1, Circle Manual Size 100 gives mass 1", () => {
  const [particle, b] = particles(
    { massMode: "size", density: 1, sizeMode: "manual", size: 100 },
    { massMode: "size", density: 1, sizeMode: "manual", size: 100 },
  );

  expect([particle!.mass, b!.mass]).toEqual([1, 1]);
});

test("a fresh Manual circle is 80 px across, as it was before Size was its width", () => {
  const [particle] = particles({ sizeMode: "manual" });

  expect(particle!.radius).toBe(40);
});
