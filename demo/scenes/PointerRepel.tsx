import { Particle, World } from "decaf-physics/react";
import type { CSSProperties } from "react";

const COUNT = 50;

export function PointerRepel() {
  return (
    <div className="stack">
      <World
        className="world"
        drag={3}
        edges="bounce"
        pointer="repel"
        pointerStrength={8000}
        pointerRadius={140}
      >
        <div className="grid">
          {Array.from({ length: COUNT }, (_, i) => (
            <Particle key={i}>
              <div
                className="ball"
                style={
                  {
                    width: 32,
                    height: 32,
                    "--hue": (i * 7) % 360,
                  } as CSSProperties
                }
              >
                {i + 1}
              </div>
            </Particle>
          ))}
        </div>
      </World>
      <p className="overlay">
        This card sits above the World. The pointer still pushes through it.
      </p>
    </div>
  );
}
