// The page's sound player: plays a file for a layer's Collision or Bounce,
// louder the faster it was. There is one for the whole page, made the
// first time a layer with a sound needs it, and it never closes.
//
// Files are fetched as soon as a layer needs them, but the browser's audio
// starts only on the visitor's first gesture: Chrome warns when an
// `AudioContext` is made or started without one. So the context is made in
// that gesture, and each file is decoded then, once. Until then, and while
// the browser has suspended the audio again, a sound is dropped, never kept
// for later, so nothing bursts out on the first tap.
//
// Also here: a layer's sound settings, their property controls, and
// `useSound`, which a component calls to play its layer's sound. Before a
// sound reaches the player, `soundOnCollide` and `soundOnBounce` decide
// whether the layer plays at all: one sound per file per Collision, and a
// short cooldown after each sound a layer plays.

import {
  ControlType,
  useIsStaticRenderer,
  type ObjectPropertyControlDescription,
} from "framer";
import { useEffect, useRef, useState, type RefObject } from "react";

// The React layer's types, as much as a sound needs: they can't be imported,
// since the bundled file Framer gets carries none.
/** A Collision as the World reports it, with its closing speed in px/s. */
export type Collision = { speed: number };
/** A Bounce as the World reports it, with its speed in px/s. */
export type Bounce = { speed: number };

/** A layer's sound settings as the property panel holds them. */
export type SoundSettings = {
  /** The file played on Collisions, and on Bounces with no Edge Sound. */
  sound?: string;
  /** Its gain at the hardest Collisions and Bounces, from 0 to 1. */
  volume: number;
  /** The file played on Bounces instead of Sound. */
  edgeSound?: string;
};

const soundFileTypes = ["mp3", "wav", "ogg", "m4a"];

/** The property controls for a layer's sound settings. */
export const soundControls: {
  [K in keyof SoundSettings]-?: ObjectPropertyControlDescription<
    Partial<SoundSettings>
  >;
} = {
  sound: {
    type: ControlType.File,
    title: "Sound",
    allowedFileTypes: soundFileTypes,
    description:
      "Plays when it collides or bounces off the World's edge, louder the harder.",
  },
  volume: {
    type: ControlType.Number,
    title: "Volume",
    defaultValue: 1,
    min: 0,
    max: 1,
    step: 0.05,
    description: "How loud the hardest knocks are.",
    hidden: (props) => !props.sound && !props.edgeSound,
  },
  edgeSound: {
    type: ControlType.File,
    title: "Edge Sound",
    allowedFileTypes: soundFileTypes,
    description:
      "Plays when it bounces off the World's edge, instead of Sound.",
  },
};

/** Where a layer's sound settings sit: one object prop, `sounds`. */
export type WithSounds = {
  /** Sound, Volume and Edge Sound, grouped apart from the physics. */
  sounds: Partial<SoundSettings>;
};

/**
 * The Sounds object control, holding Sound, Volume and Edge Sound, the same
 * on every layer that has them: a Particle, a World's Layers, an Emitter.
 */
export const soundsControl: ObjectPropertyControlDescription<
  Partial<WithSounds>
> = {
  type: ControlType.Object,
  title: "Sounds",
  controls: soundControls,
};

/** What plays a layer's sound: call it on the layer's Collisions and Bounces. */
export type LayerSound = {
  onCollide(collision: Collision): void;
  onBounce(bounce: Bounce): void;
};

/**
 * A layer's sound: plays Sound or Edge Sound through the page's sound
 * player when the layer collides or bounces. On the canvas it does nothing,
 * and no player is made. Once the layer unmounts it starts no new sounds;
 * any already playing finish.
 */
export function useSound(settings: Partial<SoundSettings>): LayerSound {
  const isStatic = useIsStaticRenderer();
  // Who the sound plays for, the same on every render.
  const [layer] = useState(() => ({}));
  const sounds = layerSounds(useSoundSettings(settings, !isStatic));

  return {
    onCollide: (collision) => sounds.onCollide(collision, layer),
    onBounce: (bounce) => sounds.onBounce(bounce, layer),
  };
}

