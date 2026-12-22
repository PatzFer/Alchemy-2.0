import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { requestOpenAIResponse } from './openaiProvider';
import { requestAnthropicResponse, type AnthropicImage, type AnthropicOptions } from './anthropicProvider';

type AnthropicClientLike = NonNullable<AnthropicOptions['client']>;

export type ConfiguredAiProvider = 'gemini-server' | 'openai-server' | 'anthropic-server';
export type AiProviderSelection = ConfiguredAiProvider | 'local-rules';

export interface AiTextMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GeminiClientLike {
  models: {
    generateContent: (params: {
      model: string;
      contents: unknown;
      config?: {
        systemInstruction?: string;
        temperature?: number;
        maxOutputTokens?: number;
        responseMimeType?: string;
        thinkingConfig?: { thinkingLevel?: ThinkingLevel };
        abortSignal?: AbortSignal;
      };
    }) => Promise<{ text?: string }>;
  };
}

export type AiFailureReason =
  | 'local_mode'
  | 'missing_configuration'
  | 'invalid_api_key'
  | 'permission_denied'
  | 'provider_unavailable'
  | 'rate_limited'
  | 'quota_exceeded'
  | 'timeout'
  | 'provider_error'
  | 'invalid_response';

/** Temporary provider pressure: a labelled local answer is more useful than an error. */
export function isTransientAiFailure(reason: AiFailureReason | undefined): boolean {
  return reason === 'provider_unavailable' || reason === 'rate_limited' || reason === 'timeout';
}

export interface ConfiguredAiResult {
  available: boolean;
  text: string | null;
  provider: AiProviderSelection;
  model?: string;
  reason?: AiFailureReason;
  /** Gezet als de reserve (Claude Haiku) het antwoord gaf omdat de gekozen AI faalde. */
  fallbackFrom?: AiProviderSelection;
  /** Waarom de gekozen AI faalde, als de reserve inviel. */
  primaryReason?: AiFailureReason;
}

export interface ConfiguredAiOptions {
  provider: AiProviderSelection;
  geminiApiKey?: string;
  geminiModel?: string;
  openAiApiKey?: string;
  openAiModel?: string;
  /** Standaard uit process.env.ANTHROPIC_API_KEY / ANTHROPIC_MODEL. */
  anthropicApiKey?: string;
  anthropicModel?: string;
  /** Reserve als Gemini faalt. Standaard aan zodra ANTHROPIC_API_KEY er is; false = uit. */
  reserve?: boolean;
  anthropicClient?: AnthropicClientLike;
  responseFormat?: 'text' | 'json';
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  /** Totale tijd voor Gemini incl. herhalingen. */
  maxTotalMs?: number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  geminiClient?: GeminiClientLike;
  fetcher?: typeof fetch;
}

export interface GeminiVisionOptions {
  geminiApiKey?: string;
  geminiModel?: string;
  imageBase64: string;
  mimeType?: string;
  promptText: string;
  systemInstruction?: string;
  responseFormat?: 'text' | 'json';
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  geminiClient?: GeminiClientLike;
}

/** Leesbare naam van de gekozen AI, voor meldingen aan Patricia. */
export function providerLabel(provider: AiProviderSelection | string | undefined): string {
  if (provider === 'openai-server') return 'ChatGPT';
  if (provider === 'anthropic-server') return 'Claude';
  if (provider === 'local-rules') return 'de lokale modus';
  return 'Gemini';
}

/** Heeft de gekozen AI een sleutel op de server? (Er wordt niets getoond, alleen ja/nee.) */
export function providerConfigured(provider: AiProviderSelection | string | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  if (provider === 'openai-server') return !!env.OPENAI_API_KEY?.trim() && !!env.OPENAI_MODEL?.trim();
  if (provider === 'anthropic-server') return !!env.ANTHROPIC_API_KEY?.trim();
  if (provider === 'gemini-server') return !!env.GEMINI_API_KEY?.trim();
  return false;
}

/** Kan deze AI naar foto's kijken? Gemini en Claude wel; ChatGPT is hier (nog) niet voor gekoppeld. */
export function providerSupportsVision(provider: AiProviderSelection | string | undefined): boolean {
  return provider === 'gemini-server' || provider === 'anthropic-server';
}

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
export const DEFAULT_RESERVE_MODEL = 'claude-haiku-5-5';
// Met reserve: Gemini krijgt 2 pogingen en samen maximaal 30 s, daarna valt Claude Haiku in.
export const RESERVE_GEMINI_BUDGET_MS = 30_000;
export const RESERVE_GEMINI_TIMEOUT_MS = 15_000;
export const RESERVE_TIMEOUT_MS = 15_000;

