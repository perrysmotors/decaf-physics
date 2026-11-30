// @vitest-environment jsdom
import { useTilt } from "decaf-physics/react";
import { act } from "react";
import { beforeEach, expect, test, vi } from "vitest";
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

test("Tilt starts Unavailable where the main pointer is a mouse or trackpad", () => {
  browser.addTiltSensor();
  browser.setPointer("fine");
  mount(<TiltButton />);

  expect(element("#tilt").textContent).toBe("unavailable");
});

test("Tilt starts Unavailable where the visitor prefers reduced motion", () => {
  browser.addTiltSensor();
  browser.preferReducedMotion();
  mount(<TiltButton />);

  expect(element("#tilt").textContent).toBe("unavailable");
});

test("Tilt starts Unavailable where the browser has no DeviceMotionEvent, and a press does nothing", () => {
  browser.removeTiltSensor();
  mount(<TiltButton />);

  press();

  expect(element("#tilt").textContent).toBe("unavailable");
  expect(browser.listening("devicemotion")).toBe(0);
});

test("a press that turns Tilt On with no readings within a second makes it Unavailable", () => {
  vi.useFakeTimers();
  browser.addTiltSensor();
  mount(<TiltButton />);

  press();
  act(() => vi.advanceTimersByTime(900));
  expect(element("#tilt").textContent).toBe("on");

  act(() => vi.advanceTimersByTime(200));
  expect(element("#tilt").textContent).toBe("unavailable");
  expect(browser.listening("devicemotion")).toBe(0);
});

test("a press that turns Tilt On with readings within a second keeps it On", () => {
  vi.useFakeTimers();
  browser.addTiltSensor();
  mount(<TiltButton />);

  press();
  act(() => vi.advanceTimersByTime(500));
  browser.tilt({ x: 0, y: 0, z: 9.81 });
  act(() => vi.advanceTimersByTime(5000));

  expect(element("#tilt").textContent).toBe("on");
  expect(browser.listening("devicemotion")).toBe(1);
});

test("turning Tilt On is remembered for the tab's session, and turning it Off forgets", () => {
  browser.addTiltSensor();
  mount(<TiltButton />);

  press();
  expect(browser.sessionStorage.length).toBe(1);
  expect(browser.localStorage.length).toBe(0);

  press();
  expect(browser.sessionStorage.length).toBe(0);
  expect(browser.localStorage.length).toBe(0);
});

/** Turns Tilt On, then reloads the tab, which keeps its session storage. */
function turnOnAndReload() {
  browser.addTiltSensor();
  mount(<TiltButton />);
  press();
  browser = fakeBrowser({ reloading: browser });
  browser.addTiltSensor();
}

test("after a reload with Tilt On, readings within a second turn it On again", () => {
  turnOnAndReload();
  vi.useFakeTimers();
  mount(<TiltButton />);
  expect(browser.listening("devicemotion")).toBe(1);

  act(() => vi.advanceTimersByTime(500));
  browser.tilt({ x: 0, y: 0, z: 9.81 });
  act(() => vi.advanceTimersByTime(5000));

  expect(element("#tilt").textContent).toBe("on");
  expect(browser.sessionStorage.length).toBe(1);
});

test("after a reload with Tilt On, no readings within a second leave it Off, and a press can ask again", async () => {
  turnOnAndReload();
  const { requestPermission } = browser.addTiltSensor({
    permission: "granted",
  });
  vi.useFakeTimers();
  mount(<TiltButton />);

  act(() => vi.advanceTimersByTime(1100));
  expect(element("#tilt").textContent).toBe("off");
  expect(browser.listening("devicemotion")).toBe(0);

  await pressAndAnswer();
  expect(requestPermission).toHaveBeenCalledTimes(1);
  expect(element("#tilt").textContent).toBe("on");
});

/** Shows Tilt's state, or "restoring" while it waits after a reload. */
function Restoring() {
  const { state, restoring } = useTilt();
  return <p id="restoring">{restoring ? "restoring" : state}</p>;
}

test.each([
  ["a reading arrives within a second, and it is On", true, "on"],
  ["none arrives within a second, and it is Off", false, "off"],
])(
  "after a reload with Tilt On, it is restoring until %s",
  (_, reads, settled) => {
    turnOnAndReload();
    vi.useFakeTimers();
    mount(<Restoring />);
    expect(element("#restoring").textContent).toBe("restoring");

    act(() => vi.advanceTimersByTime(500));
    expect(element("#restoring").textContent).toBe("restoring");
    if (reads) browser.tilt({ x: 0, y: 0, z: 9.81 });
    act(() => vi.advanceTimersByTime(600));

    expect(element("#restoring").textContent).toBe(settled);
  },
);

test("Tilt is not restoring on a first visit", () => {
  browser.addTiltSensor();
  mount(<Restoring />);

  expect(element("#restoring").textContent).toBe("off");
});

test("a session storage that throws leaves Tilt Off after a reload, and a press still turns it On", () => {
  turnOnAndReload();
  browser.breakSessionStorage();
  mount(<TiltButton />);

  expect(element("#tilt").textContent).toBe("off");
  expect(browser.listening("devicemotion")).toBe(0);

  press();
  expect(element("#tilt").textContent).toBe("on");
  press();
  expect(element("#tilt").textContent).toBe("off");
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
