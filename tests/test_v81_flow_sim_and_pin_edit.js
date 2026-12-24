/**
 * 고마워톡 V8.1 원클릭 고객 여정 시뮬레이터 & 플로우식 핀 수정(Pin-to-Edit) 전수 검증 스위트
 *
 * 검증 항목:
 *  [0] 정적 무결성 (.gs 백틱 0건, 금지어 0건, 공개 파일 API 키 0건, 기본 모델 gemini-3.8-flash, V8.1 배지, V8 구문 검사)
 *  [1] 과제 1: 작업 이력 바 1줄 접이식 아코디언 · (13건) 미노출 · 동일 인물(김정은) 마스터/관리자 역할 일관 매핑 (GAS/돋보기/프론트)
 *  [2] 과제 2: #pe-mode-switch 폐지 & 4단계 실제 고마워톡 고객 관통 시뮬레이션
 *      - ① 고객 유입 (카톡/SNS/QR 3탭 + 순수 클라이언트 SVG QR + 시안 체험용 배지)
 *      - ② 신청페이지 실물 미러 + 데모 카카오 1초 로그인 바텀시트
 *      - ③ 순정 신청폼 모달(취소/제출하기 + 0문항 1초 접수 분기) + '이대로 신청 할까요?' 확인 팝업
 *      - ④ 메시지 시리즈(신청직후·간격발송·날짜발송 자동/수동 + Smart Pause + 맞춤 분기 + 캐로셀 + 미친추 구제)
 *  [3] 과제 3: 플로우식 Pin-to-Edit · iframe postMessage · 4단 배지 3중 동기화 · 번호 칩 생성/개별 원복(재정렬) ·
 *      하단 버튼 (1회 차감) 미노출 · 최종 확인 팝업 내 차감 고지 & submit_partner_revision 왕복 · V7.0 운영자 읽기 전용 잠금
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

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

/* ═══════════════ 1. GAS Sandbox (Backend_Proxy.gs + Sheet_ControlTower_Magnifier.gs) ═══════════════ */
function createGasSandbox(sheetInitMap, driveFilesInit) {
  const sheetData = {};
  Object.keys(sheetInitMap || {}).forEach(n => {
    sheetData[n] = sheetInitMap[n].map(r => r.slice());
  });
  const driveFiles = {};
  Object.keys(driveFilesInit || {}).forEach(fid => {
    driveFiles[fid] = { id: fid, content: String(driveFilesInit[fid] || '{}') };
  });
  const props = {
    USER_TOKEN_SECRET: 'V81_TEST_SECRET',
    PARTNER_WEB_BASE_URL: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/'
  };

  function makeSheet(name) {
    return {
      getName: () => name,
      getParent: () => ss,
      getLastRow: () => (sheetData[name] || []).length,
      getLastColumn: () => {
        const rows = sheetData[name] || [];
        return rows.reduce((m, r) => Math.max(m, r.length), 13);
      },
      getMaxRows: () => Math.max(100, (sheetData[name] || []).length + 20),
      getMaxColumns: () => 20,
      getRange(r, c, nr, nc) {
        const rows = nr || 1;
        const cols = nc || 1;
        return {
          getValues() {
            const arr = sheetData[name] || [];
            const out = [];
            for (let i = 0; i < rows; i++) {
              const row = arr[r - 1 + i] || [];
              const slice = [];
              for (let j = 0; j < cols; j++) slice.push(row[c - 1 + j] !== undefined ? row[c - 1 + j] : '');
              out.push(slice);
            }
            return out;
          },
          getValue() {
            const arr = sheetData[name] || [];
            return (arr[r - 1] && arr[r - 1][c - 1] !== undefined) ? arr[r - 1][c - 1] : '';
          },
          setValues(vals) {
            if (!sheetData[name]) sheetData[name] = [];
            for (let i = 0; i < vals.length; i++) {
              const idx = r - 1 + i;
              if (!sheetData[name][idx]) sheetData[name][idx] = [];
              for (let j = 0; j < vals[i].length; j++) {
                sheetData[name][idx][c - 1 + j] = vals[i][j];
              }
            }
            return this;
          },
          setValue(v) {
            if (!sheetData[name]) sheetData[name] = [];
            if (!sheetData[name][r - 1]) sheetData[name][r - 1] = [];
            sheetData[name][r - 1][c - 1] = v;
            return this;
          },
          setDataValidation() { return this; },
          getDataValidation() { return null; },
          setBackground() { return this; },
          setFontColor() { return this; },
          setFontWeight() { return this; },
          setWrap() { return this; },
          setVerticalAlignment() { return this; },
          setHorizontalAlignment() { return this; },
          setNumberFormat() { return this; },
          clearContent() { return this; }
        };
      },
      setRowHeight() {},
      setRowHeights() {},
      setColumnWidth() {},
      setFrozenRows() {},
      insertRowBefore() {},
      deleteRow(r) { if (sheetData[name]) sheetData[name].splice(r - 1, 1); },
      getConditionalFormatRules: () => [],
      setConditionalFormatRules() {}
    };
  }
  const ss = {
    getSheetByName(n) { return sheetData[n] ? makeSheet(n) : null; },
    insertSheet(n) { sheetData[n] = []; return makeSheet(n); }
  };

  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, parseInt, parseFloat, isNaN,
    encodeURIComponent, decodeURIComponent,
    Logger: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = String(v); } }) },
    SpreadsheetApp: {
      openById: () => ss,
      getActiveSpreadsheet: () => ss,
      newDataValidation: () => ({ requireValueInList() { return this; }, setAllowInvalid() { return this; }, build() { return {}; } }),
      newConditionalFormatRule: () => ({ whenTextEqualTo() { return this; }, setBackground() { return this; }, setFontColor() { return this; }, setBold() { return this; }, setRanges() { return this; }, build() { return {}; } })
    },
    DriveApp: {
      getFileById(fid) {
        if (!driveFiles[fid]) throw new Error('NOT_FOUND: ' + fid);
        return {
          getId: () => fid,
          getName: () => fid + '.json',
          getDateCreated: () => new Date('2026-12-24T01:00:00Z'),
          getBlob: () => ({ getDataAsString: () => driveFiles[fid].content }),
          setContent(c) { driveFiles[fid].content = String(c); }
        };
      },
      getFolderById: () => ({ getFiles: () => ({ hasNext: () => false }) })
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
    Utilities: {
      formatDate(d, _tz, fmt) {
        const dt = (d instanceof Date) ? d : new Date(d);
        const kst = new Date(dt.getTime() + 9 * 3600 * 1000);
        const Y = kst.getUTCFullYear();
        const M = String(kst.getUTCMonth() + 1).padStart(2, '0');
        const D = String(kst.getUTCDate()).padStart(2, '0');
        const h = String(kst.getUTCHours()).padStart(2, '0');
        const m = String(kst.getUTCMinutes()).padStart(2, '0');
        if (fmt === 'yyyy-MM') return Y + '-' + M;
        if (fmt === 'yyyy-MM-dd HH:mm') return Y + '-' + M + '-' + D + ' ' + h + ':' + m;
        return Y + '-' + M + '-' + D;
      },
      computeHmacSha256Signature(str, key) {
        const crypto = require('crypto');
        return Array.from(crypto.createHmac('sha256', key).update(str).digest());
      },
      base64EncodeWebSafe(bytes) {
        const buf = Buffer.isBuffer(bytes) ? bytes : (typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : Buffer.from(bytes));
        return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      },
      base64DecodeWebSafe(str) {
        const pad = str.replace(/-/g, '+').replace(/_/g, '/');
        return Array.from(Buffer.from(pad, 'base64'));
      },
      newBlob(bytes) { return { getDataAsString: () => Buffer.from(bytes).toString('utf8') }; }
    },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => '{"ok":true}' }) },
    HtmlService: { createHtmlOutput: h => ({ setWidth() { return this; }, setHeight() { return this; }, getContent: () => h }) }
  };

  vm.createContext(sandbox);
  vm.runInContext(readUtf8('Backend_Proxy.gs'), sandbox, { filename: 'Backend_Proxy.gs' });
  vm.runInContext(readUtf8('Sheet_ControlTower_Magnifier.gs'), sandbox, { filename: 'Sheet_ControlTower_Magnifier.gs' });
  sandbox.getControlSpreadsheet_ = () => ss;
  sandbox.getOrInitControlSheet_ = () => ss.getSheetByName('고마워톡_통합관제탑');
  return { sandbox, sheetData, driveFiles, ss };
}

