// @vitest-environment jsdom
// A particle's Home and automatic radius come from where layout put its
// element, whatever the element's own CSS `transform`, `rotate` and `scale`
// are doing when it is measured: an appear, loop or hover effect is not part
// of its Home.
// jsdom does not resolve a transform, so these tests write the matrix a
// browser would compute for it, or a list of functions the fake browser
// resolves to one.
import {
  attachAttractor,
  attachParticle,
  Particle,
  World,
  type Attachment,
} from "decaf-physics/react";
import { act } from "react";
import { beforeEach, describe, expect, test } from "vitest";
import { element, fakeBrowser, frames, mount, translation } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  // Laid out centred at (200, 150), 40 × 20: radius 20.
  browser.layout("#a", { x: 180, y: 140, width: 40, height: 20 });
});

/**
 * Attaches a plain element laid out as `#a`, with its own transform. With
 * `inHalfFrame`, it sits inside a frame that fills the World and is scaled
 * by half about its top-left corner.
 */
function attachTransformed(
  transform: string,
  origin = "",
  { inHalfFrame = false } = {},
): { a: HTMLElement; attachment: Attachment } {
  return attachStyled({ transform, transformOrigin: origin }, { inHalfFrame });
}

/**
 * Attaches a plain element laid out as `#a`, with `style` written on it, in
 * a still World or one with `gravity` and edges that bounce. With
 * `inHalfFrame`, as for `attachTransformed`.
 */
function attachStyled(
  style: Partial<
    Pick<
      CSSStyleDeclaration,
      "transform" | "transformOrigin" | "rotate" | "scale"
    >
  >,
  { inHalfFrame = false, gravity = 0 } = {},
): { a: HTMLElement; attachment: Attachment } {
  mount(<World data-world gravity={{ x: 0, y: gravity }} edges="bounce" />);
  const a = document.createElement("div");
  a.id = "a";
  Object.assign(a.style, style);
  let parent = element("[data-world]");
  if (inHalfFrame) parent = halfFrame(parent);
  parent.append(a);
  let attachment: Attachment | undefined;
  act(() => {
    attachment = attachParticle(a, {});
  });
  return { a, attachment: attachment! };
}

/** A frame laid out as `#frame`, scaled by half about its top-left corner. */
function halfFrame(parent: HTMLElement): HTMLElement {
  browser.layout("#frame", { x: 0, y: 0, width: 400, height: 300 });
  const frame = document.createElement("div");
  frame.id = "frame";
  frame.style.transform = "matrix(0.5, 0, 0, 0.5, 0, 0)";
  frame.style.transformOrigin = "0px 0px";
  parent.append(frame);
  return frame;
}

const cos = Math.cos(Math.PI / 6);
const sin = Math.sin(Math.PI / 6);
const half = Math.SQRT1_2;

/** Each transform an element is measured with: a name, its matrix, its origin. */
const transforms: [string, string, string][] = [
  ["no transform", "none", ""],
  ["translateX(20px) scale(1.3)", "matrix(1.3, 0, 0, 1.3, 20, 0)", ""],
  ["rotate(30deg)", `matrix(${cos}, ${sin}, ${-sin}, ${cos}, 0, 0)`, ""],
  // Its sides cannot be told apart from its bounding box.
  ["rotate(45deg)", `matrix(${half}, ${half}, ${-half}, ${half}, 0, 0)`, ""],
  ["scale(2) about its top-left corner", "matrix(2, 0, 0, 2, 0, 0)", "0px 0px"],
  [
    "a 3D matrix",
    "matrix3d(1.3, 0, 0, 0, 0, 1.3, 0, 0, 0, 0, 1, 0, 20, -80, 5, 1)",
    "",
  ],
];

describe.each(transforms)(
  "an element measured with %s",
  (_, transform, origin) => {
    test("has its Home at the centre of its layout box", () => {
      const { attachment } = attachTransformed(transform, origin);
      frames(1);
      expect(attachment.particle.x).toBeCloseTo(200, 5);
      expect(attachment.particle.y).toBeCloseTo(150, 5);
      attachment.detach();
    });

    test("has the automatic radius of its laid-out size", () => {
      const { attachment } = attachTransformed(transform, origin);
      frames(1);
      expect(attachment.particle.radius).toBeCloseTo(20, 5);
      attachment.detach();
    });
  },
);

