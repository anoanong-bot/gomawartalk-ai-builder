/* ============================================================================
 * modules/ib-home-landing.js (v10.6.7 / Stage 20 · V12.0)
 * 고마워톡 앞단 소개 랜딩페이지 동적 CMS · 무깜빡임 SWR · 실시간 미리보기 브리지 모듈
 * - GMT_HOME_LANDING_CONFIG 표준 스키마 + 향후 삼선메뉴/파트너센터 확장 슬롯 예약
 * - localStorage 0ms 즉시 렌더 + GAS 백그라운드 동기화(SWR, 스크롤 보존)
 * - 정지 이미지·움직이는 GIF·무음 루프 영상 렌더링 & Drive 폴백 -> 와이어프레임 폴백
 * - 조종석 전용 ?embed=home_preview 강제 오픈 + postMessage 실시간 미리보기/포커스 링
 * ============================================================================ */

const GMT_HOME_LANDING_CACHE_KEY = 'gmt_home_landing_cache_v1';

const GMT_HOME_LANDING_CONFIG = {
  schemaVersion: 'gmt-home-cms-v1',
  updatedAt: '',
  navMenu: { enabled: false, items: [] },
  partnerCenter: { enabled: false, label: '파트너센터', url: '' },
  brand: {
    name: '고마워톡',
    microBadge: '365일 카톡 자동 영업',
    loginBtnLabel: '카카오 로그인',
    memberBtnLabel: '시작하기 →',
    resumeBtnLabel: '이어서 보기 →',
    switchAccountLabel: '다른 계정 로그인'
  },
  hero: {
    eyebrow: '24시간 365일 고객 선택·반응 맞춤 자동 응대',
    headlineLine1: '한 번 안내하고 놓치던 관심 고객,',
    headlineLine2: '24시간 맞춤 카톡이 끝까지 챙겨 매출로 바꿉니다',
    subcopy: '신청페이지부터 반응별 알림톡·카드뉴스 시리즈까지, 내 상품 맞춤 실물 시안과 예상 매출을 1분 만에 미리 확인하세요.',
    chips: ['알림톡 6.5원~(멤버십)', '결제 시 세일즈 자동 종료', '전문가 맞춤 세팅'],
    mediaSlot: {
      id: 'hero_main', imageUrl: '', fallbackUrl: '', mediaType: 'image', aspectRatio: '16 / 10',
      slotBadge: '대표 시연 화면 · 이미지/GIF',
      caption: '신청폼 ➔ 맞춤 카톡 자동 발송 ➔ 매출 전환 대표 화면 (이미지/GIF 영역)',
      recommendedSize: '권장 16:10 · 1200×750px'
    }
  },
  inflow: {
    eyebrow: '신청자는 어디서 모으나요?',
    title: '잠자던 기존 고객도, 스쳐 가던 방문자도 매출 파이프라인으로 연결됩니다',
    cards: [
      {
        num: '01', tag: '기존 고객 명단이 있다면',
        title: '수신동의 고객에게 바로 카톡 광고 발송',
        flowChips: ['수신동의 고객 명단', '카드뉴스 카톡 광고 1통', '관심 고객만 시리즈 설득'],
        descPrefix: '전체 명단에 비싼 문자를 반복 발송해 차단당할 필요 없이, ',
        descStrong: '첫 광고 1통에 반응한 관심 고객만 골라내',
        descSuffix: ' 맞춤 시리즈로 설득해 발송비는 줄이고 고객 명단은 지켜냅니다.',
        mediaSlot: {
          id: 'inflow_01', imageUrl: '', fallbackUrl: '', mediaType: 'image', aspectRatio: '16 / 9',
          slotBadge: '유입 01 예시 · 이미지/GIF',
          caption: '기존 수신동의 고객 카드뉴스 카톡 광고 발송 화면 예시',
          recommendedSize: '권장 16:9 · 1280×720px'
        }
      },
      {
        num: '02', tag: '아직 명단이 없다면',
        title: '인스타·블로그·단톡방 링크로 내 DB 적립',
        flowChips: ['SNS·카페·단톡방 링크', '신청폼 관심사 선택', '자동 응대 + 수신동의 DB 적립'],
        descPrefix: '구경만 하고 떠나던 방문자의 ',
        descStrong: '연락처·관심사·마케팅 수신동의가 내 자산으로 차곡차곡 쌓여',
        descSuffix: ', 다음 프로모션 때는 쌓인 명단에 바로 카톡 광고를 보낼 수 있습니다.',
        mediaSlot: {
          id: 'inflow_02', imageUrl: '', fallbackUrl: '', mediaType: 'image', aspectRatio: '16 / 9',
          slotBadge: '유입 02 예시 · 이미지/GIF',
          caption: 'SNS·단톡방 링크 신청폼 & 내 광고 DB 적립 화면 예시',
          recommendedSize: '권장 16:9 · 1280×720px'
        }
      }
    ]
  },
  antiSpam: {
    eyebrow: '왜 고객이 귀찮아하지 않을까요?',
    title: '스팸처럼 쏘지 않고, 고객 반응에 눈치 있게 맞춥니다',
    mediaSlot: {
      id: 'antispam_flow', imageUrl: '', fallbackUrl: '', mediaType: 'image', aspectRatio: '16 / 10',
      slotBadge: '스팸 방지 작동 예시 · 이미지/GIF',
      caption: '고객 반응별 맞춤 분기 & 결제 시 자동 종료 작동 예시',
      recommendedSize: '권장 16:10 · 1200×750px'
    },
    steps: [
      {
        stepNum: 'STEP 1', icon: 'bolt', timing: '즉시',
        title: '신청폼 선택에 딱 맞춘 첫 안내 알림톡',
        desc: '신청폼에서 고객이 고른 고민·선택지에 딱 맞춘 첫 안내 알림톡을 즉시 보냅니다.'
      },
      {
        stepNum: 'STEP 2', icon: 'branch', timing: '맞춤 분기',
        title: '링크 눌러본 분 · 아직 못 본 분 구분 발송',
        titleSegments: [{ icon: 'cursor-click', text: '링크 눌러본 분' }, { icon: 'dot-unread', text: '아직 못 본 분' }],
        titleSuffix: ' 구분 발송',
        desc: '링크를 눌러본 분과 아직 못 본 분을 나눠 꼭 필요한 안내만 골라 보냅니다.'
      },
      {
        stepNum: 'STEP 3', icon: 'shield', timing: '자동 종료 & 365일 가동',
        title: '결제·신청 완료 시 세일즈 발송 자동 제외',
        desc: '결제·신청을 마친 고객은 세일즈 발송에서 자동 제외되고, 한 번 켜두면 24시간 365일 자동 가동됩니다.'
      }
    ]
  },
  concierge: {
    badge: '1분 무료 시안 체험',
    title: '복잡한 시나리오와 카드뉴스, 직접 만드실 필요 없습니다.',
    desc: '먼저 내 브랜드 맞춤 시안을 눈으로 확인하고 결정하세요. 오픈 세팅은 컨시어지 전문가가 완성합니다.'
  },
  ctaDock: {
    guestMicro: '카카오 3초 로그인 후 내 맞춤 시안·예상 매출 즉시 확인',
    memberMicro: '내 상품 정보를 입력하면 1분 만에 실물 시안이 생성됩니다',
    resumeMicro: '진행 중이던 시안·인터뷰 작업으로 그대로 돌아갑니다',
    primaryIcon: 'kakao-bubble',
    primaryLabel: '나도 해보기',
    secondaryLabel: '· 1분 무료 시안 만들기'
  }
};

