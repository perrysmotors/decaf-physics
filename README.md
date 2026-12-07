# decaf-physics

A small 2D particle physics engine, and React bindings that let ordinary DOM elements move as particles: float, collide, get thrown about and spring back.

It has two parts, each a separate entry point:

- `decaf-physics`: the engine. Plain functions and plain objects of numbers, no dependencies, nothing that reads a clock or the DOM. You advance a World one Step at a time, so the same inputs always give the same results.
- `decaf-physics/react`: a `World` element, `Particle`, `Emitter` and `Attractor` components, and plain functions for attaching elements yourself. React renders each element once; one animation loop per World then moves the elements directly, with no re-renders.

It is meant for tens to a couple of hundred elements per World. It is not a rigid-body engine: every particle is a circle, and there is no rotation or friction.

Framer code components built on this package are in [`framer/`](framer/README.md). They are not part of the npm package.

## Install

```sh
pnpm add decaf-physics
```

React 18 or later is a peer dependency, needed only for `decaf-physics/react`. The package is ES modules only, with type declarations.

## Quick start with React

```tsx
import { Particle, World } from "decaf-physics/react";

export function Tags() {
  return (
    <World
      gravity={{ x: 0, y: 1000 }}
      pointer="repel"
      style={{ position: "relative", height: 400 }}
    >
      <Particle draggable>
        <a href="/design">Design</a>
      </Particle>
      <Particle mass={3}>
        <span className="tag">Physics</span>
      </Particle>
      <Particle tether={4}>
        <span className="tag">Springs back</span>
      </Particle>
    </World>
  );
}
```

Lay the World and its contents out with CSS as usual. When the World starts, each Particle is measured where layout put it (its Home), and from then on the World's loop moves it. Here the tags fall under gravity, bounce off the World's edges, collide with each other and are pushed away from the mouse. The first can be thrown, the second is heavier, and the third is pulled back to its Home.

To make every direct child a particle without wrapping each one, use `adopt`:

```tsx
<World adopt={{ tether: 4 }} pointer="attract">
  <span className="tag">One</span>
  <span className="tag">Two</span>
  <Particle mass={5}>
    <span className="tag">Heavy, with its own settings</span>
  </Particle>
</World>
```

### How elements are moved

The loop writes each moving element's CSS `translate` property, never `transform`, so any transform, transition or hover effect the element already has keeps working. The World owns `translate` on the elements it moves: don't set it yourself. A `Particle` moves a wrapper `div` it renders around its content; an adopted element is moved itself.

Each particle is a circle. Its radius is half the element's larger side, measured again whenever the element changes size, unless you give one. Home and radius come from where layout puts the element, with the element's own `transform`, `rotate` and `scale` left out, whether it is an effect playing or a fixed scale or rotation (see `docs/adr/0006`).

### What the World does by itself

- It renders on the server without touching `window` or `document`. Everything starts in an effect.
- Mounting and unmounting, including under StrictMode, leaves no loops or listeners behind.
- The loop pauses while the World element is offscreen or the tab is hidden.
- Once every particle has been nearly still (under 0.02 px per Step, about 1 px/s) for about half a second, the World settles: its loop sleeps until input (the pointer, a drag, a resize, a changed prop) wakes it. A World with a wandering particle or a moving Attractor never settles. A settled World with no Attractor asks for no frames at all; one with an Attractor reads where its element is once a frame while in view, running no Steps and writing nothing, and wakes as soon as it moves.
- When the World element resizes, every Home is measured again. A moving particle keeps its offset from its Home, and a tether pulls towards the new Home.
- If the visitor prefers reduced motion, nothing moves: every element stays in its layout position and no loop runs. This is read once, when the World starts. There is no opt-out.

## API: `decaf-physics/react`

Units throughout are CSS pixels and seconds. Positions are measured from the World element's top-left corner, with y pointing down. Pixels are the World element's own: inside an ancestor scaled by a CSS transform, such as a zoomed editor canvas, everything is measured as if unscaled, so a World behaves the same at any scale. Strengths are accelerations in px/s². Drag is a rate per second, and stiffness is bounces per second.

### `<World>`

A `div` whose box is the World's bounds. Particles and Attractors anywhere inside it take part. It accepts every `div` prop except `ref`, plus:

