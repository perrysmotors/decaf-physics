// A World: one simulation, in the box the designer draws. One connected
// frame, the Stage, fills it and lays out its layers; with Adopt layers on,
// each of the Stage's direct children becomes a particle.
//
// On the canvas the World is still: layers sit where the Stage lays them out,
// and a faint circle shows each particle's collision radius.

import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer";
import {
  adoptChildren,
  getWorld,
  World as PhysicsWorld,
} from "decaf-physics/react";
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
  guideStyle,
  particleControls,
  particleDefaults,
  type ParticleSettings,
} from "./shared.js";

type Props = {
  /** The connected frame. */
  stage?: ReactNode;
  drag: number;
  /** Gravity's strength, in px/s². */
  gravity: number;
  /** Which way gravity pulls, in degrees clockwise from up. */
  direction: number;
  edges: "none" | "bounce" | "wrap";
  collisions: boolean;
  pointer: "none" | "attract" | "repel";
  pointerStrength: number;
  pointerRadius: number;
  startInView: boolean;
  adopt: boolean;
  /** The settings every adopted layer gets. */
  particles: Partial<ParticleSettings>;
  name: string;
  onSettle?: () => void;
  style?: CSSProperties;
};

const defaults = {
  drag: 1,
  gravity: 0,
  direction: 180,
  edges: "bounce",
  collisions: true,
  pointer: "none",
  pointerStrength: 2000,
  pointerRadius: 150,
  startInView: false,
  adopt: true,
  particles: particleDefaults,
  name: "",
} satisfies Omit<Props, "stage" | "onSettle" | "style">;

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
  edges = defaults.edges,
  collisions = defaults.collisions,
  pointer = defaults.pointer,
  pointerStrength = defaults.pointerStrength,
  pointerRadius = defaults.pointerRadius,
  startInView = defaults.startInView,
  adopt = defaults.adopt,
  particles = defaults.particles,
  name = defaults.name,
  onSettle,
  style,
}: Partial<Props>) {
  const isStatic = useIsStaticRenderer();
  const host = useRef<HTMLDivElement>(null);
  const angle = (direction * Math.PI) / 180;

  // Changed particle settings update the adopted layers in place, where they
  // are; only turning Adopt layers off and on adopts them afresh.
  const adopting = JSON.stringify(attachOptions(particles));
  const options = useRef(adopting);
  const adoption = useRef<ReturnType<typeof adoptChildren>>(null);
  useEffect(() => {
    options.current = adopting;
    adoption.current?.update(JSON.parse(adopting));
  }, [adopting]);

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
        adoption.current = adoptChildren(next, JSON.parse(options.current));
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

  return (
    <PhysicsWorld
      still={isStatic}
      drag={drag}
      gravity={{
        x: round(Math.sin(angle) * gravity),
        y: round(-Math.cos(angle) * gravity),
      }}
      edges={edges}
      collisions={collisions}
      pointer={pointer}
      pointerStrength={pointerStrength}
      pointerRadius={pointerRadius}
      startInView={startInView}
      name={name.trim() || undefined}
      onSettle={onSettle}
      style={{ position: "relative", ...style }}
    >
      <div ref={host} style={FILL}>
        {connected}
      </div>
      {isStatic && <Guides host={host} />}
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

type Circle = { x: number; y: number; radius: number };

/**
 * Faint circles showing each particle's collision radius, read from the
 * still World. They are looked at a few times a second, since layers can
 * change size as the designer works.
 */
function Guides({ host }: { host: RefObject<HTMLDivElement | null> }) {
  const [circles, setCircles] = useState<Circle[]>([]);

  useEffect(() => {
    function look() {
      const element = host.current;
      if (!element) return;
      // Measured on screen, where the canvas may be zoomed; drawn in the
      // World's own pixels.
      const scale =
        element.getBoundingClientRect().width / (element.offsetWidth || 1) || 1;
      const next = (getWorld(element)?.particles ?? [])
        .filter((particle) => particle.radius > 0)
        .map((particle) => ({
          x: particle.x / scale,
          y: particle.y / scale,
          radius: particle.radius / scale,
        }));
      setCircles((last) =>
        JSON.stringify(last) === JSON.stringify(next) ? last : next,
      );
    }
    look();
    const timer = setInterval(look, 250);
    return () => clearInterval(timer);
  }, [host]);

  return circles.map(({ x, y, radius }, index) => (
    <div
      key={index}
      style={{
        ...guideStyle,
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
    max: 20000,
    step: 100,
    hidden: (props) => props.pointer === "none" || !props.pointer,
  },
  pointerRadius: {
    type: ControlType.Number,
    title: "Reach",
    defaultValue: defaults.pointerRadius,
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
    controls: particleControls,
    hidden: (props) => props.adopt === false,
  },
  name: {
    type: ControlType.String,
    title: "Name",
    defaultValue: defaults.name,
    placeholder: "Optional",
    description: "Lets a Particle or Force outside the World join it.",
  },
  onSettle: {
    type: ControlType.EventHandler,
    title: "On Settle",
  },
});
