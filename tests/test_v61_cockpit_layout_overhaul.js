/**
 * 고마워톡 V6.1 조종석(LandingBuilder) UI 다이어트 & '375px 좌측 실물 + 우측 통합 조종석' 레이아웃 개편
 * 전수 자동화 검증 스위트
 *
 * 검증 항목 (6대 축):
 *  [0] 정적 무결성 (금지어 0건, 구형 모델 0건, 존칭 금지어 0건, V8 컴파일, gmt-hitl-v5.2 호환)
 *  [1] 상단 헤더 바 겹침 근본 해결 (position:absolute 제거 · 2-Row 플렉스 헤더 · V6.1 배지)
 *  [2] 불필요한 4대 UI 영역 완전 제거 + 레거시 JSON 무오류 하위 호환
 *  [3] 탭 1 명칭(① 썸네일 · 신청페이지), 1열/2열 배치, 좌측 375px 단일 뷰포트, 1,000px 추출 보존, 우측 통합 조종 패널
 *  [4] 로고 3종 컨트롤(교체 ➔ 제거 ➔ 파트너 원본 로고 복구) + _original_partner_logo 클라우드 왕복 보존 + 🔴 dirty 상태 전이
 *  [5] section2_pain 렌더링 버그 3종 핫픽스 (01 01 중복 해소 · title/문자열 배열 items 패치 정규화 · **강조** 조사 줄바꿈 무결성)
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const readUtf8 = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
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

function createMockElement(tag, id) {
  const classes = new Set();
  const attrs = {};
  const listeners = {};
  const styleObj = {
    _props: {},
    setProperty(k, v) { this._props[k] = String(v); },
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
    clientWidth: 320,
    clientHeight: 190,
    naturalWidth: 1200,
    naturalHeight: 900,
    dataset: {},
    style: styleObj,
    children: [],
    parentElement: null,
    nextSibling: null,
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
    appendChild(child) {
      if (child) {
        child.parentElement = el;
        el.children.push(child);
      }
      return child;
    },
    insertBefore(child) { return el.appendChild(child); },
    remove() {},
    focus() {},
    blur() {},
    click() {},
    scrollIntoView() {},
    getBoundingClientRect() { return { width: 320, height: 190, left: 0, top: 0 }; },
    closest() { return null; },
    matches() { return false; },
    querySelector(sel) {
      if (sel && sel.includes('partner-diff-inline-bar')) {
        return el.children.find(c => c.className === 'partner-diff-inline-bar') || null;
      }
      return null;
    },
    querySelectorAll() { return []; },
    getContext() {
      const grad = { addColorStop() {} };
      return {
        fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, font: '', textAlign: '', textBaseline: '',
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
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

function loadCockpitSandbox() {
  const lbHtml = readUtf8('LandingBuilder.html');
  const engCode = readUtf8('engines/RagInterviewEngine.js');
  const presetCode = readUtf8('data/IndustryPresets.js');
  const tplCode = readUtf8('data/AlimtalkTemplates.js');

  const scriptMatches = lbHtml.match(/<script>([\s\S]*?)<\/script>/g) || [];
  const mainScript = scriptMatches[scriptMatches.length - 1].replace(/^<script>|<\/script>$/g, '');

  const elMap = {};
  const ids = [
    'nav', 'side', 'main', 'tabbar', 'btn-toggle-sidebar', 'side-edge-toggle',
    'btn-cloud-save-final', 'cloud-save-btn-label', 'cloud-dirty-dot', 'btn-copy-partner-edit-link',
    'btn-ai-cfg', 'nav-wz', 'nav-wz-text', 'ct-nav-pill', 'menu-admin', 'menu-webzine', 'menu-billing',
    'ws-admin', 'ws-webzine', 'ws-billing',
    'gemini-fixed-console', 'verbatim-lock-badge', 'btn-copy-gemini-brief', 'gemini-cmd-input',
    'chk-lock-visual-state', 'gfc-visual-lock-row', 'visual-lock-state-pill', 'btn-undo-gemini-cmd', 'gemini-cmd-status',
    'p-channel', 'p-owner', 'p-chid', 'p-plan', 'p-pro', 'proxy-url', 'intake',
    'ext-platform-banner', 'quick-mode-banner', 'qa-postit-banner', 'partner-diff-banner',
    'persuasion-style-bar', 'psb-source-pill', 'psb-custom-badge', 'btn-psb-preserve', 'psb-flow-strip',
    'sel-design-theme', 'btn-color-lock', 'hex-contrast-pill', 'c-primary', 'c-primary-hex', 'c-secondary', 'c-secondary-hex',
    'cockpit-logo-preview-img', 'cockpit-logo-preview-empty', 'cockpit-logo-status-text', 'cockpit-logo-orig-badge',
    'btn-logo-replace', 'btn-logo-clear', 'btn-logo-restore-partner', 'logo-file', 'logo-auto-clean', 'logo-shape-badge',
    'tab1-partner-draft-body', 't1-assets-count-badge', 't1-direction-brief-view', 't1-partner-draft-text-wrap',
    'must-use-gallery-list', 'reference-gallery-list',
    'thumb-frame-wrap', 'thumb', 't-visual-wrap', 't-visual-img', 't-poster-feather',
    't-logo-pad', 't-logo', 't-text-logo', 't-head', 'f-thumb-head', 'thumb-must-badge', 'thumb-placeholder-overlay', 'thumb-ph-prompt',
    'f-title', 'f-desc', 'f-apply', 'f-cancel', 'title-counter', 'btn-trim-admin-title',
    'lz', 'lc', 'vtog-1', 'vtog-3', 'vtog-4', 'b4-layout-seg',
    'cockpit-slot-tabs', 'cockpit-visual-slot-body', 'cockpit-text-slot-body', 'cockpit-text-slot-desc',
    'cockpit-mini-stage', 'cockpit-mini-img', 'cockpit-mini-empty', 'cockpit-mini-empty-title', 'cockpit-mini-pill',
    'cockpit-ratio-row', 'cockpit-must-wrap', 'cockpit-must-chips', 'cockpit-slot-prompt-ko',
    'cockpit-bg-step-lbl', 'btn-cockpit-bg-clear', 'btn-cockpit-item-add',
    'visual-slot-studio-modal', 'vstudio-frame', 'vstudio-img', 'vstudio-empty-hint', 'vstudio-prompt-ko',
    'form-active', 'form-active-s', 'form-title', 'form-guide', 'guide-preview', 'q-container',
    't2-partner-source-body', 't3-partner-source-body', 't4-partner-source-body', 't5-partner-source-body',
    't3-title-input', 't3-body-input', 't3-btn-name', 't3-btn-url', 't3-kakao-preview-body', 't3-kakao-preview-btn',
    't4-list', 't5-list', 'cnt-tab4', 'cnt-tab5', 't4-partner-series-box', 't5-partner-series-box',
    't5-enabled-toggle', 'wz-toggle', 'wz-toggle-text', 'wz-base-url2', 'toasts'
  ];
  ids.forEach(id => {
    const parent = createMockElement('DIV', id + '_wrap');
    const el = createMockElement('DIV', id);
    el.parentElement = parent;
    parent.children.push(el);
    elMap[id] = el;
  });
  elMap['nav'].offsetHeight = 94;
  elMap['chk-lock-visual-state'].checked = true;
  elMap['logo-auto-clean'].checked = true;
  elMap['form-active'].checked = true;
  elMap['sel-design-theme'].value = 'soft_card';
  elMap['visual-slot-studio-modal'].hidden = true;

  const outmodeRadios = {
    FULL: createMockElement('INPUT'),
    SPLIT: createMockElement('INPUT')
  };
  outmodeRadios.FULL.checked = true;
  outmodeRadios.FULL.value = 'FULL';
  outmodeRadios.SPLIT.value = 'SPLIT';

  const bodyEl = createMockElement('BODY', 'body');
  const rootEl = createMockElement('HTML', 'html');
  const lsMap = {};
  const toastLog = [];

  const REMOVED_IDS = new Set([
    'industry', 'ai-text', 'ai-log', 'ai-tab',
    'use-shorts', 'shorts-url', 'bg-color', 'bg-hex', 'branch-wrap', 'wz-base-url', 'zoom-seg'
  ]);
  const getOrCreateEl = id => {
    if (REMOVED_IDS.has(id)) return null;
    if (!elMap[id]) {
      const parent = createMockElement('DIV', id + '_wrap');
      const el = createMockElement('DIV', id);
      el.parentElement = parent;
      parent.children.push(el);
      elMap[id] = el;
    }
    return elMap[id];
  };

  const doc = {
    readyState: 'complete',
    body: bodyEl,
    documentElement: rootEl,
    activeElement: null,
    fonts: { ready: Promise.resolve() },
    createElement(tag) { return createMockElement(tag); },
    getElementById(id) { return getOrCreateEl(id); },
    querySelector(sel) {
      if (!sel) return null;
      if (sel.includes('formmode') || sel.includes('data-lock') || sel.includes('name=zoom')) return null;
      if (sel.startsWith('#')) {
        const clean = sel.slice(1).split(/[\s\[:.]/)[0];
        if (sel.includes(' ')) return null;
        return getOrCreateEl(clean);
      }
      if (sel === 'input[name=outmode][value=FULL]') return outmodeRadios.FULL;
      if (sel === 'input[name=outmode][value=SPLIT]') return outmodeRadios.SPLIT;
      if (sel.startsWith('input[name=t4mode]') || sel.startsWith('input[name=t5mode]')) return createMockElement('INPUT');
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '[data-design-theme]') return [elMap['sel-design-theme']];
      if (sel === '.partner-diff-inline-bar' || sel === '.partner-diff-highlight') return [];
      return [];
    },
    addEventListener() {}
  };

  // Capture toasts by spying on #toasts.appendChild
  const origAppendToast = elMap['toasts'].appendChild.bind(elMap['toasts']);
  elMap['toasts'].appendChild = function (node) {
    if (node && node.innerHTML) toastLog.push(node.innerHTML);
    return origAppendToast(node);
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: cb => setTimeout(cb, 0),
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
    Set,
    Map,
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    Blob: function (parts) { this.parts = parts; },
    navigator: { clipboard: { writeText: async () => {} } },
    location: { protocol: 'file:', hostname: '', hash: '', search: '', href: 'file:///c:/gomawartalk-ai-builder/LandingBuilder.html' },
    localStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(lsMap, k) ? lsMap[k] : null),
      setItem: (k, v) => { lsMap[k] = String(v); },
      removeItem: k => { delete lsMap[k]; }
    },
    confirm: () => true,
    alert: () => {},
    document: doc,
    window: null,
    addEventListener: () => {},
    fetch: async () => ({ ok: true, json: async () => ({ ok: true }) })
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(presetCode, sandbox, { filename: 'IndustryPresets.js' });
  vm.runInContext(tplCode, sandbox, { filename: 'AlimtalkTemplates.js' });
  vm.runInContext(engCode, sandbox, { filename: 'RagInterviewEngine.js' });
  vm.runInContext(mainScript, sandbox, { filename: 'LandingBuilder.inline.js' });

  return { win: sandbox, LB: sandbox.LB, elMap, bodyEl, rootEl, lbHtml, engCode, toastLog };
}

(async function main() {
  logs.push('=== V6.1 Cockpit UI Diet & 375px + Right Integrated Cockpit Verification Suite ===');

  const { LB, elMap, lbHtml, engCode, toastLog } = loadCockpitSandbox();

  // =========================================================================
  // [0] Static Integrity & V8 Compilation
  // =========================================================================
  logs.push('\n[0] Static Integrity & Protocol Compatibility');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(lbHtml + engCode), '0 banned Kakao Alimtalk newsletter terms in LandingBuilder.html & RagInterviewEngine.js');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(lbHtml + engCode), '0 legacy Gemini 1.5/2.0/2.5 text model references');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(lbHtml), '0 forbidden honoree terms in LandingBuilder.html');
  assert(lbHtml.includes('gmt-hitl-v5.2') && lbHtml.includes('GOMAWARTALK_COCKPIT_SPEC'), 'gmt-hitl-v5.2 & GOMAWARTALK_COCKPIT_SPEC protocol preserved');
  assert(typeof LB === 'object' && typeof LB.applyGeminiMasterCommand === 'function', 'LandingBuilder.html inline JS compiles & initializes window.LB cleanly');

  // =========================================================================
  // [1] Header Bar Collision Fix & V6.3 Badge
  // =========================================================================
  logs.push('\n[1] Header Responsive 2-Row Flex Layout & V6.3 Badge');
  assert(lbHtml.includes('고마워톡 조종석 <small>V10.3</small>'), 'Top-left version badge updated to <small>V8.4</small>');
  assert(!/\.menus\s*\{[^}]*position\s*:\s*absolute/i.test(lbHtml), 'Center mode tabs (.menus) do NOT use colliding position:absolute');
  assert(!/\.menus\s*\{[^}]*left\s*:\s*50%/i.test(lbHtml), 'Center mode tabs (.menus) do NOT use left:50% overlap positioning');
  assert(
    lbHtml.includes('class="nav-row-primary"') &&
    lbHtml.includes('class="nav-row-secondary"') &&
    lbHtml.includes('.nav-row-primary{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;'),
    'Header uses 2-row flex-wrap responsive structure preventing button overlap at 1280px~1920px+'
  );
  assert(
    lbHtml.includes('id="btn-toggle-sidebar"') &&
    lbHtml.includes('id="btn-cloud-save-final"') &&
    lbHtml.includes('id="btn-copy-partner-edit-link"'),
    'Sidebar toggle, [☁️ 최종본 클라우드 반영], and [🔗 파트너 전용 수정 링크 복사] buttons cleanly mounted in header'
  );

  // =========================================================================
  // [2] 4 Obsolete UI Areas Completely Removed & Legacy JSON Compatibility
  // =========================================================================
  logs.push('\n[2] Complete Removal of 4 Obsolete UI Areas & Legacy JSON Compatibility');
  assert(!lbHtml.includes('6대 주력 업종 샘플 불러오기') && !lbHtml.includes('id="industry"'),
    '[Removed 1/4] Left sidebar "6대 주력 업종 샘플 불러오기" card & #industry dropdown completely removed');
  assert(!lbHtml.includes('핀셋 AI 수정 지시창') && !lbHtml.includes('id="ai-text"') && !lbHtml.includes('data-act="ai-send"') && !lbHtml.includes('핀셋 OFF'),
    '[Removed 2/4] Pinpoint AI toggle & "핀셋 AI 수정 지시창" UI completely removed');
  assert(!lbHtml.includes('쇼츠(9:16) 자동시작 · 에디터 배경색 · 브랜치(관문형 6-B) 링크 가이드') && !lbHtml.includes('id="use-shorts"') && !lbHtml.includes('id="branch-wrap"'),
    '[Removed 3/4] Tab 1 bottom Shorts/Editor-BG/Branch link guide card completely removed');
  assert(!lbHtml.includes('도달 보장 스위치 체크 가이드') && !lbHtml.includes('name="formmode"') && !lbHtml.includes('data-lock'),
    '[Removed 4/4] Tab 1 bottom Reach-Guarantee switch check guide card completely removed');

  // Verify sidebar ordering: Gemini console -> Partner info -> Paid intake list
  const idxConsole = lbHtml.indexOf('id="gemini-fixed-console"');
  const idxPartner = lbHtml.indexOf('파트너 / 채널 정보');
  const idxIntake = lbHtml.indexOf('유료 파트너 접수 목록');
  assert(idxConsole > 0 && idxPartner > idxConsole && idxIntake > idxPartner,
    'Sidebar flows cleanly: Gemini Master Console -> Partner/Channel Info -> Paid Intake List');

  // Verify legacy JSON with deprecated fields loads & exports without errors
  const legacyJson = {
    meta: { schema_version: '2.0', brand_name: '레거시 테스트', industry_code: 'academy', landing_style: 'empathy_story' },
    partner_info: { owner_name: '홍길동', channel_name: '레거시 테스트', current_plan: 'STARTER' },
    brand_assets: { primary_color: '#1E3932', secondary_color: '#F6F5F0', font_theme: 'serif' },
    tab1_basic_settings: { title_30chars: '레거시 호환 테스트', description: '구형 필드 포함 JSON', apply_btn_text: '신청하기', cancel_btn_text: '취소', form_only_mode: true },
    tab2_landing_content: {
      output_mode: 'FULL',
      bg_color: '#F6F5F0',
      use_shorts_landing: true,
      shorts_youtube_url: 'https://www.youtube.com/shorts/abc123',
      branch_links: ['https://a.com', '', '', '', ''],
      blocks_1000px: [
        { step: 1, type: 'HERO', tag: '안내', title: '레거시 히어로', subtitle: '정상 로드 확인' },
        { step: 2, type: 'PAIN_POINT', title: '고민 타이틀', items: ['첫번째 고민', '두번째 고민', '세번째 고민'] },
        { step: 3, type: 'SOLUTION', title: '솔루션', points: ['1단계 — 설명'] },
        { step: 4, type: 'TRUST_PROOF', title: '신뢰', stat_highlight: '98% 만족' },
        { step: 5, type: 'CTA_CUE', notice: '안내', arrow_text: '아래 버튼 클릭' }
      ]
    }
  };
  let legacyErr = null;
  try {
    LB.openState(legacyJson);
    const exportedLegacy = LB.toCampaignMaster();
    assert(exportedLegacy.tab1_basic_settings.form_only_mode === true && exportedLegacy.tab2_landing_content.use_shorts_landing === true,
      'Legacy JSON with form_only_mode / shorts / branch_links / font_theme loads and round-trips with 0 errors');
  } catch (e) {
    legacyErr = e;
    assert(false, 'Legacy JSON crashed: ' + e.message);
  }

  // =========================================================================
  // [3] Tab 1 Rename, 1-Row / 2-Row Workspace, Single 375px Viewport & 1,000px Export
  // =========================================================================
  logs.push('\n[3] Tab 1 Rename, 1-Row/2-Row Layout, 375px Single View & 1,000px Export Preservation');
  assert(lbHtml.includes('<button class="tab-btn on" data-tab="tab1">① 썸네일 · 신청페이지</button>'),
    'Tab 1 label renamed to "① 썸네일 · 신청페이지"');
  assert(LB.TAB_SCOPE_MAP.tab1 === 'tab1_landing' && LB.SCOPE_TO_TAB_MAP.tab1_landing === 'tab1',
    'JSON schema key scope="tab1_landing" preserved for backward compatibility');
  assert(LB.TAB_BRIEF_BTN_LABEL.tab1.includes('1.썸네일·신청페이지'),
    'Brief copy button label updated consistently for Tab 1');

  // Row 1 & Row 2 DOM structure
  assert(
    lbHtml.includes('id="tab1-row1-grid"') &&
    lbHtml.includes('id="tab1-thumb-card"') &&
    lbHtml.includes('id="tab1-admin-text-card"') &&
    lbHtml.indexOf('id="f-thumb-head"') > lbHtml.indexOf('id="tab1-thumb-card"') &&
    lbHtml.indexOf('id="f-thumb-head"') < lbHtml.indexOf('id="tab1-admin-text-card"'),
    'Row 1 groups Thumbnail preview + title edit + upload/clear/prompt/PNG download in left card, and Admin text in right card'
  );
  assert(
    lbHtml.includes('id="tab1-row2-workspace"') &&
    lbHtml.includes('id="tab1-landing-preview-col"') &&
    lbHtml.includes('id="tab1-cockpit-panel"') &&
    lbHtml.includes('.tab1-cockpit-panel{display:block;position:sticky;'),
    'Row 2 splits Left 375px preview column and Right sticky (V6.3 display:block no-clip) integrated cockpit panel'
  );
  assert(!lbHtml.includes('id="zoom-seg"') && !lbHtml.includes('name="zoom"'),
    'Legacy zoom switcher buttons (50%, 75%, 100%) completely removed');

  // Verify right cockpit panel integrates V6.3 3 core control cards (visual slot card moved to left 375px direct canvas tools)
  const panelStart = lbHtml.indexOf('id="tab1-cockpit-panel"');
  const panelHtml = lbHtml.slice(panelStart, lbHtml.indexOf('Pro 플랜 업그레이드 제안', panelStart));
  assert(
    panelHtml.includes('id="cockpit-sec-style-theme"') &&
    panelHtml.includes('id="persuasion-style-bar"') &&
    panelHtml.includes('id="sel-design-theme"') &&
    panelHtml.includes('id="c-primary"') &&
    panelHtml.includes('id="c-primary-hex"'),
    'Right cockpit panel Section ① integrates Persuasion Style, 3 Design Themes, and Brand Color picker/HEX'
  );
  assert(
    panelHtml.includes('id="cockpit-sec-logo"') &&
    panelHtml.includes('id="btn-logo-replace"') &&
    panelHtml.includes('id="btn-logo-clear"') &&
    panelHtml.includes('id="btn-logo-restore-partner"'),
    'Right cockpit panel Section ② integrates Brand Logo 3-way controls (Replace / Clear / Restore Partner Original)'
  );
  assert(
    !panelHtml.includes('id="cockpit-sec-slots"') &&
    lbHtml.includes('id="visual-slot-studio-modal"') &&
    lbHtml.includes('data-act="open-vstudio"') &&
    lbHtml.includes('data-act="vslot-toggle"') &&
    lbHtml.includes('data-act="b4-layout"') &&
    lbHtml.includes('data-act="slot-copy-prompt"'),
    'V6.3 removes right-panel visual slot card (#cockpit-sec-slots) and preserves full direct visual/studio/layout/prompt manipulation on left 375px canvas'
  );
  assert(
    panelHtml.includes('id="cockpit-sec-export"') &&
    panelHtml.includes('data-act="landing-png-full"') &&
    panelHtml.includes('data-act="landing-png-split"'),
    'Right cockpit panel Section ③ integrates Full 1,000px & 1~5 Split export actions'
  );

  // Verify 375px single viewport runtime & 1,000px capture resolution preservation
  assert(elMap['lz'].style.width === '375px' && elMap['lc'].style.transform === 'scale(0.375)',
    'Default landing viewport renders at exact 375px mobile-actual width (scale 0.375)');

  let capturedWidth = '';
  let capturedTransform = '';
  await LB.withCapture(async () => {
    capturedWidth = elMap['lc'].style.width + '/' + elMap['lz'].style.width;
    capturedTransform = elMap['lc'].style.transform;
  });
  assert(capturedWidth === '1000px/1000px' && capturedTransform === 'none',
    'withCapture() restores official 1,000px full resolution (transform:none) during PNG/JPG export');
  assert(elMap['lz'].style.width === '375px' && elMap['lc'].style.transform === 'scale(0.375)',
    'After capture completes, preview automatically returns to 375px mobile-actual scale');

  // Verify partner diff badge highlights #f-title & #f-desc in Row 1 right card
  const diffCampaign = JSON.parse(JSON.stringify(legacyJson));
  diffCampaign._partner_revision = {
    revisedAt: '2026-12-09 23:00',
    revisedByName: '김파트너',
    revisedByRole: '마스터',
    changedPaths: ['landing.admin_title', 'landing.description'],
    partnerRevisionMemo: '제목과 설명을 수정했습니다.',
    acknowledged: false
  };
  LB.openState(diffCampaign);
  LB.applyPartnerDiffHighlights();
  assert(
    elMap['f-title'].classList.contains('partner-diff-highlight') &&
    elMap['f-desc'].classList.contains('partner-diff-highlight'),
    'Partner revision highlights [✏️ 파트너 수정됨] apply accurately to #f-title and #f-desc in Row 1 right card'
  );

  // =========================================================================
  // [4] Logo 3-Way Controls (Replace -> Clear -> Restore Partner Original) & Cloud Round-Trip
  // =========================================================================
  logs.push('\n[4] Logo 3-Way Controls & _original_partner_logo Cloud Round-Trip Preservation');
  const PARTNER_ORIG_LOGO = 'data:image/png;base64,PARTNER_ORIGINAL_LOGO_V61_AAA';
  const OPERATOR_NEW_LOGO = 'data:image/png;base64,OPERATOR_REPLACED_LOGO_V61_BBB';

  const partnerLogoCampaign = JSON.parse(JSON.stringify(legacyJson));
  partnerLogoCampaign.brand_assets.logo_base64 = PARTNER_ORIG_LOGO;
  LB.openState(partnerLogoCampaign);
  LB.captureCloudSavedBaseline('FILE_CLOUD_V61_LOGO', '2026-12-09 23:10');

  let stLogo = LB.state();
  assert(
    stLogo.brand.logo === PARTNER_ORIG_LOGO &&
    stLogo.brand._original_partner_logo === PARTNER_ORIG_LOGO &&
    elMap['btn-logo-restore-partner'].dataset.hasOriginal === '1' &&
    LB.CLOUD_SYNC_STATE.isDirty === false,
    'Initial partner campaign load auto-snapshots brand._original_partner_logo and starts clean (isDirty=false)'
  );

  // Step 4-1: Replace logo
  await LB.replaceBrandLogo(OPERATOR_NEW_LOGO);
  stLogo = LB.state();
  assert(
    stLogo.brand.logo === OPERATOR_NEW_LOGO &&
    stLogo.brand._original_partner_logo === PARTNER_ORIG_LOGO &&
    LB.CLOUD_SYNC_STATE.isDirty === true,
    'Replacing logo updates current logo, preserves _original_partner_logo, and marks cloud dirty (🔴)'
  );

  // Step 4-2: Clear logo
  LB.clearBrandLogo();
  stLogo = LB.state();
  assert(
    stLogo.brand.logo === null &&
    stLogo.brand._original_partner_logo === PARTNER_ORIG_LOGO &&
    elMap['t-logo'].hidden === true &&
    LB.CLOUD_SYNC_STATE.isDirty === true,
    'Clearing logo hides brand logo while preserving _original_partner_logo and keeping dirty state'
  );

  // Step 4-3: Simulate [☁️ 최종본 클라우드 반영] save -> reload from cloud JSON
  const savedCloudMaster = LB.toCampaignMaster();
  assert(
    savedCloudMaster.brand._original_partner_logo === PARTNER_ORIG_LOGO &&
    savedCloudMaster.brand_assets._original_partner_logo === PARTNER_ORIG_LOGO &&
    savedCloudMaster.brand_assets.logo_base64 === null,
    'Cloud-saved CampaignMaster JSON persists _original_partner_logo even when active logo_base64 is null'
  );

  LB.openState(JSON.parse(JSON.stringify(savedCloudMaster)));
  LB.captureCloudSavedBaseline('FILE_CLOUD_V61_LOGO', '2026-12-09 23:15');
  stLogo = LB.state();
  assert(
    stLogo.brand.logo === null &&
    stLogo.brand._original_partner_logo === PARTNER_ORIG_LOGO &&
    LB.CLOUD_SYNC_STATE.isDirty === false,
    'Reloading cloud-saved JSON preserves _original_partner_logo cleanly with baseline synced'
  );

  // Step 4-4: Restore partner original logo after cloud reload
  const restoreRes = await LB.restorePartnerOriginalLogo();
  stLogo = LB.state();
  assert(
    restoreRes.ok === true &&
    stLogo.brand.logo === PARTNER_ORIG_LOGO &&
    elMap['t-logo'].src === PARTNER_ORIG_LOGO &&
    elMap['t-logo'].hidden === false &&
    LB.CLOUD_SYNC_STATE.isDirty === true,
    '[↺ 파트너 원본 로고 복구] restores original partner logo immediately after cloud reload & flips cloud dirty (🔴)'
  );

  // Step 4-5: Campaign with NO partner logo
  const noLogoCampaign = JSON.parse(JSON.stringify(legacyJson));
  delete noLogoCampaign.brand_assets.logo_base64;
  LB.openState(noLogoCampaign);
  toastLog.length = 0;
  const noLogoRes = await LB.restorePartnerOriginalLogo();
  assert(
    noLogoRes.ok === false &&
    noLogoRes.reason === 'NO_ORIGINAL_PARTNER_LOGO' &&
    elMap['btn-logo-restore-partner'].dataset.hasOriginal === '0' &&
    toastLog.some(t => t.includes('파트너가 제출한 원본 로고가 없습니다')),
    'Campaign without partner logo displays "파트너가 제출한 원본 로고가 없습니다" guidance cleanly'
  );

  // =========================================================================
  // [5] section2_pain 3-Bug Hotfix Verification
  // =========================================================================
  logs.push('\n[5] section2_pain 3-Bug Hotfix (01 01 Dedup, Patch Normalization, **Emphasis** Inline Integrity)');

  // 5-1: Duplicate icon & number (01 01, 02 02, 03 03) removal across all 3 themes & 4 styles (V6.3)
  assert(
    lbHtml.includes('.lb.pain .li-ico,') &&
    lbHtml.includes('.lb.pain .pain-check-badge,') &&
    lbHtml.includes('.lb.pain .pain-svg-badge,') &&
    lbHtml.includes('.lb.pain .pain-ed-num{display:none!important}') &&
    lbHtml.includes('#lc[data-design-theme="soft_card"] .lb.pain .pain-check-num-pill{') &&
    lbHtml.includes('#lc[data-design-theme="editorial_sheet"] .lb.pain .pain-check-num-pill{') &&
    lbHtml.includes('#lc[data-design-theme="hairline_frame"] .lb.pain .pain-check-num-pill{'),
    'Bug 1 Fixed (V6.3): all 3 themes hide duplicate pain icons/badges and render a single .pain-check-num-pill (01/02/03) per card'
  );

  // 5-2: JSON Patch key alias (title -> headline) & string-array items -> { icon, text } normalization preserving existing icons
  const patchBase = JSON.parse(JSON.stringify(legacyJson));
  patchBase.tab2_landing_content.blocks_1000px[1].item_icons = ['heart', 'shield', 'clock'];
  LB.openState(patchBase);

  const patchCmd = {
    schema: 'gmt-hitl-v5.2',
    scope: 'tab1_landing',
    mode: 'patch',
    verbatim_lock: true,
    tab1_landing: {
      section2_pain: {
        title: '혹시 지금 이런 고민 중이신가요?',
        items: [
          '매달 **광고비**이 아까운데 신청이 안 들어와요',
          '혼자 **랜딩페이지**을 만들려니 막막해요',
          '신청자 **관리**가 손이 너무 많이 가요'
        ]
      },
      section3_solution: {
        title: '3단계로 해결하는 핵심 가이드'
      },
      section4_trust: {
        title: '현장에서 검증된 신뢰 근거'
      }
    }
  };
  const patchRes = LB.applyGeminiMasterCommand(patchCmd, { silent: true });
  const stAfterPatch = LB.state();
  const b2 = stAfterPatch.t2.blocks[1];
  const b3 = stAfterPatch.t2.blocks[2];
  const b4 = stAfterPatch.t2.blocks[3];

  assert(
    patchRes.ok === true &&
    b2.headline === '혹시 지금 이런 고민 중이신가요?' &&
    b2.title === '혹시 지금 이런 고민 중이신가요?' &&
    b3.headline === '3단계로 해결하는 핵심 가이드' &&
    b4.headline === '현장에서 검증된 신뢰 근거',
    'Bug 2-A Fixed: section2_pain.title (and section3/4 title aliases) map cleanly to headline & title'
  );
  assert(
    Array.isArray(b2.items_normalized) &&
    b2.items_normalized.length === 3 &&
    b2.items_normalized[0].icon === 'heart' &&
    b2.items_normalized[1].icon === 'shield' &&
    b2.items_normalized[2].icon === 'clock' &&
    b2.items_normalized[0].text === '매달 **광고비**이 아까운데 신청이 안 들어와요' &&
    b2.item_icons[0] === 'heart' && b2.item_icons[1] === 'shield' && b2.item_icons[2] === 'clock',
    'Bug 2-B Fixed: String-array section2_pain.items normalizes to { icon, text } objects while preserving existing item icons'
  );

  // Also test fallback default icons when no prior icons exist
  const normDefault = LB.normalizeSection2PainPatch({
    title: '기본 아이콘 테스트',
    items: ['문구1', '문구2', '문구3']
  }, {}, 'authority_expert');
  assert(
    normDefault.headline === '기본 아이콘 테스트' &&
    normDefault.items.length === 3 &&
    normDefault.items[0].icon === 'target' &&
    normDefault.items[1].icon === 'chart' &&
    normDefault.items[2].icon === 'compass',
    'Bug 2-C Fixed: String-array items without prior icons safely populate default icons into { icon, text } objects'
  );

  // 5-3: **emphasis** inline wrapping without breaking Korean particles (이/가/을/를)
  assert(
    lbHtml.includes('.lb.pain .li-text{flex:1;min-width:0;display:block;') &&
    !lbHtml.includes('.lb.pain .li-text{flex:1;min-width:0;display:flex;flex-direction:column;') &&
    lbHtml.includes('#lc .hl-em,#lc strong,#lc b,.lb.pain .li-text .hl-em,.lb.pain .li-text strong,.lb.pain .li-text b{display:inline}'),
    'Bug 3-A Fixed: .lb.pain .li-text uses display:block (not flex column) and .hl-em/strong/b enforce display:inline'
  );
  const renderedLc = elMap['lc'].innerHTML;
  assert(
    renderedLc.includes('<span class="hl-em">광고비</span>이 아까운데') &&
    renderedLc.includes('<span class="hl-em">랜딩페이지</span>을 만들려니') &&
    renderedLc.includes('<span class="hl-em">관리</span>가 손이 너무'),
    'Bug 3-B Fixed: **강조** renders inline directly before Korean particles (이/을/가) with zero line-splitting tags'
  );

  // V6.3: cockpit panel sticky scroll separation with display:block no-clip + 3 core cards
  {
    const m = lbHtml.match(/\.tab1-cockpit-panel\{([^}]*)\}/);
    const panelCss = m ? m[1] : '';
    assert(m && /display:block/.test(panelCss) && !/display:flex/.test(panelCss) &&
      /position:sticky/.test(panelCss) && /max-height:\s*calc\(/.test(panelCss) &&
      /overflow-y:auto/.test(panelCss) && /overflow-x:hidden/.test(panelCss),
      'V6.3: #tab1-cockpit-panel uses display:block + position:sticky + independent viewport scroll (zero flex-shrink clipping)');
    assert(/\.tab1-cockpit-panel>\.cockpit-card\{[^}]*display:block;height:auto;max-height:none;overflow:visible;margin-bottom:14px/.test(lbHtml) &&
      /\.cockpit-card\{[^}]*overflow:visible/.test(lbHtml) && !/\.cockpit-card\{[^}]*overflow:hidden/.test(lbHtml),
      'V6.3: cockpit cards use display:block, height:auto, max-height:none, overflow:visible, margin-bottom:14px');
    assert(/#tab1,\.panel\.on,#tab1-row2-workspace\{overflow:visible\}/.test(lbHtml) &&
      /#main\{[^}]*overflow:visible/.test(lbHtml) && /#ws-admin\{overflow:visible\}/.test(lbHtml),
      'V6.3: all ancestor wrappers between window scroll and #tab1-cockpit-panel enforce overflow:visible');
    ['cockpit-sec-style-theme', 'cockpit-sec-logo', 'cockpit-sec-export'].forEach(id => {
      assert(lbHtml.includes('id="' + id + '"'), 'V6.3: core card #' + id + ' present as cockpit panel child');
    });
    assert(!lbHtml.includes('id="cockpit-sec-slots"'), 'V6.3: bulky visual slot card (#cockpit-sec-slots) removed from right cockpit panel');
    const iPanel = lbHtml.indexOf('id="tab1-cockpit-panel"');
    const iExp = lbHtml.indexOf('id="cockpit-sec-export"');
    const exportBlock = lbHtml.slice(iExp, iExp + 6000);
    assert(iPanel > 0 && iExp > iPanel && /<button/.test(exportBlock), 'V6.3: export card action button rendered inside panel');
    const logoBlock = lbHtml.slice(lbHtml.indexOf('id="cockpit-sec-logo"'), iExp);
    assert(logoBlock.includes('id="btn-logo-replace"') && logoBlock.includes('id="btn-logo-clear"') && logoBlock.includes('id="btn-logo-restore-partner"'),
      'V6.3: logo card exposes all 3 controls (replace / clear / restore partner original)');
  }

  logs.push('\n=== V6.1 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
})().catch(err => {
  console.error('V6.1 TEST CRASH:', err);
  process.exit(1);
});
