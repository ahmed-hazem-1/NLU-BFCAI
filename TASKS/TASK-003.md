---
id: TASK-003
title: Application orchestration
status: done
priority: P0
depends_on: [contract]
updated: 2026-12-11
---

# TASK-003 — Application orchestration

## Scope
`app.js` only, built to `SUBAGENT-CONTRACT.md` by Builder C (SubQ Savant 1.4 Free).

## Acceptance criteria
- Full state machine, debounced detection, stale-request guarding, safe chunk mapping/rendering.
- Edit/annotated switching, paste auto-annotate, filters, cross-pane sync, stepper.
- Selective humanization, verified delta/ring, copy/toast, settings persistence/testing, lazy benchmarks.
- Defensive init, Arabic errors, keyboard support, no unsafe API text injection.

## Log
- 2026-12-11 — Launched (paid model failed; relaunched free).
- 2026-12-11 — First delivery landed. Lead E2E: 80/96 checks on first pass; all core flows work (sample detect 60.6, humanize 19.5, selective rewrites, delta, copy toast, benchmarks, keyboard).
- 2026-12-11 — Builder froze the file and reported: `node --check` pass, imports match, 81/81 bound IDs present, offset-free mapping verified in Node against the real mock; no innerHTML usage.
- 2026-12-11 — Lead fixes on top of the frozen file: `#settingsDoneBtn` now validates the URL and keeps the drawer open on failure; active chunk badge clamps inside the pane body; ordinal wording changed to «الجزء رقم n» in tooltip and aria-label; connection state flips to error on network/timeout in mock-off mode. Final E2E 117/117.
