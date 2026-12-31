'use strict';
/* ============================================================================
 * modules/ib-core-state.js (v10.6.0) — Common Core, State (ST), Auth/OAuth, Header, Router & Scoped Storage Helpers
 * Classic script module (file:// compatible, shared global lexical scope).
 * ============================================================================ */
if (typeof window !== 'undefined') {
  window.__IB_MODULES = window.__IB_MODULES || { version: '10.6.0', loaded: [] };
  window.__IB_MODULES.loaded.push('ib-core-state');
}

/* ═══════════════════════════════════════════════════════════════════════════
 * [상단 분리 설정 객체] 인터뷰봇 전용 카카오 REST API 키(공개 OAuth client_id) & Backend_Proxy.gs 배포 URL
 * (주의: 공개 파일이므로 GEMINI_API_KEY, KAKAO_CLIENT_SECRET 등 비밀 키 절대 기입 금지)
 * ═══════════════════════════════════════════════════════════════════════════ */
const PARTNER_BOT_CONFIG = {
  KAKAO_REST_API_KEY: '17227991c476d2ae9519c9c5b9436ab6',
  BACKEND_PROXY_URL: 'https://script.google.com/macros/s/AKfycbz-XDsBzinTqayvknhpCbCvHDFUC86exY9rs6AuxUGWFGg-NPiLET5QiekTHL1XuY9Tlw/exec',
  UPGRADE_INQUIRY_URL: 'https://gomawartalk.com',
  tossClientKey: ''
};

/* ═══════════════════════════════════════════════════════════════════════════
 * [단일 회원 등급 · 단가 · 무료 세팅 정책 테이블] (추후 혜택·가격·무료 횟수 10초 수정 SSOT)
 * ═══════════════════════════════════════════════════════════════════════════ */
const PARTNER_TIER_POLICY_CONFIG = {
  freeSetupQuota: 1,
  firstSetupPromoValueLabel: '14.9만',
  unitRatesKrw: {
    prospect: { alimtalk: 12, friendtalk: 35, friendtalk_or_carousel: 35, carousel: 35, brand_m_type: 55 },
    free: { alimtalk: 12, friendtalk: 35, friendtalk_or_carousel: 35, carousel: 35, brand_m_type: 55 },
    paid: { alimtalk: 6.5, friendtalk: 18.5, friendtalk_or_carousel: 18.5, carousel: 18.5, brand_m_type: 25 }
  }
};
if (typeof window !== 'undefined') {
  window.PARTNER_TIER_POLICY_CONFIG = PARTNER_TIER_POLICY_CONFIG;
}

/* ═══════════════════════════════════════════════════════════════════════════
 * [피처 플래그] 화면 노출 제어 (기존 HTML/CSS/JS 삭제 없이 1초 원복 가능)
 * ═══════════════════════════════════════════════════════════════════════════ */
const INTERVIEW_FEATURE_FLAGS = {
  SHOW_INTRO_SECTION: false,           // '소개' 파트 노출 여부 (추후 보강 후 true 전환)
  SHOW_CAMPAIGN_MODE_SELECTOR: false,  // 풀캠페인 vs 단발 시리즈 선택 UI 노출 여부 (추후 보강 후 true 전환)
  FORCE_PRO_FULL_CAMPAIGN: true,       // 선택 UI 숨김 시 기본값을 풀캠페인으로 자동 고정
  SHOW_FINAL_STEP_PHOTO_CARD: false    // 마지막 단계(Stage 4) '4. 랜딩에 넣을 실제 사진 / 참고 이미지' 카드 노출 여부 (1/5 신청페이지로 통합)
};

if (typeof document !== 'undefined' && document.documentElement) {
  document.documentElement.classList.add('flag-hide-intro');
}

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const Engine = window.RagInterviewEngine;
const Toss = Engine.Toss;
const Consult = Engine.Consult;
const Catalog = Consult.getCatalog();

// 로컬 PC(file://, localhost, 127.0.0.1) 또는 ?admin=1 여부 판별
const IS_ADMIN_ENV = (
  location.protocol === 'file:' ||
  location.hostname === 'localhost' ||
  location.hostname === '127.0.0.1' ||
  /[?&]admin=1\b/.test(location.search)
);

function normalizeKakaoPhone(rawPhone) {
  return Toss.normalizePhone(rawPhone);
}

// ★ V4.4.1: 어떤 형태의 객체·배열(q1~q5, 질문/간격/날짜지정/칩 객체 등)도 "[object Object]" 없이 사람이 읽는 핵심 문자열로 정규화
function toCleanDisplayText(val, fallback) {
  if (Engine && typeof Engine.toCleanDisplayText === 'function') {
    return Engine.toCleanDisplayText(val, fallback);
  }
  const fb = (fallback !== undefined && fallback !== null) ? String(fallback).replace(/\[object Object\]/g, '').trim() : '';
  if (val == null) return fb;
  if (typeof val === 'string') return val.replace(/\[object Object\]/g, '').replace(/\s+/g, ' ').trim() || fb;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return val.map(item => toCleanDisplayText(item, '')).filter(Boolean).join(' · ') || fb;
  }
  if (typeof val === 'object') {
    if (Array.isArray(val.slots) && val.slots.length) {
      const s = val.slots.map(sl => toCleanDisplayText(sl, '')).filter(Boolean).join(' / ');
      if (s) return s;
    }
    if (val.question) {
      const q = toCleanDisplayText(val.question, '');
      const opts = Array.isArray(val.options) ? val.options : (Array.isArray(val.choices) ? val.choices : null);
      if (q && opts && opts.length) {
        const os = opts.map(o => toCleanDisplayText(o, '')).filter(Boolean).map(o => "'" + o + "'").join(' / ');
        if (os) return q + ' — ' + os;
      }
      if (q) return q;
    }
    if (val.date) {
      const head = [String(val.date).trim(), toCleanDisplayText(val.timeKo || val.time || val.time24 || '', '')].filter(Boolean).join(' ');
      const msg = toCleanDisplayText(val.message || val.message_hint || val.body || val.text || val.title || val.label || '', '');
      if (head && msg) return head + ' — ' + msg;
      if (head) return head;
    }
    if (Array.isArray(val.days) && val.days.length) {
      const dLbl = val.days.map(d => String(d) + '일').join(' · ') + ' 뒤';
      const lbl = toCleanDisplayText(val.label || val.title || '', '');
      const hint = toCleanDisplayText(val.message_hint || val.message || val.body || val.text || '', '');
      if (hint) return (lbl && hint.indexOf(lbl) === -1) ? (lbl + ' — ' + hint) : hint;
      return lbl || (dLbl + ' 자동 발송');
    }
    const keys = ['text', 'body', 'message', 'message_hint', 'label', 'title', 'name', 'value', 'summary', 'headline', 'content', 'draftText', 'description'];
    for (let i = 0; i < keys.length; i++) {
      if (val[keys[i]] !== undefined && val[keys[i]] !== null) {
        const ex = toCleanDisplayText(val[keys[i]], '');
        if (ex) return ex;
      }
    }
    return fb;
  }
  return fb;
}

function normalizeAnswersMap(rawAnswers) {
  const src = rawAnswers || {};
  const out = {};
  for (let i = 1; i <= 5; i++) {
    out[i] = toCleanDisplayText(src[i], '');
  }
  return out;
}

function createEmptyTabs5Drafts() {
  return {
    tab1_landing: {
      draft_copy: '',
      partner_edited: false,
      partner_memo: '',
      landing_style: '',
      profile_photo_mode: 'space_ai', // 'upload' | 'space_ai' (기본: 인물 없는 공간·분위기 사진 폴백)
      must_use_images: [],
      reference_images: [],
      photo_mode: 'ai_auto', // 'uploaded' | 'ai_auto'
      ai_photo_auto: true    // 0장일 때 AI 실사 자동 생성 선택 상태 (1~2장일 때는 빈 칸 자동 보완)
    },
    tab2_questions: { draft_questions: '', partner_edited: false, partner_memo: '' },
    tab3_first_alimtalk: { draft_message: '', partner_edited: false, partner_memo: '', actual_links: [], images: [] },
    tab4_delay_alimtalk: { draft_series: [], partner_edited: false, partner_memo: '', actual_links: [] },
    tab5_date_alimtalk: { draft_series: [], partner_edited: false, partner_memo: '', actual_links: [] }
  };
}

/* ═══════════════ 5단계 컨설턴트 상태 ═══════════════ */
const ST = {
  verified: false,
  isAdminBypass: false,
  partnerToken: '',
  userToken: '',
  user: { kakao_user_id: '', name: '', kakaoNickname: '', role: '마스터', channelName: '', phone: '', email: '' },
  quota: {
    tier: '가망고객',
    role: '마스터',
    channelName: '',
    channelKey: '',
    isChannelShared: false,
    quotaType: 'TOTAL',
    limit: 2,
    used: 0,
    remaining: 2,
    allowed: true,
    totalUsed: 0,
    monthlyUsed: 0,
    personalUsed: 0,
    channelUsed: 0,
    masterUsed: 0,
    adminUsed: 0,
    lastUsedMonth: '',
    currentMonth: '',
    message: '',
    ctaType: ''
  },
  partnerInfo: { businessName: '', ownerName: '', kakaoNickname: '', role: '마스터', phone: '', email: '', kakao_user_id: '', tier: '가망고객' },

  stage: INTERVIEW_FEATURE_FLAGS.SHOW_INTRO_SECTION ? 'intro' : 'brain', // 'intro' | 'mode' | 'brain' | 'quick' | 1..5
  introSlide: 0, // 0..3
  introCompleted: !INTERVIEW_FEATURE_FLAGS.SHOW_INTRO_SECTION,
  campaignMode: 'FULL_SET', // 'FULL_SET' | 'QUICK_MESSAGE'
  brainDumpText: '',
  phaseADraftText: '',
  rawInterviewLog: [],
  brainBriefing: null,
  phaseAMode: 'input', // 'input' | 'followup' | 'confirm' | 'revise'
  phaseAExamplesOpen: false,
  phaseAHasSubmitted: false,
  phaseAConfirmed: false,
  phaseATurnsUsed: 0,
  phaseATurnLimit: 7,
  phaseAHistory: [],
  phaseAConcept: { refinedCategory: '', category6: '', category6Label: '', toneStyle: '', campaignConcept: '', consultingReply: '', flowPreview: '', targetAudience: '', targetPainPoint: '', coreOffer: '', conceptSummary: '', conversionGoal: '', landingStyle: '', keyPillars: [] },
  landingStyle: '',
  landingStyleSelectedByPartner: false,
  isSending: false,
  lastSentText: '',
  lastSentAt: 0,
  phaseAChatSnapshotHtml: '',
  isPhaseBridgeActive: false,
  circuitBreaker: { tripped: false, effectiveFreeSpendKrw: 0, dailyFreeLimitKrw: 3000, isTestOverride: false },
  phaseBExamplesBatchCalls: 0,
  phaseBOptions: [],
  phaseBSelectedIdx: -1,
  phaseBEditDrawerOpen: false,
  phaseBAltOpen: false,
  tabs5Drafts: createEmptyTabs5Drafts(),
  v90: {
    linkScanRawUrl: '',
    linkScanResult: null,
    linkSummaryPending: null,
    linkSummaryGateLocked: false,
    linkSummaryEditing: false,
    linkThinFallbackActive: false,
    linkThinDetectedTitle: '',
    confirmedScanSummary: '',
    persuasionActive: false,
    persuasionTurn: 0,
    maxReachedTurn: 0,
    persuasionDone: false,
    coreDraft: {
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
  },
  operatorViewMode: 'lead',
  campaignRecurrenceMode: 'evergreen',
  campaignRecurrenceManual: false,
  activeClientDraftId: '',
  prebuiltSubmissionSeed: null,
  v105VisualSlots: { brand_logo: null, hero_cover: null, field_case: null, profile_photo: null },
  visualModalTargetFileId: '',
  visualModalSource: '',
  isUnlinkedTeaserMode: false,
  isEmbedMode: false,
  channelLink: {
    admin_email_invited: false,
    admin_invite_email: 'we_actionlearn@naver.com',
    channel_search_id: '',
    linked_at: ''
  },
  campaignCoreContext: null,
  pendingHitlUpload: { tabKey: 'tab1_landing', usage: 'must_use' },
  followUpEnabled: true,
  pendingEditFileId: '',
  hub: {
    campaigns: [],
    total: 0,
    filteredTotal: 0,
    offset: 0,
    limit: 500,
    hasMore: false,
    month: '',
    availableMonths: [],
    expandedIds: {},
    pastExpanded: false,
    loading: false,
    loadedOnce: false
  },
  selfEdit: {
    fileId: '',
    campaign: null,
    rowMeta: null,
    policy: null,
    activeTab: 'tab1',
    viewMode: 'preview',
    mirrorReady: false,
    mirrorRendered: false,
    loadingTimer: null,
    loadingFallbackTimer: null,
    loadingPct: 0,
    previewAnchors: {},
    previewSectionOffsets: {},
    lastActiveEditAnchor: '',
    lastReplacedPhotoAnchor: '',
    pendingPreviewScrollAnchor: null,
    editorMounted: false,
    hasUserEdits: false,
    initialPatchSnapshot: '',
    memoAccordionOpen: false,
    alimtalkSlots: [],
    replacedPhotos: {},
    pendingPhotoKey: '',
    submitting: false,
    requestingSetting: false,
    forbidden: false,
    forbiddenMessage: '',
    adminPreview: false,
    adminReadOnly: false,
    ownerDisplay: null,
    previewQuota: null,
    previewTier: ''
  },
  followUpSeries: [],
  q4OpenEditIdx: -1,
  scheduledEnabled: true,
  scheduledSeries: [],
  q5OpenEditIdx: -1,
  chatSeq: 0,
  chatInitialized: false,
  prefilledQMap: { 1: false, 2: false, 3: false, 4: false, 5: false },
  missingQList: [],
  quickStep: 1, // 1..3
  quickRawText: '',
  quickDeliveryType: 'DATE', // 'DATE' | 'INTERVAL'
  quickItems: [],
  quickGuideSummary: '',
  quickOpenIdx: -1,
  quickEditIdx: -1,
  sectorId: '',
  rawSubIndustry: '',
  subIndustry: '',
  brandName: '',
  phaseABrandPending: false,
  explicitIntervalDays: 0,
  extractedGoal: '',
  customScenarioInput: '',
  customScenarioData: null,
  flowId: '',
  customFlows: [],
  customExamplesMap: null,
  customQ1Text: '',
  examplesPrefetchKey: '',
  examplesPrefetchPromise: null,
  submitted: false,
  isSubmitting: false,
  isSubmitted: false,
  isSummaryLoading: false,
  summaryPromise: null,
  genSeq: 0,
  lastSubmitResult: null,

  qNum: 1, // 1..5
  answers: {},
  skipFormQuestion: false,
  intervalConfig: {
    enabled: true, preset: '', label: '', days: [], displayLabel: '', message_hint: '', autoTossed: false, sourceQ: 0
  },
  dateReservation: {
    mode: 'ONCE', slots: [], date: '', time24: '09:30', timeKo: '오전 9:30', ampm: 'AM', hour12: 9, minute: 30,
    displayLabel: '', message_hint: '', autoTossed: false, sourceQ: 0
  },
  userEditedQ: { 1: false, 2: false, 3: false, 4: false, 5: false },
  openExampleIdx: -1,
  currentQPack: null,
  guardrail: null,
  notes: [],
  pinnedConsultNotes: [],
  fltActiveTab: 'qa',
  reportReason: 'ai_mismatch',

  brandAssets: {
    logoBase64: null,
    logoMode: 'text_auto', // 'text_auto' | 'image'
    logoName: '',
    logoDominantHex: '',
    logoPalette: [],
    colorThemeId: '',
    colorThemeLabel: '',
    primaryColor: '#182232',
    secondaryColor: '#F6F7F9',
    isCustomColor: false,
    photos: [null, null, null], // 최대 3장 (1/5 신청페이지 꼭 넣을 사진과 자동 동기화)
    photoSizesKB: [0, 0, 0],
    photoTags: ['', '', ''],
    photoMeta: [],
    referenceImages: [],
    photoMode: 'ai_auto', // 'uploaded' | 'ai_auto'
    aiPhotoAuto: true
  },

  summaryOpenIdx: 0, // Step 5 아코디언 열림 항목 번호 (0=모두 접힘, 1~5=해당 항목 열림)
  summaryEditIdx: 0, // Step 5 인라인 편집 중인 항목 번호 (0=편집 아님, 1~5=편집 중)
  pendingPhotoSlot: 0,
  summary: null,
  isBusy: false,
  lastGeneratedCampaign: null
};

const PHASE_B_SHORT_STEP_NAMES = {
  1: '신청페이지',
  2: '신청질문',
  3: '첫 알림톡',
  4: '며칠뒤 알림톡',
  5: '날짜지정 알림톡'
};

function renderHeaderProcessBar() {
  const navWrap = $('#hdr-process-nav');
  const hdrEl = $('#kgm-chat-header');
  const s0 = $('#hdr-proc-step0');
  const conn0 = $('#hdr-proc-conn0');
  const s1 = $('#hdr-proc-step1');
  const conn = $('#hdr-proc-conn');
  const s2 = $('#hdr-proc-step2');
  const gauge = $('#hdr-bottom-gauge');
  const fill = $('#stage-progress-fill');

  const st = ST.stage;
  const isNonInterviewStage = (st === 'welcome' || st === 'hub' || st === 'self-edit');
  if (hdrEl) hdrEl.classList.toggle('is-partner-hub-mode', isNonInterviewStage);
  // [V6.9] 전 화면 1줄 공통 헤더 통일: 보라색 단계 알약(#hdr-process-nav)은 항상 숨기고 하단 2px 다크 네이비 진행률 바로 대체
  if (navWrap) {
    navWrap.hidden = true;
    navWrap.style.display = 'none';
  }
  if (isNonInterviewStage) {
    if (gauge) gauge.hidden = true;
    return;
  }

  if (gauge) gauge.hidden = false;
  if (st === 'intro' || st === 'mode') {
    if (fill) fill.style.width = '8%';
    return;
  }
  if (st === 'brain' || st === 1 || st === 2) {
    if (fill) fill.style.width = (ST.phaseAMode === 'confirm' ? '22%' : '14%');
    return;
  }
  if (st === 3) {
    const qn = Math.max(1, Math.min(5, Number(ST.qNum) || 1));
    if (fill) fill.style.width = Math.round((qn / 5) * 100) + '%';
    return;
  }
  if (st === 'quick') {
    const qk = Math.max(1, Math.min(3, Number(ST.quickStep) || 1));
    if (fill) fill.style.width = Math.round((qk / 3) * 100) + '%';
    return;
  }
  if (fill) fill.style.width = '100%';
}

function syncOperatorViewToggle() {
  const subbar = $('#ib-operator-view-subbar');
  const wrap = $('#ib-operator-view-toggle');
  if (!wrap) return;
  const isOp = isUnlimitedOperatorQuota(ST.quota);
  if (subbar) subbar.hidden = !isOp;
  wrap.hidden = !isOp;
  if (!isOp) return;
  const curMode = ST.operatorViewMode === 'paid' ? 'paid' : 'lead';
  ST.operatorViewMode = curMode;
  const leadBtn = $('#btn-op-view-lead');
  const paidBtn = $('#btn-op-view-paid');
  if (leadBtn) leadBtn.classList.toggle('is-active', curMode === 'lead');
  if (paidBtn) paidBtn.classList.toggle('is-active', curMode === 'paid');
}

function setOperatorViewMode(mode) {
  ST.operatorViewMode = (mode === 'paid') ? 'paid' : 'lead';
  syncOperatorViewToggle();
  const v = ST.v90 || {};
  renderStrategyAssemblyBar();
  if (ST.stage === 'brain' && Number(v.persuasionTurn) === 5 && ST.operatorViewMode !== 'paid') {
    renderStep4KakaoSeriesCard();
  } else if (ST.stage === 'brain' && Number(v.persuasionTurn) === 4) {
    renderStep4KakaoSeriesCard();
  }
  showBotToast(ST.operatorViewMode === 'paid' ? '유료회원 화면(5단계 로고·사진 포함)으로 전환했어요.' : '가망고객 화면(설계도 직행)으로 전환했어요.');
  return ST.operatorViewMode;
}

function syncHeaderBadge() {
  renderHeaderProcessBar();
  syncOperatorViewToggle();
  const st = ST.stage;
  const titleEl = $('#hdr-unified-title');
  if (titleEl) {
    if (st === 'welcome') titleEl.textContent = '고마워톡';
    else if (st === 'hub') titleEl.textContent = '내 캠페인 함';
    else if (st === 'self-edit') titleEl.textContent = '시안 확인 · 수정';
    else titleEl.textContent = '새 캠페인 만들기';
  }
  const hdrBack = $('#btn-header-back');
  if (hdrBack) {
    hdrBack.hidden = false;
    if (st === 'welcome') {
      hdrBack.classList.add('is-placeholder');
      hdrBack.textContent = '← 처음으로';
      hdrBack.setAttribute('aria-label', '처음으로 돌아가기');
    } else if (st === 'self-edit' && ST.selfEdit && ST.selfEdit.entrySource === 'hub' && !ST.selfEdit.adminPreview) {
      hdrBack.classList.remove('is-placeholder');
      hdrBack.textContent = '← 내 캠페인 함';
      hdrBack.setAttribute('aria-label', '내 캠페인 함으로 돌아가기');
    } else {
      hdrBack.classList.remove('is-placeholder');
      hdrBack.textContent = '← 처음으로';
      hdrBack.setAttribute('aria-label', '처음으로 돌아가기');
    }
  }
  const topHubBtn = $('#btn-top-campaign-hub');
  if (topHubBtn) {
    topHubBtn.hidden = true;
    topHubBtn.style.display = 'none';
  }
  const badge = $('#partner-badge');
  if (!badge) return;
  if (ST.stage === 'welcome') {
    badge.textContent = '캠페인 매니저';
    return;
  }
  if (ST.stage === 'hub') {
    badge.textContent = '내 캠페인 함';
    return;
  }
  if (ST.stage === 'self-edit') {
    badge.textContent = '캠페인 보기·수정';
    return;
  }
  if (ST.stage === 'intro') {
    badge.textContent = '고마워톡 소개';
    return;
  }
  if (ST.stage === 'brain' || ST.stage === 'mode') {
    badge.textContent = '방향 잡기';
    return;
  }
  if (ST.stage === 3) {
    badge.textContent = '고마워톡 채우기';
    return;
  }
  badge.textContent = '고마워톡 채우기 완료';
}

function getProxyUrl() {
  const cfg = Engine.getConfig();
  return (PARTNER_BOT_CONFIG.BACKEND_PROXY_URL || cfg.proxyUrl || '').trim();
}
function getAiMode() {
  return ST.isAdminBypass ? 'admin' : 'partner';
}

/* ═══════════════ 1. V2.3 카카오싱크 선인증 & 등급·잔여 횟수 배지 / 한도 차단 게이트 ═══════════════ */
function normalizeTier(raw) {
  const s = String(raw == null ? '' : raw).trim().toLowerCase();
  if (s === 'operator' || s.includes('admin') || s.includes('운영자') || s.includes('master') || s.includes('마스터')) return 'OPERATOR';
  if (s === 'pro' || s.startsWith('pro(') || s.startsWith('pro/') || s.startsWith('pro ')) return 'Pro';
  if (s === 'starter') return 'Starter';
  return '가망고객';
}

function isUnlimitedOperatorQuota(quotaOpt) {
  const stRef = (typeof ST !== 'undefined' && ST) ? ST : null;
  const q = (quotaOpt && typeof quotaOpt === 'object') ? quotaOpt : ((stRef && stRef.quota) || {});
  if (q.isUnlimited === true || q.isOperator === true || q.isAdminOperator === true) return true;
  if (normalizeTier(q.tier || q.plan || q.planLabel || '') === 'OPERATOR') return true;
  if (stRef && stRef.user && (stRef.user.isUnlimited === true || stRef.user.isOperator === true || stRef.user.isAdminOperator === true || normalizeTier(stRef.user.tier || stRef.user.plan || stRef.user.planLabel || '') === 'OPERATOR')) return true;
  if (stRef && stRef.partner && (stRef.partner.isUnlimited === true || stRef.partner.isOperator === true || stRef.partner.isAdminOperator === true || normalizeTier(stRef.partner.tier || stRef.partner.plan || '') === 'OPERATOR')) return true;
  if (stRef && stRef.partnerInfo && (stRef.partnerInfo.isAdminOperator === true || normalizeTier(stRef.partnerInfo.tier || stRef.partnerInfo.plan || '') === 'OPERATOR')) return true;
  return false;
}

function isPaidTier(tier) {
  const t = normalizeTier(tier);
  return t === 'Starter' || t === 'Pro' || t === 'OPERATOR';
}

function formatQuotaBadgeText(quota) {
  const q = quota || {};
  if (isUnlimitedOperatorQuota(q)) {
    const used = Math.max(0, Math.floor(Number(q.used != null ? q.used : (q.monthlyUsed != null ? q.monthlyUsed : (q.personalUsed || 0))) || 0));
    return used > 0 ? ('운영자 · 무제한 (' + used + '회 사용)') : '운영자 · 무제한';
  }
  const tier = normalizeTier(q.tier);
  const limit = Number(q.limit) || (tier === 'Pro' ? 10 : 2);
  const remaining = Math.max(0, Number.isFinite(Number(q.remaining)) ? Number(q.remaining) : Math.max(0, limit - (Number(q.used) || 0)));
  if (tier === 'Pro') {
    if (q.isChannelShared || q.role === '관리자') {
      const roleLabel = q.role ? (' · ' + q.role) : '';
      return 'PRO' + roleLabel + ' 채널 잔여: ' + remaining + '/' + limit + '회 (월간 합산)';
    }
    return 'PRO 잔여: ' + remaining + '/' + limit + '회 (월간)';
  }
  if (tier === 'Starter') {
    return 'Starter 잔여: ' + remaining + '/' + limit + '회 (월간)';
  }
  return '무료 체험 잔여: ' + remaining + '/' + limit + '회';
}

function renderQuotaBadge() {
  const row = $('#quota-bar-row');
  const pill = $('#quota-badge');
  const hint = $('#quota-sub-hint');
  const s5Row = $('#stage5-quota-row');
  const s5Pill = $('#stage5-quota-badge');

  const q = ST.quota || {};
  const tier = normalizeTier(q.tier);
  const remaining = Math.max(0, Number(q.remaining) || 0);
  const badgeText = formatQuotaBadgeText(q);
  const cls = 'quota-pill ' + (remaining <= 0
    ? 'tier-empty'
    : (tier === 'Pro' ? 'tier-pro' : (tier === 'Starter' ? 'tier-starter' : 'tier-lead')));

  // 상단 헤더에서는 숨김 유지 (본문 상단 대청소) — DOM 값은 테스트 호환용으로 최신화
  if (row) row.hidden = true;
  if (pill) {
    pill.textContent = badgeText;
    pill.className = cls;
  }
  if (hint) {
    hint.textContent = '';
    hint.hidden = true;
  }
  // STEP 5 최종 확인 화면에만 간결하게 노출
  if (s5Row && s5Pill) {
    s5Row.hidden = false;
    s5Pill.textContent = badgeText;
    s5Pill.className = cls;
  }
}

/* ═══════════════ Part 4 & V3.2: 전면 블러 로딩 오버레이 + 내 선택 2줄 리마인드 롤링 + 원형 위젯 노출 동기화 ═══════════════ */
const LOADING_CTRL = {
  timer: null,
  hideTimer: null,
  pct: 0,
  active: false,
  echoSteps: [],
  echoIdx: -1,
  titlePhases: null,
  titleLocked: false
};

function syncFloatingButtonPosition() {
  const launcher = $('#flt-launcher');
  if (!launcher) return;
  let bottomPx = 88;
  try {
    const shell = $('#mobile-shell');
    const isDesktopFrame = (typeof window !== 'undefined' && window.innerWidth >= 1024 && shell);
    const baseBottom = isDesktopFrame
      ? shell.getBoundingClientRect().bottom
      : ((typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 800);

    if (ST.stage === 'brain') {
      const sh = $('#bottom-action-sheet');
      const h = (sh && !sh.classList.contains('is-sheet-hidden') && !sh.classList.contains('is-sheet-collapsed') && sh.offsetHeight)
        ? sh.offsetHeight
        : (ST.phaseAMode === 'confirm' ? 142 : 84);
      bottomPx = Math.max(86, Math.min(220, h + 14));
    } else if (ST.stage === 3) {
      const ctaBtn = $('#bottom-action-sheet .sheet-footer .sheet-primary-btn');
      if (ctaBtn && ctaBtn.offsetHeight) {
        const r = ctaBtn.getBoundingClientRect();
        bottomPx = Math.max(12, Math.min(44, Math.round((baseBottom - r.bottom) + (r.height - 44) / 2)));
      } else {
        bottomPx = 15;
      }
    } else if (ST.stage === 'mode') {
      bottomPx = 88;
    } else {
      const bar = $('#sticky-cta-bar');
      const ctaBtn = (bar && !bar.hidden) ? bar.querySelector('.sticky-cta-row:not([hidden]) .btn-primary') : null;
      if (ctaBtn && ctaBtn.offsetHeight) {
        const r = ctaBtn.getBoundingClientRect();
        bottomPx = Math.max(12, Math.min(44, Math.round((baseBottom - r.bottom) + (r.height - 44) / 2)));
      } else if (bar && !bar.hidden && bar.offsetHeight) {
        bottomPx = Math.max(14, Math.round((bar.offsetHeight - 44) / 2));
      } else {
        bottomPx = 22;
      }
    }
  } catch (e) {}
  launcher.style.setProperty('--flt-bottom-offset', bottomPx + 'px');
}

function syncFloatingWidgetVisibility() {
  const launcher = $('#flt-launcher');
  const backdrop = $('#flt-sheet-backdrop');
  if (!launcher) return;
  const authGate = $('#auth-gate');
  const consultApp = $('#consult-app');
  const blockedGate = $('#quota-blocked-gate');
  const circuitGate = $('#circuit-closed-gate');
  const dailyGate = $('#daily-free-exhausted-gate');
  const phoneReqGate = $('#phone-required-gate');
  const inConsultView = !!(
    ST.verified &&
    consultApp && !consultApp.hidden &&
    (!authGate || authGate.hidden) &&
    (!blockedGate || blockedGate.hidden) &&
    (!circuitGate || circuitGate.hidden) &&
    (!dailyGate || dailyGate.hidden) &&
    (!phoneReqGate || phoneReqGate.hidden)
  );
  const isPartnerHubOrEdit = (ST.stage === 'welcome' || ST.stage === 'hub' || ST.stage === 'self-edit');
  const canShow = inConsultView && !isPartnerHubOrEdit && !LOADING_CTRL.active && !ST.isPhaseBridgeActive;
  launcher.hidden = !canShow;
  launcher.classList.toggle('is-gated', !canShow);
  if (canShow) syncFloatingButtonPosition();
  if (backdrop) {
    backdrop.classList.toggle('is-gated', !canShow);
    if (!canShow) backdrop.hidden = true;
  }
  return canShow;
}

/* ═══════════════ V5.1-Step1 진행 중 AI 요청 즉시 중단 (AbortController + 입력 원문/횟수 원상복구) ═══════════════ */
const ACTIVE_AI_ABORT = {
  active: false,
  cancelled: false,
  controller: null,
  pendingInputText: '',
  pendingUserBubbleEl: null,
  prevTurnsUsed: 0,
  prevBrainDumpText: '',
  prevHistoryLen: 0,
  prevRawLogLen: 0,
  prevPhaseAMode: 'input',
  onCancel: null
};

function cancelActiveAiRequest() {
  const hadAbort = !!(ACTIVE_AI_ABORT.active || ACTIVE_AI_ABORT.controller);
  const wasLoading = !!LOADING_CTRL.active;
  if (!hadAbort && !wasLoading) return false;

  ACTIVE_AI_ABORT.cancelled = true;
  ACTIVE_AI_ABORT.active = false;
  if (ACTIVE_AI_ABORT.controller) {
    try { ACTIVE_AI_ABORT.controller.abort(); } catch (e) {}
    ACTIVE_AI_ABORT.controller = null;
  }
  hideLoadingOverlay(false);

  if (typeof ACTIVE_AI_ABORT.onCancel === 'function') {
    const fn = ACTIVE_AI_ABORT.onCancel;
    ACTIVE_AI_ABORT.onCancel = null;
    try { fn(); } catch (e) {}
  }

  // Phase A 분석 중단 시: 미완료 말풍선 정리 + 원문 입력창 복원 + 잔여 횟수 미차감 원상복구
  const restoreText = ACTIVE_AI_ABORT.pendingInputText || '';
  if (ACTIVE_AI_ABORT.pendingUserBubbleEl && ACTIVE_AI_ABORT.pendingUserBubbleEl.parentNode) {
    try { ACTIVE_AI_ABORT.pendingUserBubbleEl.remove(); } catch (e) {}
  }
  ACTIVE_AI_ABORT.pendingUserBubbleEl = null;

  if (ST.stage === 'brain') {
    ST.phaseATurnsUsed = ACTIVE_AI_ABORT.prevTurnsUsed;
    ST.brainDumpText = ACTIVE_AI_ABORT.prevBrainDumpText;
    if (Array.isArray(ST.phaseAHistory) && ST.phaseAHistory.length > ACTIVE_AI_ABORT.prevHistoryLen) {
      ST.phaseAHistory = ST.phaseAHistory.slice(0, ACTIVE_AI_ABORT.prevHistoryLen);
    }
    if (Array.isArray(ST.rawInterviewLog) && ST.rawInterviewLog.length > ACTIVE_AI_ABORT.prevRawLogLen) {
      ST.rawInterviewLog = ST.rawInterviewLog.slice(0, ACTIVE_AI_ABORT.prevRawLogLen);
    }
    ST.isSending = false;
    ST.lastSentText = '';
    ST.lastSentAt = 0;
    ST.phaseADraftText = restoreText;

    renderBottomSheetPhaseAInput('input');
    revealBottomSheet(true);

    const ta = $('#brain-dump-textarea');
    const barEl = $('#gemini-chat-bar');
    const sendBtn = $('#btn-gemini-send');
    if (ta && restoreText) {
      ta.value = restoreText;
      syncGeminiChatBarHeight(ta, barEl, sendBtn);
      if (sendBtn) sendBtn.disabled = false;
    }
    showBotToast('요청을 중단했어요. 입력창에 복원했습니다.');
  } else {
    showBotToast('진행 중인 작업을 중단했어요.');
  }
  ACTIVE_AI_ABORT.pendingInputText = '';
  syncFloatingWidgetVisibility();
  return true;
}

function extractLoadingEchoKeyword(rawText, maxChars, joinTwoQuotes) {
  const s = String(rawText || '').replace(/\s+/g, ' ').trim();
  const limit = maxChars || 11;
  if (!s) return '';
  const quoted = [];
  const qRe = /['"‘’“”「」]([^'"‘’“”「」]{2,22})['"‘’“”「」]/g;
  let qm;
  while ((qm = qRe.exec(s)) !== null) {
    const piece = String(qm[1] || '').trim();
    if (piece && quoted.indexOf(piece) === -1) quoted.push(piece);
  }
  let base = '';
  if (quoted.length) {
    base = (joinTwoQuotes && quoted.length >= 2) ? (quoted[0] + '·' + quoted[1]) : quoted[0];
  } else {
    base = s
      .replace(/^(?:신청\s*즉시|가입\s*시|신청일\s*기준|고객에게|우리\s*고객께|방문\s*고객께)\s*/g, '')
      .replace(/\s*(?:을|를|은|는|이|가)?\s*(?:자동\s*)?(?:발송|보내|전달|안내|파악|질문|진행|세팅|제공|지급)(?:하고\s*싶어요|해\s*드릴게요|드릴게요|할게요|해\s*드려요|합니다|해요|됩니다).*$/g, '')
      .replace(/\([^)]*\)/g, '')
      .replace(/[.,!?]+$/g, '')
      .trim();
  }
  const chars = Array.from(base || s);
  return chars.length > limit ? chars.slice(0, limit).join('').trim() : chars.join('').trim();
}

function formatShortKoreanDateEcho(dateStr, time24) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return '';
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const wds = ['일', '월', '화', '수', '목', '금', '토'];
  let wd = '';
  try { wd = wds[new Date(y, mo - 1, d).getDay()] || ''; } catch (e) {}
  const t = String(time24 || '09:00').slice(0, 5);
  return mo + '/' + d + (wd ? '(' + wd + ')' : '') + ' ' + t;
}

function buildLoadingEchoSteps(opts) {
  opts = opts || {};
  if (Array.isArray(opts.echoSteps) && opts.echoSteps.length >= 1) {
    return opts.echoSteps.slice();
  }
  const ctx = String(opts.context || '').trim();
  const ans = (ST && ST.answers) ? ST.answers : {};
  const ba = (ST && ST.brandAssets) ? ST.brandAssets : {};
  const ic = (ST && ST.intervalConfig) ? ST.intervalConfig : {};
  const dr = (ST && ST.dateReservation) ? ST.dateReservation : {};
  const sec = (ST && ST.sectorId && typeof Consult !== 'undefined' && Consult && typeof Consult.getSector === 'function')
    ? Consult.getSector(ST.sectorId)
    : null;
  const brandKw = extractLoadingEchoKeyword((ST && ST.brandName) || '', 12, false);
  const subKw = extractLoadingEchoKeyword((ST && ST.subIndustry) || opts.subject || '', 12, false);
  const secKw = extractLoadingEchoKeyword((sec && (sec.shortTitle || sec.title)) || '', 12, false);
  const customGoalKw = extractLoadingEchoKeyword((ST && ST.customScenarioInput) || '', 14, false);
  const flowObj = (ST && ST.flowId && typeof Consult !== 'undefined' && Consult && typeof Consult.getFlow === 'function')
    ? Consult.getFlow(ST.sectorId, ST.flowId, ST.customFlows, ST.subIndustry, ST.customScenarioData)
    : null;
  const flowKw = extractLoadingEchoKeyword((flowObj && flowObj.title) || '', 14, false);
  const colorLabel = extractLoadingEchoKeyword(ba.colorThemeLabel || '', 12, false);

  // ★ V3.4 전환 팝업: 가짜·시스템 추측 문구 100% 삭제, 오직 직전 단계까지 파트너님이 실제로 입력·선택한 값만 리마인드!
  const items = [];
  const pushUnique = (line) => {
    if (line && items.indexOf(line) === -1) items.push(line);
  };

  // V10.5-3 과제 1: 제출 컨텍스트는 가짜 예약 일시 대신 정직한 실제 진행 체크리스트 고정
  if (ctx === 'submit') {
    return [
      '인터뷰 전략 설계 데이터 패키징',
      '파트너 관제탑 등록 및 전담 전문가 알림 전송'
    ];
  }

  if (ctx === 'flows') {
    if (brandKw) pushUnique("상호명 · '" + brandKw + "' 입력 완료");
    if (secKw && secKw !== subKw) pushUnique("선택 분야 · '" + secKw + "' 확인 완료");
    if (subKw) pushUnique("선택 업종 · '" + subKw + "' 맞춤 준비 중");
    return items;
  }

  if (ctx === 'questions') {
    if (brandKw) pushUnique("상호명 · '" + brandKw + "' 입력 완료");
    if (subKw) pushUnique("선택 업종 · '" + subKw + "' 반영 중");
    if (customGoalKw) pushUnique("직접 입력 목표 · '" + customGoalKw + "' 맞춤 구성");
    else if (flowKw) pushUnique("선택 흐름 · '" + flowKw + "' 반영 중");
    return items;
  }

  if (brandKw) pushUnique("상호명 · '" + brandKw + "' 입력 완료");
  else if (subKw && !ans[1]) pushUnique("선택 업종 · '" + subKw + "' 맞춤 준비 중");

  if (customGoalKw && !ans[1]) {
    pushUnique("입력 목표 · '" + customGoalKw + "' 반영 중");
  }
  if (ans[1]) {
    const k1 = extractLoadingEchoKeyword(ans[1], 14, false);
    if (k1) pushUnique("신청페이지 · '" + k1 + "' 주제 반영");
  }
  const skipQ2 = !!(ST && ST.skipFormQuestion) || /추가\s*질문\s*없이|이름[·,\s]*연락처만|건너뛰기|안\s*보냄/.test(String(ans[2] || ''));
  if (!skipQ2 && ans[2]) {
    const k2 = extractLoadingEchoKeyword(ans[2], 14, true);
    if (k2) pushUnique("신청질문 · '" + k2 + "' 분류 연결");
  }
  if (ans[3]) {
    const k3 = extractLoadingEchoKeyword(ans[3], 14, false);
    if (k3) pushUnique("첫 알림톡 · '" + k3 + "' 내용 반영");
  }
  const skipQ4 = ic.enabled === false || ic.preset === 'SKIP' || /안\s*보냄|건너뛰기/.test(String(ans[4] || ''));
  if (!skipQ4 && (ans[4] || ic.label)) {
    const k4 = extractLoadingEchoKeyword(ans[4] || ic.label, 14, false);
    if (k4) pushUnique("후속 광고 · '" + k4 + "' 일정 반영");
  }
  const skipQ5 = dr.mode === 'SKIP' || /안\s*보냄|건너뛰기/.test(String(ans[5] || ''));
  if (!skipQ5 && (dr.date || (Array.isArray(dr.slots) && dr.slots[0] && dr.slots[0].date) || ans[5])) {
    const firstSlot = (Array.isArray(dr.slots) && dr.slots[0] && dr.slots[0].date) ? dr.slots[0] : dr;
    const dtLabel = formatShortKoreanDateEcho(firstSlot.date, firstSlot.time24);
    const k5 = dtLabel || extractLoadingEchoKeyword(ans[5], 14, false);
    if (k5) pushUnique("예약 발송 · '" + k5 + "' 일정 등록");
  }
  if (ctx === 'summary' || ctx === 'submit') {
    if (colorLabel && (ba.isCustomColor || ba.colorThemeId)) {
      pushUnique("브랜드 컬러 · '" + colorLabel + "' 적용");
    }
  }
  return items;
}

function setLoadingSubmitRetryStatus(isRetrying) {
  const overlay = $('#global-loading-overlay');
  const activeText = $('#loading-echo-active-text');
  const doneText = $('#loading-echo-done-text');
  const vp = $('#loading-echo-viewport');
  const subEl = $('#loading-sub');
  if (overlay) {
    if (isRetrying) overlay.setAttribute('data-auto-retrying', '1');
    else overlay.removeAttribute('data-auto-retrying');
  }
  if (isRetrying) {
    if (vp) vp.hidden = false;
    if (subEl) subEl.hidden = true;
    if (doneText) doneText.textContent = '인터뷰 전략 설계 데이터 패키징';
    if (activeText) activeText.textContent = '서버 응답 지연으로 안전 재전송 중...';
  }
}

function renderLoadingEchoAtProgress(pct) {
  const vp = $('#loading-echo-viewport');
  const subEl = $('#loading-sub');
  const track = $('#loading-echo-track');
  const doneText = $('#loading-echo-done-text');
  const activeText = $('#loading-echo-active-text');
  const steps = LOADING_CTRL.echoSteps || [];

  if (!vp || !steps.length) {
    if (vp) vp.hidden = true;
    if (subEl) subEl.hidden = false;
    return;
  }

  vp.hidden = false;
  if (subEl) subEl.hidden = true;

  // 진행률(18% → 42% → 66% → 88%)에 맞춰 파트너님의 실제 입력값만 순차 리마인드
  const thresholds = [18, 42, 66, 88];
  let idx = 0;
  for (let i = 0; i < thresholds.length; i++) {
    if (pct >= thresholds[i]) idx = i;
  }
  if (steps.length > thresholds.length && pct >= 88) {
    idx = steps.length - 1;
  } else {
    idx = Math.min(idx, steps.length - 1);
  }

  if (idx === LOADING_CTRL.echoIdx) return;
  LOADING_CTRL.echoIdx = idx;

  const doneStr = (LOADING_CTRL.context === 'submit')
    ? (steps[0] || '인터뷰 전략 설계 데이터 패키징')
    : (idx > 0 ? steps[idx - 1] : '입력하신 내용 확인 완료');
  const activeStr = (LOADING_CTRL.context === 'submit')
    ? (steps[1] || '파트너 관제탑 등록 및 전담 전문가 알림 전송')
    : (steps[idx] || steps[steps.length - 1]);
  if (doneText) doneText.textContent = doneStr;
  if (activeText) activeText.textContent = activeStr;

  if (track && track.classList) {
    track.classList.remove('sliding');
    try { void track.offsetWidth; } catch (e) {}
    track.classList.add('sliding');
  }
}

function syncLoadingTitlePhase(pct) {
  const titleEl = $('#loading-title');
  const phases = LOADING_CTRL.titlePhases;
  if (!titleEl || LOADING_CTRL.titleLocked || !Array.isArray(phases) || phases.length < 2) return;
  let nextTitle = phases[0];
  if (pct >= 72 && phases[2]) nextTitle = phases[2];
  else if (pct >= 42 && phases[1]) nextTitle = phases[1];
  if (nextTitle && titleEl.textContent !== nextTitle) {
    titleEl.textContent = nextTitle;
  }
}

function setLoadingProgress(pct) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  LOADING_CTRL.pct = clamped;
  const fill = $('#loading-gauge-fill');
  const pctEl = $('#loading-gauge-pct');
  if (fill) fill.style.width = clamped + '%';
  if (pctEl) pctEl.textContent = clamped + '%';
  if (LOADING_CTRL.active) {
    syncLoadingTitlePhase(clamped);
    renderLoadingEchoAtProgress(clamped);
  }
}

function updateLoadingOverlayText(title, opts) {
  opts = opts || {};
  const subjectEl = $('#loading-subject-badge');
  const titleEl = $('#loading-title');
  const subEl = $('#loading-sub');
  const iconEl = $('#loading-icon');
  const stageEl = $('#loading-motion-stage');
  if (subjectEl && opts.subject !== undefined) {
    const subj = String(opts.subject || '').trim();
    if (subj) {
      subjectEl.textContent = '「' + subj + '」';
      subjectEl.hidden = false;
    } else {
      subjectEl.textContent = '';
      subjectEl.hidden = true;
    }
  }
  if (Array.isArray(opts.titlePhases)) {
    LOADING_CTRL.titlePhases = opts.titlePhases.slice();
    LOADING_CTRL.titleLocked = false;
  } else if (title) {
    LOADING_CTRL.titleLocked = true;
  }
  if (titleEl && title) titleEl.textContent = String(title);
  if (subEl && opts.sub) subEl.textContent = String(opts.sub);
  if (iconEl && opts.icon) iconEl.textContent = String(opts.icon);
  if (stageEl && (opts.motion || opts.icon || opts.context === 'submit')) {
    stageEl.dataset.motion = (opts.motion === 'plane' || opts.icon === '🚀' || opts.context === 'submit') ? 'plane' : 'pencil';
  }
  if (opts.echoSteps || opts.context) {
    LOADING_CTRL.echoSteps = buildLoadingEchoSteps(opts);
    LOADING_CTRL.echoIdx = -1;
  }
  if (typeof opts.pct === 'number') setLoadingProgress(opts.pct);
  else if (LOADING_CTRL.active) renderLoadingEchoAtProgress(LOADING_CTRL.pct);
}

function showLoadingOverlay(title, opts) {
  opts = opts || {};
  const overlay = $('#global-loading-overlay');
  if (!overlay) return;
  if (LOADING_CTRL.timer) { clearInterval(LOADING_CTRL.timer); LOADING_CTRL.timer = null; }
  if (LOADING_CTRL.hideTimer) { clearTimeout(LOADING_CTRL.hideTimer); LOADING_CTRL.hideTimer = null; }

  const subjectEl = $('#loading-subject-badge');
  const titleEl = $('#loading-title');
  const subEl = $('#loading-sub');
  const iconEl = $('#loading-icon');
  const stageEl = $('#loading-motion-stage');
  if (subjectEl) {
    const subj = String(opts.subject || '').trim();
    if (subj) {
      subjectEl.textContent = '「' + subj + '」';
      subjectEl.hidden = false;
    } else {
      subjectEl.textContent = '';
      subjectEl.hidden = true;
    }
  }
  const initialTitle = String(title || '잠시만 기다려 주세요');
  LOADING_CTRL.titleLocked = false;
  if (Array.isArray(opts.titlePhases) && opts.titlePhases.length >= 2) {
    LOADING_CTRL.titlePhases = opts.titlePhases.slice();
  } else if (opts.context === 'submit') {
    LOADING_CTRL.titlePhases = [
      initialTitle,
      '맞춤 카톡 흐름을 조립하고 있어요',
      '전담 매니저에게 전달 중이에요'
    ];
  } else if (opts.context === 'summary') {
    LOADING_CTRL.titlePhases = [
      initialTitle,
      '맞춤 카톡 흐름을 조립하고 있어요',
      '최종 확인 화면을 마무리하고 있어요'
    ];
  } else if (opts.context === 'flows' || opts.context === 'questions') {
    LOADING_CTRL.titlePhases = [
      initialTitle,
      '맞춤 카톡 흐름을 조립하고 있어요',
      '거의 다 완성되었어요'
    ];
  } else {
    LOADING_CTRL.titlePhases = null;
  }

  if (titleEl) titleEl.textContent = initialTitle;
  if (subEl) subEl.textContent = String(opts.sub || '잠시만 기다려 주시면 바로 다음 화면이 열립니다');
  if (iconEl) iconEl.textContent = String(opts.icon || '');
  if (stageEl) {
    stageEl.dataset.motion = (opts.motion === 'plane' || opts.icon === '🚀' || opts.context === 'submit') ? 'plane' : 'pencil';
  }

  LOADING_CTRL.context = opts.context || '';
  LOADING_CTRL.echoSteps = buildLoadingEchoSteps(opts);
  LOADING_CTRL.echoIdx = -1;
  LOADING_CTRL.active = true;
  if (overlay) overlay.removeAttribute('data-auto-retrying');
  const initPct = (opts.context === 'submit')
    ? (typeof opts.startPct === 'number' ? Math.max(15, Math.min(45, opts.startPct)) : 15)
    : (Number(opts.startPct) || 12);
  setLoadingProgress(initPct);
  overlay.hidden = false;
  syncFloatingWidgetVisibility();

  // V10.5-3: 제출 모달은 15% → 45% → 72% → 86% → 95% 부드러운 감속 곡선 적용 (2~3초 만에 92% 고정 병목 제거)
  if (opts.context === 'submit') {
    const startTs = Date.now();
    LOADING_CTRL.timer = setInterval(() => {
      if (!LOADING_CTRL.active) return;
      const elapsed = Date.now() - startTs;
      let target = 15;
      if (elapsed < 900) {
        target = 15 + (30 * (elapsed / 900));
      } else if (elapsed < 2600) {
        target = 45 + (27 * ((elapsed - 900) / 1700));
      } else if (elapsed < 5600) {
        target = 72 + (14 * ((elapsed - 2600) / 3000));
      } else {
        target = Math.min(95, 86 + (9 * ((elapsed - 5600) / 9000)));
      }
      if (target > LOADING_CTRL.pct) {
        setLoadingProgress(Math.min(95, target));
      }
    }, 220);
  } else {
    LOADING_CTRL.timer = setInterval(() => {
      if (!LOADING_CTRL.active) return;
      const cur = LOADING_CTRL.pct;
      if (cur >= 92) return;
      const step = cur < 45 ? 7 : (cur < 75 ? 4 : 1.8);
      setLoadingProgress(Math.min(92, cur + step));
    }, 240);
  }
}

function hideLoadingOverlay(snapComplete) {
  const overlay = $('#global-loading-overlay');
  if (LOADING_CTRL.timer) { clearInterval(LOADING_CTRL.timer); LOADING_CTRL.timer = null; }
  if (LOADING_CTRL.hideTimer) { clearTimeout(LOADING_CTRL.hideTimer); LOADING_CTRL.hideTimer = null; }
  LOADING_CTRL.active = false;
  LOADING_CTRL.echoSteps = [];
  LOADING_CTRL.echoIdx = -1;
  LOADING_CTRL.titlePhases = null;
  LOADING_CTRL.titleLocked = false;
  if (!overlay || overlay.hidden) {
    syncFloatingWidgetVisibility();
    return;
  }

  if (snapComplete === false) {
    overlay.hidden = true;
    setLoadingProgress(0);
    syncFloatingWidgetVisibility();
    return;
  }
  setLoadingProgress(100);
  LOADING_CTRL.hideTimer = setTimeout(() => {
    if (!LOADING_CTRL.active) {
      overlay.hidden = true;
      setLoadingProgress(0);
      syncFloatingWidgetVisibility();
    }
  }, 160);
}

function setKakaoLoginBtnState(isConnecting) {
  const loginBtn = $('#btn-kakao-login');
  if (!loginBtn) return;
  loginBtn.disabled = !!isConnecting;
  loginBtn.innerHTML = isConnecting
    ? '<span class="btn-kakao-auth-main"><span>💬</span><span>카카오 연결 중...</span></span>'
    : '<span class="btn-kakao-auth-main"><span>💬</span><span>카카오로 3초 만에 시작하기</span></span>';
}

function showKakaoAuthOverlay(msg) {
  const ov = $('#kakao-auth-overlay');
  const titleEl = $('#kakao-auth-title');
  if (titleEl && msg) titleEl.textContent = String(msg);
  if (ov) ov.hidden = false;
}

function hideKakaoAuthOverlay() {
  const ov = $('#kakao-auth-overlay');
  if (ov) ov.hidden = true;
}

/* ═══════════════ V4.6.1 자동 이어하기 전면 폐지 · 1회성 카카오 OAuth 핸드셰이크 · ✕ 옵션 B 확인 모달 ═══════════════ */
const DRAFT_STORAGE_KEY = 'gmt_interview_draft_v4';
const OAUTH_PENDING_TS_KEY = 'gmt_oauth_pending_ts';
const OAUTH_PENDING_TTL_MS = 120 * 1000;

function markKakaoOAuthPending() {
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      sessionStorage.setItem(OAUTH_PENDING_TS_KEY, String(Date.now()));
    }
  } catch (e) {}
}

function clearKakaoOAuthPending() {
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      sessionStorage.removeItem(OAUTH_PENDING_TS_KEY);
    }
  } catch (e) {}
}

function hasValidKakaoOAuthPending() {
  try {
    if (typeof sessionStorage === 'undefined' || !sessionStorage) return false;
    const raw = sessionStorage.getItem(OAUTH_PENDING_TS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts) || ts <= 0) return false;
    const age = Date.now() - ts;
    return age >= 0 && age <= OAUTH_PENDING_TTL_MS;
  } catch (e) {
    return false;
  }
}

function consumeValidKakaoOAuthPending() {
  const valid = hasValidKakaoOAuthPending();
  clearKakaoOAuthPending();
  return valid;
}

const PENDING_EDIT_STORAGE_KEY = 'gmt_v60_pending_edit_file_id';

function savePendingEditFileId(fileId) {
  const fid = String(fileId || '').trim();
  ST.pendingEditFileId = fid;
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      if (fid) sessionStorage.setItem(PENDING_EDIT_STORAGE_KEY, fid);
      else sessionStorage.removeItem(PENDING_EDIT_STORAGE_KEY);
    }
  } catch (e) {}
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      if (fid) localStorage.setItem(PENDING_EDIT_STORAGE_KEY, fid);
      else localStorage.removeItem(PENDING_EDIT_STORAGE_KEY);
    }
  } catch (e) {}
  return fid;
}

function readPendingEditFileId() {
  if (ST.pendingEditFileId) return String(ST.pendingEditFileId).trim();
  try {
    const qs = new URLSearchParams(location.search || '');
    const fromUrl = (qs.get('edit') || '').trim();
    if (fromUrl) return fromUrl;
    const stParam = (qs.get('state') || '').trim();
    if (stParam.indexOf('edit:') === 0) return stParam.slice(5).trim();
  } catch (e) {}
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      const sVal = (sessionStorage.getItem(PENDING_EDIT_STORAGE_KEY) || '').trim();
      if (sVal) return sVal;
    }
  } catch (e) {}
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const lVal = (localStorage.getItem(PENDING_EDIT_STORAGE_KEY) || '').trim();
      if (lVal) return lVal;
    }
  } catch (e) {}
  return '';
}

const PENDING_REVIEW_FLAG_KEY = 'gmt_pending_review_flag_v94';

function savePendingReviewFlags(flags) {
  const val = flags ? JSON.stringify(flags) : '';
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      if (val) sessionStorage.setItem(PENDING_REVIEW_FLAG_KEY, val);
      else sessionStorage.removeItem(PENDING_REVIEW_FLAG_KEY);
    }
  } catch (e) {}
}

function readPendingReviewFlags() {
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      const raw = sessionStorage.getItem(PENDING_REVIEW_FLAG_KEY);
      if (raw) return JSON.parse(raw);
    }
  } catch (e) {}
  return { isReviewLink: false, isPreviewMode: false, rawParamKey: '' };
}

const POST_LOGIN_ACTION_KEY = 'gmt_post_login_action';
const POST_LOGIN_ACTION_TS_KEY = 'gmt_post_login_action_ts';
const BOOT_INITIAL_SEARCH = (typeof location !== 'undefined' && location && location.search) ? String(location.search) : '';

function setPendingPostLoginAction(action) {
  const clean = String(action || '').trim();
  if (typeof ST !== 'undefined' && ST) ST.pendingPostLoginAction = clean;
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      if (clean) {
        sessionStorage.setItem(POST_LOGIN_ACTION_KEY, clean);
        sessionStorage.setItem(POST_LOGIN_ACTION_TS_KEY, String(Date.now()));
      } else {
        sessionStorage.removeItem(POST_LOGIN_ACTION_KEY);
        sessionStorage.removeItem(POST_LOGIN_ACTION_TS_KEY);
      }
    }
  } catch (e) {}
  return clean;
}

function peekPendingPostLoginAction() {
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      const rawTs = sessionStorage.getItem(POST_LOGIN_ACTION_TS_KEY);
      if (rawTs) {
        const ts = Number(rawTs);
        const age = Date.now() - ts;
        if (!Number.isFinite(ts) || age < 0 || age > OAUTH_PENDING_TTL_MS) {
          setPendingPostLoginAction('');
          return '';
        }
      }
    }
  } catch (e) {}
  if (typeof ST !== 'undefined' && ST && ST.pendingPostLoginAction) {
    return String(ST.pendingPostLoginAction).trim();
  }
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      return String(sessionStorage.getItem(POST_LOGIN_ACTION_KEY) || '').trim();
    }
  } catch (e) {}
  return '';
}

function consumePendingPostLoginAction() {
  const val = peekPendingPostLoginAction();
  setPendingPostLoginAction('');
  return val;
}

function capturePendingEditParamOnLoad() {
  try {
    const qs = new URLSearchParams(location.search || '');
    const fromEdit = (qs.get('edit') || '').trim();
    const fromP = (qs.get('p') || '').trim();
    const fromId = (qs.get('id') || '').trim();
    const fromCamp = (qs.get('campaign') || '').trim();
    const hasReviewFlag = qs.get('review') === '1' || qs.get('review') === 'true';
    const hasPreviewFlag = qs.get('preview') === '1' || qs.get('preview') === 'true';
    const stParam = (qs.get('state') || '').trim();
    const fromState = stParam.indexOf('edit:') === 0 ? stParam.slice(5).trim() : '';
    const resolved = fromEdit || fromP || fromId || fromCamp || fromState || (hasPreviewFlag ? 'local_preview' : '');
    if (resolved) {
      savePendingEditFileId(resolved);
      const isReviewLink = !!(fromP || fromId || fromCamp || hasReviewFlag || hasPreviewFlag);
      savePendingReviewFlags({
        isReviewLink,
        isPreviewMode: hasPreviewFlag,
        rawParamKey: fromP ? 'p' : (fromId ? 'id' : (fromCamp ? 'campaign' : (fromEdit ? 'edit' : (hasPreviewFlag ? 'preview' : ''))))
      });
      return resolved;
    }
  } catch (e) {}
  return readPendingEditFileId();
}

function clearPendingEditFileId() {
  savePendingEditFileId('');
}

function stripOAuthParamsFromUrl() {
  try {
    const cleanParams = new URLSearchParams(location.search || '');
    let changed = false;
    ['code', 'state', 'error', 'error_description'].forEach(k => {
      if (cleanParams.has(k)) {
        cleanParams.delete(k);
        changed = true;
      }
    });
    if (!changed) return false;
    const cleanQuery = cleanParams.toString();
    const cleanUrl = location.pathname + (cleanQuery ? ('?' + cleanQuery) : '') + (location.hash || '');
    if (typeof history !== 'undefined' && history && typeof history.replaceState === 'function') {
      history.replaceState(null, '', cleanUrl);
    }
    return true;
  } catch (e) {
    return false;
  }
}

// 카카오 버튼 클릭으로 발급한 1회성 핸드셰이크(120초) + ?code= 가 모두 유효할 때만 콜백 1회 진행
let kakaoCallbackPending = (typeof location !== 'undefined') && /[?&]code=/.test(location.search || '') && hasValidKakaoOAuthPending();

function purgeStaleDraftAndSessionStorage() {
  // 주의: 영구 기기ID(gmt_device_uid), KST 일일 무료 카운터(gmt_free_daily_*), 서킷 브레이커 상태(gmt_v45_billing_state)는 절대 삭제하지 않음!
  try { localStorage.removeItem(DRAFT_STORAGE_KEY); } catch (e) {}
  try { localStorage.removeItem('gmt_last_auth_session_v46'); } catch (e) {}
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      sessionStorage.removeItem('gmt_last_auth_session_v46');
    }
  } catch (e) {}
}

function saveInterviewDraft() {
  // V4.6.1: 자동 이어하기 전면 폐지 — 진행 초안을 저장소에 영속화하지 않음
}

function loadInterviewDraft() {
  return null;
}

function clearInterviewDraft() {
  purgeStaleDraftAndSessionStorage();
  refreshAuthGateDraftUi();
}

function hasResumableDraft() {
  return false;
}

function refreshAuthGateDraftUi() {
  const resumeWrap = $('#auth-resume-wrap');
  const kakaoBtn = $('#btn-kakao-login');
  if (resumeWrap) resumeWrap.hidden = true;
  if (kakaoBtn) kakaoBtn.hidden = false;
}

function resumeInterviewDraft() {
  purgeStaleDraftAndSessionStorage();
  refreshAuthGateDraftUi();
  return false;
}

function hasInProgressWork() {
  if (ST.submitted || ST.isSubmitted) return false;
  if (ST.v90 && (ST.v90.linkSummaryPending || ST.v90.persuasionActive || ST.v90.step1ReverseMode)) return true;
  if (ST.stage === 1 && (ST.sectorId || ($('#sub-industry-input') && ($('#sub-industry-input').value || '').trim().length > 0))) return true;
  if (ST.phaseAHasSubmitted || (Number(ST.phaseATurnsUsed) || 0) > 0 || (Array.isArray(ST.phaseAHistory) && ST.phaseAHistory.length > 0) || !!ST.brainBriefing) {
    return true;
  }
  if (ST.stage === 'brain' && ST.phaseAMode && ST.phaseAMode !== 'input') {
    return true;
  }
  const brainTa = $('#brain-dump-textarea');
  if (brainTa && (brainTa.value || '').trim().length > 0) return true;
  if ((ST.brainDumpText || '').trim().length > 0) return true;
  if (ST.sectorId || ST.flowId) return true;
  if (ST.answers && Object.keys(ST.answers).some(k => String(ST.answers[k] || '').trim().length > 0)) return true;
  return false;
}

function openExitConfirmModal() {
  const modal = $('#exit-confirm-modal');
  if (!modal) {
    returnToAuthGate();
    return;
  }
  const acctInfo = $('#exit-confirm-account-info');
  if (acctInfo) {
    const nick = String((ST.user && (ST.user.kakaoNickname || ST.user.name)) || (ST.partnerInfo && (ST.partnerInfo.ownerName || ST.partnerInfo.businessName)) || '').trim();
    const ch = String((ST.user && ST.user.channelName) || (ST.partnerInfo && ST.partnerInfo.businessName) || '').trim();
    if (nick && ch && nick !== ch) {
      acctInfo.textContent = '현재 로그인: ' + nick + ' · ' + ch;
      acctInfo.hidden = false;
    } else if (nick || ch) {
      acctInfo.textContent = '현재 로그인: ' + (nick || ch);
      acctInfo.hidden = false;
    } else {
      acctInfo.textContent = '';
      acctInfo.hidden = true;
    }
  }
  modal.hidden = false;
}

function closeExitConfirmModal() {
  const modal = $('#exit-confirm-modal');
  if (modal) modal.hidden = true;
}

function handleExitButtonClick() {
  if (typeof emitEmbedBridgeEvent === 'function') {
    emitEmbedBridgeEvent('close_requested', { stage: ST.stage });
  }
  if (!ST.verified) {
    if (typeof window !== 'undefined' && typeof window.openHomeLanding === 'function') {
      window.openHomeLanding({ source: 'header_exit' });
    } else {
      returnToAuthGate();
    }
    return;
  }
  openExitConfirmModal();
}

async function switchKakaoAccountDirect(opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  closeExitConfirmModal();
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
          const timer = setTimeout(() => { if (!settled) { settled = true; resolve(); } }, 1000);
          try {
            window.Kakao.Auth.logout(() => {
              if (!settled) { settled = true; clearTimeout(timer); resolve(); }
            });
          } catch (eL) {
            if (!settled) { settled = true; clearTimeout(timer); resolve(); }
          }
        });
      }
      if (typeof window.Kakao.Auth.setAccessToken === 'function') {
        window.Kakao.Auth.setAccessToken(null);
      }
    }
  } catch (eK) {}

  const preservedEditFid = readPendingEditFileId();
  clearCachedKakaoAndLocalAuthSessions();
  if (typeof clearTabAuthSession === 'function') clearTabAuthSession();
  if (typeof purgeLegacyAndMismatchedLocalCaches === 'function') {
    purgeLegacyAndMismatchedLocalCaches({ kakaoId: '', phoneDigits: '', scope: '', storageScope: '' });
  }
  resetInMemorySessionAndDraftState();
  ST.brandName = '';
  ST.activeBlueprintDraftId = '';
  ST.activeClientDraftId = '';
  ST.syncedBlueprintDraftIds = {};
  ST.v105VisualSlots = { brand_logo: null, hero_cover: null, field_case: null, profile_photo: null };
  if (ST.hub && typeof ST.hub === 'object') {
    ST.hub.campaigns = [];
    ST.hub.total = 0;
    ST.hub.filteredTotal = 0;
    ST.hub.loadedOnce = false;
  }
  if (ST.selfEdit && typeof ST.selfEdit === 'object') {
    ST.selfEdit.fileId = '';
    ST.selfEdit.campaign = null;
    ST.selfEdit.dirty = false;
  }
  if (preservedEditFid) savePendingEditFileId(preservedEditFid);
  if (o.postLoginAction && typeof setPendingPostLoginAction === 'function') {
    setPendingPostLoginAction(o.postLoginAction);
  }
  const authorizeUrl = startKakaoOAuthRedirect({
    prompt: 'login',
    forceAccountSwitch: true,
    throughTalk: false,
    pendingEditFileId: preservedEditFid,
    dryRun: !!o.dryRun
  });
  return { switched: true, forceAccountSwitch: true, prompt: 'login', authorizeUrl };
}

function logoutToServiceIntro() {
  closeExitConfirmModal();
  clearCachedKakaoAndLocalAuthSessions();
  if (typeof clearTabAuthSession === 'function') clearTabAuthSession();
  returnToAuthGate();
  if (typeof window !== 'undefined' && typeof window.openHomeLanding === 'function') {
    window.openHomeLanding({ source: 'logout' });
  }
  return { loggedOut: true, openedLanding: true };
}

function resetInMemorySessionAndDraftState() {
  ST.verified = false;
  ST.isAdminBypass = false;
  ST.partnerToken = '';
  ST.userToken = '';
  ST.user = { kakao_user_id: '', name: '', kakaoNickname: '', role: '마스터', channelName: '', phone: '', email: '' };
  ST.partnerInfo = { businessName: '', ownerName: '', kakaoNickname: '', role: '마스터', phone: '', email: '', kakao_user_id: '', tier: '가망고객' };
  ST.stage = INTERVIEW_FEATURE_FLAGS.SHOW_INTRO_SECTION ? 'intro' : 'brain';
  ST.introSlide = 0;
  ST.introCompleted = !INTERVIEW_FEATURE_FLAGS.SHOW_INTRO_SECTION;
  ST.campaignMode = 'FULL_SET';
  ST.brainDumpText = '';
  ST.phaseADraftText = '';
  ST.rawInterviewLog = [];
  ST.brainBriefing = null;
  ST.phaseAMode = 'input';
  ST.phaseAExamplesOpen = false;
  ST.phaseAHasSubmitted = false;
  ST.phaseAConfirmed = false;
  ST.phaseATurnsUsed = 0;
  ST.phaseATurnLimit = PHASE_A_LIMIT_FREE;
  ST.phaseAHistory = [];
  ST.phaseAConcept = { refinedCategory: '', category6: '', category6Label: '', toneStyle: '', campaignConcept: '', consultingReply: '', flowPreview: '', targetAudience: '', targetPainPoint: '', coreOffer: '', conceptSummary: '', conversionGoal: '', landingStyle: '', keyPillars: [] };
  ST.landingStyle = '';
  ST.isSending = false;
  ST.lastSentText = '';
  ST.lastSentAt = 0;
  ST.phaseAChatSnapshotHtml = '';
  ST.phaseBOptions = [];
  ST.phaseBSelectedIdx = -1;
  ST.phaseBEditDrawerOpen = false;
  ST.phaseBAltOpen = false;
  ST.tabs5Drafts = (typeof createEmptyTabs5Drafts === 'function') ? createEmptyTabs5Drafts() : {};
  ST.v90 = (typeof createInitialV90State === 'function') ? createInitialV90State() : {
    linkScanRawUrl: '',
    linkScanResult: null,
    linkSummaryPending: null,
    linkSummaryGateLocked: false,
    linkSummaryEditing: false,
    linkThinFallbackActive: false,
    linkThinDetectedTitle: '',
    confirmedScanSummary: '',
    persuasionActive: false,
    persuasionTurn: 0,
    persuasionDone: false,
    coreDraft: {
      track_type: '',
      event_datetime: '',
      needs_phone_call: false,
      lead_magnet: '',
      core_offer: { name: '', price_band: '', summary: '' },
      qualifying_question: null,
      objections_top2: [],
      trust_assets: [],
      closing_trigger: { type: '', label: '', deadline_note: '' },
      alimtalk_template_mode: 'unset_draft'
    }
  };
  ST.campaignCoreContext = null;
  ST.campaignRecurrenceMode = 'evergreen';
  ST.campaignRecurrenceManual = false;
  if ($('#ib-strategy-assembly-bar')) {
    $('#ib-strategy-assembly-bar').hidden = true;
    $('#ib-strategy-assembly-bar').innerHTML = '';
  }
  if ($('#chat-stream')) $('#chat-stream').classList.remove('is-v105-focus-canvas');
  ST.followUpEnabled = true;
  ST.followUpSeries = [];
  ST.q4OpenEditIdx = -1;
  ST.scheduledEnabled = true;
  ST.scheduledSeries = [];
  ST.q5OpenEditIdx = -1;
  ST.chatInitialized = false;
  ST.prefilledQMap = { 1: false, 2: false, 3: false, 4: false, 5: false };
  ST.missingQList = [];
  ST.quickStep = 1;
  ST.quickRawText = '';
  ST.quickDeliveryType = 'DATE';
  ST.quickItems = [];
  ST.quickGuideSummary = '';
  ST.quickOpenIdx = -1;
  ST.quickEditIdx = -1;
  ST.sectorId = '';
  ST.rawSubIndustry = '';
  ST.subIndustry = '';
  ST.brandName = '';
  ST.phaseABrandPending = false;
  ST.explicitIntervalDays = 0;
  ST.extractedGoal = '';
  ST.customScenarioInput = '';
  ST.customScenarioData = null;
  ST.flowId = '';
  ST.customFlows = [];
  ST.customExamplesMap = null;
  ST.customQ1Text = '';
  ST.examplesPrefetchKey = '';
  ST.examplesPrefetchPromise = null;
  ST.submitted = false;
  ST.isSubmitting = false;
  ST.isSubmitted = false;
  ST.isSummaryLoading = false;
  ST.summaryPromise = null;
  ST.genSeq++;
  ST.qNum = 1;
  ST.answers = {};
  ST.skipFormQuestion = false;
  ST.intervalConfig = { enabled: true, preset: '', label: '', days: [], displayLabel: '', message_hint: '', autoTossed: false, sourceQ: 0 };
  ST.dateReservation = { mode: 'ONCE', slots: [], date: '', time24: '09:30', timeKo: '오전 9:30', ampm: 'AM', hour12: 9, minute: 30, displayLabel: '', message_hint: '', autoTossed: false, sourceQ: 0 };
  ST.userEditedQ = { 1: false, 2: false, 3: false, 4: false, 5: false };
  ST.openExampleIdx = -1;
  ST.currentQPack = null;
  ST.guardrail = null;
  ST.notes = [];
  ST.pinnedConsultNotes = [];
  ST.summary = null;
  ST.lastGeneratedCampaign = null;
  ST.activeClientDraftId = '';
  ST.prebuiltSubmissionSeed = null;
  ST.v105VisualSlots = { brand_logo: null, hero_cover: null, field_case: null, profile_photo: null };
  ST.summaryOpenIdx = 0;
  ST.summaryEditIdx = 0;
  ST.brandAssets = {
    logoBase64: null, logoMode: 'text_auto', logoName: '', logoDominantHex: '', logoPalette: [],
    colorThemeId: '', colorThemeLabel: '', primaryColor: '#182232', secondaryColor: '#F6F7F9',
    isCustomColor: false, photos: [null, null, null], photoSizesKB: [0, 0, 0], photoTags: ['', '', ''],
    photoMeta: [], referenceImages: [], photoMode: 'ai_auto', aiPhotoAuto: true
  };
  if ($('#chat-stream')) $('#chat-stream').innerHTML = '';
  if ($('#bottom-action-sheet')) {
    $('#bottom-action-sheet').innerHTML = '';
    $('#bottom-action-sheet').classList.add('is-sheet-hidden', 'is-sheet-collapsed');
  }
  if ($('#sub-industry-input')) $('#sub-industry-input').value = '';
  if ($('#interview-textarea')) $('#interview-textarea').value = '';
  if ($('#brand-name-input')) $('#brand-name-input').value = '';
  if ($('#auth-status-box')) {
    $('#auth-status-box').hidden = true;
    $('#auth-status-box').textContent = '';
  }
}

function returnToAuthGate() {
  cancelActiveChatSequence();
  if (typeof window !== 'undefined' && typeof window.closeHomeLanding === 'function') {
    window.closeHomeLanding({ silent: true });
  }
  if (typeof ACTIVE_AI_ABORT !== 'undefined' && ACTIVE_AI_ABORT && ACTIVE_AI_ABORT.controller) {
    try { ACTIVE_AI_ABORT.controller.abort(); } catch (e) {}
    ACTIVE_AI_ABORT.controller = null;
    ACTIVE_AI_ABORT.active = false;
  }
  closeExitConfirmModal();
  clearKakaoOAuthPending();
  setPendingPostLoginAction('');
  if (typeof clearTabAuthSession === 'function') clearTabAuthSession();
  purgeStaleDraftAndSessionStorage();
  resetInMemorySessionAndDraftState();
  hideLoadingOverlay(false);
  hideKakaoAuthOverlay();
  $('#consult-app').hidden = true;
  ST.isPhaseBridgeActive = false;
  if ($('#phase-bridge-overlay')) {
    $('#phase-bridge-overlay').hidden = true;
    $('#phase-bridge-overlay').classList.remove('is-visible', 'is-running');
  }
  if ($('#phase-bridge-logo')) $('#phase-bridge-logo').classList.remove('is-greeting');
  if ($('#mobile-shell')) $('#mobile-shell').classList.remove('is-kgm-active', 'is-phase-b');
  $('#quota-blocked-gate').hidden = true;
  if ($('#circuit-closed-gate')) $('#circuit-closed-gate').hidden = true;
  if ($('#daily-free-exhausted-gate')) $('#daily-free-exhausted-gate').hidden = true;
  if ($('#phone-required-gate')) $('#phone-required-gate').hidden = true;
  hideVipFastLaneBanner();
  const gate = $('#auth-gate');
  if (gate) {
    gate.hidden = false;
    gate.scrollTop = 0;
  }
  setKakaoLoginBtnState(false);
  refreshAuthGateDraftUi();
  syncFloatingWidgetVisibility();
  playIntroBubbleTyping();
}

function showAuthMessage(text, isErr) {
  const box = $('#auth-status-box');
  box.hidden = false;
  box.className = 'auth-msg-box ' + (isErr ? 'err' : 'info');
  box.textContent = text;
}

function showQuotaBlockedGate(quota) {
  const q = Object.assign({}, ST.quota || {}, quota || {});
  if (isUnlimitedOperatorQuota(q)) {
    return;
  }
  const tier = normalizeTier(q.tier);
  ST.quota = q;
  ST.quota.tier = tier;
  ST.quota.remaining = 0;
  ST.quota.allowed = false;

  $('#auth-gate').hidden = true;
  $('#consult-app').hidden = true;
  ST.isPhaseBridgeActive = false;
  if ($('#phase-bridge-overlay')) {
    $('#phase-bridge-overlay').hidden = true;
    $('#phase-bridge-overlay').classList.remove('is-visible', 'is-running');
  }
  if ($('#phase-bridge-logo')) $('#phase-bridge-logo').classList.remove('is-greeting');
  if ($('#mobile-shell')) $('#mobile-shell').classList.remove('is-kgm-active', 'is-phase-b');
  if ($('#circuit-closed-gate')) $('#circuit-closed-gate').hidden = true;
  if ($('#phone-required-gate')) $('#phone-required-gate').hidden = true;
  hideVipFastLaneBanner();
  $('#quota-blocked-gate').hidden = false;
  syncFloatingWidgetVisibility();

  const iconEl = $('#blocked-icon');
  const pillEl = $('#blocked-quota-pill');
  const titleEl = $('#blocked-title');
  const descEl = $('#blocked-desc');
  const planGridEl = $('#blocked-plan-grid');
  const starterCardEl = $('#blocked-plan-card-starter');
  const proCardEl = $('#blocked-plan-card-pro');
  const ctaEl = $('#btn-quota-upgrade-cta');
  const openHubBtn = $('#btn-blocked-open-hub');
  const recheckBtn = $('#btn-quota-recheck');
  const backAuthBtn = $('#btn-blocked-back-auth');

  if (iconEl) {
    iconEl.textContent = '';
    iconEl.hidden = true;
  }
  if (ctaEl) ctaEl.href = PARTNER_BOT_CONFIG.UPGRADE_INQUIRY_URL || 'https://gomawartalk.com';
  if (openHubBtn) {
    openHubBtn.textContent = '내 캠페인 함 · 무료 수정 확인하기';
    openHubBtn.hidden = false;
  }
  if (backAuthBtn) backAuthBtn.hidden = !IS_ADMIN_ENV;

  const now = new Date();
  const fallbackYm = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const currentMonth = String(q.currentMonth || fallbackYm).trim();
  const channelName = String(
    q.channelName ||
    (ST.user && ST.user.channelName) ||
    (ST.partnerInfo && ST.partnerInfo.businessName) ||
    '내'
  ).trim();

  if (tier === 'Pro') {
    const proLimit = Number(q.limit) || 10;
    if (pillEl) pillEl.textContent = 'PRO · 이번 달 ' + proLimit + ' / ' + proLimit + '회 사용';
    if (titleEl) titleEl.textContent = '이번 달 PRO 제작 한도(' + proLimit + '회)를 모두 사용하셨습니다';
    if (descEl) {
      descEl.textContent =
        '이번 달(' + currentMonth + ') [' + channelName + '] 채널 합산 제작 한도(' + proLimit + '회)를 모두 사용하셨습니다. ' +
        '다음 달 1일에 이용 횟수가 자동으로 초기화되며, 제작 중인 시안의 무료 수정(3회)은 내 캠페인 함에서 계속 이용하실 수 있습니다.';
    }
    if (planGridEl) planGridEl.hidden = true;
    if (starterCardEl) starterCardEl.hidden = true;
    if (proCardEl) proCardEl.hidden = true;
    if (ctaEl) ctaEl.textContent = '담당자에게 추가 제작 문의하기';
    if (recheckBtn) recheckBtn.hidden = true;
  } else if (tier === 'Starter') {
    const starterLimit = Number(q.limit) || 2;
    if (pillEl) pillEl.textContent = 'Starter · 이번 달 ' + starterLimit + ' / ' + starterLimit + '회 사용';
    if (titleEl) titleEl.textContent = '이번 달 Starter 제작 한도(' + starterLimit + '회)를 모두 사용하셨습니다';
    if (descEl) {
      descEl.textContent =
        '다음 달 1일에 이용 횟수가 자동으로 초기화됩니다. 매월 10회 캠페인 제작이 필요하시면 Pro 플랜 업그레이드를 문의해 주세요.';
    }
    if (planGridEl) planGridEl.hidden = false;
    if (starterCardEl) starterCardEl.hidden = true;
    if (proCardEl) proCardEl.hidden = false;
    if (ctaEl) ctaEl.textContent = 'Pro 플랜 업그레이드 문의하기';
    if (recheckBtn) recheckBtn.hidden = false;
  } else {
    const leadLimit = Number(q.limit) || 2;
    if (pillEl) pillEl.textContent = '무료 체험 · ' + leadLimit + ' / ' + leadLimit + '회 사용';
    if (titleEl) titleEl.textContent = '무료 체험 제작 한도(' + leadLimit + '회)를 모두 사용하셨습니다';
    if (descEl) {
      descEl.textContent =
        '고마워톡을 도입하시면 전담 매니저가 업종 맞춤 초기 세팅 및 채널 어드민 구축을 완료해 드립니다.';
    }
    if (planGridEl) planGridEl.hidden = false;
    if (starterCardEl) starterCardEl.hidden = false;
    if (proCardEl) proCardEl.hidden = false;
    if (ctaEl) ctaEl.textContent = '담당자에게 플랜 시작 문의하기';
    if (recheckBtn) recheckBtn.hidden = false;
  }
}

/* ═══════════════ V4.5~V5.1 서킷 브레이커 · 탭 세션 로그인 유지(sessionStorage) · 방향 잡기 전 플랜 공통 7회 ═══════════════ */
const BILLING_SIM_STORAGE_KEY = 'gmt_v45_billing_state';
const DEVICE_ID_STORAGE_KEY = 'gmt_device_uid';
const LEGACY_DEVICE_ID_STORAGE_KEY = 'gmt_v45_device_id';
const LAST_AUTH_SESSION_KEY = 'gmt_last_auth_session_v46';
const TAB_AUTH_SESSION_KEY = 'gmt_tab_auth_session_v51';
const PERSISTENT_AUTH_CACHE_KEY = 'gmt_partner_auth_cache_v67';
const FORCE_KAKAO_RESELECT_KEY = 'gmt_force_kakao_reselect_v67';
const AUTH_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const AUTH_EXPIRED_NOTICE_TEXT = '로그인 유효기간(14일)이 만료되었습니다. 카카오로 다시 로그인해 주세요.';
const PHASE_A_LIMIT_FREE = 7;
const PHASE_A_LIMIT_PAID = 7;
const DAILY_FREE_PHASE_A_LIMIT = 14;
let vipBannerTimer = null;
let vipBannerHideTimer = null;

const AUTH_REQUEST_TIMEOUT_MS = 25000;
const CAMPAIGN_SUBMIT_TIMEOUT_BASE_MS = 45000;
const CAMPAIGN_SUBMIT_TIMEOUT_MEDIA_MS = 60000;

function resolveCampaignSubmitTimeoutMs(hasVisualOrFastTrack, explicitTimeoutMs) {
  const floorMs = hasVisualOrFastTrack ? CAMPAIGN_SUBMIT_TIMEOUT_MEDIA_MS : CAMPAIGN_SUBMIT_TIMEOUT_BASE_MS;
  const reqMs = Number(explicitTimeoutMs);
  if (Number.isFinite(reqMs) && reqMs >= CAMPAIGN_SUBMIT_TIMEOUT_BASE_MS) {
    return Math.max(floorMs, Math.round(reqMs));
  }
  return floorMs;
}

function normalizeCampaignSubmitSuccessResult(res, fallbackFileId) {
  if (!res || typeof res !== 'object') return res;
  const codeTxt = String(res.code || res.errorCode || res.status || '').trim().toLowerCase();
  const msgTxt = String(res.message || res.error || '').trim().toLowerCase();
  const isDedup = !!(
    res.already_registered === true ||
    res.alreadyRegistered === true ||
    res.deduped === true ||
    res.duplicate === true ||
    res.isDuplicate === true ||
    codeTxt === 'already_registered' ||
    codeTxt === 'deduped' ||
    codeTxt === 'duplicate_draft' ||
    /already[_\s-]?registered|deduped|이미\s*접수/.test(msgTxt)
  );
  const resolvedFid = String(
    res.fileId ||
    res.existingFileId ||
    res.existing_file_id ||
    (res.data && (res.data.fileId || res.data.existingFileId)) ||
    fallbackFileId ||
    ''
  ).trim();
  if (isDedup && resolvedFid) {
    return Object.assign({}, res, { ok: true, fileId: resolvedFid, deduped: true });
  }
  if (res.ok === true && !res.fileId && resolvedFid) {
    return Object.assign({}, res, { fileId: resolvedFid });
  }
  return res;
}
const AUTH_RETRY_DELAY_MS = 700;
let inFlightVerifyAuthKey = '';
let inFlightVerifyAuthPromise = null;

function isCorruptedNicknameText(val) {
  const s = String(val === undefined || val === null ? '' : val).trim();
  if (!s) return false;
  if (s.indexOf('\uFFFD') !== -1) return true;
  const compact = s.replace(/\s+/g, '');
  return /^\?+$/.test(compact);
}

function sanitizeCorruptedNicknameText(val) {
  const s = String(val === undefined || val === null ? '' : val).trim();
  if (!s || isCorruptedNicknameText(s)) return '';
  return s;
}

function decodeUserTokenPayloadClient(tokenStr) {
  try {
    const s = String(tokenStr || '').trim();
    const dotIdx = s.indexOf('.');
    if (dotIdx <= 0) return null;
    let b64 = s.slice(0, dotIdx).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    if (typeof atob !== 'function') return null;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const jsonText = (typeof TextDecoder === 'function')
      ? new TextDecoder('utf-8').decode(bytes)
      : decodeURIComponent(escape(bin));
    return JSON.parse(jsonText);
  } catch (e) {
    return null;
  }
}

function hasCorruptedAuthNickname(authObj) {
  if (!authObj || typeof authObj !== 'object') return false;
  const cands = [
    authObj.user && authObj.user.kakaoNickname,
    authObj.user && authObj.user.kakao_nickname,
    authObj.partnerInfo && authObj.partnerInfo.kakaoNickname,
    authObj.partnerInfo && authObj.partnerInfo.kakao_nickname,
    authObj.kakaoNickname,
    authObj.kakao_nickname
  ];
  for (let i = 0; i < cands.length; i++) {
    if (isCorruptedNicknameText(cands[i])) return true;
  }
  const tok = authObj.userToken || authObj.token || '';
  if (tok) {
    const dec = decodeUserTokenPayloadClient(tok);
    if (dec && (isCorruptedNicknameText(dec.nick) || isCorruptedNicknameText(dec.name))) {
      return true;
    }
  }
  return false;
}

function purgeCorruptedLocalTokenCaches() {
  try {
    ['gmt_user_token', 'kakao_access_token', 'gmt_kakao_access_token'].forEach(k => {
      try {
        const lv = localStorage.getItem(k);
        if (lv && hasCorruptedAuthNickname({ userToken: lv })) localStorage.removeItem(k);
      } catch (e1) {}
      try {
        if (typeof sessionStorage !== 'undefined' && sessionStorage) {
          const sv = sessionStorage.getItem(k);
          if (sv && hasCorruptedAuthNickname({ userToken: sv })) sessionStorage.removeItem(k);
        }
      } catch (e2) {}
    });
  } catch (e) {}
}

function saveTabAuthSession(partnerInfo, token, isAdminBypass, quotaObj, nowMsOpt) {
  try {
    const cleanPartnerInfo = Object.assign({}, partnerInfo || ST.partnerInfo || {});
    if (cleanPartnerInfo.kakaoNickname !== undefined) {
      cleanPartnerInfo.kakaoNickname = sanitizeCorruptedNicknameText(cleanPartnerInfo.kakaoNickname);
    }
    const cleanUser = Object.assign({}, ST.user || {});
    if (cleanUser.kakaoNickname !== undefined) {
      cleanUser.kakaoNickname = sanitizeCorruptedNicknameText(cleanUser.kakaoNickname);
    }
    const ts = (typeof nowMsOpt === 'number' && Number.isFinite(nowMsOpt) && nowMsOpt > 0) ? nowMsOpt : Date.now();
    const payload = {
      verified: true,
      partnerInfo: cleanPartnerInfo,
      user: cleanUser,
      token: token || ST.partnerToken || ST.userToken || '',
      userToken: ST.userToken || token || '',
      isAdminBypass: !!isAdminBypass,
      quota: quotaObj || ST.quota,
      savedAt: ts,
      lastVerifiedAt: ts
    };
    const serialized = JSON.stringify(payload);
    let wrote = false;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        sessionStorage.setItem(TAB_AUTH_SESSION_KEY, serialized);
        wrote = true;
      }
    } catch (e1) {}
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        localStorage.setItem(PERSISTENT_AUTH_CACHE_KEY, serialized);
        wrote = true;
      }
    } catch (e2) {}
    return wrote;
  } catch (e) {
    return false;
  }
}

function loadTabAuthSession(nowMsOpt) {
  try {
    purgeCorruptedLocalTokenCaches();
    const nowMs = (typeof nowMsOpt === 'number' && Number.isFinite(nowMsOpt) && nowMsOpt > 0) ? nowMsOpt : Date.now();
    let raw = '';
    let source = '';
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        raw = sessionStorage.getItem(TAB_AUTH_SESSION_KEY) || '';
        if (raw) source = 'session';
      }
    } catch (e1) {}
    if (!raw) {
      try {
        if (typeof localStorage !== 'undefined' && localStorage) {
          raw = localStorage.getItem(PERSISTENT_AUTH_CACHE_KEY) || localStorage.getItem(TAB_AUTH_SESSION_KEY) || '';
          if (raw) source = 'local';
        }
      } catch (e2) {}
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.verified !== true) return null;
    // [V6.1.1] 캐시된 닉네임이나 토큰 페이로드가 "???" 오염값이면 캐시 즉시 무효화 -> 서버 재검증 유도
    if (hasCorruptedAuthNickname(parsed)) {
      clearTabAuthSession();
      return null;
    }
    // [V6.7] 14일 유효기간(TTL) 검사 및 레거시 캐시(타임스탬프 누락) 안전 마이그레이션
    const refTs = Number(parsed.lastVerifiedAt || parsed.savedAt || 0);
    if (!refTs || !Number.isFinite(refTs) || refTs <= 0) {
      parsed.savedAt = nowMs;
      parsed.lastVerifiedAt = nowMs;
      const migrated = JSON.stringify(parsed);
      try { if (typeof sessionStorage !== 'undefined' && sessionStorage) sessionStorage.setItem(TAB_AUTH_SESSION_KEY, migrated); } catch (e3) {}
      try { if (typeof localStorage !== 'undefined' && localStorage) localStorage.setItem(PERSISTENT_AUTH_CACHE_KEY, migrated); } catch (e4) {}
      return parsed;
    }
    if ((nowMs - refTs) > AUTH_CACHE_TTL_MS) {
      clearTabAuthSession();
      ST.lastAuthExpiredNotice = AUTH_EXPIRED_NOTICE_TEXT;
      return null;
    }
    if (source === 'local') {
      try { if (typeof sessionStorage !== 'undefined' && sessionStorage) sessionStorage.setItem(TAB_AUTH_SESSION_KEY, JSON.stringify(parsed)); } catch (e5) {}
    }
    return parsed;
  } catch (e) {
    return null;
  }
}

function clearTabAuthSession() {
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      sessionStorage.removeItem(TAB_AUTH_SESSION_KEY);
    }
  } catch (e) {}
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      localStorage.removeItem(PERSISTENT_AUTH_CACHE_KEY);
      localStorage.removeItem(TAB_AUTH_SESSION_KEY);
    }
  } catch (e2) {}
}

function getTodayKstParts() {
  // KST(UTC+9) 자정 기준 일일 리셋
  const kstMs = Date.now() + 9 * 3600000;
  const d = new Date(kstMs);
  const p2 = n => String(n).padStart(2, '0');
  return {
    yyyy: String(d.getUTCFullYear()),
    mm: p2(d.getUTCMonth() + 1),
    dd: p2(d.getUTCDate())
  };
}

function getTodayLocalDateKey() {
  const k = getTodayKstParts();
  return k.yyyy + '-' + k.mm + '-' + k.dd;
}

function getTodayKstCompactKey() {
  const k = getTodayKstParts();
  return k.yyyy + k.mm + k.dd;
}

function simpleIdentityHash(str) {
  const s = String(str || '').trim().toLowerCase();
  if (!s) return '';
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return 'H' + h.toString(36);
}

function getNormalizedUserDailyKey(userObj, partnerObj) {
  const u = userObj || (ST && ST.user) || {};
  const p = partnerObj || (ST && ST.partnerInfo) || {};
  const kid = String(u.kakao_user_id || p.kakao_user_id || '').trim();
  if (kid && kid !== 'ADMIN_LOCAL_TEST') return 'K:' + kid;
  const rawPh = u.phone || p.phone || '';
  const ph = (typeof normalizeKakaoPhone === 'function') ? normalizeKakaoPhone(rawPh) : String(rawPh).replace(/\D/g, '');
  if (ph && ph !== '01000000000') return 'P:' + simpleIdentityHash(ph);
  const em = String(u.email || p.email || '').trim().toLowerCase();
  if (em && em.indexOf('@') !== -1) return 'E:' + simpleIdentityHash(em);
  return 'D:' + getDeviceId();
}

function saveLastAuthSession(userObj, quotaObj, userToken) {
  // V4.6.1: 새로고침·재접속 시 이전 로그인 세션 자동 복원 전면 폐지 (세션 영속화 안 함)
}

function loadLastAuthSession() {
  return null;
}

function getDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_ID_STORAGE_KEY) || localStorage.getItem(LEGACY_DEVICE_ID_STORAGE_KEY);
    if (!id) {
      id = 'DEV_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
    }
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
    localStorage.setItem(LEGACY_DEVICE_ID_STORAGE_KEY, id);
    return id;
  } catch (e) {
    return 'DEV_FALLBACK';
  }
}

function readDailyFreeStore() {
  const compactKey = 'gmt_free_daily_' + getTodayKstCompactKey();
  const legacyKey = 'gmt_v45_daily_free_turns_' + getTodayLocalDateKey();
  let store = { total: 0, byUser: {} };
  try {
    const raw = localStorage.getItem(compactKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'number' && isFinite(parsed)) {
        store.total = Math.max(0, parsed);
      } else if (parsed && typeof parsed === 'object') {
        store.total = Math.max(0, Number(parsed.total) || 0);
        store.byUser = (parsed.byUser && typeof parsed.byUser === 'object') ? parsed.byUser : {};
      }
    }
  } catch (e) {
    const n = parseInt(localStorage.getItem(compactKey) || '0', 10);
    if (!isNaN(n) && n > 0) store.total = n;
  }
  try {
    const legacyN = parseInt(localStorage.getItem(legacyKey) || '0', 10);
    if (!isNaN(legacyN) && legacyN > store.total) {
      store.total = legacyN;
    }
  } catch (e) {}
  return { compactKey, legacyKey, store };
}

function getDailyFreePhaseACount(explicitUserKey) {
  try {
    const { store } = readDailyFreeStore();
    const uKey = explicitUserKey || getNormalizedUserDailyKey();
    const devKey = 'D:' + getDeviceId();
    const byU = Number(store.byUser[uKey]) || 0;
    const byD = Number(store.byUser[devKey]) || 0;
    return Math.max(0, store.total, byU, byD);
  } catch (e) {
    return 0;
  }
}

function syncDailyFreePhaseACount(minUsed, explicitUserKey) {
  try {
    const target = Math.max(0, Number(minUsed) || 0);
    const { compactKey, legacyKey, store } = readDailyFreeStore();
    const uKey = explicitUserKey || getNormalizedUserDailyKey();
    const devKey = 'D:' + getDeviceId();
    const nextVal = Math.max(target, store.total, Number(store.byUser[uKey]) || 0, Number(store.byUser[devKey]) || 0);
    store.total = nextVal;
    store.byUser[uKey] = nextVal;
    store.byUser[devKey] = nextVal;
    localStorage.setItem(compactKey, JSON.stringify(store));
    localStorage.setItem(legacyKey, String(nextVal));
    return nextVal;
  } catch (e) {
    return 0;
  }
}

function incrementDailyFreePhaseACount(delta, explicitUserKey) {
  const next = getDailyFreePhaseACount(explicitUserKey) + (Number(delta) || 1);
  return syncDailyFreePhaseACount(next, explicitUserKey);
}

function showDailyFreeExhaustedGate() {
  cancelActiveChatSequence();
  hideLoadingOverlay(false);
  hideKakaoAuthOverlay();
  hideVipFastLaneBanner();
  ST.verified = false;
  ST.isPhaseBridgeActive = false;
  if ($('#phase-bridge-overlay')) {
    $('#phase-bridge-overlay').hidden = true;
    $('#phase-bridge-overlay').classList.remove('is-visible', 'is-running');
  }
  if ($('#mobile-shell')) $('#mobile-shell').classList.remove('is-kgm-active', 'is-phase-b');
  if ($('#auth-gate')) $('#auth-gate').hidden = true;
  if ($('#consult-app')) $('#consult-app').hidden = true;
  if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
  if ($('#circuit-closed-gate')) $('#circuit-closed-gate').hidden = true;
  if ($('#phone-required-gate')) $('#phone-required-gate').hidden = true;
  if ($('#daily-free-exhausted-gate')) $('#daily-free-exhausted-gate').hidden = false;
  syncFloatingWidgetVisibility();
}

function clearCachedKakaoAndLocalAuthSessions() {
  // V6.0.1: 전화번호 미등록 계정 차단 시 브라우저 캐시 카카오 액세스 토큰 및 로컬 인증 세션 즉시 초기화 (단, ?edit=<fileId>는 보존!)
  try {
    if (typeof window !== 'undefined' && window.Kakao && window.Kakao.Auth && typeof window.Kakao.Auth.setAccessToken === 'function') {
      window.Kakao.Auth.setAccessToken(null);
    }
  } catch (e) {}
  try {
    ['kakao_access_token', 'gmt_kakao_access_token', 'gmt_user_token'].forEach(k => {
      try { localStorage.removeItem(k); } catch (e1) {}
      try { if (typeof sessionStorage !== 'undefined' && sessionStorage) sessionStorage.removeItem(k); } catch (e2) {}
    });
  } catch (e) {}
  clearKakaoOAuthPending();
  if (typeof clearTabAuthSession === 'function') clearTabAuthSession();
  purgeStaleDraftAndSessionStorage();
  resetInMemorySessionAndDraftState();
  stripOAuthParamsFromUrl();
}

function showPhoneRequiredBlockedGate(res) {
  cancelActiveChatSequence();
  clearCachedKakaoAndLocalAuthSessions();
  hideLoadingOverlay(false);
  hideKakaoAuthOverlay();
  hideVipFastLaneBanner();
  setKakaoLoginBtnState(false);
  ST.verified = false;
  ST.isPhaseBridgeActive = false;
  if ($('#phase-bridge-overlay')) {
    $('#phase-bridge-overlay').hidden = true;
    $('#phase-bridge-overlay').classList.remove('is-visible', 'is-running');
  }
  if ($('#phase-bridge-logo')) $('#phase-bridge-logo').classList.remove('is-greeting');
  if ($('#mobile-shell')) $('#mobile-shell').classList.remove('is-kgm-active', 'is-phase-b');
  if ($('#auth-gate')) $('#auth-gate').hidden = true;
  if ($('#consult-app')) $('#consult-app').hidden = true;
  if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
  if ($('#circuit-closed-gate')) $('#circuit-closed-gate').hidden = true;
  if ($('#daily-free-exhausted-gate')) $('#daily-free-exhausted-gate').hidden = true;
  if ($('#phone-required-gate')) $('#phone-required-gate').hidden = false;
  syncFloatingWidgetVisibility();
  return true;
}

async function checkDailyFreeRefreshGuardOnLoad() {
  if (kakaoCallbackPending) return { action: 'kakao_callback' };
  // V5.1-Step1: 현재 브라우저 탭 세션(sessionStorage)에 인증 상태가 살아 있으면 뒤로가기/새로고침 시 #auth-gate로 추방하지 않고 로그인 유지!
  // (새 탭 첫 진입이나 명시적 로그아웃 returnToAuthGate 시에만 #auth-gate 노출)
  purgeStaleDraftAndSessionStorage();
  // [V6.1.1] 캐시된 인증 정보/토큰 페이로드에 "???" 오염 닉네임이 감지되면 캐시 무효화 후 서버 재검증 시도
  let corruptedTabToken = '';
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      const rawTab = sessionStorage.getItem(TAB_AUTH_SESSION_KEY);
      if (rawTab) {
        const peekParsed = JSON.parse(rawTab);
        if (peekParsed && peekParsed.verified === true && hasCorruptedAuthNickname(peekParsed)) {
          corruptedTabToken = String(peekParsed.userToken || peekParsed.token || '').trim();
          clearTabAuthSession();
          purgeCorruptedLocalTokenCaches();
        }
      }
    }
  } catch (ePeek) {}
  if (corruptedTabToken && corruptedTabToken !== 'TAB_SESSION_RESTORED' && corruptedTabToken !== 'VERIFIED_KAKAO_SYNC' && getProxyUrl()) {
    const reverified = await verifyUserAndQuotaWithBackend({ userToken: corruptedTabToken });
    if (reverified) {
      return { action: 'corrupted_cache_reverified', dailyFreeUsed: getDailyFreePhaseACount() };
    }
  }
  const tabAuth = loadTabAuthSession();
  if (!ST.verified && tabAuth && tabAuth.verified) {
    if (tabAuth.user) ST.user = Object.assign({}, ST.user, tabAuth.user);
    if (tabAuth.userToken) ST.userToken = tabAuth.userToken;
    await unlockPartnerApp(tabAuth.partnerInfo || {}, tabAuth.token || 'TAB_SESSION_RESTORED', !!tabAuth.isAdminBypass, tabAuth.quota);
    return { action: 'tab_session_restored', dailyFreeUsed: getDailyFreePhaseACount() };
  }
  if (!ST.verified) {
    if ($('#consult-app')) $('#consult-app').hidden = true;
    if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
    if ($('#circuit-closed-gate')) $('#circuit-closed-gate').hidden = true;
    if ($('#daily-free-exhausted-gate')) $('#daily-free-exhausted-gate').hidden = true;
    if ($('#phone-required-gate')) $('#phone-required-gate').hidden = true;
    if ($('#auth-gate')) $('#auth-gate').hidden = false;
    refreshAuthGateDraftUi();
    syncFloatingWidgetVisibility();
    if (ST.lastAuthExpiredNotice) {
      const notice = ST.lastAuthExpiredNotice;
      ST.lastAuthExpiredNotice = '';
      showAuthMessage(notice, false);
      return { action: 'auth_expired_relogin', dailyFreeUsed: getDailyFreePhaseACount(), notice: notice };
    }
  }
  return { action: 'auth_gate_fresh', dailyFreeUsed: getDailyFreePhaseACount() };
}

function handlePageshowRestore(event) {
  if (!event || !event.persisted) return false;
  // V5.1-Step1: 탭 세션(sessionStorage)에 인증이 살아 있으면 bfcache 뒤로가기 시 로그인 게이트로 쫓아내지 않고 세션 유지!
  const hasActiveCallback = (typeof location !== 'undefined') && /[?&]code=/.test(location.search || '') && hasValidKakaoOAuthPending();
  if (hasActiveCallback) return false;
  if (ST.verified || loadTabAuthSession()) {
    return false;
  }
  returnToAuthGate();
  return true;
}

function getPhaseATurnState() {
  const paid = isPaidTier(ST.quota && ST.quota.tier);
  // ★ V5.1-Step1: 모든 플랜 공통으로 1회 캠페인 기획 안에서 '방향 잡기' 대화 최대 7회(잔여 7회) 보장!
  const limit = paid ? PHASE_A_LIMIT_PAID : PHASE_A_LIMIT_FREE;
  const used = Math.max(0, Number(ST.phaseATurnsUsed) || 0);
  const campaignRemaining = Math.max(0, limit - used);
  const dailyUsed = paid ? 0 : getDailyFreePhaseACount();
  const dailyRemaining = paid ? 999 : Math.max(0, DAILY_FREE_PHASE_A_LIMIT - dailyUsed);
  const remaining = campaignRemaining;
  ST.phaseATurnLimit = limit;
  return {
    isPaid: paid,
    limit: limit,
    used: used,
    campaignRemaining: campaignRemaining,
    dailyUsed: dailyUsed,
    dailyLimit: DAILY_FREE_PHASE_A_LIMIT,
    dailyRemaining: dailyRemaining,
    remaining: remaining,
    locked: remaining <= 0
  };
}

function getPhaseAConfirmPlaceholder(turnStateOpt) {
  const ts = turnStateOpt || getPhaseATurnState();
  if (ts.locked) {
    return '방향 잡기 대화를 마쳤어요. 위 버튼으로 진행해 주세요';
  }
  return '보완 내용을 적어주세요 (엔터=줄바꿈)';
}

function readEffectiveCircuitBreaker(serverCb) {
  if (serverCb && typeof serverCb.tripped === 'boolean') {
    ST.circuitBreaker = Object.assign({}, serverCb);
    return ST.circuitBreaker;
  }
  if (typeof window !== 'undefined' && window.__GMT_CIRCUIT_BREAKER_STATE && typeof window.__GMT_CIRCUIT_BREAKER_STATE.tripped === 'boolean') {
    ST.circuitBreaker = Object.assign({}, window.__GMT_CIRCUIT_BREAKER_STATE);
    return ST.circuitBreaker;
  }
  try {
    const raw = localStorage.getItem(BILLING_SIM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const cfg = (parsed && parsed.config) || {};
      const td = (parsed && parsed.today) || {};
      const limitKrw = (Number(cfg.dailyFreeLimitKrw) > 0) ? Number(cfg.dailyFreeLimitKrw) : 3000;
      const hasOverride = (cfg.overrideFreeSpendKrw !== null && cfg.overrideFreeSpendKrw !== undefined && String(cfg.overrideFreeSpendKrw).trim() !== '' && !isNaN(Number(cfg.overrideFreeSpendKrw)));
      const actualFreeKrw = Number(td.freeCostKrw) || 0;
      const effectiveFreeKrw = hasOverride ? Math.max(0, Number(cfg.overrideFreeSpendKrw)) : actualFreeKrw;
      const cb = {
        tripped: effectiveFreeKrw >= limitKrw,
        warning: effectiveFreeKrw < limitKrw && (effectiveFreeKrw / limitKrw) >= 0.8,
        isTestOverride: hasOverride,
        overrideFreeSpendKrw: hasOverride ? Number(cfg.overrideFreeSpendKrw) : null,
        actualFreeSpendKrw: actualFreeKrw,
        effectiveFreeSpendKrw: effectiveFreeKrw,
        dailyFreeLimitKrw: limitKrw,
        blockedFreeVisitorsToday: Number(td.blockedFreeVisitorsToday) || 0
      };
      ST.circuitBreaker = cb;
      return cb;
    }
  } catch (e) {}
  ST.circuitBreaker = { tripped: false, warning: false, isTestOverride: false, effectiveFreeSpendKrw: 0, dailyFreeLimitKrw: 3000 };
  return ST.circuitBreaker;
}

function recordBlockedFreeVisitorLocal() {
  try {
    const raw = localStorage.getItem(BILLING_SIM_STORAGE_KEY);
    const st = raw ? JSON.parse(raw) : { config: { dailyFreeLimitKrw: 3000, usdToKrw: 1450, overrideFreeSpendKrw: null, prepaidCreditKrw: 0 }, today: {}, month: {} };
    if (!st.today) st.today = {};
    if (!st.month) st.month = {};
    st.today.date = st.today.date || getTodayLocalDateKey();
    st.today.blockedFreeVisitorsToday = (Number(st.today.blockedFreeVisitorsToday) || 0) + 1;
    st.month.blockedFreeVisitorsMonth = (Number(st.month.blockedFreeVisitorsMonth) || 0) + 1;
    localStorage.setItem(BILLING_SIM_STORAGE_KEY, JSON.stringify(st));
  } catch (e) {}
}

function hideVipFastLaneBanner() {
  if (vipBannerTimer) { clearTimeout(vipBannerTimer); vipBannerTimer = null; }
  if (vipBannerHideTimer) { clearTimeout(vipBannerHideTimer); vipBannerHideTimer = null; }
  const el = $('#vip-fastlane-banner');
  if (el) {
    el.classList.remove('is-visible');
    el.hidden = true;
  }
}

function showVipFastLaneBanner(durationMs) {
  const el = $('#vip-fastlane-banner');
  if (!el) return;
  hideVipFastLaneBanner();
  const ms = Number(durationMs) || (typeof window !== 'undefined' && Number(window.__GMT_VIP_BANNER_MS)) || 2500;
  el.hidden = false;
  try { void el.offsetHeight; } catch (e) {}
  el.classList.add('is-visible');
  vipBannerTimer = setTimeout(() => {
    el.classList.remove('is-visible');
    vipBannerTimer = null;
    vipBannerHideTimer = setTimeout(() => {
      el.hidden = true;
      vipBannerHideTimer = null;
    }, 300);
  }, ms);
}

function showCircuitClosedGate(cbInfo, opts) {
  opts = opts || {};
  cancelActiveChatSequence();
  hideLoadingOverlay(false);
  hideKakaoAuthOverlay();
  hideVipFastLaneBanner();
  if (cbInfo) ST.circuitBreaker = Object.assign({}, ST.circuitBreaker, cbInfo);
  ST.verified = false;
  ST.isPhaseBridgeActive = false;
  if ($('#phase-bridge-overlay')) {
    $('#phase-bridge-overlay').hidden = true;
    $('#phase-bridge-overlay').classList.remove('is-visible', 'is-running');
  }
  if ($('#mobile-shell')) $('#mobile-shell').classList.remove('is-kgm-active', 'is-phase-b');
  if ($('#auth-gate')) $('#auth-gate').hidden = true;
  if ($('#consult-app')) $('#consult-app').hidden = true;
  if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
  if ($('#phone-required-gate')) $('#phone-required-gate').hidden = true;
  if ($('#circuit-closed-gate')) $('#circuit-closed-gate').hidden = false;
  syncFloatingWidgetVisibility();

  recordBlockedFreeVisitorLocal();
  if (!opts.alreadyCountedOnServer) {
    const proxyUrl = getProxyUrl();
    const isBlockedTest = Engine && typeof Engine.isLiveAiBlockedForTest === 'function' && Engine.isLiveAiBlockedForTest();
    if (proxyUrl && !isBlockedTest && Toss && typeof Toss.logBlockedFreeVisitor === 'function') {
      Toss.logBlockedFreeVisitor(proxyUrl, { deviceId: getDeviceId() }).catch(() => {});
    }
  }
}

function createAuthTimeoutController(timeoutMs) {
  const ms = Number(timeoutMs) || AUTH_REQUEST_TIMEOUT_MS;
  const controller = (typeof AbortController === 'function') ? new AbortController() : null;
  let timedOut = false;
  let timer = null;
  if (controller) {
    timer = setTimeout(function () {
      timedOut = true;
      try {
        controller.abort(new Error('AUTH_TIMEOUT'));
      } catch (e) {
        try { controller.abort(); } catch (e2) {}
      }
    }, ms);
  }
  return {
    controller: controller,
    signal: controller ? controller.signal : undefined,
    isTimedOut: function () { return timedOut; },
    cleanup: function () {
      if (timer) { clearTimeout(timer); timer = null; }
    }
  };
}

function isRetryableAuthNetworkError(err) {
  if (!err) return false;
  const name = String(err.name || '');
  const code = String(err.code || '');
  const msg = String(err.message || err || '');
  if (name === 'AbortError') return true;
  if (code === 'AUTH_TIMEOUT') return true;
  if (/signal is aborted|aborted|AUTH_TIMEOUT|timeout|timed out|Failed to fetch|NetworkError|Load failed/i.test(msg)) {
    return true;
  }
  return false;
}

function buildVerifyAuthInFlightKey(authPayload) {
  const p = authPayload || {};
  if (p.code) return 'code:' + String(p.code).trim();
  if (p.accessToken) return 'access:' + String(p.accessToken).trim().slice(0, 32);
  if (p.userToken) return 'utok:' + String(p.userToken).trim().slice(0, 48);
  return 'default:' + getDeviceId();
}

async function verifyUserAndQuotaWithBackend(authPayload) {
  const proxyUrl = getProxyUrl();
  if (!proxyUrl) {
    showAuthMessage('인증 서버 주소(BACKEND_PROXY_URL)가 아직 설정되지 않았습니다. 관리자에게 문의해 주세요.', true);
    return false;
  }

  // [V6.1.1] 모바일 OAuth 복귀 시 동일 인증 요청 중복 실행 방지 (in-flight Promise 공유)
  const reqKey = buildVerifyAuthInFlightKey(authPayload);
  if (inFlightVerifyAuthPromise && (!inFlightVerifyAuthKey || inFlightVerifyAuthKey === reqKey)) {
    return inFlightVerifyAuthPromise;
  }

  const runAuthFlow = (async function () {
    setKakaoLoginBtnState(true);
    if ($('#auth-status-box')) $('#auth-status-box').hidden = true;
    // ★ V3.4 카카오 로그인 복귀 시 2단 퍼센트/연필 팝업 폐지 ➔ 차분한 단일 심플 연결 화면만 표시!
    showKakaoAuthOverlay('카카오 계정을 연결하고 있어요');

    const reqBody = Object.assign({ deviceId: getDeviceId() }, authPayload || {});
    const retryDelayMs = (typeof window !== 'undefined' && typeof window.__GMT_AUTH_RETRY_DELAY_MS__ === 'number' && window.__GMT_AUTH_RETRY_DELAY_MS__ >= 0)
      ? window.__GMT_AUTH_RETRY_DELAY_MS__
      : AUTH_RETRY_DELAY_MS;

    let res = null;
    try {
      for (let attempt = 0; attempt <= 1; attempt++) {
        const authCtrl = createAuthTimeoutController(AUTH_REQUEST_TIMEOUT_MS);
        try {
          res = await Toss.verifyUserAndQuota(proxyUrl, reqBody, {
            timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
            signal: authCtrl.signal
          });
          authCtrl.cleanup();
          break;
        } catch (attemptErr) {
          authCtrl.cleanup();
          const effectiveErr = authCtrl.isTimedOut()
            ? Object.assign(new Error('AUTH_TIMEOUT'), { name: 'AbortError', code: 'AUTH_TIMEOUT' })
            : attemptErr;
          if (attempt === 0 && isRetryableAuthNetworkError(effectiveErr)) {
            showKakaoAuthOverlay('인증 확인을 마무리하고 있습니다. 잠시만 기다려 주세요...');
            await new Promise(function (resolve) { setTimeout(resolve, retryDelayMs); });
            continue;
          }
          throw effectiveErr;
        }
      }

      if (res && res.code === 'PHONE_NUMBER_REQUIRED') {
        showPhoneRequiredBlockedGate(res);
        return false;
      }
      if (!res || !res.ok || !res.verified) {
        hideKakaoAuthOverlay();
        setKakaoLoginBtnState(false);
        showAuthMessage((res && (res.error || res.message)) || '카카오싱크 인증에 실패했습니다. 다시 시도해 주세요.', true);
        return false;
      }

      const userObj = res.user || {};
      const quotaObj = res.quota || {
        tier: '가망고객',
        quotaType: 'TOTAL',
        limit: 2,
        used: 0,
        remaining: 2,
        allowed: true
      };

      ST.userToken = res.userToken || '';
      const resolvedRole = String(userObj.role || quotaObj.role || '마스터').trim() || '마스터';
      const resolvedChannel = String(userObj.channelName || quotaObj.channelName || userObj.businessName || '').trim();
      const resolvedNickname = sanitizeCorruptedNicknameText(userObj.kakaoNickname || userObj.kakao_nickname || '');
      ST.user = {
        kakao_user_id: String(userObj.kakao_user_id || ''),
        name: sanitizeCorruptedNicknameText(userObj.name || '') || '파트너님',
        kakaoNickname: resolvedNickname,
        role: resolvedRole,
        channelName: resolvedChannel,
        phone: normalizeKakaoPhone(userObj.phone || ''),
        email: String(userObj.email || '')
      };
      ST.quota = Object.assign({}, ST.quota, quotaObj, {
        tier: normalizeTier(quotaObj.tier),
        role: resolvedRole,
        channelName: resolvedChannel
      });
      saveLastAuthSession(ST.user, ST.quota, ST.userToken);

      // V4.5 일 3,000원 무료 서킷 브레이커 분기 (카카오 로그인 직후 등급 기준 자동 판별)
      const cbState = readEffectiveCircuitBreaker(res.circuitBreaker);
      const isPaidUser = isPaidTier(ST.quota.tier);
      if ((res.circuitBlocked === true || (cbState && cbState.tripped && !isPaidUser)) && !res.isAdminBypass) {
        showCircuitClosedGate(cbState, { alreadyCountedOnServer: !!res.circuitBlocked });
        setKakaoLoginBtnState(false);
        return false;
      }

      // V4.6.1 무료 회원 일일 6회 소진 이중 잠금 (서버 verifyUserAndQuota + checkQuota 폴백 + 로컬 KST 카운터 동기화)
      if (!isPaidUser && !res.isAdminBypass) {
        const uKey = getNormalizedUserDailyKey(ST.user, null);
        let effectiveDailyUsed = getDailyFreePhaseACount(uKey);
        let serverLimitReached = res.dailyFreeLimitReached === true;
        if (res.dailyFreeChat && typeof res.dailyFreeChat.used === 'number') {
          effectiveDailyUsed = syncDailyFreePhaseACount(res.dailyFreeChat.used, uKey);
        } else {
          const isBlockedTest = Engine && typeof Engine.isLiveAiBlockedForTest === 'function' && Engine.isLiveAiBlockedForTest();
          if (proxyUrl && !isBlockedTest && Toss && typeof Toss.checkQuota === 'function') {
            try {
              const qRes = await Toss.checkQuota(proxyUrl, {
                kakao_user_id: ST.user.kakao_user_id || '',
                userToken: ST.userToken || '',
                deviceId: getDeviceId()
              });
              if (qRes && qRes.ok) {
                if (qRes.dailyFreeChat && typeof qRes.dailyFreeChat.used === 'number') {
                  effectiveDailyUsed = syncDailyFreePhaseACount(qRes.dailyFreeChat.used, uKey);
                }
                if (qRes.dailyFreeLimitReached === true) serverLimitReached = true;
              }
            } catch (e) {}
          }
        }
        if (serverLimitReached || effectiveDailyUsed >= DAILY_FREE_PHASE_A_LIMIT) {
          syncDailyFreePhaseACount(Math.max(DAILY_FREE_PHASE_A_LIMIT, effectiveDailyUsed), uKey);
          showDailyFreeExhaustedGate();
          setKakaoLoginBtnState(false);
          return false;
        }
      }

      // 서버 응답 기준 잔여 횟수 0회(한도 초과) 시 Step 1 진입 즉시 차단!
      // 단, ?edit=<fileId> 직행 수정 진입은 세팅 완료 전 / 7일 이내 무료 수정 가능성이 있으므로 에디터 진입을 허용하고 제출 시점에 판정
      const pendingEditForAuth = readPendingEditFileId();
      const isOpUnlimitedAuth = (typeof isUnlimitedOperatorQuota === 'function')
        ? isUnlimitedOperatorQuota(quotaObj)
        : !!(quotaObj && (quotaObj.isUnlimited === true || quotaObj.isOperator === true));
      if (!pendingEditForAuth && !isOpUnlimitedAuth && (res.allowed === false || quotaObj.allowed === false || Number(quotaObj.remaining) <= 0)) {
        showQuotaBlockedGate(ST.quota);
        hideKakaoAuthOverlay();
        setKakaoLoginBtnState(false);
        return false;
      }

      const rawBizName = String(userObj.channelName || userObj.businessName || '').trim();
      const partnerInfo = {
        businessName: (rawBizName && !/(?:\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8|\uD30C\uD2B8\uB108\uB2D8)\s*$/.test(rawBizName)) ? rawBizName : '',
        ownerName: ST.user.name || '',
        kakaoNickname: ST.user.kakaoNickname || '',
        role: ST.user.role || '마스터',
        phone: ST.user.phone,
        email: ST.user.email,
        kakao_user_id: ST.user.kakao_user_id,
        tier: ST.quota.tier
      };

      await unlockPartnerApp(partnerInfo, ST.userToken || 'VERIFIED_KAKAO_SYNC', !!res.isAdminBypass, ST.quota);
      if ((res.vipFastLane === true || (cbState && cbState.tripped)) && isPaidUser) {
        showVipFastLaneBanner(2500);
      }
      hideKakaoAuthOverlay();
      setKakaoLoginBtnState(false);
      return true;
    } catch (err) {
      hideKakaoAuthOverlay();
      setKakaoLoginBtnState(false);
      if (isRetryableAuthNetworkError(err)) {
        showAuthMessage('서버 응답이 지연되고 있습니다. 아래 카카오 시작하기 버튼을 한 번 더 눌러 주세요.', true);
      } else {
        showAuthMessage('카카오싱크 인증 확인 중 오류가 발생했습니다. (' + (err && err.message ? err.message : '알 수 없는 오류') + ')', true);
      }
      return false;
    }
  })();

  inFlightVerifyAuthKey = reqKey;
  inFlightVerifyAuthPromise = runAuthFlow;
  try {
    return await runAuthFlow;
  } finally {
    if (inFlightVerifyAuthPromise === runAuthFlow) {
      inFlightVerifyAuthPromise = null;
      inFlightVerifyAuthKey = '';
    }
  }
}

// V2.2 하위 호환 래퍼 (window.BOT.verifyPartnerWithBackend 호출 대비)
async function verifyPartnerWithBackend(kakaoProfile) {
  const p = kakaoProfile || {};
  if (p.code || p.accessToken || p.userToken) {
    return verifyUserAndQuotaWithBackend(p);
  }
  const proxyUrl = getProxyUrl();
  if (!proxyUrl) {
    showAuthMessage('인증 서버 주소(BACKEND_PROXY_URL)가 설정되지 않았습니다.', true);
    return false;
  }
  showKakaoAuthOverlay('카카오 계정을 연결하고 있어요');
  try {
    const res = await Toss.verifyPartner(proxyUrl, {
      phone: normalizeKakaoPhone(p.phone || ''),
      email: String(p.email || '').trim(),
      nickname: String(p.nickname || '').trim()
    });
    if (res && res.verified && res.partnerInfo) {
      unlockPartnerApp(res.partnerInfo, res.partnerToken || 'VERIFIED_PARTNER', false, {
        tier: 'Starter', quotaType: 'MONTHLY', limit: 2, used: 0, remaining: 2, allowed: true
      });
      hideKakaoAuthOverlay();
      return true;
    }
    hideKakaoAuthOverlay();
    showAuthMessage((res && res.message) || '카카오로 다시 로그인해 주세요.', true);
    return false;
  } catch (err) {
    hideKakaoAuthOverlay();
    showAuthMessage('인증 확인 중 오류가 발생했습니다. (' + err.message + ')', true);
    return false;
  }
}

function getKakaoRedirectUri() {
  return location.origin + location.pathname;
}

function buildKakaoAuthorizeUrl(opts) {
  const o = opts || {};
  const restApiKey = (PARTNER_BOT_CONFIG.KAKAO_REST_API_KEY || '').trim();
  // 표준 REST OAuth 2.0 인가 리다이렉트 (Backend_Proxy.gs 토큰 교환용 전용 REST API 키와 100% 통일)
  const KAKAO_ACTIVE_SCOPES = 'profile_nickname,profile_image,name,phone_number,plusfriends';
  const redirectUri = o.redirectUri || getKakaoRedirectUri();
  const pendingEditFid = (o.pendingEditFileId !== undefined)
    ? String(o.pendingEditFileId || '').trim()
    : capturePendingEditParamOnLoad();
  let authorizeUrl =
    'https://kauth.kakao.com/oauth/authorize' +
    '?client_id=' + encodeURIComponent(restApiKey) +
    '&redirect_uri=' + encodeURIComponent(redirectUri) +
    '&response_type=code' +
    '&scope=' + encodeURIComponent(KAKAO_ACTIVE_SCOPES);
  if (o.forceAccountSwitch || o.prompt === 'login') {
    authorizeUrl += '&prompt=login';
  }
  if (pendingEditFid) {
    authorizeUrl += '&state=' + encodeURIComponent('edit:' + pendingEditFid);
  }
  return authorizeUrl;
}

function startKakaoOAuthRedirect(opts) {
  const o = opts || {};
  const restApiKey = (PARTNER_BOT_CONFIG.KAKAO_REST_API_KEY || '').trim();
  if (!restApiKey) {
    showAuthMessage('카카오싱크 앱 키(KAKAO_REST_API_KEY)가 아직 등록되지 않았습니다. 관리자에게 설정을 요청해 주세요.', true);
    return '';
  }
  setKakaoLoginBtnState(true);
  // V4.6.1: 사용자가 직접 버튼을 눌렀을 때만 120초 유효 1회성 OAuth 핸드셰이크 플래그 발급
  markKakaoOAuthPending();
  const authorizeUrl = buildKakaoAuthorizeUrl(o);
  if (!o.dryRun) {
    location.href = authorizeUrl;
  }
  return authorizeUrl;
}

function handleKakaoLoginClick(ev) {
  const loginBtn = $('#btn-kakao-login');
  if (loginBtn && loginBtn.disabled) return;
  if (ev && typeof ev === 'object' && ev.type === 'click') {
    const hlOpen = !!(typeof document !== 'undefined' && document.body && document.body.classList && document.body.classList.contains('is-home-landing-active'));
    if (!hlOpen) setPendingPostLoginAction('');
  }
  let forceSwitch = !!ST.forceNextKakaoAccountSwitch;
  try {
    if (!forceSwitch && typeof sessionStorage !== 'undefined' && sessionStorage) {
      forceSwitch = sessionStorage.getItem(FORCE_KAKAO_RESELECT_KEY) === '1';
    }
  } catch (e) {}
  ST.forceNextKakaoAccountSwitch = false;
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      sessionStorage.removeItem(FORCE_KAKAO_RESELECT_KEY);
    }
  } catch (e2) {}
  startKakaoOAuthRedirect({ forceAccountSwitch: forceSwitch });
}

function handleKakaoAccountSwitchClick(opts) {
  // V6.0.1: 전화번호 미등록 계정 차단 화면에서 [다른 카카오 계정으로 로그인] 클릭 시 prompt=login 강제 전환 + edit:<fileId> state 보존
  const preservedEditFid = readPendingEditFileId();
  clearCachedKakaoAndLocalAuthSessions();
  if (preservedEditFid) {
    savePendingEditFileId(preservedEditFid);
  }
  return startKakaoOAuthRedirect(Object.assign({
    prompt: 'login',
    forceAccountSwitch: true,
    pendingEditFileId: preservedEditFid
  }, opts || {}));
}

function checkKakaoAuthCallbackOnLoad() {
  try {
    capturePendingEditParamOnLoad();
    const qs = new URLSearchParams(location.search || '');
    const code = (qs.get('code') || '').trim();
    const errParam = (qs.get('error') || '').trim();
    if (errParam) {
      clearKakaoOAuthPending();
      setPendingPostLoginAction('');
      stripOAuthParamsFromUrl();
      kakaoCallbackPending = false;
      purgeStaleDraftAndSessionStorage();
      refreshAuthGateDraftUi();
      showAuthMessage('카카오싱크 로그인이 취소되었거나 거부되었습니다. 다시 시도해 주세요.', true);
      return { handled: false, reason: 'oauth_error' };
    }
    if (!code) {
      clearKakaoOAuthPending();
      setPendingPostLoginAction('');
      stripOAuthParamsFromUrl();
      kakaoCallbackPending = false;
      purgeStaleDraftAndSessionStorage();
      refreshAuthGateDraftUi();
      return { handled: false, reason: 'no_code' };
    }

    // V4.6.1: 사용자가 #auth-gate 카카오 버튼을 눌러 발급한 1회성 핸드셰이크(120초)가 유효한 직후 1회만 허용!
    const hadValidHandshake = consumeValidKakaoOAuthPending();
    // URL에서 인가 코드(code)와 state 파라미터를 즉시 제거하여 새로고침 시 재사용·루프 방지
    stripOAuthParamsFromUrl();
    purgeStaleDraftAndSessionStorage();

    if (!hadValidHandshake) {
      setPendingPostLoginAction('');
      kakaoCallbackPending = false;
      setKakaoLoginBtnState(false);
      refreshAuthGateDraftUi();
      return { handled: false, reason: 'missing_or_expired_handshake' };
    }

    kakaoCallbackPending = true;
    refreshAuthGateDraftUi();
    setKakaoLoginBtnState(true);

    Promise.resolve(verifyUserAndQuotaWithBackend({
      code: code,
      redirectUri: getKakaoRedirectUri()
    })).catch(function () {}).then(function () {
      kakaoCallbackPending = false;
      if (!ST.verified) {
        setPendingPostLoginAction('');
        setKakaoLoginBtnState(false);
        refreshAuthGateDraftUi();
      }
    });
    return { handled: true, reason: 'oauth_callback_accepted' };
  } catch (e) {
    clearKakaoOAuthPending();
    setPendingPostLoginAction('');
    kakaoCallbackPending = false;
    purgeStaleDraftAndSessionStorage();
    refreshAuthGateDraftUi();
    return { handled: false, reason: 'exception' };
  }
}

function unlockPartnerApp(partnerInfo, token, isAdminBypass, quotaInfo) {
  const prevAcctScope = (typeof getCurrentAccountIdentity === 'function') ? getCurrentAccountIdentity().scope : '';
  ST.verified = true;
  ST.isUnlinkedTeaserMode = false;
  ST.isAdminBypass = !!isAdminBypass;
  ST.partnerToken = token || '';
  if (token && !ST.userToken) ST.userToken = token;

  const q = quotaInfo || ST.quota || {
    tier: '가망고객', quotaType: 'TOTAL', limit: 2, used: 0, remaining: 2, allowed: true
  };
  ST.quota = Object.assign({}, ST.quota, q, { tier: normalizeTier(q.tier) });

  const cleanBiz = String(partnerInfo.businessName || '').trim();
  const nextNormPhone = normalizeKakaoPhone(partnerInfo.phone || '01000000000');
  const nextKakaoId = String(partnerInfo.kakao_user_id || ST.user.kakao_user_id || '').trim();
  ST.partnerInfo = {
    businessName: (cleanBiz && !/(?:\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8|\uD30C\uD2B8\uB108\uB2D8)\s*$/.test(cleanBiz)) ? cleanBiz : '',
    ownerName: partnerInfo.ownerName || '',
    kakaoNickname: partnerInfo.kakaoNickname || ST.user.kakaoNickname || '',
    role: partnerInfo.role || ST.user.role || (ST.quota && ST.quota.role) || '마스터',
    phone: nextNormPhone,
    email: partnerInfo.email || '',
    kakao_user_id: nextKakaoId,
    tier: ST.quota.tier
  };
  if (nextKakaoId) {
    ST.user.kakao_user_id = nextKakaoId;
  }
  if (nextNormPhone && nextNormPhone !== '01000000000') {
    ST.user.phone = nextNormPhone;
  }
  if (partnerInfo.ownerName && !ST.user.name) {
    ST.user.name = partnerInfo.ownerName;
  }
  if (ST.partnerInfo.businessName) {
    ST.user.channelName = ST.partnerInfo.businessName;
  } else if (prevAcctScope && prevAcctScope !== ((typeof getCurrentAccountIdentity === 'function') ? getCurrentAccountIdentity().scope : '')) {
    ST.user.channelName = '';
  }

  // [V10.5.2] 계정 전환·로그인 시 구형 공용 캐시 정리 및 타 계정 메모리 캠페인 즉시 격리
  if (typeof getCurrentAccountIdentity === 'function' && typeof purgeLegacyAndMismatchedLocalCaches === 'function') {
    const nextAcct = getCurrentAccountIdentity();
    if (prevAcctScope && nextAcct.scope && prevAcctScope !== nextAcct.scope) {
      ST.hub.campaigns = [];
      ST.hub.loadedOnce = false;
      ST.v105VisualSlots = { brand_logo: null, hero_cover: null, field_case: null, profile_photo: null };
      ST.activeBlueprintDraftId = '';
      ST.activeClientDraftId = '';
      ST.brandName = '';
      ST.syncedBlueprintDraftIds = {};
    }
    purgeLegacyAndMismatchedLocalCaches(nextAcct);
  }

  renderQuotaBadge();
  saveTabAuthSession(ST.partnerInfo, ST.partnerToken, ST.isAdminBypass, ST.quota);
  if ($('#auth-gate')) $('#auth-gate').hidden = true;
  if ($('#quota-blocked-gate')) $('#quota-blocked-gate').hidden = true;
  if ($('#circuit-closed-gate')) $('#circuit-closed-gate').hidden = true;
  if ($('#phone-required-gate')) $('#phone-required-gate').hidden = true;
  if (typeof window !== 'undefined' && typeof window.closeHomeLanding === 'function') {
    window.closeHomeLanding({ silent: true });
  }
  if (IS_ADMIN_ENV && $('#btn-top-ai-cfg')) $('#btn-top-ai-cfg').hidden = false;
  initNavHistoryGuard();

  // [V6.7] 로그인·자동복원 직후 라우팅 분기:
  // 1) ?edit=<fileId> 수정 링크 -> 환영 화면 생략, #stage-self-edit 직행
  // 2) 일반 접속·로그인·자동복원 -> 0ms 무지연 환영 채팅 컨시어지(#stage-welcome) 즉시 렌더링 + 백그라운드 상태 하이드레이션
  const pendingEditNow = readPendingEditFileId();
  if (pendingEditNow) {
    clearPendingEditFileId();
    setPendingPostLoginAction('');
    showKakaoAuthOverlay('캠페인 정보를 불러오는 중입니다...');
    if ($('#consult-app')) $('#consult-app').hidden = false;
    syncHeaderBadge();
    syncFloatingWidgetVisibility();
    return Promise.resolve(openPartnerSelfEditorByFileId(pendingEditNow))
      .catch(function () { return { ok: false }; })
      .then(function (editRes) {
        hideKakaoAuthOverlay();
        return { route: 'self-edit', fileId: pendingEditNow, res: editRes };
      });
  }

  // [Stage 11] 앞단 소개 랜딩 [나도 해보기] -> 카카오 로그인 완료 시 인터뷰봇 1단계 즉시 진입
  const postLoginAction = consumePendingPostLoginAction();
  if (postLoginAction === 'open_interview_step1') {
    hideKakaoAuthOverlay();
    if ($('#consult-app')) $('#consult-app').hidden = false;
    if (typeof window !== 'undefined' && typeof window.enterInterviewStep1FromHomeLanding === 'function') {
      window.enterInterviewStep1FromHomeLanding({ forceFreshStep1: true });
    } else if (typeof openPhaseABrainStage === 'function') {
      openPhaseABrainStage(true);
    }
    return Promise.resolve({ route: 'interview-step1', postLoginAction: 'open_interview_step1' });
  }

  // 0ms 즉시 환영 채팅 컨시어지 노출 (레거시 채널명 입력 폼/스텝 바 깜빡임 원천 차단)
  hideKakaoAuthOverlay();
  if ($('#consult-app')) $('#consult-app').hidden = false;
  openWelcomeConciergeStage();

  const proxyUrl = getProxyUrl();
  const canQueryHub = !!(proxyUrl && Toss && typeof Toss.listPartnerCampaigns === 'function' && (!ST.isAdminBypass || !!ST.userToken));
  if (!canQueryHub) {
    return Promise.resolve({ route: 'welcome', campaignsCount: Array.isArray(ST.hub.campaigns) ? ST.hub.campaigns.length : 0 });
  }
  return hydrateWelcomeConciergeFromBackend();
}

function buildMockQuotaForAdminTier(tierMode) {
  const mode = String(tierMode || 'lead').toLowerCase();
  const ym = new Date().toISOString().slice(0, 7);
  if (mode === 'pro') {
    return { tier: 'Pro', quotaType: 'MONTHLY', limit: 10, used: 0, remaining: 10, allowed: true, totalUsed: 0, monthlyUsed: 0, currentMonth: ym, message: '이용 가능합니다.' };
  }
  if (mode === 'starter') {
    return { tier: 'Starter', quotaType: 'MONTHLY', limit: 2, used: 0, remaining: 2, allowed: true, totalUsed: 0, monthlyUsed: 0, currentMonth: ym, message: '이용 가능합니다.' };
  }
  if (mode === 'lead_exhausted') {
    return {
      tier: '가망고객', quotaType: 'TOTAL', limit: 2, used: 2, remaining: 0, allowed: false,
      totalUsed: 2, monthlyUsed: 2, currentMonth: ym,
      message: '무료 캠페인 설계 체험(2회)을 모두 완료하셨습니다. 고마워톡 Starter 또는 Pro 플랜 도입 시 전담 매니저가 초기 세팅을 완료해 드립니다.',
      ctaType: 'UPGRADE_FROM_LEAD'
    };
  }
  return { tier: '가망고객', quotaType: 'TOTAL', limit: 2, used: 0, remaining: 2, allowed: true, totalUsed: 0, monthlyUsed: 0, currentMonth: ym, message: '이용 가능합니다.' };
}

function bypassAuthForAdmin(customBiz, customOwner, customTierMode) {
  const biz = (customBiz || ($('#admin-biz-input') && $('#admin-biz-input').value) || '한빛 병의원 세무회계').trim();
  const owner = (customOwner || ($('#admin-owner-input') && $('#admin-owner-input').value) || '김파트너').trim();
  const tierMode = customTierMode || ($('#admin-tier-select') && $('#admin-tier-select').value) || 'lead';
  const mockQuota = buildMockQuotaForAdminTier(tierMode);

  ST.user = {
    kakao_user_id: 'ADMIN_LOCAL_TEST',
    name: owner,
    phone: '01012345678',
    email: 'partner@gomawartalk.com'
  };

  if (!mockQuota.allowed || mockQuota.remaining <= 0) {
    ST.isAdminBypass = true;
    showQuotaBlockedGate(mockQuota);
    return;
  }

  // V4.5 관제탑 시뮬레이터 연동: 로컬 3등급 테스트에서도 무료 폭주 마감 vs 유료 2.5초 VIP 배너 즉시 재현
  const cbLocal = readEffectiveCircuitBreaker(null);
  const isPaidMock = isPaidTier(mockQuota.tier);
  if (cbLocal && cbLocal.tripped && !isPaidMock) {
    ST.isAdminBypass = true;
    showCircuitClosedGate(cbLocal, { alreadyCountedOnServer: false });
    return;
  }

  // V4.6.1 무료 일일 6회 소진 시 채팅방을 열지 않고 즉시 차단 안내 화면 표시 (유료는 제한 없음)
  if (!isPaidMock && getDailyFreePhaseACount(getNormalizedUserDailyKey(ST.user, null)) >= DAILY_FREE_PHASE_A_LIMIT) {
    ST.isAdminBypass = true;
    showDailyFreeExhaustedGate();
    return;
  }

  unlockPartnerApp({
    businessName: biz,
    ownerName: owner,
    phone: '01012345678',
    email: 'partner@gomawartalk.com',
    kakao_user_id: 'ADMIN_LOCAL_TEST',
    tier: mockQuota.tier
  }, 'ADMIN_LOCAL_BYPASS', true, mockQuota);

  if (cbLocal && cbLocal.tripped && isPaidMock) {
    showVipFastLaneBanner(2500);
  }
}

let navHistoryInitialized = false;
let isHandlingPopstate = false;

function initNavHistoryGuard() {
  try {
    if (typeof history === 'undefined' || !history || typeof history.pushState !== 'function') return;
    if (!navHistoryInitialized) {
      history.replaceState({ gmtRoot: true, stage: 'root' }, '');
      history.pushState({ gmtNav: true, stage: 'entry' }, '');
      navHistoryInitialized = true;
    }
  } catch (e) {}
}

function pushNavHistoryState(stageTag, qNumOpt) {
  if (isHandlingPopstate || !ST.verified) return;
  try {
    if (typeof history === 'undefined' || !history || typeof history.pushState !== 'function') return;
    const cur = history.state;
    const nextQ = stageTag === 3 ? (Number(qNumOpt || ST.qNum) || 1) : 0;
    if (cur && cur.gmtNav && cur.stage === stageTag && (cur.qNum || 0) === nextQ) return;
    history.pushState({ gmtNav: true, stage: stageTag, qNum: nextQ, ts: Date.now() }, '');
  } catch (e) {}
}

function snapshotPhaseABeforeLeave() {
  const cs = $('#chat-stream');
  if (cs && cs.innerHTML.trim()) {
    ST.phaseAChatSnapshotHtml = cs.innerHTML;
  }
  const ta = $('#brain-dump-textarea');
  if (ta) {
    ST.phaseADraftText = ta.value || '';
  }
}

function restorePhaseABrainWithPreservedState() {
  cancelActiveChatSequence();
  ST.chatInitialized = true;
  const cs = $('#chat-stream');
  if (cs && ST.phaseAChatSnapshotHtml) {
    cs.innerHTML = ST.phaseAChatSnapshotHtml;
    cleanupEmptyBotGroups(cs);
  }
  goStage('brain');
  renderBottomSheetPhaseAInput('input');
  revealBottomSheet(true);
  const ta = $('#brain-dump-textarea');
  if (ta && ST.phaseADraftText) {
    ta.value = ST.phaseADraftText;
    syncGeminiChatBarHeight(ta, $('#gemini-chat-bar'), $('#btn-gemini-send'));
  }
  scrollChatToBottom();
}

function handlePopstateBack() {
  if (!ST.verified) return;
  isHandlingPopstate = true;
  try {
    handleHeaderBackClick(true);
    // 항상 1단계 안전 가드 엔트리를 유지해 다음 뒤로가기에서도 앱 이탈/로그인 추방 방지
    if (typeof history !== 'undefined' && history && typeof history.pushState === 'function') {
      history.pushState({ gmtNav: true, stage: ST.stage, qNum: ST.stage === 3 ? (ST.qNum || 1) : 0 }, '');
    }
  } finally {
    isHandlingPopstate = false;
  }
}

function hasInterviewUserProgress() {
  if (ST.submitted) return false;
  if (Array.isArray(ST.phaseAHistory) && ST.phaseAHistory.some(m => m && m.role === 'user' && String(m.text || m.content || '').trim().length > 0)) return true;
  if (ST.answers && Object.values(ST.answers).some(v => String(v || '').trim().length > 0)) return true;
  if (ST.stage === 3 && Number(ST.qNum) > 1) return true;
  if (ST.stage === 4 || ST.stage === 5) return true;
  return false;
}

function handleHeaderBackClick(fromPopstate) {
  // 1) 열려 있는 팝업/모달이 있으면 최우선으로 해당 팝업만 닫기 (뒤로가기 단계 이탈 금지!)
  const exitModal = $('#exit-confirm-modal');
  if (exitModal && !exitModal.hidden) {
    closeExitConfirmModal();
    return;
  }
  if (LOADING_CTRL.active || ACTIVE_AI_ABORT.active) {
    cancelActiveAiRequest();
    return;
  }
  const fltBackdrop = $('#flt-sheet-backdrop');
  if (fltBackdrop && !fltBackdrop.hidden) {
    closeFloatingWidget();
    return;
  }
  const aiModal = $('#ai-modal');
  if (aiModal && !aiModal.hidden) {
    aiModal.hidden = true;
    return;
  }

  cancelActiveChatSequence();

  // [V10.4] 전략 설계도 화면에서 ← 처음으로 클릭 시 로컬 자동 임시저장 보존 후 허브 목록으로 복귀
  if (ST.stage === 'blueprint') {
    if (ST.pendingV94Master && typeof saveV104LocalBlueprintDraft === 'function') {
      saveV104LocalBlueprintDraft(ST.pendingV94Master, ST.pendingV94CoreCtx || ST.campaignCoreContext);
    }
    openCampaignHub(false);
    return;
  }

  // [V6.9] 전 화면 통합 좌측 복귀 동선
  if (ST.stage === 'hub') {
    openWelcomeConciergeStage();
    return;
  }
  if (ST.stage === 'self-edit') {
    if (typeof stopTimeMachineTimers === 'function') stopTimeMachineTimers();
    if (typeof teardownAllRoasControllers === 'function') teardownAllRoasControllers({ settleHud: false });
    clearPartnerSeriesTimers();
    closePinEditorSheet();
    closeDemoKakaoLoginSheet();
    closeApplyConfirmPopup();
    closeSubmitConfirmModal();
    closeProspectStartModal();
    if (ST.selfEdit && ST.selfEdit.adminPreview) {
      resetPartnerAdminPreviewState();
      ST.selfEdit.hasUserEdits = false;
      ST.selfEdit.replacedPhotos = {};
      PE_PIN_STATE.edits = {};
      PE_PIN_STATE.order = [];
      togglePartnerPinEditMode(false);
      renderPinEditChipTray();
      if ($('#pe-additional-memo')) $('#pe-additional-memo').value = '';
      ST.selfEdit.memoAccordionOpen = false;
      syncPartnerMemoAccordionUi();
      openWelcomeConciergeStage();
      return;
    }
    const leaveTarget = (ST.selfEdit && ST.selfEdit.entrySource === 'hub') ? 'hub' : 'welcome';
    if (isPartnerSelfEditDirty()) {
      const modal = $('#pe-paid-confirm-modal');
      if (modal) {
        if ($('#btn-pe-modal-cancel')) $('#btn-pe-modal-cancel').hidden = false;
        $('#pe-modal-title').textContent = '수정 중인 내용이 있습니다';
        $('#pe-modal-desc').textContent = leaveTarget === 'hub'
          ? '저장하지 않고 내 캠페인 함으로 돌아가시겠습니까?\n입력한 수정 내용과 요청 메모는 저장되지 않습니다.'
          : '저장하지 않고 처음 화면으로 돌아가시겠습니까?\n입력한 수정 내용과 요청 메모는 저장되지 않습니다.';
        $('#btn-pe-modal-confirm').textContent = '저장 안 하고 나가기';
        $('#btn-pe-modal-confirm').dataset.mode = 'leave_self_edit';
        $('#btn-pe-modal-confirm').dataset.leaveTarget = leaveTarget;
        modal.hidden = false;
        return;
      }
    }
    if (leaveTarget === 'hub') {
      openCampaignHub(true);
    } else {
      openWelcomeConciergeStage();
    }
    return;
  }
  if (!fromPopstate && ST.stage !== 'welcome') {
    if (hasInterviewUserProgress()) {
      const modal = $('#pe-paid-confirm-modal');
      if (modal) {
        if ($('#btn-pe-modal-cancel')) $('#btn-pe-modal-cancel').hidden = false;
        $('#pe-modal-title').textContent = '작성 중인 내용이 있습니다';
        $('#pe-modal-desc').textContent = '처음 화면으로 돌아가시겠습니까?\n진행 중인 인터뷰 내용은 저장되지 않습니다.';
        $('#btn-pe-modal-confirm').textContent = '처음으로 돌아가기';
        $('#btn-pe-modal-confirm').dataset.mode = 'leave_chat_to_welcome';
        modal.hidden = false;
        return;
      }
    }
    openWelcomeConciergeStage();
    return;
  }

  // 2) 단계별 안전 역순 복귀
  if (ST.stage === 1) { restorePhaseABrainWithPreservedState(); return; }
  openExitConfirmModal();
}

function updateStickyCtaBar() {
  const bar = $('#sticky-cta-bar');
  const cap = $('#sticky-cta-caption');
  const row1 = $('#cta-row-1');
  if (row1) row1.hidden = true;
  if (cap) { cap.hidden = true; cap.textContent = ''; }

  if (ST.stage === 1) {
    if (!ST.sectorId) { if (bar) bar.hidden = true; return; }
    if (bar) bar.hidden = false;
    if (row1) row1.hidden = false;
    const rawSub = ($('#sub-industry-input') && $('#sub-industry-input').value || '').trim();
    const isOtherNeedInput = ST.sectorId === 'other' && rawSub.length < 2;
    const cta1 = $('#btn-to-stage2');
    if (cta1) {
      cta1.disabled = isOtherNeedInput;
      cta1.textContent = isOtherNeedInput
        ? '세부 업종을 적어주세요'
        : '이 업종으로 1단계 설계 시작 →';
    }
    return;
  }
  if (bar) bar.hidden = true;
}

const STAGE_LABELS = {
  welcome: '고마워톡',
  hub: '내 캠페인 함',
  blueprint: '전략 설계도',
  'expert-handoff': '전문가 세팅 접수',
  'self-edit': '시안 확인 · 수정',
  brain: '방향 잡기',
  1: '업종 선택'
};

function goStage(n) {
  if (n === 'intro' || n === 'mode') n = 'brain';
  cancelActiveChatSequence();
  if (typeof window !== 'undefined' && typeof window.closeHomeLanding === 'function') {
    window.closeHomeLanding({ silent: true });
  }
  ST.stage = n;
  const isKgmStage = (n === 'brain');
  const kgmWs = $('#kgm-workspace');
  const stageVp = $('#stage-viewport');
  const shellEl = $('#mobile-shell');
  if (kgmWs) kgmWs.hidden = !isKgmStage;
  if (stageVp) stageVp.hidden = isKgmStage;
  const isPartnerHubOrEdit = (n === 'welcome' || n === 'hub' || n === 'self-edit' || n === 'expert-handoff' || n === 'blueprint');
  if (shellEl) {
    shellEl.classList.toggle('is-kgm-active', isKgmStage);
    shellEl.classList.toggle('is-phase-b', false);
    shellEl.classList.toggle('is-partner-hub-stage', isPartnerHubOrEdit);
    shellEl.classList.toggle('is-hub-only-stage', n === 'welcome' || n === 'hub' || n === 'expert-handoff' || n === 'blueprint');
    shellEl.classList.toggle('is-welcome-stage', n === 'welcome');
    shellEl.classList.toggle('is-self-edit-stage', n === 'self-edit');
    shellEl.classList.remove('is-pe-chrome-collapsed');
  }
  if ($('#mobile-hook-wrap')) {
    $('#mobile-hook-wrap').hidden = (n === 'self-edit');
  }
  if (typeof setPartnerChromeCollapsed === 'function') {
    setPartnerChromeCollapsed(false);
  }
  if (n !== 'self-edit') {
    if (typeof stopTimeMachineTimers === 'function') stopTimeMachineTimers();
    if (typeof teardownAllRoasControllers === 'function') teardownAllRoasControllers({ settleHud: false });
    if (typeof setPeTopChromeDrawerOpen === 'function') setPeTopChromeDrawerOpen(false);
  }
  if (typeof syncSelfEditVisualViewport === 'function') {
    syncSelfEditVisualViewport();
  }
  if (typeof renderStrategyAssemblyBar === 'function') {
    renderStrategyAssemblyBar();
  }
  if ($('#btn-header-back')) {
    $('#btn-header-back').hidden = false;
  }

  ['welcome', 'hub', 'expert-handoff', 'blueprint', 'self-edit', 'brain', 1].forEach(k => {
    const pane = $('#stage-' + k);
    if (pane) pane.hidden = (k !== n);
  });

  const pct = n === 'brain' ? 10 : (n === 1 ? 20 : 100);
  const labelText = STAGE_LABELS[n] || '';
  if ($('#stage-progress-top')) $('#stage-progress-top').hidden = true;
  if ($('#q-course-bar')) $('#q-course-bar').hidden = true;
  if ($('#stage-progress-label')) $('#stage-progress-label').textContent = labelText;
  const subEl = $('#stage-progress-sub');
  if (subEl) { subEl.textContent = ''; subEl.hidden = true; }
  if ($('#stage-progress-fill')) $('#stage-progress-fill').style.width = pct + '%';

  const modeBadgeEl = $('#hdr-mode-badge');
  const progWrapEl = $('#hdr-progress-wrap');
  const isPhaseAHeader = (n === 'brain');
  if (modeBadgeEl) {
    modeBadgeEl.hidden = !isPhaseAHeader;
    if (isPhaseAHeader) modeBadgeEl.textContent = '방향 잡기';
  }
  if (progWrapEl) progWrapEl.hidden = isPhaseAHeader;
  syncHeaderBadge();

  if (!isKgmStage) {
    playKgmChatTyping(String(n));
  }

  const hdrBack = $('#btn-header-back');
  if (hdrBack) {
    hdrBack.classList.toggle('is-placeholder', n === 'welcome');
  }

  pushNavHistoryState(n, 0);

  if (!isKgmStage && stageVp) stageVp.scrollTop = 0;
  if (isKgmStage && isV105FocusCardActive()) {
    resetActiveStageScrollTop();
  }
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo(0, 0);
  }
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      if (!isKgmStage) {
        if ($('#stage-viewport')) $('#stage-viewport').scrollTop = 0;
        if (n === 'blueprint') resetActiveStageScrollTop();
      }
      if (isKgmStage) {
        if (isV105FocusCardActive()) resetActiveStageScrollTop();
        else scrollChatToBottom();
      }
      syncFloatingButtonPosition();
    });
  }
  updateStickyCtaBar();
  syncFloatingWidgetVisibility();
  syncFloatingButtonPosition();
  saveInterviewDraft();
}

function resetConsultFlow(opts) {
  const flowOpts = opts || {};
  const prefillChannel = String(flowOpts.prefillChannelName || '').trim();
  const isPaidReset = isPaidTier(ST.quota && ST.quota.tier);
  if (!isPaidReset && getDailyFreePhaseACount() >= DAILY_FREE_PHASE_A_LIMIT) {
    showDailyFreeExhaustedGate();
    return;
  }
  ST.campaignMode = 'FULL_SET';
  ST.introSlide = 0;
  ST.introCompleted = !INTERVIEW_FEATURE_FLAGS.SHOW_INTRO_SECTION;
  ST.brainDumpText = '';
  ST.phaseADraftText = prefillChannel;
  ST.prefilledChannelName = prefillChannel;
  ST.rawInterviewLog = [];
  ST.brainBriefing = null;
  ST.phaseAMode = 'input';
  ST.phaseAExamplesOpen = false;
  ST.phaseAHasSubmitted = false;
  ST.phaseAConfirmed = false;
  ST.phaseATurnsUsed = 0;
  ST.phaseATurnLimit = isPaidReset ? PHASE_A_LIMIT_PAID : PHASE_A_LIMIT_FREE;
  ST.phaseAHistory = [];
  ST.phaseAConcept = { refinedCategory: '', category6: '', category6Label: '', toneStyle: '', campaignConcept: '', consultingReply: '', flowPreview: '', targetAudience: '', targetPainPoint: '', coreOffer: '', conceptSummary: '', conversionGoal: '', landingStyle: '', keyPillars: [] };
  ST.landingStyle = '';
  ST.isSending = false;
  ST.lastSentText = '';
  ST.lastSentAt = 0;
  ST.phaseAChatSnapshotHtml = '';
  ST.followUpEnabled = true;
  ST.followUpSeries = [];
  ST.q4OpenEditIdx = -1;
  ST.scheduledEnabled = true;
  ST.scheduledSeries = [];
  ST.q5OpenEditIdx = -1;
  ST.isPhaseBridgeActive = false;
  if ($('#phase-bridge-overlay')) {
    $('#phase-bridge-overlay').hidden = true;
    $('#phase-bridge-overlay').classList.remove('is-visible', 'is-running');
  }
  if ($('#phase-bridge-logo')) $('#phase-bridge-logo').classList.remove('is-greeting');
  ST.phaseBOptions = [];
  ST.phaseBSelectedIdx = -1;
  ST.phaseBEditDrawerOpen = false;
  ST.phaseBAltOpen = false;
  ST.tabs5Drafts = (typeof createEmptyTabs5Drafts === 'function') ? createEmptyTabs5Drafts() : {};
  ST.v90 = (typeof createInitialV90State === 'function') ? createInitialV90State() : {
    linkScanRawUrl: '',
    linkScanResult: null,
    linkSummaryPending: null,
    linkSummaryGateLocked: false,
    linkSummaryEditing: false,
    linkThinFallbackActive: false,
    linkThinDetectedTitle: '',
    confirmedScanSummary: '',
    persuasionActive: false,
    persuasionTurn: 0,
    persuasionDone: false,
    coreDraft: {
      track_type: '',
      event_datetime: '',
      needs_phone_call: false,
      lead_magnet: '',
      core_offer: { name: '', price_band: '', summary: '' },
      qualifying_question: null,
      objections_top2: [],
      trust_assets: [],
      closing_trigger: { type: '', label: '', deadline_note: '' },
      alimtalk_template_mode: 'unset_draft'
    }
  };
  ST.campaignCoreContext = null;
  ST.campaignRecurrenceMode = 'evergreen';
  ST.campaignRecurrenceManual = false;
  if ($('#ib-strategy-assembly-bar')) {
    $('#ib-strategy-assembly-bar').hidden = true;
    $('#ib-strategy-assembly-bar').innerHTML = '';
  }
  if ($('#chat-stream')) $('#chat-stream').classList.remove('is-v105-focus-canvas');
  cancelActiveChatSequence();
  ST.chatInitialized = false;
  ST.prefilledQMap = { 1: false, 2: false, 3: false, 4: false, 5: false };
  ST.missingQList = [];
  ST.quickStep = 1;
  ST.quickRawText = '';
  ST.quickDeliveryType = 'DATE';
  ST.quickItems = [];
  ST.quickGuideSummary = '';
  ST.quickOpenIdx = -1;
  ST.quickEditIdx = -1;
  ST.sectorId = '';
  ST.rawSubIndustry = '';
  ST.subIndustry = '';
  ST.brandName = '';
  ST.phaseABrandPending = false;
  ST.explicitIntervalDays = 0;
  ST.extractedGoal = '';
  ST.customScenarioInput = '';
  ST.customScenarioData = null;
  ST.flowId = '';
  ST.customFlows = [];
  ST.customExamplesMap = null;
  ST.customQ1Text = '';
  ST.examplesPrefetchKey = '';
  ST.examplesPrefetchPromise = null;
  ST.submitted = false;
  ST.isSubmitting = false;
  ST.isSubmitted = false;
  ST.isSummaryLoading = false;
  ST.summaryPromise = null;
  ST.genSeq++;
  ST.qNum = 1;
  ST.pinnedConsultNotes = [];
  ST.answers = {};
  ST.skipFormQuestion = false;
  ST.intervalConfig = {
    enabled: true, preset: '', label: '', days: [], displayLabel: '', message_hint: '', autoTossed: false, sourceQ: 0
  };
  ST.dateReservation = {
    mode: 'ONCE', slots: [], date: '', time24: '09:30', timeKo: '오전 9:30', ampm: 'AM', hour12: 9, minute: 30,
    displayLabel: '', message_hint: '', autoTossed: false, sourceQ: 0
  };
  ST.userEditedQ = { 1: false, 2: false, 3: false, 4: false, 5: false };
  ST.openExampleIdx = -1;
  ST.currentQPack = null;
  ST.guardrail = null;
  ST.notes = [];
  ST.summary = null;
  ST.lastGeneratedCampaign = null;
  ST.activeClientDraftId = '';
  ST.prebuiltSubmissionSeed = null;
  ST.v105VisualSlots = { brand_logo: null, hero_cover: null, field_case: null, profile_photo: null };
  ST.brandAssets = {
    logoBase64: null, logoMode: 'text_auto', logoName: '', logoDominantHex: '', logoPalette: [],
    colorThemeId: '', colorThemeLabel: '', primaryColor: '#182232', secondaryColor: '#F6F7F9',
    isCustomColor: false, photos: [null, null, null], photoSizesKB: [0, 0, 0], photoTags: ['', '', ''],
    photoMeta: [], referenceImages: [], photoMode: 'ai_auto', aiPhotoAuto: true
  };
  ST.summaryOpenIdx = 0;
  ST.summaryEditIdx = 0;
  $('#s1-heading').innerHTML = ST.partnerInfo.ownerName
    ? (esc(ST.partnerInfo.ownerName) + ' 님, 어떤 <span class="kw-accent">분야의 일</span>을 하고 계신가요?')
    : '어떤 <span class="kw-accent">분야의 일</span>을 하고 계신가요?';
  $('#sub-industry-input').value = '';
  syncHeaderBadge();
  if ($('#sub-industry-box')) $('#sub-industry-box').hidden = true;
  renderStage1Sectors();
  resetChatStream();
  ST.campaignMode = 'FULL_SET';
  ST.introCompleted = true;
  openPhaseABrainStage(true);
}



async function askFeatureQA(questionText) {
  const q = String(questionText || '').trim();
  if (!q) return;
  const chipsRow = $('#qa-faq-chips');
  if (chipsRow) chipsRow.classList.add('minimized');
  const stream = $('#qa-stream');
  const uEl = document.createElement('div');
  uEl.className = 'qa-msg user';
  uEl.textContent = q;
  stream.appendChild(uEl);

  const waitEl = document.createElement('div');
  waitEl.className = 'qa-msg bot';
  waitEl.textContent = '⏳ 고마워톡 매뉴얼을 확인하고 있어요…';
  stream.appendChild(waitEl);
  stream.scrollTop = stream.scrollHeight;

  const ans = await Consult.askFeatureQA(q, {
    mode: getAiMode(),
    proxyUrl: getProxyUrl(),
    token: ST.partnerToken
  });
  const plainAns = String(ans || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
  const pinSummary = shortLine(q + ' → ' + plainAns, 72);
  const pinId = 'pin_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const isVipQ = (Consult.isVipCustomQuoteQuestion && Consult.isVipCustomQuoteQuestion(q)) || /1:1\s*전화\s*상담|맞춤\s*견적\s*계산기|맞춤\s*프로그램|전담\s*개발팀/.test(plainAns);
  const vipBtnHtml = isVipQ
    ? '<button type="button" class="qa-vip-go-btn">🛠️ 전문가 맞춤 제작 · 연동 상담 신청 →</button>'
    : '';
  waitEl.innerHTML = '<div>' + Toss.toHtml(ans) + '</div>' +
    '<div class="qa-action-stack">' +
      vipBtnHtml +
      '<button type="button" class="qa-pin-btn" data-pin-id="' + esc(pinId) + '">📌 이 내용을 이번 설계에 반영</button>' +
    '</div>';
  const vipGoBtn = waitEl.querySelector('.qa-vip-go-btn');
  if (vipGoBtn) {
    vipGoBtn.onclick = () => switchFloatingTab('vip');
  }
  const pinBtn = waitEl.querySelector('.qa-pin-btn');
  if (pinBtn) {
    pinBtn.onclick = () => togglePinnedConsultNote(pinId, pinSummary, pinBtn);
  }
  stream.scrollTop = stream.scrollHeight;
  return ans;
}

let botToastTimer = null;
function showBotToast(msg, durationMs) {
  const el = $('#bot-toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  if (botToastTimer) clearTimeout(botToastTimer);
  botToastTimer = setTimeout(() => { el.hidden = true; }, Number(durationMs) > 0 ? Number(durationMs) : 2600);
}

function togglePinnedConsultNote(pinId, summaryText, btnEl) {
  const text = String(summaryText || '').trim();
  if (!text) return false;
  const idx = ST.pinnedConsultNotes.findIndex(item => item.id === pinId || item.text === text);
  let isNowPinned = false;
  if (idx >= 0) {
    ST.pinnedConsultNotes.splice(idx, 1);
    isNowPinned = false;
    showBotToast('설계 반영에서 제외했어요.');
  } else {
    ST.pinnedConsultNotes.push({ id: pinId || ('pin_' + Date.now()), text });
    isNowPinned = true;
    showBotToast('✅ 이번 캠페인 설계에 반영되었어요!');
  }
  if (btnEl) {
    btnEl.classList.toggle('pinned', isNowPinned);
    btnEl.textContent = isNowPinned ? '📌 설계에 반영됨 (다시 누르면 해제)' : '📌 이 내용을 이번 설계에 반영';
  }
  return isNowPinned;
}

function prefillVipContactFields() {
  const nameEl = $('#flt-vip-name');
  const phoneEl = $('#flt-vip-phone');
  if (nameEl && !nameEl.value.trim() && ST.partnerInfo && ST.partnerInfo.ownerName) {
    nameEl.value = String(ST.partnerInfo.ownerName).trim();
  }
  const rawPhone = String((ST.partnerInfo && ST.partnerInfo.phone) || '').trim();
  if (phoneEl && !phoneEl.value.trim() && rawPhone && rawPhone !== '01000000000') {
    phoneEl.value = rawPhone;
  }
}

function openFloatingWidget(tabName) {
  $('#flt-sheet-backdrop').hidden = false;
  prefillVipContactFields();
  switchFloatingTab(tabName || ST.fltActiveTab || 'qa');
}

function closeFloatingWidget() {
  $('#flt-sheet-backdrop').hidden = true;
  syncFloatingWidgetVisibility();
}

function openCustomConsultFromPcShowcase() {
  const bd = $('#flt-sheet-backdrop');
  if (bd) {
    bd.classList.remove('is-gated');
    bd.hidden = false;
  }
  openFloatingWidget('vip');
}

function switchFloatingTab(tabName) {
  const next = (tabName === 'vip' || tabName === 'report') ? tabName : 'qa';
  const isService = (next === 'vip' || next === 'report');
  ST.fltActiveTab = next;

  const titleEl = $('#flt-sheet-title');
  const backBtn = $('#btn-flt-back-qa');
  const openSvcBtn = $('#btn-flt-open-service');
  const subTabs = $('#flt-service-subtabs');
  if (titleEl) titleEl.hidden = isService;
  if (backBtn) backBtn.hidden = !isService;
  if (openSvcBtn) openSvcBtn.hidden = isService;
  if (subTabs) subTabs.hidden = !isService;

  ['qa', 'vip', 'report'].forEach(t => {
    const tabBtn = $('#flt-tab-' + t);
    const panel = $('#flt-panel-' + t);
    const active = (next === t);
    if (tabBtn) {
      tabBtn.classList.toggle('active', active);
      tabBtn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    if (panel) panel.hidden = !active;
  });
  if (next === 'vip') {
    prefillVipContactFields();
  } else if (next === 'qa') {
    const inp = $('#qa-input');
    if (inp) inp.focus();
  }
}

function getSelectedVipItems() {
  return $$('[data-vip-item].selected').map(el => el.dataset.vipItem || '').filter(Boolean);
}

async function submitVipCustomQuote() {
  const btn = $('#btn-flt-vip-submit');
  const statusEl = $('#flt-vip-status');
  const selectedItems = getSelectedVipItems();
  const desc = (($('#flt-vip-desc') && $('#flt-vip-desc').value) || '').trim();
  const contactName = (($('#flt-vip-name') && $('#flt-vip-name').value) || '').trim();
  const contactPhone = (($('#flt-vip-phone') && $('#flt-vip-phone').value) || '').trim();

  const showVipErr = msg => {
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.classList.add('err');
      statusEl.textContent = msg;
    }
  };
  if (statusEl) { statusEl.hidden = true; statusEl.classList.remove('err'); }
  if (!selectedItems.length && desc.length < 2) {
    showVipErr('⚠️ 희망 구축 항목을 선택하거나 요청 내용을 입력해 주세요.');
    return { ok: false, error: 'missing_items' };
  }
  if (!contactName || !contactPhone) {
    showVipErr('⚠️ 상담받으실 성함과 연락처를 입력해 주세요.');
    return { ok: false, error: 'missing_contact' };
  }

  const snapshot = buildBlackboxSnapshot();
  const payload = {
    action: 'report_issue',
    issueType: 'VIP_CUSTOM_QUOTE',
    reasonType: 'VIP_CUSTOM_QUOTE',
    reasonLabel: '🛠️ 맞춤 프로그램 제작·연동 문의 (100만 원+ · 1:1 전화 상담)',
    selectedItems,
    memo: desc,
    contactName,
    contactPhone,
    minEstimateLabel: '100만 원+ · 1:1 전화 상담',
    blackbox_snapshot: snapshot
  };

  if (btn) { btn.disabled = true; btn.textContent = '⏳ 1:1 전화 상담 신청을 접수 중이에요…'; }
  const proxyUrl = getProxyUrl();
  let res = null;
  try {
    if (proxyUrl) {
      res = await Toss.reportIssue(proxyUrl, payload);
    } else {
      res = { ok: true, simulated: true, sheetName: '파트너제보함', issueType: 'VIP_CUSTOM_QUOTE' };
    }
    if (res && res.ok === false) {
      throw new Error(res.error || '접수 실패');
    }
    if ($('#flt-vip-desc')) $('#flt-vip-desc').value = '';
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = '✅ 전문가 1:1 전화 상담 신청이 접수되었습니다! 담당 전문가가 빠르게 연락드리겠습니다.';
    }
    showBotToast('🛠️ 전문가 1:1 전화 상담 신청이 접수되었어요!');
    return { ok: true, payload, response: res };
  } catch (err) {
    showVipErr('⚠️ 전송 중 일시적 오류가 발생했어요: ' + (err.message || err));
    return { ok: false, payload, error: err.message || String(err) };
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '전문가 1:1 전화 상담 신청 (최소 견적 100만 원+)'; }
  }
}

const REPORT_REASON_LABELS = {
  ai_mismatch: '🤔 AI 문구가 내 업종과 안 맞아요',
  ui_bug: '📱 버튼·화면 작동이 이상해요',
  feature_wish: '💡 이런 기능도 원해요'
};

function buildBlackboxSnapshot() {
  const ua = String((typeof navigator !== 'undefined' && navigator.userAgent) || '');
  const curQ = (ST.currentQPack && ST.currentQPack.question)
    ? String(ST.currentQPack.question).replace(/<[^>]+>/g, '').trim().slice(0, 140)
    : '';
  const curEx = (ST.currentQPack && Array.isArray(ST.currentQPack.examples))
    ? ST.currentQPack.examples.slice(0, 3).map(s => String(s || '').slice(0, 70))
    : [];
  const sec = Consult.getSector(ST.sectorId);
  const flow = Consult.getFlow(ST.sectorId, ST.flowId, ST.customFlows, ST.subIndustry);
  return {
    page: 'InterviewBot',
    step: 'STEP ' + ST.stage + (ST.stage === 3 ? (' / Q' + ST.qNum) : ''),
    stage: ST.stage,
    qNum: ST.qNum,
    partner: {
      kakao_user_id: ST.partnerInfo.kakao_user_id || '',
      name: ST.partnerInfo.ownerName || '',
      businessName: ST.partnerInfo.businessName || '',
      tier: (ST.quota && ST.quota.tier) || ST.partnerInfo.tier || '가망고객'
    },
    sector: sec ? (sec.id + ' (' + sec.shortTitle + ')') : (ST.sectorId || ''),
    rawSubIndustry: ST.rawSubIndustry || '',
    cleanLabel: ST.subIndustry || '',
    extractedGoal: ST.extractedGoal || '',
    selectedFlow: flow ? (flow.id + ' (' + flow.title + ')') : (ST.flowId || ''),
    currentQuestion: curQ,
    currentExamples: curEx,
    pinnedNotesCount: ST.pinnedConsultNotes.length,
    viewport: {
      width: (typeof window !== 'undefined' && window.innerWidth) || 0,
      height: (typeof window !== 'undefined' && window.innerHeight) || 0
    },
    isKakaoInApp: /KAKAOTALK/i.test(ua),
    userAgent: ua.slice(0, 180),
    timestamp: new Date().toISOString()
  };
}

async function submitBlackboxReport() {
  const btn = $('#btn-flt-report-submit');
  const statusEl = $('#flt-report-status');
  const memo = ($('#flt-report-memo') && $('#flt-report-memo').value || '').trim();
  const reasonType = ST.reportReason || 'ai_mismatch';
  const reasonLabel = REPORT_REASON_LABELS[reasonType] || reasonType;
  const snapshot = buildBlackboxSnapshot();
  const payload = {
    action: 'report_issue',
    reasonType,
    reasonLabel,
    memo,
    blackbox_snapshot: snapshot
  };

  if (btn) { btn.disabled = true; btn.textContent = '⏳ 1초 제보를 전송하고 있어요…'; }
  if (statusEl) { statusEl.hidden = true; statusEl.classList.remove('err'); }

  const proxyUrl = getProxyUrl();
  let res = null;
  try {
    if (proxyUrl) {
      res = await Toss.reportIssue(proxyUrl, payload);
    } else {
      res = { ok: true, simulated: true, sheetName: '파트너제보함' };
    }
    if (res && res.ok === false) {
      throw new Error(res.error || '전송 실패');
    }
    if ($('#flt-report-memo')) $('#flt-report-memo').value = '';
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = '✅ 제보가 접수되었습니다! 현재 화면·업종 정보가 자동 전달되어 빠르게 개선할게요.';
    }
    showBotToast('✅ 1초 제보가 접수되었어요! 감사합니다.');
    return { ok: true, payload, response: res };
  } catch (err) {
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.classList.add('err');
      statusEl.textContent = '⚠️ 전송 중 일시적 오류가 발생했어요: ' + (err.message || err);
    }
    return { ok: false, payload, error: err.message || String(err) };
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🚀 1초 제보 보내기'; }
  }
}

/* ═══════════════ STEP 4: 브랜드 디자인 재료 수집 (로고 · 컬러 · 실사 최대 3장) ═══════════════ */
function normalizeValidHex(hex, fallback) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  return m ? ('#' + m[1].toUpperCase()) : (fallback || '#182232');
}

function applyBrandColorTheme(id, label, primary, secondary, isCustom) {
  const safePrimary = normalizeValidHex(primary, '#182232');
  ST.brandAssets.colorThemeId = id;
  ST.brandAssets.colorThemeLabel = label;
  ST.brandAssets.primaryColor = safePrimary;
  ST.brandAssets.secondaryColor = secondary || computeSoftBgFromHex(safePrimary);
  ST.brandAssets.isCustomColor = !!isCustom;
}

function computeSoftBgFromHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#F6F7F9';
  const n = parseInt(m[1], 16);
  const r = Math.round(((n >> 16) & 255) * 0.06 + 255 * 0.94);
  const g = Math.round(((n >> 8) & 255) * 0.06 + 255 * 0.94);
  const b = Math.round((n & 255) * 0.06 + 255 * 0.94);
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

// 캔버스 기반 클라이언트 이미지 압축 (긴 변 최대 maxSide px, JPEG quality — 휴대폰 고화질 사진 150~250KB 경량화)
function compressImageOnCanvas(file, maxWidth, quality, keepAlphaPng) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error('이미지 파일만 첨부할 수 있어요.'));
    const maxSide = Number(maxWidth) || 1280;
    const baseQuality = (typeof quality === 'number' && quality > 0 && quality <= 1) ? quality : 0.82;
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('파일을 읽지 못했어요.'));
    reader.onload = ev => {
      const img = new Image();
      img.onerror = () => reject(new Error('이미지를 불러오지 못했어요.'));
      img.onload = () => {
        let w = img.naturalWidth || maxSide;
        let h = img.naturalHeight || maxSide;
        const longEdge = Math.max(w, h);
        if (longEdge > maxSide) {
          const ratio = maxSide / longEdge;
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (!keepAlphaPng) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = keepAlphaPng ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', baseQuality);
        // 로고 PNG가 너무 크면 JPEG 0.85로 경량화
        if (keepAlphaPng && dataUrl.length > 220000) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          dataUrl = c.toDataURL('image/jpeg', 0.85);
        } else if (!keepAlphaPng && dataUrl.length > 340000) {
          const stepQs = [0.74, 0.66, 0.58];
          for (let qi = 0; qi < stepQs.length; qi++) {
            const candidate = c.toDataURL('image/jpeg', stepQs[qi]);
            if (candidate && candidate.length < dataUrl.length) {
              dataUrl = candidate;
            }
            if (dataUrl.length <= 340000) break;
          }
        }

        // 로고 대표 컬러 및 AI 추천 팔레트 최대 3색 추출 (채도가 있는 어두운~중간 톤 픽셀 클러스터링)
        let dominantHex = '';
        let dominantPalette = [];
        if (keepAlphaPng) {
          try {
            const d = ctx.getImageData(0, 0, w, h).data;
            let rSum = 0, gSum = 0, bSum = 0, cnt = 0;
            const buckets = {};
            for (let i = 0; i < d.length; i += 16) {
              const a = d[i + 3], r = d[i], g = d[i + 1], b = d[i + 2];
              if (a < 180) continue;
              if (r > 235 && g > 235 && b > 235) continue; // 흰 배경 제외
              rSum += r; gSum += g; bSum += b; cnt++;
              const bk = (r >> 5) + '_' + (g >> 5) + '_' + (b >> 5);
              if (!buckets[bk]) buckets[bk] = { r: 0, g: 0, b: 0, c: 0 };
              buckets[bk].r += r; buckets[bk].g += g; buckets[bk].b += b; buckets[bk].c++;
            }
            if (cnt > 5) {
              const rr = Math.round(rSum / cnt), gg = Math.round(gSum / cnt), bb = Math.round(bSum / cnt);
              dominantHex = '#' + [rr, gg, bb].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
              const topBuckets = Object.keys(buckets)
                .map(k => buckets[k])
                .sort((a, b) => b.c - a.c)
                .slice(0, 6)
                .map(bk => {
                  const br = Math.round(bk.r / bk.c), bg = Math.round(bk.g / bk.c), bb2 = Math.round(bk.b / bk.c);
                  return '#' + [br, bg, bb2].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
                });
              dominantPalette = dominantHex ? [dominantHex] : [];
            }
          } catch (e) {}
        }

        const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
        resolve({ dataUrl, kb, dominantHex, dominantPalette });
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// [레거시 보존] 기존 4번 카드 고정 슬롯 라벨('대표' 단어 오해 방지로 중립 명칭 적용; SHOW_FINAL_STEP_PHOTO_CARD=false로 기본 숨김)
// const PHOTO_SLOT_LABELS_LEGACY = [
//   { idx: 0, title: '1번 · 대표 메인', sub: 'Hero · 썸네일' },
//   { idx: 1, title: '2번 · 혜택/자료', sub: '3단 솔루션' },
//   { idx: 2, title: '3번 · 현장/신뢰', sub: '4단 신뢰증거' }
// ];
const PHOTO_SLOT_LABELS = [
  { idx: 0, title: '1번 · 메인/배경', sub: 'Hero · 썸네일' },
  { idx: 1, title: '2번 · 혜택/자료', sub: '3단 솔루션' },
  { idx: 2, title: '3번 · 현장/신뢰', sub: '4단 신뢰증거' }
];

function shortLine(text, max) {
  const s = toCleanDisplayText(text, '').replace(/\s+/g, ' ').trim();
  if (!s) return '미입력';
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function resolveAbsoluteProposalUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  try {
    return new URL(s, window.location.href).href;
  } catch (e) {
    return s;
  }
}

async function copyTextToClipboard(text) {
  const value = String(text || '');
  if (!value) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch (e) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', 'readonly');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return !!ok;
  } catch (e) {
    return false;
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
 * V4.0~V4.4.1 통합 컨트롤러
 *  - 자유 이야기 브레인 덤프 + AI 컨설팅 브리핑 + 5단 코스 자동 초안 채움 & 빈칸 점프
 *  - 유료 파트너 전용 단발·시리즈 메시지 퀵 모드 (3단계 1분 완성)
 *  - PC 데스크톱(>=1024px) 좌측 정적 서브 안내판 & 모바일 1줄 훅-반전 패널 (맞춤 프로그램 안내)
 * ═══════════════════════════════════════════════════════════════════════════ */

/* ── V4.0 Phase 3: 자유 이야기 보드 (예시 칩 · AI 컨설팅 브리핑 · 5단 코스 자동 초안 채움 & 빈칸 점프) ── */
const BRAIN_DUMP_EXAMPLES = [
  {
    title: '🏋️ 로컬 매장 · PT 체험 방문 & 예약 신청',
    text: '3040 직장인 대상으로 6주 체형 교정 무료체험 방문 예약을 받고 싶어요. 신청할 때 관심 부위(거북목 / 복부 / 하체)를 고르게 하고, 방문 후 정규 등록으로 이어지게 만들고 싶어요.'
  },
  {
    title: '🩺 센터 · 병의원 정밀 상담 & 진단 문의',
    text: '말이 늦거나 발달이 걱정되어 고민하는 영유아 부모님께 무료 발달 관찰 체크리스트를 안내하고, 부담 없이 1:1 정밀 상담 예약까지 연결하고 싶어요.'
  },
  {
    title: '🍎 산지직송 과일 사전예약 & 단골 재구매',
    text: '햇부사 사과 수확 알림을 기다리는 고객에게 가정용 5kg·선물세트 사전예약 주문을 받고, 단골 재구매로 이어지게 하고 싶습니다.'
  }
];

/* ═══════════════════════════════════════════════════════════════════════
   V4.3 고마워(공식 로고) + KGM '렉스' 2단 분리 채팅창(#chat-stream) & 바텀 시트(#bottom-action-sheet)
   - Phase A: 열린 주관식 컨설팅 & 캠페인 방향 확정 (수정·보완 반복 지원)
   - Phase B: 5단계(1/5 ~ 5/5) 전원 객관식 추천 보기 선택 + 선택한 보기 바탕 수정(Pick-and-Edit)
   - Quick Mode: 유료 파트너 단발·시리즈 퀵 세팅도 동일 KGM 채팅+바텀 시트 톤 유지
   ═══════════════════════════════════════════════════════════════════════ */


function formatKoreanDateCapsule() {
  const now = new Date();
  const days = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
  return now.getFullYear() + '년 ' + (now.getMonth() + 1) + '월 ' + now.getDate() + '일 ' + days[now.getDay()];
}


function formatKoreanTimeNow() {
  const now = new Date();
  const h = now.getHours();
  const m = String(now.getMinutes()).padStart(2, '0');
  const ampm = h < 12 ? '오전' : '오후';
  const h12 = h % 12 === 0 ? 12 : (h % 12);
  return ampm + ' ' + h12 + ':' + m;
}

function formatGomawarHtml(md) {
  let s = esc(String(md == null ? '' : md));
  s = s.replace(/\*\*([^*]+)\*\*/g, '<span class="kw-accent">$1</span>');
  s = s.replace(/\n/g, '<br>');
  return s;
}

function isV105FocusCardActive() {
  try {
    if (ST && ST.stage === 'blueprint') return true;
    const cs = $('#chat-stream');
    if (cs && cs.classList && cs.classList.contains('is-v105-focus-canvas')) return true;
    const v = ST && ST.v90;
    if (v && (v.persuasionActive || v.linkSummaryGateLocked || v.step1ReverseMode || v.contextualFuelLoading)) {
      return true;
    }
  } catch (e) {}
  return false;
}

function resetActiveStageScrollTop() {
  const applyTop = () => {
    try {
      const targets = [
        $('#chat-stream'),
        $('#stage-chat'),
        $('#stage-viewport'),
        $('#stage-blueprint'),
        document.scrollingElement,
        document.documentElement,
        document.body
      ];
      targets.forEach(el => {
        if (el && typeof el.scrollTop === 'number') el.scrollTop = 0;
      });
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo(0, 0);
      }
    } catch (e) {}
  };
  applyTop();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(applyTop);
  }
}

function scrollChatToBottom() {
  if (isV105FocusCardActive()) {
    const csFocus = $('#chat-stream');
    if (csFocus) csFocus.scrollTop = 0;
    return;
  }
  const cs = $('#chat-stream');
  if (!cs) return;
  const go = () => {
    if (!cs) return;
    if (isV105FocusCardActive()) {
      cs.scrollTop = 0;
      return;
    }
    if (typeof cs.scrollTo === 'function') {
      try {
        cs.scrollTo({ top: cs.scrollHeight, behavior: 'smooth' });
        return;
      } catch (e) {}
    }
    cs.scrollTop = cs.scrollHeight;
  };
  go();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(go);
  }
}

/* ── V4.3.1 글자 수 비례 KGM 타이핑·읽기 호흡 & 바텀 시트 지연 슬라이드 업 엔진 ── */
let chatSeqId = 0;
const activeChatTimers = new Set();

function scalePacingMs(ms) {
  const n = Math.max(0, Math.round(Number(ms) || 0));
  if (typeof window !== 'undefined' && window.__GMT_FAST_CHAT === true) {
    return n <= 0 ? 0 : Math.min(28, Math.max(8, Math.round(n * 0.02)));
  }
  return n;
}

function getPlainBubbleLength(html) {
  return String(html == null ? '' : html)
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/gi, '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, '')
    .length;
}

function calcBubblePacing(bubbles) {
  const list = Array.isArray(bubbles) ? bubbles.filter(Boolean) : (bubbles ? [bubbles] : []);
  const lengths = list.map(getPlainBubbleLength);
  const steps = lengths.map((currPlainLen, idx) => {
    if (idx === 0) {
      const firstTypingMs = Math.min(1500, Math.max(750, 600 + currPlainLen * 18));
      return {
        index: 0,
        currPlainLen,
        prevPlainLen: 0,
        preDotsPauseMs: 0,
        dotsMs: firstTypingMs,
        firstTypingMs
      };
    }
    const prevPlainLen = lengths[idx - 1];
    const prevReadMs = Math.min(2100, Math.max(650, prevPlainLen * 32));
    const currTypeMs = Math.min(700, Math.max(250, currPlainLen * 12));
    const nextDotsMs = Math.min(2600, Math.max(950, prevReadMs + currTypeMs));
    return {
      index: idx,
      currPlainLen,
      prevPlainLen,
      preDotsPauseMs: 280,
      prevReadMs,
      currTypeMs,
      dotsMs: nextDotsMs,
      nextDotsMs
    };
  });
  const lastPlainLen = lengths.length ? lengths[lengths.length - 1] : 0;
  const sheetDelayMs = lengths.length
    ? Math.min(1500, Math.max(550, 400 + lastPlainLen * 24))
    : 0;
  return {
    lengths,
    steps,
    lastPlainLen,
    sheetDelayMs
  };
}

function scheduleChatTimer(fn, ms) {
  const id = setTimeout(() => {
    activeChatTimers.delete(id);
    fn();
  }, ms);
  activeChatTimers.add(id);
  return id;
}

function isBlankBubbleHtml(html) {
  if (html === null || html === undefined) return true;
  const raw = typeof html === 'object' && html !== null ? String(html.html || '') : String(html);
  const plain = raw
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/gi, '')
    .replace(/\s+/g, '')
    .trim();
  return plain.length === 0;
}

function cleanupEmptyBotGroups(container) {
  const cs = container || $('#chat-stream');
  if (!cs) return 0;
  let removed = 0;
  $$('.chat-bot-group', cs).forEach(grp => {
    const hasBubble = !!grp.querySelector('.chat-bubble-line');
    const hasDots = !!grp.querySelector('.chat-typing-dots');
    if (!hasBubble && !hasDots) {
      if (grp.parentNode) grp.parentNode.removeChild(grp);
      removed++;
    }
  });
  return removed;
}

const activeChatResolvers = new Set();

function cancelActiveChatSequence() {
  chatSeqId++;
  ST.chatSeq = chatSeqId;
  activeChatTimers.forEach(id => clearTimeout(id));
  activeChatTimers.clear();
  activeChatResolvers.forEach(fn => { try { fn(false); } catch (e) {} });
  activeChatResolvers.clear();
  if (typeof kgmChatTimers === 'object' && kgmChatTimers) {
    Object.keys(kgmChatTimers).forEach(k => {
      if (Array.isArray(kgmChatTimers[k])) kgmChatTimers[k].forEach(id => clearTimeout(id));
      delete kgmChatTimers[k];
    });
  }
  const cs = $('#chat-stream');
  if (cs) {
    $$('.chat-typing-dots', cs).forEach(el => {
      const parentGrp = el.closest ? el.closest('.chat-bot-group') : null;
      if (el.parentNode) el.parentNode.removeChild(el);
      if (parentGrp && !parentGrp.querySelector('.chat-bubble-line') && parentGrp.parentNode) {
        parentGrp.parentNode.removeChild(parentGrp);
      }
    });
    cleanupEmptyBotGroups(cs);
  }
}

function hideBottomSheet() {
  const sh = $('#bottom-action-sheet');
  if (!sh) return;
  sh.classList.add('is-sheet-hidden', 'is-sheet-collapsed');
  sh.setAttribute('aria-hidden', 'true');
}

function revealBottomSheet(immediate) {
  const sh = $('#bottom-action-sheet');
  if (!sh) return;
  sh.removeAttribute('aria-hidden');
  if (immediate || (typeof window !== 'undefined' && window.__GMT_FAST_CHAT === true)) {
    sh.classList.remove('is-sheet-collapsed', 'is-sheet-hidden');
    if (isV105FocusCardActive()) resetActiveStageScrollTop();
    else scrollChatToBottom();
    syncFloatingButtonPosition();
    return;
  }
  const wasHidden = sh.classList.contains('is-sheet-collapsed') || sh.classList.contains('is-sheet-hidden');
  if (!wasHidden) {
    if (isV105FocusCardActive()) resetActiveStageScrollTop();
    else scrollChatToBottom();
    syncFloatingButtonPosition();
    return;
  }
  sh.classList.remove('is-sheet-collapsed');
  sh.classList.add('is-sheet-hidden');
  void sh.offsetHeight;
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      sh.classList.remove('is-sheet-hidden');
      if (isV105FocusCardActive()) resetActiveStageScrollTop();
      else scrollChatToBottom();
      syncFloatingButtonPosition();
    });
  } else {
    sh.classList.remove('is-sheet-hidden');
    if (isV105FocusCardActive()) resetActiveStageScrollTop();
    else scrollChatToBottom();
    syncFloatingButtonPosition();
  }
}

function resetChatStream() {
  cancelActiveChatSequence();
  ST.chatInitialized = false;
  const cs = $('#chat-stream');
  if (cs) cs.innerHTML = '';
  const sh = $('#bottom-action-sheet');
  if (sh) {
    sh.innerHTML = '';
    hideBottomSheet();
  }
}

function ensureChatDateCapsule() {
  const cs = $('#chat-stream');
  if (!cs) return;
  if (!cs.querySelector('.chat-date-pill')) {
    const pill = document.createElement('div');
    pill.className = 'chat-date-pill';
    pill.textContent = formatKoreanDateCapsule();
    cs.appendChild(pill);
  }
}

function appendUserChatBubble(text) {
  const cs = $('#chat-stream');
  if (!cs || !String(text || '').trim()) return null;
  ensureChatDateCapsule();
  const row = document.createElement('div');
  row.className = 'chat-user-row';
  row.innerHTML =
    '<span class="chat-time">' + esc(formatKoreanTimeNow()) + '</span>' +
    '<div class="chat-user-bubble">' + esc(String(text).trim()).replace(/\n/g, '<br>') + '</div>';
  cs.appendChild(row);
  scrollChatToBottom();
  return row;
}

function appendBotChatSequence(bubbles, opts) {
  opts = opts || {};
  const rawList = Array.isArray(bubbles) ? bubbles : [bubbles];
  const list = rawList
    .map(item => {
      if (item && typeof item === 'object' && typeof item.html === 'string') {
        return { html: item.html, className: item.className || '' };
      }
      return { html: String(item == null ? '' : item), className: '' };
    })
    .filter(item => !isBlankBubbleHtml(item.html));
  const cs = $('#chat-stream');
  if (!cs || !list.length) return Promise.resolve(true);
  if (!opts.skipDateCapsule) ensureChatDateCapsule();

  cancelActiveChatSequence();
  const mySeq = chatSeqId;
  if (!opts.keepSheet) hideBottomSheet();

  const pacing = calcBubblePacing(list.map(x => x.html));
  const isInstant = !!opts.instant;

  const grp = document.createElement('div');
  grp.className = 'chat-bot-group';
  grp.innerHTML =
    '<div class="chat-bot-avatar" aria-hidden="true">' + getManagerAvatarSvg(36) + '</div>' +
    '<div class="chat-bot-col">' +
      '<div class="chat-bot-name">고마워</div>' +
    '</div>';
  cs.appendChild(grp);
  const col = grp.querySelector('.chat-bot-col');
  scrollChatToBottom();

  return new Promise(resolve => {
    let settled = false;
    const settle = val => {
      if (settled) return;
      settled = true;
      activeChatResolvers.delete(settle);
      if (!val && !grp.querySelector('.chat-bubble-line') && grp.parentNode) {
        grp.parentNode.removeChild(grp);
      }
      resolve(val);
    };
    activeChatResolvers.add(settle);
    let idx = 0;

    function abortIfStale() {
      if (chatSeqId !== mySeq) {
        settle(false);
        return true;
      }
      return false;
    }

    function finishSequence() {
      if (abortIfStale()) return;
      cleanupEmptyBotGroups(cs);
      const rawSheetDelay = (isInstant || opts.skipSheetDelay) ? 0 : pacing.sheetDelayMs;
      const waitMs = scalePacingMs(rawSheetDelay);
      if (waitMs <= 0) {
        settle(true);
        return;
      }
      scheduleChatTimer(() => {
        if (abortIfStale()) return;
        settle(true);
      }, waitMs);
    }

    function appendBubbleLine(item, isLast) {
      if (isBlankBubbleHtml(item && item.html)) return;
      const line = document.createElement('div');
      line.className = 'chat-bubble-line';
      const extraCls = item.className ? (' ' + item.className) : '';
      line.innerHTML =
        '<div class="chat-bot-bubble' + extraCls + '">' + item.html + '</div>' +
        (isLast ? '<span class="chat-time">' + esc(formatKoreanTimeNow()) + '</span>' : '');
      col.appendChild(line);
      scrollChatToBottom();
    }

    function showNext() {
      if (abortIfStale()) return;
      if (idx >= list.length) {
        finishSequence();
        return;
      }

      const curIdx = idx;
      const isLast = (curIdx === list.length - 1);
      const itemObj = list[curIdx];
      const step = pacing.steps[curIdx];
      idx++;

      if (isInstant) {
        appendBubbleLine(itemObj, isLast);
        showNext();
        return;
      }

      const prePauseMs = scalePacingMs(step ? step.preDotsPauseMs : 0);
      const dotsMs = scalePacingMs(step ? step.dotsMs : 950);

      function renderDotsThenBubble() {
        if (abortIfStale()) return;
        const dots = document.createElement('div');
        dots.className = 'chat-typing-dots';
        dots.setAttribute('aria-hidden', 'true');
        dots.innerHTML = '<span></span><span></span><span></span>';
        col.appendChild(dots);
        scrollChatToBottom();

        scheduleChatTimer(() => {
          if (dots.parentNode) dots.parentNode.removeChild(dots);
          if (abortIfStale()) return;
          appendBubbleLine(itemObj, isLast);
          showNext();
        }, dotsMs);
      }

      if (prePauseMs > 0) {
        scheduleChatTimer(renderDotsThenBubble, prePauseMs);
      } else {
        renderDotsThenBubble();
      }
    }
    showNext();
  });
}



const MAX_SERIES_ITEMS = 3;

function pad2Series(n) {
  return String(Math.max(0, Number(n) || 0)).padStart(2, '0');
}

function recalcFollowUpCumulativeDays() {
  let cum = 0;
  ST.followUpSeries = (Array.isArray(ST.followUpSeries) ? ST.followUpSeries : []).slice(0, MAX_SERIES_ITEMS).map((item, idx) => {
    const off = Math.max(1, Math.min(365, parseInt(item.offsetDays, 10) || 1));
    cum += off;
    const hr = Math.max(8, Math.min(21, parseInt(item.hour !== undefined ? item.hour : 9, 10) || 9));
    const mn = Math.max(0, Math.min(50, Math.floor((parseInt(item.minute !== undefined ? item.minute : 0, 10) || 0) / 10) * 10));
    return Object.assign({}, item, {
      stepOrder: idx + 2,
      offsetDays: off,
      cumulativeDays: cum,
      hour: hr,
      minute: mn,
      time24: pad2Series(hr) + ':' + pad2Series(mn),
      target: item.target || '모두'
    });
  });
  return ST.followUpSeries;
}

function buildFollowUpSummaryString() {
  if (!ST.followUpEnabled || !Array.isArray(ST.followUpSeries) || !ST.followUpSeries.length) {
    return '신청 후 며칠뒤 자동발송 안 보냄 (건너뛰기)';
  }
  recalcFollowUpCumulativeDays();
  return ST.followUpSeries.map((item, i) =>
    (i + 1) + '차: 신청 ' + item.cumulativeDays + '일 후(' + pad2Series(item.hour) + ':' + pad2Series(item.minute) + ') ' +
    shortLine(item.message || item.title || '후속 메시지', 26)
  ).join(' / ');
}

function buildScheduledSummaryString() {
  if (!ST.scheduledEnabled || !Array.isArray(ST.scheduledSeries) || !ST.scheduledSeries.length) {
    return '특정 날짜 지정 발송 안 보냄 (건너뛰기)';
  }
  return ST.scheduledSeries.map((item, i) =>
    (i + 1) + '차: ' + item.date + ' ' + item.time + ' — ' + shortLine(item.message || item.title || '예약 메시지', 24)
  ).join(' / ');
}

function getManagerAvatarSvg(size) {
  const s = Number(size) || 36;
  return '<img src="assets/gomawar-logo.png" alt="고마워" class="gmt-logo-img" width="' + s + '" height="' + s + '">';
}

function mountManagerAvatars() {
  const hdrAv = $('#hdr-manager-avatar');
  if (hdrAv) hdrAv.innerHTML = getManagerAvatarSvg(36);
  $$('[data-manager-avatar]').forEach(el => {
    const sz = Number(el.dataset.managerAvatar) || 36;
    el.innerHTML = getManagerAvatarSvg(sz);
  });
}

function triggerGomawarLogoAnim(logoEl) {
  if (!logoEl) return;
  logoEl.classList.remove('is-greeting');
  try { void logoEl.offsetWidth; } catch (e) {}
  logoEl.classList.add('is-greeting');
}

let introAct2Timer = null;
let introTypingTimer = null;
let introRevealTimer = null;
function playIntroBubbleTyping() {
  const gate = $('#auth-gate');
  const bubble = $('#rex-intro-bubble');
  if (introAct2Timer) { clearTimeout(introAct2Timer); introAct2Timer = null; }
  if (introTypingTimer) { clearTimeout(introTypingTimer); introTypingTimer = null; }
  if (introRevealTimer) { clearTimeout(introRevealTimer); introRevealTimer = null; }

  if (!INTERVIEW_FEATURE_FLAGS.SHOW_INTRO_SECTION) {
    if (gate) {
      gate.classList.remove('is-intro-staging', 'is-intro-act1');
      gate.classList.add('is-intro-ready');
    }
    return;
  }

  // 1막 (0.0s): 80px 고마워 로고 먼저 등장 + 오른쪽 눈 윙크 ➔ 손바닥 인사 흔들기
  triggerGomawarLogoAnim($('#rex-intro-avatar'));
  if (!bubble) return;

  bubble.classList.add('is-typing');
  if (gate) {
    gate.classList.add('is-intro-staging', 'is-intro-act1');
    gate.classList.remove('is-intro-ready');
  }

  // 2막 (0.35s): 말풍선 열리며 짧은 타이핑 점(··· 0.25s) ➔ 0.60s 자기소개 노출
  // 3막 (0.85s): 메인 타이틀 + 2단계 카드 + 1줄 카카오 시작 버튼 부드럽게 페이드업 (총 ~1.3s 호흡, 비차단)
  const act2Ms = scalePacingMs(350);
  const typingDotsMs = scalePacingMs(250);
  const act3DelayMs = scalePacingMs(250);

  introAct2Timer = setTimeout(() => {
    if (gate) gate.classList.remove('is-intro-act1');
    introAct2Timer = null;
    introTypingTimer = setTimeout(() => {
      bubble.classList.remove('is-typing');
      introTypingTimer = null;
      introRevealTimer = setTimeout(() => {
        if (gate) {
          gate.classList.remove('is-intro-staging');
          gate.classList.add('is-intro-ready');
        }
        introRevealTimer = null;
      }, act3DelayMs);
    }, typingDotsMs);
  }, act2Ms);
}

const kgmChatTimers = {};
function playKgmChatTyping(stageKey) {
  const key = String(stageKey || '');
  const block = document.querySelector('.kgm-chat-block[data-kgm-chat="' + key + '"]');
  if (!block) return;
  if (kgmChatTimers[key]) {
    kgmChatTimers[key].forEach(id => clearTimeout(id));
    delete kgmChatTimers[key];
  }

  const col = block.querySelector('.kgm-chat-col');
  const typingEl = block.querySelector('.kgm-typing-bubble');
  const bubbles = Array.from(block.querySelectorAll('.kgm-bubble')).filter(el => !el.hidden);
  if (!bubbles.length) return;

  const mySeq = chatSeqId;
  const pacing = calcBubblePacing(bubbles.map(el => el.innerHTML));
  const timers = [];
  kgmChatTimers[key] = timers;

  // 모든 말풍선 숨김 후 첫 번째 말풍선부터 글자 수 비례 순차 등장
  bubbles.forEach(el => el.classList.add('is-seq-hidden'));
  block.classList.remove('is-typing');

  let idx = 0;
  function runNext() {
    if (chatSeqId !== mySeq) return;
    if (idx >= bubbles.length) {
      if (typingEl) typingEl.style.display = 'none';
      return;
    }
    const curIdx = idx;
    const targetEl = bubbles[curIdx];
    const step = pacing.steps[curIdx];
    idx++;

    const preMs = scalePacingMs(step ? step.preDotsPauseMs : 0);
    const dotsMs = scalePacingMs(step ? step.dotsMs : 950);

    function showDots() {
      if (chatSeqId !== mySeq) return;
      if (typingEl && col) {
        col.insertBefore(typingEl, targetEl);
        typingEl.style.display = 'inline-flex';
      }
      const t2 = setTimeout(() => {
        if (chatSeqId !== mySeq) return;
        if (typingEl) typingEl.style.display = 'none';
        targetEl.classList.remove('is-seq-hidden');
        runNext();
      }, dotsMs);
      timers.push(t2);
    }

    if (preMs > 0) {
      const t1 = setTimeout(showDots, preMs);
      timers.push(t1);
    } else {
      showDots();
    }
  }
  runNext();
}

function highlightQuestionKeywords(html, qNum) {
  let out = String(html || '');
  if (!out || out.indexOf('kw-accent') !== -1) return out;
  const kwByQ = {
    1: ['신청페이지', '핵심 혜택', '어떤 고객', '무엇을 알리고'],
    2: ['신청질문', '객관식 질문', '질문', '유형'],
    3: ['첫 알림톡', '신청 즉시', '접수 확인'],
    4: ['며칠 뒤', '후속 광고', '자동 발송', '자동 카톡'],
    5: ['특정 날짜', '날짜·시각', '정각', '날짜지정']
  };
  const list = kwByQ[qNum] || ['핵심', '맞춤'];
  let hits = 0;
  for (let i = 0; i < list.length && hits < 2; i++) {
    const kw = list[i];
    if (out.indexOf(kw) !== -1) {
      out = out.replace(kw, '<span class="kw-accent">' + kw + '</span>');
      hits++;
    }
  }
  return out;
}

function toggleMobileHookPanel(forceOpen) {
  const wrap = $('#mobile-hook-wrap');
  const scrim = $('#mobile-hook-scrim');
  const btn = $('#btn-mobile-hook-toggle');
  if (!wrap) return false;
  const next = forceOpen === undefined ? !wrap.classList.contains('is-open') : !!forceOpen;
  wrap.classList.toggle('is-open', next);
  if (scrim) scrim.classList.toggle('is-open', next);
  if (btn) btn.setAttribute('aria-expanded', next ? 'true' : 'false');
  return next;
}

function initPcShowcase() {
  mountManagerAvatars();
  const hookToggle = $('#btn-mobile-hook-toggle');
  const hookScrim = $('#mobile-hook-scrim');
  const hookConsult = $('#btn-mobile-hook-consult');
  const pcNoteBtn = $('#btn-pc-custom-note');
  if (hookToggle) hookToggle.onclick = () => toggleMobileHookPanel();
  if (hookScrim) hookScrim.onclick = () => toggleMobileHookPanel(false);
  if (hookConsult) {
    hookConsult.onclick = () => {
      toggleMobileHookPanel(false);
      openCustomConsultFromPcShowcase();
    };
  }
  if (pcNoteBtn) {
    pcNoteBtn.onclick = () => openCustomConsultFromPcShowcase();
  }
  const introAvatar = $('#rex-intro-avatar');
  if (introAvatar) {
    introAvatar.onclick = () => triggerGomawarLogoAnim(introAvatar);
    introAvatar.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerGomawarLogoAnim(introAvatar);
      }
    };
  }
  playIntroBubbleTyping();
}


/* ═══════════════════════════════════════════════════════════════════════════
 * [V10.5-3 과제 1·2·3·4] 사전 워밍업 · 백그라운드 시드 선조립 · 4슬롯 경량 압축 업로더
 *   · 유료회원 독립 Step 5 (#ib-focus-step5-visuals) + 이전 로고·프로필 1클릭 재사용
 *   · 가망고객 응모 완료 직후 & 허브 공용 4슬롯 모달 (#ib-visual-asset-uploader-modal)
 * ═══════════════════════════════════════════════════════════════════════════ */
const V105_SAVED_VISUAL_CACHE_KEY = 'gmt_v105_saved_visual_assets_v1';
const V1052_HUB_DRAFTS_KEY_PREFIX = 'gmt_hub_drafts_';
const V1052_HUB_SUBMITS_KEY_PREFIX = 'gmt_hub_submits_';
const V1052_HUB_VISUALS_KEY_PREFIX = 'gmt_hub_visuals_';

function normalizeAccountPhoneDigits(rawPhone) {
  const raw = String(rawPhone === null || rawPhone === undefined ? '' : rawPhone).trim();
  if (!raw) return '';
  let digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (/^\+?\s*82/.test(raw) || digits.indexOf('8210') === 0) {
    digits = digits.replace(/^82/, '');
  }
  if (digits.charAt(0) !== '0') digits = '0' + digits;
  if (digits.length < 10 || digits.length > 11) return '';
  if (digits === '01000000000' || /^0+$/.test(digits)) return '';
  return digits;
}

function getCurrentAccountIdentity() {
  const u = (ST && ST.user && typeof ST.user === 'object') ? ST.user : {};
  const p = (ST && ST.partnerInfo && typeof ST.partnerInfo === 'object') ? ST.partnerInfo : {};
  const rawKakao = String(u.kakao_user_id || u.kakaoId || p.kakao_user_id || p.kakaoId || '').trim();
  const kakaoId = (rawKakao && rawKakao !== 'ADMIN_LOCAL_TEST') ? rawKakao : '';
  const rawPhone = u.phone || p.phone || (ST && ST.channelLink && ST.channelLink.applicant_phone) || '';
  const phoneDigits = normalizeAccountPhoneDigits(rawPhone);
  const scopeRaw = kakaoId || phoneDigits || (rawKakao || '');
  const storageScope = scopeRaw ? scopeRaw.replace(/[^a-zA-Z0-9_-]/g, '') : 'guest';
  return {
    kakaoId: kakaoId || rawKakao,
    phoneDigits: phoneDigits,
    scope: scopeRaw,
    storageScope: storageScope,
    isAuthenticated: !!(kakaoId || phoneDigits || rawKakao)
  };
}

function getScopedHubDraftsKey(acctOpt) {
  const acct = acctOpt || getCurrentAccountIdentity();
  return V1052_HUB_DRAFTS_KEY_PREFIX + (acct.storageScope || 'guest');
}

function getScopedHubSubmitsKey(acctOpt) {
  const acct = acctOpt || getCurrentAccountIdentity();
  return V1052_HUB_SUBMITS_KEY_PREFIX + (acct.storageScope || 'guest');
}

function getScopedVisualAssetsKey(acctOpt) {
  const acct = acctOpt || getCurrentAccountIdentity();
  return V1052_HUB_VISUALS_KEY_PREFIX + (acct.storageScope || 'guest');
}

// [V10.5.2] 소유자 엄격 매칭: 성함(userName)·브랜드명 단독 매칭 전면 금지, kakaoId 또는 phoneDigits 일치만 허용
function doesHubItemBelongToAccount(item, acctOpt, optsOpt) {
  if (!item || typeof item !== 'object') return false;
  const opts = optsOpt || {};
  const acct = acctOpt || getCurrentAccountIdentity();
  const cKakao = String(acct.kakaoId || '').trim();
  const cPhone = normalizeAccountPhoneDigits(acct.phoneDigits || '');

  const iKakao = String(item.ownerKakaoId || item.kakaoId || item.kakao_user_id || '').trim();
  const iPhone = normalizeAccountPhoneDigits(item.ownerPhoneDigits || item.ownerPhone || item.phone || '');

  if (opts.allowServerTeamShared && item.teamShared === true) {
    return true;
  }

  if (cKakao || cPhone) {
    if (!iKakao && !iPhone) {
      return !!opts.allowOwnerlessServerMock;
    }
    if (cKakao && iKakao) {
      return cKakao === iKakao;
    }
    if (cPhone && iPhone) {
      return cPhone === iPhone;
    }
    return false;
  }

  return (!iKakao && !iPhone);
}

function purgeLegacyAndMismatchedLocalCaches(acctOpt) {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      localStorage.removeItem(V104_LOCAL_BLUEPRINT_DRAFTS_KEY);
      localStorage.removeItem(V94_LOCAL_SUBMIT_HISTORY_KEY);
      localStorage.removeItem(V105_SAVED_VISUAL_CACHE_KEY);
    }
  } catch (e) {}
  if (ST && ST.hub && Array.isArray(ST.hub.campaigns) && ST.hub.campaigns.length > 0) {
    const acct = acctOpt || getCurrentAccountIdentity();
    ST.hub.campaigns = ST.hub.campaigns.filter(c => doesHubItemBelongToAccount(c, acct, { allowServerTeamShared: true }));
  }
}


/* ═══════════════════════════════════════════════════════════════════════════
 * [V10.3] 코스트코형 등급 판별 · 일일 무료 슬롯 배지/마감 패널 · 타임머신 ROAS 절감 카드
 *         토스페이먼츠 표준 결제 어댑터 (window.GmtPaymentAdapter) & 멤버십 체크아웃 모달
 * ═══════════════════════════════════════════════════════════════════════════ */
const V103_CHECKOUT_STATE = {
  selectedSku: 'membership_annual',
  source: 'simulator',
  autoResumeSubmit: false,
  busy: false
};

function resolveCurrentV10PlanTier() {
  if (ST.v10PlanTier && (ST.v10PlanTier === 'general' || ST.v10PlanTier === 'membership_monthly' || ST.v10PlanTier === 'membership_annual' || ST.v10PlanTier === 'operator')) {
    return ST.v10PlanTier;
  }
  if (isUnlimitedOperatorQuota(ST.quota)) return 'operator';
  if (Engine && typeof Engine.resolveV10PlanTier === 'function') {
    return Engine.resolveV10PlanTier({
      v10PlanTier: (ST.quota && ST.quota.v10PlanTier) || (ST.user && ST.user.v10PlanTier) || '',
      tier: (ST.quota && ST.quota.tier) || (ST.partnerInfo && ST.partnerInfo.tier) || (ST.user && ST.user.tier) || '',
      plan: (ST.quota && ST.quota.plan) || (ST.user && ST.user.plan) || ''
    });
  }
  const t = normalizeTier((ST.quota && ST.quota.tier) || (ST.partnerInfo && ST.partnerInfo.tier) || '');
  if (t === 'OPERATOR') return 'operator';
  if (t === 'Pro') return 'membership_monthly';
  return 'general';
}

function isInactivePartnerSlotNode(node) {
  if (!node || typeof node !== 'object') return true;
  if (
    node.enabled === false ||
    node.active === false ||
    node.is_active === false ||
    node.isActive === false ||
    node.disabled === true ||
    node.use === false
  ) {
    return true;
  }
  const st = String(node.status || '').trim().toLowerCase();
  return st === 'disabled' || st === 'inactive' || st === 'off' || st === 'deleted';
}

function isImmediateLegacySlotNode(sl) {
  if (!sl || typeof sl !== 'object') return false;
  if (sl.is_immediate === true || sl.isImmediate === true || sl.delay_type === 'immediate' || sl.timing_base === 'after_apply') {
    return true;
  }
  const t = String(sl.timing || sl.label || sl.step_short_label || '').trim();
  return /^(?:IMMEDIATE|INSTANT|AFTER_0_(?:MIN|DAYS?)|바로\s*즉시|신청\s*직후)$/i.test(t);
}

function isLikelyPartnerMessageSlotObject(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const hasNonMsgSchema = Boolean(
    Array.isArray(obj.blocks) ||
    Array.isArray(obj.blocks_1000px) ||
    Array.isArray(obj.questions) ||
    typeof obj.draft_questions === 'string' ||
    typeof obj.draft_copy === 'string' ||
    typeof obj.form_title === 'string' ||
    typeof obj.apply_btn_text === 'string'
  );
  if (hasNonMsgSchema) return false;
  return Boolean(
    Array.isArray(obj.branches) ||
    Array.isArray(obj.branch_pair) ||
    Array.isArray(obj.variants) ||
    classifyPartnerSlotBillingType(obj) !== '' ||
    obj.template_id ||
    obj.alimtalk_template_mode ||
    typeof obj.draft_message === 'string' ||
    obj.send_datetime ||
    obj.send_date ||
    obj.days_after !== undefined ||
    obj.offset_days !== undefined ||
    obj.timing ||
    typeof obj.body === 'string' ||
    typeof obj.body_text_400chars === 'string' ||
    (obj.message && typeof obj.message === 'object')
  );
}

function extractActiveSlotsFromTabContainer(tabVal) {
  if (!tabVal) return { slots: [], isContainer: false };
  if (Array.isArray(tabVal)) {
    return {
      slots: tabVal.filter(el => !isInactivePartnerSlotNode(el) && isLikelyPartnerMessageSlotObject(el)),
      isContainer: true
    };
  }
  if (typeof tabVal !== 'object') return { slots: [], isContainer: false };
  const listCandidates = [tabVal.slots, tabVal.sequence, tabVal.messages, tabVal.items, tabVal.draft_series, tabVal.series];
  for (let i = 0; i < listCandidates.length; i++) {
    if (Array.isArray(listCandidates[i])) {
      if (isInactivePartnerSlotNode(tabVal)) return { slots: [], isContainer: true };
      return {
        slots: listCandidates[i].filter(el => !isInactivePartnerSlotNode(el)),
        isContainer: true
      };
    }
  }
  if (isLikelyPartnerMessageSlotObject(tabVal)) {
    return {
      slots: isInactivePartnerSlotNode(tabVal) ? [] : [tabVal],
      isContainer: true
    };
  }
  return { slots: [], isContainer: false };
}

function resolvePartnerRoasDefaultMode(campaign, state) {
  const c = (campaign && typeof campaign === 'object' && !Array.isArray(campaign)) ? campaign : null;
  const st = (state && typeof state === 'object') ? state : ((typeof ST !== 'undefined' && ST) ? ST : null);
  if (c) {
    const directMode = String(
      c.campaign_recurrence_mode ||
      c.recurrenceMode ||
      c.recurrence_mode ||
      (c.campaign_core_context && c.campaign_core_context.campaign_recurrence_mode) ||
      (c.meta && c.meta.campaign_recurrence_mode) ||
      (c.meta && c.meta.campaign_core_context && c.meta.campaign_core_context.campaign_recurrence_mode) ||
      ''
    ).trim();
    if (directMode === 'evergreen' || directMode === 'one_time') return directMode;

    const a5 = (c.admin_tab4_interval || c.admin_tab5_date)
      ? c
      : ((c.admin_5tabs && typeof c.admin_5tabs === 'object') ? c.admin_5tabs : null);
    const hasLegacyTab5InA5 = Boolean(a5 && (a5.tab5 || a5.tab5_date || a5.tab5_date_messages || a5.tab5_date_alimtalk || a5.admin_tab5));
    const hasLegacyTabsInA5 = Boolean(a5 && (hasLegacyTab5InA5 || a5.tab2 || a5.tab3 || a5.tab4 || Array.isArray(a5.slots)));
    const hasCampaignStructure = Boolean(
      a5 ||
      hasLegacyTabsInA5 ||
      Array.isArray(c.slots) ||
      Array.isArray(c.tab5_date_messages) ||
      Array.isArray(c.tab5_date_series) ||
      (c.tab4_interval_messages && typeof c.tab4_interval_messages === 'object') ||
      (c.tab3_first_alimtalk && typeof c.tab3_first_alimtalk === 'object') ||
      (c.tabs_5_drafts && typeof c.tabs_5_drafts === 'object')
    );
    if (hasCampaignStructure) {
      const hasAdminDateSlots = Boolean(
        a5 && a5.admin_tab5_date &&
        !isInactivePartnerSlotNode(a5.admin_tab5_date) &&
        extractActiveSlotsFromTabContainer(a5.admin_tab5_date).slots.length > 0
      );
      const a5LegTab5 = a5 && (a5.tab5_date || a5.tab5_date_messages || a5.tab5_date_alimtalk || a5.admin_tab5 || a5.tab5);
      const hasA5LegacyDateSlots = Boolean(a5LegTab5 && extractActiveSlotsFromTabContainer(a5LegTab5).slots.length > 0);
      const legDateDisabled = Boolean(c.tab5_date_alimtalk && isInactivePartnerSlotNode(c.tab5_date_alimtalk));
      const legDateArr = Array.isArray(c.tab5_date_messages) ? c.tab5_date_messages : (Array.isArray(c.tab5_date_series) ? c.tab5_date_series : []);
      const hasLegacyDateSlots = !legDateDisabled && legDateArr.some(sl => !isInactivePartnerSlotNode(sl));
      const draftDateObj = c.tabs_5_drafts && c.tabs_5_drafts.tab5_date_alimtalk;
      const hasDraftDateSlots = Boolean(
        draftDateObj &&
        !isInactivePartnerSlotNode(draftDateObj) &&
        Array.isArray(draftDateObj.draft_series) &&
        draftDateObj.draft_series.some(sl => (typeof sl === 'string' && sl.trim()) || (sl && typeof sl === 'object' && !isInactivePartnerSlotNode(sl)))
      );
      const directSlots = Array.isArray(c.slots) ? c.slots : (a5 && Array.isArray(a5.slots) ? a5.slots : []);
      const hasDirectDateSlots = !isInactivePartnerSlotNode(c) && directSlots.some(sl =>
        !isInactivePartnerSlotNode(sl) &&
        Boolean(sl.send_datetime || sl.send_date || sl.date || sl.sourceTab === 'admin_tab5_date')
      );
      return (hasAdminDateSlots || hasA5LegacyDateSlots || hasLegacyDateSlots || hasDraftDateSlots || hasDirectDateSlots) ? 'one_time' : 'evergreen';
    }

    const coreCtx = c.campaign_core_context || (c.meta && c.meta.campaign_core_context) || null;
    if (coreCtx && typeof coreCtx === 'object') {
      if (coreCtx.track_type === 'webinar_event' || coreCtx.desired_customer_action === 'event_attendance' || String(coreCtx.event_datetime || '').trim()) {
        return 'one_time';
      }
    }
  }
  if (st) {
    const stMode = String(
      st.campaignRecurrenceMode ||
      (st.campaignCoreContext && st.campaignCoreContext.campaign_recurrence_mode) ||
      (st.v90 && st.v90.coreDraft && st.v90.coreDraft.campaign_recurrence_mode) ||
      ''
    ).trim();
    if (stMode === 'evergreen' || stMode === 'one_time') return stMode;
  }
  return 'evergreen';
}

function resolvePartnerMemberTier(stateOpt, campaignOpt) {
  const s = (stateOpt && typeof stateOpt === 'object') ? stateOpt : ((typeof ST !== 'undefined' && ST) ? ST : {});
  const se = (s.selfEdit && typeof s.selfEdit === 'object') ? s.selfEdit : {};
  const isPreview = Boolean(se.adminPreview && (se.previewTier || se.previewQuota));
  const u = isPreview ? (se.ownerDisplay || {}) : ((s.user && typeof s.user === 'object') ? s.user : {});
  const p = isPreview ? (se.ownerDisplay || {}) : ((s.partnerInfo && typeof s.partnerInfo === 'object') ? s.partnerInfo : ((s.partner && typeof s.partner === 'object') ? s.partner : {}));
  const q = isPreview ? (se.previewQuota || {}) : ((s.quota && typeof s.quota === 'object') ? s.quota : {});
  const camp = (campaignOpt && typeof campaignOpt === 'object') ? campaignOpt : null;

  const directTier = String(s.memberTier || s.partnerMemberTier || q.memberTier || u.memberTier || '').trim().toLowerCase();
  if (!isPreview && s.isUnlinkedTeaserMode === true && directTier !== 'free' && directTier !== 'paid') {
    return 'prospect';
  }
  if (!isPreview) {
    const isStandaloneSnapshot = Boolean(stateOpt && (typeof ST === 'undefined' || stateOpt !== ST));
    if (s.verified === false) return 'prospect';
    const hasAuth = Boolean(
      s.verified === true ||
      s.userToken ||
      s.partnerToken ||
      u.kakao_user_id ||
      u.kakaoId ||
      u.phone ||
      (isStandaloneSnapshot && (directTier || s.tier || s.plan || s.v10PlanTier || q.tier || q.plan || q.v10PlanTier || u.tier || u.plan || u.v10PlanTier))
    );
    if (!hasAuth) return 'prospect';
  }
  if (directTier === 'prospect' || directTier === 'free' || directTier === 'paid') {
    return directTier;
  }

  const chObj = (s.channelLink && typeof s.channelLink === 'object') ? s.channelLink : null;
  const campChObj = (camp && camp.campaign_core_context && camp.campaign_core_context.kakao_channel_link) || null;
  const hasChannelLink = Boolean(
    (chObj && chObj.admin_email_invited === true && String(chObj.channel_search_id || '').trim()) ||
    (campChObj && campChObj.admin_email_invited === true && String(campChObj.channel_search_id || '').trim()) ||
    u.channelLinked === true ||
    u.memberLinked === true ||
    q.channelLinked === true ||
    s.channelLinked === true
  );
  const explicitlyUnlinked = (u.channelLinked === false || q.channelLinked === false || s.channelLinked === false);

  const explicitQuotaTier = String(q.tier || q.plan || u.tier || u.plan || s.tier || s.plan || '').trim().toLowerCase();
  const isExplicitNonPaidOverride = /^(?:prospect|lead|guest|unlinked|visitor|가망|가망고객|free|free_member|general|starter|무료|무료회원|일반|일반회원)$/.test(explicitQuotaTier);
  const v10Candidate = isExplicitNonPaidOverride
    ? String(s.v10PlanTier || '').trim().toLowerCase()
    : String(s.v10PlanTier || q.v10PlanTier || u.v10PlanTier || '').trim().toLowerCase();

  const primaryRaw = String(
    (isPreview ? (se.previewTier || (se.previewQuota && (se.previewQuota.v10PlanTier || se.previewQuota.tier || se.previewQuota.plan))) : '') ||
    v10Candidate ||
    explicitQuotaTier ||
    p.tier ||
    p.plan ||
    ''
  ).trim().toLowerCase();

  if (
    /^(?:paid|pro|membership|membership_monthly|membership_annual|annual|monthly|operator|운영자|유료|유료회원|유료멤버십|멤버십)$/.test(primaryRaw) ||
    /(?:membership|annual|monthly|멤버십|연간|월간|^pro\b)/.test(primaryRaw) ||
    (!isExplicitNonPaidOverride && (Boolean(s.paidOrderId) || u.membershipActive === true || q.membershipActive === true || s.membershipActive === true))
  ) {
    return 'paid';
  }
  if (/^(?:prospect|lead|guest|unlinked|visitor|미연동|비회원|가망|가망고객)$/.test(primaryRaw)) {
    return (hasChannelLink && !explicitlyUnlinked) ? 'free' : 'prospect';
  }
  if (/^(?:free|free_member|general|starter|basic|무료|무료회원|일반|일반회원)$/.test(primaryRaw)) {
    return explicitlyUnlinked ? 'prospect' : 'free';
  }
  return (hasChannelLink && !explicitlyUnlinked) ? 'free' : 'prospect';
}

function getPartnerUnitRatesByTier(tierInput) {
  const norm = (tierInput === 'paid' || tierInput === 'free' || tierInput === 'prospect')
    ? tierInput
    : resolvePartnerMemberTier(tierInput && typeof tierInput === 'object' ? tierInput : undefined);
  const table = PARTNER_TIER_POLICY_CONFIG.unitRatesKrw || {};
  return table[norm] || table.prospect || { alimtalk: 12, friendtalk: 35, friendtalk_or_carousel: 35, carousel: 35, brand_m_type: 55 };
}

function resolvePartnerFreeSetupQuotaState(stateOpt) {
  const s = (stateOpt && typeof stateOpt === 'object') ? stateOpt : ((typeof ST !== 'undefined' && ST) ? ST : {});
  const se = (s.selfEdit && typeof s.selfEdit === 'object') ? s.selfEdit : {};
  const q = (se.adminPreview && se.previewQuota) ? se.previewQuota : ((s.quota && typeof s.quota === 'object') ? s.quota : {});
  const u = (s.user && typeof s.user === 'object') ? s.user : {};
  const quotaLimit = Math.max(0, Number(PARTNER_TIER_POLICY_CONFIG.freeSetupQuota != null ? PARTNER_TIER_POLICY_CONFIG.freeSetupQuota : 1) || 0);

  if (q.freeSetupRemaining !== undefined && q.freeSetupRemaining !== null && Number.isFinite(Number(q.freeSetupRemaining))) {
    const remDirect = Math.max(0, Math.floor(Number(q.freeSetupRemaining)));
    return { quotaLimit, usedCount: Math.max(0, quotaLimit - remDirect), remainingCount: remDirect, hasRemaining: remDirect > 0 };
  }
  if (s.freeSetupRemaining !== undefined && s.freeSetupRemaining !== null && Number.isFinite(Number(s.freeSetupRemaining))) {
    const remState = Math.max(0, Math.floor(Number(s.freeSetupRemaining)));
    return { quotaLimit, usedCount: Math.max(0, quotaLimit - remState), remainingCount: remState, hasRemaining: remState > 0 };
  }
  const explicitFreeUsed = [q.freeSetupUsed, u.freeSetupUsed, s.freeSetupUsed].find(v => v !== undefined && v !== null && Number.isFinite(Number(v)));
  let usedCount = 0;
  if (explicitFreeUsed !== undefined) {
    usedCount = Math.max(0, Math.floor(Number(explicitFreeUsed)));
  } else {
    const usedCandidates = [q.used, q.totalUsed, q.monthlyUsed, q.personalUsed, u.usedCount].filter(v => v !== undefined && v !== null && Number.isFinite(Number(v)));
    usedCount = usedCandidates.length ? Math.max(0, ...usedCandidates.map(v => Math.floor(Number(v)))) : 0;
    if (usedCount === 0 && Number.isFinite(Number(q.limit)) && Number(q.limit) > 0 && q.remaining !== undefined && q.remaining !== null && Number.isFinite(Number(q.remaining)) && Number(q.remaining) <= 0) {
      usedCount = Math.max(quotaLimit, Math.floor(Number(q.limit)));
    }
  }
  const remainingCount = Math.max(0, quotaLimit - usedCount);
  return {
    quotaLimit,
    usedCount,
    remainingCount,
    hasRemaining: remainingCount > 0
  };
}

function extractActiveSlotsMetaForCostCalc(campaign, activeSlotsOpt) {
  const c = (campaign && typeof campaign === 'object') ? campaign : {};
  const rawA5 = (!Array.isArray(c) && (c.admin_tab4_interval || c.admin_tab5_date))
    ? c
    : ((!Array.isArray(c) && c.admin_5tabs && typeof c.admin_5tabs === 'object') ? c.admin_5tabs : null);

  if (Array.isArray(activeSlotsOpt) && activeSlotsOpt.length > 0) {
    const filtered = [];
    activeSlotsOpt.forEach(sl => {
      if (isInactivePartnerSlotNode(sl)) return;
      if (rawA5 && sl.sourceTab && typeof sl.slotIndex === 'number') {
        const rawTab = rawA5[sl.sourceTab];
        if (rawTab && isInactivePartnerSlotNode(rawTab)) return;
        const rawSlot = (rawTab && Array.isArray(rawTab.slots)) ? rawTab.slots[sl.slotIndex] : null;
        if (rawSlot && isInactivePartnerSlotNode(rawSlot)) return;
        if (rawSlot && Array.isArray(rawSlot.branches) && rawSlot.branches.length > 0) {
          filtered.push(Object.assign({}, sl, { branches: rawSlot.branches }));
          return;
        }
      }
      filtered.push(sl);
    });
    return { slots: filtered.slice(0, 15), hadExplicitContainer: true };
  }

  if (Array.isArray(campaign)) {
    return {
      slots: campaign.filter(sl => !isInactivePartnerSlotNode(sl)).slice(0, 15),
      hadExplicitContainer: true
    };
  }

  // 1) 현행 V9.1+ admin_5tabs (admin_tab4_interval + admin_tab5_date)
  if (rawA5 && (rawA5.admin_tab4_interval || rawA5.admin_tab5_date)) {
    const t4Res = rawA5.admin_tab4_interval ? extractActiveSlotsFromTabContainer(rawA5.admin_tab4_interval) : { slots: [] };
    const t5Res = rawA5.admin_tab5_date ? extractActiveSlotsFromTabContainer(rawA5.admin_tab5_date) : { slots: [] };
    return {
      slots: t4Res.slots.concat(t5Res.slots).slice(0, 15),
      hadExplicitContainer: true
    };
  }

  // 2) 구형 admin_5tabs 스키마 (slots 또는 tab2 ~ tab5 / admin_tab2 ~ admin_tab5)
  if (rawA5) {
    let foundContainer = false;
    const collected = [];
    if (Array.isArray(rawA5.slots)) {
      foundContainer = true;
      if (!isInactivePartnerSlotNode(rawA5)) {
        rawA5.slots.forEach(sl => { if (!isInactivePartnerSlotNode(sl)) collected.push(sl); });
      }
    }
    const tabGroups = { t2: [], t3: [], t4: [], t5: [] };
    Object.keys(rawA5).forEach(k => {
      if (k === 'slots') return;
      const m = k.match(/^(?:admin_)?tab([2-5])(?:$|_)/i);
      if (!m) return;
      const res = extractActiveSlotsFromTabContainer(rawA5[k]);
      if (res.isContainer) {
        foundContainer = true;
        const grp = 't' + m[1];
        res.slots.forEach(s => tabGroups[grp].push(s));
      }
    });
    const dedupT3 = (tabGroups.t3.length === 1 && isImmediateLegacySlotNode(tabGroups.t3[0]) || (tabGroups.t3.length === 1 && tabGroups.t4.length > 0 && isImmediateLegacySlotNode(tabGroups.t4[0])))
      && tabGroups.t4.length > 0 && isImmediateLegacySlotNode(tabGroups.t4[0]);
    const mergedTabs = []
      .concat(tabGroups.t2)
      .concat(dedupT3 ? [] : tabGroups.t3)
      .concat(tabGroups.t4)
      .concat(tabGroups.t5);
    if (foundContainer) {
      return {
        slots: collected.concat(mergedTabs).slice(0, 15),
        hadExplicitContainer: true
      };
    }
  }

  // 3) 루트 직결 배열 스키마 (slots / timeline / messages / sequence)
  const rootArrays = [c.slots, c.timeline, c.messages, c.sequence];
  for (let i = 0; i < rootArrays.length; i++) {
    if (Array.isArray(rootArrays[i])) {
      if (isInactivePartnerSlotNode(c)) return { slots: [], hadExplicitContainer: true };
      return {
        slots: rootArrays[i].filter(sl => !isInactivePartnerSlotNode(sl)).slice(0, 15),
        hadExplicitContainer: true
      };
    }
  }

  // 4) 구형 V4~V8.9 레거시 루트 탭 스키마 (tab2~tab5, tab3_first_alimtalk, tab4_interval_messages, tab5_date_messages, tabs_5_drafts)
  let hadLegacy = false;
  const t2Leg = extractActiveSlotsFromTabContainer(c.tab2);
  if (t2Leg.isContainer) hadLegacy = true;

  const t3Cand = c.tab3_first_alimtalk || c.tab3_immediate || c.tab3 || (c.tabs_5_drafts && c.tabs_5_drafts.tab3_first_alimtalk);
  const t3Leg = extractActiveSlotsFromTabContainer(t3Cand);
  if (t3Leg.isContainer) hadLegacy = true;

  const t4CompanionOff = Boolean(
    (c.tab4_delay_alimtalk && isInactivePartnerSlotNode(c.tab4_delay_alimtalk)) ||
    (c.tab4_interval_messages && isInactivePartnerSlotNode(c.tab4_interval_messages))
  );
  const t4Cand = c.tab4_interval_messages || c.tab4_sequence || c.tab4_delay_series || c.tab4_delay_alimtalk || c.tab4 || (c.tabs_5_drafts && c.tabs_5_drafts.tab4_delay_alimtalk);
  const t4Leg = extractActiveSlotsFromTabContainer(t4Cand);
  if (t4Leg.isContainer || c.tab4_delay_alimtalk || c.tab4_interval_messages) hadLegacy = true;
  const activeT4Slots = t4CompanionOff ? [] : t4Leg.slots;

  const t5CompanionOff = Boolean(c.tab5_date_alimtalk && isInactivePartnerSlotNode(c.tab5_date_alimtalk));
  const t5Cand = c.tab5_date_messages || c.tab5_date_series || c.tab5_date_alimtalk || c.tab5 || (c.tabs_5_drafts && c.tabs_5_drafts.tab5_date_alimtalk);
  const t5Leg = extractActiveSlotsFromTabContainer(t5Cand);
  if (t5Leg.isContainer || c.tab5_date_alimtalk || Array.isArray(c.tab5_date_messages)) hadLegacy = true;
  const activeT5Slots = t5CompanionOff ? [] : t5Leg.slots;

  if (hadLegacy) {
    const skipT3Dup = t3Leg.slots.length === 1 && activeT4Slots.length > 0 && isImmediateLegacySlotNode(activeT4Slots[0]);
    const combined = []
      .concat(t2Leg.slots)
      .concat(skipT3Dup ? [] : t3Leg.slots)
      .concat(activeT4Slots)
      .concat(activeT5Slots);
    return {
      slots: combined.slice(0, 15),
      hadExplicitContainer: true
    };
  }

  if (isLikelyPartnerMessageSlotObject(c)) {
    return {
      slots: isInactivePartnerSlotNode(c) ? [] : [c],
      hadExplicitContainer: true
    };
  }

  return { slots: [], hadExplicitContainer: false };
}

function extractActiveSlotsForCostCalc(campaign, activeSlotsOpt) {
  return extractActiveSlotsMetaForCostCalc(campaign, activeSlotsOpt).slots;
}

function hasValidCarouselField(target) {
  if (!target || typeof target !== 'object') return false;
  if (target.is_carousel === true || target.is_friendtalk === true || target.carousel === true) return true;
  if (Array.isArray(target.carousel) && target.carousel.length >= 1) return true;
  if (target.carousel && typeof target.carousel === 'object' && !Array.isArray(target.carousel) && !isInactivePartnerSlotNode(target.carousel)) {
    if (
      target.carousel.enabled === true ||
      (Array.isArray(target.carousel.cards) && target.carousel.cards.length >= 1) ||
      (Array.isArray(target.carousel.items) && target.carousel.items.length >= 1)
    ) {
      return true;
    }
  }
  if (Array.isArray(target.carousel_cards) && target.carousel_cards.length >= 1) return true;
  if (Array.isArray(target.cards_800x600) && target.cards_800x600.length >= 1) return true;
  if (Array.isArray(target.cards) && target.cards.length >= 1) return true;
  return false;
}

function classifyPartnerSlotBillingType(obj) {
  if (!obj || typeof obj !== 'object') return '';
  const msg = (obj.message && typeof obj.message === 'object') ? obj.message : null;
  const tokens = [
    obj.template_type,
    obj.admin_template_type,
    obj.msg_type,
    obj.message_type,
    obj.channel,
    obj.delivery_channel,
    obj.send_channel,
    obj.kakao_type,
    obj.type,
    obj.card_type,
    obj.kind,
    obj.format,
    obj.category,
    obj.send_type,
    msg && msg.template_type,
    msg && msg.admin_template_type,
    msg && msg.msg_type,
    msg && msg.message_type,
    msg && msg.channel,
    msg && msg.delivery_channel,
    msg && msg.send_channel,
    msg && msg.kakao_type,
    msg && msg.type,
    msg && msg.card_type
  ].map(v => String(v || '').trim().toLowerCase()).filter(Boolean);

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (
      t === 'brand_m_type' ||
      t.indexOf('brand_m') !== -1 ||
      t.indexOf('brand-m') !== -1 ||
      t.indexOf('m_type') !== -1 ||
      t.indexOf('m-type') !== -1 ||
      t.indexOf('m형') !== -1 ||
      t.indexOf('브랜드m') !== -1
    ) {
      return 'brand_m_type';
    }
  }
  if (hasValidCarouselField(obj) || hasValidCarouselField(msg)) {
    return 'friendtalk_or_carousel';
  }

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (
      t.indexOf('carousel') !== -1 ||
      t.indexOf('캐러셀') !== -1 ||
      t.indexOf('카드뉴스') !== -1 ||
      t.indexOf('card_news') !== -1 ||
      t.indexOf('cardnews') !== -1 ||
      t.indexOf('multi_card') !== -1 ||
      t.indexOf('friend') !== -1 ||
      t.indexOf('친구톡') !== -1 ||
      t === 'ft' ||
      t === 'ad_image' ||
      t === 'ad_msg' ||
      t === 'ad_message' ||
      t.indexOf('ad_talk') !== -1 ||
      t.indexOf('adtalk') !== -1 ||
      t.indexOf('brand_message') !== -1 ||
      t.indexOf('wide_image') !== -1 ||
      t.indexOf('wide_list') !== -1 ||
      t.indexOf('wide_card') !== -1
    ) {
      return 'friendtalk_or_carousel';
    }
  }

  const cardTypes = [obj.card_type, msg && msg.card_type].map(v => String(v || '').trim().toLowerCase()).filter(Boolean);
  const hasExplicitAlimToken = tokens.some(t => t === 'at' || t.indexOf('alim') !== -1 || t.indexOf('알림톡') !== -1);
  if (!hasExplicitAlimToken && cardTypes.some(ct => ct === 'wide' || ct === 'card' || ct === 'multi' || ct === 'image_card' || ct === 'commerce')) {
    return 'friendtalk_or_carousel';
  }

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (
      t === 'public_alimtalk' ||
      t === 'custom_alimtalk' ||
      t === 'alimtalk' ||
      t === 'alim_talk' ||
      t === 'info_talk' ||
      t === 'at' ||
      t.indexOf('alim') !== -1 ||
      t.indexOf('알림톡') !== -1
    ) {
      return 'alimtalk';
    }
  }
  return '';
}

function getPartnerSlotTypeRateKrw(billingType, ratesObj) {
  const r = (ratesObj && typeof ratesObj === 'object') ? ratesObj : {};
  const alimR = Number(r.alimtalk) || 0;
  const ftR = Number(r.friendtalk != null ? r.friendtalk : r.friendtalk_or_carousel) || 0;
  const mR = Number(r.brand_m_type != null ? r.brand_m_type : ftR) || 0;
  if (billingType === 'brand_m_type') return mR;
  if (billingType === 'friendtalk_or_carousel') return ftR;
  return alimR;
}

function computeSeriesCostBreakdownByTier(campaign, tierOpt, activeSlotsOpt) {
  const resolvedTier = (tierOpt === 'prospect' || tierOpt === 'free' || tierOpt === 'paid')
    ? tierOpt
    : resolvePartnerMemberTier(tierOpt && typeof tierOpt === 'object' ? tierOpt : undefined, campaign);
  const tierRates = getPartnerUnitRatesByTier(resolvedTier);
  const regularRates = getPartnerUnitRatesByTier('free');
  const paidRates = getPartnerUnitRatesByTier('paid');
  const meta = extractActiveSlotsMetaForCostCalc(campaign, activeSlotsOpt);
  const slots = meta.slots;

  let alimCnt = 0;
  let ftCarCnt = 0;
  let mTypeCnt = 0;

  if (Array.isArray(slots) && slots.length > 0) {
    const typeWeight = (bt) => (bt === 'brand_m_type' ? 3 : (bt === 'friendtalk_or_carousel' ? 2 : 1));
    slots.forEach(sl => {
      if (isInactivePartnerSlotNode(sl)) return;
      const rawBrs = (Array.isArray(sl.branches) && sl.branches.length > 0)
        ? sl.branches
        : ((Array.isArray(sl.branch_pair) && sl.branch_pair.length > 0)
            ? sl.branch_pair
            : ((Array.isArray(sl.variants) && sl.variants.length > 0) ? sl.variants : null));
      let billingType = '';
      if (rawBrs) {
        const activeBrs = rawBrs.filter(b => !isInactivePartnerSlotNode(b));
        if (activeBrs.length === 0) return;
        const parentType = classifyPartnerSlotBillingType(sl);
        let bestRate = -1;
        let bestWeight = -1;
        activeBrs.forEach(b => {
          const bt = classifyPartnerSlotBillingType(b) || parentType || 'alimtalk';
          const rate = getPartnerSlotTypeRateKrw(bt, tierRates);
          const w = typeWeight(bt);
          if (rate > bestRate || (rate === bestRate && w > bestWeight)) {
            bestRate = rate;
            bestWeight = w;
            billingType = bt;
          }
        });
      } else {
        if (sl.selectedBranch && typeof sl.selectedBranch === 'object' && !isInactivePartnerSlotNode(sl.selectedBranch)) {
          billingType = classifyPartnerSlotBillingType(sl.selectedBranch);
        }
        if (!billingType) {
          billingType = classifyPartnerSlotBillingType(sl) || 'alimtalk';
        }
      }
      if (billingType === 'brand_m_type') {
        mTypeCnt++;
      } else if (billingType === 'friendtalk_or_carousel') {
        ftCarCnt++;
      } else {
        alimCnt++;
      }
    });
  } else if (!meta.hadExplicitContainer) {
    alimCnt = 1;
  }

  const calcWithRates = (r) => {
    const alimR = getPartnerSlotTypeRateKrw('alimtalk', r);
    const ftR = getPartnerSlotTypeRateKrw('friendtalk_or_carousel', r);
    const mR = getPartnerSlotTypeRateKrw('brand_m_type', r);
    return Math.round((alimCnt * alimR + ftCarCnt * ftR + mTypeCnt * mR) * 10) / 10;
  };

  const perPersonCostKrw = calcWithRates(tierRates);
  const regularPerPersonCostKrw = calcWithRates(regularRates);
  const paidPerPersonCostKrw = calcWithRates(paidRates);
  const countedSlots = alimCnt + ftCarCnt + mTypeCnt;
  const totalSlots = meta.hadExplicitContainer ? countedSlots : Math.max(1, countedSlots);

  return {
    tier: resolvedTier,
    rates: tierRates,
    totalSlots,
    alimCnt,
    ftCarCnt,
    mTypeCnt,
    perPersonCostKrw,
    regularPerPersonCostKrw,
    paidPerPersonCostKrw,
    cost100Krw: Math.round(perPersonCostKrw * 100),
    regularCost100Krw: Math.round(regularPerPersonCostKrw * 100),
    paidCost100Krw: Math.round(paidPerPersonCostKrw * 100)
  };
}

function computeSeriesPerPersonCostKrw(campaign, tierOpt, activeSlotsOpt) {
  return computeSeriesCostBreakdownByTier(campaign, tierOpt, activeSlotsOpt).perPersonCostKrw;
}

function resolvePartnerUnifiedCtaMeta(stateOpt, campaignOpt) {
  const s = (stateOpt && typeof stateOpt === 'object') ? stateOpt : ((typeof ST !== 'undefined' && ST) ? ST : {});
  const se = (s.selfEdit && typeof s.selfEdit === 'object') ? s.selfEdit : {};
  const c = (campaignOpt && typeof campaignOpt === 'object')
    ? campaignOpt
    : (se.campaign || s.lastGeneratedCampaign || {});
  const rm = (se.rowMeta && typeof se.rowMeta === 'object') ? se.rowMeta : {};

  const tier = resolvePartnerMemberTier(s, c);
  const quotaState = resolvePartnerFreeSetupQuotaState(s);
  const rates = getPartnerUnitRatesByTier(tier);
  const perPersonCostKrw = computeSeriesPerPersonCostKrw(c, tier);
  const promoVal = String(PARTNER_TIER_POLICY_CONFIG.firstSetupPromoValueLabel || '14.9만').trim();

  const isGlobalState = (typeof ST !== 'undefined' && s === ST);
  let isDirty = false;
  let editCount = 0;
  if (typeof s.isDirty === 'boolean') {
    isDirty = s.isDirty;
    editCount = isDirty ? Math.max(1, Number(s.editCount) || 1) : 0;
  } else if (typeof se.isDirty === 'boolean') {
    isDirty = se.isDirty;
    editCount = isDirty ? Math.max(1, Number(se.editCount) || 1) : 0;
  } else if (isGlobalState) {
    const pinCnt = (typeof getPartnerPinEditCount === 'function') ? getPartnerPinEditCount() : 0;
    const fieldDirty = (s.stage === 'self-edit' && typeof isPartnerSelfEditDirty === 'function') ? isPartnerSelfEditDirty() : false;
    isDirty = Boolean(pinCnt > 0 || fieldDirty || se.hasUserEdits || se.hasSeriesSlotEdits);
    editCount = pinCnt > 0 ? pinCnt : (isDirty ? 1 : 0);
  } else {
    isDirty = Boolean(se.hasUserEdits || se.hasSeriesSlotEdits);
    editCount = isDirty ? 1 : 0;
  }

  if (se.requestingSetting || se.submitting) {
    return {
      label: '요청 전송 중...',
      action: 'busy',
      lifecycle: 'busy',
      tier,
      isDirty,
      editCount,
      disabled: true,
      variant: 'primary',
      hasFreeSetupRemaining: quotaState.hasRemaining,
      freeSetupRemaining: quotaState.remainingCount,
      freeSetupQuota: quotaState.quotaLimit,
      unitRatesKrw: rates,
      perPersonCostKrw
    };
  }

  const statusTokens = [
    c.status,
    c.campaign_status,
    c.lifecycle_status,
    c.handoff_status,
    c.meta && c.meta.status,
    c.meta && c.meta.handoff_status,
    c.settingStatus,
    rm.status,
    rm.handoff_status,
    rm.settingStatus,
    rm.displayStatus
  ].map(v => String(v || '').trim()).filter(Boolean);

  const isActiveRunning = statusTokens.some(tok => {
    const low = tok.toLowerCase();
    return low === 'active' || low === 'live' || low === 'running' || low === 'opened' || low === 'in_operation' ||
      tok === '세팅완료' || tok === '가동중' || tok === '가동 중' || tok === '운영중' || tok === '운영 중' || tok === '발송중' || tok === '발송 중' || tok === '오픈완료';
  });

  const isReadyForOpen = !isActiveRunning && (
    Boolean(se.isReviewLink && !s.isUnlinkedTeaserMode) ||
    statusTokens.some(tok => {
      const low = tok.toLowerCase();
      return low === 'ready_for_open' || low === 'review_ready' || low === 'expert_ready' || low === 'partner_review' || low === 'pending_open' ||
        tok === '세팅완료검수' || tok === '검수대기' || tok === '오픈대기' || tok === '시안검수대기';
    })
  );

  const isPostSubmittedPending = !isActiveRunning && !isReadyForOpen && (
    rm.settingConfirmed === true ||
    statusTokens.some(tok => tok === '시안수정요청' || tok === '수정요청' || tok === '결제·세팅요청')
  );

  let label = '';
  let action = '';
  let lifecycle = 'draft_apply';

  if (isActiveRunning) {
    lifecycle = 'active';
    if (isDirty) {
      label = '수정한 내용 반영 요청하기';
      action = 'submit_revision';
    } else {
      label = '현재 가동 중인 캠페인 · 현황 보기';
      action = 'view_active_status';
    }
  } else if (isReadyForOpen) {
    lifecycle = 'ready_for_open';
    if (isDirty) {
      label = '수정한 내용 반영 요청하기';
      action = 'submit_revision';
    } else {
      label = '시안 확인 완료 · 발송 시작하기';
      action = 'confirm_ready_open';
    }
  } else if (isPostSubmittedPending && isDirty) {
    lifecycle = 'submitted_revision';
    label = '수정한 내용 반영 요청하기';
    action = 'submit_revision';
  } else if (tier === 'prospect') {
    label = '채널 연동 · 첫 세팅(' + promoVal + ') 무료 신청';
    action = 'apply_prospect_free_setup';
  } else if (tier === 'free') {
    if (quotaState.hasRemaining) {
      label = '이 시안으로 무료 세팅 신청하기';
      action = 'apply_free_tier_setup';
    } else {
      label = '이 시안으로 추가 세팅 신청하기';
      action = 'apply_free_tier_additional';
    }
  } else {
    if (quotaState.hasRemaining) {
      label = '멤버십 우선 세팅 신청하기';
      action = 'apply_paid_priority_setup';
    } else {
      label = '멤버십 추가 세팅 신청하기';
      action = 'apply_paid_additional_setup';
    }
  }

  return {
    label,
    action,
    lifecycle,
    tier,
    isDirty,
    editCount,
    disabled: false,
    variant: 'primary',
    hasFreeSetupRemaining: quotaState.hasRemaining,
    freeSetupRemaining: quotaState.remainingCount,
    freeSetupQuota: quotaState.quotaLimit,
    unitRatesKrw: rates,
    perPersonCostKrw
  };
}

function computeActiveSlotsRoasMetrics(campaign, coreCtxInput, activeSlotsOpt, stateOpt) {
  const c = (campaign && typeof campaign === 'object') ? campaign : {};
  const stRef = (stateOpt && typeof stateOpt === 'object') ? stateOpt : ((typeof ST !== 'undefined' && ST) ? ST : {});
  const rawCoreCtx = coreCtxInput || c.campaign_core_context || (c.meta && c.meta.campaign_core_context) || {};
  const customOverride = (stRef && stRef.selfEdit && typeof stRef.selfEdit.customTicketPriceKrw === 'number' && Number.isFinite(stRef.selfEdit.customTicketPriceKrw) && stRef.selfEdit.customTicketPriceKrw >= 0)
    ? Math.round(stRef.selfEdit.customTicketPriceKrw)
    : null;
  const effCoreOffer = Object.assign({}, rawCoreCtx.core_offer || {});
  if (customOverride !== null) {
    effCoreOffer.actual_ticket_price_krw = customOverride;
  }
  const coreCtx = Object.assign({}, rawCoreCtx, { core_offer: effCoreOffer });

  const memberTier = resolvePartnerMemberTier(stRef, c);
  const costInfo = computeSeriesCostBreakdownByTier(c, memberTier, activeSlotsOpt);
  const totalSlots = costInfo.totalSlots;
  const alimCnt = costInfo.alimCnt;
  const ftCarCnt = costInfo.ftCarCnt;
  const mTypeCnt = costInfo.mTypeCnt;
  const tierPerLead = costInfo.perPersonCostKrw;
  const paidPerLead = costInfo.paidPerPersonCostKrw;
  const regPerLead = costInfo.regularPerPersonCostKrw;

  const cost100 = costInfo.cost100Krw;
  const paidCost100 = costInfo.paidCost100Krw;
  const regularCost100 = Math.max(paidCost100, costInfo.regularCost100Krw);
  const savePct = regularCost100 > 0 ? Math.max(0, Math.round(((regularCost100 - paidCost100) / regularCost100) * 100)) : 0;

  let ticketPrice = 0;
  const ctxExplicitPrice = (rawCoreCtx && rawCoreCtx.core_offer && rawCoreCtx.core_offer.actual_ticket_price_krw !== undefined && rawCoreCtx.core_offer.actual_ticket_price_krw !== null && rawCoreCtx.core_offer.actual_ticket_price_krw !== '')
    ? Number(rawCoreCtx.core_offer.actual_ticket_price_krw)
    : NaN;
  const stUnitPrice = (stRef && typeof stRef.roasUnitPriceWon === 'number' && Number.isFinite(stRef.roasUnitPriceWon) && stRef.roasUnitPriceWon >= 0)
    ? Math.round(stRef.roasUnitPriceWon)
    : null;
  if (customOverride !== null) {
    ticketPrice = customOverride;
  } else if (Number.isFinite(ctxExplicitPrice) && ctxExplicitPrice >= 0) {
    ticketPrice = Math.round(ctxExplicitPrice);
  } else if (stUnitPrice !== null) {
    ticketPrice = stUnitPrice;
  } else {
    const econFallback = (Engine && typeof Engine.computeUnifiedCostRoasSummary === 'function')
      ? Engine.computeUnifiedCostRoasSummary(c.admin_5tabs || c, coreCtx)
      : null;
    ticketPrice = econFallback ? Math.max(0, Number(econFallback.estimated_ticket_price_krw || 0)) : 200000;
  }

  return {
    memberTier,
    rates: costInfo.rates,
    recurrenceMode: resolvePartnerRoasDefaultMode(c, stRef),
    totalSlots,
    alimCnt,
    ftCarCnt,
    mTypeCnt,
    unitCost: tierPerLead,
    unitCostTxt: tierPerLead.toFixed(1).replace(/\.0$/, ''),
    paidUnitCost: paidPerLead,
    paidUnitCostTxt: paidPerLead.toFixed(1).replace(/\.0$/, ''),
    regularUnitCost: regPerLead,
    cost100,
    paidCost100,
    regularCost100,
    savePct,
    ticketPrice,
    isFree: ticketPrice === 0
  };
}

const ROAS_CONV_PCT_MIN = 0.5;
const ROAS_CONV_PCT_MAX = 15.0;

function formatRoasCompactKrw(krw, opts) {
  const o = opts || {};
  const prefix = o.plus ? '+' : '';
  const num = Number(krw);
  const n = (Number.isFinite(num) && num > 0) ? Math.round(num) : 0;
  if (n === 0) return '0원';
  const formatUnit = (rawVal, unitSuffix) => {
    if (rawVal >= 100) {
      return Math.round(rawVal).toLocaleString('ko-KR') + unitSuffix;
    }
    const r1 = Math.round(rawVal * 10) / 10;
    if (r1 >= 100) return Math.round(r1).toLocaleString('ko-KR') + unitSuffix;
    const whole = Math.floor(r1);
    const dec = Math.round((r1 - whole) * 10);
    return (dec > 0 ? (whole.toLocaleString('ko-KR') + '.' + dec) : whole.toLocaleString('ko-KR')) + unitSuffix;
  };
  if (n >= 1000000000000) {
    return prefix + formatUnit(n / 1000000000000, '조원');
  }
  if (n >= 100000000) {
    const eokRaw = n / 100000000;
    if (Math.round(eokRaw) >= 10000) {
      return prefix + formatUnit(n / 1000000000000, '조원');
    }
    return prefix + formatUnit(eokRaw, '억원');
  }
  if (n >= 10000) {
    const manRaw = n / 10000;
    if (Math.round(manRaw) >= 10000) {
      return prefix + formatUnit(n / 100000000, '억원');
    }
    return prefix + formatUnit(manRaw, '만원');
  }
  return prefix + n.toLocaleString('ko-KR') + '원';
}

function formatRoasReturnHudMeta(returnPctInput, multipleInput) {
  const safeMult = (Number.isFinite(Number(multipleInput)) && Number(multipleInput) > 0) ? Number(multipleInput) : 0;
  const safePct = (Number.isFinite(Number(returnPctInput)) && Number(returnPctInput) > 0)
    ? Math.max(1, Math.round(Number(returnPctInput)))
    : Math.max(1, Math.round(safeMult * 100));
  let multipleLabel = '1.0배';
  if (safeMult >= 100000000) {
    multipleLabel = '9,999만배+';
  } else if (safeMult >= 10000) {
    const manMult = safeMult / 10000;
    if (manMult >= 100) {
      multipleLabel = Math.round(manMult).toLocaleString('ko-KR') + '만배';
    } else {
      const r1 = Math.round(manMult * 10) / 10;
      const w = Math.floor(r1);
      const d = Math.round((r1 - w) * 10);
      multipleLabel = (d > 0 ? (w.toLocaleString('ko-KR') + '.' + d) : w.toLocaleString('ko-KR')) + '만배';
    }
  } else {
    const roundedMult1 = Math.round(safeMult * 10) / 10;
    multipleLabel = roundedMult1 >= 10
      ? (Math.round(safeMult).toLocaleString('ko-KR') + '배')
      : (roundedMult1.toFixed(1) + '배');
  }
  const pctLabel = safePct > 99999
    ? '99,999%+'
    : (safePct.toLocaleString('ko-KR') + '%');
  return {
    returnPct: safePct,
    multiple: safeMult,
    pctLabel,
    multipleLabel,
    mainText: pctLabel + ' (' + multipleLabel + ')'
  };
}

function parseRoasSafeIntegerInput(rawInput, opts) {
  const o = opts || {};
  const minVal = (typeof o.min === 'number' && Number.isFinite(o.min)) ? Math.round(o.min) : 0;
  const maxVal = (typeof o.max === 'number' && Number.isFinite(o.max)) ? Math.round(o.max) : 999999999;
  const fb = (typeof o.fallback === 'number' && Number.isFinite(o.fallback)) ? Math.round(o.fallback) : minVal;
  if (typeof rawInput === 'number') {
    if (!Number.isFinite(rawInput)) return { valid: false, value: fb };
    return { valid: true, value: Math.max(minVal, Math.min(maxVal, Math.round(rawInput))) };
  }
  const raw = String(rawInput == null ? '' : rawInput).trim();
  if (!raw) return { valid: false, value: fb };
  const clean = raw.replace(/,/g, '').trim();
  if (!clean) return { valid: false, value: fb };
  if (o.allowFreeKeyword && (/^(?:무료|무료\s*행사|무료\s*참여|무료\s*모집|공짜|없음)$/i.test(clean) || /무료\s*(?:행사|특강|웨비나|설명회|모집|참여|구독)/.test(clean))) {
    return { valid: true, value: Math.max(minVal, 0) };
  }
  const firstSigned = clean.match(/([+-]?\s*\d+(?:\.\d+)?)/);
  if (!firstSigned) return { valid: false, value: fb };
  if (firstSigned[1].replace(/\s+/g, '').charAt(0) === '-') {
    return { valid: true, value: minVal };
  }
  let computed = NaN;
  if (/[조억만천]/.test(clean)) {
    const rangeMan = clean.match(/(\d+(?:\.\d+)?)\s*~\s*(\d+(?:\.\d+)?)\s*만/);
    if (rangeMan) {
      computed = ((parseFloat(rangeMan[1]) + parseFloat(rangeMan[2])) / 2) * 10000;
    } else {
      let sum = 0;
      let matchedUnit = false;
      const joM = clean.match(/(\d+(?:\.\d+)?)\s*조/);
      if (joM) { sum += parseFloat(joM[1]) * 1000000000000; matchedUnit = true; }
      const eokM = clean.match(/(\d+(?:\.\d+)?)\s*억/);
      if (eokM) { sum += parseFloat(eokM[1]) * 100000000; matchedUnit = true; }
      const restAfterEok = eokM ? clean.slice(clean.indexOf(eokM[0]) + eokM[0].length) : clean;
      const cheonManM = eokM ? restAfterEok.match(/^\s*(\d+(?:\.\d+)?)\s*천(?!\s*원)/) : null;
      if (cheonManM) {
        sum += parseFloat(cheonManM[1]) * 10000000;
        matchedUnit = true;
      } else {
        const manM = restAfterEok.match(/(\d+(?:\.\d+)?)\s*만/);
        if (manM) { sum += parseFloat(manM[1]) * 10000; matchedUnit = true; }
        const restAfterMan = manM ? restAfterEok.slice(restAfterEok.indexOf(manM[0]) + manM[0].length) : restAfterEok;
        const cheonM = restAfterMan.match(/(\d+(?:\.\d+)?)\s*천/);
        if (cheonM) { sum += parseFloat(cheonM[1]) * 1000; matchedUnit = true; }
      }
      if (matchedUnit) computed = sum;
    }
  }
  if (!Number.isFinite(computed)) {
    computed = parseFloat(firstSigned[1].replace(/\s+/g, ''));
  }
  if (!Number.isFinite(computed)) return { valid: false, value: fb };
  const clamped = Math.max(minVal, Math.min(maxVal, Math.round(computed)));
  return { valid: true, value: clamped };
}

function formatRoasManWonLabel(krw) {
  return formatRoasCompactKrw(krw, { plus: false });
}

function getPartnerRoasModeSpec(mode, massGear) {
  const isMass = !!massGear;
  if (mode === 'evergreen') {
    if (isMass) {
      return {
        mode: 'evergreen',
        massGear: true,
        periodMult: 12,
        defaultApplicant: 600,
        defaultConverted: 18,
        trackMin: 300,
        trackMax: 3000,
        minLabel: '월 300명',
        maxLabel: '월 3,000명'
      };
    }
    return {
      mode: 'evergreen',
      massGear: false,
      periodMult: 12,
      defaultApplicant: 100,
      defaultConverted: 3,
      trackMin: 30,
      trackMax: 500,
      minLabel: '월 30명',
      maxLabel: '월 500명'
    };
  }
  if (isMass) {
    return {
      mode: 'one_time',
      massGear: true,
      periodMult: 1,
      defaultApplicant: 1500,
      defaultConverted: 45,
      trackMin: 500,
      trackMax: 10000,
      minLabel: '500명',
      maxLabel: '10,000명'
    };
  }
  return {
    mode: 'one_time',
    massGear: false,
    periodMult: 1,
    defaultApplicant: 300,
    defaultConverted: 9,
    trackMin: 30,
    trackMax: 1000,
    minLabel: '30명',
    maxLabel: '1,000명'
  };
}

function roasApplicantToRatio(count, mode, massGear) {
  const spec = getPartnerRoasModeSpec(mode, massGear);
  const c = Math.max(1, Number(count) || spec.defaultApplicant);
  if (c <= spec.trackMin) return 0;
  if (c >= spec.trackMax) return 1;
  const norm = (c - spec.trackMin) / Math.max(1, spec.trackMax - spec.trackMin);
  return Math.max(0, Math.min(1, Math.pow(norm, 0.65)));
}

function roasRatioToApplicant(ratio, mode, massGear) {
  const spec = getPartnerRoasModeSpec(mode, massGear);
  const r = Math.max(0, Math.min(1, Number(ratio) || 0));
  if (r <= 0.005) return spec.trackMin;
  if (r >= 0.995) return spec.trackMax;
  const raw = spec.trackMin + (spec.trackMax - spec.trackMin) * Math.pow(r, 1 / 0.65);
  let snapped = raw;
  if (raw < 1000) snapped = Math.round(raw / 10) * 10;
  else if (raw < 3000) snapped = Math.round(raw / 50) * 50;
  else snapped = Math.round(raw / 100) * 100;
  return Math.max(spec.trackMin, Math.min(spec.trackMax, Math.round(snapped)));
}

function roasConversionPctToRatio(pct) {
  const p = Number(pct);
  if (!Number.isFinite(p) || p <= ROAS_CONV_PCT_MIN) return 0;
  if (p >= ROAS_CONV_PCT_MAX) return 1;
  return Math.max(0, Math.min(1, (p - ROAS_CONV_PCT_MIN) / (ROAS_CONV_PCT_MAX - ROAS_CONV_PCT_MIN)));
}

function roasRatioToConversionPct(ratio) {
  const r = Math.max(0, Math.min(1, Number(ratio) || 0));
  const raw = ROAS_CONV_PCT_MIN + r * (ROAS_CONV_PCT_MAX - ROAS_CONV_PCT_MIN);
  return Math.max(ROAS_CONV_PCT_MIN, Math.min(ROAS_CONV_PCT_MAX, Math.round(raw * 10) / 10));
}

function roasConvertedToRatio(convertedCount, applicantCount, conversionRatioOpt) {
  const app = Math.max(1, Math.round(Number(applicantCount) || 1));
  const pct = (typeof conversionRatioOpt === 'number' && Number.isFinite(conversionRatioOpt) && conversionRatioOpt > 0)
    ? (conversionRatioOpt * 100)
    : ((Math.max(1, Math.round(Number(convertedCount) || 1)) / app) * 100);
  return roasConversionPctToRatio(pct);
}

function roasRatioToConverted(ratio, applicantCount) {
  const app = Math.max(1, Math.round(Number(applicantCount) || 1));
  const pct = roasRatioToConversionPct(ratio);
  return Math.max(1, Math.min(app, Math.round(app * (pct / 100))));
}

function formatRoasConversionPctText(convertedCount, applicantCount) {
  const pct = (Math.max(1, Number(convertedCount) || 1) / Math.max(1, Number(applicantCount) || 1)) * 100;
  if (pct >= 10) {
    const r1 = Math.round(pct * 10) / 10;
    return (Number.isInteger(r1) ? String(r1) : r1.toFixed(1)) + '%';
  }
  if (pct >= 0.1) {
    return (Math.round(pct * 10) / 10).toFixed(1) + '%';
  }
  return Math.max(0.01, Math.round(pct * 100) / 100).toFixed(2) + '%';
}

function resolveRoasRevenueMilestone(totalRevenueKrw) {
  const rev = Math.max(0, Number(totalRevenueKrw) || 0);
  if (rev >= 100000000) return { tier: 3, badge: '1억+ 달성' };
  if (rev >= 50000000) return { tier: 2, badge: '5천만+' };
  if (rev >= 10000000) return { tier: 1, badge: '1천만+' };
  return { tier: 0, badge: '' };
}

function computeRoasThrottleSimulation(metrics, simInput) {
  const m = (metrics && typeof metrics === 'object') ? metrics : {};
  const inp = (simInput && typeof simInput === 'object') ? simInput : {};
  const mode = (inp.mode === 'evergreen' || inp.mode === 'one_time')
    ? inp.mode
    : (m.recurrenceMode === 'one_time' ? 'one_time' : 'evergreen');
  const massGear = !!inp.massGear;
  const spec = getPartnerRoasModeSpec(mode, massGear);
  const isEvergreen = (mode === 'evergreen');
  const periodMult = spec.periodMult;

  const rawApp = Number(inp.applicantCount);
  const applicantCount = (Number.isFinite(rawApp) && rawApp > 0)
    ? Math.max(1, Math.min(1000000, Math.round(rawApp)))
    : spec.defaultApplicant;
  const rawConv = Number(inp.convertedCount);
  const convertedCount = Math.max(1, Math.min(applicantCount, Math.round(
    (Number.isFinite(rawConv) && rawConv >= 1) ? rawConv : Math.min(applicantCount, spec.defaultConverted)
  )));
  const conversionRatio = (typeof inp.conversionRatio === 'number' && Number.isFinite(inp.conversionRatio) && inp.conversionRatio > 0)
    ? inp.conversionRatio
    : (convertedCount / applicantCount);
  const conversionPctText = formatRoasConversionPctText(convertedCount, applicantCount);

  const rawInpPrice = (inp.unitPriceKrw !== undefined && inp.unitPriceKrw !== null && inp.unitPriceKrw !== '')
    ? Number(inp.unitPriceKrw)
    : NaN;
  const rawMetricPrice = Number(m.ticketPrice);
  const resolvedPrice = Number.isFinite(rawInpPrice)
    ? rawInpPrice
    : (Number.isFinite(rawMetricPrice) ? rawMetricPrice : 0);
  const unitPriceKrw = Math.max(0, Math.min(999999999, Math.round(resolvedPrice)));
  const isFree = (unitPriceKrw === 0);

  const rawUnitCost = Number(m.unitCost);
  const perPersonCostKrw = (Number.isFinite(rawUnitCost) && rawUnitCost >= 0) ? rawUnitCost : 0;
  const rawRegCost = Number(m.regularUnitCost);
  const regularPerPersonCostKrw = (Number.isFinite(rawRegCost) && rawRegCost >= perPersonCostKrw) ? rawRegCost : perPersonCostKrw;
  const rawPaidCost = Number(m.paidUnitCost);
  const paidPerPersonCostKrw = (Number.isFinite(rawPaidCost) && rawPaidCost >= 0) ? rawPaidCost : perPersonCostKrw;

  const totalCostKrw = Math.round(applicantCount * periodMult * perPersonCostKrw);
  const totalRegularCostKrw = Math.round(applicantCount * periodMult * regularPerPersonCostKrw);
  const totalPaidCostKrw = Math.round(applicantCount * periodMult * paidPerPersonCostKrw);
  const totalRevenueKrw = Math.round(convertedCount * periodMult * unitPriceKrw);
  const netProfitKrw = totalRevenueKrw - totalCostKrw;
  const savePct = totalRegularCostKrw > 0
    ? Math.max(0, Math.round(((totalRegularCostKrw - totalPaidCostKrw) / totalRegularCostKrw) * 100))
    : 0;
  const milestone = isFree ? { tier: 0, badge: '' } : resolveRoasRevenueMilestone(totalRevenueKrw);

  let hero;

  if (isFree) {
    const costRatio = Math.max(0, Math.min(1, applicantCount / Math.max(1, spec.trackMax)));
    const costCurve = Math.log(1 + 14 * costRatio) / Math.log(15);
    const barTotalPct = Math.round((30 + 70 * costCurve) * 10) / 10;
    const barCostSharePct = totalRegularCostKrw > 0
      ? Math.max(12, Math.min(88, Math.round((totalPaidCostKrw / totalRegularCostKrw) * 1000) / 10))
      : 50;
    const savedKrw = Math.max(0, totalRegularCostKrw - totalPaidCostKrw);
    hero = {
      tone: 'free',
      tier: 0,
      topLabel: isEvergreen ? '1년 무료 행사 발송비' : '무료 행사 발송비',
      topChip: '멤버십 단가 적용',
      topChipIcon: 'check-circle',
      heroValue: '발송비 ' + savePct + '% 절감',
      rightBadge: savedKrw > 0 ? (formatRoasCompactKrw(savedKrw) + ' 절약') : '멤버십 할인',
      rightBadgeIcon: savedKrw > 0 ? 'insight' : '',
      barTotalPct,
      barCostSharePct,
      barShowCost: totalRegularCostKrw > 0,
      ledgerLeft: '일반 발송비 ' + formatRoasCompactKrw(totalRegularCostKrw),
      ledgerRight: '멤버십 ' + formatRoasCompactKrw(totalPaidCostKrw),
      multipleLabel: '',
      breakevenCount: 0,
      recoveryPct: 100,
      savePct
    };
  } else {
    const refMaxConv = Math.max(1, Math.round(spec.trackMax * (ROAS_CONV_PCT_MAX / 100)));
    const refMaxRevenueKrw = Math.max(unitPriceKrw * periodMult * refMaxConv, 1);
    const isProfit = totalCostKrw > 0 && totalRevenueKrw >= totalCostKrw;
    const breakevenCount = totalCostKrw > 0
      ? Math.max(1, Math.ceil(totalCostKrw / Math.max(1, unitPriceKrw * periodMult)))
      : 1;

    const ledgerLeft = '발송비 ' + formatRoasCompactKrw(totalCostKrw);
    const ledgerRight = netProfitKrw >= 0
      ? ('순수익 ' + formatRoasCompactKrw(netProfitKrw, { plus: true }))
      : ('차액 -' + formatRoasCompactKrw(Math.abs(netProfitKrw)));

    if (totalCostKrw <= 0) {
      const revLin = Math.max(0, Math.min(1, totalRevenueKrw / refMaxRevenueKrw));
      const revCurve = revLin <= 0 ? 0 : (Math.log(1 + 24 * revLin) / Math.log(25));
      hero = {
        tone: 'profit',
        tier: milestone.tier,
        topLabel: isEvergreen ? '1년 예상 매출' : '1회 예상 매출',
        topChip: '활성 발송 슬롯 없음',
        topChipIcon: 'check-circle',
        heroValue: formatRoasCompactKrw(totalRevenueKrw, { plus: true }),
        rightBadge: '발송비 0원',
        rightBadgeIcon: '',
        barTotalPct: Math.round((22 + 78 * revCurve) * 10) / 10,
        barCostSharePct: 0,
        barShowCost: false,
        ledgerLeft,
        ledgerRight,
        multipleLabel: '',
        breakevenCount: 0,
        recoveryPct: 100,
        savePct
      };
    } else if (isProfit) {
      const returnPct = Math.round((totalRevenueKrw / totalCostKrw) * 100);
      const multiple = totalRevenueKrw / totalCostKrw;
      const fmtHud = formatRoasReturnHudMeta(returnPct, multiple);
      const revLin = Math.max(0, Math.min(1, totalRevenueKrw / refMaxRevenueKrw));
      const revCurve = revLin <= 0 ? 0 : (Math.log(1 + 24 * revLin) / Math.log(25));
      const barTotalPct = Math.round((22 + 78 * revCurve) * 10) / 10;
      const barCostSharePct = Math.max(4, Math.min(36, Math.round((totalCostKrw / Math.max(1, totalRevenueKrw)) * 1000) / 10));
      hero = {
        tone: 'profit',
        tier: milestone.tier,
        topLabel: isEvergreen ? '1년 예상 매출' : '1회 예상 매출',
        topChip: (isEvergreen ? '월 ' : '') + '단 ' + breakevenCount.toLocaleString('ko-KR') + '명 결제 시 본전',
        topChipIcon: 'check-circle',
        heroValue: formatRoasCompactKrw(totalRevenueKrw, { plus: true }),
        rightBadge: fmtHud.multipleLabel.length <= 6
          ? ('발송비의 ' + fmtHud.multipleLabel)
          : fmtHud.multipleLabel,
        rightBadgeIcon: 'trend-up',
        barTotalPct,
        barCostSharePct,
        barShowCost: true,
        ledgerLeft,
        ledgerRight,
        multipleLabel: fmtHud.multipleLabel,
        breakevenCount,
        recoveryPct: 100,
        savePct
      };
    } else {
      const recoveryPct = totalCostKrw > 0 ? Math.max(0, Math.min(99, Math.round((totalRevenueKrw / totalCostKrw) * 100))) : 0;
      const refMaxCost = Math.max(spec.trackMax * periodMult * Math.max(perPersonCostKrw, 1), 1);
      const costLin = Math.max(0, Math.min(1, totalCostKrw / refMaxCost));
      const costCurve = Math.log(1 + 14 * costLin) / Math.log(15);
      const recRatio = totalRevenueKrw / Math.max(1, totalCostKrw);
      const warnScore = Math.max(0, Math.min(1, 0.45 * costCurve + 0.55 * recRatio));
      const barTotalPct = Math.round((22 + 56 * warnScore) * 10) / 10;
      const barCostSharePct = Math.max(25, Math.min(82, Math.round((1 - recRatio * 0.65) * 1000) / 10));
      hero = {
        tone: 'warn',
        tier: 0,
        topLabel: isEvergreen ? '1년 예상 매출' : '1회 예상 매출',
        topChip: (isEvergreen ? '월 ' : '') + breakevenCount.toLocaleString('ko-KR') + '명부터 수익 전환',
        topChipIcon: 'clock',
        heroValue: formatRoasCompactKrw(totalRevenueKrw, { plus: true }),
        rightBadge: '발송비 회수율 ' + recoveryPct + '%',
        rightBadgeIcon: 'trend-up',
        barTotalPct,
        barCostSharePct,
        barShowCost: true,
        ledgerLeft,
        ledgerRight,
        multipleLabel: '',
        breakevenCount,
        recoveryPct,
        savePct
      };
    }
  }

  const leftRatio = roasApplicantToRatio(applicantCount, mode, massGear);
  const rightRatio = roasConvertedToRatio(convertedCount, applicantCount, conversionRatio);

  const freeAlimRate = Number((PARTNER_TIER_POLICY_CONFIG.unitRatesKrw && PARTNER_TIER_POLICY_CONFIG.unitRatesKrw.free && PARTNER_TIER_POLICY_CONFIG.unitRatesKrw.free.alimtalk) || 12);
  const paidAlimRate = Number((PARTNER_TIER_POLICY_CONFIG.unitRatesKrw && PARTNER_TIER_POLICY_CONFIG.unitRatesKrw.paid && PARTNER_TIER_POLICY_CONFIG.unitRatesKrw.paid.alimtalk) || 6.5);
  const memberTier = m.memberTier || 'prospect';
  const unitRateHint = (memberTier === 'paid')
    ? ('멤버십 단가 적용 기준 (알림톡 ' + paidAlimRate + '원)')
    : ('멤버십 이용 시 알림톡 ' + freeAlimRate + '원 → ' + paidAlimRate + '원');

  return {
    mode,
    massGear,
    isEvergreen,
    periodMult,
    memberTier,
    unitPriceKrw,
    isFree,
    applicantCount,
    convertedCount,
    conversionRatio,
    conversionPctText,
    applicantBadgeText: (isEvergreen ? '월 ' : '') + applicantCount.toLocaleString('ko-KR') + '명',
    convertedBadgeText: (isEvergreen ? '월 ' : '') + convertedCount.toLocaleString('ko-KR') + '명 (' + conversionPctText + ')',
    leftRatio,
    rightRatio,
    leftSliderVal: Math.round(leftRatio * 1000),
    rightSliderVal: Math.round(rightRatio * 1000),
    leftMinLabel: spec.minLabel,
    leftMaxLabel: spec.maxLabel,
    leftTrackMax: spec.trackMax,
    totalCostKrw,
    totalRegularCostKrw,
    totalPaidCostKrw,
    totalRevenueKrw,
    netProfitKrw,
    savePct,
    milestone,
    hero,
    unitRateHint
  };
}

function buildSimRoasMembershipCardHtml(campaign, coreCtxInput, opts) {
  const o = opts || {};
  const m = computeActiveSlotsRoasMetrics(campaign, coreCtxInput, o.activeSlots, o.state);
  if (!m) return '';

  const sim = computeRoasThrottleSimulation(m, o.simState || { mode: m.recurrenceMode });
  const cardIdAttr = o.isPrimaryId ? ' id="ib-sim-roas-membership-card"' : '';
  const locKey = esc(o.location || 'drawer');
  const priceInputId = 'ib-roas-price-input-' + locKey;
  const isEditingPrice = !!(ST && ST.selfEdit && ST.selfEdit.roasPriceEditing && ST.selfEdit.roasPriceEditing[locKey]);

  const priceBadgeLabel = sim.isFree
    ? '객단가 0원(무료)'
    : ('객단가 ' + formatRoasCompactKrw(sim.unitPriceKrw, { plus: false }));

  const inlinePriceControlHtml = isEditingPrice
    ? (
        '<span class="ib-roas-inline-editor" data-roas-inline-editor="1">' +
          '<input type="text" inputmode="numeric" class="ib-roas-inline-inp" id="' + priceInputId + '" data-roas-price-input="1" value="' + (sim.unitPriceKrw > 0 ? sim.unitPriceKrw.toLocaleString('ko-KR') : '0') + '" placeholder="예: 200,000" aria-label="본상품 객단가 입력">' +
          '<span class="ib-roas-inline-unit">원</span>' +
          '<button type="button" class="ib-roas-inline-apply" data-roas-price-apply="1">적용</button>' +
        '</span>'
      )
    : '<button type="button" class="ib-roas-price-badge-btn" data-roas-price-edit-toggle="1" title="탭해서 객단가 수정"><span>' + esc(priceBadgeLabel) + '</span>' + gmtUiIcon('pen', 14) + '</button>';

  const modeSegHtml =
    '<div class="ib-roas-mode-seg" role="tablist" aria-label="모집 주기 전환">' +
      '<button type="button" class="ib-roas-mode-btn' + (sim.mode === 'one_time' ? ' is-active' : '') + '" data-roas-mode-btn="one_time" role="tab" aria-selected="' + (sim.mode === 'one_time' ? 'true' : 'false') + '">1회 모집</button>' +
      '<button type="button" class="ib-roas-mode-btn' + (sim.mode === 'evergreen' ? ' is-active' : '') + '" data-roas-mode-btn="evergreen" role="tab" aria-selected="' + (sim.mode === 'evergreen' ? 'true' : 'false') + '">1년 상시</button>' +
    '</div>';

  const unifiedCtaMeta = resolvePartnerUnifiedCtaMeta(o.state || ST, campaign);
  const ctaBtnHtml = o.hideCta
    ? ''
    : '<button type="button" class="ib-roas-primary-cta" id="btn-roas-unified-cta-' + locKey + '" data-open-membership-modal="' + locKey + '" data-cta-action="' + esc(unifiedCtaMeta.action) + '"' + (unifiedCtaMeta.disabled ? ' disabled' : '') + '>' + esc(unifiedCtaMeta.label) + '</button>';

  const closeBtnHtml = o.showCloseBtn
    ? '<button type="button" class="pe-sheet-close" id="btn-ib-summary-drawer-close" aria-label="닫기">✕</button>'
    : '';

  const alimRateVal = Number((m.rates && m.rates.alimtalk) || 12);
  const ftRateVal = Number((m.rates && (m.rates.friendtalk != null ? m.rates.friendtalk : m.rates.friendtalk_or_carousel)) || 35);
  const leftFillPct = Math.round(sim.leftRatio * 1000) / 10;
  const rightFillPct = Math.round(sim.rightRatio * 1000) / 10;
  const h = sim.hero;

  return (
    '<div class="ib-roas-dash"' + cardIdAttr +
      ' data-roas-card-loc="' + locKey + '"' +
      ' data-roas-member-tier="' + esc(m.memberTier) + '"' +
      ' data-roas-recurrence-mode="' + esc(sim.mode) + '"' +
      ' data-roas-mass-gear="' + (sim.massGear ? '1' : '0') + '"' +
      ' data-roas-alimtalk-rate="' + alimRateVal + '"' +
      ' data-roas-friendtalk-rate="' + ftRateVal + '"' +
      ' data-roas-total-slots="' + m.totalSlots + '"' +
      ' data-roas-cost-per-lead="' + esc(m.unitCostTxt) + '"' +
      ' data-roas-cost-100="' + m.cost100 + '"' +
      ' data-roas-ticket-price="' + sim.unitPriceKrw + '"' +
      ' data-roas-applicant-count="' + sim.applicantCount + '"' +
      ' data-roas-converted-count="' + sim.convertedCount + '">' +
      '<div class="ib-roas-dash-head">' +
        '<div class="ib-roas-headline">예상 매출 시뮬레이션</div>' +
        closeBtnHtml +
      '</div>' +
      '<div class="ib-roas-top-controls">' +
        modeSegHtml +
        inlinePriceControlHtml +
      '</div>' +
      '<div class="ib-roas-hero-card is-' + esc(h.tone) + '" data-roas-hero="1" data-revenue-tier="' + h.tier + '">' +
        '<div class="ib-roas-hero-top">' +
          '<span class="ib-roas-hero-label" data-roas-hero-label="1">' + esc(h.topLabel) + '</span>' +
          '<span class="ib-roas-hero-chip" data-roas-hero-chip="1">' + (h.topChipIcon ? gmtUiIcon(h.topChipIcon, 14) : '') + '<span>' + esc(h.topChip) + '</span></span>' +
        '</div>' +
        '<div class="ib-roas-hero-mid">' +
          '<div class="ib-roas-hero-num" data-roas-hero-value="1">' + esc(h.heroValue) + '</div>' +
          '<span class="ib-roas-hero-badge" data-roas-hero-badge="1">' + (h.rightBadgeIcon ? gmtUiIcon(h.rightBadgeIcon, 14) : '') + '<span>' + esc(h.rightBadge) + '</span></span>' +
        '</div>' +
        '<div class="ib-roas-hbar-track" data-roas-hbar-track="1" aria-hidden="true">' +
          '<div class="ib-roas-hbar-fill" data-roas-hbar-fill="1" style="width:' + h.barTotalPct + '%">' +
            '<span class="ib-roas-hbar-cost" data-roas-hbar-cost="1" style="width:' + h.barCostSharePct + '%"' + (h.barShowCost ? '' : ' hidden') + '></span>' +
            '<span class="ib-roas-hbar-rev" data-roas-hbar-rev="1"></span>' +
          '</div>' +
        '</div>' +
        '<div class="ib-roas-hero-ledger">' +
          '<span class="ib-roas-ledger-item is-cost"><span class="ib-roas-dot is-cost" aria-hidden="true"></span><span data-roas-ledger-left="1">' + esc(h.ledgerLeft) + '</span></span>' +
          '<span class="ib-roas-ledger-item is-net"><span class="ib-roas-dot is-net" aria-hidden="true"></span><span data-roas-ledger-right="1">' + esc(h.ledgerRight) + '</span></span>' +
        '</div>' +
      '</div>' +
      '<div class="ib-roas-sliders" data-roas-sliders="1">' +
        '<div class="ib-roas-slider-row">' +
          '<div class="ib-roas-slider-head">' +
            '<span class="ib-roas-slider-kicker">신청·발송 모수</span>' +
            '<div class="ib-roas-slider-right-ctl">' +
              '<button type="button" class="ib-roas-mass-chip' + (sim.massGear ? ' is-active' : '') + '" data-roas-mass-toggle="1" aria-pressed="' + (sim.massGear ? 'true' : 'false') + '">대량 1만+</button>' +
              '<button type="button" class="ib-roas-val-pill" data-roas-val-edit="left" title="탭해서 신청 인원 직접 입력">' +
                '<span data-roas-applicant-label="1">' + esc(sim.applicantBadgeText) + '</span>' +
                '<span class="ib-roas-val-pen" aria-hidden="true">' + gmtUiIcon('pen', 14) + '</span>' +
              '</button>' +
              '<span class="ib-roas-pop-editor is-right" data-roas-pop-editor="left" hidden>' +
                '<input type="text" inputmode="numeric" class="ib-roas-pop-inp" data-roas-pop-inp="left" value="' + sim.applicantCount + '" aria-label="신청 인원 직접 입력">' +
                '<span class="ib-roas-pop-unit">명</span>' +
                '<button type="button" class="ib-roas-pop-apply" data-roas-pop-apply="left">적용</button>' +
              '</span>' +
            '</div>' +
          '</div>' +
          '<input type="range" class="ib-roas-range" data-roas-slider="left" min="0" max="1000" step="1" value="' + sim.leftSliderVal + '" style="--roas-fill:' + leftFillPct + '%" aria-label="신청·발송 모수 조절">' +
          '<div class="ib-roas-slider-scale">' +
            '<span data-roas-left-min="1">' + esc(sim.leftMinLabel) + '</span>' +
            '<span data-roas-left-max="1">' + esc(sim.leftMaxLabel) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="ib-roas-slider-row">' +
          '<div class="ib-roas-slider-head">' +
            '<span class="ib-roas-slider-kicker">결제 전환</span>' +
            '<div class="ib-roas-slider-right-ctl">' +
              '<button type="button" class="ib-roas-val-pill" data-roas-val-edit="right" title="탭해서 결제 인원 직접 입력">' +
                '<span data-roas-converted-label="1">' + esc(sim.convertedBadgeText) + '</span>' +
                '<span class="ib-roas-val-pen" aria-hidden="true">' + gmtUiIcon('pen', 14) + '</span>' +
              '</button>' +
              '<span class="ib-roas-pop-editor is-right" data-roas-pop-editor="right" hidden>' +
                '<input type="text" inputmode="numeric" class="ib-roas-pop-inp" data-roas-pop-inp="right" value="' + sim.convertedCount + '" aria-label="결제 인원 직접 입력">' +
                '<span class="ib-roas-pop-unit">명</span>' +
                '<button type="button" class="ib-roas-pop-apply" data-roas-pop-apply="right">적용</button>' +
              '</span>' +
            '</div>' +
          '</div>' +
          '<input type="range" class="ib-roas-range" data-roas-slider="right" min="0" max="1000" step="1" value="' + sim.rightSliderVal + '" style="--roas-fill:' + rightFillPct + '%" aria-label="결제 전환율 조절">' +
          '<div class="ib-roas-slider-scale">' +
            '<span>0.5%</span>' +
            '<span>15%</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ib-roas-rate-hint" data-roas-rate-hint="1">' + esc(sim.unitRateHint) + '</div>' +
      ctaBtnHtml +
    '</div>'
  );
}

function renderDailySlotBadgeAndPanel(slotStatus) {
  const s = (slotStatus && typeof slotStatus === 'object') ? slotStatus : { limit: 3, used: 0, remaining: 3, isClosed: false };
  ST.dailySlotStatus = Object.assign({}, s);
  const badge = $('#ib-daily-free-slot-badge');
  const textEl = $('#ib-daily-free-slot-text');
  const closedPanel = $('#ib-daily-slot-closed-panel');
  const submitBtn = $('#btn-submit-linked-expert-request');
  const v10Tier = resolveCurrentV10PlanTier();
  const hasFastTrack = (v10Tier === 'membership_monthly' || v10Tier === 'membership_annual' || v10Tier === 'operator' || !!ST.paidOrderId);

  const lim = Math.max(1, Number(s.limit) || 3);
  const rem = Math.max(0, Number.isFinite(Number(s.remaining)) ? Number(s.remaining) : Math.max(0, lim - (Number(s.used) || 0)));
  const isClosed = !!(s.isClosed === true || rem <= 0);

  if (badge) {
    badge.classList.toggle('is-closed', isClosed && !hasFastTrack);
    badge.setAttribute('data-slot-remaining', String(rem));
    badge.setAttribute('data-slot-limit', String(lim));
    badge.setAttribute('data-slot-closed', isClosed ? '1' : '0');
  }
  if (textEl) {
    if (hasFastTrack) {
      textEl.textContent = '⚡ 패스트트랙 적용 중 — 일일 슬롯 대기 없이 24~48시간 우선 세팅';
    } else if (isClosed) {
      textEl.textContent = '🔒 오늘의 무료 전문가 세팅 슬롯 마감 (0/' + lim + '건)';
    } else {
      textEl.textContent = '🔥 오늘 남은 무료 전문가 세팅 슬롯: ' + rem + '/' + lim + '건';
    }
  }
  if (closedPanel) {
    closedPanel.hidden = !(isClosed && !hasFastTrack);
  }
  if (submitBtn) {
    if (hasFastTrack) {
      submitBtn.textContent = '⚡ 패스트트랙 전문가 세팅 접수 완료하기 →';
      submitBtn.hidden = false;
    } else if (isClosed) {
      submitBtn.hidden = true;
    } else {
      submitBtn.textContent = '무료 전문가 세팅 응모 완료하기 →';
      submitBtn.hidden = false;
    }
  }
  return s;
}

async function refreshDailyFreeSlotStatus(opts) {
  const o = opts || {};
  const proxyUrl = getProxyUrl();
  if (!proxyUrl || typeof fetch !== 'function' || o.offlineFallback) {
    return renderDailySlotBadgeAndPanel(ST.dailySlotStatus || { limit: 3, used: 0, remaining: 3, isClosed: false });
  }
  try {
    const resp = await fetch(proxyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'get_daily_slot_status' })
    });
    const data = await resp.json();
    if (data && data.ok) {
      return renderDailySlotBadgeAndPanel(data);
    }
  } catch (e) {}
  return renderDailySlotBadgeAndPanel(ST.dailySlotStatus || { limit: 3, used: 0, remaining: 3, isClosed: false });
}

function saveNextDayWaitlistSlot() {
  const inp = $('#inp-channel-search-id');
  const searchId = String((inp && inp.value) || (ST.channelLink && ST.channelLink.channel_search_id) || '').trim();
  const entry = {
    savedAt: new Date().toISOString(),
    brandName: ST.brandName || (ST.partnerInfo && ST.partnerInfo.businessName) || '',
    channel_search_id: searchId,
    slotOpenAt: '내일 오전 09:00 (KST)',
    hasPendingScenario: !!(ST.pendingV94Master || ST.lastGeneratedCampaign)
  };
  try {
    localStorage.setItem('gmt_v103_nextday_waitlist', JSON.stringify(entry));
  } catch (e) {}
  ST.nextDayWaitlistSaved = entry;
  const conf = $('#ib-waitlist-saved-confirm');
  if (conf) {
    conf.hidden = false;
    conf.textContent = '✅ 내일 오전 9시 무료 슬롯 오픈 대기가 저장되었습니다! 작성하신 시나리오' + (searchId ? (' 및 채널(' + searchId + ')') : '') + '는 그대로 유지됩니다.';
  }
  showBotToast('🔔 내일 오전 9시 무료 슬롯 오픈 대기로 안전하게 저장했어요.');
  return entry;
}

/* ── 토스페이먼츠 표준 결제 어댑터 (window.GmtPaymentAdapter) ── */
const GmtPaymentAdapter = {
  getSkuCatalog: function () {
    const spec = (Engine && Engine.GMT_V10_PRICING_SPEC) || (typeof window !== 'undefined' && window.GMT_V10_PRICING_SPEC) || null;
    return (spec && spec.skus) ? JSON.parse(JSON.stringify(spec.skus)) : {};
  },
  getCurrentV10PlanTier: function () {
    return resolveCurrentV10PlanTier();
  },
  validateSkuEligibility: function (sku, currentTierOpt) {
    const curTier = currentTierOpt || resolveCurrentV10PlanTier();
    if (Engine && typeof Engine.validateV10SkuEligibility === 'function') {
      return Engine.validateV10SkuEligibility(sku, curTier);
    }
    return { ok: false, errorCode: 'ENGINE_UNAVAILABLE', message: '가격 엔진을 불러올 수 없습니다.' };
  },
  prepareOrder: async function (sku, context) {
    const ctx = (context && typeof context === 'object') ? context : {};
    const curTier = ctx.currentV10PlanTier || resolveCurrentV10PlanTier();
    const guard = GmtPaymentAdapter.validateSkuEligibility(sku, curTier);
    if (!guard.ok) {
      return guard;
    }
    const proxyUrl = ctx.proxyUrl || getProxyUrl();
    const reqBody = {
      action: 'prepare_payment_order',
      sku: sku,
      currentV10PlanTier: curTier,
      v10PlanTier: curTier,
      tier: (ST.quota && ST.quota.tier) || (ST.partnerInfo && ST.partnerInfo.tier) || '',
      kakao_user_id: (ST.user && ST.user.kakao_user_id) || (ST.partnerInfo && ST.partnerInfo.kakao_user_id) || '',
      userToken: ST.userToken || ST.partnerToken || '',
      customerName: ctx.customerName || (ST.partnerInfo && ST.partnerInfo.ownerName) || (ST.user && ST.user.name) || '파트너님',
      phone: ctx.phone || (ST.partnerInfo && ST.partnerInfo.phone) || (ST.user && ST.user.phone) || '',
      channelName: ctx.channelName || ST.brandName || (ST.partnerInfo && ST.partnerInfo.businessName) || ''
    };

    if (proxyUrl && typeof fetch === 'function') {
      const resp = await fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(reqBody)
      });
      const data = await resp.json();
      return data;
    }

    const localOid = 'GMT_ORD_' + Date.now() + '_' + Math.floor(100000 + Math.random() * 900000);
    return {
      ok: true,
      orderId: localOid,
      sku: sku,
      amount: guard.spec.amount,
      orderName: guard.spec.orderName,
      grantsTier: guard.spec.grantsTier || '',
      currentV10PlanTier: curTier,
      localFallback: true
    };
  },
  startCheckout: async function (sku, context) {
    const ctx = (context && typeof context === 'object') ? context : {};
    const orderRes = await GmtPaymentAdapter.prepareOrder(sku, ctx);
    if (!orderRes || !orderRes.ok) {
      return orderRes || { ok: false, errorCode: 'ORDER_PREPARE_FAILED', message: '주문 준비에 실패했습니다.' };
    }

    const baseHref = (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null')
      ? (window.location.origin + window.location.pathname)
      : 'https://gomawartalk.com/checkout';
    const tossParams = {
      amount: Number(orderRes.amount),
      orderId: String(orderRes.orderId),
      orderName: String(orderRes.orderName),
      customerName: String(ctx.customerName || orderRes.customerName || (ST.partnerInfo && ST.partnerInfo.ownerName) || '파트너님'),
      successUrl: ctx.successUrl || (baseHref + '?tossResult=success&sku=' + encodeURIComponent(sku) + '&orderId=' + encodeURIComponent(orderRes.orderId)),
      failUrl: ctx.failUrl || (baseHref + '?tossResult=fail&sku=' + encodeURIComponent(sku))
    };

    const clientKey = String((ctx.tossClientKey || (PARTNER_BOT_CONFIG && PARTNER_BOT_CONFIG.tossClientKey) || '')).trim();
    if (clientKey && typeof window !== 'undefined' && typeof window.TossPayments === 'function') {
      const tossSdk = window.TossPayments(clientKey);
      const sdkRes = await tossSdk.requestPayment('카드', tossParams);
      return {
        ok: true,
        mode: 'toss_payments_sdk',
        orderId: orderRes.orderId,
        amount: orderRes.amount,
        orderName: orderRes.orderName,
        grantsTier: orderRes.grantsTier || '',
        tossParams: tossParams,
        sdkResult: sdkRes
      };
    }

    ST.paidOrderId = orderRes.orderId;
    if (orderRes.grantsTier) {
      ST.v10PlanTier = orderRes.grantsTier;
      if (ST.quota && typeof ST.quota === 'object') {
        ST.quota.v10PlanTier = orderRes.grantsTier;
      }
      if (typeof syncHubMetaBar === 'function') syncHubMetaBar();
    }
    return {
      ok: true,
      mode: 'pre_order_fast_track',
      orderId: orderRes.orderId,
      amount: orderRes.amount,
      orderName: orderRes.orderName,
      grantsTier: orderRes.grantsTier || '',
      tossParams: tossParams
    };
  }
};
if (typeof window !== 'undefined') {
  window.GmtPaymentAdapter = GmtPaymentAdapter;
}

function renderMembershipCheckoutSkus() {
  const host = $('#ib-checkout-sku-list');
  const statusEl = $('#ib-checkout-status-box');
  const proceedBtn = $('#btn-checkout-proceed');
  if (!host) return;
  const catalog = GmtPaymentAdapter.getSkuCatalog();
  const curTier = resolveCurrentV10PlanTier();
  const isAnnualMember = (curTier === 'membership_annual' || curTier === 'operator');
  const skuOrder = [
    'membership_annual',
    'membership_monthly',
    'annual_plus_concierge_bundle',
    'concierge_single_general',
    'concierge_single_annual_member'
  ];

  host.innerHTML = skuOrder.map(skuKey => {
    const item = catalog[skuKey];
    if (!item) return '';
    const isLocked = !!(item.requiresAnnualMembership && !isAnnualMember);
    const isSelected = (V103_CHECKOUT_STATE.selectedSku === skuKey);
    return (
      '<button type="button" class="ib-checkout-sku-card' + (isSelected ? ' is-selected' : '') + (isLocked ? ' is-locked' : '') + '" data-checkout-sku="' + esc(skuKey) + '" data-sku-locked="' + (isLocked ? '1' : '0') + '">' +
        '<div class="ib-checkout-sku-top">' +
          '<span class="ib-checkout-sku-name">' + (isLocked ? gmtUiIcon('lock', 14) : '') + '<span>' + esc(item.shortTitle) + '</span></span>' +
          '<span class="ib-checkout-sku-badge">' + esc(isLocked ? '연간 멤버십 보유 시 해금' : item.badge) + '</span>' +
        '</div>' +
        '<div class="ib-checkout-sku-price">' + esc(item.priceLabel) + '</div>' +
        '<div class="ib-checkout-sku-desc">' + esc(item.summary) + '</div>' +
      '</button>'
    );
  }).join('');

  $$('[data-checkout-sku]', host).forEach(btn => {
    btn.onclick = () => {
      const skuKey = btn.dataset.checkoutSku;
      const check = GmtPaymentAdapter.validateSkuEligibility(skuKey, curTier);
      V103_CHECKOUT_STATE.selectedSku = skuKey;
      renderMembershipCheckoutSkus();
      if (!check.ok && statusEl) {
        statusEl.hidden = false;
        statusEl.className = 'ib-checkout-status-box is-warn';
        statusEl.textContent = '🔒 ' + check.message;
      } else if (statusEl) {
        statusEl.hidden = true;
        statusEl.textContent = '';
      }
    };
  });

  if (proceedBtn) {
    const curCheck = GmtPaymentAdapter.validateSkuEligibility(V103_CHECKOUT_STATE.selectedSku, curTier);
    const curItem = catalog[V103_CHECKOUT_STATE.selectedSku];
    proceedBtn.disabled = V103_CHECKOUT_STATE.busy || !curCheck.ok;
    proceedBtn.innerHTML = !curCheck.ok
      ? (gmtUiIcon('lock', 15) + '<span>연간 멤버십 전용 특혜 (연간 패키지 또는 단건 정가 선택)</span>')
      : (gmtUiIcon('crown', 15) + '<span>' + esc((curItem ? (curItem.shortTitle + ' (' + Number(curItem.amount).toLocaleString() + '원)') : '선택한 플랜') + ' 패스트트랙 신청하기') + '</span>');
  }
}

function openMembershipCheckoutModal(opts) {
  const o = opts || {};
  V103_CHECKOUT_STATE.selectedSku = o.defaultSku || 'membership_annual';
  V103_CHECKOUT_STATE.source = o.source || 'simulator';
  V103_CHECKOUT_STATE.autoResumeSubmit = !!o.autoResumeSubmit;
  V103_CHECKOUT_STATE.busy = false;
  const modal = $('#ib-membership-checkout-modal');
  const statusEl = $('#ib-checkout-status-box');
  if (statusEl) { statusEl.hidden = true; statusEl.textContent = ''; }
  renderMembershipCheckoutSkus();
  if (modal) modal.hidden = false;
  return true;
}

function closeMembershipCheckoutModal() {
  const modal = $('#ib-membership-checkout-modal');
  if (modal) modal.hidden = true;
  return true;
}

async function executeMembershipCheckoutProceed() {
  if (V103_CHECKOUT_STATE.busy) return null;
  const statusEl = $('#ib-checkout-status-box');
  const sku = V103_CHECKOUT_STATE.selectedSku || 'membership_annual';
  const curTier = resolveCurrentV10PlanTier();
  const guard = GmtPaymentAdapter.validateSkuEligibility(sku, curTier);
  if (!guard.ok) {
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.className = 'ib-checkout-status-box is-warn';
      statusEl.textContent = '🔒 ' + guard.message;
    }
    return guard;
  }

  V103_CHECKOUT_STATE.busy = true;
  renderMembershipCheckoutSkus();
  try {
    const res = await GmtPaymentAdapter.startCheckout(sku, {
      currentV10PlanTier: curTier,
      autoResumeSubmit: V103_CHECKOUT_STATE.autoResumeSubmit
    });
    V103_CHECKOUT_STATE.busy = false;
    if (!res || !res.ok) {
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.className = 'ib-checkout-status-box is-warn';
        statusEl.textContent = '⚠️ ' + ((res && res.message) || '결제 주문을 준비하지 못했습니다.');
      }
      renderMembershipCheckoutSkus();
      return res;
    }

    if (statusEl) {
      statusEl.hidden = false;
      statusEl.className = 'ib-checkout-status-box is-ok';
      statusEl.textContent = '✅ 패스트트랙 주문 접수 완료 (' + res.orderId + ' · ' + Number(res.amount).toLocaleString() + '원) — 24~48시간 우선 처리가 적용되었습니다.';
    }
    showBotToast('👑 패스트트랙 주문(' + res.orderId + ')이 접수되었습니다!');
    if (typeof renderDailySlotBadgeAndPanel === 'function') {
      renderDailySlotBadgeAndPanel(ST.dailySlotStatus || { limit: 3, used: 3, remaining: 0, isClosed: true });
    }
    renderMembershipCheckoutSkus();

    if (V103_CHECKOUT_STATE.autoResumeSubmit && ST.channelLink && ST.channelLink.channel_search_id && ST.channelLink.admin_email_invited) {
      closeMembershipCheckoutModal();
      await submitLinkedExpertRequest();
    }
    return res;
  } catch (err) {
    V103_CHECKOUT_STATE.busy = false;
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.className = 'ib-checkout-status-box is-warn';
      statusEl.textContent = '⚠️ 결제 준비 중 오류가 발생했습니다: ' + String((err && err.message) || err);
    }
    renderMembershipCheckoutSkus();
    return { ok: false, error: String((err && err.message) || err) };
  }
}

/* ═══════════════ Stage 19 (V11.9): 듀오톤 악센트 SVG UI 아이콘 헬퍼 (stroke-width 1.9 + fill-opacity 0.16) ═══════════════ */
const GMT_UI_ICON_PATHS = {
  insight: '<path d="M8 1.6L9.55 5.95L13.9 7.5L9.55 9.05L8 13.4L6.45 9.05L2.1 7.5L6.45 5.95Z" fill="currentColor" fill-opacity="0.18"/><path d="M12.8 2.1V4.3M11.7 3.2H13.9"/>',
  sparkles: '<path d="M7.6 1.7L9 5.6L12.9 7L9 8.4L7.6 12.3L6.2 8.4L2.3 7L6.2 5.6Z" fill="currentColor" fill-opacity="0.18"/><path d="M12.5 9.8L13.2 11.7L15.1 12.4L13.2 13.1L12.5 15L11.8 13.1L9.9 12.4L11.8 11.7Z" fill="currentColor" fill-opacity="0.16" stroke-width="1.4"/>',
  pen: '<path d="M11.2 2.2a1.45 1.45 0 0 1 2.05 2.05L5.7 11.8l-3.1.85.85-3.1L11.2 2.2Z" fill="currentColor" fill-opacity="0.16"/><path d="M9.75 3.65l2.45 2.45"/>',
  clock: '<circle cx="8" cy="8" r="5.8" fill="currentColor" fill-opacity="0.15"/><path d="M8 4.6V8.1L10.4 9.5"/>',
  bolt: '<path d="M9.1 1.6L3.4 8.7H7.9L6.9 14.4L12.6 7.3H8.1L9.1 1.6Z" fill="currentColor" fill-opacity="0.2"/>',
  branch: '<circle cx="4.4" cy="3.6" r="1.65" fill="currentColor" fill-opacity="0.22"/><circle cx="11.6" cy="5.2" r="1.65" fill="currentColor" fill-opacity="0.22"/><circle cx="4.4" cy="12.4" r="1.65" fill="currentColor" fill-opacity="0.22"/><path d="M4.4 5.25v5.5M4.4 10.6c0-2.6 7.2-1.7 7.2-3.75"/>',
  shield: '<path d="M8 1.75L13.2 3.7V7.85C13.2 11.2 11 13.5 8 14.45C5 13.5 2.8 11.2 2.8 7.85V3.7L8 1.75Z" fill="currentColor" fill-opacity="0.18"/><path d="M5.65 8.15L7.25 9.75L10.45 6.45"/>',
  star: '<path d="M8 1.9L9.85 5.65L13.95 6.25L11 9.1L11.7 13.2L8 11.25L4.3 13.2L5 9.1L2.05 6.25L6.15 5.65L8 1.9Z" fill="currentColor" fill-opacity="0.2"/>',
  bell: '<path d="M12.3 10.8H3.7L4.85 9.2V6.6A3.15 3.15 0 0 1 8 3.45a3.15 3.15 0 0 1 3.15 3.15V9.2l1.15 1.6Z" fill="currentColor" fill-opacity="0.18"/><path d="M6.7 12.95a1.4 1.4 0 0 0 2.6 0"/>',
  target: '<circle cx="8" cy="8" r="5.7" fill="currentColor" fill-opacity="0.14"/><circle cx="8" cy="8" r="2.9" fill="currentColor" fill-opacity="0.18"/><circle cx="8" cy="8" r="0.95" fill="currentColor" stroke="none"/>',
  pause: '<rect x="4.5" y="3.1" width="2.4" height="9.8" rx="0.9" fill="currentColor" fill-opacity="0.22"/><rect x="9.1" y="3.1" width="2.4" height="9.8" rx="0.9" fill="currentColor" fill-opacity="0.22"/>',
  'trend-up': '<path d="M2.2 12.2L6.1 7.8L8.8 10.2L13.8 4.4V12.2Z" fill="currentColor" fill-opacity="0.14" stroke="none"/><path d="M2.2 11.4L6.1 7.3L8.8 9.9L13.8 4.6"/><path d="M9.8 4.6H13.8V8.6"/>',
  'check-circle': '<circle cx="8" cy="8" r="5.8" fill="currentColor" fill-opacity="0.18"/><path d="M5.45 8.15L7.2 9.9L10.75 6.3"/>',
  'cursor-click': '<path d="M4.1 2.4L12.1 6.7L8.5 8.1L7.1 11.7L4.1 2.4Z" fill="currentColor" fill-opacity="0.2"/><path d="M9.7 9.7L12.8 12.8"/>',
  'dot-unread': '<circle cx="8" cy="8" r="5.35" stroke-dasharray="2.4 2.4"/><circle cx="8" cy="8" r="2.2" fill="currentColor" fill-opacity="0.28"/>',
  'eye-off': '<path d="M2.1 8C3.4 5.3 5.55 4.1 8 4.1s4.6 1.2 5.9 3.9C12.6 10.7 10.45 11.9 8 11.9S3.4 10.7 2.1 8Z" fill="currentColor" fill-opacity="0.14"/><path d="M2.9 2.9L13.1 13.1"/>',
  eye: '<path d="M2 8C3.35 5.25 5.5 4 8 4s4.65 1.25 6 4c-1.35 2.75-3.5 4-6 4S3.35 10.75 2 8Z" fill="currentColor" fill-opacity="0.16"/><circle cx="8" cy="8" r="2" fill="currentColor" fill-opacity="0.25"/>',
  lock: '<rect x="3.2" y="7.1" width="9.6" height="6.7" rx="1.8" fill="currentColor" fill-opacity="0.18"/><path d="M5.3 7.1V5.1a2.7 2.7 0 0 1 5.4 0v2"/><circle cx="8" cy="10.45" r="0.95" fill="currentColor" stroke="none"/>',
  unlock: '<rect x="3.2" y="7.1" width="9.6" height="6.7" rx="1.8" fill="currentColor" fill-opacity="0.18"/><path d="M5.3 7.1V5.1a2.7 2.7 0 0 1 5.15-1.1"/><circle cx="8" cy="10.45" r="0.95" fill="currentColor" stroke="none"/>',
  crown: '<path d="M2.3 12.2L3.3 5.2L6.3 7.8L8 3.6L9.7 7.8L12.7 5.2L13.7 12.2H2.3Z" fill="currentColor" fill-opacity="0.2"/>',
  refresh: '<path d="M13.2 7.6A5.25 5.25 0 0 1 3.7 10.8"/><path d="M2.8 8.4A5.25 5.25 0 0 1 12.3 5.2"/><path d="M10.4 5.2H12.9V2.7"/><path d="M5.6 10.8H3.1V13.3"/>',
  calendar: '<rect x="2.4" y="3.5" width="11.2" height="10.3" rx="2" fill="currentColor" fill-opacity="0.15"/><path d="M2.4 6.8H13.6M5.5 2.1V4.5M10.5 2.1V4.5"/><rect x="5.4" y="9" width="2.1" height="2.1" rx="0.5" fill="currentColor" stroke="none"/>',
  'list-menu': '<rect x="2.3" y="3.1" width="11.4" height="9.8" rx="1.8" fill="currentColor" fill-opacity="0.12" stroke="none"/><path d="M2.8 4.4H13.2M2.8 8H13.2M2.8 11.6H10.4"/>',
  grid: '<rect x="2.3" y="2.3" width="4.6" height="4.6" rx="1.1" fill="currentColor" fill-opacity="0.18"/><rect x="9.1" y="2.3" width="4.6" height="4.6" rx="1.1" fill="currentColor" fill-opacity="0.18"/><rect x="2.3" y="9.1" width="4.6" height="4.6" rx="1.1" fill="currentColor" fill-opacity="0.18"/><rect x="9.1" y="9.1" width="4.6" height="4.6" rx="1.1" fill="currentColor" fill-opacity="0.18"/>',
  'arrow-right': '<path d="M3.1 8H12.9"/><path d="M8.7 3.9L12.9 8L8.7 12.1"/>',
  'kakao-bubble': '<path d="M8 2.5C4.45 2.5 1.75 4.7 1.75 7.45c0 1.75 1.15 3.28 2.88 4.15l-.7 2.45 2.8-1.8c.42.06.84.1 1.27.1 3.55 0 6.25-2.2 6.25-4.9S11.55 2.5 8 2.5Z" fill="currentColor" fill-opacity="0.18"/>',
  alert: '<path d="M8 2.3L14 13.1H2L8 2.3Z" fill="currentColor" fill-opacity="0.18"/><path d="M8 6.4V9.3"/><circle cx="8" cy="11.35" r="0.85" fill="currentColor" stroke="none"/>',
  ban: '<circle cx="8" cy="8" r="5.8" fill="currentColor" fill-opacity="0.14"/><path d="M4.1 4.1L11.9 11.9"/>',
  link: '<path d="M6.6 9.4L9.4 6.6"/><path d="M9.1 10.6L7.6 12.1a2.6 2.6 0 0 1-3.7-3.7l1.5-1.5"/><path d="M6.9 5.4L8.4 3.9a2.6 2.6 0 0 1 3.7 3.7l-1.5 1.5"/>',
  camera: '<path d="M2.4 5.5A1.6 1.6 0 0 1 4 3.9h1.4l.9-1.4h3.4l.9 1.4H12a1.6 1.6 0 0 1 1.6 1.6v6.6A1.6 1.6 0 0 1 12 13.7H4a1.6 1.6 0 0 1-1.6-1.6V5.5Z" fill="currentColor" fill-opacity="0.16"/><circle cx="8" cy="8.7" r="2.2" fill="currentColor" fill-opacity="0.22"/>',
  moon: '<path d="M12.6 10.2A5.3 5.3 0 0 1 5.8 3.4a5.4 5.4 0 1 0 6.8 6.8Z" fill="currentColor" fill-opacity="0.18"/>',
  sunrise: '<path d="M2.2 12.2H13.8"/><path d="M4.4 12.2A3.6 3.6 0 0 1 11.6 12.2" fill="currentColor" fill-opacity="0.2"/><path d="M8 2.8V5.2M3.6 6.8L5.1 8.1M12.4 6.8L10.9 8.1"/>'
};
function gmtUiIcon(name, size) {
  const s = Math.max(12, Math.min(24, Number(size) || 14));
  const key = String(name || 'insight').replace(/[^a-z0-9_-]/gi, '');
  const body = GMT_UI_ICON_PATHS[key] || GMT_UI_ICON_PATHS.insight;
  return '<svg class="gmt-ui-ico gmt-ui-ico--' + key + '" width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
}
if (typeof window !== 'undefined') window.gmtUiIcon = gmtUiIcon;

/* ═══════════════ Stage 19 (V11.9): 4/4 무문자 대형 듀오톤 글래스·네온 모션 일러스트 6종 (SSOT 시점 동기화) ═══════════════ */
const SLOT_BRIEFING_BANNED_RE = new RegExp(
  '(?:' +
    '\uBBF8\uCE5C\uCD94|\uBBF8\uCE5C\uAD6C|\uB274\uC2A4\uB808\uD130|\uCCAB\uCE74\uD1A1|\uC2E0\uCCAD\uD654\uBA74|' +
    '\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8|\uCEE4\uD53C \uB450 \uC794 \uAC12|\uCD94\uAC00 \uACB0\uC81C|' +
    '\\(\uC57D \uBC18\uAC12\\)|\uCF00\uC5B4 \uC2E4\uBE44|\uC790\uB3D9 \uBC00\uCC29|12\uD1B5 \uD480\uCF54\uC2A4' +
  ')'
);

function formatNoshowGeometricBadge(dBadgeText) {
  const raw = String(dBadgeText || '').trim();
  const mD = raw.match(/D\s*[-+]\s*(\d{1,2})/i);
  if (mD) return (raw.indexOf('+') !== -1 ? 'D+' : 'D-') + mD[1];
  if (/D\s*-\s*Day/i.test(raw) || /당일/.test(raw)) return 'D-DAY';
  const mMin = raw.match(/(\d{1,2})\s*분/);
  if (mMin) return 'D-DAY';
  const mHr = raw.match(/(\d{1,2})\s*시간/);
  if (mHr) return 'D-DAY';
  const mAscii = raw.match(/^[A-Za-z0-9\-+]{2,6}$/);
  if (mAscii) return raw.toUpperCase();
  return 'D-3';
}

function buildSlotBriefingSvgHtml(sceneKey, dBadgeText) {
  const escSvg = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const geoBadge = escSvg(formatNoshowGeometricBadge(dBadgeText));
  if (sceneKey === 'instant_match') {
    return (
      '<svg class="ib-svg-scene ib-svg-scene--instant" viewBox="0 0 260 112" fill="none" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="ib-im-card" x1="16" y1="14" x2="104" y2="98" gradientUnits="userSpaceOnUse"><stop stop-color="#FFFFFF"/><stop offset="1" stop-color="#EFF6FF"/></linearGradient>' +
          '<linearGradient id="ib-im-beam" x1="102" y1="56" x2="156" y2="56" gradientUnits="userSpaceOnUse"><stop stop-color="#2563EB"/><stop offset="1" stop-color="#0EA5E9"/></linearGradient>' +
          '<linearGradient id="ib-im-bubble" x1="158" y1="16" x2="244" y2="96" gradientUnits="userSpaceOnUse"><stop stop-color="#FFFFFF"/><stop offset="1" stop-color="#FEFCE8"/></linearGradient>' +
          '<radialGradient id="ib-im-glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(202 56) scale(56 44)"><stop stop-color="#FACC15" stop-opacity="0.28"/><stop offset="1" stop-color="#FACC15" stop-opacity="0"/></radialGradient>' +
        '</defs>' +
        '<ellipse cx="202" cy="56" rx="56" ry="44" fill="url(#ib-im-glow)"/>' +
        '<g class="ib-svg-float">' +
          '<rect x="16" y="14" width="84" height="84" rx="15" fill="url(#ib-im-card)" stroke="#CBD5E1" stroke-width="1.5"/>' +
          '<rect x="24" y="23" width="68" height="15" rx="6" fill="#F1F5F9"/>' +
          '<circle cx="33" cy="30.5" r="3.5" fill="#94A3B8"/>' +
          '<rect x="42" y="28.5" width="34" height="4" rx="2" fill="#CBD5E1"/>' +
          '<rect class="ib-svg-pulse" x="24" y="45" width="68" height="22" rx="8" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.6"/>' +
          '<circle cx="35" cy="56" r="6" fill="#2563EB"/>' +
          '<path class="ib-svg-check" d="M32.4 56L34.4 58.1L37.9 54" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<rect x="46" y="53.5" width="38" height="5" rx="2.5" fill="#1D4ED8"/>' +
          '<rect x="24" y="74" width="68" height="15" rx="6" fill="#F1F5F9"/>' +
          '<circle cx="33" cy="81.5" r="3.5" fill="#94A3B8"/>' +
          '<rect x="42" y="79.5" width="40" height="4" rx="2" fill="#CBD5E1"/>' +
        '</g>' +
        '<path d="M102 56C118 56 122 39 138 43C144 44.5 148 48 154 50" stroke="#93C5FD" stroke-opacity="0.5" stroke-width="6" stroke-linecap="round"/>' +
        '<path class="ib-svg-beam" d="M102 56C118 56 122 39 138 43C144 44.5 148 48 154 50" stroke="url(#ib-im-beam)" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="9 6"/>' +
        '<circle class="ib-svg-pulse" cx="151" cy="49" r="3.5" fill="#2563EB"/>' +
        '<g class="ib-svg-spring">' +
          '<path d="M168 18H232C240.8 18 248 25.2 248 34V74C248 82.8 240.8 90 232 90H174L157 98L161 81C158.4 78.6 157 75.4 157 72V34C157 25.2 161.2 18 168 18Z" fill="url(#ib-im-bubble)" stroke="#EAB308" stroke-width="1.6"/>' +
          '<path d="M168 18H232C240.8 18 248 25.2 248 34V37H157V34C157 25.2 161.2 18 168 18Z" fill="#FEE500"/>' +
          '<circle cx="171" cy="28" r="4.5" fill="#1E293B"/>' +
          '<rect x="181" y="25.5" width="38" height="5" rx="2.5" fill="#1E293B" fill-opacity="0.82"/>' +
          '<rect x="168" y="47" width="68" height="14" rx="5" fill="#FEF08A"/>' +
          '<rect x="174" y="51.5" width="48" height="5" rx="2.5" fill="#1E293B"/>' +
          '<rect x="168" y="67" width="56" height="12" rx="5" fill="#DBEAFE"/>' +
          '<rect x="174" y="71" width="38" height="4" rx="2" fill="#1D4ED8"/>' +
        '</g>' +
        '<path class="ib-svg-sparkle-rise" d="M242 12L244 16.5L248.5 18.5L244 20.5L242 25L240 20.5L235.5 18.5L240 16.5Z" fill="#F59E0B"/>' +
      '</svg>'
    );
  }
  if (sceneKey === 'smart_branch') {
    return (
      '<svg class="ib-svg-scene ib-svg-scene--branch" viewBox="0 0 260 112" fill="none" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="ib-sb-top" x1="88" y1="56" x2="152" y2="30" gradientUnits="userSpaceOnUse"><stop stop-color="#2563EB"/><stop offset="1" stop-color="#059669"/></linearGradient>' +
          '<linearGradient id="ib-sb-bot" x1="88" y1="56" x2="152" y2="82" gradientUnits="userSpaceOnUse"><stop stop-color="#D97706"/><stop offset="1" stop-color="#F59E0B"/></linearGradient>' +
          '<linearGradient id="ib-sb-vip" x1="152" y1="10" x2="246" y2="52" gradientUnits="userSpaceOnUse"><stop stop-color="#ECFDF5"/><stop offset="1" stop-color="#D1FAE5"/></linearGradient>' +
          '<linearGradient id="ib-sb-sum" x1="152" y1="60" x2="246" y2="102" gradientUnits="userSpaceOnUse"><stop stop-color="#FFFBEB"/><stop offset="1" stop-color="#FEF3C7"/></linearGradient>' +
          '<linearGradient id="ib-sb-prism" x1="78" y1="40" x2="108" y2="72" gradientUnits="userSpaceOnUse"><stop stop-color="#3B82F6"/><stop offset="1" stop-color="#1D4ED8"/></linearGradient>' +
        '</defs>' +
        '<circle class="ib-svg-ripple" cx="38" cy="56" r="24" stroke="#60A5FA" stroke-opacity="0.55" stroke-width="1.6"/>' +
        '<circle class="ib-svg-ripple is-delay" cx="38" cy="56" r="16" fill="#DBEAFE" stroke="#3B82F6" stroke-width="1.5"/>' +
        '<circle cx="38" cy="56" r="8.5" fill="#2563EB"/>' +
        '<circle cx="38" cy="56" r="3.6" fill="#FFFFFF"/>' +
        '<path class="ib-svg-beam" d="M48 56H77" stroke="#2563EB" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="6 5"/>' +
        '<g class="ib-svg-float">' +
          '<polygon points="93,40 108,56 93,72 78,56" fill="url(#ib-sb-prism)" stroke="#1E40AF" stroke-width="1.5"/>' +
          '<polygon points="93,46 102,56 93,66 84,56" fill="#FFFFFF" fill-opacity="0.38"/>' +
        '</g>' +
        '<path class="ib-svg-beam" d="M107 52C122 50 125 30 148 30" stroke="url(#ib-sb-top)" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="8 6"/>' +
        '<path class="ib-svg-beam is-delay" d="M107 60C122 62 125 82 148 82" stroke="url(#ib-sb-bot)" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="8 6"/>' +
        '<g class="ib-svg-spring">' +
          '<rect x="152" y="10" width="94" height="42" rx="13" fill="url(#ib-sb-vip)" stroke="#10B981" stroke-width="1.6"/>' +
          '<rect x="163" y="21" width="22" height="20" rx="6" fill="#10B981" fill-opacity="0.22" stroke="#059669" stroke-width="1.5"/>' +
          '<path d="M174 21V41M163 30H185" stroke="#047857" stroke-width="1.6"/>' +
          '<path d="M174 21C170 17 166 18 168 21M174 21C178 17 182 18 180 21" stroke="#059669" stroke-width="1.5" stroke-linecap="round"/>' +
          '<rect x="193" y="22" width="42" height="6" rx="3" fill="#065F46"/>' +
          '<rect x="193" y="33" width="28" height="4.5" rx="2.2" fill="#059669" fill-opacity="0.72"/>' +
          '<path class="ib-svg-sparkle-rise" d="M239 14L240.6 17.6L244.2 19.2L240.6 20.8L239 24.4L237.4 20.8L233.8 19.2L237.4 17.6Z" fill="#059669"/>' +
        '</g>' +
        '<g class="ib-svg-spring is-delay">' +
          '<path d="M164 62H234C240.6 62 246 67.4 246 74V88C246 94.6 240.6 100 234 100H164L153 105L156 94C153.5 92 152 89.2 152 86V74C152 67.4 157.4 62 164 62Z" fill="url(#ib-sb-sum)" stroke="#F59E0B" stroke-width="1.6"/>' +
          '<circle cx="169" cy="81" r="7.5" fill="#FDE68A" stroke="#D97706" stroke-width="1.5"/>' +
          '<circle cx="169" cy="81" r="2.8" fill="#B45309"/>' +
          '<rect x="184" y="74" width="48" height="5.5" rx="2.8" fill="#92400E"/>' +
          '<rect x="184" y="84" width="33" height="4.5" rx="2.2" fill="#D97706" fill-opacity="0.78"/>' +
        '</g>' +
      '</svg>'
    );
  }
  if (sceneKey === 'trust_proof') {
    const bigStar = (cx, cy, rOut, rIn) => {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const ang = (-90 + i * 36) * Math.PI / 180;
        const r = i % 2 === 0 ? rOut : rIn;
        pts.push((cx + r * Math.cos(ang)).toFixed(1) + ',' + (cy + r * Math.sin(ang)).toFixed(1));
      }
      return pts.join(' ');
    };
    return (
      '<svg class="ib-svg-scene ib-svg-scene--trust" viewBox="0 0 260 112" fill="none" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="ib-tp-doubt" x1="16" y1="26" x2="78" y2="88" gradientUnits="userSpaceOnUse"><stop stop-color="#FFFFFF"/><stop offset="1" stop-color="#F1F5F9"/></linearGradient>' +
          '<linearGradient id="ib-tp-gold" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FDE047"/><stop offset="0.55" stop-color="#F59E0B"/><stop offset="1" stop-color="#D97706"/></linearGradient>' +
          '<linearGradient id="ib-tp-badge" x1="158" y1="58" x2="196" y2="96" gradientUnits="userSpaceOnUse"><stop stop-color="#10B981"/><stop offset="1" stop-color="#047857"/></linearGradient>' +
          '<radialGradient id="ib-tp-glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(178 56) scale(76 48)"><stop stop-color="#FBBF24" stop-opacity="0.22"/><stop offset="1" stop-color="#FBBF24" stop-opacity="0"/></radialGradient>' +
        '</defs>' +
        '<ellipse cx="178" cy="56" rx="76" ry="48" fill="url(#ib-tp-glow)"/>' +
        '<g class="ib-svg-doubt-tilt">' +
          '<path d="M28 24H66C73.7 24 80 30.3 80 38V68C80 75.7 73.7 82 66 82H40L24 91L28 77C21.6 74.6 17 68.5 17 61V38C17 30.3 21.3 24 28 24Z" fill="url(#ib-tp-doubt)" stroke="#94A3B8" stroke-width="1.6" stroke-dasharray="4 3"/>' +
          '<path d="M43 44.5A6.2 6.2 0 0 1 54.8 47.2C54.8 51.3 48.8 52.4 48.8 56.8" stroke="#475569" stroke-width="3" stroke-linecap="round"/>' +
          '<circle cx="48.8" cy="63.6" r="2.2" fill="#475569"/>' +
        '</g>' +
        '<path class="ib-svg-beam" d="M84 56H108" stroke="#D97706" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="6 5"/>' +
        '<rect x="110" y="12" width="138" height="88" rx="18" fill="#FFFFFF" stroke="#F59E0B" stroke-opacity="0.55" stroke-width="1.5"/>' +
        '<g>' +
          '<polygon class="ib-svg-star-pop is-s1" points="' + bigStar(132, 47, 9.5, 4.4) + '" fill="url(#ib-tp-gold)"/>' +
          '<polygon class="ib-svg-star-pop is-s2" points="' + bigStar(155, 39, 10.5, 4.9) + '" fill="url(#ib-tp-gold)"/>' +
          '<polygon class="ib-svg-star-pop is-s3" points="' + bigStar(179, 34, 12.2, 5.7) + '" fill="url(#ib-tp-gold)"/>' +
          '<polygon class="ib-svg-star-pop is-s4" points="' + bigStar(203, 39, 10.5, 4.9) + '" fill="url(#ib-tp-gold)"/>' +
          '<polygon class="ib-svg-star-pop is-s5" points="' + bigStar(226, 47, 9.5, 4.4) + '" fill="url(#ib-tp-gold)"/>' +
        '</g>' +
        '<g class="ib-svg-confirm-glow">' +
          '<circle cx="179" cy="76" r="15" fill="url(#ib-tp-badge)" stroke="#A7F3D0" stroke-width="1.8"/>' +
          '<path d="M172.5 76.2L177 80.8L186 71.5" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        '</g>' +
        '<path class="ib-svg-sparkle-rise" d="M126 70L128 74.5L132.5 76.5L128 78.5L126 83L124 78.5L119.5 76.5L124 74.5Z" fill="#10B981"/>' +
        '<path class="ib-svg-sparkle-rise is-delay" d="M232 66L233.6 69.8L237.4 71.4L233.6 73L232 76.8L230.4 73L226.6 71.4L230.4 69.8Z" fill="#F59E0B"/>' +
      '</svg>'
    );
  }
  if (sceneKey === 'noshow_guard') {
    return (
      '<svg class="ib-svg-scene ib-svg-scene--noshow" viewBox="0 0 260 112" fill="none" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="ib-ng-cal" x1="13" y1="22" x2="93" y2="98" gradientUnits="userSpaceOnUse"><stop stop-color="#FFFFFF"/><stop offset="1" stop-color="#F1F5F9"/></linearGradient>' +
          '<linearGradient id="ib-ng-top" x1="13" y1="22" x2="93" y2="42" gradientUnits="userSpaceOnUse"><stop stop-color="#F43F5E"/><stop offset="1" stop-color="#E11D48"/></linearGradient>' +
          '<linearGradient id="ib-ng-tkt" x1="148" y1="18" x2="246" y2="94" gradientUnits="userSpaceOnUse"><stop stop-color="#ECFDF5"/><stop offset="1" stop-color="#D1FAE5"/></linearGradient>' +
          '<linearGradient id="ib-ng-bell" x1="112" y1="24" x2="136" y2="60" gradientUnits="userSpaceOnUse"><stop stop-color="#FBBF24"/><stop offset="1" stop-color="#D97706"/></linearGradient>' +
        '</defs>' +
        '<g class="ib-svg-float">' +
          '<rect x="13" y="20" width="80" height="78" rx="15" fill="url(#ib-ng-cal)" stroke="#CBD5E1" stroke-width="1.6"/>' +
          '<path d="M13 35C13 26.7 19.7 20 28 20H78C86.3 20 93 26.7 93 35V42H13V35Z" fill="url(#ib-ng-top)"/>' +
          '<rect x="29" y="11" width="7" height="17" rx="3.5" fill="#475569" stroke="#FFFFFF" stroke-width="1.5"/>' +
          '<rect x="70" y="11" width="7" height="17" rx="3.5" fill="#475569" stroke="#FFFFFF" stroke-width="1.5"/>' +
          '<text x="53" y="76" text-anchor="middle" fill="#0F172A" font-size="17" font-weight="900" letter-spacing="0.03em" font-family="Pretendard,Inter,sans-serif">' + geoBadge + '</text>' +
        '</g>' +
        '<g class="ib-svg-bell-swing">' +
          '<path d="M123 26C115.5 26 111 31.5 111 39V48.5L106 54.5H140L135 48.5V39C135 31.5 130.5 26 123 26Z" fill="url(#ib-ng-bell)" stroke="#B45309" stroke-width="1.3" stroke-linejoin="round"/>' +
          '<circle cx="123" cy="59" r="3.8" fill="#B45309"/>' +
          '<path class="ib-svg-pulse" d="M103 34C99.5 38.5 99.5 44.5 103 49M143 34C146.5 38.5 146.5 44.5 143 49" stroke="#F59E0B" stroke-width="2" stroke-linecap="round"/>' +
        '</g>' +
        '<path class="ib-svg-beam" d="M97 74H144" stroke="#059669" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="7 5"/>' +
        '<g class="ib-svg-confirm-glow">' +
          '<path d="M158 20H234C240.6 20 246 25.4 246 32V48C241.6 48 238 51.6 238 56C238 60.4 241.6 64 246 64V80C246 86.6 240.6 92 234 92H158C151.4 92 146 86.6 146 80V64C150.4 64 154 60.4 154 56C154 51.6 150.4 48 146 48V32C146 25.4 151.4 20 158 20Z" fill="url(#ib-ng-tkt)" stroke="#10B981" stroke-width="1.7"/>' +
          '<circle cx="196" cy="48" r="15.5" fill="#10B981" stroke="#059669" stroke-width="1.6"/>' +
          '<path d="M189.5 48.2L194 52.8L203 43.4" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<rect x="171" y="72" width="50" height="5.5" rx="2.75" fill="#065F46" fill-opacity="0.82"/>' +
          '<rect x="181" y="81" width="30" height="4" rx="2" fill="#059669" fill-opacity="0.55"/>' +
        '</g>' +
      '</svg>'
    );
  }
  if (sceneKey === 'closing_nudge') {
    return (
      '<svg class="ib-svg-scene ib-svg-scene--closing" viewBox="0 0 260 112" fill="none" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="ib-cn-ring" x1="20" y1="20" x2="92" y2="92" gradientUnits="userSpaceOnUse"><stop stop-color="#F59E0B"/><stop offset="1" stop-color="#2563EB"/></linearGradient>' +
          '<linearGradient id="ib-cn-pass" x1="134" y1="18" x2="246" y2="94" gradientUnits="userSpaceOnUse"><stop stop-color="#FFFBEB"/><stop offset="0.55" stop-color="#EFF6FF"/><stop offset="1" stop-color="#E0F2FE"/></linearGradient>' +
          '<linearGradient id="ib-cn-star" x1="176" y1="36" x2="206" y2="76" gradientUnits="userSpaceOnUse"><stop stop-color="#FBBF24"/><stop offset="1" stop-color="#D97706"/></linearGradient>' +
          '<radialGradient id="ib-cn-glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(190 56) scale(64 46)"><stop stop-color="#F59E0B" stop-opacity="0.2"/><stop offset="1" stop-color="#3B82F6" stop-opacity="0"/></radialGradient>' +
        '</defs>' +
        '<ellipse cx="190" cy="56" rx="64" ry="46" fill="url(#ib-cn-glow)"/>' +
        '<circle cx="56" cy="56" r="34" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="5.5"/>' +
        '<circle class="ib-svg-ring-sweep" cx="56" cy="56" r="34" stroke="url(#ib-cn-ring)" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="214" stroke-dashoffset="214" transform="rotate(-90 56 56)"/>' +
        '<circle cx="56" cy="56" r="22" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>' +
        '<path d="M56 41V56L67 62" stroke="#1E293B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="56" cy="56" r="3.2" fill="#2563EB"/>' +
        '<path class="ib-svg-beam" d="M94 56H130" stroke="url(#ib-cn-ring)" stroke-width="3" stroke-linecap="round" stroke-dasharray="8 6"/>' +
        '<g class="ib-svg-vip-glow">' +
          '<path d="M148 20H234C240.6 20 246 25.4 246 32V46.5C240.8 46.5 236.5 50.8 236.5 56C236.5 61.2 240.8 65.5 246 65.5V80C246 86.6 240.6 92 234 92H148C141.4 92 136 86.6 136 80V65.5C141.2 65.5 145.5 61.2 145.5 56C145.5 50.8 141.2 46.5 136 46.5V32C136 25.4 141.4 20 148 20Z" fill="url(#ib-cn-pass)" stroke="#F59E0B" stroke-width="1.8"/>' +
          '<line x1="164" y1="28" x2="164" y2="84" stroke="#94A3B8" stroke-opacity="0.55" stroke-width="1.3" stroke-dasharray="3 4"/>' +
          '<g class="ib-svg-pulse">' +
            '<circle cx="201" cy="56" r="20" fill="#FEF3C7" stroke="#F59E0B" stroke-width="1.4"/>' +
            '<polygon points="201,40 204.8,49.4 215,50.3 207.2,57 209.6,67 201,61.6 192.4,67 194.8,57 187,50.3 197.2,49.4" fill="url(#ib-cn-star)"/>' +
          '</g>' +
          '<rect x="148" y="42" width="8" height="28" rx="4" fill="#2563EB" fill-opacity="0.35"/>' +
        '</g>' +
        '<path class="ib-svg-sparkle-rise" d="M238 11L239.8 15L243.8 16.8L239.8 18.6L238 22.6L236.2 18.6L232.2 16.8L236.2 15Z" fill="#F59E0B"/>' +
      '</svg>'
    );
  }
  // default: paid_shield (결제 고객 스팸 자동 차단)
  return (
    '<svg class="ib-svg-scene ib-svg-scene--shield" viewBox="0 0 260 112" fill="none" aria-hidden="true">' +
      '<defs>' +
        '<linearGradient id="ib-ps-orb" x1="18" y1="36" x2="58" y2="76" gradientUnits="userSpaceOnUse"><stop stop-color="#3B82F6"/><stop offset="1" stop-color="#1D4ED8"/></linearGradient>' +
        '<linearGradient id="ib-ps-shield" x1="104" y1="10" x2="146" y2="54" gradientUnits="userSpaceOnUse"><stop stop-color="#10B981"/><stop offset="1" stop-color="#047857"/></linearGradient>' +
        '<linearGradient id="ib-ps-beam" x1="58" y1="62" x2="154" y2="82" gradientUnits="userSpaceOnUse"><stop stop-color="#2563EB"/><stop offset="1" stop-color="#F59E0B"/></linearGradient>' +
        '<linearGradient id="ib-ps-warm" x1="156" y1="60" x2="246" y2="102" gradientUnits="userSpaceOnUse"><stop stop-color="#EFF6FF"/><stop offset="1" stop-color="#DBEAFE"/></linearGradient>' +
      '</defs>' +
      '<circle class="ib-svg-ripple" cx="38" cy="56" r="22" stroke="#60A5FA" stroke-opacity="0.55" stroke-width="1.5"/>' +
      '<circle cx="38" cy="56" r="14" fill="url(#ib-ps-orb)" stroke="#93C5FD" stroke-width="1.6"/>' +
      '<path d="M33 56L44 50.5L41 62L38 57.5L33 56Z" fill="#FFFFFF"/>' +
      '<path d="M52 48C72 36 86 32 102 32" stroke="#94A3B8" stroke-width="2" stroke-linecap="round" stroke-dasharray="4 5"/>' +
      '<path class="ib-svg-deflect" d="M104 20C96 27 96 37 104 44" stroke="#10B981" stroke-width="2.2" stroke-linecap="round"/>' +
      '<g class="ib-svg-shield-drop">' +
        '<path d="M126 10L144 16.5V30.5C144 41.2 136.4 48.2 126 52C115.6 48.2 108 41.2 108 30.5V16.5L126 10Z" fill="url(#ib-ps-shield)" stroke="#059669" stroke-width="1.6"/>' +
        '<path d="M119.5 31L124.2 35.6L133 26.2" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</g>' +
      '<g opacity="0.88">' +
        '<rect x="164" y="12" width="82" height="38" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4"/>' +
        '<circle cx="182" cy="31" r="9.5" fill="#D1FAE5" stroke="#10B981" stroke-width="1.5"/>' +
        '<path d="M178.5 31.2L181 33.8L185.8 28.5" stroke="#047857" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<rect x="198" y="25" width="36" height="4.5" rx="2.2" fill="#94A3B8"/>' +
        '<rect x="198" y="34" width="24" height="4" rx="2" fill="#CBD5E1"/>' +
      '</g>' +
      '<path class="ib-svg-beam" d="M52 63C82 72 110 82 152 82" stroke="url(#ib-ps-beam)" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="9 6"/>' +
      '<g class="ib-svg-spring">' +
        '<path d="M168 60H234C240.6 60 246 65.4 246 72V88C246 94.6 240.6 100 234 100H168L155 106L158 94C155.5 92 154 89.2 154 86V72C154 65.4 160.4 60 168 60Z" fill="url(#ib-ps-warm)" stroke="#2563EB" stroke-width="1.6"/>' +
        '<circle cx="172" cy="80" r="8" fill="#FEF08A" stroke="#EAB308" stroke-width="1.4"/>' +
        '<circle cx="172" cy="80" r="3" fill="#B45309"/>' +
        '<rect x="187" y="73" width="46" height="5.5" rx="2.75" fill="#1E3A8A"/>' +
        '<rect x="187" y="83" width="32" height="4.5" rx="2.25" fill="#3B82F6"/>' +
      '</g>' +
    '</svg>'
  );
}

function sanitizeBriefingCustomEffect(rawText, timingInfo) {
  const cleaned = String(rawText || '').replace(/\s+/g, ' ').replace(/^[•\-–—·]\s*/, '').trim();
  if (!cleaned || cleaned.length < 14 || cleaned.length > 64) return '';
  if (/^💡\s*왜\s*지금일까요\?/.test(cleaned)) return '';
  if (SLOT_BRIEFING_BANNED_RE.test(cleaned)) return '';
  if (/\.{2,}|…/.test(cleaned)) return '';
  const ti = timingInfo || {};
  // 시점 불일치 교정: 실제 슬롯 시점과 어긋나는 날짜/시각 문구 포함 시 SSOT 기본 문구 사용
  if (ti.dMinusDays >= 2 && /(?:하루\s*전|전날|내일|당일|시작\s*직전|\d+\s*분\s*전|\d+\s*시간\s*전)/.test(cleaned)) return '';
  if (ti.dMinusDays === 1 && /(?:3일\s*전|일주일\s*전|7일\s*전|당일|시작\s*직전|\d+\s*분\s*전)/.test(cleaned)) return '';
  if ((ti.isDday || ti.minBefore > 0 || ti.hrBefore > 0) && /(?:하루\s*전|전날|3일\s*전|일주일\s*전|7일\s*전)/.test(cleaned)) return '';
  if (ti.intervalDays > 0 && /(?:하루\s*전|전날|행사\s*3일\s*전|행사\s*당일|시작\s*직전)/.test(cleaned)) return '';
  const mOtherD = cleaned.match(/D\s*-\s*(\d{1,2})\b/i);
  if (mOtherD && ti.dMinusDays > 0 && Number(mOtherD[1]) !== ti.dMinusDays) return '';
  const mOtherDaysBefore = cleaned.match(/(\d{1,2})\s*일\s*전/);
  if (mOtherDaysBefore && ti.dMinusDays > 0 && Number(mOtherDaysBefore[1]) !== ti.dMinusDays) return '';
  return /[.!?다요]$/.test(cleaned) ? cleaned : (cleaned + '.');
}

function buildSlotStrategyBriefingMeta(targetItem, prevItem, targetIdx, totalSlots, activeBranch, liveCampaign) {
  const item = targetItem || null;
  const branches = (item && Array.isArray(item.branches)) ? item.branches : [];
  const hasMultiBranches = branches.length >= 2;
  const br = activeBranch || (item && (item.selectedBranch || branches[0])) || {};
  const msg = (br && br.message) || {};
  const rawTiming = String((item && item.timingLabel) || '').trim();
  const slotLabel = String((item && item.slotLabel) || '').trim();

  // 발송 시각 추출
  const rawTimeStr = String((item && (item.sendTime || item.sendDatetime || item.timingLabel)) || '').trim();
  const tmMatch = rawTimeStr.match(/(\d{1,2})\s*:\s*(\d{2})/);
  const hh = tmMatch ? Number(tmMatch[1]) : ((item && item.isImmediate) ? 14 : 10);
  const mm = tmMatch ? String(tmMatch[2]).padStart(2, '0') : '00';
  const ampm = hh < 12 ? '오전' : '오후';
  const h12 = hh === 0 ? 12 : (hh > 12 ? hh - 12 : hh);
  const timeKo = ampm + ' ' + h12 + ':' + mm;

  const dmDate = (item && item.sendDatetime)
    ? String(item.sendDatetime).match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
    : null;
  const datePrefix = dmDate ? (Number(dmDate[2]) + '월 ' + Number(dmDate[3]) + '일') : '';
  const curIso = dmDate ? (dmDate[1] + '-' + String(dmDate[2]).padStart(2, '0') + '-' + String(dmDate[3]).padStart(2, '0')) : '';
  const prevDm = (prevItem && prevItem.sendDatetime)
    ? String(prevItem.sendDatetime).match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
    : null;
  const prevIso = prevDm ? (prevDm[1] + '-' + String(prevDm[2]).padStart(2, '0') + '-' + String(prevDm[3]).padStart(2, '0')) : '';

  const curDays = Number((item && (item.cumulativeDays || item.daysAfter)) || 0);
  const prevDays = Number((prevItem && (prevItem.cumulativeDays || prevItem.daysAfter)) || 0);
  const deltaDays = Math.max(0, curDays - prevDays);
  const mMinAfter = rawTiming.match(/(\d+)\s*분(?!\s*전)/);
  const deltaMins = mMinAfter ? Number(mMinAfter[1]) : ((item && Number(item.minutesAfter)) || 0);

  const timingBlob = [rawTiming, slotLabel, String(msg.title || '')].join(' ');
  const msgBlob = [timingBlob, String(msg.body || '').slice(0, 140)].join(' ');

  const isImmediate = !!(item && (item.isImmediate || targetIdx === 0));
  const mMinBefore = timingBlob.match(/(\d{1,2})\s*분\s*전/) || msgBlob.match(/(\d{1,2})\s*분\s*전/);
  const mHrBefore = timingBlob.match(/(\d{1,2})\s*시간\s*전/) || msgBlob.match(/(\d{1,2})\s*시간\s*전/);
  const mDMinus = timingBlob.match(/D\s*-\s*(\d{1,2})\b/i) || timingBlob.match(/(\d{1,2})\s*일\s*전/);
  const isDday = !isImmediate && !mDMinus && !mMinBefore && !mHrBefore && /(?:D\s*-\s*0\b|D\s*-\s*Day|행사\s*당일|당일\s*오전|당일\s*저녁|당일)/i.test(timingBlob);

  const minBefore = mMinBefore ? Number(mMinBefore[1]) : (/시작\s*직전|라이브\s*입장/.test(timingBlob) ? 5 : 0);
  const hrBefore = (!minBefore && mHrBefore) ? Number(mHrBefore[1]) : 0;
  let dMinusDays = 0;
  if (!isImmediate && !minBefore && !hrBefore) {
    if (mDMinus) dMinusDays = Number(mDMinus[1]);
    else if (/하루\s*전|전날/.test(timingBlob)) dMinusDays = 1;
    else if (/일주일\s*전/.test(timingBlob)) dMinusDays = 7;
  }

  // 1) 단일 진실 공급원(SSOT) 시점 라벨·배지·헤드라인 생성
  let capsule = '';
  let headline = '';
  let timingPhrase = '';
  let dBadge = '';
  let intervalDays = 0;

  if (isImmediate) {
    capsule = '신청 직후';
    timingPhrase = '신청 직후';
    headline = '신청 직후 · ' + timeKo + ' 발송';
    dBadge = '즉시';
  } else if (minBefore > 0) {
    capsule = '시작 ' + minBefore + '분 전';
    timingPhrase = '시작 ' + minBefore + '분 전';
    headline = (datePrefix || timingPhrase) + ' · ' + timeKo + ' 발송';
    dBadge = minBefore + '분 전';
  } else if (hrBefore > 0) {
    capsule = '시작 ' + hrBefore + '시간 전';
    timingPhrase = '시작 ' + hrBefore + '시간 전';
    headline = (datePrefix || timingPhrase) + ' · ' + timeKo + ' 발송';
    dBadge = hrBefore + '시간 전';
  } else if (dMinusDays > 0) {
    timingPhrase = dMinusDays === 1 ? '일정 하루 전' : (dMinusDays === 7 ? '행사 일주일 전' : ('행사 ' + dMinusDays + '일 전'));
    capsule = dMinusDays === 1 ? '행사 하루 전' : ('행사 ' + dMinusDays + '일 전');
    headline = (datePrefix || (dMinusDays === 1 ? '행사 하루 전' : ('행사 ' + dMinusDays + '일 전'))) + ' · ' + timeKo + ' 발송';
    dBadge = 'D-' + dMinusDays;
  } else if (isDday) {
    capsule = '행사 당일';
    timingPhrase = '행사 당일';
    headline = (datePrefix || '행사 당일') + ' · ' + timeKo + ' 발송';
    dBadge = 'D-Day';
  } else if (deltaMins > 0 && deltaMins <= 120) {
    capsule = '잠시 후';
    timingPhrase = deltaMins + '분 뒤';
    headline = deltaMins + '분 뒤 · ' + timeKo + ' 발송';
    dBadge = '+' + deltaMins + '분';
  } else if (item && item.sourceTab === 'admin_tab5_date' && datePrefix) {
    timingPhrase = datePrefix + ' 일정';
    if (curIso && prevIso && curIso === prevIso) capsule = '잠시 후';
    else if (deltaDays === 1) capsule = '하루가 지나';
    else if (deltaDays >= 2) capsule = deltaDays + '일이 지나';
    else capsule = datePrefix + ' 도래';
    headline = datePrefix + ' · ' + timeKo + ' 발송';
    dBadge = datePrefix;
  } else if (curDays > 0 || /(\d+)\s*일/.test(rawTiming)) {
    const mDay = rawTiming.match(/(\d+)\s*일/);
    intervalDays = curDays > 0 ? curDays : (mDay ? Number(mDay[1]) : Math.max(1, Number(targetIdx) || 1));
    timingPhrase = '신청 ' + intervalDays + '일 후';
    if (prevItem && !prevItem.isImmediate && deltaDays === 0 && targetIdx > 0) capsule = '잠시 후';
    else capsule = intervalDays === 1 ? '하루가 지나' : (intervalDays + '일이 지나');
    headline = intervalDays + '일 뒤 · ' + timeKo + ' 발송';
    dBadge = 'D+' + intervalDays;
  } else {
    capsule = '잠시 후';
    timingPhrase = '지정 시점';
    headline = (rawTiming || '다음 회차') + ' · ' + timeKo + ' 발송';
    dBadge = 'D+' + Math.max(1, Number(targetIdx) || 1);
  }

  // 2) 6종 작전 씬 분류 (실제 메시지·시점 기준: 즉시 → 반응분기 → 일정/노쇼방어 → 마감결단 → 후기/신뢰 → 결제자차단)
  const isNoshow = !isImmediate && (
    minBefore > 0 || hrBefore > 0 || dMinusDays > 0 || isDday ||
    /(?:일정\s*리마인드|예약\s*리마인드|참석\s*안내|입장\s*링크|오시는\s*길|준비물|노쇼)/.test(msgBlob)
  );
  const isLast = (Number(totalSlots) || 1) >= 3 && Number(targetIdx) >= (Number(totalSlots) || 1) - 1;
  const isClosing = !isImmediate && (isLast || /(?:마감|종료|마지막|클로징|한정\s*혜택|최종\s*안내|오늘\s*자정)/.test(msgBlob));
  const isTrustProof = !isImmediate && /(?:후기|사례|비교|포트폴리오|리뷰|증거|근거|전후|변화|성공|만족도|검증)/.test(msgBlob);

  let sceneKey = 'paid_shield';
  if (isImmediate) sceneKey = 'instant_match';
  else if (hasMultiBranches) sceneKey = 'smart_branch';
  else if (isNoshow) sceneKey = 'noshow_guard';
  else if (isClosing) sceneKey = 'closing_nudge';
  else if (isTrustProof) sceneKey = 'trust_proof';

  const scenePresets = {
    instant_match: {
      sceneIcon: 'bolt',
      sceneBadge: '신청 즉시 맞춤 응답',
      intentTitle: '선택한 관심사에 딱 맞춘 1초 첫 응답',
      effectDesc: '방금 직접 고른 고민에 맞춘 안내가 즉시 도착해 첫 읽음률과 신뢰도를 끌어올립니다.'
    },
    smart_branch: {
      sceneIcon: 'branch',
      sceneBadge: '고객 반응별 눈치 분기',
      intentTitle: '눌러본 분과 못 본 분, 다른 카톡 자동 분기',
      effectDesc: '관심 보인 분껜 맞춤 혜택을, 바빠서 놓친 분껜 부담 없는 요약만 눈치 있게 골라 보냅니다.'
    },
    paid_shield: {
      sceneIcon: 'shield',
      sceneBadge: '결제 고객 스팸 자동 차단',
      intentTitle: '이미 결제한 분은 빼고, 망설이는 분만 챙김',
      effectDesc: '결제 고객에게 영업 카톡이 또 가는 민망함을 막아 발송비 낭비와 채널 차단을 줄입니다.'
    },
    trust_proof: {
      sceneIcon: 'star',
      sceneBadge: '후기·사례로 의심 해소',
      intentTitle: "'정말 괜찮을까?' 망설임을 확신으로 전환",
      effectDesc: '실제 변화 사례와 핵심 근거를 타이밍 맞게 건네 결제 직전의 심리 장벽을 낮춥니다.'
    },
    noshow_guard: {
      sceneIcon: 'bell',
      sceneBadge: '일정 리마인드 · 노쇼 방어',
      intentTitle: timingPhrase + '! 잊지 않게 챙겨 노쇼 방지',
      effectDesc: '바쁜 일상 속에서도 일정을 놓치지 않도록 핵심 준비물과 참여 동선만 깔끔히 상기시킵니다.'
    },
    closing_nudge: {
      sceneIcon: 'target',
      sceneBadge: '마감 전 마지막 결단',
      intentTitle: '끝까지 고민하던 고객의 마지막 결단 유도',
      effectDesc: '혜택 마감 전 정중한 마지막 명분을 건네 그냥 놓칠 뻔한 추가 매출을 건져 올립니다.'
    }
  };

  const preset = scenePresets[sceneKey] || scenePresets.paid_shield;
  const customRaw = br.why_this_timing || br.intent || br.rationale || (item && (item.why_this_timing || item.intent || item.rationale)) || '';
  const safeCustom = sanitizeBriefingCustomEffect(customRaw, { dMinusDays, isDday, minBefore, hrBefore, intervalDays });
  const effectDesc = safeCustom || preset.effectDesc;

  const slotIndex1 = Math.max(1, (Number(targetIdx) || 0) + 1);
  const totalSlotsNum = Math.max(slotIndex1, Number(totalSlots) || 1);
  const slotPositionBadge = (dBadge || '안내') + ' (' + slotIndex1 + '/' + totalSlotsNum + ')';
  let arrivalNotice = '자동 예약된 ' + slotIndex1 + '번째 안내 카톡이 발송됩니다';
  if (isImmediate) arrivalNotice = '신청 직후 첫 안내 카톡이 바로 도착합니다';
  else if (minBefore > 0) arrivalNotice = '시작 ' + minBefore + '분 전 리마인드 카톡이 도착합니다';
  else if (hrBefore > 0) arrivalNotice = '시작 ' + hrBefore + '시간 전 일정 리마인드 카톡이 도착합니다';
  else if (dMinusDays === 1) arrivalNotice = '행사 하루 전 리마인드 카톡이 도착합니다';
  else if (dMinusDays > 1) arrivalNotice = '행사 ' + dMinusDays + '일 전 리마인드 카톡이 도착합니다';
  else if (isDday) arrivalNotice = '행사 당일 안내 카톡이 도착합니다';
  else if (deltaMins > 0 && deltaMins <= 120) arrivalNotice = '잠시 후 ' + slotIndex1 + '번째 안내 카톡이 도착합니다';
  else if (item && item.sourceTab === 'admin_tab5_date' && datePrefix) arrivalNotice = datePrefix + ' 예약된 ' + slotIndex1 + '번째 안내 카톡이 도착합니다';

  return {
    sceneKey,
    capsule,
    capsuleIcon: 'clock',
    headline,
    arrivalNotice,
    timingPhrase,
    dBadge,
    slotPositionBadge,
    sceneIcon: preset.sceneIcon,
    sceneBadge: preset.sceneBadge,
    intentTitle: preset.intentTitle,
    effectDesc,
    witty: effectDesc,
    svgHtml: buildSlotBriefingSvgHtml(sceneKey, dBadge)
  };
}

function populatePartnerTimewarpDom(tw, meta) {
  if (!tw || !meta) return;
  tw.dataset.twMode = 'auto';
  const q = id => (typeof document !== 'undefined' ? document.getElementById(id) : null);
  const capEl = q('pe-series-tw-capsule');
  if (capEl) capEl.innerHTML = gmtUiIcon(meta.capsuleIcon || 'clock', 14) + '<span>' + esc(meta.capsule || '잠시 후') + '</span>';
  const headEl = q('pe-series-tw-headline');
  if (headEl) headEl.textContent = meta.headline || '';
  const arrEl = q('pe-series-tw-arrival');
  if (arrEl) arrEl.textContent = meta.arrivalNotice || '자동 예약된 안내 카톡이 발송됩니다';
  const hintEl = q('pe-series-tw-footer-hint');
  if (hintEl) hintEl.textContent = '화면을 탭하면 바로 넘어갑니다 ▸';
}

function populatePartnerIntentSheetDom(sheet, meta) {
  if (!sheet || !meta) return;
  sheet.dataset.sceneKey = meta.sceneKey || 'paid_shield';
  const q = id => (typeof document !== 'undefined' ? document.getElementById(id) : null);
  const badgeEl = q('pe-intent-sheet-badge');
  if (badgeEl) {
    const pos = meta.slotPositionBadge || meta.dBadge || '안내';
    const sb = meta.sceneBadge || 'AI 설계 포인트';
    badgeEl.innerHTML = gmtUiIcon(meta.sceneIcon || 'insight', 13) + '<span>' + esc(pos + ' · ' + sb) + '</span>';
  }
  const stage = q('pe-intent-sheet-svg-stage');
  if (stage) { stage.innerHTML = meta.svgHtml || ''; stage.dataset.sceneKey = meta.sceneKey || 'paid_shield'; }
  const titleEl = q('pe-intent-sheet-title');
  if (titleEl) titleEl.textContent = meta.intentTitle || '';
  const descEl = q('pe-intent-sheet-desc');
  if (descEl) descEl.textContent = meta.effectDesc || meta.witty || '';
}

function populatePartnerBriefingCardDom(el, meta, mode) {
  if (mode === 'manual') return populatePartnerIntentSheetDom(el, meta);
  return populatePartnerTimewarpDom(el, meta);
}
if (typeof window !== 'undefined') {
  window.buildSlotStrategyBriefingMeta = buildSlotStrategyBriefingMeta;
  window.populatePartnerTimewarpDom = populatePartnerTimewarpDom;
  window.populatePartnerIntentSheetDom = populatePartnerIntentSheetDom;
  window.populatePartnerBriefingCardDom = populatePartnerBriefingCardDom;
}
