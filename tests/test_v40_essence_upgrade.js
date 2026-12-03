const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = 'c:\\gomawartalk-ai-builder';
let pass = 0;
let fail = 0;
const logs = [];

function assert(cond, label) {
  if (cond) {
    pass++;
    logs.push('  [PASS] ' + label);
  } else {
    fail++;
    logs.push('  [FAIL] ' + label);
  }
}

function readUtf8(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function extractInlineScripts(html) {
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  const out = [];
  let m;
  while ((m = re.exec(html)) !== null) out.push(m[1]);
  return out;
}

async function run() {
  logs.push('=== V4.0 Essence Upgrade Comprehensive Verification ===');

  const botHtml = readUtf8('InterviewBot.html');
  const propHtml = readUtf8('Proposal.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const manualSrc = readUtf8('data/GomawartalkManual.js');
  const gsSrc = readUtf8('Backend_Proxy.gs');

  // [1] Forbidden Words, Security & Syntax Full Scan
  logs.push('\n[1] Forbidden Words, Security & V8 Syntax Checks');
  const allCode = botHtml + propHtml + lbHtml + engSrc + manualSrc;
  const forbiddenChecks = [
    ['\uB300\uD45C\uB2D8', 'honoree-1'],
    ['\uC0AC\uC7A5\uB2D8', 'honoree-2'],
    ['\uB274\uC2A4\uB808\uD130', 'newsletter-banned'],
    ['\uBBF8\uCE5C\uCD94', 'non-friend-1'],
    ['\uBBF8\uCE5C\uAD6C', 'non-friend-2'],
    ['\uCCAB\uCE74\uD1A1', 'legacy-first-katalk'],
    ['\uC2E0\uCCAD\uD654\uBA74', 'legacy-apply-screen'],
    ['\uD64D\uBCF4\uD1A1', 'legacy-promo-talk'],
    ['300\uB9CC', 'legacy-300m'],
    ['200\uB9CC', 'legacy-200m'],
    ['\uBBF8\uB2C8 \uD504\uB85C\uADF8\uB7A8', 'legacy-mini-program-spaced'],
    ['\uBBF8\uB2C8\uD504\uB85C\uADF8\uB7A8', 'legacy-mini-program-compact'],
    ['\uC804\uBB38\uAC00 \uC778\uD130\uBDF0', 'confusing-expert-interview']
  ];
  forbiddenChecks.forEach(([word, tag]) => {
    const checkSrc = (tag === 'honoree-2') ? allCode.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', '') : allCode;
    assert(checkSrc.indexOf(word) === -1, '0 occurrences of forbidden term (' + tag + ') across code & data');
  });
  assert(gsSrc.indexOf('`') === -1, 'Backend_Proxy.gs has 0 backticks');
  assert(!/gemini-(1\.5|2\.0|2\.5)/i.test(allCode + gsSrc), '0 legacy gemini-1.5/2.0/2.5 references');
  assert(!/AIza[0-9A-Za-z_-]{20,}/.test(allCode + gsSrc), '0 leaked Gemini API keys');
  assert(extractInlineScripts(botHtml).length === 1, 'InterviewBot.html keeps exactly 1 inline script');
  assert(extractInlineScripts(propHtml).length === 1, 'Proposal.html keeps exactly 1 inline script');
  new vm.Script(engSrc, { filename: 'RagInterviewEngine.js' });
  new vm.Script(extractInlineScripts(botHtml)[0], { filename: 'InterviewBot.html' });
  new vm.Script(extractInlineScripts(propHtml)[0], { filename: 'Proposal.html' });
  assert(true, 'All V4.0 scripts pass V8 syntax compilation');

  // [2] Phase 1 & V4.2~V4.6: Gomawar Official Logo Intro, 3-Act Non-Blocking Intro, 2-Step Card & 1-Line Kakao CTA
  logs.push('\n[2] Phase 1 & V4.2~V4.6: Gomawar Intro, Official Logo, 2-Step Card, Smart Resume & Local 3-Tier Prepass');
  assert(botHtml.includes('안녕하세요! 바쁜 사장님 대신 고객 챙기는 일을 도와드리는 고마워톡 전담 매니저 <span class="kw-accent">고마워</span>예요.'), 'V4.6 Gomawar: Finalized CRM-free intro speech bubble present');
  assert(botHtml.includes('assets/gomawar-logo.png') && botHtml.includes('function getManagerAvatarSvg(') && botHtml.includes('function playIntroBubbleTyping()') && botHtml.includes('function playKgmChatTyping('), 'V4.3 Gomawar: Official circular logo asset + intro typing + chat typing helpers present');
  assert(botHtml.includes('우리 사업장 맞춤 자동 카톡,<br>지금 시작해 볼까요?'), 'V4.6 KGM: Finalized intro headline present');
  assert(botHtml.includes('누르면 이렇게 진행돼요') && botHtml.includes('편하게 이야기 적어주기') && botHtml.includes('>2분<') && botHtml.includes('전담 매니저 초안 세팅') && !botHtml.includes('내 카톡으로 완성본 도착'), 'V4.6 KGM: 2-step reassurance card (no voice terms, 3rd row removed) present');
  assert(botHtml.includes('id="hdr-process-nav"') && botHtml.includes('id="chat-stream"') && botHtml.includes('id="bottom-action-sheet"') && botHtml.includes('class="kw-accent"') && botHtml.includes('고마워톡 전담 매니저'), 'V4.6 Gomawar: Process-centric header, KGM #chat-stream + #bottom-action-sheet & .kw-accent highlights present');
  assert(botHtml.includes('id="btn-resume-draft"') && botHtml.includes('대화 이어하기 →') && botHtml.includes('이전에 작성하던 내역부터 바로 이어갑니다') && botHtml.includes('처음부터 새로 하기'), 'Phase 1: Smart resume draft button & start-fresh link present');
  assert(botHtml.includes('카카오로 3초 만에 시작하기') && !botHtml.includes('class="btn-kakao-auth-sub"'), 'V4.6 KGM: Clean 1-line Kakao 3-second start button (no duplicate subtext) present');
  assert(botHtml.includes('id="btn-quick-test-lead"') && botHtml.includes('id="btn-quick-test-starter"') && botHtml.includes('id="btn-quick-test-pro"') && botHtml.includes('id="btn-admin-open-proposal"'), 'Phase 1: Local 3-tier 1-click prepass bar & Proposal developer shortcut present');

  // [3] Phase 2 & 3 Engine Runtime Tests (RagInterviewEngine.Consult)
  logs.push('\n[3] Phase 2 & 3: Brain-Dump Consulting & Partner Quick-Message Engine');
  const lsStore = {};
  const engBox = {
    fetch: async () => { throw new Error('offline-test'); },
    window: {},
    localStorage: {
      getItem: k => (k in lsStore ? lsStore[k] : null),
      setItem: (k, v) => { lsStore[k] = String(v); },
      removeItem: k => { delete lsStore[k]; }
    }
  };
  engBox.window = engBox;
  vm.createContext(engBox);
  vm.runInContext(manualSrc, engBox);
  vm.runInContext(engSrc, engBox);
  const Consult = engBox.RagInterviewEngine.Consult;

  // Phase 3 Brain-Dump: Unsupported features coaching + Smart 5-course prefill + missing questions
  const brainRes = await Consult.analyzeBrainDump(
    '3040 직장인 대상으로 6주 복근 체험을 모집하고 싶어요. 신청 즉시 첫 알림톡으로 50% 할인 쿠폰을 보내고, 고객별 맞춤 영상을 즉석에서 제작해서 발송하고 싶어요. 카톡방에서 AI 챗봇이 실시간 1:1 자유 채팅으로 응대하면 좋겠어요.',
    { mode: 'partner', proxyUrl: '' }
  );
  assert(brainRes && brainRes.sectorId === 'local_store', 'Phase 3: Brain-dump detects sector local_store cleanly');
  assert(Array.isArray(brainRes.adviceList) && brainRes.adviceList.length >= 2, 'Phase 3: Brain-dump detects multiple unsupported / Kakao-policy issues (' + brainRes.adviceList.length + ')');
  assert(brainRes.adviceList.some(a => a.ruleId === 'realtime_custom_media'), 'Phase 3: Detects realtime custom video rendering unsupported rule');
  assert(brainRes.adviceList.some(a => a.ruleId === 'realtime_ai_chatbot'), 'Phase 3: Detects 1:1 AI Kakao chatbot unsupported rule');
  assert(brainRes.adviceList.some(a => a.ruleId === 'alimtalk_promo_split'), 'Phase 3: Detects coupon inside first Alimtalk policy conflict');
  assert(brainRes.adviceList.every(a => a.coachingCopy.includes('파트너님,') && a.coachingCopy.includes('대신 고마워톡의')), 'Phase 3: Coaching copy follows warm 파트너님 alternative phrasing');
  assert(brainRes.prefilledMap[1] === true && brainRes.prefilledMap[3] === true && brainRes.prefilledMap[4] === true, 'Phase 3: Smart-prefills Q1, Q3 (cleaned info Alimtalk), and Q4');
  assert(brainRes.prefilledMap[2] === false && brainRes.prefilledMap[5] === false && brainRes.missingQuestions[0] === 2, 'Phase 3: Unmentioned Q2 & Q5 remain missing so UI jumps directly to Q2');
  assert(!/할인|쿠폰/.test(brainRes.prefilledAnswers[3] || ''), 'Phase 3: Prefilled Q3 first Alimtalk strips promo/coupon words cleanly');

  // Phase 2 Quick-Message Analysis & Campaign Serialization
  const quickRes = await Consult.analyzeQuickMessages(
    '추석 연휴 휴무 안내 알림톡 하나랑, 연휴 끝나고 가을 이벤트 할인 쿠폰 광고 메시지 하나 세팅해 주세요',
    { mode: 'partner', proxyUrl: '', brandName: '장희지 수학학원' }
  );
  assert(quickRes && Array.isArray(quickRes.items) && quickRes.items.length === 2, 'Phase 2: Quick analyzer splits 2 distinct messages');
  assert(quickRes.items[0].category === 'ALIMTALK_INFO' && quickRes.items[0].template_type === 'ALIMTALK', 'Phase 2: Holiday notice accurately classified as ALIMTALK_INFO');
  assert(quickRes.items[1].category === 'AD_MESSAGE' && quickRes.items[1].template_type === 'FREE_FRIENDTALK', 'Phase 2: Autumn event coupon accurately classified as AD_MESSAGE');

  const quickMasterDate = Consult.assembleQuickMessageCampaign({
    brandName: '장희지 수학학원',
    deliveryType: 'DATE',
    rawText: '추석 휴무 + 가을 이벤트',
    items: quickRes.items,
    partner: { businessName: '장희지 수학학원', ownerName: '장원장', tier: 'Starter' }
  });
  assert(quickMasterDate.meta.mode === 'QUICK_MESSAGE' && quickMasterDate.meta.quick_delivery_type === 'DATE', 'Phase 2: DATE quick campaign serializes meta.mode=QUICK_MESSAGE');
  assert(quickMasterDate.tab5_date_messages.length === 2 && quickMasterDate.tab5_date_messages[0].quick_single_mode === true, 'Phase 2: tab5_date_messages populated with quick_single_mode=true');
  assert(quickMasterDate.source_platform === 'NATIVE', 'Phase 2: Preserves Mother-Hub source_platform socket');

  const quickMasterInt = Consult.assembleQuickMessageCampaign({
    brandName: '라온 치과',
    deliveryType: 'INTERVAL',
    rawText: '정기 검진 안내',
    items: [quickRes.items[0]],
    partner: { businessName: '라온 치과', ownerName: '이원장', tier: 'Pro' }
  });
  assert(quickMasterInt.meta.mode === 'QUICK_MESSAGE' && quickMasterInt.meta.quick_delivery_type === 'INTERVAL' && quickMasterInt.tab4_interval_messages.quick_single_mode === true, 'Phase 2: INTERVAL quick campaign serializes tab4_interval_messages.quick_single_mode=true');

  // [4] Phase 2 LandingBuilder Quick-Mode Banner & Auto-Tab Switch Runtime Check
  logs.push('\n[4] Phase 2: LandingBuilder Quick-Mode Cockpit Integration');
  assert(lbHtml.includes('id="quick-mode-banner"') && lbHtml.includes('⚡ 파트너 단발·시리즈 메시지 전용 세팅 요청 — 신청페이지 생략'), 'Phase 2: LandingBuilder has quick-mode banner & copy');
  const qmFnSrc = lbHtml.match(/function renderQuickModeBanner\(autoSwitchTab\) \{[\s\S]*?\n\}/)[0];
  let lbSwitchedTab = 'tab1';
  let t4Rendered = 0, t5Rendered = 0;
  const qmBannerEl = { hidden: true, innerHTML: '' };
  const makeLbRunner = (stateObj) => new Function('S', '$', 'esc', 'switchTab', 'renderT4', 'renderT5', qmFnSrc + '\nreturn renderQuickModeBanner;')(
    stateObj,
    sel => (sel === '#quick-mode-banner' ? qmBannerEl : null),
    s => String(s == null ? '' : s),
    t => { lbSwitchedTab = t; },
    () => { t4Rendered++; },
    () => { t5Rendered++; }
  );

  // Case 1: FULL_SET -> banner stays hidden, keeps tab1
  lbSwitchedTab = 'tab1';
  const rFull = makeLbRunner({ meta: { mode: 'FULL_SET' }, t4: { sequence: [] }, t5: { items: [] } })(true);
  assert(rFull === false && qmBannerEl.hidden === true && lbSwitchedTab === 'tab1', 'Phase 2: LandingBuilder hides quick banner & keeps tab1 for FULL_SET');

  // Case 2: QUICK_MESSAGE + DATE -> banner visible, tab5 auto-focused & quick_single_mode ON
  const dateState = { meta: { mode: 'QUICK_MESSAGE', quick_delivery_type: 'DATE' }, t4: { quick_single_mode: false, sequence: [] }, t5: { quick_single_mode: false, items: [{}, {}] } };
  const rDate = makeLbRunner(dateState)(true);
  assert(rDate === true && qmBannerEl.hidden === false && lbSwitchedTab === 'tab5' && dateState.t5.quick_single_mode === true && t5Rendered === 1, 'Phase 2: LandingBuilder shows quick banner, enables tab5 quick mode & focuses tab5 for DATE');

  // Case 3: QUICK_MESSAGE + INTERVAL -> banner visible, tab4 auto-focused & quick_single_mode ON
  const intState = { meta: { mode: 'QUICK_MESSAGE', quick_delivery_type: 'INTERVAL' }, t4: { quick_single_mode: false, sequence: [{}] }, t5: { quick_single_mode: false, items: [] } };
  const rInt = makeLbRunner(intState)(true);
  assert(rInt === true && qmBannerEl.hidden === false && lbSwitchedTab === 'tab4' && intState.t4.quick_single_mode === true && t4Rendered === 1, 'Phase 2: LandingBuilder shows quick banner, enables tab4 quick mode & focuses tab4 for INTERVAL');

  // [5] V4.4.1 Voice UI Complete Removal + Phase 4 PC Split-Screen Showcase
  logs.push('\n[5] V4.4.1 Voice UI Removal & Phase 4 PC Split-Screen Showcase');
  assert(!botHtml.includes('id="btn-gemini-mic"') && !botHtml.includes('gemini-mic-btn') && !botHtml.includes('btn-quick-voice') && !botHtml.includes('btn-sheet-voice') && !botHtml.includes('btn-q-voice'), 'V4.4.1 Voice Removal: 0 mic/voice buttons anywhere in InterviewBot.html');
  assert(!botHtml.includes('SpeechRecognition') && !botHtml.includes('VOICE_CTRL') && !botHtml.includes('voice-status-bar') && !botHtml.includes('🎙️'), 'V4.4.1 Voice Removal: 0 SpeechRecognition / voice recording pulse UI / mic icons left in InterviewBot.html');
  assert(botHtml.includes('📋 업종 목록에서 고르기'), 'V4.4.1 Phase A: Compact sector fallback pill preserved');

  // Phase 4 (V4.2): 모바일 1줄 훅-반전 배너 + PC 좌측 정적 서브 안내판 — 양쪽 HTML 공통 검증
  const showcaseMustHave = [
    '@media (max-width: 1023px)',
    '@media (min-width: 1024px)',
    '.pc-showcase-pane { display: none !important; }',
    'height: 38px;',
    '✨ 랜딩을 넘는 맞춤 프로그램',
    '0.28s cubic-bezier',
    '단순 랜딩페이지를 넘어,',
    '전문가가 우리 사업장 맞춤 프로그램',
    '우리 사업장만의 맞춤 프로그램으로 고객을 모으고, 카카오톡 메시지로 한 번에 이어가세요.',
    '단순 신청 폼 대신 사업장에 맞춘 참여형 프로그램으로 고객 접점을 넓히고, 반응에 따른 카톡 발송으로 연결합니다. 견적·진단·챌린지·QR 접수 같은 형태로 폭넓게 활용할 수 있습니다.',
    '🧮 실시간 자동 견적', '옵션 선택 시 예상 견적 산출 및 카톡 발송',
    '🩺 1분 자가진단', '문항 체크 결과별 맞춤 안내 카톡 분기',
    '🏃 챌린지 · 출석 스탬프', '참여 횟수 달성 시 혜택 광고 자동 발송',
    '🎯 현장 QR 1초 접수', '이벤트·현장 스캔 즉시 첫 알림톡 발송',
    '맞춤 프로그램 제작 문의하기 →',
    '💡 우리 사업장 맞춤 프로그램 제작이 필요하신가요?<br>오른쪽 화면 우측 하단의 말풍선(💬) 아이콘에서 바로 문의하실 수 있어요.',
    'id="btn-mobile-hook-toggle"',
    'id="btn-mobile-hook-consult"',
    'id="btn-pc-custom-note"'
  ];
  showcaseMustHave.forEach(s => {
    assert(botHtml.includes(s), 'V4.2 InterviewBot.html contains mobile-hook / PC side-note element: ' + s.slice(0, 34));
    assert(propHtml.includes(s), 'V4.2 Proposal.html contains mobile-hook / PC side-note element: ' + s.slice(0, 34));
  });
  const showcaseMustNotHave = ['GOMAWARTALK INTERACTIVE FRONT-END', 'btn-pc-custom-consult', '우리 회사 전용 앞단 프로그램 제작 상담받기', 'data-pc-slide', 'pc-svg-caption', 'svg-anim-', 'pc-svg-tab', '맞춤형 앞단 프로그램 연동', 'pc-tag'];
  showcaseMustNotHave.forEach(s => {
    assert(!botHtml.includes(s), 'V4.2 InterviewBot.html removed legacy/distraction element: ' + s);
    assert(!propHtml.includes(s), 'V4.2 Proposal.html removed legacy/distraction element: ' + s);
  });
  assert(!/id="stage-mode"[\s\S]{0,900}풀 패키지/.test(botHtml) && !botHtml.includes('신규 모집 풀 캠페인과 기존 고객 대상 빠른 메시지 요청 중'), 'Phase 2 diet: redundant gray sub-line & 풀 패키지 badge removed from mode-choice screen');
  assert(botHtml.includes('#mobile-shell .flt-launcher') && propHtml.includes('.pc-app-frame .flt-launcher'), 'Phase 4: PC fixed overlays scoped safely inside right app frame in both pages');

  // [6] Runtime Verification of Proposal.html PC side-panel route to VIP Custom Consult Tab \u0026 InterviewBot Draft Persistence
  logs.push('\n[6] Runtime Verification: Proposal Custom-Consult route \u0026 InterviewBot Draft Resume');
  const propInlineJs = extractInlineScripts(propHtml)[0];
  const pEls = {};
  const makePEl = (k) => {
    if (!pEls[k]) {
      const cls = new Set();
      pEls[k] = {
        id: k.replace(/^#/, ''), hidden: true, textContent: '', innerHTML: '', value: '', disabled: false, dataset: {},
        style: { setProperty: () => {} }, onclick: null,
        classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, f) => { if (f === undefined ? !cls.has(c) : f) cls.add(c); else cls.delete(c); } },
        addEventListener: () => {}, setAttribute: () => {}, querySelector: () => null, querySelectorAll: () => [], appendChild: () => {}, scrollIntoView: () => {}, focus: () => {}
      };
    }
    return pEls[k];
  };
  const pBox = {
    window: null,
    document: { title: '', documentElement: { style: { setProperty: () => {} } }, getElementById: id => makePEl('#' + id), querySelector: sel => makePEl(sel), querySelectorAll: () => [], createElement: () => makePEl('#_tmp'), body: { appendChild: () => {} } },
    location: { search: '?demo=1', href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/Proposal.html?demo=1' },
    URLSearchParams, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    navigator: { clipboard: { writeText: async () => {} } },
    console: { log: () => {}, warn: () => {}, error: () => {} },
    setTimeout, clearTimeout, fetch: async () => { throw new Error('offline'); }
  };
  pBox.window = pBox;
  vm.createContext(pBox);
  vm.runInContext(propInlineJs, pBox);
  pBox.PROPOSAL.toggleMobileHookPanel(true);
  assert(pEls['#mobile-hook-wrap'].classList.contains('is-open') === true, 'V4.2 Runtime: Proposal mobile 1-line hook bar expands reveal panel');
  pBox.PROPOSAL.toggleMobileHookPanel(false);
  assert(pEls['#mobile-hook-wrap'].classList.contains('is-open') === false, 'V4.2 Runtime: Proposal mobile reveal panel closes cleanly');
  pBox.PROPOSAL.openCustomConsultFromPcShowcase();
  assert(pEls['#flt-sheet-backdrop'].hidden === false && pEls['#flt-panel-vip'].hidden === false && pEls['#flt-panel-qa'].hidden === true, 'Phase 4 Runtime: bottom-right bubble route opens #flt-sheet directly on 맞춤구축 상담(vip) tab');

  const propConfirm14Ids = [
    'sec-confirm', 'confirm-form-card', 'confirm-plan-block', 'plan-select-stack',
    'starter-tier-badge', 'pro-partner-badge', 'starter-upgrade-card', 'pro-quick-action-row',
    'confirm-mode-block', 'mode-radio-stack', 'memo-box-wrap', 'confirm-memo-input',
    'btn-confirm-submit', 'confirm-done-card'
  ];
  assert(propConfirm14Ids.every(id => propHtml.includes('id="' + id + '"')), 'V4.2: All 14 required Proposal.html confirm-form DOM IDs 100% preserved');

  // [7] V4.1: colloquial monologue filter & Q2 example guarantee
  logs.push('\n[7] V4.1: 1st-person colloquial filter, industry-only gating \u0026 Q2 examples');
  const idOnly = ['나는 병원으로 하는데', '치과 운영해요', '세무사입니다', '인테리어 업체인데', '저는 인테리어 업체인데요'];
  for (const t of idOnly) {
    const r = Consult.localAnalyzeBrainDump(t, { mode: 'partner' });
    assert(r.prefilledMap[1] === false && !r.prefilledAnswers[1] && r.missingQuestions[0] === 1, 'V4.1: industry-only "' + t + '" leaves ① 신청페이지 empty (filled:false)');
    const ai = await Consult.analyzeBrainDump(t, { mode: 'partner', proxyUrl: '' });
    assert(ai.prefilledMap[1] === false, 'V4.1: analyzeBrainDump industry-only "' + t + '" => q1 filled:false');
  }
  const hosp = Consult.localAnalyzeBrainDump('나는 병원으로 하는데', { mode: 'partner' });
  assert(/병의원|병원/.test(hosp.subIndustry) && hosp.sectorId === 'professional', 'V4.1: "나는 병원으로 하는데" sets 병의원 sector only (' + hosp.subIndustry + ')');
  const topicCases = [
    ['나는 병원으로 하는데 독감 접종 예약받으려고 해', /독감 접종 예약/],
    ['저는 치과인데요 임플란트 상담 이벤트를 하려고요', /임플란트 상담 이벤트/],
    ['저희가 세무사 사무소인데 연말정산 상담 모집할까 합니다', /연말정산 상담 모집/]
  ];
  for (const [t, re] of topicCases) {
    const r = Consult.localAnalyzeBrainDump(t, { mode: 'partner' });
    const q1 = r.prefilledAnswers[1] || '';
    assert(r.prefilledMap[1] === true && re.test(q1), 'V4.1: topic extracted from "' + t + '" => "' + q1 + '"');
    assert(!/나는|저는|저희가|하는데|려고요|할까 합니다|해 주세요|인데요/.test(q1 + r.goalSummary + (r.customScenarioData && r.customScenarioData.goalText)), 'V4.1: no 1st-person colloquial endings leak into q1/summary/goalText for "' + t + '"');
  }
  const forceOneQ1 = Consult.localAnalyzeBrainDump('저는 병원 하는데요 독감 접종 예약 받고 싶습니다 해주세요', { mode: 'partner' });
  assert(!/해주세요|싶습니다|저는/.test(forceOneQ1.prefilledAnswers[1] || ''), 'V4.1: trailing 해주세요/싶습니다 stripped (' + forceOneQ1.prefilledAnswers[1] + ')');
  const q2Fmt = /—\s*'[^']+'\s*\/\s*'[^']+'\s*\/\s*'[^']+'/;
  const medQ2Required = "어떤 진료·상담 안내가 필요하신가요? — '초진·진료 예약' / '건강검진·접종 문의' / '시술·비용 안내'";
  // 경로 A: 자유 발화(주제 없음) / B: 자유 발화(주제 있음, cleanTopic) / C: 업종 선택(주관식 없음) / D: 오프라인 폴백(batch 없음)
  const pathCtxs = {
    brainNoTopic: { sectorId: hosp.sectorId, subIndustry: hosp.subIndustry, customScenarioInput: '', customScenarioData: hosp.customScenarioData, flowId: 'CUSTOM_AI_FLOW' },
    brainWithTopic: (() => { const r = Consult.localAnalyzeBrainDump('나는 병원으로 하는데 독감 접종 예약받으려고 해', { mode: 'partner' }); return { sectorId: r.sectorId, subIndustry: r.subIndustry, customScenarioInput: r.cleanTopic, customScenarioData: r.customScenarioData, flowId: 'CUSTOM_AI_FLOW' }; })(),
    sectorPick: { sectorId: 'professional', subIndustry: '병의원·클리닉', flowId: 'FLOW_1' },
    offlineFallback: { sectorId: 'professional', subIndustry: '치과 병의원', flowId: 'CUSTOM_AI_FLOW', customExamplesMap: null }
  };
  for (const [name, c] of Object.entries(pathCtxs)) {
    const pk = Consult.buildLocalQuestionPack(2, c);
    assert(Array.isArray(pk.exampleChips) && pk.exampleChips.length === 3 && pk.exampleChips.every(x => q2Fmt.test(x)), 'V4.1: ② 신청질문 renders 3 industry objective examples via path [' + name + ']');
    assert(pk.exampleChips.includes(medQ2Required), 'V4.1: ② 신청질문 includes 진료·상담 안내 예시 via path [' + name + ']');
  }
  const batchMed = await Consult.generateConsultExamplesBatch(Object.assign({ mode: 'offline', proxyUrl: '' }, pathCtxs.brainNoTopic));
  assert([1, 2, 3, 4, 5].every(q => Array.isArray(batchMed.examplesMap[q]) && batchMed.examplesMap[q].length === 3), 'V4.1: Q1~Q5 example batch fully bound (15 examples) before STEP 3');
  const badBatch = Consult.buildLocalQuestionPack(2, Object.assign({}, pathCtxs.brainNoTopic, { customExamplesMap: { 2: ['잘못된 예시1', '잘못된 예시2', '잘못된 예시3'] } }));
  assert(badBatch.exampleChips.length === 3 && badBatch.exampleChips.every(x => q2Fmt.test(x)), 'V4.1: malformed AI Q2 chips are replaced by guaranteed industry examples');
  const unclassified = Consult.buildLocalQuestionPack(2, { sectorId: 'other', subIndustry: '맞춤 캠페인', flowId: 'CUSTOM_AI_FLOW' });
  assert(unclassified.exampleChips.length === 3 && unclassified.exampleChips.every(x => q2Fmt.test(x)), 'V4.1: unclassified industry still gets 3 generic business Q2 examples');
  assert(botHtml.includes('ensureStage3ExamplesBound') && botHtml.includes('function renderCurrentQuestion()'), 'V4.1: InterviewBot force-binds examples & defines renderCurrentQuestion before STEP 3');
  assert(botHtml.includes('kakaoCallbackPending') && /let kakaoCallbackPending = /.test(botHtml), 'V4.1: Kakao callback (?code/?state) takes priority over [대화 이어하기] draft screen');

  const draftCode = botHtml.match(/const DRAFT_STORAGE_KEY = 'gmt_interview_draft_v4';[\s\S]*?function refreshAuthGateDraftUi\(\) \{[\s\S]*?\n\}/)[0];
  const dStore = {};
  const dEls = { '#auth-resume-wrap': { hidden: true }, '#btn-kakao-login': { hidden: false } };
  const dST = { verified: true, submitted: false, isSubmitted: false, stage: 'brain', campaignMode: 'FULL_SET', brainDumpText: '가을 체험단 모집 테스트', answers: { 1: '가을 체험단' }, partnerInfo: { tier: '가망고객' }, quota: { tier: '가망고객' }, user: {} };
  const draftApi = new Function('ST', '$', 'localStorage', draftCode + '\nreturn { saveInterviewDraft, loadInterviewDraft, clearInterviewDraft, hasResumableDraft, refreshAuthGateDraftUi };')(
    dST, sel => dEls[sel] || null,
    { getItem: k => (k in dStore ? dStore[k] : null), setItem: (k, v) => { dStore[k] = String(v); }, removeItem: k => { delete dStore[k]; } }
  );
  assert(draftApi.hasResumableDraft() === false, 'Phase 1 Runtime: Empty storage has no resumable draft');
  draftApi.saveInterviewDraft();
  draftApi.refreshAuthGateDraftUi();
  assert(draftApi.hasResumableDraft() === true && dEls['#auth-resume-wrap'].hidden === false && dEls['#btn-kakao-login'].hidden === true, 'Phase 1 Runtime: Saved draft switches auth gate to [대화 이어하기 →] button');
  draftApi.clearInterviewDraft();
  assert(draftApi.hasResumableDraft() === false && dEls['#auth-resume-wrap'].hidden === true && dEls['#btn-kakao-login'].hidden === false, 'Phase 1 Runtime: Discarding draft restores Kakao start button');

  // V4.1 Kakao callback priority: draft exists + ?code= in URL => resume button must NOT show
  const cbCode = botHtml.match(/const DRAFT_STORAGE_KEY = 'gmt_interview_draft_v4';[\s\S]*?function refreshAuthGateDraftUi\(\) \{[\s\S]*?\n\}/)[0];
  const mkCb = (search) => {
    const store = { gmt_interview_draft_v4: JSON.stringify({ brainDumpText: '이전 초안' }) };
    const els = { '#auth-resume-wrap': { hidden: true }, '#btn-kakao-login': { hidden: false } };
    const api = new Function('ST', '$', 'localStorage', 'location', cbCode + '\nreturn { refreshAuthGateDraftUi, setPending: v => { kakaoCallbackPending = v; } };')(
      {}, sel => els[sel] || null, { getItem: k => (k in store ? store[k] : null), setItem: () => {}, removeItem: () => {} }, { search }
    );
    api.refreshAuthGateDraftUi();
    return { els, api };
  };
  const cbOn = mkCb('?code=abc123&state=xyz');
  assert(cbOn.els['#auth-resume-wrap'].hidden === true && cbOn.els['#btn-kakao-login'].hidden === false, 'V4.1 Runtime: stale draft + ?code= callback => 대화 이어하기 hidden, auth callback runs first');
  const cbState = mkCb('?state=xyz');
  assert(cbState.els['#auth-resume-wrap'].hidden === true, 'V4.1 Runtime: stale draft + ?state= callback => 대화 이어하기 hidden');
  const cbOff = mkCb('');
  assert(cbOff.els['#auth-resume-wrap'].hidden === false && cbOff.els['#btn-kakao-login'].hidden === true, 'V4.1 Runtime: no callback params => 대화 이어하기 shown as before');
  cbOn.api.setPending(false); cbOn.api.refreshAuthGateDraftUi();
  assert(cbOn.els['#auth-resume-wrap'].hidden === false, 'V4.1 Runtime: after failed callback the resume button is restored');
  assert(/const IS_ADMIN_ENV = \(\s*location.protocol === 'file:'[\s\S]{0,200}\/\[\?&\]admin=1\\b\/.test\(location.search\)\s*\);/.test(botHtml) && botHtml.includes('id="admin-freepass-box" hidden'), 'V4.1: Real HTTPS host without ?admin=1 keeps the 3-tier test prepass bar hidden');
  assert(/verifyUserAndQuota/.test(gsSrc) && botHtml.includes('verifyUserAndQuotaWithBackend({') && botHtml.includes('카카오로 3초 만에 시작하기'), 'V4.1: Kakao login -> ?code= -> Backend_Proxy verifyUserAndQuota plumbing intact');
  const propIds = ['pc-app-frame'];
  assert(propIds.every(i => propHtml.includes(i)), 'V4.1: Proposal.html frame intact');

  // [8] V4.3: Gomawar Brand/Logo/Palette, Speech Filler Sanitizer, KGM Split Chat+Sheet & Phase A/B Pick-and-Edit
  logs.push('\n[8] V4.3: Gomawar Identity, Speech Filler Sanitizer ([어 내] 0%), KGM Split Sheet & Phase B Pick-and-Edit');
  const pcSpeech = '어 내 하고 싶은 거는 용산에서 PC 조립하는 전문가인데 전국 어디서나 PC 견적을 문의하고 맞춤 PC 견적을 자동으로 보내고 견적서를 보내는 그런 카톡 crm을 만들고 싶어';
  const cleanedSpeech = Consult.cleanSpeechFillers(pcSpeech);
  assert(!/어\s*내|하고\s*싶은\s*거는|그런\s*카톡\s*crm/.test(cleanedSpeech) && /PC/.test(cleanedSpeech) && /견적/.test(cleanedSpeech), 'V4.3: cleanSpeechFillers strips fillers/preambles while preserving PC & 견적 core');
  const pcRes = await Consult.analyzeBrainDump(pcSpeech, { mode: 'partner', proxyUrl: '' });
  const pcAllOut = [pcRes.subIndustry, pcRes.badgeLabel, pcRes.gomawarSummary, pcRes.goalSummary, pcRes.cleanTopic, pcRes.prefilledAnswers[1] || ''].join(' ');
  assert(!/어\s*내|하고\s*싶은/.test(pcAllOut), 'V4.3: Zero [어 내] / [하고 싶은] filler leaks in subIndustry, summary, badge or Q1 draft');
  assert(/PC/.test(pcRes.subIndustry) && /견적/.test(pcRes.subIndustry), 'V4.3: PC voice speech produces refined PC/견적 badge (' + pcRes.subIndustry + ')');
  assert(/용산/.test(pcRes.gomawarSummary) && /전국/.test(pcRes.gomawarSummary) && /견적/.test(pcRes.gomawarSummary), 'V4.3: Gomawar summary accurately synthesizes 용산 PC + 전국 맞춤 견적 + 견적서 자동 발송');
  assert(pcRes.needsTopicFollowUp === false, 'V4.3: Complete PC voice speech proceeds directly to Phase A confirmation (needsTopicFollowUp=false)');

  const sanOther = Consult.sanitizeSubIndustryLabel(pcSpeech, 'other');
  assert(!/어\s*내/.test(sanOther.cleanLabel) && /PC/.test(sanOther.cleanLabel), 'V4.3: sanitizeSubIndustryLabel never returns [어 내] even for sector=other (' + sanOther.cleanLabel + ')');
  const unknownSpeech = Consult.sanitizeSubIndustryLabel('어 음 내가 하고 싶은 건 대구에서 수제 가죽공방 운영하는데 원데이 클래스 예약받고 싶어', 'other');
  assert(!/어\s*음|내가|하고\s*싶은/.test(unknownSpeech.cleanLabel) && unknownSpeech.cleanLabel.length >= 2, 'V4.3: Unknown domain speech also strips fillers cleanly (' + unknownSpeech.cleanLabel + ')');

  const hospFollow = Consult.localAnalyzeBrainDump('나는 병원으로 하는데', { mode: 'partner' });
  assert(hospFollow.needsTopicFollowUp === true && /병의원/.test(hospFollow.gomawarFollowUp) && /진료|검진/.test(hospFollow.gomawarFollowUp), 'V4.3: Industry-only speech triggers natural Gomawar follow-up question');

  // Phase B 1/5 ~ 5/5 Pick-and-Edit options check
  for (let q = 1; q <= 5; q++) {
    const stepOpt = Consult.buildPhaseBStepOptions(q, {
      sectorId: pcRes.sectorId,
      subIndustry: pcRes.subIndustry,
      customScenarioInput: pcRes.cleanTopic,
      prefilledAnswer: pcRes.prefilledAnswers[q] || ''
    });
    const nonSkip = stepOpt.options.filter(o => !o.isSkip);
    const hasSkip = stepOpt.options.some(o => o.isSkip);
    assert(nonSkip.length === 3, 'V4.3 Phase B: Step ' + q + '/5 provides 3 tailored multiple-choice options');
    if (q === 2 || q === 4 || q === 5) {
      assert(hasSkip === true, 'V4.3 Phase B: Optional step ' + q + '/5 includes 건너뛰기 option');
    }
    if (q === 3) {
      assert(nonSkip.every(o => !/쿠폰|할인권|할인/.test(o.text)), 'V4.3 Phase B: Step 3/5 first Alimtalk options have 0 coupon/discount words');
    }
    if (q === 5) {
      assert(nonSkip.every(o => !!o.suggestedDate && !!o.suggestedTime24), 'V4.3 Phase B: Step 5/5 options include smart suggestedDate & suggestedTime24');
    }
  }

  // Logo asset, Gomawar brand identity, theme palette & KGM split-sheet UI checks
  assert(fs.existsSync(path.join(ROOT, 'assets', 'gomawar-logo.png')), 'V4.3 Asset: assets/gomawar-logo.png exists');
  assert(botHtml.includes('<div class="kgm-sender-name">고마워</div>') && botHtml.includes('고마워톡 전담 매니저'), 'V4.6 Brand: Official manager name 고마워 in chat bubbles & intro copy applied');
  assert(botHtml.includes('border-radius: 50%') && botHtml.includes('object-fit: cover') && botHtml.includes('overflow: hidden'), 'V4.3 Logo: Circular clipping rules prevent any dark rectangular corners');
  assert(botHtml.includes('#F5F4F9') && botHtml.includes('#6342E8') && botHtml.includes('#2C3553') && botHtml.includes('#F2EEFF') && botHtml.includes('#5336D6'), 'V4.3 Theme: Gomawar logo-harmonized lavender/violet/navy color system applied');
  assert(botHtml.includes('id="kgm-workspace"') && botHtml.includes('id="chat-stream"') && botHtml.includes('id="bottom-action-sheet"'), 'V4.3 Layout: Top #chat-stream + Bottom #bottom-action-sheet 2-zone split present');
  assert(botHtml.includes('id="btn-phase-a-confirm"') && botHtml.includes('이 방향으로 고마워톡 내용 채우기 →') && botHtml.includes('보완·추가할 내용을 적어주세요...') && !botHtml.includes('내용 조금 수정·보완하기'), 'V4.4.1 Phase A: Single confirm CTA + text-only Gemini revision chat bar (old revise toggle removed)');
  assert(botHtml.includes('id="sheet-edit-textarea"') && botHtml.includes('id="btn-sheet-phase-b-next"') && botHtml.includes("const nextLabel = '다음 (' + qNum + '/5) →';"), 'V4.3 Phase B: Pick-and-Edit drawer & single [다음 (N/5) →] CTA implemented');
  assert(botHtml.includes('ST.stage === \'mode\' || ST.stage === \'brain\' || ST.stage === 3 || ST.stage === \'quick\'') && botHtml.includes('if (bar) bar.hidden = true;'), 'V4.3 Single CTA: Legacy #sticky-cta-bar is strictly hidden in KGM stages (0 duplicate buttons)');

  // [9] V4.3.1 / V4.6: KGM Proportional Text-Length Pacing (calcBubblePacing), 3-Act Intro Staging & Delayed Bottom-Sheet Slide-Up
  logs.push('\n[9] V4.3.1/V4.6: KGM Proportional Typing Pacing (calcBubblePacing), 3-Act Non-Blocking Intro & Delayed Bottom-Sheet');
  assert(botHtml.includes('is-intro-staging') && botHtml.includes('is-intro-act1') && botHtml.includes('scalePacingMs(350)') && botHtml.includes('scalePacingMs(250)'), 'V4.6 Intro: 3-act non-blocking choreography (0.0s logo -> 0.35s bubble+0.25s dots -> 0.85s fade-up) present');
  assert(botHtml.includes('is-sheet-hidden') && botHtml.includes('0.32s cubic-bezier(0.22, 1, 0.36, 1)') && botHtml.includes('function calcBubblePacing(') && botHtml.includes('function cancelActiveChatSequence()') && botHtml.includes('window.__GMT_FAST_CHAT === true'), 'V4.3.1 Pacing: calcBubblePacing, cancelActiveChatSequence(chatSeqId), delayed 0.32s sheet slide-up & __GMT_FAST_CHAT flag present');

  const pacingMatch = botHtml.match(/function getPlainBubbleLength\(html\) \{[\s\S]*?function calcBubblePacing\(bubbles\) \{[\s\S]*?\n\}/);
  assert(!!pacingMatch, 'V4.3.1 Pacing: getPlainBubbleLength & calcBubblePacing extracted cleanly');
  const pacingApi = new Function(pacingMatch[0] + '\nreturn { getPlainBubbleLength, calcBubblePacing };')();

  // Verify HTML tag & whitespace stripping
  const plainLenTest = pacingApi.getPlainBubbleLength('<span class="kw-accent">안녕하세요!</span> 고마워예요.');
  assert(plainLenTest === 12, 'V4.3.1 Pacing: getPlainBubbleLength strips HTML tags & whitespace (' + plainLenTest + ' === 12)');

  // Short vs Long 2-bubble comparison
  const shortPair = pacingApi.calcBubblePacing([
    '안녕하세요! <span class="kw-accent">고마워</span>예요.',
    '무엇을 도와드릴까요?'
  ]);
  const longPair = pacingApi.calcBubblePacing([
    '<div class="chat-summary-chip">✨ PC 조립 · 맞춤 견적</div><div>용산에서 PC 조립 전문가로 활동하시며 전국 어디서나 맞춤 PC 견적을 문의받고 견적서를 자동으로 발송하는 카톡 CRM을 구상하셨군요!</div>',
    '파트너님, 제가 정리한 <span class="kw-accent">이 캠페인 방향</span>이 맞으신가요? 보완하고 싶은 점이 있다면 편하게 더 말씀해 주세요!'
  ]);

  assert(shortPair.steps[0].firstTypingMs >= 750 && shortPair.steps[0].firstTypingMs <= 1100, 'V4.3.1 Pacing: Short 1st bubble typing stays in 750~1100ms (' + shortPair.steps[0].firstTypingMs + 'ms)');
  assert(longPair.steps[0].firstTypingMs > shortPair.steps[0].firstTypingMs && longPair.steps[0].firstTypingMs <= 1500, 'V4.3.1 Pacing: Long 1st bubble typing (' + longPair.steps[0].firstTypingMs + 'ms) > short (' + shortPair.steps[0].firstTypingMs + 'ms), capped at 1500ms');
  assert(shortPair.steps[1].preDotsPauseMs === 280 && longPair.steps[1].preDotsPauseMs === 280, 'V4.3.1 Pacing: 280ms breathing pause before 2nd bubble dots');
  assert(shortPair.steps[1].nextDotsMs >= 950 && shortPair.steps[1].nextDotsMs <= 1250, 'V4.3.1 Pacing: Short 1st->2nd bubble nextDotsMs ~1.0s (' + shortPair.steps[1].nextDotsMs + 'ms)');
  assert(longPair.steps[1].nextDotsMs >= 2200 && longPair.steps[1].nextDotsMs <= 2600 && longPair.steps[1].nextDotsMs > shortPair.steps[1].nextDotsMs, 'V4.3.1 Pacing: Long Phase A briefing nextDotsMs gives 2.2~2.6s reading time (' + longPair.steps[1].nextDotsMs + 'ms)');
  assert(shortPair.sheetDelayMs >= 550 && longPair.sheetDelayMs > shortPair.sheetDelayMs && longPair.sheetDelayMs <= 1500, 'V4.3.1 Pacing: Bottom-sheet delay scales with last bubble length (' + shortPair.sheetDelayMs + 'ms < ' + longPair.sheetDelayMs + 'ms)');

  // [10] V4.4: Header Mode Separation, Gemini Auto-Expanding Chat Bar, 1.35s Transition Bridge & Clean Phase B Separation
  logs.push('\n[10] V4.4: Header Mode Separation, Gemini Slim Chat Bar, 1.35s Bridge & Clean Phase B Separation');
  const phaseAInputFnMatch = botHtml.match(/function renderBottomSheetPhaseAInput\(mode\) \{[\s\S]*?\r?\n\}\r?\n\r?\nfunction renderBottomSheetPhaseAConfirm/);
  const phaseAInputFnSrc = phaseAInputFnMatch ? phaseAInputFnMatch[0] : '';
  assert(!!phaseAInputFnSrc, 'V4.4 Phase A: renderBottomSheetPhaseAInput extracted cleanly');
  assert(!phaseAInputFnSrc.includes('편하게 말하거나 적어주세요') && !phaseAInputFnSrc.includes('고마워에게 이야기 전달하기 →') && !phaseAInputFnSrc.includes('brain-char-count') && !phaseAInputFnSrc.includes('btn-brain-voice'), 'V4.4 Phase A: 4 legacy bloat elements (top label, 0자 badge, wide voice button, wide submit button) completely removed');
  assert(botHtml.includes('class="gemini-chat-bar"') && botHtml.includes('고마워에게 편하게 적어주세요...') && !botHtml.includes('id="btn-gemini-mic"') && botHtml.includes('id="btn-gemini-send"') && botHtml.includes('function syncGeminiChatBarHeight('), 'V4.4.1 Gemini Bar: .gemini-chat-bar, text-focused placeholder, circular #btn-gemini-send (no mic) & auto-resize helper present');
  assert(botHtml.includes('min-height: 50px;') && botHtml.includes('border-radius: 26px;') && botHtml.includes('max-height: 132px;') && botHtml.includes('.gemini-chat-bar.is-multiline') && botHtml.includes('border-radius: 20px;'), 'V4.4 Gemini Bar CSS: 50px pill (26px radius) -> auto-expand up to 132px (20px radius) styled');
  assert(botHtml.includes('💡 예시 보기 ') && botHtml.includes('📋 업종 목록에서 고르기') && phaseAInputFnSrc.includes('!ST.phaseAHasSubmitted'), 'V4.4 Phase A Helpers: First-turn-only [💡 예시 보기 ▾] & [📋 업종 목록에서 고르기] pills vanish permanently after 1st submit');
  assert(botHtml.includes('id="kgm-chat-header"') && botHtml.includes('id="hdr-process-nav"') && botHtml.includes('● 방향 잡기') && botHtml.includes('고마워톡 채우기 1~5') && botHtml.includes('function renderHeaderProcessBar()'), 'V4.6 Header Modes: #kgm-chat-header uses 2-step process navigator (방향 잡기 -> 고마워톡 채우기 1~5 -> 완료)');
  assert(botHtml.includes('id="phase-bridge-overlay"') && botHtml.includes('✓ 방향 잡기 완료') && botHtml.includes('이제 고마워톡 내용 5가지만 골라 채워볼까요?') && botHtml.includes('추천 보기를 톡 누르고, 내 사업장에 맞게 살짝 다듬기만 하면 끝나요.') && botHtml.includes('showPhaseTransitionBridge(1850)'), 'V4.4.2 Transition Bridge: 1.85s #phase-bridge-overlay with all 3 finalized copy lines present');
  const proceedFnMatch = botHtml.match(/async function proceedFromBrainBriefingToPinpointQ\(\) \{[\s\S]*?\n\}/);
  const proceedFnSrc = proceedFnMatch ? proceedFnMatch[0] : '';
  assert(proceedFnSrc.includes('ST.phaseAChatSnapshotHtml') && proceedFnSrc.includes('showPhaseTransitionBridge(1850)') && proceedFnSrc.includes('resetChatStream();') && proceedFnSrc.includes('jumpToInterviewQuestion(1);'), 'V4.4.2 Clean Phase B Entry: Snapshots Phase A chat, plays 1.85s bridge, clears #chat-stream, starts cleanly at 1/5');
  const phaseBFnMatch = botHtml.match(/function renderBottomSheetPhaseB\(qNum, existingOverride, opts\) \{[\s\S]*?\r?\n\}\r?\n\r?\nasync function submitPhaseBAnswer/);
  const phaseBFnSrc = phaseBFnMatch ? phaseBFnMatch[0] : '';
  assert(phaseBFnSrc.includes("sh.classList.remove('is-gemini-dock')") && !phaseBFnSrc.includes('gemini-chat-bar') && !phaseBFnSrc.includes('btn-gemini-send'), 'V4.4 Phase B Isolation: Gemini chat bar is 100% excluded from Phase B 1/5~5/5');
  assert(botHtml.includes('function restorePhaseAConfirmFromPhaseB()') && botHtml.includes('restorePhaseAConfirmFromPhaseB();') && botHtml.includes('#mobile-shell.is-kgm-active.is-phase-b .flt-launcher') && botHtml.includes('padding-right: 44px;'), 'V4.4 Back-Restore & Non-Overlap: 1/5 back restores Phase A confirm state cleanly & #flt-launcher keeps 0% chat overlap');

  // [11] V4.4.1+: toCleanDisplayText ([object Object] 0%), Phase B Top Recommended + scrollTop=0 & Cache-Busting ?v=4.6.0
  logs.push('\n[11] V4.4.1+: [object Object] Eradication (toCleanDisplayText), Phase B Compact Header + Scroll-Top & ?v=4.6.0');
  assert(/engines\/RagInterviewEngine\.js\?v=4\.(?:4\.1|5\.0|6\.0)/.test(botHtml), 'V4.6 Cache Bust: RagInterviewEngine.js loaded with version query');
  assert(typeof engBox.RagInterviewEngine.toCleanDisplayText === 'function' && typeof Consult.toCleanDisplayText === 'function', 'V4.4.1 Normalizer: toCleanDisplayText exported on RagInterviewEngine & Consult');

  const toClean = engBox.RagInterviewEngine.toCleanDisplayText;
  assert(toClean({ icon: '📋', text: '수학 공부방 신청' }) === '수학 공부방 신청', 'V4.4.1 Normalizer: Extracts .text from pill object cleanly');
  assert(toClean({ question: '자녀 학년이 어떻게 되나요?', options: ['초등', '중등', '고등'] }) === "자녀 학년이 어떻게 되나요? — '초등' / '중등' / '고등'", 'V4.4.1 Normalizer: Formats q2 question+options object cleanly');
  assert(toClean({ days: [1, 3], label: '1일 · 3일 뒤 연속 발송', message_hint: '첫 방문 무료 체험 안내' }).includes('첫 방문 무료 체험 안내'), 'V4.4.1 Normalizer: Formats q4 interval object cleanly');
  assert(toClean({ date: '2026-12-20', time: '10:00', message: '입시 설명회 당일 안내' }) === '2026-12-20 10:00 — 입시 설명회 당일 안내', 'V4.4.1 Normalizer: Formats q5 date+time+message object cleanly');
  assert(toClean([{ label: '항목 A' }, { body: '항목 B' }]) === '항목 A · 항목 B', 'V4.4.1 Normalizer: Flattens nested object array cleanly');
  assert(toClean({}, '기본 문구') === '기본 문구' && !toClean({ a: {} }).includes('[object Object]'), 'V4.4.1 Normalizer: Empty/unknown object never yields [object Object]');

  // Test buildFlowPills with object-shaped pills (exact production root cause!)
  const objPills = Consult.buildFlowPills({
    pills: [
      { icon: '📋', text: '수학 공부방 신청' },
      { icon: '💬', text: '즉시 첫 알림톡' },
      { icon: '⏰', text: '후속 맞춤 광고' }
    ]
  });
  assert(objPills.length === 3 && objPills.every(p => p.text && !p.text.includes('[object Object]')), 'V4.4.1 Summary Chips: buildFlowPills handles {icon, text} objects with 0 [object Object]');

  // Test localSummary & assembleCampaign with object-typed q2/q4/q5 + object-typed customScenarioData.pills
  const objSummaryCtx = {
    sectorId: 'academy',
    subIndustry: '수학 공부방',
    flowId: 'CUSTOM_AI_FLOW',
    customScenarioData: {
      flowId: 'CUSTOM_AI_FLOW',
      isCustomScenario: true,
      flowTitle: '수학 공부방 맞춤 자동 카톡',
      pills: [
        { icon: '📋', text: '수학 공부방 신청' },
        { icon: '💬', text: '즉시 첫 알림톡' },
        { icon: '⏰', text: '후속 맞춤 광고' }
      ]
    },
    answers: {
      1: { title: '중등 수학 내신 완성 체험 수업 모집' },
      2: { question: '자녀 학년이 어떻게 되나요?', options: ['초등 고학년', '중학생', '고등학생'] },
      3: { body: '[수학 공부방] 파트너님 체험 수업 신청이 접수되었어요.' },
      4: { days: [1, 3], label: '1일 · 3일 뒤 연속 발송', message_hint: '학습 진단표와 수강 혜택 안내' },
      5: { date: '2026-12-20', time: '10:00', message: '겨울방학 특강 설명회 입장 안내' }
    }
  };
  const objSum = Consult.localSummary(objSummaryCtx);
  const objSumJson = JSON.stringify(objSum);
  assert(!objSumJson.includes('[object Object]') && objSum.formQ.includes('자녀 학년이 어떻게 되나요?') && objSum.intervalAuto.includes('학습 진단표') && objSum.dateReserve.includes('2026-12-20'), 'V4.4.1 localSummary: Object-shaped q1~q5 answers produce 0 [object Object] and readable Korean summary');

  const objMaster = Consult.assembleCampaign(null, objSummaryCtx);
  assert(!JSON.stringify(objMaster).includes('[object Object]'), 'V4.4.1 assembleCampaign: Serialized CampaignMaster payload contains 0 [object Object]');

  // Runtime DOM test of renderStage5SummaryCard with object-shaped q1~q5 + {icon, text} pills
  const sumCardFnMatch = botHtml.match(/const SUM_ROWS_META = \[[\s\S]*?function renderStage5SummaryCard\(\) \{[\s\S]*?\r?\n\}/);
  assert(!!sumCardFnMatch, 'V4.4.1 Summary UI: renderStage5SummaryCard extracted cleanly');
  const mockHeroEl = { style: {}, innerHTML: '' };
  const mockItemsWrap = { innerHTML: '' };
  const mockBrandBar = { innerHTML: '' };
  const mockST5 = {
    isSubmitting: false, isSubmitted: false,
    sectorId: 'academy', subIndustry: '수학 공부방', flowId: 'CUSTOM_AI_FLOW',
    customScenarioInput: '중등 수학 내신 체험 모집',
    customScenarioData: objSummaryCtx.customScenarioData,
    customFlows: null,
    answers: objSummaryCtx.answers,
    skipFormQuestion: false,
    intervalConfig: { enabled: true, preset: 'D1_D3', label: '1일 · 3일 뒤 연속 발송', days: [1, 3] },
    dateReservation: { mode: 'ONCE', date: '2026-12-20', time24: '10:00', timeKo: '오전 10:00', message_hint: '겨울방학 특강 설명회 입장 안내' },
    summary: null, summaryOpenIdx: 2, summaryEditIdx: 0,
    brandAssets: { primaryColor: '#182232', colorThemeLabel: '차콜 네이비', logoBase64: null, photos: [] }
  };
  const renderSumRunner = new Function(
    'ST', 'Consult', 'toCleanDisplayText', 'normalizeAnswersMap', '$', '$$', 'esc', 'renderStage5PinnedNotes',
    sumCardFnMatch[0] + '\nreturn renderStage5SummaryCard;'
  )(
    mockST5,
    Consult,
    toClean,
    raw => ({ 1: toClean(raw[1], ''), 2: toClean(raw[2], ''), 3: toClean(raw[3], ''), 4: toClean(raw[4], ''), 5: toClean(raw[5], '') }),
    sel => sel === '#summary-hero-card' ? mockHeroEl : (sel === '#summary-items-wrap' ? mockItemsWrap : (sel === '#summary-brand-bar' ? mockBrandBar : null)),
    () => [],
    s => String(s == null ? '' : s),
    () => {}
  );
  renderSumRunner();
  assert(!mockHeroEl.innerHTML.includes('[object Object]') && !mockItemsWrap.innerHTML.includes('[object Object]'), 'V4.4.1 Summary UI Runtime: 0 [object Object] in #summary-hero-card chips & #summary-items-wrap accordions');
  assert(mockHeroEl.innerHTML.includes('📋 자녀 학년이 어떻게 되') && mockHeroEl.innerHTML.includes('💬 [수학 공부방]') && mockHeroEl.innerHTML.includes('⏰ 1일 · 3일 뒤'), 'V4.4.1 Summary UI Runtime: All 3 hero chips (📋, 💬, ⏰) render clean Korean copy from object answers');

  // Phase B layout & scroll-top structural verification
  assert(botHtml.includes('max-height: calc(100dvh - 175px);') && botHtml.includes('#mobile-shell.is-phase-b #chat-stream') && botHtml.includes('#mobile-shell.is-phase-b #chat-stream .chat-date-pill'), 'V4.4.1 Phase B CSS: Compact question bubble (no date capsule) + max-height: calc(100dvh - 175px) bottom sheet applied');
  assert(botHtml.includes('phaseBEditDrawerOpen: false') && phaseBFnSrc.includes('resetPhaseBSheetScrollTop()') && !phaseBFnSrc.includes('sb.scrollTop = sb.scrollHeight') && !phaseBFnSrc.includes('.focus()') && !phaseBFnSrc.includes('scrollIntoView'), 'V4.4.1 Phase B Scroll: Edit drawer closed on entry, scrollTop=0 enforced, 0 auto-focus/scrollIntoView/scrollHeight hijacks');
  for (let q = 1; q <= 5; q++) {
    const pb = Consult.buildPhaseBStepOptions(q, { sectorId: 'academy', subIndustry: '수학 공부방', prefilledAnswer: '중등 수학 체험 모집' });
    assert(pb.options[0] && pb.options[0].isRecommended === true && pb.options[0].badge.includes('추천 1'), 'V4.4.1 Phase B Step ' + q + '/5: Recommended option strictly pinned at index 0');
  }

  // [12] V4.4.2: KGM-style Right-Eye Wink -> 3x Palm Wave Logo Micro-Animation (#auth-gate & #phase-bridge-overlay) + 1,850ms Bridge Sync
  logs.push('\n[12] V4.4.2: Gomawar Character Logo Wink -> 3x Palm Wave Animation & 1,850ms Bridge Sync');
  const handPngPath = path.join(ROOT, 'assets', 'gomawar-hand-only.png');
  assert(fs.existsSync(handPngPath), 'V4.4.2 Asset: assets/gomawar-hand-only.png transparent hand layer exists');
  const handBuf = fs.readFileSync(handPngPath);
  const handW = handBuf.readUInt32BE(16);
  const handH = handBuf.readUInt32BE(20);
  const handColorType = handBuf[25];
  assert(handBuf[0] === 0x89 && handBuf[1] === 0x50 && handW === 256 && handH === 256 && handColorType === 6, 'V4.4.2 Asset: gomawar-hand-only.png is valid 256x256 RGBA PNG (' + handW + 'x' + handH + ', type ' + handColorType + ')');

  assert(botHtml.includes('.gomawar-anim-logo') && botHtml.includes('background: #C9ACFF;') && botHtml.includes('transform-origin: 52% 84%;') && botHtml.includes('transform: scale(0.94);'), 'V4.4.2 CSS: .gomawar-anim-logo exact #C9ACFF bg, 52% 84% wrist pivot & 0.94 safe scale applied');
  assert(botHtml.includes('@keyframes gomawarRightWink') && botHtml.includes('@keyframes gomawarPalmGreet') && botHtml.includes('scale(1.03) rotate(2deg)') && botHtml.includes('rotate(14deg)') && botHtml.includes('rotate(-11deg)') && botHtml.includes('rotate(13deg)') && botHtml.includes('rotate(-8deg)') && botHtml.includes('rotate(4deg)'), 'V4.4.2 Keyframes: Right-eye wink + 3x palm wave choreography keyframes complete');
  assert(botHtml.includes('class="rex-avatar-wrap gomawar-anim-logo" id="rex-intro-avatar"') && botHtml.includes('class="phase-bridge-logo gomawar-anim-logo" id="phase-bridge-logo"') && botHtml.includes('class="kakao-auth-logo gomawar-anim-logo is-greeting-loop" id="kakao-auth-logo"'), 'V4.6 Targets: Animated logo mounted on #rex-intro-avatar (80px), #phase-bridge-logo (64px) & #kakao-auth-logo (72px infinite loop)');
  const animLogoDomCount = (botHtml.match(/class="[^"]*\bgomawar-anim-logo\b[^"]*"/g) || []).length;
  assert(animLogoDomCount === 3, 'V4.6 Scope: Exactly 3 animated logo containers (#auth-gate, #phase-bridge-overlay & #kakao-auth-overlay, got ' + animLogoDomCount + ')');
  assert((botHtml.match(/assets\/gomawar-hand-only\.png\?v=4\.6\.0/g) || []).length === 3, 'V4.6 Cache Bust: All 3 animated logos reference assets/gomawar-hand-only.png?v=4.6.0');
  assert((botHtml.match(/<ellipse cx="149\.6" cy="152" rx="10\.2" ry="9\.4" fill="#FFFFFF"\/>/g) || []).length === 3 && (botHtml.match(/stroke="#314064"/g) || []).length === 3, 'V4.6 Wink Overlay: Pixel-matched right-eye mask (149.6, 152) & #314064 wink arc mounted in all 3 hand groups');
  assert(botHtml.includes('function triggerGomawarLogoAnim(logoEl)') && botHtml.includes("triggerGomawarLogoAnim($('#rex-intro-avatar'))") && botHtml.includes("triggerGomawarLogoAnim($('#phase-bridge-logo'))") && botHtml.includes('introAvatar.onclick = () => triggerGomawarLogoAnim(introAvatar)'), 'V4.4.2 Triggers: Auto-play on intro & bridge open + tap/click replay on intro avatar wired');
  assert(botHtml.includes('var(--bridge-ms, 1850ms)') && botHtml.includes('|| 1850;') && botHtml.includes('showPhaseTransitionBridge(1850)') && !botHtml.includes('1350'), 'V4.4.2 Bridge Sync: Phase bridge duration & progress bar synced to 1,850ms (0 legacy 1350ms left)');
  const smallAvatarFnMatch = botHtml.match(/function getManagerAvatarSvg\(size\) \{[\s\S]*?\n\}/);
  assert(!!smallAvatarFnMatch && smallAvatarFnMatch[0].includes('assets/gomawar-logo.png') && !smallAvatarFnMatch[0].includes('gomawar-anim-logo'), 'V4.4.2 Static Small Avatars: 36px header & chat bubble avatars remain static gomawar-logo.png');

  logs.push('\n=== V4.0 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V4.0 TEST CRASH:', err);
  process.exit(1);
});
