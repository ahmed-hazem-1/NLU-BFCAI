export class ApiError extends Error {
  constructor(code, userMessage, status = 0) {
    super(userMessage || 'حدث خطأ غير متوقع.');
    this.name = 'ApiError';
    this.code = String(code || 'unknown');
    this.userMessage = userMessage || 'حدث خطأ غير متوقع.';
    this.status = Number.isFinite(Number(status)) ? Number(status) : 0;
  }
}

// The backend runs on a Hugging Face ZeroGPU Space: the first call after it sleeps
// can take a minute or more while it wakes up and loads the models.
const DEFAULT_TIMEOUT_MS = 120000;
const TEST_TIMEOUT_MS = 90000;
const MOCK_DETECT_DELAY_MS = 400;
const MOCK_HUMANIZE_MIN_DELAY_MS = 500;
const MOCK_HUMANIZE_MAX_DELAY_MS = 800;

const SAMPLE_CURATED_REWRITES = new Map([
  [
    normalizeForMatch('تُعد تقنيات الذكاء الاصطناعي من أبرز الركائز التي تعتمد عليها المؤسسات الحديثة في تحسين كفاءة العمل وتسريع وتيرة الإنجاز.'),
    'الذكاء الاصطناعي صار اليوم ركيزة مهمة عند كثير من المؤسسات، لأنه يساعدها تشتغل بكفاءة أعلى وتنجز شغلها أسرع.',
  ],
  [
    normalizeForMatch('وفي ظل التحول الرقمي المتسارع، أصبحت الحاجة إلى حلول ذكية أكثر إلحاحاً من أي وقت مضى، خاصة في القطاعات التي تعتمد على تحليل البيانات الضخمة.'),
    'مع التسارع الكبير في التحول الرقمي، بقت الحاجة إلى حلول ذكية أوضح من قبل، خصوصاً في القطاعات اللي تعتمد على تحليل كميات كبيرة من البيانات.',
  ],
]);

const FORMAL_MARKERS = [
  'تُعد', 'تعد', 'تقنيات', 'الذكاء الاصطناعي', 'المؤسسات', 'الحديثة', 'تحسين كفاءة', 'كفاءة العمل',
  'وتسريع', 'وتيرة الإنجاز', 'وفي ظل', 'التحول الرقمي', 'المتسارع', 'أصبحت', 'الحاجة إلى', 'حلول ذكية',
  'أكثر إلحاحاً', 'إلحاحاً', 'من أي وقت مضى', 'خاصة في', 'القطاعات', 'تحليل البيانات', 'البيانات الضخمة',
  'علاوة على ذلك', 'وبناءً على', 'تجدر الإشارة', 'بالإضافة إلى', 'يُعتبر', 'تُسهم', 'تسهم', 'يعكس',
  'منظومة', 'استراتيجيات', 'تعزيز', 'مما', 'حيث', 'ذلك', 'يمكن', 'يسهم', 'تكامل', 'فعالية', 'أداء',
  'نحو', 'ضمن', 'بما', 'دوراً', 'دورا', 'محورياً', 'محوريا',
];

const COLLOQUIAL_MARKERS = [
  'بصراحة', 'لسّه', 'لسه', 'تظبيط', 'نسلّموه', 'نسلموه', 'للعميل', 'خلينا', 'نتفق', 'حلوة', 'شوية',
  'محتاجين', 'الجاي', 'باش', 'هكي', 'هكيك', 'شن', 'علاش', 'توا', 'توّة', 'دروك', 'يمه', 'واه',
  'زعما', 'قعمز', 'يزبط', 'يلّا', 'يلا', 'صح', 'واجد', 'برشا', 'باهي', 'مش', 'مو', 'شو', 'هاذي',
  'هدا', 'هذاك', 'تبي', 'نبي', 'ديما', 'حاجة', 'حاجه', 'يعني', 'تمام', 'ماشي', 'اوكي', 'أوكي',
];

export function isMockMode(config) {
  const cfg = config && typeof config === 'object' ? config : {};
  const baseUrl = typeof cfg.apiBaseUrl === 'string' ? cfg.apiBaseUrl.trim() : '';
  return cfg.mockMode === true || baseUrl === '';
}

