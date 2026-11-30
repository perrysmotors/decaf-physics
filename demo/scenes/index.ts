import type { ComponentType } from "react";
import { Adoption } from "./Adoption.js";
import { Falling } from "./Falling.js";
import { Tethered } from "./Tethered.js";
import { Throwing } from "./Throwing.js";
import { Attraction } from "./Attraction.js";
import { PointerRepel } from "./PointerRepel.js";
import { Orbit } from "./Orbit.js";
import { Emitting } from "./Emitting.js";
import { Tilting } from "./Tilting.js";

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
    id: "attraction",
    title: "Attraction",
    about:
      "An Attractor at the World's centre pulls particles into a cluster, where they collide and pack together.",
    Scene: Attraction,
  },
  {
    id: "pointer",
    title: "Pointer",
    about:
      "The World's pointer force repels: move the mouse, or drag a finger, through the grid, including over the card above it.",
    Scene: PointerRepel,
  },
  {
    id: "orbit",
    title: "Orbit",
    about:
      "An Attractor rides an element moved by a CSS animation, dragging particles round after it.",
    Scene: Orbit,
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
  {
    id: "emitter",
    title: "Emitter",
    about:
      "An Emitter fills the World with 60 circles of random sizes and colours from a seed. Reroll for a new arrangement, start them in a burst from the centre, add them over three seconds, or tether them where they started. The pointer pushes them about.",
    Scene: Emitting,
  },
  {
    id: "tilting",
    title: "Tilting",
    about:
      "On a phone, turn Tilt on and lean the phone: the particles slide towards the low side, harder the further it leans, and lie still when it lies flat. They float until Tilt is on.",
    Scene: Tilting,
  },
];
