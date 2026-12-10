/**
 * AntiGravity Quota Monitor - Desktop Sync Daemon (v2.0)
 *
 * Cross-platform (Windows / macOS / Linux) zero-dependency background daemon
 * (requires Node.js >= 22.0.0 for built-in fetch and WebSocket).
 * Probes the local AntiGravity client via Chrome DevTools Protocol (CDP),
 * extracts multi-pool quota telemetry (Gemini, Claude / GPT, and any future
 * model groups), and pushes updates to your self-hosted Cloudflare Worker.
 */

const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

// ================= User Configuration / 用户配置区 =================
// Primary endpoint first, optional fallback second (e.g. Custom Domain + workers.dev).
// Placeholders containing "<YOUR_" are ignored automatically.
// You may also override via environment variables: WORKER_URLS (comma-separated),
// WORKER_URL (single URL), and SYNC_SECRET.
const WORKER_URLS = [
  'https://<YOUR_CUSTOM_DOMAIN>/update',
  'https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/update',
];
const SECRET = '<YOUR_SECRET_TOKEN>';
// ===================================================================

function positiveIntEnv(name, fallback) {
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : fallback;
}

const LOG_FILE = process.env.LOG_FILE || path.join(__dirname, 'worker_debug.log');
const MAX_LOG_BYTES = positiveIntEnv('MAX_LOG_BYTES', 512 * 1024); // 512 KB rotation cap
const MUTEX_PORT = positiveIntEnv('MUTEX_PORT', 58293);
const SYNC_INTERVAL_MS = positiveIntEnv('SYNC_INTERVAL_MS', 60 * 1000);
const CDP_TIMEOUT_MS = 3000;
const PUSH_TIMEOUT_MS = 8000;

let loggingSuppressed = false;

/**
 * Rotate debug log when it exceeds MAX_LOG_BYTES (keeps a single .1 backup).
 */
function rotateLogIfNeeded(logPath = LOG_FILE, maxBytes = MAX_LOG_BYTES) {
  try {
    if (!fs.existsSync(logPath)) return false;
    const stat = fs.statSync(logPath);
    if (stat.size < maxBytes) return false;

    const backupPath = `${logPath}.1`;
    try {
      if (fs.existsSync(backupPath)) {
        fs.unlinkSync(backupPath);
      }
    } catch (_) {
      // Ignore cleanup failure
    }
    fs.renameSync(logPath, backupPath);
    return true;
  } catch (_) {
    return false;
  }
}

function log(msg) {
  if (loggingSuppressed) return;
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    rotateLogIfNeeded(LOG_FILE, MAX_LOG_BYTES);
    fs.appendFileSync(LOG_FILE, line, 'utf8');
  } catch (_) {
    // Fallback silently if log path is unwritable
  }
}

process.on('uncaughtException', (err) => {
  log('UncaughtException: ' + (err ? err.stack || err.message : err));
});

process.on('unhandledRejection', (reason) => {
  log('UnhandledRejection: ' + (reason ? reason.stack || reason.message : reason));
});

/**
 * Dynamically resolve AntiGravity's DevToolsActivePort path across Windows, macOS, and Linux.
 * Never hardcodes user-specific absolute directories.
 */
function getPortFilePath(platform = process.platform, env = process.env, homeDir = os.homedir()) {
  if (env.PORT_FILE) {
    return env.PORT_FILE;
  }

  if (platform === 'win32') {
    const appData =
      env.APPDATA ||
      (env.USERPROFILE ? path.join(env.USERPROFILE, 'AppData', 'Roaming') : path.join(homeDir, 'AppData', 'Roaming'));
    return path.join(appData, 'Antigravity', 'DevToolsActivePort');
  }

  if (platform === 'darwin') {
    return path.join(homeDir, 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort');
  }

  const xdgConfig = env.XDG_CONFIG_HOME || path.join(homeDir, '.config');
  return path.join(xdgConfig, 'Antigravity', 'DevToolsActivePort');
}

/**
 * Normalize an update endpoint URL (auto-appending /update when only an origin is supplied).
 */
function normalizeUpdateUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.includes('<YOUR_')) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (!parsed.pathname || parsed.pathname === '/') {
      parsed.pathname = '/update';
    }
    return parsed.toString();
  } catch (_) {
    return null;
  }
}

/**
 * Resolve ordered list of valid push endpoints (filtering unconfigured placeholders).
 */
