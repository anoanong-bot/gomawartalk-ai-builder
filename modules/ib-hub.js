'use strict';
/* ============================================================================
 * modules/ib-hub.js (v10.6.0) — Welcome Concierge, Campaign Hub, Account Isolation, Newest-First Sort & Clone
 * Classic script module (file:// compatible, shared global lexical scope).
 * ============================================================================ */
if (typeof window !== 'undefined') {
  window.__IB_MODULES = window.__IB_MODULES || { version: '10.6.0', loaded: [] };
  window.__IB_MODULES.loaded.push('ib-hub');
}
/* ═══════════════ V6.0 파트너 내 캠페인 함 & 셀프 수정 에디터 ═══════════════ */
const PartnerEditHelper = (Engine && Engine.PartnerEdit) || window.GomawarPartnerEdit || null;

function buildPartnerAuthBody(extra) {
  return Object.assign({
    userToken: ST.userToken || ST.partnerToken || '',
    kakao_user_id: (ST.user && ST.user.kakao_user_id) || (ST.partnerInfo && ST.partnerInfo.kakao_user_id) || '',
    name: (ST.user && ST.user.name) || (ST.partnerInfo && ST.partnerInfo.ownerName) || '',
    phone: (ST.user && ST.user.phone) || (ST.partnerInfo && ST.partnerInfo.phone) || '',
    adminBypass: !!ST.isAdminBypass
  }, extra || {});
}

function resolveKnownPartnerChannelName() {
  const candidates = [
    ST.user && ST.user.channelName,
    ST.partnerInfo && ST.partnerInfo.businessName,
    ST.quota && ST.quota.channelName
  ];
  if (ST.hub && Array.isArray(ST.hub.campaigns)) {
    for (let i = 0; i < ST.hub.campaigns.length; i++) {
      const c = ST.hub.campaigns[i];
      if (c && String(c.channelName || '').trim()) {
        candidates.push(c.channelName);
        break;
      }
    }
  }
  for (let i = 0; i < candidates.length; i++) {
    const raw = String(candidates[i] || '').trim();
    if (!raw) continue;
    if (/(?:\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8|\uD30C\uD2B8\uB108\uB2D8)\s*$/.test(raw)) continue;
    return raw;
  }
  return '';
}

async function resolvePostLoginCampaignRoute() {
  const proxyUrl = getProxyUrl();
  if (!proxyUrl || !Toss || typeof Toss.listPartnerCampaigns !== 'function' || (ST.isAdminBypass && !ST.userToken)) {
    if ($('#consult-app')) $('#consult-app').hidden = false;
    resetConsultFlow();
    syncHeaderBadge();
    syncFloatingWidgetVisibility();
    hideKakaoAuthOverlay();
    return { route: 'interview', campaignsCount: 0 };
  }
  const listCtrl = createAuthTimeoutController(AUTH_REQUEST_TIMEOUT_MS);
  try {
    const res = await Toss.listPartnerCampaigns(proxyUrl, buildPartnerAuthBody({ all: true, offset: 0, limit: 500, month: '' }), {
      timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
      signal: listCtrl.signal
    });
    listCtrl.cleanup();
    if (res && res.ok && Array.isArray(res.campaigns)) {
      ST.hub.campaigns = res.campaigns;
      ST.hub.total = Number(res.total) || res.campaigns.length;
      ST.hub.filteredTotal = Number(res.filteredTotal) || res.campaigns.length;
      ST.hub.offset = res.campaigns.length;
      ST.hub.hasMore = false;
      ST.hub.month = '';
      ST.hub.expandedIds = {};
      ST.hub.pastExpanded = false;
      ST.hub.availableMonths = Array.isArray(res.availableMonths) ? res.availableMonths : [];
      ST.hub.loadedOnce = true;
      if (res.quota) {
        ST.quota = Object.assign({}, ST.quota, res.quota, { tier: normalizeTier(res.quota.tier) });
        renderQuotaBadge();
      }
      if (!ST.user.channelName) {
        const firstCh = res.campaigns.find(c => c && String(c.channelName || '').trim());
        if (firstCh) ST.user.channelName = String(firstCh.channelName).trim();
      }
      if (res.campaigns.length > 0 && ST.stage !== 'self-edit') {
        if ($('#consult-app')) $('#consult-app').hidden = false;
        renderCampaignHub();
        goStage('hub');
        syncHeaderBadge();
        syncFloatingWidgetVisibility();
        hideKakaoAuthOverlay();
        return { route: 'hub', campaignsCount: res.campaigns.length };
      }
    }
  } catch (e) {
    listCtrl.cleanup();
  }
  if ($('#consult-app')) $('#consult-app').hidden = false;
  resetConsultFlow();
  syncHeaderBadge();
  syncFloatingWidgetVisibility();
  hideKakaoAuthOverlay();
  return { route: 'interview', campaignsCount: 0 };
}

async function maybeAutoOpenCampaignHubAfterLogin() {
  const routed = await resolvePostLoginCampaignRoute();
  return !!(routed && routed.route === 'hub');
}

