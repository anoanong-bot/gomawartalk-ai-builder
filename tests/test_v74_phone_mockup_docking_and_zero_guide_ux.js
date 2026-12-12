/**
 * tests/test_v74_phone_mockup_docking_and_zero_guide_ux.js
 * 고마워톡 V7.4 최종 UX 완결판 자동화 검증:
 *   1) 구형 브릿지·중복 '신청페이지' 헤더 제거, #gmt-click-bridge('클릭'+터치 파동), #gmt-phone-frame(9:41 상태바·6px 다크 베젤), PNG 추출 격리
 *   2) .pe-mirror-wrap 240px 공백 제거 & 5단 끝 0px 도킹(#pe-gmt-phone-chin), 메모창 스마트폰 하단 베젤 이후(아래쪽) DOM 순서
 *   3) #stage-self-edit 연회색 무대(#EEF2F6), 스마트폰 하단 턱(28px 라운드·홈 인디케이터·10px 하단 분리 쿠션) vs 파트너 흰색 툴바 분리
 *   4) 보기 모드 비수정(!isDirty) 하단 2버튼('✎ 문구·사진 수정' + '이대로 세팅 요청') 병렬 배치, 클릭 시 수정 모드 진입, isDirty 시 단일 메인 버튼 전환
 *   5) 탭 1(썸네일·1~5단) 및 탭 2~5 각 섹션 헤더 우측 '✎ 수정' 직결 점프 + 상단 스위치('화면 보기 | ✎ 직접 수정')
 *   6) 보라색 CTA 클릭 시 토스트 대신 중앙 #pe-kakao-preview-modal 오픈, '② 사전 질문 화면 이어서 보기 →' tab2 이동, 닫기/배경 클릭 닫힘
 *   7) .gs 0바이트 무변경, 백틱 0건, 금지어 0건, 공개 파일 API 키 노출 0건, V7.4 배지 검증
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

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

function sha256Normalized(rel) {
  return crypto.createHash('sha256').update(readUtf8(rel).replace(/\r\n/g, '\n')).digest('hex').toUpperCase();
}

function createSampleCampaign(title, channelName) {
  return {
    source_platform: 'NATIVE',
    meta: { schema_version: '2.0', brand_name: channelName || '청라미소치과', landing_style: 'empathy_story' },
    partner_info: { owner_name: '김원장', channel_name: channelName || '청라미소치과', current_plan: 'PRO' },
    brand_assets: { primary_color: '#1E3932', secondary_color: '#F6F5F0', design_theme: 'soft_card' },
    tab1_landing: { admin_title: title || '겨울 임플란트 정밀 상담', landing_style: 'empathy_story' },
    tab1_basic_settings: {
      channel_name: channelName || '청라미소치과',
      title_30chars: title || '겨울 임플란트 정밀 상담',
      description: '3D CT 정밀 진단으로 부담 없이 확인하세요',
      apply_btn_text: '무료 상담 신청하기',
      thumbnail_500x280: { badge: '선착순 1:1 진단', headline: '통증 걱정 없는 정밀 임플란트', subtext: '전문의가 직접 진단합니다', visual_image: null }
    },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'hero', tag: '겨울 특별 상담', title: '치과가 무서워 미루셨나요?', subtitle: '아프지 않게 1:1로 확인해 드립니다', visual_image: null },
        { step: 2, type: 'empathy', title: '이런 고민이 있으신가요?', items: [{ icon: 'alert', text: '어금니가 시려요' }], lead: '혼자 고민하지 마세요', bottom_quote: '정확한 진단이 먼저입니다' },
        { step: 3, type: 'solution', title: '3단계 안심 진료', points: ['1단계 CT 촬영', '2단계 맞춤 계획'], visual_image: null },
        { step: 4, type: 'authority', title: '전문의 소개', profile: { name: '김원장', role: '통합치의학과 전문의', badges: ['서울대 치대 졸업'], bio: '정직한 진료를 약속합니다', quote: '가족을 치료하는 마음으로' }, visual_image: null },
        { step: 5, type: 'cta', notice: '신청 즉시 카톡 안내가 발송됩니다', arrow_text: '아래 버튼을 눌러 10초 신청' }
      ]
    },
    tab3_application_form: {
      is_active: true,
      form_title: '간편 사전 진단 설문',
      form_guide_text: '정확한 안내를 위해 아래 1가지만 선택해 주세요.',
      questions: [
        { order: 1, type: 'MULTIPLE_CHOICE', required: true, question_text: '가장 고민되는 부위는?', options: [{ answer_text: '어금니' }, { answer_text: '앞니' }] }
      ]
    },
    tab3_first_alimtalk: {
      template_id: 'tpl_001',
      template_name: '접수 안내',
      header_text: '접수 확인',
      template_body: '#{이름}님, #{안내제목} 신청이 접수되었습니다.',
      variables: { '안내제목': '겨울 임플란트 정밀 상담' },
      buttons: [{ name: '오시는 길', url: 'https://map.example.com' }]
    },
    tab4_interval_messages: {
      sequence: [{
        step: 1, timing: 'AFTER_1_DAY_0900', template_type: 'ALIMTALK', template_id: 'tpl_002',
        branches: [{ priority: 1, condition_desc: '전체', template_id: 'tpl_002', template_body: '#{이름}님께 #{콘텐츠} 안내', variables: { '콘텐츠': '관리 가이드' }, buttons: [] }]
      }]
    },
    tab5_date_messages: [{
      step: 1, send_datetime: '2026-12-25 10:00', template_type: 'ALIMTALK', template_id: 'tpl_003',
      branches: [{ priority: 1, condition_desc: '전체', template_id: 'tpl_003', template_body: '#{이름}님 #{행사} 안내', variables: { '행사': '연말 점검' }, buttons: [] }]
    }]
  };
}

function createMockElement(tag, id) {
  const classes = new Set();
  const attrs = {};
  const listeners = {};
  const styleObj = {
    _props: {},
    setProperty(k, v) { this._props[k] = String(v); this[k] = String(v); },
    getPropertyValue(k) { return this._props[k] || ''; }
  };
  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    id: id || '',
    value: '',
    checked: false,
    hidden: false,
    disabled: false,
    open: false,
    textContent: '',
    innerText: '',
    innerHTML: '',
    src: '',
    offsetHeight: 3200,
    offsetWidth: 1000,
    scrollHeight: 2100,
    scrollTop: 0,
    clientWidth: 375,
    clientHeight: 640,
    dataset: {},
    style: styleObj,
    children: [],
    parentElement: null,
    classList: {
      add(...cs) { cs.forEach(c => classes.add(c)); },
      remove(...cs) { cs.forEach(c => classes.delete(c)); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        return !!force;
      },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { attrs[k] = String(v); if (k === 'src') this.src = String(v); },
    getAttribute(k) { return attrs[k] !== undefined ? attrs[k] : (k === 'src' ? this.src : null); },
    removeAttribute(k) { delete attrs[k]; if (k === 'src') this.src = ''; },
    hasAttribute(k) { return attrs[k] !== undefined; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    dispatchEvent(ev) {
      const type = typeof ev === 'string' ? ev : (ev && ev.type);
      const evt = typeof ev === 'string' ? { type, target: el, preventDefault() {}, stopPropagation() {} } : ev;
      (listeners[type] || []).forEach(fn => fn(evt));
      return true;
    },
    appendChild(child) { if (child) { child.parentElement = el; el.children.push(child); } return child; },
    remove() {},
    focus() {},
    blur() {},
    click() {
      if (typeof el.onclick === 'function') el.onclick({ target: el, preventDefault() {}, stopPropagation() {} });
      el.dispatchEvent({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} });
    },
    scrollTo(arg1, arg2) {
      if (typeof arg1 === 'object' && arg1) el.scrollTop = Number(arg1.top) || 0;
      else if (typeof arg2 === 'number') el.scrollTop = arg2;
    },
    getBoundingClientRect() { return { width: 375, height: 2100, left: 0, top: 0, bottom: 2100 }; },
    closest() { return null; },
    matches() { return false; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getContext() {
      const grad = { addColorStop() {} };
      return {
        fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, font: '', textAlign: '', textBaseline: '',
        createLinearGradient: () => grad, createRadialGradient: () => grad,
        fillRect() {}, clearRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
        quadraticCurveTo() {}, bezierCurveTo() {}, arc() {}, ellipse() {}, rect() {}, roundRect() {}, clip() {},
        translate() {}, rotate() {}, scale() {}, fill() {}, stroke() {}, save() {}, restore() {},
        fillText() {}, drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(16) }), putImageData() {}
      };
    },
    toDataURL() { return 'data:image/png;base64,MOCKCANVAS'; }
  };
  return el;
}

function loadLandingBuilderEmbedSandbox() {
  const lbHtml = readUtf8('LandingBuilder.html');
  const engCode = readUtf8('engines/RagInterviewEngine.js');
  const presetCode = readUtf8('data/IndustryPresets.js');
  const tplCode = readUtf8('data/AlimtalkTemplates.js');
  const scriptMatches = lbHtml.match(/<script>([\s\S]*?)<\/script>/g) || [];
  const mainScript = scriptMatches[scriptMatches.length - 1].replace(/^<script>|<\/script>$/g, '');

  const elMap = {};
  const getEl = id => {
    if (!elMap[id]) elMap[id] = createMockElement('DIV', id);
    return elMap[id];
  };
  ['main', 'tab1', 'thumb-frame-wrap', 'thumb', 't-visual-wrap', 't-visual-img', 't-poster-feather',
   't-logo-pad', 't-logo', 't-text-logo', 'thumb-placeholder-overlay', 'lz', 'lc',
   'gmt-click-bridge', 'gmt-phone-frame', 'gmt-phone-statusbar', 'pe-kk-chat', 'pe-kk-meta',
   'pe-kk-title', 'pe-kk-desc', 'pe-app-brand', 'pe-app-logo', 'pe-preview-title-thumb'].forEach(getEl);

  elMap['gmt-phone-frame'].getBoundingClientRect = () => ({ top: 260, bottom: 2260, left: 8, width: 359, height: 2000 });
  elMap['pe-preview-title-thumb'].getBoundingClientRect = () => ({ top: 0, bottom: 24, left: 8, width: 359, height: 24 });
  elMap['thumb-frame-wrap'].getBoundingClientRect = () => ({ top: 32, bottom: 214, left: 24, width: 327, height: 182 });

  const bodyEl = createMockElement('BODY', 'body');
  const rootEl = createMockElement('HTML', 'html');
  rootEl.clientWidth = 375;
  rootEl.getBoundingClientRect = () => ({ top: 0, left: 0, width: 375, height: 2260 });

  const postedToParent = [];
  const docListeners = {};
  const msgListeners = [];

  const doc = {
    readyState: 'complete',
    body: bodyEl,
    documentElement: rootEl,
    fonts: { ready: Promise.resolve() },
    createElement(tag) { return createMockElement(tag); },
    getElementById(id) { return getEl(id); },
    querySelector(sel) {
      if (sel && sel.startsWith('#')) {
        const clean = sel.slice(1).split(/[\s\[:.]/)[0];
        if (!sel.includes(' ')) return getEl(clean);
      }
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener(ev, fn) { (docListeners[ev] = docListeners[ev] || []).push(fn); }
  };

  const sandbox = {
    console, setTimeout, clearTimeout,
    requestAnimationFrame: cb => { if (typeof cb === 'function') cb(); return 1; },
    Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    Blob: function (p) { this.parts = p; },
    navigator: { clipboard: { writeText: async () => {} } },
    location: {
      protocol: 'https:',
      origin: 'https://anoanong-bot.github.io',
      hostname: 'anoanong-bot.github.io',
      pathname: '/gomawartalk-ai-builder/LandingBuilder.html',
      search: '?embed=partner_preview',
      hash: '',
      href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/LandingBuilder.html?embed=partner_preview'
    },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    confirm: () => true,
    alert: () => {},
    document: doc,
    parent: { postMessage(msg, targetOrigin) { postedToParent.push({ msg, targetOrigin }); } },
    innerWidth: 375,
    window: null,
    ResizeObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
    addEventListener(ev, fn) { if (ev === 'message') msgListeners.push(fn); },
    fetch: async () => ({ ok: true, json: async () => ({}) })
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(tplCode, sandbox);
  vm.runInContext(presetCode, sandbox);
  vm.runInContext(engCode, sandbox);
  vm.runInContext(mainScript, sandbox);

  return {
    LB: sandbox.window.LB,
    elMap,
    postedToParent,
    dispatchMessage(origin, data) { msgListeners.forEach(fn => fn({ origin, data })); },
    dispatchDocClick(target) { (docListeners.click || []).forEach(fn => fn({ target, preventDefault() {}, stopPropagation() {} })); }
  };
}

function loadInterviewBotSandbox(opts) {
  const o = opts || {};
  const botHtml = readUtf8('InterviewBot.html');
  const scriptMatches = botHtml.match(/<script>([\s\S]*?)<\/script>/g) || [];
  const mainScript = scriptMatches[scriptMatches.length - 1].replace(/^<script>|<\/script>$/g, '');
  const ragCode = readUtf8('engines/RagInterviewEngine.js');
  const tplCode = readUtf8('data/AlimtalkTemplates.js');
  const manualCode = readUtf8('data/GomawartalkManual.js');

  const elMap = {};
  const accordionMap = {};
  ['thumb', 'block1', 'block2', 'block3', 'block4', 'block5'].forEach(k => {
    const d = createMockElement('DETAILS', 'acc-' + k);
    d.setAttribute('data-pe-edit-anchor', k);
    d.dataset.peEditAnchor = k;
    accordionMap[k] = d;
  });

  const getEl = id => {
    if (!elMap[id]) elMap[id] = createMockElement('DIV', id);
    return elMap[id];
  };
  [
    'mobile-shell', 'auth-gate', 'consult-app', 'stage-viewport', 'stage-hub', 'stage-self-edit',
    'pe-editor-body', 'pe-forbidden-wrap', 'pe-admin-preview-banner', 'pe-top-control-bar',
    'pe-tab-select', 'pe-mode-switch', 'btn-pe-mode-preview', 'btn-pe-mode-edit',
    'pe-preview-tab1', 'pe-edit-tab1', 'pe-preview-tab2', 'pe-edit-tab2',
    'pe-preview-tab3', 'pe-edit-tab3', 'pe-preview-tab4', 'pe-edit-tab4',
    'pe-preview-tab5', 'pe-edit-tab5', 'pe-mirror-wrap', 'pe-mirror-loading',
    'pe-landing-mirror-iframe', 'pe-sec-landing', 'pe-sec-form',
    'pe-sec-alim-tab3', 'pe-sec-alim-tab4', 'pe-sec-alim-tab5',
    'pe-memo-accordion', 'btn-pe-memo-toggle', 'pe-memo-written-badge', 'pe-memo-acc-body', 'pe-additional-memo',
    'pe-bottom-action-bar', 'pe-sticky-footer', 'btn-pe-quick-edit', 'btn-pe-smart-cta',
    'pe-gmt-preview-bar-wrap', 'pe-gmt-phone-chin', 'pe-gmt-preview-bar', 'pe-gmt-info-drawer',
    'btn-pe-gmt-info-toggle', 'pe-gmt-toggle-icon', 'btn-pe-gmt-cta-preview', 'pe-gmt-cta-label',
    'pe-gmt-drawer-title', 'pe-gmt-drawer-meta', 'btn-pe-gmt-drawer-close',
    'pe-paid-confirm-modal', 'pe-modal-title', 'pe-modal-desc', 'btn-pe-modal-cancel', 'btn-pe-modal-confirm',
    'pe-kakao-preview-modal', 'btn-pe-kakao-goto-tab2', 'btn-pe-kakao-modal-close',
    'pe-admin-title', 'pe-t1-desc', 'pe-t1-apply', 'pe-b1-tag', 'pe-b1-title', 'pe-b1-sub',
    'pe-b2-title', 'pe-b2-lead', 'pe-b2-quote', 'pe-b3-title', 'pe-b4-title', 'pe-b4-name',
    'pe-b4-role', 'pe-b4-bio', 'pe-b4-badges', 'pe-b4-quote', 'pe-b5-notice', 'pe-b5-arrow',
    'pe-form-title', 'pe-form-guide'
  ].forEach(getEl);

  elMap['pe-kakao-preview-modal'].hidden = true;
  elMap['pe-paid-confirm-modal'].hidden = true;
  elMap['pe-gmt-preview-bar-wrap'].hidden = true;
  elMap['pe-gmt-preview-bar'].hidden = true;
  elMap['pe-gmt-info-drawer'].hidden = true;
  elMap['btn-pe-mode-preview'].dataset.mode = 'preview';
  elMap['btn-pe-mode-edit'].dataset.mode = 'edit';
  elMap['pe-admin-title'].closest = sel => (sel === '.pe-edit-pane' ? elMap['pe-edit-tab1'] : null);
  elMap['pe-t1-apply'].closest = sel => (sel === '.pe-edit-pane' ? elMap['pe-edit-tab1'] : null);
  elMap['pe-edit-tab1'].querySelector = sel => {
    const m = sel && sel.match(/data-pe-edit-anchor="([^"]+)"/);
    return m ? (accordionMap[m[1]] || null) : null;
  };
  elMap['pe-edit-tab1'].querySelectorAll = sel => {
    if (sel && sel.includes('data-pe-edit-anchor')) return Object.values(accordionMap);
    return [];
  };
  elMap['stage-viewport'].getBoundingClientRect = () => ({ top: 0, height: 640, bottom: 640, left: 0, width: 375 });
  elMap['pe-landing-mirror-iframe'].getBoundingClientRect = () => ({ top: 60 - (elMap['stage-viewport'].scrollTop || 0), height: 2260, left: 0, width: 375 });
  elMap['pe-bottom-action-bar'].getBoundingClientRect = () => ({ top: 566, height: 74, bottom: 640, left: 0, width: 375 });

  const toasts = [];
  const msgListeners = [];
  const doc = {
    readyState: 'complete',
    body: createMockElement('BODY', 'body'),
    documentElement: createMockElement('HTML', 'html'),
    getElementById(id) { return getEl(id); },
    querySelector(sel) {
      if (sel && sel.startsWith('#')) {
        const clean = sel.slice(1).split(/[\s\[:.]/)[0];
        if (!sel.includes(' ')) return getEl(clean);
      }
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '#pe-mode-switch [data-mode]') return [elMap['btn-pe-mode-preview'], elMap['btn-pe-mode-edit']];
      if (sel && sel.includes('details[data-pe-edit-anchor]')) return Object.values(accordionMap);
      return [];
    },
    createElement(tag) { return createMockElement(tag); },
    addEventListener() {}
  };

  const sandbox = {
    console, setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {},
    requestAnimationFrame: cb => { if (typeof cb === 'function') cb(); return 1; },
    Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    URL: global.URL, URLSearchParams: global.URLSearchParams,
    encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN,
    navigator: { clipboard: { writeText: async () => {} } },
    location: {
      protocol: 'https:',
      origin: 'https://anoanong-bot.github.io',
      hostname: 'anoanong-bot.github.io',
      pathname: '/gomawartalk-ai-builder/InterviewBot.html',
      search: o.search || '?edit=FILE_V74',
      hash: '',
      href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html' + (o.search || '?edit=FILE_V74')
    },
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
    sessionStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
    document: doc,
    innerWidth: 375,
    innerHeight: 640,
    window: null,
    addEventListener(ev, fn) { if (ev === 'message') msgListeners.push(fn); },
    fetch: async () => ({ ok: true, json: async () => ({}) })
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(manualCode, sandbox);
  vm.runInContext(tplCode, sandbox);
  vm.runInContext(ragCode, sandbox);
  vm.runInContext(mainScript, sandbox);

  const BOT = sandbox.window.BOT;
  const origToast = sandbox.showBotToast;
  sandbox.showBotToast = msg => { toasts.push(String(msg || '')); if (typeof origToast === 'function') origToast(msg); };

  return {
    sandbox: BOT,
    ST: BOT.state(),
    elMap,
    accordionMap,
    toasts,
    dispatchMessage(origin, data) { msgListeners.forEach(fn => fn({ origin, data })); }
  };
}

async function run() {
  logs.push('=== V7.4 Phone Mockup Docking, Tap-Ripple Bridge, Zero-Guide Edit UX & Kakao Preview Modal Suite ===');

  const lbHtml = readUtf8('LandingBuilder.html');
  const botHtml = readUtf8('InterviewBot.html');
  const botLf = botHtml.replace(/\r\n/g, '\n');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');

  // ── [1] 클릭 터치 파동 브릿지 + 스마트폰 목업 프레임 + PNG 격리 ──
  logs.push('\n[1] Tap-Ripple Click Bridge, Smartphone Mockup Frame & PNG Isolation (LandingBuilder.html)');
  assert(!lbHtml.includes('카톡 링크를 누르면 열리는 신청페이지'), '구형 긴 브릿지 문구 완전 삭제');
  assert(!lbHtml.includes('id="pe-bridge"') && !lbHtml.includes('id="pe-preview-title-landing"'), '구형 #pe-bridge 및 중복 신청페이지 헤더 삭제');
  assert(
    lbHtml.includes('id="gmt-click-bridge"') &&
    lbHtml.includes('class="gmt-click-chip">클릭<') &&
    lbHtml.includes('@keyframes gmtTapRipple') &&
    lbHtml.includes('class="gmt-tap-ripple"'),
    '#gmt-click-bridge(손가락 SVG + 터치 파동 @keyframes gmtTapRipple + 클릭 칩 + ↓ 화살표) 존재'
  );
  assert(
    lbHtml.includes('id="gmt-phone-frame"') &&
    lbHtml.includes('id="gmt-phone-statusbar"') &&
    lbHtml.includes('class="gmt-sb-time">9:41<') &&
    lbHtml.includes('class="gmt-sb-island"') &&
    /body\.embed-partner-preview \.gmt-phone-frame\{[^}]*border-top:6px solid #1E293B;border-left:6px solid #1E293B;border-right:6px solid #1E293B;border-bottom:none;border-radius:28px 28px 0 0/.test(lbHtml),
    '#gmt-phone-frame 6px 다크 베젤(28px 라운드) + 9:41 상태바/다이나믹 아일랜드 규격'
  );
  assert(
    /\.pe-kk-meta,\.gmt-click-bridge,\.gmt-phone-statusbar,\.pe-app-header\{display:none\}/.test(lbHtml) &&
    /\.pe-sec-edit-btn,\.embed-sec-edit-btn\{display:none\}/.test(lbHtml) &&
    lbHtml.match(/<div class="gmt-click-bridge"[^>]*>/)[0].includes('data-html2canvas-ignore="true"') &&
    lbHtml.match(/<div class="gmt-phone-statusbar"[^>]*>/)[0].includes('data-html2canvas-ignore="true"'),
    '조종석 비노출 & data-html2canvas-ignore="true" PNG 무오염 100% 격리'
  );

  const camp = createSampleCampaign('겨울 임플란트 정밀 상담', '청라미소치과');
  const lbEmb = loadLandingBuilderEmbedSandbox();
  lbEmb.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_RENDER', campaign: camp });
  const hMsg = lbEmb.postedToParent.filter(m => m.msg && m.msg.type === 'GMT_PARTNER_PREVIEW_HEIGHT').pop();
  assert(
    hMsg && hMsg.msg.phoneFrameBox && hMsg.msg.phoneFrameBox.width === 359 && hMsg.msg.height === 2260,
    'GMT_PARTNER_PREVIEW_HEIGHT에 phoneFrameBox 좌표 포함 및 5단 하단 +16px 공백 제거(정확히 0px 마감)'
  );
  // 클릭 브릿지 클릭 -> 부모로 스크롤 postMessage
  lbEmb.dispatchDocClick({ closest: sel => (sel.includes('#gmt-click-bridge') ? lbEmb.elMap['gmt-click-bridge'] : null) });
  const scrollMsg = lbEmb.postedToParent.find(m => m.msg && m.msg.type === 'GMT_PARTNER_PREVIEW_SCROLL_PHONE');
  assert(!!scrollMsg && scrollMsg.msg.section === 'sec1', '#gmt-click-bridge 클릭 시 부모 창 스마트폰 시작점(sec1) 스크롤 postMessage 전송');

  // ── [2] 240px 공백 삭제 · 0px 도킹 · 메모창 DOM 순서 ──
  logs.push('\n[2] 0px Docking & Memo Accordion Outside Smartphone Bezel (InterviewBot.html)');
  assert(!botLf.includes('padding-bottom: 240px;'), '구형 .pe-mirror-wrap padding-bottom: 240px 완전 제거');
  assert(/#stage-self-edit \.pe-mirror-wrap \{\n  padding-bottom: 0;/.test(botLf), '.pe-mirror-wrap 하단 공백 0px 설정');
  const idxMirror = botLf.indexOf('id="pe-mirror-wrap"');
  const idxPhoneBarWrap = botLf.indexOf('id="pe-gmt-preview-bar-wrap"');
  const idxPhoneChin = botLf.indexOf('id="pe-gmt-phone-chin"');
  const idxGmtBar = botLf.indexOf('id="pe-gmt-preview-bar"');
  const idxMemo = botLf.indexOf('id="pe-memo-accordion"');
  const idxFooter = botLf.indexOf('id="pe-sticky-footer"');
  assert(
    idxMirror > 0 && idxMirror < idxPhoneBarWrap && idxPhoneBarWrap < idxPhoneChin && idxPhoneChin < idxGmtBar && idxGmtBar < idxMemo && idxMemo < idxFooter,
    '수직 DOM 순서: iframe ➔ 스마트폰 하단 베젤(#pe-gmt-preview-bar-wrap/#pe-gmt-phone-chin) ➔ 메모창(#pe-memo-accordion) ➔ 파트너 툴바(#pe-sticky-footer)'
  );

  // ── [3] 연회색 무대 배경(#EEF2F6) & 스마트폰 하단 턱 분리 ──
  logs.push('\n[3] Stage Background Separation (#EEF2F6) & Smartphone Chin Styling');
  assert(/#stage-self-edit \{[^}]*background: #EEF2F6;/.test(botLf), '#stage-self-edit 연회색 무대 배경 #EEF2F6 적용');
  assert(
    /#pe-gmt-preview-bar-wrap \{[^}]*position: sticky;[^}]*bottom: var\(--pe-footer-h, 74px\);[^}]*padding: 0 0 10px;[^}]*background: #EEF2F6;/.test(botLf),
    '#pe-gmt-preview-bar-wrap sticky 도킹 + 10px 불투명 #EEF2F6 하단 분리 쿠션'
  );
  assert(
    /#pe-gmt-phone-chin \{[^}]*border-left: 6px solid #1E293B;[^}]*border-right: 6px solid #1E293B;[^}]*border-bottom: 6px solid #1E293B;[^}]*border-radius: 0 0 28px 28px;/.test(botLf) &&
    /\.pe-gmt-home-indicator \{ width: 108px; height: 4px; border-radius: 999px; background: #CBD5E1;/.test(botLf),
    '#pe-gmt-phone-chin 6px 베젤 + 28px 하단 라운드 + 홈 인디케이터 바 규격'
  );

  // ── [4][5][6] 런타임: 2버튼 툴바, 섹션별 ✎ 수정 직결, 상단 스위치, 중앙 카카오 모달 ──
  logs.push('\n[4-6] Runtime: 2-Button Footer, Section Edit Jump, Action Switch & Central Kakao Modal');
  assert(
    botLf.includes('id="btn-pe-mode-preview" data-mode="preview" role="tab" aria-selected="true">화면 보기</button>') &&
    botLf.includes('id="btn-pe-mode-edit" data-mode="edit" role="tab" aria-selected="false">✎ 직접 수정</button>'),
    '상단 스위치 행동형 라벨: [화면 보기 | ✎ 직접 수정]'
  );

  const botSb = loadInterviewBotSandbox();
  const ST = botSb.ST;
  const E = botSb.elMap;
  ST.selfEdit.fileId = 'FILE_V74';
  ST.selfEdit.campaign = camp;
  ST.selfEdit.rowMeta = { settingStatus: '시안검토중', freeDraftEditsUsed: 1 };
  ST.selfEdit.policy = { isPostSettingRequest: false, creditCost: 0, freeDraftEditsLimit: 3, freeDraftEditsRemaining: 2 };
  ST.selfEdit.activeTab = 'tab1';
  ST.selfEdit.viewMode = 'preview';
  ST.selfEdit.editorMounted = true;
  E['pe-admin-title'].value = '겨울 임플란트 정밀 상담';
  E['pe-t1-apply'].value = '무료 상담 신청하기';
  const patchSnap = botSb.sandbox.collectPartnerSelfEditPatch();
  ST.selfEdit.initialPatchSnapshot = JSON.stringify({
    landing: patchSnap.landing || {},
    form: patchSnap.form || {},
    alimtalkVariables: patchSnap.alimtalkVariables || {}
  });

  botSb.sandbox.updatePartnerSmartCta();
  botSb.sandbox.syncPartnerGmtPreviewBar();
  assert(
    E['btn-pe-quick-edit'].hidden === false &&
    E['btn-pe-smart-cta'].textContent === '이대로 세팅 요청',
    '보기 모드 비수정(!isDirty): 하단 2버튼 [✎ 문구·사진 수정] + [이대로 세팅 요청] 병렬 노출'
  );
  assert(E['pe-gmt-preview-bar-wrap'].hidden === false && E['pe-gmt-preview-bar'].hidden === false, '탭 1 보기 모드에서 스마트폰 하단 베젤 노출');

  // 도킹 상태 판정 검증 (5단 하단 진입 시 항상 100% 표시)
  botSb.dispatchMessage('https://anoanong-bot.github.io', {
    type: 'GMT_PARTNER_PREVIEW_HEIGHT',
    height: 2260,
    phoneFrameBox: { top: 260, bottom: 2260, left: 8, width: 359 },
    sectionOffsets: { thumb: 0, sec1: 340, sec2: 740, sec3: 1140, sec4: 1540, sec5: 1940 },
    rendered: true
  });
  assert(E['pe-gmt-preview-bar-wrap'].style.width === '359px', '스마트폰 하단 베젤 폭이 iframe phoneFrameBox.width(359px)와 0px 오차 동기화');
  E['stage-viewport'].scrollTop = 1800;
  const dockSt = botSb.sandbox.syncPartnerGmtPreviewBarPosition();
  assert(dockSt === 'docked' && !E['pe-gmt-preview-bar-wrap'].classList.contains('is-floating-hidden'), '5단 하단 도킹 상태에서 스마트폰 하단 베젤 100% 표시');

  // 하단 '✎ 문구·사진 수정' 클릭 -> 수정 모드 진입 & 2버튼 -> 단일 버튼
  E['btn-pe-quick-edit'].click();
  assert(ST.selfEdit.viewMode === 'edit' && E['btn-pe-quick-edit'].hidden === true, '#btn-pe-quick-edit 클릭 시 즉시 수정 모드 전환 + 보조 버튼 숨김');

  // 수정 발생(isDirty) 시 '수정 내용 반영 요청 (무료 2회 남음)' 전환
  E['pe-admin-title'].value = '수정된 타이틀';
  E['pe-editor-body'].dispatchEvent({ type: 'input', target: E['pe-admin-title'] });
  assert(
    E['btn-pe-quick-edit'].hidden === true &&
    E['btn-pe-smart-cta'].textContent === '수정 내용 반영 요청 (무료 2회 남음)',
    'isDirty 발생 시 보조 버튼 숨김 및 메인 버튼 [수정 내용 반영 요청 (무료 2회 남음)] 전환'
  );
  // 원복 후 다시 보기 모드
  E['pe-admin-title'].value = '겨울 임플란트 정밀 상담';
  E['pe-editor-body'].dispatchEvent({ type: 'input', target: E['pe-admin-title'] });
  botSb.sandbox.setPartnerEditViewMode('preview', { skipScrollSync: true });

  // 탭 1 섹션별 '✎ 수정' 버튼(iframe postMessage) -> 해당 아코디언 열며 수정 모드 직행
  lbEmb.dispatchDocClick({
    closest: sel => (sel === '[data-pe-jump-edit]' ? { getAttribute: () => 'sec3' } : null)
  });
  const jumpMsg = lbEmb.postedToParent.find(m => m.msg && m.msg.type === 'gmt_partner_jump_edit_section' && m.msg.section === 'sec3');
  assert(!!jumpMsg, 'LandingBuilder 3단 [✎ 수정] 클릭 시 gmt_partner_jump_edit_section(sec3) 전송');
  botSb.dispatchMessage('https://anoanong-bot.github.io', jumpMsg.msg);
  assert(
    ST.selfEdit.viewMode === 'edit' && botSb.accordionMap.block3.open === true && botSb.accordionMap.thumb.open === false,
    'InterviewBot이 gmt_partner_jump_edit_section(sec3) 수신 즉시 수정 모드 전환 + 3단 아코디언만 정확히 오픈'
  );

  // 탭 2~5 보기 카드 헤더 우측 '✎ 수정' 버튼 존재 검증
  botSb.sandbox.renderPartnerPreviewTab2(camp);
  botSb.sandbox.renderPartnerPreviewAlimtalkTab('tab3', camp);
  botSb.sandbox.renderPartnerPreviewAlimtalkTab('tab4', camp);
  botSb.sandbox.renderPartnerPreviewAlimtalkTab('tab5', camp);
  assert(
    E['pe-preview-tab2'].innerHTML.includes('data-pe-jump-edit-tab="tab2">✎ 수정</button>') &&
    E['pe-preview-tab3'].innerHTML.includes('data-pe-jump-edit-tab="tab3"') &&
    E['pe-preview-tab4'].innerHTML.includes('data-pe-jump-edit-tab="tab4"') &&
    E['pe-preview-tab5'].innerHTML.includes('data-pe-jump-edit-tab="tab5"'),
    '탭 2~5 보기 카드 상단 헤더 우측에 [✎ 수정] 직결 캡슐 버튼 배치 완료'
  );

  // [6] 보라색 CTA 클릭 -> 중앙 카카오 체험 모달
  botSb.sandbox.switchPartnerEditTab('tab1');
  botSb.sandbox.setPartnerEditViewMode('preview', { skipScrollSync: true });
  const toastCountBefore = botSb.toasts.length;
  E['btn-pe-gmt-cta-preview'].click();
  assert(
    E['pe-kakao-preview-modal'].hidden === false && botSb.toasts.length === toastCountBefore,
    '보라색 CTA 클릭 시 하단 토스트 미호출 + 중앙 #pe-kakao-preview-modal 오픈'
  );
  assert(
    botLf.includes('카카오 3초 간편 신청 미리보기') &&
    botLf.includes('실제 고객에게는 이렇게 연결돼요') &&
    botLf.includes('고객이 이 버튼을 누르면 카카오 로그인 직후 사전 질문 화면으로 바로 이어집니다.') &&
    botLf.includes('② 사전 질문 화면 이어서 보기 →'),
    '카카오 체험 모달 4대 핵심 문구 및 액션 버튼 규격 일치'
  );
  // 닫기 버튼으로 닫힘
  E['btn-pe-kakao-modal-close'].click();
  assert(E['pe-kakao-preview-modal'].hidden === true, '모달 [닫기] 클릭 시 정상 닫힘');
  // 배경 클릭으로 닫힘
  E['btn-pe-gmt-cta-preview'].click();
  E['pe-kakao-preview-modal'].dispatchEvent({ type: 'click', target: E['pe-kakao-preview-modal'] });
  assert(E['pe-kakao-preview-modal'].hidden === true, '모달 배경(딤) 클릭 시 정상 닫힘');
  // '② 사전 질문 화면 이어서 보기 →' 클릭 시 tab2 보기 모드로 즉시 이동
  E['btn-pe-gmt-cta-preview'].click();
  E['btn-pe-kakao-goto-tab2'].click();
  assert(
    E['pe-kakao-preview-modal'].hidden === true && ST.selfEdit.activeTab === 'tab2' && ST.selfEdit.viewMode === 'preview',
    '[② 사전 질문 화면 이어서 보기 →] 클릭 시 모달 닫고 tab2 보기 화면으로 즉시 전환'
  );

  // ── [7] .gs 0바이트 무변경 · 정적 무결성 · V7.4 배지 ──
  logs.push('\n[7] .gs 0-Byte Integrity, Forbidden Words, Backticks & V7.4 Badge');
  assert(sha256Normalized('Backend_Proxy.gs') === '5A25B7FCE7822138B891DC96182145C35C8D67949F60DD03FDFBCFE5D6922662', 'Backend_Proxy.gs 0바이트 무변경');
  assert(sha256Normalized('Sheet_ControlTower_Magnifier.gs') === '9417FFA2586D2BD131F76929DB0494CB4CE374EF6CAE2A97B5983ED5D6A87278', 'Sheet_ControlTower_Magnifier.gs 0바이트 무변경');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + lbHtml + engSrc), '금지어 0건');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml), 'InterviewBot.html 공개 파일 API 키 노출 0건');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + lbHtml + engSrc), '구형 Gemini 1.5/2.0/2.5 텍스트 모델 참조 0건');
  assert(!/`/.test(readUtf8('Backend_Proxy.gs')) && !/`/.test(readUtf8('Sheet_ControlTower_Magnifier.gs')), '.gs 백틱 0건');
  assert(lbHtml.includes('고마워톡 조종석 <small>V7.4</small>') && lbHtml.includes('🚀 V7.4 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링'), '조종석 상단 배지 및 보조 안내 V7.4 갱신');

  logs.push('\n=== V7.4 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  console.log(logs.join('\n'));
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V7.4 TEST CRASH:', err);
  process.exit(1);
});
