'use strict';

/**
 * Suite 06 — Fast Non-Blocking Idempotent Submit & Tiered 4-Slot Visual Upload (CDP + VM)
 * Maps to: ARCHITECTURE.md §2 (Paid Step 5 vs Prospect Post-Submit/Hub Merge) & §4 (Idempotent Submit & Photo Merge)
 */

const {
  createSuite,
  createGasSandbox,
  createStaticAndProxyServer,
  launchHeadlessBrowser,
  getFreePort,
  sleep
} = require('./helpers/test_runtime');

async function run() {
  const t = createSuite('SUITE 06: NON-BLOCKING IDEMPOTENT SUBMIT & TIERED 4-SLOT VISUALS (§2 · §4)');

  // ── [1] Backend VM: clientDraftId Idempotency & Existing fileId Visual Merge ──
  t.section('[1] Backend VM: clientDraftId Idempotency (1 Row / 1 Slot) & Existing fileId Visual Merge');
  const vmEnv = createGasSandbox({
    scriptProps: { DAILY_FREE_CONCIERGE_LIMIT: '3', ADMIN_KAKAO_IDS: 'OP_KAKAO_COOLTIP' }
  });
  const basePayload = {
    action: 'submit_campaign',
    clientDraftId: 'draft_s06_idemp_01',
    handoff_status: 'expert_pending',
    channelSearchId: '@s06_prospect',
    applicantPhone: '01044445555',
    payload: {
      meta: { brand_name: '아뜰리에 플라워', campaign_title: '플라워 원데이 클래스' },
      partner_info: { channel_name: '아뜰리에 플라워', owner_name: '김민지', phone: '01044445555' },
      tab1_basic_settings: { channel_name: '아뜰리에 플라워', title_30chars: '플라워 원데이 클래스' }
    }
  };
  const r1 = vmEnv.sandbox.handleSubmitCampaign_(basePayload);
  const r2 = vmEnv.sandbox.handleSubmitCampaign_(basePayload);
  const rowsAfterDup = (vmEnv.sheetData['파트너캠페인관제탑'] || []).slice(4).filter(r => r && r.some(Boolean)).length;
  const slotAfterDup = vmEnv.sandbox.getDailyFreeConciergeSlotStatus_();
  t.assert(
    r1.ok && r2.ok && r1.fileId === r2.fileId && r2.idempotentReused === true &&
    rowsAfterDup === 1 && slotAfterDup.used === 1,
    'Duplicate clientDraftId reuses same fileId with 1 sheet row & 1 daily free slot decrement'
  );

  const fakeLogo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const fakeHero = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
  const rMerge = vmEnv.sandbox.handleSubmitCampaign_({
    action: 'submit_campaign',
    fileId: r1.fileId,
    existingFileId: r1.fileId,
    visualAssetUpdate: true,
    mergeVisualAssets: true,
    visualAssetCount: 2,
    skipGoogleChatAlert: true,
    handoff_status: 'expert_pending',
    channelSearchId: '@s06_prospect',
    applicantPhone: '01044445555',
    payload: {
      meta: { file_id: r1.fileId, visual_asset_count: 2 },
      brand: { logo_url: fakeLogo, logo: fakeLogo },
      brand_assets: { logo_base64: fakeLogo, photo_mode: 'uploaded', partner_photos: [fakeHero] },
      must_use: [{ slot_role: 'hero_cover', data_url: fakeHero, image_url: fakeHero, dataUrl: fakeHero, label: '대표 표지 사진' }]
    }
  });
  const rowsAfterMerge = (vmEnv.sheetData['파트너캠페인관제탑'] || []).slice(4).filter(r => r && r.some(Boolean)).length;
  const slotAfterMerge = vmEnv.sandbox.getDailyFreeConciergeSlotStatus_();
  const mergedJson = JSON.parse(vmEnv.driveFiles[r1.fileId].content);
  t.assert(
    rMerge.ok && rMerge.visualMerged === true && rMerge.fileId === r1.fileId &&
    rowsAfterMerge === 1 && slotAfterMerge.used === 1 &&
    mergedJson.brand && mergedJson.brand.logo_url === fakeLogo && Array.isArray(mergedJson.must_use) && mergedJson.must_use.length === 1,
    'Existing fileId visual merge updates Drive JSON with 0 new rows & 0 extra daily free slot decrement'
  );

  // ── [2] Live CDP Bridged to Real Backend_Proxy.gs VM: Prospect (Silent 1x Retry + Post-Submit/Hub Merge) & Paid Step 5 ──
  t.section('[2] Headless Chrome CDP (390x780): Zero-LLM Submit, Silent 1x Auto-Retry, Prospect Merge & Paid Step 5');
  const liveVm = createGasSandbox({
    scriptProps: { DAILY_FREE_CONCIERGE_LIMIT: '3', ADMIN_KAKAO_IDS: 'OP_KAKAO_COOLTIP' }
  });
  const proxyLog = [];
  let failFirstSubmitOnce = true;

  const server = createStaticAndProxyServer(({ method, body, res }) => {
    if (method !== 'POST') return { ok: true };
    const parsed = body || {};
    proxyLog.push({ ts: Date.now(), action: parsed.action || '', body: parsed });
    if (parsed.action === 'chat') return { ok: true, text: '{}' };
    if (parsed.action === 'get_daily_slot_status') {
      return Object.assign({ ok: true }, liveVm.sandbox.getDailyFreeConciergeSlotStatus_());
    }
    if (parsed.action === 'submit_campaign') {
      if (failFirstSubmitOnce && !parsed.visualAssetUpdate) {
        failFirstSubmitOnce = false;
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({ ok: false, error: 'Simulated transient 500 error' }));
        return;
      }
      return liveVm.sandbox.handleSubmitCampaign_(parsed);
    }
    if (parsed.action === 'list_partner_campaigns') {
      return liveVm.sandbox.handleListPartnerCampaigns_(parsed);
    }
    return { ok: true };
  });

  const port = await getFreePort();
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));

  const browser = await launchHeadlessBrowser({ width: 390, height: 780 });
  const { cdp, consoleErrors } = browser;
  const signedOpToken = liveVm.sandbox.signUserToken_('OP_KAKAO_COOLTIP', '최성민', '01022850851', '최성민');
  const proxyEndpoint = 'http://127.0.0.1:' + port + '/__gas_proxy';

  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html' });
    for (let i = 0; i < 60; i++) {
      const ready = await cdp.eval('!!(window.BOT && window.RagInterviewEngine && document.readyState === "complete")');
      if (ready) break;
      await sleep(100);
    }

    // 2A. Prospect Flow: Reach Blueprint with 0 pre-submit visual hurdle
    const prospectPrep = await cdp.evalAsync(`
      localStorage.clear();
      window.__GMT_ALLOW_LIVE_LOCAL = true;
      window.__GMT_MOCK_AI = false;
      window.__GMT_FAST_CHAT = true;
      window.__GMT_TEST_MOCK_SUBMIT = false;
      window.__GMT_MOCK_LINK_SCAN = function (url) {
        return {
          ok: true, sourceType: 'web', normalizedUrl: url,
          title: '아뜰리에 플라워 원데이 클래스 수강생 모집', author: '아뜰리에 플라워',
          description: '초보자도 쉽게 만드는 감성 플라워 원데이 클래스',
          bodySnippet: '감성 플라워 원데이 클래스 신청 안내. '.repeat(15), charCount: 420, isThinContent: false
        };
      };
      window.RagInterviewEngine.saveConfig({ proxyUrl: ${JSON.stringify(proxyEndpoint)}, apiKey: '' });
      window.BOT.config.BACKEND_PROXY_URL = ${JSON.stringify(proxyEndpoint)};

      const st = window.BOT.state();
      st.verified = true;
      st.isAdminBypass = false;
      st.operatorViewMode = 'lead';
      st.brandName = '아뜰리에 플라워';
      st.partnerInfo = { businessName: '아뜰리에 플라워', ownerName: '김민지', phone: '01077778888', tier: '가망고객' };
      st.quota = { tier: '가망고객', limit: 2, used: 0, remaining: 2, allowed: true };
      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));

      await window.BOT.runV90ReferenceLinkScan('https://atelier.example.com', 'https://atelier.example.com');
      await new Promise(r => setTimeout(r, 120));
      const actBtn = document.querySelector('#ib-step2-action-grid [data-ib-action="event_attendance"]');
      if (actBtn) actBtn.click();
      const priceBtn = document.querySelector('#ib-turn-b-price-grid [data-ib-price]');
      if (priceBtn) priceBtn.click();
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 120));
      document.getElementById('ib-step2-mode-none').click();
      document.getElementById('btn-step2-next').click();
      await new Promise(r => setTimeout(r, 80));
      document.getElementById('btn-step3-next').click();
      await new Promise(r => setTimeout(r, 80));
      const noPreSubmitVisuals = !document.getElementById('ib-focus-step5-visuals');
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 140));

      document.getElementById('btn-open-free-event-page').click();
      await new Promise(r => setTimeout(r, 120));
      document.getElementById('chk-channel-admin-invited').checked = true;
      document.getElementById('inp-channel-search-id').value = '@atelier_flower';
      document.getElementById('inp-applicant-phone').value = '01077778888';
      return { noPreSubmitVisuals, stage: st.stage };
    `);
    t.assert(prospectPrep.noPreSubmitVisuals && prospectPrep.stage === 'blueprint', 'Prospect flow reaches blueprint channel gate with 0 pre-submit photo hurdle');

    const submitStartIdx = proxyLog.length;
    const prospectSubmit = await cdp.evalAsync(`
      const st = window.BOT.state();
      document.getElementById('btn-submit-linked-expert-request').click();
      for (let i = 0; i < 45; i++) {
        await new Promise(r => setTimeout(r, 80));
        if (st.stage === 'expert-handoff') break;
      }
      return {
        stage: st.stage,
        fileId: (document.getElementById('ib-handoff-file-id') || {}).textContent.trim(),
        hasPostCard: !!document.getElementById('ib-post-submit-visual-card'),
        hasPostBtn: !!document.getElementById('btn-open-post-submit-visual-modal'),
        scrollWidth: document.documentElement.scrollWidth
      };
    `);

    const postReqs = proxyLog.slice(submitStartIdx);
    const llmCalls = postReqs.filter(x => x.action === 'chat').length;
    const submitAttempts = postReqs.filter(x => x.action === 'submit_campaign');
    const sameDraftRetried = submitAttempts.length === 2 &&
      Boolean(submitAttempts[0].body.clientDraftId) &&
      submitAttempts[0].body.clientDraftId === submitAttempts[1].body.clientDraftId;
    const rowsAfterSubmit = (liveVm.sheetData['파트너캠페인관제탑'] || []).slice(4).filter(r => r && r.some(Boolean)).length;
    const slotAfterSubmit = liveVm.sandbox.getDailyFreeConciergeSlotStatus_();

    t.assert(llmCalls === 0, 'Zero synchronous TOSS.callAI (chat) calls on submit click (actual=' + llmCalls + ')');
    t.assert(
      prospectSubmit.stage === 'expert-handoff' && Boolean(prospectSubmit.fileId) &&
      sameDraftRetried && rowsAfterSubmit === 1 && slotAfterSubmit.used === 1,
      'Forced transient HTTP 500 recovered via silent 1x auto-retry with same clientDraftId (rows=1, slotUsed=1)'
    );
    t.assert(
      prospectSubmit.hasPostCard && prospectSubmit.hasPostBtn && prospectSubmit.scrollWidth <= 390,
      'Post-submit screen renders #ib-post-submit-visual-card cleanly on 390x780'
    );

    // 2B. Prospect Post-Submit Modal + Hub (.btn-hub-manage-visuals) 4-Slot Upload Merge (0 extra daily slots!)
    const prospectVisual = await cdp.evalAsync(`
      function makeCanvasUrl(w, h, color, isPng) {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d');
        ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
        return isPng ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.92);
      }
      document.getElementById('btn-open-post-submit-visual-modal').click();
      await new Promise(r => setTimeout(r, 80));
      const cLogo = await window.BOT.compressVisualSlotImage(makeCanvasUrl(1400, 700, '#2563EB', true), 'brand_logo');
      const cHero = await window.BOT.compressVisualSlotImage(makeCanvasUrl(1600, 1000, '#059669', false), 'hero_cover');
      const cField = await window.BOT.compressVisualSlotImage(makeCanvasUrl(1400, 1000, '#D97706', false), 'field_case');
      const cProf = await window.BOT.compressVisualSlotImage(makeCanvasUrl(900, 1200, '#7C3AED', false), 'profile_photo');

      async function attach(slotKey, dataUrl, fileName, mime) {
        const blob = await (await fetch(dataUrl)).blob();
        const dt = new DataTransfer();
        dt.items.add(new File([blob], fileName, { type: mime }));
        const inp = document.querySelector('#ib-visual-modal-slots-grid [data-visual-file-input="' + slotKey + '"]');
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change'));
        await new Promise(r => setTimeout(r, 100));
      }
      await attach('brand_logo', cLogo.dataUrl, 'logo.png', 'image/png');
      await attach('hero_cover', cHero.dataUrl, 'hero.jpg', 'image/jpeg');
      await attach('field_case', cField.dataUrl, 'field.jpg', 'image/jpeg');
      await attach('profile_photo', cProf.dataUrl, 'profile.jpg', 'image/jpeg');

      const saveRes = await window.BOT.saveVisualAssetsToCampaign();
      await new Promise(r => setTimeout(r, 100));

      document.getElementById('btn-handoff-to-hub').click();
      await new Promise(r => setTimeout(r, 120));
      const rowTrigger = document.querySelector('#hub-card-list [data-hub-toggle]');
      if (rowTrigger) rowTrigger.click();
      await new Promise(r => setTimeout(r, 80));
      const hubVisBtn = document.querySelector('#hub-card-list .btn-hub-manage-visuals');
      const hubBtnText = hubVisBtn ? hubVisBtn.textContent.trim() : '';
      if (hubVisBtn) hubVisBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const reopenedFromHub = !document.getElementById('ib-visual-asset-uploader-modal').hidden;
      window.BOT.closeVisualAssetUploaderModal();

      return {
        allCompressedOk: cLogo.kb <= 300 && cHero.kb <= 300 && cField.kb <= 300 && cProf.kb <= 300 && cLogo.width <= 600 && cHero.width <= 1200,
        saveOk: !!(saveRes && saveRes.ok && saveRes.fileId),
        savedFileId: saveRes && saveRes.fileId,
        hubBtnText,
        reopenedFromHub
      };
    `);
    const rowsAfterVis = (liveVm.sheetData['파트너캠페인관제탑'] || []).slice(4).filter(r => r && r.some(Boolean)).length;
    const slotAfterVis = liveVm.sandbox.getDailyFreeConciergeSlotStatus_();
    t.assert(
      prospectVisual.allCompressedOk && prospectVisual.saveOk &&
      prospectVisual.savedFileId === prospectSubmit.fileId &&
      rowsAfterVis === 1 && slotAfterVis.used === 1 &&
      prospectVisual.hubBtnText.includes('로고·사진 변경 (4)') && prospectVisual.reopenedFromHub,
      'Prospect post-submit & Hub (.btn-hub-manage-visuals) 4-slot compressed merge preserves 1 row & 0 extra daily slot consumption'
    );

    // 2C. Paid View (👑 유료회원 화면): Independent Step 5 (#ib-focus-step5-visuals) + Previous Logo Reuse + Fast-Track Submit
    const paidRes = await cdp.evalAsync(`
      const st = window.BOT.state();
      st.isAdminBypass = true;
      st.userToken = ${JSON.stringify(signedOpToken)};
      st.partnerToken = ${JSON.stringify(signedOpToken)};
      st.user = { kakao_user_id: 'OP_KAKAO_COOLTIP', name: '최성민', phone: '01022850851', channelName: '쿨팁', role: '마스터', tier: 'OPERATOR', isAdminOperator: true, isUnlimited: true, channelLinked: true };
      st.partnerInfo = { businessName: '쿨팁', ownerName: '최성민', phone: '01022850851', kakao_user_id: 'OP_KAKAO_COOLTIP', role: '마스터', tier: 'OPERATOR', isAdminOperator: true };
      st.quota = { tier: 'OPERATOR', isOperator: true, isUnlimited: true, limit: 9999, remaining: 9999, allowed: true };
      window.BOT.syncOperatorViewToggle();
      if (st.v105VisualSlots && (st.v105VisualSlots.brand_logo || st.v105VisualSlots.profile_photo)) {
        localStorage.setItem('gmt_hub_visuals_OP_KAKAO_COOLTIP', JSON.stringify({
          ownerKakaoId: 'OP_KAKAO_COOLTIP',
          ownerPhoneDigits: '01022850851',
          brand_logo: st.v105VisualSlots.brand_logo || null,
          profile_photo: st.v105VisualSlots.profile_photo || null,
          savedAt: new Date().toISOString()
        }));
      }
      document.getElementById('btn-op-view-paid').click();
      await new Promise(r => setTimeout(r, 60));

      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));
      await window.BOT.runV90ReferenceLinkScan('https://cooltip.example.com', 'https://cooltip.example.com');
      await new Promise(r => setTimeout(r, 120));
      document.querySelector('#ib-step2-action-grid [data-ib-action="event_attendance"]').click();
      document.querySelector('#ib-turn-b-price-grid [data-ib-price]').click();
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 100));
      document.getElementById('ib-step2-mode-none').click();
      document.getElementById('btn-step2-next').click();
      await new Promise(r => setTimeout(r, 80));
      document.getElementById('btn-step3-next').click();
      await new Promise(r => setTimeout(r, 80));
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 120));

      const step5Card = document.getElementById('ib-focus-step5-visuals');
      const step5Text = step5Card ? step5Card.textContent : '';
      const reuseBtn = document.getElementById('btn-reuse-prev-visual-assets');
      if (reuseBtn) reuseBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const reusedLogo = !!(st.v105VisualSlots && st.v105VisualSlots.brand_logo && st.v105VisualSlots.brand_logo.dataUrl);
      const prePaidTs = Date.now();
      document.getElementById('btn-submit-paid-fasttrack').click();
      for (let w = 0; w < 30; w++) {
        if (st.stage === 'expert-handoff') break;
        await new Promise(r => setTimeout(r, 80));
      }
      return {
        step5Visible: !!step5Card,
        zeroJargon: !/1단|3단|4단/.test(step5Text),
        hasReuseBtn: !!reuseBtn,
        reusedLogo,
        prePaidTs,
        paidFileId: (document.getElementById('ib-handoff-file-id') || {}).textContent.trim()
      };
    `);

    const paidChatCalls = proxyLog.filter(x => x.ts >= paidRes.prePaidTs && x.action === 'chat').length;
    const paidDriveJson = paidRes.paidFileId && liveVm.driveFiles[paidRes.paidFileId]
      ? JSON.parse(liveVm.driveFiles[paidRes.paidFileId].content)
      : null;
    t.assert(
      paidRes.step5Visible && paidRes.zeroJargon && paidRes.hasReuseBtn && paidRes.reusedLogo &&
      paidChatCalls === 0 && Boolean(paidRes.paidFileId) && paidDriveJson && paidDriveJson.queueLane === 'fast_track',
      'Paid view Step 5 (#ib-focus-step5-visuals) reuses prior logo & completes fast_track submit with 0 LLM calls'
    );
    t.assert(consoleErrors.length === 0, 'Zero uncaught runtime errors in Headless Chrome CDP (' + consoleErrors.length + ')');
  } finally {
    await browser.close();
    server.close();
  }

  t.finish();
}

run().catch(err => {
  console.error('SUITE 06 FATAL:', err);
  process.exit(1);
});
