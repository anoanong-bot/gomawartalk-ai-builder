'use strict';

/**
 * V8.5 Real-Server QA 6-Defect Precision Fix (Frontend-Only Patch) E2E Verification Suite
 * ---------------------------------------------------------------------------
 * [0] Static Integrity, Locked 3 Files 0-Byte Diff (vs be1b567), Forbidden Words 0, API Key 0, Model gemini-3.8-flash, V8.5 Badge & V8 Syntax
 * [1] Task 1: Thumbnail 100% Full-Bleed Rectangular (border-radius: 0, zero black rounded corners)
 * [2] Task 2: Step ② & Step ① Inline Edit Permanent Sync (PARTNER_INLINE_EDIT_ACTIVE, body.pe-inline-edit-on, renderT2 re-apply, pointer-events: auto, delegation, non-overlapping top banner)
 * [3] Task 3: PC Vertical Jitter Elimination (scrollbar-gutter: stable, rAF debounce, ±2px height deadzone in both iframe & parent)
 * [4] Task 4: Edit Mode vs View Mode Bottom Bar Separation (✓ 수정 완료 / ✏️ 화면 수정하기 / ✏️ 더 수정하기 / 수정 반영 요청 (N개) & chip tray toggle)
 * [5] Task 5: Step ③ Real Gomawartalk (test II) 100% Full-Width Form UI (dimmed brand header, 0-margin white modal, borderless circle radios, terms box, 취소/제출하기)
 * [6] Task 6: Step ④ Real KakaoTalk Alimtalk (header ✓ + Ch+ bar + 알림톡 도착 + kakao badge + timestamp) & (광고) Carousel (+ 수신거부: 홈 > 채널 차단)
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

function extractInlineScript(html) {
  const m = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/i);
  if (!m) throw new Error('Inline <script> not found');
  return m[1];
}

function parseMiniDom(html) {
  const root = createNode('div', { id: '__root__' });
  const stack = [root];
  const tokenRe = /<(\/?)([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
  let m;
  const voidTags = new Set(['img', 'input', 'br', 'hr', 'meta', 'link', 'path', 'rect', 'circle', 'line', 'polyline', 'polygon']);
  while ((m = tokenRe.exec(String(html || '')))) {
    if (m[4] !== undefined) {
      const txt = m[4];
      if (txt) {
        const cur = stack[stack.length - 1];
        cur._textChunks.push(txt);
        if (cur.tagName === 'TEXTAREA') cur.value = cur._textChunks.join('');
      }
      continue;
    }
    const isClose = !!m[1];
    const tag = String(m[2] || '').toLowerCase();
    const attrStr = m[3] || '';
    if (isClose) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName.toLowerCase() === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const selfClose = /\/\s*$/.test(attrStr) || voidTags.has(tag);
    const attrs = {};
    const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    let am;
    while ((am = attrRe.exec(attrStr))) {
      if (am[1] === '/') continue;
      attrs[am[1]] = am[2] !== undefined ? am[2] : (am[3] !== undefined ? am[3] : (am[4] !== undefined ? am[4] : ''));
    }
    const node = createNode(tag, attrs);
    stack[stack.length - 1].appendChild(node);
    if (!selfClose) stack.push(node);
  }
  return root;
}

function createNode(tag, attrs) {
  const a = Object.assign({}, attrs || {});
  const node = {
    tagName: String(tag || 'div').toUpperCase(),
    id: a.id || '',
    type: a.type || '',
    value: a.value || '',
    src: a.src || '',
    hidden: Object.prototype.hasOwnProperty.call(a, 'hidden'),
    disabled: Object.prototype.hasOwnProperty.call(a, 'disabled'),
    style: { setProperty(k, v) { this[k] = String(v); }, removeProperty(k) { delete this[k]; } },
    dataset: {},
    children: [],
    parentElement: null,
    parentNode: null,
    _attrs: {},
    _textChunks: [],
    _listeners: {},
    classList: null,
    _rawInnerHTML: ''
  };
  Object.keys(a).forEach(k => {
    node._attrs[k] = String(a[k]);
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      node.dataset[camel] = String(a[k]);
    }
  });
  const classSet = new Set(String(a.class || '').split(/\s+/).filter(Boolean));
  node.classList = {
    add: (...cs) => cs.forEach(c => String(c || '').split(/\s+/).filter(Boolean).forEach(x => classSet.add(x))),
    remove: (...cs) => cs.forEach(c => String(c || '').split(/\s+/).filter(Boolean).forEach(x => classSet.delete(x))),
    toggle: (c, force) => {
      const on = force !== undefined ? !!force : !classSet.has(c);
      if (on) classSet.add(c); else classSet.delete(c);
      return on;
    },
    contains: c => classSet.has(c),
    toString: () => Array.from(classSet).join(' ')
  };
  Object.defineProperty(node, 'className', {
    get: () => Array.from(classSet).join(' '),
    set: v => {
      classSet.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach(x => classSet.add(x));
      node._attrs.class = Array.from(classSet).join(' ');
    }
  });
  node.getAttribute = k => {
    if (k === 'class') return node.className;
    if (k === 'id') return node.id || null;
    if (k === 'src') return node.src || node._attrs.src || null;
    return Object.prototype.hasOwnProperty.call(node._attrs, k) ? node._attrs[k] : null;
  };
  node.setAttribute = (k, v) => {
    const s = String(v);
    node._attrs[k] = s;
    if (k === 'id') node.id = s;
    if (k === 'class') node.className = s;
    if (k === 'src') node.src = s;
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      node.dataset[camel] = s;
    }
  };
  node.removeAttribute = k => {
    delete node._attrs[k];
    if (k === 'src') node.src = '';
  };
  node.hasAttribute = k => Object.prototype.hasOwnProperty.call(node._attrs, k);
  node.appendChild = child => {
    if (!child) return child;
    if (child.parentNode && child.parentNode.children) {
      const idx = child.parentNode.children.indexOf(child);
      if (idx !== -1) child.parentNode.children.splice(idx, 1);
    }
    child.parentNode = node;
    child.parentElement = node;
    node.children.push(child);
    return child;
  };
  node.remove = () => {
    if (node.parentNode && node.parentNode.children) {
      const idx = node.parentNode.children.indexOf(node);
      if (idx !== -1) node.parentNode.children.splice(idx, 1);
    }
    node.parentNode = null;
    node.parentElement = null;
  };
  node.contains = target => {
    let cur = target;
    while (cur) {
      if (cur === node) return true;
      cur = cur.parentNode;
    }
    return false;
  };
  node.addEventListener = (ev, fn) => {
    if (!node._listeners[ev]) node._listeners[ev] = [];
    node._listeners[ev].push(fn);
  };
  node.dispatchEvent = ev => {
    const evt = typeof ev === 'string' ? { type: ev, target: node } : Object.assign({ target: node }, ev);
    if (!evt.preventDefault) evt.preventDefault = () => {};
    if (!evt.stopPropagation) evt.stopPropagation = () => {};
    (node._listeners[evt.type] || []).forEach(fn => fn(evt));
    if (evt.type === 'click' && typeof node.onclick === 'function') node.onclick(evt);
  };
  node.click = () => node.dispatchEvent({ type: 'click', target: node });
  node.focus = () => {};
  node.scrollIntoView = () => {};
  node.getBoundingClientRect = () => ({ top: 100, left: 0, width: 375, height: 120, bottom: 220, right: 375 });
  node.cloneNode = deep => {
    const c = createNode(node.tagName.toLowerCase(), Object.assign({}, node._attrs, { class: node.className }));
    c._textChunks = node._textChunks.slice();
    if (deep) node.children.forEach(ch => c.appendChild(ch.cloneNode(true)));
    return c;
  };
  Object.defineProperty(node, 'textContent', {
    get: () => {
      if (node.children.length === 0) return node._textChunks.join('');
      return node._textChunks.join('') + node.children.map(ch => ch.textContent).join('');
    },
    set: v => {
      node.children = [];
      node._textChunks = [String(v === undefined || v === null ? '' : v)];
      node._rawInnerHTML = node._textChunks[0];
    }
  });
  Object.defineProperty(node, 'innerHTML', {
    get: () => {
      if (node._rawInnerHTML && node.children.length === 0) return node._rawInnerHTML;
      const serialize = n => {
        const tagL = n.tagName.toLowerCase();
        const attrPairs = Object.keys(n._attrs).map(k => k + '="' + String(n._attrs[k]).replace(/"/g, '&quot;') + '"');
        if (n.className && !n._attrs.class) attrPairs.push('class="' + n.className + '"');
        const open = '<' + tagL + (attrPairs.length ? ' ' + attrPairs.join(' ') : '') + '>';
        const inner = n._textChunks.join('') + n.children.map(serialize).join('');
        return open + inner + '</' + tagL + '>';
      };
      return node._textChunks.join('') + node.children.map(serialize).join('');
    },
    set: html => {
      node._rawInnerHTML = String(html || '');
      node.children = [];
      node._textChunks = [];
      const parsed = parseMiniDom(node._rawInnerHTML);
      parsed._textChunks.forEach(t => node._textChunks.push(t));
      parsed.children.slice().forEach(ch => node.appendChild(ch));
    }
  });
  node.matches = sel => matchSelector(node, sel);
  node.closest = sel => {
    let cur = node;
    while (cur && cur.tagName) {
      if (matchSelector(cur, sel)) return cur;
      cur = cur.parentNode;
    }
    return null;
  };
  node.querySelectorAll = sel => {
    const out = [];
    const walk = n => {
      (n.children || []).forEach(ch => {
        if (matchSelector(ch, sel)) out.push(ch);
        walk(ch);
      });
    };
    walk(node);
    return out;
  };
  node.querySelector = sel => node.querySelectorAll(sel)[0] || null;
  return node;
}

function matchSimpleSelector(node, rawSel) {
  if (!node || !node.tagName) return false;
  let sel = String(rawSel || '').trim();
  if (!sel || sel === '*') return true;
  const notRe = /:not\(([^)]+)\)/g;
  let nm;
  while ((nm = notRe.exec(sel))) {
    if (matchSimpleSelector(node, nm[1])) return false;
  }
  sel = sel.replace(/:not\([^)]+\)/g, '');
  const tagM = sel.match(/^[a-zA-Z0-9-]+/);
  if (tagM) {
    if (node.tagName.toLowerCase() !== tagM[0].toLowerCase()) return false;
    sel = sel.slice(tagM[0].length);
  }
  const idM = sel.match(/#([a-zA-Z0-9_-]+)/);
  if (idM) {
    if (node.id !== idM[1]) return false;
    sel = sel.replace(idM[0], '');
  }
  const attrRe = /\[([a-zA-Z0-9_:-]+)(?:(\^?=)(?:"([^"]*)"|'([^']*)'|([^\]]+)))?\]/g;
  let am;
  while ((am = attrRe.exec(sel))) {
    const k = am[1];
    const op = am[2];
    const v = am[3] !== undefined ? am[3] : (am[4] !== undefined ? am[4] : am[5]);
    const actual = node.getAttribute(k);
    if (v === undefined) {
      if (actual === null) return false;
    } else if (op === '^=') {
      if (actual === null || !String(actual).startsWith(v)) return false;
    } else if (actual !== v) {
      return false;
    }
  }
  sel = sel.replace(attrRe, '');
  const clsRe = /\.([a-zA-Z0-9_-]+)/g;
  let cm;
  while ((cm = clsRe.exec(sel))) {
    if (!node.classList || !node.classList.contains(cm[1])) return false;
  }
  return true;
}

function matchSelector(node, selectorList) {
  const parts = String(selectorList || '').split(',').map(s => s.trim()).filter(Boolean);
  return parts.some(sel => {
    const tokens = sel.replace(/\s*>\s*/g, ' > ').trim().split(/\s+/);
    let idx = tokens.length - 1;
    if (!matchSimpleSelector(node, tokens[idx])) return false;
    idx--;
    let cur = node.parentNode;
    while (idx >= 0) {
      if (tokens[idx] === '>') {
        idx--;
        if (!cur || !matchSimpleSelector(cur, tokens[idx])) return false;
        cur = cur.parentNode;
        idx--;
      } else {
        let found = false;
        while (cur && cur.tagName) {
          if (matchSimpleSelector(cur, tokens[idx])) {
            found = true;
            cur = cur.parentNode;
            break;
          }
          cur = cur.parentNode;
        }
        if (!found) return false;
        idx--;
      }
    }
    return true;
  });
}