/**
 * Each of an element's own `rotate` and `scale` properties, which play on top
 * of its `translate` as its `transform` does, and are undone with it.
 */
const properties: [string, Parameters<typeof attachStyled>[0]][] = [
  ["scale: 2", { scale: "2" }],
  ["scale: 1.3 0.8", { scale: "1.3 0.8" }],
  ["rotate: 30deg", { rotate: "30deg" }],
  [
    "rotate: 30deg and scale: 1.3, with translateX(20px)",
    { rotate: "30deg", scale: "1.3", transform: "matrix(1, 0, 0, 1, 20, 0)" },
  ],
  [
    "scale: 2 about its top-left corner",
    { scale: "2", transformOrigin: "0px 0px" },
  ],
];

describe.each(properties)("an element measured with %s", (_, style) => {
  test("has its Home and automatic radius from its layout box", () => {
    const { attachment } = attachStyled(style);
    frames(1);
    expect(attachment.particle.x).toBeCloseTo(200, 5);
    expect(attachment.particle.y).toBeCloseTo(150, 5);
    expect(attachment.particle.radius).toBeCloseTo(20, 5);
    attachment.detach();
  });

  test("inside a frame scaled by half, has its Home and radius as the frame draws its layout box", () => {
    const { attachment } = attachStyled(style, { inHalfFrame: true });
    frames(1);
    expect(attachment.particle.x).toBeCloseTo(100, 5);
    expect(attachment.particle.y).toBeCloseTo(75, 5);
    expect(attachment.particle.radius).toBeCloseTo(10, 5);
    attachment.detach();
  });

  test("is drawn moving by as much as its particle", () => {
    const { a, attachment } = attachStyled(style, { gravity: 1000 });
    frames(600);
    // Resting on the floor at 300, 130 px below its Home.
    expect(attachment.particle.y).toBeCloseTo(280, 1);
    expect(translation(a)).toEqual({ x: 0, y: 130 });
    attachment.detach();
  });
});

test.each([
  ["no transform", "none"],
  ["an identity matrix", "matrix(1, 0, 0, 1, 0, 0)"],
  ["translateY(-80px)", "matrix(1, 0, 0, 1, 0, -80)"],
  ["scale(1.3)", "matrix(1.3, 0, 0, 1.3, 0, 0)"],
])(
  "an element of a fractional size has its exact radius with %s",
  (_, transform) => {
    browser.layout("#a", { x: 180, y: 140, width: 40.4, height: 20 });
    const { attachment } = attachTransformed(transform);
    frames(1);
    expect(attachment.particle.radius).toBeCloseTo(20.2, 5);
    attachment.detach();
  },
);

test("an element whose appear effect ends lies on the floor like one without", () => {
  // Two 60 × 60 elements in a row, one starting 80 px up, as Framer's
  // appear effect does, which ends while they fall.
  browser.layout("#a", { x: 60, y: 20, width: 60, height: 60 });
  browser.layout("#b", { x: 200, y: 20, width: 60, height: 60 });
  mount(
    <World data-world adopt gravity={{ x: 0, y: 1000 }} edges="bounce">
      <div id="a" style={{ transform: "matrix(1, 0, 0, 1, 0, -80)" }} />
      <div id="b" />
    </World>,
  );
  frames(30);
  element("#a").style.transform = "none";
  frames(600);

  // The floor is at 300: each centre rests 30 px above it, 220 px below
  // where layout put it.
  expect(translation(element("#b")).y).toBeCloseTo(220, 0);
  expect(translation(element("#a"))).toEqual(translation(element("#b")));
});

test("measured again after a layout change, an element's Home leaves out its transform", () => {
  const { a, attachment } = attachTransformed("matrix(1, 0, 0, 1, 0, -80)");
  frames(1);
  browser.resize("#a", { x: 180, y: 100, width: 40, height: 20 });
  frames(1);

  // Moved up with its layout, by 40 px, and not by the 80 of its transform.
  expect(attachment.particle.y).toBeCloseTo(110, 5);
  expect(translation(a)).toEqual({ x: 0, y: 0 });
  attachment.detach();
});

