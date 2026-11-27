# An adopting claim says what Adoption does while its child is free

Adoption holds an adopting claim on each child for as long as the child is among the children it adopts, and gives it what to do while the child is free. Each time the claim goes live, Claims starts that with something that moves the child; each time the claim is let go, Claims stops it. Only Claims decides when: a strong claim on the child, a strong claim or a live adopting claim inside it, or an earlier adopting claim on it, lets the child go. An attachment never holds a claim it might have to give up.

We chose this so that Let go lives in one module. Before, Adoption discounted its own claim, relied on being told about that claim before it had recorded the child, had to forget a child before detaching it, and got the place a let-go child was left in back through a second attach function. #48, #49 and #50 each had to change Claims, Adoption and the attachment together.

## Consequences

- When an adopting claim starts live, what Adoption gave it starts within the call that makes it. It is the one thing a claim does during its own making, and it is given only what moves the child, never the claim being made.
- A child taken back after being let go gets a new particle, as before.
- Claims watches each adopted child and everything inside it, so a World adopting its children has two MutationObservers where it had one.

## Considered options

- **Adoption holds the claim and an attachment borrows it.** Adoption reads whether the claim is live and attaches or detaches to match. Rejected: Adoption still pairs each claim with an attachment and drives the cycle itself, and the whole claim crosses into the attachment, which needs only a way to move the element.
- **The attachment holds the claim and pauses while let go.** Rejected: a child taken back would keep its old particle, so `adoption.particles`, and any Spring made on that particle, would carry across Let go, which changes behaviour. It also gives the attachment a paused state on top of joining a World, leaving one and dragging. Making a fresh particle on resume turns it back into the first option.