| Prop              | Type                             | Default    | What it does                                                                                                                                                                                                                                                                                                                        |
| ----------------- | -------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `drag`            | `number`                         | `1`        | How quickly particles slow down, per second. Zero is none; at 1 a coasting particle loses about two thirds of its speed each second.                                                                                                                                                                                                |
| `gravity`         | `{ x: number; y: number }`       | none       | Acceleration in px/s². `{ x: 0, y: 1000 }` falls down.                                                                                                                                                                                                                                                                              |
| `tilt`            | `number`                         | none       | Follows Tilt: while Tilt is on, gravity comes from the phone's lean instead, with this strength in px/s² when it stands upright and none when it lies flat, pulling towards the floor, or away from it when negative, so things rise like bubbles. `gravity` applies while Tilt is off and before its first reading. See `useTilt`. |
| `edges`           | `"none" \| "bounce" \| "wrap"`   | `"bounce"` | What happens at the World element's bounds. Bounce keeps particles inside; wrap brings a particle that has fully left back in on the opposite side.                                                                                                                                                                                 |
| `collisions`      | `boolean`                        | `true`     | Whether particles collide with each other.                                                                                                                                                                                                                                                                                          |
| `pointer`         | `"none" \| "attract" \| "repel"` | `"none"`   | A force that follows the mouse anywhere in the viewport, including over elements above the World, or a finger while it is down. It never blocks scrolling.                                                                                                                                                                          |
| `pointerStrength` | `number`                         | `2000`     | The pointer's pull or push at its centre, in px/s².                                                                                                                                                                                                                                                                                 |
| `pointerReach`    | `number`                         | `150`      | How far the pointer reaches, in px.                                                                                                                                                                                                                                                                                                 |
| `name`            | `string`                         | none       | Registers the World under a name, so a `Particle` or `Attractor` rendered outside the World element can join it.                                                                                                                                                                                                                    |
| `startInView`     | `boolean`                        | `false`    | Holds every particle at its Home until the World is first well in view (half of it, or half the screen if it is taller), so its opening motion is seen. Read when the World starts.                                                                                                                                                 |
| `still`           | `boolean`                        | `false`    | Runs no simulation: elements stay in their layout positions and cannot be dragged, but are still measured, so `getWorld` reports each particle at its Home with its radius (useful for drawing guides in an editor). Changing it starts the World afresh.                                                                           |
| `adopt`           | `boolean \| AttachOptions`       | `false`    | Makes each direct child a particle, with these options (or the defaults when `true`), `onCollide` (receiving the `Collision`) and `onBounce` (receiving the `Bounce`) included. See `adoptChildren`.                                                                                                                                |
| `onSettle`        | `() => void`                     | none       | Called when the World settles and its loop goes to sleep.                                                                                                                                                                                                                                                                           |
| `onWake`          | `() => void`                     | none       | Called when input wakes a settled World. A change to its setup (its props, a `Particle`'s or `Attractor`'s options, a resize) wakes it without calling this, so `onSettle` can change its props without hearing `onWake` at once.                                                                                                   |

Changing `drag`, `gravity`, `tilt`, `edges`, `collisions`, `name` or any pointer prop updates the running World in place; nothing is rebuilt. Changing `adopt`'s options updates every adopted particle in place, where it is; only turning `adopt` off and on adopts the children afresh.

### `<Particle>`

Makes its content a particle in the World it sits inside. It renders a wrapper `div` sized to fit its content (`width` and `height` are `fit-content`) and moves that wrapper. It accepts every `div` prop, plus the `AttachOptions`:

