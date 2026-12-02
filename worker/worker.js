/**
 * AntiGravity Quota Monitor - Cloudflare Worker Edge Relay (v2.0)
 *
 * Lightweight serverless edge relay for storing and serving multi-pool
 * AntiGravity quota telemetry (Gemini, Claude / GPT, and future model groups)
 * to iOS Scriptable, Android KWGT, and HTTP clients.
 */

const KV_KEY = 'gemini_quota';
const MAX_PAYLOAD_BYTES = 64 * 1024; // 64 KB safety limit

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const baseJsonHeaders = {
  ...corsHeaders,
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

/**
 * Constant-time string comparison to reduce secret timing side channels.
 */
function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function jsonResponse(body, status = 200) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: baseJsonHeaders,
  });
}

export default {
  /**
   * Handle incoming HTTP requests.
   * @param {Request} request
   * @param {Record<string, any>} env
   * @param {ExecutionContext} ctx
   */
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders,
      });
    }

    // GET /health -> Lightweight service health probe
    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse({
        status: 'ok',
        service: 'antigravity-quota-worker',
        version: '2.0.0',
      });
    }

    // GET / or /quota -> Retrieve latest synced quota telemetry
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/quota')) {
      if (!env || !env.ANTIGRAVITY_QUOTA_KV) {
        return jsonResponse({ error: 'KV binding ANTIGRAVITY_QUOTA_KV is not configured' }, 500);
      }

      const data = await env.ANTIGRAVITY_QUOTA_KV.get(KV_KEY);
      if (!data) {
        return jsonResponse({
          status: 'empty',
          message: 'No quota data recorded yet',
        });
      }

      return jsonResponse(data, 200);
    }

    // POST /update -> Authenticated endpoint for desktop sync daemon
    if (request.method === 'POST' && url.pathname === '/update') {
      if (!env || !env.SYNC_SECRET) {
        return jsonResponse({ error: 'SYNC_SECRET is not configured' }, 500);
      }
      if (!env.ANTIGRAVITY_QUOTA_KV) {
        return jsonResponse({ error: 'KV binding ANTIGRAVITY_QUOTA_KV is not configured' }, 500);
      }

      const auth = request.headers.get('Authorization') || '';
      const expectedAuth = `Bearer ${env.SYNC_SECRET}`;

      if (!timingSafeEqual(auth, expectedAuth)) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }

      let bodyText;
      let parsed;
      try {
        bodyText = await request.text();
        if (new TextEncoder().encode(bodyText).byteLength > MAX_PAYLOAD_BYTES) {
          return jsonResponse({ error: 'Payload Too Large' }, 413);
        }
        parsed = JSON.parse(bodyText);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return jsonResponse({ error: 'Invalid JSON' }, 400);
        }
      } catch (_) {
        return jsonResponse({ error: 'Invalid JSON' }, 400);
      }

      await env.ANTIGRAVITY_QUOTA_KV.put(KV_KEY, bodyText);

      return jsonResponse({
        success: true,
        schemaVersion: parsed.schemaVersion || 1,
        updatedAt: new Date().toISOString(),
      });
    }

    return jsonResponse({ error: 'Not Found' }, 404);
  },
};