interface ReserveConfig { apiKey: string; model: string }

/** De reserve staat klaar als er een Claude-sleutel is en ze niet is uitgezet (AI_RESERVE=off). */
export function resolveReserve(
  options: { reserve?: boolean; anthropicApiKey?: string },
  env: NodeJS.ProcessEnv = process.env,
): ReserveConfig | null {
  if (options.reserve === false || env.AI_RESERVE?.trim().toLowerCase() === 'off') return null;
  const apiKey = (options.anthropicApiKey ?? env.ANTHROPIC_API_KEY)?.trim();
  if (!apiKey) return null;
  return { apiKey, model: env.ANTHROPIC_RESERVE_MODEL?.trim() || DEFAULT_RESERVE_MODEL };
}

/** Met reserve: Gemini krijgt 2 pogingen (één herkansing) binnen 30 s. */
function withReserveBudget<T extends { timeoutMs?: number; maxTotalMs?: number; maxRetries?: number }>(options: T, reserve: ReserveConfig | null): T {
  if (!reserve) return options;
  return {
    ...options,
    timeoutMs: Math.min(options.timeoutMs ?? RESERVE_GEMINI_TIMEOUT_MS, RESERVE_GEMINI_TIMEOUT_MS),
    maxTotalMs: Math.min(options.maxTotalMs ?? RESERVE_GEMINI_BUDGET_MS, RESERVE_GEMINI_BUDGET_MS),
    maxRetries: Math.min(options.maxRetries ?? 1, 1),
  };
}

function useReserveResult(primary: ConfiguredAiResult, reserveResult: ConfiguredAiResult, model: string): ConfiguredAiResult {
  if (!reserveResult.available) {
    console.warn('[Alchemy AI] Reserve kon ook niet helpen', { primaryReason: primary.reason, reserveReason: reserveResult.reason });
    return primary;
  }
  console.info('[Alchemy AI] Reserve viel in', { primaryReason: primary.reason, model });
  return { ...reserveResult, provider: 'anthropic-server', model: reserveResult.model || model, fallbackFrom: primary.provider, primaryReason: primary.reason };
}
// Gemini sometimes hangs when overloaded: rather a quick honest fallback than a long wait.
export const DEFAULT_AI_TIMEOUT_MS = 20_000;
// Upper bound for one Jarvis request including all retries and backoff, so the
// browser never waits minutes for an answer. Each attempt gets the remaining budget.
export const MAX_TOTAL_AI_DURATION_MS = 28_000;
export const MAX_AI_RETRIES = 2;
export const FIRST_ATTEMPT_MAX_MS = 9_000;
// Gemini 503s indicate temporary service capacity pressure. Start with a meaningful
// pause and use bounded exponential backoff rather than immediately repeating requests.
export const DEFAULT_RETRY_BASE_DELAY_MS = 1_500;

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

class AiTimeoutError extends Error {
  constructor() {
    super('AI provider request timed out');
    this.name = 'AiTimeoutError';
  }
}

function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveTimeoutMs(timeoutMs: number | undefined): number {
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs)) {
    return DEFAULT_AI_TIMEOUT_MS;
  }
  return Math.max(1, Math.min(60_000, Math.floor(timeoutMs)));
}

function resolveMaxRetries(maxRetries: number | undefined): number {
  if (typeof maxRetries !== 'number' || !Number.isFinite(maxRetries)) {
    return MAX_AI_RETRIES;
  }
  return Math.max(0, Math.min(MAX_AI_RETRIES, Math.floor(maxRetries)));
}

function resolveRetryBaseDelayMs(baseDelayMs: number | undefined): number {
  if (typeof baseDelayMs !== 'number' || !Number.isFinite(baseDelayMs)) {
    return DEFAULT_RETRY_BASE_DELAY_MS;
  }
  return Math.max(0, Math.min(10_000, Math.floor(baseDelayMs)));
}

