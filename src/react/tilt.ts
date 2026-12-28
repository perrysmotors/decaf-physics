// The page's Tilt store: one per page load, shared by every World that
// follows Tilt and every `useTilt` user. It holds whether Tilt is on, and the
// latest reading as gravity along the screen. Readings never re-render React:
// Worlds read them inside their loops, and only a change of state reaches
// `useTilt`. It starts Unavailable where Tilt cannot work, and keeps the
// visitor's choice in session storage, so Tilt stays on across a reload.

import { useSyncExternalStore } from "react";

/** Whether Tilt is on for the whole page, or cannot be turned on. */
export type TiltState = "off" | "on" | "unavailable";

/** Everything one page load knows about Tilt, replaced whole by a reset. */
function freshStore() {
  return {
    state: "off" as TiltState,
    /**
     * Whether the store has looked at the browser yet. It looks when first
     * read, not when loaded, so a page set up after loading is seen as it is.
     */
    started: false,
    /** Whether listening after a reload, waiting for a reading to turn On. */
    restoring: false,
    listening: false,
    /** Whether the visitor has granted permission, so it is not asked again. */
    granted: false,
    /** Waiting for the first reading after listening starts, if it is. */
    waiting: undefined as ReturnType<typeof setTimeout> | undefined,
    /**
     * The latest reading as gravity along the screen, y pointing down: a
     * share of full strength, so of length 0 lying flat and 1 upright.
     */
    reading: undefined as { x: number; y: number } | undefined,
    /** Told of every change of state, and of restoring ending: `useTilt`. */
    stateListeners: new Set<() => void>(),
    /** Told of every change of state and every reading: Worlds following Tilt. */
    watchers: new Set<() => void>(),
  };
}

/**
 * The page's store. A permission answer that arrives for a store since
 * replaced, as by a page that has gone, is ignored.
 */
let store = freshStore();

/** How long to wait for a first reading before giving up, in ms. */
const FIRST_READING_WITHIN = 1000;

/**
 * Whether this browser's readings point away from the floor, as the spec
 * has them: the phone's support pushes back against gravity, so gravity is
 * their opposite. iOS reports them the other way round (on a real iPhone,
 * things fell upwards and slid against the lean). iOS, iPads included, is
 * told apart by a CSS property only its browsers know. Asking permission
 * does not tell it apart: Chrome on Android has `requestPermission` too.
 */
function readingsPointUp(): boolean {
  return !globalThis.CSS?.supports?.("-webkit-touch-callout", "none");
}

/** m/s² of gravity at full strength. */
const EARTH = 9.81;

/** Looks at the browser once, the first time the store is read. */
function start() {
  if (store.started) return;
  store.started = true;
  if (!canTilt()) store.state = "unavailable";
  else if (remembered()) restore();
}

/** Whether "wants tilt on" was kept this session. Failing storage says no. */
function remembered(): boolean {
  try {
    return sessionStorage.getItem(WANTS_TILT_ON) === "true";
  } catch {
    return false;
  }
}

/**
 * Listens again after a reload, staying Off until a reading arrives. With
 * none in time, as when iOS wants a fresh tap, it stays Off, not
 * Unavailable, so a tap can ask again. Either way, `useTilt` users hear
 * that restoring has ended.
 */
function restore() {
  store.restoring = true;
  listen();
  waitForReading(() => {
    stopListening();
    notify(store.stateListeners);
  });
}

/**
 * Whether this browser could ever turn Tilt on: it gives readings, its main
 * pointer is a finger, not a mouse or trackpad, and the visitor has not
 * asked for reduced motion, under which a World does not move.
 */
function canTilt(): boolean {
  return (
    typeof globalThis.DeviceMotionEvent === "function" &&
    !matches("(pointer: fine)") &&
    !matches("(prefers-reduced-motion: reduce)")
  );
}

function matches(query: string): boolean {
  return typeof matchMedia === "function" && matchMedia(query).matches;
}

/**
 * Where "wants tilt on" is kept: for the tab's session only, so a reload
 * keeps Tilt on but a later visit starts with it off.
 */
const WANTS_TILT_ON = "decaf-physics:wants-tilt-on";

/** Keeps or forgets "wants tilt on". A storage that fails just forgets. */
function remember(wantsOn: boolean) {
  try {
    if (wantsOn) sessionStorage.setItem(WANTS_TILT_ON, "true");
    else sessionStorage.removeItem(WANTS_TILT_ON);
  } catch {
    // Blocked or missing storage: Tilt is simply not remembered.
  }
}

function setState(next: TiltState) {
  if (next === store.state) return;
  store.state = next;
  remember(next === "on");
  notify(store.stateListeners);
  notify(store.watchers);
}

/** Calls each of `callbacks`, as they stand when it starts. */
function notify(callbacks: Set<() => void>) {
  for (const callback of [...callbacks]) callback();
}

/** Adds `callback` to `callbacks`, returning a function that takes it out. */
function addTo(callbacks: Set<() => void>, callback: () => void) {
  callbacks.add(callback);
  return () => {
    callbacks.delete(callback);
  };
}