| Prop        | Type                             | Default   | What it does                                                                                                                                                                                                                                                                                                                                   |
| ----------- | -------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mass`      | `number`                         | `1`       | Heavier particles push lighter ones aside. Gravity, attraction and wander accelerate all masses alike. Zero or less makes it fixed.                                                                                                                                                                                                            |
| `density`   | `number`                         | none      | Instead of `mass`, gives a mass that grows with the collision circle's area: `density × (radius / 50)²`, with `radius` in World px and at least 1. Density 1 is mass 1 for a 100px circle. Zero or less makes it fixed, as with `mass`. Not with `mass`.                                                                                       |
| `radius`    | `number`                         | automatic | The collision radius in px. Left out, it is half the element's larger side, and follows the element's size.                                                                                                                                                                                                                                    |
| `collides`  | `boolean`                        | `true`    | Whether it collides with other particles.                                                                                                                                                                                                                                                                                                      |
| `fixed`     | `boolean`                        | `false`   | A fixed particle never moves, but others still collide with it.                                                                                                                                                                                                                                                                                |
| `wander`    | `number`                         | `0`       | How hard it drifts about in a slowly turning random direction, in px/s². Zero is off.                                                                                                                                                                                                                                                          |
| `tether`    | `number`                         | `0`       | How many times a second it bounces about its Home after being pushed away, until the World's drag settles it. Zero is off.                                                                                                                                                                                                                     |
| `draggable` | `boolean`                        | `false`   | Whether a pointer can pick it up and throw it. A held particle pushes others aside. A draggable element claims touches on it, so the page does not scroll from there, and a click that ends a drag is swallowed. While it can be picked up it shows the `grab` cursor, and `grabbing` while held, unless a cursor is set on it or an ancestor. |
| `world`     | `string`                         | none      | The name of a World to join, used only when the element is not inside a World element. Read once, when it mounts.                                                                                                                                                                                                                              |
| `onCollide` | `(collision: Collision) => void` | none      | Called when it starts touching another particle, with the `Collision`: its `speed`, the Closing speed in px/s. Once per Collision, not on every Step they stay touching; when both particles are attached, both are called. Called from the World's loop; it causes no render by itself.                                                       |
| `onBounce`  | `(bounce: Bounce) => void`       | none      | Called when it hits the World's edge and is sent back, with the `Bounce`: its `speed` towards the edge in px/s and the `edge` it hit. Once per hit, never while it rests against the edge, and only while `edges` is `"bounce"`. Called from the World's loop; it causes no render by itself.                                                  |

Changing an option updates the existing particle in place.

### `<Emitter>`

Makes its own particles: `count` plain circles, each a random Size (its width, edge to edge) between `minSize` and `maxSize` and one of `colors`. It joins the World it sits inside, or the one named by `world`, as a `<Particle>` does. Its box sets only where the particles start; from then on they move as any particle does, out to the World's edges. A World adopting its children never adopts an Emitter, a child holding one, or the circles it makes. Each circle is `aria-hidden`, and lets clicks through unless `draggable` is on. It renders a `div`, positioned so the circles can be placed inside it, and accepts every `div` prop but `children`, plus:

| Prop        | Type                                                    | Default    | What it does                                                                                                                                                                                                                                                                            |
| ----------- | ------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `count`     | `number`                                                | `30`       | How many particles to make. They are only ever added: none is removed, and nothing repeats.                                                                                                                                                                                             |
| `minSize`   | `number`                                                | `10`       | The smallest Size, in px. Sizes are picked evenly between the two.                                                                                                                                                                                                                      |
| `maxSize`   | `number`                                                | `40`       | The largest Size, in px.                                                                                                                                                                                                                                                                |
| `colors`    | `string[]`                                              | `[]`       | Each particle is one of these, picked evenly. None gives a neutral grey.                                                                                                                                                                                                                |
| `seed`      | `number`                                                | `1`        | Starts the Emitter's random choices. The same seed gives the same Sizes, colours and places, on the server and in every browser; another gives a new arrangement. They never draw on the World's own random numbers.                                                                    |
| `start`     | `"center" \| "random"`                                  | `"center"` | Where particles start: all at the box's centre, bursting outwards from there, or anywhere that keeps the whole circle inside the box, centred on any side it is too big for. They start still, and may overlap.                                                                         |
| `mount`     | `"all" \| "overTime"`                                   | `"all"`    | Whether particles all appear at once, or are added one after another, evenly across `duration`: the first at once, the last at the end. In a still World they all appear at once.                                                                                                       |
| `duration`  | `number`                                                | `3`        | How long adding them over time takes, in seconds. Only the time the World runs counts: it waits for `startInView`, and pauses off screen and in a hidden tab. The World does not settle until the last has been added.                                                                  |
| `world`     | `string`                                                | none       | The name of a World to join, used only when the Emitter is not inside a World element.                                                                                                                                                                                                  |
| `onCollide` | `(collision: Collision, particle: HTMLElement) => void` | none       | Called when one of its particles starts touching another particle, with the `Collision` (its `speed`, the Closing speed in px/s) and that particle's circle element, so particles can be told apart. As `<Particle>`'s `onCollide`, and as `adoptChildren`'s, which has the same shape. |
| `onBounce`  | `(bounce: Bounce, particle: HTMLElement) => void`       | none       | Called when one of its particles bounces off the World's edge, with the `Bounce` and that particle's circle element. As `<Particle>`'s `onBounce`.                                                                                                                                      |

It also takes the particle options of a `<Particle>`, given to every particle it makes: `mass` or `density`, `collides`, `fixed`, `wander`, `tether` and `draggable`. It takes no `radius`: each particle's radius is half its Size. A tethered particle springs back to where it started, so tethered particles started at the centre gather into a clump.

A changed `onCollide` or `onBounce` is the one called from then on; the particles are not made afresh or moved.

Its box is read when it mounts; one with no size yet, as one hidden at a breakpoint has, makes nothing until it is laid out. Changing the seed, count or Sizes makes the particles that changed afresh; changing a particle option updates them in place. While the World is still it reads its box again whenever it resizes.

### `<Attractor>`

A `div` whose current position on screen pulls the particles of its World towards it, or pushes them away. Its element is measured every frame, so a CSS animation, layout or anything else that moves it moves the pull, and its moving wakes a settled World. It does not move itself and is not a particle; adoption skips it, and any child that holds it. It accepts every `div` prop, plus:

| Prop       | Type     | Default | What it does                                                                                                                                                            |
| ---------- | -------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `strength` | `number` | `2000`  | The pull at the element's centre, in px/s², fading linearly to nothing at its reach. Negative pushes away.                                                              |
| `reach`    | `number` | `200`   | How far the pull reaches from the element's centre, in px. `Infinity` pulls evenly everywhere: every particle in the World feels the full `strength`, however far away. |
| `world`    | `string` | none    | The name of a World to pull in, used only when the element is not inside a World element. Read once, when it mounts.                                                    |

### `attachParticle(element, options?)`

```ts
function attachParticle(
  element: HTMLElement,
  options?: AttachOptions,
): Attachment;

