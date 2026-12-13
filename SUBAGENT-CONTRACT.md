# مِرصد — Subagent Build Contract (temporary)

> **Update 2026-12-11 (post-build):** the user added a landing page. The app shell moved from `index.html` to **`app.html`**; `index.html` is now a static landing page styled by `landing.css`. Every `index.html` reference below means `app.html` for the tool. The build contract is otherwise unchanged.

Shared source of truth for the three parallel builders. **Read this fully before writing code.** Also read `A:\downloads for edge\design-system-specification.md` for the design system.

Product: Arabic AI-text detector + selective humanizer. Pure HTML5/CSS3/ES-module JavaScript. No frameworks, no build tools, no CDN scripts. Deployable at a GitHub Pages subpath (all asset paths relative, e.g. `./styles.css`).

## Non-negotiable rules

1. Only write the files assigned to you below. Do not create, modify or delete anything else. Do not touch `SUBAGENT-CONTRACT.md`.
2. Do not start servers, browsers, install packages, or run formatters. You may run `node --check` on JS files you own.
3. No `innerHTML` with API/user text; use `textContent` / DOM nodes. The API layer itself has no DOM access.
4. UI is Arabic-first, `<html lang="ar" dir="rtl">`. Input pane is visually on the **right** (first in DOM), output pane on the left. All Arabic prose: `dir="rtl" lang="ar"`, line-height 2.05–2.2.
5. Use Google Fonts only: Cairo + Inter. All icons inline SVG. No raster images, no icon libraries.
6. All UI copy in Arabic except technical metrics (`F1`, `AI`, `API`).
7. Accessibility is part of done: native dialogs, aria labels/state, keyboard access, visible focus, reduced motion.
8. Never invent a backend health endpoint. API contract is exactly `POST /detect`, `POST /humanize`.

## File ownership

| Builder | Files |
|---|---|
| A — UI/CSS | `index.html`, `styles.css` |
| B — API/config/data | `config.js`, `api.js`, `benchmarks.json` |
| C — application logic | `app.js` |

`README.md`, integration fixes, and QA are owned by the lead agent later. Do not write them.

## Visual direction

Editorial paper UI on a soft sage backdrop (`#A7C7BE` base), a white app window/sheet, hairline dividers, flat document panes, warm coral AI highlights, apricot rewritten highlights, emerald human/success accents. Reference: split-pane document comparison with a telemetry strip and a circular score gauge. Keep it dense but calm, 1px borders, subtle derived shadows only on the outer shell/dialogs/toasts.

Exact tokens (must all exist as CSS custom properties in `styles.css`):

```
--bg-canvas:#FFFFFF; --bg-subtle:#F9FAFB; --bg-muted:#F3F4F6; --bg-app-backdrop:#A7C7BE;
--border-hairline:#E5E7EB; --border-control:#D1D5DB; --border-focus:#0F766E;
--text-primary:#111827; --text-body:#1F2937; --text-secondary:#4B5563; --text-muted:#6B7280;
--ai-dot:#EF6B6B; --ai-fill:rgba(239,107,107,.16); --ai-fill-solid:#FDECEC;
--ai-selected-fill:rgba(217,45,32,.24); --ai-selected-solid:#FBD5D5; --ai-badge:#D92D20;
--para-dot:#F6A654; --para-fill:rgba(246,166,84,.22); --para-fill-solid:#FEF0DF;
--para-selected-fill:rgba(234,138,46,.30); --para-selected-solid:#FDE3C3; --para-badge:#D97706;
--human-dot:#10B981; --human-fill:#ECFDF5; --human-text:#059669;
--gauge-accent:#C83232; --gauge-mixed:#D97706; --gauge-human:#059669;
--action-primary:#0E7C94; --action-primary-hover:#0B6478; --action-primary-divider:#0A5D70;
--action-secondary-bg:#FFFFFF; --action-secondary-hover:#F9FAFB; --action-secondary-text:#374151;
--status-ready-bg:#ECFDF5; --status-ready-text:#059669;
--status-published-bg:#EFF6FF; --status-published-text:#2563EB;
--status-new-bg:#E0F2FE; --status-new-text:#0284C7;
--font-arabic:'Cairo','IBM Plex Sans Arabic',Tahoma,sans-serif;
--font-latin:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
--space-1:4px; --space-2:8px; --space-3:12px; --space-4:16px; --space-5:24px; --space-6:32px; --space-7:40px; --space-8:48px;
--radius-highlight:3px; --radius-chip:4px; --radius-control:6px; --radius-card:8px; --radius-shell:12px; --radius-pill:999px;
--header-tier1:52px; --header-tier2:56px; --header-tier3:40px; --measure:65ch;
--shadow-shell:0 24px 80px rgba(17,24,39,.16),0 2px 8px rgba(17,24,39,.06);
--shadow-drawer:-24px 0 64px rgba(17,24,39,.18);
--shadow-toast:0 8px 24px rgba(17,24,39,.16);
--focus-ring:0 0 0 3px rgba(15,118,110,.18);
--ease-out:cubic-bezier(.22,1,.36,1);
```

