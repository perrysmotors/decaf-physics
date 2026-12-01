// @vitest-environment jsdom
// The sounds of the layers a World adopts: the Layers object has the same
// Sound, Volume and Edge Sound as a Particle, and its layers play them by
// the same rules.
import { adoptChildren } from "decaf-physics/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Emitter from "../src/Emitter.js";
import Particle from "../src/Particle.js";
import World from "../src/World.js";
import { resetSoundPlayer, type SoundSettings } from "../src/sound.js";
import { fakeAudio, gesture, settle } from "./audio.js";
import { controlsOf, setStatic } from "./framer.js";
import { fakePage, layout, mount, rerender } from "./page.js";

// Watched, to see what the World adopts its layers with, and how often.
vi.mock("decaf-physics/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("decaf-physics/react")>();
  return { ...actual, adoptChildren: vi.fn(actual.adoptChildren) };
});

const TICK = "https://framerusercontent.com/assets/tick.mp3";
const CLONK = "https://framerusercontent.com/assets/clonk.mp3";

let page: ReturnType<typeof fakePage>;
let audio: ReturnType<typeof fakeAudio>;

beforeEach(() => {
  vi.mocked(adoptChildren).mockClear();
  setStatic(false);
  page = fakePage();
  audio = fakeAudio();
  layout("[data-decaf-world]", { x: 0, y: 0, width: 600, height: 400 });
  layout("#stage", { x: 0, y: 0, width: 600, height: 400 });
  // About 150 px above the floor of a World with gravity 1000, so it lands
  // at about 550 px/s.
  layout("#a", { x: 290, y: 230, width: 20, height: 20 });
});

afterEach(resetSoundPlayer);

/** A World adopting layer `#a`, with `sounds` in its Layers object, falling to the floor. */
function dropped(sounds: Partial<SoundSettings>) {
  mount(
    <World
      gravity={1000}
      particles={sounds}
      stage={
        <div id="stage">
          <div id="a" />
        </div>
      }
    />,
  );
}

test("an adopted layer plays the Layers object's Sound when it bounces off the floor", async () => {
  dropped({ sound: TICK });
  gesture();
  await settle();
  page.frame(60);
  expect(audio.played[0]?.url).toBe(TICK);
  expect(audio.played[0]!.gain).toBeGreaterThan(0);
  expect(audio.played[0]!.gain).toBeLessThan(0.5);
});

test("an adopted layer plays the Layers object's Edge Sound on a Bounce instead", async () => {
  dropped({ sound: TICK, edgeSound: CLONK });
  gesture();
  await settle();
  page.frame(60);
  expect(audio.played.length).toBeGreaterThan(0);
  expect(audio.played.every(({ url }) => url === CLONK)).toBe(true);
});

test("each adopted layer cools down on its own: two landing together both play", async () => {
  layout("#b", { x: 90, y: 230, width: 20, height: 20 });
  mount(
    <World
      gravity={1000}
      particles={{ sound: TICK }}
      stage={
        <div id="stage">
          <div id="a" />
          <div id="b" />
        </div>
      }
    />,
  );
  gesture();
  await settle();
  for (let i = 0; i < 90 && audio.played.length === 0; i++) page.frame();
  expect(audio.played).toHaveLength(2);
});

/**
 * Adopted layer `#a`, with `layers` sounds, falls 150 px onto a fixed
 * Particle with `own` sounds, in a World with no edges, so nothing
 * Bounces. It lands at about 550 px/s.
 */
async function landing(
  layers: Partial<SoundSettings>,
  own: Partial<SoundSettings>,
) {
  layout("#a", { x: 290, y: 30, width: 20, height: 20 });
  layout(":has(> #below)", { x: 290, y: 200, width: 20, height: 20 });
  mount(
    <World
      gravity={1000}
      edges="none"
      particles={layers}
      stage={
        <div id="stage">
          <div id="a" />
          <Particle layer={<div id="below" />} fixed {...own} />
        </div>
      }
    />,
  );
  gesture();
  await settle();
  // Up to the frame in which it lands, sounds and all.
  for (let i = 0; i < 90 && audio.played.length === 0; i++) page.frame();
}

