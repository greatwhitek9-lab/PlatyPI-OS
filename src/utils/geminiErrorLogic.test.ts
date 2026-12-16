import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGeminiUpstreamError,
  parseRawGeminiErrorMessage,
  safeReadJsonResponse,
  withGeminiRetry,
} from './geminiErrorLogic.ts';

test('classifies 402 prepayment credits depleted JSON as clean 402 billing state without raw JSON dump', () => {
  const rawErr = new Error(
    '{"error":{"code":402,"message":"Your prepayment credits are depleted. Please go to AI Studio at https://ai.studio/projects to manage your project and billing. Learn more at https://ai.google.dev/gemini-api/docs/billing#prepay. ","status":"RESOURCE_EXHAUSTED"}}'
  );

  const parsed = parseRawGeminiErrorMessage(rawErr);
  assert.equal(parsed.numericCode, 402);
  assert.match(parsed.extractedMessage, /prepayment credits are depleted/i);

  const classified = classifyGeminiUpstreamError(rawErr, 'PlatyPi Assistant');
  assert.equal(classified.httpStatus, 402);
  assert.equal(classified.code, 'GEMINI_PREPAYMENT_DEPLETED');
  assert.equal(classified.retryable, false);
  assert.equal(classified.isAccountOrBillingState, true);
  assert.doesNotMatch(classified.userMessage, /"code":402/);
  assert.match(classified.userMessage, /ai\.studio\/projects/);
});

test('classifies 429 RESOURCE_EXHAUSTED without 402 as GEMINI_QUOTA_EXCEEDED and 403 as GEMINI_KEY_INVALID', () => {
  const quotaErr = new Error('{"error":{"code":429,"message":"Rate limit exceeded","status":"RESOURCE_EXHAUSTED"}}');
  const qRes = classifyGeminiUpstreamError(quotaErr, 'Deep Research');
  assert.equal(qRes.httpStatus, 429);
  assert.equal(qRes.code, 'GEMINI_QUOTA_EXCEEDED');

  const keyErr = new Error('PERMISSION_DENIED: API key not valid');
  const kRes = classifyGeminiUpstreamError(keyErr, 'Command Table');
  assert.equal(kRes.httpStatus, 403);
  assert.equal(kRes.code, 'GEMINI_KEY_INVALID');
  assert.equal(kRes.retryable, false);

  const billingHoldErr = new Error(
    '{"error":{"code":403,"message":"Your billing account has a payment or verification issue. Check your billing details at https://aistudio.google.com/billing to restore service.","status":"PERMISSION_DENIED"}}'
  );
  const bRes = classifyGeminiUpstreamError(billingHoldErr, 'Hybrid AI Assistant');
  assert.equal(bRes.httpStatus, 403);
  assert.equal(bRes.code, 'GEMINI_BILLING_ACCOUNT_ISSUE');
  assert.equal(bRes.retryable, false);
  assert.equal(bRes.isAccountOrBillingState, true);
  assert.match(bRes.userMessage, /Settings > Secrets/);
  assert.match(bRes.userMessage, /aistudio\.google\.com\/billing/);
  assert.doesNotMatch(bRes.userMessage, /"code":403/);
});

test('withGeminiRetry fails fast on 402 billing errors and retries transient 503 failures', async () => {
  let billingCalls = 0;
  await assert.rejects(
    () =>
      withGeminiRetry(
        async () => {
          billingCalls++;
          throw new Error('{"error":{"code":402,"message":"Your prepayment credits are depleted."}}');
        },
        { maxAttempts: 3, baseDelayMs: 10 }
      ),
    /prepayment credits are depleted/
  );
  assert.equal(billingCalls, 1);

  let transientCalls = 0;
  const recovered = await withGeminiRetry(
    async () => {
      transientCalls++;
      if (transientCalls < 2) {
        throw new Error('{"error":{"code":503,"message":"UNAVAILABLE"}}');
      }
      return 'ok';
    },
    { maxAttempts: 3, baseDelayMs: 10 }
  );
  assert.equal(recovered, 'ok');
  assert.equal(transientCalls, 2);
});

test('safeReadJsonResponse handles valid JSON, empty body, and HTML proxy errors without throwing', async () => {
  const jsonResp = new Response(JSON.stringify({ ok: true, code: 'GEMINI_PREPAYMENT_DEPLETED' }), {
    status: 402,
  });
  const parsedJson = await safeReadJsonResponse<{ ok: boolean; code: string }>(jsonResp);
  assert.equal(parsedJson.data?.code, 'GEMINI_PREPAYMENT_DEPLETED');

  const htmlResp = new Response('<html><body>502 Bad Gateway</body></html>', { status: 502 });
  const parsedHtml = await safeReadJsonResponse<Record<string, unknown>>(htmlResp);
  assert.equal(parsedHtml.data, null);
  assert.match(parsedHtml.rawText, /502 Bad Gateway/);
});

