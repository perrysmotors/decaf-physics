// @vitest-environment jsdom
// The Tilt component: a button that turns Tilt on and off for the whole
// site, showing the slot that matches, and firing an event for each change.
// Its `framer` import is the stand-in in `./framer.ts`. What holds wherever
// it renders runs with the canvas's static renderer on and off. In preview
// and on the published site it shows Tilt's state; on the canvas, where a
// desktop's Tilt is Unavailable, it shows the state its Preview picks.
import { act } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import Tilt from "../src/Tilt.js";
import { setStatic } from "./framer.js";
import { fakePage, mount, rerender } from "./page.js";

let page: ReturnType<typeof fakePage>;

/** The Tilt component's button, or the one with `id`. */
const button = (id?: string) =>
  document.querySelector<HTMLButtonElement>(id ? `#${id} button` : "button")!;
const press = (id?: string) => act(() => button(id).click());

/** A fresh page with a Tilt sensor, so Tilt starts Off. */
function freshPage(isStatic: boolean) {
  setStatic(isStatic);
  page = fakePage();
  page.addTiltSensor();
}

describe.each([
  ["on the canvas", true],
  ["in preview", false],
])("%s", (_, isStatic) => {
  beforeEach(() => freshPage(isStatic));

  test("with its slots empty, it is a transparent button named by its Label", () => {
    mount(<Tilt />);

    expect(button().getAttribute("aria-label")).toBe("Tilt gravity");
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(button().type).toBe("button");
    const { backgroundColor, borderStyle, padding } = button().style;
    expect({ backgroundColor, borderStyle, padding }).toEqual({
      backgroundColor: "transparent",
      borderStyle: "none",
      padding: "0px",
    });
  });

  test("its Label names it", () => {
    mount(<Tilt label="Let the phone steer" />);

    expect(button().getAttribute("aria-label")).toBe("Let the phone steer");
  });

  test("with its slots empty, it fills the box Framer gives it", () => {
    mount(<Tilt style={{ width: "100%", height: "100%" }} />);

    expect(button().style.width).toBe("100%");
    expect(button().style.height).toBe("100%");
  });

  test("it lays a slotted layer out in its own box, centred, at the layer's own size and never clipped, as a Force does", () => {
    mount(<Tilt off={<div id="off" />} />);

    const holder = document.querySelector<HTMLElement>("#off")!.parentElement!;
    expect(holder.parentElement).toBe(button());
    expect(button().style).toMatchObject({
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      overflow: "visible",
    });
    expect(holder.style.flex).toBe("0 0 auto");
    expect(holder.style.overflow).toBe("visible");
  });

  test.each([
    ["On Turn Off", "onTurnOff", () => {}],
    ["On Unavailable", "onUnavailable", () => page.setPointer("fine")],
  ] as const)(
    "on mount, it fires %s once, for Tilt's state",
    (_, name, arrange) => {
      arrange();
      const handlers = eventHandlers();
      mount(<Tilt {...handlers} />);

      expect(firedOf(handlers)).toEqual([name]);
    },
  );

  test("pressing one Tilt button fires the matching event on every Tilt button, the pressed one included", () => {
    const a = eventHandlers();
    const b = eventHandlers();
    mount(
      <>
        <div id="a">
          <Tilt {...a} />
        </div>
        <div id="b">
          <Tilt {...b} />
        </div>
      </>,
    );

    press("a");
    expect(firedOf(a)).toEqual(["onTurnOff", "onTurnOn"]);
    expect(firedOf(b)).toEqual(["onTurnOff", "onTurnOn"]);

    press("b");
    expect(firedOf(a)).toEqual(["onTurnOff", "onTurnOn", "onTurnOff"]);
    expect(firedOf(b)).toEqual(["onTurnOff", "onTurnOn", "onTurnOff"]);
  });

  test("a Tilt button mounted while Tilt is on fires On Turn On on mount", () => {
    mount(
      <div id="a">
        <Tilt />
      </div>,
    );
    press("a");

    const later = eventHandlers();
    rerender(
      <>
        <div id="a">
          <Tilt />
        </div>
        <Tilt {...later} />
      </>,
    );

    expect(firedOf(later)).toEqual(["onTurnOn"]);
  });

  // After a reload, Tilt waits up to a second to see whether it comes back
  // on, and the mount event waits with it, so a switch built round the
  // button starts in the right variant rather than animating Off to On.
  test("after a reload of a tab that had Tilt on, it fires only On Turn On, once the readings arrive", () => {
    sessionStorage.setItem("decaf-physics:wants-tilt-on", "true");
    const handlers = eventHandlers();
    mount(<Tilt {...handlers} />);
    expect(firedOf(handlers)).toEqual([]);

    page.tilt({ x: 0, y: 9.81, z: 0 });

    expect(firedOf(handlers)).toEqual(["onTurnOn"]);
  });

  test("after a reload of a tab that had Tilt on, with no readings within a second it fires only On Turn Off", () => {
    sessionStorage.setItem("decaf-physics:wants-tilt-on", "true");
    vi.useFakeTimers();
    try {
      const handlers = eventHandlers();
      mount(<Tilt {...handlers} />);
      act(() => vi.advanceTimersByTime(900));
      expect(firedOf(handlers)).toEqual([]);

      act(() => vi.advanceTimersByTime(200));

      expect(firedOf(handlers)).toEqual(["onTurnOff"]);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a re-render with new event handlers fires nothing again", () => {
    const first = eventHandlers();
    mount(<Tilt {...first} />);
    const second = eventHandlers();
    rerender(<Tilt {...second} />);

    expect(firedOf(first)).toEqual(["onTurnOff"]);
    expect(firedOf(second)).toEqual([]);
  });
});

describe("in preview", () => {
  beforeEach(() => freshPage(false));

  test("with its slots empty, it draws nothing inside the button", () => {
    mount(<Tilt />);

    expect(button().childElementCount).toBe(0);
  });

  test("pressing it turns Tilt on for the site, and pressing again turns it off", () => {
    mount(<Tilt />);

    press();
    expect(button().getAttribute("aria-pressed")).toBe("true");
    press();
    expect(button().getAttribute("aria-pressed")).toBe("false");
  });

  test("it shows the slot that matches Tilt's state", () => {
    mount(<Tilt off={<div id="off" />} on={<div id="on" />} />);
    expect(slotsShown()).toEqual(["off"]);

    press();
    expect(slotsShown()).toEqual(["on"]);
  });

  test("once the visitor refuses permission, it shows the Unavailable slot and cannot be pressed", async () => {
    page.addTiltSensor({ permission: "denied" });
    mount(
      <Tilt off={<div id="off" />} unavailable={<div id="unavailable" />} />,
    );

    await act(async () => button().click());

    expect(slotsShown()).toEqual(["unavailable"]);
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(button().disabled).toBe(true);
  });

  test.each([
    ["with a mouse, as on a desktop", () => page.setPointer("fine")],
    ["with no Tilt readings", () => fakePage()],
    [
      "for a visitor who prefers reduced motion",
      () => page.preferReducedMotion(),
    ],
  ])("%s, it shows the Unavailable slot", (_, arrange) => {
    arrange();
    mount(
      <Tilt off={<div id="off" />} unavailable={<div id="unavailable" />} />,
    );

    expect(slotsShown()).toEqual(["unavailable"]);
  });

  test("a tab that had Tilt on keeps it on through a reload, so the button shows On", () => {
    sessionStorage.setItem("decaf-physics:wants-tilt-on", "true");
    mount(<Tilt off={<div id="off" />} on={<div id="on" />} />);

    page.tilt({ x: 0, y: 9.81, z: 0 });

    expect(slotsShown()).toEqual(["on"]);
  });

  test("an empty slot draws nothing", async () => {
    page.addTiltSensor({ permission: "denied" });
    mount(<Tilt off={<div id="off" />} unavailable={[]} />);

    await act(async () => button().click());

    expect(button().childElementCount).toBe(0);
  });

  test("every Tilt button on the page shows the same state", () => {
    mount(
      <>
        <div id="a">
          <Tilt />
        </div>
        <div id="b">
          <Tilt />
        </div>
      </>,
    );

    press("a");

    expect(button("b").getAttribute("aria-pressed")).toBe("true");
  });

  test("Preview has no effect, and no guide is drawn", () => {
    mount(
      <Tilt
        preview="unavailable"
        off={<div id="off" />}
        on={<div id="on" />}
      />,
    );

    expect(slotsShown()).toEqual(["off"]);
    expect(guides()).toEqual([]);
  });
});

describe("on the canvas", () => {
  beforeEach(() => freshPage(true));

  const slots = {
    off: <div id="off" />,
    on: <div id="on" />,
    unavailable: <div id="unavailable" />,
  };

  test.each(["off", "on", "unavailable"] as const)(
    "Preview %s shows that slot while Tilt is Off",
    (preview) => {
      mount(<Tilt preview={preview} {...slots} />);

      expect(slotsShown()).toEqual([preview]);
    },
  );

  test("Preview picks the slot whatever Tilt's state, as on a desktop where Tilt is Unavailable", () => {
    page.setPointer("fine");
    mount(<Tilt preview="on" {...slots} />);

    expect(slotsShown()).toEqual(["on"]);
    expect(button().getAttribute("aria-pressed")).toBe("true");
  });

  test("Preview starts at Off", () => {
    page.setPointer("fine");
    mount(<Tilt {...slots} />);

    expect(slotsShown()).toEqual(["off"]);
  });

  test.each([
    ["off", "Off"],
    ["on", "On"],
    ["unavailable", "Unavailable"],
  ] as const)(
    "an empty previewed %s slot shows a faint dashed box with the state's name",
    (preview, name) => {
      mount(<Tilt preview={preview} />);

      expect(guides()).toEqual([{ text: name, border: "dashed" }]);
      const guide = document.querySelector<HTMLElement>("[data-decaf-guide]")!;
      expect(guide.style.pointerEvents).toBe("none");
      expect(guide.parentElement).toBe(button());
    },
  );

  test("a filled previewed slot shows no guide", () => {
    mount(<Tilt preview="on" {...slots} />);

    expect(guides()).toEqual([]);
  });
});

/** The ids of the slotted layers on the page. */
function slotsShown() {
  return [...document.querySelectorAll("#off, #on, #unavailable")].map(
    ({ id }) => id,
  );
}

/** The guides on the page: their text and border style. */
function guides() {
  return [...document.querySelectorAll<HTMLElement>("[data-decaf-guide]")].map(
    (guide) => ({ text: guide.textContent, border: guide.style.borderStyle }),
  );
}

/** A fresh On Turn On, On Turn Off and On Unavailable, as spies. */
function eventHandlers() {
  return { onTurnOn: vi.fn(), onTurnOff: vi.fn(), onUnavailable: vi.fn() };
}

/** The events `handlers` were fired with, in the order they fired. */
function firedOf(handlers: ReturnType<typeof eventHandlers>) {
  return Object.entries(handlers)
    .flatMap(([name, spy]) =>
      spy.mock.invocationCallOrder.map((order) => ({ name, order })),
    )
    .sort((a, b) => a.order - b.order)
    .map(({ name }) => name);
}
