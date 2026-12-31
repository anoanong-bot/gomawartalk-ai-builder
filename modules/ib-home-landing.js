/* ============================================================================
 * modules/ib-home-landing.js (v10.6.0 / Stage 11)
 * 고마워톡 앞단 소개 랜딩페이지 전용 모듈
 * - 상단 GMT_HOME_LANDING_CONFIG 데이터 객체만 편집해 문구 단독 수정 가능
 * - 첫 방문(미로그인 루트) 노출 vs 딥링크·임베드·로그인 복귀 자동 우회
 * - 하단 상시 고정 [나도 해보기] -> 기존 카카오 로그인 -> 인터뷰봇 1단계 직결
 * ============================================================================ */

const GMT_HOME_LANDING_CONFIG = {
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
    chips: [
      '알림톡 6.5원~(멤버십)',
      '결제 시 세일즈 자동 종료',
      '전문가 맞춤 세팅'
    ],
    mediaSlot: {
      id: 'hero_main',
      imageUrl: '',
      aspectRatio: '16 / 10',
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
        num: '01',
        tag: '기존 고객 명단이 있다면',
        title: '수신동의 고객에게 바로 카톡 광고 발송',
        flowChips: ['수신동의 고객 명단', '카드뉴스 카톡 광고 1통', '관심 고객만 시리즈 설득'],
        descPrefix: '전체 명단에 비싼 문자를 반복 발송해 차단당할 필요 없이, ',
        descStrong: '첫 광고 1통에 반응한 관심 고객만 골라내',
        descSuffix: ' 맞춤 시리즈로 설득해 발송비는 줄이고 고객 명단은 지켜냅니다.',
        mediaSlot: {
          id: 'inflow_01',
          imageUrl: '',
          aspectRatio: '16 / 9',
          slotBadge: '유입 01 예시 · 이미지/GIF',
          caption: '기존 수신동의 고객 카드뉴스 카톡 광고 발송 화면 예시',
          recommendedSize: '권장 16:9 · 1280×720px'
        }
      },
      {
        num: '02',
        tag: '아직 명단이 없다면',
        title: '인스타·블로그·단톡방 링크로 내 DB 적립',
        flowChips: ['SNS·카페·단톡방 링크', '신청폼 관심사 선택', '자동 응대 + 수신동의 DB 적립'],
        descPrefix: '구경만 하고 떠나던 방문자의 ',
        descStrong: '연락처·관심사·마케팅 수신동의가 내 자산으로 차곡차곡 쌓여',
        descSuffix: ', 다음 프로모션 때는 쌓인 명단에 바로 카톡 광고를 보낼 수 있습니다.',
        mediaSlot: {
          id: 'inflow_02',
          imageUrl: '',
          aspectRatio: '16 / 9',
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
      id: 'antispam_flow',
      imageUrl: '',
      aspectRatio: '16 / 10',
      slotBadge: '스팸 방지 작동 예시 · 이미지/GIF',
      caption: '고객 반응별 맞춤 분기 & 결제 시 자동 종료 작동 예시',
      recommendedSize: '권장 16:10 · 1200×750px'
    },
    steps: [
      {
        stepNum: 'STEP 1',
        icon: 'bolt',
        timing: '즉시',
        title: '신청폼 선택에 딱 맞춘 첫 안내 알림톡',
        desc: '신청폼에서 고객이 고른 고민·선택지에 딱 맞춘 첫 안내 알림톡을 즉시 보냅니다.'
      },
      {
        stepNum: 'STEP 2',
        icon: 'branch',
        timing: '맞춤 분기',
        title: '링크 눌러본 분 · 아직 못 본 분 구분 발송',
        titleSegments: [
          { icon: 'cursor-click', text: '링크 눌러본 분' },
          { icon: 'dot-unread', text: '아직 못 본 분' }
        ],
        titleSuffix: ' 구분 발송',
        desc: '링크를 눌러본 분과 아직 못 본 분을 나눠 꼭 필요한 안내만 골라 보냅니다.'
      },
      {
        stepNum: 'STEP 3',
        icon: 'shield',
        timing: '자동 종료 & 365일 가동',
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

let homeLandingFocusTimer = null;

function hlEsc(raw) {
  return String(raw == null ? '' : raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isHomeLandingUserAuthenticated() {
  if (typeof ST !== 'undefined' && ST && ST.verified === true) return true;
  if (typeof loadTabAuthSession === 'function') {
    const cached = loadTabAuthSession();
    if (cached && cached.verified === true) return true;
  }
  return false;
}

function hasActiveSessionContextForHomeLanding() {
  if (!isHomeLandingUserAuthenticated()) return false;
  if (typeof ST === 'undefined' || !ST) return false;
  const stg = ST.stage;
  if (!stg || stg === 'welcome' || stg === 'hub') return false;
  if (stg === 'self-edit') {
    return Boolean(
      (ST.selfEdit && (ST.selfEdit.campaign || ST.selfEdit.fileId || ST.selfEdit.loadingTimer)) ||
      ST.lastGeneratedCampaign
    );
  }
  if (stg === 'blueprint' || stg === 'expert-handoff') return true;
  if (stg === 1 || stg === 3 || stg === 4 || stg === 5) return true;
  if (stg === 'brain') {
    if (typeof hasInProgressWork === 'function' && hasInProgressWork()) return true;
    const v = ST.v90 || {};
    if (
      Number(v.persuasionTurn) >= 1 ||
      Number(v.maxReachedTurn) >= 1 ||
      v.persuasionActive === true ||
      v.persuasionDone === true ||
      Boolean(v.linkSummaryPending) ||
      v.linkThinFallbackActive === true ||
      Boolean(String(v.linkScanRawUrl || '').trim()) ||
      Boolean(String(v.confirmedScanSummary || '').trim())
    ) {
      return true;
    }
    if (ST.isSending === true) return true;
    if (typeof LOADING_CTRL !== 'undefined' && LOADING_CTRL && LOADING_CTRL.active === true) return true;
    if (String(ST.phaseADraftText || '').trim().length > 0) return true;
    if (typeof document !== 'undefined' && document.querySelector) {
      if (document.querySelector('#chat-stream .ib-focus-step-card, #chat-stream .msg-row.is-user, #chat-stream [data-focus-turn]')) {
        return true;
      }
    }
  }
  return false;
}

function getHomeLandingBootSearch(searchOverride) {
  if (searchOverride !== undefined && searchOverride !== null) return String(searchOverride);
  if (typeof BOOT_INITIAL_SEARCH === 'string' && BOOT_INITIAL_SEARCH) return BOOT_INITIAL_SEARCH;
  if (typeof location !== 'undefined' && location && location.search) return String(location.search);
  return '';
}

function getHomeLandingUserNickname() {
  if (typeof ST !== 'undefined' && ST) {
    const u = ST.user || {};
    const p = ST.partnerInfo || {};
    const direct = String(u.kakaoNickname || u.name || p.kakaoNickname || p.ownerName || '').trim();
    if (direct) return direct;
  }
  if (typeof loadTabAuthSession === 'function') {
    const cached = loadTabAuthSession();
    if (cached && cached.verified === true) {
      const cu = cached.user || {};
      const cp = cached.partnerInfo || {};
      const fromCache = String(cu.kakaoNickname || cu.name || cp.kakaoNickname || cp.ownerName || '').trim();
      if (fromCache) return fromCache;
    }
  }
  return '';
}

function shouldOpenHomeLandingOnBoot(searchOverride) {
  try {
    const rawSearch = getHomeLandingBootSearch(searchOverride);
    const qs = new URLSearchParams(rawSearch || '');

    const bypassKeys = [
      'embed', 'admin', 'mode', 'cid', 'campaign', 'draft',
      'step', 'tab', 'edit', 'p', 'id', 'review', 'preview',
      'code', 'state', 'error'
    ];
    for (let i = 0; i < bypassKeys.length; i++) {
      if (qs.has(bypassKeys[i])) return false;
    }
    const directVal = String(qs.get('direct') || '').trim().toLowerCase();
    const skipVal = String(qs.get('skip_landing') || '').trim().toLowerCase();
    if (directVal === '1' || directVal === 'true') return false;
    if (skipVal === '1' || skipVal === 'true') return false;

    if (typeof kakaoCallbackPending !== 'undefined' && kakaoCallbackPending) return false;
    if (typeof peekPendingPostLoginAction === 'function' && peekPendingPostLoginAction() === 'open_interview_step1') {
      return false;
    }
    if (typeof readPendingEditFileId === 'function' && readPendingEditFileId()) {
      return false;
    }
    return true;
  } catch (e) {
    return false;
  }
}

function buildHomeLandingMediaSlotHtml(slot) {
  if (!slot || typeof slot !== 'object') return '';
  const ratio = String(slot.aspectRatio || '16 / 9').trim();
  const imgUrl = String(slot.imageUrl || '').trim();
  const slotId = hlEsc(slot.id || 'media');
  const caption = hlEsc(slot.caption || '');
  if (imgUrl) {
    return '' +
      '<figure class="ib-hl-media-slot has-image" data-media-slot="' + slotId + '" style="aspect-ratio:' + hlEsc(ratio) + '">' +
        '<img src="' + hlEsc(imgUrl) + '" alt="' + caption + '" loading="lazy">' +
      '</figure>';
  }
  return '' +
    '<figure class="ib-hl-media-slot is-placeholder" data-media-slot="' + slotId + '" style="aspect-ratio:' + hlEsc(ratio) + '" role="img" aria-label="' + caption + '">' +
      '<div class="ib-hl-media-ph-inner">' +
        '<span class="ib-hl-media-ph-icon" aria-hidden="true">' +
          '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
            '<rect x="3" y="4" width="18" height="16" rx="3"/>' +
            '<circle cx="9" cy="10" r="1.6"/>' +
            '<path d="M21 15.5l-4.6-4.6a1.4 1.4 0 0 0-2 0L6 19.2"/>' +
          '</svg>' +
        '</span>' +
        '<span class="ib-hl-media-ph-badge">' + hlEsc(slot.slotBadge || '이미지/GIF 영역') + '</span>' +
        '<figcaption class="ib-hl-media-ph-caption">' + caption + '</figcaption>' +
        (slot.recommendedSize ? ('<span class="ib-hl-media-ph-size">' + hlEsc(slot.recommendedSize) + '</span>') : '') +
      '</div>' +
    '</figure>';
}

function buildHomeLandingHtml() {
  const cfg = GMT_HOME_LANDING_CONFIG;
  const heroChipsHtml = (cfg.hero.chips || []).map(function (label) {
    return '<span class="ib-hl-chip">' + hlEsc(label) + '</span>';
  }).join('');

  const inflowCardsHtml = (cfg.inflow.cards || []).map(function (card, idx) {
    const flowHtml = (card.flowChips || []).map(function (stepLabel, stepIdx) {
      const arrow = stepIdx > 0 ? '<span class="ib-hl-flow-arrow" aria-hidden="true">' + (typeof gmtUiIcon === 'function' ? gmtUiIcon('arrow-right', 12) : '') + '</span>' : '';
      return arrow + '<span class="ib-hl-flow-chip' + (stepIdx === 2 ? ' is-accent' : '') + '">' + hlEsc(stepLabel) + '</span>';
    }).join('');
    return '' +
      '<article class="ib-hl-inflow-card is-card-' + (idx + 1) + '">' +
        '<div class="ib-hl-card-meta">' +
          '<span class="ib-hl-card-num">' + hlEsc(card.num) + '</span>' +
          '<span class="ib-hl-card-tag">' + hlEsc(card.tag) + '</span>' +
        '</div>' +
        '<h3 class="ib-hl-card-title">' + hlEsc(card.title) + '</h3>' +
        '<div class="ib-hl-flow-row" aria-label="유입 흐름">' + flowHtml + '</div>' +
        '<p class="ib-hl-card-desc">' +
          hlEsc(card.descPrefix) +
          '<strong>' + hlEsc(card.descStrong) + '</strong>' +
          hlEsc(card.descSuffix) +
        '</p>' +
        buildHomeLandingMediaSlotHtml(card.mediaSlot) +
      '</article>';
  }).join('');

  const hlIco = function (name, size) {
    return (typeof gmtUiIcon === 'function') ? gmtUiIcon(name, size) : '';
  };

  const stepsHtml = (cfg.antiSpam.steps || []).map(function (st, idx) {
    const titleHtml = (Array.isArray(st.titleSegments) && st.titleSegments.length)
      ? (st.titleSegments.map(function (seg) {
          return '<span class="ib-hl-inline-ico-seg">' + hlIco(seg.icon, 14) + '<span>' + hlEsc(seg.text) + '</span></span>';
        }).join('<span class="ib-hl-inline-sep" aria-hidden="true">·</span>') + hlEsc(st.titleSuffix || ''))
      : hlEsc(st.title);
    return '' +
      '<article class="ib-hl-step-card is-step-' + (idx + 1) + '">' +
        '<div class="ib-hl-step-top">' +
          '<span class="ib-hl-step-num">' + hlEsc(st.stepNum) + '</span>' +
          '<span class="ib-hl-step-timing">' + (st.icon ? hlIco(st.icon, 12) : '') + '<span>' + hlEsc(st.timing) + '</span></span>' +
        '</div>' +
        '<h3 class="ib-hl-step-title">' + titleHtml + '</h3>' +
        '<p class="ib-hl-step-desc">' + hlEsc(st.desc) + '</p>' +
      '</article>';
  }).join('');

  return '' +
    '<header class="ib-hl-header" id="ib-home-landing-header">' +
      '<div class="ib-hl-header-inner">' +
        '<div class="ib-hl-brand">' +
          '<span class="ib-hl-brand-mark" aria-hidden="true">고</span>' +
          '<span class="ib-hl-brand-name">' + hlEsc(cfg.brand.name) + '</span>' +
          '<span class="ib-hl-brand-badge">' + hlEsc(cfg.brand.microBadge) + '</span>' +
        '</div>' +
        '<div class="ib-hl-header-actions">' +
          '<span class="ib-hl-user-nick" id="ib-home-header-user-nick" hidden></span>' +
          '<button type="button" class="ib-hl-switch-btn" id="ib-home-header-switch-btn" hidden>' + hlEsc(cfg.brand.switchAccountLabel || '다른 계정 로그인') + '</button>' +
          '<button type="button" class="ib-hl-header-btn" id="ib-home-header-action-btn">' + hlEsc(cfg.brand.loginBtnLabel) + '</button>' +
        '</div>' +
      '</div>' +
    '</header>' +
    '<main class="ib-hl-main">' +
      '<section class="ib-hl-hero" aria-labelledby="ib-hl-hero-title">' +
        '<div class="ib-hl-eyebrow">' + hlEsc(cfg.hero.eyebrow) + '</div>' +
        '<h1 class="ib-hl-hero-title" id="ib-hl-hero-title">' +
          '<span>' + hlEsc(cfg.hero.headlineLine1) + '</span>' +
          '<span class="ib-hl-hero-accent">' + hlEsc(cfg.hero.headlineLine2) + '</span>' +
        '</h1>' +
        '<p class="ib-hl-hero-sub">' + hlEsc(cfg.hero.subcopy) + '</p>' +
        '<div class="ib-hl-hero-chips">' + heroChipsHtml + '</div>' +
        buildHomeLandingMediaSlotHtml(cfg.hero.mediaSlot) +
      '</section>' +
      '<section class="ib-hl-section" aria-labelledby="ib-hl-inflow-title">' +
        '<div class="ib-hl-section-head">' +
          '<span class="ib-hl-section-eyebrow">' + hlEsc(cfg.inflow.eyebrow) + '</span>' +
          '<h2 class="ib-hl-section-title" id="ib-hl-inflow-title">' + hlEsc(cfg.inflow.title) + '</h2>' +
        '</div>' +
        '<div class="ib-hl-inflow-grid">' + inflowCardsHtml + '</div>' +
      '</section>' +
      '<section class="ib-hl-section" aria-labelledby="ib-hl-antispam-title">' +
        '<div class="ib-hl-section-head">' +
          '<span class="ib-hl-section-eyebrow">' + hlEsc(cfg.antiSpam.eyebrow) + '</span>' +
          '<h2 class="ib-hl-section-title" id="ib-hl-antispam-title">' + hlEsc(cfg.antiSpam.title) + '</h2>' +
        '</div>' +
        '<div class="ib-hl-steps-grid">' + stepsHtml + '</div>' +
        buildHomeLandingMediaSlotHtml(cfg.antiSpam.mediaSlot) +
      '</section>' +
      '<section class="ib-hl-concierge" aria-labelledby="ib-hl-concierge-title">' +
        '<span class="ib-hl-concierge-badge">' + hlEsc(cfg.concierge.badge) + '</span>' +
        '<h2 class="ib-hl-concierge-title" id="ib-hl-concierge-title">' + hlEsc(cfg.concierge.title) + '</h2>' +
        '<p class="ib-hl-concierge-desc">' + hlEsc(cfg.concierge.desc) + '</p>' +
      '</section>' +
    '</main>' +
    '<div class="ib-hl-cta-bar" id="ib-home-try-cta-bar" role="region" aria-label="고마워톡 무료 시안 체험">' +
      '<div class="ib-hl-cta-inner">' +
        '<div class="ib-hl-cta-micro" id="ib-home-cta-micro">' + hlEsc(cfg.ctaDock.guestMicro) + '</div>' +
        '<button type="button" class="ib-hl-cta-btn" id="ib-home-try-cta-btn">' +
          '<span class="ib-hl-cta-primary">' + hlIco(cfg.ctaDock.primaryIcon || 'kakao-bubble', 16) + '<span>' + hlEsc(cfg.ctaDock.primaryLabel) + '</span></span>' +
          '<span class="ib-hl-cta-secondary">' + hlEsc(cfg.ctaDock.secondaryLabel) + '</span>' +
        '</button>' +
      '</div>' +
    '</div>';
}

function triggerExistingKakaoLogin() {
  if (typeof window !== 'undefined' && window.BOT && typeof window.BOT.handleKakaoLoginClick === 'function') {
    window.BOT.handleKakaoLoginClick();
    return true;
  }
  if (typeof handleKakaoLoginClick === 'function') {
    handleKakaoLoginClick();
    return true;
  }
  const fallbackBtn = document.getElementById('btn-kakao-login');
  if (fallbackBtn) {
    fallbackBtn.click();
    return true;
  }
  return false;
}

function handleHomeLandingHeaderActionClick() {
  if (isHomeLandingUserAuthenticated()) {
    const res = enterInterviewStep1FromHomeLanding();
    return {
      action: (res && res.route === 'resume-active-context') ? 'resume_active_context' : 'enter_interview_step1',
      route: res && res.route,
      stage: res && res.stage
    };
  }
  if (typeof setPendingPostLoginAction === 'function') {
    setPendingPostLoginAction('');
  } else {
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        sessionStorage.removeItem('gmt_post_login_action');
        sessionStorage.removeItem('gmt_post_login_action_ts');
      }
    } catch (e) {}
  }
  triggerExistingKakaoLogin();
  return { action: 'kakao_login' };
}

function handleHomeLandingTryClick() {
  if (isHomeLandingUserAuthenticated()) {
    const res = enterInterviewStep1FromHomeLanding();
    return {
      action: (res && res.route === 'resume-active-context') ? 'resume_active_context' : 'enter_interview_step1',
      route: res && res.route,
      stage: res && res.stage,
      authenticated: true
    };
  }
  if (typeof setPendingPostLoginAction === 'function') {
    setPendingPostLoginAction('open_interview_step1');
  } else {
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        sessionStorage.setItem('gmt_post_login_action', 'open_interview_step1');
      }
    } catch (e) {}
  }
  triggerExistingKakaoLogin();
  return { action: 'kakao_login', postLoginAction: 'open_interview_step1', authenticated: false };
}

function handleHomeLandingSwitchAccountClick(opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  if (typeof switchKakaoAccountDirect === 'function') {
    return switchKakaoAccountDirect({ postLoginAction: 'open_interview_step1', dryRun: !!o.dryRun });
  }
  if (typeof window !== 'undefined' && window.BOT && typeof window.BOT.switchKakaoAccountDirect === 'function') {
    return window.BOT.switchKakaoAccountDirect({ postLoginAction: 'open_interview_step1', dryRun: !!o.dryRun });
  }
  if (typeof handleKakaoAccountSwitchClick === 'function') {
    return handleKakaoAccountSwitchClick({ dryRun: !!o.dryRun });
  }
  return { switched: false };
}

function renderHomeLanding() {
  const root = document.getElementById('ib-home-landing-root');
  if (!root) return null;
  root.innerHTML = buildHomeLandingHtml();
  root.setAttribute('data-rendered', '1');
  const headerBtn = document.getElementById('ib-home-header-action-btn');
  if (headerBtn) headerBtn.onclick = handleHomeLandingHeaderActionClick;
  const switchBtn = document.getElementById('ib-home-header-switch-btn');
  if (switchBtn) switchBtn.onclick = function () { handleHomeLandingSwitchAccountClick(); };
  const ctaBtn = document.getElementById('ib-home-try-cta-btn');
  if (ctaBtn) ctaBtn.onclick = handleHomeLandingTryClick;
  syncHomeLandingAuthUi();
  return root;
}

function syncHomeLandingAuthUi() {
  const isAuthed = isHomeLandingUserAuthenticated();
  const hasActive = isAuthed && hasActiveSessionContextForHomeLanding();
  const cfg = GMT_HOME_LANDING_CONFIG;
  const headerEl = document.getElementById('ib-home-landing-header');
  if (headerEl) headerEl.classList.toggle('is-authed', isAuthed);
  const nickEl = document.getElementById('ib-home-header-user-nick');
  if (nickEl) {
    const nick = isAuthed ? getHomeLandingUserNickname() : '';
    nickEl.textContent = nick ? (nick + '님') : '';
    nickEl.hidden = !(isAuthed && nick);
  }
  const switchBtn = document.getElementById('ib-home-header-switch-btn');
  if (switchBtn) {
    switchBtn.hidden = !isAuthed;
  }
  const headerBtn = document.getElementById('ib-home-header-action-btn');
  if (headerBtn) {
    headerBtn.textContent = isAuthed
      ? (hasActive ? (cfg.brand.resumeBtnLabel || cfg.brand.memberBtnLabel) : cfg.brand.memberBtnLabel)
      : cfg.brand.loginBtnLabel;
    headerBtn.classList.toggle('is-member', isAuthed);
  }
  const microEl = document.getElementById('ib-home-cta-micro');
  if (microEl) {
    microEl.textContent = isAuthed
      ? (hasActive ? (cfg.ctaDock.resumeMicro || cfg.ctaDock.memberMicro) : cfg.ctaDock.memberMicro)
      : cfg.ctaDock.guestMicro;
  }
}

function openHomeLanding(opts) {
  const root = document.getElementById('ib-home-landing-root');
  if (!root) return false;
  if (typeof stopTimeMachineTimers === 'function') {
    stopTimeMachineTimers();
  }
  if (typeof teardownAllRoasControllers === 'function') {
    teardownAllRoasControllers({ onlyDragging: true, settleHud: true });
  }
  if (root.getAttribute('data-rendered') !== '1') {
    renderHomeLanding();
  }
  syncHomeLandingAuthUi();
  root.hidden = false;
  if (document.body) {
    document.body.classList.add('is-home-landing-active');
  }
  root.scrollTop = 0;
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo(0, 0);
  }
  if (opts && opts.source) {
    root.setAttribute('data-open-source', String(opts.source));
  }
  return true;
}

function closeHomeLanding() {
  if (homeLandingFocusTimer) {
    clearTimeout(homeLandingFocusTimer);
    homeLandingFocusTimer = null;
  }
  const root = document.getElementById('ib-home-landing-root');
  if (root) root.hidden = true;
  if (document.body) {
    document.body.classList.remove('is-home-landing-active');
  }
  return true;
}

function scheduleInterviewStep1Focus(attempt) {
  const tryIdx = Number(attempt) || 0;
  if (tryIdx > 60) return;
  homeLandingFocusTimer = setTimeout(function () {
    homeLandingFocusTimer = null;
    if (typeof ST !== 'undefined' && ST && ST.stage !== 'brain') return;
    const ta = document.getElementById('brain-dump-textarea');
    if (ta && !ta.disabled) {
      try {
        ta.focus({ preventScroll: true });
      } catch (e) {
        try { ta.focus(); } catch (e2) {}
      }
      return;
    }
    scheduleInterviewStep1Focus(tryIdx + 1);
  }, tryIdx === 0 ? 60 : 100);
}

function enterInterviewStep1FromHomeLanding(opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const shouldResumeActive = !o.forceFreshStep1 && hasActiveSessionContextForHomeLanding();
  closeHomeLanding({ silent: true });
  ['auth-gate', 'quota-blocked-gate', 'circuit-closed-gate', 'daily-free-exhausted-gate', 'phone-required-gate'].forEach(function (id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  });
  const appEl = document.getElementById('consult-app');
  if (appEl) appEl.hidden = false;

  if (shouldResumeActive) {
    const activeStage = (typeof ST !== 'undefined' && ST && ST.stage) ? ST.stage : 'brain';
    const activePane = document.getElementById('stage-' + activeStage);
    if (activePane) activePane.hidden = false;
    if (activeStage === 'self-edit' && typeof syncSelfEditVisualViewport === 'function') {
      syncSelfEditVisualViewport({ realign: false });
    }
    if (typeof syncFloatingWidgetVisibility === 'function') {
      syncFloatingWidgetVisibility();
    }
    return { route: 'resume-active-context', stage: activeStage };
  }

  if (typeof openPhaseABrainStage === 'function') {
    openPhaseABrainStage(true);
  } else if (typeof goStage === 'function') {
    goStage('brain');
  }

  ['chat-stream', 'stage-viewport'].forEach(function (id) {
    const sc = document.getElementById(id);
    if (sc) sc.scrollTop = 0;
  });
  if (document.documentElement) document.documentElement.scrollTop = 0;
  if (document.body) document.body.scrollTop = 0;
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo(0, 0);
  }
  scheduleInterviewStep1Focus(0);
  return { route: 'interview-step1' };
}

