// The page's Tilt store: one per page load, shared by every World that
// follows Tilt and every `useTilt` user. It holds whether Tilt is on, and the
// latest reading as gravity along the screen. Readings never re-render React:
// Worlds read them inside their loops, and only a change of state reaches
// `useTilt`.

import { useSyncExternalStore } from "react";

/** Whether Tilt is on for the whole page, or cannot be turned on. */
export type TiltState = "off" | "on" | "unavailable";

let state: TiltState = "off";
let listening = false;
/** Whether the visitor has granted permission, so it is not asked again. */
let granted = false;
/** Counts resets, so an answer to a page that has gone is ignored. */
let page = 0;
const stateListeners = new Set<() => void>();

/** Told of every change of state and every reading: the Worlds following Tilt. */
const watchers = new Set<() => void>();
/**
 * The latest reading as gravity along the screen, y pointing down: a share
 * of full strength, so of length 0 lying flat and 1 standing upright.
 */
let reading: { x: number; y: number } | undefined;

/**
 * Which way a phone's readings point. The spec has them point away from the
 * floor, as the phone's support pushes back against gravity, so gravity is
 * their opposite. Some browsers have reported them the other way round: if
 * a real phone pulls things towards the ceiling, flip this.
 */
const READINGS_POINT_UP = true;

/** m/s² of gravity at full strength. */
const EARTH = 9.81;

function setState(next: TiltState) {
  if (next === state) return;
  state = next;
  for (const listener of [...stateListeners]) listener();
  for (const watcher of [...watchers]) watcher();
}

function onReading(event: Event) {
  const read = (event as DeviceMotionEvent).accelerationIncludingGravity;
  if (read?.x == null || read.y == null) return;
  // Gravity along the phone's own axes: x to its right, y to its top.
  const sign = READINGS_POINT_UP ? -1 : 1;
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
  reading = { x: up.x * scale, y: -up.y * scale };
  for (const watcher of [...watchers]) watcher();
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
  if (listening) return;
  listening = true;
  window.addEventListener("devicemotion", onReading);
}

function stopListening() {
  if (!listening) return;
  listening = false;
  reading = undefined;
  window.removeEventListener("devicemotion", onReading);
}

/**
 * Tilt gravity as a share of full strength, y pointing down: of length 0
 * when the phone lies flat and 1 when it stands upright. Undefined while
 * Tilt is not On, or before its first reading. Read inside a World's loop.
 */
export function tiltGravity(): { x: number; y: number } | undefined {
  return state === "on" ? reading : undefined;
}

/**
 * Calls `watcher` on every change of state and every reading, until the
 * returned function is called. For a World following Tilt, to wake.
 */
export function watchTilt(watcher: () => void): () => void {
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}

/** Turns Tilt on if it is off, or off if it is on. */
function toggle() {
  if (state === "on") {
    stopListening();
    setState("off");
    return;
  }
  if (state !== "off") return;
  // iOS asks the visitor, and only from inside a click, so this is called
  // synchronously. Elsewhere no permission is needed.
  const sensor = globalThis.DeviceMotionEvent as
    { requestPermission?: () => Promise<"granted" | "denied"> } | undefined;
  if (granted || typeof sensor?.requestPermission !== "function") {
    turnOn();
    return;
  }
  const asked = page;
  sensor.requestPermission().then(
    (answer) => {
      if (asked !== page) return;
      if (answer === "granted") {
        granted = true;
        turnOn();
      } else {
        setState("unavailable");
      }
    },
    () => {
      if (asked === page) setState("unavailable");
    },
  );
}

function turnOn() {
  listen();
  setState("on");
}

function subscribe(listener: () => void) {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

const getState = () => state;
/** Whether Tilt is on for the page, read outside React. */
export const tiltState = getState;
const serverState = (): TiltState => "off";

/**
 * Whether Tilt is on for the page, and a `toggle` that turns it on or off.
 * Call `toggle` from inside a click handler: turning Tilt on may ask the
 * visitor for permission, which browsers allow only there.
 */
export function useTilt(): { state: TiltState; toggle: () => void } {
  return {
    state: useSyncExternalStore(subscribe, getState, serverState),
    toggle,
  };
}

/**
 * Empties the store, as a fresh page load would. Internal: the test harness
 * calls it between pages, and it is never exported from the package.
 */
export function resetTilt() {
  stopListening();
  state = "off";
  granted = false;
  page++;
  stateListeners.clear();
  watchers.clear();
}
