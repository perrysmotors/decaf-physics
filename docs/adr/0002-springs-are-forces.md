# Springs are Forces, not Constraints

A spring or tether pulls its particles with an acceleration during a Step, as a Force, and is added to `world.forces`. It does not correct their positions after they move, as collision and edges do.

We chose this so that a spring stays springy and plays out the same whatever the Step length. A spring that corrects positions is the usual choice in an engine built on Verlet, but Verlet turns each correction into speed, and how much speed depends on the Step length: the same spring overshoots and rings differently at 1/60 s and 1/240 s Steps. Correcting the previous position as well removes that speed, but then the spring only eases its particles home and never bounces, which is not what a tethered element should do. Treated as a Force, the spring's stiffness becomes bounces per second, its overshoot is real momentum, and World drag brings it to rest. Moving springs back into the Constraints would bring the Step-length dependence back.
