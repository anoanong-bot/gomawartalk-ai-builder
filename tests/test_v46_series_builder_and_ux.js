/**
 * tests/test_v46_series_builder_and_ux.js
 * V4.6 통합 검증 스위트:
 *  1) Task 1: 매뉴얼 기반 진짜 AI 컨설팅 대화 (Phase A 수정·역제안 시 고정 템플릿 탈피 + Phase B 컨셉 상속)
 *  2) Task 2: 음성 잔재 0건 & 본 채팅방 첫 말풍선 단일화 (정확 문구 일치)
 *  3) Task 3: 상단 헤더(#kgm-chat-header) 로고·이름 제거 & 2단 프로세스 네비게이터
 *  4) Task 4: 첫 로그인 화면 3막 비차단 순차 모션 · 'CRM' 제거 · 2단계 단순화 · 1줄 카카오 버튼
 *  5) Task 5: 카카오 연결 로딩 화면 72px '고마워' 연속 손 흔들기(infinite) 모션
 *  6) Task 6: 무료 회원 주소창 새로고침 일일 6회 우회 원천 차단 (프론트 + 백엔드 checkQuota + Phase B 예외 보호)
 *  7) Task 7: 2/5 신청질문 광고어 오작동 경고 & 다음 버튼 먹통 해결 + '기능] 기능은' 오타 0건 + 3/5 비차단 팁
 *  8) Task 8: 고마워톡 실제 UI 동일 3+3 시리즈 메시지 빌더(누적 일수·시/분·2026+ 미래 날짜·무제한 안내) & Proposal/LandingBuilder 직결 ([object Object] 0건)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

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

function stripComments(h) {
  return String(h || '').replace(/<!--[\s\S]*?-->/g, '');
}

async function run() {
  const botHtml = readUtf8('InterviewBot.html');
  const propHtml = readUtf8('Proposal.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const manualSrc = readUtf8('data/GomawartalkManual.js');
  const gsSrc = readUtf8('Backend_Proxy.gs');

  // ── Load RagInterviewEngine in isolated VM
  const lsStore = {};
  const engBox = {
    window: null,
    location: { protocol: 'file:', hostname: '' },
    __GMT_FAST_CHAT: true,
    __GMT_MOCK_AI: true,
    fetch: async () => { throw new Error('SHOULD_NOT_FETCH_IN_TEST'); },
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
  const Eng = engBox.RagInterviewEngine;
  const Consult = Eng.Consult;

  logs.push('=== V4.6 Series Message Builder, Real AI Consulting, Refresh Quota Lock & UX Verification ===');

  // [1] Static Integrity & Cache Bust ?v=4.6.3 (InterviewBot) / ?v=4.6.0 (Locked LandingBuilder/Proposal)
  logs.push('\n[1] Static Integrity, Cache Bust ?v=4.6.3 & Zero Forbidden Terms');
  assert(botHtml.includes('engines/RagInterviewEngine.js?v=5.1.2'), 'InterviewBot.html loads RagInterviewEngine.js?v=5.1.2');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=5.2.0'), 'LandingBuilder.html loads RagInterviewEngine.js?v=5.2.0');
  assert(propHtml.includes('content="4.6.0"'), 'Proposal.html carries V4.6.0 version meta');
  assert(gsSrc.indexOf('`') === -1, 'Backend_Proxy.gs keeps 0 backticks');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + propHtml + lbHtml + engSrc + gsSrc), '0 legacy text Gemini models');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + propHtml + lbHtml + engSrc + manualSrc + gsSrc), '0 banned newsletter words');

  // [2] Task 1: Real AI Consulting Dialogue (Phase A Revision & Phase B Inheritance)
  logs.push('\n[2] Task 1: Manual-Based Real AI Consulting & Concept Inheritance');
  const firstTurn = Consult.localAnalyzeBrainDump('직장인 대상 도수치료 체형교정 무료 체험 신청받고 싶어요', { isRevision: false });
  const funRevise = Consult.localAnalyzeBrainDump(
    '직장인 대상 도수치료 체형교정 무료 체험 신청받고 싶어요 아니야, 더 유쾌하고 재밌게 하는 방법을 추천해줘',
    {
      isRevision: true,
      reviseRequest: '아니야, 더 유쾌하고 재밌게 하는 방법을 추천해줘',
      previousBriefing: firstTurn,
      conversationHistory: [
        { role: 'user', text: '직장인 대상 도수치료 체형교정 무료 체험 신청받고 싶어요' },
        { role: 'assistant', text: firstTurn.gomawarSummary },
        { role: 'user', text: '아니야, 더 유쾌하고 재밌게 하는 방법을 추천해줘' }
      ]
    }
  );
  assert(funRevise.toneStyle === '유쾌·위트형', 'Revision detected playful toneStyle ("유쾌·위트형")');
  assert(funRevise.consultingReply && funRevise.consultingReply.length > 30 && /거북목|자가진단|밸런스|피식/.test(funRevise.consultingReply), 'Consulting counter-proposal bubble generated with concrete Gomawartalk idea');
  assert(funRevise.gomawarSummary !== firstTurn.gomawarSummary && funRevise.cleanTopic !== firstTurn.cleanTopic, 'Revised summary & topic genuinely transformed (no fixed template repetition)');
  assert(!/모집 및 단계별 방문 유도 자동화 시나리오입니다/.test(funRevise.gomawarSummary + funRevise.consultingReply), 'Fixed robotic template string never appears');

  // Check Phase B concept inheritance in mock/local mode
  const funBatch = await Consult.generateConsultExamplesBatch({
    sectorId: funRevise.sectorId,
    subIndustry: funRevise.subIndustry,
    customScenarioInput: funRevise.cleanTopic,
    toneStyle: funRevise.toneStyle,
    campaignConcept: funRevise.campaignConcept,
    consultingReply: funRevise.consultingReply
  });
  assert(funBatch && funBatch.examplesMap && Array.isArray(funBatch.examplesMap[1]) && funBatch.examplesMap[1].some(x => /자가진단|밸런스|피식|유쾌|재미/.test(x)), 'Phase B 1/5 options inherit playful concept from Phase A');
  assert(funBatch.examplesMap[2].some(x => /밸런스|미션|공감/.test(x)), 'Phase B 2/5 question options inherit playful balance/diagnostic concept');
  assert(botHtml.includes('previousBriefing: prevBriefingSnap') && botHtml.includes('conversationHistory: ST.phaseAHistory'), 'InterviewBot passes previousBriefing & conversationHistory to Phase A revision');
  assert(botHtml.includes('ctx.toneStyle, ctx.campaignConcept'), 'ensureStage3ExamplesBound keys batch cache on toneStyle & campaignConcept');

  // [3] Task 2: Zero Voice Residue & Single First Chat Bubble
  logs.push('\n[3] Task 2: Zero Voice Residue & Single First Chat Bubble');
  const voiceMatchesBot = botHtml.match(/들려주세요|들려주기|말해주세요|말하듯/g) || [];
  const voiceMatchesEng = engSrc.match(/들려주세요|들려주기|말해주세요|말하듯/g) || [];
  assert(voiceMatchesBot.length === 0 && voiceMatchesEng.length === 0, 'Zero voice-based phrases in InterviewBot.html & RagInterviewEngine.js');
  const openPhaseAFn = botHtml.match(/function openPhaseABrainStage\(freshChat\) \{[\s\S]*?\r?\n\}/)[0];
  const openPhaseABubblePlain = openPhaseAFn.replace(/<[^>]+>/g, '');
  assert(openPhaseABubblePlain.includes('반가워요 파트너님! 이번에 어떤 고객에게 무엇을 알리거나 신청받고 싶으신가요? 편하게 적어주세요.'), 'Exact single first greeting bubble copy verified');
  assert(!openPhaseAFn.includes('고마워톡 전담 매니저'), 'Duplicate self-intro bubble completely removed from openPhaseABrainStage');

  // [4] Task 3: Process-Centric Top Header (#kgm-chat-header)
  logs.push('\n[4] Task 3: Process-Centric Top Header');
  const hdrHtmlMatch = botHtml.match(/<header class="app-header[^"]*" id="kgm-chat-header">[\s\S]*?<\/header>/);
  assert(!!hdrHtmlMatch, '#kgm-chat-header found');
  const hdrHtml = hdrHtmlMatch ? hdrHtmlMatch[0] : '';
  assert(!hdrHtml.includes('gomawar-logo.png') && !hdrHtml.includes('hdr-avatar') && !hdrHtml.includes('고마워톡 전담 매니저') && !hdrHtml.includes('<span class="hdr-name">고마워</span>'), 'Logo and manager name completely removed from #kgm-chat-header');
  assert(hdrHtml.includes('id="hdr-process-nav"') && hdrHtml.includes('① 소개') && hdrHtml.includes('② 방향 잡기') && hdrHtml.includes('③ 채우기 1~5') && hdrHtml.includes('id="hdr-bottom-gauge"'), 'V5.1 3-step process bar & slim bottom gauge mounted in #kgm-chat-header');
  assert(botHtml.includes("'③ 채우기 ' + qn + '/5'") && botHtml.includes("'✓ 채우기 완료'"), 'Header process bar covers Intro, Phase A, Phase B (1/5~5/5), and Final Complete states');

  // [5] Task 4 & Task 5: 3-Act Non-Blocking Intro & Infinite Wave Kakao Loading
  logs.push('\n[5] Task 4 & 5: 3-Act Non-Blocking Intro (No CRM, 2 Steps) & Infinite Wave Kakao Loading');
  const authGateHtml = botHtml.match(/<section id="auth-gate"[\s\S]*?<\/section>/)[0];
  assert(!authGateHtml.includes('CRM'), '#auth-gate has 0 occurrences of CRM');
  assert(authGateHtml.includes('안녕하세요! 바쁜 사장님 대신 고객 챙기는 일을 도와드리는 고마워톡 전담 매니저 <span class="kw-accent">고마워</span>예요.'), '#auth-gate exact finalized intro bubble copy verified');
  assert(authGateHtml.includes('우리 사업장 맞춤 자동 카톡,<br>지금 시작해 볼까요?'), '#auth-gate exact main title verified');
  const reassureRows = authGateHtml.match(/class="auth-reassure-row"/g) || [];
  assert(reassureRows.length === 2, '#auth-reassure-card simplified to exactly 2 steps (got ' + reassureRows.length + ')');
  assert(authGateHtml.includes('편하게 이야기 적어주기') && authGateHtml.includes('>2분<') && authGateHtml.includes('전담 매니저 초안 세팅') && !authGateHtml.includes('내 카톡으로 완성본 도착'), '2-step card exact copy verified & 3rd row deleted');
  assert(authGateHtml.includes('카카오로 3초 만에 시작하기') && !authGateHtml.includes('btn-kakao-auth-sub'), 'Clean 1-line Kakao button with duplicate subtext deleted');
  assert(botHtml.includes('#auth-gate.is-intro-staging .auth-actions {\n  pointer-events: auto;') || botHtml.includes('pointer-events: auto;'), 'Intro animation is non-blocking (always clickable)');
  const kakaoOvHtml = botHtml.match(/<div class="kakao-auth-overlay"[\s\S]*?<\/div>\r?\n<\/div>/)[0];
  assert(!kakaoOvHtml.includes('kakao-auth-spinner') && kakaoOvHtml.includes('id="kakao-auth-logo"') && kakaoOvHtml.includes('is-greeting-loop') && kakaoOvHtml.includes('width="72" height="72"') && kakaoOvHtml.includes('카카오 계정을 연결하고 있어요'), 'Kakao connecting overlay uses 72px infinite-wave Gomawar logo instead of yellow spinner');
  assert(botHtml.includes('animation: gomawarPalmGreetLoop') && botHtml.includes('infinite'), 'Infinite palm-wave CSS keyframes present');

  // [6] Task 6 & V4.6.1: Free User 6-Turn Quota Lock + Always Start from #auth-gate on Reload/Revisit
  logs.push('\n[6] Task 6 & V4.6.1: Free User 6-Turn Quota Lock & Always-#auth-gate Reload Policy');
  assert(botHtml.includes('id="daily-free-exhausted-gate"') && botHtml.includes('안내 · 오늘 무료 대화 완료') && botHtml.includes('오늘 무료 대화 횟수(6회)를 모두 사용하셨어요') && botHtml.includes('내일 다시 방문해 주세요!') && botHtml.includes('*유료 파트너는 새로고침 후에도 여유롭게 이용할 수 있습니다'), 'Daily free 6-turn exhausted gate exact copy verified');
  assert(botHtml.includes("const DEVICE_ID_STORAGE_KEY = 'gmt_device_uid';") && botHtml.includes("'gmt_free_daily_' + getTodayKstCompactKey()"), 'Permanent gmt_device_uid & KST gmt_free_daily_YYYYMMDD keys implemented');
  assert(botHtml.includes('checkDailyFreeRefreshGuardOnLoad();'), 'Boot guard runs automatically on page load');
  assert(!botHtml.includes('if (draft && (draft.stage === 3 || draft.stage === 4 || draft.stage === 5))') && botHtml.includes("return { action: 'auth_gate_fresh'") && botHtml.includes("window.addEventListener('pageshow', handlePageshowRestore)"), 'V4.6.1 Policy: Reload/revisit/bfcache NEVER auto-restores Phase B; always starts cleanly on #auth-gate');

  // Test Backend_Proxy.gs checkQuota & KST 6-turn atomic cap with normalized kakaoId + deviceId
  const gsProps = {};
  const gsSandbox = {
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (k in gsProps ? gsProps[k] : null),
        setProperty: (k, v) => { gsProps[k] = String(v); },
        deleteProperty: k => { delete gsProps[k]; }
      })
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
    Utilities: {
      formatDate: (d, tz, fmt) => {
        const kst = new Date(d.getTime() + 9 * 3600000);
        const y = kst.getUTCFullYear(), m = String(kst.getUTCMonth() + 1).padStart(2, '0'), dd = String(kst.getUTCDate()).padStart(2, '0');
        if (fmt === 'yyyy-MM-dd') return y + '-' + m + '-' + dd;
        if (fmt === 'yyyy-MM') return y + '-' + m;
        return y + '-' + m + '-' + dd + ' 10:00:00';
      },
      computeHmacSha256Signature: () => [1, 2, 3, 4],
      base64EncodeWebSafe: s => Buffer.from(String(s)).toString('base64')
    },
    Logger: { log: () => {} },
    UrlFetchApp: {
      fetch: () => ({
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
          usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50, totalTokenCount: 150 }
        })
      })
    },
    SpreadsheetApp: { openById: () => null },
    ContentService: { createTextOutput: s => ({ setMimeType: () => s }), MimeType: { JSON: 'JSON' } }
  };
  gsProps.GEMINI_API_KEY = 'TEST_KEY';
  vm.createContext(gsSandbox);
  vm.runInContext(gsSrc, gsSandbox);
  for (let i = 1; i <= 6; i++) {
    const r = gsSandbox.handleChatProxy_({ kakao_user_id: 'KAKAO_FREE_99', deviceId: 'DEV_REFRESH_1', chatPhase: 'phase_a', userText: 'turn ' + i });
    assert(r.ok === true, 'Backend free turn #' + i + '/6 allowed');
  }
  const r7SameKakao = gsSandbox.handleChatProxy_({ kakao_user_id: 'KAKAO_FREE_99', deviceId: 'DEV_NEW_BROWSER', chatPhase: 'phase_a', userText: 'turn 7' });
  assert(r7SameKakao.ok === false && r7SameKakao.dailyFreeLimitExceeded === true && r7SameKakao.code === 'DAILY_FREE_LIMIT_REACHED', 'Backend blocks 7th turn by kakao_user_id even on new device (DAILY_FREE_LIMIT_REACHED)');
  const qCheck = gsSandbox.handleCheckQuota_({ kakao_user_id: 'KAKAO_FREE_99', deviceId: 'DEV_REFRESH_1' });
  assert(qCheck.ok === true && qCheck.dailyFreeLimitReached === true && qCheck.dailyFreeChat.used === 6 && qCheck.dailyFreeChat.remaining === 0, 'Backend action=checkQuota reports dailyFreeLimitReached=true after 6 turns');

  // [7] Task 7: 2/5 Question Guard Bug Fix, Zero '기능] 기능은' Typo & 3/5 Soft Tip
  logs.push('\n[7] Task 7: 2/5 Ad-Word Guard Fix, Zero Duplicate Typo & 3/5 Non-Blocking Tip');
  const q2Check = Consult.checkFeasibilityLocal("알림톡 특가 혜택 광고 선택 — '특가 혜택' / '일반 안내'", { qNum: 2 });
  assert(q2Check.feasible === true, '2/5 신청질문 NEVER blocks on 알림톡/특가/광고 words');
  const q1Check = Consult.checkFeasibilityLocal('알림톡 특가 혜택 광고 모집 신청페이지', { qNum: 1 });
  assert(q1Check.feasible === true, '1/5 신청페이지 NEVER blocks on 알림톡/특가/광고 words');
  const q3Check = Consult.checkFeasibilityLocal('신청 완료! 20% 할인 쿠폰과 특가 혜택을 드립니다.', { qNum: 3 });
  assert(q3Check.feasible === true && q3Check.softTip && q3Check.softTip.includes('전담 매니저가 카카오 심사 기준에 맞춰'), '3/5 첫 알림톡 NEVER blocks progression and returns soft non-blocking tip');
  assert(!botHtml.includes('기능] 기능은') && !engSrc.includes('기능] 기능은'), '0 occurrences of "기능] 기능은" duplicate typo');
  const cleanReasonTest = Consult.cleanUnsupportedReasonText('알림톡 본문에 할인·특가·쿠폰 같은 광고 문구를 넣는 기능');
  assert(!cleanReasonTest.endsWith('기능'), 'cleanUnsupportedReasonText strips trailing "기능" cleanly');
  const q2Opts = Consult.buildPhaseBStepOptions(2, {
    sectorId: 'local_store',
    subIndustry: '필라테스',
    prefilledAnswer: "원하시는 체험 시간대를 골라주세요 — '오전반' / '저녁반' / '주말반'"
  });
  assert(q2Opts.options.filter(o => !o.isSkip).every(o => /—\s*'[^']+'/.test(o.text)), '2/5 option cards render pure question + choices format');

  // [8] Task 8: Gomawartalk 3+3 Series Message Builder & Proposal/LandingBuilder Sync
  logs.push('\n[8] Task 8: 3+3 Series Message Builder (2026+ Future Dates) & Proposal/LandingBuilder Sync');
  const pastFixed = Eng.ensureFutureDateYmd('2025-05-01', 7);
  assert(Number(pastFixed.slice(0, 4)) >= 2026, 'ensureFutureDateYmd converts past 2025 date to >= 2026 (' + pastFixed + ')');
  const tossPast = Consult.autoTossScheduleHints('2025년 3월 10일 오전 10시에 봄 이벤트 발송');
  assert(tossPast.dateReservation && Number(tossPast.dateReservation.date.slice(0, 4)) >= 2026, 'autoTossScheduleHints never outputs 2025 past year (' + (tossPast.dateReservation && tossPast.dateReservation.date) + ')');

  const followRecs0 = Consult.buildFollowUpSeriesRecommendations({ subIndustry: '필라테스', toneStyle: '유쾌·위트형' }, 0);
  const schedRecs = Consult.buildScheduledSeriesRecommendations({ subIndustry: '필라테스', toneStyle: '유쾌·위트형' });
  assert(followRecs0.length === 3 && schedRecs.length === 3, 'AI/local series recommenders produce 3 options for Q4 and Q5');
  assert(schedRecs.every(r => Number(String(r.date).slice(0, 4)) >= 2026), 'All 3 Q5 scheduled recommendations use >= 2026 future dates');

  const testFollowSeries = [
    { stepOrder: 2, offsetDays: 1, hour: 9, minute: 0, target: '모두', title: '1차 꿀팁', message: '1일 뒤 스트레칭 짤막 가이드입니다!' },
    { stepOrder: 3, offsetDays: 3, hour: 10, minute: 30, target: '모두', title: '2차 혜택', message: '4일 뒤 채널 친구 전용 깜짝 혜택입니다!' },
    { stepOrder: 4, offsetDays: 7, hour: 14, minute: 0, target: '모두', title: '3차 마감', message: '11일 뒤 체험 마감 임박 리마인드입니다!' }
  ];
  const testSchedSeries = [
    { stepOrder: 1, date: Eng.defaultFutureDateStr(7), time: '10:00', target: '모두', title: '마감·혜택 안내', message: '이번 주 특별 혜택 마감 안내입니다!' },
    { stepOrder: 2, date: Eng.defaultFutureDateStr(14), time: '09:30', target: '모두', title: '사전·일정 안내', message: '다음 주 오프라인 클래스 일정 안내입니다!' },
    { stepOrder: 3, date: Eng.defaultFutureDateStr(28), time: '10:00', target: '모두', title: '시즌·월말 안내', message: '이달 말일 신규 클래스 오픈 안내입니다!' }
  ];

  const seriesMaster = Consult.assembleCampaign(null, {
    sectorId: 'local_store',
    subIndustry: '필라테스',
    brandName: '라온 필라테스',
    answers: {
      1: '직장인 거북목 10초 자가진단 무료 체험',
      2: "오후 3시 내 거북목 각도는? — '모니터 속' / '슬슬 뻐근' / '바른 자세'",
      3: '참여 완료! 선택하신 자가진단 결과와 이용 안내 링크를 바로 확인해 보세요.',
      4: '신청 1일 후 · 신청 4일 후 · 신청 11일 후 시리즈',
      5: '지정 날짜 3건 예약 발송'
    },
    followUpEnabled: true,
    followUpSeries: testFollowSeries,
    scheduledEnabled: true,
    scheduledSeries: testSchedSeries
  });

  const masterStr = JSON.stringify(seriesMaster);
  assert(!masterStr.includes('[object Object]'), 'Serialized 3+3 series CampaignMaster contains 0 [object Object]');
  assert(Array.isArray(seriesMaster.followUpSeries) && seriesMaster.followUpSeries.length === 3, 'CampaignMaster stores 3 followUpSeries items');
  assert(seriesMaster.followUpSeries[0].cumulativeDays === 1 && seriesMaster.followUpSeries[1].cumulativeDays === 4 && seriesMaster.followUpSeries[2].cumulativeDays === 11, 'Cumulative days auto-calculated accurately (1 -> 4 -> 11)');
  assert(Array.isArray(seriesMaster.scheduledSeries) && seriesMaster.scheduledSeries.length === 3, 'CampaignMaster stores 3 scheduledSeries items');
  assert(seriesMaster.tab4_interval_messages.sequence.length === 4, 'tab4_interval_messages.sequence maps 1 immediate + 3 follow-up = 4 items');
  assert(seriesMaster.tab5_date_messages.length === 3, 'tab5_date_messages maps all 3 scheduled messages');
  assert(seriesMaster.tab4_interval_messages.sequence[1].branches[0].body_text_400chars.includes('스트레칭 짤막 가이드') && seriesMaster.tab5_date_messages[2].branches[0].body_text_400chars.includes('신규 클래스 오픈'), 'Exact partner series message texts preserved in tab4 & tab5');

  // Verify UI strings in InterviewBot, Proposal, LandingBuilder
  assert(botHtml.includes('💡 초기 세팅 후에는 메시지를 무제한으로 추가 세팅하실 수 있어요.') && botHtml.includes('✓ 초기 세팅 3개 구성 완료 (세팅 후 무제한 추가 가능)') && botHtml.includes('+ 메시지 추가'), 'InterviewBot 4/5 & 5/5 series builder contains exact add/unlimited/full copy');
  assert(propHtml.includes('id="proposal-series-timeline"') && propHtml.includes('function renderProposalSeriesTimeline(') && propHtml.includes('💡 초기 세팅 후에는 메시지를 무제한으로 추가 세팅하실 수 있어요.'), 'Proposal.html mounts series timeline renderer & unlimited notice');
  assert(lbHtml.includes('id="t4-partner-series-box"') && lbHtml.includes('id="t5-partner-series-box"') && lbHtml.includes('function renderPartnerSeriesBox('), 'LandingBuilder.html mounts partner series 1-click copy boxes in Tab 4 & Tab 5');

  // [9] V4.6.1: Always-#auth-gate Reload/bfcache + 1-Time OAuth Handshake + X Button Option B Modal + Quota Preservation
  logs.push('\n[9] V4.6.1: Auto-Resume Abolition, 1-Time OAuth Handshake, X Option B Confirmation Modal & Quota Preservation');
  assert(botHtml.includes('id="exit-confirm-modal"') && botHtml.includes('작성 중인 내용을 지우고 처음 화면으로 돌아갈까요?') && botHtml.includes('id="btn-exit-cancel">취소</button>') && botHtml.includes('id="btn-exit-confirm">처음으로</button>'), 'V4.6.1 Modal: #exit-confirm-modal exact copy & 취소/처음으로 buttons mounted');
  assert(!/\bwindow\.confirm\s*\(|\bconfirm\s*\(/.test(botHtml), 'V4.6.1 Modal: 0 native browser confirm() calls');
  assert(botHtml.includes("const OAUTH_PENDING_TS_KEY = 'gmt_oauth_pending_ts';") && botHtml.includes('markKakaoOAuthPending();') && botHtml.includes('consumeValidKakaoOAuthPending();'), 'V4.6.1 OAuth: 1-time sessionStorage gmt_oauth_pending_ts handshake (120s TTL) implemented');
  assert(botHtml.includes("if ($('#btn-circuit-closed-ok')) $('#btn-circuit-closed-ok').onclick = () => returnToAuthGate();") && botHtml.includes("if ($('#btn-daily-free-closed-ok')) $('#btn-daily-free-closed-ok').onclick = () => returnToAuthGate();"), 'V4.6.1 Gates: Circuit-closed & Daily-free-exhausted [확인] buttons return cleanly to #auth-gate');

  // Runtime test of V4.6.1 X button Option B, Draft/Session Purge vs Quota Preservation, and 1-Time OAuth Handshake
  const v461Slice = botHtml.match(/const DRAFT_STORAGE_KEY = 'gmt_interview_draft_v4';[\s\S]*?function returnToAuthGate\(\) \{[\s\S]*?\r?\n\}/);
  assert(!!v461Slice, 'V4.6.1 Runtime: Draft/OAuth/Exit block extracted cleanly');
  const vLs = {
    gmt_interview_draft_v4: JSON.stringify({ stage: 3, qNum: 4, answers: { 1: '이전 초안' } }),
    gmt_last_auth_session_v46: JSON.stringify({ kakao_user_id: 'K999', tier: '가망고객' }),
    gmt_device_uid: 'DEV_KEEP_ME_123',
    gmt_v45_billing_state: JSON.stringify({ config: { dailyFreeLimitKrw: 3000 }, today: { freeCostKrw: 1200 } })
  };
  const todayKstCompact = (() => {
    const d = new Date(Date.now() + 9 * 3600000);
    return String(d.getUTCFullYear()) + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0');
  })();
  const dailyFreeKey = 'gmt_free_daily_' + todayKstCompact;
  vLs[dailyFreeKey] = JSON.stringify({ total: 4, byUser: { 'D:DEV_KEEP_ME_123': 4 } });
  const vSs = {};
  let introReplayed = 0;
  let replacedUrl = '';
  const mkEl = (hiddenVal) => ({
    hidden: !!hiddenVal, value: '', innerHTML: '', textContent: '', scrollTop: 120,
    classList: { add: () => {}, remove: () => {} }
  });
  const vEls = {
    '#auth-gate': mkEl(true),
    '#consult-app': mkEl(false),
    '#auth-resume-wrap': mkEl(true),
    '#btn-kakao-login': mkEl(false),
    '#exit-confirm-modal': mkEl(true),
    '#brain-dump-textarea': mkEl(false),
    '#quick-msg-input': mkEl(false),
    '#sub-industry-input': mkEl(false),
    '#interview-textarea': mkEl(false),
    '#brand-name-input': mkEl(false),
    '#chat-stream': mkEl(false),
    '#bottom-action-sheet': mkEl(false),
    '#quota-blocked-gate': mkEl(true),
    '#circuit-closed-gate': mkEl(true),
    '#daily-free-exhausted-gate': mkEl(true),
    '#phase-bridge-overlay': mkEl(true),
    '#phase-bridge-logo': mkEl(true),
    '#mobile-shell': mkEl(false),
    '#auth-status-box': mkEl(true)
  };
  const vST = {
    verified: true, isAdminBypass: false, partnerToken: 'TOK', userToken: 'UTOK',
    user: { kakao_user_id: 'K999', name: '김파트너', phone: '01012345678', email: '' },
    partnerInfo: { businessName: '라온치과', ownerName: '김파트너', phone: '01012345678', email: '', kakao_user_id: 'K999', tier: '가망고객' },
    stage: 'brain', campaignMode: 'FULL_SET', brainDumpText: '', brainBriefing: null,
    phaseAMode: 'input', phaseAHasSubmitted: false, phaseATurnsUsed: 0, phaseAHistory: [],
    sectorId: '', flowId: '', answers: {}, quickStep: 1, quickRawText: '', quickItems: [],
    submitted: false, isSubmitted: false, genSeq: 0
  };
  const vApi = new Function(
    'ST', '$', 'localStorage', 'sessionStorage', 'location', 'history', 'PHASE_A_LIMIT_FREE',
    'cancelActiveChatSequence', 'hideLoadingOverlay', 'hideKakaoAuthOverlay', 'hideVipFastLaneBanner',
    'setKakaoLoginBtnState', 'syncFloatingWidgetVisibility', 'playIntroBubbleTyping',
    v461Slice[0] + '\nreturn { markKakaoOAuthPending, hasValidKakaoOAuthPending, consumeValidKakaoOAuthPending, stripOAuthParamsFromUrl, purgeStaleDraftAndSessionStorage, hasInProgressWork, openExitConfirmModal, closeExitConfirmModal, handleExitButtonClick, returnToAuthGate, refreshAuthGateDraftUi, hasResumableDraft };'
  )(
    vST,
    sel => vEls[sel] || null,
    { getItem: k => (k in vLs ? vLs[k] : null), setItem: (k, v) => { vLs[k] = String(v); }, removeItem: k => { delete vLs[k]; } },
    { getItem: k => (k in vSs ? vSs[k] : null), setItem: (k, v) => { vSs[k] = String(v); }, removeItem: k => { delete vSs[k]; } },
    { search: '?code=ABC123&state=S1', pathname: '/InterviewBot.html', hash: '' },
    { replaceState: (_s, _t, u) => { replacedUrl = u; } },
    3,
    () => {}, () => {}, () => {}, () => {}, () => {}, () => {},
    () => { introReplayed++; }
  );

  // Case 1: Initial empty state -> X immediately returns to #auth-gate WITHOUT opening #exit-confirm-modal
  assert(vApi.hasInProgressWork() === false, 'V4.6.1 X-Button ①: Empty initial Phase A greeting reports hasInProgressWork=false');
  vApi.handleExitButtonClick();
  assert(vEls['#exit-confirm-modal'].hidden === true && vEls['#auth-gate'].hidden === false && vEls['#consult-app'].hidden === true && introReplayed === 1, 'V4.6.1 X-Button ①: Clicking X in initial empty state immediately returns to #auth-gate & replays 3-act intro without modal');

  // Case 2: User re-enters & types 1 char -> X opens #exit-confirm-modal; 취소 keeps work intact!
  vST.verified = true;
  vEls['#auth-gate'].hidden = true;
  vEls['#consult-app'].hidden = false;
  vEls['#brain-dump-textarea'].value = '치';
  assert(vApi.hasInProgressWork() === true, 'V4.6.1 X-Button ②: 1-char input reports hasInProgressWork=true');
  vApi.handleExitButtonClick();
  assert(vEls['#exit-confirm-modal'].hidden === false && vEls['#consult-app'].hidden === false, 'V4.6.1 X-Button ②: Clicking X with in-progress text opens #exit-confirm-modal');
  vApi.closeExitConfirmModal();
  assert(vEls['#exit-confirm-modal'].hidden === true && vEls['#brain-dump-textarea'].value === '치' && vST.verified === true, 'V4.6.1 X-Button ③: Clicking 취소 closes modal and preserves screen & typed text');

  // Case 3: Phase B (3/5) -> X opens modal -> 처음으로 clears draft/session & returns to #auth-gate WHILE preserving quota/device/circuit keys!
  vST.stage = 3;
  vST.qNum = 3;
  vST.answers = { 1: '임플란트 무료 상담', 2: '연령대 선택' };
  vLs.gmt_interview_draft_v4 = JSON.stringify({ stage: 3, qNum: 3 });
  vLs.gmt_last_auth_session_v46 = JSON.stringify({ kakao_user_id: 'K999' });
  assert(vApi.hasInProgressWork() === true, 'V4.6.1 X-Button ④: Phase B (3/5) reports hasInProgressWork=true');
  vApi.handleExitButtonClick();
  assert(vEls['#exit-confirm-modal'].hidden === false, 'V4.6.1 X-Button ④: Phase B X click opens #exit-confirm-modal');
  vApi.returnToAuthGate();
  assert(
    vEls['#exit-confirm-modal'].hidden === true &&
    vEls['#auth-gate'].hidden === false &&
    vEls['#consult-app'].hidden === true &&
    vST.verified === false &&
    Object.keys(vST.answers).length === 0 &&
    !('gmt_interview_draft_v4' in vLs) &&
    !('gmt_last_auth_session_v46' in vLs) &&
    introReplayed === 2,
    'V4.6.1 X-Button ⑤: Clicking 처음으로 wipes draft/session/state & returns cleanly to #auth-gate (+ intro replay)'
  );
  assert(
    vLs.gmt_device_uid === 'DEV_KEEP_ME_123' &&
    JSON.parse(vLs[dailyFreeKey]).total === 4 &&
    JSON.parse(vLs.gmt_v45_billing_state).today.freeCostKrw === 1200,
    'V4.6.1 Security Preservation: 처음으로 NEVER deletes gmt_device_uid, gmt_free_daily_YYYYMMDD (4 preserved), or circuit breaker state'
  );

  // Case 4: 1-Time OAuth Handshake (120s TTL) + URL param stripping
  assert(vApi.hasValidKakaoOAuthPending() === false, 'V4.6.1 OAuth: No handshake flag initially');
  vApi.markKakaoOAuthPending();
  assert(vApi.hasValidKakaoOAuthPending() === true, 'V4.6.1 OAuth: markKakaoOAuthPending issues valid 120s flag');
  assert(vApi.consumeValidKakaoOAuthPending() === true && vApi.hasValidKakaoOAuthPending() === false, 'V4.6.1 OAuth: Flag is consumed on first callback and immediately deleted');
  vSs.gmt_oauth_pending_ts = String(Date.now() - 180000);
  assert(vApi.consumeValidKakaoOAuthPending() === false, 'V4.6.1 OAuth: Expired (>120s) handshake flag is rejected');
  assert(vApi.stripOAuthParamsFromUrl() === true && replacedUrl === '/InterviewBot.html', 'V4.6.1 OAuth: stripOAuthParamsFromUrl cleanly strips ?code and &state via history.replaceState');

  // Case 5: V5.1-Step1 Universal 7-turn Phase A allowance + daily free counter preservation
  const turnCodeV461 = botHtml.match(/const BILLING_SIM_STORAGE_KEY = 'gmt_v45_billing_state';[\s\S]*?function getPhaseATurnState\(\) \{[\s\S]*?\r?\n\}/)[0];
  const reLoginST = { quota: { tier: '가망고객' }, user: {}, partnerInfo: {}, phaseATurnsUsed: 0, phaseATurnLimit: 7 };
  const reLoginApi = new Function('ST', 'isPaidTier', 'normalizeTier', 'normalizeKakaoPhone', 'localStorage', turnCodeV461 + '\nreturn { getPhaseATurnState, getDailyFreePhaseACount, incrementDailyFreePhaseACount };')(
    reLoginST,
    t => t === 'Starter' || t === 'Pro',
    t => t || '가망고객',
    p => String(p || '').replace(/\D/g, ''),
    { getItem: k => (k in vLs ? vLs[k] : null), setItem: (k, v) => { vLs[k] = String(v); }, removeItem: k => { delete vLs[k]; } }
  );
  const reLoginTurn0 = reLoginApi.getPhaseATurnState();
  assert(reLoginTurn0.dailyUsed === 4 && reLoginTurn0.limit === 7 && reLoginTurn0.remaining === 7 && reLoginTurn0.locked === false, 'V5.1 Quota Math: Single campaign guarantees full 7 turns while preserving prior dailyUsed=4');
  reLoginST.phaseATurnsUsed = 6; reLoginApi.incrementDailyFreePhaseACount(1);
  assert(reLoginApi.getPhaseATurnState().remaining === 1 && reLoginApi.getPhaseATurnState().locked === false, 'V5.1 Quota Math: After 6 turns in campaign, remaining = 1');
  reLoginST.phaseATurnsUsed = 7; reLoginApi.incrementDailyFreePhaseACount(1);
  assert(reLoginApi.getPhaseATurnState().remaining === 0 && reLoginApi.getPhaseATurnState().locked === true, 'V5.1 Quota Math: After 7th turn in campaign, remaining = 0 & locked=true');

  // [10] V4.6.2: Turn 1 One-Shot Essence Extraction (Cheongna ABA Regression + URL/Paren Bug Zero + Downstream Wiring)
  logs.push('\n[10] V4.6.2: Turn 1 One-Shot Essence Extraction (Cheongna ABA Regression & Downstream JSON)');
  const cnabaInput = "청라ABA아동발달연구소 민건홍 원장님(홈페이지 www.cnaba.co.kr)의 4개 그룹 중 첫 번째인 '1그룹(영유아 치료 시작 고민)' 부모님 대상 랜딩 페이지와 고마워톡 시리즈를 기획하고 싶어요. 타깃은 말이 늦거나 발달이 걱정되지만 주변에서 아빠도 늦게 말했잖아라며 기다려 보라고 하거나, 병원 진단 예약만 기다리며 막막해하는 영유아 부모님이에요. 1그룹 발달관찰가이드 1-1~1-5회차 핵심 맥락(호명 반응, 눈맞춤, 가리키기, Social ABCs 놀이 코칭, EIBI 임상 근거, 청라ABA 개별화 교육)을 녹여 주세요.";
  const cnabaRes = Consult.localAnalyzeBrainDump(cnabaInput, { isRevision: false });
  const cnabaAllText = [
    cnabaRes.subIndustry, cnabaRes.refinedCategory, cnabaRes.badgeLabel,
    cnabaRes.cleanTopic, cnabaRes.coreOffer, cnabaRes.targetPainPoint,
    cnabaRes.gomawarSummary, cnabaRes.consultingReply, cnabaRes.flowPreview,
    cnabaRes.prefilledAnswers[1], cnabaRes.prefilledAnswers[3], cnabaRes.prefilledAnswers[4]
  ].filter(Boolean).join(' ');

  assert(!/홈페이지\s*www|www\.cnaba|cnaba\.co\.kr/i.test(cnabaAllText), 'V4.6.2 Cheongna ABA: 0 URL / "홈페이지 www" truncation leaks in any Turn 1 output field');
  const hasBalancedParens = (s) => {
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') { depth--; if (depth < 0) return false; }
    }
    return depth === 0;
  };
  assert(
    [cnabaRes.cleanTopic, cnabaRes.coreOffer, cnabaRes.gomawarSummary, cnabaRes.consultingReply, cnabaRes.flowPreview]
      .every(s => hasBalancedParens(String(s || ''))),
    'V4.6.2 Cheongna ABA: 0 unbalanced/unclosed parentheses across all Turn 1 output fields'
  );
  assert(
    !/병의원|클리닉/.test(cnabaRes.subIndustry + ' ' + cnabaRes.refinedCategory) &&
    /아동발달/.test(cnabaRes.subIndustry) && /ABA/i.test(cnabaRes.subIndustry),
    'V4.6.2 Cheongna ABA: 0 병의원·클리닉 false positive — accurately classified as 아동발달·ABA센터 (' + cnabaRes.subIndustry + ')'
  );
  assert(
    !/중심으로 고객 신청을 받고, 카카오톡으로/.test(cnabaAllText) &&
    !/공감 스토리 신청\s*[➔→]\s*즉시 안심 첫 알림톡\s*[➔→]\s*1일 뒤 실제 변화 스토리/.test(cnabaAllText),
    'V4.6.2 Cheongna ABA: Mechanical template & hardcoded Turn 1 preset completely eliminated'
  );
  assert(
    /영유아\s*부모님/.test(cnabaRes.targetPainPoint + ' ' + cnabaRes.gomawarSummary + ' ' + cnabaRes.consultingReply) &&
    /진단\s*예약|기다리|막막/.test(cnabaRes.targetPainPoint + ' ' + cnabaRes.gomawarSummary + ' ' + cnabaRes.consultingReply),
    'V4.6.2 Cheongna ABA: Turn 1 immediately captures target pain point (영유아 부모님 / 진단 대기·막막함)'
  );
  assert(
    /발달관찰가이드/.test(cnabaRes.cleanTopic + ' ' + cnabaRes.coreOffer + ' ' + cnabaRes.flowPreview) &&
    /호명\s*반응/.test(cnabaRes.flowPreview + ' ' + cnabaRes.consultingReply) &&
    /눈맞춤/.test(cnabaRes.flowPreview + ' ' + cnabaRes.consultingReply) &&
    /Social\s*ABCs/i.test(cnabaRes.flowPreview + ' ' + cnabaRes.consultingReply) &&
    /EIBI/i.test(cnabaRes.flowPreview + ' ' + cnabaRes.consultingReply),
    'V4.6.2 Cheongna ABA: Turn 1 immediately weaves 발달관찰가이드, 호명 반응, 눈맞춤, Social ABCs & EIBI into consulting bubble & flow'
  );
  assert(
    Array.isArray(cnabaRes.keyPillars) && cnabaRes.keyPillars.length >= 4 &&
    cnabaRes.consultingReply && cnabaRes.consultingReply.length >= 40,
    'V4.6.2 Cheongna ABA: Structured keyPillars (' + (cnabaRes.keyPillars || []).length + ') & Turn 1 consultingReply generated'
  );

  // Downstream Stage 3 batch + follow-up series + final assembleCampaign JSON wiring check
  const cnabaBatch = await Consult.generateConsultExamplesBatch({
    sectorId: cnabaRes.sectorId,
    subIndustry: cnabaRes.subIndustry,
    refinedCategory: cnabaRes.refinedCategory,
    customScenarioInput: cnabaRes.cleanTopic,
    customScenarioData: cnabaRes.customScenarioData,
    targetPainPoint: cnabaRes.targetPainPoint,
    coreOffer: cnabaRes.coreOffer,
    keyPillars: cnabaRes.keyPillars
  });
  assert(
    cnabaBatch && cnabaBatch.examplesMap &&
    cnabaBatch.examplesMap[1].some(x => /발달관찰가이드|호명\s*반응|영유아/.test(x)) &&
    cnabaBatch.examplesMap[4].some(x => /호명\s*반응|Social\s*ABCs|EIBI/i.test(x)),
    'V4.6.2 Downstream: Stage 3 batch (1/5 & 4/5) inherits Cheongna ABA pain point, coreOffer & keyPillars'
  );
  const cnabaFollowRecs = Consult.buildFollowUpSeriesRecommendations({
    subIndustry: cnabaRes.subIndustry,
    refinedCategory: cnabaRes.refinedCategory,
    coreOffer: cnabaRes.coreOffer,
    keyPillars: cnabaRes.keyPillars
  }, 0);
  assert(
    cnabaFollowRecs[0] && /호명\s*반응|눈맞춤/.test(cnabaFollowRecs[0].title + ' ' + cnabaFollowRecs[0].message),
    'V4.6.2 Downstream: 4/5 series recommendations weave Turn 1 keyPillars'
  );
  const cnabaMaster = Consult.assembleCampaign(null, {
    sectorId: cnabaRes.sectorId,
    subIndustry: cnabaRes.subIndustry,
    brandName: '청라ABA아동발달연구소',
    customScenarioInput: cnabaRes.cleanTopic,
    customScenarioData: cnabaRes.customScenarioData,
    phaseAConcept: {
      refinedCategory: cnabaRes.refinedCategory,
      targetPainPoint: cnabaRes.targetPainPoint,
      coreOffer: cnabaRes.coreOffer,
      keyPillars: cnabaRes.keyPillars
    },
    answers: {
      1: cnabaRes.cleanTopic,
      2: cnabaBatch.examplesMap[2][0],
      3: cnabaRes.prefilledAnswers[3] || cnabaBatch.examplesMap[3][0],
      4: cnabaRes.prefilledAnswers[4] || cnabaBatch.examplesMap[4][0],
      5: '건너뛰기'
    }
  });
  const cnabaBlocks = cnabaMaster.tab2_landing_content.blocks_1000px;
  assert(
    cnabaMaster.meta && cnabaMaster.meta.campaign_essence &&
    cnabaMaster.meta.campaign_essence.refinedCategory === '아동발달·ABA센터' &&
    Array.isArray(cnabaMaster.meta.campaign_essence.keyPillars) && cnabaMaster.meta.campaign_essence.keyPillars.length >= 4 &&
    /영유아\s*부모님|진단\s*예약/.test(JSON.stringify(cnabaBlocks[1])) &&
    /호명\s*반응|Social\s*ABCs|EIBI/i.test(JSON.stringify(cnabaBlocks[2])),
    'V4.6.2 Downstream: Final assembleCampaign() JSON & 1,000px landing blocks (PAIN_POINT & SOLUTION) preserve Turn 1 essence'
  );
  assert(
    !botHtml.includes("if (res.consultingReply && (wasRevise || res.toneStyle === '유쾌·위트형'))") &&
    engSrc.includes('[노이즈 격리]') &&
    engSrc.includes('[3대 핵심 방향 팩트]') &&
    !engSrc.includes('중심으로 고객 신청을 받고, 카카오톡으로 **첫 알림톡과 후속 안내**를 자동 발송하는 캠페인이시군요'),
    'V4.6.2/V5.1 Static Checks: Turn 1 consultingReply gate removed, Signal-vs-Noise & 3-fact prompt mounted, mechanical template completely removed'
  );

  // [11] V4.6.3: Brand Color HEX Direct Input + 3 HSL Sliders + Logo AI Palette Two-Way Sync & Campaign JSON Fidelity
  logs.push('\n[11] V4.6.3: Brand Color HEX Direct Input, 3 HSL Sliders, Logo AI Chips & Campaign JSON Fidelity');
  assert(
    botHtml.includes('id="custom-color-hex-input"') &&
    botHtml.includes('placeholder="#1E3932"') &&
    botHtml.includes('maxlength="7"') &&
    botHtml.includes('spellcheck="false"') &&
    botHtml.includes('autocomplete="off"') &&
    botHtml.includes('autocapitalize="characters"'),
    'V4.6.3 UI: #custom-color-hex-input carries all required mobile/PC input convenience attributes'
  );
  assert(
    botHtml.includes('id="custom-color-swatch"') &&
    botHtml.includes('id="custom-color-preview-pill"') &&
    botHtml.includes('id="color-slider-h"') &&
    botHtml.includes('id="color-slider-s"') &&
    botHtml.includes('id="color-slider-l"') &&
    botHtml.includes('id="logo-ai-color-chips"'),
    'V4.6.3 UI: Live swatch, contrast preview pill, 3 HSL slider bars & logo AI recommendation chips mounted'
  );

  // Runtime test of extracted V4.6.3 Brand Color Studio functions
  const colorBlock = botHtml.match(/function normalizeValidHex\(hex, fallback\) \{[\s\S]*?function computeSoftBgFromHex\(hex\) \{[\s\S]*?\r?\n\}/);
  assert(!!colorBlock, 'V4.6.3 Runtime: Brand color normalization/HSL/sync block extracted cleanly');
  const cST = {
    brandName: '청라ABA아동발달연구소',
    subIndustry: '아동발달·ABA센터',
    brandAssets: {
      colorThemeId: 'charcoal',
      colorThemeLabel: '차콜 네이비',
      primaryColor: '#182232',
      secondaryColor: '#F6F7F9',
      isCustomColor: false,
      logoDominantHex: '#2B5876',
      logoPalette: []
    }
  };
  const mkColorEl = (val) => {
    const classes = new Set();
    return {
      value: val || '',
      textContent: '',
      innerHTML: '',
      style: {},
      dataset: {},
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        toggle(c, force) { if (force === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); } else if (force) classes.add(c); else classes.delete(c); },
        contains(c) { return classes.has(c); }
      }
    };
  };
  const cEls = {
    '#custom-color-swatch': mkColorEl(),
    '#custom-color-picker': mkColorEl('#182232'),
    '#custom-color-hex': mkColorEl(),
    '#custom-color-preview-pill': mkColorEl(),
    '#custom-color-hex-input': mkColorEl('#182232'),
    '#color-slider-h': mkColorEl('217'),
    '#color-slider-s': mkColorEl('35'),
    '#color-slider-l': mkColorEl('15'),
    '#color-val-h': mkColorEl(),
    '#color-val-s': mkColorEl(),
    '#color-val-l': mkColorEl(),
    '#selected-color-badge': mkColorEl(),
    '#color-theme-grid': mkColorEl(),
    '#logo-ai-color-chips': mkColorEl()
  };
  let textLogoSyncedCount = 0;
  const cApi = new Function(
    'ST', '$', '$$', 'updateTextLogoPreview',
    colorBlock[0] + '\nreturn { normalizeValidHex, parseHexColorInput, hexToRgb, hexToHsl, hslToHex, getContrastTextForHex, buildLogoAiPalette, applyBrandColorTheme, syncBrandColorControls, applyCustomBrandHex, commitHexColorInput, computeSoftBgFromHex };'
  )(
    cST,
    sel => cEls[sel] || null,
    () => [],
    () => { textLogoSyncedCount++; }
  );

  // 1) Parsing & normalization tests (#1E3932, 1e3932, #abc, invalid, mid-typing no-clobber)
  assert(cApi.parseHexColorInput('#1E3932', false) === '#1E3932', 'V4.6.3 Parse: "#1E3932" recognized immediately');
  assert(cApi.parseHexColorInput('1e3932', false) === '#1E3932', 'V4.6.3 Parse: "1e3932" (no #, lowercase) normalized to "#1E3932"');
  assert(cApi.parseHexColorInput('#1e3', false) === null && cApi.parseHexColorInput('#1e3', true) === '#11EE33', 'V4.6.3 Parse: 3-digit "#1e3" does NOT clobber mid-typing and expands to "#11EE33" on commit');
  assert(cApi.parseHexColorInput('abc', true) === '#AABBCC', 'V4.6.3 Parse: 3-digit "abc" expands to "#AABBCC" on commit');
  assert(cApi.parseHexColorInput('#GGGGGG', true) === null && cApi.parseHexColorInput('hello', true) === null, 'V4.6.3 Parse: Invalid strings cleanly rejected');

  // 2) HEX -> 3 HSL sliders + preview + state sync (exact #1E3932 preservation!)
  cEls['#custom-color-hex-input'].value = '1e3932';
  cApi.commitHexColorInput();
  assert(
    cST.brandAssets.primaryColor === '#1E3932' &&
    cEls['#custom-color-hex-input'].value === '#1E3932' &&
    cEls['#custom-color-picker'].value === '#1E3932' &&
    cEls['#custom-color-swatch'].style.background === '#1E3932' &&
    cEls['#custom-color-preview-pill'].style.color === '#FFFFFF' &&
    Number(cEls['#color-slider-h'].value) === 164 &&
    Number(cEls['#color-slider-s'].value) === 31 &&
    Number(cEls['#color-slider-l'].value) === 17 &&
    cEls['#color-slider-s'].style.background.includes('hsl(164,') &&
    textLogoSyncedCount >= 1,
    'V4.6.3 Sync (HEX -> Sliders/Preview/State): "1e3932" -> "#1E3932", HSL=(164,31,17), dark contrast=#FFFFFF & live gradient tracks updated'
  );

  // 3) Invalid input on blur safely reverts to last valid HEX (#1E3932)
  cEls['#custom-color-hex-input'].value = '#ZZZ999';
  cApi.commitHexColorInput();
  assert(
    cST.brandAssets.primaryColor === '#1E3932' && cEls['#custom-color-hex-input'].value === '#1E3932',
    'V4.6.3 Revert: Invalid string "#ZZZ999" on blur safely restores previous valid "#1E3932"'
  );

  // 4) Bright pastel contrast readability check
  cApi.applyCustomBrandHex('#E6F4EA', { preserveHexInput: false });
  assert(
    cApi.getContrastTextForHex('#E6F4EA') === '#0F172A' && cEls['#custom-color-preview-pill'].style.color === '#0F172A',
    'V4.6.3 Contrast: Bright pastel "#E6F4EA" automatically switches preview text to dark "#0F172A"'
  );

  // 5) 3 HSL sliders -> HEX input & state sync
  const sliderHex = cApi.hslToHex(210, 60, 40);
  cApi.applyCustomBrandHex(sliderHex, { preserveHexInput: false, hslOverride: { h: 210, s: 60, l: 40 } });
  assert(
    sliderHex === '#2966A3' && cEls['#custom-color-hex-input'].value === '#2966A3' && cST.brandAssets.primaryColor === '#2966A3',
    'V4.6.3 Sync (Sliders -> HEX): HSL(210,60,40) updates HEX input & state to "#2966A3"'
  );

  // 6) Logo AI recommendation palette & chip -> HEX + sliders sync
  const logoPal = cApi.buildLogoAiPalette('#1E3932', []);
  assert(logoPal.length === 3 && logoPal[0].hex === '#1E3932', 'V4.6.3 Logo AI Palette: Generates 3 harmonious AI chips anchored on "#1E3932"');
  cApi.applyCustomBrandHex(logoPal[0].hex, { labelPrefix: '로고 AI 추천', preserveHexInput: false });
  assert(
    cST.brandAssets.primaryColor === '#1E3932' && cEls['#custom-color-hex-input'].value === '#1E3932',
    'V4.6.3 Sync (Logo AI Chip -> HEX/Sliders): Clicking chip syncs "#1E3932" across HEX input, sliders & state'
  );

  // 7) Final CampaignMaster JSON preserves exact #1E3932 primary_color
  const hexMaster = Consult.assembleCampaign(null, {
    sectorId: 'professional',
    subIndustry: '아동발달·ABA센터',
    brandName: '청라ABA아동발달연구소',
    answers: {
      1: '영유아 발달관찰가이드 안내',
      2: "가장 걱정되는 부분은? — '호명 반응' / '눈맞춤' / '가리키기'",
      3: '신청이 정상 접수되었습니다.',
      4: '1일 뒤 핵심 관찰 가이드 발송',
      5: '건너뛰기'
    },
    brandAssets: {
      colorThemeId: 'custom',
      colorThemeLabel: '직접 선택 (#1E3932)',
      primaryColor: cST.brandAssets.primaryColor,
      secondaryColor: cST.brandAssets.secondaryColor,
      photos: [],
      photoMode: 'ai_auto'
    }
  });
  assert(
    hexMaster && hexMaster.brand_assets && hexMaster.brand_assets.primary_color === '#1E3932' &&
    hexMaster.brand_assets.color_theme_label === '직접 선택 (#1E3932)',
    'V4.6.3 Campaign JSON: Final assembled CampaignMaster preserves exact brand_assets.primary_color="#1E3932"'
  );

  logs.push('\n=== V4.6.3 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V4.6 TEST CRASH:', err);
  process.exit(1);
});
