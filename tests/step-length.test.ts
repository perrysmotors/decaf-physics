import {
  attract,
  collide,
  createParticle,
  createWorld,
  edges,
  gravity,
  spring,
  step,
  tether,
  type Particle,
  type World,
} from "decaf-physics";
import { expect, test } from "vitest";

// Every Force and Constraint must play out the same whatever the Step length:
// a World run at 1/240 s Steps ends up where the same World at 1/60 s Steps
// does. Add a row here for each new Force or Constraint.
//
// Wander is random, so it is checked on average in wander.test.ts instead.
// `isStill` measures speed per Step on purpose and is left out.

/** Gives a particle a starting velocity in px/s, as Verlet stores it for `dt`. */
function launch(particle: Particle, vx: number, vy: number, dt: number) {
  particle.px = particle.x - vx * dt;
  particle.py = particle.y - vy * dt;
}

type Scene = {
  name: string;
  seconds: number;
  /**
   * Why this row does not yet hold. Its test is expected to fail, and goes
   * red once the behaviour is fixed: then delete this field.
   */
  known?: string;
  /** Builds the World for Steps of `dt` and returns the particles to compare. */
  build: (dt: number) => { world: World; watched: Particle[] };
};

const scenes: Scene[] = [
  {
    name: "gravity",
    seconds: 1,
    build: () => {
      const world = createWorld();
      const particle = createParticle();
      world.particles.push(particle);
      world.forces.push(gravity({ x: 0, y: 1000 }));
      return { world, watched: [particle] };
    },
  },
  {
    name: "drag",
    seconds: 1,
    build: (dt) => {
      const world = createWorld({ drag: 2 });
      const particle = createParticle();
      launch(particle, 600, -300, dt);
      world.particles.push(particle);
      return { world, watched: [particle] };
    },
  },
  {
    name: "attract",
    seconds: 1,
    build: () => {
      const world = createWorld({ drag: 1 });
      const particle = createParticle({ x: 150, y: 0 });
      world.particles.push(particle);
      world.forces.push(
        attract({ x: 0, y: 0 }, { strength: 800, radius: 300 }),
      );
      return { world, watched: [particle] };
    },
  },
  {
    name: "spring",
    seconds: 0.3,
    known:
      "the correction becomes speed, so with no drag the pair overshoots and rings at a rate set by the Step length",
    build: () => {
      const world = createWorld();
      const a = createParticle({ x: 0, y: 0 });
      const b = createParticle({ x: 100, y: 0 });
      world.particles.push(a, b);
      const pull = spring(a, b, { length: 40, stiffness: 5 });
      world.constraints.push(pull);
      return { world, watched: [a, b] };
    },
  },
  {
    name: "tether",
    seconds: 0.3,
    known: "as for spring",
    build: () => {
      const world = createWorld();
      const particle = createParticle({ x: 120, y: -80 });
      world.particles.push(particle);
      world.constraints.push(
        tether(particle, { x: 0, y: 0 }, { stiffness: 5 }),
      );
      return { world, watched: [particle] };
    },
  },
  {
    name: "edges that bounce",
    seconds: 1,
    build: (dt) => {
      const world = createWorld();
      const particle = createParticle({ x: 50, y: 50, radius: 10 });
      launch(particle, 400, 0, dt);
      world.particles.push(particle);
      world.constraints.push(
        edges({ x: 0, y: 0, width: 300, height: 100 }, "bounce"),
      );
      return { world, watched: [particle] };
    },
  },
  {
    name: "collide",
    seconds: 0.3,
    known:
      "an overlap is pushed apart over a set number of Steps, so a pair separates four times as fast at 1/240 s",
    build: () => {
      const world = createWorld();
      const a = createParticle({ x: 0, y: 0, radius: 20 });
      const b = createParticle({ x: 10, y: 0, radius: 20 });
      world.particles.push(a, b);
      world.constraints.push(collide());
      return { world, watched: [a, b] };
    },
  },
];

function play(scene: Scene, dt: number) {
  const { world, watched } = scene.build(dt);
  for (let i = 0; i < Math.round(scene.seconds / dt); i++) step(world, dt);
  return watched.map(({ x, y }) => ({ x, y }));
}

function playsOutTheSame(scene: Scene) {
  const start = scene.build(1 / 60).watched.map(({ x, y }) => ({ x, y }));
  const coarse = play(scene, 1 / 60);
  const fine = play(scene, 1 / 240);

  coarse.forEach((at, i) => {
    const moved = Math.hypot(at.x - start[i]!.x, at.y - start[i]!.y);
    const apart = Math.hypot(at.x - fine[i]!.x, at.y - fine[i]!.y);
    // Within 5% of how far it moved, or a pixel for a short move.
    expect(apart).toBeLessThan(Math.max(1, moved * 0.05));
  });
}

const name = "$name plays out the same at 1/60 s and 1/240 s Steps";
test.each(scenes.filter((scene) => !scene.known))(name, playsOutTheSame);
// Known gaps: see each row's `known`.
test.fails.each(scenes.filter((scene) => scene.known))(name, playsOutTheSame);