async function fetchPartnerCampaignHub(opts) {
  const o = opts || {};
  const proxyUrl = getProxyUrl();
  ST.hub.loading = true;
  if ($('#hub-card-list') && !ST.hub.campaigns.length) {
    $('#hub-card-list').innerHTML = '<div class="hub-empty">캠페인 목록을 불러오는 중입니다.</div>';
  }
  const hubCtrl = createAuthTimeoutController(AUTH_REQUEST_TIMEOUT_MS);
  try {
    if (!proxyUrl || !Toss || typeof Toss.listPartnerCampaigns !== 'function') {
      hubCtrl.cleanup();
      ST.hub.loading = false;
      renderCampaignHub();
      return { ok: false, error: 'NO_PROXY' };
    }
    const res = await Toss.listPartnerCampaigns(proxyUrl, buildPartnerAuthBody({
      all: true,
      offset: 0,
      limit: 500,
      month: ''
    }), {
      timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
      signal: hubCtrl.signal
    });
    hubCtrl.cleanup();
    ST.hub.loading = false;
    if (!res || !res.ok) {
      if (isExplicitAuthInvalidResponse(res)) {
        handleAuthInvalidRevocation();
        return res || { ok: false, authInvalid: true };
      }
      const fallbackLocal = (typeof mergeLocalDraftsIntoHubCampaigns === 'function')
        ? mergeLocalDraftsIntoHubCampaigns(ST.hub.campaigns || [])
        : (ST.hub.campaigns || []);
      if (fallbackLocal.length > 0) {
        ST.hub.campaigns = fallbackLocal;
        renderCampaignHub();
        return res || { ok: false, localFallback: true };
      }
      if ($('#hub-card-list')) {
        $('#hub-card-list').innerHTML = '<div class="hub-empty">캠페인 목록을 불러오지 못했습니다.<br>' + esc((res && res.error) || '잠시 후 다시 시도해 주세요.') + '</div>';
      }
      return res || { ok: false };
    }
    const items = Array.isArray(res.campaigns) ? res.campaigns : [];
    const mergedItems = (typeof mergeLocalDraftsIntoHubCampaigns === 'function')
      ? mergeLocalDraftsIntoHubCampaigns(items)
      : items;
    ST.hub.campaigns = mergedItems;
    ST.hub.total = Math.max(Number(res.total) || 0, mergedItems.length);
    ST.hub.filteredTotal = Math.max(Number(res.filteredTotal) || 0, mergedItems.length);
    ST.hub.offset = mergedItems.length;
    ST.hub.hasMore = false;
    ST.hub.expandedIds = {};
    ST.hub.pastExpanded = false;
    ST.hub.availableMonths = Array.isArray(res.availableMonths) ? res.availableMonths : [];
    ST.hub.loadedOnce = true;
    applyServerAuthAndQuotaSync(res, mergedItems);
    renderCampaignHub();
    if (ST.stage === 'welcome') renderWelcomeConcierge();
    return res;
  } catch (err) {
    hubCtrl.cleanup();
    ST.hub.loading = false;
    const hubErrMsg = isRetryableAuthNetworkError(err)
      ? '서버 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.'
      : ('통신 오류로 캠페인 목록을 불러오지 못했습니다.<br>(' + esc(err && err.message ? err.message : err) + ')');
    if ($('#hub-card-list')) {
      $('#hub-card-list').innerHTML = '<div class="hub-empty">' + hubErrMsg + '</div>';
    }
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function formatKstDateYmdDots(tsMs) {
  const ms = Number(tsMs);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms + 9 * 3600 * 1000);
  const yyyy = String(d.getUTCFullYear());
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return yyyy + '.' + mm + '.' + dd;
}

function parseHubTimestampMs(raw) {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number') return (Number.isFinite(raw) && raw > 0) ? raw : 0;
  if (raw instanceof Date) {
    const t = raw.getTime();
    return (Number.isFinite(t) && t > 0) ? t : 0;
  }
  const s = String(raw).trim();
  if (!s) return 0;
  if (/^\d{10,15}$/.test(s)) {
    const n = Number(s);
    return (Number.isFinite(n) && n > 0) ? n : 0;
  }
  if (PartnerEditHelper && typeof PartnerEditHelper.parseKstTimestampMs === 'function') {
    const p = PartnerEditHelper.parseKstTimestampMs(s);
    if (Number.isFinite(p) && p > 0) return p;
  }
  const isoTry = new Date(s).getTime();
  if (Number.isFinite(isoTry) && isoTry > 0) return isoTry;
  const m = s.match(/^(\d{4})[-\/\.]\s*(\d{1,2})[-\/\.]\s*(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (m) {
    const utcMs = Date.UTC(
      parseInt(m[1], 10),
      parseInt(m[2], 10) - 1,
      parseInt(m[3], 10),
      m[4] ? parseInt(m[4], 10) : 0,
      m[5] ? parseInt(m[5], 10) : 0,
      m[6] ? parseInt(m[6], 10) : 0
    ) - (9 * 3600 * 1000);
    return (Number.isFinite(utcMs) && utcMs > 0) ? utcMs : 0;
  }
  return 0;
}

function resolveHubItemSortTsMs(item) {
  if (!item || typeof item !== 'object') return 0;
  const cands = [
    parseHubTimestampMs(item.sortTsMs),
    parseHubTimestampMs(item.updatedAtMs),
    parseHubTimestampMs(item.updatedAt),
    parseHubTimestampMs(item.cloudSavedAt),
    parseHubTimestampMs(item.createdAtMs),
    parseHubTimestampMs(item.createdAt),
    parseHubTimestampMs(item.originalCreatedAt),
    parseHubTimestampMs(item.completedAtMs),
    parseHubTimestampMs(item.completedAt)
  ];
  let best = 0;
  for (let i = 0; i < cands.length; i++) {
    if (cands[i] > best) best = cands[i];
  }
  return best;
}

function formatHubDateDots(raw) {
  if (raw === null || raw === undefined || raw === '') return '';
  if (typeof raw === 'number') return formatKstDateYmdDots(raw);
  const s = String(raw).trim();
  if (!s) return '';
  if (/^\d{10,15}$/.test(s)) return formatKstDateYmdDots(Number(s));
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const ms = new Date(s).getTime();
    if (Number.isFinite(ms) && ms > 0) return formatKstDateYmdDots(ms);
  }
  const m = s.match(/^(\d{4})[-\/\.]\s*(\d{1,2})[-\/\.]\s*(\d{1,2})/);
  if (m) {
    const mm = String(m[2]).padStart(2, '0');
    const dd = String(m[3]).padStart(2, '0');
    return m[1] + '.' + mm + '.' + dd;
  }
  return s.slice(0, 10);
}

function partitionPartnerHubCampaigns(campaigns, nowMsOpt) {
  if (PartnerEditHelper && typeof PartnerEditHelper.partitionHubCampaigns === 'function') {
    return PartnerEditHelper.partitionHubCampaigns(campaigns, nowMsOpt);
  }
  const list = Array.isArray(campaigns) ? campaigns : [];
  const nowMs = (typeof nowMsOpt === 'number' && Number.isFinite(nowMsOpt) && nowMsOpt > 0) ? nowMsOpt : Date.now();
  const limitMs = 30 * 24 * 60 * 60 * 1000;
  const recent = [];
  const past = [];
  list.forEach(c => {
    if (!c) return;
    const isDone = (String(c.settingStatus || '').trim() === '세팅완료' || String(c.displayStatus || '').trim() === '세팅완료');
    if (!isDone) {
      recent.push(c);
      return;
    }
    const parseTs = v => {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
      if (PartnerEditHelper && typeof PartnerEditHelper.parseKstTimestampMs === 'function') return PartnerEditHelper.parseKstTimestampMs(v);
      const t = new Date(String(v || '')).getTime();
      return Number.isFinite(t) ? t : 0;
    };
    const refMs = parseTs(c.completedAtMs) || parseTs(c.completedAt) || parseTs(c.cloudSavedAt) || parseTs(c.updatedAt) || parseTs(c.createdAt) || parseTs(c.originalCreatedAt);
    if (refMs > 0 && (nowMs - refMs) > limitMs) {
      past.push(c);
    } else {
      recent.push(c);
    }
  });
  return { recent, past };
}

function formatHubRowStatusLine(c, policyOpt) {
  const item = c || {};
  const handoffSt = String(item.handoff_status || (item.meta && item.meta.handoff_status) || '').trim();
  const settingStatus = String(item.settingStatus || '').trim();
  if (handoffSt === 'blueprint_pending' || settingStatus === '전략설계완료') {
    return '🎯 전략 설계 완료 · 무료 세팅 신청 대기';
  }
  if (handoffSt === 'expert_pending' || settingStatus === '전문가세팅중') {
    return '🛠️ 전문가 세팅 중 · 완료 알림톡 발송 예정';
  }
  const policy = policyOpt || item.revisionPolicy || (PartnerEditHelper ? PartnerEditHelper.evaluateRevisionPolicy(item) : null) || {};
  const displayStatus = String(item.displayStatus || '').trim();
  const isCompleted = !!(settingStatus === '세팅완료' || displayStatus === '세팅완료' || policy.isCompleted);
  const isPostSettingRequest = !!(isCompleted || policy.isPostSettingRequest || item.isPostSettingRequest || item.settingConfirmed === true);

  if (isCompleted) {
    return '세팅 완료 · 수정 시 1회 차감';
  }
  if (isPostSettingRequest) {
    if (settingStatus === '수정요청') {
      return '세팅후 수정 요청됨 · 수정 시 1회 차감';
    }
    return '세팅 요청됨 · 수정 시 1회 차감';
  }

  const freeRem = (typeof policy.freeDraftEditsRemaining === 'number')
    ? Math.max(0, policy.freeDraftEditsRemaining)
    : Math.max(0, 3 - (parseInt(item.draftEditCount, 10) || 0));
  const prefix = (settingStatus === '시안수정요청') ? '시안 수정 요청됨' : '시안 검토중';
  if (freeRem > 0) {
    return prefix + ' · 무료 수정 ' + freeRem + '회 남음';
  }
  return prefix + ' · 무료 3회 소진 · 수정 시 1회 차감';
}

function buildHubAccordionRowHtml(c, isProTeam) {
  const fid = String(c.fileId || '');
  const isOpen = !!(ST.hub.expandedIds && ST.hub.expandedIds[fid]);
  const policy = c.revisionPolicy || (PartnerEditHelper ? PartnerEditHelper.evaluateRevisionPolicy(c) : null);
  const statusLine = formatHubRowStatusLine(c, policy);
  const isBlueprintPending = String(c.handoff_status || (c.meta && c.meta.handoff_status) || '').trim() === 'blueprint_pending' || String(c.settingStatus || '').trim() === '전략설계완료';
  const sortTsMs = resolveHubItemSortTsMs(c) || Date.now();
  const createdDot = formatHubDateDots(c.originalCreatedAt || c.createdAt || c.createdAtMs || c.updatedAt || c.updatedAtMs || sortTsMs) || formatKstDateYmdDots(sortTsMs);
  const updatedDot = formatHubDateDots(c.cloudSavedAt || c.updatedAt || c.updatedAtMs || c.createdAt || c.createdAtMs || sortTsMs) || createdDot;
  const completedDot = formatHubDateDots(c.completedAt || c.completedAtMs || '');
  const datePrefix = isBlueprintPending ? '설계 ' : '접수 ';
  const primaryDateLabel = createdDot ? (datePrefix + createdDot) : '';
  const metaParts = [];
  if (primaryDateLabel) metaParts.push(primaryDateLabel);
  if (updatedDot && updatedDot !== createdDot) metaParts.push('최근반영 ' + updatedDot);
  else if (c.cloudSavedAt && updatedDot) metaParts.push('최근반영 ' + updatedDot);
  if (completedDot) metaParts.push('완료 ' + completedDot);
  const consistentActors = (PartnerEditHelper && typeof PartnerEditHelper.resolveConsistentActorRoles === 'function')
    ? PartnerEditHelper.resolveConsistentActorRoles(c)
    : { createdBy: c.createdBy, lastModifiedBy: c.lastModifiedBy, confirmedBy: c.confirmedBy };
  const authorName = String((consistentActors.createdBy && consistentActors.createdBy.actorName) || c.authorName || '').trim();
  const authorRole = String((consistentActors.createdBy && consistentActors.createdBy.actorRole) || c.authorRole || '').replace(/[^\uAC00-\uD7A3a-zA-Z0-9\s]/g, '').trim();
  if (isProTeam && authorName) {
    metaParts.push('작성자 ' + (authorRole ? (authorRole + ' ') : '') + authorName);
  }
  const modName = String((consistentActors.lastModifiedBy && consistentActors.lastModifiedBy.actorName) || '').trim();
  const modRole = String((consistentActors.lastModifiedBy && consistentActors.lastModifiedBy.actorRole) || '').trim();
  if (isProTeam && modName) {
    metaParts.push('최근 수정 ' + (modRole ? (modRole + ' ') : '') + modName);
  }
  const confName = String((consistentActors.confirmedBy && consistentActors.confirmedBy.actorName) || '').trim();
  const confRole = String((consistentActors.confirmedBy && consistentActors.confirmedBy.actorRole) || '').trim();
  if (isProTeam && confName) {
    metaParts.push('확정 ' + (confRole ? (confRole + ' ') : '') + confName);
  }

  const isExpertPending = !isBlueprintPending && (String(c.handoff_status || (c.meta && c.meta.handoff_status) || '').trim() === 'expert_pending' || String(c.settingStatus || '').trim() === '전문가세팅중');
  const isSettingRequested = !isBlueprintPending && String(c.settingStatus || '').trim() === '결제·세팅요청';
  const visualCount = Math.max(0, Number(c.visualAssetCount || (c.meta && c.meta.visual_asset_count) || 0) || 0);
  const showVisualManageBtn = !isBlueprintPending && !!fid && (isExpertPending || isSettingRequested);
  const visualBtnPrefix = isExpertPending ? '📸 ' : '';
  const manageVisualBtnHtml = showVisualManageBtn
    ? ('<button type="button" class="btn-hub-manage-visuals" data-hub-manage-visuals="' + esc(fid) + '">' + visualBtnPrefix + (visualCount > 0 ? ('로고·사진 변경 (' + visualCount + ')') : '로고·사진 등록') + '</button>')
    : '';

  return '<article class="hub-row' + (isOpen ? ' is-open' : '') + (isExpertPending ? ' is-expert-pending' : '') + (isBlueprintPending ? ' is-blueprint-pending' : '') + '" data-hub-file="' + esc(fid) + '" data-sort-ts="' + esc(String(sortTsMs)) + '" data-handoff-status="' + esc(isBlueprintPending ? 'blueprint_pending' : (isExpertPending ? 'expert_pending' : (c.handoff_status || ''))) + '">' +
    '<button type="button" class="hub-row-trigger" data-hub-toggle="' + esc(fid) + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '">' +
      '<div class="hub-row-main">' +
        '<div class="hub-row-title">' + esc(c.title || c.channelName || '캠페인') + '</div>' +
        '<div class="hub-row-status">' + esc(statusLine) + (primaryDateLabel ? (' · <span class="hub-row-date">' + esc(primaryDateLabel) + '</span>') : '') + '</div>' +
      '</div>' +
      '<span class="hub-row-chev" aria-hidden="true">' +
        '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '</span>' +
    '</button>' +
    '<div class="hub-row-detail" data-hub-detail="' + esc(fid) + '"' + (isOpen ? '' : ' hidden') + '>' +
      '<div class="hub-row-meta">' + esc(metaParts.join(' · ') || '접수 정보 없음') + '</div>' +
      '<div class="hub-row-actions">' +
        (isBlueprintPending
          ? '<button type="button" class="hub-btn-resume-bp" data-hub-resume-blueprint="' + esc(fid) + '">설계도 열기 · 무료 세팅 신청 →</button>'
          : (isExpertPending
              ? '<span class="hub-pending-pill">🛠️ 전문가 세팅 중</span>'
              : '<button type="button" class="hub-btn-edit" data-hub-edit="' + esc(fid) + '">수정하기</button>')) +
        manageVisualBtnHtml +
        (isBlueprintPending ? '' : '<button type="button" class="hub-btn-clone" data-hub-clone="' + esc(fid) + '">복사해 새로 만들기</button>') +
      '</div>' +
    '</div>' +
  '</article>';
}

function toggleHubRowAccordion(fileId) {
  const fid = String(fileId || '').trim();
  if (!fid) return false;
  if (!ST.hub.expandedIds) ST.hub.expandedIds = {};
  const nextOpen = !ST.hub.expandedIds[fid];
  ST.hub.expandedIds[fid] = nextOpen;
  renderCampaignHub();
  return nextOpen;
}

function toggleHubPastCampaigns(nowMsOpt) {
  ST.hub.pastExpanded = !ST.hub.pastExpanded;
  renderCampaignHub(nowMsOpt !== undefined ? nowMsOpt : (ST.hub.lastRenderNowMs || undefined));
  return ST.hub.pastExpanded;
}

/* ═══════════════ V6.7 환영 채팅 컨시어지 · 백그라운드 권한 동기화 · 원탭 계정 전환 ═══════════════ */
function resolvePartnerDisplayNameForWelcome() {
  const p = ST.partnerInfo || {};
  const u = ST.user || {};
  const name = sanitizeCorruptedNicknameText(p.ownerName || p.kakaoNickname || u.kakaoNickname || u.name || '');
  return name || '파트너';
}

function formatLoggedInAccountLabel() {
  const partnerName = resolvePartnerDisplayNameForWelcome();
  const channelName = String((ST.user && ST.user.channelName) || (ST.partnerInfo && ST.partnerInfo.businessName) || '').trim();
  if (channelName && channelName !== partnerName) {
    return partnerName + '(' + channelName + ') 계정으로 로그인됨';
  }
  return partnerName + ' 계정으로 로그인됨';
}

function syncAccountSwitchFooters() {
  const label = formatLoggedInAccountLabel();
  const wcLabel = $('#wc-account-label');
  if (wcLabel) wcLabel.textContent = label;
  const hubLabel = $('#hub-account-label');
  if (hubLabel) hubLabel.textContent = label;
}

function isUnconfirmedDraftCampaign(c) {
  if (!c || typeof c !== 'object') return false;
  if (c.settingConfirmed === true) return false;
  const st = String(c.settingStatus || '').trim();
  const ds = String(c.displayStatus || '').trim();
  if (st === '세팅완료' || ds === '세팅완료') return false;
  if (c.isPostSettingRequest === true) return false;
  return true;
}

function resolveHubQuotaCounts(quotaOpt) {
  const q = (quotaOpt && typeof quotaOpt === 'object') ? quotaOpt : ST.quota;
  if (!q || typeof q !== 'object') return null;
  const tier = normalizeTier(q.tier || q.plan || q.planLabel || (ST.partnerInfo && ST.partnerInfo.tier) || '');
  const isUnlimited = !!(q.isUnlimited === true || q.isOperator === true || tier === 'OPERATOR');
  const rawUsed = (q.used !== undefined && q.used !== null)
    ? q.used
    : ((q.monthlyUsed !== undefined && q.monthlyUsed !== null) ? q.monthlyUsed : (q.personalUsed || 0));
  const used = Math.max(0, Math.floor(Number(rawUsed) || 0));
  if (isUnlimited) {
    return { tier: 'OPERATOR', isUnlimited: true, used, limit: 9999, remaining: 9999 };
  }
  const defaultLimit = (tier === 'Pro') ? 10 : 2;
  const rawLimit = Number(q.limit);
  const limit = (Number.isFinite(rawLimit) && rawLimit > 0) ? Math.floor(rawLimit) : defaultLimit;
  let remaining;
  if (typeof q.remaining === 'number' && Number.isFinite(q.remaining)) {
    remaining = Math.max(0, Math.floor(q.remaining));
  } else if (q.remaining !== undefined && q.remaining !== null && q.remaining !== '' && Number.isFinite(Number(q.remaining))) {
    remaining = Math.max(0, Math.floor(Number(q.remaining)));
  } else if (typeof q.used === 'number' && Number.isFinite(q.used)) {
    remaining = Math.max(0, limit - Math.floor(q.used));
  } else {
    remaining = limit;
  }
  return { tier, isUnlimited: false, used, limit, remaining };
}

function syncHubMetaBar() {
  const metaBar = $('#hub-meta-bar');
  const teamPill = $('#hub-team-pill');
  const quotaPill = $('#hub-quota-pill');
  const v10TierPill = $('#hub-v10-tier-pill');
  const qCounts = resolveHubQuotaCounts(ST.quota);
  const isOperator = !!(qCounts && qCounts.isUnlimited) || isUnlimitedOperatorQuota(ST.quota);
  const tier = isOperator ? 'OPERATOR' : normalizeTier((ST.quota && ST.quota.tier) || (ST.partnerInfo && ST.partnerInfo.tier) || '');
  const channelName = String((ST.user && ST.user.channelName) || (ST.partnerInfo && ST.partnerInfo.businessName) || '').trim();
  const isProTeam = (tier === 'Pro') && !!channelName;
  const isStarterChannel = (tier === 'Starter') && !!channelName;

  if (teamPill) {
    if (isOperator) {
      teamPill.textContent = channelName ? ('운영자 · ' + channelName) : '운영자';
      teamPill.hidden = false;
    } else if (isProTeam) {
      teamPill.textContent = 'PRO 팀 공유 · ' + channelName;
      teamPill.hidden = false;
    } else if (isStarterChannel) {
      teamPill.textContent = 'Starter · ' + channelName;
      teamPill.hidden = false;
    } else {
      teamPill.hidden = true;
    }
  }

  if (quotaPill) {
    if (isOperator) {
      const usedCount = qCounts ? qCounts.used : 0;
      quotaPill.textContent = usedCount > 0 ? (usedCount + '회 사용 (무제한)') : '운영자 · 무제한';
      if (quotaPill.classList) quotaPill.classList.remove('is-exhausted');
      quotaPill.hidden = false;
    } else if (qCounts) {
      if (qCounts.remaining > 0) {
        quotaPill.textContent = '이번 달 남은 횟수 ' + qCounts.remaining + ' / ' + qCounts.limit + '회';
        if (quotaPill.classList) quotaPill.classList.remove('is-exhausted');
      } else {
        quotaPill.textContent = '이번 달 횟수 소진 (0 / ' + qCounts.limit + '회)';
        if (quotaPill.classList) quotaPill.classList.add('is-exhausted');
      }
      quotaPill.hidden = false;
    } else {
      quotaPill.textContent = '';
      if (quotaPill.classList) quotaPill.classList.remove('is-exhausted');
      quotaPill.hidden = true;
    }
  }

  if (v10TierPill) {
    const v10Tier = (typeof resolveCurrentV10PlanTier === 'function')
      ? resolveCurrentV10PlanTier()
      : (isOperator ? 'operator' : (tier === 'Pro' ? 'membership_monthly' : 'general'));
    const label = v10Tier === 'operator'
      ? '🛡️ 운영자 · 무제한'
      : (v10Tier === 'membership_annual'
        ? '👑 고마워톡 멤버십 (연간)'
        : (v10Tier === 'membership_monthly' ? '👑 고마워톡 멤버십' : '일반 회원 (월 0원)'));
    v10TierPill.textContent = label;
    v10TierPill.setAttribute('data-v10-tier', v10Tier);
    if (v10TierPill.classList) {
      v10TierPill.classList.toggle('is-operator', v10Tier === 'operator');
      v10TierPill.classList.toggle('is-membership', v10Tier === 'membership_monthly' || v10Tier === 'membership_annual');
    }
    v10TierPill.hidden = false;
  }

  if (metaBar) {
    const teamHidden = !teamPill || !!teamPill.hidden;
    const quotaHidden = !quotaPill || !!quotaPill.hidden;
    const v10Hidden = !v10TierPill || !!v10TierPill.hidden;
    metaBar.hidden = (teamHidden && quotaHidden && v10Hidden);
  }
  return qCounts;
}

function getWelcomeConciergeSummary() {
  const list = Array.isArray(ST.hub.campaigns) ? ST.hub.campaigns : [];
  const pendingDrafts = list.filter(isUnconfirmedDraftCampaign);
  const latestDraft = pendingDrafts.length > 0 ? pendingDrafts[0] : null;
  const qCounts = resolveHubQuotaCounts(ST.quota);
  const isUnlimited = !!(qCounts && qCounts.isUnlimited) || isUnlimitedOperatorQuota(ST.quota);
  const tier = isUnlimited ? 'OPERATOR' : (qCounts ? qCounts.tier : normalizeTier((ST.quota && ST.quota.tier) || (ST.partnerInfo && ST.partnerInfo.tier) || ''));
  const remaining = qCounts ? qCounts.remaining : null;
  const limit = qCounts ? qCounts.limit : (tier === 'Pro' ? 10 : 2);
  return {
    loaded: !!ST.hub.loadedOnce,
    totalCount: list.length,
    pendingCount: pendingDrafts.length,
    latestDraft: latestDraft,
    tier: tier,
    isUnlimited: isUnlimited,
    remaining: remaining,
    limit: limit
  };
}

function renderWelcomeConcierge() {
  const datePillEl = $('#wc-date-pill');
  const avatarEl = $('#wc-bot-avatar');
  const timeEl = $('#wc-chat-time');
  const greetEl = $('#wc-greeting-text');
  const subEl = $('#wc-status-sub');
  const hubSubEl = $('#wc-hub-sub');
  const resumeBtn = $('#btn-wc-resume-draft');
  const resumeSubEl = $('#wc-resume-sub');

  if (datePillEl && typeof formatKoreanDateCapsule === 'function') {
    datePillEl.textContent = formatKoreanDateCapsule();
  }
  if (avatarEl && typeof getManagerAvatarSvg === 'function') {
    avatarEl.innerHTML = getManagerAvatarSvg(36);
  }
  if (timeEl && typeof formatKoreanTimeNow === 'function') {
    timeEl.textContent = formatKoreanTimeNow();
  }

  const partnerName = resolvePartnerDisplayNameForWelcome();
  if (greetEl) {
    greetEl.textContent = '안녕하세요, ' + partnerName + '님!\n오늘 어떤 작업부터 도와드릴까요?';
  }

  const summary = getWelcomeConciergeSummary();
  if (subEl) {
    const parts = [];
    if (summary.loaded && summary.pendingCount > 0) {
      parts.push('현재 검토 중인 시안이 ' + summary.pendingCount + '건 있어요.');
    }
    if (summary.loaded && !summary.isUnlimited && (summary.tier === 'Starter' || summary.tier === 'Pro') && summary.remaining !== null) {
      if (summary.remaining > 0) {
        parts.push('이번 달 잔여 이용횟수 ' + summary.remaining + '회');
      } else {
        parts.push('이번 달 횟수 소진 (0 / ' + summary.limit + '회)');
      }
    }
    if (parts.length > 0) {
      subEl.textContent = parts.join(' · ');
      subEl.hidden = false;
    } else {
      subEl.textContent = '';
      subEl.hidden = true;
    }
  }

  if (hubSubEl) {
    if (!summary.loaded) {
      hubSubEl.textContent = '최근 제작한 시안 확인 및 수정';
    } else if (summary.totalCount === 0) {
      hubSubEl.textContent = '아직 제작된 캠페인이 없습니다 · 캠페인 함 보기';
    } else {
      hubSubEl.textContent = '진행 중 ' + summary.pendingCount + '건 · 시안 확인 및 수정';
    }
  }

  if (resumeBtn) {
    if (summary.loaded && summary.latestDraft && summary.latestDraft.fileId) {
      const draftTitle = String(summary.latestDraft.title || summary.latestDraft.channelName || '최근 캠페인').trim();
      resumeBtn.dataset.fileId = String(summary.latestDraft.fileId);
      if (resumeSubEl) {
        resumeSubEl.textContent = draftTitle + ' 이어서 검토하기';
      }
      resumeBtn.hidden = false;
    } else {
      resumeBtn.dataset.fileId = '';
      resumeBtn.hidden = true;
    }
  }

  syncAccountSwitchFooters();
  return summary;
}

function openWelcomeConciergeStage() {
  if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
  if ($('#consult-app')) $('#consult-app').hidden = false;
  renderWelcomeConcierge();
  goStage('welcome');
  if ($('#mobile-shell')) $('#mobile-shell').classList.add('is-welcome-stage');
  if ($('#btn-header-back')) {
    $('#btn-header-back').hidden = false;
    $('#btn-header-back').classList.add('is-placeholder');
  }
  syncHeaderBadge();
  syncFloatingWidgetVisibility();
  return { route: 'welcome' };
}

function isExplicitAuthInvalidResponse(res) {
  if (!res || typeof res !== 'object') return false;
  if (res.authInvalid === true || res.unauthorized === true || res.tokenExpired === true || res.status === 401) return true;
  const code = String(res.errorCode || res.code || '').trim().toUpperCase();
  return (code === 'AUTH_INVALID' || code === 'UNAUTHORIZED' || code === 'TOKEN_EXPIRED' || code === 'INVALID_TOKEN' || code === 'FORBIDDEN_AUTH');
}

function handleAuthInvalidRevocation() {
  clearCachedKakaoAndLocalAuthSessions();
  returnToAuthGate();
  showAuthMessage('로그인 정보가 만료되었거나 권한이 변경되었습니다. 카카오로 다시 로그인해 주세요.', true);
}

function applyServerAuthAndQuotaSync(res, campaignsOpt) {
  if (!res || typeof res !== 'object') return false;
  let changed = false;
  const incomingQuota = res.quota || (res.plan || res.tier ? { tier: res.tier || res.plan } : null);
  if (incomingQuota) {
    ST.quota = Object.assign({}, ST.quota || {}, incomingQuota, {
      tier: normalizeTier(incomingQuota.tier || incomingQuota.plan || (ST.quota && ST.quota.tier))
    });
    if (ST.partnerInfo) ST.partnerInfo.tier = ST.quota.tier;
    renderQuotaBadge();
    changed = true;
  }
  const incomingPartner = res.partnerInfo || res.partner || null;
  if (incomingPartner && typeof incomingPartner === 'object') {
    ST.partnerInfo = Object.assign({}, ST.partnerInfo || {}, incomingPartner);
    if (incomingPartner.tier) ST.partnerInfo.tier = normalizeTier(incomingPartner.tier);
    changed = true;
  }
  const incomingChannel = String(
    res.channelName ||
    (incomingPartner && (incomingPartner.channelName || incomingPartner.businessName)) ||
    (res.user && res.user.channelName) ||
    ''
  ).trim();
  if (incomingChannel) {
    ST.user.channelName = incomingChannel;
    if (ST.partnerInfo && !ST.partnerInfo.businessName) ST.partnerInfo.businessName = incomingChannel;
    changed = true;
  } else if (!ST.user.channelName && Array.isArray(campaignsOpt)) {
    const firstCh = campaignsOpt.find(c => c && String(c.channelName || '').trim());
    if (firstCh) {
      ST.user.channelName = String(firstCh.channelName).trim();
      changed = true;
    }
  }
  if (ST.verified) {
    saveTabAuthSession(ST.partnerInfo, ST.partnerToken, ST.isAdminBypass, ST.quota);
  }
  syncHubMetaBar();
  if (ST.hub && ST.hub.loadedOnce) {
    renderWelcomeConcierge();
  }
  syncAccountSwitchFooters();
  return changed;
}

async function hydrateWelcomeConciergeFromBackend() {
  const proxyUrl = getProxyUrl();
  if (!proxyUrl || !Toss || typeof Toss.listPartnerCampaigns !== 'function') {
    return { route: 'welcome', campaignsCount: Array.isArray(ST.hub.campaigns) ? ST.hub.campaigns.length : 0 };
  }
  const listCtrl = createAuthTimeoutController(AUTH_REQUEST_TIMEOUT_MS);
  try {
    const res = await Toss.listPartnerCampaigns(proxyUrl, buildPartnerAuthBody({ all: true, offset: 0, limit: 500, month: '' }), {
      timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
      signal: listCtrl.signal
    });
    listCtrl.cleanup();
    if (res && !res.ok && isExplicitAuthInvalidResponse(res)) {
      handleAuthInvalidRevocation();
      return { route: 'auth_gate', authInvalid: true };
    }
    if (res && res.ok && Array.isArray(res.campaigns)) {
      ST.hub.campaigns = res.campaigns;
      ST.hub.total = Number(res.total) || res.campaigns.length;
      ST.hub.filteredTotal = Number(res.filteredTotal) || res.campaigns.length;
      ST.hub.offset = res.campaigns.length;
      ST.hub.hasMore = false;
      ST.hub.month = '';
      ST.hub.expandedIds = {};
      ST.hub.pastExpanded = false;
      ST.hub.availableMonths = Array.isArray(res.availableMonths) ? res.availableMonths : [];
      ST.hub.loadedOnce = true;
      applyServerAuthAndQuotaSync(res, res.campaigns);
      if (ST.stage === 'welcome') {
        renderWelcomeConcierge();
      } else if (ST.stage === 'hub') {
        renderCampaignHub();
      }
      return { route: ST.stage || 'welcome', campaignsCount: res.campaigns.length };
    }
  } catch (e) {
    listCtrl.cleanup();
  }
  return { route: ST.stage || 'welcome', campaignsCount: Array.isArray(ST.hub.campaigns) ? ST.hub.campaigns.length : 0 };
}

async function switchPartnerAccount() {
  // [V6.7] 원탭 계정 전환: 로컬/세션 캐시 + 메모리 상태(ST.hub, ST.selfEdit) 초기화 + Kakao.Auth 안전 로그아웃(타임아웃 폴백) -> 로그인 화면
  ST.forceNextKakaoAccountSwitch = true;
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      sessionStorage.setItem(FORCE_KAKAO_RESELECT_KEY, '1');
    }
  } catch (e) {}

  try {
    if (typeof window !== 'undefined' && window.Kakao && window.Kakao.Auth) {
      const hasToken = (typeof window.Kakao.Auth.getAccessToken === 'function') ? !!window.Kakao.Auth.getAccessToken() : false;
      if (hasToken && typeof window.Kakao.Auth.logout === 'function') {
        await new Promise(resolve => {
          let settled = false;
          const timer = setTimeout(() => { if (!settled) { settled = true; resolve(); } }, 1200);
          try {
            window.Kakao.Auth.logout(() => {
              if (!settled) { settled = true; clearTimeout(timer); resolve(); }
            });
          } catch (eLogout) {
            if (!settled) { settled = true; clearTimeout(timer); resolve(); }
          }
        });
      }
      if (typeof window.Kakao.Auth.setAccessToken === 'function') {
        window.Kakao.Auth.setAccessToken(null);
      }
    }
  } catch (eKakao) {}

  clearCachedKakaoAndLocalAuthSessions();
  if (typeof purgeLegacyAndMismatchedLocalCaches === 'function') {
    purgeLegacyAndMismatchedLocalCaches({ kakaoId: '', phoneDigits: '', scope: '', storageScope: '' });
  }
  ST.user = { kakao_user_id: '', name: '', kakaoNickname: '', phone: '', email: '', channelName: '', role: '마스터' };
  ST.partnerInfo = { businessName: '', ownerName: '', kakaoNickname: '', role: '마스터', phone: '', email: '', kakao_user_id: '', tier: '가망고객' };
  ST.brandName = '';
  ST.activeBlueprintDraftId = '';
  ST.activeClientDraftId = '';
  ST.syncedBlueprintDraftIds = {};
  ST.v105VisualSlots = { brand_logo: null, hero_cover: null, field_case: null, profile_photo: null };
  ST.hub = {
    campaigns: [],
    total: 0,
    filteredTotal: 0,
    offset: 0,
    hasMore: false,
    month: '',
    expandedIds: {},
    pastExpanded: false,
    availableMonths: [],
    loading: false,
    loadedOnce: false
  };
  if (ST.selfEdit && typeof ST.selfEdit === 'object') {
    ST.selfEdit.fileId = '';
    ST.selfEdit.campaign = null;
    ST.selfEdit.originalSnapshot = null;
    ST.selfEdit.dirty = false;
  }
  returnToAuthGate();
  // returnToAuthGate 내부 초기화 이후에도 다음 카카오 로그인 시 계정 재선택(prompt=login) 유지
  ST.forceNextKakaoAccountSwitch = true;
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      sessionStorage.setItem(FORCE_KAKAO_RESELECT_KEY, '1');
    }
  } catch (e3) {}
  showAuthMessage('다른 카카오 계정으로 로그인해 주세요.', false);
  return { switched: true, forceAccountSwitch: true };
}

