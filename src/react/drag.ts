// Dragging, done in the engine. A pointer picks up a draggable particle,
// which is then held: it behaves as fixed and is put wherever the pointer
// is. Letting go unfixes it, and Verlet supplies the throw from the
// particle's last two positions, so no velocity is tracked here. Keeping
// that previous position meaningful while held is this file's job, since a
// Step leaves fixed particles entirely alone.

import type { Force, Particle } from "decaf-physics";
import { pointIn } from "./measure.js";
import type { RunningWorld } from "./running-world.js";

export type Dragging = {
  /** Whether a pointer is holding the particle now. */
  readonly holding: boolean;
  /** Stops listening for pointers, letting go of the particle if held. */
  stop(): void;
};

// How far, in screen px, the pointer must move before a press counts as a drag,
// takes the pointer, and has the click that ends it swallowed.
const DRAG_SLOP = 3;

const TAP_HIGHLIGHT = "-webkit-tap-highlight-color";

/**
 * Lets pointers pick up `particle` by pressing on `element`. `world` finds
 * the running World at the moment of pressing; `fixedWhenReleased` says
 * whether the particle should stay fixed once let go, as it should if it was
 * fixed before it was held.
 */
export function startDragging(
  element: HTMLElement,
  particle: Particle,
  world: () => RunningWorld | undefined,
  fixedWhenReleased: () => boolean,
): Dragging {
  let hold:
    | {
        pointerId: number;
        running: RunningWorld;
        // From the pointer to the particle's centre, so the particle keeps
        // the point it was picked up by under the pointer.
        offset: { x: number; y: number };
        // Where the particle was at the last Step.
        last: { x: number; y: number };
        // Steps in a row in which the pointer has not moved.
        stillSteps: number;
        // Lets the World settle again once the particle is let go.
        letSettle: () => void;
        // Takes `follow` out of the World.
        stopFollowing: () => void;
      }
    | undefined;
  // Where the press began, and whether it has moved far enough to be a drag.
  const pressed = { x: 0, y: 0 };
  let dragged = false;

  // Run once per Step while held, before movement. It keeps the previous
  // position one Step behind, so on release the particle carries on at the
  // speed it was moving. Pointer events arrive once a frame and a frame can
  // run two Steps, so only two Steps in a row without movement count as the
  // pointer having stopped.
  const follow: Force = () => {
    if (!hold || catchUp()) return;
    if (++hold.stillSteps >= 2) {
      particle.px = particle.x;
      particle.py = particle.y;
    }
  };

  // If the pointer has moved since the last Step, makes that movement the
  // particle's latest, and says so.
  function catchUp(): boolean {
    if (!hold) return false;
    const { last } = hold;
    if (particle.x === last.x && particle.y === last.y) return false;
    particle.px = last.x;
    particle.py = last.y;
    last.x = particle.x;
    last.y = particle.y;
    hold.stillSteps = 0;
    return true;
  }

  // A pointer event's position in the World.
  function inWorld(running: RunningWorld, event: PointerEvent) {
    return pointIn(running.element, event.clientX, event.clientY);
  }

  function onPointerDown(event: PointerEvent) {
    if (hold || !event.isPrimary || event.button !== 0) return;
    const running = world();
    // A still World moves nothing, so nothing is picked up in it.
    if (!running || running.still) return;
    const at = inWorld(running, event);
    hold = {
      pointerId: event.pointerId,
      running,
      offset: { x: particle.x - at.x, y: particle.y - at.y },
      last: { x: particle.x, y: particle.y },
      stillSteps: 0,
      // Picking up a particle wakes a sleeping World, and it stays awake
      // while held: the pointer moves the particle, not the World.
      letSettle: running.keepAwake(),
      stopFollowing: running.addForce(follow),
    };
    particle.fixed = true;
    particle.px = particle.x;
    particle.py = particle.y;

    pressed.x = event.clientX;
    pressed.y = event.clientY;
    dragged = false;
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", letGo);
    window.addEventListener("pointercancel", letGo);
  }

  function onPointerMove(event: PointerEvent) {
    if (event.pointerId !== hold?.pointerId) return;
    const at = inWorld(hold.running, event);
    particle.x = at.x + hold.offset.x;
    particle.y = at.y + hold.offset.y;
    const distance = Math.hypot(
      event.clientX - pressed.x,
      event.clientY - pressed.y,
    );
    if (dragged || distance <= DRAG_SLOP) return;
    dragged = true;
    // Keeps the pointer's events coming here if it leaves the element or
    // the window. Not before: a press released in place must end on what
    // it pressed, as a tap there, which a captured pointer's release would
    // not.
    element.setPointerCapture?.(event.pointerId);
  }

  function letGo(event: PointerEvent) {
    if (event.pointerId === hold?.pointerId) release();
  }

  function release() {
    if (!hold) return;
    // A move since the last Step is the throw, rather than that move and the
    // one before together. Without one, the throw is the last Step's.
    catchUp();
    hold.stopFollowing();
    hold.letSettle();
    hold = undefined;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", letGo);
    window.removeEventListener("pointercancel", letGo);

    particle.fixed = fixedWhenReleased();
    // A particle that stays fixed should not carry a throw it would release
    // if unfixed later.
    if (particle.fixed) {
      particle.px = particle.x;
      particle.py = particle.y;
    }
  }

  // A drag that ends over a link must not follow it.
  function onClick(event: MouseEvent) {
    if (!dragged) return;
    dragged = false;
    event.preventDefault();
    event.stopPropagation();
  }

  // While held, the browser must not select text or start dragging a link
  // or image itself.
  function onNativeDrag(event: Event) {
    if (hold) event.preventDefault();
  }

  // Only a draggable particle claims a touch: everything else lets the page
  // scroll.
  const touchAction = element.style.touchAction;
  element.style.touchAction = "none";
  // Its listeners make iOS Safari flash a grey box over it on every tap.
  const tapHighlight = element.style.getPropertyValue(TAP_HIGHLIGHT);
  element.style.setProperty(TAP_HIGHLIGHT, "transparent");
  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("click", onClick, true);
  element.addEventListener("selectstart", onNativeDrag);
  element.addEventListener("dragstart", onNativeDrag);

  return {
    get holding() {
      return hold !== undefined;
    },
    stop() {
      release();
      element.style.touchAction = touchAction;
      element.style.setProperty(TAP_HIGHLIGHT, tapHighlight);
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("click", onClick, true);
      element.removeEventListener("selectstart", onNativeDrag);
      element.removeEventListener("dragstart", onNativeDrag);
    },
  };
}
