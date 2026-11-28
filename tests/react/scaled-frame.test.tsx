// @vitest-environment jsdom
// An element whose own pixels are drawn at a different scale from the
// World's: inside a scaled frame between it and the World, or outside a World
// drawn at a different scale, joined by name. The `translate` written on it is
// in its own pixels, so it is drawn exactly where its particle is in the
// World.
import { attachParticle, World, type Attachment } from "decaf-physics/react";
import { act } from "react";
import { beforeEach, expect, test } from "vitest";
import { element, fakeBrowser, frames, mount } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#frame", { x: 0, y: 0, width: 400, height: 300 });
});

/** A frame laid out as `#frame`, scaled by half about its top-left corner. */
function halfFrame(parent: HTMLElement): HTMLElement {
  const frame = document.createElement("div");
  frame.id = "frame";
  frame.style.transform = "matrix(0.5, 0, 0, 0.5, 0, 0)";
  frame.style.transformOrigin = "0px 0px";
  parent.append(frame);
  return frame;
}

/** A plain element with `id`, put inside `parent`. */
function child(parent: HTMLElement, id: string): HTMLElement {
  const made = document.createElement("div");
  made.id = id;
  parent.append(made);
  return made;
}

/** Where `drawn` is drawn in the World, in its own pixels: its centre. */
function drawnAt(drawn: HTMLElement): { x: number; y: number } {
  const world = element("[data-world]");
  const scaled = world.getBoundingClientRect();
  const scaleX = scaled.width / world.offsetWidth;
  const scaleY = scaled.height / world.offsetHeight;
  const box = drawn.getBoundingClientRect();
  return {
    x: (box.x + box.width / 2 - scaled.x) / scaleX,
    y: (box.y + box.height / 2 - scaled.y) / scaleY,
  };
}

test("inside a frame scaled by half, an element is drawn resting on the World's floor", () => {
  // Laid out 40 × 20 in the frame, so drawn 20 × 10: radius 10.
  browser.layout("#a", { x: 180, y: 140, width: 40, height: 20 });
  mount(<World data-world gravity={{ x: 0, y: 1000 }} edges="bounce" />);
  const a = child(halfFrame(element("[data-world]")), "a");
  let attachment: Attachment | undefined;
  act(() => {
    attachment = attachParticle(a);
  });
  frames(600);

  const { particle } = attachment!;
  expect(particle.y).toBeCloseTo(290, 1);
  expect(drawnAt(a).x).toBeCloseTo(particle.x, 1);
  expect(drawnAt(a).y).toBeCloseTo(particle.y, 1);
  attachment!.detach();
});

test("inside a frame scaled by half, an element starting with an inline translate starts where it is drawn, and is tethered to its Home", () => {
  // Laid out centred at (200, 150) in the frame, so drawn at (100, 75); 40 px
  // right in its own pixels is 20 in the World's.
  browser.layout("#a", { x: 180, y: 140, width: 40, height: 20 });
  mount(<World data-world />);
  const a = child(halfFrame(element("[data-world]")), "a");
  a.style.translate = "40px 0px";
  let attachment: Attachment | undefined;
  act(() => {
    attachment = attachParticle(a, { tether: 2 });
  });
  frames(1);

  const { particle } = attachment!;
  expect(particle.x).toBeCloseTo(120, 5);
  expect(particle.y).toBeCloseTo(75, 5);
  expect(drawnAt(a).x).toBeCloseTo(particle.x, 5);
  // Not moving yet: one frame of a tether's pull moves it by a hair.
  expect(Math.abs(particle.x - particle.px)).toBeLessThan(0.1);

  // Still within a hair of its Home, where the frame draws its layout box.
  frames(600);
  expect(particle.x).toBeCloseTo(100, 0);
  expect(drawnAt(a).x).toBeCloseTo(particle.x, 1);
  expect(drawnAt(a).y).toBeCloseTo(75, 5);
  attachment!.detach();
});

test("inside a frame scaled by half, two overlapping elements are eased apart and drawn no longer overlapping", () => {
  // Each 40 × 40 in the frame, drawn 20 × 20: radius 10. Drawn centred at
  // (100, 75) and (110, 75), overlapping by half. Heavy drag stops them
  // soon after they stop touching.
  browser.layout("#a", { x: 180, y: 130, width: 40, height: 40 });
  browser.layout("#b", { x: 200, y: 130, width: 40, height: 40 });
  mount(<World data-world drag={20} />);
  const frame = halfFrame(element("[data-world]"));
  const a = child(frame, "a");
  const b = child(frame, "b");
  const attached = [a, b].map((each) => attachParticle(each));
  frames(600);

  const [first, second] = attached.map((each) => each.particle);
  expect(drawnAt(a).x).toBeCloseTo(first!.x, 1);
  expect(drawnAt(b).x).toBeCloseTo(second!.x, 1);
  // Between touching and a few pixels apart: not overlapping.
  const apart = drawnAt(b).x - drawnAt(a).x;
  expect(apart).toBeGreaterThanOrEqual(20);
  expect(apart).toBeLessThan(30);
  for (const each of attached) each.detach();
});

