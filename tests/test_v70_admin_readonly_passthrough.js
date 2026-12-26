/**
 * tests/test_v70_admin_readonly_passthrough.js
 * 고마워톡 V7.0 운영자 전용 '?edit=' 타 파트너 시안 읽기·체험 패스스루
 * (서버 권한 검증 + 파트너 동일 상태 재현 + 이중 제출 차단 + 프론트 캐시 격리) 전수 검증 스위트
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

function createSampleCampaignJson(title, channelName, ownerName) {
  return {
    meta: { brand_name: channelName || '테스트채널', landing_style: 'empathy_story', design_theme: 'soft_card' },
    partner_info: { channel_name: channelName || '테스트채널', owner_name: ownerName || '김원장', industry_label: '치과' },
    tab1_basic_settings: {
      channel_name: channelName || '테스트채널',
      title_30chars: title || '겨울 임플란트 정밀 상담',
      description: '전문의 1:1 정밀 진단 안내',
      apply_btn_text: '무료 상담 신청',
      thumbnail_500x280: { badge: '겨울 혜택', headline: '통증 부담 낮춘 진단', subtext: '전문의 1:1 상담' }
    },
    tab1_landing: { admin_title: title || '겨울 임플란트 정밀 상담', landing_style: 'empathy_story' },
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
      questions: [{ question_text: '가장 고민되는 부위는?', options: [{ answer_text: '어금니 임플란트' }, { answer_text: '앞니 심미치료' }] }]
    },
    tab3_first_alimtalk: {
      template_id: 'TPL_001',
      template_header: '상담 접수 완료',
      template_body: '#{이름}님, #{안내제목} 신청이 접수되었습니다.',
      variables: { '안내제목': title || '겨울 임플란트 정밀 상담' },
      buttons: [{ name: '오시는 길' }]
    },
    tab4_interval_messages: { sequence: [] },
    tab5_date_messages: []
  };
}

function createGasSandbox(scriptPropsInit) {
  const sheetData = {};
  const sheetOrder = [];
  const driveFiles = {};
  const driveWrites = [];
  const sheetWrites = [];
  const props = Object.assign({
    TOKEN_SIGNING_SECRET: 'v70-test-secret-key',
    SPREADSHEET_ID: 'SPREADSHEET_V70_TEST',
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
      appendRow(arr) {
        sheetWrites.push({ sheetName: name, append: true });
        sheetData[name].push(arr.slice());
        return sheetObj;
      },
      deleteRow(r) {
        sheetWrites.push({ sheetName: name, deleteRow: r });
        if (sheetData[name] && r >= 1 && r <= sheetData[name].length) sheetData[name].splice(r - 1, 1);
      },
      setFrozenRows() { return sheetObj; },
      setFrozenColumns() { return sheetObj; },
      setColumnWidth() { return sheetObj; },
      setRowHeight() { return sheetObj; },
      setRowHeights() { return sheetObj; },
      hideColumns() { return sheetObj; },
      showColumns() { return sheetObj; },
      autoResizeColumn() { return sheetObj; },
      getDataRange() {
        const lr = Math.max(1, sheetObj.getLastRow());
        const lc = Math.max(1, sheetObj.getLastColumn());
        return createRange(name, 1, 1, lr, lc);
      }
    };
    return sheetObj;
  }

  const ss = {
    getSheetByName: name => (sheetData[name] ? createSheet(name) : null),
    insertSheet: name => createSheet(name),
    getSheets: () => sheetOrder.map(n => createSheet(n)),
    getId: () => 'SPREADSHEET_V70_TEST'
  };

  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    Logger: { log() {} },
    Utilities: {
      formatDate(d, tz, pat) {
        const kst = new Date(d.getTime() + 9 * 3600 * 1000);
        const yyyy = String(kst.getUTCFullYear());
        const MM = String(kst.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(kst.getUTCDate()).padStart(2, '0');
        const HH = String(kst.getUTCHours()).padStart(2, '0');
        const mm = String(kst.getUTCMinutes()).padStart(2, '0');
        return pat.replace('yyyy', yyyy).replace('MM', MM).replace('dd', dd).replace('HH', HH).replace('mm', mm);
      },
      base64EncodeWebSafe: str => Buffer.from(String(str), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
      base64DecodeWebSafe: str => Buffer.from(String(str).replace(/-/g, '+').replace(/_/g, '/'), 'base64'),
      newBlob: bytes => ({ getDataAsString: () => Buffer.from(bytes).toString('utf8') }),
      computeHmacSha256Signature: (data, secret) => {
        const crypto = require('crypto');
        return Array.from(crypto.createHmac('sha256', String(secret)).update(String(data)).digest());
      },
      Charset: { UTF_8: 'UTF_8' }
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (props[k] !== undefined ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        getProperties: () => Object.assign({}, props)
      })
    },
    SpreadsheetApp: {
      openById: () => ss,
      getActiveSpreadsheet: () => ss,
      newDataValidation: () => {
        const b = { requireValueInList: () => b, setAllowInvalid: () => b, build: () => ({}) };
        return b;
      },
      WrapStrategy: { CLIP: 'CLIP', WRAP: 'WRAP' }
    },
    DriveApp: {
      getFileById(fid) {
        if (!driveFiles[fid]) throw new Error('Drive file not found: ' + fid);
        return {
          getId: () => fid,
          getBlob: () => ({ getDataAsString: () => driveFiles[fid] }),
          setContent(txt) {
            driveWrites.push({ fid, len: String(txt).length });
            driveFiles[fid] = String(txt);
          }
        };
      }
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock() {} })
    },
    UrlFetchApp: {
      fetch: () => ({ getResponseCode: () => 200, getContentText: () => '{"ok":true}' })
    },
    ContentService: {
      createTextOutput: txt => ({ setMimeType: () => ({ getContent: () => txt }) }),
      MimeType: { JSON: 'application/json' }
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(backendSrc, sandbox);
  vm.runInContext(magnifierSrc, sandbox);

  // Initialize control sheet with V5 simple 13-col header at row 4
  const cSheet = createSheet('고마워톡_통합관제탑');
  sheetData['고마워톡_통합관제탑'] = [
    ['고마워톡 통합 관제탑'],
    [''],
    [''],
    ['채널명', '역할', '성함', '카톡닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '완료', '비고', '_SYS_META']
  ];

  function addControlRow(opts) {
    const fid = opts.fileId;
    const nowYm = sandbox.getCurrentYearMonth_();
    const createdAt = opts.createdAt || (nowYm + '-10 14:00');
    const meta = {
      schemaVersion: 5,
      kakaoId: opts.kakaoId,
      kakaoNickname: opts.kakaoNickname || opts.realName,
      channelName: opts.channelName || '',
      role: opts.role || '마스터',
      plan: sandbox.normalizeTier_(opts.plan || 'Starter'),
      tier: sandbox.normalizeTier_(opts.plan || 'Starter'),
      realName: opts.realName || '파트너',
      phone: opts.phone,
      fileId: fid,
      createdAt: createdAt,
      originalCreatedAt: createdAt,
      personalTotalUsed: opts.personalTotalUsed != null ? opts.personalTotalUsed : 1,
      personalMonthlyUsed: opts.personalMonthlyUsed != null ? opts.personalMonthlyUsed : 1,
      lastUsedMonth: nowYm,
      draftEditCount: opts.draftEditCount || 0,
      settingConfirmed: !!opts.settingConfirmed,
      settingStatus: opts.settingStatus || '시안검토중',
      campaignTitle: opts.campaignTitle || '테스트 캠페인'
    };
    sheetData['고마워톡_통합관제탑'].push([
      opts.channelName || '',
      opts.role === '관리자' ? '↳ 관리자' : '👑 마스터',
      opts.realName || '파트너',
      opts.kakaoNickname || opts.realName || '파트너',
      opts.phone,
      opts.plan || 'Starter',
      (meta.personalMonthlyUsed || 1) + '/2회',
      opts.settingStatus || '시안검토중',
      createdAt,
      false,
      false,
      '',
      JSON.stringify(meta)
    ]);
    driveFiles[fid] = JSON.stringify(createSampleCampaignJson(opts.campaignTitle, opts.channelName, opts.realName));
  }

  return { sandbox, sheetData, driveFiles, driveWrites, sheetWrites, props, addControlRow, cSheet };
}

function createMockElement(tag, id) {
  const attrs = {};
  const listeners = {};
  const classSet = new Set();
  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    id: id || '',
    value: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    disabled: false,
    dataset: {},
    style: {
      setProperty(k, v) { this[k] = v; },
      removeProperty(k) { delete this[k]; }
    },
    scrollTop: 0,
    classList: {
      add(...cs) { cs.forEach(c => classSet.add(c)); },
      remove(...cs) { cs.forEach(c => classSet.delete(c)); },
      toggle(c, force) {
        if (force === undefined) { if (classSet.has(c)) { classSet.delete(c); return false; } classSet.add(c); return true; }
        if (force) classSet.add(c); else classSet.delete(c);
        return !!force;
      },
      contains: c => classSet.has(c)
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k] !== undefined ? attrs[k] : null; },
    addEventListener(ev, fn) { if (!listeners[ev]) listeners[ev] = []; listeners[ev].push(fn); },
    removeEventListener() {},
    dispatchEvent(ev) {
      const list = listeners[ev.type] || [];
      list.forEach(fn => fn(ev));
    },
    closest(sel) {
      if (sel === '.pe-edit-pane' && el._inEditPane) return el;
      return null;
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ top: 0, bottom: 50, left: 0, right: 375, width: 375, height: 50 }),
    focus() {},
    click() { if (typeof el.onclick === 'function') el.onclick({ target: el }); }
  };
  return el;
}

function createBotHarness(mockFetchHandler) {
  const elMap = {};
  const getEl = id => {
    if (!id) return createMockElement('DIV');
    if (!elMap[id]) elMap[id] = createMockElement('DIV', id);
    return elMap[id];
  };
  [
    'consult-app', 'kgm-chat-header', 'hdr-process-nav', 'hdr-unified-title', 'hdr-bottom-gauge', 'stage-progress-fill',
    'partner-badge', 'btn-header-back', 'btn-top-campaign-hub', 'btn-reset',
    'kgm-workspace', 'chat-stream', 'bottom-action-sheet', 'stage-viewport', 'mobile-shell', 'flt-launcher', 'flt-sheet-backdrop',
    'stage-welcome', 'stage-hub', 'stage-self-edit', 'stage-intro', 'stage-mode', 'stage-brain', 'stage-quick',
    'stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5',
    'hub-card-list', 'hub-past-wrap', 'btn-hub-toggle-past', 'hub-past-list',
    'pe-forbidden-wrap', 'pe-editor-body', 'pe-admin-preview-banner', 'pe-top-control-bar', 'pe-tab-select', 'pe-mode-switch',
    'btn-pe-mode-preview', 'btn-pe-mode-edit',
    'pe-preview-tab1', 'pe-edit-tab1', 'pe-mirror-wrap', 'pe-mirror-loading', 'pe-mirror-loading-label', 'pe-mirror-loading-pct',
    'pe-mirror-loading-bar', 'pe-mirror-loading-fill', 'pe-landing-mirror-iframe',
    'pe-preview-tab2', 'pe-edit-tab2', 'pe-preview-tab3', 'pe-edit-tab3', 'pe-preview-tab4', 'pe-edit-tab4', 'pe-preview-tab5', 'pe-edit-tab5',
    'pe-sec-landing', 'pe-sec-photos', 'pe-sec-form', 'pe-sec-alim-tab3', 'pe-sec-alim-tab4', 'pe-sec-alim-tab5',
    'pe-photo-file-input', 'pe-memo-accordion', 'btn-pe-memo-toggle', 'pe-memo-written-badge', 'pe-memo-acc-body', 'pe-additional-memo',
    'pe-bottom-action-bar', 'btn-pe-smart-cta',
    'pe-paid-confirm-modal', 'pe-modal-title', 'pe-modal-desc', 'btn-pe-modal-cancel', 'btn-pe-modal-confirm',
    'quota-bar-row', 'quota-badge', 'quota-sub-hint', 'kakao-auth-overlay', 'btn-kakao-login', 'btn-admin-freepass',
    'pe-admin-title', 'pe-admin-title-cnt', 'pe-t1-desc', 'pe-t1-apply', 'pe-b1-tag', 'pe-b1-title', 'pe-b1-sub',
    'pe-b2-title', 'pe-b2-lead', 'pe-b2-quote', 'pe-b3-title', 'pe-b4-title', 'pe-b4-name', 'pe-b4-role', 'pe-b4-bio', 'pe-b4-badges', 'pe-b4-quote',
    'pe-b5-notice', 'pe-b5-arrow', 'pe-form-title', 'pe-form-guide'
  ].forEach(getEl);

  elMap['pe-admin-preview-banner'].hidden = true;
  elMap['pe-paid-confirm-modal'].hidden = true;
  elMap['pe-memo-acc-body'].hidden = true;
  elMap['pe-memo-written-badge'].hidden = true;
  getEl('exit-confirm-modal').hidden = true;
  getEl('flt-sheet-backdrop').hidden = true;
  getEl('ai-modal').hidden = true;
  elMap['btn-pe-mode-preview'].dataset.mode = 'preview';
  elMap['btn-pe-mode-edit'].dataset.mode = 'edit';
  elMap['pe-tab-select'].value = 'tab1_landing';
  ['pe-admin-title', 'pe-t1-desc', 'pe-t1-apply', 'pe-b1-tag', 'pe-b1-title', 'pe-b1-sub',
   'pe-b2-title', 'pe-b2-lead', 'pe-b2-quote', 'pe-b3-title', 'pe-b4-title', 'pe-b4-name', 'pe-b4-role', 'pe-b4-bio', 'pe-b4-badges', 'pe-b4-quote',
   'pe-b5-notice', 'pe-b5-arrow', 'pe-form-title', 'pe-form-guide'].forEach(id => { elMap[id]._inEditPane = true; });

  const lsMap = {};
  const ssMap = {};
  const proxyCalls = [];

  const doc = {
    readyState: 'complete',
    body: createMockElement('BODY', 'body'),
    documentElement: createMockElement('HTML', 'html'),
    activeElement: null,
    createElement: tag => createMockElement(tag),
    getElementById: id => getEl(id),
    querySelector(sel) {
      if (!sel) return null;
      const m = sel.match(/^#([A-Za-z0-9_-]+)$/);
      return m ? getEl(m[1]) : null;
    },
    querySelectorAll(sel) {
      if (sel === '#pe-mode-switch [data-mode]') return [elMap['btn-pe-mode-preview'], elMap['btn-pe-mode-edit']];
      return [];
    },
    addEventListener() {},
    removeEventListener() {}
  };

  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: () => 1,
    URL: global.URL,
    URLSearchParams: global.URLSearchParams,
    document: doc,
    localStorage: {
      getItem: k => (lsMap[k] !== undefined ? lsMap[k] : null),
      setItem: (k, v) => { lsMap[k] = String(v); },
      removeItem: k => { delete lsMap[k]; }
    },
    sessionStorage: {
      getItem: k => (ssMap[k] !== undefined ? ssMap[k] : null),
      setItem: (k, v) => { ssMap[k] = String(v); },
      removeItem: k => { delete ssMap[k]; }
    },
    history: { pushState() {}, replaceState() {} },
    location: {
      protocol: 'https:',
      origin: 'https://anoanong-bot.github.io',
      hostname: 'anoanong-bot.github.io',
      href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html',
      search: '',
      hash: ''
    },
    navigator: { userAgent: 'Mozilla/5.0 (iPhone)', clipboard: { writeText: async () => {} } },
    innerWidth: 375,
    innerHeight: 812,
    scrollTo() {},
    addEventListener() {},
    removeEventListener() {},
    fetch: async (url, opts) => {
      const bodyObj = opts && opts.body ? JSON.parse(opts.body) : {};
      proxyCalls.push({ url, body: bodyObj });
      if (typeof mockFetchHandler === 'function') {
        const resObj = await mockFetchHandler(bodyObj);
        return { ok: true, status: 200, json: async () => resObj, text: async () => JSON.stringify(resObj) };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true, campaigns: [] }), text: async () => '{"ok":true,"campaigns":[]}' };
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(manualSrc, sandbox);
  vm.runInContext(alimSrc, sandbox);
  vm.runInContext(presetsSrc, sandbox);
  vm.runInContext(ragSrc, sandbox);
  vm.runInContext(extractMainInlineScript(botHtml), sandbox);

  return { BOT: sandbox.window.BOT, ST: sandbox.window.BOT.state(), elMap, lsMap, proxyCalls };
}

async function run() {
  logs.push('=== V7.0 Admin Read-Only ?edit= Passthrough Verification Suite ===');

  // ──────────────────────────────────────────────────────────────────────────
  // [1] Regular Partner Blocked (FORBIDDEN) on Other Partner's Campaign
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[1] Regular Partner Access Control (FORBIDDEN)');
  const gas = createGasSandbox({ ADMIN_KAKAO_IDS: '99990002' });
  const sb = gas.sandbox;

  // Target Partner A (Starter, 1/2 used this month, 1 draft edit used -> 2 free remaining)
  gas.addControlRow({
    fileId: 'FILE_PARTNER_A',
    kakaoId: '10000001',
    realName: '김원장',
    phone: '01011112222',
    channelName: '청라미소치과',
    plan: 'Starter',
    personalTotalUsed: 1,
    personalMonthlyUsed: 1,
    draftEditCount: 1,
    settingConfirmed: false,
    settingStatus: '시안검토중',
    campaignTitle: '겨울 임플란트 정밀 상담'
  });

  // Regular Partner B (Starter)
  gas.addControlRow({
    fileId: 'FILE_PARTNER_B',
    kakaoId: '20000002',
    realName: '박대표',
    phone: '01033334444',
    channelName: '송도필라테스',
    plan: 'Starter',
    personalTotalUsed: 1,
    personalMonthlyUsed: 1,
    draftEditCount: 0,
    settingConfirmed: false,
    settingStatus: '시안검토중',
    campaignTitle: '봄맞이 체형교정 이벤트'
  });

  // Admin 1 via Sheet Plan = 'PRO(운영자)'
  gas.addControlRow({
    fileId: 'FILE_ADMIN_OWN',
    kakaoId: '99990001',
    realName: '고마워톡운영자',
    phone: '01099990001',
    channelName: '고마워톡본사',
    plan: 'PRO(운영자)',
    personalTotalUsed: 2,
    personalMonthlyUsed: 2,
    draftEditCount: 0,
    settingConfirmed: false,
    settingStatus: '시안검토중',
    campaignTitle: '본사 테스트 캠페인'
  });

  const tokPartnerB = sb.signUserToken_('20000002', '박대표', '01033334444', '박대표닉');
  const tokAdminSheet = sb.signUserToken_('99990001', '고마워톡운영자', '01099990001', '운영자닉');
  const tokAdminProp = sb.signUserToken_('99990002', '서브운영자', '01099990002', '서브운영자닉');

  const resRegularBlocked = sb.handleGetPartnerCampaign_({ userToken: tokPartnerB, fileId: 'FILE_PARTNER_A' });
  assert(resRegularBlocked.ok === false && resRegularBlocked.forbidden === true && resRegularBlocked.code === 'FORBIDDEN',
    'Regular partner calling ?edit= on another partner campaign is blocked with FORBIDDEN');

  // ──────────────────────────────────────────────────────────────────────────
  // [2] Admin Passthrough (Sheet PRO(운영자) & ScriptProperties ADMIN_KAKAO_IDS)
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[2] Admin Passthrough & Target Partner State Reproduction');
  const resAdminSheetPreview = sb.handleGetPartnerCampaign_({ userToken: tokAdminSheet, fileId: 'FILE_PARTNER_A' });
  assert(resAdminSheetPreview.ok === true, 'Sheet PRO(운영자) admin can load another partner campaign via ?edit=');
  assert(resAdminSheetPreview.adminPreview === true && resAdminSheetPreview.adminReadOnly === true,
    'Admin preview response includes adminPreview: true and adminReadOnly: true');
  assert(resAdminSheetPreview.tier === 'Starter' && resAdminSheetPreview.quota && resAdminSheetPreview.quota.limit === 2 && resAdminSheetPreview.quota.remaining === 1,
    'Admin preview reproduces target partner Starter tier and monthly quota (1 remaining / 2 limit), NOT admin PRO quota');
  assert(resAdminSheetPreview.draftRevisionCount === 1 && resAdminSheetPreview.freeRevisionRemaining === 2,
    'Admin preview reproduces target partner draftRevisionCount (1) and freeRevisionRemaining (2)');
  assert(resAdminSheetPreview.settingConfirmed === false && resAdminSheetPreview.status === '시안검토중',
    'Admin preview reproduces target partner settingConfirmed and status');
  assert(resAdminSheetPreview.ownerDisplay && resAdminSheetPreview.ownerDisplay.partnerName === '김원장' &&
    resAdminSheetPreview.ownerDisplay.channelName === '청라미소치과' && resAdminSheetPreview.ownerDisplay.tier === 'Starter',
    'Admin preview includes ownerDisplay { partnerName, channelName, tier }');

  const resAdminPropPreview = sb.handleGetPartnerCampaign_({ userToken: tokAdminProp, fileId: 'FILE_PARTNER_A' });
  assert(resAdminPropPreview.ok === true && resAdminPropPreview.adminPreview === true && resAdminPropPreview.adminReadOnly === true,
    'ADMIN_KAKAO_IDS ScriptProperty admin can also load another partner campaign in adminPreview mode');
  assert(resAdminPropPreview.user && resAdminPropPreview.user.tier === 'OPERATOR' && resAdminPropPreview.user.isAdmin === true,
    'ADMIN_KAKAO_IDS admin gets OPERATOR tier benefits');

  // Check PRO(운영자) & ADMIN & 운영자 normalize to OPERATOR + Magnifier parity
  assert(sb.normalizeTier_('PRO(운영자)') === 'OPERATOR' && sb.normalizeTier_('ADMIN') === 'OPERATOR' &&
    sb.normalizeTier_('운영자') === 'OPERATOR' && sb.normalizeTier_('PRO/ADMIN') === 'OPERATOR' && sb.normalizeTier_('MASTER') === 'OPERATOR',
    'Backend normalizeTier_ resolves OPERATOR tier for PRO(운영자), ADMIN, 운영자, PRO/ADMIN, MASTER');
  assert(sb.magNormalizeTier_('PRO(운영자)') === 'OPERATOR' && sb.magNormalizeTier_('ADMIN') === 'OPERATOR' && sb.magNormalizeTier_('운영자') === 'OPERATOR',
    'Magnifier magNormalizeTier_ resolves OPERATOR tier for admin labels');
  assert(sb.formatPlanDisplay_('OPERATOR', 'PRO(운영자)') === '운영자' && sb.magFormatPlan_('OPERATOR', 'PRO(운영자)') === '운영자',
    'formatPlanDisplay_ and magFormatPlan_ normalize PRO(운영자) to 운영자 on sheet serialization');

  // ──────────────────────────────────────────────────────────────────────────
  // [3] Owner First: Admin Opening Own Campaign -> adminPreview: false & Normal Write Allowed
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[3] Owner First (Admin Own Campaign -> Normal Edit & Submit)');
  const resAdminOwn = sb.handleGetPartnerCampaign_({ userToken: tokAdminSheet, fileId: 'FILE_ADMIN_OWN' });
  assert(resAdminOwn.ok === true && resAdminOwn.adminPreview === false && resAdminOwn.adminReadOnly === false,
    'Admin opening own campaign returns adminPreview: false and adminReadOnly: false');
  assert(resAdminOwn.tier === 'OPERATOR' && resAdminOwn.quota && resAdminOwn.quota.isUnlimited === true && resAdminOwn.quota.limit === 9999,
    'Admin own campaign gets OPERATOR unlimited quota (9999)');

  const resAdminOwnSubmit = sb.handleSubmitPartnerRevision_({
    userToken: tokAdminSheet,
    fileId: 'FILE_ADMIN_OWN',
    patch: { tab1_landing: { admin_title: '본사 테스트 수정제목' } },
    partnerRevisionMemo: '본인 캠페인 정상 수정 테스트'
  });
  assert(resAdminOwnSubmit.ok === true && resAdminOwnSubmit.draftEditCount === 1,
    'Admin submitting revision on own campaign succeeds normally (draftEditCount -> 1)');

  // ──────────────────────────────────────────────────────────────────────────
  // [4] Backend Write Guard: Non-Owner Admin Blocked Without Sheet/Drive Mutation
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[4] Backend Write Guard (ADMIN_READONLY_PREVIEW)');
  const driveWritesBefore = gas.driveWrites.length;
  const sheetWritesBefore = gas.sheetWrites.length;
  const partnerARowBefore = JSON.stringify(gas.sheetData['고마워톡_통합관제탑'].find(r => String(r[12] || '').includes('FILE_PARTNER_A')));

  const resAdminRevBlocked = sb.handleSubmitPartnerRevision_({
    userToken: tokAdminSheet,
    fileId: 'FILE_PARTNER_A',
    patch: { tab1_landing: { admin_title: '운영자 임의 수정 시도' } },
    partnerRevisionMemo: '차단되어야 함'
  });
  assert(resAdminRevBlocked.ok === false && resAdminRevBlocked.code === 'ADMIN_READONLY_PREVIEW' &&
    resAdminRevBlocked.message === '운영자 읽기·체험 모드에서는 제출이나 횟수 차감이 실행되지 않습니다.',
    'handleSubmitPartnerRevision_ blocks non-owner admin with ADMIN_READONLY_PREVIEW');

  const resAdminSettingBlocked = sb.handleRequestAdminSetting_({
    userToken: tokAdminSheet,
    fileId: 'FILE_PARTNER_A',
    partnerMemo: '세팅 요청 차단 테스트'
  });
  assert(resAdminSettingBlocked.ok === false && resAdminSettingBlocked.code === 'ADMIN_READONLY_PREVIEW' &&
    resAdminSettingBlocked.message === '운영자 읽기·체험 모드에서는 제출이나 횟수 차감이 실행되지 않습니다.',
    'handleRequestAdminSetting_ blocks non-owner admin with ADMIN_READONLY_PREVIEW');

  const resAdminCloneBlocked = sb.handleClonePartnerCampaign_({
    userToken: tokAdminProp,
    sourceFileId: 'FILE_PARTNER_A'
  });
  assert(resAdminCloneBlocked.ok === false && resAdminCloneBlocked.code === 'ADMIN_READONLY_PREVIEW',
    'handleClonePartnerCampaign_ blocks non-owner admin with ADMIN_READONLY_PREVIEW');

  const partnerARowAfter = JSON.stringify(gas.sheetData['고마워톡_통합관제탑'].find(r => String(r[12] || '').includes('FILE_PARTNER_A')));
  assert(gas.driveWrites.length === driveWritesBefore && gas.sheetWrites.length === sheetWritesBefore && partnerARowBefore === partnerARowAfter,
    'Zero Drive writes, zero Sheet writes, and zero quota/count mutations after blocked admin submit attempts');

  // ──────────────────────────────────────────────────────────────────────────
  // [5] Frontend Admin Read-Only Preview UI, Cache Isolation & Modal Guard
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[5] Frontend Admin Preview UI, Cache Isolation & Modal Guard');
  const h = createBotHarness(async body => {
    if (body.action === 'get_partner_campaign' && body.fileId === 'FILE_PARTNER_A') {
      return resAdminSheetPreview;
    }
    if (body.action === 'get_partner_campaign' && body.fileId === 'FILE_ADMIN_OWN') {
      return resAdminOwn;
    }
    return { ok: true, campaigns: [] };
  });

  // Pre-seed admin auth state and localStorage cache
  const adminCacheSnapshot = JSON.stringify({
    userToken: tokAdminSheet,
    user: { kakao_user_id: '99990001', name: '고마워톡운영자', channelName: '고마워톡본사' },
    quota: { tier: 'Pro', limit: 10, used: 2, remaining: 8, allowed: true }
  });
  h.lsMap['gmt_persistent_auth_v53'] = adminCacheSnapshot;
  h.ST.userToken = tokAdminSheet;
  h.ST.user = { kakao_user_id: '99990001', name: '고마워톡운영자', channelName: '고마워톡본사' };
  h.ST.quota = { tier: 'Pro', limit: 10, used: 2, remaining: 8, allowed: true };

  // Load Partner A campaign as Admin
  const loadRes = await h.BOT.openPartnerSelfEditorByFileId('FILE_PARTNER_A', { entrySource: 'direct' });
  assert(loadRes && loadRes.ok === true && h.ST.selfEdit.adminPreview === true,
    'Frontend enters adminPreview: true when loading another partner campaign');

  // Banner checks & placement above #pe-top-control-bar
  const bannerEl = h.elMap['pe-admin-preview-banner'];
  assert(bannerEl.hidden === false &&
    bannerEl.textContent === '운영자 읽기·체험 모드 · 청라미소치과 화면 (제출·차감 잠금)',
    'Slim top banner #pe-admin-preview-banner displays exact admin preview text');
  const idxBanner = botHtml.indexOf('id="pe-admin-preview-banner"');
  const idxTopBar = botHtml.indexOf('id="pe-top-control-bar"');
  assert(idxBanner > 0 && idxTopBar > idxBanner,
    '#pe-admin-preview-banner is placed above #pe-top-control-bar so sticky scroll offset math stays untouched');

  // Cache & global admin profile isolation check
  assert(h.lsMap['gmt_persistent_auth_v53'] === adminCacheSnapshot,
    'Admin localStorage auth cache is completely untouched after loading target partner campaign');
  assert(h.ST.quota.tier === 'Pro' && h.ST.quota.remaining === 8 && h.ST.user.channelName === '고마워톡본사',
    'Admin global ST.quota (Pro, 8 remaining) and ST.user.channelName are NOT overwritten by target partner Starter state');

  // Interactive experience: Pin-Edit toggle + editing updates Smart CTA
  assert(h.elMap['btn-pe-smart-cta'].textContent === '이대로 세팅 요청' || h.elMap['btn-pe-smart-cta'].textContent === '이대로 세팅 요청하기',
    'Initial Smart CTA matches target partner unedited draft state (이대로 세팅 요청하기)');
  h.BOT.setPartnerInlineEditSkin(true);
  assert(h.BOT.PE_INLINE_STATE.enabled === true, 'Admin can freely toggle Inline Edit Skin for inspection');
  h.BOT.setPartnerInlineEditSkin(false);
  h.BOT.recordPinEditChange('landing.admin_title', '운영자 체험 수정 입력', { label: '썸네일 제목', kind: 'text' });
  assert(h.elMap['btn-pe-smart-cta'].textContent === '수정 반영 요청 (1개)',
    'Pin edit in admin preview updates Smart CTA to [수정 반영 요청 (1개)] without (1회 차감)');

  // Clicking Smart CTA opens confirm modal with read-only lock notice, and clicking submit blocks with 0 network calls
  const netCallsBeforeClick = h.proxyCalls.length;
  const ctaClickRes = h.BOT.handlePartnerSmartCtaClick();
  assert(ctaClickRes && ctaClickRes.modalOpened === true &&
    h.elMap['pe-submit-confirm-modal'].hidden === false &&
    h.elMap['pe-confirm-policy-box'].textContent.includes('운영자 읽기·체험 모드'),
    'Clicking #btn-pe-smart-cta in adminPreview opens confirm modal with read-only lock notice');
  const submitBlockedRes = await h.BOT.executePartnerRevisionSubmit();
  assert(submitBlockedRes && submitBlockedRes.blocked === 'ADMIN_READONLY_PREVIEW' && submitBlockedRes.modalOpened === true,
    'Attempting submit in adminPreview mode is blocked locally with ADMIN_READONLY_PREVIEW');
  assert(h.proxyCalls.length === netCallsBeforeClick,
    'Zero network calls sent when attempting submit in adminPreview mode');
  assert(h.elMap['pe-paid-confirm-modal'].hidden === false &&
    h.elMap['pe-modal-title'].textContent === '운영자 읽기·체험 전용 모드' &&
    h.elMap['pe-modal-desc'].textContent.includes('PC 조종석에서 반영해 주세요') &&
    h.elMap['btn-pe-modal-cancel'].hidden === true &&
    h.elMap['btn-pe-modal-confirm'].textContent === '확인',
    'Read-only notice modal displays exact title, body, and single [확인] button');

  // Dismissing modal sends 0 network calls
  h.elMap['btn-pe-modal-confirm'].click();
  assert(h.elMap['pe-paid-confirm-modal'].hidden === true && h.proxyCalls.length === netCallsBeforeClick,
    'Clicking [확인] closes modal with 0 network calls');

  // Clicking header back returns cleanly to #stage-welcome without dirty warning modal
  h.elMap['btn-header-back'].click();
  assert(h.ST.stage === 'welcome' && h.ST.selfEdit.adminPreview === false && bannerEl.hidden === true && h.elMap['pe-paid-confirm-modal'].hidden === true,
    'Clicking ← 처음으로 in adminPreview resets state, hides banner, and returns to #stage-welcome without dirty confirm modal');

  // Loading Admin's OWN campaign keeps banner hidden
  await h.BOT.openPartnerSelfEditorByFileId('FILE_ADMIN_OWN', { entrySource: 'direct' });
  assert(h.ST.selfEdit.adminPreview === false && bannerEl.hidden === true,
    'Loading own campaign (adminPreview: false) keeps #pe-admin-preview-banner completely hidden');

  // ──────────────────────────────────────────────────────────────────────────
  // [6] Hygiene, V7.0 Badge & Security Checks
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[6] Hygiene (.gs 0 backticks), Forbidden Words, API Key & V7.0 Badge Checks');
  assert(!backendSrc.includes('`'), 'Backend_Proxy.gs has 0 backticks');
  assert(!magnifierSrc.includes('`'), 'Sheet_ControlTower_Magnifier.gs has 0 backticks');
  const bannedRe = new RegExp('\\uB274\\uC2A4\\uB808\\uD130', 'gi');
  assert(!bannedRe.test(backendSrc) && !bannedRe.test(magnifierSrc) && !bannedRe.test(botHtml) && !bannedRe.test(lbHtml),
    'Zero forbidden words across Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, InterviewBot.html, LandingBuilder.html');
  assert(!/AIza[0-9A-Za-z\-_]{30,}/.test(botHtml), 'Zero hardcoded Gemini API keys in public InterviewBot.html');
  assert(lbHtml.includes('고마워톡 조종석 <small>V10.4</small>') &&
    lbHtml.includes('🚀 V10.4 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링'),
    'LandingBuilder.html cockpit version badge and secondary hint updated to V8.4');

  // Syntax check on Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, InterviewBot.html inline script
  try {
    new vm.Script(backendSrc);
    new vm.Script(magnifierSrc);
    new vm.Script(extractMainInlineScript(botHtml));
    assert(true, 'V8 syntax compilation passed for Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, InterviewBot.html');
  } catch (synErr) {
    assert(false, 'V8 syntax compilation failed: ' + synErr.message);
  }

  console.log(logs.join('\n'));
  console.log(`\n=== V7.0 SUMMARY: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exit(1);
}

run().catch(err => {
  console.error('V7.0 TEST CRASH:', err);
  process.exit(1);
});
