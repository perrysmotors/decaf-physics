import {
  collide,
  createParticle,
  createWorld,
  gravity,
  step,
} from "decaf-physics";
import type { Particle, ParticleOptions } from "decaf-physics";
import { expect, test } from "vitest";

const dt = 1 / 60;

function worldWith(...options: ParticleOptions[]) {
  const world = createWorld();
  const particles = options.map((option) => createParticle(option));
  world.particles.push(...particles);
  return { world, particles };
}

function gap(a: Particle, b: Particle) {
  return Math.hypot(b.x - a.x, b.y - a.y) - a.radius - b.radius;
}

test("overlapping particles push apart gradually, not in one jump", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10 },
    { x: 12, y: 0, radius: 10 },
  );
  const [a, b] = particles as [Particle, Particle];
  world.constraints.push(collide());

  // 8 px of overlap to begin with.
  step(world, dt);
  expect(gap(a, b)).toBeLessThan(0);
  expect(gap(a, b)).toBeGreaterThan(-8);

  for (let i = 0; i < 30; i++) step(world, dt);
  expect(gap(a, b)).toBeGreaterThanOrEqual(0);
  // Pushed apart along the line between them, and nowhere else.
  expect(a.y).toBe(0);
  expect(b.y).toBe(0);
  expect(a.x).toBeLessThan(0);
  expect(b.x).toBeGreaterThan(12);
});

test("mass decides how the correction is shared", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10, mass: 3 },
    { x: 12, y: 0, radius: 10, mass: 1 },
  );
  const [heavy, light] = particles as [Particle, Particle];
  world.constraints.push(collide());

  step(world, dt);

  // Three times the mass, a third of the distance.
  expect(heavy.x).toBeLessThan(0);
  expect(light.x - 12).toBeCloseTo(-heavy.x * 3, 10);
});

test("a fixed particle never moves and the other takes the whole correction", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10, fixed: true },
    { x: 12, y: 0, radius: 10, mass: 1 },
    // Even far heavier than what it is fixed against.
    { x: -12, y: 0, radius: 10, mass: 1000 },
  );
  const [fixed, light, heavy] = particles as [Particle, Particle, Particle];
  world.constraints.push(collide());

  step(world, dt);
  const lightMoved = light.x - 12;
  const heavyMoved = heavy.x + 12;
  expect(lightMoved).toBeGreaterThan(0);
  expect(heavyMoved).toBeCloseTo(-lightMoved, 10);

  for (let i = 0; i < 60; i++) step(world, dt);
  expect(fixed.x).toBe(0);
  expect(fixed.y).toBe(0);
  expect(gap(fixed, light)).toBeGreaterThanOrEqual(0);
  expect(gap(fixed, heavy)).toBeGreaterThanOrEqual(0);
});

test("two fixed particles that overlap both stay put", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10, fixed: true },
    { x: 5, y: 0, radius: 10, fixed: true },
  );
  world.constraints.push(collide());

  step(world, dt);

  expect(particles.map(({ x, y }) => [x, y])).toEqual([
    [0, 0],
    [5, 0],
  ]);
});

test("particles at exactly the same position separate the same way every time, with no NaN", () => {
  const run = () => {
    const { world, particles } = worldWith(
      { x: 50, y: 50, radius: 10 },
      { x: 50, y: 50, radius: 10 },
      { x: 50, y: 50, radius: 10 },
    );
    world.constraints.push(collide());
    for (let i = 0; i < 60; i++) step(world, dt);
    return particles;
  };

  const particles = run();
  const [a, b, c] = particles as [Particle, Particle, Particle];
  expect(particles.flatMap(({ x, y }) => [x, y]).every(Number.isFinite)).toBe(
    true,
  );
  expect(gap(a, b)).toBeGreaterThanOrEqual(0);
  expect(gap(a, c)).toBeGreaterThanOrEqual(0);
  expect(gap(b, c)).toBeGreaterThanOrEqual(0);
  expect(run().map(({ x, y }) => [x, y])).toEqual(
    particles.map(({ x, y }) => [x, y]),
  );
});

test("zero mass and zero radius produce finite numbers", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10, mass: 0 },
    { x: 5, y: 0, radius: 10, mass: 0 },
    { x: 5, y: 0, radius: 10, mass: 1 },
    { x: 3, y: 3, radius: 0 },
    { x: 3, y: 3, radius: 0, mass: 0 },
    { x: 0, y: 0, radius: 0, mass: 0 },
  );
  world.constraints.push(collide());

  for (let i = 0; i < 60; i++) step(world, dt);

  expect(particles.flatMap(({ x, y }) => [x, y]).every(Number.isFinite)).toBe(
    true,
  );
});