test("an element outside its World keeps its Home while its transform plays", () => {
  browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
  mount(
    <>
      <World data-world name="hero" />
      <Particle id="b" world="hero">
        b
      </Particle>
    </>,
  );
  frames(10);
  element("#b").style.transform = "matrix(1, 0, 0, 1, 50, 0)";
  frames(10);

  // Looked at on every frame, its Home has not moved, so neither has it.
  expect(translation(element("#b"))).toEqual({ x: 0, y: 0 });
});

test("in a scaled World, an element's Home still leaves out its transform", () => {
  browser.scalePage(2);
  const { attachment } = attachTransformed("matrix(1.3, 0, 0, 1.3, 20, 0)");
  frames(1);
  expect(attachment.particle.x).toBeCloseTo(200, 5);
  expect(attachment.particle.y).toBeCloseTo(150, 5);
  expect(attachment.particle.radius).toBeCloseTo(20, 5);
  attachment.detach();
});

describe.each(transforms)(
  "inside a frame scaled by half, an element measured with %s",
  (_, transform, origin) => {
    // Drawn by the frame centred at (100, 75), 20 × 10: radius 10.
    test("has its Home and radius as the frame draws its layout box", () => {
      const { attachment } = attachTransformed(transform, origin, {
        inHalfFrame: true,
      });
      frames(1);
      expect(attachment.particle.x).toBeCloseTo(100, 5);
      expect(attachment.particle.y).toBeCloseTo(75, 5);
      expect(attachment.particle.radius).toBeCloseTo(10, 5);
      attachment.detach();
    });
  },
);

test("an element outside its World, in a frame scaled by half, keeps its Home while its transform plays", () => {
  browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
  mount(<World data-world name="hero" />);
  const b = document.createElement("div");
  b.id = "b";
  halfFrame(document.body).append(b);
  let attachment: Attachment | undefined;
  act(() => {
    attachment = attachParticle(b, { world: "hero" });
  });
  frames(10);
  b.style.transform = "matrix(1, 0, 0, 1, 50, 0)";
  frames(10);

  // Looked at on every frame, its Home has not moved, so neither has it.
  expect(translation(b)).toEqual({ x: 0, y: 0 });
  attachment!.detach();
});

test("an Attractor pulls towards where its element is drawn, transform included", () => {
  // Laid out 100 px right of a particle, but drawn 100 px left of it.
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
  browser.layout("#target", { x: 295, y: 145, width: 10, height: 10 });
  mount(
    <World data-world>
      <Particle id="a">a</Particle>
    </World>,
  );
  const target = document.createElement("div");
  target.id = "target";
  target.style.transform = "matrix(1, 0, 0, 1, -200, 0)";
  element("[data-world]").append(target);
  const attractor = attachAttractor(target, { strength: 2000, reach: 200 });
  frames(10);

  expect(translation(element("#a")).x).toBeLessThan(-1);
  attractor.detach();
});

/**
 * Framer centres a layer sized to Fit and pinned to the centre with a
 * leading translate in its inline `transform`, which is layout and stays in.
 * `#a` is laid out 40 × 20, centred at (200, 150).
 */
const centrings: [string, { x: number; y: number }][] = [
  ["translateY(-50%)", { x: 200, y: 140 }],
  ["translateX(-50%)", { x: 180, y: 150 }],
  ["translate(-50%, -50%)", { x: 180, y: 140 }],
];

describe.each(centrings)("an element centred by %s", (centring, home) => {
  test("has its Home at the centre of where it is drawn", () => {
    const { attachment } = attachStyled({ transform: centring });
    frames(1);
    expect(attachment.particle.x).toBeCloseTo(home.x, 5);
    expect(attachment.particle.y).toBeCloseTo(home.y, 5);
    expect(attachment.particle.radius).toBeCloseTo(20, 5);
    attachment.detach();
  });
});

/**
 * A centring with more after it: an effect Framer writes into the same
 * `transform`, or the element's own `rotate` and `scale`. The rest is undone,
 * the centring stays.
 */
