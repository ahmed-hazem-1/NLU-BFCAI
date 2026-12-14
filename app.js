/**
 * مِرصد — app.js
 * Application logic: detection, chunk mapping, cross-pane sync, selective
 * humanization, settings, benchmarks and defensive UI state.
 *
 * No frameworks. No innerHTML. All dynamic text goes through textContent.
 */

import { loadConfig, saveConfig, clearConfig, normalizeApiBaseUrl } from './config.js';
import { ApiError, detectText, humanizeChunks, testConnection, REQUEST_TIMEOUT_MS } from './api.js';

/* ------------------------------------------------------------------ */
/* Constants                                                          */
/* ------------------------------------------------------------------ */

const MAX_CHARS = 20000;
// Each check runs the real models (around 30 seconds), so it starts on the
// «افحص النص» button, Ctrl+Enter, a paste or the sample text, not on every keystroke.
const AUTO_DETECT_DELAY_MS = 300;
const EXPECTED_SECONDS = 30;
const DETECT_STAGES = [
  [0, 'إرسال النص إلى السيرفر…'],
  [3, 'نموذج AraBERT يحلّل النص…'],
  [12, 'تحليل الأجزاء جملةً جملة…'],
  [30, 'السيرفر ما زال يعمل على طلبك، قد يستغرق حتى دقيقة…'],
  [50, 'لحظات أخيرة… ينتهي الانتظار بعد دقيقة.'],
];
const HUMANIZE_STAGES = [
  [0, 'إرسال الأجزاء إلى السيرفر…'],
  [3, 'نموذج AraT5 يعيد صياغة الأجزاء…'],
  [15, 'إعادة فحص النص الجديد…'],
  [30, 'السيرفر ما زال يعمل على طلبك، قد يستغرق حتى دقيقة…'],
  [50, 'لحظات أخيرة… ينتهي الانتظار بعد دقيقة.'],
];
const TOAST_MS = 3500;
const DEFAULT_CTA = 'إعادة صياغة الأجزاء المحددة';
const REMAINING_CTA = 'إعادة صياغة المتبقي';
const LOADING_CTA = 'جارٍ إعادة الصياغة…';
const INPUT_STATUS_IDLE = 'اضغط «افحص النص» أو Ctrl+Enter لبدء الفحص';

const SAMPLE_TEXT = `تُعد تقنيات الذكاء الاصطناعي من أبرز الركائز التي تعتمد عليها المؤسسات الحديثة في تحسين كفاءة العمل وتسريع وتيرة الإنجاز.

بس بصراحة، الموضوع لسّه محتاج تظبيط قبل ما نسلّموه للعميل.

وفي ظل التحول الرقمي المتسارع، أصبحت الحاجة إلى حلول ذكية أكثر إلحاحاً من أي وقت مضى، خاصة في القطاعات التي تعتمد على تحليل البيانات الضخمة.

خلينا نتفق، الفكرة نفسها حلوة، لكن التنفيذ ما زال بعيد شوية، ومحتاجين نراجع التفاصيل قبل الاجتماع الجاي.`;

const BOUND_IDS = [
  'toastRegion', 'liveRegion', 'chunkTooltip', 'activeChunkBadge',
  'settingsDialog', 'benchmarksDialog',
  'benchmarksBtn', 'apiStatusBtn', 'apiStatusText', 'settingsBtn',
  'scoreRing', 'scoreRingProgress', 'scoreRingValue', 'scoreValue', 'scorePhase',
  'aiChunkCount', 'totalChunkCount',
  'filterGroup', 'filterAll', 'filterAi', 'filterHuman',
  'filterCountAll', 'filterCountAi', 'filterCountHuman',
  'humanizeBtn', 'humanizeBtnLabel',
  'mobileActionBar', 'mobileScore', 'mobileScorePhase',
  'mobileHumanizeBtn', 'mobileHumanizeBtnLabel',
  'errorBanner', 'errorBannerText', 'errorRetryBtn', 'errorSettingsBtn', 'errorDismissBtn',
  'editToggleBtn', 'showAnnotatedBtn', 'matchStepper',
  'prevChunkBtn', 'nextChunkBtn', 'matchPosition',
  'inputPaneBody', 'editView', 'textInput', 'wordCount', 'charCount',
  'sampleBtn', 'clearBtn', 'detectBtn', 'annotatedView', 'detectLoading', 'inputEmptyState',
  'detectStage', 'detectElapsed', 'detectProgressBar', 'detectCancelBtn', 'outputLoadingText',
  'inputStatusLine', 'lastScanAt',
  'verifiedBadge', 'deltaHeader', 'deltaBefore', 'deltaAfter', 'deltaDrop',
  'outputPaneBody', 'outputEmpty', 'outputLoading', 'outputError', 'outputErrorText',
  'outputRetryBtn', 'outputView', 'outputStatusLine', 'copyBtn',
  'closeSettingsBtn', 'apiUrlInput', 'apiUrlError',
  'thresholdInput', 'thresholdValue', 'testConnectionBtn', 'connectionResult',
  'resetSettingsBtn', 'settingsDoneBtn',
  'closeBenchmarksBtn', 'benchmarksBody',
];

/* ------------------------------------------------------------------ */
/* State                                                              */
/* ------------------------------------------------------------------ */

const state = {
  config: null,
  view: 'edit',
  text: '',
  detection: { status: 'idle', data: null, error: null, seq: 0, controller: null },
  humanization: {
    status: 'idle',
    data: null,
    error: null,
    controller: null,
    sourceChunks: null,
  },
  filter: 'all',
  activeChunkId: null,
  activeAnchor: null,
  matchIndex: 0,
  benchmarks: { status: 'idle', data: null, error: null },
  benchmarksController: null,
  connectionController: null,
  connectionState: 'idle',
  pendingAutoAnnotate: false,
  debounceTimer: null,
  dialogOpener: null,
  toastTimer: null,
  ringValue: 0,
  segments: [],
  leadingGap: '',
  gapAfter: new Map(),
  outputGaps: null,
  currentChunks: [],
  outputText: '',
};

const els = {};
let ringAnimationToken = 0;

const reduceMotionQuery = typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : null;
const mobileQuery = typeof window.matchMedia === 'function'
  ? window.matchMedia('(max-width: 719px)')
  : null;

/* ------------------------------------------------------------------ */
/* Tiny helpers                                                       */
/* ------------------------------------------------------------------ */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeScore(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return clamp(Math.round(num * 10) / 10, 0, 100);
}

function clampInt(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return clamp(Math.round(num), min, max);
}

function fmtScore(value) {
  return normalizeScore(value).toFixed(1);
}