function isValidGeminiKey(apiKey: string | undefined): apiKey is string {
  const trimmed = apiKey?.trim();
  return Boolean(trimmed && trimmed.length <= 4096 && !/\s/.test(trimmed));
}

function resolveGeminiModel(model: string | undefined): string | null {
  const candidate = model?.trim() || DEFAULT_GEMINI_MODEL;
  if (!/^[a-zA-Z0-9._-]{1,128}$/.test(candidate)) {
    return null;
  }
  return candidate;
}

function validMessages(messages: AiTextMessage[]): boolean {
  return Array.isArray(messages) &&
    messages.length > 0 &&
    messages.length <= 30 &&
    messages.every((message) =>
      message &&
      ['system', 'user', 'assistant'].includes(message.role) &&
      typeof message.content === 'string' &&
      message.content.trim().length > 0 &&
      // The system prompt carries her (already trimmed) context and may be larger.
      message.content.length <= (message.role === 'system' ? 60000 : 20000)
    );
}

function createGeminiClient(apiKey: string, injected?: GeminiClientLike): GeminiClientLike {
  if (injected) return injected;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      // Keep the SDK's own transport timeout aligned with Jarvis' outer request bound.
      timeout: DEFAULT_AI_TIMEOUT_MS,
    },
  });
}
interface ClassifiedGeminiError {
  retryable: boolean;
  reason: AiFailureReason;
  statusCode?: number;
}

function parseEmbeddedErrorPayload(message: string): { code?: number; status?: string; reason?: string; quotaReason?: string } | null {
  const trimmed = message.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as {
      error?: {
        code?: unknown;
        status?: unknown;
        details?: Array<{ reason?: unknown }>;
      };
      code?: unknown;
      status?: unknown;
    };
    const inner = parsed?.error && typeof parsed.error === 'object' ? parsed.error : parsed;
    const details = Array.isArray(parsed?.error?.details) ? parsed.error.details : [];
    const detailReason = details.find((item) => typeof item?.reason === 'string')?.reason;
    const quotaReason = details.find((item) =>
      typeof item?.reason === 'string' &&
      /QUOTA_EXCEEDED|QUOTA_EXHAUSTED|DAILY_LIMIT/i.test(item.reason)
    )?.reason;
    return {
      code: typeof inner?.code === 'number' ? inner.code : undefined,
      status: typeof inner?.status === 'string' ? inner.status : undefined,
      reason: typeof detailReason === 'string' ? detailReason : undefined,
      quotaReason: typeof quotaReason === 'string' ? quotaReason : undefined,
    };
  } catch {
    return null;
  }
}

function classifyGeminiError(error: unknown): ClassifiedGeminiError {
  if (error instanceof AiTimeoutError) {
    return { retryable: false, reason: 'timeout' };
  }

  const errObj = error && typeof error === 'object' ? (error as Record<string, any>) : null;
  if (errObj?.name === 'AbortError') {
    return { retryable: false, reason: 'timeout' };
  }

  const message = typeof errObj?.message === 'string'
    ? errObj.message
    : typeof error === 'string'
      ? error
      : '';
  const embedded = message ? parseEmbeddedErrorPayload(message) : null;

  const candidateCodes = [
    errObj?.status,
    errObj?.statusCode,
    errObj?.code,
    errObj?.response?.status,
    errObj?.error?.code,
    embedded?.code,
  ];
  const statusCode = candidateCodes.find(
    (value): value is number => typeof value === 'number' && Number.isFinite(value),
  );

  const statusLabel = [
    typeof embedded?.quotaReason === 'string' ? embedded.quotaReason : '',
    typeof errObj?.error?.status === 'string' ? errObj.error.status : '',
    typeof embedded?.status === 'string' ? embedded.status : '',
    typeof embedded?.reason === 'string' ? embedded.reason : '',
    message,
  ].join(' ');

  // Permanent auth/key/permission errors MUST NOT be retried.
  if (
    statusCode === 401 ||
    /\b(API_KEY_INVALID|INVALID_API_KEY|UNAUTHENTICATED)\b/i.test(statusLabel) ||
    /API key not valid/i.test(statusLabel)
  ) {
    return { retryable: false, reason: 'invalid_api_key', statusCode };
  }

  if (statusCode === 403 || /\bPERMISSION_DENIED\b/i.test(statusLabel)) {
    return { retryable: false, reason: 'permission_denied', statusCode };
  }

  if (statusCode === 400 || statusCode === 404) {
    return { retryable: false, reason: 'provider_error', statusCode };
  }

  // Transient capacity and gateway errors (503/504) may be retried with bounded backoff.
  // A 504 is an upstream gateway timeout, not a permanent request/configuration error.
  if (
    statusCode === 503 ||
    statusCode === 504 ||
    /\b(UNAVAILABLE|GATEWAY_TIMEOUT|DEADLINE_EXCEEDED)\b/i.test(statusLabel)
  ) {
    return { retryable: true, reason: 'provider_unavailable', statusCode };
  }

  if (/\b(QUOTA_EXCEEDED|QUOTA_EXHAUSTED|DAILY_LIMIT)\b/i.test(statusLabel)) {
    return { retryable: false, reason: 'quota_exceeded', statusCode };
  }

  if (statusCode === 429 || /\b(RESOURCE_EXHAUSTED|TOO_MANY_REQUESTS)\b/i.test(statusLabel)) {
    return { retryable: true, reason: 'rate_limited', statusCode };
  }

  return { retryable: false, reason: 'provider_error', statusCode };
}

