---
id: TASK-002
title: API, config, mock and benchmark data
status: done
priority: P0
depends_on: []
updated: 2026-12-11
---

# TASK-002 — API, config, mock and benchmark data

## Scope
`config.js`, `api.js`, `benchmarks.json` only, built to `SUBAGENT-CONTRACT.md` by Builder B (Iceman Free).

## Acceptance criteria
- Exact exports; `api.js` has no DOM/localStorage; mock makes no network calls.
- Real fetch contract, 45 s timeout, AbortSignal merging, normalized shapes, Arabic errors.
- Deterministic mock passes the sample scenario: formal >80 flagged, colloquial <20 untouched, score drops, only flagged rewritten.
- Valid placeholder benchmark JSON, clearly labeled.

## Log
- 2026-12-11 — Launched.
- 2026-12-11 — Delivered. Lead verification: syntax + JSON parse pass; UTF-8 BOM-free; mock sample detect 60.6 → humanize 19.5, only ids 0/2 rewritten; real-response normalization, HTTP detail mapping, malformed rejection, config URL rules all pass; no fetch in mock.
- 2026-12-11 — Browser integration: mock detect/humanize, settings persistence, threshold reclassification and benchmark placeholder warning verified. API URL validation is also checked again on drawer close.