export async function detectText(text, config, { signal } = {}) {
  const sourceText = String(text ?? '');
  if (isMockMode(config)) {
    await delay(MOCK_DETECT_DELAY_MS, signal);
    return mockDetect(sourceText, config);
  }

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
  if (isMockMode(config)) {
    const delayMs = MOCK_HUMANIZE_MIN_DELAY_MS + (Math.abs(hashString(inputChunks.map((c) => String(c?.text ?? '')).join('|'))) % (MOCK_HUMANIZE_MAX_DELAY_MS - MOCK_HUMANIZE_MIN_DELAY_MS + 1));
    await delay(delayMs, signal);
    return mockHumanize(inputChunks, config);
  }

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
  if (isMockMode(config)) {
    const started = nowMs();
    await delay(400, signal);
    return { ok: true, latencyMs: Math.max(0, Math.round(nowMs() - started)), mode: 'mock' };
  }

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
    throw new ApiError('network', 'رابط الخادم غير مضبوط. فعّل الوضع التجريبي أو أدخل رابطاً صحيحاً.');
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

function hashString(input) {
  const str = String(input ?? '');
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededUnit(input) {
  const h = hashString(input);
  return (h % 10000) / 10000;
}

function seededJitter(input, amplitude) {
  return (seededUnit(input) - 0.5) * 2 * amplitude;
}

function scoreFromMarkers(text, threshold) {
  const raw = String(text ?? '');
  const normalized = normalizeForMatch(raw);
  let formal = 0;
  let colloquial = 0;

  for (const marker of FORMAL_MARKERS) {
    if (normalized.includes(normalizeForMatch(marker))) formal += 1;
  }
  for (const marker of COLLOQUIAL_MARKERS) {
    if (normalized.includes(normalizeForMatch(marker))) colloquial += 1;
  }

  const diacritics = (raw.match(/[\u064B-\u065F\u0670]/g) || []).length;
  const longFormalPhrases = (raw.match(/(التحول الرقمي|الذكاء الاصطناعي|من أي وقت مضى|تحليل البيانات|وفي ظل)/g) || []).length;
  formal += Math.min(2, Math.floor(diacritics / 3));
  formal += longFormalPhrases;

  let base;
  if (colloquial > formal && colloquial > 0) {
    base = 10 + Math.max(0, 4 - colloquial) * 1.5;
  } else if (formal > colloquial && formal > 0) {
    base = 86 + Math.min(8, formal * 1.2);
  } else {
    base = 48;
  }

  const jitter = seededJitter(`score|${normalized}|${threshold}`, colloquial > formal ? 5 : formal > colloquial ? 4.5 : 8);
  const score = clampScore(base + jitter);

  // Keep clearly colloquial below common thresholds and clearly formal above.
  if (colloquial > formal && colloquial > 0) return Math.min(score, Math.max(5, threshold - 12));
  if (formal > colloquial && formal > 0) return Math.max(score, Math.min(99, threshold + 12));
  return score;
}

function splitIntoSentenceChunks(text) {
  const source = String(text ?? '').replace(/\r\n?/g, '\n');
  if (!source.trim()) return [];

  // Split into lines/paragraph blocks first, then sentence units inside each block.
  const blocks = source.split(/(\n+)/);
  const rawParts = [];

  for (const block of blocks) {
    if (block === '') continue;
    if (/^\n+$/.test(block)) {
      // Preserve no empty chunk for pure separators; they will be kept as gaps by app.
      continue;
    }

    const regex = /[^.!؟\n]+[.!؟]?/g;
    let match;
    let lastIndex = 0;
    while ((match = regex.exec(block)) !== null) {
      const part = match[0];
      lastIndex = regex.lastIndex;
      if (part.trim()) rawParts.push(part.trim());
    }
    if (lastIndex < block.length) {
      const tail = block.slice(lastIndex).trim();
      if (tail) rawParts.push(tail);
    }
  }

  const merged = [];
  for (const part of rawParts) {
    if (!part) continue;
    if (merged.length === 0) {
      merged.push(part);
      continue;
    }
    const previous = merged[merged.length - 1];
    const prevLen = previous.trim().length;
    const currLen = part.trim().length;
    const prevEndsStrong = /[.!؟]$/.test(previous.trim());
    if (prevLen < 25 || currLen < 25 || !prevEndsStrong) {
      merged[merged.length - 1] = `${previous} ${part}`.trim();
    } else {
      merged.push(part);
    }
  }

  return merged.length > 0 ? merged : [source.trim()];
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
    throw new ApiError('malformed', 'استجابة الخادم غير مفهومة. تعذر قراءة نتيجة الفحص.');
  }

  const chunks = normalizeChunks(rawChunks, config);
  if (chunks.length === 0 && String(sourceText ?? '').trim()) {
    throw new ApiError('malformed', 'استجابة الخادم غير مفهومة. لم تتضمّن النتيجة أجزاءً صالحة للتحليل.');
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
    throw new ApiError('malformed', 'استجابة الخادم غير مفهومة. تعذر قراءة نتيجة إعادة الصياغة.');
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

function mockDetect(text, config) {
  const threshold = clampThreshold(config?.threshold);
  const parts = splitIntoSentenceChunks(text);
  const chunks = parts.map((part, index) => {
    const aiProb = scoreFromMarkers(part, threshold);
    return {
      id: index,
      text: part,
      ai_prob: aiProb,
      is_ai: aiProb >= threshold,
    };
  });

  return {
    overall_ai_score: weightedAverage(chunks),
    chunks,
  };
}

function curatedRewriteFor(text) {
  const key = normalizeForMatch(text);
  if (SAMPLE_CURATED_REWRITES.has(key)) {
    return SAMPLE_CURATED_REWRITES.get(key);
  }

  // Light normalized lookup to tolerate minor punctuation/spacing differences.
  for (const [sampleKey, rewrite] of SAMPLE_CURATED_REWRITES.entries()) {
    if (key === sampleKey || key.includes(sampleKey) || sampleKey.includes(key)) {
      return rewrite;
    }
  }
  return null;
}

function genericHumanize(text, seedKey) {
  let out = String(text ?? '').trim();
  if (!out) return String(text ?? '');

  const replacements = [
    [/^تُعد\s+/u, 'تعتبر '],
    [/^تعد\s+/u, 'تعتبر '],
    [/^وفي ظل\s+/u, 'مع '],
    [/^في ظل\s+/u, 'مع '],
    [/من أبرز الركائز التي تعتمد عليها/u, 'من الركائز المهمة التي تعتمد عليها'],
    [/من أبرز/u, 'من أهم'],
    [/بشكل كبير/u, 'بدرجة كبيرة'],
    [/وتسريع وتيرة الإنجاز/u, 'وتساعد على إنجاز العمل بشكل أسرع'],
    [/أكثر إلحاحاً من أي وقت مضى/u, 'أكثر أهمية من قبل'],
    [/خاصة في القطاعات التي تعتمد على/u, 'خصوصاً في القطاعات التي تعتمد على'],
    [/تحليل البيانات الضخمة/u, 'تحليل كميات كبيرة من البيانات'],
    [/،\s*/gu, '، '],
  ];

  for (const [pattern, replacement] of replacements) {
    out = out.replace(pattern, replacement);
  }

  // Add a small deterministic human touch when text stayed too formal/unchanged.
  if (normalizeForMatch(out) === normalizeForMatch(text)) {
    const variants = [
      'بشكل أوضح، ',
      'من الناحية العملية، ',
      'إذا نظرنا للأمر عملياً، ',
    ];
    const prefix = variants[Math.abs(hashString(seedKey)) % variants.length];
    out = prefix + out;
    // Lowercase first letter effect is not relevant for Arabic; keep as-is.
  }

  // Ensure ending punctuation remains natural.
  if (!/[.!؟]$/.test(out) && /[.!؟]$/.test(text.trim())) {
    out += text.trim().slice(-1);
  }

  return out.trim() || String(text ?? '');
}

function humanizedScoreFor(text, threshold) {
  const base = Math.min(28, Math.max(6, threshold - 35));
  const jitter = seededJitter(`humanized|${normalizeForMatch(text)}`, 5);
  return clampScore(base + Math.abs(jitter));
}

function mockHumanize(chunks, config) {
  const threshold = clampThreshold(config?.threshold);
  const input = normalizeChunks(chunks, config, { sourceChunks: chunks });
  const previousOverall = weightedAverage(input);

  const output = input.map((chunk, index) => {
    const sourceText = String(chunk.text ?? '');
    const shouldRewrite = Boolean(chunk.is_ai) || clampScore(chunk.ai_prob) >= threshold;

    if (!shouldRewrite) {
      return {
        id: makeChunkId(chunk.id, index),
        text: sourceText,
        ai_prob: clampScore(chunk.ai_prob),
        is_ai: clampScore(chunk.ai_prob) >= threshold,
        was_rewritten: false,
      };
    }

    const curated = curatedRewriteFor(sourceText);
    let rewritten = curated || genericHumanize(sourceText, `${chunk.id}|${sourceText}`);
    if (!rewritten.trim()) rewritten = sourceText;

    const changed = normalizeForMatch(rewritten) !== normalizeForMatch(sourceText);
    const aiProb = changed ? humanizedScoreFor(rewritten, threshold) : clampScore(chunk.ai_prob);

    return {
      id: makeChunkId(chunk.id, index),
      text: rewritten,
      ai_prob: aiProb,
      is_ai: aiProb >= threshold,
      was_rewritten: changed,
    };
  });

  return {
    previous_ai_score: previousOverall,
    overall_ai_score: weightedAverage(output),
    chunks: output,
  };
}

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function delay(ms, signal) {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, Math.max(0, ms));

    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(createAbortError());
    };

    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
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
      throw new ApiError('timeout', 'انتهت مهلة الاتصال بالخادم. جرّب مرة أخرى.');
    }

    if (externalSignal?.aborted || isAbortError(error)) {
      throw createAbortError();
    }

    throw new ApiError('network', 'تعذر الاتصال بالخادم. تحقّق من الرابط أو من اتصال الإنترنت.');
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
    throw new ApiError('malformed', 'استجابة الخادم غير مفهومة. تعذر قراءة البيانات.', response.status);
  }

  if (!response.ok) {
    const detail = extractErrorDetail(data);
    const known = translateServerError(detail, response.status);
    if (known) throw new ApiError(known.code, known.message, response.status);
    const message = detail || 'حدث خطأ أثناء التواصل مع الخادم. جرّب مرة أخرى.';
    throw new ApiError('http', message, response.status);
  }

  if (data === null || data === undefined || typeof data === 'string') {
    // Allow plain string only if it was JSON-parsed object/array; otherwise malformed.
    if (typeof data === 'string') {
      throw new ApiError('malformed', 'استجابة الخادم غير مفهومة. كانت النتيجة نصاً غير متوقع.');
    }
    throw new ApiError('malformed', 'وصلت استجابة فارغة من الخادم.');
  }

  return data;
}

