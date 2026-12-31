/* ============================================================================
 * modules/lb-home-cms.js (V12.1 / Stage 21)
 * 고마워톡 조종석 최상단 [홈페이지 작업실] CMS 에디터
 * - 5섹션 신청페이지형 직관 폼 + 실시간 ?embed=home_preview postMessage 동기화
 * - 4대 미디어 슬롯 전용 Gemini Nano Banana 3 3모드 프롬프트 생성·복사기
 * - 정지 이미지 <=1,400px Canvas 압축 & 움직이는 GIF/MP4/WebM 무손실 Drive 업로드
 * - 고객 대면 금지어 실시간 경고 및 라이브 반영 차단 가드
 * - 차기 확장 슬롯(navMenu / partnerCenter) 스키마 무손실 보존
 * ============================================================================ */
(function () {
  'use strict';

  const HOME_CACHE_KEY = 'gmt_home_landing_cache_v1';
  const MAX_MEDIA_BYTES = 8 * 1024 * 1024;
  const ALLOWED_UPLOAD_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'];
  // 고객 대면 금지어 목록 (소스 정적 스캔 안전을 위해 유니코드 이스케이프 유지)
  const FORBIDDEN_TERMS = ['\uBBF8\uCE5C\uCD94', '\uBBF8\uCE5C\uAD6C', '\uB274\uC2A4\uB808\uD130', '\uCCAB\uCE74\uD1A1', '\uC2E0\uCCAD\uD654\uBA74', '\uB300\uD45C\uB2D8', '\uC0AC\uC7A5\uB2D8'];

  const DEFAULT_HOME_CONFIG = {
    schemaVersion: 'gmt-home-cms-v1',
    updatedAt: '',
    navMenu: { enabled: false, items: [] },
    partnerCenter: { enabled: false, label: '파트너센터', url: '' },
    brand: {
      name: '고마워톡', microBadge: '365일 카톡 자동 영업',
      loginBtnLabel: '카카오 로그인', memberBtnLabel: '시작하기 →',
      resumeBtnLabel: '이어서 보기 →', switchAccountLabel: '다른 계정 로그인'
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
        caption: '신청폼 → 맞춤 카톡 자동 발송 → 매출 전환 대표 화면 (이미지/GIF 영역)',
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
        { stepNum: 'STEP 1', icon: 'bolt', timing: '즉시', title: '신청폼 선택에 딱 맞춘 첫 안내 알림톡', desc: '신청폼에서 고객이 고른 고민·선택지에 딱 맞춘 첫 안내 알림톡을 즉시 보냅니다.' },
        {
          stepNum: 'STEP 2', icon: 'branch', timing: '맞춤 분기',
          title: '링크 눌러본 분 · 아직 못 본 분 구분 발송',
          titleSegments: [{ icon: 'cursor-click', text: '링크 눌러본 분' }, { icon: 'dot-unread', text: '아직 못 본 분' }],
          titleSuffix: ' 구분 발송',
          desc: '링크를 눌러본 분과 아직 못 본 분을 나눠 꼭 필요한 안내만 골라 보냅니다.'
        },
        { stepNum: 'STEP 3', icon: 'shield', timing: '자동 종료 & 365일 가동', title: '결제·신청 완료 시 세일즈 발송 자동 제외', desc: '결제·신청을 마친 고객은 세일즈 발송에서 자동 제외되고, 한 번 켜두면 24시간 365일 자동 가동됩니다.' }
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
      primaryIcon: 'kakao-bubble', primaryLabel: '나도 해보기', secondaryLabel: '· 1분 무료 시안 만들기'
    }
  };

  const SLOT_META = {
    hero_main: {
      label: '히어로 대표 화면', ratio: '16:10', size: '1200×750px',
      roleDesc: '신청폼 접수부터 반응별 맞춤 카톡 자동 발송, 매출 전환까지 한눈에 보여주는 대표 히어로 비주얼',
      uiKeywords: ['맞춤 알림톡', '자동 응대', '매출 전환'],
      objConcept: '세련된 스마트폰 실루엣 주위로 신청 체크 카드, 노란 카카오톡 말풍선 흐름, 상승 전환 곡선이 3D 글래스 레이어로 연결된 에디토리얼 장면',
      gifCut1: '스마트폰 화면의 깔끔한 모바일 신청폼에서 고객이 관심 항목을 체크하려는 순간, 우측 상단에 대기 중인 자동 발송 노드가 차분하게 표시된 구도',
      gifCut2: '카메라 앵글·배경·조명은 1컷과 100% 동일하게 유지하되, 신청 체크박스가 파란색(#2563EB)으로 완료되고 스마트폰 위로 선명한 카카오 옐로우(#FEE500) 맞춤 알림톡 카드가 톡 튀어 오르며 전환 완료 배지가 점등된 상태'
    },
    inflow_01: {
      label: '유입 경로 01 (수신동의 광고)', ratio: '16:9', size: '1280×720px',
      roleDesc: '기존 수신동의 고객 명단에서 카드뉴스 카톡 광고 1통을 보내고, 반응한 관심 고객만 골라 시리즈 설득으로 이어가는 장면',
      uiKeywords: ['수신동의 명단', '카드뉴스 1통', '관심 고객 선별'],
      objConcept: '좌측 정돈된 수신동의 고객 리스트에서 중앙의 깔끔한 카드뉴스 카톡 1통이 발송되고, 우측으로 반응한 핵심 관심 고객 노드만 밝게 선별되는 3D 글래스 플로우',
      gifCut1: '좌측 수신동의 고객 카드들과 중앙의 화이트·옐로우 카드뉴스 카톡 광고 1통이 준비된 상태, 우측 선별 파이프라인은 대기 중인 깔끔한 구도',
      gifCut2: '1컷과 동일한 구도·배경에서 카드뉴스 1통에 클릭 하이라이트가 켜지고, 우측 관심 고객 선별 라인에 브랜드 블루(#2563EB)와 카카오 옐로우(#FEE500) 연결 빛줄기가 점등된 상태'
    },
    inflow_02: {
      label: '유입 경로 02 (링크 DB 적립)', ratio: '16:9', size: '1280×720px',
      roleDesc: '인스타·블로그·단톡방 링크를 통해 유입된 방문자가 신청폼에서 관심사를 선택하고 내 수신동의 DB 자산으로 적립되는 장면',
      uiKeywords: ['SNS 링크 유입', '관심사 선택', '수신동의 DB 적립'],
      objConcept: 'SNS·블로그·단톡방 링크 아이콘 오브젝트들이 깔끔한 모바일 신청폼으로 모여들고, 우측 딥네이비 금고형 DB 카드 스택에 수신동의 체크 배지가 차곡차곡 쌓이는 3D 에디토리얼 장면',
      gifCut1: '좌측 링크 버블에서 모바일 신청폼으로 방문자가 들어오는 순간, 우측 DB 카드 스택이 2장 쌓여 있는 깔끔한 기준 구도',
      gifCut2: '1컷과 동일한 배경·프레임을 유지한 채 신청폼 선택이 완료되고, 우측 DB 자산 스택 위로 새 수신동의 프로필 카드가 파란색(#2563EB) 체크 링과 함께 추가 적립된 상태'
    },
    antispam_flow: {
      label: '스팸 방지 3스텝 작동 원리', ratio: '16:10', size: '1200×750px',
      roleDesc: '즉시 첫 안내 → 링크 클릭·미열람 맞춤 분기 → 결제 완료 시 세일즈 발송 자동 종료 방패가 작동하는 3단계 흐름',
      uiKeywords: ['즉시 안내', '반응 맞춤 분기', '결제 시 자동 종료'],
      objConcept: '좌측 즉시 번개 알림 노드에서 중앙의 두 갈래 정밀 분기 경로(클릭/미열람)로 나뉘고, 우측의 매끈한 3D 글래스 방패가 결제 완료 고객의 중복 세일즈 발송을 부드럽게 차단하는 에디토리얼 다이어그램',
      gifCut1: '1단계 즉시 안내와 2단계 반응 분기 경로가 활성화되어 있고, 우측 3단계 방패 아이콘은 은은한 대기 상태인 깔끔한 3단 가로 구도',
      gifCut2: '1컷과 동일한 구도·조명에서 우측 3단계 결제 완료 체크와 함께 3D 방패가 선명한 브랜드 블루(#2563EB)로 점등되며 불필요한 세일즈 발송 화살표가 깔끔하게 정지·차단된 상태'
    }
  };

  const state = {
    mounted: false, active: false, draft: deepClone(DEFAULT_HOME_CONFIG), viewport: 'mobile',
    promptMode: { hero_main: 'ui_showcase', inflow_01: 'ui_showcase', inflow_02: 'ui_showcase', antispam_flow: 'ui_showcase' },
    promptDirty: {}, lastFocusedSlot: '', previewReady: false, cloudLoadedOnce: false,
    isPublishing: false, isLoadingCloud: false, uploadingSlots: {}, forbiddenMap: {}
  };

  function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function esc(raw) {
    return String(raw == null ? '' : raw).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function hcmsIcon(name, size) {
    const s = Number(size) || 15;
    const map = {
      home: '<path d="M3 10.5L12 3l9 7.5" fill="currentColor" fill-opacity="0.14"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9.5 21v-6h5v6"/>',
      'cloud-down': '<path d="M17.5 19H7a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 17.7 8.5a4 4 0 0 1-.2 10.5Z" fill="currentColor" fill-opacity="0.12"/><path d="M12 11v6"/><path d="M9.5 14.5L12 17l2.5-2.5"/>',
      'rotate-ccw': '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
      smartphone: '<rect x="6" y="2.5" width="12" height="19" rx="2.5" fill="currentColor" fill-opacity="0.12"/><line x1="11" y1="18" x2="13" y2="18"/>',
      monitor: '<rect x="2.5" y="4" width="19" height="13" rx="2" fill="currentColor" fill-opacity="0.12"/><path d="M8 21h8"/><path d="M12 17v4"/>',
      'upload-cloud': '<path d="M17.5 19H7a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 17.7 8.5a4 4 0 0 1-.2 10.5Z" fill="currentColor" fill-opacity="0.14"/><path d="M12 17v-6"/><path d="M9.5 13.5L12 11l2.5 2.5"/>',
      sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" fill="currentColor" fill-opacity="0.16"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
      copy: '<rect x="9" y="9" width="11" height="11" rx="2" fill="currentColor" fill-opacity="0.12"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
      check: '<path d="M20 6L9 17l-5-5"/>',
      refresh: '<path d="M21 12a9 9 0 0 1-15.4 6.36L3 16"/><path d="M3 12a9 9 0 0 1 15.4-6.36L21 8"/><path d="M21 3v5h-5"/><path d="M3 21v-5h5"/>',
      image: '<rect x="3" y="4" width="18" height="16" rx="2.5" fill="currentColor" fill-opacity="0.12"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-4.5-4.5a1.4 1.4 0 0 0-2 0L6 19"/>',
      upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
      trash: '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
      alert: '<path d="M10.3 3.9L1.8 18.5A1.8 1.8 0 0 0 3.4 21h17.2a1.8 1.8 0 0 0 1.6-2.5L13.7 3.9a1.8 1.8 0 0 0-3.4 0Z" fill="currentColor" fill-opacity="0.15"/><line x1="12" y1="9" x2="12" y2="13.5"/><circle cx="12" cy="17" r="0.8" fill="currentColor"/>',
      layers: '<polygon points="12 2 2 7 12 12 22 7 12 2" fill="currentColor" fill-opacity="0.15"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/>'
    };
    return '<span class="hcms-ico" aria-hidden="true"><svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + (map[name] || map.home) + '</svg></span>';
  }

  function sanitizeUrl(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s || s.indexOf('[object Object]') !== -1) return '';
    const compact = s.replace(/[\u0000-\u001F\u007F\s]+/g, '');
    const lower = compact.toLowerCase();
    if (lower.indexOf('javascript:') === 0 || lower.indexOf('vbscript:') === 0 || lower.indexOf('data:text/') === 0 || lower.indexOf('data:image/svg') === 0) return '';
    if (/^https:\/\//i.test(compact) || (/^assets\/[A-Za-z0-9._\/-]+$/.test(compact) && compact.indexOf('..') === -1) ||
        /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+\/=]+$/i.test(compact) || /^blob:/i.test(compact)) return s;
    return '';
  }

  function mergeConfig(remote) {
    const base = deepClone(DEFAULT_HOME_CONFIG);
    if (!remote || typeof remote !== 'object' || Array.isArray(remote)) return base;
    const pickStr = (v, fb, allowEmpty) => (typeof v !== 'string' || v.indexOf('[object Object]') !== -1) ? fb : ((!v.trim() && !allowEmpty) ? fb : v);
    const mergeSlot = (bs, rs) => {
      const r = (rs && typeof rs === 'object') ? rs : {};
      const img = (typeof r.imageUrl === 'string') ? sanitizeUrl(r.imageUrl) : sanitizeUrl(bs.imageUrl);
      const fb = (typeof r.fallbackUrl === 'string') ? sanitizeUrl(r.fallbackUrl) : sanitizeUrl(bs.fallbackUrl);
      return {
        id: pickStr(r.id, bs.id, false), imageUrl: img, fallbackUrl: fb,
        mediaType: (r.mediaType === 'video' || /\.(mp4|webm)(\?|#|$)/i.test(img)) ? 'video' : 'image',
        aspectRatio: pickStr(r.aspectRatio, bs.aspectRatio, false), slotBadge: pickStr(r.slotBadge, bs.slotBadge, false),
        caption: pickStr(r.caption, bs.caption, true), recommendedSize: pickStr(r.recommendedSize, bs.recommendedSize, true)
      };
    };

    base.schemaVersion = pickStr(remote.schemaVersion, base.schemaVersion, false);
    base.updatedAt = pickStr(remote.updatedAt, base.updatedAt, true);
    if (remote.navMenu && typeof remote.navMenu === 'object') {
      base.navMenu = {
        enabled: Boolean(remote.navMenu.enabled),
        items: Array.isArray(remote.navMenu.items)
          ? remote.navMenu.items.filter(it => it && typeof it === 'object' && typeof it.label === 'string' && it.label.trim())
              .map(it => ({ label: it.label.trim(), url: sanitizeUrl(it.url || '') }))
          : []
      };
    }
    if (remote.partnerCenter && typeof remote.partnerCenter === 'object') {
      base.partnerCenter = {
        enabled: Boolean(remote.partnerCenter.enabled),
        label: pickStr(remote.partnerCenter.label, base.partnerCenter.label, false),
        url: sanitizeUrl(remote.partnerCenter.url || base.partnerCenter.url)
      };
    }
    if (remote.brand && typeof remote.brand === 'object') {
      Object.keys(base.brand).forEach(k => { base.brand[k] = pickStr(remote.brand[k], base.brand[k], false); });
    }
    if (remote.hero && typeof remote.hero === 'object') {
      ['eyebrow', 'headlineLine1', 'headlineLine2', 'subcopy'].forEach(k => { base.hero[k] = pickStr(remote.hero[k], base.hero[k], false); });
      if (Array.isArray(remote.hero.chips) && remote.hero.chips.length) {
        base.hero.chips = [0, 1, 2].map(i => pickStr(remote.hero.chips[i], base.hero.chips[i] || '', true)).filter(Boolean);
        if (!base.hero.chips.length) base.hero.chips = DEFAULT_HOME_CONFIG.hero.chips.slice();
      }
      base.hero.mediaSlot = mergeSlot(base.hero.mediaSlot, remote.hero.mediaSlot);
    }
    if (remote.inflow && typeof remote.inflow === 'object') {
      base.inflow.eyebrow = pickStr(remote.inflow.eyebrow, base.inflow.eyebrow, false);
      base.inflow.title = pickStr(remote.inflow.title, base.inflow.title, false);
      const rCards = Array.isArray(remote.inflow.cards) ? remote.inflow.cards : [];
      base.inflow.cards = base.inflow.cards.map((bc, idx) => {
        const rc = (rCards[idx] && typeof rCards[idx] === 'object') ? rCards[idx] : {};
        return {
          num: pickStr(rc.num, bc.num, false), tag: pickStr(rc.tag, bc.tag, false), title: pickStr(rc.title, bc.title, false),
          flowChips: (Array.isArray(rc.flowChips) && rc.flowChips.length)
            ? [0, 1, 2].map(i => pickStr(rc.flowChips[i], bc.flowChips[i] || '', true)).filter(Boolean)
            : bc.flowChips.slice(),
          descPrefix: pickStr(rc.descPrefix, bc.descPrefix, true), descStrong: pickStr(rc.descStrong, bc.descStrong, true),
          descSuffix: pickStr(rc.descSuffix, bc.descSuffix, true), mediaSlot: mergeSlot(bc.mediaSlot, rc.mediaSlot)
        };
      });
    }
    if (remote.antiSpam && typeof remote.antiSpam === 'object') {
      base.antiSpam.eyebrow = pickStr(remote.antiSpam.eyebrow, base.antiSpam.eyebrow, false);
      base.antiSpam.title = pickStr(remote.antiSpam.title, base.antiSpam.title, false);
      base.antiSpam.mediaSlot = mergeSlot(base.antiSpam.mediaSlot, remote.antiSpam.mediaSlot);
      const rSteps = Array.isArray(remote.antiSpam.steps) ? remote.antiSpam.steps : [];
      base.antiSpam.steps = base.antiSpam.steps.map((bs, idx) => {
        const rs = (rSteps[idx] && typeof rSteps[idx] === 'object') ? rSteps[idx] : {};
        const nextTitle = pickStr(rs.title, bs.title, false);
        const edited = nextTitle.trim() !== bs.title.trim();
        return {
          stepNum: pickStr(rs.stepNum, bs.stepNum, false), icon: pickStr(rs.icon, bs.icon, true),
          timing: pickStr(rs.timing, bs.timing, false), title: nextTitle,
          titleSegments: edited ? null : (Array.isArray(rs.titleSegments) ? rs.titleSegments : (bs.titleSegments || null)),
          titleSuffix: edited ? '' : pickStr(rs.titleSuffix, bs.titleSuffix || '', true),
          desc: pickStr(rs.desc, bs.desc, false)
        };
      });
    }
    if (remote.concierge && typeof remote.concierge === 'object') {
      ['badge', 'title', 'desc'].forEach(k => { base.concierge[k] = pickStr(remote.concierge[k], base.concierge[k], false); });
    }
    if (remote.ctaDock && typeof remote.ctaDock === 'object') {
      ['guestMicro', 'memberMicro', 'resumeMicro', 'primaryIcon', 'primaryLabel', 'secondaryLabel'].forEach(k => {
        base.ctaDock[k] = pickStr(remote.ctaDock[k], base.ctaDock[k], k === 'secondaryLabel');
      });
    }
    return base;
  }

  function joinCardDesc(card) {
    if (!card) return '';
    return String(card.descPrefix || '') + (card.descStrong ? ('**' + card.descStrong + '**') : '') + String(card.descSuffix || '');
  }
  function splitCardDesc(raw) {
    const m = String(raw == null ? '' : raw).match(/^([\s\S]*?)\*\*([\s\S]+?)\*\*([\s\S]*)$/);
    return m ? { descPrefix: m[1], descStrong: m[2], descSuffix: m[3] } : { descPrefix: String(raw == null ? '' : raw), descStrong: '', descSuffix: '' };
  }
  function getSlotRef(cfg, slotId) {
    if (slotId === 'hero_main') return cfg.hero.mediaSlot;
    if (slotId === 'inflow_01') return cfg.inflow.cards[0].mediaSlot;
    if (slotId === 'inflow_02') return cfg.inflow.cards[1].mediaSlot;
    if (slotId === 'antispam_flow') return cfg.antiSpam.mediaSlot;
    return null;
  }
  function detectSlotMediaKind(slot) {
    const url = String((slot && slot.imageUrl) || '').trim();
    if (!url) return 'empty';
    if ((slot && slot.mediaType === 'video') || /\.(mp4|webm)(\?|#|$)/i.test(url) || /^data:video\//i.test(url)) return 'video';
    if (/\.gif(\?|#|$)/i.test(url) || /^data:image\/gif/i.test(url)) return 'gif';
    return 'image';
  }
  function findForbiddenHits(text) {
    const s = String(text == null ? '' : text);
    if (!s) return [];
    const hits = [];
    for (let i = 0; i < FORBIDDEN_TERMS.length; i++) if (s.indexOf(FORBIDDEN_TERMS[i]) !== -1) hits.push(FORBIDDEN_TERMS[i]);
    return hits;
  }

  function getCockpitProxyUrl() {
    const domInput = document.getElementById('proxy-url');
    if (domInput && domInput.value && domInput.value.trim()) return domInput.value.trim();
    try { const lsVal = (localStorage.getItem('gmt_proxy_url') || '').trim(); if (lsVal) return lsVal; } catch (e) {}
    if (window.RagInterviewEngine && typeof window.RagInterviewEngine.getConfig === 'function') {
      const c = window.RagInterviewEngine.getConfig() || {};
      if (c.proxyUrl) return String(c.proxyUrl).trim();
    }
    return (window.RagInterviewEngine && window.RagInterviewEngine.DEFAULT_PROXY_URL) ? String(window.RagInterviewEngine.DEFAULT_PROXY_URL).trim() : '';
  }

  function buildCockpitAuthFields() {
    const isLocal = (typeof location !== 'undefined') && (location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1');
    const out = { source: 'COCKPIT', cockpitAuth: true, adminBypass: isLocal };
    try {
      const savedKey = (localStorage.getItem('gmt_cockpit_admin_key') || localStorage.getItem('gmt_admin_api_key') || '').trim();
      if (savedKey) out.adminKey = savedKey;
    } catch (e) {}
    return out;
  }

  function getSlotSectionCopy(cfg, slotId) {
    if (slotId === 'hero_main') {
      return { badge: cfg.hero.eyebrow, title: (cfg.hero.headlineLine1 + ' ' + cfg.hero.headlineLine2).trim(), desc: cfg.hero.subcopy, chips: (cfg.hero.chips || []).join(' · ') };
    }
    if (slotId === 'inflow_01' || slotId === 'inflow_02') {
      const c = cfg.inflow.cards[slotId === 'inflow_01' ? 0 : 1];
      return { badge: c.num + ' · ' + c.tag, title: c.title, desc: joinCardDesc(c).replace(/\*\*/g, ''), chips: (c.flowChips || []).join(' → ') };
    }
    return {
      badge: cfg.antiSpam.eyebrow, title: cfg.antiSpam.title,
      desc: (cfg.antiSpam.steps || []).map(st => st.stepNum + ' ' + st.title).join(' / '),
      chips: (cfg.antiSpam.steps || []).map(st => st.timing).join(' · ')
    };
  }

  function buildSlotPrompt(slotId, mode, cfgOverride) {
    const cfg = cfgOverride || state.draft;
    const meta = SLOT_META[slotId] || SLOT_META.hero_main;
    const copy = getSlotSectionCopy(cfg, slotId);
    const paletteLine = '브랜드 컬러 시스템: 딥네이비(#0F172A), 브랜드 블루(#2563EB), 카카오 옐로우(#FEE500), 화이트 에디토리얼 카드(#FFFFFF) 조합.';
    const ratioLine = '화면 비율: 가로 ' + meta.ratio + ' (' + meta.size + ' 권장), 모바일과 PC 모두 선명한 고해상도 컷.';

    if (mode === 'editorial_3d') {
      return [
        '[Gemini Nano Banana 3 · 무문자 3D/에디토리얼 이미지 생성 프롬프트]',
        '- 슬롯 용도: ' + meta.label + ' — ' + meta.roleDesc,
        '- ' + ratioLine,
        '- 반영할 섹션 핵심 메시지: "' + copy.title + '" (' + copy.desc + ')',
        '- 비주얼 연출: ' + meta.objConcept + '.',
        '- ' + paletteLine,
        '- 텍스트 절대 배제 규칙: 이미지 내 텍스트·글자·한글·영문·숫자·워터마크를 단 한 글자도 넣지 말고(텍스트·글자 없음), 오직 매끈한 3D 글래스 오브젝트와 기하학적 흐름·아이콘 실루엣만으로 의미를 전달해 주세요.',
        '- 톤앤매너: 깔끔한 밝은 스튜디오 조명, 부드러운 입체 그림자, 과장된 만화풍 요소 배제.'
      ].join('\n');
    }
    if (mode === 'gif_2cut') {
      return [
        '[Gemini Nano Banana 3 · 움직이는 GIF용 2컷 연속 프롬프트 (' + meta.ratio + ')]',
        '- 슬롯 용도: ' + meta.label + ' ("' + copy.title + '")',
        '- ' + ratioLine, '- ' + paletteLine, '',
        '【1컷 생성 프롬프트 — 먼저 이 프롬프트로 기준 이미지를 생성하세요】',
        '고마워톡 서비스 소개용 ' + meta.ratio + ' 가로형 프리미엄 에디토리얼 UI 연출 이미지. ' + meta.gifCut1 + '. 반영 문맥: "' + copy.title + '" / 흐름: ' + copy.chips + '. 딥네이비(#0F172A)·브랜드 블루(#2563EB)·카카오 옐로우(#FEE500)·화이트 카드 톤. 깨지기 쉬운 작은 본문 글씨는 빼고 핵심 한글 키워드 2~3개("' + meta.uiKeywords.join('", "') + '")만 굵은 고딕으로 선명하게 배치.',
        '',
        '【2컷 편집 지시문 — 1컷 이미지를 Gemini에 첨부하고 아래 문장을 붙여 넣으세요】',
        '첨부한 1컷 이미지의 카메라 구도·배경·조명·디바이스 위치를 100% 그대로 고정한 채 상태 변화만 연출해 주세요: ' + meta.gifCut2 + '. 두 컷을 0.9초 간격 루프 GIF로 묶었을 때 화면 흔들림 없이 자연스럽게 전환되도록 일관성을 유지해 주세요.'
      ].join('\n');
    }
    return [
      '[Gemini Nano Banana 3 · 한국어 UI 쇼케이스 생성 프롬프트]',
      '- 슬롯 용도: ' + meta.label + ' — ' + meta.roleDesc,
      '- ' + ratioLine,
      '- 현재 섹션 제목: "' + copy.title + '"',
      '- 현재 섹션 설명: "' + copy.desc + '"',
      '- 핵심 흐름 포인트: ' + copy.chips,
      '- 구도 및 UI 연출: 최신 베젤리스 스마트폰 목업과 플로팅 화이트 에디토리얼 카드 위로 카카오톡 알림톡·신청폼 흐름이 직관적으로 보이는 SaaS 제품 쇼케이스.',
      '- ' + paletteLine,
      '- 한글 타이포 가독성 규칙: 깨지기 쉬운 작은 본문 글씨나 긴 문장은 절대 넣지 말고, 화면 핵심을 요약하는 짧은 한글 키워드 2~3개("' + meta.uiKeywords.join('", "') + '")만 굵고 또렷한 산세리프 고딕 서체로 선명하게 렌더링해 주세요.'
    ].join('\n');
  }

  function formatSavedTime(iso) {
    if (!iso) return '아직 라이브 미반영 (기본 초안)';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '반영됨: ' + iso;
      const p2 = n => String(n).padStart(2, '0');
      return '마지막 반영: ' + d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
    } catch (e) { return '반영됨: ' + iso; }
  }

  function buildMediaBundleHtml(slotId) {
    const meta = SLOT_META[slotId];
    const slot = getSlotRef(state.draft, slotId) || {};
    const mode = state.promptMode[slotId] || 'ui_showcase';
    const kind = detectSlotMediaKind(slot);
    const badgeMap = {
      gif: { cls: 'is-gif', text: 'GIF 적용됨' }, video: { cls: 'is-video', text: '영상 적용됨' },
      image: { cls: 'is-image', text: '이미지 적용됨' }, empty: { cls: '', text: '기본 와이어프레임' }
    };
    const b = badgeMap[kind] || badgeMap.empty;
    const thumbHtml = slot.imageUrl
      ? (kind === 'video' ? '<video src="' + esc(slot.imageUrl) + '" autoplay loop muted playsinline></video>' : '<img src="' + esc(slot.imageUrl) + '" alt="' + esc(meta.label) + '">')
      : '<div class="hcms-mini-empty">' + hcmsIcon('image', 18) + '<span>' + esc(meta.ratio) + ' 기본 자리</span></div>';

    return '<div class="hcms-media-bundle" data-hcms-media-slot="' + esc(slotId) + '">' +
      '<div class="hcms-media-head">' +
        '<span class="hcms-media-head-title">' + hcmsIcon('sparkles', 14) + '<span>미디어 슬롯 · Gemini Nano Banana 3</span></span>' +
        '<span class="hcms-slot-badge ' + b.cls + '" data-hcms-slot-badge="' + esc(slotId) + '">' + b.text + '</span>' +
      '</div>' +
      '<div class="hcms-prompt-box">' +
        '<div class="hcms-prompt-tabs" role="tablist">' +
          '<button type="button" class="hcms-prompt-tab' + (mode === 'ui_showcase' ? ' is-active' : '') + '" data-hcms-pmode="ui_showcase" data-slot="' + esc(slotId) + '">Nano Banana 3 · 한국어 UI 쇼케이스</button>' +
          '<button type="button" class="hcms-prompt-tab' + (mode === 'editorial_3d' ? ' is-active' : '') + '" data-hcms-pmode="editorial_3d" data-slot="' + esc(slotId) + '">Nano Banana 3 · 무문자 3D/에디토리얼</button>' +
          '<button type="button" class="hcms-prompt-tab' + (mode === 'gif_2cut' ? ' is-active' : '') + '" data-hcms-pmode="gif_2cut" data-slot="' + esc(slotId) + '">움직이는 GIF용 2컷 연속 프롬프트</button>' +
        '</div>' +
        '<textarea class="hcms-prompt-ta" data-hcms-prompt-ta="' + esc(slotId) + '" spellcheck="false">' + esc(buildSlotPrompt(slotId, mode, state.draft)) + '</textarea>' +
        '<div class="hcms-prompt-actions">' +
          '<span class="hcms-prompt-hint">권장 ' + esc(meta.ratio) + ' (' + esc(meta.size) + ') · Gemini 채팅창에 바로 붙여넣기</span>' +
          '<div class="hcms-btn-group">' +
            '<button type="button" class="hcms-btn is-sm" data-hcms-act="refresh-prompt" data-slot="' + esc(slotId) + '">' + hcmsIcon('refresh', 13) + '<span>현재 문구로 프롬프트 새로고침</span></button>' +
            '<button type="button" class="hcms-btn is-sm is-primary" data-hcms-act="copy-prompt" data-slot="' + esc(slotId) + '">' + hcmsIcon('copy', 13) + '<span>프롬프트 복사</span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="hcms-upload-row">' +
        '<div class="hcms-mini-thumb" data-hcms-thumb="' + esc(slotId) + '">' + thumbHtml + '</div>' +
        '<div class="hcms-dropzone" data-hcms-dropzone="' + esc(slotId) + '">' +
          '<div class="hcms-drop-top">' +
            '<div><div class="hcms-drop-desc">정지 이미지·움직이는 GIF 드래그 또는 파일 선택</div>' +
            '<div class="hcms-drop-sub">PNG/JPG/WebP 자동 압축(1,400px) · GIF/MP4/WebM 원본 무손실 업로드(8MB 이하)</div></div>' +
            '<div class="hcms-btn-group">' +
              '<button type="button" class="hcms-btn is-sm" data-hcms-act="pick-file" data-slot="' + esc(slotId) + '">' + hcmsIcon('upload', 13) + '<span>파일 업로드</span></button>' +
              '<button type="button" class="hcms-btn is-sm is-danger" data-hcms-act="clear-slot" data-slot="' + esc(slotId) + '">' + hcmsIcon('trash', 13) + '<span>슬롯 비우기</span></button>' +
            '</div>' +
          '</div>' +
          '<input type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" data-hcms-file-input="' + esc(slotId) + '">' +
          '<div class="hcms-url-row"><input type="text" class="hcms-input" data-hcms-slot-url="' + esc(slotId) + '" value="' + esc(slot.imageUrl || '') + '" placeholder="이미지 또는 움직이는 GIF URL 직접 붙여넣기 (https://...)"></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function buildFieldHtml(path, label, val, opts) {
    const o = opts || {};
    const tag = o.textarea
      ? '<textarea class="hcms-textarea" data-hcms-field="' + esc(path) + '" rows="' + (o.rows || 2) + '" placeholder="' + esc(o.placeholder || '') + '">' + esc(val) + '</textarea>'
      : '<input type="text" class="hcms-input" data-hcms-field="' + esc(path) + '" value="' + esc(val) + '" placeholder="' + esc(o.placeholder || '') + '">';
    return '<div class="hcms-field"><label class="hcms-lbl"><span>' + esc(label) + '</span>' + (o.hint ? ('<small>' + esc(o.hint) + '</small>') : '') + '</label>' + tag + '<div class="hcms-field-err" data-hcms-err="' + esc(path) + '" hidden></div></div>';
  }

  function renderWorkspaceHtml() {
    const d = state.draft, c1 = d.inflow.cards[0], c2 = d.inflow.cards[1];
    const stepsHtml = d.antiSpam.steps.map((st, idx) =>
      '<div class="hcms-step-box"><div class="hcms-step-head"><span class="hcms-step-pill">' + esc(st.stepNum || ('STEP ' + (idx + 1))) + '</span><span>단계 ' + (idx + 1) + ' 문구 설정</span></div>' +
      '<div class="hcms-grid-2">' + buildFieldHtml('antiSpam.steps.' + idx + '.title', '단계 제목', st.title) + buildFieldHtml('antiSpam.steps.' + idx + '.timing', '시점 배지', st.timing) + '</div>' +
      buildFieldHtml('antiSpam.steps.' + idx + '.desc', '단계 설명', st.desc, { textarea: true, rows: 2 }) + '</div>'
    ).join('');

    return '<div class="hcms-toolbar">' +
      '<div class="hcms-toolbar-left">' +
        '<div class="hcms-title-row"><span class="hcms-title"><span class="hcms-title-icon">' + hcmsIcon('home', 16) + '</span><span>고마워톡 홈페이지 작업실</span></span>' +
        '<span class="hcms-meta-pill' + (d.updatedAt ? ' is-live' : '') + '" id="hcms-last-saved-badge">' + esc(formatSavedTime(d.updatedAt)) + '</span>' +
        '<span class="hcms-meta-pill is-warn" id="hcms-forbidden-summary" hidden></span></div>' +
        '<div class="hcms-sub">신청페이지 수정과 동일한 방식으로 홈페이지 5개 섹션 문구·이미지·움직이는 GIF를 실시간 편집하고 라이브 반영합니다.</div>' +
      '</div>' +
      '<div class="hcms-toolbar-actions">' +
        '<button type="button" class="hcms-btn" id="hcms-btn-load">' + hcmsIcon('cloud-down', 14) + '<span>클라우드 불러오기</span></button>' +
        '<button type="button" class="hcms-btn" id="hcms-btn-reset">' + hcmsIcon('rotate-ccw', 14) + '<span>기본값 초기화</span></button>' +
        '<div class="hcms-vp-seg" role="group" aria-label="미리보기 폭">' +
          '<button type="button" class="hcms-vp-btn' + (state.viewport === 'mobile' ? ' is-active' : '') + '" id="hcms-vp-mobile" data-hcms-vp="mobile">' + hcmsIcon('smartphone', 13) + '<span>모바일 375px</span></button>' +
          '<button type="button" class="hcms-vp-btn' + (state.viewport === 'wide' ? ' is-active' : '') + '" id="hcms-vp-wide" data-hcms-vp="wide">' + hcmsIcon('monitor', 13) + '<span>PC 와이드</span></button>' +
        '</div>' +
        '<button type="button" class="hcms-btn is-primary" id="hcms-btn-publish">' + hcmsIcon('upload-cloud', 15) + '<span>홈페이지 라이브 반영</span></button>' +
      '</div>' +
    '</div>' +
    '<div class="hcms-status-bar" id="hcms-status-bar" role="status" aria-live="polite" hidden></div>' +
    '<div class="hcms-split">' +
      '<div class="hcms-editor-pane">' +
        '<article class="hcms-card" data-hcms-card="hero_main">' +
          '<div class="hcms-card-h" data-hcms-focus="hero_main"><div class="hcms-card-h-left"><span class="hcms-card-num">1</span><span class="hcms-card-title">히어로 &amp; 대표 화면</span></div><span class="hcms-ratio-tag">hero_main · 권장 16:10</span></div>' +
          '<div class="hcms-card-b">' +
            buildFieldHtml('hero.eyebrow', '상단 배지 문구', d.hero.eyebrow) +
            '<div class="hcms-grid-2">' + buildFieldHtml('hero.headlineLine1', '메인 헤드라인 1행', d.hero.headlineLine1) + buildFieldHtml('hero.headlineLine2', '메인 헤드라인 2행 (강조)', d.hero.headlineLine2) + '</div>' +
            buildFieldHtml('hero.subcopy', '서브 카피', d.hero.subcopy, { textarea: true, rows: 2 }) +
            '<div class="hcms-grid-3">' + buildFieldHtml('hero.chips.0', '플로우 칩 1', d.hero.chips[0] || '') + buildFieldHtml('hero.chips.1', '플로우 칩 2', d.hero.chips[1] || '') + buildFieldHtml('hero.chips.2', '플로우 칩 3', d.hero.chips[2] || '') + '</div>' +
            buildMediaBundleHtml('hero_main') +
          '</div>' +
        '</article>' +
        '<article class="hcms-card" data-hcms-card="inflow_01">' +
          '<div class="hcms-card-h" data-hcms-focus="inflow_01"><div class="hcms-card-h-left"><span class="hcms-card-num">2</span><span class="hcms-card-title">유입 경로 01 — 수신동의 광고</span></div><span class="hcms-ratio-tag">inflow_01 · 권장 16:9</span></div>' +
          '<div class="hcms-card-b">' +
            '<div class="hcms-grid-2">' + buildFieldHtml('inflow.eyebrow', '유입 섹션 상단 소제목', d.inflow.eyebrow) + buildFieldHtml('inflow.title', '유입 섹션 대제목', d.inflow.title) + '</div>' +
            '<div class="hcms-grid-2">' + buildFieldHtml('inflow.cards.0.num', '카드 번호', c1.num) + buildFieldHtml('inflow.cards.0.tag', '카드 배지', c1.tag) + '</div>' +
            buildFieldHtml('inflow.cards.0.title', '카드 01 제목', c1.title) +
            '<div class="hcms-grid-3">' + buildFieldHtml('inflow.cards.0.flowChips.0', '흐름 칩 1', c1.flowChips[0] || '') + buildFieldHtml('inflow.cards.0.flowChips.1', '흐름 칩 2', c1.flowChips[1] || '') + buildFieldHtml('inflow.cards.0.flowChips.2', '흐름 칩 3', c1.flowChips[2] || '') + '</div>' +
            buildFieldHtml('inflow.cards.0.desc', '카드 01 설명', joinCardDesc(c1), { textarea: true, rows: 2, hint: '**문구**로 감싸면 굵게 강조' }) +
            buildMediaBundleHtml('inflow_01') +
          '</div>' +
        '</article>' +
        '<article class="hcms-card" data-hcms-card="inflow_02">' +
          '<div class="hcms-card-h" data-hcms-focus="inflow_02"><div class="hcms-card-h-left"><span class="hcms-card-num">3</span><span class="hcms-card-title">유입 경로 02 — 링크 DB 적립</span></div><span class="hcms-ratio-tag">inflow_02 · 권장 16:9</span></div>' +
          '<div class="hcms-card-b">' +
            '<div class="hcms-grid-2">' + buildFieldHtml('inflow.cards.1.num', '카드 번호', c2.num) + buildFieldHtml('inflow.cards.1.tag', '카드 배지', c2.tag) + '</div>' +
            buildFieldHtml('inflow.cards.1.title', '카드 02 제목', c2.title) +
            '<div class="hcms-grid-3">' + buildFieldHtml('inflow.cards.1.flowChips.0', '흐름 칩 1', c2.flowChips[0] || '') + buildFieldHtml('inflow.cards.1.flowChips.1', '흐름 칩 2', c2.flowChips[1] || '') + buildFieldHtml('inflow.cards.1.flowChips.2', '흐름 칩 3', c2.flowChips[2] || '') + '</div>' +
            buildFieldHtml('inflow.cards.1.desc', '카드 02 설명', joinCardDesc(c2), { textarea: true, rows: 2, hint: '**문구**로 감싸면 굵게 강조' }) +
            buildMediaBundleHtml('inflow_02') +
          '</div>' +
        '</article>' +
        '<article class="hcms-card" data-hcms-card="antispam_flow">' +
          '<div class="hcms-card-h" data-hcms-focus="antispam_flow"><div class="hcms-card-h-left"><span class="hcms-card-num">4</span><span class="hcms-card-title">스팸 방지 3스텝</span></div><span class="hcms-ratio-tag">antispam_flow · 권장 16:10</span></div>' +
          '<div class="hcms-card-b">' +
            '<div class="hcms-grid-2">' + buildFieldHtml('antiSpam.eyebrow', '서브 설명 배지', d.antiSpam.eyebrow) + buildFieldHtml('antiSpam.title', '섹션 제목', d.antiSpam.title) + '</div>' +
            stepsHtml + buildMediaBundleHtml('antispam_flow') +
          '</div>' +
        '</article>' +
        '<article class="hcms-card" data-hcms-card="cta">' +
          '<div class="hcms-card-h" data-hcms-focus="cta"><div class="hcms-card-h-left"><span class="hcms-card-num">5</span><span class="hcms-card-title">컨시어지 배너 &amp; 하단 고정 CTA</span></div><span class="hcms-ratio-tag">concierge · cta</span></div>' +
          '<div class="hcms-card-b">' +
            buildFieldHtml('concierge.badge', '안심 배지 문구', d.concierge.badge) +
            buildFieldHtml('concierge.title', '안심 안내 제목', d.concierge.title) +
            buildFieldHtml('concierge.desc', '안심 안내 설명', d.concierge.desc, { textarea: true, rows: 2 }) +
            '<div class="hcms-grid-2">' + buildFieldHtml('ctaDock.primaryLabel', '하단 고정 CTA 버튼 문구', d.ctaDock.primaryLabel) + buildFieldHtml('ctaDock.secondaryLabel', '하단 버튼 보조 문구', d.ctaDock.secondaryLabel) + '</div>' +
            buildFieldHtml('ctaDock.guestMicro', '하단 버튼 상단 안내 문구', d.ctaDock.guestMicro) +
          '</div>' +
        '</article>' +
        '<div class="hcms-future-card" id="hcms-future-slots-card">' +
          '<div class="hcms-future-left">' + hcmsIcon('layers', 15) + '<span>차기 확장 슬롯 예약됨: 상단 삼선메뉴(navMenu) · 파트너센터(partnerCenter)</span></div>' +
          '<span class="hcms-future-meta" id="hcms-future-slots-meta">스키마 ' + esc(d.schemaVersion) + ' 무손실 보존</span>' +
        '</div>' +
      '</div>' +
      '<aside class="hcms-preview-pane">' +
        '<div class="hcms-preview-card">' +
          '<div class="hcms-preview-head"><span class="hcms-preview-head-title"><span class="hcms-preview-live-dot"></span><span>실시간 홈페이지 미리보기 (?embed=home_preview)</span></span><span class="hcms-future-meta" style="color:#93C5FD" id="hcms-preview-size-label">' + (state.viewport === 'wide' ? 'PC 와이드' : '모바일 375px') + '</span></div>' +
          '<div class="hcms-preview-stage"><div class="hcms-preview-shell' + (state.viewport === 'wide' ? ' is-wide' : '') + '" id="hcms-preview-shell">' +
            '<iframe class="hcms-preview-iframe" id="hcms-preview-iframe" title="고마워톡 홈페이지 실시간 미리보기" src="InterviewBot.html?embed=home_preview"></iframe>' +
          '</div></div>' +
        '</div>' +
      '</aside>' +
    '</div>';
  }

  function setStatus(message, type) {
    const bar = document.getElementById('hcms-status-bar');
    if (!bar) return;
    if (!message) { bar.hidden = true; bar.textContent = ''; return; }
    bar.className = 'hcms-status-bar' + (type === 'ok' ? ' is-ok' : (type === 'error' ? ' is-error' : ''));
    bar.textContent = String(message);
    bar.hidden = false;
  }

  function applyFieldToDraft(path, value) {
    const d = state.draft;
    if (path === 'inflow.cards.0.desc' || path === 'inflow.cards.1.desc') {
      const idx = path.indexOf('.0.') !== -1 ? 0 : 1;
      const parts = splitCardDesc(value);
      d.inflow.cards[idx].descPrefix = parts.descPrefix;
      d.inflow.cards[idx].descStrong = parts.descStrong;
      d.inflow.cards[idx].descSuffix = parts.descSuffix;
      return;
    }
    if (path.indexOf('antiSpam.steps.') === 0 && path.slice(-6) === '.title') {
      const idx = Number(path.split('.')[2]);
      if (d.antiSpam.steps[idx]) {
        d.antiSpam.steps[idx].title = value;
        d.antiSpam.steps[idx].titleSegments = null;
        d.antiSpam.steps[idx].titleSuffix = '';
      }
      return;
    }
    const segs = path.split('.');
    let cur = d;
    for (let i = 0; i < segs.length - 1; i++) {
      const key = /^\d+$/.test(segs[i]) ? Number(segs[i]) : segs[i];
      if (cur[key] == null) return;
      cur = cur[key];
    }
    const last = /^\d+$/.test(segs[segs.length - 1]) ? Number(segs[segs.length - 1]) : segs[segs.length - 1];
    cur[last] = value;
  }

  function refreshAutoPromptsForSlot(slotId, force) {
    if (!SLOT_META[slotId] || (!force && state.promptDirty[slotId])) return;
    const root = document.getElementById('lb-home-cms-workspace');
    const ta = root && root.querySelector('[data-hcms-prompt-ta="' + slotId + '"]');
    if (!ta) return;
    ta.value = buildSlotPrompt(slotId, state.promptMode[slotId] || 'ui_showcase', state.draft);
    if (force) state.promptDirty[slotId] = false;
  }

  function mapFieldPathToSlot(path) {
    if (path.indexOf('hero.') === 0) return 'hero_main';
    if (path.indexOf('inflow.cards.0.') === 0 || path === 'inflow.eyebrow' || path === 'inflow.title') return 'inflow_01';
    if (path.indexOf('inflow.cards.1.') === 0) return 'inflow_02';
    if (path.indexOf('antiSpam.') === 0) return 'antispam_flow';
    if (path.indexOf('concierge.') === 0) return 'concierge';
    if (path.indexOf('ctaDock.') === 0) return 'cta';
    return '';
  }

  function validateAllFields() {
    const root = document.getElementById('lb-home-cms-workspace');
    state.forbiddenMap = {};
    if (!root) return [];
    const allHits = [];
    root.querySelectorAll('[data-hcms-field]').forEach(el => {
      const path = el.getAttribute('data-hcms-field') || '';
      const hits = findForbiddenHits(el.value);
      const errEl = root.querySelector('[data-hcms-err="' + path + '"]');
      if (hits.length) {
        state.forbiddenMap[path] = hits;
        hits.forEach(h => { if (allHits.indexOf(h) === -1) allHits.push(h); });
        el.classList.add('is-forbidden-error');
        if (errEl) {
          errEl.innerHTML = hcmsIcon('alert', 13) + '<span>고객 대면 금지어 감지 (' + esc(hits.join(', ')) + '): \'파트너님\' 등으로 교정해 주세요.</span>';
          errEl.hidden = false;
        }
      } else {
        el.classList.remove('is-forbidden-error');
        if (errEl) { errEl.textContent = ''; errEl.hidden = true; }
      }
    });
    const summaryEl = document.getElementById('hcms-forbidden-summary');
    const pubBtn = document.getElementById('hcms-btn-publish');
    if (summaryEl) {
      if (allHits.length) { summaryEl.innerHTML = hcmsIcon('alert', 12) + '<span>금지어 ' + allHits.length + '건 감지 — 교정 후 반영 가능</span>'; summaryEl.hidden = false; }
      else summaryEl.hidden = true;
    }
    if (pubBtn) {
      pubBtn.disabled = allHits.length > 0 || state.isPublishing;
      pubBtn.title = allHits.length > 0 ? '고객 대면 금지어(' + allHits.join(', ') + ')를 교정한 뒤 라이브 반영할 수 있습니다.' : '현재 홈페이지 설정을 클라우드 라이브에 즉시 반영합니다.';
    }
    return allHits;
  }

  function syncPreview() {
    const iframe = document.getElementById('hcms-preview-iframe');
    if (!iframe || !iframe.contentWindow) return false;
    try { iframe.contentWindow.postMessage({ type: 'GMT_HOME_CMS_PREVIEW_UPDATE', config: deepClone(state.draft) }, '*'); return true; } catch (e) { return false; }
  }

  function focusPreviewSlot(slotKey) {
    const key = String(slotKey || '').trim();
    if (!key || key === state.lastFocusedSlot) return;
    state.lastFocusedSlot = key;
    const iframe = document.getElementById('hcms-preview-iframe');
    if (!iframe || !iframe.contentWindow) return;
    try { iframe.contentWindow.postMessage({ type: 'GMT_HOME_CMS_FOCUS_SLOT', slotKey: key }, '*'); } catch (e) {}
  }

  function updateSlotMediaDom(slotId) {
    const root = document.getElementById('lb-home-cms-workspace');
    const slot = getSlotRef(state.draft, slotId);
    const meta = SLOT_META[slotId];
    if (!root || !slot || !meta) return;
    const kind = detectSlotMediaKind(slot);
    const badgeEl = root.querySelector('[data-hcms-slot-badge="' + slotId + '"]');
    if (badgeEl) {
      badgeEl.className = 'hcms-slot-badge' + (kind === 'gif' ? ' is-gif' : (kind === 'video' ? ' is-video' : (kind === 'image' ? ' is-image' : '')));
      badgeEl.textContent = kind === 'gif' ? 'GIF 적용됨' : (kind === 'video' ? '영상 적용됨' : (kind === 'image' ? '이미지 적용됨' : '기본 와이어프레임'));
    }
    const thumbEl = root.querySelector('[data-hcms-thumb="' + slotId + '"]');
    if (thumbEl) {
      thumbEl.innerHTML = slot.imageUrl
        ? (kind === 'video' ? '<video src="' + esc(slot.imageUrl) + '" autoplay loop muted playsinline></video>' : '<img src="' + esc(slot.imageUrl) + '" alt="' + esc(meta.label) + '">')
        : '<div class="hcms-mini-empty">' + hcmsIcon('image', 18) + '<span>' + esc(meta.ratio) + ' 기본 자리</span></div>';
    }
    const urlInput = root.querySelector('[data-hcms-slot-url="' + slotId + '"]');
    if (urlInput && urlInput !== document.activeElement) urlInput.value = slot.imageUrl || '';
  }

  function applySlotMediaDataUrl(slotId, url, opts) {
    const slot = getSlotRef(state.draft, slotId);
    if (!slot) return false;
    const o = opts || {}, safeMain = sanitizeUrl(url);
    slot.imageUrl = safeMain;
    slot.fallbackUrl = sanitizeUrl(o.fallbackUrl || '');
    slot.mediaType = (o.mediaType === 'video' || /\.(mp4|webm)(\?|#|$)/i.test(safeMain) || /^data:video\//i.test(safeMain)) ? 'video' : 'image';
    updateSlotMediaDom(slotId);
    syncPreview();
    return true;
  }

  function clearSlotMedia(slotId) {
    const slot = getSlotRef(state.draft, slotId);
    if (!slot) return false;
    slot.imageUrl = ''; slot.fallbackUrl = ''; slot.mediaType = 'image';
    updateSlotMediaDom(slotId);
    syncPreview();
    setStatus(SLOT_META[slotId].label + ' 슬롯을 기본 와이어프레임으로 복원했습니다.', 'info');
    return true;
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('파일 읽기에 실패했습니다.'));
      reader.readAsDataURL(file);
    });
  }

  function compressStaticImage(file, maxDim) {
    return readFileAsDataUrl(file).then(dataUrl => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width || 1200, h = img.naturalHeight || img.height || 750;
        const scale = Math.min(1, (Number(maxDim) || 1400) / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const outMime = file.type === 'image/png' ? 'image/png' : (file.type === 'image/webp' ? 'image/webp' : 'image/jpeg');
        resolve({ dataUrl: outMime === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL(outMime, 0.86), mimeType: outMime });
      };
      img.onerror = () => reject(new Error('이미지를 디코딩하지 못했습니다.'));
      img.src = dataUrl;
    }));
  }

  async function uploadMediaToCloud(slotId, mimeType, base64DataUrl) {
    const proxyUrl = getCockpitProxyUrl();
    if (!proxyUrl) return { ok: false, skipped: true, reason: 'NO_PROXY_URL' };
    const reqBody = Object.assign({ action: 'upload_home_landing_media', slotKey: slotId, mimeType, dataUrl: base64DataUrl }, buildCockpitAuthFields());
    const res = await fetch(proxyUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(reqBody) });
    return (await res.json()) || { ok: false, error: '응답을 해석할 수 없습니다.' };
  }

  async function handleSlotFileUpload(slotId, file) {
    if (!file || !SLOT_META[slotId]) return;
    const mime = String(file.type || '').toLowerCase();
    if (ALLOWED_UPLOAD_MIMES.indexOf(mime) === -1) { setStatus('지원하지 않는 파일 형식입니다. PNG, JPG, WebP, GIF, MP4, WebM만 업로드할 수 있습니다.', 'error'); return; }
    if (file.size > MAX_MEDIA_BYTES) { setStatus('파일 용량이 8MB를 초과합니다 (' + (file.size / (1024 * 1024)).toFixed(1) + 'MB). 8MB 이하 파일로 올려 주세요.', 'error'); return; }

    state.uploadingSlots[slotId] = true;
    const isAnimatedOrVideo = (mime === 'image/gif' || mime === 'video/mp4' || mime === 'video/webm');
    setStatus(SLOT_META[slotId].label + (isAnimatedOrVideo ? ' 원본 무손실 처리 및 업로드 중...' : ' 1,400px 최적화 압축 및 업로드 중...'), 'info');
    try {
      let preparedUrl = '', preparedMime = mime;
      if (isAnimatedOrVideo) {
        preparedUrl = await readFileAsDataUrl(file);
        applySlotMediaDataUrl(slotId, mime.indexOf('video/') === 0 ? URL.createObjectURL(file) : preparedUrl, { mediaType: mime.indexOf('video/') === 0 ? 'video' : 'image' });
      } else {
        const comp = await compressStaticImage(file, 1400);
        preparedUrl = comp.dataUrl; preparedMime = comp.mimeType;
        applySlotMediaDataUrl(slotId, preparedUrl, { mediaType: 'image' });
      }
      const upRes = await uploadMediaToCloud(slotId, preparedMime, preparedUrl);
      if (upRes && upRes.ok && upRes.imageUrl) {
        applySlotMediaDataUrl(slotId, upRes.imageUrl, { fallbackUrl: upRes.fallbackUrl || '', mediaType: upRes.mediaType || (mime.indexOf('video/') === 0 ? 'video' : 'image') });
        setStatus(SLOT_META[slotId].label + ' 클라우드 업로드 완료! [홈페이지 라이브 반영]을 누르면 실서비스에 적용됩니다.', 'ok');
      } else if (upRes && upRes.skipped) {
        setStatus(SLOT_META[slotId].label + ' 로컬 미리보기 반영 완료 (Backend_Proxy URL 설정 시 드라이브 자동 업로드).', 'info');
      } else {
        setStatus('드라이브 업로드 실패 (' + ((upRes && upRes.error) || '연결 확인 필요') + '). 로컬 미리보기는 유지됩니다.', 'error');
      }
    } catch (err) {
      setStatus('미디어 처리 중 오류: ' + (err && err.message ? err.message : String(err)), 'error');
    } finally {
      state.uploadingSlots[slotId] = false;
    }
  }

  function buildPublishPayload() {
    const out = deepClone(state.draft);
    out.schemaVersion = out.schemaVersion || 'gmt-home-cms-v1';
    if (!out.navMenu || typeof out.navMenu !== 'object') out.navMenu = { enabled: false, items: [] };
    if (!Array.isArray(out.navMenu.items)) out.navMenu.items = [];
    if (!out.partnerCenter || typeof out.partnerCenter !== 'object') out.partnerCenter = { enabled: false, label: '파트너센터', url: '' };
    return out;
  }

  async function loadFromCloud(opts) {
    const o = opts || {}, proxyUrl = getCockpitProxyUrl();
    if (!proxyUrl) { if (!o.silent) setStatus('Backend_Proxy.gs URL이 없어 내장 기본 초안을 불러왔습니다.', 'info'); return { ok: false, error: 'NO_PROXY_URL' }; }
    state.isLoadingCloud = true;
    if (!o.silent) setStatus('클라우드에서 최신 홈페이지 설정을 불러오는 중...', 'info');
    try {
      const res = await fetch(proxyUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'get_home_landing_config' }) });
      const data = await res.json();
      if (data && data.ok && data.config && typeof data.config === 'object') {
        state.draft = mergeConfig(data.config);
        if (data.updatedAt) state.draft.updatedAt = String(data.updatedAt);
        state.promptDirty = {}; state.cloudLoadedOnce = true;
        renderIntoMount(); syncPreview();
        if (!o.silent) setStatus('클라우드 최신 홈페이지 설정을 불러왔습니다.', 'ok');
        return { ok: true, loaded: true, config: deepClone(state.draft) };
      }
      if (!o.silent) setStatus('클라우드에 저장된 설정이 아직 없어 기본 초안을 불러왔습니다.', 'info');
      return { ok: true, loaded: false, config: deepClone(state.draft) };
    } catch (err) {
      if (!o.silent) setStatus('클라우드 불러오기 실패: ' + (err && err.message ? err.message : String(err)), 'error');
      return { ok: false, error: err && err.message ? err.message : String(err) };
    } finally { state.isLoadingCloud = false; }
  }

  async function publishToCloud() {
    const hits = validateAllFields();
    if (hits.length) {
      setStatus('고객 대면 금지어(' + hits.join(', ') + ')를 모두 교정한 뒤 라이브 반영해 주세요.', 'error');
      return { ok: false, blocked: true, code: 'FORBIDDEN_WORDS', hits };
    }
    const proxyUrl = getCockpitProxyUrl();
    if (!proxyUrl) { setStatus('Backend_Proxy.gs 웹앱 URL이 설정되지 않았습니다. 5대 탭 작업실 좌측의 URL을 먼저 입력해 주세요.', 'error'); return { ok: false, error: 'NO_PROXY_URL' }; }
    if (state.isPublishing) return { ok: false, error: 'ALREADY_PUBLISHING' };

    state.isPublishing = true;
    const pubBtn = document.getElementById('hcms-btn-publish');
    if (pubBtn) pubBtn.disabled = true;
    setStatus('홈페이지 설정을 라이브 클라우드에 반영하는 중...', 'info');
    try {
      const payload = buildPublishPayload();
      const reqBody = Object.assign({ action: 'save_home_landing_config', config: payload }, buildCockpitAuthFields());
      const res = await fetch(proxyUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(reqBody) });
      const data = await res.json();
      if (!data || !data.ok) throw new Error((data && data.error) || '라이브 저장에 실패했습니다.');
      state.draft.updatedAt = String(data.updatedAt || new Date().toISOString());
      try { localStorage.setItem(HOME_CACHE_KEY, JSON.stringify(state.draft)); } catch (e) {}
      const badge = document.getElementById('hcms-last-saved-badge');
      if (badge) { badge.textContent = formatSavedTime(state.draft.updatedAt); badge.classList.add('is-live'); }
      setStatus('홈페이지 라이브 반영이 완료되었습니다! 방문자에게 즉시 노출됩니다.', 'ok');
      return Object.assign({ ok: true, payload }, data);
    } catch (err) {
      setStatus('라이브 반영 실패: ' + (err && err.message ? err.message : String(err)), 'error');
      return { ok: false, error: err && err.message ? err.message : String(err) };
    } finally { state.isPublishing = false; validateAllFields(); }
  }

  function resetToDefault(opts) {
    const o = opts || {};
    if (!o.skipConfirm && typeof window.confirm === 'function' && !window.confirm('모든 홈페이지 문구와 미디어 슬롯을 기본 초안으로 되돌릴까요?')) return false;
    const prevNav = deepClone(state.draft.navMenu || DEFAULT_HOME_CONFIG.navMenu);
    const prevPc = deepClone(state.draft.partnerCenter || DEFAULT_HOME_CONFIG.partnerCenter);
    state.draft = deepClone(DEFAULT_HOME_CONFIG);
    state.draft.navMenu = prevNav; state.draft.partnerCenter = prevPc; state.promptDirty = {};
    renderIntoMount(); syncPreview();
    setStatus('기본 초안으로 복원했습니다. [홈페이지 라이브 반영]을 눌러야 실서비스에 적용됩니다.', 'info');
    return true;
  }

  function setPreviewViewport(vp) {
    state.viewport = vp === 'wide' ? 'wide' : 'mobile';
    const shell = document.getElementById('hcms-preview-shell');
    const lbl = document.getElementById('hcms-preview-size-label');
    const mBtn = document.getElementById('hcms-vp-mobile'), wBtn = document.getElementById('hcms-vp-wide');
    if (shell) shell.classList.toggle('is-wide', state.viewport === 'wide');
    if (lbl) lbl.textContent = state.viewport === 'wide' ? 'PC 와이드' : '모바일 375px';
    if (mBtn) mBtn.classList.toggle('is-active', state.viewport === 'mobile');
    if (wBtn) wBtn.classList.toggle('is-active', state.viewport === 'wide');
  }

  function copyPromptText(text, btnEl) {
    const done = () => {
      if (!btnEl) return;
      const orig = btnEl.innerHTML;
      btnEl.classList.add('is-copied');
      btnEl.innerHTML = hcmsIcon('check', 13) + '<span>복사 완료</span>';
      setTimeout(() => { btnEl.classList.remove('is-copied'); btnEl.innerHTML = orig; }, 1500);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, cb) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
      if (cb) cb();
    } catch (e) {}
  }

  function bindWorkspaceEvents(root) {
    if (!root || root.getAttribute('data-hcms-bound') === '1') return;
    root.setAttribute('data-hcms-bound', '1');

    root.addEventListener('input', ev => {
      const target = ev.target;
      if (!target) return;
      const fieldPath = target.getAttribute('data-hcms-field');
      if (fieldPath) {
        applyFieldToDraft(fieldPath, target.value);
        validateAllFields();
        const linkedSlot = mapFieldPathToSlot(fieldPath);
        if (linkedSlot && SLOT_META[linkedSlot]) refreshAutoPromptsForSlot(linkedSlot, false);
        if (linkedSlot) focusPreviewSlot(linkedSlot);
        syncPreview();
        return;
      }
      const pSlot = target.getAttribute('data-hcms-prompt-ta');
      if (pSlot) { state.promptDirty[pSlot] = true; return; }
      const urlSlot = target.getAttribute('data-hcms-slot-url');
      if (urlSlot) {
        const raw = target.value.trim();
        if (!raw) applySlotMediaDataUrl(urlSlot, '');
        else { const safe = sanitizeUrl(raw); if (safe) applySlotMediaDataUrl(urlSlot, safe); }
      }
    });

    root.addEventListener('focusin', ev => {
      const target = ev.target;
      if (!target) return;
      const fieldPath = target.getAttribute('data-hcms-field');
      if (fieldPath) { focusPreviewSlot(mapFieldPathToSlot(fieldPath)); return; }
      const card = target.closest && target.closest('[data-hcms-card]');
      if (card) focusPreviewSlot(card.getAttribute('data-hcms-card'));
    });

    root.addEventListener('click', ev => {
      const el = ev.target && ev.target.closest ? ev.target.closest('button, [data-hcms-focus]') : null;
      if (!el) return;
      if (el.id === 'hcms-btn-load') return loadFromCloud();
      if (el.id === 'hcms-btn-reset') return resetToDefault();
      if (el.id === 'hcms-btn-publish') return publishToCloud();
      const vp = el.getAttribute('data-hcms-vp');
      if (vp) return setPreviewViewport(vp);

      const pmode = el.getAttribute('data-hcms-pmode');
      if (pmode) {
        const slotId = el.getAttribute('data-slot');
        if (!slotId || !SLOT_META[slotId]) return;
        state.promptMode[slotId] = pmode; state.promptDirty[slotId] = false;
        const bundle = root.querySelector('[data-hcms-media-slot="' + slotId + '"]');
        if (bundle) bundle.querySelectorAll('[data-hcms-pmode]').forEach(b => b.classList.toggle('is-active', b.getAttribute('data-hcms-pmode') === pmode));
        refreshAutoPromptsForSlot(slotId, true);
        return;
      }

      const act = el.getAttribute('data-hcms-act'), slotId = el.getAttribute('data-slot');
      if (act === 'copy-prompt' && slotId) { const ta = root.querySelector('[data-hcms-prompt-ta="' + slotId + '"]'); if (ta) copyPromptText(ta.value, el); return; }
      if (act === 'refresh-prompt' && slotId) { refreshAutoPromptsForSlot(slotId, true); setStatus(SLOT_META[slotId].label + ' 프롬프트를 최신 섹션 문구로 새로고침했습니다.', 'info'); return; }
      if (act === 'pick-file' && slotId) { const fi = root.querySelector('[data-hcms-file-input="' + slotId + '"]'); if (fi) { fi.value = ''; fi.click(); } return; }
      if (act === 'clear-slot' && slotId) { clearSlotMedia(slotId); return; }
      const focusKey = el.getAttribute('data-hcms-focus');
      if (focusKey) { state.lastFocusedSlot = ''; focusPreviewSlot(focusKey); }
    });

    root.addEventListener('change', ev => {
      const target = ev.target;
      const slotId = target && target.getAttribute('data-hcms-file-input');
      if (slotId && target.files && target.files[0]) handleSlotFileUpload(slotId, target.files[0]);
    });
    root.addEventListener('dragover', ev => {
      const dz = ev.target && ev.target.closest ? ev.target.closest('[data-hcms-dropzone]') : null;
      if (dz) { ev.preventDefault(); dz.classList.add('is-dragover'); }
    });
    root.addEventListener('dragleave', ev => {
      const dz = ev.target && ev.target.closest ? ev.target.closest('[data-hcms-dropzone]') : null;
      if (dz) dz.classList.remove('is-dragover');
    });
    root.addEventListener('drop', ev => {
      const dz = ev.target && ev.target.closest ? ev.target.closest('[data-hcms-dropzone]') : null;
      if (!dz) return;
      ev.preventDefault(); dz.classList.remove('is-dragover');
      const slotId = dz.getAttribute('data-hcms-dropzone'), f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (slotId && f) handleSlotFileUpload(slotId, f);
    });
  }

  function renderIntoMount() {
    const root = document.getElementById('lb-home-cms-workspace');
    if (!root) return false;
    root.innerHTML = renderWorkspaceHtml();
    bindWorkspaceEvents(root);
    validateAllFields();
    const iframe = document.getElementById('hcms-preview-iframe');
    if (iframe) iframe.addEventListener('load', () => { state.previewReady = true; setTimeout(syncPreview, 80); });
    state.mounted = true;
    return true;
  }

  function loadInitialCachedDraft() {
    try {
      const raw = localStorage.getItem(HOME_CACHE_KEY);
      if (raw) { const parsed = JSON.parse(raw); if (parsed && typeof parsed === 'object') { state.draft = mergeConfig(parsed); return; } }
    } catch (e) {}
    state.draft = deepClone(DEFAULT_HOME_CONFIG);
  }

  function activate() {
    state.active = true;
    if (!state.mounted) { loadInitialCachedDraft(); renderIntoMount(); }
    setTimeout(syncPreview, 120);
    if (!state.cloudLoadedOnce) {
      const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
      if (!isLocal && getCockpitProxyUrl()) loadFromCloud({ silent: true });
    }
  }
  function deactivate() { state.active = false; }
  function setDraft(partialCfg) {
    state.draft = mergeConfig(partialCfg); state.promptDirty = {};
    if (state.mounted) renderIntoMount();
    syncPreview();
    return deepClone(state.draft);
  }

  window.addEventListener('message', ev => {
    const msg = ev && ev.data;
    if (msg && typeof msg === 'object' && msg.type === 'GMT_HOME_CMS_PREVIEW_READY') { state.previewReady = true; syncPreview(); }
  });

  function bootHomeCms() {
    try {
      const qs = new URLSearchParams(location.search || '');
      if (String(qs.get('embed') || '').trim().toLowerCase() === 'partner_preview') return;
      if (String(qs.get('workspace') || '').trim().toLowerCase() === 'home' || location.hash === '#home-cms') {
        if (window.LB && typeof window.LB.switchMenu === 'function') window.LB.switchMenu('home-cms');
      }
    } catch (e) {}
  }

  window.LBHomeCms = {
    DEFAULT_HOME_CONFIG: deepClone(DEFAULT_HOME_CONFIG), SLOT_META: deepClone(SLOT_META),
    mount: renderIntoMount, activate, deactivate, getDraft: () => deepClone(state.draft), setDraft,
    buildPublishPayload, buildSlotPrompt, findForbiddenHits, validateAllFields,
    applySlotMediaDataUrl, clearSlotMedia, loadFromCloud, publishToCloud, resetToDefault,
    setPreviewViewport, syncPreview, focusPreviewSlot
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootHomeCms);
  else bootHomeCms();
})();
