import Anthropic from '@anthropic-ai/sdk';

/**
 * Optionele Claude-koppeling (Anthropic), naast Gemini en OpenAI.
 * Er gaat niets naar Anthropic tenzij ANTHROPIC_API_KEY op de server staat én Claude gekozen is.
 * De sleutel blijft op de server en komt nooit in een antwoord of log.
 */

export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-5';
export const DEFAULT_ANTHROPIC_TIMEOUT_MS = 25_000;

export type AnthropicFailureReason =
  | 'missing_configuration'
  | 'invalid_api_key'
  | 'permission_denied'
  | 'provider_unavailable'
  | 'rate_limited'
  | 'quota_exceeded'
  | 'timeout'
  | 'provider_error'
  | 'invalid_response';

export interface AnthropicResult {
  available: boolean;
  text: string | null;
  model?: string;
  reason?: AnthropicFailureReason;
}

export interface AnthropicTextMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AnthropicImage {
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
}

export interface AnthropicOptions {
  apiKey?: string;
  model?: string;
  responseFormat?: 'text' | 'json';
  maxOutputTokens?: number;
  timeoutMs?: number;
  /** Alleen voor tests. */
  client?: Pick<Anthropic, 'beta'>;
}

const isValidKey = (key?: string): key is string => !!key && key.length >= 20 && key.length <= 512 && !/\s/.test(key);

const resolveModel = (model?: string) => {
  const m = model?.trim();
  return m && /^[a-z0-9.\-]{3,80}$/i.test(m) ? m : DEFAULT_ANTHROPIC_MODEL;
};

const supportsServerFallback = (model: string) => /^claude-(opus-5(-5)?|sonnet-5-5|fable-5-[12])$/.test(model);

const JSON_HINT = '\n\nAntwoord met alleen geldige JSON, zonder uitleg of codeblok eromheen.';

function classify(error: unknown): AnthropicFailureReason {
  if (error instanceof Anthropic.AuthenticationError) return 'invalid_api_key';
  if (error instanceof Anthropic.PermissionDeniedError) return 'permission_denied';
  if (error instanceof Anthropic.RateLimitError) return 'rate_limited';
  if (error instanceof Anthropic.APIConnectionTimeoutError) return 'timeout';
  if (error instanceof Anthropic.APIConnectionError) return 'provider_unavailable';
  if (error instanceof Anthropic.APIError) {
    const status = error.status ?? 0;
    // 402/400 met "credit balance" = geen tegoed meer.
    if (status === 402 || /credit balance/i.test(error.message || '')) return 'quota_exceeded';
    if (status === 529 || status >= 500) return 'provider_unavailable';
    if (status === 408 || status === 504) return 'timeout';
    return 'provider_error';
  }
  return 'provider_error';
}

/** Eén verzoek aan Claude, met tekst en optioneel één foto. */
export async function requestAnthropicResponse(
  messages: AnthropicTextMessage[],
  options: AnthropicOptions & { image?: AnthropicImage } = {},
): Promise<AnthropicResult> {
  const apiKey = options.apiKey?.trim();
  const model = resolveModel(options.model);
  if (!isValidKey(apiKey)) return { available: false, text: null, reason: 'missing_configuration' };

  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n')
    + (options.responseFormat === 'json' ? JSON_HINT : '');
  const turns = messages.filter((m) => m.role !== 'system');
  // De API wil beginnen met de gebruiker.
  while (turns.length && turns[0].role === 'assistant') turns.shift();
  if (!turns.length || turns[turns.length - 1].role !== 'user') return { available: false, text: null, model, reason: 'invalid_response' };

  const apiMessages: Anthropic.Beta.BetaMessageParam[] = turns.map((m, i) => {
    const isLast = i === turns.length - 1;
    if (isLast && options.image) {
      return {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: options.image.mimeType, data: options.image.base64 } },
          { type: 'text', text: m.content },
        ],
      };
    }
    return { role: m.role as 'user' | 'assistant', content: m.content };
  });

  const client = options.client ?? new Anthropic({
    apiKey,
    timeout: options.timeoutMs ?? DEFAULT_ANTHROPIC_TIMEOUT_MS,
    maxRetries: 1,
  });

  try {
    const response = await client.beta.messages.create({
      model,
      max_tokens: options.maxOutputTokens ?? 16000,
      ...(system.trim() ? { system } : {}),
      messages: apiMessages,
      // Korte, vlotte antwoorden voor een persoonlijke assistent.
      output_config: { effort: 'low' },
      // Weigert het model iets uit veiligheid, dan probeert de API het zelf op een ander model
      // (alleen bij de modellen die dat kennen; Haiku niet).
      ...(supportsServerFallback(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    });
    if (response.stop_reason === 'refusal') return { available: false, text: null, model, reason: 'invalid_response' };
    const text = response.content
      .flatMap((b) => (b.type === 'text' ? [b.text] : []))
      .join('')
      .trim();
    if (!text || text.length > 50000) return { available: false, text: null, model, reason: 'invalid_response' };
    return { available: true, text, model: response.model || model };
  } catch (error) {
    const reason = classify(error);
    // Veilige diagnose: nooit prompts, antwoorden of sleutels loggen.
    console.warn('[Alchemy AI] Claude request failed', {
      model,
      reason,
      upstreamStatus: error instanceof Anthropic.APIError ? error.status ?? null : null,
    });
    return { available: false, text: null, model, reason };
  }
}
