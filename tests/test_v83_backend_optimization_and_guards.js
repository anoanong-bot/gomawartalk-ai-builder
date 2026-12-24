'use strict';

/**
 * V8.3 Backend Runtime Optimization, Operator Tier Preservation,
 * O(1) Prepend, Column-Batch Dropdowns, Fast-Path list_paid & LockService Guards
 * ---------------------------------------------------------------------------
 * [0] 정적 무결성 · .gs 백틱 0건 · 프론트엔드 4개 파일 git diff 0바이트 · V8.3-0 ping · 데드코드 제거
 * [1] 과제 1: deduplicateControlTowerRows_ & syncAllMemberProfilesToHistory_ 운영자(TIER_OPERATOR) 등급 보존
 * [2] 과제 2: recordBillingUsage_ & handleReportIssue_ O(1) insertRowBefore(2) · 화이트 서식 초기화 · 폴백 검증
 * [3] 과제 3: sortAndGroupControlTowerRows & sortCampaignHistorySheet_ ensureRangeDropdownsBatch_ 호출 절감
 * [4] 과제 4: listPaidCampaigns_() 관제탑 1회 읽기 Fast-Path & 중복 시 자동 정리 검증
 * [5] 과제 5: 시트 변경 7대 액션 LockService tryLock === false 시 SERVER_BUSY 즉시 차단 · 시트/드라이브 무변경
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const readUtf8 = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0;
let fail = 0;
const logs = [];

function assert(cond, msg) {
  if (cond) {
    pass++;
    logs.push('  [PASS] ' + msg);
  } else {
    fail++;
    logs.push('  [FAIL] ' + msg);
  }
}

function createV83BackendSandbox(opts) {
  const options = opts || {};
  const supportInsertRowBefore = options.supportInsertRowBefore !== false;
  const tryLockResult = (options.tryLockResult !== undefined) ? options.tryLockResult : true;

  const props = Object.assign({
    SPREADSHEET_ID: 'MOCK_SS_V83',
    TOKEN_SIGNING_SECRET: 'V83_TEST_SECRET_KEY_0123456789',
    ADMIN_API_KEY: 'ADMIN_SECRET_V83',
    ADMIN_KAKAO_IDS: ''
  }, options.props || {});

  const sheetData = {};
  const sheetStyles = {};   // sheetName -> array of row styles { bg, color, weight }
  const sheetDvs = {};      // sheetName -> { "r:c": rule }
  const sheetFormats = {};  // sheetName -> { "r:c": fmt }
  const driveFiles = Object.assign({}, options.driveFiles || {});
  const stats = {
    getValuesCalls: {},     // sheetName -> [{ r, c, nr, nc }]
    setValuesCalls: {},     // sheetName -> [{ r, c, nr, nc }]
    getRangeCalls: {},      // sheetName -> [{ r, c, nr, nc }]
    insertRowBeforeCalls: {}, // sheetName -> [row]
    setDataValidationCalls: {}, // sheetName -> [{ r, c, nr, nc }]
    setNumberFormatCalls: {},   // sheetName -> [{ r, c, nr, nc, fmt }]
    driveWrites: 0,
    driveCreates: 0,
    tryLockCalls: 0,
    releaseLockCalls: 0
  };

  function incArr(map, key, item) {
    if (!map[key]) map[key] = [];
    map[key].push(item);
  }

  function cloneRow(r) {
    return Array.isArray(r) ? r.slice() : [];
  }

  if (options.sheets) {
    Object.keys(options.sheets).forEach(name => {
      sheetData[name] = options.sheets[name].map(cloneRow);
      sheetStyles[name] = sheetData[name].map((_, idx) => (
        idx === 0
          ? { bg: '#182232', color: '#FFFFFF', weight: 'bold' }
          : { bg: '#FFFFFF', color: '#0F172A', weight: 'normal' }
      ));
      sheetDvs[name] = {};
      sheetFormats[name] = {};
    });
  }

  function makeSheet(name) {
    const sObj = {
      getName: () => name,
      getParent: () => ss,
      getLastRow: () => (sheetData[name] ? sheetData[name].length : 0),
      getLastColumn: () => {
        const rows = sheetData[name] || [];
        let maxC = 0;
        for (let i = 0; i < rows.length; i++) {
          if (rows[i] && rows[i].length > maxC) maxC = rows[i].length;
        }
        return maxC;
      },
      getMaxRows: () => Math.max(100, (sheetData[name] ? sheetData[name].length : 0) + 20),
      getMaxColumns: () => Math.max(20, sObj.getLastColumn()),
      insertColumnsAfter() {},
      setFrozenRows() {},
      setFrozenColumns() {},
      setColumnWidth() {},
      setRowHeight() {},
      setRowHeights() {},
      hideColumns() {},
      deleteRow(rowIdx) {
        if (sheetData[name] && rowIdx >= 1 && rowIdx <= sheetData[name].length) {
          sheetData[name].splice(rowIdx - 1, 1);
          if (sheetStyles[name]) sheetStyles[name].splice(rowIdx - 1, 1);
        }
      },
      getConditionalFormatRules: () => [],
      setConditionalFormatRules() {},
      getDataRange() {
        const lr = Math.max(1, sObj.getLastRow());
        const lc = Math.max(1, sObj.getLastColumn());
        return sObj.getRange(1, 1, lr, lc);
      },
      getRange(r, c, nr, nc) {
        const numR = nr || 1;
        const numC = nc || 1;
        incArr(stats.getRangeCalls, name, { r, c, nr: numR, nc: numC });
        const rng = {
          getColumn: () => c,
          getNumColumns: () => numC,
          getValues() {
            incArr(stats.getValuesCalls, name, { r, c, nr: numR, nc: numC });
            const arr = sheetData[name] || [];
            const out = [];
            for (let i = 0; i < numR; i++) {
              const row = arr[r - 1 + i] || [];
              const line = [];
              for (let j = 0; j < numC; j++) {
                line.push(row[c - 1 + j] !== undefined ? row[c - 1 + j] : '');
              }
              out.push(line);
            }
            return out;
          },
          getValue() {
            const arr = sheetData[name] || [];
            return (arr[r - 1] && arr[r - 1][c - 1] !== undefined) ? arr[r - 1][c - 1] : '';
          },
          setValues(vals) {
            incArr(stats.setValuesCalls, name, { r, c, nr: vals.length, nc: (vals[0] ? vals[0].length : numC) });
            if (!sheetData[name]) sheetData[name] = [];
            if (!sheetStyles[name]) sheetStyles[name] = [];
            for (let i = 0; i < vals.length; i++) {
              const idx = r - 1 + i;
              if (!sheetData[name][idx]) sheetData[name][idx] = [];
              if (!sheetStyles[name][idx]) sheetStyles[name][idx] = { bg: '#FFFFFF', color: '#0F172A', weight: 'normal' };
              for (let j = 0; j < vals[i].length; j++) {
                sheetData[name][idx][c - 1 + j] = vals[i][j];
              }
            }
            return rng;
          },
          setValue(v) {
            incArr(stats.setValuesCalls, name, { r, c, nr: 1, nc: 1 });
            if (!sheetData[name]) sheetData[name] = [];
            if (!sheetData[name][r - 1]) sheetData[name][r - 1] = [];
            sheetData[name][r - 1][c - 1] = v;
            return rng;
          },
          setBackground(bg) {
            if (!sheetStyles[name]) sheetStyles[name] = [];
            for (let i = 0; i < numR; i++) {
              const idx = r - 1 + i;
              sheetStyles[name][idx] = Object.assign({ bg: '#FFFFFF', color: '#0F172A', weight: 'normal' }, sheetStyles[name][idx] || {}, { bg });
            }
            return rng;
          },
          setBackgrounds(mat) {
            if (!sheetStyles[name]) sheetStyles[name] = [];
            for (let i = 0; i < mat.length; i++) {
              const idx = r - 1 + i;
              const bg = (mat[i] && mat[i][0]) || '#FFFFFF';
              sheetStyles[name][idx] = Object.assign({ bg: '#FFFFFF', color: '#0F172A', weight: 'normal' }, sheetStyles[name][idx] || {}, { bg });
            }
            return rng;
          },
          setFontColor(color) {
            if (!sheetStyles[name]) sheetStyles[name] = [];
            for (let i = 0; i < numR; i++) {
              const idx = r - 1 + i;
              sheetStyles[name][idx] = Object.assign({ bg: '#FFFFFF', color: '#0F172A', weight: 'normal' }, sheetStyles[name][idx] || {}, { color });
            }
            return rng;
          },
          setFontWeight(weight) {
            if (!sheetStyles[name]) sheetStyles[name] = [];
            for (let i = 0; i < numR; i++) {
              const idx = r - 1 + i;
              sheetStyles[name][idx] = Object.assign({ bg: '#FFFFFF', color: '#0F172A', weight: 'normal' }, sheetStyles[name][idx] || {}, { weight });
            }
            return rng;
          },
          setNumberFormat(fmt) {
            incArr(stats.setNumberFormatCalls, name, { r, c, nr: numR, nc: numC, fmt });
            if (!sheetFormats[name]) sheetFormats[name] = {};
            for (let i = 0; i < numR; i++) {
              for (let j = 0; j < numC; j++) {
                sheetFormats[name][(r + i) + ':' + (c + j)] = fmt;
              }
            }
            return rng;
          },
          setDataValidation(rule) {
            incArr(stats.setDataValidationCalls, name, { r, c, nr: numR, nc: numC });
            if (!sheetDvs[name]) sheetDvs[name] = {};
            for (let i = 0; i < numR; i++) {
              for (let j = 0; j < numC; j++) {
                sheetDvs[name][(r + i) + ':' + (c + j)] = rule;
              }
            }
            return rng;
          },
          getDataValidation() {
            return (sheetDvs[name] && sheetDvs[name][r + ':' + c]) || null;
          },
          setHorizontalAlignment() { return rng; },
          setVerticalAlignment() { return rng; },
          setWrapStrategy() { return rng; },
          setWrap() { return rng; },
          insertCheckboxes() { return rng; },
          clearContent() { return rng; }
        };
        return rng;
      }
    };

    if (supportInsertRowBefore) {
      sObj.insertRowBefore = function (beforePos) {
        incArr(stats.insertRowBeforeCalls, name, beforePos);
        if (!sheetData[name]) sheetData[name] = [];
        if (!sheetStyles[name]) sheetStyles[name] = [];
        const cols = Math.max(1, sObj.getLastColumn());
        const blankRow = new Array(cols).fill('');
        // Simulate Google Sheets inheriting the style of the row immediately above (beforePos - 1, i.e., dark header Row 1!)
        const inheritedStyle = Object.assign({}, sheetStyles[name][beforePos - 2] || { bg: '#182232', color: '#FFFFFF', weight: 'bold' });
        sheetData[name].splice(beforePos - 1, 0, blankRow);
        sheetStyles[name].splice(beforePos - 1, 0, inheritedStyle);
      };
    }
    return sObj;
  }

  const ss = {
    getSheetByName(n) { return sheetData[n] ? makeSheet(n) : null; },
    insertSheet(n) {
      sheetData[n] = [];
      sheetStyles[n] = [];
      sheetDvs[n] = {};
      sheetFormats[n] = {};
      return makeSheet(n);
    }
  };

  function makeDriveFile(fid) {
    return {
      getId: () => fid,
      getName: () => (driveFiles[fid] && driveFiles[fid].name) || (fid + '.json'),
      getUrl: () => 'https://drive.google.com/file/d/' + fid + '/view',
      getDateCreated: () => new Date((driveFiles[fid] && driveFiles[fid].createdAt) || '2026-12-24T01:00:00Z'),
      getBlob: () => ({ getDataAsString: () => driveFiles[fid].content }),
      setContent(c) {
        stats.driveWrites++;
        driveFiles[fid].content = String(c);
      }
    };
  }

  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, parseInt, parseFloat, isNaN,
    encodeURIComponent, decodeURIComponent,
    Logger: { log() {} },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: txt => ({
        _text: txt,
        setMimeType() { return this; },
        getContent() { return this._text; }
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (props[k] !== undefined ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    SpreadsheetApp: {
      WrapStrategy: { CLIP: 'CLIP' },
      DataValidationCriteria: { CHECKBOX: 'CHECKBOX' },
      openById: () => ss,
      getActiveSpreadsheet: () => ss,
      newDataValidation() {
        const state = { values: [], allowInvalid: true, helpText: '' };
        const builder = {
          requireValueInList(vals) { state.values = vals.slice(); return builder; },
          setAllowInvalid(b) { state.allowInvalid = !!b; return builder; },
          setHelpText(t) { state.helpText = String(t || ''); return builder; },
          build() {
            return {
              values: state.values.slice(),
              helpText: state.helpText,
              getCriteriaValues: () => [state.values.slice()]
            };
          }
        };
        return builder;
      },
      newConditionalFormatRule() {
        const builder = {
          whenTextEqualTo() { return builder; },
          setBackground() { return builder; },
          setFontColor() { return builder; },
          setBold() { return builder; },
          setRanges() { return builder; },
          build() { return { getRanges: () => [] }; }
        };
        return builder;
      }
    },
    DriveApp: {
      getFileById(fid) {
        if (!driveFiles[fid]) throw new Error('NOT_FOUND: ' + fid);
        return makeDriveFile(fid);
      },
      getFolderById() {
        return {
          getFiles() {
            const keys = Object.keys(driveFiles);
            let idx = 0;
            return {
              hasNext: () => idx < keys.length,
              next: () => makeDriveFile(keys[idx++])
            };
          },
          createFile(name, content) {
            stats.driveCreates++;
            const newId = 'NEW_FILE_' + stats.driveCreates;
            driveFiles[newId] = { name, content: String(content), createdAt: new Date().toISOString() };
            return makeDriveFile(newId);
          }
        };
      },
      getFoldersByName() {
        return {
          hasNext: () => true,
          next: () => sandbox.DriveApp.getFolderById('ROOT')
        };
      }
    },
    LockService: {
      getScriptLock: () => ({
        tryLock() {
          stats.tryLockCalls++;
          return tryLockResult;
        },
        releaseLock() {
          stats.releaseLockCalls++;
        }
      })
    },
    CacheService: {
      getScriptCache: () => ({ get: () => null, put() {} })
    },
    UrlFetchApp: {
      fetch: () => ({ getResponseCode: () => 200, getContentText: () => '{}' })
    },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      computeHmacSha256Signature(data, secret) {
        const crypto = require('crypto');
        return Array.from(crypto.createHmac('sha256', String(secret)).update(String(data)).digest());
      },
      base64EncodeWebSafe(bytesOrStr) {
        const buf = Buffer.isBuffer(bytesOrStr)
          ? bytesOrStr
          : (Array.isArray(bytesOrStr) ? Buffer.from(bytesOrStr) : Buffer.from(String(bytesOrStr), 'utf8'));
        return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      },
      base64DecodeWebSafe(str) {
        const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
        return Array.from(Buffer.from(s, 'base64'));
      },
      newBlob(bytes) {
        return { getDataAsString: () => Buffer.from(bytes).toString('utf8') };
      },
      formatDate(d, _tz, fmt) {
        const dt = (d instanceof Date) ? d : new Date(d);
        const kst = new Date(dt.getTime() + 9 * 3600 * 1000);
        const p2 = n => (n < 10 ? '0' + n : String(n));
        const y = kst.getUTCFullYear();
        const mo = p2(kst.getUTCMonth() + 1);
        const da = p2(kst.getUTCDate());
        const hh = p2(kst.getUTCHours());
        const mi = p2(kst.getUTCMinutes());
        const ssStr = p2(kst.getUTCSeconds());
        if (fmt === 'yyyy-MM') return y + '-' + mo;
        if (fmt === 'yyyy-MM-dd') return y + '-' + mo + '-' + da;
        if (fmt === 'yyyyMMdd_HHmmss') return y + mo + da + '_' + hh + mi + ssStr;
        if (fmt === 'yyyy-MM-dd HH:mm:ss') return y + '-' + mo + '-' + da + ' ' + hh + ':' + mi + ':' + ssStr;
        return y + '-' + mo + '-' + da + ' ' + hh + ':' + mi;
      }
    }
  };

  vm.createContext(sandbox);
  const src = readUtf8('Backend_Proxy.gs');
  vm.runInContext(src, sandbox, { filename: 'Backend_Proxy.gs' });

  return { sandbox, ss, sheetData, sheetStyles, sheetDvs, sheetFormats, driveFiles, stats };
}

function buildControlV5HeaderRows() {
  return [
    ['고마워톡 통합 관제탑 (V7.2)', '', '', '', '', '', '', 'PRO', '', '', '', '', ''],
    ['', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['채널명', '역할', '성함', '카톡 닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '완료', '비고', '_SYS_META']
  ];
}

function buildHistoryV5HeaderRows() {
  return [
    ['채널명', '역할', '성함', '카톡 닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '관제탑 이동', '비고', '_SYS_META']
  ];
}

function run() {
  logs.push('=== V8.3 Backend Runtime Optimization & Safety Guards E2E Suite ===');

  const gsSrc = readUtf8('Backend_Proxy.gs');
  const magSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const propHtml = readUtf8('Proposal.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');

  // ── [0] 정적 무결성 · 잠금 4개 파일 무변경 · V8.3-0 버전 · 데드코드 제거 ──
  logs.push('\n[0] Static Integrity, 0 Backticks in .gs, Locked 4 Frontend Files & Dead Code Diet');
  assert(!gsSrc.includes('`') && !magSrc.includes('`'), '0 backticks (`) across Backend_Proxy.gs and Sheet_ControlTower_Magnifier.gs');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(gsSrc + magSrc + botHtml + lbHtml + propHtml + engSrc), '0 forbidden Kakao Alimtalk terms across all files');

  let frontendLockedDiffLen = -1;
  const gitCandidates = [
    'git',
    path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop', 'app-4.0.1', 'resources', 'app', 'git', 'cmd', 'git.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop', 'app-4.0.0', 'resources', 'app', 'git', 'cmd', 'git.exe'),
    'C:\\Program Files\\Git\\cmd\\git.exe'
  ];
  for (const g of gitCandidates) {
    try {
      const unstaged = execFileSync(g, ['diff', '--', 'InterviewBot.html', 'LandingBuilder.html', 'Proposal.html', 'engines/RagInterviewEngine.js'], { cwd: ROOT, encoding: 'utf8' });
      const staged = execFileSync(g, ['diff', '--cached', '--', 'InterviewBot.html', 'LandingBuilder.html', 'Proposal.html', 'engines/RagInterviewEngine.js'], { cwd: ROOT, encoding: 'utf8' });
      frontendLockedDiffLen = unstaged.length + staged.length;
      break;
    } catch (e) {}
  }
  assert(frontendLockedDiffLen === 0, 'Locked 4 frontend files (InterviewBot.html, LandingBuilder.html, Proposal.html, engines/RagInterviewEngine.js) have 0-byte git diff');

  let gsCompiles = true;
  try {
    new vm.Script(gsSrc, { filename: 'Backend_Proxy.gs' });
  } catch (e) {
    gsCompiles = false;
    logs.push('    SyntaxError: ' + e.message);
  }
  assert(gsCompiles, 'Backend_Proxy.gs compiles cleanly in V8');

  const pingEnv = createV83BackendSandbox();
  const pingOut = JSON.parse(pingEnv.sandbox.doGet({ parameter: { action: 'ping' } }).getContent());
  assert(
    pingOut.ok === true && pingOut.version === 'V8.3-0' && pingOut.defaultModel === 'models/gemini-3.8-flash',
    'doGet(action="ping") returns version "V8.3-0" and defaultModel "models/gemini-3.8-flash"'
  );

  assert(
    !gsSrc.includes('HCOL_CREATED_AT') &&
    !gsSrc.includes('function appendCampaignHistoryRow_') &&
    !gsSrc.includes('function handleLookupPartner_') &&
    !gsSrc.includes('function getOrCreateHistorySheet_') &&
    !gsSrc.includes('function callGemini_(') &&
    !gsSrc.includes('function fetchAvailableGeminiModel_(') &&
    gsSrc.includes('var CONTROL_HEADERS_V23') &&
    gsSrc.includes('function migrateControlTowerToSimpleV5'),
    'Verified dead legacy code trimmed while preserving V2.3/V5.5 migration paths'
  );

  // ── [1] 과제 1: 중복 행 병합 & 프로필 동기화 시 운영자(TIER_OPERATOR) 등급 보존 ──
  logs.push('\n[1] Task 1: Operator (TIER_OPERATOR) Preservation on Deduplication & Profile Sync');
  {
    const opMeta1 = JSON.stringify({
      schemaVersion: 5,
      kakaoId: 'K_OP_83',
      phone: '01099998888',
      plan: 'OPERATOR',
      tier: 'OPERATOR',
      rawPlan: '운영자',
      isAdminOperator: true,
      fileId: 'FILE_OP_DUP',
      channelName: '고마워톡운영팀',
      role: '마스터'
    });
    const opMeta2 = JSON.stringify({
      schemaVersion: 5,
      kakaoId: 'K_OP_83',
      phone: '01099998888',
      plan: 'Pro',
      tier: 'Pro',
      rawPlan: '',
      isAdminOperator: false,
      fileId: 'FILE_OP_DUP',
      channelName: '고마워톡운영팀',
      role: '마스터'
    });
    const opEmptyMeta1 = JSON.stringify({
      schemaVersion: 5,
      kakaoId: 'K_OP_LEGACY',
      phone: '01077776666',
      plan: 'Pro',
      rawPlan: 'PRO(운영자)',
      isAdminOperator: true,
      fileId: '',
      channelName: '운영본부',
      role: '마스터'
    });
    const opEmptyMeta2 = JSON.stringify({
      schemaVersion: 5,
      kakaoId: 'K_OP_LEGACY',
      phone: '01077776666',
      plan: '가망고객',
      rawPlan: '',
      isAdminOperator: false,
      fileId: '',
      channelName: '운영본부',
      role: '마스터'
    });

    const env1 = createV83BackendSandbox({
      sheets: {
        '파트너캠페인관제탑': buildControlV5HeaderRows().concat([
          ['고마워톡운영팀', '👑 마스터', '박운영', '운영닉', '01099998888', '운영자', '0회 (무제한)', '시안검토중', '2026-12-24 09:00', false, false, '', opMeta1],
          ['고마워톡운영팀', '👑 마스터', '박운영', '운영닉', '01099998888', 'PRO', '1/10회', '시안검토중', '2026-12-24 09:05', false, false, '', opMeta2],
          ['운영본부', '👑 마스터', '최운영', '최닉', '01077776666', 'PRO(운영자)', '0회 (무제한)', '미확인', '2026-12-23 11:00', false, false, '', opEmptyMeta1],
          ['운영본부', '👑 마스터', '최운영', '최닉', '01077776666', '가망고객', '0/2회', '미확인', '2026-12-23 11:05', false, false, '', opEmptyMeta2]
        ]),
        '캠페인접수이력': buildHistoryV5HeaderRows().concat([
          ['고마워톡운영팀', '👑 마스터', '박운영', '운영닉', '01099998888', 'PRO', '1/10회', '세팅완료', '2026-12-10 10:00', false, false, '', JSON.stringify({
            schemaVersion: 5, kakaoId: 'K_OP_83', phone: '01099998888', plan: 'Pro', fileId: 'FILE_HIST_OP'
          })]
        ])
      }
    });

    const cSheet = env1.ss.getSheetByName('파트너캠페인관제탑');
    const dedupRes = env1.sandbox.deduplicateControlTowerRows_(cSheet, 4);
    const rowsAfterDedup = env1.sheetData['파트너캠페인관제탑'].slice(4);
    const parkRow = rowsAfterDedup.find(r => r[2] === '박운영');
    const parkMeta = JSON.parse(parkRow[12]);
    const choiRow = rowsAfterDedup.find(r => r[2] === '최운영');
    const choiMeta = JSON.parse(choiRow[12]);

    assert(
      dedupRes.mergedGroups === 2 && dedupRes.deletedRows === 2 && rowsAfterDedup.length === 2,
      'deduplicateControlTowerRows_ merges both duplicate groups cleanly (4 -> 2 rows)'
    );
    assert(
      parkRow[5] === '운영자' && parkMeta.plan === 'OPERATOR' && parkMeta.rawPlan === '운영자' && parkMeta.isAdminOperator === true,
      'deduplicateControlTowerRows_ preserves OPERATOR tier & "운영자" plan label (never demoted to PRO)'
    );
    assert(
      choiRow[5] === '운영자' && choiMeta.plan === 'OPERATOR' && choiMeta.rawPlan === '운영자' && choiMeta.isAdminOperator === true,
      'deduplicateControlTowerRows_ upgrades legacy PRO(운영자) duplicate to OPERATOR / "운영자"'
    );

    const syncRes = env1.sandbox.syncAllMemberProfilesToHistory_(env1.ss, cSheet);
    const histAfterSync = env1.sheetData['캠페인접수이력'][1];
    const histMeta = JSON.parse(histAfterSync[12]);
    assert(
      syncRes.ok === true && histAfterSync[5] === '운영자' && histMeta.plan === 'OPERATOR' && histMeta.rawPlan === '운영자' && histMeta.isAdminOperator === true,
      'syncAllMemberProfilesToHistory_ propagates OPERATOR / "운영자" (never PRO(운영자)) to History sheet'
    );
  }

  // ── [2] 과제 2: recordBillingUsage_ & handleReportIssue_ O(1) 상단 삽입 + 서식 초기화 + 폴백 ──
  logs.push('\n[2] Task 2: O(1) Top Row Prepend, Header Style Reset & Fallback for Billing / Reports');
  {
    // (A) insertRowBefore 지원 환경 (Google Sheets 실서버)
    const envFast = createV83BackendSandbox({
      supportInsertRowBefore: true,
      sheets: {
        'AI토큰과금장부': [
          ['기록일시', '회계트랙', '유형', '모델', '등급', '사용자ID', '입력토큰', '출력토큰', '추론토큰', '총토큰', '이미지장수', '예상USD', '예상KRW'],
          ['2026-12-23 10:00:00', 'FREE_FUNNEL', 'TEXT', 'models/gemini-3.8-flash', '가망고객', 'OLD_USER', 100, 50, 0, 150, 0, 0.001, 1.45]
        ],
        '파트너제보함': [
          ['접수일시', '제보유형', '화면·단계', '파트너정보', '업종·컨텍스트요약', '한줄메모', '카톡인앱여부', '블랙박스JSON', '처리상태'],
          ['2026-12-23 09:00:00', '오류', 'Step 1', '이전제보자', '-', '이전 제보', 'N', '{}', '접수']
        ]
      }
    });

    envFast.sandbox.recordBillingUsage_({
      track: 'PAID_PRODUCTION',
      kind: 'TEXT',
      model: 'models/gemini-3.8-flash',
      tier: 'Pro',
      userId: 'NEW_FAST_USER',
      usage: { promptTokenCount: 200, candidatesTokenCount: 100, thoughtsTokenCount: 20, totalTokenCount: 320 }
    });

    const billRows = envFast.sheetData['AI토큰과금장부'];
    const billRow2Style = envFast.sheetStyles['AI토큰과금장부'][1];
    const billReads = (envFast.stats.getValuesCalls['AI토큰과금장부'] || []).length;
    const billInserts = envFast.stats.insertRowBeforeCalls['AI토큰과금장부'] || [];
    const billWrites = envFast.stats.setValuesCalls['AI토큰과금장부'] || [];
    assert(
      billInserts.length === 1 && billInserts[0] === 2 &&
      billReads === 0 &&
      billWrites.length === 1 && billWrites[0].r === 2 && billWrites[0].nr === 1 &&
      billRows[1][5] === 'NEW_FAST_USER' && billRows[2][5] === 'OLD_USER',
      'recordBillingUsage_ uses O(1) insertRowBefore(2) with 0 full-sheet getValues reads and 1-row write'
    );
    assert(
      billRow2Style.bg === '#FFFFFF' && billRow2Style.color === '#0F172A' && billRow2Style.weight === 'normal',
      'recordBillingUsage_ resets inherited dark Row 1 header style to white (#FFFFFF / #0F172A / normal)'
    );

    const repRes = envFast.sandbox.handleReportIssue_({
      reasonType: 'ui_bug',
      reasonLabel: '화면 오류',
      memo: 'O1 신규 제보',
      contactName: '신규제보자'
    });
    const repRows = envFast.sheetData['파트너제보함'];
    const repRow2Style = envFast.sheetStyles['파트너제보함'][1];
    const repReads = (envFast.stats.getValuesCalls['파트너제보함'] || []).length;
    const repInserts = envFast.stats.insertRowBeforeCalls['파트너제보함'] || [];
    const repWrites = envFast.stats.setValuesCalls['파트너제보함'] || [];
    assert(
      repRes.ok === true && repRes.rowNumber === 2 &&
      repInserts.length === 1 && repInserts[0] === 2 &&
      repReads === 0 &&
      repWrites.length === 1 && repWrites[0].r === 2 && repWrites[0].nr === 1 &&
      repRows[1][5] === 'O1 신규 제보' && repRows[2][5] === '이전 제보',
      'handleReportIssue_ uses O(1) insertRowBefore(2) with 0 full-sheet getValues reads and 1-row write'
    );
    assert(
      repRow2Style.bg === '#FFFFFF' && repRow2Style.color === '#0F172A' && repRow2Style.weight === 'normal',
      'handleReportIssue_ resets inherited dark Row 1 header style to white (#FFFFFF / #0F172A / normal)'
    );

    // (B) 데이터 행이 0개인 빈 시트(lastRow === 1)에서는 insertRowBefore 생략 후 2행 직기록
    const envEmpty = createV83BackendSandbox({
      supportInsertRowBefore: true,
      sheets: {
        'AI토큰과금장부': [
          ['기록일시', '회계트랙', '유형', '모델', '등급', '사용자ID', '입력토큰', '출력토큰', '추론토큰', '총토큰', '이미지장수', '예상USD', '예상KRW']
        ]
      }
    });
    envEmpty.sandbox.recordBillingUsage_({
      track: 'FREE_FUNNEL',
      kind: 'TEXT',
      model: 'models/gemini-3.8-flash',
      tier: '가망고객',
      userId: 'FIRST_ROW_USER',
      usage: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 }
    });
    assert(
      (envEmpty.stats.insertRowBeforeCalls['AI토큰과금장부'] || []).length === 0 &&
      envEmpty.sheetData['AI토큰과금장부'][1][5] === 'FIRST_ROW_USER' &&
      envEmpty.sheetStyles['AI토큰과금장부'][1].bg === '#FFFFFF',
      'Empty sheet (lastRow < 2) writes directly to Row 2 without insertRowBefore and sets white style'
    );

    // (C) insertRowBefore 미구현 모킹 환경 폴백 검증
    const envFallback = createV83BackendSandbox({
      supportInsertRowBefore: false,
      sheets: {
        'AI토큰과금장부': [
          ['기록일시', '회계트랙', '유형', '모델', '등급', '사용자ID', '입력토큰', '출력토큰', '추론토큰', '총토큰', '이미지장수', '예상USD', '예상KRW'],
          ['2026-12-23 10:00:00', 'FREE_FUNNEL', 'TEXT', 'models/gemini-3.8-flash', '가망고객', 'OLD_FB', 50, 50, 0, 100, 0, 0.001, 1.45]
        ],
        '파트너제보함': [
          ['접수일시', '제보유형', '화면·단계', '파트너정보', '업종·컨텍스트요약', '한줄메모', '카톡인앱여부', '블랙박스JSON', '처리상태'],
          ['2026-12-23 09:00:00', '오류', 'Step 1', '이전제보자', '-', '이전 제보 FB', 'N', '{}', '접수']
        ]
      }
    });
    envFallback.sandbox.recordBillingUsage_({
      track: 'FREE_FUNNEL',
      kind: 'TEXT',
      model: 'models/gemini-3.8-flash',
      tier: '가망고객',
      userId: 'NEW_FB_USER',
      usage: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 }
    });
    envFallback.sandbox.handleReportIssue_({ reasonType: 'etc', memo: '신규 제보 FB', contactName: '테스터' });
    assert(
      envFallback.sheetData['AI토큰과금장부'][1][5] === 'NEW_FB_USER' &&
      envFallback.sheetData['AI토큰과금장부'][2][5] === 'OLD_FB' &&
      envFallback.sheetData['파트너제보함'][1][5] === '신규 제보 FB' &&
      envFallback.sheetData['파트너제보함'][2][5] === '이전 제보 FB',
      'Safe array-prepend fallback works when sheet.insertRowBefore is not implemented'
    );
  }

  // ── [3] 과제 3: 정렬 직후 ensureRangeDropdownsBatch_ 컬럼 단위 배치 호출 절감 ──
  logs.push('\n[3] Task 3: Column-Batch Dropdown & NumberFormat Application (ensureRangeDropdownsBatch_)');
  {
    const cRows = buildControlV5HeaderRows();
    const hRows = buildHistoryV5HeaderRows();
    for (let i = 1; i <= 12; i++) {
      const dd = (i < 10 ? '0' + i : String(i));
      cRows.push([
        '채널' + ((i % 3) + 1),
        i % 2 === 0 ? '↳ 관리자' : '👑 마스터',
        '회원' + i,
        '닉' + i,
        '010111100' + dd,
        'PRO',
        '1/10회',
        '시안검토중',
        '2026-12-' + dd + ' 10:00',
        false,
        false,
        '',
        JSON.stringify({ schemaVersion: 5, kakaoId: 'K_B_' + i, phone: '010111100' + dd, fileId: 'F_B_' + i, plan: 'Pro', role: i % 2 === 0 ? '관리자' : '마스터' })
      ]);
    }
    for (let j = 1; j <= 10; j++) {
      const dd = (j < 10 ? '0' + j : String(j));
      hRows.push([
        '이력채널' + j,
        '👑 마스터',
        '이력회원' + j,
        '이닉' + j,
        '010222200' + dd,
        'Starter',
        '1/2회',
        '세팅완료',
        '2026-11-' + dd + ' 14:00',
        false,
        false,
        '',
        JSON.stringify({ schemaVersion: 5, kakaoId: 'K_H_' + j, phone: '010222200' + dd, fileId: 'F_H_' + j, plan: 'Starter', role: '마스터' })
      ]);
    }

    const envBatch = createV83BackendSandbox({
      sheets: { '파트너캠페인관제탑': cRows, '캠페인접수이력': hRows }
    });
    const cSheet = envBatch.ss.getSheetByName('파트너캠페인관제탑');
    const hSheet = envBatch.ss.getSheetByName('캠페인접수이력');

    const cSortRes = envBatch.sandbox.sortAndGroupControlTowerRows(cSheet);
    const cDvCalls = envBatch.stats.setDataValidationCalls['파트너캠페인관제탑'] || [];
    const cFmtCalls = envBatch.stats.setNumberFormatCalls['파트너캠페인관제탑'] || [];
    // Old per-row loop would invoke setDataValidation 12 * 3 = 36 times & setNumberFormat 12 * 2 = 24 times
    assert(
      cSortRes.ok === true && cSortRes.sortedRows === 12 &&
      cDvCalls.length <= 5 && cFmtCalls.length <= 4 &&
      cDvCalls.some(call => call.r === 5 && call.nr === 12),
      'sortAndGroupControlTowerRows uses column-batch dropdowns & formats (dvCalls=' + cDvCalls.length + ', fmtCalls=' + cFmtCalls.length + ' vs 36/24 per-row)'
    );

    const lastRowDv = cSheet.getRange(16, 6).getDataValidation();
    assert(
      lastRowDv && lastRowDv.getCriteriaValues()[0].includes('운영자') &&
      envBatch.sheetFormats['파트너캠페인관제탑']['16:5'] === '@' &&
      envBatch.sheetFormats['파트너캠페인관제탑']['16:9'] === '@',
      'Batch dropdowns & "@" text format cover every row through the final sorted row (Row 16)'
    );

    const hSortRes = envBatch.sandbox.sortCampaignHistorySheet_(hSheet);
    const hDvCalls = envBatch.stats.setDataValidationCalls['캠페인접수이력'] || [];
    const hFmtCalls = envBatch.stats.setNumberFormatCalls['캠페인접수이력'] || [];
    assert(
      hSortRes.ok === true && hSortRes.sortedRows === 10 &&
      hDvCalls.length <= 5 && hFmtCalls.length <= 4 &&
      hDvCalls.some(call => call.r === 2 && call.nr === 10),
      'sortCampaignHistorySheet_ uses column-batch dropdowns & formats (dvCalls=' + hDvCalls.length + ', fmtCalls=' + hFmtCalls.length + ' vs 30/20 per-row)'
    );

    // ensureRowDropdowns_ single-row wrapper backward compatibility
    const beforeSingleDv = (envBatch.stats.setDataValidationCalls['파트너캠페인관제탑'] || []).length;
    envBatch.sandbox.ensureRowDropdowns_(cSheet, 7);
    const afterSingleDv = (envBatch.stats.setDataValidationCalls['파트너캠페인관제탑'] || []).length;
    assert(
      afterSingleDv === beforeSingleDv + 3 && cSheet.getRange(7, 6).getDataValidation().getCriteriaValues()[0].includes('운영자'),
      'ensureRowDropdowns_(sheet, rowNumber) wrapper delegates cleanly to ensureRangeDropdownsBatch_(sheet, rowNumber, 1)'
    );
  }

  // ── [4] 과제 4: listPaidCampaigns_() 관제탑 1회 읽기 Fast-Path & 중복 처리 ──
  logs.push('\n[4] Task 4: listPaidCampaigns_() Single-Read Fast-Path (Eliminating 3x Control Reads)');
  {
    const envPaid = createV83BackendSandbox({
      sheets: {
        '파트너캠페인관제탑': buildControlV5HeaderRows().concat([
          ['브랜딩포유', '👑 마스터', '김정은', '정은닉', '01012345678', 'PRO', '2/10회', '결제·세팅요청', '2026-12-24 09:30', false, false, '', JSON.stringify({
            schemaVersion: 5, kakaoId: 'K_PRO_1', phone: '01012345678', fileId: 'FILE_PRO_1', plan: 'Pro', role: '마스터', channelName: '브랜딩포유', campaignTitle: '프로 캠페인'
          })],
          ['스타터치과', '👑 마스터', '이스타', '스타닉', '01022223333', 'Starter', '1/2회', '시안검토중', '2026-12-23 15:00', false, false, '', JSON.stringify({
            schemaVersion: 5, kakaoId: 'K_ST_1', phone: '01022223333', fileId: 'FILE_ST_1', plan: 'Starter', role: '마스터', channelName: '스타터치과', campaignTitle: '스타터 캠페인'
          })],
          ['운영팀', '👑 마스터', '박운영', '운영닉', '01099990000', '운영자', '1회 (무제한)', '시안검토중', '2026-12-24 10:00', false, false, '', JSON.stringify({
            schemaVersion: 5, kakaoId: 'K_OP_1', phone: '01099990000', fileId: 'FILE_OP_1', plan: 'OPERATOR', rawPlan: '운영자', isAdminOperator: true, role: '마스터', channelName: '운영팀', campaignTitle: '운영자 캠페인'
          })],
          ['무료카페', '👑 마스터', '최무료', '무료닉', '01044445555', '가망고객', '1/2회', '미확인', '2026-12-24 08:00', false, false, '', JSON.stringify({
            schemaVersion: 5, kakaoId: 'K_LEAD_1', phone: '01044445555', fileId: 'FILE_LEAD_1', plan: '가망고객', role: '마스터', channelName: '무료카페', campaignTitle: '가망 캠페인'
          })]
        ]),
        '캠페인접수이력': buildHistoryV5HeaderRows()
      },
      driveFiles: {
        FILE_PRO_1: { name: 'pro.json', content: '{}', createdAt: '2026-12-24T00:30:00Z' },
        FILE_ST_1: { name: 'starter.json', content: '{}', createdAt: '2026-12-23T06:00:00Z' },
        FILE_OP_1: { name: 'op.json', content: '{}', createdAt: '2026-12-24T01:00:00Z' }
      }
    });

    const paidRes = envPaid.sandbox.listPaidCampaigns_();
    const controlDataReads = (envPaid.stats.getValuesCalls['파트너캠페인관제탑'] || []).filter(c => c.r >= 5);
    assert(
      paidRes.ok === true && paidRes.paidOnly === true && paidRes.count === 3 &&
      paidRes.files.every(f => f.fileId !== 'FILE_LEAD_1') &&
      paidRes.files.some(f => f.fileId === 'FILE_OP_1' && f.tier === 'OPERATOR'),
      'listPaidCampaigns_() returns Starter/Pro/OPERATOR campaigns (3) and excludes 가망고객'
    );
    assert(
      controlDataReads.length === 1,
      'listPaidCampaigns_() reads Control Tower data rows exactly ONCE on no-duplicate Fast-Path (reads=' + controlDataReads.length + ', down from 3)'
    );

    // Duplicate present -> triggers dedup & returns clean deduplicated list
    const envPaidDup = createV83BackendSandbox({
      sheets: {
        '파트너캠페인관제탑': buildControlV5HeaderRows().concat([
          ['브랜딩포유', '👑 마스터', '김정은', '정은닉', '01012345678', 'PRO', '1/10회', '시안검토중', '2026-12-24 09:30', false, false, '', JSON.stringify({
            schemaVersion: 5, kakaoId: 'K_PRO_1', phone: '01012345678', fileId: 'FILE_DUP_PAID', plan: 'Pro', role: '마스터', channelName: '브랜딩포유'
          })],
          ['브랜딩포유', '👑 마스터', '김정은', '정은닉', '01012345678', 'PRO', '1/10회', '시안검토중', '2026-12-24 09:31', false, false, '', JSON.stringify({
            schemaVersion: 5, kakaoId: 'K_PRO_1', phone: '01012345678', fileId: 'FILE_DUP_PAID', plan: 'Pro', role: '마스터', channelName: '브랜딩포유'
          })]
        ]),
        '캠페인접수이력': buildHistoryV5HeaderRows()
      },
      driveFiles: {
        FILE_DUP_PAID: { name: 'dup.json', content: '{}', createdAt: '2026-12-24T00:30:00Z' }
      }
    });
    const dupPaidRes = envPaidDup.sandbox.listPaidCampaigns_();
    assert(
      dupPaidRes.ok === true && dupPaidRes.count === 1 && envPaidDup.sheetData['파트너캠페인관제탑'].length === 5,
      'listPaidCampaigns_() still detects & deduplicates duplicate rows when present'
    );
  }

  // ── [5] 과제 5: 시트 변경 7대 액션 LockService locked === false 시 SERVER_BUSY 차단 ──
  logs.push('\n[5] Task 5: LockService (locked === false) SERVER_BUSY Guard Across All 7 Write Actions');
  {
    const baseCampaignJson = JSON.stringify({
      meta: { brand_name: '테스트브랜드', industry: '교육' },
      tab1_basic_settings: { title_30chars: '원본 캠페인' },
      tab1_landing: { admin_title: '원본 캠페인' }
    });
    const envBusy = createV83BackendSandbox({
      tryLockResult: false,
      sheets: {
        '파트너캠페인관제탑': buildControlV5HeaderRows().concat([
          ['브랜딩포유', '👑 마스터', '김정은', '정은닉', '01012345678', 'PRO', '1/10회', '시안검토중', '2026-12-24 09:00', false, false, '', JSON.stringify({
            schemaVersion: 5, kakaoId: 'K_BUSY_1', phone: '01012345678', fileId: 'FILE_BUSY_1', plan: 'Pro', role: '마스터', channelName: '브랜딩포유'
          })]
        ]),
        '캠페인접수이력': buildHistoryV5HeaderRows()
      },
      driveFiles: {
        FILE_BUSY_1: { name: 'busy.json', content: baseCampaignJson, createdAt: '2026-12-24T00:00:00Z' }
      }
    });

    const token = envBusy.sandbox.signUserToken_('K_BUSY_1', '김정은', '01012345678', '정은닉');
    const beforeSheetSnapshot = JSON.stringify(envBusy.sheetData);
    const beforeDriveContent = envBusy.driveFiles.FILE_BUSY_1.content;
    const expectedMsg = '잠시 요청이 몰리고 있습니다. 2~3초 후 다시 시도해 주세요.';

    const checks = [
      ['verifyUserAndQuota', envBusy.sandbox.verifyUserAndQuota({ userToken: token })],
      ['handleSubmitCampaign_', envBusy.sandbox.handleSubmitCampaign_({
        userToken: token,
        kakao_user_id: 'K_BUSY_1',
        name: '김정은',
        phone: '01012345678',
        channelName: '브랜딩포유',
        payload: JSON.parse(baseCampaignJson)
      })],
      ['handleConfirmProposal_', envBusy.sandbox.handleConfirmProposal_({
        fileId: 'FILE_BUSY_1',
        selectedPlan: 'PRO',
        name: '김정은',
        phone: '01012345678'
      })],
      ['handleSaveCockpitFinal_', envBusy.sandbox.handleSaveCockpitFinal_({
        adminKey: 'ADMIN_SECRET_V83',
        fileId: 'FILE_BUSY_1',
        payload: JSON.parse(baseCampaignJson)
      })],
      ['handleSubmitPartnerRevision_', envBusy.sandbox.handleSubmitPartnerRevision_({
        userToken: token,
        fileId: 'FILE_BUSY_1',
        patch: { tab1_landing: { admin_title: '변경시도' } }
      })],
      ['handleRequestAdminSetting_', envBusy.sandbox.handleRequestAdminSetting_({
        userToken: token,
        fileId: 'FILE_BUSY_1'
      })],
      ['handleClonePartnerCampaign_', envBusy.sandbox.handleClonePartnerCampaign_({
        userToken: token,
        sourceFileId: 'FILE_BUSY_1'
      })]
    ];

    for (const [label, res] of checks) {
      assert(
        res && res.ok === false && res.code === 'SERVER_BUSY' && res.message === expectedMsg && res.error === expectedMsg,
        label + ' returns SERVER_BUSY immediately when tryLock returns false'
      );
    }

    const totalSheetWrites = Object.values(envBusy.stats.setValuesCalls).reduce((s, a) => s + a.length, 0);
    assert(
      totalSheetWrites === 0 &&
      envBusy.stats.driveWrites === 0 &&
      envBusy.stats.driveCreates === 0 &&
      envBusy.stats.releaseLockCalls === 0 &&
      JSON.stringify(envBusy.sheetData) === beforeSheetSnapshot &&
      envBusy.driveFiles.FILE_BUSY_1.content === beforeDriveContent,
      'Zero sheet writes, zero Drive writes/creates, and zero releaseLock calls when lock acquisition fails'
    );
  }

  logs.push('\n=== V8.3 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run();