test("a particle with collides off is ignored, and can opt back in", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10 },
    { x: 12, y: 0, radius: 10, collides: false },
  );
  const [a, ghost] = particles as [Particle, Particle];
  world.constraints.push(collide());

  for (let i = 0; i < 10; i++) step(world, dt);
  expect([a.x, ghost.x]).toEqual([0, 12]);

  ghost.collides = true;
  step(world, dt);
  expect(a.x).toBeLessThan(0);
  expect(ghost.x).toBeGreaterThan(12);
});

test("adding and removing particles mid-simulation misses no pairs", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10 },
    { x: 100, y: 0, radius: 10 },
    { x: 200, y: 0, radius: 10 },
  );
  const [first, middle, last] = particles as [Particle, Particle, Particle];
  world.constraints.push(collide());
  step(world, dt);

  // A newcomer overlapping the last particle is caught on the next Step.
  const newcomer = createParticle({ x: 212, y: 0, radius: 10 });
  world.particles.push(newcomer);
  step(world, dt);
  expect(newcomer.x).toBeGreaterThan(212);
  expect(last.x).toBeLessThan(200);

  // Removing one from the middle leaves the pairs either side still checked.
  world.particles.splice(world.particles.indexOf(middle), 1);
  // Move the first particle so it now overlaps the last.
  const start = last.x - 12;
  first.x = first.px = start;
  const newcomerBefore = newcomer.x;
  step(world, dt);
  // Each end overlaps only the last particle, so each moving outwards shows
  // its pair was checked.
  expect(first.x).toBeLessThan(start);
  expect(newcomer.x).toBeGreaterThan(newcomerBefore);
});

test("a Collision is reported once when a pair starts touching, and again only after they part", () => {
  // Two fixed particles that overlap stay touching for as long as they are
  // left there.
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10, fixed: true },
    { x: 15, y: 0, radius: 10, fixed: true },
  );
  const [a, b] = particles as [Particle, Particle];
  const collisions: [Particle, Particle][] = [];
  world.constraints.push(
    collide({ onCollide: (a, b) => collisions.push([a, b]) }),
  );

  for (let i = 0; i < 60; i++) step(world, dt);
  expect(collisions).toEqual([[a, b]]);

  // Parted for one Step, then together again: a second contact.
  b.x = b.px = 50;
  step(world, dt);
  b.x = b.px = 15;
  for (let i = 0; i < 60; i++) step(world, dt);
  expect(collisions).toEqual([
    [a, b],
    [a, b],
  ]);
});

test("a particle resting on another reports no more Collisions while it rests", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10, fixed: true },
    { x: 0, y: -30, radius: 10 },
  );
  const [floor, ball] = particles as [Particle, Particle];
  let collisions = 0;
  world.forces.push(gravity({ x: 0, y: 500 }));
  world.constraints.push(collide({ onCollide: () => collisions++ }));

  // The ball lands, bounces, and settles on top.
  for (let i = 0; i < 100; i++) step(world, dt);
  const landings = collisions;
  expect(landings).toBeGreaterThan(0);

  // Many Steps in resting contact add nothing.
  for (let i = 0; i < 300; i++) {
    step(world, dt);
    expect(gap(floor, ball)).toBeLessThan(0);
  }
  expect(collisions).toBe(landings);
});

test("no Collision is reported for particles that never touch", () => {
  const { world } = worldWith(
    { x: 0, y: 0, radius: 10 },
    { x: 20, y: 0, radius: 10 },
    { x: 40, y: 0, radius: 10, collides: false },
    { x: 45, y: 0, radius: 10 },
  );
  let collisions = 0;
  world.constraints.push(collide({ onCollide: () => collisions++ }));

  for (let i = 0; i < 10; i++) step(world, dt);

  // The first two only just meet, and the last overlaps one that opted out.
  expect(collisions).toBe(0);
});

test("the on-collide callback is read live on every Step", () => {
  const { world, particles } = worldWith(
    { x: 0, y: 0, radius: 10 },
    { x: 100, y: 0, radius: 10 },
  );
  const [, mover] = particles as [Particle, Particle];
  const options: { onCollide?: () => void } = {};
  world.constraints.push(collide(options));
  let collisions = 0;
  options.onCollide = () => collisions++;

  mover.x = mover.px = 15;
  step(world, dt);

  expect(collisions).toBe(1);
});

