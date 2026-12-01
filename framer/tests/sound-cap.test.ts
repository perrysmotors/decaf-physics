// @vitest-environment jsdom
// The page's sound player plays at most 8 sounds at once, and the loudest
// are the ones heard. Audio is faked (see `audio.ts`).
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { resetSoundPlayer, soundPlayer } from "../src/sound.js";
import { fakeAudio, gesture, settle } from "./audio.js";

const TICK = "https://framerusercontent.com/assets/tick.mp3";

let audio: ReturnType<typeof fakeAudio>;

beforeEach(async () => {
  audio = fakeAudio();
  soundPlayer().load(TICK);
  gesture();
  await settle();
});

afterEach(() => {
  resetSoundPlayer();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Plays a Collision's sound at `speed`, each for a layer of its own. */
function collide(speed: number) {
  soundPlayer().play({
    url: TICK,
    layer: {},
    speed,
    volume: 1,
    kind: "collision",
  });
}

test("however many Collisions come at once, no more than 8 sounds play", () => {
  for (let i = 0; i < 12; i++) {
    collide(2000);
    expect(audio.playing().length).toBeLessThanOrEqual(8);
  }
  expect(audio.playing()).toHaveLength(8);
});

test("when 8 are playing, a sound quieter than all of them is dropped", () => {
  for (let i = 0; i < 8; i++) collide(800 + i * 50);
  collide(500);
  expect(audio.played).toHaveLength(8);
  expect(audio.playing()).toHaveLength(8);
});

test("when 8 are playing, a louder sound replaces the quietest, which fades out", () => {
  const speeds = [900, 700, 800, 400, 600, 950, 850, 750];
  for (const speed of speeds) collide(speed);
  const quietest = audio.played[3]!;
  const others = audio.played.filter((sound) => sound !== quietest);

  collide(600);

  expect(audio.played).toHaveLength(9);
  expect(audio.playing()).toHaveLength(8);
  expect(audio.playing()).not.toContain(quietest);
  expect(audio.playing()).toContain(audio.played[8]);
  for (const sound of others) expect(sound.stoppedAt).toBeUndefined();
  // Not stopped dead: its gain ramps from where it was to 0 over a few
  // milliseconds, and it stops when the ramp ends.
  const [from, to] = quietest.ramps;
  expect(from).toEqual({ value: quietest.gain, at: 0 });
  expect(to!.value).toBe(0);
  expect(to!.at).toBeGreaterThan(0.001);
  expect(to!.at).toBeLessThanOrEqual(0.02);
  expect(quietest.stoppedAt).toBe(to!.at);
});

test("a sound that has ended no longer counts towards the 8", () => {
  for (let i = 0; i < 8; i++) collide(900);
  audio.end(audio.played[2]!);
  expect(audio.playing()).toHaveLength(7);

  // Quieter than all those playing, but there's room for it now.
  collide(300);
  expect(audio.played).toHaveLength(9);
  expect(audio.playing()).toHaveLength(8);
  for (const sound of audio.played) expect(sound.stoppedAt).toBeUndefined();
});
