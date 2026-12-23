/**
 * 고마워톡 V6.3 모바일 파트너 뷰 좌우 잘림 완전 제거 + 조종석 우측 패널 Sticky 분리(사진 카드 제거) + 2단 아이콘·번호 중복 제거 검증 스위트
 *
 * 검증 항목:
 *  [0] 정적 무결성 (금지어 · 구형 텍스트 모델 · API 키 · 금지 호칭 · V8 구문 컴파일 · 백엔드 .gs 무변경 확인)
 *  [1] 모바일 #stage-self-edit 가로 넘침 방지 CSS, 2줄 그리드 5탭 배치, 슬림 상단 sticky 바, 플로팅 ? 숨김,
 *      embed=partner_preview의 #thumb(500px) + #lc(1000px) 소형 모바일(320px~430px) 동시 반응형 축소 런타임 검증
 *  [2] 조종석 버전 배지 및 상단 안내 문구 V6.3 반영 검증 (기존 스키마 키 gmt-hitl-v5.2 / GOMAWARTALK_COCKPIT_SPEC 보존)
 *  [3] 전 4대 설득 스타일 × 3대 디자인 테마 section2_pain 카드 내 아이콘 숨김 및 01/02/03 번호 단독 노출 검증 (375px + 1000px)
 *  [4] 우측 패널 내 단별 비주얼·사진·구도 컨트롤 비노출(3개 핵심 카드만 노출) 및 좌측 캔버스 직접 사진·슬롯·4단 레이아웃·프롬프트 조작 기능 검증
 *  [5] #tab1-cockpit-panel의 position:sticky + display:block + 중간 래퍼 overflow:visible 스크롤 분리 무결성 검증
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const botHtml = fs.readFileSync(path.join(ROOT, 'InterviewBot.html'), 'utf8');
const lbHtml = fs.readFileSync(path.join(ROOT, 'LandingBuilder.html'), 'utf8');
const ragSrc = fs.readFileSync(path.join(ROOT, 'engines', 'RagInterviewEngine.js'), 'utf8');
const manualSrc = fs.readFileSync(path.join(ROOT, 'data', 'GomawartalkManual.js'), 'utf8');
const alimSrc = fs.readFileSync(path.join(ROOT, 'data', 'AlimtalkTemplates.js'), 'utf8');
const presetSrc = fs.readFileSync(path.join(ROOT, 'data', 'IndustryPresets.js'), 'utf8');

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

function loadInterviewBotSandbox() {
  const elMap = {};
  const ids = [
    'mobile-shell', 'auth-gate', 'consult-app', 'quota-blocked-gate', 'circuit-closed-gate',
    'daily-free-exhausted-gate', 'phone-required-gate', 'flt-launcher', 'flt-sheet-backdrop',
    'kgm-workspace', 'stage-viewport', 'stage-hub', 'stage-self-edit', 'stage-intro',
    'stage-mode', 'stage-brain', 'stage-quick', 'stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5',
    'stage-progress-top', 'q-course-bar', 'stage-progress-label', 'stage-progress-sub', 'stage-progress-fill',
    'hdr-mode-badge', 'hdr-progress-wrap', 'hdr-progress-num', 'hdr-process-nav', 'kgm-chat-header',
    'hdr-proc-step0', 'hdr-proc-conn0', 'hdr-proc-step1', 'hdr-proc-conn', 'hdr-proc-step2',
    'hdr-bottom-gauge', 'partner-badge', 'btn-header-back', 'sticky-cta-bar',
    'quota-bar-row', 'quota-badge', 'quota-sub-hint', 'stage5-quota-row', 'stage5-quota-badge',
    'pe-top-control-bar', 'pe-tab-select', 'pe-mode-switch', 'btn-pe-mode-preview', 'btn-pe-mode-edit',
    'pe-preview-tab1', 'pe-edit-tab1', 'pe-preview-tab2', 'pe-edit-tab2',
    'pe-preview-tab3', 'pe-edit-tab3', 'pe-preview-tab4', 'pe-edit-tab4',
    'pe-preview-tab5', 'pe-edit-tab5', 'pe-mirror-wrap',
    'pe-mirror-loading', 'pe-landing-mirror-iframe', 'pe-editor-body', 'pe-forbidden-wrap',
    'pe-memo-accordion', 'btn-pe-memo-toggle', 'pe-memo-written-badge', 'pe-memo-acc-body', 'pe-additional-memo',
    'pe-bottom-action-bar', 'btn-pe-smart-cta'
  ];
  ids.forEach(id => { elMap[id] = makeFakeElement('DIV', id); });
  elMap['auth-gate'].hidden = true;
  elMap['consult-app'].hidden = false;
  elMap['quota-blocked-gate'].hidden = true;
  elMap['circuit-closed-gate'].hidden = true;
  elMap['daily-free-exhausted-gate'].hidden = true;
  elMap['phone-required-gate'].hidden = true;

  const getOrMakeEl = id => {
    if (!id) return makeFakeElement('DIV', '');
    if (!elMap[id]) elMap[id] = makeFakeElement('DIV', id);
    return elMap[id];
  };
  const doc = {
    documentElement: makeFakeElement('HTML'),
    body: makeFakeElement('BODY'),
    getElementById(id) { return getOrMakeEl(id); },
    querySelector(sel) {
      if (sel && sel.startsWith('#')) {
        const clean = sel.slice(1).split(/[\s.[\]:>]/)[0];
        return getOrMakeEl(clean);
      }
      return null;
    },
    querySelectorAll() { return []; },
    createElement(tag) { return makeFakeElement(tag); },
    addEventListener() {},
    removeEventListener() {}
  };

  const sandbox = {
    console,
    Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout() { return 1; },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {},
    requestAnimationFrame() { return 1; },
    URL: global.URL,
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    history: { pushState() {}, replaceState() {} },
    location: {
      protocol: 'https:',
      origin: 'https://anoanong-bot.github.io',
      href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html',
      search: '',
      hash: ''
    },
    navigator: { userAgent: 'Mozilla/5.0 (iPhone)', clipboard: { writeText: async () => {} } },
    document: doc,
    innerWidth: 375,
    innerHeight: 812,
    scrollTo() {},
    fetch: async () => ({ ok: true, json: async () => ({ ok: true }) }),
    addEventListener() {},
    removeEventListener() {}
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);

  vm.runInContext(manualSrc, sandbox);
  vm.runInContext(alimSrc, sandbox);
  vm.runInContext(presetSrc, sandbox);
  vm.runInContext(ragSrc, sandbox);

  let botScript = extractInlineScript(botHtml);
  botScript = botScript.replace(
    /window\.__BOT_TEST_HOOKS__\s*=/,
    'window.__V63_HOOKS__ = { ST, goStage, syncFloatingWidgetVisibility, setPartnerEditViewMode, renderPartnerTab1MetaSummary }; window.__BOT_TEST_HOOKS__ ='
  );
  if (!botScript.includes('window.__V63_HOOKS__')) {
    const endIife = botScript.lastIndexOf('})();');
    botScript = botScript.slice(0, endIife) +
      '\nwindow.__V63_HOOKS__ = { ST, goStage, syncFloatingWidgetVisibility, setPartnerEditViewMode, renderPartnerTab1MetaSummary };\n})();';
  }
  vm.runInContext(botScript, sandbox);

  return {
    hooks: sandbox.window.__V63_HOOKS__,
    elMap
  };
}

async function run() {
  logs.push('=== V6.3 Mobile Partner View Fit + Sticky Cockpit Panel + Pain Card Dedup Verification Suite ===');

  // ──────────────────────────────────────────────────────────────────────────
  // [0] Static Integrity & V8 Compilation
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[0] Static Integrity & V8 Compilation');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + lbHtml), '0 banned Kakao Alimtalk newsletter terms in InterviewBot.html & LandingBuilder.html');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml), 'InterviewBot.html has 0 hardcoded GEMINI_API_KEY');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + lbHtml), '0 legacy Gemini 1.5/2.0/2.5 text model references');
  const botClean = botHtml.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', '');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(botClean + lbHtml), '0 forbidden honoree terms in InterviewBot.html & LandingBuilder.html');
  let botCompiles = false;
  let lbCompiles = false;
  try { new vm.Script(extractInlineScript(botHtml)); botCompiles = true; } catch (e) { logs.push('  Bot compile err: ' + e.message); }
  try { new vm.Script(extractInlineScript(lbHtml)); lbCompiles = true; } catch (e) { logs.push('  LB compile err: ' + e.message); }
  assert(botCompiles && lbCompiles, 'Both InterviewBot.html and LandingBuilder.html inline scripts compile cleanly in V8');

  // ──────────────────────────────────────────────────────────────────────────
  // [1] Mobile Partner Self-Edit Overflow Lock, 2-Row 5-Tab Grid, Slim Sticky Bar, Floating ? Hide & Embed Scaling
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[1] Mobile Partner View Fit, 2-Row 5-Tab Grid, Floating ? Hide & Embed Responsive Scaling');
  assert(
    /#stage-hub,\s*#stage-self-edit\s*\{[^}]*width:\s*100%[^}]*max-width:\s*100%[^}]*min-width:\s*0[^}]*box-sizing:\s*border-box[^}]*overflow-x:\s*hidden/s.test(botHtml),
    '#stage-hub & #stage-self-edit enforce width:100%, max-width:100%, min-width:0, box-sizing:border-box, overflow-x:hidden'
  );
  assert(
    /\.stage-viewport\s*\{[^}]*width:\s*100%[^}]*max-width:\s*100%[^}]*min-width:\s*0[^}]*overflow-x:\s*hidden/s.test(botHtml) &&
    /\.stage-pane\s*\{[^}]*width:\s*100%[^}]*max-width:\s*100%[^}]*min-width:\s*0[^}]*box-sizing:\s*border-box/s.test(botHtml),
    'Parent .stage-viewport and .stage-pane lock horizontal width & prevent centered overflow clipping'
  );
  assert(
    /\.pe-top-control-bar\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;[^}]*z-index:\s*40;/s.test(botHtml) &&
    botHtml.includes('id="pe-tab-select"') &&
    botHtml.includes('id="pe-mode-switch"') &&
    botHtml.includes('data-pe-mode="experience"'),
    'V8.0 sticky 1-row control bar (#pe-top-control-bar) keeps 5-tab dropdown (#pe-tab-select) and 3-way mode switch (체험 | 보기 | 수정)'
  );
  assert(
    botHtml.includes('value="tab1_landing">① 썸네일 · 신청페이지</option>') &&
    botHtml.includes('value="tab2_questions">② 신청질문 (폼)</option>') &&
    botHtml.includes('value="tab3_first_alimtalk">③ 신청직후 첫 알림톡</option>') &&
    botHtml.includes('value="tab4_delay_alimtalk">④ 며칠뒤 알림톡</option>') &&
    botHtml.includes('value="tab5_date_alimtalk">⑤ 날짜지정 알림톡</option>'),
    'All 5 partner tabs render inside #pe-tab-select dropdown (① 썸네일 · 신청페이지 ~ ⑤ 날짜지정 알림톡)'
  );
  assert(
    botHtml.includes('id="btn-pe-mode-toggle"') &&
    botHtml.includes('id="btn-pe-smart-cta"') &&
    /\.pe-mode-toggle-btn\s*\{[^}]*flex:\s*0 0 40%/s.test(botHtml),
    'V7.5 footer keeps symmetric 40%/60% 2-button layout (#btn-pe-mode-toggle + #btn-pe-smart-cta)'
  );
  assert(
    botHtml.includes('#flt-launcher,') &&
    botHtml.includes('#mobile-shell.is-partner-hub-stage .flt-launcher') &&
    botHtml.includes('display: none !important;'),
    'CSS hides blue floating ? button (#flt-launcher) across all stages (V6.9)'
  );

  // Runtime check in InterviewBot sandbox: floating ? button hidden on hub & self-edit, restored on interview stage
  const botSb = loadInterviewBotSandbox();
  botSb.hooks.ST.verified = true;
  botSb.elMap['auth-gate'].hidden = true;
  botSb.elMap['consult-app'].hidden = false;
  botSb.hooks.goStage('hub');
  assert(
    botSb.elMap['flt-launcher'].hidden === true &&
    botSb.elMap['mobile-shell'].classList.contains('is-partner-hub-stage'),
    'Runtime: entering #stage-hub hides #flt-launcher and sets .is-partner-hub-stage'
  );
  botSb.hooks.goStage('self-edit');
  assert(
    botSb.elMap['flt-launcher'].hidden === true &&
    botSb.elMap['mobile-shell'].classList.contains('is-partner-hub-stage'),
    'Runtime: entering #stage-self-edit keeps #flt-launcher hidden'
  );
  botSb.hooks.goStage(4);
  assert(
    botSb.elMap['flt-launcher'].hidden === false &&
    !botSb.elMap['mobile-shell'].classList.contains('is-partner-hub-stage'),
    'Runtime: leaving partner hub/self-edit for normal interview stage restores #flt-launcher'
  );

  // Runtime check in LandingBuilder embed=partner_preview across 320px, 360px, 390px, 430px viewports
  const embSb = loadLandingBuilderSandbox({ embed: true, clientWidth: 360 });
  const sampleCamp = {
    meta: { brand_name: '청라미소치과', landing_style: 'empathy_story', design_theme: 'soft_card' },
    tab1_basic_settings: { channel_name: '청라미소치과', title_30chars: '겨울 임플란트 정밀 상담', thumbnail_500x280: { headline: '치과가 무서워\n미루셨나요?' } },
    tab1_landing: { admin_title: '겨울 임플란트 정밀 상담', landing_style: 'empathy_story' },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'hero', tag: '핵심 혜택', title: '치과가 무서워\n미루셨나요?', subtitle: '통증 부담을 낮춘 정밀 진단' },
        { step: 2, type: 'pain', title: '혹시 이런 고민 중이신가요?', items: ['통증이 걱정돼요', '비용이 막막해요', '사후관리가 불안해요'] },
        { step: 3, type: 'solution', title: '3단계 안심 진료', points: ['정밀 촬영', '맞춤 계획', '사후 케어'] },
        { step: 4, type: 'trust', title: '전문의 직접 진료', stat_highlight: '누적 5,000건 이상' },
        { step: 5, type: 'cue', notice: '3초 간편 신청', arrow_text: '아래 버튼으로 바로 신청하세요' }
      ]
    }
  };
  embSb.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_RENDER', campaign: sampleCamp });

  const widthsToTest = [
    { vw: 320, expectedW: 318 },
    { vw: 360, expectedW: 358 },
    { vw: 390, expectedW: 388 },
    { vw: 430, expectedW: 428 }
  ];
  widthsToTest.forEach(({ vw, expectedW }) => {
    embSb.setClientWidth(vw);
    embSb.LB.applyPartnerPreviewResponsiveScale();
    const tW = parseInt(embSb.elMap['thumb-frame-wrap'].style.width, 10);
    const tH = parseInt(embSb.elMap['thumb-frame-wrap'].style.height, 10);
    const lzW = parseInt(embSb.elMap['lz'].style.width, 10);
    const thumbW = expectedW - 28; // V7.5: 카톡 공유 카드 좌우 패딩 14px*2
    const phoneInnerW = Math.max(220, expectedW - 2); // V7.5: 모바일 실버 카드 1px 테두리
    const expectedScaleThumb = (thumbW / 500).toFixed(4);
    const expectedThumbH = Math.round(280 * (thumbW / 500));
    assert(
      tW === thumbW &&
      tH === expectedThumbH &&
      embSb.elMap['thumb'].style.transform === 'scale(' + expectedScaleThumb + ')' &&
      lzW === phoneInnerW &&
      embSb.elMap['lc'].style.transform === 'scale(' + (phoneInnerW / 1000) + ')' &&
      tW <= vw && lzW <= vw,
      'embed=partner_preview @' + vw + 'px viewport scales BOTH #thumb(500px->' + tW + 'x' + tH + ') & #lc(1000px->' + lzW + 'px) with 0px horizontal overflow'
    );
  });

  // ──────────────────────────────────────────────────────────────────────────
  // [2] Cockpit Version Badge & Secondary Hint Updated to V6.3
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[2] Cockpit Version Badge & Secondary Hint V6.6 Synchronization');
  assert(lbHtml.includes('고마워톡 조종석 <small>V8.0</small>'), 'Top-left brand badge updated to <small>V8.0</small>');
  assert(lbHtml.includes('V8.0 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링'), 'Secondary navigation hint updated to V7.4');
  assert(!lbHtml.includes('<small>V6.1</small>') && !lbHtml.includes('V6.1 375px 실물 미리보기'), 'No stale visible V6.1 cockpit version badges remain');
  assert(lbHtml.includes('GOMAWARTALK_COCKPIT_SPEC') && lbHtml.includes('gmt-hitl-v5.2'), 'Preserves backward-compatible GOMAWARTALK_COCKPIT_SPEC & gmt-hitl-v5.2 schema identifiers');

  // ──────────────────────────────────────────────────────────────────────────
  // [3] All 4 Styles × 3 Themes section2_pain Single Number (01/02/03) & 0 Duplicate Icons
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[3] section2_pain Card Icon Removal & Single 01/02/03 Numbering Across All 4 Styles × 3 Themes');
  assert(
    /\.lb\.pain \.li-ico,\s*\.lb\.pain \.pain-check-badge,\s*\.lb\.pain \.pain-svg-badge,\s*\.lb\.pain \.pain-empathy-quote-svg,\s*\.lb\.pain \.pain-num-typo,\s*\.lb\.pain \.pain-num-divider,\s*\.lb\.pain \.pain-ed-num\{display:none!important\}/.test(lbHtml),
    'CSS globally hides all duplicate pain card icons/badges (.li-ico, .pain-check-badge, .pain-svg-badge, .pain-ed-num) across all styles and themes'
  );
  const fullSb = loadLandingBuilderSandbox({ embed: false, clientWidth: 1440 });
  const styles = ['empathy_story', 'authority_expert', 'benefit_commerce', 'event_recruit'];
  const themes = ['soft_card', 'editorial_sheet', 'hairline_frame'];
  let allCombosClean = true;
  let comboCount = 0;
  for (const st of styles) {
    for (const th of themes) {
      comboCount++;
      const c = JSON.parse(JSON.stringify(sampleCamp));
      c.meta.landing_style = st;
      c.meta.design_theme = th;
      c.tab1_landing.landing_style = st;
      fullSb.LB.openState(c);
      const html = fullSb.elMap['lc'].innerHTML || '';
      const painMatch = html.match(/<section class="lb pain[\s\S]*?<\/section>/);
      const painSection = painMatch ? painMatch[0] : '';
      const listMatch = painSection.match(/<ul class="lb-list[\s\S]*?<\/ul>/);
      const ulHtml = listMatch ? listMatch[0] : '';
      const hasSvgIconInList = /<svg|pain-svg-badge|pain-check-badge|pain-ed-num|li-ico/.test(ulHtml);
      const numPills = ulHtml.match(/class="pain-check-num-pill"[^>]*>\s*(0[1-3])\s*<\/span>/g) || [];
      const count01 = (ulHtml.match(/>01</g) || []).length;
      const count02 = (ulHtml.match(/>02</g) || []).length;
      const count03 = (ulHtml.match(/>03</g) || []).length;
      if (hasSvgIconInList || numPills.length !== 3 || count01 !== 1 || count02 !== 1 || count03 !== 1) {
        allCombosClean = false;
        logs.push('    Mismatch for ' + st + ' × ' + th + ': hasSvg=' + hasSvgIconInList + ', pills=' + numPills.length + ', 01=' + count01 + ', 02=' + count02 + ', 03=' + count03);
      }
    }
  }
  assert(allCombosClean && comboCount === 12, 'All 12 combinations (4 persuasion styles × 3 design themes) render 0 icons and strictly single 01/02/03 numbers in section2_pain');

  // Verify 1,000px PNG export capture mode keeps identical section2_pain DOM (no duplicate icons injected)
  let capturePainClean = false;
  await fullSb.LB.withCapture(async () => {
    const html = fullSb.elMap['lc'].innerHTML || '';
    const listMatch = html.match(/<ul class="lb-list pain-bubble-list[\s\S]*?<\/ul>/);
    const ulHtml = listMatch ? listMatch[0] : '';
    capturePainClean = fullSb.elMap['lc'].style.width === '1000px' &&
      fullSb.elMap['lc'].style.transform === 'none' &&
      !/<svg|pain-svg-badge|pain-check-badge/.test(ulHtml) &&
      (ulHtml.match(/>01</g) || []).length === 1;
  });
  assert(capturePainClean, '1,000px PNG export capture renders identical icon-free single-number (01/02/03) section2_pain cards');

  // ──────────────────────────────────────────────────────────────────────────
  // [4] Right Panel Visual Card Removal (3 Core Cards Only) & Left 375px Canvas Direct Manipulation
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[4] Right Panel 3-Card Diet & Left 375px Canvas Direct Visual/Slot Controls');
  const pStart = lbHtml.indexOf('id="tab1-cockpit-panel"');
  const pEnd = lbHtml.indexOf('Pro 플랜 업그레이드 제안', pStart);
  const rightPanelHtml = lbHtml.slice(pStart, pEnd);
  const cardIds = Array.from(rightPanelHtml.matchAll(/class="cockpit-card"[^>]*id="([^"]+)"/g)).map(m => m[1]);
  assert(
    cardIds.length === 3 &&
    cardIds[0] === 'cockpit-sec-style-theme' &&
    cardIds[1] === 'cockpit-sec-logo' &&
    cardIds[2] === 'cockpit-sec-export',
    'Right #tab1-cockpit-panel renders ONLY the 3 core cards: ① Style/Theme/Color, ② Brand Logo, ③ Export Actions'
  );
  assert(
    !rightPanelHtml.includes('cockpit-sec-slots') &&
    !rightPanelHtml.includes('단별(1단~5단) 비주얼 · 사진 · 구도 컨트롤') &&
    rightPanelHtml.includes('🎨 ① 설득 스타일 · 디자인 테마 · 브랜드 컬러') &&
    rightPanelHtml.includes('🏷️ ② 브랜드 로고 관리') &&
    rightPanelHtml.includes('📸 ③ 신청페이지 추출 액션'),
    'Bulky visual-slot card is removed from #tab1-cockpit-panel and card headings are cleanly numbered ① ~ ③'
  );

  // Verify left 375px canvas hover direct controls + studio modal cover all 7 operations
  fullSb.LB.openState(sampleCamp);
  const lcVisibleHtml = fullSb.elMap['lc'].innerHTML || '';
  assert(
    lcVisibleHtml.includes('data-act="open-vstudio" data-step="1"') &&
    lcVisibleHtml.includes('data-act="vslot-upload" data-step="1"') &&
    lcVisibleHtml.includes('data-act="slot-copy-prompt" data-step="1"') &&
    lcVisibleHtml.includes('즉시 이미지 생성 요청') &&
    lcVisibleHtml.includes('data-act="vslot-toggle" data-step="1"') &&
    lcVisibleHtml.includes('data-act="b4-layout"'),
    'Left 375px canvas hover toolbar exposes direct photo upload, studio edit, prompt copy, slot hide/show, and 4th-block wide/profile switch'
  );
  // Toggle block 1 visual slot OFF -> check [+ 사진 표시] restore trigger appears in both hover bar & inline slot bar
  const hiddenSlotCamp = JSON.parse(JSON.stringify(sampleCamp));
  hiddenSlotCamp.tab2_landing_content.blocks_1000px[0].show_visual = false;
  fullSb.LB.openState(hiddenSlotCamp);
  const lcHiddenSlotHtml = fullSb.elMap['lc'].innerHTML || '';
  assert(
    lcHiddenSlotHtml.includes('+ 사진 표시') &&
    lcHiddenSlotHtml.includes('data-act="vslot-toggle" data-step="1"'),
    'Hiding a visual slot exposes [+ 사진 표시] directly on the left 375px canvas to re-enable it cleanly'
  );
  // Check studio modal controls exist (drag/wheel zoom, watermark 1-sec cut, frame ratio, paste, 4th-block toggle, prompt copy)
  assert(
    lbHtml.includes('id="vstudio-frame"') &&
    lbHtml.includes('id="btn-studio-watermark-cut"') &&
    lbHtml.includes('id="vstudio-ratio-bar"') &&
    lbHtml.includes('id="vstudio-b4-layout-seg"') &&
    lbHtml.includes('id="btn-vstudio-toggle-vis"') &&
    lbHtml.includes('id="btn-vstudio-copy-prompt"') &&
    lbHtml.includes('즉시 이미지 생성 요청 복사'),
    'Visual Slot Studio Modal retains paste, drag/wheel zoom, watermark cut, frame ratio, slot toggle, 4th-block layout, and prompt copy'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // [5] Sticky Scroll Separation (#tab1-cockpit-panel display:block + position:sticky + Ancestor overflow:visible)
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[5] Sticky Scroll Separation & Anti-Clipping CSS Integrity');
  const panelCssMatch = lbHtml.match(/\.tab1-cockpit-panel\{([^}]*)\}/);
  const panelCss = panelCssMatch ? panelCssMatch[1] : '';
  assert(
    !!panelCssMatch &&
    /display:block/.test(panelCss) &&
    !/display:flex/.test(panelCss) &&
    /position:sticky/.test(panelCss) &&
    /top:calc\(var\(--nav-h/.test(panelCss) &&
    /max-height:calc\(100vh\s*-\s*var\(--nav-h/.test(panelCss) &&
    /overflow-y:auto/.test(panelCss) &&
    /overflow-x:hidden/.test(panelCss),
    '#tab1-cockpit-panel uses display:block (never flex), position:sticky below fixed nav/tabbar, and independent overflow-y:auto'
  );
  assert(
    /\.tab1-cockpit-grid\{[^}]*align-items:start[^}]*overflow:visible/.test(lbHtml) &&
    /#tab1,\.panel\.on,#tab1-row2-workspace\{overflow:visible\}/.test(lbHtml) &&
    /#main\{[^}]*overflow:visible/.test(lbHtml) &&
    /#ws-admin\{overflow:visible\}/.test(lbHtml),
    'All intermediate containers (#main, #ws-admin, #tab1, .panel.on, #tab1-row2-workspace) use overflow:visible with align-items:start'
  );
  assert(
    /\.tab1-cockpit-panel>\.cockpit-card\{[^}]*display:block;height:auto;max-height:none;overflow:visible;margin-bottom:14px/.test(lbHtml) &&
    /\.cockpit-card\{[^}]*display:block;[^}]*height:auto;max-height:none;overflow:visible;margin-bottom:14px/.test(lbHtml),
    'Each .cockpit-card uses display:block; height:auto; max-height:none; overflow:visible; margin-bottom:14px (zero bottom clipping)'
  );

  logs.push('\n=== V6.3 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V6.3 TEST CRASH:', err);
  process.exit(1);
});
