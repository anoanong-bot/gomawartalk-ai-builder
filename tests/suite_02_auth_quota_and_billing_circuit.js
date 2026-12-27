'use strict';

/**
 * Suite 02 — Auth Guard, UTF-8 Nicknames, Tiered Quotas & 2-Track Billing Circuit Breaker (Node VM)
 * Maps to: ARCHITECTURE.md §1 (Cloud Wiring) & §3 (DB / Quota / Billing Ledger)
 */

const { createSuite, createGasSandbox } = require('./helpers/test_runtime');

function makeCampaignPayload(title, channelName, ownerName, phone, kakaoId) {
  return {
    meta: { brand_name: channelName || '테스트채널', campaign_title: title || '테스트 캠페인' },
    partner_info: {
      channel_name: channelName || '테스트채널',
      owner_name: ownerName || '홍길동',
      phone: phone || '01011112222',
      kakao_user_id: kakaoId || ''
    },
    tab1_basic_settings: {
      channel_name: channelName || '테스트채널',
      title_30chars: title || '테스트 캠페인'
    },
    tab1_landing: { admin_title: title || '테스트 캠페인' }
  };
}

async function run() {
  const t = createSuite('SUITE 02: AUTH GUARD, TIERED QUOTAS & 2-TRACK BILLING CIRCUIT (§1 · §3)');

  // ── [1] Phone-Missing Kakao Account Pre-Block (0 Ghost Rows) ──
  t.section('[1] Phone-Missing Kakao Account Pre-Block (PHONE_NUMBER_REQUIRED, 0 Ghost Rows)');
  {
    const env = createGasSandbox({
      kakaoProfileMap: {
        TOK_NO_PHONE: {
          id: 'K_NO_PHONE_01',
          kakao_account: {
            name: '김미등록',
            profile: { nickname: '폰없는유저' }
          }
        }
      }
    });
    const res = env.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_NO_PHONE' });
    const ctrlRows = (env.sheetData['파트너캠페인관제탑'] || []).slice(4).filter(r => r && r.some(Boolean)).length;
    const ledgerRows = Math.max(0, (env.sheetData['회원·리드원장'] || []).length - 1);
    t.assert(
      res.ok === false && res.code === 'PHONE_NUMBER_REQUIRED' && !res.userToken,
      'Kakao account without phone_number is blocked with PHONE_NUMBER_REQUIRED & 0 userToken'
    );
    t.assert(
      ctrlRows === 0 && ledgerRows === 0,
      'Blocked phone-missing login creates 0 ghost rows (controlTower=' + ctrlRows + ', ledger=' + ledgerRows + ')'
    );
  }

  // ── [2] Strict UTF-8 Korean & Emoji Nickname Preservation & '???' Auto-Heal ──
  t.section('[2] Strict UTF-8 Korean & Emoji Nickname Preservation & "???" Corruption Auto-Repair');
  {
    const env = createGasSandbox({
      strictCharset: true,
      kakaoProfileMap: {
        TOK_UTF8_EMOJI: {
          id: 'K_UTF8_MOMO',
          kakao_account: {
            name: '최성민',
            phone_number: '+82 10-7788-9900',
            profile: { nickname: '모모샘수학✨' }
          }
        }
      }
    });
    const login1 = env.callPost({
      action: 'verifyUserAndQuota',
      accessToken: 'TOK_UTF8_EMOJI',
      channelName: '모모샘수학'
    });
    t.assert(
      login1.ok === true &&
      login1.user && login1.user.name === '최성민' &&
      login1.user.kakaoNickname === '모모샘수학✨' &&
      !JSON.stringify(login1).includes('???'),
      'Strict charset GAS sandbox preserves Korean name ("최성민") & emoji nickname ("모모샘수학✨") with 0 "???" corruption'
    );

    const decoded = env.sandbox.verifyUserToken_(login1.userToken);
    t.assert(
      decoded && decoded.name === '최성민' && decoded.nick === '모모샘수학✨',
      'Signed HMAC userToken round-trips Korean & emoji UTF-8 losslessly'
    );

    // Submit a campaign and verify control tower row keeps UTF-8 nickname intact
    const subRes = env.callPost({
      action: 'submit_campaign',
      userToken: login1.userToken,
      channelName: '모모샘수학',
      campaignTitle: '초등 사고력 수학 특강',
      payload: makeCampaignPayload('초등 사고력 수학 특강', '모모샘수학', '최성민', '01077889900', 'K_UTF8_MOMO')
    });
    const ctrlRow = (env.sheetData['파트너캠페인관제탑'] || []).slice(4).find(r => r && String(r[4]).replace(/\D/g, '') === '01077889900');
    t.assert(
      subRes.ok === true && ctrlRow && ctrlRow[2] === '최성민' && ctrlRow[3] === '모모샘수학✨',
      'Submitted Control Tower row preserves Korean name & emoji nickname losslessly'
    );

    // Deliberately pollute sheet nickname to "???" and verify re-login heals it automatically!
    const ctrlSheet = env.ss.getSheetByName('파트너캠페인관제탑');
    const rowIdx = env.sheetData['파트너캠페인관제탑'].indexOf(ctrlRow) + 1;
    ctrlSheet.getRange(rowIdx, 4).setValue('???');
    const loginHeal = env.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_UTF8_EMOJI' });
    const healedVal = ctrlSheet.getRange(rowIdx, 4).getValue();
    t.assert(
      loginHeal.ok === true && healedVal === '모모샘수학✨',
      'Pre-polluted "???" nickname in Control Tower is automatically repaired back to "모모샘수학✨" on re-login'
    );
  }

  // ── [3] Tiered Server-Side Quotas: 가망고객(2) / Starter(2/mo) / PRO(10/mo channel-shared vs blank isolated) / OPERATOR(9999) ──
  t.section('[3] Tiered Quotas: 가망고객(2) / Starter(2/mo) / PRO(Channel Shared 10 vs Blank Isolated) / OPERATOR(9999)');
  {
    const env = createGasSandbox({
      loadMagnifier: true,
      scriptProps: { ADMIN_KAKAO_IDS: 'K_OP_ENV' }
    });
    const sb = env.sandbox;
    sb.setupV23ControlTowerSheet();
    const cSheet = env.ss.getSheetByName('파트너캠페인관제탑');
    const curYm = sb.getCurrentYearMonth_();

    // Seed rows:
    // - Prospect (가망고객): 2 used -> 3rd blocked
    // - Starter: 2 used this month -> 3rd blocked
    // - PRO same non-empty channel '브랜딩포유': Master 6 + Admin 4 = 10 -> 11th blocked for both
    // - PRO blank-channel A (6 used) vs PRO blank-channel B (0 used) -> B remains independent (remaining=10)
    // - OPERATOR (시트 '운영자' + ADMIN_KAKAO_IDS): 11 used -> 12th allowed with limit=9999
    const seedRows = [];
    for (let i = 1; i <= 2; i++) {
      seedRows.push([
        '가망샵', '👑 마스터', '김가망', '가망닉', '01010001001',
        '가망고객', i + '/2회', '시안검토중', curYm + '-10 10:0' + i, false, false, '',
        JSON.stringify({ kakaoId: 'K_PROSPECT_2', channelName: '가망샵', role: '마스터', plan: '가망고객', fileId: 'F_PR_' + i, personalTotalUsed: 2, personalMonthlyUsed: 2, lastUsedMonth: curYm })
      ]);
      seedRows.push([
        '스타터샵', '👑 마스터', '박스타터', '스타터닉', '01010001002',
        'Starter', i + '/2회', '시안검토중', curYm + '-10 11:0' + i, false, false, '',
        JSON.stringify({ kakaoId: 'K_STARTER_2', channelName: '스타터샵', role: '마스터', plan: 'Starter', fileId: 'F_ST_' + i, personalTotalUsed: 2, personalMonthlyUsed: 2, lastUsedMonth: curYm })
      ]);
    }
    for (let i = 1; i <= 6; i++) {
      seedRows.push([
        '브랜딩포유', '👑 마스터', '이마스터', '마스터닉', '01020002001',
        'PRO', '10/10회', '시안검토중', curYm + '-11 09:0' + i, false, false, '',
        JSON.stringify({ kakaoId: 'K_PRO_M', channelName: '브랜딩포유', channelKey: '브랜딩포유', role: '마스터', plan: 'Pro', fileId: 'F_PM_' + i, personalMonthlyUsed: 6, personalTotalUsed: 6, lastUsedMonth: curYm })
      ]);
    }
    for (let i = 1; i <= 4; i++) {
      seedRows.push([
        '브랜딩포유', '↳ 관리자', '최관리자', '관리자닉', '01020002002',
        'PRO', '10/10회', '시안검토중', curYm + '-11 10:0' + i, false, false, '',
        JSON.stringify({ kakaoId: 'K_PRO_A', channelName: '브랜딩포유', channelKey: '브랜딩포유', role: '관리자', plan: 'Pro', fileId: 'F_PA_' + i, personalMonthlyUsed: 4, personalTotalUsed: 4, lastUsedMonth: curYm })
      ]);
    }
    // Blank-channel PRO user A with 10 used this month
    for (let i = 1; i <= 10; i++) {
      seedRows.push([
        '', '👑 마스터', '공백프로A', '공백A', '01030003001',
        'PRO', '10/10회', '시안검토중', curYm + '-11 12:' + String(10 + i), false, false, '',
        JSON.stringify({ kakaoId: 'K_PRO_BLANK_A', channelName: '', channelKey: '', role: '마스터', plan: 'Pro', fileId: 'F_BA_' + i, personalMonthlyUsed: 10, personalTotalUsed: 10, lastUsedMonth: curYm })
      ]);
    }
    // Blank-channel PRO user B with 1 used this month (must NOT collide with blank A!)
    seedRows.push([
      '', '👑 마스터', '공백프로B', '공백B', '01030003002',
      'PRO', '1/10회', '시안검토중', curYm + '-11 13:01', false, false, '',
      JSON.stringify({ kakaoId: 'K_PRO_BLANK_B', channelName: '', channelKey: '', role: '마스터', plan: 'Pro', fileId: 'F_BB_1', personalMonthlyUsed: 1, personalTotalUsed: 1, lastUsedMonth: curYm })
    ]);
    // Operator with 11 used this month
    for (let i = 1; i <= 11; i++) {
      seedRows.push([
        '고마워톡운영팀', '👑 마스터', '김운영', '운영닉', '01090009001',
        '운영자', '11회 (무제한)', '시안검토중', curYm + '-12 09:' + String(10 + i), false, false, '',
        JSON.stringify({ kakaoId: 'K_OP_SHEET', channelName: '고마워톡운영팀', role: '마스터', plan: 'OPERATOR', isAdminOperator: true, fileId: 'F_OP_' + i, personalMonthlyUsed: 11, personalTotalUsed: 11, lastUsedMonth: curYm })
      ]);
    }
    cSheet.getRange(5, 1, seedRows.length, 13).setValues(seedRows);

    // 3-a: 가망고객 3rd submit blocked
    const resProspect3 = sb.handleSubmitCampaign_({
      kakao_user_id: 'K_PROSPECT_2',
      partner_info: { kakao_user_id: 'K_PROSPECT_2', channel_name: '가망샵', owner_name: '김가망', phone: '01010001001' },
      tab1_basic_settings: { admin_title: '가망 3번째' }
    });
    t.assert(resProspect3.ok === false && resProspect3.quotaExceeded === true, '가망고객 cumulative 2-campaign cap blocks 3rd submission');

    // 3-b: Starter 3rd monthly submit blocked
    const resStarter3 = sb.handleSubmitCampaign_({
      kakao_user_id: 'K_STARTER_2',
      partner_info: { kakao_user_id: 'K_STARTER_2', channel_name: '스타터샵', owner_name: '박스타터', phone: '01010001002' },
      tab1_basic_settings: { admin_title: '스타터 3번째' }
    });
    t.assert(resStarter3.ok === false && resStarter3.quotaExceeded === true, 'Starter monthly 2-campaign cap blocks 3rd submission');

    // 3-c: PRO Master(6) + Admin(4) = 10 combined -> 11th blocked for BOTH Master and Admin
    const resProMaster11 = sb.handleSubmitCampaign_({
      kakao_user_id: 'K_PRO_M',
      partner_info: { kakao_user_id: 'K_PRO_M', channel_name: '브랜딩포유', owner_name: '이마스터', phone: '01020002001' },
      tab1_basic_settings: { admin_title: '브랜딩포유 11번째 마스터' }
    });
    const resProAdmin11 = sb.handleSubmitCampaign_({
      kakao_user_id: 'K_PRO_A',
      partner_info: { kakao_user_id: 'K_PRO_A', channel_name: '브랜딩포유', owner_name: '최관리자', phone: '01020002002' },
      tab1_basic_settings: { admin_title: '브랜딩포유 11번째 관리자' }
    });
    t.assert(
      resProMaster11.ok === false && resProMaster11.quotaExceeded === true &&
      resProAdmin11.ok === false && resProAdmin11.quotaExceeded === true,
      'PRO non-empty channel aggregates Master(6)+Admin(4)=10/mo and blocks 11th for both accounts'
    );

    // 3-d: Blank-channel PRO B (1 used) stays completely isolated from Blank-channel PRO A (10 used)!
    const resBlankB = sb.handleSubmitCampaign_({
      kakao_user_id: 'K_PRO_BLANK_B',
      partner_info: { kakao_user_id: 'K_PRO_BLANK_B', channel_name: '', owner_name: '공백프로B', phone: '01030003002' },
      tab1_basic_settings: { admin_title: '공백 채널 B 독립 2번째' }
    });
    t.assert(
      resBlankB.ok === true && !resBlankB.quotaExceeded,
      'Blank-channel PRO account B remains strictly isolated from blank-channel PRO account A (10/10)'
    );

    // 3-e: OPERATOR passes 12th submission with limit=9999 & isUnlimited=true
    const resOp12 = sb.handleSubmitCampaign_({
      kakao_user_id: 'K_OP_SHEET',
      partner_info: { kakao_user_id: 'K_OP_SHEET', channel_name: '고마워톡운영팀', owner_name: '김운영', phone: '01090009001' },
      tab1_basic_settings: { admin_title: '운영자 12번째 무제한' }
    });
    t.assert(
      resOp12.ok === true && !resOp12.quotaExceeded &&
      resOp12.quota && resOp12.quota.tier === 'OPERATOR' &&
      resOp12.quota.isUnlimited === true && resOp12.quota.limit === 9999 && resOp12.quota.remaining === 9999,
      'OPERATOR bypasses monthly limits (12th submit passes with tier=OPERATOR, isUnlimited=true, limit=9999)'
    );
  }

  // ── [4] AI토큰과금장부 2-Track Billing Isolation & 3,000 KRW Free Circuit Breaker ──
  t.section('[4] AI토큰과금장부 2-Track Billing (FREE_FUNNEL vs PAID_PRODUCTION) & 3,000 KRW Circuit Breaker');
  {
    const env = createGasSandbox();
    const sb = env.sandbox;
    sb.setupV23ControlTowerSheet();
    const cSheet = env.ss.getSheetByName('파트너캠페인관제탑');
    const curYm = sb.getCurrentYearMonth_();
    cSheet.getRange(5, 1, 3, 13).setValues([
      ['무료카페', '👑 마스터', '무료고객', '무료닉', '01011112222', '가망고객', '0/2회', '미확인', curYm + '-12 09:00', false, false, '', JSON.stringify({ kakaoId: 'FREE_UID_1', plan: '가망고객', channelName: '무료카페', lastUsedMonth: curYm })],
      ['유료학원', '👑 마스터', '유료파트너', '유료닉', '01033334444', 'PRO', '0/10회', '미확인', curYm + '-12 09:01', false, false, '', JSON.stringify({ kakaoId: 'PAID_UID_1', plan: 'Pro', channelName: '유료학원', lastUsedMonth: curYm })],
      ['스타터치과', '👑 마스터', '스타터파트너', '스타닉', '01055556666', 'Starter', '0/2회', '미확인', curYm + '-12 09:02', false, false, '', JSON.stringify({ kakaoId: 'STARTER_UID_1', plan: 'Starter', channelName: '스타터치과', lastUsedMonth: curYm })]
    ]);

    const freeToken = sb.signUserToken_('FREE_UID_1', '무료고객', '01011112222', '무료닉');
    const proToken = sb.signUserToken_('PAID_UID_1', '유료파트너', '01033334444', '유료닉');
    const starterToken = sb.signUserToken_('STARTER_UID_1', '스타터파트너', '01055556666', '스타닉');

    // Free chat -> FREE_FUNNEL, thinkingBudget clamped to 512
    const freeChat1 = sb.handleChatProxy_({
      userToken: freeToken,
      chatPhase: 'phase_a',
      isNewSession: true,
      userText: '카페 홍보 도와줘',
      thinkingBudget: 2048
    });
    t.assert(
      freeChat1.ok === true && freeChat1.billingTrack === 'FREE_FUNNEL',
      'Track A: Free user chat is logged under FREE_FUNNEL'
    );

    // Paid chat + 100 Control Tower manual image generations -> PAID_PRODUCTION only (must NOT trip Free Circuit Breaker!)
    const proChat1 = sb.handleChatProxy_({ userToken: proToken, chatPhase: 'phase_a', isNewSession: true, userText: '학원 설명회' });
    t.assert(proChat1.ok === true && proChat1.billingTrack === 'PAID_PRODUCTION', 'Track B: Pro user chat is logged under PAID_PRODUCTION');

    let allImgsOk = true;
    for (let i = 0; i < 100; i++) {
      const r = sb.handleGenerateImageProxy_({ prompt: 'korean cafe interior', aspectRatio: '16:9' });
      if (!r.ok || r.billingTrack !== 'PAID_PRODUCTION') { allImgsOk = false; break; }
    }
    const statsBeforeTrip = sb.getBillingStatsResponse_();
    t.assert(
      allImgsOk && statsBeforeTrip.today.paidImageCount === 100 &&
      statsBeforeTrip.today.paidImageCostKrw >= 4000 &&
      statsBeforeTrip.circuitBreaker.tripped === false &&
      Array.isArray(env.sheetData['AI토큰과금장부']) && env.sheetData['AI토큰과금장부'].length >= 103,
      'Track B heavy spend (' + statsBeforeTrip.today.paidImageCostKrw + ' KRW) logged to AI토큰과금장부 & NEVER trips Track A Free Circuit Breaker'
    );

    // Trip Track A daily free cap (3,000 KRW -> override 3,100 KRW)
    const simOn = sb.handleUpdateBillingConfig_({ overrideFreeSpendKrw: 3100 });
    t.assert(simOn.circuitBreaker.tripped === true && simOn.circuitBreaker.effectiveFreeSpendKrw === 3100, 'FREE_FUNNEL daily 3,000 KRW cap tripped cleanly');

    const freeVerifyBlocked = sb.verifyUserAndQuota({ userToken: freeToken });
    const fetchBeforeBlockedChat = env.fetchCalls.length;
    const freeChatBlocked = sb.handleChatProxy_({ userToken: freeToken, chatPhase: 'phase_a', userText: '차단중 시도' });
    t.assert(
      freeVerifyBlocked.circuitBlocked === true && freeVerifyBlocked.allowed === false &&
      freeChatBlocked.ok === false && freeChatBlocked.circuitBlocked === true &&
      env.fetchCalls.length === fetchBeforeBlockedChat,
      'Circuit Breaker ON blocks free login & free chat before Gemini API (0 tokens spent)'
    );

    // Paid users (Starter/Pro) & Control Tower image generation pass unrestricted during surge!
    const starterVip = sb.verifyUserAndQuota({ userToken: starterToken });
    const proVip = sb.verifyUserAndQuota({ userToken: proToken });
    const proChatDuringCb = sb.handleChatProxy_({ userToken: proToken, chatPhase: 'phase_a', userText: '폭주중 유료' });
    const imgDuringCb = sb.handleGenerateImageProxy_({ prompt: 'cockpit image', aspectRatio: '16:9' });
    t.assert(
      starterVip.allowed === true && starterVip.vipFastLane === true &&
      proVip.allowed === true && proVip.vipFastLane === true &&
      proChatDuringCb.ok === true && imgDuringCb.ok === true,
      'Circuit Breaker ON preserves 100% pass-through for PAID_PRODUCTION (Starter/PRO VIP Fast-Lane & Cockpit)'
    );

    // Restore real values -> free access opens immediately
    const simOff = sb.handleUpdateBillingConfig_({ restoreReal: true });
    const freeRestored = sb.verifyUserAndQuota({ userToken: freeToken });
    t.assert(
      simOff.circuitBreaker.tripped === false && freeRestored.allowed === true && freeRestored.circuitBlocked === false,
      'Restoring real spend disarms Circuit Breaker and re-opens FREE_FUNNEL immediately'
    );
  }

  t.finish();
}

run().catch(err => {
  console.error('SUITE 02 FATAL:', err);
  process.exit(1);
});