let activeHomeLandingConfig = null;
let homeLandingFocusTimer = null;
let homeCmsSlotHighlightTimer = null;
let homePreviewToastTimer = null;
let homePreviewDraftActive = false;
let homePreviewBridgeBound = false;

function hlEsc(raw) {
  return String(raw == null ? '' : raw).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function hlStr(val, fallback, allowEmpty) {
  if (typeof val !== 'string' || val.indexOf('[object Object]') !== -1) return fallback;
  return (!val.trim() && !allowEmpty) ? fallback : val;
}
function hlPickStrings(baseObj, remObj, keys, allowEmptySet) {
  const b = (baseObj && typeof baseObj === 'object') ? baseObj : {};
  const r = (remObj && typeof remObj === 'object' && !Array.isArray(remObj)) ? remObj : {};
  const out = {};
  for (let i = 0; i < keys.length; i++) out[keys[i]] = hlStr(r[keys[i]], b[keys[i]] || '', !!(allowEmptySet && allowEmptySet[keys[i]]));
  return out;
}
function hlStrList(val, fallback) {
  if (!Array.isArray(val) || !val.length) return (fallback || []).slice();
  const out = val.filter(function (v) { return typeof v === 'string' && v.indexOf('[object Object]') === -1 && v.trim(); });
  return out.length ? out : (fallback || []).slice();
}
function sanitizeHomeLandingUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.indexOf('[object Object]') !== -1) return '';
  const compact = trimmed.replace(/[\u0000-\u001F\u007F\s]+/g, '');
  const lower = compact.toLowerCase();
  if (lower.indexOf('javascript:') === 0 || lower.indexOf('vbscript:') === 0 || lower.indexOf('data:text/') === 0 || lower.indexOf('data:image/svg') === 0) return '';
  if (/^https:\/\//i.test(compact) || (/^assets\/[A-Za-z0-9._\/-]+$/.test(compact) && compact.indexOf('..') === -1) ||
      /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+\/=]+$/i.test(compact) || /^blob:/i.test(compact)) return trimmed;
  return '';
}
function hlIsVideoUrl(url, mediaType) { return mediaType === 'video' || (!!url && /\.(mp4|webm)(\?|#|$)/i.test(url)); }
function hlMergeMediaSlot(baseSlot, remSlot) {
  const b = (baseSlot && typeof baseSlot === 'object') ? baseSlot : {};
  const r = (remSlot && typeof remSlot === 'object' && !Array.isArray(remSlot)) ? remSlot : {};
  const imgUrl = (typeof r.imageUrl === 'string') ? sanitizeHomeLandingUrl(r.imageUrl) : sanitizeHomeLandingUrl(b.imageUrl || '');
  const fbUrl = (typeof r.fallbackUrl === 'string') ? sanitizeHomeLandingUrl(r.fallbackUrl) : sanitizeHomeLandingUrl(b.fallbackUrl || '');
  const mType = (r.mediaType === 'video' || r.mediaType === 'image') ? r.mediaType : (b.mediaType || 'image');
  return Object.assign(hlPickStrings(b, r, ['id', 'aspectRatio', 'slotBadge', 'caption', 'recommendedSize'], { caption: 1, recommendedSize: 1 }), { imageUrl: imgUrl, fallbackUrl: fbUrl, mediaType: hlIsVideoUrl(imgUrl, mType) ? 'video' : 'image' });
}

function mergeHomeLandingConfig(baseConfig, remotePartial) {
  const base = (baseConfig && typeof baseConfig === 'object') ? baseConfig : GMT_HOME_LANDING_CONFIG;
  const rem = (remotePartial && typeof remotePartial === 'object' && !Array.isArray(remotePartial)) ? remotePartial : {};
  const rHero = (rem.hero && typeof rem.hero === 'object') ? rem.hero : {};
  const rInflow = (rem.inflow && typeof rem.inflow === 'object') ? rem.inflow : {};
  const rAnti = (rem.antiSpam && typeof rem.antiSpam === 'object') ? rem.antiSpam : {};
  const rNav = (rem.navMenu && typeof rem.navMenu === 'object') ? rem.navMenu : {};
  const rPc = (rem.partnerCenter && typeof rem.partnerCenter === 'object') ? rem.partnerCenter : {};
  const remCards = Array.isArray(rInflow.cards) ? rInflow.cards : [];
  const remSteps = Array.isArray(rAnti.steps) ? rAnti.steps : [];

  const mergedCards = (base.inflow.cards || []).map(function (bc, idx) {
    const rc = (remCards[idx] && typeof remCards[idx] === 'object') ? remCards[idx] : {};
    return Object.assign(
      hlPickStrings(bc, rc, ['num', 'tag', 'title', 'descPrefix', 'descStrong', 'descSuffix'], { descPrefix: 1, descStrong: 1, descSuffix: 1 }),
      { flowChips: hlStrList(rc.flowChips, bc.flowChips), mediaSlot: hlMergeMediaSlot(bc.mediaSlot, rc.mediaSlot) }
    );
  });

  const mergedSteps = (base.antiSpam.steps || []).map(function (bs, idx) {
    const rs = (remSteps[idx] && typeof remSteps[idx] === 'object') ? remSteps[idx] : {};
    const titleEdited = (typeof rs.title === 'string' && rs.title.trim() && rs.title.trim() !== bs.title);
    const segs = Array.isArray(rs.titleSegments)
      ? rs.titleSegments
      : (titleEdited ? null : (Array.isArray(bs.titleSegments) ? bs.titleSegments.slice() : null));
    return Object.assign(
      hlPickStrings(bs, rs, ['stepNum', 'icon', 'timing', 'title', 'desc'], { icon: 1 }),
      { titleSegments: segs, titleSuffix: titleEdited ? '' : hlStr(rs.titleSuffix, bs.titleSuffix || '', true) }
    );
  });

  const navItems = Array.isArray(rNav.items)
    ? rNav.items.filter(function (it) { return it && typeof it === 'object' && typeof it.label === 'string' && it.label.trim(); })
        .map(function (it) { return { label: it.label.trim(), url: sanitizeHomeLandingUrl(it.url || '') }; })
    : [];

  return {
    schemaVersion: hlStr(rem.schemaVersion, base.schemaVersion || 'gmt-home-cms-v1', false),
    updatedAt: hlStr(rem.updatedAt, base.updatedAt || '', true),
    navMenu: { enabled: Boolean(rNav.enabled), items: navItems },
    partnerCenter: {
      enabled: Boolean(rPc.enabled),
      label: hlStr(rPc.label, (base.partnerCenter && base.partnerCenter.label) || '파트너센터', false),
      url: sanitizeHomeLandingUrl(rPc.url || (base.partnerCenter && base.partnerCenter.url) || '')
    },
    brand: hlPickStrings(base.brand, rem.brand, ['name', 'microBadge', 'loginBtnLabel', 'memberBtnLabel', 'resumeBtnLabel', 'switchAccountLabel']),
    hero: Object.assign(
      hlPickStrings(base.hero, rHero, ['eyebrow', 'headlineLine1', 'headlineLine2', 'subcopy']),
      { chips: hlStrList(rHero.chips, base.hero.chips), mediaSlot: hlMergeMediaSlot(base.hero.mediaSlot, rHero.mediaSlot) }
    ),
    inflow: Object.assign(hlPickStrings(base.inflow, rInflow, ['eyebrow', 'title']), { cards: mergedCards }),
    antiSpam: Object.assign(
      hlPickStrings(base.antiSpam, rAnti, ['eyebrow', 'title']),
      { mediaSlot: hlMergeMediaSlot(base.antiSpam.mediaSlot, rAnti.mediaSlot), steps: mergedSteps }
    ),
    concierge: hlPickStrings(base.concierge, rem.concierge, ['badge', 'title', 'desc']),
    ctaDock: hlPickStrings(base.ctaDock, rem.ctaDock, ['guestMicro', 'memberMicro', 'resumeMicro', 'primaryIcon', 'primaryLabel', 'secondaryLabel'], { secondaryLabel: 1 })
  };
}

function loadCachedHomeLandingConfig() {
  try {
    const raw = (typeof localStorage !== 'undefined' && localStorage) ? localStorage.getItem(GMT_HOME_LANDING_CACHE_KEY) : null;
    if (raw) { const parsed = JSON.parse(raw); if (parsed && typeof parsed === 'object') return mergeHomeLandingConfig(GMT_HOME_LANDING_CONFIG, parsed); }
  } catch (e) {}
  return mergeHomeLandingConfig(GMT_HOME_LANDING_CONFIG, null);
}
function saveCachedHomeLandingConfig(cfg) {
  try { if (typeof localStorage !== 'undefined' && localStorage && cfg) localStorage.setItem(GMT_HOME_LANDING_CACHE_KEY, JSON.stringify(cfg)); } catch (e) {}
}
function getActiveHomeLandingConfig() {
  if (!activeHomeLandingConfig) activeHomeLandingConfig = loadCachedHomeLandingConfig();
  return activeHomeLandingConfig;
}
function isHomeLandingUserAuthenticated() {
  if (typeof ST !== 'undefined' && ST && ST.verified === true) return true;
  if (typeof loadTabAuthSession === 'function') { const cached = loadTabAuthSession(); if (cached && cached.verified === true) return true; }
  return false;
}

function hasActiveSessionContextForHomeLanding() {
  if (!isHomeLandingUserAuthenticated() || typeof ST === 'undefined' || !ST) return false;
  const stg = ST.stage;
  if (!stg || stg === 'welcome' || stg === 'hub') return false;
  if (stg === 'self-edit') return Boolean((ST.selfEdit && (ST.selfEdit.campaign || ST.selfEdit.fileId || ST.selfEdit.loadingTimer)) || ST.lastGeneratedCampaign);
  if (stg === 'blueprint' || stg === 'expert-handoff' || stg === 1 || stg === 3 || stg === 4 || stg === 5) return true;
  if (stg === 'brain') {
    if (typeof hasInProgressWork === 'function' && hasInProgressWork()) return true;
    const v = ST.v90 || {};
    if (Number(v.persuasionTurn) >= 1 || Number(v.maxReachedTurn) >= 1 || v.persuasionActive === true || v.persuasionDone === true ||
        Boolean(v.linkSummaryPending) || v.linkThinFallbackActive === true || Boolean(String(v.linkScanRawUrl || '').trim()) ||
        Boolean(String(v.confirmedScanSummary || '').trim())) return true;
    if (ST.isSending === true || (typeof LOADING_CTRL !== 'undefined' && LOADING_CTRL && LOADING_CTRL.active === true)) return true;
    if (String(ST.phaseADraftText || '').trim().length > 0) return true;
    if (typeof document !== 'undefined' && document.querySelector &&
        document.querySelector('#chat-stream .ib-focus-step-card, #chat-stream .msg-row.is-user, #chat-stream [data-focus-turn]')) return true;
  }
  return false;
}

function getHomeLandingBootSearch(searchOverride) {
  if (searchOverride !== undefined && searchOverride !== null) return String(searchOverride);
  if (typeof BOOT_INITIAL_SEARCH === 'string' && BOOT_INITIAL_SEARCH) return BOOT_INITIAL_SEARCH;
  return (typeof location !== 'undefined' && location && location.search) ? String(location.search) : '';
}
function isHomePreviewEmbedMode(searchOverride) {
  try { return String(new URLSearchParams(getHomeLandingBootSearch(searchOverride) || '').get('embed') || '').trim().toLowerCase() === 'home_preview'; } catch (e) { return false; }
}
function getHomeLandingUserNickname() {
  const sources = [];
  if (typeof ST !== 'undefined' && ST) sources.push(ST);
  if (typeof loadTabAuthSession === 'function') { const cached = loadTabAuthSession(); if (cached && cached.verified === true) sources.push(cached); }
  for (let i = 0; i < sources.length; i++) {
    const u = sources[i].user || {}, p = sources[i].partnerInfo || {};
    const nick = String(u.kakaoNickname || u.name || p.kakaoNickname || p.ownerName || '').trim();
    if (nick) return nick;
  }
  return '';
}
function shouldOpenHomeLandingOnBoot(searchOverride) {
  try {
    const rawSearch = getHomeLandingBootSearch(searchOverride);
    if (isHomePreviewEmbedMode(rawSearch)) return true;
    const qs = new URLSearchParams(rawSearch || '');
    const bypassKeys = ['embed', 'admin', 'mode', 'cid', 'campaign', 'draft', 'step', 'tab', 'edit', 'p', 'id', 'review', 'preview', 'code', 'state', 'error'];
    for (let i = 0; i < bypassKeys.length; i++) if (qs.has(bypassKeys[i])) return false;
    const dVal = String(qs.get('direct') || '').trim().toLowerCase(), sVal = String(qs.get('skip_landing') || '').trim().toLowerCase();
    if (dVal === '1' || dVal === 'true' || sVal === '1' || sVal === 'true') return false;
    if (typeof kakaoCallbackPending !== 'undefined' && kakaoCallbackPending) return false;
    if (typeof peekPendingPostLoginAction === 'function' && peekPendingPostLoginAction() === 'open_interview_step1') return false;
    if (typeof readPendingEditFileId === 'function' && readPendingEditFileId()) return false;
    return true;
  } catch (e) { return false; }
}

function buildMediaPlaceholderInnerHtml(slot) {
  const s = (slot && typeof slot === 'object') ? slot : {};
  const caption = hlEsc(s.caption || '');
  return '<div class="ib-hl-media-ph-inner">' +
    '<span class="ib-hl-media-ph-icon" aria-hidden="true">' +
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M21 15.5l-4.6-4.6a1.4 1.4 0 0 0-2 0L6 19.2"/>' +
      '</svg>' +
    '</span>' +
    '<span class="ib-hl-media-ph-badge">' + hlEsc(s.slotBadge || '이미지/GIF 영역') + '</span>' +
    '<figcaption class="ib-hl-media-ph-caption">' + caption + '</figcaption>' +
    (s.recommendedSize ? ('<span class="ib-hl-media-ph-size">' + hlEsc(s.recommendedSize) + '</span>') : '') +
  '</div>';
}

function renderMediaSlot(slot) {
  if (!slot || typeof slot !== 'object') return '';
  const ratio = hlEsc(String(slot.aspectRatio || '16 / 9').trim());
  const imgUrl = sanitizeHomeLandingUrl(slot.imageUrl || '');
  const fbUrl = sanitizeHomeLandingUrl(slot.fallbackUrl || '');
  const slotId = hlEsc(slot.id || 'media');
  const caption = hlEsc(slot.caption || '');
  if (imgUrl) {
    const fbAttr = fbUrl ? (' data-fallback-url="' + hlEsc(fbUrl) + '"') : '';
    if (hlIsVideoUrl(imgUrl, slot.mediaType)) {
      return '<figure class="ib-hl-media-slot ib-hl-media-frame has-media has-video" data-media-slot="' + slotId + '" style="aspect-ratio:' + ratio + '">' +
        '<video class="ib-hl-media-el" src="' + hlEsc(imgUrl) + '"' + fbAttr + ' autoplay loop muted playsinline preload="metadata" aria-label="' + caption + '"></video>' +
      '</figure>';
    }
    return '<figure class="ib-hl-media-slot ib-hl-media-frame has-media has-image" data-media-slot="' + slotId + '" style="aspect-ratio:' + ratio + '">' +
      '<img class="ib-hl-media-el" src="' + hlEsc(imgUrl) + '"' + fbAttr + ' alt="' + caption + '" decoding="async">' +
    '</figure>';
  }
  return '<figure class="ib-hl-media-slot ib-hl-media-frame is-placeholder" data-media-slot="' + slotId + '" style="aspect-ratio:' + ratio + '" role="img" aria-label="' + caption + '">' +
    buildMediaPlaceholderInnerHtml(slot) +
  '</figure>';
}

function collectMediaSlotMap(cfg) {
  const map = {};
  if (cfg && cfg.hero && cfg.hero.mediaSlot) map[cfg.hero.mediaSlot.id || 'hero_main'] = cfg.hero.mediaSlot;
  if (cfg && cfg.inflow && Array.isArray(cfg.inflow.cards)) {
    cfg.inflow.cards.forEach(function (c, i) { if (c && c.mediaSlot) map[c.mediaSlot.id || ('inflow_0' + (i + 1))] = c.mediaSlot; });
  }
  if (cfg && cfg.antiSpam && cfg.antiSpam.mediaSlot) map[cfg.antiSpam.mediaSlot.id || 'antispam_flow'] = cfg.antiSpam.mediaSlot;
  return map;
}

function bindHomeLandingMediaFallbacks(root, cfg) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const slotMap = collectMediaSlotMap(cfg);
  root.querySelectorAll('.ib-hl-media-el').forEach(function (el) {
    const fig = el.closest ? el.closest('.ib-hl-media-slot') : el.parentElement;
    const slotId = fig ? (fig.getAttribute('data-media-slot') || '') : '';
    const slotObj = slotMap[slotId] || { id: slotId, caption: el.getAttribute('alt') || '' };
    const markLoaded = function () { el.classList.add('is-loaded'); };
    const onError = function () {
      const fb = sanitizeHomeLandingUrl(el.getAttribute('data-fallback-url') || '');
      if (fb && el.getAttribute('data-fallback-tried') !== '1' && fb !== el.getAttribute('src')) {
        el.setAttribute('data-fallback-tried', '1');
        el.setAttribute('src', fb);
        if (el.tagName === 'VIDEO' && typeof el.load === 'function') { try { el.load(); } catch (e) {} }
        return;
      }
      if (!fig) return;
      fig.classList.remove('has-media', 'has-image', 'has-video');
      fig.classList.add('is-placeholder');
      fig.setAttribute('role', 'img');
      fig.setAttribute('aria-label', slotObj.caption || '');
      fig.innerHTML = buildMediaPlaceholderInnerHtml(slotObj);
    };
    if (el.tagName === 'VIDEO') {
      el.addEventListener('loadeddata', markLoaded, { once: true });
      el.addEventListener('error', onError);
    } else {
      el.addEventListener('load', markLoaded, { once: true });
      el.addEventListener('error', onError);
      if (el.complete) { if (el.naturalWidth > 0) markLoaded(); else onError(); }
    }
  });
}

function buildHomeLandingHtml(cfgOverride) {
  const cfg = cfgOverride || getActiveHomeLandingConfig();
  const hlIco = function (name, size) { return (typeof gmtUiIcon === 'function') ? gmtUiIcon(name, size) : ''; };
  const heroChipsHtml = (cfg.hero.chips || []).map(function (label) { return '<span class="ib-hl-chip">' + hlEsc(label) + '</span>'; }).join('');
  const inflowCardsHtml = (cfg.inflow.cards || []).map(function (card, idx) {
    const flowHtml = (card.flowChips || []).map(function (stepLabel, stepIdx) {
      const arrow = stepIdx > 0 ? '<span class="ib-hl-flow-arrow" aria-hidden="true">' + hlIco('arrow-right', 12) + '</span>' : '';
      return arrow + '<span class="ib-hl-flow-chip' + (stepIdx === 2 ? ' is-accent' : '') + '">' + hlEsc(stepLabel) + '</span>';
    }).join('');
    return '<article class="ib-hl-inflow-card is-card-' + (idx + 1) + '" data-cms-section="inflow_0' + (idx + 1) + '">' +
      '<div class="ib-hl-card-meta"><span class="ib-hl-card-num">' + hlEsc(card.num) + '</span><span class="ib-hl-card-tag">' + hlEsc(card.tag) + '</span></div>' +
      '<h3 class="ib-hl-card-title">' + hlEsc(card.title) + '</h3>' +
      '<div class="ib-hl-flow-row" aria-label="유입 흐름">' + flowHtml + '</div>' +
      '<p class="ib-hl-card-desc">' + hlEsc(card.descPrefix) + '<strong>' + hlEsc(card.descStrong) + '</strong>' + hlEsc(card.descSuffix) + '</p>' +
      renderMediaSlot(card.mediaSlot) +
    '</article>';
  }).join('');

  const stepsHtml = (cfg.antiSpam.steps || []).map(function (st, idx) {
    const titleHtml = (Array.isArray(st.titleSegments) && st.titleSegments.length)
      ? (st.titleSegments.map(function (seg) {
          return '<span class="ib-hl-inline-ico-seg">' + hlIco(seg.icon, 14) + '<span>' + hlEsc(seg.text) + '</span></span>';
        }).join('<span class="ib-hl-inline-sep" aria-hidden="true">·</span>') + hlEsc(st.titleSuffix || ''))
      : hlEsc(st.title);
    return '<article class="ib-hl-step-card is-step-' + (idx + 1) + '">' +
      '<div class="ib-hl-step-top"><span class="ib-hl-step-num">' + hlEsc(st.stepNum) + '</span>' +
      '<span class="ib-hl-step-timing">' + (st.icon ? hlIco(st.icon, 12) : '') + '<span>' + hlEsc(st.timing) + '</span></span></div>' +
      '<h3 class="ib-hl-step-title">' + titleHtml + '</h3><p class="ib-hl-step-desc">' + hlEsc(st.desc) + '</p></article>';
  }).join('');

  return '' +
    '<header class="ib-hl-header" id="ib-home-landing-header"><div class="ib-hl-header-inner">' +
      '<div class="ib-hl-brand"><span class="ib-hl-brand-mark" aria-hidden="true">고</span>' +
        '<span class="ib-hl-brand-name">' + hlEsc(cfg.brand.name) + '</span>' +
        '<span class="ib-hl-brand-badge">' + hlEsc(cfg.brand.microBadge) + '</span></div>' +
      '<div class="ib-hl-header-actions">' +
        '<span class="ib-hl-user-nick" id="ib-home-header-user-nick" hidden></span>' +
        '<button type="button" class="ib-hl-switch-btn" id="ib-home-header-switch-btn" hidden>' + hlEsc(cfg.brand.switchAccountLabel || '다른 계정 로그인') + '</button>' +
        '<button type="button" class="ib-hl-header-btn" id="ib-home-header-action-btn">' + hlEsc(cfg.brand.loginBtnLabel) + '</button>' +
      '</div></div></header>' +
    '<main class="ib-hl-main">' +
      '<section class="ib-hl-hero" data-cms-section="hero" aria-labelledby="ib-hl-hero-title">' +
        '<div class="ib-hl-eyebrow">' + hlEsc(cfg.hero.eyebrow) + '</div>' +
        '<h1 class="ib-hl-hero-title" id="ib-hl-hero-title"><span>' + hlEsc(cfg.hero.headlineLine1) + '</span>' +
          '<span class="ib-hl-hero-accent">' + hlEsc(cfg.hero.headlineLine2) + '</span></h1>' +
        '<p class="ib-hl-hero-sub">' + hlEsc(cfg.hero.subcopy) + '</p>' +
        '<div class="ib-hl-hero-chips">' + heroChipsHtml + '</div>' + renderMediaSlot(cfg.hero.mediaSlot) +
      '</section>' +
      '<section class="ib-hl-section" data-cms-section="inflow" aria-labelledby="ib-hl-inflow-title">' +
        '<div class="ib-hl-section-head"><span class="ib-hl-section-eyebrow">' + hlEsc(cfg.inflow.eyebrow) + '</span>' +
          '<h2 class="ib-hl-section-title" id="ib-hl-inflow-title">' + hlEsc(cfg.inflow.title) + '</h2></div>' +
        '<div class="ib-hl-inflow-grid">' + inflowCardsHtml + '</div></section>' +
      '<section class="ib-hl-section" data-cms-section="antispam" aria-labelledby="ib-hl-antispam-title">' +
        '<div class="ib-hl-section-head"><span class="ib-hl-section-eyebrow">' + hlEsc(cfg.antiSpam.eyebrow) + '</span>' +
          '<h2 class="ib-hl-section-title" id="ib-hl-antispam-title">' + hlEsc(cfg.antiSpam.title) + '</h2></div>' +
        '<div class="ib-hl-steps-grid">' + stepsHtml + '</div>' + renderMediaSlot(cfg.antiSpam.mediaSlot) + '</section>' +
      '<section class="ib-hl-concierge" data-cms-section="concierge" aria-labelledby="ib-hl-concierge-title">' +
        '<span class="ib-hl-concierge-badge">' + hlEsc(cfg.concierge.badge) + '</span>' +
        '<h2 class="ib-hl-concierge-title" id="ib-hl-concierge-title">' + hlEsc(cfg.concierge.title) + '</h2>' +
        '<p class="ib-hl-concierge-desc">' + hlEsc(cfg.concierge.desc) + '</p></section>' +
    '</main>' +
    '<div class="ib-hl-cta-bar" id="ib-home-try-cta-bar" data-cms-section="cta" role="region" aria-label="고마워톡 무료 시안 체험">' +
      '<div class="ib-hl-cta-inner"><div class="ib-hl-cta-micro" id="ib-home-cta-micro">' + hlEsc(cfg.ctaDock.guestMicro) + '</div>' +
        '<button type="button" class="ib-hl-cta-btn" id="ib-home-try-cta-btn">' +
          '<span class="ib-hl-cta-primary">' + hlIco(cfg.ctaDock.primaryIcon || 'kakao-bubble', 16) + '<span>' + hlEsc(cfg.ctaDock.primaryLabel) + '</span></span>' +
          '<span class="ib-hl-cta-secondary">' + hlEsc(cfg.ctaDock.secondaryLabel) + '</span></button></div></div>' +
    '<div class="ib-hl-preview-toast" id="ib-hl-preview-toast" role="status" aria-live="polite" hidden></div>';
}

function showHomePreviewToast(message) {
  const el = document.getElementById('ib-hl-preview-toast');
  if (!el) return;
  el.textContent = String(message || '미리보기 모드에서는 이동하지 않습니다.');
  el.hidden = false;
  el.classList.add('is-visible');
  if (homePreviewToastTimer) clearTimeout(homePreviewToastTimer);
  homePreviewToastTimer = setTimeout(function () { homePreviewToastTimer = null; el.classList.remove('is-visible'); el.hidden = true; }, 1800);
}
function triggerExistingKakaoLogin() {
  if (typeof window !== 'undefined' && window.BOT && typeof window.BOT.handleKakaoLoginClick === 'function') { window.BOT.handleKakaoLoginClick(); return true; }
  if (typeof handleKakaoLoginClick === 'function') { handleKakaoLoginClick(); return true; }
  const fallbackBtn = document.getElementById('btn-kakao-login');
  if (fallbackBtn) { fallbackBtn.click(); return true; }
  return false;
}
function handleHomeLandingHeaderActionClick() {
  if (isHomePreviewEmbedMode()) { showHomePreviewToast('미리보기 모드에서는 로그인으로 이동하지 않습니다.'); return { action: 'preview_blocked', previewMode: true }; }
  if (isHomeLandingUserAuthenticated()) {
    const res = enterInterviewStep1FromHomeLanding();
    return { action: (res && res.route === 'resume-active-context') ? 'resume_active_context' : 'enter_interview_step1', route: res && res.route, stage: res && res.stage };
  }
  if (typeof setPendingPostLoginAction === 'function') setPendingPostLoginAction('');
  else { try { if (typeof sessionStorage !== 'undefined' && sessionStorage) { sessionStorage.removeItem('gmt_post_login_action'); sessionStorage.removeItem('gmt_post_login_action_ts'); } } catch (e) {} }
  triggerExistingKakaoLogin();
  return { action: 'kakao_login' };
}
function handleHomeLandingTryClick() {
  if (isHomePreviewEmbedMode()) { showHomePreviewToast('미리보기 모드에서는 카카오 로그인으로 이동하지 않습니다.'); return { action: 'preview_blocked', previewMode: true }; }
  if (isHomeLandingUserAuthenticated()) {
    const res = enterInterviewStep1FromHomeLanding();
    return { action: (res && res.route === 'resume-active-context') ? 'resume_active_context' : 'enter_interview_step1', route: res && res.route, stage: res && res.stage, authenticated: true };
  }
  if (typeof setPendingPostLoginAction === 'function') setPendingPostLoginAction('open_interview_step1');
  else { try { if (typeof sessionStorage !== 'undefined' && sessionStorage) sessionStorage.setItem('gmt_post_login_action', 'open_interview_step1'); } catch (e) {} }
  triggerExistingKakaoLogin();
  return { action: 'kakao_login', postLoginAction: 'open_interview_step1', authenticated: false };
}
function handleHomeLandingSwitchAccountClick(opts) {
  if (isHomePreviewEmbedMode()) { showHomePreviewToast('미리보기 모드에서는 계정 전환을 실행하지 않습니다.'); return { switched: false, previewMode: true }; }
  const o = (opts && typeof opts === 'object') ? opts : {};
  if (typeof switchKakaoAccountDirect === 'function') return switchKakaoAccountDirect({ postLoginAction: 'open_interview_step1', dryRun: !!o.dryRun });
  if (typeof window !== 'undefined' && window.BOT && typeof window.BOT.switchKakaoAccountDirect === 'function') return window.BOT.switchKakaoAccountDirect({ postLoginAction: 'open_interview_step1', dryRun: !!o.dryRun });
  if (typeof handleKakaoAccountSwitchClick === 'function') return handleKakaoAccountSwitchClick({ dryRun: !!o.dryRun });
  return { switched: false };
}

function renderHomeLanding(opts) {
  const root = document.getElementById('ib-home-landing-root');
  if (!root) return null;
  const o = (opts && typeof opts === 'object') ? opts : {};
  const prevRootScroll = o.preserveScroll ? root.scrollTop : 0;
  const prevWinY = (o.preserveScroll && typeof window !== 'undefined' && typeof window.scrollY === 'number') ? window.scrollY : 0;
  const cfg = getActiveHomeLandingConfig();

  root.innerHTML = buildHomeLandingHtml(cfg);
  root.setAttribute('data-rendered', '1');
  root.setAttribute('data-schema-version', cfg.schemaVersion || 'gmt-home-cms-v1');
  if (isHomePreviewEmbedMode()) root.classList.add('is-home-preview-embed');

  const headerBtn = document.getElementById('ib-home-header-action-btn');
  if (headerBtn) headerBtn.onclick = handleHomeLandingHeaderActionClick;
  const switchBtn = document.getElementById('ib-home-header-switch-btn');
  if (switchBtn) switchBtn.onclick = function () { handleHomeLandingSwitchAccountClick(); };
  const ctaBtn = document.getElementById('ib-home-try-cta-btn');
  if (ctaBtn) ctaBtn.onclick = handleHomeLandingTryClick;

  bindHomeLandingMediaFallbacks(root, cfg);
  syncHomeLandingAuthUi();
  if (o.preserveScroll) {
    root.scrollTop = prevRootScroll;
    if (prevWinY > 0 && typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, prevWinY);
  }
  return root;
}

function syncHomeLandingAuthUi() {
  const isAuthed = !isHomePreviewEmbedMode() && isHomeLandingUserAuthenticated();
  const hasActive = isAuthed && hasActiveSessionContextForHomeLanding();
  const cfg = getActiveHomeLandingConfig();
  const headerEl = document.getElementById('ib-home-landing-header');
  if (headerEl) headerEl.classList.toggle('is-authed', isAuthed);
  const nickEl = document.getElementById('ib-home-header-user-nick');
  if (nickEl) {
    const nick = isAuthed ? getHomeLandingUserNickname() : '';
    nickEl.textContent = nick ? (nick + '님') : '';
    nickEl.hidden = !(isAuthed && nick);
  }
  const switchBtn = document.getElementById('ib-home-header-switch-btn');
  if (switchBtn) switchBtn.hidden = !isAuthed;
  const headerBtn = document.getElementById('ib-home-header-action-btn');
  if (headerBtn) {
    headerBtn.textContent = isAuthed ? (hasActive ? (cfg.brand.resumeBtnLabel || cfg.brand.memberBtnLabel) : cfg.brand.memberBtnLabel) : cfg.brand.loginBtnLabel;
    headerBtn.classList.toggle('is-member', isAuthed);
  }
  const microEl = document.getElementById('ib-home-cta-micro');
  if (microEl) microEl.textContent = isAuthed ? (hasActive ? (cfg.ctaDock.resumeMicro || cfg.ctaDock.memberMicro) : cfg.ctaDock.memberMicro) : cfg.ctaDock.guestMicro;
}

function applyHomeLandingConfig(partialCfg, opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const merged = mergeHomeLandingConfig(GMT_HOME_LANDING_CONFIG, partialCfg);
  activeHomeLandingConfig = merged;
  if (o.fromPreview) homePreviewDraftActive = true;
  if (o.persistCache) saveCachedHomeLandingConfig(merged);
  const root = document.getElementById('ib-home-landing-root');
  if (root && (!root.hidden || o.forceRender)) renderHomeLanding({ preserveScroll: o.preserveScroll !== false });
  return merged;
}

function fetchRemoteHomeLandingConfig() {
  if (isHomePreviewEmbedMode() || homePreviewDraftActive) return Promise.resolve(null);
  const proxyUrl = (typeof getProxyUrl === 'function') ? String(getProxyUrl() || '').trim() : '';
  if (!proxyUrl || typeof fetch !== 'function' || (typeof navigator !== 'undefined' && navigator && navigator.onLine === false)) return Promise.resolve(null);
  let controller = null;
  let timer = null;
  if (typeof AbortController === 'function') {
    controller = new AbortController();
    timer = setTimeout(function () { try { controller.abort(); } catch (e) {} }, 8000);
  }
  return fetch(proxyUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'get_home_landing_config' }),
    signal: controller ? controller.signal : undefined
  }).then(function (res) { return (res && res.ok) ? res.json() : null; }).then(function (data) {
    if (timer) { clearTimeout(timer); timer = null; }
    if (isHomePreviewEmbedMode() || homePreviewDraftActive || !data || data.ok !== true || !data.config || typeof data.config !== 'object') return null;
    const remoteUpdated = String(data.updatedAt || data.config.updatedAt || '').trim();
    const current = getActiveHomeLandingConfig();
    const candidate = mergeHomeLandingConfig(GMT_HOME_LANDING_CONFIG, Object.assign({}, data.config, remoteUpdated ? { updatedAt: remoteUpdated } : {}));
    const hasChanged = remoteUpdated ? (remoteUpdated !== String(current.updatedAt || '')) : (JSON.stringify(candidate) !== JSON.stringify(current));
    if (!hasChanged) return current;
    activeHomeLandingConfig = candidate;
    saveCachedHomeLandingConfig(candidate);
    const root = document.getElementById('ib-home-landing-root');
    if (root && !root.hidden) renderHomeLanding({ preserveScroll: true });
    return candidate;
  }).catch(function () { if (timer) { clearTimeout(timer); timer = null; } return null; });
}

