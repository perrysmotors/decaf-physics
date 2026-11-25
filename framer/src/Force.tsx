// A Force: pulls the particles of its World towards wherever this layer is,
// or pushes them away. It reads its own position on screen every frame, so
// anything that moves it moves the pull: Framer's Drag effect, a loop effect
// on a frame around it, or a custom cursor it sits in. It is never a particle
// itself.
//
// On the canvas nothing moves, and a faint circle shows how far it reaches.

import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer";
import { Attractor } from "decaf-physics/react";
import type { CSSProperties } from "react";
import { guideStyle } from "./shared.js";

type Props = {
  /** The pull or push at the centre, in px/s². */
  strength: number;
  /** How far it reaches from the layer's centre, in px. */
  radius: number;
  mode: "attract" | "repel";
  /** A World to pull in by name, for a Force placed outside any World. */
  world: string;
  style?: CSSProperties;
};

const defaults = {
  strength: 2000,
  radius: 200,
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
  radius = defaults.radius,
  mode = defaults.mode,
  world = defaults.world,
  style,
}: Partial<Props>) {
  const isStatic = useIsStaticRenderer();

  return (
    <Attractor
      strength={mode === "repel" ? -strength : strength}
      radius={radius}
      world={world.trim() || undefined}
      style={{ position: "relative", ...style }}
    >
      {isStatic && <Guide radius={radius} />}
    </Attractor>
  );
}

/** A faint circle round the layer's centre, as far as the Force reaches. */
function Guide({ radius }: { radius: number }) {
  return (
    <>
      <div
        style={{
          ...guideStyle,
          left: `calc(50% - ${radius}px)`,
          top: `calc(50% - ${radius}px)`,
          width: radius * 2,
          height: radius * 2,
        }}
      />
      <div style={{ ...guideStyle, inset: 0 }} />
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
    description: "Strongest at the centre, fading to nothing at the edge.",
  },
  radius: {
    type: ControlType.Number,
    title: "Reach",
    defaultValue: defaults.radius,
    min: 10,
    max: 1000,
    step: 10,
    unit: "px",
  },
  world: {
    type: ControlType.String,
    title: "World",
    defaultValue: defaults.world,
    placeholder: "Name",
    description: "Only needed outside a World: the name of the World to pull.",
  },
});
