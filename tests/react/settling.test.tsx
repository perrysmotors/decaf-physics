// @vitest-environment jsdom
import {
  addForce,
  adoptChildren,
  Attractor,
  getWorld,
  Particle,
  World,
  type ParticleProps,
  type WorldProps,
  type Bounce,
  type Collision,
} from "decaf-physics/react";
import { act, useEffect, useRef, type ReactNode } from "react";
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
  browser.layout("#b", { x: 100, y: 140, width: 20, height: 20 });
});

// One second of frames is plenty for a World with nothing moving to settle.
const SETTLE = 60;

test("a World with nothing moving settles after about half a second and asks for no more frames", () => {
  const onSettle = vi.fn();
  mount(
    <World data-world onSettle={onSettle}>
      <Particle id="a">a</Particle>
    </World>,
  );

  frames(20);
  expect(browser.frameQueued()).toBe(true);
  expect(onSettle).not.toHaveBeenCalled();

  frames(20);
  expect(browser.frameQueued()).toBe(false);
  expect(onSettle).toHaveBeenCalledTimes(1);

  frames(SETTLE);
  expect(onSettle).toHaveBeenCalledTimes(1);
});

test("a World settles once its particles stop moving", () => {
  const onSettle = vi.fn();
  mount(
    <World data-world onSettle={onSettle} gravity={{ x: 0, y: 1000 }}>
      <Particle id="a">a</Particle>
    </World>,
  );

  frames(30);
  expect(onSettle).not.toHaveBeenCalled();

  // Fallen and resting on the floor.
  frames(300);
  expect(onSettle).toHaveBeenCalledTimes(1);
  expect(browser.frameQueued()).toBe(false);
  const box = element("#a")!.getBoundingClientRect();
  expect(box.y + box.height).toBeCloseTo(300, 0);
});