function renderCampaignHub(nowMsOpt) {
  if (nowMsOpt !== undefined) ST.hub.lastRenderNowMs = nowMsOpt;
  const listEl = $('#hub-card-list');
  const pastWrap = $('#hub-past-wrap');
  const pastBtn = $('#btn-hub-toggle-past');
  const pastListEl = $('#hub-past-list');
  const teamPill = $('#hub-team-pill');
  if (!listEl) return;

  const isProTeam = normalizeTier(ST.quota && ST.quota.tier) === 'Pro' && !!(ST.user && ST.user.channelName);
  syncHubMetaBar();

  const rawCampaigns = Array.isArray(ST.hub.campaigns) ? ST.hub.campaigns : [];
  const allCampaigns = (typeof mergeLocalDraftsIntoHubCampaigns === 'function')
    ? mergeLocalDraftsIntoHubCampaigns(rawCampaigns)
    : rawCampaigns.slice().sort((a, b) => resolveHubItemSortTsMs(b) - resolveHubItemSortTsMs(a));
  const partitioned = partitionPartnerHubCampaigns(allCampaigns, nowMsOpt);
  const recentList = (partitioned.recent || []).slice().sort((a, b) => resolveHubItemSortTsMs(b) - resolveHubItemSortTsMs(a));
  const pastList = (partitioned.past || []).slice().sort((a, b) => resolveHubItemSortTsMs(b) - resolveHubItemSortTsMs(a));

  if (!recentList.length && !pastList.length) {
    listEl.innerHTML = '<div class="hub-empty">아직 등록된 캠페인이 없습니다.<br>상단의 [+ 새 캠페인 만들기]를 눌러 시작해 보세요.</div>';
  } else if (!recentList.length) {
    listEl.innerHTML = '<div class="hub-empty">최근 30일 이내 진행 중이거나 완료된 캠페인이 없습니다.</div>';
  } else {
    listEl.innerHTML = recentList.map(c => buildHubAccordionRowHtml(c, isProTeam)).join('');
  }

  if (pastWrap && pastBtn && pastListEl) {
    if (pastList.length > 0) {
      pastWrap.hidden = false;
      pastBtn.textContent = ST.hub.pastExpanded
        ? ('지난 캠페인 접기 (' + pastList.length + '건)')
        : ('지난 캠페인 보기 (' + pastList.length + '건)');
      pastBtn.setAttribute('aria-expanded', ST.hub.pastExpanded ? 'true' : 'false');
      pastListEl.hidden = !ST.hub.pastExpanded;
      pastListEl.innerHTML = pastList.map(c => buildHubAccordionRowHtml(c, isProTeam)).join('');
    } else {
      pastWrap.hidden = true;
      pastListEl.hidden = true;
      pastListEl.innerHTML = '';
    }
  }
  syncAccountSwitchFooters();
}