/**
 * Plays the sound settings `playing` holds, for whichever layer collides or
 * bounces: for callbacks shared by many layers, as an Emitter's particles
 * or a World's adopted layers share theirs. Nothing plays while it holds
 * nothing.
 */
export function layerSounds(playing: RefObject<Partial<SoundSettings> | null>) {
  return {
    onCollide(collision: Collision, layer: object) {
      if (playing.current) soundOnCollide(layer, playing.current, collision);
    },
    onBounce(bounce: Bounce, layer: object) {
      if (playing.current) soundOnBounce(layer, playing.current, bounce);
    },
  };
}

/**
 * The latest sound settings, for callbacks that play them, with their files
 * fetched. It holds nothing while `active` is false, or once the component
 * unmounts, so nothing plays then.
 */
export function useSoundSettings(
  { sound, volume, edgeSound }: Partial<SoundSettings>,
  active: boolean,
): RefObject<Partial<SoundSettings> | null> {
  const playing = useRef<Partial<SoundSettings>>(null);

  useEffect(() => {
    if (!active) return;
    playing.current = { sound, volume, edgeSound };
    loadSounds({ sound, edgeSound });
    return () => {
      playing.current = null;
    };
  }, [active, sound, volume, edgeSound]);

  return playing;
}

/** Starts fetching a layer's sound files, so they are ready to play. */
export function loadSounds({ sound, edgeSound }: Partial<SoundSettings>) {
  for (const url of [sound, edgeSound]) {
    if (url) soundPlayer().load(url);
  }
}

/**
 * How long, in ms, a layer stays silent after it plays a sound. A pile
 * landing, or a layer rattling between two others, meets many times in a
 * few Steps; one sound per layer in that time sounds like a scatter, where
 * one for every meeting would roar. 60 ms is shorter than the gap we hear
 * between separate knocks, so distinct knocks still sound distinct.
 */
export const SOUND_COOLDOWN = 60;

/** When each layer last played, or last met a Collision that played. */
const cooling = new WeakMap<object, { since: number; collision?: Collision }>();

/** The layers told of each recent Collision, and the files it has played. */
const collisions = new WeakMap<
  Collision,
  { layers: Set<object>; played: Set<string> }
>();

/**
 * Whether `layer` is still cooling down at `now`. A cooldown that
 * `collision` itself started doesn't count: the other layer in it may still
 * play a file of its own.
 */
function isCooling(layer: object, now: number, collision?: Collision) {
  const last = cooling.get(layer);
  return (
    last !== undefined &&
    now - last.since < SOUND_COOLDOWN &&
    (collision === undefined || last.collision !== collision)
  );
}

/**
 * Plays `layer`'s Sound for a Collision. Call it for both layers in the
 * Collision, with the same `collision` object the World reported: that is
 * how the two are known to be one Collision. Each file plays once per
 * Collision, and once one plays, both layers start their cooldown. Call it
 * for a layer with no Sound too, so its cooldown starts.
 */
export function soundOnCollide(
  layer: object,
  { sound, volume = 1 }: Partial<SoundSettings>,
  collision: Collision,
) {
  const now = performance.now();
  let met = collisions.get(collision);
  if (!met) {
    met = { layers: new Set(), played: new Set() };
    collisions.set(collision, met);
  }
  met.layers.add(layer);
  const plays =
    sound !== undefined &&
    sound !== "" &&
    gainFor(collision.speed, volume) > 0 &&
    !met.played.has(sound) &&
    !isCooling(layer, now, collision);
  if (plays) {
    met.played.add(sound);
    soundPlayer().play({
      url: sound,
      layer,
      speed: collision.speed,
      volume,
      kind: "collision",
    });
  }
  if (met.played.size > 0) {
    for (const each of met.layers) {
      cooling.set(each, { since: now, collision });
    }
  }
}

/** Plays `layer`'s Edge Sound, or else its Sound, for a Bounce. */
export function soundOnBounce(
  layer: object,
  { sound, edgeSound, volume = 1 }: Partial<SoundSettings>,
  bounce: Bounce,
) {
  const url = edgeSound || sound;
  const now = performance.now();
  if (!url || gainFor(bounce.speed, volume) <= 0 || isCooling(layer, now)) {
    return;
  }
  cooling.set(layer, { since: now });
  soundPlayer().play({
    url,
    layer,
    speed: bounce.speed,
    volume,
    kind: "bounce",
  });
}

