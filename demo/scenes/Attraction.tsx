import { Attractor, Particle, World } from "decaf-physics/react";
import type { CSSProperties } from "react";

// Sizes cycle so the cluster mixes large and small, the same on every load.
const SIZES = [48, 28, 36, 20, 56, 32, 24, 40];
const COUNT = 36;
const REACH = 600;

export function Attraction() {
  return (
    <World className="world attractors" drag={2} edges="bounce">
      <div className="row">
        {Array.from({ length: COUNT }, (_, i) => {
          const size = SIZES[i % SIZES.length]!;
          return (
            <Particle key={i} mass={size / 32}>
              <div
                className="ball"
                style={
                  {
                    width: size,
                    height: size,
                    "--hue": (i * 37) % 360,
                  } as CSSProperties
                }
              >
                {i + 1}
              </div>
            </Particle>
          );
        })}
      </div>
      <Attractor className="attractor" strength={1500} radius={REACH} />
    </World>
  );
}
