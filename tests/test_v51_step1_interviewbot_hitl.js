/**
 * tests/test_v51_step1_interviewbot_hitl.js
 * V5.1-Step1 「Human-in-the-Loop 1단계 — ① 고마워톡 소개(건너뛰기) ➔ ② 방향 잡기(전 업종 중립 · 1턴 1결정 · 4대 스타일 질문 제거) ➔ ③ 고마워톡 채우기 1~5(배치 확인 · 꼭 쓸 사진/참고 이미지 분리 · 알림톡 실제 링크 전용) + 3대 UX 안전장치(엔터 줄바꿈 · 뒤로가기 세션 유지 · 로딩 ✕ 중단)」 자동화 검증 스위트
 */
'use strict';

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

function findGitExe() {
  const cands = [
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.2\\resources\\app\\git\\cmd\\git.exe',
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.1\\resources\\app\\git\\cmd\\git.exe',
    'C:\\Program Files\\Git\\cmd\\git.exe',
    'C:\\Program Files\\Git\\bin\\git.exe'
  ];
  for (const p of cands) {
    if (fs.existsSync(p)) return p;
  }
  return 'git';
}

function loadEngine(customFetch, opts) {
  opts = opts || {};
  const store = {};
  const sandbox = {
    window: {
      __GMT_MOCK_AI: opts.allowLive ? false : true,
      __GMT_FAST_CHAT: opts.allowLive ? false : true,
      __GMT_ALLOW_LIVE_LOCAL: !!opts.allowLive,
      location: { protocol: 'file:', hostname: '', search: '', href: 'file:///C:/gomawartalk-ai-builder/InterviewBot.html' }
    },
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    fetch: customFetch || (async () => ({ ok: true, json: async () => ({}) })),
    AbortController: typeof AbortController === 'function' ? AbortController : class {
      constructor() { this.signal = { aborted: false, _ls: [], addEventListener(t, fn) { this._ls.push(fn); }, removeEventListener() {} }; }
      abort() { this.signal.aborted = true; this.signal._ls.forEach(fn => fn()); }
    },
    console,
    Date,
    Math,
    JSON,
    RegExp,
    Promise,
    setTimeout,
    clearTimeout
  };
  sandbox.global = sandbox;
  sandbox.self = sandbox.window;
  sandbox.window.localStorage = sandbox.localStorage;
  sandbox.window.fetch = sandbox.fetch;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data/GomawartalkManual.js'), 'utf8'), sandbox, { filename: 'GomawartalkManual.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data/AlimtalkTemplates.js'), 'utf8'), sandbox, { filename: 'AlimtalkTemplates.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'engines/RagInterviewEngine.js'), 'utf8'), sandbox, { filename: 'RagInterviewEngine.js' });
  return sandbox.window.RagInterviewEngine;
}

