// @vitest-environment jsdom
import {
  attachParticle,
  World,
  type AttachOptions,
  type Attachment,
} from "decaf-physics/react";
import { act, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, test } from "vitest";
import { fakeBrowser, translation } from "./browser.js";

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
  const container = document.createElement("div");
  document.body.append(container);
  // The element attaches in its own effect, which runs before its World's.
  act(() =>
    createRoot(container).render(
      <World data-world gravity={{ x: 0, y: 1000 }}>
        <section>
          <Attached onAttach={onAttach} />
        </section>
      </World>,
    ),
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