function isAllowedHomePreviewOrigin(origin) {
  if (!origin || origin === 'null') return true;
  try { if (typeof window !== 'undefined' && window.location && origin === window.location.origin) return true; } catch (e) {}
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) || /^https:\/\/[a-z0-9-]+\.github\.io$/i.test(origin);
}

function focusHomeLandingCmsSlot(slotKey) {
  const safeKey = String(slotKey || '').trim().replace(/[^A-Za-z0-9_-]/g, '');
  const root = document.getElementById('ib-home-landing-root');
  if (!safeKey || !root) return false;
  const target = root.querySelector('[data-media-slot="' + safeKey + '"]') || root.querySelector('[data-cms-section="' + safeKey + '"]');
  if (!target) return false;
  try { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
  root.querySelectorAll('.is-cms-focus-ring').forEach(function (prev) { prev.classList.remove('is-cms-focus-ring'); });
  target.classList.add('is-cms-focus-ring');
  if (homeCmsSlotHighlightTimer) clearTimeout(homeCmsSlotHighlightTimer);
  homeCmsSlotHighlightTimer = setTimeout(function () { homeCmsSlotHighlightTimer = null; target.classList.remove('is-cms-focus-ring'); }, 1200);
  return true;
}

function initHomePreviewMessageBridge() {
  if (homePreviewBridgeBound || typeof window === 'undefined' || !isHomePreviewEmbedMode()) return;
  homePreviewBridgeBound = true;
  window.addEventListener('message', function (ev) {
    if (!ev || !isAllowedHomePreviewOrigin(ev.origin)) return;
    const msg = ev.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'GMT_HOME_CMS_PREVIEW_UPDATE') {
      applyHomeLandingConfig(msg.config || msg.draftConfig || null, { fromPreview: true, preserveScroll: true, forceRender: true });
      const root = document.getElementById('ib-home-landing-root');
      if (root && root.hidden) openHomeLanding({ source: 'preview_update', preserveScroll: true });
    } else if (msg.type === 'GMT_HOME_CMS_FOCUS_SLOT') {
      focusHomeLandingCmsSlot(msg.slotKey || msg.section || '');
    }
  });
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'GMT_HOME_CMS_PREVIEW_READY', schemaVersion: getActiveHomeLandingConfig().schemaVersion }, '*');
    }
  } catch (e) {}
}

