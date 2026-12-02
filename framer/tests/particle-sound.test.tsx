// @vitest-environment jsdom
// A Particle's sound: Sound, or Edge Sound when it has one, set in its
// Sounds object, plays when the layer bounces off the World's edge, through
// the page's sound player. Never on the canvas, and never for visitors who
// reduce motion.
import { afterEach, beforeEach, expect, test } from "vitest";
import Particle from "../src/Particle.js";
import World from "../src/World.js";
import { resetSoundPlayer } from "../src/sound.js";
import { fakeAudio, gesture, settle } from "./audio.js";
import { controlsIn, controlsOf, isShownAmong, setStatic } from "./framer.js";
import { fakePage, layout, mount } from "./page.js";

const TICK = "https://framerusercontent.com/assets/tick.mp3";
const CLONK = "https://framerusercontent.com/assets/clonk.mp3";

let page: ReturnType<typeof fakePage>;
let audio: ReturnType<typeof fakeAudio>;

beforeEach(() => {
  setStatic(false);
  page = fakePage();
  audio = fakeAudio();
  layout("[data-decaf-world]", { x: 0, y: 0, width: 600, height: 400 });
  layout("#stage", { x: 0, y: 0, width: 600, height: 400 });
  // About 150 px above the floor of a World with gravity 1000, so it lands
  // at about 550 px/s.
  layout(":has(> #a)", { x: 290, y: 230, width: 20, height: 20 });
});

afterEach(resetSoundPlayer);

/** A Particle with `sound` settings, falling to the floor. */
function dropped(sound: {
  sound?: string;
  edgeSound?: string;
  volume?: number;
}) {
  mount(
    <World
      gravity={1000}
      stage={
        <div id="stage">
          <Particle layer={<div id="a" />} sounds={sound} />
        </div>
      }
    />,
  );
}

test("a Particle with a Sound plays it when it bounces off the floor", async () => {
  dropped({ sound: TICK });
  gesture();
  await settle();
  page.frame(60);
  expect(audio.played.length).toBeGreaterThan(0);
  expect(audio.played[0]!.url).toBe(TICK);
  // A floor Bounce is not a hard one: quieter than Volume.
  expect(audio.played[0]!.gain).toBeGreaterThan(0);
  expect(audio.played[0]!.gain).toBeLessThan(0.5);
});

test("Edge Sound plays on a Bounce instead of Sound", async () => {
  dropped({ sound: TICK, edgeSound: CLONK });
  gesture();
  await settle();
  page.frame(60);
  expect(audio.played.length).toBeGreaterThan(0);
  expect(audio.played.every(({ url }) => url === CLONK)).toBe(true);
});

test("Edge Sound alone plays on a Bounce", async () => {
  dropped({ edgeSound: CLONK });
  gesture();
  await settle();
  page.frame(60);
  expect(audio.played[0]?.url).toBe(CLONK);
});

test("Volume scales the sound", async () => {
  // Two layers dropped side by side, from the same height.
  layout(":has(> #b)", { x: 90, y: 230, width: 20, height: 20 });
  mount(
    <World
      gravity={1000}
      stage={
        <div id="stage">
          <Particle layer={<div id="a" />} sounds={{ sound: TICK }} />
          <Particle
            layer={<div id="b" />}
            sounds={{ sound: TICK, volume: 0.5 }}
          />
        </div>
      }
    />,
  );
  gesture();
  await settle();
  page.frame(60);
  const [loud, quiet] = audio.played.slice(0, 2).map(({ gain }) => gain);
  expect(quiet).toBeCloseTo(loud! / 2);
});

test("a Particle with no sound fetches nothing and makes no audio", async () => {
  dropped({});
  gesture();
  await settle();
  page.frame(60);
  expect(audio.fetch).not.toHaveBeenCalled();
  expect(audio.contexts).toEqual([]);
});

test("Bounces before the first gesture play nothing, then or later", async () => {
  dropped({ sound: TICK });
  await settle();
  // It lands and settles on the floor.
  page.frame(240);
  gesture();
  await settle();
  page.frame(60);
  expect(audio.played).toEqual([]);
});

test("on the canvas, no player is made and nothing is fetched", async () => {
  setStatic(true);
  dropped({ sound: TICK, edgeSound: CLONK });
  gesture();
  await settle();
  page.frame(60);
  expect(audio.fetch).not.toHaveBeenCalled();
  expect(audio.contexts).toEqual([]);
});

test("with reduced motion, nothing plays", async () => {
  page.preferReducedMotion();
  dropped({ sound: TICK });
  gesture();
  await settle();
  page.frame(60);
  expect(audio.played).toEqual([]);
});

/** The controls inside the Particle's Sounds object. */
const soundsControls = () => controlsIn(Particle, "sounds");

test("the Particle's Sounds object holds Sound, Volume and Edge Sound", () => {
  expect(controlsOf(Particle).sounds).toMatchObject({
    type: "Object",
    title: "Sounds",
  });
  expect(Object.keys(soundsControls())).toEqual([
    "sound",
    "volume",
    "edgeSound",
  ]);
});

test("Sound and Edge Sound are file controls for audio, empty by default", () => {
  const controls = soundsControls();
  for (const [name, title] of [
    ["sound", "Sound"],
    ["edgeSound", "Edge Sound"],
  ] as const) {
    expect(controls[name]).toMatchObject({
      type: "File",
      title,
      allowedFileTypes: ["mp3", "wav", "ogg", "m4a"],
    });
    expect(controls[name]!.defaultValue).toBeUndefined();
  }
});

test("Volume runs from 0 to 1, defaults to 1, and shows only with a sound", () => {
  const controls = soundsControls();
  expect(controls.volume).toMatchObject({
    type: "Number",
    title: "Volume",
    min: 0,
    max: 1,
    defaultValue: 1,
  });
  const shown = (values: Record<string, unknown>) =>
    isShownAmong(controls, "volume", values);
  expect(shown({})).toBe(false);
  expect(shown({ sound: "", edgeSound: "" })).toBe(false);
  expect(shown({ sound: TICK })).toBe(true);
  expect(shown({ edgeSound: CLONK })).toBe(true);
});

test("the Sounds object sits after the particle's settings, before World", () => {
  const names = Object.keys(controlsOf(Particle));
  expect(
    names.slice(names.indexOf("draggable"), names.indexOf("world") + 1),
  ).toEqual(["draggable", "sounds", "world"]);
});
