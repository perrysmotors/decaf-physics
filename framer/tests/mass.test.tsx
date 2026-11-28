// @vitest-environment jsdom
// Mass, set or by size. Framer keeps both a mass and a density whichever
// mode is picked, and sends only the one the mode picks.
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
  // The Particle's wrapper, radius 50, and an adopted layer, radius 100.
  layout(":has(> #a)", { x: 50, y: 50, width: 100, height: 100 });
  layout("#b", { x: 300, y: 50, width: 200, height: 200 });
});

/**
 * A World adopting `#b` with `particles`, round a Particle holding `#a`
 * with `own`, and the mass of each particle: the Particle's, then `#b`'s.
 */
function masses(
  own: Partial<ParticleSettings>,
  particles: Partial<ParticleSettings>,
) {
  mount(
    <World
      particles={particles}
      stage={
        <div id="stage">
          <Particle {...own} layer={<div id="a" />} />
          <div id="b" />
        </div>
      }
    />,
  );
  const world = getWorld(document.querySelector("[data-decaf-world]")!)!;
  const byRadius = (radius: number) =>
    world.particles.find((particle) => particle.radius === radius)!.mass;
  return { particle: byRadius(50), adopted: byRadius(100) };
}

test("by size, a Particle and an adopted layer get their mass from their density alone", () => {
  expect(
    masses(
      { massMode: "size", density: 2, mass: 5 },
      { massMode: "size", density: 0.5, mass: 5 },
    ),
  ).toEqual({ particle: 2, adopted: 2 });
});

test("set, a Particle and an adopted layer get their mass alone, whatever their density", () => {
  expect(
    masses(
      { massMode: "set", density: 2, mass: 5 },
      { massMode: "set", density: 0.5, mass: 3 },
    ),
  ).toEqual({ particle: 5, adopted: 3 });
});

test("mass is set unless By size is picked, so existing projects keep theirs", () => {
  expect(masses({ density: 2, mass: 5 }, { density: 0.5, mass: 3 })).toEqual({
    particle: 5,
    adopted: 3,
  });
});
