'use strict';

/**
 * Suite 05 — 4-Entry Unified Funnel, Full-Width Focus Interview (Steps 1~4), Copy Quality & Branching Blueprint (CDP)
 * Maps to: ARCHITECTURE.md §2 (4 Entry Points -> enterV105UnifiedStep1 -> Steps 1~4 -> #stage-blueprint)
 */

const vm = require('vm');
const {
  createSuite,
  readUtf8,
  createStaticAndProxyServer,
  launchHeadlessBrowser,
  getFreePort,
  sleep
} = require('./helpers/test_runtime');

async function run() {
  const t = createSuite('SUITE 05: 4-ENTRY UNIFIED FUNNEL, STEPS 1~4 INTERVIEW & BRANCHING BLUEPRINT (§2)');

  // ── [1] Pure Engine Verification: Offer Detection, Topic Noun Distillation & Zero Mid-Word Truncation ──
  t.section('[1] Pure Engine: detectCommercialOfferPresence, extractConciseTopicNoun & Zero Truncation');
  const ragSrc = readUtf8('engines/RagInterviewEngine.js');
  const engCtx = {
    window: null, console, Date, Math, JSON, RegExp, Array, Object, String, Number, Boolean, Promise, setTimeout, clearTimeout,
    localStorage: { getItem: () => '', setItem: () => {}, removeItem: () => {} },
    location: { protocol: 'file:', hostname: '' }
  };
  engCtx.window = engCtx;
  vm.createContext(engCtx);
  vm.runInContext(ragSrc, engCtx, { filename: 'RagInterviewEngine.js' });
  const Eng = engCtx.RagInterviewEngine;

  const comedyCheck = Eng.detectCommercialOfferPresence({
    sourceType: 'youtube',
    title: '2000년대 학원 추억 및 Y2K 감성 코미디 콘텐츠',
    description: '2000년대 초등 시절 추억과 공감 코미디! 구독과 좋아요 부탁해요',
    bodySnippet: '2000년대 학원 추억 공감 코미디 영상입니다. 댓글 참여 유도'
  });
  const offerCheck = Eng.detectCommercialOfferPresence({
    sourceType: 'web',
    title: '초등 사고력 수학 온라인 특강 수강 신청 모집',
    description: '초등학생 학부모를 위한 사고력 수학 온라인 특강 정규반 모집',
    bodySnippet: '사고력 수학 온라인 특강 수강 신청 안내'
  });
  t.assert(comedyCheck.has_clear_commercial_offer === false, 'detectCommercialOfferPresence flags non-commercial Y2K comedy YouTube video accurately');
  t.assert(offerCheck.has_clear_commercial_offer === true, 'detectCommercialOfferPresence detects explicit commercial offer accurately');

  const wikiNoun = Eng.extractConciseTopicNoun('wiki를 만드는 방법을 알려주는 강의');
  const taxNoun = Eng.extractConciseTopicNoun('초보 유튜버를 위한 세무 기장 대행 해드립니다');
  t.assert(wikiNoun === '위키 제작 강의', 'extractConciseTopicNoun refines verbose wiki clause -> "' + wikiNoun + '"');
  t.assert(taxNoun === '유튜버 세무 기장', 'extractConciseTopicNoun refines verbose tax clause -> "' + taxNoun + '"');

  const wikiFuel = Eng.buildDynamicContextualInterviewFuelFallback({
    coreOfferName: 'wiki를 만드는 방법을 알려주는 강의',
    desired_customer_action: 'event_attendance'
  });
  const wikiFuelStr = JSON.stringify(wikiFuel);
  t.assert(
    !wikiFuelStr.includes('및 wi') && !wikiFuelStr.includes('가장 답답') && !wikiFuelStr.includes('바로 따라') &&
    wikiFuel.step2_free_benefits.length === 3 &&
    wikiFuel.step2_free_benefits.every(b => Array.from(b.title).length <= 28),
    'Dynamic interview fuel produces concise complete titles with 0 mid-word .slice() truncation'
  );

  // ── [2] Headless Chrome CDP: All 4 Entry Points, Reverse-Question, Manual Next, Steps 1~4 & Branching Blueprint ──
  t.section('[2] Headless Chrome CDP (390x780 & 1280x800): 4 Entries, Full-Width Steps 1~4, ScrollTop=0 & Blueprint');
  const server = createStaticAndProxyServer(({ body }) => {
    const act = String((body && body.action) || '');
    if (act === 'get_daily_slot_status') return { ok: true, used: 0, limit: 3, remaining: 3, isFull: false };
    if (act === 'scan_reference_url' || act === 'scan_url') {
      const url = String((body && body.url) || '');
      if (url.includes('youtube.com')) {
        return {
          ok: true,
          sourceType: 'youtube',
          normalizedUrl: url,
          title: '2000년대 학원 추억 및 Y2K 감성 코미디',
          author: '추억극장',
          description: '2000년대 추억 코미디! 구독과 좋아요 부탁해요',
          bodySnippet: '2000년대 학원 추억 공감 코미디 영상입니다. 댓글 참여 유도 및 입소문 확산',
          charCount: 180,
          isThinContent: false
        };
      }
      return {
        ok: true,
        sourceType: 'web',
        normalizedUrl: url || 'https://wikischool.example.com',
        title: 'wiki를 만드는 방법을 알려주는 강의 라이브 특강 모집',
        author: '위키스쿨',
        description: '비전공자도 쉽게 따라하는 wiki를 만드는 방법을 알려주는 강의 라이브 특강 신청 페이지입니다.',
        bodySnippet: '비전공자도 쉽게 시작하는 wiki를 만드는 방법을 알려주는 강의 라이브 설명회 참석 신청. 수강료 30만원대.',
        charCount: 160,
        isThinContent: false
      };
    }
    return { ok: true };
  });

  const port = await getFreePort();
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));

  const browser = await launchHeadlessBrowser({ width: 390, height: 780 });
  const { cdp, consoleErrors } = browser;

  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html' });
    for (let i = 0; i < 60; i++) {
      const ready = await cdp.eval('!!(window.BOT && window.RagInterviewEngine && document.readyState === "complete")');
      if (ready) break;
      await sleep(100);
    }

    const proxyUrl = 'http://127.0.0.1:' + port + '/mock-proxy';
    await cdp.evalAsync(`
      window.__GMT_MOCK_AI = true;
      window.__GMT_FAST_CHAT = true;
      window.BOT.config.BACKEND_PROXY_URL = ${JSON.stringify(proxyUrl)};
      window.RagInterviewEngine.saveConfig({ proxyUrl: ${JSON.stringify(proxyUrl)}, apiKey: '', model: 'gemini-3.8-flash' });
      localStorage.clear();
      const st = window.BOT.state();
      st.verified = true;
      st.userToken = 'tok_s05';
      st.partnerToken = 'tok_s05';
      st.brandName = '위키스쿨';
      st.user = { kakao_user_id: 'op_s05', name: '쿨팁', channelName: '쿨팁', phone: '01012345678', tier: 'OPERATOR', isOperator: true };
      st.partnerInfo = { ownerName: '쿨팁', businessName: '위키스쿨', phone: '01012345678', tier: 'OPERATOR', isAdminOperator: true };
      st.quota = { tier: 'OPERATOR', isUnlimited: true, isOperator: true, limit: 9999, used: 0, remaining: 9999, allowed: true };
      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      window.BOT.syncOperatorViewToggle();
    `);

    // 2A. Verify ALL 4 entry points route through enterV105UnifiedStep1 to full-width Step 1 (>= 345px, 0 legacy bubbles)
    const fourEntries = await cdp.evalAsync(`
      const cs = document.getElementById('chat-stream');
      function measureStep1() {
        const g = document.getElementById('ib-link-summary-gate');
        const visBubbles = Array.from(cs.querySelectorAll(':scope > .chat-bot-group, :scope > .chat-user-row'))
          .filter(el => getComputedStyle(el).display !== 'none').length;
        return { ok: !!g, width: g ? Math.round(g.getBoundingClientRect().width) : 0, scrollTop: cs ? cs.scrollTop : -1, visBubbles };
      }

      // Entry 1: 1~2-line direct input
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));
      const ta = document.getElementById('brain-dump-textarea');
      ta.value = '고객에게 가정용 5kg·선물세트 사전예약 주문을 받고, 단골 재구매로 이어지게 하고 싶습니다.';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('btn-gemini-send').click();
      for (let i = 0; i < 30; i++) { if (document.getElementById('ib-link-summary-gate')) break; await new Promise(r => setTimeout(r, 80)); }
      const directRes = measureStep1();

      // Entry 2: 예시 보기
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));
      document.getElementById('btn-toggle-brain-examples').click();
      document.querySelector('[data-brain-ex-fill="2"]').click();
      for (let i = 0; i < 30; i++) { if (document.getElementById('ib-link-summary-gate')) break; await new Promise(r => setTimeout(r, 80)); }
      const exRes = measureStep1();

      // Entry 3: 업종 목록 선택
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));
      document.getElementById('btn-brain-to-sectors').click();
      await new Promise(r => setTimeout(r, 60));
      document.querySelector('#sector-grid [data-sector]').click();
      await new Promise(r => setTimeout(r, 60));
      document.getElementById('btn-to-stage2').click();
      for (let i = 0; i < 30; i++) { if (document.getElementById('ib-link-summary-gate')) break; await new Promise(r => setTimeout(r, 80)); }
      const secRes = measureStep1();

      // Entry 4a: Non-commercial YouTube URL -> Reverse-Question card!
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));
      await window.BOT.handleV105InitialCampaignInput('https://www.youtube.com/watch?v=y2kcomedy123');
      await new Promise(r => setTimeout(r, 120));
      const reverseGate = document.getElementById('ib-link-summary-gate');
      const reverseText = reverseGate ? reverseGate.textContent : '';
      const hasReverseQuestion = !!reverseGate && (reverseText.includes('어떤 상품') || reverseText.includes('실제 상품') || reverseText.includes('서비스') || reverseText.includes('판매'));

      // Entry 4b: Commercial URL scan
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));
      await window.BOT.handleV105InitialCampaignInput('https://wikischool.example.com');
      await new Promise(r => setTimeout(r, 120));
      const urlRes = measureStep1();

      return { directRes, exRes, secRes, hasReverseQuestion, urlRes };
    `);

    t.assert(
      fourEntries.directRes.ok && fourEntries.directRes.width >= 345 && fourEntries.directRes.visBubbles === 0 && fourEntries.directRes.scrollTop === 0,
      'Entry ① Direct 1~2-line input -> full-width Step 1 (width=' + fourEntries.directRes.width + 'px, bubbles=0, scrollTop=0)'
    );
    t.assert(
      fourEntries.exRes.ok && fourEntries.exRes.width >= 345 && fourEntries.exRes.visBubbles === 0 && fourEntries.exRes.scrollTop === 0,
      'Entry ② "예시 보기" -> full-width Step 1 (width=' + fourEntries.exRes.width + 'px, bubbles=0, scrollTop=0)'
    );
    t.assert(
      fourEntries.secRes.ok && fourEntries.secRes.width >= 345 && fourEntries.secRes.visBubbles === 0 && fourEntries.secRes.scrollTop === 0,
      'Entry ③ "업종 고르기" -> full-width Step 1 (width=' + fourEntries.secRes.width + 'px, bubbles=0, scrollTop=0)'
    );
    t.assert(
      fourEntries.urlRes.ok && fourEntries.urlRes.width >= 345 && fourEntries.urlRes.visBubbles === 0 && fourEntries.urlRes.scrollTop === 0 && fourEntries.hasReverseQuestion,
      'Entry ④ URL scan -> full-width Step 1 (width=' + fourEntries.urlRes.width + 'px) & non-commercial YouTube triggers reverse-question branch'
    );

    // 2B. Full Step 1 -> Step 2 -> Step 3 -> Step 4 -> Blueprint (no tap auto-advance, scrollTop=0, direct input + no-freebie + accordion + Happy Call)
    const flowRes = await cdp.evalAsync(`
      const cs = document.getElementById('chat-stream');
      const offerEl = document.getElementById('ib-turn-b-offer-name');
      offerEl.value = 'wiki를 만드는 방법을 알려주는 강의';
      offerEl.dispatchEvent(new Event('input', { bubbles: true }));

      // Tap goal chip -> MUST NOT auto-advance to Step 2!
      const evtChip = document.querySelector('#ib-link-summary-gate [data-ib-action="event_attendance"]');
      if (evtChip) evtChip.click();
      await new Promise(r => setTimeout(r, 120));
      const stayedOnStep1AfterTap = !!document.getElementById('ib-link-summary-gate') && !document.getElementById('ib-persuasion-turn-b');

      // Intentionally scroll down before clicking [다음 →] to verify scrollTop=0 reset
      if (cs) cs.scrollTop = 240;
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 180));

      const s2ScrollTop = cs ? cs.scrollTop : -1;
      const s2Acc = document.getElementById('ib-step2-hint-accordion');
      const s2Panel = document.getElementById('ib-step2-hint-panel');
      const s2AccClosed = Boolean(s2Acc && s2Acc.getAttribute('data-open') === 'false' && s2Panel && s2Panel.hidden);
      document.getElementById('btn-step2-hint-toggle').click();
      await new Promise(r => setTimeout(r, 50));
      const s2Hints = Array.from(document.querySelectorAll('#ib-step2-hint-panel [data-step2-hint-idx]')).map(el => el.textContent.trim());
      // Tap no-freebie pass (direct_apply) -> MUST NOT auto-advance!
      document.getElementById('ib-step2-mode-none').click();
      await new Promise(r => setTimeout(r, 100));
      const stayedOnStep2AfterTap = !!document.getElementById('ib-persuasion-turn-b') && !document.getElementById('ib-focus-step-3');
      const directApplySet = window.BOT.state().v90.coreDraft.lead_magnet_mode === 'direct_apply';

      // Step 2 -> Step 3
      if (cs) cs.scrollTop = 220;
      document.getElementById('btn-step2-next').click();
      await new Promise(r => setTimeout(r, 150));
      const s3ScrollTop = cs ? cs.scrollTop : -1;
      const s3Text = (document.getElementById('ib-focus-step-3') || {}).textContent || '';
      const hasHappyCallInStep3 = s3Text.includes('전화 상담(해피콜)');

      // Step 3 -> Step 4
      if (cs) cs.scrollTop = 220;
      document.getElementById('btn-step3-next').click();
      await new Promise(r => setTimeout(r, 150));
      const s4ScrollTop = cs ? cs.scrollTop : -1;
      const s4Acc = document.getElementById('ib-step4-hint-accordion');
      const s4Panel = document.getElementById('ib-step4-hint-panel');
      const s4AccClosed = Boolean(s4Acc && s4Acc.getAttribute('data-open') === 'false' && s4Panel && s4Panel.hidden);
      document.getElementById('btn-step4-hint-toggle').click();
      await new Promise(r => setTimeout(r, 50));
      const firstHint4 = document.querySelector('#ib-step4-hint-panel [data-step4-hint-idx]');
      if (firstHint4) firstHint4.click();
      window.BOT.state().v90.coreDraft.objections_top2 = ['컴퓨터나 IT 지식을 잘 몰라도 강의를 따라갈 수 있을지 걱정됩니다.'];

      // Step 4 -> Blueprint
      if (cs) cs.scrollTop = 220;
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 220));
      const vp = document.getElementById('stage-viewport');
      const bpPane = document.getElementById('stage-blueprint');
      const bpView = document.getElementById('ib-strategic-blueprint-view');
      const bpText = bpView ? bpView.textContent : '';
      const kakaoBody = (document.getElementById('ib-bp-kakao-preview-body') || {}).textContent || '';

      return {
        stayedOnStep1AfterTap,
        s2ScrollTop,
        s2AccClosed,
        s2HintCount: s2Hints.length,
        stayedOnStep2AfterTap,
        directApplySet,
        s3ScrollTop,
        hasHappyCallInStep3,
        s4ScrollTop,
        s4AccClosed,
        bpVisible: Boolean(bpPane && !bpPane.hidden && bpView),
        bpScrollTop: vp ? vp.scrollTop : -1,
        hasBranchCore: !!document.getElementById('ib-bp-branch-core'),
        hasTrackA: !!document.getElementById('ib-bp-track-a'),
        hasTrackB: !!document.getElementById('ib-bp-track-b'),
        hasLive72hCopy: bpText.includes('72시간') && bpText.includes('미참석자'),
        zeroRawVars: !kakaoBody.includes('#{'),
        zeroBadJoin: !bpText.includes('걱정됩니다. 해소') && !bpText.includes('및 wi') && !bpText.includes('가장 답답')
      };
    `);

    t.assert(flowRes.stayedOnStep1AfterTap && flowRes.stayedOnStep2AfterTap, 'Tapping options marks selection without instant auto-advance (manual [다음 →] preserved)');
    t.assert(flowRes.s2AccClosed && flowRes.s2HintCount === 3 && flowRes.directApplySet && flowRes.s4AccClosed, 'Steps 2 & 4 default to direct input + closed hint accordion + no-freebie pass (direct_apply)');
    t.assert(flowRes.hasHappyCallInStep3, 'Step 3 isolates Happy Call phone/name contact collection radio cleanly');
    t.assert(flowRes.s2ScrollTop === 0 && flowRes.s3ScrollTop === 0 && flowRes.s4ScrollTop === 0 && flowRes.bpScrollTop === 0, 'Every stage transition locks scrollTop === 0 cleanly');
    t.assert(
      flowRes.bpVisible && flowRes.hasBranchCore && flowRes.hasTrackA && flowRes.hasTrackB &&
      flowRes.hasLive72hCopy && flowRes.zeroRawVars && flowRes.zeroBadJoin,
      '#stage-blueprint renders attendance auto-branch + 72h closing 2-track roadmap with clean copy & 0 #{...} vars'
    );

    // 2C. PC (1280x800) split-screen right-panel sticky CTA center alignment (<= 4px)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await sleep(200);
    const pcAlign = await cdp.evalAsync(`
      const bpPane = document.getElementById('stage-blueprint');
      const ctaBtn = document.getElementById('btn-open-free-event-page');
      const ctaBar = document.getElementById('ib-bp-sticky-cta-bar');
      const br = ctaBtn ? ctaBtn.getBoundingClientRect() : null;
      const pr = bpPane ? bpPane.getBoundingClientRect() : null;
      const btnCx = br ? (br.left + br.width / 2) : -1;
      const panCx = pr ? (pr.left + pr.width / 2) : -1;
      return {
        barPos: ctaBar ? getComputedStyle(ctaBar).position : '',
        diffPx: Math.round(Math.abs(btnCx - panCx) * 10) / 10
      };
    `);
    t.assert(
      pcAlign.barPos === 'sticky' && pcAlign.diffPx <= 4,
      'PC 1280x800 right-panel sticky CTA center aligns within <= 4px (position=' + pcAlign.barPos + ', diff=' + pcAlign.diffPx + 'px)'
    );
    t.assert(consoleErrors.length === 0, 'Zero uncaught runtime errors in Headless Chrome CDP (' + consoleErrors.length + ')');
  } finally {
    await browser.close();
    server.close();
  }

  t.finish();
}

run().catch(err => {
  console.error('SUITE 05 FATAL:', err);
  process.exit(1);
});
