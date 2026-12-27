'use strict';

/**
 * Suite 04 — Welcome Routing, Multi-Account Hub Isolation, Newest-First Sort, Clone & Non-Overlapping Header (CDP + VM)
 * Maps to: ARCHITECTURE.md §2 (Welcome / Hub / Operator Sub-Bar) & §3 (Account-Scoped Local Cache & Isolation)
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
  const t = createSuite('SUITE 04: HUB ACCOUNT ISOLATION, NEWEST-FIRST SORT, CLONE & HEADER NON-OVERLAP (§2 · §3)');

  // ── [1] Node VM: Clone Campaign (clone_partner_campaign) Creates Copy with 0 Google Chat Alerts ──
  t.section('[1] Backend VM: clone_partner_campaign Creates Independent Copy & Fires 0 Google Chat Alerts');
  const gas = createGasSandbox({
    loadMagnifier: true,
    scriptProps: { ADMIN_KAKAO_IDS: 'KAKAO_OP_COOLTIP' },
    kakaoProfileMap: {
      TOK_COOLTIP: {
        id: 'KAKAO_OP_COOLTIP',
        kakao_account: { name: '최성민', phone_number: '+82 10-2285-0851', profile: { nickname: '쿨팁운영자' } }
      },
      TOK_QR: {
        id: 'KAKAO_PROSPECT_QR',
        kakao_account: { name: '최성민', phone_number: '+82 10-3259-0851', profile: { nickname: '성민QR' } }
      }
    }
  });

  const loginA = gas.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_COOLTIP', channelName: '쿨팁' });
  const subA = gas.callPost({
    action: 'submit_campaign',
    userToken: loginA.userToken,
    clientDraftId: 'draft_s04_clone_src',
    channelName: '쿨팁',
    campaignTitle: '쿨팁 원본 캠페인',
    payload: {
      meta: { brand_name: '쿨팁', campaign_title: '쿨팁 원본 캠페인' },
      partner_info: { channel_name: '쿨팁', owner_name: '최성민', phone: '01022850851', kakao_user_id: 'KAKAO_OP_COOLTIP' },
      tab1_basic_settings: { channel_name: '쿨팁', title_30chars: '쿨팁 원본 캠페인' }
    }
  });
  const webhooksBeforeClone = gas.webhookCalls.length;
  const cloneRes = gas.callPost({
    action: 'clone_partner_campaign',
    userToken: loginA.userToken,
    sourceFileId: subA.fileId,
    newTitle: '쿨팁 사본 캠페인'
  });
  t.assert(
    cloneRes.ok === true && !!cloneRes.fileId && cloneRes.fileId !== subA.fileId,
    'clone_partner_campaign creates a new independent fileId (' + cloneRes.fileId + ' != ' + subA.fileId + ')'
  );
  t.assert(
    gas.webhookCalls.length === webhooksBeforeClone,
    'clone_partner_campaign sends strictly 0 Google Chat alerts (before=' + webhooksBeforeClone + ', after=' + gas.webhookCalls.length + ')'
  );

  // ── [2] Headless Chrome CDP (390x780 & 1280x800): Welcome Routing, Hub Isolation, Newest-First Sort & Header Overlap ──
  t.section('[2] Headless Chrome CDP: Welcome Home, Same-Name Account Isolation, Newest-First Sort & 0px Header Overlap');
  const server = createStaticAndProxyServer(({ method, params, body }) => {
    if (method === 'GET') return gas.callGet(params);
    if (body && body.action === 'get_daily_slot_status') return { ok: true, used: 0, limit: 3, remaining: 3, isFull: false };
    return gas.callPost(body || {});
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

    // 2A. Welcome home routing + Same-name multi-account isolation (최성민 01022850851 쿨팁 -> 최성민 01032590851 QR 마스터)
    const isolationRes = await cdp.evalAsync(`
      const api = window.BOT;
      window.__GMT_TEST_MOCK_SUBMIT = true;
      window.BOT.config.BACKEND_PROXY_URL = 'http://127.0.0.1:${port}/mock-proxy';

      // Pollute legacy unscoped shared localStorage key
      localStorage.setItem('gmt_v104_local_blueprint_drafts', JSON.stringify([{
        fileId: 'legacy_cooltip_leak',
        title: '쿨팁 · 레거시 공용 캐시 유출 건',
        brandName: '쿨팁',
        channelName: '쿨팁',
        handoff_status: 'blueprint_pending',
        createdAt: '2026-12-26T08:00:00.000Z'
      }]));

      // Account A: 최성민 / 01022850851 / 쿨팁
      const st = api.state();
      st.user = { kakao_user_id: 'KAKAO_OP_COOLTIP', name: '최성민', phone: '01022850851', channelName: '쿨팁', role: '마스터' };
      api.unlockPartnerApp(
        { businessName: '쿨팁', ownerName: '최성민', phone: '01022850851', kakao_user_id: 'KAKAO_OP_COOLTIP', tier: 'OPERATOR' },
        'TOK_A',
        false,
        { tier: 'OPERATOR', isUnlimited: true, limit: 9999, remaining: 9999, allowed: true }
      );
      const welcomeVisibleAfterUnlock = !!(document.getElementById('stage-welcome') && !document.getElementById('stage-welcome').hidden);

      st.brandName = '쿨팁';
      st.activeBlueprintDraftId = 'draft_s04_a1';
      st.activeClientDraftId = 'draft_s04_a1';
      api.saveV104LocalBlueprintDraft(
        { meta: { brand_name: '쿨팁' }, campaign_core_context: { core_offer: { name: '2000년대 학원 추억 코미디' } } },
        { core_offer: { name: '2000년대 학원 추억 코미디' } },
        { draftId: 'draft_s04_a1', nowMs: 1798300000000 }
      );
      api.saveV94SubmittedHistoryEntry({
        fileId: 'DRV_S04_A2',
        clientDraftId: 'draft_s04_a2',
        campaignTitle: '쿨팁 · 위키 만들기 강의',
        brandName: '쿨팁',
        channelName: '쿨팁',
        createdAtMs: 1798310000000,
        updatedAtMs: 1798310000000
      });
      const hasAcctAKey = !!localStorage.getItem('gmt_hub_drafts_KAKAO_OP_COOLTIP');

      // Switch to Account B: same name 최성민 / 01032590851 / QR 마스터
      await api.switchPartnerAccount();
      st.user = { kakao_user_id: 'KAKAO_PROSPECT_QR', name: '최성민', phone: '01032590851', channelName: 'QR 마스터', role: '마스터' };
      api.unlockPartnerApp(
        { businessName: 'QR 마스터', ownerName: '최성민', phone: '01032590851', kakao_user_id: 'KAKAO_PROSPECT_QR', tier: '가망고객' },
        'TOK_B',
        false,
        { tier: '가망고객', limit: 2, used: 0, remaining: 2, allowed: true }
      );
      st.brandName = 'QR 마스터';
      st.activeBlueprintDraftId = 'draft_s04_b_qr';
      st.activeClientDraftId = 'draft_s04_b_qr';
      api.saveV104LocalBlueprintDraft(
        { meta: { brand_name: 'QR 마스터' }, campaign_core_context: { core_offer: { name: '햇부사 사과 가정용 5kg·선물세트' } } },
        { core_offer: { name: '햇부사 사과 가정용 5kg·선물세트' } },
        { draftId: 'draft_s04_b_qr', nowMs: 1798337000000 }
      );
      api.goStage('hub');
      api.renderCampaignHub();

      const cards = Array.from(document.querySelectorAll('#hub-card-list .hub-row')).map(el => ({
        fileId: el.getAttribute('data-hub-file'),
        title: (el.querySelector('.hub-row-title') && el.querySelector('.hub-row-title').textContent) || '',
        status: (el.querySelector('.hub-row-status') && el.querySelector('.hub-row-status').textContent) || '',
        meta: (el.querySelector('.hub-row-meta') && el.querySelector('.hub-row-meta').textContent) || ''
      }));
      return {
        welcomeVisibleAfterUnlock,
        hasAcctAKey,
        hasAcctBKey: !!localStorage.getItem('gmt_hub_drafts_KAKAO_PROSPECT_QR'),
        legacyKeyPurged: localStorage.getItem('gmt_v104_local_blueprint_drafts') === null,
        cards
      };
    `);

    t.assert(isolationRes.welcomeVisibleAfterUnlock, 'unlockPartnerApp routes authenticated user cleanly to #stage-welcome');
    t.assert(
      isolationRes.hasAcctAKey && isolationRes.hasAcctBKey && isolationRes.legacyKeyPurged,
      'Account-scoped localStorage keys physically separated (gmt_hub_drafts_<acctScope>) & legacy shared key purged'
    );
    t.assert(
      isolationRes.cards.length === 1 &&
      !isolationRes.cards.some(c => c.title.includes('쿨팁')) &&
      isolationRes.cards[0].title.includes('QR 마스터') &&
      /\d{4}\.\d{2}\.\d{2}/.test(isolationRes.cards[0].status) &&
      /\d{4}\.\d{2}\.\d{2}/.test(isolationRes.cards[0].meta),
      'Same-name Account B (01032590851) Hub exposes 0 쿨팁 campaigns & ONLY QR 마스터 campaign with YYYY.MM.DD date'
    );

    // 2B. Mixed campaigns (unsubmitted blueprint draft + submitted campaigns) -> forced newest-first sorting (index 0)
    const sortRes = await cdp.evalAsync(`
      const api = window.BOT;
      const st = api.state();
      const baseMs = Date.UTC(2026, 11, 27, 1, 0, 0);
      localStorage.removeItem('gmt_hub_drafts_KAKAO_PROSPECT_QR');
      localStorage.removeItem('gmt_hub_submits_KAKAO_PROSPECT_QR');
      st.hub.campaigns = [
        {
          fileId: 'DRV_SORT_OLD',
          ownerKakaoId: 'KAKAO_PROSPECT_QR',
          ownerPhoneDigits: '01032590851',
          title: '1번 과거 접수 캠페인',
          channelName: 'QR 마스터',
          settingStatus: '결제·세팅요청',
          createdAt: '2026-12-25 10:00',
          updatedAt: '2026-12-25 10:00',
          createdAtMs: baseMs - 48 * 3600 * 1000,
          updatedAtMs: baseMs - 48 * 3600 * 1000
        },
        {
          fileId: 'DRV_SORT_MID',
          ownerKakaoId: 'KAKAO_PROSPECT_QR',
          ownerPhoneDigits: '01032590851',
          title: '2번 중간 접수 캠페인',
          channelName: 'QR 마스터',
          settingStatus: '결제·세팅요청',
          createdAt: '2026-12-26 10:00',
          updatedAt: '2026-12-26 10:00',
          createdAtMs: baseMs - 24 * 3600 * 1000,
          updatedAtMs: baseMs - 24 * 3600 * 1000
        }
      ];
      st.brandName = 'QR 마스터';
      st.activeBlueprintDraftId = 'draft_sort_newest';
      st.activeClientDraftId = 'draft_sort_newest';
      api.saveV104LocalBlueprintDraft(
        { meta: { brand_name: 'QR 마스터' }, campaign_core_context: { core_offer: { name: '3번 방금 만든 최신 설계도' } } },
        { core_offer: { name: '3번 방금 만든 최신 설계도' } },
        { draftId: 'draft_sort_newest', nowMs: baseMs }
      );
      api.renderCampaignHub();
      return Array.from(document.querySelectorAll('#hub-card-list .hub-row')).map(el => ({
        title: (el.querySelector('.hub-row-title') && el.querySelector('.hub-row-title').textContent) || '',
        status: (el.querySelector('.hub-row-status') && el.querySelector('.hub-row-status').textContent) || '',
        sortTs: Number(el.getAttribute('data-sort-ts') || 0)
      }));
    `);
    t.assert(
      sortRes.length === 3 &&
      sortRes[0].title.includes('3번 방금 만든 최신 설계도') &&
      sortRes[1].title.includes('2번 중간 접수 캠페인') &&
      sortRes[2].title.includes('1번 과거 접수 캠페인') &&
      sortRes[0].sortTs > sortRes[1].sortTs && sortRes[1].sortTs > sortRes[2].sortTs &&
      sortRes.every(x => /\d{4}\.\d{2}\.\d{2}/.test(x.status)),
      'Hub sorts mixed blueprint draft & submitted campaigns strictly newest-first (index 0 newest) with YYYY.MM.DD on every card'
    );

    // 2C. Mobile (390x780) & PC (1280x800) Header vs #ib-operator-view-subbar Bounding-Box Overlap (0px) & 0px Overflow
    const measureHeader = `(function(){
      const items = [
        { name: 'back', el: document.getElementById('btn-header-back') },
        { name: 'title', el: document.getElementById('hdr-unified-title') },
        { name: 'ver', el: document.getElementById('ib-header-version-tag') },
        { name: 'aiCfg', el: document.getElementById('btn-top-ai-cfg') },
        { name: 'reset', el: document.getElementById('btn-reset') },
        { name: 'opToggle', el: document.getElementById('ib-operator-view-toggle') }
      ].filter(x => {
        if (!x.el || x.el.hidden) return false;
        const st = getComputedStyle(x.el);
        if (st.display === 'none' || st.visibility === 'hidden') return false;
        const r = x.el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }).map(x => {
        const r = x.el.getBoundingClientRect();
        return { name: x.name, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      });
      let maxOverlapArea = 0;
      const overlaps = [];
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
          const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          const area = ox * oy;
          if (area > 0.5) {
            maxOverlapArea = Math.max(maxOverlapArea, area);
            overlaps.push(a.name + ' x ' + b.name);
          }
        }
      }
      const topBar = document.querySelector('#kgm-chat-header .app-header-top');
      const subbar = document.getElementById('ib-operator-view-subbar');
      const opToggle = document.getElementById('ib-operator-view-toggle');
      const topRect = topBar ? topBar.getBoundingClientRect() : null;
      const opRect = opToggle ? opToggle.getBoundingClientRect() : null;
      return {
        maxOverlapArea: Math.round(maxOverlapArea),
        overlaps,
        topBarHeight: topRect ? Math.round(topRect.height) : 0,
        subbarVisible: !!(subbar && !subbar.hidden),
        opBelowTopBar: !!(topRect && opRect && opRect.top >= topRect.bottom - 1),
        overflowX: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)
      };
    })()`;

    await cdp.evalAsync(`
      const st = window.BOT.state();
      st.quota = { tier: 'OPERATOR', remaining: 9999, limit: 9999, isUnlimited: true, role: '운영자' };
      st.user = Object.assign({}, st.user, { name: '쿨팁', role: '운영자' });
      window.BOT.openPhaseABrainStage(true);
      window.BOT.syncOperatorViewToggle();
    `);
    await sleep(100);
    const mobHeader = await cdp.eval(measureHeader);
    t.assert(
      mobHeader.subbarVisible && mobHeader.opBelowTopBar && mobHeader.maxOverlapArea === 0 && mobHeader.overflowX === 0,
      'Mobile 390x780 header (height=' + mobHeader.topBarHeight + 'px) & #ib-operator-view-subbar have 0px overlap and 0px horizontal overflow'
    );

    // Non-operator hides sub-bar completely
    const nonOpHidden = await cdp.evalAsync(`
      const st = window.BOT.state();
      st.quota = { tier: '가망고객', remaining: 2, limit: 2, isUnlimited: false, role: '파트너' };
      window.BOT.syncOperatorViewToggle();
      const sb = document.getElementById('ib-operator-view-subbar');
      const tg = document.getElementById('ib-operator-view-toggle');
      return !!(sb && sb.hidden && tg && tg.hidden);
    `);
    t.assert(nonOpHidden, 'Non-operator login hides #ib-operator-view-subbar completely');

    // PC 1280x800 header check
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.evalAsync(`
      const st = window.BOT.state();
      st.quota = { tier: 'OPERATOR', remaining: 9999, limit: 9999, isUnlimited: true, role: '운영자' };
      window.BOT.syncOperatorViewToggle();
    `);
    await sleep(100);
    const pcHeader = await cdp.eval(measureHeader);
    t.assert(
      pcHeader.subbarVisible && pcHeader.opBelowTopBar && pcHeader.maxOverlapArea === 0 && pcHeader.overflowX === 0,
      'PC 1280x800 header & #ib-operator-view-subbar have 0px overlap and 0px horizontal overflow'
    );
    t.assert(consoleErrors.length === 0, 'Zero uncaught runtime errors in Headless Chrome CDP (' + consoleErrors.length + ')');
  } finally {
    await browser.close();
    server.close();
  }

  t.finish();
}

run().catch(err => {
  console.error('SUITE 04 FATAL:', err);
  process.exit(1);
});
