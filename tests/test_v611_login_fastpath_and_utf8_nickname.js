/**
 * tests/test_v611_login_fastpath_and_utf8_nickname.js
 * 고마워톡 V6.1.1 카카오 로그인 타임아웃(signal is aborted) 속도 최적화 & 한글 닉네임 '???' 인코딩 버그 핫픽스 전수 검증 스위트
 *
 * 검증 시나리오:
 *  [0] 정적 무결성 (백틱 0건, 금지어 0건, 구형 텍스트 모델 0건, API 키 하드코딩 0건, UTF-8 전수 강제 확인)
 *  [1] 엄격 GAS 모킹(charset 생략 시 비-ASCII -> '?') 환경에서 한글/이모지 닉네임("최성민", "모모샘수학✨")
 *      verifyUserAndQuota -> userToken -> submit_campaign / submit_partner_revision 전 구간 무손실 보존 검증
 *  [2] 시트(관제탑 + 캠페인접수이력)에 이미 오염된 "???"가 저장된 기존 회원(최성민) 재로그인(verifyUserAndQuota) 시
 *      양 시트 즉시 자동 복구 & 오염값("???", "\uFFFD") 유입 차단 검증
 *  [3] verifyUserAndQuota 재로그인 Fast-Path (변경 없음) 시 ensureControlTowerV5Schema_ / ensureCampaignHistorySheet_ /
 *      setDataValidation / clearDataValidations / setRowHeights / setRowHeight / setValues / flush / 전체 정렬 0회 호출 스파이 검증
 *  [4] InterviewBot.html & RagInterviewEngine.js 25초 타임아웃(AUTH_TIMEOUT), in-flight 중복 방지,
 *      AbortError/네트워크 오류 700ms 후 1회 자동 재시도, 한글 지연 안내 문구 및 "???" 캐시/토큰 무효화 검증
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

function gasStringToBytesStrict(str, charset) {
  const s = String(str);
  const isUtf8 = (charset === 'UTF_8' || charset === 'UTF-8');
  if (isUtf8) {
    return Buffer.from(s, 'utf8');
  }
  // 실제 GAS Java 런타임 모사: Charset.UTF_8 미지정 시 비-ASCII(한글/이모지) 문자를 '?'(0x3F)로 치환
  const out = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    out.push(cp <= 0x7F ? cp : 0x3F);
  }
  return Buffer.from(out);
}

function createStrictGasSandbox(backendSrc) {
  const props = {
    SPREADSHEET_ID: 'MOCK_SS_V611',
    USER_TOKEN_SECRET: 'V611_STRICT_UTF8_SECRET',
    INTERVIEW_BOT_URL: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html'
  };
  const sheetData = {};
  const sheetOrder = [];
  const sheetMeta = {};
  const driveFiles = {};
  const kakaoProfileMap = {};
  const getContentTextCharsets = [];
  let driveSeq = 1;

  const spy = {
    clearDataValidations: 0,
    setDataValidation: 0,
    setRowHeight: 0,
    setRowHeights: 0,
    hideColumns: 0,
    setFrozenColumns: 0,
    setFrozenRows: 0,
    setValues: 0,
    setValue: 0,
    flush: 0,
    sortControlCalls: 0,
    sortHistoryCalls: 0
  };

  function resetSpy() {
    Object.keys(spy).forEach(k => { spy[k] = 0; });
  }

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
      setFrozenRows: (n) => { spy.setFrozenRows++; meta.frozenRows = n; },
      setFrozenColumns: (n) => { spy.setFrozenColumns++; meta.frozenColumns = n; },
      setColumnWidth: (c, w) => { meta.colWidths[c] = w; },
      setRowHeight: (r, h) => { spy.setRowHeight++; meta.rowHeights[r] = h; },
      setRowHeights: (r, n, h) => {
        spy.setRowHeights++;
        for (let i = 0; i < n; i++) meta.rowHeights[r + i] = h;
      },
      hideColumns: (c, n) => {
        spy.hideColumns++;
        const cnt = n || 1;
        for (let i = 0; i < cnt; i++) meta.hiddenCols[c + i] = true;
      },
      appendRow: (arr) => {
        spy.setValues++;
        sheetData[name].push(arr.slice());
      },
      copyTo: () => {
        const copyName = name + '_copy_' + Date.now();
        sheetData[copyName] = sheetData[name].map(r => (r ? r.slice() : []));
        sheetOrder.push(copyName);
        return makeSheet(copyName);
      },
      setName: () => sh,
      getDataRange: () => {
        const lr = Math.max(1, sh.getLastRow());
        const lc = Math.max(1, sh.getLastColumn());
        return sh.getRange(1, 1, lr, lc);
      },
      getRange: (r, c, nr, nc) => {
        const numR = nr || 1;
        const numC = nc || 1;
        const rng = {
          getRow: () => r,
          getColumn: () => c,
          getNumRows: () => numR,
          getNumColumns: () => numC,
          getValues: () => {
            const out = [];
            for (let i = 0; i < numR; i++) {
              const row = sheetData[name][r - 1 + i] || [];
              const slice = [];
              for (let j = 0; j < numC; j++) {
                slice.push(row[c - 1 + j] !== undefined ? row[c - 1 + j] : '');
              }
              out.push(slice);
            }
            return out;
          },
          getValue: () => {
            const row = sheetData[name][r - 1] || [];
            return row[c - 1] !== undefined ? row[c - 1] : '';
          },
          setValues: (vals) => {
            spy.setValues++;
            for (let i = 0; i < vals.length; i++) {
              const ri = r - 1 + i;
              if (!sheetData[name][ri]) sheetData[name][ri] = [];
              for (let j = 0; j < vals[i].length; j++) {
                sheetData[name][ri][c - 1 + j] = vals[i][j];
              }
            }
            return rng;
          },
          setValue: (val) => {
            spy.setValue++;
            const ri = r - 1;
            if (!sheetData[name][ri]) sheetData[name][ri] = [];
            sheetData[name][ri][c - 1] = val;
            return rng;
          },
          clearContent: () => {
            for (let i = 0; i < numR; i++) {
              const ri = r - 1 + i;
              if (!sheetData[name][ri]) continue;
              for (let j = 0; j < numC; j++) sheetData[name][ri][c - 1 + j] = '';
            }
            return rng;
          },
          clearDataValidations: () => {
            spy.clearDataValidations++;
            meta.validations = {};
            return rng;
          },
          setDataValidation: (rule) => {
            spy.setDataValidation++;
            for (let j = 0; j < numC; j++) {
              meta.validations[r + ':' + (c + j)] = rule;
              meta.validations['col:' + (c + j)] = rule;
            }
            return rng;
          },
          getDataValidation: () => meta.validations[r + ':' + c] || null,
          insertCheckboxes: () => {
            meta.validations[r + ':' + c] = { getCriteriaType: () => 'CHECKBOX' };
            return rng;
          },
          setBackground: () => rng,
          setBackgrounds: () => rng,
          setFontColor: () => rng,
          setFontWeight: () => rng,
          setFontSize: () => rng,
          setHorizontalAlignment: () => rng,
          setVerticalAlignment: () => rng,
          setWrap: () => rng,
          setWrapStrategy: () => rng,
          setNumberFormat: () => rng
        };
        return rng;
      }
    };
    return sh;
  }

  const ssObj = {
    getSheetByName: (n) => (sheetData[n] ? makeSheet(n) : null),
    insertSheet: (n) => makeSheet(n),
    getSheets: () => sheetOrder.filter(n => sheetData[n]).map(n => makeSheet(n)),
    toast: () => {}
  };

  function makeDriveFile(id, name, content) {
    driveFiles[id] = { id, name, content: String(content || ''), updatedAt: new Date() };
    return wrapDriveFile(driveFiles[id]);
  }

  function wrapDriveFile(rec) {
    return {
      getId: () => rec.id,
      getName: () => rec.name,
      getUrl: () => 'https://drive.google.com/file/d/' + rec.id + '/view',
      getLastUpdated: () => rec.updatedAt,
      setSharing: () => {},
      setContent: (txt) => { rec.content = String(txt || ''); rec.updatedAt = new Date(); },
      getBlob: () => ({
        getDataAsString: (charset) => {
          const buf = Buffer.from(rec.content, 'utf8');
          if (charset && String(charset).toUpperCase() === 'UTF-8') return buf.toString('utf8');
          return buf.toString('latin1');
        }
      })
    };
  }

  const folderObj = {
    createFile: (name, content) => {
      const id = 'FILE_V611_' + (driveSeq++);
      return makeDriveFile(id, name, content);
    },
    getFiles: () => {
      const ids = Object.keys(driveFiles);
      let idx = 0;
      return {
        hasNext: () => idx < ids.length,
        next: () => wrapDriveFile(driveFiles[ids[idx++]])
      };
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
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props[k] !== undefined ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        deleteProperty: (k) => { delete props[k]; }
      })
    },
    CacheService: {
      getScriptCache: () => {
        const store = {};
        return {
          get: (k) => (store[k] !== undefined ? store[k] : null),
          put: (k, v) => { store[k] = String(v); }
        };
      }
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => {}
      })
    },
    SpreadsheetApp: {
      WrapStrategy: { CLIP: 'CLIP', WRAP: 'WRAP' },
      DataValidationCriteria: { CHECKBOX: 'CHECKBOX' },
      openById: () => ssObj,
      getActiveSpreadsheet: () => ssObj,
      flush: () => { spy.flush++; },
      newDataValidation: () => {
        const rule = { values: [] };
        const builder = {
          requireValueInList: (list) => { rule.values = list.slice(); return builder; },
          setAllowInvalid: () => builder,
          setHelpText: () => builder,
          build: () => rule
        };
        return builder;
      }
    },
    DriveApp: {
      getFolderById: () => folderObj,
      getFoldersByName: () => ({ hasNext: () => true, next: () => folderObj }),
      createFolder: () => folderObj,
      getFileById: (id) => {
        if (!driveFiles[id]) throw new Error('File not found: ' + id);
        return wrapDriveFile(driveFiles[id]);
      },
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { VIEW: 'VIEW' }
    },
    Utilities: {
      Charset: { UTF_8: 'UTF_8', US_ASCII: 'US_ASCII' },
      formatDate: (d, tz, fmt) => formatKstMock(d, fmt),
      base64Encode: (data, charset) => {
        const buf = Array.isArray(data) ? Buffer.from(data) : gasStringToBytesStrict(data, charset);
        return buf.toString('base64');
      },
      base64EncodeWebSafe: (data, charset) => {
        const buf = Array.isArray(data) ? Buffer.from(data) : gasStringToBytesStrict(data, charset);
        return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
      },
      base64DecodeWebSafe: (b64) => {
        let s = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/');
        while (s.length % 4) s += '=';
        return Array.from(Buffer.from(s, 'base64'));
      },
      computeHmacSha256Signature: (msg, secret, charset) => {
        const msgBuf = Array.isArray(msg) ? Buffer.from(msg) : gasStringToBytesStrict(msg, charset);
        const secBuf = Array.isArray(secret) ? Buffer.from(secret) : gasStringToBytesStrict(secret, charset);
        return Array.from(crypto.createHmac('sha256', secBuf).update(msgBuf).digest());
      },
      newBlob: (bytes) => ({
        getDataAsString: (charset) => {
          const buf = Buffer.from(bytes);
          if (charset && String(charset).toUpperCase() === 'UTF-8') return buf.toString('utf8');
          return buf.toString('latin1');
        }
      })
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        if (String(url).indexOf('kapi.kakao.com/v2/user/me') !== -1) {
          const authHdr = (opts && opts.headers && opts.headers.Authorization) || '';
          const tok = authHdr.replace(/^Bearer\s+/i, '').trim();
          const prof = kakaoProfileMap[tok];
          if (!prof) {
            return {
              getResponseCode: () => 401,
              getContentText: (cs) => { getContentTextCharsets.push(cs || ''); return JSON.stringify({ msg: 'invalid token' }); }
            };
          }
          const rawJson = JSON.stringify(prof);
          return {
            getResponseCode: () => 200,
            getContentText: (cs) => {
              getContentTextCharsets.push(cs || '');
              return (cs && String(cs).toUpperCase() === 'UTF-8')
                ? rawJson
                : gasStringToBytesStrict(rawJson, null).toString('latin1');
            }
          };
        }
        return {
          getResponseCode: () => 200,
          getContentText: (cs) => { getContentTextCharsets.push(cs || ''); return JSON.stringify({ ok: true }); }
        };
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({ _text: txt, setMimeType: function () { return this; } })
    },
    MimeType: { PLAIN_TEXT: 'text/plain' }
  };

  vm.createContext(sandbox);
  vm.runInContext(backendSrc, sandbox, { filename: 'Backend_Proxy.gs' });

  // Wrap sort functions to spy calls while preserving original behavior
  const origSortControl = sandbox.sortAndGroupControlTowerRows;
  sandbox.sortAndGroupControlTowerRows = function () {
    spy.sortControlCalls++;
    return origSortControl.apply(this, arguments);
  };
  const origSortHistory = sandbox.sortCampaignHistorySheet_;
  sandbox.sortCampaignHistorySheet_ = function () {
    spy.sortHistoryCalls++;
    return origSortHistory.apply(this, arguments);
  };

  return {
    sandbox,
    props,
    sheetData,
    sheetMeta,
    driveFiles,
    kakaoProfileMap,
    getContentTextCharsets,
    spy,
    resetSpy,
    ssObj
  };
}

function makeSampleCampaignPayload(title, brandName, ownerName, phone, nick) {
  return {
    meta: {
      brand_name: brandName,
      admin_title: title,
      industry: '교육/학원'
    },
    partner_info: {
      channel_name: brandName,
      business_name: brandName,
      owner_name: ownerName,
      kakao_nickname: nick || '',
      phone: phone,
      sub_industry: '수학학원'
    },
    tab1_basic_settings: {
      admin_title: title,
      channel_name: brandName
    },
    tab2_landing: {
      headline: title + ' 안내',
      subheadline: '정확한 한글 닉네임 보존 테스트',
      blocks: [
        { type: 'hero', title: title, subtitle: '테스트 본문', image_url: '', visual_source: 'ai_generated' }
      ]
    },
    tab3_survey: {
      questions: [
        { id: 'q1', title: '상담 희망 시간', options: [{ label: '오전', tag: 'AM' }, { label: '오후', tag: 'PM' }] }
      ],
      alimtalk_templates: [
        { id: 'at_1', body: '#{이름}님, #{안내제목} 신청 감사합니다.', variables: { '안내제목': title } }
      ]
    },
    tab4_schedule: {
      messages: [
        { id: 'm1', body: '#{이름}님, #{예약일시} 안내드립니다.', variables: { '예약일시': '내일 오후 2시' } }
      ]
    }
  };
}

async function runTests() {
  const backendSrc = readUtf8('Backend_Proxy.gs');
  const magnifierSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const interviewSrc = readUtf8('InterviewBot.html');
  const ragEngineSrc = readUtf8('engines/RagInterviewEngine.js');

  console.log('=== V6.1.1 Login Fast-Path & Strict UTF-8 Nickname Verification Suite ===\n');

  // ---------------------------------------------------------------------------
  // [0] Static Integrity & Full UTF-8 Enforcement Check
  // ---------------------------------------------------------------------------
  logs.push('[0] Static Integrity & Full UTF-8 Enforcement');
  assert(!backendSrc.includes('`'), 'Backend_Proxy.gs has 0 backticks');
  assert(!magnifierSrc.includes('`'), 'Sheet_ControlTower_Magnifier.gs has 0 backticks');

  const bannedWord = '\uB274\uC2A4\uB808\uD130';
  assert(
    !backendSrc.includes(bannedWord) &&
    !magnifierSrc.includes(bannedWord) &&
    !interviewSrc.includes(bannedWord) &&
    !ragEngineSrc.includes(bannedWord),
    '0 banned Kakao newsletter terms across modified files'
  );
  assert(!/AIzaSy[0-9A-Za-z_-]{20,}/.test(interviewSrc), 'InterviewBot.html has 0 hardcoded GEMINI_API_KEY');

  // Verify no bare .getContentText() without 'UTF-8' in Backend_Proxy.gs
  const bareGetContentText = backendSrc.match(/\.getContentText\(\s*\)/g) || [];
  assert(bareGetContentText.length === 0, 'Backend_Proxy.gs has 0 bare .getContentText() calls without UTF-8');
  assert(backendSrc.includes('Utilities.Charset.UTF_8'), 'Backend_Proxy.gs references Utilities.Charset.UTF_8');
  assert(backendSrc.includes('function sanitizeCorruptedText_('), 'Backend_Proxy.gs defines sanitizeCorruptedText_');
  assert(backendSrc.includes('function isV5SheetHeaderReady_('), 'Backend_Proxy.gs defines isV5SheetHeaderReady_');
  assert(backendSrc.includes('function ensureControlTowerV5Schema_('), 'Backend_Proxy.gs defines ensureControlTowerV5Schema_');

  // ---------------------------------------------------------------------------
  // [1] Scenario 1: Strict GAS Mock (non-ASCII -> '?' if charset omitted)
  //     Korean & Emoji Nickname Preservation across verifyUserAndQuota -> userToken -> submit_campaign / submit_partner_revision
  // ---------------------------------------------------------------------------
  logs.push('\n[1] Scenario 1: Strict GAS UTF-8 Mock & Korean/Emoji Nickname Preservation');
  const sb1 = createStrictGasSandbox(backendSrc);

  // Self-test strict mock: omitting Charset.UTF_8 MUST corrupt "최성민" -> "???"
  const corruptedProbeB64 = sb1.sandbox.Utilities.base64EncodeWebSafe('최성민');
  const corruptedProbeDecoded = sb1.sandbox.Utilities.newBlob(
    sb1.sandbox.Utilities.base64DecodeWebSafe(corruptedProbeB64)
  ).getDataAsString('UTF-8');
  assert(corruptedProbeDecoded === '???', 'Strict GAS mock faithfully corrupts non-ASCII "최성민" to "???" when charset is omitted');

  sb1.sandbox.setupV23ControlTowerSheet();

  // User A: "최성민"
  sb1.kakaoProfileMap['TOK_CHOI'] = {
    id: 901001,
    kakao_account: {
      name: '최성민',
      phone_number: '+82 10-7777-8888',
      email: 'choi@example.com',
      profile: { nickname: '최성민' }
    },
    properties: { nickname: '최성민' }
  };
  // User B: "모모샘수학✨"
  sb1.kakaoProfileMap['TOK_MOMO'] = {
    id: 901002,
    kakao_account: {
      name: '김모모',
      phone_number: '+82 10-8888-9999',
      email: 'momo@example.com',
      profile: { nickname: '모모샘수학✨' }
    },
    properties: { nickname: '모모샘수학✨' }
  };

  const authChoi = sb1.sandbox.verifyUserAndQuota({ accessToken: 'TOK_CHOI', channelName: '성민학원' });
  assert(authChoi && authChoi.ok && authChoi.verified, 'verifyUserAndQuota succeeds for 최성민 under strict GAS mock');
  assert(authChoi.user.kakaoNickname === '최성민', 'verifyUserAndQuota returns intact Korean nickname "최성민" (no "???")');
  assert(sb1.getContentTextCharsets.every(c => c.toUpperCase() === 'UTF-8'), 'All UrlFetchApp getContentText calls passed UTF-8');

  const decodedChoiToken = sb1.sandbox.verifyUserToken_(authChoi.userToken);
  assert(decodedChoiToken && decodedChoiToken.nick === '최성민' && decodedChoiToken.name === '최성민',
    'Issued userToken preserves UTF-8 "최성민" without "???" corruption');

  const authMomo = sb1.sandbox.verifyUserAndQuota({ accessToken: 'TOK_MOMO', channelName: '모모수학' });
  assert(authMomo && authMomo.ok && authMomo.user.kakaoNickname === '모모샘수학✨',
    'verifyUserAndQuota preserves Korean+Emoji nickname "모모샘수학✨"');
  const decodedMomoToken = sb1.sandbox.verifyUserToken_(authMomo.userToken);
  assert(decodedMomoToken && decodedMomoToken.nick === '모모샘수학✨',
    'Issued userToken preserves UTF-8 Korean+Emoji nickname "모모샘수학✨"');

  // Submit campaigns using ONLY userToken (nickname sourced from decoded userToken!)
  const subChoi = sb1.sandbox.handleSubmitCampaign_({
    userToken: authChoi.userToken,
    payload: makeSampleCampaignPayload('최성민 1차 캠페인', '성민학원', '최성민', '010-7777-8888', '')
  });
  assert(subChoi && subChoi.ok && subChoi.fileId, 'submit_campaign succeeds for 최성민 using userToken');

  const subMomo = sb1.sandbox.handleSubmitCampaign_({
    userToken: authMomo.userToken,
    payload: makeSampleCampaignPayload('모모샘 1차 캠페인', '모모수학', '김모모', '010-8888-9999', '')
  });
  assert(subMomo && subMomo.ok && subMomo.fileId, 'submit_campaign succeeds for 모모샘수학✨ using userToken');

  // Verify sheet rows hold intact Korean/Emoji nicknames
  const ctRows1 = sb1.sheetData['고마워톡_통합관제탑'] || sb1.sheetData['파트너캠페인관제탑'];
  const choiRow1 = ctRows1.slice(4).find(r => r && String(r[2]) === '최성민');
  const momoRow1 = ctRows1.slice(4).find(r => r && String(r[2]) === '김모모');
  assert(choiRow1 && choiRow1[3] === '최성민', 'Control Tower row preserves "최성민" after submit_campaign');
  assert(momoRow1 && momoRow1[3] === '모모샘수학✨', 'Control Tower row preserves "모모샘수학✨" after submit_campaign');

  // Run submit_partner_revision using userToken only -> verify nickname stays intact (never turns into "???")
  const revPayloadMomo = JSON.parse(sb1.driveFiles[subMomo.fileId].content);
  revPayloadMomo.tab1_basic_settings.admin_title = '모모샘 수정본';
  revPayloadMomo.meta.admin_title = '모모샘 수정본';
  const revResMomo = sb1.sandbox.handleSubmitPartnerRevision_({
    userToken: authMomo.userToken,
    fileId: subMomo.fileId,
    updatedPayload: revPayloadMomo,
    partnerMemo: '제목 수정'
  });
  assert(revResMomo && revResMomo.ok, 'submit_partner_revision succeeds with UTF-8 userToken');
  const momoRowAfterRev = (sb1.sheetData['고마워톡_통합관제탑'] || sb1.sheetData['파트너캠페인관제탑'])
    .slice(4).find(r => r && String(r[2]) === '김모모');
  assert(momoRowAfterRev && momoRowAfterRev[3] === '모모샘수학✨',
    'Control Tower keeps intact "모모샘수학✨" after submit_partner_revision');
  const momoMetaAfterRev = JSON.parse(momoRowAfterRev[12]);
  assert(momoMetaAfterRev.kakaoNickname === '모모샘수학✨',
    '_SYS_META.kakaoNickname keeps intact "모모샘수학✨" after submit_partner_revision');

  // ---------------------------------------------------------------------------
  // [2] Scenario 2: Corrupted "???" Auto-Recovery Across BOTH Sheets + Write Block
  // ---------------------------------------------------------------------------
  logs.push('\n[2] Scenario 2: Corrupted "???" Defense & Automatic Recovery Across Control Tower + History');
  const sb2 = createStrictGasSandbox(backendSrc);
  sb2.sandbox.setupV23ControlTowerSheet();
  const cSheet2 = sb2.ssObj.getSheetByName('고마워톡_통합관제탑') || sb2.ssObj.getSheetByName('파트너캠페인관제탑');
  const cName2 = cSheet2.getName();
  const hSheet2 = sb2.sandbox.ensureCampaignHistorySheet_(sb2.ssObj);

  // Unit check sanitizeCorruptedText_
  assert(sb2.sandbox.sanitizeCorruptedText_('???') === '', 'sanitizeCorruptedText_("???") returns ""');
  assert(sb2.sandbox.sanitizeCorruptedText_('??  ?') === '', 'sanitizeCorruptedText_("??  ?") returns ""');
  assert(sb2.sandbox.sanitizeCorruptedText_('최성민\uFFFD') === '', 'sanitizeCorruptedText_ with \\uFFFD returns ""');
  assert(sb2.sandbox.sanitizeCorruptedText_('최성민') === '최성민', 'sanitizeCorruptedText_("최성민") preserves valid Korean');
  assert(sb2.sandbox.sanitizeCorruptedText_('모모샘수학✨') === '모모샘수학✨', 'sanitizeCorruptedText_("모모샘수학✨") preserves emoji');

  // Seed corrupted "???" in BOTH Control Tower (row 5) AND 캠페인접수이력 (row 2) for 최성민
  const corruptedMetaCtrl = JSON.stringify({
    schemaVersion: 5,
    kakaoId: '902001',
    kakaoNickname: '???',
    channelName: '성민클리닉',
    channelKey: '성민클리닉',
    role: '마스터',
    plan: 'Starter',
    personalTotalUsed: 2,
    personalMonthlyUsed: 2,
    lastUsedMonth: sb2.sandbox.getCurrentYearMonth_(),
    fileId: 'FILE_CTRL_CORRUPT_1',
    v55RowMode: 'CAMPAIGN'
  });
  cSheet2.getRange(5, 1, 1, 13).setValues([[
    '성민클리닉', '👑 마스터', '최성민', '???', '010-2222-3333', 'Starter',
    '2/2회', '미확인', '2026-12-09 10:00', false, false, '', corruptedMetaCtrl
  ]]);

  const corruptedMetaHist = JSON.stringify({
    schemaVersion: 5,
    kakaoId: '902001',
    kakaoNickname: '???',
    channelName: '성민클리닉',
    channelKey: '성민클리닉',
    role: '마스터',
    plan: 'Starter',
    personalTotalUsed: 2,
    personalMonthlyUsed: 2,
    lastUsedMonth: sb2.sandbox.getCurrentYearMonth_(),
    fileId: 'FILE_HIST_CORRUPT_1',
    v55RowMode: 'CAMPAIGN'
  });
  hSheet2.getRange(2, 1, 1, 13).setValues([[
    '성민클리닉', '👑 마스터', '최성민', '???', '010-2222-3333', 'Starter',
    '2/2회', '세팅완료', '2026-12-08 09:00', false, false, '', corruptedMetaHist
  ]]);

  // Verify backfill blocks "???" from ever writing or overwriting
  const blockedBackfill = sb2.sandbox.backfillMemberKakaoNicknameAcrossSheets_(sb2.ssObj, cSheet2, '902001', '010-2222-3333', '???');
  assert(blockedBackfill.totalUpdatedRows === 0, 'backfillMemberKakaoNicknameAcrossSheets_ blocks "???" (0 rows updated)');

  // Now 최성민 re-logs in via Kakao -> BOTH Control Tower and 캠페인접수이력 must auto-recover to "최성민"
  sb2.kakaoProfileMap['TOK_CHOI_RECOVER'] = {
    id: 902001,
    kakao_account: {
      name: '최성민',
      phone_number: '+82 10-2222-3333',
      email: 'choi2@example.com',
      profile: { nickname: '최성민' }
    },
    properties: { nickname: '최성민' }
  };
  const recoverRes = sb2.sandbox.verifyUserAndQuota({ accessToken: 'TOK_CHOI_RECOVER' });
  assert(recoverRes && recoverRes.ok && recoverRes.user.kakaoNickname === '최성민',
    'Re-login returns recovered Korean nickname "최성민"');

  const ctrlRecoveredRow = sb2.sheetData[cName2][4]; // row 5
  const histRecoveredRow = sb2.sheetData['캠페인접수이력'][1]; // row 2
  assert(ctrlRecoveredRow[3] === '최성민', 'Control Tower corrupted "???" cell auto-recovered to "최성민"');
  assert(JSON.parse(ctrlRecoveredRow[12]).kakaoNickname === '최성민', 'Control Tower _SYS_META.kakaoNickname auto-recovered to "최성민"');
  assert(histRecoveredRow[3] === '최성민', '캠페인접수이력 corrupted "???" cell auto-recovered to "최성민"');
  assert(JSON.parse(histRecoveredRow[12]).kakaoNickname === '최성민', '캠페인접수이력 _SYS_META.kakaoNickname auto-recovered to "최성민"');

  // Verify corrupted "???" cannot overwrite the now-valid "최성민" via backfill or serialization
  sb2.sandbox.backfillMemberKakaoNicknameAcrossSheets_(sb2.ssObj, cSheet2, '902001', '010-2222-3333', '???');
  assert(sb2.sheetData[cName2][4][3] === '최성민' && sb2.sheetData['캠페인접수이력'][1][3] === '최성민',
    'Corrupted "???" backfill never overwrites valid "최성민" on either sheet');
  const serializedCorrupt = sb2.sandbox.serializeControlRow_(
    { channelName: '테스트', role: '마스터', realName: '최성민', kakaoNickname: '???', phone: '010-2222-3333', plan: 'Starter', personalTotalUsed: 0, personalMonthlyUsed: 0, activeMonth: sb2.sandbox.getCurrentYearMonth_() },
    sb2.sandbox.buildFixedV5Schema_(4, false)
  );
  assert(serializedCorrupt[3] === '' && JSON.parse(serializedCorrupt[12]).kakaoNickname === '',
    'serializeControlRow_ strips "???" so corrupted text is never written to sheet');

  // ---------------------------------------------------------------------------
  // [3] Scenario 3: verifyUserAndQuota Fast-Path Spy Verification (Zero Heavy Ops on Clean Re-Login)
  // ---------------------------------------------------------------------------
  logs.push('\n[3] Scenario 3: Fast-Path Re-Login Spy Verification (0 Heavy Sheet API Calls)');

  // Check schema guard fast-path directly
  sb2.resetSpy();
  sb2.sandbox.ensureControlTowerV5Schema_(cSheet2);
  sb2.sandbox.ensureCampaignHistorySheet_(sb2.ssObj);
  assert(sb2.spy.clearDataValidations === 0, 'ensureControlTowerV5Schema_ & ensureCampaignHistorySheet_ skip clearDataValidations when 13-col headers ready');
  assert(sb2.spy.setDataValidation === 0, 'Schema guards skip setDataValidation when headers ready');
  assert(sb2.spy.setRowHeights === 0 && sb2.spy.setRowHeight === 0, 'Schema guards skip setRowHeights/setRowHeight when headers ready');
  assert(sb2.spy.hideColumns === 0 && sb2.spy.setFrozenColumns === 0, 'Schema guards skip hideColumns/setFrozenColumns when headers ready');

  // Now perform a clean re-login for 최성민 (data already up to date after recovery above)
  sb2.resetSpy();
  const fastRelogin = sb2.sandbox.verifyUserAndQuota({ accessToken: 'TOK_CHOI_RECOVER' });
  assert(fastRelogin && fastRelogin.ok && fastRelogin.verified && fastRelogin.user.kakaoNickname === '최성민',
    'Fast-path re-login succeeds with valid user & quota');
  assert(sb2.spy.setDataValidation === 0 && sb2.spy.clearDataValidations === 0,
    'Fast-path re-login calls setDataValidation=0 & clearDataValidations=0 (actual: ' + sb2.spy.setDataValidation + '/' + sb2.spy.clearDataValidations + ')');
  assert(sb2.spy.setRowHeights === 0 && sb2.spy.setRowHeight === 0,
    'Fast-path re-login calls setRowHeights=0 & setRowHeight=0 (actual: ' + sb2.spy.setRowHeights + '/' + sb2.spy.setRowHeight + ')');
  assert(sb2.spy.sortControlCalls === 0 && sb2.spy.sortHistoryCalls === 0,
    'Fast-path re-login skips full sort on both sheets (actual control=' + sb2.spy.sortControlCalls + ', history=' + sb2.spy.sortHistoryCalls + ')');
  assert(sb2.spy.setValues === 0 && sb2.spy.setValue === 0,
    'Fast-path re-login executes 0 sheet writes when nothing changed (actual setValues=' + sb2.spy.setValues + ', setValue=' + sb2.spy.setValue + ')');
  assert(sb2.spy.flush === 0, 'Fast-path re-login executes 0 SpreadsheetApp.flush() calls');

  // Also verify newly inserted user login does NOT trigger slow row-by-row setRowHeights loop inside sortAndGroupControlTowerRows
  sb2.kakaoProfileMap['TOK_NEW_USER'] = {
    id: 902099,
    kakao_account: {
      name: '신규회원',
      phone_number: '+82 10-9999-1111',
      email: 'new@example.com',
      profile: { nickname: '신규닉' }
    }
  };
  sb2.resetSpy();
  const newLoginRes = sb2.sandbox.verifyUserAndQuota({ accessToken: 'TOK_NEW_USER', channelName: '신규채널' });
  assert(newLoginRes && newLoginRes.ok && newLoginRes.user.kakaoNickname === '신규닉', 'New user login inserts row cleanly with Korean nickname');
  assert(sb2.spy.setRowHeights === 0, 'Login path lightweight sort skips setRowHeights batch loop (actual: ' + sb2.spy.setRowHeights + ')');
  assert(sb2.spy.sortHistoryCalls === 0, 'Login path does not trigger full History sheet sort');

  // ---------------------------------------------------------------------------
  // [4] Scenario 4: InterviewBot.html & RagInterviewEngine.js Client Timeout, Dedup, Retry & Cache Guard
  // ---------------------------------------------------------------------------
  logs.push('\n[4] Scenario 4: InterviewBot.html 25s Timeout, In-Flight Dedup, Auto-Retry & Corrupted Cache Guard');

  // Static spec verification on InterviewBot.html & RagInterviewEngine.js
  assert(interviewSrc.includes('AUTH_REQUEST_TIMEOUT_MS = 25000'), 'InterviewBot.html sets AUTH_REQUEST_TIMEOUT_MS = 25000 (25s)');
  assert(interviewSrc.includes("controller.abort(new Error('AUTH_TIMEOUT'))"), 'InterviewBot.html passes Error("AUTH_TIMEOUT") to controller.abort(...)');
  assert(ragEngineSrc.includes("timeoutMs: 25000") && ragEngineSrc.includes("timeoutReason: 'AUTH_TIMEOUT'"),
    'RagInterviewEngine.js sets 25000ms timeout and AUTH_TIMEOUT reason for verifyUserAndQuota & list_partner_campaigns');
  assert(interviewSrc.includes('inFlightVerifyAuthPromise'), 'InterviewBot.html implements in-flight Promise deduplication');
  assert(interviewSrc.includes('AUTH_RETRY_DELAY_MS = 700'), 'InterviewBot.html sets 700ms retry delay');
  assert(interviewSrc.includes('인증 확인을 마무리하고 있습니다. 잠시만 기다려 주세요...'),
    'InterviewBot.html displays calm Korean retry progress message on 1st AbortError/network blip');
  assert(interviewSrc.includes('서버 응답이 지연되고 있습니다. 아래 카카오 시작하기 버튼을 한 번 더 눌러 주세요.'),
    'InterviewBot.html displays friendly Korean timeout guidance instead of raw "signal is aborted without reason"');

  // Behavioral VM verification of client helper functions extracted from InterviewBot.html
  const helperStart = interviewSrc.indexOf('const AUTH_REQUEST_TIMEOUT_MS = 25000;');
  const helperEnd = interviewSrc.indexOf('function getTodayKstParts()');
  const verifyStart = interviewSrc.indexOf('function createAuthTimeoutController(timeoutMs)');
  const verifyEnd = interviewSrc.indexOf('// V2.2 하위 호환 래퍼');
  assert(helperStart !== -1 && helperEnd !== -1 && verifyStart !== -1 && verifyEnd !== -1,
    'Located V6.1.1 client auth & cache-guard blocks in InterviewBot.html');

  const clientBlockCode = interviewSrc.slice(helperStart, helperEnd) + '\n' + interviewSrc.slice(verifyStart, verifyEnd);

  const storageMap = { local: {}, session: {} };
  const overlayMsgs = [];
  const authMsgs = [];
  let verifyCallCount = 0;
  let mockVerifyImpl = null;

  const clientCtx = {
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
    Promise,
    Uint8Array,
    TextDecoder,
    setTimeout,
    clearTimeout,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    AbortController: function SpecAbortController() {
      this.signal = { aborted: false, reason: undefined, addEventListener: () => {}, removeEventListener: () => {} };
      this.abort = (r) => { this.signal.aborted = true; this.signal.reason = r; };
    },
    window: { __GMT_AUTH_RETRY_DELAY_MS__: 20 },
    TAB_AUTH_SESSION_KEY: 'gmt_tab_auth_session_v51',
    DAILY_FREE_PHASE_A_LIMIT: 14,
    ST: { userToken: '', partnerToken: '', user: {}, partnerInfo: {}, quota: {}, verified: false },
    Engine: null,
    Toss: {
      verifyUserAndQuota: (url, body, opts) => {
        verifyCallCount++;
        return mockVerifyImpl(url, body, opts);
      }
    },
    localStorage: {
      getItem: (k) => (storageMap.local[k] !== undefined ? storageMap.local[k] : null),
      setItem: (k, v) => { storageMap.local[k] = String(v); },
      removeItem: (k) => { delete storageMap.local[k]; }
    },
    sessionStorage: {
      getItem: (k) => (storageMap.session[k] !== undefined ? storageMap.session[k] : null),
      setItem: (k, v) => { storageMap.session[k] = String(v); },
      removeItem: (k) => { delete storageMap.session[k]; }
    },
    $: () => null,
    getProxyUrl: () => 'https://script.google.com/macros/s/MOCK/exec',
    getDeviceId: () => 'DEV_TEST_V611',
    setKakaoLoginBtnState: () => {},
    showKakaoAuthOverlay: (m) => { overlayMsgs.push(String(m || '')); },
    hideKakaoAuthOverlay: () => {},
    showAuthMessage: (m, isErr) => { authMsgs.push({ msg: String(m || ''), isErr: !!isErr }); },
    showPhoneRequiredBlockedGate: () => {},
    saveLastAuthSession: () => {},
    normalizeKakaoPhone: (p) => String(p || ''),
    normalizeTier: (t) => String(t || '가망고객'),
    readEffectiveCircuitBreaker: () => ({ tripped: false }),
    isPaidTier: (t) => t === 'Starter' || t === 'Pro' || t === 'PRO',
    getNormalizedUserDailyKey: () => 'U:1',
    getDailyFreePhaseACount: () => 0,
    syncDailyFreePhaseACount: () => 0,
    showCircuitClosedGate: () => {},
    showDailyFreeExhaustedGate: () => {},
    readPendingEditFileId: () => '',
    showQuotaBlockedGate: () => {},
    unlockPartnerApp: (p, t) => { clientCtx.ST.verified = true; clientCtx.ST.partnerInfo = p; clientCtx.ST.partnerToken = t; },
    showVipFastLaneBanner: () => {}
  };

  vm.createContext(clientCtx);
  vm.runInContext(clientBlockCode, clientCtx, { filename: 'InterviewBot_v611_slice.js' });

  // 4-1. Corrupted "???" cached session & corrupted userToken payload invalidation
  const corruptPayloadB64 = Buffer.from(JSON.stringify({ uid: '123', name: '최성민', nick: '???' }), 'utf8')
    .toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  const corruptToken = corruptPayloadB64 + '.MOCKSIG';
  storageMap.session['gmt_tab_auth_session_v51'] = JSON.stringify({
    verified: true,
    user: { kakaoNickname: '???' },
    partnerInfo: { kakaoNickname: '???' },
    userToken: 'CLEAN.SIG'
  });
  assert(clientCtx.loadTabAuthSession() === null && !storageMap.session['gmt_tab_auth_session_v51'],
    'loadTabAuthSession invalidates cached session when kakaoNickname is "???"');

  storageMap.session['gmt_tab_auth_session_v51'] = JSON.stringify({
    verified: true,
    user: { kakaoNickname: '' },
    partnerInfo: { kakaoNickname: '' },
    userToken: corruptToken
  });
  assert(clientCtx.loadTabAuthSession() === null && !storageMap.session['gmt_tab_auth_session_v51'],
    'loadTabAuthSession invalidates cached session when userToken payload nick is "???"');

  // Clean Korean session must load normally
  const cleanPayloadB64 = Buffer.from(JSON.stringify({ uid: '123', name: '최성민', nick: '최성민' }), 'utf8')
    .toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  storageMap.session['gmt_tab_auth_session_v51'] = JSON.stringify({
    verified: true,
    user: { kakaoNickname: '최성민' },
    partnerInfo: { kakaoNickname: '최성민' },
    userToken: cleanPayloadB64 + '.MOCKSIG'
  });
  const loadedClean = clientCtx.loadTabAuthSession();
  assert(loadedClean && loadedClean.user.kakaoNickname === '최성민',
    'loadTabAuthSession preserves valid UTF-8 Korean nickname session');

  // 4-2. In-flight deduplication: 2 concurrent calls with same code share 1 network request
  verifyCallCount = 0;
  overlayMsgs.length = 0;
  authMsgs.length = 0;
  let capturedTimeoutOpt = 0;
  mockVerifyImpl = (url, body, opts) => {
    capturedTimeoutOpt = opts && opts.timeoutMs;
    return new Promise(resolve => {
      setTimeout(() => {
        resolve({
          ok: true,
          verified: true,
          allowed: true,
          userToken: cleanPayloadB64 + '.MOCKSIG',
          user: { kakao_user_id: '123', name: '최성민', kakaoNickname: '최성민', phone: '010-1234-5678' },
          quota: { tier: 'Starter', limit: 2, used: 0, remaining: 2, allowed: true }
        });
      }, 30);
    });
  };
  const [d1, d2] = await Promise.all([
    clientCtx.verifyUserAndQuotaWithBackend({ code: 'SAME_OAUTH_CODE_1' }),
    clientCtx.verifyUserAndQuotaWithBackend({ code: 'SAME_OAUTH_CODE_1' })
  ]);
  assert(d1 === true && d2 === true && verifyCallCount === 1,
    'In-flight deduplication merges 2 concurrent verifyUserAndQuota calls into 1 request (actual calls=' + verifyCallCount + ')');
  assert(capturedTimeoutOpt === 25000, 'verifyUserAndQuota passes timeoutMs=25000 to proxy');

  // 4-3. Cold-start AbortError ("signal is aborted without reason") -> 1 auto-retry succeeds!
  verifyCallCount = 0;
  overlayMsgs.length = 0;
  authMsgs.length = 0;
  mockVerifyImpl = () => {
    if (verifyCallCount === 1) {
      const ab = new Error('signal is aborted without reason');
      ab.name = 'AbortError';
      return Promise.reject(ab);
    }
    return Promise.resolve({
      ok: true,
      verified: true,
      allowed: true,
      userToken: cleanPayloadB64 + '.MOCKSIG',
      user: { kakao_user_id: '123', name: '최성민', kakaoNickname: '최성민', phone: '010-1234-5678' },
      quota: { tier: 'Starter', limit: 2, used: 0, remaining: 2, allowed: true }
    });
  };
  const retryOk = await clientCtx.verifyUserAndQuotaWithBackend({ code: 'COLD_START_CODE_2' });
  assert(retryOk === true && verifyCallCount === 2,
    '1st AbortError triggers automatic 1-time retry and succeeds (actual calls=' + verifyCallCount + ')');
  assert(overlayMsgs.includes('인증 확인을 마무리하고 있습니다. 잠시만 기다려 주세요...'),
    'Retry phase shows calm Korean progress copy without flashing error screen');
  assert(authMsgs.length === 0, 'No failure banner shown when 1st retry recovers');

  // 4-4. Both attempts fail with AbortError -> friendly Korean guidance (NO raw English "signal is aborted")
  verifyCallCount = 0;
  overlayMsgs.length = 0;
  authMsgs.length = 0;
  mockVerifyImpl = () => {
    const ab = new Error('signal is aborted without reason');
    ab.name = 'AbortError';
    return Promise.reject(ab);
  };
  const retryFail = await clientCtx.verifyUserAndQuotaWithBackend({ code: 'TIMEOUT_FAIL_CODE_3' });
  assert(retryFail === false && verifyCallCount === 2,
    'Stops after exactly 1 automatic retry when both attempts time out (actual calls=' + verifyCallCount + ')');
  assert(
    authMsgs.length === 1 &&
    authMsgs[0].msg === '서버 응답이 지연되고 있습니다. 아래 카카오 시작하기 버튼을 한 번 더 눌러 주세요.' &&
    !authMsgs[0].msg.includes('signal is aborted'),
    'Displays friendly Korean retry guidance instead of raw English "signal is aborted without reason"'
  );

  // 4-5. createAuthTimeoutController aborts with Error("AUTH_TIMEOUT")
  const quickCtrl = clientCtx.createAuthTimeoutController(15);
  await new Promise(resolve => setTimeout(resolve, 40));
  assert(quickCtrl.isTimedOut() && quickCtrl.signal && quickCtrl.signal.aborted === true,
    'createAuthTimeoutController aborts signal upon timeout');
  assert(quickCtrl.signal.reason && quickCtrl.signal.reason.message === 'AUTH_TIMEOUT',
    'createAuthTimeoutController sets abort reason to Error("AUTH_TIMEOUT")');
  quickCtrl.cleanup();

  // Print summary
  console.log(logs.join('\n'));
  console.log('\n=== V6.1.1 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  if (fail > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('[FATAL TEST ERROR]', err);
  process.exit(1);
});
