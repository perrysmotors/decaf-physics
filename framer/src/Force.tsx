// A Force: pulls the particles of its World towards wherever this layer is,
// or pushes them away. It reads its own position on screen every frame, so
// anything that moves it moves the pull: Framer's Drag effect, a loop effect
// on a frame around it, or a custom cursor it sits in. It is never a particle
// itself.
//
// On the canvas nothing moves, and a faint circle shows how far it reaches,
// unless its Reach is Unlimited.

import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer";
import { Attractor } from "decaf-physics/react";
import type { CSSProperties } from "react";
import { guideStyle } from "./shared.js";

type Props = {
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
} satisfies Omit<Props, "style">;

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 * @framerIntrinsicWidth 20
 * @framerIntrinsicHeight 20
 */
export default function Force({
  strength = defaults.strength,
  reach = defaults.reach,
  distance = defaults.distance,
  mode = defaults.mode,
  world = defaults.world,
  style,
}: Partial<Props>) {
  const isStatic = useIsStaticRenderer();
  const unlimited = reach === "unlimited";

  return (
    <Attractor
      strength={mode === "repel" ? -strength : strength}
      reach={unlimited ? Infinity : distance}
      world={world.trim() || undefined}
      style={{ position: "relative", ...style }}
    >
      {isStatic && <Guide distance={unlimited ? undefined : distance} />}
    </Attractor>
  );
}

/**
 * A small circle filling the layer's box, and a faint one round its centre as
 * far as the Force reaches. An unlimited Reach has no edge to draw, so it
 * gets only the small one.
 */
function Guide({ distance }: { distance: number | undefined }) {
  return (
    <>
      {distance !== undefined && (
        <div
          data-decaf-guide=""
          style={{
            ...guideStyle,
            left: `calc(50% - ${distance}px)`,
            top: `calc(50% - ${distance}px)`,
            width: distance * 2,
            height: distance * 2,
          }}
        />
      )}
      <div data-decaf-guide="" style={{ ...guideStyle, inset: 0 }} />
    </>
  );
}

addPropertyControls<Partial<Props>>(Force, {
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
    max: 20000,
    step: 100,
    description:
      "Strongest at the centre, fading to nothing at the edge of its Reach, unless Reach is Unlimited.",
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
