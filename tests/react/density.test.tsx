// @vitest-environment jsdom
// A particle given a density, rather than a mass, takes its mass from the
// area of its collision circle, against a 50 px radius (ADR 0008).
import {
  attachParticle,
  getWorld,
  Particle,
  World,
  type Attachment,
} from "decaf-physics/react";
import { act } from "react";
import { beforeEach, expect, test } from "vitest";
import { element, fakeBrowser, mount, rerenderAndObserve } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
});

/** Attaches a plain element `#a`, inside a World, with `options`. */
function attachA(options: Parameters<typeof attachParticle>[1]): Attachment {
  mount(<World data-world />);
  const a = document.createElement("div");
  a.id = "a";
  element("[data-world]").append(a);
  let attachment: Attachment | undefined;
  act(() => {
    attachment = attachParticle(a, options);
  });
  return attachment!;
}

test("at density 1, a 100 × 100 element has mass 1", () => {
  browser.layout("#a", { x: 100, y: 100, width: 100, height: 100 });
  expect(attachA({ density: 1 }).particle.mass).toBe(1);
});

test("at density 1, a 200 × 100 element has mass 4, from its longer side squared", () => {
  browser.layout("#a", { x: 100, y: 100, width: 200, height: 100 });
  expect(attachA({ density: 1 }).particle.mass).toBe(4);
});

test("with a manual radius, mass follows the radius, not the box", () => {
  browser.layout("#a", { x: 100, y: 100, width: 200, height: 100 });
  expect(attachA({ density: 1, radius: 25 }).particle.mass).toBe(0.25);
});

test("a resize changes mass on the next frame", () => {
  browser.layout("#a", { x: 100, y: 100, width: 100, height: 100 });
  const { particle } = attachA({ density: 2 });
  expect(particle.mass).toBe(2);

  browser.resize("#a", { x: 100, y: 100, width: 200, height: 200 });
  browser.frame();

  expect(particle.mass).toBe(8);
});

test("a 0 × 0 element still has a little mass, and is not fixed", () => {
  browser.layout("#a", { x: 100, y: 100, width: 0, height: 0 });
  const { particle } = attachA({ density: 1 });
  expect(particle.mass).toBeCloseTo(1 / 2500, 10);
  expect(particle.fixed).toBe(false);
});

test("inside a frame scaled by half, mass is a quarter", () => {
  // Laid out 100 × 100 in the frame, so drawn 50 × 50 in the World.
  browser.layout("#frame", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 100, y: 100, width: 100, height: 100 });
  mount(<World data-world />);
  const frame = document.createElement("div");
  frame.id = "frame";
  frame.style.transform = "matrix(0.5, 0, 0, 0.5, 0, 0)";
  frame.style.transformOrigin = "0px 0px";
  element("[data-world]").append(frame);
  const a = document.createElement("div");
  a.id = "a";
  frame.append(a);
  let attachment: Attachment | undefined;
  act(() => {
    attachment = attachParticle(a, { density: 1 });
  });

  expect(attachment!.particle.mass).toBe(0.25);
});

test("given both a mass and a density, which the types forbid, the mass wins", () => {
  browser.layout("#a", { x: 100, y: 100, width: 200, height: 200 });
  // @ts-expect-error: a mass or a density, not both.
  expect(attachA({ mass: 3, density: 1 }).particle.mass).toBe(3);
});

test("a mass or a density may be left undefined beside the other", () => {
  browser.layout("#a", { x: 100, y: 100, width: 200, height: 200 });
  expect(attachA({ mass: undefined, density: 1 }).particle.mass).toBe(4);
});

test("a Particle given a density takes its mass from its radius", () => {
  browser.layout("#a", { x: 100, y: 100, width: 200, height: 100 });
  mount(
    <World data-world>
      <Particle id="a" density={0.5} />
    </World>,
  );
  expect(getWorld(element("[data-world]"))!.particles[0]!.mass).toBe(2);
});

test("adopted with a density, each child's mass comes from its own radius, and changes in place", async () => {
  browser.layout("#a", { x: 0, y: 0, width: 100, height: 100 });
  browser.layout("#b", { x: 200, y: 0, width: 200, height: 200 });
  const scene = (density: number) => (
    <World data-world adopt={{ density }}>
      <div id="a" />
      <div id="b" />
    </World>
  );
  mount(scene(1));
  const [a, b] = getWorld(element("[data-world]"))!.particles;
  expect(a!.mass).toBe(1);
  expect(b!.mass).toBe(4);

  await rerenderAndObserve(scene(0.5));

  expect(getWorld(element("[data-world]"))!.particles).toEqual([a, b]);
  expect(a!.mass).toBe(0.5);
  expect(b!.mass).toBe(2);
});