function wordCountOf(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function clockTime() {
  try {
    return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return new Date().toTimeString().slice(0, 5);
  }
}

/** Wrap a Latin/number run in a bidi isolate so it stays LTR inside Arabic. */
// Arabic number agreement for counted nouns: 1 → "جزء واحد", 2 → "جزءان",
// 3–10 → "3 أجزاء", 11+ → "11 جزءاً".
const CHUNK_FORMS = { one: 'جزء واحد', two: 'جزءان', few: 'أجزاء', many: 'جزءاً' };
const WORD_FORMS = { one: 'كلمة واحدة', two: 'كلمتان', few: 'كلمات', many: 'كلمة' };

function arCount(n, forms) {
  const count = Number(n) || 0;
  if (count === 1) return forms.one;
  if (count === 2) return forms.two;
  const mod = count % 100;
  if (count === 0 || (mod >= 3 && mod <= 10)) return `${count} ${forms.few}`;
  return `${count} ${forms.many}`;
}

function isolate(value) {
  return `\u2066${String(value)}\u2069`;
}

function prefersReducedMotion() {
  return !!(reduceMotionQuery && reduceMotionQuery.matches);
}

function isMobileViewport() {
  return !!(mobileQuery && mobileQuery.matches);
}

function animateValue(from, to, duration, onUpdate) {
  const startValue = Number.isFinite(from) ? from : 0;
  const endValue = Number.isFinite(to) ? to : 0;
  if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function' || duration <= 0) {
    onUpdate(endValue);
    return;
  }
  const startedAt = performance.now();
  const frame = (now) => {
    const progress = clamp((now - startedAt) / duration, 0, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    onUpdate(startValue + (endValue - startValue) * eased);
    if (progress < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function setText(node, value) {
  if (node) node.textContent = value === undefined || value === null ? '' : String(value);
}

function setHidden(node, hidden) {
  if (node) node.hidden = Boolean(hidden);
}

function setDisabled(node, disabled) {
  if (node) node.disabled = Boolean(disabled);
}

function setValue(node, value) {
  if (node) node.value = value;
}

function setChecked(node, checked) {
  if (node) node.checked = Boolean(checked);
}

function on(node, type, handler, options) {
  if (node) node.addEventListener(type, handler, options);
}

const missingIds = [];

function byId(id) {
  const node = document.getElementById(id);
  if (!node) missingIds.push(id);
  return node;
}

function bindElements() {
  BOUND_IDS.forEach((id) => {
    els[id] = byId(id);
  });
  if (missingIds.length) {
    // One aggregated warning keeps the console readable.
    console.warn(`[مِرصد] عناصر DOM مفقودة: ${missingIds.join(', ')}`);
  }
}

function chunkSelector(id) {
  const raw = String(id);
  const safe = typeof window.CSS !== 'undefined' && typeof window.CSS.escape === 'function'
    ? window.CSS.escape(raw)
    : raw.replace(/["\\]/g, '\\$&');
  return `.chunk[data-chunk-id="${safe}"]`;
}

function queryChunkNodes(id) {
  return Array.from(document.querySelectorAll(chunkSelector(id)));
}

/* ------------------------------------------------------------------ */
/* Toast + live announcements                                         */
/* ------------------------------------------------------------------ */

function announce(message) {
  if (!els.liveRegion) return;
  els.liveRegion.textContent = '';
  els.liveRegion.textContent = String(message ?? '');
}

function showToast(message, type = 'success') {
  if (!els.toastRegion) return;
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  els.toastRegion.textContent = '';
  const toast = document.createElement('div');
  toast.className = `toast toast--${type === 'error' ? 'error' : 'success'}`;
  toast.setAttribute('data-type', type === 'error' ? 'error' : 'success');
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.tabIndex = 0;
  toast.textContent = String(message ?? '');
  const dismiss = () => {
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
      state.toastTimer = null;
    }
    toast.remove();
  };
  toast.addEventListener('click', dismiss);
  toast.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      dismiss();
    }
  });
  els.toastRegion.appendChild(toast);
  state.toastTimer = setTimeout(dismiss, TOAST_MS);
}

/* ------------------------------------------------------------------ */
/* API status pill                                                    */
/* ------------------------------------------------------------------ */

function setApiStatus(stateName, text) {
  if (els.apiStatusBtn) els.apiStatusBtn.dataset.state = stateName;
  setText(els.apiStatusText, text);
}

function refreshApiStatus() {
  if (!state.config) return;
  switch (state.connectionState) {
    case 'checking':
      setApiStatus('checking', 'جارٍ التحقق…');
      break;
    case 'connected':
      setApiStatus('connected', 'السيرفر يعمل');
      break;
    case 'error':
      setApiStatus('error', 'السيرفر غير متاح');
      break;
    default:
      setApiStatus('idle', 'سيرفر النماذج');
  }
}

/* ------------------------------------------------------------------ */
/* Score ring + counts + CTA                                          */
/* ------------------------------------------------------------------ */

function bandFor(score) {
  // Visual gauge bands (independent of the classification threshold).
  if (score >= 60) return 'high';
  if (score >= 30) return 'mixed';
  return 'human';
}

function resetRing() {
  ringAnimationToken += 1;
  state.ringValue = 0;
  if (els.scoreRing) els.scoreRing.dataset.band = 'idle';
  if (els.scoreRingProgress) els.scoreRingProgress.style.strokeDashoffset = '100';
  setText(els.scoreRingValue, '—');
  setText(els.scoreValue, '—');
  setText(els.scorePhase, 'بانتظار النص');
  setText(els.mobileScore, '—');
  setText(els.mobileScorePhase, 'بانتظار النص');
}

function setRingScore(value, { animate = false, phase = null } = {}) {
  const target = normalizeScore(value);
  ringAnimationToken += 1;
  const token = ringAnimationToken;
  if (els.scoreRing) els.scoreRing.dataset.band = bandFor(target);
  if (els.scoreRingProgress) els.scoreRingProgress.style.strokeDashoffset = String(100 - target);
  if (phase) {
    setText(els.scorePhase, phase);
    setText(els.mobileScorePhase, phase);
  }
  const apply = (current) => {
    if (token !== ringAnimationToken) return;
    const v = clamp(current, 0, 100);
    setText(els.scoreRingValue, String(Math.round(v)));
    setText(els.scoreValue, `${v.toFixed(1)}%`);
    setText(els.mobileScore, `${v.toFixed(1)}%`);
    state.ringValue = v;
  };
  if (animate) animateValue(state.ringValue, target, 650, apply);
  else apply(target);
}

function renderCounts(chunks) {
  const list = Array.isArray(chunks) ? chunks : [];
  const total = list.length;
  const ai = list.filter((chunk) => chunk && chunk.is_ai).length;
  const human = total - ai;
  setText(els.aiChunkCount, String(ai));
  setText(els.totalChunkCount, String(total));
  setText(els.filterCountAll, String(total));
  setText(els.filterCountAi, String(ai));
  setText(els.filterCountHuman, String(human));
}

function resetCounts() {
  renderCounts([]);
}

function syncMobileCta() {
  if (els.mobileHumanizeBtn && els.humanizeBtn) {
    els.mobileHumanizeBtn.disabled = els.humanizeBtn.disabled;
  }
  if (els.mobileHumanizeBtnLabel && els.humanizeBtnLabel) {
    els.mobileHumanizeBtnLabel.textContent = els.humanizeBtnLabel.textContent;
  }
}

function updateHumanizeAvailability(chunks, { remaining = false } = {}) {
  if (state.humanization.status === 'loading') {
    setDisabled(els.humanizeBtn, true);
    setDisabled(els.mobileHumanizeBtn, true);
    setText(els.humanizeBtnLabel, LOADING_CTA);
    setText(els.mobileHumanizeBtnLabel, LOADING_CTA);
    return;
  }
  const list = Array.isArray(chunks) ? chunks : [];
  const hasAi = list.some((chunk) => chunk && chunk.is_ai);
  const enabled = hasAi && Boolean(state.text.trim()) && state.detection.status !== 'loading';
  const label = enabled && remaining ? REMAINING_CTA : DEFAULT_CTA;
  setDisabled(els.humanizeBtn, !enabled);
  setDisabled(els.mobileHumanizeBtn, !enabled);
  setText(els.humanizeBtnLabel, label);
  setText(els.mobileHumanizeBtnLabel, label);
}

/* ------------------------------------------------------------------ */
/* View switching                                                     */
/* ------------------------------------------------------------------ */

function setView(view, { focusText = false } = {}) {
  const annotated = view === 'annotated' && Boolean(state.detection.data);
  state.view = annotated ? 'annotated' : 'edit';
  const isAnnotated = state.view === 'annotated';
  const hasDetection = Boolean(state.detection.data);
  setHidden(els.editView, isAnnotated);
  setHidden(els.annotatedView, !isAnnotated);
  setHidden(els.editToggleBtn, !isAnnotated || !hasDetection);
  setHidden(els.showAnnotatedBtn, isAnnotated || !hasDetection);
  if (isAnnotated) {
    setHidden(els.inputEmptyState, true);
    hideChunkTooltip();
  } else {
    setHidden(els.inputEmptyState, Boolean(state.text.trim()));
  }
  refreshMatchStepper();
  if (focusText && els.textInput) els.textInput.focus();
}

function updateCounters() {
  setText(els.wordCount, String(wordCountOf(state.text)));
  setText(els.charCount, String(state.text.length));
}

/* ------------------------------------------------------------------ */
/* Detection loading / error banner                                   */
/* ------------------------------------------------------------------ */

function formatClock(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

// Live progress for a request: elapsed time, a stage line and an estimated bar.
// The bar is an estimate (the server sends no progress), so it never reaches 100%
// before the answer arrives.
function startProgress(stages, { onStage, onTick } = {}) {
  const started = Date.now();
  const limitSec = Math.round(REQUEST_TIMEOUT_MS / 1000);
  let lastStage = '';
  const tick = () => {
    const elapsed = (Date.now() - started) / 1000;
    let stage = stages[0][1];
    for (const [at, text] of stages) if (elapsed >= at) stage = text;
    if (stage !== lastStage) {
      lastStage = stage;
      if (onStage) onStage(stage);
    }
    const pct = Math.min(95, Math.round(100 * (1 - Math.exp(-elapsed / (EXPECTED_SECONDS * 0.75)))));
    if (onTick) onTick({ elapsed, pct, label: `${formatClock(elapsed)} / ${formatClock(limitSec)}` });
  };
  tick();
  const timer = setInterval(tick, 250);
  return () => clearInterval(timer);
}

function setDetectionLoading(loading) {
  setHidden(els.detectLoading, !loading);
  if (!loading && state.detection.stopProgress) {
    state.detection.stopProgress();
    state.detection.stopProgress = null;
  }
  setDisabled(els.detectBtn, loading || !state.text.trim());
  if (els.textInput) els.textInput.readOnly = Boolean(loading);
  if (els.inputPaneBody) {
    if (loading) els.inputPaneBody.setAttribute('aria-busy', 'true');
    else els.inputPaneBody.removeAttribute('aria-busy');
  }
  if (loading) setHidden(els.inputEmptyState, true);
}

function showErrorBanner(message) {
  setText(els.errorBannerText, message);
  setHidden(els.errorBanner, false);
}

function hideErrorBanner() {
  setHidden(els.errorBanner, true);
}

function userMessageFor(error) {
  if (error instanceof ApiError && error.userMessage) return error.userMessage;
  return 'للأسف السيرفر غير متاح حالياً، حاول لاحقاً.';
}

function isAbortError(error) {
  if (!error) return false;
  return error.name === 'AbortError' || error.code === 'aborted';
}

/* ------------------------------------------------------------------ */
/* Output pane state                                                  */
/* ------------------------------------------------------------------ */

function setOutputBusy(busy) {
  if (!els.outputPaneBody) return;
  if (busy) els.outputPaneBody.setAttribute('aria-busy', 'true');
  else els.outputPaneBody.removeAttribute('aria-busy');
}

function resetOutputPane() {
  setHidden(els.outputEmpty, false);
  setHidden(els.outputLoading, true);
  setHidden(els.outputError, true);
  setHidden(els.outputView, true);
  setHidden(els.verifiedBadge, true);
  setHidden(els.deltaHeader, true);
  setDisabled(els.copyBtn, true);
  setText(els.outputStatusLine, 'لم تُنشأ نسخة بعد');
  setText(els.outputErrorText, '');
  if (els.outputView) els.outputView.textContent = '';
  state.outputText = '';
  state.outputGaps = null;
  setOutputBusy(false);
}

function invalidateHumanization({ clearOutput = true } = {}) {
  if (state.humanization.controller) {
    try {
      state.humanization.controller.abort();
    } catch {
      // Ignore abort races.
    }
  }
  state.humanization = {
    status: 'idle',
    data: null,
    error: null,
    controller: null,
    sourceChunks: null,
  };
  if (clearOutput) resetOutputPane();
}

/* ------------------------------------------------------------------ */
/* Text input                                                         */
/* ------------------------------------------------------------------ */

function invalidateDetection() {
  state.detection.seq += 1;
  if (state.detection.controller) {
    try {
      state.detection.controller.abort();
    } catch {
      // Ignore abort races.
    }
  }
  state.detection.controller = null;
  state.detection.status = 'idle';
  state.detection.data = null;
  state.detection.error = null;
  state.currentChunks = [];
  if (state.debounceTimer) {
    clearTimeout(state.debounceTimer);
    state.debounceTimer = null;
  }
  hideErrorBanner();
  setDetectionLoading(false);
  if (els.annotatedView) els.annotatedView.textContent = '';
  setHidden(els.showAnnotatedBtn, true);
  setHidden(els.editToggleBtn, true);
  setHidden(els.matchStepper, true);
  resetRing();
  resetCounts();
  setDisabled(els.humanizeBtn, true);
  setText(els.humanizeBtnLabel, DEFAULT_CTA);
  syncMobileCta();
  setText(els.inputStatusLine, INPUT_STATUS_IDLE);
  clearActiveChunk();
}

function handleTextInput(event) {
  if (!els.textInput) return;
  if (event && event.type === 'input' && event.inputType && event.inputType !== 'insertFromPaste') {
    state.pendingAutoAnnotate = false;
  }
  let value = els.textInput.value;
  if (value.length > MAX_CHARS) {
    value = value.slice(0, MAX_CHARS);
    els.textInput.value = value;
    showToast(`الحد الأقصى للنص ${MAX_CHARS.toLocaleString('en-US')} حرف — تم قص الزائد.`, 'error');
  }
  state.text = value;
  updateCounters();
  invalidateHumanization();
  invalidateDetection();
  setView('edit');
  setDisabled(els.detectBtn, !state.text.trim());
  // A paste or the sample text starts a check; typing waits for the button.
  if (state.pendingAutoAnnotate && state.text.trim()) scheduleDetection();
}

function scheduleDetection(delay = AUTO_DETECT_DELAY_MS) {
  if (state.debounceTimer) {
    clearTimeout(state.debounceTimer);
    state.debounceTimer = null;
  }
  if (!state.text.trim()) {
    handleEmptyText();
    return;
  }
  state.debounceTimer = setTimeout(() => {
    state.debounceTimer = null;
    runDetection();
  }, Math.max(0, delay));
}

function handleEmptyText() {
  invalidateDetection();
  setHidden(els.inputEmptyState, false);
  setText(els.inputStatusLine, INPUT_STATUS_IDLE);
  setText(els.lastScanAt, 'آخر فحص: —');
  if (state.view !== 'edit') setView('edit');
}

function setTextValue(value, { autoAnnotate = false, focus = false } = {}) {
  if (!els.textInput) return;
  els.textInput.value = value;
  state.pendingAutoAnnotate = autoAnnotate;
  handleTextInput();
  if (focus) els.textInput.focus();
}

/* ------------------------------------------------------------------ */
/* Detection                                                          */
/* ------------------------------------------------------------------ */

async function runDetection() {
  if (state.debounceTimer) {
    clearTimeout(state.debounceTimer);
    state.debounceTimer = null;
  }
  const text = state.text;
  if (!text.trim()) {
    handleEmptyText();
    return;
  }
  if (text.length > MAX_CHARS) {
    showToast(`الحد الأقصى للنص ${MAX_CHARS.toLocaleString('en-US')} حرف.`, 'error');
    return;
  }

  if (state.detection.controller) {
    try {
      state.detection.controller.abort();
    } catch {
      // Ignore abort races.
    }
  }

  const seq = ++state.detection.seq;
  const controller = new AbortController();
  state.detection.controller = controller;
  state.detection.status = 'loading';
  state.detection.error = null;
  hideErrorBanner();
  setDetectionLoading(true);
  setText(els.inputStatusLine, 'جارٍ فحص النص…');
  if (!state.humanization.data) {
    setText(els.scorePhase, 'جارٍ الفحص…');
    setText(els.mobileScorePhase, 'جارٍ الفحص…');
  }

  if (state.detection.stopProgress) state.detection.stopProgress();
  state.detection.stopProgress = startProgress(DETECT_STAGES, {
    onStage: (text) => setText(els.detectStage, text),
    onTick: ({ pct, label }) => {
      setText(els.detectElapsed, label);
      if (els.detectProgressBar) els.detectProgressBar.style.width = `${pct}%`;
      setText(els.inputStatusLine, `جارٍ الفحص… ${label}`);
    },
  });

  try {
    const data = await detectText(text, state.config, { signal: controller.signal });
    if (seq !== state.detection.seq || controller.signal.aborted) return;
    applyDetection(data);
  } catch (error) {
    if (seq !== state.detection.seq || controller.signal.aborted || isAbortError(error)) return;
    handleDetectionError(error);
  } finally {
    if (seq === state.detection.seq) {
      state.detection.controller = null;
      setDetectionLoading(false);
    }
  }
}

function applyDetection(data) {
  if (!data || typeof data !== 'object') {
    throw new ApiError('malformed', 'استجابة الفحص غير مفهومة.');
  }
  const chunks = normalizeChunks(data.chunks);
  const overall = data.overall_ai_score !== undefined && data.overall_ai_score !== null
    ? normalizeScore(data.overall_ai_score)
    : weightedScore(chunks);

  state.detection.status = 'success';
  state.connectionState = 'connected';
  refreshApiStatus();
  state.detection.data = { overall_ai_score: overall, chunks };
  state.detection.error = null;
  if (!state.humanization.data) state.currentChunks = chunks;
  clearActiveChunk();

  setDetectionLoading(false);
  renderInputAnnotation();
  renderCounts(chunks);
  setText(els.inputStatusLine, `اكتمل الفحص · ${arCount(chunks.length, CHUNK_FORMS)}`);
  setText(els.lastScanAt, `آخر فحص: ${isolate(clockTime())}`);

  if (!state.humanization.data) {
    setRingScore(overall, { animate: true, phase: 'نتيجة الفحص' });
  }

  state.matchIndex = 0;
  const autoAnnotate = state.pendingAutoAnnotate;
  state.pendingAutoAnnotate = false;
  setView(autoAnnotate ? 'annotated' : state.view);
  refreshMatchStepper();
  updateHumanizeAvailability(state.currentChunks, { remaining: Boolean(state.humanization.data) });

  const aiCount = chunks.filter((chunk) => chunk.is_ai).length;
  announce(`اكتمل الفحص. ${aiCount} من ${arCount(chunks.length, CHUNK_FORMS)} مصنّفة ذكاءً اصطناعياً.`);
}

function handleDetectionError(error) {
  state.detection.status = 'error';
  state.detection.error = error;
  if (error && error.code !== 'malformed') {
    state.connectionState = 'error';
    refreshApiStatus();
  }
  setDetectionLoading(false);
  const message = userMessageFor(error);
  showErrorBanner(message);
  setText(els.inputStatusLine, 'تعذر إكمال الفحص');
  if (!state.humanization.data) {
    setText(els.scorePhase, 'تعذر الفحص');
    setText(els.mobileScorePhase, 'تعذر الفحص');
  }
  announce(message);
}

/* ------------------------------------------------------------------ */
/* Arabic-normalized chunk mapping (no offsets from the API)          */
/* ------------------------------------------------------------------ */

function normalizeArabic(text) {
  return String(text ?? '')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/\u0640/g, '')
    .replace(/\s+/g, ' ');
}

function buildNormalizedSource(source) {
  let normalized = '';
  const indexMap = [];
  let lastWasSpace = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/.test(char)) continue;
    if (/\s/.test(char)) {
      if (lastWasSpace) continue;
      normalized += ' ';
      indexMap.push(i);
      lastWasSpace = true;
    } else {
      normalized += char;
      indexMap.push(i);
      lastWasSpace = false;
    }
  }
  return { normalized, indexMap };
}

