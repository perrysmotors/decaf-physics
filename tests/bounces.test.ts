import {
  createParticle,
  createWorld,
  edges,
  gravity,
  step,
  type Bounce,
  type Particle,
} from "decaf-physics";
import { expect, test } from "vitest";

const BOUNDS = { x: 0, y: 0, width: 400, height: 300 };

/**
 * A World with drag 0 and bouncing edges, recording each Bounce it reports.
 * The particle is thrown at `velocity` px/s from `at`.
 */
function thrown(
  at: { x: number; y: number },
  velocity: { x: number; y: number },
  dt = 1 / 60,
) {
  const world = createWorld({ drag: 0 });
  const particle = createParticle({ ...at, radius: 10 });
  particle.px = at.x - velocity.x * dt;
  particle.py = at.y - velocity.y * dt;
  world.particles.push(particle);
  const bounces: { particle: Particle; bounce: Bounce }[] = [];
  world.constraints.push(
    edges(BOUNDS, "bounce", {
      onBounce: (particle, bounce) => bounces.push({ particle, bounce }),
    }),
  );
  return { world, particle, bounces };
}

test("a particle thrown at an edge reports one bounce, at the speed it was thrown", () => {
  const { world, particle, bounces } = thrown(
    { x: 200, y: 150 },
    { x: 500, y: 0 },
  );
  // Reaches the right edge in under half a second, and is well clear of the
  // left one by then.
  for (let i = 0; i < 30; i++) step(world, 1 / 60);

  expect(bounces).toHaveLength(1);
  expect(bounces[0]!.particle).toBe(particle);
  expect(bounces[0]!.bounce.edge).toBe("right");
  expect(bounces[0]!.bounce.speed).toBeCloseTo(500, -1);
});

test.each([
  ["left", { x: -500, y: 0 }],
  ["right", { x: 500, y: 0 }],
  ["top", { x: 0, y: -500 }],
  ["bottom", { x: 0, y: 500 }],
] as const)("a bounce off the %s edge names it", (edge, velocity) => {
  const { world, bounces } = thrown({ x: 200, y: 150 }, velocity);
  for (let i = 0; i < 30; i++) step(world, 1 / 60);

  expect(bounces.map(({ bounce }) => bounce.edge)).toEqual([edge]);
});

/** A particle dropped under gravity at the default drag, recording its Bounces. */
function dropped() {
  const world = createWorld({ drag: 1 });
  // Starting off the Step grid, so it never lands exactly on the floor.
  const particle = createParticle({ x: 200, y: 37, radius: 10 });
  world.particles.push(particle);
  world.forces.push(gravity({ x: 0, y: 1000 }));
  const bounces: Bounce[] = [];
  world.constraints.push(
    edges(BOUNDS, "bounce", { onBounce: (_, bounce) => bounces.push(bounce) }),
  );
  return { world, bounces };
}

test("a particle dropped under gravity bounces several times as it settles, each time slower", () => {
  const { world, bounces } = dropped();
  for (let i = 0; i < 600; i++) step(world, 1 / 60);

  expect(bounces.length).toBeGreaterThan(3);
  for (const [index, bounce] of bounces.entries()) {
    expect(bounce.edge).toBe("bottom");
    if (index > 0) expect(bounce.speed).toBeLessThan(bounces[index - 1]!.speed);
  }
});

test("a particle resting on the floor reports no bounces", () => {
  const { world, bounces } = dropped();
  // Long enough to stop bouncing.
  for (let i = 0; i < 600; i++) step(world, 1 / 60);
  const settled = bounces.length;

  for (let i = 0; i < 600; i++) step(world, 1 / 60);
  expect(bounces).toHaveLength(settled);
});

test.each([
  // Both reach their edge during the same Step, a pixel past it.
  ["right", { x: 201, y: 151 }, { x: 950, y: 700 }, 950],
  ["bottom", { x: 251, y: 101 }, { x: 700, y: 950 }, 950],
] as const)(
  "a corner hit is one bounce, off the %s edge it was heading towards faster",
  (edge, at, velocity, speed) => {
    const { world, bounces } = thrown(at, velocity);
    for (let i = 0; i < 13; i++) step(world, 1 / 60);

    expect(bounces).toHaveLength(1);
    expect(bounces[0]!.bounce.edge).toBe(edge);
    expect(bounces[0]!.bounce.speed).toBeCloseTo(speed, 0);
  },
);

test("the same throw reports the same speed at Step lengths of 1/60 and 1/120", () => {
  const speeds = [1 / 60, 1 / 120].map((dt) => {
    const { world, bounces } = thrown({ x: 200, y: 150 }, { x: 500, y: 0 }, dt);
    for (let t = 0; t < 0.5; t += dt) step(world, dt);
    expect(bounces).toHaveLength(1);
    return bounces[0]!.bounce.speed;
  });

  expect(speeds[1]).toBeCloseTo(speeds[0]!, 0);
});

test("wrap mode reports no bounces", () => {
  const world = createWorld({ drag: 0 });
  const particle = createParticle({ x: 200, y: 150, radius: 10 });
  particle.px = 190;
  world.particles.push(particle);
  const bounces: Bounce[] = [];
  world.constraints.push(
    edges(BOUNDS, "wrap", { onBounce: (_, bounce) => bounces.push(bounce) }),
  );
  // 10 px a Step: out through the right edge and in again on the left.
  for (let i = 0; i < 30; i++) step(world, 1 / 60);

  expect(particle.x).toBeLessThan(200);
  expect(bounces).toEqual([]);
});

test("a fixed particle beyond an edge reports no bounces", () => {
  const { world, particle, bounces } = thrown(
    { x: 395, y: 150 },
    { x: 500, y: 0 },
  );
  particle.mass = 0;
  for (let i = 0; i < 30; i++) step(world, 1 / 60);

  expect(bounces).toEqual([]);
});
