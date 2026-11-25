// A Particle: one connected layer, with settings of its own. The layer is
// rendered inside a wrapper that hugs it, and the wrapper is what moves, so
// the layer's own links, hover states and effects keep working.
//
// On the canvas the World it sits in is still, so nothing moves here; the
// World draws this particle's collision circle with the others.

import { addPropertyControls, ControlType } from "framer";
import { Particle as PhysicsParticle } from "decaf-physics/react";
import type { CSSProperties, ReactNode } from "react";
import {
  attachOptions,
  particleControls,
  type ParticleSettings,
} from "./shared.js";

type Props = ParticleSettings & {
  /** The connected layer. */
  layer?: ReactNode;
  /** A World to join by name, for a Particle placed outside any World. */
  world: string;
  onCollide?: () => void;
  style?: CSSProperties;
};

/**
 * @framerSupportedLayoutWidth auto
 * @framerSupportedLayoutHeight auto
 */
export default function Particle({
  layer,
  world = "",
  onCollide,
  style,
  ...settings
}: Partial<Props>) {
  return (
    <PhysicsParticle
      {...attachOptions(settings)}
      world={world.trim() || undefined}
      onCollide={onCollide}
      style={style}
    >
      {layer}
    </PhysicsParticle>
  );
}

addPropertyControls<Partial<Props>>(Particle, {
  layer: {
    type: ControlType.Slot,
    title: "Layer",
    maxCount: 1,
  },
  ...particleControls,
  world: {
    type: ControlType.String,
    title: "World",
    defaultValue: "",
    placeholder: "Name",
    description: "Only needed outside a World: the name of the World to join.",
  },
  onCollide: {
    type: ControlType.EventHandler,
    title: "On Collide",
  },
});
