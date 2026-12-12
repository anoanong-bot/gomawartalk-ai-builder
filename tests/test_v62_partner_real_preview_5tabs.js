/**
 * tests/test_v62_partner_real_preview_5tabs.js
 * 고마워톡 V6.2 파트너 5대 탭 실물 완성본 미리보기(Embed Mirror) ➔ 수정 전환 UX & 로그인 3갈래 무깜빡임 라우팅
 * 전수 자동화 검증 스위트
 *
 * 검증 5대 축:
 *  [0] 정적 무결성 (금지어 0건, API 키 노출 0건, 구형 모델 0건, 금지 호칭 0건, V8 구문 컴파일)
 *  [1] 로그인 후 3갈래 무깜빡임 직행 라우팅 (?edit= -> #stage-self-edit / 1건+ -> #stage-hub & 새 캠페인 채널명 자동 채움 / 0건 -> 첫 인터뷰 직행)
 *  [2] #stage-hub & #stage-self-edit 활성 시 상단 인터뷰 진행 스텝 바(#hdr-process-nav / #hdr-bottom-gauge) 숨김 & 인터뷰 시 복원
 *  [3] LandingBuilder.html?embed=partner_preview 읽기 전용 미러 모드, 편집 UI 숨김, 동일 origin postMessage(READY/RENDER/HEIGHT) 검증
 *  [4] InterviewBot.html 5대 탭 실물 보기 우선 ➔ [✏️ 수정하기] 전환, 탭 1 미러 연동·실사 사진 통합, 탭 2 모바일 폼, 탭 3~5 알림톡 고정 잠금·#{변수} 전용 편집 검증
 */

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

