'use strict';

/**
 * V10.5-2 Lean Direct-Input & Hint Accordion UX + Copy Quality & Zero Mid-Word Truncation
 *         + Scroll-Top Lock (scrollTop=0) + Attendance/Reaction Branching 72h Closing Blueprint
 *         + PC Split-Screen CTA Alignment Fix Suite
 * -----------------------------------------------------------------------------------------
 * ① 4-File 0-Byte Lock Verification, Static Integrity, v10.5-2 Badge & Engine Cache Buster
 * ② Lean Direct-Input + No-Freebie Pass + Collapsed Hint Accordion (Steps 2, 3, 4)
 * ③ Copy Quality & Zero Mid-Word Truncation ("wiki를 만드는 방법을 알려주는 강의" + long hesitation)
 * ④ Scroll-Top Lock (`scrollTop === 0` & first question/headline `0 <= top <= 220`) across Steps 1~4 & Blueprint
 * ⑤ Branching 72h Closing Blueprint for Live/Event AND Consultation/Direct Offer + 0 `#{@...}` Kakao Preview
 * ⑥ PC Split-Screen (1280x800) & Mobile (390x780) CTA Center Alignment (`<= 4px`) + Operator View Toggle
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const vm = require('vm');
const crypto = require('crypto');
const { execFileSync, spawn } = require('child_process');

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

function findGitExecutable() {
  const candidates = [
    'git',
    'C:\\Program Files\\Git\\cmd\\git.exe',
    path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop', 'app-4.0.1', 'resources', 'app', 'git', 'cmd', 'git.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'GitHubDesktop', 'app-4.0.0', 'resources', 'app', 'git', 'cmd', 'git.exe')
  ];
  for (const c of candidates) {
    try {
      execFileSync(c, ['--version'], { stdio: 'ignore' });
      return c;
    } catch (e) {}
  }
  return 'git';
}

function findBrowserExecutable() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('No headless Chrome or Edge executable found');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on('error', reject);
  });
}

function httpGetJson(urlStr) {
  return new Promise((resolve, reject) => {
    http.get(urlStr, res => {
      let data = '';
      res.on('data', ch => { data += ch; });
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

class MinimalCdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.socket = null;
    this.buf = Buffer.alloc(0);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  connect() {
    return new Promise((resolve, reject) => {
      const u = new URL(this.wsUrl);
      const key = crypto.randomBytes(16).toString('base64');
      const req = http.request({
        host: u.hostname,
        port: Number(u.port),
        path: u.pathname + u.search,
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Key': key,
          'Sec-WebSocket-Version': '13'
        }
      });
      req.on('upgrade', (res, socket, head) => {
        this.socket = socket;
        if (head && head.length) this._onData(head);
        socket.on('data', chunk => this._onData(chunk));
        socket.on('error', () => {});
        resolve();
      });
      req.on('error', reject);
      req.end();
    });
  }
  _onData(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    while (this.buf.length >= 2) {
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        offset = 10;
      }
      const maskBytes = masked ? 4 : 0;
      if (this.buf.length < offset + maskBytes + len) return;
      let payload = this.buf.slice(offset + maskBytes, offset + maskBytes + len);
      if (masked) {
        const m = this.buf.slice(offset, offset + 4);
        payload = Buffer.from(payload);
        for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3];
      }
      this.buf = this.buf.slice(offset + maskBytes + len);
      if (opcode === 0x8) return;
      if (opcode === 0x9) { this._sendRaw(0xA, payload); continue; }
      if (opcode === 0x1) {
        try {
          const msg = JSON.parse(payload.toString('utf8'));
          if (msg.id && this.pending.has(msg.id)) {
            const p = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
            else p.resolve(msg.result);
          } else if (msg.method && this.listeners.has(msg.method)) {
            this.listeners.get(msg.method).forEach(fn => fn(msg.params));
          }
        } catch (e) {}
      }
    }
  }
  _sendRaw(opcode, payloadBuf) {
    const len = payloadBuf.length;
    const mask = crypto.randomBytes(4);
    let header;
    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | len;
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
    this.socket.write(Buffer.concat([header, mask, masked]));
  }
  send(method, params) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this._sendRaw(0x1, Buffer.from(JSON.stringify({ id, method, params: params || {} }), 'utf8'));
    });
  }
  async evalJson(expr) {
    const r = await this.send('Runtime.evaluate', {
      expression: `(async () => { ${expr} })()`,
      awaitPromise: true,
      returnByValue: true
    });
    if (r && r.exceptionDetails) {
      throw new Error('Browser eval exception: ' + JSON.stringify(r.exceptionDetails));
    }
    return r && r.result ? r.result.value : undefined;
  }
  close() {
    try { if (this.socket) this.socket.destroy(); } catch (e) {}
  }
}

async function run() {
  logs.push('================ V10.5-2 LEAN ACCORDION, COPY QUALITY, SCROLL-TOP & BRANCHING BLUEPRINT SUITE ================');

  // ── ① 4-File 0-Byte Lock Verification & Static Integrity ──
  logs.push('[①] 4-File 0-Byte Lock Guard, Static Integrity & v10.5-2 Badge');
  const gitExe = findGitExecutable();
  const diffEa = execFileSync(gitExe, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(diffEa.length === 0, 'Locked 0-byte diff vs ea1c976 for Sheet_ControlTower_Magnifier.gs & Proposal.html');

  const diff023 = execFileSync(gitExe, ['diff', '0236f05', '--', 'LandingBuilder.html', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' });
  assert(diff023.length === 0, 'Locked 0-byte diff vs 0236f05 for LandingBuilder.html & Backend_Proxy.gs');

  const ibSrc = readUtf8('InterviewBot.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const lbSrc = readUtf8('LandingBuilder.html');
  const bpSrc = readUtf8('Backend_Proxy.gs');

  const FORBIDDEN_NL = '\uB274\uC2A4\uB808\uD130';
  assert(!ibSrc.includes(FORBIDDEN_NL) && !engSrc.includes(FORBIDDEN_NL) && !lbSrc.includes(FORBIDDEN_NL) && !bpSrc.includes(FORBIDDEN_NL),
    'Zero Kakao Alimtalk forbidden word across all core files');
  const ibWithoutIntro = ibSrc.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', '');
  assert(!ibWithoutIntro.includes('대표님') && !ibWithoutIntro.includes('사장님'),
    'Zero honoree forbidden terms in InterviewBot.html');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(ibSrc) && !/AIzaSy[A-Za-z0-9_-]{20,}/.test(engSrc),
    'Zero hardcoded Gemini API keys in InterviewBot.html or RagInterviewEngine.js');
  assert(ibSrc.includes('id="ib-header-version-tag" aria-label="버전 10.5-2">v10.5-2</span>'),
    'InterviewBot.html mini version badge updated to v10.5-2');
  assert(ibSrc.includes('engines/RagInterviewEngine.js?v=10.5.2'),
    'InterviewBot.html loads engines/RagInterviewEngine.js?v=10.5.2');
  assert(!ibSrc.includes('AI 맞춤 설계') && !ibSrc.includes('카톡을 남기게'),
    'Removed "AI 맞춤 설계" and "카톡을 남기게" phrases from InterviewBot.html');

  // ── Pure Engine Verification for Copy Quality & Branching Blueprint ──
  logs.push('\n[Engine] Copy Quality (extractConciseTopicNoun / ensureCompleteKoreanCopy) & Branching Blueprint');
  const engCtx = {
    window: {},
    console,
    Date,
    Math,
    JSON,
    RegExp,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Promise,
    setTimeout,
    clearTimeout,
    localStorage: { getItem: () => '', setItem: () => {}, removeItem: () => {} },
    location: { protocol: 'file:', hostname: '' }
  };
  engCtx.window = engCtx;
  vm.createContext(engCtx);
  vm.runInContext(engSrc, engCtx, { filename: 'RagInterviewEngine.js' });
  const Eng = engCtx.RagInterviewEngine;

  const wikiNoun = Eng.extractConciseTopicNoun('wiki를 만드는 방법을 알려주는 강의');
  const taxNoun = Eng.extractConciseTopicNoun('초보 유튜버를 위한 세무 기장 대행 해드립니다');
  assert(wikiNoun === '위키 제작 강의', 'extractConciseTopicNoun converts verbose wiki clause cleanly (got: ' + wikiNoun + ')');
  assert(taxNoun === '유튜버 세무 기장', 'extractConciseTopicNoun converts verbose tax clause cleanly (got: ' + taxNoun + ')');

  const wikiFuel = Eng.buildDynamicContextualInterviewFuelFallback({
    coreOfferName: 'wiki를 만드는 방법을 알려주는 강의',
    desired_customer_action: 'event_attendance'
  });
  const wikiFuelStr = JSON.stringify(wikiFuel);
  assert(
    !wikiFuelStr.includes('wiki를 만드는 방법을 알려주는 강의 현장에서') &&
    !wikiFuelStr.includes('및 wi') &&
    !wikiFuelStr.includes('가장 답답') &&
    !wikiFuelStr.includes('바로 따라') &&
    wikiFuel.step2_free_benefits.length === 3 &&
    wikiFuel.step2_free_benefits.every(b => Array.from(b.title).length <= 28),
    'Wiki event fuel titles are concise, complete copy with 0 awkward concatenation or truncation'
  );

  // ── Headless Chrome CDP (Mobile 390x780 + Desktop PC Split 1280x800) ──
  logs.push('\n[CDP] Headless Chrome Verification (Mobile 390x780 + PC Split 1280x800)');
  const port = await getFreePort();
  const cdpPort = await getFreePort();

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1:' + port);
    if (u.pathname === '/mock-proxy') {
      if (req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, remaining: 3, limit: 3 }));
      }
      let body = '';
      req.on('data', ch => { body += ch; });
      req.on('end', () => {
        let payload = {};
        try { payload = JSON.parse(body || '{}'); } catch (e) {}
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        if (payload.action === 'scan_url') {
          return res.end(JSON.stringify({
            ok: true,
            sourceType: 'web',
            normalizedUrl: payload.url || 'https://wikischool.example.com',
            title: 'wiki를 만드는 방법을 알려주는 강의 라이브 특강 모집',
            author: '위키스쿨',
            description: '비전공자도 쉽게 따라하는 wiki를 만드는 방법을 알려주는 강의 라이브 특강 신청 페이지입니다.',
            bodySnippet: '비전공자도 쉽게 시작하는 wiki를 만드는 방법을 알려주는 강의 라이브 설명회 참석 신청. 수강료 30만원대.',
            charCount: 160,
            isThinContent: false
          }));
        }
        return res.end(JSON.stringify({ ok: true, remaining: 3, limit: 3 }));
      });
      return;
    }

    const relPath = decodeURIComponent(u.pathname.replace(/^\/+/, '')) || 'InterviewBot.html';
    const fullPath = path.join(ROOT, relPath);
    if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    const mime = ext === '.html' ? 'text/html; charset=utf-8'
      : ext === '.js' ? 'application/javascript; charset=utf-8'
      : ext === '.css' ? 'text/css; charset=utf-8'
      : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    res.end(fs.readFileSync(fullPath));
  });

  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));

  const browserExe = findBrowserExecutable();
  const userDataDir = path.join(ROOT, 'tests', '.tmp_v105_2_profile_' + Date.now());
  const browserProc = spawn(browserExe, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--remote-debugging-port=' + cdpPort,
    '--window-size=390,780',
    '--user-data-dir=' + userDataDir,
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    let targets = null;
    for (let i = 0; i < 40; i++) {
      try {
        targets = await httpGetJson('http://127.0.0.1:' + cdpPort + '/json');
        if (Array.isArray(targets) && targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl)) break;
      } catch (e) {}
      await sleep(150);
    }
    const pageTarget = targets && targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
    assert(!!pageTarget, 'Headless Chrome CDP target connected');

    cdp = new MinimalCdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 780,
      deviceScaleFactor: 2,
      mobile: true
    });

    const consoleErrors = [];
    cdp.on('Runtime.exceptionThrown', params => {
      consoleErrors.push(JSON.stringify(params));
    });

    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html?v=10.5.2' });
    await sleep(900);

    // Bootstrap session as operator ("쿨팁") first to verify operator toggle defaults to 가망고객 화면 (blueprint), then run full flow!
    const initRes = await cdp.evalJson(`
      window.__GMT_MOCK_AI = true;
      window.BOT.config.BACKEND_PROXY_URL = 'http://127.0.0.1:${port}/mock-proxy';
      if (window.RagInterviewEngine && window.RagInterviewEngine.saveConfig) {
        window.RagInterviewEngine.saveConfig({ proxyUrl: 'http://127.0.0.1:${port}/mock-proxy' });
      }
      localStorage.clear();
      const st = window.BOT.state();
      st.verified = true;
      st.user = { kakao_user_id: 'op_cooltip', channelName: '쿨팁', phone: '010-1234-5678', tier: 'OPERATOR', isOperator: true };
      st.partnerInfo = { ownerName: '쿨팁', businessName: '위키스쿨', phone: '010-1234-5678', tier: 'OPERATOR', isAdminOperator: true };
      st.quota = { tier: 'OPERATOR', isUnlimited: true, isOperator: true, limit: 9999, used: 0, remaining: 9999, allowed: true, channelName: '쿨팁' };
      st.partnerToken = 'tok_v105_2';
      st.userToken = 'tok_v105_2';
      document.querySelectorAll('#auth-gate, #gate-auth, #partner-gate, #login-gate, #quota-blocked-gate').forEach(el => { el.hidden = true; });
      if (document.getElementById('consult-app')) document.getElementById('consult-app').hidden = false;
      window.BOT.goStage('brain');
      window.BOT.syncOperatorViewToggle();
      const opWrap = document.getElementById('ib-operator-view-toggle');
      const leadBtn = document.getElementById('btn-op-view-lead');
      return {
        verTag: (document.getElementById('ib-header-version-tag') || {}).textContent || '',
        opToggleVisible: Boolean(opWrap && !opWrap.hidden),
        opDefaultLeadActive: Boolean(leadBtn && leadBtn.classList.contains('is-active'))
      };
    `);
    assert(initRes.verTag === 'v10.5-2', 'Header mini version tag renders v10.5-2 (got: ' + initRes.verTag + ')');
    assert(initRes.opToggleVisible && initRes.opDefaultLeadActive,
      'Operator (쿨팁) header shows #ib-operator-view-toggle defaulted to 👀 가망고객 화면');

    // ── Step 1: Scan link -> set verbose wiki offer + event_attendance -> verify scrollTop=0 ──
    const step1Res = await cdp.evalJson(`
      await window.BOT.runV90ReferenceLinkScan('https://wikischool.example.com', 'https://wikischool.example.com');
      await new Promise(r => setTimeout(r, 150));
      const offerEl = document.getElementById('ib-turn-b-offer-name');
      offerEl.value = 'wiki를 만드는 방법을 알려주는 강의';
      offerEl.dispatchEvent(new Event('input', { bubbles: true }));
      const evtChip = document.querySelector('#ib-link-summary-gate [data-ib-action="event_attendance"]');
      if (evtChip) evtChip.click();
      // Intentionally scroll chat-stream down before transitioning to Step 2 to test scroll-top reset!
      const cs = document.getElementById('chat-stream');
      const step1ScrollTop = cs ? cs.scrollTop : -1;
      const step1Card = document.getElementById('ib-link-summary-gate');
      const step1Top = step1Card ? Math.round(step1Card.getBoundingClientRect().top) : -999;
      if (cs) cs.scrollTop = 260;
      return {
        hasStep1: !!step1Card,
        step1ScrollTop,
        step1Top
      };
    `);
    assert(step1Res.hasStep1 && step1Res.step1ScrollTop === 0 && step1Res.step1Top >= 0 && step1Res.step1Top <= 220,
      '④ Step 1 opens at scrollTop=0 with card top in visible upper area (scrollTop=' + step1Res.step1ScrollTop + ', top=' + step1Res.step1Top + ')');

    // ── Step 2: Advance from Step 1 -> verify Lean Direct-Input + No-Freebie Pass + Collapsed Hint Accordion + scrollTop=0 ──
    const step2Res = await cdp.evalJson(`
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 220));
      const cs = document.getElementById('chat-stream');
      const card2 = document.getElementById('ib-persuasion-turn-b');
      const title2 = card2 ? card2.querySelector('.ib-focus-title') : null;
      const title2Top = title2 ? Math.round(title2.getBoundingClientRect().top) : -999;
      const scrollTop2 = cs ? cs.scrollTop : -1;
      const modeCustom = document.getElementById('ib-step2-mode-custom');
      const modeNone = document.getElementById('ib-step2-mode-none');
      const benefitIn = document.getElementById('ib-step2-benefit-input');
      const acc = document.getElementById('ib-step2-hint-accordion');
      const accPanel = document.getElementById('ib-step2-hint-panel');
      const accInitiallyClosed = Boolean(acc && acc.getAttribute('data-open') === 'false' && accPanel && accPanel.hidden);

      // Open accordion -> verify 3 concise title-only rows -> tap 1st hint -> fills input -> then switch to No-Freebie Pass!
      document.getElementById('btn-step2-hint-toggle').click();
      await new Promise(r => setTimeout(r, 60));
      const accOpened = Boolean(acc && acc.getAttribute('data-open') === 'true' && accPanel && !accPanel.hidden);
      const hintItems = Array.from(document.querySelectorAll('#ib-step2-hint-panel [data-step2-hint-idx]'));
      const hintTexts = hintItems.map(el => el.querySelector('span') ? el.querySelector('span').textContent.trim() : el.textContent.trim());
      if (hintItems[0]) hintItems[0].click();
      await new Promise(r => setTimeout(r, 50));
      const filledFromHint = benefitIn ? benefitIn.value.trim() : '';
      const customActiveAfterHint = Boolean(modeCustom && modeCustom.classList.contains('is-selected'));

      // Now select No-Freebie Pass (⚡ 별도 무료 혜택 없이 바로 신청·예약 받기)
      if (modeNone) modeNone.click();
      await new Promise(r => setTimeout(r, 50));
      const stCore = window.BOT.state().v90.coreDraft;
      const noneSelected = Boolean(modeNone && modeNone.classList.contains('is-selected') && stCore.lead_magnet_mode === 'direct_apply' && stCore.no_extra_lead_magnet === true);
      const card2Text = card2 ? card2.textContent : '';
      if (cs) cs.scrollTop = 240;

      return {
        hasCard2: !!card2,
        scrollTop2,
        title2Top,
        hasTwoBaseCards: Boolean(modeCustom && modeNone && benefitIn),
        accInitiallyClosed,
        accOpened,
        hintCount: hintItems.length,
        hintTexts,
        filledFromHint,
        customActiveAfterHint,
        noneSelected,
        card2Text,
        hasBadMeta: card2Text.includes('AI 맞춤 설계') || card2Text.includes('카톡을 남기게') || card2Text.includes('문구 다듬기')
      };
    `);

    assert(step2Res.hasCard2 && step2Res.hasTwoBaseCards && !step2Res.hasBadMeta,
      '② Step 2 displays clean 2-option cards (direct input + no-freebie pass) with 0 meta badges or "카톡을 남기게" copy');
    assert(step2Res.accInitiallyClosed && step2Res.accOpened && step2Res.hintCount === 3,
      '② Step 2 hint accordion (#ib-step2-hint-accordion) starts closed and reveals 3 concise title rows on click');
    assert(step2Res.filledFromHint === step2Res.hintTexts[0] && step2Res.customActiveAfterHint,
      '② Tapping a Step 2 hint row fills #ib-step2-benefit-input and activates Choice 1 ✓ (' + step2Res.filledFromHint + ')');
    assert(step2Res.noneSelected,
      '② Selecting #ib-step2-mode-none records lead_magnet_mode="direct_apply" and no_extra_lead_magnet=true');
    assert(
      step2Res.hintTexts.every(t => !t.includes('wiki를 만드는 방법을 알려주는 강의 현장에서') && !t.includes('및 wi') && !t.includes('바로 따라') && !t.includes('가장 답답')),
      '③ Step 2 hint titles have 0 awkward concatenation or mid-word truncation (' + step2Res.hintTexts.join(' | ') + ')'
    );
    assert(step2Res.scrollTop2 === 0 && step2Res.title2Top >= 0 && step2Res.title2Top <= 220,
      '④ Step 2 transition resets scrollTop=0 with first question top in [0..220] (scrollTop=' + step2Res.scrollTop2 + ', top=' + step2Res.title2Top + ')');

    // ── Step 3: Advance -> verify lean text + scrollTop=0 ──
    const step3Res = await cdp.evalJson(`
      document.getElementById('btn-step2-next').click();
      await new Promise(r => setTimeout(r, 150));
      const cs = document.getElementById('chat-stream');
      const card3 = document.getElementById('ib-focus-step-3');
      const title3 = card3 ? card3.querySelector('.ib-focus-title') : null;
      const title3Top = title3 ? Math.round(title3.getBoundingClientRect().top) : -999;
      const scrollTop3 = cs ? cs.scrollTop : -1;
      const card3Text = card3 ? card3.textContent : '';
      if (cs) cs.scrollTop = 220;
      return {
        hasCard3: !!card3,
        scrollTop3,
        title3Top,
        hasLeanHeadings: card3Text.includes('① 신청폼 맞춤 질문') && card3Text.includes('② 전화 상담(해피콜)용 이름·휴대폰 번호 별도 수집 여부'),
        hasBadMeta: card3Text.includes('AI 추천') || card3Text.includes('AI 맞춤 설계')
      };
    `);
    assert(step3Res.hasCard3 && step3Res.hasLeanHeadings && !step3Res.hasBadMeta,
      '② Step 3 shows lean ① classifying question + ② Happy Call 2-option radio with 0 AI meta badges');
    assert(step3Res.scrollTop3 === 0 && step3Res.title3Top >= 0 && step3Res.title3Top <= 220,
      '④ Step 3 transition resets scrollTop=0 with first question top in [0..220] (scrollTop=' + step3Res.scrollTop3 + ', top=' + step3Res.title3Top + ')');

    // ── Step 4: Advance -> verify direct-input + collapsed hint accordion + custom long hesitation + scrollTop=0 ──
    const step4Res = await cdp.evalJson(`
      document.getElementById('btn-step3-next').click();
      await new Promise(r => setTimeout(r, 150));
      const cs = document.getElementById('chat-stream');
      const card4 = document.getElementById('ib-persuasion-turn-c');
      const title4 = card4 ? card4.querySelector('.ib-focus-title') : null;
      const title4Top = title4 ? Math.round(title4.getBoundingClientRect().top) : -999;
      const scrollTop4 = cs ? cs.scrollTop : -1;
      const acc4 = document.getElementById('ib-step4-hint-accordion');
      const acc4Panel = document.getElementById('ib-step4-hint-panel');
      const acc4InitiallyClosed = Boolean(acc4 && acc4.getAttribute('data-open') === 'false' && acc4Panel && acc4Panel.hidden);

      document.getElementById('btn-step4-hint-toggle').click();
      await new Promise(r => setTimeout(r, 60));
      const acc4Opened = Boolean(acc4 && acc4.getAttribute('data-open') === 'true' && acc4Panel && !acc4Panel.hidden);
      const hint4Items = Array.from(document.querySelectorAll('#ib-step4-hint-panel [data-step4-hint-idx]'));
      if (hint4Items[0]) hint4Items[0].click();
      await new Promise(r => setTimeout(r, 50));
      const ahaFilled = (document.getElementById('ib-step3-aha-input') || {}).value || '';

      // Enter the exact long hesitation sentence from the bug report!
      const stCore = window.BOT.state().v90.coreDraft;
      stCore.objections_top2 = ['컴퓨터나 IT 지식을 잘 몰라도 강의를 따라갈 수 있을지 걱정됩니다.'];
      const card4Text = card4 ? card4.textContent : '';
      if (cs) cs.scrollTop = 260;

      return {
        hasCard4: !!card4,
        scrollTop4,
        title4Top,
        acc4InitiallyClosed,
        acc4Opened,
        hint4Count: hint4Items.length,
        ahaFilled,
        hasBadMeta: card4Text.includes('마지막 단계') || card4Text.includes('AI 맞춤 설계') || card4Text.includes('카톡을 남기게')
      };
    `);
    assert(step4Res.hasCard4 && step4Res.acc4InitiallyClosed && step4Res.acc4Opened && step4Res.hint4Count === 3 && step4Res.ahaFilled.length >= 6 && !step4Res.hasBadMeta,
      '② Step 4 renders direct-input default + closed-by-default 3-title hint accordion + 0 meta badges (filled: ' + step4Res.ahaFilled + ')');
    assert(step4Res.scrollTop4 === 0 && step4Res.title4Top >= 0 && step4Res.title4Top <= 220,
      '④ Step 4 transition resets scrollTop=0 with first question top in [0..220] (scrollTop=' + step4Res.scrollTop4 + ', top=' + step4Res.title4Top + ')');

    // ── Blueprint (Live/Event + No-Freebie Pass) on Mobile 390x780 ──
    const bpMobileRes = await cdp.evalJson(`
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 250));
      const vp = document.getElementById('stage-viewport');
      const bpPane = document.getElementById('stage-blueprint');
      const bpView = document.getElementById('ib-strategic-blueprint-view');
      const headline = document.getElementById('ib-bp-headline');
      const headlineTop = headline ? Math.round(headline.getBoundingClientRect().top) : -999;
      const vpScrollTop = vp ? vp.scrollTop : -1;
      const bpText = bpView ? bpView.textContent : '';
      const kakaoBody = (document.getElementById('ib-bp-kakao-preview-body') || {}).textContent || '';
      const ctaBtn = document.getElementById('btn-open-free-event-page');
      const btnRect = ctaBtn ? ctaBtn.getBoundingClientRect() : null;
      const panelRect = bpPane ? bpPane.getBoundingClientRect() : null;
      const mobileCenterDiff = (btnRect && panelRect)
        ? Math.abs((btnRect.left + btnRect.width / 2) - (panelRect.left + panelRect.width / 2))
        : 999;
      return {
        bpVisible: Boolean(bpPane && !bpPane.hidden && bpView),
        vpScrollTop,
        headlineTop,
        hasOldFormulaGrid: !!document.getElementById('ib-bp-formula-banner'),
        hasOldAhaBox: !!document.getElementById('ib-bp-aha-box'),
        hasPhase1: !!document.getElementById('ib-bp-phase1-card'),
        hasBranchCore: !!document.getElementById('ib-bp-branch-core'),
        hasTrackA: !!document.getElementById('ib-bp-track-a'),
        hasTrackB: !!document.getElementById('ib-bp-track-b'),
        hasKakaoPreview: !!document.getElementById('ib-bp-kakao-preview'),
        bpText,
        kakaoBody,
        mobileCenterDiff: Math.round(mobileCenterDiff * 10) / 10
      };
    `);

    assert(bpMobileRes.bpVisible && !bpMobileRes.hasOldFormulaGrid && !bpMobileRes.hasOldAhaBox,
      '⑤ Strategic Blueprint replaces legacy 4-box copy-paste grid and yellow box cleanly');
    assert(
      bpMobileRes.hasPhase1 && bpMobileRes.hasBranchCore && bpMobileRes.hasTrackA && bpMobileRes.hasTrackB && bpMobileRes.hasKakaoPreview &&
      bpMobileRes.bpText.includes('D-1') &&
      bpMobileRes.bpText.includes('라이브 실제 참석 여부 자동 체크') &&
      bpMobileRes.bpText.includes('72시간') &&
      bpMobileRes.bpText.includes('미참석자') &&
      !bpMobileRes.kakaoBody.includes('#{@') &&
      !bpMobileRes.kakaoBody.includes('#{'),
      '⑤ Live/Event Blueprint renders Phase 1 (D-1/day-of reminders) ➔ Attendance Branch Core ➔ Track A (72h closing) & Track B (no-show rescue) + clean Kakao preview (0 #{@...})'
    );
    assert(
      !bpMobileRes.bpText.includes('wiki를 만드는 방법을 알려주는 강의 현장에서') &&
      !bpMobileRes.bpText.includes('걱정됩니다. 해소') &&
      !bpMobileRes.bpText.includes('및 wi') &&
      !bpMobileRes.bpText.includes('가장 답답') &&
      !bpMobileRes.bpText.includes('바로 따라'),
      '③ Blueprint & Kakao preview contain 0 awkward concatenations ("걱정됩니다. 해소", "wiki를 만드는...") and 0 mid-word truncations ("및 wi", "가장 답답", "바로 따라")'
    );
    assert(bpMobileRes.vpScrollTop === 0 && bpMobileRes.headlineTop >= 0 && bpMobileRes.headlineTop <= 220,
      '④ Blueprint view opens at scrollTop=0 with headline top in [0..220] (scrollTop=' + bpMobileRes.vpScrollTop + ', top=' + bpMobileRes.headlineTop + ')');
    assert(bpMobileRes.mobileCenterDiff <= 4,
      '⑥ Mobile 390x780 CTA center aligns with #stage-blueprint center within <= 4px (diff=' + bpMobileRes.mobileCenterDiff + 'px)');

    // ── ⑥ Switch Viewport to Desktop PC Split-Screen (1280x800) and Measure CTA Center Alignment ──
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    });
    await sleep(220);

    const pcAlignRes = await cdp.evalJson(`
      const bpPane = document.getElementById('stage-blueprint');
      const ctaBtn = document.getElementById('btn-open-free-event-page');
      const ctaBar = document.getElementById('ib-bp-sticky-cta-bar');
      const btnRect = ctaBtn ? ctaBtn.getBoundingClientRect() : null;
      const panelRect = bpPane ? bpPane.getBoundingClientRect() : null;
      const barPos = ctaBar ? getComputedStyle(ctaBar).position : '';
      const btnCenterX = btnRect ? (btnRect.left + btnRect.width / 2) : -1;
      const panelCenterX = panelRect ? (panelRect.left + panelRect.width / 2) : -1;
      return {
        winW: window.innerWidth,
        barPos,
        btnCenterX: Math.round(btnCenterX * 10) / 10,
        panelCenterX: Math.round(panelCenterX * 10) / 10,
        diffPx: Math.round(Math.abs(btnCenterX - panelCenterX) * 10) / 10,
        notDriftedToWindowCenter: Math.abs(btnCenterX - 640) > 40
      };
    `);
    assert(
      pcAlignRes.winW === 1280 &&
      pcAlignRes.barPos === 'sticky' &&
      pcAlignRes.diffPx <= 4 &&
      pcAlignRes.notDriftedToWindowCenter,
      '⑥ PC 1280x800 Split-Screen CTA (#btn-open-free-event-page) aligns with right #stage-blueprint panel center <= 4px (btnCenterX=' + pcAlignRes.btnCenterX + ', panelCenterX=' + pcAlignRes.panelCenterX + ', diff=' + pcAlignRes.diffPx + 'px, position=' + pcAlignRes.barPos + ')'
    );

    // ── ⑤ Also Verify Consultation/General Product Goal Blueprint (Reaction Branch + 72h Closing + Spectator Rescue) ──
    const consultBpRes = await cdp.evalJson(`
      const bp = window.RagInterviewEngine.buildStrategicBlueprintData(
        { meta: { brand_name: '세무파트너랩' } },
        {
          core_offer: { name: '초보 유튜버를 위한 세무 기장 대행 해드립니다', price_band: '30~100만 원대' },
          desired_customer_action: 'consult_inquiry',
          lead_magnet_mode: 'free_benefit',
          lead_magnet: '유튜버 절세 체크리스트 PDF',
          objections_top2: ['비용 대비 효과가 있을지 걱정됩니다.']
        }
      );
      return {
        goalType: bp.goalType,
        topicNoun: bp.topicNoun,
        branchTitle: bp.branchCore.title,
        trackATitle: bp.phase2.trackA.title,
        trackBBadge: bp.phase2.trackB.badge,
        previewHasVars: bp.kakaoPreview.body.includes('#{'),
        hasBadJoin: JSON.stringify(bp).includes('걱정됩니다. 해소')
      };
    `);
    assert(
      consultBpRes.goalType === 'consultation' &&
      consultBpRes.topicNoun === '유튜버 세무 기장' &&
      consultBpRes.branchTitle.includes('핵심 안내 클릭·예약 반응 자동 체크') &&
      consultBpRes.trackATitle.includes('72시간') &&
      consultBpRes.trackBBadge.includes('관망') &&
      !consultBpRes.previewHasVars &&
      !consultBpRes.hasBadJoin,
      '⑤ Consultation/Offer goal blueprint renders Reaction Auto-Check + 72h Closing + Spectator Rescue with clean copy'
    );

    assert(consoleErrors.length === 0, 'Zero uncaught runtime exceptions across Mobile & PC E2E run (errors=' + consoleErrors.length + ')');
  } finally {
    try { if (cdp) cdp.close(); } catch (e) {}
    try { browserProc.kill(); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  console.log(logs.join('\n'));
  console.log('\n=====================================================================');
  console.log(`V10.5-2 SUITE RESULT: ${pass} PASS / ${fail} FAIL`);
  console.log('=====================================================================');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('[FATAL V10.5-2 TEST ERROR]', err);
  process.exit(1);
});
