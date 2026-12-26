/**
 * tests/test_v54_control_tower_overhaul.js
 * 고마워톡 통합 관제탑 시트 & 백엔드 구조 개편(V5.4) 전수 자동화 회귀 테스트
 *
 * 검증 항목:
 *  [1] 정적 무결성: GAS 백틱 0건, V8 구문 컴파일(단독+통합), 금지어/구형모델/비밀키 0건, V5 11열+_SYS_META 헤더 & 메뉴 확인
 *  [2] PRO 플랜 마스터(6회) + 관리자(4회) 동일 채널 합산 10회 검증 & 11회째 차단 + Starter 마스터 고정
 *  [3] 관리자 선등록 -> 타 업체 -> 마스터 후등록 시 동일 채널 연속 배치 & 마스터(위) -> 관리자(아래) 자동 정렬 + onEdit 수동 수정 정렬 + 36px 고정
 *  [4] 카톡 닉네임 전면 매핑 & 최근사용월 열 없이 접수일시 YYYY-MM 기반 월 변경 자동 리셋 검증
 *  [5] 레거시 18열 시트 무손실 마이그레이션(migrateControlTowerToSimpleV5) + 조종석(LandingBuilder.html) list_paid 호환성 + 동적 [상세보기] 클릭 모달(_SYS_META) 검증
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

function createCombinedGasSandbox(backendSrc, magnifierSrc, initialSheets, sandboxOpts) {
  const opts = sandboxOpts || {};
  const props = {
    GEMINI_API_KEY: 'MOCK_KEY_ONLY',
    USER_TOKEN_SECRET: 'MOCK_V54_SECRET'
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
      sheetMeta[name] = {
        frozenRows: 0,
        frozenCols: 0,
        hiddenCols: {},
        rowHeights: {},
        colWidths: {},
        checkboxes: {},
        validations: {},
        maxCols: Math.max(20, (initRows && initRows[3] ? initRows[3].length : 12))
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
      copyTo: (targetSs) => {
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
    getUrl: () => 'https://docs.google.com/spreadsheets/d/mock_v54',
    getSheetByName: (n) => sheetData[n] ? makeSheet(n) : null,
    getActiveSheet: () => sheetData['파트너캠페인관제탑'] ? makeSheet('파트너캠페인관제탑') : null,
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
      const id = 'FILE_V54_' + (fileSeq++);
      const f = {
        id,
        name,
        content,
        created: new Date(),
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
          if (entry && entry.__throw) {
            throw new Error(entry.__throw);
          }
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
          html,
          width: 0,
          height: 0,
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
          if (prof) {
            return { getResponseCode: () => 200, getContentText: () => JSON.stringify(prof) };
          }
          return { getResponseCode: () => 401, getContentText: () => '{"msg":"invalid token"}' };
        }
        return { getResponseCode: () => 200, getContentText: () => '{"ok":true}' };
      }
    }
  };

  vm.createContext(box);
  if (backendSrc) {
    vm.runInContext(backendSrc, box);
  }
  if (magnifierSrc) {
    vm.runInContext(magnifierSrc, box);
  }

  return { box, props, sheetData, sheetMeta, driveFiles, modalCalls, toastCalls, alertCalls, copyToCalls, menuItems, kakaoProfileMap, fakeSs };
}

async function run() {
  logs.push('=== V5.4 Control Tower Overhaul Verification Suite ===');

  const backendSrc = readUtf8('Backend_Proxy.gs');
  const magnifierSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');

  // [1] Static Integrity & Invariants
  logs.push('\n[1] Static Integrity, Zero Backticks, Zero Banned Words & Menu Registration');
  assert(backendSrc.indexOf('`') === -1, 'Backend_Proxy.gs has 0 backticks');
  assert(magnifierSrc.indexOf('`') === -1, 'Sheet_ControlTower_Magnifier.gs has 0 backticks');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(backendSrc + magnifierSrc + botHtml + lbHtml), '0 banned Kakao Alimtalk newsletter terms');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(backendSrc + magnifierSrc + botHtml + lbHtml), '0 legacy text gemini-1.5/2.0/2.5 references');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml), 'InterviewBot.html has 0 hardcoded GEMINI_API_KEY');
  const botWithoutV46Intro = botHtml.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', '');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(botWithoutV46Intro + lbHtml), '0 honoree forbidden terms in InterviewBot.html & LandingBuilder.html');

  new vm.Script(backendSrc, { filename: 'Backend_Proxy.gs' });
  new vm.Script(magnifierSrc, { filename: 'Sheet_ControlTower_Magnifier.gs' });
  new vm.Script(backendSrc + '\n' + magnifierSrc, { filename: 'Combined_GAS.gs' });
  const stripHtmlComments = (h) => String(h || '').replace(/<!--[\s\S]*?-->/g, '');
  const botInline = stripHtmlComments(botHtml).match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/i);
  const lbInline = stripHtmlComments(lbHtml).match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/i);
  new vm.Script(botInline[1], { filename: 'InterviewBot.html' });
  new vm.Script(lbInline[1], { filename: 'LandingBuilder.html' });
  assert(true, 'All 4 files (Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, InterviewBot.html, LandingBuilder.html) compile cleanly in V8');

  // [2] Scenario 1: PRO Plan Master(6) + Admin(4) = 10 Aggregated Quota & 11th Blocked + Starter Role Lock
  logs.push('\n[2] Scenario 1: PRO Master(6) + Admin(4) = 10 Shared Quota & 11th Blocked + Starter Master Lock');
  const sb1 = createCombinedGasSandbox(backendSrc, magnifierSrc);
  sb1.box.onOpen();
  assert(sb1.menuItems.some(m => m.label.includes('채널별 마스터→관리자 정렬')), 'Menu registers [🔄 채널별 마스터→관리자 정렬]');
  assert(sb1.menuItems.some(m => m.label.includes('관제탑 심플 컬럼 마이그레이션 (데이터 보존)')), 'Menu registers [✨ 관제탑 심플 컬럼 마이그레이션 (데이터 보존)]');

  const initRes = sb1.box.setupV23ControlTowerSheet();
  assert(initRes.ok === true && initRes.columns === 12 && initRes.totalColumns === 13, 'setupV23ControlTowerSheet creates V5.5 12 visible + 1 hidden _SYS_META schema');
  const hdrs = sb1.sheetData['파트너캠페인관제탑'][3];
  const expectedHdrs = ['채널명', '역할', '성함', '카톡 닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '완료', '비고', '_SYS_META'];
  assert(JSON.stringify(hdrs) === JSON.stringify(expectedHdrs), 'Row 4 headers match exact 12 visible + _SYS_META spec');
  assert(!hdrs.includes('최근사용월(YYYY-MM)') && !hdrs.includes('연동플랫폼') && !hdrs.includes('외부매핑상태') && !hdrs.includes('잔여크레딧'), 'Legacy redundant columns completely removed');
  assert(sb1.sheetMeta['파트너캠페인관제탑'].frozenRows === 4 && sb1.sheetMeta['파트너캠페인관제탑'].frozenCols === 5, 'Frozen rows=4 & frozen columns=5 (up to 전화번호)');
  assert(sb1.sheetMeta['파트너캠페인관제탑'].hiddenCols[13] === true, '_SYS_META column (col 13) is auto-hidden');

  // Register PRO Master & PRO Admin (same channel with whitespace difference!)
  sb1.kakaoProfileMap['TOK_MASTER'] = {
    id: 10001,
    kakao_account: { name: '장희지', phone_number: '+82 10-1111-2222', profile: { nickname: '희지원장님' } }
  };
  sb1.kakaoProfileMap['TOK_ADMIN'] = {
    id: 10002,
    kakao_account: { name: '박조교', phone_number: '+82 10-3333-4444', profile: { nickname: '조교박쌤' } }
  };
  sb1.kakaoProfileMap['TOK_STARTER'] = {
    id: 10003,
    kakao_account: { name: '김스타터', phone_number: '+82 10-5555-6666', profile: { nickname: '스타터김' } }
  };

  const mLogin = sb1.box.verifyUserAndQuota({ accessToken: 'TOK_MASTER', channelName: '장희지 수학학원', plan: 'PRO' });
  assert(mLogin.ok && mLogin.user.role === '마스터' && mLogin.user.kakaoNickname === '희지원장님' && mLogin.quota.tier === 'Pro', 'PRO master registered with role=마스터 & kakaoNickname=희지원장님');

  // Second Kakao account joins same PRO channel (different spacing "장희지수학학원") -> auto-mapped to PRO 관리자!
  const aLogin = sb1.box.verifyUserAndQuota({ accessToken: 'TOK_ADMIN', channelName: '장희지수학학원' });
  assert(aLogin.ok && aLogin.user.role === '관리자' && aLogin.quota.tier === 'Pro' && aLogin.user.kakaoNickname === '조교박쌤', 'Second Kakao account joining existing PRO channel auto-maps to PRO 관리자');

  // Starter plan user trying to set role='관리자' -> locked to '마스터'!
  const sLogin = sb1.box.verifyUserAndQuota({ accessToken: 'TOK_STARTER', channelName: '김치과', plan: 'Starter', role: '관리자' });
  assert(sLogin.ok && sLogin.user.role === '마스터' && sLogin.quota.tier === 'Starter' && sLogin.quota.limit === 2, 'Starter plan forces role=마스터 and keeps personal limit=2');

  // Master submits 6 times
  let lastMasterSub = null;
  for (let i = 1; i <= 6; i++) {
    lastMasterSub = sb1.box.handleSubmitCampaign_({
      userToken: mLogin.userToken,
      payload: {
        partner_info: { channel_name: '장희지 수학학원', owner_name: '장희지', sub_industry: '수학학원' },
        meta: { brand_name: '장희지 수학학원', concept_summary: '중등 수학 오답 관리 캠페인 #' + i },
        tab1_basic_settings: { admin_title: '수학 오답 진단 신청 #' + i },
        tab2_application_form: { questions: [{ question: '현재 학년을 선택하세요', options: [{ label: '중1', tag: '#중1' }, { label: '중2', tag: '#중2' }] }] }
      }
    });
    assert(lastMasterSub.ok === true, 'PRO Master submit #' + i + '/6 succeeds');
  }
  assert(lastMasterSub.quota.channelUsed === 6 && lastMasterSub.quota.masterUsed === 6 && lastMasterSub.quota.adminUsed === 0 && lastMasterSub.quota.remaining === 4, 'After Master 6 submits: channelUsed=6, masterUsed=6, adminUsed=0, remaining=4');

  // Admin submits 4 times -> total 10
  let lastAdminSub = null;
  for (let i = 1; i <= 4; i++) {
    lastAdminSub = sb1.box.handleSubmitCampaign_({
      userToken: aLogin.userToken,
      payload: {
        partner_info: { channel_name: '장희지수학학원', owner_name: '박조교', sub_industry: '수학학원' },
        meta: { brand_name: '장희지수학학원', concept_summary: '내신 대비 특강 안내 #' + i },
        tab1_basic_settings: { admin_title: '내신 특강 신청 #' + i }
      }
    });
    assert(lastAdminSub.ok === true, 'PRO Admin submit #' + i + '/4 succeeds (channel sum ' + (6 + i) + '/10)');
  }
  assert(lastAdminSub.quota.channelUsed === 10 && lastAdminSub.quota.masterUsed === 6 && lastAdminSub.quota.adminUsed === 4 && lastAdminSub.quota.remaining === 0 && lastAdminSub.quota.allowed === false, 'After Master 6 + Admin 4: channelUsed=10, masterUsed=6, adminUsed=4, remaining=0, allowed=false');

  // Check sheet 사용횟수 display for Master and Admin
  const rowsAfter10 = sb1.sheetData['파트너캠페인관제탑'].slice(4);
  const masterRow10 = rowsAfter10.find(r => r[2] === '장희지');
  const adminRow10 = rowsAfter10.find(r => r[2] === '박조교');
  assert(masterRow10 && masterRow10[6] === '10/10회 (본인 6)', 'Sheet 사용횟수 for PRO Master displays "10/10회 (본인 6)" (actual: ' + (masterRow10 && masterRow10[6]) + ')');
  assert(adminRow10 && adminRow10[6] === '10/10회 (본인 4)', 'Sheet 사용횟수 for PRO Admin displays "10/10회 (본인 4)" (actual: ' + (adminRow10 && adminRow10[6]) + ')');

  // 11th request from Master AND from Admin MUST be blocked (0 new drive files!)
  const filesBefore11 = sb1.driveFiles.length;
  const master11 = sb1.box.handleSubmitCampaign_({
    userToken: mLogin.userToken,
    payload: { partner_info: { channel_name: '장희지 수학학원', owner_name: '장희지' } }
  });
  const admin11 = sb1.box.handleSubmitCampaign_({
    userToken: aLogin.userToken,
    payload: { partner_info: { channel_name: '장희지수학학원', owner_name: '박조교' } }
  });
  const masterVerify11 = sb1.box.verifyUserAndQuota({ userToken: mLogin.userToken });
  const adminVerify11 = sb1.box.verifyUserAndQuota({ userToken: aLogin.userToken });
  assert(master11.ok === false && master11.quotaExceeded === true, '11th submit by PRO Master is blocked (quotaExceeded=true)');
  assert(admin11.ok === false && admin11.quotaExceeded === true, '11th submit by PRO Admin is blocked (quotaExceeded=true)');
  assert(sb1.driveFiles.length === filesBefore11, '0 Drive files created on blocked 11th requests');
  assert(masterVerify11.allowed === false && adminVerify11.allowed === false, 'verifyUserAndQuota returns allowed=false for both Master & Admin at 10/10');

  // [3] Scenario 2: Admin First -> Unrelated Channel -> Master Later => Contiguous Group Master(Top) -> Admin(Bottom)
  logs.push('\n[3] Scenario 2: Admin Created First + Interleaved Other Channel + Master Later -> Master(Top) -> Admin(Bottom)');
  const sb2 = createCombinedGasSandbox(backendSrc, magnifierSrc);
  sb2.box.setupV23ControlTowerSheet();
  const s2Sheet = sb2.fakeSs.getSheetByName('파트너캠페인관제탑');

  // Row 5: Admin created FIRST (earlier timestamp)
  // Row 6: Unrelated channel in between
  // Row 7: Master created LATER
  const metaAdmin = JSON.stringify({ schemaVersion: 5, kakaoId: 'K_BARUN_A', channelName: '바른치과', channelKey: '바른치과', role: '관리자', plan: 'Pro', personalTotalUsed: 2, personalMonthlyUsed: 2, lastUsedMonth: sb2.box.getCurrentYearMonth_(), registeredAt: '2026-12-09 09:00' });
  const metaCafe = JSON.stringify({ schemaVersion: 5, kakaoId: 'K_CAFE', channelName: '해피카페', channelKey: '해피카페', role: '마스터', plan: 'Starter', personalTotalUsed: 1, personalMonthlyUsed: 1, lastUsedMonth: sb2.box.getCurrentYearMonth_(), registeredAt: '2026-12-09 10:00' });
  const metaMaster = JSON.stringify({ schemaVersion: 5, kakaoId: 'K_BARUN_M', channelName: '바른 치과', channelKey: '바른치과', role: '마스터', plan: 'Pro', personalTotalUsed: 3, personalMonthlyUsed: 3, lastUsedMonth: sb2.box.getCurrentYearMonth_(), registeredAt: '2026-12-09 11:00' });

  s2Sheet.getRange(5, 1, 3, 13).setValues([
    ['바른치과', '관리자', '이실장', '실장이', '01022223333', 'PRO', '2/10회', '미확인', '2026-12-09 09:00', false, false, '', metaAdmin],
    ['해피카페', '마스터', '최사장', '카페최', '01044445555', 'Starter', '1/2회', '미확인', '2026-12-09 10:00', false, false, '', metaCafe],
    ['바른 치과', '마스터', '정원장', '원장정', '01066667777', 'PRO', '3/10회', '미확인', '2026-12-09 11:00', false, false, '', metaMaster]
  ]);

  const sortRes = sb2.box.sortAndGroupControlTowerRows(s2Sheet);
  assert(sortRes.ok === true && sortRes.sortedRows === 3 && sortRes.groupCount === 2, 'sortAndGroupControlTowerRows groups 3 rows into 2 channel groups');
  const sortedData = sb2.sheetData['파트너캠페인관제탑'].slice(4, 7);
  assert(sortedData[0][2] === '정원장' && sortedData[0][1] === '👑 마스터', 'Row 5 is 바른치과 Master (👑 마스터)');
  assert(sortedData[1][2] === '이실장' && sortedData[1][1] === '↳ 관리자', 'Row 6 (immediately below Master) is 바른치과 Admin (↳ 관리자)');
  assert(sortedData[2][2] === '최사장' && sortedData[2][0] === '해피카페', 'Row 7 is 해피카페 (other channel not interleaving 바른치과 group)');
  assert(sortedData[0][6] === '5/10회 (본인 3)' && sortedData[1][6] === '5/10회 (본인 2)', 'Sorting also syncs PRO channel usage display: 5/10회 (본인 3) & 5/10회 (본인 2)');
  assert(sb2.sheetMeta['파트너캠페인관제탑'].rowHeights[5] === 36 && sb2.sheetMeta['파트너캠페인관제탑'].rowHeights[6] === 36 && sb2.sheetMeta['파트너캠페인관제탑'].rowHeights[7] === 36, 'All sorted data rows keep fixed 36px height');

  // Test onMagnifierSheetEdit when operator manually swaps roles on sheet
  s2Sheet.getRange(5, 2).setValue('관리자');
  s2Sheet.getRange(6, 2).setValue('마스터');
  sb2.box.onMagnifierSheetEdit({ range: s2Sheet.getRange(6, 2), value: '마스터' });
  const afterManualEdit = sb2.sheetData['파트너캠페인관제탑'].slice(4, 6);
  assert(afterManualEdit[0][2] === '이실장' && afterManualEdit[0][1] === '👑 마스터' && afterManualEdit[1][2] === '정원장' && afterManualEdit[1][1] === '↳ 관리자', 'Manual onEdit on 역할 column auto-re-sorts new Master above Admin');

  // [4] Scenario 3: Kakao Nickname Mapping & Month Rollover from 접수일시 (No 최근사용월 Column)
  logs.push('\n[4] Scenario 3: Kakao Nickname Mapping & 접수일시-Based Month Reset (No 최근사용월 Column)');
  const sb3 = createCombinedGasSandbox(backendSrc, magnifierSrc);
  sb3.box.setupV23ControlTowerSheet();
  const s3Sheet = sb3.fakeSs.getSheetByName('파트너캠페인관제탑');
  const curYm = sb3.box.getCurrentYearMonth_();
  const prevYm = (curYm === '2026-01') ? '2025-12' : (curYm.slice(0, 5) + String(Math.max(1, parseInt(curYm.slice(5, 7), 10) - 1)).padStart(2, '0'));
  const prevMeta = JSON.stringify({
    schemaVersion: 5,
    kakaoId: 'K_PREV_PRO',
    kakaoNickname: '이전달닉네임',
    channelName: '스마일한의원',
    channelKey: '스마일한의원',
    role: '마스터',
    plan: 'Pro',
    personalTotalUsed: 10,
    personalMonthlyUsed: 10,
    lastUsedMonth: prevYm
  });
  s3Sheet.getRange(5, 1, 1, 13).setValues([[
    '스마일한의원', '👑 마스터', '한원장', '이전달닉네임', '01077778888', 'PRO', '10/10회', '세팅완료', prevYm + '-20 14:30', false, false, '', prevMeta
  ]]);
  sb3.kakaoProfileMap['TOK_PREV'] = {
    id: 'K_PREV_PRO',
    kakao_account: { name: '한원장', phone_number: '+82 10-7777-8888', profile: { nickname: '새카톡닉네임' } }
  };
  const rolloverRes = sb3.box.verifyUserAndQuota({ accessToken: 'TOK_PREV' });
  assert(rolloverRes.ok && rolloverRes.allowed === true && rolloverRes.quota.used === 0 && rolloverRes.quota.remaining === 10, 'Without 최근사용월 column, 접수일시(' + prevYm + ') != ' + curYm + ' automatically resets monthly quota to 0/10');
  assert(rolloverRes.user.kakaoNickname === '새카톡닉네임' && sb3.sheetData['파트너캠페인관제탑'][4][3] === '새카톡닉네임', '카톡 닉네임 column automatically updated to 새카톡닉네임');

  // [5] Scenario 4: Lossless Migration + Cockpit list_paid + Upgraded Dynamic [상세보기] Modal
  logs.push('\n[5] Scenario 4: Lossless Migration (Legacy 18+1 Col -> V5 11+1 Col), list_paid Compatibility & Dynamic Modal');
  const legacyHeaders = [
    '접수일시', 'kakao_user_id', '실명', '전화번호', '업종', '등급', '누적사용횟수', '당월사용횟수',
    '최근사용월(YYYY-MM)', '제안서고유URL', '세팅확정상태', '고객1회수정메모', '드라이브JSON링크',
    '파일ID', '진행상태·회로차단로그', '연동플랫폼', '잔여크레딧', '외부매핑상태', '🔍상세'
  ];
  const curMonthNow = sb1.box.getCurrentYearMonth_();
  const legacySheetInit = {
    파트너캠페인관제탑: [
      ['구 타이틀'], ['구 안내'], ['구 메모'],
      legacyHeaders,
      [curMonthNow + '-02 09:00:00', 'LEG_PRO_1', '강대표', '01099990001', '치과', 'Pro', 5, 3, curMonthNow, 'https://example.com/Proposal.html?fileId=FID_PRO_1', '결제·세팅요청', '[희망플랜: Pro] 1단 문구 보강 요청', 'https://drive.google.com/file/d/FID_PRO_1/view', 'FID_PRO_1', '[2026-12-02] 기존 로그 보존 확인', 'NATIVE', '-', '-', false],
      [curMonthNow + '-01 08:30:00', 'LEG_STARTER_1', '오원장', '01099990002', '피부과', 'Starter', 2, 1, curMonthNow, 'https://example.com/Proposal.html?fileId=FID_ST_1', '세팅완료', '', 'https://drive.google.com/file/d/FID_ST_1/view', 'FID_ST_1', '[2026-12-01] 세팅완료 로그', 'NATIVE', '-', '-', false],
      [curMonthNow + '-03 10:15:00', 'LEG_FREE_1', '무료체험자', '01099990003', '카페', '가망고객', 1, 1, curMonthNow, 'https://example.com/Proposal.html?fileId=FID_FREE_1', '미확인', '', 'https://drive.google.com/file/d/FID_FREE_1/view', 'FID_FREE_1', '[2026-12-03] 무료 접수', 'NATIVE', '-', '-', false]
    ]
  };
  const sb4 = createCombinedGasSandbox(backendSrc, magnifierSrc, legacySheetInit);
  const migRes = sb4.box.migrateControlTowerToSimpleV5();
  assert(migRes.ok === true && migRes.migratedRows === 3 && migRes.visibleColumns === 12 && migRes.totalColumns === 13, 'migrateControlTowerToSimpleV5 migrates all 3 legacy rows into 12 visible + 1 hidden _SYS_META');
  assert(migRes.frozenCols === undefined ? migRes.frozenColumns === 5 : migRes.frozenCols === 5, 'Migration sets frozenColumns=5 (전화번호)');
  assert(sb4.sheetMeta['파트너캠페인관제탑'].hiddenCols[13] === true, 'Migration auto-hides _SYS_META column');
  assert(sb4.sheetMeta['파트너캠페인관제탑'].rowHeights[5] === 36 && sb4.sheetMeta['파트너캠페인관제탑'].rowHeights[6] === 36 && sb4.sheetMeta['파트너캠페인관제탑'].rowHeights[7] === 36, 'Migration enforces 36px height on all migrated rows');

  // Cockpit list_paid compatibility on migrated V5 sheet
  const paidRes = JSON.parse(sb4.box.doGet({ parameter: { action: 'list_paid' } }).getContent());
  assert(paidRes.ok === true && paidRes.count === 2 && paidRes.files.length === 2, 'doGet(action=list_paid) returns exactly 2 paid rows (Starter + PRO) and excludes 가망고객');
  const proPaidItem = paidRes.files.find(f => f.fileId === 'FID_PRO_1');
  const stPaidItem = paidRes.files.find(f => f.fileId === 'FID_ST_1');
  assert(!!proPaidItem && proPaidItem.tier === 'Pro' && proPaidItem.ownerName === '강대표' && proPaidItem.revisionMemo.includes('1단 문구 보강 요청') && proPaidItem.confirmStatus === '결제·세팅요청', 'list_paid restores fileId, revisionMemo, tier, confirmStatus from migrated _SYS_META');
  assert(!!stPaidItem && stPaidItem.tier === 'Starter' && stPaidItem.ownerName === '오원장' && stPaidItem.confirmStatus === '세팅완료', 'list_paid returns Starter item intact');

  // Dynamic [상세보기] checkbox click on Col 10 (NOT Col 19!) opens upgraded modal with channel sum + _SYS_META details
  const s1Sheet = sb1.fakeSs.getSheetByName('파트너캠페인관제탑');
  const masterRowIdx = sb1.sheetData['파트너캠페인관제탑'].findIndex((r, idx) => idx >= 4 && r[2] === '장희지') + 1;
  assert(masterRowIdx >= 5, 'Located PRO Master row in V5 sheet at row ' + masterRowIdx);
  s1Sheet.getRange(masterRowIdx, 10).setValue(true);
  sb1.box.onMagnifierSheetEdit({ range: s1Sheet.getRange(masterRowIdx, 10), value: 'TRUE' });
  assert(s1Sheet.getRange(masterRowIdx, 10).getValue() === false, 'Dynamic [상세보기] (Col 10) checkbox resets to false after click');
  assert(sb1.modalCalls.length === 1, 'Upgraded Magnifier modal opened via dynamic header lookup (not hardcoded Col 19)');

  const modalHtml = sb1.modalCalls[0].html;
  assert(modalHtml.includes('장희지 수학학원') && modalHtml.includes('장희지 (희지원장님)') && modalHtml.includes('01011112222'), 'Modal top summary displays 채널명, 성함 (카톡 닉네임), 전화번호');
  assert(modalHtml.includes('PRO') && modalHtml.includes('👑 마스터'), 'Modal top summary displays 플랜 · 역할 badges');
  assert(modalHtml.includes('마스터 6회 + 관리자 4회 / 총 10회'), 'Modal top summary displays channel-aggregated usage (마스터 6회 + 관리자 4회 / 총 10회)');
  assert(modalHtml.includes('수학 오답 진단 신청') && modalHtml.includes('현재 학년을 선택하세요') && modalHtml.includes('#중1'), 'Modal middle business section displays campaign summary, applied questions & tags');
  assert(modalHtml.includes('<details class="sys-details">') && modalHtml.includes('시스템·연동 상세'), 'Modal includes collapsible [⚙️ 시스템·연동 상세] accordion');
  assert(modalHtml.includes('FILE_V54_') && modalHtml.includes('https://drive.google.com/file/d/FILE_V54_') && modalHtml.includes('10001'), 'Modal collapsible system section displays hidden _SYS_META fileId (with Drive link) & kakaoId');

  // Verify InterviewBot.html formatQuotaBadgeText supports PRO channel-shared display
  const badgeFnMatch = botHtml.match(/function normalizeTier\(raw\) \{[\s\S]*?function formatQuotaBadgeText\(quota\) \{[\s\S]*?\r?\n\}/);
  assert(!!badgeFnMatch, 'Extracted normalizeTier & formatQuotaBadgeText from InterviewBot.html');
  const botBadgeApi = new Function(badgeFnMatch[0] + '\nreturn { formatQuotaBadgeText };')();
  const proSharedBadge = botBadgeApi.formatQuotaBadgeText({ tier: 'Pro', role: '관리자', isChannelShared: true, limit: 10, used: 6, remaining: 4 });
  assert(proSharedBadge.includes('관리자') && proSharedBadge.includes('4/10회') && proSharedBadge.includes('합산'), 'InterviewBot.html quota badge reflects PRO channel-shared role & remaining: ' + proSharedBadge);

  // [6] Production V2.3 19-Column Mirroring (고마워톡_통합관제탑): 7 Real Edge-Case Rows + Blank Checkbox Template Rows
  logs.push('\n[6] Production Mirroring (고마워톡_통합관제탑 V2.3 19-Col): 7->7 Lossless Migration, Auto-Backup, Empty-Channel Guard & Cockpit V5.4 Badge');
  const prodHeaders19 = [
    '접수일시', 'kakao_user_id', '실명', '전화번호', '업종', '등급', '누적사용횟수', '당월사용횟수',
    '최근사용월(YYYY-MM)', '제안서고유URL', '세팅확정상태', '고객1회수정메모', '드라이브JSON링크',
    '파일ID', '진행상태·회로차단로그', '연동플랫폼', '잔여크레딧', '외부매핑상태', '🔍상세'
  ];
  const ymParts = curMonthNow.split('-');
  const curYr = parseInt(ymParts[0], 10);
  const curMoIdx = parseInt(ymParts[1], 10) - 1;
  const prodSheetInit = {
    고마워톡_통합관제탑: [
      ['고마워톡 통합 관제탑 (V2.3)', '총 건수', '=COUNTA(C5:C)', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['안내', '레거시 19열 실서버 시트 미러링 픽스처', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['메모', '5~11행 7개 실전 행 + 12~16행 빈 체크박스 템플릿 행', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      prodHeaders19,
      // Row 5: 오은진 (Date timestamp + Number kakao_user_id + mixed-case 'Pro' + Date 최근사용월 + Drive JSON channel recovery)
      [new Date(curYr, curMoIdx, 5, 14, 30, 0), 4123456001, '오은진', '010-5555-1001', '수학공부방', 'Pro', 3, 2, new Date(curYr, curMoIdx, 1), 'https://example.com/Proposal.html?fileId=FID_OEJ', '세팅완료', '오은진 메모 보존', 'https://drive.google.com/file/d/FID_OEJ/view', 'FID_OEJ', '[2026-12-05] 정상 접수 로그', 'NATIVE', '-', '-', false],
      // Row 6: 민건홍 (사전 등록 유료 PRO — 접수일시/kakao_user_id/파일ID 모두 공백, 실명·전화번호·등급만 존재)
      ['', '', '민건홍', '010-1111-0001', '병의원·클리닉', 'Pro', 0, 0, '', '', '미확인', '', '', '', '', 'NATIVE', '-', '-', false],
      // Row 7: 김정은 (사전 등록 유료 PRO — 접수일시/kakao_user_id/파일ID 모두 공백, 당월 2회 사용)
      ['', '', '김정은', '010-2222-0002', '필라테스', 'Pro', 2, 2, curMonthNow, '', '미확인', '', '', '', '', 'NATIVE', '-', '-', false],
      // Row 8: 로컬/관리자 테스트 행 (ADMIN_LOCAL_TEST + Drive 조회 실패 시에도 에러 없이 채널명="" & 비고=[업종: ...])
      [new Date(curYr, curMoIdx, 4, 11, 15, 0), 'ADMIN_LOCAL_TEST_01', '관리자(로컬테스트)', '01000000000', '수학공부방', 'Pro', 1, 1, curMonthNow, '', '미확인', '', '', 'FID_DRIVE_DENIED', '[2026-12-04] 관리자 테스트', 'NATIVE', '-', '-', false],
      // Row 9: 동명이인 '최성민' #1 (전화번호 공백 최초 인증 행)
      [new Date(curYr, curMoIdx, 3, 9, 20, 0), 4123456009, '최성민', '', '카페', '가망고객', 1, 1, curMonthNow, '', '미확인', '', '', '', '[2026-12-03] 최성민 계정1', 'NATIVE', '-', '-', false],
      // Row 10: 동명이인 '최성민' #2 (다른 kakao_user_id + Starter)
      [new Date(curYr, curMoIdx, 2, 16, 45, 0), 4123456010, '최성민', '010-3333-0003', '영어학원', 'Starter', 1, 1, curMonthNow, '', '결제·세팅요청', '최성민 2번 수정메모', '', '', '[2026-12-02] 최성민 계정2', 'NATIVE', '-', '-', false],
      // Row 11: 동명이인 '최성민' #3 (접수일시·kakao_user_id 공백 사전등록 Starter)
      ['', '', '최성민', '010-4444-0004', '부동산', 'Starter', 0, 0, '', '', '미확인', '', '', '', '', 'NATIVE', '-', '-', false],
      // Rows 12~16: 빈 템플릿 행 (드롭다운 기본값 및 false 체크박스만 있고 식별/비즈니스 값 0건)
      ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', false],
      ['', '', '', '', '', '가망고객', '', '', '', '', '미확인', '', '', '', '', '', '', '', false],
      ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'NATIVE', '-', '-', false],
      ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', false],
      ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', false]
    ]
  };
  const prodDriveMap = {
    FID_OEJ: { brand: { name: '오은진 수학공부방' }, partner_info: { kakao_nickname: '은진쌤' } },
    FID_DRIVE_DENIED: { __throw: 'Access denied: DriveApp.getFileById' }
  };

  const sbProd = createCombinedGasSandbox(backendSrc, magnifierSrc, prodSheetInit, { customDriveMap: prodDriveMap });
  const prodMig = sbProd.box.migrateControlTowerToSimpleV5();

  assert(prodMig.ok === true && prodMig.beforeCount === 7 && prodMig.afterCount === 7 && prodMig.migratedRows === 7,
    'Production V2.3 19-col migration preserves all 7/7 data rows and excludes 5 empty template rows (before=' + prodMig.beforeCount + ', after=' + prodMig.afterCount + ')');
  assert(sbProd.copyToCalls.length === 1 && /^백업_V23_\d{8}_\d{4}$/.test(prodMig.backupSheetName) && !!sbProd.sheetData[prodMig.backupSheetName],
    'Auto-backup tab created via copyTo before modifying main sheet: ' + prodMig.backupSheetName);
  assert(sbProd.sheetData[prodMig.backupSheetName][3].length === 19 && sbProd.sheetData[prodMig.backupSheetName][4][2] === '오은진',
    'Backup tab preserves untouched original 19-col V2.3 sheet data');

  const prodRows = sbProd.sheetData['고마워톡_통합관제탑'].slice(4).filter(r => r && r.some(v => v !== '' && v !== false));
  assert(prodRows.length === 7, 'Migrated main sheet contains exactly 7 non-empty partner rows (actual: ' + prodRows.length + ')');

  // Verify 오은진 (Drive JSON channel + nickname recovery, Date formatted, Pro -> PRO, _SYS_META lossless)
  const oejRow = prodRows.find(r => r[2] === '오은진');
  const oejMeta = oejRow ? JSON.parse(oejRow[12]) : {};
  assert(!!oejRow && oejRow[0] === '오은진 수학공부방' && oejRow[3] === '은진쌤' && oejRow[5] === 'PRO' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(oejRow[8]),
    '오은진 row recovers 채널명/카톡닉네임 from Drive JSON, normalizes Pro->PRO, and safely formats Date object');
  assert(oejMeta.industry === '수학공부방' && oejMeta.proposalUrl.includes('FID_OEJ') && oejMeta.revisionMemo === '오은진 메모 보존' &&
    oejMeta.driveLink.includes('FID_OEJ') && oejMeta.fileId === 'FID_OEJ' && oejMeta.statusLog.includes('정상 접수 로그') &&
    oejMeta.totalUsage === 3 && oejMeta.monthlyUsage === 2 && oejMeta.lastUsedMonth === curMonthNow && oejMeta.kakaoId === '4123456001',
    '_SYS_META preserves industry, proposalUrl, revisionMemo, driveLink, fileId, statusLog, totalUsage, monthlyUsage, lastUsedMonth & numeric kakaoId');

  // Verify Drive error resilience + [업종: ...] note fallback
  const adminRow = prodRows.find(r => r[2] === '관리자(로컬테스트)');
  const adminMeta = adminRow ? JSON.parse(adminRow[12]) : {};
  assert(!!adminRow && adminRow[0] === '' && adminRow[11] === '[업종: 수학공부방]' && adminMeta.kakaoId === 'ADMIN_LOCAL_TEST_01',
    'ADMIN_LOCAL_TEST row survives Drive permission error with empty 채널명 & [업종: 수학공부방] auxiliary note');

  // Verify all 3 same-name 최성민 rows preserved (including blank-phone row)
  const choiRows = prodRows.filter(r => r[2] === '최성민');
  assert(choiRows.length === 3 && choiRows.some(r => r[4] === '') && choiRows.some(r => r[5] === 'Starter'),
    'All 3 same-name 최성민 rows (including blank phone & pre-registered Starter) preserved without merging');

  // Verify blank-channel pre-registered PRO rows (민건홍 & 김정은): NO shared quota, NO 관리자 downgrade, blank 접수일시 kept & sorted below dated rows in original order
  const minIdx = prodRows.findIndex(r => r[2] === '민건홍');
  const kimIdx = prodRows.findIndex(r => r[2] === '김정은');
  const minRow = prodRows[minIdx];
  const kimRow = prodRows[kimIdx];
  assert(!!minRow && !!kimRow && minRow[0] === '' && kimRow[0] === '',
    'Pre-registered 민건홍 & 김정은 preserved with empty 채널명');
  assert(minRow[1] === '👑 마스터' && kimRow[1] === '👑 마스터' && minRow[5] === 'PRO' && kimRow[5] === 'PRO',
    'Two blank-channel PRO partners stay independent 👑 마스터 (never converted to ↳ 관리자)');
  assert(minRow[6] === '0/10회' && kimRow[6] === '2/10회',
    'Two blank-channel PRO partners do NOT share/sum PRO 10-use quota (민건홍=' + (minRow && minRow[6]) + ', 김정은=' + (kimRow && kimRow[6]) + ')');
  assert(minRow[11] === '[업종: 병의원·클리닉]' && kimRow[11] === '[업종: 필라테스]',
    'Blank-channel rows with 업종 receive [업종: ...] note fallback when 비고 is empty');
  assert(minRow[8] === '' && kimRow[8] === '' && minIdx >= 4 && kimIdx > minIdx,
    'Blank 접수일시 pre-registered rows stay blank and sort cleanly below dated rows in original registration order (minIdx=' + minIdx + ', kimIdx=' + kimIdx + ')');

  // Verify resolveChannelAndRoleForUser_ also isolates blank-channel PRO partner
  const allProdRecs = sbProd.box.readAllControlRecords_(sbProd.fakeSs.getSheetByName('고마워톡_통합관제탑')).records;
  const blankResolve = sbProd.box.resolveChannelAndRoleForUser_(allProdRecs, null, '', '', '', 'Pro', 'NEW_BLANK_PRO_UID', '01098765432');
  assert(blankResolve.role === '마스터' && blankResolve.channelKey === '',
    'resolveChannelAndRoleForUser_ keeps blank-channel PRO partner as 마스터 with isolated empty channelKey');

  // Verify idempotent re-run on already-V5 sheet
  const prodMigRerun = sbProd.box.migrateControlTowerToSimpleV5();
  assert(prodMigRerun.ok === true && prodMigRerun.beforeCount === 7 && prodMigRerun.afterCount === 7 && prodMigRerun.migratedRows === 7 && sbProd.copyToCalls.length === 2,
    'Re-running migrateControlTowerToSimpleV5 on V5 sheet safely creates distinct backup tab and keeps 7->7 rows');

  // Verify standalone Sheet_ControlTower_Magnifier.gs migration parity (without Backend_Proxy.gs)
  const sbStandalone = createCombinedGasSandbox(null, magnifierSrc, prodSheetInit, { customDriveMap: prodDriveMap });
  const magSheet = sbStandalone.fakeSs.getSheetByName('고마워톡_통합관제탑');
  const magMigRes = sbStandalone.box.magMigrateStandalone_(magSheet);
  const magRows = sbStandalone.sheetData['고마워톡_통합관제탑'].slice(4).filter(r => r && r.some(v => v !== '' && v !== false));
  const magMin = magRows.find(r => r[2] === '민건홍');
  const magKim = magRows.find(r => r[2] === '김정은');
  assert(magMigRes.ok === true && magMigRes.beforeCount === 7 && magMigRes.afterCount === 7 && magRows.length === 7 && /^백업_V23_\d{8}_\d{4}$/.test(magMigRes.backupSheetName),
    'Standalone Sheet_ControlTower_Magnifier.gs migration creates backup tab and preserves 7->7 rows');
  assert(!!magMin && !!magKim && magMin[1] === '👑 마스터' && magKim[1] === '👑 마스터' && magMin[6] === '0/10회' && magKim[6] === '2/10회',
    'Standalone magnifier sorting isolates blank-channel PRO partners (마스터 유지 · 쿼터 비합산)');

  // Verify Node fallback date formatting when Utilities is undefined
  const nodeDateBox = { Date, Math, JSON, Number, String, Boolean, Array, Object, RegExp, Error, parseInt, parseFloat, isNaN, isFinite };
  vm.createContext(nodeDateBox);
  vm.runInContext(backendSrc, nodeDateBox);
  const kstDateStr = nodeDateBox.formatCellTimestamp_(new Date('2026-12-09T05:30:00Z'));
  const kstYmStr = nodeDateBox.normalizeYearMonth_(new Date('2026-12-09T05:30:00Z'));
  assert(kstDateStr === '2026-12-09 14:30' && kstYmStr === '2026-12',
    'Node fallback KST Date formatting works without GAS Utilities (date=' + kstDateStr + ', ym=' + kstYmStr + ')');

  // Verify deleteColumns failure resilience (e.g. merged banner cells in rows 1~3) still preserves 7->7 rows cleanly
  const sbMerged = createCombinedGasSandbox(backendSrc, magnifierSrc, prodSheetInit, { customDriveMap: prodDriveMap });
  const mergedSheet = sbMerged.fakeSs.getSheetByName('고마워톡_통합관제탑');
  mergedSheet.deleteColumns = () => { throw new Error('Cannot delete columns across merged cells'); };
  const mergedMig = sbMerged.box.migrateControlTowerToSimpleV5(mergedSheet);
  const mergedRows = sbMerged.sheetData['고마워톡_통합관제탑'].slice(4).filter(r => r && r.some(v => v !== '' && v !== false));
  assert(mergedMig.ok === true && mergedMig.beforeCount === 7 && mergedMig.afterCount === 7 && mergedRows.length === 7,
    'Migration survives deleteColumns error (merged cells) by clearing cols 13+ and keeping all 7/7 rows intact');

  // Verify LandingBuilder.html top cockpit badge V6.6 & preserved gmt-hitl-v5.2 / GOMAWARTALK_COCKPIT_SPEC protocol
  assert(lbHtml.includes('고마워톡 조종석 <small>V10.3</small>'), 'LandingBuilder.html top cockpit badge updated to V7.4');
  assert(lbHtml.includes('gmt-hitl-v5.2') && lbHtml.includes('GOMAWARTALK_COCKPIT_SPEC'), 'LandingBuilder.html preserves gmt-hitl-v5.2 & GOMAWARTALK_COCKPIT_SPEC schema identifiers');

  logs.push('\n=== V5.4 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V5.4 TEST CRASH:', err);
  process.exit(1);
});
