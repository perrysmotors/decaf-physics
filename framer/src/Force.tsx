// A Force: pulls the particles of its World towards wherever this layer is,
// or pushes them away. It reads its own position on screen every frame, so
// anything that moves it moves the pull: Framer's Drag effect, a loop effect
// on a frame around it, or a custom cursor it sits in. It is never a particle
// itself.
//
// It is invisible unless a layer is connected. The layer is drawn at its own
// size, centred on the Force's box, and never clipped. Set to Fit, the box
// takes the layer's size; set to a size of its own, a bigger layer overflows
// it evenly, and the box the pull is measured from stays the Force's own.
//
// On the canvas nothing moves, and a faint circle shows how far it reaches,
// unless its Reach is Unlimited.

import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer";
import { Attractor } from "decaf-physics/react";
import { Children, type CSSProperties, type ReactNode } from "react";
import { guideStyle } from "./shared.js";

type Props = {
  /** An optional layer to show, centred on the Force. */
  layer?: ReactNode;
  /** The pull or push at the centre, in px/s². */
  strength: number;
  /** Whether the pull stops at Distance, or reaches every particle in its World. */
  reach: "limited" | "unlimited";
  /** How far it reaches from the layer's centre, in px, when Reach is Limited. */
  distance: number;
  mode: "attract" | "repel";
  /** A World to pull in by name, for a Force placed outside any World. */
  world: string;
  style?: CSSProperties;
};

const defaults = {
  strength: 2000,
  reach: "limited",
  distance: 200,
  mode: "attract",
  world: "",
} satisfies Omit<Props, "layer" | "style">;

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 * @framerIntrinsicWidth 20
 * @framerIntrinsicHeight 20
 */
export default function Force({
  layer,
  strength = defaults.strength,
  reach = defaults.reach,
  distance = defaults.distance,
  mode = defaults.mode,
  world = defaults.world,
  style,
}: Partial<Props>) {
  const isStatic = useIsStaticRenderer();
  const attractorReach = reach === "unlimited" ? Infinity : distance;
  // An unconnected Slot may arrive as an empty list rather than nothing.
  const hasLayer = Children.count(layer) > 0;

  return (
    <Attractor
      strength={mode === "repel" ? -strength : strength}
      reach={attractorReach}
      world={world.trim() || undefined}
      // Overflow is set, not left to the default, so a layer bigger than the
      // box always shows; after `style`, so nothing passed in can clip it.
      style={{
        position: "relative",
        ...style,
        ...(hasLayer && centred),
      }}
    >
      {hasLayer && <div style={layerStyle}>{layer}</div>}
      {/* After the layer, so drawn above it. */}
      {isStatic && <Guide reach={attractorReach} />}
    </Attractor>
  );
}

/**
 * Lays the layer out in the Force's box, centred. A box set to Fit hugs it;
 * a box with a size of its own keeps that size, and flex centring lets a
 * bigger layer overflow it evenly on every side.
 */
const centred: CSSProperties = {
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  overflow: "visible",
};

/**
 * Holds the layer at its own size: never squeezed to a smaller box, nor
 * stretched to a bigger one. Its overflow is set for the same reason as the
 * Force's.
 */
const layerStyle: CSSProperties = { flex: "none", overflow: "visible" };

/**
 * A small circle filling the layer's box, and a faint one round its centre as
 * far as the Force reaches. An unlimited Reach has no edge to draw, so it
 * gets only the small one.
 */
function Guide({ reach }: { reach: number }) {
  return (
    <>
      {Number.isFinite(reach) && (
        <div
          data-decaf-guide=""
          style={{
            ...guideStyle,
            left: `calc(50% - ${reach}px)`,
            top: `calc(50% - ${reach}px)`,
            width: reach * 2,
            height: reach * 2,
          }}
        />
      )}
      <div data-decaf-guide="" style={{ ...guideStyle, inset: 0 }} />
    </>
  );
}

addPropertyControls<Partial<Props>>(Force, {
  layer: {
    type: ControlType.Slot,
    title: "Layer",
    maxCount: 1,
  },
  mode: {
    type: ControlType.Enum,
    title: "Mode",
    defaultValue: defaults.mode,
    options: ["attract", "repel"],
    optionTitles: ["Attract", "Repel"],
    displaySegmentedControl: true,
  },
  strength: {
    type: ControlType.Number,
    title: "Strength",
    defaultValue: defaults.strength,
    min: 0,
    max: 50000,
    step: 500,
    description:
      "Limited: strongest at the centre, fading to nothing at Distance. Unlimited: this strong everywhere.",
  },
  reach: {
    type: ControlType.Enum,
    title: "Reach",
    defaultValue: defaults.reach,
    options: ["limited", "unlimited"],
    optionTitles: ["Limited", "Unlimited"],
    displaySegmentedControl: true,
  },
  distance: {
    type: ControlType.Number,
    title: "Distance",
    defaultValue: defaults.distance,
    min: 10,
    max: 1000,
    step: 10,
    unit: "px",
    hidden: (props) => props.reach === "unlimited",
  },
  world: {
    type: ControlType.String,
    title: "World",
    defaultValue: defaults.world,
    placeholder: "Name",
    description: "Only needed outside a World: the name of the World to pull.",
  },
});