/** Sends a pointer event of `type` at a point on screen to `target`. */
function press(target: EventTarget, type: string, x: number, y: number) {
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
        button: type === "pointermove" ? -1 : 0,
      }),
    );
  });
}

test("inside a frame scaled by half, a dragged element keeps the point it was picked up by under the pointer", () => {
  // Drawn centred at (100, 75), in a World drawn at its own scale on screen.
  browser.layout("#a", { x: 180, y: 130, width: 40, height: 40 });
  mount(<World data-world />);
  const a = child(halfFrame(element("[data-world]")), "a");
  const attachment = attachParticle(a, { draggable: true });
  frames(1);

  // Picked up 5 px right of its centre, then carried up and left.
  press(a, "pointerdown", 105, 75);
  for (let step = 1; step <= 5; step++) {
    press(a, "pointermove", 105 - step * 10, 75 - step * 10);
    frames(1);
  }

  expect(drawnAt(a).x).toBeCloseTo(50, 5);
  expect(drawnAt(a).y).toBeCloseTo(25, 5);
  press(a, "pointerup", 55, 25);
  attachment.detach();
});

/**
 * Mounts a World named "hero" inside a frame scaled by half, so it is drawn
 * at half its own scale on screen, and an element `#b` outside it, laid out
 * 20 × 20 on the page centred at (100, 50) on screen: centred at (200, 100)
 * in the World, 40 × 40 in its pixels.
 */
function outsideHalfWorld(worldProps: Record<string, unknown>) {
  browser.layout("#b", { x: 90, y: 40, width: 20, height: 20 });
  mount(
    <div
      id="frame"
      style={{
        transform: "matrix(0.5, 0, 0, 0.5, 0, 0)",
        transformOrigin: "0px 0px",
      }}
    >
      <World data-world name="hero" {...worldProps} />
    </div>,
  );
  return child(document.body, "b");
}

test("an element outside a World drawn at half scale, joined by name, is drawn resting on its floor, and the World settles", () => {
  let settled = 0;
  const b = outsideHalfWorld({
    gravity: { x: 0, y: 1000 },
    edges: "bounce",
    onSettle: () => settled++,
  });
  const attachment = attachParticle(b, { world: "hero" });
  frames(600);

  // On the floor, with a radius of 20, and drawn there.
  const { particle } = attachment;
  expect(particle.y).toBeCloseTo(280, 1);
  expect(drawnAt(b).x).toBeCloseTo(particle.x, 1);
  expect(drawnAt(b).y).toBeCloseTo(particle.y, 1);
  expect(settled).toBe(1);
  attachment.detach();
});

test("an element outside a World drawn at half scale, starting with an inline translate, is tethered to its Home, which stays put", () => {
  let settled = 0;
  const b = outsideHalfWorld({ onSettle: () => settled++ });
  // 10 px right in its own pixels is 20 in the World's.
  b.style.translate = "10px 0px";
  const attachment = attachParticle(b, { world: "hero", tether: 2 });
  frames(1);

  const { particle } = attachment;
  expect(particle.x).toBeCloseTo(220, 5);
  expect(drawnAt(b).x).toBeCloseTo(particle.x, 5);

  // Tethered back to where layout put it, which is where its Home stayed.
  frames(1800);
  expect(settled).toBe(1);
  expect(particle.x).toBeCloseTo(200, 0);
  expect(drawnAt(b).x).toBeCloseTo(particle.x, 1);
  expect(drawnAt(b).y).toBeCloseTo(100, 5);
  attachment.detach();
});

test("an element outside its World takes a new scale when its Home is next looked at", () => {
  const b = outsideHalfWorld({ gravity: { x: 0, y: 1000 }, edges: "bounce" });
  const attachment = attachParticle(b, { world: "hero" });
  frames(600);
  // The World is drawn at its own scale from now on, which nothing hears of:
  // b is now 20 × 20 in the World's pixels, radius 10.
  element("#frame").style.transform = "none";
  frames(600);

  const { particle } = attachment;
  expect(particle.radius).toBe(10);
  expect(particle.y).toBeCloseTo(290, 1);
  expect(drawnAt(b).x).toBeCloseTo(particle.x, 1);
  expect(drawnAt(b).y).toBeCloseTo(particle.y, 1);
  attachment.detach();
});
