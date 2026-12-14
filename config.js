// v3: there is no demo mode any more; older saved settings are not reused.
export const STORAGE_KEY = 'nlu-ai.config.v3';

export const DEFAULT_API_BASE_URL = 'https://omnia-n-mirsad-backend-rest.hf.space';

export const DEFAULT_CONFIG = Object.freeze({
  apiBaseUrl: DEFAULT_API_BASE_URL,
  threshold: 60,
});

const MIN_THRESHOLD = 30;
const MAX_THRESHOLD = 90;

function clampThreshold(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_CONFIG.threshold;
  const rounded = Math.round(num);
  return Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, rounded));
}

// Returns a clean URL, or '' when the field is empty (meaning: use the default server).
export function normalizeApiBaseUrl(raw) {
  const trimmed = String(raw ?? '').trim();
  if (trimmed === '') return '';

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('رابط السيرفر غير صالح. أدخل رابطاً يبدأ بـ http أو https.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('رابط السيرفر غير صالح. يجب أن يبدأ بـ http أو https.');
  }

  url.pathname = url.pathname.replace(/\/+$/, '');
  url.search = '';
  url.hash = '';

  return url.toString().replace(/\/+$/, '');
}

function safeUrl(raw) {
  try {
    return normalizeApiBaseUrl(raw) || DEFAULT_API_BASE_URL;
  } catch {
    return DEFAULT_API_BASE_URL;
  }
}

function readStored() {
  try {
    if (typeof localStorage === 'undefined' || localStorage === null) return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function loadConfig() {
  const stored = readStored() || {};
  return {
    apiBaseUrl: safeUrl(stored.apiBaseUrl),
    threshold: clampThreshold(stored.threshold ?? DEFAULT_CONFIG.threshold),
  };
}

export function saveConfig(patch) {
  const current = loadConfig();
  const source = patch && typeof patch === 'object' ? patch : {};

  let apiBaseUrl = current.apiBaseUrl;
  if (Object.prototype.hasOwnProperty.call(source, 'apiBaseUrl')) {
    // Throws an Arabic error for an invalid URL, so it is never saved.
    apiBaseUrl = normalizeApiBaseUrl(source.apiBaseUrl) || DEFAULT_API_BASE_URL;
  }
  const threshold = Object.prototype.hasOwnProperty.call(source, 'threshold')
    ? clampThreshold(source.threshold)
    : current.threshold;

  const next = { apiBaseUrl, threshold };
  try {
    if (typeof localStorage !== 'undefined' && localStorage !== null) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Storage may be unavailable; the validated config is still returned.
  }
  return next;
}

export function clearConfig() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage !== null) {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors; defaults remain authoritative.
  }
  return { ...DEFAULT_CONFIG };
}
