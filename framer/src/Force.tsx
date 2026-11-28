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
  reach: number;
  mode: "attract" | "repel";
  /** A World to pull in by name, for a Force placed outside any World. */
  world: string;
  style?: CSSProperties;
};

const defaults = {
  strength: 2000,
  reach: 200,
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
  mode = defaults.mode,
  world = defaults.world,
  style,
}: Partial<Props>) {
  const isStatic = useIsStaticRenderer();

  return (
    <Attractor
      strength={mode === "repel" ? -strength : strength}
      reach={reach}
      world={world.trim() || undefined}
      style={{ position: "relative", ...style }}
    >
      {isStatic && <Guide reach={reach} />}
    </Attractor>
  );
}

/** A faint circle round the layer's centre, as far as the Force reaches. */
function Guide({ reach }: { reach: number }) {
  return (
    <>
      <div
        style={{
          ...guideStyle,
          left: `calc(50% - ${reach}px)`,
          top: `calc(50% - ${reach}px)`,
          width: reach * 2,
          height: reach * 2,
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
  reach: {
    type: ControlType.Number,
    title: "Reach",
    defaultValue: defaults.reach,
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