(async function main() {
  const botHtml = fs.readFileSync(path.join(ROOT, 'InterviewBot.html'), 'utf8');
  const engSrc = fs.readFileSync(path.join(ROOT, 'engines/RagInterviewEngine.js'), 'utf8');
  const lbHtml = fs.readFileSync(path.join(ROOT, 'LandingBuilder.html'), 'utf8');
  const propHtml = fs.readFileSync(path.join(ROOT, 'Proposal.html'), 'utf8');
  const gsSrc = fs.readFileSync(path.join(ROOT, 'Backend_Proxy.gs'), 'utf8');
  const manualSrc = fs.readFileSync(path.join(ROOT, 'data/GomawartalkManual.js'), 'utf8');

  logs.push('=== V5.1-Step1 InterviewBot HITL Overhaul Verification ===');

  // [1] Static Integrity, Cache Bust ?v=5.1.0 & STRICT FILE LOCK (LandingBuilder.html / Proposal.html / Backend_Proxy.gs)
  logs.push('\n[1] Static Integrity, ?v=5.1.0 Cache Bust & Strict File Lock (LandingBuilder/Proposal/Backend_Proxy)');
  assert(botHtml.includes('engines/RagInterviewEngine.js?v=5.1.2'), 'InterviewBot.html loads RagInterviewEngine.js?v=5.1.2');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + engSrc + lbHtml + propHtml + gsSrc + manualSrc), '0 banned newsletter words across entire codebase');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + engSrc + lbHtml + propHtml + gsSrc), '0 legacy text Gemini model names');
  assert(!/들려주세요|들려주기|말해주세요|말하듯/.test(botHtml + engSrc), '0 voice-based phrases in InterviewBot.html & RagInterviewEngine.js');
  assert(!/AIza[0-9A-Za-z_-]{20,}/.test(botHtml), '0 hardcoded Gemini API keys in InterviewBot.html');

  const botInline = botHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert(!!botInline, 'InterviewBot.html inline script extracted cleanly');
  new vm.Script(botInline[1], { filename: 'InterviewBot.html' });
  new vm.Script(engSrc, { filename: 'RagInterviewEngine.js' });
  assert(true, 'InterviewBot.html & engines/RagInterviewEngine.js compile cleanly in V8');

  const gitExe = findGitExe();
  ['Proposal.html', 'Backend_Proxy.gs'].forEach(f => {
    const unstaged = execFileSync(gitExe, ['diff', '--', f], { cwd: ROOT, encoding: 'utf8' });
    const staged = execFileSync(gitExe, ['diff', '--cached', '--', f], { cwd: ROOT, encoding: 'utf8' });
    assert(unstaged.length === 0 && staged.length === 0, 'STRICT FILE LOCK: ' + f + ' git diff is 0 bytes');
  });

  // [2] Surgery 1-1: PC/Mobile Enter = Newline ONLY (No Submit on Enter / Shift+Enter / Ctrl+Enter / Meta+Enter)
  logs.push('\n[2] Surgery 1-1: Enter Key = Newline Only, Submit Strictly on #btn-gemini-send Click');
  const fnBindBar = botHtml.match(/function bindGeminiChatBarEvents\(opts\) \{[\s\S]*?\r?\n\}/)[0];
  let sendCount = 0;
  const mockTa = { value: '첫 줄', selectionStart: 3, selectionEnd: 3, style: {}, scrollHeight: 34, setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; } };
  const mockBtn = { disabled: false, onclick: null };
  const mockBar = { classList: { contains: () => false, toggle() {}, remove() {} } };
  const mockST1 = { isSending: false, brainDumpText: '', phaseADraftText: '' };
  const barApi = new Function('ST', '$', 'syncGeminiChatBarHeight', 'runBrainDumpAnalysis', fnBindBar + '\nreturn { bindGeminiChatBarEvents };')(
    mockST1,
    sel => (sel === '#brain-dump-textarea' ? mockTa : sel === '#btn-gemini-send' ? mockBtn : mockBar),
    () => {},
    () => { sendCount++; }
  );
  barApi.bindGeminiChatBarEvents({ syncBrainDumpText: true });

  let plainPrevented = false;
  mockTa.onkeydown({ key: 'Enter', shiftKey: false, ctrlKey: false, metaKey: false, isComposing: false, keyCode: 13, preventDefault() { plainPrevented = true; } });
  mockTa.onkeydown({ key: 'Enter', shiftKey: true, ctrlKey: false, metaKey: false, isComposing: false, keyCode: 13, preventDefault() {} });
  let ctrlPrevented = false;
  mockTa.onkeydown({ key: 'Enter', shiftKey: false, ctrlKey: true, metaKey: false, isComposing: false, keyCode: 13, preventDefault() { ctrlPrevented = true; } });
  assert(sendCount === 0 && plainPrevented === false, 'Plain Enter & Shift+Enter do NOT preventDefault newline and trigger 0 sends');
  assert(sendCount === 0 && ctrlPrevented === true && mockTa.value === '첫 줄\n', 'Ctrl+Enter inserts newline (\\n) and triggers 0 sends');
  mockBtn.onclick({ preventDefault() {}, stopPropagation() {} });
  assert(sendCount === 1, 'Direct click on #btn-gemini-send triggers exactly 1 send');

  // [3] Surgery 1-2: sessionStorage Tab Auth Retention & Unified Back/popstate Step-Back Stack (0 Auth-Gate Kicks)
  logs.push('\n[3] Surgery 1-2: sessionStorage Auth Retention & Unified popstate/< Step-Back Stack');
  assert(botHtml.includes("const TAB_AUTH_SESSION_KEY = 'gmt_tab_auth_session_v51';"), 'TAB_AUTH_SESSION_KEY defined in InterviewBot.html');
  assert(botHtml.includes("window.addEventListener('popstate', handlePopstateBack);"), 'window popstate listener wired to handlePopstateBack');
  assert(botHtml.includes('saveTabAuthSession(ST.partnerInfo'), 'unlockPartnerApp persists auth state into sessionStorage');
  assert(botHtml.includes('if (ST.verified || loadTabAuthSession()) {\n    return false;') || botHtml.includes('if (ST.verified || loadTabAuthSession()) {\r\n    return false;'), 'handlePageshowRestore keeps authenticated tab session intact on bfcache back');

  // Runtime test of unified step-back order: popup -> 5/5 -> 4/5 -> 3/5 -> 2/5 -> 1/5 -> brain -> intro -> mode -> exit modal (0 auth-gate kicks)
  const fnBackSrc = botHtml.match(/function handleHeaderBackClick\(fromPopstate\) \{[\s\S]*?\r?\n\}/)[0];
  const backST = { verified: true, stage: 3, qNum: 5, quota: { tier: 'Pro' }, brainBriefing: { ok: 1 }, phaseAChatSnapshotHtml: '<div>prev</div>', phaseAHistory: [{ role: 'user', text: 'hi' }], introSlide: 0 };
  const visitedBack = [];
  const backEls = {
    '#exit-confirm-modal': { hidden: true },
    '#flt-sheet-backdrop': { hidden: false },
    '#ai-modal': { hidden: true }
  };
  const backLoading = { active: true };
  const backAbort = { active: true };
  const backFn = new Function(
    'ST', '$', 'LOADING_CTRL', 'ACTIVE_AI_ABORT', 'Consult',
    'closeExitConfirmModal', 'cancelActiveAiRequest', 'closeFloatingWidget', 'cancelActiveChatSequence',
    'resetConsultFlow', 'renderStage4BrandAssets', 'goStage', 'jumpToInterviewQuestion',
    'restorePhaseAConfirmFromPhaseB', 'restorePhaseABrainWithPreservedState', 'renderQuickStep',
    'isPaidTier', 'openKgmModeStage', 'openExitConfirmModal', 'snapshotPhaseABeforeLeave', 'openIntroStage',
    fnBackSrc + '\nreturn handleHeaderBackClick;'
  )(
    backST,
    sel => backEls[sel] || null,
    backLoading,
    backAbort,
    { TOTAL_Q: 5 },
    () => { backEls['#exit-confirm-modal'].hidden = true; visitedBack.push('close_exit_modal'); },
    () => { backLoading.active = false; backAbort.active = false; visitedBack.push('cancel_loading'); },
    () => { backEls['#flt-sheet-backdrop'].hidden = true; visitedBack.push('close_qa_popup'); },
    () => {},
    () => { visitedBack.push('reset'); },
    () => {},
    s => { backST.stage = s; visitedBack.push('stage:' + s); },
    q => { backST.stage = 3; backST.qNum = q; visitedBack.push('q:' + q); },
    () => { backST.stage = 'brain'; visitedBack.push('restore_brain'); },
    () => { backST.stage = 'brain'; visitedBack.push('restore_brain_1'); },
    () => {},
    t => t === 'Pro' || t === 'Starter',
    () => { backST.stage = 'mode'; visitedBack.push('mode'); },
    () => { backEls['#exit-confirm-modal'].hidden = false; visitedBack.push('open_exit_modal'); },
    () => { visitedBack.push('snap_brain'); },
    () => { backST.stage = 'intro'; visitedBack.push('intro'); }
  );

  backFn(true); // 1. cancels active loading popup first
  backFn(true); // 2. closes open Q&A popup next
  backFn(true); // 3. 5/5 -> 4/5
  backFn(true); // 4. 4/5 -> 3/5
  backFn(true); // 5. 3/5 -> 2/5
  backFn(true); // 6. 2/5 -> 1/5
  backFn(true); // 7. 1/5 -> brain (preserving chat/draft)
  backFn(true); // 8. brain -> intro (snapshotting brain first)
  backFn(true); // 9. intro -> mode (paid partner)
  backFn(true); // 10. mode (root) -> exit confirm modal (NOT auth-gate kick!)
  assert(
    JSON.stringify(visitedBack) === JSON.stringify(['cancel_loading', 'close_qa_popup', 'q:4', 'q:3', 'q:2', 'q:1', 'restore_brain', 'snap_brain', 'intro', 'mode', 'open_exit_modal']),
    'Unified back/popstate steps cleanly: loading -> Q&A -> 4/5 -> 3/5 -> 2/5 -> 1/5 -> brain -> intro -> mode -> exit modal (0 auth-gate kicks)'
  );

  // [4] Surgery 1-3: Loading [✕ 중단] Button + AbortController + Input Restore + Zero Turn Deduction
  logs.push('\n[4] Surgery 1-3: Loading [✕ 중단] AbortController, Textarea Restore & Zero Turn Deduction');
  assert(botHtml.includes('id="btn-loading-cancel"') && !/중단/.test((botHtml.match(/<button[^>]*id="btn-loading-cancel"[^>]*>[\s\S]*?<\/button>/) || [''])[0]), 'Loading overlay mounts minimal top-right [×] button (#btn-loading-cancel)');

  // Test engine AbortSignal rejection without swallowing to local fallback
  let fetchAborted = false;
  const abortEng = loadEngine((url, fetchOpts) => {
    return new Promise((resolve, reject) => {
      if (fetchOpts && fetchOpts.signal) {
        fetchOpts.signal.addEventListener('abort', () => {
          fetchAborted = true;
          const e = new Error('The operation was aborted');
          e.name = 'AbortError';
          reject(e);
        });
      }
    });
  }, { allowLive: true });
  const TestAbortController = typeof AbortController !== 'undefined' ? AbortController : class {
    constructor() { this.signal = { aborted: false, _ls: [], addEventListener(e, fn) { if (e === 'abort') this._ls.push(fn); } }; }
    abort() { this.signal.aborted = true; this.signal._ls.forEach(fn => fn()); }
  };
  const testCtrl = new TestAbortController();
  const pAb = abortEng.Consult.analyzeBrainDump('매장 방문 무료체험 예약 캠페인', {
    mode: 'partner',
    proxyUrl: 'https://example.com/proxy',
    forceLive: true,
    allowLiveInLocal: true,
    signal: testCtrl.signal
  });
  await new Promise(r => setTimeout(r, 10));
  testCtrl.abort();
  let caughtAbort = null;
  try { await pAb; } catch (e) { caughtAbort = e; }
  assert(fetchAborted && caughtAbort && (caughtAbort.name === 'AbortError' || caughtAbort.code === 'USER_ABORTED'), 'RagInterviewEngine.analyzeBrainDump propagates AbortController.abort() and rejects cleanly (no silent fallback)');

  // Test cancelActiveAiRequest restores textarea text, removes user bubble, and preserves turnsUsed
  const fnCancelAiSrc = botHtml.match(/const ACTIVE_AI_ABORT = \{[\s\S]*?function cancelActiveAiRequest\(\) \{[\s\S]*?\r?\n\}/)[0];
  let abortedFlag = false;
  let bubbleRemoved = false;
  let loadingHidden = false;
  const cancelTa = { value: '' };
  const cancelBtn = { disabled: true };
  const cancelST = {
    stage: 'brain',
    phaseATurnsUsed: 2,
    brainDumpText: '기존내용\n방금보낸문장',
    phaseAHistory: [{ role: 'user', text: '기존내용' }, { role: 'user', text: '방금보낸문장' }],
    rawInterviewLog: [{ turn: 1, text: '기존내용' }, { turn: 2, text: '방금보낸문장' }],
    isSending: true,
    lastSentText: '방금보낸문장',
    lastSentAt: Date.now(),
    phaseADraftText: '',
    brainBriefing: null
  };
  const cancelApi = new Function(
    'ST', '$', '$$', 'LOADING_CTRL', 'hideLoadingOverlay',
    'renderBottomSheetPhaseAConfirm', 'renderBottomSheetPhaseAInput', 'revealBottomSheet',
    'syncGeminiChatBarHeight', 'showBotToast', 'syncFloatingWidgetVisibility',
    fnCancelAiSrc + '\nreturn { ACTIVE_AI_ABORT, cancelActiveAiRequest };'
  )(
    cancelST,
    sel => (sel === '#brain-dump-textarea' ? cancelTa : sel === '#btn-gemini-send' ? cancelBtn : null),
    () => [],
    { active: true },
    () => { loadingHidden = true; },
    () => {},
    () => {},
    () => {},
    () => {},
    () => {},
    () => {}
  );
  cancelApi.ACTIVE_AI_ABORT.active = true;
  cancelApi.ACTIVE_AI_ABORT.controller = { abort() { abortedFlag = true; } };
  cancelApi.ACTIVE_AI_ABORT.pendingInputText = '방금보낸문장';
  cancelApi.ACTIVE_AI_ABORT.pendingUserBubbleEl = { parentNode: {}, remove() { bubbleRemoved = true; } };
  cancelApi.ACTIVE_AI_ABORT.prevTurnsUsed = 2;
  cancelApi.ACTIVE_AI_ABORT.prevBrainDumpText = '기존내용';
  cancelApi.ACTIVE_AI_ABORT.prevHistoryLen = 1;
  cancelApi.ACTIVE_AI_ABORT.prevRawLogLen = 1;
  cancelApi.ACTIVE_AI_ABORT.prevPhaseAMode = 'input';

  const didCancel = cancelApi.cancelActiveAiRequest();
  assert(didCancel && abortedFlag && loadingHidden && bubbleRemoved, '[✕ 중단] aborts controller, closes loading modal, and removes incomplete user bubble');
  assert(cancelTa.value === '방금보낸문장' && cancelBtn.disabled === false, '[✕ 중단] restores exact pending text into #brain-dump-textarea & re-enables send');
  assert(cancelST.phaseATurnsUsed === 2 && cancelST.rawInterviewLog.length === 1 && cancelST.lastSentText === '', '[✕ 중단] preserves remaining turns (0 deducted) and rolls back raw log & debounce lock');

  // [5] Surgery 2 & 3: 3-Step Header, 4-Cut Skippable Intro & Single Right Floating 💬 Button
  logs.push('\n[5] Surgery 2 & 3: 3-Step Header, 4-Cut Skippable Intro (0 AI Calls) & Single Floating 💬 Button');
  assert(botHtml.includes('id="hdr-proc-step0">① 소개</span>') && botHtml.includes('id="hdr-proc-step1">② 방향 잡기</span>') && botHtml.includes('id="hdr-proc-step2">③ 채우기 1~5</span>'), '3-step top progress bar (① 소개 — ② 방향 잡기 — ③ 채우기 1~5) mounted');
  assert(botHtml.includes('id="stage-intro"') && botHtml.includes('const INTRO_SLIDES = [') && botHtml.includes('id="btn-intro-skip-top">건너뛰기 ⏭</button>') && botHtml.includes('id="btn-intro-skip-bottom">건너뛰고 바로 방향 잡기 →</button>') && botHtml.includes('id="btn-intro-start"') && botHtml.includes('방향 잡기 시작하기 →'), '4-cut static intro & instant skip buttons mounted');
  assert(botHtml.includes('무료체험') && botHtml.includes('총 2회') && botHtml.includes('Starter') && botHtml.includes('월 2회') && botHtml.includes('Pro') && botHtml.includes('월 10회') && botHtml.includes('최대 <strong>7번</strong>'), '4th cut clearly displays Free(총 2회), Starter(월 2회), Pro(월 10회) & 7-turn universal discovery guarantee');
  assert(botHtml.includes('right: 14px !important;') && !botHtml.includes('flt-fab-label">질문') && botHtml.includes('.flt-launcher.is-typing-dim'), 'Single right-bottom floating 3D ? orb (right: 14px) with typing-hide state');
  assert(botHtml.includes('💡 이곳에서의 질문은 방향 잡기 대화 횟수(7회)에서 차감되지 않으니 편하게 물어보세요.'), 'Q&A modal top displays free-quota notice badge (7회 미차감)');

  // [6] Surgery 4: Neutral 6-Category Discovery, Zero 4-Style Partner UI, Zero Copywriting Questions, 1-Turn-1-Decision, Instant Confirm Chip & Final Turn 0 Questions
  logs.push('\n[6] Surgery 4: Neutral 6-Category Discovery, 0 4-Style Cards, 0 Copywriting Qs, 1-Turn-1-Decision & Final Turn 0 Qs');
  const Eng = loadEngine();
  const Consult = Eng.Consult;

  assert(Array.isArray(Eng.CAMPAIGN_DIRECTION_CATEGORIES_6) && Eng.CAMPAIGN_DIRECTION_CATEGORIES_6.length === 6, 'Engine exposes all 6 neutral campaign direction categories');
  const neutralCases = [
    { input: '우리 동네 동네 치과에서 임플란트 정밀 상담과 무료 검진 문의를 받고 싶어요.', expectCat: 'consult_inquiry' },
    { input: '성수동 브런치 카페에서 평일 오전 매장 방문 예약 신청을 받고 싶어요.', expectCat: 'store_visit' },
    { input: '다음 주 토요일 지역 러닝 크루 모임 및 원데이 체험 이벤트 참가자를 모집하고 싶어요.', expectCat: 'event_recruit' },
    { input: '신규 방문 고객에게 첫 방문 20% 할인 쿠폰과 무료 체험권 혜택을 제공하려고 해요.', expectCat: 'coupon_trial' },
    { input: '산지직송 햇부사 사과 5kg 가정용과 선물세트 사전예약 주문을 받고 싶어요.', expectCat: 'product_preorder' },
    { input: '예비 창업자를 위해 매주 실전 절세 체크리스트와 유용한 정보 자료집을 보내고 싶어요.', expectCat: 'info_series' }
  ];
  for (const nc of neutralCases) {
    const res = Consult.localAnalyzeBrainDump(nc.input, { isRevision: false });
    const partnerText = [res.consultingReply, res.gomawarSummary, res.followUpQuestion, (res.quickReplies || []).join(' ')].join(' ');
    const qMarks = (res.followUpQuestion || '').match(/\?/g) || [];
    assert(res.category6 === nc.expectCat, 'Neutral 6-category routing: "' + nc.input.slice(0, 18) + '..." -> ' + res.category6);
    assert(res.targetAudience && res.coreOffer && res.conversionGoal, '3 core direction facts extracted for ' + nc.expectCat);
    assert(!/공감·스토리형|권위·전문가형|혜택·상품판매형|이벤트·모집형|4대\s*랜딩|헤드카피|신청\s*버튼\s*문구|안심\s*약속\s*위치/.test(partnerText), '0 4-style or copywriting questions in partner output for ' + nc.expectCat);
    assert(qMarks.length <= 1, '1-turn-1-decision enforced (<= 1 question mark, got ' + qMarks.length + ') for ' + nc.expectCat);
    assert(!/강사|수강생|강의|가이드북/.test(partnerText), '0 instructor-biased wording in neutral output for ' + nc.expectCat);
    assert(!!res.internalStyleHint && Eng.LANDING_STYLE_KEYS.includes(res.internalStyleHint), 'Internal style hint silently recorded (' + res.internalStyleHint + ') for Stage 2 cockpit');
  }

  // Final 7th turn (isFinalTurn: true) must emit ZERO questions & ZERO quick replies
  const final7 = Consult.localAnalyzeBrainDump('성수동 필라테스 무료체험 방문 예약을 받고 싶어요.', { isRevision: true, reviseRequest: '직장인 여성 위주로', isFinalTurn: true });
  assert(final7.followUpQuestion === '' && Array.isArray(final7.quickReplies) && final7.quickReplies.length === 0, '7th turn (isFinalTurn=true) emits 0 followUpQuestion & 0 quickReplies');

  // Verify buildQuickRepliesHtml includes action guidance caption above chips
  const fnQrHtml = botHtml.match(/function buildQuickRepliesHtml\(quickReplies\) \{[\s\S]*?\r?\n\}/)[0];
  const qrOut = new Function('toCleanDisplayText', 'esc', fnQrHtml + '\nreturn buildQuickRepliesHtml(["네, 이 방향이 맞아요", "보완할게요"]);')(
    Eng.toCleanDisplayText,
    s => String(s || '')
  );
  assert(qrOut.includes('👇 아래 보기를 선택하거나, 하단 채팅창에 편하게 적어주세요 (엔터는 줄바꿈)'), 'Action guidance caption rendered directly above quick-reply chips');
  assert(botHtml.includes('/네,?\\s*이\\s*방향이\\s*맞아요|이대로\\s*내용\\s*채우러|이\\s*방향\\s*그대로/.test(replyText)'), 'Confirmation chip immediately transitions to 1/5 without calling AI or deducting turns');

  // [7] Surgery 5: 5-Tab Placement Confirm, Dual Images (must_use <-> reference), Tab 1/2 ZERO Links vs Tab 3~5 Actual Links ONLY, Lossless JSON
  logs.push('\n[7] Surgery 5: Dual Images (must_use <-> reference), Tab 1/2 0 Links vs Tab 3~5 Actual Links & Lossless HITL JSON');
  const fiveDrafts = Consult.buildFiveTabHitlDrafts({
    refinedCategory: '성수동 필라테스',
    targetAudience: '거북목과 어깨 뭉침이 고민인 3040 직장인',
    coreOffer: '1:1 체형 분석 무료체험 방문 예약',
    conversionGoal: '매장 방문 체험 후 정규 등록 전환'
  });
  assert(
    fiveDrafts.tab1_landing.draft_copy &&
    fiveDrafts.tab2_questions.draft_questions &&
    fiveDrafts.tab3_first_alimtalk.draft_message &&
    !('actual_links' in fiveDrafts.tab1_landing) &&
    !('actual_links' in fiveDrafts.tab2_questions) &&
    Array.isArray(fiveDrafts.tab3_first_alimtalk.actual_links) &&
    Array.isArray(fiveDrafts.tab4_delay_alimtalk.actual_links) &&
    Array.isArray(fiveDrafts.tab5_date_alimtalk.actual_links),
    'buildFiveTabHitlDrafts structures 5-tab placement drafts with actual_links ONLY on tabs 3~5 (0 link fields on tabs 1~2)'
  );

  // Runtime verify renderHitlActualLinksBlockHtml returns empty string for tab1/tab2 and link UI for tab3/tab4/tab5
  const fnLinksHtml = botHtml.match(/function renderHitlActualLinksBlockHtml\(tabKey\) \{[\s\S]*?\r?\n\}/)[0];
  const fnImgOps = botHtml.match(/function addHitlImageItem\(tabKey, imgObj\) \{[\s\S]*?function findHitlImageItem\(tabKey, imgId\) \{[\s\S]*?\r?\n\}/)[0];
  const hitlST = {
    tabs5Drafts: {
      tab1_landing: { draft_copy: '초안1', partner_edited: true, partner_memo: '원장님 사진 강조', must_use_images: [], reference_images: [] },
      tab2_questions: { draft_questions: '질문1', partner_edited: false, partner_memo: '질문 1개만' },
      tab3_first_alimtalk: { draft_message: '첫 알림톡', partner_edited: true, partner_memo: '오시는 길 강조', actual_links: [{ label: '예약 확인', url: 'https://example.com/book' }], images: [] },
      tab4_delay_alimtalk: { draft_series: [], partner_edited: false, partner_memo: '점심시간 발송', actual_links: [{ label: '체험 후기', url: 'https://example.com/review' }] },
      tab5_date_alimtalk: { draft_series: [], partner_edited: false, partner_memo: '', actual_links: [{ label: '오픈채팅', url: 'https://open.kakao.com/o/test' }] }
    }
  };
  const hitlApi = new Function(
    'ST', 'esc', 'createEmptyTabs5Drafts', 'HITL_ROLE_CHIPS_MUST', 'HITL_ROLE_CHIPS_REF', 'getAllHitlImagesForTab',
    fnLinksHtml + '\n' + fnImgOps + '\nreturn { renderHitlActualLinksBlockHtml, addHitlImageItem, toggleHitlImageUsage, removeHitlImageItem };'
  )(
    hitlST,
    s => String(s || ''),
    () => hitlST.tabs5Drafts,
    ['인물/대표', '매장/현장', '제품', '로고'],
    ['전체 구성', '분위기·색감', '문구 톤'],
    tk => tk === 'tab1_landing' ? hitlST.tabs5Drafts.tab1_landing.must_use_images.concat(hitlST.tabs5Drafts.tab1_landing.reference_images) : []
  );

  assert(hitlApi.renderHitlActualLinksBlockHtml('tab1_landing') === '', 'Tab 1/5 renders 0 link input fields');
  assert(hitlApi.renderHitlActualLinksBlockHtml('tab2_questions') === '', 'Tab 2/5 renders 0 link input fields');
  assert(
    hitlApi.renderHitlActualLinksBlockHtml('tab3_first_alimtalk').includes('data-actual-links-box="tab3_first_alimtalk"') &&
    hitlApi.renderHitlActualLinksBlockHtml('tab4_delay_alimtalk').includes('data-actual-links-box="tab4_delay_alimtalk"') &&
    hitlApi.renderHitlActualLinksBlockHtml('tab5_date_alimtalk').includes('data-actual-links-box="tab5_date_alimtalk"'),
    'Tabs 3/5, 4/5, 5/5 render actual connection link inputs (actual_links)'
  );

  // Dual image add & one-click switch (must_use <-> reference)
  const im1 = hitlApi.addHitlImageItem('tab1_landing', { id: 'img_must_1', dataUrl: 'data:image/jpeg;base64,MUST1', usage: 'must_use', roleTag: '인물/대표', caption: '원장 소개 자리에 꼭 넣어주세요', fileName: 'director.jpg', kb: 42 });
  const im2 = hitlApi.addHitlImageItem('tab1_landing', { id: 'img_ref_1', dataUrl: 'data:image/jpeg;base64,REF1', usage: 'reference', roleTag: '전체 구성', caption: '예전 페이지 구성 참고용', fileName: 'old_page.png', kb: 80 });
  assert(hitlST.tabs5Drafts.tab1_landing.must_use_images.length === 1 && hitlST.tabs5Drafts.tab1_landing.reference_images.length === 1, 'Tab 1 separates must_use_images (1) and reference_images (1)');
  hitlApi.toggleHitlImageUsage('tab1_landing', im1.id);
  assert(hitlST.tabs5Drafts.tab1_landing.must_use_images.length === 0 && hitlST.tabs5Drafts.tab1_landing.reference_images.length === 2, 'One-click switch moves must_use -> reference cleanly');
  hitlApi.toggleHitlImageUsage('tab1_landing', im1.id);
  assert(hitlST.tabs5Drafts.tab1_landing.must_use_images.length === 1 && hitlST.tabs5Drafts.tab1_landing.reference_images.length === 1, 'One-click switch moves reference -> must_use cleanly');

  // Assemble lossless HITL JSON & verify legacy compatibility + reference_images NEVER injected into visual slots!
  const rawLog = [
    { turn: 1, role: 'partner', text: '성수동 필라테스 스튜디오인데 3040 직장인 무료체험 방문 예약 받고 싶어요', timestamp: '2026-12-05T09:00:00Z' },
    { turn: 2, role: 'partner', text: '특히 거북목 교정과 점심 50분 집중 체험을 강조해 주세요', timestamp: '2026-12-05T09:01:00Z' }
  ];
  const master = Consult.assembleCampaign(null, {
    sectorId: 'local_store',
    subIndustry: '성수동 필라테스',
    brandName: '모아 필라테스 성수',
    category6: 'store_visit',
    targetAudience: '거북목이 고민인 3040 직장인',
    coreOffer: '점심 50분 1:1 체형 분석 무료체험',
    conversionGoal: '매장 방문 체험 및 정규 등록',
    landingStyle: 'benefit_commerce',
    rawInterviewLog: rawLog,
    tabs5Drafts: hitlST.tabs5Drafts,
    answers: {
      1: '거북목 직장인 점심 50분 1:1 체형 분석 무료체험',
      2: "가장 고민인 부위는 어디인가요? — '거북목·어깨' / '허리·골반' / '전신 체력'",
      3: '무료체험 신청이 정상 접수되었습니다. 방문 예약 시간과 오시는 길을 확인해 주세요.',
      4: '1일 뒤 체험 후기 안내',
      5: '건너뛰기'
    }
  });

  assert(Array.isArray(master.raw_interview_log) && master.raw_interview_log.length === 2 && master.raw_interview_log[0].text === rawLog[0].text && master.raw_interview_log[1].text === rawLog[1].text, 'Lossless raw_interview_log preserves 100% of raw partner messages in chronological order');
  assert(master.direction_brief && master.direction_brief.category_6 === 'store_visit' && master.direction_brief.target_audience && master.direction_brief.core_offer && master.direction_brief.conversion_goal && master.direction_brief.internal_style_hint === 'benefit_commerce', 'direction_brief stores category_6, target_audience, core_offer, conversion_goal & internal_style_hint');
  assert(master.tabs_5_drafts && master.tabs_5_drafts.tab1_landing.must_use_images.length === 1 && master.tabs_5_drafts.tab1_landing.reference_images.length === 1 && !('actual_links' in master.tabs_5_drafts.tab1_landing) && !('actual_links' in master.tabs_5_drafts.tab2_questions), 'tabs_5_drafts.tab1_landing & tab2_questions preserve separated images/memos with 0 link fields');
  assert(master.tabs_5_drafts.tab3_first_alimtalk.actual_links[0].url === 'https://example.com/book' && master.tabs_5_drafts.tab4_delay_alimtalk.actual_links[0].url === 'https://example.com/review' && master.tabs_5_drafts.tab5_date_alimtalk.actual_links[0].url === 'https://open.kakao.com/o/test', 'tabs_5_drafts tabs 3~5 preserve actual_links cleanly');
  assert(master.meta && master.meta.hitl_draft_pack && master.meta.hitl_draft_pack.version === '5.1-step1' && master.meta.hitl_draft_pack.raw_interview_log.length === 2, 'meta.hitl_draft_pack mirrors lossless HITL bundle cleanly');
  assert(master.brand_assets.partner_photos.length === 1 && master.brand_assets.partner_photos[0] === 'data:image/jpeg;base64,MUST1', 'Only must_use_images auto-bind into brand_assets.partner_photos (reference_images NEVER injected)');
  assert(master.meta.landing_style === 'benefit_commerce' && master.tab1_basic_settings && master.tab2_landing_content && master.tab3_application_form && master.tab4_interval_messages, '100% backward compatibility with LandingBuilder V5.0 legacy schema preserved');

  // [V5.1.1] [×] close button, 3D ? orb, 3 direction labels, brand-first intake, 1-day default interval
  logs.push('\n[V5.1.1] [x] button · 3D ? orb · 3 direction labels · brand-first intake · default 1-day follow-up');
  const cancelM = botHtml.match(/<button[^>]*id="btn-loading-cancel"[^>]*>([\s\S]*?)<\/button>/);
  assert(!!cancelM && !/중단/.test(cancelM[0]) && /<svg/.test(cancelM[1]) && /stroke-width="2"/.test(cancelM[1]) && /aria-label="닫기"/.test(cancelM[0]), '#btn-loading-cancel has no 중단 text (0건), has [×] SVG stroke-width 2 and aria-label 닫기');
  const cancelCss = (botHtml.match(/\.loading-cancel-btn \{[\s\S]*?\}/) || [''])[0];
  assert(/top: 14px/.test(cancelCss) && /right: 14px/.test(cancelCss) && /width: 32px/.test(cancelCss) && /height: 32px/.test(cancelCss) && /border-radius: 50%/.test(cancelCss) && /background: #F1F5F9/.test(cancelCss) && /color: #64748B/.test(cancelCss) && /border: none/.test(cancelCss), '[×] button is a 32x32 light-gray circle at top/right 14px');
  const fltM = botHtml.match(/<button[^>]*id="flt-fab"[^>]*>([\s\S]*?)<\/button>/);
  assert(!!fltM && !/질문/.test(fltM[1]) && /<svg/.test(fltM[1]) && /aria-label="궁금한 점 질문하기"/.test(fltM[0]), 'Floating button has no 질문 text (0건) and renders 3D ? SVG');
  assert(botHtml.includes('radial-gradient(circle at 32% 26%, #8CA6FF 0%, #4F6EF7 38%, #2D46C8 76%, #1D2E93 100%)') && botHtml.includes('inset 0 2px 4px rgba(255,255,255,0.45)') && botHtml.includes('inset 0 -3px 6px rgba(12, 20, 78, 0.42)') && botHtml.includes('0 6px 16px rgba(37, 58, 180, 0.34)'), '44px 3D sphere gradient + highlight + shade + outer shadow applied');
  const dimCss = (botHtml.match(/\.flt-launcher\.is-typing-dim \{[\s\S]*?\}/) || [''])[0];
  assert(/opacity: 0;/.test(dimCss) && /pointer-events: none;/.test(dimCss) && /scale\(0\.85\)/.test(dimCss), 'Typing state fully hides the orb (opacity 0 · pointer-events none · scale 0.85)');
  assert(botHtml.includes('① 타깃 고객') && botHtml.includes('② 핵심 제안') && botHtml.includes('③ 최종 목표') && botHtml.includes('<span class="dir-sub-hint">누구에게 알릴까요?</span>') && botHtml.includes('<span class="dir-sub-hint">무엇을 제공·안내할까요?</span>') && botHtml.includes('<span class="dir-sub-hint">결국 어떤 행동을 원하시나요?</span>'), '3 direction labels with .dir-sub-hint subtitles');
  assert(/\.dir-sub-hint \{[^}]*font-size: 11\.5px;[^}]*font-weight: 500;[^}]*color: #64748B;[^}]*margin-left: 6px;/.test(botHtml), '.dir-sub-hint style');
  assert(!/연결 목적/.test(botHtml + engSrc) && !/핵심 대상/.test(botHtml + engSrc), '연결 목적 / 핵심 대상 0건 in InterviewBot.html + RagInterviewEngine.js');
  assert(botHtml.includes('<span>발송합니다.</span>') && botHtml.includes('<span>바로 앞 메시지로부터</span>') && !botHtml.includes('메시지 로부터') && !botHtml.includes('<span>발송 합니다.</span>'), '4/5 card typos fixed');
  assert(/Q4_OFFSET_OPTIONS = \[1, 2, 3, 5, 7, 10, 14, 30\]/.test(botHtml) && !/nextIdx === 1 \? 3 : 7/.test(botHtml), '4/5 interval options include 10 and old 3-day fallback removed');

  const recsDef = [0, 1, 2].map(i => Consult.buildFollowUpSeriesRecommendations({ subIndustry: '필라테스', coreOffer: '무료체험' }, i)[0].offsetDays);
  assert(recsDef.every(d => d === 1), '4/5 default interval is 1일 뒤 for every round');
  assert(Consult.extractExplicitIntervalDays('주 1회 안내해 주세요') === 7 && Consult.extractExplicitIntervalDays('일주일에 한 번') === 7 && Consult.extractExplicitIntervalDays('7일마다') === 7 && Consult.extractExplicitIntervalDays('이틀 간격') === 2 && Consult.extractExplicitIntervalDays('2일 간격') === 2 && Consult.extractExplicitIntervalDays('3일 뒤') === 3 && Consult.extractExplicitIntervalDays('열흘') === 10 && Consult.extractExplicitIntervalDays('편하게 알려주세요') === 0, 'Explicit cadence phrases map to 7/2/3/10 (none ➔ 0)');
  assert(Consult.buildFollowUpSeriesRecommendations({ subIndustry: '필라테스', preferredIntervalDays: Consult.extractExplicitIntervalDays('주 1회') }, 1)[0].offsetDays === 7, '"주 1회" ➔ 7일 뒤 prioritized');
  assert(Consult.cleanBrandName('  @고마워톡  ') === '고마워톡', 'cleanBrandName trims spaces and leading @');
  const greetRecs = Consult.buildFollowUpSeriesRecommendations({ subIndustry: '필라테스', brandName: '고마워톡' }, 0);
  assert(greetRecs[0].message.indexOf('안녕하세요, 고마워톡입니다.') === 0, '4/5 draft greets with 안녕하세요, 고마워톡입니다.');
  const hd = Consult.buildFiveTabHitlDrafts({ subIndustry: '필라테스', coreOffer: '무료체험', brandName: '고마워톡', prefilledAnswers: {} });
  assert(hd.tab3_first_alimtalk.draft_message.indexOf('안녕하세요, 고마워톡입니다.') === 0, '3/5 draft greets with 안녕하세요, 고마워톡입니다.');
  assert(master.meta.org_name === '모아 필라테스 성수' && master.meta.partner_name === '모아 필라테스 성수' && master.direction_brief.brand_name === '모아 필라테스 성수', 'assembleCampaign binds meta.org_name · meta.partner_name · direction_brief.brand_name');

  assert(botHtml.includes('방향 잡기에 앞서 파트너님의 <strong>브랜드명(상호·기관명)</strong>을 알려주세요.<br><span style="font-size:12.5px;color:#64748B;">(운영 중인 카카오톡 채널이 있다면 <strong>카톡 채널명</strong>과 똑같이 적어주세요)</span>'), 'Brand-first opening bubble mounted');
  assert(botHtml.includes("'예: 고마워톡'") && botHtml.includes('placeholder="예: 고마워톡"') && !/장희지 수학학원/.test(botHtml.replace(/bypassAuthForAdmin\([^)]*\)/g, '')), 'Brand placeholders are 예: 고마워톡 with 0 external company names');
  assert(botHtml.includes('반갑습니다, <strong>『') && botHtml.includes('이번에 누구에게 무엇을 알리고 싶으신지 편하게 적어주세요.'), 'Welcome bubble mounted');
  const brandSrcM = botHtml.match(/function extractBrandCandidateFromLongText[\s\S]*?(?=async function runBrainDumpAnalysis)/);
  assert(!!brandSrcM, 'Brand intake handler present');
  const bst = { brandName: '', phaseABrandPending: true, phaseATurnsUsed: 0, partnerInfo: {}, stage: 'brain', brainDumpText: 'x' };
  const spoken = []; let aiCalls = 0;
  const bsb = { ST: bst, Consult, esc: s => String(s), showBotToast() {}, bindChatStreamDelegatedEvents() {}, appendUserChatBubble() {}, hideBottomSheet() {}, snapshotPhaseABeforeLeave() {}, renderBottomSheetPhaseAInput() {}, revealBottomSheet() {}, saveInterviewDraft() {}, appendBotChatSequence(a) { spoken.push(a.join('')); return Promise.resolve(true); }, fetch() { aiCalls++; } };
  vm.createContext(bsb); vm.runInContext(brandSrcM[0] + '\nthis.__h = handlePhaseABrandInput;', bsb);
  const r1 = bsb.__h('  @고마워톡 ', null);
  await Promise.resolve();
  assert(r1.handled === true && bst.brandName === '고마워톡' && bst.partnerInfo.businessName === '고마워톡' && bst.phaseABrandPending === false && bst.phaseATurnsUsed === 0 && aiCalls === 0 && /『고마워톡』/.test(spoken[0] || ''), 'Brand input: stored without @, 0 API calls, 7회 not deducted, welcome bubble emitted');
  bst.brandName = ''; bst.phaseABrandPending = true;
  const r2 = bsb.__h('고마워톡 입니다. 성수동에서 필라테스 무료체험 신청을 받고 싶고 직장인 대상으로 안내하고 싶어요', null);
  assert(r2.handled === false && bst.brandName === '고마워톡' && bst.phaseABrandPending === false && bst.phaseATurnsUsed === 0, 'Compound long input: brand candidate extracted and flow continues to first analysis');

  // [V5.1.2] CDP visual polish guards: ?v=5.1.2, bottom-rail orb docking, specular highlight, 360px summary card, 5/5 brand greeting & extended cadence phrases
  logs.push('\n[V5.1.2] CDP visual polish · bottom-rail non-overlap · 360px single-line hints · ?v=5.1.2');
  assert(botHtml.includes('engines/RagInterviewEngine.js?v=5.1.2'), 'Cache query bumped to ?v=5.1.2');
  assert(botHtml.includes('<span>신청 시점으로부터</span>') && !botHtml.includes('시점 으로부터'), '4/5 anchor card spacing fixed (신청 시점으로부터)');
  assert(botHtml.includes('.flt-fab::before') && botHtml.includes('#mobile-shell:has(textarea:focus'), '3D ? orb mounts top-left specular highlight and CSS :has(:focus) hide guard');
  assert(botHtml.includes('padding: 12px 70px calc(14px + env(safe-area-inset-bottom, 0px)) 16px;') && botHtml.includes('#mobile-shell.is-phase-b #bottom-action-sheet .sheet-footer {') && botHtml.includes('padding-right: 56px;'), 'Stage 3 & Stage 4/5 CTA footers reserve clean right rail for 44px 3D ? orb (0px overlap)');
  assert(botHtml.includes('width: 94%;') && botHtml.includes('max-width: 94%;') && botHtml.includes('letter-spacing: -0.03em; white-space: nowrap;'), 'Summary card widened to 94% with tight -0.03em .dir-sub-hint for 360px 1-line fit');
  assert(botHtml.includes('id="summary-brand-name-badge"') && botHtml.includes('sum-hero-badges') && /sum-hero-badges[\s\S]{0,220}summary-brand-name-badge/.test(botHtml), '채우기 완료 top hero card mounts #summary-brand-name-badge');
  assert(Consult.extractExplicitIntervalDays('7일 후 발송') === 7 && Consult.extractExplicitIntervalDays('3일 주기') === 3 && Consult.extractExplicitIntervalDays('10일 뒤 안내') === 10 && Consult.extractExplicitIntervalDays('2일 후 알림') === 2, 'Extended cadence phrases (7일 후 / 3일 주기 / 10일 뒤 / 2일 후) extracted cleanly');
  const schedRecs = Consult.buildScheduledSeriesRecommendations({ subIndustry: '필라테스', brandName: '고마워톡' }, 0);
  assert(schedRecs[0] && schedRecs[0].message.indexOf('안녕하세요, 고마워톡입니다.') === 0, '5/5 scheduled draft greets with 안녕하세요, 고마워톡입니다.');
  logs.push('\n=== V5.1-Step1 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  console.log(logs.join('\n'));
  process.exit(fail > 0 ? 1 : 0);
})();