async function openCampaignHub(forceRefresh) {
  if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
  if ($('#consult-app')) $('#consult-app').hidden = false;
  goStage('hub');
  // V9.4: 로컬/접수 직후 항목 즉시 표시 (네트워크 지연/오프라인에서도 🛠️ 전문가 세팅 중 즉시 노출)
  renderCampaignHub();
  if ((forceRefresh || !ST.hub.loadedOnce) && !(ST.isAdminBypass && !ST.userToken && Array.isArray(ST.hub.campaigns) && ST.hub.campaigns.length > 0)) {
    await fetchPartnerCampaignHub();
  }
}

function startNewCampaignFromHub() {
  if (ST.quota && !ST.isAdminBypass && !isUnlimitedOperatorQuota(ST.quota) && (ST.quota.allowed === false || Number(ST.quota.remaining) <= 0)) {
    showQuotaBlockedGate(ST.quota);
    return;
  }
  const knownChannel = resolveKnownPartnerChannelName();
  resetConsultFlow({ prefillChannelName: knownChannel });
}


function openHubCloneConfirmModal(sourceFileId) {
  const targetId = String(sourceFileId || '').trim();
  if (!targetId) return { ok: false, error: 'NO_SOURCE_FILE_ID' };
  if (ST.hub && ST.hub.cloning) return { ok: false, error: 'ALREADY_CLONING' };
  const qCounts = resolveHubQuotaCounts(ST.quota);
  const isOpUnlimited = isUnlimitedOperatorQuota(ST.quota);
  const curTier = isOpUnlimited ? 'OPERATOR' : (qCounts ? qCounts.tier : normalizeTier(ST.quota && ST.quota.tier));
  const remaining = (ST.isAdminBypass || isOpUnlimited) ? 9999 : (qCounts ? qCounts.remaining : Number((ST.quota && ST.quota.remaining) || 0));
  const limit = qCounts ? qCounts.limit : (curTier === 'Pro' ? 10 : 2);
  const modal = $('#pe-paid-confirm-modal');

  if (!isOpUnlimited && remaining <= 0) {
    const exhaustedDesc = (curTier === 'Pro')
      ? ('이번 달 이용횟수(' + limit + '회)를 모두 사용했습니다.\n다음 달 1일 자동 초기화되며, 추가 제작이 필요하시면 담당자에게 문의해 주세요.')
      : ('이번 달 이용횟수(' + limit + '회)를 모두 사용했습니다.\n다음 달 1일 초기화 후 이용하시거나 플랜 업그레이드를 문의해 주세요.');
    if (modal) {
      if ($('#btn-pe-modal-cancel')) $('#btn-pe-modal-cancel').hidden = true;
      if ($('#pe-modal-title')) $('#pe-modal-title').textContent = '이번 달 이용횟수 소진';
      if ($('#pe-modal-desc')) {
        $('#pe-modal-desc').textContent = exhaustedDesc;
      }
      if ($('#btn-pe-modal-confirm')) {
        $('#btn-pe-modal-confirm').textContent = '확인';
        $('#btn-pe-modal-confirm').dataset.mode = 'quota_exhausted_notice';
        $('#btn-pe-modal-confirm').dataset.cloneId = '';
      }
      modal.hidden = false;
      return { ok: false, quotaExceeded: true, modalOpened: true };
    }
    showBotToast(exhaustedDesc.replace(/\n/g, ' '));
    return { ok: false, quotaExceeded: true };
  }

  if (modal) {
    if ($('#btn-pe-modal-cancel')) {
      $('#btn-pe-modal-cancel').hidden = false;
      $('#btn-pe-modal-cancel').textContent = '취소';
    }
    if ($('#pe-modal-title')) $('#pe-modal-title').textContent = '캠페인 복사해 새로 만들기';
    if ($('#pe-modal-desc')) {
      $('#pe-modal-desc').textContent = isOpUnlimited
        ? '선택한 캠페인의 5개 탭 내용을 그대로 복사해 \'(사본)\' 캠페인을 만듭니다.\n운영자 계정은 횟수 제한 없이 사본을 생성해 테스트할 수 있습니다.'
        : '선택한 캠페인의 5개 탭 내용을 그대로 복사해 \'(사본)\' 캠페인을 만듭니다.\n생성 시 이번 달 이용횟수 1회가 차감되며, 사본은 무료 시안 수정 3회가 새로 제공됩니다.';
    }
    if ($('#btn-pe-modal-confirm')) {
      $('#btn-pe-modal-confirm').textContent = '복사해서 만들기';
      $('#btn-pe-modal-confirm').dataset.mode = 'clone_campaign';
      $('#btn-pe-modal-confirm').dataset.cloneId = targetId;
    }
    modal.hidden = false;
    return { ok: true, modalOpened: true };
  }
  return cloneCampaignAsNew(targetId, false);
}

