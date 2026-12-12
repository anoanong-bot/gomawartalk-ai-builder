/**
 * tests/test_v66_loading_titles_scrollsync.js
 * 고마워톡 V6.6 파트너 시안 화면 Pro 업그레이드 카드 비노출 + 초기 로딩바 전환 +
 * '썸네일/신청페이지' 공통 타이틀 + 보기↔수정 동일 영역 스크롤 동기화 전수 검증 스위트
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const backendSrc = fs.readFileSync(path.join(ROOT, 'Backend_Proxy.gs'), 'utf8');
const magnifierSrc = fs.readFileSync(path.join(ROOT, 'Sheet_ControlTower_Magnifier.gs'), 'utf8');
const botHtml = fs.readFileSync(path.join(ROOT, 'InterviewBot.html'), 'utf8');
const lbHtml = fs.readFileSync(path.join(ROOT, 'LandingBuilder.html'), 'utf8');
const ragSrc = fs.readFileSync(path.join(ROOT, 'engines', 'RagInterviewEngine.js'), 'utf8');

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

function extractMainInlineScript(htmlStr) {
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let best = '';
  let m;
  while ((m = re.exec(htmlStr)) !== null) {
    if (m[1].length > best.length) best = m[1];
  }
  return best;
}

function createSampleCampaignJson() {
  return {
    meta: { brand_name: '청라미소치과', landing_style: 'empathy_story', design_theme: 'soft_card' },
    partner_info: { channel_name: '청라미소치과', owner_name: '김원장', industry_label: '치과' },
    tab1_basic_settings: {
      channel_name: '청라미소치과',
      title_30chars: '겨울 임플란트 정밀 상담',
      description: '전문의 1:1 정밀 진단 안내',
      apply_btn_text: '무료 상담 신청',
      thumbnail_500x280: { badge: '겨울 혜택', headline: '통증 부담 낮춘 진단', subtext: '전문의 1:1 상담' }
    },
    tab1_landing: { admin_title: '겨울 임플란트 정밀 상담', landing_style: 'empathy_story' },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'hero', tag: '겨울 혜택', title: '통증 부담 낮춘 진단', subtitle: '전문의 1:1 상담' },
        { step: 2, type: 'pain', title: '이런 고민 있으신가요?', items: ['통증이 걱정돼요', '비용이 막막해요', '기간이 궁금해요'] },
        { step: 3, type: 'solution', title: '3단계 안심 진료', points: ['정밀 촬영', '맞춤 계획', '사후 관리'] },
        { step: 4, type: 'trust', title: '전문의 직접 진료', profile: { name: '김원장', role: '대표원장', badges: ['전문의'], bio: '15년 경력', quote: '정직하게 진료합니다' } },
        { step: 5, type: 'cue', notice: '3초 간편 신청', arrow_text: '아래 버튼으로 신청하세요' }
      ]
    },
    tab3_application_form: {
      is_active: true,
      form_title: '간편 상담 신청',
      form_guide_text: '편하신 내용을 골라주세요.',
      questions: [
        { question_text: '가장 고민되는 부위는?', options: [{ answer_text: '어금니 임플란트' }, { answer_text: '앞니 심미치료' }] },
        { question_text: '희망 내원 시기는?', options: [{ answer_text: '이번 주' }, { answer_text: '다음 주' }] }
      ]
    },
    tab3_first_alimtalk: {
      template_id: 'TPL_001',
      template_header: '상담 접수 완료',
      template_body: '#{이름}님, #{안내제목} 신청이 접수되었습니다.',
      variables: { '안내제목': '겨울 임플란트 정밀 상담' },
      buttons: [{ name: '오시는 길' }]
    },
    tab4_interval_messages: {
      sequence: [
        {
          timing: 'AFTER_1_DAY_1000',
          template_type: 'ALIMTALK',
          branches: [
            { condition_desc: '공통', template_header: 'D+1 안내', template_body: '#{이름}님, #{혜택안내} 확인하세요.', variables: { '혜택안내': '정밀 진단권' } }
          ]
        },
        {
          timing: 'AFTER_3_DAYS_1400',
          template_type: 'ALIMTALK',
          branches: [
            { condition_desc: '공통', template_header: 'D+3 안내', template_body: '#{이름}님, #{후기안내} 읽어보세요.', variables: { '후기안내': '치료 사례집' } }
          ]
        }
      ]
    },
    tab5_date_messages: []
  };
}

function createMockElement(tag, id, opts) {
  const o = opts || {};
  const attrs = Object.assign({}, o.attrs || {});
  const listeners = {};
  const classSet = new Set(o.classes || []);
  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    id: id || '',
    value: o.value || '',
    textContent: o.textContent || '',
    innerHTML: o.innerHTML || '',
    hidden: !!o.hidden,
    disabled: false,
    open: !!o.open,
    scrollTop: 0,
    scrollHeight: o.scrollHeight || 1600,
    clientHeight: o.clientHeight || 600,
    clientWidth: o.clientWidth || 375,
    dataset: Object.assign({}, o.dataset || {}),
    style: {
      setProperty(k, v) { this[k] = v; },
      removeProperty(k) { delete this[k]; },
      getPropertyValue(k) { return this[k] || ''; }
    },
    classList: {
      add: (...cs) => cs.forEach(c => classSet.add(c)),
      remove: (...cs) => cs.forEach(c => classSet.delete(c)),
      toggle: (c, f) => {
        if (f === undefined) {
          if (classSet.has(c)) { classSet.delete(c); return false; }
          classSet.add(c); return true;
        }
        if (f) classSet.add(c); else classSet.delete(c);
        return !!f;
      },
      contains: c => classSet.has(c)
    },
    get className() { return Array.from(classSet).join(' '); },
    set className(v) {
      classSet.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach(c => classSet.add(c));
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k] !== undefined ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    removeEventListener() {},
    scrollTo(arg1, arg2) {
      if (typeof arg1 === 'object' && arg1 !== null) {
        el.scrollTop = Math.max(0, Number(arg1.top) || 0);
      } else {
        el.scrollTop = Math.max(0, Number(arg2) || 0);
      }
    },
    closest() { return null; },
    querySelector(sel) {
      if (typeof el._querySelector === 'function') return el._querySelector(sel);
      return null;
    },
    querySelectorAll(sel) {
      if (typeof el._querySelectorAll === 'function') return el._querySelectorAll(sel);
      return [];
    },
    getBoundingClientRect() {
      if (typeof el._getRect === 'function') return el._getRect();
      return { top: 0, left: 0, width: 375, height: 100, bottom: 100 };
    }
  };
  return el;
}

function bootLandingBuilderEmbedSandbox() {
  const posted = [];
  const elMap = {};
  const proCardEl = createMockElement('DIV', 'tab1-pro-upgrade-card', { classes: ['card', 'tab1-pro-upgrade-card'] });
  const lblNodes = [createMockElement('DIV', ''), createMockElement('DIV', '')];
  const commonTitleThumb = createMockElement('DIV', 'pe-preview-title-thumb', {
    classes: ['pe-common-section-title', 'is-thumb'],
    attrs: { 'data-pe-anchor': 'thumb' },
    textContent: '썸네일'
  });
  commonTitleThumb._getRect = () => ({ top: 4, height: 28, bottom: 32, width: 359 });
  const commonTitleLanding = createMockElement('DIV', 'pe-preview-title-landing', {
    classes: ['pe-common-section-title', 'is-landing'],
    attrs: { 'data-pe-anchor': 'landing' },
    textContent: '신청페이지'
  });
  commonTitleLanding._getRect = () => ({ top: 254, height: 28, bottom: 282, width: 359 });
  const thumbFrameEl = createMockElement('DIV', 'thumb-frame-wrap');
  thumbFrameEl._getRect = () => ({ top: 40, height: 201, bottom: 241, width: 359 });
  const thumbEl = createMockElement('DIV', 'thumb');
  const lcEl = createMockElement('DIV', 'lc');
  const lzEl = createMockElement('DIV', 'lz');
  const tab1El = createMockElement('DIV', 'tab1');
  tab1El._getRect = () => ({ top: 0, height: 2150, bottom: 2150, width: 375 });
  const mainEl = createMockElement('MAIN', 'main', { scrollHeight: 2160 });

  const blockEls = {
    1: createMockElement('SECTION', '', { attrs: { 'data-block-step': '1' } }),
    2: createMockElement('SECTION', '', { attrs: { 'data-block-step': '2' } }),
    3: createMockElement('SECTION', '', { attrs: { 'data-block-step': '3' } }),
    4: createMockElement('SECTION', '', { attrs: { 'data-block-step': '4' } }),
    5: createMockElement('SECTION', '', { attrs: { 'data-block-step': '5' } })
  };
  blockEls[1]._getRect = () => ({ top: 290, height: 340, bottom: 630, width: 359 });
  blockEls[2]._getRect = () => ({ top: 650, height: 360, bottom: 1010, width: 359 });
  blockEls[3]._getRect = () => ({ top: 1030, height: 420, bottom: 1450, width: 359 });
  blockEls[4]._getRect = () => ({ top: 1470, height: 390, bottom: 1860, width: 359 });
  blockEls[5]._getRect = () => ({ top: 1880, height: 260, bottom: 2140, width: 359 });

  [proCardEl, commonTitleThumb, commonTitleLanding, thumbFrameEl, thumbEl, lcEl, lzEl, tab1El, mainEl].forEach(e => {
    if (e.id) elMap[e.id] = e;
  });

  const docEl = createMockElement('HTML', 'html-root', { clientWidth: 375 });
  const bodyEl = createMockElement('BODY', 'body-root', { scrollHeight: 2160 });
  const winListeners = {};
  let roCallback = null;

  const docObj = {
    documentElement: docEl,
    body: bodyEl,
    readyState: 'complete',
    getElementById: id => elMap[id] || null,
    querySelector: sel => {
      if (sel && sel.startsWith('#') && !sel.includes(' ')) {
        const id = sel.slice(1);
        return elMap[id] || (elMap[id] = createMockElement('DIV', id));
      }
      const mBlock = sel && sel.match(/data-block-step="(\d)"/);
      if (mBlock) return blockEls[Number(mBlock[1])] || null;
      if (sel && sel.includes('data-pe-anchor="thumb"')) return commonTitleThumb;
      if (sel && sel.includes('data-pe-anchor="landing"')) return commonTitleLanding;
      return null;
    },
    querySelectorAll: sel => {
      if (sel && sel.includes('#tab1-pro-upgrade-card')) return lblNodes.concat([proCardEl]);
      if (sel && sel.includes('.embed-preview-section-lbl')) return lblNodes;
      if (sel && sel.includes('.pe-common-section-title')) return [commonTitleThumb, commonTitleLanding];
      return [];
    },
    addEventListener() {},
    createElement: tag => {
      const el = createMockElement(tag, '');
      if (String(tag || '').toLowerCase() === 'canvas') {
        const grad = { addColorStop() {} };
        const ctx = new Proxy({
          createLinearGradient: () => grad,
          createRadialGradient: () => grad,
          measureText: () => ({ width: 20 }),
          getImageData: () => ({ data: new Uint8ClampedArray(16) })
        }, {
          get(target, prop) {
            if (prop in target) return target[prop];
            return () => {};
          }
        });
        el.getContext = () => ctx;
        el.toDataURL = () => 'data:image/png;base64,iVBORw0KGgo=';
      }
      return el;
    }
  };

  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Map, Set,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout: (fn) => { return 0; },
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: () => {},
    location: { origin: 'https://anoanong-bot.github.io', protocol: 'https:', search: '?embed=partner_preview', href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/LandingBuilder.html?embed=partner_preview' },
    document: docObj,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    ResizeObserver: function MockRO(cb) { roCallback = cb; this.observe = () => {}; this.disconnect = () => {}; },
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.innerWidth = 375;
  sandbox.scrollY = 0;
  sandbox.parent = { postMessage: (msg, origin) => posted.push({ msg, origin }) };
  sandbox.addEventListener = (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); };

  vm.createContext(sandbox);
  vm.runInContext(extractMainInlineScript(lbHtml), sandbox);
  return { sandbox, posted, elMap, proCardEl, lblNodes, commonTitleThumb, commonTitleLanding, bodyEl, docEl, triggerResizeObserver: () => { if (roCallback) roCallback(); } };
}

function bootInterviewBotSandbox(mockCampaign) {
  const elMap = {};
  const viewport = createMockElement('MAIN', 'stage-viewport', { scrollHeight: 2600, clientHeight: 600 });
  viewport._getRect = () => ({ top: 60, height: 600, bottom: 660, width: 375 });
  elMap['stage-viewport'] = viewport;

  const topBar = createMockElement('DIV', 'pe-top-control-bar');
  topBar._getRect = () => ({ top: 60, height: 50, bottom: 110, width: 375 });
  elMap['pe-top-control-bar'] = topBar;

  const iframe = createMockElement('IFRAME', 'pe-landing-mirror-iframe', { classes: ['pe-mirror-iframe', 'is-loading'] });
  const iframePosted = [];
  iframe.contentWindow = { postMessage: (msg, origin) => iframePosted.push({ msg, origin }) };
  // Iframe starts at contentY = 60 inside #stage-viewport
  iframe._getRect = () => ({ top: 60 + 60 - viewport.scrollTop, height: 2150, width: 375 });
  elMap['pe-landing-mirror-iframe'] = iframe;

  const loadingEl = createMockElement('DIV', 'pe-mirror-loading');
  const loadingLbl = createMockElement('SPAN', 'pe-mirror-loading-label');
  const loadingPct = createMockElement('SPAN', 'pe-mirror-loading-pct');
  const loadingBar = createMockElement('DIV', 'pe-mirror-loading-bar');
  const loadingFill = createMockElement('DIV', 'pe-mirror-loading-fill');
  elMap['pe-mirror-loading'] = loadingEl;
  elMap['pe-mirror-loading-label'] = loadingLbl;
  elMap['pe-mirror-loading-pct'] = loadingPct;
  elMap['pe-mirror-loading-bar'] = loadingBar;
  elMap['pe-mirror-loading-fill'] = loadingFill;

  // Dynamic Tab 1 edit anchor mocks (contentY coordinates inside #stage-viewport)
  const editAnchorsContentY = {
    thumbTitle: { y: 62, h: 28, key: 'thumb', tag: 'DIV', id: 'pe-edit-title-thumb' },
    thumbCard: { y: 98, h: 200, key: 'thumb', tag: 'DETAILS', open: true },
    landingTitle: { y: 312, h: 28, key: 'landing', tag: 'DIV', id: 'pe-edit-title-landing' },
    block1: { y: 348, h: 170, key: 'block1', tag: 'DETAILS', open: false },
    block2: { y: 528, h: 170, key: 'block2', tag: 'DETAILS', open: false },
    block3: { y: 708, h: 180, key: 'block3', tag: 'DETAILS', open: false },
    block4: { y: 898, h: 220, key: 'block4', tag: 'DETAILS', open: false },
    block5: { y: 1128, h: 150, key: 'block5', tag: 'DETAILS', open: false },
    photos: { y: 1290, h: 260, key: 'photos', tag: 'DIV' }
  };
  const editAnchorNodes = {};
  Object.keys(editAnchorsContentY).forEach(k => {
    const cfg = editAnchorsContentY[k];
    const nd = createMockElement(cfg.tag, cfg.id || '', { attrs: { 'data-pe-edit-anchor': cfg.key }, open: !!cfg.open });
    nd._getRect = () => ({ top: 60 + cfg.y - viewport.scrollTop, height: cfg.h, bottom: 60 + cfg.y + cfg.h - viewport.scrollTop, width: 355 });
    editAnchorNodes[k] = nd;
    if (cfg.id) elMap[cfg.id] = nd;
  });

  // Tab 2 & Tab 4 anchor mocks
  const tab2PrevNodes = [
    Object.assign(createMockElement('DIV', '', { attrs: { 'data-pe-preview-anchor': 'form_head' } }), { _getRect: () => ({ top: 60 + 60 - viewport.scrollTop, height: 120, bottom: 60 + 180 - viewport.scrollTop }) }),
    Object.assign(createMockElement('DIV', '', { attrs: { 'data-pe-preview-anchor': 'form_q_0' } }), { _getRect: () => ({ top: 60 + 200 - viewport.scrollTop, height: 160, bottom: 60 + 360 - viewport.scrollTop }) }),
    Object.assign(createMockElement('DIV', '', { attrs: { 'data-pe-preview-anchor': 'form_q_1' } }), { _getRect: () => ({ top: 60 + 380 - viewport.scrollTop, height: 160, bottom: 60 + 540 - viewport.scrollTop }) })
  ];
  const tab2EditNodes = [
    Object.assign(createMockElement('DIV', '', { attrs: { 'data-pe-edit-anchor': 'form_head' } }), { _getRect: () => ({ top: 60 + 60 - viewport.scrollTop, height: 180, bottom: 60 + 240 - viewport.scrollTop }) }),
    Object.assign(createMockElement('DIV', '', { attrs: { 'data-pe-edit-anchor': 'form_q_0' } }), { _getRect: () => ({ top: 60 + 250 - viewport.scrollTop, height: 220, bottom: 60 + 470 - viewport.scrollTop }) }),
    Object.assign(createMockElement('DIV', '', { attrs: { 'data-pe-edit-anchor': 'form_q_1' } }), { _getRect: () => ({ top: 60 + 480 - viewport.scrollTop, height: 220, bottom: 60 + 700 - viewport.scrollTop }) })
  ];
  const tab4PrevNodes = [
    Object.assign(createMockElement('DIV', '', { attrs: { 'data-pe-preview-anchor': 'alim_0' } }), { _getRect: () => ({ top: 60 + 60 - viewport.scrollTop, height: 240, bottom: 60 + 300 - viewport.scrollTop }) }),
    Object.assign(createMockElement('DIV', '', { attrs: { 'data-pe-preview-anchor': 'alim_1' } }), { _getRect: () => ({ top: 60 + 320 - viewport.scrollTop, height: 240, bottom: 60 + 560 - viewport.scrollTop }) })
  ];
  const tab4EditNodes = [
    Object.assign(createMockElement('DIV', '', { attrs: { 'data-pe-edit-anchor': 'alim_0' } }), { _getRect: () => ({ top: 60 + 60 - viewport.scrollTop, height: 300, bottom: 60 + 360 - viewport.scrollTop }) }),
    Object.assign(createMockElement('DIV', '', { attrs: { 'data-pe-edit-anchor': 'alim_1' } }), { _getRect: () => ({ top: 60 + 380 - viewport.scrollTop, height: 300, bottom: 60 + 680 - viewport.scrollTop }) })
  ];

  const baseIds = [
    'mobile-shell', 'auth-gate', 'consult-app', 'quota-blocked-gate', 'stage-hub', 'stage-self-edit',
    'kgm-chat-header', 'hdr-process-nav', 'hdr-bottom-gauge', 'btn-top-campaign-hub',
    'pe-forbidden-wrap', 'pe-editor-body', 'pe-tab-select', 'pe-mode-switch',
    'btn-pe-mode-preview', 'btn-pe-mode-edit', 'pe-mirror-wrap',
    'pe-preview-tab1', 'pe-edit-tab1', 'pe-sec-landing', 'pe-sec-photos',
    'pe-preview-tab2', 'pe-edit-tab2', 'pe-sec-form',
    'pe-preview-tab3', 'pe-edit-tab3', 'pe-sec-alim-tab3',
    'pe-preview-tab4', 'pe-edit-tab4', 'pe-sec-alim-tab4',
    'pe-preview-tab5', 'pe-edit-tab5', 'pe-sec-alim-tab5',
    'pe-memo-accordion', 'btn-pe-memo-toggle', 'pe-memo-acc-body', 'pe-memo-written-badge',
    'pe-additional-memo', 'pe-bottom-action-bar', 'btn-pe-smart-cta',
    'pe-paid-confirm-modal', 'pe-modal-title', 'pe-modal-desc', 'btn-pe-modal-confirm', 'btn-pe-modal-cancel',
    'hub-card-list', 'hub-past-wrap', 'btn-hub-toggle-past', 'hub-past-list', 'hub-team-pill',
    'quota-badge', 'quota-sub-hint', 'kakao-auth-overlay', 'kakao-auth-title'
  ];
  baseIds.forEach(id => { if (!elMap[id]) elMap[id] = createMockElement('DIV', id); });
  elMap['btn-pe-mode-preview'].dataset.mode = 'preview';
  elMap['btn-pe-mode-edit'].dataset.mode = 'edit';

  // Wire anchor queries on panes
  elMap['pe-edit-tab1']._querySelectorAll = sel => {
    if (sel === '[data-pe-edit-anchor]') return Object.values(editAnchorNodes);
    return [];
  };
  elMap['pe-edit-tab1']._querySelector = sel => {
    const mDet = sel && sel.match(/details\[data-pe-edit-anchor="([^"]+)"\]/);
    if (mDet) {
      const k = mDet[1] === 'thumb' ? 'thumbCard' : mDet[1];
      return editAnchorNodes[k] || null;
    }
    const mAny = sel && sel.match(/\[data-pe-edit-anchor="([^"]+)"\]/);
    if (mAny) {
      if (mAny[1] === 'thumb') return editAnchorNodes.thumbTitle;
      if (mAny[1] === 'landing') return editAnchorNodes.landingTitle;
      return editAnchorNodes[mAny[1]] || null;
    }
    return null;
  };
  elMap['pe-preview-tab2']._querySelectorAll = sel => sel === '[data-pe-preview-anchor]' ? tab2PrevNodes : [];
  elMap['pe-preview-tab2']._querySelector = sel => tab2PrevNodes.find(n => sel.includes('"' + n.getAttribute('data-pe-preview-anchor') + '"')) || null;
  elMap['pe-edit-tab2']._querySelectorAll = sel => sel === '[data-pe-edit-anchor]' ? tab2EditNodes : [];
  elMap['pe-edit-tab2']._querySelector = sel => tab2EditNodes.find(n => sel.includes('"' + n.getAttribute('data-pe-edit-anchor') + '"')) || null;
  elMap['pe-preview-tab4']._querySelectorAll = sel => sel === '[data-pe-preview-anchor]' ? tab4PrevNodes : [];
  elMap['pe-preview-tab4']._querySelector = sel => tab4PrevNodes.find(n => sel.includes('"' + n.getAttribute('data-pe-preview-anchor') + '"')) || null;
  elMap['pe-edit-tab4']._querySelectorAll = sel => sel === '[data-pe-edit-anchor]' ? tab4EditNodes : [];
  elMap['pe-edit-tab4']._querySelector = sel => tab4EditNodes.find(n => sel.includes('"' + n.getAttribute('data-pe-edit-anchor') + '"')) || null;

  const docObj = {
    documentElement: createMockElement('HTML', 'html'),
    body: createMockElement('BODY', 'body'),
    readyState: 'complete',
    getElementById: id => elMap[id] || (elMap[id] = createMockElement('DIV', id)),
    querySelector: sel => {
      if (sel && sel.startsWith('#') && !sel.includes(' ')) {
        const id = sel.slice(1);
        return elMap[id] || (elMap[id] = createMockElement('DIV', id));
      }
      return null;
    },
    querySelectorAll: sel => {
      if (sel === '#pe-mode-switch [data-mode]') return [elMap['btn-pe-mode-preview'], elMap['btn-pe-mode-edit']];
      return [];
    },
    addEventListener() {},
    createElement: tag => {
      const el = createMockElement(tag, '');
      if (String(tag || '').toLowerCase() === 'canvas') {
        const grad = { addColorStop() {} };
        const ctx = new Proxy({
          createLinearGradient: () => grad,
          createRadialGradient: () => grad,
          measureText: () => ({ width: 20 }),
          getImageData: () => ({ data: new Uint8ClampedArray(16) })
        }, {
          get(target, prop) {
            if (prop in target) return target[prop];
            return () => {};
          }
        });
        el.getContext = () => ctx;
        el.toDataURL = () => 'data:image/png;base64,iVBORw0KGgo=';
      }
      return el;
    }
  };

  let fetchCampaignImpl = async () => ({
    ok: true,
    campaign: mockCampaign || createSampleCampaignJson(),
    rowMeta: { settingStatus: '시안검토중', settingConfirmed: false, draftEditCount: 0 },
    revisionPolicy: { isPostSettingRequest: false, creditCost: 0, freeDraftEditsLimit: 3, freeDraftEditsRemaining: 3 },
    quota: { tier: 'PRO', used: 1, limit: 10, remaining: 9 }
  });

  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Map, Set,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout: (fn) => 0,
    clearTimeout: () => {},
    setInterval: () => ({ unref() {} }),
    clearInterval: () => {},
    requestAnimationFrame: fn => fn(),
    location: { origin: 'https://anoanong-bot.github.io', protocol: 'https:', search: '', href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html' },
    history: { replaceState() {}, pushState() {} },
    navigator: { userAgent: 'Mozilla/5.0 (iPhone)', clipboard: { writeText: async () => {} } },
    document: docObj,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    fetch: async () => ({ ok: true, json: async () => ({ ok: true }) })
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.addEventListener = () => {};

  vm.createContext(sandbox);
  vm.runInContext(ragSrc, sandbox);
  if (sandbox.RagInterviewEngine && sandbox.RagInterviewEngine.Toss) {
    sandbox.RagInterviewEngine.Toss.getPartnerCampaign = async () => fetchCampaignImpl();
  }
  vm.runInContext(extractMainInlineScript(botHtml), sandbox);
  return {
    sandbox,
    api: sandbox.BOT,
    st: () => sandbox.BOT.state(),
    elMap,
    viewport,
    iframe,
    iframePosted,
    editAnchorNodes,
    setFetchCampaignImpl: fn => { fetchCampaignImpl = fn; }
  };
}

async function run() {
  logs.push('=== V6.6 Partner Draft Pro Card Removal, Loading Bar, Common Titles & Scroll Sync Verification Suite ===');

  // [0] Static Integrity, Security & V6.9 version Badge
  logs.push('\n[0] Static Integrity, Security & V6.9 version Badge');
  assert(!backendSrc.includes('`') && !magnifierSrc.includes('`'), 'Backend_Proxy.gs and Sheet_ControlTower_Magnifier.gs contain 0 backticks');
  const bannedWord = '\uB274\uC2A4\uB808\uD130';
  assert(!botHtml.includes(bannedWord) && !lbHtml.includes(bannedWord) && !ragSrc.includes(bannedWord), '0 banned Kakao Alimtalk newsletter terms across modified files');
  assert(!/AIzaSy[0-9A-Za-z_-]{20,}/.test(botHtml) && !/AIzaSy[0-9A-Za-z_-]{20,}/.test(lbHtml), '0 hardcoded GEMINI_API_KEY in InterviewBot.html & LandingBuilder.html');
  assert(!/gemini-(?:1\.5|2\.0|2\.5)-(?:pro|flash)/i.test(botHtml) && !/gemini-(?:1\.5|2\.0|2\.5)-(?:pro|flash)/i.test(lbHtml), '0 legacy Gemini 1.5/2.0/2.5 text model references');
  let syntaxOk = true;
  try {
    new vm.Script(extractMainInlineScript(botHtml));
    new vm.Script(extractMainInlineScript(lbHtml));
    new vm.Script(ragSrc);
  } catch (e) {
    syntaxOk = false;
    logs.push('  [ERROR] Syntax check failed: ' + e.message);
  }
  assert(syntaxOk, 'InterviewBot.html, LandingBuilder.html & RagInterviewEngine.js compile cleanly in V8');
  assert(
    lbHtml.includes('고마워톡 조종석 <small>V7.3</small>') &&
    lbHtml.includes('V7.3 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링'),
    'LandingBuilder.html updates cockpit version badge and secondary hint to V6.9'
  );

  // [1] Partner Draft Preview Pro Upgrade Card Hidden
  logs.push('\n[1] Partner Draft Preview Pro Upgrade Card Hidden (#tab1-pro-upgrade-card)');
  assert(
    lbHtml.includes('id="tab1-pro-upgrade-card"') && lbHtml.includes('id="p-pro"'),
    'LandingBuilder.html preserves admin #p-pro card with explicit #tab1-pro-upgrade-card identifier'
  );
  assert(
    /body\.embed-partner-preview\s+#tab1-pro-upgrade-card/.test(lbHtml) &&
    /body\.embed-partner-preview\s+\.tab1-pro-upgrade-card/.test(lbHtml) &&
    /body\.embed-partner-preview\s+#tab1>\.card/.test(lbHtml),
    'LandingBuilder.html CSS hides #tab1-pro-upgrade-card, .tab1-pro-upgrade-card and #tab1>.card in partner preview'
  );
  const lbSb = bootLandingBuilderEmbedSandbox();
  assert(
    lbSb.proCardEl.hidden === true && lbSb.proCardEl.style.display === 'none',
    'LandingBuilder embed runtime explicitly hides #tab1-pro-upgrade-card (hidden=true, display=none)'
  );
  assert(
    lbSb.lblNodes.every(n => n.hidden === true),
    'LandingBuilder embed runtime continues hiding maker-spec .embed-preview-section-lbl nodes'
  );

  // [2] Initial Loading Bar Transition & Premature Height Guard
  logs.push('\n[2] Initial Loading Bar Transition & Premature Height Guard');
  assert(
    botHtml.includes('id="pe-mirror-loading-bar"') &&
    botHtml.includes('role="progressbar"') &&
    botHtml.includes('id="pe-mirror-loading-fill"') &&
    botHtml.includes('id="pe-mirror-loading-pct"') &&
    botHtml.includes('시안을 불러오고 있습니다...') &&
    botHtml.includes('min-height: 320px') &&
    botHtml.includes('background: #F8FAFC') &&
    botHtml.includes('loadingFallbackTimer') &&
    lbHtml.includes('opacity:0!important;visibility:hidden!important;pointer-events:none!important') &&
    botHtml.includes('class="pe-mirror-iframe is-loading"'),
    'InterviewBot.html upgrades #pe-mirror-loading to #F8FAFC min-320px progress loading bar with 4s fallback & LandingBuilder hides awaiting render with opacity:0 + visibility:hidden'
  );
  assert(
    lbSb.bodyEl.classList.contains('is-awaiting-render'),
    'LandingBuilder embed mode adds .is-awaiting-render before first real campaign render'
  );
  const postedBeforeRender = lbSb.posted.filter(p => p.msg && p.msg.type === 'GMT_PARTNER_PREVIEW_HEIGHT').length;
  lbSb.triggerResizeObserver();
  const postedAfterPrematureRo = lbSb.posted.filter(p => p.msg && p.msg.type === 'GMT_PARTNER_PREVIEW_HEIGHT').length;
  assert(
    postedBeforeRender === 0 && postedAfterPrematureRo === 0,
    'LandingBuilder ResizeObserver ignores premature height reports before first real campaign render'
  );

  lbSb.sandbox.LB.renderPartnerPreviewCampaign(createSampleCampaignJson());
  const heightMsgs = lbSb.posted.filter(p => p.msg && p.msg.type === 'GMT_PARTNER_PREVIEW_HEIGHT');
  const lastHeightMsg = heightMsgs[heightMsgs.length - 1] && heightMsgs[heightMsgs.length - 1].msg;
  assert(
    !lbSb.bodyEl.classList.contains('is-awaiting-render') &&
    heightMsgs.length >= 1 &&
    lastHeightMsg.rendered === true &&
    lastHeightMsg.anchors &&
    lastHeightMsg.anchors.thumb &&
    lastHeightMsg.anchors.landing &&
    lastHeightMsg.anchors.block1 &&
    lastHeightMsg.anchors.block5 &&
    lastHeightMsg.sectionOffsets &&
    typeof lastHeightMsg.sectionOffsets.thumb === 'number' &&
    typeof lastHeightMsg.sectionOffsets.sec1 === 'number' &&
    typeof lastHeightMsg.sectionOffsets.sec5 === 'number',
    'LandingBuilder real render removes .is-awaiting-render and posts GMT_PARTNER_PREVIEW_HEIGHT with rendered=true, anchors & sectionOffsets (thumb, sec1~sec5)'
  );

  const botSb = bootInterviewBotSandbox();
  // Simulate premature rendered:false message before campaign is loaded
  botSb.st().selfEdit.campaign = null;
  botSb.api.startPartnerMirrorLoadingBar('시안을 불러오고 있습니다...');
  assert(
    botSb.elMap['pe-mirror-loading'].hidden === false &&
    botSb.elMap['pe-mirror-loading-fill'].style.width === '18%' &&
    botSb.elMap['pe-mirror-loading-pct'].textContent === '18%' &&
    botSb.iframe.classList.contains('is-loading'),
    'startPartnerMirrorLoadingBar initializes loading bar at 18% and sets .is-loading on mirror iframe'
  );
  botSb.api.handlePartnerPreviewIframeMessage({
    origin: 'https://anoanong-bot.github.io',
    data: { type: 'GMT_PARTNER_PREVIEW_HEIGHT', height: 320, rendered: false }
  });
  assert(
    botSb.elMap['pe-mirror-loading'].hidden === false && botSb.iframe.classList.contains('is-loading'),
    'Premature GMT_PARTNER_PREVIEW_HEIGHT (rendered=false before campaign load) does NOT hide loading bar'
  );

  await botSb.api.openPartnerSelfEditorByFileId('FILE_V66_01');
  assert(
    botSb.elMap['pe-mirror-loading'].hidden === false &&
    botSb.elMap['pe-mirror-loading-fill'].style.width === '68%' &&
    botSb.elMap['pe-mirror-loading-label'].textContent.includes('렌더링'),
    'After getPartnerCampaign resolves, loading bar advances cleanly to 68% while mirror renders'
  );
  botSb.api.handlePartnerPreviewIframeMessage({
    origin: 'https://anoanong-bot.github.io',
    data: { type: 'GMT_PARTNER_PREVIEW_READY' }
  });
  assert(
    botSb.elMap['pe-mirror-loading-fill'].style.width === '76%',
    'GMT_PARTNER_PREVIEW_READY advances loading bar to 76% and dispatches GMT_PARTNER_PREVIEW_RENDER'
  );

  const renderedAnchors = heightMsgs[heightMsgs.length - 1].msg.anchors;
  botSb.api.handlePartnerPreviewIframeMessage({
    origin: 'https://anoanong-bot.github.io',
    data: { type: 'GMT_PARTNER_PREVIEW_HEIGHT', height: 2166, anchors: renderedAnchors, rendered: true }
  });
  assert(
    botSb.elMap['pe-mirror-loading'].hidden === true &&
    botSb.elMap['pe-mirror-loading-fill'].style.width === '100%' &&
    !botSb.iframe.classList.contains('is-loading') &&
    botSb.iframe.style.height === '2166px',
    'Final GMT_PARTNER_PREVIEW_HEIGHT completes loading bar (100%), hides it, removes .is-loading & applies iframe height'
  );

  // Error state test
  const errSb = bootInterviewBotSandbox();
  errSb.setFetchCampaignImpl(async () => { throw new Error('NETWORK_DOWN'); });
  await errSb.api.openPartnerSelfEditorByFileId('FILE_ERR');
  assert(
    errSb.elMap['pe-mirror-loading'].hidden === false &&
    errSb.elMap['pe-mirror-loading'].classList.contains('is-error') &&
    errSb.elMap['pe-mirror-loading-pct'].textContent === '오류' &&
    errSb.elMap['pe-mirror-loading-label'].textContent.includes('NETWORK_DOWN'),
    'Fetch error displays .is-error loading bar state with error label intact (no child DOM destruction)'
  );

  // [3] Common Section Titles ('썸네일' / '신청페이지') in Preview & Edit Modes
  logs.push('\n[3] Common Section Titles (썸네일 / 신청페이지) Across Preview & Edit Modes');
  assert(
    lbHtml.includes('id="pe-preview-title-thumb" data-pe-anchor="thumb">썸네일 · 카톡 공유</div>') &&
    lbHtml.includes('id="pe-preview-title-landing" data-pe-anchor="landing">신청페이지</div>') &&
    /\.pe-common-section-title\{display:none\}/.test(lbHtml) &&
    /body\.embed-partner-preview\s+\.pe-common-section-title\{display:flex!important/.test(lbHtml),
    'LandingBuilder.html shows clean [썸네일] / [신청페이지] common titles ONLY in partner embed mode (hidden in admin cockpit)'
  );
  assert(
    lbSb.commonTitleThumb.style.maxWidth === '359px' && lbSb.commonTitleLanding.style.maxWidth === '359px',
    'LandingBuilder applyPartnerPreviewResponsiveScale aligns [썸네일]/[신청페이지] titles to responsive availW (359px)'
  );
  const editLandingHtml = botSb.elMap['pe-sec-landing'].innerHTML;
  assert(
    editLandingHtml.includes('id="pe-edit-title-thumb" data-pe-edit-anchor="thumb" data-pe-section="thumb">썸네일</div>') &&
    editLandingHtml.includes('id="pe-edit-title-landing" data-pe-edit-anchor="landing">신청페이지</div>') &&
    editLandingHtml.includes('<summary class="pe-acc-summary">썸네일 · 카톡 공유</summary>') &&
    !editLandingHtml.includes('어드민 제목 (30자 카운터)') &&
    editLandingHtml.includes('id="pe-admin-title-cnt"') &&
    editLandingHtml.includes('data-pe-edit-anchor="block1" data-pe-section="sec1"') &&
    editLandingHtml.includes('data-pe-edit-anchor="block5" data-pe-section="sec5"') &&
    editLandingHtml.includes('data-pe-photo-slot="thumb"') && editLandingHtml.includes('data-pe-photo-slot="block4"'),
    'InterviewBot.html Tab 1 Edit mode renders matching [썸네일] / [신청페이지] common titles, partner-friendly [썸네일 · 카톡 공유], 30-char counter & data-pe-section anchors (thumb, sec1~sec5, photos)'
  );

  // [4] Bidirectional Scroll Sync (보기 <-> 수정 동일 영역 스크롤 동기화)
  logs.push('\n[4] Bidirectional Scroll Sync (보기 <-> 수정 Same-Section Alignment)');
  // 4A. Tab 1 Preview scrolled to block3 (anchor.top=1030, iframe starts at contentY=60 -> scrollTop=1080 puts localY=1096 inside block3)
  botSb.viewport.scrollTop = 1080;
  botSb.editAnchorNodes.block3.open = false;
  botSb.api.setPartnerEditViewMode('edit');
  assert(
    botSb.editAnchorNodes.block3.open === true &&
    Math.abs(botSb.viewport.scrollTop - (708 - 58)) <= 4,
    'Tab 1 보기(3단) -> 수정 auto-opens 3단 accordion and scrolls #stage-viewport directly to 3단 (' + botSb.viewport.scrollTop + 'px)'
  );

  // 4B. Tab 1 Edit scrolled to block4 (contentY=898 -> scrollTop=860 puts focusY inside block4) -> switch to 보기
  botSb.viewport.scrollTop = 860;
  botSb.api.setPartnerEditViewMode('preview');
  const expectedBlock4Top = 60 + renderedAnchors.block4.top - 58;
  assert(
    botSb.viewport.scrollTop >= expectedBlock4Top - 5 &&
    botSb.viewport.scrollTop <= expectedBlock4Top + Math.round(renderedAnchors.block4.height * 0.6),
    'Tab 1 수정(4단) -> 보기 scrolls #stage-viewport directly to 4단 inside preview iframe (' + botSb.viewport.scrollTop + 'px)'
  );

  // 4C. Async post-render refinement when fresh GMT_PARTNER_PREVIEW_HEIGHT arrives with shifted block4 anchor
  const shiftedAnchors = Object.assign({}, renderedAnchors, { block4: { top: 1620, height: 410 } });
  botSb.api.handlePartnerPreviewIframeMessage({
    origin: 'https://anoanong-bot.github.io',
    data: { type: 'GMT_PARTNER_PREVIEW_HEIGHT', height: 2320, anchors: shiftedAnchors, rendered: true }
  });
  assert(
    botSb.viewport.scrollTop >= (60 + 1620 - 58) - 5,
    'Fresh GMT_PARTNER_PREVIEW_HEIGHT refines Tab 1 preview scroll to updated post-edit anchor (' + botSb.viewport.scrollTop + 'px)'
  );

  // 4D. Tab 1 Preview at top (thumb) -> 수정 lands at top (0px)
  botSb.viewport.scrollTop = 0;
  botSb.api.setPartnerEditViewMode('edit');
  assert(
    botSb.viewport.scrollTop === 0,
    'Tab 1 보기(썸네일 최상단) -> 수정 stays aligned at top (0px)'
  );

  // 4E. Tab 1 Preview at landing common title -> 수정 opens 1단 & aligns to 신청페이지 title
  botSb.api.setPartnerEditViewMode('preview');
  botSb.editAnchorNodes.block1.open = false;
  botSb.viewport.scrollTop = 246; // focusY localY = 262 -> inside landing title (top=254, height=28)
  botSb.api.setPartnerEditViewMode('edit');
  assert(
    botSb.editAnchorNodes.block1.open === true &&
    Math.abs(botSb.viewport.scrollTop - (312 - 58)) <= 4,
    'Tab 1 보기(신청페이지 타이틀) -> 수정 opens 1단 accordion and aligns to [신청페이지] common title (' + botSb.viewport.scrollTop + 'px)'
  );

  // 4F. Tab 1 Edit at photos section after replacing block3 photo -> 보기 jumps to block3
  botSb.st().selfEdit.lastReplacedPhotoAnchor = 'block3';
  botSb.viewport.scrollTop = 1280; // inside photos (y=1290..1550)
  botSb.api.setPartnerEditViewMode('preview');
  assert(
    botSb.viewport.scrollTop >= (60 + shiftedAnchors.block3.top - 58) - 5 &&
    botSb.viewport.scrollTop <= (60 + shiftedAnchors.block3.top + shiftedAnchors.block3.height),
    'Tab 1 수정(사진 교체 영역 · 3단 사진 교체 후) -> 보기 jumps directly to 3단 in preview (' + botSb.viewport.scrollTop + 'px)'
  );

  // 4G. Tab switch resets scroll to top (tab1 -> tab2)
  botSb.api.switchPartnerEditTab('tab2_questions');
  assert(
    botSb.viewport.scrollTop === 0 && botSb.st().selfEdit.activeTab === 'tab2',
    'Switching tabs (tab1 -> tab2) resets #stage-viewport scroll cleanly to 0px'
  );

  // 4H. Tab 2 bidirectional sync (form_q_1)
  botSb.viewport.scrollTop = 360; // focusY at contentY=436 -> inside form_q_1 (380..540)
  botSb.api.setPartnerEditViewMode('edit');
  assert(
    Math.abs(botSb.viewport.scrollTop - (480 - 58)) <= 4,
    'Tab 2 보기(Q2) -> 수정 aligns directly to Q2 edit card (' + botSb.viewport.scrollTop + 'px)'
  );
  botSb.api.setPartnerEditViewMode('preview');
  assert(
    Math.abs(botSb.viewport.scrollTop - (380 - 58)) <= 4,
    'Tab 2 수정(Q2) -> 보기 aligns directly back to Q2 preview card (' + botSb.viewport.scrollTop + 'px)'
  );

  // 4I. Tab 4 bidirectional sync (alim_1)
  botSb.api.switchPartnerEditTab('tab4_delay_alimtalk');
  botSb.viewport.scrollTop = 300; // focusY at contentY=376 -> inside alim_1 (320..560)
  botSb.api.setPartnerEditViewMode('edit');
  assert(
    Math.abs(botSb.viewport.scrollTop - (380 - 58)) <= 4,
    'Tab 4 보기(2회차) -> 수정 aligns directly to 2회차 edit card (' + botSb.viewport.scrollTop + 'px)'
  );
  botSb.api.setPartnerEditViewMode('preview');
  assert(
    Math.abs(botSb.viewport.scrollTop - (320 - 58)) <= 4,
    'Tab 4 수정(2회차) -> 보기 aligns directly back to 2회차 preview card (' + botSb.viewport.scrollTop + 'px)'
  );

  logs.push('\n=== V6.6 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  console.log(logs.join('\n'));
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V6.6 TEST CRASH:', err);
  process.exit(1);
});