/**
 * The slowest Collision or Bounce, in px/s, that makes a sound. The same as
 * On Bounce's minimum in `Particle.tsx`: below it, a layer settling on the
 * floor or into a pile touches many times, ever more gently, and would
 * patter. Triage measured a settling pile of 30 topping out at 115 px/s,
 * with only one Collision or Bounce reaching 100. See `NOTES.md`.
 */
export const MIN_SOUND_SPEED = 100;

/**
 * The speed, in px/s, from which a sound plays at its full Volume. Triage
 * measured Bounces off the floor peaking at about 570 px/s and the hardest
 * Collisions in a falling pile at about 1100; a hard throw goes faster
 * still. At 1000, a floor Bounce plays at about a quarter of the Volume and
 * only the hardest knocks play at all of it. Tuned by ear later: see
 * `NOTES.md`.
 */
export const FULL_VOLUME_SPEED = 1000;

/**
 * The gain for a sound at `speed`: 0 at `MIN_SOUND_SPEED`, rising to
 * `volume` at `FULL_VOLUME_SPEED`, and `volume` from there on.
 *
 * Gain scales the wave's amplitude, but we don't hear loudness in
 * proportion to amplitude: perceived loudness grows roughly as amplitude to
 * the power 0.6 (Stevens' power law). A straight line would sound loud
 * almost at once and then barely change, so gentle and hard knocks would
 * sound alike. Squaring the way along makes loudness rise about evenly with
 * speed (an exponent of 1 / 0.6 would be exact; 2 is the usual fader curve),
 * and, unlike a curve in decibels, it reaches 0 at the minimum.
 */
function gainFor(speed: number, volume: number): number {
  const along =
    (speed - MIN_SOUND_SPEED) / (FULL_VOLUME_SPEED - MIN_SOUND_SPEED);
  const clamped = Math.min(Math.max(along, 0), 1);
  return volume * clamped * clamped;
}

/** Each sound's playback rate is up to this much either side of 1. */
const PITCH_SPREAD = 0.05;

/**
 * The most sounds that play at once across the page. Triage measured up to
 * 9 Collisions in a single Step as a pile of 30 landed, and each could play
 * a sound; many more at once sounds like a roar, not a scatter, and costs
 * the browser for little gain. When the page is full, the loudest sounds are
 * the ones heard. See `NOTES.md`.
 */
export const MAX_SOUNDS = 8;

/**
 * How long, in seconds, a sound takes to fade out when a louder one takes
 * its place. Stopping a sound dead cuts its wave mid-swing, which clicks; a
 * few milliseconds of fade is too short to hear as a fade but long enough
 * not to click.
 */
export const FADE_OUT = 0.005;

/** A sound playing, as the cap counts it. */
type Voice = { level: number; source: AudioBufferSourceNode; gain: GainNode };

/**
 * The page's sounds playing, at most `MAX_SOUNDS` of them. A sound counts
 * from when it starts until it ends, or until a louder one takes its place.
 */
function makeVoices() {
  const playing = new Set<Voice>();
  return {
    /**
     * Makes room for a sound at gain `level`, if it's loud enough to be
     * heard: when the page is full, it fades out the quietest playing, or
     * says no if this one is quieter than all of them.
     */
    admit(level: number, context: AudioContext): boolean {
      if (playing.size < MAX_SOUNDS) return true;
      let quietest: Voice | undefined;
      for (const voice of playing) {
        if (!quietest || voice.level < quietest.level) quietest = voice;
      }
      if (level < quietest!.level) return false;
      playing.delete(quietest!);
      const now = context.currentTime;
      quietest!.gain.gain.setValueAtTime(quietest!.level, now);
      quietest!.gain.gain.linearRampToValueAtTime(0, now + FADE_OUT);
      quietest!.source.stop(now + FADE_OUT);
      return true;
    },
    /** Counts a sound just started, until it ends. */
    add(voice: Voice) {
      playing.add(voice);
      voice.source.onended = () => playing.delete(voice);
    },
  };
}

