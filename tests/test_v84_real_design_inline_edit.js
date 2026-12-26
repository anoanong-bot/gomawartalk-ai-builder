'use strict';

/**
 * V8.4 Real-Design Inline Edit (Frontend-Only Patch) E2E Verification Suite
 * ---------------------------------------------------------------------------
 * [0] Static Integrity, Locked 3 Files 0-Byte Diff (vs afa885c), V8.4 Badge, Abolished Section Sheet & V8 Syntax
 * [1] Task 1: Ghost Fields Eliminated (thumb_badge, block2.lead, block4.profile_role) & apply_btn_text on Step ② Purple CTA
 * [2] Task 2: In-Place Inline Edit Skin (Zero Scroll Jump), 1-Tap [📷 사진 교체], Live Field Dock Real-Time Typing & 4단 Individual Pill Badges
 * [3] Task 3: Steps ①~④ Full Visible-Text Mapping, Step 3 Head/Sub Split, Form TAG Preservation, Series Smart Pause + #{변수} Chips + Zero-Dead-Tap Memos
 * [4] Task 4: Numbered Pin Badges, Chip Tray Jump/Undo/Renumber, Pressure-Free Footer & Submit Confirm Modal Round-Trip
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
  if (cond) {
    pass++;
    logs.push('  [PASS] ' + msg);
  } else {
    fail++;
    logs.push('  [FAIL] ' + msg);
  }
}

function extractMainInlineScript(html) {
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m, best = '';
  while ((m = re.exec(html)) !== null) {
    if (m[1].length > best.length) best = m[1];
  }
  return best;
}

function createClassList(el) {
  const set = new Set();
  el._classSet = set;
  const sync = () => { el._classNameStr = Array.from(set).join(' '); };
  return {
    add(...cls) { cls.forEach(c => { if (c) set.add(c); }); sync(); },
    remove(...cls) { cls.forEach(c => set.delete(c)); sync(); },
    toggle(c, force) {
      if (force === undefined) {
        if (set.has(c)) { set.delete(c); sync(); return false; }
        set.add(c); sync(); return true;
      }
      if (force) set.add(c); else set.delete(c);
      sync();
      return !!force;
    },
    contains(c) { return set.has(c); }
  };
}

function parseMiniDom(htmlStr, ownerDoc) {
  const root = createRichEl('DIV', '', ownerDoc);
  const stack = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9_-]+)\s*>|<([a-zA-Z0-9_-]+)([^>]*?)(\/?)>|([^<]+)/g;
  const voidTags = { img: 1, input: 1, br: 1, hr: 1, meta: 1, link: 1, rect: 1, circle: 1, path: 1, line: 1, polygon: 1 };
  let m;
  while ((m = tokenRe.exec(String(htmlStr || ''))) !== null) {
    if (m[1]) {
      const closing = m[1].toUpperCase();
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName === closing) { stack.length = i; break; }
      }
    } else if (m[2]) {
      const tag = m[2].toUpperCase();
      const attrStr = m[3] || '';
      const selfClose = !!m[4] || !!voidTags[m[2].toLowerCase()];
      const el = createRichEl(tag, '', ownerDoc);
      const attrRe = /([a-zA-Z0-9_:@.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
      let am;
      while ((am = attrRe.exec(attrStr)) !== null) {
        const k = am[1];
        const v = am[2] !== undefined ? am[2] : (am[3] !== undefined ? am[3] : (am[4] !== undefined ? am[4] : ''));
        if (k === 'id') el.id = v;
        else if (k === 'class') v.split(/\s+/).filter(Boolean).forEach(c => el.classList.add(c));
        else if (k === 'hidden') el.hidden = true;
        else if (k === 'value') el.value = v;
        el.setAttribute(k, v);
      }
      stack[stack.length - 1].appendChild(el);
      if (!selfClose) stack.push(el);
    } else if (m[5]) {
      const txt = m[5]
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
      const cur = stack[stack.length - 1];
      cur._textParts.push(txt);
      if (cur.tagName === 'TEXTAREA') cur.value += txt;
    }
  }
  return { children: root.children, textParts: root._textParts };
}

function matchesSingleSelector(el, sel) {
  if (!el || !sel) return false;
  const s = sel.trim();
  if (!s) return false;
  let rest = s;
  const idM = rest.match(/#([a-zA-Z0-9_-]+)/);
  if (idM) {
    if (el.id !== idM[1]) return false;
    rest = rest.replace(idM[0], '');
  }
  const attrRe = /\[([a-zA-Z0-9_-]+)(?:(\^)?=["']?([^"'\]]*)["']?)?\]/g;
  let am;
  while ((am = attrRe.exec(rest)) !== null) {
    const k = am[1], isPrefix = am[2] === '^', v = am[3];
    const has = el.attributes && Object.prototype.hasOwnProperty.call(el.attributes, k);
    if (!has) return false;
    const av = String(el.attributes[k] || '');
    if (v !== undefined) {
      if (isPrefix) { if (av.indexOf(v) !== 0) return false; }
      else if (av !== v) return false;
    }
  }
  rest = rest.replace(/\[[^\]]+\]/g, '');
  const notRe = /:not\(([^)]+)\)/g;
  let nm;
  while ((nm = notRe.exec(rest)) !== null) {
    if (matchesSingleSelector(el, nm[1])) return false;
  }
  rest = rest.replace(/:not\([^)]+\)/g, '');
  const clsMatches = rest.match(/\.([a-zA-Z0-9_-]+)/g) || [];
  for (const cm of clsMatches) {
    if (!el.classList || !el.classList.contains(cm.slice(1))) return false;
  }
  rest = rest.replace(/\.[a-zA-Z0-9_-]+/g, '').trim();
  if (rest && rest !== '*' && el.tagName !== rest.toUpperCase()) return false;
  return true;
}

function matchesSelector(el, selectorList) {
  if (!el || !selectorList) return false;
  return String(selectorList).split(',').some(raw => {
    const parts = raw.trim().split(/\s+>\s+|\s+/).filter(Boolean);
    if (!parts.length) return false;
    if (!matchesSingleSelector(el, parts[parts.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && !matchesSingleSelector(cur, parts[i])) cur = cur.parentElement;
      if (!cur) return false;
      cur = cur.parentElement;
    }
    return true;
  });
}

function createRichEl(tagName, id, ownerDoc) {
  const listeners = {};
  const el = {
    tagName: String(tagName || 'DIV').toUpperCase(),
    id: id || '',
    className: '',
    hidden: false,
    disabled: false,
    checked: false,
    value: '',
    scrollTop: 0,
    scrollHeight: 800,
    clientHeight: 640,
    clientWidth: 375,
    src: '',
    style: { setProperty(k, v) { this[k] = v; } },
    dataset: {},
    attributes: {},
    children: [],
    _textParts: [],
    parentElement: null,
    _rawHtml: '',
    _clicked: 0,
    _focused: 0,
    addEventListener(type, fn) {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(fn);
    },
    removeEventListener(type, fn) {
      if (!listeners[type]) return;
      listeners[type] = listeners[type].filter(f => f !== fn);
    },
    dispatchEvent(evt) {
      const e = Object.assign({ type: '', target: el, preventDefault() {}, stopPropagation() {} }, evt || {});
      if (e.type === 'click' && typeof el.onclick === 'function') el.onclick(e);
      (listeners[e.type] || []).forEach(fn => fn(e));
      if (e.bubbles && el.parentElement && typeof el.parentElement.dispatchEvent === 'function') {
        el.parentElement.dispatchEvent(e);
      }
      return true;
    },
    click() {
      el._clicked++;
      const evt = { type: 'click', target: el, bubbles: true, preventDefault() {}, stopPropagation() {} };
      el.dispatchEvent(evt);
    },
    focus() { el._focused++; },
    scrollIntoView() {},
    scrollTo(opts) { if (opts && typeof opts.top === 'number') el.scrollTop = opts.top; },
    setSelectionRange() {},
    setAttribute(k, v) {
      el.attributes[k] = String(v);
      if (k === 'id') el.id = String(v);
      if (k === 'src') el.src = String(v);
      if (k === 'value') el.value = String(v);
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        el.dataset[camel] = String(v);
      }
    },
    getAttribute(k) {
      if (k === 'id') return el.id;
      if (k === 'src') return el.src || el.attributes.src || null;
      return Object.prototype.hasOwnProperty.call(el.attributes, k) ? el.attributes[k] : null;
    },
    removeAttribute(k) { delete el.attributes[k]; },
    appendChild(child) {
      if (!child) return child;
      child.parentElement = el;
      el.children.push(child);
      if (ownerDoc && ownerDoc._registerTree) ownerDoc._registerTree(child);
      return child;
    },
    remove() {
      if (el.parentElement && Array.isArray(el.parentElement.children)) {
        el.parentElement.children = el.parentElement.children.filter(c => c !== el);
      }
      el.parentElement = null;
    },
    contains(other) {
      let cur = other;
      while (cur) { if (cur === el) return true; cur = cur.parentElement; }
      return false;
    },
    closest(sel) {
      let cur = el;
      while (cur) {
        if (matchesSelector(cur, sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    cloneNode(deep) {
      const c = createRichEl(el.tagName, el.id, null);
      c.attributes = Object.assign({}, el.attributes);
      c.dataset = Object.assign({}, el.dataset);
      el.className.split(/\s+/).filter(Boolean).forEach(cl => c.classList.add(cl));
      c._textParts = el._textParts.slice();
      if (deep) {
        el.children.forEach(ch => c.appendChild(ch.cloneNode(true)));
      }
      return c;
    },
    getBoundingClientRect() { return { top: 80, left: 0, width: 375, height: 120, bottom: 200 }; },
    querySelectorAll(sel) {
      const out = [];
      const walk = node => {
        (node.children || []).forEach(ch => {
          if (matchesSelector(ch, sel)) out.push(ch);
          walk(ch);
        });
      };
      walk(el);
      return out;
    },
    querySelector(sel) { return el.querySelectorAll(sel)[0] || null; }
  };
  el.classList = createClassList(el);
  el._classNameStr = '';
  Object.defineProperty(el, 'className', {
    get() { return el._classNameStr; },
    set(v) {
      el._classSet.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach(c => el._classSet.add(c));
      el._classNameStr = Array.from(el._classSet).join(' ');
    }
  });
  Object.defineProperty(el, 'innerHTML', {
    get() { return el._rawHtml; },
    set(v) {
      el._rawHtml = String(v || '');
      el.children = [];
      el._textParts = [];
      const parsed = parseMiniDom(el._rawHtml, ownerDoc);
      el._textParts = parsed.textParts || [];
      (parsed.children || []).forEach(ch => el.appendChild(ch));
    }
  });
  Object.defineProperty(el, 'textContent', {
    get() {
      let s = el._textParts.join('');
      el.children.forEach(ch => { s += ch.textContent; });
      return s;
    },
    set(v) {
      el.children = [];
      el._textParts = [String(v === undefined || v === null ? '' : v)];
      el._rawHtml = String(v === undefined || v === null ? '' : v);
    }
  });
  return el;
}

function buildRichV84Campaign(overrides) {
  const base = {
    meta: { brand_name: '브랜딩포유', landing_style: 'empathy_story', file_id: 'FILE_V84' },
    partner_info: { channel_name: '브랜딩포유', owner_name: '김정은', phone: '010-7777-8888', tier: 'Pro' },
    brand_assets: { primary_color: '#1E3932', logo_base64: 'data:image/png;base64,LOGO_V84' },
    tab1_landing: {
      admin_title: '퍼스널 브랜딩 1:1 진단 신청',
      section4_trust: { profile: { name: '김정은 대표', role: '유령역할_미노출', badges: ['10년 경력', '500명 코칭'], bio: '실전 브랜딩 전문가', quote: '한 번의 진단이 방향을 바꿉니다' } }
    },
    tab1_basic_settings: {
      channel_name: '브랜딩포유',
      title_30chars: '퍼스널 브랜딩 1:1 진단 신청',
      description: '나만의 강점을 카톡으로 정리해 드립니다.',
      apply_btn_text: '무료 줌 특강 참여 신청하기',
      thumbnail_500x280: {
        badge: '유령배지_미노출',
        headline: '내 브랜드, 왜 안 팔릴까?',
        subtext: '3분 진단으로 답을 찾으세요',
        visual_image: 'data:image/jpeg;base64,THUMB_ORIG',
        show_visual: true
      }
    },
    tab2_landing_content: {
      blocks_1000px: [
        {
          step: 1, type: 'hero', tag: '무료 브랜딩 진단', title: '내 브랜드, 왜 안 팔릴까?',
          subtitle: '3분 만에 진단 결과를 카톡으로 받아보세요.',
          spec_1: '핵심 포지셔닝 진단', spec_2: '바로 쓰는 카피 구조', spec_3: '카톡 3초 무료 발송',
          visual_image: '', show_visual: true
        },
        {
          step: 2, type: 'empathy', eyebrow: 'CHECK POINT', title: '이런 고민 있으신가요?',
          lead: '유령리드_미노출',
          items: ['경쟁이 치열해 가격만 낮추고 있어요', '콘텐츠는 올리는데 문의가 없어요', '내 강점을 한 줄로 설명하기 어려워요'],
          bottom_quote: '구조만 바꾸면 반응이 달라집니다.'
        },
        {
          step: 3, type: 'solution', eyebrow: '3-STEP SOLUTION', title: '3단계로 정리해 드립니다',
          points: ['강점 포지셔닝 — 핵심 차별화 한 문장 도출', '고객 여정 설계 — 유입부터 상담까지 자동화', '카톡 시리즈 발송 — 신뢰를 쌓는 맞춤 시나리오'],
          visual_image: 'data:image/jpeg;base64,B3_ORIG', show_visual: false
        },
        {
          step: 4, type: 'authority', eyebrow: 'EXPERT PROFILE', title: '브랜딩포유가 함께합니다',
          layout: 'wide',
          profile: { name: '김정은 대표', role: '유령역할_미노출', badges: ['10년 경력', '500명 코칭'], bio: '실전 브랜딩 전문가', quote: '한 번의 진단이 방향을 바꿉니다' },
          profile_badges: ['10년 경력', '500명 코칭'],
          stat_highlight: '누적 컨설팅 500건 돌파',
          rec1_title: '추천 대상', rec1_body: '1인 기업·강사·원장님',
          rec2_title: '신청 즉시 혜택', rec2_body: '브랜딩 진단 체크리스트 PDF',
          visual_image: 'data:image/jpeg;base64,B4_ORIG', show_visual: true
        },
        {
          step: 5, type: 'cta', eyebrow: 'QUICK SUMMARY',
          sum_method: '카카오 3초 신청', sum_benefit: '진단 가이드 즉시 발송', sum_timing: '신청 직후 자동 안내',
          notice: '무료로 지금 바로 받아보세요.', arrow_text: '아래 버튼을 눌러 3초 만에 시작하세요'
        }
      ]
    },
    tab3_application_form: {
      is_active: true,
      form_title: '맞춤 진단 설문',
      form_guide_text: '현재 단계에 맞는 자료를 보내드립니다.',
      questions: [
        {
          question_text: '현재 어떤 단계에 계신가요?',
          required: true,
          type: 'MULTIPLE_CHOICE',
          options: [
            { answer_text: '예비 창업자', actions_after_save: [{ type: 'TAG', value: 'STAGE_PRE' }] },
            { answer_text: '사업 운영 중', actions_after_save: [{ type: 'TAG', value: 'STAGE_RUN' }] }
          ]
        }
      ]
    },
    tab3_first_alimtalk: {
      template_id: 'TPL_INSTANT_01',
      body: '#{이름}님, #{안내제목} 신청이 접수되었습니다. #{핵심혜택}을 지금 확인하세요.',
      variables: { '안내제목': '퍼스널 브랜딩 진단', '핵심혜택': '진단 체크리스트' },
      button_name: '자료 열어보기'
    },
    tab4_interval_messages: {
      sequence: [
        {
          timing: 'AFTER_1_DAY_0900',
          template_type: 'ALIMTALK',
          branches: [{
            template_id: 'TPL_D1',
            template_body: '#{이름}님, 어제 받으신 #{핵심자료} 확인하셨나요?',
            variables: { '핵심자료': '브랜딩 체크리스트' }
          }]
        }
      ]
    },
    tab5_date_messages: []
  };
  return Object.assign(base, overrides || {});
}

function loadLandingBuilderEmbedSandbox(queryStr) {
  const lbHtml = readUtf8('LandingBuilder.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const scriptSrc = extractMainInlineScript(lbHtml);

  const postedToParent = [];
  const docListeners = {};
  const winListeners = {};
  const elMap = {};

  const doc = {
    readyState: 'complete',
    documentElement: null,
    body: null,
    _registerTree(node) {
      if (!node) return;
      if (node.id) elMap[node.id] = node;
      (node.children || []).forEach(ch => doc._registerTree(ch));
    },
    createElement(tag) {
      const el = createRichEl(tag, '', doc);
      if (String(tag || '').toLowerCase() === 'canvas') {
        const grad = { addColorStop() {} };
        const ctx2d = new Proxy({
          createLinearGradient: () => grad,
          createRadialGradient: () => grad,
          measureText: () => ({ width: 20 }),
          getImageData: () => ({ data: new Uint8ClampedArray(16) })
        }, { get(t, p) { return (p in t) ? t[p] : () => {}; } });
        el.getContext = () => ctx2d;
        el.toDataURL = () => 'data:image/png;base64,MOCK_CANVAS';
      }
      return el;
    },
    getElementById(id) {
      if (!elMap[id]) elMap[id] = createRichEl('DIV', id, doc);
      return elMap[id];
    },
    querySelector(sel) {
      if (sel.startsWith('#') && !/[\s.\[:]/.test(sel.slice(1))) {
        const id = sel.slice(1);
        if (!elMap[id]) elMap[id] = createRichEl('DIV', id, doc);
        return elMap[id];
      }
      return doc.body.querySelector(sel);
    },
    querySelectorAll(sel) {
      if (sel.startsWith('#') && !/[\s.\[:]/.test(sel.slice(1))) {
        const hit = elMap[sel.slice(1)];
        return hit ? [hit] : [];
      }
      return doc.body.querySelectorAll(sel);
    },
    addEventListener(type, fn) {
      if (!docListeners[type]) docListeners[type] = [];
      docListeners[type].push(fn);
    }
  };
  doc.documentElement = createRichEl('HTML', '', doc);
  doc.body = createRichEl('BODY', '', doc);
  doc.documentElement.appendChild(doc.body);

  // Mount actual #thumb and #lc skeleton inside body
  doc.body.innerHTML =
    '<div id="main"><div id="ws-admin"><div id="tab1">' +
      '<div id="pe-preview-title-thumb" data-pe-anchor="thumb"></div>' +
      '<div id="pe-kk-chat"><div id="pe-kk-card">' +
        '<div class="thumb-frame" id="thumb-frame-wrap">' +
          '<div id="thumb">' +
            '<div class="t-poster-photo" id="t-visual-wrap"><img id="t-visual-img"><span class="pe-partner-photo-badge" id="t-partner-photo-badge" hidden>구도 전문가 보정</span></div>' +
            '<div class="t-poster-feather" id="t-poster-feather"></div>' +
            '<div class="t-in"><div class="t-brand-row"><span id="t-logo-pad" hidden><img id="t-logo"></span><span id="t-text-logo" hidden></span></div>' +
            '<div class="t-head ed" id="t-head" contenteditable="true"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="pe-kk-meta"><div id="pe-kk-title"></div><div id="pe-kk-desc"></div></div>' +
      '</div></div>' +
      '<div id="gmt-click-bridge"></div>' +
      '<div id="gmt-phone-frame"><div id="pe-app-header"><img id="pe-app-logo"><span id="pe-app-brand"></span></div>' +
        '<div id="lz"><div id="lc"></div></div>' +
      '</div>' +
      '<textarea id="f-thumb-head"></textarea><div id="f-title"></div><div id="f-desc"></div><div id="f-apply"></div><div id="f-cancel"></div>' +
      '<span id="title-counter"></span><button id="btn-trim-admin-title"></button>' +
      '<div id="branch-wrap"></div>' +
    '</div></div></div>';

  const win = {
    location: { protocol: 'https:', origin: 'https://anoanong-bot.github.io', search: queryStr || '?embed=partner_preview', hash: '', hostname: 'anoanong-bot.github.io' },
    innerWidth: 375,
    innerHeight: 800,
    document: doc,
    parent: { postMessage(msg, origin) { postedToParent.push({ msg, origin }); } },
    addEventListener(type, fn) { if (!winListeners[type]) winListeners[type] = []; winListeners[type].push(fn); },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    console: { log() {}, warn() {}, error() {} },
    setTimeout: fn => { return 1; },
    clearTimeout() {},
    setInterval: () => 1,
    clearInterval() {},
    requestAnimationFrame: fn => fn(),
    Image: function () {},
    Blob: function () {},
    URL: { createObjectURL: () => '', revokeObjectURL: () => {} }
  };
  win.window = win;
  win.self = win;

  const ctx = vm.createContext(Object.assign({}, win, {
    window: win, document: doc, navigator: { userAgent: 'Mozilla/5.0' },
    JSON, Math, Date, RegExp, Array, Object, String, Number, Boolean, Error, Promise, Set, Map,
    encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN, isFinite
  }));
  vm.runInContext(engSrc, ctx, { filename: 'RagInterviewEngine.js' });
  vm.runInContext(scriptSrc, ctx, { filename: 'LandingBuilder.html' });

  return {
    LB: ctx.window.LB,
    doc,
    elMap,
    postedToParent,
    dispatchMessage(origin, data) {
      (winListeners.message || []).forEach(fn => fn({ origin, data }));
    },
    clickEl(el) {
      const evt = { type: 'click', target: el, preventDefault() {}, stopPropagation() {} };
      (docListeners.click || []).forEach(fn => fn(evt));
    }
  };
}

function loadInterviewBotSandbox() {
  const botHtml = readUtf8('InterviewBot.html');
  const manualSrc = readUtf8('data/GomawartalkManual.js');
  const alimSrc = readUtf8('data/AlimtalkTemplates.js');
  const presetsSrc = readUtf8('data/IndustryPresets.js');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const scriptSrc = extractMainInlineScript(botHtml);

  const mainIframePosted = [];
  const thumbIframePosted = [];
  const winListeners = {};
  const docListeners = {};
  const elMap = {};
  const proxyCalls = [];

  const doc = {
    readyState: 'complete',
    documentElement: null,
    body: null,
    _registerTree(node) {
      if (!node) return;
      if (node.id) elMap[node.id] = node;
      (node.children || []).forEach(ch => doc._registerTree(ch));
    },
    createElement(tag) {
      const el = createRichEl(tag, '', doc);
      if (String(tag || '').toLowerCase() === 'canvas') {
        const grad = { addColorStop() {} };
        const ctx2d = new Proxy({
          createLinearGradient: () => grad,
          createRadialGradient: () => grad,
          measureText: () => ({ width: 20 }),
          getImageData: () => ({ data: new Uint8ClampedArray(16) })
        }, { get(t, p) { return (p in t) ? t[p] : () => {}; } });
        el.getContext = () => ctx2d;
        el.toDataURL = () => 'data:image/png;base64,MOCK_CANVAS';
      }
      return el;
    },
    getElementById(id) {
      if (!elMap[id]) elMap[id] = createRichEl('DIV', id, doc);
      return elMap[id];
    },
    querySelector(sel) {
      if (sel.startsWith('#') && !/[\s.\[:]/.test(sel.slice(1))) {
        const id = sel.slice(1);
        if (!elMap[id]) elMap[id] = createRichEl('DIV', id, doc);
        return elMap[id];
      }
      return doc.body.querySelector(sel);
    },
    querySelectorAll(sel) {
      if (sel.startsWith('#') && !/[\s.\[:]/.test(sel.slice(1))) {
        const hit = elMap[sel.slice(1)];
        return hit ? [hit] : [];
      }
      return doc.body.querySelectorAll(sel);
    },
    addEventListener(type, fn) {
      if (!docListeners[type]) docListeners[type] = [];
      docListeners[type].push(fn);
    }
  };
  doc.documentElement = createRichEl('HTML', '', doc);
  doc.body = createRichEl('BODY', '', doc);
  doc.documentElement.appendChild(doc.body);

  // Build real DOM skeleton for stage-self-edit + live field dock + modals
  doc.body.innerHTML =
    '<div id="mobile-shell"><div id="stage-viewport">' +
      '<section id="stage-self-edit">' +
        '<div id="pe-forbidden-wrap" hidden></div>' +
        '<div id="pe-editor-body">' +
          '<div id="pe-admin-preview-banner" hidden></div>' +
          '<div id="pe-team-actor-bar" hidden></div>' +
          '<div id="pe-top-control-bar">' +
            '<select id="pe-tab-select"><option value="step1_inflow">① 고객 유입</option><option value="step2_landing">② 신청페이지</option><option value="step3_form" id="pe-opt-step3-form">③ 신청폼</option><option value="step4_series">④ 메시지 시리즈</option></select>' +
            '<button id="btn-pe-sim-reset">↻ 처음부터</button>' +
          '</div>' +
          '<div id="pe-inline-edit-banner" hidden><span class="pe-inline-banner-txt">고칠 글자나 사진을 바로 눌러 수정하세요</span><button id="btn-pe-inline-edit-close">편집 닫기</button></div>' +
          '<div id="pe-step-inflow">' +
            '<button id="pe-virtual-link-bar"><span id="pe-virtual-link-url"></span></button>' +
            '<div id="pe-inflow-channel-chips"><button class="pe-inflow-chip" data-inflow-channel="kakao">카톡</button><button class="pe-inflow-chip" data-inflow-channel="blog">블로그</button><button class="pe-inflow-chip" data-inflow-channel="insta">인스타</button><button class="pe-inflow-chip" data-inflow-channel="qr">QR</button></div>' +
            '<div id="pe-inflow-stage"></div>' +
          '</div>' +
          '<div id="pe-preview-tab1" hidden>' +
            '<div id="pe-mirror-wrap"><div id="pe-mirror-loading"><span id="pe-mirror-loading-label"></span><span id="pe-mirror-loading-pct"></span><div id="pe-mirror-loading-bar"><div id="pe-mirror-loading-fill"></div></div></div>' +
            '<iframe id="pe-landing-mirror-iframe"></iframe></div>' +
            '<div id="pe-gmt-preview-bar-wrap" hidden><div id="pe-gmt-phone-chin">' +
              '<div id="pe-gmt-info-drawer" hidden><div id="pe-gmt-drawer-title"></div><button id="btn-pe-gmt-drawer-close"></button><div id="pe-gmt-drawer-meta"></div></div>' +
              '<div id="pe-gmt-preview-bar" hidden><button id="btn-pe-gmt-info-toggle"><svg id="pe-gmt-toggle-icon"></svg></button>' +
              '<button id="btn-pe-gmt-cta-preview" data-pe-key="landing.apply_btn_text" data-pe-label="신청 버튼명" data-pe-kind="text"><span id="pe-gmt-cta-label">무료 신청하기</span><span class="pe-cta-inline-badge">✏️</span></button></div>' +
            '</div></div>' +
          '</div>' +
          '<div id="pe-step-form" hidden></div>' +
          '<div id="pe-step-series" hidden></div>' +
          '<div id="pe-canonical-hidden-store" hidden>' +
            '<div id="pe-edit-tab1" hidden><div id="pe-sec-landing"></div></div>' +
            '<div id="pe-preview-tab2" hidden></div><div id="pe-edit-tab2" hidden><div id="pe-sec-form"></div></div>' +
            '<div id="pe-preview-tab3" hidden></div><div id="pe-edit-tab3" hidden><div id="pe-sec-alim-tab3"></div></div>' +
            '<div id="pe-preview-tab4" hidden></div><div id="pe-edit-tab4" hidden><div id="pe-sec-alim-tab4"></div></div>' +
            '<div id="pe-preview-tab5" hidden></div><div id="pe-edit-tab5" hidden><div id="pe-sec-alim-tab5"></div></div>' +
            '<div id="pe-memo-accordion" hidden><button id="btn-pe-memo-toggle"><span id="pe-memo-written-badge" hidden></span></button><div id="pe-memo-acc-body" hidden><textarea id="pe-additional-memo"></textarea></div></div>' +
          '</div>' +
          '<input id="pe-photo-file-input" type="file" hidden>' +
          '<div id="pe-edit-chip-tray" hidden></div>' +
          '<div id="pe-bottom-action-bar"><div id="pe-sticky-footer"><button id="btn-pe-inline-edit-toggle">✏️ 이 화면 수정하기</button><button id="btn-pe-smart-cta">이대로 세팅 요청하기</button></div></div>' +
        '</div>' +
      '</section>' +
      '<div id="pe-kakao-login-sheet" hidden><button id="btn-pe-kakao-login-close"></button><button id="btn-pe-kakao-login-continue"></button></div>' +
      '<div id="pe-apply-confirm-popup" hidden><p id="pe-apply-confirm-desc"></p><button id="btn-pe-apply-confirm-x"></button><button id="btn-pe-apply-confirm-cancel"></button><button id="btn-pe-apply-confirm-ok"></button></div>' +
      '<div id="pe-live-field-dock" hidden>' +
        '<span id="pe-dock-badge"></span><span id="pe-dock-label"></span><span id="pe-dock-counter" hidden></span><button id="btn-pe-dock-delete" hidden>삭제</button>' +
        '<input id="pe-dock-input-single" hidden><textarea id="pe-dock-input-multi" class="pe-textarea" hidden></textarea>' +
        '<button id="btn-pe-dock-cancel">취소</button><button id="btn-pe-dock-apply">적용</button>' +
      '</div>' +
      '<div id="pe-submit-confirm-modal" hidden><div id="pe-confirm-edit-list"></div><textarea id="pe-confirm-memo-input"></textarea><div id="pe-confirm-policy-box"></div><button id="btn-pe-confirm-cancel"></button><button id="btn-pe-confirm-submit"></button></div>' +
      '<div id="pe-prospect-start-modal" hidden><div id="pe-prospect-cta-wrap"></div><input id="pe-prospect-memo"><button id="btn-pe-prospect-cancel"></button><button id="btn-pe-prospect-start"></button></div>' +
      '<div id="pe-paid-confirm-modal" hidden><h3 id="pe-modal-title"></h3><p id="pe-modal-desc"></p><button id="btn-pe-modal-cancel"></button><button id="btn-pe-modal-confirm"></button></div>' +
      '<div id="bot-toast" hidden></div>' +
    '</div></div>';

  elMap['pe-landing-mirror-iframe'].contentWindow = {
    postMessage(msg, origin) { mainIframePosted.push({ msg, origin }); }
  };

  const origRegister = doc._registerTree.bind(doc);
  doc._registerTree = function (node) {
    origRegister(node);
    if (node && node.id === 'pe-thumb-mirror-iframe') {
      node.contentWindow = {
        postMessage(msg, origin) { thumbIframePosted.push({ msg, origin }); }
      };
    }
  };

  const win = {
    location: { protocol: 'https:', origin: 'https://anoanong-bot.github.io', search: '', hash: '', hostname: 'anoanong-bot.github.io', href: 'https://anoanong-bot.github.io/InterviewBot.html' },
    innerWidth: 390,
    innerHeight: 844,
    document: doc,
    history: { pushState() {}, replaceState() {} },
    addEventListener(type, fn) { if (!winListeners[type]) winListeners[type] = []; winListeners[type].push(fn); },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    console: { log() {}, warn() {}, error() {} },
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    clearInterval() {},
    requestAnimationFrame: fn => fn(),
    fetch: async (url, opts) => {
      const body = opts && opts.body ? JSON.parse(opts.body) : {};
      proxyCalls.push(body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          fileId: body.fileId || 'FILE_V84',
          creditCost: 1,
          quota: { tier: 'Pro', limit: 10, used: 3, remaining: 7, allowed: true }
        }),
        text: async () => JSON.stringify({ ok: true })
      };
    },
    AbortController: (typeof AbortController !== 'undefined') ? AbortController : function () { this.signal = { aborted: false }; this.abort = () => { this.signal.aborted = true; }; },
    Event: function (t, o) { this.type = t; this.bubbles = !!(o && o.bubbles); }
  };
  win.window = win;
  win.self = win;

  const ctx = vm.createContext(Object.assign({}, win, {
    window: win, document: doc, navigator: { userAgent: 'Mozilla/5.0' },
    JSON, Math, Date, RegExp, Array, Object, String, Number, Boolean, Error, Promise, Set, Map,
    URLSearchParams, URL, encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN, isFinite
  }));
  vm.runInContext(manualSrc, ctx, { filename: 'GomawarTalk_Official_Manual_V1.js' });
  vm.runInContext(alimSrc, ctx, { filename: 'Alimtalk_Templates.js' });
  vm.runInContext(presetsSrc, ctx, { filename: 'Industry_Presets.js' });
  vm.runInContext(engSrc, ctx, { filename: 'RagInterviewEngine.js' });
  vm.runInContext(scriptSrc, ctx, { filename: 'InterviewBot.html' });

  return {
    BOT: ctx.window.BOT,
    PartnerEdit: ctx.window.RagInterviewEngine.PartnerEdit,
    ST: ctx.window.BOT.state(),
    elMap,
    doc,
    mainIframePosted,
    thumbIframePosted,
    proxyCalls,
    dispatchMessage(origin, data, sourceOpt) {
      (winListeners.message || []).forEach(fn => fn({ origin, data, source: sourceOpt }));
    }
  };
}

async function run() {
  logs.push('=== V8.4 Real-Design Inline Edit E2E Suite ===');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const gsSrc = readUtf8('Backend_Proxy.gs');
  const magSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const propHtml = readUtf8('Proposal.html');

  // ── [0] 정적 무결성 · 잠금 3파일 0바이트 무변경 · V8.4 배지 · 구형 바텀시트 폐기 ──
  logs.push('\n[0] Static Integrity, Locked 3 Files 0-Byte Diff (vs afa885c), V8.4 Badge & Abolished Form Sheet');
  let lockedDiffLen = -1;
  const gitCandidates = [
    'git',
    path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop', 'app-4.0.1', 'resources', 'app', 'git', 'cmd', 'git.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop', 'app-4.0.0', 'resources', 'app', 'git', 'cmd', 'git.exe'),
    'C:\\Program Files\\Git\\cmd\\git.exe'
  ];
  for (const g of gitCandidates) {
    try {
      const diffOut = (execFileSync(g, ['diff', 'afa885c', 'ea1c976', '--', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' }) + execFileSync(g, ['diff', 'afa885c', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' }));
      lockedDiffLen = diffOut.length;
      break;
    } catch (e) {}
  }
  assert(lockedDiffLen === 0, 'Locked 3 files (Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, Proposal.html) have 0-byte git diff vs afa885c');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + lbHtml + engSrc + gsSrc + magSrc + propHtml), '0 forbidden Kakao Alimtalk terms across all files');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml + propHtml + engSrc), '0 hardcoded GEMINI_API_KEY in public files');
  assert(engSrc.includes('gemini-3.8-flash') && !/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + lbHtml + engSrc), 'Default AI model remains gemini-3.8-flash with 0 deprecated text models');
  assert(lbHtml.includes('고마워톡 조종석 <small>V10.2</small>') && lbHtml.includes('🚀 V10.2 375px 실물 미리보기'), 'LandingBuilder.html cockpit badge & hint synced to V8.4');
  assert(
    !botHtml.includes('id="pe-section-edit-sheet"') &&
    !botHtml.includes('id="pe-thumb-badge"') &&
    botHtml.includes('id="pe-live-field-dock"') &&
    botHtml.includes('id="btn-pe-floating-edit-bubble"') &&
    botHtml.includes('is-edit-red-bezel'),
    'Old #pe-section-edit-sheet & #pe-thumb-badge abolished; V8.7 floating edit bubble, red bezel & #pe-live-field-dock present'
  );

  let syntaxOk = true;
  try {
    new vm.Script(engSrc, { filename: 'RagInterviewEngine.js' });
    new vm.Script(extractMainInlineScript(botHtml), { filename: 'InterviewBot.html' });
    new vm.Script(extractMainInlineScript(lbHtml), { filename: 'LandingBuilder.html' });
  } catch (e) { syntaxOk = false; logs.push('    SyntaxError: ' + e.message); }
  assert(syntaxOk, 'RagInterviewEngine.js, InterviewBot.html & LandingBuilder.html compile cleanly in V8');

  // ── [1] 과제 1: 유령 항목 제거 & 신청 버튼명 ② 신청페이지 보라색 CTA 버튼 직결 ──
  logs.push('\n[1] Task 1: Ghost Fields Eliminated & apply_btn_text Bound to Step ② Purple CTA Button');
  const bot = loadInterviewBotSandbox();
  const camp = buildRichV84Campaign();
  bot.ST.verified = true;
  bot.ST.quota = { tier: 'Pro', limit: 10, used: 2, remaining: 8, allowed: true };
  bot.ST.selfEdit.fileId = 'FILE_V84';
  bot.ST.selfEdit.campaign = JSON.parse(JSON.stringify(camp));
  bot.ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(camp));
  bot.ST.selfEdit.rowMeta = { channelName: '브랜딩포유', settingConfirmed: true, settingStatus: '결제·세팅요청' };
  bot.ST.selfEdit.policy = bot.PartnerEdit.evaluateRevisionPolicy(bot.ST.selfEdit.rowMeta);
  bot.BOT.renderPartnerSelfEditor();

  // Check PartnerEdit ghost field helpers & visible keys
  const visKeysWide = bot.PartnerEdit.getVisibleEditableKeys(camp);
  assert(
    bot.PartnerEdit.isGhostEditableField('landing.thumb_badge') === true &&
    bot.PartnerEdit.isGhostEditableField('landing.block2.lead') === true &&
    bot.PartnerEdit.isGhostEditableField('landing.block4.profile_role') === true &&
    !visKeysWide.includes('landing.thumb_badge') &&
    !visKeysWide.includes('landing.block2.lead') &&
    !visKeysWide.includes('landing.block4.profile_role') &&
    !visKeysWide.includes('photos.block3') &&
    visKeysWide.includes('landing.block4.stat_highlight') &&
    !visKeysWide.includes('landing.block4.profile_quote'),
    'PartnerEdit.getVisibleEditableKeys excludes ghost fields (thumb_badge, block2.lead, profile_role), hidden block3 photo & unrendered profile_quote in wide layout'
  );

  const patchInitial = bot.BOT.collectPartnerSelfEditPatch();
  assert(
    patchInitial.landing.thumb_badge === undefined &&
    patchInitial.landing.block2.lead === undefined &&
    patchInitial.landing.block4.profile_role === undefined,
    'collectPartnerSelfEditPatch omits ghost fields (thumb_badge, block2.lead, block4.profile_role)'
  );

  // Step ① inflow has NO thumb_badge and NO apply_btn_text
  bot.BOT.goPartnerSimStep('step1_inflow');
  const step1Html = bot.elMap['pe-inflow-stage'].innerHTML;
  assert(
    !step1Html.includes('thumb_badge') &&
    !step1Html.includes('apply_btn_text') &&
    step1Html.includes('data-pe-key="landing.admin_title"') &&
    step1Html.includes('data-pe-key="landing.description"'),
    'Step ① inflow exposes admin_title & description inline keys with ZERO thumb_badge and ZERO apply_btn_text'
  );

  // Step ② purple CTA button: simulator mode opens Kakao login; inline edit skin opens #pe-live-field-dock & live updates text
  bot.BOT.goPartnerSimStep('step2_landing');
  bot.elMap['btn-pe-gmt-cta-preview'].click();
  assert(
    bot.elMap['pe-kakao-login-sheet'].hidden === false &&
    bot.elMap['pe-live-field-dock'].hidden === true,
    'Step ② purple CTA opens Demo Kakao Login sheet when Inline Edit Skin is OFF'
  );
  bot.BOT.closeDemoKakaoLoginSheet();

  // Preserve viewport scroll when toggling Inline Edit Skin ON via Floating Bubble
  const activeScrollVp = bot.elMap['pe-phone-scroll-viewport'] || bot.elMap['stage-viewport'];
  activeScrollVp.scrollTop = 520;
  bot.elMap['btn-pe-floating-edit-bubble'].click();
  assert(
    bot.BOT.PE_INLINE_STATE.enabled === true &&
    bot.elMap['stage-self-edit'].classList.contains('is-inline-edit-skin') &&
    bot.elMap['pe-unified-phone-frame'].classList.contains('is-edit-red-bezel') &&
    activeScrollVp.scrollTop === 520,
    'Clicking [✏️ 수정하기] activates is-inline-edit-skin & red bezel IN-PLACE with 0 scroll jump (520px)'
  );

  bot.elMap['btn-pe-gmt-cta-preview'].click();
  assert(
    bot.elMap['pe-kakao-login-sheet'].hidden === true &&
    bot.elMap['pe-live-field-dock'].hidden === false &&
    bot.BOT.PE_INLINE_STATE.activeKey === 'landing.apply_btn_text',
    'Step ② purple CTA opens #pe-live-field-dock for landing.apply_btn_text when Inline Edit Skin is ON'
  );
  bot.elMap['pe-dock-input-single'].value = '지금 무료 줌 특강 신청';
  bot.BOT.handleLiveFieldDockInput('지금 무료 줌 특강 신청');
  assert(
    bot.elMap['pe-gmt-cta-label'].textContent === '지금 무료 줌 특강 신청',
    'Typing in #pe-live-field-dock updates Step ② purple CTA button text live per keystroke'
  );
  bot.BOT.cancelLiveFieldDock();
  assert(
    bot.elMap['pe-gmt-cta-label'].textContent === '무료 줌 특강 참여 신청하기' &&
    bot.BOT.PE_PIN_STATE.order.length === 0,
    'Clicking [취소] in #pe-live-field-dock reverts purple CTA text to pre-edit value with 0 edit chips'
  );
  // Now edit & apply purple CTA
  bot.elMap['btn-pe-gmt-cta-preview'].click();
  bot.elMap['pe-dock-input-single'].value = '지금 바로 무료 신청';
  bot.BOT.handleLiveFieldDockInput('지금 바로 무료 신청');
  bot.BOT.applyLiveFieldDock();
  assert(
    bot.elMap['pe-gmt-cta-label'].textContent === '지금 바로 무료 신청' &&
    bot.elMap['pe-edit-chip-tray'].innerHTML.includes('① 신청 버튼명'),
    'Applying #pe-live-field-dock commits apply_btn_text & creates numbered chip [① 신청 버튼명 ×]'
  );

  // ── [2] 과제 2: LandingBuilder 실물 미러(wide vs profile_card, 빈 슬롯 vs 숨김 슬롯), [📷 사진 교체] 1탭 직결, 실시간 반영 & 4단 개별 배지 ──
  logs.push('\n[2] Task 2: Real-Design Mirror Zero Ghost Fields, 1-Tap [📷 사진 교체], Live Text & 4단 Individual Pill Badges');
  const lbWide = loadLandingBuilderEmbedSandbox('?embed=partner_preview');
  lbWide.dispatchMessage('https://anoanong-bot.github.io', {
    type: 'GMT_PARTNER_PREVIEW_RENDER',
    campaign: camp,
    landingOnly: true,
    inlineEditSkin: true,
    pins: { 'landing.block1.title': 2 }
  });
  const wideKeys = lbWide.doc.querySelectorAll('[data-pe-key]').map(el => el.getAttribute('data-pe-key'));
  const widePhotoBtns = lbWide.doc.querySelectorAll('.pe-inline-photo-btn').map(el => el.getAttribute('data-pe-photo-slot'));
  assert(
    lbWide.doc.body.classList.contains('is-inline-edit-skin') &&
    !wideKeys.includes('landing.thumb_badge') &&
    !wideKeys.includes('landing.block2.lead') &&
    !wideKeys.includes('landing.block4.profile_role') &&
    !wideKeys.includes('landing.block4.profile_quote') &&
    wideKeys.includes('landing.block4.stat_highlight') &&
    wideKeys.includes('landing.block1.spec_1') &&
    wideKeys.includes('landing.block1.spec_2') &&
    wideKeys.includes('landing.block1.spec_3') &&
    wideKeys.includes('landing.block2.items.0') &&
    wideKeys.includes('landing.block2.bottom_quote') &&
    wideKeys.includes('landing.block3.points.0.head') &&
    wideKeys.includes('landing.block3.points.0.sub') &&
    wideKeys.includes('landing.block4.profile_badges.0') &&
    wideKeys.includes('landing.block4.rec1_title') &&
    wideKeys.includes('landing.block5.sum_method') &&
    wideKeys.includes('landing.block5.arrow_text'),
    'LandingBuilder wide layout maps 100% of visible 1~5단 text elements with ZERO ghost fields (no thumb_badge, lead, profile_role, unrendered profile_quote)'
  );
  assert(
    widePhotoBtns.includes('block1') &&
    !widePhotoBtns.includes('block3') &&
    widePhotoBtns.includes('block4'),
    '[📷 사진 교체] overlays on visible empty editorial mask (block1) & real photo (block4), strictly EXCLUDES hidden slot (block3 show_visual:false)'
  );

  // Verify profile_card layout swaps stat_highlight -> profile_quote cleanly
  const campProfile = buildRichV84Campaign();
  campProfile.tab2_landing_content.blocks_1000px[3].layout = 'profile_card';
  lbWide.dispatchMessage('https://anoanong-bot.github.io', {
    type: 'GMT_PARTNER_PREVIEW_RENDER',
    campaign: campProfile,
    landingOnly: true,
    inlineEditSkin: true
  });
  const profKeys = lbWide.doc.querySelectorAll('[data-pe-key]').map(el => el.getAttribute('data-pe-key'));
  assert(
    profKeys.includes('landing.block4.profile_quote') &&
    !profKeys.includes('landing.block4.stat_highlight') &&
    !profKeys.includes('landing.block4.profile_role'),
    'LandingBuilder profile_card layout exposes profile_quote and excludes unrendered stat_highlight & profile_role'
  );

  // V8.6: Verify 1-tap [📷 사진 교체] uses native <label><input type="file"> (zero User Activation block) and parent handles GMT_PARTNER_PHOTO_DATA
  lbWide.postedToParent.length = 0;
  const block1PhotoBtn = lbWide.doc.querySelector('label.pe-photo-swap-btn[data-pe-photo-slot="block1"]');
  const block1NativeInp = block1PhotoBtn && block1PhotoBtn.querySelector('input[type="file"].pe-native-file-input');
  assert(
    !!block1PhotoBtn && !!block1NativeInp && block1NativeInp.getAttribute('data-pe-photo-slot') === 'block1',
    'V8.6 [📷 사진 교체] on 1단 photo slot renders native <label><input type="file" data-pe-photo-slot="block1">'
  );
  bot.dispatchMessage('https://anoanong-bot.github.io', {
    type: 'GMT_PARTNER_PHOTO_DATA',
    slot: 'block1',
    dataUrl: 'data:image/jpeg;base64,V86_TEST_PHOTO',
    kb: 12
  });
  assert(
    bot.ST.selfEdit.replacedPhotos.block1 === 'data:image/jpeg;base64,V86_TEST_PHOTO' &&
    bot.elMap['pe-edit-chip-tray'].innerHTML.includes('1단 사진'),
    'Parent receiving GMT_PARTNER_PHOTO_DATA saves replacedPhotos.block1 & creates [1단 사진] chip cleanly'
  );
  bot.BOT.undoPinEdit('photos.block1');

  // Verify real-time GMT_PARTNER_LIVE_TEXT updates #lc in-place
  lbWide.dispatchMessage('https://anoanong-bot.github.io', {
    type: 'GMT_PARTNER_LIVE_TEXT',
    targetKey: 'landing.block1.spec_1',
    value: '1:1 맞춤 포지셔닝 진단'
  });
  const spec1El = lbWide.doc.querySelector('[data-pe-key="landing.block1.spec_1"]');
  assert(
    spec1El && spec1El.textContent.includes('1:1 맞춤 포지셔닝 진단'),
    'GMT_PARTNER_LIVE_TEXT updates real #lc element (1단 spec_1) live in-place'
  );

  // Verify #thumb thumbOnly=1 inline edit skin: [📷 사진 교체] & thumb_headline click (NO navigation!)
  const lbThumb = loadLandingBuilderEmbedSandbox('?embed=partner_preview&thumbOnly=1');
  lbThumb.dispatchMessage('https://anoanong-bot.github.io', {
    type: 'GMT_PARTNER_PREVIEW_RENDER',
    campaign: camp,
    thumbOnly: true,
    inlineEditSkin: true
  });
  lbThumb.postedToParent.length = 0;
  lbThumb.clickEl(lbThumb.doc.querySelector('#t-head'));
  assert(
    lbThumb.postedToParent.some(p => p.msg && p.msg.type === 'GMT_PARTNER_INLINE_TAP' && p.msg.targetKey === 'landing.thumb_headline') &&
    !lbThumb.postedToParent.some(p => p.msg && p.msg.type === 'GMT_PARTNER_THUMB_CLICK'),
    'In thumbOnly Inline Edit Skin, clicking #t-head posts GMT_PARTNER_INLINE_TAP(landing.thumb_headline) without navigating away'
  );
  lbThumb.dispatchMessage('https://anoanong-bot.github.io', {
    type: 'GMT_PARTNER_LIVE_TEXT',
    targetKey: 'landing.thumb_headline',
    value: '실시간 썸네일 빅타이틀'
  });
  assert(
    lbThumb.doc.querySelector('#t-head').textContent.includes('실시간 썸네일 빅타이틀'),
    'GMT_PARTNER_LIVE_TEXT updates #thumb #t-head live in real time'
  );

  // Verify 4단 individual pill badge edit, add (up to 6 max), delete & 3-path JSON sync
  const addBadgeBtn = lbWide.doc.querySelector('.pe-inline-badge-add');
  assert(!!addBadgeBtn && addBadgeBtn.textContent.includes('배지 추가'), '4단 renders [+ 배지 추가] mini chip next to badges when count < 6');

  bot.ST.selfEdit.mirrorReady = true;
  bot.BOT.openLiveFieldDock('landing.block4.profile_badges.0', { kind: 'badge', label: '4단 배지 1' });
  assert(
    bot.elMap['btn-pe-dock-delete'].hidden === false &&
    bot.elMap['pe-dock-input-single'].value === '10년 경력',
    'Clicking 4단 individual pill badge opens single-field dock with [삭제] button and badge text'
  );
  bot.elMap['pe-dock-input-single'].value = '15년 브랜딩 경력';
  bot.BOT.handleLiveFieldDockInput('15년 브랜딩 경력');
  assert(
    bot.mainIframePosted.some(p => p.msg && p.msg.type === 'GMT_PARTNER_LIVE_TEXT' && p.msg.targetKey === 'landing.block4.profile_badges.0' && p.msg.value === '15년 브랜딩 경력'),
    'Typing in 4단 pill badge dock posts GMT_PARTNER_LIVE_TEXT to mirror iframe in real time'
  );
  bot.BOT.applyLiveFieldDock();
  bot.BOT.addBlock4ProfileBadge('베스트셀러 저자');
  const liveAfterBadgeAdd = bot.BOT.buildLivePartnerPreviewCampaign();
  assert(
    liveAfterBadgeAdd.tab1_landing.section4_trust.profile.badges.join('|') === '15년 브랜딩 경력|500명 코칭|베스트셀러 저자' &&
    liveAfterBadgeAdd.tab2_landing_content.blocks_1000px[3].profile.badges.join('|') === '15년 브랜딩 경력|500명 코칭|베스트셀러 저자' &&
    liveAfterBadgeAdd.tab2_landing_content.blocks_1000px[3].profile_badges.join('|') === '15년 브랜딩 경력|500명 코칭|베스트셀러 저자',
    '4단 individual badge edit & add sync cleanly across ALL 3 JSON paths'
  );
  // Delete badge 1 ('500명 코칭') via dock delete button
  bot.BOT.openLiveFieldDock('landing.block4.profile_badges.1', { kind: 'badge', label: '4단 배지 2' });
  bot.BOT.deleteActiveBlock4Badge();
  const liveAfterBadgeDel = bot.BOT.buildLivePartnerPreviewCampaign();
  assert(
    liveAfterBadgeDel.tab2_landing_content.blocks_1000px[3].profile.badges.join('|') === '15년 브랜딩 경력|베스트셀러 저자',
    'Deleting individual 4단 badge removes only that pill and syncs across all 3 paths'
  );

  // Verify max 6 cap on 4단 badges
  bot.BOT.addBlock4ProfileBadge('배지3');
  bot.BOT.addBlock4ProfileBadge('배지4');
  bot.BOT.addBlock4ProfileBadge('배지5');
  bot.BOT.addBlock4ProfileBadge('배지6');
  const blocked7th = bot.BOT.addBlock4ProfileBadge('배지7_차단');
  assert(
    blocked7th === false && bot.BOT.getCurrentBlock4BadgesArray().length === 6,
    '4단 badges enforce strict max 6 cap'
  );

  // ── [3] 과제 3: 3단 head/sub, ③ 신청폼(TAG 보존), ④ 메시지(Smart Pause + #{변수} 칩), 아이콘·고정문구 무반응 0% 메모 연결 ──
  logs.push('\n[3] Task 3: Step 3 Head/Sub, Step ③ Form (TAG Safe), Step ④ Smart Pause + #{변수} Chips & Zero-Dead-Tap Memos');
  // Step 3 point head edit preserves sub description!
  bot.BOT.openLiveFieldDock('landing.block3.points.0.head', { label: '3단 Step 01 제목' });
  bot.elMap['pe-dock-input-multi'].value = '차별화 진단';
  bot.BOT.applyLiveFieldDock();
  const liveAfterS3Head = bot.BOT.buildLivePartnerPreviewCampaign();
  assert(
    liveAfterS3Head.tab2_landing_content.blocks_1000px[2].points[0] === '차별화 진단 — 핵심 차별화 한 문장 도출',
    'Editing Step 3 point title (.head) preserves sibling description (— ...) intact'
  );

  // Clicking BEFORE/AFTER graphic or [🎨 아이콘·디자인 요청] chip in #lc -> GMT_PARTNER_INLINE_MEMO_TAP -> dock memo mode
  lbWide.postedToParent.length = 0;
  const baEl = lbWide.doc.querySelector('.pain-ba-visual');
  lbWide.clickEl(baEl);
  const memoTapMsg = lbWide.postedToParent.find(p => p.msg && p.msg.type === 'GMT_PARTNER_INLINE_MEMO_TAP');
  assert(
    !!memoTapMsg && memoTapMsg.msg.memoKind === 'design',
    'Clicking BEFORE/AFTER graphic in #lc posts GMT_PARTNER_INLINE_MEMO_TAP(memoKind:"design") — zero dead tap'
  );
  bot.dispatchMessage('https://anoanong-bot.github.io', memoTapMsg.msg);
  assert(
    bot.elMap['pe-live-field-dock'].hidden === false &&
    bot.elMap['pe-live-field-dock'].classList.contains('is-memo-mode') &&
    bot.BOT.PE_INLINE_STATE.activeKey === 'memo.design',
    'Receiving GMT_PARTNER_INLINE_MEMO_TAP opens #pe-live-field-dock in amber manager memo mode'
  );
  bot.elMap['pe-dock-input-multi'].value = '2단 BEFORE/AFTER 화살표를 더 굵게 해주세요';
  bot.BOT.applyLiveFieldDock();
  assert(
    bot.elMap['pe-additional-memo'].value.includes('[아이콘·디자인 요청] 2단 BEFORE/AFTER 화살표를 더 굵게 해주세요') &&
    bot.elMap['pe-edit-chip-tray'].innerHTML.includes('아이콘·디자인'),
    'Applying design memo updates partnerRevisionMemo & adds numbered memo chip'
  );

  // Step ③ 신청폼 inline edit + TAG preservation + [+ 문항 추가·구조 변경 요청]
  bot.BOT.goPartnerSimStep('step3_form');
  const formHtml = bot.elMap['pe-step-form'].innerHTML;
  assert(
    formHtml.includes('data-pe-key="form.form_title"') &&
    formHtml.includes('data-pe-key="form.form_guide_text"') &&
    formHtml.includes('data-pe-key="form.questions.0.question_text"') &&
    formHtml.includes('data-pe-key="form.questions.0.options.0"') &&
    formHtml.includes('문항 추가·구조 변경 요청'),
    'Step ③ unified form modal binds all visible text & shows [+ 문항 추가·구조 변경 요청] chip'
  );
  bot.BOT.openLiveFieldDock('form.questions.0.options.0', { label: 'Q1 보기 1' });
  bot.elMap['pe-dock-input-single'].value = '초기 창업 준비 중';
  bot.BOT.handleLiveFieldDockInput('초기 창업 준비 중');
  const optSpan = bot.elMap['pe-step-form'].querySelector('[data-pe-key="form.questions.0.options.0"] .pe-native-opt-label');
  assert(
    optSpan && optSpan.textContent === '초기 창업 준비 중',
    'Live typing in Step ③ form option updates modal option text immediately in-place'
  );
  bot.BOT.applyLiveFieldDock();
  const liveAfterForm = bot.BOT.buildLivePartnerPreviewCampaign();
  assert(
    liveAfterForm.tab3_application_form.questions[0].options[0].answer_text === '초기 창업 준비 중' &&
    liveAfterForm.tab3_application_form.questions[0].options[0].actions_after_save[0].value === 'STAGE_PRE',
    'Step ③ option text edit preserves underlying TAG/SHEET mapping 100%'
  );

  // Step ④ 메시지 시리즈: V9.4 Time Machine simulation default + Smart Pause + blue dashed #{변수} chips + live bubble update
  bot.BOT.setPartnerInlineEditSkin(false);
  bot.BOT.goPartnerSimStep('step4_series');
  assert(bot.BOT.PE_SIM_STATE.seriesViewMode === 'simulation', 'Step ④ starts in Time Machine simulation mode when Inline Edit Skin is OFF');
  bot.BOT.setPartnerInlineEditSkin(true);
  assert(bot.BOT.PE_SIM_STATE.seriesAutoPlay === false, 'Enabling Inline Edit Skin on Step ④ triggers Smart Pause');
  const varChip = bot.elMap['pe-step-series'].querySelector('.pe-var-inline-chip[data-pe-key="alimtalk.tab3.안내제목"]');
  assert(!!varChip && varChip.textContent === '퍼스널 브랜딩 진단', 'Step ④ renders editable #{안내제목} as interactive .pe-var-inline-chip inside real Kakao bubble');
  bot.BOT.openLiveFieldDock('alimtalk.tab3.안내제목', { label: '신청직후 (안내제목)' });
  bot.elMap['pe-dock-input-multi'].value = 'VIP 브랜딩 무료 진단';
  bot.BOT.handleLiveFieldDockInput('VIP 브랜딩 무료 진단');
  assert(
    bot.elMap['pe-step-series'].querySelector('[data-pe-key="alimtalk.tab3.안내제목"]').textContent === 'VIP 브랜딩 무료 진단',
    'Live typing in Step ④ #{변수} dock updates KakaoTalk bubble text in real time'
  );
  bot.BOT.applyLiveFieldDock();

  // V7.6 newline delete auto-space fix verified
  const nlFix = bot.BOT.fixJoinedCharsAfterNewlineDelete('첫째줄\n둘째줄', '첫째줄둘째줄', 3);
  assert(nlFix.fixed === true && nlFix.value === '첫째줄 둘째줄', 'V7.6 newline-delete auto-space fix remains active for #pe-live-field-dock');

  // ── [4] 과제 4: 번호 칩 바구니 원복/재정렬 · 압박 없는 하단 버튼 · 최종 팝업 차감 고지 & 제출 왕복 ──
  logs.push('\n[4] Task 4: Chip Tray Undo/Renumber, Pressure-Free Footer & Submit Confirm Modal Round-Trip');
  // V8.7: 보기 모드 복귀 시 플로팅 버블 [✏️ 수정하기] + [수정 반영 요청 (N개)] + 칩 바구니 노출
  bot.BOT.setPartnerInlineEditSkin(false);
  const countBeforeUndo = bot.BOT.PE_PIN_STATE.order.length;
  assert(
    countBeforeUndo >= 4 &&
    bot.elMap['btn-pe-floating-edit-bubble'].textContent === '✏️ 수정하기' &&
    bot.elMap['btn-pe-smart-cta'].textContent === '수정 반영 요청 (' + countBeforeUndo + '개)' &&
    !bot.elMap['btn-pe-smart-cta'].textContent.includes('1회 차감'),
    'Bottom CTA displays [수정 반영 요청 (N개)] with ZERO (1회 차감) text'
  );

  // Undo chip ① (landing.apply_btn_text) -> restores original CTA text & renumbers remaining chips from ①
  bot.BOT.undoPinEdit('landing.apply_btn_text');
  assert(
    bot.elMap['pe-gmt-cta-label'].textContent === '무료 줌 특강 참여 신청하기' &&
    bot.BOT.PE_PIN_STATE.order.length === countBeforeUndo - 1 &&
    bot.elMap['pe-edit-chip-tray'].innerHTML.includes('① 4단 배지'),
    'Clicking × on chip ① reverts apply_btn_text to original & renumbers remaining chips from ①'
  );

  // Open submit confirm modal -> verify policy deduction notice inside modal -> execute submit_partner_revision
  bot.BOT.handlePartnerSmartCtaClick();
  assert(
    bot.elMap['pe-submit-confirm-modal'].hidden === false &&
    bot.elMap['pe-confirm-policy-box'].textContent.includes('이번 달 횟수 1회 차감: 잔여 8회 → 7회'),
    'Clicking [수정 요청하기 (N곳)] opens #pe-submit-confirm-modal with deduction notice (잔여 8회 → 7회)'
  );
  const subRes = await bot.BOT.executePartnerRevisionSubmit();
  assert(
    subRes && subRes.ok === true &&
    bot.proxyCalls.some(c => c.action === 'submit_partner_revision') &&
    bot.BOT.PE_PIN_STATE.order.length === 0 &&
    bot.BOT.PE_INLINE_STATE.enabled === false &&
    bot.elMap['pe-edit-chip-tray'].hidden === true &&
    bot.elMap['btn-pe-smart-cta'].hidden === true &&
    bot.elMap['btn-pe-floating-edit-bubble'].textContent === '✏️ 수정하기',
    'submit_partner_revision succeeds cleanly, resets chips/skin, and restores floating [✏️ 수정하기] bubble'
  );

  logs.push('\n=== V8.4 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V8.4 TEST CRASH:', err);
  process.exit(1);
});
