// @vitest-environment jsdom
import {
  attachParticle,
  getWorld,
  Particle,
  World,
  type AttachOptions,
  type Attachment,
} from "decaf-physics/react";
import { act, useEffect, useRef } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  element,
  fakeBrowser,
  frames,
  mount,
  rerender,
  translation,
} from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
  browser.layout("[data-world]", { x: 0, y: 0, width: 400, height: 300 });
  browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
});

/** Any code that is not a Particle, attaching an element from its own effect. */
function Attached({ onAttach }: { onAttach: (a: Attachment) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const attachment = attachParticle(ref.current!, { mass: 2 });
    onAttach(attachment);
    return attachment.detach;
  }, [onAttach]);
  return <div id="a" ref={ref} />;
}

function mountWorld(onAttach: (a: Attachment) => void) {
  // The element attaches in its own effect, which runs before its World's.
  mount(
    <World data-world gravity={{ x: 0, y: 1000 }}>
      <section>
        <Attached onAttach={onAttach} />
      </section>
    </World>,
  );
}

test("an element attached before its World starts finds it through the DOM and moves", () => {
  mountWorld(() => {});
  for (let i = 0; i < 10; i++) browser.frame();
  expect(translation(document.querySelector("#a")).y).toBeGreaterThan(5);
});

test("detaching puts the element back in its layout position", () => {
  let attachment: Attachment | undefined;
  mountWorld((a) => (attachment = a));
  for (let i = 0; i < 10; i++) browser.frame();

  act(() => attachment!.detach());
  for (let i = 0; i < 10; i++) browser.frame();

  expect((document.querySelector("#a") as HTMLElement).style.translate).toBe(
    "",
  );
});

test("update changes the particle in place", () => {
  let attachment: Attachment | undefined;
  mountWorld((a) => (attachment = a));
  for (let i = 0; i < 10; i++) browser.frame();
  const fallen = translation(document.querySelector("#a")).y;

  const fixed: AttachOptions = { fixed: true };
  act(() => attachment!.update(fixed));
  for (let i = 0; i < 10; i++) browser.frame();

  // Held where it had got to, not returned to its Home.
  expect(translation(document.querySelector("#a")).y).toBeCloseTo(fallen, 0);
});

test("an element with an inline translate starts there, still, with its Home in layout", () => {
  mount(<World data-world drag={5} />);
  const a = document.createElement("div");
  a.id = "a";
  a.style.translate = "30px 40px";
  document.querySelector("[data-world]")!.append(a);

  let attachment: Attachment | undefined;
  act(() => {
    attachment = attachParticle(a, {});
  });
  for (let i = 0; i < 10; i++) browser.frame();
  // Still where it was: no jump, and no doubled offset.
  expect(translation(a)).toEqual({ x: 30, y: 40 });

  // A tether pulls it back to where layout put it, not to the offset.
  act(() => attachment!.update({ tether: 2 }));
  for (let i = 0; i < 300; i++) browser.frame();
  expect(translation(a).x).toBeCloseTo(0, 0);
  expect(translation(a).y).toBeCloseTo(0, 0);
  act(() => attachment!.detach());
});

test("a translate from a stylesheet stays part of Home", () => {
  mount(<World data-world drag={5} />);
  const style = document.createElement("style");
  style.textContent = "#a { translate: 30px 40px; }";
  document.head.append(style);
  const a = document.createElement("div");
  a.id = "a";
  document.querySelector("[data-world]")!.append(a);

  let attachment: Attachment | undefined;
  act(() => {
    attachment = attachParticle(a, { tether: 2 });
  });
  for (let i = 0; i < 300; i++) browser.frame();

  // Its Home is where it is drawn, stylesheet offset included: nothing moves.
  expect(translation(a)).toEqual({ x: 0, y: 0 });
  act(() => attachment!.detach());
  style.remove();
});

