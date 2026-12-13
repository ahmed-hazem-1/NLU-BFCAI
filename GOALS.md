# GOALS — مِرصد (NLU-BFCAI)

## North star
Ship an editorial, Arabic-first **AI Text Detector & Selective Humanizer** as a zero-build static frontend for GitHub Pages, speaking to a FastAPI model server on Hugging Face Spaces, with a fully functional offline demo mode.

## Success criteria
- Landing page (`index.html` + `landing.css`) and the tool (`app.html`) sharing one design system; CTA opens the tool as a separate page.
- App runtime stays dependency-free: `styles.css`, `config.js`, `api.js`, `app.js`, `benchmarks.json`.
- 600 ms auto-detection on input/paste; RTL layout following the Dribbble plagiarism-checker reference (white cards, centered score bar, two-pane comparison); the tool stays full-bleed, the mint gradient lives on the landing only.
- End-to-end mock flow works offline: detect → annotate → selective humanize → re-verify → copy.
- Real API contract supported; settings persist in `localStorage`; informative Arabic error recovery.
- Benchmarks drawer loads local JSON; placeholder data clearly labeled.
- Keyboard-accessible, reduced-motion aware, no horizontal overflow at 390 px.
- Independent review passes after integration.

## Non-goals
- Backend/model training or changes to the HF Space.
- Accounts, persistence of user texts, file upload, streaming, dark mode, multi-page routing.
- External UI frameworks, CSS libraries, build tooling, or runtime dependencies.

## Constraints
- Pure HTML5, CSS3, ES modules; Google Fonts only (Inter + IBM Plex Sans Arabic).
- RTL Arabic primary; input pane on the right, output on the left.
- GitHub Pages subpath-safe relative URLs; HTTPS API only.
- No fabricated benchmark claims: placeholders must be visibly marked.

## Current focus
Delivered. Landing + tool are live locally; next step is deployment to GitHub Pages and replacing placeholder benchmarks with measured results.

## Session log
- 2026-12-11 — Plan approved; shared contract created; tracker created.
- 2026-12-11 — Paid-model sessions blocked by zero balance; relaunched builders on free models (Muse Ember 1.1 / Iceman / SubQ Savant 1.4).
- 2026-12-11 — Builder A (UI) delivered 86/86 IDs and 66 tokens; static review passed. Builder B (API) delivered; independent smoke test passed: detect 60.6 → humanize 19.5, 2 rewrites only, formal/colloquial separation, error mapping, zero mock fetches.
- 2026-12-11 — Builder C delivered app logic and froze it after a monitor request; imports/IDs cross-checked, mock mapping reproduced in Node.
- 2026-12-11 — Lead integration: fixed settings Done validation, active-badge clamping, RTL ordinal wording, hidden the illegible ring number, added favicon and short-viewport scroll. Browser E2E 117/117 across 1440/1280/1024/768/390 plus 1440×650; Lighthouse 100 a11y / 100 best-practices / 100 SEO, zero console errors.
- 2026-12-11 — User feedback: the sage «presentation frame» from the design mock was reading as app chrome. Removed it entirely — full-bleed white shell, no floating card, no radius/shadow.
- 2026-12-11 — Added a separate landing page (`index.html` + `landing.css`) and moved the tool to `app.html`; brand links back home. Landing CTAs and the app are now verified as two pages.
- 2026-12-11 — Independent review (Flint 1.1 Free) returned 7 findings. Fixed the real timeout misclassification in `api.js`, Arabic letter-spacing on landing micro-labels, and added a landing `<noscript>`. Dismissed theme-color, hidden ring number, tooltip wording and landing focus findings with evidence (user-requested white shell; design spec gauge has no inner number; RTL bidi; global `:focus-visible` already applies).
- 2026-12-11 — Final gate: E2E 133/133, Lighthouse 100/100/100 on both pages, zero console errors, no overflow at 390. Handoff complete.
- 2026-12-13 — User reported the landing could not scroll and looked cropped. Root cause: the desktop `body { height:100dvh; overflow:hidden }` rule in `styles.css` applied to the landing too. Scoped it to `body.app-page`; the app keeps its fixed desktop frame, the landing scrolls. E2E 135/135 (added vertical-scroll and scroll-to-footer checks).
- 2026-12-13 — Pushed the frontend to `github.com/ahmed-hazem-1/NLU-BFCAI` on `main`, merging the existing notebook/README history; combined README keeps the team section and the frontend docs. GitHub Pages is not enabled yet.
- 2026-12-13 — Restyle to match the Dribbble plagiarism-checker reference: Inter + IBM Plex Sans Arabic, breadcrumb top bar with the primary action at the end, centered score/legend bar, centered small pane labels, softer highlights. Landing hero rebuilt as a centered intro above a browser-style window on the mint backdrop. Mock/demo flow and all element IDs unchanged.
- 2026-12-13 — User feedback on the restyle: the tool must not float on a backdrop (full-bleed again); landing navbar is now see-through frosted glass over the hero; the mint gradient runs top-to-bottom (white at the top, soft blurred mint lower down).
