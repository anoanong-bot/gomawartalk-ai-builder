/**
 * tests/test_v522_empathy_story_polish.js
 * V5.2.2 「공감·스토리형 실전 검수 5대 시각·레이아웃 결함 교정
 * (1단 약속 카드 단일 행 & 흰 카드 strong/hl-em 고대비 · 히어로 하단 웨이브 1px 실선 제거 ·
 * 2단 일자 정렬 · 초기 비율 리듬 16:9->4:3->4:3/auto · 5단 안내 표 우측 폭 확장 ·
 * 4단 wide/profile_card 자격·이력 보드 상시 노출 & AI 원장님 프로필 ·
 * 스튜디오 팝업 [✨ 워터마크 1초 컷] 1클릭 크롭)」 종합 자동화 테스트 스위트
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
    getBoundingClientRect: () => ({ width: 500, height: 340, left: 0, top: 0 })
  };
}

function bootSandbox(lbHtml) {
  const inlineMatch = lbHtml.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  if (!inlineMatch) throw new Error('LandingBuilder inline script not found');
  const scriptSrc = inlineMatch[1];

  const els = {};
  const getEl = sel => {
    if (!els[sel]) els[sel] = makeFakeElement(sel.replace(/^#/, ''));
    return els[sel];
  };

  const ratioButtons = ['16:9', '4:3', '3:4', '1:1', 'auto'].map(r => makeFakeElement('vs-ratio-' + r, 'BUTTON', { ratio: r }));
  ['#visual-slot-studio-modal', '#vstudio-title', '#vstudio-must-badge', '#vstudio-ratio-bar', '#vstudio-ratio-fixed',
   '#vstudio-b4-layout-seg', '#vstudio-frame', '#vstudio-img', '#vstudio-empty-hint', '#vstudio-adjust-status',
   '#btn-studio-watermark-cut', '#btn-vstudio-reset', '#btn-vstudio-toggle-vis', '#btn-vstudio-clear-img',
   '#vstudio-must-chips', '#vstudio-prompt-ko', '#studio-ratio-sync-hint',
   '#thumb-must-badge', '#thumb-placeholder-overlay', '#thumb-ph-prompt', '#t-visual-wrap', '#t-visual-img',
   '#qa-postit-banner', '#toasts', '#lc', '#lz', '#thumb', '#t-head', '#f-thumb-head', '#f-title', '#f-desc', '#f-apply', '#f-cancel',
   '#title-counter', '#p-channel', '#p-owner', '#p-chid', '#p-plan', '#p-pro', '#use-shorts', '#shorts-url', '#bg-color', '#bg-hex',
   '#form-active', '#form-active-s', '#form-title', '#form-guide', '#guide-preview', '#q-container',
   '#t3-title-input', '#t3-body-input', '#t3-btn-name', '#t3-btn-url', '#t3-char-counter', '#t3-btn-counter',
   '#t3-prev-body', '#t3-prev-btn', '#t3-prev-ch', '#t3-prev-av', '#t3-banned-warn',
   '#t4-list', '#t5-list', '#cnt-tab4', '#cnt-tab5', '#t5-enabled-toggle', '#t5-enabled-badge', '#t5-disabled-notice', '#t5-active-body',
   '#c-primary', '#c-primary-hex', '#c-secondary', '#c-secondary-hex', '#btn-color-lock', '#hex-contrast-pill', '#logo-shape-badge',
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
    fetch: async () => { throw new Error('Network fetch must never run in V5.2.2 test'); },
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
    `window.__V522 = {
      computeBrandHarmonyTokens, computeRelativeLuminance,
      renderSectionDividerSvg, renderInlineEmphasisHtml,
      normalizeFrameRatio, getSlotFrameDimensions, computeSlotCropGeometry,
      extractPartnerProfileFromCampaignData, buildKoreanSlotPrompt, getDefaultSlotPromptKo, buildGeminiImagePromptCopyText,
      stateFromData, blankBlocks, blockHTML, painListHTML, visualSlotHTML,
      applyGeminiMasterCommand, openVisualSlotStudio, closeVisualSlotStudio, renderVisualStudioModal,
      applySlotVisualImageDataUrl, applyStudioWheelZoom, applyStudioDragMove, applyStudioWatermarkCut, resetStudioAdjust,
      getVisualImgInlineStyle,
      setState: st => { S = st; }, getState: () => S
    };
    })();`
  );
  vm.createContext(sandbox);
  vm.runInContext(testCode, sandbox, { filename: 'LandingBuilder.v522.test.js' });
  return { api: sandbox.__V522, els };
}

function contrastRatio(lum1, lum2) {
  return (Math.max(lum1, lum2) + 0.05) / (Math.min(lum1, lum2) + 0.05);
}

async function run() {
  const lbHtml = readUtf8('LandingBuilder.html');
  logs.push('=== V5.2.2 Empathy Story Polish, Section 4 Credentials Board & 1-Click Watermark Cut Verification ===');

  // [0] Static Integrity, V5.2.3 Version Bump & Strict 4-File Lock
  logs.push('\n[0] Static Integrity, V5.2.3 Version Bump & Strict 4-File Lock');
  assert(lbHtml.includes('engines/ImageCapturer.js?v=5.2.3'), 'LandingBuilder.html loads ImageCapturer.js?v=5.2.3');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=5.2.3'), 'LandingBuilder.html loads RagInterviewEngine.js?v=5.2.3');
  assert(lbHtml.includes('<small>V5.2.3</small>'), 'Top nav badge displays V5.2.3');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(lbHtml), '0 banned newsletter words in LandingBuilder.html');
  assert(!/gemini-(?:1\.5|2\.0|2\.5)/i.test(lbHtml), '0 legacy Gemini 1.5/2.0/2.5 references in LandingBuilder.html');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(lbHtml), '0 banned honoree words in LandingBuilder.html');

  const inlineMatch = lbHtml.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
  assert(!!inlineMatch, 'LandingBuilder.html inline script extracted');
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

  const { api, els } = bootSandbox(lbHtml);

  // [1] Surgery 1 + V5.2.3 Plan A: Hero Promises Single-Row, Pure Bold High-Contrast Emphasis & Zero Wave Hairline
  logs.push('\n[1] Surgery 1 + V5.2.3 Plan A: Pure Bold Emphasis (No BG/Border/Gradient), Zero Wave Seam & Left Accent Bar');
  assert(!lbHtml.includes('.lb.hero .hl-em,'), 'Removed unscoped .lb.hero .hl-em selector that leaked cream text into white promise card');
  assert(
    lbHtml.includes('.lb.hero .hero-overlap-card .hl-em,.lb.hero .hero-overlap-card strong,.lb.hero .hero-overlap-card b') &&
    lbHtml.includes('color:var(--brand-card-em,#132621);font-weight:800;background:transparent!important;background-image:none!important;border:none!important;border-bottom:none!important;padding:0!important;border-radius:0!important;box-shadow:none!important'),
    'V5.2.3 Plan A: White .hero-overlap-card emphasis uses pure high-contrast var(--brand-card-em) Bold (transparent bg, no border/gradient/padding)'
  );
  assert(
    lbHtml.includes('.hero-spec-v{flex:1;font-family:var(--font-body);font-size:44px;font-weight:500;color:#334155;letter-spacing:-0.025em;line-height:1.38;text-align:left;word-break:keep-all}'),
    'V5.2.3 Plan A: Promise card body text uses clean medium slate #334155 (weight 500) to maximize contrast with 800 Bold emphasis'
  );
  assert(
    !lbHtml.includes('linear-gradient(180deg,rgba(255,255,255,0) 64%,var(--brand-soft-hl) 64%)') &&
    lbHtml.includes('.lb.pain .pain-bubble-empathy .hl-em,.lb.pain .pain-bubble-empathy strong,.lb.pain .pain-bubble-empathy b{color:var(--brand-card-em,#132621);font-weight:800;background:transparent!important;background-image:none!important;border:none!important'),
    'V5.2.3 Plan A: Removed html2canvas-breaking linear-gradient highlighter from Block 2; unified pure high-contrast Bold typography'
  );
  assert(
    lbHtml.includes('--brand-primary:#4F46E5;') &&
    lbHtml.includes("r.setProperty('--brand-primary', tok.primary);"),
    'V5.2.3: Exposes --brand-primary CSS custom property in sync with --brand'
  );

  // Verify WCAG >= 7:1 contrast ratio across 6 diverse brand colors (including light/pastel amber & mint!)
  const brandSamples = ['#1E3932', '#4F46E5', '#B91C1C', '#0F766E', '#D97706', '#F59E0B'];
  const allHighContrast = brandSamples.every(hex => {
    const tok = api.computeBrandHarmonyTokens(hex, null);
    const ratioOnTint = contrastRatio(api.computeRelativeLuminance(tok.cardEm), api.computeRelativeLuminance(tok.trustBg));
    const ratioOnWhite = contrastRatio(api.computeRelativeLuminance(tok.cardEm), 1.0);
    return ratioOnTint >= 7.0 && ratioOnWhite >= 7.0;
  });
  assert(allHighContrast, 'computeBrandHarmonyTokens().cardEm guarantees WCAG >= 7:1 contrast on tint & white across 6 brand colors');

  // Verify Hero-to-Pain wave seam elimination (0px top & bottom hairline in scaled preview and html2canvas)
  assert(lbHtml.includes('.lb+.lb{margin-top:-2px}'), 'Consecutive .lb sections overlap by -2px to eliminate subpixel white gap');
  assert(lbHtml.includes('.lb-divider{position:relative;width:1000px;height:86px;display:block;line-height:0;font-size:0;overflow:hidden;margin-top:-2px;margin-bottom:-2px;border:none;outline:none;box-shadow:none'), '.lb-divider uses display:block + -2px top/bottom overlap + border:none');
  assert(lbHtml.includes('.lb.hero{background-color:var(--brand-grad-end);background-image:linear-gradient(180deg,var(--brand-grad-start) 0%,var(--brand-grad-mid) 56%,var(--brand-grad-end) 92%,var(--brand-grad-end) 100%)'), 'Hero dark gradient flattens cleanly to solid gradEnd along bottom edge (0 color step)');
  const divSvg = api.renderSectionDividerSvg('empathy_story', '#13241F', '#F7F5EF', 0);
  assert(
    divSvg.includes('margin-top:-2px;margin-bottom:-2px') &&
    divSvg.includes('border:none;outline:none;box-shadow:none') &&
    divSvg.includes('viewBox="0 0 1000 86"') &&
    !divSvg.includes('<rect ') &&
    divSvg.includes('L1002,90 L-2,90 Z" fill="#F7F5EF"/>') &&
    divSvg.includes('L1002,-4 L-2,-4 Z" fill="#13241F"/>'),
    'V5.2.3: renderSectionDividerSvg uses split non-bleeding top/bottom wave paths without full-height <rect> (0px seam above & below wave)'
  );

  // [2] Surgery 2: Empathy Story Block 2 Straight Alignment, Default Ratio Rhythm & Block 5 Expanded Value Width
  logs.push('\n[2] Surgery 2: Block 2 Straight Alignment, Default Ratio Rhythm (16:9 -> 4:3 -> 4:3/auto) & Block 5 Width');
  const abaNoPhotoJson = {
    meta: { schema_version: '2.0', brand_name: '청라ABA 아동발달연구소', industry_code: 'custom_ai', landing_style: 'empathy_story' },
    partner_info: { owner_name: '민건홍', channel_name: '청라ABA 아동발달연구소', current_plan: 'PRO' },
    brand_assets: { primary_color: '#1E3932', secondary_color: '#F6F5F0' },
    raw_interview_log: [
      { role: 'partner', text: '18~36개월 영유아 부모님께 가정 발달관찰가이드를 무료로 보내드리고 싶어요.' },
      { role: 'partner', text: '청라ABA 아동발달연구소 민건홍 원장입니다. BCBA, QBA, KBA 국제 자격을 보유하고 있으며 임상 경력 12년 동안 1,000가정 이상을 상담했습니다.' }
    ],
    direction_brief: {
      category_6: 'guide_lead',
      target_audience: '18~36개월 아이 말 트임이 걱정되는 영유아 부모',
      core_offer: '가정 발달관찰 가이드 & 일상 놀이 팁 무료 발송',
      conversion_goal: '카카오 채널 신청 및 초기 상담 연결'
    },
    tabs_5_drafts: {
      tab1_landing: {
        draft_copy: '기다리면 트인다는 말에 흔들리시나요? 우리 아이 골든타임 관찰 가이드',
        partner_memo: '따뜻하고 신뢰감 있는 톤으로 부탁드려요',
        must_use_images: [],
        reference_images: []
      }
    }
  };

  const stAba = api.stateFromData(abaNoPhotoJson, null);
  api.setState(stAba);

  // Block 1 single-row check + bold emphasis rendering
  stAba.t2.blocks[0].spec_1 = '**18~36개월** 가정 관찰 핵심 기준 3분 정리';
  const htmlB1 = api.blockHTML(stAba.t2.blocks[0]);
  assert((htmlB1.match(/class="hero-promise-row"/g) || []).length === 3, 'Block 1 maintains 3 simple single-row hero-promise-row cards');
  assert(htmlB1.includes('<span class="hl-em">18~36개월</span>'), 'Block 1 promise row renders **bold** emphasis as .hl-em inside white overlap card');

  // Block 2 straight left alignment (no align-right zigzag) + real DOM .pain-accent-bar (no jagged border-left)
  const htmlB2 = api.blockHTML(stAba.t2.blocks[1]);
  assert((htmlB2.match(/class="pain-bubble-empathy"/g) || []).length === 3, 'Block 2 empathy_story renders 3 uniformly aligned .pain-bubble-empathy cards');
  assert((htmlB2.match(/<li class="pain-bubble-empathy"><span class="pain-accent-bar" aria-hidden="true"><\/span>/g) || []).length === 3, 'V5.2.3: Block 2 empathy cards mount real DOM <span class="pain-accent-bar" aria-hidden="true"> as first child');
  assert(!htmlB2.includes('align-right') && !htmlB2.includes('align-left'), 'Block 2 removes asymmetric align-left/align-right zigzag classes');
  assert(
    lbHtml.includes('.lb.pain .lb-list li.pain-bubble-empathy{width:100%;margin-left:0;margin-right:0;position:relative;overflow:hidden;align-items:center;padding:38px 44px 38px 50px;border-radius:28px;border:1.5px solid rgba(15,23,42,.08)}') &&
    lbHtml.includes('.pain-accent-bar{position:absolute;left:0;top:0;bottom:0;width:8px;background:var(--brand-primary,var(--brand));pointer-events:none;z-index:1}'),
    'V5.2.3: Block 2 removes border-left:8px and uses overflow:hidden + absolute .pain-accent-bar for smooth rounded corners in html2canvas'
  );
  assert(lbHtml.includes('.pain-bottom-quote{width:900px;max-width:100%;box-sizing:border-box;margin-top:44px;padding:48px 52px;border-radius:32px;background:var(--brand);color:var(--brand-on);text-align:center;word-break:keep-all}'), 'Block 2 dark bridge box has keep-all & balanced padding');

  // Initial default slot ratio rhythm: Hero 16:9 -> Solution 4:3 -> Trust 4:3 (AI)
  assert(
    stAba.t2.blocks[0].frame_ratio === '16:9' &&
    stAba.t2.blocks[2].frame_ratio === '4:3' &&
    stAba.t2.blocks[3].frame_ratio === '4:3',
    'Initial default ratio rhythm prevents 3x portrait bloat: Hero 16:9 -> Solution 4:3 -> Trust 4:3 (AI portrait)'
  );
  // Manual user override to 3:4 / 1:1 remains fully supported
  stAba.t2.blocks[0].frame_ratio = '3:4';
  assert(api.getSlotFrameDimensions(1, stAba.t2.blocks[0]).ratio === '3:4', 'Manual ratio override (3:4) remains supported');
  stAba.t2.blocks[0].frame_ratio = '16:9';

  // Block 5 expanded right-side value width CSS check
  assert(
    lbHtml.includes('.cue-1col-list{width:900px;max-width:100%;box-sizing:border-box;background:var(--brand-pain-bg);border:1.5px solid rgba(15,23,42,.08);border-radius:34px;padding:12px 28px;display:flex;flex-direction:column}') &&
    lbHtml.includes('.cue-row-left{display:inline-flex;align-items:center;justify-content:center;padding:10px 18px;min-width:168px;border-radius:99px;background:var(--brand);color:#FFFFFF;flex-shrink:0}') &&
    lbHtml.includes('.cue-row-val{flex:1;min-width:0;text-align:right;font-family:var(--font-body);font-size:44px;font-weight:800;color:#191F28;line-height:1.34;letter-spacing:-0.035em;word-break:keep-all}'),
    'Block 5 compacts left badge (min-width:168px, flex-shrink:0) and expands right value width with keep-all & 44px Pretendard'
  );

  // [3] Surgery 3: Section 4 Credentials Board in BOTH wide & profile_card + Auto Extraction + Warm AI Director Prompt
  logs.push('\n[3] Surgery 3: Section 4 Wide/Profile Credentials Exposure, Auto Extraction & Warm AI Director Portrait Prompt');
  const profAuto = stAba.t2.blocks[3].profile;
  assert(
    profAuto && profAuto.name.includes('민건홍') && profAuto.name.includes('청라ABA'),
    'stateFromData auto-extracts profile.name ("' + (profAuto && profAuto.name) + '")'
  );
  assert(
    Array.isArray(profAuto.badges) && profAuto.badges.includes('BCBA') && profAuto.badges.includes('QBA') && profAuto.badges.includes('KBA'),
    'stateFromData auto-extracts BCBA / QBA / KBA credentials badges: [' + (profAuto.badges || []).join(', ') + ']'
  );
  assert(
    profAuto.bio && /12년|BCBA|상담/.test(profAuto.bio),
    'stateFromData auto-extracts clinical career bio ("' + profAuto.bio + '")'
  );

  // V5.2.3 Patch 3: URL & duplicate credential parentheses sanitization in extractPartnerProfileFromCampaignData
  const abaUrlNoiseJson = JSON.parse(JSON.stringify(abaNoPhotoJson));
  abaUrlNoiseJson.raw_interview_log = [
    { role: 'partner', text: '청라ABA 아동발달연구소 민건홍 원장입니다. 국제행동분석전문가(BCBA, QBA, KBA) 자격을 보유하고 있으며 임상 경력 12년 동안 1,000가정 이상을 상담했습니다. https://cnaba.co.kr/expert-profile/ www.cnaba.co.kr/about' }
  ];
  const profUrlCleaned = api.extractPartnerProfileFromCampaignData(abaUrlNoiseJson, null);
  assert(
    profUrlCleaned &&
    profUrlCleaned.badges.includes('BCBA') && profUrlCleaned.badges.includes('QBA') && profUrlCleaned.badges.includes('KBA') &&
    !/https?:\/\//i.test(profUrlCleaned.bio) && !/www\./i.test(profUrlCleaned.bio) &&
    !profUrlCleaned.bio.includes('(BCBA, QBA, KBA)') &&
    /12년|상담/.test(profUrlCleaned.bio),
    'V5.2.3 Patch 3: extractPartnerProfileFromCampaignData strips URLs (https://, www.) & duplicate (BCBA, QBA, KBA) from auto bio ("' + (profUrlCleaned && profUrlCleaned.bio) + '")'
  );

  // Render Block 4 in layout="wide" -> MUST display name + badges + bio + quote!
  stAba.t2.blocks[3].layout = 'wide';
  const htmlB4Wide = api.blockHTML(stAba.t2.blocks[3]);
  assert(
    htmlB4Wide.includes('data-b4-layout="wide"') &&
    htmlB4Wide.includes('trust-wide-board') &&
    htmlB4Wide.includes('class="trust-profile-name ed"') &&
    htmlB4Wide.includes('민건홍') &&
    htmlB4Wide.includes('>BCBA<') && htmlB4Wide.includes('>QBA<') && htmlB4Wide.includes('>KBA<') &&
    htmlB4Wide.includes('class="trust-profile-bio ed"') &&
    htmlB4Wide.includes('data-f="stat_highlight"'),
    'Block 4 layout="wide" exposes ALL 4 tiers: ① name + ② BCBA/QBA/KBA badges + ③ clinical bio + ④ philosophy quote'
  );

  // Render Block 4 in layout="profile_card" -> ALSO displays all 4 tiers!
  stAba.t2.blocks[3].layout = 'profile_card';
  const htmlB4Profile = api.blockHTML(stAba.t2.blocks[3]);
  assert(
    htmlB4Profile.includes('data-b4-layout="profile_card"') &&
    htmlB4Profile.includes('민건홍') &&
    htmlB4Profile.includes('>BCBA<') && htmlB4Profile.includes('>QBA<') && htmlB4Profile.includes('>KBA<') &&
    htmlB4Profile.includes('class="trust-profile-bio ed"') &&
    htmlB4Profile.includes('trust-profile-quote'),
    'Block 4 layout="profile_card" exposes ALL 4 tiers: ① name + ② badges + ③ bio + ④ quote'
  );

  // Conditional hide of genuinely empty fields
  stAba.t2.blocks[3].layout = 'wide';
  stAba.t2.blocks[3].profile = { name: '', role: '', badges: [], bio: '', quote: '' };
  const htmlB4Empty = api.blockHTML(stAba.t2.blocks[3]);
  assert(
    !htmlB4Empty.includes('trust-wide-meta') && !htmlB4Empty.includes('trust-profile-badges') && htmlB4Empty.includes('data-f="stat_highlight"'),
    'Block 4 conditionally hides genuinely empty profile fields without blank gaps'
  );

  // When no real photo -> source="ai" + warm Korean director/specialist upper-body portrait prompt_ko
  assert(
    stAba.t2.blocks[3].visual_source === 'ai' &&
    /한국인\s*(?:원장님|대표\s*전문가)/.test(stAba.t2.blocks[3].prompt_ko) &&
    /상반신\s*인물\s*프로필\s*실사/.test(stAba.t2.blocks[3].prompt_ko) &&
    !/의사\s*가운|청진기/.test(stAba.t2.blocks[3].prompt_ko),
    'No real photo sets source="ai" & warm Korean director upper-body portrait prompt_ko (no lab coat/stethoscope)'
  );
  const b4CopyPrompt = api.buildGeminiImagePromptCopyText(4, stAba.t2.blocks[3].prompt_ko, '4:3');
  assert(b4CopyPrompt.includes('NO white doctor lab coat or stethoscope unless medical'), 'Non-medical attire exclusion guard preserved in Block 4 copy prompt');

  // Verify must_use_images still maps with top priority when provided
  const abaWithPhotoJson = JSON.parse(JSON.stringify(abaNoPhotoJson));
  abaWithPhotoJson.tabs_5_drafts.tab1_landing.must_use_images = [
    { dataUrl: 'data:image/png;base64,MUSTUSEPORTRAIT', width: 700, height: 1000, orientation: 'portrait', roleTag: '원장님 프로필' }
  ];
  const stWithPhoto = api.stateFromData(abaWithPhotoJson, null);
  assert(
    stWithPhoto.t2.blocks[3].visual_source === 'must_use' &&
    stWithPhoto.t2.blocks[3].visual_image === 'data:image/png;base64,MUSTUSEPORTRAIT' &&
    stWithPhoto.t2.blocks[3].must_use_protected === true,
    'When must_use_images is attached, real photo still maps with top priority to Block 4'
  );

  // [4] Surgery 4: Visual Studio Popup [✨ 워터마크 1초 컷] Button & Crop Geometry
  logs.push('\n[4] Surgery 4: Studio Popup [✨ 워터마크 1초 컷] (#btn-studio-watermark-cut) & 0px Gap Crop Math');
  assert(
    lbHtml.includes('id="btn-studio-watermark-cut"') &&
    lbHtml.includes('data-act="vstudio-watermark-cut"') &&
    lbHtml.includes('✨ 워터마크 1초 컷'),
    'Studio modal mounts #btn-studio-watermark-cut ([✨ 워터마크 1초 컷]) button alongside reset button'
  );

  api.setState(stAba);
  // Test on BOTH thumb and content slot (slot 1)
  ['thumb', 1].forEach(slotKey => {
    api.openVisualSlotStudio(slotKey);
    api.applySlotVisualImageDataUrl(slotKey, 'data:image/png;base64,TESTWATERMARKIMG', 'user_paste');
    const res = api.applyStudioWatermarkCut(slotKey);
    const obj = slotKey === 'thumb' ? stAba.t1 : stAba.t2.blocks[0];
    assert(
      res && res.zoom === 114 && obj.zoom === 114 && obj.pos_x === 0 && obj.pos_y === 0 && obj.watermark_cut === true,
      '[' + slotKey + '] 1-click watermark cut sets zoom=114%, pos_x=0, pos_y=0 immediately'
    );
    assert(
      els['#vstudio-adjust-status'].textContent === '현재 114% · 워터마크 컷 적용',
      '[' + slotKey + '] Status capsule updates immediately to "현재 114% · 워터마크 컷 적용"'
    );

    // If zoom is already > 114% (e.g. 130%), watermark cut preserves current higher zoom!
    obj.zoom = 130;
    const resHigher = api.applyStudioWatermarkCut(slotKey);
    assert(
      resHigher && resHigher.zoom === 130 && obj.zoom === 130 && obj.pos_x === 0 && obj.pos_y === 0,
      '[' + slotKey + '] Watermark cut preserves higher zoom (130% >= 114%) while pinning crop to top-left (0, 0)'
    );

    // Drag fine-tuning immediately after watermark cut works smoothly (e.g., vertical face adjustment)
    const dragRes = api.applyStudioDragMove(0, -18, obj.pos_x, obj.pos_y, 500, 320, 1200, 900, slotKey);
    assert(
      dragRes && dragRes.pos_y > 0 && dragRes.pos_y <= 100 && obj.pos_x === 0,
      '[' + slotKey + '] User can drag to fine-tune vertical face height immediately after watermark cut (pos_y=' + (dragRes && dragRes.pos_y) + ')'
    );

    // Reset restores clean default and clears watermark_cut
    api.resetStudioAdjust(slotKey);
    assert(
      obj.zoom === 100 && obj.pos_x === 50 && obj.watermark_cut === false &&
      els['#vstudio-adjust-status'].textContent.includes('현재 100%'),
      '[' + slotKey + '] resetStudioAdjust clears watermark_cut and restores 100%'
    );
    api.closeVisualSlotStudio();
  });

  // Mathematical verification across all frame ratios: at 114% zoom & pos(0,0), bottom-right >= 12% corner is 100% outside crop & 0px white gap
  const ratioDims = [
    { name: 'thumb(620x560)', fw: 620, fh: 560 },
    { name: '16:9(900x506)', fw: 900, fh: 506 },
    { name: '4:3(900x675)', fw: 900, fh: 675 },
    { name: '3:4(900x1200)', fw: 900, fh: 1200 },
    { name: '1:1(900x900)', fw: 900, fh: 900 },
    { name: 'auto(900x675)', fw: 900, fh: 675 }
  ];
  const imgDims = [
    [1600, 900],
    [1200, 900],
    [900, 1200],
    [1024, 1024]
  ];
  let wmMathOk = true;
  for (const r of ratioDims) {
    for (const [iw, ih] of imgDims) {
      const g = api.computeSlotCropGeometry(iw, ih, r.fw, r.fh, 0, 0, 114);
      const rightEdgeRatio = (g.sx + g.sw) / iw;
      const botEdgeRatio = (g.sy + g.sh) / ih;
      const noGap = g.left <= 0.01 && g.top <= 0.01 && (g.left + g.rw) >= r.fw - 0.01 && (g.top + g.rh) >= r.fh - 0.01;
      // Bottom-right corner >= 12% cut off on at least both axes (<= 88% of width & height)
      if (!(noGap && rightEdgeRatio <= 0.881 && botEdgeRatio <= 0.881)) {
        wmMathOk = false;
      }
    }
  }
  assert(wmMathOk, '114% watermark cut (pos 0,0) mathematically cuts >= 12% off BOTH right & bottom edges with 0px white gap across all 24 ratio×image combinations');

  console.log(logs.join('\n'));
  console.log('\n=== V5.2.2 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(e => {
  console.error(e);
  process.exit(1);
});
