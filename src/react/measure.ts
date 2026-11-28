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
  const { scaleX, scaleY } = scales(
    scaleOf(box.width, world.offsetWidth),
    scaleOf(box.height, world.offsetHeight),
  );
  return {
    x: box.x,
    y: box.y,
    width: box.width / scaleX,
    height: box.height / scaleY,
    scaleX,
    scaleY,
  };
}

/**
 * How many pixels of a scaled size each own pixel takes, or undefined for an
 * empty side.
 */
function scaleOf(scaledSize: number, ownSize: number): number | undefined {
  if (!(ownSize > 0 && scaledSize > 0)) return undefined;
  // An own size is a whole-pixel offset size, or made from them, so a
  // difference of less than one is taken as rounding, not scale.
  return Math.abs(scaledSize - ownSize) < 1 ? 1 : scaledSize / ownSize;
}

/** The scales across and down, where an empty side takes the other's. */
function scales(across: number | undefined, down: number | undefined) {
  // An empty side says nothing about scale.
  return { scaleX: across ?? down ?? 1, scaleY: down ?? across ?? 1 };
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

/**
 * Where layout put `element` in the World, in the World element's own
 * pixels: like `boxIn`, but with the element's own CSS `transform` undone, so
 * an appear, loop or hover effect playing on it when it is measured is left
 * out. Its size is its laid-out size, as drawn in the World. Transforms on
 * the elements it sits inside stay in, as they do for `boxIn`.
 *
 * Its own transform is undone at the scale those elements draw it at, so
 * inside a scaled frame it is undone by as much as it moved the element on
 * screen. That scale is only what a scale on them does, found from rounded
 * sizes, so it is close but not exact, and a scale within a pixel of 1 is
 * taken as 1. A rotation on them is not allowed for, and leaves the result
 * approximate.
 */
export function layoutBoxIn(world: HTMLElement, element: HTMLElement): Box {
  const box = boxIn(world, element);
  const own = ownTransform(element);
  if (!own) return box;
  const [a, b, c, d, e, f] = own.matrix;
  const { width, height, ownWidth, ownHeight, scaleX, scaleY } =
    laidOutSizeAndScale(element, box, own.matrix);
  // A transformed box is symmetric about its centre, so the centre of its
  // bounding box is where the transform took the layout box's centre. That
  // move is worked out in the element's own pixels, where its transform and
  // origin are, and taken back off in the World's.
  const fromOriginX = ownWidth / 2 - (own.originX ?? ownWidth / 2);
  const fromOriginY = ownHeight / 2 - (own.originY ?? ownHeight / 2);
  return {
    x: box.x - (a * fromOriginX + c * fromOriginY + e - fromOriginX) * scaleX,
    y: box.y - (b * fromOriginX + d * fromOriginY + f - fromOriginY) * scaleY,
    width,
    height,
  };
}

/** The 2D part of a CSS transform matrix: `matrix(a, b, c, d, e, f)`. */
type Matrix = [
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
];

/**
 * The element's laid-out size, in the World's own pixels and in its own, and
 * how many of the World's each of its own pixels takes: more or less than one when an element
 * it sits inside, between it and the World, is scaled.
 *
 * Its bounding box, `box`, is `|a|·width + |c|·height` across and
 * `|b|·width + |d|·height` down, which is solved for the two. That is exact,
 * where `offsetWidth` and `offsetHeight`, its size in its own pixels, are
 * rounded, so they give only the scale. Turned close to 45°, the two sides
 * cannot be told apart from the bounding box, and the rounded sizes are
 * scaled instead.
 */
function laidOutSizeAndScale(
  element: HTMLElement,
  box: Box,
  [a, b, c, d]: Matrix,
) {
  const [ac, bc, cc, dc] = [a, b, c, d].map(Math.abs) as Matrix;
  const offsetWidth = element.offsetWidth;
  const offsetHeight = element.offsetHeight;
  const determinant = ac * dc - cc * bc;
  if (Math.abs(determinant) < 0.1 * (ac * dc + cc * bc)) {
    const { scaleX, scaleY } = scales(
      scaleOf(box.width, ac * offsetWidth + cc * offsetHeight),
      scaleOf(box.height, bc * offsetWidth + dc * offsetHeight),
    );
    return {
      width: offsetWidth * scaleX,
      height: offsetHeight * scaleY,
      ownWidth: offsetWidth,
      ownHeight: offsetHeight,
      scaleX,
      scaleY,
    };
  }
  const width = (dc * box.width - cc * box.height) / determinant;
  const height = (ac * box.height - bc * box.width) / determinant;
  const { scaleX, scaleY } = scales(
    scaleOf(width, offsetWidth),
    scaleOf(height, offsetHeight),
  );
  return {
    width,
    height,
    ownWidth: width / scaleX,
    ownHeight: height / scaleY,
    scaleX,
    scaleY,
  };
}

/**
 * The 2D part of the element's own computed `transform`, and its
 * `transform-origin` in px from its top-left corner, or undefined for none.
 * The computed value is `none`, `matrix()` or `matrix3d()`.
 */
function ownTransform(
  element: HTMLElement,
): { matrix: Matrix; originX?: number; originY?: number } | undefined {
  const style = getComputedStyle(element);
  const [, is3d, list] = /^matrix(3d)?\(([^)]*)\)$/.exec(style.transform) ?? [];
  if (list === undefined) return undefined;
  const numbers = list.split(",").map(Number);
  const matrix = is3d ? [0, 1, 4, 5, 12, 13].map((i) => numbers[i]) : numbers;
  if (matrix.length !== 6 || !matrix.every((n) => Number.isFinite(n))) {
    return undefined;
  }
  // A browser computes the origin in px; anything else is taken as the
  // default, the centre.
  const [originX, originY] = style.transformOrigin
    .split(" ")
    .map((part) => (part.endsWith("px") ? parseFloat(part) : undefined));
  return { matrix: matrix as Matrix, originX, originY };
}

/** A point on screen, as a pointer reports it, in the World's own pixels. */
export function pointIn(
  world: HTMLElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  return toOwn(onScreen(world), clientX, clientY);
}
