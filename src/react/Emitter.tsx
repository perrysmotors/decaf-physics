// An Emitter: an element that makes its own particles. Each emitted particle
// is a plain circle, attached like any other element, whose Home is where it
// is drawn to start. All the Emitter's random choices come from its seed, so
// the same seed always gives the same circles.

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type RefObject,
} from "react";
import { seededRandom, type Bounce, type Collision } from "decaf-physics";
import {
  attachParticle,
  type AttachOptions,
  type Attachment,
  type MassOptions,
} from "./attach.js";
import { claimToEmit } from "./claims.js";
import { memberOf } from "./registry.js";

/** Where emitted particles start: the box's centre, or anywhere inside it. */
export type EmitterStart = "center" | "random";

/** Whether emitted particles all appear at once, or one after another. */
export type EmitterMount = "all" | "overTime";

export type EmitterOptions = MassOptions & {
  /** How many particles to make. Defaults to 30. */
  count?: number;
  /** The smallest Size, the circle's width edge to edge, in px. Defaults to 10. */
  minSize?: number;
  /** The largest Size, in px. Defaults to 40. */
  maxSize?: number;
  /** Each particle is one of these, at random. None gives a neutral grey. */
  colors?: readonly string[];
  /** Starts the Emitter's random choices: the same seed, the same particles. Defaults to 1. */
  seed?: number;
  /** Where particles start. Defaults to the centre. */
  start?: EmitterStart;
  /** All at once, the default, or one after another across `duration`. */
  mount?: EmitterMount;
  /** How long, in seconds, adding them over time takes. Defaults to 3. */
  duration?: number;
  /** The name of the World to join, used when the Emitter is not inside a World element. */
  world?: string;
  /**
   * Called when an emitted particle starts touching another, with the
   * Collision and its Closing speed, and that particle's element: once per
   * Collision. As `AttachOptions.onCollide`, it is called from the World's
   * loop, outside React.
   */
  onCollide?: (collision: Collision, particle: HTMLElement) => void;
  /**
   * Called when an emitted particle bounces off the World's edge, with the
   * Bounce and that particle's element. As `AttachOptions.onBounce`, it is
   * called from the World's loop, outside React.
   */
  onBounce?: (bounce: Bounce, particle: HTMLElement) => void;
} & Pick<
    AttachOptions,
    "collides" | "fixed" | "wander" | "tether" | "draggable"
  >;

export type EmitterProps = Omit<ComponentPropsWithoutRef<"div">, "children"> &
  EmitterOptions;

/** An Emitter's callbacks, shared by every particle it makes. */
type EmittedEvents = Pick<EmitterOptions, "onCollide" | "onBounce">;

/** The colour of every particle when no colours are given. */
const GREY = "#999999";

const FILL: CSSProperties = {
  position: "absolute",
  left: 0,
  top: 0,
  width: "100%",
  height: "100%",
};

/** One emitted particle, before it is placed in the Emitter's box. */
type Planned = {
  /** Its place in the order particles are added. */
  index: number;
  size: number;
  color: string;
  /** Where in the box it starts, from 0 to 1 across and down, if random. */
  across: number;
  down: number;
};

/**
 * Makes `count` circles inside its box and makes each a particle in the World
 * it sits inside, or the one named by `world`. Its box sets only where they
 * start: from then on they move as any particle does. It keeps an Emitter's
 * claim on its contents, so a World adopting the layers around it never
 * adopts it or what it makes.
 */
