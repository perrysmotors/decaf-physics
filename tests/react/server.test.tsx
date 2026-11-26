// Runs in plain Node, where there is no `window` or `document` at all.
import { Particle, World } from "decaf-physics/react";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";

test("a World and its Particles render to a string on the server", () => {
  expect(typeof window).toBe("undefined");

  const html = renderToString(
    <World gravity={{ x: 0, y: 1000 }}>
      <Particle mass={2}>a</Particle>
    </World>,
  );

  expect(html).toContain("a");
});
