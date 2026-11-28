// Measuring on screen, in the World element's own pixels. Boxes and pointer
// positions come in screen pixels, where an ancestor's CSS transform (a
// zoomed editor canvas, a scaled section of a page) may have scaled
// everything. The engine works in the World element's own, untransformed
// pixels, so every measurement is converted by the World element's scale on
// screen at the moment it is taken. Then the engine's numbers mean the same
// at any scale. The `translate` written on an element is in its own pixels,
// which are the World's only when nothing between the two is scaled
// differently, so `layoutBoxIn` also gives the scale between them.

type Box = { x: number; y: number; width: number; height: number };

/** How many pixels of another scale each of one's own takes, across and down. */
type Scale = { scaleX: number; scaleY: number };

/**
 * The World element as it is on screen: where its top-left corner is, how
 * much it is scaled across and down, and its size in its own pixels.
 */
type OnScreen = Box & Scale;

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
 * pixels: like `boxIn`, but with the element's own CSS `transform`, `rotate`
 * and `scale` undone, so an appear, loop or hover effect playing on it when it
 * is measured is left out. Its size is its laid-out size, as drawn in the World. Transforms on
 * the elements it sits inside stay in, as they do for `boxIn`. So does
 * Framer's centring, a leading −50% translate in its inline `transform`,
 * which is layout (ADR 0006).
 *
 * With the box comes its scale: how many of the World's pixels each of the
 * element's own takes on screen, across and down, which is what its
 * `translate` is in. It is 1 unless something between the element and the
 * World, a scaled frame around the element or a different scale on the
 * World, draws them at different scales. Its own transform is undone at that
 * scale, so inside a scaled frame it is undone by as much as it moved the
 * element on screen. The scale is only what a scale between them does, found
 * from rounded sizes, so it is close but not exact, and a scale within a
 * pixel of 1 is taken as 1. A rotation between them is not allowed for, and
 * leaves the result approximate.
 */
export function layoutBoxIn(
  world: HTMLElement,
  element: HTMLElement,
): Box & Scale {
  const box = boxIn(world, element);
  const own = ownTransform(element);
  if (!own) {
    return {
      ...box,
      ...scales(
        scaleOf(box.width, element.offsetWidth),
        scaleOf(box.height, element.offsetHeight),
      ),
    };
  }
  const [a, b, c, d, e, f] = own.matrix;
  const { width, height, ownWidth, ownHeight, scaleX, scaleY } =
    laidOutSizeAndScale(element, box, own.matrix);
  // A transformed box is symmetric about its centre, so the centre of its
  // bounding box is where the transform took the layout box's centre. That
  // move is worked out in the element's own pixels, where its transform and
  // origin are, and taken back off in the World's.
  const fromOriginX = ownWidth / 2 - (own.originX ?? ownWidth / 2);
  const fromOriginY = ownHeight / 2 - (own.originY ?? ownHeight / 2);
  // With all of it undone, a centring that is layout is put back: its move
  // in the element's own pixels, not scaled or turned by its own `scale` and
  // `rotate`, since those are undone.
  const [centringAcross, centringDown] = centring(element);
  const centredX = centringAcross * ownWidth;
  const centredY = centringDown * ownHeight;
  return {
    x:
      box.x -
      (a * fromOriginX + c * fromOriginY + e - fromOriginX - centredX) * scaleX,
    y:
      box.y -
      (b * fromOriginX + d * fromOriginY + f - fromOriginY - centredY) * scaleY,
    width,
    height,
    scaleX,
    scaleY,
  };
}

/**
 * How far Framer's centring moves `element`, as fractions of its laid-out
 * width and height: a leading `translate(-50%, -50%)`, `translateX(-50%)` or
 * `translateY(-50%)` in its inline `transform`, which is layout, not an
 * effect (ADR 0006). Framer writes an effect after it in the same property,
 * so it is found in the inline text, where it is first, and not in the
 * computed matrix. Any other transform is no centring: `[0, 0]`.
 */
function centring(element: HTMLElement): [across: number, down: number] {
  const transform = element.style.transform;
  const found = centrings.find(([prefix]) => prefix.test(transform));
  return found ? found[1] : [0, 0];
}

