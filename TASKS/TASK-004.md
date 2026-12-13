---
id: TASK-004
title: Integration, browser QA and responsive validation
status: done
priority: P0
depends_on: [TASK-001, TASK-002, TASK-003]
updated: 2026-12-11
---

# TASK-004 — Integration & browser QA

## Checklist
- [x] Review each builder's files against the contract; no missing IDs/exports.
- [x] Fix integration mismatches with the smallest correct changes.
- [x] `node --check` all JS; parse `benchmarks.json`.
- [x] Serve locally; console clean; mock detect on sample; telemetry/ring/filters/annotations correct.
- [x] Edit toggle, paste auto-annotate, typing behavior, threshold reclassification.
- [x] Hover/click cross-pane sync, stepper, active badge placement.
- [x] Humanize loading → verified delta → ring → copy toast; retry path.
- [x] Settings persistence, invalid URL, mock toggle, test connection, benchmark modal/retry.
- [x] Error paths: invalid API URL/CORS/timeout simulation.
- [x] Responsive 1440/1024/768/390; no horizontal overflow; mobile action bar.
- [x] Keyboard-only pass; focus visible; aria states; reduced motion.
- [x] Confirm no external JS/CSS frameworks and relative asset paths.

## Log
- 2026-12-11 — Waiting on builders.
- 2026-12-11 — Builders delivered; lead applied four integration fixes (settings Done, badge clamp, ordinal copy, ring number) plus favicon/short-viewport CSS.
- 2026-12-11 — Headless Chrome E2E (CDP, Node 22): **117/117** across initial state, sample detect 60.6 → humanize 19.5, selective rewrites, filters, tooltip, cross-pane sync, copy toast, benchmarks placeholder warning, invalid settings, threshold reclassification, mock/real error paths, keyboard, 20k guard, reload rehydration, and 1440/1280/1024/768/390 + 1440×650 layouts. No page exceptions and no unexpected console errors.
- 2026-12-11 — Lighthouse in-app browser: Accessibility 100, Best Practices 100, SEO 100, no failing audits.
- 2026-12-11 — User requested a full-bleed shell (no sage presentation frame) and a separate landing page. Removed the frame, moved the tool to `app.html`, added a JS-free landing (`index.html` + `landing.css`). E2E extended and re-run: **133/133**, including landing 1440/390, CTA targets, and the app→landing brand link; Lighthouse 100/100/100 on both pages with zero console errors.