function resolveWorkerUrls(env = process.env, defaultUrls = WORKER_URLS) {
  let candidates = [];
  if (env.WORKER_URLS) {
    candidates = env.WORKER_URLS.split(',')
      .map((u) => u.trim())
      .filter(Boolean);
  } else if (env.WORKER_URL) {
    candidates = [env.WORKER_URL.trim()].filter(Boolean);
  } else {
    candidates = Array.isArray(defaultUrls) ? defaultUrls.map((u) => String(u).trim()).filter(Boolean) : [];
  }

  const seen = new Set();
  const valid = [];
  for (const raw of candidates) {
    const url = normalizeUpdateUrl(raw);
    if (url && !seen.has(url)) {
      seen.add(url);
      valid.push(url);
    }
  }
  return valid;
}

let isSyncing = false;
let isHibernating = false;
let lockServer = null;

/**
 * Single-instance TCP mutex lock on 127.0.0.1:58293 to prevent duplicate daemons.
 */
function initMutex(port = MUTEX_PORT) {
  return new Promise((resolve) => {
    lockServer = net.createServer();
    lockServer.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        log(`Port ${port} already in use, exiting duplicate instance.`);
        process.exit(0);
      } else {
        log('Mutex server error: ' + err.message);
        resolve(false);
      }
    });

    lockServer.listen(port, '127.0.0.1', () => {
      log(`Mutex acquired on 127.0.0.1:${port}`);
      resolve(true);
    });
  });
}

/**
 * Query a single CDP WebSocket target for RetrieveUserQuotaSummary.
 */
function evaluateQuotaOnTarget(wsUrl, timeoutMs = CDP_TIMEOUT_MS) {
  if (typeof WebSocket !== 'function') {
    const msg = 'Global WebSocket API is unavailable. Please upgrade to Node.js >= 22.0.0.';
    log(msg);
    throw new Error(msg);
  }

  return new Promise((resolveWs) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try {
        ws.close();
      } catch (_) {}
      resolveWs(val);
    };

    let ws;
    try {
      ws = new WebSocket(wsUrl);
    } catch (_) {
      resolveWs(null);
      return;
    }

    let id = 1;
    const sendRpc = (method, params = {}) =>
      new Promise((resolveRpc) => {
        const curId = id++;
        const handler = (evt) => {
          try {
            const data = JSON.parse(evt.data);
            if (data.id === curId) {
              ws.removeEventListener('message', handler);
              resolveRpc(data.result);
            }
          } catch (_) {
            // Ignore malformed frames
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id: curId, method, params }));
      });

    const timeout = setTimeout(() => finish(null), timeoutMs);

    ws.onopen = async () => {
      try {
        const evalResult = await sendRpc('Runtime.evaluate', {
          expression: `(async () => {
            const token = window.__APP_CONFIG__?.csrfToken || window.__realHeaders?.['x-codeium-csrf-token'];
            if (!token) return null;
            // Antigravity 2.39+ caches the quota summary in the language server and only
            // refetches upstream on forceRefresh; fall back to the cached copy if rejected.
            let resp = await fetch('/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary', {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                'connect-protocol-version': '1',
                'x-codeium-csrf-token': token
              },
              body: JSON.stringify({ forceRefresh: true })
            });
            if (!resp.ok) {
              resp = await fetch('/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary', {
                method: 'POST',
                headers: {
                  'content-type': 'application/json',
                  'connect-protocol-version': '1',
                  'x-codeium-csrf-token': token
                },
                body: JSON.stringify({})
              });
            }
            if (!resp.ok) return null;
            return await resp.json();
          })()`,
          awaitPromise: true,
          returnByValue: true,
        });
        finish(evalResult && evalResult.result ? evalResult.result.value : null);
      } catch (_) {
        finish(null);
      }
    };

    ws.onerror = () => finish(null);
    ws.onclose = () => finish(null);
  });
}

/**
 * Probe local AntiGravity IDE via CDP WebSocket and return raw quota summary.
 */
