// A Particle: one connected layer, with settings of its own. The layer is
// rendered inside a wrapper that hugs it, and the wrapper is what moves, so
// the layer's own links, hover states and effects keep working.
//
// On the canvas the World it sits in is still, so nothing moves here, and a
// faint circle shows its collision radius. It draws the circle itself, so it
// shows wherever the Particle is: inside a World, or outside one.

import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer";
import { Particle as PhysicsParticle } from "decaf-physics/react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  attachOptions,
  collisionGuideStyle,
  particleControls,
  type ParticleSettings,
} from "./shared.js";
import { soundControls, useSound, type SoundSettings } from "./sound.js";

/**
 * The slowest hit, in px/s, that fires On Bounce. Framer's events carry no
 * speed for a designer to filter on, and a layer settling on the floor bounces
 * many times, ever more gently, a frame or two apart at the end: without a
 * minimum, a variant changed by On Bounce would flicker. See `NOTES.md`.
 */
const MIN_BOUNCE_SPEED = 100;

type Props = ParticleSettings &
  SoundSettings & {
    /** The connected layer. */
    layer?: ReactNode;
    /** A World to join by name, for a Particle placed outside any World. */
    world: string;
    onCollide?: () => void;
    onBounce?: () => void;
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
  onBounce,
  style,
  sound,
  volume,
  edgeSound,
  ...settings
}: Partial<Props>) {
  const isStatic = useIsStaticRenderer();
  const options = attachOptions(settings);
  const playSound = useSound({ sound, volume, edgeSound });

  return (
    <PhysicsParticle
      {...options}
      world={world.trim() || undefined}
      onCollide={(collision) => {
        playSound.onCollide(collision);
        // Framer's events carry no data, so the Collision is not passed on.
        onCollide?.();
      }}
      onBounce={(bounce) => {
        playSound.onBounce(bounce);
        if (bounce.speed >= MIN_BOUNCE_SPEED) onBounce?.();
      }}
      // Positioned on the canvas only, for the circle to centre on; preview
      // and the published site lay the wrapper out as before.
      style={isStatic ? { position: "relative", ...style } : style}
    >
      {layer}
      {isStatic && (
        <Guide radius={options.radius} collides={options.collides} />
      )}
    </PhysicsParticle>
  );
}

/**
 * A faint circle round the centre of the wrapper it sits in, showing the
 * collision radius: `radius`, or when that is left out, half the wrapper's
 * longer side, as attaching measures it. The wrapper is measured in its own
 * pixels, so the canvas zoom makes no difference, and looked at a few times
 * a second, since the layer can change size as the designer works.
 */
function Guide({ radius, collides }: { radius?: number; collides: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [autoRadius, setAutoRadius] = useState(0);

  useEffect(() => {
    if (radius !== undefined) return;
    function look() {
      const wrapper = ref.current?.parentElement;
      if (!wrapper) return;
      setAutoRadius(Math.max(wrapper.offsetWidth, wrapper.offsetHeight) / 2);
    }
    look();
    const timer = setInterval(look, 250);
    return () => clearInterval(timer);
  }, [radius]);

  const shownRadius = radius ?? autoRadius;
  return (
    <div
      ref={ref}
      data-decaf-guide=""
      style={{
        ...collisionGuideStyle(collides),
        left: `calc(50% - ${shownRadius}px)`,
        top: `calc(50% - ${shownRadius}px)`,
        width: shownRadius * 2,
        height: shownRadius * 2,
      }}
    />
  );
}

addPropertyControls<Partial<Props>>(Particle, {
  layer: {
    type: ControlType.Slot,
    title: "Layer",
    maxCount: 1,
  },
  ...particleControls,
  ...soundControls,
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
  onBounce: {
    type: ControlType.EventHandler,
    title: "On Bounce",
  },
});
