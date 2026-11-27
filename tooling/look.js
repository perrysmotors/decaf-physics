// Looks at a demo scene in headless Chrome, for when no browser can be driven
// directly. Starts the demo's dev server, opens the scene, and at each sample
// time saves a screenshot and prints the page's state: the readout, how many
// World loop frames ran since the last sample, and where the first particles
// are. Console messages and errors are printed at the end.
//
//   pnpm look <scene> [--at 500,3000] [--eval "<js>"] [--out <dir>]
//
// --at     sample times in ms after the page loads (default 3000)
// --eval   JavaScript run in the page after the first sample, to poke the scene
// --out    where screenshots go (default: a fresh temporary folder)
//
// With no scene, it lists the scenes. Set CHROME to use another Chrome.

import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { createServer } from "vite";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    at: { type: "string", default: "3000" },
    eval: { type: "string" },
    out: { type: "string" },
  },
});
const [scene] = positionals;
const times = values.at.split(",").map(Number);
const out = values.out ?? mkdtempSync(path.join(tmpdir(), "decaf-look-"));
const chromePath =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const server = await createServer({
  root: path.resolve(import.meta.dirname, "../demo"),
  logLevel: "error",
  server: { port: 0 },
});
await server.listen();
const base = server.resolvedUrls.local[0];

const profile = mkdtempSync(path.join(tmpdir(), "decaf-look-chrome-"));
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--window-size=1100,800",
    "about:blank",
  ],
  { stdio: "ignore" },
);

try {
  const page = await openPage();
  const logs = [];
  page.on((message) => {
    // Vite's and React's own debug and info chatter is left out.
    const chatter = ["debug", "info"];
    if (
      message.method === "Runtime.consoleAPICalled" &&
      !chatter.includes(message.params.type)
    ) {
      const text = message.params.args
        .map((arg) => arg.value ?? arg.description)
        .join(" ");
      logs.push(`${message.params.type}: ${text}`);
    }
    if (message.method === "Runtime.exceptionThrown") {
      const details = message.params.exceptionDetails;
      logs.push(`exception: ${details.exception?.description ?? details.text}`);
    }
  });
  await page.send("Runtime.enable");
  await page.send("Page.enable");
  // Counts the World loop's frames: its callback is named `run`.
  await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.__loopFrames = 0;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) => {
        if (callback.name === "run") window.__loopFrames++;
        return raf(callback);
      };`,
  });
  await page.send("Page.navigate", { url: `${base}#${scene ?? ""}` });

  if (!scene) {
    await sleep(1000);
    const ids = await evaluate(
      page,
      `[...document.querySelectorAll('nav a[href^="#"]')].map(a => a.getAttribute("href").slice(1))`,
    );
    console.log(`Scenes: ${ids.join(", ")}`);
  } else {
    const start = Date.now();
    for (const [index, at] of times.entries()) {
      await sleep(Math.max(0, start + at - Date.now()));
      const state = await evaluate(
        page,
        `(() => {
          const loopFrames = window.__loopFrames;
          window.__loopFrames = 0;
          return {
            at: ${at},
            readout: document.querySelector(".readout")?.textContent,
            loopFrames,
            // An internal attribute, not part of the package's interface:
            // Claims sets it on an element while a particle moves it.
            first: [...document.querySelectorAll("[data-decaf-particle]")]
              .slice(0, 4)
              .map((element) => element.style.translate),
          };
        })()`,
      );
      const shot = await page.send("Page.captureScreenshot", {
        format: "png",
      });
      const file = path.join(out, `${scene}-${index + 1}.png`);
      writeFileSync(file, Buffer.from(shot.data, "base64"));
      console.log(JSON.stringify({ ...state, screenshot: file }));
      if (index === 0 && values.eval) await evaluate(page, values.eval);
    }
  }
  if (logs.length > 0) console.log(`Console:\n${logs.join("\n")}`);
  page.close();
} finally {
  chrome.kill();
  await server.close();
}

/** Connects to Chrome's first page over the DevTools protocol. */
async function openPage() {
  // Chrome writes the port it picked into the profile once it is listening.
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    try {
      port = readFileSync(path.join(profile, "DevToolsActivePort"), "utf8")
        .split("\n")[0]
        ?.trim();
    } catch {
      await sleep(100);
    }
  }
  if (!port) throw new Error(`Chrome did not start: is it at ${chromePath}?`);
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    const targets = await (
      await fetch(`http://127.0.0.1:${port}/json`).catch(() => ({
        json: () => [],
      }))
    ).json();
    target = targets.find((each) => each.type === "page");
    if (!target) await sleep(100);
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => (socket.onopen = resolve));
  let id = 0;
  const pending = new Map();
  const listeners = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
    for (const listener of listeners) listener(message);
  };
  return {
    on: (listener) => listeners.push(listener),
    send: (method, params = {}) =>
      new Promise((resolve, reject) => {
        pending.set(++id, (message) =>
          message.error
            ? reject(new Error(`${method}: ${message.error.message}`))
            : resolve(message.result),
        );
        socket.send(JSON.stringify({ id, method, params }));
      }),
    close: () => socket.close(),
  };
}

/** The value of `expression` in the page. */
async function evaluate(page, expression) {
  const { result, exceptionDetails } = await page.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (exceptionDetails) {
    throw new Error(
      exceptionDetails.exception?.description ?? exceptionDetails.text,
    );
  }
  return result.value;
}
