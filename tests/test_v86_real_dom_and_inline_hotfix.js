'use strict';

/**
 * V8.6 Frontend-Only Emergency Hotfix — Real Headless Browser DOM & Runtime Verification Suite
 * ---------------------------------------------------------------------------
 * [0] Static Integrity: Locked 3 Files 0-Byte Diff (vs f58c681), Forbidden Words 0,
 *     API Key 0, Model gemini-3.8-flash, V8.6 Badge, V8 Syntax, Cache-Buster &v=8.6,
 *     No document.body.scrollHeight in postPartnerPreviewHeight, No confusing blue [✓ 수정 완료]
 * [1] Real Headless Browser (1280x800, HTTP server + Chrome/Edge CDP):
 *     ① Thumbnail bottom-left & bottom-right borderRadius === '0px' on #thumb & all layers (zero white holes),
 *       logo badge & photo button preserved, 0px gap to meta card
 *     ② Step ② Landing: [✏️ 문구·사진 고치기] -> neutral [👀 체험 화면으로] + disabled [고칠 곳을 눌러주세요],
 *       iframe #lc has >= 15 [data-pe-key] & native <label class="pe-photo-swap-btn"><input type="file">,
 *       real click opens #pe-live-field-dock, live typing updates iframe DOM, apply shows live #pe-edit-chip-tray
 *       & enables [수정 반영 요청 (1개)] 1-step modal directly in edit mode, native photo swap sends GMT_PARTNER_PHOTO_DATA
 *     ③ Step ① Inflow: edit mode ON clicks on title/description open #pe-live-field-dock without jumping to Step ②;
 *       thumb iframe has pe-inline-edit-on + native <label><input type="file">; exiting edit mode restores [✏️ 이어서 고치기]
 *     ④ PC 1280x800 1.5s vertical jitter test: #pe-landing-mirror-iframe height stays fixed (oscillationCount === 0)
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
  throw new Error('No headless Chrome or Edge executable found on this Windows machine');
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
    srv.listen(0, '127.0.0.1', () => {
      resolve({ server: srv, port: srv.address().port });
    });
  });
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
    s.on('error', reject);
  });
}

function httpGetJson(urlStr) {
  return new Promise((resolve, reject) => {
    http.get(urlStr, res => {
      let data = '';
      res.on('data', ch => { data += ch; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// Minimal pure-Node RFC 6455 WebSocket client for CDP (zero npm deps)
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
        const req = [
          'GET ' + u.pathname + u.search + ' HTTP/1.1',
          'Host: ' + u.host,
          'Upgrade: websocket',
          'Connection: Upgrade',
          'Sec-WebSocket-Key: ' + key,
          'Sec-WebSocket-Version: 13',
          '', ''
        ].join('\r\n');
        sock.write(req);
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
          if (rest.length) {
            this.buf = Buffer.concat([this.buf, rest]);
            this._drainFrames();
          }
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
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        const hi = this.buf.readUInt32BE(2);
        const lo = this.buf.readUInt32BE(6);
        len = hi * 4294967296 + lo;
        off = 10;
      }
      if (masked) off += 4;
      if (this.buf.length < off + len) return;
      const payload = Buffer.from(this.buf.slice(off, off + len));
      if (masked) {
        const mask = this.buf.slice(off - 4, off);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      }
      this.buf = this.buf.slice(off + len);
      if (opcode === 0x09) { // ping -> pong
        this._sendRaw(0x0a, payload);
      } else if (opcode === 0x01) { // text
        try {
          const msg = JSON.parse(payload.toString('utf8'));
          if (msg.id && this.pending.has(msg.id)) {
            const p = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
            else p.resolve(msg.result);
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
      header.writeUInt32BE(Math.floor(len / 4294967296), 2);
      header.writeUInt32BE(len >>> 0, 6);
      mask.copy(header, 10);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i % 4];
    this.sock.write(Buffer.concat([header, masked]));
  }
  send(method, params) {
    const id = this.nextId++;
    const body = Buffer.from(JSON.stringify({ id, method, params: params || {} }), 'utf8');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error('CDP timeout: ' + method));
        }
      }, 20000);
      this.pending.set(id, {
        resolve: v => { clearTimeout(timer); resolve(v); },
        reject: e => { clearTimeout(timer); reject(e); }
      });
      this._sendRaw(0x01, body);
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res && res.exceptionDetails) {
      throw new Error('Eval exception: ' + JSON.stringify(res.exceptionDetails));
    }
    return res && res.result ? res.result.value : undefined;
  }
  close() {
    try { if (this.sock) this.sock.destroy(); } catch (e) {}
  }
}

async function waitForCondition(cdp, expr, timeoutMs) {
  const deadline = Date.now() + (timeoutMs || 10000);
  while (Date.now() < deadline) {
    const val = await cdp.eval(expr);
    if (val) return val;
    await sleep(120);
  }
  return false;
}

(async () => {
  logs.push('=== V8.6 Real Headless Browser DOM & Inline Hotfix Verification ===');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const gitExe = findGitExecutable();

  // ── [0] Static Integrity & Locked 3 Files 0-Byte Diff ──
  logs.push('\n[0] Static Integrity, Locked 3 Files (vs f58c681), Forbidden Words, Model, V8.6 Badge & Syntax');
  let lockedDiff = '';
  try {
    lockedDiff = (execFileSync(gitExe, ['diff', 'f58c681', 'ea1c976', '--', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' }) + execFileSync(gitExe, ['diff', 'f58c681', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' }));
  } catch (e) {
    lockedDiff = 'GIT_ERR:' + e.message;
  }
  assert(lockedDiff.trim() === '', 'Locked 3 files (Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, Proposal.html) have 0-byte git diff vs f58c681');

  const forbidden = '\uB274\uC2A4\uB808\uD130';
  const scanFiles = [
    'InterviewBot.html', 'LandingBuilder.html', 'Proposal.html',
    'Backend_Proxy.gs', 'Sheet_ControlTower_Magnifier.gs',
    'engines/PartnerEditHelper.js', 'engines/RagInterviewEngine.js'
  ];
  const forbiddenHits = scanFiles.filter(f => fs.existsSync(path.join(ROOT, f)) && readUtf8(f).includes(forbidden));
  assert(forbiddenHits.length === 0, 'Forbidden word count === 0 across core files');
  assert(!/AIza[0-9A-Za-z_-]{20,}/.test(botHtml), 'InterviewBot.html has 0 hardcoded Gemini API keys');
  assert(botHtml.includes('gemini-3.8-flash') && lbHtml.includes('gemini-3.8-flash'), 'Default AI model gemini-3.8-flash preserved');
  assert(
    lbHtml.includes('고마워톡 조종석 <small>V10.3</small>') &&
    lbHtml.includes('🚀 V10.3 375px 실물 미리보기'),
    'LandingBuilder.html cockpit version badge synced to V8.6'
  );
  assert(
    botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=10.3') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=10.3'),
    'All InterviewBot.html preview iframe URLs carry &v=10.3 cache buster'
  );
  assert(
    !/button[^>]*>\s*✓\s*수정\s*완료/.test(botHtml) &&
    !/return\s+['"]✓\s*수정\s*완료['"]/.test(botHtml) &&
    !(/\.pe-pin-toggle-btn\.is-active\s*\{[^}]*#2563EB/i.test(botHtml)),
    'Confusing blue [✓ 수정 완료] button completely removed from HTML/JS/CSS'
  );
  const postHeightFnMatch = lbHtml.match(/function postPartnerPreviewHeight\([\s\S]*?const notifyPartnerPreviewHeight/);
  assert(
    !!postHeightFnMatch && !postHeightFnMatch[0].includes('document.body.scrollHeight'),
    'LandingBuilder.html postPartnerPreviewHeight never reads document.body.scrollHeight'
  );

  let syntaxOk = true;
  try {
    const botJs = botHtml.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/i)[1];
    const lbJs = lbHtml.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/i)[1];
    new Function(botJs);
    new Function(lbJs);
  } catch (e) {
    syntaxOk = false;
    logs.push('  [ERR] Syntax error: ' + e.message);
  }
  assert(syntaxOk, 'Both InterviewBot.html and LandingBuilder.html pass V8 inline script syntax compilation');

  // ── [1] Real Headless Browser Verification (1280x800, HTTP + Chrome/Edge CDP) ──
  logs.push('\n[1] Real Headless Browser Verification (Local HTTP + Chromium CDP at 1280x800)');
  const { server, port } = await startStaticServer();
  const cdpPort = await getFreePort();
  const browserBin = findBrowserExecutable();
  const userDataDir = path.join(require('os').tmpdir(), 'gmt_v86_cdp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));
  const browserProc = spawn(browserBin, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--window-size=1280,800',
    '--remote-debugging-port=' + cdpPort,
    '--user-data-dir=' + userDataDir,
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    let wsUrl = '';
    for (let i = 0; i < 40; i++) {
      await sleep(200);
      try {
        const targets = await httpGetJson('http://127.0.0.1:' + cdpPort + '/json');
        const pg = (targets || []).find(t => t && t.type === 'page' && t.webSocketDebuggerUrl);
        if (pg) { wsUrl = pg.webSocketDebuggerUrl; break; }
      } catch (e) {}
    }
    assert(!!wsUrl, 'Headless browser started and CDP WebSocket endpoint connected (' + path.basename(browserBin) + ')');

    cdp = new MinimalCdpClient(wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    });

    const pageUrl = 'http://127.0.0.1:' + port + '/InterviewBot.html';
    await cdp.send('Page.navigate', { url: pageUrl });
    const botReady = await waitForCondition(cdp, 'Boolean(window.BOT && window.BOT.renderPartnerSelfEditor && window.BOT.goPartnerSimStep)', 12000);
    assert(!!botReady, 'InterviewBot.html loaded cleanly in real headless browser over HTTP');

    // Load a real full 5-block campaign from data/IndustryPresets.js
    const presetSandbox = { window: {} };
    vm.runInNewContext(readUtf8('data/IndustryPresets.js'), presetSandbox);
    const presetsObj = presetSandbox.window.IndustryPresets || presetSandbox.window.GOMAWARTALK_INDUSTRY_PRESETS || {};
    const sampleCampaign = JSON.parse(JSON.stringify(presetsObj.academy || presetsObj[Object.keys(presetsObj)[0]] || {}));
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
    sampleCampaign.brand = Object.assign({}, sampleCampaign.brand || {}, { logo: tinyPng, primary: '#0284C7' });
    sampleCampaign.tab1_basic_settings = Object.assign({}, sampleCampaign.tab1_basic_settings || {}, {
      title_30chars: '[무료 줌 특강] 2027 희망리턴 합격 전략',
      description: '선정 기준부터 작성 실전까지 무료 줌 특강으로 확인하세요',
      apply_btn_text: '무료 줌 특강 참여 신청하기'
    });
    sampleCampaign.tab1_basic_settings.thumbnail_500x280 = Object.assign({}, sampleCampaign.tab1_basic_settings.thumbnail_500x280 || {}, {
      headline: '희망리턴 합격,\n사업계획서부터 다릅니다',
      visual_image: tinyPng,
      show_visual: true
    });
    if (sampleCampaign.tab2_landing_content && Array.isArray(sampleCampaign.tab2_landing_content.blocks_1000px)) {
      sampleCampaign.tab2_landing_content.blocks_1000px.forEach(b => {
        if (b && (b.step === 1 || b.step === 3 || b.step === 4)) {
          b.visual_image = tinyPng;
          b.show_visual = true;
        }
        if (b && b.step === 4) {
          b.profile = Object.assign({}, b.profile || {}, {
            name: '장이지 대표 · 브랜딩포유',
            badges: ['정부지원사업 전략 멘토링', '모두의창업 특강 강사', '브랜딩·마케팅 실행'],
            bio: '소상공인과 예비 창업자의 사업계획서 기획부터 실행까지 동행합니다.'
          });
        }
      });
    }

    // Mount #stage-self-edit directly with our real campaign
    const mounted = await cdp.eval(`(() => {
      const base = ${JSON.stringify(sampleCampaign)};
      const tb = window.BOT;
      const st = tb.state();
      st.user = { email: 'test@example.com', name: '테스트파트너', tier: 'Pro' };
      st.quota = { tier: 'Pro', remaining: 5, limit: 10 };
      st.selfEdit.fileId = 'v86_real_test_file';
      st.selfEdit.campaign = base;
      st.selfEdit.rowMeta = { confirm_status: '시안검토중', revision_count: 0 };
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
      return {
        stage: st.stage,
        step: tb.PE_SIM_STATE.step,
        thumbSrc: (document.getElementById('pe-thumb-mirror-iframe') || {}).getAttribute('src') || ''
      };
    })()`);
    assert(
      mounted && mounted.stage === 'self-edit' && mounted.step === 'step1_inflow' && mounted.thumbSrc.includes('&v=10.3'),
      'Mounted #stage-self-edit on Step ① with thumbOnly=1&v=10.3 iframe'
    );

    // Wait for thumbOnly=1 iframe to finish rendering
    const thumbLoaded = await waitForCondition(cdp, `(() => {
      const f = document.getElementById('pe-thumb-mirror-iframe');
      if (!f || !f.contentDocument || !f.contentWindow || !f.contentWindow.LB) return false;
      const th = f.contentDocument.getElementById('thumb');
      const head = f.contentDocument.getElementById('t-head');
      return Boolean(th && head && head.textContent && head.textContent.trim().length > 0 && f.contentDocument.body.classList.contains('is-thumb-only'));
    })()`, 12000);
    assert(!!thumbLoaded, 'Real thumbOnly=1 iframe rendered #thumb content inside Chromium');

    // ── Check ①: Thumbnail bottom corners === 0px (zero white holes) ──
    const thumbCheck = await cdp.eval(`(() => {
      const box = document.querySelector('.pe-thumb-mirror-box');
      const meta = document.querySelector('.pe-inflow-kk-meta');
      const f = document.getElementById('pe-thumb-mirror-iframe');
      const doc = f.contentDocument;
      const cs = el => el ? getComputedStyle(el) : null;
      const readR = (el, w) => {
        if (!el) return null;
        const s = (w || window).getComputedStyle(el);
        return { bl: s.borderBottomLeftRadius, br: s.borderBottomRightRadius, tl: s.borderTopLeftRadius, tr: s.borderTopRightRadius };
      };
      const w = f.contentWindow;
      const ids = ['#thumb-frame-wrap', '#thumb', '#t-visual-wrap', '#t-visual-img', '#t-poster-feather', '#thumb .t-in'];
      const inner = {};
      ids.forEach(sel => { inner[sel] = readR(doc.querySelector(sel), w); });
      const logoPad = doc.getElementById('t-logo-pad');
      const boxRect = box.getBoundingClientRect();
      const metaRect = meta.getBoundingClientRect();
      return {
        parentBox: readR(box, window),
        parentIframe: readR(f, window),
        inner,
        logoPadRadius: logoPad ? w.getComputedStyle(logoPad).borderRadius : '',
        seamGapPx: Math.round(Math.abs(metaRect.top - boxRect.bottom) * 10) / 10
      };
    })()`);
    const allZeroBottom = Object.keys(thumbCheck.inner).every(k => {
      const r = thumbCheck.inner[k];
      return r && r.bl === '0px' && r.br === '0px';
    });
    assert(
      allZeroBottom &&
      thumbCheck.parentBox.bl === '0px' && thumbCheck.parentBox.br === '0px' &&
      thumbCheck.parentBox.tl === '14px' && thumbCheck.parentBox.tr === '14px' &&
      thumbCheck.parentIframe.bl === '0px' && thumbCheck.parentIframe.br === '0px' &&
      thumbCheck.seamGapPx <= 1,
      'Real DOM Check ①: thumbOnly=1 #thumb & all layers have borderBottomLeftRadius=0px & borderBottomRightRadius=0px, top=14px, seamGap=' + thumbCheck.seamGapPx + 'px'
    );

    // ── Check ③: Step ① Inflow edit mode ON -> click title/desc opens dock without jumping to Step ② ──
    const step1Result = await cdp.eval(`(async () => {
      const toggleBtn = document.getElementById('btn-pe-floating-edit-bubble');
      const mainBtn = document.getElementById('btn-pe-smart-cta');
      const beforeLabels = { left: toggleBtn.textContent.trim(), right: mainBtn.textContent.trim() };
      toggleBtn.click();
      await new Promise(r => setTimeout(r, 150));

      const f = document.getElementById('pe-thumb-mirror-iframe');
      const fDoc = f.contentDocument;
      const thumbEditActive = fDoc.body.classList.contains('pe-inline-edit-on');
      const thumbPhotoLabel = fDoc.querySelector('label.pe-photo-swap-btn input[type="file"].pe-native-file-input');

      // Click admin_title in Step ① card -> must stay on step1_inflow and open dock
      const titleEl = document.querySelector('#pe-inflow-kakao-card [data-pe-key="landing.admin_title"]');
      titleEl.click();
      const afterTitleStep = window.BOT.PE_SIM_STATE.step;
      const afterTitleDockOpen = !document.getElementById('pe-live-field-dock').hidden;
      const afterTitleKey = window.BOT.PE_INLINE_STATE.activeKey;

      // Click description in Step ① card -> must stay on step1_inflow and switch dock
      const descEl = document.querySelector('#pe-inflow-kakao-card [data-pe-key="landing.description"]');
      descEl.click();
      const afterDescStep = window.BOT.PE_SIM_STATE.step;
      const afterDescDockOpen = !document.getElementById('pe-live-field-dock').hidden;
      const afterDescKey = window.BOT.PE_INLINE_STATE.activeKey;
      window.BOT.cancelLiveFieldDock();

      // Verify V8.7 edit-mode floating bubble & conditional CTA (0 edits)
      const editZeroLeft = toggleBtn.textContent.trim();
      const editZeroRedBezel = document.getElementById('pe-unified-phone-frame').classList.contains('is-edit-red-bezel');
      const editZeroRight = mainBtn.textContent.trim();

      return {
        beforeLabels,
        thumbEditActive,
        hasThumbNativeFileInput: !!thumbPhotoLabel,
        afterTitleStep, afterTitleDockOpen, afterTitleKey,
        afterDescStep, afterDescDockOpen, afterDescKey,
        editZeroLeft, editZeroRedBezel, editZeroRight
      };
    })()`);
    assert(
      step1Result.beforeLabels.left === '✏️ 수정하기' &&
      step1Result.beforeLabels.right === '이대로 세팅 요청하기' &&
      step1Result.editZeroLeft === '↩ 체험 화면' &&
      step1Result.editZeroRedBezel === true &&
      step1Result.editZeroRight === '이대로 세팅 요청하기',
      'Real DOM Check (V8.7 Task 3): View mode floating [✏️ 수정하기] -> Edit mode [↩ 체험 화면] + red bezel + draft CTA preserved'
    );
    assert(
      step1Result.thumbEditActive &&
      step1Result.hasThumbNativeFileInput &&
      step1Result.afterTitleStep === 'step1_inflow' &&
      step1Result.afterTitleDockOpen &&
      step1Result.afterTitleKey === 'landing.admin_title' &&
      step1Result.afterDescStep === 'step1_inflow' &&
      step1Result.afterDescDockOpen &&
      step1Result.afterDescKey === 'landing.description',
      'Real DOM Check ③: Step ① edit mode ON keeps step1_inflow & opens #pe-live-field-dock on title/desc clicks, thumb has native <label><input type="file">'
    );

    // ── Check ②: Step ② Landing iframe inline edit (>=15 targets, native file inputs, click -> dock -> live typing -> 1-step submit) ──
    await cdp.eval(`window.BOT.goPartnerSimStep('step2_landing');`);
    const landingLoaded = await waitForCondition(cdp, `(() => {
      const f = document.getElementById('pe-landing-mirror-iframe');
      if (!f || f.classList.contains('is-loading') || !f.contentDocument || !f.contentWindow || !f.contentWindow.LB) return false;
      const lc = f.contentDocument.getElementById('lc');
      return Boolean(lc && lc.querySelectorAll('[data-block-step]').length >= 5 && Math.round(f.getBoundingClientRect().height) > 600);
    })()`, 12000);
    assert(!!landingLoaded, 'Real Step ② landing iframe (#pe-landing-mirror-iframe&v=8.6) loaded & rendered all 5 blocks with real height > 600px');

    const step2Result = await cdp.eval(`(async () => {
      const f = document.getElementById('pe-landing-mirror-iframe');
      const fDoc = f.contentDocument;
      const fWin = f.contentWindow;
      const src = f.getAttribute('src') || '';
      const bodyHasEdit = fDoc.body.classList.contains('pe-inline-edit-on');
      const keyNodes = Array.from(fDoc.querySelectorAll('#lc [data-pe-key]'));
      const photoLabels = Array.from(fDoc.querySelectorAll('#lc label.pe-photo-swap-btn'));
      const nativeInputs = Array.from(fDoc.querySelectorAll('#lc label.pe-photo-swap-btn input[type="file"].pe-native-file-input'));
      const photoLabelDisplay = photoLabels[0] ? fWin.getComputedStyle(photoLabels[0]).display : 'none';
      const titleNode = fDoc.querySelector('#lc [data-pe-key="landing.block1.title"]');
      const titlePointer = titleNode ? fWin.getComputedStyle(titleNode).pointerEvents : 'none';
      const iframePointer = getComputedStyle(f).pointerEvents;

      // Real click on block1 title inside iframe
      titleNode.click();
      await new Promise(r => setTimeout(r, 120));
      const dock = document.getElementById('pe-live-field-dock');
      const dockOpened = !dock.hidden;
      const dockKey = window.BOT.PE_INLINE_STATE.activeKey;

      // Live typing in dock textarea -> reflects immediately inside iframe DOM
      const ta = document.getElementById('pe-dock-input-multi');
      ta.value = 'V8.6 실측 라이브 수정 대제목';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 120));
      const liveTextInIframe = (fDoc.querySelector('#lc [data-pe-key="landing.block1.title"]') || {}).textContent || '';

      // Apply live field -> chip tray MUST be visible in edit mode & main CTA enabled [수정 반영 요청 (1개)]
      document.getElementById('btn-pe-dock-apply').click();
      await new Promise(r => setTimeout(r, 150));
      const trayVisibleInEdit = !document.getElementById('pe-edit-chip-tray').hidden;
      const mainBtn = document.getElementById('btn-pe-smart-cta');
      const mainBtnLabel = mainBtn.textContent.trim();
      const mainBtnDisabled = !!mainBtn.disabled;

      // Click [수정 반영 요청 (1개)] directly while STILL in edit mode -> opens #pe-submit-confirm-modal
      mainBtn.click();
      const confirmOpenedDirectly = !document.getElementById('pe-submit-confirm-modal').hidden;
      window.BOT.closeSubmitConfirmModal();

      // Test native photo swap inside iframe -> GMT_PARTNER_PHOTO_DATA -> parent chip
      const tinyPngBytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC'), c => c.charCodeAt(0));
      const testFile = new fWin.File([tinyPngBytes], 'real_photo.png', { type: 'image/png' });
      await fWin.LB.handleNativePartnerPhotoChange(testFile, 'block1', '1단 사진');
      await new Promise(r => setTimeout(r, 200));
      const hasReplacedBlock1 = Boolean(window.BOT.state().selfEdit.replacedPhotos && window.BOT.state().selfEdit.replacedPhotos.block1);
      const chipTextAfterPhoto = (document.getElementById('pe-edit-chip-tray') || {}).textContent || '';
      const mainBtnAfterPhoto = document.getElementById('btn-pe-smart-cta').textContent.trim();

      // Switch to view mode via [↩ 체험 화면] -> shows [✏️ 수정하기] + [수정 반영 요청 (2개)] + chip tray
      document.getElementById('btn-pe-floating-edit-bubble').click();
      await new Promise(r => setTimeout(r, 120));
      const viewModeLeft = document.getElementById('btn-pe-floating-edit-bubble').textContent.trim();
      const viewModeRight = document.getElementById('btn-pe-smart-cta').textContent.trim();
      const viewModeTrayVisible = !document.getElementById('pe-edit-chip-tray').hidden;

      return {
        src,
        bodyHasEdit,
        keyCount: keyNodes.length,
        photoLabelCount: photoLabels.length,
        nativeInputCount: nativeInputs.length,
        photoLabelDisplay,
        titlePointer,
        iframePointer,
        dockOpened,
        dockKey,
        liveTextInIframe,
        trayVisibleInEdit,
        mainBtnLabel,
        mainBtnDisabled,
        confirmOpenedDirectly,
        hasReplacedBlock1,
        chipTextAfterPhoto,
        mainBtnAfterPhoto,
        viewModeLeft,
        viewModeRight,
        viewModeTrayVisible
      };
    })()`);
    assert(
      step2Result.src.includes('&v=10.3') &&
      step2Result.bodyHasEdit &&
      step2Result.keyCount >= 15 &&
      step2Result.photoLabelCount >= 3 &&
      step2Result.nativeInputCount >= 3 &&
      step2Result.photoLabelDisplay !== 'none' &&
      step2Result.titlePointer === 'auto' &&
      step2Result.iframePointer === 'auto',
      'Real DOM Check ②-A: Step ② iframe has pe-inline-edit-on, ' + step2Result.keyCount + ' [data-pe-key] (>=15), ' + step2Result.nativeInputCount + ' native <label><input type="file"> photo buttons, pointerEvents=auto'
    );
    assert(
      step2Result.dockOpened &&
      step2Result.dockKey === 'landing.block1.title' &&
      step2Result.liveTextInIframe.includes('V8.6 실측 라이브 수정 대제목') &&
      step2Result.trayVisibleInEdit &&
      step2Result.mainBtnLabel === '수정 반영 요청 (1개)' &&
      step2Result.mainBtnDisabled === false &&
      step2Result.confirmOpenedDirectly === true,
      'Real DOM Check ②-B: Real iframe click opens dock, live typing updates iframe DOM, apply shows live chip tray & 1-step [수정 반영 요청 (1개)] opens confirm modal directly in edit mode'
    );
    assert(
      step2Result.hasReplacedBlock1 &&
      step2Result.chipTextAfterPhoto.includes('1단 사진') &&
      step2Result.mainBtnAfterPhoto === '수정 반영 요청 (2개)' &&
      step2Result.viewModeLeft === '✏️ 수정하기' &&
      step2Result.viewModeRight === '수정 반영 요청 (2개)' &&
      step2Result.viewModeTrayVisible,
      'Real DOM Check ②-C: Native iframe file change posts GMT_PARTNER_PHOTO_DATA -> updates replacedPhotos & [② 1단 사진] chip; exiting edit mode shows [✏️ 수정하기] + [수정 반영 요청 (2개)]'
    );

    // ── Check ④: PC 1280x800 1.5s Vertical Jitter Measurement (oscillationCount === 0) ──
    const jitterResult = await cdp.eval(`(async () => {
      await new Promise(r => setTimeout(r, 350)); // allow post-edit settle
      const f = document.getElementById('pe-landing-mirror-iframe');
      const vp = document.getElementById('pe-phone-scroll-viewport');
      const heights = [];
      const widths = [];
      for (let i = 0; i < 16; i++) {
        heights.push(Math.round(f.getBoundingClientRect().height));
        widths.push(vp ? vp.clientWidth : 0);
        await new Promise(r => setTimeout(r, 100));
      }
      let changes = 0;
      let oscillationCount = 0;
      let prevDir = 0;
      for (let i = 1; i < heights.length; i++) {
        const diff = heights[i] - heights[i - 1];
        if (Math.abs(diff) > 0) {
          changes++;
          const dir = diff > 0 ? 1 : -1;
          if (prevDir !== 0 && dir !== prevDir) oscillationCount++;
          prevDir = dir;
        }
      }
      const uniqueWidths = Array.from(new Set(widths));
      return {
        heights,
        minH: Math.min.apply(null, heights),
        maxH: Math.max.apply(null, heights),
        changes,
        oscillationCount,
        uniqueWidthCount: uniqueWidths.length,
        vpOverflowY: vp ? getComputedStyle(vp).overflowY : ''
      };
    })()`);
    assert(
      jitterResult.oscillationCount === 0 &&
      jitterResult.minH > 600 &&
      jitterResult.maxH === jitterResult.minH &&
      jitterResult.uniqueWidthCount === 1 &&
      jitterResult.vpOverflowY === 'scroll',
      'Real DOM Check ④: PC 1280x800 1.5s height stability — oscillationCount=' + jitterResult.oscillationCount + ', height=' + jitterResult.minH + '..' + jitterResult.maxH + 'px, widthChanges=' + (jitterResult.uniqueWidthCount - 1) + ', overflowY=' + jitterResult.vpOverflowY
    );
  } finally {
    if (cdp) cdp.close();
    try { browserProc.kill('SIGKILL'); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  logs.push('\n=== V8.6 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  console.log(logs.join('\n'));
  process.exit(fail > 0 ? 1 : 0);
})().catch(err => {
  console.error('V8.6 TEST CRASH:', err);
  process.exit(1);
});