/* ═══════════════ 2. Mini DOM Factory & InterviewBot / LandingBuilder Sandboxes ═══════════════ */
function createMiniDom() {
  const elMap = {};
  function makeEl(tag, id) {
    const attrs = {};
    const cls = new Set();
    const listeners = {};
    const el = {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: id || '',
      hidden: false,
      disabled: false,
      value: '',
      textContent: '',
      _innerHTML: '',
      children: [],
      style: { setProperty(k, v) { this[k] = String(v); }, removeProperty(k) { delete this[k]; } },
      dataset: {},
      scrollTop: 0,
      scrollHeight: 2000,
      clientHeight: 640,
      clientWidth: 375,
      offsetWidth: 375,
      offsetHeight: 400,
      contentWindow: null,
      get innerHTML() { return this._innerHTML; },
      set innerHTML(v) { this._innerHTML = String(v || ''); },
      classList: {
        add(...cs) { cs.forEach(c => c && cls.add(c)); },
        remove(...cs) { cs.forEach(c => cls.delete(c)); },
        toggle(c, f) { if (f === undefined) { if (cls.has(c)) { cls.delete(c); return false; } cls.add(c); return true; } if (f) cls.add(c); else cls.delete(c); return !!f; },
        contains(c) { return cls.has(c); }
      },
      setAttribute(k, v) {
        attrs[k] = String(v);
        if (k.startsWith('data-')) {
          const dk = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
          this.dataset[dk] = String(v);
        }
      },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
      removeAttribute(k) { delete attrs[k]; },
      hasAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k); },
      addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
      removeEventListener(ev, fn) { if (listeners[ev]) listeners[ev] = listeners[ev].filter(f => f !== fn); },
      dispatchEvent(ev) {
        const e = typeof ev === 'string' ? { type: ev, target: this } : Object.assign({ target: this }, ev);
        (listeners[e.type] || []).forEach(fn => fn(e));
      },
      click() {
        if (typeof this.onclick === 'function') this.onclick({ target: this, preventDefault() {}, stopPropagation() {} });
        this.dispatchEvent({ type: 'click', target: this, preventDefault() {}, stopPropagation() {} });
      },
      appendChild(c) { this.children.push(c); return c; },
      remove() {},
      focus() {},
      scrollTo(a, b) { this.scrollTop = (typeof a === 'object' && a) ? (a.top || 0) : (Number(b) || 0); },
      querySelector(sel) { return doc.querySelector(sel); },
      querySelectorAll(sel) { return doc.querySelectorAll(sel); },
      closest(sel) {
        if (sel === '#' + this.id) return this;
        return null;
      },
      cloneNode() { return { querySelectorAll: () => [], textContent: this.textContent }; },
      getContext() {
        const g = { addColorStop() {} };
        return {
          fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, font: '', textAlign: '', textBaseline: '',
          createLinearGradient() { return g; }, createRadialGradient() { return g; },
          fillRect() {}, strokeRect() {}, clearRect() {}, beginPath() {}, closePath() {},
          arc() {}, ellipse() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {},
          fill() {}, stroke() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
          fillText() {}, measureText: () => ({ width: 80 }), drawImage() {}, roundRect() {}
        };
      },
      toDataURL() { return 'data:image/png;base64,iVBORw0KGgo='; },
      getBoundingClientRect() { return { top: 0, left: 0, right: this.offsetWidth, bottom: this.offsetHeight, width: this.offsetWidth, height: this.offsetHeight }; }
    };
    if (id) elMap[id] = el;
    return el;
  }

  const docListeners = {};
  const doc = {
    readyState: 'complete',
    documentElement: makeEl('HTML'),
    body: makeEl('BODY'),
    scrollingElement: null,
    getElementById(id) { return elMap[id] || null; },
    querySelector(sel) {
      if (!sel) return null;
      const mId = sel.match(/^#([A-Za-z0-9_-]+)$/);
      if (mId) return elMap[mId[1]] || makeEl('DIV', mId[1]);
      return null;
    },
    querySelectorAll() { return []; },
    createElement(tag) { return makeEl(tag); },
    addEventListener(ev, fn) { (docListeners[ev] = docListeners[ev] || []).push(fn); },
    dispatchDocEvent(ev) { (docListeners[ev.type] || []).forEach(fn => fn(ev)); }
  };
  doc.scrollingElement = doc.documentElement;
  return { elMap, makeEl, doc };
}

