// An Emitter: a box that makes its own particles, plain circles in a range of
// sizes and a set of colours. It sits in a World's Stage, is connected as the
// Stage itself, or joins a World by name. The emitting is the React layer's;
// this adds the property controls.
//
// On the canvas the World is still, and every particle shows where it
// starts, whatever Mount says, so the sizes and colours can be seen.
//
// Its Sounds are shared by every particle it makes, each of which plays them
// as a layer of its own: its own cooldown, and one sound per file per
// Collision.

import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer";
import { Emitter as PhysicsEmitter } from "decaf-physics/react";
import type { CSSProperties } from "react";
import {
  emittedOptions,
  massModeControl,
  particleControls,
  particleDefaults,
  type ParticleSettings,
} from "./shared.js";
import {
  layerSounds,
  soundsControl,
  useSoundSettings,
  type WithSounds,
} from "./sound.js";

// The Circle and Size settings are never shown: each particle's circle is the
// one drawn.
type Props = ParticleSettings &
  WithSounds & {
    count: number;
    /** The smallest particle's width, edge to edge. */
    minSize: number;
    /** The largest particle's width, edge to edge. */
    maxSize: number;
    colors: string[];
    seed: number;
    start: "center" | "random";
    mount: "all" | "overTime";
    /** In seconds. */
    duration: number;
    /** A World to join by name, for an Emitter placed outside any World. */
    world: string;
    style?: CSSProperties;
  };

const defaults = {
  count: 30,
  minSize: 10,
  maxSize: 40,
  // Mid-tones that show on light and dark backgrounds alike.
  colors: ["#FF6B4A", "#3D8BFF", "#FFC233"],
  seed: 1,
  start: "center",
  mount: "all",
  duration: 3,
  world: "",
  sounds: {},
  ...particleDefaults,
  // Bigger particles push smaller ones aside unless told otherwise.
  massMode: "size",
} satisfies Omit<Props, "style">;

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 * @framerIntrinsicWidth 300
 * @framerIntrinsicHeight 300
 */
export default function Emitter({
  count = defaults.count,
  minSize = defaults.minSize,
  maxSize = defaults.maxSize,
  colors = defaults.colors,
  seed = defaults.seed,
  start = defaults.start,
  mount = defaults.mount,
  duration = defaults.duration,
  world = defaults.world,
  massMode = defaults.massMode,
  sounds = defaults.sounds,
  style,
  ...settings
}: Partial<Props>) {
  const isStatic = useIsStaticRenderer();
  // Read when a particle collides or bounces, so a changed sound remakes no
  // particle. Each particle's element is the layer that plays.
  const playing = layerSounds(useSoundSettings(sounds, !isStatic));

  return (
    <PhysicsEmitter
      {...emittedOptions({ ...settings, massMode })}
      count={count}
      minSize={minSize}
      maxSize={maxSize}
      colors={colors}
      seed={seed}
      start={start}
      // The canvas shows every particle where it starts.
      mount={isStatic ? "all" : mount}
      duration={duration}
      world={world.trim() || undefined}
      onCollide={playing.onCollide}
      onBounce={playing.onBounce}
      style={style}
    />
  );
}

addPropertyControls<Partial<Props>>(Emitter, {
  count: {
    type: ControlType.Number,
    title: "Count",
    defaultValue: defaults.count,
    min: 1,
    max: 200,
    step: 1,
    displayStepper: true,
  },
  minSize: {
    type: ControlType.Number,
    title: "Min Size",
    defaultValue: defaults.minSize,
    min: 1,
    max: 200,
    step: 1,
    unit: "px",
  },
  maxSize: {
    type: ControlType.Number,
    title: "Max Size",
    defaultValue: defaults.maxSize,
    min: 1,
    max: 200,
    step: 1,
    unit: "px",
    description: "Each particle's width, picked evenly between the two.",
  },
  colors: {
    type: ControlType.Array,
    title: "Colors",
    control: { type: ControlType.Color },
    defaultValue: defaults.colors,
  },
  seed: {
    type: ControlType.Number,
    title: "Seed",
    defaultValue: defaults.seed,
    min: 1,
    max: 9999,
    step: 1,
    displayStepper: true,
    description: "Change it for a new arrangement.",
  },
  start: {
    type: ControlType.Enum,
    title: "Start",
    defaultValue: defaults.start,
    options: ["center", "random"],
    optionTitles: ["Centred", "Random"],
    displaySegmentedControl: true,
  },
  mount: {
    type: ControlType.Enum,
    title: "Mount",
    defaultValue: defaults.mount,
    options: ["all", "overTime"],
    optionTitles: ["All at once", "Over time"],
    displaySegmentedControl: true,
  },
  duration: {
    type: ControlType.Number,
    title: "Duration",
    defaultValue: defaults.duration,
    min: 0.1,
    max: 30,
    step: 0.1,
    unit: "s",
    hidden: (props) => props.mount !== "overTime",
  },
  // The shared particle controls, but for the Circle and its Size.
  massMode: massModeControl(defaults.massMode),
  mass: particleControls.mass,
  density: {
    ...particleControls.density,
    description: "Mass grows with each particle's size.",
  },
  collides: particleControls.collides,
  fixed: particleControls.fixed,
  wander: particleControls.wander,
  tether: {
    ...particleControls.tether,
    description: "Springs back to where it started.",
  },
  stiffness: particleControls.stiffness,
  draggable: particleControls.draggable,
  sounds: soundsControl,
  world: {
    type: ControlType.String,
    title: "World",
    defaultValue: defaults.world,
    placeholder: "Name",
    description: "Only needed outside a World: the name of the World to join.",
  },
});