/** What made the sound: two particles meeting, or one off the World's edge. */
export type SoundKind = "collision" | "bounce";

export type Sound = {
  /** The file to play. */
  url: string;
  /** The layer it plays for. */
  layer: object;
  /** How fast it was going, in px/s: a Collision's closing speed, or a Bounce's. */
  speed: number;
  /** Its gain at `FULL_VOLUME_SPEED` and above, from 0 to 1. */
  volume: number;
  kind: SoundKind;
};

export type SoundPlayer = {
  /** Starts fetching `url`, so it is ready by the time it plays. */
  load(url: string): void;
  /** Plays a sound, if the page's audio is running and its file is ready. */
  play(sound: Sound): void;
};

/**
 * The visitor's gestures that let a page start its audio. A pointer only
 * moving over the page is not one; `pointerdown` covers starting a drag.
 */
const GESTURES = ["pointerdown", "pointerup", "keydown", "touchend"];

let player: (SoundPlayer & { forget(): void }) | undefined;

/** The page's sound player, made the first time it is asked for. */
export function soundPlayer(): SoundPlayer {
  player ??= makePlayer();
  return player;
}

/** Forgets the page's player, as a fresh page would. Only the tests need it. */
export function resetSoundPlayer() {
  player?.forget();
  player = undefined;
}

/** A file to play: fetched, then decoded once the page's audio starts. */
type SoundFile = {
  url: string;
  /** Its bytes, or undefined if it failed to fetch. */
  bytes: Promise<ArrayBuffer | undefined>;
  decoding: boolean;
  buffer?: AudioBuffer;
};

function makePlayer() {
  const files = new Map<string, SoundFile>();
  let context: AudioContext | undefined;
  const voices = makeVoices();

  /** A file that failed is silent, with one warning, whatever went wrong. */
  function warn(url: string, error: unknown) {
    console.warn(`decaf-physics: couldn't load the sound ${url}.`, error);
  }

  function decode(file: SoundFile) {
    if (!context || file.decoding) return;
    file.decoding = true;
    const decoder = context;
    void file.bytes.then(async (bytes) => {
      if (!bytes) return;
      try {
        file.buffer = await decoder.decodeAudioData(bytes);
      } catch (error) {
        warn(file.url, error);
      }
    });
  }

  /**
   * On a gesture: makes the page's audio, the first time, and decodes the
   * files waiting for it; or resumes it once the browser has stopped it:
   * suspended, or, on iOS Safari after a call or in the background,
   * "interrupted".
   */
  function start() {
    if (!context) {
      context = new AudioContext();
      for (const file of files.values()) decode(file);
    } else if (context.state !== "running" && context.state !== "closed") {
      void context.resume();
    }
  }

  // In the capture phase, so a layer stopping the event can't hide it.
  for (const type of GESTURES) {
    window.addEventListener(type, start, { capture: true });
  }

  return {
    load(url: string) {
      if (files.has(url)) return;
      const file: SoundFile = { url, bytes: fetchBytes(url), decoding: false };
      files.set(url, file);
      decode(file);
    },
    play({ url, speed, volume }: Sound) {
      const buffer = files.get(url)?.buffer;
      const level = gainFor(speed, volume);
      // Dropped, never kept for later, until the audio is running.
      if (context?.state !== "running" || !buffer || level <= 0) return;
      if (!voices.admit(level, context)) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      // A slightly different pitch each time, so repeats don't sound
      // mechanical. Sound isn't part of the simulation, so `Math.random`.
      source.playbackRate.value = 1 + (Math.random() * 2 - 1) * PITCH_SPREAD;
      const gain = context.createGain();
      gain.gain.value = level;
      source.connect(gain).connect(context.destination);
      source.start();
      voices.add({ level, source, gain });
    },
    forget() {
      for (const type of GESTURES) {
        window.removeEventListener(type, start, { capture: true });
      }
    },
  };

  async function fetchBytes(url: string) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.arrayBuffer();
    } catch (error) {
      warn(url, error);
      return undefined;
    }
  }
}