function loadInterviewBotV81Sandbox(proxyHandler) {
  const { elMap, makeEl, doc } = createMiniDom();
  const ids = [
    'mobile-shell', 'kgm-chat-header', 'btn-header-back', 'hdr-unified-title', 'hdr-process-nav', 'hdr-bottom-gauge',
    'auth-gate', 'consult-app', 'quota-blocked-gate', 'stage-viewport', 'stage-welcome', 'stage-hub', 'stage-self-edit',
    'flt-launcher', 'pe-forbidden-wrap', 'pe-editor-body', 'pe-admin-preview-banner', 'pe-team-actor-bar',
    'pe-top-control-bar', 'pe-tab-select-wrap', 'pe-tab-select', 'pe-opt-step3-form', 'btn-pe-sim-reset', 'pe-pin-guide-bar', 'btn-pe-pin-guide-done',
    'pe-step-inflow', 'pe-inflow-channel-chips', 'pe-inflow-stage',
    'pe-preview-tab1', 'pe-mirror-wrap', 'pe-mirror-loading', 'pe-mirror-loading-label', 'pe-mirror-loading-pct', 'pe-mirror-loading-bar', 'pe-mirror-loading-fill', 'pe-landing-mirror-iframe',
    'pe-gmt-preview-bar-wrap', 'pe-gmt-phone-chin', 'pe-gmt-info-drawer', 'pe-gmt-drawer-title', 'pe-gmt-drawer-meta', 'btn-pe-gmt-drawer-close', 'pe-gmt-preview-bar', 'btn-pe-gmt-info-toggle', 'pe-gmt-toggle-icon', 'btn-pe-gmt-cta-preview', 'pe-gmt-cta-label',
    'pe-step-form', 'pe-step-series',
    'pe-edit-tab1', 'pe-sec-landing', 'pe-edit-tab2', 'pe-sec-form', 'pe-edit-tab3', 'pe-sec-alim-tab3', 'pe-edit-tab4', 'pe-sec-alim-tab4', 'pe-edit-tab5', 'pe-sec-alim-tab5',
    'pe-memo-accordion', 'btn-pe-memo-toggle', 'pe-memo-written-badge', 'pe-memo-acc-body', 'pe-additional-memo', 'pe-photo-file-input',
    'pe-edit-chip-tray', 'pe-bottom-action-bar', 'pe-sticky-footer', 'btn-pe-pin-toggle', 'btn-pe-smart-cta',
    'pe-kakao-login-sheet', 'btn-pe-kakao-login-close', 'btn-pe-kakao-login-continue',
    'pe-apply-confirm-popup', 'pe-apply-confirm-title', 'pe-apply-confirm-desc', 'pe-apply-confirm-sub', 'btn-pe-apply-confirm-x', 'btn-pe-apply-confirm-cancel', 'btn-pe-apply-confirm-ok',
    'pe-pin-editor-sheet', 'pe-pin-sheet-title', 'btn-pe-pin-sheet-close', 'pe-pin-sheet-text-wrap', 'pe-pin-text-input', 'pe-pin-char-hint', 'pe-pin-sheet-photo-wrap', 'pe-pin-photo-preview', 'btn-pe-pin-pick-photo', 'btn-pe-pin-sheet-cancel', 'btn-pe-pin-sheet-apply',
    'pe-submit-confirm-modal', 'pe-confirm-edit-list', 'pe-confirm-memo-input', 'pe-confirm-policy-box', 'btn-pe-confirm-cancel', 'btn-pe-confirm-submit',
    'pe-prospect-start-modal', 'pe-prospect-cta-wrap', 'pe-prospect-plan-starter', 'pe-prospect-plan-pro', 'pe-prospect-memo', 'btn-pe-prospect-cancel', 'btn-pe-prospect-start',
    'pe-paid-confirm-modal', 'pe-modal-title', 'pe-modal-desc', 'btn-pe-modal-cancel', 'btn-pe-modal-confirm',
    'pe-admin-title', 'pe-t1-desc', 'pe-t1-apply', 'pe-b1-tag', 'pe-b1-title', 'pe-b1-sub',
    'pe-b2-title', 'pe-b2-lead', 'pe-b2-quote', 'pe-b3-title', 'pe-b4-title', 'pe-b4-name', 'pe-b4-role', 'pe-b4-bio', 'pe-b4-badges', 'pe-b4-quote', 'pe-b5-notice', 'pe-b5-arrow',
    'pe-form-title', 'pe-form-guide',
    'hub-card-list', 'hub-past-wrap', 'hub-past-list', 'btn-hub-toggle-past', 'hub-team-pill', 'hub-quota-pill', 'btn-hub-new-campaign'
  ];
  ids.forEach(id => makeEl('DIV', id));
  ['pe-kakao-login-sheet', 'pe-apply-confirm-popup', 'pe-pin-editor-sheet', 'pe-submit-confirm-modal', 'pe-prospect-start-modal', 'pe-paid-confirm-modal', 'pe-pin-guide-bar', 'pe-edit-chip-tray', 'pe-team-actor-bar'].forEach(id => { elMap[id].hidden = true; });

  const iframePosted = [];
  elMap['pe-landing-mirror-iframe'].contentWindow = {
    postMessage(msg, targetOrigin) { iframePosted.push({ msg, targetOrigin }); }
  };

  const msgListeners = [];
  const ls = {};
  const ss = {};
  const proxyCalls = [];
  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Promise, parseInt, parseFloat, isNaN,
    encodeURIComponent, decodeURIComponent, setTimeout, clearTimeout, setInterval, clearInterval, URLSearchParams,
    navigator: { userAgent: 'Mozilla/5.0', clipboard: { writeText: async () => {} } },
    location: { protocol: 'https:', origin: 'https://anoanong-bot.github.io', hostname: 'anoanong-bot.github.io', pathname: '/gomawartalk-ai-builder/InterviewBot.html', search: '?edit=FILE_V81', href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html?edit=FILE_V81' },
    localStorage: { getItem: k => ls[k] || null, setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } },
    sessionStorage: { getItem: k => ss[k] || null, setItem: (k, v) => { ss[k] = String(v); }, removeItem: k => { delete ss[k]; } },
    document: doc,
    innerWidth: 375,
    innerHeight: 640,
    history: { pushState() {}, replaceState() {} },
    addEventListener(ev, fn) { if (ev === 'message') msgListeners.push(fn); },
    fetch: async (_url, init) => {
      const body = init && init.body ? JSON.parse(init.body) : {};
      proxyCalls.push(body);
      const out = proxyHandler ? await proxyHandler(body) : { ok: true };
      return { ok: true, status: 200, text: async () => JSON.stringify(out), json: async () => out };
    }
  };
  sandbox.window = sandbox;

  const botHtml = readUtf8('InterviewBot.html');
  const scriptMatches = botHtml.replace(/<!--[\s\S]*?-->/g, '').match(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi);
  const mainScript = scriptMatches[scriptMatches.length - 1].replace(/^<script[^>]*>|<\/script>$/gi, '');
  vm.createContext(sandbox);
  vm.runInContext(readUtf8('data/GomawartalkManual.js'), sandbox);
  vm.runInContext(readUtf8('data/AlimtalkTemplates.js'), sandbox);
  vm.runInContext(readUtf8('engines/RagInterviewEngine.js'), sandbox);
  vm.runInContext(mainScript, sandbox, { filename: 'InterviewBot.js' });

  return {
    BOT: sandbox.window.BOT,
    ST: sandbox.window.BOT.state(),
    PartnerEdit: sandbox.window.GomawarPartnerEdit,
    elMap,
    iframePosted,
    proxyCalls,
    dispatchMessage(origin, data) { msgListeners.forEach(fn => fn({ origin, data })); }
  };
}