Type scale: metric 20/700/1.2; metric suffix 18/400/1.2; doc title 18/700/1.4; subhead 14.5/700/1.45; body 14.5/400/1.7 Latin and 2.05 Arabic; controls 13/500/1.2; meta 12/400/1.4; micro label 10.5/600/1.2 (letter-spacing .06em for Latin only, **never** for Arabic); chunk badge 10/600/1. Numerals: Inter, `font-variant-numeric:tabular-nums`, wrapped `dir="ltr"` with `unicode-bidi:isolate`. Pane padding `32px 48px` desktop, 24/32 tablet, 20/16 mobile.

Score ring: inline SVG `viewBox="0 0 36 36"`, circle r=15.9155 (circumference 100), `stroke-dasharray:100`, track `--bg-muted`, progress stroke currentColor, rotated -90deg, `stroke-linecap:round`, 100% ring size 28px and stroke 4.5. `#scoreRing[data-band]` controls color: high=`--gauge-accent`, mixed=`--gauge-mixed`, human=`--gauge-human`, idle=`--text-muted`.

## Exact DOM contract

All IDs below must exist in `index.html`, with the described role. Additional wrappers/classes are welcome; the contract requires these IDs and key classes.

### Document head
- `lang="ar" dir="rtl"`, title `مِرصد — كاشف الذكاء الاصطناعي وإعادة الصياغة الانتقائية`, viewport, theme-color `#A7C7BE`.
- Google Fonts preconnect + one CSS link for Cairo 400/500/600/700 and Inter 400/500/600/700.
- `styles.css`; `<script type="module" src="./app.js"></script>`; `<noscript>` Arabic message.
- Inline SVG sprite with symbols (at minimum): `icon-sparkle`, `icon-settings`, `icon-chart`, `icon-copy`, `icon-edit`, `icon-check`, `icon-chevron-up`, `icon-chevron-down`, `icon-close`, `icon-refresh`, `icon-info`. Reuse via `<use href="#...">`.

### Global frame
- `.app-frame` (full viewport, sage gradient) → `.app-shell` (white sheet, max-width 1440px).
- `.skip-link` to `#workspace`.
- `#toastRegion.toast-region` with `aria-live="polite" aria-atomic="true"`.
- `#liveRegion.sr-only` with `aria-live="polite"`.
- `#chunkTooltip.chunk-tooltip[role="tooltip"]` hidden initially.
- `#activeChunkBadge.active-chunk-badge` hidden initially, text `محدد`.
- `#settingsDialog.settings-drawer[aria-labelledby="settingsTitle"]` and `#benchmarksDialog.benchmarks-modal[aria-labelledby="benchmarksTitle"]` (native `<dialog>`).

