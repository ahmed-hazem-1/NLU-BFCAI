export class ApiError extends Error {
  constructor(code, userMessage, status = 0) {
    super(userMessage || 'حدث خطأ غير متوقع.');
    this.name = 'ApiError';
    this.code = String(code || 'unknown');
    this.userMessage = userMessage || 'حدث خطأ غير متوقع.';
    this.status = Number.isFinite(Number(status)) ? Number(status) : 0;
  }
}

// Every result comes from the real backend; there is no demo or mock data.
// The models take around 30 seconds per request, so wait up to one minute.
export const REQUEST_TIMEOUT_MS = 60000;
const DEFAULT_TIMEOUT_MS = REQUEST_TIMEOUT_MS;
const TEST_TIMEOUT_MS = REQUEST_TIMEOUT_MS;

export const SERVER_DOWN_MESSAGE = 'للأسف السيرفر غير متاح حالياً، حاول لاحقاً.';
const SERVER_TIMEOUT_MESSAGE = 'للأسف السيرفر لم يرد خلال دقيقة، وقد يكون غير متاح حالياً. حاول لاحقاً.';
const SERVER_BAD_REPLY_MESSAGE = 'للأسف وصل رد غير مفهوم من السيرفر. حاول لاحقاً.';
export async function detectText(text, config, { signal } = {}) {
  const sourceText = String(text ?? '');
  const baseUrl = getRequiredBaseUrl(config);
  const payload = await requestJson(
    `${baseUrl}/detect`,
    {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ text: sourceText, threshold: clampThreshold(config?.threshold) }),
    },
    signal,
    DEFAULT_TIMEOUT_MS,
  );

  return normalizeDetectResponse(payload, config, sourceText);
}

export async function humanizeChunks(chunks, config, { signal } = {}) {
  const inputChunks = Array.isArray(chunks) ? chunks : [];
  const baseUrl = getRequiredBaseUrl(config);
  const normalizedInput = normalizeChunks(inputChunks, config, { forRequest: true, sourceChunks: inputChunks });
  const threshold = clampThreshold(config?.threshold);
  const payload = await requestJson(
    `${baseUrl}/humanize`,
    {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        chunks: normalizedInput.map((chunk) => ({
          id: chunk.id,
          text: chunk.text,
          ai_prob: chunk.ai_prob,
          is_ai: chunk.is_ai,
        })),
        threshold: Number(threshold.toFixed(1)),
      }),
    },
    signal,
    DEFAULT_TIMEOUT_MS,
  );

  return normalizeHumanizeResponse(payload, config, normalizedInput);
}

export async function testConnection(config, { signal } = {}) {
  const baseUrl = getRequiredBaseUrl(config);
  const started = nowMs();
  await requestJson(
    `${baseUrl}/detect`,
    {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ text: 'اختبار اتصال.', threshold: clampThreshold(config?.threshold) }),
    },
    signal,
    TEST_TIMEOUT_MS,
  );

  return { ok: true, latencyMs: Math.max(0, Math.round(nowMs() - started)), mode: 'api' };
}

