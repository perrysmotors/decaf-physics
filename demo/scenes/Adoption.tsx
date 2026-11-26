import { Particle, World } from "decaf-physics/react";

const WORDS = [
  "Hi",
  "Physics",
  "A somewhat longer phrase",
  "DOM",
  "Elements as particles",
  "Verlet",
  "No wrapper per item",
  "Ok",
];

export function Adoption() {
  return (
    <World
      className="world adopting"
      adopt={{ mass: 1 }}
      gravity={{ x: 0, y: 1200 }}
      edges="bounce"
    >
      {WORDS.map((word) => (
        <span key={word} className="pill">
          {word}
        </span>
      ))}
      <div className="card">
        <strong>A card</strong>
        <p>Its contents move together, one level deep.</p>
      </div>
      <div className="card card--wide">
        <strong>Another card</strong>
        <p>Wider, so its collision circle is larger.</p>
      </div>
      <a className="pill pill--link" href="#adoption">
        A link that still works
      </a>
      {/* Explicitly configured: skipped by adoption, it keeps its own settings. */}
      {/* Pushed down so the others land on it. */}
      <Particle fixed radius={48} style={{ marginTop: 200 }}>
        <div className="obstacle">Fixed Particle</div>
      </Particle>
    </World>
  );
}
