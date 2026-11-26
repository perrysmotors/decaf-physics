# Coding standards

The judgement calls review enforces. Anything a check can catch lives in the check instead (`pnpm check`: types, tests, `eslint.config.js`, `tooling/check-glossary.js`), so it is not repeated here. When review catches a mechanical slip, add a check for it rather than a rule here.

## Words

Use `GLOSSARY.md`'s terms, in code as in prose: identifiers, comments, test names and docs. Each term's _Avoid_ list is a rule. `check-glossary.js` bans only the phrases that are never right; the rest (_frame_, _body_, _container_, _update_…) have plain meanings too, so review decides. A type or function named after an avoided word (`type Frame`, `bodyOf`) is a finding; a plain use of the word in its everyday sense (an animation frame, `document.body`) is not.

When review finds a phrase that is never right in this repo, add it to `AVOID` in `tooling/check-glossary.js`.

## Decisions

A change must agree with the ADRs in `docs/adr/`. One that reverses an ADR needs a new ADR saying so; the diff alone is a finding. ADR 0001 is the one most often broken by accident: a World is found through the DOM, so a `WorldContext` or a hook to find one is a finding.

## Framer

A change to how the Framer components behave on the canvas, in preview or on a published site adds or updates its entry in `framer/NOTES.md`, with what to test. "Result" stays "not yet checked" until the owner has checked it.