async function fetchLocalQuota() {
  if (typeof WebSocket !== 'function') {
    throw new Error('Global WebSocket API is unavailable. Please run with Node.js >= 22.0.0.');
  }

  const portFile = getPortFilePath();
  if (!fs.existsSync(portFile)) {
    return null;
  }

  let port;
  try {
    const portContent = fs.readFileSync(portFile, 'utf8');
    const lines = portContent.split(/\r?\n/);
    port = lines[0].trim();
  } catch (_) {
    return null;
  }

  if (!port || isNaN(Number(port))) {
    return null;
  }

  try {
    const res = await fetch(`http://127.0.0.1:${port}/json`, {
      signal: AbortSignal.timeout(CDP_TIMEOUT_MS),
    });
    if (!res.ok) return null;

    const targets = await res.json();
    if (!Array.isArray(targets)) return null;

    const pageTargets = targets.filter((t) => t && t.type === 'page' && t.webSocketDebuggerUrl);
    for (const page of pageTargets) {
      const data = await evaluateQuotaOnTarget(page.webSocketDebuggerUrl, CDP_TIMEOUT_MS);
      if (data && data.response && Array.isArray(data.response.groups)) {
        return data;
      }
    }
    return null;
  } catch (_) {
    return null;
  }
}

/**
 * Format human-readable quota reset countdown.
 * Supports day-level durations (e.g. "5d 19h"), hour/minute ("3h 45m", "2h", "25m"),
 * sub-minute ("< 1m"), and full/expired state ("Ready").
 */
function formatResetIn(resetTime, percent, nowMs = Date.now(), options = {}) {
  if (options && options.disabled) {
    return options.disabledReason === 'weekly_exhausted' ? 'Weekly 0%' : 'Disabled';
  }
  if (!resetTime) {
    return 'Ready';
  }
  const resetEpoch = new Date(resetTime).getTime();
  if (isNaN(resetEpoch)) {
    return 'Ready';
  }
  const diffMs = resetEpoch - nowMs;
  if (percent >= 100 || diffMs <= 0) {
    return 'Ready';
  }

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0 && minutes > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (hours > 0) {
    return `${hours}h`;
  }
  if (minutes > 0) {
    return `${minutes}m`;
  }
  return '< 1m';
}

/**
 * Parse model names from upstream group description when available.
 */
function parseGroupModels(description) {
  if (typeof description !== 'string' || !description.trim()) return [];
  const match = description.match(/models within this group:\s*(.+)$/i);
  if (!match) return [];
  return match[1]
    .split(',')
    .map((m) => m.trim().replace(/\.$/, ''))
    .filter(Boolean);
}

/**
 * Classify an upstream quota group into a stable normalized key, short label, and sort order.
 */
function classifyPoolGroup(group) {
  const displayName = String(group?.displayName || '').trim();
  const buckets = Array.isArray(group?.buckets) ? group.buckets : [];
  const bucketIds = buckets.map((b) => String(b?.bucketId || '').toLowerCase()).join(' ');
  const combined = `${displayName.toLowerCase()} ${bucketIds}`;

  if (/\bgemini\b/i.test(combined) || bucketIds.includes('gemini')) {
    return { key: 'gemini', displayName: displayName || 'Gemini Models', shortName: 'Gemini', order: 0 };
  }
  if (
    /\bclaude\b/i.test(combined) ||
    /\bgpt\b/i.test(combined) ||
    /(?:^|[^a-z0-9])3p(?:$|[^a-z0-9])/i.test(combined)
  ) {
    return { key: 'claude', displayName: displayName || 'Claude', shortName: 'Claude', order: 1 };
  }
  if (/\bargon\b/i.test(combined) || bucketIds.includes('argon')) {
    return { key: 'argon', displayName: displayName || 'Argon', shortName: 'Argon', order: 2 };
  }

  const slug =
    displayName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'other';
  const shortName = displayName ? displayName.replace(/\s+models?$/i, '').trim() : slug;
  return { key: slug, displayName: displayName || slug, shortName: shortName || slug, order: 10 };
}

/**
 * Determine whether an upstream bucket represents the weekly or 5-hour window.
 */
function resolveBucketWindow(bucket) {
  const win = String(bucket?.window || '').toLowerCase();
  if (win === 'weekly' || win === '7d' || win === 'week') return 'weekly';
  if (win === '5h' || win === 'fivehour' || win === '5-hour') return 'fiveHour';

  const id = String(bucket?.bucketId || '').toLowerCase();
  if (id.includes('weekly') || id.includes('7d')) return 'weekly';
  if (id.includes('5h')) return 'fiveHour';
  return null;
}

/**
 * Normalize a single quota bucket into the public telemetry schema,
 * accurately handling upstream `disabled: true` (e.g. 5h bucket gated by weekly exhaustion).
 */