### Top bar (`52px`)
Brand working name `مِرصد` + micro `NLU-BFCAI`, inside `.brand`.
- `#benchmarksBtn` — text/icon button `نتائج التقييم`, `aria-haspopup="dialog" aria-controls="benchmarksDialog"`.
- `#apiStatusBtn` — status pill, `aria-haspopup="dialog" aria-controls="settingsDialog"`, with dot span and `#apiStatusText` (initial `وضع تجريبي`). `data-state` = `demo|idle|checking|connected|error`.
- `#settingsBtn` — icon-only gear, `aria-label="إعدادات الاتصال"`.

### Telemetry strip (`56px`)
- `#scoreRing` with `data-band="idle"`, containing the SVG with `#scoreRingProgress` and visible `#scoreRingValue`; initial `—`.
- `#scoreValue` visible 20px metric initial `—`; `#scorePhase` small label `بانتظار النص`.
- `#aiChunkCount` (initial 0), `#totalChunkCount` (initial 0): `{ai} أجزاء AI من أصل {total}`.
- `#filterGroup[role="group"][aria-label="تصفية الأجزاء"]` with exactly three buttons:
  - `#filterAll` `data-filter="all"`, text `الكل`, count `#filterCountAll`.
  - `#filterAi` `data-filter="ai"`, coral dot, text `ذكاء اصطناعي`, count `#filterCountAi`.
  - `#filterHuman` `data-filter="human"`, emerald dot, text `بشري`, count `#filterCountHuman`.
  - Each has `aria-pressed`, initial only `filterAll` = true; class `is-active`.
- `#humanizeBtn.btn.btn--primary` with sparkle icon and `#humanizeBtnLabel` text `إعادة صياغة الأجزاء المحددة`; disabled initially.
- `#mobileActionBar.mobile-actionbar` hidden on desktop, with `#mobileScore`, `#mobileScorePhase`, `#mobileHumanizeBtn`, `#mobileHumanizeBtnLabel` (same CTA).
- `#errorBanner.error-banner[role="alert"]` hidden, with `#errorBannerText`, `#errorRetryBtn`, `#errorSettingsBtn`, `#errorDismissBtn` (aria-label close).

### Workspace
`#workspace.workspace` containing two `<section class="pane">`, separated by a full-height hairline. DOM order: input first (RTL puts it on the right).

**Input pane**
- Heading micro-label `النص الأصلي · فحص الذكاء الاصطناعي`; title `#inputPaneTitle` = `النص المفحوص`.
- Controls: `#editToggleBtn` (hidden initially, label `تعديل النص`), `#showAnnotatedBtn` (hidden initially, label `عرض التظليل`), `#matchStepper` (hidden initially) with `#prevChunkBtn`, `#nextChunkBtn` (chevron up/down, aria-labels `الجزء السابق`/`الجزء التالي`), `#matchPosition` (`0 / 0`, dir ltr).
- Body `#inputPaneBody`:
  - `#editView` → label `.sr-only` for `#textInput` (textarea, `dir="rtl" lang="ar"`, placeholder `الصق نصاً عربياً هنا (حتى 20,000 حرف)…`, maxlength 20000, spellcheck=false) + counter `#wordCount` كلمة, `#charCount` حرف; buttons `#sampleBtn` (`لصق نص تجريبي`) and `#clearBtn` (`مسح`).
  - `#annotatedView.annotated-view.reading-prose` hidden, `dir="rtl" lang="ar"`.
  - `#detectLoading.pane-state` hidden, Arabic `جارٍ فحص النص…` + spinner.
  - `#inputEmptyState.pane-state.pane-state--empty` visible, concise instructions: paste or use sample, auto-scan after 0.6s.
- Footer: `#inputStatusLine` (`يبدأ الفحص تلقائياً بعد التوقف عن الكتابة`) and `#lastScanAt` (`آخر فحص: —`).

