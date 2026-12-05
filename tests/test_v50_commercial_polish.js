/**
 * tests/test_v50_commercial_polish.js
 * V5.0 「문장 미완결('부모를 위한 민건홍')·외톨이 줄바꿈 영구 박멸 + 파트너 로고 자동 정규화(배경 투명화·비율 자동 적응)
 *        + AI 3컷 시각 다양성·헤드룸 25%·썸네일 유령 0건 + 5단 명도 교차 배경·선명한 SVG 시스템」
 * 통합 자동 검증 스위트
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
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.2\\resources\\app\\git\\cmd\\git.exe',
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
        clearRect: () => {},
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
      toDataURL: () => 'data:image/jpeg;base64,V50MOCKPOSTER'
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
    `window.__V50 = {
      LANDING_STYLE_KEYS, LANDING_STYLE_META, stateFromData, applyLandingPersuasionStyle,
      hasDanglingKoreanEnding, balanceKoreanLines, composeBalancedHeroHeadline, diversifyPainEndings, highlightPainKeyPhrase,
      processPartnerLogoPixels, normalizePartnerLogoCanvas, classifyLogoShapeByRatio, getLogoShapeBadgeText,
      applyBrandColorHarmony, computeBrandHarmonyTokens, deriveHarmoniousTint, renderBrand, renderT1, renderT2,
      blockHTML, painListHTML, solListHTML, renderEditorialSvgIcon, renderTimelineRingSvg, renderSectionDividerSvg,
      buildDomainSlotPrompt, getDefaultSlotPrompt, enforceKoreanVisualPrompt,
      THUMB_SINGLE_FOCAL_GUARD, SLOT2_DETAIL_COMPOSITION, SLOT3_HEADROOM_GUARD, NON_MEDICAL_ATTIRE_GUARD,
      setState: st => { S = st; }, getState: () => S
    };`
  );
  vm.createContext(sandbox);
  vm.runInContext(testCode, sandbox, { filename: 'LandingBuilder.v50.test.js' });
  return { api: sandbox.__V50, cssVars, els };
}

function hasSingleWordOrphanLastLine(text) {
  const lines = String(text || '').split('\n').map(x => x.trim()).filter(Boolean);
  if (lines.length < 2) return false;
  const totalWords = lines.reduce((sum, ln) => sum + ln.split(/\s+/).filter(Boolean).length, 0);
  if (totalWords < 3) return false;
  const lastWords = lines[lines.length - 1].split(/\s+/).filter(Boolean).length;
  return lastWords === 1;
}

function makeBuffer(w, h, fillRgba) {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = fillRgba[0];
    buf[i * 4 + 1] = fillRgba[1];
    buf[i * 4 + 2] = fillRgba[2];
    buf[i * 4 + 3] = fillRgba[3];
  }
  return buf;
}

function setPixel(buf, w, x, y, rgba) {
  const idx = (y * w + x) * 4;
  buf[idx] = rgba[0];
  buf[idx + 1] = rgba[1];
  buf[idx + 2] = rgba[2];
  buf[idx + 3] = rgba[3];
}

function fillRect(buf, w, x0, y0, rw, rh, rgba) {
  for (let y = y0; y < y0 + rh; y++) {
    for (let x = x0; x < x0 + rw; x++) {
      setPixel(buf, w, x, y, rgba);
    }
  }
}

function run() {
  const lbHtml = readUtf8('LandingBuilder.html');
  const gsSrc = readUtf8('Backend_Proxy.gs');
  logs.push('=== V5.0 Commercial Polish Verification (Copy Balancer, Logo Normalizer, 3-Shot Visuals, 5-Band Luminance & Crisp SVG) ===');

  // [1] Static Integrity, Cache ?v=5.0.0, Strict File Lock & Zero Backticks
  logs.push('\n[1] Static Integrity, ?v=5.0.0, File Lock (InterviewBot/RagInterviewEngine/Proposal) & html2canvas Guard');
  assert(lbHtml.includes('engines/ImageCapturer.js?v=5.0.0'), 'LandingBuilder.html cache-busts ImageCapturer.js?v=5.0.0');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=5.0.0'), 'LandingBuilder.html cache-busts RagInterviewEngine.js?v=5.0.0');
  assert(lbHtml.includes('<small>V5.0</small>'), 'LandingBuilder.html nav badge updated to V5.0');
  assert(gsSrc.indexOf('`') === -1, 'Backend_Proxy.gs has strictly 0 backticks');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(lbHtml + gsSrc), '0 banned newsletter words');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(lbHtml + gsSrc), '0 legacy text Gemini 1.5/2.0/2.5 references');

  const lbInline = lbHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert(!!lbInline, 'LandingBuilder.html inline script extracted');
  new vm.Script(lbInline[1], { filename: 'LandingBuilder.html' });
  new vm.Script(gsSrc, { filename: 'Backend_Proxy.gs' });
  assert(true, 'LandingBuilder.html & Backend_Proxy.gs compile cleanly in V8');

  const gitExe = findGitExe();
  assert(!!gitExe, 'Git executable located for strict file-lock verification');
  if (gitExe) {
    ['InterviewBot.html', 'engines/RagInterviewEngine.js', 'Proposal.html'].forEach(f => {
      const unstaged = execFileSync(gitExe, ['diff', '--', f], { cwd: ROOT, encoding: 'utf8' });
      const staged = execFileSync(gitExe, ['diff', '--cached', '--', f], { cwd: ROOT, encoding: 'utf8' });
      assert(unstaged.length === 0 && staged.length === 0, 'FILE LOCK: ' + f + ' git diff is 0 bytes');
    });
  }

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
  assert(!/clip-path|mask-image|backdrop-filter|<foreignObject/i.test(canvasCssNoEditor), '0 html2canvas-unsafe properties in #thumb/#lc CSS');
  assert(canvasCss.includes('text-wrap:balance') && canvasCss.includes('word-break:keep-all'), '#lc & #thumb enforce word-break:keep-all + text-wrap:balance');

  const { api, cssVars } = bootLandingBuilderSandbox(lbHtml);

  // [2] Surgery 1: Dangling Headline Eradication ('부모를 위한 민건홍') & Zero Orphan Line Wrapping
  logs.push('\n[2] Surgery 1: Dangling Headline Guard ("부모를 위한 민건홍") & Zero 1-Word Orphan Line Wrapping');
  const danglingCases = [
    '"기다리면 트인다"는 위로 속 혼자 불안한 부모를 위한 민건홍',
    '영유아 부모를 위한 민건홍 원장의',
    '아이에게 전하는 김철수 대표의',
    '불안한 부모님을 위한',
    '따뜻한 위로 속',
    '핵심 체크리스트 및',
    '우리 아이 발달에',
    '청라ABA 소장의',
    '김선생님의'
  ];
  danglingCases.forEach(tc => {
    assert(api.hasDanglingKoreanEnding(tc) === true, 'Detects dangling Korean ending: "' + tc + '"');
  });

  const completeCases = [
    '"기다리면 트인다"는 위로 속,\n지금 정말 괜찮을까요?',
    '혼자 불안한 영유아 부모를 위한\n일상 발달 관찰 가이드',
    '기대만큼 변화가 더디다면,\n치료 기준부터 점검하세요',
    '1:1 전문 상담 문의'
  ];
  completeCases.forEach(tc => {
    assert(api.hasDanglingKoreanEnding(tc) === false, 'Accepts complete Korean headline: "' + tc.replace(/\n/g, ' / ') + '"');
  });

  // Long hero headline regression test
  const longMingeonhongInput = '"기다리면 트인다"는 위로 속 혼자 불안한 부모를 위한 민건홍 원장의 즉시 실천 가이드';
  const composedHero = api.composeBalancedHeroHeadline(longMingeonhongInput, 'empathy_story', {
    brandName: '청라ABA 아동발달연구소',
    shortBrand: '청라ABA',
    domainKey: 'child_dev_aba',
    fullCorpus: longMingeonhongInput
  });
  const flatHeroLen = Array.from(composedHero.replace(/\n/g, '')).length;
  assert(flatHeroLen >= 18 && flatHeroLen <= 30 && composedHero.includes('\n'), 'composeBalancedHeroHeadline creates complete 18~30 char 2-line copy: ' + composedHero.replace(/\n/g, ' / '));
  assert(!api.hasDanglingKoreanEnding(composedHero) && !/민건홍|원장의|위한$/.test(composedHero), 'Zero dangling name/title endings ("민건홍"/"원장의"/"위한") in recomposed hero');
  assert(!hasSingleWordOrphanLastLine(composedHero), 'Zero 1-word orphan last line in recomposed hero');

  // Orphan balancer direct tests on known screenshot failure sentences
  const orphanTests = [
    ['오늘 집에서 바로 시작하는 관찰 기준을 담았습니다.', 16],
    ['눈에 보이는 변화의 기준을 다시 세웁니다.', 16],
    ['초기 기능 평가 없이 감에 의존한 회기 반복', 14],
    ['데이터 기록·수퍼비전 없이 변화 확인 불가', 14]
  ];
  orphanTests.forEach(([txt, maxC]) => {
    const bal = api.balanceKoreanLines(txt, maxC);
    assert(!hasSingleWordOrphanLastLine(bal), 'balanceKoreanLines eliminates 1-word orphan: "' + bal.replace(/\n/g, ' / ') + '"');
  });

  // Duplicate empathy ending diversification test
  const dupPains = [
    '"크면 다 말 트인다"는데 속은 계속 불안해요',
    '대학병원 대기만 수개월째라 계속 불안해요',
    '집에서 어떻게 놀아줄지 몰라 불안해요'
  ];
  const divPains = api.diversifyPainEndings(dupPains, 'child_dev_aba');
  const endSet = new Set(divPains.map(s => (s.match(/([가-힣]{2,4})[.?!]?$/) || ['', ''])[1]));
  assert(endSet.size === 3, 'diversifyPainEndings removes duplicate ~불안해요 endings across 3 bubbles: ' + divPains.join(' | '));

  // End-to-end Cheongna ABA JSON test with the exact long Min Geon-hong headline
  const cheongnaLongJson = {
    meta: { schema_version: '2.0', brand_name: '청라ABA 아동발달연구소', industry_code: 'custom_ai', landing_style: 'empathy_story' },
    partner_info: { owner_name: '민건홍', channel_name: '청라ABA 아동발달연구소', sub_industry: '아동발달·ABA센터', current_plan: 'PRO' },
    brand_assets: { primary_color: '#1E3932', secondary_color: '#F7F5EF' },
    answers: {
      1: '[신청페이지 핵심 구성] • 헤드라인: "' + longMingeonhongInput + '" • 부제: 청라ABA 아동발달연구소 원장이 정리한 가정 관찰·놀이 핵심 기준',
      3: '영유아 발달관찰가이드 PDF 링크 즉시 발송'
    },
    tab1_basic_settings: { channel_name: '청라ABA 아동발달연구소', title_30chars: '', description: '', thumbnail_500x280: { headline: '"기다리면 트인다"는 위로 속 혼자 불안한 부모를 위한 민건홍' } },
    tab2_landing_content: { output_mode: 'FULL', blocks_1000px: [{ step: 1, type: 'HERO', title: '"기다리면 트인다"는 위로 속 혼자 불안한 부모를 위한 민건홍' }] }
  };
  const stG1 = api.stateFromData(cheongnaLongJson, null);
  api.setState(stG1);
  api.applyBrandColorHarmony('#1E3932', { lock: true });

  for (const sk of api.LANDING_STYLE_KEYS) {
    api.applyLandingPersuasionStyle(sk, { forceOverwrite: true, skipDomSync: true, silent: true, source: 'manual' });
    const st = api.getState();
    const b1 = st.t2.blocks[0], b2 = st.t2.blocks[1], b3 = st.t2.blocks[2], b4 = st.t2.blocks[3], b5 = st.t2.blocks[4];
    assert(!api.hasDanglingKoreanEnding(b1.title) && !/민건홍$/.test(b1.title), '[' + sk + '] Hero headline has 0 dangling endings: ' + b1.title.replace(/\n/g, ' / '));
    assert(!hasSingleWordOrphanLastLine(b1.title), '[' + sk + '] Hero headline has 0 1-word orphan last line');
    assert(!hasSingleWordOrphanLastLine(b2.bottom_quote), '[' + sk + '] Block 2 bridge banner has 0 1-word orphan last line: ' + b2.bottom_quote.replace(/\n/g, ' / '));
    assert(b2.items.every(it => !hasSingleWordOrphanLastLine(it)), '[' + sk + '] All 3 Block 2 cards have 0 1-word orphan last lines');
    assert(!hasSingleWordOrphanLastLine(b4.stat_highlight), '[' + sk + '] Block 4 philosophy quote has 0 1-word orphan last line');
    assert(!hasSingleWordOrphanLastLine(b5.arrow_text), '[' + sk + '] Block 5 CTA headline has 0 1-word orphan last line');
  }

  // [3] Surgery 2: Partner Logo Smart Auto-Normalizer (4 Logo Archetypes)
  logs.push('\n[3] Surgery 2: Partner Logo Smart Auto-Normalizer (White+Grey Ring, Wide 3.5:1, Tall 1:2, Colored Opaque Seal)');
  assert(lbHtml.includes('id="logo-auto-clean"') && lbHtml.includes('id="logo-shape-badge"') && lbHtml.includes('로고 배경 자동 투명화'), 'Sidebar mounts #logo-auto-clean toggle (default ON) & #logo-shape-badge');

  // Archetype 1: White background (80x80) + faint grey outer ring + green square emblem (32x32) + interior pure white dot (preserved!)
  const w1 = 80, h1 = 80;
  const buf1 = makeBuffer(w1, h1, [252, 252, 252, 255]);
  // Faint light-grey square ring around emblem (RGB 218,218,218)
  fillRect(buf1, w1, 22, 22, 36, 36, [218, 218, 218, 255]);
  // Green tree emblem inside (30x30)
  fillRect(buf1, w1, 25, 25, 30, 30, [46, 125, 50, 255]);
  // Interior pure white dot completely enclosed by green emblem (MUST NOT be knocked out!)
  fillRect(buf1, w1, 36, 36, 8, 8, [255, 255, 255, 255]);
  const res1 = api.processPartnerLogoPixels(buf1, w1, h1, true);
  assert(res1.bgCleaned === true && res1.hasOpaqueColorBg === false, 'Archetype 1 (White + Grey Ring): outer background & grey ring auto-cleaned');
  assert(res1.pixels[3] === 0 && res1.pixels[(22 * w1 + 22) * 4 + 3] === 0, 'Archetype 1: corner white & faint grey outer ring knocked out to alpha=0');
  assert(res1.pixels[(40 * w1 + 40) * 4 + 3] === 255, 'Archetype 1: interior white pixel inside emblem is 100% preserved (alpha=255)');
  assert(res1.crop.w <= 32 && res1.crop.h <= 32 && res1.shape === 'square', 'Archetype 1: smart bounding-box trims empty margins (' + res1.crop.w + 'x' + res1.crop.h + ') & classifies as square');

  // Archetype 2: Wide 3.5:1 wordmark (140x40 inside 180x80 white canvas)
  const w2 = 180, h2 = 80;
  const buf2 = makeBuffer(w2, h2, [255, 255, 255, 255]);
  fillRect(buf2, w2, 20, 20, 140, 40, [30, 57, 50, 255]);
  const res2 = api.processPartnerLogoPixels(buf2, w2, h2, true);
  assert(res2.bgCleaned === true && res2.aspectRatio >= 3.4 && res2.shape === 'wide', 'Archetype 2 (Wide 3.5:1 wordmark): classified as wide (ratio=' + res2.aspectRatio + ')');
  assert(api.getLogoShapeBadgeText(res2) === '가로 워드마크', 'Archetype 2 badge text = "가로 워드마크"');

  // Archetype 3: Tall 1:2 vertical mark (30x60 inside 80x80 white canvas)
  const w3 = 80, h3 = 80;
  const buf3 = makeBuffer(w3, h3, [255, 255, 255, 255]);
  fillRect(buf3, w3, 25, 10, 30, 60, [24, 34, 50, 255]);
  const res3 = api.processPartnerLogoPixels(buf3, w3, h3, true);
  assert(res3.bgCleaned === true && res3.aspectRatio <= 0.55 && res3.shape === 'tall', 'Archetype 3 (Tall 1:2 mark): classified as tall (ratio=' + res3.aspectRatio + ')');
  assert(api.getLogoShapeBadgeText(res3) === '세로 마크', 'Archetype 3 badge text = "세로 마크"');

  // Archetype 4: Colored dark opaque square emblem (#1E3932 fill + gold symbol)
  const w4 = 64, h4 = 64;
  const buf4 = makeBuffer(w4, h4, [30, 57, 50, 255]);
  fillRect(buf4, w4, 18, 18, 28, 28, [243, 231, 201, 255]);
  const res4 = api.processPartnerLogoPixels(buf4, w4, h4, true);
  assert(res4.hasOpaqueColorBg === true && res4.bgCleaned === false && res4.padColor === '#1E3932', 'Archetype 4 (Colored opaque seal): preserves colored background without damage (padColor=#1E3932)');
  assert(res4.pixels[3] === 255 && api.getLogoShapeBadgeText(res4).includes('컬러 씰'), 'Archetype 4: corner pixel remains opaque (alpha=255) & badge flags 컬러 씰');

  // [4] Surgery 3: AI 3-Shot Visual Diversity, Zero-Ghost Thumbnail & 25% Headroom (Frontend + GAS)
  logs.push('\n[4] Surgery 3: Zero-Ghost Thumbnail (RIGHT THIRD), 3-Shot Storytelling & 25% Headroom (Frontend + GAS)');
  ['empathy_story', 'authority_expert'].forEach(sk => {
    api.applyLandingPersuasionStyle(sk, { forceOverwrite: true, skipDomSync: true, silent: true, source: 'manual' });
    const pThumb = api.getDefaultSlotPrompt('thumb');
    const pSlot1 = api.getDefaultSlotPrompt(1);
    const pSlot2 = api.getDefaultSlotPrompt(3);
    const pSlot3 = api.getDefaultSlotPrompt(4);
    assert(pThumb.includes('RIGHT THIRD') && pThumb.includes('LEFT 45%') && pThumb.includes('ZERO second person') && pThumb.includes('ZERO face'), '[' + sk + '] Thumbnail enforces RIGHT THIRD single focal & ZERO second person on left 45%');
    assert(/toddler|wooden blocks|eye level/i.test(pSlot1), '[' + sk + '] Slot 1 Hero showcases child-development toddler/eye-level protagonist');
    assert(/over-the-shoulder|hands|wooden|checklist|picture book/i.test(pSlot2), '[' + sk + '] Slot 2 Solution switches to hands-on detail/tools close-up (breaks 3-peat adult portrait fatigue)');
    assert(pSlot3.includes('horizontal 16:9 wide-medium framing') && pSlot3.includes('25% headroom') && pSlot3.includes('NEVER crop the forehead or top of head'), '[' + sk + '] Slot 3 Trust enforces 25% headroom & NEVER crop forehead');
  });

  // GAS Backend_Proxy.gs enforceKoreanImagePrompt_() verification
  const gsBox = {};
  vm.createContext(gsBox);
  vm.runInContext(gsSrc, gsBox);
  const gsThumb = gsBox.enforceKoreanImagePrompt_('Korean specialist smiling in sunlit room', 'thumb');
  assert(gsThumb.includes('RIGHT THIRD') && gsThumb.includes('ZERO second person') && gsThumb.includes('25% headroom') && gsThumb.includes('NO white doctor lab coat'), 'Backend_Proxy.gs enforceKoreanImagePrompt_(..., "thumb") enforces RIGHT THIRD + ZERO second person + 25% headroom');
  const gsSlot3 = gsBox.enforceKoreanImagePrompt_('Korean female director portrait', 'slot3');
  assert(gsSlot3.includes('25% headroom') && gsSlot3.includes('NEVER crop the forehead or top of head'), 'Backend_Proxy.gs enforceKoreanImagePrompt_(..., "slot3") enforces 25% headroom guard');

  // [5] Surgery 4 & 5: 5-Band Luminance Rhythm, Pure White Benefit Card, Single Step Badge, 48px Bold SVG & Full-Bleed Ending
  logs.push('\n[5] Surgery 4 & 5: 5-Band Background Luminance Rhythm, Pure White Benefit Card, Zero Duplicate Step Numbering, 48px Bold SVG & Full-Bleed Ending');
  const tokGreen = api.applyBrandColorHarmony('#1E3932', { lock: true });
  assert(tokGreen.primary === '#1E3932' && tokGreen.painBg === '#F7F5EF' && tokGreen.trustBg === '#EDF3F0', '5-Band palette: Hero=#1E3932 -> Pain=#F7F5EF -> Solution=#FFFFFF -> Trust=#EDF3F0 -> Cue=#FFFFFF + Full-Bleed #1E3932');
  assert(cssVars['--brand-pain-bg'] === '#F7F5EF' && cssVars['--brand-trust-bg'] === '#EDF3F0', 'CSS variables --brand-pain-bg (#F7F5EF) & --brand-trust-bg (#EDF3F0) synced');

  for (const sk of api.LANDING_STYLE_KEYS) {
    api.applyLandingPersuasionStyle(sk, { forceOverwrite: true, skipDomSync: true, silent: true, source: 'manual' });
    const st = api.getState();
    const html = st.t2.blocks.map(b => api.blockHTML(b)).join('\n');

    // Dividers connect exact luminance bands (#1E3932 -> #F7F5EF -> #FFFFFF -> #EDF3F0 -> #FFFFFF -> #1E3932)
    assert(html.includes('data-bot-bg="#F7F5EF"') && html.includes('data-top-bg="#F7F5EF" data-bot-bg="#FFFFFF"') && html.includes('data-top-bg="#FFFFFF" data-bot-bg="#EDF3F0"') && html.includes('data-top-bg="#EDF3F0" data-bot-bg="#FFFFFF"') && html.includes('data-top-bg="#FFFFFF" data-bot-bg="#1E3932"'), '[' + sk + '] All 5 SVG dividers connect exact contrasting luminance bands (#1E3932->#F7F5EF->#FFFFFF->#EDF3F0->#FFFFFF->#1E3932)');

    // Block 4: zero muddy tone-tint, pure white + trust-benefit-card
    assert(!html.includes('tone-tint') && html.includes('trust-benefit-card'), '[' + sk + '] Block 4 eradicates muddy tone-tint & uses crisp white trust-benefit-card');

    // Block 3: numberless double-ring SVG timeline node + strictly ONE step badge per card (0 duplicate numbering)
    assert(!html.includes('sol-node-dot') && (html.match(/data-svg-icon="timelineRing"/g) || []).length === 3 && (html.match(/class="sol-num-typo"/g) || []).length === 3, '[' + sk + '] Block 3 renders 3 numberless double-ring SVG nodes + 1 single step badge per card (0 duplicate numbering)');

    // Block 2: key phrase highlight underline applied across all styles
    assert((html.match(/pain-key-hl/g) || []).length >= 3, '[' + sk + '] Block 2 highlights 1 key phrase per card with brand accent + cream underline');

    // Block 5: full-bleed ending + crisp #FFFFFF stroke-width="2.4" SVG icons on deep green capsules
    assert(html.includes('class="cue-top-wrap"') && html.includes('class="cue-fullbleed-cta"') && html.includes('stroke="#FFFFFF" stroke-width="2.4"'), '[' + sk + '] Block 5 renders deep green capsules with #FFFFFF bold 2.4px SVGs + edge-to-edge full-bleed CTA ending');
  }

  assert(canvasCss.includes('.hero-promise-ico{width:48px;height:48px') && canvasCss.includes('.trust-card-ico{width:48px;height:48px') && canvasCss.includes('.cue-row-ico{width:48px;height:48px'), 'Block 1, Block 4, and Block 5 all standardize crisp 48x48px SVG icon badges');
  assert(canvasCss.includes('.cue-row-left{display:inline-flex;align-items:center;gap:14px;padding:10px 26px 10px 12px;border-radius:99px;background:var(--brand);color:#FFFFFF'), 'Block 5 left labels upgraded to high-contrast deep green capsule + #FFFFFF 36px Bold text');
  assert(canvasCss.includes('.cue-fullbleed-cta{width:1000px;margin:0;'), 'Block 5 CTA fills full 1,000px width with 0px margin (full-bleed magazine ending)');

  console.log(logs.join('\n'));
  console.log('\n=== V5.0 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
}

run();
