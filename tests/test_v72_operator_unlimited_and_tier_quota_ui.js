/**
 * tests/test_v72_operator_unlimited_and_tier_quota_ui.js
 * 고마워톡 V7.2 회귀 테스트:
 *   1) '운영자'(운영자 / 하위 호환 PRO(운영자) / ADMIN_KAKAO_IDS) 당월 11회+ 무제한 생성·복제 통과
 *      + 타 파트너 ?edit= adminPreview:true 읽기 전용(ADMIN_READONLY_PREVIEW) 보존
 *   2) PRO(월 10회) / Starter(월 2회) / 가망고객(누적 2회) 엄격 차단 유지
 *   3) 관제탑 시트 F열 드롭다운 4종(가망고객/Starter/PRO/운영자), PRO(운영자)->운영자 정규화,
 *      G열 '{N}회 (무제한)', A1 'V7.2', 1행 PRO KPI에서 운영자 제외 집계
 *   4) 프론트엔드 운영자 무제한 UX (#hub-meta-bar, 환영 화면 9999회 미노출, 게이트 미노출, 복사 모달·토스트)
 *   5) 등급별 한도 소진 화면 (PRO 0카드 담백안내 / Starter Pro 1카드 / 가망고객 2카드, #182232 2톤, 장식 이모지 0건)
 *   6) .gs 백틱 0건, 금지어 0건, 공개 파일 API 키 노출 0건, LandingBuilder.html V7.2 배지 검증
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const backendSrc = fs.readFileSync(path.join(ROOT, 'Backend_Proxy.gs'), 'utf8');
const magnifierSrc = fs.readFileSync(path.join(ROOT, 'Sheet_ControlTower_Magnifier.gs'), 'utf8');
const botHtml = fs.readFileSync(path.join(ROOT, 'InterviewBot.html'), 'utf8');
const lbHtml = fs.readFileSync(path.join(ROOT, 'LandingBuilder.html'), 'utf8');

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

function sameList(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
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

function createGasEnv(opts) {
  const options = opts || {};
  const sheetData = {};
  const validations = {};
  const condRules = {};
  const driveFiles = {};
  let fileSeq = 1;
  const props = Object.assign({
    TOKEN_SIGNING_SECRET: 'v72-test-secret',
    SPREADSHEET_ID: 'SPREADSHEET_V72',
    ADMIN_KAKAO_IDS: 'K_ADMIN_PROP'
  }, options.scriptProps || {});

  function ensureSheet(name) {
    if (!sheetData[name]) sheetData[name] = [];
    if (!validations[name]) validations[name] = {};
    if (!condRules[name]) condRules[name] = [];
  }

  function makeRange(sheetName, r, c, numRows, numCols) {
    ensureSheet(sheetName);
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
        const span = Math.min(numRows, 30);
        for (let i = 0; i < span; i++) {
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
      setNumberFormat() { return this; },
      setFontWeight() { return this; },
      setFontSize() { return this; },
      setFontColor() { return this; },
      setBackground() { return this; },
      setHorizontalAlignment() { return this; },
      setVerticalAlignment() { return this; },
      setWrap() { return this; },
      setWrapStrategy() { return this; },
      setBorder() { return this; },
      insertCheckboxes() { return this; },
      clearContent() { return this; }
    };
  }

  function getSheetObj(name) {
    ensureSheet(name);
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
        let maxC = 0;
        for (let i = 0; i < rows.length; i++) {
          if (rows[i] && rows[i].length > maxC) maxC = rows[i].length;
        }
        return maxC;
      },
      getMaxRows() { return Math.max(1000, (sheetData[name] || []).length); },
      getMaxColumns() { return Math.max(13, this.getLastColumn()); },
      getRange(r, c, nr, nc) {
        return makeRange(name, r, c, nr || 1, nc || 1);
      },
      setColumnWidth() { return this; },
      setRowHeight() { return this; },
      setRowHeights() { return this; },
      setFrozenRows() { return this; },
      setFrozenColumns() { return this; },
      hideColumns() { return this; },
      insertRowsAfter() { return this; },
      deleteRow(idx) { sheetData[name].splice(idx - 1, 1); return this; },
      getConditionalFormatRules() { return (condRules[name] || []).slice(); },
      setConditionalFormatRules(rules) { condRules[name] = Array.isArray(rules) ? rules.slice() : []; return this; }
    };
  }

  const ssObj = {
    getSheetByName(name) {
      return sheetData[name] ? getSheetObj(name) : null;
    },
    insertSheet(name) {
      ensureSheet(name);
      return getSheetObj(name);
    },
    getSheets() {
      return Object.keys(sheetData).map(n => getSheetObj(n));
    },
    getId() { return props.SPREADSHEET_ID; }
  };

  function makeDriveFile(id, name, content) {
    driveFiles[id] = { id, name, content: String(content || '{}') };
    return {
      getId() { return id; },
      getName() { return driveFiles[id].name; },
      getUrl() { return 'https://drive.google.com/file/d/' + id + '/view'; },
      getBlob() { return { getDataAsString() { return driveFiles[id].content; } }; },
      setContent(str) { driveFiles[id].content = String(str || '{}'); }
    };
  }

  const folderObj = {
    createFile(name, content) {
      const id = 'FILE_GEN_' + (fileSeq++);
      return makeDriveFile(id, name, content);
    }
  };

  const sandbox = {
    console,
    Logger: { log() {} },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      formatDate(d, tz, fmt) {
        const kst = new Date(d.getTime() + 9 * 3600 * 1000);
        const y = String(kst.getUTCFullYear());
        const mo = String(kst.getUTCMonth() + 1).padStart(2, '0');
        const da = String(kst.getUTCDate()).padStart(2, '0');
        const hh = String(kst.getUTCHours()).padStart(2, '0');
        const mm = String(kst.getUTCMinutes()).padStart(2, '0');
        if (fmt === 'yyyy-MM') return y + '-' + mo;
        if (fmt === 'yyyyMMdd_HHmm') return y + mo + da + '_' + hh + mm;
        if (fmt === 'yyyy-MM-dd HH:mm') return y + '-' + mo + '-' + da + ' ' + hh + ':' + mm;
        return y + '-' + mo + '-' + da;
      },
      computeHmacSha256Signature(msg, secret) {
        const crypto = require('crypto');
        return Array.from(crypto.createHmac('sha256', String(secret)).update(String(msg)).digest());
      },
      base64EncodeWebSafe(bytes) {
        const buf = Buffer.isBuffer(bytes)
          ? bytes
          : (typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : Buffer.from(bytes));
        return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      },
      base64DecodeWebSafe(str) {
        let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
        while (s.length % 4) s += '=';
        return Array.from(Buffer.from(s, 'base64'));
      },
      newBlob(bytes) {
        return { getDataAsString() { return Buffer.from(bytes).toString('utf8'); } };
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
    CacheService: {
      getScriptCache() { return { get() { return null; }, put() {} }; }
    },
    LockService: {
      getScriptLock() { return { tryLock() { return true; }, releaseLock() {} }; }
    },
    UrlFetchApp: {
      fetch() { return { getResponseCode() { return 200; }, getContentText() { return '{"ok":true}'; } }; }
    },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    DriveApp: {
      getFileById(id) {
        if (!driveFiles[id]) throw new Error('File not found: ' + id);
        return {
          getId() { return id; },
          getName() { return driveFiles[id].name; },
          getUrl() { return 'https://drive.google.com/file/d/' + id + '/view'; },
          getBlob() { return { getDataAsString() { return driveFiles[id].content; } }; },
          setContent(str) { driveFiles[id].content = String(str || '{}'); }
        };
      },
      getFoldersByName() {
        let called = false;
        return {
          hasNext() { return !called; },
          next() { called = true; return folderObj; }
        };
      },
      createFolder() { return folderObj; }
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
        const st = { textEq: '', bg: '', fg: '', bold: false, ranges: [] };
        return {
          whenTextEqualTo(txt) { st.textEq = String(txt || ''); return this; },
          setBackground(bg) { st.bg = bg; return this; },
          setFontColor(fg) { st.fg = fg; return this; },
          setBold(b) { st.bold = !!b; return this; },
          setRanges(rgs) { st.ranges = Array.isArray(rgs) ? rgs.slice() : []; return this; },
          build() { return Object.assign({}, st, { getRanges() { return st.ranges.slice(); } }); }
        };
      }
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(backendSrc, sandbox, { filename: 'Backend_Proxy.gs' });
  if (options.loadMagnifier) {
    vm.runInContext(magnifierSrc, sandbox, { filename: 'Sheet_ControlTower_Magnifier.gs' });
  }
  return { sandbox, ssObj, sheetData, driveFiles, makeDriveFile };
}

console.log('=== [V7.2] 운영자 무제한 분리 · 관제탑 4종/무제한/KPI · 등급별 한도 소진 UI 회귀 테스트 ===');

// -----------------------------------------------------------------------------
// 1. 운영자 무제한 생성·복제(11회+ 통과) + 타 파트너 ?edit= adminPreview 보호
// -----------------------------------------------------------------------------
logs.push('\n[1] 운영자(운영자/PRO(운영자)/ADMIN_KAKAO_IDS) 무제한 통과 & 타 파트너 읽기 전용 보호');
{
  const env = createGasEnv({ loadMagnifier: true });
  const sb = env.sandbox;
  sb.setupV23ControlTowerSheet();
  const cSheet = env.ssObj.getSheetByName('파트너캠페인관제탑');
  const curYm = sb.getCurrentYearMonth_();

  const sampleCampaignJson = JSON.stringify({
    meta: { brand_name: '고마워톡운영팀' },
    partner_info: { channel_name: '고마워톡운영팀', owner_name: '김운영', phone: '01011112222', kakao_user_id: 'K_OP_SHEET' },
    tab1_basic_settings: { admin_title: '운영자 원본 캠페인', channel_name: '고마워톡운영팀' },
    tab2_landing_page: { blocks: [] },
    tab3_welcome_message: { text: '환영합니다' },
    tab4_interval_messages: [],
    tab5_date_messages: []
  });
  env.makeDriveFile('FILE_OP_11', 'op11.json', sampleCampaignJson);
  env.makeDriveFile('FILE_PARTNER_X', 'partnerx.json', JSON.stringify({
    meta: { brand_name: '청라치과' },
    partner_info: { channel_name: '청라치과', owner_name: '박원장', phone: '01099998888', kakao_user_id: 'K_PARTNER_X' },
    tab1_basic_settings: { admin_title: '청라치과 캠페인', channel_name: '청라치과' },
    tab2_landing_page: { blocks: [] },
    tab3_welcome_message: { text: '안녕하세요' },
    tab4_interval_messages: [],
    tab5_date_messages: []
  }));

  // 운영자(F열 '운영자') 당월 11건 이미 사용 상태 시뮬레이션 (11개 fileId)
  const opRows = [];
  for (let i = 1; i <= 11; i++) {
    const fid = i === 11 ? 'FILE_OP_11' : ('FILE_OP_' + i);
    opRows.push([
      '고마워톡운영팀', '👑 마스터', '김운영', '운영닉', '01011112222',
      i === 1 ? 'PRO(운영자)' : '운영자', '11회 (무제한)', '시안검토중', curYm + '-12 09:' + String(10 + i), false, false, '',
      JSON.stringify({
        kakaoId: 'K_OP_SHEET', channelName: '고마워톡운영팀', role: '마스터', plan: 'OPERATOR',
        rawPlan: '운영자', isAdminOperator: true, fileId: fid,
        personalMonthlyUsed: 11, personalTotalUsed: 11, lastUsedMonth: curYm
      })
    ]);
  }
  // 타 파트너 (Starter) 1건
  opRows.push([
    '청라치과', '👑 마스터', '박원장', '치과닉', '01099998888',
    'Starter', '1/2회', '시안검토중', curYm + '-12 08:00', false, false, '',
    JSON.stringify({
      kakaoId: 'K_PARTNER_X', channelName: '청라치과', role: '마스터', plan: 'Starter',
      fileId: 'FILE_PARTNER_X', personalMonthlyUsed: 1, personalTotalUsed: 1, lastUsedMonth: curYm
    })
  ]);
  // ADMIN_KAKAO_IDS 계정 (시트 F열이 PRO여도 ADMIN_KAKAO_IDS로 OPERATOR 승격) - 당월 12건
  opRows.push([
    '본사테스트', '👑 마스터', '최운영', '본사닉', '01022223333',
    'PRO', '12/10회', '시안검토중', curYm + '-12 08:30', false, false, '',
    JSON.stringify({
      kakaoId: 'K_ADMIN_PROP', channelName: '본사테스트', role: '마스터', plan: 'Pro',
      fileId: 'FILE_PROP_12', personalMonthlyUsed: 12, personalTotalUsed: 12,
      legacyMonthlyBonus: 11, legacyBonusMonth: curYm, lastUsedMonth: curYm
    })
  ]);
  cSheet.getRange(5, 1, opRows.length, 13).setValues(opRows);

  // 1-A. 운영자(시트 F열 운영자, 당월 11건) 신규 캠페인 제출 -> QUOTA_EXCEEDED 없이 성공!
  const submitOp = sb.handleSubmitCampaign_({
    kakao_user_id: 'K_OP_SHEET',
    partner_info: { kakao_user_id: 'K_OP_SHEET', channel_name: '고마워톡운영팀', owner_name: '김운영', phone: '01011112222' },
    tab1_basic_settings: { admin_title: '운영자 12번째 테스트' }
  });
  assert(submitOp.ok === true && !submitOp.quotaExceeded, '운영자 계정 당월 11건 초과(12번째) 신규 제출 무제한 통과');
  assert(submitOp.quota && submitOp.quota.tier === 'OPERATOR' && submitOp.quota.isUnlimited === true &&
    submitOp.quota.limit === 9999 && submitOp.quota.remaining === 9999 && submitOp.quota.displayLabel === '무제한',
    '운영자 제출 응답 quota에 tier=OPERATOR, isUnlimited=true, limit=9999, remaining=9999, displayLabel=무제한 포함');

  // 1-B. 운영자(시트 F열 운영자, 당월 12건) 본인 캠페인 복제 -> 무제한 통과!
  const tokOp = sb.signUserToken_('K_OP_SHEET', '김운영', '01011112222', '운영닉');
  const cloneOp = sb.handleClonePartnerCampaign_({ userToken: tokOp, sourceFileId: 'FILE_OP_11' });
  assert(cloneOp.ok === true && !cloneOp.quotaExceeded, '운영자 계정 당월 12건 초과 상태에서도 본인 캠페인 복사 무제한 통과');

  // 1-C. ADMIN_KAKAO_IDS 계정(당월 12건) 신규 캠페인 제출 -> 무제한 통과!
  const submitProp = sb.handleSubmitCampaign_({
    kakao_user_id: 'K_ADMIN_PROP',
    partner_info: { kakao_user_id: 'K_ADMIN_PROP', channel_name: '본사테스트', owner_name: '최운영', phone: '01022223333' },
    tab1_basic_settings: { admin_title: 'ADMIN_KAKAO_IDS 13번째 테스트' }
  });
  assert(submitProp.ok === true && !submitProp.quotaExceeded && submitProp.quota && submitProp.quota.isUnlimited === true,
    'ADMIN_KAKAO_IDS 등록 계정도 당월 12건 초과 상태에서 무제한 제출 통과');

  // 1-D. 타 파트너 ?edit= 진입 -> V7.0 adminPreview:true 읽기 전용 & 복제 차단 보존
  const previewPartner = sb.handleGetPartnerCampaign_({ userToken: tokOp, fileId: 'FILE_PARTNER_X' });
  assert(previewPartner.ok === true && previewPartner.adminPreview === true && previewPartner.adminReadOnly === true &&
    previewPartner.ownerDisplay && previewPartner.ownerDisplay.tier === 'Starter',
    '운영자가 타 파트너 ?edit= 진입 시 V7.0 adminPreview:true 및 대상 파트너(Starter) 상태 재현 보존');

  const cloneOtherBlocked = sb.handleClonePartnerCampaign_({ userToken: tokOp, sourceFileId: 'FILE_PARTNER_X' });
  assert(cloneOtherBlocked.ok === false && cloneOtherBlocked.code === 'ADMIN_READONLY_PREVIEW',
    '운영자가 타 파트너 캠페인 복제 시도 시 ADMIN_READONLY_PREVIEW 차단 보존');
}

// -----------------------------------------------------------------------------
// 2. PRO(월 10회) / Starter(월 2회) / 가망고객(2회) 엄격 차단 검증
// -----------------------------------------------------------------------------
logs.push('\n[2] PRO(10회) / Starter(2회) / 가망고객(2회) 한도 초과 차단 검증');
{
  const env = createGasEnv();
  const sb = env.sandbox;
  sb.setupV23ControlTowerSheet();
  const cSheet = env.ssObj.getSheetByName('파트너캠페인관제탑');
  const curYm = sb.getCurrentYearMonth_();

  env.makeDriveFile('FILE_PRO_10', 'pro10.json', JSON.stringify({
    meta: { brand_name: '유료치과' },
    partner_info: { channel_name: '유료치과', owner_name: '이원장', phone: '01044445555', kakao_user_id: 'K_PRO_FULL' },
    tab1_basic_settings: { admin_title: '유료치과 10번째' }
  }));

  const rows = [];
  for (let i = 1; i <= 10; i++) {
    rows.push([
      '유료치과', '👑 마스터', '이원장', '프로닉', '01044445555',
      'PRO', '10/10회', '시안검토중', curYm + '-12 09:' + String(10 + i), false, false, '',
      JSON.stringify({
        kakaoId: 'K_PRO_FULL', channelName: '유료치과', role: '마스터', plan: 'Pro',
        fileId: i === 10 ? 'FILE_PRO_10' : ('FILE_PRO_' + i),
        personalMonthlyUsed: 10, personalTotalUsed: 10, lastUsedMonth: curYm
      })
    ]);
  }
  cSheet.getRange(5, 1, rows.length, 13).setValues(rows);

  const proSubmit11 = sb.handleSubmitCampaign_({
    kakao_user_id: 'K_PRO_FULL',
    partner_info: { kakao_user_id: 'K_PRO_FULL', channel_name: '유료치과', owner_name: '이원장', phone: '01044445555' },
    tab1_basic_settings: { admin_title: '유료치과 11번째' }
  });
  assert(proSubmit11.ok === false && proSubmit11.code === 'QUOTA_EXCEEDED' && proSubmit11.quotaExceeded === true,
    'PRO 계정은 당월 10회 소진 시 11번째 신규 제출이 QUOTA_EXCEEDED로 엄격 차단');

  const tokPro = sb.signUserToken_('K_PRO_FULL', '이원장', '01044445555', '프로닉');
  const proClone11 = sb.handleClonePartnerCampaign_({ userToken: tokPro, sourceFileId: 'FILE_PRO_10' });
  assert(proClone11.ok === false && proClone11.code === 'QUOTA_EXCEEDED' && proClone11.quotaExceeded === true,
    'PRO 계정은 당월 10회 소진 시 11번째 캠페인 복제가 QUOTA_EXCEEDED로 엄격 차단');

  const qStarterFull = sb.evaluateQuota_('Starter', 2, 2, curYm, curYm, {});
  const qLeadFull = sb.evaluateQuota_('가망고객', 2, 2, curYm, curYm, {});
  assert(qStarterFull.allowed === false && qStarterFull.limit === 2 && qStarterFull.remaining === 0,
    'Starter 월 2회 한도 엄격 유지');
  assert(qLeadFull.allowed === false && qLeadFull.limit === 2 && qLeadFull.remaining === 0,
    '가망고객 누적 2회 한도 엄격 유지');
}

// -----------------------------------------------------------------------------
// 3. 관제탑 시트 F열 4종 드롭다운 · PRO(운영자)->운영자 정규화 · G열 무제한 · A1 V7.2 · PRO KPI 분리
// -----------------------------------------------------------------------------
logs.push('\n[3] 관제탑 시트 F열 4종 드롭다운 · PRO(운영자)->운영자 정규화 · G열 무제한 표기 · PRO KPI 분리');
{
  const env = createGasEnv({ loadMagnifier: true });
  const sb = env.sandbox;
  sb.setupV23ControlTowerSheet();
  const cSheet = env.ssObj.getSheetByName('파트너캠페인관제탑');
  const curYm = sb.getCurrentYearMonth_();

  const expected4 = ['가망고객', 'Starter', 'PRO', '운영자'];
  const dv5 = cSheet.getRange(5, 6).getDataValidation();
  assert(dv5 && sameList(dv5.getCriteriaValues()[0], expected4), 'F열 DataValidation 허용 목록 4종(가망고객/Starter/PRO/운영자) 통일');
  assert(sameList(sb.MAG_PLAN_OPTIONS_V72, expected4), 'Magnifier F열 허용 목록도 4종으로 통일');

  const a1 = String(cSheet.getRange(1, 1).getValue());
  const i1 = String(cSheet.getRange(1, 9).getValue());
  const d3 = String(cSheet.getRange(3, 4).getValue());
  assert(a1 === '고마워톡 통합 관제탑 (V7.2)', 'A1 타이틀이 "고마워톡 통합 관제탑 (V7.2)"로 갱신됨');
  assert(d3 === 'F열 플랜: 가망고객 / Starter / PRO / 운영자', '3행 F열 안내 문구가 4종으로 갱신됨');
  assert(i1 === '=COUNTIF(F5:F,"PRO")' && evalCountIfFormula(i1, ['PRO', '운영자', 'PRO', 'Starter', '운영자']) === 2,
    '1행 PRO KPI 집계 수식이 운영자를 제외하고 유료 PRO만 카운트');

  // PRO(운영자) 행과 운영자 행을 넣고 sortAndGroupControlTowerRows 실행 -> F열 '운영자' 정규화 + G열 '{N}회 (무제한)' 표기
  cSheet.getRange(5, 1, 2, 13).setValues([
    [
      '고마워톡운영팀', '👑 마스터', '김운영', '운영닉', '01011112222',
      'PRO(운영자)', '11/10회', '시안검토중', curYm + '-12 09:00', false, false, '',
      JSON.stringify({ kakaoId: 'K_OP_NORM', channelName: '고마워톡운영팀', role: '마스터', plan: 'Pro', rawPlan: 'PRO(운영자)', isAdminOperator: true, fileId: 'F_OP_A', personalMonthlyUsed: 11, personalTotalUsed: 11, legacyMonthlyBonus: 10, legacyBonusMonth: curYm, lastUsedMonth: curYm })
    ],
    [
      '일반PRO치과', '👑 마스터', '이원장', '프로닉', '01055556666',
      'PRO', '3/10회', '시안검토중', curYm + '-12 08:00', false, false, '',
      JSON.stringify({ kakaoId: 'K_PRO_NORM', channelName: '일반PRO치과', role: '마스터', plan: 'Pro', fileId: 'F_PRO_A', personalMonthlyUsed: 3, personalTotalUsed: 3, legacyMonthlyBonus: 2, legacyBonusMonth: curYm, lastUsedMonth: curYm })
    ]
  ]);
  sb.sortAndGroupControlTowerRows(cSheet);
  const afterRows = cSheet.getRange(5, 1, 2, 13).getValues();
  const opRow = afterRows.find(r => r[2] === '김운영');
  const proRow = afterRows.find(r => r[2] === '이원장');
  assert(opRow && opRow[5] === '운영자', '동기화/정렬 시 기존 PRO(운영자) 셀이 자동으로 "운영자"로 정규화됨');
  assert(opRow && opRow[6] === '11회 (무제한)', '운영자 행 G열 사용횟수가 "11회 (무제한)"으로 기록됨 (actual=' + (opRow && opRow[6]) + ')');
  assert(proRow && proRow[5] === 'PRO' && proRow[6] === '3/10회', '일반 PRO 행 F열 "PRO" 및 G열 "3/10회" 유지');
}

// -----------------------------------------------------------------------------
// 4 & 5. 프론트엔드 운영자 무제한 UX & 등급별 맞춤형 한도 소진 화면 (#182232 2톤)
// -----------------------------------------------------------------------------
logs.push('\n[4~5] 프론트엔드 운영자 무제한 UX & 등급별 한도 소진 화면(PRO 0카드 / Starter 1카드 / 가망고객 2카드)');
{
  function makeEl(id) {
    const classes = new Set();
    return {
      id,
      hidden: false,
      textContent: '',
      innerHTML: '',
      href: '',
      dataset: {},
      className: '',
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        contains(c) { return classes.has(c); }
      },
      setAttribute() {}
    };
  }

  const domMap = {};
  [
    '#auth-gate', '#consult-app', '#quota-blocked-gate', '#phase-bridge-overlay', '#phase-bridge-logo',
    '#mobile-shell', '#circuit-closed-gate', '#phone-required-gate',
    '#blocked-icon', '#blocked-quota-pill', '#blocked-title', '#blocked-desc',
    '#blocked-plan-grid', '#blocked-plan-card-starter', '#blocked-plan-card-pro',
    '#btn-quota-upgrade-cta', '#btn-blocked-open-hub', '#btn-quota-recheck', '#btn-blocked-back-auth',
    '#hub-meta-bar', '#hub-team-pill', '#hub-quota-pill',
    '#wc-date-pill', '#wc-bot-avatar', '#wc-chat-time', '#wc-greeting-text', '#wc-status-sub',
    '#wc-hub-sub', '#btn-wc-resume-draft', '#wc-resume-sub',
    '#pe-paid-confirm-modal', '#btn-pe-modal-cancel', '#pe-modal-title', '#pe-modal-desc', '#btn-pe-modal-confirm'
  ].forEach(sel => { domMap[sel] = makeEl(sel.slice(1)); });

  // Extract required frontend functions cleanly from InterviewBot.html
  const extractFn = (name) => {
    const startIdx = botHtml.indexOf('function ' + name + '(');
    if (startIdx === -1) throw new Error('Function not found: ' + name);
    let depth = 0;
    let started = false;
    for (let i = startIdx; i < botHtml.length; i++) {
      if (botHtml[i] === '{') { depth++; started = true; }
      else if (botHtml[i] === '}') {
        depth--;
        if (started && depth === 0) return botHtml.slice(startIdx, i + 1);
      }
    }
    throw new Error('Unclosed function: ' + name);
  };

  const fnCode = [
    'normalizeTier',
    'isUnlimitedOperatorQuota',
    'isPaidTier',
    'formatQuotaBadgeText',
    'showQuotaBlockedGate',
    'resolveHubQuotaCounts',
    'syncHubMetaBar',
    'getWelcomeConciergeSummary',
    'renderWelcomeConcierge',
    'startNewCampaignFromHub',
    'openHubCloneConfirmModal'
  ].map(extractFn).join('\n\n');

  const toastLog = [];
  let resetCalled = 0;
  const frontCtx = {
    IS_ADMIN_ENV: false,
    PARTNER_BOT_CONFIG: { UPGRADE_INQUIRY_URL: 'https://gomawartalk.com' },
    ST: {
      isAdminBypass: false,
      user: { name: '김운영', channelName: '고마워톡운영팀' },
      partnerInfo: { ownerName: '김운영', businessName: '고마워톡운영팀', tier: 'OPERATOR' },
      quota: { tier: 'OPERATOR', isUnlimited: true, isOperator: true, used: 11, limit: 9999, remaining: 9999, allowed: true },
      hub: { loadedOnce: true, campaigns: [], cloning: false }
    },
    $: (sel) => domMap[sel] || null,
    hideVipFastLaneBanner() {},
    syncFloatingWidgetVisibility() {},
    syncAccountSwitchFooters() {},
    isUnconfirmedDraftCampaign(c) { return c && c.status === '시안검토중'; },
    resolvePartnerDisplayNameForWelcome() { return '김운영'; },
    resolveKnownPartnerChannelName() { return '고마워톡운영팀'; },
    resetConsultFlow() { resetCalled++; },
    showBotToast(msg) { toastLog.push(msg); },
    cloneCampaignAsNew() { return { ok: true }; }
  };
  vm.createContext(frontCtx);
  vm.runInContext(fnCode, frontCtx);

  // 4-A. 운영자 #hub-meta-bar 무제한 표기 & is-exhausted 미적용
  frontCtx.syncHubMetaBar();
  assert(domMap['#hub-team-pill'].textContent === '운영자 · 고마워톡운영팀' && domMap['#hub-team-pill'].hidden === false,
    '운영자 #hub-team-pill 표기: "운영자 · 고마워톡운영팀"');
  assert(domMap['#hub-quota-pill'].textContent === '제작 제한 없음 (이번 달 11건)' &&
    !domMap['#hub-quota-pill'].classList.contains('is-exhausted'),
    '운영자 #hub-quota-pill 표기: "제작 제한 없음 (이번 달 11건)" 및 is-exhausted 미적용');

  // 4-B. 운영자 환영 화면: 9999회 미노출 & 미확정 시안 없을 때 숨김, 있을 때만 담백 표기
  frontCtx.renderWelcomeConcierge();
  assert(domMap['#wc-status-sub'].hidden === true && domMap['#wc-status-sub'].textContent.indexOf('9999') === -1,
    '운영자 환영 화면 보조 줄에 "9999회" 미노출 (미확정 시안 0건 시 숨김)');

  frontCtx.ST.hub.campaigns = [{ fileId: 'F1', status: '시안검토중', title: '시안A' }];
  frontCtx.renderWelcomeConcierge();
  assert(domMap['#wc-status-sub'].hidden === false &&
    domMap['#wc-status-sub'].textContent === '현재 검토 중인 시안이 1건 있어요.' &&
    domMap['#wc-status-sub'].textContent.indexOf('9999') === -1,
    '운영자 환영 화면에 미확정 시안 건수만 담백하게 표기');

  // 4-C. 운영자 새 캠페인 만들기 & 복사 모달: 차단 화면 미노출 + 운영자 안내 문구
  domMap['#quota-blocked-gate'].hidden = true;
  frontCtx.startNewCampaignFromHub();
  assert(resetCalled === 1 && domMap['#quota-blocked-gate'].hidden === true,
    '운영자 새 캠페인 만들기 클릭 시 차단 게이트 미노출 및 정상 진입');

  frontCtx.showQuotaBlockedGate(frontCtx.ST.quota);
  assert(domMap['#quota-blocked-gate'].hidden === true, '운영자 quota로 showQuotaBlockedGate 호출해도 차단 화면 절대 미노출');

  const opModalRes = frontCtx.openHubCloneConfirmModal('FILE_OP_11');
  assert(opModalRes.ok === true && domMap['#pe-modal-desc'].textContent.indexOf('운영자 계정은 횟수 제한 없이 사본을 생성해 테스트할 수 있습니다.') !== -1 &&
    domMap['#pe-modal-desc'].textContent.indexOf('1회가 차감') === -1,
    '운영자 복사 확인 모달에 "1회가 차감" 대신 운영자 무제한 안내 표기');
  assert(botHtml.includes("'(운영자 무제한)'") || botHtml.includes("' (운영자 무제한)'"),
    '운영자 복사 완료 토스트에 "(운영자 무제한)" 분기 반영');

  // 5-A. PRO 한도 소진 화면: 플랜 가격 카드 0개 + 담백 안내 + #btn-quota-recheck 숨김 + 복사 모달 담백 문구
  frontCtx.ST.user = { name: '이원장', channelName: '유료치과' };
  frontCtx.ST.partnerInfo = { ownerName: '이원장', businessName: '유료치과', tier: 'Pro' };
  frontCtx.ST.quota = { tier: 'Pro', limit: 10, used: 10, remaining: 0, allowed: false, currentMonth: '2026-12', channelName: '유료치과' };
  frontCtx.showQuotaBlockedGate(frontCtx.ST.quota);
  assert(domMap['#quota-blocked-gate'].hidden === false, 'PRO 10/10 소진 시 한도 소진 화면 노출');
  assert(domMap['#blocked-plan-grid'].hidden === true && domMap['#blocked-plan-card-starter'].hidden === true && domMap['#blocked-plan-card-pro'].hidden === true,
    'PRO 한도 소진 화면에서 Starter/Pro 2플랜 가격 카드 0개 노출(완전 숨김)');
  assert(domMap['#blocked-quota-pill'].textContent === 'PRO · 이번 달 10 / 10회 사용',
    'PRO 상단 상태 배지: "PRO · 이번 달 10 / 10회 사용"');
  assert(domMap['#blocked-title'].textContent === '이번 달 PRO 제작 한도(10회)를 모두 사용하셨습니다',
    'PRO 한도 소진 제목 정확 일치');
  assert(domMap['#blocked-desc'].textContent.includes('[유료치과] 채널 합산 제작 한도(10회)') &&
    domMap['#blocked-desc'].textContent.includes('무료 수정(3회)'),
    'PRO 한도 소진 본문 담백 안내 정확 일치');
  assert(domMap['#btn-quota-upgrade-cta'].textContent === '담당자에게 추가 제작 문의하기' &&
    domMap['#btn-blocked-open-hub'].textContent === '내 캠페인 함 · 무료 수정 확인하기' &&
    domMap['#btn-quota-recheck'].hidden === true,
    'PRO 한도 소진 화면 버튼 2개만 노출 (재확인 버튼 숨김)');

  const proCloneModal = frontCtx.openHubCloneConfirmModal('FILE_PRO_10');
  assert(proCloneModal.quotaExceeded === true &&
    domMap['#pe-modal-desc'].textContent.includes('다음 달 1일 자동 초기화되며, 추가 제작이 필요하시면 담당자에게 문의해 주세요.') &&
    !domMap['#pe-modal-desc'].textContent.includes('플랜 업그레이드'),
    'PRO 0회 복사 시도 모달에서 "플랜 업그레이드" 제거 및 담백 안내 일치');

  // 5-B. Starter 한도 소진 화면: Pro 플랜 카드 1개만 노출
  frontCtx.ST.partnerInfo.tier = 'Starter';
  frontCtx.ST.quota = { tier: 'Starter', limit: 2, used: 2, remaining: 0, allowed: false, currentMonth: '2026-12' };
  frontCtx.showQuotaBlockedGate(frontCtx.ST.quota);
  assert(domMap['#blocked-plan-grid'].hidden === false &&
    domMap['#blocked-plan-card-starter'].hidden === true &&
    domMap['#blocked-plan-card-pro'].hidden === false,
    'Starter 한도 소진 화면에서 Starter 카드 숨김 + Pro 플랜 카드 1개만 노출');
  assert(domMap['#blocked-quota-pill'].textContent === 'Starter · 이번 달 2 / 2회 사용' &&
    domMap['#btn-quota-upgrade-cta'].textContent === 'Pro 플랜 업그레이드 문의하기' &&
    domMap['#btn-quota-recheck'].hidden === false,
    'Starter 한도 소진 배지·버튼 3개 정확 일치');

  // 5-C. 가망고객 한도 소진 화면: Starter · Pro 2플랜 카드 모두 노출
  frontCtx.ST.partnerInfo.tier = '가망고객';
  frontCtx.ST.quota = { tier: '가망고객', limit: 2, used: 2, remaining: 0, allowed: false };
  frontCtx.showQuotaBlockedGate(frontCtx.ST.quota);
  assert(domMap['#blocked-plan-grid'].hidden === false &&
    domMap['#blocked-plan-card-starter'].hidden === false &&
    domMap['#blocked-plan-card-pro'].hidden === false,
    '가망고객 한도 소진 화면에서 Starter · Pro 2플랜 카드 모두 노출');
  assert(domMap['#blocked-quota-pill'].textContent === '무료 체험 · 2 / 2회 사용' &&
    domMap['#blocked-title'].textContent === '무료 체험 제작 한도(2회)를 모두 사용하셨습니다' &&
    domMap['#btn-quota-upgrade-cta'].textContent === '담당자에게 플랜 시작 문의하기',
    '가망고객 한도 소진 배지·제목·버튼 정확 일치');

  // 5-D. #182232 다크 네이비 2톤 디자인 & 장식 이모티콘 0건 정적 검증
  const gateHtmlMatch = botHtml.match(/<section id="quota-blocked-gate"[\s\S]*?<\/section>/);
  const gateHtml = gateHtmlMatch ? gateHtmlMatch[0] : '';
  const bannedEmojis = ['👑', '⭐', '📁', '📂', '🔚', '🎯', '🚀', '💬', '🔄', '🛠️'];
  const foundEmojis = bannedEmojis.filter(em => gateHtml.includes(em));
  assert(gateHtml.length > 0 && foundEmojis.length === 0,
    '#quota-blocked-gate HTML 내 장식 이모티콘 0건 (' + (foundEmojis.join(',') || 'clean') + ')');
  assert(botHtml.includes('#quota-blocked-gate .btn-proposal-open') && botHtml.includes('background: #182232;'),
    '한도 소진 화면 메인 버튼 #182232 다크 네이비 2톤 통일 적용');
}

// -----------------------------------------------------------------------------
// 6. .gs 백틱 0건 · 금지어 0건 · 공개 파일 API 키 노출 0건 · LandingBuilder V7.2 배지
// -----------------------------------------------------------------------------
logs.push('\n[6] .gs 백틱 0건 · 금지어 0건 · API 키 보안 · LandingBuilder V7.2 배지 검증');
{
  const forbiddenWord = '\uB274\uC2A4\uB808\uD130';
  assert(backendSrc.indexOf('`') === -1, 'Backend_Proxy.gs 백틱(`) 0건');
  assert(magnifierSrc.indexOf('`') === -1, 'Sheet_ControlTower_Magnifier.gs 백틱(`) 0건');
  assert(backendSrc.indexOf(forbiddenWord) === -1, 'Backend_Proxy.gs 금지어 0건');
  assert(magnifierSrc.indexOf(forbiddenWord) === -1, 'Sheet_ControlTower_Magnifier.gs 금지어 0건');
  assert(botHtml.indexOf(forbiddenWord) === -1, 'InterviewBot.html 금지어 0건');
  assert(lbHtml.indexOf(forbiddenWord) === -1, 'LandingBuilder.html 금지어 0건');
  assert(!/AIzaSy[0-9A-Za-z_-]{20,}/.test(botHtml), 'InterviewBot.html 하드코딩 API 키 0건');
  assert(lbHtml.includes('고마워톡 조종석 <small>V7.5</small>') &&
    lbHtml.includes('🚀 V7.5 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링'),
    'LandingBuilder.html 상단 배지 및 보조 안내 V7.4 동기화 완료');
}

console.log(logs.join('\n'));
console.log('\n=== V7.2 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
if (fail > 0) process.exit(1);