**Output pane**
- Micro-label `النسخة المعاد صياغتها · تحقق`; title `#outputPaneTitle` = `النص النهائي`.
- Controls: `#verifiedBadge` (`تم التحقق`, hidden, emerald check), `#deltaHeader` hidden, with `#deltaBefore`, `#deltaAfter` (percent values), `#deltaDrop` (e.g. `−64.3`), labels `قبل`/`بعد`.
- Body `#outputPaneBody`:
  - `#outputEmpty.pane-state.pane-state--empty` — inline SVG, title `لا توجد نسخة بعد`, body `ستظهر النسخة المعاد صياغتها هنا بعد الضغط على زر الصياغة.`, and a 3-item legend (AI / أعيدت صياغته / بشري).
  - `#outputLoading.output-skeleton` hidden, `aria-hidden="true"`, 4 shimmer lines.
  - `#outputError.pane-state.pane-state--error[role="alert"]` hidden, with `#outputErrorText` and `#outputRetryBtn` (`إعادة المحاولة`).
  - `#outputView.annotated-view.reading-prose` hidden, `dir="rtl" lang="ar"`.
- Footer: `#outputStatusLine` (`لم تُنشأ نسخة بعد`), `#copyBtn.btn.btn--secondary` disabled, copy icon + `نسخ النص النهائي`.

App footer inside the sheet: model chips `AraBERTv02` + `AraT5-base`, `عتبة التصنيف: 60%` (dynamic optional), tiny note `واجهة تجريبية — النتائج تعتمد على الخادم`.

### Settings drawer
Native dialog with form-like body:
- `#settingsTitle` `إعدادات الاتصال`; close `#closeSettingsBtn` aria-label `إغلاق`.
- `#apiUrlInput` type=url, `dir="ltr"`, placeholder `https://your-space.hf.space`, label `رابط خادم FastAPI`.
- `#apiUrlError.field-error` hidden.
- Switch row: `#mockToggle` checkbox, label text and `#mockStateLabel` (`مفعّل`/`متوقف`).
- Threshold: `#thresholdInput` range 30–90 step 1, `#thresholdValue` output `60%`, label `عتبة تصنيف الأجزاء`.
- `#testConnectionBtn` secondary, `#connectionResult` status text.
- `#resetSettingsBtn` ghost `استعادة الافتراضي`; `#settingsDoneBtn` primary `تم`.
- Helper text explains: mock mode works offline; empty URL forces mock.

### Benchmarks modal
- `#benchmarksTitle` `نتائج التقييم`; close `#closeBenchmarksBtn`; body `#benchmarksBody` initial loading state.
- App will inject this structure (style it): `.benchmarks-summary` with `.metric-tile` (`.metric-tile__value`, `.metric-tile__label`, optional `.metric-tile__hint`), `.model-chips`, `.benchmarks-note`/`.benchmark-warning`, `.benchmarks-section`, `.matrix-wrap table.confusion-matrix`, `.table-wrap table.benchmarks-table`, `.benchmarks-loading`, `.benchmarks-error`, `.benchmark-badge`.
- Modal must scroll internally, 2-column metric grid desktop, horizontal-scroll wrappers for tables, mobile full-screen.

## Module contracts

### `config.js` (Builder B)
ES module, no DOM. Exact exports:

```js
export const STORAGE_KEY = 'nlu-ai.config.v1';
export const DEFAULT_CONFIG = Object.freeze({ apiBaseUrl: '', mockMode: true, threshold: 60 });
export function normalizeApiBaseUrl(raw); // trims, validates http/https, strips trailing slash; throws Error with Arabic message
export function loadConfig();             // safe localStorage try/catch; merged + validated; on failure returns defaults
export function saveConfig(patch);        // merges, validates, persists; returns new config
export function clearConfig();            // resets storage, returns defaults
```

Rules: threshold clamp 30–90 integer; mockMode boolean; empty baseUrl allowed; do not persist invalid URL. No import of `api.js`.

### `api.js` (Builder B)
ES module, no DOM, imports nothing from app. Exact exports:

