export type GeminiUpstreamErrorCode =
  | 'GEMINI_PREPAYMENT_DEPLETED'
  | 'GEMINI_BILLING_ACCOUNT_ISSUE'
  | 'GEMINI_KEY_INVALID'
  | 'GEMINI_QUOTA_EXCEEDED'
  | 'GEMINI_MODEL_NOT_FOUND'
  | 'GEMINI_UPSTREAM_ERROR';

export interface ClassifiedGeminiError {
  httpStatus: number;
  code: GeminiUpstreamErrorCode;
  retryable: boolean;
  isAccountOrBillingState: boolean;
  userMessage: string;
  logSummary: string;
}

/**
 * Extracts a clean plain-text message even when the SDK throws raw JSON strings
 * such as '{"error":{"code":402,"message":"Your prepayment credits are depleted..."}}'.
 */
export function parseRawGeminiErrorMessage(err: unknown): {
  rawMessage: string;
  extractedMessage: string;
  numericCode?: number;
  statusText?: string;
} {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : 'Unexpected Cloud AI error.';

  let extractedMessage = rawMessage.trim();
  let numericCode: number | undefined;
  let statusText: string | undefined;

  if (err && typeof err === 'object') {
    const anyErr = err as { status?: unknown; code?: unknown };
    if (typeof anyErr.status === 'number') numericCode = anyErr.status;
    if (typeof anyErr.code === 'number') numericCode = anyErr.code;
  }

  // Attempt to parse JSON object embedded anywhere in the error string
  const firstBrace = rawMessage.indexOf('{');
  const lastBrace = rawMessage.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(rawMessage.slice(firstBrace, lastBrace + 1)) as {
        error?: { code?: unknown; message?: unknown; status?: unknown };
        code?: unknown;
        message?: unknown;
        status?: unknown;
      };
      const inner = parsed.error ?? parsed;
      if (typeof inner.code === 'number') numericCode = inner.code;
      if (typeof inner.status === 'string') statusText = inner.status;
      if (typeof inner.message === 'string' && inner.message.trim()) {
        extractedMessage = inner.message.trim();
      }
    } catch {
      // Keep rawMessage when partial JSON cannot be parsed cleanly
    }
  }

  return { rawMessage, extractedMessage, numericCode, statusText };
}

/**
 * Classifies an upstream Gemini SDK failure into an accurate HTTP status,
 * structured error code, and concise plain-language guidance without raw JSON dumps.
 */