function openHomeLanding(opts) {
  const root = document.getElementById('ib-home-landing-root');
  if (!root) return false;
  const o = (opts && typeof opts === 'object') ? opts : {};
  if (typeof stopTimeMachineTimers === 'function') stopTimeMachineTimers();
  if (typeof teardownAllRoasControllers === 'function') teardownAllRoasControllers({ onlyDragging: true, settleHud: true });
  if (root.getAttribute('data-rendered') !== '1') renderHomeLanding();
  syncHomeLandingAuthUi();
  root.hidden = false;
  if (document.body) {
    document.body.classList.add('is-home-landing-active');
    if (isHomePreviewEmbedMode()) document.body.classList.add('is-home-preview-embed');
  }
  if (!o.preserveScroll) {
    root.scrollTop = 0;
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  }
  if (o.source) root.setAttribute('data-open-source', String(o.source));
  return true;
}

function closeHomeLanding() {
  if (homeLandingFocusTimer) { clearTimeout(homeLandingFocusTimer); homeLandingFocusTimer = null; }
  const root = document.getElementById('ib-home-landing-root');
  if (root) root.hidden = true;
  if (document.body) document.body.classList.remove('is-home-landing-active');
  return true;
}

function scheduleInterviewStep1Focus(attempt) {
  const tryIdx = Number(attempt) || 0;
  if (tryIdx > 60) return;
  homeLandingFocusTimer = setTimeout(function () {
    homeLandingFocusTimer = null;
    if (typeof ST !== 'undefined' && ST && ST.stage !== 'brain') return;
    const ta = document.getElementById('brain-dump-textarea');
    if (ta && !ta.disabled) { try { ta.focus({ preventScroll: true }); } catch (e) { try { ta.focus(); } catch (e2) {} } return; }
    scheduleInterviewStep1Focus(tryIdx + 1);
  }, tryIdx === 0 ? 60 : 100);
}

