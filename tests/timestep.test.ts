import { advance, createTimestep } from "decaf-physics";
import { expect, test } from "vitest";

/** Advances and records the timestep each Step was given. */
function run(timestep: ReturnType<typeof createTimestep>, elapsed: number) {
  const steps: number[] = [];
  const fraction = advance(timestep, elapsed, (dt) => steps.push(dt));
  return { steps, fraction };
}

test("one step of elapsed time runs one Step of that length", () => {
  const timestep = createTimestep({ step: 0.25 });

  const { steps, fraction } = run(timestep, 0.25);

  expect(steps).toEqual([0.25]);
  expect(fraction).toBe(0);
});

test("time shorter than a step runs no Step and carries over to the next call", () => {
  const timestep = createTimestep({ step: 0.25 });

  const first = run(timestep, 0.125);
  expect(first.steps).toEqual([]);
  expect(first.fraction).toBe(0.5);

  // The carried 0.125 s and this 0.125 s make one whole step.
  const second = run(timestep, 0.125);
  expect(second.steps).toEqual([0.25]);
  expect(second.fraction).toBe(0);
});

test("a long frame runs several Steps and reports the leftover as a fraction", () => {
  const timestep = createTimestep({ step: 0.25, maxFrame: 1 });

  const { steps, fraction } = run(timestep, 0.875);

  expect(steps).toEqual([0.25, 0.25, 0.25]);
  expect(fraction).toBe(0.5);
});

test("a very large gap is clamped and later calls do not fast-forward to catch up", () => {
  const timestep = createTimestep({ step: 0.25, maxFrame: 1 });

  // A tab hidden for a minute runs only one maximum frame of Steps.
  expect(run(timestep, 60).steps).toHaveLength(4);

  // Afterwards ordinary frames run ordinary numbers of Steps.
  expect(run(timestep, 0.25).steps).toHaveLength(1);
  expect(run(timestep, 0.5).steps).toHaveLength(2);
});

test("steps default to 1/60 s and frames are clamped to 0.25 s", () => {
  const timestep = createTimestep();

  const { steps } = run(timestep, 60);

  // 0.25 s of 1/60 s steps is 15 of them.
  expect(steps).toHaveLength(15);
  for (const dt of steps) expect(dt).toBe(1 / 60);
});

/** Irregular frame times: 144 Hz, 60 Hz, dropped frames, a stall, a hidden tab, zero and a clock that steps back. */
const frames = [
  1 / 144,
  1 / 144,
  1 / 60,
  0.05,
  0.001,
  0,
  1 / 30,
  0.3,
  60,
  1 / 144,
  -0.01,
  0.0167,
  0.0166,
  1 / 90,
  0.2,
  0.25,
  1 / 144,
];

test("the fraction is always between 0 and 1", () => {
  const timestep = createTimestep();

  for (const elapsed of frames) {
    const { fraction } = run(timestep, elapsed);
    expect(fraction).toBeGreaterThanOrEqual(0);
    expect(fraction).toBeLessThanOrEqual(1);
  }
});

test("the same sequence of elapsed times always runs the same number of Steps", () => {
  const counts = () => {
    const timestep = createTimestep();
    return frames.map((elapsed) => run(timestep, elapsed).steps.length);
  };

  const first = counts();
  expect(counts()).toEqual(first);
  // A sanity check that the sequence did run Steps, so the equality means something.
  expect(first.reduce((a, b) => a + b)).toBeGreaterThan(15);
});