/**
 * A World with drag 0 and collide, recording the speed of each Collision. Each
 * particle is thrown at its `velocity` in px/s.
 */
function thrownTogether(
  throws: { x: number; y: number; velocity: { x: number; y: number } }[],
  dt = 1 / 60,
) {
  const world = createWorld({ drag: 0 });
  for (const { x, y, velocity } of throws) {
    const particle = createParticle({ x, y, radius: 10 });
    particle.px = x - velocity.x * dt;
    particle.py = y - velocity.y * dt;
    world.particles.push(particle);
  }
  const speeds: number[] = [];
  world.constraints.push(
    collide({ onCollide: (_a, _b, collision) => speeds.push(collision.speed) }),
  );
  return { world, speeds };
}

/** Two particles thrown head-on, at 300 and 200 px/s. */
function headOn(dt = 1 / 60) {
  const { world, speeds } = thrownTogether(
    [
      { x: 0, y: 0, velocity: { x: 300, y: 0 } },
      { x: 113, y: 0, velocity: { x: -200, y: 0 } },
    ],
    dt,
  );
  // They meet after about 0.19 s.
  for (let t = 0; t < 0.5; t += dt) step(world, dt);
  return speeds;
}

test("a head-on Collision reports the pair's closing speed", () => {
  const speeds = headOn();

  expect(speeds).toHaveLength(1);
  expect(speeds[0]).toBeGreaterThan(500 * 0.97);
  expect(speeds[0]).toBeLessThan(500 * 1.03);
});

test("a glancing touch reports a much smaller closing speed", () => {
  // Passing side by side at 500 px/s, with only a sliver of overlap.
  const { world, speeds } = thrownTogether([
    { x: 0, y: 0, velocity: { x: 500, y: 0 } },
    { x: 200, y: 19.5, velocity: { x: 0, y: 0 } },
  ]);
  for (let i = 0; i < 60; i++) step(world, 1 / 60);

  expect(speeds.length).toBeGreaterThan(0);
  expect(speeds[0]).toBeLessThan(100);
});

test("the same throw reports the same closing speed at different Step lengths", () => {
  const [at60] = headOn(1 / 60);
  const [at120] = headOn(1 / 120);

  expect(at60).toBeDefined();
  expect(at120).toBeDefined();
  expect(Math.abs(at60! - at120!)).toBeLessThan(500 * 0.03);
});

test("a pair that starts out overlapping and not approaching reports a closing speed of 0", () => {
  const { world, speeds } = thrownTogether([
    { x: 0, y: 0, velocity: { x: 0, y: 0 } },
    { x: 12, y: 0, velocity: { x: 0, y: 0 } },
  ]);
  step(world, 1 / 60);

  expect(speeds).toEqual([0]);
});

test("a pair moving apart as it starts touching reports a closing speed of 0", () => {
  const { world, speeds } = thrownTogether([
    { x: 0, y: 0, velocity: { x: -100, y: 0 } },
    { x: 12, y: 0, velocity: { x: 100, y: 0 } },
  ]);
  step(world, 1 / 60);

  expect(speeds).toEqual([0]);
});

test("a coincident pair reports a closing speed of 0", () => {
  const { world, speeds } = thrownTogether([
    { x: 50, y: 50, velocity: { x: 100, y: 0 } },
    { x: 50, y: 50, velocity: { x: 0, y: 0 } },
  ]);
  // Both land on the same spot this Step.
  world.particles[1]!.x = world.particles[1]!.px = 50 + 100 / 60;
  step(world, 1 / 60);

  expect(speeds).toEqual([0]);
});

test("a push from one pair doesn't count towards another pair's closing speed in the same Step", () => {
  // In a row, none moving. The first two overlap a lot, and pushing them
  // apart moves the middle one towards the last, which it just touches.
  const { world, speeds } = thrownTogether([
    { x: 0, y: 0, velocity: { x: 0, y: 0 } },
    { x: 10, y: 0, velocity: { x: 0, y: 0 } },
    { x: 29, y: 0, velocity: { x: 0, y: 0 } },
  ]);
  step(world, 1 / 60);

  expect(speeds).toEqual([0, 0]);
});