function mapSequential(source, chunks, useNormalized) {
  let normalizedSource = null;
  let indexMap = null;
  if (useNormalized) {
    const built = buildNormalizedSource(source);
    normalizedSource = built.normalized;
    indexMap = built.indexMap;
  }

  let cursor = 0;
  let normalizedCursor = 0;
  let lastChunkId = null;
  let leadingGap = '';
  const segments = [];
  const gapAfter = new Map();

  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    let start;
    let end;
    if (useNormalized) {
      const needle = normalizeArabic(chunk.text).trim();
      if (!needle) return null;
      const index = normalizedSource.indexOf(needle, normalizedCursor);
      if (index < 0) return null;
      start = indexMap[index];
      end = indexMap[index + needle.length - 1] + 1;
      normalizedCursor = index + needle.length;
    } else {
      const index = source.indexOf(chunk.text, cursor);
      if (index < 0) return null;
      start = index;
      end = index + chunk.text.length;
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < cursor || end <= start) return null;

    const gap = source.slice(cursor, start);
    if (lastChunkId === null) leadingGap = gap;
    else gapAfter.set(lastChunkId, gap);
    if (gap) segments.push({ type: 'text', text: gap });

    segments.push({
      type: 'chunk',
      chunk,
      text: source.slice(start, end),
      ordinal: i + 1,
    });
    lastChunkId = chunk.id;
    cursor = end;
  }

  const trailing = source.slice(cursor);
  if (lastChunkId === null) leadingGap = source;
  else gapAfter.set(lastChunkId, trailing);
  if (trailing) segments.push({ type: 'text', text: trailing });

  return { segments, gapAfter, leadingGap };
}

