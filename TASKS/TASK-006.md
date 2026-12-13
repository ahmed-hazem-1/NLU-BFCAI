---
id: TASK-006
title: Deployment docs and final handoff
status: done
priority: P1
depends_on: [TASK-004, TASK-005]
updated: 2026-12-11
---

# TASK-006 — Deployment docs & handoff

## Acceptance criteria
- README: local run, GitHub Pages deployment, HF Space/CORS setup, config UI, API contract, benchmark schema, known limitations.
- Remove temporary build contract or clearly mark it internal.
- Final report: files, verification evidence, screenshots summary, open risks, next steps.
- Update `GOALS.md` session log and task statuses.

## Log
- 2026-12-11 — Queued.
- 2026-12-11 — README updated for the two-page split: local run (`/` landing, `/app.html` tool), Pages deployment, file table, API contract, CORS, benchmark placeholder warning, limitations.
- 2026-12-11 — `SUBAGENT-CONTRACT.md` marked as an internal temporary contract with a post-build note that the app shell lives in `app.html`.
- 2026-12-11 — Final evidence: E2E 133/133; Lighthouse 100/100/100 on landing and app; zero console errors; HTTP 200 on `app.html`; `node --check` clean; HTML tag/ID audit clean; mock sample 60.6 → 19.5 with only 2 rewrites.
- 2026-12-11 — Handoff summary delivered to the user in Arabic.