// Known backend / Hugging Face messages, shown to users in Arabic.
function translateServerError(detail, status) {
  const text = String(detail || '');
  if (/zerogpu|gpu quota|quota exceeded|runs limit/i.test(text)) {
    return {
      code: 'quota',
      message: 'استنفد الخادم حصته المجانية من وحدة المعالجة الرسومية على Hugging Face (ZeroGPU). أعد المحاولة بعد قليل.',
    };
  }
  if (/humanizer is not configured/i.test(text)) {
    return {
      code: 'unavailable',
      message: 'خدمة إعادة الصياغة غير مفعّلة على الخادم بعد. الفحص يعمل، لكن إعادة الصياغة تحتاج إلى نموذج AraT5 على الخادم.',
    };
  }
  if (/detector model is not configured|could not download the model/i.test(text)) {
    return {
      code: 'unavailable',
      message: 'نموذج الكشف غير جاهز على الخادم حالياً. أعد المحاولة لاحقاً.',
    };
  }
  if (/text cannot be empty/i.test(text)) {
    return { code: 'http', message: 'لا يمكن فحص نص فارغ.' };
  }
  if (status === 502 || status === 503 || status === 504) {
    return {
      code: 'unavailable',
      message: 'الخادم غير متاح حالياً، وقد يكون في طور التشغيل. أعد المحاولة بعد دقيقة.',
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