function fallbackMapping(chunks) {
  const segments = [];
  const gapAfter = new Map();
  chunks.forEach((chunk, index) => {
    if (index > 0) {
      const previous = chunks[index - 1];
      segments.push({ type: 'text', text: ' ' });
      gapAfter.set(previous.id, ' ');
    }
    segments.push({ type: 'chunk', chunk, text: chunk.text, ordinal: index + 1 });
  });
  if (chunks.length) gapAfter.set(chunks[chunks.length - 1].id, '');
  return { segments, gapAfter, leadingGap: '' };
}

function mapChunksToSource(source, chunks) {
  const list = Array.isArray(chunks) ? chunks : [];
  return mapSequential(source, list, false)
    || mapSequential(source, list, true)
    || fallbackMapping(list);
}

/* ------------------------------------------------------------------ */
/* Chunk data helpers                                                 */
/* ------------------------------------------------------------------ */

function normalizeChunks(rawChunks) {
  const list = Array.isArray(rawChunks) ? rawChunks : [];
  const seen = new Set();
  let nextId = 1;
  const out = [];
  list.forEach((item, index) => {
    const safe = item && typeof item === 'object' ? item : {};
    let id = Number(safe.id);
    if (!Number.isFinite(id)) id = index;
    while (seen.has(id)) {
      id = nextId;
      nextId += 1;
    }
    seen.add(id);
    const text = typeof safe.text === 'string' ? safe.text : '';
    if (!text) return;
    const aiProb = normalizeScore(safe.ai_prob ?? safe.aiProb);
    const isAi = typeof safe.is_ai === 'boolean'
      ? safe.is_ai
      : aiProb >= (state.config ? state.config.threshold : 60);
    const normalized = {
      id,
      text,
      ai_prob: aiProb,
      is_ai: isAi,
    };
    if (typeof safe.was_rewritten === 'boolean') normalized.was_rewritten = safe.was_rewritten;
    out.push(normalized);
  });
  return out;
}

function weightedScore(chunks) {
  const list = Array.isArray(chunks) ? chunks : [];
  let weightedSum = 0;
  let totalWeight = 0;
  list.forEach((chunk) => {
    const weight = Math.max(1, String(chunk.text ?? '').trim().length);
    weightedSum += normalizeScore(chunk.ai_prob) * weight;
    totalWeight += weight;
  });
  return totalWeight ? Math.round((weightedSum / totalWeight) * 10) / 10 : 0;
}

function mergeChunks(original, returned) {
  const originalById = new Map();
  original.forEach((chunk) => originalById.set(chunk.id, chunk));
  const merged = [];
  const seen = new Set();
  returned.forEach((chunk) => {
    const source = originalById.get(chunk.id);
    const text = chunk.text || (source ? source.text : '');
    if (!text) return;
    merged.push({
      ...chunk,
      text,
      is_ai: typeof chunk.is_ai === 'boolean'
        ? chunk.is_ai
        : normalizeScore(chunk.ai_prob) >= state.config.threshold,
      was_rewritten: typeof chunk.was_rewritten === 'boolean'
        ? chunk.was_rewritten
        : Boolean(source && text !== source.text),
    });
    seen.add(chunk.id);
  });
  original.forEach((chunk) => {
    if (!seen.has(chunk.id)) merged.push({ ...chunk });
  });
  return merged;
}

/* ------------------------------------------------------------------ */
/* Rendering chunks                                                   */
/* ------------------------------------------------------------------ */

function createChunkElement(chunk, ordinal, pane, displayText) {
  const span = document.createElement('span');
  const rewritten = pane === 'output' && Boolean(chunk.was_rewritten);
  const classes = ['chunk'];
  if (rewritten) classes.push('chunk--rewritten');
  else if (chunk.is_ai) classes.push('chunk--ai');
  else classes.push('chunk--human');
  span.className = classes.join(' ');
  span.dataset.chunkId = String(chunk.id);
  span.dataset.chunkAi = chunk.is_ai ? '1' : '0';
  span.dataset.chunkScore = fmtScore(chunk.ai_prob);
  span.dataset.chunkOrdinal = String(ordinal);
  span.tabIndex = 0;
  span.setAttribute('role', 'button');
  const kind = rewritten ? 'أعيدت صياغته' : chunk.is_ai ? 'ذكاء اصطناعي' : 'بشري';
  span.setAttribute('aria-label', `${kind}، الجزء رقم ${ordinal}، النسبة ${fmtScore(chunk.ai_prob)}%`);

  span.appendChild(document.createTextNode(displayText || chunk.text));
  const sr = document.createElement('span');
  sr.className = 'sr-only';
  sr.textContent = ` ${fmtScore(chunk.ai_prob)}%`;
  span.appendChild(sr);
  return span;
}

function renderInputAnnotation() {
  if (!els.annotatedView || !state.detection.data) return;
  const mapped = mapChunksToSource(state.text, state.detection.data.chunks);
  state.segments = mapped.segments;
  state.leadingGap = mapped.leadingGap;
  state.gapAfter = mapped.gapAfter;

  const fragment = document.createDocumentFragment();
  mapped.segments.forEach((segment) => {
    if (segment.type === 'text') {
      fragment.appendChild(document.createTextNode(segment.text));
    } else {
      fragment.appendChild(createChunkElement(segment.chunk, segment.ordinal, 'input', segment.text));
    }
  });
  els.annotatedView.textContent = '';
  els.annotatedView.appendChild(fragment);
  els.annotatedView.dataset.filter = state.filter;
}

function renderOutputFromState() {
  if (!els.outputView || !state.humanization.data) return;
  const chunks = state.humanization.data.chunks;
  const gaps = state.outputGaps || { leadingGap: state.leadingGap, gapAfter: state.gapAfter };
  const fragment = document.createDocumentFragment();
  let plain = '';

  if (gaps.leadingGap) {
    fragment.appendChild(document.createTextNode(gaps.leadingGap));
    plain += gaps.leadingGap;
  }

  chunks.forEach((chunk, index) => {
    fragment.appendChild(createChunkElement(chunk, index + 1, 'output', chunk.text));
    plain += chunk.text;
    let gap = gaps.gapAfter.get(chunk.id);
    if (gap === undefined) gap = index < chunks.length - 1 ? ' ' : '';
    if (gap) {
      fragment.appendChild(document.createTextNode(gap));
      plain += gap;
    }
  });

  els.outputView.textContent = '';
  els.outputView.appendChild(fragment);
  els.outputView.dataset.filter = state.filter;
  state.outputText = plain;
}

/* ------------------------------------------------------------------ */
/* Cross-pane sync, tooltip, active badge, match stepper               */
/* ------------------------------------------------------------------ */

function clearPeers() {
  document.querySelectorAll('.chunk.is-peer').forEach((node) => node.classList.remove('is-peer'));
}

function setPeers(id, source) {
  clearPeers();
  queryChunkNodes(id).forEach((node) => {
    if (node !== source) node.classList.add('is-peer');
  });
}

function hideChunkTooltip() {
  if (els.chunkTooltip) els.chunkTooltip.hidden = true;
}

function positionTooltip(anchorRect) {
  const tooltip = els.chunkTooltip;
  if (!tooltip) return;
  tooltip.style.left = '0px';
  tooltip.style.top = '0px';
  tooltip.style.right = 'auto';
  tooltip.style.bottom = 'auto';
  const rect = tooltip.getBoundingClientRect();
  let left = anchorRect.left + anchorRect.width / 2 - rect.width / 2;
  left = Math.max(8, Math.min(left, window.innerWidth - rect.width - 8));
  let top = anchorRect.top - rect.height - 8;
  if (top < 8) top = anchorRect.bottom + 8;
  tooltip.style.left = `${Math.round(left)}px`;
  tooltip.style.top = `${Math.round(top)}px`;
}

function showChunkTooltip(chunkEl) {
  const tooltip = els.chunkTooltip;
  if (!tooltip) return;
  const score = chunkEl.dataset.chunkScore || '0.0';
  const ordinal = chunkEl.dataset.chunkOrdinal || '1';
  tooltip.textContent = '';
  const scoreLine = document.createElement('span');
  scoreLine.dir = 'ltr';
  scoreLine.textContent = `AI: ${score}%`;
  tooltip.appendChild(scoreLine);
  tooltip.appendChild(document.createElement('br'));
  tooltip.appendChild(document.createTextNode(`الجزء رقم ${ordinal}`));
  tooltip.hidden = false;
  positionTooltip(chunkEl.getBoundingClientRect());
}

function hideActiveBadge() {
  if (els.activeChunkBadge) els.activeChunkBadge.hidden = true;
}

function isAnchorVisible(anchor) {
  if (!anchor || !anchor.isConnected) return false;
  const rect = anchor.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  if (rect.bottom < 0 || rect.top > window.innerHeight) return false;
  const pane = anchor.closest('#inputPaneBody, #outputPaneBody');
  if (pane) {
    const paneRect = pane.getBoundingClientRect();
    if (rect.bottom < paneRect.top || rect.top > paneRect.bottom) return false;
  }
  return true;
}

