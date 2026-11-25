// One animation-frame loop per World. It runs only while the World element is
// on screen and the tab is visible, so a page with a World out of sight costs
// nothing. It can also be put to sleep, as when the World has settled, or
// held back until the World is first well in view.

export type Loop = {
  /** Stops the loop for good, letting go of every frame and listener. */
  stop(): void;
  /** Asks for no more frames until woken, as when the World has settled. */
  sleep(): void;
  /** Runs again after sleeping, if the World is in view. */
  wake(): void;
};

/**
 * How much must show before a World waiting to start in view starts: half
 * of it, or half the screen when it is taller than that.
 */
const START_SHOWING = 0.5;

/**
 * Calls `frame` once per animation frame with the seconds since the last
 * one. After a pause the first frame reports no time passing, so the World
 * picks up where it left off instead of jumping.
 *
 * With `startInView`, no frame runs until the element has first come well
 * into view, so its opening motion is seen; after that it runs as usual.
 */
export function startLoop(
  element: Element,
  frame: (elapsed: number) => void,
  { startInView = false }: { startInView?: boolean } = {},
): Loop {
  let started = !startInView;
  let inView = true;
  let tabVisible = document.visibilityState !== "hidden";
  let asleep = false;
  let request: number | undefined;
  let last: number | undefined;

  function run(time: number) {
    request = undefined;
    const elapsed = last === undefined ? 0 : (time - last) / 1000;
    last = time;
    frame(elapsed);
    resume();
  }

  // Asks for a frame if the loop should be running, or cancels the one
  // asked for if not.
  function resume() {
    if (started && inView && tabVisible && !asleep) {
      request ??= requestAnimationFrame(run);
      return;
    }
    if (request !== undefined) cancelAnimationFrame(request);
    request = undefined;
    last = undefined;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        inView = entry.isIntersecting;
        if (!started && inView) started = wellInView(entry);
      }
      resume();
    },
    // Told at several depths, so a waiting World hears when it is well in.
    { threshold: [0, 0.25, 0.5, 0.75, 1] },
  );
  observer.observe(element);

  function onVisibilityChange() {
    tabVisible = document.visibilityState !== "hidden";
    resume();
  }
  document.addEventListener("visibilitychange", onVisibilityChange);

  resume();

  return {
    stop() {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (request !== undefined) cancelAnimationFrame(request);
      request = undefined;
    },
    sleep() {
      asleep = true;
      resume();
    },
    wake() {
      asleep = false;
      resume();
    },
  };
}

function wellInView(entry: IntersectionObserverEntry): boolean {
  const screen = entry.rootBounds?.height ?? window.innerHeight;
  const needed = Math.min(entry.boundingClientRect.height, screen);
  return entry.intersectionRect.height >= needed * START_SHOWING;
}
