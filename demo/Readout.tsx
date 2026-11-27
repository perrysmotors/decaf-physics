import { getWorld } from "decaf-physics/react";
import { useEffect, useState } from "react";

// The particle count and the average time between animation frames, sampled
// a few times a second so the readout itself costs next to nothing. Frame
// time is measured from the demo's own animation frames, which run alongside
// the World's: if the World makes a frame late, both are late.
export function Readout() {
  const [reading, setReading] = useState({ particles: 0, frameMs: 0 });

  useEffect(() => {
    let request = 0;
    let last: number | undefined;
    let total = 0;
    let frames = 0;
    const onFrame = (time: number) => {
      if (last !== undefined) {
        total += time - last;
        frames++;
      }
      last = time;
      request = requestAnimationFrame(onFrame);
    };
    request = requestAnimationFrame(onFrame);

    const sample = setInterval(() => {
      setReading({
        // Every scene's World element carries the "world" class.
        particles: [...document.querySelectorAll(".world")].reduce(
          (count, world) => count + (getWorld(world)?.particles.length ?? 0),
          0,
        ),
        frameMs: frames ? total / frames : 0,
      });
      total = 0;
      frames = 0;
    }, 250);

    return () => {
      cancelAnimationFrame(request);
      clearInterval(sample);
    };
  }, []);

  return (
    <output className="readout">
      {reading.particles} particles · {reading.frameMs.toFixed(1)} ms/frame
    </output>
  );
}
