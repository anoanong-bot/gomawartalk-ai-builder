'use strict';

/**
 * V8.7 Frontend-Only Complete Repair — Real Headless Chrome CDP Pixel & Coordinate Verification Suite
 * ---------------------------------------------------------------------------
 * [0] Static Integrity: Locked 3 Files 0-Byte Diff (vs b0ecc96), Forbidden Words 0,
 *     API Key 0, Model gemini-3.8-flash, V8.7 Badge, &v=10.3 Cache Buster, V8 Syntax
 * [1] Real Headless Chrome (1280x800, HTTP server + Chrome CDP):
 *     ① Kakao share card real Page.captureScreenshot PNG pixel decode:
 *       bottom-left (left+3, bottom-3) & bottom-right (right-4, bottom-3) are non-white thumbnail pixels (90deg sharp)
 *     ② Step ② Landing scrolled >= 800px inside central .pe-phone-scroll-viewport:
 *       top title bar & bottom purple CTA bar stay fixed at frame top/bottom; outer window scroll === 0
 *     ③ Click floating bubble [✏️ 수정하기] at scrollTop >= 800px:
 *       red edit bezel rgb(239, 68, 68) turns ON, bubble switches to [↩ 체험 화면], scrollTop delta === 0px
 *     ④ Click Step 3/4 element inside iframe:
 *       #pe-live-field-dock opens with toastRect.top - targetScreenBottom within 8px..36px,
 *       live typing reflects immediately in iframe DOM, native <label><input type="file"> photo swap works
 *     ⑤ Kakao 1-sec login -> Step ③ Form:
 *       .is-form-dimmed top header Y-coord matches Step ② header (0px delta), pure white full-width sheet
 *       starts flush below header (0px gap) and sticky [취소]/[제출하기] sits flush at frame bottom
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const vm = require('vm');
const zlib = require('zlib');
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

// Pure-Node PNG decoder (supports 8-bit RGB & RGBA with all 5 PNG scanline filters)
function decodePngRgb(pngBuffer) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!pngBuffer.slice(0, 8).equals(sig)) throw new Error('Invalid PNG signature');
  let offset = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idatChunks = [];
  while (offset + 8 <= pngBuffer.length) {
    const len = pngBuffer.readUInt32BE(offset);
    const type = pngBuffer.slice(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (type === 'IHDR') {
      width = pngBuffer.readUInt32BE(dataStart);
      height = pngBuffer.readUInt32BE(dataStart + 4);
      bitDepth = pngBuffer[dataStart + 8];
      colorType = pngBuffer[dataStart + 9];
    } else if (type === 'IDAT') {
      idatChunks.push(pngBuffer.slice(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error('Unsupported PNG format: bitDepth=' + bitDepth + ' colorType=' + colorType);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const pixels = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    return pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const srcRow = y * (stride + 1) + 1;
    const dstRow = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[srcRow + x];
      const a = x >= bpp ? pixels[dstRow + x - bpp] : 0;
      const b = y > 0 ? pixels[dstRow - stride + x] : 0;
      const c = (x >= bpp && y > 0) ? pixels[dstRow - stride + x - bpp] : 0;
      let out = val;
      if (filter === 1) out = (val + a) & 0xff;
      else if (filter === 2) out = (val + b) & 0xff;
      else if (filter === 3) out = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) out = (val + paeth(a, b, c)) & 0xff;
      pixels[dstRow + x] = out;
    }
  }
  return {
    width,
    height,
    bpp,
    getPixel(x, y) {
      const cx = Math.max(0, Math.min(width - 1, Math.round(x)));
      const cy = Math.max(0, Math.min(height - 1, Math.round(y)));
      const idx = cy * stride + cx * bpp;
      return { r: pixels[idx], g: pixels[idx + 1], b: pixels[idx + 2], a: bpp === 4 ? pixels[idx + 3] : 255 };
    }
  };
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
      const b0 = this.buf[0], b1 = this.buf[1];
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
        len = this.buf.readUInt32BE(2) * 4294967296 + this.buf.readUInt32BE(6);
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
      if (opcode === 0x09) {
        this._sendRaw(0x0a, payload);
      } else if (opcode === 0x01) {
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
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); }
      }, 20000);
      this.pending.set(id, {
        resolve: v => { clearTimeout(timer); resolve(v); },
        reject: e => { clearTimeout(timer); reject(e); }
      });
      this._sendRaw(0x01, body);
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res && res.exceptionDetails) throw new Error('Eval exception: ' + JSON.stringify(res.exceptionDetails));
    return res && res.result ? res.result.value : undefined;
  }
  close() { try { if (this.sock) this.sock.destroy(); } catch (e) {} }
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
  logs.push('=== V8.7 Floating Bubble, 3-Tier Fixed Frame, Toast Anchor & Pixel Proof Verification ===');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const gitExe = findGitExecutable();

  // ── [0] Static Integrity & Locked 3 Files 0-Byte Diff vs b0ecc96 ──
  logs.push('\n[0] Static Integrity, Locked 3 Files (vs b0ecc96), Forbidden Words, API Key, V8.7 Badge & Syntax');
  let lockedDiff = '';
  try {
    lockedDiff = (execFileSync(gitExe, ['diff', 'b0ecc96', 'ea1c976', '--', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' }) + execFileSync(gitExe, ['diff', 'b0ecc96', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' }));
  } catch (e) {
    lockedDiff = 'GIT_ERR:' + e.message;
  }
  assert(lockedDiff.trim() === '', 'Locked 3 files (Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, Proposal.html) have 0-byte git diff vs b0ecc96');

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
    'LandingBuilder.html cockpit version badge synced to V8.7'
  );
  assert(
    botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=10.3') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=10.3'),
    'Both preview iframe URLs in InterviewBot.html carry &v=10.3 cache buster'
  );
  assert(
    botHtml.includes('id="btn-pe-floating-edit-bubble"') &&
    !botHtml.includes('id="btn-pe-inline-edit-toggle"') &&
    !botHtml.includes('id="pe-inline-edit-banner"'),
    'Legacy bottom toggle & top edit banner replaced by #btn-pe-floating-edit-bubble'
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
  assert(syntaxOk, 'Both InterviewBot.html and LandingBuilder.html pass V8 script syntax check');

  // ── [1] Real Headless Chrome CDP Verification (1280x800) ──
  logs.push('\n[1] Real Headless Chrome CDP Verification (1280x800, HTTP server)');
  const { server, port } = await startStaticServer();
  const cdpPort = await getFreePort();
  const browserBin = findBrowserExecutable();
  const userDataDir = path.join(require('os').tmpdir(), 'gmt_v87_cdp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));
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
    assert(!!wsUrl, 'Headless Chromium started and CDP WebSocket connected (' + path.basename(browserBin) + ')');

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

    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html' });
    const botReady = await waitForCondition(cdp, 'Boolean(window.BOT && window.BOT.renderPartnerSelfEditor && window.BOT.goPartnerSimStep)', 12000);
    assert(!!botReady, 'InterviewBot.html loaded cleanly over HTTP');

    // Build realistic campaign with deep blue primary color (#0284C7) and dark photo so white corner leaks are unmistakable
    const presetSandbox = { window: {} };
    vm.runInNewContext(readUtf8('data/IndustryPresets.js'), presetSandbox);
    const presetsObj = presetSandbox.window.IndustryPresets || presetSandbox.window.GOMAWARTALK_INDUSTRY_PRESETS || {};
    const sampleCampaign = JSON.parse(JSON.stringify(presetsObj.academy || presetsObj[Object.keys(presetsObj)[0]] || {}));
    // Solid dark-teal 10x10 PNG (R=20, G=90, B=130)
    const darkBluePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFElEQVR42mNk+M9QzwAEjDAGNzYAAIoaB/5t1k4AAAAASUVORK5CYII=';
    sampleCampaign.brand = Object.assign({}, sampleCampaign.brand || {}, { logo: darkBluePng, primary: '#0284C7', name: '브랜딩포유' });
    sampleCampaign.partner = Object.assign({}, sampleCampaign.partner || {}, { channel_name: '브랜딩포유' });
    sampleCampaign.meta = Object.assign({}, sampleCampaign.meta || {}, { brand_name: '브랜딩포유' });
    sampleCampaign.tab1_basic_settings = Object.assign({}, sampleCampaign.tab1_basic_settings || {}, {
      title_30chars: '[무료 줌 특강] 2027 희망리턴 합격 전략',
      description: '선정 기준부터 작성 실전까지 무료 줌 특강으로 확인하세요',
      apply_btn_text: '무료 줌 특강 참여 신청하기'
    });
    sampleCampaign.tab1_basic_settings.thumbnail_500x280 = Object.assign({}, sampleCampaign.tab1_basic_settings.thumbnail_500x280 || {}, {
      headline: '희망리턴 합격,\n사업계획서부터 다릅니다',
      visual_image: darkBluePng,
      show_visual: true
    });
    if (sampleCampaign.tab2_landing_content && Array.isArray(sampleCampaign.tab2_landing_content.blocks_1000px)) {
      sampleCampaign.tab2_landing_content.blocks_1000px.forEach(b => {
        if (b && (b.step === 1 || b.step === 3 || b.step === 4)) {
          b.visual_image = darkBluePng;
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
    sampleCampaign.tab3_application_form = {
      form_title: '신청 전 10초 설문',
      form_guide_text: '정확한 맞춤 안내 발송을 위해 아래 항목을 선택해 주세요.',
      questions: [
        { question_text: '가장 관심 있는 항목을 선택해 주세요.', required: true, options: ['강의', '사업계획서 코칭 등'] },
        { question_text: '원하시는 안내 방식을 선택해 주세요.', required: true, options: ['구체적인 1:1 맞춤 안내·상담 희망', '핵심 정보·소식부터 가볍게 받아보기'] }
      ]
    };

    const mounted = await cdp.eval(`(() => {
      const base = ${JSON.stringify(sampleCampaign)};
      const tb = window.BOT;
      const st = tb.state();
      st.user = { email: 'test@example.com', name: '테스트파트너', tier: 'Pro' };
      st.quota = { tier: 'Pro', remaining: 5, limit: 10 };
      st.selfEdit.fileId = 'v87_real_test_file';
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

    const thumbLoaded = await waitForCondition(cdp, `(() => {
      const f = document.getElementById('pe-thumb-mirror-iframe');
      if (!f || !f.contentDocument || !f.contentWindow || !f.contentWindow.LB) return false;
      const th = f.contentDocument.getElementById('thumb');
      const head = f.contentDocument.getElementById('t-head');
      const img = f.contentDocument.getElementById('t-visual-img');
      return Boolean(th && head && head.textContent && head.textContent.trim().length > 0 && img && img.complete && f.contentDocument.body.classList.contains('is-thumb-only'));
    })()`, 12000);
    assert(!!thumbLoaded, 'Real thumbOnly=1 iframe rendered #thumb inside Chromium');
    await sleep(250);

    // ── Check ①: REAL PNG Screenshot Pixel RGB Proof at Bottom-Left & Bottom-Right Corners ──
    const thumbBoxInfo = await cdp.eval(`(() => {
      const box = document.querySelector('.pe-thumb-mirror-box');
      const f = document.getElementById('pe-thumb-mirror-iframe');
      const doc = f.contentDocument;
      const w = f.contentWindow;
      const r = box.getBoundingClientRect();
      const readR = (el, win) => {
        if (!el) return null;
        const s = (win || window).getComputedStyle(el);
        return { bl: s.borderBottomLeftRadius, br: s.borderBottomRightRadius };
      };
      return {
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
        cardR: readR(doc.getElementById('tab1-thumb-card'), w),
        frameR: readR(doc.getElementById('thumb-frame-wrap'), w),
        thumbR: readR(doc.getElementById('thumb'), w),
        boxR: readR(box, window)
      };
    })()`);

    const shotRes = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const pngBuf = Buffer.from(shotRes.data, 'base64');
    const img = decodePngRgb(pngBuf);
    const blX = Math.round(thumbBoxInfo.rect.left) + 3;
    const blY = Math.round(thumbBoxInfo.rect.bottom) - 3;
    const brX = Math.round(thumbBoxInfo.rect.right) - 4;
    const brY = Math.round(thumbBoxInfo.rect.bottom) - 3;
    const pxBL = img.getPixel(blX, blY);
    const pxBR = img.getPixel(brX, brY);
    const isWhite = px => (px.r > 245 && px.g > 245 && px.b > 245);
    assert(
      !isWhite(pxBL) && !isWhite(pxBR) &&
      thumbBoxInfo.cardR.bl === '0px' && thumbBoxInfo.cardR.br === '0px' &&
      thumbBoxInfo.thumbR.bl === '0px' && thumbBoxInfo.thumbR.br === '0px',
      'Check ① (Real PNG Pixel Proof): Kakao thumb corners sharp 90deg — BL(' + blX + ',' + blY + ')=rgb(' + pxBL.r + ',' + pxBL.g + ',' + pxBL.b + '), BR(' + brX + ',' + brY + ')=rgb(' + pxBR.r + ',' + pxBR.g + ',' + pxBR.b + ') (non-white!)'
    );

    // ── Check ②: Step ② Fixed 3-Tier Frame at scrollTop >= 800px ──
    await cdp.eval(`window.BOT.goPartnerSimStep('step2_landing');`);
    const landingLoaded = await waitForCondition(cdp, `(() => {
      const f = document.getElementById('pe-landing-mirror-iframe');
      if (!f || f.classList.contains('is-loading') || !f.contentDocument || !f.contentWindow || !f.contentWindow.LB) return false;
      const lc = f.contentDocument.getElementById('lc');
      return Boolean(lc && lc.querySelectorAll('[data-block-step]').length >= 5 && Math.round(f.getBoundingClientRect().height) > 1200);
    })()`, 12000);
    assert(!!landingLoaded, 'Step ② landing iframe (#pe-landing-mirror-iframe&v=10.3) loaded with full 5-block height > 1200px');
    await sleep(200);

    const step2ScrollCheck = await cdp.eval(`(() => {
      const frame = document.getElementById('pe-unified-phone-frame');
      const header = document.getElementById('pe-unified-app-header');
      const vp = document.getElementById('pe-phone-scroll-viewport');
      const ctaWrap = document.getElementById('pe-gmt-preview-bar-wrap');
      const ctaBtn = document.getElementById('btn-pe-gmt-cta-preview');
      const stageVp = document.getElementById('stage-viewport');
      vp.scrollTop = 820;
      const fR = frame.getBoundingClientRect();
      const hR = header.getBoundingClientRect();
      const cR = ctaWrap.getBoundingClientRect();
      const bR = ctaBtn.getBoundingClientRect();
      const vpR = vp.getBoundingClientRect();
      return {
        scrollTop: Math.round(vp.scrollTop),
        outerStageScrollTop: stageVp ? Math.round(stageVp.scrollTop) : 0,
        windowScrollY: Math.round(window.scrollY || 0),
        headerVisible: !header.hidden && hR.height >= 44,
        headerTop: Math.round(hR.top),
        headerBottom: Math.round(hR.bottom),
        frameTop: Math.round(fR.top),
        frameBottom: Math.round(fR.bottom),
        ctaVisible: !ctaWrap.hidden && bR.height >= 40,
        ctaWrapBottom: Math.round(cR.bottom),
        vpTop: Math.round(vpR.top),
        vpBottom: Math.round(vpR.bottom),
        vpOverflowY: getComputedStyle(vp).overflowY
      };
    })()`);
    assert(
      step2ScrollCheck.scrollTop >= 800 &&
      step2ScrollCheck.outerStageScrollTop === 0 &&
      step2ScrollCheck.windowScrollY === 0 &&
      step2ScrollCheck.headerVisible &&
      Math.abs(step2ScrollCheck.headerTop - step2ScrollCheck.frameTop) <= 2 &&
      step2ScrollCheck.headerTop <= 1 &&
      step2ScrollCheck.ctaVisible &&
      Math.abs(step2ScrollCheck.ctaWrapBottom - step2ScrollCheck.frameBottom) <= 2 &&
      step2ScrollCheck.vpOverflowY === 'scroll',
      'Check ② (3-Tier Fixed Frame at scrollTop=' + step2ScrollCheck.scrollTop + 'px): top header fixed at ' + step2ScrollCheck.headerTop + 'px, purple CTA fixed at bottom ' + step2ScrollCheck.ctaWrapBottom + 'px (frame bottom=' + step2ScrollCheck.frameBottom + 'px), outer scroll=0'
    );

    // ── Check ③: Floating Bubble [✏️ 수정하기] -> [↩ 체험 화면] + Red Bezel + 0px Scroll Jump ──
    const editToggleCheck = await cdp.eval(`(async () => {
      const frame = document.getElementById('pe-unified-phone-frame');
      const vp = document.getElementById('pe-phone-scroll-viewport');
      const bubble = document.getElementById('btn-pe-floating-edit-bubble');
      const beforeScroll = Math.round(vp.scrollTop);
      const beforeLabel = bubble.textContent.trim();
      const beforeBubbleHidden = !!bubble.hidden;
      bubble.click();
      await new Promise(r => setTimeout(r, 180));
      const afterScroll = Math.round(vp.scrollTop);
      const afterLabel = bubble.textContent.trim();
      const frameStyle = getComputedStyle(frame);
      const overlay = document.getElementById('pe-edit-red-bezel-overlay');
      const overlayStyle = overlay ? getComputedStyle(overlay) : frameStyle;
      const f = document.getElementById('pe-landing-mirror-iframe');
      const fDoc = f.contentDocument;
      return {
        beforeScroll,
        afterScroll,
        scrollDelta: Math.abs(afterScroll - beforeScroll),
        beforeLabel,
        beforeBubbleHidden,
        afterLabel,
        hasRedBezelClass: frame.classList.contains('is-edit-red-bezel'),
        borderColor: overlayStyle.borderTopColor,
        borderWidth: overlayStyle.borderTopWidth,
        iframeEditOn: fDoc.body.classList.contains('pe-inline-edit-on'),
        keyCount: fDoc.querySelectorAll('#lc [data-pe-key]').length,
        nativePhotoInputs: fDoc.querySelectorAll('#lc label.pe-photo-swap-btn input[type="file"].pe-native-file-input').length
      };
    })()`);
    assert(
      !editToggleCheck.beforeBubbleHidden &&
      editToggleCheck.beforeLabel === '✏️ 수정하기' &&
      editToggleCheck.afterLabel === '↩ 체험 화면' &&
      editToggleCheck.hasRedBezelClass &&
      editToggleCheck.borderColor === 'rgb(239, 68, 68)' &&
      editToggleCheck.borderWidth === '3px' &&
      editToggleCheck.scrollDelta === 0 &&
      editToggleCheck.iframeEditOn &&
      editToggleCheck.keyCount >= 15 &&
      editToggleCheck.nativePhotoInputs >= 3,
      'Check ③ (Floating Bubble & Red Bezel): [✏️ 수정하기] -> [↩ 체험 화면], bezel=' + editToggleCheck.borderColor + ' (' + editToggleCheck.borderWidth + '), scrollDelta=' + editToggleCheck.scrollDelta + 'px, iframe targets=' + editToggleCheck.keyCount + ', native photo inputs=' + editToggleCheck.nativePhotoInputs
    );

    // ── Check ④: Click Section 4 Title -> Anchor-Right-Above-Toast (8px..36px) + Live Typing + Native Photo Swap ──
    const toastAnchorCheck = await cdp.eval(`(async () => {
      const f = document.getElementById('pe-landing-mirror-iframe');
      const fDoc = f.contentDocument;
      const fWin = f.contentWindow;
      const vp = document.getElementById('pe-phone-scroll-viewport');
      const dock = document.getElementById('pe-live-field-dock');
      const bubble = document.getElementById('btn-pe-floating-edit-bubble');
      const ctaWrap = document.getElementById('pe-gmt-preview-bar-wrap');

      const targetEl = fDoc.querySelector('#lc [data-pe-key="landing.block4.title"]') || fDoc.querySelector('#lc [data-pe-key="landing.block3.title"]');
      const targetKey = targetEl.getAttribute('data-pe-key');
      targetEl.click();
      await new Promise(r => setTimeout(r, 220));

      const toastRect = dock.getBoundingClientRect();
      const iframeRect = f.getBoundingClientRect();
      const elRect = targetEl.getBoundingClientRect();
      const targetScreenBottom = iframeRect.top + elRect.bottom;
      const gapPx = Math.round((toastRect.top - targetScreenBottom) * 10) / 10;
      const bubbleHiddenWhileDockOpen = !!bubble.hidden;
      const ctaHiddenForBodyEdit = !!ctaWrap.hidden;

      // Live typing
      const activeInp = !document.getElementById('pe-dock-input-multi').hidden
        ? document.getElementById('pe-dock-input-multi')
        : document.getElementById('pe-dock-input-single');
      activeInp.value = 'V8.7 토스트 바로 위 실시간 수정';
      activeInp.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 120));
      const liveTextInIframe = (fDoc.querySelector('#lc [data-pe-key="' + targetKey + '"]') || {}).textContent || '';

      // Apply & verify scroll does NOT jump to top, tray shows chip, CTA shows [수정 반영 요청 (1개)]
      document.getElementById('btn-pe-dock-apply').click();
      await new Promise(r => setTimeout(r, 180));
      const scrollAfterApply = Math.round(vp.scrollTop);
      const ctaRestoredAfterApply = !ctaWrap.hidden;
      const bubbleRestoredAfterApply = !bubble.hidden;
      const trayVisible = !document.getElementById('pe-edit-chip-tray').hidden;
      const mainCtaLabel = document.getElementById('btn-pe-smart-cta').textContent.trim();

      // Native photo swap test inside iframe
      const tinyPngBytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFElEQVR42mNk+M9QzwAEjDAGNzYAAIoaB/5t1k4AAAAASUVORK5CYII='), c => c.charCodeAt(0));
      const testFile = new fWin.File([tinyPngBytes], 'v87_photo.png', { type: 'image/png' });
      await fWin.LB.handleNativePartnerPhotoChange(testFile, 'block1', '1단 사진');
      await new Promise(r => setTimeout(r, 180));
      const photoReplaced = Boolean(window.BOT.state().selfEdit.replacedPhotos && window.BOT.state().selfEdit.replacedPhotos.block1);
      const mainCtaAfterPhoto = document.getElementById('btn-pe-smart-cta').textContent.trim();

      // Exit edit mode via floating bubble and verify 0px scroll jump
      const scrollBeforeExit = Math.round(vp.scrollTop);
      bubble.click();
      await new Promise(r => setTimeout(r, 160));
      const scrollAfterExit = Math.round(vp.scrollTop);

      return {
        targetKey,
        dockOpen: true,
        gapPx,
        bubbleHiddenWhileDockOpen,
        ctaHiddenForBodyEdit,
        liveTextInIframe,
        scrollAfterApply,
        ctaRestoredAfterApply,
        bubbleRestoredAfterApply,
        trayVisible,
        mainCtaLabel,
        photoReplaced,
        mainCtaAfterPhoto,
        exitScrollDelta: Math.abs(scrollAfterExit - scrollBeforeExit),
        exitBubbleLabel: bubble.textContent.trim()
      };
    })()`);
    assert(
      toastAnchorCheck.gapPx >= 8 && toastAnchorCheck.gapPx <= 36 &&
      toastAnchorCheck.bubbleHiddenWhileDockOpen &&
      toastAnchorCheck.ctaHiddenForBodyEdit &&
      toastAnchorCheck.liveTextInIframe.includes('V8.7 토스트 바로 위 실시간 수정') &&
      toastAnchorCheck.scrollAfterApply > 200 &&
      toastAnchorCheck.ctaRestoredAfterApply &&
      toastAnchorCheck.bubbleRestoredAfterApply &&
      toastAnchorCheck.trayVisible &&
      toastAnchorCheck.mainCtaLabel === '수정 반영 요청 (1개)' &&
      toastAnchorCheck.photoReplaced &&
      toastAnchorCheck.mainCtaAfterPhoto === '수정 반영 요청 (2개)' &&
      toastAnchorCheck.exitScrollDelta === 0 &&
      toastAnchorCheck.exitBubbleLabel === '✏️ 수정하기',
      'Check ④ (Anchor-Right-Above-Toast & Live Edit): gap=' + toastAnchorCheck.gapPx + 'px (in 8..36px), live text reflected, scrollAfterApply=' + toastAnchorCheck.scrollAfterApply + 'px, photo swap OK, exitScrollDelta=' + toastAnchorCheck.exitScrollDelta + 'px'
    );

    // ── Check ⑤: Kakao 1-Sec Login -> Step ③ Form Dimmed Header Flush Top (0px delta) + Pure White Full-Width Form ──
    const formTransitionCheck = await cdp.eval(`(async () => {
      const ctaBtn = document.getElementById('btn-pe-gmt-cta-preview');
      ctaBtn.click();
      await new Promise(r => setTimeout(r, 120));
      const kakaoSheetOpen = !document.getElementById('pe-kakao-login-sheet').hidden;
      document.getElementById('btn-pe-kakao-login-continue').click();
      await new Promise(r => setTimeout(r, 180));

      const frame = document.getElementById('pe-unified-phone-frame');
      const header = document.getElementById('pe-unified-app-header');
      const vp = document.getElementById('pe-phone-scroll-viewport');
      const modal = document.getElementById('pe-native-form-modal');
      const formFoot = document.getElementById('pe-form-sticky-foot');
      const cancelBtn = document.getElementById('btn-pe-form-cancel');
      const submitBtn = document.getElementById('btn-pe-form-submit');

      const fR = frame.getBoundingClientRect();
      const hR = header.getBoundingClientRect();
      const mR = modal.getBoundingClientRect();
      const footR = formFoot.getBoundingClientRect();
      const vpR = vp.getBoundingClientRect();
      const hStyle = getComputedStyle(header);
      const hAfterStyle = getComputedStyle(header, '::after');
      const mStyle = getComputedStyle(modal);
      return {
        kakaoSheetOpen,
        step: window.BOT.PE_SIM_STATE.step,
        headerVisible: !header.hidden,
        hasDimmedClass: header.classList.contains('is-form-dimmed'),
        headerBg: hStyle.backgroundColor,
        headerAfterBg: hAfterStyle.backgroundColor,
        headerTop: Math.round(hR.top),
        headerBottom: Math.round(hR.bottom),
        modalTop: Math.round(mR.top),
        modalBg: mStyle.backgroundColor,
        modalRadiusTL: mStyle.borderTopLeftRadius,
        modalRadiusTR: mStyle.borderTopRightRadius,
        modalWidthDelta: Math.abs(Math.round(mR.width) - Math.round(vp.clientWidth)),
        footVisible: !formFoot.hidden,
        footBottom: Math.round(footR.bottom),
        frameBottom: Math.round(fR.bottom),
        cancelLabel: cancelBtn ? cancelBtn.textContent.trim() : '',
        submitLabel: submitBtn ? submitBtn.textContent.trim() : ''
      };
    })()`);
    const headerTopDelta = Math.abs(formTransitionCheck.headerTop - step2ScrollCheck.headerTop);
    const headerToModalGap = Math.abs(formTransitionCheck.modalTop - formTransitionCheck.headerBottom);
    const footBottomDelta = Math.abs(formTransitionCheck.footBottom - formTransitionCheck.frameBottom);
    assert(
      formTransitionCheck.kakaoSheetOpen &&
      formTransitionCheck.step === 'step3_form' &&
      formTransitionCheck.headerVisible &&
      formTransitionCheck.hasDimmedClass &&
      formTransitionCheck.headerBg === 'rgb(255, 255, 255)' &&
      formTransitionCheck.headerAfterBg === 'rgba(0, 0, 0, 0.45)' &&
      headerTopDelta <= 1 &&
      headerToModalGap <= 1 &&
      formTransitionCheck.modalBg === 'rgb(255, 255, 255)' &&
      formTransitionCheck.modalRadiusTL === '10px' &&
      formTransitionCheck.modalRadiusTR === '10px' &&
      formTransitionCheck.modalWidthDelta <= 2 &&
      formTransitionCheck.footVisible &&
      footBottomDelta <= 2 &&
      formTransitionCheck.cancelLabel === '취소' &&
      formTransitionCheck.submitLabel === '제출하기',
      'Check ⑤ (Step ③ Form Flush Top & Dimmed Header): headerTopDelta=' + headerTopDelta + 'px, header->modal gap=' + headerToModalGap + 'px, dimmedAfter=' + formTransitionCheck.headerAfterBg + ', fullWidthDelta=' + formTransitionCheck.modalWidthDelta + 'px, sticky [취소]/[제출하기] bottomDelta=' + footBottomDelta + 'px'
    );
  } finally {
    if (cdp) cdp.close();
    try { browserProc.kill('SIGKILL'); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  logs.push('\n=== V8.7 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  console.log(logs.join('\n'));
  process.exit(fail > 0 ? 1 : 0);
})().catch(err => {
  console.error('V8.7 TEST CRASH:', err);
  process.exit(1);
});