// Every input that can move particles wakes a settled World. This table is
// the list of them: anything new that moves particles gets a row here.
describe("a settled World wakes", () => {
  const onSettle = vi.fn();
  const onWake = vi.fn();
  beforeEach(() => {
    onSettle.mockReset();
    onWake.mockReset();
  });

  type Setup = {
    world?: WorldProps;
    a?: ParticleProps;
    more?: ReactNode;
    /** In place of the usual Particle a. */
    children?: ReactNode;
    /** Beside the World, as for something joined by name. */
    outside?: ReactNode;
  };
  const scene = ({
    world = {},
    a = {},
    more,
    children,
    outside,
  }: Setup = {}) => (
    <>
      <World data-world onSettle={onSettle} onWake={onWake} {...world}>
        {children ?? (
          <Particle id="a" {...a}>
            a
          </Particle>
        )}
        {more}
      </World>
      {outside}
    </>
  );
  const press = (type: string) =>
    act(() => {
      element("#a")!.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          clientX: 200,
          clientY: 150,
          pointerId: 1,
          isPrimary: true,
          button: 0,
        }),
      );
    });

  const attractor = <Attractor id="target" strength={2000} reach={50} />;
  // Adds a Force that does nothing to the World it is inside, while mounted.
  function WithForce() {
    const ref = useRef<HTMLSpanElement>(null);
    useEffect(() => addForce(ref.current!, () => {}), []);
    return <span ref={ref} />;
  }
  let removeAdded = () => {};
  const named = (world: string): Setup => ({
    world: { name: "hero" },
    outside: (
      <Particle id="b" world={world}>
        b
      </Particle>
    ),
  });
  const adopted = (mass: number) => ({
    world: { adopt: { mass } },
    children: <div id="a">a</div>,
  });

  // A change to the World's setup wakes it quietly, with no onWake: code
  // that changes a World's settings in onSettle would otherwise hear onWake
  // at once. These rows say `quietly`.
  test.each<{
    name: string;
    setup?: Setup;
    input: () => void;
    quietly?: boolean;
  }>([
    {
      name: "when a World prop changes",
      quietly: true,
      input: () => rerender(scene({ world: { gravity: { x: 0, y: 1000 } } })),
    },
    {
      name: "when a Particle option changes",
      quietly: true,
      input: () => rerender(scene({ a: { mass: 2 } })),
    },
    {
      name: "when a particle attaches",
      input: () => rerender(scene({ more: <Particle id="b">b</Particle> })),
    },
    {
      name: "when the World resizes",
      quietly: true,
      input: () =>
        browser.resize("[data-world]", {
          x: 0,
          y: 0,
          width: 600,
          height: 300,
        }),
    },
    {
      name: "when a particle is picked up and let go",
      setup: { a: { draggable: true } },
      input: () => {
        press("pointerdown");
        press("pointerup");
      },
    },
    {
      name: "when the pointer moves over a World with a pointer force",
      setup: { world: { pointer: "repel" } },
      input: () =>
        act(() => {
          window.dispatchEvent(
            new PointerEvent("pointermove", {
              clientX: 210,
              clientY: 150,
              pointerType: "mouse",
            }),
          );
        }),
    },
    {
      name: "when an Attractor's element moves",
      setup: { more: attractor },
      input: () => {
        // Still out of a's reach, so the World can settle again after.
        browser.layout("#target", { x: 285, y: 145, width: 10, height: 10 });
        // An Attractor is noticed by its watcher, at the start of a frame.
        browser.frame();
      },
    },
    {
      name: "when an Attractor's options change",
      quietly: true,
      setup: { more: attractor },
      input: () =>
        rerender(
          scene({
            more: <Attractor id="target" strength={3000} reach={50} />,
          }),
        ),
    },
    {
      name: "when a Force is added",
      input: () => {
        act(() => {
          // Left when the World unmounts.
          removeAdded = addForce(element("[data-world]"), () => {});
        });
      },
    },
    {
      name: "when a Force is removed",
      setup: { more: <WithForce /> },
      input: () => rerender(scene()),
    },
    {
      name: "when a Particle's World name changes to it",
      setup: named("elsewhere"),
      input: () => rerender(scene(named("hero"))),
    },
    {
      name: "when the adopt options change",
      quietly: true,
      setup: adopted(1),
      input: () => rerender(scene(adopted(2))),
    },
  ])("$name", ({ setup, input, quietly }) => {
    browser.layout("#target", { x: 295, y: 145, width: 10, height: 10 });
    mount(scene(setup));
    frames(SETTLE);
    expect(onSettle).toHaveBeenCalledTimes(1);

    input();

    expect(onWake).toHaveBeenCalledTimes(quietly ? 0 : 1);
    expect(browser.frameQueued()).toBe(true);
    // Awake, then settled again once nothing more happens.
    frames(SETTLE * 10);
    expect(onSettle).toHaveBeenCalledTimes(2);
    removeAdded();
    removeAdded = () => {};
  });

  test("a settled World with nothing to watch asks for no frames", () => {
    mount(scene());
    frames(SETTLE);
    expect(browser.frameQueued()).toBe(false);
  });
});

test("waking a World that is awake reports nothing", () => {
  const onWake = vi.fn();
  const scene = (down: number) => (
    <World data-world onWake={onWake} gravity={{ x: 0, y: down }}>
      <Particle id="a">a</Particle>
    </World>
  );
  mount(scene(1000));
  frames(5);
  rerender(scene(500));
  frames(5);
  expect(onWake).not.toHaveBeenCalled();
});

test("after sleeping, a World picks up without jumping", () => {
  const scene = (down: number) => (
    <World data-world edges="none" gravity={{ x: 0, y: down }}>
      <Particle id="a">a</Particle>
    </World>
  );
  mount(scene(0));
  frames(SETTLE);
  expect(browser.frameQueued()).toBe(false);

  rerender(scene(1000));
  browser.frame(60_000);
  expect(translation(element("#a")).y).toBeLessThan(5);
});