async function runWithTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const timeoutErr = new AiTimeoutError();
      controller.abort(timeoutErr);
      reject(timeoutErr);
    }, timeoutMs);
  });

  try {
    const operationPromise = Promise.resolve().then(() => operation(controller.signal));
    // Prevent unhandled rejection if timeout rejects before the underlying promise settles.
    operationPromise.catch(() => {});
    return await Promise.race([operationPromise, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

// Lichter Gemini-model voor de tweede kans: eigen gratis limiet, minder vaak overbelast.
export const DEFAULT_GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
// Gemini 3 denkt standaard lang na; "low" is sneller en voorkomt lege antwoorden.
export const DEFAULT_GEMINI_THINKING_LEVEL = 'LOW';
let geminiThinkingRejected = false;
/** Alleen voor tests. */
export function resetGeminiThinkingState() { geminiThinkingRejected = false; }

export function resolveGeminiFallbackModel(primary: string, override?: string | null, env: NodeJS.ProcessEnv = process.env): string | null {
  if (override === null) return null;
  const raw = (override ?? env.GEMINI_FALLBACK_MODEL ?? DEFAULT_GEMINI_FALLBACK_MODEL).trim();
  if (!raw || raw.toLowerCase() === 'off' || raw === primary || !/^[a-zA-Z0-9._-]{1,128}$/.test(raw)) return null;
  return raw;
}

const THINKING_LEVELS: Record<string, ThinkingLevel> = {
  MINIMAL: ThinkingLevel.MINIMAL, LOW: ThinkingLevel.LOW, MEDIUM: ThinkingLevel.MEDIUM, HIGH: ThinkingLevel.HIGH,
};

function thinkingConfigFor(model: string, env: NodeJS.ProcessEnv = process.env): { thinkingLevel: ThinkingLevel } | undefined {
  if (geminiThinkingRejected || !/^gemini-3/.test(model)) return undefined;
  const level = THINKING_LEVELS[(env.GEMINI_THINKING_LEVEL?.trim() || DEFAULT_GEMINI_THINKING_LEVEL).toUpperCase()];
  return level ? { thinkingLevel: level } : undefined;
}

type GeminiRequest = Parameters<GeminiClientLike['models']['generateContent']>[0];

async function executeGeminiWithResilience(
  client: GeminiClientLike,
  model: string,
  buildRequest: (abortSignal: AbortSignal, model: string) => GeminiRequest,
  options: {
    timeoutMs?: number;
    maxTotalMs?: number;
    maxRetries?: number;
    retryBaseDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
    geminiFallbackModel?: string | null;
  },
): Promise<ConfiguredAiResult> {
  const timeoutMs = resolveTimeoutMs(options.timeoutMs);
  const maxRetries = resolveMaxRetries(options.maxRetries);
  const baseDelayMs = resolveRetryBaseDelayMs(options.retryBaseDelayMs);
  const sleep = options.sleep || defaultSleep;
  const fallback = resolveGeminiFallbackModel(model, options.geminiFallbackModel);
  const models = fallback ? [model, fallback] : [model];
  const totalMs = options.maxTotalMs && options.maxTotalMs > 0 ? options.maxTotalMs : Math.max(timeoutMs, MAX_TOTAL_AI_DURATION_MS);
  // Met een tweede model: de eerste poging mag niet het hele budget opeten.
  // Een gezond Gemini-antwoord duurt een paar seconden; wie na ~9 s nog niets heeft, hangt meestal (503).
  const firstTimeoutMs = fallback ? Math.min(timeoutMs, Math.floor(totalMs * 0.55), FIRST_ATTEMPT_MAX_MS) : timeoutMs;

  let lastReason: AiFailureReason = 'provider_error';
  let lastModel = model;
  const deadline = Date.now() + totalMs;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const attemptModel = models[attempt % models.length];
    const nextModel = models[(attempt + 1) % models.length];
    lastModel = attemptModel;
    const attemptStartedAt = Date.now();
    const remainingMs = deadline - attemptStartedAt;
    if (remainingMs < 1) break;
    const usedThinking = !!thinkingConfigFor(attemptModel);
    let reason: AiFailureReason;
    let retryable: boolean;
    let statusCode: number | undefined;
    try {
      const request = buildRequest(new AbortController().signal, attemptModel);
      const response = await runWithTimeout(
        (signal) => {
          const thinkingConfig = thinkingConfigFor(attemptModel);
          return client.models.generateContent({
            ...request,
            config: { ...(request.config || {}), ...(thinkingConfig ? { thinkingConfig } : {}), abortSignal: signal },
          });
        },
        Math.min(attempt === 0 ? firstTimeoutMs : timeoutMs, remainingMs),
      );

      const text = typeof response?.text === 'string' ? response.text.trim() : '';
      if (text && text.length <= 50000) {
        if (attempt > 0) console.info('[Alchemy AI] Gemini lukte bij poging', { attempt: attempt + 1, model: attemptModel });
        return { available: true, text, provider: 'gemini-server', model: attemptModel };
      }
      reason = 'invalid_response';
      retryable = false;
      console.warn('[Alchemy AI] Gemini gaf een leeg antwoord', { model: attemptModel, attempt: attempt + 1 });
    } catch (error) {
      const classified = classifyGeminiError(error);
      reason = classified.reason;
      retryable = classified.retryable;
      statusCode = classified.statusCode;
      // Safe diagnostics only: never log prompts, response bodies, API keys or raw SDK errors.
      console.warn('[Alchemy AI] Gemini request failed', {
        model: attemptModel,
        attempt: attempt + 1,
        elapsedMs: Date.now() - attemptStartedAt,
        reason: classified.reason,
        upstreamStatus: classified.statusCode ?? null,
        retryable: classified.retryable,
      });
    }
    lastReason = reason;

    // Kent Google de denk-instelling niet (400), dan zetten we die uit en proberen opnieuw.
    const thinkingRejected = usedThinking && statusCode === 400 && reason === 'provider_error';
    if (thinkingRejected) {
      geminiThinkingRejected = true;
      console.warn('[Alchemy AI] Gemini weigerde thinkingLevel; verder zonder');
    }
    const switchesModel = nextModel !== attemptModel;
    const worthAnotherTry = retryable || thinkingRejected
      || (switchesModel && ['timeout', 'quota_exceeded', 'rate_limited', 'invalid_response', 'provider_error', 'provider_unavailable'].includes(reason));
    if (!worthAnotherTry || attempt >= maxRetries) {
      return { available: false, text: null, provider: 'gemini-server', model: attemptModel, reason };
    }

    const backoffMs = switchesModel || thinkingRejected ? Math.min(baseDelayMs, 300) : baseDelayMs * Math.pow(2, attempt);
    // Jitter prevents multiple Alchemy sessions from retrying in lockstep.
    // Keep injected test sleeps deterministic.
    const retryDelayMs = options.sleep
      ? backoffMs
      : Math.round(backoffMs * (0.8 + Math.random() * 0.4));
    // Do not start a retry that cannot finish within the total budget.
    if (Date.now() + retryDelayMs + 3_000 > deadline) break;
    console.info('[Alchemy AI] Retrying Gemini request', {
      model: nextModel,
      nextAttempt: attempt + 2,
      delayMs: retryDelayMs,
      previousReason: reason,
    });
    await sleep(retryDelayMs);
  }

  return {
    available: false,
    text: null,
    provider: 'gemini-server',
    model: lastModel,
    reason: lastReason,
  };
}

/**
 * Maps an internal AI provider failure reason into a safe, clear HTTP status and user message.
 * Never reveals API keys or raw upstream error details.
 */
export function formatAiFailureResponse(
  reason: AiFailureReason | undefined,
  options: {
    providerLabel?: string;
    language?: 'nl' | 'en';
    target?: 'chat' | 'plan' | 'goal' | 'idea' | 'split' | 'query' | 'vision';
  } = {},
): { statusCode: number; message: string } {
  const providerLabel = options.providerLabel || 'Gemini';
  const isDutch = options.language !== 'en';
  const target = options.target || 'chat';

  if (reason === 'timeout') {
    return {
      statusCode: 504,
      message: isDutch
        ? `Jarvis kreeg geen tijdige reactie van ${providerLabel} (time-out). Er is niets gewijzigd; probeer het straks opnieuw.`
        : `Jarvis did not receive a timely response from ${providerLabel} (timeout). Nothing was changed; please try again shortly.`,
    };
  }

  if (reason === 'provider_unavailable' || reason === 'rate_limited') {
    const busyDetailNl = reason === 'rate_limited' ? 'limiet bereikt (429)' : 'tijdelijke drukte (503)';
    const busyDetailEn = reason === 'rate_limited' ? 'rate limit reached (429)' : 'temporary high demand (503)';
    if (target === 'vision') {
      return {
        statusCode: 503,
        message: isDutch
          ? `${providerLabel} is tijdelijk niet beschikbaar door ${busyDetailNl}. Er is geen kledingadvies gegenereerd; probeer het straks opnieuw.`
          : `${providerLabel} is temporarily unavailable due to ${busyDetailEn}. No styling assessment was generated; please try again shortly.`,
      };
    }
    return {
      statusCode: 503,
      message: isDutch
        ? `Jarvis is momenteel niet bereikbaar: ${providerLabel} geeft ${busyDetailNl}. Er is niets gewijzigd; probeer het straks opnieuw of gebruik expliciet de lokale modus.`
        : `Jarvis is temporarily unavailable: ${providerLabel} reported ${busyDetailEn}. Nothing was changed; please try again shortly or switch explicitly to local mode.`,
    };
  }

  if (reason === 'quota_exceeded') {
    return {
      statusCode: 429,
      message: isDutch
        ? `${providerLabel} heeft de beschikbare API-quota bereikt. Opnieuw proberen helpt pas wanneer de limiet is gereset of aangepast. ${providerLabel === 'Gemini' ? 'Controleer je gratis gebruikslimiet in Google AI Studio.' : 'Controleer je tegoed en limiet bij de aanbieder.'} Er is niets gewijzigd.`
        : `${providerLabel} has reached the available API quota. Retrying will only help after the limit resets or changes. Check your free usage limits in Google AI Studio. Nothing was changed.`,
    };
  }

  if (reason === 'invalid_api_key' || reason === 'permission_denied' || reason === 'missing_configuration') {
    return {
      statusCode: 503,
      message: isDutch
        ? `Jarvis is momenteel niet bereikbaar: de serverconfiguratie of API-toegang voor ${providerLabel} is ongeldig of ontbreekt. Er is niets gewijzigd.`
        : `Jarvis is temporarily unavailable: server configuration or API access for ${providerLabel} is missing or invalid. Nothing was changed.`,
    };
  }

  if (reason === 'invalid_response') {
    return {
      statusCode: 502,
      message: isDutch
        ? `${providerLabel} gaf geen bruikbaar antwoord terug. Er is niets gewijzigd; probeer het opnieuw.`
        : `${providerLabel} returned an unusable response. Nothing was changed; please try again.`,
    };
  }

  return {
    statusCode: 503,
    message: isDutch
      ? `Jarvis is momenteel niet bereikbaar via ${providerLabel}. Er is niets gewijzigd; probeer het straks opnieuw.`
      : `Jarvis could not reach ${providerLabel}. Nothing was changed; please try again shortly.`,
  };
}

/**
 * Safely parses JSON returned by an AI provider, stripping optional markdown code fences.
 * Returns null if the output is empty or invalid JSON.
 */
export function parseAiJsonResponse<T = unknown>(rawText: string | null | undefined): T | null {
  if (typeof rawText !== 'string') return null;
  let trimmed = rawText.trim();
  if (!trimmed) return null;

  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fencedMatch) {
    trimmed = fencedMatch[1].trim();
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

/**
 * Single server-side text AI provider boundary for Jarvis.
 * Gemini is the primary provider; OpenAI is optional and inactive unless explicitly selected.
 * Provider keys are accepted only on the server and never returned to clients.
 */
export async function requestConfiguredAiResponse(
  messages: AiTextMessage[],
  options: ConfiguredAiOptions,
): Promise<ConfiguredAiResult> {
  if (options.provider === 'local-rules') {
    return {
      available: false,
      text: null,
      provider: 'local-rules',
      reason: 'local_mode',
    };
  }

  if (!validMessages(messages)) {
    return {
      available: false,
      text: null,
      provider: options.provider,
      reason: 'invalid_response',
    };
  }

  if (options.provider === 'anthropic-server') {
    const result = await requestAnthropicResponse(messages, {
      apiKey: options.anthropicApiKey ?? process.env.ANTHROPIC_API_KEY,
      model: options.anthropicModel ?? process.env.ANTHROPIC_MODEL,
      responseFormat: options.responseFormat,
      maxOutputTokens: options.maxOutputTokens ? Math.max(options.maxOutputTokens, 4096) : undefined,
      timeoutMs: options.timeoutMs,
      client: options.anthropicClient,
    });
    return { ...result, provider: 'anthropic-server' };
  }

  if (options.provider === 'openai-server') {
    const result = await requestOpenAIResponse(messages, {
      apiKey: options.openAiApiKey,
      model: options.openAiModel,
      responseFormat: options.responseFormat,
      timeoutMs: options.timeoutMs,
      fetcher: options.fetcher,
    });
    return {
      ...result,
      provider: 'openai-server',
      model: options.openAiModel?.trim() || undefined,
    };
  }

  const reserve = resolveReserve(options);
  const primary = await requestGeminiText(messages, withReserveBudget(options, reserve));
  if (primary.available || !reserve) return primary;
  const backup = await requestAnthropicResponse(messages, {
    apiKey: reserve.apiKey,
    model: reserve.model,
    responseFormat: options.responseFormat,
    maxOutputTokens: options.maxOutputTokens ? Math.max(options.maxOutputTokens, 4096) : undefined,
    timeoutMs: RESERVE_TIMEOUT_MS,
    client: options.anthropicClient,
  });
  return useReserveResult(primary, { ...backup, provider: 'anthropic-server' }, reserve.model);
}

async function requestGeminiText(messages: AiTextMessage[], options: ConfiguredAiOptions): Promise<ConfiguredAiResult> {
  const apiKey = options.geminiApiKey?.trim();
  const model = resolveGeminiModel(options.geminiModel);
  if (!isValidGeminiKey(apiKey) || !model) {
    return {
      available: false,
      text: null,
      provider: 'gemini-server',
      reason: 'missing_configuration',
    };
  }

  const systemInstruction = messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n\n');
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    }));

  if (contents.length === 0) {
    return {
      available: false,
      text: null,
      provider: 'gemini-server',
      model,
      reason: 'invalid_response',
    };
  }

  const client = createGeminiClient(apiKey, options.geminiClient);
  return executeGeminiWithResilience(
    client,
    model,
    (_signal, attemptModel) => ({
      model: attemptModel,
      contents,
      config: {
        ...(systemInstruction ? { systemInstruction } : {}),
        temperature: options.temperature ?? 0.3,
        maxOutputTokens: options.maxOutputTokens ?? 4096,
        ...(options.responseFormat === 'json' ? { responseMimeType: 'application/json' } : {}),
      },
    }),
    options,
  );
}

