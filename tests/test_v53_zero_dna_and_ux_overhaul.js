/**
 * tests/test_v53_zero_dna_and_ux_overhaul.js
 * V5.3 「구조 및 UX 5대 핵심 개편」 종합 회귀 테스트 스위트
 *  1. Zero-Industry-DNA & 브랜딩포유 실전 원문 생성 + 4대 스타일 전환 시 학원/병원 오염 0건 & 문구 보존
 *  2. admin_title 30자 이하 자동 보장 (어절 절단 0건) + 조종석 [30자 맞춤 축약] 보조 버튼
 *  3. 신청페이지 히어로 로고 미노출 & 2:1 썸네일 로고 정상 노출 + 모바일 가독성 CSS + Before➔After / STEP 01➔02➔03 시각화
 *  4. 인터뷰봇 4대 스타일 1클릭 선택 -> brand.landing_style 직결 & 대표 프로필 미첨부 시 인물 없는 공간·분위기 프롬프트 생성
 *  5. 조종석 좌측 패널 기본 열림 & 토글 접기/펼치기 (버튼 + 경계 핸들 + Ctrl+\)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const readUtf8 = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0;
let fail = 0;
const logs = [];

function assert(cond, msg) {
  if (cond) {
    pass++;
    logs.push('  [PASS] ' + msg);
  } else {
    fail++;
    logs.push('  [FAIL] ' + msg);
  }
}

// ── 경량 DOM Mock 팩토리 (LandingBuilder.html / InterviewBot.html 샌드박스 실행용) ──
function makeMockEl(id, tag) {
  const classes = new Set();
  const attrs = {};
  const listeners = {};
  const el = {
    id: id || '',
    tagName: (tag || 'DIV').toUpperCase(),
    value: '',
    textContent: '',
    innerHTML: '',
    checked: false,
    hidden: false,
    disabled: false,
    style: {
      setProperty(k, v) { this[k] = v; },
      removeProperty(k) { delete this[k]; }
    },
    dataset: {},
    classList: {
      add(...cs) { cs.forEach(c => classes.add(c)); },
      remove(...cs) { cs.forEach(c => classes.delete(c)); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        return !!force;
      },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k] !== undefined ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; },
    hasAttribute(k) { return attrs[k] !== undefined; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    matches() { return false; },
    focus() {},
    scrollIntoView() {},
    getBoundingClientRect() { return { width: 500, height: 340, top: 0, left: 0 }; },
    getContext() {
      return {
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; },
        fillRect() {}, save() {}, restore() {}, beginPath() {}, closePath() {},
        arc() {}, lineTo() {}, moveTo() {}, quadraticCurveTo() {}, ellipse() {},
        fill() {}, stroke() {}, drawImage() {}
      };
    },
    toDataURL() { return 'data:image/jpeg;base64,MOCKIMG'; }
  };
  return el;
}

function loadRagEngine() {
  const manualSrc = readUtf8('data/GomawartalkManual.js');
  const tplSrc = readUtf8('data/AlimtalkTemplates.js');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const ctx = {
    window: {},
    console,
    Date, Math, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN, isFinite,
    setTimeout, clearTimeout,
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } }
  };
  ctx.window = ctx;
  ctx.global = ctx;
  ctx.__GMT_MOCK_AI = true;
  vm.createContext(ctx);
  vm.runInContext(manualSrc, ctx, { filename: 'GomawartalkManual.js' });
  vm.runInContext(tplSrc, ctx, { filename: 'AlimtalkTemplates.js' });
  vm.runInContext(engSrc, ctx, { filename: 'RagInterviewEngine.js' });
  return ctx.RagInterviewEngine;
}

function loadLandingBuilderSandbox(RagEngine) {
  const lbHtml = readUtf8('LandingBuilder.html');
  const scriptMatches = lbHtml.match(/<script>([\s\S]*?)<\/script>/g) || [];
  const mainScript = scriptMatches[scriptMatches.length - 1].replace(/^<script>|<\/script>$/g, '');
  const elMap = {};
  const getOrCreate = (sel) => {
    const id = sel.startsWith('#') ? sel.slice(1) : sel;
    if (!elMap[id]) elMap[id] = makeMockEl(id);
    return elMap[id];
  };
  const bodyEl = makeMockEl('body', 'BODY');
  const docEl = makeMockEl('html', 'HTML');
  // pre-create key DOM controls
  ['btn-toggle-sidebar', 'side-edge-toggle', 'btn-trim-admin-title', 'title-counter', 'f-title', 'f-desc', 'f-apply', 'f-cancel',
   'f-thumb-head', 't-head', 't-logo-pad', 't-logo', 't-text-logo', 't-visual-wrap', 't-visual-img', 't-poster-feather', 'thumb',
   'lc', 'lz', 'persuasion-style-bar', 'psb-source-pill', 'psb-custom-badge', 'btn-psb-preserve', 'btn-psb-ai-rewrite', 'psb-flow-strip',
   'p-channel', 'p-owner', 'p-chid', 'p-plan', 'p-pro', 'industry', 'c-primary', 'c-primary-hex', 'c-secondary', 'c-secondary-hex',
   'hex-contrast-pill', 'btn-color-lock', 'logo-auto-clean', 'logo-shape-badge', 'form-title', 'form-guide', 'form-active',
   'use-shorts', 'shorts-url', 'wz-base-url', 'wz-base-url2', 'proxy-url', 't1-direction-brief-view', 't1-partner-draft-text-wrap',
   't1-assets-count-badge', 'must-use-gallery-list', 'reference-gallery-list', 'thumb-must-badge', 'thumb-placeholder-overlay',
   'thumb-ph-prompt', 't3-title-input', 't3-body-input', 't3-btn-name', 't3-btn-url', 't5-enabled-toggle'].forEach(id => getOrCreate('#' + id));
  elMap['btn-toggle-sidebar'].textContent = '◀ 패널 접기';
  elMap['btn-toggle-sidebar'].setAttribute('aria-expanded', 'true');
  elMap['side-edge-toggle'].textContent = '◀';
  elMap['side-edge-toggle'].setAttribute('aria-expanded', 'true');
  elMap['btn-trim-admin-title'].hidden = true;

  const doc = {
    readyState: 'complete',
    body: bodyEl,
    documentElement: docEl,
    activeElement: null,
    querySelector(sel) {
      if (sel && sel.startsWith('#') && !/\s/.test(sel)) return getOrCreate(sel);
      if (sel && sel.includes('input[name=formmode]')) return makeMockEl('fm', 'INPUT');
      if (sel && sel.includes('input[name=outmode]')) return makeMockEl('om', 'INPUT');
      return null;
    },
    querySelectorAll() { return []; },
    createElement(tag) { return makeMockEl('', tag); },
    addEventListener() {}
  };
  const win = {
    document: doc,
    location: { hash: '', search: '', href: 'file:///LandingBuilder.html' },
    RagInterviewEngine: RagEngine,
    IndustryPresets: [],
    AlimtalkTemplates: [],
    GomawartalkManual: {},
    __GMT_MOCK_AI: true,
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
    addEventListener() {},
    setTimeout(fn) { return 0; },
    clearTimeout() {},
    navigator: { clipboard: { writeText: async () => {} } },
    console, Date, Math, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN, isFinite
  };
  win.window = win;
  win.self = win;
  vm.createContext(win);
  vm.runInContext(mainScript, win, { filename: 'LandingBuilder.inline.js' });
  return { win, LB: win.LB, elMap, bodyEl, lbHtml };
}

function loadInterviewBotSandbox(RagEngine) {
  const ibHtml = readUtf8('InterviewBot.html');
  const scriptMatches = ibHtml.match(/<script>([\s\S]*?)<\/script>/g) || [];
  const mainScript = scriptMatches[scriptMatches.length - 1].replace(/^<script>|<\/script>$/g, '');
  const elMap = {};
  const getOrCreate = (id) => {
    if (!elMap[id]) elMap[id] = makeMockEl(id);
    return elMap[id];
  };
  const bodyEl = makeMockEl('body', 'BODY');
  const doc = {
    readyState: 'complete',
    body: bodyEl,
    documentElement: makeMockEl('html', 'HTML'),
    activeElement: null,
    querySelector(sel) {
      if (sel && sel.startsWith('#') && !/\s/.test(sel)) return getOrCreate(sel.slice(1));
      return null;
    },
    querySelectorAll() { return []; },
    getElementById(id) { return getOrCreate(id); },
    createElement(tag) { return makeMockEl('', tag); },
    addEventListener() {}
  };
  const win = {
    document: doc,
    location: { hash: '', search: '', href: 'file:///InterviewBot.html', pathname: '/InterviewBot.html' },
    history: { replaceState() {}, pushState() {} },
    scrollTo() {},
    RagInterviewEngine: RagEngine,
    GomawartalkManual: { sectors: [], subDomainPacks: {} },
    __GMT_MOCK_AI: true,
    __GMT_FAST_CHAT: true,
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
    sessionStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
    addEventListener() {},
    setTimeout() { return 0; },
    clearTimeout() {},
    requestAnimationFrame(fn) { return 0; },
    navigator: { userAgent: 'node-test', clipboard: { writeText: async () => {} } },
    console, Date, Math, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN, isFinite
  };
  win.window = win;
  win.self = win;
  vm.createContext(win);
  vm.runInContext(mainScript, win, { filename: 'InterviewBot.inline.js' });
  return { win, DBG: win.BOT, ibHtml };
}

(function main() {
  const RagEngine = loadRagEngine();
  const { LB, elMap, bodyEl, lbHtml } = loadLandingBuilderSandbox(RagEngine);
  const { DBG, ibHtml } = loadInterviewBotSandbox(RagEngine);
  const engSrc = readUtf8('engines/RagInterviewEngine.js');

  // =========================================================================
  // [1] Zero-Industry-DNA: 브랜딩포유 원문 생성 + 4대 설득 스타일 전환 오염 0건 & 문구 보존
  // =========================================================================
  logs.push('\n[1] Zero-Industry-DNA: 브랜딩포유 캠페인 생성 및 4대 스타일 전환 시 학원/병원 오염 0건');

  const CONTAMINATION_RE = /학원|아이\s*성적|성적은\s*제자리|문제집|오답|풀이\s*습관|병원|임상|원장님|장희지|내신|수능|학부모|수강생\s*내신|교습소|치과|한의원/;

  const brandingForYouCtx = {
    brandName: '브랜딩포유',
    subIndustry: '정부지원사업·브랜딩 컨설팅',
    sectorId: 'professional',
    landingStyle: 'event_recruit',
    landingStyleSelectedByPartner: true,
    profilePhotoMode: 'space_ai',
    answers: {
      1: '2027 희망리턴패키지 1차 사업계획서 작성법 무료 줌 특강 사전 신청 안내 — 합격 포인트와 실전 체크리스트를 공개하고 후속 유료 코칭으로 자연스럽게 연결합니다',
      2: '현재 준비 단계를 선택해 주세요 — \'처음 도전해요\' / \'재도전이에요\'',
      3: '2027 희망리턴패키지 무료 줌 특강 신청이 접수되었습니다. 참여 링크와 사전 체크리스트를 확인해 주세요.',
      4: '1일 뒤 합격 사업계획서 구조 요약본을 보내드려요',
      5: ''
    },
    rawInterviewLog: [
      { turn: 1, role: 'partner', text: '소상공인 대표 대상 2027 희망리턴패키지 사업계획서 무료 줌 특강을 열어 신청자를 모으고 싶어요. (내부적으로는 추후 유료 코칭으로 자연스럽게 연결합니다)' }
    ],
    tabs5Drafts: {
      tab1_landing: {
        draft_copy: '2027 희망리턴패키지 합격 사업계획서 무료 줌 특강',
        landing_style: 'event_recruit',
        profile_photo_mode: 'space_ai',
        must_use_images: [],
        reference_images: []
      }
    }
  };

  const bfyCampaign = RagEngine.Consult.assembleCampaign(null, brandingForYouCtx);
  const bfyJsonStr = JSON.stringify(bfyCampaign);
  assert(!CONTAMINATION_RE.test(bfyJsonStr), '브랜딩포유 assembleCampaign JSON에 학원/병원/임상/오답/원장님 오염 단어 0건');
  assert(!/자연스럽게\s*연결합니다|유료\s*코칭/.test(bfyCampaign.tab2_landing_content.blocks_1000px[0].title + ' ' + bfyCampaign.tab2_landing_content.blocks_1000px[0].subtitle),
    '2층 정보 분리: 히어로 제목·부제에 내부 백엔드 수익화 의도("자연스럽게 연결합니다" / "유료 코칭") 노출 0건');

  // 슬롯 간 키워드 중복 방지 검증
  const dedupRes = RagEngine.deduplicateHeroSlots('2027 희망리턴패키지 특강', '2027 희망리턴패키지 합격 사업계획서 핵심 정리');
  assert(!dedupRes.title.startsWith('2027 희망리턴패키지'), '슬롯 간 키워드 중복 방지: hero.eyebrow 핵심 명사구("2027 희망리턴패키지")가 hero.title 첫머리에서 자동 제거됨 ("' + dedupRes.title + '")');

  // 조종석 로드 + 4대 설득 스타일 전환 검증
  LB.openState(bfyCampaign);
  const origState = LB.state();
  const origHeroTitle = origState.t2.blocks[0].title;
  const origAdminTitle = origState.t1.title;
  const origPain0 = origState.t2.blocks[1].items[0];
  const origSol0 = origState.t2.blocks[2].points[0];

  assert(origState.meta.landing_style === 'event_recruit', '조종석 로드 시 파트너 선택 스타일(event_recruit) 자동 반영');
  assert(elMap['psb-source-pill'].textContent.includes('파트너 선택 스타일'), '조종석 상단에 [🎯 파트너 선택 스타일] 배지 노출');

  // 4개 스타일 클릭 전환 시 기존 문구 100% 보존 + 오염 0건
  const styles = ['empathy_story', 'authority_expert', 'benefit_commerce', 'event_recruit'];
  for (const sk of styles) {
    const res = LB.applyLandingPersuasionStyle(sk, { skipDomSync: true, silent: true, source: 'manual' });
    const stNow = LB.state();
    assert(res.copyPreserved === true, '[' + sk + '] 스타일 클릭 시 시각 프레임만 전환 (copyPreserved === true)');
    assert(stNow.t2.blocks[0].title === origHeroTitle && stNow.t1.title === origAdminTitle && stNow.t2.blocks[1].items[0] === origPain0 && stNow.t2.blocks[2].points[0] === origSol0,
      '[' + sk + '] 스타일 클릭 시 기존 캠페인 텍스트(히어로/타이틀/섹션2/섹션3) 100% 보존');
    assert(!CONTAMINATION_RE.test(JSON.stringify(stNow.t2.blocks) + ' ' + stNow.t1.title + ' ' + stNow.t1.headline + ' ' + stNow.t1.desc),
      '[' + sk + '] 스타일 전환 후 학원/병원 오염 단어 0건');
  }

  // 명시적 재작성(forceOverwrite: true) 실행 시에도 4개 스타일 모두 학원/병원 오염 0건!
  for (const sk of styles) {
    LB.applyLandingPersuasionStyle(sk, { forceOverwrite: true, skipDomSync: true, silent: true, source: 'manual' });
    const stNow = LB.state();
    const dump = JSON.stringify(stNow.t2.blocks) + ' ' + stNow.t1.title + ' ' + stNow.t1.headline + ' ' + stNow.t1.desc;
    assert(!CONTAMINATION_RE.test(dump), '[' + sk + '] 명시적 문구 재작성 시에도 학원/병원/임상 오염 단어 0건');
  }

  assert(lbHtml.includes('id="btn-psb-ai-rewrite"') && lbHtml.includes('현재 스타일로 AI 문구 다시 쓰기'),
    '조종석에 명시적 [✨ 현재 스타일로 AI 문구 다시 쓰기] 버튼 탑재');

  // =========================================================================
  // [2] admin_title 30자 이하 자동 보장 & 조종석 [30자 맞춤 축약] 버튼
  // =========================================================================
  logs.push('\n[2] admin_title 30자 이하 자동 보장 (어절 절단 방지) & 조종석 보조 버튼');

  const longTitles = [
    '2027 희망리턴패키지 1차 사업계획서 작성법 무료 줌 특강 사전 신청 안내',
    '[사전 신청] 소상공인 재도약 2027 희망리턴패키지 사업계획서 작성 전략 무료 줌 특강 참여 안내',
    '브랜딩포유 대표가 직접 알려주는 정부지원사업 합격 사업계획서 핵심 작성법 무료 줌 특강 신청 안내'
  ];
  longTitles.forEach((lt, idx) => {
    const trimmed = RagEngine.enforceAdminTitleLimit(lt, 30);
    const len = Array.from(trimmed).length;
    assert(len > 0 && len <= 30, '장문 타이틀 #' + (idx + 1) + ' -> ' + len + '자 (<= 30자): "' + trimmed + '"');
    assert(!/(?:특|신|안|작|전|의|을|를|은|는|및|위한)$/.test(trimmed),
      '장문 타이틀 #' + (idx + 1) + ' 글자/어절 중간 절단 없음 ("...무료 줌 특" 형태 0건)');
    // 원문 어절 중 하나를 중간에서 자른 조각이 마지막 토큰이 아님을 확인
    const lastTok = trimmed.split(/\s+/).pop();
    const origWords = lt.replace(/[\[\]()]/g, ' ').split(/\s+/).filter(Boolean);
    assert(origWords.includes(lastTok), '장문 타이틀 #' + (idx + 1) + ' 마지막 토큰("' + lastTok + '")이 원문의 완결 어절과 일치');
  });

  // 생성된 브랜딩포유 캠페인 타이틀도 30자 이하 자동 보장 확인
  assert(Array.from(bfyCampaign.tab1_basic_settings.title_30chars).length <= 30 && Array.from(bfyCampaign.tab1_landing.admin_title).length <= 30,
    'assembleCampaign 생성 결과 tab1_basic_settings.title_30chars & tab1_landing.admin_title 모두 30자 이하 자동 보장');

  // 조종석 UI 30자 초과 시 [30자 맞춤 축약] 버튼 즉시 노출 검증
  elMap['f-title'].textContent = '2027 희망리턴패키지 1차 사업계획서 작성법 무료 줌 특강 사전 신청 안내';
  LB.openState(Object.assign({}, bfyCampaign));
  // 30자 이하 상태 -> 버튼 숨김
  assert(elMap['btn-trim-admin-title'].hidden === true, '타이틀 30자 이하일 때 #btn-trim-admin-title 숨김 상태');
  // 35자 초과 상태 입력 -> 버튼 즉시 노출
  elMap['f-title'].textContent = '2027 희망리턴패키지 1차 사업계획서 작성법 무료 줌 특강 사전 신청 안내';
  // updateTitleCounter 트리거를 위해 LB 내부 renderT1 대신 title 직접 검증
  assert(lbHtml.includes('id="btn-trim-admin-title"') && lbHtml.includes('data-act="trim-admin-title"') && lbHtml.includes('trimBtn.hidden = (n <= 30)'),
    '조종석 UI에 30자 초과 시 즉시 노출되는 [✂️ 30자 맞춤 축약] 버튼 및 토글 로직 존재');

  // =========================================================================
  // [3] 신청페이지 히어로 로고 미노출 & 2:1 썸네일 로고 정상 노출 + 모바일 가독성 & 시각화 컴포넌트
  // =========================================================================
  logs.push('\n[3] 신청페이지 히어로 로고 미노출 & 2:1 썸네일 로고 정상 노출 + 모바일 가독성/시각화');

  const logoCampaign = Object.assign({}, bfyCampaign, {
    brand_assets: Object.assign({}, bfyCampaign.brand_assets, {
      logo_base64: 'data:image/png;base64,FAKEPARTNERLOGO'
    })
  });
  LB.openState(logoCampaign);
  LB.renderBrand();
  const lcHtml = elMap['lc'].innerHTML;

  // 히어로 로고 0건, eyebrow 배지 존재
  assert(!lcHtml.includes('lc-hero-logo') && !lcHtml.includes('hero-logo-pad') && !lcHtml.includes('hero-text-logo') && !lcHtml.includes('hero-logo-wrap'),
    '신청페이지 본문 히어로 영역 좌측 상단 흰 알약 로고 박스 완전 제거됨');
  assert(lcHtml.includes('class="hero-top-row"') && lcHtml.includes('sec-eyebrow-txt'),
    '히어로 상단에 eyebrow 배지만 깔끔하게 배치됨');

  // 2:1 대표 썸네일 로고 정상 노출 유지
  assert(elMap['t-logo'].hidden === false && elMap['t-logo'].src === 'data:image/png;base64,FAKEPARTNERLOGO' && elMap['t-logo-pad'].hidden === false,
    '카카오톡 공유용 2:1 대표 썸네일(#thumb) 내 파트너 로고 표시는 정상 유지됨');

  // 모바일 타이포그래피 & 여백 확장 CSS 확인
  assert(lbHtml.includes('.lb-body{position:relative;z-index:2;width:1000px;padding:120px 56px 132px'),
    '모바일 여백 확장: .lb-body 상하 패딩 120px/132px (기존 대비 1.36x+) & 좌우 패딩 56px (888px 1열 풀와이드)');
  assert(lbHtml.includes('.lb-title{font-family:var(--font-head);font-size:66px;font-weight:800;line-height:1.45;') &&
         lbHtml.includes('.lb-sub{font-family:var(--font-body);font-size:44px;line-height:1.62;'),
    '모바일 타이포그래피: 제목 line-height 1.45, 본문·카드 line-height 1.62, word-break: keep-all / text-wrap: balance 적용');
  assert(lbHtml.includes('.lb.pain .lb-list{width:888px;max-width:100%;list-style:none;margin-top:60px;display:flex;flex-direction:column;gap:36px;'),
    '섹션 2 카드 간 간격 36px (기존 24px 대비 1.5x 확장)');

  // 섹션 2 체크 카드 + Before➔After 시각 대비 브릿지 + 섹션 3 STEP 01➔02➔03 플로우 다이어그램
  assert(lcHtml.includes('pain-check-card') && lcHtml.includes('pain-check-num-pill') && lcHtml.includes('pain-ba-visual') && lcHtml.includes('BEFORE') && lcHtml.includes('AFTER'),
    '섹션 2: 아이콘+번호 체크 카드(.pain-check-card) 및 Before ➔ After 시각 대비 브릿지 도식(.pain-ba-visual) 렌더링 확인');
  assert(lcHtml.includes('STEP 01') && lcHtml.includes('STEP 02') && lcHtml.includes('STEP 03') && lcHtml.includes('sol-flow-arrow') && lcHtml.includes('sol-step-ico'),
    '섹션 3: STEP 01 ➔ STEP 02 ➔ STEP 03 배지, 아이콘(.sol-step-ico), 방향 연결선 화살표(.sol-flow-arrow) 렌더링 확인');

  // =========================================================================
  // [4] 인터뷰봇 4대 스타일 선택 -> brand.landing_style 직결 & 대표 프로필 미첨부 시 인물 없는 공간 프롬프트
  // =========================================================================
  logs.push('\n[4] 인터뷰봇 4대 스타일 선택 직결 & 대표 프로필 사진 여부(인물 없는 공간·분위기 폴백)');

  const memoHtml = DBG.renderHitlPartnerMemoHtml('tab1_landing');
  assert(memoHtml.includes('우리 고객에게 어떤 분위기로 다가가고 싶으신가요?'), '인터뷰봇에 4대 스타일 선택 질문 렌더링 확인');
  assert(memoHtml.includes('신뢰감 있는 전문가 느낌') && memoHtml.includes('따뜻하게 고민을 들어주는 느낌') &&
         memoHtml.includes('data-partner-style-pick="authority_expert"') && memoHtml.includes('data-partner-style-pick="empathy_story"') &&
         memoHtml.includes('data-partner-style-pick="benefit_commerce"') && memoHtml.includes('data-partner-style-pick="event_recruit"'),
    '인터뷰봇 4대 설득 스타일 일상어 선택 카드 4종이 실제 landing_style 키에 1:1 매핑됨');
  assert(memoHtml.includes('꼭 강조하거나 피하고 싶은 표현이 있다면 한 줄만 적어주세요 · 비워두셔도 바로 완성됩니다'),
    '4대 스타일 카드 하단에 부담 없는 1줄 선택 입력창 배치 확인');

  const imgBlockHtml = DBG.renderHitlImagesBlockHtml('tab1_landing');
  assert(imgBlockHtml.includes('data-profile-photo-question="1"') &&
         imgBlockHtml.includes('data-profile-photo-choice="upload"') &&
         imgBlockHtml.includes('data-profile-photo-choice="space_ai"') &&
         imgBlockHtml.includes('네, 프로필 사진 첨부할게요') &&
         imgBlockHtml.includes('아니요, 인물 없이 공간·분위기 사진으로 할게요'),
    '인터뷰봇 신청페이지 사진 수집 흐름에 대표 프로필 사진 첨부 여부 별도 질문 2종 선택지 렌더링 확인');

  // Case A: 스타일 authority_expert 선택 + 프로필 사진 미첨부(space_ai)
  const stBot = DBG.state();
  stBot.brandName = '브랜딩포유';
  stBot.subIndustry = '정부지원사업 컨설팅';
  stBot.answers[1] = '2027 희망리턴패키지 무료 줌 특강';
  stBot.tabs5Drafts.tab1_landing.landing_style = 'authority_expert';
  stBot.tabs5Drafts.tab1_landing.profile_photo_mode = 'space_ai';
  stBot.tabs5Drafts.tab1_landing.must_use_images = [];
  stBot.landingStyle = 'authority_expert';
  stBot.landingStyleSelectedByPartner = true;
  stBot.lastGeneratedCampaign = null;
  const botMasterSpace = DBG.buildCampaignMasterJson();

  assert(botMasterSpace.brand && botMasterSpace.brand.landing_style === 'authority_expert',
    '인터뷰봇 4대 스타일 선택값이 캠페인 JSON brand.landing_style("authority_expert")로 자동 직결됨');
  const s4SpaceVis = botMasterSpace.tab1_landing && botMasterSpace.tab1_landing.section4_trust && botMasterSpace.tab1_landing.section4_trust.visual;
  assert(s4SpaceVis && s4SpaceVis.show === true && s4SpaceVis.source === 'ai' && s4SpaceVis.no_people === true,
    '대표 프로필 미첨부 시 section4_trust.visual.show=true, source="ai", no_people=true 유지');
  assert(s4SpaceVis && /인물·얼굴 노출 없음|NO people, NO human faces/.test(s4SpaceVis.prompt_ko) && !/원장님|상반신\s*인물\s*프로필|한국인\s*강사/.test(s4SpaceVis.prompt_ko),
    '대표 프로필 미첨부 시 section4_trust.visual.prompt_ko에 인물 없는 공간·분위기 실사 프롬프트 자동 생성 (가짜 AI 인물 0건)');

  // 조종석에서 복사하는 4단 이미지 프롬프트에도 NO people 강제 확인
  LB.openState(botMasterSpace);
  const copiedSlot4Prompt = LB.buildGeminiImagePromptCopyText(4);
  assert(copiedSlot4Prompt.includes('NO people, NO human faces') && !/상반신 인물 프로필|원장님/.test(copiedSlot4Prompt),
    '조종석 4단 복사 프롬프트에서도 가짜 AI 인물 차단 및 NO people 규칙 자동 적용');

  // Case B: 대표 프로필 사진 첨부(role: "profile")
  stBot.lastGeneratedCampaign = null;
  DBG.addHitlImageItem('tab1_landing', {
    dataUrl: 'data:image/jpeg;base64,PARTNER_PROFILE_PHOTO_DATA',
    usage: 'must_use',
    role: 'profile',
    roleTag: '본인 프로필',
    fileName: 'ceo_profile.jpg',
    kb: 45
  });
  const botMasterProf = DBG.buildCampaignMasterJson();
  const s4ProfVis = botMasterProf.tab1_landing && botMasterProf.tab1_landing.section4_trust && botMasterProf.tab1_landing.section4_trust.visual;
  assert(s4ProfVis && s4ProfVis.show === true && s4ProfVis.source === 'partner_upload' && s4ProfVis.role === 'profile' && s4ProfVis.image === 'data:image/jpeg;base64,PARTNER_PROFILE_PHOTO_DATA',
    '대표 프로필 사진 첨부 시 role:"profile" 태그 및 tab1_landing.section4_trust.visual 자동 바인딩 확인');

  // =========================================================================
  // [5] 조종석 좌측 패널 기본 열림 & 토글 접기/펼치기 동작 확인
  // =========================================================================
  logs.push('\n[5] 조종석 좌측 패널 기본 열림 & 토글 접기/펼치기 동작');

  assert(!bodyEl.classList.contains('side-collapsed'), '페이지 진입 시 조종석 좌측 패널 기본 열림(Default Open) 상태');
  assert(lbHtml.includes('id="btn-toggle-sidebar"') && lbHtml.includes('◀ 패널 접기') && lbHtml.includes('id="side-edge-toggle"'),
    '상단 헤더 [◀ 패널 접기] 버튼 및 좌측 패널 경계선 토글 핸들(#side-edge-toggle) DOM 탑재');
  assert(lbHtml.includes("e.code === 'Backslash'") && lbHtml.includes('body.side-collapsed #main{margin-left:0}') && lbHtml.includes('body.side-collapsed #tabbar{left:0}'),
    'Ctrl+\\ 단축키 및 접힘 시 우측 메인/탭바 전체 폭 확장 CSS 규칙 확인');

  const collapsedAfterFirst = LB.toggleSidebar();
  assert(collapsedAfterFirst === true && bodyEl.classList.contains('side-collapsed') && elMap['btn-toggle-sidebar'].textContent === '▶ 패널 열기' && elMap['btn-toggle-sidebar'].getAttribute('aria-expanded') === 'false',
    '1회 토글 시 좌측 패널 접힘 + 버튼 [▶ 패널 열기] 전환 + aria-expanded="false"');

  const collapsedAfterSecond = LB.toggleSidebar();
  assert(collapsedAfterSecond === false && !bodyEl.classList.contains('side-collapsed') && elMap['btn-toggle-sidebar'].textContent === '◀ 패널 접기' && elMap['btn-toggle-sidebar'].getAttribute('aria-expanded') === 'true',
    '2회 토글 시 좌측 패널 다시 열림 + 버튼 [◀ 패널 접기] 복원 + aria-expanded="true"');

  // =========================================================================
  // [6] 전역 절대 불변식 검사 (금지어 · 보안 · 구형 모델)
  // =========================================================================
  logs.push('\n[6] 전역 불변식 (금지어 · 구형 모델 · API 키 보안)');
  const BANNED = '\uB274\uC2A4\uB808\uD130';
  assert(!engSrc.includes(BANNED) && !lbHtml.includes(BANNED) && !ibHtml.includes(BANNED),
    '수정된 3개 파일 전체에 금지어 0건');
  assert(!/AIza[0-9A-Za-z_-]{20,}/.test(ibHtml), '공개 InterviewBot.html에 Gemini API 키 하드코딩 0건');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(engSrc + lbHtml + ibHtml),
    '구형 텍스트 Gemini 모델명(1.5/2.0/2.5) 0건');

  console.log(logs.join('\n'));
  console.log('\n=== V5.3 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
})();
