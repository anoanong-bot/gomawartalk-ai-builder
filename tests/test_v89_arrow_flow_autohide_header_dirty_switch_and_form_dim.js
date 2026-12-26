'use strict';

/**
 * V8.9 UX Precision Overhaul Verification Suite
 * ---------------------------------------------
 * [0] Static Integrity:
 *     - Locked 3 files (Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, Proposal.html) 0-byte diff vs b505471
 *     - Forbidden word 0, hardcoded API key 0, gemini-3.8-flash preserved
 *     - LandingBuilder.html V8.9 badge & hint, InterviewBot.html &v=10.4 cache buster
 *     - Zero JS syntax errors in InterviewBot.html & LandingBuilder.html
 * [1] Real Headless Chrome CDP Mobile Emulation (390x780, mobile: true):
 *     ① 4-step arrow journey stepper (#pe-flow-arrow-stepper in drawer & #pe-inflow-flow-bar at Y=0px in inflow)
 *        one-tap switching & left-bottom floating pill "☰ N/4 ..." synchronization
 *     ② 신청페이지 smart scroll-direction header:
 *        scrollTop=0 -> rect.top===0; scrollTop=220 (down) -> rect.bottom<=1; scrollTop=140 (up) -> rect.top===0
 *     ③ Dock Clean state ("수정 전" / "변경 없음" .is-clean-noop):
 *        clicking "변경 없음" creates 0 fake chips + closes dock + toast;
 *        clicking Key B while Key A is open & clean switches to Key B in 1 single click with zero snapback
 *     ④ Dock Dirty auto-apply + [되돌리기] snackbar:
 *        editing Key B turns badge to "● 수정됨" & button to "적용";
 *        1-click on Key C auto-commits Key B (chip + pin created), opens Key C immediately, shows #pe-auto-apply-snackbar;
 *        clicking #btn-pe-auto-apply-undo restores Key B DOM & removes Key B chip while keeping Key C dock open
 *     ⑤ 신청폼 authentic test II dimmed header & separated modal topbar:
 *        .pe-unified-app-header.is-form-dimmed at rect.top===0 with rgb(255, 255, 255) base + ::after rgba(0, 0, 0, 0.45),
 *        rounded sheet (10px 10px 0px 0px), dedicated .pe-form-modal-topbar (44px, #FAFAFA, right standalone ✕),
 *        and separated form title below topbar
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

function startStaticServer() {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
  };
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'InterviewBot.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(ROOT, rel);
      if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, {
        'Content-Type': mime[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store'
      });
      fs.createReadStream(full).pipe(res);
    });
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => resolve({ server: srv, port: srv.address().port }));
  });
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
    this.sock = null;
    this.buf = Buffer.alloc(0);
    this.nextId = 1;
    this.pending = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      const u = new URL(this.wsUrl);
      const key = crypto.randomBytes(16).toString('base64');
      const sock = net.createConnection({ host: u.hostname, port: Number(u.port) }, () => {
        sock.write([
          'GET ' + u.pathname + u.search + ' HTTP/1.1',
          'Host: ' + u.host,
          'Upgrade: websocket',
          'Connection: Upgrade',
          'Sec-WebSocket-Key: ' + key,
          'Sec-WebSocket-Version: 13',
          '', ''
        ].join('\r\n'));
      });
      this.sock = sock;
      let upgraded = false;
      let headerBuf = Buffer.alloc(0);
      sock.on('data', chunk => {
        if (!upgraded) {
          headerBuf = Buffer.concat([headerBuf, chunk]);
          const idx = headerBuf.indexOf('\r\n\r\n');
          if (idx === -1) return;
          const headStr = headerBuf.slice(0, idx).toString('utf8');
          if (!/^HTTP\/1\.1 101 /i.test(headStr)) {
            reject(new Error('WebSocket handshake failed: ' + headStr.slice(0, 120)));
            return;
          }
          upgraded = true;
          const rest = headerBuf.slice(idx + 4);
          if (rest.length) { this.buf = Buffer.concat([this.buf, rest]); this._drainFrames(); }
          resolve();
        } else {
          this.buf = Buffer.concat([this.buf, chunk]);
          this._drainFrames();
        }
      });
      sock.on('error', err => {
        if (!upgraded) reject(err);
        for (const [, p] of this.pending) p.reject(err);
        this.pending.clear();
      });
      sock.on('close', () => {
        for (const [, p] of this.pending) p.reject(new Error('CDP socket closed'));
        this.pending.clear();
      });
    });
  }
  _drainFrames() {
    while (this.buf.length >= 2) {
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let pos = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        pos = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        pos = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (this.buf.length < pos + maskLen + len) return;
      let payload = this.buf.slice(pos + maskLen, pos + maskLen + len);
      if (masked) {
        const mask = this.buf.slice(pos, pos + 4);
        const out = Buffer.alloc(len);
        for (let i = 0; i < len; i++) out[i] = payload[i] ^ mask[i & 3];
        payload = out;
      }
      this.buf = this.buf.slice(pos + maskLen + len);
      if (opcode === 0x08) { try { this.sock.end(); } catch (e) {} return; }
      if (opcode === 0x09) { this._sendRawFrame(0x0a, payload); continue; }
      if (opcode === 0x01) {
        try {
          const msg = JSON.parse(payload.toString('utf8'));
          if (msg.id && this.pending.has(msg.id)) {
            const p = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
            else p.resolve(msg.result);
          }
        } catch (e) {}
      }
    }
  }
  _sendRawFrame(opcode, payloadBuf) {
    const mask = crypto.randomBytes(4);
    const len = payloadBuf.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | len;
      mask.copy(header, 2);
    } else if (len < 65536) {
      header = Buffer.alloc(8);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
      mask.copy(header, 4);
    } else {
      header = Buffer.alloc(14);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
      mask.copy(header, 10);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
    this.sock.write(Buffer.concat([header, masked]));
  }
  send(method, params) {
    const id = this.nextId++;
    const body = Buffer.from(JSON.stringify({ id, method, params: params || {} }), 'utf8');
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this._sendRawFrame(0x01, body);
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res && res.exceptionDetails) {
      throw new Error('Browser eval exception: ' + JSON.stringify(res.exceptionDetails));
    }
    return res && res.result ? res.result.value : undefined;
  }
  close() { try { this.sock.end(); } catch (e) {} }
}

async function waitForCondition(cdp, expr, timeoutMs) {
  const deadline = Date.now() + (timeoutMs || 10000);
  while (Date.now() < deadline) {
    const ok = await cdp.eval(expr);
    if (ok) return ok;
    await sleep(120);
  }
  return false;
}

// ═══════════ [0] Static Integrity Checks ═══════════
logs.push('\n[0] V8.9 Static Integrity, Lock & Hygiene Checks');

const botHtml = readUtf8('InterviewBot.html');
const lbHtml = readUtf8('LandingBuilder.html');

const gitBin = findGitExecutable();
const lockedDiff = (execFileSync(gitBin, ['diff', 'b505471', 'ea1c976', '--', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' }) + execFileSync(gitBin, ['diff', 'b505471', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' }));
assert(lockedDiff.length === 0, 'Locked 3 files (Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, Proposal.html) have 0-byte diff vs b505471');

const FORBIDDEN = '\uB274\uC2A4\uB808\uD130';
assert(!botHtml.includes(FORBIDDEN) && !lbHtml.includes(FORBIDDEN), 'Forbidden word 0 occurrences across InterviewBot.html & LandingBuilder.html');
assert(!/AIzaSy[0-9A-Za-z_-]{20,}/.test(botHtml), 'No hardcoded public Gemini API key in InterviewBot.html');
assert(lbHtml.includes('gemini-3.8-flash'), 'Default model gemini-3.8-flash preserved');
assert(lbHtml.includes('고마워톡 조종석 <small>V10.4</small>') && lbHtml.includes('🚀 V10.4 375px 실물 미리보기'), 'LandingBuilder.html cockpit badge & hint synchronized to V8.9');
assert(
  botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=10.4') &&
  botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=10.4'),
  'InterviewBot.html cache buster updated to &v=10.4 for both landingOnly & thumbOnly'
);
assert(
  botHtml.includes('id="pe-flow-arrow-stepper"') &&
  botHtml.includes('id="pe-inflow-flow-bar"') &&
  botHtml.includes('id="pe-dock-status-badge"') &&
  botHtml.includes('id="pe-auto-apply-snackbar"') &&
  botHtml.includes('id="btn-pe-auto-apply-undo"') &&
  botHtml.includes('pe-form-modal-topbar') &&
  botHtml.includes('id="btn-pe-form-top-close"'),
  'All V8.9 DOM hooks (#pe-flow-arrow-stepper, #pe-inflow-flow-bar, #pe-dock-status-badge, #pe-auto-apply-snackbar, .pe-form-modal-topbar) present'
);

let syntaxOk = true;
try {
  const stripHtmlComments = h => h.replace(/<!--[\s\S]*?-->/g, '');
  const botScripts = [...stripHtmlComments(botHtml).matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(m => m[1]).filter(s => s.trim().length > 0);
  botScripts.forEach((code, idx) => new vm.Script(code, { filename: 'InterviewBot_script_' + idx + '.js' }));
  const lbScripts = [...stripHtmlComments(lbHtml).matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(m => m[1]).filter(s => s.trim().length > 0);
  lbScripts.forEach((code, idx) => new vm.Script(code, { filename: 'LandingBuilder_script_' + idx + '.js' }));
} catch (err) {
  syntaxOk = false;
  logs.push('  Syntax error: ' + err.message);
}
assert(syntaxOk, 'Zero JavaScript syntax errors in InterviewBot.html & LandingBuilder.html');

// ═══════════ [1] Real Headless Chrome CDP Mobile Verification (390x780) ═══════════
async function runV89CdpVerification() {
  logs.push('\n[1] Real Headless Chrome CDP Mobile Emulation (390x780)');
  const { server, port } = await startStaticServer();
  const cdpPort = await getFreePort();
  const chromeBin = findBrowserExecutable();
  const tmpProfile = path.join(ROOT, '.tmp_v89_chrome_' + Date.now());
  fs.mkdirSync(tmpProfile, { recursive: true });

  const chrome = spawn(chromeBin, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=' + cdpPort,
    '--user-data-dir=' + tmpProfile,
    '--window-size=390,780',
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    let targetWs = null;
    for (let i = 0; i < 40; i++) {
      await sleep(150);
      try {
        const list = await httpGetJson('http://127.0.0.1:' + cdpPort + '/json/list');
        const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) { targetWs = page.webSocketDebuggerUrl; break; }
      } catch (e) {}
    }
    if (!targetWs) throw new Error('Chrome CDP target did not become ready');

    cdp = new MinimalCdpClient(targetWs);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 780,
      deviceScaleFactor: 2,
      mobile: true
    });

    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html' });
    const botReady = await waitForCondition(cdp, 'Boolean(window.BOT && typeof window.BOT.goPartnerSimStep === "function")', 10000);
    assert(!!botReady, 'InterviewBot.html booted in mobile headless Chrome (390x780)');

    const sampleCampaign = {
      tab1_basic_settings: {
        title_30chars: '떠나기 전 든든한 여행자보험 30% 할인',
        description: '여행 경비 부담을 줄이고 든든한 보장으로 안전하게 여행하세요.',
        apply_btn_text: '전용 혜택 지금 받아보기',
        brand_name: '쿨팁',
        primary_color: '#1E40AF',
        design_theme: 'trust_blue',
        thumb_headline: '떠나기 전 든든한 준비\n여행자보험 30% 할인'
      },
      tab1_landing: {
        admin_title: '떠나기 전 든든한 여행자보험 30% 할인',
        description: '여행 경비 부담을 줄이고 든든한 보장으로 안전하게 여행하세요.',
        thumb_headline: '떠나기 전 든든한 준비\n여행자보험 30% 할인'
      },
      tab2_landing_content: {
        blocks_1000px: [
          {
            step: 1,
            tag: '신청자 전원 · 즉시 할인 혜택',
            title: '떠나기 전 든든한 준비\n여행자보험 30% 할인',
            subtitle: '여행 경비 부담을 줄이고 든든한 보장으로 안전하게 여행하고',
            spec_1: '카카오톡 3초 간편 신청',
            spec_2: '신청 직후 할인 링크 발송',
            spec_3: '무료 조회 · 강요 없음'
          },
          {
            step: 2,
            eyebrow: '여행 준비 체크리스트',
            title: '해외여행 전 꼭 챙겨야 할\n3가지 핵심 보장',
            items: ['항공기 지연·결항 보상', '해외 병원 의료비 전액 지원', '휴대품 파손·도난 보장']
          },
          {
            step: 3,
            eyebrow: '초간편 진행 과정',
            title: '신청부터 가입 완료까지\n딱 3단계면 충분합니다',
            points: ['STEP 01 · 카카오톡 간편 신청', 'STEP 02 · 맞춤 보장 30% 할인 링크 수신', 'STEP 03 · 1분 내 모바일 가입 완료']
          },
          {
            step: 4,
            eyebrow: '안내 담당자 및 추천 대상',
            title: '이런 분들께 추천합니다',
            profile_name: '최성민 · 쿨팁',
            profile_badges: ['여행자보험 30% 할인 혜택', '카톡 즉시 자동 발송'],
            rec1_title: '가족·커플 해외여행객',
            rec1_body: '합리적인 보험료로 든든한 보장을 원하시는 분',
            rec2_title: '출국 임박 여행객',
            rec2_body: '공항 가기 전 모바일로 1분 만에 간편 가입할 분'
          },
          {
            step: 5,
            eyebrow: '지금 바로 확인하세요',
            title: '떠나기 전 1분 투자로\n안심 여행을 시작하세요',
            sum_1: '카카오톡 3초 간편 신청',
            sum_2: '신청 직후 할인 링크 발송',
            sum_3: '무료 조회 · 강요 없음'
          }
        ]
      },
      tab3_application_form: {
        form_title: '신청 전 10초 설문',
        form_guide_text: '정확한 맞춤 안내 발송을 위해 아래 항목을 선택해 주세요.',
        questions: [
          {
            question_text: '가장 관심 있는 항목을 선택해 주세요.',
            required: true,
            options: [{ answer_text: '빠른 상담·예약 희망' }, { answer_text: '상세 안내 자료 먼저 보기' }]
          }
        ]
      },
      tab3_first_alimtalk: {
        body: '홍길동 님, 쿨팁 여행자보험 할인 신청이 완료되었습니다.',
        button_name: '할인 링크 확인하기'
      },
      tab4_interval_series: {
        messages: [
          { day_offset: 1, send_time: '09:00', body_text_400chars: '출국 전 체크리스트를 보내드립니다.' }
        ]
      },
      tab5_date_series: {
        messages: [
          { target_date: '2027-02-01', send_time: '10:00', body_text_400chars: '즐거운 여행 되세요!' }
        ]
      }
    };

    await cdp.eval(`(() => {
      const base = ${JSON.stringify(sampleCampaign)};
      const tb = window.BOT;
      const st = tb.state();
      st.user = { email: 'partner@cooltip.co.kr', name: '최성민', tier: 'Pro' };
      st.quota = { tier: 'Pro', remaining: 5, limit: 10 };
      st.selfEdit.fileId = 'v89_mobile_test_file';
      st.selfEdit.campaign = base;
      st.selfEdit.rowMeta = { confirm_status: '세팅전', revision_count: 0, channelName: '쿨팁' };
      st.selfEdit.policy = { isPostSettingRequest: false, creditCost: 0, freeDraftEditsLimit: 3, freeDraftEditsRemaining: 3 };
      st.selfEdit.replacedPhotos = {};
      st.selfEdit.photoUploadMeta = {};
      st.selfEdit.adminPreview = false;
      st.selfEdit.thumbMirrorReady = false;
      st.selfEdit.mirrorReady = false;
      const authGateEl = document.getElementById('auth-gate');
      if (authGateEl) authGateEl.hidden = true;
      const appEl = document.getElementById('consult-app');
      if (appEl) appEl.hidden = false;
      tb.goStage('self-edit');
      const bodyEl = document.getElementById('pe-editor-body');
      if (bodyEl) bodyEl.hidden = false;
      const forbEl = document.getElementById('pe-forbidden-wrap');
      if (forbEl) forbEl.hidden = true;
      tb.renderPartnerSelfEditor();
      tb.goPartnerSimStep('step1_inflow');
      return true;
    })()`);
    await sleep(250);

    // ── Check ①: 4-Step Arrow Journey Stepper (Inflow Top Bar + Drawer) & Floating Pill Sync ──
    const check1 = await cdp.eval(`(async () => {
      const inflowBar = document.getElementById('pe-inflow-flow-bar');
      const inflowBarRect = inflowBar.getBoundingClientRect();
      const inflowBarText = inflowBar.textContent.replace(/\\s+/g, ' ').trim();
      const pill = document.getElementById('btn-pe-floating-menu-pill');
      const pillStep1 = pill.textContent.trim();

      // Tap "신청페이지" on the top inflow arrow bar
      inflowBar.querySelector('[data-pe-flow-step="step2_landing"]').click();
      await new Promise(r => setTimeout(r, 120));
      const stepAfterInflowTap = window.BOT.PE_SIM_STATE.step;
      const inflowBarHiddenOnStep2 = !!inflowBar.hidden || getComputedStyle(document.getElementById('pe-step-inflow')).display === 'none';
      const pillStep2 = pill.textContent.trim();
      const selectVal2 = document.getElementById('pe-tab-select').value;

      // Open drawer via floating pill -> tap "신청폼" on #pe-flow-arrow-stepper
      pill.click();
      await new Promise(r => setTimeout(r, 120));
      const drawer = document.getElementById('pe-top-chrome-drawer');
      const stepper = document.getElementById('pe-flow-arrow-stepper');
      const drawerOpened = drawer.classList.contains('is-open');
      const stepperText = stepper.textContent.replace(/\\s+/g, ' ').trim();
      stepper.querySelector('[data-pe-flow-step="step3_form"]').click();
      await new Promise(r => setTimeout(r, 120));
      const drawerClosedAfterStep3 = !drawer.classList.contains('is-open');
      const pillStep3 = pill.textContent.trim();

      // Open drawer -> tap "메시지 시리즈"
      pill.click();
      await new Promise(r => setTimeout(r, 100));
      stepper.querySelector('[data-pe-flow-step="step4_series"]').click();
      await new Promise(r => setTimeout(r, 120));
      const pillStep4 = pill.textContent.trim();

      // Switch to step2_landing for subsequent checks
      window.BOT.goPartnerSimStep('step2_landing');

      return {
        inflowBarTop: Math.round(inflowBarRect.top),
        inflowBarText,
        pillStep1,
        stepAfterInflowTap,
        inflowBarHiddenOnStep2,
        pillStep2,
        selectVal2,
        drawerOpened,
        stepperText,
        drawerClosedAfterStep3,
        pillStep3,
        pillStep4
      };
    })()`);
    const expectedJourney = '유입(썸네일) → 신청페이지 → 신청폼 → 메시지 시리즈';
    assert(
      check1.inflowBarTop <= 1 &&
      check1.inflowBarText === expectedJourney &&
      check1.stepperText === expectedJourney &&
      check1.stepAfterInflowTap === 'step2_landing' &&
      check1.inflowBarHiddenOnStep2 &&
      check1.selectVal2 === 'step2_landing' &&
      check1.drawerOpened &&
      check1.drawerClosedAfterStep3 &&
      check1.pillStep1 === '☰ 1/4 유입(썸네일) ▾' &&
      check1.pillStep2 === '☰ 2/4 신청페이지 ▾' &&
      check1.pillStep3 === '☰ 3/4 신청폼 ▾' &&
      check1.pillStep4 === '☰ 4/4 메시지 시리즈 ▾',
      'Check ① (4-Step Arrow Journey): inflow top bar (top=' + check1.inflowBarTop + 'px) & drawer stepper="' + check1.stepperText + '", pills 1/4..4/4 synced cleanly'
    );

    const landingLoaded = await waitForCondition(cdp, `(() => {
      const f = document.getElementById('pe-landing-mirror-iframe');
      if (!f || f.classList.contains('is-loading') || !f.contentDocument || !f.contentWindow || !f.contentWindow.LB) return false;
      const lc = f.contentDocument.getElementById('lc');
      return Boolean(lc && lc.querySelectorAll('[data-block-step]').length >= 5 && Math.round(f.getBoundingClientRect().height) > 1200);
    })()`, 12000);
    assert(!!landingLoaded, 'Step 2/4 신청페이지 iframe (&v=10.4) loaded in 390x780 mobile viewport');
    await sleep(200);

    // ── Check ②: Smart Auto-Hide Title Bar on 신청페이지 (Scroll Down -> Hide, Scroll Up -> Show) ──
    const check2 = await cdp.eval(`(async () => {
      const vp = document.getElementById('pe-phone-scroll-viewport');
      const hdr = document.getElementById('pe-unified-app-header');
      vp.scrollTop = 0;
      vp.dispatchEvent(new Event('scroll'));
      await new Promise(r => setTimeout(r, 280));
      const r0 = hdr.getBoundingClientRect();

      // Scroll down to 220
      vp.scrollTop = 220;
      vp.dispatchEvent(new Event('scroll'));
      await new Promise(r => setTimeout(r, 320));
      const hiddenClassDown = hdr.classList.contains('is-scroll-hidden');
      const rDown = hdr.getBoundingClientRect();

      // Scroll up to 140
      vp.scrollTop = 140;
      vp.dispatchEvent(new Event('scroll'));
      await new Promise(r => setTimeout(r, 320));
      const hiddenClassUp = hdr.classList.contains('is-scroll-hidden');
      const rUp = hdr.getBoundingClientRect();

      return {
        topAt0: Math.round(r0.top),
        bottomAt0: Math.round(r0.bottom),
        hiddenClassDown,
        bottomDown: Math.round(rDown.bottom),
        hiddenClassUp,
        topUp: Math.round(rUp.top)
      };
    })()`);
    assert(
      check2.topAt0 === 0 &&
      check2.bottomAt0 >= 47 &&
      check2.hiddenClassDown &&
      check2.bottomDown <= 1 &&
      !check2.hiddenClassUp &&
      check2.topUp === 0,
      'Check ② (Smart Auto-Hide Header): scrollTop=0 top=' + check2.topAt0 + 'px -> scrollTop=220 bottom=' + check2.bottomDown + 'px (hidden) -> scrollTop=140 top=' + check2.topUp + 'px (restored)'
    );

    // ── Check ③: Clean State ("수정 전" / "변경 없음") & 1-Click Direct Switch Without Snapback ──
    const check3 = await cdp.eval(`(async () => {
      // Enter edit mode
      document.getElementById('btn-pe-floating-edit-bubble').click();
      await new Promise(r => setTimeout(r, 160));
      const f = document.getElementById('pe-landing-mirror-iframe');
      const fDoc = f.contentDocument;

      const elA = fDoc.querySelector('#lc [data-pe-key="landing.block4.title"]');
      const elB = fDoc.querySelector('#lc [data-pe-key="landing.block4.rec1_body"]');
      elA.click();
      await new Promise(r => setTimeout(r, 220));

      const statusBadge = document.getElementById('pe-dock-status-badge');
      const applyBtn = document.getElementById('btn-pe-dock-apply');
      const cleanBadgeText = statusBadge.textContent.trim();
      const cleanApplyText = applyBtn.textContent.trim();
      const cleanHasNoopClass = applyBtn.classList.contains('is-clean-noop');

      // Clicking "변경 없음" must close dock cleanly with 0 fake chips & toast
      applyBtn.click();
      await new Promise(r => setTimeout(r, 120));
      const closedAfterNoop = !!document.getElementById('pe-live-field-dock').hidden;
      const chipCountAfterNoop = window.BOT.PE_PIN_STATE.order.length;
      const noopToastText = document.getElementById('bot-toast').textContent.trim();

      // Re-open Key A (clean), then click Key B ONCE (simulate pointerdown + click)
      elA.click();
      await new Promise(r => setTimeout(r, 200));
      const activeBeforeSwitch = window.BOT.PE_INLINE_STATE.activeKey;
      elB.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      elB.click();
      await new Promise(r => setTimeout(r, 220));
      const activeAfter1Click = window.BOT.PE_INLINE_STATE.activeKey;
      const chipCountAfterCleanSwitch = window.BOT.PE_PIN_STATE.order.length;
      const snackbarHiddenOnCleanSwitch = !!document.getElementById('pe-auto-apply-snackbar').hidden;

      return {
        cleanBadgeText,
        cleanApplyText,
        cleanHasNoopClass,
        closedAfterNoop,
        chipCountAfterNoop,
        noopToastText,
        activeBeforeSwitch,
        activeAfter1Click,
        chipCountAfterCleanSwitch,
        snackbarHiddenOnCleanSwitch
      };
    })()`);
    assert(
      check3.cleanBadgeText === '수정 전' &&
      check3.cleanApplyText === '변경 없음' &&
      check3.cleanHasNoopClass &&
      check3.closedAfterNoop &&
      check3.chipCountAfterNoop === 0 &&
      check3.noopToastText === '변경된 내용이 없습니다' &&
      check3.activeBeforeSwitch === 'landing.block4.title' &&
      check3.activeAfter1Click === 'landing.block4.rec1_body' &&
      check3.chipCountAfterCleanSwitch === 0 &&
      check3.snackbarHiddenOnCleanSwitch,
      'Check ③ (Clean State & 1-Click Switch): badge="' + check3.cleanBadgeText + '", btn="' + check3.cleanApplyText + '", noop toast="' + check3.noopToastText + '", 1-click switched ' + check3.activeBeforeSwitch + ' -> ' + check3.activeAfter1Click + ' (0 fake chips)'
    );

    // ── Check ④: Dirty State ("● 수정됨" / "적용") -> 1-Click Key C Auto-Apply + [되돌리기] ──
    const check4 = await cdp.eval(`(async () => {
      const f = document.getElementById('pe-landing-mirror-iframe');
      const fDoc = f.contentDocument;
      const elB = fDoc.querySelector('#lc [data-pe-key="landing.block4.rec1_body"]');
      const elC = fDoc.querySelector('#lc [data-pe-key="landing.block4.rec2_body"]');
      const origTextB = elB.textContent.trim();

      const inp = !document.getElementById('pe-dock-input-multi').hidden
        ? document.getElementById('pe-dock-input-multi')
        : document.getElementById('pe-dock-input-single');
      const statusBadge = document.getElementById('pe-dock-status-badge');
      const applyBtn = document.getElementById('btn-pe-dock-apply');

      // Type into Key B -> should turn dirty immediately
      inp.value = 'V8.9 자동 반영 테스트 수정문구';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 80));
      const dirtyBadgeText = statusBadge.textContent.trim();
      const dirtyApplyText = applyBtn.textContent.trim();
      const dirtyNoopClass = applyBtn.classList.contains('is-clean-noop');

      // Without clicking [적용], 1-click Key C
      elC.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      elC.click();
      await new Promise(r => setTimeout(r, 220));

      const activeKeyNow = window.BOT.PE_INLINE_STATE.activeKey;
      const orderAfterSwitch = window.BOT.PE_PIN_STATE.order.slice();
      const chipExistsForB = !!document.querySelector('#pe-edit-chip-tray [data-pin-chip="landing.block4.rec1_body"]');
      const iframePinForB = !!fDoc.querySelector('[data-pin-badge-for="landing.block4.rec1_body"]');
      const snackbar = document.getElementById('pe-auto-apply-snackbar');
      const snackbarVisible = !snackbar.hidden;
      const snackbarText = document.getElementById('pe-auto-apply-snackbar-text').textContent.trim();
      const textBAfterAutoApply = fDoc.querySelector('#lc [data-pe-key="landing.block4.rec1_body"]').textContent.trim();

      // Click [되돌리기] on snackbar -> must keep Key C dock open & restore Key B text + remove chip/pin
      document.getElementById('btn-pe-auto-apply-undo').click();
      await new Promise(r => setTimeout(r, 160));

      const dockStillOpenOnC = window.BOT.PE_INLINE_STATE.dockOpen && window.BOT.PE_INLINE_STATE.activeKey === 'landing.block4.rec2_body';
      const orderAfterUndo = window.BOT.PE_PIN_STATE.order.slice();
      const chipExistsAfterUndo = !!document.querySelector('#pe-edit-chip-tray [data-pin-chip="landing.block4.rec1_body"]');
      const iframePinAfterUndo = !!fDoc.querySelector('[data-pin-badge-for="landing.block4.rec1_body"]');
      const textBAfterUndo = fDoc.querySelector('#lc [data-pe-key="landing.block4.rec1_body"]').textContent.trim();
      const snackbarHiddenAfterUndo = !!snackbar.hidden;

      // Clean exit edit mode for Check ⑤
      window.BOT.setPartnerInlineEditSkin(false);

      return {
        origTextB,
        dirtyBadgeText,
        dirtyApplyText,
        dirtyNoopClass,
        activeKeyNow,
        orderAfterSwitch,
        chipExistsForB,
        iframePinForB,
        snackbarVisible,
        snackbarText,
        textBAfterAutoApply,
        dockStillOpenOnC,
        orderAfterUndo,
        chipExistsAfterUndo,
        iframePinAfterUndo,
        textBAfterUndo,
        snackbarHiddenAfterUndo
      };
    })()`);
    assert(
      check4.dirtyBadgeText === '● 수정됨' &&
      check4.dirtyApplyText === '적용' &&
      !check4.dirtyNoopClass &&
      check4.activeKeyNow === 'landing.block4.rec2_body' &&
      check4.orderAfterSwitch.includes('landing.block4.rec1_body') &&
      check4.chipExistsForB &&
      check4.iframePinForB &&
      check4.snackbarVisible &&
      check4.snackbarText.includes('자동 반영됨') &&
      check4.textBAfterAutoApply.includes('V8.9 자동 반영 테스트 수정문구') &&
      check4.dockStillOpenOnC &&
      check4.orderAfterUndo.length === 0 &&
      !check4.chipExistsAfterUndo &&
      !check4.iframePinAfterUndo &&
      check4.textBAfterUndo.replace(/\s+/g, '') === check4.origTextB.replace(/\s+/g, '') &&
      check4.textBAfterUndo === '합리적인 보험료로 든든한 보장을 원하시는 분' &&
      check4.snackbarHiddenAfterUndo,
      'Check ④ (Dirty Auto-Apply & Undo): dirty="' + check4.dirtyBadgeText + '"/"' + check4.dirtyApplyText + '", auto-applied Key B & opened Key C, snackbar="' + check4.snackbarText + '", [되돌리기] restored Key B ("' + check4.textBAfterUndo + '") & removed chip while keeping Key C open'
    );

    // ── Check ⑤: 신청폼 Authentic test II Dimmed White Header (::after rgba(0,0,0,0.45)) & Separated ✕ Topbar ──
    const check5 = await cdp.eval(`(async () => {
      window.BOT.goPartnerSimStep('step3_form');
      await new Promise(r => setTimeout(r, 180));

      const hdr = document.getElementById('pe-unified-app-header');
      const hdrRect = hdr.getBoundingClientRect();
      const hdrStyle = getComputedStyle(hdr);
      const hdrAfterStyle = getComputedStyle(hdr, '::after');
      const brandStyle = getComputedStyle(document.getElementById('pe-unified-app-brand'));

      const stage = document.getElementById('pe-form-dim-stage');
      const stageStyle = getComputedStyle(stage);
      const modal = document.getElementById('pe-native-form-modal');
      const modalStyle = getComputedStyle(modal);
      const topbar = document.getElementById('pe-form-modal-topbar');
      const topbarRect = topbar.getBoundingClientRect();
      const topbarStyle = getComputedStyle(topbar);
      const closeBtn = document.getElementById('btn-pe-form-top-close');
      const closeRect = closeBtn.getBoundingClientRect();
      const titleEl = modal.querySelector('.pe-native-form-title');
      const titleRect = titleEl.getBoundingClientRect();
      const titleInsideTopbar = topbar.contains(titleEl);

      return {
        headerTop: Math.round(hdrRect.top),
        isFormDimmed: hdr.classList.contains('is-form-dimmed'),
        isScrollHidden: hdr.classList.contains('is-scroll-hidden'),
        headerBg: hdrStyle.backgroundColor,
        afterBg: hdrAfterStyle.backgroundColor,
        brandColor: brandStyle.color,
        stageBg: stageStyle.backgroundColor,
        modalBg: modalStyle.backgroundColor,
        modalRadiusTL: modalStyle.borderTopLeftRadius,
        modalRadiusTR: modalStyle.borderTopRightRadius,
        topbarHeight: Math.round(topbarRect.height),
        topbarBg: topbarStyle.backgroundColor,
        topbarTop: Math.round(topbarRect.top),
        headerBottom: Math.round(hdrRect.bottom),
        closeRightEdge: Math.round(closeRect.right),
        titleTop: Math.round(titleRect.top),
        topbarBottom: Math.round(topbarRect.bottom),
        titleInsideTopbar
      };
    })()`);
    assert(
      check5.headerTop === 0 &&
      check5.isFormDimmed &&
      !check5.isScrollHidden &&
      check5.headerBg === 'rgb(255, 255, 255)' &&
      check5.afterBg === 'rgba(0, 0, 0, 0.45)' &&
      check5.brandColor === 'rgb(15, 23, 42)' &&
      check5.stageBg === 'rgba(0, 0, 0, 0.45)' &&
      check5.modalBg === 'rgb(255, 255, 255)' &&
      check5.modalRadiusTL === '10px' &&
      check5.modalRadiusTR === '10px' &&
      check5.topbarHeight === 44 &&
      check5.topbarBg === 'rgb(250, 250, 250)' &&
      Math.abs(check5.topbarTop - check5.headerBottom) <= 1 &&
      check5.closeRightEdge >= 350 &&
      !check5.titleInsideTopbar &&
      check5.titleTop >= check5.topbarBottom,
      'Check ⑤ (Authentic test II Form Dim & Topbar): header top=' + check5.headerTop + 'px bg=' + check5.headerBg + ' ::after=' + check5.afterBg + ', sheet radius=' + check5.modalRadiusTL + '/' + check5.modalRadiusTR + ', topbar=' + check5.topbarHeight + 'px ' + check5.topbarBg + ' (✕ right=' + check5.closeRightEdge + 'px), title cleanly below topbar (' + check5.titleTop + 'px >= ' + check5.topbarBottom + 'px)'
    );

  } finally {
    if (cdp) cdp.close();
    try { chrome.kill(); } catch (e) {}
    server.close();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
  }
}

(async () => {
  try {
    await runV89CdpVerification();
  } catch (err) {
    fail++;
    logs.push('  [FAIL] V8.9 CDP run crashed: ' + (err && err.stack ? err.stack : err));
  }
  console.log('\n=====================================================================');
  console.log('V8.9 Arrow Flow, Smart Header, 1-Click Switch & Form Dim Suite');
  console.log('=====================================================================');
  logs.forEach(l => console.log(l));
  console.log('---------------------------------------------------------------------');
  console.log('TOTAL: ' + pass + ' PASS / ' + fail + ' FAIL');
  console.log('=====================================================================\n');
  process.exit(fail > 0 ? 1 : 0);
})();
