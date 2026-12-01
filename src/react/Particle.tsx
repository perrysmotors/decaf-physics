import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";
import {
  attachParticle,
  type AttachOptions,
  type Attachment,
} from "./attach.js";

export type ParticleProps = ComponentPropsWithoutRef<"div"> & AttachOptions;

// The wrapper hugs its content, so the automatic radius matches what is seen.
// A set height also stops a flex or grid parent stretching it to fill a row.
const FIT_CONTENT = { width: "fit-content", height: "fit-content" };

/**
 * Makes its content a particle in the World it sits inside. It renders a
 * wrapper sized to the content, and the World moves the wrapper, so the
 * content's own links, hover states and transforms keep working.
 */
export function Particle({
  mass,
  density,
  radius,
  collides,
  fixed,
  wander,
  tether,
  onCollide,
  onBounce,
  draggable,
  world,
  style,
  children,
  ...rest
}: ParticleProps) {
  const ref = useRef<HTMLDivElement>(null);
  const attachment = useRef<Attachment>(null);

  // The latest callbacks, kept up to date without waking the World.
  const collided = useRef(onCollide);
  const bounced = useRef(onBounce);
  useEffect(() => {
    collided.current = onCollide;
    bounced.current = onBounce;
  });

  const options: AttachOptions = {
    // The types allow one or the other; given both anyway, the mass wins.
    ...(mass !== undefined ? { mass } : { density }),
    radius,
    collides,
    fixed,
    wander,
    tether,
    onCollide: (collision) => collided.current?.(collision),
    onBounce: (bounce) => bounced.current?.(bounce),
    draggable,
    world,
  };

  // Attached with the options of the render that mounted it; later changes
  // arrive through the effect after this one.
  useEffect(() => {
    const attached = attachParticle(ref.current!, options);
    attachment.current = attached;
    return () => {
      attached.detach();
      attachment.current = null;
    };
  }, []);

  // A changed option mutates the existing particle; a changed `world` moves it.
  useEffect(() => {
    attachment.current?.update(options);
  }, [
    mass,
    density,
    radius,
    collides,
    fixed,
    wander,
    tether,
    draggable,
    world,
  ]);

  return (
    <div {...rest} style={{ ...FIT_CONTENT, ...style }} ref={ref}>
      {children}
    </div>
  );
}
