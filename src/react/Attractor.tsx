import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";
import {
  attachAttractor,
  type AttachedAttractor,
  type AttractorOptions,
} from "./attach-attractor.js";

export type AttractorProps = ComponentPropsWithoutRef<"div"> & AttractorOptions;

/**
 * Pulls the particles of its World towards wherever its element is on
 * screen, or pushes them away. The element is measured every frame, so CSS
 * animation, layout or anything else that moves it moves the pull. It never
 * moves itself and is not a particle.
 */
export function Attractor({
  strength,
  radius,
  world,
  children,
  ...rest
}: AttractorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const attractor = useRef<AttachedAttractor>(null);
  const options: AttractorOptions = { strength, radius, world };

  // Attached with the options of the render that mounted it; later changes
  // arrive through the effect after this one.
  useEffect(() => {
    const attached = attachAttractor(ref.current!, options);
    attractor.current = attached;
    return () => {
      attached.detach();
      attractor.current = null;
    };
  }, []);

  // A changed option mutates the running Force; a changed `world` moves it.
  useEffect(() => {
    attractor.current?.update(options);
  }, [strength, radius, world]);

  return (
    <div {...rest} ref={ref}>
      {children}
    </div>
  );
}
