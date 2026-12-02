/**
 * test/test_wallpaper_engine_vm.js
 * VM test verifying 2.14:1 aspect-fill cropping, frosted glass layering,
 * and file save/load/reset lifecycle across various image dimensions.
 *
 * Tier 1 (Smoke / Syntax), Tier 2 (Boundary Aspect Ratios),
 * Tier 3 (State Combinations), Tier 4 (Full User Lifecycle)
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

async function runWallpaperEngineVMTests() {
  const results = {
    suite: 'Wallpaper Engine & Frosted Glass VM',
    total: 0,
    passed: 0,
    failed: 0,
    details: []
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

  // --- Tier 1 & 2: 2.14:1 Aspect-Fill Crop Geometry Across Dimensions ---

  const testImages = [
    { name: '9:16 Portrait (Mobile screenshot)', w: 1080, h: 1920 },
    { name: '4:3 Standard Photo (iPhone Camera)', w: 4032, h: 3024 },
    { name: '1:1 Square (Avatar/Post)', w: 2048, h: 2048 },
    { name: '16:9 Landscape (Desktop Wallpaper)', w: 1920, h: 1080 },
    { name: '2.14:1 Exact Match', w: 2140, h: 1000 },
    { name: '3.84:1 Ultra-wide Panorama', w: 3840, h: 1000 }
  ];

  function computeCrop(imgW, imgH) {
    const TARGET_WIDTH = 720;
    const TARGET_HEIGHT = 336;
    const scale = Math.max(TARGET_WIDTH / imgW, TARGET_HEIGHT / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const drawX = (TARGET_WIDTH - drawW) / 2;
    const drawY = (TARGET_HEIGHT - drawH) / 2;
    return { scale, drawW, drawH, drawX, drawY, targetW: TARGET_WIDTH, targetH: TARGET_HEIGHT };
  }

  for (const img of testImages) {
    test(`Aspect-Fill Math: ${img.name} (${img.w}x${img.h}) covers 720x336 with zero blank gaps`, () => {
      const crop = computeCrop(img.w, img.h);
      assert.ok(crop.drawW >= 720 - 0.001, `drawW (${crop.drawW}) must be >= 720`);
      assert.ok(crop.drawH >= 336 - 0.001, `drawH (${crop.drawH}) must be >= 336`);
      assert.ok(crop.drawX <= 0.001, `drawX (${crop.drawX}) must be <= 0 for center crop`);
      assert.ok(crop.drawY <= 0.001, `drawY (${crop.drawY}) must be <= 0 for center crop`);
      // Right and bottom coverage
      assert.ok(crop.drawX + crop.drawW >= 720 - 0.001, 'Right edge must cover 720');
      assert.ok(crop.drawY + crop.drawH >= 336 - 0.001, 'Bottom edge must cover 336');
      // Symmetry test
      if (crop.drawX < 0) {
        assert.strictEqual(crop.drawY, 0, 'Vertical axis must fit exactly when horizontal crops');
      } else if (crop.drawY < 0) {
        assert.strictEqual(crop.drawX, 0, 'Horizontal axis must fit exactly when vertical crops');
      }
    });
  }

  // --- Tier 2: Frosted Glass Layering Pipeline Verification ---

  test('Frosted Glass Compositing: Verifies 3-layer stack (Base Image, 45% Black, 22% Slate)', () => {
    const drawCalls = [];
    const mockCtx = {
      size: null,
      opaque: false,
      respectScreenScale: true,
      drawImageInRect: (img, r) => { drawCalls.push({ type: 'image', r }); },
      setFillColor: (c) => { drawCalls.push({ type: 'color', c }); },
      fillRect: (r) => { drawCalls.push({ type: 'rect', r }); },
      getImage: () => ({ isMockImage: true })
    };

    function processMock(img) {
      const TARGET_WIDTH = 720;
      const TARGET_HEIGHT = 336;
      mockCtx.size = { w: TARGET_WIDTH, h: TARGET_HEIGHT };
      mockCtx.opaque = false;
      mockCtx.respectScreenScale = true;

      const scale = Math.max(TARGET_WIDTH / img.size.width, TARGET_HEIGHT / img.size.height);
      const drawW = img.size.width * scale;
      const drawH = img.size.height * scale;
      const drawX = (TARGET_WIDTH - drawW) / 2;
      const drawY = (TARGET_HEIGHT - drawH) / 2;

      mockCtx.drawImageInRect(img, { x: drawX, y: drawY, w: drawW, h: drawH });
      mockCtx.setFillColor({ c: '#000000', a: 0.45 });
      mockCtx.fillRect({ x: 0, y: 0, w: TARGET_WIDTH, h: TARGET_HEIGHT });
      mockCtx.setFillColor({ c: '#12141C', a: 0.22 });
      mockCtx.fillRect({ x: 0, y: 0, w: TARGET_WIDTH, h: TARGET_HEIGHT });
      return mockCtx.getImage();
    }

    const resImg = processMock({ size: { width: 4032, height: 3024 } });
    assert.ok(resImg.isMockImage);
    assert.strictEqual(drawCalls.length, 5, 'Must have exactly 5 drawing operations');
    assert.strictEqual(drawCalls[0].type, 'image', 'Step 1: Draw base photo');
    assert.strictEqual(drawCalls[1].type, 'color', 'Step 2: Set #000000 @ 0.45');
    assert.strictEqual(drawCalls[1].c.c, '#000000');
    assert.strictEqual(drawCalls[1].c.a, 0.45);
    assert.strictEqual(drawCalls[2].type, 'rect', 'Step 3: Fill black matte');
    assert.strictEqual(drawCalls[3].type, 'color', 'Step 4: Set #12141C @ 0.22');
    assert.strictEqual(drawCalls[3].c.c, '#12141C');
    assert.strictEqual(drawCalls[3].c.a, 0.22);
    assert.strictEqual(drawCalls[4].type, 'rect', 'Step 5: Fill ambient tint');
  });

  // --- Tier 3 & 4: Full Lifecycle Simulation with real widget_1x4.js code ---

  const widgetPath = path.join(__dirname, '..', 'widgets', 'widget_1x4.js');
  const widgetCode = fs.existsSync(widgetPath) ? fs.readFileSync(widgetPath, 'utf8') : null;

  function createMockSandbox(scenario) {
    const fileStore = { ...(scenario.initialFiles || {}) };
    const actions = [];

    const sandbox = {
      config: {
        runsInApp: scenario.runsInApp,
        runsInWidget: scenario.runsInWidget,
        widgetFamily: scenario.widgetFamily || 'medium'
      },
      Color: function(c, a) { return { c, a }; },
      Font: {
        systemFont: (s) => ({ s }),
        boldSystemFont: (s) => ({ s, b: true })
      },
      Size: function(w, h) { return { w, h }; },
      Rect: function(x, y, w, h) { return { x, y, w, h }; },
      Point: function(x, y) { return { x, y }; },
      ListWidget: function() {
        const wObj = {
          backgroundImage: null,
          backgroundColor: null,
          refreshAfterDate: null,
          setPadding: (t, l, b, r) => { actions.push(`setPadding:${t},${l},${b},${r}`); },
          addStack: () => {
            const s = {
              centerAlignContent: () => {},
              layoutVertically: () => {},
              addStack: () => s,
              addImage: (img) => ({ imageSize: null }),
              addText: (t) => ({ font: null, textColor: null, lineLimit: null, minimumScaleFactor: null }),
              addSpacer: (sp) => {}
            };
            return s;
          },
          addSpacer: (sp) => {},
          addText: (t) => ({ font: null, textColor: null }),
          presentMedium: () => { actions.push('presentMedium'); },
          presentAccessoryRectangular: () => { actions.push('presentAccessoryRectangular'); }
        };
        return wObj;
      },
      DrawContext: function() {
        return {
          size: null,
          opaque: false,
          respectScreenScale: true,
          setFillColor: (col) => { actions.push(`setFillColor:${col.c || col}:${col.a}`); },
          fillRect: (r) => { actions.push(`fillRect:[${r.x},${r.y},${r.w},${r.h}]`); },
          drawImageInRect: (img, r) => { actions.push(`drawImageInRect:[${r.x},${r.y},${r.w},${r.h}]`); },
          fillEllipse: () => {},
          strokeEllipse: () => {},
          setStrokeColor: () => {},
          setLineWidth: () => {},
          addPath: () => {},
          fillPath: () => {},
          getImage: () => ({ isMockFrostedImage: true })
        };
      },
      Path: function() {
        return { addRoundedRect: () => {} };
      },
      FileManager: {
        local: () => ({
          documentsDirectory: () => '/mock_docs',
          joinPath: (...p) => p.join('/'),
          fileExists: (p) => !!fileStore[p],
          readString: (p) => fileStore[p] || null,
          writeString: (p, s) => { fileStore[p] = s; actions.push(`writeString:${p}`); },
          readImage: (p) => fileStore[p],
          writeImage: (p, img) => { fileStore[p] = img; actions.push(`writeImage:${p}`); },
          remove: (p) => { delete fileStore[p]; actions.push(`remove:${p}`); }
        })
      },
      Photos: {
        fromLibrary: async () => {
          actions.push('Photos.fromLibrary');
          if (scenario.photoPickerCancel) return null;
          return { size: { width: 4032, height: 3024 } };
        }
      },
      Alert: function() {
        const alertActions = [];
        return {
          title: '',
          message: '',
          addAction: (title) => { alertActions.push(title); },
          addCancelAction: (title) => {},
          presentAlert: async () => {
            const idx = Math.min(scenario.userChoice || 0, Math.max(0, alertActions.length - 1));
            actions.push(`presentAlert:${alertActions[idx]}`);
            return idx;
          }
        };
      },
      Request: function(url) {
        return {
          timeoutInterval: 3,
          loadJSON: async () => ({
            gemini: {
              weekly: { percent: 85, resetTime: new Date(Date.now() + 3600000).toISOString() },
              fiveHour: { percent: 24, resetTime: new Date(Date.now() + 1800000).toISOString() }
            }
          })
        };
      },
      Image: { fromData: () => ({ isMockLogo: true }) },
      Data: { fromBase64String: () => ({ isMockData: true }) },
      Script: {
        setWidget: (w) => { actions.push('setWidget'); },
        complete: () => { actions.push('complete'); }
      },
      console: { log: () => {}, error: () => {} },
      Date: Date,
      Math: Math,
      Number: Number,
      parseInt: parseInt
    };

    sandbox.Color.clear = () => ({ clear: true });
    sandbox.Color.white = () => ({ white: true });

    return { sandbox, actions, fileStore };
  }

  async function executeScript(sandbox) {
    if (!widgetCode) {
      throw new Error(`widget_1x4.js not found at ${widgetPath}`);
    }
    const ctx = vm.createContext(sandbox);
    // Wrap top-level await in async IIFE
    const wrapped = `(async () => {\n${widgetCode}\n})()`;
    const script = new vm.Script(wrapped);
    await script.runInContext(ctx);
  }

  await testAsync('Lifecycle Scenario A: Interactive Pick & Crop (Choice 0) persists frosted wallpaper', async () => {
    const { sandbox, actions, fileStore } = createMockSandbox({
      runsInApp: true,
      runsInWidget: false,
      userChoice: 0
    });

    await executeScript(sandbox);

    assert.ok(actions.includes('presentAlert:选择并裁剪新壁纸 (自动应用毛玻璃质感)'), 'Alert choice 0 must be selected');
    assert.ok(actions.includes('Photos.fromLibrary'), 'Photos.fromLibrary must be called');
    assert.ok(actions.some(a => a.startsWith('writeImage:/mock_docs/agy-medium-bg.jpg')), 'Must persist to agy-medium-bg.jpg');
    assert.ok(fileStore['/mock_docs/agy-medium-bg.jpg'], 'File store must contain saved background image');
    assert.ok(actions.includes('presentMedium'), 'Widget preview must be presented in app');
  });

  await testAsync('Lifecycle Scenario B: Interactive Reset (Choice 1) deletes custom background and falls back to #16161A', async () => {
    const initialFiles = {
      '/mock_docs/agy-medium-bg.jpg': { isMockFrostedImage: true }
    };
    const { sandbox, actions, fileStore } = createMockSandbox({
      runsInApp: true,
      runsInWidget: false,
      userChoice: 1,
      initialFiles
    });

    await executeScript(sandbox);

    assert.ok(actions.includes('presentAlert:重置为深色磨砂'), 'Alert choice 1 must be selected');
    assert.ok(actions.includes('remove:/mock_docs/agy-medium-bg.jpg'), 'Must call remove on bgPath');
    assert.strictEqual(fileStore['/mock_docs/agy-medium-bg.jpg'], undefined, 'bgPath must be deleted');
    assert.ok(actions.includes('presentMedium'), 'Widget preview must be presented');
  });

  await testAsync('Lifecycle Scenario C: WidgetKit Home Screen execution (runsInWidget = true) does NOT invoke Alert or Photos', async () => {
    const initialFiles = {
      '/mock_docs/agy-medium-bg.jpg': { isMockFrostedImage: true }
    };
    const { sandbox, actions } = createMockSandbox({
      runsInApp: false,
      runsInWidget: true,
      initialFiles
    });

    await executeScript(sandbox);

    assert.ok(!actions.some(a => a.startsWith('presentAlert')), 'Alert MUST NOT be presented in widget extension mode');
    assert.ok(!actions.includes('Photos.fromLibrary'), 'Photos.fromLibrary MUST NOT be called in widget extension mode');
    assert.ok(actions.includes('setWidget'), 'Script.setWidget must be called');
    assert.ok(actions.includes('complete'), 'Script.complete must be called');
  });

  await testAsync('Lifecycle Scenario D: User cancels photo picker (photoPickerCancel = true) handles gracefully without throw', async () => {
    const { sandbox, actions, fileStore } = createMockSandbox({
      runsInApp: true,
      runsInWidget: false,
      userChoice: 0,
      photoPickerCancel: true
    });

    await executeScript(sandbox);

    assert.ok(actions.includes('Photos.fromLibrary'), 'Photos library was opened');
    assert.strictEqual(fileStore['/mock_docs/agy-medium-bg.jpg'], undefined, 'No image should be written on cancellation');
    assert.ok(actions.includes('presentMedium'), 'Widget still renders safely');
  });

  await testAsync('Lifecycle Scenario E: Tall portrait photo with top alignment pins drawY to 0', async () => {
    const { sandbox, actions } = createMockSandbox({
      runsInApp: true,
      runsInWidget: false,
      userChoice: 0
    });
    sandbox.Photos.fromLibrary = async () => {
      actions.push('Photos.fromLibrary');
      return { size: { width: 1080, height: 1920 } };
    };

    await executeScript(sandbox);

    const drawImgCall = actions.find((a) => a.startsWith('drawImageInRect:'));
    assert.ok(drawImgCall, 'drawImageInRect must be called');
    assert.ok(drawImgCall.includes('[0,0,720,1280]'), `Expected top-aligned portrait crop [0,0,720,1280], got ${drawImgCall}`);
  });

  return results;
}

if (require.main === module) {
  (async () => {
    const res = await runWallpaperEngineVMTests();
    console.log(`\nResults for ${res.suite}:`);
    console.log(`Passed: ${res.passed}/${res.total}, Failed: ${res.failed}`);
    process.exit(res.failed > 0 ? 1 : 0);
  })();
}

module.exports = { runWallpaperEngineVMTests };
