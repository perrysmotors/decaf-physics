// A stand-in for the `framer` package in tests: the package holds types
// only, so `vitest.config.ts` points its name here. It provides the little
// the components use, with the canvas's static renderer switched on or off.

let isStatic = true;

/** Renders as the canvas does (true), or as preview and a published site do. */
export function setStatic(value: boolean) {
  isStatic = value;
}

export const useIsStaticRenderer = () => isStatic;

export function addPropertyControls() {}

// Each control type stands for itself; the controls are never shown here.
export const ControlType = new Proxy({}, { get: (_, name) => name }) as Record<
  string,
  string
>;