function setHubCloneButtonsLoading(sourceFileId, isLoading) {
  const fid = String(sourceFileId || '').trim();
  if (!fid || typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  const btns = document.querySelectorAll('[data-hub-clone]');
  for (let i = 0; i < btns.length; i++) {
    const b = btns[i];
    if (!b) continue;
    const isTarget = String((b.dataset && b.dataset.hubClone) || b.getAttribute('data-hub-clone') || '') === fid;
    b.disabled = !!isLoading;
    if (isTarget) {
      b.textContent = isLoading ? '복사 중...' : '복사해 새로 만들기';
    }
  }
}

async function cloneCampaignAsNew(sourceFileId, includeCurrentEdits) {
  const fid = String(sourceFileId || ST.selfEdit.fileId || '').trim();
  if (!fid) return { ok: false, error: 'NO_SOURCE_FILE_ID' };
  if (ST.hub && ST.hub.cloning) return { ok: false, error: 'ALREADY_CLONING' };
  const qCounts = resolveHubQuotaCounts(ST.quota);
  const isOpUnlimited = isUnlimitedOperatorQuota(ST.quota);
  const quotaRem = (ST.isAdminBypass || isOpUnlimited) ? 9999 : (qCounts ? qCounts.remaining : Number((ST.quota && ST.quota.remaining) || 0));
  if (!isOpUnlimited && quotaRem <= 0) {
    openHubCloneConfirmModal(fid);
    return { ok: false, quotaExceeded: true, code: 'QUOTA_EXCEEDED' };
  }
  const proxyUrl = getProxyUrl();
  ST.hub.cloning = true;
  setHubCloneButtonsLoading(fid, true);
  try {
    const reqPayload = buildPartnerAuthBody({ sourceFileId: fid });
    if (includeCurrentEdits && ST.stage === 'self-edit') {
      reqPayload.patch = collectPartnerSelfEditPatch();
    }
    const res = await Toss.clonePartnerCampaign(proxyUrl, reqPayload);
    if (!res || !res.ok) {
      if (res && (res.code === 'ADMIN_READONLY_PREVIEW' || res.adminReadOnly === true)) {
        openAdminReadOnlyPreviewModal();
      } else {
        showBotToast((res && (res.message || res.error)) || '새 캠페인 복제 생성에 실패했어요.');
      }
      return res || { ok: false };
    }
    if (res.quota) {
      applyServerAuthAndQuotaSync(res);
    }
    const newFileId = String(res.campaignId || res.fileId || (res.campaign && res.campaign.fileId) || '').trim();
    const newTitle = String(res.campaignTitle || (res.campaign && res.campaign.title) || '캠페인 (사본)').trim();
    if (res.campaign && res.campaign.fileId) {
      const prevList = Array.isArray(ST.hub.campaigns) ? ST.hub.campaigns : [];
      const deduped = prevList.filter(c => c && String(c.fileId || '') !== newFileId);
      ST.hub.campaigns = [res.campaign].concat(deduped);
      ST.hub.total = ST.hub.campaigns.length;
      ST.hub.filteredTotal = ST.hub.campaigns.length;
      ST.hub.loadedOnce = true;
      renderCampaignHub();
      renderWelcomeConcierge();
    } else {
      await fetchPartnerCampaignHub();
    }
    const qAfter = resolveHubQuotaCounts(ST.quota);
    const quotaSuffix = isUnlimitedOperatorQuota(ST.quota)
      ? ' (운영자 무제한)'
      : (qAfter ? (' (이번 달 남은 횟수 ' + qAfter.remaining + ' / ' + qAfter.limit + '회)') : '');
    showBotToast('\'' + newTitle + '\' 사본이 생성되었습니다.' + quotaSuffix);
    if (newFileId) {
      await openPartnerSelfEditorByFileId(newFileId, { entrySource: 'hub' });
    }
    return res;
  } catch (err) {
    showBotToast('복제 생성 중 오류가 발생했어요: ' + (err && err.message ? err.message : err));
    return { ok: false, error: String(err && err.message ? err.message : err) };
  } finally {
    ST.hub.cloning = false;
    setHubCloneButtonsLoading(fid, false);
  }
}



/* ── [V10.4 / V10.5.2] 계정 스코프 로컬 전략 설계도 임시저장 · 서버 리드원장 동기화 · 최신순 정렬 ── */
const V104_LOCAL_BLUEPRINT_DRAFTS_KEY = 'gmt_v104_local_blueprint_drafts';

function loadV104LocalBlueprintDrafts() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return [];
    const acct = getCurrentAccountIdentity();
    const raw = localStorage.getItem(getScopedHubDraftsKey(acct));
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(x => x && x.fileId && doesHubItemBelongToAccount(x, acct));
  } catch (e) {
    return [];
  }
}

