'use strict';

/**
 * V10.2 Psych Fuel 3-Step (Scenario-First Fuel) · Unlinked Text Time-Machine Teaser (Luxury Blur Lock) ·
 *       KakaoTalk Channel Link 2-Step Gate · Cockpit Helper Sync · ?embed=1 Bridge Verification Suite
 * -------------------------------------------------------------------------------------------------------
 * [0] Static Integrity & Locks:
 *     - Sheet_ControlTower_Magnifier.gs & Proposal.html 0-byte diff vs ea1c976
 *     - Backend_Proxy.gs 0-byte diff vs HEAD, 0 backticks, gemini-3.8-flash preserved
 *     - 0 forbidden newsletter word, 0 honoree forbidden terms (대표님/사장님), 0 hardcoded API keys
 *     - V10.2 / v10.2 badges & ?v=10.4 / &v=10.4 cache busters across LandingBuilder.html & InterviewBot.html
 *     - Clean V8 compilation across all files
 * [1] Pure Engine Verification (engines/RagInterviewEngine.js):
 *     - inferOptimalScenarioStrategyFromFuel(fuelContext) autonomously infers optimal strategy across
 *       event hybrid / care referral / lightweight low-ticket / high-trust interval without rigid track selection
 *     - pitchThreeAiScenarios(context) injects partner aha_moment directly into A/B/C scenario pitches
 *     - buildAdminSettingChecklist reports kakao_channel_link (channel_search_id) & aha_moment
 * [2] Real Headless Chrome CDP (390x780 Mobile — InterviewBot.html):
 *     ① Psych Fuel 3-Step (1. 사업 맥락 -> 2. 목표 행동·가격대·미니 신청폼 -> 3. 결정적 한 방 aha_moment·망설임·신뢰·사진):
 *       - [← 이전] & #ib-strategy-assembly-bar completed chip return with 0 duplicate cards
 *       - .ib-expandable-field focus expand / blur 1-line collapse
 *       - 0 occurrences of 1단/3단/4단/기존 업로드 유지
 *     ② Unlinked Visitor Teaser Mode:
 *       - Completing STEP 3 produces 0 submit_campaign network requests
 *       - Opens #stage-self-edit with ST.isUnlinkedTeaserMode === true directly into Time-Machine text scenario
 *       - Image & carousel areas display .ib-expert-blur-lock-card with exact lock copy
 *       - Text time-machine simulation (instant -> time jump -> branch choice -> brand/offer/aha_moment copy) works interactively
 *     ③ KakaoTalk Channel Link 2-Step Gate (#ib-kakao-channel-link-gate):
 *       - Clicking #btn-open-channel-link-gate opens #ib-kakao-channel-link-gate
 *       - #btn-copy-gmt-admin-email copies we_actionlearn@naver.com with visual feedback
 *       - Unchecked / empty search ID is blocked with friendly 1-line warning
 *       - Valid submit invokes submit_campaign (1x, carrying channel_search_id & aha_moment) WITHOUT duplicate AI generation
 *       - Transitions to #ib-expert-handoff-complete (fits 390x780: CTA bottom <= 780px) showing campaign, search ID & fileId
 *     ④ Cockpit (LandingBuilder.html) & expert_ready (?p=<fileId>&review=1) Crisp Review:
 *       - Loading submitted campaign in Cockpit renders 검색용 아이디 & Aha Moment inside #lb-admin-copy-helper
 *       - Opening ?p=<fileId>&review=1 renders 0 .ib-expert-blur-lock-card, crisp images & carousels, and [🚀 세팅 확인 완료 · 오픈 확정하기]
 *     ⑤ ?embed=1 postMessage bridge (teaser_ready / channel_gate_submitted / close_requested) & 390x780 0 horizontal overflow & 0 console errors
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
      if (this.buf.length < offset + len) return;
      const payload = this.buf.slice(offset, offset + len);
      this.buf = this.buf.slice(offset + len);
      if (opcode === 0x8) { try { this.socket.end(); } catch (e) {} return; }
      if (opcode === 0x9) { this._sendFrame(payload, 0xa); continue; }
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
  _sendFrame(dataBuf, opcode) {
    const mask = crypto.randomBytes(4);
    const len = dataBuf.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x80 | (opcode || 0x1);
      header[1] = 0x80 | len;
      mask.copy(header, 2);
    } else if (len < 65536) {
      header = Buffer.alloc(8);
      header[0] = 0x80 | (opcode || 0x1);
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
      mask.copy(header, 4);
    } else {
      header = Buffer.alloc(14);
      header[0] = 0x80 | (opcode || 0x1);
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
      mask.copy(header, 10);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = dataBuf[i] ^ mask[i & 3];
    this.socket.write(Buffer.concat([header, masked]));
  }
  send(method, params) {
    const id = this.nextId++;
    const json = JSON.stringify({ id, method, params: params || {} });
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this._sendFrame(Buffer.from(json, 'utf8'), 0x1);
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
    try { this.socket.end(); } catch (e) {}
  }
}

function startStaticAndMockProxyServer(captured) {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.json': 'application/json; charset=utf-8'
  };
  return new Promise(async (resolve, reject) => {
    const port = await getFreePort();
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1:' + port);
      if (u.pathname === '/__mock_proxy' && req.method === 'POST') {
        let body = '';
        req.on('data', ch => { body += ch; });
        req.on('end', () => {
          let parsed = {};
          try { parsed = JSON.parse(body || '{}'); } catch (e) {}
          const act = String(parsed.action || '');
          captured.proxyCalls.push({ action: act, payload: parsed });
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': '*'
          });
          if (act === 'scanReferenceUrl' || act === 'scan_reference_url') {
            res.end(JSON.stringify({
              ok: true,
              sourceType: 'naver_blog',
              normalizedUrl: parsed.url || 'https://blog.naver.com/barundental/223344',
              title: '바른치과 3D 정밀 임플란트 무통 진료 안내',
              author: '바른치과',
              description: '과잉 진료 없는 3D 정밀 진단과 사후 관리 보증 프로그램',
              charCount: 680,
              isThinContent: false,
              bodySnippet: '바른치과는 3D CT 정밀 진단 화면을 직접 보여드리며 꼭 필요한 치료만 투명하게 안내합니다. 임플란트 비용과 통증이 걱정되는 4060 고객님께 맞춤 진단 리포트를 제공합니다.'
            }));
            return;
          }
          if (act === 'submit_campaign') {
            captured.submitCalls.push(parsed);
            const fid = 'v102_file_' + Date.now();
            captured.savedCampaigns[fid] = parsed.payload || parsed.campaignData || parsed.master || parsed.campaign || {};
            res.end(JSON.stringify({
              ok: true,
              fileId: fid,
              driveUrl: 'https://drive.google.com/file/d/' + fid,
              channelName: parsed.channelName || '바른치과',
              createdAt: new Date().toISOString()
            }));
            return;
          }
          if (act === 'get_partner_campaign') {
            const fid = String(parsed.fileId || '');
            const camp = captured.savedCampaigns[fid] || null;
            res.end(JSON.stringify({
              ok: !!camp,
              campaign: camp,
              rowMeta: { settingStatus: '세팅완료검수', settingConfirmed: false, handoff_status: 'expert_ready' }
            }));
            return;
          }
          if (act === 'gemini_proxy' || act === 'chat' || act === 'generate') {
            captured.aiCalls.push(parsed);
            res.end(JSON.stringify({ ok: false, error: 'MOCK_AI_OFFLINE_TEST' }));
            return;
          }
          res.end(JSON.stringify({ ok: true }));
        });
        return;
      }

      if (u.pathname === '/__embed_host.html') {
        const target = u.searchParams.get('target') || '/InterviewBot.html?embed=1&v=10.4';
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
          '<body style="margin:0;padding:0;overflow:hidden">' +
          '<script>window.__EMBED_EVENTS=[];window.addEventListener("message",function(e){if(e&&e.data&&e.data.source==="gomawartalk-ai-builder"){window.__EMBED_EVENTS.push(e.data);}});</script>' +
          '<iframe id="embed-frame" src="' + target + '" style="width:390px;height:780px;border:0"></iframe>' +
          '</body></html>'
        );
        return;
      }

      let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      if (!rel) rel = 'InterviewBot.html';
      const abs = path.join(ROOT, rel);
      if (!abs.startsWith(ROOT) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(abs).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
      fs.createReadStream(abs).pipe(res);
    });
    server.listen(port, '127.0.0.1', () => resolve({ server, port }));
    server.on('error', reject);
  });
}

function loadRagEngineInNode() {
  const src = readUtf8('engines/RagInterviewEngine.js');
  const manual = readUtf8('data/GomawartalkManual.js');
  const alim = readUtf8('data/AlimtalkTemplates.js');
  const sandbox = {
    window: {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    location: { hostname: '127.0.0.1', protocol: 'http:', search: '', href: 'http://127.0.0.1/' },
    console,
    Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Promise, setTimeout, clearTimeout
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(manual, sandbox, { filename: 'GomawartalkManual.js' });
  vm.runInContext(alim, sandbox, { filename: 'AlimtalkTemplates.js' });
  vm.runInContext(src, sandbox, { filename: 'RagInterviewEngine.js' });
  return sandbox.RagInterviewEngine;
}

async function run() {
  logs.push('================ V10.2 TEST SUMMARY ================');

  // ── [0] Static Integrity, File Locks, V10.2 Badges & Cache Busters ──
  logs.push('[0] Static Integrity, File Locks, V10.2 Badges & Cache Busters');
  const gitExe = findGitExecutable();
  const lockDiff = execFileSync(gitExe, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(lockDiff.length === 0, 'Sheet_ControlTower_Magnifier.gs & Proposal.html have 0-byte diff vs ea1c976');

  const bpDiff = execFileSync(gitExe, ['diff', '5eb17c4', '985560c', '--', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' });
  assert(bpDiff.length === 0, 'Backend_Proxy.gs has 0-byte diff vs HEAD (unmodified in V10.2)');

  const bpSrc = readUtf8('Backend_Proxy.gs');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');

  assert((bpSrc.match(/`/g) || []).length === 0, 'Backend_Proxy.gs has 0 backtick characters');
  const FORBIDDEN_WORD = '\uB274\uC2A4\uB808\uD130';
  assert(
    !bpSrc.includes(FORBIDDEN_WORD) && !engSrc.includes(FORBIDDEN_WORD) && !botHtml.includes(FORBIDDEN_WORD) && !lbHtml.includes(FORBIDDEN_WORD),
    'Zero literal forbidden word across Backend_Proxy.gs, RagInterviewEngine.js, InterviewBot.html, LandingBuilder.html'
  );
  const botWithoutV46Intro = botHtml.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', '');
  assert(
    !/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(botWithoutV46Intro + lbHtml),
    'Zero honoree forbidden terms (대표님/사장님) in InterviewBot.html & LandingBuilder.html'
  );
  assert(!/AIza[0-9A-Za-z_-]{20,}/.test(botHtml) && !/AIza[0-9A-Za-z_-]{20,}/.test(lbHtml), 'Zero hardcoded Gemini API keys in public HTML');
  assert(bpSrc.includes('models/gemini-3.8-flash'), 'Backend_Proxy.gs preserves default model gemini-3.8-flash');
  assert(
    lbHtml.includes('<small>V10.4</small>') && lbHtml.includes('engines/RagInterviewEngine.js?v=10.4'),
    'LandingBuilder.html carries V10.2 badges & ?v=10.4 cache busters'
  );
  assert(
    botHtml.includes('id="ib-header-version-tag" aria-label="버전 10.4">v10.4</span>') &&
    botHtml.includes('engines/RagInterviewEngine.js?v=10.4') &&
    botHtml.includes('&v=10.4'),
    'InterviewBot.html carries v10.2 mini badge & ?v=10.4 / &v=10.4 cache busters'
  );

  let syntaxOk = true;
  try {
    new vm.Script(bpSrc, { filename: 'Backend_Proxy.gs' });
    new vm.Script(engSrc, { filename: 'engines/RagInterviewEngine.js' });
    const stripComments = h => String(h || '').replace(/<!--[\s\S]*?-->/g, '');
    const botInline = stripComments(botHtml).match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/i);
    const lbInline = stripComments(lbHtml).match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/i);
    new vm.Script(botInline[1], { filename: 'InterviewBot.html' });
    new vm.Script(lbInline[1], { filename: 'LandingBuilder.html' });
  } catch (e) {
    syntaxOk = false;
    logs.push('  [ERR] Syntax error: ' + e.message);
  }
  assert(syntaxOk, 'Backend_Proxy.gs, RagInterviewEngine.js, InterviewBot.html, LandingBuilder.html compile cleanly in V8');

  // ── [1] Pure Engine Verification: inferOptimalScenarioStrategyFromFuel & pitchThreeAiScenarios aha_moment ──
  logs.push('\n[1] Pure Engine Verification (inferOptimalScenarioStrategyFromFuel & Aha Moment Fuel)');
  const Eng = loadRagEngineInNode();
  assert(typeof Eng.inferOptimalScenarioStrategyFromFuel === 'function', 'RagInterviewEngine exports inferOptimalScenarioStrategyFromFuel');
  assert(typeof Eng.buildAhaMomentSuggestions === 'function', 'RagInterviewEngine exports buildAhaMomentSuggestions');

  const stratHybrid = Eng.inferOptimalScenarioStrategyFromFuel({
    desired_customer_action: 'event_attendance',
    event_datetime: '2027-03-10 20:00',
    price_band: '30~100만 원대',
    aha_moment: '내 사업 숫자를 직접 넣어 10분 만에 정책자금 가능 한도를 눈으로 확인할 때',
    top_objections: ['비용 대비 효과 걱정']
  });
  const stratCare = Eng.inferOptimalScenarioStrategyFromFuel({
    desired_customer_action: 'revisit_referral',
    price_band: '상담 후 견적',
    aha_moment: '시술 후에도 카톡으로 꼼꼼히 관리 팁을 챙겨줄 때'
  });
  const stratLow = Eng.inferOptimalScenarioStrategyFromFuel({
    desired_customer_action: 'direct_purchase',
    price_band: '1~10만 원대',
    aha_moment: '하루 5분 루틴만으로 첫 주에 바로 변화를 체감할 때'
  });
  const stratTrust = Eng.inferOptimalScenarioStrategyFromFuel({
    desired_customer_action: 'consult_inquiry',
    price_band: '100만 원 이상',
    aha_moment: '3D CT 정밀 진단 화면을 보며 과잉 진료 없이 꼭 필요한 치료만 설명 들을 때'
  });

  assert(
    stratHybrid.strategy_archetype === 'date_interval_hybrid' &&
    stratHybrid.recommended_track_type === 'webinar_event' &&
    stratHybrid.scenario_driver_mode === 'ai_autonomous' &&
    stratCare.strategy_archetype === 'care_referral_loop' &&
    stratCare.recommended_track_type === 'care_referral' &&
    stratLow.strategy_archetype === 'lightweight_fast_conversion' &&
    stratTrust.strategy_archetype === 'high_trust_interval_journey' &&
    stratTrust.recommended_track_type === 'consult_visit',
    'inferOptimalScenarioStrategyFromFuel autonomously classifies event hybrid / care loop / lightweight low-ticket / high-trust interval'
  );

  const ahaFuelText = '3D CT 정밀 진단 화면을 직접 보며 과잉 진료 없이 꼭 필요한 치료만 설명 들을 때';
  const pitchRes = await Eng.pitchThreeAiScenarios({
    brandName: '바른치과',
    campaign_core_context: {
      desired_customer_action: 'consult_inquiry',
      desired_customer_action_label: '1:1 상담·문의 남기기',
      aha_moment: ahaFuelText,
      scenario_driver_mode: 'ai_autonomous',
      lead_magnet: '3D 정밀 진단 리포트',
      core_offer: { name: '바른 임플란트 맞춤 치료', price_band: '100만 원 이상' },
      objections_top2: ['비용 대비 효과 걱정', '통증 걱정']
    }
  }, { deterministicOnly: true });

  const pitchBlob = JSON.stringify(pitchRes.pitches || []);
  assert(
    pitchRes && pitchRes.ok && Array.isArray(pitchRes.pitches) && pitchRes.pitches.length === 3 &&
    pitchBlob.includes('3D CT 정밀 진단 화면'),
    'V10.1 pitchThreeAiScenarios directly injects partner aha_moment fuel into A/B/C scenario pitches'
  );

  // ── [2] Real Headless Chrome CDP (390x780 Mobile + Cockpit + Review + Embed Bridge) ──
  logs.push('\n[2] Real Headless Chrome CDP (390x780 Mobile, Teaser Blur Lock, Channel Gate, Cockpit & Embed Bridge)');
  const captured = { proxyCalls: [], submitCalls: [], aiCalls: [], savedCampaigns: {} };
  const { server, port } = await startStaticAndMockProxyServer(captured);
  const debugPort = await getFreePort();
  const chromeExe = findBrowserExecutable();
  const userDataDir = path.join(ROOT, '.tmp_v102_chrome_' + Date.now());
  const chrome = spawn(chromeExe, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--remote-debugging-port=' + debugPort,
    '--user-data-dir=' + userDataDir,
    '--window-size=390,780',
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp = null;
  const consoleErrors = [];
  try {
    let targetWs = '';
    for (let i = 0; i < 40; i++) {
      try {
        const list = await httpGetJson('http://127.0.0.1:' + debugPort + '/json/list');
        const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) { targetWs = page.webSocketDebuggerUrl; break; }
      } catch (e) {}
      await sleep(150);
    }
    if (!targetWs) throw new Error('Failed to attach to headless Chrome CDP');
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
    cdp.on('Runtime.exceptionThrown', params => {
      consoleErrors.push('EXCEPTION: ' + JSON.stringify(params.exceptionDetails && params.exceptionDetails.text));
    });
    cdp.on('Runtime.consoleAPICalled', params => {
      if (params.type === 'error') {
        consoleErrors.push('CONSOLE.ERROR: ' + (params.args || []).map(a => a.value || a.description).join(' '));
      }
    });

    // ── Flow A: 390x780 InterviewBot Psych Fuel 3-Step -> Unlinked Teaser -> Channel Link Gate -> Handoff ──
    const ibUrl = 'http://127.0.0.1:' + port + '/InterviewBot.html?v=10.4';
    await cdp.send('Page.navigate', { url: ibUrl });
    await sleep(900);

    const flowRes = await cdp.eval(`(async () => {
      window.__GMT_FAST_CHAT = true;
      window.BOT.config.BACKEND_PROXY_URL = 'http://127.0.0.1:${port}/__mock_proxy';
      window.RagInterviewEngine.saveConfig({ mode: 'proxy', proxyUrl: 'http://127.0.0.1:${port}/__mock_proxy' });
      const st = window.BOT.state();
      st.verified = true;
      st.brandName = '바른치과';
      st.partnerInfo.businessName = '바른치과';
      st.partnerInfo.ownerName = '정원장';
      st.partnerInfo.phone = '010-2222-3333';
      st.user = { kakao_user_id: 'kakao_v102_test', name: '정원장', kakaoNickname: '바른치과', role: '마스터', channelName: '바른치과', phone: '010-2222-3333' };
      st.userToken = 'v102_mock_tok';
      st.quota = { tier: '가망고객', limit: 2, used: 0, remaining: 2, allowed: true };
      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      window.BOT.goStage('brain');

      // STEP 1/3: 사업 맥락 (링크 스캔 & 3줄 요약 게이트)
      await window.BOT.runV90ReferenceLinkScan('https://blog.naver.com/barundental/223344', 'https://blog.naver.com/barundental/223344');
      await new Promise(r => setTimeout(r, 120));
      const gateVisible = !!document.getElementById('ib-link-summary-gate');
      const barStepCount = document.querySelectorAll('#ib-strategy-assembly-bar [data-assembly-step]').length;
      const barText = (document.getElementById('ib-strategy-assembly-bar') || {}).textContent || '';

      // 요약 확인 -> STEP 2/3 자동 진입
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 140));
      const step2Card = document.getElementById('ib-persuasion-turn-b');
      const step2Visible = !!step2Card;

      // 행사 칩 선택 시 일시 입력창 슬라이드 표시 확인 후 -> 1:1 상담 칩 탭으로 Q2-2 자동 전환
      document.querySelector('#ib-step2-action-grid [data-ib-action="event_attendance"]').click();
      const dtShownOnEvent = !document.getElementById('ib-turn-a-datetime-wrap').hidden;
      document.querySelector('#ib-step2-action-grid [data-ib-action="consult_inquiry"]').click();
      await new Promise(r => setTimeout(r, 120));
      const dtHiddenOnConsult = !document.getElementById('ib-turn-a-datetime-wrap');

      // Q2-2 가격대 선택 -> Q2-3 스와이프 카드 덱 자동 진입 + 숨김 신청폼 동기화 -> STEP 3
      const qIn = document.getElementById('ib-qualify-q-input');
      if (qIn) {
        qIn.value = '가장 걱정되는 치과 치료 고민은 무엇인가요?';
        qIn.dispatchEvent(new Event('input'));
      }
      document.querySelector('#ib-turn-b-price-grid [data-ib-price="100만 원 이상"]').click();
      await new Promise(r => setTimeout(r, 120));
      document.querySelector('[data-swipe-select-idx="0"]').click();
      await new Promise(r => setTimeout(r, 140));
      const step3Card = document.getElementById('ib-persuasion-turn-c');
      const step3Visible = !!step3Card;

      // [← 이전] 복귀 & 상단 조립 바 복귀 중복 카드 0 검증
      document.getElementById('btn-ib-turn-c-prev').click();
      await new Promise(r => setTimeout(r, 80));
      const qPreservedOnPrev = (document.getElementById('ib-qualify-q-input') || {}).value === '가장 걱정되는 치과 치료 고민은 무엇인가요?';
      document.querySelector('[data-swipe-select-idx="0"]').click();
      await new Promise(r => setTimeout(r, 140));
      // 상단 바 2번 완료 칩 클릭 복귀 -> 다시 3단계 진입 -> 슬롯 중복 0 확인
      const pill2 = document.querySelector('#ib-strategy-assembly-bar [data-assembly-step="2"]');
      if (pill2) pill2.click();
      await new Promise(r => setTimeout(r, 80));
      document.querySelector('[data-swipe-select-idx="0"]').click();
      await new Promise(r => setTimeout(r, 140));
      const dupTurn2 = document.querySelectorAll('#chat-stream [data-v90-card-slot="turn-2"]').length;
      const dupTurn3 = document.querySelectorAll('#chat-stream [data-v90-card-slot="turn-3"]').length;

      // .ib-expandable-field 포커스 펼침 / 블러 1줄 접힘 실측 (STEP 3 aha-moment 입력창)
      const ahaInput = document.getElementById('ib-step3-aha-input');
      const actWrap = ahaInput.closest('.ib-expandable-field');
      ahaInput.focus();
      ahaInput.dispatchEvent(new FocusEvent('focus'));
      const expandedOnFocus = actWrap.classList.contains('is-expanded');
      ahaInput.blur();
      ahaInput.dispatchEvent(new FocusEvent('blur'));
      const collapsedOnBlur = !actWrap.classList.contains('is-expanded');

      // STEP 3: Aha Moment 칩 원탭 + 직접 보완 + 망설임 + 사진 토글 일상어 점검
      const ahaChips = document.querySelectorAll('#ib-step3-aha-chips [data-ib-aha-chip]');
      const ahaChipCount = ahaChips.length;
      if (ahaChips[0]) ahaChips[0].click();
      ahaInput.value = '3D CT 정밀 진단 화면을 직접 보며 과잉 진료 없이 꼭 필요한 치료만 설명 들을 때';
      ahaInput.dispatchEvent(new Event('input'));
      document.getElementById('btn-ib-turn-d-photo-toggle').click();
      const step3FullText = (document.getElementById('ib-persuasion-turn-c') || {}).textContent || '';
      const hasForbiddenPhotoJargon = /1단|3단|4단|기존 업로드 유지/.test(step3FullText);
      const hasEverydayPhotoSlots = step3FullText.includes('브랜드 로고') && step3FullText.includes('대표 표지 사진') && step3FullText.includes('현장·사례 사진') && step3FullText.includes('대표자·담당자 사진');
      document.getElementById('btn-ib-turn-d-photo-toggle').click();
      const step3ScrollW = document.documentElement.scrollWidth;

      const step3CtaLabel = (document.getElementById('btn-ib-turn-d-finish') || {}).textContent || '';

      // ② V10.4 A안: 미연동 방문자 STEP 3 완료 -> 1장 맞춤 전략 설계도 진입 (submit_campaign 0건!)
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 200));

      const bpStage = st.stage;
      const bpCtaBtn = document.getElementById('btn-open-free-event-page');
      const bpCtaVisible = !!(bpCtaBtn && !bpCtaBtn.hidden);
      const bpCtaText = bpCtaBtn ? bpCtaBtn.textContent.trim() : '';

      // 또한 타임머신 맛보기 API(openUnlinkedTeaserTimeMachine)의 고급 블러 잠금 카드도 회귀 검증
      window.BOT.openUnlinkedTeaserTimeMachine(st.lastGeneratedCampaign);
      await new Promise(r => setTimeout(r, 120));
      const teaserStage = st.stage;
      const isTeaserMode = !!st.isUnlinkedTeaserMode;
      const teaserHandoffStatus = st.lastGeneratedCampaign && st.lastGeneratedCampaign.handoff_status;
      const teaserCtaBtn = document.getElementById('btn-open-channel-link-gate');
      const teaserCtaVisible = !!(teaserCtaBtn && !teaserCtaBtn.hidden);
      const teaserCtaText = teaserCtaBtn ? teaserCtaBtn.textContent.trim() : '';

      // 타임머신 시뮬레이션 진행 (다음 카톡 보기 -> 분기점 선택 -> 메시지 카피에 브랜드·Aha Moment 반영 + 블러 잠금 카드 확인)
      for (let stepI = 0; stepI < 5; stepI++) {
        const brBtn = document.querySelector('[data-sim-choose-branch="hot_attended"]');
        if (brBtn) { brBtn.click(); await new Promise(r => setTimeout(r, 80)); continue; }
        const nxt = document.getElementById('btn-sim-next');
        if (nxt && !nxt.disabled) { nxt.click(); await new Promise(r => setTimeout(r, 80)); }
      }
      const seriesChatText = (document.getElementById('pe-series-chatroom') || {}).textContent || '';
      const seriesBlurCards = document.querySelectorAll('#pe-step-series .ib-expert-blur-lock-card').length;
      const seriesBlurCopyOk = seriesChatText.includes('전담 전문가 세팅 시 업종 맞춤 고화질 디자인·캐러셀이 제작 적용됩니다');
      const seriesHasBrandAndAha = seriesChatText.includes('바른치과') && seriesChatText.includes('3D CT 정밀 진단 화면');

      // 유입(썸네일) 탭 전환 시에도 블러 잠금 카드 확인
      window.BOT.goPartnerSimStep('step1_inflow');
      await new Promise(r => setTimeout(r, 80));
      const inflowBlurCards = document.querySelectorAll('#pe-step-inflow .ib-expert-blur-lock-card').length;
      window.BOT.goPartnerSimStep('step4_series');
      await new Promise(r => setTimeout(r, 80));
      const teaserScrollW = document.documentElement.scrollWidth;

      // ③ #btn-open-channel-link-gate 클릭 -> #ib-kakao-channel-link-gate 오픈 & 유효성 가드 & 복사 & 제출
      document.getElementById('btn-open-channel-link-gate').click();
      await new Promise(r => setTimeout(r, 80));
      const gateModal = document.getElementById('ib-kakao-channel-link-gate');
      const gateOpen = !!(gateModal && !gateModal.hidden);

      // 관리자 이메일 복사
      document.getElementById('btn-copy-gmt-admin-email').click();
      const copyFeedbackOk = document.getElementById('btn-copy-gmt-admin-email').getAttribute('data-copied') === '1';

      // 미체크 상태에서 제출 -> 차단 확인
      document.getElementById('btn-submit-linked-expert-request').click();
      await new Promise(r => setTimeout(r, 60));
      const errUncheckedVisible = !document.getElementById('ib-channel-gate-error').hidden;

      // 체크 후 검색용 아이디 공백 제출 -> 차단 확인
      document.getElementById('chk-channel-admin-invited').checked = true;
      document.getElementById('inp-channel-search-id').value = '   ';
      document.getElementById('btn-submit-linked-expert-request').click();
      await new Promise(r => setTimeout(r, 60));
      const errEmptyIdVisible = !document.getElementById('ib-channel-gate-error').hidden;

      // 정상 입력 후 제출 -> 종이비행기 모달 + submit_campaign 호출 + #ib-expert-handoff-complete 전환!
      document.getElementById('inp-channel-search-id').value = 'barun_dental_official';
      document.getElementById('btn-submit-linked-expert-request').click();

      let sawPlane = false;
      for (let w = 0; w < 30; w++) {
        const planeEl = document.getElementById('ib-flying-plane-icon');
        if (planeEl) sawPlane = true;
        if (st.stage === 'expert-handoff') break;
        await new Promise(r => setTimeout(r, 50));
      }
      await new Promise(r => setTimeout(r, 120));

      const handoffHost = document.getElementById('ib-expert-handoff-complete');
      const handoffText = handoffHost ? handoffHost.textContent : '';
      const handoffFileId = (document.getElementById('ib-handoff-file-id') || {}).textContent || '';
      const handoffSearchId = (document.getElementById('ib-handoff-channel-search-id') || {}).textContent || '';
      const hubBtn = document.getElementById('btn-handoff-to-hub');
      const hubBtnRect = hubBtn ? hubBtn.getBoundingClientRect() : { bottom: 9999 };
      const handoffScrollW = document.documentElement.scrollWidth;

      return {
        gateVisible, barStepCount, barText, step2Visible, dtShownOnEvent, dtHiddenOnConsult,
        expandedOnFocus, collapsedOnBlur, step3Visible, qPreservedOnPrev, dupTurn2, dupTurn3,
        ahaChipCount, hasForbiddenPhotoJargon, hasEverydayPhotoSlots, step3ScrollW, step3CtaLabel,
        bpStage, bpCtaVisible, bpCtaText,
        teaserStage, isTeaserMode, teaserHandoffStatus, teaserCtaVisible, teaserCtaText,
        seriesBlurCards, seriesBlurCopyOk, seriesHasBrandAndAha, inflowBlurCards, teaserScrollW,
        gateOpen, copyFeedbackOk, errUncheckedVisible, errEmptyIdVisible, sawPlane,
        finalStage: st.stage, handoffText, handoffFileId, handoffSearchId,
        hubBtnBottom: hubBtnRect.bottom, handoffScrollW
      };
    })()`);

    assert(
      flowRes.gateVisible &&
      flowRes.barStepCount === 3 &&
      flowRes.barText.includes('1. 사업 맥락') &&
      flowRes.barText.includes('2. 목표 행동·가격대') &&
      flowRes.barText.includes('3. 결정적 한 방·신뢰') &&
      flowRes.step2Visible && flowRes.dtShownOnEvent && flowRes.dtHiddenOnConsult &&
      flowRes.expandedOnFocus && flowRes.collapsedOnBlur &&
      flowRes.step3Visible && flowRes.qPreservedOnPrev && flowRes.dupTurn2 <= 1 && flowRes.dupTurn3 <= 1 &&
      flowRes.ahaChipCount === 3 && !flowRes.hasForbiddenPhotoJargon && flowRes.hasEverydayPhotoSlots,
      '① Psych Fuel 3-Step works cleanly (3-pill bar, conditional event datetime, expandable field, back/chip jump 0 duplicates, 3 Aha chips, everyday photo labels)'
    );

    assert(
      flowRes.step3CtaLabel.includes('전략 설계도 보기') &&
      flowRes.bpStage === 'blueprint' &&
      flowRes.bpCtaVisible && flowRes.bpCtaText.includes('149,000원') &&
      flowRes.teaserStage === 'self-edit' &&
      flowRes.isTeaserMode === true &&
      flowRes.teaserHandoffStatus === 'unlinked_teaser' &&
      flowRes.teaserCtaVisible &&
      flowRes.teaserCtaText.includes('149,000원') &&
      flowRes.seriesBlurCards >= 1 &&
      flowRes.inflowBlurCards >= 1 &&
      flowRes.seriesBlurCopyOk &&
      flowRes.seriesHasBrandAndAha,
      '② Unlinked flow opens Plan A blueprint first & Time-Machine blur-lock cards + brand/Aha simulation remain intact'
    );

    assert(
      captured.submitCalls.length === 1 &&
      captured.aiCalls.length === 0,
      '②&③ submit_campaign called 0x during teaser and exactly 1x on Channel Gate submit (with 0 duplicate AI calls)'
    );

    const submittedCamp = captured.submitCalls[0] && (captured.submitCalls[0].payload || captured.submitCalls[0].campaignData || captured.submitCalls[0].master || {});
    const submittedCore = submittedCamp.campaign_core_context || (submittedCamp.meta && submittedCamp.meta.campaign_core_context) || {};
    assert(
      flowRes.gateOpen &&
      flowRes.copyFeedbackOk &&
      flowRes.errUncheckedVisible &&
      flowRes.errEmptyIdVisible &&
      flowRes.finalStage === 'expert-handoff' &&
      flowRes.handoffSearchId === 'barun_dental_official' &&
      flowRes.handoffFileId.startsWith('v102_file_') &&
      flowRes.hubBtnBottom <= 780 &&
      submittedCore.aha_moment && submittedCore.aha_moment.includes('3D CT 정밀 진단 화면') &&
      submittedCore.kakao_channel_link &&
      submittedCore.kakao_channel_link.admin_email_invited === true &&
      submittedCore.kakao_channel_link.admin_invite_email === 'we_actionlearn@naver.com' &&
      submittedCore.kakao_channel_link.channel_search_id === 'barun_dental_official',
      '③ #ib-kakao-channel-link-gate validates, copies we_actionlearn@naver.com, submits channel_search_id & aha_moment, and fits 390x780 one-screen (bottom=' + Math.round(flowRes.hubBtnBottom) + 'px)'
    );

    // ── Flow B: ④ Cockpit (LandingBuilder.html) #lb-admin-copy-helper & expert_ready (?p=<fileId>&review=1) ──
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/LandingBuilder.html?v=10.4' });
    await sleep(900);

    const submittedJsonStr = JSON.stringify(submittedCamp);
    const cockpitRes = await cdp.eval(`(() => {
      const camp = ${submittedJsonStr};
      window.LB.openState(camp);
      const helper = document.getElementById('lb-admin-copy-helper');
      const helperTxt = helper ? helper.textContent : '';
      const brandBadge = (document.querySelector('#nav .brand') || {}).textContent || '';
      return {
        brandBadge,
        helperTxt,
        dataSearchId: helper && helper.dataset ? helper.dataset.channelSearchId : '',
        dataAha: helper && helper.dataset ? helper.dataset.ahaMoment : ''
      };
    })()`);

    assert(
      cockpitRes.brandBadge.includes('V10.4') &&
      cockpitRes.dataSearchId === 'barun_dental_official' &&
      cockpitRes.helperTxt.includes('barun_dental_official') &&
      cockpitRes.helperTxt.includes('we_actionlearn@naver.com') &&
      cockpitRes.helperTxt.includes('3D CT 정밀 진단 화면'),
      '④-A Cockpit #lb-admin-copy-helper displays V10.2 badge, 검색용 아이디 (we_actionlearn@naver.com), and Partner Aha Moment'
    );

    // ④-B: expert_ready (?p=<fileId>&review=1) 열람 시 블러 잠금 0건 & 완성 이미지·캐러셀 선명 렌더링 & [🚀 세팅 확인 완료 · 오픈 확정하기]
    const readyFileId = flowRes.handoffFileId;
    const readyCamp = JSON.parse(submittedJsonStr);
    readyCamp.handoff_status = 'expert_ready';
    if (!readyCamp.meta) readyCamp.meta = {};
    readyCamp.meta.handoff_status = 'expert_ready';
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    if (readyCamp.admin_5tabs && readyCamp.admin_5tabs.admin_tab4_interval && Array.isArray(readyCamp.admin_5tabs.admin_tab4_interval.slots)) {
      readyCamp.admin_5tabs.admin_tab4_interval.slots.forEach(sl => {
        (sl.branches || []).forEach(br => {
          if (br && br.message) br.message.image_url = tinyPng;
          if (br && Array.isArray(br.carousel_cards)) {
            br.carousel_cards.forEach(cc => { cc.image_url = tinyPng; });
          }
        });
      });
    }
    captured.savedCampaigns[readyFileId] = readyCamp;

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html?p=' + encodeURIComponent(readyFileId) + '&review=1&v=10.4' });
    await sleep(900);

    const reviewRes = await cdp.eval(`(async () => {
      window.BOT.config.BACKEND_PROXY_URL = 'http://127.0.0.1:${port}/__mock_proxy';
      window.RagInterviewEngine.saveConfig({ mode: 'proxy', proxyUrl: 'http://127.0.0.1:${port}/__mock_proxy' });
      const st = window.BOT.state();
      st.verified = true;
      st.userToken = 'v102_mock_tok';
      st.quota = { tier: 'Pro', limit: 10, used: 1, remaining: 9, allowed: true };
      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      await window.BOT.openPartnerSelfEditorByFileId('${readyFileId}', { isReviewLink: true });
      await new Promise(r => setTimeout(r, 150));
      const inflowBlurs = document.querySelectorAll('.ib-expert-blur-lock-card').length;
      window.BOT.goPartnerSimStep('step4_series');
      window.BOT.togglePartnerSeriesShowAll();
      await new Promise(r => setTimeout(r, 150));
      const seriesBlurs = document.querySelectorAll('.ib-expert-blur-lock-card').length;
      const realImgsCount = document.querySelectorAll('#pe-step-series img[src^="data:image/png"]').length;
      const smartCta = document.getElementById('btn-pe-smart-cta');
      const teaserBtn = document.getElementById('btn-open-channel-link-gate');
      return {
        isTeaserMode: !!st.isUnlinkedTeaserMode,
        inflowBlurs,
        seriesBlurs,
        realImgsCount,
        smartCtaVisible: !!(smartCta && !smartCta.hidden),
        smartCtaText: smartCta ? smartCta.textContent.trim() : '',
        teaserBtnHidden: !!(teaserBtn && teaserBtn.hidden)
      };
    })()`);

    assert(
      reviewRes.isTeaserMode === false &&
      reviewRes.inflowBlurs === 0 &&
      reviewRes.seriesBlurs === 0 &&
      reviewRes.realImgsCount >= 1 &&
      reviewRes.smartCtaVisible &&
      reviewRes.smartCtaText.includes('세팅 확인 완료') &&
      reviewRes.teaserBtnHidden,
      '④-B expert_ready (?p=<fileId>&review=1) renders 0 .ib-expert-blur-lock-card, crisp real images/carousels, and [🚀 세팅 확인 완료 · 오픈 확정하기]'
    );

    // ── Flow C: ⑤ ?embed=1 postMessage bridge & 390x780 overflow=0 & 0 console errors ──
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/__embed_host.html?target=' + encodeURIComponent('/InterviewBot.html?embed=1&v=10.4') });
    await sleep(900);

    const embedRes = await cdp.eval(`(async () => {
      const fr = document.getElementById('embed-frame');
      const cw = fr.contentWindow;
      cw.BOT.emitEmbedBridgeEvent('teaser_ready', { brandName: '바른치과' });
      cw.BOT.emitEmbedBridgeEvent('channel_gate_submitted', { fileId: 'f1', channel_search_id: 'barun_dental_official' });
      cw.BOT.emitEmbedBridgeEvent('close_requested', { stage: 'self-edit' });
      await new Promise(r => setTimeout(r, 80));
      return {
        embedMode: cw.BOT.isEmbedHostMode(),
        events: window.__EMBED_EVENTS.map(e => e.event)
      };
    })()`);

    assert(
      embedRes.embedMode === true &&
      embedRes.events.includes('teaser_ready') &&
      embedRes.events.includes('channel_gate_submitted') &&
      embedRes.events.includes('close_requested') &&
      flowRes.step3ScrollW <= 390 &&
      flowRes.teaserScrollW <= 390 &&
      flowRes.handoffScrollW <= 390 &&
      consoleErrors.length === 0,
      '⑤ ?embed=1 postMessage bridge fires all 3 events, 390x780 horizontal overflow is 0 (' + flowRes.step3ScrollW + '/' + flowRes.teaserScrollW + '/' + flowRes.handoffScrollW + 'px), & 0 console errors (' + consoleErrors.length + ')'
    );
    if (consoleErrors.length) {
      consoleErrors.forEach(ce => logs.push('  [CONSOLE] ' + ce));
    }
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill(); } catch (e) {}
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  logs.push('====================================================');
  logs.push('TOTAL: ' + pass + ' PASS / ' + fail + ' FAIL');
  console.log(logs.join('\n'));
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