/**
 * Kijkt met de gekozen AI naar een foto. Gemini of Claude; andere keuzes geven missing_configuration.
 */
export async function requestVisionResponse(
  provider: AiProviderSelection,
  options: GeminiVisionOptions & { anthropicApiKey?: string; anthropicModel?: string; reserve?: boolean; anthropicClient?: AnthropicClientLike },
): Promise<ConfiguredAiResult> {
  if (provider === 'gemini-server') {
    const reserve = resolveReserve(options);
    const primary = await requestGeminiVisionResponse(withReserveBudget(options, reserve));
    if (primary.available || !reserve) return primary;
    const backup = await requestVisionResponse('anthropic-server', {
      ...options, anthropicApiKey: reserve.apiKey, anthropicModel: reserve.model, timeoutMs: RESERVE_TIMEOUT_MS,
    });
    return useReserveResult(primary, backup, reserve.model);
  }
  if (provider !== 'anthropic-server') {
    return { available: false, text: null, provider, reason: provider === 'local-rules' ? 'local_mode' : 'missing_configuration' };
  }
  const image = normalizeVisionImage(options.imageBase64, options.mimeType);
  const promptText = typeof options.promptText === 'string' ? options.promptText.trim() : '';
  if (!image || !promptText || promptText.length > 20000) {
    return { available: false, text: null, provider, reason: 'invalid_response' };
  }
  const messages: AiTextMessage[] = [
    ...(options.systemInstruction ? [{ role: 'system' as const, content: options.systemInstruction }] : []),
    { role: 'user', content: promptText },
  ];
  const result = await requestAnthropicResponse(messages, {
    apiKey: options.anthropicApiKey ?? process.env.ANTHROPIC_API_KEY,
    model: options.anthropicModel ?? process.env.ANTHROPIC_MODEL,
    responseFormat: options.responseFormat,
    timeoutMs: options.timeoutMs,
    image,
    client: options.anthropicClient,
  });
  return { ...result, provider: 'anthropic-server' };
}

