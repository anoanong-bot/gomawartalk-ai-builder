/**
 * tests/test_v71_control_tower_admin_dropdown.js
 * 고마워톡 V7.1 관제탑 F열 드롭다운 'PRO(운영자)'·'운영자' 영구 추가,
 * 라벨 보존(덮어쓰기 차단), A1 V7.1 / F3 안내 / PRO 집계 수식 / 조건부 서식 정합화 회귀 테스트
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const backendSrc = fs.readFileSync(path.join(ROOT, 'Backend_Proxy.gs'), 'utf8');
const magnifierSrc = fs.readFileSync(path.join(ROOT, 'Sheet_ControlTower_Magnifier.gs'), 'utf8');
const botHtml = fs.readFileSync(path.join(ROOT, 'InterviewBot.html'), 'utf8');

const EXPECTED_PLAN_OPTIONS = ['가망고객', 'Starter', 'PRO', 'PRO(운영자)', '운영자'];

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

function sameList(actual, expected) {
  if (!Array.isArray(actual) || actual.length !== expected.length) return false;
  for (let i = 0; i < expected.length; i++) {
    if (actual[i] !== expected[i]) return false;
  }
  return true;
}

function evalCountIfFormula(formula, colFValues) {
  const regex = /COUNTIF\(\s*F5:F\s*,\s*"([^"]+)"\s*\)/g;
  let total = 0;
  let m;
  while ((m = regex.exec(formula)) !== null) {
    const target = m[1];
    for (let i = 0; i < colFValues.length; i++) {
      if (String(colFValues[i] || '') === target) total++;
    }
  }
  return total;
}

function createGasSandbox(opts) {
  const options = opts || {};
  const sheetData = {};
  const sheetOrder = [];
  const validations = {}; // sheetName -> { "r,c": dvObj }
  const condRules = {};   // sheetName -> [ruleObj]
  const props = Object.assign({
    TOKEN_SIGNING_SECRET: 'v71-dropdown-test-secret',
    SPREADSHEET_ID: 'SPREADSHEET_V71_DROPDOWN'
  }, options.scriptProps || {});

  function ensureSheetStore(name) {
    if (!sheetData[name]) {
      sheetData[name] = [];
      sheetOrder.push(name);
    }
    if (!validations[name]) validations[name] = {};
    if (!condRules[name]) condRules[name] = [];
  }

  function createRange(sheetName, r, c, numRows, numCols) {
    ensureSheetStore(sheetName);
    return {
      getRow() { return r; },
      getColumn() { return c; },
      getNumRows() { return numRows; },
      getNumColumns() { return numCols; },
      getSheet() { return getSheetObj(sheetName); },
      getValues() {
        const rows = sheetData[sheetName] || [];
        const out = [];
        for (let i = 0; i < numRows; i++) {
          const src = rows[r - 1 + i] || [];
          const rowOut = [];
          for (let j = 0; j < numCols; j++) {
            rowOut.push(src[c - 1 + j] !== undefined ? src[c - 1 + j] : '');
          }
          out.push(rowOut);
        }
        return out;
      },
      getValue() {
        const vals = this.getValues();
        return (vals[0] && vals[0][0] !== undefined) ? vals[0][0] : '';
      },
      setValues(vals) {
        for (let i = 0; i < vals.length; i++) {
          const ri = r - 1 + i;
          if (!sheetData[sheetName][ri]) sheetData[sheetName][ri] = [];
          for (let j = 0; j < vals[i].length; j++) {
            sheetData[sheetName][ri][c - 1 + j] = vals[i][j];
          }
        }
        return this;
      },
      setValue(v) {
        const ri = r - 1;
        if (!sheetData[sheetName][ri]) sheetData[sheetName][ri] = [];
        sheetData[sheetName][ri][c - 1] = v;
        return this;
      },
      setDataValidation(rule) {
        const spanR = Math.min(numRows, 30);
        for (let i = 0; i < spanR; i++) {
          for (let j = 0; j < numCols; j++) {
            validations[sheetName][(r + i) + ',' + (c + j)] = rule;
          }
        }
        return this;
      },
      getDataValidation() {
        return validations[sheetName][r + ',' + c] || null;
      },
      clearDataValidations() {
        validations[sheetName] = {};
        return this;
      },
      clearContent() { return this; },
      setNumberFormat() { return this; },
      setBackground() { return this; },
      setBackgrounds() { return this; },
      setFontColor() { return this; },
      setFontWeight() { return this; },
      setFontSize() { return this; },
      setHorizontalAlignment() { return this; },
      setVerticalAlignment() { return this; },
      setWrap() { return this; },
      setWrapStrategy() { return this; },
      insertCheckboxes() { return this; }
    };
  }

  function getSheetObj(name) {
    ensureSheetStore(name);
    return {
      getName() { return name; },
      getParent() { return ssObj; },
      getLastRow() {
        const rows = sheetData[name] || [];
        for (let i = rows.length - 1; i >= 0; i--) {
          if (rows[i] && rows[i].some(v => v !== '' && v !== null && v !== undefined)) return i + 1;
        }
        return 0;
      },
      getLastColumn() {
        const rows = sheetData[name] || [];
        let max = 0;
        for (let i = 0; i < rows.length; i++) {
          if (rows[i] && rows[i].length > max) max = rows[i].length;
        }
        return max || 13;
      },
      getMaxRows() { return Math.max(1000, this.getLastRow() + 20); },
      getMaxColumns() { return Math.max(13, this.getLastColumn()); },
      getRange(r, c, nr, nc) {
        return createRange(name, r, c, nr || 1, nc || 1);
      },
      insertRowsAfter() {},
      insertColumnsAfter() {},
      deleteColumns() {},
      deleteRow(rowNum) {
        if (sheetData[name] && rowNum >= 1 && rowNum <= sheetData[name].length) {
          sheetData[name].splice(rowNum - 1, 1);
        }
      },
      setRowHeight() {},
      setRowHeights() {},
      setColumnWidth() {},
      setFrozenRows() {},
      setFrozenColumns() {},
      hideColumns() {},
      copyTo(targetSs) {
        const copyName = name + '_copy_' + Date.now();
        sheetData[copyName] = JSON.parse(JSON.stringify(sheetData[name] || []));
        sheetOrder.push(copyName);
        validations[copyName] = {};
        condRules[copyName] = [];
        return {
          setName(newName) {
            sheetData[newName] = sheetData[copyName];
            delete sheetData[copyName];
            validations[newName] = {};
            condRules[newName] = [];
            sheetOrder.push(newName);
          }
        };
      },
      getConditionalFormatRules() {
        return (condRules[name] || []).slice();
      },
      setConditionalFormatRules(rules) {
        condRules[name] = (rules || []).slice();
      }
    };
  }

  const ssObj = {
    getSheetByName(name) {
      return sheetData[name] ? getSheetObj(name) : null;
    },
    insertSheet(name) {
      ensureSheetStore(name);
      return getSheetObj(name);
    },
    getSheets() {
      return sheetOrder.filter(n => !!sheetData[n]).map(n => getSheetObj(n));
    },
    toast() {}
  };

  const sandbox = {
    console,
    Math, Date, JSON, RegExp, Object, Array, String, Number, Boolean, Error,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    Logger: { log() {} },
    Utilities: {
      formatDate(d, tz, fmt) {
        const kst = new Date(d.getTime() + 9 * 3600 * 1000);
        const y = String(kst.getUTCFullYear());
        const mo = String(kst.getUTCMonth() + 1).padStart(2, '0');
        const da = String(kst.getUTCDate()).padStart(2, '0');
        const hh = String(kst.getUTCHours()).padStart(2, '0');
        const mi = String(kst.getUTCMinutes()).padStart(2, '0');
        if (fmt === 'yyyy-MM') return y + '-' + mo;
        if (fmt === 'yyyyMMdd_HHmm') return y + mo + da + '_' + hh + mi;
        return y + '-' + mo + '-' + da + ' ' + hh + ':' + mi;
      }
    },
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty(k) { return props[k] !== undefined ? props[k] : null; },
          setProperty(k, v) { props[k] = String(v); }
        };
      }
    },
    SpreadsheetApp: {
      WrapStrategy: { CLIP: 'CLIP' },
      DataValidationCriteria: { CHECKBOX: 'CHECKBOX', VALUE_IN_LIST: 'VALUE_IN_LIST' },
      getActiveSpreadsheet() { return ssObj; },
      openById() { return ssObj; },
      flush() {},
      getUi() { return { alert() {}, ButtonSet: { OK: 'OK' }, showModalDialog() {} }; },
      newDataValidation() {
        const state = { values: [], showDropdown: true, allowInvalid: false, helpText: '' };
        return {
          requireValueInList(list, showDropdown) {
            state.values = Array.isArray(list) ? list.slice() : [];
            state.showDropdown = !!showDropdown;
            return this;
          },
          setAllowInvalid(flag) { state.allowInvalid = !!flag; return this; },
          setHelpText(txt) { state.helpText = String(txt || ''); return this; },
          build() {
            return {
              values: state.values.slice(),
              allowInvalid: state.allowInvalid,
              helpText: state.helpText,
              getCriteriaType() { return 'VALUE_IN_LIST'; },
              getCriteriaValues() { return [state.values.slice(), state.showDropdown]; }
            };
          }
        };
      },
      newConditionalFormatRule() {
        const ruleState = { textEq: '', bg: '', fg: '', bold: false, ranges: [] };
        return {
          whenTextEqualTo(txt) { ruleState.textEq = String(txt || ''); return this; },
          setBackground(bg) { ruleState.bg = bg; return this; },
          setFontColor(fg) { ruleState.fg = fg; return this; },
          setBold(b) { ruleState.bold = !!b; return this; },
          setRanges(rgs) { ruleState.ranges = Array.isArray(rgs) ? rgs.slice() : []; return this; },
          build() {
            return {
              textEq: ruleState.textEq,
              bg: ruleState.bg,
              fg: ruleState.fg,
              bold: ruleState.bold,
              getRanges() { return ruleState.ranges.slice(); }
            };
          }
        };
      }
    },
    HtmlService: {
      createHtmlOutput(html) {
        return { _html: html, setWidth() { return this; }, setHeight() { return this; } };
      }
    }
  };

  vm.createContext(sandbox);
  if (options.loadBackend !== false) {
    vm.runInContext(backendSrc, sandbox, { filename: 'Backend_Proxy.gs' });
  }
  if (options.loadMagnifier) {
    vm.runInContext(magnifierSrc, sandbox, { filename: 'Sheet_ControlTower_Magnifier.gs' });
  }

  return { sandbox, ssObj, sheetData, validations, condRules, getSheetObj };
}

console.log('=== [V7.1] 관제탑 F열 운영자 드롭다운 · 라벨 보존 · 헤더/KPI/서식 정합화 회귀 테스트 ===');

// -----------------------------------------------------------------------------
// 1. F열 DataValidation 허용 목록 5종 전수 검증
// -----------------------------------------------------------------------------
console.log('\n[1] Backend_Proxy.gs & Sheet_ControlTower_Magnifier.gs F열 DataValidation 5종 검증');
{
  const envB = createGasSandbox({ loadBackend: true, loadMagnifier: false });
  const sb = envB.sandbox;

  assert(
    sameList(sb.PLAN_OPTIONS_V71, EXPECTED_PLAN_OPTIONS),
    'Backend_Proxy.gs PLAN_OPTIONS_V71이 5종 표준 배열과 100% 일치'
  );

  // setupV23ControlTowerSheet 실행 시 F열 전체 드롭다운이 5종으로 생성되는지 검증
  sb.setupV23ControlTowerSheet();
  const cSheet = envB.ssObj.getSheetByName('파트너캠페인관제탑');
  const dvRow5 = cSheet.getRange(5, 6).getDataValidation();
  assert(
    dvRow5 && sameList(dvRow5.getCriteriaValues()[0], EXPECTED_PLAN_OPTIONS),
    'setupV23ControlTowerSheet() F열 DataValidation에 5종 모두 포함'
  );

  // ensureRowDropdowns_ 실행 시 5종 적용 검증
  sb.ensureRowDropdowns_(cSheet, 7);
  const dvRow7 = cSheet.getRange(7, 6).getDataValidation();
  assert(
    dvRow7 && sameList(dvRow7.getCriteriaValues()[0], EXPECTED_PLAN_OPTIONS),
    'ensureRowDropdowns_() F열 DataValidation에 5종 모두 포함'
  );

  // 구형 3종 드롭다운이 남아있는 시트에서 ensurePlanValidationV71_ 실행 시 5종으로 자동 업그레이드 검증
  const oldRule = sb.SpreadsheetApp.newDataValidation()
    .requireValueInList(['가망고객', 'Starter', 'PRO'], true)
    .setAllowInvalid(false)
    .build();
  cSheet.getRange(5, 6, 10, 1).setDataValidation(oldRule);
  const upgraded = sb.ensurePlanValidationV71_(cSheet, 5);
  const dvUpgraded = cSheet.getRange(5, 6).getDataValidation();
  assert(
    upgraded === true && dvUpgraded && sameList(dvUpgraded.getCriteriaValues()[0], EXPECTED_PLAN_OPTIONS),
    'ensurePlanValidationV71_()가 구형 3종 드롭다운을 5종으로 자동 업그레이드'
  );

  // 정적 검증: 구형 3종 F열 requireValueInList 잔존 여부
  const legacy3Backend = backendSrc.match(/requireValueInList\(\s*\[TIER_LEAD\s*,\s*TIER_STARTER\s*,\s*(?:PLAN_DISPLAY_PRO|TIER_PRO)\]/g) || [];
  assert(legacy3Backend.length === 0, 'Backend_Proxy.gs 내 구형 3종 F열 DataValidation 잔존 0건');

  // Standalone Sheet_ControlTower_Magnifier.gs 검증
  const envM = createGasSandbox({ loadBackend: false, loadMagnifier: true });
  const sm = envM.sandbox;
  assert(
    sameList(sm.MAG_PLAN_OPTIONS_V71, EXPECTED_PLAN_OPTIONS),
    'Sheet_ControlTower_Magnifier.gs MAG_PLAN_OPTIONS_V71이 5종 표준 배열과 100% 일치'
  );
  const mSheet = envM.ssObj.insertSheet('파트너캠페인관제탑');
  mSheet.getRange(1, 1, 1, 13).setValues([['고마워톡 통합 관제탑 (V5.5)', '총 활성건', '=COUNTA(C5:C)', '가망고객', '=COUNTIF(F5:F,"가망고객")', 'Starter', '=COUNTIF(F5:F,"Starter")', 'PRO', '=COUNTIF(F5:F,"PRO")', '세팅완료', '=COUNTIF(H5:H,"세팅완료")', '', '']]);
  mSheet.getRange(3, 1, 1, 13).setValues([['드롭다운 안내', 'B열 역할: 👑 마스터 / ↳ 관리자', '', 'F열 플랜: 가망고객 / Starter / PRO', '', '', '', '', '', '', '', '', '']]);
  mSheet.getRange(4, 1, 1, 13).setValues([sm.MAG_HEADERS_V5]);
  sm.magEnsurePlanValidationV71_(mSheet, 5);
  const mDv5 = mSheet.getRange(5, 6).getDataValidation();
  assert(
    mDv5 && sameList(mDv5.getCriteriaValues()[0], EXPECTED_PLAN_OPTIONS),
    'magEnsurePlanValidationV71_() F열 DataValidation에 5종 모두 포함'
  );
}

// -----------------------------------------------------------------------------
// 2. 동기화/정렬/재구성/마이그레이션/onEdit 후 PRO(운영자) & 운영자 라벨 보존 검증
// -----------------------------------------------------------------------------
console.log('\n[2] 자동 동기화·정렬·재구성·onEdit 후 PRO(운영자)·운영자 라벨 보존 및 유효성 검증');
{
  // 2-A. Backend_Proxy.gs 전체 파이프라인 검증
  const envB = createGasSandbox({ loadBackend: true, loadMagnifier: false });
  const sb = envB.sandbox;
  sb.setupV23ControlTowerSheet();
  const cSheet = envB.ssObj.getSheetByName('파트너캠페인관제탑');
  const hSheet = sb.ensureCampaignHistorySheet_(envB.ssObj);

  const rowOp1 = [
    '고마워톡운영팀', '👑 마스터', '김운영', '운영닉', '01011112222',
    'PRO(운영자)', '1/10회', '시안검토중', '2026-12-12 09:00', false, false, '',
    JSON.stringify({ kakaoId: 'K_OP_1', channelName: '고마워톡운영팀', role: '마스터', plan: 'Pro', rawPlan: 'PRO(운영자)', isAdminOperator: true, fileId: 'FILE_OP_1', personalMonthlyUsed: 1, personalTotalUsed: 1, lastUsedMonth: '2026-12' })
  ];
  const rowOp2 = [
    '고마워톡본사', '👑 마스터', '박운영', '본사닉', '01033334444',
    '운영자', '2/10회', '시안검토중', '2026-12-12 09:30', false, false, '',
    JSON.stringify({ kakaoId: 'K_OP_2', channelName: '고마워톡본사', role: '마스터', plan: 'Pro', rawPlan: '운영자', isAdminOperator: true, fileId: 'FILE_OP_2', personalMonthlyUsed: 2, personalTotalUsed: 2, lastUsedMonth: '2026-12' })
  ];
  const rowNormalPro = [
    '일반치과', '👑 마스터', '이원장', '치과닉', '01055556666',
    'PRO', '1/10회', '결제·세팅요청', '2026-12-12 08:00', false, false, '',
    JSON.stringify({ kakaoId: 'K_PRO_1', channelName: '일반치과', role: '마스터', plan: 'Pro', fileId: 'FILE_PRO_1', personalMonthlyUsed: 1, personalTotalUsed: 1, lastUsedMonth: '2026-12' })
  ];
  cSheet.getRange(5, 1, 3, 13).setValues([rowOp1, rowOp2, rowNormalPro]);

  // 과거 이력 행(동일 회원 K_OP_1, K_OP_2가 구 PRO로 남아있는 상태)
  const histRow1 = [
    '고마워톡운영팀', '👑 마스터', '김운영', '운영닉', '01011112222',
    'PRO', '1/10회', '세팅완료', '2026-12-01 10:00', false, false, '',
    JSON.stringify({ kakaoId: 'K_OP_1', channelName: '고마워톡운영팀', role: '마스터', plan: 'Pro', fileId: 'FILE_OP_OLD_1' })
  ];
  const histRow2 = [
    '고마워톡본사', '👑 마스터', '박운영', '본사닉', '01033334444',
    'PRO', '1/10회', '세팅완료', '2026-12-01 11:00', false, false, '',
    JSON.stringify({ kakaoId: 'K_OP_2', channelName: '고마워톡본사', role: '마스터', plan: 'Pro', fileId: 'FILE_OP_OLD_2' })
  ];
  hSheet.getRange(2, 1, 2, 13).setValues([histRow1, histRow2]);

  // 1) sortAndGroupControlTowerRows 실행 후 라벨 보존 검증
  sb.sortAndGroupControlTowerRows(cSheet);
  const afterSortVals = cSheet.getRange(5, 1, 3, 13).getValues();
  const findByName = (rows, name) => rows.find(r => r[2] === name);
  assert(findByName(afterSortVals, '김운영')[5] === 'PRO(운영자)', 'Backend sortAndGroupControlTowerRows 후 "PRO(운영자)" 라벨 보존');
  assert(findByName(afterSortVals, '박운영')[5] === '운영자', 'Backend sortAndGroupControlTowerRows 후 "운영자" 라벨 보존');
  assert(findByName(afterSortVals, '이원장')[5] === 'PRO', 'Backend sortAndGroupControlTowerRows 후 일반 "PRO" 라벨 유지');

  // 2) syncMemberProfileAcrossSheets_ 실행 후 양 시트 라벨 보존 검증
  const op2RowIdx = 5 + afterSortVals.findIndex(r => r[2] === '박운영');
  sb.syncMemberProfileAcrossSheets_(cSheet, op2RowIdx);
  const afterSyncVals = cSheet.getRange(5, 1, 3, 13).getValues();
  const afterSyncHist = hSheet.getRange(2, 1, 2, 13).getValues();
  assert(findByName(afterSyncVals, '박운영')[5] === '운영자', 'Backend syncMemberProfileAcrossSheets_ 후 관제탑 "운영자" 보존');
  assert(findByName(afterSyncHist, '박운영')[5] === '운영자', 'Backend syncMemberProfileAcrossSheets_ 후 캠페인접수이력 "운영자" 동기화 보존');

  // 3) syncAllMemberProfilesToHistory_ 실행 후 양 시트 라벨 보존 검증
  sb.syncAllMemberProfilesToHistory_(envB.ssObj, cSheet);
  const afterSyncAllVals = cSheet.getRange(5, 1, 3, 13).getValues();
  const afterSyncAllHist = hSheet.getRange(2, 1, 2, 13).getValues();
  assert(findByName(afterSyncAllVals, '김운영')[5] === 'PRO(운영자)', 'Backend syncAllMemberProfilesToHistory_ 후 관제탑 "PRO(운영자)" 보존');
  assert(findByName(afterSyncAllVals, '박운영')[5] === '운영자', 'Backend syncAllMemberProfilesToHistory_ 후 관제탑 "운영자" 보존');
  assert(findByName(afterSyncAllHist, '김운영')[5] === 'PRO(운영자)', 'Backend syncAllMemberProfilesToHistory_ 후 이력 "PRO(운영자)" 보존');
  assert(findByName(afterSyncAllHist, '박운영')[5] === '운영자', 'Backend syncAllMemberProfilesToHistory_ 후 이력 "운영자" 보존');

  // 4) migrateControlTowerToSimpleV5 실행 후 라벨 보존 + DataValidation 유효성 오류 0건 검증
  sb.migrateControlTowerToSimpleV5(cSheet);
  const afterMigVals = cSheet.getRange(5, 1, 3, 13).getValues();
  assert(findByName(afterMigVals, '김운영')[5] === 'PRO(운영자)', 'Backend migrateControlTowerToSimpleV5 후 "PRO(운영자)" 보존');
  assert(findByName(afterMigVals, '박운영')[5] === '운영자', 'Backend migrateControlTowerToSimpleV5 후 "운영자" 보존');

  const dvAllowed = cSheet.getRange(5, 6).getDataValidation().getCriteriaValues()[0];
  const allValidInDropdown = afterMigVals.every(r => dvAllowed.indexOf(r[5]) !== -1);
  assert(allValidInDropdown, '마이그레이션 후 F열 모든 셀 값(PRO(운영자)/운영자/PRO)이 드롭다운 허용 목록에 포함되어 "잘못됨" 오류 0건');

  // 2-B. Sheet_ControlTower_Magnifier.gs 단독(Standalone) 파이프라인 + onEdit 검증
  const envM = createGasSandbox({ loadBackend: false, loadMagnifier: true });
  const sm = envM.sandbox;
  const mSheet = envM.ssObj.insertSheet('파트너캠페인관제탑');
  const mHist = sm.magEnsureHistorySheetStandalone_(envM.ssObj);
  mSheet.getRange(1, 1, 1, 13).setValues([['고마워톡 통합 관제탑 (V5.5)', '총 활성건', '=COUNTA(C5:C)', '가망고객', '=COUNTIF(F5:F,"가망고객")', 'Starter', '=COUNTIF(F5:F,"Starter")', 'PRO', '=COUNTIF(F5:F,"PRO")', '세팅완료', '=COUNTIF(H5:H,"세팅완료")', '', '']]);
  mSheet.getRange(3, 1, 1, 13).setValues([['드롭다운 안내', 'B열 역할: 👑 마스터 / ↳ 관리자', '', 'F열 플랜: 가망고객 / Starter / PRO', '', '', '', '', '', '', '', '', '']]);
  mSheet.getRange(4, 1, 1, 13).setValues([sm.MAG_HEADERS_V5]);
  mSheet.getRange(5, 1, 2, 13).setValues([rowOp1.slice(), rowOp2.slice()]);
  mHist.getRange(2, 1, 2, 13).setValues([histRow1.slice(), histRow2.slice()]);

  // onMagnifierSheetEdit 시뮬레이션 (F열 편집)
  sm.onMagnifierSheetEdit({ range: mSheet.getRange(5, 6), value: 'PRO(운영자)' });
  const mAfterEdit = mSheet.getRange(5, 1, 2, 13).getValues();
  const mHistAfterEdit = mHist.getRange(2, 1, 2, 13).getValues();
  assert(findByName(mAfterEdit, '김운영')[5] === 'PRO(운영자)', 'Standalone onMagnifierSheetEdit 후 관제탑 "PRO(운영자)" 보존');
  assert(findByName(mHistAfterEdit, '김운영')[5] === 'PRO(운영자)', 'Standalone onMagnifierSheetEdit 후 이력 "PRO(운영자)" 보존');

  // magSyncAllMemberProfilesToHistoryStandalone_ 검증
  sm.magSyncAllMemberProfilesToHistoryStandalone_(envM.ssObj, mSheet);
  const mAfterSyncAll = mSheet.getRange(5, 1, 2, 13).getValues();
  const mHistAfterSyncAll = mHist.getRange(2, 1, 2, 13).getValues();
  assert(findByName(mAfterSyncAll, '박운영')[5] === '운영자', 'Standalone magSyncAllMemberProfilesToHistory 후 관제탑 "운영자" 보존');
  assert(findByName(mHistAfterSyncAll, '박운영')[5] === '운영자', 'Standalone magSyncAllMemberProfilesToHistory 후 이력 "운영자" 보존');

  // magMigrateStandalone_ 검증
  sm.magMigrateStandalone_(mSheet);
  const mAfterMig = mSheet.getRange(5, 1, 2, 13).getValues();
  assert(findByName(mAfterMig, '김운영')[5] === 'PRO(운영자)', 'Standalone magMigrateStandalone_ 후 "PRO(운영자)" 보존');
  assert(findByName(mAfterMig, '박운영')[5] === '운영자', 'Standalone magMigrateStandalone_ 후 "운영자" 보존');
}

// -----------------------------------------------------------------------------
// 3. A1 타이틀 V7.1 · F3 안내 5종 · PRO 집계 수식 · F열 조건부 서식 정합화 검증
// -----------------------------------------------------------------------------
console.log('\n[3] A1 V7.1 · F3 안내 5종 · 상단 PRO KPI 집계 수식 · 조건부 서식 정합화 검증');
{
  const envB = createGasSandbox({ loadBackend: true, loadMagnifier: false });
  const sb = envB.sandbox;
  const remoteRows = sb.buildV5RemoteRows_();

  assert(
    String(remoteRows[0][0]).indexOf('V7.1') !== -1,
    'buildV5RemoteRows_() A1 타이틀에 V7.1 버전 표기 반영 (' + remoteRows[0][0] + ')'
  );
  assert(
    remoteRows[2][3] === 'F열 플랜: 가망고객 / Starter / PRO / PRO(운영자) / 운영자',
    'buildV5RemoteRows_() 3행 F열 드롭다운 안내 문구 5종 반영'
  );

  const proFormula = String(remoteRows[0][8] || '');
  const sampleColF = ['가망고객', 'Starter', 'PRO', 'PRO(운영자)', '운영자', 'PRO'];
  const proCount = evalCountIfFormula(proFormula, sampleColF);
  assert(
    proFormula.indexOf('PRO(운영자)') !== -1 && proFormula.indexOf('운영자') !== -1 && proCount === 4,
    '상단 PRO 집계 수식이 PRO(2)+PRO(운영자)(1)+운영자(1)=4건을 중복·누락 없이 정확히 집계'
  );

  // 구형 V5.5 헤더 시트에서 normalizeAllControlTowerRows 실행 시 V7.1 자동 동기화 검증
  const cSheet = envB.ssObj.insertSheet('파트너캠페인관제탑');
  cSheet.getRange(1, 1, 1, 13).setValues([['고마워톡 통합 관제탑 (V5.5)', '총 활성건', '=COUNTA(C5:C)', '가망고객', '=COUNTIF(F5:F,"가망고객")', 'Starter', '=COUNTIF(F5:F,"Starter")', 'PRO', '=COUNTIF(F5:F,"PRO")', '세팅완료', '=COUNTIF(H5:H,"세팅완료")', '', '']]);
  cSheet.getRange(3, 1, 1, 13).setValues([['드롭다운 안내', 'B열 역할: 👑 마스터 / ↳ 관리자', '', 'F열 플랜: 가망고객 / Starter / PRO', '', '', '', '', '', '', '', '', '']]);
  cSheet.getRange(4, 1, 1, 13).setValues([sb.CONTROL_HEADERS_V5]);
  sb.normalizeAllControlTowerRows();
  assert(String(cSheet.getRange(1, 1).getValue()).indexOf('V7.1') !== -1, 'normalizeAllControlTowerRows()가 구형 A1을 V7.1로 자동 갱신');
  assert(String(cSheet.getRange(1, 9).getValue()).indexOf('PRO(운영자)') !== -1, 'normalizeAllControlTowerRows()가 구형 I1 PRO 집계 수식을 3종 합산으로 갱신');
  assert(cSheet.getRange(3, 4).getValue() === 'F열 플랜: 가망고객 / Starter / PRO / PRO(운영자) / 운영자', 'normalizeAllControlTowerRows()가 구형 3행 F열 안내를 5종으로 갱신');

  // F열 조건부 서식 검증 (5종 모두 존재 + PRO(운영자)/운영자 다크 네이비·슬레이트 스타일)
  const rules = cSheet.getConditionalFormatRules();
  const byLabel = {};
  for (let i = 0; i < rules.length; i++) byLabel[rules[i].textEq] = rules[i];
  assert(
    !!(byLabel['가망고객'] && byLabel['Starter'] && byLabel['PRO'] && byLabel['PRO(운영자)'] && byLabel['운영자']),
    'Backend F열 조건부 서식이 5종(가망고객/Starter/PRO/PRO(운영자)/운영자) 모두 등록됨'
  );
  assert(
    byLabel['PRO(운영자)'].bg === '#1E293B' && byLabel['운영자'].bg === '#0F172A',
    'PRO(운영자)·운영자 조건부 서식에 다크 네이비/슬레이트 강조 스타일 적용'
  );
}

// -----------------------------------------------------------------------------
// 4. 운영자 & PRO(운영자) 모두 isAdminOperator_ 참 + PRO 10회 한도 계승 검증
// -----------------------------------------------------------------------------
console.log('\n[4] "운영자" & "PRO(운영자)" isAdminOperator_ 참 및 PRO 10회 한도·팀 공유 계승 검증');
{
  const envB = createGasSandbox({ loadBackend: true, loadMagnifier: false });
  const sb = envB.sandbox;

  assert(sb.isAdminPlanLabel_('PRO(운영자)') === true, 'isAdminPlanLabel_("PRO(운영자)") === true');
  assert(sb.isAdminPlanLabel_('운영자') === true, 'isAdminPlanLabel_("운영자") === true');
  assert(sb.isAdminPlanLabel_('PRO') === false, 'isAdminPlanLabel_("PRO") === false');
  assert(sb.normalizeTier_('PRO(운영자)') === 'Pro', 'normalizeTier_("PRO(운영자)") === "Pro"');
  assert(sb.normalizeTier_('운영자') === 'Pro', 'normalizeTier_("운영자") === "Pro"');

  const opLookup1 = { isAdminOperator: false, latestProfileRecord: { rawPlan: 'PRO(운영자)', isAdminOperator: false }, controlMatchedRecords: [], historyMatchedRecords: [] };
  const opLookup2 = { isAdminOperator: false, latestProfileRecord: { rawPlan: '운영자', isAdminOperator: false }, controlMatchedRecords: [], historyMatchedRecords: [] };
  assert(sb.isAdminOperator_({ kakaoId: 'U_OP1' }, opLookup1) === true, 'isAdminOperator_가 "PRO(운영자)"에 대해 true 반환');
  assert(sb.isAdminOperator_({ kakaoId: 'U_OP2' }, opLookup2) === true, 'isAdminOperator_가 "운영자"에 대해 true 반환');

  // PRO 월 10회 한도 및 팀 공유 계산 검증
  const q1 = sb.evaluateQuota_('PRO(운영자)', 3, 3, '2026-12', '2026-12', { channelKey: 'opteam', channelName: '고마워톡운영팀', role: '마스터', channelMonthlyUsed: 5, masterMonthlyUsed: 3, adminMonthlyUsed: 2, memberCount: 2 });
  const q2 = sb.evaluateQuota_('운영자', 4, 4, '2026-12', '2026-12', { channelKey: 'opteam', channelName: '고마워톡운영팀', role: '마스터', channelMonthlyUsed: 6, masterMonthlyUsed: 4, adminMonthlyUsed: 2, memberCount: 2 });
  assert(q1.limit === 10 && q1.remaining === 5 && q1.isChannelShared === true && q1.allowed === true, '"PRO(운영자)"가 PRO 월 10회 합산·팀 공유 한도 100% 계승');
  assert(q2.limit === 10 && q2.remaining === 4 && q2.isChannelShared === true && q2.allowed === true, '"운영자"가 PRO 월 10회 합산·팀 공유 한도 100% 계승');
}

// -----------------------------------------------------------------------------
// 5. .gs 백틱 0건 · 금지어 0건 · 공개 파일 API 키 노출 0건 검증
// -----------------------------------------------------------------------------
console.log('\n[5] .gs 백틱 0건 · 금지어 0건 · 공개 파일 API 키 노출 0건 검증');
{
  const forbiddenWord = '\uB274\uC2A4\uB808\uD130';
  assert(backendSrc.indexOf('`') === -1, 'Backend_Proxy.gs 백틱(`) 0건');
  assert(magnifierSrc.indexOf('`') === -1, 'Sheet_ControlTower_Magnifier.gs 백틱(`) 0건');
  assert(backendSrc.indexOf(forbiddenWord) === -1, 'Backend_Proxy.gs 금지어 0건');
  assert(magnifierSrc.indexOf(forbiddenWord) === -1, 'Sheet_ControlTower_Magnifier.gs 금지어 0건');
  assert(botHtml.indexOf(forbiddenWord) === -1, 'InterviewBot.html 금지어 0건');
  assert(!/AIzaSy[0-9A-Za-z_-]{20,}/.test(botHtml), 'InterviewBot.html 하드코딩 API 키 0건');
}

console.log(logs.join('\n'));
console.log('\n=== 결과: PASS ' + pass + '건 / FAIL ' + fail + '건 ===');
if (fail > 0) process.exit(1);