function saveV104LocalBlueprintDraft(master, coreCtx, optsOpt) {
  if (!master || typeof master !== 'object') return null;
  const opts = optsOpt || {};
  const core = (coreCtx && typeof coreCtx === 'object') ? coreCtx : (master.campaign_core_context || ST.campaignCoreContext || {});
  const draftId = String(
    opts.draftId ||
    ST.activeBlueprintDraftId ||
    ST.activeClientDraftId ||
    (master.meta && (master.meta.blueprint_draft_id || master.meta.clientDraftId)) ||
    ('draft_bp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6))
  ).trim();
  ST.activeBlueprintDraftId = draftId;
  if (!ST.activeClientDraftId) ST.activeClientDraftId = draftId;
  if (!master.meta || typeof master.meta !== 'object') master.meta = {};
  master.meta.blueprint_draft_id = draftId;
  master.meta.clientDraftId = ST.activeClientDraftId || draftId;
  master.clientDraftId = ST.activeClientDraftId || draftId;

  const acct = getCurrentAccountIdentity();
  const brandLabel = String(
    toCleanDisplayText(ST.brandName, '') ||
    (master.meta && master.meta.brand_name) ||
    (master.partner_info && master.partner_info.channel_name) ||
    '맞춤 캠페인'
  ).trim();
  const offerLabel = String((core.core_offer && core.core_offer.name) || '').trim();
  const titleText = offerLabel ? (brandLabel + ' · ' + offerLabel) : (brandLabel + ' 자동 매출 전략 설계도');
  const sessionPartner = String(
    (ST.user && ST.user.channelName) ||
    (ST.partner && ST.partner.channelName) ||
    brandLabel
  ).trim();

  const nowMs = (typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) && opts.nowMs > 0) ? opts.nowMs : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const existingList = loadV104LocalBlueprintDrafts();
  const prevMatch = existingList.find(x => x && (String(x.fileId) === draftId || (x.clientDraftId && String(x.clientDraftId) === String(master.clientDraftId))));
  const createdAtMs = (prevMatch && Number(prevMatch.createdAtMs) > 0) ? Number(prevMatch.createdAtMs) : nowMs;
  const createdAtIso = (prevMatch && prevMatch.createdAt) ? prevMatch.createdAt : nowIso;

  const entry = {
    fileId: (opts.serverFileId || (prevMatch && prevMatch.serverFileId) || draftId),
    serverFileId: opts.serverFileId || (prevMatch && prevMatch.serverFileId) || '',
    clientDraftId: master.clientDraftId || draftId,
    ownerKakaoId: acct.kakaoId || '',
    ownerPhoneDigits: acct.phoneDigits || '',
    title: titleText,
    brandName: brandLabel,
    channelName: sessionPartner || brandLabel,
    partnerName: sessionPartner || brandLabel,
    handoff_status: 'blueprint_pending',
    settingStatus: '전략설계완료',
    displayStatus: '전략 설계 완료 · 무료 세팅 신청 대기',
    createdAt: createdAtIso,
    updatedAt: nowIso,
    createdAtMs: createdAtMs,
    updatedAtMs: nowMs,
    sortTsMs: nowMs,
    coreCtx: core,
    master: JSON.parse(JSON.stringify(master))
  };

  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      let list = existingList.filter(x => x && String(x.fileId) !== String(entry.fileId) && String(x.fileId) !== draftId && String(x.clientDraftId || '') !== String(entry.clientDraftId));
      list.unshift(entry);
      list.sort((a, b) => resolveHubItemSortTsMs(b) - resolveHubItemSortTsMs(a));
      localStorage.setItem(getScopedHubDraftsKey(acct), JSON.stringify(list.slice(0, 12)));
    }
  } catch (e) {}

  if (!Array.isArray(ST.hub.campaigns)) ST.hub.campaigns = [];
  const idx = ST.hub.campaigns.findIndex(x => x && (String(x.fileId) === String(entry.fileId) || String(x.fileId) === draftId || (entry.clientDraftId && String(x.clientDraftId || '') === String(entry.clientDraftId))));
  const hubItem = {
    fileId: entry.fileId,
    clientDraftId: entry.clientDraftId,
    ownerKakaoId: entry.ownerKakaoId,
    ownerPhoneDigits: entry.ownerPhoneDigits,
    title: entry.title,
    brandName: entry.brandName,
    channelName: entry.channelName,
    handoff_status: 'blueprint_pending',
    settingStatus: '전략설계완료',
    displayStatus: entry.displayStatus,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    createdAtMs: entry.createdAtMs,
    updatedAtMs: entry.updatedAtMs,
    sortTsMs: entry.sortTsMs
  };
  if (idx !== -1) ST.hub.campaigns[idx] = hubItem;
  else ST.hub.campaigns.unshift(hubItem);
  return entry;
}