```js
export class ApiError extends Error { constructor(code, userMessage, status = 0) { ... } }
export function isMockMode(config); // config.mockMode === true || !config.apiBaseUrl.trim()
export async function detectText(text, config, { signal } = {});        // -> { overall_ai_score, chunks }
export async function humanizeChunks(chunks, config, { signal } = {});  // -> { previous_ai_score, overall_ai_score, chunks }
export async function testConnection(config, { signal } = {});          // -> { ok:true, latencyMs, mode:'mock'|'api' }
```

- Normalized chunk: `{ id:number, text:string, ai_prob:number, is_ai:boolean, was_rewritten?:boolean }`; scores 0–100, one decimal; clamp; accept 0–1 payload values by ×100; `is_ai = ai_prob >= threshold` (config.threshold) when normalizing detect.
- Real detect request: `POST ${base}/detect` body `{text}`.
- Real humanize request: `POST ${base}/humanize` body `{chunks:[{id,text,ai_prob,is_ai}], threshold:Number(config.threshold.toFixed(1))}`.
- `fetch` JSON headers, merge caller `AbortSignal` with a 45s timeout, `ApiError` codes: `network`, `timeout`, `http`, `malformed`, `aborted`. Arabic user messages, abort code never shown as error. HTTP message may use `.detail`.
- `testConnection`: mock waits ~400ms; real calls `/detect` with a tiny Arabic string and 15s timeout.
- Validate arrays, ids, text strings, numbers. Preserve server order; assign incrementing id when absent. Never trust HTML.
- `humanizeChunks` fills `was_rewritten` when missing by comparing text with input chunks by id; falls back to original text for missing ids; previous score falls back to computed weighted average.
- Mock must be realistic and deterministic per sentence (hash seed): Arabic sentence splitter (`.` `؟` `!` newlines, merge fragments <~25 chars), formal-MSA markers vs Libyan colloquial markers, 400ms detect latency and 500–800ms humanize latency, threshold-aware classification. Only flagged chunks are rewritten. Curated rewrites for the sample text below + conservative generic fallback; never return empty text. `overall_ai_score` = length-weighted mean of chunk probabilities (one decimal). `was_rewritten` true only if text actually changed and source was flagged. Do not fetch anything in mock.

Sample text (Builder C must use exactly this for `#sampleBtn`; Builder B should include curated rewrites for it):

```
تُعد تقنيات الذكاء الاصطناعي من أبرز الركائز التي تعتمد عليها المؤسسات الحديثة في تحسين كفاءة العمل وتسريع وتيرة الإنجاز.

بس بصراحة، الموضوع لسّه محتاج تظبيط قبل ما نسلّموه للعميل.

وفي ظل التحول الرقمي المتسارع، أصبحت الحاجة إلى حلول ذكية أكثر إلحاحاً من أي وقت مضى، خاصة في القطاعات التي تعتمد على تحليل البيانات الضخمة.

خلينا نتفق، الفكرة نفسها حلوة، لكن التنفيذ ما زال بعيد شوية، ومحتاجين نراجع التفاصيل قبل الاجتماع الجاي.
```

Expected mock behavior on the sample: formal sentences score >80 and are flagged; colloquial sentences score <20 and are untouched; overall ≈55–75; humanized overall ≈10–25; only formal sentences `was_rewritten:true`.

### `benchmarks.json` (Builder B)
Valid JSON, placeholder-safe:

```json
{
  "schema_version": 1,
  "is_placeholder": true,
  "updated_at": "2026-12-11",
  "dataset": "…",
  "models": { "detector": "AraBERTv02", "humanizer": "AraT5-base", "threshold": 60 },
  "detector": {
    "precision": 0, "recall": 0, "f1": 0, "accuracy": 0, "test_size": 0,
    "confusion_matrix": { "tp": 0, "fp": 0, "fn": 0, "tn": 0 }
  },
  "humanizer": {
    "chunks_tested": 0, "flagged_before": 0, "flagged_after": 0,
    "avg_score_drop": 0, "preservation_pct": 0
  },
  "score_reduction": [
    { "name": "…", "before": 0, "after": 0 }
  ],
  "notes": "…"
}
```

