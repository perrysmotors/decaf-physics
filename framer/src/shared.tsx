// What the Framer components have in common: the particle settings a
// Particle has as its own and a World gives to the layers it adopts, and the
// look of the guides drawn on the canvas.

import { ControlType, type ObjectPropertyControlDescription } from "framer";
import type { CSSProperties } from "react";

/** A particle's settings as the property panel holds them. */
export type ParticleSettings = {
  massMode: "set" | "size";
  mass: number;
  density: number;
  sizeMode: "auto" | "manual";
  /** The circle's width, edge to edge, used when `sizeMode` is `"manual"`. */
  size: number;
  collides: boolean;
  fixed: boolean;
  wander: number;
  tether: boolean;
  stiffness: number;
  draggable: boolean;
};

export const particleDefaults: ParticleSettings = {
  // Set, so projects made before By size keep their mass.
  massMode: "set",
  mass: 1,
  density: 1,
  sizeMode: "auto",
  size: 80,
  collides: true,
  fixed: false,
  wander: 0,
  tether: false,
  stiffness: 2,
  draggable: false,
};

/** The options a particle is attached with, in the React layer's terms. */
export function attachOptions(settings: Partial<ParticleSettings>) {
  const { sizeMode, size } = { ...particleDefaults, ...settings };
  return {
    ...emittedOptions(settings),
    // Size is the circle's width; the React layer takes a radius.
    radius: sizeMode === "manual" ? size / 2 : undefined,
  };
}

/**
 * The options an Emitter gives each particle it makes, in the React layer's
 * terms: all a particle's, but for its radius, which is the circle drawn.
 */
export function emittedOptions(settings: Partial<ParticleSettings>) {
  const {
    massMode,
    mass,
    density,
    collides,
    fixed,
    wander,
    tether,
    stiffness,
    draggable,
  } = { ...particleDefaults, ...settings };
  return {
    // Both are kept, but only the one the mode picks is sent.
    ...(massMode === "size" ? { density } : { mass }),
    collides,
    fixed,
    wander,
    tether: tether ? stiffness : 0,
    draggable,
  };
}

/** The Mass control, Set or By size, starting at `defaultValue`. */
export function massModeControl(
  defaultValue: ParticleSettings["massMode"],
): ObjectPropertyControlDescription<Partial<ParticleSettings>> {
  return {
    type: ControlType.Enum,
    title: "Mass",
    defaultValue,
    options: ["set", "size"],
    optionTitles: ["Set", "By size"],
    displaySegmentedControl: true,
    hidden: (props) => props.fixed === true,
  };
}

/**
 * The property controls for a particle's settings. `hidden` functions are
 * given the values of the controls they sit beside: the component's props
 * for a Particle, the object's values inside a World's Particles object.
 */
export const particleControls: {
  // The kinds of control that can also sit inside an object control.
  [K in keyof ParticleSettings]: ObjectPropertyControlDescription<
    Partial<ParticleSettings>
  >;
} = {
  massMode: massModeControl(particleDefaults.massMode),
  mass: {
    type: ControlType.Number,
    title: "Mass",
    defaultValue: particleDefaults.mass,
    min: 0.1,
    max: 10,
    step: 0.1,
    description: "A heavier particle pushes lighter ones aside.",
    hidden: (props) => props.fixed === true || props.massMode === "size",
  },
  density: {
    type: ControlType.Number,
    title: "Density",
    defaultValue: particleDefaults.density,
    min: 0.1,
    max: 10,
    step: 0.1,
    description: "Mass grows with the layer's size.",
    hidden: (props) => props.fixed === true || props.massMode !== "size",
  },
  sizeMode: {
    type: ControlType.Enum,
    title: "Circle",
    defaultValue: particleDefaults.sizeMode,
    options: ["auto", "manual"],
    optionTitles: ["Auto", "Manual"],
    displaySegmentedControl: true,
    description:
      "Layers collide as circles. Auto fits the layer's longer side.",
  },
  size: {
    type: ControlType.Number,
    title: "Size",
    defaultValue: particleDefaults.size,
    min: 2,
    max: 1000,
    step: 1,
    unit: "px",
    description: "The circle's width, edge to edge.",
    hidden: (props) => props.sizeMode !== "manual",
  },
  collides: {
    type: ControlType.Boolean,
    title: "Collides",
    defaultValue: particleDefaults.collides,
  },
  fixed: {
    type: ControlType.Boolean,
    title: "Fixed",
    defaultValue: particleDefaults.fixed,
    description: "Never moves, but others still bump into it.",
  },
  wander: {
    type: ControlType.Number,
    title: "Wander",
    defaultValue: particleDefaults.wander,
    min: 0,
    max: 3000,
    step: 50,
    description: "Drifts about by itself. Zero is off.",
    hidden: (props) => props.fixed === true,
  },
  tether: {
    type: ControlType.Boolean,
    title: "Tether",
    defaultValue: particleDefaults.tether,
    description: "Springs back to where you placed it.",
    hidden: (props) => props.fixed === true,
  },
  stiffness: {
    type: ControlType.Number,
    title: "Stiffness",
    defaultValue: particleDefaults.stiffness,
    min: 0.1,
    max: 6,
    step: 0.1,
    description: "Bounces per second.",
    hidden: (props) => props.fixed === true || props.tether !== true,
  },
  draggable: {
    type: ControlType.Boolean,
    title: "Draggable",
    defaultValue: particleDefaults.draggable,
    description: "Visitors can pick it up and throw it.",
  },
};

/** The look of a guide drawn on the canvas: faint, and never in the way. */
export const guideStyle: CSSProperties = {
  position: "absolute",
  boxSizing: "border-box",
  borderRadius: "50%",
  border: "1px dashed rgba(0, 153, 255, 0.6)",
  background: "rgba(0, 153, 255, 0.06)",
  pointerEvents: "none",
};

/**
 * The look of a particle's collision circle: dashed, or dotted for one that
 * does not collide, whose circle still keeps it inside the World's edges.
 */
export function collisionGuideStyle(collides: boolean): CSSProperties {
  // Always set, never left out: React removing `borderStyle` would clear the
  // style the `border` shorthand gave, and the circle would vanish.
  return { ...guideStyle, borderStyle: collides ? "dashed" : "dotted" };
}
