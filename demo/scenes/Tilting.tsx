import { Particle, useTilt, World } from "decaf-physics/react";
import { useState, type CSSProperties } from "react";

const SIZES = [56, 32, 44, 24, 64, 36, 28, 48];
const COUNT = 30;

// A World following Tilt. It floats, with no gravity of its own, until the
// button turns Tilt on; then the phone's lean pulls everything towards the
// low side.
export function Tilting() {
  const { state, toggle } = useTilt();
  const [settled, setSettled] = useState(false);

  return (
    <>
      <div className="controls">
        <button onClick={toggle} aria-pressed={state === "on"}>
          {state === "on"
            ? "Turn Tilt off"
            : state === "off"
              ? "Turn Tilt on"
              : "Tilt unavailable"}
        </button>
        <span className="status">
          {settled ? "Settled: no frames running" : "Awake"}
        </span>
      </div>
      <World
        className="world"
        tilt={1200}
        edges="bounce"
        onSettle={() => setSettled(true)}
        onWake={() => setSettled(false)}
      >
        <div className="row">
          {Array.from({ length: COUNT }, (_, i) => {
            const size = SIZES[i % SIZES.length]!;
            return (
              <Particle key={i} density={1}>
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
    </>
  );
}