/** Framer's centring translates, each with how far it moves an element. */
const centrings: [prefix: RegExp, move: [across: number, down: number]][] = [
  [/^\s*translate\(\s*-50%\s*,\s*-50%\s*\)/, [-0.5, -0.5]],
  [/^\s*translateX\(\s*-50%\s*\)/, [-0.5, 0]],
  [/^\s*translateY\(\s*-50%\s*\)/, [0, -0.5]],
];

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
 * The 2D part of the element's own transform, and its `transform-origin` in
 * px from its top-left corner, or undefined for none. Its own transform is
 * its computed `rotate`, `scale` and `transform`, composed as CSS draws them:
 * all inside its `translate`, which is the World's to write, so all of them
 * are undone, as ADR 0006 says. Framer's centring is in it too, and is put
 * back by `layoutBoxIn`.
 */
function ownTransform(
  element: HTMLElement,
): { matrix: Matrix; originX?: number; originY?: number } | undefined {
  const style = getComputedStyle(element);
  const parts = [
    rotation(style.rotate),
    scaling(style.scale),
    transformMatrix(style.transform),
  ].filter((part) => part !== undefined);
  if (parts.length === 0) return undefined;
  // A browser computes the origin in px; anything else is taken as the
  // default, the centre.
  const [originX, originY] = style.transformOrigin
    .split(" ")
    .map((part) => (part.endsWith("px") ? parseFloat(part) : undefined));
  return { matrix: parts.reduce(times), originX, originY };
}

/**
 * The 2D part of a computed `transform`: `none`, `matrix()` or `matrix3d()`.
 */
function transformMatrix(value: string): Matrix | undefined {
  const [, is3d, list] = /^matrix(3d)?\(([^)]*)\)$/.exec(value) ?? [];
  if (list === undefined) return undefined;
  const numbers = list.split(",").map(Number);
  const matrix = is3d ? [0, 1, 4, 5, 12, 13].map((i) => numbers[i]) : numbers;
  if (matrix.length !== 6 || !matrix.every((n) => Number.isFinite(n))) {
    return undefined;
  }
  return matrix as Matrix;
}

/**
 * A computed `rotate` as a matrix: an angle, about the z axis given by name
 * or as `0 0 z`. A turn about any other axis is 3D, and is left out.
 */
function rotation(value: string | undefined): Matrix | undefined {
  const parts = (value ?? "").split(" ").filter(Boolean);
  const angle = parts.pop();
  if (angle === undefined || angle === "none") return undefined;
  const axis = parts.join(" ");
  const turnsAboutZ =
    axis === "" || axis === "z" || /^0 0 [\d.]*[1-9]/.test(axis);
  const turnsBackAboutZ = /^0 0 -[\d.]*[1-9]/.test(axis);
  if (!turnsAboutZ && !turnsBackAboutZ) return undefined;
  const radians = toRadians(angle) * (turnsBackAboutZ ? -1 : 1);
  if (!Number.isFinite(radians)) return undefined;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [cos, sin, -sin, cos, 0, 0];
}

/** A CSS angle in radians, or NaN for one it cannot read. */
function toRadians(angle: string): number {
  const amount = parseFloat(angle);
  if (angle.endsWith("grad")) return (amount * Math.PI) / 200;
  if (angle.endsWith("deg")) return (amount * Math.PI) / 180;
  if (angle.endsWith("rad")) return amount;
  if (angle.endsWith("turn")) return amount * 2 * Math.PI;
  return angle === "0" ? 0 : NaN;
}

/**
 * A computed `scale` as a matrix: across, then down, which is across unless
 * given, each a number or a percentage. A scale along z is 3D, and left out.
 */
function scaling(value: string | undefined): Matrix | undefined {
  const parts = (value ?? "").split(" ").filter(Boolean);
  if (parts.length === 0 || parts[0] === "none") return undefined;
  const [across = 1, down = across] = parts.map((part) =>
    part.endsWith("%") ? parseFloat(part) / 100 : Number(part),
  );
  if (!Number.isFinite(across) || !Number.isFinite(down)) return undefined;
  return [across, 0, 0, down, 0, 0];
}

/** The matrix `p q`, as CSS composes them: `q` acts first, then `p`. */
function times(p: Matrix, q: Matrix): Matrix {
  const [pa, pb, pc, pd, pe, pf] = p;
  const [qa, qb, qc, qd, qe, qf] = q;
  return [
    pa * qa + pc * qb,
    pb * qa + pd * qb,
    pa * qc + pc * qd,
    pb * qc + pd * qd,
    pa * qe + pc * qf + pe,
    pb * qe + pd * qf + pf,
  ];
}

/** A point on screen, as a pointer reports it, in the World's own pixels. */
export function pointIn(
  world: HTMLElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  return toOwn(onScreen(world), clientX, clientY);
}