function bindHomeLandingReopenTrigger() {
  const reopenBtn = document.getElementById('btn-open-home-landing');
  if (reopenBtn) {
    reopenBtn.onclick = function () {
      openHomeLanding({ source: 'header_reopen' });
    };
  }
}

if (typeof window !== 'undefined') {
  window.GMT_HOME_LANDING_CONFIG = GMT_HOME_LANDING_CONFIG;
  window.shouldOpenHomeLandingOnBoot = shouldOpenHomeLandingOnBoot;
  window.hasActiveSessionContextForHomeLanding = hasActiveSessionContextForHomeLanding;
  window.openHomeLanding = openHomeLanding;
  window.closeHomeLanding = closeHomeLanding;
  window.handleHomeLandingHeaderActionClick = handleHomeLandingHeaderActionClick;
  window.handleHomeLandingSwitchAccountClick = handleHomeLandingSwitchAccountClick;
  window.handleHomeLandingTryClick = handleHomeLandingTryClick;
  window.enterInterviewStep1FromHomeLanding = enterInterviewStep1FromHomeLanding;
  if (window.BOT && typeof window.BOT === 'object') {
    window.BOT.GMT_HOME_LANDING_CONFIG = GMT_HOME_LANDING_CONFIG;
    window.BOT.shouldOpenHomeLandingOnBoot = shouldOpenHomeLandingOnBoot;
    window.BOT.hasActiveSessionContextForHomeLanding = hasActiveSessionContextForHomeLanding;
    window.BOT.openHomeLanding = openHomeLanding;
    window.BOT.closeHomeLanding = closeHomeLanding;
    window.BOT.handleHomeLandingHeaderActionClick = handleHomeLandingHeaderActionClick;
    window.BOT.handleHomeLandingSwitchAccountClick = handleHomeLandingSwitchAccountClick;
    window.BOT.handleHomeLandingTryClick = handleHomeLandingTryClick;
    window.BOT.enterInterviewStep1FromHomeLanding = enterInterviewStep1FromHomeLanding;
  }
}

bindHomeLandingReopenTrigger();
if (shouldOpenHomeLandingOnBoot()) {
  openHomeLanding({ source: 'boot' });
}
