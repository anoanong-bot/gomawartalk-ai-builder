'use strict';

/**
 * Suite 03 — Control Tower Active Work Queue, Member-Lead Ledger, History Archive & Pure 1-Line Google Chat Alerts (Node VM)
 * Maps to: ARCHITECTURE.md §3 (DB / 2-Tab Split) & §4 (Behavior-Driven DB + 6 Mobile Google Chat Alerts)
 */

const { createSuite, createGasSandbox } = require('./helpers/test_runtime');

async function run() {
  const t = createSuite('SUITE 03: CONTROL TOWER WORK QUEUE, MEMBER LEDGER & 1-LINE GCHAT (§3 · §4)');

  const gas = createGasSandbox({
    loadMagnifier: true,
    scriptProps: {
      ADMIN_KAKAO_IDS: 'KAKAO_OP_COOLTIP',
      DAILY_FREE_CONCIERGE_LIMIT: '3'
    },
    kakaoProfileMap: {
      TOK_QR_MASTER: {
        id: 'KAKAO_PROSPECT_QR',
        kakao_account: {
          name: '최성민',
          phone_number: '+82 10-3259-0851',
          profile: { nickname: '성민QR' }
        }
      },
      TOK_COOLTIP_OP: {
        id: 'KAKAO_OP_COOLTIP',
        kakao_account: {
          name: '최성민',
          phone_number: '+82 10-2285-0851',
          profile: { nickname: '쿨팁운영자' }
        }
      }
    }
  });

  // ── [1] Magnifier Menu Registration ──
  t.section('[1] Sheet_ControlTower_Magnifier.gs onOpen Active-Queue Menu Registration');
  gas.sandbox.onOpen();
  t.assert(
    gas.menuItems.some(m => m.caption === '🧹 작업중만 보기 (완료·비작업 숨김)' && m.fnName === 'showActiveWorkQueueOnlyMenu') &&
    gas.menuItems.some(m => m.caption === '👁️ 완료 내역 포함 전체 보기' && m.fnName === 'showAllControlTowerRowsMenu'),
    'onOpen registers both active-work-queue toggle menus cleanly'
  );

  // ── [2] Login & Blueprint Sync -> Ledger ONLY (0 Active Queue Rows, 0 Slot/Quota Decrement) ──
  t.section('[2] Login & sync_blueprint_lead -> Member-Lead Ledger Only (0 Queue Rows, 0 Quota/Slot Decrement)');
  const loginB1 = gas.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_QR_MASTER' });
  t.assert(loginB1.ok === true && loginB1.tier === '가망고객', 'Account B first login succeeds as 가망고객');
  t.assert((gas.sheetData['파트너캠페인관제탑'] || []).length - 4 === 0, 'First Kakao login adds 0 rows to 파트너캠페인관제탑 active queue');
  t.assert((gas.sheetData['회원·리드원장'] || []).length - 1 === 1, 'First Kakao login upserts 1 row into 회원·리드원장');

  // Alert ①-a: 첫방문 (without channel)
  t.assert(gas.webhookCalls.length === 1, 'First visit sends exactly 1 Google Chat alert');
  const alert1NoCh = String((gas.webhookCalls[0] && gas.webhookCalls[0].payload && gas.webhookCalls[0].payload.text) || '');
  t.assert(
    alert1NoCh === '👋 [첫방문] 최성민(0851) · 가망고객 로그인' &&
    !alert1NoCh.includes('\n') && !/https?:\/\//i.test(alert1NoCh),
    'Alert ① [첫방문] exact pure 1-line format without channel: ' + alert1NoCh
  );

  // Re-login same Account B -> 0 duplicate alerts!
  const loginB2 = gas.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_QR_MASTER' });
  t.assert(loginB2.ok === true && gas.webhookCalls.length === 1, 'Re-login sends 0 duplicate [첫방문] alerts');

  // Login Operator Account A (same name 최성민, different phone 01022850851, channel 쿨팁)
  const loginA = gas.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_COOLTIP_OP', channelName: '쿨팁' });
  t.assert(loginA.ok === true && loginA.tier === 'OPERATOR', 'Account A (same name 최성민, 01022850851) logs in as OPERATOR');
  t.assert((gas.sheetData['파트너캠페인관제탑'] || []).length - 4 === 0, 'Operator login adds 0 rows to 파트너캠페인관제탑');
  const alert1WithCh = String((gas.webhookCalls[1] && gas.webhookCalls[1].payload && gas.webhookCalls[1].payload.text) || '');
  t.assert(
    gas.webhookCalls.length === 2 && alert1WithCh.includes('👋 [첫방문] 최성민(0851·쿨팁)') &&
    !alert1WithCh.includes('\n') && !/https?:\/\//i.test(alert1WithCh),
    'Alert ① with channel uses 이름(뒷4자리·채널명): ' + alert1WithCh
  );

  // Prospect Account B reaches blueprint -> sync_blueprint_lead
  const qrDraftPayload = {
    meta: { brand_name: 'QR 마스터', campaign_title: '햇부사 사과 가정용 5kg·선물세트' },
    partner_info: { channel_name: 'QR 마스터', owner_name: '최성민', phone: '01032590851', kakao_user_id: 'KAKAO_PROSPECT_QR' },
    tab1_basic_settings: { channel_name: 'QR 마스터', title_30chars: '햇부사 사과 가정용 5kg·선물세트' },
    tab1_landing: { admin_title: '햇부사 사과 가정용 5kg·선물세트' }
  };
  const bpSync1 = gas.callPost({
    action: 'sync_blueprint_lead',
    userToken: loginB1.userToken,
    clientDraftId: 'draft_s03_qr_01',
    channelName: 'QR 마스터',
    brandName: 'QR 마스터',
    campaignTitle: '햇부사 사과 가정용 5kg·선물세트',
    payload: qrDraftPayload
  });
  const slotAfterBp = gas.callGet({ action: 'get_daily_slot_status' });
  t.assert(
    bpSync1.ok === true && !!bpSync1.fileId && bpSync1.ledgerUpdated === true &&
    (gas.sheetData['파트너캠페인관제탑'] || []).length - 4 === 0 &&
    slotAfterBp.used === 0 && slotAfterBp.remaining === 3,
    'sync_blueprint_lead saves to Drive + 회원·리드원장 ONLY (0 queue rows, 0 daily free slot decrement)'
  );

  // Alert ②: 설계완료 + 0 duplicate on re-sync
  const alertBp = String((gas.webhookCalls[2] && gas.webhookCalls[2].payload && gas.webhookCalls[2].payload.text) || '');
  t.assert(
    gas.webhookCalls.length === 3 &&
    alertBp === '👀 [설계완료] 최성민(0851·QR마스터) · 햇부사 사과 가정용 5kg·선물세트' &&
    !alertBp.includes('\n') && !/https?:\/\//i.test(alertBp),
    'Alert ② [설계완료] exact pure 1-line format: ' + alertBp
  );
  const bpSyncDup = gas.callPost({
    action: 'sync_blueprint_lead',
    userToken: loginB1.userToken,
    clientDraftId: 'draft_s03_qr_01',
    channelName: 'QR 마스터',
    campaignTitle: '햇부사 사과 가정용 5kg·선물세트',
    payload: qrDraftPayload
  });
  t.assert(bpSyncDup.ok === true && bpSyncDup.deduplicated === true && gas.webhookCalls.length === 3, 'Blueprint re-open/re-sync sends 0 duplicate [설계완료] alerts');

  // Cross-device ledger isolation for same-name accounts
  const hubB = gas.callPost({ action: 'get_partner_campaigns', userToken: loginB1.userToken });
  const hubA = gas.callPost({ action: 'get_partner_campaigns', userToken: loginA.userToken });
  t.assert(
    hubB.ok && hubB.campaigns.length === 1 && hubB.campaigns[0].ownerPhoneDigits === '01032590851' &&
    hubA.ok && hubA.campaigns.length === 0,
    'Cross-device ledger lookup isolates same-name Account B (1 draft) from Account A (0 drafts)'
  );

  // ── [3] Submit (Free & Paid), Photo Merge, Status->세팅완료 Auto-Hide, Revision Unhide, Archive/Restore ──
  t.section('[3] Active Queue Top Exposure, All 6 GChat Alerts, 세팅완료 hideRows & Archive/Restore');

  // Free first setting submit -> Alert ③-a [세팅요청]
  const submitB = gas.callPost({
    action: 'submit_campaign',
    userToken: loginB1.userToken,
    clientDraftId: 'draft_s03_qr_01',
    channelName: 'QR 마스터',
    brandName: 'QR 마스터',
    campaignTitle: '햇부사 사과 가정용 5kg·선물세트',
    handoff_status: 'expert_pending',
    v10PlanTier: 'general',
    queueLane: 'welcome_daily_slot',
    payload: qrDraftPayload
  });
  t.assert(
    submitB.ok === true && !!submitB.fileId &&
    gas.sheetData['파트너캠페인관제탑'][4][0] === 'QR 마스터' &&
    gas.sheetData['파트너캠페인관제탑'][4][7] === '결제·세팅요청' &&
    !gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(5),
    'submit_campaign exposes QR 마스터 at top active row (row 5, unhidden, 결제·세팅요청)'
  );
  const alertFree = String((gas.webhookCalls[3] && gas.webhookCalls[3].payload && gas.webhookCalls[3].payload.text) || '');
  t.assert(
    gas.webhookCalls.length === 4 &&
    alertFree === '🚨 [세팅요청] 최성민(0851·QR마스터) · 햇부사 사과 가정용 5kg·선물세트 (무료첫세팅)',
    'Alert ③-a [세팅요청] exact pure 1-line format: ' + alertFree
  );

  // Duplicate clientDraftId -> 0 duplicate alert & 0 duplicate row
  const submitBDup = gas.callPost({
    action: 'submit_campaign',
    userToken: loginB1.userToken,
    clientDraftId: 'draft_s03_qr_01',
    channelName: 'QR 마스터',
    campaignTitle: '햇부사 사과 가정용 5kg·선물세트',
    handoff_status: 'expert_pending',
    payload: qrDraftPayload
  });
  t.assert(submitBDup.ok && submitBDup.idempotentReused === true && gas.webhookCalls.length === 4, 'Idempotent duplicate submit fires 0 duplicate alerts');

  // Paid fast-track submit -> Alert ③-b [유료의뢰]
  const cooltipPayload = {
    meta: { brand_name: '쿨팁', campaign_title: '2000년대 학원 추억 코미디' },
    partner_info: { channel_name: '쿨팁', owner_name: '최성민', phone: '01022850851', kakao_user_id: 'KAKAO_OP_COOLTIP' },
    tab1_basic_settings: { channel_name: '쿨팁', title_30chars: '2000년대 학원 추억 코미디' }
  };
  const submitA = gas.callPost({
    action: 'submit_campaign',
    userToken: loginA.userToken,
    clientDraftId: 'draft_s03_cooltip_01',
    channelName: '쿨팁',
    brandName: '쿨팁',
    campaignTitle: '2000년대 학원 추억 코미디',
    handoff_status: 'expert_pending',
    v10PlanTier: 'operator',
    queueLane: 'fast_track',
    payload: cooltipPayload
  });
  const alertPaid = String((gas.webhookCalls[4] && gas.webhookCalls[4].payload && gas.webhookCalls[4].payload.text) || '');
  t.assert(
    submitA.ok && gas.webhookCalls.length === 5 &&
    alertPaid === '👑 [유료의뢰] 최성민(0851·쿨팁) · 2000년대 학원 추억 코미디 (패스트트랙)',
    'Alert ③-b [유료의뢰] exact pure 1-line format: ' + alertPaid
  );

  // Photo merge upload -> Alert ④ [사진등록]
  const photoMergeB = gas.callPost({
    action: 'submit_campaign',
    userToken: loginB1.userToken,
    fileId: submitB.fileId,
    existingFileId: submitB.fileId,
    visualAssetUpdate: true,
    mergeVisualAssets: true,
    visualAssetCount: 2,
    channelName: 'QR 마스터',
    campaignTitle: '햇부사 사과 가정용 5kg·선물세트',
    payload: qrDraftPayload
  });
  const alertPhoto = String((gas.webhookCalls[5] && gas.webhookCalls[5].payload && gas.webhookCalls[5].payload.text) || '');
  t.assert(
    photoMergeB.ok && photoMergeB.visualMerged === true && gas.webhookCalls.length === 6 &&
    alertPhoto === '📸 [사진등록] 최성민(0851·QR마스터) · 햇부사 사과 가정용 5kg·선물세트 (사진 2장)',
    'Alert ④ [사진등록] exact pure 1-line format: ' + alertPhoto
  );

  // Mark Account B 세팅완료 via Backend_Proxy.gs -> auto hideRows + ledger synced + hub/mirror still readable
  const markDoneB = gas.callPost({
    action: 'update_campaign_status',
    fileId: submitB.fileId,
    settingStatus: '세팅완료'
  });
  const ledgerRowB = gas.sheetData['회원·리드원장'].find((r, i) => i > 0 && String(r[3]) === '01032590851');
  const hubBAfterDone = gas.callPost({ action: 'list_partner_campaigns', userToken: loginB1.userToken });
  const getBAfterDone = gas.callPost({ action: 'get_partner_campaign', userToken: loginB1.userToken, fileId: submitB.fileId });
  t.assert(
    markDoneB.ok === true && markDoneB.rowHidden === true &&
    gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(markDoneB.rowNum) &&
    ledgerRowB && ledgerRowB[7] === '세팅완료',
    'Backend_Proxy.gs 세팅완료 immediately triggers hideRows & syncs 회원·리드원장 stage="세팅완료"'
  );
  t.assert(
    hubBAfterDone.ok && hubBAfterDone.campaigns.some(c => c.fileId === submitB.fileId && c.settingStatus === '세팅완료') &&
    getBAfterDone.ok && getBAfterDone.campaign && getBAfterDone.campaign.meta.brand_name === 'QR 마스터',
    'Hidden 세팅완료 row remains 100% readable in Hub & Mirror View'
  );

  // Partner revision request -> unhides active queue row + Alert ⑤ [수정요청]
  const revB = gas.callPost({
    action: 'submit_partner_revision',
    userToken: loginB1.userToken,
    fileId: submitB.fileId,
    requestId: 'rev_s03_qr_01',
    patch: { landing: { admin_title: '햇부사 사과 가정용 5kg·선물세트' } },
    partnerRevisionMemo: '문구 조금만 더 부드럽게 부탁드려요'
  });
  const alertRev = String((gas.webhookCalls[6] && gas.webhookCalls[6].payload && gas.webhookCalls[6].payload.text) || '');
  t.assert(
    revB.ok === true && !gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(markDoneB.rowNum) &&
    gas.webhookCalls.length === 7 &&
    alertRev === '✏️ [수정요청] 최성민(0851·QR마스터) · 햇부사 사과 가정용 5kg·선물세트',
    'Alert ⑤ [수정요청] exact pure 1-line format & unhides active queue row: ' + alertRev
  );

  // Verify ALL 7 webhook payloads across all 6 templates have 0 newlines & 0 URLs
  const allClean1Line = gas.webhookCalls.every(wc => {
    const txt = String((wc.payload && wc.payload.text) || '');
    return txt.length > 0 && !txt.includes('\n') && !txt.includes('\r') && !/https?:\/\//i.test(txt);
  });
  t.assert(allClean1Line, 'All 6 alert templates strictly contain 0 newlines and 0 http/https URLs');

  // Magnifier onEdit -> 세팅완료 auto-hides + menu toggle works
  const cSheetObj = gas.ss.getSheetByName('파트너캠페인관제탑');
  cSheetObj.getRange(markDoneB.rowNum, 8).setValue('세팅완료');
  gas.sandbox.onMagnifierSheetEdit({ range: cSheetObj.getRange(markDoneB.rowNum, 8), value: '세팅완료' });
  t.assert(gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(markDoneB.rowNum), 'Magnifier onMagnifierSheetEdit auto-hides row on 세팅완료');
  const showAll = gas.sandbox.showAllControlTowerRowsMenu();
  t.assert(showAll.ok && !gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(markDoneB.rowNum), 'showAllControlTowerRowsMenu unhides completed rows');
  const activeOnly = gas.sandbox.showActiveWorkQueueOnlyMenu();
  t.assert(activeOnly.ok && gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(markDoneB.rowNum), 'showActiveWorkQueueOnlyMenu hides completed rows while preserving active work');

  // Bidirectional plan sync from 회원·리드원장 -> verifyUserAndQuota (PRO upgrade gives headroom for history restore test)
  const ledgerSheetObj = gas.ss.getSheetByName('회원·리드원장');
  const bLedgerRowIdx = gas.sheetData['회원·리드원장'].findIndex((r, idx) => idx > 0 && String(r[3]) === '01032590851') + 1;
  ledgerSheetObj.getRange(bLedgerRowIdx, 7).setValue('PRO');
  const loginBUpgraded = gas.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_QR_MASTER' });
  t.assert(loginBUpgraded.ok && loginBUpgraded.tier === 'Pro', 'Bidirectional plan sync: editing 회원·리드원장 to PRO immediately applies on verifyUserAndQuota');

  // History archive & restore compatibility (캠페인접수이력)
  gas.sandbox.showAllControlTowerRowsMenu();
  const rowIdxBForArchive = gas.sheetData['파트너캠페인관제탑'].findIndex((r, idx) => idx >= 4 && String(r[12] || '').includes(submitB.fileId)) + 1;
  const archiveRes = gas.sandbox.archiveControlTowerRowToHistory(cSheetObj, rowIdxBForArchive);
  const histRowsAfterArchive = (gas.sheetData['캠페인접수이력'] || []).slice(1).filter(r => r && r.some(Boolean));
  t.assert(
    archiveRes && archiveRes.ok === true && histRowsAfterArchive.length >= 1,
    'archiveControlTowerRowToHistory moves completed campaign into 캠페인접수이력 cleanly'
  );
  // Partner revision on an archived campaign restores it back to active queue!
  const revArchived = gas.callPost({
    action: 'submit_partner_revision',
    userToken: loginBUpgraded.userToken,
    fileId: submitB.fileId,
    requestId: 'rev_s03_restore_02',
    patch: { landing: { admin_title: '햇부사 사과 가정용 5kg·선물세트' } },
    partnerRevisionMemo: '이력에서 활성 대기열 복귀 검증'
  });
  const activeRowsAfterRestore = (gas.sheetData['파트너캠페인관제탑'] || []).slice(4).filter(r => r && String(r[12] || '').includes(submitB.fileId));
  t.assert(
    revArchived.ok === true && revArchived.restoredFromHistory === true && activeRowsAfterRestore.length >= 1,
    'Partner revision on archived 캠페인접수이력 campaign restores row back to active 파트너캠페인관제탑 queue'
  );

  t.finish();
}

run().catch(err => {
  console.error('SUITE 03 FATAL:', err);
  process.exit(1);
});