async function run() {
  logs.push('=== V6.2 Partner 5-Tab Real Preview Mirror & 3-Way Login Routing Verification Suite ===');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');

  // ──────────────────────────────────────────────────────────────────────────
  // [0] Static Integrity & V8 Compilation
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[0] Static Integrity & V8 Compilation');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + lbHtml + engSrc), '0 banned Kakao Alimtalk newsletter terms across modified files');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml), 'InterviewBot.html has 0 hardcoded GEMINI_API_KEY');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + lbHtml + engSrc), '0 legacy Gemini 1.5/2.0/2.5 text model references');
  const botWithoutIntro = botHtml.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', '');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(botWithoutIntro + lbHtml), '0 forbidden honoree terms in InterviewBot.html & LandingBuilder.html');

  // Syntax compile inline scripts
  let botCompileOk = false;
  let lbCompileOk = false;
  try {
    const bScripts = botHtml.match(/<script>([\s\S]*?)<\/script>/g) || [];
    new vm.Script(bScripts[bScripts.length - 1].replace(/^<script>|<\/script>$/g, ''), { filename: 'InterviewBot.check.js' });
    botCompileOk = true;
  } catch (e) { logs.push('  [ERR] InterviewBot compile: ' + e.message); }
  try {
    const lScripts = lbHtml.match(/<script>([\s\S]*?)<\/script>/g) || [];
    new vm.Script(lScripts[lScripts.length - 1].replace(/^<script>|<\/script>$/g, ''), { filename: 'LandingBuilder.check.js' });
    lbCompileOk = true;
  } catch (e) { logs.push('  [ERR] LandingBuilder compile: ' + e.message); }
  assert(botCompileOk, 'InterviewBot.html inline script compiles cleanly with V8');
  assert(lbCompileOk, 'LandingBuilder.html inline script compiles cleanly with V8');

  // ──────────────────────────────────────────────────────────────────────────
  // [1] Login 3-Way Direct Routing & Zero Channel-Name Flash
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[1] Login 3-Way Direct Routing & Zero Channel-Name Flash');

  const sampleCamp = createSampleCampaign('겨울 임플란트 정밀 상담', '청라미소치과');

  // 1-A: ?edit=<fileId> -> straight to #stage-self-edit (preview mode), zero hub/brain flash
  let editApiCalled = '';
  const sbEdit = loadInterviewBotSandbox({
    search: '?edit=FILE_DIRECT_62',
    onConfigureToss: (Toss) => {
      Toss.verifyUserAndQuota = async () => ({
        ok: true, verified: true, userToken: 'TOK_EDIT_62',
        user: { kakao_user_id: 'K62_1', name: '김원장', kakaoNickname: '미소닉', channelName: '청라미소치과', role: '마스터', phone: '01012345678' },
        quota: { tier: 'Pro', limit: 10, used: 1, remaining: 9, allowed: true }
      });
      Toss.getPartnerCampaign = async (_url, body) => {
        editApiCalled = body.fileId;
        return { ok: true, fileId: body.fileId, campaign: sampleCamp, rowMeta: { settingStatus: '결제·세팅요청' } };
      };
      Toss.listPartnerCampaigns = async () => {
        throw new Error('listPartnerCampaigns must NOT be called when ?edit= direct route is active');
      };
    }
  });
  await sbEdit.BOT.verifyUserAndQuotaWithBackend({ code: 'AUTH_CODE_EDIT' });
  assert(editApiCalled === 'FILE_DIRECT_62', 'Branch 1 (?edit=FILE_DIRECT_62): directly fetches get_partner_campaign');
  assert(sbEdit.ST.stage === 'self-edit', 'Branch 1 (?edit=): lands straight on #stage-self-edit without hub or channel-name flash');
  assert(sbEdit.ST.selfEdit.activeTab === 'tab1' && sbEdit.ST.selfEdit.viewMode === 'preview', 'Branch 1 (?edit=): defaults to Tab 1 Preview Mode');

  // 1-B: Existing partner (>= 1 campaigns, PRO team shared) -> straight to #stage-hub, zero brain flash, + New Campaign prefills channelName
  let resolveListDeferred = null;
  const sbHub = loadInterviewBotSandbox({
    onConfigureToss: (Toss) => {
      Toss.verifyUserAndQuota = async () => ({
        ok: true, verified: true, userToken: 'TOK_HUB_62',
        user: { kakao_user_id: 'K62_2', name: '박관리자', kakaoNickname: '관리자닉', channelName: '청라미소치과', role: '관리자', phone: '01022223333' },
        quota: { tier: 'Pro', limit: 10, used: 2, remaining: 8, allowed: true }
      });
      Toss.listPartnerCampaigns = () => new Promise(resolve => {
        resolveListDeferred = () => resolve({
          ok: true,
          total: 2,
          filteredTotal: 2,
          hasMore: false,
          availableMonths: ['2026-12'],
          campaigns: [
            { fileId: 'FILE_PRO_1', title: '겨울 임플란트 정밀 상담', channelName: '청라미소치과', displayStatus: '작업중', authorRoleBadge: '👑 마스터 김원장', createdAt: '2026-12-10 09:00' },
            { fileId: 'FILE_PRO_2', title: '스케일링 안내', channelName: '청라미소치과', displayStatus: '세팅완료', authorRoleBadge: '↳ 관리자 박관리자', createdAt: '2026-12-09 14:00' }
          ]
        });
      });
    }
  });
  const loginPromiseHub = sbHub.BOT.verifyUserAndQuotaWithBackend({ code: 'AUTH_CODE_HUB' });
  // Wait a microtask so verifyUserAndQuota resolves and listPartnerCampaigns is in-flight
  await new Promise(r => setTimeout(r, 20));
  assert(sbHub.ST.stage === 'welcome' && sbHub.ST.stage !== 'brain' && sbHub.elMap['consult-app'].hidden === false,
    'Branch 2 (in-flight): renders 0ms welcome concierge (#stage-welcome) without flashing channel-name input ("brain")');
  assert(sbHub.elMap['hdr-process-nav'].hidden === true,
    'Branch 2 (in-flight): hides top interview step indicator on #stage-welcome');
  resolveListDeferred();
  await loginPromiseHub;
  assert(sbHub.ST.stage === 'welcome' && sbHub.elMap['btn-wc-resume-draft'] && sbHub.elMap['btn-wc-resume-draft'].hidden === false,
    'Branch 2 (1+ campaigns): hydrates #stage-welcome and reveals conditional resume-draft card');
  await sbHub.BOT.openCampaignHub(false);
  assert(sbHub.ST.stage === 'hub' && sbHub.elMap['hub-card-list'].innerHTML.includes('>수정하기</button>'),
    'Hub accordion CTA button renders clean V6.4 label [수정하기] when entering #stage-hub');

  // Clicking [+ 새 캠페인 만들기] from Hub prefills existing channelName!
  sbHub.BOT.startNewCampaignFromHub();
  assert(sbHub.ST.stage === 'brain', 'Clicking [+ 새 캠페인 만들기] transitions from #stage-hub to interview start ("brain")');
  assert(sbHub.ST.phaseADraftText === '청라미소치과' && sbHub.ST.phaseABrandPending === true,
    'Clicking [+ 새 캠페인 만들기] prefills existing channelName ("청라미소치과") into editable channel-name input draft');

  // 1-C: New partner (0 campaigns) -> lands on #stage-welcome, then clicking New Campaign enters first interview ("brain")
  const sbNew = loadInterviewBotSandbox({
    onConfigureToss: (Toss) => {
      Toss.verifyUserAndQuota = async () => ({
        ok: true, verified: true, userToken: 'TOK_NEW_62',
        user: { kakao_user_id: 'K62_NEW', name: '신규파트너', kakaoNickname: '신규닉', channelName: '', role: '마스터', phone: '01099998888' },
        quota: { tier: '가망고객', limit: 2, used: 0, remaining: 2, allowed: true }
      });
      Toss.listPartnerCampaigns = async () => ({
        ok: true, total: 0, filteredTotal: 0, hasMore: false, availableMonths: [], campaigns: []
      });
    }
  });
  await sbNew.BOT.verifyUserAndQuotaWithBackend({ code: 'AUTH_CODE_NEW' });
  assert(sbNew.ST.stage === 'welcome' && sbNew.elMap['consult-app'].hidden === false,
    'Branch 3 (0 campaigns new partner): lands on #stage-welcome concierge without flashing legacy input');
  sbNew.BOT.startNewCampaignFromHub();
  assert(sbNew.ST.stage === 'brain' && sbNew.elMap['hdr-bottom-gauge'].hidden === false,
    'Branch 3 (new partner): entering new campaign transitions to "brain" and shows slim bottom progress gauge');

  // ──────────────────────────────────────────────────────────────────────────
  // [2] Top Header Interview Step Bar Hiding on #stage-hub & #stage-self-edit
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[2] Top Header Interview Step Bar Hiding (#stage-hub & #stage-self-edit)');
  sbHub.BOT.goStage('hub');
  assert(sbHub.elMap['hdr-process-nav'].hidden === true && sbHub.elMap['hdr-process-nav'].style.display === 'none',
    '#stage-hub hides top interview step indicator (#hdr-process-nav)');
  assert(sbHub.elMap['hdr-bottom-gauge'].hidden === true && sbHub.elMap['kgm-chat-header'].classList.contains('is-partner-hub-mode'),
    '#stage-hub hides bottom interview gauge and activates is-partner-hub-mode header class');

  sbHub.BOT.goStage('self-edit');
  assert(sbHub.elMap['hdr-process-nav'].hidden === true && sbHub.elMap['hdr-process-nav'].style.display === 'none',
    '#stage-self-edit hides top interview step indicator (#hdr-process-nav)');
  assert(sbHub.elMap['hdr-bottom-gauge'].hidden === true,
    '#stage-self-edit hides bottom interview gauge');

  sbHub.BOT.goStage('brain');
  assert(sbHub.elMap['hdr-process-nav'].hidden === true && sbHub.elMap['hdr-bottom-gauge'].hidden === false,
    'Actual interview stage ("brain") keeps legacy step pills hidden and activates slim bottom progress gauge (V6.9)');

  // ──────────────────────────────────────────────────────────────────────────
  // [3] LandingBuilder.html?embed=partner_preview Mirror Mode & postMessage
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[3] LandingBuilder.html?embed=partner_preview Read-Only Mirror Mode & Same-Origin postMessage');
  assert(lbHtml.includes('embed=partner_preview') && lbHtml.includes('body.embed-partner-preview #nav') &&
         lbHtml.includes('body.embed-partner-preview #side') && lbHtml.includes('body.embed-partner-preview #tabbar') &&
         lbHtml.includes('body.embed-partner-preview #tab1-cockpit-panel') && lbHtml.includes('body.embed-partner-preview #tab1-admin-text-card') &&
         lbHtml.includes('body.embed-partner-preview .lb-tools'),
    'LandingBuilder.html CSS hides #nav, #side, #tabbar, #tab1-cockpit-panel, #tab1-admin-text-card & hover tools in embed=partner_preview');

  const emb = loadLandingBuilderEmbedSandbox();
  assert(emb.LB.IS_PARTNER_PREVIEW_EMBED === true, 'LandingBuilder detects ?embed=partner_preview query flag');
  assert(emb.bodyEl.classList.contains('embed-partner-preview') && emb.rootEl.classList.contains('embed-partner-preview'),
    'Adds embed-partner-preview class to html & body immediately');
  assert(emb.getFetchCalls() === 0, 'Skips proxy auto-fetch (0 fetch calls) in embed=partner_preview mode');
  assert(emb.postedToParent.length === 1 && emb.postedToParent[0].msg.type === 'GMT_PARTNER_PREVIEW_READY' &&
         emb.postedToParent[0].targetOrigin === 'https://anoanong-bot.github.io',
    'Sends { type: "GMT_PARTNER_PREVIEW_READY" } to same-origin parent on init');
  assert(emb.editableNodes.every(n => !n.hasAttribute('contenteditable')),
    'Strips contenteditable from DOM elements in partner_preview mode');

  // Cross-origin message must be ignored!
  emb.dispatchMessage('https://evil-attacker.example', { type: 'GMT_PARTNER_PREVIEW_RENDER', campaign: sampleCamp });
  assert(emb.postedToParent.length === 1 && !emb.elMap['lc'].innerHTML,
    'Rejects cross-origin GMT_PARTNER_PREVIEW_RENDER postMessage (strict same-origin guard)');

  // Same-origin message renders real thumbnail + #lc 1~5 blocks and posts height!
  emb.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_RENDER', campaign: sampleCamp });
  const lcPlainText = String(emb.elMap['lc'].innerHTML || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert(lcPlainText.includes('치과가 무서워') && lcPlainText.includes('미루셨나요?') && lcPlainText.includes('3단계 안심 진료'),
    'Same-origin GMT_PARTNER_PREVIEW_RENDER renders real landing canvas (#lc 1~5 blocks)');
  assert(emb.elMap['lc'].dataset.style === 'empathy_story' && emb.elMap['lc'].dataset.designTheme === 'soft_card',
    'Preserves persuasion style (empathy_story) & design theme (soft_card) on #lc');
  const heightMsg = emb.postedToParent.find(p => p.msg && p.msg.type === 'GMT_PARTNER_PREVIEW_HEIGHT');
  assert(!!heightMsg && Number(heightMsg.msg.height) >= 320 && heightMsg.targetOrigin === 'https://anoanong-bot.github.io',
    'Reports rendered document height via { type: "GMT_PARTNER_PREVIEW_HEIGHT", height: ' + (heightMsg ? heightMsg.msg.height : 0) + ' } to same-origin parent');
  assert(emb.elMap['thumb'].style.transform.includes('scale(') && emb.elMap['lc'].style.transform.includes('scale('),
    'Applies responsive mobile scaling (<= 375px) to both #thumb and #lc');

  // ──────────────────────────────────────────────────────────────────────────
  // [4] InterviewBot.html 5-Tab Preview-First -> Edit Toggle UX
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[4] InterviewBot.html 5-Tab Real Preview-First -> [보기 | 수정] Switch UX (V6.5 One-Bar)');
  assert(botHtml.includes('value="tab1_landing">① 썸네일 · 신청페이지</option>') &&
         botHtml.includes('value="tab2_questions">② 신청질문 (폼)</option>') &&
         botHtml.includes('value="tab3_first_alimtalk">③ 신청직후 첫 알림톡</option>') &&
         botHtml.includes('value="tab4_delay_alimtalk">④ 며칠뒤 알림톡</option>') &&
         botHtml.includes('value="tab5_date_alimtalk">⑤ 날짜지정 알림톡</option>'),
    'InterviewBot.html mounts all 5 Cockpit-matching partner tabs inside #pe-tab-select (① ~ ⑤)');

  // Check Tab 1 default preview mode + mirror bridge on sbEdit
  assert(sbEdit.elMap['pe-preview-tab1'].hidden === false && sbEdit.elMap['pe-edit-tab1'].hidden === true,
    'Tab 1 opens in Preview Mode by default (#pe-preview-tab1 visible, #pe-edit-tab1 hidden)');
  assert(sbEdit.elMap['btn-pe-mode-preview'].classList.contains('is-active') && !sbEdit.elMap['btn-pe-mode-edit'].classList.contains('is-active'),
    'Preview Mode activates [보기] segment in #pe-mode-switch');
  assert(!botHtml.includes('id="pe-tab1-meta-summary"') && !botHtml.includes('class="pe-t1-meta-card"'),
    'V6.5 removes duplicate Tab 1 top summary metadata card for direct real preview');
  assert(sbEdit.iframeEl.getAttribute('src') === 'LandingBuilder.html?embed=partner_preview',
    'Tab 1 Preview mounts LandingBuilder.html?embed=partner_preview mirror iframe');

  // Cross-origin READY/HEIGHT ignored by InterviewBot
  sbEdit.dispatchMessage('https://evil.example', { type: 'GMT_PARTNER_PREVIEW_READY' });
  assert(sbEdit.ST.selfEdit.mirrorReady === false && sbEdit.iframePosted.length === 0,
    'InterviewBot ignores cross-origin postMessage from untrusted iframe origin');

  // Same-origin READY triggers GMT_PARTNER_PREVIEW_RENDER; HEIGHT resizes iframe & hides loading
  sbEdit.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_READY' });
  assert(sbEdit.ST.selfEdit.mirrorReady === true && sbEdit.iframePosted.length === 1 &&
         sbEdit.iframePosted[0].msg.type === 'GMT_PARTNER_PREVIEW_RENDER' &&
         sbEdit.iframePosted[0].msg.campaign.tab1_landing.admin_title === '겨울 임플란트 정밀 상담',
    'Same-origin GMT_PARTNER_PREVIEW_READY triggers GMT_PARTNER_PREVIEW_RENDER with campaign JSON');

  sbEdit.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_HEIGHT', height: 2480 });
  assert(sbEdit.iframeEl.style.height === '2480px' && sbEdit.elMap['pe-mirror-loading'].hidden === true,
    'GMT_PARTNER_PREVIEW_HEIGHT auto-expands iframe height (2480px) & hides loading indicator (0 double scroll)');

  // Toggle to Edit Mode on Tab 1 -> edit title -> toggle back to Preview Mode -> live draft sent to mirror!
  sbEdit.BOT.setPartnerEditViewMode('edit');
  assert(sbEdit.elMap['pe-preview-tab1'].hidden === true && sbEdit.elMap['pe-edit-tab1'].hidden === false,
    'Clicking [수정] segment switches Tab 1 into Edit Mode');
  assert(sbEdit.elMap['btn-pe-mode-edit'].classList.contains('is-active') && !sbEdit.elMap['btn-pe-mode-preview'].classList.contains('is-active'),
    'Edit Mode activates [수정] segment in #pe-mode-switch');
  assert(sbEdit.elMap['pe-sec-landing'].innerHTML.includes('1단 · 첫 화면') &&
         sbEdit.elMap['pe-sec-landing'].innerHTML.includes('5단 · 신청 안내') &&
         sbEdit.elMap['pe-sec-landing'].innerHTML.includes('data-pe-photo-slot=\"thumb\"'),
    'Tab 1 Edit Mode integrates 1~5 blocks, 30-char title counter & real photo replacement in one tab');

  sbEdit.elMap['pe-admin-title'].value = '파트너가 바로 수정한 제목';
  sbEdit.elMap['pe-b1-title'].value = '실시간 반영 테스트 대제목';
  sbEdit.elMap['pe-form-title'].value = '간편 사전 진단 설문';
  sbEdit.elMap['pe-form-guide'].value = '정확한 안내를 위해 아래 1가지만 선택해 주세요.';
  sbEdit.ST.selfEdit.hasUserEdits = true;
  sbEdit.BOT.setPartnerEditViewMode('preview');
  const latestRenderMsg = sbEdit.iframePosted[sbEdit.iframePosted.length - 1];
  assert(sbEdit.iframePosted.length >= 2 &&
         latestRenderMsg.msg.type === 'GMT_PARTNER_PREVIEW_RENDER' &&
         latestRenderMsg.msg.campaign.tab1_landing.admin_title === '파트너가 바로 수정한 제목' &&
         latestRenderMsg.msg.campaign.tab2_landing_content.blocks_1000px[0].title === '실시간 반영 테스트 대제목',
    'Returning to Preview Mode immediately sends updated live draft to LandingBuilder mirror via postMessage');

  // Tab 2: Mobile Application Form Preview & Edit
  sbEdit.BOT.switchPartnerEditTab('tab2');
  assert(sbEdit.elMap['pe-preview-tab2'].hidden === false &&
         sbEdit.elMap['pe-preview-tab2'].innerHTML.includes('간편 사전 진단 설문') &&
         sbEdit.elMap['pe-preview-tab2'].innerHTML.includes('홍길동') &&
         sbEdit.elMap['pe-preview-tab2'].innerHTML.includes('어금니 임플란트'),
    'Tab 2 Preview renders realistic mobile application form (guide, Name/Phone examples, survey choices)');
  sbEdit.BOT.setPartnerEditViewMode('edit');
  assert(sbEdit.elMap['pe-edit-tab2'].hidden === false && sbEdit.elMap['pe-sec-form'].innerHTML.includes('어금니 임플란트'),
    'Tab 2 Edit Mode opens form guide/question/option inputs');

  // Tabs 3, 4, 5: KakaoTalk Bubble Preview & Locked Fixed Template / #{Variable}-Only Edit
  sbEdit.BOT.setPartnerEditViewMode('preview');
  sbEdit.BOT.switchPartnerEditTab('tab3');
  assert(sbEdit.elMap['pe-preview-tab3'].hidden === false &&
         sbEdit.elMap['pe-preview-tab3'].innerHTML.includes('홍길동님') &&
         sbEdit.elMap['pe-preview-tab3'].innerHTML.includes('겨울 임플란트 정밀 상담') &&
         sbEdit.elMap['pe-preview-tab3'].innerHTML.includes('오시는 길 확인'),
    'Tab 3 Preview renders KakaoTalk Alimtalk bubble with #{변수} substituted + button');

  sbEdit.BOT.switchPartnerEditTab('tab4');
  assert(sbEdit.elMap['pe-preview-tab4'].hidden === false &&
         sbEdit.elMap['pe-preview-tab4'].innerHTML.includes('D+1') &&
         sbEdit.elMap['pe-preview-tab4'].innerHTML.includes('임플란트 관리 가이드'),
    'Tab 4 Preview renders D+N interval KakaoTalk Alimtalk bubble with #{변수} substituted');

  sbEdit.BOT.switchPartnerEditTab('tab5');
  assert(sbEdit.elMap['pe-preview-tab5'].hidden === false &&
         sbEdit.elMap['pe-preview-tab5'].innerHTML.includes('설정된 날짜지정 알림톡이 없습니다'),
    'Tab 5 Preview displays "설정된 날짜지정 알림톡이 없습니다" when unused');

  // Edit mode on Tab 3 & Tab 4 locks fixed template region & opens #{variable} slots only
  sbEdit.BOT.switchPartnerEditTab('tab3');
  sbEdit.BOT.setPartnerEditViewMode('edit');
  assert(sbEdit.elMap['pe-sec-alim-tab3'].innerHTML.includes('🔒 카카오 승인 템플릿 고정 영역 (수정 불가)') &&
         sbEdit.elMap['pe-sec-alim-tab3'].innerHTML.includes('aria-readonly="true"') &&
         sbEdit.elMap['pe-sec-alim-tab3'].innerHTML.includes('data-pe-alim-var="안내제목"'),
    'Tab 3 Edit Mode locks Kakao approved template region and opens only #{변수} inputs');

  sbEdit.BOT.switchPartnerEditTab('tab4');
  assert(sbEdit.elMap['pe-sec-alim-tab4'].innerHTML.includes('🔒 카카오 승인 템플릿 고정 영역 (수정 불가)') &&
         sbEdit.elMap['pe-sec-alim-tab4'].innerHTML.includes('data-pe-alim-var="콘텐츠 제목"'),
    'Tab 4 Edit Mode locks Kakao approved template region and opens only Tab 4 #{변수} inputs');

  // Bottom common controls preserved (V6.5 collapsible memo accordion + single Smart CTA)
  assert(sbEdit.elMap['btn-pe-smart-cta'].textContent.includes('수정 내용 반영 요청') &&
         !!sbEdit.elMap['pe-memo-accordion'] &&
         !!sbEdit.elMap['pe-additional-memo'] &&
         !!sbEdit.elMap['pe-bottom-action-bar'],
    'V6.5 collapsible memo accordion (#pe-memo-accordion/#pe-additional-memo) & single Smart CTA (#btn-pe-smart-cta) preserved');

  logs.push('\n=== V6.2 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V6.2 TEST CRASH:', err);
  process.exit(1);
});
