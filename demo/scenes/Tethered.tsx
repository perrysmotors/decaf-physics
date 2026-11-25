import { Particle, World } from "decaf-physics/react";
import { useRef, useState, type CSSProperties } from "react";

const COUNT = 24;

// Tethered chips in a loose grid, and one wandering ball that bumps through
// them. Each chip is pushed aside, then springs back to its Home. The ball
// has a very loose tether of its own, so it roams the middle of the World
// instead of lingering at a wall. With the ball stopped, nothing moves by
// itself and the World settles and sleeps.
export function Tethered() {
  const [wandering, setWandering] = useState(true);
  const [settled, setSettled] = useState(false);
  // Written directly, so a collision does not re-render anything.
  const bumps = useRef<HTMLSpanElement>(null);
  const count = useRef(0);

  return (
    <>
      <div className="controls">
        <label>
          <input
            type="checkbox"
            checked={wandering}
            onChange={(event) => setWandering(event.target.checked)}
          />{" "}
          Ball wanders
        </label>
        <span className="status">
          {settled ? "Settled: no frames running" : "Awake"} ·{" "}
          <span ref={bumps}>0</span> bumps
        </span>
      </div>
      <World
        className="world"
        onSettle={() => setSettled(true)}
        onWake={() => setSettled(false)}
      >
        <div className="grid">
          {Array.from({ length: COUNT }, (_, i) => (
            <Particle key={i} tether={3}>
              <div
                className="ball"
                style={
                  {
                    width: 48,
                    height: 48,
                    "--hue": 200 + i * 3,
                  } as CSSProperties
                }
              >
                {i + 1}
              </div>
            </Particle>
          ))}
        </div>
        <Particle
          className="wanderer"
          mass={10}
          wander={wandering ? 400 : 0}
          tether={0.02}
          onCollide={() => {
            bumps.current!.textContent = String(++count.current);
          }}
        >
          <div
            className="ball"
            style={{ width: 72, height: 72, "--hue": 20 } as CSSProperties}
          >
            ball
          </div>
        </Particle>
      </World>
    </>
  );
}
