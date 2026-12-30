'use strict';
/* ============================================================================
 * modules/ib-partner-review.js (v10.6.0) — Partner Review Mirror (#stage-self-edit), Self-Edit, Event Bindings, window.BOT & App Bootstrap
 * Classic script module (file:// compatible, shared global lexical scope).
 * ============================================================================ */
if (typeof window !== 'undefined') {
  window.__IB_MODULES = window.__IB_MODULES || { version: '10.6.0', loaded: [] };
  window.__IB_MODULES.loaded.push('ib-partner-review');
}

const PE_TAB_KEYS = ['tab1', 'tab2', 'tab3', 'tab4', 'tab5'];
const PE_STEP_KEYS = ['step1_inflow', 'step2_landing', 'step3_form', 'step4_series'];
const PE_TAB_SELECT_VALUE_MAP = {
  step1_inflow: 'step1_inflow',
  step2_landing: 'step2_landing',
  step3_form: 'step3_form',
  step4_series: 'step4_series',
  tab1: 'step2_landing',
  tab2: 'step3_form',
  tab3: 'step4_series',
  tab4: 'step4_series',
  tab5: 'step4_series'
};

function normalizePartnerSimStepKey(stepKey) {
  const k = String(stepKey || '').trim().toLowerCase();
  if (k === 'step1_inflow' || k === 'inflow' || k === 'thumb' || k === '0') return 'step1_inflow';
  if (k === 'step2_landing' || k === 'landing' || k === 'tab1' || k === 'tab1_landing' || k === 'photos' || k === '1') return 'step2_landing';
  if (k === 'step3_form' || k === 'form' || k === 'tab2' || k === 'tab2_questions' || k === '2') return 'step3_form';
  if (k === 'step4_series' || k === 'series' || k === 'tab3' || k === 'tab3_first_alimtalk' || k === 'tab4' || k === 'tab4_delay_alimtalk' || k === 'tab5' || k === 'tab5_date_alimtalk' || k === 'alimtalk' || k === '3') return 'step4_series';
  return 'step1_inflow';
}

function normalizePartnerEditTabKey(tabKey) {
  const k = String(tabKey || '').trim().toLowerCase();
  if (k === 'step1_inflow' || k === 'inflow' || k === 'step2_landing' || k === 'tab1' || k === 'tab1_landing' || k === 'landing' || k === 'photos') return 'tab1';
  if (k === 'step3_form' || k === 'tab2' || k === 'tab2_questions' || k === 'form') return 'tab2';
  if (k === 'step4_series' || k === 'tab3' || k === 'tab3_first_alimtalk' || k === 'alimtalk') return 'tab3';
  if (k === 'tab4' || k === 'tab4_delay_alimtalk') return 'tab4';
  if (k === 'tab5' || k === 'tab5_date_alimtalk') return 'tab5';
  return 'tab1';
}

function isAllowedPartnerPreviewMessageOrigin(origin) {
  try {
    const myOrigin = (typeof location !== 'undefined' && location.origin) ? String(location.origin) : '';
    const evtOrigin = String(origin || '');
    if (typeof location !== 'undefined' && location.protocol === 'file:') {
      return evtOrigin === 'null' || evtOrigin === '' || evtOrigin === myOrigin;
    }
    if (!myOrigin || myOrigin === 'null') return false;
    return evtOrigin === myOrigin;
  } catch (err) {
    return false;
  }
}

function getPartnerPreviewTargetOrigin() {
  try {
    if (typeof location !== 'undefined' && location.protocol !== 'file:' && location.origin && location.origin !== 'null') {
      return location.origin;
    }
  } catch (err) {}
  return '*';
}

function formatPartnerTimingLabel(timingRaw, scope, idx) {
  if (PartnerEditHelper && typeof PartnerEditHelper.formatPartnerTimingKorean === 'function') {
    return PartnerEditHelper.formatPartnerTimingKorean(timingRaw, scope, idx);
  }
  const raw = String(timingRaw || '').trim();
  if (scope === 'tab3' || scope === 'instant') return '신청 직후';
  if (/^(IMMEDIATE|INSTANT|AFTER_0_(?:MIN|DAYS?))$/i.test(raw)) return '신청 직후';
  const mDay = raw.match(/AFTER_(\d+)_DAYS?_(\d{2})(\d{2})/i);
  if (mDay) {
    const d = Number(mDay[1]);
    const hh = Number(mDay[2]);
    const mm = mDay[3];
    const h12 = hh % 12 === 0 ? 12 : (hh % 12);
    const ampm = (hh < 12 ? '오전 ' : '오후 ') + String(h12).padStart(2, '0');
    return d + '일 뒤 · ' + ampm + ':' + mm;
  }
  const mDayOnly = raw.match(/AFTER_(\d+)_DAYS?$/i);
  if (mDayOnly) return Number(mDayOnly[1]) + '일 뒤';
  if (scope === 'tab5' || scope === 'date') return raw || ('지정일 ' + ((idx || 0) + 1) + '회차');
  return raw || (((idx || 0) + 1) + '회차 발송');
}

function ensurePartnerPreviewIframeMounted() {
  const iframe = $('#pe-landing-mirror-iframe');
  if (!iframe) return null;
  const targetSrc = 'LandingBuilder.html?embed=partner_preview&landingOnly=1&v=10.4';
  const curSrc = iframe.getAttribute('src') || '';
  if (!iframe._peLoadBound) {
    iframe._peLoadBound = true;
    iframe.onload = () => {
      ST.selfEdit.mirrorReady = true;
      if (ST.selfEdit.campaign) postPartnerPreviewRender();
      sendInlineEditMode();
    };
  }
  if (!curSrc || curSrc.indexOf('embed=partner_preview') === -1 || curSrc.indexOf('v=10.4') === -1) {
    ST.selfEdit.mirrorReady = false;
    iframe.setAttribute('src', targetSrc);
  }
  return iframe;
}

function postPartnerThumbPreviewRender() {
  const live = buildLivePartnerPreviewCampaign();
  const thumbIframe = $('#pe-thumb-mirror-iframe');
  if (!thumbIframe || !thumbIframe.contentWindow || typeof thumbIframe.contentWindow.postMessage !== 'function') return false;
  if (!ST.selfEdit.thumbMirrorReady) return false;
  const isInlineOn = !!(typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.active);
  try {
    thumbIframe.contentWindow.postMessage({
      type: 'GMT_PARTNER_PREVIEW_RENDER',
      campaign: live,
      thumbOnly: true,
      teaserBlurLock: !!ST.isUnlinkedTeaserMode,
      inlineEdit: isInlineOn,
      inlineEditActive: isInlineOn,
      inlineEditSkin: isInlineOn,
      pins: (typeof buildPinNumberMap === 'function') ? buildPinNumberMap() : {},
      activeKey: (typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.activeKey) || ''
    }, getPartnerPreviewTargetOrigin());
    return true;
  } catch (e) {}
  return false;
}

function buildLivePartnerPreviewCampaign() {
  const base = ST.selfEdit.campaign || {};
  const hasPhotoReplacements = !!(ST.selfEdit.replacedPhotos && Object.keys(ST.selfEdit.replacedPhotos).length > 0);
  if (!hasPartnerFieldEdits() && !hasPhotoReplacements) {
    return base;
  }
  const patchNow = collectPartnerSelfEditPatch();
  let merged = base;
  if (ST.selfEdit.editorMounted && PartnerEditHelper && typeof PartnerEditHelper.applyPartnerEditsToCampaignJson === 'function') {
    try {
      merged = PartnerEditHelper.applyPartnerEditsToCampaignJson(base, patchNow);
    } catch (e) {}
  } else {
    try {
      merged = JSON.parse(JSON.stringify(base));
    } catch (e) {
      merged = base;
    }
  }
  // V8.0: 4단 알약 배지 3중 경로 일관 덮어쓰기 (수정 -> 보기/체험 즉시 반영 보장)
  if (patchNow && patchNow.landing && patchNow.landing.block4 && Array.isArray(patchNow.landing.block4.profile_badges)) {
    const nextBadges = patchNow.landing.block4.profile_badges.map(x => String(x || '').trim()).filter(Boolean);
    if (!merged.tab1_landing || typeof merged.tab1_landing !== 'object') merged.tab1_landing = {};
    if (!merged.tab1_landing.section4_trust || typeof merged.tab1_landing.section4_trust !== 'object') merged.tab1_landing.section4_trust = {};
    if (!merged.tab1_landing.section4_trust.profile || typeof merged.tab1_landing.section4_trust.profile !== 'object') merged.tab1_landing.section4_trust.profile = {};
    merged.tab1_landing.section4_trust.profile.badges = nextBadges.slice();
    if (merged.tab2_landing_content && Array.isArray(merged.tab2_landing_content.blocks_1000px)) {
      const b4Live = merged.tab2_landing_content.blocks_1000px.find(b => b && Number(b.step) === 4) || merged.tab2_landing_content.blocks_1000px[3];
      if (b4Live) {
        if (!b4Live.profile || typeof b4Live.profile !== 'object') b4Live.profile = {};
        b4Live.profile.badges = nextBadges.slice();
        b4Live.profile_badges = nextBadges.slice();
      }
    }
  }
  return merged;
}

function renderPartnerTab1MetaSummary() {
  // V6.5: 탭 1 상단 중복 캠페인 요약 메타 카드 제거 (호환 참조 시 안전 무동작)
  const el = $('#pe-tab1-meta-summary');
  if (el) {
    el.innerHTML = '';
    el.hidden = true;
  }
}

function postPartnerPreviewRender() {
  const live = buildLivePartnerPreviewCampaign();
  postPartnerThumbPreviewRender();
  const iframe = ensurePartnerPreviewIframeMounted();
  if (!iframe) return false;
  const isInlineOn = !!(typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.active);
  if (ST.selfEdit.mirrorReady && iframe.contentWindow && typeof iframe.contentWindow.postMessage === 'function') {
    try {
      iframe.contentWindow.postMessage({
        type: 'GMT_PARTNER_PREVIEW_RENDER',
        campaign: live,
        landingOnly: true,
        teaserBlurLock: !!ST.isUnlinkedTeaserMode,
        inlineEdit: isInlineOn,
        inlineEditActive: isInlineOn,
        inlineEditSkin: isInlineOn,
        pinEditMode: isInlineOn,
        pins: (typeof buildPinNumberMap === 'function') ? buildPinNumberMap() : {},
        activeKey: (typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.activeKey) || ''
      }, getPartnerPreviewTargetOrigin());
      return true;
    } catch (e) {}
  }
  return false;
}

function clearPartnerMirrorLoadingTimer() {
  if (ST.selfEdit.loadingTimer) {
    try { clearInterval(ST.selfEdit.loadingTimer); } catch (e) {}
    ST.selfEdit.loadingTimer = null;
  }
  if (ST.selfEdit.loadingFallbackTimer) {
    try { clearTimeout(ST.selfEdit.loadingFallbackTimer); } catch (e) {}
    ST.selfEdit.loadingFallbackTimer = null;
  }
}

function updatePartnerMirrorLoadingBar(pct, label, opts) {
  const options = opts || {};
  const nextPct = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  ST.selfEdit.loadingPct = nextPct;
  const ld = $('#pe-mirror-loading');
  const lblEl = $('#pe-mirror-loading-label');
  const pctEl = $('#pe-mirror-loading-pct');
  const barEl = $('#pe-mirror-loading-bar');
  const fillEl = $('#pe-mirror-loading-fill');
  if (ld) {
    ld.hidden = false;
    ld.setAttribute('aria-busy', options.isError ? 'false' : 'true');
    if (ld.classList) ld.classList.toggle('is-error', !!options.isError);
    if (ld.dataset) ld.dataset.loadingPct = String(nextPct);
  }
  if (lblEl) {
    lblEl.textContent = label || '시안을 불러오고 있습니다...';
  } else if (ld && !barEl) {
    ld.textContent = label || '시안을 불러오고 있습니다...';
  }
  if (pctEl) {
    pctEl.textContent = options.isError ? '오류' : (nextPct + '%');
  }
  if (barEl) {
    barEl.setAttribute('aria-valuenow', String(nextPct));
  }
  if (fillEl && fillEl.style) {
    fillEl.style.width = nextPct + '%';
  }
}

function startPartnerMirrorLoadingBar(initialLabel) {
  clearPartnerMirrorLoadingTimer();
  ST.selfEdit.mirrorRendered = false;
  const iframe = $('#pe-landing-mirror-iframe');
  if (iframe && iframe.classList) {
    iframe.classList.add('is-loading');
  }
  updatePartnerMirrorLoadingBar(18, initialLabel || '시안을 불러오고 있습니다...', { isError: false });
  if (typeof setInterval === 'function') {
    ST.selfEdit.loadingTimer = setInterval(() => {
      if (ST.selfEdit.mirrorRendered || ST.selfEdit.forbidden || ST.stage !== 'self-edit') {
        clearPartnerMirrorLoadingTimer();
        return;
      }
      const cur = Number(ST.selfEdit.loadingPct) || 18;
      if (cur < 88) {
        const step = cur < 52 ? 12 : (cur < 76 ? 7 : 3);
        const next = Math.min(88, cur + step);
        const msg = next >= 60 ? '실물 썸네일과 신청페이지를 렌더링하는 중입니다...' : '시안을 불러오고 있습니다...';
        updatePartnerMirrorLoadingBar(next, msg, { isError: false });
      } else {
        clearPartnerMirrorLoadingTimer();
      }
    }, 320);
    if (ST.selfEdit.loadingTimer && typeof ST.selfEdit.loadingTimer.unref === 'function') {
      ST.selfEdit.loadingTimer.unref();
    }
  }
  if (typeof setTimeout === 'function') {
    ST.selfEdit.loadingFallbackTimer = setTimeout(() => {
      ST.selfEdit.loadingFallbackTimer = null;
      if (!ST.selfEdit.mirrorRendered && !ST.selfEdit.forbidden && ST.stage === 'self-edit') {
        finishPartnerMirrorLoadingBar();
      }
    }, 4000);
    if (ST.selfEdit.loadingFallbackTimer && typeof ST.selfEdit.loadingFallbackTimer.unref === 'function') {
      ST.selfEdit.loadingFallbackTimer.unref();
    }
  }
}

function advancePartnerMirrorLoadingBar(minPct, label) {
  const cur = Number(ST.selfEdit.loadingPct) || 0;
  const target = Math.max(cur, Math.min(95, Number(minPct) || 72));
  updatePartnerMirrorLoadingBar(target, label || '실물 썸네일과 신청페이지를 렌더링하는 중입니다...', { isError: false });
}

function finishPartnerMirrorLoadingBar() {
  clearPartnerMirrorLoadingTimer();
  ST.selfEdit.mirrorRendered = true;
  ST.selfEdit.loadingPct = 100;
  const pctEl = $('#pe-mirror-loading-pct');
  const barEl = $('#pe-mirror-loading-bar');
  const fillEl = $('#pe-mirror-loading-fill');
  if (pctEl) pctEl.textContent = '100%';
  if (barEl) barEl.setAttribute('aria-valuenow', '100');
  if (fillEl && fillEl.style) fillEl.style.width = '100%';
  const ld = $('#pe-mirror-loading');
  if (ld) {
    ld.hidden = true;
    ld.setAttribute('aria-busy', 'false');
    if (ld.classList) ld.classList.remove('is-error');
  }
  const iframe = $('#pe-landing-mirror-iframe');
  if (iframe && iframe.classList) {
    iframe.classList.remove('is-loading');
  }
}

function failPartnerMirrorLoadingBar(errMsg) {
  clearPartnerMirrorLoadingTimer();
  ST.selfEdit.mirrorRendered = false;
  updatePartnerMirrorLoadingBar(100, errMsg || '캠페인을 불러오지 못했어요.', { isError: true });
}

function getPartnerScrollContainer() {
  if (ST && ST.stage === 'self-edit') {
    const phoneVp = $('#pe-phone-scroll-viewport');
    if (phoneVp) return phoneVp;
  }
  return $('#stage-viewport') || (typeof document !== 'undefined' ? (document.scrollingElement || document.documentElement) : null);
}

function getPartnerControlBarOffset() {
  const bar = $('#pe-top-control-bar');
  if (bar && typeof bar.getBoundingClientRect === 'function') {
    const h = Number((bar.getBoundingClientRect() || {}).height) || 0;
    if (h > 0) return Math.round(h) + 8;
  }
  return 58;
}

function setPartnerScrollTopInstant(vp, targetTop) {
  const clamped = Math.max(0, Math.round(Number(targetTop) || 0));
  if (!vp) return clamped;
  if (typeof vp.scrollTo === 'function') {
    try {
      vp.scrollTo({ top: clamped, behavior: 'instant' });
    } catch (e) {
      try { vp.scrollTo({ top: clamped, behavior: 'auto' }); } catch (e2) {
        try { vp.scrollTo(0, clamped); } catch (e3) {}
      }
    }
  }
  vp.scrollTop = clamped;
  return clamped;
}

const PARTNER_SUBMIT_TIMEOUT_MS = 48000;
const PARTNER_PHOTO_GUIDE_TEXT = '구도는 전문가가 맞춰드려요';

function triggerPartnerInPlaceFade(paneEl) {
  if (!paneEl || !paneEl.classList) return;
  paneEl.classList.remove('is-fade-in');
  if (typeof paneEl.offsetWidth === 'number') { void paneEl.offsetWidth; }
  paneEl.classList.add('is-fade-in');
}

function triggerPartnerAccordionHighlight(accEl) {
  if (!accEl || !accEl.classList) return;
  accEl.classList.remove('is-focus-highlight');
  if (typeof accEl.offsetWidth === 'number') { void accEl.offsetWidth; }
  accEl.classList.add('is-focus-highlight');
  if (typeof setTimeout === 'function') {
    const t = setTimeout(() => {
      if (accEl && accEl.classList) accEl.classList.remove('is-focus-highlight');
    }, 620);
    if (t && typeof t.unref === 'function') t.unref();
  }
}

function setPartnerChromeCollapsed(collapsed) {
  const next = !!(collapsed && ST.stage === 'self-edit' && ST.selfEdit && ST.selfEdit.viewMode === 'preview');
  if (ST.selfEdit) ST.selfEdit.chromeCollapsed = next;
  const shellEl = $('#mobile-shell');
  const hdrEl = $('#kgm-chat-header');
  const topBar = $('#pe-top-control-bar');
  if (shellEl && shellEl.classList) shellEl.classList.toggle('is-pe-chrome-collapsed', next);
  if (hdrEl && hdrEl.classList) hdrEl.classList.toggle('is-pe-chrome-collapsed', next);
  if (topBar && topBar.classList) topBar.classList.toggle('is-pe-chrome-collapsed', next);
  return next;
}

function handlePartnerPreviewScrollChrome(forcedScrollTop) {
  // V8.7: 고정 높이 3단 프레임에서는 상단 네비와 드롭다운 컨트롤 바가 flex: 0 0 auto로 상시 고정(접힘 비활성화)
  if (!ST.selfEdit) return false;
  ST.selfEdit.lastScrollTop = 0;
  return setPartnerChromeCollapsed(false);
}

function resolvePartnerCurrentSectionKey() {
  const activeTab = normalizePartnerEditTabKey(ST.selfEdit && ST.selfEdit.activeTab);
  if (activeTab !== 'tab1') return activeTab;
  const captured = capturePartnerModeScrollAnchor('tab1', (ST.selfEdit && ST.selfEdit.viewMode) || 'preview');
  const key = String((captured && captured.anchorKey) || 'thumb').trim().toLowerCase();
  if (key === 'block1' || key === 'sec1' || key === 'landing') return 'sec1';
  if (key === 'block2' || key === 'sec2') return 'sec2';
  if (key === 'block3' || key === 'sec3') return 'sec3';
  if (key === 'block4' || key === 'sec4') return 'sec4';
  if (key === 'block5' || key === 'sec5') return 'sec5';
  return 'thumb';
}

function getPartnerFooterModeButtonLabel() {
  const viewMode = (ST.selfEdit && ST.selfEdit.viewMode === 'edit') ? 'edit' : 'preview';
  if (viewMode === 'edit') return '화면 보기';
  const activeTab = normalizePartnerEditTabKey(ST.selfEdit && ST.selfEdit.activeTab);
  if (activeTab === 'tab2') return '✎ 질문 수정';
  if (activeTab === 'tab3' || activeTab === 'tab4' || activeTab === 'tab5') return '✎ 알림톡 수정';
  const secKey = resolvePartnerCurrentSectionKey();
  const map = {
    thumb: '✎ 썸네일 수정',
    sec1: '✎ 1단 수정',
    sec2: '✎ 2단 수정',
    sec3: '✎ 3단 수정',
    sec4: '✎ 4단 수정',
    sec5: '✎ 5단 수정'
  };
  return map[secKey] || '✎ 썸네일 수정';
}

function syncPartnerFooterModeButton() {
  const btn = $('#btn-pe-mode-toggle');
  if (!btn) return '';
  const viewMode = (ST.selfEdit && ST.selfEdit.viewMode === 'edit') ? 'edit' : 'preview';
  const label = getPartnerFooterModeButtonLabel();
  btn.hidden = false;
  btn.textContent = label;
  btn.dataset.peModeTarget = (viewMode === 'edit') ? 'preview' : 'edit';
  return label;
}

function normalizePartnerPhotoAnchorKey(photoKey) {
  const k = String(photoKey || '').trim().toLowerCase();
  if (k === 'thumb') return 'thumb';
  if (k === 'block1' || k === 'block2' || k === 'block3' || k === 'block4' || k === 'block5') return k;
  return 'block4';
}

function capturePartnerModeScrollAnchor(tabKey, fromMode) {
  const tab = normalizePartnerEditTabKey(tabKey);
  const mode = (fromMode === 'edit') ? 'edit' : 'preview';
  const vp = getPartnerScrollContainer();
  const scrollTop = vp ? Math.max(0, Number(vp.scrollTop) || 0) : 0;
  const vpRect = (vp && typeof vp.getBoundingClientRect === 'function') ? (vp.getBoundingClientRect() || { top: 0, height: 600 }) : { top: 0, height: 600 };
  const vpTop = Number(vpRect.top) || 0;
  const vpH = Math.max(120, Number(vpRect.height) || Number(vp && vp.clientHeight) || 600);
  const maxScroll = vp ? Math.max(1, (Number(vp.scrollHeight) || vpH) - vpH) : 1;
  const scrollRatio = Math.max(0, Math.min(1, scrollTop / maxScroll));
  const barOffset = getPartnerControlBarOffset();
  const focusY = vpTop + barOffset + 18;

  if (tab === 'tab1' && mode === 'preview') {
    const anchors = ST.selfEdit.previewAnchors || {};
    const sectionOffsets = ST.selfEdit.previewSectionOffsets || {};
    const iframe = $('#pe-landing-mirror-iframe');
    const iframeRect = (iframe && typeof iframe.getBoundingClientRect === 'function') ? (iframe.getBoundingClientRect() || { top: vpTop }) : { top: vpTop };
    const peTopBar = $('#pe-top-control-bar');
    const topBarBottom = (peTopBar && typeof peTopBar.getBoundingClientRect === 'function')
      ? (Number((peTopBar.getBoundingClientRect() || {}).bottom) || (vpTop + barOffset))
      : (vpTop + barOffset);
    const localY = Math.max(0, (topBarBottom + 28) - (Number(iframeRect.top) || 0));
    const orderedKeys = ['thumb', 'landing', 'block1', 'block2', 'block3', 'block4', 'block5'];
    const getAnchorTop = k => {
      if (k === 'thumb' && typeof sectionOffsets.thumb === 'number') return sectionOffsets.thumb;
      if (k.indexOf('block') === 0) {
        const sk = 'sec' + k.slice(5);
        if (typeof sectionOffsets[sk] === 'number') return sectionOffsets[sk];
      }
      return (anchors[k] && typeof anchors[k].top === 'number') ? anchors[k].top : null;
    };
    const available = orderedKeys.filter(k => typeof getAnchorTop(k) === 'number');
    if (scrollTop <= 16 && available.indexOf('thumb') !== -1) {
      return { tab, fromMode: mode, anchorKey: 'thumb', withinRatio: 0, scrollRatio, localY };
    }
    if (available.length) {
      let bestKey = available[0];
      let bestTop = getAnchorTop(bestKey);
      let bestAnchor = anchors[bestKey] || { top: bestTop, height: 220 };
      for (let i = 0; i < available.length; i++) {
        const k = available[i];
        const topVal = getAnchorTop(k);
        if (localY >= topVal - 10) {
          bestKey = k;
          bestTop = topVal;
          bestAnchor = anchors[k] || { top: topVal, height: 220 };
        }
      }
      const withinRatio = bestAnchor && bestAnchor.height > 0
        ? Math.max(0, Math.min(1, (localY - bestTop) / bestAnchor.height))
        : 0;
      return { tab, fromMode: mode, anchorKey: bestKey, withinRatio, scrollRatio, localY };
    }
    return { tab, fromMode: mode, anchorKey: scrollTop <= 16 ? 'thumb' : '', withinRatio: 0, scrollRatio, localY };
  }

  const pane = $(mode === 'edit' ? ('#pe-edit-' + tab) : ('#pe-preview-' + tab));
  const attrName = mode === 'edit' ? 'data-pe-edit-anchor' : 'data-pe-preview-anchor';
  const nodes = (pane && typeof pane.querySelectorAll === 'function') ? Array.from(pane.querySelectorAll('[' + attrName + ']')) : [];

  if (tab === 'tab1' && mode === 'edit' && scrollTop <= 16) {
    return { tab, fromMode: mode, anchorKey: 'thumb', withinRatio: 0, scrollRatio };
  }

  if (nodes.length) {
    let matchedNode = null;
    let bestPreceding = null;
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      if (!nd || typeof nd.getBoundingClientRect !== 'function') continue;
      const r = nd.getBoundingClientRect();
      if (!r) continue;
      const top = Number(r.top) || 0;
      const height = Math.max(1, Number(r.height) || 0);
      const bottom = top + height;
      if (top <= focusY && bottom > focusY) {
        matchedNode = { nd, top, height };
        break;
      }
      if (top <= focusY) {
        bestPreceding = { nd, top, height };
      }
    }
    const chosen = matchedNode || bestPreceding || (nodes[0] && typeof nodes[0].getBoundingClientRect === 'function' ? {
      nd: nodes[0],
      top: Number((nodes[0].getBoundingClientRect() || {}).top) || 0,
      height: Math.max(1, Number((nodes[0].getBoundingClientRect() || {}).height) || 1)
    } : null);
    if (chosen && chosen.nd) {
      const anchorKey = chosen.nd.getAttribute(attrName) || '';
      const withinRatio = Math.max(0, Math.min(1, (focusY - chosen.top) / Math.max(1, chosen.height)));
      return { tab, fromMode: mode, anchorKey, withinRatio, scrollRatio };
    }
  }

  const fallbackAnchor = (mode === 'edit' && ST.selfEdit.lastActiveEditAnchor) ? ST.selfEdit.lastActiveEditAnchor : '';
  return { tab, fromMode: mode, anchorKey: fallbackAnchor, withinRatio: 0, scrollRatio };
}

function normalizePartnerAccordionKey(key) {
  const raw = String(key || '').trim().toLowerCase();
  if (raw === 'landing' || raw === 'block1' || raw === 'sec1') return 'sec1';
  if (raw === 'block2' || raw === 'sec2') return 'sec2';
  if (raw === 'block3' || raw === 'sec3') return 'sec3';
  if (raw === 'block4' || raw === 'sec4') return 'sec4';
  if (raw === 'block5' || raw === 'sec5') return 'sec5';
  return 'thumb';
}

function scrollPartnerAccordionIntoView(accEl) {
  if (!accEl || typeof accEl.getBoundingClientRect !== 'function') return 0;
  const vp = getPartnerScrollContainer();
  if (!vp) return 0;
  const vpRect = (typeof vp.getBoundingClientRect === 'function') ? (vp.getBoundingClientRect() || { top: 0 }) : { top: 0 };
  const vpTop = Number(vpRect.top) || 0;
  const barOffset = getPartnerControlBarOffset();
  const tRect = accEl.getBoundingClientRect() || { top: 0 };
  const nextTop = (Number(vp.scrollTop) || 0) + ((Number(tRect.top) || 0) - vpTop) - barOffset;
  return setPartnerScrollTopInstant(vp, nextTop);
}

function openExclusivePartnerAccordion(targetKey, opts) {
  const options = opts || {};
  const secKey = normalizePartnerAccordionKey(targetKey);
  const anchorKey = secKey === 'thumb' ? 'thumb' : ('block' + secKey.slice(3));
  const container = $('#pe-sec-landing');
  let cards = (container && typeof container.querySelectorAll === 'function')
    ? Array.from(container.querySelectorAll('details.pe-acc-card'))
    : [];
  if (!cards.length) {
    const pane = $('#pe-edit-tab1');
    if (pane && typeof pane.querySelectorAll === 'function') {
      cards = Array.from(pane.querySelectorAll('details.pe-acc-card'));
    }
    if (!cards.length && pane && typeof pane.querySelector === 'function') {
      const anchorKeys = ['thumb', 'block1', 'block2', 'block3', 'block4', 'block5'];
      const byKey = {};
      anchorKeys.forEach(k => {
        const el = pane.querySelector('details[data-pe-edit-anchor="' + k + '"]');
        if (el) {
          byKey[k] = el;
          cards.push(el);
        }
      });
      const directTarget = byKey[anchorKey] || cards[0] || null;
      cards.forEach(el => {
        el.open = (el === directTarget);
      });
      if (options.scrollIntoView && directTarget) {
        scrollPartnerAccordionIntoView(directTarget);
      }
      return directTarget;
    }
  }
  if (!cards.length) return null;
  const target = cards.find(el =>
    String((el.dataset && el.dataset.peSection) || '') === secKey ||
    String((el.dataset && el.dataset.peEditAnchor) || '') === anchorKey
  ) || cards[0];
  cards.forEach(el => {
    el.open = (el === target);
  });
  if (target) {
    triggerPartnerAccordionHighlight(target);
  }
  if (options.scrollIntoView && target) {
    scrollPartnerAccordionIntoView(target);
  }
  return target;
}

function bindPartnerExclusiveAccordions() {
  const container = $('#pe-sec-landing');
  if (!container || container.dataset.exclusiveBound === '1') return;
  container.dataset.exclusiveBound = '1';
  container.addEventListener('click', ev => {
    const summary = ev.target && ev.target.closest ? ev.target.closest('summary.pe-acc-summary') : null;
    if (!summary) return;
    const card = summary.parentElement;
    if (!card || !card.matches || !card.matches('details.pe-acc-card')) return;
    ev.preventDefault();
    const wasOpen = !!card.open;
    const cards = Array.from(container.querySelectorAll('details.pe-acc-card'));
    if (wasOpen) {
      card.open = false;
      return;
    }
    cards.forEach(el => {
      el.open = (el === card);
    });
    scrollPartnerAccordionIntoView(card);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => scrollPartnerAccordionIntoView(card));
    }
  });
}

function applyPartnerModeScrollAnchor(tabKey, toMode, anchorInfo) {
  const tab = normalizePartnerEditTabKey(tabKey);
  const mode = (toMode === 'edit') ? 'edit' : 'preview';
  const info = anchorInfo || {};
  const vp = getPartnerScrollContainer();
  if (!vp) return { ok: false, scrollTop: 0 };

  const vpRect = (typeof vp.getBoundingClientRect === 'function') ? (vp.getBoundingClientRect() || { top: 0, height: 600 }) : { top: 0, height: 600 };
  const vpTop = Number(vpRect.top) || 0;
  const vpH = Math.max(120, Number(vpRect.height) || Number(vp.clientHeight) || 600);
  const barOffset = getPartnerControlBarOffset();
  const anchorKey = String(info.anchorKey || '').trim();
  const withinRatio = Math.max(0, Math.min(1, Number(info.withinRatio) || 0));

  if (mode === 'edit') {
    const pane = $('#pe-edit-' + tab);
    if (tab === 'tab1') {
      if (anchorKey === 'thumb' && withinRatio < 0.25) {
        openExclusivePartnerAccordion('thumb');
        return { ok: true, anchorKey: 'thumb', scrollTop: setPartnerScrollTopInstant(vp, 0) };
      }
      const openKey = (anchorKey === 'landing') ? 'block1' : (anchorKey || 'thumb');
      openExclusivePartnerAccordion(openKey);
      let targetEl = null;
      if (pane && pane.querySelector && anchorKey) {
        if (anchorKey === 'landing') {
          targetEl = $('#pe-edit-title-landing') || pane.querySelector('[data-pe-edit-anchor="landing"]') || pane.querySelector('[data-pe-edit-anchor="block1"]');
        } else if (anchorKey === 'thumb') {
          targetEl = $('#pe-edit-title-thumb') || pane.querySelector('[data-pe-edit-anchor="thumb"]');
        } else {
          targetEl = pane.querySelector('details[data-pe-edit-anchor="' + anchorKey + '"]') || pane.querySelector('[data-pe-edit-anchor="' + anchorKey + '"]');
        }
      }
      if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
        const tRect = targetEl.getBoundingClientRect() || { top: 0 };
        const nextTop = (Number(vp.scrollTop) || 0) + ((Number(tRect.top) || 0) - vpTop) - barOffset;
        return { ok: true, anchorKey, scrollTop: setPartnerScrollTopInstant(vp, nextTop) };
      }
    } else if (pane && pane.querySelector && anchorKey) {
      const targetEl = pane.querySelector('[data-pe-edit-anchor="' + anchorKey + '"]');
      if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
        const tRect = targetEl.getBoundingClientRect() || { top: 0 };
        const nextTop = (Number(vp.scrollTop) || 0) + ((Number(tRect.top) || 0) - vpTop) - barOffset;
        return { ok: true, anchorKey, scrollTop: setPartnerScrollTopInstant(vp, nextTop) };
      }
    }
  } else {
    if (tab === 'tab1') {
      const anchors = ST.selfEdit.previewAnchors || {};
      const sectionOffsets = ST.selfEdit.previewSectionOffsets || {};
      let mappedKey = anchorKey;
      if (mappedKey === 'photos') {
        mappedKey = normalizePartnerPhotoAnchorKey(ST.selfEdit.lastReplacedPhotoAnchor || 'block4');
        if (!anchors[mappedKey] && typeof sectionOffsets['sec' + mappedKey.slice(5)] !== 'number') {
          mappedKey = (anchors.block4 || typeof sectionOffsets.sec4 === 'number') ? 'block4' : ((anchors.block1 || typeof sectionOffsets.sec1 === 'number') ? 'block1' : 'thumb');
        }
      } else if (mappedKey === 'landing') {
        mappedKey = 'block1';
      }
      if (mappedKey === 'thumb' && withinRatio < 0.25) {
        return { ok: true, anchorKey: 'thumb', scrollTop: setPartnerScrollTopInstant(vp, 0) };
      }
      const secKey = mappedKey === 'thumb' ? 'thumb' : (mappedKey.indexOf('block') === 0 ? ('sec' + mappedKey.slice(5)) : mappedKey);
      const targetAnchor = (mappedKey && anchors[mappedKey]) ? anchors[mappedKey] : null;
      const targetOffset = (typeof sectionOffsets[secKey] === 'number')
        ? sectionOffsets[secKey]
        : (targetAnchor && typeof targetAnchor.top === 'number' ? targetAnchor.top : null);
      if (typeof targetOffset === 'number') {
        const iframe = $('#pe-landing-mirror-iframe');
        const iframeRect = (iframe && typeof iframe.getBoundingClientRect === 'function') ? (iframe.getBoundingClientRect() || { top: vpTop }) : { top: vpTop };
        const peTopBar = $('#pe-top-control-bar');
        const topBarBottom = (peTopBar && typeof peTopBar.getBoundingClientRect === 'function')
          ? (Number((peTopBar.getBoundingClientRect() || {}).bottom) || (vpTop + barOffset))
          : (vpTop + barOffset);
        const targetViewportY = (Number(iframeRect.top) || 0) + targetOffset;
        const desiredViewportY = topBarBottom + 10;
        const nextTop = (Number(vp.scrollTop) || 0) + (targetViewportY - desiredViewportY);
        return { ok: true, anchorKey: mappedKey, scrollTop: setPartnerScrollTopInstant(vp, nextTop) };
      }
    } else {
      const pane = $('#pe-preview-' + tab);
      if (pane && pane.querySelector && anchorKey) {
        const targetEl = pane.querySelector('[data-pe-preview-anchor="' + anchorKey + '"]');
        if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
          const tRect = targetEl.getBoundingClientRect() || { top: 0 };
          const nextTop = (Number(vp.scrollTop) || 0) + ((Number(tRect.top) || 0) - vpTop) - barOffset;
          return { ok: true, anchorKey, scrollTop: setPartnerScrollTopInstant(vp, nextTop) };
        }
      }
    }
  }

  // Fallback: proportional scroll ratio
  if (typeof info.scrollRatio === 'number' && info.scrollRatio > 0) {
    const maxScroll = Math.max(0, (Number(vp.scrollHeight) || vpH) - vpH);
    const nextTop = Math.round(maxScroll * Math.max(0, Math.min(1, info.scrollRatio)));
    return { ok: true, anchorKey: anchorKey || 'ratio_fallback', scrollTop: setPartnerScrollTopInstant(vp, nextTop) };
  }
  return { ok: true, anchorKey: anchorKey || 'top', scrollTop: setPartnerScrollTopInstant(vp, 0) };
}

function normalizePartnerJumpSectionAnchor(sec) {
  const s = String(sec || '').trim().toLowerCase();
  if (s === 'thumb') return 'thumb';
  if (/^sec[1-5]$/.test(s)) return 'block' + s.slice(3);
  if (/^block[1-5]$/.test(s)) return s;
  return 'thumb';
}

function jumpToPartnerEditSection(sectionKey) {
  const anchorKey = normalizePartnerJumpSectionAnchor(sectionKey);
  ST.selfEdit.activeTab = 'tab1';
  const tabSelect = $('#pe-tab-select');
  if (tabSelect && tabSelect.value !== 'tab1_landing') tabSelect.value = 'tab1_landing';
  setPartnerEditViewMode('edit', { skipScrollSync: true });
  openExclusivePartnerAccordion(anchorKey);
  applyPartnerModeScrollAnchor('tab1', 'edit', { tab: 'tab1', fromMode: 'preview', anchorKey: anchorKey, withinRatio: 0 });
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => applyPartnerModeScrollAnchor('tab1', 'edit', { tab: 'tab1', fromMode: 'preview', anchorKey: anchorKey, withinRatio: 0 }));
  }
  return { ok: true, tab: 'tab1', mode: 'edit', anchorKey };
}

function scrollPartnerPreviewToPhoneFrame(sectionKey) {
  const vp = getPartnerScrollContainer();
  if (!vp) return { ok: false, scrollTop: 0 };
  const iframe = $('#pe-landing-mirror-iframe');
  const vpRect = (typeof vp.getBoundingClientRect === 'function') ? (vp.getBoundingClientRect() || { top: 0 }) : { top: 0 };
  const iframeRect = (iframe && typeof iframe.getBoundingClientRect === 'function') ? (iframe.getBoundingClientRect() || { top: vpRect.top }) : { top: vpRect.top };
  const pBox = ST.selfEdit.phoneFrameBox;
  const offsets = ST.selfEdit.previewSectionOffsets || {};
  const sec = String(sectionKey || 'sec1').trim();
  const localTop = (pBox && typeof pBox.top === 'number' && pBox.top > 0)
    ? pBox.top
    : (typeof offsets[sec] === 'number' ? offsets[sec] : (typeof offsets.sec1 === 'number' ? offsets.sec1 : 260));
  const barOffset = getPartnerControlBarOffset();
  const targetTop = Math.max(0, Math.round((Number(vp.scrollTop) || 0) + ((Number(iframeRect.top) || 0) + localTop - (Number(vpRect.top) || 0)) - barOffset - 4));
  setPartnerScrollTopInstant(vp, targetTop);
  return { ok: true, scrollTop: targetTop };
}

function handlePartnerPreviewIframeMessage(e) {
  if (!e || !isAllowedPartnerPreviewMessageOrigin(e.origin)) return false;
  const d = e.data || {};
  const expIframe = $('#pe-exp-landing-iframe');
  const thumbIframe = $('#pe-thumb-mirror-iframe');
  const isFromExpIframe = !!(expIframe && expIframe.contentWindow && e.source === expIframe.contentWindow);
  const isFromThumbIframe = !!(d.thumbOnly === true || (thumbIframe && thumbIframe.contentWindow && e.source === thumbIframe.contentWindow));

  if (d.type === 'GMT_PARTNER_IFRAME_INTERACT') {
    if (typeof closePartnerTeamActorBarIfOpen === 'function') closePartnerTeamActorBarIfOpen();
    if (d.pendingTarget && typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.dockOpen) {
      PE_INLINE_STATE.switchingTargetUntil = Date.now() + 450;
      if (typeof clearVisualViewportRealignTimers === 'function') clearVisualViewportRealignTimers();
    }
    return true;
  }
  if (d.type === 'GMT_PARTNER_INLINE_BLANK_TAP') {
    if (typeof closePartnerTeamActorBarIfOpen === 'function') closePartnerTeamActorBarIfOpen();
    if (typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.dockOpen) {
      finishLiveFieldDockOnOutsideExit();
    }
    return true;
  }
  if (d.type === 'GMT_PARTNER_THUMB_CLICK') {
    if (typeof closePartnerTeamActorBarIfOpen === 'function') closePartnerTeamActorBarIfOpen();
    if (typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.enabled) return true;
    goPartnerSimStep('step2_landing');
    return true;
  }
  if (d.type === 'GMT_PARTNER_PHOTO_DATA' && (d.slot || d.slotKey) && d.dataUrl) {
    if (typeof closePartnerTeamActorBarIfOpen === 'function') closePartnerTeamActorBarIfOpen();
    if (ST.selfEdit && ST.selfEdit.adminPreview) {
      openAdminReadOnlyPreviewModal();
      return true;
    }
    const slotKey = String(d.slot || d.slotKey).trim();
    const dataUrl = String(d.dataUrl).trim();
    const kb = Number(d.kb) || Math.max(1, Math.round((dataUrl.length * 3 / 4) / 1024));
    ST.selfEdit.replacedPhotos[slotKey] = dataUrl;
    if (!ST.selfEdit.photoUploadMeta || typeof ST.selfEdit.photoUploadMeta !== 'object') {
      ST.selfEdit.photoUploadMeta = {};
    }
    ST.selfEdit.photoUploadMeta[slotKey] = {
      changed: true,
      partnerUploaded: true,
      kb: kb,
      zoom: 100,
      scale: 1,
      pos_x: 50,
      pos_y: 50
    };
    ST.selfEdit.lastReplacedPhotoAnchor = normalizePartnerPhotoAnchorKey(slotKey);
    renderPartnerSelfEditPhotos();
    recordPinEditChange('photos.' + slotKey, dataUrl, {
      kind: 'photo',
      label: getHumanLabelForEditKey('photos.' + slotKey) || d.label || '사진'
    });
    showBotToast('📷 사진을 바로 교체했어요 (' + kb + 'KB 자동 최적화)');
    return true;
  }
  if (d.type === 'GMT_PARTNER_PICK_PHOTO' && d.slotKey) {
    if (typeof closePartnerTeamActorBarIfOpen === 'function') closePartnerTeamActorBarIfOpen();
    triggerPartnerDirectPhotoPick(d.slotKey);
    return true;
  }
  if ((d.type === 'GMT_PARTNER_INLINE_TAP' || d.type === 'GMT_PARTNER_INLINE_SELECT' || d.type === 'GMT_PARTNER_PIN_TAP') && d.targetKey) {
    if (typeof closePartnerTeamActorBarIfOpen === 'function') closePartnerTeamActorBarIfOpen();
    openLiveFieldDock(d.targetKey, {
      kind: d.kind || 'text',
      label: d.label || '',
      blockStep: d.blockStep || 0,
      currentValue: d.currentValue,
      elRect: d.elRect || null
    });
    return true;
  }
  if (d.type === 'GMT_PARTNER_INLINE_MEMO_TAP') {
    if (typeof closePartnerTeamActorBarIfOpen === 'function') closePartnerTeamActorBarIfOpen();
    openLiveFieldDock('memo.' + (d.memoKind || 'design'), {
      kind: 'memo',
      label: d.label || '아이콘·디자인 요청 메모',
      prefix: d.prefix || '',
      elRect: d.elRect || null
    });
    return true;
  }
  if (d.type === 'GMT_PARTNER_INLINE_SCROLL_TO' && typeof d.top === 'number') {
    if (!PE_INLINE_STATE.dockOpen) {
      scrollPartnerContainerToIframeElement(d.top, d.height || 40);
    }
    return true;
  }
  if (d.type === 'GMT_PARTNER_PREVIEW_READY') {
    const isInlineOn = !!(typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.enabled);
    if (isFromThumbIframe) {
      ST.selfEdit.thumbMirrorReady = true;
      if (ST.selfEdit.campaign) postPartnerThumbPreviewRender();
      if (isInlineOn || !ST.selfEdit.campaign) syncInlineEditSkinToIframes({ thumbOnly: true });
      return true;
    }
    if (isFromExpIframe) {
      PE_EXP_STATE.iframeReady = true;
      if (ST.selfEdit.campaign) postPartnerExpLandingMirror();
      return true;
    }
    ST.selfEdit.mirrorReady = true;
    if (ST.selfEdit.campaign) {
      advancePartnerMirrorLoadingBar(76, '실물 썸네일과 신청페이지를 렌더링하는 중입니다...');
      postPartnerPreviewRender();
    }
    if (isInlineOn || !ST.selfEdit.campaign) syncInlineEditSkinToIframes({ mainOnly: true });
    return true;
  }
  if (d.type === 'GMT_PARTNER_SIM_APPLY_CLICK') {
    if (typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.enabled) {
      openLiveFieldDock('landing.apply_btn_text', { label: '신청 버튼명', kind: 'text' });
      return true;
    }
    openDemoKakaoLoginSheet();
    return true;
  }
  if (d.type === 'gmt_partner_jump_edit_section') {
    setPartnerInlineEditSkin(true);
    return true;
  }
  if (d.type === 'GMT_PARTNER_PREVIEW_SCROLL_PHONE') {
    scrollPartnerPreviewToPhoneFrame(d.section || 'sec1');
    return true;
  }
  if (d.type === 'GMT_PARTNER_PREVIEW_HEIGHT') {
    const wantInlineOn = !!(typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.active);
    if (isFromThumbIframe) {
      if (typeof d.inlineEditActive !== 'boolean' || d.inlineEditActive !== wantInlineOn) {
        sendInlineEditMode({ thumbOnly: true });
      }
      return true;
    }
    if (isFromExpIframe) {
      const eh = Math.max(380, Math.ceil(Number(d.height) || 430));
      const prevEh = parseInt((expIframe && expIframe.style && expIframe.style.height) || '0', 10) || 0;
      if (!prevEh || Math.abs(eh - prevEh) > 2) {
        expIframe.style.height = eh + 'px';
      }
      return true;
    }
    if (d.rendered === false && !ST.selfEdit.campaign) {
      return true;
    }
    const h = Math.max(320, Math.ceil(Number(d.height) || 600));
    const iframe = $('#pe-landing-mirror-iframe');
    if (iframe && iframe.style) {
      const prevH = parseInt(iframe.style.height || '0', 10) || 0;
      if (!prevH || Math.abs(h - prevH) > 2) {
        iframe.style.height = h + 'px';
      }
    }
    if (typeof d.inlineEditActive !== 'boolean' || d.inlineEditActive !== wantInlineOn) {
      syncInlineEditSkinToIframes({ mainOnly: true });
    }
    if (d.phoneFrameBox && typeof d.phoneFrameBox === 'object') {
      ST.selfEdit.phoneFrameBox = d.phoneFrameBox;
    }
    if (d.sectionOffsets && typeof d.sectionOffsets === 'object') {
      ST.selfEdit.previewSectionOffsets = d.sectionOffsets;
    }
    if (d.anchors && typeof d.anchors === 'object') {
      ST.selfEdit.previewAnchors = d.anchors;
    } else if (d.sectionOffsets && typeof d.sectionOffsets === 'object') {
      const synth = {};
      if (typeof d.sectionOffsets.thumb === 'number') synth.thumb = { top: d.sectionOffsets.thumb, height: 220 };
      for (let step = 1; step <= 5; step++) {
        const off = d.sectionOffsets['sec' + step];
        if (typeof off === 'number') synth['block' + step] = { top: off, height: 240 };
      }
      ST.selfEdit.previewAnchors = synth;
    }
    if (ST.selfEdit.campaign || d.rendered !== false) {
      finishPartnerMirrorLoadingBar();
    }
    const pending = ST.selfEdit.pendingPreviewScrollAnchor;
    if (pending && pending.tab === 'tab1' && ST.selfEdit.activeTab === 'tab1' && ST.selfEdit.viewMode === 'preview') {
      if ((Date.now() - (pending.ts || 0)) < 1500) {
        applyPartnerModeScrollAnchor('tab1', 'preview', pending);
      }
      ST.selfEdit.pendingPreviewScrollAnchor = null;
    }
    syncPartnerGmtPreviewBarPosition();
    return true;
  }
  return false;
}

function renderPartnerPreviewTab2(liveCampaign) {
  const box = $('#pe-preview-tab2');
  if (!box) return;
  const c = liveCampaign || buildLivePartnerPreviewCampaign();
  const t1 = c.tab1_basic_settings || {};
  const formObj = c.tab3_application_form || c.tab2_application_form || {};
  const qs = Array.isArray(formObj.questions) ? formObj.questions : [];
  const formTitle = String(formObj.form_title || t1.title_30chars || '간편 신청하기').trim();
  const formGuide = String(formObj.form_guide_text || t1.description || '아래 내용을 확인하시고 간편하게 신청해 주세요.').trim();
  const applyTxt = String(t1.apply_btn_text || '무료 신청하기').trim();

  const qHtml = qs.length
    ? qs.map((q, qi) => {
        const opts = Array.isArray(q.options) ? q.options : [];
        const qTitle = String(q.question_text || q.question || ('질문 ' + (qi + 1))).trim();
        const isReq = q.required !== false;
        return '<div class="pe-mfp-q" data-pe-preview-anchor="form_q_' + qi + '">' +
          '<div class="pe-mfp-q-lbl">Q' + (qi + 1) + '. ' + esc(qTitle) + (isReq ? ' <span style="color:#DC2626">*</span>' : '') + '</div>' +
          (opts.length
            ? opts.map(op => {
                const txt = (typeof op === 'object' && op) ? (op.answer_text || op.text || '') : String(op || '');
                return '<div class="pe-mfp-opt"><span class="pe-mfp-radio" aria-hidden="true"></span><span>' + esc(txt) + '</span></div>';
              }).join('')
            : '<div class="pe-mfp-mock-in">고객이 직접 답변을 입력하는 칸입니다</div>') +
        '</div>';
      }).join('')
    : '<div class="pe-mfp-q"><div style="font-size:13.5px;color:#475569;line-height:1.5">✨ 추가 사전 질문 없이 <b>이름·연락처</b>만으로 3초 간편 신청이 진행됩니다.</div></div>';

  box.innerHTML =
    '<div class="pe-mobile-form-preview">' +
      '<div class="pe-mfp-head" data-pe-preview-anchor="form_head">' +
        '<div class="pe-mfp-head-top">' +
          '<h4 class="pe-mfp-title">' + esc(formTitle) + '</h4>' +
        '</div>' +
        '<p class="pe-mfp-guide">' + esc(formGuide) + '</p>' +
        '<div class="pe-mfp-req">* 표시는 필수 입력 항목입니다</div>' +
      '</div>' +
      '<div class="pe-mfp-body">' +
        '<div class="pe-mfp-q">' +
          '<div class="pe-mfp-q-lbl">이름 <span style="color:#DC2626">*</span></div>' +
          '<div class="pe-mfp-mock-in">홍길동 (카카오 자동 입력)</div>' +
        '</div>' +
        '<div class="pe-mfp-q">' +
          '<div class="pe-mfp-q-lbl">연락처 <span style="color:#DC2626">*</span></div>' +
          '<div class="pe-mfp-mock-in">010-1234-5678 (카카오 자동 입력)</div>' +
        '</div>' +
        qHtml +
      '</div>' +
      '<div class="pe-mfp-foot">' +
        '<div style="font-size:12.5px;color:#475569">☑ [필수] 개인정보 수집 및 이용 동의</div>' +
        '<button type="button" class="pe-mfp-cta" tabindex="-1">' + esc(applyTxt) + '</button>' +
      '</div>' +
    '</div>';
}

function collectPreviewMessagesForAlimScope(scope, liveCampaign) {
  const c = liveCampaign || buildLivePartnerPreviewCampaign();
  const extracted = PartnerEditHelper ? PartnerEditHelper.extractAlimtalkSlots(c) : [];
  const scopeSlots = extracted.filter(sl => (sl.scope || (sl.slotId === 'tab3' ? 'tab3' : '')) === scope);
  const items = scopeSlots.map((sl, idx) => ({
    label: sl.label || '',
    timingLabel: formatPartnerTimingLabel(sl.timing, scope, idx),
    headerText: sl.headerText || '알림톡 도착',
    image: sl.fixedImage || '',
    bodyText: PartnerEditHelper
      ? PartnerEditHelper.renderAlimtalkPreviewText(sl.fixedBody, sl.variables, sl.sheetFallbacks)
      : (sl.fixedBody || ''),
    buttons: Array.isArray(sl.fixedButtons) ? sl.fixedButtons : [],
    isAlimtalk: true
  }));

  // 비알림톡(광고/브랜드메시지) 회차가 있는 경우에도 보기 모드에서는 실물 카톡 말풍선으로 함께 표시
  if (!items.length && scope === 'tab4') {
    const seq4 = (c.tab4_interval_messages && Array.isArray(c.tab4_interval_messages.sequence)) ? c.tab4_interval_messages.sequence : [];
    seq4.forEach((msg, mi) => {
      const branches = Array.isArray(msg && msg.branches) ? msg.branches : [];
      branches.forEach((br, bi) => {
        if (!br) return;
        const bodyRaw = br.body_text_400chars || br.template_body || '';
        if (!bodyRaw && !(br.cards_800x600 && br.cards_800x600.length)) return;
        const bodyTxt = PartnerEditHelper ? PartnerEditHelper.renderAlimtalkPreviewText(bodyRaw, br.variables || {}, br.sheet_fallback_strings || {}) : bodyRaw;
        items.push({
          label: '④ 며칠뒤 ' + (mi + 1) + '회차' + (branches.length > 1 ? (' · ' + (br.condition_desc || ('분기 ' + (bi + 1)))) : ''),
          timingLabel: formatPartnerTimingLabel(msg.timing, 'tab4', mi),
          headerText: msg.template_type === 'ALIMTALK' ? '알림톡 도착' : '카카오톡 메시지',
          image: br.template_image || br.image_base64 || '',
          bodyText: bodyTxt || '(카드형 메시지 구성)',
          buttons: Array.isArray(br.buttons) ? br.buttons : [],
          isAlimtalk: msg.template_type === 'ALIMTALK'
        });
      });
    });
  }
  if (!items.length && scope === 'tab5') {
    const list5 = Array.isArray(c.tab5_date_messages) ? c.tab5_date_messages : [];
    list5.forEach((msg, mi) => {
      const branches = Array.isArray(msg && msg.branches) ? msg.branches : [];
      branches.forEach((br, bi) => {
        if (!br) return;
        const bodyRaw = br.body_text_400chars || br.template_body || '';
        if (!bodyRaw && !(br.cards_800x600 && br.cards_800x600.length)) return;
        const bodyTxt = PartnerEditHelper ? PartnerEditHelper.renderAlimtalkPreviewText(bodyRaw, br.variables || {}, br.sheet_fallback_strings || {}) : bodyRaw;
        items.push({
          label: '⑤ 날짜지정 ' + (mi + 1) + '회차' + (branches.length > 1 ? (' · ' + (br.condition_desc || ('분기 ' + (bi + 1)))) : ''),
          timingLabel: formatPartnerTimingLabel(msg.send_datetime, 'tab5', mi),
          headerText: msg.template_type === 'ALIMTALK' ? '알림톡 도착' : '카카오톡 메시지',
          image: br.template_image || br.image_base64 || '',
          bodyText: bodyTxt || '(카드형 메시지 구성)',
          buttons: Array.isArray(br.buttons) ? br.buttons : [],
          isAlimtalk: msg.template_type === 'ALIMTALK'
        });
      });
    });
  }
  return items;
}

function renderPartnerPreviewAlimtalkTab(scope, liveCampaign) {
  const box = $('#pe-preview-' + scope);
  if (!box) return;
  const c = liveCampaign || buildLivePartnerPreviewCampaign();
  const channelNm = String((c.tab1_basic_settings && c.tab1_basic_settings.channel_name) || (c.meta && c.meta.brand_name) || '우리 채널').trim();
  const msgs = collectPreviewMessagesForAlimScope(scope, c);

  if (!msgs.length) {
    const emptyText = scope === 'tab5'
      ? '설정된 날짜지정 알림톡이 없습니다'
      : (scope === 'tab4' ? '설정된 며칠뒤 알림톡이 없습니다' : '설정된 신청직후 첫 알림톡이 없습니다');
    box.innerHTML =
      '<div class="hub-empty">' +
        '<b>' + esc(emptyText) + '</b><br>' +
        '<span style="font-size:13.5px;color:#64748B">발송 메시지 추가·변경이 필요하시면 하단 [+ 매니저에게 추가 요청 메모 (선택)]에 남겨주세요.</span>' +
      '</div>';
    return;
  }

  box.innerHTML =
    '<div class="pe-kk-stage">' +
      msgs.map((m, mi) =>
        '<div class="pe-kk-timing-pill">' + esc(m.timingLabel) + '</div>' +
        '<div class="pe-kk-msg-wrap" data-pe-preview-anchor="alim_' + mi + '">' +
          '<div class="pe-kk-sender"><span class="pe-kk-sender-left"><span>💬 ' + esc(channelNm) + '</span>' + (m.label ? ('<span style="font-weight:600;color:#475569">· ' + esc(m.label) + '</span>') : '') + '</span></div>' +
          '<div class="pe-kk-card">' +
            '<div class="pe-kk-bar"><span>' + (m.isAlimtalk ? '알림톡 도착' : '카카오톡 안내') + '</span><span>' + esc(m.headerText || '안내') + '</span></div>' +
            (m.image ? ('<img src="' + esc(m.image) + '" style="width:100%;max-height:170px;object-fit:cover;display:block" alt="알림톡 상단 이미지">') : '') +
            '<div class="pe-kk-body">' + esc(m.bodyText || '') + '</div>' +
            (m.buttons && m.buttons.length
              ? ('<div class="pe-kk-btns">' + m.buttons.map(bt => '<div class="pe-kk-btn-locked">' + esc(bt.name || '상세 안내') + '</div>').join('') + '</div>')
              : '') +
          '</div>' +
        '</div>'
      ).join('') +
    '</div>';
}

function renderPartnerEditAlimtalkScope(scope) {
  const box = $('#pe-sec-alim-' + scope);
  if (!box) return;
  const allSlots = Array.isArray(ST.selfEdit.alimtalkSlots) ? ST.selfEdit.alimtalkSlots : [];
  const indexedSlots = [];
  allSlots.forEach((sl, si) => {
    const slScope = sl.scope || (sl.slotId === 'tab3' ? 'tab3' : '');
    if (slScope === scope) indexedSlots.push({ sl, si });
  });

  if (!indexedSlots.length) {
    const emptyMsg = scope === 'tab5'
      ? '설정된 날짜지정 알림톡이 없습니다'
      : (scope === 'tab4' ? '설정된 며칠뒤 알림톡이 없습니다' : '설정된 신청직후 첫 알림톡이 없습니다');
    box.innerHTML =
      '<div class="hub-empty">' +
        '<b>' + esc(emptyMsg) + '</b><br>' +
        '<span style="font-size:13.5px;color:#64748B">알림톡 추가 또는 문구 변경 요청은 하단 [+ 매니저에게 추가 요청 메모 (선택)]을 이용해 주세요.</span>' +
      '</div>';
    return;
  }

  box.innerHTML = indexedSlots.map(({ sl, si }, localIdx) => {
    const previewTxt = PartnerEditHelper
      ? PartnerEditHelper.renderAlimtalkPreviewText(sl.fixedBody, sl.variables, sl.sheetFallbacks)
      : sl.fixedBody;
    const varFieldsHtml = (sl.variableNames && sl.variableNames.length)
      ? sl.variableNames.map(vn =>
          '<div class="pe-field">' +
            '<div class="pe-label-row"><label><code>#{' + esc(vn) + '}</code> 변수 값</label><span class="pe-guide">실시간 미리보기 반영</span></div>' +
            '<input type="text" class="pe-input" data-pe-alim-slot="' + si + '" data-pe-alim-var="' + esc(vn) + '" value="' + esc((sl.variables && sl.variables[vn]) || '') + '" placeholder="' + esc(vn) + ' 내용을 입력하세요">' +
          '</div>'
        ).join('')
      : '<div class="pe-guide" style="padding:8px 10px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;color:#92400E">🔒 수정 가능한 #{변수}가 없는 고정 템플릿입니다. 문구 변경이 필요하시면 하단 [+ 매니저에게 추가 요청 메모 (선택)]을 이용해 주세요.</div>';

    return '<div class="pe-card" data-pe-alim-card="' + si + '" data-pe-edit-anchor="alim_' + localIdx + '">' +
      '<h4 class="pe-card-title"><span>💬 ' + esc(sl.label) + '</span></h4>' +
      '<div class="pe-alim-lock-banner">🔒 카카오 승인 템플릿 고정 영역 (수정 불가) — 이미지 · 헤더 · 고정 본문 · 고정 버튼 잠금</div>' +
      '<div class="pe-alim-grid">' +
        '<div style="display:flex;flex-direction:column;gap:10px">' +
          '<div class="pe-field">' +
            '<div class="pe-label-row"><span>🔒 고정 템플릿 원문 (읽기 전용)</span></div>' +
            '<div class="pe-alim-locked-box" data-pe-alim-locked="' + si + '" aria-readonly="true">' + esc(sl.fixedBody || '(고정 본문)') + '</div>' +
          '</div>' +
          varFieldsHtml +
        '</div>' +
        '<div class="pe-kk-preview">' +
          '<div class="pe-kk-card">' +
            '<div class="pe-kk-bar"><span>알림톡 도착</span><span>🔒 ' + esc(sl.headerText || '승인 템플릿') + '</span></div>' +
            (sl.fixedImage ? ('<div style="position:relative"><img src="' + esc(sl.fixedImage) + '" style="width:100%;max-height:130px;object-fit:cover;display:block" alt="고정 템플릿 이미지"><span style="position:absolute;top:6px;right:6px;background:rgba(15,23,42,.72);color:#fff;font-size:11px;padding:2px 7px;border-radius:999px">🔒 고정 이미지</span></div>') : '') +
            '<div class="pe-kk-body" id="pe-alim-preview-' + si + '">' + esc(previewTxt) + '</div>' +
            (sl.fixedButtons && sl.fixedButtons.length
              ? ('<div class="pe-kk-btns">' + sl.fixedButtons.map(bt => '<div class="pe-kk-btn-locked">🔒 ' + esc(bt.name || '상세 안내') + '</div>').join('') + '</div>')
              : '') +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }).join('');

  $$('[data-pe-alim-var]', box).forEach(inp => {
    inp.addEventListener('input', () => {
      const si = Number(inp.dataset.peAlimSlot);
      const vn = inp.dataset.peAlimVar;
      const sl = ST.selfEdit.alimtalkSlots[si];
      if (!sl) return;
      if (!sl.variables) sl.variables = {};
      sl.variables[vn] = inp.value;
      const prevEl = $('#pe-alim-preview-' + si);
      if (prevEl && PartnerEditHelper) {
        prevEl.textContent = PartnerEditHelper.renderAlimtalkPreviewText(sl.fixedBody, sl.variables, sl.sheetFallbacks);
      }
      syncPartnerSelfEditDirtyState();
    });
  });
}

function refreshActivePartnerPreviewTab() {
  const step = normalizePartnerSimStepKey((typeof PE_SIM_STATE !== 'undefined' && PE_SIM_STATE.step) || 'step1_inflow');
  const live = buildLivePartnerPreviewCampaign();
  if (step === 'step1_inflow') {
    renderPartnerStepInflow(live);
  } else if (step === 'step2_landing') {
    postPartnerPreviewRender();
    syncPartnerGmtPreviewBar();
  } else if (step === 'step3_form') {
    renderPartnerStepForm(live);
  } else if (step === 'step4_series') {
    renderPartnerStepSeries(live);
  }
}

/* ═══════════════ V8.2 원클릭 고객 여정 4단계 시뮬레이터 · 작업 이력 바 · 구역 수정 바텀시트 + 번호 칩 바구니 ═══════════════ */
const PE_PIN_CIRCLE_NUMS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳'];
function formatPinCircleNum(n) {
  const num = Number(n) || 0;
  if (num >= 1 && num <= PE_PIN_CIRCLE_NUMS.length) return PE_PIN_CIRCLE_NUMS[num - 1];
  return num > 0 ? ('#' + num) : '';
}

const PE_SIM_STATE = {
  step: 'step1_inflow',
  inflowChannel: 'kakao', // 'kakao' | 'blog' | 'insta' | 'qr'
  actorExpanded: false,
  selectedAnswers: {},
  selectedBranch: 0,
  seriesPath: 'hot_attended', // V9.2/V9.4: 'hot_attended' | 'cold_missed'
  seriesStage: 'unified', // V9.2: 'unified' | 'instant' | 'interval' | 'date'
  seriesViewMode: 'simulation', // V9.4: 'simulation' (카톡 타임머신 기본) | 'all' (전체 한눈에)
  simCursor: 0,
  simBranchChoice: null, // null | 'hot_attended' | 'cold_missed'
  simPlaying: false,
  simTypingActive: false,
  simPlayTimer: null,
  simTypingTimer: null,
  timewarpActive: false,
  pendingJumpTarget: -1,
  timewarpFadeTimer: null,
  simChannelAdded: false,
  simChannelBannerTimer: null,
  miniPillTimer: null,
  summaryDrawerOpen: false,
  seriesStepCursor: 0,
  seriesShowAll: false,
  seriesAutoPlay: false,
  seriesTimer: null,
  seriesTwTimer: null,
  rescueActive: false,
  rescueStep: 0,
  selectedProspectPlan: 'Starter',
  submittingProspect: false
};
const PE_EXP_STATE = PE_SIM_STATE; // 하위 호환 별칭

const PE_PIN_STATE = {
  enabled: false,
  edits: {},
  order: [],
  sectionMemos: { design: '', form: '', series: '', general: '' },
  activeTargetKey: '',
  activeKind: 'text',
  activeLabel: ''
};

const PE_INLINE_STATE = {
  enabled: false,
  get active() { return !!this.enabled; },
  set active(v) { this.enabled = !!v; },
  dockOpen: false,
  activeKey: '',
  activeLabel: '',
  activeKind: 'text', // 'text' | 'badge' | 'badge_add' | 'memo'
  activeBadgeIdx: -1,
  activeStep: 'step1_inflow',
  beforeEditValue: '',
  dockSessionInitialValue: '',
  beforeEditBadges: null,
  memoPrefix: '',
  lastElRect: null,
  lastAutoApplySnapshot: null,
  autoApplySnackbarTimer: null,
  switchingTargetUntil: 0
};

const PE_SMART_HEADER_STATE = {
  lastScrollTop: 0,
  hidden: false,
  programmaticScrollUntil: 0
};

function markProgrammaticPhoneScroll(ms) {
  PE_SMART_HEADER_STATE.programmaticScrollUntil = Date.now() + (Number(ms) || 320);
}

function setSmartLandingHeaderHidden(hidden) {
  const header = $('#pe-unified-app-header');
  const step = normalizePartnerSimStepKey((typeof PE_SIM_STATE !== 'undefined' && PE_SIM_STATE.step) || 'step1_inflow');
  const nextHidden = !!(hidden && step === 'step2_landing');
  PE_SMART_HEADER_STATE.hidden = nextHidden;
  if (header && header.classList) {
    header.classList.toggle('is-scroll-hidden', nextHidden);
  }
  return nextHidden;
}

function handlePhoneViewportSmartHeaderScroll() {
  const vp = $('#pe-phone-scroll-viewport');
  const step = normalizePartnerSimStepKey((typeof PE_SIM_STATE !== 'undefined' && PE_SIM_STATE.step) || 'step1_inflow');
  if (!vp) return false;
  const curTop = Math.max(0, Number(vp.scrollTop) || 0);
  if (step !== 'step2_landing') {
    PE_SMART_HEADER_STATE.lastScrollTop = curTop;
    setSmartLandingHeaderHidden(false);
    return false;
  }
  if (Date.now() < PE_SMART_HEADER_STATE.programmaticScrollUntil) {
    PE_SMART_HEADER_STATE.lastScrollTop = curTop;
    return PE_SMART_HEADER_STATE.hidden;
  }
  const deltaY = curTop - PE_SMART_HEADER_STATE.lastScrollTop;
  if (curTop <= 12) {
    setSmartLandingHeaderHidden(false);
  } else if (deltaY > 6 && curTop > 48) {
    setSmartLandingHeaderHidden(true);
  } else if (deltaY < -6) {
    setSmartLandingHeaderHidden(false);
  }
  PE_SMART_HEADER_STATE.lastScrollTop = curTop;
  return PE_SMART_HEADER_STATE.hidden;
}

function clearPartnerSeriesTimers() {
  if (PE_SIM_STATE.seriesTimer) {
    try { clearTimeout(PE_SIM_STATE.seriesTimer); } catch (e) {}
    PE_SIM_STATE.seriesTimer = null;
  }
  if (PE_SIM_STATE.seriesTwTimer) {
    try { clearTimeout(PE_SIM_STATE.seriesTwTimer); } catch (e) {}
    PE_SIM_STATE.seriesTwTimer = null;
  }
}
function clearPartnerExpTimers() { clearPartnerSeriesTimers(); }

function isProspectTierForSelfEdit() {
  return resolvePartnerMemberTier(ST, ST.selfEdit && ST.selfEdit.campaign) === 'prospect';
}

function togglePartnerTeamActorBar(forceOpen) {
  PE_SIM_STATE.actorExpanded = (typeof forceOpen === 'boolean') ? forceOpen : !PE_SIM_STATE.actorExpanded;
  renderPartnerTeamActorBar();
  return PE_SIM_STATE.actorExpanded;
}

function closePartnerTeamActorBarIfOpen() {
  if (!PE_SIM_STATE.actorExpanded) return false;
  PE_SIM_STATE.actorExpanded = false;
  renderPartnerTeamActorBar();
  return true;
}

function renderPartnerTeamActorBar() {
  const bar = $('#pe-team-actor-bar');
  if (!bar) return;
  const rm = (ST.selfEdit && ST.selfEdit.rowMeta) || {};
  const tierNow = normalizeTier((ST.selfEdit && ST.selfEdit.adminPreview && ST.selfEdit.previewTier) || (ST.quota && ST.quota.tier) || '');
  const hasTeamActors = !!(rm.createdBy || rm.lastModifiedBy || rm.confirmedBy);
  const showBar = (tierNow === 'Pro' || !!(rm.channelName && (rm.lastModifiedBy || rm.confirmedBy || rm.createdBy))) && hasTeamActors;
  if (!showBar) {
    bar.hidden = true;
    bar.innerHTML = '';
    return;
  }
  const model = (PartnerEditHelper && typeof PartnerEditHelper.buildPartnerActorBarModel === 'function')
    ? PartnerEditHelper.buildPartnerActorBarModel(rm)
    : null;
  if (!model || !model.hasAny || !model.latest) {
    bar.hidden = true;
    bar.innerHTML = '';
    return;
  }
  const rolePillCls = r => (r === '운영자' ? 'is-op' : (r === '관리자' ? 'is-admin' : ''));
  const expanded = !!PE_SIM_STATE.actorExpanded;
  const lat = model.latest;
  const rowCount = Number(model.count) || (Array.isArray(model.rows) ? model.rows.length : 0);

  const rowsHtml = (model.rows || []).map(row =>
    '<div class="pe-actor-row" data-actor-key="' + esc(row.key) + '">' +
      '<span class="pe-actor-row-lbl">' + esc(row.label) + '</span>' +
      '<span class="pe-actor-role-pill ' + rolePillCls(row.role) + '">' + esc(row.roleBadge) + '</span>' +
      '<span class="pe-actor-row-name">' + esc(row.name) + '</span>' +
      '<span class="pe-actor-time">' + esc(row.time || '') + '</span>' +
    '</div>'
  ).join('');

  // V8.2: 펼침 시 상단 헤더를 '작업 이력 (N건)' + '닫기 ▴'로 전환하여 1행 중복 해소
  const metaParts = [];
  if (lat.actionLabel) metaParts.push(lat.actionLabel);
  if (lat.time) metaParts.push(lat.time);
  const collapsedLeftHtml =
    '<span class="pe-actor-summary-left">' +
      '<span>최근 작업 ·</span>' +
      '<span class="pe-actor-role-pill ' + rolePillCls(lat.role) + '">' + esc(lat.roleBadge) + '</span>' +
      '<span>' + esc(lat.name) + '</span>' +
      (metaParts.length ? ('<span class="pe-actor-time">(' + esc(metaParts.join(' · ')) + ')</span>') : '') +
    '</span>';
  const expandedLeftHtml =
    '<span class="pe-actor-summary-left">' +
      '<span>작업 이력 (' + rowCount + '건)</span>' +
    '</span>';

  bar.innerHTML =
    '<button type="button" class="pe-actor-summary-btn" id="btn-pe-actor-toggle" aria-expanded="' + (expanded ? 'true' : 'false') + '" aria-controls="pe-team-actor-list">' +
      (expanded ? expandedLeftHtml : collapsedLeftHtml) +
      '<span class="pe-actor-toggle-lbl">' + (expanded ? '닫기 ▴' : '이력 ▾') + '</span>' +
    '</button>' +
    '<div class="pe-team-actor-list" id="pe-team-actor-list"' + (expanded ? '' : ' hidden') + '>' + rowsHtml + '</div>';
  bar.hidden = false;
  const togBtn = $('#btn-pe-actor-toggle');
  if (togBtn) togBtn.onclick = () => togglePartnerTeamActorBar();
}

function getPartnerCampaignQuestions(camp) {
  const c = camp || buildLivePartnerPreviewCampaign() || {};
  const formObj = c.tab3_application_form || c.tab2_application_form || {};
  return Array.isArray(formObj.questions) ? formObj.questions.filter(Boolean) : [];
}

function getPartnerBrandDisplayName(camp) {
  const c = camp || buildLivePartnerPreviewCampaign() || {};
  const t1 = c.tab1_basic_settings || {};
  const rm = (ST.selfEdit && ST.selfEdit.rowMeta) || {};
  return String(
    rm.channelName ||
    (c.partner_info && c.partner_info.channel_name) ||
    (c.meta && c.meta.brand_name) ||
    t1.channel_name ||
    '고마워톡'
  ).trim() || '고마워톡';
}

function getPartnerBrandLogoSrc(camp) {
  const c = camp || buildLivePartnerPreviewCampaign() || {};
  return String(
    (c.brand_assets && c.brand_assets.logo_base64) ||
    (c.brand && (c.brand.logo || c.brand.logo_base64)) ||
    (c.partner_info && c.partner_info.logo_base64) ||
    ''
  ).trim();
}

function getPartnerBrandPrimaryColor(camp) {
  const c = camp || buildLivePartnerPreviewCampaign() || {};
  return String(
    (c.brand_assets && c.brand_assets.primary_color) ||
    (c.brand && c.brand.primary_color) ||
    (c.meta && c.meta.primary_color) ||
    '#182232'
  ).trim() || '#182232';
}

function buildPartnerVirtualLinkSlug(camp) {
  const brand = getPartnerBrandDisplayName(camp);
  const ascii = brand.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (ascii && ascii.length >= 2) return ascii.slice(0, 24);
  const koClean = brand.replace(/\s+/g, '').replace(/[^가-힣a-zA-Z0-9_-]/g, '');
  return koClean ? koClean.slice(0, 18) : 'gomawar_partner';
}

function syncStep3FormDropdownLabel(camp) {
  const opt = $('#pe-opt-step3-form');
  if (!opt) return;
  const qs = getPartnerCampaignQuestions(camp);
  opt.textContent = qs.length > 0 ? '신청폼' : '신청폼 (미사용 · 1초 접수)';
}

/* 순수 클라이언트 SVG QR 코드 생성기 (외부 유료 API 호출 0건) */
function buildClientQrSvg(dataText, sizePx) {
  const size = Number(sizePx) || 148;
  const N = 21;
  const mat = Array.from({ length: N }, () => Array(N).fill(0));
  const reserved = Array.from({ length: N }, () => Array(N).fill(false));
  const drawFinder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
        reserved[rr][cc] = true;
        if (r === -1 || r === 7 || c === -1 || c === 7) { mat[rr][cc] = 0; continue; }
        const on = (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        mat[rr][cc] = on ? 1 : 0;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, N - 7);
  drawFinder(N - 7, 0);
  for (let i = 8; i < N - 8; i++) {
    reserved[6][i] = true; mat[6][i] = (i % 2 === 0) ? 1 : 0;
    reserved[i][6] = true; mat[i][6] = (i % 2 === 0) ? 1 : 0;
  }
  const src = String(dataText || 'https://app.gomawartalk.co.kr/demo');
  let seed = 2166136261;
  for (let i = 0; i < src.length; i++) {
    seed ^= src.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (reserved[r][c]) continue;
      seed = (Math.imul(seed, 1664525) + 1013904223 + r * 31 + c * 17) >>> 0;
      mat[r][c] = ((seed >>> 24) & 1);
    }
  }
  const rects = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (mat[r][c]) rects.push('<rect x="' + (c + 1) + '" y="' + (r + 1) + '" width="1" height="1"/>');
    }
  }
  return '<svg class="pe-client-qr-svg" viewBox="0 0 ' + (N + 2) + ' ' + (N + 2) + '" width="' + size + '" height="' + size + '" role="img" aria-label="캠페인 QR 코드" xmlns="http://www.w3.org/2000/svg">' +
    '<rect width="' + (N + 2) + '" height="' + (N + 2) + '" fill="#FFFFFF"/>' +
    '<g fill="#111827">' + rects.join('') + '</g>' +
  '</svg>';
}


function renderPartnerStepInflow(liveCampaign) {
  const stage = $('#pe-inflow-stage');
  if (!stage) return;
  const c = liveCampaign || buildLivePartnerPreviewCampaign() || {};
  const t1 = c.tab1_basic_settings || {};
  const t1L = c.tab1_landing || {};
  const thumb = t1.thumbnail_500x280 || {};
  const brandName = getPartnerBrandDisplayName(c);
  const logoSrc = getPartnerBrandLogoSrc(c);
  const primaryCol = getPartnerBrandPrimaryColor(c);
  const slug = buildPartnerVirtualLinkSlug(c);
  const virtualUrl = 'app.gomawartalk.co.kr/' + slug;
  const blogFullUrl = 'https://app.gomawartalk.co.kr/' + slug + '/content/campaign';
  const titleTxt = String(t1L.admin_title || t1.title_30chars || thumb.headline || (brandName + ' 캠페인')).trim();
  const descTxt = String(t1.description || t1L.description || thumb.subtext || '여기를 눌러 자세한 안내를 확인해 보세요.').trim();
  const initialChar = brandName.charAt(0) || '고';
  let ch = PE_SIM_STATE.inflowChannel || 'kakao';
  if (ch === 'sns') ch = 'insta'; // 하위 호환
  PE_SIM_STATE.inflowChannel = ch;

  const vLinkUrlEl = $('#pe-virtual-link-url');
  if (vLinkUrlEl) vLinkUrlEl.textContent = '🔗 ' + virtualUrl;

  $$('#pe-inflow-channel-chips .pe-inflow-chip').forEach(btn => {
    const on = btn.dataset.inflowChannel === ch;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  // 조종석 실제 500×280 #thumb 미러링 iframe 마크업 (V10.4 캐시 버스터 &v=10.4 · 미연동 맛보기 모드에서는 고급 블러 잠금 카드 노출)
  const thumbMirrorHtml = ST.isUnlinkedTeaserMode
    ? ('<div class="pe-thumb-mirror-box" data-thumb-mirror="1" data-teaser-blur="1">' +
        buildExpertBlurLockCardHtml({ slot: 'thumbnail', compact: true }) +
      '</div>')
    : ('<div class="pe-thumb-mirror-box" data-thumb-mirror="1">' +
        '<iframe id="pe-thumb-mirror-iframe" class="pe-thumb-mirror-iframe" src="LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=10.4" scrolling="no" title="조종석 실물 썸네일 미리보기"></iframe>' +
      '</div>');

  const prevCh = stage.dataset ? stage.dataset.renderedChannel : '';
  const needsThumbIframe = (ch === 'kakao' || ch === 'blog');
  const bindInflowInlineTextClicks = container => {
    if (!container || typeof container.querySelectorAll !== 'function') return;
    container.querySelectorAll('[data-pe-key]').forEach(el => {
      el.onclick = ev => {
        if (!PE_INLINE_STATE.active) return;
        if (ev && ev.preventDefault) ev.preventDefault();
        if (ev && ev.stopPropagation) ev.stopPropagation();
        openLiveFieldDock(el.getAttribute('data-pe-key'), {
          label: el.getAttribute('data-pe-label') || '',
          kind: el.getAttribute('data-pe-kind') || 'text'
        });
      };
    });
  };

  if (ch === 'kakao') {
    stage.innerHTML =
      '<div class="pe-inflow-kk-room">' +
        '<div class="pe-kk-date-capsule">' + esc(formatKoreanDateCapsule()) + '</div>' +
        '<div class="pe-kk-send-row">' +
          '<span class="pe-kk-send-time">오전 10:00</span>' +
          '<div class="pe-inflow-kk-card" id="pe-inflow-kakao-card" role="button" tabindex="0">' +
            thumbMirrorHtml +
            '<div class="pe-inflow-kk-meta">' +
              '<div class="pe-inflow-kk-title" data-pe-key="landing.admin_title" data-pe-label="기본 제목 (30자 제한)" data-pe-kind="text">' + esc(titleTxt) + '</div>' +
              '<div class="pe-inflow-kk-desc" data-pe-key="landing.description" data-pe-label="공유 설명문구" data-pe-kind="text">' + esc(descTxt) + '</div>' +
              '<div class="pe-inflow-kk-domain"><span>app.gomawartalk.co.kr</span><span>열어보기 ›</span></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<p class="pe-inflow-guide">단톡방·지인에게 링크만 보내면 이렇게 뜹니다 · 카드를 눌러 열어보세요</p>' +
      '</div>';
    if ($('#pe-inflow-kakao-card')) {
      bindInflowInlineTextClicks($('#pe-inflow-kakao-card'));
      $('#pe-inflow-kakao-card').onclick = e => {
        if (PE_INLINE_STATE.active) {
          const hit = e && e.target && e.target.closest && e.target.closest('[data-pe-key]');
          if (hit) {
            if (e.preventDefault) e.preventDefault();
            if (e.stopPropagation) e.stopPropagation();
            openLiveFieldDock(hit.getAttribute('data-pe-key'), { label: hit.getAttribute('data-pe-label') || '', kind: 'text' });
          }
          return;
        }
        goPartnerSimStep('step2_landing');
      };
    }
  } else if (ch === 'blog') {
    stage.innerHTML =
      '<div class="pe-blog-post-card" id="pe-inflow-blog-card">' +
        '<button type="button" class="pe-blog-top-link" id="btn-pe-blog-top-link">' + esc(blogFullUrl) + '</button>' +
        '<div class="pe-blog-og-card" id="pe-inflow-blog-og-card" role="button" tabindex="0">' +
          thumbMirrorHtml +
          '<div class="pe-blog-og-meta">' +
            '<div class="pe-blog-og-title" data-pe-key="landing.admin_title" data-pe-label="기본 제목 (30자 제한)" data-pe-kind="text">' + esc(titleTxt) + '</div>' +
            '<div class="pe-blog-og-desc" data-pe-key="landing.description" data-pe-label="공유 설명문구" data-pe-kind="text">' + esc(descTxt) + '</div>' +
            '<div class="pe-blog-og-domain">app.gomawartalk.co.kr</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    if ($('#btn-pe-blog-top-link')) $('#btn-pe-blog-top-link').onclick = () => { if (!PE_INLINE_STATE.active) goPartnerSimStep('step2_landing'); };
    if ($('#pe-inflow-blog-og-card')) {
      bindInflowInlineTextClicks($('#pe-inflow-blog-og-card'));
      $('#pe-inflow-blog-og-card').onclick = e => {
        if (PE_INLINE_STATE.active) {
          const hit = e && e.target && e.target.closest && e.target.closest('[data-pe-key]');
          if (hit) {
            if (e.preventDefault) e.preventDefault();
            if (e.stopPropagation) e.stopPropagation();
            openLiveFieldDock(hit.getAttribute('data-pe-key'), { label: hit.getAttribute('data-pe-label') || '', kind: 'text' });
          }
          return;
        }
        goPartnerSimStep('step2_landing');
      };
    }
  } else if (ch === 'insta') {
    // V8.2/V8.4: 인스타 탭 — 썸네일 카드 절대 미표시! 그라데이션 링 안의 파트너 실물 로고 + 브랜드명 + 인라인 편집 가능한 제목/소개 + 파란 링크 1줄
    const avatarInnerHtml = logoSrc
      ? ('<img src="' + esc(logoSrc) + '" alt="' + esc(brandName) + ' 로고">')
      : ('<span class="pe-insta-initial" style="background:' + esc(primaryCol) + '">' + esc(initialChar) + '</span>');
    stage.innerHTML =
      '<div class="pe-insta-profile-card" id="pe-inflow-insta-card">' +
        '<div class="pe-insta-top-row">' +
          '<div class="pe-insta-ring"><div class="pe-insta-avatar-inner">' + avatarInnerHtml + '</div></div>' +
          '<div>' +
            '<div class="pe-insta-name">' + esc(brandName) + '</div>' +
            '<div class="pe-insta-handle">@' + esc(slug) + '</div>' +
          '</div>' +
        '</div>' +
        '<p class="pe-insta-bio">' +
          '<span data-pe-key="landing.admin_title" data-pe-label="기본 제목 (30자 제한)" data-pe-kind="text">' + esc(titleTxt) + '</span>' +
          (descTxt && descTxt !== titleTxt ? (' · <span data-pe-key="landing.description" data-pe-label="공유 설명문구" data-pe-kind="text">' + esc(descTxt) + '</span>') : '') +
        '</p>' +
        '<button type="button" class="pe-insta-bio-link" id="btn-pe-insta-bio-link">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>' +
          '<span>' + esc(virtualUrl) + '</span>' +
        '</button>' +
        '<div class="pe-inline-step1-hint">💡 썸네일 사진과 큰 문구는 <b>카톡</b> 또는 <b>블로그</b> 탭에서 바로 눌러 바꿀 수 있어요.</div>' +
      '</div>';
    if ($('#pe-inflow-insta-card')) {
      bindInflowInlineTextClicks($('#pe-inflow-insta-card'));
      $('#pe-inflow-insta-card').onclick = e => {
        if (!PE_INLINE_STATE.active) return;
        const hit = e && e.target && e.target.closest && e.target.closest('[data-pe-key]');
        if (hit) {
          if (e.preventDefault) e.preventDefault();
          if (e.stopPropagation) e.stopPropagation();
          openLiveFieldDock(hit.getAttribute('data-pe-key'), { label: hit.getAttribute('data-pe-label') || '', kind: 'text' });
        }
      };
    }
    if ($('#btn-pe-insta-bio-link')) $('#btn-pe-insta-bio-link').onclick = () => { if (!PE_INLINE_STATE.active) goPartnerSimStep('step2_landing'); };
  } else {
    const issuedLiveUrl = String((c.meta && c.meta.live_customer_url) || '').trim();
    const isDemoQr = !issuedLiveUrl || issuedLiveUrl.indexOf('?edit=') !== -1;
    const qrTargetUrl = isDemoQr ? ('https://' + virtualUrl) : issuedLiveUrl;
    const qrLogoHtml = logoSrc
      ? ('<span class="pe-qr-brand-logo"><img src="' + esc(logoSrc) + '" alt="' + esc(brandName) + ' 로고"></span>')
      : ('<span class="pe-qr-brand-logo" style="background:' + esc(primaryCol) + '">' + esc(initialChar) + '</span>');
    stage.innerHTML =
      '<div class="pe-inflow-qr-poster" id="pe-inflow-qr-poster">' +
        (isDemoQr ? '<div class="pe-inflow-qr-demo-badge" id="pe-qr-demo-badge">시안 체험용 QR (세팅 완료 후 실전 링크 자동 발급)</div>' : '') +
        '<div class="pe-qr-brand-head">' + qrLogoHtml + '<span style="font-size:15px;font-weight:900;color:#0F172A">' + esc(brandName) + '</span></div>' +
        '<div class="pe-qr-title" data-pe-key="landing.admin_title" data-pe-label="기본 제목 (30자 제한)" data-pe-kind="text" style="font-size:13.5px;font-weight:800;color:#334155;margin-bottom:2px;word-break:keep-all">' + esc(titleTxt) + '</div>' +
        '<div class="pe-inflow-qr-box" id="pe-inflow-qr-box">' + buildClientQrSvg(qrTargetUrl, 152) + '</div>' +
        '<p style="margin:0 0 10px;font-size:12px;color:#475569;font-weight:700">매장 POP·강의장 슬라이드에 띄워두면 고객이 카메라로 바로 신청합니다</p>' +
        '<button type="button" class="pe-inflow-qr-scan-btn" id="btn-pe-qr-scan-try">📷 QR 스캔 체험하기</button>' +
        '<div class="pe-inline-step1-hint">💡 썸네일 사진과 큰 문구는 <b>카톡</b> 또는 <b>블로그</b> 탭에서 바로 눌러 바꿀 수 있어요.</div>' +
      '</div>';
    if ($('#pe-inflow-qr-poster')) {
      bindInflowInlineTextClicks($('#pe-inflow-qr-poster'));
      $('#pe-inflow-qr-poster').onclick = e => {
        if (!PE_INLINE_STATE.active) return;
        const hit = e && e.target && e.target.closest && e.target.closest('[data-pe-key]');
        if (hit) {
          if (e.preventDefault) e.preventDefault();
          if (e.stopPropagation) e.stopPropagation();
          openLiveFieldDock(hit.getAttribute('data-pe-key'), { label: hit.getAttribute('data-pe-label') || '', kind: 'text' });
        }
      };
    }
    if ($('#btn-pe-qr-scan-try')) {
      $('#btn-pe-qr-scan-try').onclick = () => { if (!PE_INLINE_STATE.active) goPartnerSimStep('step2_landing'); };
    }
  }

  if (stage.dataset) stage.dataset.renderedChannel = ch;
  if (needsThumbIframe) {
    if (prevCh !== ch) ST.selfEdit.thumbMirrorReady = false;
    const tif = $('#pe-thumb-mirror-iframe');
    if (tif) {
      tif.onload = () => {
        ST.selfEdit.thumbMirrorReady = true;
        postPartnerThumbPreviewRender();
      };
      if (ST.selfEdit.thumbMirrorReady) postPartnerThumbPreviewRender();
    }
  }
  applyDomPinBadges();
  if (PE_INLINE_STATE.dockOpen && PE_INLINE_STATE.activeKey) {
    setActiveInlineFocusInParent(PE_INLINE_STATE.activeKey);
  }
}

function openDemoKakaoLoginSheet() {
  closePartnerTeamActorBarIfOpen();
  const sheet = $('#pe-kakao-login-sheet');
  if (!sheet) return false;
  sheet.hidden = false;
  return true;
}

function closeDemoKakaoLoginSheet() {
  const sheet = $('#pe-kakao-login-sheet');
  if (!sheet) return false;
  sheet.hidden = true;
  return true;
}

function continueDemoKakaoLogin() {
  closeDemoKakaoLoginSheet();
  const camp = buildLivePartnerPreviewCampaign();
  const qs = getPartnerCampaignQuestions(camp);
  if (qs.length === 0) {
    openApplyConfirmPopup({ directOneSec: true });
    return { route: 'direct_confirm', questionCount: 0 };
  }
  goPartnerSimStep('step3_form');
  return { route: 'step3_form', questionCount: qs.length };
}

function openApplyConfirmPopup(opts) {
  const options = opts || {};
  const popup = $('#pe-apply-confirm-popup');
  if (!popup) return false;
  const brandName = getPartnerBrandDisplayName();
  const descEl = $('#pe-apply-confirm-desc');
  if (descEl) {
    descEl.textContent = options.directOneSec
      ? ('홍길동님, 별도 입력 없이 바로 접수됩니다.\n' + brandName + ' 에서\n카톡메시지(시리즈)가 발송됩니다.')
      : (brandName + ' 에서\n카톡메시지(시리즈)가 발송됩니다.');
  }
  popup.hidden = false;
  return true;
}

function closeApplyConfirmPopup() {
  const popup = $('#pe-apply-confirm-popup');
  if (!popup) return false;
  popup.hidden = true;
  return true;
}

function confirmDemoApplyAndStartSeries() {
  closeApplyConfirmPopup();
  PE_SIM_STATE.seriesStage = 'instant';
  PE_SIM_STATE.seriesStepCursor = 0;
  PE_SIM_STATE.seriesShowAll = false;
  PE_SIM_STATE.seriesAutoPlay = true;
  PE_SIM_STATE.rescueActive = false;
  PE_SIM_STATE.rescueStep = 0;
  goPartnerSimStep('step4_series');
  return true;
}

/* V8.7 고정 높이 3단 모바일 프레임 상단 앱 타이틀 바 & 하단 고정 바 동기화 */
function syncUnifiedPhoneHeader(campOpt) {
  const c = campOpt || buildLivePartnerPreviewCampaign() || {};
  const step = normalizePartnerSimStepKey((typeof PE_SIM_STATE !== 'undefined' && PE_SIM_STATE.step) || 'step1_inflow');
  const frame = $('#pe-unified-phone-frame');
  const header = $('#pe-unified-app-header');
  const logoEl = $('#pe-unified-app-logo');
  const brandEl = $('#pe-unified-app-brand');
  const formFoot = $('#pe-form-sticky-foot');
  const brandName = getPartnerBrandDisplayName(c);
  const logoSrc = getPartnerBrandLogoSrc(c);
  const qs = getPartnerCampaignQuestions(c);
  const showHeader = (step === 'step2_landing' || step === 'step3_form');
  const isFormDimmed = (step === 'step3_form');
  const showFormFoot = (step === 'step3_form' && qs.length > 0 && !(typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.dockOpen));
  const showLandingCta = (step === 'step2_landing' && !(typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.dockOpen && PE_INLINE_STATE.activeKey !== 'landing.apply_btn_text'));

  if (frame) {
    if (frame.dataset) frame.dataset.simStep = step;
    if (frame.classList) {
      frame.classList.toggle('has-sticky-bottom-bar', showLandingCta || showFormFoot);
      frame.classList.toggle('is-edit-red-bezel', !!(typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.active));
    }
  }
  const editorBody = $('#pe-editor-body');
  if (editorBody && editorBody.classList) {
    editorBody.classList.toggle('is-step4-series', step === 'step4_series');
  }
  if (header) {
    header.hidden = !showHeader;
    if (header.classList) {
      header.classList.toggle('is-form-dimmed', isFormDimmed);
      if (step !== 'step2_landing') {
        header.classList.remove('is-scroll-hidden');
        if (typeof PE_SMART_HEADER_STATE !== 'undefined') PE_SMART_HEADER_STATE.hidden = false;
      }
    }
  }
  if (brandEl) brandEl.textContent = brandName || '고마워톡';
  if (logoEl) {
    if (logoSrc) { logoEl.src = logoSrc; logoEl.alt = brandName + ' 로고'; logoEl.hidden = false; }
    else {
      if (typeof logoEl.removeAttribute === 'function') logoEl.removeAttribute('src');
      else logoEl.src = '';
      logoEl.hidden = true;
    }
  }
  if (formFoot) formFoot.hidden = !showFormFoot;
  if (typeof syncFloatingMenuPill === 'function') syncFloatingMenuPill();
  return { step, showHeader, isFormDimmed, showFormFoot };
}

function buildUnifiedPhoneFrameHtml(camp, innerBodyHtml) {
  return '<div class="pe-form-frame-viewport">' + innerBodyHtml + '</div>';
}

function renderPartnerStepForm(liveCampaign) {
  const box = $('#pe-step-form');
  if (!box) return;
  const c = liveCampaign || buildLivePartnerPreviewCampaign() || {};
  const t1 = c.tab1_basic_settings || {};
  const formObj = c.tab3_application_form || c.tab2_application_form || {};
  const qs = getPartnerCampaignQuestions(c);
  const brandName = getPartnerBrandDisplayName(c);
  const primaryCol = getPartnerBrandPrimaryColor(c);
  const blks = (c.tab2_landing_content && Array.isArray(c.tab2_landing_content.blocks_1000px)) ? c.tab2_landing_content.blocks_1000px : [];
  const b1 = blks[0] || {};
  syncStep3FormDropdownLabel(c);
  syncUnifiedPhoneHeader(c);

  const bgPreviewHtml =
    '<div class="pe-form-bg-preview" aria-hidden="true">' +
      '<div style="align-self:flex-start;padding:4px 10px;border-radius:999px;background:' + esc(primaryCol) + ';color:#FFFFFF;font-size:11px;font-weight:800">' + esc(b1.tag || brandName) + '</div>' +
      '<div style="font-size:20px;font-weight:900;color:#0F172A;line-height:1.3">' + esc(b1.title || t1.title_30chars || brandName) + '</div>' +
      '<div style="font-size:13px;color:#475569;line-height:1.5">' + esc(b1.subtitle || t1.description || '') + '</div>' +
      '<div style="height:140px;border-radius:14px;background:#E2E8F0;margin-top:6px"></div>' +
    '</div>';

  if (qs.length === 0) {
    const unusedInner = bgPreviewHtml +
      '<div class="pe-form-dim-stage" id="pe-form-dim-stage">' +
        '<div class="pe-form-unused-card" id="pe-form-unused-card">' +
          '<h4>현재 신청폼 없이 카카오 로그인만으로 1초 접수됩니다</h4>' +
          '<p>고객이 별도 설문 입력 없이 버튼 한 번으로 바로 신청하고 ' + esc(brandName) + ' 카톡 시리즈를 받아봅니다.</p>' +
          '<div class="pe-form-unused-actions">' +
            '<button type="button" class="pe-native-btn-submit" id="btn-pe-form-unused-try">⚡ 1초 접수 체험하기</button>' +
            '<button type="button" class="pe-native-btn-cancel" id="btn-pe-form-add-question-req">+ 신청 질문 추가 요청하기</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    box.innerHTML = buildUnifiedPhoneFrameHtml(c, unusedInner);
    if ($('#btn-pe-form-unused-try')) {
      $('#btn-pe-form-unused-try').onclick = () => openApplyConfirmPopup({ directOneSec: true });
    }
    if ($('#btn-pe-form-add-question-req')) {
      $('#btn-pe-form-add-question-req').onclick = () => openLiveFieldDock('memo.form', { kind: 'memo', label: '신청질문 추가 요청 메모', prefix: '[신청질문 추가 요청] ' });
    }
    return;
  }

  const formTitle = String(formObj.form_title || t1.title_30chars || (brandName + ' 간편 신청')).trim();
  const formGuide = String(formObj.form_guide_text || formObj.guide_text || t1.description || '').trim();

  const qHtml = qs.map((q, qi) => {
    const qTitle = String(q.question_text || q.question || ('질문 ' + (qi + 1))).trim();
    const isReq = q.required !== false;
    const isPhoneQ = String(q.field_type || q.type || '').toUpperCase() === 'PHONE' || /전화번호|연락처|휴대폰/.test(qTitle);
    const opts = Array.isArray(q.options) ? q.options : [];
    const selOpt = (PE_SIM_STATE.selectedAnswers[qi] !== undefined) ? PE_SIM_STATE.selectedAnswers[qi] : 0;
    const qKey = 'form.questions.' + qi + '.question_text';

    if (isPhoneQ && opts.length === 0) {
      return '<div class="pe-native-q-block">' +
        '<div class="pe-native-q-title"><span data-pe-key="' + qKey + '" data-pe-label="신청폼 Q' + (qi + 1) + '" data-pe-kind="text">' + esc(qTitle) + '</span>' + (isReq ? ' <span style="color:#EF4444">*</span>' : '') + '</div>' +
        '<input type="tel" class="pe-native-q-input" placeholder="다른 번호로 연락받으실 때만 입력" value="">' +
      '</div>';
    }
    return '<div class="pe-native-q-block">' +
      '<div class="pe-native-q-title"><span data-pe-key="' + qKey + '" data-pe-label="신청폼 Q' + (qi + 1) + '" data-pe-kind="text">' + esc(qTitle) + '</span>' + (isReq ? ' <span style="color:#EF4444">*</span>' : '') + '</div>' +
      (opts.length
        ? ('<div class="pe-native-q-list">' + opts.map((op, oi) => {
            const oTxt = (typeof op === 'object' && op) ? String(op.answer_text || op.text || '') : String(op || '');
            const isSel = Number(selOpt) === oi;
            const oKey = 'form.questions.' + qi + '.options.' + oi;
            return '<button type="button" class="pe-native-q-opt' + (isSel ? ' is-selected' : '') + '" data-sim-q="' + qi + '" data-sim-opt="' + oi + '" data-pe-key="' + oKey + '" data-pe-label="Q' + (qi + 1) + ' 보기 ' + (oi + 1) + '" data-pe-kind="text">' +
              '<span class="pe-radio-circle" aria-hidden="true"></span><span class="pe-native-opt-label">' + esc(oTxt) + '</span>' +
            '</button>';
          }).join('') + '</div>')
        : '<input type="text" class="pe-native-q-input" placeholder="답변을 입력해 주세요">') +
    '</div>';
  }).join('');

  const modalInner =
    '<div class="pe-form-dim-stage is-fullbleed-form" id="pe-form-dim-stage">' +
      '<div class="pe-native-form-modal" id="pe-native-form-modal">' +
        '<div class="pe-form-modal-topbar" id="pe-form-modal-topbar">' +
          '<button type="button" class="pe-form-modal-top-close" id="btn-pe-form-top-close" aria-label="신청폼 닫기">✕</button>' +
        '</div>' +
        '<div class="pe-native-form-head">' +
          '<h4 class="pe-native-form-title" data-pe-key="form.form_title" data-pe-label="신청폼 제목" data-pe-kind="text">' + esc(formTitle) + '</h4>' +
          (formGuide ? ('<p class="pe-native-form-guide" data-pe-key="form.form_guide_text" data-pe-label="신청폼 안내문" data-pe-kind="text">' + esc(formGuide) + '</p>') : '') +
          '<div class="pe-native-form-req">* 표시는 필수 질문임</div>' +
        '</div>' +
        '<div class="pe-native-form-body">' +
          qHtml +
          '<div class="pe-native-terms-box">' +
            '<div class="pe-native-terms-all"><span class="pe-terms-check-ico" aria-hidden="true">☑</span><span>모두 동의</span></div>' +
            '<div class="pe-native-terms-divider" aria-hidden="true"></div>' +
            '<div class="pe-native-terms-item"><span><span class="pe-terms-check-ico" aria-hidden="true">☑</span> <span class="pe-terms-req-tag">[필수]</span> 개인정보 수집 및 이용동의</span><span style="color:#94A3B8">&gt;</span></div>' +
          '</div>' +
          '<button type="button" class="pe-inline-form-req-chip" id="btn-pe-form-struct-req" data-pe-memo-tap="form">+ 문항 추가·구조 변경 요청</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  box.innerHTML = buildUnifiedPhoneFrameHtml(c, modalInner);

  if ($('#pe-native-form-modal')) {
    $('#pe-native-form-modal').onclick = e => {
      const t = e && e.target;
      if (!t || !t.closest) return;
      const reqChip = t.closest('[data-pe-memo-tap="form"]');
      if (reqChip) {
        if (e.stopPropagation) e.stopPropagation();
        openLiveFieldDock('memo.form', { kind: 'memo', label: '문항 추가·구조 변경 요청', prefix: '[문항 추가·구조 변경 요청] ' });
        return;
      }
      if (!PE_INLINE_STATE.enabled) return;
      const hit = t.closest('[data-pe-key]');
      if (hit) {
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
        openLiveFieldDock(hit.getAttribute('data-pe-key'), { label: hit.getAttribute('data-pe-label') || '', kind: 'text' });
      }
    };
  }
  $$('[data-sim-q]', box).forEach(btn => {
    btn.onclick = e => {
      if (PE_INLINE_STATE.enabled) {
        if (e && e.stopPropagation) e.stopPropagation();
        openLiveFieldDock(btn.getAttribute('data-pe-key'), { label: btn.getAttribute('data-pe-label') || '', kind: 'text' });
        return;
      }
      const qi = Number(btn.dataset.simQ);
      const oi = Number(btn.dataset.simOpt);
      PE_SIM_STATE.selectedAnswers[qi] = oi;
      if (qi === 0) PE_SIM_STATE.selectedBranch = oi;
      renderPartnerStepForm(buildLivePartnerPreviewCampaign());
    };
  });
  if ($('#btn-pe-form-top-close')) $('#btn-pe-form-top-close').onclick = () => { if (!PE_INLINE_STATE.enabled) goPartnerSimStep('step2_landing'); };
  applyDomPinBadges();
  if (PE_INLINE_STATE.dockOpen && PE_INLINE_STATE.activeKey) {
    setActiveInlineFocusInParent(PE_INLINE_STATE.activeKey);
  }
}

/* ═══════════════ V8.2 과제 5: ④ 메시지 시리즈 엄격 분리 · 순차 타임워프 · 말풍선 유형 · #{이름} 치환 ═══════════════ */
function getSeriesBranchOptions(camp) {
  const qs = getPartnerCampaignQuestions(camp);
  const q0 = qs.find(q => q && Array.isArray(q.options) && q.options.length >= 2) || qs[0] || null;
  const rawOpts = (q0 && Array.isArray(q0.options)) ? q0.options : [];
  const opts = rawOpts.slice(0, 3).map((o, idx) => {
    const label = (typeof o === 'object' && o) ? String(o.answer_text || o.text || ('유형 ' + (idx + 1))) : String(o || ('유형 ' + (idx + 1)));
    return label.trim() || ('유형 ' + (idx + 1));
  });
  if (opts.length < 2) {
    while (opts.length < 2) opts.push(opts.length === 0 ? '기초 안내 받기' : '1:1 맞춤 상담 받기');
  }
  return opts;
}

function isImmediateSeriesMsg(msg) {
  if (PartnerEditHelper && typeof PartnerEditHelper.isImmediateSeriesMessage === 'function') {
    return PartnerEditHelper.isImmediateSeriesMessage(msg);
  }
  if (!msg || typeof msg !== 'object') return false;
  const raw = String(msg.timing || '').trim().toUpperCase();
  return raw === 'IMMEDIATE' || raw === 'INSTANT' || raw === 'AFTER_0_MIN' || raw === 'AFTER_0_DAYS';
}

function getSeriesConfigCounts(camp) {
  const c = camp || buildLivePartnerPreviewCampaign() || {};
  const rawT4 = (c.tab4_interval_messages && Array.isArray(c.tab4_interval_messages.sequence)) ? c.tab4_interval_messages.sequence : [];
  let immediateFromT4 = null;
  const intervalItems = [];
  rawT4.forEach((msg, origIdx) => {
    if (!msg) return;
    if (isImmediateSeriesMsg(msg)) {
      if (!immediateFromT4) immediateFromT4 = { msg, origMsgIndex: origIdx };
      return; // STRICT: IMMEDIATE(0분 즉시)는 간격발송 목록에서 제외!
    }
    intervalItems.push({ msg, origMsgIndex: origIdx });
  });
  const rawT5 = Array.isArray(c.tab5_date_messages) ? c.tab5_date_messages : [];
  const dateItems = rawT5.filter(Boolean).map((msg, origIdx) => ({ msg, origMsgIndex: origIdx }));
  return {
    instantCount: 1,
    instantFromT4: immediateFromT4,
    intervalCount: intervalItems.length,
    dateCount: dateItems.length,
    intervalItems,
    dateItems,
    t4Seq: intervalItems.map(it => it.msg),
    t5List: dateItems.map(it => it.msg)
  };
}

function classifySeriesBubbleType(msg, br) {
  const tp = String((msg && msg.template_type) || '').trim().toUpperCase();
  const cards = (br && Array.isArray(br.cards_800x600) && br.cards_800x600.length)
    ? br.cards_800x600
    : ((br && Array.isArray(br.cards) && br.cards.length) ? br.cards : []);
  if (tp === 'BRAND_CAROUSEL' || cards.length >= 2) {
    return { kind: 'carousel', cards };
  }
  if (tp === 'ALIMTALK') {
    return { kind: 'alimtalk', cards: [] };
  }
  return { kind: 'ad_single', cards: [] };
}

function renderSimBubbleBody(rawBody, slotObj, selOptText) {
  let text = String(rawBody || '');
  if (slotObj && PartnerEditHelper && typeof PartnerEditHelper.renderAlimtalkPreviewText === 'function') {
    text = PartnerEditHelper.renderAlimtalkPreviewText(slotObj.fixedBody || text, slotObj.variables || {}, slotObj.sheetFallbacks || {});
  }
  // 체험 고객명 자동 치환 (#{이름}, #{고객명}, #{성함}, #{신청자명}, #{회원명} -> 홍길동)
  text = text.replace(/#\{\s*(?:이름|고객명|성함|신청자명|회원명|고객이름)\s*\}/g, '홍길동');
  // 남은 변수가 있다면 선택 옵션 또는 깔끔한 기본값으로 치환
  text = text.replace(/#\{([^}]+)\}/g, (_, vn) => {
    const k = String(vn || '').trim();
    if (slotObj && slotObj.variables && slotObj.variables[k]) return String(slotObj.variables[k]);
    return selOptText || k;
  });
  return text;
}

/* V8.4 과제 3.4: 실제 카카오톡 말풍선 안에서 편집 가능한 #{변수}만 파란 점선 인라인 칩(.pe-var-inline-chip)으로 렌더링 */
function buildAlimtalkVarEditKey(slotObj, varName) {
  if (!slotObj || !varName) return '';
  if (slotObj.slotId === 'tab3') return 'alimtalk.tab3.' + varName;
  const scope = slotObj.scope || 'tab4';
  return 'alimtalk.' + scope + '.' + Number(slotObj.msgIndex || 0) + '_' + Number(slotObj.branchIndex || 0) + '.' + varName;
}

function renderSimBubbleBodyHtml(rawBody, slotObj, selOptText) {
  const tpl = String((slotObj && slotObj.fixedBody) || rawBody || '');
  if (!slotObj || tpl.indexOf('#{') === -1) {
    return esc(renderSimBubbleBody(rawBody, slotObj, selOptText));
  }
  const customerNameRe = /^(?:이름|고객명|성함|신청자명|회원명|고객이름)$/;
  const vars = (slotObj && slotObj.variables) || {};
  const fallbacks = (slotObj && slotObj.sheetFallbacks) || {};
  const varRe = /#\{([^}]+)\}/g;
  let out = '';
  let lastIdx = 0;
  let m;
  while ((m = varRe.exec(tpl)) !== null) {
    if (m.index > lastIdx) out += esc(tpl.slice(lastIdx, m.index));
    const vn = String(m[1] || '').trim();
    if (customerNameRe.test(vn)) {
      out += '홍길동';
    } else if (vn.charAt(0) === '@') {
      const fb = fallbacks[vn] || vars[vn] || selOptText || vn;
      out += esc(String(fb));
    } else {
      const val = (vars[vn] !== undefined && String(vars[vn]).trim() !== '')
        ? String(vars[vn])
        : (fallbacks[vn] ? String(fallbacks[vn]) : (selOptText || vn));
      const key = buildAlimtalkVarEditKey(slotObj, vn);
      const lbl = getHumanLabelForEditKey(key) || ('#{' + vn + '} 변수');
      out += '<span class="pe-var-inline-chip" data-pe-key="' + esc(key) + '" data-pe-label="' + esc(lbl) + '" data-pe-kind="text" role="button" tabindex="0">' + esc(val) + '</span>';
    }
    lastIdx = varRe.lastIndex;
  }
  if (lastIdx < tpl.length) out += esc(tpl.slice(lastIdx));
  return out;
}

function formatSeriesTimewarpHeading(timingRaw, scope, idx) {
  if (PartnerEditHelper && typeof PartnerEditHelper.formatTimewarpHeading === 'function') {
    return PartnerEditHelper.formatTimewarpHeading(timingRaw, scope, idx);
  }
  return '🌙 시간이 지났습니다 · ' + formatPartnerTimingLabel(timingRaw, scope, idx);
}

function showPartnerSeriesTimewarp(icon, title, sub, isSunrise, durationMs) {
  const tw = $('#pe-series-timewarp');
  if (!tw) return;
  if ($('#pe-series-tw-capsule')) $('#pe-series-tw-capsule').textContent = (icon || '⏳') + ' 잠시 후';
  if ($('#pe-series-tw-headline')) $('#pe-series-tw-headline').textContent = title || '';
  if ($('#pe-series-tw-witty')) $('#pe-series-tw-witty').textContent = sub || '';
  tw.classList.toggle('is-sunrise', !!isSunrise);
  tw.classList.add('show');
  if (PE_SIM_STATE.seriesTwTimer) clearTimeout(PE_SIM_STATE.seriesTwTimer);
  PE_SIM_STATE.seriesTwTimer = setTimeout(() => {
    tw.classList.remove('show');
    PE_SIM_STATE.seriesTwTimer = null;
  }, durationMs || 850);
}

function pausePartnerSeriesAutoPlay() {
  PE_SIM_STATE.seriesAutoPlay = false;
  clearPartnerSeriesTimers();
  const btn = $('#btn-pe-series-play-toggle');
  if (btn) {
    btn.classList.remove('is-playing');
    btn.textContent = '▶';
    btn.setAttribute('aria-label', '자동 재생 시작');
  }
  const gauge = $('#pe-series-gauge-fill');
  if (gauge) gauge.classList.remove('is-running');
  return false;
}

function scheduleNextPartnerSeriesStage() {
  if (PE_SIM_STATE.seriesTimer) {
    clearTimeout(PE_SIM_STATE.seriesTimer);
    PE_SIM_STATE.seriesTimer = null;
  }
  if (!PE_SIM_STATE.seriesAutoPlay || PE_SIM_STATE.step !== 'step4_series' || PE_SIM_STATE.seriesShowAll) return;
  const stg = PE_SIM_STATE.seriesStage;
  // V9.2 통합 타임라인은 시간순 전체 스트림이 이미 표시되므로 강제 탭 점프 금지
  if (stg === 'unified') return;
  const counts = getSeriesConfigCounts();
  const stages = ['instant'];
  if (counts.intervalCount > 0) stages.push('interval');
  if (counts.dateCount > 0) stages.push('date');

  const curItems = stg === 'interval' ? counts.intervalItems : (stg === 'date' ? counts.dateItems : []);
  const hasMoreInStage = curItems.length > 0 && PE_SIM_STATE.seriesStepCursor < (curItems.length - 1);
  if (!hasMoreInStage && stages.length <= 1) return;

  PE_SIM_STATE.seriesTimer = setTimeout(() => {
    if (!PE_SIM_STATE.seriesAutoPlay || PE_SIM_STATE.step !== 'step4_series' || PE_SIM_STATE.seriesShowAll) return;
    if (hasMoreInStage) {
      advancePartnerSeriesMessage({ fromAuto: true });
    } else {
      const curIdx = stages.indexOf(stg);
      const nextStage = stages[(curIdx + 1) % stages.length];
      goPartnerSeriesStage(nextStage, { fromAuto: true });
    }
  }, 4000);
}

function advancePartnerSeriesMessage(opts) {
  const options = opts || {};
  const counts = getSeriesConfigCounts();
  const stg = PE_SIM_STATE.seriesStage;
  const items = stg === 'interval' ? counts.intervalItems : (stg === 'date' ? counts.dateItems : []);
  if (!options.fromAuto) {
    PE_SIM_STATE.seriesAutoPlay = false;
    clearPartnerSeriesTimers();
  }
  if (items.length > 0 && PE_SIM_STATE.seriesStepCursor < items.length - 1) {
    PE_SIM_STATE.seriesStepCursor += 1;
    const item = items[PE_SIM_STATE.seriesStepCursor];
    const scope = stg === 'date' ? 'tab5' : 'tab4';
    const rawTiming = stg === 'date' ? (item.msg.send_datetime || '') : (item.msg.timing || '');
    const twTitle = formatSeriesTimewarpHeading(rawTiming, scope, PE_SIM_STATE.seriesStepCursor);
    renderPartnerStepSeries(buildLivePartnerPreviewCampaign());
    if (!options.skipTimewarp) {
      showPartnerSeriesTimewarp(stg === 'date' ? '🗓️' : '🌙', twTitle, '다음 회차 메시지가 도착합니다', stg === 'date', 850);
    }
    const chat = $('#pe-series-chatroom');
    if (chat) {
      try { chat.scrollTop = chat.scrollHeight; } catch (e) {}
    }
    if (PE_SIM_STATE.seriesAutoPlay) scheduleNextPartnerSeriesStage();
    return { stage: stg, cursor: PE_SIM_STATE.seriesStepCursor, total: items.length };
  }
  // 현재 스테이지 마지막 메시지 완료 -> 다음 스테이지 이동
  const stages = ['instant'];
  if (counts.intervalCount > 0) stages.push('interval');
  if (counts.dateCount > 0) stages.push('date');
  const nextStage = stages[(stages.indexOf(stg) + 1) % stages.length];
  goPartnerSeriesStage(nextStage, { fromAuto: !!options.fromAuto });
  return { stage: nextStage, cursor: PE_SIM_STATE.seriesStepCursor };
}

function goPartnerSeriesStage(stageKey, opts) {
  const options = opts || {};
  const counts = getSeriesConfigCounts();
  const target = (stageKey === 'unified' || stageKey === 'interval' || stageKey === 'date') ? stageKey : 'instant';
  if (!options.fromAuto) {
    PE_SIM_STATE.seriesAutoPlay = false;
    clearPartnerSeriesTimers();
  }
  const prev = PE_SIM_STATE.seriesStage;
  PE_SIM_STATE.seriesStage = target;
  PE_SIM_STATE.seriesStepCursor = 0;
  PE_SIM_STATE.rescueActive = false;
  PE_SIM_STATE.rescueStep = 0;

  renderPartnerStepSeries(buildLivePartnerPreviewCampaign());

  if (!options.skipTimewarp && (prev !== target || options.forceTimewarp)) {
    if (target === 'interval' && counts.intervalCount > 0) {
      const m0 = counts.intervalItems[0].msg || {};
      const twTitle = formatSeriesTimewarpHeading(m0.timing, 'tab4', 0);
      showPartnerSeriesTimewarp('🌙', twTitle, '설정된 간격에 맞춰 고객별 맞춤 메시지가 도착합니다', false, 850);
    } else if (target === 'date' && counts.dateCount > 0) {
      const d0 = counts.dateItems[0].msg || {};
      const twTitle = formatSeriesTimewarpHeading(d0.send_datetime, 'tab5', 0);
      showPartnerSeriesTimewarp('🗓️', twTitle, '예약한 날짜와 시각 정각에 자동 발송됩니다', true, 850);
    }
  }
  if (PE_SIM_STATE.seriesAutoPlay && !PE_SIM_STATE.seriesShowAll && target !== 'unified') {
    scheduleNextPartnerSeriesStage();
  }
  return PE_SIM_STATE.seriesStage;
}

function stopTimeMachineTimers() {
  if (PE_SIM_STATE.simPlayTimer) {
    try { clearTimeout(PE_SIM_STATE.simPlayTimer); } catch (e) {}
    PE_SIM_STATE.simPlayTimer = null;
  }
  if (PE_SIM_STATE.simTypingTimer) {
    try { clearTimeout(PE_SIM_STATE.simTypingTimer); } catch (e) {}
    PE_SIM_STATE.simTypingTimer = null;
  }
  if (PE_SIM_STATE.seriesTwTimer) {
    try { clearTimeout(PE_SIM_STATE.seriesTwTimer); } catch (e) {}
    PE_SIM_STATE.seriesTwTimer = null;
  }
  if (PE_SIM_STATE.timewarpFadeTimer) {
    try { clearTimeout(PE_SIM_STATE.timewarpFadeTimer); } catch (e) {}
    PE_SIM_STATE.timewarpFadeTimer = null;
  }
  PE_SIM_STATE.simPlaying = false;
  PE_SIM_STATE.simTypingActive = false;
  PE_SIM_STATE.timewarpActive = false;
  PE_SIM_STATE.pendingJumpTarget = -1;
  const tw = $('#pe-series-timewarp');
  if (tw) {
    tw.classList.remove('show', 'is-fading', 'is-instant-hold', 'is-sunrise');
    tw.setAttribute('aria-hidden', 'true');
  }
  const twCard = $('#pe-series-tw-card');
  if (twCard) twCard.classList.remove('is-flipping');
  const twBar = $('#pe-series-tw-progress-fill');
  if (twBar) {
    twBar.classList.remove('is-running');
    twBar.style.width = '0%';
  }
}

const PARTNER_FOR_YOU_SVG =
  '<svg viewBox="0 0 92 84" width="68" height="62" fill="none" aria-hidden="true" style="flex-shrink:0">' +
  '<ellipse cx="48" cy="75" rx="28" ry="4.5" fill="#E5E9F0"/>' +
  '<rect x="20" y="28" width="54" height="44" rx="10" fill="#FFFFFF" stroke="#191919" stroke-width="2.4"/>' +
  '<path d="M74 40C80 40 82 44.5 82 48.5C82 52.5 80 57 74 57" fill="#FFFFFF" stroke="#191919" stroke-width="2.4" stroke-linecap="round"/>' +
  '<path d="M35 19C35 14 39 14 39 19M47 16C47 11 51 11 51 16M59 19C59 14 63 14 63 19" stroke="#CBD5E1" stroke-width="2" stroke-linecap="round"/>' +
  '<text x="47" y="47" text-anchor="middle" fill="#191919" font-size="13.5" font-weight="800" font-family="Pretendard,Arial,sans-serif" letter-spacing="1">FOR</text>' +
  '<text x="47" y="63" text-anchor="middle" fill="#191919" font-size="13.5" font-weight="800" font-family="Pretendard,Arial,sans-serif" letter-spacing="1">YOU</text>' +
  '</svg>';

const PARTNER_STEP_CIRCLES = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫', '⑬', '⑭', '⑮'];
const PARTNER_WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];

function formatPartnerKakaoTimeKo(item) {
  if (!item) return '오전 10:00';
  const raw = String(item.sendTime || '').trim();
  const m = raw.match(/(\d{1,2})\s*:\s*(\d{2})/);
  if (m) {
    const hh = Number(m[1]);
    const mm = String(m[2]).padStart(2, '0');
    const ampm = hh < 12 ? '오전' : '오후';
    const h12 = hh === 0 ? 12 : (hh > 12 ? hh - 12 : hh);
    return ampm + ' ' + h12 + ':' + mm;
  }
  return item.isImmediate ? '오후 2:00' : '오전 10:00';
}

function formatPartnerKakaoDateCapsule(item, idx, campaign) {
  let d = null;
  if (item && item.sendDatetime) {
    const dm = String(item.sendDatetime).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (dm) d = new Date(Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3])));
  }
  if (!d && item && Number.isFinite(Number(item.sortTimestampMs)) && Number(item.sortTimestampMs) > 0) {
    d = new Date(Number(item.sortTimestampMs));
  }
  if (!d) {
    const baseMs = Date.UTC(2027, 0, 2);
    const daysAdd = Number(item && item.daysAfter) || (idx > 0 ? idx : 0);
    d = new Date(baseMs + daysAdd * 86400000);
  }
  const y = d.getUTCFullYear();
  const mo = d.getUTCMonth() + 1;
  const da = d.getUTCDate();
  const wd = PARTNER_WEEKDAYS_KO[d.getUTCDay()] || '토';
  return y + '년 ' + mo + '월 ' + da + '일 ' + wd + '요일';
}

function parsePartnerTimeHourMin(item) {
  const raw = String((item && (item.sendTime || item.sendDatetime || item.timingLabel)) || '').trim();
  const m = raw.match(/(\d{1,2})\s*:\s*(\d{2})/);
  if (m) return { hh: Number(m[1]), mm: Number(m[2]), hhmm: String(Number(m[1])).padStart(2, '0') + ':' + String(m[2]).padStart(2, '0') };
  return (item && item.isImmediate) ? { hh: 14, mm: 0, hhmm: '14:00' } : { hh: 10, mm: 0, hhmm: '10:00' };
}

function extractPartnerIsoDatePart(item) {
  if (!item || !item.sendDatetime) return '';
  const m = String(item.sendDatetime).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  return m ? (m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0')) : '';
}

function formatPartnerKoreanTimePoint(item, prevItem, idx) {
  if (!item || item.isImmediate || idx === 0) return '즉시';
  const br0 = item.selectedBranch || (Array.isArray(item.branches) && item.branches[0]) || {};
  const bMsg = (br0 && br0.message) || {};
  const rawTiming = String(item.timingLabel || '').replace(/^\+/, '').trim();
  const metaBlob = [rawTiming, String(bMsg.title || ''), String(item.slotLabel || '')].join(' ');

  const mMinBefore = metaBlob.match(/(\d{1,2})\s*분\s*전/);
  if (mMinBefore) return Number(mMinBefore[1]) + '분 전';
  const mHrBefore = metaBlob.match(/(\d{1,2})\s*시간\s*전/);
  if (mHrBefore) return Number(mHrBefore[1]) + '시간 전';
  const mDMinus = metaBlob.match(/D\s*-\s*(\d{1,2})\b/i);
  if (mDMinus) return 'D-' + Number(mDMinus[1]);
  if (/시작\s*직전|라이브\s*입장/.test(metaBlob)) return '5분 전';

  if (item.sourceTab === 'admin_tab5_date' && item.sendDatetime) {
    const dm = String(item.sendDatetime).match(/\d{4}-(\d{1,2})-(\d{1,2})/);
    const curDate = extractPartnerIsoDatePart(item);
    const prevDate = extractPartnerIsoDatePart(prevItem);
    const hm = parsePartnerTimeHourMin(item);
    if (curDate && prevDate && curDate === prevDate) {
      return hm.hhmm + ' 카톡';
    }
    if (/당일/.test(rawTiming)) return hm.hh >= 18 ? '당일 저녁' : '당일';
    if (dm) return Number(dm[1]) + '월 ' + Number(dm[2]) + '일';
  }
  const days = Number(item.cumulativeDays || item.daysAfter || 0);
  if (days > 0) return 'D+' + days;
  const mD = rawTiming.match(/(\d+)\s*일/);
  if (mD) return 'D+' + Number(mD[1]);
  const mDate = rawTiming.match(/(\d{1,2})\s*[/.월-]\s*(\d{1,2})/);
  if (mDate) return Number(mDate[1]) + '월 ' + Number(mDate[2]) + '일';
  const mMinAfter = rawTiming.match(/(\d+)\s*분/);
  if (mMinAfter) return Number(mMinAfter[1]) + '분 뒤';
  if (/마감/.test(metaBlob)) return '마감';
  return 'D+' + Math.max(1, Number(idx) || 1);
}

function formatPartnerProcessStepLabel(item, idx, prevItem) {
  const num = PARTNER_STEP_CIRCLES[idx] || ((idx + 1) + '.');
  return num + ' ' + formatPartnerKoreanTimePoint(item, prevItem, idx);
}

function formatPartnerNextTransitionLabel(nextItem, nextIdx, totalSlots, curItem) {
  if (!nextItem) return '다음 카톡 ▶';
  const shortPt = formatPartnerKoreanTimePoint(nextItem, curItem, nextIdx);
  const tot = Math.max(1, Number(totalSlots) || 1);
  const stepNum = Math.min(tot, Math.max(1, (Number(nextIdx) || 0) + 1));
  return shortPt + ' (' + stepNum + '/' + tot + ') ▶';
}

function buildPartnerTimewarpMeta(targetItem, prevItem, targetIdx, totalSlots, liveCampaign) {
  const timeKo = formatPartnerKakaoTimeKo(targetItem);
  const dateKo = formatPartnerKakaoDateCapsule(targetItem, targetIdx, liveCampaign);
  const shortPt = formatPartnerKoreanTimePoint(targetItem, prevItem, targetIdx);
  const br = (targetItem && (targetItem.selectedBranch || (Array.isArray(targetItem.branches) && targetItem.branches[0]))) || {};
  const msg = (br && br.message) || {};
  const rawTiming = String((targetItem && targetItem.timingLabel) || '').trim();
  const blob = [rawTiming, shortPt, String(msg.title || ''), String(msg.body || '').slice(0, 90)].join(' ');

  const hm = parsePartnerTimeHourMin(targetItem);
  const minsOfDay = hm.hh * 60 + hm.mm;
  const curDays = Number((targetItem && (targetItem.cumulativeDays || targetItem.daysAfter)) || 0);
  const prevDays = Number((prevItem && (prevItem.cumulativeDays || prevItem.daysAfter)) || 0);
  const deltaDays = Math.max(0, curDays - prevDays);
  const mMinAfter = rawTiming.match(/(\d+)\s*분(?!\s*전)/);
  const deltaMins = mMinAfter ? Number(mMinAfter[1]) : ((targetItem && Number(targetItem.minutesAfter)) || 0);
  const dmDate = (targetItem && targetItem.sendDatetime)
    ? String(targetItem.sendDatetime).match(/\d{4}-(\d{1,2})-(\d{1,2})/)
    : null;
  const datePrefix = dmDate ? (Number(dmDate[1]) + '월 ' + Number(dmDate[2]) + '일') : '';
  const mMinBefore = blob.match(/(\d{1,2})\s*분\s*전/);
  const mHrBefore = blob.match(/(\d{1,2})\s*시간\s*전/);
  const mDMinus = blob.match(/D\s*-\s*(\d{1,2})\b/i);

  let capsule = '';
  let headline = '';
  if (!targetItem || targetItem.isImmediate || targetIdx === 0) {
    capsule = '⏳ 신청 직후';
    headline = '신청 직후 · ' + timeKo + ' 발송';
  } else if (mMinBefore || /시작\s*직전|라이브\s*입장/.test(blob)) {
    const mb = mMinBefore ? Number(mMinBefore[1]) : 5;
    capsule = '⏳ 시작 ' + mb + '분 전';
    headline = (datePrefix || ('시작 ' + mb + '분 전')) + ' · ' + timeKo + ' 발송';
  } else if (mHrBefore) {
    const hb = Number(mHrBefore[1]);
    capsule = '⏳ 시작 ' + hb + '시간 전';
    headline = (datePrefix || ('시작 ' + hb + '시간 전')) + ' · ' + timeKo + ' 발송';
  } else if (mDMinus || /하루\s*전|전날/.test(blob)) {
    const dn = mDMinus ? Number(mDMinus[1]) : 1;
    capsule = dn === 1 ? '⏳ 행사 하루 전' : ('⏳ 행사 ' + dn + '일 전');
    headline = (datePrefix || (dn === 1 ? '행사 하루 전' : ('행사 ' + dn + '일 전'))) + ' · ' + timeKo + ' 발송';
  } else if (deltaMins > 0 && deltaMins <= 120) {
    capsule = '⏳ 잠시 후';
    headline = deltaMins + '분 뒤 · ' + timeKo + ' 발송';
  } else if (targetItem.sourceTab === 'admin_tab5_date' && datePrefix) {
    const curIso = extractPartnerIsoDatePart(targetItem);
    const prevIso = extractPartnerIsoDatePart(prevItem);
    if (curIso && prevIso && curIso === prevIso) {
      capsule = '⏳ 잠시 후';
    } else if (deltaDays === 1) {
      capsule = '⏳ 하루가 지나';
    } else if (deltaDays >= 2) {
      capsule = '⏳ ' + deltaDays + '일이 지나';
    } else if (/당일/.test(rawTiming)) {
      capsule = '⏳ 행사 당일';
    } else {
      capsule = '⏳ ' + datePrefix + ' 도래';
    }
    headline = datePrefix + ' · ' + timeKo + ' 발송';
  } else if (/^D\+\d+$/.test(shortPt) || curDays > 0) {
    const dVal = curDays > 0 ? curDays : Number(shortPt.slice(2)) || 1;
    if (prevItem && !prevItem.isImmediate && deltaDays === 0 && targetIdx > 0) {
      capsule = '⏳ 잠시 후';
    } else {
      capsule = dVal === 1 ? '⏳ 하루가 지나' : ('⏳ ' + dVal + '일이 지나');
    }
    headline = dVal + '일 뒤 · ' + timeKo + ' 발송';
  } else {
    capsule = '⏳ 잠시 후';
    headline = shortPt + ' · ' + timeKo + ' 발송';
  }

  let witty = '';
  if (!targetItem || targetItem.isImmediate || targetIdx === 0) {
    witty = '☕ 아직 창 안 닫았을 골든타임!';
  } else if (/5분\s*전|10분\s*전|시작\s*직전|입장/.test(blob)) {
    witty = '🏃 시작 직전! 깜빡한 신청자도 바로 입장시키는 순간';
  } else if (/D\s*-\s*[123]\b|하루\s*전|전날/.test(blob)) {
    witty = '⏰ 일정 하루 전! 노쇼 막는 핵심 안내 도착';
  } else if (/마감|종료|마지막|클로징/.test(blob) || (totalSlots >= 3 && targetIdx === totalSlots - 1)) {
    witty = '🔥 망설이던 분들의 마지막 결심을 이끄는 순간';
  } else if (deltaMins > 0 && deltaMins <= 60) {
    witty = '☕ 아직 창 안 닫았을 골든타임!';
  } else if (deltaDays >= 2 && deltaDays <= 7) {
    witty = '🗓️ 신청한 걸 슬슬 잊어갈 즈음, 다시 불씨 살리는 날';
  } else if (minsOfDay >= 420 && minsOfDay <= 690) {
    witty = '☀️ 하룻밤 자고 출근길 카톡 열어볼 시간';
  } else if (minsOfDay > 690 && minsOfDay <= 1049) {
    witty = '🌤️ 점심 먹고 한숨 돌리며 폰 확인할 시간';
  } else if (minsOfDay >= 1050 && minsOfDay <= 1290) {
    witty = '🌙 퇴근 후 소파에서 여유롭게 카톡 볼 시간';
  } else {
    witty = '☀️ 하룻밤 자고 출근길 카톡 열어볼 시간';
  }

  return { capsule, headline, witty, dateText: dateKo };
}

function buildCrispPartnerPoint(slot, branch, idx, totalSlots, activeBranchIdx) {
  const branches = (slot && Array.isArray(slot.branches)) ? slot.branches : [];
  const hasMultiBranches = branches.length >= 2;
  const br = branch || (slot && (slot.selectedBranch || branches[0])) || {};
  const tpl = String(br.template_type || 'public_alimtalk');
  const msg = (br && br.message) || {};
  const rawBlob = [
    String((slot && slot.timingLabel) || ''),
    String(msg.title || ''),
    String(msg.body || '').slice(0, 120),
    String(br.why_this_timing || (slot && slot.why_this_timing) || '')
  ].join(' ');
  const isImmediate = !!(slot && (slot.isImmediate || idx === 0));
  const isLast = (Number(totalSlots) || 1) >= 3 && idx >= (Number(totalSlots) || 1) - 1;

  if (isImmediate) {
    return { badge: '🎯 선택 맞춤', tone: 'amber', line: '신청폼에서 직접 고른 답변에 맞춰 나가는 첫 안내' };
  }
  if (hasMultiBranches) {
    const bi = Number(activeBranchIdx) || 0;
    if (bi > 0) {
      return { badge: '✋ 스팸 방지', tone: 'emerald', line: '아직 못 본 분만 따로 골라 부담 없이 챙기는 안내' };
    }
    return { badge: '✋ 스팸 방지', tone: 'emerald', line: '눌러본 분과 못 본 분께 필요한 안내만 구분 발송' };
  }
  if ((tpl === 'public_alimtalk' || tpl === 'custom_alimtalk') && /(?:분\s*전|시간\s*전|시작\s*직전|라이브\s*입장|D\s*-\s*[123]\b|하루\s*전|전날|리마인드|약속|일정|입장)/.test(rawBlob)) {
    return { badge: '⏰ 노쇼 차단', tone: 'blue', line: '신청자가 잊지 않게 약속 시각 맞춰 챙기는 알림' };
  }
  if (tpl === 'brand_carousel' || tpl === 'free_friendtalk' || tpl === 'brand_m_type' || /마감|종료|마지막|클로징|결제|혜택|특전/.test(rawBlob) || isLast) {
    return { badge: '👌 눈치 응대', tone: 'indigo', line: '이미 결제한 분은 빼고 관심 고객만 자동 챙김' };
  }
  return { badge: '⏰ 노쇼 차단', tone: 'blue', line: '신청자가 잊지 않게 약속 시각 맞춰 챙기는 알림' };
}

function formatFriendlyBranchTabLabel(br, bi) {
  if (!br) return bi === 0 ? '👆 링크 눌러본 분' : '👀 아직 못 본 분';
  const cond = br.condition || {};
  const condType = String(cond.type || '').trim().toLowerCase();
  const rules = Array.isArray(cond.rules) ? cond.rules : [];
  const flatKeys = [];
  const flatVals = [];
  const collectRule = r => {
    if (!r || typeof r !== 'object') return;
    if (r.key) flatKeys.push(String(r.key));
    if (r.field) flatKeys.push(String(r.field));
    if (r.value !== undefined && r.value !== null && String(r.value).trim()) flatVals.push(String(r.value).trim());
    if (Array.isArray(r.rules)) r.rules.forEach(collectRule);
  };
  rules.forEach(collectRule);

  const optLabel = String(br.option_label || br.branch_label || '').trim();
  const condDesc = String(br.condition_desc || '').trim();
  const metaBlob = [optLabel, condDesc].concat(flatKeys, flatVals).join(' ');

  // 1) 신청폼 설문 답변·커스텀 조건 우선 탐지
  const isSurveyRule = flatKeys.some(k => k.charAt(0) === '@' || /설문|질문|답변|선택지/.test(k));
  const genericTagRe = /(?:라이브입장|참석|예약|신청|고관심|관심|클릭|열람|링크|다시보기|미확인|미열람|미클릭|미참석|나머지|전체|폴백|결제|기본|visit_intent|hot_lead|interest|click|paid)/i;
  if (isSurveyRule && (flatVals[0] || optLabel)) {
    const rawChoice = String(flatVals[0] || optLabel).replace(/^['"]|['"]$/g, '').trim();
    const trimmed = Array.from(rawChoice).slice(0, 12).join('');
    if (trimmed) return "🎯 '" + trimmed + "' 고른 분";
  }
  if (optLabel && !genericTagRe.test(optLabel)) {
    const trimmed = Array.from(optLabel.replace(/^['"]|['"]$/g, '').trim()).slice(0, 12).join('');
    if (trimmed) return "🎯 '" + trimmed + "' 고른 분";
  }

  // 2) 미확인/미열람/미클릭/기본 폴백 계열
  if (
    condType === 'remaining_all' ||
    (condType === 'all' && bi > 0) ||
    /(?:미확인|미열람|미클릭|미참석|안\s*본|못\s*본|나머지\s*모두|기본\s*폴백)/.test(metaBlob)
  ) {
    return '👀 아직 못 본 분';
  }

  // 3) 참석/예약/신청 계열 (단, '예약관심'은 클릭/관심 계열로 분류)
  const hasAttend = flatKeys.some(k => /(?:라이브입장|참석|방문신청|예약완료|예약확정|신청완료|상담신청)/.test(k)) ||
    (/(?:라이브입장|참석|예약(?!관심)|신청완료|상담신청)/.test(metaBlob) && !/(?:미참석|미예약|불참)/.test(metaBlob));
  if (hasAttend) return '🙌 참석 선택한 분';

  // 4) 클릭/열람/관심 계열
  if (/(?:고관심|예약관심|관심|클릭|열람|링크|다시보기|visit_intent|hot_lead|interest|click)/i.test(metaBlob)) {
    return '👆 링크 눌러본 분';
  }

  return bi === 0 ? '👆 링크 눌러본 분' : '👀 아직 못 본 분';
}

const ROAS_SIM_LOC_STATE = {};
const ACTIVE_ROAS_HOSTS = new Set();

function getOrInitRoasSimState(locKey, metrics, forceReset) {
  const key = String(locKey || 'drawer');
  const defaultMode = (metrics && metrics.recurrenceMode === 'one_time') ? 'one_time' : 'evergreen';
  if (forceReset || !ROAS_SIM_LOC_STATE[key]) {
    const spec = getPartnerRoasModeSpec(defaultMode);
    ROAS_SIM_LOC_STATE[key] = {
      mode: defaultMode,
      applicantCount: spec.defaultApplicant,
      convertedCount: spec.defaultConverted,
      conversionRatio: spec.defaultConverted / spec.defaultApplicant,
      userCustomizedCohort: false
    };
  }
  return ROAS_SIM_LOC_STATE[key];
}

function isRoasHostVisibleInOpenModal(rootEl) {
  if (!rootEl) return false;
  if (rootEl.isConnected === false) return false;
  const modalWrap = (typeof rootEl.closest === 'function')
    ? rootEl.closest('.ib-roas-modal-backdrop, .pe-modal-backdrop')
    : null;
  if (modalWrap && modalWrap.hidden) return false;
  return true;
}

function clearRoasHudTimers(rootEl) {
  if (!rootEl) return;
  if (rootEl._roasHudTimer) {
    try { clearTimeout(rootEl._roasHudTimer); } catch (e) {}
    rootEl._roasHudTimer = 0;
  }
  if (rootEl._roasHudRaf && typeof cancelAnimationFrame === 'function') {
    try { cancelAnimationFrame(rootEl._roasHudRaf); } catch (e) {}
    rootEl._roasHudRaf = 0;
  }
}

function teardownRoasControllerHost(rootEl, opts) {
  if (!rootEl) return;
  const o = opts || {};
  clearRoasHudTimers(rootEl);
  if (typeof rootEl._roasAbortDrag === 'function') {
    try { rootEl._roasAbortDrag(o); } catch (e) {}
  } else {
    rootEl._roasDragging = false;
  }
  if (!o.settleHud) {
    const hudEl = rootEl.querySelector ? rootEl.querySelector('[data-roas-glass-hud="1"]') : null;
    if (hudEl) hudEl.classList.remove('is-popping', 'is-receded');
  }
}

function teardownAllRoasControllers(opts) {
  const o = opts || {};
  Array.from(ACTIVE_ROAS_HOSTS).forEach(host => {
    if (!host) {
      ACTIVE_ROAS_HOSTS.delete(host);
      return;
    }
    if (o.onlyDragging && !host._roasDragging) {
      if (host.isConnected === false) ACTIVE_ROAS_HOSTS.delete(host);
      return;
    }
    teardownRoasControllerHost(host, o);
    if (host.isConnected === false) ACTIVE_ROAS_HOSTS.delete(host);
  });
}

function recedeRoasGlassHud(rootEl) {
  if (!rootEl) return;
  clearRoasHudTimers(rootEl);
  const hudEl = rootEl.querySelector('[data-roas-glass-hud="1"]');
  if (hudEl) {
    hudEl.classList.remove('is-popping');
    hudEl.classList.add('is-receded');
  }
}

function scheduleRoasGlassHudPop(rootEl, sim, delayMs) {
  if (!rootEl || !sim || !sim.hud) return;
  clearRoasHudTimers(rootEl);
  if (rootEl._roasClosing || !isRoasHostVisibleInOpenModal(rootEl)) return;
  const hudEl = rootEl.querySelector('[data-roas-glass-hud="1"]');
  if (!hudEl) return;
  const runPop = () => {
    rootEl._roasHudTimer = 0;
    if (rootEl._roasDragging || rootEl._roasClosing || !isRoasHostVisibleInOpenModal(rootEl)) return;
    const h = sim.hud;
    hudEl.classList.remove('is-blue', 'is-slate', 'is-emerald', 'is-receded', 'is-popping');
    hudEl.classList.add('is-' + h.tone);
    hudEl.setAttribute('data-hud-mode', h.mode);
    const eyeEl = hudEl.querySelector('[data-roas-hud-eyebrow="1"]');
    const mainEl = hudEl.querySelector('[data-roas-hud-main="1"]');
    if (eyeEl) eyeEl.textContent = h.eyebrow;
    void hudEl.offsetWidth;
    hudEl.classList.add('is-popping');

    if (!mainEl) return;
    if (typeof requestAnimationFrame !== 'function' || window.__GMT_FAST_CHAT || h.mode === 'breakeven') {
      mainEl.textContent = h.mainText;
      return;
    }
    const startTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const duration = 240;
    const tick = now => {
      if (rootEl._roasDragging || rootEl._roasClosing || !isRoasHostVisibleInOpenModal(rootEl)) {
        rootEl._roasHudRaf = 0;
        return;
      }
      const cur = (typeof now === 'number') ? now : ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now());
      const p = Math.min(1, Math.max(0, (cur - startTs) / duration));
      const eased = 1 - Math.pow(1 - p, 3);
      if (p >= 1) {
        mainEl.textContent = h.mainText;
        rootEl._roasHudRaf = 0;
        return;
      }
      const factor = 0.45 + 0.55 * eased;
      if (h.mode === 'profit') {
        const curPct = Math.max(1, Math.round(h.returnPct * factor));
        const curMult = h.multiple * factor;
        mainEl.textContent = (typeof formatRoasReturnHudMeta === 'function')
          ? formatRoasReturnHudMeta(curPct, curMult).mainText
          : h.mainText;
      } else if (h.mode === 'free') {
        const curSave = Math.max(0, Math.round(h.savePct * factor));
        mainEl.textContent = '멤버십 시 발송비 ' + curSave + '% 절감';
      } else {
        mainEl.textContent = h.mainText;
      }
      rootEl._roasHudRaf = requestAnimationFrame(tick);
    };
    rootEl._roasHudRaf = requestAnimationFrame(tick);
  };
  const wait = Math.max(0, Number(delayMs) || 0);
  if (wait === 0) {
    runPop();
  } else {
    rootEl._roasHudTimer = setTimeout(runPop, wait);
  }
}

function applyRoasSimulationToDom(rootEl, sim, opts) {
  if (!rootEl || !sim) return;
  const o = opts || {};
  const dashEl = rootEl.querySelector('.ib-roas-dash') || rootEl;
  dashEl.setAttribute('data-roas-recurrence-mode', sim.mode);
  dashEl.setAttribute('data-roas-ticket-price', String(sim.unitPriceKrw));
  dashEl.setAttribute('data-roas-applicant-count', String(sim.applicantCount));
  dashEl.setAttribute('data-roas-converted-count', String(sim.convertedCount));

  $$('[data-roas-mode-btn]', rootEl).forEach(btn => {
    const on = btn.dataset.roasModeBtn === sim.mode;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  const leftPct = (Math.round(sim.leftRatio * 1000) / 10) + '%';
  const rightPct = (Math.round(sim.rightRatio * 1000) / 10) + '%';

  const lFill = rootEl.querySelector('[data-roas-fill="left"]');
  const lThumb = rootEl.querySelector('[data-roas-thumb="left"]');
  const lTrack = rootEl.querySelector('[data-roas-track="left"]');
  if (lFill) lFill.style.height = leftPct;
  if (lThumb) lThumb.style.bottom = leftPct;
  if (lTrack) {
    lTrack.setAttribute('aria-valuemax', String(Math.max(sim.leftTrackMax, sim.applicantCount)));
    lTrack.setAttribute('aria-valuenow', String(sim.applicantCount));
  }

  const rFill = rootEl.querySelector('[data-roas-fill="right"]');
  const rThumb = rootEl.querySelector('[data-roas-thumb="right"]');
  const rTrack = rootEl.querySelector('[data-roas-track="right"]');
  if (rFill) rFill.style.height = rightPct;
  if (rThumb) rThumb.style.bottom = rightPct;
  if (rTrack) {
    rTrack.setAttribute('aria-valuemax', String(Math.max(sim.rightTrackMax, sim.convertedCount)));
    rTrack.setAttribute('aria-valuenow', String(sim.convertedCount));
  }

  const lAppLbl = rootEl.querySelector('[data-roas-applicant-label="1"]');
  if (lAppLbl) lAppLbl.textContent = sim.applicantBadgeText;
  const rConvLbl = rootEl.querySelector('[data-roas-converted-label="1"]');
  if (rConvLbl) rConvLbl.textContent = sim.convertedBadgeText;

  const lPop = rootEl.querySelector('[data-roas-pop-editor="left"]');
  const lPopInp = rootEl.querySelector('[data-roas-pop-inp="left"]');
  if (lPop && lPop.hidden && lPopInp) lPopInp.value = String(sim.applicantCount);
  const rPop = rootEl.querySelector('[data-roas-pop-editor="right"]');
  const rPopInp = rootEl.querySelector('[data-roas-pop-inp="right"]');
  if (rPop && rPop.hidden && rPopInp) rPopInp.value = String(sim.convertedCount);

  const lBar = rootEl.querySelector('[data-roas-left-bar="1"]');
  const lVal = rootEl.querySelector('[data-roas-left-val="1"]');
  const lLbl = rootEl.querySelector('[data-roas-left-lbl="1"]');
  if (lBar) {
    lBar.style.height = sim.leftBar.heightPx + 'px';
    lBar.className = 'ib-roas-bar is-' + sim.leftBar.tone;
  }
  if (lVal) lVal.textContent = sim.leftBar.valueText;
  if (lLbl) lLbl.textContent = sim.leftBar.label;

  const rBar = rootEl.querySelector('[data-roas-right-bar="1"]');
  const rVal = rootEl.querySelector('[data-roas-right-val="1"]');
  const rLbl = rootEl.querySelector('[data-roas-right-lbl="1"]');
  if (rBar) {
    rBar.style.height = sim.rightBar.heightPx + 'px';
    rBar.className = 'ib-roas-bar is-' + sim.rightBar.tone;
  }
  if (rVal) {
    rVal.textContent = sim.rightBar.valueText;
    rVal.className = 'ib-roas-bar-val is-' + sim.rightBar.tone;
  }
  if (rLbl) rLbl.textContent = sim.rightBar.label;

  const arcEl = rootEl.querySelector('[data-roas-arc="1"]');
  if (arcEl) arcEl.setAttribute('d', sim.arcPathD);

  if (o.rebuildLeftTicks) {
    const lTicksWrap = rootEl.querySelector('[data-roas-ticks="left"]');
    if (lTicksWrap) {
      lTicksWrap.innerHTML = sim.leftTicks.map(tk =>
        '<button type="button" class="ib-roas-tick-btn" data-roas-tick-side="left" data-roas-tick-val="' + tk.val + '" style="bottom:' + (Math.round(tk.ratio * 1000) / 10) + '%">' + esc(tk.label) + '</button>'
      ).join('');
    }
  }
  if (o.rebuildRightTicks) {
    const rTicksWrap = rootEl.querySelector('[data-roas-ticks="right"]');
    if (rTicksWrap) {
      rTicksWrap.innerHTML = sim.rightTicks.map(tk =>
        '<button type="button" class="ib-roas-tick-btn" data-roas-tick-side="right" data-roas-tick-val="' + tk.val + '" style="bottom:' + (Math.round(tk.ratio * 1000) / 10) + '%">' + esc(tk.label) + '</button>'
      ).join('');
    }
  }

  if (!o.skipHudText) {
    const hudEl = rootEl.querySelector('[data-roas-glass-hud="1"]');
    if (hudEl) {
      hudEl.classList.remove('is-blue', 'is-slate', 'is-emerald');
      hudEl.classList.add('is-' + sim.hud.tone);
      hudEl.setAttribute('data-hud-mode', sim.hud.mode);
      const eyeEl = hudEl.querySelector('[data-roas-hud-eyebrow="1"]');
      const mainEl = hudEl.querySelector('[data-roas-hud-main="1"]');
      if (eyeEl) eyeEl.textContent = sim.hud.eyebrow;
      if (mainEl) mainEl.textContent = sim.hud.mainText;
    }
  }

  const hintEl = rootEl.querySelector('[data-roas-rate-hint="1"]');
  if (hintEl) hintEl.textContent = sim.unitRateHint;
}

function setSeriesViewMode(modeKey) {
  stopTimeMachineTimers();
  pausePartnerSeriesAutoPlay();
  PE_SIM_STATE.seriesViewMode = 'simulation';
  PE_SIM_STATE.seriesShowAll = false;
  PE_SIM_STATE.seriesStage = 'unified';
  PE_SIM_STATE.rescueActive = false;
  PE_SIM_STATE.allOverviewModalOpen = (modeKey === 'all');
  renderPartnerStepSeries(buildLivePartnerPreviewCampaign());
  return modeKey === 'all' ? 'all' : 'simulation';
}

function refreshPartnerDrawerRoasCard(runAnim, extraOpts) {
  const roasHost = $('#ib-summary-roas-host');
  if (!roasHost || typeof buildSimRoasMembershipCardHtml !== 'function') return false;
  teardownRoasControllerHost(roasHost, { settleHud: false });
  roasHost._roasClosing = false;
  const ex = extraOpts || {};
  const live = buildLivePartnerPreviewCampaign() || {};
  const coreCtx = live.campaign_core_context || (live.meta && live.meta.campaign_core_context) || {};
  const unified = (Engine && typeof Engine.buildUnifiedSeriesTimeline === 'function')
    ? Engine.buildUnifiedSeriesTimeline(live)
    : [];
  const activePath = PE_SIM_STATE.seriesPath === 'cold_missed' ? 'cold_missed' : 'hot_attended';
  const evaluated = (Engine && typeof Engine.evaluateTimelineForPersonaPath === 'function')
    ? Engine.evaluateTimelineForPersonaPath(unified, activePath)
    : unified;
  const metrics = computeActiveSlotsRoasMetrics(live, coreCtx, evaluated, ST);
  const simState = getOrInitRoasSimState('drawer', metrics, !!ex.resetState);

  roasHost.innerHTML = buildSimRoasMembershipCardHtml(live, coreCtx, {
    isPrimaryId: true,
    location: 'drawer',
    activeSlots: evaluated,
    showCloseBtn: true,
    simState
  });
  const closeBtn = roasHost.querySelector('#btn-ib-summary-drawer-close');
  if (closeBtn) {
    closeBtn.onpointerdown = () => { roasHost._roasClosing = true; };
    closeBtn.onclick = () => toggleSeriesSummaryDrawer(false);
  }

  bindSimRoasInteractiveController(roasHost, live, coreCtx, evaluated, (_, focusedId, optsCb) => {
    refreshPartnerDrawerRoasCard(!(optsCb && optsCb.skipAnim), {
      resetState: false,
      popDelayMs: (optsCb && typeof optsCb.popDelayMs === 'number') ? optsCb.popDelayMs : 90
    });
    const restored = focusedId ? document.getElementById(focusedId) : null;
    if (restored && typeof restored.focus === 'function') {
      restored.focus();
      try { restored.select(); } catch (e) {}
    }
  }, {
    runInitialPop: Boolean(runAnim || PE_SIM_STATE.summaryDrawerOpen),
    popDelayMs: (typeof ex.popDelayMs === 'number') ? ex.popDelayMs : 380
  });

  $$('[data-open-membership-modal]', roasHost).forEach(btn => {
    btn.onclick = () => {
      toggleSeriesSummaryDrawer(false);
      handlePartnerSmartCtaClick();
    };
  });
  return true;
}

function toggleSeriesSummaryDrawer(forceOpen) {
  stopTimeMachineTimers();
  const next = (typeof forceOpen === 'boolean') ? forceOpen : !PE_SIM_STATE.summaryDrawerOpen;
  const roasHost = $('#ib-summary-roas-host');
  if (!next && roasHost) {
    roasHost._roasClosing = true;
  }
  PE_SIM_STATE.summaryDrawerOpen = next;
  if (next) PE_SIM_STATE.allOverviewModalOpen = false;
  const drawer = $('#ib-series-summary-sheet');
  if (drawer) drawer.hidden = !next;
  const allModal = $('#ib-series-all-modal');
  if (allModal && next) allModal.hidden = true;
  const stageEl = $('#stage-self-edit');
  if (stageEl && stageEl.classList) {
    stageEl.classList.toggle('is-roas-modal-open', next || !!PE_SIM_STATE.allOverviewModalOpen);
  }
  const btn = $('#btn-pe-series-summary-sheet');
  if (btn) {
    btn.classList.toggle('is-active', next);
    btn.setAttribute('aria-expanded', next ? 'true' : 'false');
  }
  const allBtn = $('#btn-pe-series-show-all');
  if (allBtn && next) {
    allBtn.classList.remove('is-active');
    allBtn.setAttribute('aria-pressed', 'false');
  }
  if (next) {
    if (roasHost) roasHost._roasClosing = false;
    refreshPartnerDrawerRoasCard(true, { resetState: true, popDelayMs: 380 });
  } else {
    if (ST.selfEdit && ST.selfEdit.roasPriceEditing) ST.selfEdit.roasPriceEditing.drawer = false;
    teardownRoasControllerHost(roasHost, { settleHud: false });
  }
  return next;
}

function toggleSeriesAllOverviewModal(forceOpen) {
  stopTimeMachineTimers();
  const next = (typeof forceOpen === 'boolean') ? forceOpen : !PE_SIM_STATE.allOverviewModalOpen;
  if (next && PE_SIM_STATE.summaryDrawerOpen) {
    const roasHost = $('#ib-summary-roas-host');
    if (roasHost) roasHost._roasClosing = true;
    teardownRoasControllerHost(roasHost, { settleHud: false });
  }
  PE_SIM_STATE.allOverviewModalOpen = next;
  if (next) PE_SIM_STATE.summaryDrawerOpen = false;
  const modal = $('#ib-series-all-modal');
  if (modal) modal.hidden = !next;
  const drawer = $('#ib-series-summary-sheet');
  if (drawer && next) drawer.hidden = true;
  const stageEl = $('#stage-self-edit');
  if (stageEl && stageEl.classList) {
    stageEl.classList.toggle('is-roas-modal-open', next || !!PE_SIM_STATE.summaryDrawerOpen);
  }
  const btn = $('#btn-pe-series-show-all');
  if (btn) {
    btn.classList.toggle('is-active', next);
    btn.setAttribute('aria-pressed', next ? 'true' : 'false');
  }
  const sumBtn = $('#btn-pe-series-summary-sheet');
  if (sumBtn && next) {
    sumBtn.classList.remove('is-active');
    sumBtn.setAttribute('aria-expanded', 'false');
  }
  return next;
}

function resetTimeMachineSim() {
  return jumpToTimeMachineScene(0, { instant: true });
}

function skipActiveTimewarpNow() {
  if (!PE_SIM_STATE.timewarpActive) return false;
  const target = (typeof PE_SIM_STATE.pendingJumpTarget === 'number' && PE_SIM_STATE.pendingJumpTarget >= 0)
    ? PE_SIM_STATE.pendingJumpTarget
    : Number(PE_SIM_STATE.simCursor) || 0;
  stopTimeMachineTimers();
  PE_SIM_STATE.simCursor = target;
  renderPartnerStepSeries(buildLivePartnerPreviewCampaign(), { animateLatest: true, showKakaoPing: true });
  const chat = $('#pe-series-chatroom');
  if (chat) {
    try { chat.scrollTop = 0; } catch (e) {}
  }
  return true;
}

function jumpToTimeMachineScene(targetIdx, opts) {
  const o = opts || {};
  const wasAnimating = !!PE_SIM_STATE.timewarpActive;
  stopTimeMachineTimers();
  pausePartnerSeriesAutoPlay();
  hideSeriesButtonActionToast();
  const live = buildLivePartnerPreviewCampaign();
  const unified = (Engine && typeof Engine.buildUnifiedSeriesTimeline === 'function')
    ? Engine.buildUnifiedSeriesTimeline(live)
    : [];
  const total = Math.max(1, unified.length);
  const prevIdx = Math.min(total - 1, Math.max(0, Number(PE_SIM_STATE.simCursor) || 0));
  const clamped = Math.min(total - 1, Math.max(0, Number(targetIdx) || 0));
  const targetItem = unified[clamped] || null;
  const prevItem = unified[prevIdx] || null;
  PE_SIM_STATE.allOverviewModalOpen = false;
  PE_SIM_STATE.summaryDrawerOpen = false;
  PE_SIM_STATE.seriesStage = 'unified';
  PE_SIM_STATE.seriesViewMode = 'simulation';
  PE_SIM_STATE.rescueActive = false;

  const commitScene = (withPing) => {
    PE_SIM_STATE.simCursor = clamped;
    renderPartnerStepSeries(buildLivePartnerPreviewCampaign(), { animateLatest: true, showKakaoPing: !!withPing });
    const chat = $('#pe-series-chatroom');
    if (chat) {
      try { chat.scrollTop = 0; } catch (e) {}
    }
  };

  // 연속 클릭 또는 즉시 옵션 시 지연 없이 목표 슬롯 바로 표시
  if (o.instant || wasAnimating || window.__GMT_FAST_CHAT || clamped === prevIdx) {
    commitScene(clamped !== prevIdx);
    return { cursor: clamped, total, skipped: wasAnimating };
  }

  // Stage 8: 2.35초 3단계 호흡 (0~350ms 등장 -> 350~1900ms 1.55초 정지 인지 -> 1900~2350ms 0.45초 카톡 도착)
  const tw = $('#pe-series-timewarp');
  const twCard = $('#pe-series-tw-card');
  const twCap = $('#pe-series-tw-capsule');
  const twHead = $('#pe-series-tw-headline');
  const twWitty = $('#pe-series-tw-witty');
  const twBar = $('#pe-series-tw-progress-fill');
  const meta = buildPartnerTimewarpMeta(targetItem, prevItem, clamped, total, live);

  if (tw) {
    PE_SIM_STATE.timewarpActive = true;
    PE_SIM_STATE.pendingJumpTarget = clamped;
    if (twCap) twCap.textContent = meta.capsule;
    if (twHead) twHead.textContent = meta.headline;
    if (twWitty) twWitty.textContent = meta.witty;
    tw.classList.remove('is-fading', 'is-instant-hold');
    tw.classList.add('show');
    tw.setAttribute('aria-hidden', 'false');
    if (twCard) {
      twCard.classList.remove('is-flipping');
      void twCard.offsetWidth;
      twCard.classList.add('is-flipping');
    }
    if (twBar) {
      twBar.classList.remove('is-running');
      twBar.style.width = '0%';
      void twBar.offsetWidth;
      twBar.classList.add('is-running');
    }
    PE_SIM_STATE.simTypingTimer = setTimeout(() => {
      PE_SIM_STATE.simTypingTimer = null;
      if (ST.stage !== 'self-edit' || PE_SIM_STATE.step !== 'step4_series' || PE_SIM_STATE.summaryDrawerOpen || PE_SIM_STATE.allOverviewModalOpen || SE_EDITOR_STATE.open) {
        stopTimeMachineTimers();
        return;
      }
      commitScene(true);
      const twAfter = $('#pe-series-timewarp');
      if (twAfter) {
        if ($('#pe-series-tw-capsule')) $('#pe-series-tw-capsule').textContent = meta.capsule;
        if ($('#pe-series-tw-headline')) $('#pe-series-tw-headline').textContent = meta.headline;
        if ($('#pe-series-tw-witty')) $('#pe-series-tw-witty').textContent = meta.witty;
        const barAfter = $('#pe-series-tw-progress-fill');
        if (barAfter) {
          barAfter.classList.remove('is-running');
          barAfter.style.width = '100%';
        }
        twAfter.classList.add('show', 'is-instant-hold');
        twAfter.setAttribute('aria-hidden', 'false');
        void twAfter.offsetWidth;
        twAfter.classList.remove('is-instant-hold');
        twAfter.classList.add('is-fading');
        PE_SIM_STATE.timewarpFadeTimer = setTimeout(() => {
          PE_SIM_STATE.timewarpFadeTimer = null;
          if (twAfter) {
            twAfter.classList.remove('show', 'is-fading', 'is-instant-hold');
            twAfter.setAttribute('aria-hidden', 'true');
          }
          PE_SIM_STATE.timewarpActive = false;
          PE_SIM_STATE.pendingJumpTarget = -1;
        }, 450);
      } else {
        PE_SIM_STATE.timewarpActive = false;
        PE_SIM_STATE.pendingJumpTarget = -1;
      }
    }, 1900);
  } else {
    commitScene(true);
  }
  return { cursor: clamped, total };
}

function advanceTimeMachineSim(opts) {
  const o = opts || {};
  const live = buildLivePartnerPreviewCampaign();
  const unified = (Engine && typeof Engine.buildUnifiedSeriesTimeline === 'function')
    ? Engine.buildUnifiedSeriesTimeline(live)
    : [];
  const total = Math.max(1, unified.length);
  const baseCur = (PE_SIM_STATE.timewarpActive && PE_SIM_STATE.pendingJumpTarget >= 0)
    ? PE_SIM_STATE.pendingJumpTarget
    : (Number(PE_SIM_STATE.simCursor) || 0);
  const cur = Math.min(total - 1, Math.max(0, baseCur));
  const next = (cur >= total - 1) ? 0 : (cur + 1);
  return jumpToTimeMachineScene(next, o);
}

function prevTimeMachineSim(opts) {
  const baseCur = (PE_SIM_STATE.timewarpActive && PE_SIM_STATE.pendingJumpTarget >= 0)
    ? PE_SIM_STATE.pendingJumpTarget
    : (Number(PE_SIM_STATE.simCursor) || 0);
  const cur = Math.max(0, baseCur);
  if (cur <= 0) return { cursor: 0 };
  return jumpToTimeMachineScene(cur - 1, opts);
}

function triggerRealPartnerChannelAdd(sourceEl) {
  if (PE_SIM_STATE.simChannelAdded) return { added: true, already: true };
  PE_SIM_STATE.simChannelAdded = true;
  const screen = $('#pe-series-phone-screen');
  const headName = screen ? screen.querySelector('.kk-head-name') : null;
  const topBar = $('#pe-series-ch-action-bar');
  const bubbleBlock = $('#pe-bubble-chadd-block');
  const friendBadge = $('#btn-pe-kk-friend-toggle');
  const chatroom = $('#pe-series-chatroom');

  // 1) 클릭 위치 -> 상단 채널명 쪽으로 떠오르는 'Ch+ 채널 친구 +1 ✨' 플로팅 애니메이션 (700ms)
  if (screen && typeof document !== 'undefined') {
    const scrRect = screen.getBoundingClientRect ? screen.getBoundingClientRect() : { left: 0, top: 0, width: 360, height: 600 };
    const srcRect = (sourceEl && sourceEl.getBoundingClientRect) ? sourceEl.getBoundingClientRect() : null;
    const dstRect = (headName && headName.getBoundingClientRect) ? headName.getBoundingClientRect() : null;
    const startX = srcRect ? Math.round((srcRect.left + srcRect.width / 2) - scrRect.left) : Math.round(scrRect.width * 0.42);
    const startY = srcRect ? Math.round((srcRect.top + srcRect.height / 2) - scrRect.top) : Math.round(scrRect.height * 0.45);
    const endX = dstRect ? Math.round((dstRect.left + dstRect.width / 2) - scrRect.left) : 96;
    const endY = dstRect ? Math.round((dstRect.top + dstRect.height / 2) - scrRect.top) : 36;
    const dx = endX - startX;
    const dy = endY - startY;

    const floater = document.createElement('div');
    floater.className = 'kk-chadd-float-plus1';
    floater.setAttribute('data-chadd-float', '1');
    floater.setAttribute('aria-hidden', 'true');
    floater.textContent = 'Ch+ 채널 친구 +1 ✨';
    floater.style.left = startX + 'px';
    floater.style.top = startY + 'px';
    floater.style.setProperty('--chadd-dx', dx + 'px');
    floater.style.setProperty('--chadd-dy', dy + 'px');
    screen.appendChild(floater);
    setTimeout(() => { try { floater.remove(); } catch (e) {} }, 750);
  }

  // 2) 상단 흰색 바 + 말풍선 내부 채널추가 블록 동시 280ms 스르륵 접힘 소멸
  [topBar, bubbleBlock].forEach(el => {
    if (!el) return;
    el.style.maxHeight = (el.scrollHeight || 120) + 'px';
    void el.offsetHeight;
    el.classList.add('is-collapsing');
    el.style.maxHeight = '0px';
    setTimeout(() => {
      if (el && PE_SIM_STATE.simChannelAdded) {
        el.hidden = true;
      }
    }, 290);
  });

  // 3) 앱바 '💛 친구 추가됨' 미니 캡슐 탄력 등장
  if (friendBadge) {
    friendBadge.hidden = false;
    friendBadge.classList.remove('is-pop');
    void friendBadge.offsetWidth;
    friendBadge.classList.add('is-pop');
  }

  // 4) 채팅 상단 1.6초 비차단 슬림 성공 배너
  if (chatroom && typeof document !== 'undefined') {
    let banner = $('#pe-chadd-success-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'pe-chadd-success-banner';
      banner.className = 'kk-chadd-slim-banner';
      banner.setAttribute('role', 'status');
      chatroom.insertBefore(banner, chatroom.firstChild);
    }
    banner.textContent = '🎉 내 채널 친구 +1 확보! 후속 카드뉴스·캐러셀도 막힘없이 도착합니다';
    banner.hidden = false;
    banner.classList.add('is-show');
    if (PE_SIM_STATE.simChannelBannerTimer) {
      try { clearTimeout(PE_SIM_STATE.simChannelBannerTimer); } catch (e) {}
    }
    PE_SIM_STATE.simChannelBannerTimer = setTimeout(() => {
      if (banner) {
        banner.classList.remove('is-show');
        setTimeout(() => { if (banner) banner.hidden = true; }, 220);
      }
      PE_SIM_STATE.simChannelBannerTimer = null;
    }, 1600);
  }
  return { added: true };
}

function togglePartnerChannelAddedState(nextVal) {
  const next = (typeof nextVal === 'boolean') ? nextVal : !PE_SIM_STATE.simChannelAdded;
  PE_SIM_STATE.simChannelAdded = next;
  if (PE_SIM_STATE.simChannelBannerTimer) {
    try { clearTimeout(PE_SIM_STATE.simChannelBannerTimer); } catch (e) {}
    PE_SIM_STATE.simChannelBannerTimer = null;
  }
  renderPartnerStepSeries(buildLivePartnerPreviewCampaign(), { animateLatest: false });
  return next;
}

function chooseTimeMachineBranch(pathKey) {
  stopTimeMachineTimers();
  const nextPath = (String(pathKey || '').trim() === 'cold_missed') ? 'cold_missed' : 'hot_attended';
  PE_SIM_STATE.simBranchChoice = nextPath;
  PE_SIM_STATE.seriesPath = nextPath;
  renderPartnerStepSeries(buildLivePartnerPreviewCampaign(), { animateLatest: true });
  return { path: nextPath, cursor: PE_SIM_STATE.simCursor };
}

function togglePartnerSeriesShowAll(forceVal) {
  return toggleSeriesAllOverviewModal(forceVal);
}

function togglePartnerSeriesAutoPlay() { return false; }
function toggleTimeMachineAutoPlay() { return false; }

function switchPartnerSeriesBranch(branchIdx) {
  stopTimeMachineTimers();
  const idx = Math.max(0, Number(branchIdx) || 0);
  PE_SIM_STATE.selectedBranch = idx;
  PE_SIM_STATE.seriesPath = (idx === 0) ? 'hot_attended' : 'cold_missed';
  PE_SIM_STATE.simBranchChoice = PE_SIM_STATE.seriesPath;
  if (!PE_SIM_STATE.slotBranchIndexMap) PE_SIM_STATE.slotBranchIndexMap = {};
  PE_SIM_STATE.slotBranchIndexMap[Number(PE_SIM_STATE.simCursor) || 0] = idx;
  renderPartnerStepSeries(buildLivePartnerPreviewCampaign(), { animateLatest: true });
  const chat = $('#pe-series-chatroom');
  if (chat) {
    try { chat.scrollTop = 0; } catch (e) {}
  }
  return idx;
}

function openPartnerSeriesRescue() {
  pausePartnerSeriesAutoPlay();
  PE_SIM_STATE.rescueActive = true;
  PE_SIM_STATE.rescueStep = 0;
  renderPartnerStepSeries(buildLivePartnerPreviewCampaign());
  return true;
}

function triggerPartnerSeriesChannelAdd() {
  pausePartnerSeriesAutoPlay();
  PE_SIM_STATE.rescueActive = true;
  PE_SIM_STATE.rescueStep = 1;
  renderPartnerStepSeries(buildLivePartnerPreviewCampaign());
  showPartnerSeriesTimewarp('🌅', '+1 구독 완료 · 익일 오전 09:00', '채널 추가 고객에게 놓쳤던 맞춤 메시지가 자동 발송됩니다', true, 900);
  return { subscribed: true, rescueStep: 1 };
}

function buildKkBrandAvatarHtml(brandName, logoSrc, primaryCol, cls) {
  const initial = String(brandName || '고').trim().charAt(0) || '고';
  if (logoSrc) {
    return '<span class="' + cls + '"><img src="' + esc(logoSrc) + '" alt="' + esc(brandName) + '"></span>';
  }
  return '<span class="' + cls + '" style="background:' + esc(primaryCol || '#182232') + '">' + esc(initial) + '</span>';
}

function buildSingleSeriesMessageHtml(item, displayIdx, scope, brandName, selBr, selOptText, isNewest, brandMeta) {
  const msg = item.msg || {};
  const origIdx = item.origMsgIndex;
  const branches = Array.isArray(msg.branches) ? msg.branches : [];
  const effBrIdx = Math.min(selBr, Math.max(0, branches.length - 1));
  const br = branches[effBrIdx] || branches[0] || {};
  const timingRaw = scope === 'tab5' ? (msg.send_datetime || '') : (msg.timing || '');
  const timingLbl = formatPartnerTimingLabel(timingRaw, scope, displayIdx);
  const slotObj = (ST.selfEdit.alimtalkSlots || []).find(s => s && s.scope === scope && Number(s.msgIndex) === Number(origIdx) && Number(s.branchIndex) === Number(effBrIdx));
  const typeInfo = classifySeriesBubbleType(msg, br);
  const enterCls = isNewest ? ' is-entering' : '';
  const meta = brandMeta || {};
  const avatarHtml = buildKkBrandAvatarHtml(brandName, meta.logoSrc || '', meta.primaryCol || '#182232', 'kk-sender-avatar');
  const sendTimeTxt = scope === 'tab5' ? '오전 09:00' : (displayIdx === 0 ? '오전 09:00' : '오후 12:10');

  const timingSepHtml = '<div class="pe-series-timing-sep">' + esc(timingLbl) + '</div>';

  if (typeInfo.kind === 'carousel') {
    const cards = typeInfo.cards.length ? typeInfo.cards : [{ header_20chars: '안내 카드 1', body_180chars: br.body_text_400chars || '' }];
    return timingSepHtml +
      '<div class="kk-carousel-block' + enterCls + '" data-series-msg-idx="' + displayIdx + '" data-bubble-kind="carousel">' +
        '<div class="kk-carousel-sender-head">' + avatarHtml + '<span>(광고) ' + esc(brandName) + '</span></div>' +
        '<div class="pe-series-carousel-track" id="pe-series-carousel-track" data-series-msg-idx="' + displayIdx + '" data-bubble-kind="carousel">' +
          cards.map((card, ci) => {
            const cHead = renderSimBubbleBody(card.header_20chars || card.title || ('카드 ' + (ci + 1)), null, selOptText);
            const cBody = renderSimBubbleBody(card.body_180chars || card.body || '', null, selOptText);
            const cardImg = String(card.image_base64 || card.image || card.visual_image || '').trim();
            const cardBtns = Array.isArray(card.buttons) && card.buttons.length
              ? card.buttons.slice(0, 2).map(b => String((b && b.name) || b || '').trim()).filter(Boolean)
              : [String(card.button_8chars || card.button_name || '자세히 보기').trim(), String(card.button2_8chars || card.button2_name || '').trim()].filter(Boolean);
            const visualHtml = cardImg
              ? ('<img src="' + esc(cardImg) + '" alt="' + esc(cHead) + '">')
              : ('<div class="kk-carousel-img-fallback" style="background:linear-gradient(145deg,' + esc(meta.primaryCol || '#182232') + ',#0F172A)">' +
                  '<span class="kk-carousel-brand-strip">' + esc(brandName) + ' · ' + (ci + 1) + '/' + cards.length + '</span>' +
                  '<span class="kk-carousel-visual-title">' + esc(cHead) + '</span>' +
                '</div>');
            return '<div class="pe-series-carousel-card kk-carousel-card" data-pe-memo-tap="series">' +
              '<div class="kk-carousel-img-wrap">' + visualHtml + '</div>' +
              '<div class="kk-carousel-body">' +
                '<div class="kk-carousel-title">' + esc(cHead) + '</div>' +
                (cBody ? ('<div class="kk-carousel-divider" aria-hidden="true"></div><div class="kk-carousel-desc">' + esc(cBody) + '</div>') : '') +
              '</div>' +
              (cardBtns.length
                ? ('<div class="kk-carousel-btn-row' + (cardBtns.length >= 2 ? ' is-two-btn' : '') + '">' +
                    cardBtns.map(bTxt => '<span class="kk-carousel-action-btn">' + esc(bTxt) + '</span>').join('') +
                  '</div>')
                : '') +
            '</div>';
          }).join('') +
        '</div>' +
        '<div class="kk-carousel-optout">수신거부: 홈 &gt; 채널 차단</div>' +
      '</div>';
  }

  const rawBody = (slotObj && slotObj.fixedBody) || br.body_text_400chars || br.template_body || ('홍길동 님, [' + selOptText + '] 맞춤 안내를 보내드립니다.');
  const renderedBodyHtml = renderSimBubbleBodyHtml(rawBody, slotObj, selOptText);
  const btns = (slotObj && Array.isArray(slotObj.fixedButtons) && slotObj.fixedButtons.length)
    ? slotObj.fixedButtons
    : (Array.isArray(br.buttons) ? br.buttons : []);
  const btnsHtml = btns.length
    ? btns.map(bt => '<span class="pe-series-bubble-cta is-kk-link">' + esc((bt && bt.name) || '자세히 보기') + '</span>').join('')
    : '';

  if (typeInfo.kind === 'alimtalk') {
    return timingSepHtml +
      '<div class="kk-msg-row' + enterCls + '">' +
        avatarHtml +
        '<div class="kk-msg-col">' +
          '<div class="kk-sender-name">' + esc(brandName) + '</div>' +
          '<div class="kk-bubble-time-row">' +
            '<div class="pe-series-bubble is-alimtalk" data-series-msg-idx="' + displayIdx + '" data-bubble-kind="alimtalk" data-pe-memo-tap="series">' +
              '<span class="kk-kakao-badge" aria-hidden="true">kakao</span>' +
              '<div class="pe-series-bubble-bar"><span>알림톡 도착</span></div>' +
              '<div class="kk-alim-white-body">' +
                '<div class="pe-series-bubble-body">' + renderedBodyHtml + '</div>' +
                btnsHtml +
              '</div>' +
            '</div>' +
            '<span class="kk-msg-time">' + esc(sendTimeTxt) + '</span>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  // 단일 광고 메시지 (FREE_FRIENDTALK 등)
  return timingSepHtml +
    '<div class="kk-msg-row' + enterCls + '">' +
      avatarHtml +
      '<div class="kk-msg-col">' +
        '<div class="kk-sender-name">(광고) ' + esc(brandName) + '</div>' +
        '<div class="kk-bubble-time-row">' +
          '<div class="pe-series-bubble" data-series-msg-idx="' + displayIdx + '" data-bubble-kind="ad_single" data-pe-memo-tap="series">' +
            '<div class="pe-series-bubble-body">' + renderedBodyHtml + '</div>' +
            btnsHtml +
          '</div>' +
          '<span class="kk-msg-time">' + esc(sendTimeTxt) + '</span>' +
        '</div>' +
        '<div class="kk-carousel-optout">수신거부: 홈 &gt; 채널 차단</div>' +
      '</div>' +
    '</div>';
}

/* ═══════════════ V9.2 통합 카톡방 타임라인 · 원탭 경로 스위치 · 4대 템플릿 · 인터랙티브 버튼 토스트 · 역매핑 편집기 ═══════════════ */
const SE_EDITOR_STATE = {
  open: false,
  sourceTab: 'admin_tab4_interval',
  slotIndex: 0,
  branchPriority: 1,
  templateType: 'public_alimtalk',
  hasVisual: false,
  activeCardIdx: 0,
  cardsDraft: [],
  buttonsMeta: [],
  sheetFallbacksDraft: {}
};
let IB_ACTION_TOAST_TIMER = null;

function getV92TrackBadgeLabel(trackType) {
  const t = String(trackType || 'consult_visit').trim();
  if (t === 'webinar_event') return '🎙️ 웨비나 72시간 클로징';
  if (t === 'direct_offer') return '⚡ 상시 직결 판매';
  if (t === 'care_referral') return '💌 사후관리·소개 3통';
  return '🤝 1:1 상담 클로징';
}

function renderV92UnifiedBodyHtml(rawText, sheetFallbacks, slotObj, selOptText, varMapOpt) {
  // Stage 8: 파란 점선 박스·변수 기호 0건 유지 + 신청폼 선택 치환값에만 은은한 카카오 옐로우 형광펜 밑줄 적용
  const rawTpl = String((slotObj && slotObj.fixedBody && !rawText) ? slotObj.fixedBody : (rawText || ''));
  const tpl = (Engine && typeof Engine.normalizeSheetVarTokensInText === 'function')
    ? Engine.normalizeSheetVarTokensInText(rawTpl)
    : rawTpl.replace(/#\{@([^}]+)\}/g, (_, inner) => '#{@' + String(inner || '').replace(/\.{2,}/g, '.') + '}');
  const fbMap = Object.assign({}, (slotObj && slotObj.sheetFallbacks) || {}, sheetFallbacks || {});
  const vars = Object.assign({}, (slotObj && slotObj.variables) || {}, (varMapOpt && typeof varMapOpt === 'object') ? varMapOpt : {});
  const customerNameRe = /^(?:이름|고객명|성함|신청자명|회원명|고객이름)$/;
  const varRe = /#\{([^}]+)\}/g;
  const wrapFormHighlight = txt => '<span class="kk-form-choice-hl">' + esc(txt) + '</span>';
  let out = '';
  let lastIdx = 0;
  let hasHighlighted = false;
  let m;
  while ((m = varRe.exec(tpl)) !== null) {
    if (m.index > lastIdx) out += esc(tpl.slice(lastIdx, m.index));
    const vn = String(m[1] || '').trim();
    if (customerNameRe.test(vn)) {
      out += '홍길동';
    } else if (vn.charAt(0) === '@') {
      const sfKey = (Engine && typeof Engine.normalizeSheetField === 'function')
        ? Engine.normalizeSheetField(vn.slice(1))
        : vn.slice(1).trim().replace(/\.{2,}/g, '.');
      const rawFb = String(selOptText || fbMap[sfKey] || fbMap[vn] || fbMap[vn.slice(1)] || '맞춤 안내').trim();
      out += wrapFormHighlight(Array.from(rawFb).slice(0, 28).join(''));
      hasHighlighted = true;
    } else {
      const val = (vars[vn] !== undefined && String(vars[vn]).trim() !== '')
        ? String(vars[vn])
        : (fbMap[vn] ? String(fbMap[vn]) : (selOptText || vn));
      const isFormChoice = !!(fbMap[vn] || (selOptText && val === String(selOptText).trim()));
      if (isFormChoice) {
        out += wrapFormHighlight(val);
        hasHighlighted = true;
      } else {
        out += esc(val);
      }
    }
    lastIdx = varRe.lastIndex;
  }
  if (lastIdx < tpl.length) out += esc(tpl.slice(lastIdx));
  if (!hasHighlighted) {
    const cleanOpt = String(selOptText || '').trim();
    if (cleanOpt.length >= 2) {
      const escOpt = esc(cleanOpt);
      const pos = out.indexOf(escOpt);
      if (pos !== -1) {
        out = out.slice(0, pos) + '<span class="kk-form-choice-hl">' + escOpt + '</span>' + out.slice(pos + escOpt.length);
      }
    }
  }
  return out;
}

function buildV92TagNextTrackHint(tagNames) {
  const list = Array.isArray(tagNames) ? tagNames : [];
  if (list.indexOf('라이브입장') !== -1) return '참석자 클로징 트랙 합류';
  if (list.indexOf('고관심') !== -1) return '고관심 우선 클로징 분기 승격';
  if (list.indexOf('예약관심') !== -1) return '상담·방문 우선 안내 트랙 합류';
  if (list.indexOf('다시보기') !== -1) return '미참석 부활 관심자 트랙 합류';
  if (list.indexOf('만족고객') !== -1) return '단골·소개 케어 고객군 분류';
  return '맞춤 후속 메시지 분기 자동 반영';
}

function showSeriesButtonActionToast(btnMeta, sourceBtnEl) {
  const m = btnMeta || {};
  const tags = Array.isArray(m.tags) ? m.tags.filter(Boolean) : [];
  // 일반 버튼은 화면 가림 없이 가벼운 클릭 리플 피드백만 제공 (원문 URL 확인 팝업 완전 삭제)
  if (sourceBtnEl && sourceBtnEl.classList) {
    sourceBtnEl.classList.remove('is-btn-tapped');
    void sourceBtnEl.offsetWidth;
    sourceBtnEl.classList.add('is-btn-tapped');
    setTimeout(() => {
      if (sourceBtnEl && sourceBtnEl.classList) sourceBtnEl.classList.remove('is-btn-tapped');
    }, 240);
  }
  if (!tags.length) {
    return { shown: false, rippleOnly: true, tags: [] };
  }
  const chatroom = $('#pe-series-chatroom');
  if (!chatroom || typeof document === 'undefined') return { shown: false, tags };
  const headline = '⚡ 클릭 고객 [' + tags.join(', ') + '] 자동 태깅 → 맞춤 후속 메시지 연결';
  let pill = $('#pe-series-tag-mini-pill');
  if (!pill) {
    pill = document.createElement('div');
    pill.id = 'pe-series-tag-mini-pill';
    pill.className = 'kk-chat-mini-pill';
    pill.setAttribute('role', 'status');
    chatroom.insertBefore(pill, chatroom.firstChild);
  }
  pill.textContent = headline;
  pill.hidden = false;
  pill.classList.add('is-show');
  if (IB_ACTION_TOAST_TIMER) {
    try { clearTimeout(IB_ACTION_TOAST_TIMER); } catch (e) {}
  }
  IB_ACTION_TOAST_TIMER = setTimeout(() => { hideSeriesButtonActionToast(); }, 1300);
  return { shown: true, headline, tags };
}

function hideSeriesButtonActionToast() {
  if (IB_ACTION_TOAST_TIMER) {
    try { clearTimeout(IB_ACTION_TOAST_TIMER); } catch (e) {}
    IB_ACTION_TOAST_TIMER = null;
  }
  const pill = $('#pe-series-tag-mini-pill');
  if (pill) {
    pill.classList.remove('is-show');
    pill.hidden = true;
  }
  return true;
}

function switchPartnerSeriesPersonaPath(pathKey) {
  stopTimeMachineTimers();
  pausePartnerSeriesAutoPlay();
  hideSeriesButtonActionToast();
  const nextPath = (String(pathKey || '').trim() === 'cold_missed') ? 'cold_missed' : 'hot_attended';
  const chatBefore = $('#pe-series-chatroom');
  const vpBefore = $('#pe-phone-scroll-viewport');
  const keepChatScroll = chatBefore ? (Number(chatBefore.scrollTop) || 0) : 0;
  const keepVpScroll = vpBefore ? (Number(vpBefore.scrollTop) || 0) : 0;

  PE_SIM_STATE.seriesPath = nextPath;
  PE_SIM_STATE.seriesStage = 'unified';
  PE_SIM_STATE.rescueActive = false;
  renderPartnerStepSeries(buildLivePartnerPreviewCampaign());

  const chatAfter = $('#pe-series-chatroom');
  const vpAfter = $('#pe-phone-scroll-viewport');
  if (chatAfter) {
    try { chatAfter.scrollTop = keepChatScroll; } catch (e) {}
  }
  if (vpAfter) {
    try {
      markProgrammaticPhoneScroll(180);
      vpAfter.scrollTop = keepVpScroll;
    } catch (e) {}
  }
  return PE_SIM_STATE.seriesPath;
}

function renderInteractiveSeriesBtnHtml(bt, extraCls) {
  if (!bt || typeof bt !== 'object') return '';
  const lbl = String(bt.label || bt.name || '자세히 보기').trim() || '자세히 보기';
  const url = String(bt.url || 'https://gomawartalk.com').trim();
  const lt = String(bt.link_type || (bt.youtube_app ? 'youtube_app' : (bt.kakao_coupon ? 'kakao_coupon' : 'web_link'))).trim();
  const tagNames = (Array.isArray(bt.button_actions) ? bt.button_actions : [])
    .filter(a => a && a.target === 'tag' && a.mode !== 'remove' && a.tag_name)
    .map(a => String(a.tag_name).trim());
  // V9.4: 실제 카카오톡 버튼과 동일한 깔끔한 렌더링 (⚡ 관심 개발자 태그 칩 제거; 태그·설계 안내 및 클릭 토스트는 유지)
  return '<button type="button" class="' + (extraCls || 'ib-action-cta-btn') + '" data-series-action-btn="1" data-btn-label="' + esc(lbl) + '" data-btn-url="' + esc(url) + '" data-btn-link-type="' + esc(lt) + '" data-btn-tags="' + esc(tagNames.join(',')) + '">' +
    '<span>' + esc(lbl) + '</span>' +
  '</button>';
}

function buildRealKakaoSingleSceneHtml(item, idx, campaign, brandName, brandMeta, t3Slot, selOptText, renderOpts) {
  const opts = renderOpts || {};
  const sourceTab = item.sourceTab || 'admin_tab4_interval';
  const slotIdx = Number(item.slotIndex) || 0;
  const meta = brandMeta || {};
  const avatarHtml = buildKkBrandAvatarHtml(brandName, meta.logoSrc || '', meta.primaryCol || '#182232', 'kk-sender-avatar');
  const sendTimeKo = formatPartnerKakaoTimeKo(item);
  const arriveCls = opts.isArriving ? ' is-sim-arriving' : '';
  const br = opts.overrideBranch || item.selectedBranch || (Array.isArray(item.branches) && item.branches[0]) || null;

  if (!br || item.isSkippedForPath) {
    return '<div class="kk-scene-wrap is-skipped' + arriveCls + '" data-timeline-idx="' + idx + '" data-source-tab="' + esc(sourceTab) + '" data-slot-index="' + slotIdx + '" data-skipped-for-path="true">' +
      '<div class="kk-system-pill">해당 고객군은 이 시점 발송에서 자동 제외됩니다</div>' +
    '</div>';
  }

  const pri = Number(br.priority) || 1;
  const tpl = String(br.template_type || 'public_alimtalk');
  const alimMode = String(br.alimtalk_template_mode || 'unset_draft');
  const pasteSpec = (br.alimtalk_paste_spec && typeof br.alimtalk_paste_spec === 'object') ? br.alimtalk_paste_spec : null;
  const msg = (br.message && typeof br.message === 'object') ? br.message : {};
  const isSlot0Immediate = (sourceTab === 'admin_tab4_interval' && slotIdx === 0);

  // ③ 브랜드 캐러셀 (상단 수신거부 | 홈 > 채널 차단 · 시각 · (광고) 채널명 · 4:3 파노라마 가로 스와이프)
  if (tpl === 'brand_carousel') {
    const cards = (Array.isArray(br.carousel_cards) && br.carousel_cards.length)
      ? br.carousel_cards
      : [{ card_index: 1, header: msg.title || '안내 카드 1', body: msg.body || '', buttons: [{ label: '자세히보기', link_type: 'web_link', url: 'https://gomawartalk.com', button_actions: [] }] }];
    const cardsHtml = cards.map((card, ci) => {
      const cImg = String(card.image_url || card.image || '').trim();
      const cHead = String(card.header || ('카드 ' + (ci + 1))).trim();
      const cBodyHtml = renderV92UnifiedBodyHtml(card.body || '', msg.sheet_fallbacks || {}, null, selOptText);
      const cBtns = (Array.isArray(card.buttons) && card.buttons.length)
        ? card.buttons.slice(0, 2)
        : [{ label: '자세히보기', link_type: 'web_link', url: 'https://gomawartalk.com', button_actions: [] }];
      const visualHtml = ST.isUnlinkedTeaserMode
        ? buildExpertBlurLockCardHtml({ slot: 'carousel_card', compact: true })
        : (cImg
            ? ('<img src="' + esc(cImg) + '" alt="' + esc(cHead) + '">')
            : ('<div class="kk-carousel-img-fallback" style="background:linear-gradient(145deg,' + esc(meta.primaryCol || '#182232') + ',#0F172A)">' +
                '<span class="kk-carousel-brand-strip">' + esc(brandName) + '</span>' +
                '<span class="kk-carousel-visual-title">' + esc(cHead) + '</span>' +
              '</div>'));
      return '<div class="pe-series-carousel-card kk-carousel-card kk-real-car-card" data-carousel-card-idx="' + ci + '">' +
        '<div class="kk-real-car-img-wrap">' + visualHtml + '</div>' +
        '<div class="kk-ft-title">' + esc(cHead) + '</div>' +
        '<div class="kk-ft-divider" aria-hidden="true"></div>' +
        '<div class="kk-ft-body">' + cBodyHtml + '</div>' +
        '<div class="kk-ft-btns">' +
          cBtns.map(cb => renderInteractiveSeriesBtnHtml(cb, 'kk-ft-action-btn')).join('') +
        '</div>' +
      '</div>';
    }).join('');

    return '<div class="kk-scene-wrap' + arriveCls + '" data-timeline-idx="' + idx + '" data-source-tab="' + esc(sourceTab) + '" data-slot-index="' + slotIdx + '" data-branch-priority="' + pri + '" data-template-type="brand_carousel">' +
      '<div class="kk-ad-top-meta">' +
        '<div class="kk-ad-optout-line">수신거부 | 홈 &gt; 채널 차단</div>' +
        '<div class="kk-ad-time-line">' + esc(sendTimeKo) + '</div>' +
      '</div>' +
      '<div class="kk-carousel-block" data-series-msg-idx="' + idx + '" data-bubble-kind="carousel" data-template-type="brand_carousel">' +
        '<div class="kk-carousel-sender-head">' + avatarHtml + '<span>(광고) ' + esc(brandName) + '</span></div>' +
        '<div class="pe-series-carousel-track ib-carousel-track" id="pe-series-carousel-track" data-carousel-count="' + cards.length + '">' +
          cardsHtml +
        '</div>' +
      '</div>' +
    '</div>';
  }

  // ① 카카오 알림톡 (1:1 실물: 노란 바 '알림톡 도착' + 우상단 다크 원형 kakao 배지 + 승인 헤더 3유형 + 본문 + 채널추가/액션버튼)
  if (tpl === 'public_alimtalk' || tpl === 'custom_alimtalk') {
    const activeT3Slot = isSlot0Immediate ? t3Slot : null;
    const varMap = (pasteSpec && pasteSpec.variable_map && typeof pasteSpec.variable_map === 'object') ? pasteSpec.variable_map : {};
    let rawBody = String(msg.body || (activeT3Slot && activeT3Slot.fixedBody) || '');
    if (pasteSpec && pasteSpec.raw_template_text) {
      const mergedPaste = (Engine && typeof Engine.renderMergedPublicAlimtalk === 'function')
        ? Engine.renderMergedPublicAlimtalk(pasteSpec.raw_template_text, varMap)
        : { merged_text: pasteSpec.raw_template_text };
      if (mergedPaste && mergedPaste.merged_text) rawBody = mergedPaste.merged_text;
    }
    const bodyHtml = renderV92UnifiedBodyHtml(rawBody, msg.sheet_fallbacks || {}, activeT3Slot, selOptText, varMap);
    const btns = Array.isArray(msg.buttons) && msg.buttons.length
      ? msg.buttons
      : ((activeT3Slot && Array.isArray(activeT3Slot.fixedButtons)) ? activeT3Slot.fixedButtons.map(b => ({ label: b.name || '자세히 보기', link_type: 'web_link', url: b.url || 'https://gomawartalk.com', button_actions: [] })) : []);
    const btnsHtml = btns.map(bt => renderInteractiveSeriesBtnHtml(bt, 'kk-alim-action-btn')).join('');
    const unsubHtml = msg.unsubscribe_footer_btn
      ? '<button type="button" class="kk-alim-action-btn" data-series-action-btn="1" data-btn-label="소식 그만받기" data-btn-url="" data-btn-link-type="web_link" data-btn-tags="수신거부">소식 그만받기</button>'
      : '';

    const rawHdrType = String((pasteSpec && pasteSpec.header_type) || (alimMode === 'pro_logo_header' ? 'brand_logo' : '')).trim();
    const normalizedMsgTitle = String(msg.title || '').trim();
    const bodyAlreadyContainsTitle = !!(normalizedMsgTitle && rawBody.indexOf(normalizedMsgTitle) !== -1);
    const isDefaultThankYouAlimtalk =
      (tpl === 'public_alimtalk') &&
      (!rawHdrType) &&
      (isSlot0Immediate || /신청해\s*주셔서|감사합니다|접수되었습니다/.test(rawBody));
    const hdrType = rawHdrType
      ? rawHdrType
      : (isDefaultThankYouAlimtalk
          ? 'image_banner'
          : ((pasteSpec && (pasteSpec.header_title || pasteSpec.header_subtitle))
              ? 'emphasized_text'
              : ((normalizedMsgTitle && !bodyAlreadyContainsTitle) ? 'emphasized_text' : 'none')));
    const hdrSub = String((pasteSpec && pasteSpec.header_subtitle) || '').trim();
    const pasteHdrTitleRaw = String((pasteSpec && pasteSpec.header_title) || '').trim();
    const hdrTitleRaw = (hdrType === 'image_banner')
      ? ((pasteHdrTitleRaw && !(bodyAlreadyContainsTitle && pasteHdrTitleRaw === normalizedMsgTitle)) ? pasteHdrTitleRaw : '')
      : (pasteHdrTitleRaw || normalizedMsgTitle);
    const hdrTitleHtml = hdrTitleRaw
      ? renderV92UnifiedBodyHtml(hdrTitleRaw, msg.sheet_fallbacks || {}, activeT3Slot, selOptText, varMap)
      : '';
    const hdrImgUrl = String((pasteSpec && pasteSpec.header_image_url) || meta.logoSrc || '').trim();
    const extraInfo = String((pasteSpec && pasteSpec.extra_info) || '').trim();
    const chAddEnabled = !(pasteSpec && pasteSpec.channel_add_enabled === false) && !PE_SIM_STATE.simChannelAdded;
    const pingBadgeHtml = opts.showKakaoPing
      ? '<span class="kk-msg-ping" aria-hidden="true">💬 카톡!</span>'
      : '';

    let headerBlockHtml = '';
    if (hdrType === 'image_banner') {
      headerBlockHtml = (pasteSpec && pasteSpec.header_image_url)
        ? '<div class="kk-alim-hdr-img" data-kakao-hdr="image_banner"><img src="' + esc(pasteSpec.header_image_url) + '" alt=""></div>'
        : '<div class="kk-alim-hdr-banner" data-kakao-hdr="image_banner">' +
            '<div class="kk-alim-hdr-banner-title">' + (hdrTitleHtml || '신청해 주셔서<br>감사합니다.') + '</div>' +
            PARTNER_FOR_YOU_SVG +
          '</div>';
    } else if (hdrType === 'emphasized_text' && hdrTitleRaw) {
      headerBlockHtml = '<div class="kk-alim-hdr-emph" data-kakao-hdr="emphasized_text">' +
        (hdrSub ? ('<div class="kk-alim-hdr-emph-sub">' + esc(hdrSub) + '</div>') : '') +
        '<div class="kk-alim-hdr-emph-title">' + hdrTitleHtml + '</div>' +
      '</div>';
    } else if (hdrType === 'brand_logo') {
      headerBlockHtml = '<div class="kk-alim-hdr-logo" data-kakao-hdr="brand_logo">' +
        '<div class="kk-alim-hdr-logo-text">' +
          '<span class="kk-alim-hdr-logo-eyebrow">OFFICIAL CHANNEL</span>' +
          '<span class="kk-alim-hdr-logo-brand">' + (hdrTitleHtml || esc(brandName)) + '</span>' +
        '</div>' +
        (hdrImgUrl ? ('<img class="kk-alim-hdr-logo-img" src="' + esc(hdrImgUrl) + '" alt="' + esc(brandName) + '">') : '') +
      '</div>';
    }

    return '<div class="kk-scene-wrap' + arriveCls + '" data-timeline-idx="' + idx + '" data-source-tab="' + esc(sourceTab) + '" data-slot-index="' + slotIdx + '" data-branch-priority="' + pri + '" data-template-type="' + esc(tpl) + '">' +
      '<div class="kk-msg-row">' +
        avatarHtml +
        '<div class="kk-msg-col">' +
          '<div class="kk-sender-name">' + esc(brandName) + '</div>' +
          '<div class="kk-bubble-time-row">' +
            '<div class="pe-series-bubble is-alimtalk" data-series-msg-idx="' + idx + '" data-bubble-kind="alimtalk" data-template-type="' + esc(tpl) + '" data-alimtalk-mode="' + esc(alimMode) + '">' +
              '<span class="kk-kakao-badge" aria-hidden="true">kakao</span>' +
              '<div class="pe-series-bubble-bar"><span>알림톡 도착</span></div>' +
              '<div class="kk-alim-white-body">' +
                headerBlockHtml +
                '<div class="kk-alim-body">' + bodyHtml + '</div>' +
                (extraInfo ? ('<div class="kk-alim-extra-info">' + esc(extraInfo) + '</div>') : '') +
                (chAddEnabled
                  ? '<div class="kk-alim-chadd-block" id="pe-bubble-chadd-block">' +
                      '<div class="kk-alim-chadd-caption">채널 추가하고 이 채널의 광고와 마케팅 메시지를 카카오톡으로 받기</div>' +
                      '<div class="kk-alim-btns"><button type="button" class="kk-alim-btn-chadd" data-kk-chadd-trigger="1">채널 추가</button></div>' +
                    '</div>'
                  : '') +
                ((btnsHtml || unsubHtml) ? ('<div class="kk-alim-btns">' + btnsHtml + unsubHtml + '</div>') : '') +
              '</div>' +
            '</div>' +
            '<span class="kk-msg-time-col">' + pingBadgeHtml + '<span class="kk-msg-time">' + esc(sendTimeKo) + '</span></span>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  // ② 자유작성 친구톡 & 브랜드 M형 (본죽 실물 카톡 기준: 상단 수신거부/시각 · (광고) 채널명 · 풀블리드 이미지 · 16px 대칭 패딩 타이틀 · 인셋 구분선 · 본문 · 회색 버튼)
  const bodyHtml = renderV92UnifiedBodyHtml(msg.body || '', msg.sheet_fallbacks || {}, null, selOptText);
  const btnsHtml = (Array.isArray(msg.buttons) ? msg.buttons : []).map(bt => renderInteractiveSeriesBtnHtml(bt, 'kk-ft-action-btn')).join('');
  const unsubHtml = msg.unsubscribe_footer_btn
    ? '<button type="button" class="kk-ft-action-btn" data-series-action-btn="1" data-btn-label="소식 그만받기" data-btn-url="" data-btn-link-type="web_link" data-btn-tags="수신거부">소식 그만받기</button>'
    : '';
  const visHtml = ST.isUnlinkedTeaserMode
    ? ('<div class="kk-ft-img-full" data-teaser-blur="1">' + buildExpertBlurLockCardHtml({ slot: tpl === 'brand_m_type' ? 'brand_m_type' : 'friendtalk' }) + '</div>')
    : (msg.image_url
        ? ('<div class="kk-ft-img-full"><img src="' + esc(msg.image_url) + '" alt="' + esc(msg.title || brandName) + '"></div>')
        : ('<div class="kk-ft-img-placeholder" style="background:linear-gradient(145deg,' + esc(meta.primaryCol || '#182232') + ',#0F172A)">' +
            '<span class="ib-visual-ph-brand">' + esc(brandName) + '</span>' +
            '<span class="ib-visual-ph-title">' + esc(msg.title || '맞춤 혜택 안내') + '</span>' +
          '</div>'));

  const ftPingBadgeHtml = opts.showKakaoPing
    ? '<span class="kk-msg-ping is-inline" aria-hidden="true">💬 카톡!</span>'
    : '';
  return '<div class="kk-scene-wrap' + arriveCls + '" data-timeline-idx="' + idx + '" data-source-tab="' + esc(sourceTab) + '" data-slot-index="' + slotIdx + '" data-branch-priority="' + pri + '" data-template-type="' + esc(tpl) + '">' +
    '<div class="kk-ad-top-meta">' +
      '<div class="kk-ad-optout-line">수신거부 | 홈 &gt; 채널 차단</div>' +
      '<div class="kk-ad-time-line">' + esc(sendTimeKo) + ftPingBadgeHtml + '</div>' +
    '</div>' +
    '<div class="kk-msg-row">' +
      avatarHtml +
      '<div class="kk-msg-col">' +
        '<div class="kk-sender-name">(광고) ' + esc(brandName) + '</div>' +
        '<div class="kk-ft-card" data-series-msg-idx="' + idx + '" data-bubble-kind="' + (tpl === 'brand_m_type' ? 'brand_m_type' : 'ad_single') + '" data-template-type="' + esc(tpl) + '">' +
          visHtml +
          (msg.title
            ? ('<div class="kk-ft-title">' + esc(msg.title) + '</div><div class="kk-ft-divider" aria-hidden="true"></div>')
            : '') +
          '<div class="kk-ft-body">' + bodyHtml + '</div>' +
          ((btnsHtml || unsubHtml) ? ('<div class="kk-ft-btns">' + btnsHtml + unsubHtml + '</div>') : '') +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

/* ── V9.2 과제 3: 원본 슬롯 정확 역매핑 인라인/바텀시트 편집기 (openSeriesSlotEditor / saveSeriesSlotEditor) ── */
function extractV92SheetVarKeysLocal(text) {
  const keys = [];
  const s = String(text || '');
  const re = /#\{@([^}]+)\}/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    const k = String(m[1] || '').trim();
    if (k && keys.indexOf(k) === -1) keys.push(k);
  }
  return keys;
}

function detectV92AlimtalkAdWarning(text) {
  const s = String(text || '');
  const bad = [];
  if (/(?:초특가|파격\s*할인|타임세일|한정\s*특가|얼리버드\s*특가|특별\s*할인|할인|프로모션|쿠폰|할인권|이벤트)/.test(s)) {
    bad.push('광고성 표현(할인·특가·쿠폰·프로모션·이벤트)');
  }
  if (/\uB274\uC2A4\uB808\uD130/.test(s)) {
    bad.push('카카오 알림톡 금지어');
  }
  return bad;
}

function captureCurrentCarouselCardDraftFromDom() {
  const idx = SE_EDITOR_STATE.activeCardIdx;
  const card = SE_EDITOR_STATE.cardsDraft && SE_EDITOR_STATE.cardsDraft[idx];
  if (!card) return;
  const hdrInp = $('#ib-se-card-header');
  const bodyInp = $('#ib-se-card-body');
  if (hdrInp) {
    card.header = Array.from(String(hdrInp.value || '').replace(/[\r\n]+/g, ' ')).slice(0, 20).join('');
  }
  if (bodyInp) {
    const lines = String(bodyInp.value || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const clamped = lines.length > 11 ? lines.slice(0, 10).concat([lines.slice(10).join(' ')]).join('\n') : lines.join('\n');
    card.body = Array.from(clamped).slice(0, 180).join('');
  }
  const btnInputs = $$('[data-se-card-btn-idx]', $('#ib-se-body-host'));
  if (btnInputs.length && Array.isArray(card.buttons)) {
    btnInputs.forEach(inp => {
      const bi = Number(inp.dataset.seCardBtnIdx);
      if (card.buttons[bi]) {
        card.buttons[bi].label = Array.from(String(inp.value || '').replace(/[\r\n]+/g, ' ')).slice(0, 8).join('');
      }
    });
  }
}

function renderSeriesCarouselEditorBody() {
  const host = $('#ib-se-body-host');
  if (!host) return;
  const cards = SE_EDITOR_STATE.cardsDraft || [];
  const ci = Math.min(Math.max(0, SE_EDITOR_STATE.activeCardIdx), Math.max(0, cards.length - 1));
  SE_EDITOR_STATE.activeCardIdx = ci;
  const card = cards[ci] || { header: '', body: '', buttons: [{ label: '자세히보기' }] };
  const hdrChars = Array.from(String(card.header || '')).length;
  const bodyStr = String(card.body || '');
  const bodyChars = Array.from(bodyStr).length;
  const bodyBreaks = (bodyStr.match(/\n/g) || []).length;
  const btns = Array.isArray(card.buttons) ? card.buttons.slice(0, 2) : [];

  host.innerHTML =
    '<div class="ib-se-card-tabs" id="ib-se-card-tabs" role="tablist" aria-label="캐러셀 카드 선택">' +
      cards.map((_, i) =>
        '<button type="button" class="ib-se-card-tab' + (i === ci ? ' is-active' : '') + '" data-se-card-tab="' + i + '" role="tab" aria-selected="' + (i === ci ? 'true' : 'false') + '">카드 ' + (i + 1) + '</button>'
      ).join('') +
    '</div>' +
    '<div class="ib-se-field">' +
      '<div class="ib-se-label-row"><label for="ib-se-card-header">카드 ' + (ci + 1) + ' 헤더 (줄바꿈 불가 · 최대 20자)</label><span class="ib-se-counter' + (hdrChars >= 20 ? ' is-over' : '') + '" id="ib-se-card-header-cnt">' + hdrChars + '/20자</span></div>' +
      '<input type="text" class="ib-se-input" id="ib-se-card-header" maxlength="20" value="' + esc(card.header || '') + '" placeholder="최대 20자, 줄바꿈 자동 제거">' +
    '</div>' +
    '<div class="ib-se-field">' +
      '<div class="ib-se-label-row"><label for="ib-se-card-body">카드 ' + (ci + 1) + ' 본문 (최대 180자 · 줄바꿈 10회)</label><span class="ib-se-counter' + (bodyChars >= 180 || bodyBreaks > 10 ? ' is-over' : '') + '" id="ib-se-card-body-cnt">' + bodyChars + '/180자 · 줄바꿈 ' + bodyBreaks + '/10</span></div>' +
      '<textarea class="ib-se-textarea" id="ib-se-card-body" maxlength="180" rows="4" placeholder="카드 본문 (최대 180자)">' + esc(bodyStr) + '</textarea>' +
    '</div>' +
    btns.map((bt, bi) => {
      const blen = Array.from(String(bt.label || '')).length;
      return '<div class="ib-se-field">' +
        '<div class="ib-se-label-row"><label for="ib-se-card-btn-' + bi + '">버튼 ' + (bi + 1) + ' 문구 (최대 8자)</label><span class="ib-se-counter' + (blen >= 8 ? ' is-over' : '') + '" id="ib-se-card-btn-cnt-' + bi + '">' + blen + '/8자</span></div>' +
        '<input type="text" class="ib-se-input" id="ib-se-card-btn-' + bi + '" data-se-card-btn-idx="' + bi + '" maxlength="8" value="' + esc(bt.label || '') + '" placeholder="최대 8자">' +
      '</div>';
    }).join('');

  $$('[data-se-card-tab]', host).forEach(tabBtn => {
    tabBtn.onclick = () => {
      captureCurrentCarouselCardDraftFromDom();
      SE_EDITOR_STATE.activeCardIdx = Number(tabBtn.dataset.seCardTab) || 0;
      renderSeriesCarouselEditorBody();
    };
  });

  const hdrInp = $('#ib-se-card-header');
  if (hdrInp) {
    hdrInp.oninput = () => {
      const cleaned = Array.from(String(hdrInp.value || '').replace(/[\r\n]+/g, ' ')).slice(0, 20).join('');
      if (hdrInp.value !== cleaned) hdrInp.value = cleaned;
      card.header = cleaned;
      const cnt = $('#ib-se-card-header-cnt');
      const n = Array.from(cleaned).length;
      if (cnt) {
        cnt.textContent = n + '/20자';
        cnt.classList.toggle('is-over', n >= 20);
      }
    };
  }
  const bodyInp = $('#ib-se-card-body');
  if (bodyInp) {
    bodyInp.oninput = () => {
      const raw = String(bodyInp.value || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      const lines = raw.split('\n');
      const clampedBreaks = lines.length > 11 ? lines.slice(0, 10).concat([lines.slice(10).join(' ')]).join('\n') : raw;
      const cleaned = Array.from(clampedBreaks).slice(0, 180).join('');
      if (bodyInp.value !== cleaned) bodyInp.value = cleaned;
      card.body = cleaned;
      const cnt = $('#ib-se-card-body-cnt');
      const n = Array.from(cleaned).length;
      const brk = (cleaned.match(/\n/g) || []).length;
      if (cnt) {
        cnt.textContent = n + '/180자 · 줄바꿈 ' + brk + '/10';
        cnt.classList.toggle('is-over', n >= 180 || brk > 10);
      }
    };
  }
  $$('[data-se-card-btn-idx]', host).forEach(inp => {
    inp.oninput = () => {
      const bi = Number(inp.dataset.seCardBtnIdx);
      const cleaned = Array.from(String(inp.value || '').replace(/[\r\n]+/g, ' ')).slice(0, 8).join('');
      if (inp.value !== cleaned) inp.value = cleaned;
      if (card.buttons && card.buttons[bi]) card.buttons[bi].label = cleaned;
      const cnt = $('#ib-se-card-btn-cnt-' + bi);
      const n = Array.from(cleaned).length;
      if (cnt) {
        cnt.textContent = n + '/8자';
        cnt.classList.toggle('is-over', n >= 8);
      }
    };
  });
}

function renderSeriesGeneralFallbacksIntoHost(bodyText) {
  const wrap = $('#ib-se-fallbacks-wrap');
  if (!wrap) return;
  const keys = extractV92SheetVarKeysLocal(bodyText);
  if (!keys.length) {
    wrap.innerHTML = '';
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  wrap.innerHTML = keys.map((sfKey, i) => {
    const val = Array.from(String((SE_EDITOR_STATE.sheetFallbacksDraft && SE_EDITOR_STATE.sheetFallbacksDraft[sfKey]) || '맞춤 안내')).slice(0, 20).join('');
    if (SE_EDITOR_STATE.sheetFallbacksDraft) SE_EDITOR_STATE.sheetFallbacksDraft[sfKey] = val;
    const n = Array.from(val).length;
    return '<div class="ib-se-field">' +
      '<div class="ib-se-label-row"><label for="ib-se-fb-' + i + '"><code>#{@' + esc(sfKey) + '}</code> 미응답 대체 문자열 (최대 20자)</label><span class="ib-se-counter' + (n >= 20 ? ' is-over' : '') + '" id="ib-se-fb-cnt-' + i + '">' + n + '/20자</span></div>' +
      '<input type="text" class="ib-se-input" id="ib-se-fb-' + i + '" data-se-fb-key="' + esc(sfKey) + '" maxlength="20" value="' + esc(val) + '" placeholder="미응답 시 자동 대체될 문구 (≤20자)">' +
    '</div>';
  }).join('');

  $$('[data-se-fb-key]', wrap).forEach((inp, i) => {
    inp.oninput = () => {
      const k = inp.dataset.seFbKey;
      const cleaned = Array.from(String(inp.value || '')).slice(0, 20).join('');
      if (inp.value !== cleaned) inp.value = cleaned;
      SE_EDITOR_STATE.sheetFallbacksDraft[k] = cleaned;
      const cnt = $('#ib-se-fb-cnt-' + i);
      const n = Array.from(cleaned).length;
      if (cnt) {
        cnt.textContent = n + '/20자';
        cnt.classList.toggle('is-over', n >= 20);
      }
    };
  });
}

function extractEditableAlimtalkVars(rawTemplate, headerTitle, existingVarMap) {
  const autoNameRe = /^(?:이름|고객명|성함|신청자명|회원명|고객이름)$/;
  const editableKeys = [];
  let hasAutoName = false;
  const scanStr = [String(headerTitle || ''), String(rawTemplate || '')].join('\n');
  const re = /#\{([^{}\r\n]+)\}/g;
  let m;
  while ((m = re.exec(scanStr)) !== null) {
    const vn = String(m[1] || '').trim();
    if (!vn) continue;
    if (autoNameRe.test(vn)) {
      hasAutoName = true;
    } else if (vn.charAt(0) === '@') {
      continue;
    } else if (editableKeys.indexOf(vn) === -1) {
      editableKeys.push(vn);
    }
  }
  const vm = (existingVarMap && typeof existingVarMap === 'object') ? existingVarMap : {};
  Object.keys(vm).forEach(k => {
    const clean = String(k || '').trim();
    if (!clean || clean.charAt(0) === '@' || autoNameRe.test(clean)) return;
    if (editableKeys.indexOf(clean) === -1) editableKeys.push(clean);
  });
  return { hasAutoName, editableKeys };
}

function buildAlimtalkLivePreviewText(rawTemplate, varMap) {
  const tpl = String(rawTemplate || '');
  if (Engine && typeof Engine.renderMergedPublicAlimtalk === 'function') {
    const res = Engine.renderMergedPublicAlimtalk(tpl, varMap || {});
    if (res && typeof res.merged_text === 'string') {
      return res.merged_text.replace(/#\{\s*(?:이름|고객명|성함|신청자명|회원명|고객이름)\s*\}/g, '홍길동');
    }
  }
  return tpl.replace(/#\{([^{}\r\n]+)\}/g, (full, inner) => {
    const k = String(inner || '').trim();
    if (/^(?:이름|고객명|성함|신청자명|회원명|고객이름)$/.test(k)) return '홍길동';
    if (varMap && varMap[k] !== undefined && String(varMap[k]).trim() !== '') return String(varMap[k]);
    return full;
  });
}

function openSeriesSlotEditor(sourceTab, slotIndex, branchPriority) {
  stopTimeMachineTimers();
  pausePartnerSeriesAutoPlay();
  hideSeriesButtonActionToast();
  const camp = ST.selfEdit && ST.selfEdit.campaign;
  if (!camp) return false;
  if ((!camp.admin_5tabs || !camp.admin_5tabs.admin_tab4_interval) && Engine && typeof Engine.syncAdmin5TabsWithLegacyPayload === 'function') {
    Engine.syncAdmin5TabsWithLegacyPayload(camp, { direction: 'legacy_to_admin' });
  }
  const sTab = (sourceTab === 'admin_tab5_date') ? 'admin_tab5_date' : 'admin_tab4_interval';
  const sIdx = Math.max(0, Number(slotIndex) || 0);
  const pri = Math.max(1, Number(branchPriority) || 1);
  const tabObj = camp.admin_5tabs && camp.admin_5tabs[sTab];
  const slot = tabObj && Array.isArray(tabObj.slots) ? tabObj.slots[sIdx] : null;
  if (!slot || !Array.isArray(slot.branches) || !slot.branches.length) return false;
  const br = slot.branches.find(b => b && Number(b.priority) === pri) || slot.branches[0];
  const tpl = String(br.template_type || 'public_alimtalk');
  const msg = (br.message && typeof br.message === 'object') ? br.message : {};
  const pasteSpec = (br.alimtalk_paste_spec && typeof br.alimtalk_paste_spec === 'object') ? br.alimtalk_paste_spec : null;

  SE_EDITOR_STATE.open = true;
  SE_EDITOR_STATE.sourceTab = sTab;
  SE_EDITOR_STATE.slotIndex = sIdx;
  SE_EDITOR_STATE.branchPriority = Number(br.priority) || pri;
  SE_EDITOR_STATE.templateType = tpl;
  SE_EDITOR_STATE.hasVisual = !!(msg.image_url || msg.prompt_ko);
  SE_EDITOR_STATE.activeCardIdx = 0;
  SE_EDITOR_STATE.cardsDraft = tpl === 'brand_carousel'
    ? JSON.parse(JSON.stringify(Array.isArray(br.carousel_cards) ? br.carousel_cards : []))
    : [];
  SE_EDITOR_STATE.buttonsMeta = JSON.parse(JSON.stringify(Array.isArray(msg.buttons) ? msg.buttons : []));
  SE_EDITOR_STATE.sheetFallbacksDraft = Object.assign({}, msg.sheet_fallbacks || {});
  SE_EDITOR_STATE.alimtalkVarMapDraft = {};
  SE_EDITOR_STATE.alimtalkRawTemplate = '';

  const modal = $('#ib-series-slot-editor');
  const titleHead = $('#ib-se-title-heading');
  const subHead = $('#ib-se-sub-heading');
  const host = $('#ib-se-body-host');
  if (!modal || !host) return false;

  const coordLabel = sTab === 'admin_tab4_interval'
    ? (sIdx === 0 ? '신청 직후 알림톡' : ('간격발송 ' + (sIdx + 1) + '회차'))
    : ('지정일 발송 ' + (sIdx + 1) + '회차');
  const tplLabel = tpl === 'brand_carousel'
    ? '브랜드 캐러셀 (' + SE_EDITOR_STATE.cardsDraft.length + '장)'
    : (tpl === 'free_friendtalk' ? '자유작성 친구톡' : (tpl === 'brand_m_type' ? '브랜드메시지 M형' : '카카오 알림톡'));
  if (titleHead) titleHead.textContent = tplLabel + ' 수정';
  if (subHead) subHead.textContent = coordLabel;

  if (tpl === 'brand_carousel') {
    renderSeriesCarouselEditorBody();
  } else if (tpl === 'public_alimtalk' || tpl === 'custom_alimtalk') {
    // [Stage 5 과제 C] 알림톡 #{변수} 전용 입력 & 승인 고정 상수·버튼명 완전 잠금
    const rawTpl = String((pasteSpec && pasteSpec.raw_template_text) || msg.body || '');
    const hdrTpl = String((pasteSpec && pasteSpec.header_title) || msg.title || '');
    const initVarMap = Object.assign({}, (pasteSpec && pasteSpec.variable_map) || {});
    SE_EDITOR_STATE.alimtalkRawTemplate = rawTpl;
    SE_EDITOR_STATE.alimtalkVarMapDraft = initVarMap;

    const extracted = extractEditableAlimtalkVars(rawTpl, hdrTpl, initVarMap);
    const allScanText = [rawTpl, hdrTpl].concat(Object.values(initVarMap).map(v => String(v || ''))).join('\n');
    const lockedButtons = (SE_EDITOR_STATE.buttonsMeta || []).map(b => String((b && b.label) || '').trim()).filter(Boolean);
    if (msg.unsubscribe_footer_btn && lockedButtons.indexOf('소식 그만받기') === -1) {
      lockedButtons.push('소식 그만받기');
    }

    const previewText = buildAlimtalkLivePreviewText(rawTpl, initVarMap);
    const warnList = detectV92AlimtalkAdWarning(Object.values(initVarMap).join(' '));

    host.innerHTML =
      '<div class="ib-se-alim-lock-notice" id="ib-se-alim-lock-notice" data-alim-var-only-lock="1">' +
        '🔒 카카오 승인 고정 문구와 버튼명은 수정할 수 없으며, <code>#{변수}</code> 영역만 맞춤 수정됩니다.' +
      '</div>' +
      '<div class="ib-se-field">' +
        '<div class="ib-se-label-row"><label>🔒 승인 고정 원문 미리보기 (읽기 전용)</label><span class="ib-se-lock-chip">고정 잠금</span></div>' +
        '<div class="ib-se-readonly-box" id="ib-se-alim-readonly-preview" data-readonly-fixed="1" aria-readonly="true">' + esc(previewText) + '</div>' +
      '</div>' +
      (extracted.hasAutoName
        ? ('<div class="ib-se-field">' +
            '<div class="ib-se-label-row"><label><code>#{이름}</code> 자동 치환 변수</label><span class="ib-se-lock-chip">자동 치환 잠금</span></div>' +
            '<input type="text" class="ib-se-input is-locked" id="ib-se-alim-auto-name" value="홍길동 (고객 카카오 이름 자동 치환)" readonly disabled>' +
          '</div>')
        : '') +
      (extracted.editableKeys.length
        ? extracted.editableKeys.map((vk, vi) => {
            const val = String(initVarMap[vk] !== undefined ? initVarMap[vk] : '');
            const isLong = val.length > 40 || /내용|소개|안내|사항|포인트/.test(vk);
            return '<div class="ib-se-field">' +
              '<div class="ib-se-label-row"><label for="ib-se-alim-var-' + vi + '">✏️ <code>#{' + esc(vk) + '}</code> 변수 입력</label><span class="ib-se-var-badge">수정 가능</span></div>' +
              (isLong
                ? '<textarea class="ib-se-textarea" id="ib-se-alim-var-' + vi + '" data-se-alim-var="' + esc(vk) + '" rows="2" placeholder="#{' + esc(vk) + '} 영역에 들어갈 맞춤 문구">' + esc(val) + '</textarea>'
                : '<input type="text" class="ib-se-input" id="ib-se-alim-var-' + vi + '" data-se-alim-var="' + esc(vk) + '" value="' + esc(val) + '" placeholder="#{' + esc(vk) + '} 영역에 들어갈 맞춤 문구">') +
            '</div>';
          }).join('')
        : '<div class="ib-se-alim-no-custom-vars">이 알림톡은 승인 고정 문구로 구성되어 있으며, 아래 시트 대체값만 수정할 수 있습니다.</div>') +
      '<div class="ib-se-guard-box" id="ib-se-alim-guard"' + (warnList.length ? '' : ' hidden') + '>' +
        '<span id="ib-se-alim-guard-msg">⚠️ 알림톡 주의: ' + esc(warnList.join(', ')) + ' 감지 (저장 시 자동 정화)</span>' +
      '</div>' +
      '<div id="ib-se-fallbacks-wrap" hidden></div>' +
      (lockedButtons.length
        ? ('<div class="ib-se-field">' +
            '<div class="ib-se-label-row"><label>🔒 승인 고정 버튼명 (수정 불가)</label><span class="ib-se-lock-chip">고정 잠금</span></div>' +
            '<div class="ib-se-locked-btn-list">' +
              lockedButtons.map((lbl, bi) =>
                '<input type="text" class="ib-se-input is-locked" data-se-alim-locked-btn="' + bi + '" value="' + esc(lbl) + '" readonly disabled>'
              ).join('') +
            '</div>' +
          '</div>')
        : '');

    renderSeriesGeneralFallbacksIntoHost(allScanText);

    const previewEl = $('#ib-se-alim-readonly-preview');
    const guardBox = $('#ib-se-alim-guard');
    const guardMsg = $('#ib-se-alim-guard-msg');
    $$('[data-se-alim-var]', host).forEach(inp => {
      inp.oninput = () => {
        const vk = inp.dataset.seAlimVar;
        SE_EDITOR_STATE.alimtalkVarMapDraft[vk] = String(inp.value || '');
        if (previewEl) {
          previewEl.textContent = buildAlimtalkLivePreviewText(SE_EDITOR_STATE.alimtalkRawTemplate, SE_EDITOR_STATE.alimtalkVarMapDraft);
        }
        const combinedVars = Object.values(SE_EDITOR_STATE.alimtalkVarMapDraft).join(' ');
        const w = detectV92AlimtalkAdWarning(combinedVars);
        if (guardBox) guardBox.hidden = w.length === 0;
        if (guardMsg && w.length) guardMsg.textContent = '⚠️ 알림톡 주의: ' + w.join(', ') + ' 감지 (저장 시 자동 정화)';
        renderSeriesGeneralFallbacksIntoHost([SE_EDITOR_STATE.alimtalkRawTemplate, combinedVars].join('\n'));
      };
    });
  } else {
    // 자유작성 친구톡 · 브랜드 M형: 제목·본문·버튼 수정 허용 + 카카오 글자수 규격 가드 적용
    const isFt = (tpl === 'free_friendtalk');
    const maxBody = isFt ? (SE_EDITOR_STATE.hasVisual ? 400 : 1000) : 1000;
    const bodyStr = String(msg.body || '');
    const bodyLen = Array.from(bodyStr).length;

    host.innerHTML =
      '<div class="ib-se-field">' +
        '<div class="ib-se-label-row"><label for="ib-se-title">제목 · 헤더</label></div>' +
        '<input type="text" class="ib-se-input" id="ib-se-title" value="' + esc(msg.title || '') + '" placeholder="메시지 제목">' +
      '</div>' +
      '<div class="ib-se-field">' +
        '<div class="ib-se-label-row"><label for="ib-se-body">메시지 본문' + (isFt ? (SE_EDITOR_STATE.hasVisual ? ' (이미지형 최대 400자)' : ' (텍스트형 최대 1,000자)') : '') + '</label><span class="ib-se-counter' + (bodyLen > maxBody ? ' is-over' : '') + '" id="ib-se-body-counter">' + bodyLen + '/' + maxBody + '자</span></div>' +
        '<textarea class="ib-se-textarea" id="ib-se-body" rows="5"' + (isFt ? (' maxlength="' + maxBody + '"') : '') + '>' + esc(bodyStr) + '</textarea>' +
      '</div>' +
      '<div id="ib-se-fallbacks-wrap" hidden></div>' +
      (SE_EDITOR_STATE.buttonsMeta.length
        ? SE_EDITOR_STATE.buttonsMeta.map((bt, bi) =>
            '<div class="ib-se-field">' +
              '<div class="ib-se-label-row"><label for="ib-se-btn-' + bi + '">버튼 ' + (bi + 1) + ' 문구</label><span class="ib-se-counter">최대 14자</span></div>' +
              '<input type="text" class="ib-se-input" id="ib-se-btn-' + bi + '" data-se-btn-idx="' + bi + '" maxlength="14" value="' + esc(bt.label || '') + '">' +
            '</div>'
          ).join('')
        : '');

    renderSeriesGeneralFallbacksIntoHost(bodyStr);

    const bodyInp = $('#ib-se-body');
    const bodyCnt = $('#ib-se-body-counter');
    if (bodyInp) {
      bodyInp.oninput = () => {
        let v = String(bodyInp.value || '');
        if (isFt && Array.from(v).length > maxBody) {
          v = Array.from(v).slice(0, maxBody).join('');
          bodyInp.value = v;
        }
        const n = Array.from(v).length;
        if (bodyCnt) {
          bodyCnt.textContent = n + '/' + maxBody + '자';
          bodyCnt.classList.toggle('is-over', n > maxBody);
        }
        renderSeriesGeneralFallbacksIntoHost(v);
      };
    }
  }

  if ($('#btn-ib-se-close')) $('#btn-ib-se-close').onclick = () => closeSeriesSlotEditor();
  if ($('#btn-ib-se-cancel')) $('#btn-ib-se-cancel').onclick = () => closeSeriesSlotEditor();
  if ($('#btn-ib-se-save')) $('#btn-ib-se-save').onclick = () => saveSeriesSlotEditor();
  modal.hidden = false;
  return true;
}

function closeSeriesSlotEditor() {
  SE_EDITOR_STATE.open = false;
  const modal = $('#ib-series-slot-editor');
  if (modal) modal.hidden = true;
  return true;
}

function saveSeriesSlotEditor(directPatch) {
  const camp = ST.selfEdit && ST.selfEdit.campaign;
  if (!camp || !Engine || typeof Engine.updateUnifiedTimelineSlot !== 'function') return { ok: false };

  const coords = {
    sourceTab: SE_EDITOR_STATE.sourceTab,
    slotIndex: SE_EDITOR_STATE.slotIndex,
    branchPriority: SE_EDITOR_STATE.branchPriority
  };
  let patch = directPatch || null;
  const isAlim = (SE_EDITOR_STATE.templateType === 'public_alimtalk' || SE_EDITOR_STATE.templateType === 'custom_alimtalk');

  if (!patch) {
    if (SE_EDITOR_STATE.templateType === 'brand_carousel') {
      captureCurrentCarouselCardDraftFromDom();
      patch = { carousel_cards: JSON.parse(JSON.stringify(SE_EDITOR_STATE.cardsDraft || [])) };
    } else if (isAlim) {
      const nextVarMap = Object.assign({}, SE_EDITOR_STATE.alimtalkVarMapDraft || {});
      $$('[data-se-alim-var]', $('#ib-se-body-host')).forEach(inp => {
        const vk = inp.dataset.seAlimVar;
        if (vk) nextVarMap[vk] = String(inp.value || '');
      });
      patch = {
        alimtalk_variable_map: nextVarMap,
        sheet_fallbacks: Object.assign({}, SE_EDITOR_STATE.sheetFallbacksDraft || {})
      };
    } else {
      const titleInp = $('#ib-se-title');
      const bodyInp = $('#ib-se-body');
      const btnInputs = $$('[data-se-btn-idx]', $('#ib-se-body-host'));
      const nextBtns = (SE_EDITOR_STATE.buttonsMeta || []).map((bt, bi) => {
        const inp = btnInputs.find(el => Number(el.dataset.seBtnIdx) === bi);
        return Object.assign({}, bt, { label: inp ? String(inp.value || '').trim() : bt.label });
      });
      patch = {
        title: titleInp ? String(titleInp.value || '') : undefined,
        body: bodyInp ? String(bodyInp.value || '') : undefined,
        buttons: nextBtns,
        sheet_fallbacks: Object.assign({}, SE_EDITOR_STATE.sheetFallbacksDraft || {})
      };
    }
  }

  const res = Engine.updateUnifiedTimelineSlot(camp, coords, patch, { mutate: true });
  if (!res || !res.ok) return res;

  ST.selfEdit.alimtalkSlots = PartnerEditHelper ? PartnerEditHelper.extractAlimtalkSlots(camp) : [];
  renderPartnerEditAlimtalkScope('tab3');
  renderPartnerEditAlimtalkScope('tab4');
  renderPartnerEditAlimtalkScope('tab5');
  ST.selfEdit.hasSeriesSlotEdits = true;
  ST.selfEdit.hasUserEdits = true;

  const pinKey = 'series.' + coords.sourceTab + '.' + coords.slotIndex + '.p' + coords.branchPriority;
  const pinLbl = coords.sourceTab === 'admin_tab4_interval'
    ? (coords.slotIndex === 0 ? '신청 직후 알림톡' : ('간격발송 ' + (coords.slotIndex + 1) + '회차'))
    : ('지정일 발송 ' + (coords.slotIndex + 1) + '회차');
  PE_PIN_STATE.edits[pinKey] = {
    key: pinKey,
    label: pinLbl,
    kind: 'series',
    stepKey: 'step4_series',
    originalValue: '',
    newValue: SE_EDITOR_STATE.templateType === 'brand_carousel'
      ? '캐러셀 카드 수정'
      : (isAlim ? '알림톡 #{변수} 수정' : String(patch.body || patch.title || '메시지 수정'))
  };
  if (PE_PIN_STATE.order.indexOf(pinKey) === -1) PE_PIN_STATE.order.push(pinKey);

  closeSeriesSlotEditor();
  renderPartnerStepSeries(buildLivePartnerPreviewCampaign(), { animateLatest: false });
  const chatEl = $('#pe-series-chatroom');
  if (chatEl) {
    try { chatEl.scrollTop = 0; } catch (e) {}
  }
  renderPinEditChipTray();
  syncPartnerSelfEditDirtyState();
  showBotToast(isAlim ? '승인 고정 문구를 유지한 채 #{변수}만 즉시 반영했어요.' : '메시지 수정 내용이 즉시 반영했어요.');
  return res;
}

function bindSimRoasInteractiveController(rootEl, campaign, coreCtx, activeSlots, rerenderFn, opts) {
  if (!rootEl) return;
  teardownRoasControllerHost(rootEl, { settleHud: false });
  rootEl._roasClosing = false;
  ACTIVE_ROAS_HOSTS.add(rootEl);
  const o = opts || {};
  const dashEl = rootEl.querySelector('.ib-roas-dash') || rootEl;
  const locKey = (dashEl && dashEl.dataset && dashEl.dataset.roasCardLoc) || 'drawer';
  const metrics = computeActiveSlotsRoasMetrics(campaign, coreCtx, activeSlots, ST);
  const locState = getOrInitRoasSimState(locKey, metrics, false);
  const cockpitEl = rootEl.querySelector('[data-roas-cockpit="1"]');

  const recomputeAndPaint = (paintOpts) => {
    const sim = computeRoasThrottleSimulation(metrics, locState);
    applyRoasSimulationToDom(rootEl, sim, paintOpts);
    if (paintOpts && (paintOpts.rebuildLeftTicks || paintOpts.rebuildRightTicks)) {
      bindTickButtons();
    }
    return sim;
  };

  const applyApplicantValue = (rawNum, triggerPopDelay) => {
    const nextApp = Math.max(1, Math.min(1000000, Math.round(Number(rawNum) || 1)));
    locState.userCustomizedCohort = true;
    locState.applicantCount = nextApp;
    locState.convertedCount = Math.max(1, Math.min(nextApp, Math.round(nextApp * (locState.conversionRatio || 0.03))));
    const sim = recomputeAndPaint({ rebuildRightTicks: true, skipHudText: rootEl._roasDragging });
    if (typeof triggerPopDelay === 'number') {
      scheduleRoasGlassHudPop(rootEl, sim, triggerPopDelay);
    }
    return sim;
  };

  const applyConvertedValue = (rawNum, triggerPopDelay) => {
    const safeMax = Math.max(1, Math.round(Number(locState.applicantCount) || 1));
    const nextConv = Math.max(1, Math.min(safeMax, Math.round(Number(rawNum) || 1)));
    locState.userCustomizedCohort = true;
    locState.convertedCount = nextConv;
    locState.conversionRatio = nextConv / safeMax;
    const sim = recomputeAndPaint({ skipHudText: rootEl._roasDragging });
    if (typeof triggerPopDelay === 'number') {
      scheduleRoasGlassHudPop(rootEl, sim, triggerPopDelay);
    }
    return sim;
  };

  // 1) [1회 모집 | 1년 상시] 모드 전환 세그먼트 알약
  const closeAllPopEditors = () => {
    $$('[data-roas-pop-editor]', rootEl).forEach(el => { el.hidden = true; });
  };
  $$('[data-roas-mode-btn]', rootEl).forEach(btn => {
    btn.onclick = () => {
      const nextMode = btn.dataset.roasModeBtn === 'evergreen' ? 'evergreen' : 'one_time';
      if (locState.mode === nextMode) return;
      closeAllPopEditors();
      const spec = getPartnerRoasModeSpec(nextMode);
      locState.mode = nextMode;
      if (locState.userCustomizedCohort) {
        locState.applicantCount = Math.max(1, Math.min(1000000, Math.round(Number(locState.applicantCount) || spec.defaultApplicant)));
        locState.convertedCount = Math.max(1, Math.min(locState.applicantCount, Math.round(Number(locState.convertedCount) || 1)));
        locState.conversionRatio = locState.convertedCount / locState.applicantCount;
      } else {
        locState.applicantCount = spec.defaultApplicant;
        locState.convertedCount = spec.defaultConverted;
        locState.conversionRatio = spec.defaultConverted / spec.defaultApplicant;
      }
      const sim = recomputeAndPaint({ rebuildLeftTicks: true, rebuildRightTicks: true });
      scheduleRoasGlassHudPop(rootEl, sim, 80);
    };
  });

  // 2) [객단가 ✎] 인라인 보정 알약
  const currentPriceKrw = Math.max(0, Math.min(999999999, Math.round(Number(metrics && metrics.ticketPrice) || 0)));
  const applyNewPrice = (numVal) => {
    const clamped = Math.max(0, Math.min(999999999, Math.round(Number(numVal) || 0)));
    if (!ST.selfEdit) ST.selfEdit = {};
    ST.selfEdit.customTicketPriceKrw = clamped;
    ST.roasUnitPriceWon = clamped;
    if (ST.selfEdit.roasPriceEditing) ST.selfEdit.roasPriceEditing[locKey] = false;
    if (coreCtx && typeof coreCtx === 'object') {
      if (!coreCtx.core_offer || typeof coreCtx.core_offer !== 'object') coreCtx.core_offer = {};
      coreCtx.core_offer.actual_ticket_price_krw = clamped;
    }
    if (campaign && campaign.campaign_core_context) {
      if (!campaign.campaign_core_context.core_offer) campaign.campaign_core_context.core_offer = {};
      campaign.campaign_core_context.core_offer.actual_ticket_price_krw = clamped;
    }
    if (typeof rerenderFn === 'function') {
      rerenderFn(clamped, '', { popDelayMs: 90 });
    }
  };
  $$('[data-roas-price-edit-toggle="1"]', rootEl).forEach(btn => {
    btn.onclick = () => {
      closeAllPopEditors();
      if (!ST.selfEdit) ST.selfEdit = {};
      if (!ST.selfEdit.roasPriceEditing) ST.selfEdit.roasPriceEditing = {};
      ST.selfEdit.roasPriceEditing[locKey] = true;
      if (typeof rerenderFn === 'function') {
        rerenderFn(null, 'ib-roas-price-input-' + locKey, { skipAnim: true });
      }
    };
  });
  const inp = rootEl.querySelector('[data-roas-price-input="1"]');
  const applyBtn = rootEl.querySelector('[data-roas-price-apply="1"]');
  let priceEditDone = false;
  const cancelPriceEdit = () => {
    if (priceEditDone) return;
    priceEditDone = true;
    if (ST.selfEdit && ST.selfEdit.roasPriceEditing) ST.selfEdit.roasPriceEditing[locKey] = false;
    if (!rootEl._roasClosing && isRoasHostVisibleInOpenModal(rootEl) && typeof rerenderFn === 'function') {
      rerenderFn(null, '', { skipAnim: true });
    }
  };
  const commitFromInput = (fromBlur) => {
    if (priceEditDone || !inp) return;
    if (rootEl._roasClosing || !isRoasHostVisibleInOpenModal(rootEl)) {
      priceEditDone = true;
      if (ST.selfEdit && ST.selfEdit.roasPriceEditing) ST.selfEdit.roasPriceEditing[locKey] = false;
      return;
    }
    const parsed = (typeof parseRoasSafeIntegerInput === 'function')
      ? parseRoasSafeIntegerInput(inp.value, { min: 0, max: 999999999, fallback: currentPriceKrw, allowFreeKeyword: true })
      : { valid: true, value: Math.max(0, Math.min(999999999, parseInt(String(inp.value || '').replace(/[^\d]/g, ''), 10) || 0)) };
    if (!parsed.valid) {
      cancelPriceEdit();
      return;
    }
    priceEditDone = true;
    if (fromBlur && parsed.value === currentPriceKrw) {
      if (ST.selfEdit && ST.selfEdit.roasPriceEditing) ST.selfEdit.roasPriceEditing[locKey] = false;
      if (typeof rerenderFn === 'function') rerenderFn(null, '', { skipAnim: true });
      return;
    }
    applyNewPrice(parsed.value);
  };
  if (applyBtn) {
    applyBtn.onpointerdown = e => { if (e && e.preventDefault) e.preventDefault(); };
    applyBtn.onclick = () => commitFromInput(false);
  }
  if (inp) {
    inp.onkeydown = e => {
      if (e && e.key === 'Enter') {
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
        commitFromInput(false);
      } else if (e && e.key === 'Escape') {
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
        cancelPriceEdit();
      }
    };
    inp.onblur = () => {
      commitFromInput(true);
    };
  }

  // 3) 좌·우 숫자 배지 탭 ➔ 대모수(1만~10만+)·전환 인원 인라인 직접 입력
  ['left', 'right'].forEach(side => {
    const toggleBtn = rootEl.querySelector('[data-roas-val-edit="' + side + '"]');
    const popEl = rootEl.querySelector('[data-roas-pop-editor="' + side + '"]');
    const popInp = rootEl.querySelector('[data-roas-pop-inp="' + side + '"]');
    const popApply = rootEl.querySelector('[data-roas-pop-apply="' + side + '"]');
    if (!toggleBtn || !popEl || !popInp) return;
    let popSessionDone = false;

    const cancelPop = () => {
      if (popSessionDone) return;
      popSessionDone = true;
      popEl.hidden = true;
      popInp.value = String(side === 'left' ? locState.applicantCount : locState.convertedCount);
    };
    const commitPop = () => {
      if (popSessionDone || popEl.hidden) return;
      popSessionDone = true;
      popEl.hidden = true;
      if (rootEl._roasClosing || !isRoasHostVisibleInOpenModal(rootEl)) return;
      const maxAllowed = side === 'left' ? 1000000 : Math.max(1, locState.applicantCount);
      const curFallback = side === 'left' ? locState.applicantCount : locState.convertedCount;
      const parsed = (typeof parseRoasSafeIntegerInput === 'function')
        ? parseRoasSafeIntegerInput(popInp.value, { min: 1, max: maxAllowed, fallback: curFallback })
        : { valid: /\d/.test(String(popInp.value || '')), value: Math.max(1, Math.min(maxAllowed, parseInt(String(popInp.value || '').replace(/[^\d]/g, ''), 10) || 1)) };
      if (!parsed.valid) {
        popInp.value = String(curFallback);
        return;
      }
      popInp.value = String(parsed.value);
      if (side === 'left') applyApplicantValue(parsed.value, 80);
      else applyConvertedValue(parsed.value, 80);
    };
    toggleBtn.onpointerdown = e => {
      if (!popEl.hidden && e && e.preventDefault) e.preventDefault();
    };
    toggleBtn.onclick = e => {
      if (e && e.stopPropagation) e.stopPropagation();
      const willOpen = popEl.hidden;
      closeAllPopEditors();
      if (willOpen) {
        popSessionDone = false;
        popInp.value = String(side === 'left' ? locState.applicantCount : locState.convertedCount);
        popEl.hidden = false;
        popInp.focus();
        try { popInp.select(); } catch (err) {}
      }
    };
    if (popApply) {
      popApply.onpointerdown = e => { if (e && e.preventDefault) e.preventDefault(); };
      popApply.onclick = () => commitPop();
    }
    popInp.onkeydown = e => {
      if (e && e.key === 'Enter') {
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
        commitPop();
      } else if (e && e.key === 'Escape') {
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
        cancelPop();
      }
    };
    popInp.onblur = () => {
      if (!popEl.hidden) commitPop();
    };
  });

  // 4) 눈금 라벨 탭 점프
  function bindTickButtons() {
    $$('[data-roas-tick-side]', rootEl).forEach(btn => {
      btn.onclick = e => {
        if (e && e.stopPropagation) e.stopPropagation();
        closeAllPopEditors();
        const side = btn.dataset.roasTickSide;
        const val = Number(btn.dataset.roasTickVal) || 1;
        if (side === 'left') applyApplicantValue(val, 90);
        else applyConvertedValue(val, 90);
      };
    });
  }
  bindTickButtons();

  // 5) 양쪽 세로 스로틀 게이지 60fps PointerEvents 드래그 & 트랙 탭 점프
  const sideAbortHandlers = [];
  ['left', 'right'].forEach(side => {
    const trackEl = rootEl.querySelector('[data-roas-track="' + side + '"]');
    if (!trackEl) return;
    let activePointerId = null;

    const updateByClientY = (clientY) => {
      const rect = trackEl.getBoundingClientRect();
      const h = Math.max(1, rect.height || ROAS_GAUGE_TRACK_HEIGHT_PX);
      const ratio = Math.max(0, Math.min(1, 1 - ((clientY - rect.top) / h)));
      if (side === 'left') {
        const nextApp = roasRatioToApplicant(ratio, locState.mode);
        applyApplicantValue(nextApp);
      } else {
        const nextConv = roasRatioToConverted(ratio, locState.applicantCount);
        applyConvertedValue(nextConv);
      }
    };

    const releaseTrackDrag = (shouldPopHud, popDelay) => {
      const hadActive = (activePointerId !== null);
      const pid = activePointerId;
      activePointerId = null;
      trackEl.classList.remove('is-dragging');
      if (hadActive) {
        try {
          if (trackEl.releasePointerCapture) trackEl.releasePointerCapture(pid);
        } catch (err) {}
      }
      if (!rootEl.querySelector('.ib-roas-track-hit.is-dragging')) {
        rootEl._roasDragging = false;
        if (cockpitEl) cockpitEl.classList.remove('is-dragging');
      }
      if (hadActive && shouldPopHud && !rootEl._roasClosing && isRoasHostVisibleInOpenModal(rootEl)) {
        const finalSim = computeRoasThrottleSimulation(metrics, locState);
        scheduleRoasGlassHudPop(rootEl, finalSim, typeof popDelay === 'number' ? popDelay : 110);
      }
    };

    sideAbortHandlers.push(abortOpts => {
      const settle = Boolean(abortOpts && abortOpts.settleHud);
      releaseTrackDrag(settle, 0);
    });

    const finishDrag = (e) => {
      if (activePointerId === null) return;
      if (e && typeof e.pointerId === 'number' && e.pointerId !== activePointerId) return;
      const isCancelEvt = Boolean(e && e.type === 'pointercancel');
      const canPop = !rootEl._roasClosing && isRoasHostVisibleInOpenModal(rootEl);
      releaseTrackDrag(canPop, isCancelEvt ? 0 : 110);
    };

    trackEl.onpointerdown = e => {
      if (!e || rootEl._roasClosing) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      closeAllPopEditors();
      if (e.preventDefault) e.preventDefault();
      activePointerId = (typeof e.pointerId === 'number') ? e.pointerId : 1;
      rootEl._roasDragging = true;
      if (cockpitEl) cockpitEl.classList.add('is-dragging');
      trackEl.classList.add('is-dragging');
      try { if (trackEl.setPointerCapture) trackEl.setPointerCapture(activePointerId); } catch (err) {}
      recedeRoasGlassHud(rootEl);
      updateByClientY(e.clientY);
    };
    trackEl.onpointermove = e => {
      if (activePointerId === null || !e) return;
      if (typeof e.pointerId === 'number' && e.pointerId !== activePointerId) return;
      if (rootEl._roasClosing || !isRoasHostVisibleInOpenModal(rootEl)) {
        releaseTrackDrag(false, 0);
        return;
      }
      if (e.preventDefault) e.preventDefault();
      updateByClientY(e.clientY);
    };
    trackEl.onpointerup = finishDrag;
    trackEl.onpointercancel = finishDrag;
    trackEl.onlostpointercapture = e => {
      if (activePointerId !== null) finishDrag(e);
    };
    trackEl.onkeydown = e => {
      if (!e) return;
      const stepDelta = (e.key === 'ArrowUp' || e.key === 'PageUp') ? 0.06 : ((e.key === 'ArrowDown' || e.key === 'PageDown') ? -0.06 : 0);
      if (!stepDelta) return;
      if (e.preventDefault) e.preventDefault();
      if (side === 'left') {
        const curR = roasApplicantToRatio(locState.applicantCount, locState.mode);
        applyApplicantValue(roasRatioToApplicant(curR + stepDelta, locState.mode), 110);
      } else {
        const curR = roasConvertedToRatio(locState.convertedCount, locState.applicantCount);
        applyConvertedValue(roasRatioToConverted(curR + stepDelta, locState.applicantCount), 110);
      }
    };
  });

  rootEl._roasAbortDrag = (abortOpts) => {
    sideAbortHandlers.forEach(fn => { try { fn(abortOpts); } catch (e) {} });
    rootEl._roasDragging = false;
    if (cockpitEl) cockpitEl.classList.remove('is-dragging');
  };

  // 6) 모달 최초 오픈 후 380ms 자동 1회 스프링 HUD 시연
  if (o.runInitialPop) {
    const initialSim = computeRoasThrottleSimulation(metrics, locState);
    recedeRoasGlassHud(rootEl);
    scheduleRoasGlassHudPop(rootEl, initialSim, typeof o.popDelayMs === 'number' ? o.popDelayMs : 380);
  }
}

function renderPartnerStepSeries(liveCampaign, renderOpts) {
  const rOpts = renderOpts || {};
  const box = $('#pe-step-series');
  if (!box) return;
  const c = liveCampaign || buildLivePartnerPreviewCampaign() || {};
  if (c && (!c.admin_5tabs || !c.admin_5tabs.admin_tab4_interval) && Engine && typeof Engine.syncAdmin5TabsWithLegacyPayload === 'function') {
    Engine.syncAdmin5TabsWithLegacyPayload(c, { direction: 'legacy_to_admin' });
    if (ST.selfEdit && ST.selfEdit.campaign && (!ST.selfEdit.campaign.admin_5tabs || !ST.selfEdit.campaign.admin_5tabs.admin_tab4_interval)) {
      Engine.syncAdmin5TabsWithLegacyPayload(ST.selfEdit.campaign, { direction: 'legacy_to_admin' });
    }
  }
  const coreCtx = (c.campaign_core_context) || (c.meta && c.meta.campaign_core_context) || {};
  const brandName = getPartnerBrandDisplayName(c);
  const logoSrc = getPartnerBrandLogoSrc(c);
  const primaryCol = getPartnerBrandPrimaryColor(c);
  const brandMeta = { logoSrc, primaryCol };
  const brOpts = getSeriesBranchOptions(c);
  const selBr = Math.min(brOpts.length - 1, Math.max(0, Number(PE_SIM_STATE.selectedBranch) || 0));
  const selOptText = brOpts[selBr] || brOpts[0] || (coreCtx.qualifying_question && Array.isArray(coreCtx.qualifying_question.options) && coreCtx.qualifying_question.options[0]) || '실제 성공 사례와 수익 구조';
  const activePath = PE_SIM_STATE.seriesPath === 'cold_missed' ? 'cold_missed' : 'hot_attended';
  const t3Slot = (ST.selfEdit.alimtalkSlots || []).find(s => s && s.slotId === 'tab3');

  const unifiedTimeline = (Engine && typeof Engine.buildUnifiedSeriesTimeline === 'function')
    ? Engine.buildUnifiedSeriesTimeline(c)
    : [];
  const evaluatedTimeline = (Engine && typeof Engine.evaluateTimelineForPersonaPath === 'function')
    ? Engine.evaluateTimelineForPersonaPath(unifiedTimeline, activePath)
    : unifiedTimeline;
  const totalSlots = Math.max(1, evaluatedTimeline.length);
  const simCursor = Math.min(Math.max(0, Number(PE_SIM_STATE.simCursor) || 0), totalSlots - 1);
  PE_SIM_STATE.simCursor = simCursor;

  const curItem = evaluatedTimeline[simCursor] || null;
  const curBranches = (curItem && Array.isArray(curItem.branches)) ? curItem.branches : [];
  const slotBranchMap = PE_SIM_STATE.slotBranchIndexMap || {};
  const hasSlotBranches = curBranches.length >= 2;
  let activeBranchIdx = 0;
  if (hasSlotBranches) {
    if (typeof slotBranchMap[simCursor] === 'number' && curBranches[slotBranchMap[simCursor]]) {
      activeBranchIdx = slotBranchMap[simCursor];
    } else if (curItem && curItem.selectedBranch) {
      const foundBi = curBranches.findIndex(b => b && Number(b.priority) === Number(curItem.selectedBranch.priority));
      activeBranchIdx = foundBi >= 0 ? foundBi : 0;
    }
  }
  const activeBranch = (hasSlotBranches ? curBranches[activeBranchIdx] : (curItem && (curItem.selectedBranch || curBranches[0]))) || {};
  const curTpl = String(activeBranch.template_type || 'public_alimtalk');
  const isAlimtalkTurn = (curTpl === 'public_alimtalk' || curTpl === 'custom_alimtalk');
  const curPri = Number(activeBranch.priority) || 1;
  const curSourceTab = (curItem && curItem.sourceTab) || 'admin_tab4_interval';
  const curSlotIndex = Number(curItem && curItem.slotIndex) || 0;

  // 1) 최상단 0px 풀스크린 광폭 실제 카카오톡 채널 화면
  const statusClock = formatPartnerKakaoTimeKo(curItem);
  const dateCapsuleText = formatPartnerKakaoDateCapsule(curItem, simCursor, c) + ' ›';
  const singleBubbleHtml = curItem
    ? buildRealKakaoSingleSceneHtml(curItem, simCursor, c, brandName, brandMeta, t3Slot, selOptText, {
        isArriving: rOpts.animateLatest !== false,
        showKakaoPing: !!rOpts.showKakaoPing,
        overrideBranch: activeBranch
      })
    : '<div class="kk-scene-wrap"><div class="kk-system-pill">등록된 메시지가 없습니다</div></div>';

  const chAddBarHtml = (isAlimtalkTurn && !PE_SIM_STATE.simChannelAdded)
    ? ('<div class="kk-channel-action-bar" id="pe-series-ch-action-bar">' +
        '<button type="button" class="kk-ch-act-btn" id="btn-pe-kk-bar-ch-add"><span class="kk-ch-badge-ico">Ch+</span><span>채널 추가</span></button>' +
        '<span class="kk-ch-act-divider" aria-hidden="true"></span>' +
        '<button type="button" class="kk-ch-act-btn is-mute" id="btn-pe-kk-bar-mute"><span>🚫</span><span>알림톡 차단</span></button>' +
      '</div>')
    : '';

  const realPhoneScreenHtml =
    '<div class="pe-series-phone-screen" id="pe-series-phone-screen" data-channel-added="' + (PE_SIM_STATE.simChannelAdded ? '1' : '0') + '">' +
      '<div class="kk-status-bar" aria-hidden="true">' +
        '<span class="kk-status-time">' + esc(statusClock) + '</span>' +
        '<span class="kk-status-icons">' +
          '<svg width="14" height="10" viewBox="0 0 14 10" fill="currentColor"><rect x="0" y="6" width="2.2" height="4" rx="0.6"/><rect x="3.5" y="4" width="2.2" height="6" rx="0.6"/><rect x="7" y="2" width="2.2" height="8" rx="0.6"/><rect x="10.5" y="0" width="2.2" height="10" rx="0.6"/></svg>' +
          '<svg width="18" height="10" viewBox="0 0 20 10" fill="none"><rect x="0.8" y="0.8" width="16.4" height="8.4" rx="2" stroke="currentColor" stroke-width="1.3"/><rect x="2.6" y="2.6" width="11.5" height="4.8" rx="1" fill="currentColor"/><path d="M18.4 3.2v3.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>' +
        '</span>' +
      '</div>' +
      '<div class="pe-series-kk-head" id="pe-series-kk-head">' +
        '<span class="kk-head-left">' +
          '<span class="kk-head-back" aria-hidden="true">←</span>' +
          '<span class="kk-head-name">' + esc(brandName) + '</span>' +
          '<span class="kk-official-badge" aria-label="공식 채널 인증">✔</span>' +
          '<button type="button" class="kk-head-friend-badge" id="btn-pe-kk-friend-toggle" title="탭하면 채널 미추가 상태로 되돌립니다"' + (PE_SIM_STATE.simChannelAdded ? '' : ' hidden') + '>💛 친구 추가됨</button>' +
        '</span>' +
        '<span class="kk-head-right">' +
          '<span class="kk-head-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span>' +
          '<button type="button" class="kk-head-icon-btn" id="btn-pe-kk-head-all" aria-label="전체 메시지 한눈에" title="전체 메시지 한눈에"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>' +
        '</span>' +
      '</div>' +
      chAddBarHtml +
      '<div class="pe-series-chatroom" id="pe-series-chatroom">' +
        '<div class="kk-date-capsule" id="kk-date-capsule">' + esc(dateCapsuleText) + '</div>' +
        singleBubbleHtml +
      '</div>' +
      '<div class="pe-series-timewarp" id="pe-series-timewarp" aria-hidden="true" role="button" tabindex="-1" title="화면을 탭하면 바로 넘어갑니다">' +
        '<div class="kk-tw-card" id="pe-series-tw-card">' +
          '<div class="kk-tw-capsule" id="pe-series-tw-capsule">⏳ 하루가 지나</div>' +
          '<div class="kk-tw-headline" id="pe-series-tw-headline">1일 뒤 · 오전 10:00 발송</div>' +
          '<div class="kk-tw-witty" id="pe-series-tw-witty">☀️ 하룻밤 자고 출근길 카톡 열어볼 시간</div>' +
          '<div class="kk-tw-progress-track" aria-hidden="true"><div class="kk-tw-progress-fill" id="pe-series-tw-progress-fill"></div></div>' +
          '<div class="kk-tw-skip-hint">화면을 탭하면 바로 넘어갑니다 ▸</div>' +
        '</div>' +
      '</div>' +
    '</div>';

  // 2) 3층 초슬림 하단 조종 독 (최상단 3px 분할 진행선 + [다중 분기 시 맞춤 발송 대상 바] + 1행 단칼 AI 포인트·[✏️ 수정] + 2행 [☰ 4/4 시리즈 ▾]·[💰 예상 수익]·노란 타임머신 알약 + 3행 최하단 다크 CTA)
  const segProgressHtml = evaluatedTimeline.map((_, idx) =>
    '<span class="ib-seg-bar-item' + (idx === simCursor ? ' is-active' : (idx < simCursor ? ' is-done' : '')) + '" data-sim-seg-idx="' + idx + '"></span>'
  ).join('');

  const crispPt = buildCrispPartnerPoint(curItem, activeBranch, simCursor, totalSlots, activeBranchIdx);
  const branchBarHtml = hasSlotBranches
    ? ('<div class="ib-dock-branch-bar" id="ib-dock-branch-bar" role="tablist" aria-label="맞춤 발송 대상 전환">' +
        '<span class="ib-dock-branch-caption">맞춤 발송 대상:</span>' +
        '<div class="ib-outer-branch-switch">' +
          curBranches.slice(0, 3).map((b, bi) =>
            '<button type="button" class="ib-outer-branch-btn' + (bi === activeBranchIdx ? ' is-active' : '') + '" data-series-branch-idx="' + bi + '" role="tab" aria-selected="' + (bi === activeBranchIdx ? 'true' : 'false') + '">' +
              esc(formatFriendlyBranchTabLabel(b, bi)) +
            '</button>'
          ).join('') +
        '</div>' +
      '</div>')
    : '';

  const isLastTurn = simCursor >= totalSlots - 1;
  const nextItem = !isLastTurn ? evaluatedTimeline[simCursor + 1] : null;
  const nextBtnText = isLastTurn
    ? '💰 예상 수익 보기 ▶'
    : formatPartnerNextTransitionLabel(nextItem, simCursor + 1, totalSlots, curItem);
  const lockPrefix = (ST.selfEdit && ST.selfEdit.adminPreview) ? '🔒 ' : '';

  const bottomDockHtml =
    '<div class="ib-series-bottom-dock" id="ib-series-bottom-dock">' +
      '<div class="ib-sim-process-bar" id="ib-sim-process-bar" role="progressbar" aria-label="시나리오 진행도" aria-valuemin="1" aria-valuemax="' + totalSlots + '" aria-valuenow="' + (simCursor + 1) + '">' +
        segProgressHtml +
      '</div>' +
      branchBarHtml +
      '<div class="ib-dock-inner">' +
        '<div class="ib-dock-row-1">' +
          '<div class="ib-dock-crisp-point" id="ib-series-why-line">' +
            '<span class="ib-crisp-badge is-' + esc(crispPt.tone) + '">' + esc(crispPt.badge) + '</span>' +
            '<span class="ib-crisp-line">' + esc(crispPt.line) + '</span>' +
          '</div>' +
          '<div class="ib-dock-r1-acts">' +
            '<button type="button" class="ib-dock-edit-chip" id="btn-series-edit-current" data-open-slot-editor="1" data-source-tab="' + esc(curSourceTab) + '" data-slot-index="' + curSlotIndex + '" data-branch-priority="' + curPri + '">✏️ 수정</button>' +
          '</div>' +
        '</div>' +
        '<div class="ib-dock-row-2">' +
          '<button type="button" class="ib-dock-step-pill" id="btn-series-step-menu" aria-expanded="false" aria-controls="pe-top-chrome-drawer">☰ ' + lockPrefix + '4/4 시리즈 ▾</button>' +
          '<button type="button" class="ib-dock-roas-chip' + (PE_SIM_STATE.summaryDrawerOpen ? ' is-active' : '') + '" id="btn-pe-series-summary-sheet" aria-expanded="' + (PE_SIM_STATE.summaryDrawerOpen ? 'true' : 'false') + '">💰 예상 수익</button>' +
          '<div class="ib-dock-tm-group">' +
            '<button type="button" class="ib-dock-tm-icon-btn" id="btn-sim-prev" aria-label="이전 메시지" title="이전 메시지"' + (simCursor <= 0 ? ' disabled' : '') + '>◀</button>' +
            (isLastTurn
              ? '<button type="button" class="ib-dock-tm-icon-btn" id="btn-sim-replay" aria-label="처음으로" title="처음부터 다시 보기">↺</button>'
              : '') +
            '<button type="button" class="ib-dock-tm-pill' + (isLastTurn ? ' is-finale' : '') + '" id="btn-sim-next"' + (isLastTurn ? ' data-tm-finale="1"' : '') + '>' + esc(nextBtnText) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';

  // 3) Stage 10 양쪽 세로 스로틀 게이지 + 투명 글래스 HUD [💰 예상 수익] 모달 (position: fixed z-index: 9999)
  const drawerRoasCardHtml = (typeof buildSimRoasMembershipCardHtml === 'function')
    ? buildSimRoasMembershipCardHtml(c, coreCtx, { isPrimaryId: true, location: 'drawer', activeSlots: evaluatedTimeline, showCloseBtn: true })
    : '';
  const summaryDrawerHtml =
    '<div class="ib-roas-modal-backdrop" id="ib-series-summary-sheet"' + (PE_SIM_STATE.summaryDrawerOpen ? '' : ' hidden') + '>' +
      '<div class="ib-roas-modal-card" role="dialog" aria-modal="true" aria-label="예상 매출 시뮬레이션">' +
        '<div id="ib-summary-roas-host">' + drawerRoasCardHtml + '</div>' +
      '</div>' +
    '</div>';

  // 4) [📋 전체 한눈에] 모달 (M/D 분수 오해 없는 한글 시점 라벨)
  const allOverviewRowsHtml = evaluatedTimeline.map((it, idx) => {
    const b0 = it.selectedBranch || (Array.isArray(it.branches) && it.branches[0]) || {};
    const bMsg = (b0 && b0.message) || {};
    const tLabel = b0.template_type === 'brand_carousel'
      ? '브랜드 캐러셀'
      : (b0.template_type === 'free_friendtalk' ? '자유작성 친구톡' : (b0.template_type === 'brand_m_type' ? '브랜드 M형' : '카카오 알림톡'));
    const snip = Array.from(String(bMsg.title || bMsg.body || '').replace(/\s+/g, ' ').trim()).slice(0, 56).join('');
    const prevIt = idx > 0 ? evaluatedTimeline[idx - 1] : null;
    return '<div class="ib-all-ov-row' + (idx === simCursor ? ' is-current' : '') + '">' +
      '<div class="ib-all-ov-main">' +
        '<div class="ib-all-ov-top">' +
          '<span class="ib-all-ov-step">' + esc(formatPartnerProcessStepLabel(it, idx, prevIt)) + '</span>' +
          '<span class="ib-all-ov-type">' + esc(tLabel) + '</span>' +
        '</div>' +
        '<div class="ib-all-ov-snip">' + esc(snip || '(메시지 내용)') + '</div>' +
      '</div>' +
      '<div class="ib-all-ov-acts">' +
        '<button type="button" class="ib-all-ov-btn" data-all-jump-idx="' + idx + '">보기</button>' +
        '<button type="button" class="ib-all-ov-btn is-edit" data-open-slot-editor="1" data-source-tab="' + esc(it.sourceTab || 'admin_tab4_interval') + '" data-slot-index="' + (Number(it.slotIndex) || 0) + '" data-branch-priority="' + (Number(b0.priority) || 1) + '">✏️ 수정</button>' +
      '</div>' +
    '</div>';
  }).join('');

  const allOverviewModalHtml =
    '<div class="ib-roas-modal-backdrop" id="ib-series-all-modal"' + (PE_SIM_STATE.allOverviewModalOpen ? '' : ' hidden') + '>' +
      '<div class="ib-roas-modal-card" role="dialog" aria-modal="true" aria-label="전체 메시지 한눈에 보기">' +
        '<div class="ib-roas-modal-head">' +
          '<span class="ib-roas-modal-title">📋 전체 메시지 한눈에 (' + evaluatedTimeline.length + '통)</span>' +
          '<button type="button" class="pe-sheet-close" id="btn-ib-all-modal-close" aria-label="닫기">✕</button>' +
        '</div>' +
        '<div class="ib-all-ov-list">' + allOverviewRowsHtml + '</div>' +
      '</div>' +
    '</div>';

  const prevRoasHost = $('#ib-summary-roas-host');
  if (prevRoasHost) {
    prevRoasHost._roasClosing = true;
    teardownRoasControllerHost(prevRoasHost, { settleHud: false });
  }
  box.innerHTML =
    '<div class="pe-series-phone is-single-scene-stage" data-series-view-mode="single_scene" data-current-idx="' + simCursor + '" data-total-slots="' + totalSlots + '" data-teaser-mode="' + (ST.isUnlinkedTeaserMode ? '1' : '0') + '">' +
      realPhoneScreenHtml +
      bottomDockHtml +
      summaryDrawerHtml +
      allOverviewModalHtml +
    '</div>';

  const stageEl = $('#stage-self-edit');
  if (stageEl && stageEl.classList) {
    stageEl.classList.toggle('is-roas-modal-open', !!(PE_SIM_STATE.summaryDrawerOpen || PE_SIM_STATE.allOverviewModalOpen));
  }

  // 이벤트 바인딩
  if ($('#btn-series-step-menu')) $('#btn-series-step-menu').onclick = () => togglePeTopChromeDrawer();
  if ($('#btn-pe-kk-head-all')) $('#btn-pe-kk-head-all').onclick = () => toggleSeriesAllOverviewModal(true);
  if ($('#btn-pe-kk-friend-toggle')) $('#btn-pe-kk-friend-toggle').onclick = () => togglePartnerChannelAddedState(false);
  if ($('#pe-series-timewarp')) $('#pe-series-timewarp').onclick = () => skipActiveTimewarpNow();

  $$('[data-series-branch-idx]', box).forEach(btn => {
    btn.onclick = () => switchPartnerSeriesBranch(Number(btn.dataset.seriesBranchIdx) || 0);
  });
  if ($('#btn-pe-series-summary-sheet')) $('#btn-pe-series-summary-sheet').onclick = () => toggleSeriesSummaryDrawer();
  if ($('#btn-ib-all-modal-close')) $('#btn-ib-all-modal-close').onclick = () => toggleSeriesAllOverviewModal(false);
  const sumBg = $('#ib-series-summary-sheet');
  if (sumBg) sumBg.onclick = e => { if (e && e.target === sumBg) toggleSeriesSummaryDrawer(false); };
  const allBg = $('#ib-series-all-modal');
  if (allBg) allBg.onclick = e => { if (e && e.target === allBg) toggleSeriesAllOverviewModal(false); };
  $$('[data-all-jump-idx]', box).forEach(btn => {
    btn.onclick = () => jumpToTimeMachineScene(Number(btn.dataset.allJumpIdx) || 0);
  });
  if ($('#btn-sim-prev')) $('#btn-sim-prev').onclick = () => prevTimeMachineSim();
  if ($('#btn-sim-replay')) $('#btn-sim-replay').onclick = () => jumpToTimeMachineScene(0);
  if ($('#btn-sim-next')) {
    $('#btn-sim-next').onclick = () => {
      if (isLastTurn) {
        toggleSeriesSummaryDrawer(true);
      } else {
        advanceTimeMachineSim();
      }
    };
  }
  if ($('#btn-pe-kk-bar-ch-add')) {
    $('#btn-pe-kk-bar-ch-add').onclick = e => triggerRealPartnerChannelAdd(e && e.currentTarget);
  }
  $$('[data-kk-chadd-trigger="1"]', box).forEach(btn => {
    btn.onclick = e => {
      if (e && e.preventDefault) e.preventDefault();
      if (e && e.stopPropagation) e.stopPropagation();
      triggerRealPartnerChannelAdd(btn);
    };
  });
  if ($('#btn-pe-kk-bar-mute')) $('#btn-pe-kk-bar-mute').onclick = () => showBotToast('실제 카카오톡의 알림톡 차단 버튼과 동일한 위치입니다.');

  $$('[data-open-slot-editor]', box).forEach(btn => {
    btn.onclick = e => {
      if (e && e.preventDefault) e.preventDefault();
      if (e && e.stopPropagation) e.stopPropagation();
      toggleSeriesAllOverviewModal(false);
      openSeriesSlotEditor(btn.dataset.sourceTab, Number(btn.dataset.slotIndex), Number(btn.dataset.branchPriority));
    };
  });
  $$('[data-series-action-btn]', box).forEach(btn => {
    btn.onclick = e => {
      if (e && e.preventDefault) e.preventDefault();
      if (e && e.stopPropagation) e.stopPropagation();
      const rawTags = String(btn.dataset.btnTags || '').trim();
      showSeriesButtonActionToast({
        label: btn.dataset.btnLabel || btn.textContent || '버튼',
        url: btn.dataset.btnUrl || '',
        linkType: btn.dataset.btnLinkType || 'web_link',
        tags: rawTags ? rawTags.split(',').filter(Boolean) : []
      }, btn);
    };
  });

  // [💰 예상 수익] 양쪽 세로 스로틀 게이지 & 글래스 HUD 바인딩 (단일 리졸버 일원화)
  refreshPartnerDrawerRoasCard(false);

  const chatEl = $('#pe-series-chatroom');
  if (chatEl) {
    try { chatEl.scrollTop = 0; } catch (e) {}
  }
  applyDomPinBadges();
}

/* V8.8/V8.9 오버레이 서랍 (#pe-top-chrome-drawer) + 4단계 화살표 스텝퍼 + 좌하단 플로팅 단계·메뉴 버블 + visualViewport 실시간 동기화 */
let PE_LAST_VV_HEIGHT = 0;
let PE_VV_REALIGN_TIMERS = [];

function clearVisualViewportRealignTimers() {
  PE_VV_REALIGN_TIMERS.forEach(id => { try { clearTimeout(id); } catch (e) {} });
  PE_VV_REALIGN_TIMERS = [];
}

function getFloatingMenuStepShortLabel(stepKey) {
  const s = normalizePartnerSimStepKey(stepKey || (typeof PE_SIM_STATE !== 'undefined' && PE_SIM_STATE.step) || 'step1_inflow');
  if (s === 'step1_inflow') return '1/4 유입(썸네일)';
  if (s === 'step2_landing') return '2/4 신청페이지';
  if (s === 'step3_form') return '3/4 신청폼';
  return '4/4 메시지 시리즈';
}

function syncFloatingMenuPill() {
  const pill = $('#btn-pe-floating-menu-pill');
  const step = normalizePartnerSimStepKey((typeof PE_SIM_STATE !== 'undefined' && PE_SIM_STATE.step) || 'step1_inflow');
  if (pill) {
    pill.hidden = !!(typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.dockOpen) || (step === 'step4_series');
    const lockPrefix = (ST.selfEdit && ST.selfEdit.adminPreview) ? '🔒 ' : '';
    pill.textContent = '☰ ' + lockPrefix + getFloatingMenuStepShortLabel(step) + ' ▾';
  }
  const stepper = $('#pe-flow-arrow-stepper') || $('#pe-drawer-step-grid');
  if (stepper && stepper.querySelectorAll) {
    stepper.querySelectorAll('[data-pe-flow-step], [data-pe-drawer-step]').forEach(btn => {
      const btnStep = btn.dataset.peFlowStep || btn.dataset.peDrawerStep || '';
      const active = (btnStep === step);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }
  const drawerAllBtn = $('#btn-pe-drawer-all-overview');
  if (drawerAllBtn) {
    drawerAllBtn.hidden = (step !== 'step4_series');
  }
  const inflowBar = $('#pe-inflow-flow-bar');
  if (inflowBar) {
    inflowBar.hidden = (step !== 'step1_inflow');
    if (inflowBar.querySelectorAll) {
      inflowBar.querySelectorAll('[data-pe-flow-step]').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.peFlowStep === step);
      });
    }
  }
}

function setPeTopChromeDrawerOpen(open) {
  const next = !!open;
  if (next) stopTimeMachineTimers();
  const drawer = $('#pe-top-chrome-drawer');
  const backdrop = $('#pe-top-chrome-backdrop');
  const pill = $('#btn-pe-floating-menu-pill');
  if (drawer) {
    drawer.classList.toggle('is-open', next);
    drawer.setAttribute('aria-hidden', next ? 'false' : 'true');
  }
  if (backdrop) {
    backdrop.classList.toggle('is-open', next);
    backdrop.setAttribute('aria-hidden', next ? 'false' : 'true');
  }
  if (pill) {
    pill.setAttribute('aria-expanded', next ? 'true' : 'false');
  }
  if (!next) closePartnerTeamActorBarIfOpen();
  return next;
}

function togglePeTopChromeDrawer() {
  const drawer = $('#pe-top-chrome-drawer');
  const isOpen = !!(drawer && drawer.classList && drawer.classList.contains('is-open'));
  return setPeTopChromeDrawerOpen(!isOpen);
}

function syncSelfEditVisualViewport(opts) {
  const o = opts || {};
  const stage = $('#stage-self-edit');
  if (!stage || !stage.style) return false;
  if (ST.stage !== 'self-edit') {
    stage.style.position = '';
    stage.style.left = '';
    stage.style.right = '';
    stage.style.top = '';
    stage.style.height = '';
    stage.style.maxHeight = '';
    PE_LAST_VV_HEIGHT = 0;
    return false;
  }
  const vv = (typeof window !== 'undefined' && window.visualViewport) ? window.visualViewport : null;
  const rawH = (vv && typeof vv.height === 'number' && vv.height > 0)
    ? vv.height
    : ((typeof window !== 'undefined' && window.innerHeight) || (typeof document !== 'undefined' && document.documentElement && document.documentElement.clientHeight) || 0);
  const rawTop = (vv && typeof vv.offsetTop === 'number') ? vv.offsetTop : 0;
  const h = Math.max(200, Math.round(rawH));
  const t = Math.max(0, Math.round(rawTop));
  const heightChanged = (PE_LAST_VV_HEIGHT > 0 && Math.abs(h - PE_LAST_VV_HEIGHT) >= 4);
  PE_LAST_VV_HEIGHT = h;

  stage.style.position = 'fixed';
  stage.style.left = '0px';
  stage.style.right = '0px';
  stage.style.top = t + 'px';
  stage.style.height = h + 'px';
  stage.style.maxHeight = h + 'px';

  const isSwitchingTarget = (typeof PE_INLINE_STATE !== 'undefined' && Date.now() < (Number(PE_INLINE_STATE.switchingTargetUntil) || 0));
  const allowRealign = (o.realign !== false) && !isSwitchingTarget && (heightChanged || o.realign === true);
  if (typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.dockOpen && PE_INLINE_STATE.activeKey && allowRealign) {
    alignTargetRightAboveToast(PE_INLINE_STATE.activeKey, PE_INLINE_STATE.lastElRect || null);
  }
  return { top: t, height: h, heightChanged };
}

function scheduleVisualViewportRealign() {
  clearVisualViewportRealignTimers();
  syncSelfEditVisualViewport({ realign: true });
  [80, 220, 380].forEach(delay => {
    try {
      const tid = setTimeout(() => {
        if (ST.stage === 'self-edit' && typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.dockOpen) {
          syncSelfEditVisualViewport({ realign: true });
        }
      }, delay);
      PE_VV_REALIGN_TIMERS.push(tid);
    } catch (e) {}
  });
}

function goPartnerSimStep(stepKey, opts) {
  const options = opts || {};
  closePartnerTeamActorBarIfOpen();
  setPeTopChromeDrawerOpen(false);
  if (typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.dockOpen) {
    finishLiveFieldDockOnOutsideExit();
  }
  const nextStep = normalizePartnerSimStepKey(stepKey);
  PE_SIM_STATE.step = nextStep;
  ST.selfEdit.activeTab = normalizePartnerEditTabKey(nextStep);
  ST.selfEdit.viewMode = 'preview';
  if (nextStep !== 'step4_series') {
    stopTimeMachineTimers();
    clearPartnerSeriesTimers();
    hideSeriesButtonActionToast();
    closeSeriesSlotEditor();
    PE_SIM_STATE.summaryDrawerOpen = false;
    PE_SIM_STATE.allOverviewModalOpen = false;
    const roasHost = $('#ib-summary-roas-host');
    if (roasHost) {
      roasHost._roasClosing = true;
      teardownRoasControllerHost(roasHost, { settleHud: false });
    }
    const stageEl = $('#stage-self-edit');
    if (stageEl && stageEl.classList) stageEl.classList.remove('is-roas-modal-open');
  }
  PE_SMART_HEADER_STATE.programmaticScrollUntil = 0;
  PE_SMART_HEADER_STATE.lastScrollTop = 0;
  setSmartLandingHeaderHidden(false);

  const tabSelect = $('#pe-tab-select');
  if (tabSelect && tabSelect.value !== nextStep) tabSelect.value = nextStep;

  const p1 = $('#pe-step-inflow');
  const p2 = $('#pe-preview-tab1');
  const p3 = $('#pe-step-form');
  const p4 = $('#pe-step-series');
  if (p1) p1.hidden = (nextStep !== 'step1_inflow');
  if (p2) p2.hidden = (nextStep !== 'step2_landing');
  if (p3) p3.hidden = (nextStep !== 'step3_form');
  if (p4) p4.hidden = (nextStep !== 'step4_series');
  PE_TAB_KEYS.forEach(k => { const ed = $('#pe-edit-' + k); if (ed) ed.hidden = true; });

  const live = buildLivePartnerPreviewCampaign();
  syncStep3FormDropdownLabel(live);
  syncUnifiedPhoneHeader(live);

  if (nextStep === 'step1_inflow') {
    renderPartnerStepInflow(live);
  } else if (nextStep === 'step2_landing') {
    ensurePartnerPreviewIframeMounted();
    postPartnerPreviewRender();
  } else if (nextStep === 'step3_form') {
    renderPartnerStepForm(live);
  } else if (nextStep === 'step4_series') {
    if (!options.keepSeriesState) {
      stopTimeMachineTimers();
      PE_SIM_STATE.seriesStage = 'unified';
      PE_SIM_STATE.seriesViewMode = 'simulation';
      PE_SIM_STATE.simCursor = 0;
      PE_SIM_STATE.simBranchChoice = null;
      PE_SIM_STATE.simChannelAdded = false;
      PE_SIM_STATE.summaryDrawerOpen = false;
      PE_SIM_STATE.seriesStepCursor = 0;
      PE_SIM_STATE.seriesShowAll = false;
      PE_SIM_STATE.seriesAutoPlay = false;
      PE_SIM_STATE.rescueActive = false;
      PE_SIM_STATE.rescueStep = 0;
    } else if (PE_INLINE_STATE.enabled) {
      stopTimeMachineTimers();
      PE_SIM_STATE.seriesAutoPlay = false;
    }
    renderPartnerStepSeries(live, { animateLatest: true });
  }
  syncPartnerGmtPreviewBar();
  syncUnifiedPhoneHeader(live);
  applyDomPinBadges();
  updatePartnerSmartCta();
  if (!options.keepScroll) setPartnerScrollTopInstant(getPartnerScrollContainer(), 0);
  return nextStep;
}

function resetPartnerSimulator() {
  clearPartnerSeriesTimers();
  hideSeriesButtonActionToast();
  closeSeriesSlotEditor();
  closePartnerTeamActorBarIfOpen();
  closeDemoKakaoLoginSheet();
  closeApplyConfirmPopup();
  cancelLiveFieldDock();
  setPartnerInlineEditSkin(false);
  PE_SIM_STATE.inflowChannel = 'kakao';
  PE_SIM_STATE.selectedAnswers = {};
  PE_SIM_STATE.selectedBranch = 0;
  PE_SIM_STATE.seriesPath = 'hot_attended';
  PE_SIM_STATE.seriesStage = 'unified';
  PE_SIM_STATE.seriesStepCursor = 0;
  PE_SIM_STATE.seriesShowAll = false;
  PE_SIM_STATE.seriesAutoPlay = true;
  PE_SIM_STATE.rescueActive = false;
  PE_SIM_STATE.rescueStep = 0;
  return goPartnerSimStep('step1_inflow');
}

/* ═══════════════ V8.4 실물 디자인 그대로 인라인 편집 스킨 + 하단 1칸 실시간 도킹 입력바 (#pe-live-field-dock) ═══════════════ */
function buildPinNumberMap() {
  const map = {};
  (PE_PIN_STATE.order || []).forEach((k, idx) => { map[k] = idx + 1; });
  return map;
}

function getInlineEditToggleButtonLabel() {
  return PE_INLINE_STATE.active ? '↩ 체험 화면' : '✏️ 수정하기';
}

function getSectionEditButtonLabel() {
  return getInlineEditToggleButtonLabel();
}

function resolveStepForPinTarget(targetKey) {
  const k = String(targetKey || '');
  if (k === 'landing.admin_title' || k === 'landing.description' || k === 'landing.thumb_headline' || k === 'photos.thumb') return 'step1_inflow';
  if (k.indexOf('form.') === 0 || k === 'memo.form') return 'step3_form';
  if (k.indexOf('alimtalk.') === 0 || k === 'memo.series') return 'step4_series';
  return 'step2_landing';
}

function resolveLandingBlockForTarget(targetKey) {
  const k = String(targetKey || '');
  const m = k.match(/block([1-5])/);
  if (m) return Number(m[1]) || 1;
  if (k === 'landing.apply_btn_text') return 5;
  return 1;
}

function resolveSeriesTabForTarget(targetKey) {
  const k = String(targetKey || '');
  if (k.indexOf('alimtalk.tab4') === 0) return 'interval';
  if (k.indexOf('alimtalk.tab5') === 0) return 'date';
  return 'instant';
}

function detectCurrentLandingBlockStep() {
  try {
    const captured = capturePartnerModeScrollAnchor('tab1', 'preview');
    const ak = String((captured && captured.anchorKey) || '').toLowerCase();
    const m = ak.match(/(?:block|sec)([1-5])/);
    if (m) return Number(m[1]);
  } catch (e) {}
  return 1;
}

function composeCombinedPartnerMemo() {
  const m = PE_PIN_STATE.sectionMemos || {};
  const parts = [];
  if (String(m.design || '').trim()) parts.push('[아이콘·디자인 요청] ' + String(m.design).trim());
  if (String(m.form || '').trim()) parts.push('[신청폼 문항 요청] ' + String(m.form).trim());
  if (String(m.series || '').trim()) parts.push('[메시지 변경 요청] ' + String(m.series).trim());
  if (String(m.general || '').trim()) parts.push(String(m.general).trim());
  const joined = parts.join('\n');
  if ($('#pe-additional-memo')) $('#pe-additional-memo').value = joined;
  return joined;
}

function splitStep3PointParts(rawStr) {
  const raw = String(rawStr || '');
  const sepIdx = raw.indexOf(' — ');
  if (sepIdx !== -1) {
    return {
      head: raw.slice(0, sepIdx).trim().replace(/^(?:\d+편\.|STEP\s*0?\d+\s*[—:\-]?|PART\s*0?\d+\s*[—:\-]?)\s*/i, ''),
      sub: raw.slice(sepIdx + 3).trim()
    };
  }
  return { head: raw.replace(/^(?:\d+편\.|STEP\s*0?\d+\s*[—:\-]?|PART\s*0?\d+\s*[—:\-]?)\s*/i, '').trim(), sub: '' };
}

function readOriginalValueForKey(targetKey) {
  const k = String(targetKey || '').trim();
  if (k.indexOf('memo.') === 0) return '';
  const orig = ST.selfEdit.originalDraft || ST.selfEdit.initialState || ST.selfEdit.campaign || {};
  const t1 = orig.tab1_basic_settings || {};
  const t1L = orig.tab1_landing || {};
  const thumb = t1.thumbnail_500x280 || {};
  const blks = (orig.tab2_landing_content && Array.isArray(orig.tab2_landing_content.blocks_1000px)) ? orig.tab2_landing_content.blocks_1000px : [];
  const blk = n => blks.find(b => b && Number(b.step) === n) || blks[n - 1] || {};
  const b4 = blk(4), b5 = blk(5);
  const prof = (b4.profile && typeof b4.profile === 'object') ? b4.profile : {};

  if (k === 'landing.admin_title') return String(t1L.admin_title || t1.title_30chars || '').slice(0, 30);
  if (k === 'landing.description') return String(t1.description || t1L.description || '');
  if (k === 'landing.apply_btn_text') return String(t1.apply_btn_text || '무료 신청하기');
  if (k === 'landing.thumb_headline') return String(thumb.headline || blk(1).title || t1L.admin_title || t1.title_30chars || '');
  if (k === 'landing.block1.tag') return String(blk(1).tag || '');
  if (k === 'landing.block1.title') return String(blk(1).title || thumb.headline || '');
  if (k === 'landing.block1.subtitle') return String(blk(1).subtitle || '');
  if (k === 'landing.block1.spec_1') return String(blk(1).spec_1 || '핵심 기준 정리');
  if (k === 'landing.block1.spec_2') return String(blk(1).spec_2 || '바로 쓰는 실천법');
  if (k === 'landing.block1.spec_3') return String(blk(1).spec_3 || '카톡 3초 무료 발송');
  if (k === 'landing.block2.eyebrow') return String(blk(2).eyebrow || '');
  if (k === 'landing.block2.title') return String(blk(2).title || '');
  if (k === 'landing.block2.bottom_quote') return String(blk(2).bottom_quote || '');
  if (k.indexOf('landing.block2.items.') === 0) {
    const idx = Number(k.split('.').pop()) || 0;
    const it = (Array.isArray(blk(2).items) ? blk(2).items[idx] : '') || '';
    return (it && typeof it === 'object') ? String(it.text || it.title || '') : String(it);
  }
  if (k === 'landing.block3.eyebrow') return String(blk(3).eyebrow || '');
  if (k === 'landing.block3.title') return String(blk(3).title || '');
  const b3SubM = k.match(/^landing\.block3\.points\.(\d+)\.(head|sub)$/);
  if (b3SubM) {
    const idx = Number(b3SubM[1]) || 0;
    const pt = (Array.isArray(blk(3).points) ? blk(3).points[idx] : '') || '';
    const full = (pt && typeof pt === 'object') ? String(pt.text || pt.title || '') : String(pt);
    const parts = splitStep3PointParts(full);
    return b3SubM[2] === 'head' ? parts.head : parts.sub;
  }
  if (k.indexOf('landing.block3.points.') === 0) {
    const idx = Number(k.split('.').pop()) || 0;
    const pt = (Array.isArray(blk(3).points) ? blk(3).points[idx] : '') || '';
    return (pt && typeof pt === 'object') ? String(pt.text || pt.title || '') : String(pt);
  }
  if (k === 'landing.block4.eyebrow') return String(b4.eyebrow || '');
  if (k === 'landing.block4.title') return String(b4.title || '');
  if (k === 'landing.block4.profile_name') return String(prof.name || '');
  if (k === 'landing.block4.profile_bio') return String(prof.bio || '');
  if (k === 'landing.block4.profile_quote') return String(prof.quote || '');
  if (k === 'landing.block4.stat_highlight') return String(b4.stat_highlight || '');
  if (k === 'landing.block4.rec1_title') return String(b4.rec1_title || '추천 대상');
  if (k === 'landing.block4.rec1_body') return String(b4.rec1_body || '');
  if (k === 'landing.block4.rec2_title') return String(b4.rec2_title || '신청 즉시 혜택');
  if (k === 'landing.block4.rec2_body') return String(b4.rec2_body || '');
  if (k === 'landing.block4.profile_badges') {
    const s4p = (t1L.section4_trust && t1L.section4_trust.profile) || {};
    const arr = (Array.isArray(prof.badges) && prof.badges.length) ? prof.badges
      : ((Array.isArray(b4.profile_badges) && b4.profile_badges.length) ? b4.profile_badges : (Array.isArray(s4p.badges) ? s4p.badges : []));
    return arr.join('\n');
  }
  if (k.indexOf('landing.block4.profile_badges.') === 0) {
    const idx = Number(k.split('.').pop()) || 0;
    const s4p = (t1L.section4_trust && t1L.section4_trust.profile) || {};
    const arr = (Array.isArray(prof.badges) && prof.badges.length) ? prof.badges
      : ((Array.isArray(b4.profile_badges) && b4.profile_badges.length) ? b4.profile_badges : (Array.isArray(s4p.badges) ? s4p.badges : []));
    return String(arr[idx] || '');
  }
  if (k === 'landing.block5.eyebrow') return String(b5.eyebrow || '');
  if (k === 'landing.block5.notice') return String(b5.notice || '');
  if (k === 'landing.block5.arrow_text') return String(b5.arrow_text || '');
  if (k === 'landing.block5.sum_method') return String(b5.sum_method || '');
  if (k === 'landing.block5.sum_benefit') return String(b5.sum_benefit || '');
  if (k === 'landing.block5.sum_timing') return String(b5.sum_timing || '');
  const formObj = orig.tab3_application_form || orig.tab2_application_form || {};
  if (k === 'form.form_title') return String(formObj.form_title || '');
  if (k === 'form.form_guide_text') return String(formObj.form_guide_text || '');
  const qm = k.match(/^form\.questions\.(\d+)\.question_text$/);
  if (qm) {
    const q = (Array.isArray(formObj.questions) ? formObj.questions[Number(qm[1])] : null) || {};
    return String(q.question_text || q.question || '');
  }
  const om = k.match(/^form\.questions\.(\d+)\.options\.(\d+)$/);
  if (om) {
    const q = (Array.isArray(formObj.questions) ? formObj.questions[Number(om[1])] : null) || {};
    const op = (Array.isArray(q.options) ? q.options[Number(om[2])] : '') || '';
    return (op && typeof op === 'object') ? String(op.answer_text || op.text || '') : String(op);
  }
  if (k.indexOf('alimtalk.') === 0) {
    const origSlots = PartnerEditHelper ? PartnerEditHelper.extractAlimtalkSlots(orig) : [];
    const parts = k.split('.');
    const scope = parts[1];
    if (scope === 'tab3') {
      const vk = parts.slice(2).join('.');
      const sl = origSlots.find(s => s && s.slotId === 'tab3');
      return (sl && sl.variables && sl.variables[vk]) || '';
    }
    const idxPair = String(parts[2] || '0_0').split('_');
    const vk = parts.slice(3).join('.');
    const sl = origSlots.find(s => s && s.scope === scope && Number(s.msgIndex) === Number(idxPair[0]) && Number(s.branchIndex) === Number(idxPair[1]));
    return (sl && sl.variables && sl.variables[vk]) || '';
  }
  if (k.indexOf('photos.') === 0) return '';
  return '';
}

function readCanonicalValueForPinTarget(targetKey) {
  const k = String(targetKey || '').trim();
  if (k === 'memo.design') return String((PE_PIN_STATE.sectionMemos && PE_PIN_STATE.sectionMemos.design) || '');
  if (k === 'memo.form') return String((PE_PIN_STATE.sectionMemos && PE_PIN_STATE.sectionMemos.form) || '');
  if (k === 'memo.series') return String((PE_PIN_STATE.sectionMemos && PE_PIN_STATE.sectionMemos.series) || '');
  if (k === 'memo.general') return String((PE_PIN_STATE.sectionMemos && PE_PIN_STATE.sectionMemos.general) || '');
  const c = buildLivePartnerPreviewCampaign() || ST.selfEdit.campaign || {};
  const t1 = c.tab1_basic_settings || {};
  const t1L = c.tab1_landing || {};
  const thumb = t1.thumbnail_500x280 || {};
  const blks = (c.tab2_landing_content && Array.isArray(c.tab2_landing_content.blocks_1000px)) ? c.tab2_landing_content.blocks_1000px : [];
  const blk = n => blks.find(b => b && Number(b.step) === n) || blks[n - 1] || {};
  const valOr = (sel, fb) => { const el = $(sel); return el ? String(el.value || '') : String(fb || ''); };

  if (k === 'landing.admin_title') return valOr('#pe-admin-title', t1L.admin_title || t1.title_30chars || '');
  if (k === 'landing.description') return valOr('#pe-t1-desc', t1.description || t1L.description || '');
  if (k === 'landing.apply_btn_text') return valOr('#pe-t1-apply', t1.apply_btn_text || '무료 신청하기');
  if (k === 'landing.thumb_headline') return valOr('#pe-thumb-headline', thumb.headline || blk(1).title || t1L.admin_title || '');
  if (k === 'landing.block1.tag') return valOr('#pe-b1-tag', blk(1).tag || '');
  if (k === 'landing.block1.title') return valOr('#pe-b1-title', blk(1).title || '');
  if (k === 'landing.block1.subtitle') return valOr('#pe-b1-sub', blk(1).subtitle || '');
  if (k === 'landing.block1.spec_1') return valOr('#pe-b1-spec1', blk(1).spec_1 || '핵심 기준 정리');
  if (k === 'landing.block1.spec_2') return valOr('#pe-b1-spec2', blk(1).spec_2 || '바로 쓰는 실천법');
  if (k === 'landing.block1.spec_3') return valOr('#pe-b1-spec3', blk(1).spec_3 || '카톡 3초 무료 발송');
  if (k === 'landing.block2.eyebrow') return valOr('#pe-b2-eyebrow', blk(2).eyebrow || '');
  if (k === 'landing.block2.title') return valOr('#pe-b2-title', blk(2).title || '');
  if (k === 'landing.block2.bottom_quote') return valOr('#pe-b2-quote', blk(2).bottom_quote || '');
  if (k.indexOf('landing.block2.items.') === 0) {
    const idx = Number(k.split('.').pop()) || 0;
    const el = document.querySelector('[data-pe-b2-item="' + idx + '"]');
    if (el) return el.value || '';
    const it = (Array.isArray(blk(2).items) ? blk(2).items[idx] : '') || '';
    return (it && typeof it === 'object') ? String(it.text || it.title || '') : String(it);
  }
  if (k === 'landing.block3.eyebrow') return valOr('#pe-b3-eyebrow', blk(3).eyebrow || '');
  if (k === 'landing.block3.title') return valOr('#pe-b3-title', blk(3).title || '');
  const b3SubM = k.match(/^landing\.block3\.points\.(\d+)\.(head|sub)$/);
  if (b3SubM) {
    const idx = Number(b3SubM[1]) || 0;
    const el = document.querySelector('[data-pe-b3-point="' + idx + '"]');
    const pt = el ? (el.value || '') : ((Array.isArray(blk(3).points) ? blk(3).points[idx] : '') || '');
    const full = (pt && typeof pt === 'object') ? String(pt.text || pt.title || '') : String(pt);
    const parts = splitStep3PointParts(full);
    return b3SubM[2] === 'head' ? parts.head : parts.sub;
  }
  if (k.indexOf('landing.block3.points.') === 0) {
    const idx = Number(k.split('.').pop()) || 0;
    const el = document.querySelector('[data-pe-b3-point="' + idx + '"]');
    if (el) return el.value || '';
    const pt = (Array.isArray(blk(3).points) ? blk(3).points[idx] : '') || '';
    return (pt && typeof pt === 'object') ? String(pt.text || pt.title || '') : String(pt);
  }
  if (k === 'landing.block4.eyebrow') return valOr('#pe-b4-eyebrow', blk(4).eyebrow || '');
  if (k === 'landing.block4.title') return valOr('#pe-b4-title', blk(4).title || '');
  if (k === 'landing.block4.profile_name') return valOr('#pe-b4-name', (blk(4).profile && blk(4).profile.name) || '');
  if (k === 'landing.block4.profile_bio') return valOr('#pe-b4-bio', (blk(4).profile && blk(4).profile.bio) || '');
  if (k === 'landing.block4.profile_quote') return valOr('#pe-b4-quote', (blk(4).profile && blk(4).profile.quote) || '');
  if (k === 'landing.block4.stat_highlight') return valOr('#pe-b4-stat', blk(4).stat_highlight || '');
  if (k === 'landing.block4.rec1_title') return valOr('#pe-b4-rec1-title', blk(4).rec1_title || '추천 대상');
  if (k === 'landing.block4.rec1_body') return valOr('#pe-b4-rec1-body', blk(4).rec1_body || '');
  if (k === 'landing.block4.rec2_title') return valOr('#pe-b4-rec2-title', blk(4).rec2_title || '신청 즉시 혜택');
  if (k === 'landing.block4.rec2_body') return valOr('#pe-b4-rec2-body', blk(4).rec2_body || '');
  if (k === 'landing.block4.profile_badges') {
    const arr = getCurrentBlock4BadgesArray();
    return arr.join('\n');
  }
  if (k.indexOf('landing.block4.profile_badges.') === 0) {
    const idx = Number(k.split('.').pop()) || 0;
    const arr = getCurrentBlock4BadgesArray();
    return String(arr[idx] || '');
  }
  if (k === 'landing.block5.eyebrow') return valOr('#pe-b5-eyebrow', blk(5).eyebrow || '');
  if (k === 'landing.block5.notice') return valOr('#pe-b5-notice', blk(5).notice || '');
  if (k === 'landing.block5.arrow_text') return valOr('#pe-b5-arrow', blk(5).arrow_text || '');
  if (k === 'landing.block5.sum_method') return valOr('#pe-b5-sum-method', blk(5).sum_method || '');
  if (k === 'landing.block5.sum_benefit') return valOr('#pe-b5-sum-benefit', blk(5).sum_benefit || '');
  if (k === 'landing.block5.sum_timing') return valOr('#pe-b5-sum-timing', blk(5).sum_timing || '');
  const formObj = c.tab3_application_form || c.tab2_application_form || {};
  if (k === 'form.form_title') return valOr('#pe-form-title', formObj.form_title || '');
  if (k === 'form.form_guide_text') return valOr('#pe-form-guide', formObj.form_guide_text || '');
  const qm = k.match(/^form\.questions\.(\d+)\.question_text$/);
  if (qm) {
    const el = document.querySelector('[data-pe-q="' + qm[1] + '"]');
    if (el) return el.value || '';
    const q = (Array.isArray(formObj.questions) ? formObj.questions[Number(qm[1])] : null) || {};
    return String(q.question_text || q.question || '');
  }
  const om = k.match(/^form\.questions\.(\d+)\.options\.(\d+)$/);
  if (om) {
    const el = document.querySelector('[data-pe-q-opt="' + om[1] + ':' + om[2] + '"]');
    if (el) return el.value || '';
    const q = (Array.isArray(formObj.questions) ? formObj.questions[Number(om[1])] : null) || {};
    const op = (Array.isArray(q.options) ? q.options[Number(om[2])] : '') || '';
    return (op && typeof op === 'object') ? String(op.answer_text || op.text || '') : String(op);
  }
  if (k.indexOf('alimtalk.') === 0) {
    const parts = k.split('.');
    const scope = parts[1];
    const slots = ST.selfEdit.alimtalkSlots || [];
    if (scope === 'tab3') {
      const varKey = parts.slice(2).join('.');
      const sl = slots.find(s => s && s.slotId === 'tab3');
      return (sl && sl.variables && sl.variables[varKey]) || '';
    }
    const idxPair = String(parts[2] || '0_0').split('_');
    const varKey = parts.slice(3).join('.');
    const sl = slots.find(s => s && s.scope === scope && Number(s.msgIndex) === Number(idxPair[0]) && Number(s.branchIndex) === Number(idxPair[1]));
    return (sl && sl.variables && sl.variables[varKey]) || '';
  }
  if (k.indexOf('photos.') === 0) {
    const slotKey = k.slice(7);
    if (ST.selfEdit.replacedPhotos && ST.selfEdit.replacedPhotos[slotKey]) return ST.selfEdit.replacedPhotos[slotKey];
    if (slotKey === 'thumb') return (thumb.visual_image || thumb.image_url || '');
    const stepNum = Number(slotKey.replace('block', '')) || 1;
    const b = blk(stepNum);
    return b.visual_image || b.image_url || '';
  }
  return '';
}

function getCurrentBlock4BadgesArray() {
  const bEl = $('#pe-b4-badges');
  if (bEl && typeof bEl.value === 'string') {
    const raw = bEl.value.trim();
    if (raw || bEl.dataset && bEl.dataset.peBadgesTouched === '1') {
      return raw ? raw.split(/\n+/).map(x => x.trim()).filter(Boolean).slice(0, 6) : [];
    }
  }
  const camp = ST.selfEdit && ST.selfEdit.campaign;
  const b4 = (camp && camp.tab2_landing_content && Array.isArray(camp.tab2_landing_content.blocks_1000px) && camp.tab2_landing_content.blocks_1000px[3]) || {};
  const s4p = (camp && camp.tab1_landing && camp.tab1_landing.section4_trust && camp.tab1_landing.section4_trust.profile) || {};
  const arr = (b4.profile && Array.isArray(b4.profile.badges) && b4.profile.badges.length)
    ? b4.profile.badges
    : ((Array.isArray(b4.profile_badges) && b4.profile_badges.length) ? b4.profile_badges : (Array.isArray(s4p.badges) ? s4p.badges : []));
  return arr.map(x => String(x || '').trim()).filter(Boolean).slice(0, 6);
}

function writeCanonicalValueForPinTarget(targetKey, nextVal) {
  const k = String(targetKey || '').trim();
  const val = String(nextVal === undefined || nextVal === null ? '' : nextVal);
  if (k === 'memo.design' || k === 'memo.form' || k === 'memo.series' || k === 'memo.general') {
    const mk = k.slice(5);
    if (!PE_PIN_STATE.sectionMemos) PE_PIN_STATE.sectionMemos = { design: '', form: '', series: '', general: '' };
    PE_PIN_STATE.sectionMemos[mk] = val.trim();
    composeCombinedPartnerMemo();
    return;
  }
  const setVal = (sel, v) => { const el = $(sel); if (el) el.value = v; };
  if (k === 'landing.admin_title') setVal('#pe-admin-title', val.slice(0, 30));
  else if (k === 'landing.description') setVal('#pe-t1-desc', val);
  else if (k === 'landing.apply_btn_text') setVal('#pe-t1-apply', val);
  else if (k === 'landing.thumb_headline') setVal('#pe-thumb-headline', val);
  else if (k === 'landing.block1.tag') setVal('#pe-b1-tag', val);
  else if (k === 'landing.block1.title') setVal('#pe-b1-title', val);
  else if (k === 'landing.block1.subtitle') setVal('#pe-b1-sub', val);
  else if (k === 'landing.block1.spec_1') setVal('#pe-b1-spec1', val);
  else if (k === 'landing.block1.spec_2') setVal('#pe-b1-spec2', val);
  else if (k === 'landing.block1.spec_3') setVal('#pe-b1-spec3', val);
  else if (k === 'landing.block2.eyebrow') setVal('#pe-b2-eyebrow', val);
  else if (k === 'landing.block2.title') setVal('#pe-b2-title', val);
  else if (k === 'landing.block2.bottom_quote') setVal('#pe-b2-quote', val);
  else if (k.indexOf('landing.block2.items.') === 0) {
    const idx = Number(k.split('.').pop()) || 0;
    const el = document.querySelector('[data-pe-b2-item="' + idx + '"]');
    if (el) el.value = val;
  } else if (k === 'landing.block3.eyebrow') setVal('#pe-b3-eyebrow', val);
  else if (k === 'landing.block3.title') setVal('#pe-b3-title', val);
  else if (/^landing\.block3\.points\.(\d+)\.(head|sub)$/.test(k)) {
    const m = k.match(/^landing\.block3\.points\.(\d+)\.(head|sub)$/);
    const idx = Number(m[1]) || 0;
    const el = document.querySelector('[data-pe-b3-point="' + idx + '"]');
    if (el) {
      const curParts = splitStep3PointParts(el.value || '');
      if (m[2] === 'head') curParts.head = val.trim();
      else curParts.sub = val.trim();
      el.value = curParts.sub ? (curParts.head + ' — ' + curParts.sub) : curParts.head;
    }
  } else if (k.indexOf('landing.block3.points.') === 0) {
    const idx = Number(k.split('.').pop()) || 0;
    const el = document.querySelector('[data-pe-b3-point="' + idx + '"]');
    if (el) el.value = val;
  } else if (k === 'landing.block4.eyebrow') setVal('#pe-b4-eyebrow', val);
  else if (k === 'landing.block4.title') setVal('#pe-b4-title', val);
  else if (k === 'landing.block4.profile_name') setVal('#pe-b4-name', val);
  else if (k === 'landing.block4.profile_bio') setVal('#pe-b4-bio', val);
  else if (k === 'landing.block4.profile_quote') setVal('#pe-b4-quote', val);
  else if (k === 'landing.block4.stat_highlight') setVal('#pe-b4-stat', val);
  else if (k === 'landing.block4.rec1_title') setVal('#pe-b4-rec1-title', val);
  else if (k === 'landing.block4.rec1_body') setVal('#pe-b4-rec1-body', val);
  else if (k === 'landing.block4.rec2_title') setVal('#pe-b4-rec2-title', val);
  else if (k === 'landing.block4.rec2_body') setVal('#pe-b4-rec2-body', val);
  else if (k === 'landing.block4.profile_badges') {
    const cleaned = val.split(/\n+/).map(x => x.trim()).filter(Boolean).slice(0, 6);
    const origBadgesStr = readOriginalValueForKey('landing.block4.profile_badges');
    const isRestoredOrig = cleaned.join('\n') === String(origBadgesStr || '').trim();
    const bEl = $('#pe-b4-badges');
    if (bEl) {
      bEl.value = cleaned.join('\n');
      if (bEl.dataset) bEl.dataset.peBadgesTouched = isRestoredOrig ? '' : '1';
    }
    syncBlock4BadgesThreePaths(cleaned);
  } else if (k.indexOf('landing.block4.profile_badges.') === 0) {
    const idx = Number(k.split('.').pop()) || 0;
    const arr = getCurrentBlock4BadgesArray().slice();
    while (arr.length <= idx) arr.push('');
    arr[idx] = val.trim();
    const cleaned = arr.filter(Boolean).slice(0, 6);
    const bEl = $('#pe-b4-badges');
    if (bEl) {
      bEl.value = cleaned.join('\n');
      if (bEl.dataset) bEl.dataset.peBadgesTouched = '1';
    }
    syncBlock4BadgesThreePaths(cleaned);
  } else if (k === 'landing.block5.eyebrow') setVal('#pe-b5-eyebrow', val);
  else if (k === 'landing.block5.notice') setVal('#pe-b5-notice', val);
  else if (k === 'landing.block5.arrow_text') setVal('#pe-b5-arrow', val);
  else if (k === 'landing.block5.sum_method') setVal('#pe-b5-sum-method', val);
  else if (k === 'landing.block5.sum_benefit') setVal('#pe-b5-sum-benefit', val);
  else if (k === 'landing.block5.sum_timing') setVal('#pe-b5-sum-timing', val);
  else if (k === 'form.form_title') setVal('#pe-form-title', val);
  else if (k === 'form.form_guide_text') setVal('#pe-form-guide', val);
  else if (/^form\.questions\.(\d+)\.question_text$/.test(k)) {
    const qm = k.match(/^form\.questions\.(\d+)\.question_text$/);
    const el = document.querySelector('[data-pe-q="' + qm[1] + '"]');
    if (el) el.value = val;
  } else if (/^form\.questions\.(\d+)\.options\.(\d+)$/.test(k)) {
    const om = k.match(/^form\.questions\.(\d+)\.options\.(\d+)$/);
    const el = document.querySelector('[data-pe-q-opt="' + om[1] + ':' + om[2] + '"]');
    if (el) el.value = val;
  } else if (k.indexOf('alimtalk.') === 0) {
    const parts = k.split('.');
    const scope = parts[1];
    const slots = ST.selfEdit.alimtalkSlots || [];
    if (scope === 'tab3') {
      const varKey = parts.slice(2).join('.');
      const sl = slots.find(s => s && s.slotId === 'tab3');
      if (sl && sl.variables) sl.variables[varKey] = val;
    } else {
      const idxPair = String(parts[2] || '0_0').split('_');
      const varKey = parts.slice(3).join('.');
      const sl = slots.find(s => s && s.scope === scope && Number(s.msgIndex) === Number(idxPair[0]) && Number(s.branchIndex) === Number(idxPair[1]));
      if (sl && sl.variables) sl.variables[varKey] = val;
    }
  } else if (k.indexOf('photos.') === 0) {
    const slotKey = k.slice(7);
    if (!val) {
      delete ST.selfEdit.replacedPhotos[slotKey];
      if (ST.selfEdit.photoUploadMeta) delete ST.selfEdit.photoUploadMeta[slotKey];
    } else {
      ST.selfEdit.replacedPhotos[slotKey] = val;
    }
  }
}

function syncBlock4BadgesThreePaths(cleanedBadges) {
  const cleaned = Array.isArray(cleanedBadges) ? cleanedBadges.slice(0, 6) : [];
  const camp = ST.selfEdit && ST.selfEdit.campaign;
  if (!camp) return;
  if (!camp.tab1_landing || typeof camp.tab1_landing !== 'object') camp.tab1_landing = {};
  if (!camp.tab1_landing.section4_trust || typeof camp.tab1_landing.section4_trust !== 'object') camp.tab1_landing.section4_trust = {};
  if (!camp.tab1_landing.section4_trust.profile || typeof camp.tab1_landing.section4_trust.profile !== 'object') camp.tab1_landing.section4_trust.profile = {};
  camp.tab1_landing.section4_trust.profile.badges = cleaned.slice();
  if (camp.tab2_landing_content && Array.isArray(camp.tab2_landing_content.blocks_1000px) && camp.tab2_landing_content.blocks_1000px[3]) {
    const b4 = camp.tab2_landing_content.blocks_1000px[3];
    if (!b4.profile || typeof b4.profile !== 'object') b4.profile = {};
    b4.profile.badges = cleaned.slice();
    b4.profile_badges = cleaned.slice();
  }
}

function addBlock4ProfileBadge(text) {
  const clean = String(text || '').trim();
  if (!clean) return false;
  const arr = getCurrentBlock4BadgesArray().slice();
  if (arr.length >= 6) {
    showBotToast('4단 배지는 최대 6개까지 추가할 수 있어요.');
    return false;
  }
  arr.push(clean);
  recordPinEditChange('landing.block4.profile_badges', arr.join('\n'), { label: '4단 배지' });
  return true;
}

function updateBlock4ProfileBadge(idx, text) {
  const clean = String(text || '').trim();
  const arr = getCurrentBlock4BadgesArray().slice();
  if (idx < 0) return false;
  if (!clean) {
    if (idx < arr.length) arr.splice(idx, 1);
  } else {
    while (arr.length <= idx) arr.push('');
    arr[idx] = clean;
  }
  const cleaned = arr.filter(Boolean).slice(0, 6);
  recordPinEditChange('landing.block4.profile_badges', cleaned.join('\n'), { label: '4단 배지' });
  return true;
}

function deleteBlock4ProfileBadge(idx) {
  const arr = getCurrentBlock4BadgesArray().slice();
  if (idx < 0 || idx >= arr.length) return false;
  arr.splice(idx, 1);
  recordPinEditChange('landing.block4.profile_badges', arr.join('\n'), { label: '4단 배지' });
  return true;
}

function sendInlineEditMode(opts) {
  const o = opts || {};
  const isEnabled = !!PE_INLINE_STATE.active;
  const payload = {
    type: 'GMT_PARTNER_INLINE_EDIT',
    enabled: isEnabled,
    inlineEdit: isEnabled,
    pins: buildPinNumberMap(),
    activeKey: PE_INLINE_STATE.activeKey || ''
  };
  const origin = getPartnerPreviewTargetOrigin();
  const targets = [];
  const pushUnique = el => {
    if (el && targets.indexOf(el) === -1) targets.push(el);
  };
  try {
    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('#stage-self-edit iframe').forEach(pushUnique);
    }
  } catch (e) {}
  pushUnique($('#pe-landing-mirror-iframe'));
  pushUnique($('#pe-thumb-mirror-iframe'));

  targets.forEach(ifEl => {
    if (!ifEl || !ifEl.contentWindow || typeof ifEl.contentWindow.postMessage !== 'function') return;
    if (o.thumbOnly && ifEl.id !== 'pe-thumb-mirror-iframe') return;
    if (o.mainOnly && ifEl.id === 'pe-thumb-mirror-iframe') return;
    try { ifEl.contentWindow.postMessage(payload, origin); } catch (e) {}
  });
  return isEnabled;
}
const syncInlineEditSkinToIframes = sendInlineEditMode;
function syncPinModeToIframe() { return sendInlineEditMode(); }

function postLiveTextToIframes(targetKey, value) {
  const key = String(targetKey || '').trim();
  if (!key) return false;
  const origin = getPartnerPreviewTargetOrigin();
  const payload = { type: 'GMT_PARTNER_LIVE_TEXT', targetKey: key, value: String(value === undefined || value === null ? '' : value) };
  if (key === 'landing.thumb_headline') {
    const thumbIf = $('#pe-thumb-mirror-iframe');
    if (thumbIf && thumbIf.contentWindow && typeof thumbIf.contentWindow.postMessage === 'function') {
      try { thumbIf.contentWindow.postMessage(payload, origin); return true; } catch (e) {}
    }
    return false;
  }
  const mainIf = $('#pe-landing-mirror-iframe');
  if (mainIf && mainIf.contentWindow && typeof mainIf.contentWindow.postMessage === 'function') {
    try { mainIf.contentWindow.postMessage(payload, origin); return true; } catch (e) {}
  }
  return false;
}

function postInlineFocusToIframes(targetKey, skipScroll) {
  const origin = getPartnerPreviewTargetOrigin();
  const payload = { type: 'GMT_PARTNER_INLINE_FOCUS', targetKey: String(targetKey || ''), skipScroll: !!skipScroll };
  const mainIf = $('#pe-landing-mirror-iframe');
  if (ST.selfEdit.mirrorReady && mainIf && mainIf.contentWindow && typeof mainIf.contentWindow.postMessage === 'function') {
    try { mainIf.contentWindow.postMessage(payload, origin); } catch (e) {}
  }
  const thumbIf = $('#pe-thumb-mirror-iframe');
  if (ST.selfEdit.thumbMirrorReady && thumbIf && thumbIf.contentWindow && typeof thumbIf.contentWindow.postMessage === 'function') {
    try { thumbIf.contentWindow.postMessage(payload, origin); } catch (e) {}
  }
}

function applyDomPinBadges() {
  const stage = $('#stage-self-edit');
  if (!stage) return false;
  try {
    stage.querySelectorAll('.pe-dom-pin-badge').forEach(b => b.remove());
    stage.querySelectorAll('[data-pe-key].has-pin-edit').forEach(el => el.classList.remove('has-pin-edit'));
    const map = buildPinNumberMap();
    Object.keys(map).forEach(key => {
      const num = Number(map[key]) || 0;
      if (!num) return;
      const nodes = stage.querySelectorAll('[data-pe-key="' + key.replace(/"/g, '') + '"]');
      nodes.forEach(el => {
        el.classList.add('has-pin-edit');
        const badge = document.createElement('span');
        badge.className = 'pe-dom-pin-badge';
        badge.setAttribute('data-pin-badge-for', key);
        badge.textContent = formatPinCircleNum(num);
        el.appendChild(badge);
      });
    });
  } catch (e) {}
  return true;
}

function setActiveInlineFocusInParent(targetKey) {
  const stage = $('#stage-self-edit');
  if (!stage) return false;
  try {
    stage.querySelectorAll('.is-inline-focus').forEach(el => el.classList.remove('is-inline-focus'));
    if (!targetKey) return true;
    const hit = stage.querySelector('[data-pe-key="' + String(targetKey).replace(/"/g, '') + '"]');
    if (hit) {
      hit.classList.add('is-inline-focus');
      return true;
    }
  } catch (e) {}
  return false;
}

function alignTargetRightAboveToast(targetKey, elRectOpt) {
  const key = String(targetKey || '').trim();
  if (!key || key === 'landing.apply_btn_text') return false;
  const vp = $('#pe-phone-scroll-viewport') || getPartnerScrollContainer();
  const dock = $('#pe-live-field-dock');
  if (!vp || !dock || dock.hidden || typeof vp.getBoundingClientRect !== 'function') return false;
  // 레이아웃 강제 확정
  void vp.offsetHeight;
  void dock.offsetHeight;
  const vpRect = vp.getBoundingClientRect();
  const dockRect = dock.getBoundingClientRect();
  if (!vpRect || vpRect.height <= 0) return false;
  const anchorBottom = (dockRect && dockRect.top > 0) ? Math.min(vpRect.bottom, dockRect.top) : vpRect.bottom;

  let targetScreenTop = null;
  let targetScreenBottom = null;
  let targetHeight = 0;

  const isIframeTarget = (key === 'landing.thumb_headline' || key.indexOf('landing.block') === 0);
  if (isIframeTarget) {
    const iframe = (key === 'landing.thumb_headline') ? $('#pe-thumb-mirror-iframe') : $('#pe-landing-mirror-iframe');
    if (!iframe || typeof iframe.getBoundingClientRect !== 'function') return false;
    const iframeRect = iframe.getBoundingClientRect();
    let elRect = null;
    try {
      const fDoc = iframe.contentDocument;
      if (fDoc) {
        let fEl = fDoc.querySelector('[data-pe-key="' + key.replace(/"/g, '') + '"]');
        if (!fEl && key.indexOf('landing.block4.profile_badges') === 0) {
          fEl = fDoc.querySelector('#lc [data-block-step="4"] .trust-profile-badges');
        }
        if (fEl && typeof fEl.getBoundingClientRect === 'function') {
          const r = fEl.getBoundingClientRect();
          if (r && r.height > 0) elRect = { top: r.top, bottom: r.bottom, height: r.height };
        }
      }
    } catch (e) {}
    if (!elRect && elRectOpt && typeof elRectOpt.bottom === 'number') {
      elRect = elRectOpt;
    }
    if (!elRect) return false;
    targetScreenTop = iframeRect.top + elRect.top;
    targetScreenBottom = iframeRect.top + elRect.bottom;
    targetHeight = Math.max(1, elRect.height || (elRect.bottom - elRect.top));
  } else if (key.indexOf('memo.') === 0 && elRectOpt && typeof elRectOpt.bottom === 'number') {
    const iframe = $('#pe-landing-mirror-iframe');
    if (iframe && PE_SIM_STATE.step === 'step2_landing' && typeof iframe.getBoundingClientRect === 'function') {
      const iframeRect = iframe.getBoundingClientRect();
      targetScreenTop = iframeRect.top + elRectOpt.top;
      targetScreenBottom = iframeRect.top + elRectOpt.bottom;
      targetHeight = Math.max(1, elRectOpt.height || (elRectOpt.bottom - elRectOpt.top));
    }
  } else {
    const hit = vp.querySelector('[data-pe-key="' + key.replace(/"/g, '') + '"]');
    if (!hit || typeof hit.getBoundingClientRect !== 'function') return false;
    const r = hit.getBoundingClientRect();
    targetScreenTop = r.top;
    targetScreenBottom = r.bottom;
    targetHeight = Math.max(1, r.height);
  }

  if (targetScreenTop === null || targetScreenBottom === null) return false;
  let delta = 0;
  const headerTopOffset = (PE_SIM_STATE.step === 'step2_landing' && !PE_SMART_HEADER_STATE.hidden) ? 48 : 0;
  const availH = Math.max(60, anchorBottom - (vpRect.top + headerTopOffset));
  if (targetHeight <= availH - 24) {
    delta = targetScreenBottom - (anchorBottom - 18);
  } else {
    delta = targetScreenTop - (vpRect.top + headerTopOffset + 12);
  }
  const nextScrollTop = Math.max(0, Math.round((Number(vp.scrollTop) || 0) + delta));
  markProgrammaticPhoneScroll(360);
  setPartnerScrollTopInstant(vp, nextScrollTop);
  PE_SMART_HEADER_STATE.lastScrollTop = nextScrollTop;
  return { ok: true, scrollTop: nextScrollTop, delta: Math.round(delta) };
}

function scrollPartnerContainerToIframeElement(elemTopInIframe, elemHeight) {
  const vp = getPartnerScrollContainer();
  const iframe = $('#pe-landing-mirror-iframe');
  if (!vp || !iframe || typeof vp.getBoundingClientRect !== 'function' || typeof iframe.getBoundingClientRect !== 'function') return false;
  const vpRect = vp.getBoundingClientRect() || { top: 0, height: 640 };
  const ifRect = iframe.getBoundingClientRect() || { top: 0 };
  const targetTop = Math.max(0, Math.round((Number(vp.scrollTop) || 0) + ((Number(ifRect.top) || 0) + Number(elemTopInIframe || 0) - (Number(vpRect.top) || 0)) - 16));
  setPartnerScrollTopInstant(vp, targetTop);
  return true;
}

function syncFloatingEditBubble() {
  const bubble = $('#btn-pe-floating-edit-bubble');
  const step = normalizePartnerSimStepKey((typeof PE_SIM_STATE !== 'undefined' && PE_SIM_STATE.step) || 'step1_inflow');
  if (bubble) {
    const active = !!PE_INLINE_STATE.active;
    bubble.hidden = !!PE_INLINE_STATE.dockOpen || !!ST.isUnlinkedTeaserMode || (step === 'step4_series');
    bubble.classList.toggle('is-active', active);
    bubble.setAttribute('aria-pressed', active ? 'true' : 'false');
    bubble.textContent = active ? '↩ 체험 화면' : '✏️ 수정하기';
  }
  if (typeof syncFloatingMenuPill === 'function') syncFloatingMenuPill();
}

function setPartnerInlineEditSkin(enabled, opts) {
  const o = opts || {};
  const nextOn = !!enabled;
  const vp = getPartnerScrollContainer();
  const savedScrollTop = vp ? (Number(vp.scrollTop) || 0) : 0;

  if (nextOn) {
    closePartnerTeamActorBarIfOpen();
    pausePartnerSeriesAutoPlay();
  } else {
    if (PE_INLINE_STATE.dockOpen && !o.skipAutoCommit) {
      finishLiveFieldDockOnOutsideExit();
    }
    setActiveInlineFocusInParent('');
    postInlineFocusToIframes('', true);
  }
  PE_INLINE_STATE.enabled = nextOn;
  PE_PIN_STATE.enabled = nextOn;
  if ($('#stage-self-edit') && $('#stage-self-edit').classList) {
    $('#stage-self-edit').classList.toggle('is-inline-edit-skin', nextOn);
  }
  if ($('#pe-editor-body') && $('#pe-editor-body').classList) {
    $('#pe-editor-body').classList.toggle('is-inline-edit-skin', nextOn);
  }
  if ($('#pe-unified-phone-frame') && $('#pe-unified-phone-frame').classList) {
    $('#pe-unified-phone-frame').classList.toggle('is-edit-red-bezel', nextOn);
  }
  syncFloatingEditBubble();
  syncInlineEditSkinToIframes();
  applyDomPinBadges();
  renderPinEditChipTray();
  updatePartnerSmartCta();

  // V8.7: 수정 모드 ON/OFF 시 스크롤 점프 0px 엄격 보장 (renderT2/iframe 재생성/리셋 절대 금지)
  const stepAtToggle = PE_SIM_STATE.step;
  if (vp) {
    markProgrammaticPhoneScroll(280);
    setPartnerScrollTopInstant(vp, savedScrollTop);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (!PE_INLINE_STATE.dockOpen && PE_SIM_STATE.step === stepAtToggle) {
          markProgrammaticPhoneScroll(200);
          setPartnerScrollTopInstant(vp, savedScrollTop);
        }
      });
    }
  }
  return nextOn;
}

function togglePartnerInlineEditSkin() {
  return setPartnerInlineEditSkin(!PE_INLINE_STATE.enabled);
}
function togglePartnerPinEditMode() {
  return togglePartnerInlineEditSkin();
}

function triggerPartnerDirectPhotoPick(slotKey) {
  const sk = String(slotKey || '').trim();
  if (!sk) return false;
  if (ST.selfEdit && ST.selfEdit.adminPreview) {
    openAdminReadOnlyPreviewModal();
    return false;
  }
  ST.selfEdit.pendingPhotoKey = sk;
  const inp = $('#pe-photo-file-input');
  if (inp && typeof inp.click === 'function') {
    inp.click();
    return true;
  }
  return false;
}

function isMultiLineDockField(key, kind) {
  if (kind === 'memo') return true;
  if (kind === 'badge' || kind === 'badge_add') return false;
  const k = String(key || '');
  if (k === 'landing.admin_title' || k === 'landing.apply_btn_text' || k === 'landing.block1.tag' || /\.eyebrow$/.test(k) || /^landing\.block1\.spec_/.test(k) || k === 'landing.block4.profile_name' || k === 'landing.block4.rec1_title' || k === 'landing.block4.rec2_title' || /^landing\.block5\.sum_/.test(k) || k === 'form.form_title' || /\.options\.\d+$/.test(k)) {
    return false;
  }
  return true;
}

function formatDockLocationLabel(key, labelOpt, kind) {
  if (kind === 'memo') return labelOpt || getHumanLabelForEditKey(key) || '매니저 전달 요청 메모';
  const step = resolveStepForPinTarget(key);
  const stepName = step === 'step1_inflow' ? '유입(썸네일)'
    : (step === 'step2_landing' ? '신청페이지'
      : (step === 'step3_form' ? '신청폼' : '메시지 시리즈'));
  const fieldLbl = labelOpt || getHumanLabelForEditKey(key);
  return stepName + ' · ' + fieldLbl;
}

function getCurrentLiveDockValue() {
  const inp = getActiveLiveDockInputEl();
  if (!inp) return '';
  let v = String(inp.value === undefined || inp.value === null ? '' : inp.value);
  if (PE_INLINE_STATE.activeKey === 'landing.admin_title') v = v.slice(0, 30);
  return v;
}

function isLiveDockDirty(curValOpt) {
  if (!PE_INLINE_STATE.dockOpen || !PE_INLINE_STATE.activeKey) return false;
  const cur = (typeof curValOpt === 'string') ? curValOpt : getCurrentLiveDockValue();
  const init = String(PE_INLINE_STATE.dockSessionInitialValue === undefined || PE_INLINE_STATE.dockSessionInitialValue === null ? '' : PE_INLINE_STATE.dockSessionInitialValue);
  if (PE_INLINE_STATE.activeKind === 'badge_add') {
    return cur.trim().length > 0 && cur !== init;
  }
  return cur !== init;
}

function syncLiveDockDirtyUi(curValOpt) {
  const dirty = isLiveDockDirty(curValOpt);
  const dock = $('#pe-live-field-dock');
  const statusBadge = $('#pe-dock-status-badge') || $('#pe-dock-badge');
  const applyBtn = $('#btn-pe-dock-apply');
  if (dock && dock.classList) {
    dock.classList.toggle('is-dirty', dirty);
    dock.classList.toggle('is-clean', !dirty);
  }
  if (statusBadge) {
    statusBadge.textContent = dirty ? '● 수정됨' : '수정 전';
    if (statusBadge.classList) {
      statusBadge.classList.toggle('is-dirty', dirty);
      statusBadge.classList.toggle('is-clean', !dirty);
    }
  }
  if (applyBtn) {
    applyBtn.textContent = dirty ? '적용' : '변경 없음';
    if (applyBtn.classList) {
      applyBtn.classList.toggle('is-clean-noop', !dirty);
      applyBtn.classList.toggle('is-dirty-apply', dirty);
    }
  }
  return dirty;
}

function hideAutoApplySnackbar() {
  if (PE_INLINE_STATE.autoApplySnackbarTimer) {
    try { clearTimeout(PE_INLINE_STATE.autoApplySnackbarTimer); } catch (e) {}
    PE_INLINE_STATE.autoApplySnackbarTimer = null;
  }
  const bar = $('#pe-auto-apply-snackbar');
  if (bar) bar.hidden = true;
}

function showAutoApplySnackbar(snapshot) {
  if (!snapshot) return false;
  const bar = $('#pe-auto-apply-snackbar');
  const txt = $('#pe-auto-apply-snackbar-text');
  if (!bar) return false;
  const shortLbl = String(snapshot.shortLabel || snapshot.label || getHumanLabelForEditKey(snapshot.key) || '항목').trim();
  if (txt) txt.textContent = "✓ '" + shortLbl + "' 자동 반영됨";
  bar.hidden = false;
  if (PE_INLINE_STATE.autoApplySnackbarTimer) {
    try { clearTimeout(PE_INLINE_STATE.autoApplySnackbarTimer); } catch (e) {}
  }
  PE_INLINE_STATE.autoApplySnackbarTimer = setTimeout(() => {
    const b = $('#pe-auto-apply-snackbar');
    if (b) b.hidden = true;
    PE_INLINE_STATE.autoApplySnackbarTimer = null;
  }, 3500);
  return true;
}

function undoLastAutoApply() {
  const snap = PE_INLINE_STATE.lastAutoApplySnapshot;
  hideAutoApplySnackbar();
  if (!snap || !snap.key) return false;
  PE_INLINE_STATE.lastAutoApplySnapshot = null;

  const keyA = snap.key;
  const kindA = snap.kind || 'text';
  const keepDockOpen = !!PE_INLINE_STATE.dockOpen;
  const keepActiveKey = PE_INLINE_STATE.activeKey || '';

  if (kindA === 'badge' || kindA === 'badge_add') {
    const restoredBadges = Array.isArray(snap.prevBadges) ? snap.prevBadges.slice() : [];
    recordPinEditChange('landing.block4.profile_badges', restoredBadges.join('\n'), { label: '4단 배지' });
  } else {
    const prevVal = String(snap.prevValue === undefined || snap.prevValue === null ? '' : snap.prevValue);
    writeCanonicalValueForPinTarget(keyA, prevVal);
    const origVal = readOriginalValueForKey(keyA);
    const sameAsOriginal = (kindA === 'memo')
      ? !prevVal.trim()
      : (prevVal.trim() === String(origVal || '').trim());

    if (sameAsOriginal) {
      delete PE_PIN_STATE.edits[keyA];
      PE_PIN_STATE.order = PE_PIN_STATE.order.filter(k => k !== keyA);
    } else {
      PE_PIN_STATE.edits[keyA] = {
        key: keyA,
        label: snap.label || getHumanLabelForEditKey(keyA),
        kind: kindA,
        stepKey: resolveStepForPinTarget(keyA),
        originalValue: origVal,
        newValue: prevVal
      };
      if (PE_PIN_STATE.order.indexOf(keyA) === -1) PE_PIN_STATE.order.push(keyA);
    }

    if (kindA !== 'memo') {
      if (keyA === 'landing.thumb_headline' || keyA.indexOf('landing.block') === 0) {
        postLiveTextToIframes(keyA, prevVal);
      } else {
        applyLiveTextToParentDom(keyA, prevVal);
      }
    }
    syncPartnerGmtPreviewBar();
    sendInlineEditMode();
    applyDomPinBadges();
    renderPinEditChipTray();
    syncPartnerSelfEditDirtyState();
  }

  // 현재 열려 있는 다른 요소(Key B) 편집 상태·포커스를 방해하지 않고 그대로 유지
  if (keepDockOpen && keepActiveKey && keepActiveKey !== keyA) {
    if (keepActiveKey.indexOf('landing.block') === 0 || keepActiveKey === 'landing.thumb_headline') {
      postInlineFocusToIframes(keepActiveKey, true);
    } else if (keepActiveKey.indexOf('memo.') !== 0) {
      setActiveInlineFocusInParent(keepActiveKey);
    }
  }
  return true;
}

function finishLiveFieldDockOnOutsideExit() {
  if (!PE_INLINE_STATE.dockOpen || !PE_INLINE_STATE.activeKey) return false;
  if (isLiveDockDirty()) {
    applyLiveFieldDock({ silentToast: true, showUndoSnackbar: true });
    return true;
  }
  closeLiveFieldDockInternal(false);
  return true;
}

function applyLiveTextToParentDom(targetKey, val) {
  const key = String(targetKey || '').trim();
  const str = String(val === undefined || val === null ? '' : val);
  if (key === 'landing.apply_btn_text') {
    const lbl = $('#pe-gmt-cta-label');
    if (lbl) lbl.textContent = str || '무료 신청하기';
    return true;
  }
  const stage = $('#stage-self-edit');
  if (!stage) return false;
  const nodes = stage.querySelectorAll('[data-pe-key="' + key.replace(/"/g, '') + '"]');
  let updated = false;
  nodes.forEach(el => {
    const savedBadge = el.querySelector('.pe-dom-pin-badge');
    const optLabel = el.querySelector('.pe-native-opt-label');
    if (optLabel) {
      optLabel.textContent = str;
    } else {
      el.textContent = str;
    }
    if (savedBadge) el.appendChild(savedBadge);
    updated = true;
  });
  return updated;
}

function openLiveFieldDock(targetKey, opts) {
  const o = opts || {};
  const key = String(targetKey || '').trim();
  if (!key) return false;
  closePartnerTeamActorBarIfOpen();
  clearVisualViewportRealignTimers();
  PE_INLINE_STATE.switchingTargetUntil = 0;

  // V8.9 과제 3: 다른 항목(Key A)을 편집 중이었다면 되돌아감 없이 1클릭 즉시 전환
  // - Clean: 확인 없이 조용히 전환 (가짜 칩 없음)
  // - Dirty: Key A 자동 반영 + 번호 칩 생성/갱신 + 스냅샷 저장 + [되돌리기] 스낵바 노출 후 곧바로 Key B 오픈
  if (PE_INLINE_STATE.dockOpen && PE_INLINE_STATE.activeKey && PE_INLINE_STATE.activeKey !== key) {
    if (isLiveDockDirty()) {
      applyLiveFieldDock({ silentToast: true, skipFocusClear: true, keepDockOpen: true, showUndoSnackbar: true, skipFullIframeRerender: true });
    }
  }

  const kind = o.kind || (key.indexOf('memo.') === 0 ? 'memo'
    : (key === 'landing.block4.profile_badges.__new__' ? 'badge_add'
      : (key.indexOf('landing.block4.profile_badges.') === 0 ? 'badge' : 'text')));
  let badgeIdx = -1;
  if (kind === 'badge') {
    badgeIdx = Number(key.split('.').pop());
    if (isNaN(badgeIdx)) badgeIdx = 0;
  }

  let initVal = '';
  if (kind === 'badge_add') {
    initVal = '';
  } else if (kind === 'memo') {
    const existingMemo = readCanonicalValueForPinTarget(key);
    initVal = existingMemo || (o.prefix ? String(o.prefix) : '');
  } else if (typeof o.currentValue === 'string' && o.currentValue.length > 0 && readCanonicalValueForPinTarget(key) === '') {
    initVal = o.currentValue;
  } else {
    initVal = readCanonicalValueForPinTarget(key);
  }
  if (key === 'landing.admin_title') initVal = initVal.slice(0, 30);

  PE_INLINE_STATE.dockOpen = true;
  PE_INLINE_STATE.activeKey = key;
  PE_INLINE_STATE.activeKind = kind;
  PE_INLINE_STATE.activeBadgeIdx = badgeIdx;
  PE_INLINE_STATE.activeLabel = o.label || getHumanLabelForEditKey(key);
  PE_INLINE_STATE.activeStep = resolveStepForPinTarget(key);
  PE_INLINE_STATE.beforeEditValue = (kind === 'memo') ? readCanonicalValueForPinTarget(key) : initVal;
  PE_INLINE_STATE.dockSessionInitialValue = initVal;
  PE_INLINE_STATE.beforeEditBadges = (kind === 'badge' || kind === 'badge_add') ? getCurrentBlock4BadgesArray().slice() : null;
  PE_INLINE_STATE.memoPrefix = o.prefix || '';
  PE_INLINE_STATE.lastElRect = o.elRect || null;

  const dock = $('#pe-live-field-dock');
  const labelEl = $('#pe-dock-label');
  const counterEl = $('#pe-dock-counter');
  const delBtn = $('#btn-pe-dock-delete');
  const singleInp = $('#pe-dock-input-single');
  const multiInp = $('#pe-dock-input-multi');
  if (!dock) return false;

  const isMemo = (kind === 'memo');
  const isMulti = isMultiLineDockField(key, kind);
  dock.classList.toggle('is-memo-mode', isMemo);
  if (labelEl) labelEl.textContent = formatDockLocationLabel(key, PE_INLINE_STATE.activeLabel, kind);
  if (delBtn) delBtn.hidden = (kind !== 'badge');

  if (counterEl) {
    if (key === 'landing.admin_title') {
      counterEl.hidden = false;
      counterEl.textContent = initVal.length + ' / 30자';
      counterEl.classList.toggle('over', initVal.length >= 30);
    } else {
      counterEl.hidden = true;
    }
  }

  const vp = $('#pe-phone-scroll-viewport') || getPartnerScrollContainer();
  if (vp && vp.classList) vp.classList.add('is-dock-open');

  // V8.7/V8.9: 토스트 팝업이 열릴 때 플로팅 버블·프레임 바깥 트레이 숨김, 본문 요소면 보라색 CTA 바 일시 숨김 (CTA 버튼 수정 시엔 바로 위 유지)
  syncFloatingEditBubble();
  syncPartnerGmtPreviewBar();
  syncUnifiedPhoneHeader();
  renderPinEditChipTray();
  updatePartnerSmartCta();

  if (singleInp && multiInp) {
    singleInp.hidden = isMulti;
    multiInp.hidden = !isMulti;
    const activeInp = isMulti ? multiInp : singleInp;
    if (key === 'landing.admin_title') activeInp.setAttribute('maxlength', '30');
    else activeInp.removeAttribute('maxlength');
    activeInp.value = initVal;
    activeInp._pePrevValue = initVal;
    activeInp.placeholder = isMemo
      ? '매니저에게 전달할 1줄 요청 내용을 적어주세요.'
      : (kind === 'badge_add' ? '새 프로필 배지 문구를 입력하세요 (예: 10년 경력)' : '수정할 내용을 입력하세요');
    dock.hidden = false;
    syncLiveDockDirtyUi(initVal);
    try {
      if (typeof activeInp.focus === 'function') activeInp.focus({ preventScroll: true });
    } catch (e) {
      try { if (typeof activeInp.focus === 'function') activeInp.focus(); } catch (e2) {}
    }
  } else {
    dock.hidden = false;
    syncLiveDockDirtyUi(initVal);
  }

  if (key.indexOf('landing.block') === 0 || key === 'landing.thumb_headline') {
    setActiveInlineFocusInParent('');
    postInlineFocusToIframes(key, true);
  } else if (!isMemo) {
    postInlineFocusToIframes('', true);
    setActiveInlineFocusInParent(key);
  }

  alignTargetRightAboveToast(key, o.elRect || null);
  scheduleVisualViewportRealign();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      if (PE_INLINE_STATE.dockOpen && PE_INLINE_STATE.activeKey === key) {
        alignTargetRightAboveToast(key, o.elRect || null);
      }
    });
  }
  return true;
}

function getActiveLiveDockInputEl() {
  const multiInp = $('#pe-dock-input-multi');
  const singleInp = $('#pe-dock-input-single');
  if (multiInp && !multiInp.hidden) return multiInp;
  if (singleInp && !singleInp.hidden) return singleInp;
  return multiInp || singleInp || null;
}

function handleLiveFieldDockInput(rawVal) {
  if (!PE_INLINE_STATE.dockOpen || !PE_INLINE_STATE.activeKey) return false;
  const key = PE_INLINE_STATE.activeKey;
  const kind = PE_INLINE_STATE.activeKind;
  let val = String(rawVal === undefined || rawVal === null ? '' : rawVal);

  if (key === 'landing.admin_title') {
    if (val.length > 30) {
      val = val.slice(0, 30);
      const inp = getActiveLiveDockInputEl();
      if (inp) inp.value = val;
    }
    const cnt = $('#pe-dock-counter');
    if (cnt) {
      cnt.textContent = val.length + ' / 30자';
      cnt.classList.toggle('over', val.length >= 30);
    }
  }

  syncLiveDockDirtyUi(val);

  if (kind === 'memo' || kind === 'badge_add') return true;
  if (key === 'landing.thumb_headline' || key.indexOf('landing.block') === 0) {
    postLiveTextToIframes(key, val);
  } else {
    applyLiveTextToParentDom(key, val);
  }
  return true;
}

function closeLiveFieldDockInternal(skipFocusClear) {
  clearVisualViewportRealignTimers();
  const vp = $('#pe-phone-scroll-viewport') || getPartnerScrollContainer();
  const keepScrollTop = vp ? (Number(vp.scrollTop) || 0) : 0;
  const dock = $('#pe-live-field-dock');
  if (dock) dock.hidden = true;
  PE_INLINE_STATE.dockOpen = false;
  PE_INLINE_STATE.activeKey = '';
  PE_INLINE_STATE.activeKind = 'text';
  PE_INLINE_STATE.activeBadgeIdx = -1;
  PE_INLINE_STATE.activeLabel = '';
  PE_INLINE_STATE.beforeEditValue = '';
  PE_INLINE_STATE.dockSessionInitialValue = '';
  PE_INLINE_STATE.beforeEditBadges = null;
  PE_INLINE_STATE.lastElRect = null;
  if (vp && vp.classList) vp.classList.remove('is-dock-open');
  syncFloatingEditBubble();
  syncPartnerGmtPreviewBar();
  syncUnifiedPhoneHeader();
  renderPinEditChipTray();
  updatePartnerSmartCta();
  if (!skipFocusClear) {
    setActiveInlineFocusInParent('');
    postInlineFocusToIframes('', true);
  }
  if (vp) {
    const maxS = Math.max(0, (Number(vp.scrollHeight) || 0) - (Number(vp.clientHeight) || 0));
    const clampedTop = maxS > 0 ? Math.min(keepScrollTop, maxS) : keepScrollTop;
    markProgrammaticPhoneScroll(260);
    setPartnerScrollTopInstant(vp, clampedTop);
    PE_SMART_HEADER_STATE.lastScrollTop = clampedTop;
  }
}

function applyLiveFieldDock(opts) {
  const o = opts || {};
  if (!PE_INLINE_STATE.dockOpen || !PE_INLINE_STATE.activeKey) return false;
  const key = PE_INLINE_STATE.activeKey;
  const kind = PE_INLINE_STATE.activeKind;
  const badgeIdx = PE_INLINE_STATE.activeBadgeIdx;
  const label = PE_INLINE_STATE.activeLabel;
  const prevVal = PE_INLINE_STATE.dockSessionInitialValue;
  const prevBadges = Array.isArray(PE_INLINE_STATE.beforeEditBadges) ? PE_INLINE_STATE.beforeEditBadges.slice() : null;
  const inp = getActiveLiveDockInputEl();
  let nextVal = inp ? String(inp.value || '') : '';
  if (key === 'landing.admin_title') nextVal = nextVal.slice(0, 30);

  const dirty = isLiveDockDirty(nextVal);
  if (!dirty && !o.forceCommit) {
    if (!o.keepDockOpen) closeLiveFieldDockInternal(!!o.skipFocusClear);
    if (!o.silentToast) showBotToast('변경된 내용이 없습니다', 1500);
    return false;
  }

  const snapshot = {
    key,
    kind,
    label: label || getHumanLabelForEditKey(key),
    shortLabel: label || getHumanLabelForEditKey(key),
    prevValue: prevVal,
    appliedValue: nextVal,
    prevBadges
  };

  if (!o.keepDockOpen) closeLiveFieldDockInternal(!!o.skipFocusClear);

  if (kind === 'badge_add') {
    if (nextVal.trim()) addBlock4ProfileBadge(nextVal.trim());
  } else if (kind === 'badge') {
    updateBlock4ProfileBadge(badgeIdx, nextVal);
  } else {
    recordPinEditChange(key, nextVal, {
      kind: kind === 'memo' ? 'memo' : 'text',
      label,
      skipFullIframeRerender: !!o.skipFullIframeRerender
    });
  }

  if (o.showUndoSnackbar) {
    PE_INLINE_STATE.lastAutoApplySnapshot = snapshot;
    showAutoApplySnackbar(snapshot);
  } else if (!o.silentToast) {
    showBotToast('화면에 바로 반영했어요.');
  }
  return true;
}

function cancelLiveFieldDock() {
  if (!PE_INLINE_STATE.dockOpen) return false;
  const key = PE_INLINE_STATE.activeKey;
  const kind = PE_INLINE_STATE.activeKind;
  const beforeVal = PE_INLINE_STATE.beforeEditValue;
  closeLiveFieldDockInternal(false);

  if (kind !== 'memo' && kind !== 'badge_add' && key) {
    if (key === 'landing.thumb_headline' || key.indexOf('landing.block') === 0) {
      postLiveTextToIframes(key, beforeVal);
    } else {
      applyLiveTextToParentDom(key, beforeVal);
    }
  }
  return true;
}

function deleteActiveBlock4Badge() {
  if (!PE_INLINE_STATE.dockOpen || PE_INLINE_STATE.activeKind !== 'badge') return false;
  const idx = PE_INLINE_STATE.activeBadgeIdx;
  closeLiveFieldDockInternal(false);
  const ok = deleteBlock4ProfileBadge(idx);
  if (ok) showBotToast('배지를 삭제했어요.');
  return ok;
}

function getPartnerPinEditCount() {
  return PE_PIN_STATE.order ? PE_PIN_STATE.order.length : 0;
}

function getHumanLabelForEditKey(key) {
  const k = String(key || '').trim();
  if (k === 'photos.thumb') return '썸네일 사진';
  if (k === 'photos.block1') return '1단 사진';
  if (k === 'photos.block3') return '3단 사진';
  if (k === 'photos.block4') return '4단 사진';
  if (k === 'landing.admin_title') return '기본 제목';
  if (k === 'landing.description') return '공유 설명문구';
  if (k === 'landing.apply_btn_text') return '신청 버튼명';
  if (k === 'landing.thumb_headline') return '썸네일 문구';
  if (k === 'landing.block1.tag') return '1단 배지';
  if (k === 'landing.block1.title') return '1단 대제목';
  if (k === 'landing.block1.subtitle') return '1단 부제';
  if (k === 'landing.block1.spec_1') return '1단 핵심 약속 1';
  if (k === 'landing.block1.spec_2') return '1단 핵심 약속 2';
  if (k === 'landing.block1.spec_3') return '1단 핵심 약속 3';
  if (k === 'landing.block2.eyebrow') return '2단 배지';
  if (k === 'landing.block2.title') return '2단 제목';
  if (k.indexOf('landing.block2.items.') === 0) return '2단 항목 ' + (Number(k.split('.').pop()) + 1);
  if (k === 'landing.block2.bottom_quote') return '2단 강조문구';
  if (k === 'landing.block3.eyebrow') return '3단 배지';
  if (k === 'landing.block3.title') return '3단 제목';
  const b3Sub = k.match(/^landing\.block3\.points\.(\d+)\.(head|sub)$/);
  if (b3Sub) return '3단 Step 0' + (Number(b3Sub[1]) + 1) + (b3Sub[2] === 'head' ? ' 제목' : ' 설명');
  if (k.indexOf('landing.block3.points.') === 0) return '3단 Step 0' + (Number(k.split('.').pop()) + 1);
  if (k === 'landing.block4.eyebrow') return '4단 배지';
  if (k === 'landing.block4.title') return '4단 제목';
  if (k === 'landing.block4.profile_name') return '4단 성함';
  if (k === 'landing.block4.profile_badges') return '4단 배지';
  if (k.indexOf('landing.block4.profile_badges.') === 0) return '4단 배지 ' + (Number(k.split('.').pop()) + 1);
  if (k === 'landing.block4.profile_bio') return '4단 소개';
  if (k === 'landing.block4.profile_quote') return '4단 인용문';
  if (k === 'landing.block4.stat_highlight') return '4단 강조문구';
  if (k === 'landing.block4.rec1_title') return '4단 추천카드 1 제목';
  if (k === 'landing.block4.rec1_body') return '4단 추천카드 1 본문';
  if (k === 'landing.block4.rec2_title') return '4단 혜택카드 2 제목';
  if (k === 'landing.block4.rec2_body') return '4단 혜택카드 2 본문';
  if (k === 'landing.block5.eyebrow') return '5단 배지';
  if (k === 'landing.block5.notice') return '5단 안내문구';
  if (k === 'landing.block5.arrow_text') return '5단 유도문구';
  if (k === 'landing.block5.sum_method') return '5단 요약 · 신청 방식';
  if (k === 'landing.block5.sum_benefit') return '5단 요약 · 제공 자료';
  if (k === 'landing.block5.sum_timing') return '5단 요약 · 안내 시점';
  if (k === 'form.form_title') return '신청폼 제목';
  if (k === 'form.form_guide_text') return '신청폼 안내문';
  const qm = k.match(/^form\.questions\.(\d+)\.question_text$/);
  if (qm) return '신청폼 Q' + (Number(qm[1]) + 1);
  const om = k.match(/^form\.questions\.(\d+)\.options\.(\d+)$/);
  if (om) return 'Q' + (Number(om[1]) + 1) + ' 보기 ' + (Number(om[2]) + 1);
  if (k.indexOf('alimtalk.tab3.') === 0) return '신청직후 (' + k.split('.').slice(2).join('.') + ')';
  if (k.indexOf('alimtalk.tab4.') === 0) return '간격발송 (' + k.split('.').slice(3).join('.') + ')';
  if (k.indexOf('alimtalk.tab5.') === 0) return '날짜발송 (' + k.split('.').slice(3).join('.') + ')';
  if (k.indexOf('series.') === 0) return '메시지 시리즈 슬롯';
  if (k === 'memo.design') return '아이콘·디자인 메모';
  if (k === 'memo.form') return '문항 추가·구조 메모';
  if (k === 'memo.series') return '메시지 변경 메모';
  if (k === 'memo.general') return '기타 요청 메모';
  return formatPartnerClientDiffLabel(k) || k;
}

function renderPinEditChipTray() {
  const tray = $('#pe-edit-chip-tray');
  if (!tray) return;
  const order = PE_PIN_STATE.order || [];
  if (order.length === 0) {
    if (PE_INLINE_STATE.active) {
      tray.innerHTML = '<button type="button" class="pe-edit-chip-add-memo" id="btn-pe-chip-add-memo">+ 기타 요청 메모</button>';
      tray.hidden = !!PE_INLINE_STATE.dockOpen;
    } else {
      tray.hidden = true;
      tray.innerHTML = '';
    }
    return;
  }
  const chipsHtml = order.map((key, idx) => {
    const item = PE_PIN_STATE.edits[key] || {};
    const numTxt = formatPinCircleNum(idx + 1);
    const lbl = item.label || getHumanLabelForEditKey(key);
    const isMemo = key.indexOf('memo.') === 0;
    return '<span class="pe-edit-chip' + (isMemo ? ' is-memo' : '') + '" data-pin-chip="' + esc(key) + '">' +
      '<button type="button" class="pe-edit-chip-btn" data-pin-chip-jump="' + esc(key) + '">' + esc(numTxt + ' ' + lbl) + '</button>' +
      '<button type="button" class="pe-edit-chip-undo" data-pin-chip-undo="' + esc(key) + '" aria-label="' + esc(lbl + ' 되돌리기') + '">×</button>' +
    '</span>';
  }).join('');
  tray.innerHTML = chipsHtml + '<button type="button" class="pe-edit-chip-add-memo" id="btn-pe-chip-add-memo">+ 기타 요청 메모</button>';
  tray.hidden = !!PE_INLINE_STATE.dockOpen;
}

function recordPinEditChange(targetKey, nextVal, metaOpt) {
  const key = String(targetKey || '').trim();
  if (!key) return false;
  const meta = metaOpt || {};
  const kind = meta.kind || (key.indexOf('photos.') === 0 ? 'photo' : (key.indexOf('memo.') === 0 ? 'memo' : 'text'));
  const label = meta.label || (PE_PIN_STATE.edits[key] && PE_PIN_STATE.edits[key].label) || getHumanLabelForEditKey(key);
  const origVal = readOriginalValueForKey(key);

  writeCanonicalValueForPinTarget(key, nextVal);

  const isSameAsOriginal = (kind === 'photo')
    ? !String(nextVal || '').trim()
    : (String(nextVal || '').trim() === String(origVal || '').trim());

  if (isSameAsOriginal) {
    delete PE_PIN_STATE.edits[key];
    PE_PIN_STATE.order = PE_PIN_STATE.order.filter(k => k !== key);
  } else {
    PE_PIN_STATE.edits[key] = {
      key,
      label,
      kind,
      stepKey: resolveStepForPinTarget(key),
      originalValue: origVal,
      newValue: nextVal
    };
    if (PE_PIN_STATE.order.indexOf(key) === -1) PE_PIN_STATE.order.push(key);
  }
  if (!meta.silent) {
    const vpKeep = getPartnerScrollContainer();
    const keepTop = vpKeep ? (Number(vpKeep.scrollTop) || 0) : 0;
    if (meta.skipFullIframeRerender) {
      syncPartnerGmtPreviewBar();
      sendInlineEditMode();
      applyDomPinBadges();
      renderPinEditChipTray();
      syncPartnerSelfEditDirtyState();
    } else {
      refreshActivePartnerPreviewTab();
      syncPartnerGmtPreviewBar();
      postPartnerPreviewRender();
      postPartnerThumbPreviewRender();
      applyDomPinBadges();
      renderPinEditChipTray();
      syncPartnerSelfEditDirtyState();
      if (vpKeep) {
        markProgrammaticPhoneScroll(200);
        setPartnerScrollTopInstant(vpKeep, keepTop);
      }
    }
  }
  return true;
}

function undoPinEdit(targetKey) {
  const key = String(targetKey || '').trim();
  const entry = PE_PIN_STATE.edits[key];
  if (!entry) return false;
  if (PE_INLINE_STATE.dockOpen && (PE_INLINE_STATE.activeKey === key || (key === 'landing.block4.profile_badges' && PE_INLINE_STATE.activeKey.indexOf('landing.block4.profile_badges') === 0))) {
    closeLiveFieldDockInternal(false);
  }
  const origVal = entry.kind === 'photo' ? '' : (entry.kind === 'memo' ? '' : readOriginalValueForKey(key));
  writeCanonicalValueForPinTarget(key, origVal);
  delete PE_PIN_STATE.edits[key];
  PE_PIN_STATE.order = PE_PIN_STATE.order.filter(k => k !== key);
  refreshActivePartnerPreviewTab();
  syncPartnerGmtPreviewBar();
  postPartnerPreviewRender();
  postPartnerThumbPreviewRender();
  applyDomPinBadges();
  renderPinEditChipTray();
  syncPartnerSelfEditDirtyState();
  showBotToast('원본으로 되돌렸어요.');
  return true;
}

/* 하위 호환 래퍼 (구형 Pin/Sheet 호출부 -> V8.4 실물 인라인 편집 도크 연결) */
function openPinEditorSheet(targetKey, opts) {
  const k = String(targetKey || '').trim();
  if (!k || k === '__memo__') return openLiveFieldDock('memo.general', { kind: 'memo', label: '기타 요청 메모' });
  return openLiveFieldDock(k, opts || {});
}
function closePinEditorSheet() { return cancelLiveFieldDock(); }
function applyPinEditorSheetChange() { return applyLiveFieldDock(); }
function openPinMemoEditor(prefixText) {
  return openLiveFieldDock('memo.general', { kind: 'memo', label: '기타 요청 메모', prefix: prefixText || '' });
}

function openSubmitConfirmModal() {
  closePartnerTeamActorBarIfOpen();
  const modal = $('#pe-submit-confirm-modal');
  if (!modal) return executePartnerRevisionSubmit();
  const listEl = $('#pe-confirm-edit-list');
  const memoInp = $('#pe-confirm-memo-input');
  const policyBox = $('#pe-confirm-policy-box');
  const submitBtn = $('#btn-pe-confirm-submit');

  const memoVal = ($('#pe-additional-memo') && $('#pe-additional-memo').value || '').trim();
  if (memoInp) memoInp.value = memoVal;

  const itemsHtml = (PE_PIN_STATE.order || []).map((key, idx) => {
    const it = PE_PIN_STATE.edits[key] || {};
    const numTxt = formatPinCircleNum(idx + 1);
    const summary = it.kind === 'photo'
      ? '본인 실사 사진 교체'
      : ('"' + String(it.newValue || '').replace(/\s+/g, ' ').slice(0, 36) + '"');
    return '<div class="pe-confirm-item"><strong>' + esc(numTxt + ' ' + (it.label || getHumanLabelForEditKey(key))) + '</strong> · ' + esc(summary) + '</div>';
  });
  if (listEl) {
    listEl.innerHTML = itemsHtml.length
      ? itemsHtml.join('')
      : '<div class="pe-confirm-item">선택된 수정 사항을 매니저에게 전달합니다.</div>';
  }

  const st = resolvePartnerSmartCtaState();
  const isAdminPreview = !!(ST.selfEdit && ST.selfEdit.adminPreview);
  const effectiveQuota = (isAdminPreview && ST.selfEdit.previewQuota) ? ST.selfEdit.previewQuota : ST.quota;
  const quotaRem = Number((effectiveQuota && effectiveQuota.remaining) || 0);
  if (policyBox) {
    policyBox.className = 'pe-confirm-policy-box';
    if (isAdminPreview) {
      policyBox.classList.add('is-readonly');
      policyBox.textContent = '운영자 읽기·체험 모드입니다. 실제 수정 제출이나 횟수 차감은 실행되지 않습니다.';
    } else if (st.isOpUnlimited) {
      policyBox.textContent = '운영자 계정은 횟수 차감 없이 무제한으로 수정 요청을 보낼 수 있습니다.';
    } else if (!st.isPostSetting && st.freeRem > 0) {
      policyBox.textContent = '시안 무료 수정 적용 · 차감 0회 (잔여 무료 수정 ' + st.freeRem + '회 → ' + Math.max(0, st.freeRem - 1) + '회)';
    } else if (quotaRem <= 0) {
      policyBox.classList.add('is-paid');
      policyBox.textContent = '이번 달 이용횟수가 모두 소진되어 유료 수정 요청을 보낼 수 없습니다.';
    } else {
      policyBox.classList.add('is-paid');
      policyBox.textContent = '이번 달 횟수 1회 차감: 잔여 ' + quotaRem + '회 → ' + Math.max(0, quotaRem - 1) + '회';
    }
  }
  if (submitBtn) {
    submitBtn.disabled = (!isAdminPreview && !st.isOpUnlimited && (st.isPostSetting || st.freeRem <= 0) && quotaRem <= 0);
  }
  modal.hidden = false;
  return { ok: true, modalOpened: true };
}

function closeSubmitConfirmModal() {
  const modal = $('#pe-submit-confirm-modal');
  if (modal) modal.hidden = true;
  return true;
}

function openProspectStartModal() {
  stopTimeMachineTimers();
  const modal = $('#pe-prospect-start-modal');
  if (!modal) return false;
  modal.hidden = false;
  syncPartnerProspectCtaBar();
  const roasHost = $('#pe-prospect-roas-host');
  if (roasHost && typeof buildSimRoasMembershipCardHtml === 'function') {
    const live = buildLivePartnerPreviewCampaign() || {};
    const coreCtx = live.campaign_core_context || (live.meta && live.meta.campaign_core_context) || {};
    const unified = (Engine && typeof Engine.buildUnifiedSeriesTimeline === 'function')
      ? Engine.buildUnifiedSeriesTimeline(live)
      : [];
    const activePath = PE_SIM_STATE.seriesPath === 'cold_missed' ? 'cold_missed' : 'hot_attended';
    const activeSlots = (Engine && typeof Engine.evaluateTimelineForPersonaPath === 'function')
      ? Engine.evaluateTimelineForPersonaPath(unified, activePath)
      : unified;
    const renderClosingRoas = (skipAnim, resetState) => {
      teardownRoasControllerHost(roasHost, { settleHud: false });
      roasHost._roasClosing = false;
      const mClosing = computeActiveSlotsRoasMetrics(live, coreCtx, activeSlots, ST);
      const simState = getOrInitRoasSimState('closing_modal', mClosing, !!resetState);
      roasHost.innerHTML = buildSimRoasMembershipCardHtml(live, coreCtx, { isPrimaryId: false, location: 'closing_modal', activeSlots, hideCta: true, simState });
      bindSimRoasInteractiveController(roasHost, live, coreCtx, activeSlots, (_, focusedId, optsCb) => {
        renderClosingRoas(!!(optsCb && optsCb.skipAnim), false);
        const restored = focusedId ? document.getElementById(focusedId) : null;
        if (restored && typeof restored.focus === 'function') {
          restored.focus();
          try { restored.select(); } catch (e) {}
        }
      }, { runInitialPop: !skipAnim, popDelayMs: 380 });
    };
    renderClosingRoas(false, true);
  }
  return true;
}

function closeProspectStartModal() {
  const roasHost = $('#pe-prospect-roas-host');
  if (roasHost) {
    roasHost._roasClosing = true;
    teardownRoasControllerHost(roasHost, { settleHud: false });
  }
  if (ST.selfEdit && ST.selfEdit.roasPriceEditing) {
    ST.selfEdit.roasPriceEditing.closing_modal = false;
  }
  const modal = $('#pe-prospect-start-modal');
  if (modal) modal.hidden = true;
  return true;
}

function syncPartnerProspectCtaBar() {
  const sel = PE_SIM_STATE.selectedProspectPlan === 'Pro' ? 'Pro' : 'Starter';
  $$('[data-prospect-plan]').forEach(btn => {
    const on = btn.dataset.prospectPlan === sel;
    btn.classList.toggle('is-selected', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const startBtn = $('#btn-pe-prospect-start');
  if (startBtn) {
    startBtn.disabled = !!PE_SIM_STATE.submittingProspect;
    startBtn.textContent = PE_SIM_STATE.submittingProspect ? '신청 전송 중...' : '도입 신청하기';
  }
  return isProspectTierForSelfEdit();
}

function selectPartnerProspectPlan(planName) {
  PE_SIM_STATE.selectedProspectPlan = (String(planName || '').toLowerCase().indexOf('pro') !== -1) ? 'Pro' : 'Starter';
  syncPartnerProspectCtaBar();
  return PE_SIM_STATE.selectedProspectPlan;
}

async function executePartnerProspectConfirm() {
  if (ST.selfEdit && ST.selfEdit.adminPreview) {
    closeProspectStartModal();
    return openAdminReadOnlyPreviewModal();
  }
  if (PE_SIM_STATE.submittingProspect) return { ok: false, busy: true };
  const fileId = String((ST.selfEdit && ST.selfEdit.fileId) || '').trim();
  if (!fileId) return { ok: false, error: 'NO_FILE_ID' };
  const selectedPlan = PE_SIM_STATE.selectedProspectPlan === 'Pro' ? 'Pro' : 'Starter';
  const memoVal = ($('#pe-prospect-memo') && $('#pe-prospect-memo').value || '').trim();
  const settingMode = memoVal ? 'EDIT_ONCE' : 'AS_IS';
  PE_SIM_STATE.submittingProspect = true;
  syncPartnerProspectCtaBar();
  try {
    const proxyUrl = getProxyUrl();
    const res = await Toss.confirmProposal(proxyUrl, buildPartnerAuthBody({
      fileId: fileId,
      selectedPlan: selectedPlan,
      settingMode: settingMode,
      revisionMemo: memoVal
    }));
    PE_SIM_STATE.submittingProspect = false;
    syncPartnerProspectCtaBar();
    if (!res || !res.ok) {
      showBotToast((res && res.error) || '세팅 신청 전송에 실패했습니다.');
      return res || { ok: false };
    }
    closeProspectStartModal();
    showBotToast('✅ ' + selectedPlan + ' 플랜 도입 신청이 접수되었습니다! 담당자가 곧 안내드릴게요.');
    return res;
  } catch (err) {
    PE_SIM_STATE.submittingProspect = false;
    syncPartnerProspectCtaBar();
    showBotToast('도입 신청 중 오류가 발생했습니다: ' + (err && err.message ? err.message : err));
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

/* 하위 호환 래퍼 (기존 테스트/내부 호출 안전 연결) */
function goPartnerExpStep(stepIdx) {
  const map = ['step1_inflow', 'step2_landing', 'step3_form', 'step4_series', 'step4_series'];
  return goPartnerSimStep(map[Number(stepIdx) || 0] || 'step1_inflow');
}
function stopPartnerExpAutoDemo() { return pausePartnerSeriesAutoPlay(); }
function togglePartnerExpAutoDemo() { return togglePartnerSeriesAutoPlay(); }
function switchPartnerExpBranch(idx) { return switchPartnerSeriesBranch(idx); }
function openPartnerExpRescue() { return openPartnerSeriesRescue(); }
function triggerPartnerExpChannelAdd() { return triggerPartnerSeriesChannelAdd(); }
function mountPartnerExperienceSimulator() { return goPartnerSimStep(PE_SIM_STATE.step || 'step1_inflow'); }

function setPartnerEditViewMode(mode) {
  if (mode === 'edit') {
    togglePartnerPinEditMode(true);
  } else {
    togglePartnerPinEditMode(false);
  }
  ST.selfEdit.viewMode = 'preview';
  updatePartnerSmartCta();
  syncPartnerGmtPreviewBar();
}

function switchPartnerEditTab(tabKey) {
  return goPartnerSimStep(tabKey);
}

function resetPartnerAdminPreviewState() {
  if (!ST.selfEdit) return;
  ST.selfEdit.adminPreview = false;
  ST.selfEdit.adminReadOnly = false;
  ST.selfEdit.ownerDisplay = null;
  ST.selfEdit.previewQuota = null;
  ST.selfEdit.previewTier = '';
  const banner = $('#pe-admin-preview-banner');
  if (banner) {
    banner.hidden = true;
    banner.textContent = '';
  }
}

function renderPartnerAdminPreviewBanner() {
  const banner = $('#pe-admin-preview-banner');
  if (!banner) return;
  if (!ST.selfEdit || !ST.selfEdit.adminPreview) {
    banner.hidden = true;
    banner.textContent = '';
    return;
  }
  const od = ST.selfEdit.ownerDisplay || {};
  const rm = ST.selfEdit.rowMeta || {};
  const partnerLabel = String(od.channelName || od.partnerName || rm.channelName || rm.authorName || '파트너').trim();
  banner.textContent = '운영자 읽기·체험 모드 · ' + partnerLabel + ' 화면 (제출·차감 잠금)';
  banner.hidden = false;
}

function openAdminReadOnlyPreviewModal() {
  const modal = $('#pe-paid-confirm-modal');
  if (!modal) {
    showBotToast('운영자 읽기·체험 전용 모드에서는 제출이나 횟수 차감이 실행되지 않습니다.');
    return { ok: false, blocked: 'ADMIN_READONLY_PREVIEW', modalOpened: false };
  }
  if ($('#pe-modal-title')) $('#pe-modal-title').textContent = '운영자 읽기·체험 전용 모드';
  if ($('#pe-modal-desc')) {
    $('#pe-modal-desc').textContent =
      '파트너 화면 검수용 읽기·체험 모드입니다.\n실제 세팅 요청이나 수정 반영(횟수 차감)은 실행되지 않으며, 실제 수정은 PC 조종석에서 반영해 주세요.';
  }
  if ($('#btn-pe-modal-cancel')) $('#btn-pe-modal-cancel').hidden = true;
  if ($('#btn-pe-modal-confirm')) {
    $('#btn-pe-modal-confirm').textContent = '확인';
    $('#btn-pe-modal-confirm').dataset.mode = 'admin_readonly_notice';
  }
  modal.hidden = false;
  return { ok: false, blocked: 'ADMIN_READONLY_PREVIEW', modalOpened: true };
}

async function openPartnerSelfEditorByFileId(fileId, opts) {
  const fid = String(fileId || '').trim();
  if (!fid) return { ok: false, error: 'NO_FILE_ID' };
  stopTimeMachineTimers();
  teardownAllRoasControllers({ settleHud: false });
  ST.isUnlinkedTeaserMode = false;
  const prevStage = ST.stage;
  ST.selfEdit.entrySource = (opts && opts.entrySource)
    ? String(opts.entrySource)
    : (prevStage === 'hub' ? 'hub' : (prevStage === 'welcome' ? 'welcome' : 'direct'));
  if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
  if ($('#consult-app')) $('#consult-app').hidden = false;
  goStage('self-edit');

  ST.selfEdit.fileId = fid;
  ST.selfEdit.campaign = null;
  ST.selfEdit.originalDraft = null;
  ST.selfEdit.initialState = null;
  ST.selfEdit.forbidden = false;
  ST.selfEdit.forbiddenMessage = '';
  ST.selfEdit.customTicketPriceKrw = null;
  ST.selfEdit.roasPriceEditing = {};
  delete ROAS_SIM_LOC_STATE.drawer;
  delete ROAS_SIM_LOC_STATE.closing_modal;
  PE_SIM_STATE.simChannelAdded = false;
  resetPartnerAdminPreviewState();
  ST.selfEdit.replacedPhotos = {};
  ST.selfEdit.photoUploadMeta = {};
  ST.selfEdit.activeTab = 'tab1';
  ST.selfEdit.viewMode = 'preview';
  ST.selfEdit.chromeCollapsed = false;
  ST.selfEdit.lastScrollTop = 0;
  ST.selfEdit.mirrorRendered = false;
  ST.selfEdit.previewAnchors = {};
  ST.selfEdit.lastActiveEditAnchor = '';
  ST.selfEdit.lastReplacedPhotoAnchor = '';
  ST.selfEdit.pendingPreviewScrollAnchor = null;
  ST.selfEdit.editorMounted = false;
  ST.selfEdit.hasUserEdits = false;
  ST.selfEdit.initialPatchSnapshot = '';
  ST.selfEdit.memoAccordionOpen = false;
  if ($('#pe-forbidden-wrap')) $('#pe-forbidden-wrap').hidden = true;
  if ($('#pe-editor-body')) $('#pe-editor-body').hidden = false;
  setPartnerScrollTopInstant(getPartnerScrollContainer(), 0);
  startPartnerMirrorLoadingBar('시안을 불러오고 있습니다...');
  switchPartnerEditTab('tab1');

  const reviewFlags = readPendingReviewFlags();
  const isReviewEntry = !!(
    (opts && (opts.isReviewLink || opts.review || opts.preview)) ||
    reviewFlags.isReviewLink ||
    reviewFlags.isPreviewMode
  );
  ST.selfEdit.isReviewLink = isReviewEntry;
  savePendingReviewFlags(null);

  const loadLocalExpertReadyFallback = () => {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        const directRaw = localStorage.getItem('gmt_v94_expert_ready_preview_' + fid) || localStorage.getItem('gmt_v94_expert_ready_preview_latest');
        if (directRaw) {
          const parsed = JSON.parse(directRaw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      }
    } catch (e) {}
    try {
      if (Engine && typeof Engine.loadBridgeCampaign === 'function') {
        const bridged = Engine.loadBridgeCampaign();
        if (bridged && typeof bridged === 'object') return bridged;
      }
    } catch (e) {}
    if (ST.lastGeneratedCampaign && typeof ST.lastGeneratedCampaign === 'object') {
      return ST.lastGeneratedCampaign;
    }
    return null;
  };

  const proxyUrl = getProxyUrl();
  try {
    let res = null;
    // V9.4: 조종석 세팅 완료(?p=...&review=1 / ?preview=1) 링크로 열었을 때 로컬 스테이징 캐시에 해당 ID가 있으면 0ms 우선 로드
    if (isReviewEntry) {
      let exactLocal = null;
      try {
        if (typeof localStorage !== 'undefined' && localStorage) {
          const exactRaw = localStorage.getItem('gmt_v94_expert_ready_preview_' + fid);
          if (exactRaw) exactLocal = JSON.parse(exactRaw);
        }
      } catch (e) {}
      if (exactLocal && typeof exactLocal === 'object') {
        res = {
          ok: true,
          campaign: exactLocal,
          rowMeta: { settingStatus: '세팅완료검수', settingConfirmed: false, handoff_status: 'expert_ready' },
          adminPreview: !!reviewFlags.isPreviewMode
        };
      }
    }
    if (!res && proxyUrl && !(isReviewEntry && (fid === 'local_preview' || fid.indexOf('local_') === 0 || fid.indexOf('expert_') === 0))) {
      res = await Toss.getPartnerCampaign(proxyUrl, buildPartnerAuthBody({ fileId: fid }));
    }
    if ((!res || !res.ok) && isReviewEntry) {
      const localCamp = loadLocalExpertReadyFallback();
      if (localCamp) {
        res = {
          ok: true,
          campaign: localCamp,
          rowMeta: { settingStatus: '세팅완료검수', settingConfirmed: false, handoff_status: 'expert_ready' },
          adminPreview: !!reviewFlags.isPreviewMode
        };
      }
    }
    if (!res || !res.ok) {
      clearPartnerMirrorLoadingTimer();
      if (res && (res.forbidden || res.code === 'FORBIDDEN')) {
        ST.selfEdit.forbidden = true;
        ST.selfEdit.forbiddenMessage = res.error || '접근 권한이 없습니다. 본인 계정 또는 동일 PRO 채널 계정으로 로그인해 주세요.';
        renderPartnerSelfEditForbidden();
        return res;
      }
      throw new Error((res && res.error) || '캠페인을 불러오지 못했어요.');
    }
    const loadedCampaign = JSON.parse(JSON.stringify(res.campaign || {}));
    if (Engine && typeof Engine.syncAdmin5TabsWithLegacyPayload === 'function') {
      Engine.syncAdmin5TabsWithLegacyPayload(loadedCampaign);
    }
    if (isReviewEntry) {
      loadedCampaign.handoff_status = loadedCampaign.handoff_status || 'expert_ready';
      if (!loadedCampaign.meta) loadedCampaign.meta = {};
      loadedCampaign.meta.handoff_status = loadedCampaign.meta.handoff_status || 'expert_ready';
    }
    ST.selfEdit.campaign = loadedCampaign;
    ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(loadedCampaign));
    ST.selfEdit.initialState = JSON.parse(JSON.stringify(loadedCampaign));
    ST.selfEdit.rowMeta = res.rowMeta || {};
    if (typeof resolvePartnerRoasDefaultMode === 'function') {
      ST.campaignRecurrenceMode = resolvePartnerRoasDefaultMode(loadedCampaign, ST);
    }
    ST.selfEdit.policy = res.revisionPolicy || (PartnerEditHelper ? PartnerEditHelper.evaluateRevisionPolicy(res.rowMeta) : null);
    const isAdminPreview = !!(res.adminPreview === true);
    ST.selfEdit.adminPreview = isAdminPreview;
    ST.selfEdit.adminReadOnly = !!(res.adminReadOnly === true || isAdminPreview);
    ST.selfEdit.ownerDisplay = (isAdminPreview && res.ownerDisplay && typeof res.ownerDisplay === 'object') ? res.ownerDisplay : null;
    ST.selfEdit.previewQuota = (isAdminPreview && res.quota && typeof res.quota === 'object')
      ? Object.assign({}, res.quota, { tier: normalizeTier(res.quota.tier || res.tier) })
      : null;
    ST.selfEdit.previewTier = isAdminPreview
      ? normalizeTier(res.tier || (res.quota && res.quota.tier) || (res.ownerDisplay && res.ownerDisplay.tier))
      : '';
    if (!isAdminPreview && res.quota) {
      ST.quota = Object.assign({}, ST.quota, res.quota, { tier: normalizeTier(res.quota.tier) });
      renderQuotaBadge();
    }
    renderPartnerAdminPreviewBanner();
    ST.selfEdit.thumbMirrorReady = false;
    PE_SIM_STATE.actorExpanded = false;
    PE_SIM_STATE.inflowChannel = 'kakao';
    PE_SIM_STATE.selectedAnswers = {};
    PE_SIM_STATE.selectedBranch = 0;
    PE_SIM_STATE.seriesPath = 'hot_attended';
    PE_SIM_STATE.seriesStage = 'unified';
    PE_SIM_STATE.seriesStepCursor = 0;
    ST.selfEdit.hasSeriesSlotEdits = false;
    PE_SIM_STATE.seriesShowAll = false;
    PE_SIM_STATE.seriesAutoPlay = true;
    PE_SIM_STATE.rescueActive = false;
    PE_SIM_STATE.rescueStep = 0;
    PE_PIN_STATE.enabled = false;
    PE_PIN_STATE.edits = {};
    PE_PIN_STATE.order = [];
    PE_PIN_STATE.sectionMemos = { design: '', form: '', series: '', general: '' };
    PE_PIN_STATE.activeTargetKey = '';
    cancelLiveFieldDock();
    setPartnerInlineEditSkin(false, { skipAutoCommit: true });
    renderPartnerTeamActorBar();
    syncHeaderBadge();
    ST.selfEdit.viewMode = 'preview';
    advancePartnerMirrorLoadingBar(68, '실물 썸네일과 신청페이지를 렌더링하는 중입니다...');
    renderPartnerSelfEditor();
    renderPinEditChipTray();
    goPartnerSimStep('step1_inflow');
    ensurePartnerPreviewIframeMounted();
    return res;
  } catch (err) {
    failPartnerMirrorLoadingBar('캠페인을 불러오지 못했어요. (' + (err && err.message ? err.message : err) + ')');
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function renderPartnerSelfEditForbidden() {
  clearPartnerMirrorLoadingTimer();
  if ($('#pe-editor-body')) $('#pe-editor-body').hidden = true;
  const wrap = $('#pe-forbidden-wrap');
  if (!wrap) return;
  wrap.hidden = false;
  wrap.innerHTML =
    '<div class="pe-forbidden-box" id="edit-forbidden-box">' +
      '<h3 style="margin:0 0 8px;font-size:18px;font-weight:800">이 캠페인에 접근할 권한이 없습니다</h3>' +
      '<p style="margin:0 0 18px;font-size:14.5px;line-height:1.6">' + esc(ST.selfEdit.forbiddenMessage || '본인 계정 또는 동일 PRO 채널 계정으로 로그인해 주세요.') + '</p>' +
      '<button type="button" class="hub-btn-edit" id="btn-pe-forbidden-hub" style="max-width:220px">내 캠페인 함으로 이동</button>' +
    '</div>';
  if ($('#btn-pe-forbidden-hub')) $('#btn-pe-forbidden-hub').onclick = () => openCampaignHub(true);
}

function renderPartnerSelfEditor() {
  const c = ST.selfEdit.campaign || {};
  ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(c));
  ST.selfEdit.initialState = JSON.parse(JSON.stringify(c));
  if (!ST.selfEdit.photoUploadMeta || typeof ST.selfEdit.photoUploadMeta !== 'object') {
    ST.selfEdit.photoUploadMeta = {};
  }

  // 1) 탭 1 수정 폼 (썸네일·어드민 제목 + 1단~5단 + 본인 실사 사진 교체 통합)
  const t1 = c.tab1_basic_settings || {};
  const t1L = c.tab1_landing || {};
  const thumb = t1.thumbnail_500x280 || {};
  const blocks = (c.tab2_landing_content && Array.isArray(c.tab2_landing_content.blocks_1000px)) ? c.tab2_landing_content.blocks_1000px : [];
  const blk = n => blocks.find(b => b && Number(b.step) === n) || blocks[n - 1] || {};
  const b1 = blk(1), b2 = blk(2), b3 = blk(3), b4 = blk(4), b5 = blk(5);
  const prof = (b4.profile && typeof b4.profile === 'object') ? b4.profile : {};
  const adminTitle = String(t1L.admin_title || t1.title_30chars || '').slice(0, 30);
  const b2Items = (Array.isArray(b2.items) && b2.items.length ? b2.items : ['', '', '']).map(it =>
    (it && typeof it === 'object') ? String(it.text || it.title || it.head || '') : String(it || '')
  );
  const b3Points = (Array.isArray(b3.points) && b3.points.length ? b3.points : ['', '', '']).map(pt =>
    (pt && typeof pt === 'object') ? String(pt.text || pt.title || pt.desc || '') : String(pt || '')
  );
  const s4ProfInit = (t1L.section4_trust && t1L.section4_trust.profile && typeof t1L.section4_trust.profile === 'object') ? t1L.section4_trust.profile : {};
  const pBadges = (Array.isArray(prof.badges) && prof.badges.length)
    ? prof.badges
    : ((Array.isArray(b4.profile_badges) && b4.profile_badges.length)
      ? b4.profile_badges
      : (Array.isArray(s4ProfInit.badges) ? s4ProfInit.badges : []));

  if ($('#pe-sec-landing')) {
    $('#pe-sec-landing').innerHTML =
      '<div class="pe-common-section-title is-thumb" id="pe-edit-title-thumb" data-pe-edit-anchor="thumb" data-pe-section="thumb">썸네일</div>' +
      '<details class="pe-acc-card" data-pe-edit-anchor="thumb" data-pe-section="thumb" open>' +
        '<summary class="pe-acc-summary">썸네일 · 카톡 공유</summary>' +
        '<div class="pe-acc-body">' +
          '<div class="pe-slot-host" data-pe-photo-slot="thumb"></div>' +
          '<div class="pe-field">' +
            '<div class="pe-label-row"><label for="pe-admin-title">타이틀 (30자 제한)</label><span class="pe-guide" id="pe-admin-title-cnt">' + adminTitle.length + ' / 30자</span></div>' +
            '<input type="text" class="pe-input" id="pe-admin-title" maxlength="30" value="' + esc(adminTitle) + '" placeholder="최대 30자 이내로 입력">' +
          '</div>' +
          '<textarea class="pe-textarea" id="pe-thumb-headline" rows="2">' + esc(thumb.headline || b1.title || adminTitle) + '</textarea>' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-t1-desc">설명문구</label><span class="pe-guide">카톡 공유 카드 제목 아래에 보이는 설명</span></div>' +
            '<input type="text" class="pe-input" id="pe-t1-desc" value="' + esc(t1.description || '') + '"></div>' +
        '</div>' +
      '</details>' +
      '<div class="pe-common-section-title is-landing" id="pe-edit-title-landing" data-pe-edit-anchor="landing">신청페이지</div>' +
      '<details class="pe-acc-card" data-pe-edit-anchor="block1" data-pe-section="sec1">' +
        '<summary class="pe-acc-summary">1단 · 첫 화면</summary>' +
        '<div class="pe-acc-body">' +
          '<div class="pe-slot-host" data-pe-photo-slot="block1"></div>' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b1-tag">첫 화면 상단 배지</label><span class="pe-guide">권장 18자 이내</span></div>' +
            '<input type="text" class="pe-input" id="pe-b1-tag" value="' + esc(b1.tag || '') + '"></div>' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b1-title">첫 화면 대제목</label><span class="pe-guide">모바일 2줄 권장 (26자 이내)</span></div>' +
            '<textarea class="pe-textarea" id="pe-b1-title" rows="2">' + esc(b1.title || thumb.headline || '') + '</textarea></div>' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b1-sub">첫 화면 부제</label><span class="pe-guide">권장 45자 이내</span></div>' +
            '<textarea class="pe-textarea" id="pe-b1-sub" rows="2">' + esc(b1.subtitle || '') + '</textarea></div>' +
          '<input type="text" class="pe-input" id="pe-b1-spec1" value="' + esc(b1.spec_1 || '핵심 기준 정리') + '">' +
          '<input type="text" class="pe-input" id="pe-b1-spec2" value="' + esc(b1.spec_2 || '바로 쓰는 실천법') + '">' +
          '<input type="text" class="pe-input" id="pe-b1-spec3" value="' + esc(b1.spec_3 || '카톡 3초 무료 발송') + '">' +
        '</div>' +
      '</details>' +
      '<details class="pe-acc-card" data-pe-edit-anchor="block2" data-pe-section="sec2">' +
        '<summary class="pe-acc-summary">2단 · 공감 포인트</summary>' +
        '<div class="pe-acc-body">' +
          '<input type="text" class="pe-input" id="pe-b2-eyebrow" value="' + esc(b2.eyebrow || '') + '">' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b2-title">2단 제목</label><span class="pe-guide">권장 24자 이내</span></div>' +
            '<input type="text" class="pe-input" id="pe-b2-title" value="' + esc(b2.title || '') + '"></div>' +
          b2Items.map((it, idx) =>
            '<div class="pe-field"><div class="pe-label-row"><label>고민 체크 ' + (idx + 1) + '</label></div>' +
            '<input type="text" class="pe-input" data-pe-b2-item="' + idx + '" value="' + esc(it || '') + '"></div>'
          ).join('') +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b2-quote">하단 강조 문구</label></div>' +
            '<input type="text" class="pe-input" id="pe-b2-quote" value="' + esc(b2.bottom_quote || '') + '"></div>' +
        '</div>' +
      '</details>' +
      '<details class="pe-acc-card" data-pe-edit-anchor="block3" data-pe-section="sec3">' +
        '<summary class="pe-acc-summary">3단 · 핵심 포인트</summary>' +
        '<div class="pe-acc-body">' +
          '<div class="pe-slot-host" data-pe-photo-slot="block3"></div>' +
          '<input type="text" class="pe-input" id="pe-b3-eyebrow" value="' + esc(b3.eyebrow || '') + '">' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b3-title">3단 제목</label></div>' +
            '<input type="text" class="pe-input" id="pe-b3-title" value="' + esc(b3.title || '') + '"></div>' +
          b3Points.map((pt, idx) =>
            '<div class="pe-field"><div class="pe-label-row"><label>핵심 포인트 ' + (idx + 1) + '</label></div>' +
            '<textarea class="pe-textarea" rows="2" data-pe-b3-point="' + idx + '">' + esc(pt || '') + '</textarea></div>'
          ).join('') +
        '</div>' +
      '</details>' +
      '<details class="pe-acc-card" data-pe-edit-anchor="block4" data-pe-section="sec4">' +
        '<summary class="pe-acc-summary">4단 · 브랜드 소개</summary>' +
        '<div class="pe-acc-body">' +
          '<div class="pe-slot-host" data-pe-photo-slot="block4"></div>' +
          '<input type="text" class="pe-input" id="pe-b4-eyebrow" value="' + esc(b4.eyebrow || '') + '">' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b4-title">4단 제목</label></div>' +
            '<input type="text" class="pe-input" id="pe-b4-title" value="' + esc(b4.title || '') + '"></div>' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b4-name">브랜드 · 대표자명</label></div>' +
            '<input type="text" class="pe-input" id="pe-b4-name" value="' + esc(prof.name || '') + '"></div>' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b4-bio">브랜드 · 소개 내용</label></div>' +
            '<textarea class="pe-textarea" id="pe-b4-bio" rows="3">' + esc(prof.bio || '') + '</textarea></div>' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b4-badges">주요 이력 배지</label></div>' +
            '<textarea class="pe-textarea" id="pe-b4-badges" rows="2">' + esc(pBadges.join('\n')) + '</textarea></div>' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b4-quote">브랜드 한마디</label></div>' +
            '<input type="text" class="pe-input" id="pe-b4-quote" value="' + esc(prof.quote || '') + '"></div>' +
          '<input type="text" class="pe-input" id="pe-b4-stat" value="' + esc(b4.stat_highlight || '') + '">' +
          '<input type="text" class="pe-input" id="pe-b4-rec1-title" value="' + esc(b4.rec1_title || '') + '">' +
          '<textarea class="pe-textarea" id="pe-b4-rec1-body" rows="2">' + esc(b4.rec1_body || '') + '</textarea>' +
          '<input type="text" class="pe-input" id="pe-b4-rec2-title" value="' + esc(b4.rec2_title || '') + '">' +
          '<textarea class="pe-textarea" id="pe-b4-rec2-body" rows="2">' + esc(b4.rec2_body || '') + '</textarea>' +
        '</div>' +
      '</details>' +
      '<details class="pe-acc-card" data-pe-edit-anchor="block5" data-pe-section="sec5">' +
        '<summary class="pe-acc-summary">5단 · 신청 안내</summary>' +
        '<div class="pe-acc-body">' +
          '<input type="text" class="pe-input" id="pe-b5-eyebrow" value="' + esc(b5.eyebrow || '') + '">' +
          '<input type="text" class="pe-input" id="pe-b5-sum-method" value="' + esc(b5.sum_method || '') + '">' +
          '<input type="text" class="pe-input" id="pe-b5-sum-benefit" value="' + esc(b5.sum_benefit || '') + '">' +
          '<input type="text" class="pe-input" id="pe-b5-sum-timing" value="' + esc(b5.sum_timing || '') + '">' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b5-notice">안내 문구</label></div>' +
            '<textarea class="pe-textarea" id="pe-b5-notice" rows="2">' + esc(b5.notice || '') + '</textarea></div>' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-b5-arrow">하단 행동 유도 문구</label></div>' +
            '<input type="text" class="pe-input" id="pe-b5-arrow" value="' + esc(b5.arrow_text || '') + '"></div>' +
          '<div class="pe-field"><div class="pe-label-row"><label for="pe-t1-apply">하단 신청 버튼 문구</label><span class="pe-guide">권장 14자 이내</span></div>' +
            '<input type="text" class="pe-input" id="pe-t1-apply" value="' + esc(t1.apply_btn_text || '무료 신청하기') + '"></div>' +
        '</div>' +
      '</details>';

    bindPartnerExclusiveAccordions();

    const titleInp = $('#pe-admin-title');
    if (titleInp) {
      titleInp.addEventListener('input', () => {
        if (titleInp.value.length > 30) titleInp.value = titleInp.value.slice(0, 30);
        const cnt = $('#pe-admin-title-cnt');
        if (cnt) {
          cnt.textContent = titleInp.value.length + ' / 30자';
          cnt.classList.toggle('over', titleInp.value.length >= 30);
        }
        syncPartnerSelfEditDirtyState();
      });
    }
  }

  // 2) 탭 2 신청질문(폼) 수정 폼 (TAG/SHEET 매핑 보존)
  const formObj = c.tab3_application_form || c.tab2_application_form || {};
  const qs = Array.isArray(formObj.questions) ? formObj.questions : [];
  if ($('#pe-sec-form')) {
    $('#pe-sec-form').innerHTML =
      '<div class="pe-card" data-pe-edit-anchor="form_head">' +
        '<h4 class="pe-card-title"><span>신청폼 제목 · 안내문</span></h4>' +
        '<div class="pe-field"><div class="pe-label-row"><label for="pe-form-title">신청폼 제목</label></div>' +
          '<input type="text" class="pe-input" id="pe-form-title" value="' + esc(formObj.form_title || '') + '"></div>' +
        '<div class="pe-field"><div class="pe-label-row"><label for="pe-form-guide">설문 안내문</label></div>' +
          '<textarea class="pe-textarea" id="pe-form-guide" rows="3">' + esc(formObj.form_guide_text || '') + '</textarea></div>' +
      '</div>' +
      (qs.length ? qs.map((q, qi) => {
        const opts = Array.isArray(q.options) ? q.options : [];
        return '<div class="pe-card" data-pe-edit-anchor="form_q_' + qi + '">' +
          '<h4 class="pe-card-title"><span>질문 Q' + (qi + 1) + '</span><span class="pe-guide">' + esc(q.type || 'MULTIPLE_CHOICE') + '</span></h4>' +
          '<div class="pe-field"><div class="pe-label-row"><label>질문 제목</label></div>' +
            '<input type="text" class="pe-input" data-pe-q="' + qi + '" value="' + esc(q.question_text || q.question || '') + '"></div>' +
          (opts.length ? opts.map((op, oi) => {
            const ansTxt = (typeof op === 'object' && op) ? (op.answer_text || op.text || '') : String(op || '');
            return '<div class="pe-field"><div class="pe-label-row"><label>선택지 ' + (oi + 1) + '</label></div>' +
              '<input type="text" class="pe-input" data-pe-q-opt="' + qi + ':' + oi + '" value="' + esc(ansTxt) + '"></div>';
          }).join('') : '') +
        '</div>';
      }).join('') : '<div class="hub-empty">등록된 사전 설문 질문이 없습니다.</div>');
  }

  // 3) 탭 3 · 탭 4 · 탭 5 알림톡 #{변수} 전용 편집 (고정 템플릿 영역 잠금)
  const alimSlots = PartnerEditHelper ? PartnerEditHelper.extractAlimtalkSlots(c) : [];
  ST.selfEdit.alimtalkSlots = alimSlots;
  renderPartnerEditAlimtalkScope('tab3');
  renderPartnerEditAlimtalkScope('tab4');
  renderPartnerEditAlimtalkScope('tab5');

  // 4) 탭 1 내부 본인 실사 사진 교체 통합 (자동 압축 업로드)
  renderPartnerSelfEditPhotos();
  ST.selfEdit.editorMounted = true;
  ST.selfEdit.hasUserEdits = false;
  ST.selfEdit.hasSeriesSlotEdits = false;
  ST.selfEdit.initialPatchSnapshot = serializePartnerEditableFieldsForSnapshot(collectPartnerSelfEditPatch());

  // V6.5 접이식 추가 요청 메모 초기화 (기본 1줄 접힘)
  if ($('#pe-additional-memo')) {
    $('#pe-additional-memo').value = '';
  }
  ST.selfEdit.memoAccordionOpen = false;
  syncPartnerMemoAccordionUi();

  // 5대 탭 실물 보기 모드 기본 렌더링 (탭 1 상단 중복 메타 카드 없음)
  renderPartnerPreviewTab2(c);
  renderPartnerPreviewAlimtalkTab('tab3', c);
  renderPartnerPreviewAlimtalkTab('tab4', c);
  renderPartnerPreviewAlimtalkTab('tab5', c);

  ST.selfEdit.viewMode = ST.selfEdit.viewMode || 'preview';
  switchPartnerEditTab(ST.selfEdit.activeTab || 'tab1');
  updatePartnerSmartCta();
}

function renderPartnerSelfEditPhotos() {
  const c = ST.selfEdit.campaign || {};
  const thumb = (c.tab1_basic_settings && c.tab1_basic_settings.thumbnail_500x280) || {};
  const blocks = (c.tab2_landing_content && Array.isArray(c.tab2_landing_content.blocks_1000px)) ? c.tab2_landing_content.blocks_1000px : [];
  const blk = n => blocks.find(b => b && Number(b.step) === n) || blocks[n - 1] || {};
  const rp = ST.selfEdit.replacedPhotos || {};
  const photoDefs = [
    { key: 'thumb', label: '공유 썸네일 사진', hint: PARTNER_PHOTO_GUIDE_TEXT, current: rp.thumb || thumb.visual_image || '' },
    { key: 'block1', label: '1단 첫 화면 사진', hint: PARTNER_PHOTO_GUIDE_TEXT, current: rp.block1 || blk(1).visual_image || '' },
    { key: 'block3', label: '3단 핵심 포인트 사진', hint: PARTNER_PHOTO_GUIDE_TEXT, current: rp.block3 || blk(3).visual_image || '' },
    { key: 'block4', label: '4단 브랜드 소개 사진', hint: PARTNER_PHOTO_GUIDE_TEXT, current: rp.block4 || blk(4).visual_image || '' }
  ];
  photoDefs.forEach(pd => {
    const host = document.querySelector('[data-pe-photo-slot="' + pd.key + '"]');
    if (!host) return;
    host.innerHTML =
      '<div class="pe-slot-card" data-pe-slot-card="' + esc(pd.key) + '">' +
        '<div class="pe-slot-thumb">' +
          (pd.current ? ('<img src="' + esc(pd.current) + '" alt="' + esc(pd.label) + '">') : '<span>사진 없음</span>') +
        '</div>' +
        '<div class="pe-slot-info"><div class="pe-slot-name">' + esc(pd.label) + '</div><div class="pe-slot-hint">' + esc(pd.hint) + '</div></div>' +
        '<button type="button" class="pe-slot-btn" data-pe-photo-pick="' + esc(pd.key) + '">사진 교체</button>' +
      '</div>';
  });
}

/* V7.3 2단 스티키 고마워톡 하단 신청 바 + ^ 캠페인 정보 바텀시트 */
function formatPartnerGmtDate(d) {
  const dt = d || new Date();
  const pad = n => String(n).padStart(2, '0');
  return dt.getFullYear() + '. ' + pad(dt.getMonth() + 1) + '. ' + pad(dt.getDate());
}

function setPartnerGmtInfoDrawer(open) {
  const drawer = $('#pe-gmt-info-drawer');
  const toggle = $('#btn-pe-gmt-info-toggle');
  const icon = $('#pe-gmt-toggle-icon');
  const willOpen = !!open;
  if (ST.selfEdit) ST.selfEdit.gmtInfoOpen = willOpen;
  if (drawer) drawer.hidden = !willOpen;
  if (toggle) {
    toggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    toggle.setAttribute('aria-label', willOpen ? '캠페인 정보 닫기' : '캠페인 정보 열기');
    toggle.dataset.state = willOpen ? 'open' : 'closed';
  }
  if (icon) icon.innerHTML = willOpen ? '<path d="M6 9l6 6 6-6"/>' : '<path d="M6 15l6-6 6 6"/>';
}

function syncPartnerGmtPreviewBarPosition() {
  const wrap = $('#pe-gmt-preview-bar-wrap');
  if (!wrap || wrap.hidden) return 'hidden';
  wrap.style.width = '100%';
  wrap.style.maxWidth = '100%';
  wrap.classList.remove('is-floating-hidden');
  wrap.dataset.dockState = 'docked';
  return 'docked';
}

function syncPartnerGmtPreviewBar() {
  const wrap = $('#pe-gmt-preview-bar-wrap');
  const bar = $('#pe-gmt-preview-bar');
  if (!bar && !wrap) return false;
  const se = ST.selfEdit || {};
  const isLandingStep = (typeof PE_SIM_STATE !== 'undefined' && PE_SIM_STATE.step === 'step2_landing');
  const hideForBodyDock = !!(typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.dockOpen && PE_INLINE_STATE.activeKey !== 'landing.apply_btn_text');
  const visible = isLandingStep && !hideForBodyDock;
  const c = se.campaign || {};
  const t1 = c.tab1_basic_settings || {};
  const t1L = c.tab1_landing || {};
  const ctaInp = $('#pe-t1-apply');
  const titleInp = $('#pe-admin-title');
  const ctaText = String(ctaInp ? ctaInp.value : (t1.apply_btn_text || '')).trim() || '무료 신청하기';
  const titleText = String(titleInp ? titleInp.value : (t1L.admin_title || t1.title_30chars || '')).trim() || '캠페인';
  const lbl = $('#pe-gmt-cta-label');
  if (lbl) lbl.textContent = ctaText;
  const dTitle = $('#pe-gmt-drawer-title');
  if (dTitle) dTitle.textContent = titleText;
  const dMeta = $('#pe-gmt-drawer-meta');
  if (dMeta) dMeta.textContent = '조회수 0회 · 신청자 0명 · ' + formatPartnerGmtDate();
  if (!visible || !se.gmtInfoOpen) setPartnerGmtInfoDrawer(false);
  if (wrap) wrap.hidden = !visible;
  if (bar) bar.hidden = !visible;
  if (visible) syncPartnerGmtPreviewBarPosition();
  return visible;
}

function openPartnerKakaoPreviewModal() {
  const modal = $('#pe-kakao-preview-modal');
  if (!modal) return false;
  modal.hidden = false;
  return true;
}

function closePartnerKakaoPreviewModal() {
  const modal = $('#pe-kakao-preview-modal');
  if (!modal) return false;
  modal.hidden = true;
  return true;
}

function collectPartnerSelfEditPatch() {
  const b2Items = [];
  $$('[data-pe-b2-item]').forEach(el => b2Items.push(el.value || ''));
  const b3Points = [];
  $$('[data-pe-b3-point]').forEach(el => b3Points.push(el.value || ''));
  const badgesRaw = ($('#pe-b4-badges') && $('#pe-b4-badges').value) || '';
  const badgesArr = badgesRaw.split(/\n+/).map(x => x.trim()).filter(Boolean);

  const questions = [];
  $$('[data-pe-q]').forEach(qEl => {
    const qi = Number(qEl.dataset.peQ);
    const opts = [];
    $$('[data-pe-q-opt^="' + qi + ':"]').forEach(oEl => {
      opts.push({ answer_text: oEl.value || '' });
    });
    questions[qi] = { question_text: qEl.value || '', options: opts };
  });

  const alimtalkVariables = { tab3: {}, tab4: {}, tab5: {} };
  (ST.selfEdit.alimtalkSlots || []).forEach(sl => {
    if (!sl || !sl.variables) return;
    if (sl.slotId === 'tab3') {
      Object.assign(alimtalkVariables.tab3, sl.variables);
    } else if (sl.scope === 'tab4') {
      alimtalkVariables.tab4[sl.msgIndex + '_' + sl.branchIndex] = Object.assign({}, sl.variables);
    } else if (sl.scope === 'tab5') {
      alimtalkVariables.tab5[sl.msgIndex + '_' + sl.branchIndex] = Object.assign({}, sl.variables);
    }
  });

  return {
    landing: {
      admin_title: ($('#pe-admin-title') ? $('#pe-admin-title').value : '').slice(0, 30),
      description: $('#pe-t1-desc') ? $('#pe-t1-desc').value : '',
      apply_btn_text: $('#pe-t1-apply') ? $('#pe-t1-apply').value : '',
      thumb_headline: $('#pe-thumb-headline') ? $('#pe-thumb-headline').value : ($('#pe-b1-title') ? $('#pe-b1-title').value : ''),
      block1: {
        tag: $('#pe-b1-tag') ? $('#pe-b1-tag').value : '',
        title: $('#pe-b1-title') ? $('#pe-b1-title').value : '',
        subtitle: $('#pe-b1-sub') ? $('#pe-b1-sub').value : '',
        spec_1: $('#pe-b1-spec1') ? $('#pe-b1-spec1').value : '',
        spec_2: $('#pe-b1-spec2') ? $('#pe-b1-spec2').value : '',
        spec_3: $('#pe-b1-spec3') ? $('#pe-b1-spec3').value : ''
      },
      block2: {
        eyebrow: $('#pe-b2-eyebrow') ? $('#pe-b2-eyebrow').value : '',
        title: $('#pe-b2-title') ? $('#pe-b2-title').value : '',
        items: b2Items,
        bottom_quote: $('#pe-b2-quote') ? $('#pe-b2-quote').value : ''
      },
      block3: {
        eyebrow: $('#pe-b3-eyebrow') ? $('#pe-b3-eyebrow').value : '',
        title: $('#pe-b3-title') ? $('#pe-b3-title').value : '',
        points: b3Points
      },
      block4: {
        eyebrow: $('#pe-b4-eyebrow') ? $('#pe-b4-eyebrow').value : '',
        title: $('#pe-b4-title') ? $('#pe-b4-title').value : '',
        profile_name: $('#pe-b4-name') ? $('#pe-b4-name').value : '',
        profile_bio: $('#pe-b4-bio') ? $('#pe-b4-bio').value : '',
        profile_badges: badgesArr,
        profile_quote: $('#pe-b4-quote') ? $('#pe-b4-quote').value : '',
        stat_highlight: $('#pe-b4-stat') ? $('#pe-b4-stat').value : '',
        rec1_title: $('#pe-b4-rec1-title') ? $('#pe-b4-rec1-title').value : '',
        rec1_body: $('#pe-b4-rec1-body') ? $('#pe-b4-rec1-body').value : '',
        rec2_title: $('#pe-b4-rec2-title') ? $('#pe-b4-rec2-title').value : '',
        rec2_body: $('#pe-b4-rec2-body') ? $('#pe-b4-rec2-body').value : ''
      },
      block5: {
        eyebrow: $('#pe-b5-eyebrow') ? $('#pe-b5-eyebrow').value : '',
        notice: $('#pe-b5-notice') ? $('#pe-b5-notice').value : '',
        arrow_text: $('#pe-b5-arrow') ? $('#pe-b5-arrow').value : '',
        sum_method: $('#pe-b5-sum-method') ? $('#pe-b5-sum-method').value : '',
        sum_benefit: $('#pe-b5-sum-benefit') ? $('#pe-b5-sum-benefit').value : '',
        sum_timing: $('#pe-b5-sum-timing') ? $('#pe-b5-sum-timing').value : ''
      }
    },
    form: {
      form_title: $('#pe-form-title') ? $('#pe-form-title').value : '',
      form_guide_text: $('#pe-form-guide') ? $('#pe-form-guide').value : '',
      questions: questions
    },
    alimtalkVariables: alimtalkVariables,
    photos: Object.assign({}, ST.selfEdit.replacedPhotos)
  };
}

function serializePartnerEditableFieldsForSnapshot(patchObj) {
  const p = patchObj || collectPartnerSelfEditPatch();
  return JSON.stringify({
    landing: p.landing || {},
    form: p.form || {},
    alimtalkVariables: p.alimtalkVariables || {}
  });
}

function hasPartnerFieldEdits() {
  if (ST.selfEdit.editorMounted && typeof ST.selfEdit.initialPatchSnapshot === 'string' && ST.selfEdit.initialPatchSnapshot.length > 0) {
    const currentSnap = serializePartnerEditableFieldsForSnapshot(collectPartnerSelfEditPatch());
    if (currentSnap !== ST.selfEdit.initialPatchSnapshot) return true;
  }
  return !!ST.selfEdit.hasUserEdits;
}

function isPartnerSelfEditDirty() {
  const hasPhotoReplacements = !!(ST.selfEdit.replacedPhotos && Object.keys(ST.selfEdit.replacedPhotos).length > 0);
  const memoVal = ($('#pe-additional-memo') && $('#pe-additional-memo').value || '').trim();
  const hasSeriesEdits = !!ST.selfEdit.hasSeriesSlotEdits;
  const hasPinEdits = !!(typeof PE_PIN_STATE !== 'undefined' && Array.isArray(PE_PIN_STATE.order) && PE_PIN_STATE.order.length > 0);
  if (hasPhotoReplacements || memoVal.length > 0 || hasSeriesEdits || hasPinEdits) return true;
  return hasPartnerFieldEdits();
}

function hasUnsavedPartnerEdits() {
  return isPartnerSelfEditDirty();
}

function syncPartnerSelfEditDirtyState() {
  if (ST.selfEdit.editorMounted && typeof ST.selfEdit.initialPatchSnapshot === 'string' && ST.selfEdit.initialPatchSnapshot.length > 0) {
    const currentSnap = serializePartnerEditableFieldsForSnapshot(collectPartnerSelfEditPatch());
    ST.selfEdit.hasUserEdits = (currentSnap !== ST.selfEdit.initialPatchSnapshot);
  }
  updatePartnerSmartCta();
  return isPartnerSelfEditDirty();
}

function syncPartnerMemoAccordionUi() {
  const acc = $('#pe-memo-accordion');
  const trigger = $('#btn-pe-memo-toggle');
  const body = $('#pe-memo-acc-body');
  const badge = $('#pe-memo-written-badge');
  const memoVal = ($('#pe-additional-memo') && $('#pe-additional-memo').value || '').trim();
  const hasMemo = memoVal.length > 0;
  if (hasMemo) {
    ST.selfEdit.memoAccordionOpen = true;
  }
  const isOpen = !!(ST.selfEdit.memoAccordionOpen || hasMemo);
  if (acc) {
    acc.classList.toggle('is-open', isOpen);
    acc.dataset.open = isOpen ? 'true' : 'false';
  }
  if (trigger) {
    trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }
  if (body) {
    body.hidden = !isOpen;
  }
  if (badge) {
    badge.hidden = !hasMemo;
  }
  return { isOpen, hasMemo };
}

function togglePartnerMemoAccordion(forceOpen) {
  const memoVal = ($('#pe-additional-memo') && $('#pe-additional-memo').value || '').trim();
  const hasMemo = memoVal.length > 0;
  if (typeof forceOpen === 'boolean') {
    ST.selfEdit.memoAccordionOpen = hasMemo ? true : forceOpen;
  } else {
    ST.selfEdit.memoAccordionOpen = hasMemo ? true : !ST.selfEdit.memoAccordionOpen;
  }
  return syncPartnerMemoAccordionUi();
}

function buildSlimPartnerPhotosPatch() {
  const rp = (ST.selfEdit && ST.selfEdit.replacedPhotos) ? ST.selfEdit.replacedPhotos : {};
  const slim = {};
  ['thumb', 'block1', 'block3', 'block4'].forEach(k => {
    const v = rp[k];
    if (typeof v === 'string' && v.trim()) {
      slim[k] = v.trim();
    }
  });
  return slim;
}

function formatPartnerClientDiffLabel(path) {
  const p = String(path || '').trim();
  if (!p) return '';
  if (p === 'photos.thumb') return '썸네일 사진';
  if (p === 'photos.block1') return '1단 사진';
  if (p === 'photos.block3') return '3단 사진';
  if (p === 'photos.block4') return '4단 사진';
  if (p === 'memo.partnerRevisionMemo') return '추가 요청 메모';
  if (p === 'landing.admin_title') return '타이틀';
  if (p === 'landing.description') return '설명문구';
  if (p === 'landing.apply_btn_text') return '신청 버튼명';
  if (p.indexOf('landing.thumb_') === 0) return '썸네일 문구';
  if (p === 'landing.block1.tag') return '1단 배지';
  if (p === 'landing.block1.title') return '1단 제목';
  if (p === 'landing.block1.subtitle') return '1단 부제';
  if (p.indexOf('landing.block1.') === 0) return '1단 문구';
  if (p === 'landing.block2.title') return '2단 제목';
  if (p.indexOf('landing.block2.') === 0) return '2단 문구';
  if (p === 'landing.block3.title') return '3단 제목';
  if (p.indexOf('landing.block3.') === 0) return '3단 문구';
  if (p === 'landing.block4.title') return '4단 제목';
  if (p.indexOf('landing.block4.') === 0) return '4단 소개';
  if (p.indexOf('landing.block5.') === 0) return '5단 안내';
  if (p.indexOf('form.') === 0) return '신청질문';
  if (p.indexOf('alimtalk.tab3') === 0) return '첫 알림톡';
  if (p.indexOf('alimtalk.tab4') === 0) return '며칠뒤 알림톡';
  if (p.indexOf('alimtalk.tab5') === 0) return '날짜지정 알림톡';
  return p;
}

function computePartnerClientDiffSummary(patchOpt, memoOpt) {
  const orig = ST.selfEdit.originalDraft || ST.selfEdit.initialState || ST.selfEdit.campaign || {};
  const memo = (typeof memoOpt === 'string') ? memoOpt.trim() : (($('#pe-additional-memo') && $('#pe-additional-memo').value || '').trim());
  const slimPhotos = buildSlimPartnerPhotosPatch();
  const photoChanges = {};
  Object.keys(slimPhotos).forEach(k => {
    const meta = (ST.selfEdit.photoUploadMeta && ST.selfEdit.photoUploadMeta[k]) || {};
    photoChanges[k] = {
      changed: true,
      partnerUploaded: true,
      isRemoteUrl: /^https?:\/\//i.test(slimPhotos[k]),
      kb: meta.kb || Math.round((slimPhotos[k].length * 0.75) / 1024)
    };
  });
  const patch = patchOpt || ((hasPartnerFieldEdits() || Object.keys(slimPhotos).length > 0) ? collectPartnerSelfEditPatch() : {});
  let diffRes = { changedPaths: [], beforeMap: {}, changedCount: 0 };
  if (PartnerEditHelper && typeof PartnerEditHelper.applyPartnerEditsToCampaignJson === 'function' && typeof PartnerEditHelper.computePartnerCampaignDiff === 'function') {
    try {
      const afterPreview = PartnerEditHelper.applyPartnerEditsToCampaignJson(orig, patch);
      diffRes = PartnerEditHelper.computePartnerCampaignDiff(orig, afterPreview, {
        photoChanges: photoChanges,
        partnerMemo: memo
      });
    } catch (e) {}
  } else {
    const paths = Object.keys(photoChanges).map(k => 'photos.' + k);
    if (memo) paths.push('memo.partnerRevisionMemo');
    diffRes = { changedPaths: paths, beforeMap: {}, changedCount: paths.length };
  }
  const labels = [];
  const seen = {};
  (diffRes.changedPaths || []).forEach(p => {
    const lbl = formatPartnerClientDiffLabel(p);
    if (lbl && !seen[lbl]) {
      seen[lbl] = true;
      labels.push(lbl);
    }
  });
  const summaryText = labels.length <= 4 ? labels.join(', ') : (labels.slice(0, 4).join(', ') + ' 외 ' + (labels.length - 4) + '건');
  return {
    changedPaths: diffRes.changedPaths || [],
    changedFields: diffRes.changedPaths || [],
    changedLabels: labels,
    changedSummary: summaryText,
    photoChanges: photoChanges,
    changedCount: (diffRes.changedPaths || []).length
  };
}

function generatePartnerRequestId(prefix) {
  return String(prefix || 'rev') + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
}

function resolvePartnerSmartCtaState() {
  const policy = ST.selfEdit.policy || (PartnerEditHelper ? PartnerEditHelper.evaluateRevisionPolicy(ST.selfEdit.rowMeta || {}) : {
    isPostSettingRequest: false,
    creditCost: 0,
    freeDraftEditsLimit: 3,
    freeDraftEditsRemaining: 3
  });
  const isPostSetting = !!(policy.isPostSettingRequest);
  const freeRem = (typeof policy.freeDraftEditsRemaining === 'number')
    ? Math.max(0, policy.freeDraftEditsRemaining)
    : (isPostSetting ? 0 : 3);
  const isAdminPreview = !!(ST.selfEdit.adminPreview === true);
  const effectiveQuota = (isAdminPreview && ST.selfEdit.previewQuota) ? ST.selfEdit.previewQuota : ST.quota;
  const isOpUnlimited = !isAdminPreview && isUnlimitedOperatorQuota(effectiveQuota);
  const quotaRem = (isAdminPreview && ST.selfEdit.previewQuota)
    ? Number(effectiveQuota.remaining || 0)
    : ((ST.isAdminBypass || isOpUnlimited) ? 9999 : Number((effectiveQuota && effectiveQuota.remaining) || 0));
  const needsPaidCredit = !isOpUnlimited && (isPostSetting || freeRem <= 0);
  const blockedByQuota = needsPaidCredit && quotaRem <= 0;

  const liveCamp = (ST.selfEdit && ST.selfEdit.campaign) || ST.lastGeneratedCampaign || {};
  const unified = resolvePartnerUnifiedCtaMeta(ST, liveCamp);
  const isProspect = unified.tier === 'prospect';
  const dockOpen = !!(typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.dockOpen);

  return {
    action: dockOpen ? 'dock_open_hidden' : unified.action,
    canonicalAction: unified.action,
    label: unified.label,
    variant: dockOpen ? 'hidden' : (unified.variant || 'primary'),
    disabled: !!unified.disabled,
    hideMainCta: dockOpen,
    tier: unified.tier,
    lifecycle: unified.lifecycle,
    hasFreeSetupRemaining: unified.hasFreeSetupRemaining,
    perPersonCostKrw: unified.perPersonCostKrw,
    unitRatesKrw: unified.unitRatesKrw,
    editCount: unified.editCount,
    isDirty: unified.isDirty,
    isPostSetting,
    freeRem,
    isOpUnlimited,
    isProspect,
    blockedByQuota
  };
}

function updatePartnerSmartCta() {
  const st = resolvePartnerSmartCtaState();
  syncFloatingEditBubble();
  const bar = $('#pe-bottom-action-bar');
  const btn = $('#btn-pe-smart-cta');
  const teaserBtn = $('#btn-open-channel-link-gate');
  if (teaserBtn) {
    teaserBtn.hidden = true;
    teaserBtn.textContent = st.label;
  }
  if (bar) bar.hidden = !!st.hideMainCta;
  if (btn) {
    btn.hidden = !!st.hideMainCta;
    btn.textContent = st.label;
    btn.disabled = !!st.disabled;
    btn.dataset.ctaAction = st.canonicalAction || st.action;
    btn.dataset.memberTier = st.tier || '';
    btn.classList.toggle('is-primary', st.variant === 'primary');
    btn.classList.toggle('is-outline', st.variant === 'outline');
    btn.classList.toggle('is-disabled', st.variant === 'disabled' || !!st.disabled);
  }
  if ($('#ib-summary-roas-host')) {
    refreshPartnerDrawerRoasCard(false);
  }
  return st;
}

function isServerRegisteredCampaignFileId(rawFileId) {
  const fid = String(rawFileId || '').trim();
  if (!fid) return false;
  return !/^(?:local_|teaser_|draft_)/.test(fid);
}

function submitCurrentPreviewAsNewSetupRequest(opts) {
  const o = opts || {};
  const live = buildLivePartnerPreviewCampaign() || (ST.selfEdit && ST.selfEdit.campaign) || ST.lastGeneratedCampaign || {};
  const coreCtx = live.campaign_core_context || (live.meta && live.meta.campaign_core_context) || buildCurrentCampaignCoreContext();
  return finalizeV94ExpertPendingSubmission(live, coreCtx, {
    queueLane: o.queueLane || ''
  });
}

function handlePartnerSmartCtaClick() {
  const st = resolvePartnerSmartCtaState();
  const act = st.canonicalAction || st.action;
  if (act === 'busy') return { ok: false, busy: true };
  if (st.disabled) return { ok: false, disabled: true };

  if (act === 'view_active_status') {
    return openCampaignHub(true);
  }
  if (act === 'submit_revision' || act === 'open_submit_confirm') {
    if (typeof PE_INLINE_STATE !== 'undefined' && PE_INLINE_STATE.dockOpen) applyLiveFieldDock({ silentToast: true });
    return openSubmitConfirmModal();
  }
  if (ST.selfEdit && ST.selfEdit.adminPreview) {
    return openAdminReadOnlyPreviewModal();
  }
  if (act === 'confirm_ready_open' || act === 'request_setting') {
    return handlePartnerRequestSettingClick();
  }
  if (act === 'apply_prospect_free_setup') {
    if (typeof openKakaoChannelLinkGate === 'function' && (!isKakaoChannelLinked() || ST.isUnlinkedTeaserMode || $('#ib-kakao-channel-link-gate'))) {
      return { ok: true, gateOpened: openKakaoChannelLinkGate() };
    }
    return { ok: true, modalOpened: openProspectStartModal() };
  }
  if (act === 'apply_free_tier_setup') {
    if (isServerRegisteredCampaignFileId(ST.selfEdit && ST.selfEdit.fileId) && !(ST.selfEdit && ST.selfEdit.policy && ST.selfEdit.policy.isPostSettingRequest)) {
      return handlePartnerRequestSettingClick();
    }
    if (!isKakaoChannelLinked() && !(ST.user && ST.user.channelLinked) && typeof openKakaoChannelLinkGate === 'function') {
      return { ok: true, gateOpened: openKakaoChannelLinkGate() };
    }
    return submitCurrentPreviewAsNewSetupRequest({ queueLane: 'welcome_daily_slot' });
  }
  if (act === 'apply_free_tier_additional') {
    return {
      ok: true,
      checkoutOpened: openMembershipCheckoutModal({
        source: 'free_additional_setup',
        defaultSku: 'annual_plus_concierge_bundle',
        autoResumeSubmit: true
      })
    };
  }
  if (act === 'apply_paid_priority_setup') {
    if (isServerRegisteredCampaignFileId(ST.selfEdit && ST.selfEdit.fileId) && !(ST.selfEdit && ST.selfEdit.policy && ST.selfEdit.policy.isPostSettingRequest)) {
      return handlePartnerRequestSettingClick();
    }
    if (!isKakaoChannelLinked() && !(ST.user && ST.user.channelLinked) && typeof openKakaoChannelLinkGate === 'function') {
      return { ok: true, gateOpened: openKakaoChannelLinkGate() };
    }
    return submitCurrentPreviewAsNewSetupRequest({ queueLane: 'fast_track' });
  }
  if (act === 'apply_paid_additional_setup') {
    if (isUnlimitedOperatorQuota(ST.quota) || ST.paidOrderId) {
      return submitCurrentPreviewAsNewSetupRequest({ queueLane: 'fast_track' });
    }
    const curV10 = (typeof resolveCurrentV10PlanTier === 'function') ? resolveCurrentV10PlanTier() : 'membership_monthly';
    return {
      ok: true,
      checkoutOpened: openMembershipCheckoutModal({
        source: 'paid_additional_setup',
        defaultSku: curV10 === 'membership_annual' ? 'concierge_single_annual_member' : 'concierge_single_general',
        autoResumeSubmit: true
      })
    };
  }
  return openSubmitConfirmModal();
}

function handleTopCampaignHubClick() {
  if (ST.stage === 'self-edit' && ST.selfEdit && ST.selfEdit.adminPreview) {
    resetPartnerAdminPreviewState();
    return openCampaignHub(true);
  }
  if (ST.stage === 'self-edit' && isPartnerSelfEditDirty()) {
    const modal = $('#pe-paid-confirm-modal');
    if (modal) {
      if ($('#btn-pe-modal-cancel')) $('#btn-pe-modal-cancel').hidden = false;
      $('#pe-modal-title').textContent = '수정 중인 내용이 있습니다';
      $('#pe-modal-desc').textContent = '저장하지 않고 내 캠페인 함으로 돌아가시겠습니까?\n입력한 수정 내용과 요청 메모는 저장되지 않습니다.';
      $('#btn-pe-modal-confirm').textContent = '저장 안 하고 나가기';
      $('#btn-pe-modal-confirm').dataset.mode = 'leave_self_edit';
      modal.hidden = false;
      return { ok: true, confirmLeaveOpened: true };
    }
  }
  return openCampaignHub(true);
}

async function executePartnerRevisionSubmit() {
  if (ST.selfEdit && ST.selfEdit.adminPreview) {
    return openAdminReadOnlyPreviewModal();
  }
  if (ST.selfEdit.submitting) return { ok: false, error: 'ALREADY_SUBMITTING' };
  const proxyUrl = getProxyUrl();
  const slimPhotos = buildSlimPartnerPhotosPatch();
  const hasPhotoReplacements = Object.keys(slimPhotos).length > 0;
  const hasFieldEdits = hasPartnerFieldEdits();
  const rawPatch = (hasFieldEdits || hasPhotoReplacements) ? collectPartnerSelfEditPatch() : {};
  // 중복 Base64 페이로드 제거: 변경된 사진만 경량 1회 전송, 텍스트 미수정 시 photos만 슬림 전송
  const patch = hasFieldEdits
    ? Object.assign({}, rawPatch, { photos: slimPhotos })
    : (hasPhotoReplacements ? { photos: slimPhotos } : {});
  const memo = ($('#pe-additional-memo') && $('#pe-additional-memo').value || '').trim();
  const clientDiff = computePartnerClientDiffSummary(patch, memo);
  const requestId = generatePartnerRequestId('rev');

  ST.selfEdit.submitting = true;
  ST.selfEdit.activeRequestId = requestId;
  updatePartnerSmartCta();
  try {
    const res = await Toss.submitPartnerRevision(proxyUrl, buildPartnerAuthBody({
      fileId: ST.selfEdit.fileId,
      requestId: requestId,
      patch: patch,
      partnerRevisionMemo: memo,
      changedFields: clientDiff.changedFields,
      changedSummary: clientDiff.changedSummary,
      photoChanges: clientDiff.photoChanges
    }), { timeoutMs: PARTNER_SUBMIT_TIMEOUT_MS });
    ST.selfEdit.submitting = false;
    ST.selfEdit.activeRequestId = '';
    if (!res || !res.ok) {
      updatePartnerSmartCta();
      showBotToast((res && res.error) || '수정 제출에 실패했습니다.');
      return res || { ok: false };
    }
    const mergedCampaign = buildLivePartnerPreviewCampaign();
    ST.selfEdit.campaign = JSON.parse(JSON.stringify(mergedCampaign || ST.selfEdit.campaign || {}));
    ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(ST.selfEdit.campaign));
    ST.selfEdit.initialState = JSON.parse(JSON.stringify(ST.selfEdit.campaign));
    ST.selfEdit.hasUserEdits = false;
    ST.selfEdit.replacedPhotos = {};
    ST.selfEdit.photoUploadMeta = {};
    PE_PIN_STATE.edits = {};
    PE_PIN_STATE.order = [];
    PE_PIN_STATE.sectionMemos = { design: '', form: '', series: '', general: '' };
    cancelLiveFieldDock();
    setPartnerInlineEditSkin(false, { skipAutoCommit: true });
    closeSubmitConfirmModal();
    renderPinEditChipTray();
    applyDomPinBadges();
    if (ST.selfEdit.editorMounted) {
      ST.selfEdit.initialPatchSnapshot = serializePartnerEditableFieldsForSnapshot(collectPartnerSelfEditPatch());
    }
    if ($('#pe-additional-memo')) $('#pe-additional-memo').value = '';
    ST.selfEdit.memoAccordionOpen = false;
    syncPartnerMemoAccordionUi();
    if (res.nextRevisionPolicy) {
      ST.selfEdit.policy = res.nextRevisionPolicy;
    }
    if (res.quota) {
      applyServerAuthAndQuotaSync(res);
    }
    updatePartnerSmartCta();
    showBotToast('수정 요청이 접수되었어요. 확인 후 반영해 드릴게요.');
    await openCampaignHub(true);
    return res;
  } catch (err) {
    ST.selfEdit.submitting = false;
    ST.selfEdit.activeRequestId = '';
    updatePartnerSmartCta();
    showBotToast('수정 제출 중 오류가 발생했습니다: ' + (err && err.message ? err.message : err));
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

async function executePartnerRequestSetting() {
  if (ST.selfEdit && ST.selfEdit.adminPreview) {
    return openAdminReadOnlyPreviewModal();
  }
  if (ST.selfEdit.requestingSetting) return { ok: false, error: 'ALREADY_REQUESTING' };
  const proxyUrl = getProxyUrl();
  const memo = ($('#pe-additional-memo') && $('#pe-additional-memo').value || '').trim();
  const requestId = generatePartnerRequestId('set');
  ST.selfEdit.requestingSetting = true;
  updatePartnerSmartCta();
  try {
    const res = await Toss.requestAdminSetting(proxyUrl, buildPartnerAuthBody({
      fileId: ST.selfEdit.fileId,
      requestId: requestId,
      partnerMemo: memo
    }), { timeoutMs: PARTNER_SUBMIT_TIMEOUT_MS });
    ST.selfEdit.requestingSetting = false;
    if (!res || !res.ok) {
      updatePartnerSmartCta();
      showBotToast((res && res.error) || '세팅 요청 처리에 실패했습니다.');
      return res || { ok: false };
    }
    ST.selfEdit.hasUserEdits = false;
    ST.selfEdit.replacedPhotos = {};
    ST.selfEdit.photoUploadMeta = {};
    ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(ST.selfEdit.campaign || {}));
    ST.selfEdit.initialState = JSON.parse(JSON.stringify(ST.selfEdit.campaign || {}));
    if ($('#pe-additional-memo')) $('#pe-additional-memo').value = '';
    ST.selfEdit.memoAccordionOpen = false;
    syncPartnerMemoAccordionUi();
    if (ST.selfEdit.rowMeta) {
      ST.selfEdit.rowMeta.settingConfirmed = true;
      ST.selfEdit.rowMeta.settingStatus = res.settingStatus || '결제·세팅요청';
      ST.selfEdit.rowMeta.settingRequestedAt = res.settingRequestedAt || '';
    }
    if (res.revisionPolicy) {
      ST.selfEdit.policy = res.revisionPolicy;
    }
    if (res.quota) {
      applyServerAuthAndQuotaSync(res);
    }
    updatePartnerSmartCta();
    showBotToast('최종 시안 확정 및 어드민 세팅 요청이 접수되었습니다.');
    await openCampaignHub(true);
    return res;
  } catch (err) {
    ST.selfEdit.requestingSetting = false;
    updatePartnerSmartCta();
    showBotToast('세팅 요청 중 오류가 발생했습니다: ' + (err && err.message ? err.message : err));
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function handlePartnerRequestSettingClick() {
  if (ST.selfEdit && ST.selfEdit.adminPreview) {
    return openAdminReadOnlyPreviewModal();
  }
  const policy = ST.selfEdit.policy || {};
  if (policy.isPostSettingRequest) {
    showBotToast('이미 세팅 요청이 확정된 캠페인입니다.');
    return { ok: false, blocked: 'ALREADY_CONFIRMED' };
  }
  if (hasUnsavedPartnerEdits()) {
    const warnMsg = '수정한 내용이 아직 저장되지 않았습니다. 먼저 [수정 내용 반영 요청]을 제출해 주세요.';
    showBotToast(warnMsg);
    return { ok: false, blocked: 'UNSAVED_EDITS', message: warnMsg };
  }
  const modal = $('#pe-paid-confirm-modal');
  if (modal) {
    if ($('#btn-pe-modal-cancel')) $('#btn-pe-modal-cancel').hidden = false;
    $('#pe-modal-title').textContent = '최종 확정 · 발송 시작 요청';
    $('#pe-modal-desc').textContent =
      '현재 시안으로 최종 확정하고 고마워톡 어드민 발송 세팅을 시작하시겠습니까?\n\n' +
      '• 확정 후 실제 어드민 세팅 및 발송 준비가 시작됩니다.\n' +
      '• 확정 이후 내용을 수정하실 경우 월 이용횟수 1회가 차감됩니다.';
    $('#btn-pe-modal-confirm').textContent = resolvePartnerUnifiedCtaMeta(ST, ST.selfEdit && ST.selfEdit.campaign).label;
    $('#btn-pe-modal-confirm').dataset.mode = 'request_setting';
    modal.hidden = false;
    return { ok: true, modalOpened: true };
  }
  return executePartnerRequestSetting();
}

function handlePartnerRevisionSubmitClick() {
  if (ST.selfEdit && ST.selfEdit.adminPreview) {
    return openAdminReadOnlyPreviewModal();
  }
  const policy = ST.selfEdit.policy || { creditCost: 0 };
  const isOpUnlimited = isUnlimitedOperatorQuota(ST.quota);
  if (policy.isPostSettingRequest && !isPartnerSelfEditDirty()) {
    showBotToast('수정할 내용이나 추가 요청 메모를 입력해 주세요.');
    return { ok: false, blocked: 'NO_CHANGES' };
  }
  const quotaRem = (ST.isAdminBypass || isOpUnlimited) ? 9999 : Number((ST.quota && ST.quota.remaining) || 0);
  if (!isOpUnlimited && policy.creditCost > 0 && quotaRem <= 0) {
    showBotToast('이번 달 이용횟수가 모두 소진되어 제출할 수 없습니다.');
    return { ok: false, quotaExceeded: true };
  }
  if (!isOpUnlimited && policy.creditCost > 0) {
    const modal = $('#pe-paid-confirm-modal');
    const nextRem = ST.isAdminBypass ? 999 : Math.max(0, quotaRem - 1);
    const remDesc = ST.isAdminBypass
      ? '이번 수정 요청 시 당월 이용횟수 1회가 차감됩니다. 진행하시겠습니까?'
      : ('이번 수정 요청 시 당월 이용횟수 1회가 차감됩니다 (잔여 ' + quotaRem + '회 -> ' + nextRem + '회). 진행하시겠습니까?');
    if (modal) {
      if ($('#btn-pe-modal-cancel')) $('#btn-pe-modal-cancel').hidden = false;
      $('#pe-modal-title').textContent = '이용횟수 1회 차감 안내';
      $('#pe-modal-desc').textContent = remDesc;
      $('#btn-pe-modal-confirm').textContent = '1회 차감하고 제출하기';
      $('#btn-pe-modal-confirm').dataset.mode = 'submit_revision';
      modal.hidden = false;
      return { ok: true, modalOpened: true };
    }
  }
  return executePartnerRevisionSubmit();
}


/* ═══════════════ 이벤트 바인딩 ═══════════════ */
$('#btn-kakao-login').onclick = handleKakaoLoginClick;
$('#btn-admin-freepass').onclick = () => bypassAuthForAdmin();
$('#btn-header-back').onclick = () => handleHeaderBackClick(false);
$('#btn-reset').onclick = handleExitButtonClick;
if ($('#btn-loading-cancel')) {
  $('#btn-loading-cancel').onclick = () => cancelActiveAiRequest();
}
// 수술 3: 모바일 채팅 입력창 포커스(키보드 올라옴) 시 우하단 플로팅 💬 버튼 오터치 방지 반투명 축소, 포커스 해제 시 즉시 복귀
document.addEventListener('focusin', e => {
  const el = e && e.target;
  const launcher = $('#flt-launcher');
  if (!launcher || !el) return;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || (tag === 'INPUT' && /^(text|url|tel|search|email|number)$/i.test(el.type || 'text'))) {
    launcher.classList.add('is-typing-dim');
  }
});
document.addEventListener('focusout', () => {
  const launcher = $('#flt-launcher');
  if (!launcher) return;
  setTimeout(() => {
    const active = document.activeElement;
    const tag = active ? String(active.tagName || '').toUpperCase() : '';
    const stillTyping = tag === 'TEXTAREA' || (tag === 'INPUT' && /^(text|url|tel|search|email|number)$/i.test(active.type || 'text'));
    if (!stillTyping) launcher.classList.remove('is-typing-dim');
  }, 60);
});
if ($('#btn-exit-cancel')) $('#btn-exit-cancel').onclick = () => closeExitConfirmModal();
if ($('#btn-exit-confirm')) $('#btn-exit-confirm').onclick = () => {
  closeExitConfirmModal();
  returnToAuthGate();
};
if ($('#exit-confirm-modal')) {
  $('#exit-confirm-modal').addEventListener('click', e => {
    if (e.target === $('#exit-confirm-modal')) closeExitConfirmModal();
  });
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const exitModal = $('#exit-confirm-modal');
    if (exitModal && !exitModal.hidden) { closeExitConfirmModal(); return; }
    const sumSheet = $('#ib-series-summary-sheet');
    if (PE_SIM_STATE.summaryDrawerOpen || (sumSheet && !sumSheet.hidden)) {
      toggleSeriesSummaryDrawer(false);
      return;
    }
    const prospectModal = $('#pe-prospect-start-modal');
    if (prospectModal && !prospectModal.hidden) {
      closeProspectStartModal();
      return;
    }
    const allModal = $('#ib-series-all-modal');
    if (PE_SIM_STATE.allOverviewModalOpen || (allModal && !allModal.hidden)) {
      toggleSeriesAllOverviewModal(false);
      return;
    }
    const slotEd = $('#ib-series-slot-editor');
    if (SE_EDITOR_STATE.open || (slotEd && !slotEd.hidden)) {
      closeSeriesSlotEditor();
      return;
    }
    const topDrawer = $('#pe-top-chrome-drawer');
    if (topDrawer && topDrawer.classList && topDrawer.classList.contains('is-open')) {
      setPeTopChromeDrawerOpen(false);
    }
  }
});
$('#btn-quota-recheck').onclick = async () => {
  if (ST.userToken && getProxyUrl()) {
    $('#quota-blocked-gate').hidden = true;
    $('#auth-gate').hidden = false;
    await verifyUserAndQuotaWithBackend({ userToken: ST.userToken });
  } else {
    $('#quota-blocked-gate').hidden = true;
    $('#auth-gate').hidden = false;
    showAuthMessage('카카오로 다시 로그인하여 최신 등급 및 잔여 횟수를 확인해 주세요.', false);
  }
};
$('#btn-blocked-back-auth').onclick = () => returnToAuthGate();
if ($('#btn-circuit-closed-ok')) $('#btn-circuit-closed-ok').onclick = () => returnToAuthGate();

// 업종 목록에서 고르기 -> V10.5 Step 1 단일 진입
if ($('#btn-to-stage2')) $('#btn-to-stage2').onclick = proceedFromSectorToV105Step1;
if ($('#sub-industry-input')) {
  $('#sub-industry-input').addEventListener('input', () => {
    ST.subIndustry = ($('#sub-industry-input').value || '').trim();
    syncHeaderBadge();
    updateStickyCtaBar();
  });
  $('#sub-industry-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); proceedFromSectorToV105Step1(); }
  });
}

// 우측 하단 3D 입체 챗봇 아이콘 위젯 (자주 묻는 질문 / 맞춤구축 상담 / 화면 오류제보)
$('#flt-fab').onclick = () => openFloatingWidget();
$('#btn-close-flt').onclick = closeFloatingWidget;
$('#flt-sheet-backdrop').addEventListener('click', e => {
  if (e.target === $('#flt-sheet-backdrop')) closeFloatingWidget();
});
if ($('#btn-flt-open-service')) $('#btn-flt-open-service').onclick = () => switchFloatingTab('vip');
if ($('#btn-flt-back-qa')) $('#btn-flt-back-qa').onclick = () => switchFloatingTab('qa');
$$('[data-flt-tab]').forEach(btn => {
  btn.onclick = () => switchFloatingTab(btn.dataset.fltTab);
});
$$('[data-vip-item]').forEach(btn => {
  btn.onclick = () => {
    const on = btn.classList.toggle('selected');
    const mark = btn.querySelector('span:last-child');
    if (mark) mark.textContent = on ? '✓' : '+';
  };
});
if ($('#btn-flt-vip-submit')) $('#btn-flt-vip-submit').onclick = submitVipCustomQuote;
$$('[data-report-reason]').forEach(btn => {
  btn.onclick = () => {
    ST.reportReason = btn.dataset.reportReason || 'ai_mismatch';
    $$('[data-report-reason]').forEach(b => b.classList.toggle('selected', b === btn));
  };
});
$('#btn-flt-report-submit').onclick = submitBlackboxReport;
$$('.qa-faq-chip').forEach(ch => {
  ch.onclick = () => askFeatureQA(ch.textContent);
});
$('#qa-form').addEventListener('submit', e => {
  e.preventDefault();
  const inp = $('#qa-input');
  const v = inp.value.trim();
  if (!v) return;
  inp.value = '';
  askFeatureQA(v);
});

// 관리자 전용 AI 설정 모달
function openAiConfigModal() {
  if (!IS_ADMIN_ENV) return;
  const cfg = Engine.getConfig();
  $('#cfg-key').value = cfg.apiKey || '';
  $('#cfg-model').value = cfg.model || 'gemini-3.8-flash';
  $('#cfg-proxy').value = cfg.proxyUrl || '';
  $('#ai-modal').hidden = false;
}
$('#btn-auth-ai-cfg').onclick = openAiConfigModal;
$('#btn-top-ai-cfg').onclick = openAiConfigModal;
if ($('#btn-op-view-lead')) $('#btn-op-view-lead').onclick = () => setOperatorViewMode('lead');
if ($('#btn-op-view-paid')) $('#btn-op-view-paid').onclick = () => setOperatorViewMode('paid');
$('#cfg-close').onclick = () => { $('#ai-modal').hidden = true; };
$('#cfg-save').onclick = () => {
  Engine.saveConfig({
    apiKey: $('#cfg-key').value.trim(),
    model: $('#cfg-model').value || 'gemini-3.8-flash',
    proxyUrl: $('#cfg-proxy').value.trim()
  });
  $('#ai-modal').hidden = true;
};

// 공식 접이식 푸터 사업자정보 토글
$$('[data-footer-biz-toggle]').forEach(btn => {
  btn.onclick = () => {
    const footer = btn.closest ? btn.closest('.gmt-official-footer') : null;
    const detail = footer ? footer.querySelector('[data-footer-detail]') : $('#gmt-footer-detail');
    if (!detail) return;
    const isNowOpen = detail.hidden;
    detail.hidden = !isNowOpen;
    btn.setAttribute('aria-expanded', isNowOpen ? 'true' : 'false');
    const arrow = btn.querySelector('.gmt-footer-arrow');
    if (arrow) arrow.textContent = isNowOpen ? '⌃' : '⌄';
  };
});

// 로컬(file://, localhost) 또는 ?admin=1 환경에서만 관리자 프리패스 박스 표시
if (IS_ADMIN_ENV) {
  $('#admin-freepass-box').hidden = false;
}

// V4.0 Phase 1: 스마트 이어하기 & 3등급 원클릭 테스트 프리패스 바인딩
if ($('#btn-resume-draft')) $('#btn-resume-draft').onclick = () => resumeInterviewDraft();
if ($('#btn-discard-draft')) $('#btn-discard-draft').onclick = () => {
  clearInterviewDraft();
  showBotToast('이전 초안을 비우고 새로 시작할 준비를 마쳤어요.');
};
if ($('#btn-quick-test-lead')) $('#btn-quick-test-lead').onclick = () => bypassAuthForAdmin('한빛 세무회계', '김파트너', 'lead');
if ($('#btn-quick-test-starter')) $('#btn-quick-test-starter').onclick = () => bypassAuthForAdmin('장희지 수학학원', '장원장', 'starter');
if ($('#btn-quick-test-pro')) $('#btn-quick-test-pro').onclick = () => bypassAuthForAdmin('라온 프리미엄 치과', '이원장', 'pro');

if ($('#btn-brain-to-sectors')) $('#btn-brain-to-sectors').onclick = () => {
  renderStage1Sectors();
  goStage(1);
};

// V4.6 무료 6회 소진 차단 화면 [확인] 버튼 바인딩
if ($('#btn-daily-free-closed-ok')) $('#btn-daily-free-closed-ok').onclick = () => returnToAuthGate();
// V6.0.1 전화번호 미등록 계정 차단 화면 [다른 카카오 계정으로 로그인] / [처음 화면으로] 바인딩
if ($('#btn-kakao-switch-account')) $('#btn-kakao-switch-account').onclick = () => handleKakaoAccountSwitchClick();
if ($('#btn-phone-required-back')) $('#btn-phone-required-back').onclick = () => returnToAuthGate();


// V6.7 환영 컨시어지 & 계정 전환 이벤트 바인딩
if ($('#btn-wc-new-campaign')) $('#btn-wc-new-campaign').onclick = () => startNewCampaignFromHub();
if ($('#btn-wc-manage-hub')) $('#btn-wc-manage-hub').onclick = () => openCampaignHub(false);
if ($('#btn-wc-resume-draft')) $('#btn-wc-resume-draft').onclick = () => {
  const fid = ($('#btn-wc-resume-draft').dataset && $('#btn-wc-resume-draft').dataset.fileId) || '';
  if (fid) openPartnerSelfEditorByFileId(fid, { entrySource: 'welcome' });
};
if ($('#btn-wc-switch-account')) $('#btn-wc-switch-account').onclick = () => switchPartnerAccount();
if ($('#btn-hub-back-welcome')) $('#btn-hub-back-welcome').onclick = () => openWelcomeConciergeStage();
if ($('#btn-hub-switch-account')) $('#btn-hub-switch-account').onclick = () => switchPartnerAccount();

// V6.5 이벤트 바인딩 (아코디언 허브 + 1줄 원바 드롭다운/토글 스위치 + 접이식 메모 + 하단 단일 스마트 CTA)
if ($('#btn-top-campaign-hub')) $('#btn-top-campaign-hub').onclick = () => handleTopCampaignHubClick();
if ($('#btn-blocked-open-hub')) $('#btn-blocked-open-hub').onclick = () => openCampaignHub(true);
if ($('#btn-hub-new-campaign')) $('#btn-hub-new-campaign').onclick = () => startNewCampaignFromHub();
if ($('#btn-hub-toggle-past')) $('#btn-hub-toggle-past').onclick = () => toggleHubPastCampaigns();

function handleHubListContainerClick(e) {
  const manageVisualBtn = e.target && e.target.closest && e.target.closest('[data-hub-manage-visuals]');
  if (manageVisualBtn) {
    if (typeof openVisualAssetUploaderModal === 'function') {
      openVisualAssetUploaderModal({ fileId: manageVisualBtn.dataset.hubManageVisuals, source: 'hub' });
    }
    return;
  }
  const resumeBpBtn = e.target && e.target.closest && e.target.closest('[data-hub-resume-blueprint]');
  if (resumeBpBtn) {
    if (typeof resumeBlueprintFromHubDraft === 'function') {
      resumeBlueprintFromHubDraft(resumeBpBtn.dataset.hubResumeBlueprint);
    }
    return;
  }
  const editBtn = e.target && e.target.closest && e.target.closest('[data-hub-edit]');
  if (editBtn) {
    openPartnerSelfEditorByFileId(editBtn.dataset.hubEdit, { entrySource: 'hub' });
    return;
  }
  const cloneBtn = e.target && e.target.closest && e.target.closest('[data-hub-clone]');
  if (cloneBtn) {
    const targetId = cloneBtn.dataset.hubClone;
    openHubCloneConfirmModal(targetId);
    return;
  }
  const toggleBtn = e.target && e.target.closest && e.target.closest('[data-hub-toggle]');
  if (toggleBtn) {
    toggleHubRowAccordion(toggleBtn.dataset.hubToggle);
  }
}
if ($('#hub-card-list')) $('#hub-card-list').addEventListener('click', handleHubListContainerClick);
if ($('#hub-past-list')) $('#hub-past-list').addEventListener('click', handleHubListContainerClick);
if ($('#pe-tab-select')) {
  $('#pe-tab-select').addEventListener('change', e => {
    closePartnerTeamActorBarIfOpen();
    setPeTopChromeDrawerOpen(false);
    goPartnerSimStep(e && e.target ? e.target.value : 'step1_inflow');
  });
}
if ($('#btn-pe-floating-menu-pill')) {
  $('#btn-pe-floating-menu-pill').onclick = () => togglePeTopChromeDrawer();
}
if ($('#pe-top-chrome-backdrop')) {
  $('#pe-top-chrome-backdrop').onclick = () => setPeTopChromeDrawerOpen(false);
}
if ($('#btn-pe-drawer-close')) {
  $('#btn-pe-drawer-close').onclick = () => setPeTopChromeDrawerOpen(false);
}
if ($('#btn-pe-drawer-all-overview')) {
  $('#btn-pe-drawer-all-overview').onclick = () => {
    setPeTopChromeDrawerOpen(false);
    toggleSeriesAllOverviewModal(true);
  };
}
if ($('#btn-pe-drawer-back')) {
  $('#btn-pe-drawer-back').onclick = () => {
    setPeTopChromeDrawerOpen(false);
    const backBtn = $('#btn-header-back');
    if (backBtn && typeof backBtn.click === 'function') backBtn.click();
    else handleTopCampaignHubClick();
  };
}
if ($('#pe-flow-arrow-stepper')) {
  $('#pe-flow-arrow-stepper').addEventListener('click', e => {
    const btn = e && e.target && e.target.closest && e.target.closest('[data-pe-flow-step], [data-pe-drawer-step]');
    if (!btn) return;
    setPeTopChromeDrawerOpen(false);
    goPartnerSimStep(btn.dataset.peFlowStep || btn.dataset.peDrawerStep || 'step1_inflow');
  });
}
if ($('#pe-inflow-flow-bar')) {
  $('#pe-inflow-flow-bar').addEventListener('click', e => {
    const btn = e && e.target && e.target.closest && e.target.closest('[data-pe-flow-step]');
    if (!btn) return;
    goPartnerSimStep(btn.dataset.peFlowStep || 'step1_inflow');
  });
}
if ($('#pe-phone-scroll-viewport')) {
  $('#pe-phone-scroll-viewport').addEventListener('scroll', () => {
    handlePhoneViewportSmartHeaderScroll();
  }, { passive: true });
}
if ($('#btn-pe-auto-apply-undo')) {
  $('#btn-pe-auto-apply-undo').onclick = e => {
    if (e && e.stopPropagation) e.stopPropagation();
    undoLastAutoApply();
  };
}
if ($('#pe-unified-phone-frame')) {
  $('#pe-unified-phone-frame').addEventListener('pointerdown', e => {
    const t = e && e.target;
    if (!PE_INLINE_STATE.dockOpen || !t || !t.closest) return;
    if (t.closest('#pe-live-field-dock') || t.closest('#pe-auto-apply-snackbar')) return;
    if (t.closest('[data-pe-key], [data-pe-memo-tap], [data-pe-design-req]')) {
      PE_INLINE_STATE.switchingTargetUntil = Date.now() + 450;
      clearVisualViewportRealignTimers();
    }
  }, true);
  $('#pe-unified-phone-frame').addEventListener('click', e => {
    const t = e && e.target;
    if (!PE_INLINE_STATE.dockOpen || !t || !t.closest) return;
    if (t.closest('#pe-live-field-dock') || t.closest('#pe-auto-apply-snackbar')) return;
    if (t.closest('[data-pe-key], [data-pe-memo-tap], [data-pe-design-req], [data-pe-photo-slot], .pe-photo-swap-btn, .pe-inline-badge-add, #btn-pe-floating-edit-bubble, #btn-pe-floating-menu-pill, #pe-inflow-flow-bar')) return;
    finishLiveFieldDockOnOutsideExit();
  });
}
if ($('#btn-pe-sim-reset')) {
  $('#btn-pe-sim-reset').onclick = () => {
    setPeTopChromeDrawerOpen(false);
    resetPartnerSimulator();
  };
}
/* V8.8/V8.9 visualViewport 실시간 높이·오프셋 동기화 (blur 시 이전 타겟으로 스크롤 되돌아감 차단) */
if (typeof window !== 'undefined') {
  if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
    window.visualViewport.addEventListener('resize', () => {
      if (ST.stage === 'self-edit') syncSelfEditVisualViewport({ realign: true });
    });
    window.visualViewport.addEventListener('scroll', () => {
      if (ST.stage === 'self-edit') syncSelfEditVisualViewport({ realign: true });
    });
  }
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('resize', () => {
      if (ST.stage === 'self-edit') syncSelfEditVisualViewport({ realign: true });
    });
  }
}
['#pe-dock-input-single', '#pe-dock-input-multi'].forEach(sel => {
  const el = $(sel);
  if (el && typeof el.addEventListener === 'function') {
    el.addEventListener('focus', () => scheduleVisualViewportRealign());
    el.addEventListener('blur', () => {
      clearVisualViewportRealignTimers();
      syncSelfEditVisualViewport({ realign: false });
    });
  }
});
if ($('#pe-virtual-link-bar')) {
  $('#pe-virtual-link-bar').onclick = () => {
    if (PE_INLINE_STATE.active) return;
    goPartnerSimStep('step2_landing');
  };
}
if ($('#pe-inflow-channel-chips')) {
  $('#pe-inflow-channel-chips').addEventListener('click', e => {
    const chip = e && e.target && e.target.closest && e.target.closest('[data-inflow-channel]');
    if (!chip) return;
    PE_SIM_STATE.inflowChannel = chip.dataset.inflowChannel || 'kakao';
    renderPartnerStepInflow(buildLivePartnerPreviewCampaign());
  });
}
if ($('#btn-pe-floating-edit-bubble')) {
  $('#btn-pe-floating-edit-bubble').onclick = () => togglePartnerInlineEditSkin();
}
if ($('#btn-pe-form-cancel')) {
  $('#btn-pe-form-cancel').onclick = () => { if (!PE_INLINE_STATE.enabled) goPartnerSimStep('step2_landing'); };
}
if ($('#btn-pe-form-submit')) {
  $('#btn-pe-form-submit').onclick = () => { if (!PE_INLINE_STATE.enabled) openApplyConfirmPopup({ directOneSec: false }); };
}
if ($('#btn-pe-kakao-login-close')) $('#btn-pe-kakao-login-close').onclick = () => closeDemoKakaoLoginSheet();
if ($('#pe-kakao-login-sheet')) {
  $('#pe-kakao-login-sheet').addEventListener('click', e => {
    if (e && e.target === $('#pe-kakao-login-sheet')) closeDemoKakaoLoginSheet();
  });
}
if ($('#btn-pe-kakao-login-continue')) $('#btn-pe-kakao-login-continue').onclick = () => continueDemoKakaoLogin();
if ($('#btn-pe-apply-confirm-cancel')) $('#btn-pe-apply-confirm-cancel').onclick = () => closeApplyConfirmPopup();
if ($('#btn-pe-apply-confirm-x')) $('#btn-pe-apply-confirm-x').onclick = () => closeApplyConfirmPopup();
if ($('#btn-pe-apply-confirm-ok')) $('#btn-pe-apply-confirm-ok').onclick = () => confirmDemoApplyAndStartSeries();

/* V8.4 하단 1칸 실시간 도킹 입력바(#pe-live-field-dock) 이벤트 바인딩 */
if ($('#btn-pe-dock-cancel')) $('#btn-pe-dock-cancel').onclick = () => cancelLiveFieldDock();
if ($('#btn-pe-dock-apply')) $('#btn-pe-dock-apply').onclick = () => applyLiveFieldDock();
if ($('#btn-pe-dock-delete')) $('#btn-pe-dock-delete').onclick = () => deleteActiveBlock4Badge();
if ($('#pe-live-field-dock')) {
  const dockEl = $('#pe-live-field-dock');
  dockEl.addEventListener('keydown', e => {
    const t = e && e.target;
    if (!t) return;
    if (e.key === 'Escape') {
      if (e.preventDefault) e.preventDefault();
      cancelLiveFieldDock();
      return;
    }
    if (t.id === 'pe-dock-input-single' && e.key === 'Enter') {
      if (e.preventDefault) e.preventDefault();
      applyLiveFieldDock();
      return;
    }
    if (t.tagName !== 'TEXTAREA' || !t.classList || !t.classList.contains('pe-textarea')) return;
    if (e.key !== 'Backspace' && e.key !== 'Delete') return;
    const start = typeof t.selectionStart === 'number' ? t.selectionStart : -1;
    const end = typeof t.selectionEnd === 'number' ? t.selectionEnd : -1;
    if (start < 0 || end < 0) return;
    const val = t.value || '';
    let delStart = start, delEnd = end;
    if (start === end) {
      if (e.key === 'Backspace') { if (start === 0) return; delStart = start - 1; delEnd = start; }
      else { if (start >= val.length) return; delStart = start; delEnd = start + 1; }
    }
    const deletedChunk = val.slice(delStart, delEnd);
    if (!deletedChunk || !/^[\r\n]+$/.test(deletedChunk)) return;
    const beforeChar = delStart > 0 ? val.charAt(delStart - 1) : '';
    const afterChar = delEnd < val.length ? val.charAt(delEnd) : '';
    if (PE_JOIN_CHAR_RE.test(beforeChar) && PE_JOIN_CHAR_RE.test(afterChar)) {
      if (e.preventDefault) e.preventDefault();
      const nextVal = val.slice(0, delStart) + ' ' + val.slice(delEnd);
      t.value = nextVal;
      t._pePrevValue = nextVal;
      try { if (typeof t.setSelectionRange === 'function') t.setSelectionRange(delStart + 1, delStart + 1); } catch (err) {}
      handleLiveFieldDockInput(nextVal);
    }
  });
  dockEl.addEventListener('beforeinput', e => {
    const t = e && e.target;
    if (t && t.tagName === 'TEXTAREA' && t.classList && t.classList.contains('pe-textarea')) {
      t._pePrevValue = t.value;
    }
  });
  dockEl.addEventListener('input', e => {
    const t = e && e.target;
    if (!t) return;
    if (t.tagName === 'TEXTAREA' && t.classList && t.classList.contains('pe-textarea')) {
      if (typeof t._pePrevValue === 'string') {
        const res = fixJoinedCharsAfterNewlineDelete(t._pePrevValue, t.value, t.selectionStart);
        if (res.fixed) {
          t.value = res.value;
          try { if (typeof t.setSelectionRange === 'function') t.setSelectionRange(res.caret, res.caret); } catch (err) {}
        }
      }
      t._pePrevValue = t.value;
    }
    handleLiveFieldDockInput(t.value);
  });
}

/* V8.2 과제 1: 작업 이력 바(#pe-team-actor-bar) 바깥 클릭·터치·창 블러 시 자동 닫힘 */
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  const handleActorBarOutsideInteract = e => {
    if (!PE_SIM_STATE || !PE_SIM_STATE.actorExpanded) return;
    const bar = $('#pe-team-actor-bar');
    if (!bar || bar.hidden) return;
    const tgt = e && e.target;
    if (tgt && typeof bar.contains === 'function' && bar.contains(tgt)) return;
    closePartnerTeamActorBarIfOpen();
  };
  document.addEventListener('pointerdown', handleActorBarOutsideInteract, true);
  document.addEventListener('click', handleActorBarOutsideInteract, true);
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('blur', () => {
    closePartnerTeamActorBarIfOpen();
    teardownAllRoasControllers({ onlyDragging: true, settleHud: true });
  });
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      teardownAllRoasControllers({ onlyDragging: true, settleHud: true });
    }
  });
}

if ($('#pe-edit-chip-tray')) {
  $('#pe-edit-chip-tray').addEventListener('click', e => {
    const t = e && e.target;
    if (!t || !t.closest) return;
    const undoBtn = t.closest('[data-pin-chip-undo]');
    if (undoBtn) { undoPinEdit(undoBtn.dataset.pinChipUndo); return; }
    const jumpBtn = t.closest('[data-pin-chip-jump]');
    if (jumpBtn) {
      const key = jumpBtn.dataset.pinChipJump;
      if (key.indexOf('memo.') === 0) {
        openLiveFieldDock(key, { kind: 'memo', label: getHumanLabelForEditKey(key) });
        return;
      }
      const targetStep = resolveStepForPinTarget(key);
      if (targetStep === 'step4_series') {
        PE_SIM_STATE.seriesStage = resolveSeriesTabForTarget(key);
      }
      goPartnerSimStep(targetStep, { keepSeriesState: true });
      setPartnerInlineEditSkin(true);
      if (key.indexOf('photos.') === 0) {
        triggerPartnerDirectPhotoPick(key.slice(7));
        return;
      }
      if (key === 'landing.block4.profile_badges') {
        const arr = getCurrentBlock4BadgesArray();
        if (arr.length > 0) {
          openLiveFieldDock('landing.block4.profile_badges.0', { kind: 'badge', label: '4단 배지 1' });
        } else {
          openLiveFieldDock('landing.block4.profile_badges.__new__', { kind: 'badge_add', label: '4단 새 배지 추가' });
        }
        return;
      }
      openLiveFieldDock(key, { label: getHumanLabelForEditKey(key) });
      return;
    }
    if (t.closest('#btn-pe-chip-add-memo')) {
      openLiveFieldDock('memo.general', { kind: 'memo', label: '기타 요청 메모' });
    }
  });
}
if ($('#btn-pe-confirm-cancel')) $('#btn-pe-confirm-cancel').onclick = () => closeSubmitConfirmModal();
if ($('#btn-pe-confirm-submit')) {
  $('#btn-pe-confirm-submit').onclick = () => {
    if ($('#pe-confirm-memo-input') && $('#pe-additional-memo')) {
      $('#pe-additional-memo').value = $('#pe-confirm-memo-input').value.trim();
    }
    closeSubmitConfirmModal();
    executePartnerRevisionSubmit();
  };
}
if ($('#btn-pe-prospect-cancel')) {
  $('#btn-pe-prospect-cancel').onpointerdown = () => {
    const h = $('#pe-prospect-roas-host');
    if (h) h._roasClosing = true;
  };
  $('#btn-pe-prospect-cancel').onclick = () => closeProspectStartModal();
}
if ($('#pe-prospect-start-modal')) {
  $('#pe-prospect-start-modal').addEventListener('click', e => {
    if (e && e.target === $('#pe-prospect-start-modal')) closeProspectStartModal();
  });
}
if ($('#btn-pe-memo-toggle')) {
  $('#btn-pe-memo-toggle').onclick = () => togglePartnerMemoAccordion();
}
if ($('#pe-additional-memo')) {
  const onMemoInput = () => {
    syncPartnerMemoAccordionUi();
    updatePartnerSmartCta();
  };
  $('#pe-additional-memo').addEventListener('input', onMemoInput);
  $('#pe-additional-memo').addEventListener('change', onMemoInput);
}
/* V7.6: 파트너 편집기에서 줄바꿈(\n) 삭제 시 앞뒤 한글·영문·숫자 붙여쓰기 자동 공백 1칸 보정 */
const PE_JOIN_CHAR_RE = /[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9]/;
function fixJoinedCharsAfterNewlineDelete(prevVal, nextVal, caretPosOpt) {
  const prev = String(prevVal === undefined || prevVal === null ? '' : prevVal);
  const next = String(nextVal === undefined || nextVal === null ? '' : nextVal);
  const fallbackCaret = (typeof caretPosOpt === 'number' && caretPosOpt >= 0) ? caretPosOpt : next.length;
  if (!prev || prev === next || next.length >= prev.length) {
    return { fixed: false, value: next, caret: fallbackCaret };
  }
  let p = 0;
  const maxPrefix = Math.min(prev.length, next.length);
  while (p < maxPrefix && prev.charAt(p) === next.charAt(p)) p++;
  let s = 0;
  const maxSuffix = Math.min(prev.length - p, next.length - p);
  while (s < maxSuffix && prev.charAt(prev.length - 1 - s) === next.charAt(next.length - 1 - s)) s++;
  const deletedChunk = prev.slice(p, prev.length - s);
  const insertedChunk = next.slice(p, next.length - s);
  if (insertedChunk === '' && deletedChunk.length > 0 && /^[\r\n]+$/.test(deletedChunk)) {
    const beforeChar = p > 0 ? prev.charAt(p - 1) : '';
    const afterIdx = prev.length - s;
    const afterChar = afterIdx < prev.length ? prev.charAt(afterIdx) : '';
    if (PE_JOIN_CHAR_RE.test(beforeChar) && PE_JOIN_CHAR_RE.test(afterChar)) {
      const fixedVal = next.slice(0, p) + ' ' + next.slice(p);
      return { fixed: true, value: fixedVal, caret: p + 1 };
    }
  }
  return { fixed: false, value: next, caret: fallbackCaret };
}

if ($('#pe-editor-body')) {
  const handlePartnerTextareaNewlineKeydown = e => {
    const t = e && e.target;
    if (!t || t.tagName !== 'TEXTAREA' || !t.classList || !t.classList.contains('pe-textarea')) return;
    if (e.key !== 'Backspace' && e.key !== 'Delete') return;
    const start = typeof t.selectionStart === 'number' ? t.selectionStart : -1;
    const end = typeof t.selectionEnd === 'number' ? t.selectionEnd : -1;
    if (start < 0 || end < 0) return;
    const val = t.value || '';
    let delStart = start, delEnd = end;
    if (start === end) {
      if (e.key === 'Backspace') {
        if (start === 0) return;
        delStart = start - 1;
        delEnd = start;
      } else {
        if (start >= val.length) return;
        delStart = start;
        delEnd = start + 1;
      }
    }
    const deletedChunk = val.slice(delStart, delEnd);
    if (!deletedChunk || !/^[\r\n]+$/.test(deletedChunk)) return;
    const beforeChar = delStart > 0 ? val.charAt(delStart - 1) : '';
    const afterChar = delEnd < val.length ? val.charAt(delEnd) : '';
    if (PE_JOIN_CHAR_RE.test(beforeChar) && PE_JOIN_CHAR_RE.test(afterChar)) {
      if (e.preventDefault) e.preventDefault();
      const nextVal = val.slice(0, delStart) + ' ' + val.slice(delEnd);
      t.value = nextVal;
      t._pePrevValue = nextVal;
      const nextCaret = delStart + 1;
      try { if (typeof t.setSelectionRange === 'function') t.setSelectionRange(nextCaret, nextCaret); } catch (err) {}
      if (typeof Event === 'function' && typeof t.dispatchEvent === 'function') {
        t.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  };
  $('#pe-editor-body').addEventListener('keydown', handlePartnerTextareaNewlineKeydown);
  $('#pe-editor-body').addEventListener('beforeinput', e => {
    const t = e && e.target;
    if (t && t.tagName === 'TEXTAREA' && t.classList && t.classList.contains('pe-textarea')) {
      t._pePrevValue = t.value;
    }
  });
  const onPartnerEditorFieldEvent = e => {
    const t = e && e.target;
    if (!t) return;
    if (e.type === 'input' && t.tagName === 'TEXTAREA' && t.classList && t.classList.contains('pe-textarea')) {
      if (typeof t._pePrevValue === 'string') {
        const res = fixJoinedCharsAfterNewlineDelete(t._pePrevValue, t.value, t.selectionStart);
        if (res.fixed) {
          t.value = res.value;
          try { if (typeof t.setSelectionRange === 'function') t.setSelectionRange(res.caret, res.caret); } catch (err) {}
        }
      }
      t._pePrevValue = t.value;
    }
    if (t.id === 'pe-additional-memo') {
      syncPartnerMemoAccordionUi();
      updatePartnerSmartCta();
      return;
    }
    if (t.id === 'pe-tab-select') return;
    if (t.closest && t.closest('.pe-edit-pane')) {
      syncPartnerSelfEditDirtyState();
    }
  };
  $('#pe-editor-body').addEventListener('input', onPartnerEditorFieldEvent);
  $('#pe-editor-body').addEventListener('change', onPartnerEditorFieldEvent);
  const trackActiveEditAnchor = e => {
    const t = e && e.target;
    if (t && t.tagName === 'TEXTAREA' && t.classList && t.classList.contains('pe-textarea')) {
      t._pePrevValue = t.value;
    }
    const anchorHost = t && t.closest && t.closest('[data-pe-edit-anchor]');
    if (anchorHost) {
      ST.selfEdit.lastActiveEditAnchor = anchorHost.getAttribute('data-pe-edit-anchor') || '';
    }
  };
  $('#pe-editor-body').addEventListener('focusin', trackActiveEditAnchor);
  $('#pe-editor-body').addEventListener('click', trackActiveEditAnchor);
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('message', handlePartnerPreviewIframeMessage);
}
if ($('#pe-sec-landing')) {
  $('#pe-sec-landing').addEventListener('click', e => {
    const pBtn = e.target && e.target.closest && e.target.closest('[data-pe-photo-pick]');
    if (pBtn) {
      if (ST.selfEdit && ST.selfEdit.adminPreview) {
        openAdminReadOnlyPreviewModal();
        return;
      }
      ST.selfEdit.pendingPhotoKey = pBtn.dataset.pePhotoPick;
      if ($('#pe-photo-file-input')) $('#pe-photo-file-input').click();
    }
  });
}
if ($('#pe-photo-file-input')) {
  $('#pe-photo-file-input').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (ST.selfEdit && ST.selfEdit.adminPreview) {
      openAdminReadOnlyPreviewModal();
      return;
    }
    if (!f || !ST.selfEdit.pendingPhotoKey) return;
    try {
      const slotKey = ST.selfEdit.pendingPhotoKey;
      const res = await compressImageOnCanvas(f, 1280, 0.82, false);
      ST.selfEdit.replacedPhotos[slotKey] = res.dataUrl;
      if (!ST.selfEdit.photoUploadMeta || typeof ST.selfEdit.photoUploadMeta !== 'object') {
        ST.selfEdit.photoUploadMeta = {};
      }
      ST.selfEdit.photoUploadMeta[slotKey] = {
        changed: true,
        partnerUploaded: true,
        kb: res.kb || 0,
        zoom: 100,
        scale: 1,
        pos_x: 50,
        pos_y: 50
      };
      ST.selfEdit.lastReplacedPhotoAnchor = normalizePartnerPhotoAnchorKey(slotKey);
      renderPartnerSelfEditPhotos();
      recordPinEditChange('photos.' + slotKey, res.dataUrl, {
        kind: 'photo',
        label: getHumanLabelForEditKey('photos.' + slotKey) || '사진'
      });
      showBotToast('📷 사진을 바로 교체했어요 (' + res.kb + 'KB 자동 최적화)');
    } catch (err) {
      showBotToast('사진 처리 중 오류가 발생했어요: ' + (err && err.message ? err.message : err));
    }
  });
}
if ($('#pe-prospect-cta-wrap')) {
  $('#pe-prospect-cta-wrap').addEventListener('click', e => {
    const pBtn = e && e.target && e.target.closest && e.target.closest('[data-prospect-plan]');
    if (pBtn) {
      selectPartnerProspectPlan(pBtn.dataset.prospectPlan);
      return;
    }
  });
}
if ($('#btn-pe-prospect-start')) {
  $('#btn-pe-prospect-start').onclick = () => executePartnerProspectConfirm();
}
if ($('#btn-pe-smart-cta')) $('#btn-pe-smart-cta').onclick = () => handlePartnerSmartCtaClick();
if ($('#btn-open-channel-link-gate')) $('#btn-open-channel-link-gate').onclick = () => openKakaoChannelLinkGate();
if ($('#btn-ib-chgate-close')) $('#btn-ib-chgate-close').onclick = () => closeKakaoChannelLinkGate();
if ($('#btn-copy-gmt-admin-email')) $('#btn-copy-gmt-admin-email').onclick = () => copyGmtAdminEmail();
if ($('#btn-submit-linked-expert-request')) $('#btn-submit-linked-expert-request').onclick = () => submitLinkedExpertRequest();
if ($('#btn-fasttrack-upgrade-now')) {
  $('#btn-fasttrack-upgrade-now').onclick = () => openMembershipCheckoutModal({ source: 'daily_slot_closed', defaultSku: 'membership_annual', autoResumeSubmit: true });
}
if ($('#btn-save-nextday-waitlist')) {
  $('#btn-save-nextday-waitlist').onclick = () => saveNextDayWaitlistSlot();
}
if ($('#btn-ib-checkout-close')) $('#btn-ib-checkout-close').onclick = () => closeMembershipCheckoutModal();
if ($('#ib-membership-checkout-modal')) {
  $('#ib-membership-checkout-modal').addEventListener('click', e => {
    if (e && e.target === $('#ib-membership-checkout-modal')) closeMembershipCheckoutModal();
  });
}
if ($('#btn-checkout-proceed')) {
  $('#btn-checkout-proceed').onclick = () => executeMembershipCheckoutProceed();
}
if ($('#hub-v10-tier-pill')) {
  $('#hub-v10-tier-pill').onclick = () => openMembershipCheckoutModal({ source: 'hub_tier_pill', defaultSku: 'membership_annual' });
}
if ($('#ib-kakao-channel-link-gate')) {
  $('#ib-kakao-channel-link-gate').addEventListener('click', e => {
    if (e && e.target === $('#ib-kakao-channel-link-gate')) closeKakaoChannelLinkGate();
  });
}
if ($('#btn-pe-gmt-info-toggle')) {
  $('#btn-pe-gmt-info-toggle').onclick = () => setPartnerGmtInfoDrawer(!(ST.selfEdit && ST.selfEdit.gmtInfoOpen));
}
if ($('#btn-pe-gmt-drawer-close')) $('#btn-pe-gmt-drawer-close').onclick = () => setPartnerGmtInfoDrawer(false);
if ($('#btn-pe-gmt-cta-preview')) {
  $('#btn-pe-gmt-cta-preview').onclick = e => {
    if (e && e.preventDefault) e.preventDefault();
    if (PE_INLINE_STATE.enabled) {
      openLiveFieldDock('landing.apply_btn_text', { label: '신청 버튼명', kind: 'text' });
      return;
    }
    openDemoKakaoLoginSheet();
  };
}
if ($('#btn-pe-kakao-goto-tab2')) {
  $('#btn-pe-kakao-goto-tab2').onclick = () => {
    closePartnerKakaoPreviewModal();
    switchPartnerEditTab('tab2');
    setPartnerEditViewMode('preview', { skipScrollSync: true });
    setPartnerScrollTopInstant(getPartnerScrollContainer(), 0);
  };
}
if ($('#btn-pe-kakao-modal-close')) {
  $('#btn-pe-kakao-modal-close').onclick = () => closePartnerKakaoPreviewModal();
}
if ($('#pe-kakao-preview-modal')) {
  $('#pe-kakao-preview-modal').addEventListener('click', e => {
    if (e && e.target === $('#pe-kakao-preview-modal')) closePartnerKakaoPreviewModal();
  });
}
if ($('#pe-editor-body')) {
  $('#pe-editor-body').addEventListener('click', e => {
    const jumpBtn = e && e.target && e.target.closest && e.target.closest('[data-pe-jump-edit-tab]');
    if (!jumpBtn) return;
    if (e.preventDefault) e.preventDefault();
    const targetTab = normalizePartnerEditTabKey(jumpBtn.getAttribute('data-pe-jump-edit-tab') || ST.selfEdit.activeTab);
    const alimIdx = jumpBtn.getAttribute('data-pe-jump-alim-idx');
    ST.selfEdit.activeTab = targetTab;
    const tabSelect = $('#pe-tab-select');
    if (tabSelect && PE_TAB_SELECT_VALUE_MAP[targetTab]) tabSelect.value = PE_TAB_SELECT_VALUE_MAP[targetTab];
    setPartnerEditViewMode('edit', { skipScrollSync: true });
    if (alimIdx !== null && alimIdx !== '') {
      applyPartnerModeScrollAnchor(targetTab, 'edit', { tab: targetTab, fromMode: 'preview', anchorKey: 'alim_' + alimIdx, withinRatio: 0 });
    } else {
      setPartnerScrollTopInstant(getPartnerScrollContainer(), 0);
    }
  });
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('scroll', () => {
    syncPartnerGmtPreviewBarPosition();
    handlePartnerPreviewScrollChrome();
  }, { passive: true });
  window.addEventListener('resize', () => syncPartnerGmtPreviewBarPosition());
}
if ($('#stage-viewport') && typeof $('#stage-viewport').addEventListener === 'function') {
  $('#stage-viewport').addEventListener('scroll', () => {
    syncPartnerGmtPreviewBarPosition();
    handlePartnerPreviewScrollChrome();
  }, { passive: true });
}
if ($('#pe-gmt-info-drawer')) {
  $('#pe-gmt-info-drawer').addEventListener('click', e => {
    const m = e.target && e.target.closest && e.target.closest('[data-pe-gmt-menu]');
    if (m) showBotToast('고객 화면에 표시되는 기본 메뉴 미리보기입니다.');
  });
}
if ($('#pe-editor-body')) {
  $('#pe-editor-body').addEventListener('input', () => syncPartnerGmtPreviewBar());
}
if ($('#btn-pe-modal-cancel')) $('#btn-pe-modal-cancel').onclick = () => { if ($('#pe-paid-confirm-modal')) $('#pe-paid-confirm-modal').hidden = true; };
if ($('#btn-pe-modal-confirm')) {
  $('#btn-pe-modal-confirm').onclick = () => {
    const btn = $('#btn-pe-modal-confirm');
    const mode = btn ? btn.dataset.mode : '';
    const cloneId = btn ? btn.dataset.cloneId : '';
    if ($('#pe-paid-confirm-modal')) $('#pe-paid-confirm-modal').hidden = true;
    if (mode === 'admin_readonly_notice' || mode === 'quota_exhausted_notice') {
      return;
    }
    if (mode === 'leave_self_edit') {
      const leaveTarget = btn ? (btn.dataset.leaveTarget || 'hub') : 'hub';
      ST.selfEdit.hasUserEdits = false;
      ST.selfEdit.replacedPhotos = {};
      if ($('#pe-additional-memo')) $('#pe-additional-memo').value = '';
      ST.selfEdit.memoAccordionOpen = false;
      syncPartnerMemoAccordionUi();
      if (leaveTarget === 'welcome') {
        openWelcomeConciergeStage();
      } else {
        openCampaignHub(true);
      }
      return;
    }
    if (mode === 'leave_chat_to_welcome') {
      openWelcomeConciergeStage();
      return;
    }
    if (mode === 'request_setting') { executePartnerRequestSetting(); return; }
    if (mode === 'clone_campaign') { cloneCampaignAsNew(cloneId, false); return; }
    if (mode === 'clone_from_editor') { cloneCampaignAsNew(cloneId || ST.selfEdit.fileId, true); return; }
    executePartnerRevisionSubmit();
  };
}



/* ═══════════════ 외부/자동화 테스트 호환 인터페이스 (window.BOT) ═══════════════ */
window.BOT = {
  setChatStreamFocusMode,
  renderCompletedFocusSummaryStack,
  renderStep1NonCommercialReverseCard,
  resolveStep1ReverseOffer,
  renderStep1CommercialOfferCard,
  loadContextualFuelAndOpenStep2,
  renderStep2LandingBenefitCard,
  renderStep3FormAndHappyCallCard,
  renderStep4KakaoSeriesCard,
  enterV105UnifiedStep1,
  handleV105InitialCampaignInput,
  proceedFromSectorToV105Step1,
  handleV105UniversalChatInput,
  formatFriendlyPersuasionDirection,
  applyV90ChatDirectSummaryEdit,
  openStrategicBlueprintView,
  saveV104LocalBlueprintDraft,
  loadV104LocalBlueprintDrafts,
  removeV104LocalBlueprintDraft,
  mergeLocalDraftsIntoHubCampaigns,
  resumeBlueprintFromHubDraft,
  PARTNER_TIER_POLICY_CONFIG,
  resolvePartnerRoasDefaultMode,
  resolvePartnerMemberTier,
  resolvePartnerFreeSetupQuotaState,
  computeSeriesCostBreakdownByTier,
  computeSeriesPerPersonCostKrw,
  resolvePartnerUnifiedCtaMeta,
  computeRoasThrottleSimulation,
  roasApplicantToRatio,
  roasRatioToApplicant,
  roasConvertedToRatio,
  roasRatioToConverted,
  formatRoasCompactKrw,
  formatRoasReturnHudMeta,
  parseRoasSafeIntegerInput,
  teardownRoasControllerHost,
  teardownAllRoasControllers,
  refreshPartnerDrawerRoasCard,
  resolveCurrentV10PlanTier,
  buildSimRoasMembershipCardHtml,
  renderDailySlotBadgeAndPanel,
  refreshDailyFreeSlotStatus,
  saveNextDayWaitlistSlot,
  openMembershipCheckoutModal,
  closeMembershipCheckoutModal,
  executeMembershipCheckoutProceed,
  GmtPaymentAdapter,
  isEmbedHostMode,
  emitEmbedBridgeEvent,
  isKakaoChannelLinked,
  buildExpertBlurLockCardHtml,
  openUnlinkedTeaserTimeMachine,
  openKakaoChannelLinkGate,
  closeKakaoChannelLinkGate,
  copyGmtAdminEmail,
  submitLinkedExpertRequest,
  createInitialV90State,
  extractFirstReferenceUrl,
  renderStrategyAssemblyBar,
  buildCurrentCampaignCoreContext,
  runV90ReferenceLinkScan,
  applyV90LinkSummaryEdit,
  confirmV90LinkSummary,
  resetV90LinkSummary,
  handleV90ThinFallbackSubmit,
  openV90PersuasionTurn,
  buildV91GenerationContext,
  generateV91CampaignParallel,
  completeV90PersuasionAndOpenPreview,
  finalizeV94ExpertPendingSubmission,
  retryV94ExpertPendingSubmission,
  normalizeV94SubmissionPayload,
  openGeneratedCampaignInSelfEdit,
  openExpertHandoffCompleteScreen,
  showLiveProgressBubble,
  updateLiveProgressBubble,
  clearLiveProgressBubble,
  captureCurrentV90TurnDraft,
  reopenV90LinkSummaryGateFromBack,
  buildCleanAutoFillPhrase,
  bindExpandableFieldEvents,
  config: PARTNER_BOT_CONFIG,
  isAdminEnv: () => IS_ADMIN_ENV,
  state: () => ST,
  normalizePhone: normalizeKakaoPhone,
  normalizeTier,
  formatQuotaBadgeText,
  renderQuotaBadge,
  renderHeaderProcessBar,
  goStage,
  showQuotaBlockedGate,
  getDeviceId,
  getTodayKstCompactKey,
  getDailyFreePhaseACount,
  syncDailyFreePhaseACount,
  // V6.0 / V6.2 / V6.4 / V6.5 파트너 내 캠페인 함 & 원바·접이식 메모·단일 스마트 CTA 테스트 인터페이스
  capturePendingEditParamOnLoad,
  readPendingEditFileId,
  savePendingEditFileId,
  clearPendingEditFileId,
  resolveKnownPartnerChannelName,
  resolvePostLoginCampaignRoute,
  openCampaignHub,
  startNewCampaignFromHub,
  fetchPartnerCampaignHub,
  renderCampaignHub,
  resolveHubQuotaCounts,
  syncHubMetaBar,
  openHubCloneConfirmModal,
  partitionPartnerHubCampaigns,
  formatHubRowStatusLine,
  formatHubDateDots,
  resolveHubItemSortTsMs,
  getCurrentAccountIdentity,
  normalizeAccountPhoneDigits,
  doesHubItemBelongToAccount,
  purgeLegacyAndMismatchedLocalCaches,
  mergeLocalDraftsIntoHubCampaigns,
  saveV104LocalBlueprintDraft,
  loadV104LocalBlueprintDrafts,
  saveV94SubmittedHistoryEntry,
  loadV94LocalSubmittedHistory,
  syncBlueprintLeadToBackend,
  switchPartnerAccount,
  unlockPartnerApp,
  toggleHubRowAccordion,
  toggleHubPastCampaigns,
  openPartnerSelfEditorByFileId,
  renderPartnerSelfEditor,
  renderPartnerAdminPreviewBanner,
  resetPartnerAdminPreviewState,
  openAdminReadOnlyPreviewModal,
  collectPartnerSelfEditPatch,
  fixJoinedCharsAfterNewlineDelete,
  isPartnerSelfEditDirty,
  syncPartnerSelfEditDirtyState,
  hasUnsavedPartnerEdits,
  syncPartnerMemoAccordionUi,
  togglePartnerMemoAccordion,
  resolvePartnerSmartCtaState,
  updatePartnerSmartCta,
  handlePartnerSmartCtaClick,
  handleTopCampaignHubClick,
  handlePartnerRequestSettingClick,
  executePartnerRequestSetting,
  executePartnerRevisionSubmit,
  handlePartnerRevisionSubmitClick,
  cloneCampaignAsNew,
  switchPartnerEditTab,
  setPartnerEditViewMode,
  buildLivePartnerPreviewCampaign,
  renderPartnerTeamActorBar,
  togglePartnerTeamActorBar,
  closePartnerTeamActorBarIfOpen,
  isProspectTierForSelfEdit,
  PE_SIM_STATE,
  PE_PIN_STATE,
  PE_INLINE_STATE,
  PE_EXP_STATE,
  normalizePartnerSimStepKey,
  buildClientQrSvg,
  goPartnerSimStep,
  resetPartnerSimulator,
  renderPartnerStepInflow,
  renderPartnerStepForm,
  renderPartnerStepSeries,
  postPartnerThumbPreviewRender,
  openDemoKakaoLoginSheet,
  closeDemoKakaoLoginSheet,
  continueDemoKakaoLogin,
  openApplyConfirmPopup,
  closeApplyConfirmPopup,
  confirmDemoApplyAndStartSeries,
  goPartnerSeriesStage,
  advancePartnerSeriesMessage,
  togglePartnerSeriesShowAll,
  togglePartnerSeriesAutoPlay,
  pausePartnerSeriesAutoPlay,
  switchPartnerSeriesBranch,
  openPartnerSeriesRescue,
  triggerPartnerSeriesChannelAdd,
  getSeriesConfigCounts,
  classifySeriesBubbleType,
  renderSimBubbleBody,
  renderSimBubbleBodyHtml,
  setPartnerInlineEditSkin,
  togglePartnerInlineEditSkin,
  syncFloatingEditBubble,
  syncUnifiedPhoneHeader,
  alignTargetRightAboveToast,
  syncSelfEditVisualViewport,
  setPeTopChromeDrawerOpen,
  togglePeTopChromeDrawer,
  syncFloatingMenuPill,
  PE_SMART_HEADER_STATE,
  setSmartLandingHeaderHidden,
  handlePhoneViewportSmartHeaderScroll,
  isLiveDockDirty,
  syncLiveDockDirtyUi,
  showAutoApplySnackbar,
  hideAutoApplySnackbar,
  undoLastAutoApply,
  finishLiveFieldDockOnOutsideExit,
  sendInlineEditMode,
  syncInlineEditSkinToIframes,
  triggerPartnerDirectPhotoPick,
  openLiveFieldDock,
  handleLiveFieldDockInput,
  applyLiveFieldDock,
  cancelLiveFieldDock,
  deleteActiveBlock4Badge,
  getCurrentBlock4BadgesArray,
  addBlock4ProfileBadge,
  updateBlock4ProfileBadge,
  deleteBlock4ProfileBadge,
  getInlineEditToggleButtonLabel,
  getSectionEditButtonLabel,
  detectCurrentLandingBlockStep,
  togglePartnerPinEditMode,
  syncPinModeToIframe,
  openPinEditorSheet,
  closePinEditorSheet,
  applyPinEditorSheetChange,
  recordPinEditChange,
  undoPinEdit,
  renderPinEditChipTray,
  applyDomPinBadges,
  buildPinNumberMap,
  getPartnerPinEditCount,
  openPinMemoEditor,
  openSubmitConfirmModal,
  closeSubmitConfirmModal,
  openProspectStartModal,
  closeProspectStartModal,
  mountPartnerExperienceSimulator,
  goPartnerExpStep,
  stopPartnerExpAutoDemo,
  togglePartnerExpAutoDemo,
  switchPartnerExpBranch,
  openPartnerExpRescue,
  triggerPartnerExpChannelAdd,
  selectPartnerProspectPlan,
  executePartnerProspectConfirm,
  syncPartnerProspectCtaBar,
  normalizePartnerEditTabKey,
  setPartnerEditViewMode,
  setPartnerChromeCollapsed,
  handlePartnerPreviewScrollChrome,
  resolvePartnerCurrentSectionKey,
  getPartnerFooterModeButtonLabel,
  syncPartnerFooterModeButton,
  computePartnerClientDiffSummary,
  buildSlimPartnerPhotosPatch,
  PARTNER_SUBMIT_TIMEOUT_MS,
  PARTNER_PHOTO_GUIDE_TEXT,
  setPartnerGmtInfoDrawer,
  syncPartnerGmtPreviewBar,
  syncPartnerGmtPreviewBarPosition,
  jumpToPartnerEditSection,
  openPartnerKakaoPreviewModal,
  closePartnerKakaoPreviewModal,
  renderPartnerSelfEditPhotos,
  startPartnerMirrorLoadingBar,
  updatePartnerMirrorLoadingBar,
  advancePartnerMirrorLoadingBar,
  finishPartnerMirrorLoadingBar,
  failPartnerMirrorLoadingBar,
  capturePartnerModeScrollAnchor,
  applyPartnerModeScrollAnchor,
  getPartnerScrollContainer,
  buildLivePartnerPreviewCampaign,
  postPartnerPreviewRender,
  handlePartnerPreviewIframeMessage,
  isAllowedPartnerPreviewMessageOrigin,
  formatPartnerTimingLabel,
  renderPartnerPreviewTab2,
  renderPartnerPreviewAlimtalkTab,
  // V9.2 & V9.4 Exports
  switchPartnerSeriesPersonaPath,
  openSeriesSlotEditor,
  closeSeriesSlotEditor,
  saveSeriesSlotEditor,
  showSeriesButtonActionToast,
  hideSeriesButtonActionToast,
  SE_EDITOR_STATE,
  setSeriesViewMode,
  toggleSeriesSummaryDrawer,
  resetTimeMachineSim,
  advanceTimeMachineSim,
  toggleTimeMachineAutoPlay,
  chooseTimeMachineBranch,
  stopTimeMachineTimers,
  incrementDailyFreePhaseACount,
  showDailyFreeExhaustedGate,
  checkDailyFreeRefreshGuardOnLoad,
  recalcFollowUpCumulativeDays,
  buildFollowUpSummaryString,
  buildScheduledSummaryString,
  getPhaseATurnState,
  getPhaseAConfirmPlaceholder,
  readEffectiveCircuitBreaker,
  showCircuitClosedGate,
  showVipFastLaneBanner,
  hideVipFastLaneBanner,
  verifyUserAndQuotaWithBackend,
  verifyPartnerWithBackend,
  bypassAuthForAdmin,
  returnToAuthGate,
  OAUTH_PENDING_TS_KEY,
  markKakaoOAuthPending,
  clearKakaoOAuthPending,
  hasValidKakaoOAuthPending,
  consumeValidKakaoOAuthPending,
  purgeStaleDraftAndSessionStorage,
  handlePageshowRestore,
  hasInProgressWork,
  openExitConfirmModal,
  closeExitConfirmModal,
  handleExitButtonClick,
  checkKakaoAuthCallbackOnLoad,
  saveInterviewDraft,
  loadInterviewDraft,
  clearInterviewDraft,
  hasResumableDraft,
  refreshAuthGateDraftUi,
  resumeInterviewDraft,
  toCleanDisplayText,
  normalizeAnswersMap,
  isBlankBubbleHtml,
  cleanupEmptyBotGroups,
  syncGeminiChatBarHeight,
  openPhaseABrainStage,
  renderBottomSheetPhaseAInput,
  appendBotChatSequence,
  appendUserChatBubble,
  calcBubblePacing,
  getPlainBubbleLength,
  cancelActiveChatSequence,
  hideBottomSheet,
  revealBottomSheet,
  openCustomConsultFromPcShowcase,
  toggleMobileHookPanel,
  playIntroBubbleTyping,
  triggerGomawarLogoAnim,
  playKgmChatTyping,
  syncFloatingWidgetVisibility,
  selectSector,
  askFeatureQA,
  buildLoadingEchoSteps,
  showLoadingOverlay,
  hideLoadingOverlay,
  updateLoadingOverlayText,
  showKakaoAuthOverlay,
  hideKakaoAuthOverlay,
  handleKakaoLoginClick,
  handleHeaderBackClick,
  handlePopstateBack,
  pushNavHistoryState,
  initNavHistoryGuard,
  TAB_AUTH_SESSION_KEY,
  PERSISTENT_AUTH_CACHE_KEY,
  FORCE_KAKAO_RESELECT_KEY,
  AUTH_CACHE_TTL_MS,
  AUTH_EXPIRED_NOTICE_TEXT,
  AUTH_REQUEST_TIMEOUT_MS,
  AUTH_RETRY_DELAY_MS,
  formatLoggedInAccountLabel,
  syncAccountSwitchFooters,
  isUnconfirmedDraftCampaign,
  getWelcomeConciergeSummary,
  renderWelcomeConcierge,
  openWelcomeConciergeStage,
  hydrateWelcomeConciergeFromBackend,
  applyServerAuthAndQuotaSync,
  switchPartnerAccount,
  unlockPartnerApp,
  isCorruptedNicknameText,
  sanitizeCorruptedNicknameText,
  decodeUserTokenPayloadClient,
  hasCorruptedAuthNickname,
  createAuthTimeoutController,
  isRetryableAuthNetworkError,
  saveTabAuthSession,
  loadTabAuthSession,
  clearTabAuthSession,
  clearCachedKakaoAndLocalAuthSessions,
  showPhoneRequiredBlockedGate,
  buildKakaoAuthorizeUrl,
  handleKakaoAccountSwitchClick,
  ACTIVE_AI_ABORT,
  cancelActiveAiRequest,
  INTERVIEW_FEATURE_FLAGS,
  HITL_ROLE_CHIPS_REF,
  syncLandingPhotosToBrandAssets,
  enrichMasterPhotoPayload,
  syncFloatingButtonPosition,
  openFloatingWidget,
  closeFloatingWidget,
  switchFloatingTab,
  togglePinnedConsultNote,
  buildBlackboxSnapshot,
  submitBlackboxReport,
  submitVipCustomQuote,
  setOperatorViewMode,
  syncOperatorViewToggle,
  isPaidMemberVisualStepFlow,
  prebuildSubmissionSeedPayload,
  warmupAppsScriptProxy,
  compressVisualSlotImage,
  renderStep5VisualUploadCard,
  reusePrevVisualAssets,
  openVisualAssetUploaderModal,
  closeVisualAssetUploaderModal,
  saveVisualAssetsToCampaign,
  resetActiveStageScrollTop,
  applyBrandColorTheme,
  buildCampaignMasterJson: () => {
    if (ST.lastGeneratedCampaign) return ST.lastGeneratedCampaign;
    syncLandingPhotosToBrandAssets();
    return enrichMasterPhotoPayload(Consult.assembleCampaign(null, {
      skipImageGen: true,
      sectorId: ST.sectorId, subIndustry: toCleanDisplayText(ST.subIndustry, ''), brandName: toCleanDisplayText(ST.brandName, ''),
      customScenarioInput: toCleanDisplayText(ST.customScenarioInput, ''), customScenarioData: ST.customScenarioData, flowId: ST.flowId,
      phaseAConcept: ST.phaseAConcept,
      brainBriefing: ST.brainBriefing,
      landingStyle: (ST.tabs5Drafts && ST.tabs5Drafts.tab1_landing && ST.tabs5Drafts.tab1_landing.landing_style) || ST.landingStyle || (ST.phaseAConcept && ST.phaseAConcept.landingStyle) || (ST.brainBriefing && (ST.brainBriefing.selectedLandingStyle || ST.brainBriefing.recommendedLandingStyle)) || '',
      landingStyleSelectedByPartner: !!(ST.landingStyleSelectedByPartner || (ST.tabs5Drafts && ST.tabs5Drafts.tab1_landing && ST.tabs5Drafts.tab1_landing.landing_style)),
      profilePhotoMode: (ST.tabs5Drafts && ST.tabs5Drafts.tab1_landing && ST.tabs5Drafts.tab1_landing.profile_photo_mode) || 'space_ai',
      category6: toCleanDisplayText((ST.phaseAConcept && ST.phaseAConcept.category6) || (ST.brainBriefing && ST.brainBriefing.category6), ''),
      conversionGoal: toCleanDisplayText((ST.phaseAConcept && ST.phaseAConcept.conversionGoal) || (ST.brainBriefing && ST.brainBriefing.conversionGoal), ''),
      rawInterviewLog: Array.isArray(ST.rawInterviewLog) ? ST.rawInterviewLog.slice() : [],
      tabs5Drafts: ST.tabs5Drafts || createEmptyTabs5Drafts(),
      campaignCoreContext: buildCurrentCampaignCoreContext(),
      confirmedScanSummary: (ST.v90 && ST.v90.confirmedScanSummary) || '',
      userEditedQ: ST.userEditedQ || {},
      refinedCategory: toCleanDisplayText((ST.phaseAConcept && ST.phaseAConcept.refinedCategory) || ST.subIndustry, ''),
      targetAudience: toCleanDisplayText(ST.phaseAConcept && ST.phaseAConcept.targetAudience, ''),
      targetPainPoint: toCleanDisplayText(ST.phaseAConcept && ST.phaseAConcept.targetPainPoint, ''),
      coreOffer: toCleanDisplayText(ST.phaseAConcept && ST.phaseAConcept.coreOffer, ''),
      conceptSummary: toCleanDisplayText(ST.phaseAConcept && ST.phaseAConcept.conceptSummary, ''),
      keyPillars: Array.isArray(ST.phaseAConcept && ST.phaseAConcept.keyPillars) ? ST.phaseAConcept.keyPillars.slice(0, 6) : [],
      answers: normalizeAnswersMap(ST.answers),
      skipFormQuestion: ST.skipFormQuestion,
      intervalConfig: ST.intervalConfig,
      dateReservation: ST.dateReservation,
      followUpEnabled: ST.followUpEnabled,
      followUpSeries: Array.isArray(ST.followUpSeries) ? ST.followUpSeries.slice(0, 3) : [],
      scheduledEnabled: ST.scheduledEnabled,
      scheduledSeries: Array.isArray(ST.scheduledSeries) ? ST.scheduledSeries.slice(0, 3) : [],
      pinnedConsultNotes: ST.pinnedConsultNotes.map(x => toCleanDisplayText(x, '')).filter(Boolean),
      partner: Object.assign({}, ST.partnerInfo, {
      businessName: toCleanDisplayText(ST.brandName || ST.partnerInfo.businessName || (ST.user && ST.user.channelName), ''),
      channel_name: toCleanDisplayText(ST.brandName || ST.partnerInfo.businessName || (ST.user && ST.user.channelName), ''),
      owner_name: (ST.partnerInfo && ST.partnerInfo.ownerName) || (ST.user && ST.user.name) || '',
      phone: (ST.partnerInfo && ST.partnerInfo.phone) || (ST.user && ST.user.phone) || '',
      kakao_user_id: (ST.user && ST.user.kakao_user_id) || (ST.partnerInfo && ST.partnerInfo.kakao_user_id) || '',
      kakao_nickname: (ST.user && ST.user.kakaoNickname) || (ST.partnerInfo && ST.partnerInfo.kakaoNickname) || '',
      role: (ST.user && ST.user.role) || (ST.partnerInfo && ST.partnerInfo.role) || (ST.quota && ST.quota.role) || '마스터',
      tier: normalizeTier((ST.quota && ST.quota.tier) || (ST.partnerInfo && ST.partnerInfo.tier)),
      sub_industry: toCleanDisplayText(ST.subIndustry || (ST.phaseAConcept && ST.phaseAConcept.refinedCategory) || (ST.partnerInfo && ST.partnerInfo.sub_industry), ''),
      industry_label: toCleanDisplayText(ST.subIndustry || (ST.phaseAConcept && ST.phaseAConcept.category6) || '', ''),
      industry_code: toCleanDisplayText(ST.sectorId || (ST.partnerInfo && ST.partnerInfo.industry_code) || '', '')
    }),
      brandAssets: {
        logoBase64: ST.brandAssets.logoBase64,
        colorThemeId: ST.brandAssets.colorThemeId,
        colorThemeLabel: ST.brandAssets.colorThemeLabel,
        primaryColor: ST.brandAssets.primaryColor,
        secondaryColor: ST.brandAssets.secondaryColor,
        photos: ST.brandAssets.photos.filter(Boolean),
        photoTags: Array.isArray(ST.brandAssets.photoTags) ? ST.brandAssets.photoTags.filter((_, idx) => !!ST.brandAssets.photos[idx]) : [],
        photoMeta: Array.isArray(ST.brandAssets.photoMeta) ? ST.brandAssets.photoMeta.slice(0, 3) : [],
        referenceImages: Array.isArray(ST.brandAssets.referenceImages) ? ST.brandAssets.referenceImages.slice() : [],
        photoMode: ST.brandAssets.photos.some(Boolean) ? 'uploaded' : 'ai_auto',
        aiPhotoAuto: ST.brandAssets.photos.some(Boolean) ? (ST.brandAssets.photos.filter(Boolean).length < 3) : (ST.brandAssets.aiPhotoAuto !== false)
      }
    }));
  }
};


// V6.0: 초기 진입 시 ?edit=<fileId> 또는 OAuth state=edit:<fileId> 선제 포착 (로그인 리다이렉트 후 복원)
capturePendingEditParamOnLoad();

// V4.6.1: 초기 진입·새로고침 시 남아 있던 진행 초안·이전 로그인 세션 즉시 비움 (일일 6회 카운터·기기ID·서킷 브레이커는 100% 보존)
purgeStaleDraftAndSessionStorage();
refreshAuthGateDraftUi();
initPcShowcase();
syncFloatingWidgetVisibility();

// V4.6.1: 카카오싱크 1회성 OAuth 핸드셰이크(?code=... + gmt_oauth_pending_ts)만 정밀 감지
checkKakaoAuthCallbackOnLoad();

// V5.1-Step1: 탭 세션(sessionStorage) 기반 로그인 유지 + 스마트폰/브라우저 뒤로가기(popstate) 단계 스택 연결
checkDailyFreeRefreshGuardOnLoad();
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pageshow', handlePageshowRestore);
  window.addEventListener('popstate', handlePopstateBack);
}

