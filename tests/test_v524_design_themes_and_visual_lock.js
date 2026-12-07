/**
 * tests/test_v524_design_themes_and_visual_lock.js
 * V5.2.4 「Pretendard 서체 단일화 · 왼쪽 세로 띠 0% 에디토리얼 디자인 테마 3종
 * (soft_card / editorial_sheet / hairline_frame) · JSON 적용 시 내 사진·비율·구도 하드 락 & custom 전환」
 * 종합 자동화 테스트 스위트
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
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

function readUtf8(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function findGitExe() {
  const candidates = [
    'git',
    'C:\\Program Files\\Git\\cmd\\git.exe',
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.2\\resources\\app\\git\\cmd\\git.exe',
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.1\\resources\\app\\git\\cmd\\git.exe'
  ];
  for (const cand of candidates) {
    try {
      execFileSync(cand, ['--version'], { stdio: 'ignore' });
      return cand;
    } catch (e) {}
  }
  return null;
}

function makeFakeElement(id, tagName, dataset) {
  const classes = new Set();
  const attrs = {};
  return {
    id: id || '',
    tagName: (tagName || 'DIV').toUpperCase(),
    value: '',
    checked: false,
    hidden: false,
    disabled: false,
    innerHTML: '',
    textContent: '',
    innerText: '',
    offsetHeight: 2400,
    clientWidth: 500,
    clientHeight: 340,
    naturalWidth: 1200,
    naturalHeight: 900,
    dataset: Object.assign({}, dataset || {}),
    style: { setProperty: () => {}, background: '', width: '', height: '' },
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (c, force) => { if (force === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); } else if (force) classes.add(c); else classes.delete(c); },
      contains: c => classes.has(c)
    },
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: k => attrs[k] || '',
    removeAttribute: k => { delete attrs[k]; },
    hasAttribute: k => Object.prototype.hasOwnProperty.call(attrs, k),
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    focus: () => {},
    blur: () => {},
    appendChild: () => {},
    remove: () => {},
    getContext: () => ({
      fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      fillRect: () => {}, clearRect: () => {}, rect: () => {}, roundRect: () => {},
      beginPath: () => {}, arc: () => {}, ellipse: () => {}, fill: () => {}, stroke: () => {},
      moveTo: () => {}, lineTo: () => {}, bezierCurveTo: () => {}, quadraticCurveTo: () => {}, closePath: () => {},
      save: () => {}, restore: () => {}, clip: () => {}, translate: () => {}, scale: () => {}, rotate: () => {},
      drawImage: () => {}, fillText: () => {}, measureText: () => ({ width: 50 }), setLineDash: () => {}
    }),
    toDataURL: () => 'data:image/png;base64,MOCK_CANVAS',
    getBoundingClientRect: () => ({ width: 500, height: 340, left: 0, top: 0 })
  };
}

function bootSandbox(lbHtml) {
  const inlineMatch = lbHtml.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  if (!inlineMatch) throw new Error('LandingBuilder inline script not found');
  const scriptSrc = inlineMatch[1];

  const els = {};
  const cssVars = {};
  const getEl = sel => {
    if (!els[sel]) els[sel] = makeFakeElement(sel.replace(/^#/, ''));
    return els[sel];
  };

  const designThemeSelect = makeFakeElement('sel-design-theme', 'SELECT');
  designThemeSelect.value = 'soft_card';
  els['#sel-design-theme'] = designThemeSelect;

  const chkLockVisual = makeFakeElement('chk-lock-visual-state', 'INPUT');
  // Mirror HTML attribute <input type="checkbox" id="chk-lock-visual-state" checked>
  chkLockVisual.checked = /<input[^>]+id="chk-lock-visual-state"[^>]+checked/i.test(lbHtml);
  els['#chk-lock-visual-state'] = chkLockVisual;

  const ratioButtons = ['16:9', '4:3', '3:4', '1:1', 'auto'].map(r => makeFakeElement('vs-ratio-' + r, 'BUTTON', { ratio: r }));
  ['#visual-slot-studio-modal', '#vstudio-title', '#vstudio-must-badge', '#vstudio-ratio-bar', '#vstudio-ratio-fixed',
   '#vstudio-b4-layout-seg', '#vstudio-frame', '#vstudio-img', '#vstudio-empty-hint', '#vstudio-adjust-status',
   '#btn-studio-watermark-cut', '#btn-vstudio-reset', '#btn-vstudio-toggle-vis', '#btn-vstudio-clear-img',
   '#vstudio-must-chips', '#vstudio-prompt-ko', '#studio-ratio-sync-hint',
   '#gfc-visual-lock-row', '#visual-lock-state-pill', '#verbatim-lock-badge', '#btn-copy-gemini-brief',
   '#btn-undo-gemini-cmd', '#gemini-cmd-status', '#gemini-cmd-input',
   '#thumb-must-badge', '#thumb-placeholder-overlay', '#thumb-ph-prompt', '#t-visual-wrap', '#t-visual-img',
   '#qa-postit-banner', '#toasts', '#lc', '#lz', '#thumb', '#t-head', '#f-thumb-head', '#f-title', '#f-desc', '#f-apply', '#f-cancel',
   '#title-counter', '#p-channel', '#p-owner', '#p-chid', '#p-plan', '#p-pro', '#use-shorts', '#shorts-url', '#bg-color', '#bg-hex',
   '#form-active', '#form-active-s', '#form-title', '#form-guide', '#guide-preview', '#q-container',
   '#t3-title-input', '#t3-body-input', '#t3-btn-name', '#t3-btn-url', '#t3-char-counter', '#t3-btn-counter',
   '#t3-prev-body', '#t3-prev-btn', '#t3-prev-ch', '#t3-prev-av', '#t3-banned-warn',
   '#t4-list', '#t5-list', '#cnt-tab4', '#cnt-tab5', '#t5-enabled-toggle', '#t5-enabled-badge', '#t5-disabled-notice', '#t5-active-body',
   '#c-primary', '#c-primary-hex', '#c-secondary', '#c-secondary-hex', '#btn-color-lock', '#hex-contrast-pill', '#logo-shape-badge',
   '#t-logo-pad', '#t-logo', '#t-text-logo', '#logo-auto-clean', '#t-poster-feather',
   '#persuasion-style-bar', '#psb-source-pill', '#psb-custom-badge', '#btn-psb-preserve', '#psb-flow-strip',
   '#ext-platform-banner', '#quick-mode-banner'].forEach(getEl);
  els['#visual-slot-studio-modal'].hidden = true;
  els['#vstudio-ratio-bar'].querySelectorAll = () => ratioButtons;

  const store = {};
  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Set, Map, Promise, Error,
    parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    setTimeout: () => 1,
    clearTimeout: () => {},
    requestAnimationFrame: fn => fn(),
    fetch: async () => { throw new Error('Network fetch must never run in V5.2.4 test'); },
    localStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    navigator: { clipboard: { writeText: async () => {}, write: async () => {} } },
    location: { search: '', hash: '', protocol: 'file:', hostname: '' },
    window: null,
    document: {
      readyState: 'loading',
      activeElement: null,
      documentElement: {
        style: {
          setProperty: (k, v) => { cssVars[k] = String(v); },
          getPropertyValue: k => cssVars[k] || ''
        }
      },
      body: makeFakeElement('body', 'BODY'),
      querySelector: sel => {
        if (sel === '[data-design-theme]') return designThemeSelect;
        if (sel && sel.startsWith('#')) return getEl(sel);
        return getEl(sel);
      },
      querySelectorAll: sel => {
        if (sel === '[data-design-theme]') return [designThemeSelect];
        if (sel === '[data-act="vstudio-ratio"]') return ratioButtons;
        return [];
      },
      createElement: tag => makeFakeElement('', tag),
      addEventListener: () => {}
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);

  vm.runInContext(readUtf8('data/GomawartalkManual.js'), sandbox);
  vm.runInContext(readUtf8('data/AlimtalkTemplates.js'), sandbox);
  vm.runInContext(readUtf8('data/IndustryPresets.js'), sandbox);
  vm.runInContext(readUtf8('engines/ImageCapturer.js'), sandbox);
  vm.runInContext(readUtf8('engines/RagInterviewEngine.js'), sandbox);

  const exportTail = `
  window.__V524__ = {
    getState: () => S,
    setState: s => { S = s; },
    stateFromData,
    toCampaignMaster,
    blockHTML,
    painListHTML,
    renderBrand,
    renderT1,
    renderT2,
    renderAll,
    PRETENDARD_FONT_STACK,
    DESIGN_THEMES,
    normalizeDesignTheme,
    isVisualStateLockActive,
    buildCurrentTabSnapshotJson,
    buildGeminiMasterBriefing,
    applyGeminiMasterCommand,
    undoGeminiMasterCommand,
    applySlotVisualImageDataUrl,
    applyStudioWatermarkCut,
    applyStudioDragMove,
    toggleSlotVisual,
    isSlotMustUseActive,
    updateGeminiConsoleUI
  };`;
  const patched = scriptSrc.replace(
    /if\s*\(document\.readyState\s*===\s*'loading'\)\s*document\.addEventListener\('DOMContentLoaded',\s*init\);\s*else\s*init\(\);/,
    exportTail
  );
  vm.runInContext(patched, sandbox);
  return { api: sandbox.__V524__, els, cssVars, designThemeSelect, chkLockVisual };
}

async function run() {
  const lbHtml = readUtf8('LandingBuilder.html');
  const { api, els, cssVars, designThemeSelect, chkLockVisual } = bootSandbox(lbHtml);

  // [0] Static Integrity, Version Bump (?v=5.2.4 / V5.2.4), Forbidden Words & 4-File Lock
  logs.push('\n[0] Static Integrity, V5.2.4 Version Bump, Forbidden Words & Strict 4-File Lock');
  assert(lbHtml.includes('engines/ImageCapturer.js?v=5.2.4'), 'LandingBuilder.html loads ImageCapturer.js?v=5.2.4');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=5.2.4'), 'LandingBuilder.html loads RagInterviewEngine.js?v=5.2.4');
  assert(lbHtml.includes('<small>V5.2.4</small>'), 'Top nav badge displays V5.2.4');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(lbHtml), 'Zero forbidden word occurrences in LandingBuilder.html');

  const gitExe = findGitExe();
  if (gitExe) {
    const lockedFiles = ['InterviewBot.html', 'engines/RagInterviewEngine.js', 'Proposal.html', 'Backend_Proxy.gs'];
    const diffOut = execFileSync(gitExe, ['diff', '--', ...lockedFiles], { cwd: ROOT, encoding: 'utf8' });
    assert(diffOut.length === 0, 'Strict 4-file lock verified: git diff === 0 bytes for InterviewBot.html, RagInterviewEngine.js, Proposal.html, Backend_Proxy.gs');
  } else {
    assert(true, 'Git binary check skipped (not in PATH)');
  }

  // [1] Surgery 1: Font Theme Removal -> Pretendard Single Font & Design Theme 3-Option Dropdown
  logs.push('\n[1] Surgery 1: Pretendard Unification & 3 Editorial Design Themes Dropdown');
  assert(!lbHtml.includes('🔤 폰트 테마') && !lbHtml.includes('data-font-theme'), 'Legacy [🔤 폰트 테마] UI and data-font-theme selects are 100% removed');
  assert(!lbHtml.includes('GmarketSans') && !lbHtml.includes('SCoreDream') && !lbHtml.includes('MaruBuri') && !lbHtml.includes('SUITE'), 'Legacy 4 external font families (GmarketSans/SCoreDream/MaruBuri/SUITE) are 100% removed');
  assert(lbHtml.includes('🎨 디자인 테마:') && lbHtml.includes('id="sel-design-theme"') && lbHtml.includes('data-design-theme'), 'New [🎨 디자인 테마:] dropdown (#sel-design-theme, data-design-theme) mounted in cockpit toolbar');
  assert(
    lbHtml.includes('<option value="soft_card">① 톤온톤 소프트 카드 (기본)</option>') &&
    lbHtml.includes('<option value="editorial_sheet">② 에디토리얼 매거진 시트</option>') &&
    lbHtml.includes('<option value="hairline_frame">③ 헤어라인 스펙 프레임</option>'),
    'Design theme dropdown mounts exact 3 options: soft_card (default), editorial_sheet, hairline_frame'
  );
  const expectedFont = "'Pretendard Variable', 'Pretendard', -apple-system, BlinkMacSystemFont, 'Malgun Gothic', sans-serif";
  assert(api.PRETENDARD_FONT_STACK === expectedFont, 'PRETENDARD_FONT_STACK matches exact required Pretendard stack');
  assert(lbHtml.includes('--font-head:' + expectedFont) && lbHtml.includes('--font-body:' + expectedFont), ':root locks both --font-head and --font-body to Pretendard');

  // [2] Surgery 2: 100% Removal of Left Vertical Color Stripes & 3 Design Themes Verification
  logs.push('\n[2] Surgery 2: 0% Left Vertical Color Stripes (.pain-accent-bar / border-left) & 3 Themes CSS/DOM');
  assert(!lbHtml.includes('pain-accent-bar'), 'Zero occurrences of legacy .pain-accent-bar in CSS or HTML');

  // Verify zero thick border-left rules anywhere in landing CSS (only sidebar .intake-item.active 3px allowed)
  const borderLeftMatches = lbHtml.match(/border-left\s*:\s*[^;}\n]+/g) || [];
  const illegalLandingBorderLeft = borderLeftMatches.filter(m => !/3px solid var\(--purple\)/.test(m));
  assert(illegalLandingBorderLeft.length === 0, 'Strictly 0 border-left rules on any landing card (found: ' + illegalLandingBorderLeft.length + ')');

  // Verify 3 themes CSS rules exist and Option A bold emphasis is preserved
  assert(
    lbHtml.includes('#lc[data-design-theme="soft_card"] .lb.pain .lb-list li{background:#FFFFFF;border-radius:24px;border:1px solid var(--brand-bd-11);box-shadow:0 10px 28px rgba(15,23,42,.04);padding:38px 44px}') &&
    lbHtml.includes('#lc[data-design-theme="soft_card"] .trust-wide-quote-wrap,') &&
    lbHtml.includes('#lc[data-design-theme="soft_card"] .trust-quote-mark{display:block}'),
    'Theme 1 (soft_card) defines tone-on-tone 1px cards, circular icon tint, borderless cream quote box with open quote mark'
  );
  assert(
    lbHtml.includes('#lc[data-design-theme="editorial_sheet"] .lb.pain .lb-list{background:#FFFFFF;border-radius:28px;border:1px solid var(--brand-bd-13);box-shadow:0 8px 24px rgba(15,23,42,.035);padding:12px 44px;gap:0}') &&
    lbHtml.includes('#lc[data-design-theme="editorial_sheet"] .lb.pain .lb-list li{background:transparent;border:none;border-radius:0;box-shadow:none;padding:34px 4px;border-bottom:1px solid var(--brand-bd-09);gap:24px}') &&
    lbHtml.includes('#lc[data-design-theme="editorial_sheet"] .pain-ed-num{display:inline-flex}') &&
    lbHtml.includes('#lc[data-design-theme="editorial_sheet"] .trust-ed-accent-line{display:block;width:40px;height:2px;background:var(--brand-primary,var(--brand));margin:28px 0 22px}'),
    'Theme 2 (editorial_sheet) merges Block 2 into 1 unified white sheet with 01/02/03 numbering & hairlines, and uses transparent quote + 40x2px horizontal accent line'
  );
  assert(
    lbHtml.includes('#lc[data-design-theme="hairline_frame"] .lb.pain .lb-list li{background:#FFFFFF;border-radius:16px;border:1.5px solid var(--brand-bd-20);box-shadow:none;padding:36px 42px}') &&
    lbHtml.includes('#lc[data-design-theme="hairline_frame"] .trust-top-rule{display:block}') &&
    lbHtml.includes('#lc[data-design-theme="hairline_frame"] .trust-profile-badge{background:#FFFFFF;border:1.5px solid var(--brand-bd-24)') &&
    lbHtml.includes('#lc[data-design-theme="hairline_frame"] .trust-wide-quote-wrap,') &&
    lbHtml.includes('border-top:1px solid var(--brand-bd-14);border-bottom:1px solid var(--brand-bd-14)'),
    'Theme 3 (hairline_frame) defines shadowless 1.5px crisp frames, 3px top bar, outline badges, and top/bottom hairline quote block'
  );
  assert(
    lbHtml.includes('color:var(--brand-card-em,#132621);font-weight:800;background:transparent!important;background-image:none!important;border:none!important'),
    'V5.2.3 Option A pure high-contrast bold emphasis preserved across all 3 design themes'
  );

  // Boot Cheongna ABA campaign state with legacy font_theme to verify backward compatibility & default soft_card
  const fakeMustPhoto0 = 'data:image/png;base64,MUST_USE_ORIGINAL_PARTNER_PHOTO_000';
  const fakeLogoB64 = 'data:image/png;base64,PARTNER_BRAND_LOGO_LOCKED_999';
  const abaCampaign = {
    meta: { brand_name: '청라 ABA 아동발달센터', landing_style: 'empathy_story' },
    partner_info: { owner_name: '김지수 원장', channel_name: '청라 ABA 아동발달센터' },
    brand_assets: { primary_color: '#1E3932', secondary_color: '#F7F5EF', font_theme: 'serif', logo_base64: fakeLogoB64 },
    raw_interview_log: [
      { role: 'partner', text: '18~36개월 언어발달이 느린 아이 부모님께 가정 점검 가이드를 무료 발송하고 싶어요.' }
    ],
    direction_brief: {
      target_audience: '18~36개월 말트임·눈맞춤이 걱정되는 부모님',
      core_offer: 'ABA 가정 점검 가이드 무료 발송',
      conversion_goal: '무료 가이드 신청 및 1:1 상담 연결'
    },
    tabs_5_drafts: {
      tab1_landing: {
        draft_copy: '기다리면 말 트인다는데 정말 괜찮을까요?',
        must_use_images: [
          { id: 'm0', dataUrl: fakeMustPhoto0, roleTag: '인물/대표', width: 800, height: 1000, orientation: 'portrait', caption: '원장님 원본 사진' }
        ],
        reference_images: []
      }
    }
  };

  const st = api.stateFromData(abaCampaign, null);
  api.setState(st);
  api.renderBrand();
  api.renderT2();

  assert(st.brand.design_theme === 'soft_card' && st.designTheme === 'soft_card', 'Legacy JSON with font_theme="serif" loads cleanly without error and defaults design_theme to "soft_card"');
  assert(cssVars['--font-head'] === expectedFont && cssVars['--font-body'] === expectedFont, 'renderBrand() locks --font-head and --font-body strictly to Pretendard');
  assert(cssVars['--brand-rgb'] === '30, 57, 50' && cssVars['--brand-bd-11'] === 'rgba(30,57,50,0.11)', 'applyBrandColorHarmony computes --brand-rgb and concrete brand rgba tokens dynamically');
  assert(els['#lc'].dataset.designTheme === 'soft_card' && designThemeSelect.value === 'soft_card', '#lc[data-design-theme] and dropdown sync to "soft_card" by default');

  // Test all 3 themes & all 4 styles render 0 .pain-accent-bar and valid structural hooks
  ['soft_card', 'editorial_sheet', 'hairline_frame'].forEach(themeKey => {
    st.brand.design_theme = themeKey;
    st.designTheme = themeKey;
    api.renderBrand();
    api.renderT2();
    const snap = api.buildCurrentTabSnapshotJson(st, 'tab1');
    const htmlAll = st.t2.blocks.map(b => api.blockHTML(b)).join('\n');
    const hasAccentBar = htmlAll.includes('pain-accent-bar');
    const hasEdNums = htmlAll.includes('class="pain-ed-num"') && htmlAll.includes('>01<') && htmlAll.includes('>02<') && htmlAll.includes('>03<');
    const hasTopRule = htmlAll.includes('class="trust-top-rule"');
    const hasQuoteHooks = htmlAll.includes('class="trust-quote-mark"') && htmlAll.includes('class="trust-ed-accent-line"');
    assert(
      els['#lc'].dataset.designTheme === themeKey &&
      designThemeSelect.value === themeKey &&
      snap.brand.design_theme === themeKey &&
      !hasAccentBar && hasEdNums && hasTopRule && hasQuoteHooks,
      'Theme [' + themeKey + '] syncs #lc[data-design-theme], dropdown, current_tab_json.brand.design_theme, 0 .pain-accent-bar & all structural hooks'
    );
  });

  // Verify 0 .pain-accent-bar across all 4 persuasion styles too
  let styleAccentZero = true;
  ['empathy_story', 'authority_expert', 'benefit_commerce', 'event_recruit'].forEach(sk => {
    st.meta.landing_style = sk;
    const h2 = api.blockHTML(st.t2.blocks[1]);
    if (h2.includes('pain-accent-bar')) styleAccentZero = false;
  });
  st.meta.landing_style = 'empathy_story';
  assert(styleAccentZero, 'Strictly 0 .pain-accent-bar across all 4 persuasion styles');

  // [3] Surgery 3A: Studio Custom Image Paste/Upload Sets source === "custom" & must_use_index === null
  logs.push('\n[3] Surgery 3A: Custom Image Paste/Upload Immediately Sets source="custom" & must_use_index=null');
  const customImgSlot1 = 'data:image/png;base64,CUSTOM_PASTED_HERO_PHOTO_111';
  const customImgSlot4 = 'data:image/png;base64,CUSTOM_UPLOADED_TRUST_PHOTO_444';
  const customImgThumb = 'data:image/png;base64,CUSTOM_PASTED_THUMB_PHOTO_000';
  const customImgSlot3 = 'data:image/png;base64,CUSTOM_UPLOADED_SOL_PHOTO_333';

  // Slot 4 initially received must_use photo -> replace with custom upload/paste
  assert(st.t2.blocks[3].visual_source === 'must_use' && api.isSlotMustUseActive(st.t2.blocks[3]) === true, 'Pre-condition: Slot 4 initially holds must_use partner photo');
  api.applySlotVisualImageDataUrl(4, customImgSlot4, 'user_paste');
  assert(
    st.t2.blocks[3].visual_image === customImgSlot4 &&
    st.t2.blocks[3].visual_source === 'custom' &&
    st.t2.blocks[3].source === 'custom' &&
    st.t2.blocks[3].must_use_index === null &&
    st.t2.blocks[3].must_use_protected === false &&
    api.isSlotMustUseActive(st.t2.blocks[3]) === false,
    'Replacing must_use Slot 4 via Ctrl+V immediately switches source="custom", must_use_index=null & clears must_use_protected'
  );

  // Verify all 4 slots set source="custom" & must_use_index=null on custom insert
  api.applySlotVisualImageDataUrl('thumb', customImgThumb, 'user_paste');
  api.applySlotVisualImageDataUrl(1, customImgSlot1, 'user_upload');
  api.applySlotVisualImageDataUrl(3, customImgSlot3, 'user_upload');
  assert(
    st.t1.visual_source === 'custom' && st.t1.must_use_index === null &&
    st.t2.blocks[0].visual_source === 'custom' && st.t2.blocks[0].must_use_index === null &&
    st.t2.blocks[2].visual_source === 'custom' && st.t2.blocks[2].must_use_index === null &&
    st.t2.blocks[3].visual_source === 'custom' && st.t2.blocks[3].must_use_index === null,
    'All 4 visual slots (thumb, 1, 3, 4) strictly set source="custom" and must_use_index=null on paste/upload'
  );

  // [4] Surgery 3B: #chk-lock-visual-state Default ON & Hard Lock During mode="full" Gemini JSON Apply
  logs.push('\n[4] Surgery 3B: #chk-lock-visual-state Default ON & Full Hard-Lock Scenario on mode="full" JSON');
  assert(lbHtml.includes('id="chk-lock-visual-state"') && chkLockVisual.checked === true && api.isVisualStateLockActive() === true, '#chk-lock-visual-state is mounted and defaults to checked === true (ON)');

  // Set up exact user scenario:
  // - Empty thumb slot (to verify empty-slot prompt_ko update is allowed!)
  st.t1.visual_image = null;
  st.t1.visual_source = '';
  st.t1.source = '';
  st.t1.prompt_ko = '기존 빈 썸네일 설명';

  // - Slot 1: custom photo, ratio 3:4, watermark cut (zoom 114), custom drag pos_x=18, pos_y=24
  st.t2.blocks[0].frame_ratio = '3:4';
  api.applyStudioWatermarkCut(1);
  st.t2.blocks[0].pos_x = 18;
  st.t2.blocks[0].pos_y = 24;
  st.t2.blocks[0].prompt_ko = '사용자가 유지 중인 1단 설명';

  // - Slot 3: hidden by user (show_visual = false)
  st.t2.blocks[2].show_visual = false;
  st.t2.blocks[2].hidden = true;

  // - Slot 4: custom photo, layout="wide", ratio 3:4, watermark cut (zoom 114), pos_x=18, pos_y=24
  st.t2.blocks[3].layout = 'wide';
  st.t2.blocks[3].frame_ratio = '3:4';
  api.applyStudioWatermarkCut(4);
  st.t2.blocks[3].pos_x = 18;
  st.t2.blocks[3].pos_y = 24;

  // Apply aggressive mode="full" JSON attempting to overwrite every visual/ratio/crop/layout/logo!
  const aggressiveFullJson = {
    schema: 'gmt-hitl-v5.2',
    scope: 'tab1_landing',
    mode: 'full',
    verbatim_lock: true,
    brand: {
      name: '청라 ABA 언어발달 연구소',
      primary_color: '#182232',
      design_theme: 'editorial_sheet',
      font_theme: 'modern'
    },
    tab1_landing: {
      admin_title: '[V5.2.4] 18~36개월 말트임 무료 점검표',
      admin_desc: '가정에서 3분 만에 확인하는 ABA 언어발달 체크 가이드',
      thumb: {
        headline: '기다리기만 해도\n**정말 괜찮을까요?**',
        visual: { source: 'must_use', must_use_index: 0, prompt_ko: '새로 추천된 썸네일 한글 장면 설명', frame_ratio: '16:9', pos_x: 50, pos_y: 15, zoom: 100 }
      },
      hero: {
        eyebrow: '부모님 필수 3분 점검',
        title: '우리 아이 말트임,\n**지금 기준**부터 확인하세요',
        subtitle: '국제 행동분석가가 정리한 **가정 실천 가이드**를 보내드립니다',
        promises: ['**18~36개월** 발달 기준 정리', '가정 **10분 놀이 루틴** 제공', '카톡 **3초 무료 발송**'],
        visual: { source: 'must_use', must_use_index: 0, frame_ratio: '16:9', pos_x: 50, pos_y: 15, zoom: 100, prompt_ko: '덮어쓰면 안 되는 1단 설명' }
      },
      section2_pain: {
        title: '혹시 요즘 **이런 걱정**이 드시나요?',
        items: ['또래보다 **말이 늦어** 불안해요', '어디서부터 **도와줘야 할지** 막막해요', '기다리라는 말만 **믿기 어려워요**'],
        bridge: '막연한 기다림 대신 **정확한 기준**을 확인하세요.'
      },
      section3_solution: {
        title: '딱 **3단계**로 정리해 드립니다',
        items: ['1단계 관찰 — 가정 핵심 신호 체크', '2단계 놀이 — 하루 10분 발화 유도', '3단계 연결 — 필요 시 1:1 전문가 피드백'],
        visual: { show: true, hidden: false, source: 'must_use', must_use_index: 0, frame_ratio: '16:9', zoom: 100 }
      },
      section4_trust: {
        title: '**국제 자격 전문가**가 직접 정리했습니다',
        layout: 'profile_card',
        profile: {
          name: '김지수 대표 원장',
          badges: ['BCBA 국제행동분석가', 'QBA 인증 전문가', '임상 경력 12년'],
          bio: '12년간 1,200명 이상의 아동 언어발달을 직접 지도해 왔습니다.',
          quote: '아이는 기다릴 때가 아니라 **맞는 신호를 만날 때** 자랍니다.'
        },
        quote: '아이는 기다릴 때가 아니라 **맞는 신호를 만날 때** 자랍니다.',
        visual: { source: 'must_use', must_use_index: 0, frame_ratio: '16:9', pos_x: 50, pos_y: 8, zoom: 100, reset_image: true }
      },
      section5_cue: {
        rows: [
          { icon: 'chat', label: '신청 방식', value: '카카오 3초 간편 신청' },
          { icon: 'gift', label: '제공 자료', value: 'ABA 가정 점검표 PDF' },
          { icon: 'clock', label: '발송 시점', value: '신청 즉시 카톡 발송' }
        ],
        notice: '비용 부담 없는 100% 무료 가이드입니다',
        cta_text: '아래 신청 버튼을 눌러\n**무료 점검표**를 받아보세요'
      }
    }
  };

  const lockRes = api.applyGeminiMasterCommand(JSON.stringify(aggressiveFullJson), { skipDomSync: true, silent: true });
  assert(lockRes.ok === true && lockRes.visual_locked === true, 'applyGeminiMasterCommand succeeds with visual_locked === true when #chk-lock-visual-state is ON');

  // Text, color, design_theme, and Block 4 profile text MUST update cleanly!
  assert(
    st.t1.title === '[V5.2.4] 18~36개월 말트임 무료 점검표' &&
    st.brand.primary === '#182232' &&
    st.brand.design_theme === 'editorial_sheet' &&
    st.designTheme === 'editorial_sheet' &&
    st.t2.blocks[0].title.includes('우리 아이 말트임') &&
    st.t2.blocks[3].profile.name === '김지수 대표 원장' &&
    st.t2.blocks[3].profile.badges.length === 3 &&
    st.t2.blocks[3].profile.badges[0] === 'BCBA 국제행동분석가',
    'Text copy, brand color, design_theme ("editorial_sheet"), and Block 4 profile badges/bio/quote update normally while visual lock is ON'
  );

  // ALL protected visual states MUST be 100% intact!
  assert(
    st.t2.blocks[0].visual_image === customImgSlot1 &&
    st.t2.blocks[0].visual_source === 'custom' &&
    st.t2.blocks[0].must_use_index === null &&
    st.t2.blocks[0].frame_ratio === '3:4' &&
    st.t2.blocks[0].zoom === 114 &&
    st.t2.blocks[0].pos_x === 18 &&
    st.t2.blocks[0].pos_y === 24 &&
    st.t2.blocks[0].watermark_cut === true,
    'Slot 1 custom image, source="custom", frame_ratio="3:4", zoom=114, pos_x=18, pos_y=24 & watermark_cut are 100% PROTECTED under mode="full"'
  );
  assert(
    st.t2.blocks[3].visual_image === customImgSlot4 &&
    st.t2.blocks[3].visual_source === 'custom' &&
    st.t2.blocks[3].must_use_index === null &&
    st.t2.blocks[3].frame_ratio === '3:4' &&
    st.t2.blocks[3].zoom === 114 &&
    st.t2.blocks[3].pos_x === 18 &&
    st.t2.blocks[3].pos_y === 24 &&
    st.t2.blocks[3].watermark_cut === true &&
    st.t2.blocks[3].layout === 'wide',
    'Slot 4 custom image, source="custom", frame_ratio="3:4", zoom=114, pos_x=18, pos_y=24 & layout="wide" are 100% PROTECTED against profile_card/must_use/reset_image overwrite'
  );
  assert(
    st.t2.blocks[2].show_visual === false && st.t2.blocks[2].hidden === true && st.t2.blocks[2].visual_image === customImgSlot3,
    'Slot 3 hidden state (show_visual=false) and image are 100% PROTECTED'
  );
  assert(st.brand.logo === fakeLogoB64, 'Brand logo (brand.logo) is 100% PROTECTED');
  assert(
    st.t1.visual_image === null && st.t1.prompt_ko === '새로 추천된 썸네일 한글 장면 설명' && st.t2.blocks[0].prompt_ko === '사용자가 유지 중인 1단 설명',
    'Empty slot (thumb) allows prompt_ko refresh without injecting must_use image, while already-filled Slot 1 keeps existing prompt_ko'
  );

  // [5] Unlock Behavior (#chk-lock-visual-state = false) + Non-Reset of Unchanged Crop + 1-Click Undo
  logs.push('\n[5] Unlock Behavior (#chk-lock-visual-state OFF): Allows visual/layout change, preserves unchanged-slot crop & 1-click Undo');
  chkLockVisual.checked = false;
  assert(api.isVisualStateLockActive() === false, 'Unchecking #chk-lock-visual-state turns visual lock OFF');

  // Apply JSON that changes Slot 4 layout to profile_card & ratio to 16:9, but does NOT change Slot 1's image source (sends template defaults 100/50/15 on Slot 1)
  const unlockCmd = {
    schema: 'gmt-hitl-v5.2',
    scope: 'tab1_landing',
    mode: 'patch',
    brand: { design_theme: 'hairline_frame' },
    tab1_landing: {
      hero: { visual: { frame_ratio: '4:3', pos_x: 50, pos_y: 15, zoom: 100 } },
      section4_trust: {
        layout: 'profile_card',
        visual: { source: 'must_use', must_use_index: 0, frame_ratio: '3:4' }
      }
    }
  };
  const unlockRes = api.applyGeminiMasterCommand(JSON.stringify(unlockCmd), { skipDomSync: true, silent: true });
  assert(unlockRes.ok === true && unlockRes.visual_locked === false, 'When unchecked, applyGeminiMasterCommand runs with visual_locked === false');
  assert(
    st.brand.design_theme === 'hairline_frame' &&
    st.t2.blocks[0].frame_ratio === '4:3' &&
    st.t2.blocks[3].layout === 'profile_card' &&
    st.t2.blocks[3].visual_image === fakeMustPhoto0 &&
    st.t2.blocks[3].visual_source === 'must_use',
    'When unlocked, JSON visual source, frame_ratio, design_theme & Block 4 layout updates are applied cleanly'
  );
  assert(
    st.t2.blocks[0].visual_image === customImgSlot1 &&
    st.t2.blocks[0].zoom === 114 &&
    st.t2.blocks[0].pos_x === 18 &&
    st.t2.blocks[0].pos_y === 24,
    'Even when unlocked, Slot 1 (whose image source did NOT change) does NOT unnecessarily reset custom zoom=114 / pos_x=18 / pos_y=24 back to template defaults'
  );

  // Undo restores exact pre-unlock state in 1 click!
  const didUndo = api.undoGeminiMasterCommand();
  const stRestored = api.getState();
  assert(
    didUndo === true &&
    stRestored.t2.blocks[3].layout === 'wide' &&
    stRestored.t2.blocks[3].visual_image === customImgSlot4 &&
    stRestored.t2.blocks[3].visual_source === 'custom' &&
    stRestored.t2.blocks[0].frame_ratio === '3:4',
    '1-click Undo cleanly restores pre-unlock visual state (Slot 4 layout="wide", custom image & Slot 1 ratio="3:4")'
  );

  console.log(logs.join('\n'));
  console.log('\n=== V5.2.4 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
