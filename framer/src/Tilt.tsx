// A Tilt button: turns Tilt on or off for the whole site, so every World set
// to follow Tilt takes its gravity from the phone's lean. Tilt stays on as
// the visitor moves from page to page.
//
// It shows whichever of its Off, On and Unavailable slots matches Tilt's
// state, and an empty slot draws nothing, so with Unavailable left empty the
// button is gone where Tilt cannot work, as on a desktop. With every slot
// empty it is a transparent button filling its box, to catch taps inside a
// switch the designer builds.

import { addPropertyControls, ControlType } from "framer";
import { useTilt } from "decaf-physics/react";
import { Children, type CSSProperties, type ReactNode } from "react";

type Props = {
  off?: ReactNode;
  on?: ReactNode;
  unavailable?: ReactNode;
  /** The button's name, read out by screen readers. */
  label: string;
  style?: CSSProperties;
};

const defaults = {
  label: "Tilt gravity",
} satisfies Omit<Props, "off" | "on" | "unavailable" | "style">;

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 * @framerIntrinsicWidth 44
 * @framerIntrinsicHeight 44
 */
export default function Tilt({
  off,
  on,
  unavailable,
  label = defaults.label,
  style,
}: Partial<Props>) {
  const { state, toggle } = useTilt();
  const slot = { off, on, unavailable }[state];
  // An unconnected Slot may arrive as an empty list rather than nothing.
  const hasLayer = Children.count(slot) > 0;

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={state === "on"}
      // Unavailable is for good: a tap could not change it, and an invisible
      // button that does nothing should not be reached from the keyboard.
      disabled={state === "unavailable"}
      onClick={toggle}
      style={{
        ...unstyled,
        cursor: state === "unavailable" ? "default" : "pointer",
        ...style,
        ...(hasLayer && centred),
      }}
    >
      {hasLayer && <div style={layerStyle}>{slot}</div>}
    </button>
  );
}

/** Nothing of the browser's own button look: the slotted layer is the look. */
const unstyled: CSSProperties = {
  position: "relative",
  margin: 0,
  padding: 0,
  border: "none",
  background: "transparent",
  color: "inherit",
  font: "inherit",
};

/**
 * Lays the slotted layer out in the button's box, centred, as a Force does:
 * a box set to Fit hugs it, and a box with a size of its own keeps that
 * size, a bigger layer overflowing it evenly on every side.
 */
const centred: CSSProperties = {
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  overflow: "visible",
};

/** Holds the layer at its own size, never squeezed, stretched or clipped. */
const layerStyle: CSSProperties = { flex: "none", overflow: "visible" };

addPropertyControls<Partial<Props>>(Tilt, {
  off: { type: ControlType.Slot, title: "Off", maxCount: 1 },
  on: { type: ControlType.Slot, title: "On", maxCount: 1 },
  unavailable: { type: ControlType.Slot, title: "Unavailable", maxCount: 1 },
  label: {
    type: ControlType.String,
    title: "Label",
    defaultValue: defaults.label,
    description: "The button's name, for screen readers.",
  },
});
