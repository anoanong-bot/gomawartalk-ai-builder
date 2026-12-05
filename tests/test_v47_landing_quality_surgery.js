/**
 * tests/test_v47_landing_quality_surgery.js
 * V4.7 「랜딩 페이지 3대 대수술」 통합 자동 검증 스위트:
 *  1) 수술 1: 내부 메타 라벨 전수 박멸 · 어절/괄호 절단 0건 · 1~5단 헤드라인 복붙 0건 (청라ABA 1그룹 오염 JSON 실전 테스트)
 *  2) 수술 2: 오피스 노트북/회의실 스톡 URL 전면 퇴출 · AI 이미지 '무조건 한국인(Korean)' 강제 가드 (프론트 + Backend_Proxy.gs) · 3슬롯 차별화
 *  3) 수술 3: 브랜드 컬러 HEX 직접 입력(#1E3932 / 1e3932) 정규화 · 로고 업로드 시 커스텀 컬러 고정 보호 · 딥 그린 팔레트 대비 조화
 *  4) 파일 잠금 무결성: InterviewBot.html & Proposal.html git diff 0바이트 · Backend_Proxy.gs 백틱 0건 · 캐시 ?v=4.7.0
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

function extractLandingBuilderFunctions(lbHtml) {
  const m = lbHtml.match(/<script>\s*\(function \(\) \{([\s\S]*?)\}\)\(\);\s*<\/script>/);
  if (!m) throw new Error('LandingBuilder inline script not found');
  const scriptBody = m[1];

  // Minimal DOM/browser sandbox to execute LandingBuilder pure functions cleanly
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
      toDataURL: () => 'data:image/jpeg;base64,V47MOCKARTWORK'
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

  // Replace auto-init tail so we can inspect exported helper functions safely
  const testCode = scriptBody.replace(
    /if \(document\.readyState === 'loading'\) document\.addEventListener\('DOMContentLoaded', init\); else init\(\);/,
    `window.__V47 = {
      normalizeHexColor, computeRelativeLuminance, deriveHarmoniousTint, computeBrandHarmonyTokens, applyBrandColorHarmony,
      stripInternalMetaLabels, isBrokenOrTruncatedText, smartCompleteCopy, detectLandingDomain, sanitizeAndDecomposeCampaignJson,
      enforceKoreanVisualPrompt, buildDomainSlotPrompt, generateWarmEditorialVisualDataUrl, translateKoreanSceneHintsLocally,
      TOPIC_KEYWORD_STOCKS, BANNED_OFFICE_STOCK_IDS, stateFromData, getDefaultSlotPrompt, getSlotVisualSrc, renderBrand,
      setState: st => { S = st; }, getState: () => S
    };`
  );
  vm.createContext(sandbox);
  vm.runInContext(testCode, sandbox, { filename: 'LandingBuilder.v47.test.js' });
  return { api: sandbox.__V47, cssVars, els };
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

async function run() {
  const lbHtml = readUtf8('LandingBuilder.html');
  const gsSrc = readUtf8('Backend_Proxy.gs');
  const botHtml = readUtf8('InterviewBot.html');
  const propHtml = readUtf8('Proposal.html');

  logs.push('=== V4.7 LandingBuilder 3-Surgery Quality Verification ===');

  // [1] Static Integrity, Cache Bust ?v=4.7.0, File Lock & Forbidden Words
  logs.push('\n[1] Static Integrity, File Lock & Zero Forbidden Terms');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=5.0.0'), 'LandingBuilder.html cache-busts RagInterviewEngine.js?v=5.0.0');
  assert(lbHtml.includes('engines/ImageCapturer.js?v=5.0.0'), 'LandingBuilder.html cache-busts ImageCapturer.js?v=5.0.0');
  assert(gsSrc.indexOf('`') === -1, 'Backend_Proxy.gs has 0 backticks');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(lbHtml + gsSrc), '0 legacy text Gemini 1.5/2.0/2.5 references');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(lbHtml + gsSrc), '0 banned newsletter words');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(lbHtml), '0 banned honoree words in LandingBuilder.html');

  const lbInline = lbHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert(!!lbInline, 'LandingBuilder.html inline script extracted');
  new vm.Script(lbInline[1], { filename: 'LandingBuilder.html' });
  new vm.Script(gsSrc, { filename: 'Backend_Proxy.gs' });
  assert(true, 'LandingBuilder.html & Backend_Proxy.gs both compile cleanly in V8');

  const gitExe = findGitExe();
  if (gitExe) {
    const diffBot = execFileSync(gitExe, ['diff', '--', 'InterviewBot.html'], { cwd: ROOT, encoding: 'utf8' });
    const diffProp = execFileSync(gitExe, ['diff', '--', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
    assert(diffBot.length === 0, 'FILE LOCK: InterviewBot.html git diff is 0 bytes');
    assert(diffProp.length === 0, 'FILE LOCK: Proposal.html git diff is 0 bytes');
  } else {
    assert(botHtml.length > 0 && propHtml.length > 0, 'Locked files present (git binary not on PATH)');
  }

  // [2] Surgery 1: Cheongna ABA Polluted JSON Sanitization, Zero Meta Labels, Zero Truncation, Zero Duplication
  logs.push('\n[2] Surgery 1: Cheongna ABA Polluted JSON Decomposition & Role Separation');
  const { api, cssVars, els } = extractLandingBuilderFunctions(lbHtml);

  const pollutedCheongnaJson = {
    meta: { schema_version: '2.0', brand_name: '청라ABA 아동발달연구소', industry_code: 'custom_ai' },
    partner_info: { owner_name: '원장', channel_name: '청라ABA 아동발달연구소', sub_industry: '아동발달·ABA센터', current_plan: 'PRO' },
    brand_assets: { primary_color: '#4F46E5' },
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
        {
          step: 1, type: 'HERO',
          tag: '[신청페이지 핵심 구성]',
          title: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니 기다리보라는',
          subtitle: '카카오로 1초 신청하면 [첫 알림톡 (신청 즉시 자동 발송)]을(를) 바로 보내드려요',
          spec_1: '[첫 알림톡 (신청 즉시 자동 발송)]',
          spec_2: '카카오톡 1초 신청 · 즉시 발송',
          spec_3: '[며칠뒤 자동] 후속 안내'
        },
        {
          step: 2, type: 'PAIN_POINT',
          title: '혹시 이런 고민이 있으신가요?',
          items: ['[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니...'],
          bottom_quote: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니...'
        },
        {
          step: 3, type: 'SOLUTION',
          title: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니... 이렇게 도와드려요',
          points: ['1편. [첫 알림톡 (신청 즉시 자동 발송)]', '2편. 맞춤 안내를 카톡으로 이어서', '3편. 궁금한 점 1:1 안내']
        },
        {
          step: 4, type: 'TRUST_PROOF',
          title: '믿고 신청하셔도 좋은 이유',
          stat_highlight: '신청자 한 분 한 분께 꼼꼼히 안내합니다',
          rec1_title: '이런 분께 추천해요',
          rec1_body: '[신청페이지 핵심 구성] • 헤드라인: "아빠도 늦게 뗐으니...',
          rec2_title: '신청 즉시 받아보세요',
          rec2_body: '[첫 알림톡 (신청 즉시 자동 발송)] ('
        },
        {
          step: 5, type: 'BOTTOM_CUE',
          sum_benefit: '[첫 알림톡 (신청 즉시 자동 발송)]',
          sum_timing: '[첫 알림톡 (신청 즉시 자동 발송)] 즉시 발송',
          arrow_text: '아래 보라색 [신청하기] 버튼을 눌러 지금 바로 신청하세요'
        }
      ]
    }
  };

  const cleanedState = api.stateFromData(pollutedCheongnaJson, null);
  api.setState(cleanedState);

  const b1 = cleanedState.t2.blocks[0];
  const b2 = cleanedState.t2.blocks[1];
  const b3 = cleanedState.t2.blocks[2];
  const b4 = cleanedState.t2.blocks[3];
  const b5 = cleanedState.t2.blocks[4];

  const allRenderedFields = [
    cleanedState.t1.title,
    cleanedState.t1.desc,
    cleanedState.t1.badge,
    cleanedState.t1.headline,
    cleanedState.t1.subtext,
    b1.tag, b1.title, b1.subtitle, b1.spec_1, b1.spec_2, b1.spec_3,
    b2.title, b2.lead, ...(b2.items || []), b2.bottom_quote,
    b3.title, ...(b3.points || []),
    b4.title, b4.stat_highlight, b4.rec1_title, b4.rec1_body, b4.rec2_title, b4.rec2_body,
    b5.sum_method, b5.sum_benefit, b5.sum_timing, b5.sum_notice, b5.notice, b5.arrow_text
  ];
  const joinedAll = allRenderedFields.join('\n');

  assert(!/\[신청페이지|\[신청질문|\[첫\s*알림톡|\[며칠뒤\s*자동|\[날짜지정|헤드라인:|•\s*부제:|핵심\s*혜택:/.test(joinedAll), '0 internal meta tags ([신청페이지 핵심 구성], [첫 알림톡...], • 헤드라인:, • 부제:) across Title, Desc, Thumbnail & Blocks 1~5');
  assert(!/\uBCF4\uB77C\uC0C9/.test(joinedAll), '0 occurrences of hardcoded color word 보라색');
  assert(Array.from(cleanedState.t1.title).length <= 30 && !cleanedState.t1.title.includes('"아빠'), 'Title <= 30 chars & no broken fragment ("아빠): ' + cleanedState.t1.title);
  assert(!/전하$/.test(cleanedState.t1.desc) && cleanedState.t1.desc.length >= 20, 'Description is a complete sentence (not cut at "전하"): ' + cleanedState.t1.desc);
  assert(!cleanedState.t1.subtext.includes('(') && !cleanedState.t1.subtext.includes('[첫 알림톡'), 'Thumbnail OFFICIAL subtext has 0 unclosed parens & 0 meta tags: ' + cleanedState.t1.subtext);
  assert(allRenderedFields.every(f => ((String(f).match(/\(/g) || []).length === (String(f).match(/\)/g) || []).length)), '0 unbalanced parentheses across all 1~5 block & thumbnail fields');
  assert(allRenderedFields.every(f => ((String(f).match(/"/g) || []).length % 2 === 0)), '0 unbalanced double quotes across all fields');

  // Role separation: Block 1 headline NEVER copy-pasted into Block 2, 3, 4
  const h1Core = b1.title.replace(/\s+/g, '').slice(0, 14);
  assert(b2.items.length === 3 && new Set(b2.items).size === 3, 'Block 2 has 3 distinct concrete pain points');
  assert(!b2.items.some(it => it.replace(/\s+/g, '').includes(h1Core)), 'Block 2 pain items do NOT repeat Block 1 headline');
  assert(!b2.bottom_quote.replace(/\s+/g, '').includes(h1Core), 'Block 2 bottom quote is an empathetic bridge, not Block 1 headline');
  assert(!b3.title.replace(/\s+/g, '').includes(h1Core), 'Block 3 title is a dedicated solution headline, not Block 1 headline');
  assert(b3.points.length === 3 && b3.points.some(p => /호명|눈맞춤|가리키기/.test(p)) && b3.points.some(p => /Social ABCs/i.test(p)) && b3.points.some(p => /EIBI|IEP/i.test(p)), 'Block 3 pillars weave 호명·눈맞춤·가리키기, Social ABCs & EIBI/IEP');
  assert(!b4.rec1_body.replace(/\s+/g, '').includes(h1Core), 'Block 4 target persona does NOT repeat Block 1 headline');
  assert(!/\[첫\s*알림톡/.test(b4.rec2_body + b5.sum_benefit + b5.sum_timing), 'Block 4 & Block 5 summary table have 0 [첫 알림톡] meta labels');

  // Also test polluted JSON WITHOUT answers (only polluted tab1/tab2)
  const pollutedNoAnswers = JSON.parse(JSON.stringify(pollutedCheongnaJson));
  delete pollutedNoAnswers.answers;
  const cleanedNoAns = api.stateFromData(pollutedNoAnswers, null);
  const noAnsAll = [cleanedNoAns.t1.title, cleanedNoAns.t1.desc, cleanedNoAns.t1.badge, cleanedNoAns.t1.headline, cleanedNoAns.t1.subtext, cleanedNoAns.t2.blocks[0].title, cleanedNoAns.t2.blocks[2].title].join(' ');
  assert(!/\[신청페이지|\[첫\s*알림톡|기다리보라/.test(noAnsAll), 'Polluted JSON without answers object is also cleanly sanitized & repaired');

  // [3] Surgery 2: Office Stock Eradication & Mandatory Korean Person Visual Prompts
  logs.push('\n[3] Surgery 2: Zero Cold Office Stock & Mandatory Korean Visual Prompt Guard');
  const stockJsonStr = JSON.stringify(api.TOPIC_KEYWORD_STOCKS);
  api.BANNED_OFFICE_STOCK_IDS.forEach(id => {
    assert(!stockJsonStr.includes(id), 'Banned cold office stock ID purged from TOPIC_KEYWORD_STOCKS: ' + id);
  });

  const pThumb = api.getDefaultSlotPrompt('thumb');
  const pSlot1 = api.getDefaultSlotPrompt(1);
  const pSlot2 = api.getDefaultSlotPrompt(3);
  const pSlot3 = api.getDefaultSlotPrompt(4);
  [
    ['thumb', pThumb],
    ['slot1 (Hero)', pSlot1],
    ['slot2 (Step 3)', pSlot2],
    ['slot3 (Step 4)', pSlot3]
  ].forEach(([lbl, pr]) => {
    assert(/authentic Korean people/i.test(pr) && /Korean/i.test(pr) && /NO Western\/Caucasian/i.test(pr) && /NO text/i.test(pr), lbl + ' prompt enforces authentic Korean people & excludes Western faces/text');
  });
  assert(pSlot1 !== pSlot2 && pSlot2 !== pSlot3 && pSlot1 !== pSlot3, 'All 3 landing slots (1/3/4) generate distinct differentiated storytelling scenes');

  const korCustomPrompt = api.enforceKoreanVisualPrompt('아이와 블록 놀이하며 눈 맞추는 엄마');
  assert(/authentic Korean mother/i.test(korCustomPrompt) && /Korean toddler/i.test(korCustomPrompt) && /wooden blocks/i.test(korCustomPrompt) && /authentic Korean people/i.test(korCustomPrompt), 'Short Korean user prompt auto-enriches with authentic Korean mother & toddler + guard');

  const slot1Src = api.getSlotVisualSrc(1);
  assert(/^data:image\/jpeg;base64,/.test(slot1Src), 'Default pre-generation visual returns CORS-safe DataURL (0 tainted canvas, 0 office stock URL)');

  // Test Backend_Proxy.gs server-side Korean visual prompt guard
  const gsSandbox = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'TEST_KEY', setProperty: () => {} }) },
    Utilities: { formatDate: () => '2026-12-04' },
    Logger: { log: () => {} },
    ContentService: { createTextOutput: s => ({ setMimeType: () => s }), MimeType: { JSON: 'JSON' } }
  };
  vm.createContext(gsSandbox);
  vm.runInContext(gsSrc, gsSandbox);
  const gsGuarded = gsSandbox.enforceKoreanImagePrompt_('Parent reading picture book with toddler');
  assert(/authentic Korean people/i.test(gsGuarded) && /NO Western\/Caucasian/i.test(gsGuarded) && /NO text/i.test(gsGuarded), 'Backend_Proxy.gs enforceKoreanImagePrompt_ enforces Korean people & exclusion guard');

  // [4] Surgery 3: Brand Color HEX Direct Input (#1E3932 / 1e3932), Lock Protection & Harmony Palette
  logs.push('\n[4] Surgery 3: Brand Color HEX Direct Input (#1E3932) & Harmony Palette');
  assert(api.normalizeHexColor('#1E3932') === '#1E3932', 'normalizeHexColor("#1E3932") -> "#1E3932"');
  assert(api.normalizeHexColor('1e3932') === '#1E3932', 'normalizeHexColor("1e3932") -> "#1E3932"');
  assert(api.normalizeHexColor('  #1e3932 ') === '#1E3932', 'normalizeHexColor trims whitespace cleanly');
  assert(api.normalizeHexColor('1e3', true) === '#11EE33', 'normalizeHexColor expands 3-digit HEX on commit');
  assert(api.normalizeHexColor('#ZZZZZZ') === null, 'normalizeHexColor rejects invalid HEX');

  const tintDeepGreen = api.deriveHarmoniousTint('#1E3932');
  assert(tintDeepGreen.lt === '#F7F5EF' && tintDeepGreen.trustBg === '#EDF3F0' && tintDeepGreen.cardTint === '#F2F6F4', 'Deep Forest Green (#1E3932) auto-pairs with Warm Ivory (#F7F5EF) & Soft Sage (#EDF3F0/#F2F6F4)');

  const tokens = api.applyBrandColorHarmony('#1E3932', { lock: true });
  assert(tokens.primary === '#1E3932' && tokens.isDark === true && tokens.on === '#FFFFFF' && tokens.onAccent === '#F3E7C9', 'Harmony tokens compute exact #1E3932 dark luminance -> crisp #FFFFFF text & #F3E7C9 cream accent');
  assert(cssVars['--brand'] === '#1E3932' && cssVars['--brand-pain-bg'] === '#F7F5EF' && cssVars['--brand-trust-bg'] === '#EDF3F0' && cssVars['--brand-on'] === '#FFFFFF', 'CSS variables --brand, --brand-pain-bg, --brand-trust-bg, --brand-on applied accurately to documentElement');
  assert(cleanedState.brand.color_locked === true && cleanedState.brand.primary === '#1E3932', 'Manual HEX input locks brand color (#1E3932)');

  // Bright pastel contrast check
  const pastelTok = api.computeBrandHarmonyTokens('#E6F4EA');
  assert(pastelTok.isDark === false && pastelTok.on === '#0F172A', 'Light pastel HEX auto-switches foreground text to dark #0F172A');

  // Re-apply #1E3932 and verify logo upload / preset keep protection
  api.applyBrandColorHarmony('#1E3932', { lock: true });
  cleanedState.brand.logo = 'data:image/png;base64,MOCKLOGO';
  api.renderBrand();
  assert(cleanedState.brand.primary === '#1E3932' && cssVars['--brand'] === '#1E3932', 'Locked #1E3932 survives logo upload without shifting to olive/green');
  assert(lbHtml.includes('id="c-primary-hex"') && lbHtml.includes('id="btn-color-lock"') && lbHtml.includes('data-pal="#1E3932,#F6F5F0"'), 'Sidebar UI mounts HEX direct input, color lock button & #1E3932 preset swatch');
  assert(lbHtml.includes('id="vslot-control-deck"') && lbHtml.includes('id="vprompt-1"') && lbHtml.includes('id="vprompt-3"') && lbHtml.includes('id="vprompt-4"') && lbHtml.includes('id="vprompt-thumb"'), 'Cockpit mounts 3-slot + thumbnail prompt & Korean AI generation control deck');

  console.log(logs.join('\n'));
  console.log('\n=== V4.7 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