type Attachment = {
  readonly particle: Particle;
  update(options: AttachOptions): void;
  detach(options?: { keepPlace?: boolean }): void;
};
```

The function `Particle` and adoption are built on, for code that is not a component. It makes `element` a particle in the World element it sits inside, or in the World named by `options.world`. The World need not be running yet: the element joins it once it starts. From then on the loop moves the element by writing its `translate`. An inline `translate` already on the element when it attaches is taken as where the particle starts, still, and is left out of its Home, so a tether pulls it back to its layout position. A `translate` from a stylesheet stays part of Home. Two particle attachments on one element at once are not supported, except as adoption lets a child go.

`particle` is the engine particle the element follows (a `Particle` from `decaf-physics`, not the component), for a Spring or Constraint of your own. `update` replaces all the options: anything left out goes back to its default. `detach` ends the attachment and puts the element back in its layout position; with `keepPlace: true` it leaves the element's `translate`, so it stays where it is. Call `attachParticle` from an effect or event handler, never during render.

### `attachAttractor(element, options?)`

```ts
function attachAttractor(
  element: HTMLElement,
  options?: AttractorOptions,
): AttachedAttractor;

type AttractorOptions = { strength?: number; reach?: number; world?: string };

type AttachedAttractor = {
  update(options: AttractorOptions): void;
  detach(): void;
};
```

The function `Attractor` is built on, for code that is not a component, such as a Framer code override. It makes `element` an Attractor in the World element it sits inside, or in the World named by `options.world`, with the same options and defaults as the `Attractor` props. The World need not be running yet: the pull joins it once it starts. The element is measured every frame and never moved, and adoption skips it, and any child that holds it.

`update` replaces `strength` and `reach` in place (anything left out goes back to its default) and wakes the World; `world` is read only when attaching. `detach` takes the pull out of its World, and is safe to call more than once or after the World has gone. Call `attachAttractor` from an effect or event handler, never during render.

### `adoptChildren(container, options?)`

```ts
function adoptChildren(
  container: HTMLElement,
  options?: AdoptOptions,
): Adoption;

type AdoptOptions = Omit<AttachOptions, "onCollide" | "onBounce"> & {
  onCollide?: (collision: Collision, child: HTMLElement) => void;
  onBounce?: (bounce: Bounce, child: HTMLElement) => void;
};

