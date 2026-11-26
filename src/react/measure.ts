// Measuring on screen, in the World element's own pixels. Boxes and pointer
// positions come in screen pixels, where an ancestor's CSS transform (a
// zoomed editor canvas, a scaled section of a page) may have scaled
// everything. The engine works in the World element's own, untransformed
// pixels, the ones the `translate` written on each element is in, so every
// measurement is converted by the World element's scale on screen at the
// moment it is taken. Then the engine's numbers mean the same at any scale.

type Box = { x: number; y: number; width: number; height: number };

/**
 * The World element as it is on screen: where its top-left corner is, how
 * much it is scaled across and down, and its size in its own pixels.
 */
type OnScreen = Box & { scaleX: number; scaleY: number };

function onScreen(world: HTMLElement): OnScreen {
  const box = world.getBoundingClientRect();
  const across = scaleOf(box.width, world.offsetWidth);
  const down = scaleOf(box.height, world.offsetHeight);
  // An empty side says nothing about scale, so it takes the other's.
  const scaleX = across ?? down ?? 1;
  const scaleY = down ?? across ?? 1;
  return {
    x: box.x,
    y: box.y,
    width: box.width / scaleX,
    height: box.height / scaleY,
    scaleX,
    scaleY,
  };
}

/** How many screen pixels each own pixel takes, or undefined for an empty side. */
function scaleOf(screenSize: number, ownSize: number): number | undefined {
  if (!(ownSize > 0 && screenSize > 0)) return undefined;
  // Offset sizes are whole pixels, so a difference of less than one is
  // rounding, not scale.
  return Math.abs(screenSize - ownSize) < 1 ? 1 : screenSize / ownSize;
}

function toOwn(world: OnScreen, clientX: number, clientY: number) {
  return {
    x: (clientX - world.x) / world.scaleX,
    y: (clientY - world.y) / world.scaleY,
  };
}

/** The World element's size, in its own pixels: its bounds. */
export function sizeOf(world: HTMLElement): { width: number; height: number } {
  const { width, height } = onScreen(world);
  return { width, height };
}

/**
 * Where `element` is in the World, in the World element's own pixels: its
 * centre, measured from the World's top-left corner, and its size.
 */
export function boxIn(world: HTMLElement, element: Element): Box {
  const scaled = onScreen(world);
  const box = element.getBoundingClientRect();
  return {
    ...toOwn(scaled, box.x + box.width / 2, box.y + box.height / 2),
    width: box.width / scaled.scaleX,
    height: box.height / scaled.scaleY,
  };
}

/** A point on screen, as a pointer reports it, in the World's own pixels. */
export function pointIn(
  world: HTMLElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  return toOwn(onScreen(world), clientX, clientY);
}
