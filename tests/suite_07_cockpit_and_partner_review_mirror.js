'use strict';

/**
 * Suite 07 — Cockpit 5-Tab Visual Hard Lock, ImageCapturer 1,000px Seamless Slicing & Partner Review Mirror (CDP + VM)
 * Maps to: ARCHITECTURE.md §1 (LandingBuilder + ImageCapturer) & §2 (#stage-self-edit <-> ?embed=partner_preview)
 */

const vm = require('vm');
const {
  createSuite,
  readUtf8,
  createGasSandbox,
  createStaticAndProxyServer,
  launchHeadlessBrowser,
  getFreePort,
  sleep
} = require('./helpers/test_runtime');

function makeFakeBase64OfByteLen(mime, targetBytes) {
  const groups = Math.ceil(targetBytes / 3);
  const rem = targetBytes % 3;
  let body = 'A'.repeat(groups * 4);
  if (rem === 1) body = body.slice(0, -2) + '==';
  else if (rem === 2) body = body.slice(0, -1) + '=';
  return 'data:' + mime + ';base64,' + body;
}

function make4SlotCampaignJson(fileId) {
  const logoUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const photoUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
  return {
    fileId: fileId || 'DRV_S07_MIRROR',
    meta: { file_id: fileId || 'DRV_S07_MIRROR', brand_name: '청라 ABA 아동발달센터', campaign_title: '18~36개월 말트임 무료 점검표', landing_style: 'empathy_story', design_theme: 'soft_card' },
    partner_info: { channel_name: '청라 ABA 아동발달센터', owner_name: '김지수 원장', phone: '01055556666', tier: 'Starter' },
    brand: { name: '청라 ABA 아동발달센터', primary_color: '#1E3932', secondary_color: '#F7F5EF', logo_url: logoUrl, logo: logoUrl },
    brand_assets: { logo_base64: logoUrl, primary_color: '#1E3932', secondary_color: '#F7F5EF', photo_mode: 'uploaded', partner_photos: [photoUrl, photoUrl, photoUrl] },
    must_use: [
      { slot_role: 'hero_cover', data_url: photoUrl, image_url: photoUrl, dataUrl: photoUrl, label: '대표 표지 사진' },
      { slot_role: 'field_case', data_url: photoUrl, image_url: photoUrl, dataUrl: photoUrl, label: '현장·사례 사진' },
      { slot_role: 'profile_photo', data_url: photoUrl, image_url: photoUrl, dataUrl: photoUrl, label: '대표자·담당자 사진' }
    ],
    tabs_5_drafts: {
      tab1_landing: {
        draft_copy: '18~36개월 말트임 무료 점검표',
        photo_mode: 'uploaded',
        must_use_images: [
          { id: 'm0', slot_role: 'hero_cover', dataUrl: photoUrl, roleTag: '대표 표지', width: 1200, height: 800, orientation: 'landscape', caption: '대표 표지 사진' },
          { id: 'm1', slot_role: 'field_case', dataUrl: photoUrl, roleTag: '현장/사례', width: 1200, height: 900, orientation: 'landscape', caption: '현장·사례 사진' },
          { id: 'm2', slot_role: 'profile_photo', dataUrl: photoUrl, roleTag: '인물/대표', width: 800, height: 1000, orientation: 'portrait', caption: '대표자·담당자 사진' }
        ],
        reference_images: []
      }
    },
    tab1_basic_settings: {
      channel_name: '청라 ABA 아동발달센터',
      title_30chars: '18~36개월 말트임 무료 점검표',
      description: '가정에서 3분 만에 확인하는 ABA 언어발달 체크 가이드',
      apply_btn_text: '무료 점검표 신청',
      thumbnail_500x280: { badge: '무료 가이드', headline: '기다리기만 해도 괜찮을까요?', subtext: '가정 점검표 무료 발송', visual_image: photoUrl, visual_source: 'must_use', must_use_protected: true }
    },
    tab1_landing: { admin_title: '18~36개월 말트임 무료 점검표', landing_style: 'empathy_story' },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'hero', tag: '부모님 필수 점검', title: '우리 아이 말트임, 지금 기준부터 확인하세요', subtitle: '가정 실천 가이드를 보내드립니다', visual_image: photoUrl, visual_source: 'must_use' },
        { step: 2, type: 'pain', title: '혹시 요즘 이런 걱정이 드시나요?', items: ['또래보다 말이 늦어 불안해요', '어디서부터 도와줘야 할지 막막해요', '기다리라는 말만 믿기 어려워요'] },
        { step: 3, type: 'solution', title: '딱 3단계로 정리해 드립니다', points: ['1단계 관찰', '2단계 놀이', '3단계 전문가 피드백'], visual_image: photoUrl, visual_source: 'must_use' },
        { step: 4, type: 'trust', title: '국제 자격 전문가가 직접 정리했습니다', layout: 'profile_card', profile: { name: '김지수 원장', role: 'BCBA 전문가', badges: ['BCBA', '임상 12년'], bio: '1,200명 이상 지도', quote: '맞는 신호를 만날 때 아이는 자랍니다.' }, visual_image: photoUrl, visual_source: 'must_use' },
        { step: 5, type: 'cue', notice: '100% 무료 가이드입니다', arrow_text: '아래 버튼으로 간편 신청하세요' }
      ]
    },
    tab3_application_form: {
      is_active: true,
      form_title: '무료 점검표 간편 신청',
      questions: [{ question_text: '아이 개월 수를 선택해 주세요', options: [{ answer_text: '18~24개월' }, { answer_text: '25~36개월' }] }]
    },
    tab3_first_alimtalk: {
      template_id: 'TPL_001',
      template_header: '점검표 신청 완료',
      template_body: '#{이름}님, 무료 점검표 신청이 접수되었습니다.',
      buttons: [{ name: '가이드 보기' }]
    },
    tab4_interval_messages: { sequence: [{ timing: 'AFTER_1_DAYS_1000', body: '가정 놀이 루틴 안내드립니다.' }] },
    tab5_date_messages: []
  };
}

