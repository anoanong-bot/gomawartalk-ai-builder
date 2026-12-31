'use strict';
/* ============================================================================
 * modules/ib-interview-v105.js (v10.6.0) — V10.5 Unified 4-Entry Funnel, Focus Steps 1~5, Branching Blueprint, Fast Submit & 4-Slot Visuals
 * Classic script module (file:// compatible, shared global lexical scope).
 * ============================================================================ */
if (typeof window !== 'undefined') {
  window.__IB_MODULES = window.__IB_MODULES || { version: '10.6.0', loaded: [] };
  window.__IB_MODULES.loaded.push('ib-interview-v105');
}
/* ═══════════════ STEP 1: 6대 비즈니스 분야 + 7번째 기타 업종 직접 입력 + 세부 업종 ═══════════════ */
const CIRCLED_NUMS = ['①', '②', '③', '④', '⑤', '⑥', '⑦'];

function renderStage1Sectors() {
  const grid = $('#sector-grid');
  grid.innerHTML = (Catalog.sectors || []).map((sec, idx) => {
    const isOther = !!sec.isOther || sec.id === 'other';
    if (isOther) {
      return '<button type="button" class="sector-card other-card' + (ST.sectorId === sec.id ? ' selected' : '') + '" data-sector="' + esc(sec.id) + '">' +
        '<div class="sector-icon">' + sec.icon + '</div>' +
        '<div style="flex:1;min-width:0">' +
          '<div class="sector-num">분야 ' + (CIRCLED_NUMS[idx] || (idx + 1)) + ' · 직접 입력</div>' +
          '<div class="sector-title">' + esc(sec.title) + '</div>' +
          '<div class="sector-other-desc">위 6개 분야에 딱 맞는 곳이 없다면 내 업종을 자유롭게 적어주세요</div>' +
        '</div>' +
      '</button>';
    }
    return '<button type="button" class="sector-card' + (ST.sectorId === sec.id ? ' selected' : '') + '" data-sector="' + esc(sec.id) + '">' +
      '<div class="sector-icon">' + sec.icon + '</div>' +
      '<div class="sector-num">분야 ' + (CIRCLED_NUMS[idx] || (idx + 1)) + '</div>' +
      '<div class="sector-title">' + esc(sec.title) + '</div>' +
    '</button>';
  }).join('');

  $$('[data-sector]', grid).forEach(btn => {
    btn.onclick = () => selectSector(btn.dataset.sector);
  });
}

function selectSector(sectorId) {
  ST.sectorId = sectorId;
  ST.flowId = '';
  ST.customScenarioInput = '';
  ST.customScenarioData = null;
  ST.customFlows = [];
  ST.customExamplesMap = null;
  ST.customQ1Text = '';
  ST.examplesPrefetchKey = '';
  ST.examplesPrefetchPromise = null;
  renderStage1Sectors();
  const sec = Consult.getSector(sectorId);
  if (!sec) return;
  const subBox = $('#sub-industry-box');
  subBox.hidden = false;
  const inp = $('#sub-industry-input');
  inp.placeholder = sec.subPlaceholder || '구체적인 세부 업종을 한 줄로 적어주세요';

  const quickWrap = $('#sub-quick-chips');
  quickWrap.innerHTML = (sec.subQuickExamples || []).map(ex =>
    '<button type="button" class="quick-sub-chip" data-sub-ex="' + esc(ex) + '">+ ' + esc(ex) + '</button>'
  ).join('');
  $$('[data-sub-ex]', quickWrap).forEach(c => {
    c.onclick = () => {
      inp.value = c.dataset.subEx;
      ST.subIndustry = inp.value;
      syncHeaderBadge();
      updateStickyCtaBar();
      inp.focus();
    };
  });

  // 기본 추천 컬러 세팅
  const defCol = Consult.getDefaultColorForSector(sectorId, inp.value);
  if (defCol && !ST.brandAssets.colorThemeId) {
    applyBrandColorTheme(defCol.id, defCol.label, defCol.primary, defCol.secondary, false);
  }
  updateStickyCtaBar();
  // 세부 업종 입력칸과 하단 고정 CTA가 한눈에 들어오도록 부드럽게 자동 스크롤 & 포커스
  setTimeout(() => {
    subBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    inp.focus();
  }, 80);
}

async function proceedFromSectorToV105Step1() {
  if (!ST.sectorId) return null;
  const sec = Consult.getSector(ST.sectorId);
  const rawSub = ($('#sub-industry-input') && $('#sub-industry-input').value || '').trim();
  if (ST.sectorId === 'other' && rawSub.length < 2) {
    if ($('#sub-industry-input')) $('#sub-industry-input').focus();
    return null;
  }
  ST.rawSubIndustry = rawSub;
  const parsed = Consult.sanitizeSubIndustryLabel(rawSub, ST.sectorId);
  const cleanSub = parsed.cleanLabel || (sec ? (sec.shortTitle || sec.title) : '맞춤 캠페인');
  ST.subIndustry = cleanSub;
  ST.extractedGoal = parsed.extractedGoal || '';
  const presetDesc = [
    sec && sec.title ? (sec.title + ' 분야') : '',
    cleanSub,
    ST.extractedGoal || ((sec && sec.subPlaceholder) ? sec.subPlaceholder.replace(/^예\)\s*/, '') : '')
  ].filter(Boolean).join(' · ');
  const rawSectorText = rawSub
    ? (cleanSub + ' 고객을 대상으로 핵심 상품·상담을 안내하고 신청으로 연결하고 싶습니다.')
    : (cleanSub + ' 분야 고객에게 맞춤 상품·상담을 안내하고 신청으로 연결하고 싶습니다.');
  return enterV105UnifiedStep1({
    entryType: 'sector',
    sectorId: ST.sectorId,
    sectorTitle: sec ? sec.title : cleanSub,
    subIndustry: cleanSub,
    title: cleanSub,
    description: presetDesc,
    rawText: rawSectorText
  });
}

/* ── 유료 파트너 모드 선택 (KGM 채팅창 + 바텀 시트) ── */
/* ── Phase A: 열린 주관식 컨설팅 & 캠페인 최종안 확정 (V4.6: 중복 자기소개 생략 · 단일 인사/질문 말풍선) ── */
function openPhaseABrainStage(freshChat) {
  if (freshChat) {
    resetChatStream();
    if (typeof setChatStreamFocusMode === 'function') setChatStreamFocusMode(false);
    ST.phaseAHasSubmitted = false;
    ST.phaseAExamplesOpen = false;
    ST.v90 = (typeof createInitialV90State === 'function') ? createInitialV90State() : ST.v90;
    const barEl = $('#ib-strategy-assembly-bar');
    if (barEl) { barEl.hidden = true; barEl.innerHTML = ''; }
  }
  ST.campaignMode = 'FULL_SET';
  ST.phaseAMode = 'input';
  ST.phaseAExamplesOpen = false;
  goStage('brain');
  const needBrand = !String(ST.brandName || '').trim();
  ST.phaseABrandPending = needBrand;
  const bubbles = needBrand
    ? ['안녕하세요! 방향 잡기에 앞서 파트너님의 <strong>브랜드명(상호·기관명)</strong>을 알려주세요.<br><span style="font-size:12.5px;color:#64748B;">(운영 중인 카카오톡 채널이 있다면 <strong>카톡 채널명</strong>과 똑같이 적어주세요)</span>']
    : ['반가워요 파트너님! 운영 중인 <span class="kw-accent">블로그·유튜브·홈페이지 링크</span>를 붙여넣으시거나, <span class="kw-accent">어떤 고객에게 무엇을 안내·판매</span>하시는지 1~2줄로 편하게 적어주세요.'];
  ST.chatInitialized = true;
  appendBotChatSequence(bubbles).then(ok => {
    if (ok && ST.stage === 'brain') {
      renderBottomSheetPhaseAInput('input');
      revealBottomSheet();
    }
  });
}

function buildGeminiChatBarHtml(placeholderText, opts) {
  opts = opts || {};
  const locked = !!opts.locked;
  return '' +
    (locked ? '<div class="gemini-chat-bar is-locked" id="gemini-chat-bar">' : '<div class="gemini-chat-bar" id="gemini-chat-bar">') +
      '<textarea class="gemini-ta" id="brain-dump-textarea" rows="1" maxlength="700" placeholder="' + esc(placeholderText || '고마워에게 편하게 적어주세요...') + '"' + (locked ? ' disabled readonly aria-disabled="true"' : '') + '></textarea>' +
      '<div class="gemini-bar-actions">' +
        '<button type="button" class="gemini-send-btn" id="btn-gemini-send" aria-label="전송하기" title="전송하기" disabled>' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<line x1="12" y1="19" x2="12" y2="5"/>' +
            '<polyline points="6 11 12 5 18 11"/>' +
          '</svg>' +
        '</button>' +
      '</div>' +
    '</div>';
}

function syncGeminiChatBarHeight(ta, barEl, sendBtn) {
  if (!ta) return;
  const val = ta.value || '';
  if (!val) {
    if (barEl) barEl.classList.remove('is-multiline');
    ta.style.height = '34px';
    ta.style.overflowY = 'hidden';
    if (sendBtn) sendBtn.disabled = true;
    return;
  }
  ta.style.height = 'auto';
  let rawScrollH = ta.scrollHeight || 34;
  const isMulti = (val.indexOf('\n') !== -1) || (rawScrollH > 44);
  if (barEl) {
    const prevMulti = barEl.classList.contains('is-multiline');
    barEl.classList.toggle('is-multiline', isMulti);
    if (prevMulti !== isMulti) {
      ta.style.height = 'auto';
      rawScrollH = ta.scrollHeight || 34;
    }
  }
  const nextH = Math.max(34, Math.min(132, rawScrollH));
  ta.style.height = nextH + 'px';
  ta.style.overflowY = rawScrollH > 132 ? 'auto' : 'hidden';
  if (sendBtn) sendBtn.disabled = !!ST.isSending || val.trim().length < 1;
}

function bindGeminiChatBarEvents(opts) {
  opts = opts || {};
  const ta = $('#brain-dump-textarea');
  const barEl = $('#gemini-chat-bar');
  const sendBtn = $('#btn-gemini-send');

  if (ta) {
    syncGeminiChatBarHeight(ta, barEl, sendBtn);
    ta.onfocus = () => {
      const l = $('#flt-launcher');
      if (l) l.classList.add('is-typing-dim');
    };
    ta.onblur = () => {
      setTimeout(() => {
        const l = $('#flt-launcher');
        const active = document.activeElement;
        const tag = active ? String(active.tagName || '').toUpperCase() : '';
        const stillTyping = tag === 'TEXTAREA' || (tag === 'INPUT' && /^(text|url|tel|search|email|number)$/i.test(active.type || 'text'));
        if (l && !stillTyping) l.classList.remove('is-typing-dim');
      }, 60);
    };
    ta.oninput = () => {
      syncGeminiChatBarHeight(ta, barEl, sendBtn);
      ST.phaseADraftText = ta.value || '';
      if (opts.syncBrainDumpText) {
        ST.brainDumpText = (ta.value || '').trim();
      }
    };
    // ★ V5.1-Step1 수술 1: PC·모바일 공통 Enter(단독/Shift/Ctrl/Meta 모두) = 무조건 줄바꿈(\n), 전송 절대 금지!
    // 메시지 전송은 오직 우측 [↑] 전송 버튼(#btn-gemini-send) 직접 클릭/터치 시에만 실행!
    ta.onkeydown = e => {
      if (!e) return;
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') {
        if (e.ctrlKey || e.metaKey) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          const start = typeof ta.selectionStart === 'number' ? ta.selectionStart : (ta.value || '').length;
          const end = typeof ta.selectionEnd === 'number' ? ta.selectionEnd : start;
          const v = ta.value || '';
          ta.value = v.slice(0, start) + '\n' + v.slice(end);
          if (typeof ta.setSelectionRange === 'function') {
            try { ta.setSelectionRange(start + 1, start + 1); } catch (ex) {}
          }
          syncGeminiChatBarHeight(ta, barEl, sendBtn);
          ST.phaseADraftText = ta.value || '';
        }
        // 일반 Enter / Shift+Enter는 textarea 기본 줄바꿈(\n)만 허용하고 절대 전송하지 않음
        return;
      }
    };
  }
  if (sendBtn) {
    sendBtn.onclick = e => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      if (sendBtn.disabled || ST.isSending) return;
      handleV105InitialCampaignInput();
    };
  }
}

function renderBottomSheetPhaseAInput(mode) {
  ST.phaseAMode = mode || 'input';
  const sh = $('#bottom-action-sheet');
  if (!sh) return;
  sh.classList.add('is-gemini-dock');
  const brandPending = !!ST.phaseABrandPending;
  const showFirstTurnHelpers = (ST.phaseAMode === 'input' && !ST.phaseAHasSubmitted && !brandPending);
  const placeholderText = brandPending
    ? '예: 고마워톡'
    : '고마워에게 편하게 적어주세요 (엔터=줄바꿈)';

  const helperHtml = showFirstTurnHelpers
    ? '<div class="gemini-examples-card" id="brain-example-chips"' + (ST.phaseAExamplesOpen ? '' : ' hidden') + '>' +
        BRAIN_DUMP_EXAMPLES.map((ex, i) =>
          '<button type="button" class="sheet-example-btn" data-brain-ex-fill="' + i + '">' + esc(ex.title) + '</button>'
        ).join('') +
      '</div>' +
      '<div class="gemini-helper-row" id="brain-examples-toggle-wrap">' +
        '<button type="button" class="gemini-helper-pill" id="btn-toggle-brain-examples" aria-expanded="' + (ST.phaseAExamplesOpen ? 'true' : 'false') + '">' +
          '💡 예시 보기 ' + (ST.phaseAExamplesOpen ? '▴' : '▾') +
        '</button>' +
        '<button type="button" class="gemini-helper-pill" id="btn-brain-to-sectors">📋 업종 목록에서 고르기</button>' +
      '</div>'
    : '';

  sh.innerHTML =
    helperHtml +
    buildGeminiChatBarHtml(placeholderText, { locked: false });

  bindGeminiChatBarEvents({ syncBrainDumpText: true });

  const ta = $('#brain-dump-textarea');
  if (ta && ST.phaseADraftText) {
    ta.value = ST.phaseADraftText;
    syncGeminiChatBarHeight(ta, $('#gemini-chat-bar'), $('#btn-gemini-send'));
  }
  if ($('#btn-toggle-brain-examples')) {
    $('#btn-toggle-brain-examples').onclick = () => {
      ST.phaseAExamplesOpen = !ST.phaseAExamplesOpen;
      const listEl = $('#brain-example-chips');
      const tgl = $('#btn-toggle-brain-examples');
      if (listEl) listEl.hidden = !ST.phaseAExamplesOpen;
      if (tgl) {
        tgl.textContent = '💡 예시 보기 ' + (ST.phaseAExamplesOpen ? '▴' : '▾');
        tgl.setAttribute('aria-expanded', ST.phaseAExamplesOpen ? 'true' : 'false');
      }
      scrollChatToBottom();
      syncFloatingButtonPosition();
    };
  }
  $$('[data-brain-ex-fill]', sh).forEach(btn => {
    btn.onclick = () => {
      const ex = BRAIN_DUMP_EXAMPLES[Number(btn.dataset.brainExFill)];
      if (!ex) return;
      ST.phaseAExamplesOpen = false;
      const listEl = $('#brain-example-chips');
      const tgl = $('#btn-toggle-brain-examples');
      if (listEl) listEl.hidden = true;
      if (tgl) {
        tgl.textContent = '💡 예시 보기 ▾';
        tgl.setAttribute('aria-expanded', 'false');
      }
      enterV105UnifiedStep1({
        entryType: 'example',
        exampleTitle: ex.title,
        title: ex.title,
        rawText: ex.text
      });
    };
  });
  if ($('#btn-brain-to-sectors')) {
    $('#btn-brain-to-sectors').onclick = () => {
      snapshotPhaseABeforeLeave();
      renderStage1Sectors();
      goStage(1);
    };
  }
  scrollChatToBottom();
  syncFloatingButtonPosition();
}

function extractBrandCandidateFromLongText(raw) {
  let head = String(raw || '').split(/[\n,，.。:：\-–—(（~!?]/)[0].trim();
  head = head.replace(/\s*(?:입니다|이에요|예요|이고요|인데요|인데|이요)$/, '').trim();
  if (head.length > 20) head = head.split(/\s+/).slice(0, 2).join(' ').trim();
  if (head.length > 20) head = head.slice(0, 20).trim();
  return head;
}

function handlePhaseABrandInput(rawInput, ta) {
  const raw = String(rawInput || '').trim();
  const clean = (name) => (Consult && typeof Consult.cleanBrandName === 'function')
    ? Consult.cleanBrandName(name)
    : String(name || '').replace(/^[@＠\s]+/, '').trim();
  const looksLikeCampaignDesc = raw.length >= 22 ||
    !!extractFirstReferenceUrl(raw) ||
    /(?:고객|주문|사전\s*예약|예약|판매|상담|모집|알림|신청|특강|체험|문의|단골|재구매|선물\s*세트|할인|이벤트)/.test(raw);
  const brand = clean(looksLikeCampaignDesc ? extractBrandCandidateFromLongText(raw) : raw);
  if (!brand && !looksLikeCampaignDesc) {
    showBotToast('브랜드명(상호·기관명)을 먼저 입력해 주세요!');
    if (ta) ta.focus();
    return { handled: true };
  }
  if (brand && !looksLikeCampaignDesc) {
    ST.brandName = brand;
    ST.partnerInfo.businessName = brand;
  }
  ST.phaseABrandPending = false;
  if (looksLikeCampaignDesc) {
    return { handled: false };
  }
  ST.phaseADraftText = '';
  if (ta) ta.value = '';
  appendUserChatBubble(raw);
  hideBottomSheet();
  showLiveProgressBubble(['✨ 반가워요! 맞춤 안내를 준비하고 있어요...'], { initialPct: 45 });
  const brandReplyHtml = '반갑습니다, <strong>『' + esc(brand) + '』</strong> 파트너님! 👋<br>운영 중인 <strong>블로그·유튜브·홈페이지 링크</strong>를 붙여넣으시거나, 어떤 고객에게 무엇을 알리고 싶으신지 1~2줄로 편하게 적어주세요.';
  const brandBeatMs = (typeof window !== 'undefined' && window.__GMT_FAST_CHAT === true) ? 25 : 140;
  setTimeout(() => {
    clearLiveProgressBubble();
    appendBotChatSequence([brandReplyHtml], { instant: true }).then(() => {
      if (ST.stage === 'brain') {
        snapshotPhaseABeforeLeave();
        renderBottomSheetPhaseAInput('input');
        revealBottomSheet();
        try { saveInterviewDraft(); } catch (e) {}
      }
    });
  }, brandBeatMs);
  return { handled: true };
}

/* ═══ [V10.5.1 과제 2] 4대 캠페인 시작 진입점 단일 통합 파이프라인 (URL · 직접 1~2줄 입력 · 예시 보기 · 업종 목록) ═══ */
async function enterV105UnifiedStep1(inputPayload, opts) {
  const payload = (inputPayload && typeof inputPayload === 'object')
    ? inputPayload
    : { entryType: 'text', rawText: String(inputPayload || '').trim() };
  opts = opts || {};

  const entryType = payload.entryType || 'text';
  const rawText = String(payload.rawText || payload.url || payload.title || '').trim();
  if (!rawText && !payload.summaryObj) return null;

  const v = ensureV90State();
  if (ST.stage !== 'brain') goStage('brain');

  const ta = $('#brain-dump-textarea');
  if (ta) {
    ta.value = '';
    syncGeminiChatBarHeight(ta, $('#gemini-chat-bar'), $('#btn-gemini-send'));
  }

  ST.phaseAHasSubmitted = true;
  ST.phaseAExamplesOpen = false;
  ST.phaseADraftText = '';
  ST.brainDumpText = rawText || (payload.summaryObj && payload.summaryObj.confirmedScanSummary) || '';
  if ($('#brain-examples-toggle-wrap')) $('#brain-examples-toggle-wrap').remove();
  if ($('#brain-example-chips')) $('#brain-example-chips').remove();

  v.linkScanRawUrl = payload.url || '';
  v.linkThinFallbackActive = false;
  v.step1ReverseMode = false;
  v.step1Confirmed = false;
  v.step2Confirmed = false;
  v.step3Confirmed = false;
  v.recurrenceManual = false;
  ST.campaignRecurrenceManual = false;
  v.contextualFuel = null;
  v.contextualFuelKey = '';
  v.coreDraft.campaign_recurrence_mode = '';
  v.coreDraft.core_offer = { name: '', price_band: '', price_tier: '', summary: '' };
  v.coreDraft.lead_magnet = '';
  v.coreDraft.desired_customer_action = '';
  v.coreDraft.desired_customer_action_label = '';
  removeAllV90CardSlots();
  const stackEl = $('#ib-focus-completed-stack');
  if (stackEl) stackEl.innerHTML = '';

  // 즉시 V10.5 풀폭 포커스 캔버스 진입 (구형 아바타 말풍선 0건 보장)
  setChatStreamFocusMode(true);
  resetActiveStageScrollTop();

  if (!Array.isArray(ST.rawInterviewLog)) ST.rawInterviewLog = [];
  if (rawText) {
    ST.rawInterviewLog.push({
      turn: ST.rawInterviewLog.length + 1,
      role: 'partner',
      text: rawText,
      entryType: entryType,
      timestamp: new Date().toISOString()
    });
  }

  let summaryObj = payload.summaryObj || null;
  let scanMeta = payload.scanRes || null;

  if (!summaryObj) {
    const sourceType = entryType === 'example'
      ? 'example'
      : (entryType === 'sector' ? 'sector_preset' : 'direct_text');
    scanMeta = {
      sourceType: sourceType,
      normalizedUrl: '',
      title: String(payload.title || payload.exampleTitle || payload.subIndustry || '').trim(),
      author: String(ST.brandName || '').trim(),
      description: String(payload.description || '').trim(),
      bodySnippet: rawText.slice(0, 2000),
      charCount: rawText.length,
      isThinContent: false
    };

    const skelHtml =
      '<div class="ib-v105-skeleton-card" id="ib-v105-entry-skeleton" role="status" aria-live="polite">' +
        '<div class="ib-v105-skel-title">✨ 입력하신 내용을 바탕으로 1단계 목표 상품과 설득 전략을 정리하고 있어요...</div>' +
        '<div class="ib-v105-skel-bar" style="width:74%"></div>' +
        '<div class="ib-v105-skel-bar is-lg"></div>' +
      '</div>';
    mountV90CardInChatStream('summary-gate', skelHtml, { activeStep: 1 });
    resetActiveStageScrollTop();

    ST.isSending = true;
    try {
      summaryObj = await Consult.summarizeScannedReference(scanMeta, {
        mode: getAiMode(),
        proxyUrl: getProxyUrl(),
        token: ST.partnerToken || ST.userToken,
        userToken: ST.userToken || ST.partnerToken,
        kakao_user_id: (ST.user && ST.user.kakao_user_id) || '',
        deviceId: getDeviceId(),
        tier: (ST.quota && ST.quota.tier) || '가망고객',
        allowLiveInLocal: !!(typeof window !== 'undefined' && window.__GMT_ALLOW_LIVE_LOCAL === true)
      });
    } finally {
      ST.isSending = false;
    }
  }

  clearLiveProgressBubble();

  v.linkScanResult = {
    sourceType: (scanMeta && scanMeta.sourceType) || (summaryObj && summaryObj.sourceType) || 'direct_text',
    normalizedUrl: (scanMeta && scanMeta.normalizedUrl) || payload.url || '',
    title: (scanMeta && scanMeta.title) || '',
    author: (scanMeta && scanMeta.author) || (summaryObj && summaryObj.author) || '',
    description: (scanMeta && scanMeta.description) || '',
    charCount: Number((scanMeta && scanMeta.charCount) || rawText.length) || 0,
    isThinContent: false,
    rawBodySnippet: String((scanMeta && scanMeta.bodySnippet) || rawText).slice(0, 2000)
  };
  v.linkSummaryPending = summaryObj;
  v.linkSummaryEditing = false;

  if (payload.subIndustry) {
    ST.subIndustry = payload.subIndustry;
  } else if (summaryObj && summaryObj.industryTopic) {
    ST.subIndustry = shortLine(summaryObj.industryTopic, 20);
  }

  if (summaryObj && summaryObj.has_clear_commercial_offer === false) {
    renderStep1NonCommercialReverseCard(summaryObj);
  } else {
    renderStep1CommercialOfferCard(summaryObj);
  }
  if (rawText) {
    checkAndAnnounceOverSeriesCap(rawText, { hostEl: $('#ib-link-summary-gate') });
  }
  resetActiveStageScrollTop();
  saveInterviewDraft();
  return { ok: true, entryType: entryType, summary: summaryObj };
}

async function handleV105InitialCampaignInput(overrideText) {
  if (ST.isSending) return null;

  const ta = $('#brain-dump-textarea');
  const rawInput = String(overrideText !== undefined ? overrideText : (ta ? ta.value : ST.brainDumpText) || '').trim();
  if (rawInput.length < 1) {
    showBotToast('링크를 붙여넣거나 어떤 고객에게 무엇을 알리고 싶으신지 편하게 적어주세요!');
    if (ta) ta.focus();
    return null;
  }

  if (ST.phaseABrandPending) {
    const brandRes = handlePhaseABrandInput(rawInput, ta);
    if (brandRes.handled) return null;
  }

  // V10.5 단계 1~4 진행 중 하단 만능 채팅 입력창 자연어 수정·반영
  if (ST.v90 && (ST.v90.step1ReverseMode || ST.v90.linkSummaryGateLocked || ST.v90.persuasionActive)) {
    const newUrlInChat = extractFirstReferenceUrl(rawInput);
    if (newUrlInChat && !ST.v90.persuasionActive) {
      ST.v90.linkSummaryGateLocked = false;
      ST.v90.step1ReverseMode = false;
      return runV90ReferenceLinkScan(newUrlInChat, rawInput);
    }
    if (ta && overrideText === undefined) {
      ta.value = '';
      syncGeminiChatBarHeight(ta, $('#gemini-chat-bar'), $('#btn-gemini-send'));
    }
    if (ST.v90.step1ReverseMode) {
      return resolveStep1ReverseOffer(rawInput, { fromChat: true });
    }
    if (ST.v90.linkSummaryGateLocked) {
      return applyV90ChatDirectSummaryEdit(rawInput);
    }
    if (ST.v90.persuasionActive) {
      return handleV105UniversalChatInput(rawInput);
    }
  }

  // 부실·잠김 링크 1줄 직접 보충 답변 수신
  if (ST.v90 && ST.v90.linkThinFallbackActive && !extractFirstReferenceUrl(rawInput)) {
    return handleV90ThinFallbackSubmit(rawInput);
  }

  // 진입점 1: URL 입력 -> 링크 스캔 -> enterV105UnifiedStep1
  const detectedRefUrl = extractFirstReferenceUrl(rawInput);
  if (detectedRefUrl && !(ST.v90 && ST.v90.persuasionActive)) {
    return runV90ReferenceLinkScan(detectedRefUrl, rawInput);
  }

  // 진입점 2: 링크 없이 1~2줄 직접 텍스트 입력 -> summarizeScannedReference -> enterV105UnifiedStep1
  checkAndAnnounceOverSeriesCap(rawInput);
  const entered = enterV105UnifiedStep1({
    entryType: 'text',
    rawText: rawInput
  });
  return Promise.resolve(entered).then(res => {
    checkAndAnnounceOverSeriesCap(rawInput, { silentToast: true });
    return res;
  });
}

function checkAndAnnounceOverSeriesCap(rawText, opts) {
  const o = opts || {};
  const det = (Engine && typeof Engine.detectOverSeriesCapRequest === 'function')
    ? Engine.detectOverSeriesCapRequest(rawText)
    : { exceeded: false, requestedCount: 0, max: 15, notice: '' };
  if (!det || !det.exceeded) return det;
  const v = ensureV90State();
  const cd = v.coreDraft || {};
  cd.over_series_cap_requested = det.requestedCount;
  cd.series_cap_notice = det.notice;
  const host = o.hostEl || $('#ib-persuasion-turn-c') || $('#ib-link-summary-gate') || $('#ib-persuasion-turn-b') || $('#ib-focus-step-3');
  if (host) {
    let banner = host.querySelector('#ib-series-cap-notice');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'ib-series-cap-notice';
      banner.className = 'ib-series-cap-notice';
      banner.setAttribute('role', 'status');
      banner.setAttribute('data-series-cap-notice', '1');
      const nextBtn = host.querySelector('.ib-v105-next-btn, #btn-confirm-link-summary, #btn-ib-turn-d-finish');
      if (nextBtn && nextBtn.parentNode === host) {
        host.insertBefore(banner, nextBtn);
      } else {
        host.appendChild(banner);
      }
    }
    banner.hidden = false;
    banner.textContent = '📌 ' + det.notice;
  }
  if (!o.silentToast) {
    showBotToast(det.notice, 5200);
  }
  return det;
}

const HITL_ROLE_CHIPS_REF = ['전체 구성', '분위기·색감', '문구 톤'];
const MAX_LANDING_MUST_USE_PHOTOS = 3;

function syncLandingPhotosToBrandAssets(opts) {
  opts = opts || {};
  if (!ST.tabs5Drafts) ST.tabs5Drafts = createEmptyTabs5Drafts();
  if (!ST.tabs5Drafts.tab1_landing) {
    ST.tabs5Drafts.tab1_landing = createEmptyTabs5Drafts().tab1_landing;
  }
  const td = ST.tabs5Drafts.tab1_landing;
  if (!Array.isArray(td.must_use_images)) td.must_use_images = [];
  if (!Array.isArray(td.reference_images)) td.reference_images = [];
  if (typeof td.ai_photo_auto !== 'boolean') td.ai_photo_auto = true;

  const hideFinalPhotoCard = (typeof INTERVIEW_FEATURE_FLAGS !== 'undefined') ? !INTERVIEW_FEATURE_FLAGS.SHOW_FINAL_STEP_PHOTO_CARD : true;
  const mustImgs = td.must_use_images.filter(x => x && x.dataUrl).slice(0, MAX_LANDING_MUST_USE_PHOTOS);
  const refImgs = td.reference_images.filter(x => x && x.dataUrl);

  // 마지막 단계 4번 카드가 숨김 상태이거나, 1/5 신청페이지에서 직접 변경된 경우 항상 단방향 동기화(참고용 이미지는 절대 photos 슬롯에 넣지 않음!)
  if (opts.fromLanding || hideFinalPhotoCard || mustImgs.length > 0) {
    ST.brandAssets.photos = [0, 1, 2].map(i => (mustImgs[i] ? mustImgs[i].dataUrl : null));
    ST.brandAssets.photoSizesKB = [0, 1, 2].map(i => (mustImgs[i] ? (Number(mustImgs[i].kb) || 0) : 0));
    ST.brandAssets.photoTags = [0, 1, 2].map(i => (mustImgs[i] ? String(mustImgs[i].roleTag || '') : ''));
    ST.brandAssets.photoMeta = mustImgs.map((im, idx) => ({
      slot: idx + 1,
      id: String(im.id || ('must_' + (idx + 1))),
      roleTag: String(im.roleTag || ''),
      caption: String(im.caption || ''),
      fileName: String(im.fileName || ''),
      kb: Number(im.kb) || 0
    }));
    ST.brandAssets.referenceImages = refImgs.map((im, idx) => ({
      id: String(im.id || ('ref_' + (idx + 1))),
      dataUrl: String(im.dataUrl || ''),
      roleTag: String(im.roleTag || HITL_ROLE_CHIPS_REF[0]),
      caption: String(im.caption || ''),
      fileName: String(im.fileName || ''),
      kb: Number(im.kb) || 0
    }));
    ST.brandAssets.photoMode = mustImgs.length > 0 ? 'uploaded' : 'ai_auto';
    ST.brandAssets.aiPhotoAuto = mustImgs.length > 0 ? (mustImgs.length < MAX_LANDING_MUST_USE_PHOTOS) : !!td.ai_photo_auto;
    td.photo_mode = ST.brandAssets.photoMode;
  }
  return {
    mustImgs,
    refImgs,
    photoMode: ST.brandAssets.photoMode,
    aiPhotoAuto: ST.brandAssets.aiPhotoAuto
  };
}

function enrichMasterPhotoPayload(master) {
  if (!master || typeof master !== 'object') return master;
  const synced = syncLandingPhotosToBrandAssets();
  const mustImgs = synced.mustImgs || [];
  const refImgs = synced.refImgs || [];
  const resolvedPhotoMode = (mustImgs.length > 0 || (ST.brandAssets.photos && ST.brandAssets.photos.some(Boolean))) ? 'uploaded' : 'ai_auto';
  const resolvedAiAuto = mustImgs.length > 0 ? (mustImgs.length < MAX_LANDING_MUST_USE_PHOTOS) : !!synced.aiPhotoAuto;

  if (!master.brand_assets) master.brand_assets = {};
  master.brand_assets.photo_mode = resolvedPhotoMode;
  master.brand_assets.ai_photo_auto = resolvedAiAuto;
  master.brand_assets.partner_photo_tags = mustImgs.map(im => String(im.roleTag || ''));
  master.brand_assets.partner_photo_meta = mustImgs.map((im, idx) => ({
    slot: idx + 1,
    id: String(im.id || ('must_' + (idx + 1))),
    role: String(im.role || (im.roleTag === '본인 프로필' ? 'profile' : '')),
    roleTag: String(im.roleTag || ''),
    caption: String(im.caption || ''),
    fileName: String(im.fileName || ''),
    kb: Number(im.kb) || 0
  }));
  master.brand_assets.reference_image_count = refImgs.length;

  // V5.3: 4대 설득 스타일(brand.landing_style) + 대표 프로필 vs 인물 없는 공간·분위기 사진 직결 보장
  const t1Draft = (ST.tabs5Drafts && ST.tabs5Drafts.tab1_landing) || {};
  const chosenStyle = (t1Draft.landing_style || ST.landingStyle || (master.meta && master.meta.landing_style) || 'empathy_story');
  const stylePickedByPartner = !!(ST.landingStyleSelectedByPartner || t1Draft.landing_style);
  master.brand = Object.assign({}, master.brand || {}, {
    landing_style: chosenStyle,
    landing_style_source: stylePickedByPartner ? 'partner' : ((master.meta && master.meta.landing_style_source) || 'inferred')
  });
  master.brand_assets.landing_style = chosenStyle;
  if (master.meta) {
    master.meta.landing_style = chosenStyle;
    if (stylePickedByPartner) master.meta.landing_style_source = 'partner';
  }
  if (master.tab2_landing_content) {
    master.tab2_landing_content.landing_style = chosenStyle;
  }

  const profileImg = mustImgs.find(im => im && im.dataUrl && (im.role === 'profile' || im.roleTag === '본인 프로필'));
  const profMode = (t1Draft.profile_photo_mode === 'upload' && profileImg) ? 'upload' : (t1Draft.profile_photo_mode || (profileImg ? 'upload' : 'space_ai'));
  master.brand_assets.profile_photo_mode = profMode;
  if (!master.tab1_landing) master.tab1_landing = {};
  if (!master.tab1_landing.section4_trust) master.tab1_landing.section4_trust = {};
  const blocks = (master.tab2_landing_content && Array.isArray(master.tab2_landing_content.blocks_1000px)) ? master.tab2_landing_content.blocks_1000px : [];
  if (profMode === 'upload' && profileImg) {
    master.tab1_landing.section4_trust.visual = {
      show: true,
      source: 'partner_upload',
      role: 'profile',
      image: profileImg.dataUrl,
      no_people: false,
      prompt_ko: ''
    };
    if (blocks[3]) {
      blocks[3].show_visual = true;
      blocks[3].visual_image = profileImg.dataUrl;
      blocks[3].visual_source = 'partner_upload';
      blocks[3].role = 'profile';
      blocks[3].no_people = false;
      blocks[3].layout = 'profile_card';
    }
  } else {
    const spacePrompt = (Consult && typeof Consult.buildSection4SpaceVisualPromptKo === 'function')
      ? Consult.buildSection4SpaceVisualPromptKo({
          brandName: ST.brandName || (master.meta && master.meta.brand_name) || '',
          subIndustry: ST.subIndustry || '',
          topic: (ST.answers && ST.answers[1]) || '',
          landingStyle: chosenStyle
        })
      : '자연광이 드는 깔끔하고 신뢰감 있는 모던 비즈니스 상담 공간, 원목 테이블 위 노트북과 정돈된 무지 다이어리 실사 사진 (인물·얼굴 노출 없음 / NO people, NO human faces)';
    master.tab1_landing.section4_trust.visual = {
      show: true,
      source: 'ai',
      role: 'space_atmosphere',
      image: null,
      no_people: true,
      prompt_ko: spacePrompt
    };
    if (blocks[3]) {
      blocks[3].show_visual = true;
      blocks[3].visual_image = null;
      blocks[3].visual_source = 'ai';
      blocks[3].no_people = true;
      blocks[3].prompt_ko = spacePrompt;
    }
  }
  master.tab1_landing.landing_style = chosenStyle;
  master.tab1_landing.admin_title = (master.tab1_basic_settings && master.tab1_basic_settings.title_30chars) || '';

  if (master.tabs_5_drafts && master.tabs_5_drafts.tab1_landing) {
    master.tabs_5_drafts.tab1_landing.photo_mode = resolvedPhotoMode;
    master.tabs_5_drafts.tab1_landing.ai_photo_auto = resolvedAiAuto;
    master.tabs_5_drafts.tab1_landing.landing_style = chosenStyle;
    master.tabs_5_drafts.tab1_landing.profile_photo_mode = profMode;
  }
  if (master.meta && master.meta.hitl_draft_pack && master.meta.hitl_draft_pack.tabs_5_drafts && master.meta.hitl_draft_pack.tabs_5_drafts.tab1_landing) {
    master.meta.hitl_draft_pack.tabs_5_drafts.tab1_landing.photo_mode = resolvedPhotoMode;
    master.meta.hitl_draft_pack.tabs_5_drafts.tab1_landing.ai_photo_auto = resolvedAiAuto;
    master.meta.hitl_draft_pack.tabs_5_drafts.tab1_landing.landing_style = chosenStyle;
    master.meta.hitl_draft_pack.tabs_5_drafts.tab1_landing.profile_photo_mode = profMode;
  }
  return master;
}

