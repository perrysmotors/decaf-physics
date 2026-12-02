// @vitest-environment jsdom
// A Particle's Sound on Collisions: one sound per file per Collision, and a
// short cooldown after each sound a layer plays, so a falling pile sounds
// like a scatter, not a roar. Edge Sound is only for Bounces.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import Particle from "../src/Particle.js";
import World from "../src/World.js";
import {
  loadSounds,
  MIN_SOUND_SPEED,
  resetSoundPlayer,
  SOUND_COOLDOWN,
  soundOnBounce,
  soundOnCollide,
} from "../src/sound.js";
import { fakeAudio, gesture, settle } from "./audio.js";
import { setStatic } from "./framer.js";
import { fakePage, layout, mount } from "./page.js";

const TICK = "https://framerusercontent.com/assets/tick.mp3";
const CLONK = "https://framerusercontent.com/assets/clonk.mp3";

let page: ReturnType<typeof fakePage>;
let audio: ReturnType<typeof fakeAudio>;

type Sounds = { sound?: string; edgeSound?: string; volume?: number };

beforeEach(() => {
  setStatic(false);
  page = fakePage();
  audio = fakeAudio();
  layout("[data-decaf-world]", { x: 0, y: 0, width: 600, height: 400 });
  layout("#stage", { x: 0, y: 0, width: 600, height: 400 });
  // A fixed layer in the middle of the World, for the other to land on.
  layout(":has(> #below)", { x: 290, y: 200, width: 20, height: 20 });
});

afterEach(resetSoundPlayer);

/**
 * Layer `above` falls `gap` px onto fixed layer `below`, in a World with
 * gravity 1000 and no edges, so nothing Bounces. From 150 px it lands at
 * about 550 px/s.
 */
async function landing(above: Sounds, below: Sounds, gap = 150) {
  layout(":has(> #above)", { x: 290, y: 180 - gap, width: 20, height: 20 });
  mount(
    <World
      gravity={1000}
      edges="none"
      stage={
        <div id="stage">
          <Particle layer={<div id="above" />} sounds={above} />
          <Particle layer={<div id="below" />} fixed sounds={below} />
        </div>
      }
    />,
  );
  gesture();
  await settle();
  // Up to the frame in which it lands, sounds and all.
  for (let i = 0; i < 90 && audio.played.length === 0; i++) page.frame();
}

test("a Particle with a Sound plays it on a Collision, louder the harder", async () => {
  await landing({ sound: TICK }, {});
  expect(audio.played[0]?.url).toBe(TICK);
  // A fair knock, well short of Volume.
  expect(audio.played[0]!.gain).toBeGreaterThan(0.1);
  expect(audio.played[0]!.gain).toBeLessThan(0.5);
});

test("a gentle Collision, below the minimum speed, plays nothing", async () => {
  // From 3 px, it lands at well under 100 px/s.
  await landing({ sound: TICK }, { sound: TICK }, 3);
  page.frame(60);
  expect(audio.played).toEqual([]);
});

test("Edge Sound alone plays nothing on a Collision", async () => {
  await landing({ edgeSound: CLONK }, { edgeSound: CLONK });
  page.frame(60);
  expect(audio.played).toEqual([]);
});

test("two layers with the same file play it once", async () => {
  await landing({ sound: TICK }, { sound: TICK });
  expect(audio.played.map(({ url }) => url)).toEqual([TICK]);
});

test("two layers with different files play both, each at its own Volume", async () => {
  await landing({ sound: TICK }, { sound: CLONK, volume: 0.5 });
  expect(audio.played.map(({ url }) => url).sort()).toEqual([CLONK, TICK]);
  const gain = (url: string) =>
    audio.played.find((each) => each.url === url)!.gain;
  expect(gain(CLONK)).toBeCloseTo(gain(TICK) / 2);
});

test("with reduced motion, a Collision plays nothing", async () => {
  page.preferReducedMotion();
  await landing({ sound: TICK }, { sound: CLONK });
  page.frame(60);
  expect(audio.played).toEqual([]);
});

// The cooldown, at the sound module's own seam, with the clock in hand.
describe("cooldown", () => {
  const HARD = 2000;
  let a: object;
  let b: object;
  let now = 0;

  beforeEach(async () => {
    a = { name: "a" };
    b = { name: "b" };
    now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    loadSounds({ sound: TICK, edgeSound: CLONK });
    gesture();
    await settle();
  });

  const collide = (speed = HARD) => ({ speed });
  const bounce = (speed = HARD) => ({ speed, edge: "bottom" as const });

  test("within 60 ms a layer plays at most one sound", () => {
    soundOnBounce(a, { sound: TICK }, bounce());
    now += 30;
    soundOnCollide(a, { sound: TICK }, collide());
    soundOnBounce(a, { sound: TICK }, bounce());
    now += SOUND_COOLDOWN - 30 - 1;
    soundOnBounce(a, { sound: TICK }, bounce());
    expect(audio.played).toHaveLength(1);
    now += 1;
    soundOnBounce(a, { sound: TICK }, bounce());
    expect(audio.played).toHaveLength(2);
  });

  test("a Collision starts the cooldown for both layers", () => {
    const collision = collide();
    soundOnCollide(a, { sound: TICK }, collision);
    soundOnCollide(b, { sound: TICK }, collision);
    now += 30;
    soundOnBounce(b, { sound: TICK }, bounce());
    expect(audio.played).toHaveLength(1);
  });

  test("it starts for both, whichever layer is told of the Collision first", () => {
    // Only `a` plays, but `b` was told first.
    const collision = collide();
    soundOnCollide(b, {}, collision);
    soundOnCollide(a, { sound: TICK }, collision);
    now += 30;
    soundOnBounce(b, { edgeSound: CLONK }, bounce());
    expect(audio.played.map(({ url }) => url)).toEqual([TICK]);
  });

  test("a layer still cooling down is silent in a Collision; the other plays", () => {
    soundOnBounce(a, { edgeSound: CLONK }, bounce());
    now += 30;
    const collision = collide();
    soundOnCollide(a, { sound: TICK }, collision);
    soundOnCollide(b, { sound: TICK }, collision);
    expect(audio.played.map(({ url }) => url)).toEqual([CLONK, TICK]);
  });

  test("a Collision too gentle to play starts no cooldown", () => {
    const collision = collide(MIN_SOUND_SPEED / 2);
    soundOnCollide(a, { sound: TICK }, collision);
    soundOnCollide(b, { sound: TICK }, collision);
    soundOnBounce(b, { sound: TICK }, bounce());
    expect(audio.played).toHaveLength(1);
  });

  test("separate Collisions at the same moment each play", () => {
    // Two pairs meeting in the same Step: a pile landing.
    const c = { name: "c" };
    const d = { name: "d" };
    const first = collide();
    soundOnCollide(a, { sound: TICK }, first);
    soundOnCollide(b, { sound: TICK }, first);
    const second = collide();
    soundOnCollide(c, { sound: TICK }, second);
    soundOnCollide(d, { sound: TICK }, second);
    expect(audio.played).toHaveLength(2);
  });
});
