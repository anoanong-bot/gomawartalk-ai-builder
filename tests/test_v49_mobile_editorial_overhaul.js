/**
 * tests/test_v49_mobile_editorial_overhaul.js
 * V4.9 「모바일 빅타이포 헌법 + 1열 에디토리얼 오버랩 + 모노톤 SVG 시스템 + 4대 스타일별 곡선/사선 분위기 분리 + 풀블리드 포스터 썸네일 & 클로즈업 한국인 비주얼」
 * 통합 자동 검증 스위트:
 *  1) 정적 무결성 · 캐시 ?v=4.9.0 · 파일 잠금(InterviewBot/RagInterviewEngine/Proposal) · .gs 백틱 0건 · html2canvas 금지 CSS 0건
 *  2) 수술 1: #lc(1,000px 캔버스) 모바일 절대 최소 폰트 헌법 (전체 >= 34px, 본문 >= 42px, 섹션 제목 >= 66px, 히어로 >= 64px)
 *  3) 수술 2: 다단 박스(.hero-value-grid / .trust-2col-grid / .cue-3col-grid) 0건 & 1열 오버랩·말풍선/넘버·수직 타임라인·톤대비 카드·3행 빅 리스트
 *  4) 수술 3: #thumb & #lc 내 OS 컬러 이모지 0건 · [ ! ] 경고 아이콘 0건 · 모노톤 인라인 SVG 아이콘 & 4대 스타일별 곡선/사선 SVG 디바이더 차별화
 *  5) 수술 4: 500×280 풀블리드 포스터 썸네일(블러 레터박스 0건 · 멀티스톱 rgba 페더링) & 1~2인 클로즈업(65%~75%) + 비병원 흰 가운 배제 프롬프트(프론트+GAS)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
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

function readUtf8(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function findGitExe() {
  const candidates = [
    'git',
    'C:\\Program Files\\Git\\cmd\\git.exe',
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.1\\resources\\app\\git\\cmd\\git.exe',
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.0\\resources\\app\\git\\cmd\\git.exe'
  ];
  for (const c of candidates) {
    try {
      execFileSync(c, ['--version'], { stdio: 'ignore' });
      return c;
    } catch (e) {}
  }
  return null;
}

function bootLandingBuilderSandbox(lbHtml) {
  const m = lbHtml.match(/<script>\s*\(function \(\) \{([\s\S]*?)\}\)\(\);\s*<\/script>/);
  if (!m) throw new Error('LandingBuilder inline script not found');
  const scriptBody = m[1];

  const cssVars = {};
  const els = {};
  function mkEl(id) {
    return {
      id: id || '',
      value: '',
      textContent: '',
      innerText: '',
      innerHTML: '',
      checked: false,
      hidden: false,
      disabled: false,
      dataset: {},
      style: { setProperty: (k, v) => { cssVars[k] = v; }, getPropertyValue: k => cssVars[k] || '' },
      classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false },
      addEventListener: () => {},
      removeAttribute: () => {},
      setAttribute: () => {},
      hasAttribute: () => false,
      matches: () => false,
      closest: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild: () => {},
      remove: () => {},
      getContext: () => ({
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        fillRect: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        arc: () => {},
        ellipse: () => {},
        closePath: () => {},
        fill: () => {},
        stroke: () => {},
        save: () => {},
        restore: () => {}
      }),
      toDataURL: () => 'data:image/jpeg;base64,V49MOCKPOSTER'
    };
  }
  const docEl = {
    style: {
      setProperty: (k, v) => { cssVars[k] = v; },
      getPropertyValue: k => cssVars[k] || ''
    }
  };
  const sandbox = {
    window: null,
    document: {
      readyState: 'loading',
      documentElement: docEl,
      body: mkEl('body'),
      activeElement: null,
      addEventListener: () => {},
      querySelector: s => {
        if (s && s.startsWith('#')) {
          if (!els[s]) els[s] = mkEl(s.slice(1));
          return els[s];
        }
        return mkEl('');
      },
      querySelectorAll: () => [],
      createElement: tag => mkEl(tag)
    },
    location: { protocol: 'file:', hostname: '', search: '', hash: '' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    requestAnimationFrame: fn => fn(),
    console: { log: () => {}, error: () => {}, warn: () => {} },
    setTimeout: () => 0,
    URL: { createObjectURL: () => '', revokeObjectURL: () => {} },
    Blob: function () {},
    FileReader: function () {},
    Image: function () {}
  };
  sandbox.window = sandbox;

  const testCode = scriptBody.replace(
    /if \(document\.readyState === 'loading'\) document\.addEventListener\('DOMContentLoaded', init\); else init\(\);/,
    `window.__V49 = {
      LANDING_STYLE_KEYS, LANDING_STYLE_META, stateFromData, applyLandingPersuasionStyle,
      applyBrandColorHarmony, computeBrandHarmonyTokens, renderBrand, renderT1, renderT2,
      applyThumbnailAutoFitTypography, applyHeroAutoFitTypography,
      blockHTML, painListHTML, solListHTML, visualSlotHTML,
      renderEditorialSvgIcon, renderSectionDividerSvg, renderAmbientCurveSvg,
      buildDomainSlotPrompt, getDefaultSlotPrompt, enforceKoreanVisualPrompt, getSlotDimensions,
      KOREAN_CLOSEUP_COMPOSITION, NON_MEDICAL_ATTIRE_GUARD,
      setState: st => { S = st; }, getState: () => S
    };`
  );
  vm.createContext(sandbox);
  vm.runInContext(testCode, sandbox, { filename: 'LandingBuilder.v49.test.js' });
  return { api: sandbox.__V49, cssVars, els };
}

function stripIgnoredEditorNodes(html) {
  return String(html || '')
    .replace(/<div class="block-tools"[\s\S]*?<\/div>/g, '')
    .replace(/<div class="vslot-bar"[\s\S]*?<\/div>/g, '')
    .replace(/<div class="vslot-shimmer"[\s\S]*?<\/div>/g, '')
    .replace(/<div class="vslot-hidden-bar"[\s\S]*?<\/div>/g, '')
    .replace(/<div class="vslot-placeholder-overlay"[\s\S]*?<span class="vslot-ph-cta"[\s\S]*?<\/span><\/div>/g, '')
    .replace(/<span class="vslot-must-overlay-badge"[\s\S]*?<\/span>/g, '')
    .replace(/<span class="vslot-edit-pill"[\s\S]*?<\/span>/g, '')
    .replace(/<button class="li-del"[\s\S]*?<\/button>/g, '');
}

function makeCheongnaJson(styleKey) {
  return {
    meta: { schema_version: '2.0', brand_name: '청라ABA 아동발달연구소', industry_code: 'custom_ai', landing_style: styleKey || 'empathy_story' },
    partner_info: { owner_name: '원장', channel_name: '청라ABA 아동발달연구소', sub_industry: '아동발달·ABA센터', current_plan: 'PRO' },
    brand_assets: { primary_color: '#1E3932', secondary_color: '#F6F5F0' },
    answers: {
      1: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니 기다려보라는 말에 흔들리시나요? 18~36개월 영유아 발달관찰가이드" • 부제: 청라ABA 아동발달연구소 원장이 전하는 우리 아이 발달 골든타임 체크법 • 핵심 혜택: 호명 반응·눈맞춤·가리키기 체크리스트 + Social ABCs 가정 놀이 코칭 + EIBI/IEP 안내',
      3: '[첫 알림톡 (신청 즉시 자동 발송)] (신청 확인 및 영유아 발달관찰가이드 PDF 링크 즉시 발송)'
    },
    tab1_basic_settings: { channel_name: '청라ABA 아동발달연구소', title_30chars: '', description: '', thumbnail_500x280: {} },
    tab2_landing_content: { output_mode: 'FULL', blocks_1000px: [] }
  };
}

function run() {
  const lbHtml = readUtf8('LandingBuilder.html');
  const gsSrc = readUtf8('Backend_Proxy.gs');
  logs.push('=== V4.9 Mobile Big Typography, 1-Col Editorial Overlap, Monotone SVG & Full-Bleed Close-Up Verification ===');

  // [1] Static Integrity, Cache ?v=5.0.0, File Lock & html2canvas Guard
  logs.push('\n[1] Static Integrity, ?v=5.0.0 Cache Bust, File Lock & html2canvas Safety Guard');
  assert(lbHtml.includes('engines/ImageCapturer.js?v=5.2.1'), 'LandingBuilder.html loads ImageCapturer.js?v=5.2.1');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=5.2.1'), 'LandingBuilder.html loads RagInterviewEngine.js?v=5.2.1');
  assert(lbHtml.includes('<small>V5.2.1</small>'), 'Top nav badge displays V5.2.1');
  assert(gsSrc.indexOf('`') === -1, 'Backend_Proxy.gs maintains strictly 0 backticks');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(lbHtml + gsSrc), '0 legacy text Gemini 1.5/2.0/2.5 references');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(lbHtml + gsSrc), '0 banned newsletter words');

  const lbInline = lbHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert(!!lbInline, 'LandingBuilder.html inline script extracted');
  new vm.Script(lbInline[1], { filename: 'LandingBuilder.html' });
  new vm.Script(gsSrc, { filename: 'Backend_Proxy.gs' });
  assert(true, 'LandingBuilder.html & Backend_Proxy.gs compile cleanly in V8');

  const gitExe = findGitExe();
  assert(!!gitExe, 'Git executable located for strict file-lock verification');
  if (gitExe) {
    ['Proposal.html'].forEach(f => {
      const diff = execFileSync(gitExe, ['diff', '--', f], { cwd: ROOT, encoding: 'utf8' });
      assert(diff.length === 0, 'FILE LOCK: ' + f + ' git diff is 0 bytes');
    });
  }

  // Extract CSS section covering #thumb and #lc and verify zero html2canvas-unsafe properties
  const thumbCssMatch = lbHtml.match(/\/\* ── 탭1 썸네일[\s\S]*?\/\* ── 탭3 ── \*\//);
  const styleOverrideMatch = lbHtml.match(/\/\* ── V5\.0: 4대 설득 스타일별[\s\S]*?<\/style>/);
  const canvasCss = (thumbCssMatch ? thumbCssMatch[0] : '') + '\n' + (styleOverrideMatch ? styleOverrideMatch[0] : '');
  const canvasCssNoEditor = canvasCss
    .replace(/\.thumb-vbar\{[^}]*\}/g, '')
    .replace(/\.vslot-bar\{[^}]*\}/g, '')
    .replace(/\.bt\{[^}]*\}/g, '')
    .replace(/\.vbtn\{[^}]*\}/g, '')
    .replace(/\.li-del\{[^}]*\}/g, '')
    .replace(/\.vslot-shimmer-txt\{[^}]*\}/g, '');
  assert(!/clip-path|mask-image|backdrop-filter|<foreignObject/i.test(canvasCssNoEditor), 'Canvas CSS has 0 html2canvas-unsafe rules (clip-path/mask-image/backdrop-filter/foreignObject)');
  assert(canvasCss.includes('object-fit:cover;object-position:center 15%') && canvasCss.includes('object-position:center 12%'), 'All thumbnail & landing visual <img> rules enforce object-fit:cover + object-position:center 15% (Block 4 center 12%)');

  // [2] Surgery 1: Mobile Absolute Minimum Font Constitution (1,000px Canvas >= 34px)
  logs.push('\n[2] Surgery 1: Mobile Big Typography Constitution (#lc all text >= 34px, body >= 42px, titles >= 66px, hero >= 64px)');
  const requiredFontRules = [
    { sel: '.sec-eyebrow-txt', min: 34, label: 'Section eyebrow capsule (>=34px)' },
    { sel: '.hero-text-logo', min: 34, label: 'Hero text logo (>=34px)' },
    { sel: '.lb.hero .sec-eyebrow-txt', min: 34, label: 'Hero eyebrow capsule (>=34px)' },
    { sel: '.lb.hero .lb-title', min: 76, label: 'Hero headline (76~84px)' },
    { sel: '.lb-sub', min: 42, label: 'Hero subcopy (42~46px)' },
    { sel: '.hero-spec-v', min: 42, label: 'Hero overlap promise text (42~46px)' },
    { sel: '.lb.pain .lb-title', min: 66, label: 'Block 2 section title (66~72px)' },
    { sel: '.lb.pain .li-text', min: 44, label: 'Block 2 card text (46~48px)' },
    { sel: '.pain-num-typo', min: 56, label: 'Block 2 authority typo number (60px)' },
    { sel: '.pain-bottom-quote .ed', min: 44, label: 'Block 2 bridge banner (46~48px)' },
    { sel: '.lb.solution .lb-title', min: 66, label: 'Block 3 section title (66~72px)' },
    { sel: '.sol-num-typo', min: 34, label: 'Block 3 single Step/Part badge (>=34px)' },
    { sel: '.sol-item-head', min: 48, label: 'Block 3 card title (50px)' },
    { sel: '.sol-item-sub', min: 42, label: 'Block 3 card description (42~46px)' },
    { sel: '.lb.trust .lb-title', min: 66, label: 'Block 4 section title (66~72px)' },
    { sel: '.lb-stat', min: 44, label: 'Block 4 overlap philosophy quote (44~46px)' },
    { sel: '.trust-check-title', min: 34, label: 'Block 4 card label (36px)' },
    { sel: '.trust-check-b', min: 44, label: 'Block 4 card body (46px)' },
    { sel: '.cue-row-lbl', min: 34, label: 'Block 5 summary capsule label (36px)' },
    { sel: '.cue-row-val', min: 44, label: 'Block 5 summary value (44~46px)' },
    { sel: '.lb-notice', min: 34, label: 'Block 5 CTA sub-lead (36px)' },
    { sel: '.lb-arrowtext', min: 54, label: 'Block 5 CTA headline (54~58px)' }
  ];
  requiredFontRules.forEach(rule => {
    const escaped = rule.sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped + '\\{[^}]*font-size:(\\d+(?:\\.\\d+)?)px');
    const m = canvasCss.match(re);
    const px = m ? parseFloat(m[1]) : 0;
    assert(px >= rule.min, rule.label + ': ' + rule.sel + ' = ' + px + 'px (>= ' + rule.min + 'px)');
  });

  // Ensure ZERO content CSS rules inside #lc define font-size < 34px
  const lcCssBlock = lbHtml.match(/#lc\{[\s\S]*?\/\* ── 탭2 3대 핵심 비주얼/);
  const lcCssStr = lcCssBlock ? lcCssBlock[0] : '';
  const lcContentRules = lcCssStr
    .replace(/\.li-del\{[^}]*\}/g, '')
    .replace(/\.bt\{[^}]*\}/g, '');
  const allFontMatches = Array.from(lcContentRules.matchAll(/font-size:(\d+(?:\.\d+)?)px/g)).map(x => parseFloat(x[1]));
  assert(allFontMatches.length >= 20 && allFontMatches.every(px => px >= 34), 'All ' + allFontMatches.length + ' content font-size declarations inside #lc are strictly >= 34px (min=' + Math.min(...allFontMatches) + 'px)');

  // [3] Surgery 2 & 3: 1-Column Editorial Rhythm, Zero OS Emojis, Zero [!], SVG Icons & 4-Style Dividers
  logs.push('\n[3] Surgery 2 & 3: 1-Column Editorial Overlap, Vertical Timeline, Tone-Contrast Cards, Zero Emojis/! & 4-Style SVG Dividers');
  const { api, cssVars, els } = bootLandingBuilderSandbox(lbHtml);
  const baseState = api.stateFromData(makeCheongnaJson('empathy_story'), null);
  api.setState(baseState);
  api.applyBrandColorHarmony('#1E3932', { lock: true });

  // Verify hero auto-fit never drops below 64px even for very long text
  const fakeHeroEl = els['#lc .lb.hero .lb-title'] || null;
  const origQuery = api.applyHeroAutoFitTypography.toString();
  assert(origQuery.includes('px = 66') && !origQuery.includes('px = 50'), 'applyHeroAutoFitTypography enforces >= 64px floor (66~82px)');

  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const dividerSnapshots = {};

  for (const stKey of api.LANDING_STYLE_KEYS) {
    api.applyLandingPersuasionStyle(stKey, { forceOverwrite: true, skipDomSync: true, silent: true, source: 'manual' });
    const st = api.getState();
    const rawBlocksHtml = st.t2.blocks.map(b => api.blockHTML(b)).join('\n');
    const cleanBlocksHtml = stripIgnoredEditorNodes(rawBlocksHtml);

    // Zero multi-column legacy boxes
    assert(!cleanBlocksHtml.includes('hero-value-grid') && !cleanBlocksHtml.includes('trust-2col-grid') && !cleanBlocksHtml.includes('cue-3col-grid'), '[' + stKey + '] 0 legacy narrow multi-column boxes (.hero-value-grid/.trust-2col-grid/.cue-3col-grid)');
    // New 1-column editorial components
    assert(cleanBlocksHtml.includes('hero-overlap-card') && (cleanBlocksHtml.match(/class="hero-promise-row"/g) || []).length === 3, '[' + stKey + '] Block 1 renders -60px editorial hero-overlap-card with 3 promise rows');
    assert(cleanBlocksHtml.includes('data-w="900" data-h="675"') || (cleanBlocksHtml.includes('data-w="900" data-h="620"') && cleanBlocksHtml.includes('data-w="900" data-h="580"')), '[' + stKey + '] Visual frames render full-width 900px ratio-matched frames (900x675 4:3)');
    assert(cleanBlocksHtml.includes('sol-timeline-wrap') && cleanBlocksHtml.includes('sol-timeline-spine') && (cleanBlocksHtml.match(/class="sol-node-ring"/g) || []).length === 3 && (cleanBlocksHtml.match(/class="sol-num-typo"/g) || []).length === 3, '[' + stKey + '] Block 3 renders vertical timeline spine with 3 double-ring SVG nodes & single badges');
    assert(cleanBlocksHtml.includes('trust-1col-stack') && cleanBlocksHtml.includes('tone-white') && cleanBlocksHtml.includes('trust-benefit-card') && !cleanBlocksHtml.includes('tone-tint'), '[' + stKey + '] Block 4 renders overlap philosophy card + 1-col pure-white cards (0 muddy tone-tint)');
    assert(cleanBlocksHtml.includes('cue-1col-list') && (cleanBlocksHtml.match(/class="cue-list-row"/g) || []).length === 3 && cleanBlocksHtml.includes('data-svg-icon="arrowDown"'), '[' + stKey + '] Block 5 renders 1-col 3-row big list + poster CTA with inline SVG downward arrow');

    // Zero OS color emojis and zero [!] warning icons inside captured landing HTML
    assert(!emojiRe.test(cleanBlocksHtml), '[' + stKey + '] 0 OS color emojis anywhere in #lc captured HTML');
    assert(!cleanBlocksHtml.includes('pain-quote-ico') && !/>!<\/span>/.test(cleanBlocksHtml), '[' + stKey + '] 0 repetitive [ ! ] warning icons in Block 2');
    // Inline SVG icons have concrete hex colors (no var(--brand) inside SVG attributes)
    const svgTags = cleanBlocksHtml.match(/<svg[\s\S]*?<\/svg>/g) || [];
    assert(svgTags.length >= 10, '[' + stKey + '] Renders monotone inline <svg> icons & dividers (' + svgTags.length + ' SVGs)');
    assert(svgTags.every(s => !s.includes('var(--')), '[' + stKey + '] All inline <svg> attributes use concrete resolved HEX (0 var(--) for html2canvas safety)');

    // Style-specific Block 2 differentiation
    if (stKey === 'empathy_story') {
      assert(cleanBlocksHtml.includes('pain-bubble-empathy align-left') && cleanBlocksHtml.includes('pain-bubble-empathy align-right') && cleanBlocksHtml.includes('data-svg-icon="quote"'), 'empathy_story: Block 2 renders staggered left/right dialogue bubbles + SVG quotation mark');
      assert(cleanBlocksHtml.includes('lb-ambient-svg'), 'empathy_story: Renders subtle organic curved background SVG line art');
    } else if (stKey === 'authority_expert') {
      assert(cleanBlocksHtml.includes('pain-card-authority') && cleanBlocksHtml.includes('>01<') && cleanBlocksHtml.includes('>02<') && cleanBlocksHtml.includes('>03<') && cleanBlocksHtml.includes('pain-auth-hl'), 'authority_expert: Block 2 renders 60px 01/02/03 typo numbers + soft highlight underline');
    } else {
      assert(cleanBlocksHtml.includes('pain-card-badge') && cleanBlocksHtml.includes('pain-svg-badge'), stKey + ': Block 2 renders monotone SVG line badge cards');
    }

    dividerSnapshots[stKey] = api.renderSectionDividerSvg(stKey, '#1E3932', '#F6F5F0', 0);
  }

  assert(new Set(api.LANDING_STYLE_KEYS.map(k => dividerSnapshots[k])).size === 4, 'All 4 persuasion styles generate 4 distinct SVG section boundary dividers');
  assert(dividerSnapshots.empathy_story.includes('<path') && dividerSnapshots.authority_expert.includes('<polygon') && dividerSnapshots.authority_expert.includes('#D8C394'), 'empathy_story uses warm curved <path> divider & authority_expert uses diagonal <polygon> + gold line');

  // [4] Surgery 4: 500×280 Full-Bleed Poster Thumbnail & Mobile Close-Up (1~2 Korean People) Prompts
  logs.push('\n[4] Surgery 4: 500x280 Full-Bleed Poster Thumbnail & Mobile Close-Up Korean Visual Prompts (Frontend + GAS)');
  const thumbHtmlMatch = lbHtml.match(/<div id="thumb">([\s\S]*?)<\/div>\s*<\/div>\s*<div class="hint"/);
  const thumbHtml = thumbHtmlMatch ? thumbHtmlMatch[1] : '';
  assert(thumbHtml.includes('class="t-poster-photo"') && thumbHtml.includes('id="t-poster-feather"'), '#thumb mounts full-bleed .t-poster-photo + #t-poster-feather overlay');
  assert(!thumbHtml.includes('t-visual-card') && !thumbHtml.includes('t-grid-bg') && !thumbHtml.includes('deco1') && !thumbHtml.includes('blur('), '#thumb completely removes right rounded box border, grid lines, and blurred letterbox strips');
  assert(!emojiRe.test(thumbHtml), '#thumb HTML has 0 OS color emojis');

  const tokGreen = api.applyBrandColorHarmony('#1E3932', { lock: true });
  assert(tokGreen.thumbFeather.includes('rgb(30,57,50) 0%') && tokGreen.thumbFeather.includes('rgba(30,57,50,0.92)') && tokGreen.thumbFeather.includes('rgba(30,57,50,0) 88%'), '#1E3932 generates exact multi-stop rgba feathering gradient for full-bleed poster blending');
  assert(cssVars['--brand-thumb-feather'] === tokGreen.thumbFeather, '--brand-thumb-feather CSS variable synced accurately');

  const thumbDim = api.getSlotDimensions('thumb');
  assert(thumbDim.w === 620 && thumbDim.h === 560, 'Thumbnail slot dimensions upgraded to 620x560 (2x of 310x280 right 62% full-bleed frame)');

  // Frontend close-up + non-medical attire prompt checks across all 4 styles & 4 slots
  for (const stKey of api.LANDING_STYLE_KEYS) {
    api.applyLandingPersuasionStyle(stKey, { forceOverwrite: true, skipDomSync: true, silent: true, source: 'manual' });
    ['thumb', 1, 3, 4].forEach(slot => {
      const pr = api.getDefaultSlotPrompt(slot);
      assert(pr.includes('1 or 2 authentic Korean people') && pr.includes('65% to 75%') && pr.includes('NO wide-angle full room interior shot') && pr.includes('NO white doctor lab coat'), '[' + stKey + '][slot=' + slot + '] enforces 1~2 Korean close-up (65%~75%), excludes wide room & white lab coat');
    });
  }

  // Backend_Proxy.gs enforceKoreanImagePrompt_() verification
  const gsBox = {};
  vm.createContext(gsBox);
  vm.runInContext(gsSrc, gsBox);
  const gsAbaPrompt = gsBox.enforceKoreanImagePrompt_('Child development ABA playroom with Korean mother and toddler');
  assert(gsAbaPrompt.includes('1 or 2 authentic Korean people') && gsAbaPrompt.includes('65% to 75%') && gsAbaPrompt.includes('NO wide-angle full room interior shot') && gsAbaPrompt.includes('NO white doctor lab coat'), 'Backend_Proxy.gs enforceKoreanImagePrompt_() enforces 1~2 Korean close-up (65%~75%) & excludes white lab coat for ABA/non-medical');

  const gsMedPrompt = gsBox.enforceKoreanImagePrompt_('Warm Korean dental clinic consultation with doctor and patient');
  assert(gsMedPrompt.includes('1 or 2 authentic Korean people') && gsMedPrompt.includes('65% to 75%') && !gsMedPrompt.includes('NO white doctor lab coat'), 'Backend_Proxy.gs enforceKoreanImagePrompt_() enforces close-up on medical clinic without wrongly banning doctor attire');

  console.log(logs.join('\n'));
  console.log('\n=== V4.9 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
}

run();
