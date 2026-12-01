// @vitest-environment jsdom
// The page's sound player: a file played for a layer, at a speed, as a
// Collision or a Bounce. Audio is faked (see `audio.ts`); each test starts
// with a fresh page, and so a fresh player.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  FULL_VOLUME_SPEED,
  MIN_SOUND_SPEED,
  resetSoundPlayer,
  soundPlayer,
} from "../src/sound.js";
import { fakeAudio, gesture, settle } from "./audio.js";

const TICK = "https://framerusercontent.com/assets/tick.mp3";
const layer = {};

let audio: ReturnType<typeof fakeAudio>;

beforeEach(() => {
  audio = fakeAudio();
});

afterEach(() => {
  resetSoundPlayer();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A loaded file, ready to play: loaded, then the first gesture. */
async function ready(url = TICK) {
  soundPlayer().load(url);
  gesture();
  await settle();
}

test("after the first gesture, a Bounce plays its file", async () => {
  await ready();
  soundPlayer().play({
    url: TICK,
    layer,
    speed: 2000,
    volume: 1,
    kind: "bounce",
  });
  expect(audio.played).toMatchObject([{ url: TICK }]);
});

/** The gain a sound plays at, for a Bounce at `speed`, at Volume `volume`; 0 if silent. */
function gainAt(speed: number, volume = 1) {
  const before = audio.played.length;
  soundPlayer().play({ url: TICK, layer, speed, volume, kind: "bounce" });
  return audio.played[before]?.gain ?? 0;
}

test("below the minimum speed, nothing plays", async () => {
  await ready();
  gainAt(MIN_SOUND_SPEED - 1);
  gainAt(10);
  expect(audio.played).toEqual([]);
});

test("gain rises steadily from 0 to Volume between the two speeds", async () => {
  await ready();
  const gains = [0, 0.1, 0.25, 0.5, 0.75, 0.9].map((t) =>
    gainAt(MIN_SOUND_SPEED + t * (FULL_VOLUME_SPEED - MIN_SOUND_SPEED), 0.8),
  );
  expect(gains[0]).toBe(0);
  for (let i = 1; i < gains.length; i++) {
    expect(gains[i]).toBeGreaterThan(gains[i - 1]!);
  }
  expect(gains.at(-1)).toBeLessThan(0.8);
  // Not a straight line: halfway in speed is well under half the Volume.
  expect(gains[3]).toBeLessThan(0.3);
});

test("gain is Volume at and above the full-volume speed", async () => {
  await ready();
  expect(gainAt(FULL_VOLUME_SPEED, 0.6)).toBeCloseTo(0.6);
  expect(gainAt(FULL_VOLUME_SPEED * 3, 0.6)).toBeCloseTo(0.6);
  expect(gainAt(5000, 1)).toBeCloseTo(1);
});

test("each sound plays at a random rate between 0.95 and 1.05", async () => {
  await ready();
  const random = vi.spyOn(Math, "random");
  for (const value of [0, 0.5, 0.999999]) {
    random.mockReturnValueOnce(value);
    gainAt(2000);
  }
  const rates = audio.played.map((each) => each.rate);
  expect(rates[0]).toBeCloseTo(0.95);
  expect(rates[1]).toBeCloseTo(1);
  expect(rates[2]).toBeCloseTo(1.05);
  random.mockRestore();
  for (let i = 0; i < 50; i++) gainAt(2000);
  for (const { rate } of audio.played) {
    expect(rate).toBeGreaterThanOrEqual(0.95);
    expect(rate).toBeLessThanOrEqual(1.05);
  }
});

test("a file used by many layers is fetched and decoded once", async () => {
  for (let i = 0; i < 5; i++) soundPlayer().load(TICK);
  gesture();
  await settle();
  soundPlayer().load(TICK);
  await settle();
  expect(audio.fetch).toHaveBeenCalledTimes(1);
  expect(audio.decoded).toEqual([TICK]);
});

test("a file loaded after the first gesture is decoded too", async () => {
  soundPlayer().load("https://framerusercontent.com/assets/other.mp3");
  gesture();
  soundPlayer().load(TICK);
  await settle();
  gainAt(2000);
  expect(audio.played).toHaveLength(1);
});

test("a file that fails to fetch plays nothing and warns once", async () => {
  const MISSING = "https://framerusercontent.com/assets/missing.mp3";
  audio = fakeAudio({ unfetchable: [MISSING] });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  soundPlayer().load(MISSING);
  soundPlayer().load(MISSING);
  gesture();
  await settle();
  for (let i = 0; i < 3; i++) {
    soundPlayer().play({
      url: MISSING,
      layer,
      speed: 2000,
      volume: 1,
      kind: "bounce",
    });
  }
  expect(audio.played).toEqual([]);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]!.join(" ")).toContain(MISSING);
});

test("a file that fails to decode plays nothing and warns once", async () => {
  const BROKEN = "https://framerusercontent.com/assets/broken.mp3";
  audio = fakeAudio({ undecodable: [BROKEN] });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  soundPlayer().load(BROKEN);
  gesture();
  await settle();
  soundPlayer().load(BROKEN);
  gesture();
  await settle();
  soundPlayer().play({
    url: BROKEN,
    layer,
    speed: 2000,
    volume: 1,
    kind: "bounce",
  });
  expect(audio.played).toEqual([]);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]!.join(" ")).toContain(BROKEN);
});

test("before the first gesture there is no audio, and sounds are dropped", async () => {
  soundPlayer().load(TICK);
  await settle();
  // Fetched, but no AudioContext yet: Chrome would warn about one.
  expect(audio.fetch).toHaveBeenCalledTimes(1);
  expect(audio.contexts).toEqual([]);
  gainAt(2000);
  gainAt(2000);
  gesture();
  await settle();
  // Nothing plays later because of them.
  expect(audio.played).toEqual([]);
  gainAt(2000);
  expect(audio.played).toHaveLength(1);
});

test.each(["pointerdown", "pointerup", "keydown", "touchend"])(
  "%s is a first gesture",
  async (type) => {
    soundPlayer().load(TICK);
    gesture(type);
    await settle();
    expect(audio.contexts).toHaveLength(1);
  },
);

test("a pointer moving over the page is not a gesture", async () => {
  soundPlayer().load(TICK);
  gesture("pointermove");
  gesture("mousemove");
  await settle();
  expect(audio.contexts).toEqual([]);
});

test("a gesture counts even when the page stops it bubbling", async () => {
  soundPlayer().load(TICK);
  document.body.addEventListener("pointerdown", (event) =>
    event.stopPropagation(),
  );
  gesture();
  await settle();
  expect(audio.contexts).toHaveLength(1);
});

test("one AudioContext serves every gesture", async () => {
  await ready();
  gesture("pointerup");
  gesture("keydown");
  await settle();
  expect(audio.contexts).toHaveLength(1);
});

test("while the audio is suspended again, sounds are dropped until a gesture", async () => {
  await ready();
  audio.suspend();
  gainAt(2000);
  expect(audio.played).toEqual([]);
  gesture();
  await settle();
  expect(audio.played).toEqual([]);
  gainAt(2000);
  expect(audio.played).toHaveLength(1);
});

test("while the audio is interrupted, sounds are dropped until a gesture", async () => {
  await ready();
  audio.interrupt();
  gainAt(2000);
  expect(audio.played).toEqual([]);
  gesture();
  await settle();
  expect(audio.played).toEqual([]);
  gainAt(2000);
  expect(audio.played).toHaveLength(1);
});
