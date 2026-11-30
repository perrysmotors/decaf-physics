// @vitest-environment jsdom
import { useTilt } from "decaf-physics/react";
import { act } from "react";
import { beforeEach, expect, test } from "vitest";
import { element, fakeBrowser, mount } from "./browser.js";

let browser: ReturnType<typeof fakeBrowser>;

beforeEach(() => {
  browser = fakeBrowser();
});

/** A plain Tilt button, showing the state it sees. */
function TiltButton({ id = "tilt" }: { id?: string }) {
  const { state, toggle } = useTilt();
  return (
    <button id={id} onClick={toggle}>
      {state}
    </button>
  );
}

const press = (id = "tilt") => act(() => element(`#${id}`).click());
// A press that may ask for permission, whose answer arrives later.
const pressAndAnswer = (id = "tilt") =>
  act(async () => element(`#${id}`).click());

test("Tilt starts Off", () => {
  browser.addTiltSensor();
  mount(<TiltButton />);

  expect(element("#tilt").textContent).toBe("off");
});

test("where no permission is needed, a press turns Tilt On without asking", () => {
  browser.addTiltSensor();
  mount(<TiltButton />);

  press();

  expect(element("#tilt").textContent).toBe("on");
  expect(browser.listening("devicemotion")).toBe(1);
});

test("where permission is needed, a press asks for it there and then, and granted turns Tilt On", async () => {
  const { requestPermission } = browser.addTiltSensor({
    permission: "granted",
  });
  mount(<TiltButton />);

  // Asked inside the click itself, as iOS requires, before any answer. The
  // document hears the click after React's handler on the root.
  let askedInClick = false;
  document.addEventListener("click", () => {
    askedInClick = requestPermission!.mock.calls.length > 0;
  });
  await pressAndAnswer();

  expect(askedInClick).toBe(true);
  expect(element("#tilt").textContent).toBe("on");
  expect(browser.listening("devicemotion")).toBe(1);
});

test("permission denied makes Tilt Unavailable, and a press then does nothing", async () => {
  const { requestPermission } = browser.addTiltSensor({
    permission: "denied",
  });
  mount(<TiltButton />);

  await pressAndAnswer();
  expect(element("#tilt").textContent).toBe("unavailable");
  expect(browser.listening("devicemotion")).toBe(0);

  await pressAndAnswer();
  expect(element("#tilt").textContent).toBe("unavailable");
  expect(requestPermission).toHaveBeenCalledTimes(1);
});

test("a press turns Tilt Off and stops listening, and turning it On again does not ask again", async () => {
  const { requestPermission } = browser.addTiltSensor({
    permission: "granted",
  });
  mount(<TiltButton />);
  await pressAndAnswer();

  press();
  expect(element("#tilt").textContent).toBe("off");
  expect(browser.listening("devicemotion")).toBe(0);

  press();
  expect(element("#tilt").textContent).toBe("on");
  expect(requestPermission).toHaveBeenCalledTimes(1);
});

test("two useTilt users see the same state after either one presses", () => {
  browser.addTiltSensor();
  mount(
    <>
      <TiltButton id="first" />
      <TiltButton id="second" />
    </>,
  );

  press("first");
  expect(element("#second").textContent).toBe("on");

  press("second");
  expect(element("#first").textContent).toBe("off");
});

test("each page starts with a fresh store, Off and not listening", () => {
  browser.addTiltSensor();
  mount(<TiltButton />);
  press();

  browser = fakeBrowser();
  browser.addTiltSensor();
  mount(<TiltButton />);

  expect(element("#tilt").textContent).toBe("off");
  expect(browser.listening("devicemotion")).toBe(0);
});