/* ═══════════════ V9.0/V9.4 경량 링크 스캔 · 3줄 요약 확인 게이트 · 설득 탄약 4턴 보기 칩 인터뷰 · 전문가 의뢰 접수 완료 화면 ═══════════════ */
const V94_PRICE_BAND_OPTIONS = [
  { tier: 'free_participation', label: '0원(무료·모집)', amount: 0 },
  { tier: 'low_ticket_1_10m', label: '5만원', amount: 50000 },
  { tier: 'low_ticket_1_10m', label: '10만원', amount: 100000 },
  { tier: 'mid_ticket_10_30m', label: '20만원', amount: 200000 },
  { tier: 'high_ticket_30_100m', label: '30만원', amount: 300000 },
  { tier: 'high_ticket_30_100m', label: '50만원', amount: 500000 },
  { tier: 'premium_100m_plus', label: '100만원', amount: 1000000 },
  { tier: 'custom_quote', label: '상담 후 견적', amount: null, isQuote: true }
];
const V90_PRICE_BAND_CHIPS = V94_PRICE_BAND_OPTIONS.map(x => x.label);
const V90_OBJECTION_CHIPS = [
  { id: 'cost', icon: '💸', label: '비용 대비 효과 걱정' },
  { id: 'time', icon: '⏰', label: '바빠서 못 따라갈까 봐' },
  { id: 'beginner', icon: '🙋', label: '초보라 나한테 맞을지 의심' },
  { id: 'diff', icon: '🤔', label: '다른 곳과 차이점 고민' }
];
const V90_TRUST_ASSET_CHIPS = [
  { type: 'youtube', icon: '▶️', label: '유튜브 영상', requiresLink: true, placeholder: 'https://youtu.be/... (영상 링크 입력)' },
  { type: 'review_blog', icon: '📝', label: '후기·사례 글', requiresLink: true, placeholder: 'https://blog.naver.com/... (후기·사례 링크 입력)' },
  { type: 'kakao_coupon', icon: '🎟️', label: '할인·혜택 쿠폰', requiresLink: true, placeholder: '할인·혜택 쿠폰 링크 입력' },
  { type: 'chat_consult', icon: '💬', label: '없음 · 메시지 내용으로만 설득', requiresLink: false, placeholder: '' }
];
const V105_REVERSE_DIRECTION_CHIPS = [
  { id: 'course_program', actionId: 'direct_purchase', icon: '🎓', label: '강의·프로그램 판매', priceBand: '30~100만 원대' },
  { id: 'consult_inquiry', actionId: 'consult_inquiry', icon: '💬', label: '1:1 상담·문의 유치', priceBand: '상담 후 견적' },
  { id: 'own_brand_product', actionId: 'direct_purchase', icon: '🛍️', label: '자체 상품·브랜드 판매', priceBand: '10~30만 원대' },
  { id: 'free_subscription', actionId: 'direct_purchase', icon: '🔔', label: '무료 구독·소식 알림 모집', priceBand: '무료·참여/모집' }
];
const V90_CLOSING_TRIGGER_CHIPS = [
  { type: 'earlybird_72h', icon: '🔥', label: '72시간 얼리버드 특가', deadline_note: '신청 후 72시간 골든타임 한정 특가 적용' },
  { type: 'limited_bonus', icon: '🎁', label: '선착순 한정 추가 혜택', deadline_note: '선착순 마감 전 신청 시 추가 혜택 제공' },
  { type: 'monthly_quota', icon: '🔒', label: '이번 달 정원 마감', deadline_note: '이번 달 상담·모집 정원 소진 시 조기 종료' },
  { type: 'referral_revisit_coupon', icon: '🎟️', label: '지인 소개·재방문 특별 쿠폰', deadline_note: '이용 후 30일 이내 재방문·지인 소개 시 적용' }
];

