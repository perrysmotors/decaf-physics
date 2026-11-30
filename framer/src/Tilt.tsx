// A Tilt button: turns Tilt on or off for the whole site, so every World set
// to follow Tilt takes its gravity from the phone's lean. Tilt stays on as
// the visitor moves from page to page.
//
// It shows whichever of its Off, On and Unavailable slots matches Tilt's
// state, and an empty slot draws nothing, so with Unavailable left empty the
// button is gone where Tilt cannot work, as on a desktop. With every slot
// empty it is a transparent button filling its box, to catch taps inside a
// switch the designer builds.
//
// On the canvas, Tilt is Unavailable on a desktop, so its Preview picks the
// state shown instead, and an empty slot there shows a faint dashed box with
// the state's name, so the button can still be found and selected. Preview
// and the box are the canvas's alone.

import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer";
import { useTilt } from "decaf-physics/react";
import {
  Children,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { guideStyle } from "./shared.js";

// Derived, not imported: the bundle Framer is given carries no types.
type TiltState = ReturnType<typeof useTilt>["state"];

type Props = {
  off?: ReactNode;
  on?: ReactNode;
  unavailable?: ReactNode;
  /** The button's name, read out by screen readers. */
  label: string;
  /** The state the canvas shows, whatever Tilt's own. */
  preview: TiltState;
  onTurnOn?: () => void;
  onTurnOff?: () => void;
  onUnavailable?: () => void;
  style?: CSSProperties;
};

const defaults = {
  label: "Tilt gravity",
  preview: "off",
} satisfies Pick<Props, "label" | "preview">;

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
  preview = defaults.preview,
  onTurnOn,
  onTurnOff,
  onUnavailable,
  style,
}: Partial<Props>) {
  const { state, restoring, toggle } = useTilt();
  const isStatic = useIsStaticRenderer();
  const shown = isStatic ? preview : state;

  // The event for Tilt's state fires on mount and on every change, whichever
  // Tilt button made it, so a switch built round this one ends up in the
  // right variant and never disagrees with another. Framer shows the switch's
  // default variant first, so it may animate into the right one. After a reload, Tilt
  // reads Off while it waits to see whether it comes back on, so the mount
  // event waits too, and fires once, for whichever it settles on. Kept in a
  // ref, so a re-render with new handlers fires nothing.
  const events = { on: onTurnOn, off: onTurnOff, unavailable: onUnavailable };
  const latest = useRef(events);
  latest.current = events;
  useEffect(() => {
    if (!restoring) latest.current[state]?.();
  }, [state, restoring]);

  const slot = { off, on, unavailable }[shown];
  // An unconnected Slot may arrive as an empty list rather than nothing.
  const hasLayer = Children.count(slot) > 0;

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={shown === "on"}
      // Unavailable is for good: a tap could not change it, and an invisible
      // button that does nothing should not be reached from the keyboard.
      disabled={shown === "unavailable"}
      onClick={toggle}
      style={{
        ...unstyled,
        cursor: shown === "unavailable" ? "default" : "pointer",
        ...style,
        ...(hasLayer && centred),
      }}
    >
      {hasLayer && <div style={layerStyle}>{slot}</div>}
      {isStatic && !hasLayer && <Guide state={shown} />}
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
  // A phone's browser flashes a grey box over a tapped button.
  WebkitTapHighlightColor: "transparent",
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

/** Tilt's states, as the Preview control and the guide name them. */
const names: Record<TiltState, string> = {
  off: "Off",
  on: "On",
  unavailable: "Unavailable",
};
const states = Object.keys(names) as TiltState[];

/**
 * A faint dashed box filling the button, with the previewed state's name, in
 * the look of the collision and reach circles.
 */
function Guide({ state }: { state: TiltState }) {
  return (
    <div
      data-decaf-guide=""
      style={{
        ...guideStyle,
        inset: 0,
        borderRadius: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        font: "10px/1.2 sans-serif",
        color: "rgba(0, 153, 255, 0.9)",
      }}
    >
      {names[state]}
    </div>
  );
}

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
  preview: {
    type: ControlType.Enum,
    title: "Preview",
    defaultValue: defaults.preview,
    options: states,
    optionTitles: states.map((state) => names[state]),
    description: "The state the canvas shows. Never seen by visitors.",
  },
  onTurnOn: { type: ControlType.EventHandler, title: "On Turn On" },
  onTurnOff: { type: ControlType.EventHandler, title: "On Turn Off" },
  onUnavailable: { type: ControlType.EventHandler, title: "On Unavailable" },
});
