/**
 * tests/test_v64_minimal_hub_and_draft_confirm.js
 * 고마워톡 V6.4 '내 캠페인 함' 무채색 미니멀 아코디언 개편(30일 노출 + 지난 캠페인 접기)
 * & '시안 3회 무료 -> 세팅 요청 확정 -> 이후 1회 차감' 표준 프로세스 전수 검증 스위트
 *
 * 검증 7대 영역:
 *  [1] #stage-hub 중복 헤더 숨김, 이모티콘 0개, 플로팅 ? 숨김, 아코디언 기본 접힘/클릭 펼침, [수정하기] 단일 라벨
 *  [2] 진행 중 전체 + 세팅완료 30일(720h) 이내 기본 노출 및 세팅완료 31일 경과 하단 [지난 캠페인 보기 (N건)] 분리·토글
 *  [3] 시안 단계 1·2·3회차 수정 0회 차감(draftEditCount 1->2->3) 및 4회차 1회 차감(paidRevisionHistory + 월 쿼터 합산)
 *  [4] 기존 pre-V6.4 행(결제·세팅요청/수정요청/미확인, settingConfirmed 미설정) 시안 단계(무료 3회) 안전 하위 호환
 *  [5] request_admin_setting 0회 차감, settingConfirmed=true 기록, 관제탑 최상단 복귀, 이후 수정 즉시 1회 차감 + 잔여 0 차단 + 미저장 보호 UI
 *  [6] 시트 6종 드롭다운 유효성 자동 확장(ensureSettingStatusValidationV64_) & 조종석 list_paid + V6.4 배지 동기화
 *  [7] 정적 무결성: .gs 백틱 0건, 금지어 0건, 구형 모델 0건, API 키 노출 0건, V8 문법 컴파일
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
const ragSrc = fs.readFileSync(path.join(ROOT, 'engines', 'RagInterviewEngine.js'), 'utf8');
const manualSrc = fs.readFileSync(path.join(ROOT, 'data', 'GomawartalkManual.js'), 'utf8');
const presetsSrc = fs.readFileSync(path.join(ROOT, 'data', 'IndustryPresets.js'), 'utf8');
const alimSrc = fs.readFileSync(path.join(ROOT, 'data', 'AlimtalkTemplates.js'), 'utf8');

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

function extractMainInlineScript(htmlStr) {
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let best = '';
  let m;
  while ((m = re.exec(htmlStr)) !== null) {
    if (m[1].length > best.length) best = m[1];
  }
  return best;
}

function hasAnyEmoji(str) {
  return /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u21B3\u2B50\u2705\u2728]/u.test(String(str || ''));
}

function createSampleCampaignJson(title, channelName, ownerName) {
  return {
    meta: {
      brand_name: channelName || '테스트채널',
      landing_style: 'empathy_story',
      design_theme: 'soft_card'
    },
    partner_info: {
      channel_name: channelName || '테스트채널',
      owner_name: ownerName || '김원장',
      industry_label: '치과'
    },
    tab1_basic_settings: {
      channel_name: channelName || '테스트채널',
      title_30chars: title || '겨울 임플란트 상담',
      description: '맞춤 정밀 진단 안내',
      apply_btn_text: '무료 상담 신청',
      thumbnail_500x280: { badge: '겨울 혜택', headline: '통증 부담 낮춘 진단', subtext: '전문의 1:1 상담' }
    },
    tab1_landing: {
      admin_title: title || '겨울 임플란트 상담',
      landing_style: 'empathy_story'
    },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'hero', tag: '겨울 혜택', title: '통증 부담 낮춘 진단', subtitle: '전문의 1:1 상담' },
        { step: 2, type: 'pain', title: '이런 고민 있으신가요?', items: ['통증이 걱정돼요', '비용이 막막해요', '기간이 궁금해요'] },
        { step: 3, type: 'solution', title: '3단계 안심 진료', points: ['정밀 촬영', '맞춤 계획', '사후 관리'] },
        { step: 4, type: 'trust', title: '전문의 직접 진료', profile: { name: '김원장', role: '대표원장', badges: ['전문의'], bio: '15년 경력', quote: '정직하게 진료합니다' } },
        { step: 5, type: 'cue', notice: '3초 간편 신청', arrow_text: '아래 버튼으로 신청하세요' }
      ]
    },
    tab3_application_form: {
      is_active: true,
      form_title: '간편 상담 신청',
      form_guide_text: '편하신 내용을 골라주세요.',
      questions: [
        { question_text: '가장 고민되는 부위는?', options: [{ answer_text: '어금니 임플란트' }, { answer_text: '앞니 심미치료' }] }
      ]
    },
    tab3_first_alimtalk: {
      template_id: 'TPL_001',
      template_header: '상담 접수 완료',
      template_body: '#{이름}님, #{안내제목} 신청이 접수되었습니다.',
      variables: { '안내제목': title || '겨울 임플란트 상담' },
      buttons: [{ name: '오시는 길' }]
    },
    tab4_interval_messages: { sequence: [] },
    tab5_date_messages: []
  };
}

function createGasSandbox() {
  const sheetData = {};
  const sheetOrder = [];
  const sheetMeta = {};
  const driveFiles = {};
  const chatCalls = [];
  let driveIdSeq = 1;

  function ensureMeta(name) {
    if (!sheetMeta[name]) {
      sheetMeta[name] = { validations: {}, rowHeights: {}, hiddenCols: {}, colWidths: {} };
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
      deleteColumns: (sc, cnt) => { sheetData[name].forEach(r => { if (r) r.splice(sc - 1, cnt); }); },
      deleteRow: (rowNum) => { sheetData[name].splice(rowNum - 1, 1); },
      setFrozenRows: (n) => { meta.frozenRows = n; },
      setFrozenColumns: (n) => { meta.frozenColumns = n; },
      setColumnWidth: (c, w) => { meta.colWidths[c] = w; },
      hideColumns: (c) => { meta.hiddenCols[c] = true; },
      setRowHeight: (r, h) => { meta.rowHeights[r] = h; },
      setRowHeights: (r, n, h) => { for (let i = 0; i < n; i++) meta.rowHeights[r + i] = h; },
      appendRow: (arr) => { sheetData[name].push(arr.slice()); },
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
              for (let j = 0; j < numC; j++) sliced.push(row[c - 1 + j] !== undefined ? row[c - 1 + j] : '');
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
              for (let j = 0; j < mat[i].length; j++) row[c - 1 + j] = mat[i][j];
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
              meta.validations[r + ':' + (c + j)] = rule;
              meta.validations['col:' + (c + j)] = rule;
            }
            return rng;
          },
          getDataValidation: () => meta.validations[r + ':' + c] || meta.validations['col:' + c] || null,
          insertCheckboxes: () => { meta.validations[r + ':' + c] = { getCriteriaType: () => 'CHECKBOX' }; return rng; },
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

  function makeDriveFile(id) {
    return {
      getId: () => id,
      getName: () => driveFiles[id].name,
      getUrl: () => 'https://drive.google.com/file/d/' + id + '/view',
      getDateCreated: () => driveFiles[id].created,
      getBlob: () => ({ getDataAsString: () => driveFiles[id].content }),
      setContent: (str) => { driveFiles[id].content = String(str); }
    };
  }

  const props = {
    TOKEN_SIGNING_SECRET: 'V64_TEST_SECRET',
    COCKPIT_ADMIN_SECRET: 'V64_ADMIN_SECRET',
    GOOGLE_CHAT_WEBHOOK_URL: 'https://chat.googleapis.com/v1/spaces/test/messages'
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
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    CacheService: {
      getScriptCache: () => ({ get: () => null, put: () => {} })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    Utilities: {
      formatDate: (d, tz, fmt) => formatKstMock(d, fmt),
      base64EncodeWebSafe: (s) => Buffer.from(typeof s === 'string' ? s : Buffer.from(s)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64DecodeWebSafe: (s) => {
        const b64 = String(s).replace(/-/g, '+').replace(/_/g, '/');
        return Array.from(Buffer.from(b64, 'base64'));
      },
      newBlob: (bytes) => ({
        getDataAsString: () => Buffer.from(bytes).toString('utf8')
      }),
      computeHmacSha256Signature: (msg, secret) => {
        const crypto = require('crypto');
        return Array.from(crypto.createHmac('sha256', String(secret)).update(String(msg)).digest());
      },
      Charset: { UTF_8: 'UTF-8' }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType: function () { return this; },
        getContent: function () { return this._txt; }
      })
    },
    SpreadsheetApp: {
      WrapStrategy: { CLIP: 'CLIP' },
      getActiveSpreadsheet: () => ssObj,
      openById: () => ssObj,
      flush: () => {},
      newDataValidation: () => {
        const rule = { values: [], allowInvalid: false, helpText: '' };
        const builder = {
          requireValueInList: (vals) => { rule.values = Array.isArray(vals) ? vals.slice() : []; return builder; },
          setAllowInvalid: (b) => { rule.allowInvalid = !!b; return builder; },
          setHelpText: (t) => { rule.helpText = String(t || ''); return builder; },
          build: () => ({
            values: rule.values.slice(),
            allowInvalid: rule.allowInvalid,
            helpText: rule.helpText,
            getCriteriaValues: () => [rule.values.slice(), true]
          })
        };
        return builder;
      }
    },
    DriveApp: {
      getFoldersByName: () => ({
        hasNext: () => true,
        next: () => ({
          createFile: (name, content) => {
            const id = 'FILE_V64_' + (driveIdSeq++);
            driveFiles[id] = { name, content: String(content), created: new Date() };
            return makeDriveFile(id);
          },
          getFiles: () => {
            const keys = Object.keys(driveFiles);
            let idx = 0;
            return { hasNext: () => idx < keys.length, next: () => makeDriveFile(keys[idx++]) };
          }
        })
      }),
      createFolder: () => ({}),
      getFileById: (id) => {
        if (!driveFiles[id]) throw new Error('File not found: ' + id);
        return makeDriveFile(id);
      }
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        chatCalls.push({ url, payload: opts && opts.payload });
        return { getResponseCode: () => 200, getContentText: () => '{"ok":true}' };
      }
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(backendSrc, sandbox);
  vm.runInContext(magnifierSrc, sandbox);

  function post(bodyObj) {
    const out = sandbox.doPost({ postData: { contents: JSON.stringify(bodyObj) } });
    return JSON.parse(out.getContent());
  }
  function get(paramsObj) {
    const out = sandbox.doGet({ parameter: paramsObj || {} });
    return JSON.parse(out.getContent());
  }
  function createDriveFileDirect(id, name, obj) {
    driveFiles[id] = { name: name || (id + '.json'), content: JSON.stringify(obj, null, 2), created: new Date() };
  }
  return { box: sandbox, sheetData, sheetMeta, driveFiles, chatCalls, post, get, createDriveFileDirect };
}

function createMockElement(tagName, id) {
  const classes = new Set();
  const attrs = {};
  const listeners = {};
  const el = {
    tagName: String(tagName || 'DIV').toUpperCase(),
    id: id || '',
    hidden: false,
    disabled: false,
    value: '',
    textContent: '',
    innerHTML: '',
    scrollTop: 0,
    offsetHeight: 40,
    dataset: {},
    style: {
      display: '',
      width: '',
      height: '',
      setProperty: function (k, v) { this[k] = v; }
    },
    classList: {
      add: (...cs) => cs.forEach(c => classes.add(c)),
      remove: (...cs) => cs.forEach(c => classes.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        return !!force;
      },
      contains: c => classes.has(c)
    },
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
    addEventListener: (ev, fn) => {
      if (!listeners[ev]) listeners[ev] = [];
      listeners[ev].push(fn);
    },
    dispatchEvent: (evObj) => {
      const list = listeners[evObj.type] || [];
      list.forEach(fn => fn(evObj));
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    click: function () { if (typeof this.onclick === 'function') this.onclick(); },
    focus: () => {},
    scrollIntoView: () => {}
  };
  Object.defineProperty(el, 'className', {
    get: () => Array.from(classes).join(' '),
    set: (val) => {
      classes.clear();
      String(val || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c));
    }
  });
  return el;
}

function loadInterviewBotSandbox(opts) {
  const o = opts || {};
  const elMap = {};
  const getEl = (id) => {
    if (!elMap[id]) elMap[id] = createMockElement('DIV', id);
    return elMap[id];
  };
  [
    'auth-gate', 'quota-blocked-gate', 'circuit-closed-gate', 'daily-free-exhausted-gate', 'phone-required-gate',
    'consult-app', 'kgm-chat-header', 'hdr-process-nav', 'hdr-proc-step0', 'hdr-proc-conn0', 'hdr-proc-step1', 'hdr-proc-conn', 'hdr-proc-step2',
    'hdr-bottom-gauge', 'stage-progress-fill', 'stage-progress-label', 'stage-progress-sub', 'stage-progress-top', 'q-course-bar',
    'hdr-mode-badge', 'hdr-progress-wrap', 'hdr-progress-num', 'partner-badge', 'btn-header-back', 'btn-top-campaign-hub', 'btn-top-ai-cfg',
    'kgm-workspace', 'chat-stream', 'bottom-action-sheet', 'stage-viewport', 'mobile-shell', 'flt-launcher', 'flt-sheet-backdrop',
    'stage-hub', 'stage-self-edit', 'stage-intro', 'stage-mode', 'stage-brain', 'stage-quick',
    'stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5',
    'hub-card-list', 'hub-past-wrap', 'btn-hub-toggle-past', 'hub-past-list', 'hub-team-pill', 'btn-hub-new-campaign',
    'pe-forbidden-wrap', 'pe-editor-body', 'pe-top-control-bar', 'pe-tab-select', 'pe-mode-switch', 'btn-pe-mode-preview', 'btn-pe-mode-edit',
    'pe-preview-tab1', 'pe-edit-tab1', 'pe-mirror-wrap', 'pe-mirror-loading', 'pe-landing-mirror-iframe',
    'pe-preview-tab2', 'pe-edit-tab2', 'pe-preview-tab3', 'pe-edit-tab3', 'pe-preview-tab4', 'pe-edit-tab4', 'pe-preview-tab5', 'pe-edit-tab5',
    'pe-sec-landing', 'pe-sec-photos', 'pe-sec-form', 'pe-sec-alim-tab3', 'pe-sec-alim-tab4', 'pe-sec-alim-tab5',
    'pe-photo-file-input', 'pe-memo-accordion', 'btn-pe-memo-toggle', 'pe-memo-written-badge', 'pe-memo-acc-body', 'pe-additional-memo',
    'pe-bottom-action-bar', 'btn-pe-smart-cta',
    'pe-paid-confirm-modal', 'pe-modal-title', 'pe-modal-desc', 'btn-pe-modal-cancel', 'btn-pe-modal-confirm',
    'quota-bar-row', 'quota-badge', 'quota-sub-hint', 'kakao-auth-overlay', 'kakao-auth-title', 'auth-status-box', 'btn-kakao-login',
    'pe-admin-title', 'pe-admin-title-cnt', 'pe-t1-desc', 'pe-t1-apply', 'pe-b1-tag', 'pe-b1-title', 'pe-b1-sub',
    'pe-b2-title', 'pe-b2-lead', 'pe-b2-quote', 'pe-b3-title', 'pe-b4-title', 'pe-b4-name', 'pe-b4-role', 'pe-b4-bio', 'pe-b4-badges', 'pe-b4-quote',
    'pe-b5-notice', 'pe-b5-arrow', 'pe-form-title', 'pe-form-guide'
  ].forEach(getEl);

  const tabBtns = ['tab1', 'tab2', 'tab3', 'tab4', 'tab5'].map(k => {
    const b = createMockElement('BUTTON', 'tab-' + k);
    b.dataset.peTab = k;
    return b;
  });

  const lsMap = {};
  const ssMap = {};
  const toasts = [];
  const doc = {
    readyState: 'complete',
    body: createMockElement('BODY', 'body'),
    documentElement: createMockElement('HTML', 'html'),
    querySelector: (sel) => {
      if (sel && sel.startsWith('#')) return getEl(sel.slice(1));
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel === '[data-pe-tab]') return tabBtns;
      return [];
    },
    getElementById: (id) => getEl(id),
    createElement: (tag) => createMockElement(tag, ''),
    addEventListener: () => {}
  };

  const win = {
    location: { protocol: 'https:', origin: 'https://anoanong-bot.github.io', href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html', search: '', pathname: '/gomawartalk-ai-builder/InterviewBot.html' },
    history: { replaceState: () => {}, pushState: () => {} },
    innerWidth: 390,
    innerHeight: 844,
    scrollTo: () => {},
    addEventListener: () => {},
    requestAnimationFrame: (fn) => fn(),
    localStorage: { getItem: k => (k in lsMap ? lsMap[k] : null), setItem: (k, v) => { lsMap[k] = String(v); }, removeItem: k => { delete lsMap[k]; } },
    sessionStorage: { getItem: k => (k in ssMap ? ssMap[k] : null), setItem: (k, v) => { ssMap[k] = String(v); }, removeItem: k => { delete ssMap[k]; } },
    navigator: { userAgent: 'Mozilla/5.0' },
    document: doc,
    setTimeout,
    clearTimeout,
    console,
    URLSearchParams,
    AbortController: typeof AbortController !== 'undefined' ? AbortController : function () { this.signal = {}; this.abort = () => {}; }
  };
  win.window = win;
  win.self = win;

  const ctx = vm.createContext(Object.assign({}, win, { window: win, document: doc }));
  vm.runInContext(manualSrc, ctx);
  vm.runInContext(presetsSrc, ctx);
  vm.runInContext(alimSrc, ctx);
  vm.runInContext(ragSrc, ctx);
  if (typeof o.onConfigureToss === 'function') {
    o.onConfigureToss(ctx.window.RagInterviewEngine.Toss);
  }
  const botScript = extractMainInlineScript(botHtml);
  vm.runInContext(botScript, ctx);

  // Capture showBotToast messages cleanly
  const BOT = ctx.window.BOT;
  return { ctx, BOT, ST: BOT.state(), elMap, toasts, PartnerEditHelper: ctx.window.RagInterviewEngine.PartnerEdit };
}

function loadLandingBuilderMinimalSandbox() {
  const elMap = {};
  const getEl = (id) => {
    if (!elMap[id]) elMap[id] = createMockElement('DIV', id);
    return elMap[id];
  };
  ['intake', 'qa-banner', 'proxy-url'].forEach(getEl);
  const lbScript = extractMainInlineScript(lbHtml);
  const fnMatch = lbScript.match(/function buildCockpitStatusBadgeHtml[\s\S]*?\n\}\n/);
  const ctx = vm.createContext({
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  });
  vm.runInContext(fnMatch ? fnMatch[0] : '', ctx);
  return { buildCockpitStatusBadgeHtml: ctx.buildCockpitStatusBadgeHtml };
}

async function run() {
  logs.push('=== V6.4 Minimal Monochrome Accordion Hub & Draft 3-Free -> Setting Confirm Verification Suite ===');

  // ──────────────────────────────────────────────────────────────────────────
  // [7] Static Integrity & V8 Compilation (run upfront as baseline)
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[0] Static Safety, Backtick-Free .gs, Banned Terms, API Key & V8 Compilation');
  assert(!backendSrc.includes('`') && !magnifierSrc.includes('`'), 'Backend_Proxy.gs and Sheet_ControlTower_Magnifier.gs contain 0 backticks');
  const bannedRe = /\uB274\uC2A4\uB808\uD130/;
  assert(
    !bannedRe.test(backendSrc) && !bannedRe.test(magnifierSrc) && !bannedRe.test(botHtml) && !bannedRe.test(lbHtml) && !bannedRe.test(ragSrc),
    '0 banned Kakao Alimtalk newsletter terms across all 5 modified files'
  );
  assert(!/AIza[0-9A-Za-z_-]{20,}/.test(botHtml) && !/AIza[0-9A-Za-z_-]{20,}/.test(lbHtml), '0 hardcoded GEMINI_API_KEY in InterviewBot.html & LandingBuilder.html');
  assert(
    !/gemini-(?:1\.5|2\.0|2\.5)/i.test(botHtml) && !/gemini-(?:1\.5|2\.0|2\.5)/i.test(ragSrc),
    '0 legacy Gemini 1.5/2.0/2.5 text model references'
  );
  new vm.Script(backendSrc);
  new vm.Script(magnifierSrc);
  new vm.Script(ragSrc);
  new vm.Script(extractMainInlineScript(botHtml));
  new vm.Script(extractMainInlineScript(lbHtml));
  assert(true, 'All 5 modified files compile cleanly in V8');

  // ──────────────────────────────────────────────────────────────────────────
  // [1] #stage-hub Monochrome 2-Tone Accordion, No Duplicate Header, 0 Emojis, No Floating ?
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[1] #stage-hub Duplicate Header Hide, 0 Emojis, Floating ? Hide, Accordion Default Collapsed & [수정하기]');
  const hubSectionMatch = botHtml.match(/<section class="stage-pane" id="stage-hub"[\s\S]*?<\/section>/);
  const hubSectionHtml = hubSectionMatch ? hubSectionMatch[0] : '';
  assert(!!hubSectionHtml && !hasAnyEmoji(hubSectionHtml), '#stage-hub static HTML contains 0 emojis');
  assert(hubSectionHtml.includes('id="hub-meta-bar"') && hubSectionHtml.includes('>+ 새 캠페인 만들기</button>'),
    '#stage-hub displays 1-line meta bar and [+ 새 캠페인 만들기] without emojis (V6.9)');
  assert(!hubSectionHtml.includes('hub-month-filter') && !hubSectionHtml.includes('hub-count-label') && !hubSectionHtml.includes('btn-hub-load-more'),
    'Old month filter dropdown, count bar & load-more button completely removed from #stage-hub');
  assert(
    botHtml.includes('.hub-new-btn {') && botHtml.includes('background: #182232;') &&
    !botHtml.includes('.hub-card.is-rev') && !botHtml.includes('linear-gradient(135deg, #2563EB, #4F46E5)'),
    '#stage-hub uses monochrome 2-tone palette (#FFFFFF, #E5E7EB, #111827/#6B7280, solid #182232) without purple gradient or orange borders'
  );

  const botSb = loadInterviewBotSandbox();
  botSb.ST.verified = true;
  botSb.ST.user = { kakao_user_id: 'U_V64_1', name: '김대표', channelName: '청라미소치과', role: '마스터' };
  botSb.ST.quota = { tier: 'Pro', limit: 10, used: 2, remaining: 8, allowed: true };
  botSb.elMap['auth-gate'].hidden = true;
  botSb.elMap['consult-app'].hidden = false;

  // Enter #stage-hub -> top [내 캠페인 함] button hidden, floating ? hidden
  botSb.BOT.goStage('hub');
  assert(
    botSb.elMap['btn-top-campaign-hub'].hidden === true &&
    botSb.elMap['btn-top-campaign-hub'].style.display === 'none' &&
    botSb.elMap['mobile-shell'].classList.contains('is-hub-only-stage'),
    '#stage-hub hides top header [#btn-top-campaign-hub] to prevent duplicate "내 캠페인 함" display'
  );
  assert(
    botSb.elMap['flt-launcher'].hidden === true && botSb.elMap['mobile-shell'].classList.contains('is-partner-hub-stage'),
    '#stage-hub hides bottom-right floating ? launcher (#flt-launcher)'
  );

  // Enter #stage-self-edit -> unified header back button active, floating ? stays hidden
  botSb.BOT.goStage('self-edit');
  assert(
    botSb.elMap['btn-header-back'].hidden === false &&
    !botSb.elMap['btn-header-back'].classList.contains('is-placeholder') &&
    botSb.elMap['flt-launcher'].hidden === true,
    '#stage-self-edit activates unified left back button while keeping floating ? hidden (V6.9)'
  );

  // Enter interview stage -> unified header back button active & slim progress gauge shown
  botSb.BOT.goStage(4);
  assert(
    botSb.elMap['btn-header-back'].hidden === false && botSb.elMap['hdr-bottom-gauge'].hidden === false,
    'Interview stage activates unified left back button and slim bottom progress gauge (V6.9)'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // [2] 30-Day (720h) Partition + Past Campaigns Collapse/Toggle + Accordion Expand
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[2] 30-Day Active/Recent Partition + Past Campaigns Collapse/Toggle + Accordion UX');
  const nowMs = botSb.PartnerEditHelper.parseKstTimestampMs('2026-12-10 12:00');
  botSb.ST.hub.campaigns = [
    {
      fileId: 'F_DRAFT', title: '겨울 임플란트 캠페인', settingStatus: '시안검토중', displayStatus: '시안검토중',
      draftEditCount: 0, settingConfirmed: false, originalCreatedAt: '2026-12-09 10:00', createdAt: '2026-12-09 10:00',
      authorName: '김대표', authorRole: '마스터'
    },
    {
      fileId: 'F_CONFIRMED', title: '스케일링 안내 캠페인', settingStatus: '결제·세팅요청', displayStatus: '세팅요청',
      draftEditCount: 2, settingConfirmed: true, originalCreatedAt: '2026-12-08 09:00', createdAt: '2026-12-09 15:00',
      authorName: '이실장', authorRole: '관리자'
    },
    {
      fileId: 'F_DONE_15D', title: '15일전 완료된 캠페인', settingStatus: '세팅완료', displayStatus: '세팅완료',
      completedAt: '2026-11-25 12:00', originalCreatedAt: '2026-11-20 10:00', createdAt: '2026-11-25 12:00',
      authorName: '김대표', authorRole: '마스터'
    },
    {
      fileId: 'F_DONE_31D', title: '31일 경과 지난 캠페인', settingStatus: '세팅완료', displayStatus: '세팅완료',
      completedAt: '2026-11-08 12:00', originalCreatedAt: '2026-11-01 09:00', createdAt: '2026-11-08 12:00',
      authorName: '김대표', authorRole: '마스터'
    }
  ];
  botSb.ST.hub.expandedIds = {};
  botSb.ST.hub.pastExpanded = false;
  botSb.BOT.goStage('hub');
  botSb.BOT.renderCampaignHub(nowMs);

  const mainListHtml = botSb.elMap['hub-card-list'].innerHTML;
  const pastListHtml = botSb.elMap['hub-past-list'].innerHTML;
  assert(!hasAnyEmoji(mainListHtml) && !hasAnyEmoji(pastListHtml) && !hasAnyEmoji(botSb.elMap['hub-team-pill'].textContent),
    'Rendered #stage-hub list, past list, and PRO team pill contain 0 emojis');
  assert(
    mainListHtml.includes('F_DRAFT') && mainListHtml.includes('F_CONFIRMED') && mainListHtml.includes('F_DONE_15D') &&
    !mainListHtml.includes('F_DONE_31D'),
    'Default view shows all in-progress campaigns + completed within 30d (excludes 31d-old completed campaign)'
  );
  assert(
    mainListHtml.includes('시안 검토중 · 무료 수정 3회 남음') &&
    mainListHtml.includes('세팅 요청됨 · 수정 시 1회 차감') &&
    mainListHtml.includes('세팅 완료 · 수정 시 1회 차감') &&
    !mainListHtml.includes('완료 전'),
    'Status lines render accurately (including fixing completed campaign bug that previously showed "완료 전")'
  );
  assert(
    mainListHtml.includes('data-hub-detail="F_DRAFT" hidden') &&
    mainListHtml.includes('aria-expanded="false"'),
    'Accordion rows render collapsed by default (hidden detail panel)'
  );
  assert(
    mainListHtml.includes('>수정하기</button>') && mainListHtml.includes('>복사해 새로 만들기</button>') &&
    !mainListHtml.includes('완성본 보기 · 수정하기'),
    'Expanded action buttons render clean [수정하기] and [복사해 새로 만들기] labels'
  );
  assert(
    botSb.elMap['hub-past-wrap'].hidden === false &&
    botSb.elMap['btn-hub-toggle-past'].textContent === '지난 캠페인 보기 (1건)' &&
    botSb.elMap['hub-past-list'].hidden === true &&
    pastListHtml.includes('F_DONE_31D'),
    '31d-old completed campaign separated into collapsed [지난 캠페인 보기 (1건)] link at bottom'
  );

  // Toggle accordion row open & toggle past campaigns open
  botSb.BOT.toggleHubRowAccordion('F_DRAFT');
  assert(
    botSb.elMap['hub-card-list'].innerHTML.includes('data-hub-detail="F_DRAFT">') &&
    !botSb.elMap['hub-card-list'].innerHTML.includes('data-hub-detail="F_DRAFT" hidden'),
    'Clicking accordion row expands detail panel for that campaign'
  );
  botSb.BOT.toggleHubPastCampaigns();
  assert(
    botSb.elMap['hub-past-list'].hidden === false &&
    botSb.elMap['btn-hub-toggle-past'].textContent === '지난 캠페인 접기 (1건)',
    'Clicking [지난 캠페인 보기 (1건)] expands past campaigns list cleanly'
  );
  botSb.BOT.toggleHubPastCampaigns();
  assert(botSb.elMap['hub-past-list'].hidden === true, 'Clicking toggle again collapses past campaigns list');

  // When 0 past campaigns -> link hidden
  botSb.ST.hub.campaigns = botSb.ST.hub.campaigns.filter(c => c.fileId !== 'F_DONE_31D');
  botSb.BOT.renderCampaignHub(nowMs);
  assert(botSb.elMap['hub-past-wrap'].hidden === true, 'When past campaigns count === 0, [지난 캠페인 보기] link is hidden');

  // ──────────────────────────────────────────────────────────────────────────
  // [3] Draft Stage 1/2/3 Free Edits -> 4th Edit Charges 1 Credit + Quota Sum
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[3] Draft Stage 1·2·3 Free Edits (draftEditCount 1->2->3) & 4th Edit 1-Credit Deduction');
  const sb = createGasSandbox();
  sb.box.setupV23ControlTowerSheet();
  const proTok = sb.box.signUserToken_('PRO_V64_1', '박원장', '01011112222', '박닉');
  sb.post({ action: 'verifyUserAndQuota', userToken: proTok, plan: 'Pro', channelName: '강남미소치과' });

  const subPaid = sb.post({ action: 'submit_campaign', userToken: proTok, payload: createSampleCampaignJson('신규 유료 캠페인', '강남미소치과') });
  assert(subPaid.ok === true && subPaid.quota.used === 1 && subPaid.quota.remaining === 9,
    'Paid campaign submitted (1/10 used, 9 remaining)');

  const cSheet = sb.box.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('파트너캠페인관제탑');
  const firstRowVals = cSheet.getRange(5, 1, 1, 13).getValues()[0];
  assert(firstRowVals[7] === '시안검토중', 'New paid campaign initializes Control Tower 세팅상태 to "시안검토중"');

  // 1st, 2nd, 3rd draft edits -> 0 credit each, draftEditCount 1 -> 2 -> 3
  const d1 = sb.post({ action: 'submit_partner_revision', userToken: proTok, fileId: subPaid.fileId, patch: { landing: { block1: { title: '시안 수정 1차' } } } });
  const d2 = sb.post({ action: 'submit_partner_revision', userToken: proTok, fileId: subPaid.fileId, patch: { landing: { block1: { title: '시안 수정 2차' } } } });
  const d3 = sb.post({ action: 'submit_partner_revision', userToken: proTok, fileId: subPaid.fileId, patch: { landing: { block1: { title: '시안 수정 3차' } } } });
  assert(
    d1.ok && d1.creditCost === 0 && d1.draftEditCount === 1 && d1.freeDraftEditsRemaining === 2 && d1.settingStatus === '시안수정요청' &&
    d2.ok && d2.creditCost === 0 && d2.draftEditCount === 2 && d2.freeDraftEditsRemaining === 1 && d2.settingStatus === '시안수정요청' &&
    d3.ok && d3.creditCost === 0 && d3.draftEditCount === 3 && d3.freeDraftEditsRemaining === 0 && d3.settingStatus === '시안수정요청' &&
    d3.quota.used === 1 && d3.quota.remaining === 9,
    'Draft edits #1, #2, #3 all charge 0 credit (draftEditCount 1->2->3, status="시안수정요청", quota stays 1/10)'
  );

  // 4th draft edit -> 1 credit deducted!
  const d4 = sb.post({ action: 'submit_partner_revision', userToken: proTok, fileId: subPaid.fileId, patch: { landing: { block1: { title: '시안 수정 4차(유료)' } } } });
  assert(
    d4.ok && d4.creditCost === 1 && d4.draftEditCount === 4 && d4.revisionPolicy.phase === 'DRAFT_PAID' &&
    d4.paidRevisionHistory.length === 1 && d4.quota.used === 2 && d4.quota.remaining === 8,
    'Draft edit #4 deducts 1 credit (DRAFT_PAID, paidRevisionHistory recorded, monthly quota 1/10 -> 2/10)'
  );

  // Free (가망고객) campaign initializes to '미확인'
  const leadTok = sb.box.signUserToken_('LEAD_V64_1', '최무료', '01099990000', '최닉');
  sb.post({ action: 'verifyUserAndQuota', userToken: leadTok, plan: '가망고객', channelName: '무료체험관' });
  const subLead = sb.post({ action: 'submit_campaign', userToken: leadTok, payload: createSampleCampaignJson('무료 체험 캠페인', '무료체험관') });
  const leadFound = sb.box.findCampaignRecordByFileId_(sb.box.SpreadsheetApp.getActiveSpreadsheet(), cSheet, subLead.fileId);
  assert(subLead.ok && leadFound && leadFound.record.settingStatus === '미확인',
    'Free (가망고객) campaign initializes 세팅상태 to "미확인"');

  // ──────────────────────────────────────────────────────────────────────────
  // [4] Pre-V6.4 Legacy Row Safe Backward Compatibility
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[4] Pre-V6.4 Legacy Rows (결제·세팅요청 / 수정요청 / 미확인 without settingConfirmed) => Draft Stage (3 Free)');
  ['결제·세팅요청', '수정요청', '미확인'].forEach(legacySt => {
    const srvPol = sb.box.evaluatePartnerRevisionPolicy_({ settingStatus: legacySt, draftEditCount: 0 });
    const cliPol = botSb.PartnerEditHelper.evaluateRevisionPolicy({ settingStatus: legacySt, draftEditCount: 0 });
    assert(
      srvPol.isPostSettingRequest === false && srvPol.creditCost === 0 && srvPol.freeDraftEditsRemaining === 3 &&
      cliPol.isPostSettingRequest === false && cliPol.creditCost === 0 && cliPol.freeDraftEditsRemaining === 3,
      'Legacy pre-V6.4 row ("' + legacySt + '", no settingConfirmed) safely treated as Draft Stage with 3 free edits (server + client match)'
    );
  });

  // ──────────────────────────────────────────────────────────────────────────
  // [5] request_admin_setting (0 Credit) -> Post-Confirm 1 Credit & Quota 0 Block + UI Guard
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[5] request_admin_setting (0 Credit, settingConfirmed=true, Top Restore) -> Post-Confirm Paid & Quota 0 Block + UI');
  const sb5 = createGasSandbox();
  sb5.box.setupV23ControlTowerSheet();
  const stTok = sb5.box.signUserToken_('ST_V64_1', '한스타터', '01055556666', '한닉');
  sb5.post({ action: 'verifyUserAndQuota', userToken: stTok, plan: 'Starter', channelName: '스타터클리닉' });
  const stSub = sb5.post({ action: 'submit_campaign', userToken: stTok, payload: createSampleCampaignJson('스타터 시안 캠페인', '스타터클리닉', '한스타터') });
  assert(stSub.ok && stSub.quota.used === 1 && stSub.quota.remaining === 1, 'Starter campaign created (1/2 used, 1 remaining)');

  // Archive to history first to also verify request_admin_setting restores from history to Control Tower top!
  const cSheet5 = sb5.box.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('파트너캠페인관제탑');
  const hSheet5 = sb5.box.ensureCampaignHistorySheet_(sb5.box.SpreadsheetApp.getActiveSpreadsheet());
  const rawCtrlRow = cSheet5.getRange(5, 1, 1, 13).getValues()[0];
  hSheet5.getRange(2, 1, 1, 13).setValues([rawCtrlRow]);
  cSheet5.deleteRow(5);

  const reqSetRes = sb5.post({
    action: 'request_admin_setting',
    userToken: stTok,
    fileId: stSub.fileId,
    partnerMemo: '시안 최종 확정합니다. 빠르게 세팅 부탁드려요.'
  });
  const driveAfterConfirm = JSON.parse(sb5.driveFiles[stSub.fileId].content);
  const ctrlRowAfterConfirm = cSheet5.getRange(5, 1, 1, 13).getValues()[0];
  const metaAfterConfirm = JSON.parse(ctrlRowAfterConfirm[12]);
  assert(
    reqSetRes.ok === true && reqSetRes.creditCost === 0 && reqSetRes.settingConfirmed === true &&
    reqSetRes.settingStatus === '결제·세팅요청' && reqSetRes.restoredFromHistory === true &&
    reqSetRes.quota.used === 1 && reqSetRes.quota.remaining === 1,
    'request_admin_setting succeeds with 0 credit deduction, restores from History to Control Tower top with "결제·세팅요청"'
  );
  assert(
    metaAfterConfirm.settingConfirmed === true && !!metaAfterConfirm.settingRequestedAt && metaAfterConfirm.settingRequestedBy === '한스타터' &&
    ctrlRowAfterConfirm[7] === '결제·세팅요청' && ctrlRowAfterConfirm[10] === false &&
    driveAfterConfirm.meta && driveAfterConfirm.meta.setting_confirmed === true,
    '_SYS_META & Drive JSON both record settingConfirmed=true, settingRequestedAt, settingRequestedBy (완료=FALSE)'
  );

  // Immediately after setting confirmation, even 1st revision deducts 1 credit (Starter 1/2 -> 2/2, status='수정요청', settingConfirmed stays true)
  const postConfirmRev = sb5.post({
    action: 'submit_partner_revision',
    userToken: stTok,
    fileId: stSub.fileId,
    patch: { landing: { block1: { title: '세팅요청 이후 긴급 수정' } } }
  });
  assert(
    postConfirmRev.ok === true && postConfirmRev.creditCost === 1 && postConfirmRev.settingStatus === '수정요청' &&
    postConfirmRev.settingConfirmed === true && postConfirmRev.quota.used === 2 && postConfirmRev.quota.remaining === 0,
    'Revision after request_admin_setting immediately deducts 1 credit, sets status="수정요청" & keeps settingConfirmed=true (Starter 2/2)'
  );

  // Next revision with remaining=0 -> QUOTA_EXCEEDED block!
  const beforeBlocked = sb5.driveFiles[stSub.fileId].content;
  const blockedRev = sb5.post({
    action: 'submit_partner_revision',
    userToken: stTok,
    fileId: stSub.fileId,
    patch: { landing: { block1: { title: '차단되어야 할 수정' } } }
  });
  assert(
    blockedRev.ok === false && blockedRev.quotaExceeded === true && blockedRev.code === 'QUOTA_EXCEEDED' &&
    sb5.driveFiles[stSub.fileId].content === beforeBlocked,
    'Remaining quota 0 immediately blocks post-confirm revision with QUOTA_EXCEEDED without mutating Drive JSON'
  );

  // UI check (V6.5 Smart CTA): clean draft -> [이대로 세팅 요청하기], dirty draft -> [수정 요청 (무료 2회)]
  botSb.ST.selfEdit.fileId = 'F_DRAFT';
  botSb.ST.selfEdit.campaign = createSampleCampaignJson('겨울 임플란트 캠페인', '청라미소치과');
  botSb.ST.selfEdit.rowMeta = { settingStatus: '시안검토중', draftEditCount: 1, settingConfirmed: false };
  botSb.ST.selfEdit.policy = botSb.PartnerEditHelper.evaluateRevisionPolicy(botSb.ST.selfEdit.rowMeta);
  botSb.ST.selfEdit.hasUserEdits = false;
  botSb.ST.selfEdit.replacedPhotos = {};
  botSb.elMap['pe-additional-memo'].value = '';
  botSb.BOT.renderPartnerSelfEditor();
  const cleanDraftLabel = botSb.elMap['btn-pe-smart-cta'].textContent;
  botSb.ST.selfEdit.hasUserEdits = true;
  botSb.BOT.updatePartnerSmartCta();
  const dirtyDraftLabel = botSb.elMap['btn-pe-smart-cta'].textContent;
  assert(
    (cleanDraftLabel === '이대로 세팅 요청' || cleanDraftLabel === '이대로 세팅 요청하기') &&
    /^수정 반영 요청 \(\d+개\)$/.test(dirtyDraftLabel) && !dirtyDraftLabel.includes('1회 차감'),
    '#stage-self-edit Smart CTA switches between [이대로 세팅 요청하기] (clean) and [수정 반영 요청 (N개)] (dirty, without 1회 차감 on button)'
  );

  // Unsaved edits guard prevents losing edits on [이대로 세팅 요청하기]
  const guardRes = botSb.BOT.handlePartnerRequestSettingClick();
  assert(
    guardRes.ok === false && guardRes.blocked === 'UNSAVED_EDITS' &&
    guardRes.message.includes('수정한 내용이 아직 저장되지 않았습니다'),
    'Unsaved edits guard blocks setting request when edits are unsaved and prompts user to submit edits first'
  );

  // Clean state opens confirmation modal with exact guidance
  botSb.ST.selfEdit.hasUserEdits = false;
  botSb.BOT.updatePartnerSmartCta();
  const modalRes = botSb.BOT.handlePartnerRequestSettingClick();
  assert(
    modalRes.ok === true && modalRes.modalOpened === true &&
    botSb.elMap['pe-paid-confirm-modal'].hidden === false &&
    botSb.elMap['pe-modal-desc'].textContent.includes('현재 5개 탭 시안으로 최종 확정하고 고마워톡 어드민 세팅을 요청하시겠습니까?') &&
    botSb.elMap['btn-pe-modal-confirm'].dataset.mode === 'request_setting',
    'Clean state opens final confirmation modal with exact setting confirmation guidance'
  );

  // V8.1 Post-setting confirmed state: clean hides black CTA (single Pin-Edit button only), dirty shows [수정 요청하기 (N곳)] without (1회 차감)
  botSb.ST.selfEdit.rowMeta = { settingStatus: '결제·세팅요청', settingConfirmed: true };
  botSb.ST.selfEdit.policy = botSb.PartnerEditHelper.evaluateRevisionPolicy(botSb.ST.selfEdit.rowMeta);
  botSb.ST.quota = { tier: 'Pro', limit: 10, used: 3, remaining: 7, allowed: true };
  botSb.ST.selfEdit.viewMode = 'preview';
  botSb.BOT.renderPartnerSelfEditor();
  const postCleanHidden = botSb.elMap['btn-pe-smart-cta'].hidden === true;
  botSb.ST.selfEdit.hasUserEdits = true;
  botSb.BOT.updatePartnerSmartCta();
  const postDirtyLabel = botSb.elMap['btn-pe-smart-cta'].textContent;
  assert(
    postCleanHidden &&
    /^수정 반영 요청 \(\d+개\)$/.test(postDirtyLabel) && !postDirtyLabel.includes('1회 차감'),
    'V8.5 Post-setting state hides Smart CTA when clean and shows [수정 반영 요청 (N개)] when dirty (deduction shown inside confirm modal)'
  );
  botSb.elMap['pe-paid-confirm-modal'].hidden = true;
  const paidModalRes = botSb.BOT.handlePartnerRevisionSubmitClick();
  assert(
    paidModalRes.modalOpened === true &&
    botSb.elMap['pe-modal-desc'].textContent.includes('잔여 7회 -> 6회'),
    'Paid revision click opens confirmation modal with exact quota deduction preview (잔여 7회 -> 6회)'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // [6] Sheet 6-Option DataValidation Auto-Upgrade & Cockpit list_paid / V6.4 Badges
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[6] Sheet 6-Option DataValidation Auto-Upgrade & Cockpit list_paid + V6.4 Badges');
  const sbVal = createGasSandbox();
  sbVal.box.setupV23ControlTowerSheet();
  const valSheet = sbVal.box.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('파트너캠페인관제탑');
  // Simulate a legacy 4-option sheet BEFORE admin runs manual migration!
  const legacy4Rule = sbVal.box.SpreadsheetApp.newDataValidation()
    .requireValueInList(['미확인', '결제·세팅요청', '수정요청', '세팅완료'], true)
    .setAllowInvalid(true)
    .build();
  valSheet.getRange(5, 8, 50, 1).setDataValidation(legacy4Rule);
  assert(
    valSheet.getRange(5, 8).getDataValidation().values.length === 4,
    'Simulated legacy 4-option 세팅상태 dropdown before automatic upgrade'
  );

  const valTok = sbVal.box.signUserToken_('VAL_PRO_1', '오원장', '01022223333', '오닉');
  sbVal.post({ action: 'verifyUserAndQuota', userToken: valTok, plan: 'Pro', channelName: '분당피부과' });
  const valSub = sbVal.post({ action: 'submit_campaign', userToken: valTok, payload: createSampleCampaignJson('피부과 시안', '분당피부과') });
  const upgradedDv = valSheet.getRange(5, 8).getDataValidation();
  assert(
    valSub.ok && upgradedDv && Array.isArray(upgradedDv.values) &&
    upgradedDv.values.includes('미확인') &&
    upgradedDv.values.includes('시안검토중') &&
    upgradedDv.values.includes('시안수정요청') &&
    upgradedDv.values.includes('결제·세팅요청') &&
    upgradedDv.values.includes('수정요청') &&
    upgradedDv.values.includes('세팅완료'),
    'Writing "시안검토중" auto-upgrades legacy 4-option sheet DataValidation to all 6 V6.4 options without manual migration'
  );

  // Add second campaign -> draft revision, third -> confirmed setting, fourth -> post-confirm revision; verify list_paid includes all!
  const valSub2 = sbVal.post({ action: 'submit_campaign', userToken: valTok, payload: createSampleCampaignJson('피부과 시안수정', '분당피부과') });
  sbVal.post({ action: 'submit_partner_revision', userToken: valTok, fileId: valSub2.fileId, patch: { landing: { block1: { title: '수정됨' } } } });
  const valSub3 = sbVal.post({ action: 'submit_campaign', userToken: valTok, payload: createSampleCampaignJson('피부과 시안확정', '분당피부과') });
  sbVal.post({ action: 'request_admin_setting', userToken: valTok, fileId: valSub3.fileId });

  const paidListRes = sbVal.get({ action: 'list_paid' });
  const itemDraft = paidListRes.files.find(f => f.fileId === valSub.fileId);
  const itemDraftRev = paidListRes.files.find(f => f.fileId === valSub2.fileId);
  const itemConfirmed = paidListRes.files.find(f => f.fileId === valSub3.fileId);
  assert(
    paidListRes.ok && !!itemDraft && itemDraft.confirmStatus === '시안검토중' &&
    !!itemDraftRev && itemDraftRev.confirmStatus === '시안수정요청' && itemDraftRev.isRevisionRequested === true &&
    !!itemConfirmed && itemConfirmed.confirmStatus === '결제·세팅요청' && itemConfirmed.settingConfirmed === true,
    'doGet(action=list_paid) returns 시안검토중, 시안수정요청(diff active), and 결제·세팅요청(settingConfirmed=true) without omission'
  );

  const lbHelper = loadLandingBuilderMinimalSandbox();
  assert(
    lbHelper.buildCockpitStatusBadgeHtml('시안검토중', false).includes('시안작업·검토중') &&
    lbHelper.buildCockpitStatusBadgeHtml('시안수정요청', false).includes('시안수정요청') &&
    lbHelper.buildCockpitStatusBadgeHtml('결제·세팅요청', true).includes('✅ 시안확정 · 세팅요청') &&
    lbHelper.buildCockpitStatusBadgeHtml('수정요청', true).includes('세팅후 수정요청') &&
    lbHtml.includes('고마워톡 조종석 <small>V10.3</small>'),
    'LandingBuilder.html renders all 4 V6.4 status badges ([시안작업·검토중], [시안수정요청], [✅ 시안확정 · 세팅요청], [세팅후 수정요청]) & V6.9 version'
  );

  logs.push('\n=== V6.4 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V6.4 TEST CRASH:', err);
  process.exit(1);
});