function jsonHeaders() {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

function getRequiredBaseUrl(config) {
  const baseUrl = typeof config?.apiBaseUrl === 'string' ? config.apiBaseUrl.trim().replace(/\/+$/, '') : '';
  if (!baseUrl) {
    throw new ApiError('network', 'رابط السيرفر غير مضبوط. افتح الإعدادات واضغط «استعادة الافتراضي».');
  }
  return baseUrl;
}

function clampThreshold(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 60;
  return Math.min(90, Math.max(30, Math.round(num)));
}

function clampScore(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const scaled = num >= 0 && num <= 1 ? num * 100 : num;
  return Math.round(Math.min(100, Math.max(0, scaled)) * 10) / 10;
}

function normalizeForMatch(text) {
  return String(text ?? '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

function weightedAverage(chunks) {
  const items = Array.isArray(chunks) ? chunks : [];
  let weightedSum = 0;
  let totalWeight = 0;
  for (const chunk of items) {
    const text = String(chunk?.text ?? '');
    const weight = Math.max(1, text.trim().length);
    const score = clampScore(chunk?.ai_prob);
    weightedSum += score * weight;
    totalWeight += weight;
  }
  if (totalWeight === 0) return 0;
  return Math.round((weightedSum / totalWeight) * 10) / 10;
}

function makeChunkId(value, fallback) {
  const num = Number(value);
  if (Number.isInteger(num) && num >= 0) return num;
  return fallback;
}

function normalizeChunks(chunks, config, { forRequest = false, sourceChunks = [] } = {}) {
  const list = Array.isArray(chunks) ? chunks : [];
  const threshold = clampThreshold(config?.threshold);
  const sourceById = new Map();

  for (let i = 0; i < sourceChunks.length; i += 1) {
    const src = sourceChunks[i];
    if (src && typeof src === 'object') {
      const id = makeChunkId(src.id, i);
      sourceById.set(id, src);
    }
  }

  return list.map((item, index) => {
    const safe = item && typeof item === 'object' ? item : {};
    const id = makeChunkId(safe.id, index);
    const source = sourceById.get(id);
    const text = typeof safe.text === 'string' ? safe.text : (typeof source?.text === 'string' ? source.text : '');
    const aiProb = clampScore(safe.ai_prob ?? safe.aiProb ?? source?.ai_prob ?? 0);
    const isAi = typeof safe.is_ai === 'boolean' ? safe.is_ai : (typeof safe.isAi === 'boolean' ? safe.isAi : aiProb >= threshold);

    const normalized = {
      id,
      text,
      ai_prob: aiProb,
      is_ai: Boolean(isAi),
    };

    if (!forRequest) {
      if (typeof safe.was_rewritten === 'boolean') {
        normalized.was_rewritten = safe.was_rewritten;
      } else if (typeof source?.text === 'string') {
        // Leave undefined here; humanize normalization may fill it explicitly.
      }
    }

    return normalized;
  });
}

function normalizeDetectResponse(payload, config, sourceText) {
  const root = payload && typeof payload === 'object' ? payload : {};
  const rawChunks = Array.isArray(root.chunks) ? root.chunks : null;
  if (!rawChunks) {
    // Some APIs may return an array directly.
    if (Array.isArray(payload)) {
      const chunks = normalizeChunks(payload, config);
      return {
        overall_ai_score: weightedAverage(chunks),
        chunks,
      };
    }
    throw new ApiError('malformed', SERVER_BAD_REPLY_MESSAGE);
  }

  const chunks = normalizeChunks(rawChunks, config);
  if (chunks.length === 0 && String(sourceText ?? '').trim()) {
    throw new ApiError('malformed', SERVER_BAD_REPLY_MESSAGE);
  }

  const overall = root.overall_ai_score ?? root.overallAiScore;
  return {
    overall_ai_score: overall === undefined ? weightedAverage(chunks) : clampScore(overall),
    chunks,
  };
}

function normalizeHumanizeResponse(payload, config, inputChunks) {
  const root = payload && typeof payload === 'object' ? payload : {};
  const rawChunks = Array.isArray(root.chunks) ? root.chunks : (Array.isArray(payload) ? payload : null);
  if (!rawChunks) {
    throw new ApiError('malformed', SERVER_BAD_REPLY_MESSAGE);
  }

  const inputById = new Map();
  for (let i = 0; i < inputChunks.length; i += 1) {
    const chunk = inputChunks[i];
    inputById.set(makeChunkId(chunk?.id, i), chunk);
  }

  const normalized = rawChunks.map((item, index) => {
    const safe = item && typeof item === 'object' ? item : {};
    const id = makeChunkId(safe.id, index);
    const input = inputById.get(id);
    const text = typeof safe.text === 'string' && safe.text.trim() ? safe.text : (input?.text ?? '');
    const aiProb = clampScore(safe.ai_prob ?? safe.aiProb ?? input?.ai_prob ?? 0);
    const isAi = typeof safe.is_ai === 'boolean' ? safe.is_ai : (typeof safe.isAi === 'boolean' ? safe.isAi : aiProb >= clampThreshold(config?.threshold));

    let wasRewritten;
    if (typeof safe.was_rewritten === 'boolean') {
      wasRewritten = safe.was_rewritten;
    } else if (typeof safe.wasRewritten === 'number') {
      wasRewritten = safe.wasRewritten !== 0;
    } else if (input) {
      wasRewritten = Boolean(input.is_ai) && normalizeForMatch(text) !== normalizeForMatch(input.text);
    } else {
      wasRewritten = false;
    }

    return {
      id,
      text,
      ai_prob: aiProb,
      is_ai: Boolean(isAi),
      was_rewritten: Boolean(wasRewritten),
    };
  });

  // Ensure every input chunk exists in output; fall back to original text.
  const seen = new Set(normalized.map((c) => c.id));
  for (let i = 0; i < inputChunks.length; i += 1) {
    const input = inputChunks[i];
    const id = makeChunkId(input?.id, i);
    if (seen.has(id)) continue;
    normalized.splice(i, 0, {
      id,
      text: String(input?.text ?? ''),
      ai_prob: clampScore(input?.ai_prob ?? 0),
      is_ai: Boolean(input?.is_ai),
      was_rewritten: false,
    });
  }

  const previous = root.previous_ai_score ?? root.previousAiScore;
  const overall = root.overall_ai_score ?? root.overallAiScore;
  return {
    previous_ai_score: previous === undefined ? weightedAverage(inputChunks) : clampScore(previous),
    overall_ai_score: overall === undefined ? weightedAverage(normalized) : clampScore(overall),
    chunks: normalized,
  };
}

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function createAbortError() {
  return new ApiError('aborted', 'تم إلغاء العملية.');
}

function isAbortError(error) {
  return error?.name === 'AbortError' || error?.code === 'aborted';
}

function isTimeoutError(error) {
  return error?.name === 'TimeoutError' || error?.code === 'timeout';
}

async function requestJson(url, options, externalSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException('Timeout', 'TimeoutError'));
  }, timeoutMs);

  const onAbort = () => {
    controller.abort(externalSignal?.reason || new DOMException('Aborted', 'AbortError'));
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeout);
      onAbort();
    } else {
      externalSignal.addEventListener('abort', onAbort, { once: true });
    }
  }

  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timeout);
    if (externalSignal) externalSignal.removeEventListener('abort', onAbort);

    if (timedOut || (isTimeoutError(error) && !externalSignal?.aborted)) {
      throw new ApiError('timeout', SERVER_TIMEOUT_MESSAGE);
    }

    if (externalSignal?.aborted || isAbortError(error)) {
      throw createAbortError();
    }

    throw new ApiError('network', SERVER_DOWN_MESSAGE);
  }

  clearTimeout(timeout);
  if (externalSignal) externalSignal.removeEventListener('abort', onAbort);

  let data = null;
  const contentType = response.headers?.get?.('content-type') || '';
  const isJson = contentType.includes('application/json');
  try {
    if (isJson) {
      data = await response.json();
    } else {
      const textBody = await response.text();
      if (textBody) {
        try {
          data = JSON.parse(textBody);
        } catch {
          data = textBody;
        }
      }
    }
  } catch {
    throw new ApiError('malformed', SERVER_BAD_REPLY_MESSAGE, response.status);
  }

  if (!response.ok) {
    const detail = extractErrorDetail(data);
    const known = translateServerError(detail, response.status);
    if (known) throw new ApiError(known.code, known.message, response.status);
    // Never show raw server text; the user only needs to know it failed.
    throw new ApiError('http', SERVER_DOWN_MESSAGE, response.status);
  }

  if (data === null || data === undefined || typeof data === 'string') {
    throw new ApiError('malformed', SERVER_BAD_REPLY_MESSAGE);
  }

  return data;
}

