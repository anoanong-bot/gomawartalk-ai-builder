/**
 * tests/test_v73_real_gomawartalk_preview_and_cockpit_cleanup.js
 * 고마워톡 V7.3 회귀 테스트:
 *   1) ?embed=partner_preview 카톡 공유 카드(썸네일+admin_title+admin_desc) · ↓ 브릿지 · 신청페이지 상단 브랜드 헤더 · admin_desc/1단 부제 독립
 *   2) 공유 프레임·브릿지·헤더 PNG 캡처 격리(data-html2canvas-ignore)
 *   3) InterviewBot 탭 1 보기 모드 2단 스티키 보라색 신청 바 + ^ 캠페인 정보 바텀시트, 수정 모드·탭 2~5 자동 숨김
 *   4) 하단 사진 박스 폐지 → 썸네일/1단/3단/4단 아코디언 내장 슬롯, V7.0 adminPreview 가드 유지
 *   5) cta_button 입력칸 5단 이동 + 스티키 버튼 문구 실시간 연동
 *   6) 조종석 썸네일 중복 조작부 삭제 · 영문 변수 꼬리표 제거 · JS 에러 0건
 *   7) .gs 0바이트 무변경 · 백틱/금지어/API 키 0건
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

function createSampleCampaign(title, channelName) {
  return {
    source_platform: 'NATIVE',
    meta: {
      schema_version: '2.0',
      brand_name: channelName || '청라미소치과',
      landing_style: 'empathy_story'
    },
    partner_info: {
      owner_name: '김원장',
      channel_name: channelName || '청라미소치과',
      current_plan: 'PRO'
    },
    brand_assets: {
      primary_color: '#1E3932',
      secondary_color: '#F6F5F0',
      design_theme: 'soft_card'
    },
    tab1_landing: {
      admin_title: title || '겨울 임플란트 정밀 상담',
      landing_style: 'empathy_story'
    },
    tab1_basic_settings: {
      channel_name: channelName || '청라미소치과',
      title_30chars: title || '겨울 임플란트 정밀 상담',
      description: '3D CT 정밀 진단으로 부담 없이 확인하세요',
      apply_btn_text: '무료 상담 신청하기',
      thumbnail_500x280: {
        badge: '선착순 1:1 진단',
        headline: '통증 걱정 없는 정밀 임플란트',
        subtext: '전문의가 직접 진단합니다',
        visual_image: null
      }
    },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'hero', tag: '겨울 특별 상담', title: '치과가 무서워 미루셨나요?', subtitle: '아프지 않게 1:1로 확인해 드립니다', visual_image: null },
        { step: 2, type: 'empathy', title: '이런 고민이 있으신가요?', items: [{ icon: 'alert', text: '어금니가 시려요' }, { icon: 'wallet', text: '비용이 걱정돼요' }], lead: '혼자 고민하지 마세요', bottom_quote: '정확한 진단이 먼저입니다' },
        { step: 3, type: 'solution', title: '3단계 안심 진료', points: ['1단계 CT 촬영', '2단계 맞춤 계획', '3단계 사후 관리'], visual_image: null },
        { step: 4, type: 'authority', title: '전문의 소개', profile: { name: '김원장', role: '통합치의학과 전문의', badges: ['서울대 치대 졸업', '임플란트 15년'], bio: '정직한 진료를 약속합니다', quote: '가족을 치료하는 마음으로' }, visual_image: null },
        { step: 5, type: 'cta', notice: '신청 즉시 카톡 안내가 발송됩니다', arrow_text: '아래 버튼을 눌러 10초 신청' }
      ]
    },
    tab3_application_form: {
      is_active: true,
      form_title: '간편 사전 진단 설문',
      form_guide_text: '정확한 안내를 위해 아래 1가지만 선택해 주세요.',
      questions: [
        {
          order: 1,
          type: 'MULTIPLE_CHOICE',
          required: true,
          question_text: '가장 고민되는 치아 부위는 어디인가요?',
          options: [
            { answer_text: '어금니 임플란트', actions_after_save: [{ action_type: 'TAG', operation: 'ATTACH', target: '어금니관심' }] },
            { answer_text: '앞니 심미 보철', actions_after_save: [{ action_type: 'TAG', operation: 'ATTACH', target: '앞니관심' }] }
          ]
        }
      ]
    },
    tab3_first_alimtalk: {
      template_id: 'tpl_fixed_001',
      template_name: '카카오 승인 접수 안내',
      header_text: '접수 확인 안내',
      template_image: 'https://cdn.example.com/kakao_approved_header.png',
      template_body: '#{이름}님, 신청이 정상 접수되었습니다.\n[안내 제목] #{안내제목}\n[예약 일시] #{예약일시}\n본 메시지는 카카오 승인 고정 템플릿입니다.',
      variables: {
        '안내제목': '겨울 임플란트 정밀 상담',
        '예약일시': '평일 오전 10시~오후 6시'
      },
      buttons: [{ name: '오시는 길 확인', url: 'https://map.example.com/miso' }]
    },
    tab4_interval_messages: {
      sequence: [
        {
          step: 1,
          timing: 'AFTER_1_DAY_0900',
          template_type: 'ALIMTALK',
          template_id: 'tpl_fixed_002',
          branches: [
            {
              priority: 1,
              condition_desc: '전체 신청자',
              template_id: 'tpl_fixed_002',
              template_body: '#{이름}님께 #{콘텐츠 제목} 자료를 보내드립니다.\n내용: #{콘텐츠 소개}',
              variables: {
                '콘텐츠 제목': '임플란트 관리 가이드',
                '콘텐츠 소개': '수술 후 3일간 주의사항 정리'
              },
              buttons: [{ name: '가이드 보기', url: 'https://miso.example.com/guide' }]
            }
          ]
        }
      ]
    },
    tab5_date_messages: []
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
    textContent: '',
    innerText: '',
    innerHTML: '',
    src: '',
    offsetHeight: 3200,
    offsetWidth: 1000,
    scrollHeight: 2100,
    clientWidth: 375,
    clientHeight: 640,
    naturalWidth: 1200,
    naturalHeight: 900,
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
      const list = listeners[ev && ev.type] || [];
      list.forEach(fn => fn(ev));
      return true;
    },
    appendChild(child) {
      if (child) { child.parentElement = el; el.children.push(child); }
      return child;
    },
    insertBefore(child) { return el.appendChild(child); },
    remove() {},
    focus() {},
    blur() {},
    click() { if (typeof el.onclick === 'function') el.onclick({ preventDefault() {}, stopPropagation() {} }); },
    scrollIntoView() {},
    getBoundingClientRect() { return { width: 375, height: 2100, left: 0, top: 0 }; },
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
  const editableNodes = [
    createMockElement('DIV', 't-head'),
    createMockElement('DIV', 'f-title')
  ];
  editableNodes.forEach(n => { n.setAttribute('contenteditable', 'true'); elMap[n.id] = n; });

  const getEl = id => {
    if (!elMap[id]) elMap[id] = createMockElement('DIV', id);
    return elMap[id];
  };
  ['main', 'tab1', 'thumb-frame-wrap', 'thumb', 't-visual-wrap', 't-visual-img', 't-poster-feather',
   't-logo-pad', 't-logo', 't-text-logo', 'thumb-placeholder-overlay', 'lz', 'lc'].forEach(getEl);

  const bodyEl = createMockElement('BODY', 'body');
  const rootEl = createMockElement('HTML', 'html');
  rootEl.clientWidth = 375;

  const postedToParent = [];
  let fetchCalls = 0;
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
    querySelectorAll(sel) {
      if (sel === '[contenteditable]') return editableNodes.filter(n => n.hasAttribute('contenteditable'));
      return [];
    },
    addEventListener() {}
  };

  const parentObj = {
    postMessage(msg, targetOrigin) {
      postedToParent.push({ msg, targetOrigin });
    }
  };

  const sandbox = {
    console, setTimeout, clearTimeout,
    requestAnimationFrame: cb => setTimeout(cb, 0),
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
    parent: parentObj,
    innerWidth: 375,
    window: null,
    ResizeObserver: function (cb) { this.observe = () => {}; this.disconnect = () => {}; this._cb = cb; },
    addEventListener(ev, fn) { if (ev === 'message') msgListeners.push(fn); },
    fetch: async () => { fetchCalls++; return { ok: true, json: async () => ({ ok: true }) }; }
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(presetCode, sandbox, { filename: 'IndustryPresets.js' });
  vm.runInContext(tplCode, sandbox, { filename: 'AlimtalkTemplates.js' });
  vm.runInContext(engCode, sandbox, { filename: 'RagInterviewEngine.js' });
  vm.runInContext(mainScript, sandbox, { filename: 'LandingBuilder.embed.js' });

  return {
    win: sandbox,
    LB: sandbox.LB,
    elMap,
    bodyEl,
    rootEl,
    editableNodes,
    postedToParent,
    getFetchCalls: () => fetchCalls,
    dispatchMessage: (origin, data) => msgListeners.forEach(fn => fn({ origin, data }))
  };
}

function loadInterviewBotSandbox(opts) {
  opts = opts || {};
  const botHtml = readUtf8('InterviewBot.html');
  const manualSrc = readUtf8('data/GomawartalkManual.js');
  const presetSrc = readUtf8('data/IndustryPresets.js');
  const tplSrc = readUtf8('data/AlimtalkTemplates.js');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');

  const scriptMatches = botHtml.match(/<script>([\s\S]*?)<\/script>/g) || [];
  const mainScript = scriptMatches[scriptMatches.length - 1].replace(/^<script>|<\/script>$/g, '');

  const elMap = {};
  const getEl = id => {
    if (!elMap[id]) elMap[id] = createMockElement('DIV', id);
    return elMap[id];
  };

  // Pre-create key DOM elements
  const iframePosted = [];
  const iframeEl = createMockElement('IFRAME', 'pe-landing-mirror-iframe');
  iframeEl.contentWindow = {
    postMessage(msg, targetOrigin) {
      iframePosted.push({ msg, targetOrigin });
    }
  };
  elMap['pe-landing-mirror-iframe'] = iframeEl;

  const peTabBtns = ['tab1', 'tab2', 'tab3', 'tab4', 'tab5'].map(k => {
    const b = createMockElement('BUTTON', 'pe-tab-btn-' + k);
    b.dataset.peTab = k;
    return b;
  });

  ['auth-gate', 'quota-blocked-gate', 'circuit-closed-gate', 'daily-free-exhausted-gate', 'phone-required-gate',
   'consult-app', 'kgm-chat-header', 'hdr-process-nav', 'hdr-proc-step0', 'hdr-proc-conn0', 'hdr-proc-step1', 'hdr-proc-conn', 'hdr-proc-step2',
   'hdr-bottom-gauge', 'stage-progress-fill', 'stage-progress-label', 'stage-progress-sub', 'stage-progress-top', 'q-course-bar',
   'hdr-mode-badge', 'hdr-progress-wrap', 'hdr-progress-num', 'partner-badge', 'btn-header-back', 'btn-top-campaign-hub', 'btn-top-ai-cfg',
   'kgm-workspace', 'chat-stream', 'bottom-action-sheet', 'stage-viewport', 'mobile-shell',
   'stage-hub', 'stage-self-edit', 'stage-intro', 'stage-mode', 'stage-brain', 'stage-quick',
   'stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5',
   'hub-card-list', 'hub-past-wrap', 'btn-hub-toggle-past', 'hub-past-list', 'hub-team-pill', 'btn-hub-new-campaign',
   'pe-forbidden-wrap', 'pe-editor-body', 'pe-top-control-bar', 'pe-tab-select', 'pe-mode-switch', 'btn-pe-mode-preview', 'btn-pe-mode-edit',
   'pe-preview-tab1', 'pe-edit-tab1', 'pe-mirror-wrap', 'pe-mirror-loading',
   'pe-preview-tab2', 'pe-edit-tab2', 'pe-preview-tab3', 'pe-edit-tab3', 'pe-preview-tab4', 'pe-edit-tab4', 'pe-preview-tab5', 'pe-edit-tab5',
   'pe-sec-landing', 'pe-sec-photos', 'pe-sec-form', 'pe-sec-alim-tab3', 'pe-sec-alim-tab4', 'pe-sec-alim-tab5',
   'pe-photo-file-input', 'pe-memo-accordion', 'btn-pe-memo-toggle', 'pe-memo-written-badge', 'pe-memo-acc-body', 'pe-additional-memo',
   'pe-bottom-action-bar', 'btn-pe-smart-cta', 'pe-paid-confirm-modal',
   's1-heading', 'sub-industry-input', 'sub-industry-box', 'flow-ai-panel', 'flow-ai-result', 'flow-ai-toggle-icon',
   'submit-done-card', 'summary-confirm-card', 'sector-grid', 'kakao-auth-overlay', 'kakao-auth-title', 'auth-status-box', 'btn-kakao-login',
   'pe-admin-title', 'pe-admin-title-cnt', 'pe-t1-desc', 'pe-t1-apply', 'pe-b1-tag', 'pe-b1-title', 'pe-b1-sub',
   'pe-b2-title', 'pe-b2-lead', 'pe-b2-quote', 'pe-b3-title', 'pe-b4-title', 'pe-b4-name', 'pe-b4-role', 'pe-b4-bio', 'pe-b4-badges', 'pe-b4-quote',
   'pe-b5-notice', 'pe-b5-arrow', 'pe-form-title', 'pe-form-guide'
  ].forEach(getEl);

  const lsMap = {};
  const ssMap = {};
  const msgListeners = [];

  const doc = {
    readyState: 'complete',
    body: createMockElement('BODY', 'body'),
    documentElement: createMockElement('HTML', 'html'),
    activeElement: null,
    createElement(tag) { return createMockElement(tag); },
    getElementById(id) { return getEl(id); },
    querySelector(sel) {
      if (!sel) return null;
      if (sel.startsWith('#')) {
        const clean = sel.slice(1).split(/[\s\[:.]/)[0];
        if (!sel.includes(' ')) return getEl(clean);
      }
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '[data-pe-tab]') return peTabBtns;
      return [];
    },
    addEventListener() {}
  };

  const searchStr = opts.search || '';
  const sandbox = {
    console, setTimeout, clearTimeout,
    requestAnimationFrame: cb => setTimeout(cb, 0),
    Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    URLSearchParams,
    AbortController: typeof AbortController !== 'undefined' ? AbortController : function () { this.signal = {}; this.abort = () => {}; },
    location: {
      protocol: 'https:',
      origin: 'https://anoanong-bot.github.io',
      hostname: 'anoanong-bot.github.io',
      pathname: '/gomawartalk-ai-builder/InterviewBot.html',
      search: searchStr,
      hash: '',
      href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html' + searchStr
    },
    history: { replaceState() {}, pushState() {} },
    localStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(lsMap, k) ? lsMap[k] : null),
      setItem: (k, v) => { lsMap[k] = String(v); },
      removeItem: k => { delete lsMap[k]; }
    },
    sessionStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(ssMap, k) ? ssMap[k] : null),
      setItem: (k, v) => { ssMap[k] = String(v); },
      removeItem: k => { delete ssMap[k]; }
    },
    navigator: { clipboard: { writeText: async () => {} } },
    scrollTo() {},
    document: doc,
    window: null,
    addEventListener(ev, fn) { if (ev === 'message') msgListeners.push(fn); },
    fetch: async () => ({ ok: true, json: async () => ({ ok: true }) })
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(manualSrc, sandbox, { filename: 'GomawartalkManual.js' });
  vm.runInContext(presetSrc, sandbox, { filename: 'IndustryPresets.js' });
  vm.runInContext(tplSrc, sandbox, { filename: 'AlimtalkTemplates.js' });
  vm.runInContext(engSrc, sandbox, { filename: 'RagInterviewEngine.js' });

  // Inject mock backend handlers on RagInterviewEngine.Toss before InterviewBot boots
  if (opts.onConfigureToss) {
    opts.onConfigureToss(sandbox.RagInterviewEngine.Toss);
  }

  vm.runInContext(mainScript, sandbox, { filename: 'InterviewBot.v62.js' });

  return {
    win: sandbox,
    BOT: sandbox.BOT,
    ST: sandbox.BOT.state(),
    elMap,
    peTabBtns,
    iframeEl,
    iframePosted,
    dispatchMessage: (origin, data) => msgListeners.forEach(fn => fn({ origin, data }))
  };
}

function extractInlineScript(html) {
  const idx = html.lastIndexOf('<script>');
  const end = html.indexOf('</script>', idx);
  if (idx === -1 || end === -1) throw new Error('Inline script not found');
  return html.slice(idx + 8, end);
}

function makeFakeElement(tag, id) {
  const attrs = {};
  const cls = new Set();
  const listeners = {};
  const styleProps = {};
  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    id: id || '',
    value: '',
    checked: false,
    disabled: false,
    hidden: false,
    innerHTML: '',
    textContent: '',
    innerText: '',
    dataset: {},
    offsetHeight: 2400,
    offsetWidth: 360,
    scrollHeight: 2400,
    scrollTop: 0,
    children: [],
    style: new Proxy(styleProps, {
      set(t, k, v) { t[k] = String(v); return true; },
      get(t, k) {
        if (k === 'setProperty') return (prop, val) => { t[prop] = String(val); };
        if (k === 'removeProperty') return prop => { delete t[prop]; };
        return t[k] || '';
      }
    }),
    classList: {
      add(...cs) { cs.forEach(c => c && cls.add(c)); },
      remove(...cs) { cs.forEach(c => c && cls.delete(c)); },
      toggle(c, force) {
        if (force === undefined) { if (cls.has(c)) cls.delete(c); else cls.add(c); }
        else if (force) cls.add(c);
        else cls.delete(c);
        return cls.has(c);
      },
      contains(c) { return cls.has(c); }
    },
    setAttribute(k, v) {
      attrs[k] = String(v);
      if (k === 'class') String(v).split(/\s+/).forEach(c => c && cls.add(c));
    },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; },
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k); },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    removeEventListener(ev, fn) { if (listeners[ev]) listeners[ev] = listeners[ev].filter(f => f !== fn); },
    dispatchEvent(ev) {
      const list = listeners[ev && ev.type] || [];
      list.forEach(fn => fn(ev));
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    appendChild(child) { this.children.push(child); return child; },
    remove() {},
    focus() {},
    click() {},
    scrollIntoView() {},
    getContext() {
      const grad = { addColorStop() {} };
      return {
        fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, font: '', textAlign: '', textBaseline: '',
        createLinearGradient() { return grad; },
        createRadialGradient() { return grad; },
        fillRect() {}, strokeRect() {}, clearRect() {}, beginPath() {}, closePath() {},
        arc() {}, ellipse() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {},
        fill() {}, stroke() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
        fillText() {}, measureText() { return { width: 100 }; }, drawImage() {}, roundRect() {}
      };
    },
    toDataURL() { return 'data:image/png;base64,iVBORw0KGgo='; },
    getBoundingClientRect() { return { top: 0, left: 0, bottom: this.offsetHeight || 200, right: this.offsetWidth || 360, width: this.offsetWidth || 360, height: this.offsetHeight || 200 }; }
  };
  return el;
}

function loadLandingBuilderSandbox(opts) {
  opts = opts || {};
  const isEmbed = !!opts.embed;
  const clientWidth = Number(opts.clientWidth) || 360;
  const elMap = {};
  const ids = [
    'nav', 'side', 'side-edge-toggle', 'tabbar', 'main', 'ws-admin', 'tab1',
    'tab1-row1-grid', 'tab1-row2-workspace', 'tab1-thumb-card', 'tab1-landing-preview-col',
    'tab1-cockpit-panel', 'cockpit-sec-style-theme', 'cockpit-sec-logo', 'cockpit-sec-export',
    'thumb-frame-wrap', 'thumb', 't-head', 'f-thumb-head', 't-visual-wrap', 't-visual-img',
    't-poster-feather', 't-logo-pad', 't-logo', 't-text-logo', 'thumb-must-badge',
    'thumb-placeholder-overlay', 'thumb-ph-prompt',
    'f-title', 'f-desc', 'f-apply', 'f-cancel', 'title-counter', 'btn-trim-admin-title',
    'lz', 'lc', 'persuasion-style-bar', 'sel-design-theme',
    'c-primary', 'c-primary-hex', 'c-secondary', 'c-secondary-hex', 'hex-contrast-pill',
    'btn-color-lock', 'p-channel', 'p-owner', 'p-chid', 'p-plan', 'proxy-url',
    'intake', 'toasts', 'qa-postit-banner', 'partner-diff-banner', 'ext-platform-banner',
    'quick-mode-banner', 'cloud-dirty-dot', 'btn-cloud-save-final', 'cloud-save-btn-label',
    'visual-slot-studio-modal', 'vstudio-title', 'vstudio-must-badge', 'vstudio-ratio-bar',
    'vstudio-ratio-fixed', 'vstudio-b4-layout-seg', 'vstudio-frame', 'vstudio-img',
    'vstudio-empty-hint', 'vstudio-adjust-status', 'vstudio-prompt-ko', 'studio-ratio-sync-hint',
    'btn-vstudio-toggle-vis', 'btn-vstudio-copy-prompt', 'vstudio-must-chips',
    'cockpit-logo-preview-img', 'cockpit-logo-preview-empty', 'cockpit-logo-status-text',
    'cockpit-logo-orig-badge', 'btn-logo-restore-partner', 'logo-shape-badge', 'logo-auto-clean',
    'tab1-partner-draft-card', 'tab1-partner-draft-body', 't1-assets-count-badge',
    't1-direction-brief-view', 't1-partner-draft-text-wrap', 'must-use-gallery-list', 'reference-gallery-list',
    'cnt-tab4', 'cnt-tab5', 'nav-wz', 'nav-wz-text', 'psb-flow-strip', 'psb-source-pill', 'psb-custom-badge', 'btn-psb-preserve'
  ];
  ids.forEach(id => { elMap[id] = makeFakeElement('DIV', id); });
  elMap['sel-design-theme'].value = 'soft_card';
  elMap['c-primary'].value = '#4F46E5';
  elMap['c-primary-hex'].value = '#4F46E5';
  elMap['c-secondary'].value = '#EEF2FF';
  elMap['c-secondary-hex'].value = '#EEF2FF';
  elMap['lc'].offsetHeight = 5200;

  const lblNodes = [makeFakeElement('DIV'), makeFakeElement('DIV')];
  const rootEl = makeFakeElement('HTML');
  rootEl.clientWidth = clientWidth;
  const bodyEl = makeFakeElement('BODY');
  const winListeners = {};
  const postedToParent = [];

  const getOrMakeEl = id => {
    if (!id) return null;
    if (!elMap[id]) elMap[id] = makeFakeElement('DIV', id);
    return elMap[id];
  };
  const doc = {
    documentElement: rootEl,
    body: bodyEl,
    activeElement: null,
    getElementById(id) { return getOrMakeEl(id); },
    querySelector(sel) {
      if (sel && sel.startsWith('#')) {
        const clean = sel.slice(1).split(/[\s.[\]:>]/)[0];
        if (opts.nullIds && opts.nullIds.indexOf(clean) !== -1) return null;
        if (clean.startsWith('cockpit-sec-slots') || clean.startsWith('cockpit-slot') || clean.startsWith('cockpit-mini') || clean.startsWith('cockpit-ratio') || clean.startsWith('cockpit-must')) {
          return null; // Explicitly verify null-safety after V6.3 removed #cockpit-sec-slots!
        }
        return getOrMakeEl(clean);
      }
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '.embed-preview-section-lbl') return lblNodes;
      return [];
    },
    createElement(tag) { return makeFakeElement(tag); },
    addEventListener() {},
    removeEventListener() {}
  };

  const sandbox = {
    console,
    Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout(fn) { return 1; },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {},
    requestAnimationFrame(fn) { if (typeof fn === 'function') fn(); return 1; },
    URL: global.URL,
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    location: {
      protocol: 'https:',
      origin: 'https://anoanong-bot.github.io',
      href: isEmbed
        ? 'https://anoanong-bot.github.io/gomawartalk-ai-builder/LandingBuilder.html?embed=partner_preview'
        : 'https://anoanong-bot.github.io/gomawartalk-ai-builder/LandingBuilder.html',
      search: isEmbed ? '?embed=partner_preview' : '',
      hash: ''
    },
    navigator: { clipboard: { writeText: async () => {} } },
    document: doc,
    innerWidth: clientWidth,
    innerHeight: 800,
    ResizeObserver: null,
    fetch: async () => ({ ok: true, json: async () => ({}) }),
    addEventListener(ev, fn) { (winListeners[ev] = winListeners[ev] || []).push(fn); },
    removeEventListener() {},
    parent: {
      postMessage(msg, targetOrigin) {
        postedToParent.push({ msg, targetOrigin });
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);

  vm.runInContext(manualSrc, sandbox);
  vm.runInContext(alimSrc, sandbox);
  vm.runInContext(presetSrc, sandbox);
  vm.runInContext(ragSrc, sandbox);
  vm.runInContext(extractInlineScript(lbHtml), sandbox);

  return {
    LB: sandbox.window.LB,
    elMap,
    rootEl,
    bodyEl,
    lblNodes,
    postedToParent,
    setClientWidth(w) {
      rootEl.clientWidth = w;
      sandbox.innerWidth = w;
    },
    dispatchMessage(origin, data) {
      (winListeners['message'] || []).forEach(fn => fn({ origin, data }));
    }
  };
}

// ───────────────────────── V7.3 전용 로더 (비-embed LandingBuilder, 조종석 런타임 안전성 검증용) ─────────────────────────
const ragSrc = readUtf8('engines/RagInterviewEngine.js');
const manualSrc = readUtf8('data/GomawartalkManual.js');
const alimSrc = readUtf8('data/AlimtalkTemplates.js');
const presetSrc = readUtf8('data/IndustryPresets.js');
const lbHtml = readUtf8('LandingBuilder.html');

function sha256Normalized(rel) {
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(readUtf8(rel).replace(/\r\n/g, '\n')).digest('hex').toUpperCase();
}

function stripTags(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '\n');
}

async function run() {
  logs.push('=== V7.3 Real Gomawartalk Preview (Kakao Share Card · 2-Tier GMT Bar) & Cockpit Cleanup Verification Suite ===');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const botLf = botHtml.replace(/\r\n/g, '\n');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');

  // ── [0] 정적 무결성 ──
  logs.push('\n[0] Static Integrity & V8 Compilation');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + lbHtml + engSrc), '금지어 0건');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml), 'InterviewBot.html 공개 파일 API 키 노출 0건');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + lbHtml + engSrc), '구형 Gemini 1.5/2.0/2.5 텍스트 모델 참조 0건');
  assert(!/`/.test(readUtf8('Backend_Proxy.gs')) && !/`/.test(readUtf8('Sheet_ControlTower_Magnifier.gs')), '.gs 백틱 0건');
  assert(sha256Normalized('Backend_Proxy.gs') === '5A25B7FCE7822138B891DC96182145C35C8D67949F60DD03FDFBCFE5D6922662', 'Backend_Proxy.gs V7.2 대비 0바이트 무변경');
  assert(sha256Normalized('Sheet_ControlTower_Magnifier.gs') === '9417FFA2586D2BD131F76929DB0494CB4CE374EF6CAE2A97B5983ED5D6A87278', 'Sheet_ControlTower_Magnifier.gs V7.2 대비 0바이트 무변경');
  assert(lbHtml.includes('고마워톡 조종석 <small>V7.4</small>') && lbHtml.includes('🚀 V7.4 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링'), '조종석 상단 배지 및 보조 안내 V7.4');
  let botOk = false; let lbOk = false;
  try { const b = botHtml.match(/<script>([\s\S]*?)<\/script>/g); new vm.Script(b[b.length - 1].replace(/^<script>|<\/script>$/g, ''), { filename: 'bot.js' }); botOk = true; } catch (e) { logs.push('  [ERR] ' + e.message); }
  try { const l = lbHtml.match(/<script>([\s\S]*?)<\/script>/g); new vm.Script(l[l.length - 1].replace(/^<script>|<\/script>$/g, ''), { filename: 'lb.js' }); lbOk = true; } catch (e) { logs.push('  [ERR] ' + e.message); }
  assert(botOk && lbOk, '두 HTML 인라인 스크립트 V8 컴파일 성공');
  assert(!/`/.test(botHtml.slice(botHtml.indexOf('function renderPartnerSelfEditPhotos()'), botHtml.indexOf('function collectPartnerSelfEditPatch()'))), 'V7.3 신규 InterviewBot 코드 백틱 0건');

  // ── [1] 카톡 공유 카드 · 브릿지 · 상단 브랜드 헤더 (정적) ──
  logs.push('\n[1] LandingBuilder 카톡 공유 카드 · ↓ 브릿지 · 브랜드 헤더');
  assert(lbHtml.includes('id="pe-preview-title-thumb"') && lbHtml.includes('썸네일 · 카톡 공유'), '상단 섹션 라벨 [썸네일 · 카톡 공유]');
  assert(/body\.embed-partner-preview \.pe-kk-chat\{[^}]*background:#B2C7D9;padding:16px;border-radius:16px/.test(lbHtml), '카톡 채팅방 배경 #B2C7D9 / padding 16px / radius 16px');
  assert(/\.pe-kk-card\{background:#FFFFFF;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba\(15,23,42,0\.08\)\}/.test(lbHtml), '흰색 카톡 공유 말풍선 카드 규격');
  assert(/\.pe-kk-meta\{[^}]*padding:12px 14px/.test(lbHtml) && /\.pe-kk-desc\{color:#64748B;font-size:13px/.test(lbHtml) && /\.pe-kk-domain\{color:#94A3B8;font-size:11\.5px/.test(lbHtml) && lbHtml.includes('>gomawartalk.com<'), '하단 텍스트 영역(제목·회색 설명·도메인 gomawartalk.com) 규격');
  assert(lbHtml.includes('id="gmt-click-bridge"') && lbHtml.includes('class="gmt-click-chip">클릭<') && lbHtml.includes('class="gmt-click-arrow" aria-hidden="true">↓<'), 'V7.4 클릭 터치 파동 브릿지 + 아래 화살표');
  assert(/\.pe-app-header\{display:flex!important;height:48px;background:#FFFFFF;border:none;border-bottom:1px solid #F1F5F9;border-radius:0;padding:0 16px;align-items:center;justify-content:space-between/.test(lbHtml), '신청페이지 상단 브랜드 헤더 48px 흰색 규격');
  assert(/\.pe-app-profile\{[^}]*width:30px;height:30px;border-radius:50%;background:#F1F5F9/.test(lbHtml) && lbHtml.includes('id="pe-app-brand"') && lbHtml.includes('class="pe-app-profile"'), '우측 회색 원형 고객 프로필 아이콘 30px + 브랜드명 슬롯');
  // PNG 격리
  const kkMetaTag = lbHtml.match(/<div class="pe-kk-meta"[^>]*>/)[0];
  const bridgeTag = lbHtml.match(/<div class="gmt-click-bridge"[^>]*>/)[0];
  const hdrTag = lbHtml.match(/<div class="pe-app-header"[^>]*>/)[0];
  assert([kkMetaTag, bridgeTag, hdrTag].every(tg => tg.includes('data-html2canvas-ignore="true"')), '카톡 텍스트·브릿지·상단 헤더 모두 data-html2canvas-ignore="true"');
  assert(/\.pe-kk-meta,\.gmt-click-bridge,\.gmt-phone-statusbar,\.pe-app-header\{display:none\}/.test(lbHtml), '조종석(비 embed)에서는 embed 전용 요소 모두 display:none (PNG 오염 0)');
  const thumbStart = lbHtml.indexOf('<div id="thumb">');
  const kkMetaIdx = lbHtml.indexOf('id="pe-kk-meta"');
  const lcIdx = lbHtml.indexOf('<div id="lc" class="landing-canvas-1000">');
  assert(thumbStart > 0 && kkMetaIdx > thumbStart && lbHtml.indexOf('id="pe-kk-chat"') < lbHtml.indexOf('id="thumb-frame-wrap"'), '카톡 배경 래퍼는 #thumb 바깥, 공유 텍스트는 #thumb 뒤 별도 노드');
  assert(lbHtml.indexOf('id="pe-app-header"') < lbHtml.indexOf('<div id="lz">') && lbHtml.indexOf('id="pe-app-header"') < lcIdx && lbHtml.indexOf('id="gmt-click-bridge"') < lbHtml.indexOf('id="gmt-phone-frame"'), '브릿지·헤더는 #lc 바깥(신청페이지 프레임 직전)에 배치');
  assert(lbHtml.includes("captureThumbnail500x280('thumb'") && lbHtml.includes("captureLanding1000px('lc'"), 'PNG 추출 캡처 대상은 #thumb / #lc 로 한정');

  // ── [1] 런타임: 카톡 카드 바인딩 + admin_desc / 1단 부제 독립 ──
  const camp = createSampleCampaign('겨울 임플란트 정밀 상담', '청라미소치과');
  const lbEmb = loadLandingBuilderEmbedSandbox();
  lbEmb.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_RENDER', campaign: camp });
  assert(lbEmb.elMap['pe-kk-title'].textContent === '겨울 임플란트 정밀 상담', '카톡 카드 굵은 제목 = admin_title 실시간 바인딩');
  assert(lbEmb.elMap['pe-kk-desc'].textContent === '3D CT 정밀 진단으로 부담 없이 확인하세요', '카톡 카드 회색 설명 = admin_desc(설명문구) 바인딩');
  assert(lbEmb.elMap['pe-app-brand'].textContent === '청라미소치과', '상단 브랜드 헤더 브랜드명 바인딩');
  const stA = lbEmb.LB.state();
  assert(stA.t1.desc === '3D CT 정밀 진단으로 부담 없이 확인하세요' && stA.t2.blocks[0].subtitle === '아프지 않게 1:1로 확인해 드립니다', 'admin_desc 와 1단 부제(sub_title)는 서로 덮어쓰지 않고 독립 유지');
  const camp2 = createSampleCampaign('겨울 임플란트 정밀 상담', '청라미소치과');
  camp2.tab1_basic_settings.description = '';
  lbEmb.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_RENDER', campaign: camp2 });
  assert(lbEmb.elMap['pe-kk-desc'].textContent === '여기를 눌러 내용을 확인하세요.', '설명문구가 비면 기본 안내 문구 표시');
  const stB = lbEmb.LB.state();
  assert(stB.t2.blocks[0].subtitle === '아프지 않게 1:1로 확인해 드립니다', '설명문구가 비어도 1단 부제는 자동 덮어쓰기 0건');
  lbEmb.LB.notifyPartnerPreviewHeight(true);
  const hMsg = lbEmb.postedToParent.filter(m => m.msg && m.msg.type === 'GMT_PARTNER_PREVIEW_HEIGHT').pop();
  assert(hMsg && hMsg.msg.sectionOffsets && typeof hMsg.msg.sectionOffsets === 'object' && ('thumb' in hMsg.msg.sectionOffsets), 'applyPartnerPreviewResponsiveScale 직후 sectionOffsets{thumb,sec1~5} 전달');
  assert(lbHtml.includes('const lzEl = $(\'#lz\')') && /function collectPartnerPreviewSectionAnchors\(\)[\s\S]*getBoundingClientRect/.test(lbHtml), 'sectionOffsets 는 getBoundingClientRect 실제 시각 좌표 기반');

  // ── [2][3][5] InterviewBot 2단 스티키 · 사진 슬롯 · cta_button 이동 ──
  logs.push('\n[2] InterviewBot 2단 스티키 고마워톡 하단 바 & ^ 정보 바텀시트');
  assert(/#pe-gmt-preview-bar \{ background: #FFFFFF; border-top: 1px solid #E5E7EB; padding: 12px 12px 8px; display: flex; align-items: center; gap: 10px; \}/.test(botLf), '하단 바 흰색 규격');
  assert(/#btn-pe-gmt-info-toggle \{ width: 44px; height: 44px;[^}]*border-radius: 50%;[^}]*border: 1px solid #E2E8F0/.test(botLf), '좌측 44px 원형 토글 버튼');
  assert(/#btn-pe-gmt-cta-preview \{ position: relative; flex: 1; height: 46px;[^}]*border-radius: 10px; background: #7C3AED; color: #FFFFFF; font-weight: 700/.test(botLf), '우측 보라색 CTA(#7C3AED, 46px, radius 10px)');
  assert(/\.pe-gmt-kakao-badge \{[^}]*background: #FEE500; color: #191919; font-size: 11px; font-weight: 700; border-radius: 999px; padding: 2px 8px/.test(botLf) && botLf.includes('카카오 로그인</span>'), '노란 카카오 로그인 플로팅 배지');
  assert(/#pe-gmt-info-drawer \{[^}]*border-radius: 18px 18px 0 0; border-top: 1px solid #E2E8F0; box-shadow: 0 -8px 24px rgba\(15,23,42,0\.08\); padding: 10px 16px 14px;/.test(botLf) && /\.pe-gmt-handle \{ width: 40px; height: 4px; border-radius: 999px; background: #E2E8F0; margin: 0 auto 12px; \}/.test(botLf), '바텀시트 및 상단 핸들 바 규격');
  assert(/#stage-self-edit \.pe-mirror-wrap \{\n  padding-bottom: 0;/.test(botLf), 'V7.4 .pe-mirror-wrap 하단 공백 0px 도킹');
  assert(botLf.includes('id="pe-sticky-footer"') && botLf.indexOf('id="pe-gmt-preview-bar"') < botLf.indexOf('id="pe-sticky-footer"') && botLf.includes('조회수 0회 · 신청자 0명 · '), '파트너 제출 바 위 스마트폰 하단 베젤 + 메타 줄');
  ['좋아요', '댓글', '공유', '신고'].forEach(w => assert(botLf.includes('</svg>' + w + '</button>'), '아이콘 액션 [' + w + '] 라인 SVG 배치'));
  assert(botLf.includes('id="pe-kakao-preview-modal"') && botLf.includes('고객 화면에 표시되는 기본 메뉴 미리보기입니다.'), 'V7.4 중앙 카카오 체험 모달 + 기본 메뉴 토스트');

  const sbEdit = loadInterviewBotSandbox({
    search: '?edit=FILE_V73',
    onConfigureToss: (Toss) => {
      Toss.verifyUserAndQuota = async () => ({
        ok: true, verified: true, userToken: 'TOK73',
        user: { kakao_user_id: 'K73', name: '김원장', kakaoNickname: '미소닉', channelName: '청라미소치과', role: '마스터', phone: '01012345678' },
        quota: { tier: 'Pro', limit: 10, used: 1, remaining: 9, allowed: true }
      });
      Toss.getPartnerCampaign = async (_u, body) => ({ ok: true, fileId: body.fileId, campaign: camp, rowMeta: { settingStatus: '결제·세팅요청' } });
      Toss.listPartnerCampaigns = async () => { throw new Error('must not be called'); };
    }
  });
  await sbEdit.BOT.verifyUserAndQuotaWithBackend({ code: 'AUTH_V73' });
  const E = sbEdit.elMap;
  assert(sbEdit.ST.selfEdit.activeTab === 'tab1' && sbEdit.ST.selfEdit.viewMode === 'preview', '탭 1 보기 모드 진입');
  assert(E['pe-gmt-preview-bar'].hidden === false, '탭 1 + 보기 모드: #pe-gmt-preview-bar 노출');
  E['pe-t1-apply'].value = '무료 상담 신청하기';
  E['pe-editor-body'].dispatchEvent({ type: 'input', target: E['pe-t1-apply'] });
  assert(E['pe-gmt-cta-label'].textContent === '무료 상담 신청하기', '보라색 버튼 문구 = cta_button 현재값 연동');
  E['pe-t1-apply'].value = '지금 3초 신청';
  E['pe-editor-body'].dispatchEvent({ type: 'input', target: E['pe-t1-apply'] });
  assert(E['pe-gmt-cta-label'].textContent === '지금 3초 신청', 'cta_button 입력 즉시 2단 스티키 보라색 버튼 문구 갱신');
  E['pe-admin-title'].value = '새 타이틀 문구';
  E['pe-editor-body'].dispatchEvent({ type: 'input', target: E['pe-admin-title'] });
  assert(E['pe-gmt-drawer-title'].textContent === '새 타이틀 문구', '바텀시트 제목 = admin_title 실시간 반영');
  assert(E['pe-gmt-info-drawer'].hidden === true, '초기에는 바텀시트 닫힘');
  E['btn-pe-gmt-info-toggle'].click();
  assert(E['pe-gmt-info-drawer'].hidden === false && sbEdit.ST.selfEdit.gmtInfoOpen === true, '^ 클릭 → 캠페인 기본 정보 바텀시트 열림');
  assert(E['pe-gmt-toggle-icon'].innerHTML.includes('M6 9l6 6 6-6'), '열림 상태 아이콘 v(아래 화살표)로 전환');
  assert(/^조회수 0회 · 신청자 0명 · \d{4}\. \d{2}\. \d{2}$/.test(E['pe-gmt-drawer-meta'].textContent), '메타 줄: 조회수 0회 · 신청자 0명 · YYYY. MM. DD');
  E['btn-pe-gmt-info-toggle'].click();
  assert(E['pe-gmt-info-drawer'].hidden === true && E['pe-gmt-toggle-icon'].innerHTML.includes('M6 15l6-6 6 6'), 'v 버튼 재클릭 → 시트 닫힘 + 아이콘 ^ 복귀');
  E['btn-pe-gmt-info-toggle'].click();
  E['btn-pe-gmt-drawer-close'].click();
  assert(E['pe-gmt-info-drawer'].hidden === true, '✕ 닫기 버튼으로 시트 닫힘');
  E['btn-pe-gmt-info-toggle'].click();
  sbEdit.BOT.setPartnerEditViewMode('edit');
  assert(E['pe-gmt-preview-bar'].hidden === true && E['pe-gmt-info-drawer'].hidden === true, '수정 모드 전환 시 바텀시트 닫고 #pe-gmt-preview-bar 즉시 숨김');
  sbEdit.BOT.setPartnerEditViewMode('preview');
  assert(E['pe-gmt-preview-bar'].hidden === false, '다시 보기 모드 → 재노출');
  E['btn-pe-gmt-info-toggle'].click();
  ['tab2', 'tab3', 'tab4', 'tab5'].forEach(tk => {
    sbEdit.BOT.switchPartnerEditTab(tk);
    assert(E['pe-gmt-preview-bar'].hidden === true && E['pe-gmt-info-drawer'].hidden === true, '탭 ' + tk + ' 이동 시 하단 바·시트 자동 숨김');
  });
  sbEdit.BOT.switchPartnerEditTab('tab1');
  assert(E['pe-gmt-preview-bar'].hidden === false, '탭 1 복귀 시 재노출');
  assert(/\$\('#btn-pe-gmt-cta-preview'\)\.onclick = e => \{\s*if \(e && e\.preventDefault\) e\.preventDefault\(\);\s*openPartnerKakaoPreviewModal\(\);/.test(botLf) && !/btn-pe-gmt-cta-preview[\s\S]{0,200}executePartnerRequestSetting/.test(botLf), '보라색 미리보기 버튼은 실제 세팅 제출 없이 중앙 카카오 체험 모달만 오픈');

  logs.push('\n[3-5] 수정 모드: 사진 슬롯 내장 · 설명문구 · 5단 신청 버튼 이동');
  assert(!botHtml.includes('본인 실사 사진 직접 교체') && !botHtml.includes('업로드 시 자동 리사이징·압축') && !botHtml.includes('pe-photo-card') && !botHtml.includes('id="pe-sec-photos"') && !botHtml.includes('새 사진으로 교체'), '하단 별도 2×2 사진 박스·기술 문구·구형 파란 버튼 문구 완전 삭제');
  const editHtml = E['pe-sec-landing'].innerHTML;
  const accIdx = k => editHtml.indexOf('data-pe-section="' + k + '"');
  const slotIdx = k => editHtml.indexOf('data-pe-photo-slot="' + k + '"');
  assert(editHtml.includes('<summary class="pe-acc-summary">썸네일 · 카톡 공유</summary>') && !editHtml.includes('썸네일 · 기본 제목'), '[썸네일 · 카톡 공유] 헤더로 변경 (보기 모드와 1:1)');
  assert(accIdx('thumb') < slotIdx('thumb') && slotIdx('thumb') < accIdx('sec1') && accIdx('sec1') < slotIdx('block1') && slotIdx('block1') < accIdx('sec2') && accIdx('sec2') < accIdx('sec3') && accIdx('sec3') < slotIdx('block3') && slotIdx('block3') < accIdx('sec4') && accIdx('sec4') < slotIdx('block4') && slotIdx('block4') < accIdx('sec5'), '사진 슬롯 4종이 썸네일/1단/3단/4단 아코디언 최상단에 배치, 2단·5단은 슬롯 없음');
  const secSlice = (a, b) => editHtml.slice(editHtml.indexOf('data-pe-section="' + a + '"'), b ? editHtml.indexOf('data-pe-section="' + b + '"') : undefined);
  assert(!secSlice('sec2', 'sec3').includes('data-pe-photo-slot') && !secSlice('sec5').includes('data-pe-photo-slot'), '2단·5단 사진 슬롯 없음');
  const thumbSec = secSlice('thumb', 'sec1');
  assert(thumbSec.includes('for="pe-admin-title">타이틀') && thumbSec.includes('for="pe-t1-desc">설명문구') && thumbSec.includes('카톡 공유 카드 제목 아래에 보이는 설명'), '썸네일 아코디언: 타이틀 + 설명문구');
  assert(!thumbSec.includes('id="pe-t1-apply"'), '신청 버튼 문구 입력칸이 썸네일 아코디언에서 제거됨');
  const sec5 = secSlice('sec5');
  assert(sec5.includes('id="pe-t1-apply"') && sec5.includes('하단 신청 버튼 문구') && sec5.indexOf('id="pe-b5-notice"') < sec5.indexOf('id="pe-t1-apply"') && sec5.indexOf('id="pe-b5-arrow"') < sec5.indexOf('id="pe-t1-apply"'), '5단 신청 안내 맨 마지막에 하단 신청 버튼 문구(cta_button) 입력칸 배치 (DOM id 보존)');
  assert(sec5.indexOf('id="pe-t1-apply"') > 0 && /apply_btn_text: \$\('#pe-t1-apply'\)/.test(botLf), 'cta_button 저장 바인딩(apply_btn_text) 보존');
  const photoFn = botLf.slice(botLf.indexOf('function renderPartnerSelfEditPhotos()'), botLf.indexOf('function formatPartnerGmtDate'));
  assert(photoFn.includes('pe-slot-card') && photoFn.includes('pe-slot-thumb') && photoFn.includes('data-pe-photo-pick') && photoFn.includes('사진 교체</button>') && photoFn.includes('공유 썸네일 사진') && photoFn.includes('카톡 링크 공유 시 보이는 사진') && photoFn.includes('신청페이지 맨 위 대표 사진') && photoFn.includes('상품·서비스·현장 소개 사진') && photoFn.includes('매장·브랜드·운영자 소개 사진'), '슬림 가로 1줄 사진 카드(64×64 미리보기 + 명칭·위치 안내 + 사진 교체)');
  assert(/\.pe-slot-thumb \{ width: 64px; height: 64px;/.test(botLf) && /\.pe-slot-btn \{[^}]*background: #182232; border: 1px solid #CBD5E1/.test(botLf), '64×64 미리보기 / #182232 + #CBD5E1 보더 단정한 사진 교체 버튼');
  assert(botLf.includes("ST.selfEdit.replacedPhotos[ST.selfEdit.pendingPhotoKey] = res.dataUrl") && botLf.includes('compressImageOnCanvas(f, 1200, 0.84, false)') && /\$\('#pe-sec-landing'\)\.addEventListener\('click'[\s\S]{0,300}data-pe-photo-pick/.test(botLf), '업로드·압축·교체 로직 100% 보존 (섹션 내장 위임 클릭 바인딩)');
  assert(botLf.includes("if (ST.selfEdit && ST.selfEdit.adminPreview) {\n    return openAdminReadOnlyPreviewModal();") && botLf.includes('adminPreview: false'), 'V7.0 운영자 읽기·체험(adminPreview) 제출 잠금 가드 보존');
  // 런타임: adminPreview: true 시 사진 교체 클릭 차단
  sbEdit.ST.selfEdit.adminPreview = true;
  sbEdit.ST.selfEdit.pendingPhotoKey = '';
  let fileInputClicked = false;
  E['pe-photo-file-input'].click = () => { fileInputClicked = true; };
  E['pe-paid-confirm-modal'].hidden = true;
  E['pe-sec-landing'].dispatchEvent({
    type: 'click',
    target: { closest: sel => (sel === '[data-pe-photo-pick]' ? { dataset: { pePhotoPick: 'thumb' } } : null) }
  });
  assert(!fileInputClicked && sbEdit.ST.selfEdit.pendingPhotoKey === '' && E['pe-paid-confirm-modal'].hidden === false, '런타임: adminPreview=true 상태에서 [사진 교체] 클릭 시 업로드 차단 + 읽기 전용 모달 오픈');
  sbEdit.ST.selfEdit.adminPreview = false;
  sbEdit.BOT.renderPartnerSelfEditPhotos();
  assert(true, 'renderPartnerSelfEditPhotos() 슬롯 호스트 미존재 환경에서도 예외 0건');

  // ── [4][6] 조종석 정리 ──
  logs.push('\n[6] LandingBuilder 조종석 정리 (불필요 조작부 · 영문 꼬리표)');
  const cardStart = lbHtml.indexOf('<div class="card" id="tab1-thumb-card">');
  const cardEnd = lbHtml.indexOf('<div class="card" id="tab1-admin-text-card">');
  const thumbCard = lbHtml.slice(cardStart, cardEnd);
  const hiddenStart = thumbCard.indexOf('id="thumb-internal-nodes"');
  const visibleThumbCard = thumbCard.slice(0, hiddenStart) + thumbCard.slice(thumbCard.indexOf('</textarea>', hiddenStart));
  const hiddenWrap = thumbCard.slice(hiddenStart, thumbCard.indexOf('</textarea>', hiddenStart) + 120);
  assert(thumbCard.includes('<h3>썸네일</h3>') && !/썸네일 미리보기 &amp; 조작|500×280px · 16:9|Pretendard 단일 서체/.test(thumbCard), '썸네일 카드 타이틀 [썸네일]만 남김 (구형 배지 3종 삭제)');
  assert(!/썸네일 타이틀 편집|2줄 완결형|핵심어/.test(thumbCard), '썸네일 타이틀 편집 라벨·배지 삭제');
  assert(['썸네일 이미지 업로드', '📋 프롬프트 복사', '구도·스튜디오', '이미지 초기화', '배경 전체', '배경 제거'].every(w => !thumbCard.includes(w)), '중복 조작 버튼 6종 화면에서 완전 제거');
  assert(thumbCard.includes('data-act="thumb-png">썸네일 PNG 다운로드</button>') && (thumbCard.match(/<button type="button" class="act/g) || []).length === 1, '하단에는 [썸네일 PNG 다운로드] 버튼 1개만 노출');
  assert(/id="thumb-internal-nodes" style="display:none !important"/.test(thumbCard) && thumbCard.includes('id="f-thumb-head"') && thumbCard.includes('id="thumb-bg-file"') && thumbCard.includes('data-act="vslot-upload" data-step="thumb"'), '내부 연동 input/textarea 는 display:none !important 로 DOM 보존');
  const uiText = stripTags(lbHtml.slice(0, lbHtml.indexOf('<script')));
  assert(!/\((?:admin_|cta_|sub_title|section\d?)[a-z0-9_]*\)/.test(uiText) && !/\((?:must_use_images|reference_images|actual_links|FREE_FUNNEL|PAID_PRODUCTION)\)/.test(uiText), '(admin_title)/(admin_desc)/(sub_title)/(cta_...)/(section...) 등 영문 변수 꼬리표 UI 라벨에서 전면 제거');
  const adminCard = lbHtml.slice(lbHtml.indexOf('id="tab1-admin-text-card"'), lbHtml.indexOf('id="tab1-row2-workspace"'));
  assert(adminCard.includes('<h3>기본 등록 문구</h3>') && />타이틀 <span class="badge y">/.test(adminCard) && />설명문구<\/div>/.test(adminCard) && />신청하기 버튼명<\/div>/.test(adminCard) && />신청취소 버튼명<\/div>/.test(adminCard), '우측 어드민 패널 라벨: 기본 등록 문구 / 타이틀 / 설명문구 / 신청하기 버튼명 / 신청취소 버튼명');
  assert(/id="f-title"/.test(adminCard) && /id="f-desc"/.test(adminCard) && /id="f-apply"/.test(adminCard) && /id="f-cancel"/.test(adminCard) && lbHtml.includes('admin_title: enforceAdminTitleLimit(S.t1.title, 30)'), 'JSON 데이터 키·입력 DOM id 는 변경 0건');

  // 런타임: 숨김 노드가 없어도(null) render/openState/state(JSON 입출력) 에러 0건
  const errs = [];
  try {
    const lbRt = loadLandingBuilderSandbox({ embed: false, clientWidth: 1280, nullIds: ['f-thumb-head', 'thumb-bg-file', 'thumb-internal-nodes'] });
    const campLb = JSON.parse(JSON.stringify(camp));
    campLb.tab2_landing_content.blocks_1000px[1].items = ['어금니가 시려요', '비용이 걱정돼요', '사후관리가 불안해요'];
    lbRt.LB.openState(campLb);
    const st = lbRt.LB.state();
    const json = JSON.stringify(lbRt.LB.toCampaignMaster());
    lbRt.LB.openState(JSON.parse(json));
    assert(!!st && json.length > 100, '숨김 노드 null 환경에서도 render/openState/state/JSON 입출력 정상');
  } catch (e) { errs.push(e); logs.push('  [ERR] ' + (e && e.stack || e)); }
  assert(errs.length === 0, '캔버스 편집·JSON 입출력 중 JS 에러 0건');
  assert(!/\$\('#f-thumb-head'\)\.|\$\('#thumb-bg-file'\)\./.test(lbHtml), '숨김 DOM 직접 접근(.property) 무가드 참조 0건');

  logs.push('\n=== V7.3 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  console.log(logs.join('\n'));
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.log(logs.join('\n'));
  console.error('V7.3 TEST CRASH:', err);
  process.exit(1);
});
