import { useEffect, useState } from "react";
import { Readout } from "./Readout.js";
import { scenes } from "./scenes/index.js";

function sceneFromAddress() {
  const id = location.hash.slice(1);
  return scenes.find((scene) => scene.id === id) ?? scenes[0]!;
}

export function App() {
  const [scene, setScene] = useState(sceneFromAddress);

  useEffect(() => {
    const onHashChange = () => setScene(sceneFromAddress());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return (
    <main>
      <header>
        <h1>decaf-physics</h1>
        <nav>
          {scenes.map(({ id, title }) => (
            <a key={id} href={`#${id}`} aria-current={id === scene.id}>
              {title}
            </a>
          ))}
        </nav>
        <Readout />
      </header>
      <p className="about">{scene.about}</p>
      {/* Keyed, so changing scene mounts a fresh World. */}
      <scene.Scene key={scene.id} />
    </main>
  );
}
