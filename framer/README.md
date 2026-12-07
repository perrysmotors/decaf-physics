# decaf-physics for Framer

Framer code components that make layers on a Framer site float, collide, get thrown about and spring back, with no code. There are five:

- **World**: the place where physics happens. You connect one frame to it, the Stage, and the layers inside the Stage start to move.
- **Particle**: gives one layer settings of its own, such as being heavier, springing back or being draggable.
- **Emitter**: makes its own particles, plain circles in a range of sizes and a set of colours, all at once or one after another.
- **Force**: pulls layers towards wherever it is, or pushes them away.
- **Tilt**: a button that lets visitors steer a World by tilting their phone.

## Licence

The contents of this folder are under MIT with the [Commons Clause](https://commonsclause.com/). The source is available, but this is not an open source licence. [LICENSE](LICENSE) is what counts; in short:

- **You can** use the components for free, change them and share them, including on commercial sites and in client work. You can also include them in something you sell, such as a paid template, if the physics is one feature among others.
- **You can't** sell them, or sell something whose value comes entirely or substantially from them, such as a paid pack of these components or a template that is mostly a showcase for them.

If you're not sure which side of the line you're on, open an issue and ask.

The decaf-physics engine and React bindings, which the generated `DecafPhysics.tsx` bundles, are under the plain [MIT licence](../LICENSE). Each generated file carries its own licence notice: keep it there.

## Setup guide

### Adding the components

The components come as eight code files. In your Framer project, create a code file for each one, with exactly the same name, and paste its contents in:

- `DecafPhysics.tsx`, `DecafShared.tsx` and `DecafSound.tsx`: shared code the components need. They are not components themselves.
- `World.tsx`, `Particle.tsx`, `Emitter.tsx`, `Force.tsx` and `Tilt.tsx`: the five components.

Once all eight are in, World, Particle, Emitter, Force and Tilt appear with your other code components, ready to drag onto the canvas.

### Making a World

1. Draw a **World** where you want the physics to happen, at the size you want. Its box is the boundary the layers bounce off.
2. Make a frame or stack holding the layers you want to move: tags, cards, text, links, anything. This is the **Stage**.
3. Connect the Stage to the World's **Stage** control. The World shows the Stage filling its whole box, and the Stage lays out its layers as usual.

Every layer directly inside the Stage becomes a particle. A layer is moved as a whole, so a stack or frame inside the Stage, such as a card with an image, a title and some text, moves as one particle and stays together. Layers nested deeper than that are never moved on their own.

Connect a frame or stack holding your layers, not a single loose layer. A layer connected directly to the World is the Stage itself, and the Stage never moves: only the layers inside it do.

### Where the Stage should live

The Stage you connect is a source layer: the World shows it inside its own box. Keep the source Stage on the canvas outside your page's breakpoints, so it is not also shown on the page as an ordinary layer. Edit the Stage there to change what is in the World. The same goes for a layer you connect to a Particle.

### On the canvas

Nothing moves on the canvas, so you can design in peace. Your layers sit where the Stage lays them out, and faint dashed circles show what the physics will do:

- a circle round each particle shows the size it collides at;
- a circle round each Force shows how far it reaches, unless its Reach is Unlimited.

The movement happens in preview and on the published site.

### Layers collide as circles

Every particle is a circle, however its layer is shaped. By default the circle is as wide as the layer's longer side, so a long, thin tag bumps into others from further away than it looks. Set a Particle's **Circle** to Manual and give it a smaller **Size** to let wide layers pack closer together. Layers do not rotate.

With **Mass** set to By size, a layer's mass grows with the area of that circle, so a big layer shoves a small one aside. Its **Density** says how heavy it is for its size. Adopted layers all share the World's density, so among themselves only their sizes count; to make one lighter or heavier than its size, put it in a Particle with a density of its own.

The circle comes from the layer's width and height, not from how it is drawn. A scale or rotation on the layer, and any appear, hover or loop effect, leave the circle and the layer's place as they are. To make a layer collide smaller, resize it, or set its **Circle** to Manual and give it a **Size**, rather than scaling it.

### Giving one layer its own settings

Every layer the World moves by itself (with **Adopt Layers** on) gets the same settings, from the World's **Layers** controls. To give one layer settings of its own:

1. Put a **Particle** inside the Stage, where you want the layer to sit.
2. Connect the layer to the Particle's **Layer** control. A frame, a stack or a bare text layer all work.
3. Set the Particle's controls.

A layer inside a Particle keeps the Particle's settings and is never moved a second time by the World.

To move only the layers you choose, and keep headings and backgrounds in the Stage as still scenery, turn **Adopt Layers** off on the World. Then only layers in a Particle move.

### Making particles with an Emitter

An **Emitter** makes its own particles, so you need not draw each one: confetti, bubbles, a field of dots. Each is a plain circle, in a random **Size** between Min Size and Max Size (its width, edge to edge) and one of your **Colors**. Remove every colour and they are grey.

- Put an Emitter inside a World's Stage, beside other layers. Its box sets only where the particles start: they then spread out to the World's edges.
- Or connect an Emitter to a World as its Stage. It fills the World, so Centred and Random mean the whole World.
- Or place it anywhere and type a World's Name into its **World** control.

The particles take their settings from the Emitter's own controls, never from the World's Layers controls, so an Emitter behaves the same wherever you put it. They bump into adopted layers, Particles and other Emitters' particles in the same World, and Forces and the pointer act on them.

Like any layer, an Emitter's box catches clicks, even where it has no particles, so a button or link under it cannot be clicked. To let clicks through to the layers below, set the Emitter's **Pointer Events** to None. Draggable particles can still be picked up.

The arrangement comes from the **Seed**: the canvas, preview and the published site all start from the same one. Change the Seed to reroll it. On the canvas every particle shows where it starts, even with Mount set to Over time, and nothing moves. With Start Centred they sit in one stack, smallest on top, and spread out as soon as the World runs.

### Adding a Force

A Force pulls the World's layers towards its centre, or pushes them away. On the published site it is invisible, unless you connect a layer to its **Layer** control, such as an icon or a glow. The layer is drawn at its own size, centred on the Force, and is never clipped, even when it is bigger than the Force. Set the Force's width and height to Fit to make it the layer's size. The pull stays at the centre of the Force's own box, however big the layer is. The layer you connect is a source layer, as a Stage is: keep it on the canvas outside your page's breakpoints, so it is not also shown on the page as an ordinary layer.

It follows wherever it currently is on the page, so:

- give the Force Framer's Drag effect, and visitors can drag the pull about;
- put it inside a frame with a loop effect, and the pull moves round with it;
- put it inside a custom cursor, and the cursor pulls or pushes.

Place it inside the Stage to act on that World. Placed anywhere else, such as inside a custom cursor, give the World a **Name** and type the same name into the Force's **World** control. A Particle placed outside its World joins it the same way.

### Steering a World with Tilt

Tilt lets visitors steer a World by tilting their phone: everything slides towards the low side (or rises towards the high side, like bubbles), harder the further the phone leans, and lying the phone flat calms things down.

1. Set the World's **Tilt** control to **Follow**. Its **Tilt Strength** is how hard things fall when the phone stands upright; make it negative and they rise instead, like bubbles in a liquid. While Tilt is off, the World uses its own Gravity and Direction, so set Gravity to 0 to have things float until the visitor turns Tilt on.
2. Add a **Tilt** button anywhere on the page, and connect a layer to each of its **Off** and **On** slots, such as two icons. It shows the one that matches. Visitors tap it to turn Tilt on, and tap again to turn it off. On an iPhone, the first tap asks the visitor for permission.
3. Leave its **Unavailable** slot empty, and the button disappears where Tilt cannot work: on a desktop, without a sensor, when the visitor refused permission, or when they have asked their device to reduce motion. Or connect a layer to say so.

Tilt is on or off for the whole site at once: every World set to Follow takes part, every Tilt button shows the same state, and Tilt stays on as the visitor moves between pages.

Set the Tilt button's width and height to Fit to make it the size of its layer. With all its slots empty it is an invisible button filling its box. Give it a **Label** that says what it does, for screen readers.

On the canvas, the Tilt button's **Preview** picks which slot it shows, so you can design each one; on a desktop Tilt itself is always unavailable. An empty slot shows there as a faint dashed box with the state's name, so you can still find and select the button. Preview makes no difference in preview mode or on the published site.

### Building an animated Tilt switch

For a switch that animates between off and on, build it as a Framer component of your own:

1. Make a component with two variants, **Off** and **On**, designed however you like.
2. Put a Tilt button inside it, leave all its slots empty, and size it to cover the switch. It is an invisible button that catches the tap.
3. In the Interactions panel, set the Tilt button's **On Turn On** event to change to the On variant, and **On Turn Off** to change to Off. Add **On Unavailable** too if you want a third look, or set it to hide the switch.

The events fire as soon as the switch appears, for Tilt's state at that moment, and again whenever Tilt changes, from this switch or any other Tilt button on the page. So the switch shows the right variant after the visitor moves to another page, and two switches never disagree. After a reload with Tilt on, the first event waits up to about a second for the phone to report again, then fires On Turn On, or On Turn Off if it does not.

A switch always appears in the component's default variant first, and the first event then changes it like any other variant change. So with Tilt on, a switch whose default is Off animates into On as the page loads, using the transition you gave it. To avoid that, make On the default variant only if most visitors will have Tilt on, or give the switch a short transition.

### Events

The World has **On Settle** and **On Wake** events, a Particle **On Collide** and **On Bounce** events, and a Tilt button **On Turn On**, **On Turn Off** and **On Unavailable** events, for changing a variant when something happens. Framer only shows these events in the Interactions panel when the component is inside a Framer component of your own. On a page by itself, they are not offered.

On Wake fires when something happens to a settled World: a visitor picks up a layer or moves the pointer, Tilt turns on or off, a Force moves, or a layer joins or leaves. A change to the World's own setup wakes it without On Wake: its settings, its layers' settings or its size, as when a variant gives it different ones. So On Settle can change to a variant with, say, the opposite Direction, and the layers fall the new way and settle again, like an hourglass, even with On Wake wired too.

Visitors who have asked their device to reduce motion see nothing move, so On Settle and On Wake never fire for them. Don't rely on On Settle to show something they need: it stays in its first variant.

### Sound

Give a Particle a **Sound** in its **Sounds**, the World's **Layers** one for every layer it moves by itself, or an Emitter one for every particle it makes, and it plays when the layer collides with another or bounces off the World's edge, louder the harder it collides or bounces. Gentle knocks, like a layer settling on the floor or into a pile, are silent. **Edge Sound** plays on the bounces off the edge instead, if you want a different sound for the edge; a layer with only an Edge Sound is silent when it collides. **Volume** sets how loud the hardest knocks are.

- When two layers with the same Sound collide, it plays once. With different Sounds, both play.
- A layer that has just made a sound stays silent for a moment (60 ms), so a pile falling sounds like a scatter, not a roar. A collision quiets both layers.
- Each particle an Emitter makes plays as a layer of its own, with its own moment of silence, so 30 circles falling into a pile sound like a scatter. Started Centred, they burst outwards with a clatter. Added Over time, each new particle can knock those already at the centre, with a faint tick.
- However many layers are knocking, no more than 8 sounds play at once on the page.
- It's silent until the visitor first taps, clicks or presses a key anywhere on the page. Browsers don't let a page play sound before that. Collisions and Bounces before then make no sound, then or later. On a phone, dragging a layer doesn't count: only a tap does.
- On an iPhone, the silent switch mutes it.
- It never plays on the canvas, and never for visitors who have asked their device to reduce motion, since nothing moves for them.
- MP3 is the safe format: every browser plays it. WAV, OGG and M4A are accepted too, but not every browser plays every one.

### Good to know

- Visitors who have asked their device to reduce motion see every layer in its place, and nothing moves. An Emitter shows all its particles where they start.
- A World works best with up to 100 to 200 moving layers. An Emitter of 200 in a World with other layers goes past that, and may be slow on older phones.
- When the World is scrolled out of view or the browser tab is hidden, it stops working, so it costs nothing. When everything has stopped moving it settles and stops too, and wakes again when the pointer moves, a layer is dragged or a Force's layer moves.
- When the World changes size at a breakpoint, layers shift with their new positions rather than jumping back, and text that rewraps gets a new circle.
- Your layers' own links, hover effects and animations keep working while they move.
- An effect plays on top of where the layer's particle is. An appear effect that slides a layer in while it is already falling draws it off its particle until the effect ends: it can bounce short of the floor the first time. Give the effect time to finish before the first bounce, with a shorter effect or lower Gravity.

## What each control does

### World

| Control            | What it does                                                                                                                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Stage**          | The frame whose layers move. Only one.                                                                                                                                                                                                                 |
| **Drag**           | How quickly things slow down. 0 is none, so things keep moving; 1 (the default) is gentle; higher numbers feel like moving through syrup.                                                                                                              |
| **Gravity**        | How hard layers fall. 0 (the default) is none, so they float. Around 1000 is a brisk fall.                                                                                                                                                             |
| **Direction**      | Which way gravity pulls, in degrees: 180° is down, 90° right, 0° up, 270° left. Shown when Gravity is above 0.                                                                                                                                         |
| **Tilt**           | Follow makes the visitor's phone steer the World while Tilt is on: see Steering a World with Tilt. Gravity and Direction apply while it is off. Ignore (the default) leaves the World alone.                                                           |
| **Tilt Strength**  | How hard things fall when the phone stands upright, in px/s². Negative makes them rise instead, like bubbles. 1000 by default. Shown when Tilt is Follow.                                                                                              |
| **Edges**          | What happens at the World's edges. Bounce (the default) keeps layers inside. Wrap brings a layer that leaves one side back in on the other. None lets them leave.                                                                                      |
| **Collisions**     | Whether layers bump into each other. On by default.                                                                                                                                                                                                    |
| **Pointer**        | Makes the visitor's cursor pull layers towards it (Attract) or push them away (Repel). On a phone it works while a finger is down and never stops the page scrolling. None by default.                                                                 |
| **Strength**       | How hard the pointer pulls or pushes. Shown when Pointer is on.                                                                                                                                                                                        |
| **Reach**          | How far from the pointer it acts, in pixels. Shown when Pointer is on.                                                                                                                                                                                 |
| **Start in View**  | Waits until the World is well on screen before anything moves, so visitors see the opening motion. Off by default: it starts as soon as any of it shows.                                                                                               |
| **Adopt Layers**   | On (the default), every layer directly inside the Stage moves. Off, only layers in a Particle move.                                                                                                                                                    |
| **Layers**         | The settings every layer moved by Adopt Layers gets: the same controls as a Particle, below, Sounds included. Shown when Adopt Layers is on.                                                                                                           |
| **Layers: Sounds** | The sound settings every adopted layer gets, grouped as for a Particle: Sound, Volume and Edge Sound, below. See Sound.                                                                                                                                |
| **Name**           | Optional. Lets a Particle or Force placed outside the World join it.                                                                                                                                                                                   |
| **Label**          | Optional, empty by default. What screen readers call the World: they read it as one image and skip the layers inside. Leave it empty if the Stage holds links or buttons: with a Label, screen readers can't find them, though Tab still reaches them. |
| **On Settle**      | An event that fires when the World has settled: everything has stopped moving.                                                                                                                                                                         |
| **On Wake**        | An event that fires when something wakes a settled World, such as a visitor picking up a layer. Not for changes to its settings. Never fires before it first settles.                                                                                  |

A few layers overlapping in the Stage ease apart when the World starts, rather than popping. Many stacked on one spot burst apart fast, because the push from every overlapping pair adds up.

### Particle

| Control                  | What it does                                                                                                                                                                                                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Layer**                | The layer this Particle moves. Only one.                                                                                                                                                                                                                                                                                             |
| **Mass** (Set / By size) | Set (the default) gives it a mass of its own; By size makes its mass grow with its circle, from a Density. A heavier layer pushes lighter ones aside. Hidden when Fixed is on.                                                                                                                                                       |
| **Mass** (number)        | How heavy it is: 1 by default. Shown when Mass is Set.                                                                                                                                                                                                                                                                               |
| **Density**              | How heavy it is for its size, from 0.1 to 10. At 1, a layer whose circle is 100 px across has mass 1, one twice as wide has 4, and one half as wide a quarter. 1 by default. Shown when Mass is By size.                                                                                                                             |
| **Circle**               | The circle it collides at. Auto (the default) fits the layer's longer side; Manual lets you set its Size.                                                                                                                                                                                                                            |
| **Size**                 | The circle's width in pixels, from edge to edge: 80 by default. Shown when Circle is Manual.                                                                                                                                                                                                                                         |
| **Collides**             | Off, it passes through other layers. On by default.                                                                                                                                                                                                                                                                                  |
| **Fixed**                | It never moves, but others still bump into it, like an obstacle. Off by default.                                                                                                                                                                                                                                                     |
| **Wander**               | Makes it drift about by itself, turning as it goes. 0 (the default) is off; higher numbers drift harder. A World with a wandering layer never settles. Hidden when Fixed is on.                                                                                                                                                      |
| **Tether**               | Springs it back to where you placed it after it is pushed. Off by default. Hidden when Fixed is on.                                                                                                                                                                                                                                  |
| **Stiffness**            | How many times a second it bounces as it springs back, from 0.1 to 6. Higher is snappier; the World's Drag settles it. 2 by default. Shown when Tether is on.                                                                                                                                                                        |
| **Draggable**            | Visitors can pick it up and throw it, and it pushes others out of the way. A link inside still works when tapped, but not after a drag. On a phone, a swipe that starts on it drags it rather than scrolling. It shows the grab cursor, and grabbing while held, unless you set a cursor on it or a frame around it. Off by default. |
| **Sounds**               | The sounds it plays when it collides or bounces, grouped together: Sound, Volume and Edge Sound. See Sound.                                                                                                                                                                                                                          |
| **Sounds: Sound**        | A sound file it plays when it collides with another layer or bounces off the World's edge, louder the harder it collides or bounces. Empty (the default) is silent.                                                                                                                                                                  |
| **Sounds: Volume**       | How loud the hardest knocks are, from 0 to 1: 1 by default. Gentler knocks are quieter. Shown when it has a Sound or Edge Sound.                                                                                                                                                                                                     |
| **Sounds: Edge Sound**   | A sound file it plays when it bounces off the World's edge, instead of Sound. Empty (the default) plays Sound.                                                                                                                                                                                                                       |
| **World**                | Only needed when the Particle is outside a World: the World's Name.                                                                                                                                                                                                                                                                  |
| **On Collide**           | An event that fires when it bumps into another layer: once per bump, not continuously while they touch.                                                                                                                                                                                                                              |
| **On Bounce**            | An event that fires when it hits the World's edge and bounces off, once per hit, while Edges is Bounce. Gentle hits, slower than 100 pixels a second, are ignored, so a layer settling on the floor doesn't fire it over and over, and one resting there never does.                                                                 |

### Emitter

| Control                                                           | What it does                                                                                                                                                                                                                                    |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Count**                                                         | How many particles it makes, from 1 to 200. 30 by default.                                                                                                                                                                                      |
| **Min Size**                                                      | The smallest particle's width, edge to edge, in pixels, from 1 to 200. 10 by default.                                                                                                                                                           |
| **Max Size**                                                      | The largest particle's width. Sizes are picked evenly between the two. 40 by default.                                                                                                                                                           |
| **Colors**                                                        | Each particle is one of these, at random. Three by default, chosen to show on light and dark backgrounds. With none, particles are grey.                                                                                                        |
| **Seed**                                                          | The arrangement of sizes, colours and places. It stays the same while you change other controls; change it for a new one. 1 by default.                                                                                                         |
| **Start**                                                         | Centred (the default) starts every particle at the Emitter's centre, and they burst outwards. Random scatters them, each wholly inside the Emitter. They start still.                                                                           |
| **Mount**                                                         | All at once (the default), or Over time: added one after another, evenly, across Duration.                                                                                                                                                      |
| **Duration**                                                      | How long adding them takes, from 0.1 to 30 seconds: 3 by default. Only time the World is running counts: with Start in View it waits, and it pauses off screen. The World keeps running until the last is added. Shown when Mount is Over time. |
| **Mass** (Set / By size)                                          | By size (the default) makes bigger particles heavier, from a Density, so they push smaller ones aside. Set gives every particle the same mass. Hidden when Fixed is on.                                                                         |
| **Mass** (number)                                                 | Every particle's mass: 1 by default. Shown when Mass is Set.                                                                                                                                                                                    |
| **Density**                                                       | How heavy each particle is for its size: 1 by default, as for a Particle. Shown when Mass is By size.                                                                                                                                           |
| **Collides**, **Fixed**, **Wander**, **Stiffness**, **Draggable** | As for a Particle, for every particle it makes.                                                                                                                                                                                                 |
| **Tether**                                                        | Springs each particle back to where it started. Started Centred, they gather into a clump that wobbles when pushed. Off by default.                                                                                                             |
| **Sounds**                                                        | Sound, Volume and Edge Sound, as for a Particle, shared by every particle it makes. Each particle plays them as a layer of its own. See Sound.                                                                                                  |
| **World**                                                         | Only needed when the Emitter is outside a World: the World's Name.                                                                                                                                                                              |

Insert it at 300 × 300; it can be any fixed size, or Fill.

### Force

| Control      | What it does                                                                                                                                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Layer**    | Optional. A layer to show, drawn at its own size and centred on the Force. Only one. Without it, the Force is invisible on the published site.                                                                    |
| **Mode**     | Attract (the default) pulls layers towards the Force; Repel pushes them away.                                                                                                                                     |
| **Strength** | How hard it pulls or pushes. Strongest at the centre, fading to nothing at the edge of its reach. With Reach Unlimited it pulls this hard at any distance, so a lower Strength usually suits it. 2000 by default. |
| **Reach**    | Limited (the default) stops at Distance. Unlimited pulls every layer in its World, however far away, so layers pushed out of a World with Edges None come back.                                                   |
| **Distance** | How far from its centre it acts, in pixels. 200 by default. Shown when Reach is Limited.                                                                                                                          |
| **World**    | Only needed when the Force is outside a World: the World's Name.                                                                                                                                                  |

### Tilt

| Control         | What it does                                                                                 |
| --------------- | -------------------------------------------------------------------------------------------- |
| **Off**         | Optional. The layer to show while Tilt is off. Only one.                                     |
| **On**          | Optional. The layer to show while Tilt is on. Only one.                                      |
| **Unavailable** | Optional. The layer to show where Tilt cannot work. Left empty, the button disappears there. |
| **Label**       | The button's name for screen readers. "Tilt gravity" by default.                             |
| **Preview**     | On the canvas only: which slot to show, Off, On or Unavailable. Off by default.              |

Events: **On Turn On**, **On Turn Off** and **On Unavailable** fire when the button appears, for Tilt's state then, and whenever Tilt changes, whichever Tilt button changed it.

Insert it at 44 × 44; set it to Fit to take its layer's size, or give it a size of its own.

## For maintainers

- `src/`: the component sources. Each file whose name starts with a capital is one Framer component; the others are helpers. They import the engine only by package name (`decaf-physics`, `decaf-physics/react`), as an outside consumer would.
- `scripts/generate.ts`: writes the paste-ready files into `generated/` (see `docs/adr/0001`). Run it with `pnpm generate` here, or `pnpm framer` from the repo root.
- `generated/`: not committed. One shared code file holding the engine and bindings, plus one code file per source file, importing the shared file as a local Framer code file. Paste each into a Framer code file of the same name.
- `NOTES.md`: what has and has not been checked in Framer, and exactly what to test.
- `docs/adr/`: decisions about this folder.