function loadLandingBuilderEmbedV81Sandbox() {
  const { elMap, makeEl, doc } = createMiniDom();
  const ids = [
    'nav', 'side', 'tabbar', 'main', 'ws-admin', 'tab1', 'thumb-frame-wrap', 'thumb',
    't-head', 't-visual-wrap', 't-visual-img', 't-poster-feather', 't-logo-pad', 't-logo', 't-text-logo',
    'thumb-must-badge', 'thumb-placeholder-overlay', 'pe-kk-chat', 'pe-kk-meta', 'pe-kk-title', 'pe-kk-desc',
    'gmt-click-bridge', 'gmt-phone-frame', 'gmt-phone-statusbar', 'pe-app-header', 'pe-app-logo', 'pe-app-brand',
    'lz', 'lc', 'f-title', 'f-desc', 'f-apply', 'f-cancel', 'c-primary', 'c-secondary', 'sel-design-theme'
  ];
  ids.forEach(id => makeEl('DIV', id));
  const postedToParent = [];
  const msgListeners = [];
  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, parseInt, parseFloat, isNaN,
    encodeURIComponent, decodeURIComponent, setTimeout, clearTimeout,
    location: { protocol: 'https:', origin: 'https://anoanong-bot.github.io', hostname: 'anoanong-bot.github.io', search: '?embed=partner_preview', hash: '' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: doc,
    innerWidth: 375,
    innerHeight: 640,
    parent: { postMessage(msg, targetOrigin) { postedToParent.push({ msg, targetOrigin }); } },
    addEventListener(ev, fn) { if (ev === 'message') msgListeners.push(fn); }
  };
  sandbox.window = sandbox;
  const lbHtml = readUtf8('LandingBuilder.html');
  const scriptMatches = lbHtml.replace(/<!--[\s\S]*?-->/g, '').match(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi);
  const mainScript = scriptMatches[scriptMatches.length - 1].replace(/^<script[^>]*>|<\/script>$/gi, '');
  vm.createContext(sandbox);
  vm.runInContext(readUtf8('data/GomawartalkManual.js'), sandbox);
  vm.runInContext(readUtf8('data/AlimtalkTemplates.js'), sandbox);
  vm.runInContext(readUtf8('engines/RagInterviewEngine.js'), sandbox);
  vm.runInContext(mainScript, sandbox, { filename: 'LandingBuilder.js' });
  return {
    LB: sandbox.window.LB,
    elMap,
    doc,
    postedToParent,
    dispatchMessage(origin, data) { msgListeners.forEach(fn => fn({ origin, data })); }
  };
}

function buildSampleCampaign(withQuestions) {
  return {
    meta: { brand_name: '브랜딩포유', landing_style: 'authority_expert', design_theme: 'soft_card', primary_color: '#1E3A8A' },
    partner_info: { channel_name: '브랜딩포유', owner_name: '김정은' },
    tab1_basic_settings: {
      channel_name: '브랜딩포유',
      title_30chars: '브랜딩포유 무료 진단 신청',
      description: '1:1 맞춤 브랜드 진단 리포트를 카톡으로 바로 받아보세요.',
      apply_btn_text: '무료 브랜드 진단 신청하기',
      thumbnail_500x280: { badge: '무료 진단', headline: '대표님 브랜드,\n지금 점검하세요', subtext: '3분 진단 리포트 즉시 발송' }
    },
    tab1_landing: {
      admin_title: '브랜딩포유 무료 진단 신청',
      section4_trust: {
        profile: {
          name: '김정은 대표',
          role: '대표',
          badges: ['모두의창업 특강 강사', '12년 브랜드 디렉터'],
          bio: '100개 이상 브랜드 리뉴얼 총괄',
          quote: '브랜드는 신뢰입니다'
        }
      }
    },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'HERO', tag: '무료 브랜드 진단', title: '대표님 브랜드,\n지금 점검하세요', subtitle: '3분 만에 진단 리포트를 받아보세요' },
        { step: 2, type: 'PAIN', title: '이런 고민 하고 계신가요?', items: ['홍보해도 문의가 적어요', '브랜드 방향이 막막해요'], bottom_quote: '이제 기준을 세우세요' },
        { step: 3, type: 'SOLUTION', title: '3단계 진단 프로세스', points: ['핵심 강점 분석', '타깃 메시지 설계', '실전 카톡 자동화'] },
        {
          step: 4, type: 'TRUST', title: '브랜드 디렉터 소개', layout: 'profile_card',
          profile: { name: '김정은 대표', role: '대표', badges: ['모두의창업 특강 강사', '12년 브랜드 디렉터'], bio: '100개 이상 브랜드 리뉴얼 총괄', quote: '브랜드는 신뢰입니다' },
          profile_badges: ['모두의창업 특강 강사', '12년 브랜드 디렉터'],
          stat_highlight: '브랜드는 신뢰입니다'
        },
        { step: 5, type: 'CUE', notice: '3초 간편 신청', arrow_text: '아래 버튼으로 바로 신청하세요' }
      ]
    },
    tab3_application_form: {
      is_active: !!withQuestions,
      form_title: '브랜딩포유 간편 신청서',
      form_guide_text: '현재 단계를 선택해 주시면 맞춤 리포트를 보내드립니다.',
      questions: withQuestions ? [
        {
          order: 1, type: 'MULTIPLE_CHOICE', required: true,
          question_text: '현재 비즈니스 단계는 무엇인가요?',
          options: [{ answer_text: '예비 창업자' }, { answer_text: '운영 중인 대표' }]
        }
      ] : []
    },
    tab3_first_alimtalk: { body: '#{고객명}님, 브랜딩포유 신청이 완료되었습니다. [#{안내제목}] 자료를 확인해 주세요.' },
    tab4_interval_messages: {
      sequence: [
        {
          step: 1, timing: 'AFTER_1_DAY_0900', template_type: 'FREE_FRIENDTALK',
          branches: [
            { body_text_400chars: '예비 창업자 전용 브랜드 시작 체크리스트입니다.' },
            { body_text_400chars: '운영 중인 대표님 전용 매출 전환 리브랜딩 가이드입니다.' }
          ]
        }
      ]
    },
    tab5_date_messages: [
      {
        send_datetime: '2026-12-30 10:00', title: '연말 특강 안내', template_type: 'BRAND_CAROUSEL',
        branches: [{ cards_800x600: [{ header_20chars: '특강 핵심 혜택 ①', body_180chars: '선착순 무료 진단 제공' }, { header_20chars: '실전 사례 ②', body_180chars: '매출 3배 성장 리뉴얼 사례' }] }]
      }
    ]
  };
}

