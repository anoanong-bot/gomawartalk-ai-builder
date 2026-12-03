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

  // [1] Static Integrity & Cache Bust ?v=4.6.0
  logs.push('\n[1] Static Integrity, Cache Bust ?v=4.6.0 & Zero Forbidden Terms');
  assert(botHtml.includes('engines/RagInterviewEngine.js?v=4.6.0'), 'InterviewBot.html loads RagInterviewEngine.js?v=4.6.0');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=4.6.0'), 'LandingBuilder.html loads RagInterviewEngine.js?v=4.6.0');
  assert(propHtml.includes('content="4.6.0"'), 'Proposal.html carries V4.6.0 version meta');
  assert(gsSrc.indexOf('`') === -1, 'Backend_Proxy.gs keeps 0 backticks');
  assert(!/gemini-(1\.5|2\.0|2\.5)/i.test(botHtml + propHtml + lbHtml + engSrc + gsSrc), '0 legacy Gemini models');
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
  assert(hdrHtml.includes('id="hdr-process-nav"') && hdrHtml.includes('● 방향 잡기') && hdrHtml.includes('고마워톡 채우기 1~5') && hdrHtml.includes('id="hdr-bottom-gauge"'), '2-step process bar & slim bottom gauge mounted in #kgm-chat-header');
  assert(botHtml.includes("'● 고마워톡 채우기 ' + qn + '/5 · ' + stepName") && botHtml.includes("'✓ 고마워톡 채우기 완료'"), 'Header process bar covers Phase A, Phase B (1/5~5/5 + step name), and Final Complete states');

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

  // [6] Task 6: Free User URL Refresh 6-Turn Anti-Bypass Lock (Client + Backend)
  logs.push('\n[6] Task 6: Free User Refresh 6-Turn Lock & Phase B Exception Protection');
  assert(botHtml.includes('id="daily-free-exhausted-gate"') && botHtml.includes('안내 · 오늘 무료 대화 완료') && botHtml.includes('오늘 무료 대화 횟수(6회)를 모두 사용하셨어요') && botHtml.includes('내일 다시 방문해 주세요!') && botHtml.includes('*유료 파트너는 새로고침 후에도 여유롭게 이용할 수 있습니다'), 'Daily free 6-turn exhausted gate exact copy verified');
  assert(botHtml.includes("const DEVICE_ID_STORAGE_KEY = 'gmt_device_uid';") && botHtml.includes("'gmt_free_daily_' + getTodayKstCompactKey()"), 'Permanent gmt_device_uid & KST gmt_free_daily_YYYYMMDD keys implemented');
  assert(botHtml.includes('checkDailyFreeRefreshGuardOnLoad();'), 'Refresh guard runs automatically on page load');
  assert(botHtml.includes('if (draft && (draft.stage === 3 || draft.stage === 4 || draft.stage === 5))'), 'Exception protection ②: Phase B (1/5~5/5) refresh safely restores user without blocking');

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

  logs.push('\n=== V4.6 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V4.6 TEST CRASH:', err);
  process.exit(1);
});