test("a World with a wandering particle never settles", () => {
  const onSettle = vi.fn();
  mount(
    <World data-world onSettle={onSettle}>
      <Particle id="a" wander={0.001}>
        a
      </Particle>
    </World>,
  );

  frames(SETTLE * 5);
  expect(browser.frameQueued()).toBe(true);
  expect(onSettle).not.toHaveBeenCalled();
});

test("picking up a particle wakes the World, which stays awake until it is let go", () => {
  const onSettle = vi.fn();
  const onWake = vi.fn();
  mount(
    <World data-world onSettle={onSettle} onWake={onWake}>
      <Particle id="a" draggable>
        a
      </Particle>
    </World>,
  );
  frames(SETTLE);
  expect(onSettle).toHaveBeenCalledTimes(1);

  const press = (type: string) =>
    act(() => {
      element("#a")!.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          clientX: 200,
          clientY: 150,
          pointerId: 1,
          isPrimary: true,
          button: 0,
        }),
      );
    });

  press("pointerdown");
  expect(onWake).toHaveBeenCalledTimes(1);
  // Held still: nothing moves, but the World does not settle under the pointer.
  frames(SETTLE * 3);
  expect(browser.frameQueued()).toBe(true);
  expect(onSettle).toHaveBeenCalledTimes(1);

  press("pointerup");
  frames(SETTLE * 3);
  expect(onSettle).toHaveBeenCalledTimes(2);
  expect(browser.frameQueued()).toBe(false);
});

test("pointer input wakes a settled World with a pointer force", () => {
  const onWake = vi.fn();
  mount(
    <World data-world pointer="repel" onWake={onWake}>
      <Particle id="a">a</Particle>
    </World>,
  );
  frames(SETTLE);
  expect(browser.frameQueued()).toBe(false);

  act(() => {
    window.dispatchEvent(
      new PointerEvent("pointermove", {
        clientX: 210,
        clientY: 150,
        pointerType: "mouse",
      }),
    );
  });

  expect(onWake).toHaveBeenCalledTimes(1);
  expect(browser.frameQueued()).toBe(true);
});

test("a moving Attractor keeps the World awake; once it stops, the World settles", () => {
  const onSettle = vi.fn();
  browser.layout("#target", { x: 295, y: 145, width: 10, height: 10 });
  mount(
    <World data-world onSettle={onSettle}>
      <Particle id="a">a</Particle>
      <Attractor id="target" strength={10} reach={20} />
    </World>,
  );

  // Moved a little every frame, as by a CSS animation, far from the particle.
  for (let i = 0; i < SETTLE * 3; i++) {
    browser.layout("#target", {
      x: 295 + (i % 10),
      y: 145,
      width: 10,
      height: 10,
    });
    browser.frame();
  }
  expect(onSettle).not.toHaveBeenCalled();
  expect(browser.frameQueued()).toBe(true);

  // Standing still, it is no reason to stay awake.
  frames(SETTLE);
  expect(onSettle).toHaveBeenCalledTimes(1);
});

describe("bounces", () => {
  const FALLING = { x: 0, y: 1000 };

  test("onBounce fires with the Bounce when a particle hits the World's edge", () => {
    const onBounce = vi.fn<(bounce: Bounce) => void>();
    mount(
      <World data-world gravity={FALLING}>
        <Particle id="a" onBounce={onBounce}>
          a
        </Particle>
      </World>,
    );
    frames(SETTLE);

    expect(onBounce).toHaveBeenCalled();
    const [first] = onBounce.mock.calls[0]!;
    expect(first.edge).toBe("bottom");
    // A fall of about 140 px under 1000 px/s² lands at under 530 px/s.
    expect(first.speed).toBeGreaterThan(300);
    expect(first.speed).toBeLessThan(530);
  });

  test("onBounce in adopt's options fires for adopted layers", () => {
    const onBounce = vi.fn<(bounce: Bounce) => void>();
    mount(
      <World data-world gravity={FALLING} adopt={{ onBounce }}>
        <div id="a">a</div>
      </World>,
    );
    frames(SETTLE);

    expect(onBounce).toHaveBeenCalled();
    expect(onBounce.mock.calls[0]![0].edge).toBe("bottom");
  });

  test("the latest onBounce is called, and changing it does not wake the World", () => {
    const first = vi.fn();
    const second = vi.fn();
    const onWake = vi.fn();
    const scene = (onBounce: () => void, gravity = { x: 0, y: 0 }) => (
      <World data-world onWake={onWake} gravity={gravity}>
        <Particle id="a" onBounce={onBounce}>
          a
        </Particle>
      </World>
    );
    mount(scene(first));
    frames(SETTLE);
    expect(browser.frameQueued()).toBe(false);

    rerender(scene(second));
    expect(browser.frameQueued()).toBe(false);
    expect(onWake).not.toHaveBeenCalled();

    rerender(scene(second, FALLING));
    frames(SETTLE);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalled();
  });
});

