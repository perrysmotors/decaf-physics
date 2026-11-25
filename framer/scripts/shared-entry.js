// What the shared Framer file holds: both of the package's entry points, as
// one module. Their names never clash at run time, since the engine's World
// and Particle are types only. Plain JavaScript, because the two would clash
// as types.

export * from "decaf-physics";
export * from "decaf-physics/react";
