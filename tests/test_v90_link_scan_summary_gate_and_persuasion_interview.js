'use strict';

/**
 * V9.0 Construction Phase 1 Verification Suite
 * --------------------------------------------
 * [0] Static Integrity, File Lock (Sheet_ControlTower_Magnifier.gs & Proposal.html 0-byte vs ea1c976),
 *     0 backticks in .gs, 0 forbidden words, 0 hardcoded API keys, gemini-3.8-flash, V9.0 badge & &v=10.4
 * [1] Backend_Proxy.gs scanReferenceUrl Unit & Security Verification (VM Sandbox):
 *     - Naver Blog desktop -> mobile URL normalization & content extraction
 *     - YouTube lightweight metadata/description extraction (no video stream)
 *     - 2,000-char hard cap (MAX_SCAN_CHARS = 2000)
 *     - SSRF strict blocking (localhost, 127.*, 10.*, 192.168.*, 172.16~31.*, 169.254.*, internal, file://)
 *     - Thin content (< 80 effective chars), Instagram login wall, HTTP error -> isThinContent: true
 * [2] Real Headless Chrome CDP Mobile Emulation (390x780, mobile: true):
 *     - Scenario A: Sufficient link scan -> #ib-link-summary-gate locked before confirm ->
 *       [✏️ 내용 일부 수정] inline edit -> [⭕ 맞아요, 이대로 진행] -> 2,000-char raw body purged!
 *     - Scenario B: High-involvement Webinar Track (date/time) + 4-turn chips + #ib-strategy-assembly-bar +
 *       Logo & section photo upload -> campaign_core_context all 11 fields normalized (fallback_text <= 20) +
 *       4-step preview (#stage-self-edit) entry!
 *     - Scenario C: Thin/locked link (isThinContent: true) -> NO fake summary gate, honest 1-line fallback UI!
 *     - Scenario D: Non-core emergency/local shop -> care_referral 3-message reverse proposal & completion!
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
    '.svg': 'image/svg+xml'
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
    await sleep(100);
  }
  return false;
}

// ═══════════ [0] Static Integrity, Lock & Hygiene Checks ═══════════
logs.push('\n[0] V9.0 Static Integrity, 2-File Lock & Hygiene Checks');

const gsSrc = readUtf8('Backend_Proxy.gs');
const magSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
const botHtml = readUtf8('InterviewBot.html');
const lbHtml = readUtf8('LandingBuilder.html');
const propHtml = readUtf8('Proposal.html');
const engSrc = readUtf8('engines/RagInterviewEngine.js');

const gitBin = findGitExecutable();
const lockedDiff = execFileSync(gitBin, [
  'diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'
], { cwd: ROOT, encoding: 'utf8' });
assert(lockedDiff.length === 0, 'Locked 2 files (Sheet_ControlTower_Magnifier.gs, Proposal.html) have 0-byte git diff vs ea1c976');
assert(!gsSrc.includes('`') && !magSrc.includes('`'), '0 backticks (`) in Backend_Proxy.gs and Sheet_ControlTower_Magnifier.gs');
assert(!/\uB274\uC2A4\uB808\uD130/.test(gsSrc + magSrc + botHtml + lbHtml + propHtml + engSrc), '0 forbidden Kakao Alimtalk terms across all files');
assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml), '0 hardcoded Gemini API keys in InterviewBot.html');
assert(gsSrc.includes('gemini-3.8-flash') && engSrc.includes('gemini-3.8-flash'), 'Default model gemini-3.8-flash preserved');
assert(
  lbHtml.includes('고마워톡 조종석 <small>V10.4</small>') &&
  lbHtml.includes('🚀 V10.4 375px 실물 미리보기'),
  'LandingBuilder.html cockpit badge & hint synchronized to V9.0'
);
assert(
  botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=10.4') &&
  botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=10.4'),
  'InterviewBot.html cache busters synchronized to &v=10.4'
);

let syntaxOk = true;
try {
  new vm.Script(gsSrc, { filename: 'Backend_Proxy.gs' });
  new vm.Script(engSrc, { filename: 'engines/RagInterviewEngine.js' });
  const botScripts = [...botHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  botScripts.forEach((m, idx) => new vm.Script(m[1], { filename: 'InterviewBot.html#' + idx }));
} catch (e) {
  syntaxOk = false;
  logs.push('    SyntaxError: ' + e.message);
}
assert(syntaxOk, 'Backend_Proxy.gs, RagInterviewEngine.js, and InterviewBot.html compile cleanly in V8');

// ═══════════ [1] Backend_Proxy.gs scanReferenceUrl Unit & SSRF Verification ═══════════
logs.push('\n[1] Backend_Proxy.gs scanReferenceUrl & SSRF Defense (VM Sandbox)');
{
  const fetchedUrls = [];
  const mockRoutes = {
    'https://m.blog.naver.com/bizpartner/2233445566': {
      code: 200,
      body: '<html><head><title>2027 정책자금 무료 특강 : 네이버 블로그</title>' +
        '<meta property="og:title" content="2027 소상공인 정책자금 무료 진단 특강">' +
        '<meta property="og:description" content="운전자금과 시설자금을 준비하는 사업자를 위한 실전 전략 안내">' +
        '</head><body><script>var secret="NOISE";</script><nav>메뉴</nav>' +
        '<div class="se-main-container">' +
        '<p>2027년 소상공인 정책자금 지원사업을 준비하는 사업자 대표님들을 위해 자금 한도 확보와 서류 준비 핵심 노하우를 공개하는 무료 라이브 설명회입니다.</p>' +
        '<p>' + '정책자금실전핵심가이드'.repeat(400) + '</p>' +
        '</div><footer>푸터</footer></body></html>'
    },
    'https://www.youtube.com/watch?v=abc123XYZ09': {
      code: 200,
      body: '<html><head><title>소상공인 매출 3배 올리는 자동화 전략 - YouTube</title>' +
        '<meta property="og:title" content="소상공인 매출 3배 올리는 자동화 전략">' +
        '</head><body><script>var ytInitialPlayerResponse = {"videoDetails":{"title":"소상공인 매출 3배 올리는 자동화 전략","ownerChannelName":"성장컨설팅TV","shortDescription":"2027년 사업자 대표님들이 가장 궁금해하는 정책자금과 고객 자동화 노하우를 20분 만에 정리해 드립니다. 무료 진단 신청은 고정 댓글과 더보기란 링크에서 바로 가능합니다."}};</script></body></html>'
    },
    'https://www.instagram.com/p/LOCKED123/': {
      code: 200,
      body: '<html><head><title>Login • Instagram</title><meta property="og:title" content="Instagram"></head><body>로그인 후 확인하세요</body></html>'
    },
    'https://example.com/short-empty': {
      code: 200,
      body: '<html><head><title>짧은 제목</title></head><body><p>내용 짧음</p></body></html>'
    },
    'https://example.com/404-page': {
      code: 404,
      body: 'Not Found'
    }
  };

  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, parseInt, parseFloat, isNaN,
    encodeURIComponent, decodeURIComponent,
    Logger: { log() {} },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: txt => ({ _text: txt, setMimeType() { return this; }, getContent() { return this._text; } })
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) },
    UrlFetchApp: {
      fetch(url) {
        fetchedUrls.push(String(url));
        const hit = mockRoutes[String(url)];
        if (!hit) return { getResponseCode: () => 404, getContentText: () => '' };
        return { getResponseCode: () => hit.code, getContentText: () => hit.body };
      }
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(gsSrc, sandbox, { filename: 'Backend_Proxy.gs' });

  const callScan = url => JSON.parse(sandbox.doPost({
    postData: { contents: JSON.stringify({ action: 'scanReferenceUrl', url }) }
  }).getContent());

  // 1-a. Naver Blog desktop -> mobile normalization & 2000-char cap
  const nbRes = callScan('https://blog.naver.com/bizpartner/2233445566');
  assert(
    nbRes.ok === true &&
    nbRes.sourceType === 'naver_blog' &&
    nbRes.normalizedUrl === 'https://m.blog.naver.com/bizpartner/2233445566' &&
    nbRes.title.includes('정책자금') &&
    nbRes.bodySnippet.indexOf('NOISE') === -1 &&
    nbRes.bodySnippet.length === 2000 &&
    nbRes.charCount === 2000 &&
    nbRes.isThinContent === false,
    'Naver Blog desktop URL normalized to m.blog.naver.com, strips <script>, enforces 2,000-char hard cap, isThinContent=false'
  );

  // 1-b. YouTube lightweight metadata/description extraction
  const ytRes = callScan('https://youtu.be/abc123XYZ09');
  assert(
    ytRes.ok === true &&
    ytRes.sourceType === 'youtube' &&
    ytRes.normalizedUrl === 'https://www.youtube.com/watch?v=abc123XYZ09' &&
    ytRes.title.includes('소상공인 매출 3배') &&
    ytRes.author === '성장컨설팅TV' &&
    ytRes.bodySnippet.includes('정책자금과 고객 자동화 노하우') &&
    ytRes.isThinContent === false,
    'YouTube short URL normalized & extracts title, channel author, and description without video streaming'
  );

  // 1-c. Thin content / Instagram login wall / HTTP 404 -> isThinContent: true
  const igRes = callScan('https://www.instagram.com/p/LOCKED123/');
  const shortRes = callScan('https://example.com/short-empty');
  const errRes = callScan('https://example.com/404-page');
  assert(
    igRes.ok === true && igRes.sourceType === 'instagram' && igRes.isThinContent === true &&
    shortRes.ok === true && shortRes.isThinContent === true &&
    errRes.ok === true && errRes.isThinContent === true,
    'Instagram login wall, <80-char thin page, and HTTP 404 all cleanly flagged isThinContent=true'
  );

  // 1-d. SSRF strict blocking (0 UrlFetchApp calls allowed!)
  const fetchCountBeforeSsrf = fetchedUrls.length;
  const ssrfTargets = [
    'http://localhost:8080/admin',
    'http://127.0.0.1/secret',
    'http://10.0.0.5/internal',
    'http://192.168.1.10/router',
    'http://172.16.0.9/private',
    'http://172.31.255.254/private',
    'http://169.254.169.254/latest/meta-data/',
    'http://metadata.google.internal/computeMetadata/v1/',
    'file:///etc/passwd',
    'http://[::1]/loopback'
  ];
  const ssrfResults = ssrfTargets.map(u => callScan(u));
  const allBlocked = ssrfResults.every(r => r && r.ok === false && r.blocked === true && r.code === 'SSRF_BLOCKED');
  assert(
    allBlocked && fetchedUrls.length === fetchCountBeforeSsrf,
    'All ' + ssrfTargets.length + ' SSRF targets strictly blocked (code=SSRF_BLOCKED) with 0 UrlFetchApp.fetch calls'
  );
}

// ═══════════ [2] Real Headless Chrome CDP Mobile (390x780) E2E Verification ═══════════
async function runCdpTests() {
  logs.push('\n[2] Real Headless Chrome CDP Mobile (390x780) E2E Verification');
  const { server, port } = await startStaticServer();
  const cdpPort = await getFreePort();
  const chromeBin = findBrowserExecutable();
  const userDataDir = path.join(process.env.TEMP || ROOT, 'gmt_v90_cdp_' + Date.now());
  fs.mkdirSync(userDataDir, { recursive: true });

  const chromeProc = spawn(chromeBin, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=' + cdpPort,
    '--user-data-dir=' + userDataDir,
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    let targets = null;
    for (let i = 0; i < 40; i++) {
      await sleep(150);
      try {
        targets = await httpGetJson('http://127.0.0.1:' + cdpPort + '/json/list');
        if (Array.isArray(targets) && targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break;
      } catch (e) {}
    }
    const pageTarget = (targets || []).find(t => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!pageTarget) throw new Error('Chrome CDP page target unavailable');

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

    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html' });
    const botReady = await waitForCondition(cdp, 'Boolean(window.BOT && window.RagInterviewEngine)', 12000);
    assert(!!botReady, 'InterviewBot.html booted in 390x780 mobile Chrome with window.BOT & RagInterviewEngine');

    // Scenario A: Sufficient Link Scan -> Gate Lock -> Edit -> Confirm -> 2,000-char Raw Body Purge
    const scenA = await cdp.eval(`(async () => {
      window.__GMT_FAST_CHAT = true;
      window.__GMT_MOCK_AI = true;
      window.__GMT_MOCK_LINK_SCAN = function (url) {
        if (url.includes('blog.naver.com/policybiz/999')) {
          return {
            ok: true,
            sourceType: 'naver_blog',
            normalizedUrl: 'https://m.blog.naver.com/policybiz/999',
            title: '2027 소상공인 정책자금 컨설팅 무료 설명회',
            author: '성장파트너스',
            description: '2027년 지원사업을 준비하는 사업자를 위한 자금 한도 확보 무료 라이브 설명회',
            bodySnippet: 'RAW_SENTINEL_2000_TOKEN_XYZ ' + '정책자금실전핵심내용'.repeat(180),
            charCount: 1828,
            isThinContent: false
          };
        }
        return {
          ok: true,
          sourceType: 'instagram',
          normalizedUrl: url,
          title: '비공개 인스타 계정',
          author: '',
          description: '',
          bodySnippet: '',
          charCount: 0,
          isThinContent: true
        };
      };

      window.__GMT_TEST_MOCK_SUBMIT = true;
      const st = window.BOT.state();
      st.verified = true;
      st.isAdminBypass = true;
      st.brandName = '성장파트너스';
      st.partnerInfo.businessName = '성장파트너스';
      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 120));

      // Submit blog link
      await window.BOT.runBrainDumpAnalysis('https://blog.naver.com/policybiz/999');
      await new Promise(r => setTimeout(r, 120));

      const gateEl = document.getElementById('ib-link-summary-gate');
      const gateVisible = !!gateEl;
      const lockedBeforeConfirm = !!st.v90.linkSummaryGateLocked;

      // V10.4: Bottom chat directly refines summary card without leaving Step 1
      await window.BOT.runBrainDumpAnalysis('2027 소상공인 정책자금 라이브 특강으로 진행할게요');
      const turnAWhileLocked = !!document.getElementById('ib-persuasion-turn-b');

      // Direct chat edit updates summary immediately
      const editBoxOpen = !!st.v90.linkSummaryPending._editedByChat;
      const editedTopicText = document.getElementById('ib-summary-val-topic').textContent.trim();

      // Click [이 내용으로 시작하기 →] -> V10.4 advances directly to STEP 2/3 (#ib-persuasion-turn-b)
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 150));

      const unlockedAfterConfirm = !st.v90.linkSummaryGateLocked;
      const historyJson = JSON.stringify(st.phaseAHistory || []);
      const rawLogJson = JSON.stringify(st.rawInterviewLog || []);
      const scanResJson = JSON.stringify(st.v90.linkScanResult || {});
      const rawPurgedEverywhere =
        !historyJson.includes('RAW_SENTINEL_2000_TOKEN_XYZ') &&
        !rawLogJson.includes('RAW_SENTINEL_2000_TOKEN_XYZ') &&
        !scanResJson.includes('RAW_SENTINEL_2000_TOKEN_XYZ') &&
        !String(st.brainDumpText || '').includes('RAW_SENTINEL_2000_TOKEN_XYZ');
      const summaryLines = String(st.v90.confirmedScanSummary || '').split('\\n').filter(Boolean);
      const turnAOpened = !!document.getElementById('ib-persuasion-turn-b');
      const asmVisible = !document.getElementById('ib-strategy-assembly-bar').hidden;

      return {
        gateVisible, lockedBeforeConfirm, bypassBlocked: !turnAWhileLocked,
        editBoxOpen, editedTopicText, unlockedAfterConfirm, rawPurgedEverywhere,
        summaryLineCount: summaryLines.length, turnAOpened, asmVisible
      };
    })()`);

    assert(
      scenA.gateVisible && scenA.lockedBeforeConfirm && scenA.bypassBlocked,
      'Scenario A: #ib-link-summary-gate renders 3-line summary and strictly blocks progression until user chooses action'
    );
    assert(
      scenA.editBoxOpen && scenA.editedTopicText.includes('2027 소상공인 정책자금 라이브 특강'),
      'Scenario A: Direct bottom chat edit updates 3-line summary immediately'
    );
    assert(
      scenA.unlockedAfterConfirm && scenA.rawPurgedEverywhere && scenA.summaryLineCount >= 3 && scenA.summaryLineCount <= 5 && scenA.turnAOpened && scenA.asmVisible,
      'Scenario A: [이 내용으로 시작하기 →] purges 2,000-char raw body everywhere, keeps <=5-line confirmed summary, opens Turn A & #ib-strategy-assembly-bar'
    );

    // Scenario B: V10.4 Micro-Step 2 (Q2-1 Event Attendance + Q2-2 Offer/Price + Q2-3 Swipe Deck -> Step 3 -> Handoff)
    const scenB = await cdp.eval(`(async () => {
      const st = window.BOT.state();
      st.channelLink = { admin_email_invited: true, admin_invite_email: 'we_actionlearn@naver.com', channel_search_id: 'v90_linked_test', linked_at: new Date().toISOString() };
      window.__GMT_TEST_MOCK_SUBMIT = true;

      // Q2-1: Select event_attendance with explicit date & time -> click 다음
      const wbBtn = document.querySelector('#ib-step2-action-grid [data-ib-action="event_attendance"]');
      wbBtn.click();
      const dtWrapVisible = !document.getElementById('ib-turn-a-datetime-wrap').hidden;
      document.getElementById('ib-turn-a-date').value = '2027-02-18';
      document.getElementById('ib-turn-a-date').dispatchEvent(new Event('change'));
      document.getElementById('ib-turn-a-time').value = '20:00';
      document.getElementById('ib-turn-a-time').dispatchEvent(new Event('change'));
      document.getElementById('btn-step2-q1-next').click();
      await new Promise(r => setTimeout(r, 80));

      const asmStep2Active = document.querySelector('#ib-strategy-assembly-bar [data-assembly-step="2"]').classList.contains('is-active');
      const asmStep1Done = document.querySelector('#ib-strategy-assembly-bar [data-assembly-step="1"]').classList.contains('is-done');

      // Q2-2: Offer name + fallback text + price chip (auto-advances to Q2-3)
      document.getElementById('ib-turn-b-offer-name').value = '1:1 정책자금 컨설팅 패키지';
      document.getElementById('ib-turn-b-offer-name').dispatchEvent(new Event('input'));
      document.getElementById('ib-qualify-fallback-input').removeAttribute('maxlength');
      document.getElementById('ib-qualify-fallback-input').value = '스무글자를초과하는아주긴대체문구자동트리밍검증용문자열';
      document.getElementById('ib-qualify-fallback-input').dispatchEvent(new Event('input'));
      document.querySelector('#ib-persuasion-turn-b [data-ib-price="30~100만 원대"]').click();
      await new Promise(r => setTimeout(r, 120));

      // Q2-3: Free benefit swipe deck custom card -> auto-advances to STEP 3
      document.getElementById('ib-swipe-custom-benefit-input').value = '2027 정책자금 자가진단 체크리스트 PDF';
      document.getElementById('btn-swipe-select-custom').click();
      await new Promise(r => setTimeout(r, 140));

      // STEP 3/3: Aha Moment + Objections TOP 2 + Trust Assets + Brand Logo & Section Photo upload
      document.querySelector('#ib-persuasion-turn-c [data-ib-obj="바빠서 못 따라갈까 봐"]').click();
      document.querySelector('#ib-persuasion-turn-c [data-ib-trust="youtube"]').click();
      document.querySelector('#ib-persuasion-turn-c [data-ib-trust="kakao_coupon"]').click();
      const ytUrlIn = document.querySelector('#ib-turn-c-trust-urls [data-ib-trust-url="youtube"]');
      ytUrlIn.value = 'https://youtu.be/abc123XYZ09';
      ytUrlIn.dispatchEvent(new Event('input'));
      const cpUrlIn = document.querySelector('#ib-turn-c-trust-urls [data-ib-trust-url="kakao_coupon"]');
      cpUrlIn.value = 'https://gomawartalk.com/coupon/policy';
      cpUrlIn.dispatchEvent(new Event('input'));
      const photoTgl = document.getElementById('btn-ib-turn-d-photo-toggle');
      if (photoTgl) photoTgl.click();
      const pngBytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='), c => c.charCodeAt(0));
      const attachFakePng = (inputId, fname) => {
        const dt = new DataTransfer();
        dt.items.add(new File([pngBytes], fname, { type: 'image/png' }));
        const inp = document.getElementById(inputId);
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change'));
      };
      attachFakePng('ib-v90-logo-input', 'brand-logo.png');
      attachFakePng('ib-v90-photo-slot-0', 'hero-slot.png');
      attachFakePng('ib-v90-photo-slot-2', 'profile-slot.png');
      await new Promise(r => setTimeout(r, 150));

      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 250));

      const master = st.lastGeneratedCampaign;
      const core = master && master.campaign_core_context;
      const metaCore = master && master.meta && master.meta.campaign_core_context;
      const handoffVisible = !document.getElementById('stage-expert-handoff').hidden;
      const handoffStatus = master && master.handoff_status;
      return {
        dtWrapVisible, asmStep1Done, asmStep2Active,
        hasCore: !!core && !!metaCore,
        track_type: core && core.track_type,
        event_datetime: core && core.event_datetime,
        needs_phone_call: core && core.needs_phone_call,
        lead_magnet: core && core.lead_magnet,
        core_offer: core && core.core_offer,
        qualifying_question: core && core.qualifying_question,
        objections_top2: core && core.objections_top2,
        trust_assets: core && core.trust_assets,
        closing_trigger: core && core.closing_trigger,
        standard_tags: core && core.standard_tags,
        visual_assets: core && core.visual_assets ? {
          logo_mode: core.visual_assets.logo_mode,
          hasLogo: !!core.visual_assets.logo_base64,
          photo_mode: core.visual_assets.photo_mode,
          landingSlotsCount: (core.visual_assets.landing_slots || []).length,
          uploadedSlotCount: (core.visual_assets.landing_slots || []).filter(s => s.has_image).length,
          recyclePoolCount: (core.visual_assets.carousel_recycle_pool || []).length
        } : null,
        alimtalk_template_mode: core && core.alimtalk_template_mode,
        stageNow: st.stage,
        handoffVisible,
        handoffStatus
      };
    })()`);

    assert(
      scenB.dtWrapVisible && scenB.asmStep1Done && scenB.asmStep2Active,
      'Scenario B: Webinar track shows date/time picker & #ib-strategy-assembly-bar tracks step progress live'
    );
    assert(
      scenB.hasCore &&
      scenB.track_type === 'webinar_event' &&
      scenB.event_datetime === '2027-02-18 20:00' &&
      scenB.needs_phone_call === false &&
      scenB.lead_magnet.includes('자가진단 체크리스트') &&
      scenB.core_offer && scenB.core_offer.name === '1:1 정책자금 컨설팅 패키지' && scenB.core_offer.price_band === '30~100만 원대',
      'Scenario B: campaign_core_context normalizes track_type, event_datetime, needs_phone_call, lead_magnet, and core_offer'
    );
    assert(
      scenB.qualifying_question &&
      scenB.qualifying_question.sheet_field === 'my.고민유형' &&
      scenB.qualifying_question.sheet_var === '#{@my.고민유형}' &&
      scenB.qualifying_question.fallback_text.length > 0 &&
      scenB.qualifying_question.fallback_text.length <= 20 &&
      Array.isArray(scenB.objections_top2) && scenB.objections_top2.length === 2 &&
      Array.isArray(scenB.trust_assets) && scenB.trust_assets.some(t => t.type === 'youtube' && t.url.includes('youtu.be')) && scenB.trust_assets.some(t => t.type === 'kakao_coupon') &&
      scenB.closing_trigger && scenB.closing_trigger.type === 'earlybird_72h' &&
      scenB.alimtalk_template_mode === 'unset_draft',
      'Scenario B: qualifying_question (fallback_text <= 20 chars), objections_top2, trust_assets, closing_trigger, alimtalk_template_mode normalized cleanly'
    );
    assert(
      scenB.standard_tags &&
      scenB.standard_tags.interest === '관심' &&
      scenB.standard_tags.attendance === '라이브입장' &&
      scenB.standard_tags.visit_intent === '예약관심' &&
      scenB.standard_tags.manual_done === '상담완료' &&
      scenB.standard_tags.revival === '다시보기' &&
      scenB.standard_tags.hot_lead === '고관심' &&
      scenB.standard_tags.paid_exclude === '결제완료' &&
      scenB.visual_assets &&
      scenB.visual_assets.logo_mode === 'image' &&
      scenB.visual_assets.hasLogo === true &&
      scenB.visual_assets.photo_mode === 'uploaded' &&
      scenB.visual_assets.uploadedSlotCount >= 2 &&
      scenB.visual_assets.recyclePoolCount >= 2,
      'Scenario B: all 7 standard_tags & visual_assets (brand logo + uploaded section photos + carousel_recycle_pool) preserved'
    );
    assert(
      scenB.stageNow === 'expert-handoff' && scenB.handoffVisible && scenB.handoffStatus === 'expert_pending',
      'Scenario B: completing 4-turn persuasion interview transitions cleanly into V9.4 expert handoff screen (#stage-expert-handoff, expert_pending)'
    );

    // Scenario C & D: Thin/Locked Link Honest Fallback -> Non-Core Care/Referral (3-Message Reverse Proposal)
    const scenCD = await cdp.eval(`(async () => {
      window.__GMT_TEST_MOCK_SUBMIT = true;
      const st = window.BOT.state();
      st.v90 = window.BOT.createInitialV90State();
      st.brandName = '번개24시배관열쇠';
      st.partnerInfo.businessName = '번개24시배관열쇠';
      st.subIndustry = '';
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 100));

      // Submit locked Instagram URL -> isThinContent: true
      await window.BOT.runBrainDumpAnalysis('https://www.instagram.com/p/LOCKED123/');
      await new Promise(r => setTimeout(r, 120));

      const fakeGateShown = !!document.getElementById('ib-link-summary-gate');
      const thinFallbackEl = document.getElementById('ib-thin-link-fallback');
      const thinText = thinFallbackEl ? thinFallbackEl.textContent : '';
      const hasHonestMsg = thinText.includes('추측하지 않고 여쭙습니다') && thinText.includes('비공개 인스타 계정');

      // Submit 1-line emergency/local shop description -> V10.2 auto-selects revisit_referral action (care_referral)!
      document.getElementById('ib-thin-link-input').value = '긴급출동 배관 누수 수리 및 동네 열쇠 교체 전문 업체입니다';
      document.getElementById('btn-ib-thin-link-submit').click();
      await new Promise(r => setTimeout(r, 140));

      const careBtn = document.querySelector('#ib-step2-action-grid [data-ib-action="revisit_referral"]');
      const careSelected = !!(careBtn && careBtn.classList.contains('is-selected'));

      // Proceed STEP 2 (Q2-1 -> Q2-2 -> Q2-3) -> STEP 3 -> Finish (already channel-linked for V9.0 handoff check)
      st.channelLink = { admin_email_invited: true, admin_invite_email: 'we_actionlearn@naver.com', channel_search_id: 'v90_care_test', linked_at: new Date().toISOString() };
      careBtn.click();
      await new Promise(r => setTimeout(r, 120));
      document.querySelector('#ib-turn-b-price-grid [data-ib-price="무료·참여/모집"]').click();
      await new Promise(r => setTimeout(r, 120));
      document.querySelector('[data-swipe-select-idx="0"]').click();
      await new Promise(r => setTimeout(r, 140));
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 220));

      const master = st.lastGeneratedCampaign;
      const core = master && master.campaign_core_context;
      return {
        fakeGateShown,
        hasHonestMsg,
        hasCareDiagnosis: !!(st.v90 && st.v90.linkSummaryPending && st.v90.linkSummaryPending.isNonCoreCare),
        careSelected,
        track_type: core && core.track_type,
        event_datetime: core && core.event_datetime,
        followUpCount: Array.isArray(st.followUpSeries) ? st.followUpSeries.length : 0,
        fallbackLenOk: !!(core && core.qualifying_question && core.qualifying_question.fallback_text.length <= 20),
        enteredPreview: st.stage === 'expert-handoff' && !document.getElementById('stage-expert-handoff').hidden && master && master.handoff_status === 'expert_pending'
      };
    })()`);

    assert(
      !scenCD.fakeGateShown && scenCD.hasHonestMsg,
      'Scenario C: thin/locked link (isThinContent=true) suppresses summary gate and shows honest 1-line fallback UI'
    );
    assert(
      scenCD.hasCareDiagnosis && scenCD.careSelected &&
      scenCD.track_type === 'care_referral' && scenCD.event_datetime === '' &&
      scenCD.followUpCount === 3 && scenCD.fallbackLenOk && scenCD.enteredPreview,
      'Scenario D: non-core emergency/local shop reverse-proposes care_referral (3-message follow-up) and finishes cleanly into 4-step preview'
    );
  } finally {
    if (cdp) cdp.close();
    try { chromeProc.kill(); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }
}

runCdpTests()
  .catch(err => {
    fail++;
    logs.push('  [FAIL] V9.0 CDP run crashed: ' + (err && err.stack ? err.stack : err));
  })
  .finally(() => {
    console.log('V9.0 Link Scan, 3-Line Summary Gate & Persuasion Interview Suite');
    console.log(logs.join('\n'));
    console.log('\n=== V9.0 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
    process.exit(fail > 0 ? 1 : 0);
  });
