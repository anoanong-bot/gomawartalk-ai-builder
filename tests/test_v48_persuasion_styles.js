/**
 * tests/test_v48_persuasion_styles.js
 * V4.8-Step2 「조종석(LandingBuilder.html) 4대 랜딩 설득 스타일 자동 분기 엔진」 통합 자동 검증 스위트:
 *  1) 파일 잠금 무결성: InterviewBot.html / engines/RagInterviewEngine.js / Proposal.html / Backend_Proxy.gs git diff 0바이트
 *  2) JSON meta.landing_style 자동 인식(4종) & 구버전 레거시 JSON 맥락 자동 추론(청라ABA 1그룹=공감형, 3그룹=권위형, 커머스=혜택형, 특강=이벤트형)
 *  3) 조종석 4대 설득 스타일 실시간 전환 시 500x280 썸네일 & 1,000px 1~5단 아이브로우·헤드라인·스텝프레임·CTA·수동문구보호 검증
 *  4) 4대 설득 스타일 × 한국인(Korean) 인물 이미지 프롬프트 자동 연출 분기 & V4.7 회귀 검증(메타라벨 0건 · 절단 0건 · 복붙 0건 · #1E3932 유지)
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
      toDataURL: () => 'data:image/jpeg;base64,V48MOCKART'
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
    `window.__V48 = {
      LANDING_STYLE_KEYS, LANDING_STYLE_META, normalizeLandingStyle, inferLandingStyleFromContext,
      buildShortThumbTitle, buildStylePersuasionBundle, applyLandingPersuasionStyle, renderPersuasionStyleBar,
      sanitizeAndDecomposeCampaignJson, smartCompleteCopy, isBrokenOrTruncatedText, stateFromData, toCampaignMaster, blockHTML, solListHTML,
      buildDomainSlotPrompt, getDefaultSlotPrompt, enforceKoreanVisualPrompt,
      applyBrandColorHarmony, applyThumbnailAutoFitTypography, renderBrand, renderT1, renderT2,
      buildImageModelWaterfall, discoverImageModelsDirect, callGeminiNativeImageDirect, callImagenPredictDirect, callGasImageProxy, generateLandingAiImage,
      setState: st => { S = st; }, getState: () => S
    };`
  );
  vm.createContext(sandbox);
  vm.runInContext(testCode, sandbox, { filename: 'LandingBuilder.v48.test.js' });
  return { api: sandbox.__V48, cssVars, els };
}

function makeCheongnaGroup1Json(explicitStyle) {
  const j = {
    meta: { schema_version: '2.0', brand_name: '청라ABA 아동발달연구소', industry_code: 'custom_ai' },
    partner_info: { owner_name: '원장', channel_name: '청라ABA 아동발달연구소', sub_industry: '아동발달·ABA센터', current_plan: 'PRO' },
    brand_assets: { primary_color: '#1E3932', secondary_color: '#F6F5F0' },
    answers: {
      1: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니 기다려보라는 말에 흔들리시나요? 18~36개월 영유아 발달관찰가이드" • 부제: 청라ABA 아동발달연구소 원장이 전하는 우리 아이 발달 골든타임 체크법 • 핵심 혜택: 호명 반응·눈맞춤·가리키기 체크리스트 + Social ABCs 가정 놀이 코칭 + EIBI/IEP 안내',
      3: '[첫 알림톡 (신청 즉시 자동 발송)] (신청 확인 및 영유아 발달관찰가이드 PDF 링크 즉시 발송)'
    },
    tab1_basic_settings: {
      channel_name: '청라ABA 아동발달연구소',
      title_30chars: '[신청] [신청페이지 핵심 구성] • 헤드라인: "아빠',
      description: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니..." • 부제: 청라ABA 아동발달연구소 원장이 전하',
      thumbnail_500x280: {
        badge: '[신청페이지 핵심 구성] •',
        headline: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니',
        subtext: '카카오로 1초 신청 · [첫 알림톡 (신청 즉시 자동 발송)] ('
      }
    },
    tab2_landing_content: {
      output_mode: 'FULL',
      blocks_1000px: [
        { step: 1, type: 'HERO', tag: '[신청페이지 핵심 구성]', title: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니 기다리보라는', subtitle: '카카오로 1초 신청하면 [첫 알림톡]을(를) 바로 보내드려요' },
        { step: 2, type: 'PAIN_POINT', title: '혹시 이런 고민이 있으신가요?', items: ['[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니...'], bottom_quote: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니...' },
        { step: 3, type: 'SOLUTION', title: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니... 이렇게 도와드려요', points: ['1편. [첫 알림톡]'] },
        { step: 4, type: 'TRUST_PROOF', title: '믿고 신청하셔도 좋은 이유', stat_highlight: '신청자 한 분 한 분께 꼼꼼히 안내합니다', rec1_body: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니...', rec2_body: '[첫 알림톡] (' },
        { step: 5, type: 'BOTTOM_CUE', sum_benefit: '[첫 알림톡]', sum_timing: '[첫 알림톡]', arrow_text: '아래 보라색 [신청하기] 버튼을 눌러 지금 바로 신청하세요' }
      ]
    }
  };
  if (explicitStyle) j.meta.landing_style = explicitStyle;
  return j;
}

function makeCheongnaGroup3Json(explicitStyle) {
  const j = {
    meta: { schema_version: '2.0', brand_name: '청라ABA 아동발달연구소', industry_code: 'custom_ai' },
    partner_info: { owner_name: '원장', channel_name: '청라ABA 아동발달연구소', sub_industry: '아동발달·ABA센터', current_plan: 'PRO' },
    brand_assets: { primary_color: '#1E3932', secondary_color: '#F6F5F0' },
    answers: {
      1: '타 기관에서 6개월 넘게 치료 중인데 기대만큼 변화가 더뎌 전원을 고민 중인 3그룹 부모님께 데이터 기반 정밀 평가와 수퍼비전 체계 안내',
      3: '타 기관 치료 점검 체크리스트 및 1:1 정밀 평가 사전 안내'
    },
    tab1_basic_settings: {
      channel_name: '청라ABA 아동발달연구소',
      title_30chars: '청라ABA 정밀 평가 안내',
      description: '타 기관 치료 중 변화가 더딜 때 반드시 점검해야 할 임상 기준과 데이터 기반 수퍼비전 체계를 안내합니다.',
      thumbnail_500x280: {
        badge: '청라ABA · 전문 진단',
        headline: '타 기관 치료 중 변화가 더디다면,\n지금 임상 기준부터 점검하세요',
        subtext: '데이터 기반 정밀 평가 · 1:1 전문 상담'
      }
    },
    tab2_landing_content: {
      output_mode: 'FULL',
      blocks_1000px: [
        { step: 1, type: 'HERO', tag: '임상 근거 안내', title: '타 기관 치료 중 변화가 더디다면,\n지금 임상 기준부터 점검하세요', subtitle: '청라ABA 아동발달연구소의 데이터 기반 정밀 평가와 수퍼비전 기준으로 확실한 변화의 방향을 진단합니다.' },
        { step: 2, type: 'PAIN_POINT', title: '혹시 이런 고민이 있으신가요?', items: ['수개월째 치료를 받고 있지만 뚜렷한 변화가 보이지 않는 상황'], bottom_quote: '기준을 점검하세요.' },
        { step: 3, type: 'SOLUTION', title: '이렇게 도와드려요', points: ['정밀 평가·분석', '데이터 기반 맞춤 설계', '체계적 기록·수퍼비전'] },
        { step: 4, type: 'TRUST_PROOF', title: '믿고 신청하셔도 좋은 이유', stat_highlight: '임상 데이터 기반 수퍼비전 체계' },
        { step: 5, type: 'BOTTOM_CUE', arrow_text: '아래 [신청하기] 버튼을 눌러 신청하세요' }
      ]
    }
  };
  if (explicitStyle) j.meta.landing_style = explicitStyle;
  return j;
}

async function run() {
  const lbHtml = readUtf8('LandingBuilder.html');
  const gsSrc = readUtf8('Backend_Proxy.gs');
  logs.push('=== V4.8.1 LandingBuilder Dual-Protocol Image Routing, Bold Meta Thumbnail & Visual-First Layout Verification ===');

  // [1] Static Integrity, Cache ?v=4.9.0 & Strict File Lock
  logs.push('\n[1] Static Integrity, ?v=5.0.0 Cache Bust & Strict File Lock');
  assert(lbHtml.includes('engines/ImageCapturer.js?v=5.0.0'), 'LandingBuilder.html cache-busts ImageCapturer.js?v=5.0.0');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=5.0.0'), 'LandingBuilder.html cache-busts RagInterviewEngine.js?v=5.0.0');
  assert(lbHtml.includes('id="persuasion-style-bar"'), 'Top 4-style persuasion switcher bar (#persuasion-style-bar) mounted');
  assert(['empathy_story', 'authority_expert', 'benefit_commerce', 'event_recruit'].every(k => lbHtml.includes('data-landing-style="' + k + '"')), 'All 4 persuasion style buttons present in top bar');
  assert(lbHtml.includes('id="btn-psb-preserve"') && lbHtml.includes('id="btn-psb-reassemble"') && lbHtml.includes('id="f-thumb-head"'), 'Custom-edit preserve toggle, force reassemble button & thumbnail big-title editor mounted');
  assert(gsSrc.indexOf('`') === -1, 'Backend_Proxy.gs maintains 0 backticks');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(lbHtml + gsSrc), '0 legacy text Gemini 1.5/2.0/2.5 references');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(lbHtml + gsSrc), '0 banned newsletter words');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(lbHtml), '0 banned honoree words');

  // V4.8.1 Thumbnail clean markup check: NO bottom badge bar (STORY/EXPERT/BENEFIT/EVENT/OFFICIAL) & NO top-left small badge inside #thumb
  const thumbBlock = lbHtml.match(/<div id="thumb">([\s\S]*?)<\/div>\s*<\/div>\s*<div class="hint"/);
  assert(!!thumbBlock, '#thumb HTML block extracted cleanly');
  const thumbInner = thumbBlock ? thumbBlock[1] : '';
  assert(!/t-foot|t-style-dot|t-sub|t-badge-wrap|STORY|EXPERT|BENEFIT|EVENT|OFFICIAL/.test(thumbInner), '500x280 #thumb has 0 bottom badge bars (STORY/EXPERT/BENEFIT/EVENT/OFFICIAL) and 0 top-left small capsule badges');

  const lbInline = lbHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert(!!lbInline, 'LandingBuilder.html inline script extracted');
  new vm.Script(lbInline[1], { filename: 'LandingBuilder.html' });
  new vm.Script(gsSrc, { filename: 'Backend_Proxy.gs' });
  assert(true, 'LandingBuilder.html & Backend_Proxy.gs compile cleanly in V8');

  const gitExe = findGitExe();
  assert(!!gitExe, 'Git binary located for strict file-lock verification');
  if (gitExe) {
    ['InterviewBot.html', 'engines/RagInterviewEngine.js', 'Proposal.html'].forEach(f => {
      const diff = execFileSync(gitExe, ['diff', '--', f], { cwd: ROOT, encoding: 'utf8' });
      assert(diff.length === 0, 'FILE LOCK: ' + f + ' git diff is 0 bytes');
    });
  }

  // [2] JSON meta.landing_style Auto-Recognition & Legacy Context Inference
  logs.push('\n[2] meta.landing_style Auto-Recognition & Legacy JSON Context Auto-Inference');
  const { api, cssVars, els } = bootLandingBuilderSandbox(lbHtml);

  ['empathy_story', 'authority_expert', 'benefit_commerce', 'event_recruit'].forEach(stKey => {
    const loaded = api.stateFromData(makeCheongnaGroup1Json(stKey), null);
    assert(loaded.meta.landing_style === stKey && loaded.meta.landing_style_source === 'json', 'JSON meta.landing_style="' + stKey + '" auto-recognized (source=json)');
  });

  const inferredG1 = api.stateFromData(makeCheongnaGroup1Json(null), null);
  assert(inferredG1.meta.landing_style === 'empathy_story' && inferredG1.meta.landing_style_source === 'inferred', 'Legacy Cheongna ABA 1그룹 (no meta.landing_style) auto-infers empathy_story');

  const inferredG3 = api.stateFromData(makeCheongnaGroup3Json(null), null);
  assert(inferredG3.meta.landing_style === 'authority_expert' && inferredG3.meta.landing_style_source === 'inferred', 'Legacy Cheongna ABA 3그룹 (타 기관 전원/수퍼비전) auto-infers authority_expert');

  const inferredCommerce = api.inferLandingStyleFromContext({ industry_code: 'commerce' }, '산지직송 프리미엄 과일 세트 선착순 할인 쿠폰 및 신청 고객 전용 특전 패키지');
  assert(inferredCommerce === 'benefit_commerce', 'Commerce/discount/offer context auto-infers benefit_commerce');

  const inferredEvent = api.inferLandingStyleFromContext({ industry_code: 'online_edu' }, '학부모 특별 세미나 선착순 모집 · 오프라인 설명회 사전 신청 및 커리큘럼 안내');
  assert(inferredEvent === 'event_recruit', 'Seminar/recruitment context auto-infers event_recruit');

  // [3] 4 Persuasion Styles Distinct 5-Block Architecture & Thumbnail Differentiation
  logs.push('\n[3] 4 Persuasion Styles Distinct 1~5 Architecture, Eyebrows, Step Markers, CTAs & V4.7 Regression Guard');
  const baseState = api.stateFromData(makeCheongnaGroup1Json('empathy_story'), null);
  api.setState(baseState);
  api.applyBrandColorHarmony('#1E3932', { lock: true });

  const snapshots = {};
  for (const stKey of api.LANDING_STYLE_KEYS) {
    api.applyLandingPersuasionStyle(stKey, { forceOverwrite: true, skipDomSync: true, silent: true, source: 'manual' });
    const st = api.getState();
    const htmlBlocks = st.t2.blocks.map(b => api.blockHTML(b)).join('\n');
    const b1 = st.t2.blocks[0], b2 = st.t2.blocks[1], b3 = st.t2.blocks[2], b4 = st.t2.blocks[3], b5 = st.t2.blocks[4];
    snapshots[stKey] = {
      thumbTitle: st.t1.headline,
      thumbFontPx: parseFloat((els['#t-head'] && els['#t-head'].style && els['#t-head'].style.fontSize) || '0'),
      b1Title: b1.title,
      b2Eyebrow: b2.eyebrow,
      b2Title: b2.title,
      b3Title: b3.title,
      b4Eyebrow: b4.eyebrow,
      b5Arrow: b5.arrow_text,
      html: htmlBlocks,
      prompts: {
        thumb: api.getDefaultSlotPrompt('thumb'),
        slot1: api.getDefaultSlotPrompt(1),
        slot2: api.getDefaultSlotPrompt(3),
        slot3: api.getDefaultSlotPrompt(4)
      }
    };

    // V4.7 + V4.8.1 Regression Guard on every single style!
    const allFields = [
      st.t1.title, st.t1.desc, st.t1.headline,
      b1.tag, b1.title, b1.subtitle, b1.spec_1, b1.spec_2, b1.spec_3,
      b2.eyebrow, b2.title, ...(b2.items || []), b2.bottom_quote,
      b3.eyebrow, b3.title, ...(b3.points || []),
      b4.eyebrow, b4.title, b4.stat_highlight, b4.rec1_title, b4.rec1_body, b4.rec2_title, b4.rec2_body,
      b5.eyebrow, b5.sum_method, b5.sum_benefit, b5.sum_timing, b5.notice, b5.arrow_text
    ];
    const joined = allFields.join('\n');
    const h1Core = b1.title.replace(/\s+/g, '').slice(0, 12);

    assert(!/\[신청페이지|\[신청질문|\[첫\s*알림톡|\[며칠뒤\s*자동|헤드라인:|•\s*부제:/.test(joined), '[' + stKey + '] 0 internal meta labels');
    assert(!/\uBCF4\uB77C\uC0C9/.test(joined), '[' + stKey + '] 0 hardcoded 보라색');
    assert(allFields.every(f => ((String(f).match(/\(/g) || []).length === (String(f).match(/\)/g) || []).length)), '[' + stKey + '] 0 unbalanced parentheses');
    assert(allFields.every(f => ((String(f).match(/"/g) || []).length % 2 === 0)), '[' + stKey + '] 0 unbalanced quotes');
    assert(Array.from(st.t1.title).length <= 30, '[' + stKey + '] Title <= 30 chars: ' + st.t1.title);
    assert(Array.from(st.t1.headline.replace(/\n/g, '')).length <= 28 && !api.isBrokenOrTruncatedText(st.t1.headline), '[' + stKey + '] 500x280 thumb big title <= 28 chars & complete: ' + st.t1.headline.replace(/\n/g, ' / '));
    assert(b2.items.length === 3 && new Set(b2.items).size === 3 && !b2.items.some(it => it.replace(/\s+/g, '').includes(h1Core)), '[' + stKey + '] Block 2 has 3 distinct items & does not copy-paste Block 1 headline');
    assert(!b3.title.replace(/\s+/g, '').includes(h1Core), '[' + stKey + '] Block 3 title does not repeat Block 1 headline');
    assert(st.brand.primary === '#1E3932' && cssVars['--brand'] === '#1E3932', '[' + stKey + '] Preserves #1E3932 deep green brand color');
    // V4.9 1-Column Editorial Layout Structure Assertions (replaces narrow multi-column boxes)
    assert(!htmlBlocks.includes('hero-value-grid') && htmlBlocks.includes('hero-overlap-card') && (htmlBlocks.match(/class="hero-promise-row"/g) || []).length === 3, '[' + stKey + '] Block 1 renders 1-column hero-overlap-card with 3 promise rows');
    assert(!htmlBlocks.includes('sec-lead') && htmlBlocks.includes('pain-bubble-list'), '[' + stKey + '] Block 2 removes verbose sec-lead & renders pain-bubble-list');
    assert(htmlBlocks.includes('sol-step-list') && htmlBlocks.includes('sol-timeline-spine') && htmlBlocks.includes('sol-item-head') && htmlBlocks.includes('sol-item-sub'), '[' + stKey + '] Block 3 renders vertical-timeline 3-step solution cards (head + 1-line sub)');
    assert(!htmlBlocks.includes('trust-2col-grid') && htmlBlocks.includes('trust-1col-stack'), '[' + stKey + '] Block 4 renders 1-column tone-contrast trust-1col-stack');
    assert(!htmlBlocks.includes('cue-summary-table') && !htmlBlocks.includes('cue-3col-grid') && htmlBlocks.includes('cue-1col-list') && (htmlBlocks.match(/class="cue-list-row"/g) || []).length === 3, '[' + stKey + '] Block 5 renders 1-column 3-row cue-1col-list + poster CTA banner');
    // Zero identical sentence duplication across blocks
    const crossCheckList = [b1.title, b1.subtitle, ...b2.items, b2.bottom_quote, b3.title, b4.stat_highlight, b4.rec1_body, b4.rec2_body].map(x => String(x || '').replace(/\s+/g, ''));
    assert(new Set(crossCheckList).size === crossCheckList.length, '[' + stKey + '] 0 identical sentence duplications across Blocks 1~4');
  }

  // Style-specific structural assertions
  assert(snapshots.empathy_story.b2Eyebrow.includes('혼자 고민하지 마세요') && snapshots.empathy_story.b2Title.includes('혹시 이런 마음으로'), 'empathy_story: Block 2 eyebrow & title match empathy architecture');
  assert(snapshots.empathy_story.b3Title.includes('기다리는 시간 동안 바로 시작하는 핵심 가이드') && snapshots.empathy_story.html.includes('>01<'), 'empathy_story: Block 3 uses 01~03 guide format');
  assert(snapshots.empathy_story.b4Eyebrow.includes('진심을 담은 동행') && snapshots.empathy_story.b5Arrow.includes('무료 가이드를 편하게 받아보세요'), 'empathy_story: Block 4 sincerity & Block 5 gentle CTA');

  assert(snapshots.authority_expert.b2Eyebrow.includes('왜 기대만큼 변화가 더뎠을까요'), 'authority_expert: Block 2 diagnostic eyebrow matches');
  assert(snapshots.authority_expert.b3Title.includes('결과를 만드는 체계적인 3단계 전문 시스템') && snapshots.authority_expert.html.includes('>STEP 01<') && snapshots.authority_expert.html.includes('정밀 평가·분석'), 'authority_expert: Block 3 uses STEP 01~03 professional system framing');
  assert(snapshots.authority_expert.b4Eyebrow.includes('검증된 임상 원칙과 전문성') && snapshots.authority_expert.b5Arrow.replace(/\n/g, ' ').includes('1:1 전문 상담 및 가이드를 신청하세요'), 'authority_expert: Block 4 clinical principle & Block 5 expert reservation CTA');

  assert(snapshots.benefit_commerce.b2Eyebrow.includes('선택하기 전 꼭 비교해보세요') && snapshots.benefit_commerce.b3Title.includes('만족도를 높이는 3가지 핵심 구성'), 'benefit_commerce: Block 2 comparison & Block 3 value pillars');
  assert(snapshots.benefit_commerce.b4Eyebrow.includes('신청 고객 전용 특별 혜택 안내') && snapshots.benefit_commerce.b5Arrow.replace(/\n/g, ' ').includes('전용 혜택을 지금 받아보세요'), 'benefit_commerce: Block 4 exclusive perks & Block 5 energetic benefit CTA');

  assert(snapshots.event_recruit.b2Eyebrow.includes('이번 모집, 이런 분은 꼭 참여하세요') && snapshots.event_recruit.b3Title.includes('알차게 준비한 핵심 프로그램 순서') && snapshots.event_recruit.html.includes('>PART 01<'), 'event_recruit: Block 2 target criteria & Block 3 PART 01~03 curriculum');
  assert(snapshots.event_recruit.b4Eyebrow.includes('주최 소개 및 사전 신청자 특전') && snapshots.event_recruit.b5Arrow.includes('마감 전 자리를 신청하세요'), 'event_recruit: Block 4 organizer/perks & Block 5 deadline CTA');

  // Ensure all 4 styles have strictly unique thumbTitle, b2Eyebrow, b3Title, b4Eyebrow, b5Arrow & big thumb font >= 34px
  assert(new Set(api.LANDING_STYLE_KEYS.map(k => snapshots[k].thumbTitle)).size === 4, 'All 4 styles have unique short 2-line thumbnail big titles');
  assert(api.LANDING_STYLE_KEYS.every(k => snapshots[k].thumbFontPx >= 34), 'All 4 styles render thumbnail big title with fontSize >= 34px');
  assert(new Set(api.LANDING_STYLE_KEYS.map(k => snapshots[k].b2Eyebrow)).size === 4, 'All 4 styles have unique Block 2 eyebrows');
  assert(new Set(api.LANDING_STYLE_KEYS.map(k => snapshots[k].b3Title)).size === 4, 'All 4 styles have unique Block 3 titles');
  assert(new Set(api.LANDING_STYLE_KEYS.map(k => snapshots[k].b4Eyebrow)).size === 4, 'All 4 styles have unique Block 4 eyebrows');
  assert(new Set(api.LANDING_STYLE_KEYS.map(k => snapshots[k].b5Arrow)).size === 4, 'All 4 styles have unique Block 5 CTA lines');

  // [4] Manual Custom-Edit Preservation & Force Reassemble
  logs.push('\n[4] Manual Custom-Edit Preservation & Force Reset Protection');
  api.applyLandingPersuasionStyle('empathy_story', { forceOverwrite: true, skipDomSync: true, silent: true });
  const stCustom = api.getState();
  stCustom.t2.blocks[0].title = '운영자가 직접 입력한 커스텀 헤드라인';
  stCustom.customEditedFields.b1_title = true;
  stCustom.preserveCustomOnStyleSwitch = true;

  const resPreserved = api.applyLandingPersuasionStyle('authority_expert', { skipDomSync: true, silent: true });
  assert(resPreserved.preservedCount === 1 && api.getState().t2.blocks[0].title === '운영자가 직접 입력한 커스텀 헤드라인', 'Manual custom-edited field is preserved during style switch when preserve ON');
  assert(api.getState().t2.blocks[1].eyebrow.includes('왜 기대만큼 변화가 더뎠을까요'), 'Non-edited sections still re-assemble cleanly into authority_expert architecture');

  api.applyLandingPersuasionStyle('authority_expert', { forceOverwrite: true, skipDomSync: true, silent: true });
  assert(api.getState().t2.blocks[0].title !== '운영자가 직접 입력한 커스텀 헤드라인' && Object.keys(api.getState().customEditedFields).length === 0, 'Force reassemble cleanly resets custom edits to style architecture copy');

  // [5] 4 Styles × Mandatory Korean Person Visual Prompt Routing
  logs.push('\n[5] 4 Persuasion Styles × Mandatory Korean Person Visual Prompt Routing');
  api.LANDING_STYLE_KEYS.forEach(stKey => {
    const p = snapshots[stKey].prompts;
    ['thumb', 'slot1', 'slot2', 'slot3'].forEach(slotName => {
      const pr = p[slotName];
      assert(/authentic Korean people/i.test(pr) && /NO Western\/Caucasian/i.test(pr) && /NO cold corporate conference rooms/i.test(pr) && /NO text/i.test(pr), '[' + stKey + '][' + slotName + '] enforces authentic Korean people & excludes Western/office/text');
    });
    assert(p.slot1 !== p.slot2 && p.slot2 !== p.slot3 && p.slot1 !== p.slot3, '[' + stKey + '] All 3 landing slots are differentiated');
  });
  assert(/living room|playroom|wooden blocks|eye level/i.test(snapshots.empathy_story.prompts.slot1), 'empathy_story visual prompt depicts sunlit Korean home/playroom warm eye-level bonding');
  assert(/research institute|consultation room|observation chart|specialist/i.test(snapshots.authority_expert.prompts.slot1), 'authority_expert visual prompt depicts tidy Korean specialist consultation room + observation chart');
  assert(/lifestyle|curated|play activity|package|benefit/i.test(snapshots.benefit_commerce.prompts.slot1), 'benefit_commerce visual prompt depicts stylish Korean lifestyle customer satisfaction');
  assert(/seminar|briefing|class studio|attendees|parents/i.test(snapshots.event_recruit.prompts.slot1), 'event_recruit visual prompt depicts small-group Korean seminar/class briefing');
  assert(new Set(api.LANDING_STYLE_KEYS.map(k => snapshots[k].prompts.slot1)).size === 4, 'All 4 styles route to 4 distinct Korean visual mood prompts');

  // Serialization round-trip check
  const exported = api.toCampaignMaster();
  assert(exported.meta.landing_style === 'authority_expert', 'toCampaignMaster() preserves active meta.landing_style');

  // [6] V4.8.1 Surgery 2: Mid-Word Truncation Eradication ('원장의 즉', 'Social A')
  logs.push('\n[6] V4.8.1 Surgery 2: Mid-Word Truncation Eradication ("원장의 즉", "Social A")');
  const brokenHero = '"기다리면 트인다"는 위로 속 혼자 불안한 부모를 위한 민건홍 원장의 즉';
  const brokenPain = '조기 소통 단서 점검 요령 · 영유아 부모님 · 기다릴 동안 집에서 하는 Social A';
  assert(api.isBrokenOrTruncatedText(brokenHero) === true, 'Detects truncated Korean word ending ("원장의 즉")');
  assert(api.isBrokenOrTruncatedText(brokenPain) === true, 'Detects truncated English phrase ("Social A")');
  const repairedPain = api.smartCompleteCopy(brokenPain, 26, { fallback: '일상 속 소통 단서 점검' });
  assert(!/Social A$/.test(repairedPain) && !api.isBrokenOrTruncatedText(repairedPain), 'smartCompleteCopy repairs broken tail clause without mid-word slice: ' + repairedPain);
  const brokenJson = makeCheongnaGroup1Json(null);
  brokenJson.tab1_basic_settings.thumbnail_500x280.headline = brokenHero;
  brokenJson.tab2_landing_content.blocks_1000px[0].title = brokenHero;
  brokenJson.tab2_landing_content.blocks_1000px[1].items = [brokenPain, '병원 대기만 수개월째예요', '집에서 어떻게 놀아줄까요?'];
  const repairedState = api.stateFromData(brokenJson, null);
  const repairedAll = [repairedState.t1.headline, repairedState.t2.blocks[0].title, ...repairedState.t2.blocks[1].items].join('\n');
  assert(!repairedAll.includes('원장의 즉') && !repairedAll.includes('Social A'), 'stateFromData completely eradicates "원장의 즉" and "Social A" truncations');

  // [7] V4.8.1 Surgery 1: Dual-Protocol AI Image Engine (LandingBuilder.html + Backend_Proxy.gs)
  logs.push('\n[7] V4.8.1 Surgery 1: Dual-Protocol AI Image Routing (:generateContent + :predict + GAS Proxy)');

  // 7-1. LandingBuilder: v1beta/models has generateContent-only Gemini image model (also verifies 400 modality retry)
  let mod400RetryCount = 0;
  let capturedPromptA = '';
  const mockFetchGeminiOnly = async (url, init) => {
    if (url.includes('/v1beta/models?key=')) {
      return {
        ok: true, status: 200,
        json: async () => ({
          models: [{ name: 'models/gemini-2.5-flash-image', supportedGenerationMethods: ['generateContent'] }]
        })
      };
    }
    if (url.includes('gemini-2.5-flash-image:generateContent')) {
      const body = JSON.parse(init.body);
      capturedPromptA = body.contents[0].parts[0].text;
      if (body.generationConfig.responseModalities.length === 2) {
        mod400RetryCount++;
        return { ok: false, status: 400, json: async () => ({ error: { message: 'Only IMAGE modality supported' } }) };
      }
      return {
        ok: true, status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'R0VNSU5JSU1B' } }] } }]
        })
      };
    }
    return { ok: false, status: 404, json: async () => ({ error: { message: 'Not found' } }) };
  };
  const resGem = await api.generateLandingAiImage('아이와 블록 놀이하는 엄마', {
    apiKey: 'TEST_KEY_123', proxyUrl: '', skipNormalize: true, fetchFn: mockFetchGeminiOnly
  });
  assert(resGem.dataUrl === 'data:image/png;base64,R0VNSU5JSU1B' && resGem.protocol === 'generateContent' && mod400RetryCount === 1, 'Client direct: generateContent-only Gemini model extracts inlineData & retries ["IMAGE"] on HTTP 400');
  assert(/authentic Korean people/i.test(capturedPromptA) && /NO Western\/Caucasian/i.test(capturedPromptA), 'Client direct: enforces Korean person visual prompt guard before generateContent');

  // 7-2. LandingBuilder: v1beta/models has predict-only Imagen model
  const mockFetchImagenOnly = async (url) => {
    if (url.includes('/v1beta/models?key=')) {
      return {
        ok: true, status: 200,
        json: async () => ({
          models: [{ name: 'models/imagen-4.0-fast-generate-001', supportedGenerationMethods: ['predict'] }]
        })
      };
    }
    if (url.includes('imagen-4.0-fast-generate-001:predict')) {
      return {
        ok: true, status: 200,
        json: async () => ({
          predictions: [{ mimeType: 'image/jpeg', bytesBase64Encoded: 'SU1BR0VOUFJFRElDVA==' }]
        })
      };
    }
    return { ok: false, status: 404, json: async () => ({ error: { message: 'Not found' } }) };
  };
  const resImg = await api.generateLandingAiImage('Warm consultation room', {
    apiKey: 'TEST_KEY_123', proxyUrl: '', skipNormalize: true, fetchFn: mockFetchImagenOnly
  });
  assert(resImg.dataUrl === 'data:image/jpeg;base64,SU1BR0VOUFJFRElDVA==' && resImg.protocol === 'predict', 'Client direct: predict-only Imagen model extracts bytesBase64Encoded');

  // 7-3. LandingBuilder: Empty client API key delegates immediately to GAS Proxy
  let proxyCallBody = null;
  const mockFetchProxyOnly = async (url, init) => {
    if (url === 'https://script.google.com/macros/s/MOCK/exec') {
      proxyCallBody = JSON.parse(init.body);
      return {
        ok: true, status: 200,
        json: async () => ({ ok: true, dataUrl: 'data:image/png;base64,UFJPWFlJTUc=', engine: 'models/gemini-2.5-flash-image', protocol: 'generateContent' })
      };
    }
    throw new Error('Should not call direct Google API when apiKey is empty');
  };
  const resProxy = await api.generateLandingAiImage('발달 관찰 놀이', {
    apiKey: '', proxyUrl: 'https://script.google.com/macros/s/MOCK/exec', skipNormalize: true, fetchFn: mockFetchProxyOnly
  });
  assert(resProxy.via === 'gas_proxy' && resProxy.dataUrl === 'data:image/png;base64,UFJPWFlJTUc=' && proxyCallBody && proxyCallBody.action === 'generate_image', 'Empty client API key immediately delegates to GAS proxy (action=generate_image)');

  // 7-4. LandingBuilder: Direct API fails (403/CORS) -> automatic 2nd-tier fallback to GAS Proxy
  const mockFetchDirectFailThenProxy = async (url, init) => {
    if (url.includes('generativelanguage.googleapis.com')) {
      return { ok: false, status: 403, json: async () => ({ error: { message: 'API key restricted' } }) };
    }
    if (url === 'https://script.google.com/macros/s/MOCK/exec') {
      return { ok: true, status: 200, json: async () => ({ ok: true, dataUrl: 'data:image/png;base64,RkFMTEJBQ0s=', engine: 'models/imagen-3.0-generate-002', protocol: 'predict' }) };
    }
    return { ok: false, status: 500, json: async () => ({}) };
  };
  const resFb = await api.generateLandingAiImage('놀이 코칭', {
    apiKey: 'RESTRICTED_KEY', proxyUrl: 'https://script.google.com/macros/s/MOCK/exec', skipNormalize: true, fetchFn: mockFetchDirectFailThenProxy
  });
  assert(resFb.via === 'gas_proxy_fallback' && resFb.dataUrl === 'data:image/png;base64,RkFMTEJBQ0s=', 'Direct API 403/CORS failure automatically falls back to GAS proxy');

  // 7-5. Backend_Proxy.gs handleGenerateImageProxy_ dual-protocol verification (generateContent + predict)
  function runGasImageTest(mockUrlFetch) {
    const props = { GEMINI_API_KEY: 'GAS_KEY_TEST' };
    const gsBox = {
      PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || '', setProperty: (k, v) => { props[k] = String(v); } }) },
      Utilities: { formatDate: () => '2026-12-04' },
      Logger: { log: () => {} },
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
      CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
      SpreadsheetApp: { getActiveSpreadsheet: () => null },
      ContentService: { createTextOutput: s => ({ setMimeType: () => s }), MimeType: { JSON: 'JSON' } },
      UrlFetchApp: { fetch: mockUrlFetch }
    };
    vm.createContext(gsBox);
    vm.runInContext(gsSrc, gsBox);
    return gsBox.handleGenerateImageProxy_({ prompt: 'Playroom scene', aspectRatio: '4:3' });
  }
  const gasResGem = runGasImageTest((url) => {
    if (url.includes('/v1beta/models?key=')) {
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash-image', supportedGenerationMethods: ['generateContent'] }] }) };
    }
    if (url.includes('gemini-2.5-flash-image:generateContent')) {
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ inline_data: { mime_type: 'image/png', data: 'R0FTR0VN' } }] } }] }) };
    }
    return { getResponseCode: () => 404, getContentText: () => '{}' };
  });
  assert(gasResGem.ok === true && gasResGem.protocol === 'generateContent' && gasResGem.dataUrl === 'data:image/png;base64,R0FTR0VN', 'Backend_Proxy.gs handleGenerateImageProxy_ supports Gemini :generateContent (inline_data)');

  const gasResImg = runGasImageTest((url) => {
    if (url.includes('/v1beta/models?key=')) {
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ models: [{ name: 'models/imagen-4.0-fast-generate-001', supportedGenerationMethods: ['predict'] }] }) };
    }
    if (url.includes('imagen-4.0-fast-generate-001:predict')) {
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ predictions: [{ bytesBase64Encoded: 'R0FTSU1BR0VO', mimeType: 'image/png' }] }) };
    }
    return { getResponseCode: () => 404, getContentText: () => '{}' };
  });
  assert(gasResImg.ok === true && gasResImg.protocol === 'predict' && gasResImg.dataUrl === 'data:image/png;base64,R0FTSU1BR0VO', 'Backend_Proxy.gs handleGenerateImageProxy_ supports Imagen :predict (bytesBase64Encoded)');

  console.log(logs.join('\n'));
  console.log('\n=== V4.8.1 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