function removeV104LocalBlueprintDraft(draftId, clientDraftIdOpt) {
  const target = String(draftId || ST.activeBlueprintDraftId || '').trim();
  const targetClient = String(clientDraftIdOpt || ST.activeClientDraftId || '').trim();
  if (!target && !targetClient) return;
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const acct = getCurrentAccountIdentity();
      const next = loadV104LocalBlueprintDrafts().filter(x => {
        if (!x) return false;
        if (target && (String(x.fileId) === target || String(x.serverFileId || '') === target || String(x.clientDraftId || '') === target)) return false;
        if (targetClient && (String(x.clientDraftId || '') === targetClient || String(x.fileId) === targetClient)) return false;
        return true;
      });
      localStorage.setItem(getScopedHubDraftsKey(acct), JSON.stringify(next));
    }
  } catch (e) {}
  if (Array.isArray(ST.hub.campaigns)) {
    ST.hub.campaigns = ST.hub.campaigns.filter(x => {
      if (!x) return false;
      if (target && (String(x.fileId) === target || String(x.clientDraftId || '') === target)) return false;
      if (targetClient && String(x.clientDraftId || '') === targetClient) return false;
      return true;
    });
  }
  if (ST.activeBlueprintDraftId === target) ST.activeBlueprintDraftId = '';
}