function onReading(event: Event) {
  const read = (event as DeviceMotionEvent).accelerationIncludingGravity;
  if (read?.x == null || read.y == null) return;
  // Gravity along the phone's own axes: x to its right, y to its top.
  const sign = readingsPointUp() ? -1 : 1;
  const phone = { x: (sign * read.x) / EARTH, y: (sign * read.y) / EARTH };
  // With the phone turned `angle` anticlockwise, its screen is drawn turned
  // back by as much to stay upright, so a reading along the phone's axes
  // turns by `angle` into the screen's.
  const turn = (screenAngle() * Math.PI) / 180;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const up = {
    x: phone.x * cos - phone.y * sin,
    y: phone.x * sin + phone.y * cos,
  };
  // The screen's y points down. A jolt can read more than gravity alone.
  const length = Math.hypot(up.x, up.y);
  const scale = length > 1 ? 1 / length : 1;
  store.reading = { x: up.x * scale, y: -up.y * scale };
  stopWaiting();
  if (store.restoring) {
    // Restoring ends as the state turns On, so `useTilt` hears both at once.
    store.restoring = false;
    setState("on");
  }
  notify(store.watchers);
}

/** How far the screen is turned from the phone's natural way up, in degrees. */
function screenAngle(): number {
  const angle =
    globalThis.screen?.orientation?.angle ??
    // Older iOS has only the window's, which may be negative.
    (globalThis as { orientation?: number }).orientation ??
    0;
  return ((angle % 360) + 360) % 360;
}

function listen() {
  if (store.listening) return;
  store.listening = true;
  window.addEventListener("devicemotion", onReading);
}

function stopListening() {
  stopWaiting();
  store.restoring = false;
  if (!store.listening) return;
  store.listening = false;
  store.reading = undefined;
  window.removeEventListener("devicemotion", onReading);
}

/**
 * Tilt gravity as a share of full strength, y pointing down: of length 0
 * when the phone lies flat and 1 when it stands upright. Undefined while
 * Tilt is not On, or before its first reading. Read inside a World's loop.
 */
export function tiltGravity(): { x: number; y: number } | undefined {
  start();
  return store.state === "on" ? store.reading : undefined;
}

/**
 * Calls `watcher` on every change of state and every reading, until the
 * returned function is called. For a World following Tilt, to wake.
 */
export function watchTilt(watcher: () => void): () => void {
  start();
  return addTo(store.watchers, watcher);
}

/** Turns Tilt on if it is off, or off if it is on. */
function toggle() {
  start();
  if (store.state === "on") {
    stopListening();
    setState("off");
    return;
  }
  if (store.state !== "off") return;
  // iOS asks the visitor, and newer Chrome on Android may, only from inside a
  // click, so this is called synchronously. Elsewhere no permission is needed.
  const sensor = globalThis.DeviceMotionEvent as
    { requestPermission?: () => Promise<"granted" | "denied"> } | undefined;
  if (store.granted || typeof sensor?.requestPermission !== "function") {
    turnOn();
    return;
  }
  const asked = store;
  sensor.requestPermission().then(
    (answer) => {
      if (asked !== store) return;
      if (answer === "granted") {
        store.granted = true;
        turnOn();
      } else {
        setState("unavailable");
      }
    },
    () => {
      if (asked === store) setState("unavailable");
    },
  );
}

function turnOn() {
  store.restoring = false;
  listen();
  setState("on");
  // A browser can have the sensor's API yet no sensor, and so never read.
  waitForReading(() => {
    stopListening();
    setState("unavailable");
  });
}

/** Calls `giveUp` unless a reading arrives in time. */
function waitForReading(giveUp: () => void) {
  stopWaiting();
  store.waiting = setTimeout(() => {
    store.waiting = undefined;
    giveUp();
  }, FIRST_READING_WITHIN);
}

function stopWaiting() {
  clearTimeout(store.waiting);
  store.waiting = undefined;
}

const subscribe = (listener: () => void) =>
  addTo(store.stateListeners, listener);

/** Whether Tilt is on for the page, read outside React. */
export function tiltState(): TiltState {
  start();
  return store.state;
}

function isRestoring(): boolean {
  start();
  return store.restoring;
}

const serverState = (): TiltState => "off";
const serverRestoring = () => false;

/**
 * Whether Tilt is on for the page, and a `toggle` that turns it on or off.
 * Call `toggle` from inside a click handler: turning Tilt on may ask the
 * visitor for permission, which browsers allow only there.
 *
 * `restoring` is true for up to about a second after a reload of a tab that
 * had Tilt on, while the store waits for a reading to turn it On again;
 * `state` reads Off meanwhile. A switch that should start in the right
 * position, rather than animate from Off to On, can wait for it to end.
 */
export function useTilt(): {
  state: TiltState;
  restoring: boolean;
  toggle: () => void;
} {
  return {
    state: useSyncExternalStore(subscribe, tiltState, serverState),
    restoring: useSyncExternalStore(subscribe, isRestoring, serverRestoring),
    toggle,
  };
}

/**
 * Empties the store, as a fresh page load would, so it looks at the browser
 * and session storage afresh when next read. Internal: the test harness
 * calls it between pages, and it is never exported from the package.
 */
export function resetTilt() {
  stopListening();
  store = freshStore();
}
