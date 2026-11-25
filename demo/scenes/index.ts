import type { ComponentType } from "react";
import { Adoption } from "./Adoption.js";
import { Falling } from "./Falling.js";

export type Scene = {
  /** Used in the address, as `#id`. */
  id: string;
  title: string;
  /** One line on what the scene shows and what to look for. */
  about: string;
  Scene: ComponentType;
};

// One file per scene. To add a scene, write it next to this file and list it
// here.
export const scenes: Scene[] = [
  {
    id: "falling",
    title: "Falling",
    about:
      "Particles of different sizes fall under gravity, collide and bounce inside the World's edges.",
    Scene: Falling,
  },
  {
    id: "adoption",
    title: "Adoption",
    about:
      "The World adopts its direct children: text, cards and a link fall as particles with no wrapper each, sized by their own boxes. The dark circle is an explicit fixed Particle, skipped by adoption.",
    Scene: Adoption,
  },
];