async function run() {
  const t = createSuite('SUITE 07: COCKPIT 5-TAB VISUAL HARD LOCK, 1000px SLICING & PARTNER REVIEW MIRROR (§1 · §2)');

  // ── [1] ImageCapturer.js 1,000px Seamless 5-Part Integer Slicing & Adaptive JPEG Cap (Node VM) ──
  t.section('[1] ImageCapturer.js: 1,000px FULL Cap (< 8MB) & Single-Canvas Seamless 5-Part Integer Slicing');
  {
    const icJs = readUtf8('engines/ImageCapturer.js');
    let h2cCallCount = 0;
    const sectionHeights = [1040, 820, 880, 760, 700];
    const mockBlocks = [];
    let curTop = 0;
    for (let i = 0; i < 5; i++) {
      const step = i + 1;
      const h = sectionHeights[i];
      const blkTop = curTop;
      const topDiv = step >= 2 ? {
        className: 'lb-divider',
        classList: { contains: c => c === 'lb-divider' },
        offsetTop: -2,
        offsetHeight: 86,
        getBoundingClientRect: () => ({ top: blkTop - 2, bottom: blkTop + 84, left: 0, right: 1000, width: 1000, height: 86 })
      } : null;
      mockBlocks.push({
        id: 'blk-' + step,
        offsetTop: blkTop,
        offsetHeight: h,
        children: topDiv ? [topDiv] : [],
        getAttribute: a => (a === 'data-block-step' ? String(step) : null),
        getBoundingClientRect: () => ({ top: blkTop, bottom: blkTop + h, left: 0, right: 1000, width: 1000, height: h }),
        querySelector: sel => (sel === '.lb-divider' ? topDiv : null),
        querySelectorAll: () => []
      });
      curTop += h;
    }
    const mockContainer = {
      id: 'lc',
      offsetHeight: curTop,
      getBoundingClientRect: () => ({ top: 0, bottom: curTop, left: 0, right: 1000, width: 1000, height: curTop }),
      querySelectorAll: sel => (sel === '[data-block-step]' ? mockBlocks : [])
    };
    const makeCanvas = (w, h) => ({
      width: w || 0,
      height: h || 0,
      getContext: () => ({ fillStyle: '', imageSmoothingEnabled: true, imageSmoothingQuality: 'high', fillRect: () => {}, drawImage: () => {}, getImageData: null }),
      toDataURL: (mime) => makeFakeBase64OfByteLen(mime || 'image/jpeg', Math.round(0.65 * 1024 * 1024))
    });
    const icBox = {
      window: null, console, Math, Number, String, Array, Object, Promise, Date, RegExp, Error, Uint8Array,
      setTimeout: fn => { fn(); return 1; },
      atob: s => Buffer.from(s, 'base64').toString('binary'),
      Blob: function Blob(parts, opts) { this.parts = parts; this.type = opts && opts.type; },
      document: {
        documentElement: { getAttribute: () => '' },
        body: { className: '', appendChild: () => {}, removeChild: () => {} },
        fonts: { ready: Promise.resolve() },
        getElementById: id => (id === 'lc' ? mockContainer : null),
        createElement: tag => (tag === 'canvas' ? makeCanvas(0, 0) : { click: () => {}, setAttribute: () => {} })
      },
      html2canvas: () => { h2cCallCount++; return Promise.resolve(makeCanvas(2000, 8400)); }
    };
    icBox.window = icBox;
    vm.createContext(icBox);
    vm.runInContext(icJs, icBox);
    const IC = icBox.ImageCapturer;

    const fullRes = await IC.captureLanding1000px('lc', 'FULL', '청라ABA', { download: false });
    t.assert(
      fullRes.length === 1 && fullRes[0].width === 1000 && fullRes[0].height === 4200 && fullRes[0].bytes < 8 * 1024 * 1024,
      'FULL export outputs exact 1000x4200 JPEG cleanly under 8MB cap'
    );

    h2cCallCount = 0;
    const splitRes = await IC.captureLanding1000px('lc', 'SPLIT', '청라ABA', { download: false });
    const allInts = splitRes.every(s => Number.isInteger(s.sliceY) && Number.isInteger(s.sliceHeight) && s.sliceHeight > 0);
    const sumH = splitRes.reduce((acc, s) => acc + s.sliceHeight, 0);
    let contiguous = splitRes[0].sliceY === 0;
    let allPastDivider = true;
    for (let i = 1; i < splitRes.length; i++) {
      if (splitRes[i].sliceY !== splitRes[i - 1].sliceY + splitRes[i - 1].sliceHeight) contiguous = false;
      const divBot = mockBlocks[i].offsetTop + 84;
      if (!(splitRes[i].sliceY >= divBot + 4 && splitRes[i].sliceY <= divBot + 28)) allPastDivider = false;
    }
    t.assert(
      h2cCallCount === 1 && splitRes.length === 5 && allInts && contiguous && sumH === 4200 && allPastDivider,
      'SPLIT invokes html2canvas once & produces 5 contiguous integer 1000px slices summing to 4200px past every .lb-divider'
    );
  }

  // ── [2] Backend VM: Smart CTA Revision Lifecycle (3 Free Draft Edits -> Setting Confirm -> 1 Credit) & ADMIN_READONLY_PREVIEW ──
  t.section('[2] Backend VM: Smart CTA Policy (3 Free -> Confirm -> 1 Credit) & Operator ADMIN_READONLY_PREVIEW Lock');
  const gas = createGasSandbox({
    loadMagnifier: true,
    scriptProps: { ADMIN_KAKAO_IDS: 'K_ADMIN_OP_S07' },
    kakaoProfileMap: {
      TOK_PARTNER: { id: 'K_PARTNER_S07', kakao_account: { name: '김지수', phone_number: '+82 10-5555-6666', profile: { nickname: '지수원장' } } },
      TOK_ADMIN: { id: 'K_ADMIN_OP_S07', kakao_account: { name: '최운영', phone_number: '+82 10-2285-0851', profile: { nickname: '운영자' } } }
    }
  });
  const loginP = gas.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_PARTNER', channelName: '청라 ABA 아동발달센터', plan: 'Starter' });
  const loginOp = gas.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_ADMIN', channelName: '고마워톡운영팀' });
  const sampleCamp = make4SlotCampaignJson('DRV_S07_MIRROR');
  const subP = gas.callPost({
    action: 'submit_campaign',
    userToken: loginP.userToken,
    channelName: '청라 ABA 아동발달센터',
    campaignTitle: '18~36개월 말트임 무료 점검표',
    payload: sampleCamp
  });
  // Switch status to 시안검토중 (draft review phase -> 3 free draft edits!)
  const ctrlSheet = gas.ss.getSheetByName('파트너캠페인관제탑');
  const rowPIdx = gas.sheetData['파트너캠페인관제탑'].findIndex((r, idx) => idx >= 4 && String(r[12] || '').includes(subP.fileId)) + 1;
  ctrlSheet.getRange(rowPIdx, 8).setValue('시안검토중');
  const metaP = JSON.parse(ctrlSheet.getRange(rowPIdx, 13).getValue());
  metaP.settingStatus = '시안검토중';
  metaP.settingConfirmed = false;
  metaP.draftEditCount = 0;
  metaP.plan = 'Starter';
  ctrlSheet.getRange(rowPIdx, 6).setValue('Starter');
  ctrlSheet.getRange(rowPIdx, 13).setValue(JSON.stringify(metaP));

  // Draft edit #1 -> FREE (creditCost === 0, draftEditCount === 1, freeDraftEditsRemaining === 2)
  const draftEdit1 = gas.callPost({
    action: 'submit_partner_revision',
    userToken: loginP.userToken,
    fileId: subP.fileId,
    requestId: 's07_draft_rev_1',
    patch: { landing: { admin_title: '18~36개월 말트임 무료 점검표 v2' } },
    partnerRevisionMemo: '시안 1차 무료 수정'
  });
  t.assert(
    draftEdit1.ok && draftEdit1.creditCost === 0 && draftEdit1.draftEditCount === 1 && draftEdit1.freeDraftEditsRemaining === 2,
    'Draft phase revision #1 is free (creditCost=0, draftEditCount=1, freeRemaining=2/3)'
  );

  // Confirm setting (request_admin_setting) -> post-setting revision deducts 1 credit (creditCost === 1)
  const confirmP = gas.callPost({ action: 'request_admin_setting', userToken: loginP.userToken, fileId: subP.fileId });
  const postConfirmRev = gas.callPost({
    action: 'submit_partner_revision',
    userToken: loginP.userToken,
    fileId: subP.fileId,
    requestId: 's07_post_rev_1',
    patch: { landing: { admin_title: '18~36개월 말트임 무료 점검표 v3' } },
    partnerRevisionMemo: '세팅 확정 후 수정 요청'
  });
  t.assert(
    confirmP.ok && postConfirmRev.ok && postConfirmRev.creditCost === 1,
    'After setting confirmation (request_admin_setting), subsequent revision deducts 1 monthly credit (creditCost=1)'
  );

  // Operator opening partner's campaign -> adminPreview:true, adminReadOnly:true; submit/confirm/clone blocked with ADMIN_READONLY_PREVIEW!
  const opViewPartner = gas.callPost({ action: 'get_partner_campaign', userToken: loginOp.userToken, fileId: subP.fileId });
  const opRevBlocked = gas.callPost({
    action: 'submit_partner_revision',
    userToken: loginOp.userToken,
    fileId: subP.fileId,
    requestId: 's07_op_blocked',
    patch: { landing: { admin_title: '운영자 무단 덮어쓰기' } }
  });
  const opCloneBlocked = gas.callPost({ action: 'clone_partner_campaign', userToken: loginOp.userToken, sourceFileId: subP.fileId });
  t.assert(
    opViewPartner.ok && opViewPartner.adminPreview === true && opViewPartner.adminReadOnly === true &&
    opRevBlocked.ok === false && opRevBlocked.code === 'ADMIN_READONLY_PREVIEW' &&
    opCloneBlocked.ok === false && opCloneBlocked.code === 'ADMIN_READONLY_PREVIEW',
    'Operator opening another partner campaign enters adminPreview read-only mode & blocks revision/clone with ADMIN_READONLY_PREVIEW'
  );

  // ── [3] Headless Chrome CDP: Cockpit 4-Slot Load + Visual Hard Lock + Partner Mirror (?p=&review=1 & ?edit=) ──
  t.section('[3] Headless Chrome CDP: Cockpit 4-Slot Mapping, Visual Hard Lock & Partner Real Mirror (#stage-self-edit)');
  const savedPartnerCamp = make4SlotCampaignJson(subP.fileId);
  const server = createStaticAndProxyServer(({ method, params, body }) => {
    if (method === 'GET') {
      if (params && params.action === 'load' && params.fileId === subP.fileId) return savedPartnerCamp;
      return gas.callGet(params);
    }
    const act = String((body && body.action) || '');
    if (act === 'get_partner_campaign' || act === 'get_campaign_by_file_id' || act === 'load_partner_campaign') {
      return {
        ok: true,
        fileId: subP.fileId,
        status: '세팅완료',
        campaign: savedPartnerCamp,
        data: savedPartnerCamp,
        rowMeta: { fileId: subP.fileId, settingStatus: '시안검토중', settingConfirmed: false, draftEditCount: 0, freeDraftEditsLimit: 3 }
      };
    }
    return gas.callPost(body || {});
  });
  const port = await getFreePort();
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));

  const browser = await launchHeadlessBrowser({ width: 1280, height: 800 });
  const { cdp, consoleErrors } = browser;

  try {
    // 3A. Cockpit (LandingBuilder.html) 4-Slot Load + #chk-lock-visual-state Hard Lock under gmt-hitl-v5.2
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/LandingBuilder.html' });
    for (let i = 0; i < 80; i++) {
      const ready = await cdp.eval('!!(window.LB && typeof window.LB.openState === "function")');
      if (ready) break;
      await sleep(100);
    }

    const cockpitCheck = await cdp.evalAsync(`
      const camp = ${JSON.stringify(savedPartnerCamp)};
      window.LB.openState(camp);
      const st = window.LB.state();
      const blocks = (st.t2 && st.t2.blocks) || [];
      const mustThumbs = (document.getElementById('asset-group-must-use') || { querySelectorAll: () => [] }).querySelectorAll('img').length;

      // Verify #chk-lock-visual-state defaults ON & preserves custom photo/ratio/zoom/logo during gmt-hitl-v5.2 mode="full"
      const lockChk = document.getElementById('chk-lock-visual-state');
      const lockDefaultOn = !!(lockChk && lockChk.checked);
      const origLogo = st.brand && st.brand.logo;
      const customHero = 'data:image/png;base64,CUSTOM_HERO_LOCKED_S07';
      blocks[0].visual_image = customHero;
      blocks[0].visual_source = 'custom';
      blocks[0].source = 'custom';
      blocks[0].frame_ratio = '3:4';
      blocks[0].zoom = 114;
      blocks[0].pos_x = 20;
      blocks[0].pos_y = 25;

      const cmdRes = window.LB.applyGeminiMasterCommand(JSON.stringify({
        schema: 'gmt-hitl-v5.2',
        scope: 'tab1_landing',
        mode: 'full',
        verbatim_lock: true,
        brand: { name: '청라 ABA 언어발달 연구소', primary_color: '#182232', design_theme: 'editorial_sheet' },
        tab1_landing: {
          admin_title: '업데이트된 점검표 제목',
          hero: { title: '새 헤드라인 카피', visual: { source: 'must_use', must_use_index: 0, frame_ratio: '16:9', zoom: 100, pos_x: 50, pos_y: 15 } }
        }
      }), { silent: true });

      const stAfter = window.LB.state();
      const b0After = (stAfter.t2 && stAfter.t2.blocks && stAfter.t2.blocks[0]) || {};
      return {
        hasLogo: !!(origLogo && origLogo.startsWith('data:image/')),
        thumbOk: !!(st.t1 && st.t1.visual_image && st.t1.visual_source === 'must_use'),
        b1Ok: !!(blocks[0] && blocks[0].visual_image),
        b3Ok: !!(blocks[2] && blocks[2].visual_image && blocks[2].visual_source === 'must_use'),
        b4Ok: !!(blocks[3] && blocks[3].visual_image && blocks[3].visual_source === 'must_use'),
        mustThumbs,
        lockDefaultOn,
        appliedOk: !!(cmdRes && cmdRes.ok && cmdRes.visual_locked === true),
        copyUpdated: stAfter.t1 && stAfter.t1.title === '업데이트된 점검표 제목',
        heroVisualLocked: b0After.visual_image === customHero && b0After.frame_ratio === '3:4' && b0After.zoom === 114 && b0After.pos_x === 20 && b0After.pos_y === 25,
        logoLocked: stAfter.brand && stAfter.brand.logo === origLogo
      };
    `);

    t.assert(
      cockpitCheck.hasLogo && cockpitCheck.thumbOk && cockpitCheck.b1Ok && cockpitCheck.b3Ok && cockpitCheck.b4Ok && cockpitCheck.mustThumbs >= 3,
      'LandingBuilder.html maps 4-slot logo + hero/field/profile must_use images & #asset-group-must-use (' + cockpitCheck.mustThumbs + ' thumbs)'
    );
    t.assert(
      cockpitCheck.lockDefaultOn && cockpitCheck.appliedOk && cockpitCheck.copyUpdated && cockpitCheck.heroVisualLocked && cockpitCheck.logoLocked,
      '#chk-lock-visual-state defaults ON & hard-locks custom image/ratio/zoom/pos/logo during gmt-hitl-v5.2 mode="full" update'
    );

    // 3B. Partner Review Mirror (?p=<fileId>&review=1 & ?edit=<fileId>) on Mobile 390x780 + 보기 <-> 수정 Toggle + Real Mirror iframe
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html?p=' + encodeURIComponent(subP.fileId) + '&review=1' });
    for (let i = 0; i < 60; i++) {
      const ready = await cdp.eval('!!(window.BOT && document.readyState === "complete")');
      if (ready) break;
      await sleep(100);
    }

    const mirrorCheck = await cdp.evalAsync(`
      const proxyUrl = 'http://127.0.0.1:${port}/mock-proxy';
      window.BOT.config.BACKEND_PROXY_URL = proxyUrl;
      if (window.RagInterviewEngine && window.RagInterviewEngine.saveConfig) {
        window.RagInterviewEngine.saveConfig({ proxyUrl, apiKey: '' });
      }
      const st = window.BOT.state();
      st.verified = true;
      st.userToken = ${JSON.stringify(loginP.userToken)};
      st.partnerToken = ${JSON.stringify(loginP.userToken)};
      st.user = { kakao_user_id: 'K_PARTNER_S07', name: '김지수', phone: '01055556666', channelName: '청라 ABA 아동발달센터', tier: 'Starter' };
      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;

      await window.BOT.openPartnerSelfEditorByFileId(${JSON.stringify(subP.fileId)}, { entrySource: 'direct_review', isReviewLink: true });
      await new Promise(r => setTimeout(r, 450));

      const stageEl = document.getElementById('stage-self-edit');
      const editBubbleBtn = document.getElementById('btn-pe-floating-edit-bubble');
      const mirrorIframe = document.querySelector('#stage-self-edit iframe[src*="embed=partner_preview"]');

      let switchedToEdit = false;
      let switchedBackToPreview = false;
      if (editBubbleBtn) {
        editBubbleBtn.click();
        await new Promise(r => setTimeout(r, 120));
        switchedToEdit = !!(stageEl && stageEl.classList.contains('is-inline-edit-skin'));
        editBubbleBtn.click();
        await new Promise(r => setTimeout(r, 120));
        switchedBackToPreview = !!(stageEl && !stageEl.classList.contains('is-inline-edit-skin'));
      }

      return {
        stageVisible: !!(stageEl && !stageEl.hidden),
        hasMirrorIframe: !!mirrorIframe,
        iframeSrc: mirrorIframe ? mirrorIframe.getAttribute('src') : '',
        switchedToEdit,
        switchedBackToPreview,
        overflowX: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)
      };
    `);

    t.assert(
      mirrorCheck.stageVisible && mirrorCheck.hasMirrorIframe &&
      mirrorCheck.iframeSrc.includes('LandingBuilder.html') && mirrorCheck.iframeSrc.includes('embed=partner_preview') &&
      mirrorCheck.overflowX === 0,
      'Partner Review Mirror (#stage-self-edit) embeds LandingBuilder.html?embed=partner_preview with 0px horizontal overflow on 390px'
    );
    t.assert(
      mirrorCheck.switchedToEdit && mirrorCheck.switchedBackToPreview,
      '#btn-pe-floating-edit-bubble cleanly toggles 보기 (preview) <-> 수정 (is-inline-edit-skin) modes inside #stage-self-edit'
    );
    t.assert(consoleErrors.length === 0, 'Zero uncaught runtime errors in Headless Chrome CDP (' + consoleErrors.length + ')');
  } finally {
    await browser.close();
    server.close();
  }

  t.finish();
}

run().catch(err => {
  console.error('SUITE 07 FATAL:', err);
  process.exit(1);
});
