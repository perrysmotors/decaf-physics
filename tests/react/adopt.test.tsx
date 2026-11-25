// @vitest-environment jsdom
import {
  adoptChildren,
  attachParticle,
  getWorld,
  Particle,
  World,
  type Attachment,
} from "decaf-physics/react";
import { act, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, expect, test, vi } from "vitest";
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

// Children added or removed are noticed by a mutation observer, whose
// callback runs as a microtask, so these renders wait for it.
async function rerender(ui: ReactNode) {
  await act(async () => root!.render(ui));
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

test("children added later are adopted, and children removed are let go", async () => {
  const scene = (ids: string[]) => (
    <World data-world adopt gravity={{ x: 0, y: 1000 }}>
      {ids.map((id) => (
        <div key={id} id={id}>
          {id}
        </div>
      ))}
    </World>
  );
  mount(scene(["a"]));
  await rerender(scene(["a", "b"]));
  for (let i = 0; i < 10; i++) browser.frame();
  expect(translation(element("#b")).y).toBeGreaterThan(5);

  const b = element("#b") as HTMLElement;
  await rerender(scene(["a"]));
  expect(b.style.translate).toBe("");
  expect(b.hasAttribute("data-decaf-particle")).toBe(false);
  // Still falling: a is untouched.
  const before = translation(element("#a")).y;
  browser.frame();
  expect(translation(element("#a")).y).toBeGreaterThan(before);
});

test("an element attached on its own just after it was added is let go by adoption", async () => {
  mount(<World data-world gravity={{ x: 0, y: 1000 }} />);
  const world = element("[data-world]") as HTMLElement;
  const stop = adoptChildren(world, {});

  // The observer adopts the new child first, then its own code attaches it,
  // as a Particle's effect can run after the observer has seen it added.
  const a = document.createElement("div");
  a.id = "a";
  await act(async () => world.append(a));
  let own: Attachment | undefined;
  await act(async () => {
    own = attachParticle(a, { fixed: true });
  });
  for (let i = 0; i < 10; i++) browser.frame();

  // Only its own fixed particle remains: it stays put.
  expect(translation(a)).toEqual({ x: 0, y: 0 });
  expect(a.hasAttribute("data-decaf-particle")).toBe(true);
  stop();
  own!.detach();
});

test.each([
  ["", (ui: ReactNode) => ui],
  [" under StrictMode", (ui: ReactNode) => <StrictMode>{ui}</StrictMode>],
])("unmounting leaves no observers%s", (_, wrap) => {
  mount(
    wrap(
      <World data-world adopt gravity={{ x: 0, y: 1000 }}>
        <div id="a">a</div>
        <div id="b">b</div>
      </World>,
    ),
  );
  for (let i = 0; i < 10; i++) browser.frame();
  // Under StrictMode the children were adopted, let go and adopted again,
  // so each is one particle and moves as one.
  expect(browser.mutationObservers()).toBe(1);
  expect(translation(element("#a")).y).toBeCloseTo(
    translation(element("#b")).y,
    5,
  );
  const a = element("#a") as HTMLElement;

  act(() => root!.unmount());

  expect(browser.mutationObservers()).toBe(0);
  expect(browser.leftRunning()).toEqual({
    frames: 0,
    resizeObservers: 0,
    intersectionObservers: 0,
    listeners: 0,
  });
  expect(a.style.translate).toBe("");
});

test("an adopted element is moved itself by translate, keeping its own transform", () => {
  mount(
    <World data-world adopt gravity={{ x: 0, y: 1000 }}>
      <a id="a" href="#" style={{ transform: "rotate(10deg)" }}>
        a link
      </a>
    </World>,
  );

  for (let i = 0; i < 10; i++) browser.frame();

  const a = element("#a") as HTMLElement;
  expect(translation(a).y).toBeGreaterThan(5);
  expect(a.style.transform).toBe("rotate(10deg)");
});

test("each adopted particle's radius comes from its own size", () => {
  // Centres 25 px apart. a is 40 wide, so its radius of 20 reaches b; c and
  // d, both 20 × 20 with radius 10, sit the same distance apart and do not
  // touch.
  browser.layout("#a", { x: 80, y: 40, width: 40, height: 20 });
  browser.layout("#b", { x: 115, y: 40, width: 20, height: 20 });
  browser.layout("#c", { x: 100, y: 200, width: 20, height: 20 });
  browser.layout("#d", { x: 125, y: 200, width: 20, height: 20 });
  mount(
    <World data-world adopt>
      <div id="a" />
      <div id="b" />
      <div id="c" />
      <div id="d" />
    </World>,
  );

  for (let i = 0; i < 10; i++) browser.frame();

  expect(translation(element("#a")).x).toBeLessThan(0);
  expect(translation(element("#b")).x).toBeGreaterThan(0);
  expect(translation(element("#c"))).toEqual({ x: 0, y: 0 });
  expect(translation(element("#d"))).toEqual({ x: 0, y: 0 });
});

test("changing adopt's options updates each adopted particle in place, where it is", async () => {
  const scene = (mass: number) => (
    <World data-world adopt={{ mass }} gravity={{ x: 0, y: 1000 }}>
      <div id="a">a</div>
    </World>
  );
  mount(scene(1));
  for (let i = 0; i < 10; i++) browser.frame();
  const [particle] = getWorld(element("[data-world]")!)!.particles;
  const fallen = translation(element("#a"));
  expect(fallen.y).toBeGreaterThan(5);

  await rerender(scene(2));

  expect(getWorld(element("[data-world]")!)!.particles[0]).toBe(particle);
  expect(particle!.mass).toBe(2);
  expect(translation(element("#a"))).toEqual(fallen);
});

test("a changed onCollide in adopt's options is the one called", async () => {
  const first = vi.fn();
  const second = vi.fn();
  const scene = (onCollide: () => void) => (
    <World data-world adopt={{ onCollide }}>
      <div id="a">a</div>
      <div id="b">b</div>
    </World>
  );
  mount(scene(first));
  await rerender(scene(second));

  // a's text reflows wide enough to reach b.
  browser.resize("#a", { x: 10, y: 140, width: 200, height: 20 });
  for (let i = 0; i < 10; i++) browser.frame();

  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalled();
});

test("adoptChildren's cleanup also carries an update", () => {
  mount(<World data-world gravity={{ x: 0, y: 1000 }} />);
  const world = element("[data-world]") as HTMLElement;
  const child = document.createElement("div");
  child.id = "a";
  world.append(child);

  const adoption = adoptChildren(world, { fixed: true });
  for (let i = 0; i < 10; i++) browser.frame();
  expect(translation(child)).toEqual({ x: 0, y: 0 });

  adoption.update({});
  for (let i = 0; i < 10; i++) browser.frame();
  expect(translation(child).y).toBeGreaterThan(5);

  adoption();
  expect(child.hasAttribute("data-decaf-particle")).toBe(false);
  expect(translation(child)).toEqual({ x: 0, y: 0 });
});

test("adopted children use the World's default particle options", () => {
  mount(
    <World data-world adopt={{ fixed: true }} gravity={{ x: 0, y: 1000 }}>
      <div id="a">a</div>
    </World>,
  );

  for (let i = 0; i < 10; i++) browser.frame();

  expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });
  expect(element("#a")!.hasAttribute("data-decaf-particle")).toBe(true);
});