function buildCleanAutoFillPhrase(rawText, suffix, fallbackCore) {
  const cleanedCore = (Engine && typeof Engine.cleanCompleteKoreanPhrase === 'function')
    ? Engine.cleanCompleteKoreanPhrase(rawText, fallbackCore || '맞춤 프로그램')
    : String(rawText || fallbackCore || '맞춤 프로그램')
        .replace(/(?:\.\.\.|…)+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
  const core = cleanedCore || (fallbackCore || '맞춤 프로그램');
  if (!suffix) return core;
  return (core + ' ' + suffix).replace(/\s+/g, ' ').trim();
}

function collapseAllExpandableFields(exceptWrap) {
  $$('.ib-expandable-field.is-expanded').forEach(wrap => {
    if (exceptWrap && wrap === exceptWrap) return;
    wrap.classList.remove('is-expanded');
    const ta = wrap.querySelector('.ib-expandable-textarea');
    if (ta) {
      ta.style.minHeight = '';
      ta.style.height = '';
      try { ta.scrollTop = 0; } catch (e) {}
    }
  });
}

if (typeof document !== 'undefined' && !window.__ibExpandableDocBound) {
  window.__ibExpandableDocBound = true;
  document.addEventListener('pointerdown', e => {
    const t = e && e.target;
    const insideWrap = t && t.closest ? t.closest('.ib-expandable-field') : null;
    collapseAllExpandableFields(insideWrap);
  }, { passive: true });
}

function bindExpandableFieldEvents(rootEl) {
  const scope = rootEl || document;
  $$('.ib-expandable-field', scope).forEach(wrap => {
    const ta = wrap.querySelector('.ib-expandable-textarea');
    if (!ta || ta._ibExpBound) return;
    ta._ibExpBound = true;
    const expandNow = () => {
      collapseAllExpandableFields(wrap);
      wrap.classList.add('is-expanded');
      ta.style.minHeight = '0px';
      ta.style.height = 'auto';
      const targetH = Math.max(58, Math.min(220, ta.scrollHeight + 6));
      ta.style.minHeight = targetH + 'px';
      ta.style.height = targetH + 'px';
    };
    const collapseNow = () => {
      wrap.classList.remove('is-expanded');
      ta.style.minHeight = '';
      ta.style.height = '';
      try { ta.scrollTop = 0; } catch (e) {}
    };
    ta.addEventListener('focus', expandNow);
    ta.addEventListener('click', () => {
      if (!wrap.classList.contains('is-expanded')) expandNow();
    });
    ta.addEventListener('input', () => {
      if (wrap.classList.contains('is-expanded')) expandNow();
    });
    ta.addEventListener('blur', collapseNow);
  });
}

const V102_DESIRED_ACTION_CHIPS = [
  { id: 'consult_inquiry', icon: '💬', label: '1:1 상담·문의 남기기', trackFallback: 'consult_visit' },
  { id: 'event_attendance', icon: '📅', label: '특정 날짜 설명회·행사 참석', trackFallback: 'webinar_event' },
  { id: 'direct_purchase', icon: '🛒', label: '상품·프로그램 바로 신청', trackFallback: 'direct_offer' },
  { id: 'store_visit', icon: '📍', label: '매장 방문·예약', trackFallback: 'consult_visit' },
  { id: 'revisit_referral', icon: '🔁', label: '기존 고객 재방문·지인 소개', trackFallback: 'care_referral' }
];
const V102_GMT_ADMIN_EMAIL = 'we_actionlearn@naver.com';

function isEmbedHostMode() {
  if (ST.isEmbedMode) return true;
  try {
    const qs = new URLSearchParams((typeof location !== 'undefined' && location.search) || '');
    if (qs.get('embed') === '1' || qs.get('embed') === 'true') {
      ST.isEmbedMode = true;
      return true;
    }
  } catch (e) {}
  return false;
}

function emitEmbedBridgeEvent(eventName, dataObj) {
  if (!isEmbedHostMode()) return false;
  const payload = {
    source: 'gomawartalk-ai-builder',
    event: String(eventName || ''),
    data: dataObj || {}
  };
  try {
    if (typeof window !== 'undefined' && window.parent && typeof window.parent.postMessage === 'function') {
      window.parent.postMessage(payload, '*');
      return true;
    }
  } catch (e) {}
  return false;
}

function isKakaoChannelLinked() {
  const ch = (ST.channelLink && typeof ST.channelLink === 'object') ? ST.channelLink : null;
  if (ch && ch.admin_email_invited === true && String(ch.channel_search_id || '').trim().length > 0) {
    return true;
  }
  const cdCh = (ST.v90 && ST.v90.coreDraft && ST.v90.coreDraft.kakao_channel_link) || null;
  return !!(cdCh && cdCh.admin_email_invited === true && String(cdCh.channel_search_id || '').trim().length > 0);
}

function buildExpertBlurLockCardHtml(opts) {
  const o = opts || {};
  const slot = String(o.slot || 'visual').trim();
  const compactCls = o.compact ? ' is-compact' : '';
  return '<div class="ib-expert-blur-lock-card' + compactCls + '" data-blur-lock="1" data-blur-slot="' + esc(slot) + '">' +
    '<div class="ib-blur-lock-bg" aria-hidden="true"></div>' +
    '<div class="ib-blur-lock-inner">' +
      '<span class="ib-blur-lock-ico" aria-hidden="true">🔒</span>' +
      '<span class="ib-blur-lock-txt">🎨 전담 전문가 세팅 시 업종 맞춤 고화질 디자인·캐러셀이 제작 적용됩니다</span>' +
    '</div>' +
  '</div>';
}

function createInitialV90State() {
  return {
    linkScanRawUrl: '',
    linkScanResult: null,
    linkSummaryPending: null,
    linkSummaryGateLocked: false,
    linkSummaryEditing: false,
    linkThinFallbackActive: false,
    linkThinDetectedTitle: '',
    confirmedScanSummary: '',
    step1ReverseMode: false,
    step1ReverseDirId: '',
    step1Confirmed: false,
    step2Confirmed: false,
    step3Confirmed: false,
    recurrenceManual: false,
    contextualFuel: null,
    contextualFuelKey: '',
    contextualFuelLoading: false,
    persuasionActive: false,
    persuasionTurn: 0,
    maxReachedTurn: 0,
    persuasionDone: false,
    coreDraft: {
      campaign_recurrence_mode: '',
      track_type: '',
      event_datetime: '',
      needs_phone_call: false,
      desired_customer_action: '',
      desired_customer_action_label: '',
      aha_moment: '',
      scenario_driver_mode: 'ai_autonomous',
      lead_magnet: '',
      lead_magnet_mode: 'free_benefit',
      no_extra_lead_magnet: false,
      core_offer: { name: '', price_band: '', summary: '' },
      qualifying_question: null,
      objections_top2: [],
      trust_assets: [],
      closing_trigger: { type: '', label: '', deadline_note: '' },
      kakao_channel_link: null,
      alimtalk_template_mode: 'unset_draft'
    }
  };
}

function ensureV90State() {
  if (!ST.v90 || typeof ST.v90 !== 'object') {
    ST.v90 = createInitialV90State();
  }
  if (!ST.v90.coreDraft || typeof ST.v90.coreDraft !== 'object') {
    ST.v90.coreDraft = createInitialV90State().coreDraft;
  }
  return ST.v90;
}

/* ── V9.5 실시간 진행 로딩 버블 (#ib-live-progress-bubble) & 중복 카드 방지 슬롯 매니저 ── */
const LIVE_PROG_CTRL = {
  timer: null,
  transitionTimer: null,
  stages: [],
  stageIdx: 0
};

function clearLiveProgressBubble() {
  if (LIVE_PROG_CTRL.timer) {
    clearInterval(LIVE_PROG_CTRL.timer);
    LIVE_PROG_CTRL.timer = null;
  }
  const cs = $('#chat-stream');
  if (cs) {
    $$('[data-live-progress-group="1"]', cs).forEach(el => {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
  }
  const stray = $('#ib-live-progress-bubble');
  if (stray) {
    const grp = stray.closest ? stray.closest('.chat-bot-group') : null;
    if (grp && grp.parentNode) grp.parentNode.removeChild(grp);
    else if (stray.parentNode) stray.parentNode.removeChild(stray);
  }
}

function updateLiveProgressBubble(text, pct) {
  const txtEl = $('#ib-live-progress-text');
  if (txtEl && text) txtEl.textContent = String(text);
  const fillEl = $('#ib-live-progress-fill');
  if (fillEl && typeof pct === 'number' && isFinite(pct)) {
    fillEl.style.width = Math.max(8, Math.min(96, Math.round(pct))) + '%';
  }
}

function showLiveProgressBubble(stagesOrText, opts) {
  opts = opts || {};
  const cs = $('#chat-stream');
  if (!cs) return null;
  clearLiveProgressBubble();
  ensureChatDateCapsule();

  const stages = Array.isArray(stagesOrText)
    ? stagesOrText.filter(Boolean)
    : [String(stagesOrText || '✨ 다음 맞춤 질문을 준비하고 있어요...')];
  if (!stages.length) stages.push('✨ 다음 맞춤 질문을 준비하고 있어요...');
  LIVE_PROG_CTRL.stages = stages;
  LIVE_PROG_CTRL.stageIdx = 0;

  const initPct = Number(opts.initialPct) || 26;
  const grp = document.createElement('div');
  grp.className = 'chat-bot-group';
  grp.setAttribute('data-live-progress-group', '1');
  grp.innerHTML =
    '<div class="chat-bot-avatar" aria-hidden="true">' + getManagerAvatarSvg(36) + '</div>' +
    '<div class="chat-bot-col">' +
      '<div class="chat-bot-name">고마워</div>' +
      '<div class="chat-bubble-line">' +
        '<div class="ib-live-progress-bubble" id="ib-live-progress-bubble" role="status" aria-live="polite">' +
          '<div class="ib-live-prog-head">' +
            '<span class="ib-live-prog-dots" aria-hidden="true"><span></span><span></span><span></span></span>' +
            '<span id="ib-live-progress-text">' + esc(stages[0]) + '</span>' +
          '</div>' +
          '<div class="ib-live-prog-track" aria-hidden="true">' +
            '<div class="ib-live-prog-fill" id="ib-live-progress-fill" style="width:' + initPct + '%"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  cs.appendChild(grp);
  scrollChatToBottom();

  if (stages.length > 1) {
    const stepMs = Number(opts.intervalMs) || 1350;
    const pctMap = stages.length === 2 ? [32, 76] : [26, 62, 88];
    LIVE_PROG_CTRL.timer = setInterval(() => {
      if (!$('#ib-live-progress-bubble')) {
        clearInterval(LIVE_PROG_CTRL.timer);
        LIVE_PROG_CTRL.timer = null;
        return;
      }
      if (LIVE_PROG_CTRL.stageIdx < LIVE_PROG_CTRL.stages.length - 1) {
        LIVE_PROG_CTRL.stageIdx += 1;
        const nextIdx = LIVE_PROG_CTRL.stageIdx;
        const nextPct = pctMap[Math.min(nextIdx, pctMap.length - 1)] || Math.min(90, initPct + nextIdx * 28);
        updateLiveProgressBubble(LIVE_PROG_CTRL.stages[nextIdx], nextPct);
      }
    }, stepMs);
  }
  return $('#ib-live-progress-bubble');
}

function setChatStreamFocusMode(enabled) {
  const cs = $('#chat-stream');
  if (!cs) return;
  cs.classList.toggle('is-v105-focus-canvas', !!enabled);
}

function removeV90CardSlot(slotName) {
  const cs = $('#chat-stream');
  if (!cs || !slotName) return;
  $$('[data-v90-card-slot="' + slotName + '"]', cs).forEach(el => {
    if (el && el.parentNode) el.parentNode.removeChild(el);
  });
}

function removeAllV90CardSlots() {
  const cs = $('#chat-stream');
  if (!cs) return;
  $$('[data-v90-card-slot]', cs).forEach(el => {
    if (el && el.parentNode) el.parentNode.removeChild(el);
  });
}

function removeV90CardSlotsFrom(fromTurnNum) {
  const start = Math.max(1, Number(fromTurnNum) || 1);
  for (let i = start; i <= 4; i++) {
    removeV90CardSlot('turn-' + i);
  }
  removeV90CardSlot('fuel-loading');
}

function renderCompletedFocusSummaryStack(activeStepNum) {
  const cs = $('#chat-stream');
  if (!cs) return;
  const v = ensureV90State();
  const cd = v.coreDraft || {};
  let stackEl = $('#ib-focus-completed-stack');
  if (!stackEl) {
    stackEl = document.createElement('div');
    stackEl.id = 'ib-focus-completed-stack';
    stackEl.className = 'ib-focus-completed-stack';
    cs.insertBefore(stackEl, cs.firstChild);
  }
  const activeN = Number(activeStepNum) || 1;
  const rows = [];
  if (activeN > 1 && (v.step1Confirmed || (cd.core_offer && cd.core_offer.name))) {
    const offerName = (cd.core_offer && cd.core_offer.name) || '목표 상품';
    const priceTxt = (cd.core_offer && cd.core_offer.price_band) || '';
    rows.push({
      step: 1,
      label: '1. 목표 상품: ' + offerName + (priceTxt ? (' · ' + priceTxt) : '')
    });
  }
  if (activeN > 2 && (v.step2Confirmed || cd.lead_magnet || cd.no_extra_lead_magnet)) {
    const step2Label = cd.no_extra_lead_magnet
      ? '2. 신청페이지: 별도 무료 혜택 없이 바로 신청·예약'
      : ('2. 신청페이지: ' + (cd.lead_magnet || '첫 무료 혜택'));
    rows.push({
      step: 2,
      label: step2Label
    });
  }
  if (activeN > 3 && v.step3Confirmed) {
    const phoneTxt = cd.needs_phone_call ? '전화 상담(해피콜) 포함' : '카톡 자동 메시지만';
    rows.push({
      step: 3,
      label: '3. 신청폼: 맞춤 분류 질문 · ' + phoneTxt
    });
  }
  stackEl.innerHTML = rows.map(r =>
    '<div class="ib-focus-summary-bar" data-summary-step="' + r.step + '">' +
      '<div class="ib-focus-summary-main">' +
        '<span class="ib-focus-summary-chk" aria-hidden="true">✓</span>' +
        '<span class="ib-focus-summary-text">' + esc(r.label) + '</span>' +
      '</div>' +
      '<button type="button" class="ib-focus-summary-edit" data-summary-edit-step="' + r.step + '">수정</button>' +
    '</div>'
  ).join('');
  $$('[data-summary-edit-step]', stackEl).forEach(btn => {
    btn.onclick = () => {
      if (ST.isSubmitting) return;
      const targetStep = Number(btn.getAttribute('data-summary-edit-step'));
      if (!targetStep) return;
      captureCurrentV90TurnDraft();
      openV90PersuasionTurn(targetStep, { isBackNav: true, withLiveTransition: false });
    };
  });
}

function mountV90CardInChatStream(slotName, cardHtml, opts) {
  opts = opts || {};
  const cs = $('#chat-stream');
  if (!cs) return null;
  clearLiveProgressBubble();
  setChatStreamFocusMode(true);
  removeAllV90CardSlots();
  const v = ensureV90State();
  const activeStep = Number(opts.activeStep) || (slotName === 'summary-gate' ? 1 : (Number(v.persuasionTurn) || 1));

  const host = document.createElement('div');
  host.className = 'ib-focus-card-host';
  if (slotName) host.setAttribute('data-v90-card-slot', slotName);
  host.setAttribute('data-focus-active-step', String(activeStep));
  host.innerHTML = cardHtml;
  cs.appendChild(host);

  renderCompletedFocusSummaryStack(activeStep);
  const stackEl = $('#ib-focus-completed-stack');
  if (stackEl && host.parentNode === cs) {
    cs.appendChild(stackEl);
  }
  resetActiveStageScrollTop();
  return host;
}

function captureCurrentV90TurnDraft() {
  const v = ensureV90State();
  const cd = v.coreDraft;
  const curTurn = Number(v.persuasionTurn) || 0;
  if (curTurn <= 1) {
    const offerEl = $('#ib-turn-b-offer-name');
    if (offerEl && offerEl.value.trim()) {
      cd.core_offer = Object.assign({}, cd.core_offer || {}, { name: offerEl.value.trim() });
    }
    const actIn = $('#ib-step2-action-input');
    if (actIn && !actIn.closest('[hidden]') && actIn.value.trim()) {
      cd.desired_customer_action_label = actIn.value.trim();
      cd.desired_customer_action = actIn.value.trim();
    }
    const recurrenceBtn = $('#ib-link-summary-gate [data-recurrence-mode].is-active, #ib-link-summary-gate [data-recurrence-mode][aria-pressed="true"]');
    if (recurrenceBtn) {
      const pickedRec = recurrenceBtn.getAttribute('data-recurrence-mode') === 'one_time' ? 'one_time' : 'evergreen';
      cd.campaign_recurrence_mode = pickedRec;
      ST.campaignRecurrenceMode = pickedRec;
    } else if (ST.campaignRecurrenceMode === 'evergreen' || ST.campaignRecurrenceMode === 'one_time') {
      cd.campaign_recurrence_mode = ST.campaignRecurrenceMode;
    }
    const dIn = $('#ib-turn-a-date');
    const tIn = $('#ib-turn-a-time');
    const dtWrap = $('#ib-turn-a-datetime-wrap');
    if (cd.campaign_recurrence_mode === 'evergreen') {
      cd.event_datetime = '';
    } else if (dtWrap && !dtWrap.hidden && dIn && tIn) {
      cd.event_datetime = (dIn.value || '') + ' ' + (tIn.value || '20:00');
    } else if (cd.desired_customer_action !== 'event_attendance' && cd.campaign_recurrence_mode !== 'one_time') {
      cd.event_datetime = '';
    }
    const actualPriceEl = $('#ib-turn-b-actual-price');
    const selectedQuoteChip = $('#ib-turn-b-price-grid [data-ib-price-quote="1"].is-selected');
    if (selectedQuoteChip) {
      cd.core_offer = Object.assign({}, cd.core_offer || {}, {
        price_band: '상담 후 견적',
        price_tier: 'custom_quote',
        is_custom_quote: true,
        actual_ticket_price_krw: 300000
      });
      ST.roasUnitPriceWon = 300000;
    } else if (actualPriceEl && !actualPriceEl.disabled && actualPriceEl.value.trim()) {
      const rawPriceTxt = actualPriceEl.value.trim();
      const parsedAct = (Engine && typeof Engine.parseActualTicketPriceKrw === 'function')
        ? Engine.parseActualTicketPriceKrw(rawPriceTxt)
        : null;
      const numFallback = parseInt(rawPriceTxt.replace(/[^\d]/g, ''), 10);
      const resolvedAmt = (parsedAct && parsedAct.parsed)
        ? parsedAct.amount
        : (Number.isFinite(numFallback) ? numFallback : NaN);
      if (Number.isFinite(resolvedAmt) && resolvedAmt >= 0) {
        const matchedOpt = V94_PRICE_BAND_OPTIONS.find(po => !po.isQuote && po.amount === resolvedAmt);
        const nextBand = matchedOpt ? matchedOpt.label : (resolvedAmt === 0 ? '0원(무료·모집)' : (resolvedAmt.toLocaleString('ko-KR') + '원'));
        const nextTier = matchedOpt
          ? matchedOpt.tier
          : (resolvedAmt === 0 ? 'free_participation' : ((Engine && typeof Engine.resolveOfferPriceTier === 'function') ? Engine.resolveOfferPriceTier(nextBand, cd.track_type) : 'custom_direct'));
        cd.core_offer = Object.assign({}, cd.core_offer || {}, {
          actual_ticket_price_krw: resolvedAmt,
          price_band: nextBand,
          price_tier: nextTier,
          is_custom_quote: false
        });
        ST.roasUnitPriceWon = resolvedAmt;
      }
    } else if (cd.core_offer && (cd.core_offer.actual_ticket_price_krw === undefined || cd.core_offer.actual_ticket_price_krw === null)) {
      const fallbackParsed = (Engine && typeof Engine.parseActualTicketPriceKrw === 'function')
        ? Engine.parseActualTicketPriceKrw(cd.core_offer.price_band || '')
        : null;
      if (fallbackParsed && fallbackParsed.parsed) {
        cd.core_offer.actual_ticket_price_krw = fallbackParsed.amount;
        ST.roasUnitPriceWon = fallbackParsed.amount;
      }
    }
    if (cd.core_offer && cd.core_offer.name) {
      cd.core_offer.summary = cd.core_offer.name + (cd.core_offer.price_band ? (' (' + cd.core_offer.price_band + ')') : '');
    }
  } else if (curTurn === 2) {
    const modeNoneCard = $('#ib-step2-mode-none');
    const isNoneMode = !!(modeNoneCard && modeNoneCard.classList.contains('is-selected')) || cd.lead_magnet_mode === 'direct_apply' || cd.no_extra_lead_magnet === true;
    const benefitInputEl = $('#ib-step2-benefit-input');
    const lmEl = $('#ib-turn-b-lead-magnet');
    if (isNoneMode) {
      cd.lead_magnet_mode = 'direct_apply';
      cd.no_extra_lead_magnet = true;
      cd.lead_magnet = '';
    } else {
      cd.lead_magnet_mode = 'free_benefit';
      cd.no_extra_lead_magnet = false;
      if (benefitInputEl) {
        cd.lead_magnet = String(benefitInputEl.value || '').trim();
      } else if (lmEl && lmEl.value.trim()) {
        cd.lead_magnet = lmEl.value.trim();
      }
    }
  } else if (curTurn === 3) {
    const qEl = $('#ib-qualify-q-input');
    const fbEl = $('#ib-qualify-fallback-input');
    const optInputs = $$('#ib-inline-form-options .ib-inline-opt-input');
    if (qEl || optInputs.length) {
      const prevQ = cd.qualifying_question || {};
      const opts = optInputs.length
        ? optInputs.map(i => String(i.value || '').trim()).filter(Boolean).slice(0, 5)
        : (Array.isArray(prevQ.options) ? prevQ.options.slice(0, 5) : []);
      const normField = (Engine && typeof Engine.normalizeSheetField === 'function')
        ? Engine.normalizeSheetField(prevQ.sheet_field || 'my.고민유형')
        : 'my.고민유형';
      const fbRaw = (fbEl && fbEl.value.trim()) || prevQ.fallback_text || '맞춤 안내';
      cd.qualifying_question = {
        question: (qEl && qEl.value.trim()) || prevQ.question || '현재 가장 먼저 확인하고 싶은 부분은 무엇인가요?',
        options: opts.length >= 2 ? opts : (prevQ.options || ['핵심 구성 확인', '내 상황에 맞는지 확인']),
        sheet_field: normField,
        sheet_var: '#{@' + normField + '}',
        fallback_text: Array.from(fbRaw).slice(0, 20).join('')
      };
    }
  } else if (curTurn === 4) {
    const ahaIn = $('#ib-step3-aha-input');
    if (ahaIn) {
      cd.aha_moment = String(ahaIn.value || '').trim();
    }
    const customObjIn = $('#ib-turn-c-obj-custom');
    if (customObjIn && !customObjIn.hidden && customObjIn.value.trim()) {
      const cust = customObjIn.value.trim();
      if (!Array.isArray(cd.objections_top2)) cd.objections_top2 = [];
      if (cd.objections_top2.indexOf(cust) === -1) {
        if (cd.objections_top2.length >= 2) cd.objections_top2[1] = cust;
        else cd.objections_top2.push(cust);
      }
    }
  }
  cd.scenario_driver_mode = 'ai_autonomous';
  if (Consult && typeof Consult.inferOptimalScenarioStrategyFromFuel === 'function') {
    const inferred = Consult.inferOptimalScenarioStrategyFromFuel(cd);
    cd.track_type = inferred.recommended_track_type;
    cd.inferred_scenario_strategy = inferred;
  }
  if (isKakaoChannelLinked()) {
    cd.kakao_channel_link = Object.assign({}, ST.channelLink);
  }
  buildCurrentCampaignCoreContext();
}

function extractFirstReferenceUrl(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  const m = s.match(/(?:https?:\/\/[^\s<>'"]+|(?:www\.|m\.blog\.naver\.com\/|blog\.naver\.com\/|youtu\.be\/|youtube\.com\/|instagram\.com\/)[^\s<>'"]+)/i);
  if (!m) return '';
  return m[0].replace(/[.,!?)}\]"'〉》」』]+$/g, '').trim();
}

function isPaidMemberVisualStepFlow() {
  const isOp = isUnlimitedOperatorQuota(ST.quota);
  if (isOp) {
    return ST.operatorViewMode === 'paid';
  }
  const curV10Tier = (typeof resolveCurrentV10PlanTier === 'function') ? resolveCurrentV10PlanTier() : 'general';
  const isPaidMembership = (curV10Tier === 'membership_monthly' || curV10Tier === 'membership_annual');
  const hasChannelLink = isKakaoChannelLinked() || !!(ST.user && ST.user.channelLinked);
  return isPaidMembership && hasChannelLink;
}

function renderStrategyAssemblyBar() {
  const bar = $('#ib-strategy-assembly-bar');
  if (!bar) return;
  const v = ensureV90State();
  const isInterviewWorkspace = (ST.stage === 'brain' || ST.stage === 3);
  const shouldShow = isInterviewWorkspace && (v.persuasionActive || v.persuasionDone || v.linkSummaryGateLocked || v.step1ReverseMode || !!v.confirmedScanSummary);
  bar.hidden = !shouldShow;
  if (!shouldShow) {
    bar.innerHTML = '';
    return;
  }
  const isPaid5Step = isPaidMemberVisualStepFlow();
  const totalSteps = isPaid5Step ? 5 : 4;
  const t = Number(v.persuasionTurn) || 1;
  const maxReached = Math.max(Number(v.maxReachedTurn) || 1, t);
  const doneAll = !!v.persuasionDone;
  const activeStep = doneAll ? (totalSteps + 1) : ((v.linkSummaryGateLocked || v.step1ReverseMode) ? 1 : Math.max(1, Math.min(totalSteps, t)));
  const steps = [
    {
      num: 1,
      title: '1. 목표 상품',
      done: doneAll || (v.step1Confirmed && activeStep !== 1) || activeStep > 1,
      active: !doneAll && activeStep === 1
    },
    {
      num: 2,
      title: '2. 신청페이지',
      done: doneAll || (v.step2Confirmed && activeStep !== 2) || activeStep > 2,
      active: !doneAll && activeStep === 2
    },
    {
      num: 3,
      title: '3. 신청폼',
      done: doneAll || (v.step3Confirmed && activeStep !== 3) || activeStep > 3,
      active: !doneAll && activeStep === 3
    },
    {
      num: 4,
      title: '4. 카톡 시리즈',
      done: doneAll || (maxReached >= 4 && activeStep !== 4) || activeStep > 4,
      active: !doneAll && activeStep === 4
    }
  ];
  if (isPaid5Step) {
    steps.push({
      num: 5,
      title: '5. 로고·사진',
      done: doneAll || (maxReached >= 5 && activeStep !== 5),
      active: !doneAll && activeStep === 5
    });
  }
  bar.innerHTML = steps.map((st, idx) =>
    '<button type="button" class="ib-asm-pill' + (st.active ? ' is-active' : (st.done ? ' is-done' : '')) + '" data-assembly-step="' + st.num + '"' + (st.done && !st.active ? ' data-assembly-clickable="1" title="' + esc(st.title) + ' 수정하기"' : ' disabled') + '>' +
      (st.done && !st.active ? '✓ ' : '') + esc(st.title) +
    '</button>' +
    (idx < steps.length - 1 ? '<span class="ib-asm-arr" aria-hidden="true">→</span>' : '')
  ).join('');

  $$('[data-assembly-clickable="1"]', bar).forEach(pill => {
    pill.onclick = () => {
      if (ST.isSubmitting) return;
      const targetStep = Number(pill.getAttribute('data-assembly-step'));
      if (!targetStep) return;
      captureCurrentV90TurnDraft();
      openV90PersuasionTurn(targetStep, { isBackNav: true, withLiveTransition: false });
    };
  });

  const activePill = bar.querySelector('.ib-asm-pill.is-active') || bar.querySelector('.ib-asm-pill:last-of-type');
  if (activePill) {
    try {
      const targetLeft = Math.max(0, (activePill.offsetLeft || 0) - Math.max(0, (bar.clientWidth - activePill.offsetWidth) / 2));
      bar.scrollLeft = targetLeft;
    } catch (e) {}
    if (typeof activePill.scrollIntoView === 'function') {
      try { activePill.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {}
    }
  }
}

function buildCurrentCampaignCoreContext() {
  const v = ensureV90State();
  const cd = v.coreDraft || {};
  if (ST.campaignRecurrenceMode === 'evergreen' || ST.campaignRecurrenceMode === 'one_time') {
    if (!cd.campaign_recurrence_mode || v.recurrenceManual || ST.campaignRecurrenceManual) {
      cd.campaign_recurrence_mode = ST.campaignRecurrenceMode;
    }
  }
  const built = (Consult && typeof Consult.buildCampaignCoreContext === 'function')
    ? Consult.buildCampaignCoreContext({
        campaignCoreContext: cd,
        subIndustry: toCleanDisplayText(ST.subIndustry, ''),
        brandName: toCleanDisplayText(ST.brandName, ''),
        customScenarioInput: toCleanDisplayText(ST.customScenarioInput, ''),
        confirmedScanSummary: v.confirmedScanSummary || '',
        phaseAConcept: ST.phaseAConcept,
        answers: normalizeAnswersMap(ST.answers),
        dateReservation: ST.dateReservation,
        brandAssets: {
          logoBase64: ST.brandAssets.logoBase64,
          primaryColor: ST.brandAssets.primaryColor,
          secondaryColor: ST.brandAssets.secondaryColor,
          photos: ST.brandAssets.photos,
          photoTags: ST.brandAssets.photoTags,
          photoMeta: ST.brandAssets.photoMeta
        }
      })
    : cd;
  if (built && (built.campaign_recurrence_mode === 'evergreen' || built.campaign_recurrence_mode === 'one_time')) {
    ST.campaignRecurrenceMode = built.campaign_recurrence_mode;
    cd.campaign_recurrence_mode = built.campaign_recurrence_mode;
  }
  ST.campaignCoreContext = built;
  return built;
}

function isGenericYoutubeShellTitleClient(rawTitle) {
  const t = String(rawTitle || '').replace(/\s*[-|:]\s*YouTube\s*$/i, '').trim().toLowerCase();
  if (!t) return true;
  return (
    t === 'youtube' ||
    t === 'youtube - broadcast yourself' ||
    t === 'youtube - broadcast yourself.' ||
    t === 'youtube music' ||
    t === 'youtube shorts' ||
    t === '유튜브'
  );
}

function renderV90ThinLinkFallbackCard(scanRes, rawUrl) {
  const v = ensureV90State();
  v.linkSummaryGateLocked = false;
  v.linkSummaryPending = null;
  v.linkThinFallbackActive = true;
  const sourceType = (scanRes && scanRes.sourceType) || 'web';
  const rawTitle = String((scanRes && scanRes.title) || '').trim();
  const isYtSource = sourceType === 'youtube';
  const detectedTitle = (isYtSource && isGenericYoutubeShellTitleClient(rawTitle)) ? '' : rawTitle;
  const rawAuthor = String((scanRes && scanRes.author) || '').trim();
  const detectedAuthor = (isYtSource && isGenericYoutubeShellTitleClient(rawAuthor)) ? '' : rawAuthor;
  const hasRealYoutubeTitle = isYtSource && !!detectedTitle && (scanRes.hasRealTitle !== false);

  v.linkThinDetectedTitle = detectedTitle;
  v.linkScanResult = {
    sourceType: sourceType,
    normalizedUrl: (scanRes && scanRes.normalizedUrl) || rawUrl,
    videoId: (scanRes && scanRes.videoId) || '',
    title: detectedTitle,
    author: detectedAuthor,
    hasRealTitle: hasRealYoutubeTitle,
    youtubeFetchMethod: (scanRes && scanRes.youtubeFetchMethod) || '',
    isThinContent: true
  };

  let cardHtml = '';
  if (hasRealYoutubeTitle) {
    const channelHeadline = detectedAuthor
      ? ('보내주신 [<strong>' + esc(detectedAuthor) + '</strong>] 채널의 「<strong>' + esc(detectedTitle) + '</strong>」 영상을 확인했어요!')
      : ('보내주신 「<strong>' + esc(detectedTitle) + '</strong>」 영상을 확인했어요!');
    cardHtml =
      '<div class="ib-v90-card is-thin-fallback is-youtube-smart" id="ib-thin-link-fallback" data-thin-fallback="1" data-youtube-real-title="1">' +
        '<div class="ib-v90-card-head">' +
          '<span class="ib-v90-badge">🎬 유튜브 영상 확인</span>' +
          '<span class="ib-v90-source-tag">1줄 보충 · 정확 설계</span>' +
        '</div>' +
        '<div id="ib-yt-confirmed-headline" style="font-size:14px;font-weight:800;color:#0F172A;line-height:1.5;margin-bottom:6px;word-break:keep-all">' +
          channelHeadline +
        '</div>' +
        '<div style="font-size:13.5px;color:#334155;line-height:1.55;word-break:keep-all">' +
          '영상 설명란에 상세 상품 안내가 짧아 정확히 여쭙습니다. ' +
          '<strong>이 영상을 본 고객에게 최종적으로 어떤 상품·안내를 연결하고 싶으신지 한 줄로만 알려주실래요?</strong>' +
        '</div>' +
        '<input type="text" class="ib-v90-input" id="ib-thin-link-input" placeholder="예: 이 영상을 본 소상공인에게 1:1 정책자금 무료 진단 특강을 연결하고 싶어요">' +
        '<button type="button" class="ib-v90-btn-primary" id="btn-ib-thin-link-submit">이 내용으로 전략 조립 시작 →</button>' +
      '</div>';
  } else {
    const titleFrag = detectedTitle ? ('제목(<strong>' + esc(detectedTitle) + '</strong>)') : '링크 기본 정보';
    cardHtml =
      '<div class="ib-v90-card is-thin-fallback" id="ib-thin-link-fallback" data-thin-fallback="1">' +
        '<div class="ib-v90-card-head">' +
          '<span class="ib-v90-badge is-warn">🔎 확인이 필요해요</span>' +
          '<span class="ib-v90-source-tag">추측 금지 · 정확 설계</span>' +
        '</div>' +
        '<div style="font-size:13.5px;color:#1E293B;line-height:1.55;word-break:keep-all">' +
          '보내주신 링크에서 ' + titleFrag + '까지만 확인되어 상세 내용을 추측하지 않고 여쭙습니다. ' +
          '<strong>어떤 고객에게 무엇을 안내·판매하시는지 한 줄로만 알려주실래요?</strong>' +
        '</div>' +
        '<input type="text" class="ib-v90-input" id="ib-thin-link-input" placeholder="예: 2027년 정책자금을 준비하는 소상공인에게 무료 진단 특강을 안내해요">' +
        '<button type="button" class="ib-v90-btn-primary" id="btn-ib-thin-link-submit">이 내용으로 전략 조립 시작 →</button>' +
      '</div>';
  }

  mountV90CardInChatStream('thin-fallback', cardHtml, { activeStep: 1 });
  const submitBtn = $('#btn-ib-thin-link-submit');
  const inp = $('#ib-thin-link-input');
  if (submitBtn) {
    submitBtn.onclick = () => {
      const val = inp ? String(inp.value || '').trim() : '';
      if (val.length < 3) {
        showBotToast('어떤 고객에게 무엇을 안내·판매하시는지 한 줄로 입력해 주세요.');
        if (inp) inp.focus();
        return;
      }
      handleV90ThinFallbackSubmit(val);
    };
  }
  renderBottomSheetUniversalInterviewChat('보기에 없거나 수정·설명할 내용을 여기에 편하게 적어주세요');
}

function handleV90ThinFallbackSubmit(oneLineText) {
  const v = ensureV90State();
  const cleanLine = String(oneLineText || '').trim();
  if (!cleanLine) return null;
  v.linkThinFallbackActive = false;
  v.linkSummaryGateLocked = false;
  appendUserChatBubble(cleanLine);

  const scanMeta = (v.linkScanResult && typeof v.linkScanResult === 'object') ? v.linkScanResult : {};
  const isYtMerged = !!(scanMeta.sourceType === 'youtube' && scanMeta.hasRealTitle && scanMeta.title);
  const ytAuthor = isYtMerged ? String(scanMeta.author || '').trim() : '';
  const ytTitle = isYtMerged ? String(scanMeta.title || '').trim() : '';
  const mergedForTrack = isYtMerged
    ? [ytAuthor, ytTitle, cleanLine].filter(Boolean).join(' ')
    : cleanLine;

  const trackProfile = (Consult && typeof Consult.detectBusinessTrackProfile === 'function')
    ? Consult.detectBusinessTrackProfile(mergedForTrack)
    : { track_type: 'consult_visit', isNonCoreCare: false, label: '라이브/상담 유도 후 72시간 클로징 트랙', diagnosisNote: '' };

  const topicShort = shortLine(cleanLine, 42);
  const mergedTopic = isYtMerged
    ? shortLine((ytTitle ? (ytTitle + ' → ') : '') + cleanLine, 54)
    : topicShort;
  const targetMatch = mergedForTrack.match(/([가-힣A-Za-z0-9\s]{2,24}(?:사업자|\uB300\uD45C\uB2D8|원장님|소상공인|직장인|학부모|예비\s*창업자|초보자|고객님|수강생|환자분|자영업자|프리랜서|시청자))/);
  const resolvedTarget = (targetMatch && targetMatch[1])
    ? shortLine(targetMatch[1].replace(/\s+/g, ' ').trim(), 44)
    : (topicShort + ' 관심 고객');

  const summaryLines = [
    '업종·주제: ' + mergedTopic,
    '주요 타깃: ' + resolvedTarget,
    '추천 트랙: ' + trackProfile.label
  ];
  if (ytAuthor) summaryLines.push('운영 채널: ' + shortLine(ytAuthor, 30));
  if (ytTitle) summaryLines.push('참고 영상: ' + shortLine(ytTitle, 44));
  v.confirmedScanSummary = summaryLines.join('\n');

  v.linkSummaryPending = {
    sourceType: scanMeta.sourceType || 'web',
    industryTopic: mergedTopic,
    targetCustomer: resolvedTarget,
    recommendedTrack: trackProfile.track_type,
    recommendedTrackLabel: formatFriendlyPersuasionDirection(trackProfile.label),
    isNonCoreCare: !!trackProfile.isNonCoreCare,
    diagnosisNote: trackProfile.diagnosisNote || '',
    author: ytAuthor,
    videoTitle: ytTitle,
    has_clear_commercial_offer: true,
    detectedOfferName: mergedTopic,
    confirmedScanSummary: v.confirmedScanSummary
  };
  if (ytAuthor && !ST.brandName) {
    ST.brandName = shortLine(ytAuthor, 20);
    ST.partnerInfo.businessName = ST.brandName;
  }
  ST.subIndustry = ST.subIndustry || shortLine(cleanLine, 18);
  ST.brainDumpText = v.confirmedScanSummary;
  ST.phaseAConcept = Object.assign({}, ST.phaseAConcept || {}, {
    refinedCategory: ST.subIndustry,
    targetAudience: v.linkSummaryPending.targetCustomer,
    coreOffer: mergedTopic
  });
  v.coreDraft.track_type = trackProfile.track_type;
  v.coreDraft.desired_customer_action = trackProfile.isNonCoreCare
    ? 'revisit_referral'
    : (trackProfile.track_type === 'webinar_event' ? 'event_attendance' : (trackProfile.track_type === 'direct_offer' ? 'direct_purchase' : 'consult_inquiry'));
  v.coreDraft.core_offer = Object.assign({}, v.coreDraft.core_offer || {}, {
    name: mergedTopic,
    price_band: (v.coreDraft.core_offer && v.coreDraft.core_offer.price_band) || (trackProfile.isNonCoreCare ? '무료·참여/모집' : '30~100만 원대')
  });
  v.step1Confirmed = true;

  openV90PersuasionTurn(2);
  if (isYtMerged) {
    const stackEl = $('#ib-focus-completed-stack');
    if (stackEl) {
      const mergedRec = document.createElement('div');
      mergedRec.id = 'ib-yt-merged-summary';
      mergedRec.setAttribute('data-yt-merged-summary', '1');
      mergedRec.className = 'ib-focus-summary-bar';
      mergedRec.innerHTML =
        '<div class="ib-focus-summary-main">' +
          '<span class="ib-focus-summary-chk" aria-hidden="true">✓</span>' +
          '<span class="ib-focus-summary-text">영상 + 1줄 요약 (' + esc(ytAuthor || '유튜브') + '): ' + esc(mergedTopic) + ' · ' + esc(resolvedTarget) + '</span>' +
        '</div>';
      stackEl.insertBefore(mergedRec, stackEl.firstChild);
    }
  }
  return v.linkSummaryPending;
}

function formatFriendlyPersuasionDirection(raw) {
  const s = String(raw || '').trim();
  if (!s) return '맞춤 신뢰 누적 및 자연스러운 신청 유도';
  return s.replace(/\s*세일즈\s*트랙\s*$/g, '').replace(/\s*트랙\s*$/g, '').trim() || '맞춤 신뢰 누적 및 자연스러운 신청 유도';
}

function renderBottomSheetUniversalInterviewChat(customPlaceholder) {
  const sh = $('#bottom-action-sheet');
  if (!sh) return;
  sh.classList.add('is-gemini-dock');
  sh.innerHTML = buildGeminiChatBarHtml(
    customPlaceholder || '보기에 없거나 수정·설명할 내용을 여기에 편하게 적어주세요',
    { locked: false }
  );
  bindGeminiChatBarEvents({ syncBrainDumpText: false });
  revealBottomSheet(true);
}

function renderBottomSheetSummaryDirectEdit() {
  renderBottomSheetUniversalInterviewChat('보기에 없거나 수정·설명할 내용을 여기에 편하게 적어주세요');
}

function ensureV105Step1Defaults(sumObj) {
  const s = sumObj || {};
  const v = ensureV90State();
  const cd = v.coreDraft;
  const hasOffer = s.has_clear_commercial_offer !== false;
  if (hasOffer && !(cd.core_offer && cd.core_offer.name)) {
    const cleanOffer = buildCleanAutoFillPhrase(s.detectedOfferName || s.industryTopic || ST.subIndustry, '', '맞춤 상품·서비스');
    cd.core_offer = Object.assign({ name: '', price_band: '', price_tier: '', summary: '' }, cd.core_offer || {}, {
      name: cleanOffer
    });
  }
  if (!cd.desired_customer_action) {
    let recAct = s.recommendedAction || '';
    if (!recAct) {
      if (s.recommendedTrack === 'webinar_event') recAct = 'event_attendance';
      else if (s.recommendedTrack === 'care_referral' || s.isNonCoreCare) recAct = 'revisit_referral';
      else if (s.recommendedTrack === 'direct_offer') recAct = 'direct_purchase';
      else recAct = 'consult_inquiry';
    }
    const matchedAct = V102_DESIRED_ACTION_CHIPS.find(c => c.id === recAct) || V102_DESIRED_ACTION_CHIPS[0];
    cd.desired_customer_action = matchedAct.id;
    cd.desired_customer_action_label = matchedAct.label;
  }
  if (!(cd.core_offer && cd.core_offer.price_band)) {
    const recPrice = s.recommendedPriceBand || (s.isNonCoreCare ? '1~10만 원대' : '30~100만 원대');
    const tier = (Engine && typeof Engine.resolveOfferPriceTier === 'function')
      ? Engine.resolveOfferPriceTier(recPrice, s.recommendedTrack || cd.track_type)
      : 'high_ticket_30_100m';
    cd.core_offer = Object.assign({ name: '', price_band: '', price_tier: '', summary: '' }, cd.core_offer || {}, {
      price_band: recPrice,
      price_tier: tier
    });
  }
  // 모집 방식('evergreen' vs 'one_time') 자동 추론 (수동 탭 시 절대 덮어쓰지 않음)
  const hasManualRecurrence = !!(v.recurrenceManual || ST.campaignRecurrenceManual);
  const existingRecMode = (cd.campaign_recurrence_mode === 'evergreen' || cd.campaign_recurrence_mode === 'one_time')
    ? cd.campaign_recurrence_mode
    : ((ST.campaignRecurrenceMode === 'evergreen' || ST.campaignRecurrenceMode === 'one_time') ? ST.campaignRecurrenceMode : '');
  if (hasManualRecurrence && existingRecMode) {
    cd.campaign_recurrence_mode = existingRecMode;
    ST.campaignRecurrenceMode = existingRecMode;
  } else if (cd.campaign_recurrence_mode !== 'evergreen' && cd.campaign_recurrence_mode !== 'one_time') {
    const inferredRec = (Engine && typeof Engine.inferCampaignRecurrenceMode === 'function')
      ? Engine.inferCampaignRecurrenceMode({
          rawText: ST.brainDumpText || '',
          title: (v.linkScanResult && v.linkScanResult.title) || '',
          description: (v.linkScanResult && v.linkScanResult.description) || '',
          rawBodySnippet: (v.linkScanResult && v.linkScanResult.rawBodySnippet) || '',
          industryTopic: s.industryTopic || ST.subIndustry || '',
          detectedOfferName: (cd.core_offer && cd.core_offer.name) || s.detectedOfferName || '',
          confirmedScanSummary: v.confirmedScanSummary || s.confirmedScanSummary || ''
        })
      : (s.campaign_recurrence_mode === 'one_time' ? 'one_time' : 'evergreen');
    cd.campaign_recurrence_mode = inferredRec;
    ST.campaignRecurrenceMode = inferredRec;
  } else {
    ST.campaignRecurrenceMode = cd.campaign_recurrence_mode;
  }

  // 스캔/직접입력 텍스트에 구체 판매가(예: 20만원, 49,000원, 무료)가 있으면 객단가 자동 추출
  if (cd.core_offer && (cd.core_offer.actual_ticket_price_krw === undefined || cd.core_offer.actual_ticket_price_krw === null)) {
    const rawScanText = [
      String(s.detectedPriceText || ''),
      String(ST.brainDumpText || ''),
      String((v.linkScanResult && v.linkScanResult.rawBodySnippet) || ''),
      String(cd.core_offer.price_band || '')
    ].join(' ');
    const explicitM = rawScanText.match(/(?:무료\s*(?:행사|특강|웨비나|모집)|(?:\d+(?:\.\d+)?)\s*만\s*(?:\d+\s*천)?\s*원|(?:\d{1,3}(?:,\d{3})+|\d{4,7})\s*원)/);
    if (explicitM && Engine && typeof Engine.parseActualTicketPriceKrw === 'function') {
      const p = Engine.parseActualTicketPriceKrw(explicitM[0]);
      if (p && p.parsed) {
        cd.core_offer.actual_ticket_price_krw = p.amount;
        ST.roasUnitPriceWon = p.amount;
      }
    }
  }
}

/* ── [V10.5-1 과제 2 분기 A] 비상품 콘텐츠(코미디·일상·정보 영상 등) 지능형 역질문 카드 ── */
function renderStep1NonCommercialReverseCard(sumObj) {
  const s = sumObj || {};
  const v = ensureV90State();
  const cd = v.coreDraft;
  v.step1ReverseMode = true;
  v.linkSummaryGateLocked = true;
  v.persuasionActive = false;
  v.persuasionTurn = 1;
  v.maxReachedTurn = Math.max(Number(v.maxReachedTurn) || 1, 1);
  // 비상품 콘텐츠 주제를 최종 유료 상품명에 절대 자동 복붙하지 않음
  if (cd.core_offer && cd.core_offer.name === s.industryTopic) {
    cd.core_offer.name = '';
  }
  const srcMap = { naver_blog: '네이버 블로그', youtube: '유튜브', web: '웹페이지', instagram: '인스타그램', direct_text: '직접 입력', example: '예시 선택', sector_preset: '업종 선택' };
  const srcLabel = srcMap[s.sourceType] || '참고 링크';
  const topicText = s.industryTopic || '흥미로운 콘텐츠';
  const pickedDirId = v.step1ReverseDirId || '';
  const currentOfferVal = String((cd.core_offer && cd.core_offer.name) || '').trim();

  const cardHtml =
    '<div class="ib-v90-card ib-focus-card is-summary-gate" id="ib-step1-reverse-question-card" data-step="1" data-commercial-branch="non_commercial" data-gate-locked="1">' +
      '<div class="ib-focus-head">' +
        '<div class="ib-focus-head-left">' +
          '<button type="button" class="ib-v104-icon-back-btn is-sm" id="btn-summary-back-icon" aria-label="다시 입력" title="다시 입력">←</button>' +
          '<span class="ib-v90-badge">🎯 1/4 · 목표 상품 &amp; 행동</span>' +
        '</div>' +
        '<span class="ib-v90-source-tag">' + esc(srcLabel) + '</span>' +
      '</div>' +
      '<div class="ib-v105-content-banner" id="ib-reverse-detected-summary">' +
        '링크를 분석해 보니 <strong>' + esc(topicText) + '</strong> 콘텐츠네요!' +
      '</div>' +
      '<h3 class="ib-focus-title">이 콘텐츠를 본 사람들에게 최종적으로 안내하거나 판매하고 싶은 상품·서비스(또는 모집 목표)가 무엇인가요?</h3>' +
      '<p class="ib-focus-sub">아래 빠른 방향을 고르시거나, 카드 입력칸·하단 채팅창에 실제 연결할 상품·목표를 편하게 적어주세요.</p>' +
      '<div class="ib-v90-chip-grid" id="ib-reverse-direction-grid">' +
        V105_REVERSE_DIRECTION_CHIPS.map(dc =>
          '<button type="button" class="ib-v90-chip' + (pickedDirId === dc.id ? ' is-selected' : '') + '" data-reverse-dir="' + esc(dc.id) + '">' +
            '<span class="ib-chip-chk" aria-hidden="true">✓</span>' +
            dc.icon + ' ' + esc(dc.label) +
          '</button>'
        ).join('') +
      '</div>' +
      '<div class="ib-v105-section-block">' +
        '<label class="ib-v90-field-lbl" for="ib-step1-reverse-offer-input">연결할 상품·서비스 또는 모집 목표</label>' +
        '<input type="text" class="ib-v90-input" id="ib-step1-reverse-offer-input" value="' + esc(currentOfferVal) + '" placeholder="예: 초등 사고력 수학 온라인 특강 / Y2K 굿즈 스마트스토어">' +
      '</div>' +
      '<button type="button" class="ib-v105-next-btn" id="btn-step1-reverse-confirm"' + (currentOfferVal ? '' : ' disabled') + '>이 상품·목표로 가격대·행동 확인하기 →</button>' +
    '</div>';

  mountV90CardInChatStream('summary-gate', cardHtml, { activeStep: 1 });
  renderStrategyAssemblyBar();
  renderBottomSheetUniversalInterviewChat('보기에 없거나 수정·설명할 내용을 여기에 편하게 적어주세요');
  resetActiveStageScrollTop();

  const card = $('#ib-step1-reverse-question-card');
  if (!card) return;
  const backBtn = $('#btn-summary-back-icon');
  const inpEl = $('#ib-step1-reverse-offer-input');
  const confirmBtn = $('#btn-step1-reverse-confirm');

  if (backBtn) backBtn.onclick = () => resetV90LinkSummary();

  const syncConfirmBtnState = () => {
    const hasText = !!(inpEl && String(inpEl.value || '').trim().length >= 2);
    if (confirmBtn) confirmBtn.disabled = !hasText;
  };

  $$('[data-reverse-dir]', card).forEach(btn => {
    btn.onclick = () => {
      const dirId = btn.getAttribute('data-reverse-dir');
      v.step1ReverseDirId = dirId;
      const meta = V105_REVERSE_DIRECTION_CHIPS.find(x => x.id === dirId);
      $$('[data-reverse-dir]', card).forEach(b => b.classList.toggle('is-selected', b === btn));
      if (meta) {
        const actChip = V102_DESIRED_ACTION_CHIPS.find(c => c.id === meta.actionId);
        cd.desired_customer_action = meta.actionId;
        cd.desired_customer_action_label = actChip ? actChip.label : meta.label;
        const tier = (Engine && typeof Engine.resolveOfferPriceTier === 'function')
          ? Engine.resolveOfferPriceTier(meta.priceBand, cd.track_type)
          : '';
        cd.core_offer = Object.assign({}, cd.core_offer || {}, {
          price_band: meta.priceBand,
          price_tier: tier
        });
      }
      if (inpEl) inpEl.focus();
      syncConfirmBtnState();
    };
  });

  if (inpEl) {
    inpEl.oninput = () => syncConfirmBtnState();
  }
  if (confirmBtn) {
    confirmBtn.onclick = () => {
      const val = inpEl ? String(inpEl.value || '').trim() : '';
      if (val.length < 2) {
        showBotToast('안내하거나 판매하실 상품·서비스 또는 모집 목표를 입력해 주세요.');
        if (inpEl) inpEl.focus();
        return;
      }
      resolveStep1ReverseOffer(val, { fromChat: false });
    };
  }
}

function resolveStep1ReverseOffer(rawOfferText, opts) {
  opts = opts || {};
  const v = ensureV90State();
  const cd = v.coreDraft;
  const offerText = String(rawOfferText || '').trim();
  if (!offerText) return null;

  if (!v.linkSummaryPending) {
    v.linkSummaryPending = {
      sourceType: 'web',
      industryTopic: offerText,
      targetCustomer: offerText + '에 관심 있는 고객',
      recommendedTrack: 'consult_visit',
      recommendedTrackLabel: '맞춤 신뢰 누적 및 자연스러운 신청 유도',
      has_clear_commercial_offer: true
    };
  }

  const s = v.linkSummaryPending;
  const dirMeta = V105_REVERSE_DIRECTION_CHIPS.find(x => x.id === v.step1ReverseDirId) || null;
  let inferredAction = (dirMeta && dirMeta.actionId) || cd.desired_customer_action || 'direct_purchase';
  let inferredPrice = (dirMeta && dirMeta.priceBand) || (cd.core_offer && cd.core_offer.price_band) || '30~100만 원대';
  if (/무료|구독|소식|알림|모집/.test(offerText)) {
    inferredPrice = '무료·참여/모집';
  } else if (/1\s*:\s*1|상담|문의|코칭|진단/.test(offerText)) {
    inferredAction = 'consult_inquiry';
    if (!dirMeta) inferredPrice = '상담 후 견적';
  } else if (/설명회|특강|라이브|웨비나|세미나/.test(offerText)) {
    inferredAction = 'event_attendance';
  } else if (/매장|방문|예약|지점/.test(offerText)) {
    inferredAction = 'store_visit';
  }
  const matchedAct = V102_DESIRED_ACTION_CHIPS.find(c => c.id === inferredAction) || V102_DESIRED_ACTION_CHIPS[0];
  cd.desired_customer_action = matchedAct.id;
  cd.desired_customer_action_label = matchedAct.label;
  const tier = (Engine && typeof Engine.resolveOfferPriceTier === 'function')
    ? Engine.resolveOfferPriceTier(inferredPrice, cd.track_type)
    : 'high_ticket_30_100m';
  cd.core_offer = {
    name: offerText,
    price_band: inferredPrice,
    price_tier: tier,
    summary: offerText + ' (' + inferredPrice + ')'
  };

  s.has_clear_commercial_offer = true;
  s.detectedOfferName = offerText;
  s.recommendedAction = matchedAct.id;
  s.recommendedPriceBand = inferredPrice;
  s.resolvedCommercialOffer = offerText;
  s.confirmedScanSummary = [
    '업종·주제: ' + s.industryTopic,
    '연결 상품·목표: ' + offerText,
    '주요 타깃: ' + (s.targetCustomer || (offerText + ' 관심 고객')),
    '추천 설득 방향: ' + formatFriendlyPersuasionDirection(s.recommendedTrackLabel || '')
  ].join('\n');

  if (!v.recurrenceManual && !ST.campaignRecurrenceManual && Engine && typeof Engine.inferCampaignRecurrenceMode === 'function') {
    const revRec = Engine.inferCampaignRecurrenceMode({
      rawText: offerText,
      industryTopic: s.industryTopic || '',
      desired_customer_action: matchedAct.id
    });
    cd.campaign_recurrence_mode = revRec;
    ST.campaignRecurrenceMode = revRec;
  }

  v.step1ReverseMode = false;
  v.linkSummaryGateLocked = true;
  renderStep1CommercialOfferCard(s);
  showBotToast('연결할 상품을 반영했어요! 행동과 가격대를 확인한 뒤 [다음 →]을 눌러주세요.');
  return s;
}

/* ── [V10.5-1 과제 2 분기 B] 상업 링크(또는 목표 입력 완료) 스마트 제안 & 수동 확인 카드 ── */
function buildV90LinkSummaryGateInnerHtml(sumObj) {
  const s = sumObj || {};
  const v = ensureV90State();
  const cd = v.coreDraft;
  ensureV105Step1Defaults(s);

  const srcMap = { naver_blog: '네이버 블로그', youtube: '유튜브', web: '웹페이지', instagram: '인스타그램', direct_text: '직접 입력', example: '예시 선택', sector_preset: '업종 선택' };
  const srcLabel = srcMap[s.sourceType] || '참고 링크';
  const cleanDir = formatFriendlyPersuasionDirection(s.recommendedTrackLabel || '');
  const offerName = (cd.core_offer && cd.core_offer.name) || s.detectedOfferName || s.industryTopic || '';
  const priceOptions = V94_PRICE_BAND_OPTIONS.slice();
  const initPrice = (cd.core_offer && cd.core_offer.price_band) || '30만원';
  const initTier = (cd.core_offer && cd.core_offer.price_tier) || '';
  const isQuoteInit = !!(
    (cd.core_offer && cd.core_offer.is_custom_quote === true) ||
    initPrice === '상담 후 견적' ||
    (initTier === 'custom_quote' && !(cd.core_offer && typeof cd.core_offer.actual_ticket_price_krw === 'number'))
  );
  const legacyBandAmountMap = {
    '무료·참여/모집': 0,
    '0원(무료·모집)': 0,
    '1~10만 원대': 50000,
    '10~30만 원대': 200000,
    '30~100만 원대': 300000,
    '100만 원 이상': 1000000
  };
  let initActualKrw = (cd.core_offer && typeof cd.core_offer.actual_ticket_price_krw === 'number' && Number.isFinite(cd.core_offer.actual_ticket_price_krw))
    ? Math.max(0, Math.round(cd.core_offer.actual_ticket_price_krw))
    : null;
  if (!isQuoteInit && initActualKrw === null) {
    const matchedInitOpt = priceOptions.find(po => !po.isQuote && po.label === initPrice);
    if (matchedInitOpt) {
      initActualKrw = matchedInitOpt.amount;
    } else if (Object.prototype.hasOwnProperty.call(legacyBandAmountMap, initPrice)) {
      initActualKrw = legacyBandAmountMap[initPrice];
    } else {
      const parsedInit = (Engine && typeof Engine.parseActualTicketPriceKrw === 'function')
        ? Engine.parseActualTicketPriceKrw(initPrice)
        : null;
      if (parsedInit && parsedInit.parsed) {
        initActualKrw = parsedInit.amount;
      }
    }
    if (initActualKrw !== null) {
      cd.core_offer = Object.assign({}, cd.core_offer || {}, {
        actual_ticket_price_krw: initActualKrw
      });
      ST.roasUnitPriceWon = initActualKrw;
    }
  }
  const initInputDisplay = isQuoteInit
    ? ''
    : (initActualKrw !== null ? (initActualKrw === 0 ? '0원' : (initActualKrw.toLocaleString('ko-KR') + '원')) : '');
  const initHintDisplay = isQuoteInit
    ? '✓ 상담 후 견적'
    : (initActualKrw !== null ? (initActualKrw === 0 ? '✓ 무료(0원)' : ('✓ ' + initActualKrw.toLocaleString('ko-KR') + '원')) : '금액 입력');

  const matchedAct = V102_DESIRED_ACTION_CHIPS.find(c => c.id === cd.desired_customer_action);
  const isCustomAct = !matchedAct && !!cd.desired_customer_action;
  const curRecurrenceMode = (cd.campaign_recurrence_mode === 'one_time' || cd.campaign_recurrence_mode === 'evergreen')
    ? cd.campaign_recurrence_mode
    : (ST.campaignRecurrenceMode === 'one_time' ? 'one_time' : 'evergreen');
  const isEventAct = curRecurrenceMode !== 'evergreen' && (cd.desired_customer_action === 'event_attendance' || curRecurrenceMode === 'one_time');
  const defaultDate = (Consult && typeof Consult.defaultFutureDateStr === 'function')
    ? Consult.defaultFutureDateStr(7)
    : '2027-01-15';
  const dtParts = String(cd.event_datetime || '').split(' ');
  const initDate = dtParts[0] || defaultDate;
  const initTime = dtParts[1] || '20:00';

  return (
    '<div class="ib-focus-head">' +
      '<div class="ib-focus-head-left">' +
        '<button type="button" class="ib-v104-icon-back-btn is-sm" id="btn-summary-back-icon" aria-label="다시 입력" title="다시 입력">←</button>' +
        '<span class="ib-v90-badge' + (s.isNonCoreCare ? ' is-care' : '') + '">🎯 1/4 · 목표 상품 &amp; 행동</span>' +
      '</div>' +
      '<span class="ib-v90-source-tag">' + esc(srcLabel) + '</span>' +
    '</div>' +
    '<div class="ib-v90-summary-list">' +
      '<div class="ib-v90-summary-row">' +
        '<div class="ib-v90-summary-lbl">① 파악한 업종·주제</div>' +
        '<div class="ib-v90-summary-val" id="ib-summary-val-topic">' + esc(s.industryTopic || '') + '</div>' +
      '</div>' +
      '<div class="ib-v90-summary-row">' +
        '<div class="ib-v90-summary-lbl">② 주요 타깃 고객</div>' +
        '<div class="ib-v90-summary-val" id="ib-summary-val-target">' + esc(s.targetCustomer || '') + '</div>' +
      '</div>' +
      '<div class="ib-v90-summary-row">' +
        '<div class="ib-v90-summary-lbl">③ 추천 설득 방향</div>' +
        '<div class="ib-v90-summary-val" id="ib-summary-val-track">' + esc(cleanDir) + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="ib-v90-edit-box" id="ib-link-summary-edit-box" hidden>' +
      '<input type="text" class="ib-v90-input" id="ib-summary-edit-topic" value="' + esc(s.industryTopic || '') + '">' +
      '<input type="text" class="ib-v90-input" id="ib-summary-edit-target" value="' + esc(s.targetCustomer || '') + '">' +
      '<input type="text" class="ib-v90-input" id="ib-summary-edit-note" placeholder="보정 내용 입력">' +
      '<button type="button" class="ib-v90-btn-primary" id="btn-ib-summary-edit-apply">반영</button>' +
    '</div>' +
    '<div class="ib-v105-section-divider"></div>' +
    '<div class="ib-v105-section-block">' +
      '<label class="ib-v90-field-lbl" id="ib-turn-b-offer-label" for="ib-turn-b-offer-name">최종 판매·모집 상품·서비스명 (직접 수정 가능)</label>' +
      '<textarea class="ib-step2-offer-textarea" id="ib-turn-b-offer-name" rows="2" placeholder="예: 초등 사고력 수학 온라인 특강 / 1:1 정책자금 컨설팅">' + esc(offerName) + '</textarea>' +
    '</div>' +
    '<div class="ib-v105-section-block">' +
      '<span class="ib-v90-field-lbl">추천 최종 행동 (선택 후 아래 [다음 →]을 눌러주세요)</span>' +
      '<div class="ib-v90-chip-grid" id="ib-step2-action-grid">' +
        V102_DESIRED_ACTION_CHIPS.map(ac =>
          '<button type="button" class="ib-v90-chip' + (cd.desired_customer_action === ac.id ? ' is-selected' : '') + '" data-ib-action="' + esc(ac.id) + '" data-ib-action-label="' + esc(ac.label) + '">' +
            '<span class="ib-chip-chk" aria-hidden="true">✓</span>' +
            ac.icon + ' ' + esc(ac.label) +
          '</button>'
        ).join('') +
        '<button type="button" class="ib-v90-chip' + (isCustomAct ? ' is-selected' : '') + '" id="btn-ib-action-custom-toggle" data-ib-action="custom">' +
          '<span class="ib-chip-chk" aria-hidden="true">✓</span>' + gmtUiIcon('pen', 14) + '<span>직접 입력</span>' +
        '</button>' +
      '</div>' +
      '<div id="ib-step2-action-custom-wrap" style="margin-top:6px"' + (isCustomAct ? '' : ' hidden') + '>' +
        '<input type="text" class="ib-v90-input" id="ib-step2-action-input" value="' + esc(isCustomAct ? (cd.desired_customer_action_label || '') : '') + '" placeholder="예: 무료 체험 후 1:1 멤버십 등록">' +
      '</div>' +
      '<div class="ib-v90-subpanel" id="ib-turn-a-datetime-wrap" style="margin-top:6px"' + (isEventAct ? '' : ' hidden') + '>' +
        '<span class="ib-v90-field-lbl">' + gmtUiIcon('calendar', 14) + '<span>설명회·행사 진행 날짜와 시간을 선택해 주세요</span></span>' +
        '<div class="ib-v90-dt-row">' +
          '<input type="date" class="ib-v90-input" id="ib-turn-a-date" value="' + esc(initDate) + '">' +
          '<input type="time" class="ib-v90-input" id="ib-turn-a-time" value="' + esc(initTime) + '">' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="ib-v105-section-block" id="ib-step1-price-section">' +
      '<label class="ib-v90-field-lbl" for="ib-turn-b-actual-price">본상품 판매가 · 객단가 (무료 행사는 0원)</label>' +
      '<div class="ib-v90-chip-grid ib-price-chip-grid" id="ib-turn-b-price-grid">' +
        priceOptions.map(po => {
          const isSel = po.isQuote
            ? isQuoteInit
            : (!isQuoteInit && initActualKrw !== null && initActualKrw === po.amount);
          return '<button type="button" class="ib-v90-chip' + (isSel ? ' is-selected' : '') + '" data-ib-price="' + esc(po.label) + '" data-ib-price-tier="' + esc(po.tier) + '"' + (po.isQuote ? ' data-ib-price-quote="1"' : (' data-ib-price-amount="' + po.amount + '"')) + '>' +
            '<span class="ib-chip-chk" aria-hidden="true">✓</span>' +
            esc(po.label) +
          '</button>';
        }).join('') +
      '</div>' +
      '<div class="ib-price-unified-input-row" id="ib-price-unified-input-row" style="display:flex;align-items:center;gap:6px;margin-top:8px">' +
        '<input type="text" inputmode="numeric" class="ib-v90-input" id="ib-turn-b-actual-price" value="' + esc(initInputDisplay) + '" placeholder="' + (isQuoteInit ? '상담 후 견적 (예상 객단가 30만원 기준)' : '예: 300,000원') + '"' + (isQuoteInit ? ' disabled data-quote-mode="1"' : '') + ' style="flex:1">' +
        '<span class="ib-actual-price-pill" id="ib-turn-b-actual-price-hint" style="font-size:11px;font-weight:800;color:#1D4ED8;white-space:nowrap">' + esc(initHintDisplay) + '</span>' +
      '</div>' +
    '</div>' +
    '<div class="ib-v105-section-block ib-recurrence-row" id="ib-step1-recurrence-row">' +
      '<span class="ib-v90-field-lbl ib-recurrence-lbl">모집 방식</span>' +
      '<div class="ib-recurrence-seg" id="ib-step1-recurrence-seg" role="group" aria-label="모집 방식">' +
        '<button type="button" class="ib-recurrence-chip' + (curRecurrenceMode === 'evergreen' ? ' is-active' : '') + '" data-recurrence-mode="evergreen" aria-pressed="' + (curRecurrenceMode === 'evergreen' ? 'true' : 'false') + '">' + gmtUiIcon('refresh', 14) + '<span>365일 상시 모집</span></button>' +
        '<button type="button" class="ib-recurrence-chip' + (curRecurrenceMode === 'one_time' ? ' is-active' : '') + '" data-recurrence-mode="one_time" aria-pressed="' + (curRecurrenceMode === 'one_time' ? 'true' : 'false') + '">' + gmtUiIcon('calendar', 14) + '<span>특정일·1회 모집</span></button>' +
      '</div>' +
    '</div>' +
    '<button type="button" class="ib-v105-next-btn" id="btn-confirm-link-summary">다음 →</button>'
  );
}

function bindV90LinkSummaryGateEvents() {
  const v = ensureV90State();
  const cd = v.coreDraft;
  const card = $('#ib-link-summary-gate');
  if (!card) return;

  const backIconBtn = $('#btn-summary-back-icon');
  const confirmBtn = $('#btn-confirm-link-summary');
  const applyEditBtn = $('#btn-ib-summary-edit-apply');
  const offerEl = $('#ib-turn-b-offer-name');
  const dtWrap = $('#ib-turn-a-datetime-wrap');
  const dIn = $('#ib-turn-a-date');
  const tIn = $('#ib-turn-a-time');
  const customActWrap = $('#ib-step2-action-custom-wrap');
  const customActIn = $('#ib-step2-action-input');

  if (backIconBtn) {
    backIconBtn.onclick = () => resetV90LinkSummary();
  }
  if (offerEl) {
    const resizeOffer = () => {
      offerEl.style.height = 'auto';
      offerEl.style.height = Math.max(58, offerEl.scrollHeight + 4) + 'px';
    };
    resizeOffer();
    offerEl.oninput = () => {
      resizeOffer();
      cd.core_offer = Object.assign({}, cd.core_offer || {}, { name: String(offerEl.value || '').trim() });
    };
  }

  const syncRecurrenceChipUi = (modeVal) => {
    const mVal = modeVal === 'one_time' ? 'one_time' : 'evergreen';
    $$('[data-recurrence-mode]', card).forEach(rb => {
      const active = rb.getAttribute('data-recurrence-mode') === mVal;
      rb.classList.toggle('is-active', active);
      rb.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  };

  $$('[data-recurrence-mode]', card).forEach(rBtn => {
    rBtn.onclick = () => {
      const picked = rBtn.getAttribute('data-recurrence-mode') === 'one_time' ? 'one_time' : 'evergreen';
      v.recurrenceManual = true;
      ST.campaignRecurrenceManual = true;
      ST.campaignRecurrenceMode = picked;
      cd.campaign_recurrence_mode = picked;
      syncRecurrenceChipUi(picked);
      if (picked === 'one_time') {
        if (dtWrap) dtWrap.hidden = false;
        cd.event_datetime = ((dIn && dIn.value) || '2027-01-15') + ' ' + ((tIn && tIn.value) || '20:00');
      } else {
        if (dtWrap) dtWrap.hidden = true;
        cd.event_datetime = '';
      }
      if (Consult && typeof Consult.inferOptimalScenarioStrategyFromFuel === 'function') {
        const inf = Consult.inferOptimalScenarioStrategyFromFuel(cd);
        cd.track_type = inf.recommended_track_type;
        cd.inferred_scenario_strategy = inf;
      }
    };
  });

  // V10.5-1 과제 3: 모든 보기·칩 탭 시 선택 인지(✓)만 켜고 절대 자동 화면 넘김 금지!
  $$('[data-ib-action]', card).forEach(btn => {
    btn.onclick = () => {
      const aId = btn.getAttribute('data-ib-action');
      const aLbl = btn.getAttribute('data-ib-action-label') || '';
      $$('[data-ib-action]', card).forEach(b => b.classList.toggle('is-selected', b === btn));
      const isLockedRec = !!(v.recurrenceManual || ST.campaignRecurrenceManual);
      if (aId === 'event_attendance') {
        cd.desired_customer_action = aId;
        cd.desired_customer_action_label = aLbl;
        if (!isLockedRec) {
          cd.campaign_recurrence_mode = 'one_time';
          ST.campaignRecurrenceMode = 'one_time';
          syncRecurrenceChipUi('one_time');
        }
        if (cd.campaign_recurrence_mode !== 'evergreen') {
          if (dtWrap) dtWrap.hidden = false;
          cd.event_datetime = ((dIn && dIn.value) || '2027-01-15') + ' ' + ((tIn && tIn.value) || '20:00');
        } else {
          if (dtWrap) dtWrap.hidden = true;
          cd.event_datetime = '';
        }
        if (customActWrap) customActWrap.hidden = true;
      } else if (aId === 'custom') {
        if (dtWrap && cd.campaign_recurrence_mode !== 'one_time') dtWrap.hidden = true;
        if (customActWrap) customActWrap.hidden = false;
        if (cd.campaign_recurrence_mode !== 'one_time') cd.event_datetime = '';
        if (customActIn) customActIn.focus();
      } else {
        cd.desired_customer_action = aId;
        cd.desired_customer_action_label = aLbl;
        if (!isLockedRec) {
          const reInferred = (Engine && typeof Engine.inferCampaignRecurrenceMode === 'function')
            ? Engine.inferCampaignRecurrenceMode({
                rawText: ST.brainDumpText || '',
                industryTopic: (v.linkSummaryPending && v.linkSummaryPending.industryTopic) || '',
                detectedOfferName: (cd.core_offer && cd.core_offer.name) || ''
              })
            : 'evergreen';
          cd.campaign_recurrence_mode = reInferred;
          ST.campaignRecurrenceMode = reInferred;
          syncRecurrenceChipUi(reInferred);
        }
        if (cd.campaign_recurrence_mode !== 'one_time') {
          cd.event_datetime = '';
          if (dtWrap) dtWrap.hidden = true;
        }
        if (customActWrap) customActWrap.hidden = true;
      }
      if (Consult && typeof Consult.inferOptimalScenarioStrategyFromFuel === 'function') {
        const inf = Consult.inferOptimalScenarioStrategyFromFuel(cd);
        cd.track_type = inf.recommended_track_type;
        cd.inferred_scenario_strategy = inf;
      }
    };
  });
  if (dIn) dIn.onchange = () => { cd.event_datetime = (dIn.value || '') + ' ' + ((tIn && tIn.value) || '20:00'); };
  if (tIn) tIn.onchange = () => { cd.event_datetime = ((dIn && dIn.value) || '') + ' ' + (tIn.value || '20:00'); };
  if (customActIn) {
    customActIn.oninput = () => {
      const val = String(customActIn.value || '').trim();
      cd.desired_customer_action = val || 'custom';
      cd.desired_customer_action_label = val;
    };
  }

  const actualPriceIn = $('#ib-turn-b-actual-price');
  const actualPriceHint = $('#ib-turn-b-actual-price-hint');
  const priceInputRow = $('#ib-price-unified-input-row', card);
  const syncActualPriceHint = (amt, isQuoteMode) => {
    if (!actualPriceHint) return;
    if (isQuoteMode) {
      actualPriceHint.textContent = '✓ 상담 후 견적';
      return;
    }
    if (typeof amt === 'number' && Number.isFinite(amt) && amt >= 0) {
      actualPriceHint.textContent = amt === 0 ? '✓ 무료(0원)' : ('✓ ' + amt.toLocaleString('ko-KR') + '원');
    } else {
      actualPriceHint.textContent = '금액 입력';
    }
  };
  const syncPriceChipsByAmount = (amt, isQuoteMode) => {
    $$('[data-ib-price]', card).forEach(b => {
      if (isQuoteMode) {
        b.classList.toggle('is-selected', b.getAttribute('data-ib-price-quote') === '1');
      } else if (typeof amt === 'number' && Number.isFinite(amt)) {
        const chipAmt = b.getAttribute('data-ib-price-amount');
        b.classList.toggle('is-selected', chipAmt !== null && Number(chipAmt) === amt);
      } else {
        b.classList.remove('is-selected');
      }
    });
  };

  $$('[data-ib-price]', card).forEach(btn => {
    btn.onclick = () => {
      const val = btn.getAttribute('data-ib-price');
      const tier = btn.getAttribute('data-ib-price-tier') || ((Engine && typeof Engine.resolveOfferPriceTier === 'function') ? Engine.resolveOfferPriceTier(val, cd.track_type) : '');
      const isQuote = btn.getAttribute('data-ib-price-quote') === '1';
      const curName = (offerEl && String(offerEl.value || '').trim()) || (cd.core_offer && cd.core_offer.name) || '';
      if (isQuote) {
        cd.core_offer = {
          name: curName,
          price_band: '상담 후 견적',
          price_tier: 'custom_quote',
          is_custom_quote: true,
          actual_ticket_price_krw: 300000,
          summary: curName + ' (상담 후 견적)'
        };
        ST.roasUnitPriceWon = 300000;
        if (actualPriceIn) {
          actualPriceIn.disabled = true;
          actualPriceIn.setAttribute('data-quote-mode', '1');
          actualPriceIn.value = '';
          actualPriceIn.placeholder = '상담 후 견적 (예상 객단가 30만원 기준)';
        }
        syncPriceChipsByAmount(null, true);
        syncActualPriceHint(null, true);
        return;
      }
      const amtAttr = btn.getAttribute('data-ib-price-amount');
      const resolvedAmt = amtAttr !== null ? Math.max(0, Math.round(Number(amtAttr) || 0)) : 0;
      cd.core_offer = {
        name: curName,
        price_band: val,
        price_tier: tier,
        is_custom_quote: false,
        actual_ticket_price_krw: resolvedAmt,
        summary: curName + ' (' + val + ')'
      };
      ST.roasUnitPriceWon = resolvedAmt;
      if (actualPriceIn) {
        actualPriceIn.disabled = false;
        actualPriceIn.removeAttribute('data-quote-mode');
        actualPriceIn.placeholder = '예: 300,000원';
        actualPriceIn.value = resolvedAmt === 0 ? '0원' : (resolvedAmt.toLocaleString('ko-KR') + '원');
      }
      syncPriceChipsByAmount(resolvedAmt, false);
      syncActualPriceHint(resolvedAmt, false);
    };
  });
  if (priceInputRow && actualPriceIn) {
    priceInputRow.onclick = () => {
      if (actualPriceIn.disabled) {
        actualPriceIn.disabled = false;
        actualPriceIn.removeAttribute('data-quote-mode');
        actualPriceIn.placeholder = '예: 300,000원';
        syncPriceChipsByAmount(null, false);
        syncActualPriceHint(null, false);
        if (cd.core_offer) cd.core_offer.is_custom_quote = false;
        actualPriceIn.focus();
      }
    };
  }
  if (actualPriceIn) {
    actualPriceIn.oninput = () => {
      const raw = String(actualPriceIn.value || '').trim();
      if (!raw) {
        if (cd.core_offer) {
          delete cd.core_offer.actual_ticket_price_krw;
          cd.core_offer.is_custom_quote = false;
        }
        syncPriceChipsByAmount(null, false);
        syncActualPriceHint(null, false);
        return;
      }
      const parsed = (Engine && typeof Engine.parseActualTicketPriceKrw === 'function')
        ? Engine.parseActualTicketPriceKrw(raw)
        : null;
      const digitsOnly = raw.replace(/[^\d]/g, '');
      const fallbackNum = digitsOnly ? parseInt(digitsOnly, 10) : NaN;
      const resolvedAmt = (parsed && parsed.parsed)
        ? parsed.amount
        : (Number.isFinite(fallbackNum) ? fallbackNum : NaN);
      if (Number.isFinite(resolvedAmt) && resolvedAmt >= 0) {
        const clampedAmt = Math.min(999999999, Math.round(resolvedAmt));
        const matchedOpt = V94_PRICE_BAND_OPTIONS.find(po => !po.isQuote && po.amount === clampedAmt);
        const nextBand = matchedOpt ? matchedOpt.label : (clampedAmt === 0 ? '0원(무료·모집)' : (clampedAmt.toLocaleString('ko-KR') + '원'));
        const nextTier = matchedOpt
          ? matchedOpt.tier
          : (clampedAmt === 0 ? 'free_participation' : ((Engine && typeof Engine.resolveOfferPriceTier === 'function') ? Engine.resolveOfferPriceTier(nextBand, cd.track_type) : 'custom_direct'));
        cd.core_offer = Object.assign({}, cd.core_offer || {}, {
          actual_ticket_price_krw: clampedAmt,
          price_band: nextBand,
          price_tier: nextTier,
          is_custom_quote: false
        });
        ST.roasUnitPriceWon = clampedAmt;
        syncPriceChipsByAmount(clampedAmt, false);
        syncActualPriceHint(clampedAmt, false);
      } else {
        syncPriceChipsByAmount(null, false);
      }
    };
  }

  if (confirmBtn) {
    confirmBtn.onclick = () => {
      if (confirmBtn.disabled) return;
      const curOffer = (offerEl && String(offerEl.value || '').trim()) || (cd.core_offer && cd.core_offer.name) || '';
      if (!curOffer) {
        showBotToast('최종 판매·모집 상품·서비스명을 입력해 주세요.');
        if (offerEl) offerEl.focus();
        return;
      }
      if (customActWrap && !customActWrap.hidden && customActIn && !customActIn.value.trim()) {
        showBotToast('고객에게 유도할 최종 행동을 입력해 주세요.');
        customActIn.focus();
        return;
      }
      captureCurrentV90TurnDraft();
      confirmBtn.disabled = true;
      confirmBtn.classList.add('is-btn-loading');
      confirmV90LinkSummary();
    };
  }
  if (applyEditBtn) {
    applyEditBtn.onclick = () => applyV90LinkSummaryEdit();
  }
}

function renderStep1CommercialOfferCard(sumObj) {
  const v = ensureV90State();
  v.step1ReverseMode = false;
  v.linkSummaryGateLocked = true;
  v.persuasionActive = false;
  v.persuasionTurn = 1;
  v.maxReachedTurn = Math.max(Number(v.maxReachedTurn) || 1, 1);
  const gateHtml =
    '<div class="ib-v90-card ib-focus-card is-summary-gate" id="ib-link-summary-gate" data-step="1" data-commercial-branch="commercial" data-gate-locked="1">' +
      buildV90LinkSummaryGateInnerHtml(sumObj) +
    '</div>';
  mountV90CardInChatStream('summary-gate', gateHtml, { activeStep: 1 });
  bindV90LinkSummaryGateEvents();
  renderStrategyAssemblyBar();
  renderBottomSheetUniversalInterviewChat('보기에 없거나 수정·설명할 내용을 여기에 편하게 적어주세요');
  resetActiveStageScrollTop();
}

function applyV90ChatDirectSummaryEdit(userText) {
  const v = ensureV90State();
  const note = String(userText || '').trim();
  if (!v.linkSummaryPending || !note) return null;

  if (/1\s*:\s*1|방문\s*상담|상담\s*유도|상담이야/.test(note)) {
    v.linkSummaryPending.recommendedTrack = 'consult_visit';
    v.linkSummaryPending.recommendedTrackLabel = '상시 1:1·방문 상담 유도 후 72시간 클로징';
    v.linkSummaryPending.isNonCoreCare = false;
    v.coreDraft.desired_customer_action = 'consult_inquiry';
    v.coreDraft.desired_customer_action_label = '1:1 상담·문의 남기기';
  } else if (/라이브|웨비나|설명회|특강/.test(note)) {
    v.linkSummaryPending.recommendedTrack = 'webinar_event';
    v.linkSummaryPending.recommendedTrackLabel = '라이브/설명회 유도 후 72시간 클로징';
    v.linkSummaryPending.isNonCoreCare = false;
    v.coreDraft.desired_customer_action = 'event_attendance';
    v.coreDraft.desired_customer_action_label = '특정 날짜 설명회·행사 참석';
  } else if (/바로\s*판매|직결|구매/.test(note)) {
    v.linkSummaryPending.recommendedTrack = 'direct_offer';
    v.linkSummaryPending.recommendedTrackLabel = '혜택 경험 → 신뢰 증거 → 72시간 직결 구매';
    v.linkSummaryPending.isNonCoreCare = false;
    v.coreDraft.desired_customer_action = 'direct_purchase';
    v.coreDraft.desired_customer_action_label = '상품·프로그램 바로 신청';
  } else if (/사후\s*관리|재방문|소개|동네\s*매장|긴급/.test(note)) {
    v.linkSummaryPending.recommendedTrack = 'care_referral';
    v.linkSummaryPending.recommendedTrackLabel = '이용 후 만족도 체크 → 정기 점검 → 지인 소개·재방문 쿠폰';
    v.linkSummaryPending.isNonCoreCare = true;
    v.coreDraft.desired_customer_action = 'revisit_referral';
    v.coreDraft.desired_customer_action_label = '기존 고객 재방문·지인 소개';
  }

  if (Engine && typeof Engine.parseActualTicketPriceKrw === 'function') {
    const parsedNotePrice = Engine.parseActualTicketPriceKrw(note);
    if (parsedNotePrice && parsedNotePrice.parsed && /(?:원|만|무료|가격|객단가|수강료|판매가)/.test(note)) {
      v.coreDraft.core_offer = Object.assign({}, v.coreDraft.core_offer || {}, {
        actual_ticket_price_krw: parsedNotePrice.amount,
        price_band: parsedNotePrice.amount === 0 ? '무료·참여/모집' : note,
        price_tier: parsedNotePrice.amount === 0 ? 'free_participation' : Engine.resolveOfferPriceTier(note, v.coreDraft.track_type)
      });
      ST.roasUnitPriceWon = parsedNotePrice.amount;
    }
  }
  if (/타깃|대상|고객은|고객이|대상은/.test(note)) {
    const cleanedTarget = note.replace(/^(?:주요\s*)?(?:타깃|대상|고객)(?:은|는|이|가)?\s*/g, '').trim();
    if (cleanedTarget) v.linkSummaryPending.targetCustomer = shortLine(cleanedTarget, 48);
  } else {
    const baseTopic = String(v.linkSummaryPending.industryTopic || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
    v.linkSummaryPending.industryTopic = shortLine(baseTopic ? (baseTopic + ' · ' + note) : note, 58);
    if (!v.coreDraft.core_offer || !v.coreDraft.core_offer.name || v.coreDraft.core_offer.name === baseTopic) {
      v.coreDraft.core_offer = Object.assign({}, v.coreDraft.core_offer || {}, { name: shortLine(note, 48) });
    }
  }

  if (!v.recurrenceManual && !ST.campaignRecurrenceManual && Engine && typeof Engine.inferCampaignRecurrenceMode === 'function') {
    const noteRec = Engine.inferCampaignRecurrenceMode(note);
    if (noteRec === 'one_time' || /365일|상시\s*모집|연중/.test(note)) {
      const nextRec = /365일|상시\s*모집|연중/.test(note) ? 'evergreen' : 'one_time';
      v.coreDraft.campaign_recurrence_mode = nextRec;
      ST.campaignRecurrenceMode = nextRec;
    }
  }

  v.linkSummaryPending.recommendedTrackLabel = formatFriendlyPersuasionDirection(v.linkSummaryPending.recommendedTrackLabel);
  v.linkSummaryPending._editedByChat = true;
  v.linkSummaryPending.confirmedScanSummary = [
    '업종·주제: ' + v.linkSummaryPending.industryTopic,
    '주요 타깃: ' + v.linkSummaryPending.targetCustomer,
    '추천 설득 방향: ' + v.linkSummaryPending.recommendedTrackLabel
  ].join('\n');
  v.linkSummaryEditing = false;

  const gateCard = $('#ib-link-summary-gate');
  if (gateCard) {
    gateCard.innerHTML = buildV90LinkSummaryGateInnerHtml(v.linkSummaryPending);
    bindV90LinkSummaryGateEvents();
  }
  const capRes1 = checkAndAnnounceOverSeriesCap(note, { hostEl: $('#ib-link-summary-gate') });
  renderBottomSheetUniversalInterviewChat('보기에 없거나 수정·설명할 내용을 여기에 편하게 적어주세요');
  if (!capRes1 || !capRes1.exceeded) {
    showBotToast('말씀하신 내용을 1단계 설계에 바로 반영했어요!');
  }
  return v.linkSummaryPending;
}

function handleV105UniversalChatInput(userText) {
  const v = ensureV90State();
  const cd = v.coreDraft;
  const note = String(userText || '').trim();
  if (!note) return null;
  const capRes = checkAndAnnounceOverSeriesCap(note);
  const turn = Number(v.persuasionTurn) || 2;

  if (turn === 2) {
    cd.lead_magnet = note;
    cd.lead_magnet_mode = 'free_benefit';
    cd.no_extra_lead_magnet = false;
    v.step2CustomSelected = true;
    renderStep2LandingBenefitCard();
    if (capRes && capRes.exceeded) {
      checkAndAnnounceOverSeriesCap(note, { hostEl: $('#ib-persuasion-turn-b'), silentToast: true });
    } else {
      showBotToast('말씀하신 내용을 신청페이지 첫 무료 혜택으로 반영했어요! 확인 후 [다음 →]을 눌러주세요.');
    }
    return { step: 2, lead_magnet: note, seriesCapExceeded: !!(capRes && capRes.exceeded) };
  }
  if (turn === 3) {
    if (/해피콜|전화\s*상담|유선\s*전화|전화번호\s*받/.test(note)) {
      cd.needs_phone_call = !/안\s*할|안할|생략|카톡만|필요\s*없/.test(note);
      renderStep3FormAndHappyCallCard();
      if (!capRes || !capRes.exceeded) {
        showBotToast(cd.needs_phone_call ? '전화 상담(해피콜) 수집으로 선택했어요!' : '카톡 자동 메시지만 발송으로 선택했어요!');
      }
      return { step: 3, needs_phone_call: cd.needs_phone_call, seriesCapExceeded: !!(capRes && capRes.exceeded) };
    }
    cd.qualifying_question = Object.assign({
      options: ['핵심 구성 확인', '내 상황에 맞는지 확인', '실제 사례 보기'],
      sheet_field: 'my.고민유형',
      sheet_var: '#{@my.고민유형}',
      fallback_text: '맞춤 안내'
    }, cd.qualifying_question || {}, { question: note });
    renderStep3FormAndHappyCallCard();
    if (capRes && capRes.exceeded) {
      checkAndAnnounceOverSeriesCap(note, { hostEl: $('#ib-focus-step-3'), silentToast: true });
    } else {
      showBotToast('신청폼 맞춤 질문을 반영했어요! 확인 후 [다음 →]을 눌러주세요.');
    }
    return { step: 3, question: note, seriesCapExceeded: !!(capRes && capRes.exceeded) };
  }
  if (turn === 4) {
    cd.aha_moment = note;
    const ahaIn = $('#ib-step3-aha-input');
    if (ahaIn) ahaIn.value = note;
    const card = $('#ib-persuasion-turn-c');
    if (card) {
      $$('[data-ib-aha-chip]', card).forEach(b => b.classList.remove('is-selected'));
    }
    buildCurrentCampaignCoreContext();
    if (capRes && capRes.exceeded) {
      checkAndAnnounceOverSeriesCap(note, { hostEl: card, silentToast: true });
    } else {
      showBotToast('카톡 시리즈 핵심 강점으로 반영했어요! 확인 후 [설계 결과 확인하기 →]를 눌러주세요.');
    }
    return { step: 4, aha_moment: note, seriesCapExceeded: !!(capRes && capRes.exceeded) };
  }
  return null;
}

function applyV90LinkSummaryEdit() {
  const v = ensureV90State();
  if (!v.linkSummaryPending) return;
  const topicIn = $('#ib-summary-edit-topic');
  const targetIn = $('#ib-summary-edit-target');
  const noteIn = $('#ib-summary-edit-note');
  const nextTopic = topicIn ? String(topicIn.value || '').trim() : v.linkSummaryPending.industryTopic;
  const nextTarget = targetIn ? String(targetIn.value || '').trim() : v.linkSummaryPending.targetCustomer;
  const note = noteIn ? String(noteIn.value || '').trim() : '';

  if (nextTopic) v.linkSummaryPending.industryTopic = nextTopic;
  if (nextTarget) v.linkSummaryPending.targetCustomer = nextTarget;

  if (note) {
    if (/1\s*:\s*1|방문\s*상담|상담\s*유도|상담이야/.test(note)) {
      v.linkSummaryPending.recommendedTrack = 'consult_visit';
      v.linkSummaryPending.recommendedTrackLabel = '상시 1:1·방문 상담 유도 후 72시간 클로징';
      v.linkSummaryPending.isNonCoreCare = false;
    } else if (/라이브|웨비나|설명회|특강/.test(note)) {
      v.linkSummaryPending.recommendedTrack = 'webinar_event';
      v.linkSummaryPending.recommendedTrackLabel = '라이브/설명회 유도 후 72시간 클로징';
      v.linkSummaryPending.isNonCoreCare = false;
    } else if (/바로\s*판매|직결|구매/.test(note)) {
      v.linkSummaryPending.recommendedTrack = 'direct_offer';
      v.linkSummaryPending.recommendedTrackLabel = '혜택 경험 → 신뢰 증거 → 72시간 직결 구매';
      v.linkSummaryPending.isNonCoreCare = false;
    } else if (/사후\s*관리|재방문|소개|동네\s*매장|긴급/.test(note)) {
      v.linkSummaryPending.recommendedTrack = 'care_referral';
      v.linkSummaryPending.recommendedTrackLabel = '이용 후 만족도 체크 → 정기 점검 → 지인 소개·재방문 쿠폰';
      v.linkSummaryPending.isNonCoreCare = true;
    } else {
      v.linkSummaryPending.industryTopic = shortLine(v.linkSummaryPending.industryTopic + ' (' + note + ')', 56);
    }
  }

  if (!v.recurrenceManual && !ST.campaignRecurrenceManual && Engine && typeof Engine.inferCampaignRecurrenceMode === 'function') {
    const noteRec = Engine.inferCampaignRecurrenceMode(note);
    if (noteRec === 'one_time' || /365일|상시\s*모집|연중/.test(note)) {
      const nextRec = /365일|상시\s*모집|연중/.test(note) ? 'evergreen' : 'one_time';
      v.coreDraft.campaign_recurrence_mode = nextRec;
      ST.campaignRecurrenceMode = nextRec;
    }
  }

  v.linkSummaryPending.recommendedTrackLabel = formatFriendlyPersuasionDirection(v.linkSummaryPending.recommendedTrackLabel);
  v.linkSummaryPending.confirmedScanSummary = [
    '업종·주제: ' + v.linkSummaryPending.industryTopic,
    '주요 타깃: ' + v.linkSummaryPending.targetCustomer,
    '추천 설득 방향: ' + v.linkSummaryPending.recommendedTrackLabel
  ].join('\n');
  v.linkSummaryEditing = false;

  const gateCard = $('#ib-link-summary-gate');
  if (gateCard) {
    gateCard.innerHTML = buildV90LinkSummaryGateInnerHtml(v.linkSummaryPending);
    bindV90LinkSummaryGateEvents();
  }
  showBotToast('요약 내용이 보정되었어요. 확인 후 [다음 →]을 눌러주세요.');
}

/* ── [V10.5-1 과제 4] 단계 1 확정 직후 실시간 Gemini 프록시 1회 일괄 생성 (단계 2·3·4 맞춤 연료) ── */
async function loadContextualFuelAndOpenStep2(opts) {
  opts = opts || {};
  const v = ensureV90State();
  const cd = v.coreDraft;
  const sPending = v.linkSummaryPending || {};
  const offerName = String((cd.core_offer && cd.core_offer.name) || sPending.detectedOfferName || sPending.industryTopic || ST.subIndustry || '맞춤 상품').trim();
  const targetCustomer = String(sPending.targetCustomer || (ST.phaseAConcept && ST.phaseAConcept.targetAudience) || '').trim();
  const priceBand = String((cd.core_offer && cd.core_offer.price_band) || '').trim();
  const actionId = String(cd.desired_customer_action || '').trim();
  const actionLabel = String(cd.desired_customer_action_label || '').trim();

  const fuelKey = [offerName, targetCustomer, actionId, priceBand].join('|');
  if (!opts.forceRefresh && v.contextualFuel && v.contextualFuelKey === fuelKey) {
    openV90PersuasionTurn(2, { withLiveTransition: false });
    return v.contextualFuel;
  }

  v.persuasionActive = true;
  v.persuasionTurn = 2;
  v.maxReachedTurn = Math.max(Number(v.maxReachedTurn) || 2, 2);
  v.contextualFuelLoading = true;
  renderStrategyAssemblyBar();

  const skelHtml =
    '<div class="ib-v105-skeleton-card" id="ib-v105-fuel-skeleton" role="status" aria-live="polite">' +
      '<div class="ib-v105-skel-title">✨ 방금 알려주신 <strong>' + esc(offerName) + '</strong>에 맞춰 신청페이지 혜택과 카톡 설득 포인트를 설계하고 있어요...</div>' +
      '<div class="ib-v105-skel-bar" style="width:72%"></div>' +
      '<div class="ib-v105-skel-bar is-lg"></div>' +
      '<div class="ib-v105-skel-bar is-lg"></div>' +
      '<div class="ib-v105-skel-bar" style="width:54%"></div>' +
    '</div>';
  mountV90CardInChatStream('fuel-loading', skelHtml, { activeStep: 2 });
  renderBottomSheetUniversalInterviewChat('보기에 없거나 수정·설명할 내용을 여기에 편하게 적어주세요');

  const fuelCtx = {
    coreOfferName: offerName,
    industryTopic: sPending.industryTopic || ST.subIndustry || offerName,
    targetCustomer: targetCustomer,
    desired_customer_action: actionId,
    desired_customer_action_label: actionLabel,
    priceBand: priceBand,
    confirmedScanSummary: v.confirmedScanSummary || '',
    brandName: ST.brandName || ''
  };

  let generatedFuel = null;
  try {
    if (Consult && typeof Consult.generateContextualInterviewFuelOptions === 'function') {
      generatedFuel = await Consult.generateContextualInterviewFuelOptions(fuelCtx, {
        mode: getAiMode(),
        proxyUrl: getProxyUrl(),
        token: ST.partnerToken || ST.userToken,
        userToken: ST.userToken || ST.partnerToken,
        kakao_user_id: (ST.user && ST.user.kakao_user_id) || '',
        deviceId: getDeviceId(),
        tier: (ST.quota && ST.quota.tier) || '가망고객',
        allowLiveInLocal: !!(typeof window !== 'undefined' && window.__GMT_ALLOW_LIVE_LOCAL === true)
      });
    }
  } catch (e) {}

  if (!generatedFuel || typeof generatedFuel !== 'object') {
    generatedFuel = (Consult && typeof Consult.buildDynamicContextualInterviewFuelFallback === 'function')
      ? Consult.buildDynamicContextualInterviewFuelFallback(fuelCtx)
      : {
          source: 'dynamic_fallback',
          step2_free_benefits: [
            { id: 'fb1', tag: '추천 1 · 핵심 체크 가이드', title: offerName + ' 시작 전 꼭 확인하는 핵심 기준 가이드', reason: '결정 전 꼭 필요한 기준을 무료로 제공해 첫 카톡 신청 장벽을 낮춥니다.' },
            { id: 'fb2', tag: '추천 2 · 맞춤 비교표', title: offerName + ' 내 상황에 맞는 선택 기준 비교표', reason: '가볍게 내 상황을 점검하려는 고객의 신청 전환율을 높입니다.' },
            { id: 'fb3', tag: '추천 3 · 실제 후기·미리보기', title: offerName + ' 실제 참여 후기 및 핵심 미리보기 자료', reason: '신청 전 실제 분위기와 후기를 확인하고 싶은 고객에게 효과적입니다.' }
          ],
          step3_form_question: {
            question: offerName + '에서 지금 가장 먼저 확인하고 싶은 부분은 무엇인가요?',
            options: [offerName + ' 핵심 구성과 진행 방식', '내 상황에 잘 맞는지 확인하기', '실제 후기와 변화 사례 보기', '비용·일정 안내 받기'],
            sheet_field: 'my.고민유형',
            sheet_var: '#{@my.고민유형}',
            fallback_text: '맞춤 안내'
          },
          step4_core_strengths: [
            { title: offerName + '만의 체계적인 진행 기준과 투명한 구성', sub: '실제 진행 흐름을 명확히 보여줄 때 고객의 신뢰가 열립니다.' },
            { title: '고객 눈높이에 맞춘 꼼꼼한 설명과 실제 만족 후기', sub: '비슷한 고민을 가진 분들의 솔직한 후기가 확신을 줍니다.' },
            { title: offerName + ' 신청 전·후 끝까지 챙기는 세심한 케어', sub: '시작부터 완료 후까지 믿고 맡길 수 있다는 인상을 남깁니다.' }
          ],
          step4_hesitations: [
            offerName + ' 비용 대비 기대한 만큼 만족할지 걱정',
            '시간을 내서 꾸준히 참여할 수 있을지 고민',
            '처음 접하는 입장에서 잘 맞을지 의심',
            '다른 대안과 어떤 차이가 있는지 고민'
          ]
        };
  }

  v.contextualFuelLoading = false;
  v.contextualFuel = generatedFuel;
  v.contextualFuelKey = fuelKey;

  if (generatedFuel.step3_form_question && generatedFuel.step3_form_question.question) {
    cd.qualifying_question = Object.assign({
      sheet_field: 'my.고민유형',
      sheet_var: '#{@my.고민유형}',
      fallback_text: '맞춤 안내'
    }, generatedFuel.step3_form_question);
  }
  if ((!Array.isArray(cd.objections_top2) || !cd.objections_top2.length) && Array.isArray(generatedFuel.step4_hesitations) && generatedFuel.step4_hesitations[0]) {
    cd.objections_top2 = [generatedFuel.step4_hesitations[0]];
  }

  openV90PersuasionTurn(2, { withLiveTransition: false });
  return generatedFuel;
}

function confirmV90LinkSummary() {
  const v = ensureV90State();
  const cd = v.coreDraft;
  const s = v.linkSummaryPending;
  if (!s) return null;

  captureCurrentV90TurnDraft();
  const cleanDir = formatFriendlyPersuasionDirection(s.recommendedTrackLabel || '');
  const offerFinal = String((cd.core_offer && cd.core_offer.name) || s.detectedOfferName || s.industryTopic || '').trim();
  const compressedLines = [
    '업종·주제: ' + String(s.industryTopic || '').trim(),
    '최종 상품: ' + offerFinal,
    '주요 타깃: ' + String(s.targetCustomer || '').trim(),
    '추천 설득 방향: ' + cleanDir
  ];
  if (s.author) compressedLines.push('운영 채널: ' + String(s.author).trim());
  const compressedSummary = compressedLines.slice(0, 5).join('\n');
  v.confirmedScanSummary = compressedSummary;

  const rawBodyToPurge = (v.linkScanResult && (v.linkScanResult.rawBodySnippet || v.linkScanResult.bodySnippet)) || '';
  if (v.linkScanResult) {
    delete v.linkScanResult.rawBodySnippet;
    delete v.linkScanResult.bodySnippet;
    v.linkScanResult.purgedRawBody = true;
  }

  ST.phaseAHistory = (Array.isArray(ST.phaseAHistory) ? ST.phaseAHistory : []).filter(h => {
    if (!h || !h.text) return false;
    if (rawBodyToPurge && rawBodyToPurge.length > 60 && String(h.text).indexOf(rawBodyToPurge.slice(0, 60)) !== -1) return false;
    return true;
  });
  ST.phaseAHistory.push({ role: 'assistant', text: '[확정 요약]\n' + compressedSummary });

  ST.rawInterviewLog = (Array.isArray(ST.rawInterviewLog) ? ST.rawInterviewLog : []).map(entry => {
    if (!entry || !entry.text) return entry;
    if (rawBodyToPurge && rawBodyToPurge.length > 60 && String(entry.text).indexOf(rawBodyToPurge.slice(0, 60)) !== -1) {
      return Object.assign({}, entry, { text: compressedSummary });
    }
    return entry;
  });
  ST.brainDumpText = compressedSummary;
  v.linkSummaryGateLocked = false;
  v.linkSummaryEditing = false;
  v.step1ReverseMode = false;
  v.step1Confirmed = true;

  ST.subIndustry = shortLine(offerFinal || s.industryTopic || ST.subIndustry || '맞춤 캠페인', 20);
  if (!ST.brandName && s.author) {
    ST.brandName = shortLine(s.author, 20);
    ST.partnerInfo.businessName = ST.brandName;
  }
  ST.phaseAConcept = Object.assign({}, ST.phaseAConcept || {}, {
    refinedCategory: ST.subIndustry,
    targetAudience: s.targetCustomer || '',
    coreOffer: offerFinal || s.industryTopic || ''
  });
  ST.brainBriefing = Consult.localAnalyzeBrainDump(compressedSummary, {
    subIndustry: ST.subIndustry,
    sectorId: ST.sectorId
  });
  ensureV105Step1Defaults(s);
  if (offerFinal) {
    cd.core_offer = Object.assign({}, cd.core_offer || {}, {
      name: offerFinal,
      summary: offerFinal + ((cd.core_offer && cd.core_offer.price_band) ? (' (' + cd.core_offer.price_band + ')') : '')
    });
  }
  // 단계 1이 새로 확정되면 단계 2 무료 혜택 기본값을 새 상품 맞춤 연료로 채우도록 초기화(사용자가 수동 수정 전)
  if (!v.step2Confirmed) {
    cd.lead_magnet = '';
  }

  loadContextualFuelAndOpenStep2();
  return { confirmedScanSummary: compressedSummary, purged: true };
}

function reopenV90LinkSummaryGateFromBack() {
  const v = ensureV90State();
  v.persuasionActive = false;
  v.persuasionTurn = 1;
  if (v.linkSummaryPending) {
    if (v.linkSummaryPending.has_clear_commercial_offer === false && !(v.coreDraft && v.coreDraft.core_offer && v.coreDraft.core_offer.name)) {
      renderStep1NonCommercialReverseCard(v.linkSummaryPending);
    } else {
      renderStep1CommercialOfferCard(v.linkSummaryPending);
    }
    return true;
  }
  setChatStreamFocusMode(false);
  renderStrategyAssemblyBar();
  renderBottomSheetPhaseAInput('input');
  revealBottomSheet(true);
  const ta = $('#brain-dump-textarea');
  if (ta) ta.focus();
  return false;
}

function resetV90LinkSummary() {
  const v = ensureV90State();
  v.linkScanRawUrl = '';
  v.linkScanResult = null;
  v.linkSummaryPending = null;
  v.linkSummaryGateLocked = false;
  v.linkSummaryEditing = false;
  v.linkThinFallbackActive = false;
  v.step1ReverseMode = false;
  v.step1Confirmed = false;
  v.step2Confirmed = false;
  v.step3Confirmed = false;
  v.recurrenceManual = false;
  ST.campaignRecurrenceManual = false;
  if (v.coreDraft) v.coreDraft.campaign_recurrence_mode = '';
  v.contextualFuel = null;
  v.contextualFuelKey = '';
  v.confirmedScanSummary = '';
  v.persuasionActive = false;
  v.persuasionTurn = 0;
  removeAllV90CardSlots();
  const stackEl = $('#ib-focus-completed-stack');
  if (stackEl) stackEl.innerHTML = '';
  setChatStreamFocusMode(false);
  appendUserChatBubble('🔄 링크·소개를 다시 입력할게요');
  appendBotChatSequence([
    '알겠습니다! 링크 내용은 비워두었어요. 운영 중인 블로그·유튜브·홈페이지 링크를 붙여넣으시거나, 어떤 고객에게 무엇을 안내·판매하시는지 1~2줄로 편하게 적어주세요.'
  ], { instant: true }).then(() => {
    renderStrategyAssemblyBar();
    renderBottomSheetPhaseAInput('input');
    revealBottomSheet(true);
    const ta = $('#brain-dump-textarea');
    if (ta) ta.focus();
  });
}

async function runV90ReferenceLinkScan(detectedUrl, rawInput) {
  const v = ensureV90State();
  const ta = $('#brain-dump-textarea');
  if (ta) {
    ta.value = '';
    syncGeminiChatBarHeight(ta, $('#gemini-chat-bar'), $('#btn-gemini-send'));
  }
  ST.isSending = true;
  ST.phaseAHasSubmitted = true;
  v.linkScanRawUrl = detectedUrl;
  v.linkThinFallbackActive = false;
  v.step1ReverseMode = false;
  v.step1Confirmed = false;
  v.step2Confirmed = false;
  v.step3Confirmed = false;
  v.recurrenceManual = false;
  ST.campaignRecurrenceManual = false;
  v.contextualFuel = null;
  v.contextualFuelKey = '';
  v.coreDraft.campaign_recurrence_mode = '';
  v.coreDraft.core_offer = { name: '', price_band: '', price_tier: '', summary: '' };
  v.coreDraft.lead_magnet = '';
  v.coreDraft.desired_customer_action = '';
  v.coreDraft.desired_customer_action_label = '';

  appendUserChatBubble(rawInput || detectedUrl);
  hideBottomSheet();

  showLiveProgressBubble([
    '🔍 보내주신 링크 페이지를 열고 있어요...',
    '📖 핵심 서비스와 고객 정보를 읽고 있어요...',
    '✨ 맞춤 1단계 설계를 정리하고 있어요...'
  ], { initialPct: 25, intervalMs: 1300 });

  try {
    const scanRes = await Toss.scanReferenceUrl(getProxyUrl(), detectedUrl, {
      userToken: ST.userToken,
      partnerToken: ST.partnerToken
    });

    if (!scanRes || scanRes.ok === false || scanRes.isThinContent === true) {
      clearLiveProgressBubble();
      renderV90ThinLinkFallbackCard(scanRes, detectedUrl);
      return { ok: true, isThinContent: true, scanRes };
    }

    updateLiveProgressBubble('📖 핵심 서비스와 고객 정보를 읽고 있어요...', 64);

    const summaryObj = await Consult.summarizeScannedReference(scanRes, {
      mode: getAiMode(),
      proxyUrl: getProxyUrl(),
      token: ST.partnerToken || ST.userToken,
      userToken: ST.userToken || ST.partnerToken,
      kakao_user_id: (ST.user && ST.user.kakao_user_id) || '',
      deviceId: getDeviceId(),
      tier: (ST.quota && ST.quota.tier) || '가망고객',
      allowLiveInLocal: !!(typeof window !== 'undefined' && window.__GMT_ALLOW_LIVE_LOCAL === true)
    });

    updateLiveProgressBubble('✨ 맞춤 1단계 설계를 정리하고 있어요...', 92);

    await enterV105UnifiedStep1({
      entryType: 'url',
      url: detectedUrl,
      rawText: rawInput || detectedUrl,
      scanRes: scanRes,
      summaryObj: summaryObj
    });
    return { ok: true, isThinContent: false, summary: summaryObj };
  } catch (err) {
    clearLiveProgressBubble();
    renderV90ThinLinkFallbackCard({ ok: true, isThinContent: true, title: '' }, detectedUrl);
    return { ok: true, isThinContent: true, error: String(err && err.message ? err.message : err) };
  } finally {
    ST.isSending = false;
  }
}

function getEffectiveV105Fuel() {
  const v = ensureV90State();
  if (v.contextualFuel && typeof v.contextualFuel === 'object') {
    return v.contextualFuel;
  }
  const cd = v.coreDraft || {};
  const sPending = v.linkSummaryPending || {};
  const fallbackCtx = {
    coreOfferName: (cd.core_offer && cd.core_offer.name) || sPending.detectedOfferName || ST.subIndustry || '',
    industryTopic: sPending.industryTopic || ST.subIndustry || '',
    targetCustomer: sPending.targetCustomer || '',
    desired_customer_action: cd.desired_customer_action || '',
    priceBand: (cd.core_offer && cd.core_offer.price_band) || '',
    confirmedScanSummary: v.confirmedScanSummary || ''
  };
  const fb = (Consult && typeof Consult.buildDynamicContextualInterviewFuelFallback === 'function')
    ? Consult.buildDynamicContextualInterviewFuelFallback(fallbackCtx)
    : {
        source: 'dynamic_fallback',
        step2_free_benefits: [],
        step3_form_question: { question: '현재 가장 먼저 확인하고 싶은 부분은 무엇인가요?', options: ['핵심 구성 확인', '내 상황에 맞는지 확인', '실제 후기 보기'], sheet_field: 'my.고민유형', sheet_var: '#{@my.고민유형}', fallback_text: '맞춤 안내' },
        step4_core_strengths: [],
        step4_hesitations: V90_OBJECTION_CHIPS.map(x => x.label)
      };
  v.contextualFuel = fb;
  return fb;
}

/* ── [V10.5-2 과제 1] 단계 2 (📄 2/4 · 신청페이지 — 직접 입력 기본 + 무혜택 패스 + 제목형 힌트 아코디언) ── */
function renderStep2LandingBenefitCard() {
  const v = ensureV90State();
  const cd = v.coreDraft;
  v.persuasionActive = true;
  v.persuasionTurn = 2;
  v.maxReachedTurn = Math.max(Number(v.maxReachedTurn) || 2, 2);
  v.persuasionDone = false;
  if (ST.stage !== 'brain') goStage('brain');

  const fuel = getEffectiveV105Fuel();
  const benefits = Array.isArray(fuel.step2_free_benefits) && fuel.step2_free_benefits.length
    ? fuel.step2_free_benefits.slice(0, 3)
    : (Consult.buildDynamicContextualInterviewFuelFallback({
        coreOfferName: (cd.core_offer && cd.core_offer.name) || '',
        desired_customer_action: cd.desired_customer_action || ''
      }).step2_free_benefits);

  const isNoneMode = (cd.lead_magnet_mode === 'direct_apply') || (cd.no_extra_lead_magnet === true);
  const curLead = isNoneMode ? '' : String(cd.lead_magnet || '').trim();

  const cardHtml =
    '<div class="ib-v90-card ib-focus-card" id="ib-persuasion-turn-b" data-step="2" data-turn="2">' +
      '<div class="ib-focus-head">' +
        '<div class="ib-focus-head-left">' +
          '<button type="button" class="ib-v104-icon-back-btn is-sm" id="btn-step2-sub-back" aria-label="이전 단계" title="이전 단계">←</button>' +
          '<span class="ib-v90-badge">📄 2/4 · 신청페이지</span>' +
        '</div>' +
      '</div>' +
      '<h3 class="ib-focus-title">신청페이지에서 신청 버튼을 클릭하게 할 무료 혜택이 있나요?</h3>' +
      '<div class="ib-choice-list" id="ib-step2-benefit-list">' +
        '<div class="ib-choice-card' + (!isNoneMode ? ' is-selected' : '') + '" role="button" tabindex="0" id="ib-step2-mode-custom" data-step2-mode="custom" aria-pressed="' + (!isNoneMode ? 'true' : 'false') + '">' +
          '<div class="ib-choice-card-top">' +
            '<span class="ib-choice-title">✏️ 우리만의 첫 무료 혜택 직접 적기</span>' +
            '<span class="ib-choice-check-badge" aria-hidden="true">✓</span>' +
          '</div>' +
          '<div class="ib-step2-inline-input-wrap">' +
            '<textarea class="ib-step2-offer-textarea" id="ib-step2-benefit-input" rows="2" placeholder="예: 무료 라이브 특강 참여권, 1:1 맞춤 진단표, 첫 방문 체험권">' + esc(curLead) + '</textarea>' +
          '</div>' +
        '</div>' +
        '<div class="ib-choice-card' + (isNoneMode ? ' is-selected' : '') + '" role="button" tabindex="0" id="ib-step2-mode-none" data-step2-mode="none" aria-pressed="' + (isNoneMode ? 'true' : 'false') + '">' +
          '<div class="ib-choice-card-top">' +
            '<span class="ib-choice-title">⚡ 별도 무료 혜택 없이 바로 신청·예약 받기</span>' +
            '<span class="ib-choice-check-badge" aria-hidden="true">✓</span>' +
          '</div>' +
          '<div class="ib-choice-sub">라이브 강의 참석, 세무·전문가 상담 등 본 신청 자체가 목적일 때 선택하세요</div>' +
        '</div>' +
      '</div>' +
      '<div class="ib-hint-accordion" id="ib-step2-hint-accordion" data-open="false">' +
        '<button type="button" class="ib-hint-acc-trigger" id="btn-step2-hint-toggle" aria-expanded="false" aria-controls="ib-step2-hint-panel">' +
          '<span>💡 아이디어 힌트가 필요하신가요?</span>' +
          '<span class="ib-hint-acc-chev" aria-hidden="true">▾</span>' +
        '</button>' +
        '<div class="ib-hint-acc-panel" id="ib-step2-hint-panel" hidden>' +
          benefits.map((bf, idx) =>
            '<button type="button" class="ib-hint-acc-item' + (!isNoneMode && curLead === (bf.title || '') ? ' is-applied' : '') + '" data-step2-hint-idx="' + idx + '">' +
              '<span>' + esc(bf.title || '') + '</span>' +
              '<span class="ib-hint-acc-arrow">채우기</span>' +
            '</button>'
          ).join('') +
        '</div>' +
      '</div>' +
      '<input type="hidden" id="ib-turn-b-lead-magnet" value="' + esc(curLead) + '">' +
      '<button type="button" class="ib-v105-next-btn" id="btn-step2-next">다음 →</button>' +
    '</div>';

  mountV90CardInChatStream('turn-2', cardHtml, { activeStep: 2 });
  renderStrategyAssemblyBar();
  renderBottomSheetUniversalInterviewChat('보기에 없거나 수정·설명할 내용을 여기에 편하게 적어주세요');
  resetActiveStageScrollTop();

  const card = $('#ib-persuasion-turn-b');
  if (!card) return;
  const hiddenLead = $('#ib-turn-b-lead-magnet');
  const customCard = $('#ib-step2-mode-custom');
  const noneCard = $('#ib-step2-mode-none');
  const benefitInput = $('#ib-step2-benefit-input');
  const hintAcc = $('#ib-step2-hint-accordion');
  const hintToggleBtn = $('#btn-step2-hint-toggle');
  const hintPanel = $('#ib-step2-hint-panel');
  const nextBtn = $('#btn-step2-next');

  const autoResizeBenefit = () => {
    if (!benefitInput) return;
    benefitInput.style.height = 'auto';
    benefitInput.style.height = Math.max(54, Math.min(140, benefitInput.scrollHeight + 4)) + 'px';
  };
  autoResizeBenefit();

  const setStep2Mode = (mode) => {
    const isDirect = mode === 'none';
    cd.lead_magnet_mode = isDirect ? 'direct_apply' : 'free_benefit';
    cd.no_extra_lead_magnet = isDirect;
    v.step2CustomSelected = !isDirect;
    if (customCard) {
      customCard.classList.toggle('is-selected', !isDirect);
      customCard.setAttribute('aria-pressed', !isDirect ? 'true' : 'false');
    }
    if (noneCard) {
      noneCard.classList.toggle('is-selected', isDirect);
      noneCard.setAttribute('aria-pressed', isDirect ? 'true' : 'false');
    }
    if (isDirect) {
      cd.lead_magnet = '';
      if (hiddenLead) hiddenLead.value = '';
    } else {
      const val = benefitInput ? String(benefitInput.value || '').trim() : '';
      cd.lead_magnet = val;
      if (hiddenLead) hiddenLead.value = val;
    }
    buildCurrentCampaignCoreContext();
  };

  if (customCard) {
    const pickCustom = (e) => {
      if (e && e.target && e.target.closest('#ib-step2-benefit-input')) {
        setStep2Mode('custom');
        return;
      }
      setStep2Mode('custom');
      if (benefitInput) {
        try { benefitInput.focus({ preventScroll: true }); } catch (err) { benefitInput.focus(); }
      }
    };
    customCard.onclick = pickCustom;
    customCard.onkeydown = e => {
      if (e && e.target === customCard && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        pickCustom(e);
      }
    };
  }
  if (noneCard) {
    const pickNone = () => setStep2Mode('none');
    noneCard.onclick = pickNone;
    noneCard.onkeydown = e => {
      if (e && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        pickNone();
      }
    };
  }
  if (benefitInput) {
    benefitInput.onfocus = () => setStep2Mode('custom');
    benefitInput.oninput = () => {
      autoResizeBenefit();
      setStep2Mode('custom');
      const val = String(benefitInput.value || '').trim();
      cd.lead_magnet = val;
      if (hiddenLead) hiddenLead.value = val;
      $$('[data-step2-hint-idx]', card).forEach(hBtn => {
        const idx = Number(hBtn.getAttribute('data-step2-hint-idx'));
        hBtn.classList.toggle('is-applied', !!(benefits[idx] && benefits[idx].title === val));
      });
    };
  }

  if (hintToggleBtn && hintPanel && hintAcc) {
    hintToggleBtn.onclick = () => {
      const opening = hintPanel.hidden;
      hintPanel.hidden = !opening;
      hintAcc.setAttribute('data-open', opening ? 'true' : 'false');
      hintToggleBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
    };
  }

  $$('[data-step2-hint-idx]', card).forEach(hBtn => {
    hBtn.onclick = () => {
      const idx = Number(hBtn.getAttribute('data-step2-hint-idx'));
      const chosen = (benefits[idx] && benefits[idx].title) ? String(benefits[idx].title).trim() : '';
      if (!chosen) return;
      if (benefitInput) {
        benefitInput.value = chosen;
        autoResizeBenefit();
      }
      if (hiddenLead) hiddenLead.value = chosen;
      cd.lead_magnet = chosen;
      setStep2Mode('custom');
      $$('[data-step2-hint-idx]', card).forEach(b => b.classList.toggle('is-applied', b === hBtn));
      showBotToast('무료 혜택 입력칸에 반영했어요. 그대로 [다음 →]을 누르거나 편하게 다듬어 주세요.');
    };
  });

  const backBtn = $('#btn-step2-sub-back');
  if (backBtn) {
    backBtn.onclick = () => {
      captureCurrentV90TurnDraft();
      openV90PersuasionTurn(1, { isBackNav: true, withLiveTransition: false });
    };
  }
  if (nextBtn) {
    nextBtn.onclick = () => {
      captureCurrentV90TurnDraft();
      const isDirect = (cd.lead_magnet_mode === 'direct_apply') || (cd.no_extra_lead_magnet === true);
      const finalBenefit = String(cd.lead_magnet || '').trim();
      if (!isDirect && !finalBenefit) {
        showBotToast('무료 혜택을 직접 적거나, 아래 힌트를 고르시거나 [별도 무료 혜택 없이 바로 신청·예약 받기]를 선택해 주세요.');
        if (benefitInput) {
          try { benefitInput.focus({ preventScroll: true }); } catch (err) { benefitInput.focus(); }
        }
        return;
      }
      v.step2Confirmed = true;
      openV90PersuasionTurn(3, { withLiveTransition: false });
    };
  }
}

/* ── [V10.5-2 과제 1] 단계 3 (📋 3/4 · 신청폼 — 텍스트 다이어트: ① 맞춤 질문 + ② 해피콜 2택) ── */
function renderStep3FormAndHappyCallCard() {
  const v = ensureV90State();
  const cd = v.coreDraft;
  v.persuasionActive = true;
  v.persuasionTurn = 3;
  v.maxReachedTurn = Math.max(Number(v.maxReachedTurn) || 3, 3);
  v.persuasionDone = false;
  if (ST.stage !== 'brain') goStage('brain');

  const fuel = getEffectiveV105Fuel();
  const defaultQ = (fuel && fuel.step3_form_question && fuel.step3_form_question.question)
    ? fuel.step3_form_question
    : {
        question: '현재 가장 먼저 확인하고 싶은 부분은 무엇인가요?',
        options: ['핵심 구성과 진행 방식', '내 상황에 맞는지 확인하기', '실제 참여 후기와 변화 사례', '비용·일정 안내 받기'],
        sheet_field: 'my.고민유형',
        sheet_var: '#{@my.고민유형}',
        fallback_text: '맞춤 안내'
      };
  if (!cd.qualifying_question || !cd.qualifying_question.question) {
    cd.qualifying_question = Object.assign({
      sheet_field: 'my.고민유형',
      sheet_var: '#{@my.고민유형}',
      fallback_text: '맞춤 안내'
    }, defaultQ);
  }
  let inlineOptions = (Array.isArray(cd.qualifying_question.options) && cd.qualifying_question.options.length >= 2)
    ? cd.qualifying_question.options.slice(0, 5)
    : defaultQ.options.slice(0, 4);
  const needsCall = !!cd.needs_phone_call;

  const cardHtml =
    '<div class="ib-v90-card ib-focus-card" id="ib-focus-step-3" data-step="3" data-turn="3">' +
      '<div class="ib-focus-head">' +
        '<div class="ib-focus-head-left">' +
          '<button type="button" class="ib-v104-icon-back-btn is-sm" id="btn-step3-back" aria-label="이전 단계" title="이전 단계">←</button>' +
          '<span class="ib-v90-badge">📋 3/4 · 신청폼</span>' +
        '</div>' +
      '</div>' +
      '<div class="ib-v105-section-block">' +
        '<h3 class="ib-focus-title">① 신청폼 맞춤 질문 (클릭 한 번으로 고객 관심사 분류)</h3>' +
        '<div class="ib-choice-card is-selected" id="ib-step3-qualify-card" role="button" tabindex="0" aria-pressed="true">' +
          '<div class="ib-choice-card-top">' +
            '<div class="ib-choice-title" id="ib-step3-qualify-q-display">Q. ' + esc(cd.qualifying_question.question) + '</div>' +
            '<span class="ib-choice-check-badge" aria-hidden="true">✓</span>' +
          '</div>' +
          '<div class="ib-v105-qualify-opt-list" id="ib-step3-qualify-opts-preview">' +
            inlineOptions.map(opt =>
              '<div class="ib-v105-qualify-opt-item"><span>○</span><span>' + esc(opt) + '</span></div>'
            ).join('') +
          '</div>' +
          '<div class="ib-choice-refine-row">' +
            '<button type="button" class="ib-choice-refine-btn" id="btn-step3-edit-qualify">✏️ 질문·보기 수정</button>' +
          '</div>' +
        '</div>' +
        '<div class="ib-inline-form-editor" id="ib-inline-form-editor" hidden>' +
          '<div class="ib-inline-form-head">📋 신청폼 맞춤 질문 수정</div>' +
          '<div class="ib-inline-q-row">' +
            '<span class="ib-inline-q-badge">Q.</span>' +
            '<input type="text" class="ib-v90-input ib-inline-q-input" id="ib-qualify-q-input" value="' + esc(cd.qualifying_question.question) + '" aria-label="고객 신청폼 질문">' +
          '</div>' +
          '<div class="ib-inline-opts-list" id="ib-inline-form-options"></div>' +
          '<button type="button" class="ib-inline-opt-add" id="btn-ib-inline-opt-add">+ 답변 보기 추가</button>' +
          '<div class="ib-inline-fallback-row">' +
            '<label for="ib-qualify-fallback-input">미선택 시 기본 문구</label>' +
            '<input type="text" class="ib-v90-input" id="ib-qualify-fallback-input" maxlength="20" value="' + esc(cd.qualifying_question.fallback_text || '맞춤 안내') + '">' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ib-v105-section-divider"></div>' +
      '<div class="ib-v105-happycall-box" id="ib-happycall-section">' +
        '<div class="ib-v105-happycall-title">② 전화 상담(해피콜)용 이름·휴대폰 번호 별도 수집 여부</div>' +
        '<div class="ib-choice-list" id="ib-happycall-radio-group" role="radiogroup" aria-label="전화 상담(해피콜)용 이름·휴대폰 번호 별도 수집 여부">' +
          '<button type="button" class="ib-choice-card' + (!needsCall ? ' is-selected' : '') + '" id="btn-happycall-kakao-only" data-happycall-mode="kakao_only" role="radio" aria-checked="' + (!needsCall ? 'true' : 'false') + '">' +
            '<div class="ib-choice-card-top">' +
              '<span class="ib-choice-title">💬 카톡 자동 메시지만 보낼게요</span>' +
              '<span class="ib-choice-check-badge" aria-hidden="true">✓</span>' +
            '</div>' +
          '</button>' +
          '<button type="button" class="ib-choice-card' + (needsCall ? ' is-selected' : '') + '" id="btn-happycall-phone-yes" data-happycall-mode="happycall_phone" role="radio" aria-checked="' + (needsCall ? 'true' : 'false') + '">' +
            '<div class="ib-choice-card-top">' +
              '<span class="ib-choice-title">📞 직접 전화 상담(해피콜)도 할게요</span>' +
              '<span class="ib-choice-check-badge" aria-hidden="true">✓</span>' +
            '</div>' +
            '<div class="ib-choice-sub">신청폼에서 이름과 번호를 별도 수집합니다</div>' +
          '</button>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="ib-v105-next-btn" id="btn-step3-next">다음 →</button>' +
    '</div>';

  mountV90CardInChatStream('turn-3', cardHtml, { activeStep: 3 });
  renderStrategyAssemblyBar();
  renderBottomSheetUniversalInterviewChat('보기에 없거나 수정·설명할 내용을 여기에 편하게 적어주세요');
  resetActiveStageScrollTop();

  const card = $('#ib-focus-step-3');
  if (!card) return;

  const syncInlineFormToDraft = () => {
    const qVal = ($('#ib-qualify-q-input') && $('#ib-qualify-q-input').value.trim()) || cd.qualifying_question.question;
    const fbRaw = ($('#ib-qualify-fallback-input') && $('#ib-qualify-fallback-input').value.trim()) || cd.qualifying_question.fallback_text || '맞춤 안내';
    const cleanOpts = inlineOptions.map(x => String(x || '').trim()).filter(Boolean).slice(0, 5);
    const nf = (Engine && typeof Engine.normalizeSheetField === 'function')
      ? Engine.normalizeSheetField((cd.qualifying_question && cd.qualifying_question.sheet_field) || 'my.고민유형')
      : 'my.고민유형';
    cd.qualifying_question = {
      question: qVal,
      options: cleanOpts.length >= 2 ? cleanOpts : defaultQ.options.slice(0, 4),
      sheet_field: nf,
      sheet_var: '#{@' + nf + '}',
      fallback_text: Array.from(fbRaw).slice(0, 20).join('')
    };
    const dispQ = $('#ib-step3-qualify-q-display');
    if (dispQ) dispQ.textContent = 'Q. ' + cd.qualifying_question.question;
    const prevWrap = $('#ib-step3-qualify-opts-preview');
    if (prevWrap) {
      prevWrap.innerHTML = cd.qualifying_question.options.map(opt =>
        '<div class="ib-v105-qualify-opt-item"><span>○</span><span>' + esc(opt) + '</span></div>'
      ).join('');
    }
    buildCurrentCampaignCoreContext();
  };

  const renderInlineOptionsList = () => {
    const listEl = $('#ib-inline-form-options');
    const addBtn = $('#btn-ib-inline-opt-add');
    if (!listEl) return;
    const canDelete = inlineOptions.length > 2;
    listEl.innerHTML = inlineOptions.map((optTxt, idx) =>
      '<div class="ib-inline-opt-row" data-inline-opt-row="' + idx + '">' +
        '<span class="ib-inline-radio" aria-hidden="true">○</span>' +
        '<input type="text" class="ib-v90-input ib-inline-opt-input" data-inline-opt-idx="' + idx + '" value="' + esc(optTxt) + '" placeholder="보기 ' + (idx + 1) + ' 입력">' +
        '<button type="button" class="ib-inline-opt-del" data-inline-opt-del="' + idx + '" aria-label="보기 ' + (idx + 1) + ' 삭제"' + (canDelete ? '' : ' disabled') + '>✕</button>' +
      '</div>'
    ).join('');
    $$('.ib-inline-opt-input', listEl).forEach(inp => {
      inp.oninput = () => {
        const i = Number(inp.getAttribute('data-inline-opt-idx'));
        if (!isNaN(i) && i >= 0 && i < inlineOptions.length) {
          inlineOptions[i] = inp.value;
          syncInlineFormToDraft();
        }
      };
    });
    $$('.ib-inline-opt-del', listEl).forEach(delBtn => {
      delBtn.onclick = () => {
        if (inlineOptions.length <= 2) return;
        const i = Number(delBtn.getAttribute('data-inline-opt-del'));
        if (!isNaN(i) && i >= 0 && i < inlineOptions.length) {
          inlineOptions.splice(i, 1);
          renderInlineOptionsList();
          syncInlineFormToDraft();
        }
      };
    });
    if (addBtn) {
      addBtn.disabled = inlineOptions.length >= 5;
      addBtn.hidden = inlineOptions.length >= 5;
    }
  };
  renderInlineOptionsList();

  const editToggleBtn = $('#btn-step3-edit-qualify');
  const editorBox = $('#ib-inline-form-editor');
  if (editToggleBtn && editorBox) {
    editToggleBtn.onclick = (e) => {
      if (e) e.stopPropagation();
      const opening = editorBox.hidden;
      editorBox.hidden = !opening;
      editToggleBtn.textContent = opening ? '✓ 수정 닫기' : '✏️ 질문·보기 수정';
      if (opening && $('#ib-qualify-q-input')) {
        try { $('#ib-qualify-q-input').focus({ preventScroll: true }); } catch (err) { $('#ib-qualify-q-input').focus(); }
      }
    };
  }
  if ($('#ib-qualify-q-input')) $('#ib-qualify-q-input').oninput = () => syncInlineFormToDraft();
  if ($('#ib-qualify-fallback-input')) $('#ib-qualify-fallback-input').oninput = () => syncInlineFormToDraft();
  if ($('#btn-ib-inline-opt-add')) {
    $('#btn-ib-inline-opt-add').onclick = () => {
      if (inlineOptions.length >= 5) return;
      inlineOptions.push('새 답변 보기 ' + (inlineOptions.length + 1));
      renderInlineOptionsList();
      syncInlineFormToDraft();
    };
  }

  // 영역 B: 해피콜 2택 라디오 (선택 인지 ✓만 갱신, 절대 자동 넘김 금지!)
  $$('[data-happycall-mode]', card).forEach(btn => {
    btn.onclick = () => {
      const mode = btn.getAttribute('data-happycall-mode');
      cd.needs_phone_call = (mode === 'happycall_phone');
      $$('[data-happycall-mode]', card).forEach(b => {
        const active = (b === btn);
        b.classList.toggle('is-selected', active);
        b.setAttribute('aria-checked', active ? 'true' : 'false');
      });
      buildCurrentCampaignCoreContext();
    };
  });

  const backBtn = $('#btn-step3-back');
  if (backBtn) {
    backBtn.onclick = () => {
      captureCurrentV90TurnDraft();
      openV90PersuasionTurn(2, { isBackNav: true, withLiveTransition: false });
    };
  }
  const nextBtn = $('#btn-step3-next');
  if (nextBtn) {
    nextBtn.onclick = () => {
      syncInlineFormToDraft();
      captureCurrentV90TurnDraft();
      v.step3Confirmed = true;
      openV90PersuasionTurn(4, { withLiveTransition: false });
    };
  }
}

/* ── [V10.5-2 과제 1] 단계 4 (💬 4/4 · 카톡 시리즈 — 직접 입력 기본 + 제목형 힌트 아코디언 · 로고/사진 미노출) ── */
function renderStep4KakaoSeriesCard() {
  const v = ensureV90State();
  const cd = v.coreDraft;
  v.persuasionActive = true;
  v.persuasionTurn = 4;
  v.maxReachedTurn = Math.max(Number(v.maxReachedTurn) || 4, 4);
  v.persuasionDone = false;
  if (ST.stage !== 'brain') goStage('brain');

  const fuel = getEffectiveV105Fuel();
  const strengthList = (Array.isArray(fuel.step4_core_strengths) && fuel.step4_core_strengths.length)
    ? fuel.step4_core_strengths.slice(0, 3)
    : (Consult.buildDynamicContextualInterviewFuelFallback({ coreOfferName: (cd.core_offer && cd.core_offer.name) || '' }).step4_core_strengths);
  const hesitationList = (Array.isArray(fuel.step4_hesitations) && fuel.step4_hesitations.length)
    ? fuel.step4_hesitations.slice(0, 4)
    : V90_OBJECTION_CHIPS.map(x => x.label);

  if (!Array.isArray(cd.objections_top2) || !cd.objections_top2.length) {
    cd.objections_top2 = hesitationList[0] ? [hesitationList[0]] : ['비용 대비 효과 걱정'];
  }
  if (!Array.isArray(cd.trust_assets)) cd.trust_assets = [];

  const initAha = String(cd.aha_moment || '').trim();
  const existingCustomObj = cd.objections_top2.find(o => o && hesitationList.indexOf(o) === -1) || '';

  const isPaid5Step = isPaidMemberVisualStepFlow();
  const curV10TierStep4 = (typeof resolveCurrentV10PlanTier === 'function') ? resolveCurrentV10PlanTier() : 'general';
  const isOpLeadView = isUnlimitedOperatorQuota(ST.quota) && ST.operatorViewMode !== 'paid';
  const isLinkedDirectStep4 = isOpLeadView
    ? false
    : (isPaid5Step || isKakaoChannelLinked() || ((curV10TierStep4 === 'membership_monthly' || curV10TierStep4 === 'membership_annual') && !!(ST.user && ST.user.channelLinked)));
  const finishCtaLabel = isPaid5Step
    ? '다음: 로고·사진 등록 →'
    : (isLinkedDirectStep4 ? '⚡ 전담 전문가 패스트트랙(24~48h) 세팅 접수 →' : '설계 결과 확인하기 →');

  const cardHtml =
    '<div class="ib-v90-card ib-focus-card" id="ib-persuasion-turn-c" data-step="4" data-turn="4">' +
      '<div class="ib-focus-head">' +
        '<div class="ib-focus-head-left">' +
          '<button type="button" class="ib-v104-icon-back-btn is-sm" id="btn-ib-turn-c-prev" aria-label="이전 단계" title="이전 단계">←</button>' +
          '<span class="ib-v90-badge">💬 4/' + (isPaid5Step ? '5' : '4') + ' · 카톡 시리즈</span>' +
        '</div>' +
      '</div>' +
      '<div class="ib-v105-section-block">' +
        '<h3 class="ib-focus-title">신청 후 발송될 카톡 시리즈에 담을 우리만의 강점·차별점은 무엇인가요?</h3>' +
        '<div class="ib-choice-card is-selected" id="ib-step4-custom-strength-box">' +
          '<div class="ib-choice-card-top">' +
            '<span class="ib-choice-title">✏️ 우리만의 강점·신뢰 근거 직접 적기</span>' +
            '<span class="ib-choice-check-badge" aria-hidden="true">✓</span>' +
          '</div>' +
          '<textarea class="ib-step2-offer-textarea" id="ib-step3-aha-input" rows="2" placeholder="예: 초보자도 바로 따라하는 단계별 실습, 누적 수강생 실제 변화 후기">' + esc(initAha) + '</textarea>' +
        '</div>' +
        '<div class="ib-hint-accordion" id="ib-step4-hint-accordion" data-open="false">' +
          '<button type="button" class="ib-hint-acc-trigger" id="btn-step4-hint-toggle" aria-expanded="false" aria-controls="ib-step4-hint-panel">' +
            '<span>💡 아이디어 힌트가 필요하신가요?</span>' +
            '<span class="ib-hint-acc-chev" aria-hidden="true">▾</span>' +
          '</button>' +
          '<div class="ib-hint-acc-panel" id="ib-step4-hint-panel" hidden>' +
            '<div id="ib-step3-aha-chips" style="display:flex;flex-direction:column;gap:6px">' +
              strengthList.map((sg, si) => {
                const titleText = typeof sg === 'string' ? sg : (sg.title || '');
                const isSel = !!initAha && initAha === titleText;
                return '<button type="button" class="ib-hint-acc-item' + (isSel ? ' is-applied' : '') + '" data-step4-hint-idx="' + si + '" data-ib-aha-chip="' + si + '" aria-pressed="' + (isSel ? 'true' : 'false') + '">' +
                  '<span>' + esc(titleText) + '</span>' +
                  '<span class="ib-hint-acc-arrow">채우기</span>' +
                '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ib-v105-section-divider"></div>' +
      '<div class="ib-v105-section-block">' +
        '<span class="ib-v90-field-lbl">고객이 자주 망설이는 이유 (최대 2개)</span>' +
        '<div class="ib-v90-chip-grid" id="ib-turn-c-obj-grid">' +
          hesitationList.map(hLabel =>
            '<button type="button" class="ib-v90-chip' + (cd.objections_top2.indexOf(hLabel) !== -1 ? ' is-selected' : '') + '" data-ib-obj="' + esc(hLabel) + '">' +
              '<span class="ib-chip-chk" aria-hidden="true">✓</span>' +
              esc(hLabel) +
            '</button>'
          ).join('') +
          '<button type="button" class="ib-v90-chip' + (existingCustomObj ? ' is-selected' : '') + '" id="btn-ib-obj-custom-toggle">' +
            '<span class="ib-chip-chk" aria-hidden="true">✓</span>✏️ 직접 입력' +
          '</button>' +
        '</div>' +
        '<input type="text" class="ib-v90-input" id="ib-turn-c-obj-custom" value="' + esc(existingCustomObj) + '" placeholder="직접 입력할 고객 망설임 1줄"' + (existingCustomObj ? '' : ' hidden') + '>' +
      '</div>' +
      '<div class="ib-v105-section-block">' +
        '<span class="ib-v90-field-lbl">함께 보여줄 신뢰 자료 (선택)</span>' +
        '<div class="ib-v90-chip-grid" id="ib-turn-c-trust-grid">' +
          V90_TRUST_ASSET_CHIPS.map(ta => {
            const active = cd.trust_assets.some(x => x && x.type === ta.type);
            return '<button type="button" class="ib-v90-chip' + (active ? ' is-selected' : '') + '" data-ib-trust="' + esc(ta.type) + '">' +
              '<span class="ib-chip-chk" aria-hidden="true">✓</span>' +
              ta.icon + ' ' + esc(ta.label) +
            '</button>';
          }).join('') +
        '</div>' +
        '<div id="ib-turn-c-trust-urls" style="display:flex;flex-direction:column;gap:6px;margin-top:6px"></div>' +
      '</div>' +
      '<div class="ib-series-cap-notice" id="ib-series-cap-notice" role="status" data-series-cap-notice="1"' + (cd.series_cap_notice ? '' : ' hidden') + '>' + (cd.series_cap_notice ? ('📌 ' + esc(cd.series_cap_notice)) : '') + '</div>' +
      '<div class="ib-handoff-error-banner" id="ib-turn-d-submit-error" role="alert" hidden></div>' +
      '<button type="button" class="ib-v105-next-btn" id="btn-ib-turn-d-finish" data-v102-cta-mode="' + (isPaid5Step ? 'paid_step5_visuals' : (isLinkedDirectStep4 ? 'direct_submit' : 'strategic_blueprint')) + '">' + esc(finishCtaLabel) + '</button>' +
    '</div>';

  mountV90CardInChatStream('turn-4', cardHtml, { activeStep: 4 });
  renderStrategyAssemblyBar();
  renderBottomSheetUniversalInterviewChat('보기에 없거나 수정·설명할 내용을 여기에 편하게 적어주세요');
  resetActiveStageScrollTop();

  const card = $('#ib-persuasion-turn-c');
  if (!card) return;

  const ahaInput = $('#ib-step3-aha-input');
  const step4HintAcc = $('#ib-step4-hint-accordion');
  const step4HintToggle = $('#btn-step4-hint-toggle');
  const step4HintPanel = $('#ib-step4-hint-panel');

  const autoResizeAha = () => {
    if (!ahaInput) return;
    ahaInput.style.height = 'auto';
    ahaInput.style.height = Math.max(54, Math.min(140, ahaInput.scrollHeight + 4)) + 'px';
  };
  autoResizeAha();

  if (step4HintToggle && step4HintPanel && step4HintAcc) {
    step4HintToggle.onclick = () => {
      const opening = step4HintPanel.hidden;
      step4HintPanel.hidden = !opening;
      step4HintAcc.setAttribute('data-open', opening ? 'true' : 'false');
      step4HintToggle.setAttribute('aria-expanded', opening ? 'true' : 'false');
    };
  }

  $$('[data-ib-aha-chip]', card).forEach(chipBtn => {
    chipBtn.onclick = () => {
      const idx = Number(chipBtn.getAttribute('data-ib-aha-chip'));
      const item = strengthList[idx];
      const val = typeof item === 'string' ? item : ((item && item.title) || '');
      cd.aha_moment = val;
      if (ahaInput) {
        ahaInput.value = val;
        autoResizeAha();
      }
      $$('[data-ib-aha-chip]', card).forEach(b => {
        const active = b === chipBtn;
        b.classList.toggle('is-applied', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      buildCurrentCampaignCoreContext();
      showBotToast('강점 입력칸에 반영했어요. 그대로 진행하거나 편하게 다듬어 주세요.');
    };
  });
  if (ahaInput) {
    ahaInput.oninput = () => {
      autoResizeAha();
      cd.aha_moment = String(ahaInput.value || '').trim();
      const capCheck = checkAndAnnounceOverSeriesCap(cd.aha_moment, { hostEl: card, silentToast: true });
      if (!capCheck || !capCheck.exceeded) {
        const capEl = card.querySelector('#ib-series-cap-notice');
        if (capEl && !cd.over_series_cap_requested) capEl.hidden = true;
      }
      $$('[data-ib-aha-chip]', card).forEach(b => {
        const idx = Number(b.getAttribute('data-ib-aha-chip'));
        const item = strengthList[idx];
        const tVal = typeof item === 'string' ? item : ((item && item.title) || '');
        const active = !!cd.aha_moment && tVal === cd.aha_moment;
        b.classList.toggle('is-applied', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    };
  }

  const syncObjUi = () => {
    $$('[data-ib-obj]', card).forEach(b => {
      b.classList.toggle('is-selected', cd.objections_top2.indexOf(b.getAttribute('data-ib-obj')) !== -1);
    });
  };
  $$('[data-ib-obj]', card).forEach(btn => {
    btn.onclick = () => {
      const val = btn.getAttribute('data-ib-obj');
      const idx = cd.objections_top2.indexOf(val);
      if (idx !== -1) {
        cd.objections_top2.splice(idx, 1);
      } else {
        if (cd.objections_top2.length >= 2) cd.objections_top2.shift();
        cd.objections_top2.push(val);
      }
      syncObjUi();
    };
  });
  const customObjToggle = $('#btn-ib-obj-custom-toggle');
  const customObjIn = $('#ib-turn-c-obj-custom');
  if (customObjToggle && customObjIn) {
    customObjToggle.onclick = () => {
      customObjIn.hidden = !customObjIn.hidden;
      customObjToggle.classList.toggle('is-selected', !customObjIn.hidden);
      if (!customObjIn.hidden) {
        try { customObjIn.focus({ preventScroll: true }); } catch (err) { customObjIn.focus(); }
      }
    };
  }

  const trustGuardWarnMap = {};
  const renderTrustUrlInputs = () => {
    const wrap = $('#ib-turn-c-trust-urls');
    if (!wrap) return;
    wrap.innerHTML = cd.trust_assets.map(item => {
      const meta = V90_TRUST_ASSET_CHIPS.find(x => x.type === item.type) || {};
      const isNoAsset = item.type === 'chat_consult';
      if (isNoAsset) {
        return '<div class="ib-trust-chat-hint">💬 별도 링크 없이 메시지 스토리와 강점만으로 설득 흐름을 구성합니다.</div>';
      }
      const isDeferred = !!item.deferred_to_admin && !String(item.url || '').trim();
      const showWarn = !!trustGuardWarnMap[item.type] && !String(item.url || '').trim() && !isDeferred;
      return '<div class="ib-trust-url-row' + (showWarn ? ' is-link-guard-warn' : '') + '" data-ib-trust-row="' + esc(item.type) + '">' +
        '<input type="text" class="ib-v90-input" data-ib-trust-url="' + esc(item.type) + '" value="' + esc(item.url || '') + '" placeholder="' + esc((meta.icon || '') + ' ' + (meta.label || item.label) + ' 링크: ' + (meta.placeholder || '')) + '">' +
        (isDeferred
          ? '<div class="ib-trust-deferred-badge" data-ib-trust-deferred="' + esc(item.type) + '"><span>⏳ 세팅 후 어드민에서 링크 입력 예정</span><button type="button" class="ib-trust-defer-btn" data-ib-trust-undefer="' + esc(item.type) + '" style="padding:2px 7px;font-size:10.5px">직접 입력</button></div>'
          : '') +
        (showWarn
          ? '<div class="ib-trust-guard-bar" data-ib-trust-guard="' + esc(item.type) + '">' +
              '<span>⚠️ 선택한 <strong>' + esc(meta.label || item.label) + '</strong>의 링크를 입력하거나, 나중에 넣으실 경우 아래 버튼을 눌러주세요.</span>' +
              '<button type="button" class="ib-trust-defer-btn" data-ib-trust-defer="' + esc(item.type) + '">⏳ 나중에 어드민에서 직접 넣을게요</button>' +
            '</div>'
          : '') +
      '</div>';
    }).join('');
    $$('[data-ib-trust-url]', wrap).forEach(inp => {
      inp.oninput = () => {
        const tType = inp.getAttribute('data-ib-trust-url');
        const found = cd.trust_assets.find(x => x && x.type === tType);
        if (found) {
          found.url = inp.value.trim();
          if (found.url) {
            found.deferred_to_admin = false;
            delete trustGuardWarnMap[tType];
            const rowEl = wrap.querySelector('[data-ib-trust-row="' + tType + '"]');
            if (rowEl) rowEl.classList.remove('is-link-guard-warn');
            const gBar = wrap.querySelector('[data-ib-trust-guard="' + tType + '"]');
            if (gBar) gBar.remove();
          }
        }
      };
    });
    $$('[data-ib-trust-defer]', wrap).forEach(btn => {
      btn.onclick = () => {
        const tType = btn.getAttribute('data-ib-trust-defer');
        const found = cd.trust_assets.find(x => x && x.type === tType);
        if (found) {
          found.url = '';
          found.deferred_to_admin = true;
          delete trustGuardWarnMap[tType];
          renderTrustUrlInputs();
        }
      };
    });
    $$('[data-ib-trust-undefer]', wrap).forEach(btn => {
      btn.onclick = () => {
        const tType = btn.getAttribute('data-ib-trust-undefer');
        const found = cd.trust_assets.find(x => x && x.type === tType);
        if (found) {
          found.deferred_to_admin = false;
          renderTrustUrlInputs();
          const inp = wrap.querySelector('[data-ib-trust-url="' + tType + '"]');
          if (inp) {
            try { inp.focus({ preventScroll: true }); } catch (err) { inp.focus(); }
          }
        }
      };
    });
  };
  renderTrustUrlInputs();

  $$('[data-ib-trust]', card).forEach(btn => {
    btn.onclick = () => {
      const tType = btn.getAttribute('data-ib-trust');
      const meta = V90_TRUST_ASSET_CHIPS.find(x => x.type === tType);
      const idx = cd.trust_assets.findIndex(x => x && x.type === tType);
      if (tType === 'chat_consult') {
        if (idx !== -1) {
          cd.trust_assets.splice(idx, 1);
        } else {
          cd.trust_assets = [{ type: 'chat_consult', label: meta ? meta.label : '없음 · 메시지 내용으로만 설득', url: '', deferred_to_admin: false }];
        }
        $$('[data-ib-trust]', card).forEach(b => {
          const bt = b.getAttribute('data-ib-trust');
          b.classList.toggle('is-selected', cd.trust_assets.some(x => x && x.type === bt));
        });
        renderTrustUrlInputs();
        return;
      }
      cd.trust_assets = cd.trust_assets.filter(x => x && x.type !== 'chat_consult');
      const existIdx = cd.trust_assets.findIndex(x => x && x.type === tType);
      if (existIdx !== -1) {
        cd.trust_assets.splice(existIdx, 1);
        delete trustGuardWarnMap[tType];
      } else {
        cd.trust_assets.push({ type: tType, label: meta ? meta.label : tType, url: '', deferred_to_admin: false });
      }
      $$('[data-ib-trust]', card).forEach(b => {
        const bt = b.getAttribute('data-ib-trust');
        b.classList.toggle('is-selected', cd.trust_assets.some(x => x && x.type === bt));
      });
      renderTrustUrlInputs();
    };
  });

  const prevBtn = $('#btn-ib-turn-c-prev');
  if (prevBtn) {
    prevBtn.onclick = () => {
      captureCurrentV90TurnDraft();
      openV90PersuasionTurn(3, { isBackNav: true, withLiveTransition: false });
    };
  }
  const finishBtn = $('#btn-ib-turn-d-finish');
  if (finishBtn) {
    finishBtn.onclick = () => {
      if (finishBtn.disabled) return;
      const missingItems = cd.trust_assets.filter(item => {
        if (!item || item.type === 'chat_consult') return false;
        return !String(item.url || '').trim() && !item.deferred_to_admin;
      });
      if (missingItems.length > 0) {
        missingItems.forEach(m => { trustGuardWarnMap[m.type] = true; });
        renderTrustUrlInputs();
        const firstMissingInp = $('#ib-turn-c-trust-urls [data-ib-trust-url="' + missingItems[0].type + '"]');
        if (firstMissingInp) {
          try { firstMissingInp.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
          firstMissingInp.focus();
        }
        showBotToast('선택하신 신뢰 자료의 링크를 입력하거나 [나중에 어드민에서 직접 넣을게요]를 선택해 주세요.');
        return;
      }
      captureCurrentV90TurnDraft();
      if (!cd.objections_top2.length) cd.objections_top2 = [hesitationList[0] || '비용 대비 효과 걱정'];
      if (isPaidMemberVisualStepFlow()) {
        openV90PersuasionTurn(5, { withLiveTransition: false });
      } else {
        completeV90PersuasionAndOpenPreview();
      }
    };
  }
}

const V105_VISUAL_SLOTS_SPEC = [
  { key: 'brand_logo', icon: '🏷️', title: '브랜드 로고', desc: '신청페이지 상단 및 로고형 알림톡 헤더', maxDim: 600, preferPng: true },
  { key: 'hero_cover', icon: '🌟', title: '대표 표지 사진', desc: '신청페이지 첫 화면 메인 이미지', maxDim: 1200, preferPng: false },
  { key: 'field_case', icon: '📸', title: '현장·사례 사진', desc: '서비스 과정이나 실제 사례 사진', maxDim: 1200, preferPng: false },
  { key: 'profile_photo', icon: '👤', title: '대표자·담당자 사진', desc: '신뢰를 주는 프로필 사진', maxDim: 1200, preferPng: false }
];

function ensureActiveClientDraftId() {
  if (!ST.activeClientDraftId) {
    ST.activeClientDraftId = 'draft_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  }
  return ST.activeClientDraftId;
}

function warmupAppsScriptProxy(forceOpt) {
  const proxyUrl = getProxyUrl();
  if (!proxyUrl || !Toss || typeof Toss.warmupProxy !== 'function') return Promise.resolve({ ok: false, skipped: true });
  return Toss.warmupProxy(proxyUrl, { force: !!forceOpt }).catch(() => ({ ok: false }));
}

function prebuildSubmissionSeedPayload(coreCtxOverride) {
  const coreCtx = (coreCtxOverride && typeof coreCtxOverride === 'object')
    ? coreCtxOverride
    : buildCurrentCampaignCoreContext();
  ST.campaignCoreContext = coreCtx;
  const draftId = ensureActiveClientDraftId();
  const ctx = buildV91GenerationContext(coreCtx);
  const seed = enrichMasterPhotoPayload(Consult.assembleCampaign(null, ctx));
  const resolvedRecMode = (coreCtx && (coreCtx.campaign_recurrence_mode === 'one_time' || coreCtx.campaign_recurrence_mode === 'evergreen'))
    ? coreCtx.campaign_recurrence_mode
    : (typeof resolvePartnerRoasDefaultMode === 'function' ? resolvePartnerRoasDefaultMode(seed, ST) : 'evergreen');
  coreCtx.campaign_recurrence_mode = resolvedRecMode;
  ST.campaignRecurrenceMode = resolvedRecMode;
  seed.campaign_recurrence_mode = resolvedRecMode;
  seed.campaign_core_context = coreCtx;
  if (!seed.meta || typeof seed.meta !== 'object') seed.meta = {};
  seed.meta.campaign_recurrence_mode = resolvedRecMode;
  seed.meta.campaign_core_context = coreCtx;
  seed.meta.clientDraftId = draftId;
  seed.clientDraftId = draftId;
  if (!seed._SYS_META || typeof seed._SYS_META !== 'object') seed._SYS_META = {};
  seed._SYS_META.clientDraftId = draftId;
  if (Consult && typeof Consult.applyVisualAssetsToMasterPayload === 'function') {
    Consult.applyVisualAssetsToMasterPayload(seed, ST.v105VisualSlots);
  }
  if (Engine && typeof Engine.syncAdmin5TabsWithLegacyPayload === 'function') {
    Engine.syncAdmin5TabsWithLegacyPayload(seed);
  }
  if (Consult && typeof Consult.applyVisualAssetsToMasterPayload === 'function') {
    Consult.applyVisualAssetsToMasterPayload(seed, ST.v105VisualSlots);
  }
  ST.prebuiltSubmissionSeed = seed;
  return seed;
}

function readReusablePrevVisualAssets() {
  const acct = getCurrentAccountIdentity();
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const raw = localStorage.getItem(getScopedVisualAssetsKey(acct));
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && doesHubItemBelongToAccount(parsed, acct) && (parsed.brand_logo || parsed.profile_photo)) {
        return {
          brand_logo: parsed.brand_logo || null,
          profile_photo: parsed.profile_photo || null,
          savedAt: parsed.savedAt || ''
        };
      }
    }
  } catch (e) {}
  try {
    const hist = loadV94LocalSubmittedHistory();
    for (let i = 0; i < hist.length; i++) {
      const va = hist[i] && hist[i].visualAssets;
      if (va && (va.brand_logo || va.profile_photo)) {
        return {
          brand_logo: va.brand_logo || null,
          profile_photo: va.profile_photo || null,
          savedAt: hist[i].createdAt || ''
        };
      }
    }
  } catch (e2) {}
  return null;
}

function saveReusablePrevVisualAssets(slotsObj) {
  const s = (slotsObj && typeof slotsObj === 'object') ? slotsObj : (ST.v105VisualSlots || {});
  if (!s.brand_logo && !s.profile_photo) return;
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return;
    const acct = getCurrentAccountIdentity();
    const prev = readReusablePrevVisualAssets() || {};
    const next = {
      ownerKakaoId: acct.kakaoId || '',
      ownerPhoneDigits: acct.phoneDigits || '',
      brand_logo: s.brand_logo || prev.brand_logo || null,
      profile_photo: s.profile_photo || prev.profile_photo || null,
      savedAt: new Date().toISOString()
    };
    localStorage.setItem(getScopedVisualAssetsKey(acct), JSON.stringify(next));
  } catch (e) {}
}

function countActiveVisualSlots(slotsObj) {
  const s = (slotsObj && typeof slotsObj === 'object') ? slotsObj : (ST.v105VisualSlots || {});
  return V105_VISUAL_SLOTS_SPEC.reduce((acc, spec) => acc + (s[spec.key] && s[spec.key].dataUrl ? 1 : 0), 0);
}

function compressVisualSlotImage(fileOrDataUrl, slotKey) {
  const spec = V105_VISUAL_SLOTS_SPEC.find(x => x.key === slotKey) || { key: slotKey, maxDim: 1200, preferPng: false };
  const isLogo = spec.key === 'brand_logo' || spec.preferPng === true;
  const maxDimInit = isLogo ? 600 : 1200;
  const MAX_KB = 260;
  const fileName = (fileOrDataUrl && typeof fileOrDataUrl === 'object' && fileOrDataUrl.name)
    ? String(fileOrDataUrl.name)
    : (slotKey + (isLogo ? '.png' : '.jpg'));

  const readSourceDataUrl = () => new Promise((resolve, reject) => {
    if (typeof fileOrDataUrl === 'string' && fileOrDataUrl.indexOf('data:image/') === 0) {
      resolve(fileOrDataUrl);
      return;
    }
    if (typeof FileReader === 'function' && fileOrDataUrl) {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('이미지 파일을 읽지 못했어요.'));
      reader.readAsDataURL(fileOrDataUrl);
      return;
    }
    reject(new Error('지원되지 않는 이미지 형식입니다.'));
  });

  return readSourceDataUrl().then(srcUrl => new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width || 1;
        const natH = img.naturalHeight || img.height || 1;
        let maxDim = maxDimInit;
        let quality = 0.78;
        let outUrl = srcUrl;
        let outW = natW;
        let outH = natH;
        const mimePref = isLogo ? 'image/png' : 'image/jpeg';

        for (let attempt = 0; attempt < 6; attempt++) {
          const scale = Math.min(1, maxDim / Math.max(natW, natH));
          outW = Math.max(1, Math.round(natW * scale));
          outH = Math.max(1, Math.round(natH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx2d = canvas.getContext('2d');
          if (!ctx2d) break;
          if (!isLogo) {
            ctx2d.fillStyle = '#FFFFFF';
            ctx2d.fillRect(0, 0, outW, outH);
          }
          ctx2d.drawImage(img, 0, 0, outW, outH);
          const candidate = isLogo
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', quality);
          outUrl = candidate;
          const approxKb = Math.round((candidate.length * 0.75) / 1024);
          if (approxKb <= MAX_KB) break;
          if (isLogo) {
            maxDim = Math.max(200, Math.round(maxDim * 0.74));
          } else {
            quality = Math.max(0.50, Number((quality - 0.08).toFixed(2)));
            if (attempt >= 1) maxDim = Math.max(640, Math.round(maxDim * 0.82));
          }
        }
        const finalKb = Math.max(1, Math.round((outUrl.length * 0.75) / 1024));
        const ori = (outW / outH) < 0.92 ? 'portrait' : ((outW / outH) > 1.12 ? 'landscape' : 'square');
        resolve({
          slot_role: slotKey,
          dataUrl: outUrl,
          data_url: outUrl,
          image_url: outUrl,
          width: outW,
          height: outH,
          orientation: ori,
          kb: finalKb,
          mime: mimePref,
          fileName: fileName
        });
      } catch (eCanvas) {
        const kbFallback = Math.max(1, Math.round((srcUrl.length * 0.75) / 1024));
        resolve({
          slot_role: slotKey,
          dataUrl: srcUrl,
          data_url: srcUrl,
          image_url: srcUrl,
          width: img.naturalWidth || 0,
          height: img.naturalHeight || 0,
          orientation: slotKey === 'profile_photo' ? 'portrait' : 'landscape',
          kb: kbFallback,
          mime: isLogo ? 'image/png' : 'image/jpeg',
          fileName: fileName
        });
      }
    };
    img.onerror = () => {
      const kbFallback = Math.max(1, Math.round((srcUrl.length * 0.75) / 1024));
      resolve({
        slot_role: slotKey,
        dataUrl: srcUrl,
        data_url: srcUrl,
        image_url: srcUrl,
        width: 0,
        height: 0,
        orientation: slotKey === 'profile_photo' ? 'portrait' : 'landscape',
        kb: kbFallback,
        mime: isLogo ? 'image/png' : 'image/jpeg',
        fileName: fileName
      });
    };
    img.src = srcUrl;
  }));
}

function buildVisualSlotsGridHtml(slotsObj, idPrefix) {
  const s = (slotsObj && typeof slotsObj === 'object') ? slotsObj : {};
  return V105_VISUAL_SLOTS_SPEC.map(spec => {
    const item = s[spec.key];
    const hasImg = !!(item && item.dataUrl);
    return (
      '<div class="ib-v105-visual-slot' + (hasImg ? ' has-img' : '') + '" data-visual-slot="' + esc(spec.key) + '">' +
        '<div class="ib-v105-slot-head">' +
          '<span class="ib-v105-slot-title">' + spec.icon + ' ' + esc(spec.title) + '</span>' +
          (hasImg ? ('<span class="ib-v105-slot-kb">' + esc(item.kb || 1) + 'KB</span>') : '') +
        '</div>' +
        '<div class="ib-v105-slot-desc">' + esc(spec.desc) + '</div>' +
        '<div class="ib-v105-slot-preview" data-visual-pick="' + esc(spec.key) + '" role="button" tabindex="0">' +
          (hasImg
            ? ('<img src="' + esc(item.dataUrl) + '" alt="' + esc(spec.title) + ' 미리보기">')
            : '<span class="ib-v105-slot-placeholder">+ 이미지 선택</span>') +
        '</div>' +
        '<input type="file" accept="image/*" id="' + esc(idPrefix + '-file-' + spec.key) + '" data-visual-file-input="' + esc(spec.key) + '" hidden>' +
        '<div class="ib-v105-slot-actions">' +
          '<button type="button" class="ib-v105-slot-btn is-primary" data-visual-pick="' + esc(spec.key) + '">' + (hasImg ? '교체' : '사진 올리기') + '</button>' +
          (hasImg ? ('<button type="button" class="ib-v105-slot-btn is-danger" data-visual-remove="' + esc(spec.key) + '">삭제</button>') : '') +
        '</div>' +
      '</div>'
    );
  }).join('');
}

function bindVisualSlotsGridEvents(containerEl, slotsObj, onChanged) {
  if (!containerEl) return;
  $$('[data-visual-pick]', containerEl).forEach(el => {
    el.onclick = () => {
      const key = el.getAttribute('data-visual-pick');
      const inp = containerEl.querySelector('[data-visual-file-input="' + key + '"]');
      if (inp) inp.click();
    };
  });
  $$('[data-visual-remove]', containerEl).forEach(btn => {
    btn.onclick = () => {
      const key = btn.getAttribute('data-visual-remove');
      slotsObj[key] = null;
      if (typeof onChanged === 'function') onChanged();
    };
  });
  $$('[data-visual-file-input]', containerEl).forEach(inp => {
    inp.onchange = async () => {
      const key = inp.getAttribute('data-visual-file-input');
      const file = inp.files && inp.files[0];
      if (!file) return;
      try {
        const compressed = await compressVisualSlotImage(file, key);
        slotsObj[key] = compressed;
        if (key === 'brand_logo' || key === 'profile_photo') {
          saveReusablePrevVisualAssets(slotsObj);
        }
        if (typeof onChanged === 'function') onChanged();
      } catch (err) {
        showBotToast('이미지 처리 중 오류가 발생했습니다. 다른 파일로 시도해 주세요.');
      }
      inp.value = '';
    };
  });
}

function reusePrevVisualAssets(targetSlotsObj) {
  const prev = readReusablePrevVisualAssets();
  if (!prev) {
    showBotToast('불러올 이전 캠페인 로고·프로필이 아직 없어요.');
    return false;
  }
  const dest = (targetSlotsObj && typeof targetSlotsObj === 'object') ? targetSlotsObj : ST.v105VisualSlots;
  let loadedCount = 0;
  if (prev.brand_logo && prev.brand_logo.dataUrl) {
    dest.brand_logo = Object.assign({}, prev.brand_logo);
    loadedCount++;
  }
  if (prev.profile_photo && prev.profile_photo.dataUrl) {
    dest.profile_photo = Object.assign({}, prev.profile_photo);
    loadedCount++;
  }
  if (loadedCount > 0) {
    showBotToast('이전 캠페인의 로고·프로필을 불러왔어요.');
    return true;
  }
  return false;
}

/* ── [V10.5-3 과제 2] 유료 고객 독립 Step 5 (🖼️ 5/5 · 신청페이지·메시지용 로고·사진) ── */
function renderStep5VisualUploadCard() {
  const v = ensureV90State();
  v.persuasionActive = true;
  v.persuasionTurn = 5;
  v.maxReachedTurn = Math.max(Number(v.maxReachedTurn) || 5, 5);
  v.persuasionDone = false;
  if (ST.stage !== 'brain') goStage('brain');

  // Step 5 진입 즉시 Apps Script 사전 워밍업 + 시드 페이로드 백그라운드 선조립
  warmupAppsScriptProxy();
  try { prebuildSubmissionSeedPayload(); } catch (ePre) {}

  const prevReusable = readReusablePrevVisualAssets();
  const hasPrevReusable = !!(prevReusable && (prevReusable.brand_logo || prevReusable.profile_photo));

  const cardHtml =
    '<div class="ib-v90-card ib-focus-card" id="ib-focus-step5-visuals" data-step="5" data-turn="5">' +
      '<div class="ib-focus-head">' +
        '<div class="ib-focus-head-left">' +
          '<button type="button" class="ib-v104-icon-back-btn is-sm" id="btn-step5-back" aria-label="이전 단계" title="이전 단계">←</button>' +
          '<span class="ib-v90-badge">🖼️ 5/5 · 신청페이지·메시지용 로고·사진</span>' +
        '</div>' +
      '</div>' +
      '<div class="ib-v105-section-block">' +
        '<h3 class="ib-focus-title">전문가가 신청페이지와 카톡 메시지에 반영할 로고·사진을 올려주세요</h3>' +
        (hasPrevReusable
          ? ('<div class="ib-v105-reuse-bar">' +
              '<button type="button" class="ib-v105-reuse-btn" id="btn-reuse-prev-visual-assets">' + gmtUiIcon('refresh', 14) + '<span>이전 캠페인 로고·프로필 불러오기</span></button>' +
            '</div>')
          : '') +
        '<div class="ib-v105-visual-grid" id="ib-step5-visual-grid">' +
          buildVisualSlotsGridHtml(ST.v105VisualSlots, 'ib-step5') +
        '</div>' +
      '</div>' +
      '<div class="ib-handoff-error-banner" id="ib-turn-d-submit-error" role="alert" hidden></div>' +
      '<button type="button" class="ib-v105-next-btn" id="btn-submit-paid-fasttrack">⚡ 전문가 패스트트랙 세팅 의뢰하기 →</button>' +
      '<button type="button" class="ib-v105-step5-skip-btn" id="btn-skip-photos-paid-fasttrack">사진은 나중에 올리고 먼저 세팅 의뢰하기</button>' +
    '</div>';

  mountV90CardInChatStream('turn-5', cardHtml, { activeStep: 5 });
  renderStrategyAssemblyBar();
  renderBottomSheetUniversalInterviewChat('로고나 사진에 관해 전문가에게 전할 메모가 있으면 적어주세요');
  resetActiveStageScrollTop();

  const card = $('#ib-focus-step5-visuals');
  if (!card) return;

  const gridEl = $('#ib-step5-visual-grid', card);
  const refreshGrid = () => {
    if (!gridEl) return;
    gridEl.innerHTML = buildVisualSlotsGridHtml(ST.v105VisualSlots, 'ib-step5');
    bindVisualSlotsGridEvents(gridEl, ST.v105VisualSlots, refreshGrid);
  };
  bindVisualSlotsGridEvents(gridEl, ST.v105VisualSlots, refreshGrid);

  const reuseBtn = $('#btn-reuse-prev-visual-assets', card);
  if (reuseBtn) {
    reuseBtn.onclick = () => {
      if (reusePrevVisualAssets(ST.v105VisualSlots)) {
        refreshGrid();
      }
    };
  }

  const backBtn = $('#btn-step5-back', card);
  if (backBtn) {
    backBtn.onclick = () => {
      openV90PersuasionTurn(4, { isBackNav: true, withLiveTransition: false });
    };
  }

  const submitPaidBtn = $('#btn-submit-paid-fasttrack', card);
  const skipPaidBtn = $('#btn-skip-photos-paid-fasttrack', card);
  const lockStep5SubmitButtons = () => {
    if (submitPaidBtn) {
      submitPaidBtn.disabled = true;
      submitPaidBtn.textContent = '사진과 시안을 안전하게 접수 중입니다 · 최대 20~30초 소요';
    }
    if (skipPaidBtn) skipPaidBtn.disabled = true;
  };
  if (submitPaidBtn) {
    submitPaidBtn.onclick = () => {
      if (ST.isSubmitting || submitPaidBtn.disabled) return;
      lockStep5SubmitButtons();
      saveReusablePrevVisualAssets(ST.v105VisualSlots);
      completeV90PersuasionAndOpenPreview({ forceDirectSubmit: true, queueLane: 'fast_track' });
    };
  }

  if (skipPaidBtn) {
    skipPaidBtn.onclick = () => {
      if (ST.isSubmitting || skipPaidBtn.disabled) return;
      lockStep5SubmitButtons();
      completeV90PersuasionAndOpenPreview({ forceDirectSubmit: true, queueLane: 'fast_track', skipVisuals: true });
    };
  }
}

/* ── [V10.5-3 과제 3] 응모 완료 직후 & 허브 공용 4슬롯 로고·사진 모달 (#ib-visual-asset-uploader-modal) ── */
let V105_MODAL_SLOTS_DRAFT = { brand_logo: null, hero_cover: null, field_case: null, profile_photo: null };

function updateLocalHistoryVisualInfo(fileId, visualSlots, count) {
  const fid = String(fileId || '').trim();
  if (!fid) return;
  try {
    if (Array.isArray(ST.hub.campaigns)) {
      ST.hub.campaigns.forEach(c => {
        if (c && String(c.fileId) === fid) {
          c.visualAssetCount = count;
          c.visualAssets = Object.assign({}, visualSlots);
        }
      });
    }
    if (typeof localStorage !== 'undefined' && localStorage) {
      const acct = getCurrentAccountIdentity();
      const list = loadV94LocalSubmittedHistory();
      let updated = false;
      list.forEach(h => {
        if (h && String(h.fileId) === fid) {
          h.visualAssetCount = count;
          h.visualAssets = Object.assign({}, visualSlots);
          h.updatedAtMs = Date.now();
          h.sortTsMs = h.updatedAtMs;
          h.updatedAt = new Date(h.updatedAtMs).toISOString();
          updated = true;
        }
      });
      if (updated) {
        localStorage.setItem(getScopedHubSubmitsKey(acct), JSON.stringify(list.slice(0, 20)));
      }
    }
  } catch (e) {}
}

function openVisualAssetUploaderModal(opts) {
  const o = opts || {};
  const targetFileId = String(o.fileId || ST.selfEdit.fileId || (ST.lastSubmitResult && ST.lastSubmitResult.fileId) || '').trim();
  const modal = $('#ib-visual-asset-uploader-modal');
  if (!modal) return false;
  ST.visualModalTargetFileId = targetFileId;
  ST.visualModalSource = String(o.source || 'post_submit');

  // 기존 캠페인에 저장된 슬롯이 있으면 불러오기
  const histMatch = loadV94LocalSubmittedHistory().find(h => h && String(h.fileId) === targetFileId);
  const srcSlots = (histMatch && histMatch.visualAssets)
    ? histMatch.visualAssets
    : (ST.v105VisualSlots || {});
  V105_MODAL_SLOTS_DRAFT = {
    brand_logo: srcSlots.brand_logo ? Object.assign({}, srcSlots.brand_logo) : null,
    hero_cover: srcSlots.hero_cover ? Object.assign({}, srcSlots.hero_cover) : null,
    field_case: srcSlots.field_case ? Object.assign({}, srcSlots.field_case) : null,
    profile_photo: srcSlots.profile_photo ? Object.assign({}, srcSlots.profile_photo) : null
  };

  const errEl = $('#ib-visual-modal-error');
  if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
  const saveBtn = $('#btn-save-visual-assets-to-campaign');
  if (saveBtn) {
    saveBtn.disabled = false;
    saveBtn.textContent = '이 캠페인에 로고·사진 저장하기';
  }

  const reuseWrap = $('#ib-visual-modal-reuse-wrap');
  const prevReusable = readReusablePrevVisualAssets();
  if (reuseWrap) {
    if (prevReusable && (prevReusable.brand_logo || prevReusable.profile_photo)) {
      reuseWrap.hidden = false;
      reuseWrap.innerHTML = '<button type="button" class="ib-v105-reuse-btn" id="btn-modal-reuse-prev-visuals">' + gmtUiIcon('refresh', 14) + '<span>이전 캠페인 로고·프로필 불러오기</span></button>';
      const mReuseBtn = $('#btn-modal-reuse-prev-visuals', reuseWrap);
      if (mReuseBtn) {
        mReuseBtn.onclick = () => {
          if (reusePrevVisualAssets(V105_MODAL_SLOTS_DRAFT)) renderModalVisualGrid();
        };
      }
    } else {
      reuseWrap.hidden = true;
      reuseWrap.innerHTML = '';
    }
  }

  const gridEl = $('#ib-visual-modal-slots-grid');
  function renderModalVisualGrid() {
    if (!gridEl) return;
    gridEl.innerHTML = buildVisualSlotsGridHtml(V105_MODAL_SLOTS_DRAFT, 'ib-vmodal');
    bindVisualSlotsGridEvents(gridEl, V105_MODAL_SLOTS_DRAFT, renderModalVisualGrid);
  }
  renderModalVisualGrid();

  const closeBtn = $('#btn-ib-visual-modal-close');
  if (closeBtn) closeBtn.onclick = () => closeVisualAssetUploaderModal();
  if (saveBtn) saveBtn.onclick = () => saveVisualAssetsToCampaign();

  modal.hidden = false;
  return true;
}

function closeVisualAssetUploaderModal() {
  const modal = $('#ib-visual-asset-uploader-modal');
  if (modal) modal.hidden = true;
  return true;
}

async function saveVisualAssetsToCampaign() {
  const targetFileId = String(ST.visualModalTargetFileId || '').trim();
  const errEl = $('#ib-visual-modal-error');
  const saveBtn = $('#btn-save-visual-assets-to-campaign');
  const assetCount = countActiveVisualSlots(V105_MODAL_SLOTS_DRAFT);

  if (assetCount <= 0) {
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = '⚠️ 로고나 사진을 1장 이상 선택한 뒤 저장해 주세요.';
    }
    return { ok: false, reason: 'NO_ASSETS' };
  }
  if (!targetFileId) {
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = '⚠️ 대상 캠페인 접수번호(fileId)를 찾을 수 없습니다.';
    }
    return { ok: false, reason: 'NO_FILE_ID' };
  }
  if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = '사진을 안전하게 저장 중입니다 · 최대 20~30초 소요';
  }

  ST.v105VisualSlots = {
    brand_logo: V105_MODAL_SLOTS_DRAFT.brand_logo ? Object.assign({}, V105_MODAL_SLOTS_DRAFT.brand_logo) : null,
    hero_cover: V105_MODAL_SLOTS_DRAFT.hero_cover ? Object.assign({}, V105_MODAL_SLOTS_DRAFT.hero_cover) : null,
    field_case: V105_MODAL_SLOTS_DRAFT.field_case ? Object.assign({}, V105_MODAL_SLOTS_DRAFT.field_case) : null,
    profile_photo: V105_MODAL_SLOTS_DRAFT.profile_photo ? Object.assign({}, V105_MODAL_SLOTS_DRAFT.profile_photo) : null
  };
  saveReusablePrevVisualAssets(ST.v105VisualSlots);

  let baseMaster = (ST.lastGeneratedCampaign && ST.lastGeneratedCampaign.meta && String(ST.lastGeneratedCampaign.meta.file_id || '') === targetFileId)
    ? JSON.parse(JSON.stringify(ST.lastGeneratedCampaign))
    : prebuildSubmissionSeedPayload();
  if (!baseMaster.meta || typeof baseMaster.meta !== 'object') baseMaster.meta = {};
  baseMaster.meta.file_id = targetFileId;
  baseMaster.meta.visual_asset_update = true;
  if (Consult && typeof Consult.applyVisualAssetsToMasterPayload === 'function') {
    Consult.applyVisualAssetsToMasterPayload(baseMaster, ST.v105VisualSlots);
  }
  const normalized = normalizeV94SubmissionPayload(baseMaster, baseMaster.campaign_core_context || buildCurrentCampaignCoreContext());
  const finalMaster = normalized.master;
  const cloudMaster = normalized.cloudMaster;
  const metaSummary = normalized.metaSummary;
  finalMaster.meta.file_id = targetFileId;
  cloudMaster.meta.file_id = targetFileId;

  const isExplicitLocalMock = !!(typeof window !== 'undefined' && window.__GMT_TEST_MOCK_SUBMIT === true);
  const proxyUrl = getProxyUrl();

  let cloudRes = { ok: true, fileId: targetFileId, visualMerged: true, visualAssetCount: assetCount };
  if (!isExplicitLocalMock && proxyUrl && Toss && typeof Toss.submitCampaign === 'function') {
    try {
      const visTimeoutMs = (typeof resolveCampaignSubmitTimeoutMs === 'function')
        ? resolveCampaignSubmitTimeoutMs(true)
        : 60000;
      cloudRes = await Toss.submitCampaign(proxyUrl, {
        fileId: targetFileId,
        existingFileId: targetFileId,
        visualAssetUpdate: true,
        mergeVisualAssets: true,
        visualAssetCount: assetCount,
        timeoutMs: visTimeoutMs,
        userToken: metaSummary.sessionToken || ST.userToken || ST.partnerToken || '',
        partnerToken: ST.partnerToken || metaSummary.sessionToken || ST.userToken || '',
        sessionToken: metaSummary.sessionToken || ST.userToken || '',
        kakao_user_id: metaSummary.kakaoId,
        kakaoId: metaSummary.kakaoId,
        name: metaSummary.ownerName,
        kakaoNickname: metaSummary.kakaoNickname,
        phone: metaSummary.phone,
        applicantPhone: metaSummary.applicantPhone,
        role: metaSummary.role,
        plan: metaSummary.plan,
        tier: metaSummary.tier,
        v10PlanTier: (typeof resolveCurrentV10PlanTier === 'function') ? resolveCurrentV10PlanTier() : 'general',
        partnerName: metaSummary.partnerName,
        channelName: metaSummary.channelName,
        brandName: metaSummary.brandName,
        channelSearchId: metaSummary.channelSearchId || (ST.channelLink && ST.channelLink.channel_search_id) || '',
        campaignTitle: metaSummary.campaignTitle,
        industry: metaSummary.industry,
        handoff_status: 'expert_pending',
        adminBypass: !!ST.isAdminBypass,
        skip_image_gen: true
      }, cloudMaster);
    } catch (netErr) {
      if (errEl) {
        errEl.hidden = false;
        errEl.textContent = '⚠️ ' + ((netErr && netErr.message) || '로고·사진 저장 중 네트워크 오류가 발생했습니다.');
      }
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = '이 캠페인에 로고·사진 저장하기';
      }
      return { ok: false, error: (netErr && netErr.message) || 'NETWORK_ERROR' };
    }
  }

  if (typeof normalizeCampaignSubmitSuccessResult === 'function') {
    cloudRes = normalizeCampaignSubmitSuccessResult(cloudRes, targetFileId) || cloudRes;
  }
  if (!cloudRes || cloudRes.ok !== true) {
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = '⚠️ ' + ((cloudRes && (cloudRes.error || cloudRes.message)) || '로고·사진 저장에 실패했습니다.');
    }
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = '이 캠페인에 로고·사진 저장하기';
    }
    return { ok: false, error: (cloudRes && cloudRes.error) || 'SAVE_FAILED' };
  }

  ST.lastGeneratedCampaign = finalMaster;
  Engine.saveBridgeCampaign(finalMaster);
  updateLocalHistoryVisualInfo(targetFileId, ST.v105VisualSlots, assetCount);

  const badgeEl = $('#ib-post-submit-visual-badge');
  if (badgeEl) {
    badgeEl.hidden = false;
    badgeEl.textContent = '✓ 로고·사진 ' + assetCount + '장 전달 완료';
  }
  const openPostBtn = $('#btn-open-post-submit-visual-modal');
  if (openPostBtn) {
    openPostBtn.textContent = '로고·사진 추가·변경하기 (' + assetCount + '장)';
  }
  if (ST.stage === 'hub') {
    renderCampaignHub();
  }
  closeVisualAssetUploaderModal();
  showBotToast('✅ 로고·사진 ' + assetCount + '장을 이 캠페인에 안전하게 저장했어요!');
  return { ok: true, fileId: targetFileId, visualAssetCount: assetCount, cloudResult: cloudRes, master: finalMaster };
}

function openV90PersuasionTurn(turnNum, opts) {
  opts = opts || {};
  const maxTurn = isPaidMemberVisualStepFlow() ? 5 : 4;
  const n = Math.max(1, Math.min(maxTurn, Number(turnNum) || 2));

  if (LIVE_PROG_CTRL.transitionTimer) {
    clearTimeout(LIVE_PROG_CTRL.transitionTimer);
    LIVE_PROG_CTRL.transitionTimer = null;
  }

  if (n === 1) {
    reopenV90LinkSummaryGateFromBack();
    return;
  }
  if (n === 2) {
    renderStep2LandingBenefitCard();
    return;
  }
  if (n === 3) {
    renderStep3FormAndHappyCallCard();
    return;
  }
  if (n === 5 && isPaidMemberVisualStepFlow()) {
    renderStep5VisualUploadCard();
    return;
  }
  renderStep4KakaoSeriesCard();
}


function syncBlueprintLeadToBackend(master, coreCtx, draftEntry) {
  const isExplicitLocalMock = !!(typeof window !== 'undefined' && window.__GMT_TEST_MOCK_SUBMIT === true);
  const proxyUrl = getProxyUrl();
  if (isExplicitLocalMock || !proxyUrl || !Toss || typeof Toss.syncBlueprintLead !== 'function') {
    return Promise.resolve({ ok: false, skipped: true });
  }
  const acct = getCurrentAccountIdentity();
  if (!acct.isAuthenticated && !ST.userToken && !ST.partnerToken) {
    return Promise.resolve({ ok: false, skipped: true, reason: 'UNAUTHENTICATED' });
  }
  const clientDraftId = String(
    (draftEntry && draftEntry.clientDraftId) ||
    (master && master.clientDraftId) ||
    ST.activeClientDraftId ||
    ST.activeBlueprintDraftId || ''
  ).trim();
  if (!clientDraftId) return Promise.resolve({ ok: false, skipped: true });
  if (!ST.syncedBlueprintDraftIds || typeof ST.syncedBlueprintDraftIds !== 'object') {
    ST.syncedBlueprintDraftIds = {};
  }
  if (ST.syncedBlueprintDraftIds[clientDraftId]) {
    return Promise.resolve({ ok: true, alreadySynced: true, clientDraftId });
  }
  ST.syncedBlueprintDraftIds[clientDraftId] = true;

  const brandName = String(
    (draftEntry && draftEntry.brandName) ||
    toCleanDisplayText(ST.brandName, '') ||
    (master && master.meta && master.meta.brand_name) || ''
  ).trim();
  const sessionPartnerCh = String(
    (ST.user && ST.user.channelName) ||
    (ST.partnerInfo && ST.partnerInfo.businessName) || ''
  ).trim();
  const channelName = String(
    sessionPartnerCh ||
    brandName ||
    (draftEntry && draftEntry.channelName) || ''
  ).trim();
  const offerName = String((coreCtx && coreCtx.core_offer && coreCtx.core_offer.name) || '').trim();
  const campaignTitle = offerName || (draftEntry && draftEntry.title) || brandName || '맞춤 캠페인';
  const ownerName = String((ST.user && ST.user.name) || (ST.partnerInfo && ST.partnerInfo.ownerName) || '고객님').trim();

  return Toss.syncBlueprintLead(proxyUrl, {
    userToken: ST.userToken || ST.partnerToken || '',
    partnerToken: ST.partnerToken || ST.userToken || '',
    kakao_user_id: acct.kakaoId || '',
    kakaoId: acct.kakaoId || '',
    phone: acct.phoneDigits || '',
    name: ownerName,
    kakaoNickname: String((ST.user && ST.user.kakaoNickname) || (ST.partnerInfo && ST.partnerInfo.kakaoNickname) || '').trim(),
    channelName: channelName,
    brandName: brandName || channelName,
    campaignTitle: campaignTitle,
    title: (draftEntry && draftEntry.title) || (channelName && offerName ? (channelName + ' · ' + offerName) : campaignTitle),
    clientDraftId: clientDraftId,
    createdAtMs: (draftEntry && draftEntry.createdAtMs) || Date.now(),
    updatedAtMs: (draftEntry && draftEntry.updatedAtMs) || Date.now(),
    payload: master
  }).then(res => {
    if (res && res.ok && res.fileId) {
      if (master && master.meta) master.meta.blueprint_file_id = res.fileId;
      saveV104LocalBlueprintDraft(master, coreCtx, {
        draftId: clientDraftId,
        serverFileId: String(res.fileId),
        nowMs: Number(res.updatedAtMs) || (draftEntry && draftEntry.updatedAtMs) || Date.now()
      });
    }
    return res || { ok: false };
  }).catch(() => {
    delete ST.syncedBlueprintDraftIds[clientDraftId];
    return { ok: false };
  });
}


function openStrategicBlueprintView(master, opts) {
  const o = opts || {};
  if (!master || typeof master !== 'object') return false;
  ST.isUnlinkedTeaserMode = false;
  master.handoff_status = 'blueprint_pending';
  if (!master.meta || typeof master.meta !== 'object') master.meta = {};
  master.meta.handoff_status = 'blueprint_pending';
  const coreCtx = master.campaign_core_context || ST.campaignCoreContext || buildCurrentCampaignCoreContext();
  const bpRecMode = (typeof resolvePartnerRoasDefaultMode === 'function')
    ? resolvePartnerRoasDefaultMode(master, ST)
    : ((coreCtx && coreCtx.campaign_recurrence_mode) || ST.campaignRecurrenceMode || 'evergreen');
  coreCtx.campaign_recurrence_mode = bpRecMode;
  master.campaign_recurrence_mode = bpRecMode;
  master.meta.campaign_recurrence_mode = bpRecMode;
  ST.campaignRecurrenceMode = bpRecMode;
  ST.lastGeneratedCampaign = master;
  ST.pendingV94Master = master;
  ST.pendingV94CoreCtx = coreCtx;

  // V10.5-3 과제 1: 설계도 진입 즉시 백그라운드 Apps Script 사전 워밍업 + 시드 페이로드 선조립 준비
  warmupAppsScriptProxy();
  try {
    ensureActiveClientDraftId();
    ST.prebuiltSubmissionSeed = master;
  } catch (eSeed) {}

  if (!o.skipResave) {
    const savedDraft = saveV104LocalBlueprintDraft(master, coreCtx);
    if (!o.skipServerSync && savedDraft) {
      syncBlueprintLeadToBackend(master, coreCtx, savedDraft);
    }
  }

  if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
  if ($('#consult-app')) $('#consult-app').hidden = false;
  goStage('blueprint');

  const bp = (Consult && typeof Consult.buildStrategicBlueprintData === 'function')
    ? Consult.buildStrategicBlueprintData(master, coreCtx)
    : {
        brandName: ST.brandName || '우리 브랜드',
        leadMagnet: coreCtx.lead_magnet || '맞춤 무료 혜택',
        qualifyingLabel: '고객 관심사 자동 분류',
        coreOfferName: (coreCtx.core_offer && coreCtx.core_offer.name) || '핵심 본 상품',
        priceBand: (coreCtx.core_offer && coreCtx.core_offer.price_band) || '',
        ahaMoment: coreCtx.aha_moment || '',
        messageCount: 4,
        costPerLeadKrw: 75,
        formulaNodes: [],
        timelineHooks: []
      };

  const host = $('#ib-strategic-blueprint-view');
  if (host) {
    host.setAttribute('data-blueprint-ready', '1');
    host.setAttribute('data-blueprint-draft-id', String(ST.activeBlueprintDraftId || ''));
    host.setAttribute('data-blueprint-goal', String(bp.goalType || 'consultation'));

    const p1 = bp.phase1 || { badge: 'Phase 1 · 사전 예열', title: '초기 신뢰 각인', steps: [] };
    const bc = bp.branchCore || {
      badge: '⚡ 고마워톡 뜰채 자동 분기',
      title: '핵심 안내 클릭·예약 반응 자동 체크',
      subtitle: '반응 여부에 따라 고관심 고객과 관망 고객을 자동 분리합니다.',
      trackALabel: '고관심 반응 고객',
      trackBLabel: '미열람·관망 고객'
    };
    const p2 = bp.phase2 || {};
    const trA = p2.trackA || { badge: '🟢 트랙 A · 고관심 반응 고객', title: '72시간 골든타임 결제 클로징', steps: [] };
    const trB = p2.trackB || { badge: '🟠 트랙 B · 미열람 관망 고객', title: '부담 없는 재점화 & 고관심 구제', steps: [] };
    const kp = bp.kakaoPreview || {
      senderName: bp.brandName || '우리 브랜드',
      badge: '핵심 설득 카톡 미리보기',
      header: '맞춤 안내',
      body: '신청해 주셔서 감사합니다. 72시간 한정 안내 혜택을 확인해 보세요.',
      buttonLabel: '상세 안내 바로 확인하기'
    };
    const checks = Array.isArray(bp.expertChecklist) && bp.expertChecklist.length
      ? bp.expertChecklist
      : ['맞춤 신청페이지 & 디자인 제작', '참석·반응 자동 분기 폼 & 메시지 세팅', '카카오 알림톡 심사 통과 검수 완료'];

    host.innerHTML =
      '<div class="ib-bp-body">' +
        '<div class="ib-bp-card" id="ib-bp-hero-card">' +
          '<div class="ib-bp-top-row">' +
            '<span class="ib-bp-eyebrow">🎯 ' + esc(bp.goalLabel || '자동 분기 전략 설계도') + '</span>' +
            '<span class="ib-bp-autosave-pill" id="ib-bp-autosave-pill">자동 임시저장됨</span>' +
          '</div>' +
          '<h2 class="ib-bp-title" id="ib-bp-headline">' + esc(bp.headline || (bp.brandName + ' 자동 분기 & 72시간 클로징 설계도')) + '</h2>' +
          '<div class="ib-bp-econ-chip" id="ib-bp-econ-chip">💰 ' + esc(bp.economicsBadgeText || ('1인 풀코스 발송비 약 ' + (bp.costPerLeadKrw || 75) + '원 · 채널 미추가 고객 알림톡 자동 구제 포함')) + '</div>' +
          ((ST.v90 && ST.v90.coreDraft && ST.v90.coreDraft.series_cap_notice)
            ? ('<div class="ib-series-cap-notice" id="ib-bp-series-cap-notice" data-series-cap-notice="1" style="margin-top:8px">📌 ' + esc(ST.v90.coreDraft.series_cap_notice) + '</div>')
            : '') +
        '</div>' +
        '<div class="ib-bp-card" id="ib-bp-phase1-card">' +
          '<div class="ib-bp-phase-head">' +
            '<span class="ib-bp-phase-badge">' + esc(p1.badge) + '</span>' +
            '<div class="ib-bp-phase-title">' + esc(p1.title) + '</div>' +
          '</div>' +
          '<div class="ib-bp-timeline" id="ib-bp-timeline">' +
            (p1.steps || []).map(st =>
              '<div class="ib-bp-timeline-item">' +
                '<span class="ib-bp-time-pill">' + esc(st.timing) + '</span>' +
                '<div class="ib-bp-hook-col">' +
                  '<span class="ib-bp-hook-title">' + esc(st.title) + '</span>' +
                  '<span class="ib-bp-hook-detail">' + esc(st.detail) + '</span>' +
                '</div>' +
              '</div>'
            ).join('') +
          '</div>' +
        '</div>' +
        '<div class="ib-bp-branch-banner" id="ib-bp-branch-core">' +
          '<span class="ib-bp-branch-pill">' + esc(bc.badge) + '</span>' +
          '<div class="ib-bp-branch-title">' + esc(bc.title) + '</div>' +
          '<div class="ib-bp-branch-sub">' + esc(bc.subtitle) + '</div>' +
          '<div class="ib-bp-branch-split-row">' +
            '<div class="ib-bp-branch-split-pill is-a">🟢 ' + esc(bc.trackALabel) + ' ➔ 72h 클로징</div>' +
            '<div class="ib-bp-branch-split-pill is-b">🟠 ' + esc(bc.trackBLabel) + ' ➔ 재점화 구제</div>' +
          '</div>' +
        '</div>' +
        '<div class="ib-bp-tracks-wrap" id="ib-bp-phase2-tracks">' +
          '<div class="ib-bp-track-card is-track-a" id="ib-bp-track-a">' +
            '<div class="ib-bp-track-head">' +
              '<span class="ib-bp-track-badge">' + esc(trA.badge) + '</span>' +
              '<div class="ib-bp-track-title">' + esc(trA.title) + '</div>' +
            '</div>' +
            (trA.steps || []).map(st =>
              '<div class="ib-bp-track-step">' +
                '<div class="ib-bp-track-step-top">' +
                  '<span class="ib-bp-track-timing">' + esc(st.timing) + '</span>' +
                  '<span class="ib-bp-track-step-title">' + esc(st.title) + '</span>' +
                '</div>' +
                '<div class="ib-bp-track-step-detail">' + esc(st.detail) + '</div>' +
              '</div>'
            ).join('') +
          '</div>' +
          '<div class="ib-bp-track-card is-track-b" id="ib-bp-track-b">' +
            '<div class="ib-bp-track-head">' +
              '<span class="ib-bp-track-badge">' + esc(trB.badge) + '</span>' +
              '<div class="ib-bp-track-title">' + esc(trB.title) + '</div>' +
            '</div>' +
            (trB.steps || []).map(st =>
              '<div class="ib-bp-track-step">' +
                '<div class="ib-bp-track-step-top">' +
                  '<span class="ib-bp-track-timing">' + esc(st.timing) + '</span>' +
                  '<span class="ib-bp-track-step-title">' + esc(st.title) + '</span>' +
                '</div>' +
                '<div class="ib-bp-track-step-detail">' + esc(st.detail) + '</div>' +
              '</div>'
            ).join('') +
          '</div>' +
        '</div>' +
        '<div class="ib-bp-kakao-card" id="ib-bp-kakao-preview">' +
          '<div class="ib-bp-kakao-top">' +
            '<span class="ib-bp-kakao-sender">💬 ' + esc(kp.senderName) + '</span>' +
            '<span class="ib-bp-kakao-badge">' + esc(kp.badge) + '</span>' +
          '</div>' +
          '<div class="ib-bp-kakao-bubble">' +
            '<div class="ib-bp-kakao-hdr">' + esc(kp.header) + '</div>' +
            '<div class="ib-bp-kakao-body" id="ib-bp-kakao-preview-body">' + esc(kp.body) + '</div>' +
            '<div class="ib-bp-kakao-btn">' + esc(kp.buttonLabel) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="ib-bp-expert-checklist" id="ib-bp-expert-lock-badge">' +
          '<div class="ib-bp-expert-check-head">🛠️ 전담 전문가 무료 세팅 포함 내역</div>' +
          checks.map(chk => '<div class="ib-bp-expert-check-row">✓ ' + esc(chk) + '</div>').join('') +
        '</div>' +
      '</div>' +
      '<div class="ib-bp-sticky-cta-bar" id="ib-bp-sticky-cta-bar">' +
        '<button type="button" class="ib-bp-cta-btn" id="btn-open-free-event-page">' +
          '<span class="ib-cta-strike">149,000원</span>' +
          '<strong>첫 전문가 세팅 무료 신청 →</strong>' +
        '</button>' +
      '</div>';

    const openEventBtn = $('#btn-open-free-event-page');
    if (openEventBtn) {
      openEventBtn.onclick = () => openKakaoChannelLinkGate();
    }
  }
  resetActiveStageScrollTop();

  emitEmbedBridgeEvent('blueprint_ready', {
    brandName: bp.brandName,
    draftId: ST.activeBlueprintDraftId || '',
    ahaMoment: bp.ahaMoment || ''
  });
  return true;
}

function openUnlinkedTeaserTimeMachine(master) {
  if (!master || typeof master !== 'object') return false;
  ST.isUnlinkedTeaserMode = true;
  master.handoff_status = 'unlinked_teaser';
  if (!master.meta || typeof master.meta !== 'object') master.meta = {};
  master.meta.handoff_status = 'unlinked_teaser';
  ST.lastGeneratedCampaign = master;
  ST.pendingV94Master = master;
  ST.pendingV94CoreCtx = master.campaign_core_context || ST.campaignCoreContext || buildCurrentCampaignCoreContext();

  if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
  if ($('#consult-app')) $('#consult-app').hidden = false;
  goStage('self-edit');

  const cloned = JSON.parse(JSON.stringify(master));
  if (Engine && typeof Engine.syncAdmin5TabsWithLegacyPayload === 'function') {
    Engine.syncAdmin5TabsWithLegacyPayload(cloned);
  }
  ST.selfEdit.fileId = String(ST.selfEdit.fileId || ('teaser_v102_' + Date.now()));
  ST.selfEdit.campaign = cloned;
  ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(cloned));
  ST.selfEdit.initialState = JSON.parse(JSON.stringify(cloned));
  ST.selfEdit.rowMeta = { settingStatus: '미연동맛보기', settingConfirmed: false, handoff_status: 'unlinked_teaser' };
  ST.selfEdit.policy = PartnerEditHelper ? PartnerEditHelper.evaluateRevisionPolicy(ST.selfEdit.rowMeta) : null;
  ST.selfEdit.forbidden = false;
  ST.selfEdit.adminPreview = false;
  ST.selfEdit.adminReadOnly = false;
  ST.selfEdit.isReviewLink = false;
  ST.selfEdit.thumbMirrorReady = false;
  if ($('#pe-forbidden-wrap')) $('#pe-forbidden-wrap').hidden = true;
  if ($('#pe-editor-body')) $('#pe-editor-body').hidden = false;

  PE_SIM_STATE.inflowChannel = 'kakao';
  PE_SIM_STATE.selectedAnswers = {};
  PE_SIM_STATE.selectedBranch = 0;
  PE_SIM_STATE.seriesStage = 'unified';
  PE_SIM_STATE.seriesViewMode = 'simulation';
  PE_SIM_STATE.simCursor = 0;
  PE_SIM_STATE.simBranchChoice = null;
  PE_SIM_STATE.seriesStepCursor = 0;
  PE_SIM_STATE.seriesShowAll = false;
  PE_SIM_STATE.seriesAutoPlay = false;
  PE_PIN_STATE.enabled = false;
  PE_PIN_STATE.edits = {};
  PE_PIN_STATE.order = [];
  cancelLiveFieldDock();
  setPartnerInlineEditSkin(false, { skipAutoCommit: true });
  renderPartnerSelfEditor();
  renderPinEditChipTray();
  goPartnerSimStep('step4_series');
  updatePartnerSmartCta();

  emitEmbedBridgeEvent('teaser_ready', {
    brandName: ST.brandName || (cloned.meta && cloned.meta.brand_name) || '',
    trackType: (cloned.campaign_core_context && cloned.campaign_core_context.track_type) || '',
    ahaMoment: (cloned.campaign_core_context && cloned.campaign_core_context.aha_moment) || ''
  });
  return true;
}

function openKakaoChannelLinkGate(opts) {
  const o = opts || {};
  const modal = $('#ib-kakao-channel-link-gate');
  if (!modal) return false;
  const errEl = $('#ib-channel-gate-error');
  if (errEl) { errEl.hidden = true; errEl.innerHTML = ''; }
  const chk = $('#chk-channel-admin-invited');
  const inp = $('#inp-channel-search-id');
  const phoneInp = $('#inp-applicant-phone');
  if (chk) chk.checked = !!(ST.channelLink && ST.channelLink.admin_email_invited);
  if (inp) inp.value = (ST.channelLink && ST.channelLink.channel_search_id) || '';
  if (phoneInp) {
    const knownPhone = String(
      (ST.channelLink && ST.channelLink.applicant_phone) ||
      (ST.partnerInfo && ST.partnerInfo.phone) ||
      (ST.user && ST.user.phone) ||
      ''
    ).trim();
    if (!phoneInp.value && knownPhone) phoneInp.value = knownPhone;
  }
  const submitBtn = $('#btn-submit-linked-expert-request');
  if (submitBtn) submitBtn.disabled = false;
  modal.hidden = false;
  // V10.5-3 과제 1: 채널 게이트 진입 시에도 Apps Script 워밍업 + 시드 선조립 보장
  warmupAppsScriptProxy();
  if (!ST.prebuiltSubmissionSeed && !ST.pendingV94Master) {
    try { prebuildSubmissionSeedPayload(); } catch (ePreGate) {}
  }
  if (o.slotStatus && typeof renderDailySlotBadgeAndPanel === 'function') {
    renderDailySlotBadgeAndPanel(o.slotStatus);
  } else if (typeof refreshDailyFreeSlotStatus === 'function') {
    refreshDailyFreeSlotStatus();
  }
  return true;
}

function closeKakaoChannelLinkGate() {
  const modal = $('#ib-kakao-channel-link-gate');
  if (modal) modal.hidden = true;
  return true;
}

function copyGmtAdminEmail() {
  const email = V102_GMT_ADMIN_EMAIL;
  const btn = $('#btn-copy-gmt-admin-email');
  const markCopied = () => {
    if (btn) {
      btn.classList.add('is-copied');
      btn.textContent = '✅ 복사됨!';
      btn.setAttribute('data-copied', '1');
      if (btn._copyTimer) clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(() => {
        if (btn) {
          btn.classList.remove('is-copied');
          btn.textContent = '📋 복사';
        }
      }, 2200);
    }
    showBotToast('관리자 이메일(we_actionlearn@naver.com)이 복사되었어요.');
  };
  markCopied();
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(email).catch(() => fallbackCopyText(email));
      return true;
    }
  } catch (e) {}
  fallbackCopyText(email);
  return true;
}

function fallbackCopyText(txt) {
  try {
    const ta = document.createElement('textarea');
    ta.value = String(txt || '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  } catch (e) {}
}

async function submitLinkedExpertRequest() {
  if (ST.isSubmitting) return null;
  const chk = $('#chk-channel-admin-invited');
  const inp = $('#inp-channel-search-id');
  const phoneInp = $('#inp-applicant-phone');
  const errEl = $('#ib-channel-gate-error');
  const submitBtn = $('#btn-submit-linked-expert-request');

  const isInvited = !!(chk && chk.checked);
  const searchId = String((inp && inp.value) || '').trim();
  const applicantPhone = normalizeKakaoPhone(String((phoneInp && phoneInp.value) || '').trim());

  if (!isInvited) {
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = '⚠️ Step 1. 관리자 초대를 완료했습니다에 체크해 주세요.';
    }
    if (chk) {
      try { chk.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      chk.focus();
    }
    return { ok: false, blocked: true, reason: 'ADMIN_INVITE_UNCHECKED' };
  }
  if (!searchId) {
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = "⚠️ Step 2. 파트너님 카카오톡 채널 '검색용 아이디'를 입력해 주세요.";
    }
    if (inp) {
      try { inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      inp.focus();
    }
    return { ok: false, blocked: true, reason: 'SEARCH_ID_EMPTY' };
  }

  if (errEl) { errEl.hidden = true; errEl.innerHTML = ''; }
  if (submitBtn) submitBtn.disabled = true;

  const linkInfo = {
    admin_email_invited: true,
    admin_invite_email: V102_GMT_ADMIN_EMAIL,
    channel_search_id: searchId,
    applicant_phone: applicantPhone,
    linked_at: new Date().toISOString()
  };
  ST.channelLink = Object.assign({}, linkInfo);
  if (applicantPhone && ST.partnerInfo && !ST.partnerInfo.phone) {
    ST.partnerInfo.phone = applicantPhone;
  }
  if (applicantPhone && ST.user && !ST.user.phone) {
    ST.user.phone = applicantPhone;
  }
  const v = ensureV90State();
  v.coreDraft.kakao_channel_link = Object.assign({}, linkInfo);
  const coreCtx = buildCurrentCampaignCoreContext();
  coreCtx.kakao_channel_link = Object.assign({}, linkInfo);
  ST.campaignCoreContext = coreCtx;

  ST.isUnlinkedTeaserMode = false;
  closeKakaoChannelLinkGate();

  ST.isSubmitting = true;
  ST.isBusy = true;
  showLoadingOverlay('전담 전문가에게 전달 중이에요', {
    subject: ST.brandName || ST.subIndustry || '',
    motion: 'plane',
    icon: '🚀',
    context: 'submit',
    startPct: 15
  });

  // V10.5-3 과제 1: 제출 클릭 시 동기 LLM(TOSS.callAI) 호출 0건 — 백그라운드 선조립 시드 페이로드 즉시 사용!
  let master = ST.prebuiltSubmissionSeed || ST.pendingV94Master || ST.lastGeneratedCampaign || (ST.selfEdit && ST.selfEdit.campaign) || null;
  if (!master || typeof master !== 'object') {
    master = prebuildSubmissionSeedPayload(coreCtx);
  }
  master.campaign_core_context = coreCtx;
  if (!master.meta || typeof master.meta !== 'object') master.meta = {};
  master.meta.campaign_core_context = coreCtx;
  master.handoff_status = 'expert_pending';
  master.meta.handoff_status = 'expert_pending';
  master.meta.clientDraftId = ensureActiveClientDraftId();
  master.clientDraftId = master.meta.clientDraftId;

  const res = await finalizeV94ExpertPendingSubmission(master, coreCtx, {
    fromChannelLinkGate: true,
    applicantPhone: applicantPhone,
    channelSearchId: searchId
  });
  if (res && res.ok) {
    emitEmbedBridgeEvent('channel_gate_submitted', {
      fileId: res.fileId || '',
      channel_search_id: searchId,
      brandName: ST.brandName || ''
    });
  } else if (submitBtn) {
    submitBtn.disabled = false;
  }
  return res;
}

function openGeneratedCampaignInSelfEdit(master) {
  if (!master || typeof master !== 'object') return false;
  if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
  if ($('#consult-app')) $('#consult-app').hidden = false;
  goStage('self-edit');

  const cloned = JSON.parse(JSON.stringify(master));
  if (Engine && typeof Engine.syncAdmin5TabsWithLegacyPayload === 'function') {
    Engine.syncAdmin5TabsWithLegacyPayload(cloned);
  }
  ST.selfEdit.fileId = String(ST.selfEdit.fileId || ('local_v91_' + Date.now()));
  ST.selfEdit.campaign = cloned;
  ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(cloned));
  ST.selfEdit.initialState = JSON.parse(JSON.stringify(cloned));
  ST.selfEdit.rowMeta = ST.selfEdit.rowMeta || { settingStatus: '시안검토중', settingConfirmed: false };
  ST.selfEdit.policy = ST.selfEdit.policy || (PartnerEditHelper ? PartnerEditHelper.evaluateRevisionPolicy(ST.selfEdit.rowMeta) : null);
  ST.selfEdit.forbidden = false;
  ST.selfEdit.adminPreview = false;
  ST.selfEdit.adminReadOnly = false;
  ST.selfEdit.thumbMirrorReady = false;
  if ($('#pe-forbidden-wrap')) $('#pe-forbidden-wrap').hidden = true;
  if ($('#pe-editor-body')) $('#pe-editor-body').hidden = false;

  PE_SIM_STATE.inflowChannel = 'kakao';
  PE_SIM_STATE.selectedAnswers = {};
  PE_SIM_STATE.selectedBranch = 0;
  PE_SIM_STATE.seriesStage = 'instant';
  PE_SIM_STATE.seriesStepCursor = 0;
  PE_SIM_STATE.seriesShowAll = false;
  PE_SIM_STATE.seriesAutoPlay = false;
  PE_PIN_STATE.enabled = false;
  PE_PIN_STATE.edits = {};
  PE_PIN_STATE.order = [];
  cancelLiveFieldDock();
  setPartnerInlineEditSkin(false, { skipAutoCommit: true });
  renderPartnerSelfEditor();
  renderPinEditChipTray();
  goPartnerSimStep('step1_inflow');
  ensurePartnerPreviewIframeMounted();
  return true;
}

function buildV91GenerationContext(coreCtxOverride) {
  syncLandingPhotosToBrandAssets();
  const coreCtx = coreCtxOverride || buildCurrentCampaignCoreContext();
  return {
    mode: getAiMode(),
    proxyUrl: getProxyUrl(),
    token: ST.partnerToken || ST.userToken,
    skipImageGen: true,
    useV91HighConvertingSeries: true,
    sectorId: ST.sectorId,
    subIndustry: toCleanDisplayText(ST.subIndustry, ''),
    brandName: toCleanDisplayText(ST.brandName, ''),
    customScenarioInput: toCleanDisplayText(ST.customScenarioInput, ''),
    customScenarioData: ST.customScenarioData,
    flowId: ST.flowId,
    phaseAConcept: ST.phaseAConcept,
    brainBriefing: ST.brainBriefing,
    landingStyle: (ST.tabs5Drafts && ST.tabs5Drafts.tab1_landing && ST.tabs5Drafts.tab1_landing.landing_style) || ST.landingStyle || (ST.phaseAConcept && ST.phaseAConcept.landingStyle) || (ST.brainBriefing && (ST.brainBriefing.selectedLandingStyle || ST.brainBriefing.recommendedLandingStyle)) || '',
    landingStyleSelectedByPartner: !!(ST.landingStyleSelectedByPartner || (ST.tabs5Drafts && ST.tabs5Drafts.tab1_landing && ST.tabs5Drafts.tab1_landing.landing_style)),
    profilePhotoMode: (ST.tabs5Drafts && ST.tabs5Drafts.tab1_landing && ST.tabs5Drafts.tab1_landing.profile_photo_mode) || 'space_ai',
    category6: toCleanDisplayText((ST.phaseAConcept && ST.phaseAConcept.category6) || (ST.brainBriefing && ST.brainBriefing.category6), ''),
    conversionGoal: toCleanDisplayText((ST.phaseAConcept && ST.phaseAConcept.conversionGoal) || (ST.brainBriefing && ST.brainBriefing.conversionGoal), ''),
    rawInterviewLog: Array.isArray(ST.rawInterviewLog) ? ST.rawInterviewLog.slice() : [],
    tabs5Drafts: ST.tabs5Drafts || createEmptyTabs5Drafts(),
    campaignCoreContext: coreCtx,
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
  };
}

async function generateV91CampaignParallel(opts) {
  const options = opts || {};
  const coreCtx = buildCurrentCampaignCoreContext();
  ST.campaignCoreContext = coreCtx;
  ST.lastGeneratedCampaign = null;
  const ctx = buildV91GenerationContext(coreCtx);
  const rawMaster = await Consult.generateHighConvertingCampaignParallel(ctx, Object.assign({
    mode: ctx.mode,
    proxyUrl: ctx.proxyUrl,
    token: ctx.token,
    userToken: ST.userToken || '',
    kakao_user_id: (ST.user && ST.user.kakao_user_id) || '',
    deviceId: getDeviceId(),
    tier: (ST.quota && ST.quota.tier) || ''
  }, options));
  const master = enrichMasterPhotoPayload(rawMaster);
  master.campaign_core_context = coreCtx;
  if (!master.meta) master.meta = {};
  master.meta.campaign_core_context = coreCtx;
  ST.lastGeneratedCampaign = master;
  Engine.saveBridgeCampaign(master);
  return master;
}

const V94_LOCAL_SUBMIT_HISTORY_KEY = 'gmt_v94_local_submit_history';

function saveV94SubmittedHistoryEntry(entry) {
  if (!entry || !entry.fileId) return;
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return;
    const acct = getCurrentAccountIdentity();
    const nowMs = (typeof entry.updatedAtMs === 'number' && Number.isFinite(entry.updatedAtMs) && entry.updatedAtMs > 0)
      ? entry.updatedAtMs
      : (parseHubTimestampMs(entry.updatedAt || entry.createdAt) || Date.now());
    const createdMs = (typeof entry.createdAtMs === 'number' && Number.isFinite(entry.createdAtMs) && entry.createdAtMs > 0)
      ? entry.createdAtMs
      : (parseHubTimestampMs(entry.createdAt) || nowMs);
    const enriched = Object.assign({}, entry, {
      ownerKakaoId: String(entry.ownerKakaoId || acct.kakaoId || '').trim(),
      ownerPhoneDigits: normalizeAccountPhoneDigits(entry.ownerPhoneDigits || acct.phoneDigits || ''),
      clientDraftId: String(entry.clientDraftId || '').trim(),
      createdAtMs: createdMs,
      updatedAtMs: nowMs,
      sortTsMs: Math.max(nowMs, createdMs),
      createdAt: entry.createdAt || new Date(createdMs).toISOString(),
      updatedAt: entry.updatedAt || new Date(nowMs).toISOString()
    });
    let list = loadV94LocalSubmittedHistory();
    list = list.filter(x => x && String(x.fileId) !== String(enriched.fileId) && (!enriched.clientDraftId || String(x.clientDraftId || '') !== enriched.clientDraftId));
    list.unshift(enriched);
    list.sort((a, b) => resolveHubItemSortTsMs(b) - resolveHubItemSortTsMs(a));
    localStorage.setItem(getScopedHubSubmitsKey(acct), JSON.stringify(list.slice(0, 20)));
  } catch (e) {}
}

function clearV94ExpertSubmitError() {
  const errBox = $('#ib-turn-d-submit-error');
  if (errBox) {
    errBox.hidden = true;
    errBox.innerHTML = '';
    errBox.removeAttribute('data-submit-error');
  }
}

function showV94ExpertSubmitError(errorMessage, pendingMaster, pendingCoreCtx, opts) {
  const o = opts || {};
  ST.pendingV94Master = pendingMaster || ST.pendingV94Master || null;
  ST.pendingV94CoreCtx = pendingCoreCtx || ST.pendingV94CoreCtx || null;
  if (ST.pendingV94Master && typeof saveV104LocalBlueprintDraft === 'function') {
    saveV104LocalBlueprintDraft(ST.pendingV94Master, ST.pendingV94CoreCtx || ST.campaignCoreContext);
  }
  const msg = String(errorMessage || '서버에 캠페인을 등록하는 중 오류가 발생했습니다. 네트워크 상태를 확인하고 다시 시도해 주세요.').trim();
  const errBox = $('#ib-turn-d-submit-error');
  const finishBtn = $('#btn-ib-turn-d-finish');
  if (finishBtn) finishBtn.disabled = false;
  const paidFastBtn = $('#btn-submit-paid-fasttrack');
  if (paidFastBtn) {
    paidFastBtn.disabled = false;
    paidFastBtn.textContent = '⚡ 전문가 패스트트랙 세팅 의뢰하기 →';
  }
  const skipFastBtn = $('#btn-skip-photos-paid-fasttrack');
  if (skipFastBtn) skipFastBtn.disabled = false;
  if (errBox) {
    errBox.hidden = false;
    errBox.setAttribute('data-submit-error', '1');
    errBox.innerHTML =
      '<div class="ib-handoff-error-title">⚠️ 관제탑 접수 등록에 실패했습니다</div>' +
      '<div class="ib-handoff-error-msg">' + esc(msg) + '</div>' +
      '<button type="button" class="ib-handoff-retry-btn" id="btn-ib-turn-d-retry">' + gmtUiIcon('refresh', 14) + '<span>다시 제출하기</span></button>';
    const retryBtn = $('#btn-ib-turn-d-retry');
    if (retryBtn) {
      retryBtn.onclick = () => retryV94ExpertPendingSubmission();
    }
    try { errBox.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
  }
  // V10.4 과제 5: 무료 이벤트/채널 연동 게이트 경유 제출 실패 시(blueprint·self-edit·brain 무관) 로컬 백업 유지 + 모달 재오픈 + 가짜 완료 차단 + [🔄 다시 제출하기]
  const chGate = $('#ib-kakao-channel-link-gate');
  const chErr = $('#ib-channel-gate-error');
  const chSubBtn = $('#btn-submit-linked-expert-request');
  if (chSubBtn) chSubBtn.disabled = false;
  if ((o.fromChannelLinkGate || ST.stage === 'blueprint' || ST.stage === 'self-edit') && chGate && chErr) {
    chGate.hidden = false;
    chErr.hidden = false;
    chErr.innerHTML =
      '<div>⚠️ ' + esc(msg) + '</div>' +
      '<button type="button" class="ib-handoff-retry-btn" id="btn-ib-chgate-retry" style="margin-top:7px">' + gmtUiIcon('refresh', 14) + '<span>다시 제출하기</span></button>';
    const chRetry = $('#btn-ib-chgate-retry');
    if (chRetry) chRetry.onclick = () => retryV94ExpertPendingSubmission();
  }
  return { ok: false, error: msg };
}

function readStoredAuthSessionForSubmit() {
  const out = { user: null, partner: null, quota: null, userToken: '' };
  try {
    if (typeof loadTabAuthSession === 'function') {
      const tab = loadTabAuthSession();
      if (tab && typeof tab === 'object') {
        out.user = tab.user || null;
        out.partner = tab.partner || tab.partnerInfo || null;
        out.quota = tab.quota || null;
        out.userToken = String(tab.userToken || tab.sessionToken || tab.token || '').trim();
      }
    }
  } catch (e) {}
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const rawLast = localStorage.getItem(LAST_AUTH_SESSION_KEY);
      if (rawLast) {
        const parsed = JSON.parse(rawLast);
        if (parsed && typeof parsed === 'object') {
          if (!out.user && parsed.user) out.user = parsed.user;
          if (!out.quota && parsed.quota) out.quota = parsed.quota;
          if (!out.userToken && (parsed.userToken || parsed.sessionToken)) {
            out.userToken = String(parsed.userToken || parsed.sessionToken || '').trim();
          }
        }
      }
    }
  } catch (e2) {}
  return out;
}

function normalizeV94SubmissionPayload(master, coreCtx) {
  const m = (master && typeof master === 'object') ? master : {};
  const core = (coreCtx && typeof coreCtx === 'object') ? coreCtx : (m.campaign_core_context || ST.campaignCoreContext || buildCurrentCampaignCoreContext());
  const storedAuth = readStoredAuthSessionForSubmit();
  const stPartner = (ST.partner && typeof ST.partner === 'object') ? ST.partner : (storedAuth.partner || {});
  const stUser = (ST.user && typeof ST.user === 'object') ? ST.user : (storedAuth.user || {});
  const stQuota = (ST.quota && typeof ST.quota === 'object') ? ST.quota : (storedAuth.quota || {});

  m.campaign_core_context = core;
  const subRecMode = (typeof resolvePartnerRoasDefaultMode === 'function')
    ? resolvePartnerRoasDefaultMode(m, ST)
    : ((core && core.campaign_recurrence_mode) || ST.campaignRecurrenceMode || 'evergreen');
  core.campaign_recurrence_mode = subRecMode;
  m.campaign_recurrence_mode = subRecMode;
  ST.campaignRecurrenceMode = subRecMode;
  m.handoff_status = 'expert_pending';
  if (!m.meta || typeof m.meta !== 'object') m.meta = {};
  m.meta.campaign_recurrence_mode = subRecMode;
  m.meta.campaign_core_context = core;
  m.meta.handoff_status = 'expert_pending';
  m.meta.skip_image_gen = true;
  m.meta.generation_mode = 'V95_EXPERT_HANDOFF_5TABS';
  m.meta.auto_generate_visuals = false;

  if (Engine && typeof Engine.syncAdmin5TabsWithLegacyPayload === 'function') {
    Engine.syncAdmin5TabsWithLegacyPayload(m);
  }
  // V10.5-3 과제 4: 4슬롯 로고·사진 비주얼 자산이 있으면 조종석 호환 필드에 정밀 매핑!
  if (Consult && typeof Consult.applyVisualAssetsToMasterPayload === 'function' && countActiveVisualSlots(ST.v105VisualSlots) > 0) {
    Consult.applyVisualAssetsToMasterPayload(m, ST.v105VisualSlots);
  }

  // V10.4 과제 5: 로그인 세션의 파트너/채널 식별자(partnerName)와 인터뷰 브랜드명(brandName) 분리 보존
  const sessionPartnerName = String(
    toCleanDisplayText(stUser.channelName || stUser.partnerName, '') ||
    toCleanDisplayText(stPartner.channelName || stPartner.partnerName, '') ||
    toCleanDisplayText(stQuota.channelName, '') ||
    ''
  ).trim();

  const interviewBrandName = String(
    toCleanDisplayText(ST.brandName, '') ||
    toCleanDisplayText(ST.partnerInfo && ST.partnerInfo.businessName, '') ||
    (m.meta && m.meta.brand_name) ||
    (m.partner_info && m.partner_info.brand_name) ||
    (m.partner_info && m.partner_info.channel_name) ||
    (m.tab1_basic_settings && m.tab1_basic_settings.channel_name) ||
    sessionPartnerName ||
    ''
  ).trim();

  const channelSearchId = String(
    (core && core.kakao_channel_link && core.kakao_channel_link.channel_search_id) ||
    (ST.channelLink && ST.channelLink.channel_search_id) ||
    ''
  ).trim();

  const applicantPhone = normalizeKakaoPhone(
    (core && core.kakao_channel_link && core.kakao_channel_link.applicant_phone) ||
    (ST.channelLink && ST.channelLink.applicant_phone) ||
    ''
  );

  // 로그인 세션이 있는 파트너는 시트 조회 키(channelName/partnerName)를 세션 파트너명으로 일관 보존해 허브 증발 방지!
  const channelName = sessionPartnerName || interviewBrandName || channelSearchId;

  const rawTitle = String(
    (m.admin_5tabs && m.admin_5tabs.admin_tab1_basic && m.admin_5tabs.admin_tab1_basic.title) ||
    (m.tab1_landing && m.tab1_landing.admin_title) ||
    (m.tab1_basic_settings && m.tab1_basic_settings.title_30chars) ||
    (core.core_offer && core.core_offer.name) ||
    interviewBrandName ||
    channelName ||
    '맞춤 캠페인'
  ).trim();
  const campaignTitle = (interviewBrandName && rawTitle.indexOf(interviewBrandName) === -1)
    ? (interviewBrandName + ' · ' + rawTitle)
    : rawTitle;

  const kakaoId = String(
    stUser.kakao_user_id ||
    stUser.kakaoId ||
    stPartner.kakao_user_id ||
    stPartner.kakaoId ||
    (ST.partnerInfo && (ST.partnerInfo.kakao_user_id || ST.partnerInfo.kakaoId)) ||
    (m.partner_info && m.partner_info.kakao_user_id) ||
    ''
  ).trim();

  const ownerName = String(
    (ST.partnerInfo && ST.partnerInfo.ownerName) ||
    stPartner.ownerName ||
    stPartner.name ||
    stUser.name ||
    (m.partner_info && m.partner_info.owner_name) ||
    '파트너님'
  ).trim();

  const kakaoNickname = String(
    stUser.kakaoNickname ||
    stUser.kakao_nickname ||
    stPartner.kakaoNickname ||
    (ST.partnerInfo && ST.partnerInfo.kakaoNickname) ||
    (m.partner_info && (m.partner_info.kakao_nickname || m.partner_info.kakaoNickname)) ||
    ''
  ).trim();

  const phone = normalizeKakaoPhone(
    (ST.partnerInfo && ST.partnerInfo.phone) ||
    stPartner.phone ||
    stUser.phone ||
    (m.partner_info && m.partner_info.phone) ||
    applicantPhone ||
    ''
  );

  const role = String(
    stUser.role ||
    stPartner.role ||
    (ST.partnerInfo && ST.partnerInfo.role) ||
    stQuota.role ||
    (m.partner_info && m.partner_info.role) ||
    '마스터'
  ).trim();

  const resolvedTier = normalizeTier(
    stQuota.tier ||
    stQuota.plan ||
    stUser.tier ||
    stUser.plan ||
    stPartner.tier ||
    stPartner.plan ||
    (ST.partnerInfo && ST.partnerInfo.tier) ||
    (m.partner_info && m.partner_info.tier) ||
    '가망고객'
  );
  const planDisplay = resolvedTier === 'OPERATOR' ? '운영자' : (resolvedTier === 'Pro' ? 'PRO' : resolvedTier);

  const sessionToken = String(
    ST.userToken ||
    ST.partnerToken ||
    stUser.userToken ||
    stUser.sessionToken ||
    stPartner.sessionToken ||
    storedAuth.userToken ||
    ''
  ).trim();

  const industry = String(
    toCleanDisplayText(ST.subIndustry, '') ||
    toCleanDisplayText(ST.phaseAConcept && (ST.phaseAConcept.refinedCategory || ST.phaseAConcept.category6), '') ||
    toCleanDisplayText(ST.brainBriefing && ST.brainBriefing.category6, '') ||
    (m.partner_info && (m.partner_info.sub_industry || m.partner_info.industry_label || m.partner_info.industry_code)) ||
    toCleanDisplayText(ST.sectorId, '') ||
    ''
  ).trim();

  if (!m.partner_info || typeof m.partner_info !== 'object') m.partner_info = {};
  m.partner_info.owner_name = ownerName;
  m.partner_info.phone = phone || applicantPhone;
  m.partner_info.kakao_user_id = kakaoId;
  m.partner_info.kakao_nickname = kakaoNickname;
  m.partner_info.channel_name = channelName || campaignTitle;
  m.partner_info.partner_name = sessionPartnerName || channelName;
  m.partner_info.brand_name = interviewBrandName || channelName;
  if (channelSearchId) m.partner_info.channel_search_id = channelSearchId;
  m.partner_info.role = role;
  m.partner_info.tier = resolvedTier;
  m.partner_info.plan = planDisplay;
  if (industry) {
    m.partner_info.sub_industry = m.partner_info.sub_industry || industry;
    m.partner_info.industry_label = m.partner_info.industry_label || industry;
  }
  if (ST.sectorId && !m.partner_info.industry_code) {
    m.partner_info.industry_code = String(ST.sectorId);
  }

  m.meta.brand_name = interviewBrandName || channelName || campaignTitle;
  m.meta.partner_account_channel = sessionPartnerName || channelName || '';
  if (channelSearchId) m.meta.channel_search_id = channelSearchId;
  m.meta.campaign_title = campaignTitle;
  if (industry && !m.meta.industry_code) m.meta.industry_code = String(ST.sectorId || industry);

  if (!m.tab1_landing || typeof m.tab1_landing !== 'object') m.tab1_landing = {};
  m.tab1_landing.admin_title = m.tab1_landing.admin_title || campaignTitle;
  if (!m.tab1_basic_settings || typeof m.tab1_basic_settings !== 'object') m.tab1_basic_settings = {};
  m.tab1_basic_settings.channel_name = m.tab1_basic_settings.channel_name || channelName || campaignTitle;
  m.tab1_basic_settings.title_30chars = m.tab1_basic_settings.title_30chars || campaignTitle;
  if (m.admin_5tabs && m.admin_5tabs.admin_tab1_basic) {
    m.admin_5tabs.admin_tab1_basic.title = m.admin_5tabs.admin_tab1_basic.title || campaignTitle;
  }

  // 클라우드 전송용 사본: 대용량 중복 base64 복사본만 정리하여 Apps Script 전송 한계/용량 초과 예방
  const cloudMaster = JSON.parse(JSON.stringify(m));
  const seenLargeImages = new Set();
  const collectSeen = val => {
    if (typeof val === 'string' && val.indexOf('data:image/') === 0 && val.length > 10000) {
      seenLargeImages.add(val);
    }
  };
  if (cloudMaster.brand_assets) {
    collectSeen(cloudMaster.brand_assets.logo_base64);
    if (Array.isArray(cloudMaster.brand_assets.photos)) {
      cloudMaster.brand_assets.photos.forEach(collectSeen);
    }
  }
  if (cloudMaster.tab2_landing_content && Array.isArray(cloudMaster.tab2_landing_content.blocks_1000px)) {
    cloudMaster.tab2_landing_content.blocks_1000px.forEach(b => { if (b) collectSeen(b.visual_image); });
  }
  const stripDuplicateDraftImages = draftObj => {
    if (!draftObj || typeof draftObj !== 'object' || !draftObj.tab1_landing) return;
    ['must_use_images', 'reference_images'].forEach(listKey => {
      const arr = draftObj.tab1_landing[listKey];
      if (!Array.isArray(arr)) return;
      draftObj.tab1_landing[listKey] = arr.map(item => {
        if (!item || typeof item !== 'object') return item;
        // V10.5-3 4슬롯 압축 이미지는 조종석 must_use_images에서 즉시 로드되도록 보존하고, 레거시 대용량 중복 사본만 경량 중복 제거
        if (item.slot_role) return item;
        if (typeof item.dataUrl === 'string' && item.dataUrl.indexOf('data:image/') === 0 && item.dataUrl.length > 10000) {
          if (seenLargeImages.has(item.dataUrl)) {
            return Object.assign({}, item, { dataUrl: '', deduplicated_in_brand_assets: true });
          }
          seenLargeImages.add(item.dataUrl);
        }
        return item;
      });
    });
  };
  stripDuplicateDraftImages(cloudMaster.tabs_5_drafts);
  if (cloudMaster.meta && cloudMaster.meta.hitl_draft_pack) {
    stripDuplicateDraftImages(cloudMaster.meta.hitl_draft_pack.tabs_5_drafts);
  }

  return {
    master: m,
    cloudMaster,
    metaSummary: {
      campaignTitle,
      partnerName: sessionPartnerName || channelName || campaignTitle,
      channelName: channelName || campaignTitle,
      brandName: interviewBrandName || channelName || campaignTitle,
      channelSearchId: channelSearchId,
      applicantPhone: applicantPhone || phone,
      kakaoId,
      ownerName,
      kakaoNickname,
      phone: phone || applicantPhone,
      role,
      plan: planDisplay,
      tier: resolvedTier,
      sessionToken,
      industry,
      handoff_status: 'expert_pending'
    }
  };
}

function openExpertHandoffCompleteScreen(master, cloudResult) {
  if (!master || typeof master !== 'object') return false;
  master.handoff_status = 'expert_pending';
  if (!master.meta || typeof master.meta !== 'object') master.meta = {};
  master.meta.handoff_status = 'expert_pending';
  const isMockLocal = !!(cloudResult && cloudResult._mockLocal === true);
  const fileId = String(
    (cloudResult && cloudResult.fileId) ||
    master.meta.file_id ||
    ST.selfEdit.fileId ||
    ('expert_pending_' + Date.now())
  ).trim();
  master.meta.file_id = fileId;
  ST.selfEdit.fileId = fileId;
  ST.lastGeneratedCampaign = master;
  if (cloudResult) ST.lastSubmitResult = cloudResult;

  const core = master.campaign_core_context || master.meta.campaign_core_context || ST.campaignCoreContext || {};
  const campTitle = String(
    (master.admin_5tabs && master.admin_5tabs.admin_tab1_basic && master.admin_5tabs.admin_tab1_basic.title) ||
    (master.tab1_landing && master.tab1_landing.admin_title) ||
    (master.tab1_basic_settings && master.tab1_basic_settings.title_30chars) ||
    ST.brandName ||
    (core.core_offer && core.core_offer.name) ||
    '맞춤 캠페인'
  ).trim();
  const channelLabel = String(
    (cloudResult && cloudResult.channelName) ||
    (master.partner_info && master.partner_info.channel_name) ||
    ST.brandName ||
    campTitle
  ).trim();
  const trackLabelMap = {
    webinar_event: '📅 날짜 지정 라이브·설명회' + (core.event_datetime ? (' (' + core.event_datetime + ')') : ''),
    consult_visit: '🤝 상시 1:1·방문 상담 트랙',
    direct_offer: '🛒 상시 직결 안내·판매 트랙',
    care_referral: '💌 사후관리·재방문·지인 소개 3통 트랙'
  };
  const trackSummary = trackLabelMap[core.track_type] || trackLabelMap.consult_visit;

  // V10.4 / V10.5.2: 실제 접수 완료 시 임시 전략 설계도 초안은 제거하고 접수 완료 캠페인으로 승격!
  const submittedDraftId = String((master.meta && (master.meta.clientDraftId || master.meta.blueprint_draft_id)) || master.clientDraftId || ST.activeBlueprintDraftId || ST.activeClientDraftId || '').trim();
  if (typeof removeV104LocalBlueprintDraft === 'function') {
    removeV104LocalBlueprintDraft(ST.activeBlueprintDraftId || (master.meta && master.meta.blueprint_draft_id) || '', submittedDraftId);
  }
  const brandDisp = String((master.meta && master.meta.brand_name) || ST.brandName || channelLabel).trim();
  const acctNow = getCurrentAccountIdentity();
  const nowSubMs = Date.now();
  const subCreatedAt = (cloudResult && cloudResult.createdAt) || new Date(nowSubMs).toISOString();

  // 내 캠페인 허브 목록 & 계정 스코프 로컬 히스토리에 실제 fileId와 expert_pending 상태로 즉시 반영
  if (!Array.isArray(ST.hub.campaigns)) ST.hub.campaigns = [];
  const existingIdx = ST.hub.campaigns.findIndex(x => x && (String(x.fileId) === fileId || (submittedDraftId && String(x.clientDraftId || '') === submittedDraftId)));
  const activeVisualCount = Math.max(
    Number((cloudResult && cloudResult.visualAssetCount) || 0) || 0,
    Number((master.meta && master.meta.visual_asset_count) || 0) || 0,
    countActiveVisualSlots(ST.v105VisualSlots)
  );
  const hubEntry = {
    fileId: fileId,
    clientDraftId: submittedDraftId,
    ownerKakaoId: acctNow.kakaoId || '',
    ownerPhoneDigits: acctNow.phoneDigits || '',
    title: campTitle,
    brandName: brandDisp,
    channelName: channelLabel,
    handoff_status: 'expert_pending',
    settingStatus: '전문가세팅중',
    settingConfirmed: false,
    visualAssetCount: activeVisualCount,
    driveUrl: (cloudResult && cloudResult.driveUrl) || '',
    proposalUrl: (cloudResult && cloudResult.proposalUrl) || '',
    createdAt: subCreatedAt,
    updatedAt: subCreatedAt,
    createdAtMs: nowSubMs,
    updatedAtMs: nowSubMs,
    sortTsMs: nowSubMs
  };
  if (existingIdx !== -1) ST.hub.campaigns[existingIdx] = Object.assign({}, ST.hub.campaigns[existingIdx], hubEntry);
  else ST.hub.campaigns.unshift(hubEntry);

  saveV94SubmittedHistoryEntry({
    fileId: fileId,
    clientDraftId: submittedDraftId,
    ownerKakaoId: acctNow.kakaoId || '',
    ownerPhoneDigits: acctNow.phoneDigits || '',
    campaignTitle: campTitle,
    brandName: brandDisp,
    channelName: channelLabel,
    handoff_status: 'expert_pending',
    cloudSaved: !isMockLocal,
    visualAssetCount: activeVisualCount,
    visualAssets: activeVisualCount > 0 ? Object.assign({}, ST.v105VisualSlots) : null,
    driveUrl: hubEntry.driveUrl,
    proposalUrl: hubEntry.proposalUrl,
    createdAt: subCreatedAt,
    updatedAt: subCreatedAt,
    createdAtMs: nowSubMs,
    updatedAtMs: nowSubMs,
    sortTsMs: nowSubMs
  });

  if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
  if ($('#consult-app')) $('#consult-app').hidden = false;
  closeKakaoChannelLinkGate();
  goStage('expert-handoff');

  const searchIdVal = String(
    (core.kakao_channel_link && core.kakao_channel_link.channel_search_id) ||
    (ST.channelLink && ST.channelLink.channel_search_id) ||
    ''
  ).trim();

  // V9.5/V10.2: 모바일(390×780) 원스크린 심플 완료 카드 (캠페인명·검색용 아이디·접수번호 fileId, 스크롤 없이 하단 버튼 온전 노출)
  const host = $('#ib-expert-handoff-complete');
  if (host) {
    host.setAttribute('data-handoff-status', 'expert_pending');
    host.setAttribute('data-campaign-id', fileId);
    host.setAttribute('data-cloud-saved', isMockLocal ? 'mock' : '1');
    host.innerHTML =
      '<div class="ib-handoff-wrap">' +
        '<div class="ib-handoff-one-screen">' +
          '<div class="ib-handoff-done-icon" aria-hidden="true">' +
            '<svg width="30" height="30" viewBox="0 0 36 36" fill="none">' +
              '<path d="M5 17L31 7L24 30L17 21L5 17Z" fill="#2563EB" stroke="#1D4ED8" stroke-width="1.6" stroke-linejoin="round"/>' +
              '<path d="M31 7L17 21L18 28L22 24" fill="#93C5FD" stroke="#1D4ED8" stroke-width="1.4" stroke-linejoin="round"/>' +
            '</svg>' +
            '<span class="ib-handoff-done-check">✓</span>' +
          '</div>' +
          '<h2 class="ib-handoff-title" style="margin:0;font-size:18px">맞춤 캠페인 의뢰가 접수되었어요!</h2>' +
          '<p class="ib-handoff-sub" style="font-size:13px;line-height:1.5">전담 전문가가 디자인과 알림톡을 세팅한 뒤,<br>카카오톡 알림톡으로 완성본 확인 링크를 보내드릴게요.</p>' +
          '<div class="ib-handoff-compact-box">' +
            '<div class="ib-handoff-compact-row">' +
              '<span class="ib-handoff-compact-k">캠페인</span>' +
              '<span class="ib-handoff-compact-v">' + esc(campTitle) + '</span>' +
            '</div>' +
            (searchIdVal
              ? ('<div class="ib-handoff-compact-row">' +
                  '<span class="ib-handoff-compact-k">검색용 아이디</span>' +
                  '<span class="ib-handoff-compact-v" id="ib-handoff-channel-search-id">' + esc(searchIdVal) + '</span>' +
                '</div>')
              : ('<div class="ib-handoff-compact-row">' +
                  '<span class="ib-handoff-compact-k">진행 방식</span>' +
                  '<span class="ib-handoff-compact-v">' + esc(trackSummary) + '</span>' +
                '</div>')) +
            '<div class="ib-handoff-compact-row">' +
              '<span class="ib-handoff-compact-k">접수번호</span>' +
              '<span class="ib-handoff-compact-v" id="ib-handoff-receipt-badge">✅ <code class="ib-handoff-receipt-code" id="ib-handoff-file-id">' + esc(fileId) + '</code></span>' +
            '</div>' +
          '</div>' +
          '<div class="ib-post-submit-visual-card" id="ib-post-submit-visual-card">' +
            '<div class="ib-post-visual-top">' +
              '<span class="ib-post-visual-title">📸 세팅 완성도를 높이는 로고·사진 등록 (선택)</span>' +
              '<span class="ib-post-visual-done-badge" id="ib-post-submit-visual-badge"' + (activeVisualCount > 0 ? '' : ' hidden') + '>' + (activeVisualCount > 0 ? ('✓ 로고·사진 ' + activeVisualCount + '장 전달 완료') : '') + '</span>' +
            '</div>' +
            '<button type="button" class="ib-post-visual-btn" id="btn-open-post-submit-visual-modal">' + (activeVisualCount > 0 ? ('로고·사진 추가·변경하기 (' + activeVisualCount + '장)') : '로고·사진 지금 올리기') + '</button>' +
          '</div>' +
          '<button type="button" class="ib-v90-btn-primary" id="btn-handoff-to-hub">확인 (내 캠페인 목록)</button>' +
        '</div>' +
      '</div>';

    const postVisualBtn = $('#btn-open-post-submit-visual-modal');
    if (postVisualBtn) {
      postVisualBtn.onclick = () => {
        openVisualAssetUploaderModal({ fileId: fileId, source: 'post_submit' });
      };
    }

    const hubBtn = $('#btn-handoff-to-hub');
    if (hubBtn) {
      hubBtn.onclick = () => {
        openCampaignHub(false);
      };
    }
  }
  return true;
}

async function finalizeV94ExpertPendingSubmission(master, coreCtx, opts) {
  const o = opts || {};
  clearV94ExpertSubmitError();

  const normalized = normalizeV94SubmissionPayload(master, coreCtx);
  const finalMaster = normalized.master;
  const cloudMaster = normalized.cloudMaster;
  const metaSummary = normalized.metaSummary;

  ST.lastGeneratedCampaign = finalMaster;
  ST.pendingV94Master = finalMaster;
  ST.pendingV94CoreCtx = finalMaster.campaign_core_context;
  Engine.saveBridgeCampaign(finalMaster);

  const proxyUrl = getProxyUrl();
  // V9.5 과제 1: 관리자/운영자(isAdminBypass, isAdminOperator, 운영자, 쿨팁) 불문 실서버에서는 예외 없이 submit_campaign await 호출!
  // 오직 로컬 자동화 테스트 플래그(__GMT_TEST_MOCK_SUBMIT === true)일 때만 목 허용
  const isExplicitLocalMock = !!(
    typeof window !== 'undefined' && window.__GMT_TEST_MOCK_SUBMIT === true
  );

  if (isExplicitLocalMock) {
    const mockFileId = String((finalMaster.meta && finalMaster.meta.file_id) || ('expert_pending_' + Date.now())).trim();
    finalMaster.meta.file_id = mockFileId;
    ST.isSubmitting = false;
    ST.isBusy = false;
    ST.submitted = true;
    ST.isSubmitted = true;
    ST.pendingV94Master = null;
    clearInterviewDraft();
    openExpertHandoffCompleteScreen(finalMaster, { ok: true, fileId: mockFileId, _mockLocal: true });
    return { ok: true, fileId: mockFileId, master: finalMaster, mockLocal: true };
  }

  if (!proxyUrl || !Toss || typeof Toss.submitCampaign !== 'function') {
    ST.isSubmitting = false;
    ST.isBusy = false;
    hideLoadingOverlay(false);
    return showV94ExpertSubmitError(
      '백엔드 저장 주소(BACKEND_PROXY_URL) 또는 제출 모듈이 연결되지 않아 관제탑에 등록할 수 없습니다.',
      finalMaster,
      finalMaster.campaign_core_context,
      { fromChannelLinkGate: !!o.fromChannelLinkGate }
    );
  }

  const activeV10PlanTier = (typeof resolveCurrentV10PlanTier === 'function') ? resolveCurrentV10PlanTier() : 'general';
  const activePaidOrderId = String((o && o.paidOrderId) || ST.paidOrderId || '').trim();
  const activeClientDraftId = String(
    (o && o.clientDraftId) ||
    (finalMaster.meta && finalMaster.meta.clientDraftId) ||
    ensureActiveClientDraftId()
  ).trim();
  const activeQueueLane = String((o && o.queueLane) || '').trim();
  const activeVisualSlotsCount = countActiveVisualSlots(ST.v105VisualSlots);
  const resolvedSubmitTimeoutMs = (typeof resolveCampaignSubmitTimeoutMs === 'function')
    ? resolveCampaignSubmitTimeoutMs(activeVisualSlotsCount > 0 || activeQueueLane === 'fast_track', o && o.timeoutMs)
    : Math.max(45000, Number(o && o.timeoutMs) || (activeVisualSlotsCount > 0 ? 60000 : 45000));
  updateLoadingOverlayText('사진과 시안을 안전하게 접수 중입니다 · 최대 20~30초 소요', {
    motion: 'plane',
    icon: '🚀',
    context: 'submit'
  });
  finalMaster.clientDraftId = activeClientDraftId;
  if (!finalMaster.meta) finalMaster.meta = {};
  finalMaster.meta.clientDraftId = activeClientDraftId;
  if (!finalMaster._SYS_META || typeof finalMaster._SYS_META !== 'object') finalMaster._SYS_META = {};
  finalMaster._SYS_META.clientDraftId = activeClientDraftId;
  cloudMaster.clientDraftId = activeClientDraftId;
  if (!cloudMaster.meta) cloudMaster.meta = {};
  cloudMaster.meta.clientDraftId = activeClientDraftId;
  if (!cloudMaster._SYS_META || typeof cloudMaster._SYS_META !== 'object') cloudMaster._SYS_META = {};
  cloudMaster._SYS_META.clientDraftId = activeClientDraftId;
  if (activeQueueLane) {
    finalMaster.queueLane = activeQueueLane;
    finalMaster.meta.queueLane = activeQueueLane;
    cloudMaster.queueLane = activeQueueLane;
    cloudMaster.meta.queueLane = activeQueueLane;
  }
  if (activePaidOrderId) {
    finalMaster.paidOrderId = activePaidOrderId;
    finalMaster.meta.paidOrderId = activePaidOrderId;
    cloudMaster.paidOrderId = activePaidOrderId;
    cloudMaster.meta.paidOrderId = activePaidOrderId;
  }
  finalMaster.v10PlanTier = activeV10PlanTier;
  finalMaster.meta.v10PlanTier = activeV10PlanTier;
  cloudMaster.v10PlanTier = activeV10PlanTier;
  cloudMaster.meta.v10PlanTier = activeV10PlanTier;

  let cloudResult = null;
  try {
    cloudResult = await Toss.submitCampaign(proxyUrl, {
      clientDraftId: activeClientDraftId,
      queueLane: activeQueueLane,
      visualAssetCount: activeVisualSlotsCount,
      timeoutMs: resolvedSubmitTimeoutMs,
      retryDelayMs: (o && o.retryDelayMs !== undefined) ? o.retryDelayMs : 1200,
      onAutoRetry: () => {
        setLoadingSubmitRetryStatus(true);
      },
      userToken: metaSummary.sessionToken || ST.userToken || ST.partnerToken || '',
      partnerToken: ST.partnerToken || metaSummary.sessionToken || ST.userToken || '',
      sessionToken: metaSummary.sessionToken || ST.userToken || '',
      kakao_user_id: metaSummary.kakaoId,
      kakaoId: metaSummary.kakaoId,
      name: metaSummary.ownerName,
      kakaoNickname: metaSummary.kakaoNickname,
      phone: metaSummary.phone,
      applicantPhone: String(o.applicantPhone || metaSummary.applicantPhone || '').trim(),
      role: metaSummary.role,
      plan: metaSummary.plan,
      tier: metaSummary.tier,
      v10PlanTier: activeV10PlanTier,
      paidOrderId: activePaidOrderId,
      partnerName: metaSummary.partnerName,
      channelName: metaSummary.channelName,
      brandName: metaSummary.brandName,
      channelSearchId: String(o.channelSearchId || metaSummary.channelSearchId || '').trim(),
      campaignTitle: metaSummary.campaignTitle,
      industry: metaSummary.industry,
      handoff_status: 'expert_pending',
      adminBypass: !!ST.isAdminBypass,
      skip_image_gen: true
    }, cloudMaster);
  } catch (netErr) {
    if (netErr && netErr.data && (netErr.data.quotaExceeded || netErr.data.errorCode === 'DAILY_FREE_SLOT_CLOSED')) {
      cloudResult = netErr.data;
    } else {
      ST.isSubmitting = false;
      ST.isBusy = false;
      hideLoadingOverlay(false);
      return showV94ExpertSubmitError(
        (netErr && netErr.message) || '네트워크 통신 오류로 관제탑 등록에 실패했습니다. 잠시 후 다시 시도해 주세요.',
        finalMaster,
        finalMaster.campaign_core_context,
        { fromChannelLinkGate: !!o.fromChannelLinkGate }
      );
    }
  }

  // [V10.3] 일일 무료 전문가 세팅 슬롯 마감 응답 처리 — 작성 시나리오·연동 정보 무손실 보존 + 패스트트랙/익일 대기 패널 즉시 오픈
  if (cloudResult && cloudResult.errorCode === 'DAILY_FREE_SLOT_CLOSED') {
    ST.isSubmitting = false;
    ST.isBusy = false;
    ST.pendingV94Master = finalMaster;
    ST.pendingV94CoreCtx = finalMaster.campaign_core_context;
    hideLoadingOverlay(false);
    const closedStatus = {
      ok: true,
      dateKst: cloudResult.dateKst || '',
      limit: Number(cloudResult.limit) || 3,
      used: Number(cloudResult.used) || (Number(cloudResult.limit) || 3),
      remaining: 0,
      isClosed: true
    };
    openKakaoChannelLinkGate({ slotStatus: closedStatus });
    return Object.assign({ ok: false, errorCode: 'DAILY_FREE_SLOT_CLOSED' }, closedStatus);
  }

  // 서버단 한도 초과 차단 응답 처리
  if (cloudResult && cloudResult.quotaExceeded) {
    const blockedQuota = cloudResult.quota || Object.assign({}, ST.quota, {
      tier: normalizeTier(cloudResult.tier || (ST.quota && ST.quota.tier)),
      remaining: 0,
      allowed: false,
      message: cloudResult.error || ''
    });
    ST.quota = Object.assign({}, ST.quota, blockedQuota, { tier: normalizeTier(blockedQuota.tier) });
    ST.isSubmitting = false;
    ST.isBusy = false;
    const finishBtn = $('#btn-ib-turn-d-finish');
    if (finishBtn) finishBtn.disabled = false;
    renderQuotaBadge();
    showQuotaBlockedGate(ST.quota);
    hideLoadingOverlay(false);
    return { ok: false, quotaExceeded: true, quota: ST.quota };
  }

  // 이미 동일 clientDraftId로 정상 접수된 중복/지연 응답(already_registered/deduped)도 성공 완료로 매끄럽게 복원
  if (typeof normalizeCampaignSubmitSuccessResult === 'function') {
    cloudResult = normalizeCampaignSubmitSuccessResult(cloudResult) || cloudResult;
  }
  // 가짜 성공 화면 차단: ok === true AND 유효한 fileId가 반드시 반환되어야만 접수 완료 화면으로 전환!
  const returnedFileId = String((cloudResult && cloudResult.fileId) || '').trim();
  if (!cloudResult || cloudResult.ok !== true || !returnedFileId) {
    ST.isSubmitting = false;
    ST.isBusy = false;
    hideLoadingOverlay(false);
    const errMsg = (cloudResult && (cloudResult.error || cloudResult.message)) ||
      (cloudResult && cloudResult.ok === true && !returnedFileId
        ? '서버에서 유효한 접수번호(fileId)를 반환하지 않았습니다. 다시 시도해 주세요.'
        : '관제탑 시트 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    return showV94ExpertSubmitError(errMsg, finalMaster, finalMaster.campaign_core_context, { fromChannelLinkGate: !!o.fromChannelLinkGate });
  }

  // 저장 성공 확정: 반환된 실제 fileId 반영 및 쿼터·로컬 상태 동기화
  finalMaster.meta.file_id = returnedFileId;
  ST.lastGeneratedCampaign = finalMaster;
  ST.lastSubmitResult = cloudResult;
  ST.selfEdit.fileId = returnedFileId;
  ST.pendingV94Master = null;
  ST.prebuiltSubmissionSeed = null;
  ST.activeClientDraftId = '';
  Engine.saveBridgeCampaign(finalMaster);

  const resolvedTier = normalizeTier(
    (cloudResult && cloudResult.tier) ||
    (cloudResult && cloudResult.quota && cloudResult.quota.tier) ||
    (ST.quota && ST.quota.tier) ||
    '가망고객'
  );
  if (cloudResult && cloudResult.quota) {
    ST.quota = Object.assign({}, ST.quota, cloudResult.quota, { tier: resolvedTier });
  } else if (ST.quota && !isUnlimitedOperatorQuota(ST.quota)) {
    const nextUsed = (Number(ST.quota.used) || 0) + 1;
    const lim = Number(ST.quota.limit) || (resolvedTier === 'Pro' ? 10 : 2);
    ST.quota.used = nextUsed;
    ST.quota.remaining = Math.max(0, lim - nextUsed);
    ST.quota.allowed = ST.quota.remaining > 0;
  }
  if (ST.partnerInfo) ST.partnerInfo.tier = resolvedTier;

  updateLoadingOverlayText('관제탑 등록이 완료되었습니다!', { motion: 'plane', icon: '✅', pct: 100 });
  hideLoadingOverlay(true);

  ST.isSubmitting = false;
  ST.isBusy = false;
  ST.submitted = true;
  ST.isSubmitted = true;
  clearInterviewDraft();
  renderQuotaBadge();
  updateStickyCtaBar();

  openExpertHandoffCompleteScreen(finalMaster, cloudResult);
  return { ok: true, fileId: returnedFileId, cloudResult, master: finalMaster };
}

async function retryV94ExpertPendingSubmission() {
  if (ST.isSubmitting) return null;
  if (ST.pendingV94Master && typeof ST.pendingV94Master === 'object') {
    ST.isSubmitting = true;
    ST.isBusy = true;
    const finishBtn = $('#btn-ib-turn-d-finish');
    if (finishBtn) finishBtn.disabled = true;
    const retryBtn = $('#btn-ib-turn-d-retry');
    if (retryBtn) retryBtn.disabled = true;
    showLoadingOverlay('관제탑 시트에 다시 등록을 시도하고 있어요', {
      subject: ST.brandName || ST.subIndustry || '',
      motion: 'plane',
      context: 'submit',
      startPct: 55
    });
    return finalizeV94ExpertPendingSubmission(
      ST.pendingV94Master,
      ST.pendingV94CoreCtx || ST.pendingV94Master.campaign_core_context || buildCurrentCampaignCoreContext(),
      { isRetry: true }
    );
  }
  return completeV90PersuasionAndOpenPreview();
}

async function completeV90PersuasionAndOpenPreview(opts) {
  const options = opts || {};
  if (ST.isSubmitting) return null;
  ST.isSubmitting = true;
  ST.isBusy = true;
  clearV94ExpertSubmitError();
  const finishBtn = $('#btn-ib-turn-d-finish');
  if (finishBtn) finishBtn.disabled = true;

  const v = ensureV90State();
  v.persuasionDone = true;
  v.persuasionActive = false;
  renderStrategyAssemblyBar();

  const coreCtx = buildCurrentCampaignCoreContext();
  ST.campaignCoreContext = coreCtx;
  ST.lastGeneratedCampaign = null;
  if (options.skipVisuals === true) {
    ST.v105VisualSlots = { brand_logo: null, hero_cover: null, field_case: null, profile_photo: null };
  }

  // 기존 5대 답변 & 시리즈 데이터와 무손실 동기화
  ST.answers[1] = ST.answers[1] || [coreCtx.lead_magnet, coreCtx.core_offer && coreCtx.core_offer.name].filter(Boolean).join(' · ');
  if (coreCtx.qualifying_question && coreCtx.qualifying_question.question) {
    ST.skipFormQuestion = false;
    ST.answers[2] = coreCtx.qualifying_question.question + ' — ' + (coreCtx.qualifying_question.options || []).join(' / ');
  }
  ST.answers[3] = ST.answers[3] || (coreCtx.lead_magnet + ' 신청 확인 및 안내');

  if (coreCtx.track_type === 'care_referral') {
    ST.followUpEnabled = true;
    ST.followUpSeries = [
      { stepOrder: 2, offsetDays: 1, cumulativeDays: 1, hour: 10, minute: 0, time24: '10:00', target: '모두', title: '만족도 체크', message: '이용하신 서비스는 만족스러우셨나요? 불편하신 점이 있다면 언제든 카톡으로 편하게 말씀해 주세요.' },
      { stepOrder: 3, offsetDays: 7, cumulativeDays: 8, hour: 10, minute: 30, time24: '10:30', target: '모두', title: '정기 점검 알림', message: '이용하신 지 일주일이 지나 정기 점검 시기를 안내해 드립니다. 필요하실 때 편하게 예약해 주세요.' },
      { stepOrder: 4, offsetDays: 14, cumulativeDays: 22, hour: 11, minute: 0, time24: '11:00', target: '모두', title: '지인 소개·재방문 쿠폰', message: (coreCtx.closing_trigger && coreCtx.closing_trigger.label ? coreCtx.closing_trigger.label : '지인 소개·재방문 특별 쿠폰') + ' 혜택을 준비했습니다.' }
    ];
    ST.answers[4] = buildFollowUpSummaryString();
  } else if (coreCtx.track_type === 'webinar_event' && coreCtx.event_datetime) {
    const dtParts = coreCtx.event_datetime.split(' ');
    const dStr = dtParts[0] || '';
    const tStr = dtParts[1] || '20:00';
    ST.scheduledEnabled = true;
    ST.dateReservation = Object.assign({}, ST.dateReservation || {}, { mode: 'ONCE', date: dStr, time24: tStr, autoTossed: true });
    ST.scheduledSeries = [
      { stepOrder: 1, date: dStr, time: tStr, datetimeLabel: dStr + ' ' + tStr, target: '모두', title: '라이브·설명회 입장 안내', message: '곧 시작하는 라이브·설명회 입장 링크를 안내해 드립니다.' }
    ];
    ST.answers[5] = buildScheduledSummaryString();
  }

  // V10.5-3 과제 1: 설계도 진입 및 최종 제출 단계에서 느린 동기 LLM(TOSS.callAI) 호출 완전 제거!
  // 결정론적 시드 페이로드를 즉시 선조립하여 초고속으로 화면 전환 및 submit_campaign 전송
  const curV10TierDone = (typeof resolveCurrentV10PlanTier === 'function') ? resolveCurrentV10PlanTier() : 'general';
  const isOpLeadViewDone = isUnlimitedOperatorQuota(ST.quota) && ST.operatorViewMode !== 'paid';
  const isOpPaidViewDone = isUnlimitedOperatorQuota(ST.quota) && ST.operatorViewMode === 'paid';
  const isAlreadyLinkedPaidMember = !isOpLeadViewDone && (isOpPaidViewDone || ((curV10TierDone === 'membership_monthly' || curV10TierDone === 'membership_annual') && (isKakaoChannelLinked() || !!(ST.user && ST.user.channelLinked))));
  const shouldOpenStrategicBlueprint = (isOpLeadViewDone || (!isKakaoChannelLinked() && !isAlreadyLinkedPaidMember)) && options.forceDirectSubmit !== true;
  if (shouldOpenStrategicBlueprint) {
    const bpMaster = prebuildSubmissionSeedPayload(coreCtx);
    bpMaster.campaign_core_context = coreCtx;
    if (!bpMaster.meta || typeof bpMaster.meta !== 'object') bpMaster.meta = {};
    bpMaster.meta.campaign_core_context = coreCtx;
    bpMaster.handoff_status = 'blueprint_pending';
    bpMaster.meta.handoff_status = 'blueprint_pending';

    ST.isSubmitting = false;
    ST.isBusy = false;
    if (finishBtn) finishBtn.disabled = false;
    openStrategicBlueprintView(bpMaster);
    return { ok: true, mode: 'strategic_blueprint', master: bpMaster };
  }

  // 이미 채널 연동이 완료되었거나 유료 패스트트랙 / 명시적 즉시 의뢰 모드: 동기 LLM 호출 0건으로 바로 관제탑(submit_campaign) 직결!
  const isExplicitLocalMock = !!(
    typeof window !== 'undefined' && window.__GMT_TEST_MOCK_SUBMIT === true
  );

  if (!isExplicitLocalMock) {
    showLoadingOverlay('사진과 시안을 안전하게 접수 중입니다 · 최대 20~30초 소요', {
      subject: ST.brandName || ST.subIndustry || '',
      motion: 'plane',
      icon: '🚀',
      context: 'submit',
      startPct: 15
    });
  }

  const master = prebuildSubmissionSeedPayload(coreCtx);
  return finalizeV94ExpertPendingSubmission(master, coreCtx, {
    queueLane: options.queueLane || (isAlreadyLinkedPaidMember ? 'fast_track' : ''),
    paidOrderId: options.paidOrderId || ''
  });
}
