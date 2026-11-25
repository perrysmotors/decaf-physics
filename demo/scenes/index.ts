import type { ComponentType } from "react";
import { Falling } from "./Falling.js";
import { Tethered } from "./Tethered.js";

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
    id: "tethered",
    title: "Tethered",
    about:
      "Chips tethered to their Home spring back after the wandering ball pushes past. Stop the ball and the World settles and sleeps.",
    Scene: Tethered,
  },
];