function positionActiveBadge(anchor) {
  const badge = els.activeChunkBadge;
  if (!badge || !anchor) {
    hideActiveBadge();
    return;
  }
  if (isMobileViewport() || !isAnchorVisible(anchor)) {
    hideActiveBadge();
    return;
  }
  const rect = anchor.getBoundingClientRect();
  let left = rect.left + rect.width / 2;
  left = Math.max(30, Math.min(left, window.innerWidth - 30));
  const pane = anchor.closest('#inputPaneBody, #outputPaneBody');
  const paneRect = pane ? pane.getBoundingClientRect() : null;
  badge.hidden = false;
  const badgeHeight = badge.offsetHeight || 18;
  let top = rect.top - 4;
  let transform = 'translate(-50%, -100%)';
  const minTop = paneRect ? Math.max(24, paneRect.top + 2) : 24;
  if (top - badgeHeight < minTop) {
    top = rect.bottom + 4;
    transform = 'translate(-50%, 0)';
  }
  badge.style.left = `${Math.round(left)}px`;
  badge.style.top = `${Math.round(top)}px`;
  badge.style.right = 'auto';
  badge.style.bottom = 'auto';
  badge.style.transform = transform;
  if (paneRect && badge.getBoundingClientRect().bottom > paneRect.bottom - 2) {
    hideActiveBadge();
  }
}

function refreshActiveBadge() {
  const anchor = state.activeAnchor && state.activeAnchor.isConnected ? state.activeAnchor : null;
  if (!state.activeChunkId || !anchor) {
    hideActiveBadge();
    return;
  }
  positionActiveBadge(anchor);
}

function scrollWithinPane(node) {
  if (!node) return;
  const pane = node.closest('#inputPaneBody, #outputPaneBody');
  if (!pane) return;
  const paneRect = pane.getBoundingClientRect();
  const rect = node.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  let delta = 0;
  if (rect.top < paneRect.top + 16) delta = rect.top - paneRect.top - 16;
  else if (rect.bottom > paneRect.bottom - 16) delta = rect.bottom - paneRect.bottom + 16;
  if (!delta) return;
  const top = Math.max(0, pane.scrollTop + delta);
  const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
  try {
    pane.scrollTo({ top, behavior });
  } catch {
    pane.scrollTop = top;
  }
}

function aiChunkIds() {
  if (!state.detection.data) return [];
  return state.detection.data.chunks.filter((chunk) => chunk.is_ai).map((chunk) => chunk.id);
}

function refreshMatchStepper() {
  const ids = aiChunkIds();
  const visible = state.view === 'annotated' && ids.length > 0;
  setHidden(els.matchStepper, !visible);
  if (!visible) {
    if (!ids.length) {
      state.matchIndex = 0;
      setText(els.matchPosition, '0 / 0');
    }
    setDisabled(els.prevChunkBtn, true);
    setDisabled(els.nextChunkBtn, true);
    return;
  }
  if (state.matchIndex > ids.length) state.matchIndex = 0;
  setText(els.matchPosition, `${state.matchIndex} / ${ids.length}`);
  const index = state.matchIndex;
  setDisabled(els.prevChunkBtn, index > 0 ? index <= 1 : false);
  setDisabled(els.nextChunkBtn, index > 0 ? index >= ids.length : false);
}

function activateChunk(id, anchor, { scroll = false } = {}) {
  const key = String(id);
  state.activeChunkId = key;
  document.querySelectorAll('.chunk.is-active').forEach((node) => node.classList.remove('is-active'));
  const nodes = queryChunkNodes(key);
  nodes.forEach((node) => node.classList.add('is-active'));
  state.activeAnchor = anchor && anchor.isConnected ? anchor : (nodes[0] || null);
  positionActiveBadge(state.activeAnchor);

  const ids = aiChunkIds().map(String);
  const index = ids.indexOf(key);
  state.matchIndex = index >= 0 ? index + 1 : 0;
  refreshMatchStepper();

  if (scroll) {
    nodes.forEach((node) => {
      if (node !== state.activeAnchor) scrollWithinPane(node);
    });
  }
}

function clearActiveChunk() {
  state.activeChunkId = null;
  state.activeAnchor = null;
  document.querySelectorAll('.chunk.is-active').forEach((node) => node.classList.remove('is-active'));
  hideActiveBadge();
  state.matchIndex = 0;
  refreshMatchStepper();
}

function stepMatch(direction) {
  const ids = aiChunkIds();
  if (!ids.length) return;
  let index = state.matchIndex;
  if (index <= 0) index = direction > 0 ? 1 : ids.length;
  else index = clamp(index + direction, 1, ids.length);
  const id = ids[index - 1];
  const target = document.querySelector(`#annotatedView ${chunkSelector(id)}`) || queryChunkNodes(id)[0];
  if (target) {
    target.focus({ preventScroll: true });
    activateChunk(String(id), target, { scroll: true });
  }
}

/* ------------------------------------------------------------------ */
/* Filters                                                            */
/* ------------------------------------------------------------------ */

function applyFilter(filter) {
  const next = filter === 'ai' || filter === 'human' ? filter : 'all';
  state.filter = next;
  [els.filterAll, els.filterAi, els.filterHuman].forEach((button) => {
    if (!button) return;
    const active = button.dataset.filter === next;
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
    button.classList.toggle('is-active', active);
  });
  [els.annotatedView, els.outputView].forEach((view) => {
    if (view) view.dataset.filter = next;
  });
}

/* ------------------------------------------------------------------ */
/* Humanization                                                       */
/* ------------------------------------------------------------------ */

function setHumanizeLoadingUI() {
  setDisabled(els.humanizeBtn, true);
  setDisabled(els.mobileHumanizeBtn, true);
  setText(els.humanizeBtnLabel, LOADING_CTA);
  setText(els.mobileHumanizeBtnLabel, LOADING_CTA);
  setHidden(els.outputLoading, false);
  setHidden(els.outputEmpty, true);
  setHidden(els.outputError, true);
  setHidden(els.outputView, true);
  setDisabled(els.copyBtn, true);
  setText(els.outputStatusLine, 'جارٍ إعادة الصياغة…');
}

async function runHumanize() {
  if (!state.text.trim()) return;
  if (state.detection.status === 'loading') return;
  if (state.humanization.status === 'loading') return;
  if (!state.currentChunks.some((chunk) => chunk.is_ai)) {
    showToast('لا توجد أجزاء مصنفة كذكاء اصطناعي لإعادة صياغتها.', 'error');
    return;
  }
  if (state.humanization.controller) {
    try {
      state.humanization.controller.abort();
    } catch {
      // Ignore abort races.
    }
  }

  const controller = new AbortController();
  state.humanization.status = 'loading';
  state.humanization.error = null;
  state.humanization.controller = controller;
  state.humanization.sourceChunks = state.currentChunks.map((chunk) => ({ ...chunk }));
  if (!state.outputGaps) {
    state.outputGaps = {
      leadingGap: state.leadingGap,
      gapAfter: new Map(state.gapAfter),
    };
  }
  setOutputBusy(true);
  setHumanizeLoadingUI();
  const stopProgress = startProgress(HUMANIZE_STAGES, {
    onStage: (text) => setText(els.outputLoadingText, text),
    onTick: ({ label }) => setText(els.outputStatusLine, `جارٍ إعادة الصياغة… ${label}`),
  });

  try {
    const response = await humanizeChunks(state.currentChunks, state.config, { signal: controller.signal });
    if (state.humanization.controller !== controller || controller.signal.aborted) return;
    applyHumanization(response);
  } catch (error) {
    if (state.humanization.controller !== controller || controller.signal.aborted || isAbortError(error)) return;
    handleHumanizationError(error);
  } finally {
    stopProgress();
    if (state.humanization.controller === controller) {
      state.humanization.controller = null;
      setOutputBusy(false);
    }
  }
}

function applyHumanization(response) {
  if (!response || typeof response !== 'object') {
    throw new ApiError('malformed', 'استجابة إعادة الصياغة غير مفهومة.');
  }
  const sourceChunks = state.humanization.sourceChunks || state.currentChunks;
  const returned = normalizeChunks(response.chunks);
  if (!returned.length) {
    throw new ApiError('malformed', 'استجابة إعادة الصياغة فارغة. حاول مرة أخرى.');
  }
  const merged = mergeChunks(sourceChunks, returned).map((chunk) => ({
    ...chunk,
    is_ai: normalizeScore(chunk.ai_prob) >= state.config.threshold,
  }));
  const before = normalizeScore(
    response.previous_ai_score !== undefined && response.previous_ai_score !== null
      ? response.previous_ai_score
      : (state.detection.data ? state.detection.data.overall_ai_score : weightedScore(sourceChunks)),
  );
  const after = normalizeScore(
    response.overall_ai_score !== undefined && response.overall_ai_score !== null
      ? response.overall_ai_score
      : weightedScore(merged),
  );

  state.humanization.status = 'success';
  state.humanization.error = null;
  state.humanization.data = {
    chunks: merged,
    overall_ai_score: after,
    previous_ai_score: before,
  };
  state.humanization.sourceChunks = null;
  state.currentChunks = merged;
  clearActiveChunk();

  renderOutputFromState();
  setHidden(els.outputEmpty, true);
  setHidden(els.outputLoading, true);
  setHidden(els.outputError, true);
  setHidden(els.outputView, false);
  setHidden(els.verifiedBadge, false);
  setHidden(els.deltaHeader, false);
  setText(els.outputErrorText, '');
  setDisabled(els.copyBtn, false);

  setText(els.deltaBefore, `${before.toFixed(1)}%`);
  setText(els.deltaAfter, `${after.toFixed(1)}%`);
  const drop = before - after;
  setText(els.deltaDrop, `${drop >= 0 ? '−' : '+'}${Math.abs(drop).toFixed(1)}`);

  setRingScore(after, { animate: true, phase: 'بعد المعالجة' });
  updateHumanizeAvailability(merged, { remaining: true });

  const words = wordCountOf(state.outputText);
  setText(els.outputStatusLine, `${arCount(words, WORD_FORMS)} · تمت إعادة الصياغة`);

  const dropPhrase = drop >= 0
    ? `انخفضت النسبة ${drop.toFixed(1)} نقطة`
    : `ارتفعت النسبة ${Math.abs(drop).toFixed(1)} نقطة`;
  showToast(`تمت إعادة الصياغة — ${dropPhrase}`, 'success');
  announce(`تمت إعادة الصياغة. النسبة بعد المعالجة ${after.toFixed(1)} بالمئة.`);
}

