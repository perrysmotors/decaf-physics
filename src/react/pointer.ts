// A World's built-in pointer force: an attraction aimed at the mouse, or at
// a finger while it is down. It listens on the window, so it follows the
// pointer anywhere in the viewport, including over elements that sit above
// the World, and its listeners exist only while the World is on screen.

import { attract, type AttractOptions, type World } from "decaf-physics";

/** Whether the pointer pulls particles, pushes them, or does nothing. */
export type PointerMode = "none" | "attract" | "repel";

export type PointerSettings = {
  mode: PointerMode;
  /** The pull or push at the pointer itself, in px/s². */
  strength: number;
  /** How far it reaches, in px. */
  radius: number;
};

export type PointerForce = {
  /** Changes the mode, strength or radius in place. */
  update(settings: PointerSettings): void;
  /** Removes the Force, its listeners and its observer. */
  stop(): void;
};

// Passive, so the browser knows scrolling is never blocked.
const LISTEN = { passive: true } as const;

type TouchList = ArrayLike<{ clientX: number; clientY: number }>;

/**
 * Adds a pointer force to `engine`, the World running on `element`.
 * `everyFrame` runs a callback at the start of each frame, where the pointer
 * is turned into a target in the World's own coordinates. `wake` is called on
 * pointer input, waking a World that has settled.
 */
export function startPointer(
  element: Element,
  engine: World,
  everyFrame: (callback: () => void) => () => void,
  wake: () => void,
): PointerForce {
  const settings: PointerSettings = { mode: "none", strength: 0, radius: 0 };
  // Where the pointer is on screen, and whether it is there at all: the
  // mouse is in the window, or a finger is down.
  const pointer = { x: 0, y: 0, present: false };
  // Read live by the Force, and set every frame.
  const target = { x: 0, y: 0 };
  const options: AttractOptions = { strength: 0, radius: 0 };
  const force = attract(target, options);
  engine.forces.push(force);

  const stopFollowing = everyFrame(() => {
    if (!pointer.present || settings.mode === "none") {
      options.strength = 0;
      return;
    }
    // Measured every frame, since scrolling moves the World under a still
    // pointer.
    const origin = element.getBoundingClientRect();
    target.x = pointer.x - origin.x;
    target.y = pointer.y - origin.y;
    options.strength =
      settings.mode === "repel" ? -settings.strength : settings.strength;
    options.radius = settings.radius;
  });

  // Pointer input wakes a sleeping World: the pointer may now be pushing
  // particles.
  function onPointerMove(event: PointerEvent) {
    // Touch is followed through touch events, which keep arriving while the
    // page scrolls; pointer events for a touch stop when scrolling starts.
    if (event.pointerType === "touch") return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.present = true;
    wake();
  }
  function onPointerOut(event: PointerEvent) {
    // Leaving for nothing means leaving the window.
    if (event.pointerType !== "touch" && event.relatedTarget === null) {
      pointer.present = false;
      // Particles it was holding back may now move.
      wake();
    }
  }
  function onTouch(event: Event) {
    const touches = (event as Event & { touches: TouchList }).touches;
    const finger = touches[0];
    pointer.present = finger !== undefined;
    if (finger) {
      pointer.x = finger.clientX;
      pointer.y = finger.clientY;
    }
    wake();
  }

  const listeners = [
    ["pointermove", onPointerMove],
    ["pointerout", onPointerOut],
    ["touchstart", onTouch],
    ["touchmove", onTouch],
    ["touchend", onTouch],
    ["touchcancel", onTouch],
  ] as const;
  let listening = false;
  function listen(on: boolean) {
    if (on === listening) return;
    listening = on;
    for (const [type, listener] of listeners) {
      if (on) window.addEventListener(type, listener as EventListener, LISTEN);
      else window.removeEventListener(type, listener as EventListener);
    }
    if (!on) pointer.present = false;
  }

  // Watches whether the World is on screen, but only while there is a mode.
  let inView = true;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) inView = entry.isIntersecting;
    listen(inView && settings.mode !== "none");
  });
  let observing = false;

  return {
    update(next) {
      settings.mode = next.mode;
      settings.strength = next.strength;
      settings.radius = next.radius;
      const on = next.mode !== "none";
      if (on && !observing) observer.observe(element);
      if (!on && observing) observer.unobserve(element);
      observing = on;
      listen(on && inView);
    },
    stop() {
      listen(false);
      observer.disconnect();
      stopFollowing();
      const index = engine.forces.indexOf(force);
      if (index >= 0) engine.forces.splice(index, 1);
    },
  };
}
