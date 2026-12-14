// v2: the live backend became the default, so settings saved under v1 (demo mode) are not reused.
export const STORAGE_KEY = 'nlu-ai.config.v2';

export const DEFAULT_API_BASE_URL = 'https://omnia-n-mirsad-backend-rest.hf.space';

export const DEFAULT_CONFIG = Object.freeze({
  apiBaseUrl: DEFAULT_API_BASE_URL,
  mockMode: false,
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

function normalizeMockMode(value, fallback = DEFAULT_CONFIG.mockMode) {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

export function normalizeApiBaseUrl(raw) {
  const trimmed = String(raw ?? '').trim();
  if (trimmed === '') return '';

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('رابط الخادم غير صالح. أدخل رابطاً يبدأ بـ http أو https.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('رابط الخادم غير صالح. يجب أن يبدأ بـ http أو https.');
  }

  // Strip trailing slashes while preserving origin and any intentional path.
  url.pathname = url.pathname.replace(/\/+$/, '');
  url.search = '';
  url.hash = '';

  return url.toString().replace(/\/+$/, '');
}

function normalizeConfigObject(input, base = DEFAULT_CONFIG) {
  const source = input && typeof input === 'object' ? input : {};
  const merged = { ...base, ...source };

  const rawUrl = merged.apiBaseUrl ?? '';
  let apiBaseUrl;
  if (typeof rawUrl === 'string' && rawUrl.trim() === '') {
    apiBaseUrl = '';
  } else {
    apiBaseUrl = normalizeApiBaseUrl(rawUrl);
  }

  const mockMode = normalizeMockMode(merged.mockMode, base.mockMode ?? DEFAULT_CONFIG.mockMode);
  const threshold = clampThreshold(merged.threshold ?? base.threshold ?? DEFAULT_CONFIG.threshold);

  return { apiBaseUrl, mockMode, threshold };
}

function safeStoredConfig() {
  // Tolerant reader: never throws; falls back to defaults on bad storage data.
  try {
    if (typeof localStorage === 'undefined' || localStorage === null) return { ...DEFAULT_CONFIG };
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw);
    const source = parsed && typeof parsed === 'object' ? parsed : {};

    let apiBaseUrl = DEFAULT_CONFIG.apiBaseUrl;
    if (typeof source.apiBaseUrl === 'string' && source.apiBaseUrl.trim() === '') {
      apiBaseUrl = '';
    } else if (typeof source.apiBaseUrl === 'string') {
      try {
        apiBaseUrl = normalizeApiBaseUrl(source.apiBaseUrl);
      } catch {
        apiBaseUrl = DEFAULT_CONFIG.apiBaseUrl;
      }
    }

    return {
      apiBaseUrl,
      mockMode: normalizeMockMode(source.mockMode, DEFAULT_CONFIG.mockMode),
      threshold: clampThreshold(source.threshold ?? DEFAULT_CONFIG.threshold),
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function loadConfig() {
  return safeStoredConfig();
}

export function saveConfig(patch) {
  const current = safeStoredConfig();
  const source = patch && typeof patch === 'object' ? patch : {};

  // Validate URL explicitly when provided so invalid URLs are never persisted.
  let nextApiBaseUrl = current.apiBaseUrl;
  if (Object.prototype.hasOwnProperty.call(source, 'apiBaseUrl')) {
    const rawUrl = source.apiBaseUrl;
    if (typeof rawUrl === 'string' && rawUrl.trim() === '') {
      nextApiBaseUrl = '';
    } else {
      nextApiBaseUrl = normalizeApiBaseUrl(rawUrl); // throws Arabic error if invalid
    }
  }

  const next = normalizeConfigObject(
    {
      ...current,
      ...source,
      apiBaseUrl: nextApiBaseUrl,
    },
    current,
  );

  try {
    if (typeof localStorage !== 'undefined' && localStorage !== null) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Storage may be unavailable or full; return validated config anyway.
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
