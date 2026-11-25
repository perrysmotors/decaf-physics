// @vitest-environment jsdom
import { Particle, World } from "decaf-physics/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, expect, test } from "vitest";
import { fakeBrowser, translation } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;
let root: Root | undefined;

beforeEach(() => {
  browser = fakeBrowser();
  root = undefined;
  // A 400 × 300 World with two 20 × 20 children side by side, well apart.
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 100, y: 140, width: 20, height: 20 });
  browser.layout("#b", { x: 200, y: 140, width: 20, height: 20 });
});

function mount(ui: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  act(() => {
    root = createRoot(container);
    root.render(ui);
  });
}

const element = (selector: string) => document.querySelector(selector);

test("a World with adopt on moves its direct children as particles", () => {
  mount(
    <World data-world adopt gravity={{ x: 0, y: 1000 }}>
      <div id="a">a</div>
      <div id="b">b</div>
    </World>,
  );

  for (let i = 0; i < 10; i++) browser.frame();

  expect(translation(element("#a")).y).toBeGreaterThan(5);
  expect(translation(element("#b")).y).toBeGreaterThan(5);
});

test("adoption is one level deep: a child's own contents move with it", () => {
  browser.layout("#inner", { x: 100, y: 140, width: 10, height: 10 });
  mount(
    <World data-world adopt gravity={{ x: 0, y: 1000 }}>
      <div id="a">
        <span id="inner">a</span>
      </div>
    </World>,
  );

  for (let i = 0; i < 10; i++) browser.frame();

  expect(translation(element("#a")).y).toBeGreaterThan(5);
  expect((element("#inner") as HTMLElement).style.translate).toBe("");
  expect(element("#inner")!.hasAttribute("data-decaf-particle")).toBe(false);
});

test("a child that is or contains a Particle is skipped and keeps its own settings", () => {
  browser.layout("#held", { x: 300, y: 140, width: 20, height: 20 });
  mount(
    <World data-world adopt gravity={{ x: 0, y: 1000 }}>
      <Particle id="a" fixed>
        a
      </Particle>
      {/* As in Framer, where a component instance sits in a container. */}
      <div id="b">
        <Particle id="held" fixed>
          held
        </Particle>
      </div>
    </World>,
  );

  for (let i = 0; i < 10; i++) browser.frame();

  expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });
  expect(translation(element("#b"))).toEqual({ x: 0, y: 0 });
  expect(translation(element("#held"))).toEqual({ x: 0, y: 0 });
});
