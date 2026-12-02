/**
 * test/test_widgets_vm.js
 * High-fidelity Node.js VM sandbox verifying widgets/widget_1x4.js and
 * widgets/widget_1x2.js across v2 multi-pool payloads, v1 legacy payloads,
 * disabled/weekly-exhausted states, lock screen, home screen, and app preview.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

async function runWidgetsVMTests() {
  const results = {
    suite: 'iOS Scriptable Widgets VM Sandbox',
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

  const path1x4 = path.resolve(__dirname, '..', 'widgets', 'widget_1x4.js');
  const path1x2 = path.resolve(__dirname, '..', 'widgets', 'widget_1x2.js');

  const code1x4 = fs.readFileSync(path1x4, 'utf8');
  const code1x2 = fs.readFileSync(path1x2, 'utf8');

  function makeV2Payload() {
    const now = Date.now();
    return {
      schemaVersion: 2,
      status: 'ok',
      updatedAt: new Date(now).toISOString(),
      poolOrder: ['gemini', 'claude'],
      pools: {
        gemini: {
          key: 'gemini',
          shortName: 'Gemini',
          weekly: {
            percent: 12,
            effectivePercent: 12,
            disabled: false,
            resetTime: new Date(now + (5 * 86400 + 19 * 3600) * 1000 + 30000).toISOString(),
          },
          fiveHour: {
            percent: 72,
            effectivePercent: 72,
            disabled: false,
            resetTime: new Date(now + (3 * 3600 + 30 * 60) * 1000 + 30000).toISOString(),
          },
        },
        claude: {
          key: 'claude',
          shortName: 'Claude / GPT',
          weekly: {
            percent: 0,
            effectivePercent: 0,
            disabled: false,
            resetTime: new Date(now + (4 * 86400 + 3600) * 1000 + 30000).toISOString(),
          },
          fiveHour: {
            percent: 100,
            effectivePercent: 0,
            disabled: true,
            disabledReason: 'weekly_exhausted',
            resetTime: new Date(now + (4 * 86400 + 3600) * 1000 + 30000).toISOString(),
          },
        },
      },
      gemini: {
        weekly: { percent: 12, resetTime: new Date(now + (5 * 86400 + 19 * 3600) * 1000 + 30000).toISOString() },
        fiveHour: { percent: 72, resetTime: new Date(now + (3 * 3600 + 30 * 60) * 1000 + 30000).toISOString() },
      },
    };
  }

  function makeV1LegacyPayload() {
    const now = Date.now();
    return {
      gemini: {
        weekly: { percent: 77, resetTime: new Date(now + 18000000).toISOString() },
        fiveHour: { percent: 33, resetTime: new Date(now + 5400000).toISOString() },
      },
    };
  }

  function createComprehensiveSandbox(configOpts, customMocks = {}) {
    const fileStore = { ...(customMocks.files || {}) };
    const widgetHierarchy = {
      padding: null,
      backgroundColor: null,
      backgroundImage: null,
      refreshAfterDate: null,
      children: [],
      presentations: [],
    };

    function createStackNode() {
      const node = {
        type: 'stack',
        alignment: null,
        layout: 'horizontal',
        children: [],
      };
      node.centerAlignContent = () => {
        node.alignment = 'center';
      };
      node.layoutVertically = () => {
        node.layout = 'vertical';
      };
      node.addStack = () => {
        const child = createStackNode();
        node.children.push(child);
        return child;
      };
      node.addImage = (img) => {
        const imgNode = { type: 'image', img, imageSize: null };
        node.children.push(imgNode);
        return imgNode;
      };
      node.addText = (text) => {
        const textNode = {
          type: 'text',
          text,
          font: null,
          textColor: null,
          lineLimit: null,
          minimumScaleFactor: null,
        };
        node.children.push(textNode);
        return textNode;
      };
      node.addSpacer = (sp) => {
        node.children.push({ type: 'spacer', length: sp || null });
      };
      return node;
    }

    const drawCalls = [];

    const sandbox = {
      config: {
        runsInApp: !!configOpts.runsInApp,
        runsInWidget: !!configOpts.runsInWidget,
        widgetFamily: configOpts.widgetFamily || 'medium',
        runsInAccessoryWidget: !!configOpts.runsInAccessoryWidget,
      },
      Color: function (c, a) {
        return { c, a: a !== undefined ? a : 1.0 };
      },
      Font: {
        systemFont: (s) => ({ size: s, bold: false }),
        boldSystemFont: (s) => ({ size: s, bold: true }),
      },
      Size: function (w, h) {
        return { width: w, height: h };
      },
      Rect: function (x, y, w, h) {
        return { x, y, width: w, height: h };
      },
      Point: function (x, y) {
        return { x, y };
      },
      ListWidget: function () {
        const w = {
          setPadding: (t, l, b, r) => {
            widgetHierarchy.padding = { t, l, b, r };
          },
          addStack: () => {
            const stack = createStackNode();
            widgetHierarchy.children.push(stack);
            return stack;
          },
          addSpacer: (sp) => {
            widgetHierarchy.children.push({ type: 'spacer', length: sp || null });
          },
          addText: (text) => {
            const textNode = { type: 'text', text, font: null, textColor: null };
            widgetHierarchy.children.push(textNode);
            return textNode;
          },
          presentMedium: async () => {
            widgetHierarchy.presentations.push('medium');
          },
          presentAccessoryRectangular: async () => {
            widgetHierarchy.presentations.push('accessoryRectangular');
          },
          presentSmall: async () => {
            widgetHierarchy.presentations.push('small');
          },
        };

        Object.defineProperty(w, 'backgroundColor', {
          set: (val) => {
            widgetHierarchy.backgroundColor = val;
          },
          get: () => widgetHierarchy.backgroundColor,
        });
        Object.defineProperty(w, 'backgroundImage', {
          set: (val) => {
            widgetHierarchy.backgroundImage = val;
          },
          get: () => widgetHierarchy.backgroundImage,
        });
        Object.defineProperty(w, 'refreshAfterDate', {
          set: (val) => {
            widgetHierarchy.refreshAfterDate = val;
          },
          get: () => widgetHierarchy.refreshAfterDate,
        });
        return w;
      },
      DrawContext: function () {
        return {
          size: null,
          opaque: false,
          respectScreenScale: true,
          setFillColor: (col) => {
            drawCalls.push({ op: 'setFillColor', col });
          },
          setStrokeColor: (col) => {
            drawCalls.push({ op: 'setStrokeColor', col });
          },
          setLineWidth: (w) => {
            drawCalls.push({ op: 'setLineWidth', w });
          },
          fillRect: (r) => {
            drawCalls.push({ op: 'fillRect', r });
          },
          strokeRect: (r) => {
            drawCalls.push({ op: 'strokeRect', r });
          },
          fillEllipse: (r) => {
            drawCalls.push({ op: 'fillEllipse', r });
          },
          strokeEllipse: (r) => {
            drawCalls.push({ op: 'strokeEllipse', r });
          },
          drawImageInRect: (img, r) => {
            drawCalls.push({ op: 'drawImageInRect', r });
          },
          addPath: (p) => {
            drawCalls.push({ op: 'addPath', p });
          },
          fillPath: () => {
            drawCalls.push({ op: 'fillPath' });
          },
          setFont: (f) => {
            drawCalls.push({ op: 'setFont', f });
          },
          setTextColor: (col) => {
            drawCalls.push({ op: 'setTextColor', col });
          },
          setTextAlignedCenter: () => {},
          drawTextInRect: (t, r) => {
            drawCalls.push({ op: 'drawTextInRect', t, r });
          },
          getImage: () => ({ isMockRenderedImage: true }),
        };
      },
      Path: function () {
        return {
          addRoundedRect: (r, rx, ry) => {
            drawCalls.push({ op: 'addRoundedRect', r, rx, ry });
          },
        };
      },
      FileManager: {
        local: () => ({
          documentsDirectory: () => '/mock_docs',
          joinPath: (...p) => p.join('/'),
          fileExists: (p) => !!fileStore[p],
          readString: (p) => fileStore[p] || null,
          writeString: (p, s) => {
            fileStore[p] = s;
          },
          readImage: (p) => fileStore[p] || { isStoredImage: true },
          writeImage: (p, img) => {
            fileStore[p] = img;
          },
          remove: (p) => {
            delete fileStore[p];
          },
        }),
      },
      Request: function (url) {
        return {
          timeoutInterval: 3,
          loadJSON: async () => customMocks.mockQuotaData || makeV2Payload(),
        };
      },
      Photos: {
        fromLibrary: async () => ({ size: { width: 3840, height: 2160 } }),
      },
      Alert: function () {
        return {
          title: '',
          message: '',
          addAction: () => {},
          addCancelAction: () => {},
          presentAlert: async () => (customMocks.userChoice !== undefined ? customMocks.userChoice : 2),
        };
      },
      Image: { fromData: () => ({ isLogoData: true }) },
      Data: { fromBase64String: () => ({ isRawBytes: true }) },
      Script: {
        setWidget: (w) => {
          widgetHierarchy.installedWidget = w;
        },
        complete: () => {
          widgetHierarchy.completed = true;
        },
      },
      console: { log: () => {}, error: () => {} },
      Date,
      Math,
      Number,
      parseInt,
    };

    sandbox.Color.clear = () => ({ clear: true, c: 'clear', a: 0 });
    sandbox.Color.white = () => ({ white: true, c: '#FFFFFF', a: 1.0 });

    return { sandbox, widgetHierarchy, drawCalls, fileStore };
  }

  async function executeWidgetInVM(code, sandbox) {
    const ctx = vm.createContext(sandbox);
    const wrapped = `(async () => {\n${code}\n})()`;
    const script = new vm.Script(wrapped);
    await script.runInContext(ctx);
  }

  function collectTextNodes(root) {
    const nodes = [];
    function walk(n) {
      if (n.type === 'text') nodes.push(n);
      if (n.children) n.children.forEach(walk);
    }
    root.children.forEach(walk);
    return nodes;
  }

  // --- Widget 1x4 Tests ---

  await testAsync('Widget 1x4 (v2 Dual-Pool): Renders Gemini & Claude/GPT 2x2 matrix with disabled lock state', async () => {
    const { sandbox, widgetHierarchy, drawCalls } = createComprehensiveSandbox(
      { runsInWidget: true, widgetFamily: 'medium' },
      { mockQuotaData: makeV2Payload() }
    );

    await executeWidgetInVM(code1x4, sandbox);

    assert.ok(widgetHierarchy.installedWidget);
    assert.ok(widgetHierarchy.completed);
    assert.deepStrictEqual(widgetHierarchy.padding, { t: 9, l: 14, b: 9, r: 14 });

    const texts = collectTextNodes(widgetHierarchy).map((n) => n.text);
    assert.ok(texts.includes('AntiGravity'));
    assert.ok(texts.includes('Gemini'), 'Must show Gemini pool header');
    assert.ok(texts.includes('Claude'), 'Must show Claude pool header (clean label without GPT)');
    assert.ok(texts.includes('72%'), 'Must show Gemini 5h percentage');
    assert.ok(texts.includes('12%'), 'Must show Gemini weekly percentage');
    assert.ok(texts.includes('5d 19h'), 'Must format multi-day weekly reset cleanly');
    assert.ok(texts.includes('Locked'), 'Disabled 3p-5h bucket must render as Locked instead of 100%');
    assert.ok(texts.includes('Weekly 0%'), 'Disabled 3p-5h countdown must indicate Weekly 0%');

    assert.ok(drawCalls.some((d) => d.op === 'addRoundedRect'), 'Capsules must be drawn');
    assert.ok(drawCalls.some((d) => d.op === 'fillEllipse'), 'Capsule endcaps & pool dots must be drawn');

    const diffMin = (widgetHierarchy.refreshAfterDate.getTime() - Date.now()) / 60000;
    assert.ok(diffMin >= 9 && diffMin <= 11, 'refreshAfterDate must be ~10 minutes ahead');
  });

  await testAsync('Widget 1x4 (v1 Legacy Fallback): Renders classic single-pool layout cleanly', async () => {
    const { sandbox, widgetHierarchy } = createComprehensiveSandbox(
      { runsInWidget: true, widgetFamily: 'medium' },
      { mockQuotaData: makeV1LegacyPayload() }
    );

    await executeWidgetInVM(code1x4, sandbox);

    assert.deepStrictEqual(widgetHierarchy.padding, { t: 14, l: 18, b: 14, r: 18 }, 'Classic single-pool padding');
    const texts = collectTextNodes(widgetHierarchy).map((n) => n.text);
    assert.ok(texts.includes('Weekly'));
    assert.ok(texts.includes('5 hours'));
    assert.ok(texts.includes('77% left'));
    assert.ok(texts.includes('33% left'));
  });

  await testAsync('Widget 1x4 (App Preview): Invokes presentMedium in app mode', async () => {
    const { sandbox, widgetHierarchy } = createComprehensiveSandbox({ runsInApp: true }, { userChoice: 2 });
    await executeWidgetInVM(code1x4, sandbox);
    assert.ok(widgetHierarchy.presentations.includes('medium'));
  });

  // --- Widget 1x2 Tests ---

  await testAsync('Widget 1x2 (v2 Dual 5h Lock Screen): Renders spacious Gemini & Claude rings with weekly header hint', async () => {
    const { sandbox, widgetHierarchy, drawCalls } = createComprehensiveSandbox(
      { runsInWidget: true, widgetFamily: 'accessoryRectangular' },
      { mockQuotaData: makeV2Payload() }
    );

    await executeWidgetInVM(code1x2, sandbox);

    assert.ok(widgetHierarchy.installedWidget);
    assert.deepStrictEqual(widgetHierarchy.padding, { t: 0, l: 0, b: 0, r: 0 });
    assert.ok(widgetHierarchy.backgroundColor.clear);

    const nodes = collectTextNodes(widgetHierarchy);
    const texts = nodes.map((n) => n.text);
    assert.ok(texts.includes('1w 12%·0%'), 'Header must carry compact weekly percentages');
    assert.ok(texts.includes('Gemini'), 'Left title must display full Gemini name');
    assert.ok(texts.includes('72%'), 'Left value must display crisp 72% without cramped suffix');
    assert.ok(texts.includes('Claude'), 'Right title must display clean Claude label');
    assert.ok(texts.includes('Locked'), 'Right value must show Locked for disabled 3p-5h');

    const pctNode = nodes.find((n) => n.text === '72%');
    assert.strictEqual(pctNode.minimumScaleFactor, 0.75);

    assert.ok(drawCalls.some((d) => d.op === 'strokeEllipse'));
    assert.ok(drawCalls.some((d) => d.op === 'drawTextInRect' && d.t === 'G'));
    assert.ok(drawCalls.some((d) => d.op === 'drawTextInRect' && d.t === 'C'));
  });

  await testAsync('Widget 1x2 (v1 Legacy Single Pool Fallback): Falls back to 1w & 5h rings seamlessly', async () => {
    const { sandbox, widgetHierarchy, drawCalls } = createComprehensiveSandbox(
      { runsInWidget: true, widgetFamily: 'accessoryRectangular' },
      { mockQuotaData: makeV1LegacyPayload() }
    );

    await executeWidgetInVM(code1x2, sandbox);
    const texts = collectTextNodes(widgetHierarchy).map((n) => n.text);
    assert.ok(texts.includes('Usage limits'));
    assert.ok(texts.includes('Weekly'));
    assert.ok(texts.includes('5 hours'));
    assert.ok(drawCalls.some((d) => d.op === 'drawTextInRect' && d.t === '1w'));
    assert.ok(drawCalls.some((d) => d.op === 'drawTextInRect' && d.t === '5h'));
  });

  await testAsync('Widget 1x2 (Non-Gemini Single Pool Fallback): Renders real Claude-only payload instead of 100%', async () => {
    const now = Date.now();
    const claudeOnly = {
      schemaVersion: 2,
      pools: {
        claude: {
          key: 'claude',
          shortName: 'Claude',
          weekly: { percent: 25, effectivePercent: 25, resetTime: new Date(now + 86400000).toISOString() },
          fiveHour: { percent: 40, effectivePercent: 40, resetTime: new Date(now + 3600000).toISOString() },
        },
      },
    };
    const { sandbox, widgetHierarchy } = createComprehensiveSandbox(
      { runsInWidget: true, widgetFamily: 'accessoryRectangular' },
      { mockQuotaData: claudeOnly }
    );
    await executeWidgetInVM(code1x2, sandbox);
    const texts = collectTextNodes(widgetHierarchy).map((n) => n.text);
    assert.ok(texts.includes('Claude'), 'Header must identify Claude pool cleanly');
    assert.ok(texts.includes('25%'), 'Must preserve Claude weekly 25%');
    assert.ok(texts.includes('40%'), 'Must preserve Claude 5h 40%');
  });

  await testAsync('Widget 1x4 & 1x2 (Omitted resetTime): Preserves real percentage instead of falsely healing to 100%', async () => {
    const noResetData = {
      schemaVersion: 2,
      pools: {
        gemini: {
          key: 'gemini',
          shortName: 'Gemini',
          weekly: { percent: 35, effectivePercent: 35 },
          fiveHour: { percent: 18, effectivePercent: 18 },
        },
      },
    };
    const r4 = createComprehensiveSandbox(
      { runsInWidget: true, widgetFamily: 'medium' },
      { mockQuotaData: noResetData }
    );
    await executeWidgetInVM(code1x4, r4.sandbox);
    const texts4 = collectTextNodes(r4.widgetHierarchy).map((n) => n.text);
    assert.ok(texts4.includes('35% left'), '1x4 must preserve 35% when resetTime is omitted');
    assert.ok(texts4.includes('18% left'), '1x4 must preserve 18% when resetTime is omitted');

    const r2 = createComprehensiveSandbox(
      { runsInWidget: true, widgetFamily: 'accessoryRectangular' },
      { mockQuotaData: noResetData }
    );
    await executeWidgetInVM(code1x2, r2.sandbox);
    const texts2 = collectTextNodes(r2.widgetHierarchy).map((n) => n.text);
    assert.ok(texts2.includes('35%'), '1x2 must preserve 35% when resetTime is omitted');
    assert.ok(texts2.includes('18%'), '1x2 must preserve 18% when resetTime is omitted');
  });

  await testAsync('Widget 1x2 (Home Small & App Preview): Adapts padding, dark matte, and presentation', async () => {
    const { sandbox, widgetHierarchy } = createComprehensiveSandbox({ runsInWidget: true, widgetFamily: 'small' });
    await executeWidgetInVM(code1x2, sandbox);
    assert.deepStrictEqual(widgetHierarchy.padding, { t: 10, l: 12, b: 10, r: 12 });
    assert.strictEqual(widgetHierarchy.backgroundColor.c, '#16161A');

    const preview = createComprehensiveSandbox({ runsInApp: true });
    await executeWidgetInVM(code1x2, preview.sandbox);
    assert.ok(preview.widgetHierarchy.presentations.includes('accessoryRectangular'));
  });

  return results;
}

if (require.main === module) {
  (async () => {
    const res = await runWidgetsVMTests();
    console.log(`\nResults for ${res.suite}:`);
    console.log(`Passed: ${res.passed}/${res.total}, Failed: ${res.failed}`);
    process.exit(res.failed > 0 ? 1 : 0);
  })();
}

module.exports = { runWidgetsVMTests };
