'use strict';

/**
 * V8.2 UX Polish & Section Edit Bottom Sheet E2E Regression Suite
 * ---------------------------------------------------------------------------
 * [0] 정적 무결성 · 잠금 3개 파일(Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, Proposal.html) 0바이트 무변경 · V8.2 배지
 * [1] 과제 1: #pe-team-actor-bar 최신순(내림차순) 정렬 · 펼침 시 제목 중복 제거('작업 이력 (N건)' + '닫기 ▴') · 바깥 클릭/드롭다운/시트/iframe 터치 자동 닫힘
 * [2] 과제 2: ① 고객 유입 조종석 실물 #thumb 미러(?thumbOnly=1) · 가상 링크 바 · 4탭(카톡|블로그|인스타 로고+링크 단독|QR)
 * [3] 과제 3: 구역 수정 바텀시트(#pe-section-edit-sheet) 전 필드·사진·30자 제목·4단 배지 3중 경로·아이콘/문항/메시지 메모 -> 즉시 반영 & 번호 칩 바구니 원복
 * [4] 과제 4: ② 신청페이지 ↔ ③ 신청폼 동일 모바일 프레임(.pe-unified-phone-frame + 상단 고마워톡 브랜드 바 + 딤 오버레이) 일체화
 * [5] 과제 5: ④ 메시지 시리즈 IMMEDIATE 엄격 분리 · 순차 타임워프 애니메이션 · 알림톡/캐로셀/단일광고 말풍선 구분 · 영문 상수 0건 · #{이름}/#{고객명} -> 홍길동 치환
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const readUtf8 = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0;
let fail = 0;
const logs = [];
function assert(cond, msg) {
  if (cond) { pass++; logs.push('  [PASS] ' + msg); }
  else { fail++; logs.push('  [FAIL] ' + msg); }
}

function extractMainInlineScript(html) {
  const noComments = html.replace(/<!--[\s\S]*?-->/g, '');
  const matches = [...noComments.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  let best = '';
  for (const m of matches) {
    if (m[1].length > best.length) best = m[1];
  }
  return best;
}

function createMockClassList() {
  const set = new Set();
  return {
    add: (...cs) => cs.forEach(c => { if (c) set.add(c); }),
    remove: (...cs) => cs.forEach(c => set.delete(c)),
    toggle: (c, f) => {
      if (f === undefined) { if (set.has(c)) { set.delete(c); return false; } set.add(c); return true; }
      if (f) { set.add(c); return true; }
      set.delete(c); return false;
    },
    contains: c => set.has(c)
  };
}

function createMockElement(tag, id) {
  const attrs = {};
  const listeners = {};
  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    id: id || '',
    value: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    disabled: false,
    checked: false,
    open: false,
    maxLength: 1000,
    scrollTop: 0,
    scrollHeight: 1200,
    clientHeight: 640,
    clientWidth: 375,
    dataset: {},
    style: { setProperty(k, v) { this[k] = v; } },
    classList: createMockClassList(),
    parentElement: null,
    children: [],
    setAttribute(k, v) { attrs[k] = String(v); if (k.startsWith('data-')) { const ck = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase()); this.dataset[ck] = String(v); } },
    getAttribute(k) { return attrs[k] !== undefined ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; },
    appendChild(ch) { this.children.push(ch); if (ch) ch.parentElement = this; return ch; },
    remove() {},
    focus() { el._focused = true; },
    contains(node) { return node === el; },
    closest() { return null; },
    matches() { return false; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { top: 0, bottom: 100, left: 0, width: 375, height: 100 }; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    removeEventListener() {},
    dispatchEvent(e) {
      const type = typeof e === 'string' ? e : (e && e.type);
      const evt = typeof e === 'string' ? { type, target: el, preventDefault() {}, stopPropagation() {} } : e;
      (listeners[type] || []).forEach(fn => fn(evt));
    },
    click() {
      if (typeof el.onclick === 'function') el.onclick({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} });
      el.dispatchEvent('click');
    }
  };
  return el;
}

function buildRichV82Campaign() {
  return {
    meta: { brand_name: '브랜딩포유', primary_color: '#1E3932', file_id: 'FILE_V82_TEST' },
    partner_info: { channel_name: '브랜딩포유', owner_name: '김정은', tier: 'PRO' },
    brand_assets: {
      primary_color: '#1E3932',
      logo_base64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    },
    tab1_basic_settings: {
      title_30chars: '퍼스널 브랜딩 1:1 진단 신청',
      description: '신청 즉시 맞춤 체크리스트와 진단 가이드를 카톡으로 보내드립니다.',
      apply_btn_text: '무료 진단 신청하기',
      channel_name: '브랜딩포유',
      thumbnail_500x280: {
        badge: '무료 진단',
        headline: '브랜드 매출이 달라지는\n첫 3분의 비밀',
        subtext: '대표님 맞춤 1:1 브랜딩 진단',
        visual_image: ''
      }
    },
    tab1_landing: {
      admin_title: '퍼스널 브랜딩 1:1 진단 신청',
      section4_trust: {
        profile: {
          name: '김정은 대표',
          role: '브랜딩 전략가',
          badges: ['모두의창업 특강 강사', '누적 컨설팅 500건'],
          bio: '10년 경력 퍼스널 브랜딩 전문가',
          quote: '브랜드는 결국 고객의 언어로 완성됩니다.'
        }
      }
    },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, tag: '무료 진단', title: '브랜드 매출이 달라지는 3단계', subtitle: '지금 바로 신청하고 체크리스트를 받아보세요' },
        { step: 2, title: '이런 고민 있으셨나요?', items: ['차별화 포인트를 모르겠다', 'SNS 조회수만 나오고 문의가 없다', '소개글을 어떻게 써야 할지 막막하다'], lead: '핵심은 구조입니다', bottom_quote: '이제 바꿀 차례입니다' },
        { step: 3, title: '이렇게 해결합니다', points: ['핵심 타깃 1줄 재정의', '전환율 높은 소개 페이지 구조', '자동 카톡 팔로업 설계'] },
        {
          step: 4,
          title: '강사 소개',
          profile: {
            name: '김정은 대표',
            role: '브랜딩 전략가',
            badges: ['모두의창업 특강 강사', '누적 컨설팅 500건'],
            bio: '10년 경력 퍼스널 브랜딩 전문가',
            quote: '브랜드는 결국 고객의 언어로 완성됩니다.'
          },
          profile_badges: ['모두의창업 특강 강사', '누적 컨설팅 500건'],
          stat_highlight: '재구매율 94%',
          rec1_title: '초기 창업자',
          rec1_body: '첫 고객을 빠르게 만들고 싶은 분',
          rec2_title: '기존 운영 대표',
          rec2_body: '객단가와 전환율을 높이고 싶은 분'
        },
        { step: 5, sum_method: '카카오 1초 신청', sum_benefit: '맞춤 진단 PDF', sum_timing: '신청 즉시 발송', sum_notice: '선착순 마감', notice: '지금 신청 시 100% 무료', arrow_text: '아래 버튼으로 1초 신청하세요' }
      ]
    },
    tab3_application_form: {
      is_active: true,
      form_title: '브랜딩 진단 사전 질문',
      form_guide_text: '현재 단계에 맞는 맞춤 자료를 보내드립니다.',
      questions: [
        {
          question_text: '현재 사업 단계는?',
          type: 'MULTIPLE_CHOICE',
          required: true,
          options: [
            { answer_text: '예비 창업자', actions_after_save: [{ type: 'TAG', value: 'STAGE_PRE' }] },
            { answer_text: '운영 중인 대표', actions_after_save: [{ type: 'TAG', value: 'STAGE_LIVE' }] }
          ]
        }
      ]
    },
    tab3_first_alimtalk: {
      template_id: 'TPL_FIRST_01',
      header_text: '신청 접수 확인',
      body: '#{이름}님, 신청이 정상 접수되었습니다.\n[#{안내제목}] 자료를 바로 확인해 보세요.',
      variables: { '안내제목': '퍼스널 브랜딩 첫 가이드' },
      button_name: '첫 자료 확인하기'
    },
    tab4_interval_messages: {
      enabled: true,
      sequence: [
        {
          step: 1,
          timing: 'IMMEDIATE',
          template_type: 'ALIMTALK',
          branches: [
            { condition_desc: '전체 신청자', body_text_400chars: '#{이름}님 즉시 접수 확인 알림톡입니다.' }
          ]
        },
        {
          step: 2,
          timing: 'AFTER_1_DAY_0900',
          template_type: 'ALIMTALK',
          branches: [
            { condition_desc: '예비 창업자', template_id: 'TPL_D1', body_text_400chars: '#{고객명}님, 예비 창업자 맞춤 #{콘텐츠제목} 안내입니다.', variables: { '콘텐츠제목': '브랜딩 기초 체크리스트' } },
            { condition_desc: '운영 중인 대표', template_id: 'TPL_D1', body_text_400chars: '#{고객명}님, 운영 중인 대표님 맞춤 #{콘텐츠제목} 안내입니다.', variables: { '콘텐츠제목': '매출 전환 리브랜딩 가이드' } }
          ]
        },
        {
          step: 3,
          timing: 'AFTER_3_DAYS_0900',
          template_type: 'BRAND_CAROUSEL',
          branches: [
            {
              condition_desc: '전체 신청자',
              cards_800x600: [
                { header_20chars: '사례 1: 전환율 3배', body_180chars: '#{이름}님 실제 성공 사례 첫 번째입니다.', button_8chars: '자세히보기' },
                { header_20chars: '사례 2: 객단가 2배', body_180chars: '#{고객명}님 실제 성공 사례 두 번째입니다.', button_8chars: '신청하기' }
              ]
            }
          ]
        },
        {
          step: 4,
          timing: 'AFTER_7_DAYS_1000',
          template_type: 'FREE_FRIENDTALK',
          branches: [
            { condition_desc: '전체 신청자', body_text_400chars: '#{이름}님! 마지막 1:1 진단 혜택 마감 안내입니다.', buttons: [{ name: '혜택 확인하기' }] }
          ]
        }
      ]
    },
    tab5_date_messages: [
      {
        send_datetime: '2026-12-24 10:00',
        template_type: 'FREE_FRIENDTALK',
        branches: [
          { condition_desc: '전체 신청자', body_text_400chars: '#{이름}님, 오늘 오전 10시 라이브 특강이 시작됩니다!' }
        ]
      },
      {
        send_datetime: '2026-12-26 14:30',
        template_type: 'ALIMTALK',
        branches: [
          { condition_desc: '전체 신청자', body_text_400chars: '#{고객명}님, 특강 다시보기 링크를 보내드립니다.' }
        ]
      }
    ]
  };
}

function loadInterviewBotV82Sandbox() {
  const botHtml = readUtf8('InterviewBot.html');
  const manualSrc = readUtf8('data/GomawartalkManual.js');
  const alimSrc = readUtf8('data/AlimtalkTemplates.js');
  const presetsSrc = readUtf8('data/IndustryPresets.js');
  const ragSrc = readUtf8('engines/RagInterviewEngine.js');

  const elMap = {};
  const iframePosted = [];
  const thumbIframePosted = [];
  const docListeners = {};
  const winListeners = {};

  const getEl = id => {
    if (!id) return createMockElement('DIV', '');
    if (!elMap[id]) elMap[id] = createMockElement('DIV', id);
    return elMap[id];
  };

  [
    'auth-gate', 'consult-app', 'stage-hub', 'stage-self-edit', 'stage-viewport', 'mobile-shell', 'kgm-chat-header', 'flt-launcher',
    'pe-editor-body', 'pe-forbidden-wrap', 'pe-admin-preview-banner', 'pe-team-actor-bar',
    'pe-top-control-bar', 'pe-tab-select-wrap', 'pe-tab-select', 'pe-opt-step3-form', 'btn-pe-sim-reset',
    'pe-step-inflow', 'pe-virtual-link-bar', 'pe-virtual-link-url', 'pe-inflow-channel-chips', 'pe-inflow-stage',
    'pe-preview-tab1', 'pe-mirror-wrap', 'pe-mirror-loading', 'pe-mirror-loading-label', 'pe-mirror-loading-pct', 'pe-mirror-loading-bar', 'pe-mirror-loading-fill',
    'pe-landing-mirror-iframe', 'pe-gmt-preview-bar-wrap', 'pe-gmt-phone-chin', 'pe-gmt-info-drawer', 'pe-gmt-preview-bar',
    'btn-pe-gmt-info-toggle', 'pe-gmt-toggle-icon', 'btn-pe-gmt-cta-preview', 'pe-gmt-cta-label',
    'pe-gmt-drawer-title', 'pe-gmt-drawer-meta', 'btn-pe-gmt-drawer-close',
    'pe-step-form', 'pe-step-series',
    'pe-edit-tab1', 'pe-sec-landing', 'pe-preview-tab2', 'pe-edit-tab2', 'pe-sec-form',
    'pe-preview-tab3', 'pe-edit-tab3', 'pe-sec-alim-tab3', 'pe-preview-tab4', 'pe-edit-tab4', 'pe-sec-alim-tab4', 'pe-preview-tab5', 'pe-edit-tab5', 'pe-sec-alim-tab5',
    'pe-memo-accordion', 'btn-pe-memo-toggle', 'pe-memo-acc-body', 'pe-memo-written-badge', 'pe-additional-memo',
    'pe-photo-file-input', 'pe-edit-chip-tray', 'pe-bottom-action-bar', 'pe-sticky-footer', 'btn-pe-section-edit', 'btn-pe-smart-cta',
    'pe-kakao-login-sheet', 'btn-pe-kakao-login-close', 'btn-pe-kakao-login-continue',
    'pe-apply-confirm-popup', 'pe-apply-confirm-desc', 'btn-pe-apply-confirm-x', 'btn-pe-apply-confirm-cancel', 'btn-pe-apply-confirm-ok',
    'pe-section-edit-sheet', 'pe-section-sheet-title', 'pe-section-sheet-subtabs', 'pe-section-sheet-body',
    'btn-pe-section-sheet-close', 'btn-pe-section-sheet-cancel', 'btn-pe-section-sheet-apply',
    'pe-submit-confirm-modal', 'pe-confirm-edit-list', 'pe-confirm-memo-input', 'pe-confirm-policy-box', 'btn-pe-confirm-cancel', 'btn-pe-confirm-submit',
    'pe-prospect-start-modal', 'pe-prospect-cta-wrap', 'pe-prospect-plan-starter', 'pe-prospect-plan-pro', 'pe-prospect-memo', 'btn-pe-prospect-cancel', 'btn-pe-prospect-start',
    'pe-paid-confirm-modal', 'pe-modal-title', 'pe-modal-desc', 'btn-pe-modal-cancel', 'btn-pe-modal-confirm',
    'pe-admin-title', 'pe-admin-title-cnt', 'pe-thumb-badge', 'pe-thumb-headline', 'pe-thumb-subtext', 'pe-t1-desc', 'pe-t1-apply',
    'pe-b1-tag', 'pe-b1-title', 'pe-b1-sub', 'pe-b2-title', 'pe-b2-lead', 'pe-b2-quote', 'pe-b3-title',
    'pe-b4-title', 'pe-b4-name', 'pe-b4-role', 'pe-b4-bio', 'pe-b4-badges', 'pe-b4-quote', 'pe-b4-stat',
    'pe-b4-rec1-title', 'pe-b4-rec1-body', 'pe-b4-rec2-title', 'pe-b4-rec2-body',
    'pe-b5-notice', 'pe-b5-arrow', 'pe-b5-sum-method', 'pe-b5-sum-benefit', 'pe-b5-sum-timing', 'pe-b5-sum-notice',
    'pe-form-title', 'pe-form-guide', 'pe-thumb-mirror-iframe', 'pe-series-timewarp', 'pe-series-tw-icon', 'pe-series-tw-title', 'pe-series-tw-sub'
  ].forEach(getEl);

  ['pe-kakao-login-sheet', 'pe-apply-confirm-popup', 'pe-section-edit-sheet', 'pe-submit-confirm-modal', 'pe-prospect-start-modal', 'pe-paid-confirm-modal', 'pe-edit-chip-tray', 'pe-team-actor-bar'].forEach(id => { elMap[id].hidden = true; });

  elMap['pe-landing-mirror-iframe'].contentWindow = {
    postMessage(msg, origin) { iframePosted.push({ msg, origin }); }
  };
  elMap['pe-thumb-mirror-iframe'].contentWindow = {
    postMessage(msg, origin) { thumbIframePosted.push({ msg, origin }); }
  };

  // Dynamic input mocks for canonical form & block arrays
  const dynamicInputs = {};
  const getDynamicInput = key => {
    if (!dynamicInputs[key]) dynamicInputs[key] = createMockElement('INPUT', 'dyn_' + key);
    return dynamicInputs[key];
  };

  const doc = {
    readyState: 'complete',
    body: createMockElement('BODY', 'body'),
    documentElement: createMockElement('HTML', 'html'),
    getElementById: id => getEl(id),
    querySelector(sel) {
      if (!sel) return null;
      const mId = sel.match(/^#([A-Za-z0-9_-]+)$/);
      if (mId) return getEl(mId[1]);
      const mB2 = sel.match(/^\[data-pe-b2-item="(\d+)"\]$/);
      if (mB2) return getDynamicInput('b2_' + mB2[1]);
      const mB3 = sel.match(/^\[data-pe-b3-point="(\d+)"\]$/);
      if (mB3) return getDynamicInput('b3_' + mB3[1]);
      const mQ = sel.match(/^\[data-pe-q="(\d+)"\]$/);
      if (mQ) return getDynamicInput('q_' + mQ[1]);
      const mOpt = sel.match(/^\[data-pe-q-opt="(\d+:\d+)"\]$/);
      if (mOpt) return getDynamicInput('opt_' + mOpt[1]);
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '[data-pe-b2-item]') return [0, 1, 2].map(i => getDynamicInput('b2_' + i));
      if (sel === '[data-pe-b3-point]') return [0, 1, 2].map(i => getDynamicInput('b3_' + i));
      if (sel === '[data-pe-q]') {
        const q0 = getDynamicInput('q_0'); q0.dataset.peQ = '0';
        return [q0];
      }
      if (sel && sel.startsWith('[data-pe-q-opt^="0:"]')) {
        return [getDynamicInput('opt_0:0'), getDynamicInput('opt_0:1')];
      }
      return [];
    },
    createElement: tag => {
      const el = createMockElement(tag);
      if (String(tag || '').toLowerCase() === 'canvas') {
        const grad = { addColorStop() {} };
        const ctx = new Proxy({
          createLinearGradient: () => grad,
          createRadialGradient: () => grad,
          measureText: () => ({ width: 20 }),
          getImageData: () => ({ data: new Uint8ClampedArray(16) })
        }, { get(t, p) { return (p in t) ? t[p] : () => {}; } });
        el.getContext = () => ctx;
        el.toDataURL = () => 'data:image/png;base64,MOCK';
      }
      return el;
    },
    addEventListener(ev, fn) { (docListeners[ev] = docListeners[ev] || []).push(fn); },
    removeEventListener() {}
  };

  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 1; },
    URL: global.URL,
    URLSearchParams: global.URLSearchParams,
    document: doc,
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
    sessionStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
    history: { pushState() {}, replaceState() {} },
    location: { protocol: 'https:', origin: 'https://anoanong-bot.github.io', hostname: 'anoanong-bot.github.io', href: 'https://anoanong-bot.github.io/InterviewBot.html', search: '', hash: '' },
    navigator: { userAgent: 'Mozilla/5.0 (iPhone)', clipboard: { writeText: async () => {} } },
    innerWidth: 375,
    innerHeight: 812,
    scrollTo() {},
    addEventListener(ev, fn) { (winListeners[ev] = winListeners[ev] || []).push(fn); },
    removeEventListener() {},
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }), text: async () => '{"ok":true}' })
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(manualSrc, sandbox);
  vm.runInContext(alimSrc, sandbox);
  vm.runInContext(presetsSrc, sandbox);
  vm.runInContext(ragSrc, sandbox);
  vm.runInContext(extractMainInlineScript(botHtml), sandbox);

  return {
    BOT: sandbox.window.BOT,
    ST: sandbox.window.BOT.state(),
    PartnerEdit: sandbox.window.RagInterviewEngine.PartnerEdit,
    elMap,
    iframePosted,
    thumbIframePosted,
    dispatchDoc(ev, evtObj) { (docListeners[ev] || []).forEach(fn => fn(evtObj || { type: ev, target: doc.body })); },
    dispatchWin(ev, evtObj) { (winListeners[ev] || []).forEach(fn => fn(evtObj || { type: ev })); },
    dispatchMessage(origin, data, sourceOpt) {
      (winListeners['message'] || []).forEach(fn => fn({ origin, data, source: sourceOpt || null }));
    }
  };
}

function loadLandingBuilderThumbOnlySandbox() {
  const lbHtml = readUtf8('LandingBuilder.html');
  const elMap = {};
  const postedToParent = [];
  const msgListeners = [];
  const docListeners = {};

  const getEl = id => {
    if (!id) return createMockElement('DIV', '');
    if (!elMap[id]) elMap[id] = createMockElement('DIV', id);
    return elMap[id];
  };
  ['thumb', 'thumb-frame-wrap', 't-head', 't-visual-wrap', 't-visual-img', 't-poster-feather', 't-logo-pad', 't-logo', 't-text-logo', 't-partner-photo-badge', 'lc', 'lz', 'tab1', 'main', 'gmt-phone-frame', 'pe-kk-title', 'pe-kk-desc', 'pe-app-brand', 'pe-app-logo'].forEach(getEl);

  const doc = {
    documentElement: createMockElement('HTML', 'html'),
    body: createMockElement('BODY', 'body'),
    activeElement: null,
    getElementById: id => getEl(id),
    querySelector: sel => {
      if (sel && sel.startsWith('#') && !sel.includes(' ')) return getEl(sel.slice(1));
      return null;
    },
    querySelectorAll: () => [],
    createElement: tag => {
      const el = createMockElement(tag);
      if (String(tag || '').toLowerCase() === 'canvas') {
        const grad = { addColorStop() {} };
        const ctx = new Proxy({
          createLinearGradient: () => grad,
          createRadialGradient: () => grad,
          measureText: () => ({ width: 20 }),
          getImageData: () => ({ data: new Uint8ClampedArray(16) })
        }, { get(t, p) { return (p in t) ? t[p] : () => {}; } });
        el.getContext = () => ctx;
        el.toDataURL = () => 'data:image/png;base64,MOCK';
      }
      return el;
    },
    addEventListener(ev, fn) { (docListeners[ev] = docListeners[ev] || []).push(fn); }
  };
  doc.documentElement.clientWidth = 286;

  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
    requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 1; },
    URL: global.URL, URLSearchParams: global.URLSearchParams,
    document: doc,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { protocol: 'https:', origin: 'https://anoanong-bot.github.io', href: 'https://anoanong-bot.github.io/LandingBuilder.html?embed=partner_preview&thumbOnly=1', search: '?embed=partner_preview&thumbOnly=1' },
    navigator: { userAgent: 'Mozilla/5.0' },
    innerWidth: 286, innerHeight: 200,
    parent: { postMessage(msg, origin) { postedToParent.push({ msg, origin }); } },
    addEventListener(ev, fn) { if (ev === 'message') msgListeners.push(fn); },
    removeEventListener() {}
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(extractMainInlineScript(lbHtml), sandbox);

  return {
    LB: sandbox.window.LB,
    doc,
    elMap,
    postedToParent,
    dispatchMessage(origin, data) { msgListeners.forEach(fn => fn({ origin, data })); },
    dispatchDocClick() { (docListeners['click'] || []).forEach(fn => fn({ target: doc.body, preventDefault() {}, stopPropagation() {} })); }
  };
}

async function run() {
  logs.push('=== V8.2 UX Polish & Section Edit Bottom Sheet E2E Suite ===');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const gsSrc = readUtf8('Backend_Proxy.gs');
  const magSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const propHtml = readUtf8('Proposal.html');

  // ── [0] 정적 무결성 · 잠금 파일 0바이트 무변경 · V8.2 배지 ──
  logs.push('\n[0] Static Integrity, Locked Files 0-Byte Diff & V8.2 Invariants');
  let lockedDiffLen = -1;
  try {
    const gitCandidates = [
      'git',
      path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop', 'app-4.0.0', 'resources', 'app', 'git', 'cmd', 'git.exe'),
      'C:\\Program Files\\Git\\cmd\\git.exe'
    ];
    for (const g of gitCandidates) {
      try {
        const diffOut = execFileSync(g, ['diff', '--', 'Backend_Proxy.gs', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
        lockedDiffLen = diffOut.length;
        break;
      } catch (e) {}
    }
  } catch (e) {}
  assert(lockedDiffLen === 0, 'Locked files (Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, Proposal.html) have 0-byte git diff');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + lbHtml + engSrc + gsSrc + magSrc + propHtml), '0 forbidden Kakao Alimtalk terms across all files');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml + propHtml + engSrc), '0 hardcoded GEMINI_API_KEY in public files');
  assert(engSrc.includes('gemini-3.8-flash') && !/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + lbHtml + engSrc), 'Default AI model remains gemini-3.8-flash with 0 deprecated text models');
  assert(lbHtml.includes('고마워톡 조종석 <small>V8.2</small>') && lbHtml.includes('🚀 V8.2 375px 실물 미리보기'), 'LandingBuilder.html cockpit badge & hint synced to V8.2');
  assert(!botHtml.includes('id="pe-pin-guide-bar"') && !botHtml.includes('id="btn-pe-pin-toggle"') && !botHtml.includes('pe-inflow-thumb-overlay'), 'Unstable Pin-to-Edit dotted UI & fake semi-transparent thumbnail overlay abolished');

  let syntaxOk = true;
  try {
    new vm.Script(engSrc, { filename: 'RagInterviewEngine.js' });
    new vm.Script(extractMainInlineScript(botHtml), { filename: 'InterviewBot.html' });
    new vm.Script(extractMainInlineScript(lbHtml), { filename: 'LandingBuilder.html' });
  } catch (e) { syntaxOk = false; logs.push('    SyntaxError: ' + e.message); }
  assert(syntaxOk, 'RagInterviewEngine.js, InterviewBot.html & LandingBuilder.html compile cleanly in V8');

  // ── [1] 과제 1: 작업 이력 바 내림차순 정렬 · 제목 중복 제거 · 바깥 클릭 자동 닫힘 ──
  logs.push('\n[1] Task 1: Actor Bar Descending Sort, Zero Duplicate Title & Outside-Click Auto-Close');
  const bot = loadInterviewBotV82Sandbox();
  const camp = buildRichV82Campaign();
  bot.ST.verified = true;
  bot.ST.quota = { tier: 'Pro', limit: 10, used: 2, remaining: 8, allowed: true };
  bot.ST.selfEdit.fileId = 'FILE_V82_TEST';
  bot.ST.selfEdit.campaign = JSON.parse(JSON.stringify(camp));
  bot.ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(camp));
  bot.ST.selfEdit.rowMeta = {
    channelName: '브랜딩포유',
    settingConfirmed: true,
    settingStatus: '결제·세팅요청',
    createdBy: { actorName: '김미향', actorRole: '관리자', at: '2026-12-22 10:00' },
    lastModifiedBy: { actorName: '김정은', actorRole: '마스터', at: '2026-12-23 15:20' },
    confirmedBy: { actorName: '김정은', actorRole: '마스터', at: '2026-12-24 09:40' }
  };
  bot.ST.selfEdit.policy = bot.PartnerEdit.evaluateRevisionPolicy(bot.ST.selfEdit.rowMeta);
  bot.BOT.renderPartnerSelfEditor();
  bot.BOT.renderPartnerTeamActorBar();

  const collapsedHtml = bot.elMap['pe-team-actor-bar'].innerHTML;
  assert(
    collapsedHtml.includes('최근 작업 ·') &&
    collapsedHtml.includes('👑 마스터') &&
    collapsedHtml.includes('김정은') &&
    collapsedHtml.includes('세팅 확정 · 12/24 09:40') &&
    collapsedHtml.includes('이력 ▾'),
    'Collapsed #pe-team-actor-bar shows [최근 작업 · 👑 마스터 김정은 (세팅 확정 · 12/24 09:40)] + [이력 ▾]'
  );

  bot.BOT.togglePartnerTeamActorBar(true);
  const expandedHtml = bot.elMap['pe-team-actor-bar'].innerHTML;
  const idxConf = expandedHtml.indexOf('세팅 확정');
  const idxMod = expandedHtml.indexOf('최근 수정');
  const idxCreate = expandedHtml.indexOf('최초 신청');
  assert(
    expandedHtml.includes('작업 이력 (3건)') &&
    expandedHtml.includes('닫기 ▴') &&
    !expandedHtml.includes('최근 작업 ·') &&
    idxConf > 0 && idxMod > idxConf && idxCreate > idxMod,
    'Expanded #pe-team-actor-bar switches header to [작업 이력 (3건)] + [닫기 ▴] (zero duplicate) and sorts descending (세팅 확정 -> 최근 수정 -> 최초 신청)'
  );

  // Outside click / dropdown change / sheet open / window blur / iframe postMessage auto-close
  bot.dispatchDoc('pointerdown', { target: createMockElement('DIV', 'outside-area') });
  assert(bot.BOT.PE_SIM_STATE.actorExpanded === false, 'Outside document pointerdown automatically closes #pe-team-actor-bar');

  bot.BOT.togglePartnerTeamActorBar(true);
  bot.BOT.goPartnerSimStep('step2_landing');
  assert(bot.BOT.PE_SIM_STATE.actorExpanded === false, 'Top dropdown step switch automatically closes #pe-team-actor-bar');

  bot.BOT.togglePartnerTeamActorBar(true);
  bot.BOT.openSectionEditSheet({ step: 'step2_landing' });
  assert(bot.BOT.PE_SIM_STATE.actorExpanded === false, 'Opening Section Edit Sheet automatically closes #pe-team-actor-bar');
  bot.BOT.closeSectionEditSheet();

  bot.BOT.togglePartnerTeamActorBar(true);
  bot.dispatchWin('blur');
  assert(bot.BOT.PE_SIM_STATE.actorExpanded === false, 'Window blur (iframe tap) automatically closes #pe-team-actor-bar');

  bot.BOT.togglePartnerTeamActorBar(true);
  bot.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_IFRAME_INTERACT' });
  assert(bot.BOT.PE_SIM_STATE.actorExpanded === false, 'Iframe GMT_PARTNER_IFRAME_INTERACT postMessage automatically closes #pe-team-actor-bar');

  // ── [2] 과제 2: ① 고객 유입 실물 #thumb 미러 & 4탭(카톡 | 블로그 | 인스타 | QR) ──
  logs.push('\n[2] Task 2: Step ① Real #thumb Mirror (?thumbOnly=1) & Slim 4-Tab (카톡 | 블로그 | 인스타 | QR)');
  bot.BOT.goPartnerSimStep('step1_inflow');
  assert(
    botHtml.includes('data-inflow-channel="kakao"') &&
    botHtml.includes('data-inflow-channel="blog"') &&
    botHtml.includes('data-inflow-channel="insta"') &&
    botHtml.includes('data-inflow-channel="qr"') &&
    bot.elMap['pe-virtual-link-url'].textContent.includes('app.gomawartalk.co.kr/'),
    'Step ① displays 1-line virtual link bar (app.gomawartalk.co.kr/...) and slim 4 tabs (카톡 | 블로그 | 인스타 | QR)'
  );

  // Kakao tab (default)
  const kkHtml = bot.elMap['pe-inflow-stage'].innerHTML;
  assert(
    kkHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1') &&
    kkHtml.includes('pe-kk-date-capsule') &&
    kkHtml.includes('오전 10:00') &&
    kkHtml.includes('퍼스널 브랜딩 1:1 진단 신청') &&
    kkHtml.includes('app.gomawartalk.co.kr') &&
    !kkHtml.includes('pe-inflow-thumb-overlay'),
    '카톡 tab renders real #thumb mirror iframe, date capsule, right-aligned card & 오전 10:00 (no fake overlay)'
  );

  // Blog tab
  bot.BOT.PE_SIM_STATE.inflowChannel = 'blog';
  bot.BOT.renderPartnerStepInflow();
  const blogHtml = bot.elMap['pe-inflow-stage'].innerHTML;
  assert(
    blogHtml.includes('https://app.gomawartalk.co.kr/') &&
    blogHtml.includes('/content/') &&
    blogHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1') &&
    blogHtml.includes('pe-blog-og-domain') &&
    blogHtml.includes('app.gomawartalk.co.kr'),
    '블로그 tab renders top blue underlined URL + bordered white OG card with real #thumb mirror & green domain'
  );

  // Insta tab (NO thumbnail card!)
  bot.BOT.PE_SIM_STATE.inflowChannel = 'insta';
  bot.BOT.renderPartnerStepInflow();
  const instaHtml = bot.elMap['pe-inflow-stage'].innerHTML;
  assert(
    instaHtml.includes('pe-insta-ring') &&
    instaHtml.includes('data:image/png;base64,') &&
    instaHtml.includes('브랜딩포유') &&
    instaHtml.includes('pe-insta-bio-link') &&
    instaHtml.includes('app.gomawartalk.co.kr/') &&
    !instaHtml.includes('pe-thumb-mirror-iframe') &&
    !instaHtml.includes('thumbOnly=1'),
    '인스타 tab renders gradient ring + real partner logo + brand name + bio + 1-line blue link ONLY (zero thumbnail card)'
  );

  // QR tab
  bot.BOT.PE_SIM_STATE.inflowChannel = 'qr';
  bot.BOT.renderPartnerStepInflow();
  const qrHtml = bot.elMap['pe-inflow-stage'].innerHTML;
  assert(
    qrHtml.includes('pe-qr-brand-logo') &&
    qrHtml.includes('<svg class="pe-client-qr-svg"') &&
    qrHtml.includes('시안 체험용 QR') &&
    !qrHtml.includes('?edit='),
    'QR tab renders brand logo + title + pure client SVG QR mini poster without ?edit= leak'
  );

  // LandingBuilder ?embed=partner_preview&thumbOnly=1 live mirror test
  const lbThumb = loadLandingBuilderThumbOnlySandbox();
  assert(
    lbThumb.LB.IS_PARTNER_THUMB_ONLY === true &&
    lbThumb.doc.body.classList.contains('is-thumb-only') &&
    lbThumb.postedToParent.some(p => p.msg && p.msg.type === 'GMT_PARTNER_PREVIEW_READY' && p.msg.thumbOnly === true),
    'LandingBuilder?embed=partner_preview&thumbOnly=1 initializes in thumbOnly mode and posts READY(thumbOnly:true)'
  );
  lbThumb.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_RENDER', campaign: camp, thumbOnly: true });
  assert(
    lbThumb.elMap['thumb-frame-wrap'].style.width === '286px' &&
    lbThumb.elMap['thumb-frame-wrap'].style.height === String(Math.round(280 * (286 / 500))) + 'px' &&
    lbThumb.postedToParent.some(p => p.msg && p.msg.type === 'GMT_PARTNER_PREVIEW_HEIGHT' && p.msg.thumbOnly === true),
    'LandingBuilder thumbOnly scales 500×280 #thumb to exact card width (286px) and reports thumbOnly height'
  );
  lbThumb.dispatchDocClick();
  assert(
    lbThumb.postedToParent.some(p => p.msg && p.msg.type === 'GMT_PARTNER_THUMB_CLICK') &&
    lbThumb.postedToParent.some(p => p.msg && p.msg.type === 'GMT_PARTNER_IFRAME_INTERACT'),
    'Clicking thumbOnly iframe posts GMT_PARTNER_THUMB_CLICK & GMT_PARTNER_IFRAME_INTERACT to parent'
  );

  // ── [3] 과제 3: 사각지대 제로 구역 수정 바텀시트 + 번호 칩 바구니 ──
  logs.push('\n[3] Task 3: Zero-Blind-Spot Section Edit Bottom Sheet + Numbered Chip Tray');
  // Check step-synced button labels & post-setting 0-edit pressure-free rule
  bot.BOT.goPartnerSimStep('step1_inflow');
  const lbl1 = bot.elMap['btn-pe-section-edit'].textContent;
  const ctaHiddenPost0 = bot.elMap['btn-pe-smart-cta'].hidden;
  bot.BOT.goPartnerSimStep('step2_landing');
  const lbl2 = bot.elMap['btn-pe-section-edit'].textContent;
  bot.BOT.goPartnerSimStep('step3_form');
  const lbl3 = bot.elMap['btn-pe-section-edit'].textContent;
  bot.BOT.goPartnerSimStep('step4_series');
  const lbl4 = bot.elMap['btn-pe-section-edit'].textContent;
  assert(
    lbl1 === '✏️ 썸네일·제목 수정' &&
    lbl2 === '✏️ 신청페이지 수정' &&
    lbl3 === '✏️ 신청폼 수정' &&
    lbl4 === '✏️ 메시지 수정' &&
    ctaHiddenPost0 === true &&
    !(lbl1 + lbl2 + lbl3 + lbl4).includes('1회 차감'),
    'Bottom single edit button syncs labels across steps ①~④ without (1회 차감) and hides black CTA at post-setting 0 edits'
  );

  // ① 고객 유입 시트: 사진 + 썸네일 문구 + 30자 기본 제목 + 설명 + 버튼명 -> 적용 & #thumb 미러 반영
  bot.BOT.goPartnerSimStep('step1_inflow');
  bot.BOT.PE_SIM_STATE.inflowChannel = 'kakao';
  bot.BOT.renderPartnerStepInflow();
  bot.ST.selfEdit.thumbMirrorReady = true;
  bot.BOT.openSectionEditSheet({ step: 'step1_inflow' });
  const sheet1Html = bot.elMap['pe-section-sheet-body'].innerHTML;
  assert(
    sheet1Html.includes('data-sheet-pick-photo="thumb"') &&
    sheet1Html.includes('landing.thumb_badge') &&
    sheet1Html.includes('landing.thumb_headline') &&
    sheet1Html.includes('landing.admin_title') &&
    sheet1Html.includes('data-sheet-counter="landing.admin_title"') &&
    sheet1Html.includes('landing.description') &&
    sheet1Html.includes('landing.apply_btn_text'),
    'Step ① sheet provides all fields (thumb photo, badge, headline, 30-char admin_title counter, desc, apply_btn_text)'
  );
  bot.BOT.PE_SHEET_STATE.pendingValues['landing.admin_title'] = '123456789012345678901234567890OVERFLOW';
  bot.BOT.PE_SHEET_STATE.pendingValues['landing.thumb_headline'] = '새로운 썸네일 빅타이틀';
  bot.BOT.PE_SHEET_STATE.pendingPhotos['thumb'] = 'data:image/jpeg;base64,NEW_THUMB_PHOTO';
  bot.BOT.applySectionEditSheet();
  const liveAfterS1 = bot.BOT.buildLivePartnerPreviewCampaign();
  assert(
    liveAfterS1.tab1_landing.admin_title === '123456789012345678901234567890' &&
    liveAfterS1.tab1_basic_settings.thumbnail_500x280.headline === '새로운 썸네일 빅타이틀' &&
    bot.thumbIframePosted.some(p => p.msg && p.msg.type === 'GMT_PARTNER_PREVIEW_RENDER' && p.msg.thumbOnly === true && p.msg.campaign.tab1_basic_settings.thumbnail_500x280.headline === '새로운 썸네일 빅타이틀'),
    'Applying Step ① sheet clamps 30-char title, updates thumb headline/photo & posts GMT_PARTNER_PREVIEW_RENDER to #thumb mirror'
  );

  // ② 신청페이지 시트: 1단~5단 퀵탭 + 4단 배지 3중 경로 + 🎨 아이콘·디자인 요청 메모
  bot.BOT.goPartnerSimStep('step2_landing');
  bot.ST.selfEdit.mirrorReady = true;
  bot.BOT.openSectionEditSheet({ step: 'step2_landing', blockStep: 4 });
  const sheet2SubHtml = bot.elMap['pe-section-sheet-subtabs'].innerHTML;
  const sheet2BodyHtml = bot.elMap['pe-section-sheet-body'].innerHTML;
  assert(
    sheet2SubHtml.includes('1단') && sheet2SubHtml.includes('5단') &&
    sheet2BodyHtml.includes('data-sheet-pick-photo="block4"') &&
    sheet2BodyHtml.includes('landing.block4.profile_badges') &&
    sheet2BodyHtml.includes('landing.block4.rec1_title') &&
    sheet2BodyHtml.includes('아이콘·디자인 변경 요청'),
    'Step ② sheet provides 1~5단 quick tabs, 4단 photo/badges/rec cards, and 🎨 icon/design request memo'
  );
  bot.BOT.PE_SHEET_STATE.pendingValues['landing.block4.profile_badges'] = '대한민국 1위 브랜딩 강사\n누적 컨설팅 500건';
  bot.BOT.PE_SHEET_STATE.pendingValues['memo.design'] = '2단 아이콘을 체크마크에서 별 모양으로 바꿔주세요';
  bot.BOT.applySectionEditSheet();
  const liveAfterS2 = bot.BOT.buildLivePartnerPreviewCampaign();
  assert(
    liveAfterS2.tab1_landing.section4_trust.profile.badges[0] === '대한민국 1위 브랜딩 강사' &&
    liveAfterS2.tab2_landing_content.blocks_1000px[3].profile.badges[0] === '대한민국 1위 브랜딩 강사' &&
    liveAfterS2.tab2_landing_content.blocks_1000px[3].profile_badges[0] === '대한민국 1위 브랜딩 강사' &&
    bot.elMap['pe-additional-memo'].value.includes('[아이콘·디자인 요청] 2단 아이콘을 체크마크에서 별 모양으로 바꿔주세요'),
    'Applying Step ② sheet updates 4단 badges across all 3 JSON paths & merges design request into partnerRevisionMemo'
  );

  // ③ 신청폼 시트: 문항/보기 수정(TAG 보존) + 문항 추가/삭제 메모
  bot.BOT.openSectionEditSheet({ step: 'step3_form' });
  const sheet3Html = bot.elMap['pe-section-sheet-body'].innerHTML;
  assert(
    sheet3Html.includes('form.form_title') &&
    sheet3Html.includes('form.questions.0.question_text') &&
    sheet3Html.includes('form.questions.0.options.0') &&
    sheet3Html.includes('문항 추가·삭제 요청'),
    'Step ③ sheet provides form title, guide, questions/options & add/delete question memo'
  );
  bot.BOT.PE_SHEET_STATE.pendingValues['form.questions.0.options.0'] = '예비 창업자 (준비 중)';
  bot.BOT.applySectionEditSheet();
  const liveAfterS3 = bot.BOT.buildLivePartnerPreviewCampaign();
  assert(
    liveAfterS3.tab3_application_form.questions[0].options[0].answer_text === '예비 창업자 (준비 중)' &&
    liveAfterS3.tab3_application_form.questions[0].options[0].actions_after_save[0].value === 'STAGE_PRE',
    'Step ③ option text edit preserves underlying TAG/SHEET actions intact'
  );

  // ④ 메시지 시트: 신청직후|간격발송|날짜발송 서브탭 + 변수 편집 + 고정 문구 변경 요청 메모
  bot.BOT.openSectionEditSheet({ step: 'step4_series', seriesTab: 'instant' });
  const sheet4Html = bot.elMap['pe-section-sheet-body'].innerHTML;
  assert(
    bot.elMap['pe-section-sheet-subtabs'].innerHTML.includes('신청직후') &&
    bot.elMap['pe-section-sheet-subtabs'].innerHTML.includes('간격발송') &&
    bot.elMap['pe-section-sheet-subtabs'].innerHTML.includes('날짜발송') &&
    sheet4Html.includes('alimtalk.tab3.안내제목') &&
    sheet4Html.includes('이 메시지 변경 요청 메모'),
    'Step ④ sheet provides 3 series subtabs, #{변수} inputs & locked-template change request memo'
  );
  bot.BOT.closeSectionEditSheet();

  // 번호 칩 바구니 확인 & 개별 × 원복 + 번호 재정렬
  const trayBeforeUndo = bot.elMap['pe-edit-chip-tray'].innerHTML;
  const countBeforeUndo = bot.BOT.PE_PIN_STATE.order.length;
  assert(
    bot.elMap['pe-edit-chip-tray'].hidden === false &&
    trayBeforeUndo.includes('① 기본 제목') &&
    trayBeforeUndo.includes('4단 배지') &&
    trayBeforeUndo.includes('아이콘·디자인 메모') &&
    bot.elMap['btn-pe-smart-cta'].textContent === '수정 요청하기 (' + countBeforeUndo + '곳)' &&
    !bot.elMap['btn-pe-smart-cta'].textContent.includes('1회 차감'),
    'Numbered chip tray lists all edits & memos, and CTA displays [수정 요청하기 (N곳)] without (1회 차감)'
  );
  bot.BOT.undoPinEdit('landing.admin_title');
  const liveAfterTitleUndo = bot.BOT.buildLivePartnerPreviewCampaign();
  assert(
    liveAfterTitleUndo.tab1_landing.admin_title === '퍼스널 브랜딩 1:1 진단 신청' &&
    bot.BOT.PE_PIN_STATE.order.length === countBeforeUndo - 1 &&
    bot.elMap['pe-edit-chip-tray'].innerHTML.includes('① 썸네일 문구'),
    'Clicking × on chip ① reverts ONLY admin_title to original and renumbers remaining chips from ①'
  );

  // ── [4] 과제 4: ② 신청페이지 ↔ ③ 신청폼 동일 모바일 프레임 UI 일체화 ──
  logs.push('\n[4] Task 4: Step ② ↔ Step ③ Unified Mobile Frame & Dim Overlay Form Modal');
  bot.BOT.goPartnerSimStep('step3_form');
  const step3Html = bot.elMap['pe-step-form'].innerHTML;
  assert(
    step3Html.includes('id="pe-form-phone-frame"') &&
    step3Html.includes('class="pe-unified-phone-frame"') &&
    step3Html.includes('id="pe-form-app-header"') &&
    step3Html.includes('pe-unified-app-logo') &&
    step3Html.includes('브랜딩포유') &&
    step3Html.includes('pe-unified-app-profile') &&
    step3Html.includes('pe-form-dim-stage') &&
    step3Html.includes('id="pe-native-form-modal"') &&
    step3Html.includes('취소') &&
    step3Html.includes('제출하기') &&
    botHtml.includes('rgba(15, 23, 42, 0.52)'),
    'Step ③ renders inside identical unified mobile frame (.pe-unified-phone-frame + brand header [logo] brand + profile icon + 0.52 dim overlay + native white modal)'
  );

  // ── [5] 과제 5: ④ 메시지 시리즈 IMMEDIATE 분리 · 순차 타임워프 · 말풍선 유형 · 영문 상수 0건 · #{이름} 치환 ──
  logs.push('\n[5] Task 5: Step ④ IMMEDIATE Separation, Sequential Timewarp, Bubble Types, Zero English Constants & #{이름} Substitution');
  const counts = bot.BOT.getSeriesConfigCounts(camp);
  assert(
    counts.intervalCount === 3 &&
    counts.intervalItems.every(it => String(it.msg.timing || '').toUpperCase() !== 'IMMEDIATE'),
    'getSeriesConfigCounts strictly excludes IMMEDIATE from 간격발송 (count=3, never 4)'
  );

  bot.BOT.goPartnerSimStep('step4_series');
  const s4InstantHtml = bot.elMap['pe-step-series'].innerHTML;
  assert(
    s4InstantHtml.includes('⏱ 간격발송 (3)') &&
    s4InstantHtml.includes('📅 날짜발송 (2)') &&
    s4InstantHtml.includes('알림톡 도착') &&
    s4InstantHtml.includes('홍길동님, 신청이 정상 접수되었습니다.') &&
    !s4InstantHtml.includes('#{이름}') &&
    !s4InstantHtml.includes('IMMEDIATE'),
    'Step ④ 신청직후 shows exact badge counts (간격발송 (3), 날짜발송 (2)), yellow 알림톡 도착, 홍길동 substituted, 0 IMMEDIATE'
  );

  // Entering 간격발송 reveals ONLY 1st follow-up message sequentially (NOT all 3 at once!)
  bot.BOT.goPartnerSeriesStage('interval', { fromAuto: false, skipTimewarp: false });
  const s4Int0Html = bot.elMap['pe-step-series'].innerHTML;
  assert(
    bot.BOT.PE_SIM_STATE.seriesStepCursor === 0 &&
    bot.elMap['pe-series-tw-title'].textContent === '🌙 하루가 지났습니다 · 1일 뒤 오전 09:00' &&
    s4Int0Html.includes('data-series-msg-idx="0" data-bubble-kind="alimtalk"') &&
    s4Int0Html.includes('알림톡 도착') &&
    s4Int0Html.includes('1일 뒤 · 오전 09:00') &&
    s4Int0Html.includes('홍길동님,') &&
    !s4Int0Html.includes('data-series-msg-idx="1"') &&
    !s4Int0Html.includes('캐로셀') &&
    s4Int0Html.includes('다음 메시지 보기 (2/3) ▶'),
    'Entering 간격발송 triggers timewarp (🌙 하루가 지났습니다 · 1일 뒤 오전 09:00), renders ONLY 1st ALIMTALK bubble (no fake carousel), and shows [다음 메시지 보기 (2/3) ▶]'
  );

  // Advance to 2nd message (BRAND_CAROUSEL -> horizontal swipe carousel)
  bot.BOT.advancePartnerSeriesMessage({ fromAuto: false });
  const s4Int1Html = bot.elMap['pe-step-series'].innerHTML;
  assert(
    bot.BOT.PE_SIM_STATE.seriesStepCursor === 1 &&
    bot.elMap['pe-series-tw-title'].textContent === '🌙 3일이 지났습니다 · 3일 뒤 오전 09:00' &&
    s4Int1Html.includes('data-series-msg-idx="0"') &&
    s4Int1Html.includes('data-series-msg-idx="1" data-bubble-kind="carousel"') &&
    s4Int1Html.includes('사례 1: 전환율 3배') &&
    s4Int1Html.includes('사례 2: 객단가 2배') &&
    s4Int1Html.includes('홍길동님 실제 성공 사례') &&
    !s4Int1Html.includes('data-series-msg-idx="2"'),
    'Advancing to 2nd message triggers 3-day timewarp and accumulates BRAND_CAROUSEL swipe track sequentially'
  );

  // Advance to 3rd message (FREE_FRIENDTALK -> single ad bubble '(광고) 브랜딩포유')
  bot.BOT.advancePartnerSeriesMessage({ fromAuto: false });
  const s4Int2Html = bot.elMap['pe-step-series'].innerHTML;
  assert(
    bot.BOT.PE_SIM_STATE.seriesStepCursor === 2 &&
    bot.elMap['pe-series-tw-title'].textContent === '🌙 7일이 지났습니다 · 7일 뒤 오전 10:00' &&
    s4Int2Html.includes('data-series-msg-idx="2" data-bubble-kind="ad_single"') &&
    s4Int2Html.includes('(광고) 브랜딩포유') &&
    s4Int2Html.includes('무료수신거부') &&
    !/\b(IMMEDIATE|AFTER_1_DAY|AFTER_3_DAYS_0900|AFTER_7_DAYS_1000)\b/.test(s4Int2Html) &&
    !s4Int2Html.includes('#{이름}') && !s4Int2Html.includes('#{고객명}'),
    'Advancing to 3rd message renders single ad bubble [(광고) 브랜딩포유], zero English timing constants, zero raw #{이름}/#{고객명}'
  );

  // [전체 한눈에] toggle & 날짜발송 Korean date formatting (12월 24일(목) 오전 10:00)
  bot.BOT.goPartnerSeriesStage('date', { fromAuto: false, skipTimewarp: false });
  const s4Date0Html = bot.elMap['pe-step-series'].innerHTML;
  assert(
    s4Date0Html.includes('12월 24일(목) 오전 10:00') &&
    !s4Date0Html.includes('data-series-msg-idx="1"') &&
    s4Date0Html.includes('전체 한눈에'),
    '날짜발송 formats Korean date/day-of-week (12월 24일(목) 오전 10:00), plays sequentially, and offers [전체 한눈에] toggle'
  );
  bot.BOT.togglePartnerSeriesShowAll(true);
  const s4DateAllHtml = bot.elMap['pe-step-series'].innerHTML;
  assert(
    s4DateAllHtml.includes('data-series-msg-idx="0"') &&
    s4DateAllHtml.includes('data-series-msg-idx="1"') &&
    s4DateAllHtml.includes('12월 26일(토) 오후 02:30'),
    'Toggling [전체 한눈에] displays all date messages at once with Korean date formatting'
  );

  logs.push('\n=== V8.2 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V8.2 TEST CRASH:', err);
  process.exit(1);
});
