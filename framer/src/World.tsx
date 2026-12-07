// A World: one simulation, in the box the designer draws. One connected
// frame, the Stage, fills it and lays out its layers; with Adopt layers on,
// each of the Stage's direct children becomes a particle.
//
// On the canvas the World is still: layers sit where the Stage lays them out,
// and a faint circle shows each adopted layer's collision radius. A Particle
// draws its own.

import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer";
import { adoptChildren, World as PhysicsWorld } from "decaf-physics/react";
import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import {
  attachOptions,
  collisionGuideStyle,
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

type Props = {
  /** The connected frame. */
  stage?: ReactNode;
  drag: number;
  /** Gravity's strength, in px/s². */
  gravity: number;
  /** Which way gravity pulls, in degrees clockwise from up. */
  direction: number;
  /** Whether gravity comes from the phone's lean while Tilt is on. */
  tilt: "ignore" | "follow";
  /** Gravity when the phone stands upright, in px/s², while following Tilt. */
  tiltStrength: number;
  edges: "none" | "bounce" | "wrap";
  collisions: boolean;
  pointer: "none" | "attract" | "repel";
  pointerStrength: number;
  pointerReach: number;
  startInView: boolean;
  adopt: boolean;
  /** The settings every adopted layer gets. */
  particles: Partial<ParticleSettings & WithSounds>;
  name: string;
  /** What screen readers call the World, which they read as one image. */
  label: string;
  onSettle?: () => void;
  onWake?: () => void;
  style?: CSSProperties;
};

const defaults = {
  drag: 1,
  gravity: 0,
  direction: 180,
  tilt: "ignore",
  tiltStrength: 1000,
  edges: "bounce",
  collisions: true,
  pointer: "none",
  pointerStrength: 2000,
  pointerReach: 150,
  startInView: false,
  adopt: true,
  particles: particleDefaults,
  name: "",
  label: "",
} satisfies Omit<Props, "stage" | "onSettle" | "onWake" | "style">;

// The type is not imported: the bundled file Framer gets carries none.
type Adoption = ReturnType<typeof adoptChildren>;

const FILL: CSSProperties = { position: "absolute", inset: 0 };

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 * @framerIntrinsicWidth 600
 * @framerIntrinsicHeight 400
 */
export default function World({
  stage,
  drag = defaults.drag,
  gravity = defaults.gravity,
  direction = defaults.direction,
  tilt = defaults.tilt,
  tiltStrength = defaults.tiltStrength,
  edges = defaults.edges,
  collisions = defaults.collisions,
  pointer = defaults.pointer,
  pointerStrength = defaults.pointerStrength,
  pointerReach = defaults.pointerReach,
  startInView = defaults.startInView,
  adopt = defaults.adopt,
  particles = defaults.particles,
  name = defaults.name,
  label = defaults.label,
  onSettle,
  onWake,
  style,
}: Partial<Props>) {
  const isStatic = useIsStaticRenderer();
  const host = useRef<HTMLDivElement>(null);
  const angle = (direction * Math.PI) / 180;

  // Changed particle settings update the adopted layers in place, where they
  // are; only turning Adopt layers off and on adopts them afresh.
  const adopting = JSON.stringify(attachOptions(particles));
  const options = useRef(adopting);
  const adoption = useRef<Adoption>(null);
  useEffect(() => {
    options.current = adopting;
    adoption.current?.update(withSounds(JSON.parse(adopting)));
  }, [adopting]);

  // The adopted layers' sounds. They are kept out of the options above, so
  // changing one changes no layer: the callbacks read the latest when a
  // layer collides or bounces.
  const playing = layerSounds(
    useSoundSettings(particles.sounds ?? {}, !isStatic && adopt),
  );

  /**
   * The adopting options, with callbacks that play each layer's sound. They
   * are added after `JSON.parse`, which would strip them. The layer is the
   * element adopted, the same one every time it collides or bounces.
   */
  function withSounds(parsed: object) {
    return {
      ...parsed,
      onCollide: playing.onCollide,
      onBounce: playing.onBounce,
    };
  }

  // Adopts the Stage's children, and the children of whichever frame is
  // connected next. The Stage is the host's only element child.
  useEffect(() => {
    const element = host.current;
    if (!element || !adopt) return;
    let stageElement: Element | null = null;
    function follow() {
      const next = element!.firstElementChild;
      if (next === stageElement) return;
      adoption.current?.();
      adoption.current = null;
      stageElement = next;
      if (next instanceof HTMLElement) {
        adoption.current = adoptChildren(
          next,
          withSounds(JSON.parse(options.current)),
        );
      }
    }
    follow();
    const observer = new MutationObserver(follow);
    observer.observe(element, { childList: true });
    return () => {
      observer.disconnect();
      adoption.current?.();
      adoption.current = null;
    };
  }, [adopt]);

  const connected = fillWith(stage);
  const spokenLabel = label.trim() || undefined;

  return (
    <PhysicsWorld
      still={isStatic}
      drag={drag}
      gravity={{
        x: round(Math.sin(angle) * gravity),
        y: round(-Math.cos(angle) * gravity),
      }}
      tilt={tilt === "follow" ? tiltStrength : undefined}
      edges={edges}
      collisions={collisions}
      pointer={pointer}
      pointerStrength={pointerStrength}
      pointerReach={pointerReach}
      startInView={startInView}
      name={name.trim() || undefined}
      role={spokenLabel && "img"}
      aria-label={spokenLabel}
      onSettle={onSettle}
      onWake={onWake}
      style={{ position: "relative", ...style }}
    >
      <div ref={host} style={FILL}>
        {connected}
      </div>
      {isStatic && <Guides adoption={adoption} />}
      {isStatic && !connected && <Empty />}
    </PhysicsWorld>
  );
}

/** The connected frame, made to fill the World, which is its bounds. */
function fillWith(stage: ReactNode): ReactNode {
  const [first] = Children.toArray(stage);
  if (!isValidElement(first)) return null;
  const frame = first as ReactElement<{ style?: CSSProperties }>;
  return cloneElement(frame, {
    style: { ...frame.props.style, width: "100%", height: "100%" },
  });
}

// Rounded, so gravity pointing straight down has no sideways crumb.
function round(value: number) {
  return Math.round(value * 1000) / 1000;
}

type Circle = { x: number; y: number; radius: number; collides: boolean };

/**
 * Faint circles showing the collision radius of each layer the World adopts,
 * read from the still World; a Particle draws its own. They are looked at a
 * few times a second, since layers can change size as the designer works.
 */
function Guides({ adoption }: { adoption: RefObject<Adoption | null> }) {
  const [circles, setCircles] = useState<Circle[]>([]);

  useEffect(() => {
    function look() {
      // The World measures in its own pixels, whatever the canvas zoom, so
      // its numbers are drawn as they are.
      const next = (adoption.current?.particles ?? [])
        .filter((particle) => particle.radius > 0)
        .map(({ x, y, radius, collides }) => ({ x, y, radius, collides }));
      setCircles((last) =>
        JSON.stringify(last) === JSON.stringify(next) ? last : next,
      );
    }
    look();
    const timer = setInterval(look, 250);
    return () => clearInterval(timer);
  }, [adoption]);

  return circles.map(({ x, y, radius, collides }, index) => (
    <div
      key={index}
      data-decaf-guide=""
      style={{
        ...collisionGuideStyle(collides),
        left: x - radius,
        top: y - radius,
        width: radius * 2,
        height: radius * 2,
      }}
    />
  ));
}

/** What the canvas shows before a Stage is connected. */
function Empty() {
  return (
    <div
      style={{
        ...FILL,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        textAlign: "center",
        font: "12px/1.5 sans-serif",
        color: "rgba(0, 153, 255, 0.9)",
        background: "rgba(0, 153, 255, 0.06)",
        border: "1px dashed rgba(0, 153, 255, 0.6)",
        boxSizing: "border-box",
      }}
    >
      Connect a frame as the Stage. Its layers become particles.
    </div>
  );
}

addPropertyControls<Partial<Props>>(World, {
  stage: {
    type: ControlType.Slot,
    title: "Stage",
    maxCount: 1,
  },
  drag: {
    type: ControlType.Number,
    title: "Drag",
    defaultValue: defaults.drag,
    min: 0,
    max: 10,
    step: 0.1,
    description: "How quickly things slow down.",
  },
  gravity: {
    type: ControlType.Number,
    title: "Gravity",
    defaultValue: defaults.gravity,
    min: 0,
    max: 5000,
    step: 50,
  },
  direction: {
    type: ControlType.Number,
    title: "Direction",
    defaultValue: defaults.direction,
    min: 0,
    max: 360,
    step: 1,
    unit: "°",
    description: "180° is down.",
    hidden: (props) => !props.gravity,
  },
  tilt: {
    type: ControlType.Enum,
    title: "Tilt",
    defaultValue: defaults.tilt,
    options: ["ignore", "follow"],
    optionTitles: ["Ignore", "Follow"],
    displaySegmentedControl: true,
    description:
      "Follow: while Tilt is on, the phone's lean sets gravity. Gravity applies while Tilt is off.",
  },
  tiltStrength: {
    type: ControlType.Number,
    title: "Tilt Strength",
    defaultValue: defaults.tiltStrength,
    min: -5000,
    max: 5000,
    step: 50,
    description:
      "Gravity when the phone stands upright. Negative makes things rise, like bubbles.",
    hidden: (props) => props.tilt !== "follow",
  },
  edges: {
    type: ControlType.Enum,
    title: "Edges",
    defaultValue: defaults.edges,
    options: ["none", "bounce", "wrap"],
    optionTitles: ["None", "Bounce", "Wrap"],
    displaySegmentedControl: true,
  },
  collisions: {
    type: ControlType.Boolean,
    title: "Collisions",
    defaultValue: defaults.collisions,
  },
  pointer: {
    type: ControlType.Enum,
    title: "Pointer",
    defaultValue: defaults.pointer,
    options: ["none", "attract", "repel"],
    optionTitles: ["None", "Attract", "Repel"],
    displaySegmentedControl: true,
    description: "Pulls or pushes from the cursor, or a finger on touch.",
  },
  pointerStrength: {
    type: ControlType.Number,
    title: "Strength",
    defaultValue: defaults.pointerStrength,
    min: 0,
    max: 50000,
    step: 500,
    hidden: (props) => props.pointer === "none" || !props.pointer,
  },
  pointerReach: {
    type: ControlType.Number,
    title: "Reach",
    defaultValue: defaults.pointerReach,
    min: 10,
    max: 1000,
    step: 10,
    unit: "px",
    hidden: (props) => props.pointer === "none" || !props.pointer,
  },
  startInView: {
    type: ControlType.Boolean,
    title: "Start in View",
    defaultValue: defaults.startInView,
    description: "Waits until the World is well on screen before moving.",
  },
  adopt: {
    type: ControlType.Boolean,
    title: "Adopt Layers",
    defaultValue: defaults.adopt,
    description:
      "Every layer in the Stage moves. Off, only layers in a Particle move.",
  },
  particles: {
    type: ControlType.Object,
    title: "Layers",
    controls: { ...particleControls, sounds: soundsControl },
    hidden: (props) => props.adopt === false,
  },
  name: {
    type: ControlType.String,
    title: "Name",
    defaultValue: defaults.name,
    placeholder: "Optional",
    description: "Lets a Particle or Force outside the World join it.",
  },
  label: {
    type: ControlType.String,
    title: "Label",
    defaultValue: defaults.label,
    placeholder: "Optional",
    description:
      "Read out as one image by screen readers, hiding the layers inside. Leave empty if the Stage holds links or buttons.",
  },
  onSettle: {
    type: ControlType.EventHandler,
    title: "On Settle",
  },
  onWake: {
    type: ControlType.EventHandler,
    title: "On Wake",
  },
});
