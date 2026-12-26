/**
 * tests/test_v55_archive_and_sort_workflow.js
 * 고마워톡 V5.5 관제탑 ↔ 캠페인접수이력 양방향 워크플로우 & 전 시트 최신 날짜순 정렬 전수 자동화 테스트
 *
 * 검증 항목:
 *  [1] 복원된 V2.3(19열, 7개 실전 엣지 행) -> V5.5(12열+_SYS_META) 무손실 직행 마이그레이션(백업 탭 + 7행 보존 + 완료 체크박스) & V5.4(11열+_SYS_META) -> V5.5 무손실 업그레이드 & 구형 캠페인접수이력 마이그레이션 검증
 *  [2] 관제탑 [완료] 체크 -> [캠페인접수이력] 이동(세팅완료 전환, 관제탑 제거, 조종석 list_paid 정리) -> [캠페인접수이력] [관제탑 이동] 체크 -> 관제탑 복귀(완료 해제, 작업 상태 복원, 조종석 list_paid 재노출) & 양 시트 돋보기 모달 검증
 *  [3] 최성민(PRO) 5회 연속 캠페인 생성 시 1~5회차 개별 fileId 행 덮어쓰기 유실 없이 보존 & 1~4회차 완료 이관 후에도 PRO 등급 유지 및 5/10회 합산 쿼터 정확성 + 전체 완료 후 재로그인/재접수 시 유령 행 0건 검증
 *  [4] PRO 동일 채널 마스터(관제탑/이력 분산 6회) + 관리자(이력 4회) 합산 10/10회 인식 및 11회째 차단 + 양 시트 사용횟수 표기 동기화 검증
 *  [5] 관제탑 · 캠페인접수이력 · AI토큰과금장부 · 파트너제보함 등 전 운영 시트 최신 날짜 최상단(내림차순) 정렬 + 백업 탭 보존 + 메뉴 등록 + LandingBuilder.html V5.5 배지 검증
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = 'c:\\gomawartalk-ai-builder';
let pass = 0;
let fail = 0;
const logs = [];

function assert(cond, label) {
  if (cond) {
    pass++;
    logs.push('  [PASS] ' + label);
  } else {
    fail++;
    logs.push('  [FAIL] ' + label);
  }
}

function readUtf8(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function createV55GasSandbox(backendSrc, magnifierSrc, initialSheets, sandboxOpts) {
  const opts = sandboxOpts || {};
  const props = {
    GEMINI_API_KEY: 'MOCK_V55_KEY_ONLY',
    USER_TOKEN_SECRET: 'MOCK_V55_SECRET'
  };
  const cacheMap = {};
  const sheetData = {};
  const sheetMeta = {};
  const driveFiles = [];
  const customDriveMap = opts.customDriveMap || {};
  const modalCalls = [];
  const toastCalls = [];
  const alertCalls = [];
  const copyToCalls = [];
  const menuItems = [];
  let fileSeq = 1;

  function ensureSheetState(name, initRows) {
    if (!sheetData[name]) {
      sheetData[name] = (initRows || []).map(r => r.slice());
      const hdrLen = (initRows && initRows[3] && initRows[3].length) || (initRows && initRows[0] && initRows[0].length) || 13;
      sheetMeta[name] = {
        frozenRows: 0,
        frozenCols: 0,
        hiddenCols: {},
        rowHeights: {},
        colWidths: {},
        checkboxes: {},
        validations: {},
        maxCols: Math.max(20, hdrLen)
      };
    }
  }

  if (initialSheets) {
    Object.keys(initialSheets).forEach(k => ensureSheetState(k, initialSheets[k]));
  }

  function makeSheet(name) {
    ensureSheetState(name);
    let currentName = name;
    const s = {
      getName: () => currentName,
      setName: (newName) => {
        const nextName = String(newName || '').trim();
        if (nextName && nextName !== currentName) {
          sheetData[nextName] = sheetData[currentName];
          sheetMeta[nextName] = sheetMeta[currentName];
          delete sheetData[currentName];
          delete sheetMeta[currentName];
          currentName = nextName;
        }
        return s;
      },
      getParent: () => fakeSs,
      copyTo: () => {
        const tempName = 'Copy of ' + currentName + '_' + (copyToCalls.length + 1);
        sheetData[tempName] = sheetData[currentName].map(r => r.slice());
        sheetMeta[tempName] = JSON.parse(JSON.stringify(sheetMeta[currentName]));
        const copied = makeSheet(tempName);
        copyToCalls.push({ source: currentName, tempName, sheetRef: copied });
        return copied;
      },
      getLastRow: () => {
        const rows = sheetData[currentName];
        for (let i = rows.length - 1; i >= 0; i--) {
          if (rows[i] && rows[i].some(v => v !== '' && v !== null && v !== undefined)) {
            return i + 1;
          }
        }
        return 0;
      },
      getLastColumn: () => {
        const rows = sheetData[currentName];
        let maxC = 0;
        for (let i = 0; i < rows.length; i++) {
          if (rows[i] && rows[i].length > maxC) maxC = rows[i].length;
        }
        return maxC;
      },
      getMaxColumns: () => sheetMeta[currentName].maxCols,
      getMaxRows: () => Math.max(1000, sheetData[currentName].length),
      insertColumnsAfter: (after, count) => { sheetMeta[currentName].maxCols += count; },
      deleteColumns: (startCol, howMany) => {
        sheetMeta[currentName].maxCols = Math.max(1, sheetMeta[currentName].maxCols - howMany);
        sheetData[currentName].forEach(r => {
          if (r.length >= startCol) r.splice(startCol - 1, howMany);
        });
      },
      insertRowsAfter: () => {},
      setFrozenRows: (n) => { sheetMeta[currentName].frozenRows = n; },
      setFrozenColumns: (n) => { sheetMeta[currentName].frozenCols = n; },
      hideColumns: (colIdx) => { sheetMeta[currentName].hiddenCols[colIdx] = true; },
      setColumnWidth: (c, w) => { sheetMeta[currentName].colWidths[c] = w; },
      setRowHeight: (r, h) => { sheetMeta[currentName].rowHeights[r] = h; },
      setRowHeights: (startR, numR, h) => {
        for (let i = 0; i < numR; i++) sheetMeta[currentName].rowHeights[startR + i] = h;
      },
      deleteRow: (r) => { sheetData[currentName].splice(r - 1, 1); },
      getDataRange: () => ({ getValues: () => sheetData[currentName].map(r => r.slice()) }),
      getRange: (r, c, nr, nc) => {
        const rows = nr || 1;
        const cols = nc || 1;
        const rangeObj = {
          getSheet: () => s,
          getRow: () => r,
          getColumn: () => c,
          getValue: () => (sheetData[currentName][r - 1] && sheetData[currentName][r - 1][c - 1] !== undefined) ? sheetData[currentName][r - 1][c - 1] : '',
          getValues: () => {
            const out = [];
            for (let i = 0; i < rows; i++) {
              const row = sheetData[currentName][r - 1 + i] || [];
              const slice = [];
              for (let j = 0; j < cols; j++) {
                slice.push(row[c - 1 + j] !== undefined ? row[c - 1 + j] : '');
              }
              out.push(slice);
            }
            return out;
          },
          setValue: (v) => {
            while (sheetData[currentName].length < r) sheetData[currentName].push([]);
            while (sheetData[currentName][r - 1].length < c) sheetData[currentName][r - 1].push('');
            sheetData[currentName][r - 1][c - 1] = v;
            return rangeObj;
          },
          setValues: (vals) => {
            for (let i = 0; i < vals.length; i++) {
              while (sheetData[currentName].length < r + i) sheetData[currentName].push([]);
              for (let j = 0; j < vals[i].length; j++) {
                while (sheetData[currentName][r - 1 + i].length < c + j) sheetData[currentName][r - 1 + i].push('');
                sheetData[currentName][r - 1 + i][c - 1 + j] = vals[i][j];
              }
            }
            return rangeObj;
          },
          clearContent: () => {
            for (let i = 0; i < rows; i++) {
              if (!sheetData[currentName][r - 1 + i]) continue;
              for (let j = 0; j < cols; j++) {
                if (c - 1 + j < sheetData[currentName][r - 1 + i].length) {
                  sheetData[currentName][r - 1 + i][c - 1 + j] = '';
                }
              }
            }
            return rangeObj;
          },
          clearDataValidations: () => {
            for (let i = 0; i < rows; i++) {
              for (let j = 0; j < cols; j++) {
                delete sheetMeta[currentName].validations[(r + i) + ':' + (c + j)];
              }
            }
            return rangeObj;
          },
          insertCheckboxes: () => {
            for (let i = 0; i < rows; i++) {
              sheetMeta[currentName].checkboxes[(r + i) + ':' + c] = true;
            }
            return rangeObj;
          },
          getDataValidation: () => null,
          setDataValidation: (rule) => {
            sheetMeta[currentName].validations[r + ':' + c] = rule;
            return rangeObj;
          },
          setBackground: () => rangeObj,
          setBackgrounds: () => rangeObj,
          setFontColor: () => rangeObj,
          setFontWeight: () => rangeObj,
          setFontSize: () => rangeObj,
          setHorizontalAlignment: () => rangeObj,
          setVerticalAlignment: () => rangeObj,
          setNumberFormat: () => rangeObj,
          setWrapStrategy: () => rangeObj,
          setWrap: () => rangeObj
        };
        return rangeObj;
      }
    };
    return s;
  }

  const fakeSs = {
    getUrl: () => 'https://docs.google.com/spreadsheets/d/mock_v55',
    getSheets: () => Object.keys(sheetData).map(k => makeSheet(k)),
    getSheetByName: (n) => sheetData[n] ? makeSheet(n) : null,
    getActiveSheet: () => sheetData['고마워톡_통합관제탑']
      ? makeSheet('고마워톡_통합관제탑')
      : (sheetData['파트너캠페인관제탑'] ? makeSheet('파트너캠페인관제탑') : null),
    insertSheet: (n) => { ensureSheetState(n, []); return makeSheet(n); },
    toast: (msg, title) => { toastCalls.push({ msg, title }); }
  };

  const fakeUi = {
    ButtonSet: { OK: 'OK' },
    alert: (title, msg) => { alertCalls.push({ title, msg }); },
    showModalDialog: (htmlOut, title) => { modalCalls.push({ html: htmlOut.html, width: htmlOut.width, height: htmlOut.height, title }); },
    createMenu: (title) => {
      const m = {
        addItem: (label, fn) => { menuItems.push({ menu: title, label, fn }); return m; },
        addSeparator: () => m,
        addToUi: () => m
      };
      return m;
    }
  };

  const fakeFolder = {
    getName: () => '파트너접수함',
    createFile: (name, content) => {
      const id = 'FILE_V55_' + (fileSeq++);
      const created = new Date(Date.now() + fileSeq * 1000);
      const f = {
        id,
        name,
        content,
        created,
        getId: () => id,
        getName: () => name,
        getUrl: () => 'https://drive.google.com/file/d/' + id + '/view',
        getDateCreated: () => f.created,
        getBlob: () => ({ getDataAsString: () => content })
      };
      driveFiles.push(f);
      return f;
    },
    getFiles: () => {
      let idx = 0;
      return {
        hasNext: () => idx < driveFiles.length,
        next: () => driveFiles[idx++]
      };
    }
  };

  const kakaoProfileMap = {};

  const box = {
    console,
    Date, Math, JSON, Number, String, Boolean, Array, Object, RegExp, Error, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    Logger: { log: () => {} },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in props ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (k in cacheMap ? cacheMap[k] : null),
        put: (k, v) => { cacheMap[k] = String(v); }
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    DriveApp: {
      getFolderById: () => fakeFolder,
      getFoldersByName: () => ({ hasNext: () => true, next: () => fakeFolder }),
      createFolder: () => fakeFolder,
      getFileById: (id) => {
        if (Object.prototype.hasOwnProperty.call(customDriveMap, id)) {
          const entry = customDriveMap[id];
          if (entry && entry.__throw) throw new Error(entry.__throw);
          return {
            getId: () => id,
            getName: () => id + '.json',
            getDateCreated: () => new Date(),
            getBlob: () => ({ getDataAsString: () => JSON.stringify(entry) })
          };
        }
        const found = driveFiles.find(x => x.id === id);
        if (found) return found;
        return {
          getId: () => id,
          getName: () => id + '.json',
          getDateCreated: () => new Date(),
          getBlob: () => ({ getDataAsString: () => JSON.stringify({ partner_info: { channel_name: '테스트채널', owner_name: '테스터' } }) })
        };
      }
    },
    HtmlService: {
      createHtmlOutput: (html) => {
        const out = {
          html, width: 0, height: 0,
          setWidth: (w) => { out.width = w; return out; },
          setHeight: (h) => { out.height = h; return out; }
        };
        return out;
      }
    },
    SpreadsheetApp: {
      WrapStrategy: { CLIP: 'CLIP' },
      DataValidationCriteria: { CHECKBOX: 'CHECKBOX' },
      openById: () => fakeSs,
      getActiveSpreadsheet: () => fakeSs,
      getUi: () => fakeUi,
      flush: () => {},
      newDataValidation: () => {
        const rule = { values: [], allowInvalid: false };
        const b = {
          requireValueInList: (vals) => { rule.values = vals.slice(); return b; },
          setAllowInvalid: (v) => { rule.allowInvalid = !!v; return b; },
          setHelpText: () => b,
          build: () => rule
        };
        return b;
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({ text: txt, setMimeType: () => ({ text: txt, getContent: () => txt }) })
    },
    Utilities: {
      formatDate: (d, tz, fmt) => {
        const dt = d instanceof Date ? d : new Date();
        const p2 = n => String(n).padStart(2, '0');
        const y = dt.getFullYear(), mo = p2(dt.getMonth() + 1), da = p2(dt.getDate()), h = p2(dt.getHours()), mi = p2(dt.getMinutes()), s = p2(dt.getSeconds());
        if (fmt === 'yyyy-MM') return y + '-' + mo;
        if (fmt === 'yyyy-MM-dd') return y + '-' + mo + '-' + da;
        if (fmt === 'yyyy-MM-dd HH:mm') return y + '-' + mo + '-' + da + ' ' + h + ':' + mi;
        if (fmt === 'yyyyMMdd_HHmm') return y + mo + da + '_' + h + mi;
        if (fmt === 'yyyyMMdd_HHmmss') return y + mo + da + '_' + h + mi + s;
        return y + '-' + mo + '-' + da + ' ' + h + ':' + mi + ':' + s;
      },
      base64EncodeWebSafe: (x) => Buffer.from(Array.isArray(x) ? Buffer.from(x) : String(x), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64DecodeWebSafe: (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64'),
      newBlob: (buf) => ({ getDataAsString: () => Buffer.from(buf).toString('utf8') }),
      computeHmacSha256Signature: (msg, sec) => Array.from(Buffer.from(String(msg) + ':' + String(sec)))
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        if (String(url).indexOf('kapi.kakao.com/v2/user/me') !== -1) {
          const auth = (opts && opts.headers && opts.headers.Authorization) || '';
          const tok = auth.replace(/^Bearer\s+/i, '').trim();
          const prof = kakaoProfileMap[tok];
          if (prof) return { getResponseCode: () => 200, getContentText: () => JSON.stringify(prof) };
          return { getResponseCode: () => 401, getContentText: () => '{"msg":"invalid token"}' };
        }
        return { getResponseCode: () => 200, getContentText: () => '{"ok":true}' };
      }
    }
  };

  vm.createContext(box);
  if (backendSrc) vm.runInContext(backendSrc, box);
  if (magnifierSrc) vm.runInContext(magnifierSrc, box);
  return { box, props, sheetData, sheetMeta, driveFiles, modalCalls, toastCalls, alertCalls, copyToCalls, menuItems, kakaoProfileMap, fakeSs };
}

async function run() {
  logs.push('=== V5.5 Bidirectional Archive & All-Sheet Descending Sort Verification Suite ===');

  const backendSrc = readUtf8('Backend_Proxy.gs');
  const magnifierSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const lbHtml = readUtf8('LandingBuilder.html');

  // [0] Static Integrity
  logs.push('\n[0] Static Integrity & V5.5 Badge / Menu Checks');
  assert(backendSrc.indexOf('`') === -1, 'Backend_Proxy.gs has 0 backticks');
  assert(magnifierSrc.indexOf('`') === -1, 'Sheet_ControlTower_Magnifier.gs has 0 backticks');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(backendSrc + magnifierSrc + lbHtml), '0 banned Kakao Alimtalk terms');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(backendSrc + magnifierSrc + lbHtml), '0 legacy gemini-1.5/2.0/2.5 text model references');
  assert(lbHtml.includes('고마워톡 조종석 <small>V10.1</small>'), 'LandingBuilder.html top badge updated to V7.4');
  assert(lbHtml.includes('gmt-hitl-v5.2') && lbHtml.includes('GOMAWARTALK_COCKPIT_SPEC'), 'LandingBuilder.html preserves gmt-hitl-v5.2 & GOMAWARTALK_COCKPIT_SPEC');

  // [1] V2.3 (19-col, 7 real edge rows) + Legacy History (V2.5 12-col) -> V5.5 (12 visible + _SYS_META) Lossless Direct Migration
  logs.push('\n[1] Scenario 1: V2.3(19-col, 7 edge rows) + Legacy History -> V5.5(12+_SYS_META) Lossless Migration & V5.4->V5.5 Upgrade');
  const tmpSb = createV55GasSandbox(backendSrc, magnifierSrc);
  const curYm = tmpSb.box.getCurrentYearMonth_();
  const [curYr, curMo] = curYm.split('-').map(n => parseInt(n, 10));
  const curMoIdx = curMo - 1;

  const prodHeaders19 = [
    '접수일시', 'kakao_user_id', '실명', '전화번호', '업종', '등급', '누적사용횟수', '당월사용횟수',
    '최근사용월(YYYY-MM)', '제안서고유URL', '세팅확정상태', '고객1회수정메모', '드라이브JSON링크',
    '파일ID', '진행상태·회로차단로그', '연동플랫폼', '잔여크레딧', '외부매핑상태', '🔍상세'
  ];
  const legacyHistHeaders = [
    '접수일시', 'kakao_user_id', '실명', '전화번호', '등급', '회차', '업종',
    '제안서고유URL', '드라이브JSON링크', '파일ID', '세팅확정상태', '고객수정메모'
  ];

  const prodInit = {
    고마워톡_통합관제탑: [
      ['고마워톡 통합 관제탑 (V2.3)', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['안내', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['메모', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      prodHeaders19,
      [new Date(curYr, curMoIdx, 5, 14, 30, 0), 4123456001, '오은진', '010-5555-1001', '수학공부방', 'Pro', 3, 2, new Date(curYr, curMoIdx, 1), 'https://example.com/Proposal.html?fileId=FID_OEJ', '세팅완료', '오은진 메모', 'https://drive.google.com/file/d/FID_OEJ/view', 'FID_OEJ', '[2026-12-05] 정상 접수', 'NATIVE', '-', '-', false],
      ['', '', '민건홍', '010-1111-0001', '병의원·클리닉', 'Pro', 0, 0, '', '', '미확인', '', '', '', '', 'NATIVE', '-', '-', false],
      ['', '', '김정은', '010-2222-0002', '필라테스', 'Pro', 2, 2, curYm, '', '미확인', '', '', '', '', 'NATIVE', '-', '-', false],
      [new Date(curYr, curMoIdx, 4, 11, 15, 0), 'ADMIN_LOCAL_TEST_01', '관리자(로컬테스트)', '01000000000', '수학공부방', 'Pro', 1, 1, curYm, '', '미확인', '', '', 'FID_DRIVE_ERR', '[2026-12-04] 관리자', 'NATIVE', '-', '-', false],
      [new Date(curYr, curMoIdx, 3, 9, 20, 0), 4123456009, '최성민', '', '카페', '가망고객', 1, 1, curYm, '', '미확인', '', '', '', '[2026-12-03] 최성민1', 'NATIVE', '-', '-', false],
      [new Date(curYr, curMoIdx, 2, 16, 45, 0), 4123456010, '최성민', '010-3333-0003', '영어학원', 'Starter', 1, 1, curYm, '', '결제·세팅요청', '최성민2 메모', '', '', '[2026-12-02] 최성민2', 'NATIVE', '-', '-', false],
      ['', '', '최성민', '010-4444-0004', '부동산', 'Starter', 0, 0, '', '', '미확인', '', '', '', '', 'NATIVE', '-', '-', false],
      ['', '', '', '', '', '가망고객', '', '', '', '', '미확인', '', '', '', '', '', '', '', false]
    ],
    캠페인접수이력: [
      legacyHistHeaders,
      [curYm + '-01 09:00:00', 'HIST_UID_1', '구이력고객A', '010-8888-0001', 'Pro', 1, '한의원', 'https://example.com/Proposal.html?fileId=FID_OLD_H1', 'https://drive.google.com/file/d/FID_OLD_H1/view', 'FID_OLD_H1', '세팅완료', '구이력 메모 A'],
      [curYm + '-04 18:20:00', 'HIST_UID_2', '구이력고객B', '010-8888-0002', 'Starter', 1, '피부과', 'https://example.com/Proposal.html?fileId=FID_OLD_H2', 'https://drive.google.com/file/d/FID_OLD_H2/view', 'FID_OLD_H2', '세팅완료', '구이력 메모 B']
    ]
  };
  const prodDriveMap = {
    FID_OEJ: { brand: { name: '오은진 수학공부방' }, partner_info: { kakao_nickname: '은진쌤' } },
    FID_OLD_H1: { brand: { name: '경희한의원' }, partner_info: { kakao_nickname: '경희원장' } },
    FID_OLD_H2: { brand: { name: '맑은피부과' }, partner_info: { kakao_nickname: '피부원장' } },
    FID_DRIVE_ERR: { __throw: 'Access denied' }
  };

  const sb1 = createV55GasSandbox(backendSrc, magnifierSrc, prodInit, { customDriveMap: prodDriveMap });
  const mig1 = sb1.box.migrateControlTowerToSimpleV5();

  const expectedCtrlHdrs = ['채널명', '역할', '성함', '카톡 닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '완료', '비고', '_SYS_META'];
  const expectedHistHdrs = ['채널명', '역할', '성함', '카톡 닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '관제탑 이동', '비고', '_SYS_META'];

  assert(mig1.ok === true && mig1.beforeCount === 7 && mig1.afterCount === 7 && mig1.migratedRows === 7 && mig1.visibleColumns === 12 && mig1.totalColumns === 13,
    'V2.3(19-col) -> V5.5(12+_SYS_META) direct migration preserves all 7/7 rows');
  assert(/^백업_V23_\d{8}_\d{4}$/.test(mig1.backupSheetName) && !!sb1.sheetData[mig1.backupSheetName],
    'Control Tower auto-backup tab created: ' + mig1.backupSheetName);
  assert(JSON.stringify(sb1.sheetData['고마워톡_통합관제탑'][3]) === JSON.stringify(expectedCtrlHdrs),
    'Control Tower Row 4 header matches exact V5.5 12 visible + _SYS_META spec (with 완료 col at K)');
  assert(sb1.sheetMeta['고마워톡_통합관제탑'].hiddenCols[13] === true && sb1.sheetMeta['고마워톡_통합관제탑'].frozenCols === 5,
    'Control Tower hides col 13 (_SYS_META) and freezes 5 columns up to 전화번호');
  assert(sb1.sheetMeta['고마워톡_통합관제탑'].checkboxes['5:10'] === true && sb1.sheetMeta['고마워톡_통합관제탑'].checkboxes['5:11'] === true,
    'Both 상세보기 (Col 10) and 완료 (Col 11) checkboxes inserted on Control Tower data rows');
  assert(sb1.sheetData['고마워톡_통합관제탑'][4][10] === false,
    '완료 checkbox defaults to FALSE after migration');

  assert(!!mig1.historyMigration && mig1.historyMigration.ok === true && mig1.historyMigration.migratedRows === 2,
    'Legacy 캠페인접수이력 auto-migrated alongside Control Tower (2/2 rows preserved)');
  assert(/^백업_이력_\d{8}_\d{4}$/.test(mig1.historyMigration.backupSheetName) && !!sb1.sheetData[mig1.historyMigration.backupSheetName],
    'Legacy 캠페인접수이력 backup tab created before conversion: ' + mig1.historyMigration.backupSheetName);
  assert(JSON.stringify(sb1.sheetData['캠페인접수이력'][0]) === JSON.stringify(expectedHistHdrs),
    '캠페인접수이력 Row 1 header unified to V5.5 12 visible + _SYS_META (with 관제탑 이동 col at K)');
  assert(sb1.sheetData['캠페인접수이력'][1][2] === '구이력고객B' && sb1.sheetData['캠페인접수이력'][2][2] === '구이력고객A',
    'Migrated 캠페인접수이력 sorted latest date first (04일 구이력고객B above 01일 구이력고객A)');
  assert(sb1.sheetData['캠페인접수이력'][1][0] === '맑은피부과' && sb1.sheetData['캠페인접수이력'][2][0] === '경희한의원',
    'Migrated 캠페인접수이력 restored 채널명 from Drive JSON');

  // Also test V5.4 (11 visible + _SYS_META = 12 cols) -> V5.5 (12 visible + _SYS_META = 13 cols) upgrade
  const v54Init = {
    고마워톡_통합관제탑: [
      ['타이틀'], ['안내'], ['메모'],
      ['채널명', '역할', '성함', '카톡 닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '비고', '_SYS_META'],
      ['V54치과', '👑 마스터', '박V54', '박닉', '01090001111', 'PRO', '2/10회', '결제·세팅요청', curYm + '-06 10:00', false, '기존 비고 보존', JSON.stringify({ schemaVersion: 5, kakaoId: 'U_V54', channelName: 'V54치과', role: '마스터', plan: 'Pro', personalTotalUsed: 2, personalMonthlyUsed: 2, lastUsedMonth: curYm, fileId: 'FID_V54_KEEP' })]
    ]
  };
  const sbV54 = createV55GasSandbox(backendSrc, magnifierSrc, v54Init);
  const migFromV54 = sbV54.box.migrateControlTowerToSimpleV5();
  assert(migFromV54.ok === true && migFromV54.migratedRows === 1 && migFromV54.totalColumns === 13,
    'V5.4(11+_SYS_META) -> V5.5(12+_SYS_META) lossless upgrade succeeds');
  const v54UpgradedRow = sbV54.sheetData['고마워톡_통합관제탑'][4];
  assert(v54UpgradedRow[10] === false && v54UpgradedRow[11] === '기존 비고 보존' && JSON.parse(v54UpgradedRow[12]).fileId === 'FID_V54_KEEP',
    'V5.4->V5.5 inserts 완료=false at Col K and shifts 비고(Col L) & _SYS_META(Col M) losslessly');

  // [2] Bidirectional Workflow: Control Tower [완료] -> History -> [관제탑 이동] -> Control Tower + list_paid + Both-Sheet Modals
  logs.push('\n[2] Scenario 2: Bidirectional [완료] <-> [관제탑 이동], Cockpit list_paid Sync & Both-Sheet Magnifier Modal');
  const sb2 = createV55GasSandbox(backendSrc, magnifierSrc);
  sb2.box.setupV23ControlTowerSheet();
  sb2.kakaoProfileMap['TOK_WF'] = {
    id: 'K_WF_1',
    kakao_account: { name: '김워크', phone_number: '+82 10-7777-1111', profile: { nickname: '워크원장' } }
  };
  const wfLogin = sb2.box.verifyUserAndQuota({ accessToken: 'TOK_WF', channelName: '워크한의원', plan: 'PRO' });
  const wfSub = sb2.box.handleSubmitCampaign_({
    userToken: wfLogin.userToken,
    payload: {
      partner_info: { channel_name: '워크한의원', owner_name: '김워크', sub_industry: '한의원' },
      meta: { brand_name: '워크한의원', concept_summary: '척추 교정 진단 캠페인' },
      tab1_basic_settings: { admin_title: '척추 교정 무료 진단' }
    }
  });
  sb2.box.handleConfirmProposal_({ fileId: wfSub.fileId, selectedPlan: 'Pro', settingMode: 'EDIT_ONCE', revisionMemo: '첫 문구 강조 부탁드립니다' });

  const listPaidBeforeArchive = JSON.parse(sb2.box.doGet({ parameter: { action: 'list_paid' } }).getContent());
  assert(listPaidBeforeArchive.ok === true && listPaidBeforeArchive.files.some(f => f.fileId === wfSub.fileId),
    'Before [완료]: active campaign appears in Cockpit doGet(action=list_paid)');

  // Check [완료] (Col 11) via onMagnifierSheetEdit
  const cSheet2 = sb2.fakeSs.getSheetByName('파트너캠페인관제탑');
  cSheet2.getRange(5, 11).setValue(true);
  sb2.box.onMagnifierSheetEdit({ range: cSheet2.getRange(5, 11), value: 'TRUE' });

  const cRowsAfterArchive = sb2.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(v => v !== '' && v !== false));
  const hRowsAfterArchive = sb2.sheetData['캠페인접수이력'].slice(1).filter(r => r && r.some(v => v !== '' && v !== false));
  assert(cRowsAfterArchive.length === 0 && hRowsAfterArchive.length === 1,
    'After [완료] check: row removed from Control Tower (0) and moved to 캠페인접수이력 (1)');
  const archivedRow = hRowsAfterArchive[0];
  const archivedMeta = JSON.parse(archivedRow[12]);
  assert(archivedRow[7] === '세팅완료' && archivedRow[10] === false && archivedMeta.prevSettingStatus === '결제·세팅요청' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(archivedMeta.completedAt),
    'Archived row has 세팅상태=세팅완료, 관제탑 이동=FALSE, _SYS_META.prevSettingStatus=결제·세팅요청 & completedAt recorded');
  assert(sb2.sheetMeta['캠페인접수이력'].rowHeights[2] === 36,
    'Archived row in 캠페인접수이력 keeps fixed 36px height');

  const listPaidAfterArchive = JSON.parse(sb2.box.doGet({ parameter: { action: 'list_paid' } }).getContent());
  assert(listPaidAfterArchive.ok === true && !listPaidAfterArchive.files.some(f => f.fileId === wfSub.fileId),
    'After [완료]: archived campaign is cleaned out from Cockpit list_paid active list');

  // Click [상세보기] (Col 10) inside 캠페인접수이력 -> Magnifier modal works identically!
  const hSheet2 = sb2.fakeSs.getSheetByName('캠페인접수이력');
  hSheet2.getRange(2, 10).setValue(true);
  sb2.box.onMagnifierSheetEdit({ range: hSheet2.getRange(2, 10), value: 'TRUE' });
  assert(sb2.modalCalls.length === 1 && hSheet2.getRange(2, 10).getValue() === false,
    '[상세보기] checkbox inside 캠페인접수이력 opens Magnifier modal and resets checkbox to FALSE');
  assert(sb2.modalCalls[0].html.includes('워크한의원') && sb2.modalCalls[0].html.includes(wfSub.fileId) && sb2.modalCalls[0].html.includes('첫 문구 강조 부탁드립니다'),
    'Magnifier modal in 캠페인접수이력 renders channel, fileId & revisionMemo from _SYS_META');

  // Check [관제탑 이동] (Col 11) in 캠페인접수이력 -> moves back to Control Tower & reappears in list_paid!
  hSheet2.getRange(2, 11).setValue(true);
  sb2.box.onMagnifierSheetEdit({ range: hSheet2.getRange(2, 11), value: 'TRUE' });

  const cRowsAfterRestore = sb2.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(v => v !== '' && v !== false));
  const hRowsAfterRestore = sb2.sheetData['캠페인접수이력'].slice(1).filter(r => r && r.some(v => v !== '' && v !== false));
  assert(cRowsAfterRestore.length === 1 && hRowsAfterRestore.length === 0,
    'After [관제탑 이동] check: row restored to Control Tower (1) and removed from 캠페인접수이력 (0)');
  const restoredRow = cRowsAfterRestore[0];
  assert(restoredRow[10] === false && restoredRow[7] === '결제·세팅요청' && JSON.parse(restoredRow[12]).fileId === wfSub.fileId,
    'Restored row resets 완료=FALSE, restores 세팅상태=결제·세팅요청, and preserves _SYS_META.fileId');

  const listPaidAfterRestore = JSON.parse(sb2.box.doGet({ parameter: { action: 'list_paid' } }).getContent());
  assert(listPaidAfterRestore.ok === true && listPaidAfterRestore.files.some(f => f.fileId === wfSub.fileId && f.confirmStatus === '결제·세팅요청'),
    'After [관제탑 이동]: restored campaign immediately reappears in Cockpit doGet(action=list_paid) for rework');

  // Also click [상세보기] inside Control Tower to verify both-sheet modal parity
  cSheet2.getRange(5, 10).setValue(true);
  sb2.box.onMagnifierSheetEdit({ range: cSheet2.getRange(5, 10), value: 'TRUE' });
  assert(sb2.modalCalls.length === 2 && sb2.modalCalls[1].html.includes('워크한의원') && sb2.modalCalls[1].html.includes(wfSub.fileId),
    '[상세보기] checkbox in Control Tower also opens Magnifier modal cleanly after restore');

  // [3] Multi-Campaign Preservation (최성민 PRO 5 consecutive submits) + Archive 1~4 + PRO Tier & 5/10 Quota + Re-login/Submit after 100% Archive
  logs.push('\n[3] Scenario 3: 최성민(PRO) 5 Consecutive Submits -> Individual fileId Preservation, Archive 1~4 -> PRO Tier & 5/10 Quota');
  const sb3 = createV55GasSandbox(backendSrc, magnifierSrc);
  sb3.box.setupV23ControlTowerSheet();
  sb3.kakaoProfileMap['TOK_CHOI'] = {
    id: 'K_CHOI_PRO',
    kakao_account: { name: '최성민', phone_number: '+82 10-5000-5000', profile: { nickname: '성민대표' } }
  };
  const choiLogin = sb3.box.verifyUserAndQuota({ accessToken: 'TOK_CHOI', channelName: '성민스튜디오', plan: 'PRO' });
  const choiFileIds = [];
  let choiLastSub = null;
  for (let i = 1; i <= 5; i++) {
    choiLastSub = sb3.box.handleSubmitCampaign_({
      userToken: choiLogin.userToken,
      payload: {
        partner_info: { channel_name: '성민스튜디오', owner_name: '최성민', sub_industry: '스튜디오' },
        meta: { brand_name: '성민스튜디오', concept_summary: '성민 캠페인 #' + i },
        tab1_basic_settings: { admin_title: '캠페인 ' + i + '회차' }
      }
    });
    assert(choiLastSub.ok === true, '최성민(PRO) campaign submit #' + i + '/5 succeeds');
    choiFileIds.push(choiLastSub.fileId);
  }

  const cSheet3 = sb3.fakeSs.getSheetByName('파트너캠페인관제탑');
  const choiActiveRows = sb3.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(v => v !== '' && v !== false));
  const activeFileIds = choiActiveRows.map(r => JSON.parse(r[12]).fileId);
  assert(choiActiveRows.length === 5 && choiFileIds.every(fid => activeFileIds.includes(fid)),
    'All 5 consecutive campaigns preserved as 5 distinct rows with unique fileIds (0 overwrite loss)');
  assert(choiLastSub.quota.used === 5 && choiLastSub.quota.remaining === 5 && choiActiveRows.every(r => r[6] === '5/10회'),
    'All 5 rows display synced 5/10회 and quota reports used=5, remaining=5');

  // Archive campaigns #1 ~ #4 (find each by fileId and check 완료)
  for (let i = 0; i < 4; i++) {
    const targetFid = choiFileIds[i];
    const rowIdx = sb3.sheetData['파트너캠페인관제탑'].findIndex((r, idx) => idx >= 4 && r[12] && JSON.parse(r[12]).fileId === targetFid) + 1;
    assert(rowIdx >= 5, 'Located campaign #' + (i + 1) + ' (' + targetFid + ') in Control Tower at row ' + rowIdx);
    cSheet3.getRange(rowIdx, 11).setValue(true);
    sb3.box.onMagnifierSheetEdit({ range: cSheet3.getRange(rowIdx, 11), value: 'TRUE' });
  }

  const cAfter4 = sb3.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(v => v !== '' && v !== false));
  const hAfter4 = sb3.sheetData['캠페인접수이력'].slice(1).filter(r => r && r.some(v => v !== '' && v !== false));
  assert(cAfter4.length === 1 && JSON.parse(cAfter4[0][12]).fileId === choiFileIds[4] && hAfter4.length === 4,
    'After archiving #1~#4: Control Tower holds #5 (1 row) and 캠페인접수이력 holds #1~#4 (4 rows)');
  assert(cAfter4[0][5] === 'PRO' && cAfter4[0][6] === '5/10회' && hAfter4.every(r => r[6] === '5/10회'),
    'Both Control Tower and 캠페인접수이력 keep PRO tier and synced 5/10회 display');

  // Now archive #5 too -> 0 rows in Control Tower, 5 rows in History!
  cSheet3.getRange(5, 11).setValue(true);
  sb3.box.onMagnifierSheetEdit({ range: cSheet3.getRange(5, 11), value: 'TRUE' });
  const cAfterAll5 = sb3.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(v => v !== '' && v !== false));
  assert(cAfterAll5.length === 0, 'After archiving #5: Control Tower has 0 rows for 최성민');

  // Re-login via verifyUserAndQuota -> MUST inherit PRO + 마스터 + 성민스튜디오 from History (NO 가망고객 reset!) & used=5/10
  const choiReLogin = sb3.box.verifyUserAndQuota({ accessToken: 'TOK_CHOI' });
  assert(choiReLogin.ok === true && choiReLogin.quota.tier === 'Pro' && choiReLogin.user.role === '마스터' && choiReLogin.user.channelName === '성민스튜디오',
    'Re-login with 0 Control Tower rows inherits PRO, 마스터 & 성민스튜디오 from 캠페인접수이력 (no 가망고객 reset)');
  assert(choiReLogin.quota.used === 5 && choiReLogin.quota.remaining === 5,
    'Re-login accurately calculates 5/10회 from 5 archived campaigns in 캠페인접수이력');

  // Submit 6th campaign -> fills the single login row in place (0 ghost rows!)
  const choiSub6 = sb3.box.handleSubmitCampaign_({
    userToken: choiReLogin.userToken,
    payload: { partner_info: { channel_name: '성민스튜디오', owner_name: '최성민' }, meta: { brand_name: '성민스튜디오' } }
  });
  const cAfter6 = sb3.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(v => v !== '' && v !== false));
  const hAfter6 = sb3.sheetData['캠페인접수이력'].slice(1).filter(r => r && r.some(v => v !== '' && v !== false));
  assert(choiSub6.ok === true && choiSub6.quota.used === 6 && choiSub6.quota.remaining === 4,
    '6th submit after full archive succeeds with combined quota 6/10');
  assert(cAfter6.length === 1 && JSON.parse(cAfter6[0][12]).fileId === choiSub6.fileId && cAfter6[0][6] === '6/10회' && hAfter6.every(r => r[6] === '6/10회'),
    'Control Tower has exactly 1 active row (0 ghost rows) and both sheets sync to 6/10회');

  // [4] PRO Same Channel: Master (6 split across Control + History) + Admin (4 in History) = 10/10 & 11th Blocked
  logs.push('\n[4] Scenario 4: PRO Channel Master(6 split Control+History) + Admin(4 in History) = 10/10 & 11th Blocked');
  const sb4 = createV55GasSandbox(backendSrc, magnifierSrc);
  sb4.box.setupV23ControlTowerSheet();
  sb4.kakaoProfileMap['TOK_M'] = { id: 'K_TEAM_M', kakao_account: { name: '장희지', phone_number: '+82 10-1111-9001', profile: { nickname: '희지원장' } } };
  sb4.kakaoProfileMap['TOK_A'] = { id: 'K_TEAM_A', kakao_account: { name: '박조교', phone_number: '+82 10-2222-9002', profile: { nickname: '조교박' } } };

  const tmLogin = sb4.box.verifyUserAndQuota({ accessToken: 'TOK_M', channelName: '희지수학학원', plan: 'PRO' });
  const taLogin = sb4.box.verifyUserAndQuota({ accessToken: 'TOK_A', channelName: '희지 수학학원' });
  assert(tmLogin.user.role === '마스터' && taLogin.user.role === '관리자' && taLogin.quota.tier === 'Pro',
    'Same PRO channel maps Master & Admin cleanly');

  const cSheet4 = sb4.fakeSs.getSheetByName('파트너캠페인관제탑');
  const mFids = [];
  for (let i = 1; i <= 6; i++) {
    const r = sb4.box.handleSubmitCampaign_({ userToken: tmLogin.userToken, payload: { partner_info: { channel_name: '희지수학학원', owner_name: '장희지' } } });
    mFids.push(r.fileId);
  }
  // Archive 4 of Master's 6 rows to History (leaving 2 in Control Tower, 4 in History)
  for (let i = 0; i < 4; i++) {
    const rIdx = sb4.sheetData['파트너캠페인관제탑'].findIndex((r, idx) => idx >= 4 && r[12] && JSON.parse(r[12]).fileId === mFids[i]) + 1;
    cSheet4.getRange(rIdx, 11).setValue(true);
    sb4.box.onMagnifierSheetEdit({ range: cSheet4.getRange(rIdx, 11), value: 'TRUE' });
  }

  // Admin submits 4 times and archives ALL 4 to History!
  const aFids = [];
  for (let i = 1; i <= 4; i++) {
    const r = sb4.box.handleSubmitCampaign_({ userToken: taLogin.userToken, payload: { partner_info: { channel_name: '희지 수학학원', owner_name: '박조교' } } });
    assert(r.ok === true, 'Admin submit #' + i + '/4 succeeds (combined ' + (6 + i) + '/10)');
    aFids.push(r.fileId);
  }
  for (let i = 0; i < 4; i++) {
    const rIdx = sb4.sheetData['파트너캠페인관제탑'].findIndex((r, idx) => idx >= 4 && r[12] && JSON.parse(r[12]).fileId === aFids[i]) + 1;
    cSheet4.getRange(rIdx, 11).setValue(true);
    sb4.box.onMagnifierSheetEdit({ range: cSheet4.getRange(rIdx, 11), value: 'TRUE' });
  }

  // Verify Control Tower has 2 Master rows, History has 4 Master + 4 Admin = 8 rows
  const c4Rows = sb4.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(v => v !== '' && v !== false));
  const h4Rows = sb4.sheetData['캠페인접수이력'].slice(1).filter(r => r && r.some(v => v !== '' && v !== false));
  assert(c4Rows.length === 2 && h4Rows.length === 8,
    'Split distribution verified: Control Tower=2 (Master), History=8 (4 Master + 4 Admin)');
  assert(c4Rows.every(r => r[6] === '10/10회 (본인 6)'),
    'Control Tower Master rows show combined "10/10회 (본인 6)" (actual: ' + c4Rows[0][6] + ')');
  const h4AdminRows = h4Rows.filter(r => r[2] === '박조교');
  assert(h4AdminRows.length === 4 && h4AdminRows.every(r => r[6] === '10/10회 (본인 4)'),
    'History Admin rows show combined "10/10회 (본인 4)" (actual: ' + (h4AdminRows[0] && h4AdminRows[0][6]) + ')');

  // 11th submit by BOTH Master and Admin MUST be blocked (0 new Drive files!)
  const filesBefore11 = sb4.driveFiles.length;
  const m11 = sb4.box.handleSubmitCampaign_({ userToken: tmLogin.userToken, payload: { partner_info: { channel_name: '희지수학학원', owner_name: '장희지' } } });
  const a11 = sb4.box.handleSubmitCampaign_({ userToken: taLogin.userToken, payload: { partner_info: { channel_name: '희지 수학학원', owner_name: '박조교' } } });
  const aReVerify = sb4.box.verifyUserAndQuota({ accessToken: 'TOK_A' });
  assert(m11.ok === false && m11.quotaExceeded === true && m11.quota.channelUsed === 10 && m11.quota.masterUsed === 6 && m11.quota.adminUsed === 4,
    '11th submit by Master blocked with cross-sheet 10/10 (master=6, admin=4)');
  assert(a11.ok === false && a11.quotaExceeded === true && aReVerify.allowed === false && aReVerify.quota.tier === 'Pro',
    '11th submit by Admin blocked & Admin verifyUserAndQuota inherits PRO and returns allowed=false');
  assert(sb4.driveFiles.length === filesBefore11, '0 Drive files created on blocked 11th submissions');

  // [5] All Operational Sheets Descending Sort (Latest Date on Top) + Menu Item + Backup Tab Preservation
  logs.push('\n[5] Scenario 5: All Operational Sheets Latest-Date-First Descending Sort & Menu Registration');
  const sb5 = createV55GasSandbox(backendSrc, magnifierSrc, {
    고마워톡_통합관제탑: [
      ['타이틀'], ['안내'], ['메모'],
      expectedCtrlHdrs,
      ['A채널', '👑 마스터', '김옛날', '닉1', '01010000001', 'PRO', '1/10회', '미확인', '2026-12-01 09:00', false, false, '', JSON.stringify({ kakaoId: 'U1', channelName: 'A채널', role: '마스터', plan: 'Pro', fileId: 'F_A1', v55RowMode: 'CAMPAIGN' })],
      ['A채널', '👑 마스터', '김최신', '닉1', '01010000001', 'PRO', '2/10회', '미확인', '2026-12-08 15:00', false, false, '', JSON.stringify({ kakaoId: 'U1', channelName: 'A채널', role: '마스터', plan: 'Pro', fileId: 'F_A2', v55RowMode: 'CAMPAIGN' })],
      ['A채널', '↳ 관리자', '박관리', '닉2', '01010000002', 'PRO', '1/10회', '미확인', '2026-12-09 18:00', false, false, '', JSON.stringify({ kakaoId: 'U2', channelName: 'A채널', role: '관리자', plan: 'Pro', fileId: 'F_A3', v55RowMode: 'CAMPAIGN' })],
      ['', '👑 마스터', '사전등록자', '', '01010000003', 'PRO', '0/10회', '미확인', '', false, false, '', JSON.stringify({ kakaoId: '', channelName: '', role: '마스터', plan: 'Pro' })],
      ['B채널', '👑 마스터', '이중간', '닉3', '01010000004', 'Starter', '1/2회', '미확인', '2026-12-05 12:00', false, false, '', JSON.stringify({ kakaoId: 'U3', channelName: 'B채널', role: '마스터', plan: 'Starter', fileId: 'F_B1', v55RowMode: 'CAMPAIGN' })]
    ],
    캠페인접수이력: [
      expectedHistHdrs,
      ['구채널', '👑 마스터', '과거건', '', '01020000001', 'Starter', '1/2회', '세팅완료', '2026-12-02 10:00', false, false, '', JSON.stringify({ kakaoId: 'H1', fileId: 'FH_1', v55RowMode: 'CAMPAIGN' })],
      ['공백건', '👑 마스터', '날짜없음', '', '01020000002', 'Starter', '0/2회', '세팅완료', '', false, false, '', JSON.stringify({ kakaoId: 'H2' })],
      ['신채널', '👑 마스터', '최신건', '', '01020000003', 'PRO', '1/10회', '세팅완료', '2026-12-09 21:30', false, false, '', JSON.stringify({ kakaoId: 'H3', fileId: 'FH_3', v55RowMode: 'CAMPAIGN' })]
    ],
    AI토큰과금장부: [
      ['기록일시', '회계트랙', '유형', '모델', '등급', '사용자ID', '입력토큰', '출력토큰', '추론토큰', '총토큰', '이미지장수', '예상USD', '예상KRW'],
      ['2026-12-01 08:00:00', 'FREE_FUNNEL', 'TEXT', 'models/gemini-3.8-flash', '가망고객', 'U_OLD', 100, 50, 0, 150, 0, 0.001, 1.45],
      ['2026-12-09 20:15:00', 'PAID_PRODUCTION', 'IMAGE', 'models/imagen-4.0-fast-generate-001', 'ADMIN', 'U_NEW', 0, 0, 0, 0, 1, 0.04, 58],
      ['2026-12-05 12:30:00', 'FREE_FUNNEL', 'TEXT', 'models/gemini-3.8-flash', '가망고객', 'U_MID', 200, 100, 0, 300, 0, 0.002, 2.9]
    ],
    파트너제보함: [
      ['접수일시', '제보유형', '화면·단계', '파트너정보', '업종·컨텍스트요약', '한줄메모', '카톡인앱여부', '블랙박스JSON', '처리상태'],
      ['2026-12-02 09:00:00', 'UI오류', 'STEP2', '이전제보', '-', '메모1', 'N', '{}', '접수'],
      ['2026-12-09 22:00:00', '문구불일치', 'STEP3', '최신제보', '-', '메모2', 'Y', '{}', '접수']
    ],
    백업_V23_20261209_2200: [
      ['접수일시', '실명'],
      ['2026-12-01 08:00:00', '백업원본1'],
      ['2026-12-09 22:00:00', '백업원본2']
    ]
  });

  sb5.box.onOpen();
  assert(sb5.menuItems.some(m => m.label.includes('전체 시트 최신 날짜순 정렬') && m.fn === 'sortAllOperationalSheetsMenu'),
    'Menu registers [🔄 전체 시트 최신 날짜순 정렬] -> sortAllOperationalSheetsMenu');

  const sortAllRes = sb5.box.sortAllOperationalSheetsMenu();
  assert(sortAllRes.ok === true && sortAllRes.totalSortedSheets === 4,
    'sortAllOperationalSheetsMenu sorts all 4 operational sheets (Control, History, Billing, Reports)');

  // Verify Control Tower: A채널(latest 12-09) -> Master latest(12-08 김최신) above Master older(12-01 김옛날) -> Admin(12-09 박관리) -> B채널(12-05) -> blank date(사전등록자)
  const c5 = sb5.sheetData['고마워톡_통합관제탑'].slice(4, 9);
  assert(c5[0][2] === '김최신' && c5[1][2] === '김옛날' && c5[2][2] === '박관리' && c5[3][2] === '이중간' && c5[4][2] === '사전등록자',
    'Control Tower sorted: Channel latest desc -> Master(latest desc) -> Admin -> Older channel -> Blank-date bottom');

  // Verify History: 12-09 최신건 -> 12-02 과거건 -> blank 날짜없음
  const h5 = sb5.sheetData['캠페인접수이력'].slice(1, 4);
  assert(h5[0][2] === '최신건' && h5[1][2] === '과거건' && h5[2][2] === '날짜없음',
    '캠페인접수이력 sorted latest date on top (2026-12-09 -> 2026-12-02 -> blank)');

  // Verify Billing Ledger: 12-09 U_NEW -> 12-05 U_MID -> 12-01 U_OLD
  const b5 = sb5.sheetData['AI토큰과금장부'].slice(1, 4);
  assert(b5[0][5] === 'U_NEW' && b5[1][5] === 'U_MID' && b5[2][5] === 'U_OLD',
    'AI토큰과금장부 sorted latest date on top (2026-12-09 -> 2026-12-05 -> 2026-12-01)');

  // Verify Partner Reports: 12-09 최신제보 -> 12-02 이전제보
  const r5 = sb5.sheetData['파트너제보함'].slice(1, 3);
  assert(r5[0][3] === '최신제보' && r5[1][3] === '이전제보',
    '파트너제보함 sorted latest date on top (2026-12-09 -> 2026-12-02)');

  // Verify Backup Tab was NOT modified
  const bk5 = sb5.sheetData['백업_V23_20261209_2200'].slice(1, 3);
  assert(bk5[0][1] === '백업원본1' && bk5[1][1] === '백업원본2',
    'Backup tab (백업_V23_...) is untouched by operational sheet sorting');

  // Verify auto-sort on new billing entry & new report entry (newest lands at Row 2!)
  sb5.box.recordBillingUsage_({ track: 'PAID_PRODUCTION', kind: 'IMAGE', model: 'models/imagen-4.0-fast-generate-001', tier: 'ADMIN', userId: 'LATEST_BILL_NOW', imageCount: 1 });
  assert(sb5.sheetData['AI토큰과금장부'][1][5] === 'LATEST_BILL_NOW',
    'Newly logged billing entry automatically placed at top data row (Row 2)');

  sb5.box.handleReportIssue_({ reasonType: 'ui_bug', reasonLabel: '버튼 오류', memo: '최신 현장 제보', contactName: '최신제보자' });
  assert(sb5.sheetData['파트너제보함'][1][5] === '최신 현장 제보',
    'Newly submitted partner report automatically placed at top data row (Row 2)');

  logs.push('\n=== V5.5 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V5.5 TEST CRASH:', err);
  process.exit(1);
});
