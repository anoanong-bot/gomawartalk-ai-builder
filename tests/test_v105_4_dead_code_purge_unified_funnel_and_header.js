'use strict';

/**
 * V10.5.1 (test_v105_4) Dead Code Purge + 4-Entry Unified V10.5 Funnel + Mobile/PC Non-Overlapping Header Suite
 * -------------------------------------------------------------------------------------------------------------
 * ① Lock Guards & Actual Code Diet Assertion:
 *    - 0-byte git diff vs ea1c976 for Sheet_ControlTower_Magnifier.gs & Proposal.html
 *    - 0-byte git diff vs 4109017 for LandingBuilder.html & Backend_Proxy.gs
 *    - git diff --numstat 4109017 -- InterviewBot.html proves deletedLines > addedLines (net reduction >= 1,000 lines)
 *    - Zero legacy strings ('이 방향으로 고마워톡 내용 채우기', 'runBrainDumpAnalysis', 'ib-free-benefit-swipe-deck',
 *      'renderBottomSheetPhaseAConfirm', 'legacy_braindump', 'runLegacyBrainDumpForTest')
 *    - v10.5.1 header badge & engines/RagInterviewEngine.js?v=10.5.4 + inline JS syntax check (new Function)
 * ② 1~2-Line Direct Text Entry Unification (Mobile 390x780):
 *    - Send "고객에게 가정용 5kg·선물세트 사전예약 주문을 받고, 단골 재구매로 이어지게 하고 싶습니다." without URL
 *    - Immediate V10.5 full-width focus card Step 1 (width >= 345px, scrollTop === 0, 0 legacy bubbles)
 *    - Proceeds cleanly through Step 1 -> Step 2 -> Step 3 -> Step 4 -> #stage-blueprint branching blueprint
 * ③ '예시 보기' & '업종별 목록에서 고르기' & URL Entry Unification (Mobile 390x780):
 *    - All 4 campaign start entry points route through enterV105UnifiedStep1 into V10.5 full-width Step 1
 * ④ Mobile (390x780) & PC (1280x800) Header Non-Overlap & Operator Sub-bar Separation:
 *    - 0px bounding-box overlap between ← 처음으로, 새 캠페인 만들기, v10.5.1, ✕, and #ib-operator-view-toggle
 *    - #ib-operator-view-toggle sits in dedicated #ib-operator-view-subbar below .app-header-top (operator only)
 *    - 0px horizontal overflow on both 390x780 and 1280x800
 * ⑤ Preserved Areas Integrity:
 *    - Hub campaign list (#stage-hub) & Completed Mirror View (?p=<fileId>&review=1, #stage-self-edit) render cleanly
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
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
          'Sec-WebSocket-Version': '13',
          'Sec-WebSocket-Key': key
        }
      });
      req.on('upgrade', (res, socket) => {
        this.socket = socket;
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
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        off = 10;
      }
      if (this.buf.length < off + len) return;
      const payload = this.buf.slice(off, off + len);
      this.buf = this.buf.slice(off + len);
      if (opcode === 0x8) { try { this.socket.end(); } catch (e) {} return; }
      if (opcode === 0x9) { this._sendRaw(0xA, payload); continue; }
      if (opcode === 0x1) {
        let msg = null;
        try { msg = JSON.parse(payload.toString('utf8')); } catch (e) {}
        if (!msg) continue;
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else p.resolve(msg.result);
        } else if (msg.method && this.listeners.has(msg.method)) {
          for (const fn of this.listeners.get(msg.method)) {
            try { fn(msg.params); } catch (e) {}
          }
        }
      }
    }
  }
  _sendRaw(opcode, buf) {
    const mask = crypto.randomBytes(4);
    let header;
    if (buf.length < 126) {
      header = Buffer.from([0x80 | opcode, 0x80 | buf.length]);
    } else if (buf.length < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(buf.length, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(buf.length), 2);
    }
    const masked = Buffer.alloc(buf.length);
    for (let i = 0; i < buf.length; i++) masked[i] = buf[i] ^ mask[i % 4];
    this.socket.write(Buffer.concat([header, mask, masked]));
  }
  send(method, params) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      const data = Buffer.from(JSON.stringify({ id, method, params: params || {} }), 'utf8');
      this._sendRaw(0x1, data);
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res && res.exceptionDetails) {
      throw new Error('CDP Eval Exception: ' + JSON.stringify(res.exceptionDetails));
    }
    return res && res.result ? res.result.value : undefined;
  }
  close() {
    try { this.socket && this.socket.destroy(); } catch (e) {}
  }
}

function createStaticAndMockProxyServer() {
  const mimeMap = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml'
  };

  const mockMirrorCampaign = {
    fileId: 'DRV_V1054_MIRROR',
    file_id: 'DRV_V1054_MIRROR',
    status: '세팅완료',
    partner: {
      businessName: '청송 햇부사 농원',
      channel_name: '청송 햇부사 농원',
      owner_name: '박농부',
      tier: 'Pro'
    },
    brand: {
      name: '청송 햇부사 농원',
      primary_color: '#1D4ED8',
      secondary_color: '#EFF6FF'
    },
    campaign_core_context: {
      industry: '산지직송 과일 사전예약',
      target: '사과 선물세트 구매 고객',
      core_offer: '가정용 5kg·선물세트 사전예약',
      lead_magnet: '수확 직후 당도 선별 우선 알림'
    },
    landing_page: {
      headline: '가정용 5kg·선물세트 수확 직후 산지직송 사전예약',
      subheadline: '단골 고객님께 가장 먼저 햇부사 수확 소식을 보내드립니다.',
      cta_label: '사전예약 알림 신청하기'
    },
    admin_5tabs: {
      tab1_landing: {
        headline: '가정용 5kg·선물세트 수확 직후 산지직송 사전예약',
        subheadline: '단골 고객님께 가장 먼저 햇부사 수확 소식을 보내드립니다.',
        cta_label: '사전예약 알림 신청하기'
      },
      tab2_form: {
        title: '햇부사 사전예약 알림 신청',
        fields: [{ label: '성함', type: 'text' }, { label: '연락처', type: 'tel' }]
      },
      tab3_immediate: {
        title: '사전예약 알림 신청 완료',
        body: '청송 햇부사 농원 사전예약 알림이 정상 접수되었습니다.'
      },
      tab4_delay_series: [
        { day: 1, time: '10:00', title: '수확 선별 기준 안내', body: '당도 14브릭스 이상 선별 기준을 안내드립니다.' }
      ],
      tab5_date_series: []
    }
  };

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, 'http://127.0.0.1');
    if (reqUrl.pathname === '/mock-proxy') {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST,GET,OPTIONS' });
        res.end();
        return;
      }
      let rawBody = '';
      req.on('data', ch => { rawBody += ch; });
      req.on('end', () => {
        let body = {};
        try { body = JSON.parse(rawBody || '{}'); } catch (e) {}
        const action = String(body.action || '');
        const sendJson = obj => {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
          res.end(JSON.stringify(obj));
        };
        if (action === 'get_daily_slot_status') {
          return sendJson({ ok: true, usedCount: 1, limit: 10, remaining: 9, isFull: false });
        }
        if (action === 'scan_reference_url') {
          return sendJson({
            ok: true,
            sourceType: 'web',
            normalizedUrl: body.url || 'https://gomawartalk.com/apple-preorder',
            title: '청송 햇부사 사과 가정용 5kg 선물세트 사전예약',
            author: '청송 햇부사 농원',
            description: '수확 직후 당도 선별 햇부사 가정용 5kg·명절 선물세트 사전예약 주문 안내',
            bodySnippet: '햇부사 사과 수확 알림을 기다리는 고객에게 가정용 5kg·선물세트 사전예약 주문을 받고 단골 재구매로 이어지는 캠페인입니다.',
            charCount: 160,
            isThinContent: false
          });
        }
        if (action === 'list_partner_campaigns') {
          return sendJson({
            ok: true,
            campaigns: [
              {
                fileId: 'DRV_V1054_MIRROR',
                campaignTitle: '청송 햇부사 5kg 사전예약 캠페인',
                channelName: '청송 햇부사 농원',
                status: '세팅완료',
                updatedAt: '2026-12-27 10:00:00',
                partnerName: '박농부',
                visualAssetCount: 2
              }
            ],
            quota: { tier: 'Pro', remaining: 999, limit: 999, isUnlimited: true, role: '운영자' }
          });
        }
        if (action === 'get_campaign_by_file_id' || action === 'load_partner_campaign') {
          return sendJson({
            ok: true,
            fileId: 'DRV_V1054_MIRROR',
            status: '세팅완료',
            campaign: mockMirrorCampaign,
            data: mockMirrorCampaign
          });
        }
        return sendJson({ ok: true });
      });
      return;
    }

    let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
    if (!relPath) relPath = 'InterviewBot.html';
    const fullPath = path.join(ROOT, relPath);
    if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': mimeMap[ext] || 'application/octet-stream' });
    fs.createReadStream(fullPath).pipe(res);
  });
  return server;
}

async function launchChromeWithCdp(cdpPort, userDataDir) {
  const chromeExe = findBrowserExecutable();
  const proc = spawn(chromeExe, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=' + cdpPort,
    '--user-data-dir=' + userDataDir,
    'about:blank'
  ], { stdio: 'ignore' });

  let targets = null;
  for (let i = 0; i < 60; i++) {
    try {
      targets = await httpGetJson(`http://127.0.0.1:${cdpPort}/json`);
      if (Array.isArray(targets) && targets.some(t => t.type === 'page')) break;
    } catch (e) {}
    await sleep(150);
  }
  const pageTarget = targets && targets.find(t => t.type === 'page');
  if (!pageTarget) throw new Error('Chrome CDP page target not found');
  const cdp = new MinimalCdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('DOM.enable');
  return { proc, cdp };
}

async function run() {
  logs.push('================ V10.5.1 (v105_4) DEAD CODE PURGE, UNIFIED 4-ENTRY FUNNEL & HEADER SUITE ================');

  // ── ① 4-File Lock Guards, Actual Code Diet (deletedLines > addedLines), Dead Code Removal & Syntax ──
  logs.push('[①] 4-File 0-Byte Locks, Net Line Reduction, Zero Legacy Strings & Syntax Check');
  const git = findGitExecutable();
  const diffLock1 = execFileSync(git, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(diffLock1.length === 0, '0-byte diff vs ea1c976 for Sheet_ControlTower_Magnifier.gs & Proposal.html');

  const diffLock2 = execFileSync(git, ['diff', '4109017', '--', 'LandingBuilder.html', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' });
  assert(diffLock2.length === 0, '0-byte diff vs 4109017 for LandingBuilder.html & Backend_Proxy.gs');

  const numstatOut = execFileSync(git, ['diff', '--numstat', '4109017', '--', 'InterviewBot.html'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const statParts = numstatOut.split(/\s+/);
  const addedLines = Number(statParts[0]) || 0;
  const deletedLines = Number(statParts[1]) || 0;
  const netReduction = deletedLines - addedLines;
  assert(
    deletedLines > addedLines && netReduction >= 1000,
    `InterviewBot.html actual net line reduction achieved vs 4109017 (added=${addedLines}, deleted=${deletedLines}, net=-${netReduction} lines)`
  );

  const ibSrc = readUtf8('InterviewBot.html');
  const ragSrc = readUtf8('engines/RagInterviewEngine.js');
  assert(!ibSrc.includes('이 방향으로 고마워톡 내용 채우기'), 'Legacy string "이 방향으로 고마워톡 내용 채우기" completely purged from InterviewBot.html');
  assert(!ibSrc.includes('3대 핵심 방향'), 'Legacy string "3대 핵심 방향" completely purged from InterviewBot.html');
  assert(!ibSrc.includes('runBrainDumpAnalysis'), 'Legacy function runBrainDumpAnalysis completely purged from InterviewBot.html');
  assert(!ibSrc.includes('ib-free-benefit-swipe-deck') && !ibSrc.includes('ib-swipe-deck-track'), 'Legacy V10.4 horizontal swipe deck markup & CSS completely purged');
  assert(!ibSrc.includes('renderBottomSheetPhaseAConfirm') && !ibSrc.includes('renderStep2MicroStep'), 'Legacy confirm bar & V10.4 compat wrapper completely purged');
  assert(!ibSrc.includes('legacy_braindump') && !ibSrc.includes('runLegacyBrainDumpForTest'), 'Zero bypass flags (?legacy_braindump=1 / runLegacyBrainDumpForTest) introduced');
  assert(ibSrc.includes('id="ib-header-version-tag" aria-label="버전 10.5.1">v10.5.1</span>'), 'InterviewBot.html header mini badge updated to v10.5.1');
  assert(ibSrc.includes('engines/RagInterviewEngine.js?v=10.5.4'), 'InterviewBot.html loads engines/RagInterviewEngine.js?v=10.5.4');
  assert(!ibSrc.includes('\uB274\uC2A4\uB808\uD130') && !ragSrc.includes('\uB274\uC2A4\uB808\uD130'), 'Zero Kakao Alimtalk forbidden word across InterviewBot.html & RagInterviewEngine.js');
  assert(!/AIza[0-9A-Za-z\-_]{30,}/.test(ibSrc) && !/AIza[0-9A-Za-z\-_]{30,}/.test(ragSrc), 'Zero hardcoded Gemini API keys in public files');

  const inlineMatch = ibSrc.match(/<script>\r?\n([\s\S]*?)\r?\n<\/script>\s*<\/body>/);
  let syntaxOk = false;
  try {
    if (inlineMatch) {
      new Function(inlineMatch[1]);
      syntaxOk = true;
    }
  } catch (e) {}
  assert(syntaxOk, 'InterviewBot.html inline <script> passes strict new Function() syntax check');

  // ── Headless Chrome Live E2E Tests (② ③ ④ ⑤) ──
  const server = createStaticAndMockProxyServer();
  const port = await getFreePort();
  const cdpPort = await getFreePort();
  const userDataDir = path.join(__dirname, '.tmp_v1054_chrome_' + Date.now());
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));

  let chromeProc = null;
  let cdp = null;
  const consoleErrors = [];

  try {
    const launched = await launchChromeWithCdp(cdpPort, userDataDir);
    chromeProc = launched.proc;
    cdp = launched.cdp;
    cdp.on('Runtime.exceptionThrown', p => {
      consoleErrors.push(p && p.exceptionDetails ? (p.exceptionDetails.text + ': ' + ((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || '')) : 'exception');
    });

    const baseUrl = `http://127.0.0.1:${port}/InterviewBot.html`;
    const mockProxyUrl = `http://127.0.0.1:${port}/mock-proxy`;

    // Helper: set viewport & navigate
    async function openPage(url, width, height, mobile) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: mobile ? 2 : 1,
        mobile: !!mobile
      });
      await cdp.send('Page.navigate', { url });
      for (let i = 0; i < 60; i++) {
        const ready = await cdp.eval('!!(window.BOT && window.RagInterviewEngine && document.readyState === "complete")');
        if (ready) break;
        await sleep(100);
      }
      await cdp.eval(`(function(){
        window.__GMT_FAST_CHAT = true;
        window.BOT.config.BACKEND_PROXY_URL = ${JSON.stringify(mockProxyUrl)};
        if (window.RagInterviewEngine && window.RagInterviewEngine.saveConfig) {
          window.RagInterviewEngine.saveConfig({ proxyUrl: ${JSON.stringify(mockProxyUrl)}, apiKey: '', model: 'gemini-3.8-flash' });
        }
      })()`);
    }

    // ── ② 1~2-Line Direct Text Entry Unification (Mobile 390x780) ──
    logs.push('[②] 1~2-Line Direct Text Input -> Unified V10.5 Step 1 -> Step 2~4 -> Branching Blueprint (390x780)');
    await openPage(baseUrl, 390, 780, true);

    const directFlowRes = await cdp.eval(`(async function(){
      const st = window.BOT.state();
      st.verified = true;
      st.userToken = 'tok_v1054_direct';
      st.partnerToken = 'tok_v1054_direct';
      st.quota = { tier: '가망고객', remaining: 2, limit: 2, isUnlimited: false, role: '파트너' };
      st.user = { kakao_user_id: 'ku_direct', name: '박농부', channelName: '청송 햇부사 농원', role: '마스터' };
      st.brandName = '청송 햇부사 농원';
      st.partnerInfo.businessName = '청송 햇부사 농원';
      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 120));

      const ta = document.getElementById('brain-dump-textarea');
      const sendBtn = document.getElementById('btn-gemini-send');
      const textMsg = '고객에게 가정용 5kg·선물세트 사전예약 주문을 받고, 단골 재구매로 이어지게 하고 싶습니다.';
      ta.value = textMsg;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      sendBtn.click();

      for (let i = 0; i < 40; i++) {
        if (document.getElementById('ib-link-summary-gate')) break;
        await new Promise(r => setTimeout(r, 100));
      }
      const gate = document.getElementById('ib-link-summary-gate');
      const cs = document.getElementById('chat-stream');
      const gateRect = gate ? gate.getBoundingClientRect() : null;
      const visibleBotBubbles = Array.from(cs.querySelectorAll(':scope > .chat-bot-group, :scope > .chat-user-row'))
        .filter(el => getComputedStyle(el).display !== 'none').length;
      const hasLegacyConfirmBtn = !!document.getElementById('btn-phase-a-confirm');
      const hasLegacyText = (document.body.innerText || '').includes('이 방향으로 고마워톡 내용 채우기');
      const step1ScrollTop = cs ? cs.scrollTop : -1;
      const step1SourceTag = gate && gate.querySelector('.ib-v90-source-tag') ? gate.querySelector('.ib-v90-source-tag').textContent.trim() : '';

      // Step 1 -> Step 2
      document.getElementById('btn-confirm-link-summary').click();
      for (let i = 0; i < 40; i++) {
        if (document.getElementById('ib-persuasion-turn-b')) break;
        await new Promise(r => setTimeout(r, 100));
      }
      const step2Card = document.getElementById('ib-persuasion-turn-b');
      const step2Width = step2Card ? Math.round(step2Card.getBoundingClientRect().width) : 0;

      // Step 2 -> Step 3
      const step2Inp = document.getElementById('ib-step2-benefit-input');
      if (step2Inp) {
        step2Inp.value = '햇부사 수확 직후 선별 우선 알림 및 첫 주문 5% 할인 쿠폰';
        step2Inp.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const step2Next = document.getElementById('btn-step2-next');
      if (step2Next) step2Next.click();
      for (let i = 0; i < 30; i++) {
        if (document.getElementById('ib-focus-step-3')) break;
        await new Promise(r => setTimeout(r, 100));
      }
      const step3Card = document.getElementById('ib-focus-step-3');

      // Step 3 -> Step 4
      const step3Next = document.getElementById('btn-step3-next');
      if (step3Next) step3Next.click();
      for (let i = 0; i < 30; i++) {
        if (document.getElementById('ib-persuasion-turn-c')) break;
        await new Promise(r => setTimeout(r, 100));
      }
      const step4Card = document.getElementById('ib-persuasion-turn-c');

      // Step 4 -> Branching Blueprint (#stage-blueprint)
      const step4Inp = document.getElementById('ib-step3-aha-input');
      if (step4Inp && !step4Inp.value.trim()) {
        step4Inp.value = '당도 14브릭스 이상 산지직송 선별 및 파손 100% 재발송 보장';
        step4Inp.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const step4Next = document.getElementById('btn-ib-turn-d-finish');
      if (step4Next) step4Next.click();
      for (let i = 0; i < 40; i++) {
        const bp = document.getElementById('stage-blueprint');
        if (bp && !bp.hidden && document.getElementById('ib-strategic-blueprint-view')) break;
        await new Promise(r => setTimeout(r, 100));
      }
      const bpPane = document.getElementById('stage-blueprint');
      const bpVisible = !!(bpPane && !bpPane.hidden && document.getElementById('ib-strategic-blueprint-view'));

      return {
        hasStep1: !!gate,
        step1Width: gateRect ? Math.round(gateRect.width) : 0,
        step1ScrollTop,
        visibleBotBubbles,
        hasLegacyConfirmBtn,
        hasLegacyText,
        step1SourceTag,
        hasStep2: !!step2Card,
        step2Width,
        hasStep3: !!step3Card,
        hasStep4: !!step4Card,
        bpVisible
      };
    })()`);

    assert(
      directFlowRes.hasStep1 &&
      directFlowRes.step1Width >= 345 &&
      directFlowRes.step1ScrollTop === 0 &&
      directFlowRes.visibleBotBubbles === 0 &&
      !directFlowRes.hasLegacyConfirmBtn &&
      !directFlowRes.hasLegacyText,
      `1~2-line direct text enters V10.5 Step 1 full-width focus card immediately (width=${directFlowRes.step1Width}px>=345, scrollTop=${directFlowRes.step1ScrollTop}, legacyBubbles=${directFlowRes.visibleBotBubbles}, tag="${directFlowRes.step1SourceTag}")`
    );
    assert(
      directFlowRes.hasStep2 && directFlowRes.step2Width >= 345 && directFlowRes.hasStep3 && directFlowRes.hasStep4 && directFlowRes.bpVisible,
      `Direct text flow progresses cleanly through Step 2 (${directFlowRes.step2Width}px) -> Step 3 -> Step 4 -> Branching Blueprint (#stage-blueprint)`
    );

    // ── ③ '예시 보기' & '업종별 목록에서 고르기' & URL Unification (Mobile 390x780) ──
    logs.push('[③] "예시 보기", "업종별 목록에서 고르기", and URL All Route Through enterV105UnifiedStep1');
    const unifiedEntriesRes = await cdp.eval(`(async function(){
      // 3A. '예시 보기' selection
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 120));
      const exToggle = document.getElementById('btn-toggle-brain-examples');
      exToggle.click();
      const firstEx = document.querySelector('[data-brain-ex-fill="2"]');
      firstEx.click();
      for (let i = 0; i < 40; i++) {
        if (document.getElementById('ib-link-summary-gate')) break;
        await new Promise(r => setTimeout(r, 100));
      }
      const exGate = document.getElementById('ib-link-summary-gate');
      const cs = document.getElementById('chat-stream');
      const exRes = {
        ok: !!exGate,
        width: exGate ? Math.round(exGate.getBoundingClientRect().width) : 0,
        scrollTop: cs ? cs.scrollTop : -1,
        tag: exGate && exGate.querySelector('.ib-v90-source-tag') ? exGate.querySelector('.ib-v90-source-tag').textContent.trim() : '',
        visibleBubbles: Array.from(cs.querySelectorAll(':scope > .chat-bot-group, :scope > .chat-user-row')).filter(el => getComputedStyle(el).display !== 'none').length
      };

      // 3B. '업종별 목록에서 고르기' selection
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 120));
      document.getElementById('btn-brain-to-sectors').click();
      await new Promise(r => setTimeout(r, 80));
      const firstSector = document.querySelector('#sector-grid [data-sector]');
      firstSector.click();
      await new Promise(r => setTimeout(r, 80));
      const toStep1Btn = document.getElementById('btn-to-stage2');
      toStep1Btn.click();
      for (let i = 0; i < 40; i++) {
        if (document.getElementById('ib-link-summary-gate')) break;
        await new Promise(r => setTimeout(r, 100));
      }
      const secGate = document.getElementById('ib-link-summary-gate');
      const secRes = {
        ok: !!secGate,
        width: secGate ? Math.round(secGate.getBoundingClientRect().width) : 0,
        scrollTop: cs ? cs.scrollTop : -1,
        tag: secGate && secGate.querySelector('.ib-v90-source-tag') ? secGate.querySelector('.ib-v90-source-tag').textContent.trim() : '',
        visibleBubbles: Array.from(cs.querySelectorAll(':scope > .chat-bot-group, :scope > .chat-user-row')).filter(el => getComputedStyle(el).display !== 'none').length
      };

      // 3C. URL input
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 120));
      await window.BOT.handleV105InitialCampaignInput('https://gomawartalk.com/apple-preorder');
      const urlGate = document.getElementById('ib-link-summary-gate');
      const urlRes = {
        ok: !!urlGate,
        width: urlGate ? Math.round(urlGate.getBoundingClientRect().width) : 0,
        scrollTop: cs ? cs.scrollTop : -1,
        tag: urlGate && urlGate.querySelector('.ib-v90-source-tag') ? urlGate.querySelector('.ib-v90-source-tag').textContent.trim() : ''
      };

      return { exRes, secRes, urlRes };
    })()`);

    assert(
      unifiedEntriesRes.exRes.ok && unifiedEntriesRes.exRes.width >= 345 && unifiedEntriesRes.exRes.scrollTop === 0 && unifiedEntriesRes.exRes.visibleBubbles === 0,
      `"예시 보기" selection enters V10.5 Step 1 full-width focus card (width=${unifiedEntriesRes.exRes.width}px, scrollTop=${unifiedEntriesRes.exRes.scrollTop}, tag="${unifiedEntriesRes.exRes.tag}")`
    );
    assert(
      unifiedEntriesRes.secRes.ok && unifiedEntriesRes.secRes.width >= 345 && unifiedEntriesRes.secRes.scrollTop === 0 && unifiedEntriesRes.secRes.visibleBubbles === 0,
      `"업종별 목록에서 고르기" enters V10.5 Step 1 full-width focus card (width=${unifiedEntriesRes.secRes.width}px, scrollTop=${unifiedEntriesRes.secRes.scrollTop}, tag="${unifiedEntriesRes.secRes.tag}")`
    );
    assert(
      unifiedEntriesRes.urlRes.ok && unifiedEntriesRes.urlRes.width >= 345 && unifiedEntriesRes.urlRes.scrollTop === 0,
      `URL input routes through same enterV105UnifiedStep1 into Step 1 (width=${unifiedEntriesRes.urlRes.width}px, scrollTop=${unifiedEntriesRes.urlRes.scrollTop}, tag="${unifiedEntriesRes.urlRes.tag}")`
    );

    // ── ④ Mobile (390x780) & PC (1280x800) Header Non-Overlap & Operator Sub-bar ──
    logs.push('[④] Mobile (390x780) & PC (1280x800) Header Bounding-Box Overlap (0px) & Operator Sub-bar Check');

    const measureHeaderOverlapScript = `(function(){
      const items = [
        { name: 'back', el: document.getElementById('btn-header-back') },
        { name: 'title', el: document.getElementById('hdr-unified-title') },
        { name: 'ver', el: document.getElementById('ib-header-version-tag') },
        { name: 'aiCfg', el: document.getElementById('btn-top-ai-cfg') },
        { name: 'reset', el: document.getElementById('btn-reset') },
        { name: 'opToggle', el: document.getElementById('ib-operator-view-toggle') }
      ].filter(x => {
        if (!x.el || x.el.hidden) return false;
        const st = getComputedStyle(x.el);
        if (st.display === 'none' || st.visibility === 'hidden') return false;
        const r = x.el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }).map(x => {
        const r = x.el.getBoundingClientRect();
        return { name: x.name, left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      });

      let maxOverlapArea = 0;
      const overlaps = [];
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
          const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          const area = ox * oy;
          if (area > 0.5) {
            maxOverlapArea = Math.max(maxOverlapArea, area);
            overlaps.push(a.name + ' x ' + b.name + ' (' + Math.round(ox) + 'x' + Math.round(oy) + 'px)');
          }
        }
      }
      const topBar = document.querySelector('#kgm-chat-header .app-header-top');
      const subbar = document.getElementById('ib-operator-view-subbar');
      const opToggle = document.getElementById('ib-operator-view-toggle');
      const topRect = topBar ? topBar.getBoundingClientRect() : null;
      const opRect = opToggle ? opToggle.getBoundingClientRect() : null;
      const verTag = document.getElementById('ib-header-version-tag');
      return {
        itemsCount: items.length,
        maxOverlapArea: Math.round(maxOverlapArea),
        overlaps,
        subbarVisible: !!(subbar && !subbar.hidden),
        opBelowTopBar: !!(topRect && opRect && opRect.top >= topRect.bottom - 1),
        verText: verTag ? verTag.textContent.trim() : '',
        overflowX: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)
      };
    })()`;

    // Enable operator mode on Mobile 390x780
    await cdp.eval(`(function(){
      const st = window.BOT.state();
      st.quota = { tier: 'Pro', remaining: 999, limit: 999, isUnlimited: true, role: '운영자' };
      st.user = Object.assign({}, st.user, { name: '쿨팁', role: '운영자' });
      window.BOT.syncOperatorViewToggle();
    })()`);
    const mobHeaderOp = await cdp.eval(measureHeaderOverlapScript);
    assert(
      mobHeaderOp.verText === 'v10.5.1' &&
      mobHeaderOp.subbarVisible &&
      mobHeaderOp.opBelowTopBar &&
      mobHeaderOp.maxOverlapArea === 0 &&
      mobHeaderOp.overflowX === 0,
      `Mobile 390x780 operator header: 0px overlap (${mobHeaderOp.overlaps.join(', ') || 'none'}), #ib-operator-view-toggle separated in sub-bar below top bar, v10.5.1 badge, 0px horizontal overflow`
    );

    // Non-operator hides sub-bar completely
    await cdp.eval(`(function(){
      const st = window.BOT.state();
      st.quota = { tier: '가망고객', remaining: 2, limit: 2, isUnlimited: false, role: '파트너' };
      window.BOT.syncOperatorViewToggle();
    })()`);
    const nonOpHidden = await cdp.eval(`(function(){
      const sb = document.getElementById('ib-operator-view-subbar');
      const tg = document.getElementById('ib-operator-view-toggle');
      return !!(sb && sb.hidden && tg && tg.hidden);
    })()`);
    assert(nonOpHidden, 'Non-operator login keeps #ib-operator-view-subbar & #ib-operator-view-toggle completely hidden');

    // Switch to PC 1280x800 with operator mode ON
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.eval(`(function(){
      const st = window.BOT.state();
      st.quota = { tier: 'Pro', remaining: 999, limit: 999, isUnlimited: true, role: '운영자' };
      window.BOT.syncOperatorViewToggle();
    })()`);
    await sleep(100);
    const pcHeaderOp = await cdp.eval(measureHeaderOverlapScript);
    assert(
      pcHeaderOp.subbarVisible && pcHeaderOp.opBelowTopBar && pcHeaderOp.maxOverlapArea === 0 && pcHeaderOp.overflowX === 0,
      `PC 1280x800 operator header: 0px overlap (${pcHeaderOp.overlaps.join(', ') || 'none'}), sub-bar below top bar, 0px horizontal overflow`
    );

    // ── ⑤ Preserved Areas Integrity: Hub Campaign List (#stage-hub) & Mirror View (?p=<fileId>&review=1) ──
    logs.push('[⑤] Preserved Areas Integrity: Hub (#stage-hub) & Completed Mirror View (?p=<fileId>&review=1)');
    const hubRes = await cdp.eval(`(async function(){
      await window.BOT.openCampaignHub(true);
      await new Promise(r => setTimeout(r, 150));
      const hub = document.getElementById('stage-hub');
      const list = document.getElementById('hub-card-list');
      return {
        hubVisible: !!(hub && !hub.hidden),
        hasRows: !!(list && list.innerText && list.innerText.includes('청송 햇부사'))
      };
    })()`);
    assert(hubRes.hubVisible && hubRes.hasRows, 'Hub campaign list (#stage-hub) renders saved campaign rows cleanly');

    await openPage(`${baseUrl}?p=DRV_V1054_MIRROR&review=1`, 390, 780, true);
    const mirrorRes = await cdp.eval(`(async function(){
      const st = window.BOT.state();
      st.verified = true;
      st.userToken = 'tok_v1054_mirror';
      st.partnerToken = 'tok_v1054_mirror';
      st.quota = { tier: 'Pro', remaining: 999, limit: 999, isUnlimited: true, role: '운영자' };
      st.user = { kakao_user_id: 'ku_mirror', name: '박농부', channelName: '청송 햇부사 농원', role: '마스터' };
      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      await window.BOT.openPartnerSelfEditorByFileId('DRV_V1054_MIRROR', { entrySource: 'direct_review' });
      await new Promise(r => setTimeout(r, 200));
      const se = document.getElementById('stage-self-edit');
      return {
        visible: !!(se && !se.hidden),
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth
      };
    })()`);
    assert(
      mirrorRes.visible && mirrorRes.scrollW <= mirrorRes.clientW + 2,
      `Completed Mirror View (?p=DRV_V1054_MIRROR&review=1) renders #stage-self-edit cleanly (scrollW=${mirrorRes.scrollW} <= ${mirrorRes.clientW})`
    );
    assert(consoleErrors.length === 0, `Zero uncaught runtime/console errors across all Mobile & PC CDP checks (errors=${consoleErrors.length})`);
    if (consoleErrors.length) {
      logs.push('  [ERRORS] ' + consoleErrors.slice(0, 5).join(' | '));
    }
  } finally {
    try { cdp && cdp.close(); } catch (e) {}
    try { chromeProc && chromeProc.kill(); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  console.log(logs.join('\n'));
  console.log('\n=====================================================================');
  console.log(`V10.5.1 (v105_4) SUITE RESULT: ${pass} PASS / ${fail} FAIL`);
  console.log('=====================================================================');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('[FATAL V10.5.4 TEST ERROR]', err && err.stack ? err.stack : err);
  process.exit(1);
});
