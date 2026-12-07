// @vitest-environment jsdom
// A World's Label: with text, screen readers read the World as one image
// with that name; left empty, the World is as it always was.
import { beforeEach, expect, test } from "vitest";
import World from "../src/World.js";
import { controlsOf, setStatic } from "./framer.js";
import { fakePage, mount } from "./page.js";

beforeEach(() => {
  setStatic(false);
  fakePage();
});

const world = () => document.querySelector("[data-decaf-world]")!;

test("a Label makes the World one image with that name", () => {
  mount(<World label="Twelve discs" stage={<div id="stage" />} />);
  expect(world().getAttribute("role")).toBe("img");
  expect(world().getAttribute("aria-label")).toBe("Twelve discs");
});

test("the Label's surrounding spaces are not read out", () => {
  mount(<World label="  Twelve discs  " stage={<div id="stage" />} />);
  expect(world().getAttribute("aria-label")).toBe("Twelve discs");
});

test.each([
  ["no Label", undefined],
  ["an empty Label", ""],
  ["a Label of only spaces", "   "],
])("with %s, the World has no role or name", (_, label) => {
  mount(<World label={label} stage={<div id="stage" />} />);
  expect(world().hasAttribute("role")).toBe(false);
  expect(world().hasAttribute("aria-label")).toBe(false);
});

test("the property panel shows Label, empty, warning about links and buttons", () => {
  const { label } = controlsOf(World);
  expect(label?.title).toBe("Label");
  expect(label?.type).toBe("String");
  expect(label?.defaultValue).toBe("");
  expect(label?.description).toMatch(/links or buttons/);
});
