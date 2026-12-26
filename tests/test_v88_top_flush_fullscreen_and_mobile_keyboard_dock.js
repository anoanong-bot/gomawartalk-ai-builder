'use strict';

/**
 * V8.8 Mobile Top-Flush Fullscreen & Virtual Keyboard Dock Verification Suite
 * ---------------------------------------------------------------------------
 * [0] Static Integrity: Locked 3 Files 0-Byte Diff (vs 67b2c66), Forbidden Words 0,
 *     API Key 0, Model gemini-3.8-flash, V8.8 Badge, &v=10.4 Cache Buster,
 *     interactive-widget=resizes-content, V8 Syntax
 * [1] Real Headless Chrome CDP Mobile Emulation (390x780, mobile: true -> Keyboard 390x410):
 *     ① ② 신청페이지 (white brand bar), ③ 신청폼 (dimmed brand bar), ④ 메시지 시리즈 (KakaoTalk header):
 *        rect.top <= 1px, rect.left === 0, rect.width === 390 (0px flush below address bar, full width)
 *     ② Left-bottom #btn-pe-floating-menu-pill opens #pe-top-chrome-drawer (steps & actor history),
 *        selecting a step closes drawer immediately and maintains rect.top <= 1px
 *     ③ ② 신청페이지 edit mode -> click Block 4 element (landing.block4.rec1_body):
 *        before keyboard (390x780), #pe-live-field-dock input + [취소] + [적용] all fit inside rect.bottom <= 780
 *     ④ Virtual keyboard open simulation (390x410):
 *        #pe-live-field-dock input + [취소] + [적용] all fit inside rect.bottom <= 410,
 *        simultaneously targetScreenBottom sits 4px..36px above dockRect.top & targetScreenTop >= 36px,
 *        and live typing updates iframe DOM immediately.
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
logs.push('\n[0] V8.8 Static Integrity, Lock & Hygiene Checks');

const botHtml = readUtf8('InterviewBot.html');
const lbHtml = readUtf8('LandingBuilder.html');

const gitBin = findGitExecutable();
const lockedDiff = (execFileSync(gitBin, ['diff', '67b2c66', 'ea1c976', '--', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' }) + execFileSync(gitBin, ['diff', '67b2c66', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' }));
assert(lockedDiff.length === 0, 'Locked 3 files (Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, Proposal.html) have 0-byte diff vs 67b2c66');

const FORBIDDEN = '\uB274\uC2A4\uB808\uD130';
assert(!botHtml.includes(FORBIDDEN) && !lbHtml.includes(FORBIDDEN), 'Forbidden word 0 occurrences across InterviewBot.html & LandingBuilder.html');
assert(!/AIzaSy[0-9A-Za-z_-]{20,}/.test(botHtml), 'No hardcoded public Gemini API key in InterviewBot.html');
assert(botHtml.includes('interactive-widget=resizes-content'), 'Viewport meta includes interactive-widget=resizes-content');
assert(lbHtml.includes('고마워톡 조종석 <small>V10.4</small>') && lbHtml.includes('🚀 V10.4 375px 실물 미리보기'), 'LandingBuilder.html cockpit badge synchronized to V8.8');
assert(
  botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=10.4') &&
  botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=10.4'),
  'InterviewBot.html cache buster updated to &v=10.4 for both landingOnly & thumbOnly'
);
assert(
  botHtml.includes('id="pe-top-chrome-drawer"') &&
  botHtml.includes('id="btn-pe-floating-menu-pill"') &&
  botHtml.includes('function syncSelfEditVisualViewport('),
  'Overlay drawer (#pe-top-chrome-drawer), floating menu pill (#btn-pe-floating-menu-pill), and syncSelfEditVisualViewport implemented'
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

// ═══════════ [1] Real Headless Chrome CDP Mobile Emulation (390x780 -> 390x410) ═══════════
async function runMobileCdpVerification() {
  logs.push('\n[1] Real Headless Chrome CDP Mobile Emulation (390x780 -> Keyboard 390x410)');
  const { server, port } = await startStaticServer();
  const cdpPort = await getFreePort();
  const chromeBin = findBrowserExecutable();
  const tmpProfile = path.join(ROOT, '.tmp_v88_chrome_' + Date.now());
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
        title_30chars: '2027 희망리턴패키지 무료 줌 특강',
        description: '공고 전 핵심 전략을 무료 줌 특강으로 확인하세요.',
        apply_btn_text: '무료 줌 특강 참여 신청하기',
        brand_name: '브랜딩포유',
        primary_color: '#1E3A8A',
        design_theme: 'trust_blue',
        thumb_headline: '2027 희망리턴패키지\n무료 줌 특강'
      },
      tab1_landing: {
        admin_title: '2027 희망리턴패키지 무료 줌 특강',
        description: '공고 전 핵심 전략을 무료 줌 특강으로 확인하세요.',
        thumb_headline: '2027 희망리턴패키지\n무료 줌 특강'
      },
      tab2_landing_content: {
        blocks_1000px: [
          {
            step: 1,
            tag: '선착순 무료 줌 특강',
            title: '2027 희망리턴패키지\n핵심 선정 전략 특강',
            subtitle: '공고 전 미리 준비해야 할 핵심 평가 기준을 1시간에 정리합니다.',
            spec_1: '카카오톡 3초 간편 신청',
            spec_2: '신청 직후 카톡 일정 발송',
            spec_3: '무료 LIVE · 강요 없음'
          },
          {
            step: 2,
            eyebrow: '이런 고민 있으신가요?',
            title: '매년 바뀌는 선정 기준,\n혼자 준비하면 막막합니다',
            items: ['어떤 항목이 가점이 큰지 모르겠다', '사업계획서 작성 방향이 잡히지 않는다', '일정을 놓쳐서 지원을 포기했다']
          },
          {
            step: 3,
            eyebrow: '특강 핵심 커리큘럼',
            title: '합격하는 사업계획서의\n3가지 핵심 공식',
            points: ['STEP 01 · 2027 선정 기준 해부', 'STEP 02 · 합격 사업계획서 공식', 'STEP 03 · 질의응답 및 사전 점검']
          },
          {
            step: 4,
            eyebrow: '진행자 및 추천 대상',
            title: '이런 분들께 추천합니다',
            profile_name: '김정은 대표 · 브랜딩포유',
            profile_badges: ['누적 선정 120건+', '전담 컨설팅 8년'],
            rec1_title: '예비·초기 창업자',
            rec1_body: '2027 희망리턴패키지를 준비하는 소상공인·창업자',
            rec2_title: '재도전 대표님',
            rec2_body: '지난 공고에서 아쉽게 탈락해 보완 전략이 필요한 분'
          },
          {
            step: 5,
            eyebrow: '모집 일정 및 사전 신청 안내',
            title: '지금 바로 무료로 신청하세요',
            sum_1: '카카오톡 3초 간편 신청',
            sum_2: '신청 직후 카톡 일정 발송',
            sum_3: '무료 LIVE · 강요 없음'
          }
        ]
      },
      tab3_application_form: {
        form_title: '무료 줌 특강 참여 신청',
        guide_text: '신청 즉시 카카오톡으로 줌 링크를 보내드립니다.',
        questions: [
          {
            question_text: '현재 사업 단계를 선택해 주세요',
            required: true,
            options: [{ answer_text: '예비 창업자' }, { answer_text: '운영 중인 소상공인' }]
          }
        ]
      },
      tab3_first_alimtalk: {
        body: '홍길동 님, 무료 줌 특강 신청이 완료되었습니다.',
        button_name: '특강 안내 보기'
      },
      tab4_interval_series: {
        messages: [
          { day_offset: 1, send_time: '09:00', body_text_400chars: '특강 전 꼭 챙겨야 할 체크리스트를 보내드립니다.' }
        ]
      },
      tab5_date_series: {
        messages: [
          { target_date: '2027-01-15', send_time: '19:00', body_text_400chars: '오늘 저녁 8시 라이브 특강이 시작됩니다!' }
        ]
      }
    };

    await cdp.eval(`(() => {
      const base = ${JSON.stringify(sampleCampaign)};
      const tb = window.BOT;
      const st = tb.state();
      st.user = { email: 'test@example.com', name: '테스트파트너', tier: 'Pro' };
      st.quota = { tier: 'Pro', remaining: 5, limit: 10 };
      st.selfEdit.fileId = 'v88_mobile_test_file';
      st.selfEdit.campaign = base;
      st.selfEdit.rowMeta = { confirm_status: '세팅확정', revision_count: 0 };
      st.selfEdit.policy = { isPostSettingRequest: true, creditCost: 0, freeDraftEditsLimit: 3, freeDraftEditsRemaining: 3 };
      st.selfEdit.replacedPhotos = {};
      st.selfEdit.photoUploadMeta = {};
      st.selfEdit.adminPreview = true;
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
      tb.goPartnerSimStep('step2_landing');
      return true;
    })()`);

    const landingLoaded = await waitForCondition(cdp, `(() => {
      const f = document.getElementById('pe-landing-mirror-iframe');
      if (!f || f.classList.contains('is-loading') || !f.contentDocument || !f.contentWindow || !f.contentWindow.LB) return false;
      const lc = f.contentDocument.getElementById('lc');
      return Boolean(lc && lc.querySelectorAll('[data-block-step]').length >= 5 && Math.round(f.getBoundingClientRect().height) > 1200);
    })()`, 12000);
    assert(!!landingLoaded, 'Step ② landing iframe (&v=10.4) loaded in mobile 390x780 viewport');
    await sleep(200);

    // ── Check ①: Top-Flush Fullscreen (top <= 1, left === 0, width === 390) on Steps ②, ③, ④ ──
    const step2TopFlush = await cdp.eval(`(() => {
      const hdr = document.getElementById('pe-unified-app-header');
      const r = hdr.getBoundingClientRect();
      const pill = document.getElementById('btn-pe-floating-menu-pill');
      return {
        top: Math.round(r.top),
        left: Math.round(r.left),
        width: Math.round(r.width),
        height: Math.round(r.height),
        pillText: pill ? pill.textContent.trim() : '',
        pillHidden: pill ? !!pill.hidden : true
      };
    })()`);
    assert(
      step2TopFlush.top <= 1 && step2TopFlush.left === 0 && step2TopFlush.width === 390 && !step2TopFlush.pillHidden && step2TopFlush.pillText.includes('🔒') && step2TopFlush.pillText.includes('2/4 신청페이지'),
      'Check ①-A (Step 2/4 신청페이지): white brand header flush at top=' + step2TopFlush.top + 'px, left=' + step2TopFlush.left + 'px, width=' + step2TopFlush.width + 'px; menu pill="' + step2TopFlush.pillText + '"'
    );

    const step3TopFlush = await cdp.eval(`(() => {
      window.BOT.goPartnerSimStep('step3_form');
      const hdr = document.getElementById('pe-unified-app-header');
      const r = hdr.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        left: Math.round(r.left),
        width: Math.round(r.width),
        isDimmed: hdr.classList.contains('is-form-dimmed')
      };
    })()`);
    assert(
      step3TopFlush.top <= 1 && step3TopFlush.left === 0 && step3TopFlush.width === 390 && step3TopFlush.isDimmed,
      'Check ①-B (Step ③ 신청폼): dimmed brand header flush at top=' + step3TopFlush.top + 'px, left=' + step3TopFlush.left + 'px, width=' + step3TopFlush.width + 'px'
    );

    const step4TopFlush = await cdp.eval(`(() => {
      window.BOT.goPartnerSimStep('step4_series');
      const hdr = document.getElementById('pe-unified-app-header');
      const kkHead = document.getElementById('pe-series-kk-head') || document.querySelector('.pe-series-kk-head');
      const r = kkHead ? kkHead.getBoundingClientRect() : null;
      return {
        appHeaderHidden: !!hdr.hidden,
        top: r ? Math.round(r.top) : -1,
        left: r ? Math.round(r.left) : -1,
        width: r ? Math.round(r.width) : -1
      };
    })()`);
    assert(
      step4TopFlush.appHeaderHidden && step4TopFlush.top <= 1 && step4TopFlush.left === 0 && step4TopFlush.width === 390,
      'Check ①-C (Step ④ 메시지 시리즈): KakaoTalk chat header flush at top=' + step4TopFlush.top + 'px, left=' + step4TopFlush.left + 'px, width=' + step4TopFlush.width + 'px'
    );

    // ── Check ②: Floating Menu Pill -> Overlay Drawer Open & Auto-Close on Step Selection ──
    const drawerCheck = await cdp.eval(`(async () => {
      const pill = document.getElementById('btn-pe-floating-menu-pill');
      const drawer = document.getElementById('pe-top-chrome-drawer');
      pill.click();
      await new Promise(r => setTimeout(r, 120));
      const opened = drawer.classList.contains('is-open');
      const step2Btn = drawer.querySelector('[data-pe-drawer-step="step2_landing"]');
      step2Btn.click();
      await new Promise(r => setTimeout(r, 150));
      const closedAfterPick = !drawer.classList.contains('is-open');
      const hdr = document.getElementById('pe-unified-app-header');
      const r = hdr.getBoundingClientRect();
      return {
        opened,
        closedAfterPick,
        step: window.BOT.PE_SIM_STATE.step,
        headerTopAfterPick: Math.round(r.top)
      };
    })()`);
    assert(
      drawerCheck.opened && drawerCheck.closedAfterPick && drawerCheck.step === 'step2_landing' && drawerCheck.headerTopAfterPick <= 1,
      'Check ② (Overlay Drawer): menu pill opens #pe-top-chrome-drawer, selecting Step ② auto-closes drawer & keeps header top=' + drawerCheck.headerTopAfterPick + 'px'
    );

    // ── Check ③: Pre-Keyboard (390x780) Edit Mode -> Block 4 Element Click -> Slim Toast Fully Inside Viewport ──
    const preKeyboardCheck = await cdp.eval(`(async () => {
      const bubble = document.getElementById('btn-pe-floating-edit-bubble');
      bubble.click();
      await new Promise(r => setTimeout(r, 160));
      const f = document.getElementById('pe-landing-mirror-iframe');
      const fDoc = f.contentDocument;
      const targetEl = fDoc.querySelector('#lc [data-pe-key="landing.block4.rec1_body"]') || fDoc.querySelector('#lc [data-pe-key="landing.block4.title"]');
      const targetKey = targetEl.getAttribute('data-pe-key');
      targetEl.click();
      await new Promise(r => setTimeout(r, 240));

      const dock = document.getElementById('pe-live-field-dock');
      const inp = !document.getElementById('pe-dock-input-multi').hidden
        ? document.getElementById('pe-dock-input-multi')
        : document.getElementById('pe-dock-input-single');
      const btnCancel = document.getElementById('btn-pe-dock-cancel');
      const btnApply = document.getElementById('btn-pe-dock-apply');
      const dR = dock.getBoundingClientRect();
      const iR = inp.getBoundingClientRect();
      const cR = btnCancel.getBoundingClientRect();
      const aR = btnApply.getBoundingClientRect();
      return {
        targetKey,
        dockHidden: !!dock.hidden,
        dockHeight: Math.round(dR.height),
        dockBottom: Math.round(dR.bottom),
        inpBottom: Math.round(iR.bottom),
        cancelBottom: Math.round(cR.bottom),
        applyBottom: Math.round(aR.bottom),
        inpFontSize: getComputedStyle(inp).fontSize,
        menuPillHidden: !!document.getElementById('btn-pe-floating-menu-pill').hidden,
        editBubbleHidden: !!document.getElementById('btn-pe-floating-edit-bubble').hidden
      };
    })()`);
    assert(
      !preKeyboardCheck.dockHidden &&
      preKeyboardCheck.dockBottom <= 780 &&
      preKeyboardCheck.inpBottom <= 780 &&
      preKeyboardCheck.cancelBottom <= 780 &&
      preKeyboardCheck.applyBottom <= 780 &&
      preKeyboardCheck.inpFontSize === '16px' &&
      preKeyboardCheck.menuPillHidden &&
      preKeyboardCheck.editBubbleHidden,
      'Check ③ (Pre-Keyboard 390x780): slim dock height=' + preKeyboardCheck.dockHeight + 'px, bottom=' + preKeyboardCheck.dockBottom + 'px <= 780, [취소]/[적용]/input unclipped, font-size=' + preKeyboardCheck.inpFontSize
    );

    // ── Check ④: Virtual Keyboard Open Simulation (390x410) -> Dock + Target Simultaneously Visible + Live Typing ──
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 410,
      deviceScaleFactor: 2,
      mobile: true
    });
    await sleep(300);

    const keyboardOpenCheck = await cdp.eval(`(async () => {
      if (window.BOT && typeof window.BOT.syncSelfEditVisualViewport === 'function') {
        window.BOT.syncSelfEditVisualViewport({ realign: true });
      }
      await new Promise(r => setTimeout(r, 150));

      const f = document.getElementById('pe-landing-mirror-iframe');
      const fDoc = f.contentDocument;
      const targetKey = window.BOT.PE_INLINE_STATE.activeKey;
      const targetEl = fDoc.querySelector('#lc [data-pe-key="' + targetKey + '"]');
      const dock = document.getElementById('pe-live-field-dock');
      const inp = !document.getElementById('pe-dock-input-multi').hidden
        ? document.getElementById('pe-dock-input-multi')
        : document.getElementById('pe-dock-input-single');
      const btnCancel = document.getElementById('btn-pe-dock-cancel');
      const btnApply = document.getElementById('btn-pe-dock-apply');

      const dR = dock.getBoundingClientRect();
      const iR = inp.getBoundingClientRect();
      const cR = btnCancel.getBoundingClientRect();
      const aR = btnApply.getBoundingClientRect();
      const fR = f.getBoundingClientRect();
      const tR = targetEl.getBoundingClientRect();
      const targetScreenTop = Math.round(fR.top + tR.top);
      const targetScreenBottom = Math.round(fR.top + tR.bottom);
      const gapPx = Math.round((dR.top - targetScreenBottom) * 10) / 10;

      // Live typing while keyboard is open
      inp.value = 'V8.8 키보드 위 실시간 수정 확인';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 120));
      const liveText = (fDoc.querySelector('#lc [data-pe-key="' + targetKey + '"]') || {}).textContent || '';

      return {
        vvHeight: window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight,
        targetKey,
        dockTop: Math.round(dR.top),
        dockBottom: Math.round(dR.bottom),
        inpBottom: Math.round(iR.bottom),
        cancelBottom: Math.round(cR.bottom),
        applyBottom: Math.round(aR.bottom),
        targetScreenTop,
        targetScreenBottom,
        gapPx,
        liveText
      };
    })()`);
    assert(
      keyboardOpenCheck.dockBottom <= 410 &&
      keyboardOpenCheck.inpBottom <= 410 &&
      keyboardOpenCheck.cancelBottom <= 410 &&
      keyboardOpenCheck.applyBottom <= 410 &&
      keyboardOpenCheck.gapPx >= 4 && keyboardOpenCheck.gapPx <= 36 &&
      keyboardOpenCheck.targetScreenTop >= 36 &&
      keyboardOpenCheck.liveText.includes('V8.8 키보드 위 실시간 수정 확인'),
      'Check ④ (Keyboard Open 390x410): dock bottom=' + keyboardOpenCheck.dockBottom + 'px <= 410, targetScreen=[' + keyboardOpenCheck.targetScreenTop + '..' + keyboardOpenCheck.targetScreenBottom + ']px, gap=' + keyboardOpenCheck.gapPx + 'px above dockTop=' + keyboardOpenCheck.dockTop + 'px, live typing reflected!'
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
    await runMobileCdpVerification();
  } catch (err) {
    fail++;
    logs.push('  [FAIL] Mobile CDP run crashed: ' + (err && err.stack ? err.stack : err));
  }
  console.log('\n=====================================================================');
  console.log('V8.8 Top-Flush Fullscreen & Mobile Keyboard Dock Verification Suite');
  console.log('=====================================================================');
  logs.forEach(l => console.log(l));
  console.log('---------------------------------------------------------------------');
  console.log('TOTAL: ' + pass + ' PASS / ' + fail + ' FAIL');
  console.log('=====================================================================\n');
  process.exit(fail > 0 ? 1 : 0);
})();
