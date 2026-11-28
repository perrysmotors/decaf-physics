// @vitest-environment jsdom
// A Force's connected layer. jsdom does no layout, so where the layer is
// drawn is read from the styles that place it: centred on the Force's box,
// at its own size, and never clipped; and in the box's layout, so a Force
// set to Fit takes the layer's size.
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

/**
 * The elements between the layer `#a` and the Force's element, innermost
 * first: whatever holds the layer in place.
 */
function holders() {
  const found: HTMLElement[] = [];
  let at = document.querySelector<HTMLElement>("#a")?.parentElement;
  while (at && at !== force()) {
    found.push(at);
    at = at.parentElement;
  }
  return found;
}

/** The one element holding the layer, directly inside the Force's element. */
function holder() {
  const found = holders();
  expect(found).toHaveLength(1);
  return found[0]!;
}

test("a Force with no layer renders an empty box, as before", () => {
  mount(<Force />);

  expect(force().childElementCount).toBe(0);
  expect(force().style.position).toBe("relative");
});

test.each([
  ["an empty Layer", []],
  ["no Layer", undefined],
])("with %s, a Force renders as before, guides and all", (_, layer) => {
  setStatic(true);
  mount(<Force reach="limited" distance={150} layer={layer} />);

  expect(force().children).toHaveLength(2);
  expect(
    [...force().children].every((child) => child.matches("[data-decaf-guide]")),
  ).toBe(true);
  expect(force().style.position).toBe("relative");
  expect(force().style.overflow).toBe("");
  expect(force().style.display).toBe("");
});

test("a Force lays its layer out in its own box, centred, overflowing evenly on every side", () => {
  // In its box's layout, so a Force set to Fit takes the layer's size; and
  // flex centring overflows evenly when the box is fixed and smaller.
  mount(<Force layer={<div id="a" />} />);

  expect(force().style).toMatchObject({
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
  });
  expect(holder().style.position).toBe("");
});

test("a Force's layer is drawn at its own size, not squeezed or stretched to the box", () => {
  mount(<Force layer={<div id="a" />} />);

  expect(holder().style.flex).toBe("0 0 auto");
});

test("nothing round a Force's layer clips it", () => {
  mount(<Force layer={<div id="a" />} />);

  for (const element of [...holders(), force()]) {
    expect(element.style.overflow).toBe("visible");
  }
});

test("on the canvas, a Force with a layer still draws both guides, the box's above the layer", () => {
  setStatic(true);
  mount(<Force reach="limited" distance={150} layer={<div id="a" />} />);

  const guides = [...force().querySelectorAll("[data-decaf-guide]")];
  expect(guides).toHaveLength(2);
  const box = guides.find((guide) => (guide as HTMLElement).style.inset)!;
  // Later in the box, so drawn above the layer.
  expect(
    holder().compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
