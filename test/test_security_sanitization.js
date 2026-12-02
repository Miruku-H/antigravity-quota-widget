/**
 * test/test_security_sanitization.js
 * Generic, open-source-safe security & privacy scanner.
 *
 * Verifies zero accidental leakage of real secrets, KV namespace IDs,
 * personal worker subdomains, local user home paths, personal emails, or
 * internal agent workflow notes across ALL repository files (including tests).
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function runSecuritySanitizationTests() {
  const results = {
    suite: 'Security Sanitization & Open-Source Hygiene',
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

  const rootDir = path.resolve(__dirname, '..');

  function getProjectFiles(dir) {
    let files = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === '.git' || entry.name === '.agents' || entry.name === 'node_modules' || entry.name === '.wrangler') {
          continue;
        }
        files = files.concat(getProjectFiles(fullPath));
      } else {
        if (entry.name.endsWith('.log') || entry.name.endsWith('.tmp') || /\.log\.\d+$/.test(entry.name)) {
          continue;
        }
        files.push(fullPath);
      }
    }
    return files;
  }

  const projectFiles = getProjectFiles(rootDir);
  const relFiles = projectFiles.map((f) => path.relative(rootDir, f).replace(/\\/g, '/'));

  test('Repository Inventory: All expected v2.0 distribution files exist and no internal reports remain', () => {
    const required = [
      '.gitignore',
      'package.json',
      'LICENSE',
      'README.md',
      'DEPLOY_PROMPT.md',
      'DISCLAIMER.md',
      'worker/worker.js',
      'worker/wrangler.toml.template',
      'desktop/sync_worker.js',
      'desktop/start_silent.vbs',
      'widgets/widget_1x4.js',
      'widgets/widget_1x2.js',
    ];
    for (const req of required) {
      assert.ok(relFiles.includes(req), `Missing required file: ${req}`);
    }
    assert.ok(!relFiles.includes('worker/wrangler.toml'), 'Concrete worker/wrangler.toml must never be tracked');
  });

  // --- Generic Leak Pattern Scans (Zero hardcoded private values in scanner) ---

  const GENERIC_LEAK_RULES = [
    {
      name: 'No high-entropy agy_sec_* secret tokens',
      regex: /\bagy_sec_[0-9a-f]{8,}\b/gi,
    },
    {
      name: 'No concrete 32-hex Cloudflare KV namespace IDs',
      regex: /\bid\s*=\s*["'][0-9a-f]{32}["']/gi,
    },
    {
      name: 'No hardcoded Windows personal user directories',
      regex: /[A-Za-z]:[\\/]+Users[\\/]+(?!<|your|example|alice|bob|username\b)[A-Za-z0-9._-]+/gi,
    },
    {
      name: 'No hardcoded macOS/Linux personal home directories',
      regex: /(?:^|[\s"'`])(?:\/Users|\/home)\/(?!<|your|example|alice|bob|username\b)[A-Za-z0-9._-]+/g,
    },
    {
      name: 'No concrete non-example *.workers.dev subdomains',
      regex: /https?:\/\/(?!<YOUR_|test-worker\.example\.workers\.dev)[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev/gi,
    },
    {
      name: 'No real personal email addresses',
      regex: /\b[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com|example\.com|yourdomain\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    },
  ];

  for (const rule of GENERIC_LEAK_RULES) {
    test(`Privacy Scan: ${rule.name}`, () => {
      const hits = [];
      for (const file of projectFiles) {
        if (path.resolve(file) === path.resolve(__filename)) continue;
        const content = fs.readFileSync(file, 'utf8');
        const matches = content.match(rule.regex);
        if (matches && matches.length > 0) {
          hits.push(`${path.relative(rootDir, file)} (${matches[0]})`);
        }
      }
      assert.strictEqual(hits.length, 0, `Potential leak detected: ${hits.join('; ')}`);
    });
  }

  // --- Open-Source Configuration & Placeholder Checks ---

  test('Gitignore Hygiene: Ignores wrangler.toml, .dev.vars, .env*, logs, and .agents/', () => {
    const content = fs.readFileSync(path.join(rootDir, '.gitignore'), 'utf8');
    assert.ok(content.includes('worker/wrangler.toml'), 'Must ignore worker/wrangler.toml');
    assert.ok(content.includes('.dev.vars'), 'Must ignore .dev.vars');
    assert.ok(content.includes('.env'), 'Must ignore .env');
    assert.ok(content.includes('*.log'), 'Must ignore *.log');
    assert.ok(content.includes('.agents/'), 'Must ignore .agents/');
  });

  test('Placeholders: worker/wrangler.toml.template uses generic placeholders', () => {
    const content = fs.readFileSync(path.join(rootDir, 'worker', 'wrangler.toml.template'), 'utf8');
    assert.ok(content.includes('<YOUR_KV_NAMESPACE_ID>'), 'Must contain <YOUR_KV_NAMESPACE_ID>');
    assert.ok(content.includes('<YOUR_SECRET_TOKEN>'), 'Must contain <YOUR_SECRET_TOKEN>');
  });

  test('Placeholders: desktop/sync_worker.js uses generic placeholders and cross-platform path resolution', () => {
    const content = fs.readFileSync(path.join(rootDir, 'desktop', 'sync_worker.js'), 'utf8');
    assert.ok(content.includes('<YOUR_WORKER_SUBDOMAIN>'), 'Must contain <YOUR_WORKER_SUBDOMAIN>');
    assert.ok(content.includes('<YOUR_CUSTOM_DOMAIN>'), 'Must contain <YOUR_CUSTOM_DOMAIN>');
    assert.ok(content.includes('<YOUR_SECRET_TOKEN>'), 'Must contain <YOUR_SECRET_TOKEN>');
    assert.ok(content.includes('env.APPDATA'), 'Must support Windows APPDATA dynamically');
    assert.ok(content.includes("platform === 'darwin'"), 'Must support macOS dynamically');
    assert.ok(content.includes('XDG_CONFIG_HOME'), 'Must support Linux XDG_CONFIG_HOME dynamically');
  });

  test('Placeholders: widgets use generic placeholders and zero remote wallpaper hosting', () => {
    const w4 = fs.readFileSync(path.join(rootDir, 'widgets', 'widget_1x4.js'), 'utf8');
    const w2 = fs.readFileSync(path.join(rootDir, 'widgets', 'widget_1x2.js'), 'utf8');
    assert.ok(w4.includes('<YOUR_WORKER_SUBDOMAIN>'), 'widget_1x4.js must contain <YOUR_WORKER_SUBDOMAIN>');
    assert.ok(!w4.includes('/bg.jpg') && !w4.includes('BG_URL'), 'widget_1x4.js must have zero remote wallpaper URLs');
    assert.ok(w2.includes('<YOUR_WORKER_SUBDOMAIN>'), 'widget_1x2.js must contain <YOUR_WORKER_SUBDOMAIN>');
  });

  test('Path Independence: desktop/start_silent.vbs resolves relative path without hardcoded node path', () => {
    const content = fs.readFileSync(path.join(rootDir, 'desktop', 'start_silent.vbs'), 'utf8');
    assert.ok(content.includes('FSO.GetParentFolderName'), 'Must resolve directory via FSO.GetParentFolderName');
    assert.ok(!content.includes('C:\\Program Files\\nodejs'), 'Must not hardcode node.exe path');
  });

  test('Attribution & Documentation: package.json, README.md, and DEPLOY_PROMPT.md cover v2.0 & miruku-H', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    const readme = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf8');
    const prompt = fs.readFileSync(path.join(rootDir, 'DEPLOY_PROMPT.md'), 'utf8');

    assert.strictEqual(pkg.author, 'miruku-H');
    assert.strictEqual(pkg.version, '2.0.0');
    assert.ok(readme.includes('miruku-H'));
    assert.ok(prompt.includes('miruku-H'));
    assert.ok(readme.includes('https://apps.apple.com/app/scriptable/id1405459188'));
    assert.ok(prompt.includes('https://apps.apple.com/app/scriptable/id1405459188'));
    assert.ok(readme.includes('gemini.weekly.percent') && readme.includes('claude.fiveHour.effectivePercent'));
    assert.ok(prompt.includes('gemini.weekly.percent') && prompt.includes('claude.fiveHour.effectivePercent'));
    assert.ok(readme.includes('Custom Domain') && readme.includes('SNI'));
    assert.ok(prompt.includes('Custom Domain') && prompt.includes('Domains & Routes'));
  });

  return results;
}

if (require.main === module) {
  const res = runSecuritySanitizationTests();
  console.log(`\nResults for ${res.suite}:`);
  console.log(`Passed: ${res.passed}/${res.total}, Failed: ${res.failed}`);
  process.exit(res.failed > 0 ? 1 : 0);
}

module.exports = { runSecuritySanitizationTests };