describe("collisions", () => {
  // a and b side by side, centres 25 px apart: with radii of 10 they are not
  // touching. Text in a reflows to 40 px wide, its radius becomes 20, and the
  // two overlap. a is pushed away and stays touching for a few Steps while
  // the overlap is resolved: one contact.
  beforeEach(() => {
    browser.layout("#a", { x: 190, y: 140, width: 20, height: 20 });
    browser.layout("#b", { x: 215, y: 140, width: 20, height: 20 });
  });
  const reflow = () =>
    browser.resize("#a", { x: 180, y: 140, width: 40, height: 20 });

  test("onCollide fires once per contact, for both particles", () => {
    const onCollideA = vi.fn();
    const onCollideB = vi.fn();
    mount(
      <World data-world>
        <Particle id="a" onCollide={onCollideA}>
          a
        </Particle>
        <Particle id="b" fixed onCollide={onCollideB}>
          b
        </Particle>
      </World>,
    );
    frames(SETTLE);
    expect(onCollideA).not.toHaveBeenCalled();

    reflow();
    frames(SETTLE * 3);
    expect(translation(element("#a")).x).toBeLessThan(-10);
    expect(onCollideA).toHaveBeenCalledTimes(1);
    expect(onCollideB).toHaveBeenCalledTimes(1);
  });

  test("a pair that starts touching again after collisions are turned off and on is reported again", () => {
    // b is fixed just below a, and a falls onto it and stays touching.
    browser.layout("#b", { x: 190, y: 165, width: 20, height: 20 });
    const onCollide = vi.fn();
    const scene = (collisions: boolean) => (
      <World data-world collisions={collisions} gravity={{ x: 0, y: 1000 }}>
        <Particle id="a" onCollide={onCollide}>
          a
        </Particle>
        <Particle id="b" fixed>
          b
        </Particle>
      </World>
    );
    mount(scene(true));
    frames(SETTLE);
    expect(onCollide).toHaveBeenCalledTimes(1);

    // Off while touching: a falls away from b. It is then put back on b.
    rerender(scene(false));
    frames(10);
    const a = getWorld(element("#a")!)!.particles.find((p) => !p.fixed)!;
    a.x = a.px = 200;
    a.y = a.py = 160;

    // On again: they have just started touching.
    rerender(scene(true));
    browser.frame();
    expect(onCollide).toHaveBeenCalledTimes(2);
  });

  test("the latest onCollide is called, and changing it does not wake the World", () => {
    const first = vi.fn();
    const second = vi.fn();
    const onWake = vi.fn();
    const scene = (onCollide: () => void) => (
      <World data-world onWake={onWake}>
        <Particle id="a" onCollide={onCollide}>
          a
        </Particle>
        <Particle id="b" fixed>
          b
        </Particle>
      </World>
    );
    mount(scene(first));
    frames(SETTLE);
    expect(browser.frameQueued()).toBe(false);

    rerender(scene(second));
    expect(browser.frameQueued()).toBe(false);
    expect(onWake).not.toHaveBeenCalled();

    reflow();
    frames(SETTLE);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  describe("a particle falling onto another", () => {
    // b just below a, 5 px clear of it. Falling 5 px under 1000 px/s² lands
    // at about 100 px/s.
    beforeEach(() => {
      browser.layout("#b", { x: 190, y: 165, width: 20, height: 20 });
    });
    const FALLING = { x: 0, y: 1000 };

    test("onCollide receives the Collision with its closing speed, on both particles", () => {
      const onCollideA = vi.fn<(collision: Collision) => void>();
      const onCollideB = vi.fn<(collision: Collision) => void>();
      mount(
        <World data-world gravity={FALLING}>
          <Particle id="a" onCollide={onCollideA}>
            a
          </Particle>
          <Particle id="b" fixed onCollide={onCollideB}>
            b
          </Particle>
        </World>,
      );
      frames(SETTLE);

      expect(onCollideA).toHaveBeenCalledTimes(1);
      const [collision] = onCollideA.mock.calls[0]!;
      expect(collision.speed).toBeGreaterThan(70);
      expect(collision.speed).toBeLessThan(130);
      expect(onCollideB).toHaveBeenCalledWith(collision);
    });

    test("onCollide in adopt's options receives the Collision for adopted layers", () => {
      // Adopted layers can't be fixed, so b rests on the floor instead.
      browser.layout("#a", { x: 190, y: 255, width: 20, height: 20 });
      browser.layout("#b", { x: 190, y: 280, width: 20, height: 20 });
      const onCollide = vi.fn<(collision: Collision) => void>();
      mount(
        <World data-world gravity={FALLING} adopt={{ onCollide }}>
          <div id="a">a</div>
          <div id="b">b</div>
        </World>,
      );
      frames(SETTLE);

      expect(onCollide).toHaveBeenCalled();
      const [collision] = onCollide.mock.calls[0]!;
      expect(collision.speed).toBeGreaterThan(70);
      expect(collision.speed).toBeLessThan(130);
    });

    test("adoptChildren tells onCollide and onBounce which child it was, both children given the one Collision", () => {
      // b is dropped onto the floor; a lands on it.
      browser.layout("#a", { x: 190, y: 255, width: 20, height: 20 });
      browser.layout("#b", { x: 190, y: 278, width: 20, height: 20 });
      const onCollide =
        vi.fn<(collision: Collision, child: HTMLElement) => void>();
      const onBounce = vi.fn<(bounce: Bounce, child: HTMLElement) => void>();
      mount(
        <World data-world gravity={FALLING}>
          <div id="a">a</div>
          <div id="b">b</div>
        </World>,
      );
      act(() => {
        adoptChildren(element("[data-world]") as HTMLElement, {
          onCollide,
          onBounce,
        });
      });
      frames(SETTLE);

      const [first, second] = onCollide.mock.calls;
      expect([first![1].id, second![1].id].sort()).toEqual(["a", "b"]);
      expect(first![0]).toBe(second![0]);
      expect(onBounce).toHaveBeenCalled();
      expect(onBounce.mock.calls[0]![1].id).toBe("b");
    });
  });

  test("no frame, collision, settle or wake re-renders anything", () => {
    let renders = 0;
    function Counted() {
      renders++;
      return <span>a</span>;
    }
    const onCollide = vi.fn();
    const onSettle = vi.fn();
    const onWake = vi.fn();
    mount(
      <World data-world onSettle={onSettle} onWake={onWake}>
        <Particle id="a" onCollide={onCollide}>
          <Counted />
        </Particle>
        <Particle id="b" fixed>
          b
        </Particle>
      </World>,
    );
    const afterMount = renders;

    frames(SETTLE);
    reflow();
    frames(SETTLE * 10);
    // A resize wakes it quietly; adding a Force wakes it with a call.
    let removeForce = () => {};
    act(() => {
      removeForce = addForce(element("[data-world]"), () => {});
    });
    frames(SETTLE * 10);

    expect(onCollide).toHaveBeenCalledTimes(1);
    expect(onSettle).toHaveBeenCalledTimes(3);
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(renders).toBe(afterMount);
    removeForce();
  });
});