async function run() {
  logs.push('=== V8.1 One-Click Customer Journey Simulator & Flow Pin-to-Edit E2E Suite ===');

  const backendSrc = readUtf8('Backend_Proxy.gs');
  const magnifierSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const engineSrc = readUtf8('engines/RagInterviewEngine.js');
  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');

  // ── [0] 정적 무결성 & V8.1 불변식 ──
  logs.push('\n[0] Static Integrity & V8.1 Invariants');
  assert(!backendSrc.includes('`') && !magnifierSrc.includes('`'), '0 backticks in Backend_Proxy.gs and Sheet_ControlTower_Magnifier.gs');
  const bannedRe = new RegExp('\\uB274\\uC2A4\\uB808\\uD130', 'i');
  assert(!bannedRe.test(backendSrc + magnifierSrc + engineSrc + botHtml + lbHtml), '0 forbidden Kakao Alimtalk terms across all files');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml) && !/AIzaSy[A-Za-z0-9_-]{20,}/.test(engineSrc), '0 hardcoded GEMINI_API_KEY in public HTML/JS');
  assert(botHtml.includes('gemini-3.8-flash') && lbHtml.includes('gemini-3.8-flash'), 'Default AI model remains gemini-3.8-flash');
  assert(lbHtml.includes('고마워톡 조종석 <small>V8.8</small>') && lbHtml.includes('🚀 V8.8 375px 실물 미리보기'), 'LandingBuilder.html cockpit badge synced to V8.4');

  let syntaxOk = true;
  try {
    new vm.Script(backendSrc, { filename: 'Backend_Proxy.gs' });
    new vm.Script(magnifierSrc, { filename: 'Sheet_ControlTower_Magnifier.gs' });
    new vm.Script(engineSrc, { filename: 'RagInterviewEngine.js' });
    [botHtml, lbHtml].forEach((html, idx) => {
      const m = html.replace(/<!--[\s\S]*?-->/g, '').match(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi) || [];
      m.forEach((tag, si) => new vm.Script(tag.replace(/^<script[^>]*>|<\/script>$/gi, ''), { filename: 'html_' + idx + '_' + si }));
    });
  } catch (e) { syntaxOk = false; logs.push('  [ERR] ' + e.message); }
  assert(syntaxOk, 'All 5 files (GS/JS/HTML inline scripts) pass V8 syntax compilation');

  // ── [1] 과제 1: 작업 이력 바 1줄 접이식 · (13건) 미노출 · 마스터/관리자 역할 일관 매핑 ──
  logs.push('\n[1] Task 1: Actor Role Consistency (Master vs Admin), Zero (13건) & 1-Line Collapsible Actor Bar');
  const V5_HEADERS = ['채널명', '역할', '성함', '카톡닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '완료', '삭제', '비고', '_SYS_META'];
  const nowStr = '2026-12-24 09:30';
  const legacyMismatchedMeta = {
    schemaVersion: 5, kakaoId: 'K_ADMIN_MH', kakaoNickname: '미향', channelName: '브랜딩포유', channelKey: '브랜딩포유',
    role: '관리자', plan: 'Pro', personalTotalUsed: 1, personalMonthlyUsed: 1, lastUsedMonth: '2026-12',
    fileId: 'FILE_V81_ROLE', v55RowMode: 'CAMPAIGN', originalCreatedAt: '2026-12-20 10:00',
    settingConfirmed: true, settingRequestedAt: '2026-12-24 09:45', settingRequestedBy: '김정은',
    // Simulate legacy bug: confirmedBy missing (used to fall back to row's role='관리자'), lastModifiedBy has changedCount=13
    createdBy: { action: 'submit_campaign', actorKakaoId: 'K_ADMIN_MH', actorPhone: '01022223333', actorName: '김미향', actorRole: '관리자', at: '2026-12-20 10:00', charged: 1, changedCount: 0 },
    lastModifiedBy: { action: 'submit_partner_revision', actorKakaoId: 'K_MASTER_JE', actorPhone: '01011112222', actorName: '김정은', actorRole: '마스터', at: '2026-12-24 09:30', charged: 0, changedCount: 13 }
  };
  const masterMemberMeta = {
    schemaVersion: 5, kakaoId: 'K_MASTER_JE', kakaoNickname: '정은', channelName: '브랜딩포유', channelKey: '브랜딩포유',
    role: '마스터', plan: 'Pro', personalTotalUsed: 0, personalMonthlyUsed: 0, lastUsedMonth: '2026-12',
    fileId: '', v55RowMode: 'LOGIN'
  };

  const campJson = buildSampleCampaign(true);
  const gas = createGasSandbox({
    '고마워톡_통합관제탑': [
      ['고마워톡 통합 관제탑 (V7.2)', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['안내', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['드롭다운', '', '', '', '', '', '', '', '', '', '', '', ''],
      V5_HEADERS,
      ['브랜딩포유', '👑 마스터', '김정은', '정은', '010-1111-2222', 'PRO', '1/10회 (본인 0)', '미확인', nowStr, false, false, '', JSON.stringify(masterMemberMeta)],
      ['브랜딩포유', '↳ 관리자', '김미향', '미향', '010-2222-3333', 'PRO', '1/10회 (본인 1)', '결제·세팅요청', nowStr, false, false, '', JSON.stringify(legacyMismatchedMeta)]
    ],
    '캠페인접수이력': [V5_HEADERS]
  }, { 'FILE_V81_ROLE': JSON.stringify(campJson) });

  const sb = gas.sandbox;
  const tokMaster = sb.signUserToken_('K_MASTER_JE', '김정은', '01011112222', '정은');

  const getRes = sb.handleGetPartnerCampaign_({ userToken: tokMaster, fileId: 'FILE_V81_ROLE' });
  assert(
    getRes.ok &&
    getRes.rowMeta.createdBy.actorRole === '관리자' && getRes.rowMeta.createdBy.actorName === '김미향' &&
    getRes.rowMeta.lastModifiedBy.actorRole === '마스터' && getRes.rowMeta.lastModifiedBy.actorName === '김정은' &&
    getRes.rowMeta.confirmedBy.actorRole === '마스터' && getRes.rowMeta.confirmedBy.actorName === '김정은',
    'get_partner_campaign resolves 김정은 as 마스터 in BOTH 최근 수정 and 세팅 확정 (never stale 관리자 row role)'
  );

  const paidRes = sb.listPaidCampaigns_();
  const paidItem = (paidRes.files || []).find(f => f.fileId === 'FILE_V81_ROLE');
  assert(
    !!paidItem && paidItem.lastModifiedBy.actorRole === '마스터' && paidItem.confirmedBy.actorRole === '마스터',
    'list_paid resolves 김정은 consistently as 마스터 in both lastModifiedBy and confirmedBy'
  );

  const magOut = sb.buildRowMagnifierHtml_(gas.ss.getSheetByName('고마워톡_통합관제탑'), 6);
  const magHtml = typeof magOut === 'string' ? magOut : String((magOut && (magOut.html || (typeof magOut.getContent === 'function' ? magOut.getContent() : ''))) || '');
  assert(
    magHtml.includes('최초 신청:</strong> ↳ 관리자 김미향') &&
    magHtml.includes('최근 수정:</strong> 👑 마스터 김정은') &&
    magHtml.includes('세팅 확정:</strong> 👑 마스터 김정은') &&
    !magHtml.includes('세팅 확정:</strong> ↳ 관리자 김정은'),
    'Sheet_ControlTower_Magnifier modal maps 김정은 consistently as 👑 마스터 across 수정 & 세팅 확정'
  );

  const bot = loadInterviewBotV81Sandbox(async body => {
    if (body.action === 'get_partner_campaign') return getRes;
    if (body.action === 'submit_partner_revision') return sb.handleSubmitPartnerRevision_(body);
    if (body.action === 'confirm_proposal') return sb.handleConfirmProposal_(body);
    return { ok: true, campaigns: [] };
  });
  bot.ST.verified = true;
  bot.ST.userToken = tokMaster;
  bot.ST.user = { kakao_user_id: 'K_MASTER_JE', name: '김정은', phone: '01011112222', channelName: '브랜딩포유', role: '마스터' };
  bot.ST.quota = { tier: 'Pro', limit: 10, used: 3, remaining: 7, allowed: true };

  await bot.BOT.openPartnerSelfEditorByFileId('FILE_V81_ROLE', { entrySource: 'hub' });
  const actorBarHtml = bot.elMap['pe-team-actor-bar'].innerHTML;
  assert(
    bot.elMap['pe-team-actor-bar'].hidden === false &&
    actorBarHtml.includes('최근 작업 ·') &&
    actorBarHtml.includes('👑 마스터') &&
    actorBarHtml.includes('김정은') &&
    actorBarHtml.includes('이력 ▾') &&
    actorBarHtml.includes('id="pe-team-actor-list" hidden') &&
    !actorBarHtml.includes('13건') &&
    !actorBarHtml.includes('↳ 관리자</span><span class="pe-actor-row-name">김정은'),
    '#pe-team-actor-bar renders collapsed 1-line summary without (13건) and with consistent 👑 마스터 role'
  );
  bot.BOT.togglePartnerTeamActorBar(true);
  const actorExpandedHtml = bot.elMap['pe-team-actor-bar'].innerHTML;
  assert(
    actorExpandedHtml.includes('작업 이력 (3건)') &&
    actorExpandedHtml.includes('닫기 ▴') &&
    !actorExpandedHtml.includes('id="pe-team-actor-list" hidden') &&
    actorExpandedHtml.includes('세팅 확정') &&
    actorExpandedHtml.includes('최근 수정') &&
    actorExpandedHtml.includes('최초 신청') &&
    actorExpandedHtml.indexOf('세팅 확정') < actorExpandedHtml.indexOf('최초 신청') &&
    !actorExpandedHtml.includes('13건'),
    'Clicking #pe-team-actor-bar expands 3 descending rows (세팅 확정 -> 최근 수정 -> 최초 신청) with header 작업 이력 (3건) + 닫기 ▴ and zero (13건)'
  );

  // ── [2] 과제 2: 4단계 실제 고마워톡 고객 관통 시뮬레이션 ──
  logs.push('\n[2] Task 2: Abolished Mode Switch & 4-Step Full Customer Journey Simulation');
  assert(!botHtml.includes('id="pe-mode-switch"') && botHtml.includes('id="pe-tab-select"') && botHtml.includes('id="btn-pe-sim-reset"'),
    '#pe-mode-switch abolished; top bar keeps only 4-step #pe-tab-select + #btn-pe-sim-reset');

  // Step ① 고객 유입: 카톡 / SNS / QR 3채널
  assert(bot.BOT.PE_SIM_STATE.step === 'step1_inflow' && bot.elMap['pe-step-inflow'].hidden === false,
    'Initial view opens Step ① 고객 유입 live simulator');
  assert(bot.elMap['pe-inflow-stage'].innerHTML.includes('단톡방·지인에게 링크만 보내면 이렇게 뜹니다'),
    'Step ① default 💬 카톡 공유 renders Kakao link preview card & guide');

  bot.BOT.PE_SIM_STATE.inflowChannel = 'blog';
  bot.BOT.renderPartnerStepInflow();
  const blogHtml = bot.elMap['pe-inflow-stage'].innerHTML;
  bot.BOT.PE_SIM_STATE.inflowChannel = 'insta';
  bot.BOT.renderPartnerStepInflow();
  const instaHtml = bot.elMap['pe-inflow-stage'].innerHTML;
  assert(blogHtml.includes('pe-blog-og-card') && instaHtml.includes('pe-insta-profile-card') && !instaHtml.includes('pe-thumb-mirror-iframe'),
    'Step ① 블로그 renders OG card with real thumb mirror & 인스타 renders logo + bio link only (no thumb card)');

  bot.BOT.PE_SIM_STATE.inflowChannel = 'qr';
  bot.BOT.renderPartnerStepInflow();
  const qrHtml = bot.elMap['pe-inflow-stage'].innerHTML;
  assert(
    qrHtml.includes('<svg class="pe-client-qr-svg"') &&
    qrHtml.includes('시안 체험용 QR') &&
    !qrHtml.includes('?edit=') &&
    qrHtml.includes('QR 스캔 체험하기'),
    'Step ① 📷 매장 · 강의 QR renders pure client SVG QR + demo QR badge (no ?edit= leak) + scan button'
  );

  // Step ② 신청페이지 & 데모 카카오 1초 로그인 바텀시트
  bot.BOT.goPartnerSimStep('step2_landing');
  assert(bot.elMap['pe-preview-tab1'].hidden === false && bot.elMap['pe-gmt-preview-bar'].hidden === false,
    'Step ② 신청페이지 shows real landing mirror + purple GomawarTalk apply CTA bar');
  bot.elMap['btn-pe-gmt-cta-preview'].click();
  assert(bot.elMap['pe-kakao-login-sheet'].hidden === false,
    'Clicking purple apply CTA opens Demo Kakao 1-Second Login bottom sheet');

  // Step ③ 순정 신청폼 모달 (질문 1개 이상) & '이대로 신청 할까요?' 확인 팝업
  const loginRes1 = bot.BOT.continueDemoKakaoLogin();
  assert(loginRes1.route === 'step3_form' && bot.elMap['pe-step-form'].hidden === false,
    'Continuing Kakao 1s login transitions to Step ③ native form modal when questions >= 1');
  const formHtml = bot.elMap['pe-step-form'].innerHTML;
  assert(
    formHtml.includes('* 표시는 필수 질문임') &&
    formHtml.includes('is-fullbleed-form') &&
    formHtml.includes('모두 동의') &&
    formHtml.includes('[필수]') &&
    formHtml.includes('개인정보 수집 및 이용동의') &&
    bot.elMap['pe-form-sticky-foot'].hidden === false &&
    botHtml.includes('id="btn-pe-form-cancel">취소</button>') &&
    botHtml.includes('id="btn-pe-form-submit">제출하기</button>'),
    'Step ③ renders authentic GomawarTalk full-width white modal (test II layout, terms, sticky 취소/제출하기)'
  );

  // Select Option B (index 1: 운영 중인 대표) and submit -> confirm popup
  bot.BOT.PE_SIM_STATE.selectedAnswers[0] = 1;
  bot.BOT.PE_SIM_STATE.selectedBranch = 1;
  bot.BOT.openApplyConfirmPopup({ directOneSec: false });
  assert(
    bot.elMap['pe-apply-confirm-popup'].hidden === false &&
    bot.elMap['pe-apply-confirm-desc'].textContent.includes('브랜딩포유 에서\n카톡메시지(시리즈)가 발송됩니다.'),
    'Submit opens authentic [이대로 신청 할까요?] confirm popup with channel name copy'
  );

  // Step ④ 메시지 시리즈 (신청직후 · 간격발송 · 날짜발송 하이브리드 플레이어)
  bot.BOT.confirmDemoApplyAndStartSeries();
  assert(bot.BOT.PE_SIM_STATE.step === 'step4_series' && bot.elMap['pe-step-series'].hidden === false,
    'Confirming popup transitions immediately to Step ④ 메시지 시리즈');
  const seriesHtmlInstant = bot.elMap['pe-step-series'].innerHTML;
  assert(
    seriesHtmlInstant.includes('⚡ 신청직후') &&
    seriesHtmlInstant.includes('⏱ 간격발송 (1)') &&
    seriesHtmlInstant.includes('📅 날짜발송 (1)') &&
    seriesHtmlInstant.includes('🔒 카카오 승인 고정 문구'),
    'Step ④ displays official 3-stage timeline bar (신청직후 / 간격발송 / 날짜발송) & locked fixed region'
  );

  // Smart Pause on manual stage switch + branch B reflected in interval message
  bot.BOT.goPartnerSeriesStage('interval', { fromAuto: false, skipTimewarp: true });
  assert(
    bot.BOT.PE_SIM_STATE.seriesAutoPlay === false &&
    bot.elMap['pe-step-series'].innerHTML.includes('운영 중인 대표님 전용 매출 전환 리브랜딩 가이드입니다.'),
    'Step ④ Smart Pauses on manual stage tap and reflects Step ③ choice (운영 중인 대표) in interval branch'
  );

  // Channel-add rescue flow
  bot.BOT.openPartnerSeriesRescue();
  assert(bot.elMap['pe-step-series'].innerHTML.includes('Ch+ 채널 추가'), 'Channel rescue stage opens [Ch+ 채널 추가]');
  bot.BOT.triggerPartnerSeriesChannelAdd();
  assert(
    bot.elMap['pe-step-series'].innerHTML.includes('+1 구독 완료!') &&
    bot.elMap['pe-step-series'].innerHTML.includes('익일 오전 09:00'),
    'Clicking [Ch+ 채널 추가] shows +1 구독 완료! and next-day 09:00 automatic delivery'
  );

  // Reset button returns to Step ①
  bot.elMap['btn-pe-sim-reset'].click();
  assert(bot.BOT.PE_SIM_STATE.step === 'step1_inflow' && bot.BOT.PE_SIM_STATE.inflowChannel === 'kakao',
    '[↻ 처음부터] resets simulator back to Step ① 카톡 공유');

  // Step ③ 0-question (미사용 · 1초 접수) branch verification
  const zeroQCamp = buildSampleCampaign(false);
  bot.ST.selfEdit.campaign = zeroQCamp;
  bot.ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(zeroQCamp));
  bot.BOT.renderPartnerSelfEditor();
  bot.BOT.goPartnerSimStep('step2_landing');
  assert(bot.elMap['pe-opt-step3-form'].textContent === '③ 신청폼 (미사용 · 1초 접수)',
    '0-question campaign updates dropdown label to [③ 신청폼 (미사용 · 1초 접수)]');
  const loginResZero = bot.BOT.continueDemoKakaoLogin();
  assert(
    loginResZero.route === 'direct_confirm' &&
    bot.elMap['pe-apply-confirm-popup'].hidden === false &&
    bot.elMap['pe-apply-confirm-desc'].textContent.includes('홍길동님, 별도 입력 없이 바로 접수됩니다.'),
    '0-question campaign skips form modal and pops [이대로 신청 할까요?] 1-second apply confirmation directly'
  );
  bot.BOT.closeApplyConfirmPopup();
  bot.BOT.goPartnerSimStep('step3_form');
  assert(bot.elMap['pe-step-form'].innerHTML.includes('현재 신청폼 없이 카카오 로그인만으로 1초 접수됩니다'),
    'Selecting Step ③ directly on 0-question campaign shows 1-second apply info card & add-question CTA');

  // Restore 1-question campaign for Task 3 Pin-to-Edit tests
  bot.ST.selfEdit.campaign = JSON.parse(JSON.stringify(campJson));
  bot.ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(campJson));
  bot.BOT.renderPartnerSelfEditor();

  // ── [3] 과제 3: V8.4 실물 인라인 편집 스킨 · 4단 배지 3중 동기화 · 칩 바구니/원복 · 확인 팝업 차감 고지 ──
  logs.push('\n[3] Task 3: V8.4 Real-Design Inline Edit Skin, 4-Badge 3-Path Sync, Chip Tray Undo & Submit Confirm Modal');
  // Post-setting confirmed with 0 edits -> hide main CTA, show single [✏️ 이 화면 수정하기] button
  bot.ST.selfEdit.rowMeta = Object.assign({}, getRes.rowMeta, { settingConfirmed: true, settingStatus: '결제·세팅요청' });
  bot.ST.selfEdit.policy = bot.PartnerEdit.evaluateRevisionPolicy(bot.ST.selfEdit.rowMeta);
  bot.BOT.goPartnerSimStep('step2_landing');
  bot.BOT.updatePartnerSmartCta();
  assert(
    bot.elMap['btn-pe-smart-cta'].hidden === true &&
    bot.elMap['btn-pe-floating-edit-bubble'].textContent === '✏️ 수정하기' &&
    !bot.elMap['btn-pe-floating-edit-bubble'].textContent.includes('1회 차감'),
    'Post-setting with 0 edits hides bottom CTA and shows floating [✏️ 수정하기] bubble without (1회 차감)'
  );

  // Activate V8.7 Inline Edit Skin -> verify red bezel & floating bubble [↩ 체험 화면]
  bot.ST.selfEdit.mirrorReady = true;
  bot.BOT.setPartnerInlineEditSkin(true);
  assert(
    bot.BOT.PE_INLINE_STATE.enabled === true &&
    bot.elMap['pe-unified-phone-frame'].classList.contains('is-edit-red-bezel') &&
    bot.elMap['btn-pe-floating-edit-bubble'].textContent === '↩ 체험 화면',
    'V8.7 Inline Edit Skin activates cleanly with red bezel & [↩ 체험 화면] bubble'
  );

  const lbEmb = loadLandingBuilderEmbedV81Sandbox();
  lbEmb.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_RENDER', campaign: campJson, landingOnly: true, thumbOnly: false, inlineEditSkin: true });
  assert(
    lbEmb.doc.body.classList.contains('is-landing-step-only') &&
    lbEmb.doc.body.classList.contains('is-inline-edit-skin') &&
    !lbEmb.doc.body.classList.contains('is-pin-edit-mode'),
    'LandingBuilder embed receives landingOnly & inlineEditSkin flags cleanly'
  );

  // Apply 4단 badge edit via Live Field Dock -> 3-path sync + chip ①
  bot.BOT.openLiveFieldDock('landing.block4.profile_badges.0', { kind: 'badge', label: '4단 배지 1' });
  bot.elMap['pe-dock-input-single'].value = '대한민국 브랜딩 대표 강사';
  bot.BOT.applyLiveFieldDock();
  const liveAfterBadge = bot.BOT.buildLivePartnerPreviewCampaign();
  assert(
    bot.elMap['pe-live-field-dock'].hidden === true &&
    liveAfterBadge.tab1_landing.section4_trust.profile.badges[0] === '대한민국 브랜딩 대표 강사' &&
    liveAfterBadge.tab2_landing_content.blocks_1000px[3].profile.badges[0] === '대한민국 브랜딩 대표 강사' &&
    liveAfterBadge.tab2_landing_content.blocks_1000px[3].profile_badges[0] === '대한민국 브랜딩 대표 강사',
    'Applying 4단 badge edit in live field dock updates ALL 3 JSON paths & live preview immediately'
  );

  // Add second edit (2단 제목) and exit edit mode -> chips ① & ② + [✏️ 더 수정하기] + [수정 반영 요청 (2개)] appear
  bot.BOT.recordPinEditChange('landing.block2.title', '브랜드가 안 팔리는 진짜 이유', { label: '2단 제목', kind: 'text' });
  bot.BOT.setPartnerInlineEditSkin(false);
  const trayHtml1 = bot.elMap['pe-edit-chip-tray'].innerHTML;
  assert(
    bot.elMap['pe-edit-chip-tray'].hidden === false &&
    trayHtml1.includes('① 4단 배지') &&
    trayHtml1.includes('② 2단 제목') &&
    trayHtml1.includes('+ 기타 요청 메모') &&
    bot.elMap['btn-pe-floating-edit-bubble'].textContent === '✏️ 수정하기' &&
    bot.elMap['btn-pe-smart-cta'].textContent === '수정 반영 요청 (2개)' &&
    !bot.elMap['btn-pe-smart-cta'].textContent.includes('1회 차감'),
    'Chip tray displays [① 4단 배지 ×] [② 2단 제목 ×] [+ 기타 요청 메모] & CTA shows [수정 반영 요청 (2개)] without (1회 차감)'
  );

  // Undo chip ① -> 4단 badge reverts to original & chip ② renumbers to ①!
  bot.BOT.undoPinEdit('landing.block4.profile_badges');
  const liveAfterUndo = bot.BOT.buildLivePartnerPreviewCampaign();
  const trayHtml2 = bot.elMap['pe-edit-chip-tray'].innerHTML;
  assert(
    liveAfterUndo.tab2_landing_content.blocks_1000px[3].profile.badges[0] === '모두의창업 특강 강사' &&
    !trayHtml2.includes('4단 배지') &&
    trayHtml2.includes('① 2단 제목') &&
    bot.elMap['btn-pe-smart-cta'].textContent === '수정 반영 요청 (1개)',
    'Clicking × on chip ① reverts only 4단 badge to original and renumbers remaining chip to ① 2단 제목'
  );

  // Open final confirm modal -> verify summary list + credit deduction policy notice (잔여 9회 → 8회) + submit round-trip!
  bot.BOT.handlePartnerSmartCtaClick();
  assert(
    bot.elMap['pe-submit-confirm-modal'].hidden === false &&
    bot.elMap['pe-confirm-edit-list'].innerHTML.includes('① 2단 제목') &&
    bot.elMap['pe-confirm-policy-box'].textContent.includes('이번 달 횟수 1회 차감: 잔여 9회 → 8회'),
    'Clicking [수정 요청하기 (1곳)] opens #pe-submit-confirm-modal with ① summary and deduction notice (잔여 9회 → 8회)'
  );

  const subRes = await bot.BOT.executePartnerRevisionSubmit();
  const savedDriveAfterSub = JSON.parse(gas.driveFiles['FILE_V81_ROLE'].content);
  assert(
    subRes && subRes.ok === true &&
    subRes.creditCost === 1 &&
    savedDriveAfterSub.tab2_landing_content.blocks_1000px[1].title === '브랜드가 안 팔리는 진짜 이유' &&
    bot.BOT.PE_PIN_STATE.order.length === 0 &&
    bot.elMap['pe-edit-chip-tray'].hidden === true,
    'Confirm submit executes submit_partner_revision round-trip cleanly, persists edited copy, and clears pin tray'
  );

  // Prospect tier CTA & modal check
  bot.ST.quota = { tier: '가망고객', limit: 2, used: 1, remaining: 1, allowed: true };
  bot.BOT.updatePartnerSmartCta();
  assert(
    bot.elMap['btn-pe-smart-cta'].hidden === false &&
    bot.elMap['btn-pe-smart-cta'].textContent === '이 흐름으로 고마워톡 시작하기',
    'Prospect tier (0 edits) displays [이 흐름으로 고마워톡 시작하기] button'
  );
  bot.BOT.handlePartnerSmartCtaClick();
  assert(bot.elMap['pe-prospect-start-modal'].hidden === false,
    'Clicking prospect CTA opens Starter/Pro plan selection modal (#pe-prospect-start-modal)');

  logs.push('\n=== V8.1 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V8.1 TEST CRASH:', err);
  process.exit(1);
});