function normalizeVisionImage(imageBase64: unknown, mimeType?: string): AnthropicImage | null {
  const rawImage = typeof imageBase64 === 'string' ? imageBase64.trim() : '';
  const dataUriMatch = rawImage.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  const resolvedMime = (dataUriMatch ? dataUriMatch[1] : mimeType || 'image/jpeg').toLowerCase();
  const cleanBase64 = (dataUriMatch ? dataUriMatch[2] : rawImage).replace(/[\r\n]/g, '').trim();
  if (
    !ALLOWED_IMAGE_MIME_TYPES.has(resolvedMime) ||
    !cleanBase64 ||
    cleanBase64.length > 10_000_000 ||
    !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)
  ) return null;
  return { base64: cleanBase64, mimeType: resolvedMime as AnthropicImage['mimeType'] };
}

/**
 * Server-side Gemini Vision boundary (used for photo-based garment evaluation).
 */
export async function requestGeminiVisionResponse(
  options: GeminiVisionOptions,
): Promise<ConfiguredAiResult> {
  const apiKey = options.geminiApiKey?.trim();
  const model = resolveGeminiModel(options.geminiModel);
  if (!isValidGeminiKey(apiKey) || !model) {
    return {
      available: false,
      text: null,
      provider: 'gemini-server',
      reason: 'missing_configuration',
    };
  }

  const rawImage = typeof options.imageBase64 === 'string' ? options.imageBase64.trim() : '';
  const dataUriMatch = rawImage.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  const resolvedMime = (dataUriMatch ? dataUriMatch[1] : options.mimeType || 'image/jpeg').toLowerCase();
  const cleanBase64 = (dataUriMatch ? dataUriMatch[2] : rawImage.replace(/^data:image\/\w+;base64,/, '')).trim();
  const promptText = typeof options.promptText === 'string' ? options.promptText.trim() : '';

  if (
    !ALLOWED_IMAGE_MIME_TYPES.has(resolvedMime) ||
    !cleanBase64 ||
    cleanBase64.length > 10_000_000 ||
    !/^[A-Za-z0-9+/=\r\n]+$/.test(cleanBase64) ||
    !promptText ||
    promptText.length > 20000
  ) {
    return {
      available: false,
      text: null,
      provider: 'gemini-server',
      model,
      reason: 'invalid_response',
    };
  }

  const client = createGeminiClient(apiKey, options.geminiClient);
  return executeGeminiWithResilience(
    client,
    model,
    (_signal, attemptModel) => ({
      model: attemptModel,
      contents: [
        {
          inlineData: {
            mimeType: resolvedMime,
            data: cleanBase64,
          },
        },
        {
          text: promptText,
        },
      ],
      config: {
        ...(options.systemInstruction ? { systemInstruction: options.systemInstruction } : {}),
        temperature: options.temperature ?? 0.2,
        maxOutputTokens: options.maxOutputTokens ?? 4096,
        ...(options.responseFormat === 'json' ? { responseMimeType: 'application/json' } : {}),
      },
    }),
    options,
  );
}