export function classifyGeminiUpstreamError(
  err: unknown,
  contextLabel = 'PlatyPi AI'
): ClassifiedGeminiError {
  const { rawMessage, extractedMessage, numericCode, statusText } = parseRawGeminiErrorMessage(err);
  const combined = `${rawMessage} ${extractedMessage} ${statusText ?? ''}`;

  // 402 Prepayment / Billing Depleted (must be evaluated BEFORE generic RESOURCE_EXHAUSTED/429)
  if (
    numericCode === 402 ||
    /prepayment credits are depleted|billing#prepay|payment required|"code"\s*:\s*402|\b402\b/i.test(
      combined
    )
  ) {
    return {
      httpStatus: 402,
      code: 'GEMINI_PREPAYMENT_DEPLETED',
      retryable: false,
      isAccountOrBillingState: true,
      userMessage:
        `${contextLabel}: Cloud AI prepayment credits are depleted on this project. Manage billing in AI Studio (https://ai.studio/projects) or switch Hybrid Router to Local llama.cpp (:8080) / Offline tools.`,
      logSummary: `${contextLabel}: upstream 402 prepayment credits depleted`,
    };
  }

  // 403 Billing account payment or verification hold (distinct from malformed/missing key)
  if (
    /billing account has a payment or verification issue|aistudio\.google\.com\/billing|troubleshooting#project-unavailable/i.test(
      combined
    )
  ) {
    return {
      httpStatus: 403,
      code: 'GEMINI_BILLING_ACCOUNT_ISSUE',
      retryable: false,
      isAccountOrBillingState: true,
      userMessage:
        `${contextLabel}: The attached Gemini API key's billing account has a payment or verification issue. Check billing at https://aistudio.google.com/billing or select another API key in Settings > Secrets. Local llama.cpp (:8080) and Script Studio offline recipes remain ready.`,
      logSummary: `${contextLabel}: upstream 403 billing payment/verification issue`,
    };
  }

  // 403 / 400 Invalid key or permission denied
  if (
    numericCode === 403 ||
    /PERMISSION_DENIED|\b403\b|API_KEY_INVALID|API key not valid/i.test(combined)
  ) {
    return {
      httpStatus: 403,
      code: 'GEMINI_KEY_INVALID',
      retryable: false,
      isAccountOrBillingState: true,
      userMessage:
        `${contextLabel} requires a valid billing-enabled Gemini API key. Check your key in Settings > Secrets.`,
      logSummary: `${contextLabel}: upstream 403 permission/key check failed`,
    };
  }

  // 429 Quota / rate limit
  if (numericCode === 429 || /RESOURCE_EXHAUSTED|\b429\b|quota|rate limit/i.test(combined)) {
    return {
      httpStatus: 429,
      code: 'GEMINI_QUOTA_EXCEEDED',
      retryable: true,
      isAccountOrBillingState: true,
      userMessage:
        `${contextLabel}: Cloud AI quota or rate limit reached. Retry shortly, check project billing in Settings > Secrets, or run Local llama.cpp (:8080) for free.`,
      logSummary: `${contextLabel}: upstream 429 quota/rate limit reached`,
    };
  }

  // 404 Model or endpoint not found
  if (numericCode === 404 || /NOT_FOUND|\b404\b/i.test(combined)) {
    return {
      httpStatus: 404,
      code: 'GEMINI_MODEL_NOT_FOUND',
      retryable: false,
      isAccountOrBillingState: false,
      userMessage: `${contextLabel}: Requested Gemini model or agent endpoint was not found.`,
      logSummary: `${contextLabel}: upstream 404 model/endpoint not found (${extractedMessage})`,
    };
  }

  const transient =
    numericCode === 500 ||
    numericCode === 502 ||
    numericCode === 503 ||
    numericCode === 504 ||
    /UNAVAILABLE|DEADLINE_EXCEEDED|ETIMEDOUT|ECONNRESET|503|502|500|504/i.test(combined);

  return {
    httpStatus: 502,
    code: 'GEMINI_UPSTREAM_ERROR',
    retryable: transient,
    isAccountOrBillingState: false,
    userMessage: `${contextLabel} could not complete right now (${extractedMessage}). Local llama.cpp (:8080) and offline tools remain ready.`,
    logSummary: `${contextLabel}: upstream error (${extractedMessage})`,
  };
}

/**
 * Retries only genuinely transient upstream failures with exponential backoff.
 * Immediately rethrows 402/403/404 and quota errors that should not stall the UI.
 */
export async function withGeminiRetry<T>(
  operation: () => Promise<T>,
  options: { maxAttempts?: number; baseDelayMs?: number } = {}
): Promise<T> {
  const maxAttempts = Math.max(1, Math.min(4, options.maxAttempts ?? 2));
  const baseDelayMs = Math.max(10, options.baseDelayMs ?? 350);

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (err: unknown) {
      lastError = err;
      const classified = classifyGeminiUpstreamError(err);
      // Do not burn user wait time retrying non-transient or billing errors
      const shouldRetry =
        attempt < maxAttempts &&
        classified.httpStatus === 502 &&
        classified.retryable;
      if (!shouldRetry) {
        throw err;
      }
      const jitterMs = Math.floor(Math.random() * 80);
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs * attempt + jitterMs));
    }
  }
  throw lastError;
}

/**
 * Safely parses JSON from a Fetch Response without throwing SyntaxError if
 * an edge proxy returns an empty or HTML error page.
 */
export async function safeReadJsonResponse<T extends Record<string, unknown>>(
  resp: Response
): Promise<{ data: T | null; rawText: string }> {
  const rawText = await resp.text();
  if (!rawText.trim()) {
    return { data: null, rawText: '' };
  }
  try {
    const parsed = JSON.parse(rawText) as T;
    return { data: parsed && typeof parsed === 'object' ? parsed : null, rawText };
  } catch {
    return { data: null, rawText };
  }
}