// Known backend / Hugging Face messages, shown to users in Arabic.
function translateServerError(detail, status) {
  const text = String(detail || '');
  if (/zerogpu|gpu quota|quota exceeded|runs limit/i.test(text)) {
    return {
      code: 'quota',
      message: 'للأسف السيرفر غير متاح حالياً لأن الحصة المجانية للمعالجة على Hugging Face انتهت. حاول لاحقاً.',
    };
  }
  if (/humanizer is not configured/i.test(text)) {
    return {
      code: 'unavailable',
      message: 'للأسف خدمة إعادة الصياغة غير متاحة حالياً على السيرفر. حاول لاحقاً.',
    };
  }
  if (/detector model is not configured|could not download the model/i.test(text)) {
    return {
      code: 'unavailable',
      message: 'للأسف نموذج الكشف غير جاهز على السيرفر حالياً. حاول لاحقاً.',
    };
  }
  if (/text cannot be empty/i.test(text)) {
    return { code: 'http', message: 'لا يمكن فحص نص فارغ.' };
  }
  if (status === 502 || status === 503 || status === 504) {
    return {
      code: 'unavailable',
      message: SERVER_DOWN_MESSAGE,
    };
  }
  return null;
}

function extractErrorDetail(data) {
  if (!data) return '';
  if (typeof data === 'string') return data.trim().slice(0, 240);
  if (typeof data === 'object') {
    const detail = data.detail ?? data.message ?? data.error;
    if (typeof detail === 'string') return detail.trim().slice(0, 240);
    if (Array.isArray(detail)) {
      const parts = detail
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object' && typeof item.msg === 'string') return item.msg;
          return '';
        })
        .filter(Boolean);
      if (parts.length) return parts.join(' - ').slice(0, 240);
    }
  }
  return '';
}

