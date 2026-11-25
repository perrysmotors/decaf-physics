import { Attractor, Particle, World } from "decaf-physics/react";
import type { CSSProperties } from "react";

const SIZES = [40, 24, 32, 20, 28];
const COUNT = 30;
const REACH = 220;

export function Orbit() {
  return (
    <World className="world attractors" drag={1.5} edges="bounce">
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
                    "--hue": 180 + ((i * 11) % 120),
                  } as CSSProperties
                }
              >
                {i + 1}
              </div>
            </Particle>
          );
        })}
      </div>
      {/* The CSS animation moves this element; the Attractor reads where it is. */}
      <Attractor
        className="attractor orbit"
        strength={2500}
        radius={REACH}
        style={{ "--reach": `${REACH}px` } as CSSProperties}
      />
    </World>
  );
}
