// A stand-in for the `framer` package in tests: the package holds types
// only, so `vitest.config.ts` points its name here. It provides the little
// the components use, with the canvas's static renderer switched on or off,
// and keeps each component's property controls so tests can read them as
// the property panel would.

let isStatic = true;

/** Renders as the canvas does (true), or as preview and a published site do. */
export function setStatic(value: boolean) {
  isStatic = value;
}

export const useIsStaticRenderer = () => isStatic;

type Control = {
  title?: string;
  description?: string;
  defaultValue?: unknown;
  hidden?: boolean | ((props: Record<string, unknown>) => boolean);
  [key: string]: unknown;
};

const controls = new Map<unknown, Record<string, Control>>();

export function addPropertyControls(
  component: unknown,
  given: Record<string, Control>,
) {
  controls.set(component, given);
}

/** The property controls `component` added, by prop name. */
export function controlsOf(component: unknown): Record<string, Control> {
  return controls.get(component) ?? {};
}

/** Whether the property panel shows control `name`, given the props set. */
export function isShown(
  component: unknown,
  name: string,
  props: Record<string, unknown>,
): boolean {
  const { hidden } = controlsOf(component)[name] ?? {};
  return typeof hidden === "function" ? !hidden(props) : !hidden;
}

// Each control type stands for itself; the controls are never shown here.
export const ControlType = new Proxy({}, { get: (_, name) => name }) as Record<
  string,
  string
>;