export function Emitter({
  count = 30,
  minSize = 10,
  maxSize = 40,
  colors = [],
  seed = 1,
  start = "center",
  mount = "all",
  duration = 3,
  world,
  mass,
  density,
  collides,
  fixed,
  wander,
  tether,
  draggable,
  onCollide,
  onBounce,
  style,
  ...rest
}: EmitterProps) {
  const root = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  // The box's size in its own pixels, once measured.
  const [box, setBox] = useState<{ width: number; height: number }>();
  // How many particles have arrived, when adding them over time.
  const [arrived, setArrived] = useState(0);
  // Whether the World it joined is moving, so the box is read only once.
  const moving = useRef(false);

  const planned = useMemo(
    () => plan(count, minSize, maxSize, colors, seed),
    [count, minSize, maxSize, colors.join("\n"), seed],
  );

  // Nothing around the Emitter is adopted, even before it has made anything.
  useEffect(() => {
    const claim = claimToEmit(layer.current!);
    return () => claim.release();
  }, []);

  // The box is read when the Emitter mounts, and again when it resizes only
  // while its World is still, as on an editor's canvas: a moving World has
  // already started its particles from where they were. A box with no size,
  // as one hidden at a breakpoint has, is not laid out yet: nothing is made
  // until it has a size, whatever the World is doing.
  useEffect(() => {
    const element = root.current!;
    let measured = false;
    const measure = () => {
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      measured = width > 0 || height > 0;
      setBox(measured ? { width, height } : undefined);
    };
    measure();
    const observer = new ResizeObserver(() => {
      if (!moving.current || !measured) measure();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Read on every frame of the schedule, so a change needs no restart.
  const schedule = useRef({ count, duration });
  schedule.current = { count, duration };
  const time = useRef(0);
  useEffect(() => {
    const member = memberOf(root.current!, world, (running) => {
      moving.current = !running.still;
      // A still World shows every particle, as it will be once all are added.
      if (!moving.current) {
        setArrived(Infinity);
        return () => {};
      }
      if (mount !== "overTime") return () => {};
      const due = () => {
        const { count, duration } = schedule.current;
        return dueBy(time.current, count, duration);
      };
      // Kept awake until the last has arrived, and counting only the time
      // the World runs.
      const release = running.keepAwake();
      const stopCounting = running.everyFrame((elapsed) => {
        time.current += elapsed;
        setArrived(due());
        if (due() >= schedule.current.count) done();
      });
      let finished = false;
      function done() {
        if (finished) return;
        finished = true;
        stopCounting();
        release();
      }
      return done;
    });
    return () => {
      member.leave();
      moving.current = false;
    };
  }, [world, mount]);

  // The latest callbacks, read when a particle collides or bounces, so a
  // changed one neither remakes nor moves the particles.
  const events = useRef<EmittedEvents>({});
  useEffect(() => {
    events.current = { onCollide, onBounce };
  });

  const shown = mount === "overTime" ? Math.min(arrived, count) : count;
  const options: AttachOptions = {
    // The types allow one or the other; given both anyway, the mass wins.
    ...(mass !== undefined ? { mass } : { density }),
    collides,
    fixed,
    wander,
    tether,
    draggable,
    world,
  };

  return (
    <div
      {...rest}
      ref={root}
      style={{ position: "relative", pointerEvents: "none", ...style }}
    >
      <div ref={layer} style={FILL}>
        {box &&
          drawOrder(planned.slice(0, shown)).map((particle) => {
            const placed = place(particle, start, box);
            return (
              <Emitted
                // A particle that starts anywhere else is a new one.
                key={`${particle.index}:${placed.x}:${placed.y}:${particle.size}`}
                {...placed}
                size={particle.size}
                color={particle.color}
                options={options}
                events={events}
              />
            );
          })}
      </div>
    </div>
  );
}

/** One emitted particle: a circle, attached where it is drawn. */
function Emitted({
  x,
  y,
  size,
  color,
  options,
  events,
}: {
  x: number;
  y: number;
  size: number;
  color: string;
  options: AttachOptions;
  events: RefObject<EmittedEvents>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const attachment = useRef<Attachment>(null);
  const attached: AttachOptions = {
    ...options,
    radius: size / 2,
    // Each tells the Emitter's callbacks which particle it is.
    onCollide: (collision) =>
      events.current.onCollide?.(collision, ref.current!),
    onBounce: (bounce) => events.current.onBounce?.(bounce, ref.current!),
  };

  useEffect(() => {
    const made = attachParticle(ref.current!, attached);
    attachment.current = made;
    return () => {
      made.detach();
      attachment.current = null;
    };
  }, []);

  // A changed option mutates the existing particle; a changed `world` moves
  // it. Functions are left out of the key; the callbacks are followed above.
  useEffect(() => {
    attachment.current?.update(attached);
  }, [JSON.stringify(attached)]);

  return (
    <div
      ref={ref}
      aria-hidden
      style={{
        position: "absolute",
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        borderRadius: "50%",
        background: color,
        // Only a particle a pointer can pick up stands in a click's way.
        pointerEvents: options.draggable ? "auto" : "none",
      }}
    />
  );
}

/**
 * Every particle's Size, colour and place in the box, from the seed. Each
 * takes the same number of random draws, in the same order, so the first
 * particles stay the same whatever the count, and changing the colours never
 * changes a Size or a place.
 */
function plan(
  count: number,
  minSize: number,
  maxSize: number,
  colors: readonly string[],
  seed: number,
): Planned[] {
  const random = seededRandom(seed);
  return Array.from({ length: Math.max(0, Math.floor(count)) }, (_, index) => {
    const size = toFiftieths(minSize + random() * (maxSize - minSize));
    const pick = random();
    const color = colors[Math.floor(pick * colors.length)] ?? GREY;
    return { index, size, color, across: random(), down: random() };
  });
}

/**
 * Where a particle's centre starts in a box of `box`'s size: the centre, or
 * anywhere that keeps the whole circle inside, centred on any side the circle
 * is larger than.
 */
function place(
  { size, across, down }: Planned,
  start: EmitterStart,
  box: { width: number; height: number },
): { x: number; y: number } {
  const along = (fraction: number, length: number) =>
    toHundredths(
      start === "center" || size > length
        ? length / 2
        : size / 2 + fraction * (length - size),
    );
  return { x: along(across, box.width), y: along(down, box.height) };
}

// A Size in fiftieths of a pixel has half in hundredths, so a circle placed
// at a hundredth of a pixel has edges CSS draws exactly where planned.
function toFiftieths(value: number): number {
  return Math.round(value * 50) / 50;
}

function toHundredths(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Largest first, so smaller particles drawn over the same place show on top. */
function drawOrder(particles: Planned[]): Planned[] {
  return [...particles].sort((a, b) => b.size - a.size || a.index - b.index);
}

/**
 * How many particles have arrived after `time` seconds of a schedule adding
 * `count` evenly across `duration`: the first at once, the last at the end.
 */
function dueBy(time: number, count: number, duration: number): number {
  if (count <= 1 || duration <= 0) return count;
  const spacing = duration / (count - 1);
  // A little slack, so a frame landing on an arrival counts it.
  return Math.min(count, Math.floor(time / spacing + 1e-9) + 1);
}
