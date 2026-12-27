/**
 * tests/test_v601_auth_guard_and_member_sync.js
 * 고마워톡 V6.0.1 전화번호 미등록 계정 접속 차단 + 회원 정보 양 시트 동기화 + 카톡 닉네임 자동 채움 전수 검증 스위트
 *
 * 검증 5대 시나리오:
 *  [0] 정적 무결성 (백틱 0건, 금지어 0건, 구형 텍스트 모델 0건, API 키 하드코딩 0건, 메뉴 항목 등록)
 *  [1] phone_number 없는 카카오 계정 verifyUserAndQuota 선차단 (PHONE_NUMBER_REQUIRED, 유령 행 0건, userToken 미발급) + 토큰 우회 차단
 *  [2] InterviewBot.html 차단 UI("전화번호가 없는 계정입니다"), 세션 초기화, prompt=login 계정 전환 재로그인(edit: state 보존) 검증
 *  [3] 관제탑에서 김미향을 브랜딩포유 / ↳ 관리자 / PRO로 수정 시 캠페인접수이력 즉시 동기화 + PRO 팀 공유 + 10회 합산 쿼터 반영
 *  [4] syncAllMemberProfilesToHistoryMenu 1클릭 일괄 동기화 + kakaoId·전화번호 공백 행 격리 안전성 + 단독 Magnifier 폴백
 *  [5] 카톡 닉네임 공백 기존 회원 재로그인/제출/수정 시 관제탑·캠페인접수이력 양 시트 자동 채움(Backfill, 중복 행 0건)
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');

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

function readUtf8(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function createGasSandbox(backendSrc, magnifierSrc) {
  const props = {
    SPREADSHEET_ID: 'MOCK_SS_V601',
    USER_TOKEN_SECRET: 'V601_TEST_SECRET',
    INTERVIEW_BOT_URL: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html'
  };
  const sheetData = {};
  const sheetOrder = [];
  const sheetMeta = {};
  const driveFiles = {};
  const kakaoProfileMap = {};
  const uiAlerts = [];
  const uiMenuItems = [];
  let driveSeq = 1;

  function ensureMeta(name) {
    if (!sheetMeta[name]) {
      sheetMeta[name] = {
        frozenRows: 0,
        frozenColumns: 0,
        hiddenCols: {},
        rowHeights: {},
        validations: {},
        colWidths: {}
      };
    }
    return sheetMeta[name];
  }

  function formatKstMock(dateObj, fmt) {
    const d = (dateObj instanceof Date && !isNaN(dateObj.getTime())) ? dateObj : new Date();
    const kst = new Date(d.getTime() + 9 * 3600000);
    const p2 = n => String(n).padStart(2, '0');
    const y = kst.getUTCFullYear();
    const mo = p2(kst.getUTCMonth() + 1);
    const da = p2(kst.getUTCDate());
    const hh = p2(kst.getUTCHours());
    const mi = p2(kst.getUTCMinutes());
    const ss = p2(kst.getUTCSeconds());
    if (fmt === 'yyyy-MM') return y + '-' + mo;
    if (fmt === 'yyyy-MM-dd') return y + '-' + mo + '-' + da;
    if (fmt === 'yyyyMMdd') return '' + y + mo + da;
    if (fmt === 'yyyyMMdd_HHmm') return '' + y + mo + da + '_' + hh + mi;
    if (fmt === 'yyyyMMdd_HHmmss') return '' + y + mo + da + '_' + hh + mi + ss;
    if (fmt === 'yyyy-MM-dd HH:mm:ss') return y + '-' + mo + '-' + da + ' ' + hh + ':' + mi + ':' + ss;
    return y + '-' + mo + '-' + da + ' ' + hh + ':' + mi;
  }

  function makeSheet(name) {
    if (!sheetData[name]) {
      sheetData[name] = [];
      sheetOrder.push(name);
    }
    const meta = ensureMeta(name);
    const sh = {
      getName: () => name,
      getParent: () => ssObj,
      getLastRow: () => {
        const rows = sheetData[name];
        for (let i = rows.length - 1; i >= 0; i--) {
          if (rows[i] && rows[i].some(v => v !== '' && v !== null && v !== undefined)) return i + 1;
        }
        return 0;
      },
      getLastColumn: () => {
        let max = 0;
        sheetData[name].forEach(r => { if (r && r.length > max) max = r.length; });
        return max;
      },
      getMaxRows: () => Math.max(1000, sheetData[name].length),
      getMaxColumns: () => Math.max(13, sh.getLastColumn()),
      insertRowsAfter: () => {},
      insertColumnsAfter: () => {},
      deleteColumns: (startCol, count) => {
        sheetData[name].forEach(r => { if (r) r.splice(startCol - 1, count); });
      },
      deleteRow: (rowNum) => {
        sheetData[name].splice(rowNum - 1, 1);
      },
      setFrozenRows: (n) => { meta.frozenRows = n; },
      setFrozenColumns: (n) => { meta.frozenColumns = n; },
      setColumnWidth: (c, w) => { meta.colWidths[c] = w; },
      hideColumns: (c) => { meta.hiddenCols[c] = true; },
      setRowHeight: (r, h) => { meta.rowHeights[r] = h; },
      setRowHeights: (r, n, h) => { for (let i = 0; i < n; i++) meta.rowHeights[r + i] = h; },
      copyTo: () => {
        const tmpName = '__copy_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        sheetData[tmpName] = sheetData[name].map(r => (r ? r.slice() : []));
        sheetOrder.push(tmpName);
        ensureMeta(tmpName);
        return {
          setName: (newNm) => {
            sheetData[newNm] = sheetData[tmpName];
            delete sheetData[tmpName];
            const idx = sheetOrder.indexOf(tmpName);
            if (idx !== -1) sheetOrder[idx] = newNm;
            sheetMeta[newNm] = sheetMeta[tmpName];
            delete sheetMeta[tmpName];
          }
        };
      },
      appendRow: (arr) => {
        sheetData[name].push(arr.slice());
      },
      getDataRange: () => sh.getRange(1, 1, Math.max(1, sh.getLastRow()), Math.max(1, sh.getLastColumn())),
      getRange: (r, c, nr, nc) => {
        const numR = nr || 1;
        const numC = nc || 1;
        const rng = {
          getSheet: () => sh,
          getRow: () => r,
          getColumn: () => c,
          getValues: () => {
            const out = [];
            for (let i = 0; i < numR; i++) {
              const row = sheetData[name][r - 1 + i] || [];
              const sliced = [];
              for (let j = 0; j < numC; j++) {
                sliced.push(row[c - 1 + j] !== undefined ? row[c - 1 + j] : '');
              }
              out.push(sliced);
            }
            return out;
          },
          getValue: () => {
            const row = sheetData[name][r - 1] || [];
            return row[c - 1] !== undefined ? row[c - 1] : '';
          },
          setValues: (mat) => {
            for (let i = 0; i < mat.length; i++) {
              while (sheetData[name].length < r + i) sheetData[name].push([]);
              const row = sheetData[name][r - 1 + i];
              for (let j = 0; j < mat[i].length; j++) {
                row[c - 1 + j] = mat[i][j];
              }
            }
            return rng;
          },
          setValue: (v) => {
            while (sheetData[name].length < r) sheetData[name].push([]);
            sheetData[name][r - 1][c - 1] = v;
            return rng;
          },
          clearContent: () => {
            for (let i = 0; i < numR; i++) {
              if (!sheetData[name][r - 1 + i]) continue;
              for (let j = 0; j < numC; j++) sheetData[name][r - 1 + i][c - 1 + j] = '';
            }
            return rng;
          },
          clearDataValidations: () => { meta.validations = {}; return rng; },
          setDataValidation: (rule) => {
            for (let j = 0; j < numC; j++) {
              meta.validations[(r) + ':' + (c + j)] = rule;
              meta.validations['col:' + (c + j)] = rule;
            }
            return rng;
          },
          getDataValidation: () => meta.validations[r + ':' + c] || null,
          insertCheckboxes: () => {
            meta.validations[r + ':' + c] = { getCriteriaType: () => 'CHECKBOX' };
            return rng;
          },
          setNumberFormat: () => rng,
          setWrapStrategy: () => rng,
          setWrap: () => rng,
          setVerticalAlignment: () => rng,
          setHorizontalAlignment: () => rng,
          setBackground: () => rng,
          setBackgrounds: () => rng,
          setFontColor: () => rng,
          setFontWeight: () => rng,
          setFontSize: () => rng
        };
        return rng;
      }
    };
    return sh;
  }

  const ssObj = {
    getSheetByName: (nm) => sheetData[nm] ? makeSheet(nm) : null,
    insertSheet: (nm) => makeSheet(nm),
    getSheets: () => sheetOrder.map(nm => makeSheet(nm)),
    toast: () => {}
  };

  function makeDriveFile(id, name, content, createdDate) {
    const rec = { id, name, content, created: createdDate || new Date() };
    driveFiles[id] = rec;
    return wrapDriveFile(rec);
  }

  function wrapDriveFile(rec) {
    return {
      getId: () => rec.id,
      getName: () => rec.name,
      getUrl: () => 'https://drive.google.com/file/d/' + rec.id + '/view',
      getDateCreated: () => rec.created,
      getBlob: () => ({ getDataAsString: () => rec.content }),
      setContent: (newContent) => { rec.content = String(newContent); }
    };
  }

  const intakeFolder = {
    getName: () => '파트너접수함',
    createFile: (name, content) => {
      const fid = 'FILE_V601_' + (driveSeq++);
      return makeDriveFile(fid, name, content, new Date());
    },
    getFiles: () => {
      const list = Object.keys(driveFiles).map(k => wrapDriveFile(driveFiles[k]));
      let idx = 0;
      return { hasNext: () => idx < list.length, next: () => list[idx++] };
    }
  };

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    Logger: { log: () => {} },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType: function () { return this; },
        getContent: function () { return this._txt; }
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props.hasOwnProperty(k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    CacheService: {
      getScriptCache: () => {
        const mem = {};
        return { get: (k) => mem[k] || null, put: (k, v) => { mem[k] = v; } };
      }
    },
    Utilities: {
      formatDate: (d, tz, fmt) => formatKstMock(d, fmt),
      computeHmacSha256Signature: (msg, secret) => Array.from(crypto.createHmac('sha256', String(secret)).update(String(msg)).digest()),
      base64EncodeWebSafe: (data) => {
        const buf = Buffer.isBuffer(data) ? data : (Array.isArray(data) ? Buffer.from(data.map(b => b & 0xff)) : Buffer.from(String(data), 'utf8'));
        return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      },
      base64DecodeWebSafe: (str) => {
        const norm = String(str).replace(/-/g, '+').replace(/_/g, '/');
        return Array.from(Buffer.from(norm, 'base64'));
      },
      newBlob: (bytes) => ({
        getDataAsString: () => Buffer.from(bytes).toString('utf8')
      })
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        const u = String(url || '');
        if (u.indexOf('kapi.kakao.com/v2/user/me') !== -1) {
          const authHdr = (opts && opts.headers && opts.headers.Authorization) ? String(opts.headers.Authorization) : '';
          const tok = authHdr.replace(/^Bearer\s+/i, '').trim();
          const profile = kakaoProfileMap[tok];
          if (!profile) {
            return { getResponseCode: () => 401, getContentText: () => '{"msg":"invalid token"}' };
          }
          return { getResponseCode: () => 200, getContentText: () => JSON.stringify(profile) };
        }
        return { getResponseCode: () => 200, getContentText: () => '{"ok":true}' };
      }
    },
    DriveApp: {
      getFoldersByName: () => {
        let used = false;
        return { hasNext: () => !used, next: () => { used = true; return intakeFolder; } };
      },
      createFolder: () => intakeFolder,
      getFileById: (fid) => {
        if (!driveFiles[fid]) throw new Error('File not found: ' + fid);
        return wrapDriveFile(driveFiles[fid]);
      }
    },
    SpreadsheetApp: {
      WrapStrategy: { CLIP: 'CLIP' },
      openById: () => ssObj,
      getActiveSpreadsheet: () => ssObj,
      flush: () => {},
      newDataValidation: () => {
        const rule = { _values: [] };
        return {
          requireValueInList: function (arr) { rule._values = arr.slice(); return this; },
          setAllowInvalid: function () { return this; },
          setHelpText: function () { return this; },
          build: function () { return rule; }
        };
      },
      getUi: () => ({
        ButtonSet: { OK: 'OK' },
        alert: (title, msg) => { uiAlerts.push({ title: String(title || ''), msg: String(msg || '') }); },
        showModalDialog: () => {},
        createMenu: (name) => {
          const menuObj = {
            addItem: function (label, fn) { uiMenuItems.push({ menu: name, label, fn }); return this; },
            addSeparator: function () { return this; },
            addToUi: function () { return this; }
          };
          return menuObj;
        }
      })
    },
    HtmlService: {
      createHtmlOutput: (html) => ({
        _html: html,
        setWidth: function () { return this; },
        setHeight: function () { return this; },
        getContent: function () { return this._html; }
      })
    }
  };

  vm.createContext(sandbox);
  if (backendSrc) vm.runInContext(backendSrc, sandbox, { filename: 'Backend_Proxy.gs' });
  if (magnifierSrc) vm.runInContext(magnifierSrc, sandbox, { filename: 'Sheet_ControlTower_Magnifier.gs' });

  function post(bodyObj) {
    const res = sandbox.doPost({ postData: { contents: JSON.stringify(bodyObj) } });
    return JSON.parse(res.getContent());
  }

  return {
    box: sandbox,
    ss: ssObj,
    sheetData,
    sheetMeta,
    driveFiles,
    kakaoProfileMap,
    uiAlerts,
    uiMenuItems,
    makeDriveFile,
    post
  };
}

function makeSampleCampaign(title, brand, ownerName) {
  return {
    meta: { brand_name: brand || '테스트채널', sub_industry: '전문가/컨설팅', created_at: '2026-12-09 10:00' },
    partner_info: { channel_name: brand || '테스트채널', owner_name: ownerName || '' },
    tab1_basic_settings: { title_30chars: title || '신규 캠페인', channel_name: brand || '테스트채널' },
    tab1_landing: { admin_title: title || '신규 캠페인', blocks: [{ id: 'block1', headline: '헤드라인', body: '본문 내용' }] },
    tab2_survey_form: { questions: [] },
    tab3_welcome_message: { body: '신청이 접수되었습니다.' },
    tab4_interval_messages: [],
    tab5_date_messages: []
  };
}

(function run() {
  console.log('=== V6.0.1 Phone-Number Auth Guard, Member Sync & Nickname Backfill Verification Suite ===\n');

  const backendSrc = readUtf8('Backend_Proxy.gs');
  const magnifierSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const botHtml = readUtf8('InterviewBot.html');

  // ───────────────────────────────────────────────────────────────
  // [0] Static Integrity & Menu Spec
  // ───────────────────────────────────────────────────────────────
  logs.push('[0] Static Integrity & V6.0.1 Spec');
  assert(!backendSrc.includes('`'), 'Backend_Proxy.gs has 0 backticks');
  assert(!magnifierSrc.includes('`'), 'Sheet_ControlTower_Magnifier.gs has 0 backticks');

  const bannedTerm = '\uB274\uC2A4\uB808\uD130';
  assert(
    !backendSrc.includes(bannedTerm) && !magnifierSrc.includes(bannedTerm) && !botHtml.includes(bannedTerm),
    '0 banned Kakao newsletter terms across all V6.0.1 modified files'
  );
  const legacyModelRe = /gemini-(?:1\.5|2\.0|2\.5)-(?:pro|flash)(?!-image|-exp-image)/i;
  assert(
    !legacyModelRe.test(backendSrc) && !legacyModelRe.test(botHtml),
    '0 legacy Gemini 1.5/2.0/2.5 text model references'
  );
  assert(!/AIzaSy[0-9A-Za-z_-]{20,}/.test(botHtml), 'InterviewBot.html has 0 hardcoded GEMINI_API_KEY');

  const menuSb = createGasSandbox(backendSrc, magnifierSrc);
  menuSb.box.onOpen();
  assert(
    menuSb.uiMenuItems.some(m => m.fn === 'syncAllMemberProfilesToHistoryMenu' && m.label.includes('회원 정보') && m.label.includes('일괄 동기화')),
    'Top menu [🔍 관제탑 돋보기] registers [🔄 회원 정보(채널·역할·플랜) 양 시트 일괄 동기화]'
  );

  // ───────────────────────────────────────────────────────────────
  // [1] Scenario 1: Phone-Number-Less Kakao Account Immediate Server Block
  // ───────────────────────────────────────────────────────────────
  logs.push('\n[1] Scenario 1: Phone-Number-Less Kakao Account Immediate Server Block & Token Guard');
  const sb1 = createGasSandbox(backendSrc, magnifierSrc);
  sb1.box.setupV23ControlTowerSheet();
  sb1.box.ensureCampaignHistorySheet_(sb1.ss);

  const cSheet1 = sb1.ss.getSheetByName('파트너캠페인관제탑');
  const hSheet1 = sb1.ss.getSheetByName('캠페인접수이력');
  const initControlRows = cSheet1.getLastRow();
  const initHistoryRows = hSheet1.getLastRow();

  sb1.kakaoProfileMap['TOK_NO_PHONE'] = {
    id: 'K_NO_PHONE_01',
    kakao_account: {
      name: '미인증유저',
      profile: { nickname: '폰없는닉' }
    }
  };
  sb1.kakaoProfileMap['TOK_SHORT_PHONE'] = {
    id: 'K_SHORT_02',
    kakao_account: {
      name: '짧은번호',
      phone_number: '010-123',
      profile: { nickname: '짧은번호닉' }
    }
  };
  sb1.kakaoProfileMap['TOK_DUMMY_PHONE'] = {
    id: 'K_DUMMY_03',
    kakao_account: {
      name: '더미번호',
      phone_number: '010-0000-0000',
      profile: { nickname: '더미닉' }
    }
  };

  const blk1 = sb1.post({ action: 'verifyUserAndQuota', accessToken: 'TOK_NO_PHONE' });
  assert(
    blk1.ok === false && blk1.success === false && blk1.allowed === false && blk1.code === 'PHONE_NUMBER_REQUIRED',
    'verifyUserAndQuota blocks phone-less Kakao account with ok=false, success=false, allowed=false, code=PHONE_NUMBER_REQUIRED'
  );
  assert(
    typeof blk1.message === 'string' && blk1.message.includes('전화번호가 없는 계정입니다'),
    'Block response carries exact user guidance message'
  );
  assert(!blk1.userToken, 'No userToken issued for phone-less account');
  assert(cSheet1.getLastRow() === initControlRows, '0 ghost rows created in 고마워톡_통합관제탑');
  assert(hSheet1.getLastRow() === initHistoryRows, '0 ghost rows created in 캠페인접수이력');

  const blkShort = sb1.post({ action: 'verifyUserAndQuota', accessToken: 'TOK_SHORT_PHONE' });
  assert(blkShort.code === 'PHONE_NUMBER_REQUIRED' && !blkShort.userToken, 'Invalid <9 digit phone number also blocked');
  const blkDummy = sb1.post({ action: 'verifyUserAndQuota', accessToken: 'TOK_DUMMY_PHONE' });
  assert(blkDummy.code === 'PHONE_NUMBER_REQUIRED' && !blkDummy.userToken, 'Dummy 010-0000-0000 phone number also blocked');
  assert(cSheet1.getLastRow() === initControlRows && hSheet1.getLastRow() === initHistoryRows, 'Still 0 ghost rows after repeated blocked attempts');

  // Token-based bypass attempts (forged/legacy token without phone) must be blocked across submit/revision/clone/hub
  const noPhoneToken = sb1.box.signUserToken_('K_NO_PHONE_01', '미인증유저', '', '폰없는닉');
  const subBypass = sb1.post({
    action: 'submit_campaign',
    userToken: noPhoneToken,
    phone: '01099998888', // even if caller tries to spoof phone in body!
    payload: makeSampleCampaign('우회시도', '우회채널')
  });
  assert(subBypass.ok === false && subBypass.code === 'PHONE_NUMBER_REQUIRED', 'submit_campaign blocks phone-less userToken even with spoofed body phone');

  const revBypass = sb1.post({
    action: 'submit_partner_revision',
    userToken: noPhoneToken,
    fileId: 'FILE_ANY',
    patch: {}
  });
  assert(revBypass.ok === false && revBypass.code === 'PHONE_NUMBER_REQUIRED', 'submit_partner_revision blocks phone-less userToken');

  const cloneBypass = sb1.post({
    action: 'clone_partner_campaign',
    userToken: noPhoneToken,
    sourceFileId: 'FILE_ANY'
  });
  assert(cloneBypass.ok === false && cloneBypass.code === 'PHONE_NUMBER_REQUIRED', 'clone_partner_campaign blocks phone-less userToken');

  const listBypass = sb1.post({ action: 'list_partner_campaigns', userToken: noPhoneToken });
  assert(listBypass.ok === false && listBypass.code === 'PHONE_NUMBER_REQUIRED', 'list_partner_campaigns blocks phone-less userToken');

  // ───────────────────────────────────────────────────────────────
  // [2] Scenario 2: InterviewBot.html Phone-Required Block UX & prompt=login Switch
  // ───────────────────────────────────────────────────────────────
  logs.push('\n[2] Scenario 2: InterviewBot.html Blocked UI, Session Clear & prompt=login Re-Login');
  assert(botHtml.includes('id="phone-required-gate"'), 'InterviewBot.html defines #phone-required-gate section');
  assert(botHtml.includes('전화번호가 없는 계정입니다'), 'Blocked UI displays title "전화번호가 없는 계정입니다"');
  assert(
    botHtml.includes('실명·본인인증 전화번호가 등록되지 않은 카카오 계정은 접속할 수 없습니다. 카카오톡에 전화번호(본인인증)를 등록하시거나, 인증된 다른 카카오 계정으로 로그인해 주세요.'),
    'Blocked UI displays required description copy'
  );
  assert(
    botHtml.includes('id="btn-kakao-switch-account"') && botHtml.includes('다른 카카오 계정으로 로그인'),
    'Blocked UI includes [다른 카카오 계정으로 로그인] action button'
  );
  assert(
    botHtml.includes("res.code === 'PHONE_NUMBER_REQUIRED'") && botHtml.includes('showPhoneRequiredBlockedGate(res)'),
    'verifyUserAndQuotaWithBackend intercepts code === PHONE_NUMBER_REQUIRED and opens blocked gate'
  );
  assert(
    botHtml.includes('window.Kakao.Auth.setAccessToken(null)') &&
    botHtml.includes('clearTabAuthSession()') &&
    botHtml.includes('clearKakaoOAuthPending()') &&
    botHtml.includes('stripOAuthParamsFromUrl()'),
    'clearCachedKakaoAndLocalAuthSessions clears Kakao SDK access token & all local auth sessions to prevent infinite retry loop'
  );

  // Extract and unit-test buildKakaoAuthorizeUrl logic directly from InterviewBot.html!
  const buildFnMatch = botHtml.match(/function buildKakaoAuthorizeUrl\(opts\)\s*\{[\s\S]*?\n\}/);
  assert(!!buildFnMatch, 'buildKakaoAuthorizeUrl function found in InterviewBot.html');
  if (buildFnMatch) {
    const authCtx = {
      PARTNER_BOT_CONFIG: { KAKAO_REST_API_KEY: 'TEST_REST_KEY_123' },
      getKakaoRedirectUri: () => 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html',
      capturePendingEditParamOnLoad: () => 'FILE_DIRECT_EDIT_77'
    };
    vm.createContext(authCtx);
    vm.runInContext(buildFnMatch[0], authCtx);

    const normalUrl = authCtx.buildKakaoAuthorizeUrl({ forceAccountSwitch: false });
    assert(
      normalUrl.includes('https://kauth.kakao.com/oauth/authorize?') &&
      !normalUrl.includes('prompt=login') &&
      normalUrl.includes('state=edit%3AFILE_DIRECT_EDIT_77'),
      'Normal login URL preserves state=edit:<fileId> without forcing prompt=login'
    );

    const switchUrl = authCtx.buildKakaoAuthorizeUrl({ prompt: 'login', forceAccountSwitch: true });
    assert(
      switchUrl.includes('prompt=login') &&
      switchUrl.includes('state=edit%3AFILE_DIRECT_EDIT_77'),
      'Account switch URL includes prompt=login AND preserves state=edit:<fileId>'
    );

    const switchNoEditUrl = authCtx.buildKakaoAuthorizeUrl({ prompt: 'login', pendingEditFileId: '' });
    assert(
      switchNoEditUrl.includes('prompt=login') && !switchNoEditUrl.includes('state='),
      'Account switch URL without pending edit includes prompt=login cleanly without empty state'
    );
  }

  // ───────────────────────────────────────────────────────────────
  // [3] Scenario 3: Real-Time Control Tower -> History Sync (김미향 -> 브랜딩포유 / ↳ 관리자 / PRO)
  // ───────────────────────────────────────────────────────────────
  logs.push('\n[3] Scenario 3: Real-Time Member Profile Sync (김미향 -> 브랜딩포유 / ↳ 관리자 / PRO)');
  const sb3 = createGasSandbox(backendSrc, magnifierSrc);
  sb3.box.setupV23ControlTowerSheet();
  const cSheet3 = sb3.ss.getSheetByName('파트너캠페인관제탑');

  sb3.kakaoProfileMap['TOK_BRAND_M'] = {
    id: 'K_BRAND_M',
    kakao_account: { name: '대표김', phone_number: '+82 10-1111-0001', profile: { nickname: '브랜딩대표' } }
  };
  sb3.kakaoProfileMap['TOK_MIHYANG'] = {
    id: 'K_MIHYANG',
    kakao_account: { name: '김미향', phone_number: '+82 10-2222-3333', profile: { nickname: '미향님' } }
  };

  // 1) 브랜딩포유 Master registers as PRO and submits 2 campaigns this month
  const mLogin3 = sb3.post({ action: 'verifyUserAndQuota', accessToken: 'TOK_BRAND_M', channelName: '브랜딩포유', plan: 'PRO' });
  const mSub1 = sb3.post({ action: 'submit_campaign', userToken: mLogin3.userToken, payload: makeSampleCampaign('브랜딩 1차', '브랜딩포유') });
  const mSub2 = sb3.post({ action: 'submit_campaign', userToken: mLogin3.userToken, payload: makeSampleCampaign('브랜딩 2차', '브랜딩포유') });
  assert(mSub1.ok && mSub2.ok, '브랜딩포유 Master submitted 2 campaigns');

  // 2) 김미향 initially registers as Starter (마스터, 미향샵), submits 1st campaign -> archived to History, then submits 2nd campaign in Control Tower
  const mhLogin3 = sb3.post({ action: 'verifyUserAndQuota', accessToken: 'TOK_MIHYANG', channelName: '미향샵', plan: 'Starter' });
  const mhSub1 = sb3.post({ action: 'submit_campaign', userToken: mhLogin3.userToken, payload: makeSampleCampaign('미향 과거1차', '미향샵') });
  assert(mhSub1.ok, '김미향 1st campaign submitted under Starter / 미향샵');

  // Find 김미향 1st campaign row in Control Tower and archive it to 캠페인접수이력
  const cRowsBeforeArchive = sb3.sheetData['파트너캠페인관제탑'];
  let mhArchiveRow = -1;
  for (let r = 4; r < cRowsBeforeArchive.length; r++) {
    const meta = JSON.parse(cRowsBeforeArchive[r][12] || '{}');
    if (meta.fileId === mhSub1.fileId) { mhArchiveRow = r + 1; break; }
  }
  assert(mhArchiveRow >= 5, 'Found 김미향 1st campaign row in Control Tower: row ' + mhArchiveRow);
  const archRes = sb3.box.archiveControlTowerRowToHistory(cSheet3, mhArchiveRow);
  assert(archRes.ok === true, '김미향 1st campaign archived to 캠페인접수이력');

  // Verify 김미향 row in 캠페인접수이력 is initially 미향샵 / 👑 마스터 / Starter
  const hRowsBeforeSync = sb3.sheetData['캠페인접수이력'];
  assert(
    hRowsBeforeSync[1][0] === '미향샵' && hRowsBeforeSync[1][1] === '👑 마스터' && hRowsBeforeSync[1][5] === 'Starter',
    'Before sync, 캠페인접수이력 row for 김미향 is 미향샵 / 👑 마스터 / Starter'
  );

  // 김미향 submits 2nd campaign (now in Control Tower as Starter / 👑 마스터 / 미향샵)
  const mhSub2 = sb3.post({ action: 'submit_campaign', userToken: mhLogin3.userToken, payload: makeSampleCampaign('미향 활성2차', '미향샵') });
  assert(mhSub2.ok, '김미향 2nd campaign active in Control Tower');

  // 3) Operator edits 김미향's Control Tower row -> 채널명='브랜딩포유', 플랜='PRO', 역할='↳ 관리자' and triggers onMagnifierSheetEdit!
  let mhCtrlRow = -1;
  const cRowsNow = sb3.sheetData['파트너캠페인관제탑'];
  for (let r = 4; r < cRowsNow.length; r++) {
    const meta = JSON.parse(cRowsNow[r][12] || '{}');
    if (meta.fileId === mhSub2.fileId) { mhCtrlRow = r + 1; break; }
  }
  assert(mhCtrlRow >= 5, 'Located 김미향 active row in Control Tower: row ' + mhCtrlRow);

  cSheet3.getRange(mhCtrlRow, 1).setValue('브랜딩포유'); // 채널명
  cSheet3.getRange(mhCtrlRow, 6).setValue('PRO');        // 플랜
  cSheet3.getRange(mhCtrlRow, 2).setValue('↳ 관리자');   // 역할
  sb3.box.onMagnifierSheetEdit({ range: cSheet3.getRange(mhCtrlRow, 2), value: '↳ 관리자' });

  // Verify 캠페인접수이력 row for 김미향 synced immediately!
  const hRowAfter = sb3.sheetData['캠페인접수이력'][1];
  const hMetaAfter = JSON.parse(hRowAfter[12] || '{}');
  assert(
    hRowAfter[0] === '브랜딩포유' && hRowAfter[1] === '↳ 관리자' && hRowAfter[5] === 'PRO',
    '캠페인접수이력 existing 김미향 row synced immediately to 브랜딩포유 / ↳ 관리자 / PRO'
  );
  assert(
    hMetaAfter.channelKey === '브랜딩포유' && hMetaAfter.role === '관리자' && hMetaAfter.tier === 'Pro' && hMetaAfter.plan === 'Pro',
    '캠페인접수이력 _SYS_META synced with channelKey=브랜딩포유, role=관리자, tier=Pro'
  );
  assert(
    String(hRowAfter[6] || '').includes('4/10회'),
    '캠페인접수이력 usage column immediately updated to combined PRO quota 4/10회 (actual: ' + hRowAfter[6] + ')'
  );

  // Verify Control Tower sorting: 브랜딩포유 Master rows placed ABOVE Admin 김미향 row
  const ctrlAfter = sb3.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r[2]);
  const brandMasterIdx = ctrlAfter.findIndex(r => r[0] === '브랜딩포유' && r[1] === '👑 마스터');
  const brandAdminIdx = ctrlAfter.findIndex(r => r[0] === '브랜딩포유' && r[1] === '↳ 관리자' && r[2] === '김미향');
  assert(brandMasterIdx !== -1 && brandAdminIdx !== -1 && brandMasterIdx < brandAdminIdx, 'Control Tower sorts 브랜딩포유 Master above Admin 김미향');

  // Verify PRO Team Sharing & 10-campaign combined quota!
  const mVerifyAfter = sb3.post({ action: 'verifyUserAndQuota', accessToken: 'TOK_BRAND_M' });
  const mhVerifyAfter = sb3.post({ action: 'verifyUserAndQuota', accessToken: 'TOK_MIHYANG' });
  assert(
    mVerifyAfter.quota.tier === 'Pro' && mVerifyAfter.quota.channelUsed === 4 && mVerifyAfter.quota.remaining === 6 &&
    mhVerifyAfter.quota.tier === 'Pro' && mhVerifyAfter.quota.role === '관리자' && mhVerifyAfter.quota.channelUsed === 4 && mhVerifyAfter.quota.remaining === 6,
    'PRO 10-campaign combined quota reflects Master(2) + Admin 김미향(2) = 4/10회 (remaining=6) for both accounts'
  );

  const masterHub = sb3.post({ action: 'list_partner_campaigns', userToken: mVerifyAfter.userToken });
  const mhHub = sb3.post({ action: 'list_partner_campaigns', userToken: mhVerifyAfter.userToken });
  assert(
    masterHub.ok && masterHub.campaigns.some(c => c.fileId === mhSub1.fileId) && masterHub.campaigns.some(c => c.fileId === mhSub2.fileId),
    'PRO Team Share: 브랜딩포유 Master sees 김미향 past History & active campaigns in Hub'
  );
  assert(
    mhHub.ok && mhHub.campaigns.some(c => c.fileId === mSub1.fileId) && mhHub.campaigns.some(c => c.fileId === mSub2.fileId),
    'PRO Team Share: 김미향 (↳ 관리자) sees 브랜딩포유 Master campaigns in Hub'
  );
  const masterOpenMhOld = sb3.post({ action: 'get_partner_campaign', userToken: mVerifyAfter.userToken, fileId: mhSub1.fileId });
  assert(masterOpenMhOld.ok === true && masterOpenMhOld.fileId === mhSub1.fileId, 'PRO Master can open 김미향 synced History campaign via get_partner_campaign');

  // Verify Starter/가망고객 role forced to 👑 마스터 on edit!
  sb3.kakaoProfileMap['TOK_ST_TEST'] = {
    id: 'K_ST_ONLY',
    kakao_account: { name: '박스타터', phone_number: '+82 10-5555-7777', profile: { nickname: '스타터닉' } }
  };
  sb3.post({ action: 'verifyUserAndQuota', accessToken: 'TOK_ST_TEST', channelName: '스타터샵', plan: 'Starter' });
  const stToken = sb3.box.signUserToken_('K_ST_ONLY', '박스타터', '01055557777', '스타터닉');
  sb3.post({
    action: 'submit_campaign',
    userToken: stToken,
    channelName: '스타터샵',
    plan: 'Starter',
    payload: { partner_info: { channel_name: '스타터샵', owner_name: '박스타터', phone: '01055557777', kakao_user_id: 'K_ST_ONLY' }, meta: { brand_name: '스타터샵' } }
  });
  let stRow = -1;
  const cRowsSt = sb3.sheetData['파트너캠페인관제탑'];
  for (let r = 4; r < cRowsSt.length; r++) {
    const meta = JSON.parse(cRowsSt[r][12] || '{}');
    if (meta.kakaoId === 'K_ST_ONLY') { stRow = r + 1; break; }
  }
  cSheet3.getRange(stRow, 2).setValue('↳ 관리자');
  sb3.box.onMagnifierSheetEdit({ range: cSheet3.getRange(stRow, 2), value: '↳ 관리자' });
  const stAfterRow = sb3.sheetData['파트너캠페인관제탑'].slice(4).find(r => r && r[2] === '박스타터');
  assert(stAfterRow && stAfterRow[1] === '👑 마스터', 'Starter plan enforces 👑 마스터 role even if operator enters ↳ 관리자');

  // ───────────────────────────────────────────────────────────────
  // [4] Scenario 4: 1-Click syncAllMemberProfilesToHistoryMenu & Blank-ID Isolation (+ Standalone Magnifier)
  // ───────────────────────────────────────────────────────────────
  logs.push('\n[4] Scenario 4: 1-Click Batch Sync Menu, Blank Identity Isolation & Standalone Fallback');
  const sb4 = createGasSandbox(backendSrc, magnifierSrc);
  sb4.box.setupV23ControlTowerSheet();
  sb4.box.ensureCampaignHistorySheet_(sb4.ss);
  const cSheet4 = sb4.ss.getSheetByName('파트너캠페인관제탑');
  const hSheet4 = sb4.ss.getSheetByName('캠페인접수이력');

  // Control Tower rows:
  // Row 5: kakaoId user (K_SYNC_1) updated to PRO / ↳ 관리자 / 신채널A
  // Row 6: Pre-registered user (NO kakaoId, phone 010-7777-8888) updated to Starter / 👑 마스터 / 사전채널B
  // Row 7: Isolated row (NO kakaoId, NO phone) edited to 격리채널 / PRO
  const curYm4 = sb4.box.getCurrentYearMonth_();
  cSheet4.getRange(5, 1, 3, 13).setValues([
    ['신채널A', '↳ 관리자', '홍길동', '길동닉', '01012345678', 'PRO', '1/10회', '결제·세팅요청', curYm4 + '-09 12:00', false, false, '', JSON.stringify({ schemaVersion: 5, kakaoId: 'K_SYNC_1', channelName: '신채널A', role: '관리자', plan: 'Pro', fileId: 'F_C1' })],
    ['사전채널B', '↳ 관리자', '사전회원', '', '010-7777-8888', 'Starter', '1/2회', '미확인', curYm4 + '-09 11:00', false, false, '', JSON.stringify({ schemaVersion: 5, kakaoId: '', channelName: '사전채널B', role: '마스터', plan: 'Starter', fileId: 'F_C2' })],
    ['격리채널X', '👑 마스터', '미식별자1', '', '', 'PRO', '0/10회', '미확인', curYm4 + '-09 10:00', false, false, '', JSON.stringify({ schemaVersion: 5, kakaoId: '', channelName: '격리채널X', role: '마스터', plan: 'Pro', fileId: '' })]
  ]);

  // History rows:
  // Row 2: K_SYNC_1 old mismatched row (구채널A / 👑 마스터 / 가망고객)
  // Row 3: Pre-registered phone match row (01077778888, old 구사전채널 / 가망고객)
  // Row 4: Another blank-identity row (NO kakaoId, NO phone, 타인채널Y / 가망고객) -> MUST NOT BE TOUCHED!
  hSheet4.getRange(2, 1, 3, 13).setValues([
    ['구채널A', '👑 마스터', '홍길동', '길동닉', '01012345678', '가망고객', '1/2회', '세팅완료', curYm4 + '-05 09:00', false, false, '', JSON.stringify({ schemaVersion: 5, kakaoId: 'K_SYNC_1', channelName: '구채널A', role: '마스터', plan: '가망고객', fileId: 'F_H1' })],
    ['구사전채널', '👑 마스터', '사전회원', '', '01077778888', '가망고객', '1/2회', '세팅완료', curYm4 + '-04 09:00', false, false, '', JSON.stringify({ schemaVersion: 5, kakaoId: '', channelName: '구사전채널', role: '마스터', plan: '가망고객', fileId: 'F_H2' })],
    ['타인채널Y', '👑 마스터', '미식별타인', '', '', '가망고객', '1/2회', '세팅완료', curYm4 + '-03 09:00', false, false, '', JSON.stringify({ schemaVersion: 5, kakaoId: '', channelName: '타인채널Y', role: '마스터', plan: '가망고객', fileId: 'F_H3' })]
  ]);

  const batchRes = sb4.box.syncAllMemberProfilesToHistoryMenu();
  assert(batchRes.ok === true && batchRes.syncedHistoryRows === 2, '1-click batch sync corrected 2 mismatched History rows (actual: ' + batchRes.syncedHistoryRows + ')');
  assert(batchRes.skippedIsolatedRows === 1, '1-click batch sync detected & isolated 1 blank-identity row');
  assert(sb4.uiAlerts.length >= 1 && sb4.uiAlerts[0].msg.includes('캠페인접수이력 보정 행: 2건'), 'Menu displays UI alert summarizing synced row counts');

  const hRows4After = sb4.sheetData['캠페인접수이력'].slice(1).filter(r => r && r[2]);
  const hHong = hRows4After.find(r => r[2] === '홍길동');
  const hPre = hRows4After.find(r => r[2] === '사전회원');
  const hBlankOther = hRows4After.find(r => r[2] === '미식별타인');

  assert(hHong && hHong[0] === '신채널A' && hHong[1] === '↳ 관리자' && hHong[5] === 'PRO', 'kakaoId-matched History row (홍길동) synced to 신채널A / ↳ 관리자 / PRO');
  assert(hPre && hPre[0] === '사전채널B' && hPre[1] === '👑 마스터' && hPre[5] === 'Starter', 'Phone-matched pre-registered History row (사전회원) synced to 사전채널B / 👑 마스터 / Starter');
  assert(hBlankOther && hBlankOther[0] === '타인채널Y' && hBlankOther[5] === '가망고객', 'Blank kakaoId & phone row (미식별타인) strictly isolated and untouched');

  // Real-time edit on isolated blank row must NOT overwrite blank History row either
  const cBlankRowIdx = sb4.sheetData['파트너캠페인관제탑'].slice(4).findIndex(r => r && r[2] === '미식별자1') + 5;
  cSheet4.getRange(cBlankRowIdx, 1).setValue('단독변경채널');
  sb4.box.onMagnifierSheetEdit({ range: cSheet4.getRange(cBlankRowIdx, 1), value: '단독변경채널' });
  const hBlankOtherAfterRt = sb4.sheetData['캠페인접수이력'].slice(1).find(r => r && r[2] === '미식별타인');
  assert(hBlankOtherAfterRt && hBlankOtherAfterRt[0] === '타인채널Y', 'Real-time edit on blank-ID Control row only updates itself (0 cross-overwrite on blank History row)');

  // Standalone Sheet_ControlTower_Magnifier.gs fallback (NO Backend_Proxy.gs loaded!)
  const sbStandalone = createGasSandbox(null, magnifierSrc);
  const stCtrl = sbStandalone.ss.insertSheet('고마워톡_통합관제탑');
  const stHist = sbStandalone.ss.insertSheet('캠페인접수이력');
  stCtrl.getRange(4, 1, 1, 13).setValues([sbStandalone.box.MAG_HEADERS_V5]);
  stHist.getRange(1, 1, 1, 13).setValues([sbStandalone.box.MAG_HISTORY_HEADERS_V5]);
  stCtrl.getRange(5, 1, 1, 13).setValues([
    ['단독신채널', '↳ 관리자', '단독유저', '단독닉', '010-4444-5555', 'PRO', '1/10회', '결제·세팅요청', '2026-12-09 14:00', false, false, '', JSON.stringify({ kakaoId: 'K_SOLO_1', channelName: '단독구채널', role: '마스터', plan: 'Starter' })]
  ]);
  stHist.getRange(2, 1, 1, 13).setValues([
    ['단독구채널', '👑 마스터', '단독유저', '단독닉', '01044445555', 'Starter', '1/2회', '세팅완료', '2026-12-01 10:00', false, false, '', JSON.stringify({ kakaoId: 'K_SOLO_1', channelName: '단독구채널', role: '마스터', plan: 'Starter' })]
  ]);
  const soloRes = sbStandalone.box.syncAllMemberProfilesToHistoryMenu();
  const soloHistRow = sbStandalone.sheetData['캠페인접수이력'][1];
  assert(
    soloRes.ok === true && soloRes.syncedHistoryRows === 1 &&
    soloHistRow[0] === '단독신채널' && soloHistRow[1] === '↳ 관리자' && soloHistRow[5] === 'PRO',
    'Standalone Sheet_ControlTower_Magnifier.gs fallback syncs History accurately without Backend_Proxy.gs'
  );

  // ───────────────────────────────────────────────────────────────
  // [5] Scenario 5: Kakao Nickname Automatic Backfill Across Both Sheets (0 Duplicate Rows)
  // ───────────────────────────────────────────────────────────────
  logs.push('\n[5] Scenario 5: Existing Member Kakao Nickname Automatic Backfill Across Both Sheets');
  const sb5 = createGasSandbox(backendSrc, magnifierSrc);
  sb5.box.setupV23ControlTowerSheet();
  sb5.box.ensureCampaignHistorySheet_(sb5.ss);
  const cSheet5 = sb5.ss.getSheetByName('파트너캠페인관제탑');
  const hSheet5 = sb5.ss.getSheetByName('캠페인접수이력');
  const curYm5 = sb5.box.getCurrentYearMonth_();

  // Seed legacy migrated member rows with EMPTY 카톡 닉네임 ("") in BOTH Control Tower and History
  sb5.makeDriveFile('FILE_LEG_1', 'leg1.json', JSON.stringify(makeSampleCampaign('레거시1차', '레거시한의원')));
  sb5.makeDriveFile('FILE_LEG_2', 'leg2.json', JSON.stringify(makeSampleCampaign('레거시2차', '레거시한의원')));

  cSheet5.getRange(5, 1, 2, 13).setValues([
    // Member 1: matched by kakaoId, empty nickname
    ['레거시한의원', '👑 마스터', '이레거시', '', '01088889999', 'PRO', '2/10회', '결제·세팅요청', curYm5 + '-08 10:00', false, false, '', JSON.stringify({ schemaVersion: 5, kakaoId: 'K_LEG_1', kakaoNickname: '', channelName: '레거시한의원', role: '마스터', plan: 'Pro', fileId: 'FILE_LEG_2', v55RowMode: 'CAMPAIGN' })],
    // Member 2: pre-registered row (empty kakaoId, matched by phone), empty nickname
    ['사전카페', '👑 마스터', '박사전', '', '010-6666-7777', 'Starter', '0/2회', '미확인', curYm5 + '-07 10:00', false, false, '', JSON.stringify({ schemaVersion: 5, kakaoId: '', kakaoNickname: '', channelName: '사전카페', role: '마스터', plan: 'Starter', fileId: '' })]
  ]);
  hSheet5.getRange(2, 1, 2, 13).setValues([
    ['레거시한의원', '👑 마스터', '이레거시', '', '01088889999', 'PRO', '2/10회', '세팅완료', curYm5 + '-02 09:00', false, false, '', JSON.stringify({ schemaVersion: 5, kakaoId: 'K_LEG_1', kakaoNickname: '', channelName: '레거시한의원', role: '마스터', plan: 'Pro', fileId: 'FILE_LEG_1', v55RowMode: 'CAMPAIGN' })],
    ['사전카페', '👑 마스터', '박사전', '', '01066667777', 'Starter', '1/2회', '세팅완료', curYm5 + '-01 09:00', false, false, '', JSON.stringify({ schemaVersion: 5, kakaoId: '', kakaoNickname: '', channelName: '사전카페', role: '마스터', plan: 'Starter', fileId: 'FILE_PRE_H1', v55RowMode: 'CAMPAIGN' })]
  ]);

  const ctrlCountBefore = sb5.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r[2]).length;
  const histCountBefore = sb5.sheetData['캠페인접수이력'].slice(1).filter(r => r && r[2]).length;

  // Member 1 re-logs in via Kakao (kakao_account.profile.nickname present)
  sb5.kakaoProfileMap['TOK_LEG_1'] = {
    id: 'K_LEG_1',
    kakao_account: {
      name: '이레거시',
      phone_number: '+82 10-8888-9999',
      profile: { nickname: '행복한원장님' }
    },
    properties: { nickname: '구형프로퍼티닉' }
  };
  // Member 2 re-logs in via Kakao (only properties.nickname fallback present!)
  sb5.kakaoProfileMap['TOK_PRE_2'] = {
    id: 'K_PRE_2',
    kakao_account: {
      name: '박사전',
      phone_number: '+82 10-6666-7777',
      profile: {}
    },
    properties: { nickname: '사전카페사장님' }
  };

  const legVerify = sb5.post({ action: 'verifyUserAndQuota', accessToken: 'TOK_LEG_1' });
  const preVerify = sb5.post({ action: 'verifyUserAndQuota', accessToken: 'TOK_PRE_2' });
  assert(legVerify.ok && legVerify.user.kakaoNickname === '행복한원장님', 'verifyUserAndQuota prioritizes kakao_account.profile.nickname');
  assert(preVerify.ok && preVerify.user.kakaoNickname === '사전카페사장님', 'verifyUserAndQuota falls back to properties.nickname');

  const ctrlRows5 = sb5.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r[2]);
  const histRows5 = sb5.sheetData['캠페인접수이력'].slice(1).filter(r => r && r[2]);
  assert(ctrlRows5.length === ctrlCountBefore && histRows5.length === histCountBefore, '0 duplicate rows created during nickname backfill');

  const cLeg5 = ctrlRows5.find(r => r[2] === '이레거시');
  const hLeg5 = histRows5.find(r => r[2] === '이레거시');
  const cPre5 = ctrlRows5.find(r => r[2] === '박사전');
  const hPre5 = histRows5.find(r => r[2] === '박사전');

  assert(
    cLeg5 && cLeg5[3] === '행복한원장님' && JSON.parse(cLeg5[12]).kakaoNickname === '행복한원장님',
    'Member 1 Control Tower row backfilled with 카톡 닉네임 & _SYS_META.kakaoNickname'
  );
  assert(
    hLeg5 && hLeg5[3] === '행복한원장님' && JSON.parse(hLeg5[12]).kakaoNickname === '행복한원장님',
    'Member 1 캠페인접수이력 row backfilled with 카톡 닉네임 & _SYS_META.kakaoNickname'
  );
  assert(
    cPre5 && cPre5[3] === '사전카페사장님' && JSON.parse(cPre5[12]).kakaoNickname === '사전카페사장님',
    'Pre-registered Member 2 Control Tower row backfilled via phone match (properties.nickname fallback)'
  );
  assert(
    hPre5 && hPre5[3] === '사전카페사장님' && JSON.parse(hPre5[12]).kakaoNickname === '사전카페사장님',
    'Pre-registered Member 2 캠페인접수이력 row backfilled via phone match'
  );

  // Also test nickname update backfill during submit_partner_revision!
  const updatedNickToken = sb5.box.signUserToken_('K_LEG_1', '이레거시', '01088889999', '새로바뀐닉네임');
  const revNickRes = sb5.post({
    action: 'submit_partner_revision',
    userToken: updatedNickToken,
    fileId: 'FILE_LEG_2',
    patch: { tab1_landing: { admin_title: '수정된 레거시 타이틀' } },
    partnerRevisionMemo: '닉네임 갱신 테스트'
  });
  assert(revNickRes.ok === true, 'submit_partner_revision succeeded with updated nickname');
  const cLegRev = sb5.sheetData['파트너캠페인관제탑'].slice(4).find(r => r && r[2] === '이레거시');
  const hLegRev = sb5.sheetData['캠페인접수이력'].slice(1).find(r => r && r[2] === '이레거시');
  assert(
    cLegRev && cLegRev[3] === '새로바뀐닉네임' && hLegRev && hLegRev[3] === '새로바뀐닉네임',
    'submit_partner_revision updates 카톡 닉네임 across both Control Tower and 캠페인접수이력'
  );

  console.log(logs.join('\n'));
  console.log('\n=== V6.0.1 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
})();
