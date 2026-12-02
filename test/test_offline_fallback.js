/**
 * test/test_offline_fallback.js
 * Verifies real widget offline cache fallback, primary->fallback URL failover,
 * natural time deduction (including multi-day countdowns & self-healing),
 * and disabled/weekly-exhausted boundary handling inside VM sandboxes.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

async function runOfflineFallbackTests() {
  const results = {
    suite: 'Offline Fallback & Time Deduction',
    total: 0,
    passed: 0,
    failed: 0,
    details: [],
  };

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

  const path1x4 = path.join(__dirname, '..', 'widgets', 'widget_1x4.js');
  const path1x2 = path.join(__dirname, '..', 'widgets', 'widget_1x2.js');

  function createOfflineSandbox(opts) {
    const fileStore = { ...(opts.initialFiles || {}) };
    const renderedTexts = [];
    const requestedUrls = [];
    let cacheReadCount = 0;
    let cacheWriteCount = 0;

    function makeStack() {
      const s = {
        centerAlignContent: () => {},
        layoutVertically: () => {},
        addStack: () => makeStack(),
        addImage: () => ({ imageSize: null }),
        addText: (t) => {
          renderedTexts.push(t);
          return { font: null, textColor: null, lineLimit: null, minimumScaleFactor: null };
        },
        addSpacer: () => {},
      };
      return s;
    }

    const sandbox = {
      config: {
        runsInWidget: true,
        widgetFamily: opts.widgetFamily || 'medium',
      },
      Color: function (c, a) {
        return { c, a };
      },
      Font: {
        systemFont: (s) => ({ s }),
        boldSystemFont: (s) => ({ s, b: true }),
      },
      Size: function (w, h) {
        return { w, h };
      },
      Rect: function (x, y, w, h) {
        return { x, y, w, h };
      },
      Point: function (x, y) {
        return { x, y };
      },
      ListWidget: function () {
        return {
          setPadding: () => {},
          addStack: () => makeStack(),
          addSpacer: () => {},
          addText: (t) => {
            renderedTexts.push(t);
            return { font: null, textColor: null };
          },
          presentMedium: () => {},
          presentAccessoryRectangular: () => {},
        };
      },
      DrawContext: function () {
        return {
          size: null,
          opaque: false,
          respectScreenScale: true,
          setFillColor: () => {},
          fillRect: () => {},
          drawImageInRect: () => {},
          fillEllipse: () => {},
          strokeEllipse: () => {},
          setStrokeColor: () => {},
          setLineWidth: () => {},
          addPath: () => {},
          fillPath: () => {},
          setFont: () => {},
          setTextColor: () => {},
          setTextAlignedCenter: () => {},
          drawTextInRect: () => {},
          getImage: () => ({}),
        };
      },
      Path: function () {
        return { addRoundedRect: () => {} };
      },
      FileManager: {
        local: () => ({
          documentsDirectory: () => '/mock_docs',
          joinPath: (...p) => p.join('/'),
          fileExists: (p) => !!fileStore[p],
          readString: (p) => {
            cacheReadCount++;
            return fileStore[p] || null;
          },
          writeString: (p, s) => {
            cacheWriteCount++;
            fileStore[p] = s;
          },
          readImage: (p) => fileStore[p],
          writeImage: (p, img) => {
            fileStore[p] = img;
          },
        }),
      },
      Request: function (url) {
        requestedUrls.push(url);
        return {
          timeoutInterval: 3,
          loadJSON: async () => {
            if (typeof opts.onRequest === 'function') {
              return await opts.onRequest(url);
            }
            if (opts.simulateNetworkError) {
              throw new Error('Simulated 3s timeout');
            }
            return (
              opts.mockRemoteData || {
                schemaVersion: 2,
                status: 'ok',
                pools: {
                  gemini: {
                    key: 'gemini',
                    shortName: 'Gemini',
                    weekly: { percent: 90, effectivePercent: 90, resetTime: new Date(Date.now() + 3600000).toISOString() },
                    fiveHour: { percent: 80, effectivePercent: 80, resetTime: new Date(Date.now() + 1800000).toISOString() },
                  },
                },
                gemini: {
                  weekly: { percent: 90, resetTime: new Date(Date.now() + 3600000).toISOString() },
                  fiveHour: { percent: 80, resetTime: new Date(Date.now() + 1800000).toISOString() },
                },
              }
            );
          },
        };
      },
      Image: { fromData: () => ({}) },
      Data: { fromBase64String: () => ({}) },
      Script: { setWidget: () => {}, complete: () => {} },
      console: { log: () => {}, error: () => {} },
      Date,
      Math,
      Number,
      parseInt,
    };

    sandbox.Color.clear = () => ({ clear: true });
    sandbox.Color.white = () => ({ white: true });

    return {
      sandbox,
      getStats: () => ({ cacheReadCount, cacheWriteCount, requestedUrls, renderedTexts, fileStore }),
    };
  }

  async function runScriptInVM(filePath, sandbox, patchCode = (c) => c) {
    const code = patchCode(fs.readFileSync(filePath, 'utf8'));
    const ctx = vm.createContext(sandbox);
    const script = new vm.Script(`(async () => {\n${code}\n})()`);
    await script.runInContext(ctx);
  }

  await testAsync('Offline Fallback 1x4: Network failure loads cache and flags header as Cached', async () => {
    const now = Date.now();
    const cachedData = {
      schemaVersion: 2,
      pools: {
        gemini: {
          key: 'gemini',
          shortName: 'Gemini',
          weekly: { percent: 62, effectivePercent: 62, resetTime: new Date(now + 2 * 86400000 + 3 * 3600000 + 30000).toISOString() },
          fiveHour: { percent: 30, effectivePercent: 30, resetTime: new Date(now + 1800000 + 30000).toISOString() },
        },
        claude: {
          key: 'claude',
          shortName: 'Claude / GPT',
          weekly: { percent: 0, effectivePercent: 0, resetTime: new Date(now + 86400000).toISOString() },
          fiveHour: { percent: 100, effectivePercent: 0, disabled: true, disabledReason: 'weekly_exhausted', resetTime: new Date(now + 86400000).toISOString() },
        },
      },
    };
    const { sandbox, getStats } = createOfflineSandbox({
      simulateNetworkError: true,
      initialFiles: { '/mock_docs/agy-quota-cache.json': JSON.stringify(cachedData) },
    });

    await runScriptInVM(path1x4, sandbox);
    const stats = getStats();
    assert.ok(stats.requestedUrls.length >= 1);
    assert.ok(stats.cacheReadCount >= 1);
    assert.ok(stats.renderedTexts.includes('Cached'), 'Header must indicate Cached when offline');
    assert.ok(stats.renderedTexts.includes('2d 3h'), 'Multi-day countdown must render cleanly');
    assert.ok(stats.renderedTexts.includes('Locked'), 'Disabled 5h bucket must remain Locked while weekly lock has not expired');
  });

  await testAsync('Natural Self-Healing 1x4: Expired disabled bucket & expired regular bucket recover to 100% / Ready', async () => {
    const past = new Date(Date.now() - 120000).toISOString();
    const expiredCache = {
      schemaVersion: 2,
      pools: {
        gemini: {
          key: 'gemini',
          shortName: 'Gemini',
          weekly: { percent: 10, effectivePercent: 10, resetTime: past },
          fiveHour: { percent: 15, effectivePercent: 15, resetTime: past },
        },
        claude: {
          key: 'claude',
          shortName: 'Claude / GPT',
          weekly: { percent: 0, effectivePercent: 0, resetTime: past },
          fiveHour: { percent: 100, effectivePercent: 0, disabled: true, disabledReason: 'weekly_exhausted', resetTime: past },
        },
      },
    };

    const { sandbox, getStats } = createOfflineSandbox({
      simulateNetworkError: true,
      initialFiles: { '/mock_docs/agy-quota-cache.json': JSON.stringify(expiredCache) },
    });

    await runScriptInVM(path1x4, sandbox);
    const stats = getStats();
    assert.ok(!stats.renderedTexts.includes('Locked'), 'Expired weekly lock must self-heal out of Locked');
    assert.ok(stats.renderedTexts.includes('100%'));
    assert.ok(stats.renderedTexts.includes('Ready'));
  });

  await testAsync('Failover Endpoint 1x4: Falls back to FALLBACK_WORKER_URL when primary fails', async () => {
    const { sandbox, getStats } = createOfflineSandbox({
      onRequest: async (url) => {
        if (url.includes('primary.example.com')) throw new Error('Primary down');
        return {
          schemaVersion: 2,
          pools: {
            gemini: {
              key: 'gemini',
              shortName: 'Gemini',
              weekly: { percent: 88, effectivePercent: 88, resetTime: new Date(Date.now() + 7200000).toISOString() },
              fiveHour: { percent: 55, effectivePercent: 55, resetTime: new Date(Date.now() + 3600000).toISOString() },
            },
          },
        };
      },
    });

    await runScriptInVM(path1x4, sandbox, (code) =>
      code
        .replace('const WORKER_URL = "https://<YOUR_WORKER_SUBDOMAIN>.workers.dev";', 'const WORKER_URL = "https://primary.example.com";')
        .replace('const FALLBACK_WORKER_URL = "";', 'const FALLBACK_WORKER_URL = "https://fallback.example.com";')
    );

    const stats = getStats();
    assert.strictEqual(stats.requestedUrls.length, 2);
    assert.strictEqual(stats.requestedUrls[0], 'https://primary.example.com/quota');
    assert.strictEqual(stats.requestedUrls[1], 'https://fallback.example.com/quota');
    assert.ok(stats.cacheWriteCount >= 1);
  });

  await testAsync('Cold Boot 1x4 & 1x2: No network and no cache runs safely without throwing', async () => {
    const s4 = createOfflineSandbox({ simulateNetworkError: true, initialFiles: {} });
    await runScriptInVM(path1x4, s4.sandbox);
    assert.ok(s4.getStats().renderedTexts.includes('100% left'));

    const s2 = createOfflineSandbox({ simulateNetworkError: true, widgetFamily: 'accessoryRectangular', initialFiles: {} });
    await runScriptInVM(path1x2, s2.sandbox);
    assert.ok(s2.getStats().renderedTexts.includes('100%'));
  });

  await testAsync('Offline Fallback 1x2: Loads cached dual-pool data and preserves disabled lock state', async () => {
    const future = new Date(Date.now() + 3600000).toISOString();
    const cached = {
      schemaVersion: 2,
      pools: {
        gemini: {
          key: 'gemini',
          shortName: 'Gemini',
          weekly: { percent: 40, effectivePercent: 40, resetTime: future },
          fiveHour: { percent: 50, effectivePercent: 50, resetTime: future },
        },
        claude: {
          key: 'claude',
          shortName: 'Claude',
          weekly: { percent: 0, effectivePercent: 0, resetTime: future },
          fiveHour: { percent: 100, effectivePercent: 0, disabled: true, resetTime: future },
        },
      },
    };
    const { sandbox, getStats } = createOfflineSandbox({
      simulateNetworkError: true,
      widgetFamily: 'accessoryRectangular',
      initialFiles: { '/mock_docs/agy-quota-cache.json': JSON.stringify(cached) },
    });

    await runScriptInVM(path1x2, sandbox);
    const stats = getStats();
    assert.ok(stats.cacheReadCount >= 1);
    assert.ok(stats.renderedTexts.includes('50%'));
    assert.ok(stats.renderedTexts.includes('Locked'));
  });

  await testAsync('Online Cache Refresh 1x4 & 1x2: Fresh remote payload persists to agy-quota-cache.json', async () => {
    const s4 = createOfflineSandbox({ simulateNetworkError: false });
    await runScriptInVM(path1x4, s4.sandbox);
    assert.ok(s4.getStats().cacheWriteCount >= 1);
    assert.ok(s4.getStats().fileStore['/mock_docs/agy-quota-cache.json']);

    const s2 = createOfflineSandbox({ simulateNetworkError: false, widgetFamily: 'accessoryRectangular' });
    await runScriptInVM(path1x2, s2.sandbox);
    assert.ok(s2.getStats().cacheWriteCount >= 1);
    assert.ok(s2.getStats().fileStore['/mock_docs/agy-quota-cache.json']);
  });

  return results;
}

if (require.main === module) {
  (async () => {
    const res = await runOfflineFallbackTests();
    console.log(`\nResults for ${res.suite}:`);
    console.log(`Passed: ${res.passed}/${res.total}, Failed: ${res.failed}`);
    process.exit(res.failed > 0 ? 1 : 0);
  })();
}

module.exports = { runOfflineFallbackTests };
