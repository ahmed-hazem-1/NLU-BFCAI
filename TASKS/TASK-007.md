---
id: TASK-007
title: Landing page and full-bleed redesign
status: done
priority: P0
depends_on: [TASK-004]
updated: 2026-12-11
---

# TASK-007 — Landing page & full-bleed redesign

## User request
1. Remove the sage presentation frame behind the app (it came from the design mock, not the product); the tool should fill the screen with a white background.
2. Add a short landing page first; its trial CTA opens the tool as a separate page.

## What changed
- `styles.css`: `.app-frame` is plain canvas, no padding/gradient; `.app-shell` has no max-width, radius, or shadow; desktop height is `100dvh`; tablet frame padding is bottom-only for the fixed action bar; body background is `--bg-canvas`.
- `index.html` is now the landing (JS-free) with `landing.css`; the previous app shell moved to `app.html`.
- `app.html` brand is a link back to `index.html`.
- Landing: hero, static split-pane preview, 3 steps, 4 features, benchmark transparency note, final CTA, footer. Reuses `styles.css` tokens and components.

## Verification
- E2E 133/133, including landing at 1440/390, CTA targets, brand back-link, no overflow.
- Lighthouse 100 accessibility / 100 best practices / 100 SEO on both pages; zero console errors.
- Reviewed at 2× zoom: preview typography has 25 px line-height, no overlap.

## Log
- 2026-12-11 — Delivered after user feedback.
- 2026-12-13 — Follow-up: the landing inherited the app's desktop `overflow:hidden`/`height:100dvh` rule and could not scroll. Scoped that rule to `body.app-page`; added E2E checks for vertical scroll and reaching the footer. 135/135.
- 2026-12-13 — Published to `github.com/ahmed-hazem-1/NLU-BFCAI` (`main`).
