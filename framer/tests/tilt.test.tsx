// @vitest-environment jsdom
// The Tilt component: a button that turns Tilt on and off for the whole
// site, showing the slot that matches. Its `framer` import is the stand-in
// in `./framer.ts`; each test runs with the canvas's static renderer on and
// off.
import { act } from "react";
import { beforeEach, describe, expect, test } from "vitest";
import Tilt from "../src/Tilt.js";
import { setStatic } from "./framer.js";
import { fakePage, mount } from "./page.js";

let page: ReturnType<typeof fakePage>;

/** The Tilt component's button, or the one with `id`. */
const button = (id?: string) =>
  document.querySelector<HTMLButtonElement>(id ? `#${id} button` : "button")!;
const press = (id?: string) => act(() => button(id).click());

describe.each([
  ["on the canvas", true],
  ["in preview", false],
])("%s", (_, isStatic) => {
  beforeEach(() => {
    setStatic(isStatic);
    page = fakePage();
    page.addTiltSensor();
  });

  test("with its slots empty, it is a transparent button named by its Label", () => {
    mount(<Tilt />);

    expect(button().getAttribute("aria-label")).toBe("Tilt gravity");
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(button().type).toBe("button");
    expect(button().childElementCount).toBe(0);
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
});

/** The ids of the slotted layers on the page. */
function slotsShown() {
  return [...document.querySelectorAll("#off, #on, #unavailable")].map(
    ({ id }) => id,
  );
}
