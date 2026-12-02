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
    ['200\uB9CC', 'legacy-200m']
  ];
  forbiddenChecks.forEach(([word, tag]) => {
    assert(allCode.indexOf(word) === -1, '0 occurrences of forbidden term (' + tag + ') across code & data');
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

  // [2] Phase 1: KGM Intro, Draft Recovery & Local 3-Tier Prepass
  logs.push('\n[2] Phase 1: KGM Rex Intro, Smart Resume & Local 3-Tier Prepass');
  assert(botHtml.includes('안녕하세요! 캠페인 고민을 함께 들어드리는 고마워톡 전담 매니저예요.'), 'Phase 1: Rex welcome speech bubble copy present');
  assert(botHtml.includes('우리 브랜드 맞춤 자동 카톡,<br>가볍게 이야기 나누며 시작해 볼까요?'), 'Phase 1: 25px friendly headline present');
  assert(botHtml.includes('누르면 이렇게 진행돼요') && botHtml.includes('평소 말하듯 편하게 이야기하기') && botHtml.includes('약 2분') && botHtml.includes('전담 전문가 검수 및 초기 초안 세팅') && botHtml.includes('내 카카오톡으로 완성 링크 도착') && botHtml.includes('직접 수정 가능'), 'Phase 1: 3-row reassurance card with badges present');
  assert(botHtml.includes('id="btn-resume-draft"') && botHtml.includes('대화 이어하기 →') && botHtml.includes('이전에 작성하던 내역부터 바로 이어갑니다') && botHtml.includes('처음부터 새로 하기'), 'Phase 1: Smart resume draft button & start-fresh link present');
  assert(botHtml.includes('카카오로 3초 만에 시작하기'), 'Phase 1: Kakao 3-second start button copy present');
  assert(botHtml.includes('id="btn-quick-test-lead"') && botHtml.includes('id="btn-quick-test-starter"') && botHtml.includes('id="btn-quick-test-pro"') && botHtml.includes('id="btn-admin-open-proposal"'), 'Phase 1: Local 3-tier 1-click prepass bar & Proposal developer shortcut present');

  // [3] Phase 2 & 3 Engine Runtime Tests (RagInterviewEngine.Consult)
  logs.push('\n[3] Phase 2 & 3: Brain-Dump Consulting & Partner Quick-Message Engine');
  const lsStore = {};
  const engBox = {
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

  // [5] Phase 3 Voice Recognition Safety + Phase 1/2/3/4 InterviewBot & Proposal UI Runtime Checks
  logs.push('\n[5] Phase 3 Voice Safety & Phase 4 PC Split-Screen 4-SVG Showcase');
  assert(botHtml.includes('window.SpeechRecognition || window.webkitSpeechRecognition') && botHtml.includes("rec.lang = 'ko-KR'"), 'Phase 3: Zero-cost browser SpeechRecognition (ko-KR) implemented');
  assert(botHtml.includes('듣고 있어요... 말씀이 끝나면 한 번 더 눌러주세요') && botHtml.includes('직접 적기 막막해요 — 업종 목록에서 골라 시작할래요 →'), 'Phase 3: Voice listening prompt & sector fallback link present');

  // Runtime test of toggleVoiceInput when SpeechRecognition is unsupported vs supported
  const voiceCode = botHtml.match(/const VOICE_CTRL = \{[\s\S]*?function toggleVoiceInput\(targetId, btnEl, statusEl\) \{[\s\S]*?\n\}/)[0];
  let lastToast = '';
  const mockTa = { value: '기존 내용', dispatchEvent: () => {} };
  const mockStatus = { hidden: true };
  const mockBtn = { id: 'btn-brain-voice', classList: { add: () => {}, remove: () => {} }, querySelector: () => ({ textContent: '' }) };

  // Case A: Unsupported browser -> graceful toast, no exception
  const voiceUnsupported = new Function('window', 'document', 'showBotToast', 'Event', voiceCode + '\nreturn { isSpeechRecognitionSupported, toggleVoiceInput, stopVoiceInput };')(
    {}, { getElementById: () => mockTa }, msg => { lastToast = msg; }, function Ev(t) { this.type = t; }
  );
  const resUnsup = voiceUnsupported.toggleVoiceInput('brain-dump-textarea', mockBtn, mockStatus);
  assert(resUnsup.started === false && resUnsup.supported === false && lastToast.includes('키보드'), 'Phase 3: Unsupported browser gracefully shows keyboard voice toast with 0 errors');

  // Case B: Supported browser -> starts recognition & appends spoken Korean transcript cleanly
  let createdRec = null;
  function MockSpeechRec() {
    createdRec = this;
    this.start = () => {};
    this.stop = () => {};
  }
  const voiceSupported = new Function('window', 'document', 'showBotToast', 'Event', voiceCode + '\nreturn { isSpeechRecognitionSupported, toggleVoiceInput, stopVoiceInput };')(
    { webkitSpeechRecognition: MockSpeechRec }, { getElementById: () => mockTa }, msg => { lastToast = msg; }, function Ev(t) { this.type = t; }
  );
  const resSup = voiceSupported.toggleVoiceInput('brain-dump-textarea', mockBtn, mockStatus);
  assert(resSup.started === true && createdRec && createdRec.lang === 'ko-KR' && mockStatus.hidden === false, 'Phase 3: Supported browser starts ko-KR SpeechRecognition & shows listening bar');
  createdRec.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: '가을 이벤트 쿠폰 발송' } }] });
  assert(mockTa.value === '기존 내용 가을 이벤트 쿠폰 발송', 'Phase 3: Voice transcript appends naturally to textarea');
  voiceSupported.stopVoiceInput();
  assert(mockStatus.hidden === true, 'Phase 3: stopVoiceInput cleanly resets listening status');

  // Phase 4 PC Split-Screen 4-SVG Showcase Checks in BOTH InterviewBot.html & Proposal.html
  const showcaseMustHave = [
    '@media (min-width: 1024px)',
    'GOMAWARTALK INTERACTIVE FRONT-END',
    '단순 신청폼을 넘어,<br>우리 회사에 딱 맞춘 미니 프로그램으로 고객을 모으세요',
    '고객이 직접 눌러보고 진단한 결과가 카카오톡 맞춤 메시지로 1초 만에 이어집니다.',
    '🧮 실시간 자동 견적 계산기',
    '🩺 1분 자가진단 &amp; 맞춤 처방전',
    '🏃 챌린지 · 출석 스탬프 보드',
    '🎯 미니 게임 · 현장 QR 1초 접수',
    '🛠️ 우리 회사 전용 앞단 프로그램 제작 상담받기 →',
    'id="btn-pc-custom-consult"',
    'openCustomConsultFromPcShowcase'
  ];
  showcaseMustHave.forEach(s => {
    assert(botHtml.includes(s), 'Phase 4 InterviewBot.html contains PC showcase element: ' + s.slice(0, 38));
    assert(propHtml.includes(s), 'Phase 4 Proposal.html contains PC showcase element: ' + s.slice(0, 38));
  });
  assert(botHtml.includes('#mobile-shell .flt-launcher') && propHtml.includes('.pc-app-frame .flt-launcher'), 'Phase 4: PC fixed overlays scoped safely inside right app frame in both pages');

  // [6] Runtime Verification of Proposal.html PC Showcase -> VIP Custom Consult Tab & InterviewBot Draft Persistence
  logs.push('\n[6] Runtime Verification: Proposal PC Showcase CTA & InterviewBot Draft Resume');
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
  pBox.PROPOSAL.setPcShowcaseSlide(2);
  assert(pEls['#pc-svg-caption'].innerHTML.includes('달성 리워드 혜택 광고 자동 발송') && pEls['#pc-svg-caption'].innerHTML.includes('3 / 4'), 'Phase 4 Runtime: setPcShowcaseSlide(2) updates caption & slide counter cleanly');
  pBox.PROPOSAL.openCustomConsultFromPcShowcase();
  assert(pEls['#flt-sheet-backdrop'].hidden === false && pEls['#flt-panel-vip'].hidden === false && pEls['#flt-panel-qa'].hidden === true, 'Phase 4 Runtime: Clicking PC showcase CTA opens #flt-sheet directly on 맞춤구축 상담(vip) tab');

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

  logs.push('\n=== V4.0 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V4.0 TEST CRASH:', err);
  process.exit(1);
});
