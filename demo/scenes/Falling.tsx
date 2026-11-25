import { Particle, World } from "decaf-physics/react";
import type { CSSProperties } from "react";

// Sizes cycle so the pile mixes large and small, the same on every load.
const SIZES = [56, 32, 44, 24, 64, 36, 28, 48];
const COUNT = 40;

export function Falling() {
  return (
    <World className="world" gravity={{ x: 0, y: 1200 }} edges="bounce">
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
    </World>
  );
}
