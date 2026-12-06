# decaf-physics

A small 2D particle physics engine that lets DOM elements on a web page move as particles, for React and Framer.

## Language

### Simulation

**World**:
One independent simulation: a set of particles, the forces and constraints acting on them, and the bounds they live in.
_Avoid_: Scene, physics, engine instance

**Particle**:
A circular body with a position, mass and radius. It is the only kind of body.
_Avoid_: Body, node, ball

**Radius**:
The radius of a particle's collision circle. It fits the element's longer side unless one is given.
_Avoid_: Size (a circle's diameter)

**Collision circle**:
The circle a particle collides as, centred on it. Its radius is the particle's Radius and its width is its Size. Framer's **Circle** control chooses whether it fits the layer's longer side (Auto) or takes a Size (Manual).
_Avoid_: Hitbox, hit area, bounds

**Size**:
The diameter of a circle, such as an emitted particle's. Never its radius.
_Avoid_: Radius, diameter

**Density**:
How heavy a particle is for its size. A particle given a density has a mass that grows with the area of its collision circle, measured against a 50px radius; one given a mass keeps it whatever its size.
_Avoid_: Weight, heaviness

**Fixed particle**:
A particle that never moves, but that other particles still collide with and attach to.
_Avoid_: Static, pinned, locked

**Draggable**:
Said of a particle a pointer can pick up and throw. While picked up it is a Held particle.
_Avoid_: "Set to drag" (Drag is the world's resistance)

**Held particle**:
A particle being dragged by a pointer; it behaves as fixed until released.
_Avoid_: Grabbed, pinned

**Force**:
Anything that pushes particles during a step, such as gravity, wander, a spring or an attractor's pull.
_Avoid_: Behaviour

**Constraint**:
Anything that corrects particle positions after they have moved, such as collision or edges.
_Avoid_: Behaviour

**Step**:
One advance of a world by a given amount of time: forces, then movement, then constraints.
_Avoid_: Tick, update, frame

**Drag**:
The world-wide resistance that slows every particle, and the reason a world settles.
_Avoid_: Viscosity, friction, damping

**Wander**:
A force that makes one particle drift in a slowly turning random direction.

**Spring**:
A force that pulls two particles towards a set distance apart. It carries them past that distance and back, like a real spring, until drag brings them to rest.

**Tether**:
A spring between a particle and its home, so it springs back after being pushed.
_Avoid_: Anchor, return spring

**Edges**:
What happens to a particle at the world's bounds: nothing, bounce, or wrap.
_Avoid_: Walls, boundaries

**Settled**:
The state of a world in which every particle has been nearly still for a short while. A settled world sleeps until input wakes it.
_Avoid_: Idle, at rest, asleep

**Collision**:
The moment two particles start touching, when they push apart. It is reported once per contact, with its Closing speed, not for every step they stay in contact; particles that stay touching are only eased apart, never knocked apart again. Not a Bounce, which is off the world's edge.
_Avoid_: Hit, contact, overlap

**Closing speed**:
The speed at which two particles approach each other along the line between their centres, at the moment they start touching.
_Avoid_: Impact speed, relative velocity

**Bounce**:
The moment a particle hits the world's edge and is sent back. Reported once per hit, with its speed and the edge it hit; not while the particle rests against the edge. It happens only when Edges is set to bounce.
_Avoid_: Bounce for two particles meeting (that's a Collision), wall hit, rebound

### Elements

**World element**:
The DOM element whose box is a world's bounds. Its descendants join that world.
_Avoid_: Container, stage

**World name**:
A name a world can be listed under, so an element outside its World element can join it. One world holds a name at a time; others with the same name wait their turn.
_Avoid_: Channel, id, key

**Attachment**:
The link that makes one DOM element a particle: the element is measured, a particle is created for it, and the element then follows the particle.
_Avoid_: Binding, registration

**Claim**:
What an attachment, an attractor, an Emitter or Adoption holds on its element while it lasts. A particle's claim is what lets it move the element; an attractor's claim only says the element pulls; an Emitter's claim only says particles are made there. All three are strong claims: they never give way. An element may hold several claims, and a child with a strong claim or a live adopting claim on or inside it is not free for adoption.
_Avoid_: Mark, lock, hold (reserved for dragging)

**Adopting claim**:
The claim Adoption holds on a child for as long as the child is among the children it adopts. It is live, moving the child as a particle, while the child is free; it is let go while another claim is on or inside the child, and live again once none is. A let-go adopting claim counts as no claim at all.
_Avoid_: Yielding claim, weak claim

**Wrapper**:
The element an attachment moves. The designer's content sits inside it, untouched.

**Home**:
Where layout placed an attached element, with the element's own CSS `transform`, `rotate` and `scale` left out, except for Framer's centring translate (ADR 0006). It is the particle's starting position, unless the element already had an inline `translate` when it was attached, and the point a tether returns to.
_Avoid_: Origin, anchor, rest position

**Stage**:
The single frame, or Emitter, a designer connects to a World in Framer. It lays out its contents, and only its direct children can become particles.
_Avoid_: Connected content, container, canvas

**Adoption**:
A world attaching each direct child of one element (in Framer, the Stage) as a particle with the world's default settings. It goes one level deep, so a child's own contents always stay together.

**Let go**:
Adoption ceasing to move a child because something on or inside it has become a particle or attractor of its own. The child stays where it was.
_Avoid_: Release (reserved for dragging), yield, detach

**Emitter**:
An element that makes its own particles: plain circles, each given a random size and one of a set of colours, started all at once or one after another over a while. It joins the World whose Stage it sits in, or one it names, or is itself a World's Stage.
_Avoid_: Spawner, generator, swarm, source

**Emitted particle**:
A particle an Emitter made. It takes its settings from its Emitter, never from the settings a World gives the layers it adopts.

**Attractor**:
An element whose current on-screen position pulls particles towards it, or pushes them away when its strength is negative.
_Avoid_: Force (reserved for the general term), repeller, magnet

**Reach**:
How far an attractor's pull extends from it. The pull fades to nothing at that distance. An attractor with unlimited reach pulls equally at any distance.
_Avoid_: Radius (reserved for a particle's size), range

**Pointer force**:
A world's built-in attractor that follows the mouse or a touch.

**Tilt**:
How far and which way the visitor's phone leans away from flat. A world can take its gravity from it: none when the phone lies flat, full strength when it stands upright. It is on or off for the whole site at once, by the visitor's choice.
_Avoid_: Motion, orientation, accelerometer, gyro

**Tilt gravity**:
The gravity a world following Tilt takes from it while Tilt is on: the part of real gravity lying along the screen, so zero when the phone lies flat and the world's Tilt Strength when it stands upright, pointing towards the floor, or away from it when the Tilt Strength is negative, so things rise like bubbles. Before Tilt's first reading, and while it is off, the world uses its own gravity.

### Sound

**Sound**:
A file a layer plays when it has a Collision or a Bounce, louder the faster it was going.
_Avoid_: Audio, sample, clip

**Page's audio**:
Whether the page's Sounds can be heard at all: waiting until the visitor's first gesture, such as a tap, click or key press, then on. One for the whole page, shared by every World.
_Avoid_: Sound (that's a file), volume
