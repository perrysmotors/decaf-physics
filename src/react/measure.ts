// Measuring on screen, in the World element's own pixels. Boxes and pointer
// positions come in screen pixels, where an ancestor's CSS transform (a
// zoomed editor canvas, a scaled section of a page) may have scaled
// everything. The engine works in the World element's own, untransformed
// pixels, the ones the `translate` written on each element is in, so every
// measurement is converted by the World element's scale on screen at the
// moment it is taken. Then the engine's numbers mean the same at any scale.

type Box = { x: number; y: number; width: number; height: number };

/**
 * Where the World element's top-left corner is on screen, how much it is
 * scaled there, and its size in its own pixels.
 */
type Frame = Box & { scaleX: number; scaleY: number };

function frameOf(world: HTMLElement): Frame {
  const box = world.getBoundingClientRect();
  const x = scale(box.width, world.offsetWidth);
  const y = scale(box.height, world.offsetHeight);
  // An empty side says nothing about scale, so it takes the other's.
  const scaleX = x ?? y ?? 1;
  const scaleY = y ?? x ?? 1;
  return {
    x: box.x,
    y: box.y,
    width: box.width / scaleX,
    height: box.height / scaleY,
    scaleX,
    scaleY,
  };
}

function scale(onScreen: number, own: number): number | undefined {
  if (!(own > 0 && onScreen > 0)) return undefined;
  // Offset sizes are whole pixels, so a difference of less than one is
  // rounding, not scale.
  return Math.abs(onScreen - own) < 1 ? 1 : onScreen / own;
}

/** The World element's size, in its own pixels: its bounds. */
export function sizeOf(world: HTMLElement): { width: number; height: number } {
  const { width, height } = frameOf(world);
  return { width, height };
}

/**
 * Where `element` is in the World, in the World element's own pixels: its
 * centre, measured from the World's top-left corner, and its size.
 */
export function boxIn(world: HTMLElement, element: Element): Box {
  const frame = frameOf(world);
  const box = element.getBoundingClientRect();
  return {
    x: (box.x + box.width / 2 - frame.x) / frame.scaleX,
    y: (box.y + box.height / 2 - frame.y) / frame.scaleY,
    width: box.width / frame.scaleX,
    height: box.height / frame.scaleY,
  };
}

/** A point on screen, as a pointer reports it, in the World's own pixels. */
export function pointIn(
  world: HTMLElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const frame = frameOf(world);
  return {
    x: (clientX - frame.x) / frame.scaleX,
    y: (clientY - frame.y) / frame.scaleY,
  };
}