function normalizeBucket(bucket, windowKind, nowMs, siblingWeekly = null) {
  const src = bucket || {};
  const rawFraction =
    typeof src.remainingFraction === 'number' && Number.isFinite(src.remainingFraction)
      ? Math.max(0, Math.min(1, src.remainingFraction))
      : 1;
  const percent = Math.round(rawFraction * 100);
  const disabled = Boolean(src.disabled);

  let disabledReason = null;
  if (disabled) {
    const desc = String(src.description || '').toLowerCase();
    const weeklyZero =
      siblingWeekly && typeof siblingWeekly.remainingFraction === 'number' && siblingWeekly.remainingFraction <= 0;
    disabledReason = weeklyZero || desc.includes('weekly limit') ? 'weekly_exhausted' : 'disabled';
  }

  const effectiveFraction = disabled ? 0 : rawFraction;
  const effectivePercent = disabled ? 0 : percent;
  // When weekly exhaustion locks the 5h bucket, prefer the weekly unlock timestamp over any stale 5h resetTime
  const resetTime =
    disabled && disabledReason === 'weekly_exhausted' && siblingWeekly && siblingWeekly.resetTime
      ? siblingWeekly.resetTime
      : src.resetTime || (disabled && siblingWeekly ? siblingWeekly.resetTime : undefined);
  const resetIn = formatResetIn(resetTime, effectivePercent, nowMs, { disabled, disabledReason });

  const normalized = {
    bucketId: src.bucketId || undefined,
    remainingFraction: rawFraction,
    effectiveFraction,
    percent,
    effectivePercent,
    disabled,
    resetTime,
    resetIn,
    description:
      src.description || (windowKind === 'weekly' ? 'Weekly Quota Limit' : '5-Hour Rolling Window'),
  };

  if (disabledReason) {
    normalized.disabledReason = disabledReason;
  }

  return normalized;
}

/**
 * Build the v2 multi-pool telemetry payload from the raw RetrieveUserQuotaSummary response.
 * Backward-compatible: preserves top-level `status`, `updatedAt`, and `gemini.{weekly,fiveHour}`.
 */
function buildTelemetryPayloadFromGroups(groups, nowMs = Date.now()) {
  const safeGroups = Array.isArray(groups) ? groups : [];
  const entries = [];
  const usedKeys = new Set();

  for (const group of safeGroups) {
    if (!group || !Array.isArray(group.buckets) || group.buckets.length === 0) continue;
    const meta = classifyPoolGroup(group);

    let rawWeekly = null;
    let rawFiveHour = null;
    for (const bucket of group.buckets) {
      const kind = resolveBucketWindow(bucket);
      if (kind === 'weekly') rawWeekly = bucket;
      else if (kind === 'fiveHour') rawFiveHour = bucket;
    }

    if (!rawWeekly && !rawFiveHour) continue;

    // Deduplicate keys cleanly if two upstream groups classify to the same slug
    let uniqueKey = meta.key;
    if (usedKeys.has(uniqueKey)) {
      let suffix = 2;
      while (usedKeys.has(`${meta.key}_${suffix}`)) suffix++;
      uniqueKey = `${meta.key}_${suffix}`;
    }
    usedKeys.add(uniqueKey);

    const weekly = normalizeBucket(rawWeekly, 'weekly', nowMs);
    const fiveHour = normalizeBucket(rawFiveHour, 'fiveHour', nowMs, rawWeekly);

    entries.push({
      order: meta.order,
      key: uniqueKey,
      pool: {
        key: uniqueKey,
        displayName: meta.displayName,
        shortName: meta.shortName,
        models: parseGroupModels(group.description),
        weekly,
        fiveHour,
      },
    });
  }

  entries.sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));

  const pools = {};
  const poolOrder = [];
  for (const item of entries) {
    pools[item.key] = item.pool;
    poolOrder.push(item.key);
  }

  const payload = {
    schemaVersion: 2,
    status: 'ok',
    updatedAt: new Date(nowMs).toISOString(),
    poolOrder,
    pools,
  };

  // Top-level convenience aliases (100% backward compatible with v1 widgets & KWGT formulas)
  if (pools.gemini) {
    payload.gemini = {
      weekly: pools.gemini.weekly,
      fiveHour: pools.gemini.fiveHour,
    };
  }
  if (pools.claude) {
    payload.claude = {
      weekly: pools.claude.weekly,
      fiveHour: pools.claude.fiveHour,
    };
  }

  return payload;
}

/**
 * Legacy helper retained for backward compatibility with single-pool callers/tests.
 */