function enterInterviewStep1FromHomeLanding(opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const shouldResumeActive = !o.forceFreshStep1 && hasActiveSessionContextForHomeLanding();
  closeHomeLanding({ silent: true });
  ['auth-gate', 'quota-blocked-gate', 'circuit-closed-gate', 'daily-free-exhausted-gate', 'phone-required-gate'].forEach(function (id) {
    const el = document.getElementById(id); if (el) el.hidden = true;
  });
  const appEl = document.getElementById('consult-app');
  if (appEl) appEl.hidden = false;
  if (shouldResumeActive) {
    const activeStage = (typeof ST !== 'undefined' && ST && ST.stage) ? ST.stage : 'brain';
    const activePane = document.getElementById('stage-' + activeStage);
    if (activePane) activePane.hidden = false;
    if (activeStage === 'self-edit' && typeof syncSelfEditVisualViewport === 'function') syncSelfEditVisualViewport({ realign: false });
    if (typeof syncFloatingWidgetVisibility === 'function') syncFloatingWidgetVisibility();
    return { route: 'resume-active-context', stage: activeStage };
  }
  if (typeof openPhaseABrainStage === 'function') openPhaseABrainStage(true);
  else if (typeof goStage === 'function') goStage('brain');
  ['chat-stream', 'stage-viewport'].forEach(function (id) { const sc = document.getElementById(id); if (sc) sc.scrollTop = 0; });
  if (document.documentElement) document.documentElement.scrollTop = 0;
  if (document.body) document.body.scrollTop = 0;
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  scheduleInterviewStep1Focus(0);
  return { route: 'interview-step1' };
}