test("an adopted layer plays the Layers object's Sound on a Collision", async () => {
  await landing({ sound: TICK }, {});
  expect(audio.played.map(({ url }) => url)).toEqual([TICK]);
});

test("an adopted layer and a Particle with the same file play it once", async () => {
  await landing({ sound: TICK }, { sound: TICK });
  page.frame(10);
  expect(audio.played.map(({ url }) => url)).toEqual([TICK]);
});

test("an adopted layer and a Particle with different files play both", async () => {
  await landing({ sound: TICK }, { sound: CLONK });
  expect(audio.played.map(({ url }) => url).sort()).toEqual([CLONK, TICK]);
});

test("changing a sound setting doesn't adopt the layers afresh, and adoptChildren is given no sound settings", async () => {
  const world = (sounds: Partial<SoundSettings>) => (
    <World
      gravity={1000}
      particles={sounds}
      stage={
        <div id="stage">
          <div id="a" />
        </div>
      }
    />
  );
  mount(world({ sound: TICK }));
  page.frame(10);
  rerender(world({ sound: TICK, volume: 0.5, edgeSound: CLONK }));
  gesture();
  await settle();
  page.frame(60);

  expect(adoptChildren).toHaveBeenCalledTimes(1);
  const [, given] = vi.mocked(adoptChildren).mock.calls[0]!;
  for (const name of ["sound", "volume", "edgeSound"]) {
    expect(given).not.toHaveProperty(name);
  }
  // The new Edge Sound plays on the Bounce.
  expect(audio.played[0]?.url).toBe(CLONK);
});

test("Bounces before the first gesture play nothing, then or later", async () => {
  dropped({ sound: TICK });
  await settle();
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

test("layers with no sound fetch nothing and make no audio", async () => {
  dropped({});
  gesture();
  await settle();
  page.frame(60);
  expect(audio.fetch).not.toHaveBeenCalled();
  expect(audio.contexts).toEqual([]);
});

test("the Emitter's controls are unchanged: no sound settings", () => {
  const names = Object.keys(controlsOf(Emitter));
  for (const name of ["sound", "volume", "edgeSound"]) {
    expect(names).not.toContain(name);
  }
});

/** The controls inside the World's Layers object. */
const layersControls = () =>
  controlsOf(World).particles!.controls as ReturnType<typeof controlsOf>;

/** Whether the Layers object shows control `name`, given its values. */
function isShownInLayers(name: string, values: Record<string, unknown>) {
  const { hidden } = layersControls()[name] ?? {};
  return typeof hidden === "function" ? !hidden(values) : !hidden;
}

test("the Layers object has Sound, Volume and Edge Sound, after the particle settings", () => {
  const controls = layersControls();
  for (const [name, title] of [
    ["sound", "Sound"],
    ["edgeSound", "Edge Sound"],
  ] as const) {
    expect(controls[name]).toMatchObject({
      type: "File",
      title,
      allowedFileTypes: ["mp3", "wav", "ogg", "m4a"],
    });
  }
  expect(controls.volume).toMatchObject({
    type: "Number",
    title: "Volume",
    defaultValue: 1,
  });
  expect(Object.keys(controls).slice(-4)).toEqual([
    "draggable",
    "sound",
    "volume",
    "edgeSound",
  ]);
});

test("the Layers object's Volume shows only with a sound", () => {
  expect(isShownInLayers("volume", {})).toBe(false);
  expect(isShownInLayers("volume", { sound: "", edgeSound: "" })).toBe(false);
  expect(isShownInLayers("volume", { sound: TICK })).toBe(true);
  expect(isShownInLayers("volume", { edgeSound: CLONK })).toBe(true);
});