function generateTelemetryPayload(weeklyBucket = {}, fiveHourBucket = {}, nowMs = Date.now()) {
  return buildTelemetryPayloadFromGroups(
    [
      {
        displayName: 'Gemini Models',
        buckets: [
          { bucketId: 'gemini-weekly', window: 'weekly', ...weeklyBucket },
          { bucketId: 'gemini-5h', window: '5h', ...fiveHourBucket },
        ],
      },
    ],
    nowMs
  );
}

/**
 * Execute one probe-and-push cycle.
 */
async function syncOnce(options = {}) {
  if (isSyncing) return false;
  isSyncing = true;

  try {
    const raw = await fetchLocalQuota();

    if (!raw || !raw.response || !Array.isArray(raw.response.groups)) {
      if (!isHibernating) {
        log('AntiGravity not running or not ready; entering low-power standby (0% CPU).');
        isHibernating = true;
      }
      if (options.dryRun) {
        console.error('AntiGravity is not running or DevToolsActivePort is unavailable.');
      }
      return false;
    }

    if (isHibernating) {
      log('AntiGravity detected; waking up and resuming quota sync.');
      isHibernating = false;
    }

    const payload = buildTelemetryPayloadFromGroups(raw.response.groups);
    if (!payload.poolOrder.length) {
      log('No recognized quota pools returned by RetrieveUserQuotaSummary.');
      if (options.dryRun) {
        console.error('No recognized quota pools returned by RetrieveUserQuotaSummary.');
      }
      return false;
    }

    if (options.dryRun) {
      console.log(JSON.stringify(payload, null, 2));
      return true;
    }

    const targetUrls = resolveWorkerUrls();
    const targetSecret = (process.env.SYNC_SECRET || SECRET || '').trim();

    if (!targetUrls.length || !targetSecret || targetSecret.includes('<YOUR_')) {
      const msg = 'Configuration required: set WORKER_URLS and SECRET in sync_worker.js or via environment variables.';
      log(msg);
      if (options.once) console.error(msg);
      return false;
    }

    const summary = payload.poolOrder
      .map((k) => {
        const p = payload.pools[k];
        const fh = p.fiveHour.disabled ? 'Locked' : `${p.fiveHour.effectivePercent}%`;
        return `${p.shortName}[5h:${fh}, 1w:${p.weekly.effectivePercent}%]`;
      })
      .join(' | ');

    for (const url of targetUrls) {
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${targetSecret}`,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
        });

        if (resp.ok) {
          log(`Sync OK (${url}): ${summary}`);
          return true;
        }
        log(`Endpoint ${url} returned HTTP ${resp.status}`);
      } catch (err) {
        log(`Endpoint ${url} failed: ${err ? err.message : err}`);
      }
    }

    if (options.once) {
      console.error('All configured Cloudflare Worker endpoints failed.');
    }
    return false;
  } catch (e) {
    const msg = 'syncOnce exception: ' + (e ? e.message : e);
    log(msg);
    if (options.dryRun || options.once) {
      console.error(msg);
    }
    return false;
  } finally {
    isSyncing = false;
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const once = process.argv.includes('--once') || dryRun;

  if (dryRun) {
    loggingSuppressed = true;
  }

  if (typeof WebSocket !== 'function') {
    const err = 'Node.js >= 22.0.0 is required (built-in WebSocket is unavailable in this runtime).';
    log(err);
    console.error(err);
    process.exit(1);
  }

  if (!dryRun) {
    log(`Sync worker starting (PID: ${process.pid}, platform: ${process.platform})`);
    await initMutex();
  }

  const ok = await syncOnce({ dryRun, once });

  if (once) {
    if (!dryRun) {
      log(`Single-run completed (ok=${ok}), exiting.`);
    }
    if (lockServer) {
      lockServer.close();
    }
    process.exit(ok ? 0 : 1);
  }

  setInterval(async () => {
    await syncOnce();
  }, SYNC_INTERVAL_MS);
}

if (require.main === module) {
  main().catch((err) => {
    const msg = 'Fatal error: ' + (err ? err.stack || err.message : err);
    log(msg);
    console.error(msg);
    process.exit(1);
  });
}

module.exports = {
  fetchLocalQuota,
  syncOnce,
  getPortFilePath,
  normalizeUpdateUrl,
  resolveWorkerUrls,
  rotateLogIfNeeded,
  classifyPoolGroup,
  parseGroupModels,
  normalizeBucket,
  buildTelemetryPayloadFromGroups,
  generateTelemetryPayload,
  formatResetIn,
  MUTEX_PORT,
};
