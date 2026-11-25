import {
  createParticle,
  createWorld,
  spring,
  step,
  tether,
} from "decaf-physics";
import { expect, test } from "vitest";

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

test("a spring pulls two particles towards a set distance apart", () => {
  const world = createWorld({ drag: 2 });
  const a = createParticle({ x: 0, y: 0 });
  const b = createParticle({ x: 100, y: 0 });
  world.particles.push(a, b);
  world.constraints.push(spring(a, b, { length: 50, stiffness: 10 }));

  for (let i = 0; i < 600; i++) step(world, 1 / 60);

  expect(distance(a, b)).toBeCloseTo(50, 3);
  // Equal masses meet in the middle.
  expect((a.x + b.x) / 2).toBeCloseTo(50, 3);
  expect(a.y).toBeCloseTo(0, 10);
});

test("a spring between coincident particles separates them without NaN", () => {
  const world = createWorld({ drag: 2 });
  const a = createParticle({ x: 30, y: 40 });
  const b = createParticle({ x: 30, y: 40 });
  world.particles.push(a, b);
  world.constraints.push(spring(a, b, { length: 20 }));

  step(world, 1 / 60);
  for (const value of [a.x, a.y, b.x, b.y])
    expect(Number.isFinite(value)).toBe(true);
  expect(distance(a, b)).toBeGreaterThan(0);

  for (let i = 0; i < 600; i++) step(world, 1 / 60);
  expect(distance(a, b)).toBeCloseTo(20, 3);
});

test("a coincident spring of zero length stays put without NaN", () => {
  const world = createWorld();
  const a = createParticle({ x: 5, y: 5 });
  const b = createParticle({ x: 5, y: 5 });
  world.particles.push(a, b);
  world.constraints.push(spring(a, b));

  for (let i = 0; i < 10; i++) step(world, 1 / 60);

  expect([a.x, a.y, b.x, b.y]).toEqual([5, 5, 5, 5]);
});

test("a spring never moves a fixed end, and shares its pull by mass", () => {
  const world = createWorld({ drag: 2 });
  const fixed = createParticle({ x: 0, y: 0, fixed: true });
  const free = createParticle({ x: 0, y: 100 });
  world.particles.push(fixed, free);
  world.constraints.push(spring(fixed, free, { length: 40 }));

  for (let i = 0; i < 600; i++) step(world, 1 / 60);
  expect(fixed.x).toBe(0);
  expect(fixed.y).toBe(0);
  expect(free.y).toBeCloseTo(40, 3);

  // A particle three times as heavy moves a third as far.
  const light = createParticle({ x: 0, y: 0 });
  const heavy = createParticle({ x: 100, y: 0, mass: 3 });
  const pair = createWorld();
  pair.particles.push(light, heavy);
  pair.constraints.push(spring(light, heavy, { length: 60 }));
  step(pair, 1 / 60);
  expect(light.x).toBeGreaterThan(0); // pulled towards the heavy one
  expect(light.x / (heavy.x - 100)).toBeCloseTo(-3, 10);
});

test("a spring's length defaults to the distance when made, and its options are read live", () => {
  const world = createWorld({ drag: 2 });
  const a = createParticle({ x: 0, y: 0 });
  const b = createParticle({ x: 30, y: 40 });
  world.particles.push(a, b);
  const options: { length?: number; stiffness?: number } = {};
  world.constraints.push(spring(a, b, options));

  for (let i = 0; i < 60; i++) step(world, 1 / 60);
  expect(distance(a, b)).toBeCloseTo(50, 10);

  options.length = 80;
  for (let i = 0; i < 600; i++) step(world, 1 / 60);
  expect(distance(a, b)).toBeCloseTo(80, 3);

  // Zero stiffness is slack: nothing is pulled.
  options.stiffness = 0;
  options.length = 10;
  const before = distance(a, b);
  step(world, 1 / 60);
  expect(distance(a, b)).toBeCloseTo(before, 3);
});

test("a tethered particle that is displaced returns to its Home", () => {
  const world = createWorld();
  const home = { x: 100, y: 50 };
  const particle = createParticle({ x: 100, y: 50 });
  world.particles.push(particle);
  world.constraints.push(tether(particle, home, { stiffness: 8 }));

  // Pushed away and sent off at speed.
  particle.x = 160;
  particle.y = 10;
  particle.px = 150;
  particle.py = 20;
  for (let i = 0; i < 600; i++) step(world, 1 / 60);

  expect(particle.x).toBeCloseTo(100, 3);
  expect(particle.y).toBeCloseTo(50, 3);
});

test("a tether's Home and stiffness are read live on every Step", () => {
  const world = createWorld({ drag: 2 });
  const home = { x: 0, y: 0 };
  const options = { stiffness: 8 };
  const particle = createParticle();
  world.particles.push(particle);
  world.constraints.push(tether(particle, home, options));

  home.x = 40;
  home.y = -30;
  for (let i = 0; i < 600; i++) step(world, 1 / 60);
  expect(particle.x).toBeCloseTo(40, 3);
  expect(particle.y).toBeCloseTo(-30, 3);

  // Zero stiffness turns the tether off.
  options.stiffness = 0;
  home.x = 500;
  step(world, 1 / 60);
  expect(particle.x).toBeCloseTo(40, 3);
});

test("a tether never moves a fixed particle", () => {
  const world = createWorld();
  const particle = createParticle({ x: 10, y: 20, fixed: true });
  world.particles.push(particle);
  world.constraints.push(tether(particle, { x: 90, y: 90 }, { stiffness: 8 }));

  for (let i = 0; i < 10; i++) step(world, 1 / 60);

  expect(particle.x).toBe(10);
  expect(particle.y).toBe(20);
});
