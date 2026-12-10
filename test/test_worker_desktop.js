/**
 * test/test_worker_desktop.js
 * Integration tests validating Cloudflare Worker v2.0 routing/security
 * and cross-platform multi-pool desktop daemon behavior.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');

async function runWorkerDesktopTests() {
  const results = {
    suite: 'Cloudflare Worker & Desktop Sync Integration',
    total: 0,
    passed: 0,
    failed: 0,
    details: [],
  };

  function test(name, fn) {
    results.total++;
    try {
      fn();
      results.passed++;
      results.details.push({ name, status: 'PASS' });
    } catch (err) {
      results.failed++;
      results.details.push({ name, status: 'FAIL', error: err.message });
      console.error(`  FAIL: ${name} -> ${err.message}`);
    }
  }

  async function testAsync(name, fn) {
    results.total++;
    try {
      await fn();
      results.passed++;
      results.details.push({ name, status: 'PASS' });
    } catch (err) {
      results.failed++;
      results.details.push({ name, status: 'FAIL', error: err.message });
      console.error(`  FAIL: ${name} -> ${err.message}`);
    }
  }

  // --- Part 1: Cloudflare Worker Runtime Simulation ---

  const workerPath = path.resolve(__dirname, '..', 'worker', 'worker.js');
  const workerSource = fs.readFileSync(workerPath, 'utf8');
  // Load ES module via data URI so tests work consistently across Node 22.0+ regardless of detect-module flags or spaces in paths
  const workerModule = await import('data:text/javascript;base64,' + Buffer.from(workerSource, 'utf8').toString('base64'));
  const worker = workerModule.default;
  assert.ok(worker && typeof worker.fetch === 'function', 'Worker must export default.fetch()');

  function createMockEnv(initialData = null, secret = 'mock_secret_token_xyz') {
    const kvStore = new Map();
    if (initialData) {
      kvStore.set('gemini_quota', initialData);
    }
    return {
      SYNC_SECRET: secret,
      ANTIGRAVITY_QUOTA_KV: {
        get: async (key) => kvStore.get(key) || null,
        put: async (key, val) => {
          kvStore.set(key, val);
        },
      },
      _store: kvStore,
    };
  }

  function createRequest(method, urlPath, headers = {}, body = null) {
    const headersMap = new Map();
    for (const [k, v] of Object.entries(headers)) {
      headersMap.set(k.toLowerCase(), v);
    }
    return {
      method,
      url: `https://test-worker.example.workers.dev${urlPath}`,
      headers: {
        get: (name) => headersMap.get(name.toLowerCase()) || null,
      },
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    };
  }

  await testAsync('Worker CORS: OPTIONS preflight returns HTTP 204 with complete CORS headers', async () => {
    const env = createMockEnv();
    const resp = await worker.fetch(createRequest('OPTIONS', '/quota'), env, {});
    assert.strictEqual(resp.status, 204);
    assert.strictEqual(resp.headers.get('Access-Control-Allow-Origin'), '*');
    assert.ok(resp.headers.get('Access-Control-Allow-Methods').includes('POST'));
    assert.ok(resp.headers.get('Access-Control-Allow-Headers').includes('Authorization'));
  });

  await testAsync('Worker Health: GET /health returns HTTP 200 with v2.0.0 metadata', async () => {
    const env = createMockEnv();
    const resp = await worker.fetch(createRequest('GET', '/health'), env, {});
    assert.strictEqual(resp.status, 200);
    const json = JSON.parse(await resp.text());
    assert.strictEqual(json.status, 'ok');
    assert.strictEqual(json.version, '2.0.0');
  });

  await testAsync('Worker GET: /quota and / return empty status when KV has no data', async () => {
    const env = createMockEnv(null);
    for (const p of ['/quota', '/']) {
      const resp = await worker.fetch(createRequest('GET', p), env, {});
      assert.strictEqual(resp.status, 200);
      assert.strictEqual(resp.headers.get('Cache-Control'), 'no-store');
      const json = JSON.parse(await resp.text());
      assert.strictEqual(json.status, 'empty');
    }
  });

  await testAsync('Worker Auth: POST /update rejects missing or wrong Bearer token with HTTP 401', async () => {
    const env = createMockEnv();
    const r1 = await worker.fetch(createRequest('POST', '/update', {}, { status: 'ok' }), env, {});
    assert.strictEqual(r1.status, 401);

    const r2 = await worker.fetch(
      createRequest('POST', '/update', { Authorization: 'Bearer wrong_token_attempt' }, { status: 'ok' }),
      env,
      {}
    );
    assert.strictEqual(r2.status, 401);
  });

  await testAsync('Worker Validation: POST /update rejects malformed JSON, arrays (400), and >64KB payloads (413)', async () => {
    const env = createMockEnv();
    const authHeaders = { Authorization: `Bearer ${env.SYNC_SECRET}` };

    const rBad = await worker.fetch(createRequest('POST', '/update', authHeaders, 'not valid json {{{'), env, {});
    assert.strictEqual(rBad.status, 400);

    const rArr = await worker.fetch(createRequest('POST', '/update', authHeaders, '[1,2,3]'), env, {});
    assert.strictEqual(rArr.status, 400);

    const huge = JSON.stringify({ pad: 'x'.repeat(70 * 1024) });
    const rHuge = await worker.fetch(createRequest('POST', '/update', authHeaders, huge), env, {});
    assert.strictEqual(rHuge.status, 413);

    // Multi-byte UTF-8 check: 25,000 CJK chars = 75,000 bytes (> 64 KB) despite string.length < 65536
    const hugeUtf8 = JSON.stringify({ pad: '中'.repeat(25000) });
    const rHugeUtf8 = await worker.fetch(createRequest('POST', '/update', authHeaders, hugeUtf8), env, {});
    assert.strictEqual(rHugeUtf8.status, 413);
  });

  await testAsync('Worker Misconfiguration: Returns HTTP 500 when KV binding or SYNC_SECRET is missing', async () => {
    const rNoKv = await worker.fetch(createRequest('GET', '/quota'), { SYNC_SECRET: 'abc' }, {});
    assert.strictEqual(rNoKv.status, 500);

    const rNoSec = await worker.fetch(
      createRequest('POST', '/update', { Authorization: 'Bearer abc' }, { status: 'ok' }),
      { ANTIGRAVITY_QUOTA_KV: { get: async () => null, put: async () => {} } },
      {}
    );
    assert.strictEqual(rNoSec.status, 500);
  });

  await testAsync('Worker Round-Trip: POST /update stores v2 multi-pool telemetry and GET /quota retrieves it', async () => {
    const env = createMockEnv();
    const samplePayload = {
      schemaVersion: 2,
      status: 'ok',
      updatedAt: '2026-12-02T11:00:00.000Z',
      poolOrder: ['gemini', 'claude'],
      pools: {
        gemini: {
          key: 'gemini',
          shortName: 'Gemini',
          weekly: { percent: 12, effectivePercent: 12, disabled: false, resetIn: '5d 19h', resetTime: '2026-12-08T06:00:00Z' },
          fiveHour: { percent: 72, effectivePercent: 72, disabled: false, resetIn: '3h 30m', resetTime: '2026-12-02T14:30:00Z' },
        },
        claude: {
          key: 'claude',
          shortName: 'Claude / GPT',
          weekly: { percent: 0, effectivePercent: 0, disabled: false, resetIn: '4d 1h', resetTime: '2026-12-06T12:00:00Z' },
          fiveHour: { percent: 100, effectivePercent: 0, disabled: true, disabledReason: 'weekly_exhausted', resetIn: 'Weekly 0%', resetTime: '2026-12-06T12:00:00Z' },
        },
      },
      gemini: {
        weekly: { percent: 12, effectivePercent: 12, disabled: false, resetIn: '5d 19h' },
        fiveHour: { percent: 72, effectivePercent: 72, disabled: false, resetIn: '3h 30m' },
      },
      claude: {
        weekly: { percent: 0, effectivePercent: 0, disabled: false, resetIn: '4d 1h' },
        fiveHour: { percent: 100, effectivePercent: 0, disabled: true, resetIn: 'Weekly 0%' },
      },
    };

    const postResp = await worker.fetch(
      createRequest('POST', '/update', { Authorization: `Bearer ${env.SYNC_SECRET}`, 'Content-Type': 'application/json' }, samplePayload),
      env,
      {}
    );
    assert.strictEqual(postResp.status, 200);
    const postJson = JSON.parse(await postResp.text());
    assert.strictEqual(postJson.success, true);
    assert.strictEqual(postJson.schemaVersion, 2);

    const getResp = await worker.fetch(createRequest('GET', '/quota'), env, {});
    assert.strictEqual(getResp.status, 200);
    const getJson = JSON.parse(await getResp.text());
    assert.strictEqual(getJson.schemaVersion, 2);
    assert.deepStrictEqual(getJson.poolOrder, ['gemini', 'claude']);
    assert.strictEqual(getJson.pools.claude.fiveHour.disabled, true);
    assert.strictEqual(getJson.pools.claude.fiveHour.effectivePercent, 0);
    assert.strictEqual(getJson.gemini.weekly.percent, 12);
  });

  await testAsync('Worker Routing: Unknown route returns HTTP 404 Not Found', async () => {
    const env = createMockEnv();
    const resp = await worker.fetch(createRequest('GET', '/nonexistent_endpoint'), env, {});
    assert.strictEqual(resp.status, 404);
  });

  // --- Part 2: Desktop Sync Daemon Tests ---

  const desktopScriptPath = path.resolve(__dirname, '..', 'desktop', 'sync_worker.js');
  const vbsPath = path.resolve(__dirname, '..', 'desktop', 'start_silent.vbs');
  const daemon = require(desktopScriptPath);

  test('Desktop Syntax: sync_worker.js passes Node.js syntax check (node -c)', () => {
    const stdout = execSync(`node -c "${desktopScriptPath}"`, { encoding: 'utf8' });
    assert.strictEqual(stdout, '');
  });

  test('Desktop Quota Freshness: CDP probe forces LS quota refresh (Antigravity 2.39+ caches summaries)', () => {
    const src = fs.readFileSync(desktopScriptPath, 'utf8');
    assert.ok(src.includes('JSON.stringify({ forceRefresh: true })'), 'RetrieveUserQuotaSummary must request forceRefresh');
    assert.ok(src.includes('JSON.stringify({})'), 'must fall back to cached summary when forced refresh is rejected');
  });

  test('Desktop Architecture: start_silent.vbs resolves relative path and runs hidden', () => {
    assert.ok(fs.existsSync(vbsPath));
    const content = fs.readFileSync(vbsPath, 'utf8');
    assert.ok(content.includes('Scripting.FileSystemObject'));
    assert.ok(content.includes('GetParentFolderName'));
    assert.ok(content.includes('sync_worker.js'));
    assert.ok(content.includes('0, False'));
  });

  test('Desktop Cross-Platform Paths: getPortFilePath resolves Windows, macOS, Linux, and PORT_FILE override', () => {
    const winPath = daemon.getPortFilePath('win32', { APPDATA: 'X:\\MockAppData' }, 'X:\\MockHome');
    assert.ok(winPath.includes('MockAppData') && winPath.endsWith('DevToolsActivePort'));

    const macPath = daemon.getPortFilePath('darwin', {}, '/mock-home');
    assert.ok(macPath.includes('Library') && macPath.includes('Application Support') && macPath.endsWith('DevToolsActivePort'));

    const linuxDefault = daemon.getPortFilePath('linux', {}, '/mock-home');
    assert.ok(linuxDefault.includes('.config') && linuxDefault.endsWith('DevToolsActivePort'));

    const linuxXdg = daemon.getPortFilePath('linux', { XDG_CONFIG_HOME: '/mock-xdg' }, '/mock-home');
    assert.ok(linuxXdg.includes('mock-xdg') && linuxXdg.endsWith('DevToolsActivePort'));

    const custom = daemon.getPortFilePath('linux', { PORT_FILE: '/custom/port' }, '/mock-home');
    assert.strictEqual(custom, '/custom/port');
  });

  test('Desktop Failover Endpoints: resolveWorkerUrls filters placeholders and deduplicates URLs', () => {
    assert.deepStrictEqual(
      daemon.resolveWorkerUrls({}, ['https://<YOUR_CUSTOM_DOMAIN>/update', 'https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/update']),
      []
    );
    assert.deepStrictEqual(
      daemon.resolveWorkerUrls(
        { WORKER_URLS: 'https://quota.example.com/update, https://backup.example.com/update, https://quota.example.com/update' },
        []
      ),
      ['https://quota.example.com/update', 'https://backup.example.com/update']
    );
    assert.deepStrictEqual(
      daemon.resolveWorkerUrls({ WORKER_URL: 'https://single.example.com/update' }, []),
      ['https://single.example.com/update']
    );
  });

  test('Desktop Log Rotation: rotateLogIfNeeded rotates files exceeding cap to .1 backup', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-log-rot-'));
    try {
      const logPath = path.join(tmpDir, 'test.log');
      fs.writeFileSync(logPath, 'a'.repeat(100), 'utf8');
      assert.strictEqual(daemon.rotateLogIfNeeded(logPath, 500), false, 'Should not rotate below threshold');
      assert.strictEqual(daemon.rotateLogIfNeeded(logPath, 50), true, 'Should rotate above threshold');
      assert.ok(!fs.existsSync(logPath), 'Active log should be moved');
      assert.ok(fs.existsSync(`${logPath}.1`), 'Backup .1 log should exist');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('Desktop Multi-Pool Parser: Accurately extracts Gemini, Claude/GPT (with disabled 5h lock), and future pools', () => {
    const now = Date.parse('2026-12-02T11:00:00.000Z');
    const mockGroups = [
      {
        displayName: 'Claude and GPT models',
        description: 'Models within this group: Claude Opus 5.5, Claude Sonnet 5.5',
        buckets: [
          {
            bucketId: '3p-weekly',
            window: 'weekly',
            remainingFraction: 0,
            resetTime: '2026-12-06T12:00:00Z',
            description: 'You have hit your weekly limit.',
          },
          {
            bucketId: '3p-5h',
            window: '5h',
            remainingFraction: 1,
            disabled: true,
            description: 'You have hit your weekly limit, the 5-hour limit does not currently apply.',
          },
        ],
      },
      {
        displayName: 'Gemini Models',
        description: 'Models within this group: Gemini 4 Neon, Gemini 4 Carbon, Gemini 4 Hydrogen',
        buckets: [
          {
            bucketId: 'gemini-weekly',
            window: 'weekly',
            remainingFraction: 0.1203,
            resetTime: '2026-12-08T06:00:00Z',
          },
          {
            bucketId: 'gemini-5h',
            window: '5h',
            remainingFraction: 0.7236,
            resetTime: '2026-12-02T14:32:00Z',
          },
        ],
      },
      {
        displayName: 'Argon Models',
        description: 'Models within this group: Argon Preview',
        buckets: [
          { bucketId: 'argon-5h', window: '5h', remainingFraction: 0.5, resetTime: '2026-12-02T13:00:00Z' },
        ],
      },
    ];

    const payload = daemon.buildTelemetryPayloadFromGroups(mockGroups, now);

    assert.strictEqual(payload.schemaVersion, 2);
    assert.strictEqual(payload.status, 'ok');
    assert.deepStrictEqual(payload.poolOrder, ['gemini', 'claude', 'argon'], 'Pools must sort stably: gemini -> claude -> argon');

    // Gemini assertions
    assert.deepStrictEqual(payload.pools.gemini.models, ['Gemini 4 Neon', 'Gemini 4 Carbon', 'Gemini 4 Hydrogen']);
    assert.strictEqual(payload.pools.gemini.weekly.percent, 12);
    assert.strictEqual(payload.pools.gemini.weekly.resetIn, '5d 19h');
    assert.strictEqual(payload.pools.gemini.fiveHour.percent, 72);
    assert.strictEqual(payload.pools.gemini.fiveHour.resetIn, '3h 32m');

    // Claude / 3P assertions including disabled weekly-exhausted 5h bucket
    assert.deepStrictEqual(payload.pools.claude.models, ['Claude Opus 5.5', 'Claude Sonnet 5.5']);
    assert.strictEqual(payload.pools.claude.weekly.percent, 0);
    assert.strictEqual(payload.pools.claude.weekly.resetIn, '4d 1h');
    assert.strictEqual(payload.pools.claude.fiveHour.disabled, true);
    assert.strictEqual(payload.pools.claude.fiveHour.disabledReason, 'weekly_exhausted');
    assert.strictEqual(payload.pools.claude.fiveHour.percent, 100, 'Raw upstream percent preserved');
    assert.strictEqual(payload.pools.claude.fiveHour.effectivePercent, 0, 'Effective percent must be 0 when disabled');
    assert.strictEqual(payload.pools.claude.fiveHour.resetIn, 'Weekly 0%');
    assert.strictEqual(payload.pools.claude.fiveHour.resetTime, '2026-12-06T12:00:00Z', 'Inherits weekly unlock timestamp');

    // Backward-compatible top-level aliases
    assert.strictEqual(payload.gemini.fiveHour.percent, 72);
    assert.strictEqual(payload.claude.fiveHour.effectivePercent, 0);
  });

  test('Desktop Edge Cases: Pool key deduplication, 3p token boundary, and weekly-exhausted unlock precedence', () => {
    const now = Date.parse('2026-12-02T11:00:00.000Z');
    const groups = [
      {
        displayName: 'Alpha v3pro Models',
        buckets: [{ bucketId: 'v3pro-5h', window: '5h', remainingFraction: 0.6, resetTime: '2026-12-02T13:00:00Z' }],
      },
      {
        displayName: 'Claude Models',
        buckets: [
          { bucketId: '3p-weekly', window: 'weekly', remainingFraction: 0, resetTime: '2026-12-06T12:00:00Z' },
          // Even if upstream emits an earlier 5h resetTime while weekly is exhausted, unlock must track weekly reset
          { bucketId: '3p-5h', window: '5h', remainingFraction: 1, disabled: true, resetTime: '2026-12-02T14:00:00Z' },
        ],
      },
      {
        displayName: 'GPT Models',
        buckets: [{ bucketId: 'gpt-5h', window: '5h', remainingFraction: 0.4, resetTime: '2026-12-02T13:00:00Z' }],
      },
    ];

    const payload = daemon.buildTelemetryPayloadFromGroups(groups, now);
    assert.ok(payload.pools['alpha-v3pro-models'], 'v3pro must NOT be misclassified as 3p/claude');
    assert.strictEqual(payload.pools.claude.fiveHour.resetTime, '2026-12-06T12:00:00Z', 'Must prefer weekly unlock timestamp');
    assert.ok(payload.pools.claude_2, 'Second group colliding on claude key must be deduplicated cleanly');
    assert.strictEqual(new Set(payload.poolOrder).size, payload.poolOrder.length, 'poolOrder must contain unique keys');
  });

  test('Desktop formatResetIn: Formats days, hours, minutes, sub-minute, Ready, and disabled states', () => {
    const base = 1700000000000;
    assert.strictEqual(daemon.formatResetIn(new Date(base + (5 * 86400 + 19 * 3600) * 1000).toISOString(), 12, base), '5d 19h');
    assert.strictEqual(daemon.formatResetIn(new Date(base + 24 * 3600 * 1000).toISOString(), 50, base), '1d');
    assert.strictEqual(daemon.formatResetIn(new Date(base + (3 * 3600 + 45 * 60) * 1000).toISOString(), 42, base), '3h 45m');
    assert.strictEqual(daemon.formatResetIn(new Date(base + 2 * 3600 * 1000).toISOString(), 50, base), '2h');
    assert.strictEqual(daemon.formatResetIn(new Date(base + 45 * 60 * 1000).toISOString(), 50, base), '45m');
    assert.strictEqual(daemon.formatResetIn(new Date(base + 30 * 1000).toISOString(), 50, base), '< 1m');
    assert.strictEqual(daemon.formatResetIn(new Date(base - 10000).toISOString(), 50, base), 'Ready');
    assert.strictEqual(daemon.formatResetIn(new Date(base + 60000).toISOString(), 100, base), 'Ready');
    assert.strictEqual(daemon.formatResetIn(undefined, 50, base), 'Ready');
    assert.strictEqual(daemon.formatResetIn(undefined, 100, base, { disabled: true, disabledReason: 'weekly_exhausted' }), 'Weekly 0%');
    assert.strictEqual(daemon.formatResetIn(undefined, 100, base, { disabled: true, disabledReason: 'disabled' }), 'Disabled');

    // Legacy wrapper compatibility
    const legacy = daemon.generateTelemetryPayload(
      { remainingFraction: 0.75, resetTime: new Date(base + 24 * 3600 * 1000).toISOString() },
      { remainingFraction: 0.42, resetTime: new Date(base + (3 * 3600 + 45 * 60) * 1000).toISOString() },
      base
    );
    assert.strictEqual(legacy.status, 'ok');
    assert.strictEqual(legacy.gemini.weekly.resetIn, '1d');
    assert.strictEqual(legacy.gemini.fiveHour.resetIn, '3h 45m');
  });

  test('Desktop Mutex & Standby: Binds port 58293 and hibernates when DevToolsActivePort is missing', () => {
    const code = fs.readFileSync(desktopScriptPath, 'utf8');
    assert.strictEqual(daemon.MUTEX_PORT, 58293);
    assert.ok(code.includes('EADDRINUSE'));
    assert.ok(code.includes('fs.existsSync(portFile)'));
    assert.ok(code.includes('isHibernating'));
  });

  return results;
}

if (require.main === module) {
  (async () => {
    const res = await runWorkerDesktopTests();
    console.log(`\nResults for ${res.suite}:`);
    console.log(`Passed: ${res.passed}/${res.total}, Failed: ${res.failed}`);
    process.exit(res.failed > 0 ? 1 : 0);
  })();
}

module.exports = { runWorkerDesktopTests };