type Adoption = {
  (): void;
  update(options: AdoptOptions): void;
  readonly particles: readonly Particle[];
};
```

`AdoptOptions` are the `AttachOptions`, except that `onCollide` and `onBounce` are also given the child that collided or bounced, since every adopted child shares them. When two adopted children collide, each call gets the same `Collision` object.

Attaches each element child of `container` with `options`, and keeps doing so as children are added or removed. It goes one level deep, so a child's own contents always move together. A child that is, or contains, an element already attached (such as a `Particle`), or an `Attractor`, is skipped and keeps its own settings. When such an element appears on or inside a child already adopted, adoption lets the child go where it is, keeping its `translate`. Returns a cleanup that detaches every adopted child, puts the children it let go back in their layout positions (unless one is, or holds, an element attached now) and stops watching, so it can be returned from an effect as it is. The cleanup also carries `update`, which replaces the options of every adopted child in place, as `Attachment.update` does, and is used for children adopted later, and `particles`, the engine particles of the children adopted at the moment it is read. `<World adopt>` calls this on its own element.

### `addForce(elementOrName, force)`

```ts
function addForce(elementOrName: Element | string, force: Force): () => void;
```

Adds your own Force, such as a spring between two particles, to the World running for a World element, any element inside one, or a World name, and wakes it, so it acts straight away even on a settled World. The Force is kept in whichever World runs there: it is added when the World starts, whether that is before or after the call, and added again if the World starts afresh (for example when `still` changes). Returns a remover that takes the Force out and wakes the World. The remover is safe to call more than once or after the World has gone, so it can be returned from an effect as it is. Adding the same Force twice runs it twice, and each remover takes out only its own copy. An element that is not inside a World element adds nothing, as `getWorld` finds nothing for it.

```tsx
import { spring } from "decaf-physics";
import { addForce, getWorld, Particle, World } from "decaf-physics/react";
import { useEffect } from "react";

export function Pair() {
  useEffect(() => {
    const [a, b] = getWorld("pair")?.particles ?? [];
    if (!a || !b) return;
    return addForce("pair", spring(a, b, { length: 120, stiffness: 3 }));
  }, []);

  return (
    <World name="pair" style={{ position: "relative", height: 300 }}>
      <Particle draggable>A</Particle>
      <Particle draggable>B</Particle>
    </World>
  );
}
```

A World starts in its own effect, after the effects of the components inside it, so a parent's effect (as here) sees its particles. A particle stays the same across a restart, so the spring holding them stays valid in the new World.

### `getWorld(elementOrName)`

```ts
function getWorld(elementOrName: Element | string): World | undefined;
```

The engine World running for a World element, any element inside one, or a World name, or `undefined` if none is running. Use it to read the World's `particles`, as for building a spring between them, and for rare direct use of the engine. To add a Force, use `addForce`: a Force pushed onto `forces` directly does nothing on a settled World until something wakes it, and is lost when the World starts again with a new engine World. Call it from an effect or event handler, never during render.

### `useTilt()`

```ts
function useTilt(): {
  state: "off" | "on" | "unavailable";
  restoring: boolean;
  toggle: () => void;
};
```

Tilt is on or off for the whole page, by the visitor's choice, and shared by every `useTilt` user and every World with `tilt`. `toggle` turns it on from Off, asking the visitor for permission where the browser needs it (as iOS does), and off from On. Call it from a click handler, since permission can only be asked for there. Permission denied makes Tilt unavailable, and `toggle` then does nothing. Readings never re-render a component: Worlds read them in their loops. There is no button component: build one from `useTilt`.

Tilt stays on through a reload of the tab. After one, `restoring` is true for up to about a second while Tilt waits for the phone's first reading: `state` reads Off meanwhile, then On if a reading arrives, or stays Off if none does (as when iOS wants a fresh tap). A switch that animates between Off and On can wait for `restoring` to end, so it starts in the right position instead of sliding from Off to On.

### Types

`TiltState` (`"off" | "on" | "unavailable"`), `WorldProps`, `ParticleProps`, `EmitterProps`, `EmitterOptions`, `EmitterStart` (`"center" | "random"`), `EmitterMount` (`"all" | "overTime"`), `AttractorProps`, `AttractorOptions`, `AttachOptions`, `Attachment`, `Adoption`, `Bounce` and `Collision` (from `decaf-physics`), `Edges` (`"none" | "bounce" | "wrap"`) and `PointerMode` (`"none" | "attract" | "repel"`).

## API: `decaf-physics`

The engine. A World is a plain object holding particles, Forces and Constraints; you add and remove them by changing its arrays. A Force pushes particles during a Step; a Constraint corrects their positions afterwards. Both are closures called once per Step with the World and the timestep, made by the factory functions below, and you can write your own in a few lines.

The objects you pass to factories (a gravity vector, a target, bounds, a home, options) are read on every Step, so you change behaviour by changing them.

```ts
import {
  advance,
  collide,
  createParticle,
  createTimestep,
  createWorld,
  edges,
  gravity,
  step,
} from "decaf-physics";

