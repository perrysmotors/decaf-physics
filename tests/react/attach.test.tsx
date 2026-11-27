// @vitest-environment jsdom
import {
  attachParticle,
  World,
  type AttachOptions,
  type Attachment,
} from "decaf-physics/react";
import { act, useEffect, useRef } from "react";
import { beforeEach, expect, test } from "vitest";
import { fakeBrowser, mount, translation } from "./browser.js";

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
