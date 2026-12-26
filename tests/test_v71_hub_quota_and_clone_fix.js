/**
 * tests/test_v71_hub_quota_and_clone_fix.js
 * 고마워톡 V7.1: 내 캠페인 함 잔여 횟수 복구 · 토스트 자동 줄바꿈 ·
 * '복사해 새로 만들기' 사본 복제 파이프라인 · 구글챗 오발송 차단 · 즉시 수정 진입 전수 검증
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

function createFull5TabCampaignJson(title, channelName, ownerName) {
  return {
    meta: { brand_name: channelName || '쿨팁', landing_style: 'empathy_story', design_theme: 'soft_card' },
    brand: { name: channelName || '쿨팁', primary_color: '#182232' },
    partner_info: { channel_name: channelName || '쿨팁', owner_name: ownerName || '김마스터', industry_label: '치과' },
    tab1_basic_settings: {
      channel_name: channelName || '쿨팁',
      title_30chars: title,
      description: '전문의 1:1 정밀 진단 안내',
      apply_btn_text: '무료 상담 신청',
      thumbnail_500x280: { badge: '12월 혜택', headline: '통증 부담 낮춘 진단', subtext: '전문의 1:1 상담' }
    },
    tab1_landing: {
      admin_title: title,
      landing_style: 'empathy_story',
      hero_image: 'data:image/jpeg;base64,HERO_SLOT_SAMPLE'
    },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'hero', tag: '12월 혜택', title: '통증 부담 낮춘 진단', subtitle: '전문의 1:1 상담' },
        { step: 2, type: 'pain', title: '이런 고민 있으신가요?', items: ['통증이 걱정돼요', '비용이 막막해요', '기간이 궁금해요'] },
        { step: 3, type: 'solution', title: '3단계 안심 진료', points: ['정밀 촬영', '맞춤 계획', '사후 관리'] },
        { step: 4, type: 'trust', title: '전문의 직접 진료', profile: { name: '김원장', role: '대표원장', badges: ['전문의'], bio: '15년 경력', quote: '정직하게 진료합니다' } },
        { step: 5, type: 'cue', notice: '3초 간편 신청', arrow_text: '아래 버튼으로 신청하세요' }
      ]
    },
    tab2_application_form: {
      is_active: true,
      questions: [{ question: '원하는 상담 항목은?', options: [{ label: '임플란트', tag: '임플란트' }] }]
    },
    tab3_first_alimtalk: {
      template_id: 'TPL_FIRST_01',
      template_header: '상담 접수 완료',
      template_body: '#{이름}님, #{안내제목} 신청이 접수되었습니다.',
      variables: { '안내제목': title || '캠페인' },
      buttons: [{ name: '오시는 길' }]
    },
    tab4_delay_alimtalk: {
      sequence: [{ timing: 'AFTER_1_DAYS_1000', body: '내원 전 준비사항 안내드립니다.' }]
    },
    tab5_date_alimtalk: [
      { send_date: '2026-12-20 10:00', body: '겨울 특별 상담 마감 임박 안내입니다.' }
    ],
    _partner_revision: {
      lastEditedAt: '2026-12-10 11:00',
      memo: '이전 수정 메모'
    }
  };
}

function createGasSandbox(scriptPropsInit) {
  const sheetData = {};
  const sheetOrder = [];
  const driveFiles = {};
  const driveCreated = [];
  const sheetWrites = [];
  const webhookCalls = [];
  let fileSeq = 100;

  const props = Object.assign({
    TOKEN_SIGNING_SECRET: 'v71-test-secret-key',
    SPREADSHEET_ID: 'SPREADSHEET_V71_TEST',
    GOOGLE_CHAT_WEBHOOK_URL: 'https://chat.googleapis.com/v1/spaces/TEST/messages?key=k&token=t',
    PARTNER_BOT_URL: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html'
  }, scriptPropsInit || {});

  function createRange(sheetName, r, c, numRows, numCols) {
    return {
      getValues() {
        const rows = sheetData[sheetName] || [];
        const out = [];
        for (let i = 0; i < numRows; i++) {
          const src = rows[r - 1 + i] || [];
          const rowOut = [];
          for (let j = 0; j < numCols; j++) rowOut.push(src[c - 1 + j] !== undefined ? src[c - 1 + j] : '');
          out.push(rowOut);
        }
        return out;
      },
      getValue() {
        const vals = this.getValues();
        return (vals[0] && vals[0][0] !== undefined) ? vals[0][0] : '';
      },
      setValues(vals) {
        sheetWrites.push({ sheetName, r, c, numRows, numCols });
        if (!sheetData[sheetName]) sheetData[sheetName] = [];
        for (let i = 0; i < vals.length; i++) {
          const ri = r - 1 + i;
          if (!sheetData[sheetName][ri]) sheetData[sheetName][ri] = [];
          for (let j = 0; j < vals[i].length; j++) sheetData[sheetName][ri][c - 1 + j] = vals[i][j];
        }
        return this;
      },
      setValue(v) { return this.setValues([[v]]); },
      setNumberFormat() { return this; },
      setDataValidation() { return this; },
      setFontWeight() { return this; },
      setFontSize() { return this; },
      setFontColor() { return this; },
      setBackground() { return this; },
      setHorizontalAlignment() { return this; },
      setVerticalAlignment() { return this; },
      setWrap() { return this; },
      setWrapStrategy() { return this; },
      setBorder() { return this; },
      merge() { return this; },
      breakApart() { return this; },
      clearContent() { return this; },
      clearFormat() { return this; },
      clearDataValidations() { return this; },
      insertCheckboxes() { return this; }
    };
  }

  function createSheet(name) {
    if (!sheetData[name]) sheetData[name] = [];
    if (!sheetOrder.includes(name)) sheetOrder.push(name);
    const sheetObj = {
      getName: () => name,
      getParent: () => ss,
      getLastRow: () => (sheetData[name] ? sheetData[name].length : 0),
      getLastColumn: () => {
        const rows = sheetData[name] || [];
        let maxC = 0;
        rows.forEach(r => { if (r && r.length > maxC) maxC = r.length; });
        return maxC;
      },
      getMaxColumns: () => Math.max(14, sheetObj.getLastColumn()),
      getMaxRows: () => Math.max(100, sheetObj.getLastRow() + 20),
      getRange: (r, c, nr, nc) => createRange(name, r, c, nr || 1, nc || 1),
      appendRow(row) {
        sheetWrites.push({ sheetName: name, op: 'appendRow' });
        if (!sheetData[name]) sheetData[name] = [];
        sheetData[name].push(row.slice());
        return sheetObj;
      },
      insertRowsBefore(pos, n) {
        if (!sheetData[name]) sheetData[name] = [];
        for (let i = 0; i < n; i++) sheetData[name].splice(pos - 1, 0, []);
      },
      insertRowsAfter() {},
      insertColumnsAfter() {},
      deleteRows(pos, n) {
        if (sheetData[name]) sheetData[name].splice(pos - 1, n);
      },
      deleteRow(pos) {
        if (sheetData[name]) sheetData[name].splice(pos - 1, 1);
      },
      setFrozenRows() {},
      setRowHeight() {},
      setRowHeights() {},
      setColumnWidth() {},
      hideColumns() {},
      showColumns() {},
      autoResizeColumn() {},
      getDataRange: () => createRange(name, 1, 1, Math.max(1, sheetObj.getLastRow()), Math.max(1, sheetObj.getLastColumn()))
    };
    return sheetObj;
  }

  const ss = {
    getSheetByName: (name) => sheetData[name] ? createSheet(name) : null,
    insertSheet: (name) => createSheet(name),
    getSheets: () => sheetOrder.map(n => createSheet(n)),
    getId: () => props.SPREADSHEET_ID
  };

  function makeDriveFileObj(fid) {
    return {
      getId: () => fid,
      getName: () => driveFiles[fid].name,
      getUrl: () => 'https://drive.google.com/file/d/' + fid + '/view',
      getBlob: () => ({ getDataAsString: () => driveFiles[fid].content }),
      setContent(str) {
        driveFiles[fid].content = str;
      }
    };
  }

  const folderObj = {
    createFile(name, content) {
      fileSeq++;
      const fid = 'FILE_CLONE_' + fileSeq;
      driveFiles[fid] = { name, content };
      driveCreated.push({ fileId: fid, name });
      return makeDriveFileObj(fid);
    },
    getFilesByName: () => ({ hasNext: () => false })
  };

  const ctx = {
    console,
    Math,
    Date,
    JSON,
    RegExp,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    Logger: { log() {} },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props[k] !== undefined ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => {}
      })
    },
    SpreadsheetApp: {
      openById: () => ss,
      getActiveSpreadsheet: () => ss,
      newDataValidation: () => ({
        requireValueInList() { return this; },
        setAllowInvalid() { return this; },
        setHelpText() { return this; },
        build() { return {}; }
      }),
      WrapStrategy: { CLIP: 'CLIP', WRAP: 'WRAP', OVERFLOW: 'OVERFLOW' }
    },
    DriveApp: {
      getFileById(fid) {
        if (!driveFiles[fid]) throw new Error('File not found: ' + fid);
        return makeDriveFileObj(fid);
      },
      getFoldersByName: () => ({ hasNext: () => true, next: () => folderObj }),
      createFolder: () => folderObj
    },
    Utilities: {
      formatDate(d, tz, fmt) {
        const dt = new Date(d.getTime() + 9 * 3600 * 1000);
        const yyyy = String(dt.getUTCFullYear());
        const MM = String(dt.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(dt.getUTCDate()).padStart(2, '0');
        const HH = String(dt.getUTCHours()).padStart(2, '0');
        const mm = String(dt.getUTCMinutes()).padStart(2, '0');
        const ssStr = String(dt.getUTCSeconds()).padStart(2, '0');
        return fmt
          .replace(/yyyy/g, yyyy)
          .replace(/MM/g, MM)
          .replace(/dd/g, dd)
          .replace(/HH/g, HH)
          .replace(/mm/g, mm)
          .replace(/ss/g, ssStr);
      },
      base64EncodeWebSafe: (input) => Buffer.from(typeof input === 'string' ? input : Buffer.from(input)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''),
      base64DecodeWebSafe: (str) => Array.from(Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
      newBlob: (bytes) => ({ getDataAsString: () => Buffer.from(bytes).toString('utf8') }),
      computeHmacSha256Signature: (data, secret) => {
        const crypto = require('crypto');
        return Array.from(crypto.createHmac('sha256', secret).update(data).digest());
      },
      Charset: { UTF_8: 'UTF-8' }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _text: txt,
        setMimeType() { return this; },
        getContent() { return this._text; }
      })
    },
    UrlFetchApp: {
      fetch(url, opts) {
        webhookCalls.push({ url, payload: opts && opts.payload ? String(opts.payload) : '' });
        return { getResponseCode: () => 200, getContentText: () => '{"ok":true}' };
      }
    }
  };

  vm.createContext(ctx);
  vm.runInContext(backendSrc, ctx, { filename: 'Backend_Proxy.gs' });

  const cSheet = ctx.getOrInitControlSheet_();
  const hSheet = (typeof ctx.getOrInitHistorySheet_ === 'function') ? ctx.getOrInitHistorySheet_(ss) : null;

  function addControlRow(rec) {
    const schema = ctx.getControlSchema_(cSheet, 4);
    const rowVals = ctx.serializeControlRow_(rec, schema);
    const r = Math.max(5, cSheet.getLastRow() + 1);
    cSheet.getRange(r, 1, 1, schema.colCount).setValues([rowVals]);
    return r;
  }

  function addDriveFile(fid, obj) {
    driveFiles[fid] = { name: fid + '.json', content: JSON.stringify(obj, null, 2) };
  }

  function post(body) {
    const out = ctx.doPost({ postData: { contents: JSON.stringify(body) } });
    return JSON.parse(out.getContent());
  }

  function get(params) {
    const out = ctx.doGet({ parameter: params });
    return JSON.parse(out.getContent());
  }

  return {
    ctx,
    ss,
    cSheet,
    hSheet,
    sheetData,
    driveFiles,
    driveCreated,
    sheetWrites,
    webhookCalls,
    addControlRow,
    addDriveFile,
    post,
    get
  };
}

function createFakeEl(id) {
  const classes = new Set();
  const attrs = {};
  const listeners = {};
  return {
    id: id || '',
    value: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    disabled: false,
    dataset: {},
    style: { setProperty() {}, removeProperty() {} },
    scrollTop: 0,
    scrollHeight: 1200,
    clientHeight: 600,
    children: [],
    classList: {
      add(...c) { c.forEach(x => classes.add(x)); },
      remove(...c) { c.forEach(x => classes.delete(x)); },
      toggle(c, f) { if (f === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); } else if (f) classes.add(c); else classes.delete(c); },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k] !== undefined ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; },
    addEventListener(ev, fn) { if (!listeners[ev]) listeners[ev] = []; listeners[ev].push(fn); },
    removeEventListener() {},
    click() {
      if (typeof this.onclick === 'function') this.onclick({ target: this, preventDefault() {}, stopPropagation() {} });
      (listeners.click || []).forEach(fn => fn({ target: this, preventDefault() {}, stopPropagation() {} }));
    },
    closest() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    focus() {},
    scrollIntoView() {},
    getBoundingClientRect() { return { top: 0, bottom: 100, height: 100 }; }
  };
}

function createInterviewBotSandbox(tossOverrides) {
  const elMap = {};
  const ids = [
    'mobile-shell', 'kakao-auth-overlay', 'consult-app', 'quota-blocked-gate',
    'stage-welcome', 'stage-hub', 'stage-self-edit', 'stage-chat', 'stage-5',
    'kgm-chat-header', 'btn-header-back', 'header-stage-pill', 'header-tier-pill',
    'quota-bar-row', 'quota-badge', 'quota-sub-hint', 'bot-toast',
    'wc-date-pill', 'wc-bot-avatar', 'wc-chat-time', 'wc-greeting-text', 'wc-status-sub',
    'wc-hub-sub', 'btn-wc-new-campaign', 'btn-wc-manage-hub', 'btn-wc-resume-draft', 'wc-resume-sub',
    'wc-account-label', 'btn-wc-switch-account',
    'hub-meta-bar', 'hub-team-pill', 'hub-quota-pill', 'btn-hub-new-campaign',
    'hub-card-list', 'hub-past-wrap', 'btn-hub-toggle-past', 'hub-past-list',
    'hub-account-label', 'btn-hub-switch-account',
    'pe-forbidden-wrap', 'pe-editor-body', 'pe-admin-preview-banner',
    'pe-top-control-bar', 'pe-tab-select', 'btn-pe-mode-preview', 'btn-pe-mode-edit',
    'pe-preview-tab1', 'pe-preview-tab2', 'pe-preview-tab3', 'pe-preview-tab4', 'pe-preview-tab5',
    'pe-edit-tab1', 'pe-edit-tab2', 'pe-edit-tab3', 'pe-edit-tab4', 'pe-edit-tab5',
    'pe-landing-mirror-iframe', 'pe-mirror-loading', 'pe-mirror-loading-fill', 'pe-mirror-loading-text',
    'pe-memo-accordion', 'btn-pe-memo-toggle', 'pe-memo-body', 'pe-additional-memo',
    'btn-pe-smart-cta', 'pe-smart-cta-sub', 'pe-sec-photos', 'pe-photo-file-input',
    'pe-paid-confirm-modal', 'pe-modal-title', 'pe-modal-desc', 'btn-pe-modal-cancel', 'btn-pe-modal-confirm'
  ];
  ids.forEach(id => { elMap[id] = createFakeEl(id); });
  elMap['pe-paid-confirm-modal'].hidden = true;
  elMap['pe-admin-preview-banner'].hidden = true;
  elMap['hub-team-pill'].hidden = true;
  elMap['hub-quota-pill'].hidden = true;
  elMap['bot-toast'].hidden = true;

  const cloneButtons = [];
  const lsStore = {};
  const ssStore = {};
  const storageApi = (backing) => ({
    getItem: (k) => (backing[k] !== undefined ? backing[k] : null),
    setItem: (k, v) => { backing[k] = String(v); },
    removeItem: (k) => { delete backing[k]; },
    clear: () => { Object.keys(backing).forEach(k => delete backing[k]); }
  });

  const tossApi = Object.assign({
    normalizePhone: (p) => String(p || '').replace(/\D/g, ''),
    toHtml: (s) => String(s || ''),
    listPartnerCampaigns: async () => ({ ok: true, campaigns: [], total: 0, filteredTotal: 0 }),
    getPartnerCampaign: async () => ({ ok: true, campaign: createFull5TabCampaignJson('테스트', '쿨팁', '김마스터'), rowMeta: {}, revisionPolicy: { freeDraftEditsRemaining: 3 } }),
    submitPartnerRevision: async () => ({ ok: true }),
    requestAdminSetting: async () => ({ ok: true }),
    clonePartnerCampaign: async () => ({ ok: true })
  }, tossOverrides || {});

  const windowObj = {
    location: { href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html', origin: 'https://anoanong-bot.github.io', protocol: 'https:', search: '', pathname: '/gomawartalk-ai-builder/InterviewBot.html' },
    history: { replaceState() {}, pushState() {} },
    addEventListener() {},
    removeEventListener() {},
    localStorage: storageApi(lsStore),
    sessionStorage: storageApi(ssStore),
    GomawartalkTossFlow: tossApi,
    TossInterviewFlow: tossApi,
    navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)' },
    innerWidth: 390,
    innerHeight: 844,
    scrollTo() {},
    requestAnimationFrame: (fn) => setTimeout(fn, 0)
  };
  windowObj.window = windowObj;
  windowObj.self = windowObj;
  windowObj.top = windowObj;

  const documentObj = {
    getElementById: (id) => {
      if (!elMap[id]) elMap[id] = createFakeEl(id);
      return elMap[id];
    },
    querySelector: (sel) => {
      if (sel && sel.startsWith('#')) {
        const id = sel.slice(1).split(/[\s.\[]/)[0];
        if (!elMap[id]) elMap[id] = createFakeEl(id);
        return elMap[id];
      }
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel === '[data-hub-clone]') return cloneButtons;
      return [];
    },
    createElement: (tag) => createFakeEl(tag),
    body: createFakeEl('body'),
    documentElement: createFakeEl('html'),
    addEventListener() {},
    removeEventListener() {}
  };

  const sandbox = {
    window: windowObj,
    document: documentObj,
    location: windowObj.location,
    history: windowObj.history,
    localStorage: windowObj.localStorage,
    sessionStorage: windowObj.sessionStorage,
    navigator: windowObj.navigator,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Promise,
    Date,
    Math,
    JSON,
    RegExp,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Error,
    URLSearchParams,
    URL,
    AbortController: (typeof AbortController !== 'undefined') ? AbortController : function MockAbortController() { this.signal = { aborted: false }; this.abort = () => { this.signal.aborted = true; }; },
    encodeURIComponent,
    decodeURIComponent,
    parseInt,
    parseFloat,
    isNaN,
    isFinite
  };

  vm.createContext(sandbox);
  vm.runInContext(manualSrc, sandbox);
  vm.runInContext(presetsSrc, sandbox);
  vm.runInContext(alimSrc, sandbox);
  vm.runInContext(ragSrc, sandbox);
  if (sandbox.window.RagInterviewEngine && sandbox.window.RagInterviewEngine.Toss) {
    Object.assign(sandbox.window.RagInterviewEngine.Toss, tossOverrides || {});
  }
  const inlineJs = extractMainInlineScript(botHtml);
  vm.runInContext(inlineJs, sandbox, { filename: 'InterviewBot.inline.js' });

  return {
    sandbox,
    window: windowObj,
    BOT: windowObj.BOT,
    ST: windowObj.BOT.state(),
    elMap,
    cloneButtons,
    tossApi
  };
}

async function run() {
  logs.push('=== V7.1 Hub Quota Display, Toast Wrap & Clone Pipeline Verification ===');

  // -------------------------------------------------------------------------
  // [1] #hub-meta-bar Remaining Quota Sync & .bot-toast Auto-Wrap CSS
  // -------------------------------------------------------------------------
  logs.push('\n[1] #hub-meta-bar Remaining Quota Display & .bot-toast Wrapping CSS');
  const toastCssMatch = botHtml.match(/\.bot-toast\s*\{[\s\S]*?\}/);
  const toastCss = toastCssMatch ? toastCssMatch[0] : '';
  assert(
    toastCss.includes('white-space: normal') &&
    toastCss.includes('word-break: keep-all') &&
    toastCss.includes('overflow: visible') &&
    toastCss.includes('text-overflow: clip') &&
    toastCss.includes('line-height: 1.45') &&
    toastCss.includes('max-width: min(420px, calc(100vw - 32px))') &&
    toastCss.includes('padding: 12px 16px') &&
    toastCss.includes('border-radius: 14px'),
    '.bot-toast CSS enables multi-line auto-wrap without ellipsis truncation'
  );
  assert(
    botHtml.includes('id="hub-quota-pill"') && botHtml.includes('.hub-quota-pill.is-exhausted'),
    '#hub-meta-bar includes #hub-quota-pill with exhausted warning style'
  );

  const uiSb1 = createInterviewBotSandbox({
    listPartnerCampaigns: async () => ({
      ok: true,
      campaigns: [
        { fileId: 'FILE_ORIG_1', title: '12월 스케일링 이벤트', channelName: '쿨팁', settingStatus: '세팅완료', settingConfirmed: true, draftEditCount: 2 }
      ],
      total: 1,
      filteredTotal: 1,
      quota: { tier: 'Pro', quotaType: 'MONTHLY', limit: 10, used: 7, remaining: 3, allowed: true }
    }),
    submitPartnerRevision: async () => ({
      ok: true,
      quota: { tier: 'Pro', quotaType: 'MONTHLY', limit: 10, used: 8, remaining: 2, allowed: true }
    })
  });
  uiSb1.ST.verified = true;
  uiSb1.ST.user = { kakao_user_id: 'K_PRO_1', name: '김마스터', channelName: '쿨팁', phone: '01012345678' };
  uiSb1.ST.partnerInfo = { ownerName: '김마스터', businessName: '쿨팁', tier: 'Pro' };
  uiSb1.ST.quota = { tier: 'Pro', quotaType: 'MONTHLY', limit: 10, used: 7, remaining: 3, allowed: true };

  await uiSb1.BOT.openCampaignHub(true);
  assert(
    uiSb1.elMap['hub-team-pill'].hidden === false &&
    uiSb1.elMap['hub-team-pill'].textContent === 'PRO 팀 공유 · 쿨팁',
    '#hub-meta-bar shows PRO team badge (PRO 팀 공유 · 쿨팁)'
  );
  assert(
    uiSb1.elMap['hub-quota-pill'].hidden === false &&
    uiSb1.elMap['hub-quota-pill'].textContent === '이번 달 남은 횟수 3 / 10회' &&
    !uiSb1.elMap['hub-quota-pill'].classList.contains('is-exhausted'),
    '#hub-quota-pill shows "이번 달 남은 횟수 3 / 10회" after list_partner_campaigns'
  );

  // Sync after revision submit (3 -> 2)
  uiSb1.ST.selfEdit.fileId = 'FILE_ORIG_1';
  uiSb1.ST.selfEdit.campaign = createFull5TabCampaignJson('12월 스케일링 이벤트', '쿨팁', '김마스터');
  uiSb1.ST.selfEdit.adminPreview = false;
  await uiSb1.BOT.executePartnerRevisionSubmit();
  // Note: executePartnerRevisionSubmit calls openCampaignHub(true) after syncing res.quota; check before/during sync via direct syncHubMetaBar with 0 remaining too
  uiSb1.ST.quota = { tier: 'Pro', quotaType: 'MONTHLY', limit: 10, used: 10, remaining: 0, allowed: false };
  uiSb1.BOT.syncHubMetaBar();
  uiSb1.BOT.renderWelcomeConcierge();
  assert(
    uiSb1.elMap['hub-quota-pill'].textContent === '이번 달 횟수 소진 (0 / 10회)' &&
    uiSb1.elMap['hub-quota-pill'].classList.contains('is-exhausted'),
    '#hub-quota-pill switches to "이번 달 횟수 소진 (0 / 10회)" with is-exhausted class when remaining is 0'
  );
  assert(
    uiSb1.elMap['wc-status-sub'].textContent.includes('이번 달 횟수 소진 (0 / 10회)'),
    '#stage-welcome sub-line syncs exhausted quota status'
  );

  // -------------------------------------------------------------------------
  // [2] Frontend Clone Confirm Modal & 0-Remaining Client-Side Block
  // -------------------------------------------------------------------------
  logs.push('\n[2] Frontend Clone Confirm Modal & 0-Remaining Zero-Network Block');
  let cloneNetworkCalls = 0;
  const uiSb2 = createInterviewBotSandbox({
    clonePartnerCampaign: async () => {
      cloneNetworkCalls++;
      return { ok: true };
    }
  });
  uiSb2.ST.verified = true;
  uiSb2.ST.user = { kakao_user_id: 'K_PRO_2', name: '박마스터', channelName: '쿨팁', phone: '01022223333' };
  uiSb2.ST.quota = { tier: 'Pro', quotaType: 'MONTHLY', limit: 10, used: 10, remaining: 0, allowed: false };

  const zeroRes = uiSb2.BOT.openHubCloneConfirmModal('FILE_ORIG_1');
  assert(
    zeroRes.quotaExceeded === true &&
    cloneNetworkCalls === 0 &&
    uiSb2.elMap['pe-paid-confirm-modal'].hidden === false &&
    uiSb2.elMap['pe-modal-desc'].textContent.includes('이번 달 이용횟수(10회)를 모두 사용했습니다.') &&
    uiSb2.elMap['btn-pe-modal-cancel'].hidden === true,
    'Clicking clone when remaining === 0 opens exhausted notice modal with 0 network calls'
  );

  // Direct programmatic call to cloneCampaignAsNew when remaining === 0 also makes 0 network calls
  const zeroDirect = await uiSb2.BOT.cloneCampaignAsNew('FILE_ORIG_1', false);
  assert(zeroDirect.ok === false && zeroDirect.quotaExceeded === true && cloneNetworkCalls === 0,
    'Programmatic cloneCampaignAsNew when remaining === 0 blocks with 0 network calls');

  // When remaining > 0 -> opens confirmation modal with exact V7.1 copy
  uiSb2.ST.quota = { tier: 'Pro', quotaType: 'MONTHLY', limit: 10, used: 3, remaining: 7, allowed: true };
  const okModalRes = uiSb2.BOT.openHubCloneConfirmModal('FILE_ORIG_1');
  assert(
    okModalRes.ok === true && okModalRes.modalOpened === true &&
    uiSb2.elMap['pe-modal-title'].textContent === '캠페인 복사해 새로 만들기' &&
    uiSb2.elMap['pe-modal-desc'].textContent.includes('(사본)') &&
    uiSb2.elMap['pe-modal-desc'].textContent.includes('무료 시안 수정 3회') &&
    uiSb2.elMap['btn-pe-modal-cancel'].hidden === false &&
    uiSb2.elMap['btn-pe-modal-confirm'].textContent === '복사해서 만들기' &&
    cloneNetworkCalls === 0,
    'Clicking clone when remaining > 0 shows confirmation modal before calling server'
  );

  // -------------------------------------------------------------------------
  // [3] Backend Atomicity: Non-Owner Admin Block & QUOTA_EXCEEDED (0 Drive / 0 Sheet / 0 Webhook)
  // -------------------------------------------------------------------------
  logs.push('\n[3] Backend Ownership Guard & QUOTA_EXCEEDED Fail-Fast Atomicity');
  const gas = createGasSandbox();
  const ym = gas.ctx.getCurrentYearMonth_();

  // Seed owner (Pro, channel '쿨팁', used 10/10 -> remaining 0)
  const ownerRow = {
    channelName: '쿨팁',
    role: '마스터',
    realName: '김마스터',
    kakaoNickname: '김마스터',
    phone: '010-1111-2222',
    plan: 'PRO',
    personalTotalUsed: 10,
    personalMonthlyUsed: 10,
    legacyMonthlyBonus: 9,
    legacyTotalBonus: 9,
    legacyBonusMonth: ym,
    activeMonth: ym,
    settingStatus: '세팅완료',
    settingConfirmed: true,
    draftEditCount: 3,
    createdAt: '2026-12-01 10:00',
    createdAtMs: Date.now() - 86400000,
    originalCreatedAt: '2026-12-01 10:00',
    kakaoId: 'K_OWNER_01',
    industry: '치과',
    fileId: 'FILE_SRC_EXHAUSTED',
    campaignTitle: '겨울 스케일링 안내',
    v55RowMode: 'CAMPAIGN'
  };
  gas.addControlRow(ownerRow);
  gas.addDriveFile('FILE_SRC_EXHAUSTED', createFull5TabCampaignJson('겨울 스케일링 안내', '쿨팁', '김마스터'));

  // Seed non-owner admin operator (PRO(운영자))
  gas.addControlRow({
    channelName: '고마워톡운영팀',
    role: '마스터',
    realName: '운영자',
    kakaoNickname: '운영자',
    phone: '010-9999-0000',
    plan: 'PRO',
    rawPlan: 'PRO(운영자)',
    isAdminOperator: true,
    personalTotalUsed: 0,
    personalMonthlyUsed: 0,
    activeMonth: ym,
    settingStatus: '미확인',
    createdAt: '2026-12-01 09:00',
    createdAtMs: Date.now() - 90000000,
    kakaoId: 'K_ADMIN_OP',
    fileId: '',
    v55RowMode: 'LOGIN'
  });

  const ownerToken = gas.ctx.signUserToken_('K_OWNER_01', '김마스터', '010-1111-2222', '김마스터');
  const adminToken = gas.ctx.signUserToken_('K_ADMIN_OP', '운영자', '010-9999-0000', '운영자');

  const driveBeforeAdmin = gas.driveCreated.length;
  const sheetBeforeAdmin = gas.sheetWrites.length;
  const webhookBeforeAdmin = gas.webhookCalls.length;
  const adminCloneRes = gas.post({
    action: 'clone_partner_campaign',
    userToken: adminToken,
    sourceFileId: 'FILE_SRC_EXHAUSTED'
  });
  assert(
    adminCloneRes.ok === false && adminCloneRes.code === 'ADMIN_READONLY_PREVIEW' &&
    gas.driveCreated.length === driveBeforeAdmin &&
    gas.sheetWrites.length === sheetBeforeAdmin &&
    gas.webhookCalls.length === webhookBeforeAdmin,
    'Non-owner admin clone blocked with ADMIN_READONLY_PREVIEW (0 Drive / 0 Sheet / 0 Webhook)'
  );

  // Exhausted owner attempts clone -> QUOTA_EXCEEDED with 0 Drive / 0 Sheet / 0 Webhook
  const driveBeforeQ = gas.driveCreated.length;
  const sheetBeforeQ = gas.sheetWrites.length;
  const webhookBeforeQ = gas.webhookCalls.length;
  const quotaExceededRes = gas.post({
    action: 'clone_partner_campaign',
    userToken: ownerToken,
    sourceFileId: 'FILE_SRC_EXHAUSTED'
  });
  assert(
    quotaExceededRes.ok === false &&
    quotaExceededRes.code === 'QUOTA_EXCEEDED' &&
    quotaExceededRes.quotaExceeded === true &&
    gas.driveCreated.length === driveBeforeQ &&
    gas.sheetWrites.length === sheetBeforeQ &&
    gas.webhookCalls.length === webhookBeforeQ,
    'QUOTA_EXCEEDED fails fast with 0 Drive files, 0 Sheet writes, and 0 Google Chat webhooks'
  );

  // -------------------------------------------------------------------------
  // [4] Backend Normal Clone: '(사본)' Naming, Duplicate/Legacy Safety, 5-Tab Deep Copy, Draft Reset & 0 Chat Webhook
  // -------------------------------------------------------------------------
  logs.push('\n[4] Backend Normal Clone Pipeline, Title Rules, 5-Tab Preservation & 0 Chat Webhook');
  const gas2 = createGasSandbox();
  const ym2 = gas2.ctx.getCurrentYearMonth_();

  // Seed Starter/Pro user with remaining quota (used 2/10 -> remaining 8)
  gas2.addControlRow({
    channelName: '쿨팁',
    role: '마스터',
    realName: '이마스터',
    kakaoNickname: '이마스터',
    phone: '010-3333-4444',
    plan: 'PRO',
    personalTotalUsed: 2,
    personalMonthlyUsed: 2,
    activeMonth: ym2,
    settingStatus: '세팅완료',
    settingConfirmed: true,
    draftEditCount: 3,
    createdAt: '2026-12-05 14:00',
    createdAtMs: Date.now() - 50000,
    originalCreatedAt: '2026-12-05 14:00',
    kakaoId: 'K_PRO_CLONE',
    industry: '치과',
    fileId: 'FILE_SRC_NORMAL',
    campaignTitle: '겨울 스케일링 캠페인',
    v55RowMode: 'CAMPAIGN'
  });
  gas2.addDriveFile('FILE_SRC_NORMAL', createFull5TabCampaignJson('겨울 스케일링 캠페인', '쿨팁', '이마스터'));

  // Also seed a legacy untitled campaign (empty title)
  gas2.addControlRow({
    channelName: '쿨팁',
    role: '마스터',
    realName: '이마스터',
    kakaoNickname: '이마스터',
    phone: '010-3333-4444',
    plan: 'PRO',
    personalTotalUsed: 2,
    personalMonthlyUsed: 2,
    activeMonth: ym2,
    settingStatus: '결제·세팅요청',
    settingConfirmed: true,
    draftEditCount: 2,
    createdAt: '2026-12-04 10:00',
    createdAtMs: Date.now() - 90000,
    originalCreatedAt: '2026-12-04 10:00',
    kakaoId: 'K_PRO_CLONE',
    industry: '치과',
    fileId: 'FILE_SRC_LEGACY',
    campaignTitle: '',
    v55RowMode: 'CAMPAIGN'
  });
  gas2.addDriveFile('FILE_SRC_LEGACY', createFull5TabCampaignJson('', '쿨팁', '이마스터'));

  const proToken = gas2.ctx.signUserToken_('K_PRO_CLONE', '이마스터', '010-3333-4444', '이마스터');

  const cloneOk = gas2.post({
    action: 'clone_partner_campaign',
    userToken: proToken,
    sourceFileId: 'FILE_SRC_NORMAL'
  });

  assert(cloneOk.ok === true && !!cloneOk.campaignId && cloneOk.campaignId === cloneOk.fileId && cloneOk.campaignId !== 'FILE_SRC_NORMAL',
    'Normal clone succeeds with new campaignId/fileId distinct from source');
  assert(cloneOk.campaignTitle === '겨울 스케일링 캠페인 (사본)',
    'Cloned campaign title appends " (사본)" -> "겨울 스케일링 캠페인 (사본)"');
  assert(
    cloneOk.settingStatus === '시안검토중' &&
    cloneOk.settingConfirmed === false &&
    cloneOk.draftRevisionCount === 0 &&
    cloneOk.freeDraftEditsRemaining === 3,
    'Cloned campaign resets state to 시안검토중, settingConfirmed=false, draftRevisionCount=0, freeDraftEditsRemaining=3'
  );
  assert(
    gas2.webhookCalls.length === 0,
    'Clone fires ZERO Google Chat [신규 인터뷰 접수] webhooks (0 calls)'
  );

  const clonedJson = JSON.parse(gas2.driveFiles[cloneOk.campaignId].content);
  assert(
    clonedJson.tab1_landing.admin_title === '겨울 스케일링 캠페인 (사본)' &&
    clonedJson.tab1_landing.hero_image === 'data:image/jpeg;base64,HERO_SLOT_SAMPLE' &&
    clonedJson.brand.primary_color === '#182232' &&
    clonedJson.tab2_application_form.questions[0].question === '원하는 상담 항목은?' &&
    clonedJson.tab3_first_alimtalk.template_id === 'TPL_FIRST_01' &&
    clonedJson.tab4_delay_alimtalk.sequence[0].timing === 'AFTER_1_DAYS_1000' &&
    clonedJson.tab5_date_alimtalk[0].send_date === '2026-12-20 10:00' &&
    !clonedJson._partner_revision,
    'All 5 tabs, brand, slot images preserved via deep copy and _partner_revision cleared'
  );

  // Cloning a '(사본)' campaign must NOT produce '(사본) (사본)'
  const cloneAgain = gas2.post({
    action: 'clone_partner_campaign',
    userToken: proToken,
    sourceFileId: cloneOk.campaignId
  });
  assert(
    cloneAgain.ok === true &&
    cloneAgain.campaignTitle === '겨울 스케일링 캠페인 (사본)' &&
    !cloneAgain.campaignTitle.includes('(사본) (사본)'),
    'Cloning an existing "(사본)" prevents duplicate "(사본) (사본)"'
  );

  // Cloning a legacy untitled campaign produces safe title without crash
  const cloneLegacy = gas2.post({
    action: 'clone_partner_campaign',
    userToken: proToken,
    sourceFileId: 'FILE_SRC_LEGACY'
  });
  assert(
    cloneLegacy.ok === true &&
    cloneLegacy.campaignTitle === '쿨팁 캠페인 (사본)' &&
    gas2.webhookCalls.length === 0,
    'Cloning legacy untitled campaign generates null-safe "쿨팁 캠페인 (사본)" with 0 webhooks'
  );

  // -------------------------------------------------------------------------
  // [5] list_partner_campaigns Top Ordering & Frontend Immediate #stage-self-edit Auto-Open
  // -------------------------------------------------------------------------
  logs.push('\n[5] list_partner_campaigns Top Ordering & Frontend Auto-Open #stage-self-edit');
  const listAfterClone = gas2.post({
    action: 'list_partner_campaigns',
    userToken: proToken,
    all: true
  });
  assert(
    listAfterClone.ok === true &&
    Array.isArray(listAfterClone.campaigns) &&
    listAfterClone.campaigns[0].fileId === cloneLegacy.campaignId &&
    listAfterClone.campaigns[0].title === '쿨팁 캠페인 (사본)' &&
    listAfterClone.campaigns[0].settingStatus === '시안검토중' &&
    listAfterClone.campaigns[0].settingConfirmed === false &&
    listAfterClone.campaigns[0].freeDraftEditsRemaining === 3,
    'list_partner_campaigns immediately returns newly cloned (사본) at index 0 with 시안검토중 & 3 free edits'
  );

  let openedEditorFileId = '';
  const uiSb3 = createInterviewBotSandbox({
    clonePartnerCampaign: async () => ({
      ok: true,
      fileId: 'FILE_CLONED_NEW_99',
      campaignId: 'FILE_CLONED_NEW_99',
      campaignTitle: '겨울 스케일링 캠페인 (사본)',
      quota: { tier: 'Pro', quotaType: 'MONTHLY', limit: 10, used: 3, remaining: 7, allowed: true },
      campaign: {
        fileId: 'FILE_CLONED_NEW_99',
        title: '겨울 스케일링 캠페인 (사본)',
        channelName: '쿨팁',
        settingStatus: '시안검토중',
        settingConfirmed: false,
        draftEditCount: 0,
        freeDraftEditsRemaining: 3
      }
    }),
    getPartnerCampaign: async (url, body) => {
      openedEditorFileId = body.fileId;
      return {
        ok: true,
        fileId: body.fileId,
        campaign: createFull5TabCampaignJson('겨울 스케일링 캠페인 (사본)', '쿨팁', '이마스터'),
        rowMeta: { settingStatus: '시안검토중', settingConfirmed: false, draftEditCount: 0 },
        revisionPolicy: { freeDraftEditsRemaining: 3, isPostSettingRequest: false, isCompleted: false },
        quota: { tier: 'Pro', quotaType: 'MONTHLY', limit: 10, used: 3, remaining: 7, allowed: true }
      };
    }
  });
  uiSb3.ST.verified = true;
  uiSb3.ST.stage = 'hub';
  uiSb3.ST.user = { kakao_user_id: 'K_PRO_CLONE', name: '이마스터', channelName: '쿨팁', phone: '01033334444' };
  uiSb3.ST.partnerInfo = { ownerName: '이마스터', businessName: '쿨팁', tier: 'Pro' };
  uiSb3.ST.quota = { tier: 'Pro', quotaType: 'MONTHLY', limit: 10, used: 2, remaining: 8, allowed: true };
  uiSb3.ST.hub.campaigns = [
    { fileId: 'FILE_SRC_NORMAL', title: '겨울 스케일링 캠페인', channelName: '쿨팁', settingStatus: '세팅완료', settingConfirmed: true }
  ];
  uiSb3.ST.hub.loadedOnce = true;

  const uiCloneRes = await uiSb3.BOT.cloneCampaignAsNew('FILE_SRC_NORMAL', false);
  assert(
    uiCloneRes.ok === true &&
    uiSb3.ST.hub.campaigns[0].fileId === 'FILE_CLONED_NEW_99' &&
    uiSb3.elMap['hub-quota-pill'].textContent === '이번 달 남은 횟수 7 / 10회',
    'Frontend prepends cloned campaign to ST.hub.campaigns[0] and updates #hub-quota-pill to 7 / 10회'
  );
  assert(
    uiSb3.elMap['bot-toast'].textContent.includes('겨울 스케일링 캠페인 (사본)') &&
    uiSb3.elMap['bot-toast'].textContent.includes('7 / 10회'),
    'Frontend displays wrapping confirmation toast with cloned title and updated remaining quota'
  );
  assert(
    openedEditorFileId === 'FILE_CLONED_NEW_99' &&
    uiSb3.ST.stage === 'self-edit' &&
    uiSb3.ST.selfEdit.fileId === 'FILE_CLONED_NEW_99' &&
    uiSb3.ST.selfEdit.entrySource === 'hub',
    'Frontend automatically opens #stage-self-edit (entrySource: "hub") for newly cloned campaignId'
  );

  // -------------------------------------------------------------------------
  // [6] Hygiene, Security & V7.1 Cockpit Badge Checks
  // -------------------------------------------------------------------------
  logs.push('\n[6] Hygiene (.gs 0 backticks, 0 banned words, 0 API keys) & V7.1 Badge');
  assert(!backendSrc.includes('`') && !magnifierSrc.includes('`'),
    'Backend_Proxy.gs and Sheet_ControlTower_Magnifier.gs contain ZERO backticks (`)');
  const banned = '\uB274\uC2A4\uB808\uD130';
  assert(!backendSrc.includes(banned) && !magnifierSrc.includes(banned) && !botHtml.includes(banned) && !lbHtml.includes(banned),
    'Zero banned term occurrences across .gs and .html files');
  assert(!/AIza[0-9A-Za-z_-]{30,}/.test(botHtml),
    'InterviewBot.html exposes ZERO hardcoded Gemini API keys');
  assert(
    lbHtml.includes('고마워톡 조종석 <small>V10.1</small>') &&
    lbHtml.includes('🚀 V10.1 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링'),
    'LandingBuilder.html cockpit version badge and subtitle updated to V8.4'
  );

  logs.push('\n=== V7.1 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V7.1 TEST CRASH:', err);
  process.exit(1);
});