function restoreHumanizeCta() {
  updateHumanizeAvailability(state.currentChunks, { remaining: Boolean(state.humanization.data) });
}

function handleHumanizationError(error) {
  state.humanization.status = 'error';
  state.humanization.error = error;
  if (error && error.code !== 'malformed') {
    state.connectionState = 'error';
    refreshApiStatus();
  }
  if (!state.humanization.data) state.outputGaps = null;
  const message = userMessageFor(error);
  setHidden(els.outputLoading, true);
  setHidden(els.outputError, false);
  setHidden(els.outputView, !state.humanization.data);
  setText(els.outputErrorText, message);
  setDisabled(els.copyBtn, !state.humanization.data);
  setText(els.outputStatusLine, 'تعذرت إعادة الصياغة');
  restoreHumanizeCta();
  showToast(message, 'error');
  announce(message);
}

/* ------------------------------------------------------------------ */
/* Copy                                                               */
/* ------------------------------------------------------------------ */

function fallbackCopy(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '-1000px';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    if (typeof document.execCommand === 'function') ok = document.execCommand('copy');
  } finally {
    area.remove();
  }
  if (!ok) throw new Error('copy failed');
}

async function copyOutput() {
  const text = state.outputText;
  if (!text) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      fallbackCopy(text);
    }
    showToast('تم نسخ النص النهائي.', 'success');
  } catch {
    try {
      fallbackCopy(text);
      showToast('تم نسخ النص النهائي.', 'success');
    } catch {
      showToast('تعذر النسخ التلقائي. حدد النص وانسخه يدوياً.', 'error');
    }
  }
}

/* ------------------------------------------------------------------ */
/* Settings                                                           */
/* ------------------------------------------------------------------ */

function updateFooterThreshold() {
  if (!state.config) return;
  const node = document.querySelector('.footer-threshold .tabular');
  if (node) node.textContent = `${state.config.threshold}%`;
}

function populateSettings() {
  if (!state.config) return;
  setValue(els.apiUrlInput, state.config.apiBaseUrl || '');
  setValue(els.thresholdInput, String(state.config.threshold));
  setText(els.thresholdValue, `${state.config.threshold}%`);
  setHidden(els.apiUrlError, true);
  updateFooterThreshold();
}

function showApiUrlError(message) {
  setText(els.apiUrlError, message);
  setHidden(els.apiUrlError, false);
}

function persistConfig(patch) {
  try {
    state.config = saveConfig(patch);
  } catch (error) {
    state.config = { ...state.config, ...patch };
    if (error && error.message) showApiUrlError(error.message);
  }
  refreshApiStatus();
  return state.config;
}

function handleApiUrlChange() {
  if (!els.apiUrlInput || !state.config) return;
  let normalized;
  try {
    normalized = normalizeApiBaseUrl(els.apiUrlInput.value);
  } catch (error) {
    showApiUrlError(error.message || 'رابط الخادم غير صالح.');
    return;
  }
  setHidden(els.apiUrlError, true);
  const previous = state.config.apiBaseUrl;
  persistConfig({ apiBaseUrl: normalized });
  els.apiUrlInput.value = state.config.apiBaseUrl;
  if (state.config.apiBaseUrl !== previous) rerunDetectionAfterConfigChange();
}

function handleSettingsDone() {
  if (!els.settingsDialog) return;
  if (els.apiUrlInput && state.config) {
    try {
      normalizeApiBaseUrl(els.apiUrlInput.value);
    } catch (error) {
      showApiUrlError(error.message || 'رابط الخادم غير صالح.');
      els.apiUrlInput.focus();
      return;
    }
    handleApiUrlChange();
  }
  closeDialog(els.settingsDialog);
}

function handleThresholdInput() {
  if (!els.thresholdInput || !state.config) return;
  const value = clampInt(els.thresholdInput.value, 30, 90);
  setText(els.thresholdValue, `${value}%`);
  try {
    state.config = saveConfig({ threshold: value });
  } catch {
    state.config = { ...state.config, threshold: value };
  }
  updateFooterThreshold();
  reclassifyAll();
}

function reclassifyAll() {
  if (!state.config) return;
  clearActiveChunk();
  const threshold = state.config.threshold;
  if (state.detection.data) {
    state.detection.data.chunks = state.detection.data.chunks.map((chunk) => ({
      ...chunk,
      is_ai: normalizeScore(chunk.ai_prob) >= threshold,
    }));
  }
  if (state.humanization.data) {
    state.humanization.data.chunks = state.humanization.data.chunks.map((chunk) => ({
      ...chunk,
      is_ai: normalizeScore(chunk.ai_prob) >= threshold,
    }));
    state.currentChunks = state.humanization.data.chunks;
  } else if (state.detection.data) {
    state.currentChunks = state.detection.data.chunks;
  }

  if (state.detection.data) {
    renderInputAnnotation();
    renderCounts(state.detection.data.chunks);
  }
  if (state.humanization.data) renderOutputFromState();
  refreshMatchStepper();
  updateHumanizeAvailability(state.currentChunks, { remaining: Boolean(state.humanization.data) });
}

function rerunDetectionAfterConfigChange() {
  abortConnectionTest();
  state.connectionState = 'idle';
  refreshApiStatus();
  hideErrorBanner();
  // No automatic re-run: each check takes real server time.
  if (state.detection.status !== 'loading') setText(els.inputStatusLine, INPUT_STATUS_IDLE);
}

function abortConnectionTest() {
  if (!state.connectionController) return;
  try {
    state.connectionController.abort();
  } catch {
    // Ignore abort races.
  }
  state.connectionController = null;
  setDisabled(els.testConnectionBtn, false);
  setText(els.connectionResult, 'لم يُختبر الاتصال بعد');
}

async function handleTestConnection() {
  if (!state.config) return;
  abortConnectionTest();
  const controller = new AbortController();
  state.connectionController = controller;
  state.connectionState = 'checking';
  refreshApiStatus();
  setDisabled(els.testConnectionBtn, true);
  setText(els.connectionResult, 'جارٍ اختبار الاتصال…');

  try {
    const result = await testConnection(state.config, { signal: controller.signal });
    if (state.connectionController !== controller) return;
    const latency = Number(result && result.latencyMs);
    {
      state.connectionState = 'connected';
      refreshApiStatus();
      const latencyText = Number.isFinite(latency)
        ? ` خلال ${isolate(`${Math.round(latency)}`)} م.ث`
        : '';
      setText(els.connectionResult, `السيرفر يعمل، ورد${latencyText}.`);
    }
    showToast('تم اختبار الاتصال بنجاح.', 'success');
  } catch (error) {
    if (state.connectionController !== controller || isAbortError(error)) return;
    state.connectionState = 'error';
    refreshApiStatus();
    const message = userMessageFor(error);
    setText(els.connectionResult, message);
    showToast(message, 'error');
  } finally {
    if (state.connectionController === controller) {
      state.connectionController = null;
      setDisabled(els.testConnectionBtn, false);
    }
  }
}

function handleResetSettings() {
  state.config = clearConfig();
  populateSettings();
  setText(els.connectionResult, 'لم يُختبر الاتصال بعد');
  state.connectionState = 'idle';
  refreshApiStatus();
  reclassifyAll();
  rerunDetectionAfterConfigChange();
  showToast('تمت استعادة الإعدادات الافتراضية.', 'success');
}

function openSettings(opener) {
  populateSettings();
  setText(els.connectionResult, 'لم يُختبر الاتصال بعد');
  setHidden(els.apiUrlError, true);
  openDialog(els.settingsDialog, opener);
}

/* ------------------------------------------------------------------ */
/* Benchmarks                                                         */
/* ------------------------------------------------------------------ */

function asPercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return num > 0 && num <= 1 ? num * 100 : num;
}

function pctText(value) {
  return `${asPercent(value).toFixed(1)}%`;
}

function formatCount(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toLocaleString('en-US') : '0';
}

function metricTile(value, label, hint) {
  const tile = el('div', 'metric-tile');
  const valueNode = el('div', 'metric-tile__value', value);
  valueNode.dir = 'ltr';
  tile.appendChild(valueNode);
  tile.appendChild(el('div', 'metric-tile__label', label));
  if (hint) tile.appendChild(el('div', 'metric-tile__hint', hint));
  return tile;
}