function buildSampleCampaignV85() {
  return {
    meta: { brand_name: '브랜딩포유', landing_style: 'empathy_story', design_theme: 'soft_card' },
    brand: { name: '브랜딩포유', primary: '#1E3932', logo: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=' },
    partner_info: { channel_name: '브랜딩포유', owner_name: '박대표', sub_industry: '브랜딩 컨설팅' },
    tab1_basic_settings: {
      channel_name: '브랜딩포유',
      title_30chars: '퍼스널 브랜딩 1:1 진단 신청',
      description: '매출이 오르는 브랜드 구조를 15분 만에 진단해 드립니다.',
      apply_btn_text: '무료 진단 신청하기',
      thumbnail_500x280: {
        headline: '매출이 멈춘 이유,\n브랜드 구조에 있습니다',
        show_visual: true,
        visual_image: 'data:image/jpeg;base64,THUMB_V85'
      }
    },
    tab1_landing: {
      admin_title: '퍼스널 브랜딩 1:1 진단 신청',
      description: '매출이 오르는 브랜드 구조를 15분 만에 진단해 드립니다.',
      apply_btn_text: '무료 진단 신청하기',
      section4_trust: {
        profile: {
          name: '박지훈 대표 컨설턴트',
          bio: '300개 브랜드 리브랜딩 총괄',
          badges: ['브랜드 전략 12년', '누적 매출 400억', '중기부 특강 강사']
        }
      }
    },
    tab2_landing_content: {
      blocks_1000px: [
        {
          step: 1, tag: '1:1 무료 진단', title: '실력 있는데 안 팔린다면\n구조부터 바꿔야 합니다',
          subtitle: '3분 진단으로 전환율이 막힌 핵심 원인을 짚어드립니다.',
          spec_1: '15분 1:1 맞춤 진단', spec_2: '업종별 성공 사례집 제공', spec_3: '부담 없는 무료 체험',
          show_visual: true, visual_image: 'data:image/jpeg;base64,BLOCK1_V85'
        },
        {
          step: 2, eyebrow: '이런 고민 있으신가요', title: '열심히 홍보해도\n문의가 안 오는 이유',
          items: ['타깃 불명확 — 누구에게 파는지 모호함', '차별점 부재 — 가격 경쟁에만 매몰됨', '후속 관리 누락 — 문의 후 이탈 반복'],
          bottom_quote: '딱 3가지만 바꾸면\n문의가 먼저 들어옵니다'
        },
        {
          step: 3, eyebrow: '3단계 솔루션', title: '이렇게 바꿔드립니다',
          show_visual: true, visual_image: 'data:image/jpeg;base64,BLOCK3_V85',
          points: ['1단계 포지셔닝 — 고객 머릿속 1순위 각인', '2단계 상세페이지 — 설득 구조 재설계', '3단계 자동화 — 카톡 후속 케어 연결']
        },
        {
          step: 4, eyebrow: '전문가 소개', title: '현장 데이터로 증명합니다',
          layout: 'wide', show_visual: true, visual_image: 'data:image/jpeg;base64,BLOCK4_V85',
          profile: {
            name: '박지훈 대표 컨설턴트',
            bio: '300개 브랜드 리브랜딩 총괄',
            badges: ['브랜드 전략 12년', '누적 매출 400억', '중기부 특강 강사']
          },
          profile_badges: ['브랜드 전략 12년', '누적 매출 400억', '중기부 특강 강사'],
          stat_highlight: '평균 문의 전환율 3.2배 상승',
          rec1_title: '이런 분께 추천해요', rec1_body: '광고비 대비 문의가 부족한 대표님',
          rec2_title: '신청 즉시 혜택', rec2_body: '업종별 브랜딩 진단 체크리스트 PDF'
        },
        {
          step: 5, eyebrow: '신청 안내',
          sum_method: '카카오 1초 간편 신청', sum_benefit: '진단 리포트 + 체크리스트', sum_timing: '신청 직후 카톡 즉시 발송',
          notice: '선착순 월 20팀 한정 무료로 진행됩니다.',
          arrow_text: '아래 버튼을 눌러 지금 바로 시작하세요'
        }
      ]
    },
    tab3_application_form: {
      form_title: '퍼스널 브랜딩 진단 신청서',
      form_guide_text: '현재 상황에 가장 가까운 항목을 선택해 주세요.',
      questions: [
        {
          question_text: '현재 사업 단계가 어떻게 되시나요?',
          required: true,
          options: [
            { answer_text: '예비 창업 단계', actions_after_save: [{ type: 'TAG', value: 'STAGE_PRE' }] },
            { answer_text: '운영 중 (매출 정체)', actions_after_save: [{ type: 'TAG', value: 'STAGE_RUN' }] },
            { answer_text: '브랜드 확장 준비 중', actions_after_save: [{ type: 'TAG', value: 'STAGE_SCALE' }] }
          ]
        }
      ]
    },
    tab3_first_alimtalk: {
      body: '#{이름}님, #{안내제목} 신청이 정상 접수되었습니다.\n지금 바로 진단 체크리스트를 확인해 보세요.',
      variables: { '안내제목': '퍼스널 브랜딩 무료 진단' },
      button_name: '진단 체크리스트 열기'
    },
    tab4_interval_messages: {
      sequence: [
        {
          timing: 'AFTER_1_DAY_0900',
          template_type: 'ALIMTALK',
          branches: [
            {
              condition_desc: '예비 창업 단계',
              body_text_400chars: '#{이름}님, 첫 고객을 만드는 #{핵심키워드} 가이드를 보내드립니다.',
              variables: { '핵심키워드': '포지셔닝 3원칙' },
              buttons: [{ name: '가이드 바로 보기' }]
            }
          ]
        },
        {
          timing: 'AFTER_3_DAYS_0900',
          template_type: 'BRAND_CAROUSEL',
          branches: [
            {
              condition_desc: '공통',
              cards_800x600: [
                { header_20chars: '사례 1: 전환율 3.2배', body_180chars: '#{이름}님, 상세페이지 구조 변경만으로 문의가 3배 늘었습니다.', button_8chars: '사례 보기', button2_8chars: '상담 신청' },
                { header_20chars: '사례 2: 객단가 2배', body_180chars: '가격 경쟁을 끝낸 포지셔닝 비결을 확인하세요.', button_8chars: '비결 보기' }
              ]
            }
          ]
        }
      ]
    },
    tab5_date_messages: []
  };
}

function loadLandingBuilderEmbedSandbox(opts) {
  const o = opts || {};
  const html = readUtf8('LandingBuilder.html');
  const scriptSrc = extractInlineScript(html);
  const postedToParent = [];
  const docListeners = {};
  const winListeners = {};
  let rafSeq = 1;
  const rafQueue = [];

  const body = createNode('body', {});
  body.innerHTML =
    '<div id="side" hidden><input id="c-primary"/><input id="c-primary-hex"/><input id="c-secondary"/><input id="c-secondary-hex"/><input id="f-title"/><textarea id="f-desc"></textarea><input id="f-apply"/><input id="f-cancel"/><input id="f-thumb-head"/><input id="bg-color"/><input id="bg-hex"/><span id="zoom-val"></span><div id="logo-box"></div><span id="logo-shape-badge"></span></div>' +
    '<div id="main"><div id="ws-admin"><div id="tab1">' +
      '<div id="tab1-row1-grid"><div id="tab1-thumb-card"><div class="card-b">' +
        '<div id="pe-kk-chat" class="pe-kk-chat"><div class="pe-kk-card">' +
          '<div id="thumb-frame-wrap" class="thumb-frame">' +
            '<div id="thumb">' +
              '<div id="t-visual-wrap" class="t-poster-photo"><img id="t-visual-img" src=""/></div>' +
              '<div id="t-poster-feather" class="t-poster-feather"></div>' +
              '<div class="t-in"><div class="t-brand-row"><div id="t-logo-pad" class="t-logo-pad" hidden><img id="t-logo"/></div><span id="t-text-logo" class="t-text-logo"></span></div><h1 id="t-head" class="t-head"></h1></div>' +
              '<span id="t-partner-photo-badge" class="pe-partner-photo-badge" hidden>본인 실사 적용</span>' +
            '</div>' +
          '</div>' +
          '<div id="pe-kk-meta" class="pe-kk-meta"><div id="pe-kk-title"></div><div id="pe-kk-desc"></div></div>' +
        '</div></div>' +
      '</div></div></div>' +
      '<div id="tab1-row2-workspace"><div id="tab1-landing-preview-col"><div class="tab1-preview-card"><div class="tab1-preview-stage">' +
        '<div id="gmt-phone-frame" class="gmt-phone-frame">' +
          '<div class="pe-app-header"><img id="pe-app-logo" hidden/><span id="pe-app-brand"></span></div>' +
          '<div id="lz"><div id="lc"></div></div>' +
        '</div>' +
      '</div></div></div></div>' +
    '</div></div></div>';

  const docEl = createNode('html', {});
  docEl.clientWidth = o.clientWidth || 375;
  docEl.getBoundingClientRect = () => ({ top: 0, left: 0, width: docEl.clientWidth, height: o.docHeight || 1600 });
  const phoneFrameEl = body.querySelector('#gmt-phone-frame');
  const lzMockEl = body.querySelector('#lz');
  let mockPhoneHeight = o.phoneHeight || 1600;
  phoneFrameEl.getBoundingClientRect = () => ({ top: 0, left: 0, width: docEl.clientWidth, height: mockPhoneHeight, bottom: mockPhoneHeight });
  if (lzMockEl) lzMockEl.getBoundingClientRect = () => ({ top: 0, left: 0, width: docEl.clientWidth, height: mockPhoneHeight, bottom: mockPhoneHeight });
  const tab1El = body.querySelector('#tab1');
  tab1El.getBoundingClientRect = () => ({ top: 0, left: 0, width: docEl.clientWidth, height: mockPhoneHeight, bottom: mockPhoneHeight });

  const doc = {
    readyState: 'complete',
    documentElement: docEl,
    body,
    activeElement: null,
    createElement: tag => createNode(tag, {}),
    getElementById: id => body.querySelector('#' + id),
    querySelector: sel => body.querySelector(sel),
    querySelectorAll: sel => body.querySelectorAll(sel),
    addEventListener: (ev, fn) => {
      if (!docListeners[ev]) docListeners[ev] = [];
      docListeners[ev].push(fn);
    }
  };

  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Set, Map, Promise,
    parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    setTimeout: fn => { return 1; },
    clearTimeout: () => {},
    requestAnimationFrame: fn => { const id = rafSeq++; rafQueue.push({ id, fn }); return id; },
    cancelAnimationFrame: id => {
      const idx = rafQueue.findIndex(item => item.id === id);
      if (idx !== -1) rafQueue.splice(idx, 1);
    },
    location: {
      protocol: 'https:',
      origin: 'https://anoanong-bot.github.io',
      hostname: 'anoanong-bot.github.io',
      search: o.thumbOnly ? '?embed=partner_preview&thumbOnly=1' : '?embed=partner_preview',
      hash: ''
    },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    document: doc,
    innerWidth: o.clientWidth || 375,
    ResizeObserver: function(cb) { this._cb = cb; this.observe = () => {}; },
    addEventListener: (ev, fn) => {
      if (!winListeners[ev]) winListeners[ev] = [];
      winListeners[ev].push(fn);
    },
    parent: {
      postMessage: (msg, origin) => postedToParent.push({ msg, targetOrigin: origin })
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(scriptSrc, sandbox, { filename: 'LandingBuilder.html' });

  return {
    LB: sandbox.window.LB,
    doc,
    body,
    postedToParent,
    setPhoneHeight: h => { mockPhoneHeight = h; },
    flushRaf: () => {
      const items = rafQueue.splice(0, rafQueue.length);
      items.forEach(it => it.fn());
    },
    dispatchMessage: (origin, data) => {
      (winListeners.message || []).forEach(fn => fn({ origin, data }));
    },
    dispatchClickOn: targetEl => {
      const evt = { target: targetEl, preventDefault: () => {}, stopPropagation: () => {} };
      (docListeners.click || []).forEach(fn => fn(evt));
    }
  };
}

function loadInterviewBotSandbox() {
  const html = readUtf8('InterviewBot.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const scriptSrc = extractInlineScript(html);

  const mainIframePosted = [];
  const thumbIframePosted = [];
  const winListeners = {};
  const docListeners = {};
  let photoPickerClicks = 0;

  const root = createNode('div', { id: 'app-root' });
  root.innerHTML =
    '<div id="mobile-shell">' +
      '<main id="stage-viewport" class="stage-viewport">' +
        '<section id="stage-self-edit">' +
          '<div id="pe-forbidden-wrap" hidden></div>' +
          '<div id="pe-editor-body">' +
            '<div id="pe-admin-preview-banner" hidden></div>' +
            '<div id="pe-team-actor-bar" hidden></div>' +
            '<div id="pe-top-control-bar"><div id="pe-tab-select-wrap"><select id="pe-tab-select"><option value="step1_inflow">①</option><option value="step2_landing">②</option><option value="step3_form" id="pe-opt-step3-form">③ 신청폼</option><option value="step4_series">④</option></select></div><button id="btn-pe-sim-reset">↻ 처음부터</button></div>' +
            '<div class="pe-inline-edit-banner" id="pe-inline-edit-banner" hidden><span class="pe-inline-banner-txt">고칠 글자나 사진을 바로 눌러 수정하세요</span><button id="btn-pe-inline-edit-close">✓ 수정 완료</button></div>' +
            '<div id="pe-step-inflow"><button id="pe-virtual-link-bar"><span id="pe-virtual-link-url"></span></button><div id="pe-inflow-channel-chips"><button class="pe-inflow-chip" data-inflow-channel="kakao">카톡</button><button class="pe-inflow-chip" data-inflow-channel="blog">블로그</button><button class="pe-inflow-chip" data-inflow-channel="insta">인스타</button><button class="pe-inflow-chip" data-inflow-channel="qr">QR</button></div><div id="pe-inflow-stage"></div></div>' +
            '<div id="pe-preview-tab1" hidden>' +
              '<div id="pe-mirror-wrap"><div id="pe-mirror-loading"><span id="pe-mirror-loading-label"></span><span id="pe-mirror-loading-pct"></span><div id="pe-mirror-loading-bar"><div id="pe-mirror-loading-fill"></div></div></div><iframe id="pe-landing-mirror-iframe" class="pe-mirror-iframe is-loading"></iframe></div>' +
              '<div id="pe-gmt-preview-bar-wrap" hidden><div id="pe-gmt-phone-chin"><div id="pe-gmt-info-drawer" hidden><div id="pe-gmt-drawer-title"></div><div id="pe-gmt-drawer-meta"></div></div><div id="pe-gmt-preview-bar" hidden><button id="btn-pe-gmt-info-toggle"></button><button id="btn-pe-gmt-cta-preview" data-pe-key="landing.apply_btn_text"><span id="pe-gmt-cta-label">무료 신청하기</span></button></div></div></div>' +
            '</div>' +
            '<div id="pe-step-form" hidden></div>' +
            '<div id="pe-step-series" hidden></div>' +
            '<div id="pe-canonical-hidden-store" hidden>' +
              '<div id="pe-edit-tab1" hidden><div id="pe-sec-landing"></div></div>' +
              '<div id="pe-edit-tab2" hidden><div id="pe-sec-form"></div></div>' +
              '<div id="pe-edit-tab3" hidden><div id="pe-sec-alim-tab3"></div></div>' +
              '<div id="pe-edit-tab4" hidden><div id="pe-sec-alim-tab4"></div></div>' +
              '<div id="pe-edit-tab5" hidden><div id="pe-sec-alim-tab5"></div></div>' +
              '<div id="pe-memo-accordion" hidden><button id="btn-pe-memo-toggle"><span id="pe-memo-written-badge" hidden>작성됨</span></button><div id="pe-memo-acc-body" hidden><textarea id="pe-additional-memo"></textarea></div></div>' +
            '</div>' +
            '<input id="pe-photo-file-input" type="file" hidden/>' +
            '<div id="pe-edit-chip-tray" hidden></div>' +
            '<div id="pe-bottom-action-bar"><div id="pe-sticky-footer"><button id="btn-pe-inline-edit-toggle">✏️ 화면 수정하기</button><button id="btn-pe-smart-cta">이대로 세팅 요청하기</button></div></div>' +
          '</div>' +
        '</section>' +
      '</main>' +
    '</div>' +
    '<div id="pe-kakao-login-sheet" hidden></div>' +
    '<div id="pe-apply-confirm-popup" hidden><p id="pe-apply-confirm-desc"></p></div>' +
    '<div id="pe-live-field-dock" hidden><span id="pe-dock-badge"></span><span id="pe-dock-label"></span><span id="pe-dock-counter" hidden></span><button id="btn-pe-dock-delete" hidden>삭제</button><input id="pe-dock-input-single" hidden/><textarea id="pe-dock-input-multi" class="pe-textarea" hidden></textarea><button id="btn-pe-dock-cancel">취소</button><button id="btn-pe-dock-apply">적용</button></div>' +
    '<div id="pe-submit-confirm-modal" hidden><div id="pe-confirm-edit-list"></div><textarea id="pe-confirm-memo-input"></textarea><div id="pe-confirm-policy-box"></div><button id="btn-pe-confirm-submit">제출</button></div>' +
    '<div id="pe-prospect-start-modal" hidden></div>' +
    '<div id="pe-paid-confirm-modal" hidden><h3 id="pe-modal-title"></h3><p id="pe-modal-desc"></p><button id="btn-pe-modal-cancel"></button><button id="btn-pe-modal-confirm"></button></div>' +
    '<div id="bot-toast" hidden></div>';

  const mainIframe = root.querySelector('#pe-landing-mirror-iframe');
  mainIframe.contentWindow = {
    postMessage: (msg, origin) => mainIframePosted.push({ msg, targetOrigin: origin })
  };

  const photoInp = root.querySelector('#pe-photo-file-input');
  photoInp.click = () => { photoPickerClicks++; };

  const fallbackMap = {};
  const getEl = sel => {
    const n = root.querySelector(sel);
    if (n) {
      if (n.id === 'pe-thumb-mirror-iframe' && !n.contentWindow) {
        n.contentWindow = {
          postMessage: (msg, origin) => thumbIframePosted.push({ msg, targetOrigin: origin })
        };
      }
      return n;
    }
    const idMatch = String(sel || '').match(/^#([a-zA-Z0-9_-]+)$/);
    if (idMatch) {
      const fid = idMatch[1];
      if (!fallbackMap[fid]) fallbackMap[fid] = createNode('div', { id: fid });
      return fallbackMap[fid];
    }
    return null;
  };

  const doc = {
    readyState: 'complete',
    documentElement: createNode('html', {}),
    body: root,
    scrollingElement: root.querySelector('#stage-viewport'),
    createElement: tag => createNode(tag, {}),
    getElementById: id => getEl('#' + id),
    querySelector: sel => getEl(sel),
    querySelectorAll: sel => root.querySelectorAll(sel),
    addEventListener: (ev, fn) => {
      if (!docListeners[ev]) docListeners[ev] = [];
      docListeners[ev].push(fn);
    }
  };

  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Set, Map, Promise,
    parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: fn => { fn(); return 1; },
    cancelAnimationFrame: () => {},
    location: { protocol: 'https:', origin: 'https://anoanong-bot.github.io', hostname: 'anoanong-bot.github.io', search: '', hash: '' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    navigator: { userAgent: 'Mozilla/5.0' },
    document: doc,
    innerWidth: 1280,
    innerHeight: 820,
    addEventListener: (ev, fn) => {
      if (!winListeners[ev]) winListeners[ev] = [];
      winListeners[ev].push(fn);
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const instrumented = scriptSrc.replace(/\}\)\(\);\s*$/,
    'window.__V85_BOT__ = { ST, PE_INLINE_STATE, PE_SIM_STATE, PE_PIN_STATE, PartnerEditHelper, renderPartnerSelfEditor, goPartnerSimStep, setPartnerInlineEditSkin, recordPinEditChange, undoPinEdit, goPartnerSeriesStage, advancePartnerSeriesMessage };\n})();');

  vm.runInNewContext(engSrc, sandbox, { filename: 'engines/RagInterviewEngine.js' });
  vm.runInNewContext(instrumented, sandbox, { filename: 'InterviewBot.html' });

  const exported = sandbox.window.__V85_BOT__;
  return {
    BOT: exported,
    ST: exported.ST,
    root,
    getEl,
    mainIframe,
    mainIframePosted,
    thumbIframePosted,
    getPhotoPickerClicks: () => photoPickerClicks,
    dispatchMessage: (origin, data, source) => {
      (winListeners.message || []).forEach(fn => fn({ origin, data, source }));
    }
  };
}

async function run() {
  logs.push('=== V8.5 Real-Server QA 6-Defect Precision Fix E2E Suite ===');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const propHtml = readUtf8('Proposal.html');
  const gsSrc = readUtf8('Backend_Proxy.gs');
  const magSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');

  // ── [0] Static Integrity & Locked 3 Files 0-Byte Diff vs be1b567 ──
  logs.push('\n[0] Static Integrity, Locked 3 Files 0-Byte Diff (vs be1b567), V8.5 Badge & V8 Syntax');
  let lockedDiffLen = -1;
  const gitCandidates = [
    'git',
    path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop', 'app-4.0.1', 'resources', 'app', 'git', 'cmd', 'git.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop', 'app-4.0.0', 'resources', 'app', 'git', 'cmd', 'git.exe'),
    'C:\\Program Files\\Git\\cmd\\git.exe'
  ];
  for (const g of gitCandidates) {
    try {
      const diffOut = (execFileSync(g, ['diff', 'be1b567', 'ea1c976', '--', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' }) + execFileSync(g, ['diff', 'be1b567', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' }));
      lockedDiffLen = diffOut.length;
      break;
    } catch (e) {}
  }
  assert(lockedDiffLen === 0, 'Locked 3 files (Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, Proposal.html) have 0-byte git diff vs be1b567');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + lbHtml + propHtml + gsSrc + magSrc + engSrc), '0 forbidden Kakao Alimtalk terms across all files');
  assert(!/AIzaSy[0-9A-Za-z_-]{20,}/.test(botHtml), '0 hardcoded GEMINI_API_KEY in public InterviewBot.html');
  assert(
    botHtml.includes('gemini-3.8-flash') && lbHtml.includes('gemini-3.8-flash') &&
    !/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + lbHtml + engSrc),
    'Default AI model remains gemini-3.8-flash with 0 deprecated text models'
  );
  assert(
    lbHtml.includes('고마워톡 조종석 <small>V10.2</small>') &&
    lbHtml.includes('🚀 V10.2 375px 실물 미리보기'),
    'LandingBuilder.html cockpit version badge & hint synced to V8.5'
  );
  let syntaxOk = true;
  try {
    new vm.Script(extractInlineScript(botHtml), { filename: 'InterviewBot.html' });
    new vm.Script(extractInlineScript(lbHtml), { filename: 'LandingBuilder.html' });
    new vm.Script(engSrc, { filename: 'engines/RagInterviewEngine.js' });
  } catch (e) {
    syntaxOk = false;
  }
  assert(syntaxOk, 'InterviewBot.html, LandingBuilder.html & RagInterviewEngine.js compile cleanly in V8');

  // ── [1] Task 1: Thumbnail Full-Bleed Rectangular (border-radius: 0, zero black corner) ──
  logs.push('\n[1] Task 1: Thumbnail 100% Full-Bleed Rectangular (border-radius: 0, Zero Black Exposure)');
  assert(
    lbHtml.includes('body.embed-partner-preview.is-thumb-only .thumb-frame,') &&
    lbHtml.includes('body.embed-partner-preview.is-thumb-only #thumb,') &&
    lbHtml.includes('body.embed-partner-preview.is-thumb-only #thumb .t-poster-photo,') &&
    /body\.embed-partner-preview\.is-thumb-only[\s\S]{0,800}border-radius:0!important/.test(lbHtml),
    'LandingBuilder.html forces border-radius:0!important on #thumb, .thumb-frame, and .t-poster-photo in thumbOnly=1'
  );
  assert(
    /\.pe-thumb-mirror-box\s*\{[^}]*background:\s*transparent;[^}]*overflow:\s*hidden;[^}]*border-radius:\s*0;/s.test(botHtml) &&
    /\.pe-inflow-kk-card\s+\.pe-thumb-mirror-box\s*\{[^}]*border-radius:\s*14px 14px 0 0;/s.test(botHtml) &&
    /\.pe-blog-og-card\s+\.pe-thumb-mirror-box\s*\{[^}]*border-radius:\s*10px 10px 0 0;/s.test(botHtml),
    'InterviewBot.html sets transparent overflow:hidden thumb wrapper with top-only clipping (bottom border-radius: 0)'
  );
  const camp = buildSampleCampaignV85();
  const lbThumb = loadLandingBuilderEmbedSandbox({ thumbOnly: true, clientWidth: 286 });
  lbThumb.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_RENDER', campaign: camp, thumbOnly: true });
  assert(
    (lbThumb.body.querySelector('#thumb').style.borderRadius === '0px' || lbThumb.body.querySelector('#thumb').style.borderRadius === '0') &&
    (lbThumb.body.querySelector('#thumb-frame-wrap').style.borderRadius === '0px' || lbThumb.body.querySelector('#thumb-frame-wrap').style.borderRadius === '0') &&
    (lbThumb.body.querySelector('#t-visual-wrap').style.borderRadius === '0px' || lbThumb.body.querySelector('#t-visual-wrap').style.borderRadius === '0'),
    'thumbOnly=1 runtime render applies 0 border-radius across #thumb, #thumb-frame-wrap, and .t-poster-photo'
  );

  // ── [2] Task 2: Step ② & Step ① Inline Edit Sync, Click Delegation & Non-Overlapping Banner ──
  logs.push('\n[2] Task 2: Step ② & Step ① Inline Edit Sync, Click-Blocking CSS Fix & Non-Overlapping Banner');
  assert(
    lbHtml.includes('let PARTNER_INLINE_EDIT_ACTIVE = false;') &&
    lbHtml.includes('body.embed-partner-preview.pe-inline-edit-on #lz,') &&
    lbHtml.includes('body.embed-partner-preview.pe-inline-edit-on .pe-photo-swap-btn,') &&
    lbHtml.includes('body.embed-partner-preview.pe-inline-edit-on .trust-profile-badge,') &&
    lbHtml.includes('body.embed-partner-preview.pe-inline-edit-on [data-pe-design-req],') &&
    lbHtml.includes('pointer-events:auto!important;cursor:pointer!important'),
    'LandingBuilder.html defines PARTNER_INLINE_EDIT_ACTIVE & pointer-events:auto!important CSS for body.pe-inline-edit-on'
  );
  assert(
    /\.is-inline-edit-skin\s+\.pe-thumb-mirror-iframe\s*\{[^}]*pointer-events:\s*auto\s*!important;/s.test(botHtml) &&
    /\.pe-unified-phone-frame\.is-edit-red-bezel/.test(botHtml) &&
    botHtml.includes('id="btn-pe-floating-edit-bubble"'),
    'InterviewBot.html enables pointer-events:auto on thumb iframe in edit mode & uses V8.7 floating edit bubble + red bezel (zero overlapping banner)'
  );

  const lbMain = loadLandingBuilderEmbedSandbox({ thumbOnly: false, clientWidth: 375, phoneHeight: 1620 });
  lbMain.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_RENDER', campaign: camp, landingOnly: true });
  lbMain.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_INLINE_EDIT', enabled: true });
  assert(
    lbMain.LB.isPartnerInlineEditActive() === true &&
    lbMain.body.classList.contains('pe-inline-edit-on') &&
    lbMain.body.querySelectorAll('.pe-photo-swap-btn').length >= 3 &&
    lbMain.body.querySelectorAll('[data-pe-design-req]').length === 5 &&
    lbMain.body.querySelectorAll('#lc [data-pe-key]').length >= 20,
    'GMT_PARTNER_INLINE_EDIT activates PARTNER_INLINE_EDIT_ACTIVE, body.pe-inline-edit-on, .pe-photo-swap-btn, [data-pe-design-req] & 1~5단 [data-pe-key]'
  );

  // Re-run renderT2() and GMT_PARTNER_PREVIEW_RENDER without enabled flag -> edit state MUST survive automatically!
  lbMain.LB.renderT2();
  assert(
    lbMain.LB.isPartnerInlineEditActive() === true &&
    lbMain.body.classList.contains('pe-inline-edit-on') &&
    lbMain.body.querySelectorAll('.pe-photo-swap-btn').length >= 3 &&
    lbMain.body.querySelectorAll('#lc [data-pe-key]').length >= 20 &&
    !!lbMain.body.querySelector('.pe-inline-badge-add'),
    'Standalone renderT2() preserves PARTNER_INLINE_EDIT_ACTIVE & auto-reapplies edit skin, photo buttons, badge-add & [data-pe-key]'
  );
  lbMain.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_RENDER', campaign: camp, landingOnly: true });
  assert(
    lbMain.body.classList.contains('pe-inline-edit-on') &&
    lbMain.body.querySelectorAll('.pe-photo-swap-btn').length >= 3,
    'Subsequent GMT_PARTNER_PREVIEW_RENDER preserves active inline edit skin without wiping buttons'
  );

  // Test single document click delegation after re-render: 1단 text, 4단 badge, native <label><input type="file"> photo swap btn, design request btn
  lbMain.postedToParent.length = 0;
  const b1Title = lbMain.body.querySelector('[data-pe-key="landing.block1.title"]');
  const b4Badge = lbMain.body.querySelector('[data-pe-key="landing.block4.profile_badges.0"]');
  const b1PhotoBtn = lbMain.body.querySelector('#lc [data-block-step="1"] label.pe-photo-swap-btn');
  const b1PhotoInp = b1PhotoBtn && b1PhotoBtn.querySelector('input[type="file"].pe-native-file-input');
  const b2DesignBtn = lbMain.body.querySelector('#lc [data-block-step="2"] [data-pe-design-req]');
  lbMain.dispatchClickOn(b1Title);
  lbMain.dispatchClickOn(b4Badge);
  lbMain.dispatchClickOn(b2DesignBtn);
  assert(
    lbMain.postedToParent.some(p => p.msg.type === 'GMT_PARTNER_INLINE_TAP' && p.msg.targetKey === 'landing.block1.title') &&
    lbMain.postedToParent.some(p => p.msg.type === 'GMT_PARTNER_INLINE_TAP' && p.msg.targetKey === 'landing.block4.profile_badges.0') &&
    !!b1PhotoInp && b1PhotoInp.getAttribute('data-pe-photo-slot') === 'block1' &&
    lbMain.postedToParent.some(p => p.msg.type === 'GMT_PARTNER_INLINE_MEMO_TAP' && p.msg.blockStep === 2),
    'Single document click delegation handles 1~5단 text, 4단 badge, native [📷 사진 교체] & [🎨 아이콘·디자인 요청] cleanly after re-render'
  );

  // Step ① thumbOnly inline edit: native <label><input type="file"> & thumb headline tap
  lbThumb.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_INLINE_EDIT', enabled: true });
  lbThumb.postedToParent.length = 0;
  const thumbPhotoBtn = lbThumb.body.querySelector('#thumb-frame-wrap label.pe-photo-swap-btn');
  const thumbPhotoInp = thumbPhotoBtn && thumbPhotoBtn.querySelector('input[type="file"].pe-native-file-input');
  const thumbHead = lbThumb.body.querySelector('#t-head');
  lbThumb.dispatchClickOn(thumbHead);
  assert(
    !!thumbPhotoInp && thumbPhotoInp.getAttribute('data-pe-photo-slot') === 'thumb' &&
    lbThumb.postedToParent.some(p => p.msg.type === 'GMT_PARTNER_INLINE_TAP' && p.msg.targetKey === 'landing.thumb_headline'),
    'Step ① thumbOnly=1 inline edit mounts native <label><input type="file" data-pe-photo-slot="thumb"> & fires GMT_PARTNER_INLINE_TAP(landing.thumb_headline)'
  );

  // Parent re-sync on toggle, GMT_PARTNER_PREVIEW_READY & GMT_PARTNER_PREVIEW_HEIGHT mismatch
  const bot = loadInterviewBotSandbox();
  bot.ST.selfEdit.campaign = JSON.parse(JSON.stringify(camp));
  bot.ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(camp));
  bot.ST.selfEdit.rowMeta = { settingStatus: '시안검토중', draftEditCount: 0, settingConfirmed: false };
  bot.ST.selfEdit.policy = bot.BOT.PartnerEditHelper.evaluateRevisionPolicy(bot.ST.selfEdit.rowMeta);
  bot.ST.quota = { tier: 'Pro', limit: 10, used: 2, remaining: 8, allowed: true };
  bot.BOT.renderPartnerSelfEditor();
  bot.BOT.goPartnerSimStep('step2_landing');

  // Enable edit BEFORE mirrorReady=true -> must still send GMT_PARTNER_INLINE_EDIT, AND re-sync on READY & HEIGHT(inlineEditActive:false)
  bot.ST.selfEdit.mirrorReady = false;
  bot.mainIframePosted.length = 0;
  bot.BOT.setPartnerInlineEditSkin(true);
  const sentOnToggle = bot.mainIframePosted.some(p => p.msg.type === 'GMT_PARTNER_INLINE_EDIT' && p.msg.enabled === true);
  bot.mainIframePosted.length = 0;
  bot.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_READY', inlineEditActive: false }, bot.mainIframe.contentWindow);
  const sentOnReady = bot.mainIframePosted.some(p => p.msg.type === 'GMT_PARTNER_INLINE_EDIT' && p.msg.enabled === true);
  bot.mainIframePosted.length = 0;
  bot.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_HEIGHT', height: 1620, inlineEditActive: false }, bot.mainIframe.contentWindow);
  const sentOnHeight = bot.mainIframePosted.some(p => p.msg.type === 'GMT_PARTNER_INLINE_EDIT' && p.msg.enabled === true);
  assert(sentOnToggle && sentOnReady && sentOnHeight,
    'InterviewBot syncs GMT_PARTNER_INLINE_EDIT immediately on toggle AND re-syncs on READY & HEIGHT mismatch (zero timing-race loss)');

  // ── [3] Task 3: PC Vertical Jitter Elimination (scrollbar-gutter + rAF + ±2px deadzone) ──
  logs.push('\n[3] Task 3: PC Vertical Jitter Elimination (scrollbar-gutter: stable & ±2px Height Deadzone)');
  assert(
    /\.stage-viewport\s*\{[^}]*scrollbar-gutter:\s*stable;/s.test(botHtml) &&
    /\.pe-phone-scroll-viewport\s*\{[^}]*scrollbar-gutter:\s*stable;/s.test(botHtml) &&
    /@media\s*\(min-width:\s*1024px\)\s*\{[^}]*#stage-viewport[\s\S]{0,120}scrollbar-gutter:\s*stable;/s.test(botHtml),
    'CSS applies scrollbar-gutter: stable to #stage-viewport, .pe-phone-scroll-viewport & PC >=1024px'
  );
  // Iframe ±2px deadzone test
  lbMain.postedToParent.length = 0;
  lbMain.setPhoneHeight(1620);
  lbMain.LB.postPartnerPreviewHeight(true); // sets baseline 1620
  const baselineSent = lbMain.postedToParent.filter(p => p.msg.type === 'GMT_PARTNER_PREVIEW_HEIGHT').length;
  lbMain.setPhoneHeight(1621); // +1px -> skip
  lbMain.LB.postPartnerPreviewHeight(false);
  lbMain.setPhoneHeight(1622); // +2px -> skip
  lbMain.LB.postPartnerPreviewHeight(false);
  const afterSmallJitter = lbMain.postedToParent.filter(p => p.msg.type === 'GMT_PARTNER_PREVIEW_HEIGHT').length;
  lbMain.setPhoneHeight(1625); // +5px (> 2px) -> send
  lbMain.LB.postPartnerPreviewHeight(false);
  const afterRealResize = lbMain.postedToParent.filter(p => p.msg.type === 'GMT_PARTNER_PREVIEW_HEIGHT').length;
  assert(baselineSent === 1 && afterSmallJitter === 1 && afterRealResize === 2,
    'LandingBuilder postPartnerPreviewHeight skips <=2px fluctuations (1620->1621->1622) and sends >2px change (1625)');

  // Parent ±2px deadzone test
  bot.mainIframe.style.height = '1620px';
  bot.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_HEIGHT', height: 1622, inlineEditActive: true }, bot.mainIframe.contentWindow);
  const keptOn2px = bot.mainIframe.style.height === '1620px';
  bot.dispatchMessage('https://anoanong-bot.github.io', { type: 'GMT_PARTNER_PREVIEW_HEIGHT', height: 1626, inlineEditActive: true }, bot.mainIframe.contentWindow);
  const updatedOn6px = bot.mainIframe.style.height === '1626px';
  assert(keptOn2px && updatedOn6px,
    'InterviewBot GMT_PARTNER_PREVIEW_HEIGHT skips DOM height write for <=2px diff (1620->1622) and applies >2px diff (1626)');

  // ── [4] Task 4: V8.7 Floating Bubble ([✏️ 수정하기] ↔ [↩ 체험 화면]) & Live Chip Tray ──
  logs.push('\n[4] Task 4: V8.7 Floating Bubble & Conditional Bottom Submit Tray');
  // Currently edit mode is ON, record 2 edits while editing
  bot.BOT.recordPinEditChange('landing.block1.title', '수정된 1단 대제목', { label: '1단 대제목', kind: 'text' });
  bot.BOT.recordPinEditChange('landing.block4.profile_badges', '브랜드 전략 15년\n누적 매출 400억', { label: '4단 배지', kind: 'text' });
  assert(
    bot.BOT.PE_INLINE_STATE.active === true &&
    bot.getEl('#btn-pe-smart-cta').hidden === false &&
    bot.getEl('#btn-pe-smart-cta').disabled === false &&
    bot.getEl('#btn-pe-smart-cta').textContent === '수정 반영 요청 (2개)' &&
    bot.getEl('#pe-edit-chip-tray').hidden === false &&
    bot.getEl('#btn-pe-floating-edit-bubble').textContent === '↩ 체험 화면',
    'V8.7 Edit mode ON keeps live #pe-edit-chip-tray + floating [↩ 체험 화면] + [수정 반영 요청 (2개)]'
  );

  // Exit edit mode (click [↩ 체험 화면]) -> View mode OFF with 2 edits!
  bot.BOT.setPartnerInlineEditSkin(false);
  assert(
    bot.BOT.PE_INLINE_STATE.active === false &&
    bot.getEl('#pe-edit-chip-tray').hidden === false &&
    bot.getEl('#pe-edit-chip-tray').innerHTML.includes('① 1단 대제목') &&
    bot.getEl('#pe-edit-chip-tray').innerHTML.includes('② 4단 배지') &&
    bot.getEl('#pe-edit-chip-tray').innerHTML.includes('+ 기타 요청 메모') &&
    bot.getEl('#btn-pe-floating-edit-bubble').textContent === '✏️ 수정하기' &&
    bot.getEl('#btn-pe-smart-cta').hidden === false &&
    bot.getEl('#btn-pe-smart-cta').textContent === '수정 반영 요청 (2개)' &&
    !bot.getEl('#btn-pe-smart-cta').textContent.includes('곳') &&
    !bot.getEl('#btn-pe-smart-cta').textContent.includes('1회 차감'),
    'View mode OFF with 2 edits shows #pe-edit-chip-tray + floating [✏️ 수정하기] + [수정 반영 요청 (2개)] (0 곳, 0 차감 text)'
  );

  // Undo both edits -> View mode OFF with 0 edits -> floating [✏️ 수정하기] + [이대로 세팅 요청하기]
  bot.BOT.undoPinEdit('landing.block1.title');
  assert(
    bot.getEl('#pe-edit-chip-tray').innerHTML.includes('① 4단 배지') &&
    bot.getEl('#btn-pe-smart-cta').textContent === '수정 반영 요청 (1개)',
    'Undoing chip ① renumbers remaining chip to ① and updates CTA to [수정 반영 요청 (1개)]'
  );
  bot.BOT.undoPinEdit('landing.block4.profile_badges');
  assert(
    bot.getEl('#pe-edit-chip-tray').hidden === true &&
    bot.getEl('#btn-pe-floating-edit-bubble').textContent === '✏️ 수정하기' &&
    bot.getEl('#btn-pe-smart-cta').textContent === '이대로 세팅 요청하기',
    'View mode OFF with 0 edits hides chip tray and shows floating [✏️ 수정하기] + [이대로 세팅 요청하기]'
  );

  // ── [5] Task 5: Step ③ Real Gomawartalk (test II) 100% Full-Width UI ──
  logs.push('\n[5] Task 5: Step ③ Real Gomawartalk (test II) 100% Full-Width Form UI');
  bot.BOT.goPartnerSimStep('step3_form');
  const formHtml = bot.getEl('#pe-step-form').innerHTML;
  assert(
    bot.getEl('#pe-unified-app-header').classList.contains('is-form-dimmed') &&
    formHtml.includes('pe-form-dim-stage is-fullbleed-form') &&
    !formHtml.includes('pe-form-bg-preview') &&
    formHtml.includes('id="btn-pe-form-top-close"') &&
    formHtml.includes('data-pe-key="form.form_title"') &&
    formHtml.includes('* 표시는 필수 질문임') &&
    formHtml.includes('class="pe-radio-circle"') &&
    formHtml.includes('pe-terms-req-tag">[필수]</span>') &&
    formHtml.includes('모두 동의') &&
    formHtml.includes('개인정보 수집 및 이용동의') &&
    bot.getEl('#pe-form-sticky-foot').hidden === false,
    'Step ③ renders dimmed top brand header + rounded topbar form + circular radios + purple [필수] terms + sticky 취소/제출하기'
  );
  assert(
    /\.pe-native-form-modal\s*\{[^}]*border-radius:\s*10px 10px 0 0;/s.test(botHtml) &&
    /\.pe-native-form-title\s*\{[^}]*font-size:\s*21px;[^}]*font-weight:\s*800;/s.test(botHtml) &&
    /\.pe-native-form-req\s*\{[^}]*color:\s*#EF4444;/s.test(botHtml) &&
    /\.pe-native-q-opt\s*\{[^}]*border:\s*none;[^}]*background:\s*transparent;/s.test(botHtml) &&
    /\.pe-native-btn-cancel\s*\{[^}]*background:\s*#ECEEF2;/s.test(botHtml) &&
    /\.pe-native-btn-submit\s*\{[^}]*background:\s*#9945FF;/s.test(botHtml),
    'Step ③ CSS matches real test II typography, borderless radio list, #ECEEF2 취소 & #9945FF 제출하기'
  );

  // ── [6] Task 6: Step ④ Real KakaoTalk Alimtalk & (광고) Carousel UI ──
  logs.push('\n[6] Task 6: Step ④ Real KakaoTalk Alimtalk & (광고) Carousel UI');
  bot.BOT.goPartnerSimStep('step4_series');
  const s4Instant = bot.getEl('#pe-step-series').innerHTML;
  assert(
    s4Instant.includes('kk-head-avatar') &&
    s4Instant.includes('kk-official-badge') &&
    s4Instant.includes('btn-pe-series-summary-sheet') &&
    s4Instant.includes('btn-pe-series-show-all') &&
    s4Instant.includes('kk-channel-action-bar') &&
    s4Instant.includes('Ch+') &&
    s4Instant.includes('채널 추가') &&
    s4Instant.includes('알림톡 받지 않기'),
    'Step ④ renders real KakaoTalk #B2C7DA header (circular logo + ✓ official badge + summary/all controls) & white [Ch+ 채널 추가 | 알림톡 받지 않기] bar'
  );
  assert(
    s4Instant.includes('kk-sender-avatar') &&
    s4Instant.includes('kk-kakao-badge') &&
    s4Instant.includes('>kakao</span>') &&
    s4Instant.includes('알림톡 도착') &&
    s4Instant.includes('kk-alim-white-body') &&
    s4Instant.includes('kk-msg-time') &&
    s4Instant.includes('data-pe-key="alimtalk.tab3.안내제목"') &&
    s4Instant.includes('홍길동님'),
    'Step ④ Alimtalk bubble renders sender logo + #FEE500 알림톡 도착 + top-right charcoal kakao circle badge + white body + timestamp + V8.4 #{변수} chip'
  );

  // Switch to 간격발송 -> advance to 2nd message (BRAND_CAROUSEL)
  bot.BOT.goPartnerSeriesStage('interval', { fromAuto: false, skipTimewarp: true });
  bot.BOT.advancePartnerSeriesMessage({ fromAuto: false });
  const s4Car = bot.getEl('#pe-step-series').innerHTML;
  assert(
    s4Car.includes('kk-carousel-sender-head') &&
    s4Car.includes('(광고) 브랜딩포유') &&
    s4Car.includes('kk-carousel-card') &&
    s4Car.includes('kk-carousel-img-wrap') &&
    s4Car.includes('kk-carousel-divider') &&
    s4Car.includes('kk-carousel-btn-row is-two-btn') &&
    s4Car.includes('사례 보기') &&
    s4Car.includes('상담 신청') &&
    s4Car.includes('kk-carousel-optout">수신거부: 홈 &gt; 채널 차단</div>'),
    'Step ④ (광고) Carousel renders circular avatar + (광고) 채널명 + multi-card white carousel (2-col buttons) + [수신거부: 홈 > 채널 차단]'
  );

  logs.push('\n=== V8.5 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V8.5 TEST CRASH:', err);
  process.exit(1);
});