const centredWithMore: [
  string,
  Parameters<typeof attachStyled>[0],
  { x: number; y: number },
][] = [
  [
    "translateY(-50%) translateY(-80px)",
    { transform: "translateY(-50%) translateY(-80px)" },
    { x: 200, y: 140 },
  ],
  [
    "translateY(-50%) scale(1.3)",
    { transform: "translateY(-50%) scale(1.3)" },
    { x: 200, y: 140 },
  ],
  [
    "translate(-50%, -50%) translateX(20px) scale(1.3)",
    { transform: "translate(-50%, -50%) translateX(20px) scale(1.3)" },
    { x: 180, y: 140 },
  ],
  [
    "translateY(-50%) and scale: 0.5",
    { transform: "translateY(-50%)", scale: "0.5" },
    { x: 200, y: 140 },
  ],
  [
    "translateY(-50%) and scale: 2 about its top-left corner",
    { transform: "translateY(-50%)", scale: "2", transformOrigin: "0px 0px" },
    { x: 200, y: 140 },
  ],
  [
    "translate(-50%, -50%) and rotate: 30deg",
    { transform: "translate(-50%, -50%)", rotate: "30deg" },
    { x: 180, y: 140 },
  ],
];

describe.each(centredWithMore)(
  "an element centred, with %s",
  (_, style, home) => {
    test("keeps its centring in its Home, with the rest undone", () => {
      const { attachment } = attachStyled(style);
      frames(1);
      expect(attachment.particle.x).toBeCloseTo(home.x, 5);
      expect(attachment.particle.y).toBeCloseTo(home.y, 5);
      expect(attachment.particle.radius).toBeCloseTo(20, 5);
      attachment.detach();
    });
  },
);

test.each([
  ["a -50% translate that is not first", "scale(2) translateY(-50%)"],
  ["a -50% translate after another", "translateX(20px) translateY(-50%)"],
  ["a translate of another amount", "translateY(-10px)"],
  ["a -50% translate of one axis only", "translate(-50%)"],
])("an element with %s has it undone in full", (_, transform) => {
  const { attachment } = attachStyled({ transform });
  frames(1);
  expect(attachment.particle.x).toBeCloseTo(200, 5);
  expect(attachment.particle.y).toBeCloseTo(150, 5);
  expect(attachment.particle.radius).toBeCloseTo(20, 5);
  attachment.detach();
});

test("an element centred only by a stylesheet has it undone in full", () => {
  const sheet = document.createElement("style");
  sheet.textContent = "#a { transform: translateY(-50%); }";
  document.head.append(sheet);
  const { attachment } = attachStyled({});
  frames(1);
  expect(attachment.particle.y).toBeCloseTo(150, 5);
  attachment.detach();
  sheet.remove();
});

test("a centred element is drawn on its particle as it falls", () => {
  const { a, attachment } = attachStyled(
    { transform: "translateY(-50%)" },
    { gravity: 1000 },
  );
  frames(600);
  // Resting on the floor at 300, 140 px below its centred Home at 140.
  expect(attachment.particle.y).toBeCloseTo(280, 1);
  expect(translation(a)).toEqual({ x: 0, y: 140 });
  attachment.detach();
});

test("inside a frame scaled by half, a centred element has its Home where it is drawn", () => {
  // The frame draws its layout box centred at (100, 75), 20 × 10, and its
  // centring moves it up 10 of its own pixels: 5 of the World's.
  const { attachment } = attachStyled(
    { transform: "translateY(-50%) translateY(-80px)" },
    { inHalfFrame: true },
  );
  frames(1);
  expect(attachment.particle.x).toBeCloseTo(100, 5);
  expect(attachment.particle.y).toBeCloseTo(70, 5);
  expect(attachment.particle.radius).toBeCloseTo(10, 5);
  attachment.detach();
});

test("inside a frame scaled by half, a centred element is drawn on its particle as it falls", () => {
  const { a, attachment } = attachStyled(
    { transform: "translateY(-50%)" },
    { inHalfFrame: true, gravity: 1000 },
  );
  frames(600);
  // Resting on the floor at 300, 220 px below its Home at 70: 440 of its own.
  expect(attachment.particle.y).toBeCloseTo(290, 1);
  expect(translation(a)).toEqual({ x: 0, y: 440 });
  attachment.detach();
});