describe("outside its World", () => {
  test("a Particle joins a World by name", () => {
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    mount(
      <>
        <World data-world name="hero" gravity={{ x: 0, y: 1000 }} />
        <Particle id="b" world="hero">
          b
        </Particle>
      </>,
    );
    frames(10);

    expect(translation(element("#b")).y).toBeGreaterThan(5);
    expect(getWorld("hero")!.particles).toHaveLength(1);
  });

  test("a Particle joined by name moves to the World with its new name, arriving at its Home", () => {
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    browser.layout("[data-calm]", { x: 0, y: 0, width: 400, height: 300 });
    const scene = (world: string) => (
      <>
        <World data-world name="hero" gravity={{ x: 0, y: 1000 }} />
        <World data-calm name="calm" />
        <Particle id="b" world={world}>
          b
        </Particle>
      </>
    );
    mount(scene("hero"));
    frames(10);
    expect(translation(element("#b")).y).toBeGreaterThan(5);

    rerender(scene("calm"));
    frames(10);

    expect(getWorld("hero")!.particles).toHaveLength(0);
    expect(getWorld("calm")!.particles).toHaveLength(1);
    // Placed at its Home, with no speed carried over from the falling.
    expect(translation(element("#b"))).toEqual({ x: 0, y: 0 });
  });

  test("with two Worlds of one name, a Particle joined by it is in the first only, and moves to the second at its Home when the first goes", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    browser.layout("[data-second]", { x: 0, y: 0, width: 400, height: 300 });
    const scene = (both: boolean) => (
      <>
        {both && <World data-world name="hero" gravity={{ x: 0, y: 1000 }} />}
        <World data-second name="hero" gravity={{ x: 0, y: 1000 }} />
        <Particle id="b" world="hero">
          b
        </Particle>
      </>
    );
    mount(scene(true));
    const first = getWorld(element("[data-world]")!)!;
    const second = getWorld(element("[data-second]")!)!;
    frames(10);

    expect(first.particles).toHaveLength(1);
    expect(second.particles).toHaveLength(0);
    expect(getWorld("hero")).toBe(first);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(translation(element("#b")).y).toBeGreaterThan(5);

    rerender(scene(false));

    expect(second.particles).toHaveLength(1);
    expect(getWorld("hero")).toBe(second);
    expect(translation(element("#b"))).toEqual({ x: 0, y: 0 });
    warn.mockRestore();
  });

  test("a Particle joined by name is drawn where its particle is after the page moves its World without resizing anything", () => {
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    mount(
      <>
        <World data-world name="hero" />
        <Particle id="b" world="hero">
          b
        </Particle>
      </>,
    );
    frames(120);
    const world = getWorld("hero")!;
    expect(world.particles[0]!.y).toBeCloseTo(50, 5);

    // Something above the World grows, pushing it 100 px down the page; the
    // Particle, elsewhere on the page, stays put. Neither changes size.
    browser.layout("[data-world]", { x: 0, y: 100, width: 400, height: 300 });
    frames(2);

    // The particle stays where it was in the World, and is drawn there.
    expect(world.particles[0]!.y).toBeCloseTo(50, 5);
    expect(translation(element("#b"))).toEqual({ x: 0, y: 100 });
  });

  test("a Particle joined by name stays where it is in the World when its World resizes and moves at once", () => {
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    mount(
      <>
        <World data-world name="hero" />
        <Particle id="b" world="hero">
          b
        </Particle>
      </>,
    );
    frames(120);
    const world = getWorld("hero")!;

    // The World grows and is pushed 100 px down the page in one change.
    browser.resize("[data-world]", { x: 0, y: 100, width: 400, height: 400 });
    frames(2);

    expect(world.particles[0]!.y).toBeCloseTo(50, 5);
    expect(translation(element("#b"))).toEqual({ x: 0, y: 100 });
  });

  test("a Particle whose World name is cleared leaves its World, back in its layout position", () => {
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    const scene = (world?: string) => (
      <>
        <World data-world name="hero" gravity={{ x: 0, y: 1000 }} />
        <Particle id="b" world={world}>
          b
        </Particle>
      </>
    );
    mount(scene("hero"));
    frames(10);
    expect(translation(element("#b")).y).toBeGreaterThan(5);

    // As Framer sends a World control left empty.
    rerender(scene(undefined));
    frames(10);

    expect(getWorld("hero")!.particles).toHaveLength(0);
    expect(element("#b").style.translate).toBe("");
  });

  test("an ancestor World element still wins once the name changes", () => {
    const scene = (world: string) => (
      <>
        <World name="elsewhere" />
        <World name="other" />
        <World data-world>
          <Particle id="a" world={world}>
            a
          </Particle>
        </World>
      </>
    );
    mount(scene("elsewhere"));

    rerender(scene("other"));

    expect(getWorld(element("#a")!)!.particles).toHaveLength(1);
    expect(getWorld("elsewhere")!.particles).toHaveLength(0);
    expect(getWorld("other")!.particles).toHaveLength(0);
  });

  test("an ancestor World element wins over a name", () => {
    mount(
      <>
        <World name="elsewhere" />
        <World data-world>
          <Particle id="a" world="elsewhere">
            a
          </Particle>
        </World>
      </>,
    );

    expect(getWorld(element("#a")!)!.particles).toHaveLength(1);
    expect(getWorld("elsewhere")!.particles).toHaveLength(0);
  });
  test("a Particle joined by name keeps its place in the World when its own element resizes, taking its new radius", () => {
    browser.layout("#b", { x: 190, y: 40, width: 20, height: 20 });
    mount(
      <>
        <World data-world name="hero" />
        <Particle id="b" world="hero">
          b
        </Particle>
      </>,
    );
    frames(120);
    const particle = getWorld("hero")!.particles[0]!;
    expect(particle.radius).toBe(10);

    // It grows to 40 × 40 from its top-left corner, so its centre, and with
    // it its Home, moves 10 px right and 10 px down.
    browser.resize("#b", { x: 190, y: 40, width: 40, height: 40 });
    frames(2);

    // The particle stays where it was in the World, now 20 px across.
    expect(particle.x).toBeCloseTo(200, 5);
    expect(particle.y).toBeCloseTo(50, 5);
    expect(particle.radius).toBe(20);
    expect(translation(element("#b"))).toEqual({ x: -10, y: -10 });
  });
});
