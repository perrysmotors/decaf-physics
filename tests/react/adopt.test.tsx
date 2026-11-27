// @vitest-environment jsdom
import {
  adoptChildren,
  attachAttractor,
  attachParticle,
  Attractor,
  getWorld,
  Particle,
  World,
  type Attachment,
} from "decaf-physics/react";
import { act, StrictMode, type ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import {
  element,
  fakeBrowser,
  mount,
  rerenderAndObserve,
  translation,
  unmount,
} from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  // A 400 × 300 World with two 20 × 20 children side by side, well apart.
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 100, y: 140, width: 20, height: 20 });
  browser.layout("#b", { x: 200, y: 140, width: 20, height: 20 });
});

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
  await rerenderAndObserve(scene(["a", "b"]));
  for (let i = 0; i < 10; i++) browser.frame();
  expect(translation(element("#b")).y).toBeGreaterThan(5);

  const b = element("#b") as HTMLElement;
  await rerenderAndObserve(scene(["a"]));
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

test("a Particle attached on an adopted child itself is let go within the attach call", () => {
  mount(<World data-world />);
  const world = element("[data-world]") as HTMLElement;
  const a = document.createElement("div");
  world.append(a);
  const adoption = adoptChildren(world, {});
  expect(adoption.particles).toHaveLength(1);

  const own = attachParticle(a, { fixed: true });

  expect(adoption.particles).toEqual([]);
  expect(a.hasAttribute("data-decaf-particle")).toBe(true);
  adoption();
  own.detach();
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
  // so each is one particle and moves as one. Adoption watches its
  // children; Claims watches inside each of them.
  expect(browser.mutationObservers()).toBe(2);
  expect(translation(element("#a")).y).toBeCloseTo(
    translation(element("#b")).y,
    5,
  );
  const a = element("#a") as HTMLElement;

  unmount();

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

  await rerenderAndObserve(scene(2));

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
  await rerenderAndObserve(scene(second));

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

test("an adoption lists the particles of the children it has adopted, as they come and go", async () => {
  mount(<World data-world />);
  const world = element("[data-world]") as HTMLElement;
  const a = document.createElement("div");
  const held = document.createElement("div");
  world.append(a, held);
  const own = attachParticle(held);

  const adoption = adoptChildren(world, {});
  const [ofA] = adoption.particles;
  expect(adoption.particles).toHaveLength(1);
  expect(ofA).not.toBe(own.particle);
  expect(getWorld(world)!.particles).toContain(ofA);

  const b = document.createElement("div");
  await act(async () => world.append(b));
  const [, ofB] = adoption.particles;
  expect(adoption.particles).toHaveLength(2);
  expect(adoption.particles[0]).toBe(ofA);

  await act(async () => a.remove());
  expect(adoption.particles).toEqual([ofB]);

  adoption();
  expect(adoption.particles).toEqual([]);
  own.detach();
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

test("a child with an Attractor attached inside it is let go where it is", async () => {
  browser.layout("#inner", { x: 100, y: 140, width: 10, height: 10 });
  mount(
    <World data-world adopt gravity={{ x: 0, y: 1000 }}>
      <div id="a">
        <span id="inner">a</span>
      </div>
    </World>,
  );
  for (let i = 0; i < 10; i++) browser.frame();
  const a = element("#a") as HTMLElement;
  const fallen = a.style.translate;
  expect(translation(a).y).toBeGreaterThan(5);

  const attractor = attachAttractor(element("#inner") as HTMLElement, {
    strength: 2000,
    radius: 200,
  });
  await act(async () => {});
  for (let i = 0; i < 10; i++) browser.frame();

  expect(a.style.translate).toBe(fallen);
  expect(a.hasAttribute("data-decaf-particle")).toBe(false);
  attractor.detach();
});

test("a child with a Particle attached inside it is let go where it is, the Particle drawn where it is", async () => {
  browser.layout("#inner", { x: 100, y: 140, width: 10, height: 10 });
  mount(
    <World data-world adopt gravity={{ x: 0, y: 1000 }}>
      <div id="a">
        <span id="inner">a</span>
      </div>
    </World>,
  );
  for (let i = 0; i < 10; i++) browser.frame();
  const a = element("#a") as HTMLElement;
  const fallen = a.style.translate;

  const inner = element("#inner") as HTMLElement;
  const own = attachParticle(inner, { fixed: true });
  await act(async () => {});
  for (let i = 0; i < 10; i++) browser.frame();

  expect(a.style.translate).toBe(fallen);
  // Its box on screen is centred on its particle.
  const box = inner.getBoundingClientRect();
  expect(box.x + box.width / 2).toBeCloseTo(own.particle.x, 2);
  expect(box.y + box.height / 2).toBeCloseTo(own.particle.y, 2);
  own.detach();
});

test("a child attached on its own after falling carries on from where it was", async () => {
  mount(
    <World data-world adopt gravity={{ x: 0, y: 1000 }}>
      <div id="a">a</div>
    </World>,
  );
  for (let i = 0; i < 10; i++) browser.frame();
  const a = element("#a") as HTMLElement;
  const fallen = translation(a);

  const own = attachParticle(a, { fixed: true });
  await act(async () => {});
  for (let i = 0; i < 10; i++) browser.frame();
  // Held by its own fixed particle where it was: no jump, no doubled offset.
  expect(translation(a)).toEqual(fallen);
  expect(a.hasAttribute("data-decaf-particle")).toBe(true);

  // Then it moves on from there under its own settings.
  act(() => own.update({}));
  for (let i = 0; i < 10; i++) browser.frame();
  expect(translation(a).y).toBeGreaterThan(fallen.y);
  own.detach();
});

test("stopping adoption puts back the children it let go, except one attached itself", async () => {
  browser.layout("#inner", { x: 100, y: 140, width: 10, height: 10 });
  const scene = (adopt: boolean) => (
    <World data-world adopt={adopt} gravity={{ x: 0, y: 1000 }}>
      <div id="a">
        <span id="inner">a</span>
      </div>
      <div id="b">b</div>
    </World>
  );
  mount(scene(true));
  for (let i = 0; i < 10; i++) browser.frame();
  const a = element("#a") as HTMLElement;
  const b = element("#b") as HTMLElement;
  const attractor = attachAttractor(element("#inner") as HTMLElement, {
    strength: 0,
  });
  const own = attachParticle(b, { fixed: true });
  await act(async () => {});
  const held = b.style.translate;
  expect(a.style.translate).not.toBe("");
  expect(held).not.toBe("");

  await rerenderAndObserve(scene(false));

  expect(a.style.translate).toBe("");
  expect(b.style.translate).toBe(held);
  attractor.detach();
  own.detach();
});

test("stopping adoption leaves a let-go child where it is while a Particle inside it stays", async () => {
  browser.layout("#inner", { x: 100, y: 140, width: 10, height: 10 });
  const scene = (adopt: boolean) => (
    <World data-world adopt={adopt} gravity={{ x: 0, y: 1000 }}>
      <div id="a">
        <span id="inner">a</span>
      </div>
    </World>
  );
  mount(scene(true));
  for (let i = 0; i < 10; i++) browser.frame();
  const a = element("#a") as HTMLElement;
  const fallen = a.style.translate;
  const inner = element("#inner") as HTMLElement;
  const own = attachParticle(inner, { fixed: true });
  await act(async () => {});

  await rerenderAndObserve(scene(false));
  for (let i = 0; i < 10; i++) browser.frame();

  // The inner Particle's Home was measured with the child's offset on.
  expect(a.style.translate).toBe(fallen);
  const box = inner.getBoundingClientRect();
  expect(box.y + box.height / 2).toBeCloseTo(own.particle.y, 2);
  own.detach();
});

// Adopts a child `#a` holding `#inner`, through `adoptChildren` itself.
function adoptOne() {
  browser.layout("#inner", { x: 100, y: 140, width: 10, height: 10 });
  mount(<World data-world gravity={{ x: 0, y: 1000 }} />);
  const world = element("[data-world]") as HTMLElement;
  const a = document.createElement("div");
  a.id = "a";
  const inner = document.createElement("span");
  inner.id = "inner";
  a.append(inner);
  world.append(a);
  const adoption = adoptChildren(world, {});
  return { world, a, inner, adoption };
}

// Runs ten frames under gravity and says whether `child` moved down.
function falls(child: Element) {
  const before = translation(child).y;
  for (let i = 0; i < 10; i++) browser.frame();
  return translation(child).y > before + 1;
}

test("a let-go child is adopted again when the Attractor inside it is detached", async () => {
  const { a, inner, adoption } = adoptOne();
  const attractor = attachAttractor(inner, { strength: 0 });
  await act(async () => {});
  expect(adoption.particles).toHaveLength(0);

  await act(async () => attractor.detach());

  expect(adoption.particles).toHaveLength(1);
  expect(falls(a)).toBe(true);
  adoption();
});

test("a let-go child is adopted again when the Attractor inside it is detached and removed", async () => {
  const { a, inner, adoption } = adoptOne();
  const attractor = attachAttractor(inner, { strength: 0 });
  await act(async () => {});

  await act(async () => {
    attractor.detach();
    inner.remove();
  });

  expect(adoption.particles).toHaveLength(1);
  expect(falls(a)).toBe(true);
  adoption();
});

test("a let-go child is adopted again when the Particle inside it is detached", async () => {
  const { a, inner, adoption } = adoptOne();
  const own = attachParticle(inner, { fixed: true });
  await act(async () => {});
  expect(adoption.particles).toHaveLength(0);

  await act(async () => own.detach());

  expect(adoption.particles).toHaveLength(1);
  expect(falls(a)).toBe(true);
  adoption();
});

test("a child holding two Attractors stays let go until both are detached", async () => {
  const { a, inner, adoption } = adoptOne();
  const other = document.createElement("span");
  a.append(other);
  const first = attachAttractor(inner, { strength: 0 });
  const second = attachAttractor(other, { strength: 0 });
  await act(async () => {});

  await act(async () => first.detach());
  expect(adoption.particles).toHaveLength(0);
  expect(falls(a)).toBe(false);

  await act(async () => second.detach());
  expect(adoption.particles).toHaveLength(1);
  expect(falls(a)).toBe(true);
  adoption();
});

test("a child holding two Attractors on one element stays let go until both are detached", async () => {
  const { a, inner, adoption } = adoptOne();
  const first = attachAttractor(inner, { strength: 0 });
  const second = attachAttractor(inner, { strength: 0 });
  await act(async () => {});

  await act(async () => first.detach());
  expect(adoption.particles).toHaveLength(0);
  expect(falls(a)).toBe(false);

  await act(async () => second.detach());
  expect(adoption.particles).toHaveLength(1);
  expect(falls(a)).toBe(true);
  adoption();
});

test("a child that held a Particle when adoption started is adopted once it is detached", async () => {
  browser.layout("#inner", { x: 100, y: 140, width: 10, height: 10 });
  mount(<World data-world gravity={{ x: 0, y: 1000 }} />);
  const world = element("[data-world]") as HTMLElement;
  const a = document.createElement("div");
  a.id = "a";
  const inner = document.createElement("span");
  inner.id = "inner";
  a.append(inner);
  world.append(a);
  const own = attachParticle(inner, { fixed: true });
  const adoption = adoptChildren(world, {});
  expect(adoption.particles).toHaveLength(0);

  await act(async () => own.detach());

  expect(adoption.particles).toHaveLength(1);
  expect(falls(a)).toBe(true);
  adoption();
});

test("a direct child that was a Particle itself is adopted once it is detached", async () => {
  mount(<World data-world gravity={{ x: 0, y: 1000 }} />);
  const world = element("[data-world]") as HTMLElement;
  const a = document.createElement("div");
  a.id = "a";
  world.append(a);
  const own = attachParticle(a, { fixed: true });
  const adoption = adoptChildren(world, {});
  expect(adoption.particles).toHaveLength(0);

  await act(async () => own.detach());

  expect(adoption.particles).toHaveLength(1);
  expect(falls(a)).toBe(true);
  adoption();
});

test("options given while a child was let go apply when it is adopted again", async () => {
  const { a, inner, adoption } = adoptOne();
  const attractor = attachAttractor(inner, { strength: 0 });
  await act(async () => {});

  act(() => adoption.update({ fixed: true }));
  await act(async () => attractor.detach());

  expect(adoption.particles).toHaveLength(1);
  expect(adoption.particles[0]!.fixed).toBe(true);
  expect(falls(a)).toBe(false);
  adoption();
});

test("toggling an Attractor inside a child lets it go and takes it back each time", async () => {
  const { a, inner, adoption } = adoptOne();
  for (let round = 0; round < 3; round++) {
    const attractor = attachAttractor(inner, { strength: 0 });
    await act(async () => {});
    expect(adoption.particles).toHaveLength(0);
    await act(async () => attractor.detach());
    expect(adoption.particles).toHaveLength(1);
  }
  expect(falls(a)).toBe(true);
  adoption();
});

test("an Attractor detached and another attached in the same change leaves the child let go", async () => {
  const { a, inner, adoption } = adoptOne();
  const attractor = attachAttractor(inner, { strength: 0 });
  await act(async () => {});

  let replacement: ReturnType<typeof attachAttractor> | undefined;
  await act(async () => {
    attractor.detach();
    replacement = attachAttractor(inner, { strength: 0 });
  });

  expect(adoption.particles).toHaveLength(0);
  expect(falls(a)).toBe(false);
  adoption();
  replacement!.detach();
});

test("a stopped adoption adopts nothing when an Attractor inside a child is detached", async () => {
  const { a, inner, adoption } = adoptOne();
  const attractor = attachAttractor(inner, { strength: 0 });
  await act(async () => {});
  adoption();

  await act(async () => attractor.detach());

  expect(adoption.particles).toHaveLength(0);
  expect(a.hasAttribute("data-decaf-particle")).toBe(false);
  expect(falls(a)).toBe(false);
});

test("under StrictMode, a child holding an Attractor is never a particle", async () => {
  browser.layout("#inner", { x: 100, y: 140, width: 10, height: 10 });
  mount(
    <StrictMode>
      <World data-world adopt gravity={{ x: 0, y: 1000 }}>
        <div id="a">
          <Attractor id="inner" strength={0} />
        </div>
      </World>
    </StrictMode>,
  );
  await act(async () => {});

  for (let i = 0; i < 10; i++) browser.frame();

  expect(element("#a")!.hasAttribute("data-decaf-particle")).toBe(false);
  expect(translation(element("#a"))).toEqual({ x: 0, y: 0 });
});

test("a child removed from the Stage as the Attractor inside it is detached is not adopted", async () => {
  const { world, a, inner, adoption } = adoptOne();
  const attractor = attachAttractor(inner, { strength: 0 });
  await act(async () => {});

  await act(async () => {
    attractor.detach();
    a.remove();
  });

  expect(adoption.particles).toHaveLength(0);
  expect(getWorld(world)!.particles).toHaveLength(0);
  expect(a.hasAttribute("data-decaf-particle")).toBe(false);
  adoption();
});

test.each([
  ["an Attractor", (el: HTMLElement) => attachAttractor(el, { strength: 0 })],
  ["a Particle", (el: HTMLElement) => attachParticle(el, { fixed: true })],
])(
  "an element holding %s moved into an adopted child lets the child go",
  async (_, attachTo) => {
    const { world, a, adoption } = adoptOne();
    const moved = document.createElement("span");
    world.append(moved);
    const own = attachTo(moved);
    await act(async () => {});
    expect(adoption.particles).toHaveLength(1);

    await act(async () => a.append(moved));

    expect(adoption.particles).toHaveLength(0);
    expect(falls(a)).toBe(false);
    adoption();
    own.detach();
  },
);
