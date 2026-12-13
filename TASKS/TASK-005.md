---
id: TASK-005
title: Independent code and design review
status: done
priority: P1
depends_on: [TASK-004]
updated: 2026-12-11
---

# TASK-005 — Independent review

## Scope
Spawn a reviewer with a different model after integration. Review against the original brief, `Design.md`, and the contract.

## Acceptance criteria
- Findings categorized P0/P1/P2 with file:line references.
- Verify XSS safety, request races, DST/score formatting, RTL number isolation, accessibility semantics.
- Lead triages, fixes P0/P1, reruns QA, documents remaining risks.

## Log
- 2026-12-11 — Queued.
- 2026-12-11 — Independent review by Flint 1.1 Free (different model), read-only. It re-ran syntax checks, token audit and the E2E harness (133/133) and returned 7 findings. Triage:
  - **[P2, fixed] Real API timeout reported as `network`.** `controller.abort(new DOMException('Timeout','TimeoutError'))` produced an error name the old `isAbortError` did not match. Now a `timedOut` flag plus `isTimeoutError()` maps it to the `timeout` ApiError. Node probe: TimeoutError → `timeout`, code `timeout` → `timeout`, TypeError → `network`.
  - **[P3, fixed] Arabic letter-spacing in the landing micro-labels.** Removed `.08em`/`.06em` from `.eyebrow` and `.preview__label`; Latin `brand-sub` keeps its tracking. (The global `:lang(ar)` zero rule is overridden by later equal-specificity rules, so this was real.)
  - **[P3, fixed] Landing had no `<noscript>`.** Added an Arabic note: the landing works without JS, the workspace needs it.
  - **[P1, dismissed] `theme-color` #FFFFFF instead of #A7C7BE.** The sage value belonged to the optional presentation frame the user explicitly asked to remove; browser chrome must match the new full-bleed white shell.
  - **[P2, dismissed] hidden `#scoreRingValue`.** The design spec defines the gauge as a 28×28 donut “paired with 79.8% Match”, with no inner number. A 7 px number inside a 28 px ring was illegible; the value is exposed in `#scoreValue`/`#mobileScore`. Hiding it follows the design spec over the draft contract.
  - **[P3, dismissed] tooltip `الجزء رقم n` vs contract `الجزء #n`.** The contract string was the bug: `#` after an Arabic word renders as `1#` under RTL. The natural Arabic form removes the bidi artifact.
  - **[P2, dismissed] no landing focus styles.** `landing.css` loads after `styles.css`, whose global `:focus-visible` outline applies to every landing link/button. Verified in the browser.
- 2026-12-11 — After fixes: full E2E 133/133, Lighthouse 100/100/100 on both pages, zero console errors, no horizontal overflow.
