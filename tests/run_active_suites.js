'use strict';

/**
 * tests/run_active_suites.js
 * Unified runner for the 7 active domain test suites mapped 1:1 to ARCHITECTURE.md §0~§5.
 * Usage: node tests/run_active_suites.js
 */

const path = require('path');
const { spawnSync } = require('child_process');

const SUITES = [
  { id: 'suite_01', area: '§0·§5 헌법·문법·보안', file: 'suite_01_architecture_and_security_guards.js' },
  { id: 'suite_02', area: '§1·§3 인증·쿼터·과금서킷', file: 'suite_02_auth_quota_and_billing_circuit.js' },
  { id: 'suite_03', area: '§3·§4 관제탑·원장·1줄챗', file: 'suite_03_control_tower_ledger_and_gchat.js' },
  { id: 'suite_04', area: '§2·§3 허브격리·정렬·헤더', file: 'suite_04_hub_isolation_and_welcome_routing.js' },
  { id: 'suite_05', area: '§2 4진입점·인터뷰·설계도', file: 'suite_05_v105_unified_interview_and_blueprint.js' },
  { id: 'suite_06', area: '§2·§4 멱등제출·4슬롯분기', file: 'suite_06_fast_submit_and_tiered_visuals.js' },
  { id: 'suite_07', area: '§1·§2 조종석·락·미러뷰', file: 'suite_07_cockpit_and_partner_review_mirror.js' }
];

function parsePassFail(output) {
  const m = String(output || '').match(/RESULT:\s*(\d+)\s*PASS\s*\/\s*(\d+)\s*FAIL/);
  if (m) return { pass: Number(m[1]), fail: Number(m[2]) };
  return { pass: 0, fail: 0 };
}

function padRight(str, len) {
  const s = String(str);
  return s.length >= len ? s : s + ' '.repeat(len - s.length);
}

function main() {
  const verbose = process.argv.includes('--verbose') || process.argv.includes('-v');
  const startAll = Date.now();
  const results = [];

  console.log('================================================================================');
  console.log('고마워톡 AI 캠페인 빌더 — 7대 현행 도메인 테스트 스위트 통합 실행 (ARCHITECTURE.md SSOT)');
  console.log('================================================================================');

  for (const s of SUITES) {
    const absFile = path.join(__dirname, s.file);
    const t0 = Date.now();
    const proc = spawnSync(process.execPath, [absFile], {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024
    });
    const elapsedSec = (Date.now() - t0) / 1000;
    const stdout = proc.stdout || '';
    const stderr = proc.stderr || '';
    const counts = parsePassFail(stdout);
    const ok = proc.status === 0 && counts.fail === 0;

    results.push({
      id: s.id,
      file: s.file,
      area: s.area,
      ok,
      pass: counts.pass,
      fail: counts.fail,
      elapsedSec,
      exitCode: proc.status,
      stdout,
      stderr
    });

    const badge = ok ? 'PASS' : 'FAIL';
    console.log(
      `[${badge}] ${padRight(s.file, 52)} ${String(counts.pass).padStart(2)} PASS / ${String(counts.fail).padStart(2)} FAIL  (${elapsedSec.toFixed(2)}s)`
    );

    if (verbose) {
      if (stdout.trim()) console.log(stdout.trim());
      if (stderr.trim()) console.error(stderr.trim());
    } else if (!ok) {
      const failLines = stdout.split(/\r?\n/).filter(l => l.includes('[FAIL]') || l.includes('FATAL') || l.includes('Error'));
      if (failLines.length) {
        console.log(failLines.join('\n'));
      } else if (stdout.trim()) {
        console.log(stdout.trim().slice(-1200));
      }
      if (stderr.trim()) console.error(stderr.trim().slice(-1200));
    }
  }

  const totalElapsedSec = (Date.now() - startAll) / 1000;
  const passedSuites = results.filter(r => r.ok).length;
  const failedSuites = results.length - passedSuites;
  const totalPass = results.reduce((sum, r) => sum + r.pass, 0);
  const totalFail = results.reduce((sum, r) => sum + r.fail, 0);

  console.log('\n--------------------------------------------------------------------------------');
  console.log('SUMMARY TABLE');
  console.log('--------------------------------------------------------------------------------');
  console.log(`${padRight('Suite', 10)} | ${padRight('Status', 6)} | ${padRight('Assertions', 18)} | ${padRight('Time', 7)} | Domain`);
  console.log('-----------+--------+--------------------+---------+----------------------------');
  for (const r of results) {
    console.log(
      `${padRight(r.id, 10)} | ${padRight(r.ok ? 'PASS' : 'FAIL', 6)} | ${padRight(r.pass + ' PASS / ' + r.fail + ' FAIL', 18)} | ${padRight(r.elapsedSec.toFixed(2) + 's', 7)} | ${r.area}`
    );
  }
  console.log('--------------------------------------------------------------------------------');
  console.log(
    `FINAL: ${passedSuites} PASS / ${failedSuites} FAIL suites  |  ${totalPass} PASS / ${totalFail} FAIL assertions  |  Total ${totalElapsedSec.toFixed(2)}s`
  );
  console.log('================================================================================');

  process.exit(failedSuites > 0 ? 1 : 0);
}

main();
