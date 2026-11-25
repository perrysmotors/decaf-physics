import { Particle, World } from "decaf-physics/react";
import type { CSSProperties } from "react";

const SIZES = [64, 40, 52, 32, 72, 44];
const COUNT = 18;

export function Throwing() {
  return (
    <World className="world" gravity={{ x: 0, y: 1200 }} edges="bounce">
      <div className="row">
        {/* Fixed and draggable: it can be moved, but stays where it is put. */}
        <Particle draggable fixed className="draggable">
          <div className="ball peg" style={{ width: 72, height: 72 }}>
            fixed
          </div>
        </Particle>
        {/* Its link works when clicked, but not when a drag ends on it. */}
        <Particle draggable className="draggable">
          <a className="throw-link" href="#throwing">
            A link
          </a>
        </Particle>
        {Array.from({ length: COUNT }, (_, i) => {
          const size = SIZES[i % SIZES.length]!;
          return (
            <Particle key={i} draggable mass={size / 32} className="draggable">
              <div
                className="ball"
                style={
                  {
                    width: size,
                    height: size,
                    "--hue": (i * 47) % 360,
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
