import type { ComponentType } from "react";
import { Adoption } from "./Adoption.js";
import { Falling } from "./Falling.js";
import { Tethered } from "./Tethered.js";
import { Throwing } from "./Throwing.js";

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
  {
    id: "throwing",
    title: "Throwing",
    about:
      "Pick up a particle with a mouse or finger, drag it through the others and throw it. The grey one is fixed: it can be moved but stays where it is put. The link still works when clicked.",
    Scene: Throwing,
  },
  {
    id: "tethered",
    title: "Tethered",
    about:
      "Chips tethered to their Home spring back after the wandering ball pushes past. Stop the ball and the World settles and sleeps.",
    Scene: Tethered,
  },
];
