// @vitest-environment jsdom
// An Emitter's sounds: its Sounds object is shared by every particle it
// makes, and each plays by the same rules as any other layer, with a
// cooldown of its own. Never on the canvas, and never before a gesture.
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test } from "vitest";
import Emitter from "../src/Emitter.js";
import Particle from "../src/Particle.js";
import World from "../src/World.js";
import { resetSoundPlayer, type SoundSettings } from "../src/sound.js";
import { fakeAudio, gesture, settle } from "./audio.js";
import { controlsIn, controlsOf, isShownAmong, setStatic } from "./framer.js";
import { fakePage, layout, mount } from "./page.js";

const TICK = "https://framerusercontent.com/assets/tick.mp3";
const CLONK = "https://framerusercontent.com/assets/clonk.mp3";

// The Emitter's box, found by the layer its particles are drawn in.
const EMITTER = ":has(> [data-decaf-emitter])";

let page: ReturnType<typeof fakePage>;
let audio: ReturnType<typeof fakeAudio>;

beforeEach(() => {
  setStatic(false);
  page = fakePage();
  audio = fakeAudio();
  layout("[data-decaf-world]", { x: 0, y: 0, width: 600, height: 400 });
  layout("#stage", { x: 0, y: 0, width: 600, height: 400 });
});

afterEach(resetSoundPlayer);

type EmitterProps = Partial<ComponentProps<typeof Emitter>>;

/** Circles 20 px across, so each lands as the layout says. */
const SIZE20 = { minSize: 20, maxSize: 20 };

/** An Emitter with `props` in the Stage of a World with `world`'s props. */
function emitting(
  props: EmitterProps,
  world: Partial<ComponentProps<typeof World>> = {},
  beside?: React.ReactNode,
) {
  mount(
    <World
      gravity={1000}
      {...world}
      stage={
        <div id="stage">
          <div>
            <Emitter {...SIZE20} {...props} />
          </div>
          {beside}
        </div>
      }
    />,
  );
}

/** One circle about 150 px above the floor, falling, with `sounds`. */
function dropped(sounds: Partial<SoundSettings>) {
  layout(EMITTER, { x: 290, y: 230, width: 20, height: 20 });
  emitting({ count: 1, sounds });
}

/**
 * One circle falling 150 px onto a fixed Particle with `own` sounds, in a
 * World with no edges, so nothing Bounces. It lands at about 550 px/s.
 */
async function landing(
  sounds: Partial<SoundSettings>,
  own: Partial<SoundSettings> = {},
) {
  layout(EMITTER, { x: 290, y: 30, width: 20, height: 20 });
  layout(":has(> #below)", { x: 290, y: 200, width: 20, height: 20 });
  emitting(
    { count: 1, sounds },
    { edges: "none" },
    <Particle layer={<div id="below" />} fixed sounds={own} />,
  );
  gesture();
  await settle();
  // Up to the frame in which it lands, sounds and all.
  for (let i = 0; i < 90 && audio.played.length === 0; i++) page.frame();
}

test("an emitted particle plays the Emitter's Sound on a Collision", async () => {
  await landing({ sound: TICK, edgeSound: CLONK });
  expect(audio.played.map(({ url }) => url)).toEqual([TICK]);
  // A fair knock, well short of Volume.
  expect(audio.played[0]!.gain).toBeGreaterThan(0.1);
  expect(audio.played[0]!.gain).toBeLessThan(0.5);
});

test("an emitted particle plays the Emitter's Edge Sound on a Bounce", async () => {
  dropped({ sound: TICK, edgeSound: CLONK });
  gesture();
  await settle();
  page.frame(60);
  expect(audio.played.length).toBeGreaterThan(0);
  expect(audio.played.every(({ url }) => url === CLONK)).toBe(true);
});

test("with only a Sound, it plays on Bounces too", async () => {
  dropped({ sound: TICK });
  gesture();
  await settle();
  page.frame(60);
  expect(audio.played[0]?.url).toBe(TICK);
});

test("with only an Edge Sound, a Collision is silent", async () => {
  await landing({ edgeSound: CLONK });
  page.frame(60);
  expect(audio.played).toEqual([]);
});

