## Agent skills

### Issue tracker

Issues and specs live in this repo's GitHub Issues (`perrysmotors/decaf-physics`), via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels are used as-is: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Looking at the demo

Use the Safari MCP to see and drive the demo (`pnpm dev`). Safari allows one automation session at a time, so when several agents run at once, each uses `pnpm look` (headless Chrome) instead.