function renderBenchmarksLoading() {
  if (!els.benchmarksBody) return;
  els.benchmarksBody.textContent = '';
  const wrap = el('div', 'benchmarks-loading');
  wrap.setAttribute('role', 'status');
  const spinner = el('span', 'spinner');
  spinner.setAttribute('aria-hidden', 'true');
  wrap.appendChild(spinner);
  wrap.appendChild(el('p', null, 'جارٍ تحميل نتائج التقييم…'));
  els.benchmarksBody.appendChild(wrap);
}

function renderBenchmarksError() {
  if (!els.benchmarksBody) return;
  els.benchmarksBody.textContent = '';
  const wrap = el('div', 'benchmarks-error');
  wrap.setAttribute('role', 'alert');
  wrap.appendChild(el('p', null, 'تعذر تحميل نتائج التقييم. تحقق من وجود benchmarks.json ثم حاول مرة أخرى.'));
  const retry = el('button', 'btn btn--secondary', 'إعادة المحاولة');
  retry.type = 'button';
  retry.addEventListener('click', () => loadBenchmarks(true));
  wrap.appendChild(retry);
  els.benchmarksBody.appendChild(wrap);
}

function buildMatrixTable(matrix) {
  const wrap = el('div', 'matrix-wrap');
  const table = el('table', 'confusion-matrix');
  table.appendChild(el('caption', 'sr-only', 'مصفوفة الالتباس لنموذج الكشف'));

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  ['', 'فعلي: AI', 'فعلي: بشري'].forEach((text) => {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = text;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  [
    ['متوقع: AI', 'tp', 'fp'],
    ['متوقع: بشري', 'fn', 'tn'],
  ].forEach(([label, firstKey, secondKey]) => {
    const row = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = label;
    row.appendChild(th);
    [firstKey, secondKey].forEach((key) => {
      const td = document.createElement('td');
      td.className = `cell--${key}`;
      td.dir = 'ltr';
      td.textContent = formatCount(matrix[key]);
      row.appendChild(td);
    });
    tbody.appendChild(row);
  });
  table.appendChild(tbody);
  wrap.appendChild(table);
  return wrap;
}

function buildReductionTable(rows) {
  const wrap = el('div', 'table-wrap');
  const table = el('table', 'benchmarks-table');
  table.appendChild(el('caption', 'sr-only', 'انخفاض نسبة الذكاء الاصطناعي بعد إعادة الصياغة'));

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  ['الحالة', 'قبل', 'بعد', 'الانخفاض'].forEach((text) => {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = text;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  rows.forEach((row) => {
    if (!row || typeof row !== 'object') return;
    const before = asPercent(row.before);
    const after = asPercent(row.after);
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = String(row.name ?? '—');
    tr.appendChild(th);
    [`${before.toFixed(1)}%`, `${after.toFixed(1)}%`, (before - after).toFixed(1)].forEach((value) => {
      const td = document.createElement('td');
      td.dir = 'ltr';
      td.textContent = value;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  wrap.appendChild(table);
  return wrap;
}

function renderBenchmarks() {
  if (!els.benchmarksBody || !state.benchmarks.data) return;
  const data = state.benchmarks.data;
  els.benchmarksBody.textContent = '';

  if (data.is_placeholder) {
    const warning = el('div', 'benchmark-warning');
    warning.appendChild(el('strong', null, 'تنبيه: '));
    warning.appendChild(document.createTextNode('القيم المعروضة توضيحية وليست نتائج قياس فعلية.'));
    els.benchmarksBody.appendChild(warning);
  }

  const detector = data.detector && typeof data.detector === 'object' ? data.detector : {};
  els.benchmarksBody.appendChild(el('h3', null, 'مؤشرات الكشف'));
  const summary = el('div', 'benchmarks-summary');
  summary.appendChild(metricTile(pctText(detector.precision), 'الإحكام (Precision)'));
  summary.appendChild(metricTile(pctText(detector.recall), 'الاستدعاء (Recall)'));
  summary.appendChild(metricTile(pctText(detector.f1), 'F1'));
  summary.appendChild(metricTile(
    pctText(detector.accuracy),
    'الدقة (Accuracy)',
    detector.test_size !== undefined ? `حجم الاختبار: ${formatCount(detector.test_size)}` : '',
  ));
  els.benchmarksBody.appendChild(summary);

  const models = data.models && typeof data.models === 'object' ? data.models : {};
  const chips = el('div', 'model-chips');
  [models.detector, models.humanizer].forEach((name) => {
    if (name) chips.appendChild(el('span', 'benchmark-badge', String(name)));
  });
  if (Number.isFinite(Number(models.threshold))) {
    chips.appendChild(el('span', 'benchmark-badge', `العتبة ${Number(models.threshold)}%`));
  }
  if (chips.childNodes.length) els.benchmarksBody.appendChild(chips);

  const humanizer = data.humanizer && typeof data.humanizer === 'object' ? data.humanizer : {};
  const humanizerKeys = ['chunks_tested', 'flagged_before', 'flagged_after', 'avg_score_drop', 'preservation_pct'];
  if (humanizerKeys.some((key) => humanizer[key] !== undefined)) {
    const section = el('section', 'benchmarks-section');
    section.appendChild(el('h3', null, 'إعادة الصياغة'));
    const grid = el('div', 'benchmarks-summary');
    if (humanizer.chunks_tested !== undefined) grid.appendChild(metricTile(formatCount(humanizer.chunks_tested), 'أجزاء مختبرة'));
    if (humanizer.flagged_before !== undefined) grid.appendChild(metricTile(formatCount(humanizer.flagged_before), 'مصنفة AI قبل'));
    if (humanizer.flagged_after !== undefined) grid.appendChild(metricTile(formatCount(humanizer.flagged_after), 'مصنفة AI بعد'));
    if (humanizer.avg_score_drop !== undefined) grid.appendChild(metricTile(asPercent(humanizer.avg_score_drop).toFixed(1), 'متوسط الانخفاض', 'نقطة'));
    if (humanizer.preservation_pct !== undefined) grid.appendChild(metricTile(pctText(humanizer.preservation_pct), 'نسبة الحفظ'));
    section.appendChild(grid);
    els.benchmarksBody.appendChild(section);
  }

  const matrix = detector.confusion_matrix && typeof detector.confusion_matrix === 'object'
    ? detector.confusion_matrix
    : null;
  if (matrix) {
    const section = el('section', 'benchmarks-section');
    section.appendChild(el('h3', null, 'مصفوفة الالتباس'));
    section.appendChild(buildMatrixTable(matrix));
    els.benchmarksBody.appendChild(section);
  }

  const reduction = Array.isArray(data.score_reduction) ? data.score_reduction : [];
  if (reduction.length) {
    const section = el('section', 'benchmarks-section');
    section.appendChild(el('h3', null, 'انخفاض النسبة حسب الحالة'));
    section.appendChild(buildReductionTable(reduction));
    els.benchmarksBody.appendChild(section);
  }

  const noteParts = [];
  if (data.dataset) noteParts.push(String(data.dataset));
  if (data.updated_at) noteParts.push(`آخر تحديث: ${data.updated_at}`);
  if (data.notes) noteParts.push(String(data.notes));
  if (noteParts.length) {
    const note = el('div', 'benchmarks-note');
    note.textContent = noteParts.join(' · ');
    els.benchmarksBody.appendChild(note);
  }
}

async function loadBenchmarks(force = false) {
  if (state.benchmarks.status === 'loading') return;
  if (state.benchmarks.status === 'loaded' && !force) return;

  state.benchmarks.status = 'loading';
  renderBenchmarksLoading();

  if (state.benchmarksController) {
    try {
      state.benchmarksController.abort();
    } catch {
      // Ignore abort races.
    }
  }
  const controller = new AbortController();
  state.benchmarksController = controller;
  const timeout = setTimeout(() => {
    try {
      controller.abort();
    } catch {
      // Ignore abort races.
    }
  }, 15000);

  try {
    if (typeof fetch !== 'function') throw new Error('fetch unavailable');
    const response = await fetch('./benchmarks.json', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!data || typeof data !== 'object') throw new Error('ملف نتائج غير صالح');
    state.benchmarks = { status: 'loaded', data, error: null };
    renderBenchmarks();
  } catch (error) {
    if (state.benchmarksController !== controller) return;
    state.benchmarks = { status: 'error', data: null, error };
    renderBenchmarksError();
  } finally {
    clearTimeout(timeout);
    if (state.benchmarksController === controller) state.benchmarksController = null;
  }
}

function openBenchmarks(opener) {
  openDialog(els.benchmarksDialog, opener);
  if (state.benchmarks.status === 'idle') loadBenchmarks();
  else if (state.benchmarks.status === 'error') renderBenchmarksError();
}

/* ------------------------------------------------------------------ */
/* Dialogs                                                            */
/* ------------------------------------------------------------------ */

function focusDialogOpener() {
  const opener = state.dialogOpener;
  state.dialogOpener = null;
  if (opener && opener.isConnected && typeof opener.focus === 'function') opener.focus();
}

function openDialog(dialog, opener) {
  if (!dialog) return;
  state.dialogOpener = opener || document.activeElement;
  if (dialog.open) return;
  if (typeof dialog.showModal === 'function') {
    try {
      dialog.showModal();
    } catch {
      dialog.setAttribute('open', '');
    }
  } else {
    dialog.setAttribute('open', '');
  }
}

function closeDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === 'function' && dialog.open) {
    dialog.close();
  } else {
    dialog.removeAttribute('open');
    focusDialogOpener();
  }
}

function wireDialog(dialog) {
  if (!dialog) return;
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeDialog(dialog);
  });
  dialog.addEventListener('close', focusDialogOpener);
}

/* ------------------------------------------------------------------ */
/* Chunk event handlers                                               */
/* ------------------------------------------------------------------ */

function handleChunkClick(event) {
  const chunk = event.target && event.target.closest ? event.target.closest('.chunk') : null;
  if (!chunk) return;
  activateChunk(chunk.dataset.chunkId, chunk, { scroll: true });
}

function handleChunkKeydown(event) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const chunk = event.target && event.target.closest ? event.target.closest('.chunk') : null;
  if (!chunk) return;
  event.preventDefault();
  activateChunk(chunk.dataset.chunkId, chunk, { scroll: true });
}

function handleChunkMouseOver(event) {
  const chunk = event.target && event.target.closest ? event.target.closest('.chunk') : null;
  if (!chunk) return;
  if (event.relatedTarget && chunk.contains(event.relatedTarget)) return;
  setPeers(chunk.dataset.chunkId, chunk);
  if (chunk.dataset.chunkAi === '1') showChunkTooltip(chunk);
}

function handleChunkMouseOut(event) {
  const chunk = event.target && event.target.closest ? event.target.closest('.chunk') : null;
  if (!chunk) return;
  if (event.relatedTarget && chunk.contains(event.relatedTarget)) return;
  clearPeers();
  hideChunkTooltip();
}

function handleChunkFocusIn(event) {
  const chunk = event.target && event.target.closest ? event.target.closest('.chunk') : null;
  if (!chunk) return;
  setPeers(chunk.dataset.chunkId, chunk);
  if (chunk.dataset.chunkAi === '1') showChunkTooltip(chunk);
}

function handleChunkFocusOut(event) {
  const chunk = event.target && event.target.closest ? event.target.closest('.chunk') : null;
  if (!chunk) return;
  if (event.relatedTarget && chunk.contains(event.relatedTarget)) return;
  clearPeers();
  hideChunkTooltip();
}

function handlePaneScroll() {
  hideChunkTooltip();
  refreshActiveBadge();
}

function abortAllRequests() {
  [state.detection.controller, state.humanization.controller, state.connectionController, state.benchmarksController]
    .forEach((controller) => {
      if (!controller) return;
      try {
        controller.abort();
      } catch {
        // Ignore abort races.
      }
    });
}

function cancelDetection() {
  if (state.detection.status !== 'loading') return;
  invalidateDetection();
  setText(els.inputStatusLine, 'أُلغي الفحص. اضغط «افحص النص» للمحاولة من جديد.');
  setDisabled(els.detectBtn, !state.text.trim());
}

function handlePageShow(event) {
  if (!event.persisted) return;
  if (state.detection.status === 'loading') {
    state.detection.status = 'idle';
    state.detection.controller = null;
    setDetectionLoading(false);
    setText(els.inputStatusLine, INPUT_STATUS_IDLE);
    if (!state.humanization.data) {
      setText(els.scorePhase, state.detection.data ? 'نتيجة الفحص' : 'بانتظار النص');
      setText(els.mobileScorePhase, state.detection.data ? 'نتيجة الفحص' : 'بانتظار النص');
    }
  }
  if (state.humanization.status === 'loading') {
    state.humanization.status = 'idle';
    state.humanization.controller = null;
    setOutputBusy(false);
    setHidden(els.outputLoading, true);
    restoreHumanizeCta();
  }
  if (state.connectionController) {
    state.connectionController = null;
    setDisabled(els.testConnectionBtn, false);
    setText(els.connectionResult, 'لم يُختبر الاتصال بعد');
    state.connectionState = 'idle';
    refreshApiStatus();
  }
  if (state.benchmarks.status === 'loading') {
    state.benchmarksController = null;
    state.benchmarks.status = 'idle';
    if (els.benchmarksDialog && els.benchmarksDialog.open) loadBenchmarks();
  }
}

/* ------------------------------------------------------------------ */
/* Global keyboard                                                    */
/* ------------------------------------------------------------------ */

function handleGlobalKeydown(event) {
  const openDialogEl = document.querySelector('dialog[open]');
  if (event.key === 'Escape') {
    if (openDialogEl) {
      event.preventDefault();
      closeDialog(openDialogEl);
      return;
    }
    clearActiveChunk();
    hideChunkTooltip();
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    if (openDialogEl) return;
    if (els.humanizeBtn && !els.humanizeBtn.disabled) {
      event.preventDefault();
      runHumanize();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Wiring                                                             */
/* ------------------------------------------------------------------ */

function wireEvents() {
  on(els.textInput, 'input', handleTextInput);
  on(els.textInput, 'paste', () => {
    state.pendingAutoAnnotate = true;
  });

  on(els.sampleBtn, 'click', () => setTextValue(SAMPLE_TEXT, { autoAnnotate: true }));
  on(els.detectBtn, 'click', () => {
    state.pendingAutoAnnotate = true;
    runDetection();
  });
  on(els.detectCancelBtn, 'click', cancelDetection);
  on(els.textInput, 'keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation(); // Ctrl+Enter in the text box checks; elsewhere it rewrites.
      if (state.detection.status === 'loading' || !state.text.trim()) return;
      state.pendingAutoAnnotate = true;
      runDetection();
    }
  });
  on(els.clearBtn, 'click', () => setTextValue('', { focus: true }));

  on(els.editToggleBtn, 'click', () => setView('edit', { focusText: true }));
  on(els.showAnnotatedBtn, 'click', () => setView('annotated'));
  on(els.prevChunkBtn, 'click', () => stepMatch(-1));
  on(els.nextChunkBtn, 'click', () => stepMatch(1));

  [els.filterAll, els.filterAi, els.filterHuman].forEach((button) => {
    on(button, 'click', () => applyFilter(button.dataset.filter || 'all'));
  });

  on(els.humanizeBtn, 'click', runHumanize);
  on(els.mobileHumanizeBtn, 'click', runHumanize);
  on(els.copyBtn, 'click', copyOutput);

  on(els.settingsBtn, 'click', () => openSettings(els.settingsBtn));
  on(els.apiStatusBtn, 'click', () => openSettings(els.apiStatusBtn));
  on(els.benchmarksBtn, 'click', () => openBenchmarks(els.benchmarksBtn));
  on(els.closeSettingsBtn, 'click', () => closeDialog(els.settingsDialog));
  on(els.settingsDoneBtn, 'click', handleSettingsDone);
  on(els.closeBenchmarksBtn, 'click', () => closeDialog(els.benchmarksDialog));

  on(els.apiUrlInput, 'change', handleApiUrlChange);
  on(els.apiUrlInput, 'input', () => setHidden(els.apiUrlError, true));
  on(els.thresholdInput, 'input', handleThresholdInput);
  on(els.testConnectionBtn, 'click', handleTestConnection);
  on(els.resetSettingsBtn, 'click', handleResetSettings);

  on(els.errorRetryBtn, 'click', () => {
    hideErrorBanner();
    runDetection();
  });
  on(els.errorSettingsBtn, 'click', () => openSettings(els.errorSettingsBtn));
  on(els.errorDismissBtn, 'click', hideErrorBanner);
  on(els.outputRetryBtn, 'click', runHumanize);

  [els.annotatedView, els.outputView].forEach((view) => {
    on(view, 'click', handleChunkClick);
    on(view, 'keydown', handleChunkKeydown);
    on(view, 'mouseover', handleChunkMouseOver);
    on(view, 'mouseout', handleChunkMouseOut);
    on(view, 'focusin', handleChunkFocusIn);
    on(view, 'focusout', handleChunkFocusOut);
  });

  on(els.inputPaneBody, 'scroll', handlePaneScroll, { passive: true });
  on(els.outputPaneBody, 'scroll', handlePaneScroll, { passive: true });
  on(window, 'scroll', handlePaneScroll, { passive: true });
  on(window, 'resize', handlePaneScroll);
  on(document, 'keydown', handleGlobalKeydown);
  on(window, 'pagehide', abortAllRequests);
  on(window, 'pageshow', handlePageShow);
}

/* ------------------------------------------------------------------ */
/* Init                                                               */
/* ------------------------------------------------------------------ */

function resetInitialUI() {
  state.text = els.textInput ? els.textInput.value : '';
  state.pendingAutoAnnotate = false;
  updateCounters();
  setView('edit');
  resetRing();
  resetCounts();
  setDisabled(els.humanizeBtn, true);
  setText(els.humanizeBtnLabel, DEFAULT_CTA);
  syncMobileCta();
  resetOutputPane();
  hideErrorBanner();
  setDetectionLoading(false);
  setHidden(els.matchStepper, true);
  setHidden(els.editToggleBtn, true);
  setHidden(els.showAnnotatedBtn, true);
  setHidden(els.verifiedBadge, true);
  setHidden(els.deltaHeader, true);
  setText(els.matchPosition, '0 / 0');
  setDisabled(els.prevChunkBtn, true);
  setDisabled(els.nextChunkBtn, true);
  setText(els.inputStatusLine, INPUT_STATUS_IDLE);
  setDisabled(els.detectBtn, !state.text.trim());
  setText(els.lastScanAt, 'آخر فحص: —');
  hideChunkTooltip();
  hideActiveBadge();
}

function init() {
  bindElements();
  state.config = loadConfig();
  populateSettings();
  applyFilter('all');
  resetInitialUI();
  wireEvents();
  wireDialog(els.settingsDialog);
  wireDialog(els.benchmarksDialog);
  refreshApiStatus();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