function bindHomeLandingReopenTrigger() {
  const reopenBtn = document.getElementById('btn-open-home-landing');
  if (reopenBtn) reopenBtn.onclick = function () { openHomeLanding({ source: 'header_reopen' }); };
}

if (typeof window !== 'undefined') {
  const hlExports = {
    GMT_HOME_LANDING_CONFIG, mergeHomeLandingConfig, sanitizeHomeLandingUrl, getActiveHomeLandingConfig,
    applyHomeLandingConfig, fetchRemoteHomeLandingConfig, isHomePreviewEmbedMode, focusHomeLandingCmsSlot,
    shouldOpenHomeLandingOnBoot, hasActiveSessionContextForHomeLanding, openHomeLanding, closeHomeLanding,
    handleHomeLandingHeaderActionClick, handleHomeLandingSwitchAccountClick, handleHomeLandingTryClick,
    enterInterviewStep1FromHomeLanding
  };
  Object.keys(hlExports).forEach(function (k) {
    window[k] = hlExports[k];
    if (window.BOT && typeof window.BOT === 'object') window.BOT[k] = hlExports[k];
  });
}

activeHomeLandingConfig = loadCachedHomeLandingConfig();
bindHomeLandingReopenTrigger();
initHomePreviewMessageBridge();
if (shouldOpenHomeLandingOnBoot()) openHomeLanding({ source: isHomePreviewEmbedMode() ? 'home_preview' : 'boot' });
if (!isHomePreviewEmbedMode()) fetchRemoteHomeLandingConfig();
