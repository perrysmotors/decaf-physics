// A stand-in for the browser's audio, for the Framer sound tests: `fetch`
// and `AudioContext`, faked just enough for the page's sound player. Each
// file's bytes are its URL, so a decoded sound knows which file it came
// from. Nothing is heard: each sound started is recorded instead.

import { vi } from "vitest";

/** A sound the player started. */
export type Played = { url: string; gain: number; rate: number };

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
    async resume() {
      this.state = "running";
    }
    createGain() {
      return { gain: { value: 1 }, connect: (next: unknown) => next };
    }
    createBufferSource() {
      // The gain node it plays through, read when it starts.
      let through = { gain: { value: 1 } };
      const source = {
        buffer: null as { url: string } | null,
        playbackRate: { value: 1 },
        connect(node: { gain: { value: number } }) {
          through = node;
          return node;
        },
        start() {
          played.push({
            url: source.buffer!.url,
            gain: through.gain.value,
            rate: source.playbackRate.value,
          });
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
    /** The browser suspends the page's audio, as iOS does in the background. */
    suspend() {
      for (const context of contexts) context.state = "suspended";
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
