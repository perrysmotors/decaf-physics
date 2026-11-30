import { Emitter, World, type EmitterProps } from "decaf-physics/react";
import { useState } from "react";

const COLORS = ["#FF6B4A", "#3D8BFF", "#FFC233"];

// One Emitter connected as the whole World. The controls change how it
// starts; each change starts the World afresh, so Over time is seen from the
// beginning. The pointer pushes the particles about.
export function Emitting() {
  const [seed, setSeed] = useState(1);
  const [start, setStart] = useState<EmitterProps["start"]>("random");
  const [mount, setMount] = useState<EmitterProps["mount"]>("overTime");
  const [tethered, setTethered] = useState(false);
  const [settled, setSettled] = useState(false);

  return (
    <>
      <div className="controls">
        <button onClick={() => setSeed((seed) => seed + 1)}>
          Reroll (seed {seed})
        </button>
        <label>
          <input
            type="checkbox"
            checked={start === "center"}
            onChange={(event) =>
              setStart(event.target.checked ? "center" : "random")
            }
          />{" "}
          Centred
        </label>
        <label>
          <input
            type="checkbox"
            checked={mount === "overTime"}
            onChange={(event) =>
              setMount(event.target.checked ? "overTime" : "all")
            }
          />{" "}
          Over 3 seconds
        </label>
        <label>
          <input
            type="checkbox"
            checked={tethered}
            onChange={(event) => setTethered(event.target.checked)}
          />{" "}
          Tethered
        </label>
        <span className="status">
          {settled ? "Settled: no frames running" : "Awake"}
        </span>
      </div>
      <World
        // A fresh World for each arrangement, so it starts from the beginning.
        key={`${seed}:${start}:${mount}`}
        className="world"
        pointer="repel"
        onSettle={() => setSettled(true)}
        onWake={() => setSettled(false)}
      >
        <Emitter
          style={{ position: "absolute", inset: 0 }}
          count={60}
          minSize={12}
          maxSize={48}
          colors={COLORS}
          seed={seed}
          start={start}
          mount={mount}
          duration={3}
          density={1}
          tether={tethered ? 1.5 : 0}
        />
      </World>
    </>
  );
}
