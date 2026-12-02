/**
 * test/runner.js
 * Master E2E Test Suite Runner for AntiGravity Quota Monitor Ecosystem.
 *
 * Runs all test suites in sequence:
 * 1. test/test_capsule_continuity.js
 * 2. test/test_wallpaper_engine_vm.js
 * 3. test/test_offline_fallback.js
 * 4. test/test_security_sanitization.js
 * 5. test/test_worker_desktop.js
 * 6. test/test_widgets_vm.js
 *
 * Validates coverage across Tiers 1-4 and exits with code 0 on success.
 */

const { runCapsuleContinuityTests } = require('./test_capsule_continuity');
const { runWallpaperEngineVMTests } = require('./test_wallpaper_engine_vm');
const { runOfflineFallbackTests } = require('./test_offline_fallback');
const { runSecuritySanitizationTests } = require('./test_security_sanitization');
const { runWorkerDesktopTests } = require('./test_worker_desktop');
const { runWidgetsVMTests } = require('./test_widgets_vm');

async function main() {
  const startTime = Date.now();

  console.log('================================================================================');
  console.log('   AntiGravity Quota Monitor Ecosystem - Master E2E Test Runner');
  console.log('================================================================================\n');

  const suiteRunners = [
    { name: 'Capsule & Ring Continuity', run: async () => runCapsuleContinuityTests() },
    { name: 'Wallpaper Engine VM', run: async () => await runWallpaperEngineVMTests() },
    { name: 'Offline Fallback & Deduction', run: async () => await runOfflineFallbackTests() },
    { name: 'Security Sanitization Scan', run: async () => runSecuritySanitizationTests() },
    { name: 'Worker & Desktop Integration', run: async () => await runWorkerDesktopTests() },
    { name: 'Widgets VM Sandbox', run: async () => await runWidgetsVMTests() }
  ];

  const suiteResults = [];
  let grandTotal = 0;
  let grandPassed = 0;
  let grandFailed = 0;

  for (const suite of suiteRunners) {
    const sStart = Date.now();
    process.stdout.write(`[RUNNING] ${suite.name} ... `);
    try {
      const res = await suite.run();
      const sDuration = Date.now() - sStart;
      suiteResults.push({ ...res, duration: sDuration });
      grandTotal += res.total;
      grandPassed += res.passed;
      grandFailed += res.failed;

      if (res.failed === 0) {
        console.log(`\x1b[32mPASS\x1b[0m (${res.passed}/${res.total} assertions, ${sDuration}ms)`);
      } else {
        console.log(`\x1b[31mFAIL\x1b[0m (${res.failed} failures, ${sDuration}ms)`);
      }
    } catch (err) {
      const sDuration = Date.now() - sStart;
      console.log(`\x1b[31mERROR\x1b[0m (${err.message})`);
      suiteResults.push({
        suite: suite.name,
        total: 1,
        passed: 0,
        failed: 1,
        duration: sDuration,
        details: [{ name: suite.name, status: 'ERROR', error: err.message }]
      });
      grandTotal += 1;
      grandFailed += 1;
    }
  }

  const elapsed = Date.now() - startTime;

  console.log('\n================================================================================');
  console.log('   Test Suite Execution Summary');
  console.log('================================================================================');
  console.log('Suite Name                                     Passed / Total    Status   Time');
  console.log('--------------------------------------------------------------------------------');

  for (const s of suiteResults) {
    const namePad = s.suite.padEnd(46, ' ');
    const countPad = `${s.passed} / ${s.total}`.padStart(13, ' ');
    const statusText = s.failed === 0 ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m';
    const timePad = `${s.duration}ms`.padStart(8, ' ');
    console.log(`${namePad} ${countPad}   ${statusText}  ${timePad}`);
  }

  console.log('--------------------------------------------------------------------------------');
  console.log(`Total Assertions Checked : ${grandTotal}`);
  console.log(`Total Assertions Passed  : \x1b[32m${grandPassed}\x1b[0m`);
  console.log(`Total Assertions Failed  : ${grandFailed === 0 ? '\x1b[32m0\x1b[0m' : `\x1b[31m${grandFailed}\x1b[0m`}`);
  console.log(`Total Execution Duration : ${elapsed}ms`);
  console.log('================================================================================\n');

  if (grandFailed > 0) {
    console.error(`\x1b[31mFAILURE:\x1b[0m ${grandFailed} test assertions failed across test suites.`);
    process.exit(1);
  } else {
    console.log(`\x1b[32mSUCCESS:\x1b[0m All ${grandTotal} test assertions passed across Tiers 1-4.`);
    process.exit(0);
  }
}

main().catch(err => {
  console.error('Fatal Runner Exception:', err);
  process.exit(1);
});
