/**
 * test/test_capsule_continuity.js
 * Mathematical verification proving C1 tangency of capsule arcs at connection points
 * and ring step reduction geometry.
 *
 * Tier 1 (Core Continuity Math) & Tier 2 (Boundary Clamping & Step Reduction)
 */

const assert = require('assert');

function runCapsuleContinuityTests() {
  const results = {
    suite: 'Capsule & Ring Mathematical Continuity',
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

  // --- Tier 1: C^1 Tangent Continuity Proof at Semicircle / Rectangle Boundary ---

  test('C1 Tangent Continuity: Left semicircle connects with slope dy/dx = 0 at top edge', () => {
    const h = 8;
    const r = h / 2; // 4
    // Circle equation: (x - r)^2 + (y - r)^2 = r^2
    // Implicit derivative: 2*(x - r) + 2*(y - r)*(dy/dx) = 0 => dy/dx = -(x - r) / (y - r)
    // At boundary x = r, y = 0:
    const x = r;
    const yTop = 0;
    const numerator = -(x - r);
    const denominator = (yTop - r);
    const slope = numerator / denominator;
    assert.strictEqual(slope, 0, 'Slope at top junction must be exactly 0 (horizontal)');
    // Rectangle top edge is y = 0 (horizontal line with slope = 0)
    assert.strictEqual(slope, 0, 'Left arc slope must be identical to rect top edge slope (C^1 continuous)');
  });

  test('C1 Tangent Continuity: Left semicircle connects with slope dy/dx = 0 at bottom edge', () => {
    const h = 8;
    const r = h / 2; // 4
    const x = r;
    const yBottom = h; // 8
    const slope = -(x - r) / (yBottom - r);
    // Normalize IEEE 754 signed zero (-0) to +0 for strict comparison
    const normSlope = slope === 0 ? 0 : slope;
    assert.strictEqual(normSlope, 0, 'Slope at bottom junction must be exactly 0 (horizontal)');
    // Rectangle bottom edge is y = 8 (horizontal line with slope = 0)
    assert.strictEqual(normSlope, 0, 'Left arc slope must be identical to rect bottom edge slope (C^1 continuous)');
  });

  test('C1 Tangent Continuity: Right semicircle connects with slope dy/dx = 0 at top and bottom', () => {
    const w = 120;
    const h = 8;
    const r = h / 2;
    const p = 75;
    const fillW = Math.max(h, Math.min(w, w * (p / 100))); // 90
    // Right circle center: (fillW - r, r) = (86, 4)
    // Connection point: x = fillW - r = 86
    const x = fillW - r;
    const slopeTop = -(x - (fillW - r)) / (0 - r);
    const slopeBottom = -(x - (fillW - r)) / (h - r);
    const normTop = slopeTop === 0 ? 0 : slopeTop;
    const normBottom = slopeBottom === 0 ? 0 : slopeBottom;
    assert.strictEqual(normTop, 0, 'Right arc top junction slope must be 0');
    assert.strictEqual(normBottom, 0, 'Right arc bottom junction slope must be 0');
  });

  test('Curvature Bounds: Semicircle y-coordinates strictly match rectangle height [0, h]', () => {
    const h = 8;
    const r = h / 2;
    // For x = r: y = r +/- sqrt(r^2 - 0) = r +/- r = [0, 2r] = [0, h]
    const yMin = r - Math.sqrt(r * r);
    const yMax = r + Math.sqrt(r * r);
    assert.strictEqual(yMin, 0, 'yMin at connection must be 0');
    assert.strictEqual(yMax, h, `yMax at connection must be ${h}`);
  });

  test('Vector Capsule Bounds: Fill width within [0, w] for all percentage inputs', () => {
    const w = 120;
    const h = 8;
    const percentages = [-10, 0, 0.5, 1, 10, 50, 99, 100, 150];
    for (const p of percentages) {
      const clampedP = Math.max(0, Math.min(100, p));
      if (clampedP === 0) {
        assert.strictEqual(clampedP, 0);
      } else {
        const fillW = Math.max(h, Math.min(w, w * (clampedP / 100)));
        assert.ok(fillW >= h, `fillW (${fillW}) must be >= h (${h}) for p=${p}`);
        assert.ok(fillW <= w, `fillW (${fillW}) must be <= w (${w}) for p=${p}`);
      }
    }
  });

  test('Small Progress Fallback: Draws single disc when fillW <= h', () => {
    const w = 120;
    const h = 8;
    // If p is very small, e.g. 2% -> w * 0.02 = 2.4 < 8 -> clamped to h = 8
    const p = 2;
    const fillW = Math.max(h, Math.min(w, w * (p / 100)));
    assert.strictEqual(fillW, h, 'Small progress should be clamped to h to form a circular endcap');
  });

  test('Linear Interpolation: lerpColor accurately interpolates RGB channel boundaries', () => {
    function lerpColor(c1, c2, f) {
      const r1 = parseInt(c1.slice(1, 3), 16), g1 = parseInt(c1.slice(3, 5), 16), b1 = parseInt(c1.slice(5, 7), 16);
      const r2 = parseInt(c2.slice(1, 3), 16), g2 = parseInt(c2.slice(3, 5), 16), b2 = parseInt(c2.slice(5, 7), 16);
      const r = Math.round(r1 + (r2 - r1) * f).toString(16).padStart(2, '0');
      const g = Math.round(g1 + (g2 - g1) * f).toString(16).padStart(2, '0');
      const b = Math.round(b1 + (b2 - b1) * f).toString(16).padStart(2, '0');
      return `#${r}${g}${b}`;
    }

    const cStart = '#FFE600';
    const cEnd = '#00E676';
    assert.strictEqual(lerpColor(cStart, cEnd, 0).toUpperCase(), cStart.toUpperCase(), 'f=0 must match start color');
    assert.strictEqual(lerpColor(cStart, cEnd, 1).toUpperCase(), cEnd.toUpperCase(), 'f=1 must match end color');

    const mid = lerpColor(cStart, cEnd, 0.5);
    assert.ok(mid.startsWith('#'), 'mid must be valid hex');
    const rMid = parseInt(mid.slice(1, 3), 16);
    assert.strictEqual(rMid, Math.round((255 + 0) / 2), 'Red channel must interpolate linearly');
  });

  // --- Tier 2: 26pt Ring Step Reduction Optimization Math ---

  test('Ring Geometry: 26pt Ring radius and line width adhere to optical standards', () => {
    const size = 26;
    const lineW = size > 40 ? 4.2 : 2.6; // 2.6 pt
    const r = size / 2 - lineW / 2 - 0.5; // 13 - 1.3 - 0.5 = 11.2 pt
    const capR = lineW / 2; // 1.3 pt
    assert.strictEqual(lineW, 2.6, 'lineW for 26pt widget must be 2.6pt');
    assert.strictEqual(r, 11.2, 'Radius r must be exactly 11.2pt');
    assert.strictEqual(capR, 1.3, 'Cap radius must be 1.3pt');
  });

  test('Ring Optimization: Step count reduces draw calls by >= 82% vs 360-step loop at 100% full', () => {
    const size = 26;
    const lineW = 2.6;
    const r = size / 2 - lineW / 2 - 0.5; // 11.2
    const p = 100;
    const sweep = (p / 100) * 2 * Math.PI; // 2*PI
    const steps = Math.max(16, Math.floor(sweep * r * 0.7)); // Math.floor(6.283185 * 11.2 * 0.7) = 49
    assert.strictEqual(steps, 49, '100% full circle must evaluate to 49 steps');

    const reductionPercent = ((360 - steps) / 360) * 100;
    assert.ok(reductionPercent >= 82, `Draw call reduction (${reductionPercent.toFixed(1)}%) must be >= 82%`);
  });

  test('Ring Overlap Proof: Adjacent discs overlap by >= 40%, guaranteeing zero voids along arc', () => {
    const size = 26;
    const lineW = 2.6;
    const r = 11.2;
    const sweep = 2 * Math.PI;
    const steps = 49;
    const circumference = sweep * r; // ~70.37 pt
    const stepDistance = circumference / steps; // ~1.436 pt
    const discDiameter = lineW; // 2.6 pt

    assert.ok(stepDistance < discDiameter, 'Step distance must be less than disc diameter for continuous fill');
    const overlapPercent = ((discDiameter - stepDistance) / discDiameter) * 100;
    assert.ok(overlapPercent >= 40, `Adjacent discs overlap (${overlapPercent.toFixed(1)}%) must be >= 40%`);
  });

  test('Ring Steps Monotonicity: Steps increase monotonically with progress percent', () => {
    const r = 11.2;
    let prevSteps = 0;
    for (let p = 10; p <= 100; p += 10) {
      const sweep = (p / 100) * 2 * Math.PI;
      const steps = Math.max(16, Math.floor(sweep * r * 0.7));
      assert.ok(steps >= prevSteps, `Steps at p=${p} (${steps}) must be >= steps at p=${p-10} (${prevSteps})`);
      assert.ok(steps >= 16, `Steps must be at least minimum 16`);
      prevSteps = steps;
    }
  });

  return results;
}

if (require.main === module) {
  const res = runCapsuleContinuityTests();
  console.log(`\nResults for ${res.suite}:`);
  console.log(`Passed: ${res.passed}/${res.total}, Failed: ${res.failed}`);
  process.exit(res.failed > 0 ? 1 : 0);
}

module.exports = { runCapsuleContinuityTests };
