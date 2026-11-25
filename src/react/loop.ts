// One animation-frame loop per World. It runs only while the World element is
// on screen and the tab is visible, so a page with a World out of sight costs
// nothing.

export type Loop = {
  /** Stops the loop for good, letting go of every frame and listener. */
  stop(): void;
};

/**
 * Calls `frame` once per animation frame with the seconds since the last
 * one. After a pause the first frame reports no time passing, so the World
 * picks up where it left off instead of jumping.
 */
export function startLoop(
  element: Element,
  frame: (elapsed: number) => void,
): Loop {
  let inView = true;
  let tabVisible = document.visibilityState !== "hidden";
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
    if (inView && tabVisible) {
      request ??= requestAnimationFrame(run);
      return;
    }
    if (request !== undefined) cancelAnimationFrame(request);
    request = undefined;
    last = undefined;
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) inView = entry.isIntersecting;
    resume();
  });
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
  };
}