Use plausible illustrative values and make the placeholder flag/notes explicit; never present fabricated metrics as measured results.

### `app.js` (Builder C)
Imports only from `./config.js` and `./api.js` using the exports above. Binds to the exact DOM IDs. No frameworks, no inline handlers, no external libs.

State: config, view `edit|annotated`, text, detection `{status,data,error,seq}`, humanization `{status,data,error}`, filter `all|ai|human`, activeChunkId, benchmarks `{status,data}`, request controllers.

Required behavior:

1. **Init:** textarea empty, edit view visible, output empty, CTA disabled, counts 0, ring idle, status pill reflects config (mock → demo), settings fields populated, dialogs wired.
2. **Input/paste:** update word/char counters immediately; invalidate + clear humanized output on text change; debounce 600ms; abort previous request; sequence guard; enforce 20,000 chars with a clear Arabic message. `input` keeps edit view; `paste` and sample mark a pending auto-annotate intent; after a successful unchanged response from a paste/sample, switch to annotated. Typing never force-switches; after success show `#showAnnotatedBtn`.
3. **Detection render:** ring/value/phase, counts, filter counts, CTA enable iff ≥1 AI chunk and text valid; if threshold changes, reclassify locally without a network call. `#lastScanAt` local time.
4. **Chunk mapping:** API gives no offsets. Sequential exact ordered match in source; fallback on Arabic-normalized text (strip diacritics/tatweel, collapse whitespace) with index mapping; if still unmatched render authoritative chunks in order rather than duplicating text. Preserve gaps and newlines. Build DOM with `textContent`; `white-space: pre-wrap` is available in CSS. Wrap every chunk in `<span class="chunk">` plus `chunk--ai` / `chunk--human` / `chunk--rewritten`; `data-chunk-id`, `tabindex="0"`, `role="button"`, aria-label including score; include a `.sr-only` score suffix. AI chunks show tooltip on hover/focus: `AI: 94.2%` + `الجزء #n`; use fixed `#chunkTooltip`, clamp to viewport.
5. **Sync:** hover/focus adds `.is-peer` to same id in the other pane; click/Enter pins `.is-active`, positions `#activeChunkBadge` above the active chunk (hide on mobile or when scrolled away), and scrolls counterpart into view inside its pane only. Match stepper cycles flagged chunks and updates `#matchPosition` + disabled arrows; hidden if none.
6. **Filters:** classes/state only; `aria-pressed` and `is-active`; set `data-filter` on both `.annotated-view`s; keep text visible.
7. **Humanize:** disabled guard; set loading (`aria-busy`), show output skeleton, set CTA label to `جارٍ إعادة الصياغة…`; call `humanizeChunks(currentBestChunks, config)`; on success merge by id/order, render output with textContent, mark `chunk--rewritten` when `was_rewritten`, show verified badge, delta header (before/after/drop), animate ring to verified score with phase `بعد المعالجة`, update output status/word count, enable copy, show toast `تمت إعادة الصياغة — انخفضت النسبة X نقطة`; if verified output still has AI chunks, CTA relabels `إعادة صياغة المتبقي` and remains enabled, otherwise disabled. On failure show `#outputError` + retry and a toast; preserve input.
8. **Copy:** serialize final output chunks respecting source paragraph breaks; clipboard API with hidden-textarea fallback; toast success/failure.
9. **Settings:** open/close native dialogs; URL validation via `normalizeApiBaseUrl` on change (show inline error, don't save invalid); mock toggle + threshold apply immediately and persist; `#mockStateLabel`; status pill; re-run detection when endpoint/mock changes; test connection button with checking states; reset defaults; Escape/backdrop closes and returns focus. Empty URL + mock off is prevented with an inline hint.
10. **Benchmarks:** lazy fetch `./benchmarks.json` on first open, cache, render metrics/matrix/reduction table with DOM APIs; show placeholder warning if `is_placeholder`; error state + retry; close/backdrop/Esc.
11. **Errors:** map `ApiError` to Arabic; banner for detection, output pane for humanization; retry/settings actions; never lose the textarea; keep console clean.
12. **Keyboard/a11y:** Ctrl/Cmd+Enter triggers humanize when enabled; Enter/Space activates chunk; `aria-live` announcements for scan/humanize completion and errors; focus not trapped inside panes; reduced-motion respected by CSS (JS uses no mandatory animation).
13. **Toast/live region:** single toast, success/error classes, auto-dismiss ~3.5s, click to dismiss; no innerHTML.

Do not animate numbers with third-party libs. Optional count-up must respect `prefers-reduced-motion`.

## CSS/UI requirements (Builder A)

- Implement all visual states: default, hover, focus-visible, active/pressed, disabled, loading, error, empty, success; `[hidden]{display:none!important}`.
- Three-tier header with 52/56/40px, sticky within the sheet on desktop (header does not scroll away); workspace panes independently scroll; center 1px hairline; internal padding 32/48; `max-width:65ch` on prose while the pane itself can be wider; `overflow-wrap:anywhere`.
- Desktop ≥1024px: sheet fits `calc(100dvh - 48px)` with min-height 640px, `grid-template-columns:1fr 1fr`; each pane body `overflow-y:auto`; body page does not scroll.
- 720–1023px: one column (input then output), page scrolls naturally, telemetry wraps, match controls compact; show mobile action bar; hide desktop header CTA.
- <720px: 16px gutters removed, topbar compact, benchmarks text may collapse to icon with accessible label, filter row horizontally scrollable if needed, dialogs full-screen, 44px targets, safe-area padding.
- Chunk styles: `.chunk` inline, `box-decoration-break:clone`, padding 2px 3px, radius 3px, cursor pointer, transition 150ms; `.chunk--ai` coral fill; `.chunk--rewritten` apricot fill; `.chunk--human` transparent (emerald wash only in human filter); `.is-peer` outline/ring; `.is-active` stronger fill + ring; active selected badge flush above (JS positions).
- Filter styling: `[data-filter="ai"]` de-emphasizes non-AI chunks to muted color, no hiding; `[data-filter="human"]` removes AI fills, emerald-tints human chunks. Output uses source classes; do not override `chunk--rewritten` into "AI".
- Tooltip: fixed, dark ink, white text, 12px, radius 4, shadow; no pointer events. Badge: coral bg white 10px.
- Settings drawer: slide-over from inline-end (left in RTL), 420px, backdrop scrim; benchmarks modal 840px, internal scroll; native `::backdrop`.
- Benchmark inner classes listed above; confusion matrix colored cells (TP/TN emerald tint, FP/FN coral tint), tabular numbers, accessible table headers.
- Mobile action bar fixed bottom, white, hairline top, safe area, primary button 44px; only visible <1024px (or when desktop header CTA hidden).
- Include print styles? Not required.
- CSS must include `prefers-reduced-motion` disabling transitions/animations.
- Use logical properties (`margin-inline`, `inset-inline`, `border-inline-start`) for RTL. Never apply `letter-spacing` to Arabic.
- Validate no horizontal overflow at 390px. Long unbroken strings wrap. Focus indicators visible on all controls.
- Fonts: Arabic body uses Cairo; numbers/labels Inter. Score/percent values tabular, LTR isolated.

## Done criteria for each builder

- A: `index.html` + `styles.css` complete, all IDs, all states, no JS, valid structure, responsive; report any IDs it could not implement.
- B: `node --check` passes for both JS files; mock ends-to-end shapes match; `benchmarks.json` parses; no DOM/localStorage access in `api.js`; no accidental network in mock.
- C: `node --check app.js` passes; imports exact names; all events implemented defensively; no missing-ID crash assumption beyond contract; code organized into small functions; report any contract mismatch.

Report back with: files written, key decisions, verification commands/results, known risks/gaps. Do not ask the lead questions you can resolve from this contract.
