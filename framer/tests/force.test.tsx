// @vitest-environment jsdom
// A Force's connected layer. jsdom does no layout, so where the layer is
// drawn is read from the styles that place it: centred on the Force's box,
// at its own size, and never clipped.
import { beforeEach, expect, test } from "vitest";
import Force from "../src/Force.js";
import { setStatic } from "./framer.js";
import { fakePage, mount } from "./page.js";

beforeEach(() => {
  setStatic(false);
  fakePage();
});

/** The Force's own element: the one the pull is measured from. */
function force() {
  return document.body.firstElementChild!.firstElementChild as HTMLElement;
}

/** Each element from `#a` up to, but not including, the Force's element. */
function holders() {
  const found: HTMLElement[] = [];
  let at = document.querySelector<HTMLElement>("#a");
  while (at && at !== force()) {
    found.push(at);
    at = at.parentElement;
  }
  return found;
}

test("a Force with no layer renders an empty box, as before", () => {
  mount(<Force />);

  expect(force().childElementCount).toBe(0);
  expect(force().style.position).toBe("relative");
});

test("a Force draws its layer centred on its box, overflowing evenly on every side", () => {
  mount(<Force layer={<div id="a" />} />);

  const [, wrapper] = holders();
  expect(wrapper).toBeDefined();
  expect(wrapper!.parentElement).toBe(force());
  expect(wrapper!.style).toMatchObject({
    position: "absolute",
    left: "50%",
    top: "50%",
    translate: "-50% -50%",
  });
});

test("a Force's layer is drawn at its own size, not stretched to the box", () => {
  mount(<Force layer={<div id="a" />} />);

  const [, wrapper] = holders();
  expect(wrapper!.style.width).toBe("max-content");
  expect(wrapper!.style.height).toBe("max-content");
});

test("nothing round a Force's layer clips it", () => {
  mount(<Force layer={<div id="a" />} />);

  for (const element of [...holders().slice(1), force()]) {
    expect(element.style.overflow).toBe("visible");
  }
});

test("on the canvas, a Force with a layer still draws both guides, the box's above the layer", () => {
  setStatic(true);
  mount(<Force reach="limited" distance={150} layer={<div id="a" />} />);

  const guides = [...force().querySelectorAll("[data-decaf-guide]")];
  expect(guides).toHaveLength(2);
  const box = guides.find((guide) => (guide as HTMLElement).style.inset)!;
  const [, wrapper] = holders();
  // Later in the box, so drawn above the layer.
  expect(
    wrapper!.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