test("Volume scales an emitted particle's sound", async () => {
  // Two Emitters of one circle each, side by side at the same height.
  layout("#loud > *", { x: 90, y: 230, width: 20, height: 20 });
  layout("#quiet > *", { x: 490, y: 230, width: 20, height: 20 });
  mount(
    <World
      gravity={1000}
      stage={
        <div id="stage">
          <div id="loud">
            <Emitter {...SIZE20} count={1} sounds={{ sound: TICK }} />
          </div>
          <div id="quiet">
            <Emitter
              {...SIZE20}
              count={1}
              sounds={{ sound: CLONK, volume: 0.5 }}
            />
          </div>
        </div>
      }
    />,
  );
  gesture();
  await settle();
  for (let i = 0; i < 90 && audio.played.length < 2; i++) page.frame();
  const gain = (url: string) =>
    audio.played.find((each) => each.url === url)!.gain;
  expect(gain(CLONK)).toBeCloseTo(gain(TICK) / 2);
});

test("each emitted particle cools down on its own: two landing together both play", async () => {
  // Two circles side by side, far apart, about 150 px above the floor.
  layout(EMITTER, { x: 0, y: 230, width: 600, height: 20 });
  emitting({ count: 2, start: "random", sounds: { sound: TICK } });
  gesture();
  await settle();
  for (let i = 0; i < 90 && audio.played.length === 0; i++) page.frame();
  expect(audio.played).toHaveLength(2);
});

test("two emitted particles with the same Sound play it once when they collide", async () => {
  // Two circles in a column, falling onto a fixed Particle with no sound:
  // the lower lands, and the upper lands on it a few frames later.
  layout(EMITTER, { x: 290, y: 0, width: 20, height: 200 });
  layout(":has(> #below)", { x: 290, y: 300, width: 20, height: 20 });
  emitting(
    { count: 2, start: "random", sounds: { sound: TICK } },
    { edges: "none" },
    <Particle layer={<div id="below" />} fixed />,
  );
  gesture();
  await settle();
  const perFrame: number[] = [];
  for (let i = 0; i < 90; i++) {
    const before = audio.played.length;
    page.frame();
    perFrame.push(audio.played.length - before);
  }
  // The lower landing, then the upper landing on it: one sound each.
  expect(perFrame.filter((count) => count > 0).length).toBeGreaterThanOrEqual(
    2,
  );
  expect(Math.max(...perFrame)).toBe(1);
});

test("an emitted particle and a Particle with the same file play it once", async () => {
  await landing({ sound: TICK }, { sound: TICK });
  page.frame(10);
  expect(audio.played.map(({ url }) => url)).toEqual([TICK]);
});

test("an emitted particle and a Particle with different files play both", async () => {
  await landing({ sound: TICK }, { sound: CLONK });
  expect(audio.played.map(({ url }) => url).sort()).toEqual([CLONK, TICK]);
});

test("Collisions and Bounces before the first gesture play nothing, then or later", async () => {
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

test("an Emitter with no sound fetches nothing and makes no audio", async () => {
  dropped({});
  gesture();
  await settle();
  page.frame(60);
  expect(audio.fetch).not.toHaveBeenCalled();
  expect(audio.contexts).toEqual([]);
});

test("the Emitter's Sounds object sits after Draggable, before World", () => {
  expect(controlsOf(Emitter).sounds).toMatchObject({
    type: "Object",
    title: "Sounds",
  });
  const names = Object.keys(controlsOf(Emitter));
  expect(
    names.slice(names.indexOf("draggable"), names.indexOf("world") + 1),
  ).toEqual(["draggable", "sounds", "world"]);
  expect(Object.keys(controlsIn(Emitter, "sounds"))).toEqual([
    "sound",
    "volume",
    "edgeSound",
  ]);
  const shown = (values: Record<string, unknown>) =>
    isShownAmong(controlsIn(Emitter, "sounds"), "volume", values);
  expect(shown({})).toBe(false);
  expect(shown({ sound: TICK })).toBe(true);
});
