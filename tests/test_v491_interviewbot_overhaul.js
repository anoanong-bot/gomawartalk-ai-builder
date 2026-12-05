/**
 * tests/test_v491_interviewbot_overhaul.js
 * V4.9.1 「인터뷰봇 카톡식 좌·우 말풍선 분리 + 모바일 더블서브밋·빈버블 완전 수정 + '방향 잡기' 자유 티키타카 개편 + 4대 랜딩 설득 스타일 JSON 직결」 검증 스위트
 *
 * 검증 항목:
 *  1) 정적 무결성 · ?v=4.9.1 캐시 버스팅 · 금지어/구형모델/음성잔재 0건 · 파일 잠금(LandingBuilder.html / Proposal.html / Backend_Proxy.gs git diff 0바이트)
 *  2) 과제 1: 카카오톡식 좌(고마워, max-width 78%, 4px 18px 18px 18px, 우측하단 시간) · 우(파트너, justify-content: flex-end, margin-left: auto, padding-right: 0, max-width 76%, 18px 4px 18px 18px, 좌측하단 시간) 분리 CSS
 *  3) 과제 2: 동기식 inFlight 락(ST.isSending) + 1,500ms 동일 텍스트 디바운스 + 한글 IME Enter 가드(isComposing/229) + 빈 말풍선 DOM 0건 가드 + 타이핑 취소 시 외부 .chat-bot-group 통째 제거
 *  4) 과제 3: Phase A('방향 잡기') 카톡 흐름·알림톡 전면 퇴출(0건), 짧은 직함/자격 소개 되묻기 + 3요소 요약 카드(① 핵심 대상 · ② 핵심 컨셉 · ③ 랜딩 스타일) + 전문가 확인 질문 & 빠른 답변 칩 2~3개
 *  5) 과제 4: 4대 랜딩 설득 스타일(empathy_story / authority_expert / benefit_commerce / event_recruit) 자동 추천 · 추가 API 0회 칩 전환 · 1/5 배치 반영 · 최종 JSON meta.landing_style ➔ LandingBuilder.html V4.9 normalizeLandingStyle() 100% 호환
 *  6) 기존 자산 무손상 보존: V4.6.3 HEX #1E3932, V4.6.1 #auth-gate & ✕ 모달, V4.6.2 청라ABA 노이즈 격리
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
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

function findGitExe() {
  const cands = [
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.2\\resources\\app\\git\\cmd\\git.exe',
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.1\\resources\\app\\git\\cmd\\git.exe',
    'C:\\Program Files\\Git\\cmd\\git.exe',
    'C:\\Program Files\\Git\\bin\\git.exe'
  ];
  for (const p of cands) {
    if (fs.existsSync(p)) return p;
  }
  return 'git';
}

function loadEngine() {
  const store = {};
  const sandbox = {
    window: {
      __GMT_MOCK_AI: true,
      __GMT_FAST_CHAT: true,
      location: { protocol: 'file:', hostname: '', search: '', href: 'file:///C:/gomawartalk-ai-builder/InterviewBot.html' }
    },
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    console,
    Date,
    Math,
    JSON,
    RegExp,
    Promise,
    setTimeout,
    clearTimeout
  };
  sandbox.global = sandbox;
  sandbox.self = sandbox.window;
  sandbox.window.localStorage = sandbox.localStorage;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data/GomawartalkManual.js'), 'utf8'), sandbox, { filename: 'GomawartalkManual.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data/AlimtalkTemplates.js'), 'utf8'), sandbox, { filename: 'AlimtalkTemplates.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'engines/RagInterviewEngine.js'), 'utf8'), sandbox, { filename: 'RagInterviewEngine.js' });
  return sandbox.window.RagInterviewEngine;
}

function extractLandingBuilderNormalizer(lbHtml) {
  const mKeys = lbHtml.match(/const LANDING_STYLE_KEYS = \[[\s\S]*?\];/);
  const mMeta = lbHtml.match(/const LANDING_STYLE_META = \{[\s\S]*?\n\};\r?\n\r?\nfunction normalizeLandingStyle\(raw\) \{[\s\S]*?\n\}/);
  if (!mKeys || !mMeta) return null;
  const fn = new Function(mKeys[0] + '\n' + mMeta[0] + '\nreturn { LANDING_STYLE_KEYS, normalizeLandingStyle };');
  return fn();
}

// Lightweight DOM stub for runtime testing of InterviewBot anti-double-submit, empty bubble guard & 4-style toggle
function createMiniDom() {
  class MiniEl {
    constructor(tag) {
      this.tagName = String(tag || 'DIV').toUpperCase();
      this.className = '';
      this.id = '';
      this.attributes = {};
      this.children = [];
      this.parentNode = null;
      this.disabled = false;
      this.hidden = false;
      this.value = '';
      this.style = {};
      this.dataset = {};
      this._innerHTML = '';
      this._listeners = {};
      this.scrollTop = 0;
      this.scrollHeight = 40;
      const self = this;
      this.classList = {
        add(...cls) {
          const set = new Set(self.className.split(/\s+/).filter(Boolean));
          cls.forEach(c => set.add(c));
          self.className = Array.from(set).join(' ');
        },
        remove(...cls) {
          const set = new Set(self.className.split(/\s+/).filter(Boolean));
          cls.forEach(c => set.delete(c));
          self.className = Array.from(set).join(' ');
        },
        toggle(c, force) {
          const has = this.contains(c);
          const next = force !== undefined ? !!force : !has;
          if (next) this.add(c); else this.remove(c);
          return next;
        },
        contains(c) {
          return self.className.split(/\s+/).filter(Boolean).includes(c);
        }
      };
    }
    set innerHTML(v) {
      this._innerHTML = String(v == null ? '' : v);
      this.children = [];
      // Parse simple direct child structures we query in tests
      if (this._innerHTML.includes('class="chat-bot-col"')) {
        const col = new MiniEl('div');
        col.className = 'chat-bot-col';
        col.parentNode = this;
        this.children.push(col);
      }
      if (this._innerHTML.includes('data-landing-style-widget')) {
        const w = new MiniEl('div');
        w.className = 'landing-style-widget';
        w.setAttribute('data-landing-style-widget', '1');
        w._innerHTML = this._innerHTML;
        w.parentNode = this;
        const preview = new MiniEl('div');
        preview.className = 'landing-style-preview';
        preview.setAttribute('data-landing-style-preview', '1');
        preview.parentNode = w;
        w.children.push(preview);
        ['empathy_story', 'authority_expert', 'benefit_commerce', 'event_recruit'].forEach(k => {
          const chip = new MiniEl('button');
          chip.className = 'landing-style-chip';
          chip.setAttribute('data-landing-style-chip', k);
          chip.parentNode = w;
          w.children.push(chip);
        });
        this.children.push(w);
      }
    }
    get innerHTML() {
      if (this.children.length) {
        return this._innerHTML + this.children.map(c => c.outerHTML || c.innerHTML).join('');
      }
      return this._innerHTML;
    }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
    removeAttribute(k) { delete this.attributes[k]; }
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i !== -1) this.children.splice(i, 1);
      child.parentNode = null;
      return child;
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }
    addEventListener(ev, fn) {
      if (!this._listeners[ev]) this._listeners[ev] = [];
      this._listeners[ev].push(fn);
    }
    focus() {}
    closest(sel) {
      let cur = this;
      while (cur) {
        if (matchesSel(cur, sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = node => {
        for (const ch of node.children) {
          if (matchesSel(ch, sel)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
  }
  function matchesSel(el, sel) {
    if (!el || !sel) return false;
    if (sel.startsWith('.')) return el.classList.contains(sel.slice(1));
    if (sel.startsWith('#')) return el.id === sel.slice(1);
    const attrM = sel.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
    if (attrM) {
      const v = el.getAttribute(attrM[1]);
      return attrM[2] !== undefined ? v === attrM[2] : v !== null;
    }
    return false;
  }
  return { MiniEl };
}

(async function main() {
  const botHtml = fs.readFileSync(path.join(ROOT, 'InterviewBot.html'), 'utf8');
  const engSrc = fs.readFileSync(path.join(ROOT, 'engines/RagInterviewEngine.js'), 'utf8');
  const lbHtml = fs.readFileSync(path.join(ROOT, 'LandingBuilder.html'), 'utf8');
  const propHtml = fs.readFileSync(path.join(ROOT, 'Proposal.html'), 'utf8');
  const gsSrc = fs.readFileSync(path.join(ROOT, 'Backend_Proxy.gs'), 'utf8');
  const manualSrc = fs.readFileSync(path.join(ROOT, 'data/GomawartalkManual.js'), 'utf8');

  // [1] Static Integrity, Cache Bust ?v=4.9.1, Zero Forbidden Terms & Strict File Lock
  logs.push('\n[1] Static Integrity, ?v=4.9.1 Cache Bust & Strict File Lock (LandingBuilder/Proposal/Backend_Proxy)');
  assert(botHtml.includes('engines/RagInterviewEngine.js?v=4.9.1'), 'InterviewBot.html loads RagInterviewEngine.js?v=4.9.1');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + engSrc + lbHtml + propHtml + gsSrc + manualSrc), '0 banned newsletter words across entire codebase');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + engSrc + lbHtml + propHtml + gsSrc), '0 legacy text Gemini model names');
  assert(!/들려주세요|들려주기|말해주세요|말하듯/.test(botHtml + engSrc), '0 voice-based phrases in InterviewBot.html & RagInterviewEngine.js');
  assert(!/AIza[0-9A-Za-z_-]{20,}/.test(botHtml), '0 hardcoded Gemini API keys in InterviewBot.html');

  const botInline = botHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert(!!botInline, 'InterviewBot.html inline script extracted cleanly');
  new vm.Script(botInline[1], { filename: 'InterviewBot.html' });
  new vm.Script(engSrc, { filename: 'RagInterviewEngine.js' });
  assert(true, 'InterviewBot.html & engines/RagInterviewEngine.js compile cleanly in V8');

  const gitExe = findGitExe();
  ['LandingBuilder.html', 'Proposal.html', 'Backend_Proxy.gs'].forEach(f => {
    const unstaged = execFileSync(gitExe, ['diff', '--', f], { cwd: ROOT, encoding: 'utf8' });
    const staged = execFileSync(gitExe, ['diff', '--cached', '--', f], { cwd: ROOT, encoding: 'utf8' });
    assert(unstaged.length === 0 && staged.length === 0, 'FILE LOCK: ' + f + ' git diff is 0 bytes');
  });

  // [2] Task 1: KakaoTalk Left/Right Bubble Alignment CSS & Layout Isolation
  logs.push('\n[2] Task 1: KakaoTalk Left (Gomawar) vs Right (Partner) Bubble Alignment CSS');
  const chatStreamCss = (botHtml.match(/#chat-stream\s*\{[\s\S]*?\}/) || [''])[0];
  const botGroupCss = (botHtml.match(/\.chat-bot-group\s*\{[\s\S]*?\}/) || [''])[0];
  const botBubbleCss = (botHtml.match(/\.chat-bot-bubble\s*\{[\s\S]*?\}/) || [''])[0];
  const userRowCss = (botHtml.match(/\.chat-user-row\s*\{[\s\S]*?\}/) || [''])[0];
  const userBubbleCss = (botHtml.match(/\.chat-user-bubble\s*\{[\s\S]*?\}/) || [''])[0];

  assert(/padding:\s*14px\s+12px\s+22px/.test(chatStreamCss), '#chat-stream applies symmetric 12px left/right edge padding');
  assert(/justify-content:\s*flex-start/.test(botGroupCss) && /padding-right:\s*0/.test(botGroupCss) && !/padding-right:\s*44px/.test(botGroupCss), '.chat-bot-group aligns flush left with 0 right-padding interference');
  assert(/max-width:\s*78%/.test(botBubbleCss) && /border-radius:\s*4px\s+18px\s+18px\s+18px/.test(botBubbleCss), '.chat-bot-bubble uses max-width 78% and sharp top-left radius (4px 18px 18px 18px)');
  assert(/width:\s*100%/.test(userRowCss) && /display:\s*flex/.test(userRowCss) && /justify-content:\s*flex-end/.test(userRowCss) && /margin-left:\s*auto/.test(userRowCss) && /padding-right:\s*0/.test(userRowCss) && !/padding-right:\s*44px/.test(userRowCss), '.chat-user-row aligns flush right (width 100%, flex-end, margin-left: auto, 0px extra right gap)');
  assert(/max-width:\s*76%/.test(userBubbleCss) && /border-radius:\s*18px\s+4px\s+18px\s+18px/.test(userBubbleCss), '.chat-user-bubble uses max-width 76% and sharp top-right radius (18px 4px 18px 18px)');
  assert(/<span class="chat-time">' \+ esc\(formatKoreanTimeNow\(\)\) \+ '<\/span>' \+\r?\n\s*'<div class="chat-user-bubble">/.test(botHtml), 'Partner timestamp sits bottom-left of dark navy bubble ([시간] [말풍선])');
  assert(/<div class="chat-bot-bubble' \+ extraCls \+ '">' \+ item\.html \+ '<\/div>' \+\r?\n\s*\(isLast \? '<span class="chat-time">/.test(botHtml), 'Gomawar timestamp sits bottom-right of white bubble ([말풍선] [시간])');

  // [3] Task 2: Anti-Double-Submit (inFlight Lock + 1500ms Debounce + IME Guard) & Zero Empty Bot Bubble Rows
  logs.push('\n[3] Task 2: Anti-Double-Submit (inFlight Lock + Debounce + IME) & Zero Empty Bot Rows');
  assert(botHtml.includes('if (ST.isSending) return null;'), 'Synchronous inFlight lock (ST.isSending) guards top of runBrainDumpAnalysis');
  assert(botHtml.includes('ST.lastSentText === rawInput && (nowTs - (ST.lastSentAt || 0)) < 1500'), '1,500ms identical-text debounce guard prevents rapid double-send & double quota deduction');
  assert(botHtml.includes('if (e.isComposing || e.keyCode === 229) return;'), 'Korean IME composition Enter guard (isComposing || keyCode === 229) present');
  assert(/finally\s*\{\r?\n\s*ST\.isSending\s*=\s*false;/.test(botHtml), 'ST.isSending always unlocked cleanly in finally block');
  assert(botHtml.includes('function isBlankBubbleHtml(html)') && botHtml.includes('function cleanupEmptyBotGroups(container)'), 'Blank bubble filter & empty .chat-bot-group cleanup helpers mounted');

  // Runtime test of empty bubble guard + typing-cancel outer .chat-bot-group removal + inFlight lock & debounce
  const { MiniEl } = createMiniDom();
  const csStub = new MiniEl('div');
  csStub.id = 'chat-stream';
  const sendBtnStub = new MiniEl('button');
  sendBtnStub.id = 'btn-gemini-send';
  const taStub = new MiniEl('textarea');
  taStub.id = 'brain-dump-textarea';
  const barStub = new MiniEl('div');
  barStub.id = 'gemini-chat-bar';

  const fnIsBlank = botHtml.match(/function isBlankBubbleHtml\(html\) \{[\s\S]*?\r?\n\}/)[0];
  const fnCleanup = botHtml.match(/function cleanupEmptyBotGroups\(container\) \{[\s\S]*?\r?\n\}/)[0];
  const fnCancel = botHtml.match(/function cancelActiveChatSequence\(\) \{[\s\S]*?\r?\n\}/)[0];
  const fnAppend = botHtml.match(/function appendBotChatSequence\(bubbles, opts\) \{[\s\S]*?\r?\n\}/)[0];
  const fnBindBar = botHtml.match(/function bindGeminiChatBarEvents\(opts\) \{[\s\S]*?\r?\n\}/)[0];

  const activeTimers = new Set();
  const activeResolvers = new Set();
  const rtST = { chatSeq: 0, isSending: false, brainDumpText: '' };
  let analyzeCalls = 0;
  const rtApi = new Function(
    'ST', '$', '$$', 'document', 'activeChatTimers', 'activeChatResolvers', 'kgmChatTimers',
    'ensureChatDateCapsule', 'hideBottomSheet', 'calcBubblePacing', 'getManagerAvatarSvg',
    'scrollChatToBottom', 'scalePacingMs', 'scheduleChatTimer', 'esc', 'formatKoreanTimeNow',
    'syncGeminiChatBarHeight', 'runBrainDumpAnalysis',
    'let chatSeqId = 0;\n' + fnIsBlank + '\n' + fnCleanup + '\n' + fnCancel + '\n' + fnAppend + '\n' + fnBindBar +
    '\nreturn { isBlankBubbleHtml, cleanupEmptyBotGroups, cancelActiveChatSequence, appendBotChatSequence, bindGeminiChatBarEvents };'
  )(
    rtST,
    sel => (sel === '#chat-stream' ? csStub : sel === '#btn-gemini-send' ? sendBtnStub : sel === '#brain-dump-textarea' ? taStub : sel === '#gemini-chat-bar' ? barStub : null),
    (sel, root) => (root || csStub).querySelectorAll(sel),
    { createElement: tag => new MiniEl(tag) },
    activeTimers,
    activeResolvers,
    {},
    () => {},
    () => {},
    list => ({ steps: list.map(() => ({ preDotsPauseMs: 0, dotsMs: 25 })), sheetDelayMs: 0 }),
    () => '<svg></svg>',
    () => {},
    ms => ms,
    (fn, ms) => { const id = setTimeout(() => { activeTimers.delete(id); fn(); }, ms); activeTimers.add(id); return id; },
    s => String(s || ''),
    () => '오후 2:55',
    () => {},
    () => { analyzeCalls++; }
  );

  // Blank bubbles produce 0 DOM rows
  await rtApi.appendBotChatSequence(['', '   ', '<div>  &nbsp; </div>'], { instant: true });
  assert(csStub.querySelectorAll('.chat-bot-group').length === 0, 'Runtime: Blank/whitespace bot messages create 0 .chat-bot-group rows');

  // Typing-in-progress cancelled mid-flight removes the ENTIRE outer .chat-bot-group container (0 orphan Gomawar rows!)
  const pPending = rtApi.appendBotChatSequence(['첫 번째 실제 응답입니다'], { instant: false });
  assert(csStub.querySelectorAll('.chat-typing-dots').length === 1 && csStub.querySelectorAll('.chat-bot-group').length === 1, 'Runtime: Typing dots active inside .chat-bot-group');
  rtApi.cancelActiveChatSequence();
  await pPending;
  assert(csStub.querySelectorAll('.chat-bot-group').length === 0 && csStub.querySelectorAll('.chat-typing-dots').length === 0, 'Runtime: Cancelling typing dots removes ENTIRE outer .chat-bot-group (0 empty Gomawar avatar shells)');

  // IME Enter guard runtime check
  rtApi.bindGeminiChatBarEvents({});
  sendBtnStub.disabled = false;
  taStub.onkeydown({ key: 'Enter', isComposing: true, keyCode: 229, preventDefault() {} });
  taStub.onkeydown({ key: 'Enter', isComposing: false, keyCode: 229, preventDefault() {} });
  assert(analyzeCalls === 0, 'Runtime: Korean IME Enter (isComposing / keyCode 229) triggers 0 sends');
  taStub.onkeydown({ key: 'Enter', isComposing: false, keyCode: 13, preventDefault() {} });
  assert(analyzeCalls === 1, 'Runtime: Non-composing Enter triggers exactly 1 send');
  rtST.isSending = true;
  sendBtnStub.onclick({ preventDefault() {}, stopPropagation() {} });
  taStub.onkeydown({ key: 'Enter', isComposing: false, keyCode: 13, preventDefault() {} });
  assert(analyzeCalls === 1, 'Runtime: Rapid click/Enter while ST.isSending=true triggers 0 extra sends');

  // [4] Task 3: Phase A '방향 잡기' 카톡 흐름 전면 퇴출 & 3요소 요약 카드 + 확인 질문·빠른 답변 칩
  logs.push('\n[4] Task 3: Phase A Zero Kakao-Flow Leakage, 3-Element Summary Card & Free Tiki-Taka Quick Replies');
  const Engine = loadEngine();
  const Consult = Engine.Consult;

  // 4-1. Short org + title + credentials intro -> needsTopicFollowUp=true, 0 알림톡 여정, 2~3 quickReplies
  const introRes = Consult.localAnalyzeBrainDump('청라 ABA 아동발달연구소 민건홍 연구소장 국제행동분석가 (BCBA, QBA, KBA)', { isRevision: false });
  assert(introRes.needsTopicFollowUp === true && !introRes.cleanTopic, 'Short org/title/credential intro triggers natural follow-up instead of premature conclusion');
  assert(!/알림톡\s*여정|카톡\s*흐름|7일\s*뒤|14일\s*뒤/.test(introRes.gomawarFollowUp + ' ' + introRes.gomawarSummary), 'Intro follow-up contains 0 mentions of 알림톡 여정 / 카톡 흐름 / 7일·14일 뒤');
  assert(Array.isArray(introRes.quickReplies) && introRes.quickReplies.length >= 2 && introRes.quickReplies.length <= 3, 'Intro follow-up provides 2~3 tap-to-answer quickReplies (' + (introRes.quickReplies || []).length + ')');

  // 4-2. Full Phase A Cheongna ABA Group 1 -> 0 카톡 흐름/알림톡 in Phase A fields + 3 elements + confirmation Q + quick replies
  const cnaba1Input = "청라ABA아동발달연구소 민건홍 원장님(홈페이지 www.cnaba.co.kr)의 4개 그룹 중 첫 번째인 '1그룹(영유아 치료 시작 고민)' 부모님 대상 랜딩 페이지와 고마워톡 시리즈를 기획하고 싶어요. 타깃은 말이 늦거나 발달이 걱정되지만 주변에서 아빠도 늦게 말했잖아라며 기다려 보라고 하거나, 병원 진단 예약만 기다리며 막막해하는 영유아 부모님이에요. 1그룹 발달관찰가이드 1-1~1-5회차 핵심 맥락(호명 반응, 눈맞춤, 가리키기, Social ABCs 놀이 코칭, EIBI 임상 근거, 청라ABA 개별화 교육)을 녹여 주세요.";
  const cnaba1 = Consult.localAnalyzeBrainDump(cnaba1Input, { isRevision: false });
  const phaseAText1 = [cnaba1.consultingReply, cnaba1.gomawarSummary, cnaba1.targetAudience, cnaba1.conceptSummary, cnaba1.followUpQuestion, (cnaba1.quickReplies || []).join(' ')].join(' ');
  assert(cnaba1.flowPreview === '', 'Phase A local analysis outputs empty flowPreview (카톡 흐름 retired from Phase A)');
  assert(!/카톡\s*흐름|알림톡|7일\s*뒤|14일\s*뒤|며칠\s*뒤\s*자동/.test(phaseAText1), 'Phase A briefing, summary & questions contain 0 mentions of 카톡 흐름 / 알림톡 / 후속 발송');
  assert(cnaba1.targetAudience && cnaba1.conceptSummary && cnaba1.recommendedLandingStyle === 'empathy_story', 'Cheongna ABA Group 1 extracts ① targetAudience, ② conceptSummary & ③ recommends empathy_story');
  assert(cnaba1.followUpQuestion && cnaba1.followUpQuestion.length >= 12 && Array.isArray(cnaba1.quickReplies) && cnaba1.quickReplies.length >= 2, 'Phase A generates director followUpQuestion + 2~3 quickReplies');
  assert(!/②\s*카톡\s*흐름/.test(botHtml), 'InterviewBot.html completely eradicated "② 카톡 흐름" from Phase A UI');
  assert(engSrc.includes('Phase A에서는 절대 알림톡/카톡 흐름을 언급하지 마세요'), 'RagInterviewEngine.js Phase A AI prompt explicitly forbids 알림톡/카톡 흐름');

  // [5] Task 4: 4 Landing Persuasion Styles Recommendation, Zero-Token Card Switch & LandingBuilder V4.9 JSON Compatibility
  logs.push('\n[5] Task 4: 4 Landing Persuasion Styles Auto-Rec, Zero-Token Toggle & LandingBuilder V4.9 Compatibility');
  const lbNorm = extractLandingBuilderNormalizer(lbHtml);
  assert(!!lbNorm && Array.isArray(lbNorm.LANDING_STYLE_KEYS) && lbNorm.LANDING_STYLE_KEYS.length === 4, 'LandingBuilder.html V4.9 LANDING_STYLE_KEYS & normalizeLandingStyle() extracted');
  assert(JSON.stringify(Engine.LANDING_STYLE_KEYS) === JSON.stringify(lbNorm.LANDING_STYLE_KEYS), 'InterviewBot Engine LANDING_STYLE_KEYS 100% identical to LandingBuilder.html V4.9');

  const cnaba3 = Consult.localAnalyzeBrainDump('청라ABA아동발달연구소 3그룹 타 기관 전원 고민 부모님 대상입니다. 기존 치료 효과가 더디고 임상 근거와 BCBA 원장 직접 3단계 전문 시스템을 검증받고 싶은 분들께 1:1 정밀 진단 상담을 제안하려 합니다.', { isRevision: false });
  const commerce = Consult.localAnalyzeBrainDump('신규 고객 첫 방문 30% 할인 쿠폰과 무료 체험권 혜택을 강조해서 바로 예약 전환을 만들고 싶어요.', { isRevision: false });
  const eventRec = Consult.localAnalyzeBrainDump('다음 주 토요일 학부모 무료 입시 설명회 및 14일 공부 습관 챌린지 선착순 참가자를 모집하려 합니다.', { isRevision: false });

  assert(cnaba1.recommendedLandingStyle === 'empathy_story', 'Style Auto-Rec [1/4]: Cheongna ABA Group 1 (불안 영유아 부모) -> empathy_story');
  assert(cnaba3.recommendedLandingStyle === 'authority_expert', 'Style Auto-Rec [2/4]: Cheongna ABA Group 3 (타 기관 전원·임상 근거) -> authority_expert');
  assert(commerce.recommendedLandingStyle === 'benefit_commerce', 'Style Auto-Rec [3/4]: Coupon/Benefit/Trial -> benefit_commerce');
  assert(eventRec.recommendedLandingStyle === 'event_recruit', 'Style Auto-Rec [4/4]: Seminar/Challenge Recruit -> event_recruit');

  // Render summary card HTML and verify 3 elements + 4 interactive style chips + zero 카톡 흐름 + zero-token switch
  const fnStyleMeta = botHtml.match(/function getLandingStyleMetaSafe\(styleKey\) \{[\s\S]*?\r?\n\}/)[0];
  const fnPreviewInner = botHtml.match(/function buildLandingStylePreviewInnerHtml\(styleKey\) \{[\s\S]*?\r?\n\}/)[0];
  const fnBuildCard = botHtml.match(/function buildPhaseASummaryCardHtml\(res, activeStyleKey\) \{[\s\S]*?\r?\n\}/)[0];
  const fnSelectStyle = botHtml.match(/function selectPhaseALandingStyle\(styleKey\) \{[\s\S]*?\r?\n\}/)[0];

  const cardCs = new MiniEl('div');
  const cardST = {
    subIndustry: cnaba1.subIndustry,
    landingStyle: cnaba1.recommendedLandingStyle,
    phaseAConcept: { landingStyle: cnaba1.recommendedLandingStyle },
    brainBriefing: Object.assign({}, cnaba1),
    customScenarioData: Object.assign({}, cnaba1.customScenarioData),
    examplesPrefetchKey: 'prev-key'
  };
  const cardApi = new Function(
    'Consult', 'ST', '$', '$$', 'esc', 'toCleanDisplayText',
    fnStyleMeta + '\n' + fnPreviewInner + '\n' + fnBuildCard + '\n' + fnSelectStyle +
    '\nreturn { buildPhaseASummaryCardHtml, selectPhaseALandingStyle };'
  )(
    Consult,
    cardST,
    sel => (sel === '#chat-stream' ? cardCs : null),
    (sel, root) => (root || cardCs).querySelectorAll(sel),
    s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    Engine.toCleanDisplayText
  );

  const cardHtml = cardApi.buildPhaseASummaryCardHtml(cnaba1, 'empathy_story');
  assert(cardHtml.includes('① 핵심 대상') && cardHtml.includes('② 핵심 컨셉') && cardHtml.includes('③ 랜딩 스타일'), 'Summary card renders exact 3 elements (① 핵심 대상, ② 핵심 컨셉, ③ 랜딩 스타일)');
  assert(!/카톡\s*흐름|알림톡/.test(cardHtml), 'Summary card HTML contains 0 mentions of 카톡 흐름 / 알림톡');
  assert(Engine.LANDING_STYLE_KEYS.every(k => cardHtml.includes('data-landing-style-chip="' + k + '"')), 'Summary card renders all 4 interactive landing style selector chips');

  // Mount card HTML into mini DOM and click-switch to authority_expert (0 API tokens!)
  const cardWrap = new MiniEl('div');
  cardWrap.innerHTML = cardHtml;
  cardCs.appendChild(cardWrap);
  const switched = cardApi.selectPhaseALandingStyle('authority_expert');
  const previewNode = cardCs.querySelector('[data-landing-style-preview]');
  assert(switched === 'authority_expert' && cardST.landingStyle === 'authority_expert' && cardST.phaseAConcept.landingStyle === 'authority_expert' && cardST.examplesPrefetchKey === '', 'Zero-token style chip switch updates ST.landingStyle, phaseAConcept & invalidates 1/5 cache');
  assert(previewNode && /권위·전문가형/.test(previewNode.innerHTML) && /정밀 문제 진단/.test(previewNode.innerHTML) && /1:1 진단·상담 예약/.test(previewNode.innerHTML), 'Zero-token style chip switch instantly updates 5-step persuasion flow preview & CTA tone');

  // Downstream 1/5 batch & final assembleCampaign JSON -> LandingBuilder V4.9 normalizeLandingStyle() 100% compatibility
  for (const styleKey of Engine.LANDING_STYLE_KEYS) {
    const batchOut = await Consult.generateConsultExamplesBatch({
      sectorId: cnaba1.sectorId,
      subIndustry: cnaba1.subIndustry,
      refinedCategory: cnaba1.refinedCategory,
      targetAudience: cnaba1.targetAudience,
      targetPainPoint: cnaba1.targetPainPoint,
      coreOffer: cnaba1.coreOffer,
      keyPillars: cnaba1.keyPillars,
      landingStyle: styleKey,
      customScenarioInput: cnaba1.cleanTopic
    });
    assert(batchOut && batchOut.examplesMap && Array.isArray(batchOut.examplesMap[1]) && batchOut.examplesMap[1].length === 3, '1/5 batch drafts generated cleanly for landingStyle=' + styleKey);

    const master = Consult.assembleCampaign(null, {
      sectorId: cnaba1.sectorId,
      subIndustry: cnaba1.subIndustry,
      brandName: '청라ABA아동발달연구소',
      landingStyle: styleKey,
      targetAudience: cnaba1.targetAudience,
      targetPainPoint: cnaba1.targetPainPoint,
      coreOffer: cnaba1.coreOffer,
      conceptSummary: cnaba1.conceptSummary,
      keyPillars: cnaba1.keyPillars,
      phaseAConcept: {
        refinedCategory: cnaba1.refinedCategory,
        targetAudience: cnaba1.targetAudience,
        targetPainPoint: cnaba1.targetPainPoint,
        coreOffer: cnaba1.coreOffer,
        conceptSummary: cnaba1.conceptSummary,
        landingStyle: styleKey,
        keyPillars: cnaba1.keyPillars
      },
      answers: {
        1: cnaba1.cleanTopic,
        2: batchOut.examplesMap[2][0],
        3: batchOut.examplesMap[3][0],
        4: batchOut.examplesMap[4][0],
        5: '건너뛰기'
      }
    });
    const cockpitNormalized = lbNorm.normalizeLandingStyle(master.meta && master.meta.landing_style);
    assert(
      master.meta && master.meta.landing_style === styleKey &&
      master.tab2_landing_content && master.tab2_landing_content.landing_style === styleKey &&
      master.meta.campaign_essence && master.meta.campaign_essence.landingStyle === styleKey &&
      cockpitNormalized === styleKey,
      'assembleCampaign() JSON meta.landing_style="' + styleKey + '" is 100% compatible with LandingBuilder.html V4.9 normalizeLandingStyle()'
    );
  }

  // [6] Existing Asset Preservation (V4.6.3 HEX #1E3932, V4.6.1 Auth Gate & Exit Modal, V4.6.2 Noise Isolation)
  logs.push('\n[6] Existing Asset Preservation (V4.6.3 HEX #1E3932 · V4.6.1 Auth Gate/Modal · V4.6.2 Noise Guard)');
  assert(botHtml.includes('id="custom-color-hex-input"') && botHtml.includes('placeholder="#1E3932"') && botHtml.includes('function applyCustomBrandHex('), 'V4.6.3 Brand Color HEX direct input (#1E3932) preserved 100%');
  assert(botHtml.includes('id="auth-gate"') && botHtml.includes('id="exit-confirm-modal"') && botHtml.includes('function purgeStaleDraftAndSessionStorage()'), 'V4.6.1 #auth-gate fresh login & ✕ exit confirmation modal preserved 100%');
  assert(!/www\.cnaba|cnaba\.co\.kr|홈페이지\s*www/i.test(phaseAText1), 'V4.6.2 Turn 1 URL noise isolation preserved 100%');

  logs.push('\n=== V4.9.1 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  console.log(logs.join('\n'));
  process.exit(fail > 0 ? 1 : 0);
})();
