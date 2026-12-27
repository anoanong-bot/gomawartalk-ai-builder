/**
 * tests/test_v52_cockpit_studio_overhaul.js
 * V5.2 「유료 이미지 API 완전 제거 + 초기 5탭 초안 자동 세팅(슬롯 바인딩 버그 교정)
 * + 프리뷰 사진 클릭 단일 비주얼 스튜디오 팝업(슬라이더 0개 · Ctrl+V 투입 · 순수 마우스 휠/드래그 Adjust · 한글 프롬프트 즉시 복사)
 * + 필수/참고 사진 클립보드 복사·추가 + 현재 탭 전용 브리핑 복사 및 독립 조종」 종합 자동화 검증 스위트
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
  const listeners = {};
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
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    focus: () => {},
    blur: () => {},
    appendChild: () => {},
    remove: () => {},
    getBoundingClientRect: () => ({ width: 500, height: 340, left: 0, top: 0 })
  };
}

function bootLandingBuilderSandbox(lbHtml) {
  const inlineMatch = lbHtml.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  if (!inlineMatch) throw new Error('LandingBuilder inline script not found');
  const scriptSrc = inlineMatch[1];

  const els = {};
  const getEl = (sel) => {
    if (!els[sel]) els[sel] = makeFakeElement(sel.replace(/^#/, ''));
    return els[sel];
  };

  // Pre-seed key DOM nodes including b4 layout buttons & tab buttons
  const b4Buttons = [
    makeFakeElement('b4-btn-wide', 'BUTTON', { layout: 'wide', b4LayoutBtn: 'wide' }),
    makeFakeElement('b4-btn-profile', 'BUTTON', { layout: 'profile_card', b4LayoutBtn: 'profile_card' }),
    makeFakeElement('vs-b4-btn-wide', 'BUTTON', { layout: 'wide', b4LayoutBtn: 'wide' }),
    makeFakeElement('vs-b4-btn-profile', 'BUTTON', { layout: 'profile_card', b4LayoutBtn: 'profile_card' })
  ];
  const ratioButtons = ['16:9', '4:3', '3:4', '1:1', 'auto'].map(r => makeFakeElement('vs-ratio-' + r, 'BUTTON', { ratio: r }));
  const tabButtons = ['tab1', 'tab2', 'tab3', 'tab4', 'tab5'].map(tb => {
    const el = makeFakeElement('tabbtn-' + tb, 'BUTTON', { tab: tb });
    el.classList.add('tab-btn');
    if (tb === 'tab1') el.classList.add('on');
    return el;
  });
  const tabPanels = ['tab1', 'tab2', 'tab3', 'tab4', 'tab5'].map(tb => {
    const el = makeFakeElement(tb, 'DIV');
    el.classList.add('panel');
    if (tb === 'tab1') el.classList.add('on');
    return el;
  });

  ['#btn-copy-gemini-brief', '#gemini-cmd-input', '#gemini-cmd-status', '#btn-undo-gemini-cmd', '#verbatim-lock-badge',
   '#visual-slot-studio-modal', '#vstudio-title', '#vstudio-must-badge', '#vstudio-ratio-bar', '#vstudio-ratio-fixed',
   '#vstudio-b4-layout-seg', '#vstudio-frame', '#vstudio-img', '#vstudio-empty-hint', '#vstudio-adjust-status',
   '#btn-vstudio-toggle-vis', '#btn-vstudio-clear-img', '#vstudio-must-chips', '#vstudio-prompt-ko', '#studio-ratio-sync-hint',
   '#thumb-must-badge', '#thumb-placeholder-overlay', '#thumb-ph-prompt', '#t-visual-wrap', '#t-visual-img',
   '#must-use-gallery-list', '#reference-gallery-list', '#t1-assets-count-badge', '#t1-direction-brief-view', '#t1-partner-draft-text-wrap',
   '#qa-postit-banner', '#toasts', '#lc', '#lz', '#thumb', '#t-head', '#f-thumb-head', '#f-title', '#f-desc', '#f-apply', '#f-cancel',
   '#title-counter', '#p-channel', '#p-owner', '#p-chid', '#p-plan', '#p-pro', '#use-shorts', '#shorts-url', '#bg-color', '#bg-hex',
   '#form-active', '#form-active-s', '#form-title', '#form-guide', '#guide-preview', '#q-container',
   '#t3-title-input', '#t3-body-input', '#t3-btn-name', '#t3-btn-url', '#t3-char-counter', '#t3-btn-counter',
   '#t3-prev-body', '#t3-prev-btn', '#t3-prev-ch', '#t3-prev-av', '#t3-banned-warn',
   '#t4-list', '#t5-list', '#cnt-tab4', '#cnt-tab5', '#t5-enabled-toggle', '#t5-enabled-badge', '#t5-disabled-notice', '#t5-active-body',
   '#ai-tab', '#ai-log', '#wz-base-url', '#wz-base-url2', '#nav-wz-text', '#wz-toggle', '#wz-toggle-text', '#branch-wrap',
   '#c-primary', '#c-primary-hex', '#c-secondary', '#c-secondary-hex', '#btn-color-lock', '#hex-contrast-pill', '#logo-shape-badge',
   '#persuasion-style-bar', '#psb-source-pill', '#psb-custom-badge', '#btn-psb-preserve', '#psb-flow-strip',
   '#ext-platform-banner', '#quick-mode-banner'].forEach(getEl);
  els['#visual-slot-studio-modal'].hidden = true;
  els['#vstudio-ratio-bar'].querySelectorAll = () => ratioButtons;

  let fetchCallCount = 0;
  const mockFetch = async () => { fetchCallCount++; throw new Error('Network fetch must NEVER be invoked in V5.2 image guard test'); };

  const store = {};
  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Set, Map, Promise, Error,
    parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    setTimeout: (fn) => { return 1; },
    clearTimeout: () => {},
    requestAnimationFrame: fn => fn(),
    fetch: mockFetch,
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
      documentElement: { style: { setProperty: () => {} } },
      body: makeFakeElement('body', 'BODY'),
      querySelector: sel => {
        if (sel === 'input[name=formmode]:checked') return { value: 'normal' };
        if (sel.startsWith('input[name=outmode]')) return { checked: true };
        if (sel.startsWith('input[name=formmode]')) return { checked: true };
        return els[sel] || getEl(sel);
      },
      querySelectorAll: sel => {
        if (sel.includes('b4-layout-btn') || sel.includes('b4-layout-seg')) return b4Buttons;
        if (sel === '.tab-btn') return tabButtons;
        if (sel === '#ws-admin .panel') return tabPanels;
        if (sel === '.vstudio-ratio-chip') return ratioButtons;
        return [];
      },
      createElement: tag => {
        if (tag === 'canvas') {
          return {
            width: 0, height: 0,
            getContext: () => ({
              createLinearGradient: () => ({ addColorStop: () => {} }),
              createRadialGradient: () => ({ addColorStop: () => {} }),
              fillRect: () => {}, clearRect: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {},
              quadraticCurveTo: () => {}, bezierCurveTo: () => {}, closePath: () => {}, fill: () => {}, stroke: () => {},
              arc: () => {}, ellipse: () => {}, rect: () => {}, clip: () => {}, translate: () => {}, rotate: () => {}, scale: () => {},
              save: () => {}, restore: () => {}, drawImage: () => {}, setLineDash: () => {}
            }),
            toDataURL: () => 'data:image/png;base64,MOCKCANVAS'
          };
        }
        return makeFakeElement('', tag);
      },
      addEventListener: () => {}
    },
    ResizeObserver: null
  };
  sandbox.window = sandbox;
  sandbox.scrollTo = () => {};

  const testCode = scriptSrc.replace(
    /if \(document\.readyState === 'loading'\)[\s\S]*?\}\)\(\);/,
    `window.__V52 = {
      GOMAWARTALK_COCKPIT_SPEC_HEADER, TAB_SCOPE_MAP, SCOPE_TO_TAB_MAP, TAB_BRIEF_BTN_LABEL,
      isSlotMustUseActive, normalizeFrameRatio, getSlotFrameDimensions, computeSlotCropGeometry,
      openVisualSlotStudio, closeVisualSlotStudio, renderVisualStudioModal, buildGeminiImagePromptCopyText,
      STUDIO_RATIO_DIRECTIVES, STUDIO_RATIO_SYNC_HINTS, getStudioRatioDirective, getStudioRatioSyncHint, buildKoreanSlotPrompt,
      applySlotVisualImageDataUrl, applyStudioWheelZoom, applyStudioDragMove, resetStudioAdjust, syncBlock4LayoutToggleUI,
      ensureHitlTab1GalleryArrays, removeImageFromPartnerGallery,
      stateFromData, blockHTML, visualSlotHTML, renderT1, renderT2, renderAll, renderQaPostItBanner,
      buildCurrentTabSnapshotJson, buildGeminiMasterBriefing, parseGeminiCommandInput, applyGeminiMasterCommand, undoGeminiMasterCommand, updateGeminiConsoleUI,
      renderTab1PartnerDraftAndAssets, switchTab,
      generateLandingAiImage, fillDeferredAiVisuals, runDirectSlotAiImage, runBatchVisualAi, autoGenerateCampaignVisuals, translateAiImgPrompt,
      getTelemetryCounts: () => ({ translationCalls: LAST_TRANSLATION_CALL_COUNT, imageApiCalls: LAST_IMAGE_API_CALL_COUNT, undoDepth: GEMINI_UNDO_STACK.length }),
      resetTelemetryCounts: () => { LAST_TRANSLATION_CALL_COUNT = 0; LAST_IMAGE_API_CALL_COUNT = 0; },
      setState: st => { S = st; }, getState: () => S, getCurrentTab: () => currentTab, setActiveQaMeta: m => { ACTIVE_QA_META = m; }
    };
    })();`
  );
  vm.createContext(sandbox);
  vm.runInContext(testCode, sandbox, { filename: 'LandingBuilder.v52.test.js' });
  return {
    api: sandbox.__V52,
    els,
    b4Buttons,
    ratioButtons,
    tabButtons,
    getFetchCount: () => fetchCallCount,
    resetFetchCount: () => { fetchCallCount = 0; }
  };
}

async function run() {
  const lbHtml = readUtf8('LandingBuilder.html');
  logs.push('=== V5.2 Cockpit Studio Overhaul & Zero Paid Image API Verification ===');

  // [0] Static Integrity, Version Bump (?v=5.2.4 / V5.2.4) & Strict 4-File Lock
  logs.push('\n[0] Static Integrity, ?v=5.2.4, V5.2.4 Badge & Strict 4-File Lock');
  assert(lbHtml.includes('engines/ImageCapturer.js?v=5.2.5'), 'LandingBuilder.html loads ImageCapturer.js?v=5.2.5');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=5.2.5'), 'LandingBuilder.html loads RagInterviewEngine.js?v=5.2.5');
  assert(lbHtml.includes('<small>V5.2.5</small>'), 'Top nav badge displays V5.2.5');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(lbHtml), '0 banned newsletter words in LandingBuilder.html');
  assert(!/gemini-(?:1\.5|2\.0|2\.5)/i.test(lbHtml), '0 legacy Gemini 1.5/2.0/2.5 references in LandingBuilder.html');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(lbHtml), '0 banned honoree words in LandingBuilder.html');

  const inlineMatch = lbHtml.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  assert(!!inlineMatch, 'LandingBuilder.html inline script extracted cleanly');
  new vm.Script(inlineMatch[1], { filename: 'LandingBuilder.html' });
  assert(true, 'LandingBuilder.html inline script compiles cleanly in V8');

  const gitExe = findGitExe();
  assert(!!gitExe, 'Git executable located');
  if (gitExe) {
    ['InterviewBot.html', 'engines/RagInterviewEngine.js', 'Proposal.html', 'Backend_Proxy.gs'].forEach(f => {
      const unstaged = execFileSync(gitExe, ['diff', '--', f], { cwd: ROOT, encoding: 'utf8' });
      const staged = execFileSync(gitExe, ['diff', '--cached', '--', f], { cwd: ROOT, encoding: 'utf8' });
      assert(unstaged.length === 0 && staged.length === 0, 'STRICT FILE LOCK: ' + f + ' git diff is 0 bytes');
    });
  }

  // [1] Surgery 1: Complete Paid Image API Removal & Zero-Fetch Billing Guard
  logs.push('\n[1] Surgery 1: Complete Paid Image API Removal & Zero-Fetch Guard');
  assert(!lbHtml.includes('AI 실사 이미지 자동 채우기'), 'Removed green [AI 실사 이미지 자동 채우기] button & copy');
  assert(!lbHtml.includes('이 슬롯 사진 생성'), 'Removed per-slot [이 슬롯 사진 생성] paid API buttons');
  assert(!lbHtml.includes('id="ai-img-modal"'), 'Removed legacy V5.0 #ai-img-modal completely');
  assert(!lbHtml.includes('영문 프롬프트 반영') && !lbHtml.includes('Gemini / Imagen AI로 지금 생성'), 'Removed legacy English translation & Imagen paid buttons');
  assert(!lbHtml.includes('data-act="vslot-ai-all"'), 'Removed batch paid AI visual generation button');

  const { api, els, b4Buttons, tabButtons, getFetchCount, resetFetchCount } = bootLandingBuilderSandbox(lbHtml);
  const fakePortraitB64 = 'data:image/png;base64,PORTRAITMUSTUSE1234567890ABCDEF';
  const fakeRefB64 = 'data:image/png;base64,REFERENCEIMG9876543210FEDCBA';

  const partnerJson = {
    meta: { schema_version: '2.0', brand_name: '청라ABA 아동발달연구소', industry_code: 'custom_ai', landing_style: 'empathy_story' },
    partner_info: { owner_name: '민건홍', channel_name: '청라ABA 아동발달연구소', current_plan: 'PRO' },
    brand_assets: { primary_color: '#1E3932', secondary_color: '#F6F5F0', logo_base64: 'data:image/png;base64,LOGOB64' },
    raw_interview_log: [
      { role: 'partner', text: '18~36개월 영유아 부모님께 가정 발달관찰가이드를 무료로 보내드리고 싶어요.' },
      { role: 'partner', text: '원장님 세로 인물 사진 1장은 4단 신뢰 섹션에 꼭 넣어주세요.' }
    ],
    direction_brief: {
      category_6: 'guide_lead',
      target_audience: '18~36개월 아이 말 트임이 걱정되는 영유아 부모',
      core_offer: '가정 발달관찰 체크리스트 & 일상 놀이 가이드 PDF 무료 발송',
      conversion_goal: '카카오 채널 신청 및 초기 상담 연결'
    },
    tabs_5_drafts: {
      tab1_landing: {
        draft_copy: '기다리면 트인다는 말에 흔들리시나요? 우리 아이 골든타임 관찰 가이드',
        partner_memo: '따뜻하고 신뢰감 있는 톤으로 부탁드려요',
        must_use_images: [
          { dataUrl: fakePortraitB64, width: 680, height: 1020, orientation: 'portrait', roleTag: '원장님 프로필', caption: '4단 세로 프로필에 사용' }
        ],
        reference_images: [
          { dataUrl: fakeRefB64, width: 1000, height: 1000, orientation: 'square', roleTag: '분위기 참고', caption: '따스한 우드톤 참고' }
        ]
      },
      tab2_questions: {
        draft_questions: '1. 현재 가장 고민되는 영역은?\n보기: 말 트임 / 눈맞춤·호명 / 또래 상호작용',
        partner_memo: '질문은 2개 이하로 간단하게'
      },
      tab3_first_alimtalk: {
        draft_message: '안녕하세요 #{이름}님! 영유아 발달관찰가이드가 도착했습니다.',
        partner_memo: 'PDF 링크 바로 열리게 해주세요',
        actual_links: [{ label: '가이드 PDF 보기', url: 'https://cheongna-aba.kr/guide.pdf' }]
      },
      tab4_delay_alimtalk: {
        draft_series: [
          { day_offset: 1, title: 'D+1 하루 10분 눈맞춤 놀이법', body: '#{이름}님, 오늘 저녁 10분만 아이와 시도해 보세요.' },
          { day_offset: 3, title: 'D+3 초기 상담 체크 포인트', body: '#{이름}님, 전문가가 봐야 할 신호 3가지를 정리했습니다.' }
        ],
        partner_memo: '부담 없는 톤으로 보내주세요',
        actual_links: [{ label: '놀이 영상 보기', url: 'https://cheongna-aba.kr/play' }]
      },
      tab5_date_alimtalk: {
        draft_series: [{ send_datetime: '2026-12-20 10:00', title: '12월 부모 특강 안내', body: '12월 20일 오전 10시 부모 특강 링크입니다.' }],
        partner_memo: '특강 당일 오전 발송'
      }
    },
    tab1_basic_settings: { channel_name: '청라ABA 아동발달연구소', title_30chars: '영유아 발달관찰가이드', description: '18~36개월 부모를 위한 실전 체크리스트' },
    tab2_landing_content: { output_mode: 'FULL', blocks_1000px: [] }
  };

  const st = api.stateFromData(partnerJson, null);
  api.setState(st);
  api.setActiveQaMeta({ fileId: 'test_qa_1', tier: 'Pro', confirmStatus: '결제·세팅요청', settingMode: 'AS_IS' });
  api.renderAll();

  // Paid API safety guard verification
  api.resetTelemetryCounts();
  resetFetchCount();
  const rGen = await api.generateLandingAiImage('test', { apiKey: 'KEY', proxyUrl: 'https://proxy.example' });
  const rFill = await api.fillDeferredAiVisuals();
  const rDir = await api.runDirectSlotAiImage(1);
  const rBatch = await api.runBatchVisualAi();
  const rAuto = await api.autoGenerateCampaignVisuals(true);
  const rTr = await api.translateAiImgPrompt();
  assert(
    rGen.blockedByV52 === true && rFill.blockedByV52 === true && rDir === false &&
    rBatch.blockedByV52 === true && rAuto.blockedByV52 === true && rTr.blockedByV52 === true &&
    getFetchCount() === 0 && api.getTelemetryCounts().imageApiCalls === 0,
    'All legacy paid image generation functions are hard-guarded: strictly 0 fetch calls & 0 paid API calls'
  );
  api.renderQaPostItBanner();
  assert(!els['#qa-postit-banner'].innerHTML.includes('btn-qa-fill-visuals') && !els['#qa-postit-banner'].innerHTML.includes('AI 실사 이미지 자동 채우기'), 'QA summary bar omits paid [AI 실사 이미지 자동 채우기] button');

  // [2] Surgery 2: Initial 5-Tab Draft Setup & Bug Fixes A & B
  logs.push('\n[2] Surgery 2: Initial 5-Tab Drafts, Slot Must-Use Bug A Fix & Block 4 Layout Toggle Bug B Fix');
  assert(
    !!st.t1.title && !!st.t1.headline &&
    !!st.t1.prompt_ko && !!st.t2.blocks[0].prompt_ko && !!st.t2.blocks[2].prompt_ko && !!st.t2.blocks[3].prompt_ko &&
    st.t3.questions.length >= 1 && !!st.t3_alimtalk.body && st.t4.sequence.length === 2 && st.t5.items.length === 1 && st.t5.enabled === true,
    'Initial partner JSON load immediately populates all 5 tabs + tailored Korean prompt_ko across all 4 slots (0 image API calls)'
  );

  // Bug Fix A: Only slot 4 (where the 1 portrait must_use photo actually mapped) has must_use_protected=true!
  assert(
    api.isSlotMustUseActive(st.t2.blocks[3]) === true &&
    api.isSlotMustUseActive(st.t1) === false &&
    api.isSlotMustUseActive(st.t2.blocks[0]) === false &&
    api.isSlotMustUseActive(st.t2.blocks[2]) === false,
    'Bug Fix A: With 1 must_use photo, ONLY mapped slot 4 has must_use_protected=true; slots thumb/1/3 have 0 false-positive badges'
  );

  const b1Html = api.visualSlotHTML(st.t2.blocks[0]);
  const b3Html = api.visualSlotHTML(st.t2.blocks[2]);
  const b4Html = api.visualSlotHTML(st.t2.blocks[3], { isProfile: true });
  assert(!b1Html.includes('파트너 필수 사진 적용됨') && b1Html.includes('vslot-placeholder-overlay') && b1Html.includes('data-html2canvas-ignore="true"') && b1Html.includes('클릭하여 사진 넣기 · 프롬프트 복사'), 'Unmapped slot 1 renders editorial placeholder (excluded from capture via data-html2canvas-ignore) with 0 false must-use badge');
  assert(!b3Html.includes('파트너 필수 사진 적용됨') && b3Html.includes('vslot-placeholder-overlay'), 'Unmapped slot 3 renders editorial placeholder with 0 false must-use badge');
  assert(b4Html.includes('파트너 필수 사진 적용됨') && !b4Html.includes('vslot-placeholder-overlay'), 'Mapped slot 4 displays real must-use photo + protection badge (no placeholder)');

  // Bug Fix A2: Gemini command explicitly setting source="ai" on a previously must_use slot clears must_use protection!
  st.t2.blocks[0].visual_image = fakePortraitB64;
  st.t2.blocks[0].visual_source = 'must_use';
  st.t2.blocks[0].must_use_protected = true;
  api.applyGeminiMasterCommand({
    schema: 'gmt-hitl-v5.2',
    scope: 'tab1_landing',
    mode: 'patch',
    tab1_landing: {
      hero: { visual: { source: 'ai', prompt_ko: '햇살 드는 원목 거실에서 웃는 한국인 엄마와 아이' } }
    }
  }, { skipDomSync: true, silent: true });
  assert(api.isSlotMustUseActive(st.t2.blocks[0]) === false && st.t2.blocks[0].visual_image === null && st.t2.blocks[0].visual_source === 'ai', 'Bug Fix A (Gemini command): source="ai" clears stale must_use badge and restores placeholder cleanly');

  // Bug Fix B: Block 4 layout='profile_card' toggle UI syncs 100% bidirectionally
  api.syncBlock4LayoutToggleUI();
  assert(
    b4Buttons[0].classList.contains('on') === false && b4Buttons[0].getAttribute('aria-pressed') === 'false' &&
    b4Buttons[1].classList.contains('on') === true && b4Buttons[1].getAttribute('aria-pressed') === 'true' &&
    b4Buttons[2].classList.contains('on') === false && b4Buttons[3].classList.contains('on') === true,
    'Bug Fix B: When section4_trust.layout="profile_card", ALL wide/profile_card toggle buttons sync accurately (profile_card active)'
  );
  st.t2.blocks[3].layout = 'wide';
  api.syncBlock4LayoutToggleUI();
  assert(
    b4Buttons[0].classList.contains('on') === true && b4Buttons[1].classList.contains('on') === false &&
    b4Buttons[2].classList.contains('on') === true && b4Buttons[3].classList.contains('on') === false,
    'Bug Fix B: Switching back to layout="wide" flips all toggle buttons cleanly'
  );
  st.t2.blocks[3].layout = 'profile_card';
  api.syncBlock4LayoutToggleUI();

  // [3] Surgery 3: Single Click-to-Edit Visual Studio Popup (0 Sliders · Mouse Wheel/Drag Clamp · Korean Prompt Copy)
  logs.push('\n[3] Surgery 3: Single Click-to-Edit Visual Studio Popup, 0 Sliders, Mouse Adjust Boundary Clamp & Korean Prompt Copy');
  assert(!lbHtml.includes('id="vslot-control-deck"'), 'Removed bulky 3-slot control deck above preview');
  assert((lbHtml.match(/type=["']?range["']?/gi) || []).length === 0, 'Strictly 0 input[type="range"] crop sliders remain in LandingBuilder.html');
  assert(lbHtml.includes('id="visual-slot-studio-modal"') && lbHtml.includes('id="vstudio-frame"') && lbHtml.includes('id="vstudio-prompt-ko"') && lbHtml.includes('id="btn-vstudio-copy-prompt"'), 'Single visual studio popup (#visual-slot-studio-modal) mounted cleanly');
  assert(lbHtml.includes('data-ratio="16:9"') && lbHtml.includes('data-ratio="4:3"') && lbHtml.includes('data-ratio="3:4"') && lbHtml.includes('data-ratio="1:1"') && lbHtml.includes('data-ratio="auto"'), 'Studio popup mounts Gemini-aligned ratio chips (16:9, 4:3, 3:4, 1:1, 원본 비율)');
  assert(!lbHtml.includes('en-prompt-details'), 'Removed English prompt accordion/toggle from studio UI');

  // Open studio for all 4 slots (thumb, 1, 3, 4)
  api.openVisualSlotStudio('thumb');
  assert(els['#visual-slot-studio-modal'].hidden === false && els['#vstudio-ratio-bar'].hidden === true && els['#vstudio-ratio-fixed'].hidden === false && els['#vstudio-b4-layout-seg'].hidden === true, 'Opening studio for thumb shows fixed 500x280 (16:9) badge & hides ratio chips/b4 switch');
  api.openVisualSlotStudio(4);
  assert(els['#vstudio-ratio-bar'].hidden === false && els['#vstudio-b4-layout-seg'].hidden === false && els['#vstudio-must-badge'].hidden === false, 'Opening studio for slot 4 shows ratio chips, Block 4 layout switch & must-use badge');
  api.openVisualSlotStudio(1);
  assert(els['#vstudio-b4-layout-seg'].hidden === true && els['#vstudio-must-badge'].hidden === true && els['#vstudio-empty-hint'].hidden === false, 'Opening studio for empty slot 1 shows Ctrl+V empty prompt hint & hides must-use badge');

  // Insert pasted image -> wheel zoom (100~220% clamp) + extreme drag boundary clamp (0px white gap!)
  api.applySlotVisualImageDataUrl(1, 'data:image/png;base64,PASTED_WEB_GEMINI_SAMPLE', 'user_paste');
  assert(st.t2.blocks[0].visual_image === 'data:image/png;base64,PASTED_WEB_GEMINI_SAMPLE' && st.t2.blocks[0].zoom === 100 && els['#vstudio-empty-hint'].hidden === true, 'applySlotVisualImageDataUrl mounts pasted image and hides empty hint');

  // Wheel up 3 notches => 115%
  api.applyStudioWheelZoom(-100, 1);
  api.applyStudioWheelZoom(-100, 1);
  const z115 = api.applyStudioWheelZoom(-100, 1);
  assert(z115 === 115 && st.t2.blocks[0].zoom === 115 && els['#vstudio-adjust-status'].textContent.includes('115%'), 'Wheel zoom increments smoothly to 115% and updates status capsule');

  // Wheel clamping lower bound (100%) and upper bound (220%)
  for (let i = 0; i < 40; i++) api.applyStudioWheelZoom(-100, 1);
  assert(st.t2.blocks[0].zoom === 220, 'Wheel zoom clamps upper bound strictly at 220%');
  for (let i = 0; i < 40; i++) api.applyStudioWheelZoom(+100, 1);
  assert(st.t2.blocks[0].zoom === 100, 'Wheel zoom clamps lower bound strictly at 100%');

  // Set zoom to 115%, drag down-right massively -> pos_x=0, pos_y=0 (pushes bottom-right watermark completely out of crop!)
  st.t2.blocks[0].zoom = 115;
  const draggedTopLeft = api.applyStudioDragMove(+5000, +5000, 50, 15, 540, 405, 1200, 900, 1);
  assert(draggedTopLeft.pos_x === 0 && draggedTopLeft.pos_y === 0, 'Extreme down-right drag clamps pos_x=0, pos_y=0 without overshooting');
  const geomWm = api.computeSlotCropGeometry(1200, 900, 900, 675, 0, 0, 115);
  assert(
    geomWm.left <= 0 && geomWm.left + geomWm.rw >= geomWm.fw - 0.01 &&
    geomWm.top <= 0 && geomWm.top + geomWm.rh >= geomWm.fh - 0.01 &&
    geomWm.sx === 0 && geomWm.sy === 0 && (geomWm.sx + geomWm.sw) < 1200 * 0.90 && (geomWm.sy + geomWm.sh) < 900 * 0.90,
    'Watermark removal math verified: at 115% zoom & pos(0,0), bottom-right 10% corner is 100% cropped out with 0px white gap'
  );

  // Verify 0px white gap across all ratios & extreme pan values
  let allRatiosZeroGap = true;
  [[1600, 900], [900, 1200], [1000, 1000]].forEach(([iw, ih]) => {
    [[900, 506], [900, 675], [900, 1200], [900, 900], [620, 560], [340, 440]].forEach(([fw, fh]) => {
      [100, 115, 160, 220].forEach(zm => {
        [0, 50, 100].forEach(px => {
          [0, 50, 100].forEach(py => {
            const g = api.computeSlotCropGeometry(iw, ih, fw, fh, px, py, zm);
            if (g.left > 0.001 || g.top > 0.001 || g.left + g.rw < fw - 0.001 || g.top + g.rh < fh - 0.001 || g.sx < -0.001 || g.sy < -0.001 || g.sx + g.sw > iw + 0.001 || g.sy + g.sh > ih + 0.001) {
              allRatiosZeroGap = false;
            }
          });
        });
      });
    });
  });
  assert(allRatiosZeroGap, 'Mathematical boundary clamp guarantees 0px white gap across all aspect ratios, zooms (100~220%) & extreme pans');

  api.resetStudioAdjust(1);
  assert(st.t2.blocks[0].zoom === 100 && st.t2.blocks[0].pos_x === 50 && st.t2.blocks[0].pos_y === 15, 'resetStudioAdjust restores zoom=100%, pos_x=50%, pos_y=15%');

  // V5.2.1 Hybrid Korean Scene + Ratio-Linked English Anti-Split & Anti-Text Guard verification
  assert(lbHtml.includes('id="studio-ratio-sync-hint"'), 'Studio popup mounts #studio-ratio-sync-hint real-time ratio sync badge');
  st.t2.blocks[0].prompt_en = 'STALE_OLD_ENGLISH_PROMPT_MUST_NOT_APPEAR';
  const customKoText = '따스한 창가 원목 테이블에서 교구를 만지며 웃는 한국인 엄마와 아이';
  st.t2.blocks[0].prompt_ko = customKoText;
  els['#vstudio-prompt-ko'].value = customKoText;

  const expectedRatioSync = {
    '16:9': {
      hint: '✨ 16:9 가로 와이드 · 단일컷 영문 구도 자동 결합',
      label: 'Target Aspect Ratio: 16:9',
      directive: 'Single 16:9 wide horizontal full-bleed photograph, expansive side breathing space, natural horizontal subject arrangement.'
    },
    '3:4': {
      hint: '✨ 3:4 세로 단일컷 · 상하 분할방지 영문 구도 자동 결합',
      label: 'Target Aspect Ratio: 3:4',
      directive: 'Single 3:4 vertical portrait full-bleed photograph, cohesive single vertical composition (natural vertical framing or high-angle perspective), STRICTLY NO stacked horizontal panels, NO split-screen, NO diptych.'
    },
    '4:3': {
      hint: '✨ 4:3 클래식 가로 · 단일컷 영문 구도 자동 결합',
      label: 'Target Aspect Ratio: 4:3',
      directive: 'Single 4:3 classic horizontal editorial photograph, balanced subject and environment framing.'
    },
    '1:1': {
      hint: '✨ 1:1 정방형 중앙 · 단일컷 영문 구도 자동 결합',
      label: 'Target Aspect Ratio: 1:1',
      directive: 'Single 1:1 square centered editorial photograph, clean balanced framing on all sides.'
    },
    'auto': {
      hint: '✨ 원본 비율 · 단일컷 영문 구도 자동 결합',
      label: 'Target Aspect Ratio: 원본 비율',
      directive: 'Single natural uncropped full-bleed editorial photograph.'
    }
  };

  let allRatioSynced = true;
  ['16:9', '3:4', '4:3', '1:1', 'auto'].forEach(r => {
    st.t2.blocks[0].frame_ratio = r;
    api.renderVisualStudioModal();
    const out = api.buildGeminiImagePromptCopyText(1, els['#vstudio-prompt-ko'].value);
    const exp = expectedRatioSync[r];
    if (
      els['#vstudio-prompt-ko'].value !== customKoText ||
      els['#studio-ratio-sync-hint'].textContent !== exp.hint ||
      !out.includes(exp.label) ||
      !out.includes(exp.directive) ||
      !out.includes('■ Scene (Korean):\n' + customKoText) ||
      !out.includes('■ Mandatory Composition & Quality Rules (English):') ||
      !out.includes('STRICTLY ONE single full-bleed photograph: NO split-screen, NO diptych, NO multi-panel layout, NO collage, NO white borders or divider lines.') ||
      !out.includes('ZERO text, ZERO Korean or English letters, ZERO printed checklist lines on paper or books') ||
      out.includes('STALE_OLD_ENGLISH_PROMPT_MUST_NOT_APPEAR') ||
      out.includes('Asymmetric poster composition:')
    ) {
      allRatioSynced = false;
    }
  });
  assert(allRatioSynced, 'V5.2.1 Ratio chips (16:9 -> 3:4 -> 4:3 -> 1:1 -> auto) preserve Korean textarea verbatim while syncing #studio-ratio-sync-hint & English ratioDirective');

  // 3:4 specific anti-split guard & legacy split-inducing phrasing 0-occurrence check
  st.t2.blocks[0].frame_ratio = '3:4';
  const copied34Prompt = api.buildGeminiImagePromptCopyText(1, customKoText);
  assert(
    copied34Prompt.includes('STRICTLY NO stacked horizontal panels, NO split-screen, NO diptych') &&
    !copied34Prompt.includes('사방 가장자리 여백') &&
    !copied34Prompt.includes('크롭 및 여백 조정') &&
    !copied34Prompt.includes('정수리 위 25%'),
    'V5.2.1 3:4 prompt includes strict anti-split guard and 0 legacy split-inducing phrases (사방 가장자리 여백 / 크롭 및 여백 조정)'
  );

  const copiedThumbPrompt = api.buildGeminiImagePromptCopyText('thumb', '햇살 아래 웃는 한국인 아동발달 전문가');
  assert(
    copiedThumbPrompt.includes('Target Aspect Ratio: 16:9') &&
    copiedThumbPrompt.includes('Asymmetric poster composition: place the single focal subject strictly in the RIGHT THIRD, leaving the ENTIRE LEFT 45% as clean softly blurred background negative space with NO second person on the left.'),
    'Thumb prompt copy appends English asymmetric right-third / left-45% negative space rule'
  );

  // V5.2.1 Preset prompt_ko text-inducing prop cleanup check (0 체크리스트 / 설문지 / 안내문)
  const domainsToCheck = ['child_dev_aba', 'academy_edu', 'fitness_rehab', 'medical_clinic', 'custom_ai'];
  const stylesToCheck = ['empathy_story', 'authority_expert', 'benefit_commerce', 'event_recruit'];
  const slotsToCheck = ['thumb', 'slot1', 'slot2', 'slot3'];
  let presetHasTextProp = false;
  domainsToCheck.forEach(domainKey => {
    stylesToCheck.forEach(landingStyle => {
      slotsToCheck.forEach(slotKey => {
        const p = api.buildKoreanSlotPrompt(slotKey, { domainKey, landingStyle });
        if (/체크리스트|설문지|안내문/.test(p)) presetHasTextProp = true;
      });
    });
  });
  assert(!presetHasTextProp && !/체크리스트|설문지|안내문/.test(st.t2.blocks[2].prompt_ko || ''), 'V5.2.1 Initial prompt_ko presets contain 0 text-inducing prop words (체크리스트/설문지/안내문)');
  api.closeVisualSlotStudio();

  // [4] Surgery 4: Must-Use & Reference Photo Galleries Clipboard Copy + Add + Delete
  logs.push('\n[4] Surgery 4: must_use_images & reference_images Clipboard Copy, Add & Delete');
  assert(lbHtml.includes('id="btn-add-must-use"') && lbHtml.includes('id="btn-add-reference"') && lbHtml.includes('id="must-use-add-file"') && lbHtml.includes('id="reference-add-file"'), 'Both must_use and reference galleries mount [+ 사진 추가] buttons and file inputs');
  assert(lbHtml.includes('data-asset-paste-box="must_use"') && lbHtml.includes('data-asset-paste-box="reference"'), 'Both gallery containers support box-selected Ctrl+V clipboard image paste');
  api.renderTab1PartnerDraftAndAssets();
  const mustHtml = els['#must-use-gallery-list'].innerHTML;
  const refHtml = els['#reference-gallery-list'].innerHTML;
  assert(mustHtml.includes('data-act="must-img-copy"') && mustHtml.includes('📋 이미지 복사') && mustHtml.includes('data-act="must-img-download"') && mustHtml.includes('data-act="must-img-del"'), 'must_use_images cards mount [📋 이미지 복사], [⬇ 저장] & [×] delete buttons');
  assert(refHtml.includes('data-act="ref-img-copy"') && refHtml.includes('📋 이미지 복사') && refHtml.includes('data-act="ref-img-download"') && refHtml.includes('data-act="ref-img-del"'), 'reference_images cards mount [📋 이미지 복사], [⬇ 저장] & [×] delete buttons');

  // [5] Surgery 5: Single Dynamic Per-Tab Briefing Copy Button & Independent Tab Command Apply
  logs.push('\n[5] Surgery 5: Dynamic Per-Tab Briefing Copy, Zero Cross-Tab Leakage & Independent Tab Command Apply');
  assert(!lbHtml.includes('5탭 브리핑 복사'), 'Legacy [5탭 브리핑 복사] button completely removed');
  assert((lbHtml.match(/data-act="copy-gemini-brief"/g) || []).length === 1, 'Strictly ONE dynamic briefing copy button exists in console');

  // Verify dynamic label on every tab switch (tab1 ~ tab5)
  const expectedLabels = {
    tab1: '📋 현재 탭(1.신청페이지) 브리핑 복사',
    tab2: '📋 현재 탭(2.신청질문) 브리핑 복사',
    tab3: '📋 현재 탭(3.첫 알림톡) 브리핑 복사',
    tab4: '📋 현재 탭(4.며칠뒤 시리즈) 브리핑 복사',
    tab5: '📋 현재 탭(5.날짜지정 알림톡) 브리핑 복사'
  };
  let allTabLabelsMatch = true;
  ['tab1', 'tab2', 'tab3', 'tab4', 'tab5'].forEach(tb => {
    api.switchTab(tb, { skipDomSync: true });
    if (els['#btn-copy-gemini-brief'].textContent !== expectedLabels[tb]) allTabLabelsMatch = false;
  });
  assert(allTabLabelsMatch, 'Switching tabs 1~5 dynamically updates #btn-copy-gemini-brief label to exact active tab name');

  // Verify Tab 1 briefing: V5.2 header, current_tab_json with [IMAGE_SET], 0 Base64, 0 Tab 5 data
  api.switchTab('tab1', { skipDomSync: true });
  const briefT1 = api.buildGeminiMasterBriefing(st, 'tab1');
  assert(briefT1.startsWith('[GOMAWARTALK_COCKPIT_SPEC: V5.2 | SCHEMA: gmt-hitl-v5.2 | ACTIVE_TAB: tab1_landing]'), 'Tab 1 briefing starts with exact V5.2 ACTIVE_TAB: tab1_landing header');
  assert(briefT1.includes('## 1. 캠페인 공통 핵심 맥락') && briefT1.includes('## 2. 현재 탭 파트너 원본 재료 & 인터뷰 원문') && briefT1.includes('## 3. 현재 조종석 세팅 상태 (current_tab_json)'), 'Tab 1 briefing uses exact V5.2 3-section structure');
  assert(briefT1.includes('"[IMAGE_SET]"') && !/data:image\/|PORTRAITMUSTUSE|PASTED_WEB_GEMINI/.test(briefT1), 'Tab 1 briefing replaces Base64 images with "[IMAGE_SET]" (strictly 0 Base64 leakage)');
  assert(briefT1.includes('[must_use #0]') && briefT1.includes('[reference #0]') && !briefT1.includes('12월 부모 특강 안내') && !briefT1.includes('tab5_date_alimtalk'), 'Tab 1 briefing includes photo metadata & excludes Tab 5 data completely');

  // Verify Tab 4 briefing: ACTIVE_TAB: tab4_delay_alimtalk, excludes photo metadata & Tab 1/5 data
  const briefT4 = api.buildGeminiMasterBriefing(st, 'tab4');
  assert(briefT4.startsWith('[GOMAWARTALK_COCKPIT_SPEC: V5.2 | SCHEMA: gmt-hitl-v5.2 | ACTIVE_TAB: tab4_delay_alimtalk]'), 'Tab 4 briefing starts with ACTIVE_TAB: tab4_delay_alimtalk');
  assert(briefT4.includes('D+1 하루 10분 눈맞춤 놀이법') && briefT4.includes('tab4_delay_alimtalk') && !briefT4.includes('[must_use #0]') && !briefT4.includes('12월 부모 특강 안내'), 'Tab 4 briefing contains ONLY Tab 4 partner data & state (0 Tab 1 photo meta / 0 Tab 5 data)');

  // Verify Single-Tab Command Apply: on tab1, paste tab4_delay_alimtalk JSON -> updates ONLY tab4, auto-switches to tab4, leaves tabs 1/2/3/5 intact!
  const beforeTab1Title = st.t1.title;
  const beforeTab2Q0 = st.t3.questions[0].text;
  const beforeTab3Body = st.t3_alimtalk.body;
  const beforeTab5Title = st.t5.items[0].title;
  const beforeSlot1Img = st.t2.blocks[0].visual_image;

  const singleTab4Cmd = {
    schema: 'gmt-hitl-v5.2',
    scope: 'tab4_delay_alimtalk',
    mode: 'full',
    verbatim_lock: true,
    tab4_delay_alimtalk: {
      items: [
        { day_offset: 1, send_time: '09:30', title: '[V5.2 갱신] D+1 눈맞춤 3분 루틴', body: '#{이름}님, V5.2 단일 탭 명령어로 정밀 업데이트된 D+1 안내입니다.' }
      ]
    }
  };
  const applyRes4 = api.applyGeminiMasterCommand(JSON.stringify(singleTab4Cmd), { skipDomSync: true, silent: true });
  assert(applyRes4.ok && api.getCurrentTab() === 'tab4', 'Applying tab4_delay_alimtalk JSON while on tab1 auto-switches active screen to tab4');
  assert(
    st.t4.sequence.length === 1 && st.t4.sequence[0].branches[0].body_text_400chars.includes('V5.2 단일 탭 명령어') &&
    st.t1.title === beforeTab1Title && st.t3.questions[0].text === beforeTab2Q0 &&
    st.t3_alimtalk.body === beforeTab3Body && st.t5.items[0].title === beforeTab5Title &&
    st.t2.blocks[0].visual_image === beforeSlot1Img,
    'Single-tab command updates ONLY Tab 4 while leaving Tabs 1, 2, 3, 5 & existing slot images 100% untouched'
  );

  // Verify Undo restores pre-command Tab 4 state cleanly
  assert(api.undoGeminiMasterCommand() === true && api.getState().t4.sequence.length === 2, 'Undo cleanly restores Tab 4 to exact 2-step pre-command state');

  // Verify echoed "[IMAGE_SET]" in tab1_landing command preserves real slot photo Base64!
  const stLive = api.getState();
  const realImgBefore = stLive.t2.blocks[0].visual_image;
  api.applyGeminiMasterCommand({
    schema: 'gmt-hitl-v5.2',
    scope: 'tab1_landing',
    mode: 'patch',
    tab1_landing: {
      admin_title: '에코 보호 테스트 타이틀',
      hero: { visual: { image_url: '[IMAGE_SET]', prompt_ko: '새로 다듬은 한글 장면 설명' } }
    }
  }, { skipDomSync: true, silent: true });
  assert(stLive.t2.blocks[0].visual_image === realImgBefore && stLive.t1.title === '에코 보호 테스트 타이틀' && api.getCurrentTab() === 'tab1', 'Echoed "[IMAGE_SET]" preserves existing real Base64 slot photo & auto-switches back to tab1');

  // Verify gallery delete clears referencing must_use slot
  assert(api.removeImageFromPartnerGallery('must_use', 0) === true && stLive.t2.blocks[3].visual_image === null && api.isSlotMustUseActive(stLive.t2.blocks[3]) === false, 'Deleting a must_use gallery image cleans up referencing must_use slot & protection badge');

  console.log(logs.join('\n'));
  console.log('\n=== V5.2 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
