---
id: TASK-001
title: UI shell + design system
status: done
priority: P0
depends_on: []
updated: 2026-12-11
---

# TASK-001 — UI shell + design system

## Scope
`index.html`, `styles.css` only, built to `SUBAGENT-CONTRACT.md` by Builder A (Muse Ember 1.1 Free).

## Acceptance criteria
- Every contract ID exists exactly once; all required SVG symbols present.
- All exact design tokens defined; typography/RTL rules enforced.
- Desktop split panes, tablet/mobile collapse, mobile action bar, native dialogs.
- Complete states: empty/loading/error, chunk AI/human/rewritten/peer/active, filter modes, API status, score bands.
- Benchmarks injected markup classes styled; reduced motion; visible focus; no horizontal overflow.

## Log
- 2026-12-11 — Launched.
- 2026-12-11 — Delivered. Lead static review: 86/86 required IDs, 66 tokens, balanced HTML/CSS, responsive rules present.
- 2026-12-11 — Browser integration: pane order, typography, filters, chunks, dialogs and responsive collapse verified. Design deviation kept: the pane header stacks a title above the micro-label, so it exceeds the spec's 40 px tier; the extra height buys clearer Arabic labels and does not break the layout. Lead fix: hid the 7 px number inside the 28 px ring (illegible and not in the spec) and added a short-viewport scroll fallback.
