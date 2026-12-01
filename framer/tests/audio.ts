// A stand-in for the browser's audio, for the Framer sound tests: `fetch`
// and `AudioContext`, faked just enough for the page's sound player. Each
// file's bytes are its URL, so a decoded sound knows which file it came
// from. Nothing is heard: each sound started is recorded instead.

import { vi } from "vitest";

/** A sound the player started. */
export type Played = {
  url: string;
  gain: number;
  rate: number;
  /** When the player told it to stop, in the context's time, if it did. */
  stoppedAt?: number;
  /** The changes to its gain the player scheduled, in order. */
  ramps: Ramp[];
  /** Whether the browser has said it ended: played out, or stopped. */
  ended: boolean;
};

/** A change to a gain the player scheduled: to `value`, by time `at`. */
export type Ramp = { value: number; at: number };

type FakeGain = { value: number; ramps?: Ramp[] };

/**
 * Fakes `fetch` and `AudioContext` on the page. URLs in `unfetchable` fail
 * to fetch (a 404); those in `undecodable` fetch but fail to decode.
 */
export function fakeAudio({
  unfetchable = [] as string[],
  undecodable = [] as string[],
} = {}) {
  const played: Played[] = [];
  const contexts: FakeAudioContext[] = [];
  const decoded: string[] = [];
  /** How to end each sound started, as the browser does when it finishes. */
  const ending = new Map<Played, () => void>();

  const fetch = vi.fn(async (url: string) => {
    if (unfetchable.includes(url)) {
      return {
        ok: false,
        status: 404,
        arrayBuffer: async () => new ArrayBuffer(0),
      };
    }
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => new TextEncoder().encode(url).buffer,
    };
  });

  class FakeAudioContext {
    // Made in a gesture, so it starts running, as a browser's does.
    state: AudioContextState = "running";
    destination = {};
    constructor() {
      contexts.push(this);
    }
    async decodeAudioData(bytes: ArrayBuffer) {
      const url = new TextDecoder().decode(bytes);
      if (undecodable.includes(url)) throw new DOMException("EncodingError");
      decoded.push(url);
      return { url };
    }
    /** The context's clock, in seconds. It stays still in the tests. */
    currentTime = 0;
    async resume() {
      this.state = "running";
    }
    createGain() {
      const ramps: Ramp[] = [];
      const gain = {
        value: 1,
        ramps,
        setValueAtTime(value: number, at: number) {
          ramps.push({ value, at });
        },
        linearRampToValueAtTime(value: number, at: number) {
          ramps.push({ value, at });
        },
      };
      return { gain, connect: (next: unknown) => next };
    }
    createBufferSource() {
      // The gain node it plays through, read when it starts.
      let through: { gain: FakeGain } = { gain: { value: 1 } };
      let sound: Played | undefined;
      const source = {
        buffer: null as { url: string } | null,
        playbackRate: { value: 1 },
        onended: null as (() => void) | null,
        connect(node: { gain: FakeGain }) {
          through = node;
          return node;
        },
        start() {
          const started: Played = {
            url: source.buffer!.url,
            gain: through.gain.value,
            rate: source.playbackRate.value,
            ramps: through.gain.ramps ?? [],
            ended: false,
          };
          sound = started;
          played.push(started);
          ending.set(started, () => {
            if (started.ended) return;
            started.ended = true;
            source.onended?.();
          });
        },
        stop(when = 0) {
          if (sound) sound.stoppedAt = when;
        },
      };
      return source;
    }
  }

  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("AudioContext", FakeAudioContext);

  return {
    played,
    fetch,
    /** Every file decoded, once per decode. */
    decoded,
    /** The AudioContexts made, in order. */
    contexts,
    /** The sounds started that haven't ended or been told to stop. */
    playing() {
      return played.filter(
        (sound) => !sound.ended && sound.stoppedAt === undefined,
      );
    },
    /** A sound reaches its end, and the browser says so. */
    end(sound: Played) {
      ending.get(sound)!();
    },
    /** The browser suspends the page's audio, as iOS does in the background. */
    suspend() {
      for (const context of contexts) context.state = "suspended";
    },
    /**
     * The browser interrupts the page's audio, as iOS Safari does for a call
     * or once the page goes to the background.
     */
    interrupt() {
      for (const context of contexts) {
        context.state = "interrupted" as AudioContextState;
      }
    },
  };
}

/** The visitor's first gesture: `type` sent to the page, as a browser does. */
export function gesture(type = "pointerdown") {
  document.body.dispatchEvent(new Event(type, { bubbles: true }));
}

/** Lets pending fetches and decodes finish. */
export async function settle() {
  for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done, 0));
}