function loadV94LocalSubmittedHistory() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return [];
    const acct = getCurrentAccountIdentity();
    const raw = localStorage.getItem(getScopedHubSubmitsKey(acct));
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(x => x && x.fileId && doesHubItemBelongToAccount(x, acct));
  } catch (e) {
    return [];
  }
}

function mergeLocalDraftsIntoHubCampaigns(serverItems) {
  const acct = getCurrentAccountIdentity();
  const baseRaw = Array.isArray(serverItems) ? serverItems : [];
  const merged = [];
  const seenFileIds = new Set();
  const seenDraftIds = new Set();

  function normalizeHubItem(rawItem, fallbackHandoff) {
    const it = Object.assign({}, rawItem);
    const sortTs = resolveHubItemSortTsMs(it) || Date.now();
    if (!Number.isFinite(Number(it.createdAtMs)) || Number(it.createdAtMs) <= 0) {
      it.createdAtMs = parseHubTimestampMs(it.originalCreatedAt || it.createdAt) || sortTs;
    }
    if (!Number.isFinite(Number(it.updatedAtMs)) || Number(it.updatedAtMs) <= 0) {
      it.updatedAtMs = sortTs;
    }
    it.sortTsMs = Math.max(Number(it.updatedAtMs) || 0, Number(it.createdAtMs) || 0, sortTs);
    if (!it.createdAt) it.createdAt = new Date(it.createdAtMs).toISOString();
    if (!it.updatedAt) it.updatedAt = new Date(it.updatedAtMs).toISOString();
    if (fallbackHandoff && !it.handoff_status) it.handoff_status = fallbackHandoff;
    return it;
  }

  // 1) 서버 캠페인 목록 (본인 소유권 엄격 필터링 + PRO 팀 공유 허용 + 구형 목 호환)
  baseRaw.forEach(item => {
    if (!item || !item.fileId) return;
    const isLocalUntagged = String(item.fileId).indexOf('draft_bp_') === 0 || String(item.fileId).indexOf('expert_pending_') === 0;
    if (!doesHubItemBelongToAccount(item, acct, { allowServerTeamShared: true, allowOwnerlessServerMock: !isLocalUntagged })) {
      return;
    }
    const fid = String(item.fileId);
    const did = String(item.clientDraftId || '').trim();
    if (seenFileIds.has(fid) || (did && seenDraftIds.has(did))) return;
    seenFileIds.add(fid);
    if (did) seenDraftIds.add(did);
    merged.push(normalizeHubItem(item));
  });

  // 2) 방금 응모 제출한 계정 스코프 로컬 이력 병합 (제출 완료된 clientDraftId 선점)
  const recentLocalSubs = loadV94LocalSubmittedHistory();
  recentLocalSubs.forEach(sub => {
    if (!sub || !sub.fileId) return;
    const fid = String(sub.fileId);
    const did = String(sub.clientDraftId || '').trim();
    if (seenFileIds.has(fid) || (did && seenDraftIds.has(did))) return;
    seenFileIds.add(fid);
    if (did) seenDraftIds.add(did);
    merged.push(normalizeHubItem({
      fileId: fid,
      clientDraftId: did,
      ownerKakaoId: sub.ownerKakaoId || acct.kakaoId || '',
      ownerPhoneDigits: sub.ownerPhoneDigits || acct.phoneDigits || '',
      title: sub.campaignTitle || sub.title || sub.channelName || '맞춤 캠페인',
      brandName: sub.brandName || '',
      channelName: sub.channelName || '',
      handoff_status: sub.handoff_status || 'expert_pending',
      settingStatus: sub.settingStatus || '전문가세팅중',
      displayStatus: sub.displayStatus || '전문가 세팅 중',
      driveUrl: sub.driveUrl || '',
      proposalUrl: sub.proposalUrl || '',
      visualAssetCount: Number(sub.visualAssetCount || 0) || 0,
      createdAt: sub.createdAt || '',
      updatedAt: sub.updatedAt || sub.createdAt || '',
      createdAtMs: sub.createdAtMs || 0,
      updatedAtMs: sub.updatedAtMs || 0
    }, 'expert_pending'));
  });

  // 3) 계정 스코프 로컬 전략 설계도(미응모 대기) 병합 (이미 제출 완료된 clientDraftId는 자동 제외)
  const bpDrafts = loadV104LocalBlueprintDrafts();
  bpDrafts.forEach(d => {
    if (!d || !d.fileId) return;
    const fid = String(d.serverFileId || d.fileId);
    const did = String(d.clientDraftId || d.fileId || '').trim();
    if (seenFileIds.has(fid) || seenFileIds.has(String(d.fileId)) || (did && seenDraftIds.has(did))) return;
    seenFileIds.add(fid);
    seenFileIds.add(String(d.fileId));
    if (did) seenDraftIds.add(did);
    merged.push(normalizeHubItem({
      fileId: fid,
      clientDraftId: did,
      ownerKakaoId: d.ownerKakaoId || acct.kakaoId || '',
      ownerPhoneDigits: d.ownerPhoneDigits || acct.phoneDigits || '',
      title: d.title || d.brandName || '맞춤 전략 설계도',
      brandName: d.brandName || '',
      channelName: d.channelName || d.brandName || '',
      handoff_status: 'blueprint_pending',
      settingStatus: '전략설계완료',
      displayStatus: '전략 설계 완료 · 무료 세팅 신청 대기',
      createdAt: d.createdAt || '',
      updatedAt: d.updatedAt || d.createdAt || '',
      createdAtMs: d.createdAtMs || 0,
      updatedAtMs: d.updatedAtMs || 0
    }, 'blueprint_pending'));
  });

  // 4) 무조건 최신순(b.sortTsMs - a.sortTsMs 내림차순) 강제 정렬!
  merged.sort((a, b) => (Number(b.sortTsMs) || 0) - (Number(a.sortTsMs) || 0));
  return merged;
}

async function resumeBlueprintFromHubDraft(draftId) {
  const targetId = String(draftId || '').trim();
  const list = loadV104LocalBlueprintDrafts();
  const found = list.find(x => x && (String(x.fileId) === targetId || String(x.serverFileId || '') === targetId || String(x.clientDraftId || '') === targetId));
  if (found && found.master) {
    ST.activeBlueprintDraftId = found.clientDraftId || found.fileId;
    ST.activeClientDraftId = found.clientDraftId || found.fileId;
    ST.brandName = found.brandName || ST.brandName || '';
    ST.campaignCoreContext = found.coreCtx || found.master.campaign_core_context || ST.campaignCoreContext;
    ST.pendingV94Master = found.master;
    ST.pendingV94CoreCtx = ST.campaignCoreContext;
    openStrategicBlueprintView(found.master, { skipResave: true, skipServerSync: true });
    return true;
  }
  const proxyUrl = getProxyUrl();
  if (targetId && proxyUrl && Toss && typeof Toss.getPartnerCampaign === 'function') {
    try {
      const res = await Toss.getPartnerCampaign(proxyUrl, buildPartnerAuthBody({ fileId: targetId }));
      if (res && res.ok && res.campaign && typeof res.campaign === 'object') {
        const loadedMaster = res.campaign;
        const cDraft = String((loadedMaster.meta && loadedMaster.meta.clientDraftId) || loadedMaster.clientDraftId || targetId).trim();
        ST.activeBlueprintDraftId = cDraft;
        ST.activeClientDraftId = cDraft;
        ST.brandName = String((loadedMaster.meta && loadedMaster.meta.brand_name) || (loadedMaster.partner_info && loadedMaster.partner_info.channel_name) || ST.brandName || '').trim();
        ST.campaignCoreContext = loadedMaster.campaign_core_context || (loadedMaster.meta && loadedMaster.meta.campaign_core_context) || ST.campaignCoreContext;
        ST.pendingV94Master = loadedMaster;
        ST.pendingV94CoreCtx = ST.campaignCoreContext;
        if (!ST.syncedBlueprintDraftIds) ST.syncedBlueprintDraftIds = {};
        ST.syncedBlueprintDraftIds[cDraft] = true;
        openStrategicBlueprintView(loadedMaster, { skipResave: true, skipServerSync: true });
        return true;
      }
    } catch (e) {}
  }
  showBotToast('저장된 설계도 초안을 찾지 못했어요.');
  return false;
}