const world = createWorld({ drag: 1, seed: 42 });
world.forces.push(gravity({ x: 0, y: 1000 }));
world.constraints.push(
  collide({ onCollide: (a, b, { speed }) => console.log("touch at", speed) }),
  edges({ x: 0, y: 0, width: 400, height: 300 }, "bounce"),
);
for (let i = 0; i < 10; i++) {
  world.particles.push(createParticle({ x: 40 + i * 30, y: 50, radius: 12 }));
}

// Fixed Steps from real time, in a requestAnimationFrame loop:
const timestep = createTimestep();
let last = performance.now();
function frame(now: number) {
  const fraction = advance(timestep, (now - last) / 1000, (dt) =>
    step(world, dt),
  );
  last = now;
  for (const p of world.particles) {
    // Blend the last two positions for smooth drawing.
    const x = p.px + (p.x - p.px) * fraction;
    const y = p.py + (p.y - p.py) * fraction;
    // ...draw the particle at (x, y), radius p.radius.
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

### World and particles

- **`createWorld(options?)`** returns a `World`: `{ particles, forces, constraints, drag, random }`. Options: `drag` (per second, default `0`) and `seed` (default `1`). `random()` is the World's seeded generator; anything random, such as wander, draws from it, so the same seed always plays out the same way.
- **`seededRandom(seed)`** returns a function giving the next random number from 0 up to, but not including, 1, the same sequence for the same seed. It is what a World's `random` is made with.
- **`createParticle(options?)`** returns a `Particle` that is not moving. Options: `x`, `y` (default `0`), `mass` (default `1`), `radius` (default `0`), `fixed` (default `false`), `collides` (default `true`). It does not add the particle to a World: push it onto `world.particles`. Remove it by splicing it out; collisions pick up the change on the next Step.
- **`Particle`** is a plain object of numbers you can read and change: `x`, `y` (position), `px`, `py` (position at the previous Step), `fx`, `fy` (force accumulated this Step), `mass`, `radius`, `fixed`, `collides`. There is no velocity: integration is Verlet, so how far a particle moved last Step is its velocity. To move a particle without giving it speed, change both its position and its previous position.
- **`step(world, dt)`** advances the World by `dt` seconds: Forces, then movement (with drag), then Constraints. A fixed particle is never moved by a Step.
- **Zero mass**: a particle whose mass is zero or less is treated exactly as a fixed particle. Nothing in the simulation moves it, though others still collide with it and springs pull only the other end.

### Forces

- **`gravity(vector)`** accelerates every particle by `vector` in px/s².
- **`attract(target, { strength, reach })`** pulls every particle towards `target` (`{ x, y }`): `strength` px/s² at the target, fading linearly to nothing at `reach` px, and nothing beyond. `reach: Infinity` pulls evenly everywhere, at full `strength` at any distance. A negative strength pushes away.
- **`wander(particle, { strength })`** pushes one particle with `strength` px/s² in a slowly turning random direction, drawn from the World's seeded generator. The direction wanders by about √t radians in t seconds (a radian in one second, two in four), whatever the Step length. Zero is off.
- **`spring(a, b, { length?, stiffness? })`** pulls two particles towards `length` px apart (default: their distance when made). `stiffness` (default `4`) is how many times a second the spring bounces when stretched and let go. It keeps its momentum, swinging past its length and back, so only World drag settles it. The pull is shared by mass, so the lighter end moves further; a fixed end never moves. Very high values are held to the stiffest a Step can take, so a spring never goes unsteady. Zero is slack.
- **`tether(particle, home, { stiffness? })`** is a spring of no length between a particle and `home` (`{ x, y }`), so it springs back after being pushed. `stiffness` as for a spring, default `4`; zero is off.

Gravity, attraction, wander and tethers accelerate heavy and light particles alike.

### Constraints

- **`collide({ onCollide? })`** pushes overlapping particles apart as circles. The correction is shared by mass and spread over a few Steps, so a few overlapping particles ease apart instead of popping. The pushes from every overlapping pair add up, though, so many particles overlapping at one point burst apart fast. It is tuned for the default 1/60 s Step: unlike the Forces and edges, it plays out differently at other Step lengths. At shorter Steps, overlapping particles separate faster and contacts are stiffer. Fixed particles never move, and particles with `collides` off are left out. Two particles at exactly the same spot separate cleanly. `onCollide(a, b, collision)` is called once when a pair starts touching, not on every Step they stay in contact, with a `Collision`: `{ speed }`, the Closing speed in px/s. That is how fast the pair were approaching each other along the line between their centres as they started touching, taken from how far each moved that Step, before they are pushed apart (about the same at any Step length). It is never negative: a pair that wasn't approaching, such as one placed overlapping, reports 0, as does a coincident pair. The options are read on every Step, so the callback can be swapped at any time.
- **`edges(bounds, mode, { onBounce? })`** keeps particles to `bounds`, a `{ x, y, width, height }` rectangle. `"bounce"` keeps each particle inside, radius and all, and sends one heading out back the way it came; one that was already touching that edge a Step before is resting against it and stops there instead, and one already heading back in keeps going; `"wrap"` moves a particle that is fully outside one edge to just outside the opposite one, keeping its movement. Collisions are not checked across the wrap seam. Fixed particles are left alone. `onBounce(particle, bounce)` is called each time a particle is sent back, with a `Bounce`: `{ speed, edge }`, its speed towards the edge just before the hit in px/s (the same at any Step length) and the edge it hit (`"top"`, `"right"`, `"bottom"` or `"left"`). It is not called for a particle resting against an edge, one already heading back in, or one in bounds too small for it; a corner hit is reported once, for the edge it was heading towards faster. Nothing bounces in wrap mode. The options are read on every Step, so the callback can be swapped at any time.

### Stillness and time

- **`isStill(world, speed)`** is true when every particle that can move covered less than `speed` px in the last Step. It is a snapshot: how long a World must stay still to count as settled is up to you.
- **`createTimestep({ step?, maxFrame? })`** returns a `Timestep`: Steps of `step` seconds (default `1/60`, the length `collide` is tuned for), and at most `maxFrame` seconds (default `0.25`) spent per call, so a long gap such as a hidden tab is dropped rather than caught up.
- **`advance(timestep, elapsed, tick)`** spends `elapsed` seconds on fixed Steps, calling `tick(dt)` for each, and returns how far the leftover time reaches into the next Step, from 0 up to 1. Use it to blend each particle's previous and current position when drawing.

### Types

`World`, `WorldOptions`, `Particle`, `ParticleOptions`, `Force`, `Constraint`, `AttractOptions`, `WanderOptions`, `CollideOptions`, `Collision`, `Bounds`, `EdgeMode` (`"bounce" | "wrap"`), `EdgesOptions`, `Bounce`, `SpringOptions`, `TetherOptions`, `Timestep`, `TimestepOptions`.

A Force or Constraint is `(world: World, dt: number) => void`, called once per Step. A Force adds to each particle's `fx` and `fy` (force, so multiply an acceleration by `mass`); a Constraint changes positions directly.

## Limits

- Every particle is a circle. There is no rotation, no rectangle or polygon collision, and no friction or restitution model.
- It draws by moving DOM elements, for tens to a couple of hundred particles per World. An Emitter of 200 beside other particles goes past that. There is no canvas or WebGL rendering, and it is not built for thousands of particles. Collision checks every pair.
- Springs between two elements are not exposed as components; use `getWorld`, `spring` and `addForce`.
- Collisions are not checked across the wrap seam.
- Reduced motion cannot be overridden.

## Development

```sh
pnpm install
pnpm dev     # the demo, with a scene per behaviour and a frame-time readout
pnpm check   # every check: typecheck, tests, lint, builds, Node import check and publint
```

## Credits

decaf-physics is a redesign inspired by [coffee-physics-ts](https://github.com/perrysmotors/coffee-physics-ts), a TypeScript port of [Coffee-Physics](https://github.com/soulwire/Coffee-Physics) by Justin Windle (soulwire).

## Licence

The engine, the React bindings and everything else outside `framer/` are open source, under the [MIT licence](LICENSE).

The Framer components in `framer/` are under [MIT with the Commons Clause](framer/LICENSE): free to use, including on commercial sites, but not to sell. See [their README](framer/README.md#licence).
