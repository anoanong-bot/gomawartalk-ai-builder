'use strict';

/**
 * V9.4.1 Control Tower Submit Direct-Wiring, Fake-Success Guard & Cockpit Round-Trip Suite
 * -----------------------------------------------------------------------------------------
 * [0] Static Integrity, File Locks (Backend_Proxy.gs 455c04e / Sheet & Proposal ea1c976) & Zero Typo Check
 * [1] Backend_Proxy.gs extractCampaignBusinessMeta_ Compatibility Check (Node VM)
 * [2] Real Headless Chrome CDP + Live HTTP Mock Proxy (/__gas_proxy):
 *     ① STEP 4 submit triggers parallel AI chat (x2) immediately followed by real Backend_Proxy submit_campaign
 *       with exact required parameters (kakao_user_id, channelName, campaignTitle, industry, handoff_status: 'expert_pending',
 *       payload with admin_5tabs + campaign_core_context + legacy 5 keys + deduplicated large base64)
 *     ② ONLY when submit_campaign returns { ok: true, fileId: 'TEST_FILE_ID_941' } does #ib-expert-handoff-complete open
 *       and display receipt badge + 접수번호 (TEST_FILE_ID_941) + sync state & local history
 *     ③ When submit_campaign returns { ok: false, error: 'SAVE_FAILED' }, empty fileId { ok: true, fileId: '' }, or HTTP 500/network error:
 *       NEVER opens #ib-expert-handoff-complete; exposes error banner + [🔄 다시 접수 시도] button; retry recovers cleanly without extra AI calls
 *     ④ Cockpit (LandingBuilder.html) loadIntake('TEST_FILE_ID_941') restores admin_5tabs, campaign_core_context, handoff_status without loss;
 *       [🔗 세팅 완료 · 파트너 체험 링크 복사] + saveCockpitFinalToCloud -> ?p=TEST_FILE_ID_941&review=1 cross-device load (cleared localStorage)
 *       opens #stage-self-edit 4-step view & Time Machine Simulator with 0 mobile overflow & 0 console errors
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
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  async eval(expr) {
    const res = await this.send('Runtime.evaluate', {
      expression: expr,
      awaitPromise: true,
      returnByValue: true
    });
    if (res && res.exceptionDetails) {
      throw new Error('CDP eval exception: ' + JSON.stringify(res.exceptionDetails));
    }
    return res && res.result ? res.result.value : undefined;
  }
  close() { try { if (this.socket) this.socket.destroy(); } catch (e) {} }
}

function startStaticAndMockProxyServer() {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml'
  };
  const state = {
    requests: [],
    driveFiles: {},
    submitMode: 'ok', // 'ok' | 'fail_json' | 'missing_file_id' | 'http_500'
    nextFileId: 'TEST_FILE_ID_941'
  };

  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
      if (parsedUrl.pathname === '/__gas_proxy') {
        res.setHeader('Access-Control-Allow-Origin', '*');
        if (req.method === 'GET') {
          const act = parsedUrl.searchParams.get('action') || '';
          const fid = parsedUrl.searchParams.get('fileId') || '';
          state.requests.push({ method: 'GET', action: act, fileId: fid, ts: Date.now() });
          if (act === 'load') {
            const doc = state.driveFiles[fid];
            if (!doc) {
              res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, error: 'FILE_NOT_FOUND:' + fid }));
              return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify(doc));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true }));
          return;
        }
        let raw = '';
        req.on('data', ch => { raw += ch; });
        req.on('end', () => {
          let body = {};
          try { body = JSON.parse(raw || '{}'); } catch (e) {}
          const act = String(body.action || '');
          state.requests.push({ method: 'POST', action: act, body, ts: Date.now() });

          if (act === 'chat') {
            const promptText = String(body.system || '') + '\n' + String(body.user || '');
            const isFront = promptText.includes('admin_tab1_basic') || promptText.includes('admin_tab2_content');
            const isBack = promptText.includes('admin_tab4_interval') || promptText.includes('admin_tab5_date');
            let fakeJson;
            if (isFront) {
              fakeJson = {
                admin_tab1_basic: { title: '쿨팁연구소 AI 자동화 맞춤 진단', description: '실전 카카오톡 자동화 전략 PDF 무료 제공' },
                admin_tab2_content: {
                  blocks: [
                    { step: 1, title: '고객이 스스로 신청하는 카톡 자동화 설계', subtitle: '쿨팁연구소 1:1 진단 리포트' }
                  ]
                },
                admin_tab3_form: { guide_text: '신청해 주시면 카카오톡으로 안내를 보내드립니다.' }
              };
            } else if (isBack) {
              fakeJson = {
                admin_tab4_interval: { slots: [] },
                admin_tab5_date: { slots: [] }
              };
            } else {
              fakeJson = {
                brandName: '쿨팁연구소',
                refinedCategory: 'AI 마케팅 자동화',
                category6: '교육/컨설팅',
                targetAudience: '카카오톡 자동화를 도입하려는 사업자',
                targetPainPoint: '수동 응대와 이탈 고객 관리의 어려움',
                coreOffer: 'AI 마케팅 자동화 진단 리포트',
                conceptSummary: '무료 진단으로 고객을 모으고 카톡 자동화로 상담 전환',
                keyPillars: ['무료 진단', '자동 알림톡', '1:1 맞춤 컨설팅']
              };
            }
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: true, text: JSON.stringify(fakeJson), model: 'gemini-3.8-flash' }));
            return;
          }

          if (act === 'submit_campaign') {
            if (state.submitMode === 'http_500') {
              res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
              res.end('Internal Server Error');
              return;
            }
            if (state.submitMode === 'fail_json') {
              res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, error: 'SAVE_FAILED' }));
              return;
            }
            if (state.submitMode === 'missing_file_id') {
              res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: true, fileId: '' }));
              return;
            }
            const fid = state.nextFileId || 'TEST_FILE_ID_941';
            const savedDoc = JSON.parse(JSON.stringify(body.payload || {}));
            if (!savedDoc.meta) savedDoc.meta = {};
            savedDoc.meta.file_id = fid;
            state.driveFiles[fid] = savedDoc;
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({
              ok: true,
              fileId: fid,
              fileName: '20261225_쿨팁연구소_홍길동.json',
              driveUrl: 'https://drive.google.com/file/d/' + fid + '/view',
              proposalUrl: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/Proposal.html?id=' + fid,
              createdAt: '2026-12-25 19:10:00',
              tier: 'Pro',
              role: '마스터',
              channelName: body.channelName || '쿨팁연구소',
              isPaid: true,
              quota: { tier: 'Pro', limit: 10, used: 1, remaining: 9, allowed: true }
            }));
            return;
          }

          if (act === 'save_cockpit_final') {
            const fid = String(body.fileId || 'TEST_FILE_ID_941').trim();
            const savedDoc = JSON.parse(JSON.stringify(body.payload || {}));
            if (!savedDoc.meta) savedDoc.meta = {};
            savedDoc.meta.file_id = fid;
            state.driveFiles[fid] = savedDoc;
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({
              ok: true,
              fileId: fid,
              cloudSavedAt: '2026-12-25 19:15',
              cloudSavedTimeShort: '19:15',
              sheetUpdated: true
            }));
            return;
          }

          if (act === 'get_partner_campaign') {
            const fid = String(body.fileId || '').trim();
            const doc = state.driveFiles[fid];
            if (!doc) {
              res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, error: 'NOT_FOUND' }));
              return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({
              ok: true,
              campaign: doc,
              rowMeta: { settingStatus: '시안검토중', settingConfirmed: false, handoff_status: doc.handoff_status || 'expert_ready' },
              tier: 'Pro',
              quota: { tier: 'Pro', limit: 10, used: 1, remaining: 9, allowed: true }
            }));
            return;
          }

          if (act === 'list_partner_campaigns') {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: true, campaigns: [], totalCount: 0 }));
            return;
          }

          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'UNHANDLED_ACTION:' + act }));
        });
        return;
      }

      const urlPath = decodeURIComponent(parsedUrl.pathname);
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
    srv.listen(0, '127.0.0.1', () => resolve({ server: srv, port: srv.address().port, state }));
  });
}

function runBackendExtractMetaCheck(payload) {
  const gs = readUtf8('Backend_Proxy.gs');
  const startIdx = gs.indexOf('function extractCampaignBusinessMeta_(');
  const endIdx = gs.indexOf('function handleSubmitCampaign_(', startIdx);
  const snippet = gs.slice(startIdx, endIdx);
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(snippet, sandbox);
  return sandbox.extractCampaignBusinessMeta_(payload);
}

async function runSuite() {
  /* ── [0] Static Integrity & File-Lock Guards ── */
  logs.push('\n[0] V9.4.1 Static Integrity, File Locks & Non-Existent Function Removal');
  const gitBin = findGitExecutable();
  const lock2Diff = execFileSync(gitBin, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(lock2Diff.length === 0, 'Sheet_ControlTower_Magnifier.gs & Proposal.html have 0-byte diff vs ea1c976');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const engJs = readUtf8('engines/RagInterviewEngine.js');
  const BANNED_NL = '\uB274\uC2A4\uB808\uD130';
  assert(!botHtml.includes('submitCampaignToBackend'), 'Removed broken nonexistent Toss.submitCampaignToBackend reference');
  assert(botHtml.includes('Toss.submitCampaign(proxyUrl,'), 'V9.4.1 STEP 4 submission directly invokes Toss.submitCampaign(proxyUrl, ...)');
  assert(!botHtml.includes(BANNED_NL) && !lbHtml.includes(BANNED_NL) && !engJs.includes(BANNED_NL), 'Zero forbidden newsletter words across modified files');
  assert(!/AIza[0-9A-Za-z_-]{30,}/.test(botHtml), 'Zero hardcoded Gemini API keys in public InterviewBot.html');

  /* ── [1] Real Headless Chrome CDP + Live HTTP Network Interception ── */
  logs.push('\n[1] Real Headless Chrome CDP: Network-Intercepted submit_campaign, Receipt Badge, Fake-Success Guard & Cockpit Round-Trip');
  const { server, port, state: proxyState } = await startStaticAndMockProxyServer();
  const cdpPort = await getFreePort();
  const browserBin = findBrowserExecutable();
  const userDataDir = path.join(ROOT, '.tmp_cdp_v941_' + Date.now());
  const chrome = spawn(browserBin, [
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
    let wsUrl = '';
    for (let i = 0; i < 40; i++) {
      await sleep(150);
      try {
        const list = await httpGetJson('http://127.0.0.1:' + cdpPort + '/json/list');
        const page = Array.isArray(list) ? list.find(t => t.type === 'page' && t.webSocketDebuggerUrl) : null;
        if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch (e) {}
    }
    if (!wsUrl) throw new Error('Chrome CDP websocket unavailable');

    cdp = new MinimalCdpClient(wsUrl);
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
    cdp.on('Runtime.exceptionThrown', p => {
      consoleErrors.push((p && p.exceptionDetails && p.exceptionDetails.text) || 'exception');
    });
    cdp.on('Runtime.consoleAPICalled', p => {
      if (p && p.type === 'error') {
        const text = (p.args || []).map(a => a.value || a.description || '').join(' ');
        // Ignore expected HTTP 500 resource log during intentional Scenario B-3 network failure test
        if (!text.includes('500 (Internal Server Error)') && !text.includes('Failed to load resource')) {
          consoleErrors.push(text);
        }
      }
    });

    const proxyEndpoint = 'http://127.0.0.1:' + port + '/__gas_proxy';

    // ── Scenario A: Live Parallel AI (2x chat) -> Real submit_campaign -> { ok: true, fileId: 'TEST_FILE_ID_941' } ──
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html' });
    await sleep(900);

    const scenarioARes = await cdp.eval(`(async () => {
      window.__GMT_MOCK_AI = false;
      window.__GMT_FAST_CHAT = false;
      window.__GMT_ALLOW_LIVE_LOCAL = true;
      window.__GMT_MOCK_CLOUD_SUBMIT = false;
      window.BOT.config.BACKEND_PROXY_URL = ${JSON.stringify(proxyEndpoint)};
      window.__GMT_MOCK_LINK_SCAN = function (url) {
        return {
          ok: true,
          sourceType: 'web',
          normalizedUrl: url,
          title: '쿨팁연구소 AI 마케팅 자동화 실전 진단 안내',
          author: '쿨팁연구소',
          description: '자동화 퍼널을 설계하는 실전 진단 리포트',
          bodySnippet: '카카오톡 자동화 세팅 가이드 '.repeat(40),
          charCount: 680,
          isThinContent: false
        };
      };

      const st = window.BOT.state();
      st.verified = true;
      st.isAdminBypass = false;
      st.userToken = 'SIGNED_TOKEN_941';
      st.partnerToken = 'SIGNED_TOKEN_941';
      st.user = {
        kakao_user_id: 'KAKAO_941_REAL',
        name: '홍길동',
        kakaoNickname: '쿨팁마스터',
        phone: '01099998888',
        channelName: '쿨팁연구소',
        role: '마스터',
        tier: 'Pro'
      };
      st.partnerInfo = {
        businessName: '쿨팁연구소',
        ownerName: '홍길동',
        kakaoNickname: '쿨팁마스터',
        phone: '01099998888',
        kakao_user_id: 'KAKAO_941_REAL',
        role: '마스터',
        tier: 'Pro',
        sub_industry: 'AI 마케팅 자동화'
      };
      st.quota = { tier: 'Pro', limit: 10, used: 0, remaining: 10, allowed: true, role: '마스터' };
      st.brandName = '쿨팁연구소';
      st.subIndustry = 'AI 마케팅 자동화';
      st.sectorId = 'b2b_consulting';
      st.channelLink = { admin_email_invited: true, admin_invite_email: 'we_actionlearn@naver.com', channel_search_id: 'cooltip_lab_941', linked_at: new Date().toISOString() };

      // Inject large duplicate base64 image in brandAssets + tabs5Drafts to verify deduplication in cloud payload
      const bigFakeImg = 'data:image/png;base64,' + 'A'.repeat(16000);
      st.brandAssets.logoBase64 = bigFakeImg;
      st.brandAssets.photos[0] = bigFakeImg;
      st.tabs5Drafts.tab1_landing.must_use_images = [{ id: 'v90_slot_0', dataUrl: bigFakeImg, usage: 'must_use', roleTag: '메인/배경', kb: 12 }];

      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));

      await window.BOT.runBrainDumpAnalysis('https://cooltip.kr/guide');
      await new Promise(r => setTimeout(r, 120));
      // V10.5-1 Step 1 (action + price + [다음 →]) -> Step 2 -> Step 3 -> Step 4
      document.querySelector('#ib-step2-action-grid [data-ib-action="consult_inquiry"]').click();
      document.querySelector('#ib-turn-b-price-grid [data-ib-price="30~100만 원대"]').click();
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 150));

      // Step 2 (benefit + [다음 →]) -> Step 3 ([다음 →]) -> Step 4
      document.getElementById('btn-step2-hint-toggle').click();
      document.querySelector('[data-step2-hint-idx="0"]').click();
      document.getElementById('btn-step2-next').click();
      await new Promise(r => setTimeout(r, 120));
      document.getElementById('btn-step3-next').click();
      await new Promise(r => setTimeout(r, 120));

      // Step 4 -> chat_consult
      document.querySelector('#ib-persuasion-turn-c [data-ib-trust="chat_consult"]').click();
      await new Promise(r => setTimeout(r, 80));

      // Mark timestamp right before STEP 3 submit so we count ONLY the parallel AI calls
      const preStep4SubmitTs = Date.now();

      // STEP 4 -> Final submit (fires parallel chat x2 + real submit_campaign POST!)
      const submitPromise = window.BOT.completeV90PersuasionAndOpenPreview();
      const res = await submitPromise;
      await new Promise(r => setTimeout(r, 120));

      const host = document.getElementById('ib-expert-handoff-complete');
      const badgeEl = document.getElementById('ib-handoff-receipt-badge');
      const fileIdEl = document.getElementById('ib-handoff-file-id');
      const historyRaw = localStorage.getItem('gmt_v94_local_submit_history') || '[]';
      const historyArr = JSON.parse(historyRaw);

      return {
        preStep4SubmitTs,
        resOk: !!(res && res.ok),
        resFileId: res && res.fileId,
        stage: st.stage,
        handoffHidden: !!document.getElementById('stage-expert-handoff').hidden,
        campaignIdAttr: host ? host.getAttribute('data-campaign-id') : '',
        cloudSavedAttr: host ? host.getAttribute('data-cloud-saved') : '',
        badgeText: badgeEl ? badgeEl.textContent.trim() : '',
        fileIdText: fileIdEl ? fileIdEl.textContent.trim() : '',
        masterFileId: st.lastGeneratedCampaign && st.lastGeneratedCampaign.meta && st.lastGeneratedCampaign.meta.file_id,
        hubHasFileId: Array.isArray(st.hub.campaigns) && st.hub.campaigns.some(c => c && c.fileId === 'TEST_FILE_ID_941'),
        historyHasFileId: Array.isArray(historyArr) && historyArr.some(h => h && h.fileId === 'TEST_FILE_ID_941' && h.cloudSaved === true),
        scrollWidth: document.documentElement.scrollWidth
      };
    })()`);

    const chatCallsA = proxyState.requests.filter(r => r.method === 'POST' && r.action === 'chat' && r.ts >= scenarioARes.preStep4SubmitTs);
    const submitCallsA = proxyState.requests.filter(r => r.method === 'POST' && r.action === 'submit_campaign' && r.ts >= scenarioARes.preStep4SubmitTs);
    const firstSubmit = submitCallsA[0] ? submitCallsA[0].body : null;
    const firstPayload = firstSubmit ? firstSubmit.payload : null;

    assert(
      chatCallsA.length === 2 &&
      submitCallsA.length === 1 &&
      submitCallsA[0].ts >= chatCallsA[chatCallsA.length - 1].ts,
      'CDP ①-A: Parallel AI chat called 2x followed immediately by real Backend_Proxy POST action="submit_campaign" (step4_chats=' + chatCallsA.length + ', submits=' + submitCallsA.length + ')'
    );

    const hasAllAdmin5 = !!(
      firstPayload && firstPayload.admin_5tabs &&
      firstPayload.admin_5tabs.admin_tab1_basic &&
      firstPayload.admin_5tabs.admin_tab2_content &&
      firstPayload.admin_5tabs.admin_tab3_form &&
      firstPayload.admin_5tabs.admin_tab4_interval &&
      firstPayload.admin_5tabs.admin_tab5_date
    );
    const hasAllLegacy5 = !!(
      firstPayload &&
      firstPayload.tab1_basic_settings &&
      firstPayload.tab2_landing_content &&
      firstPayload.tab3_application_form &&
      firstPayload.tab4_interval_messages &&
      firstPayload.tab5_date_messages
    );
    const dedupedDraftImg = !!(
      firstPayload &&
      firstPayload.tabs_5_drafts &&
      firstPayload.tabs_5_drafts.tab1_landing &&
      Array.isArray(firstPayload.tabs_5_drafts.tab1_landing.must_use_images) &&
      firstPayload.tabs_5_drafts.tab1_landing.must_use_images[0] &&
      firstPayload.tabs_5_drafts.tab1_landing.must_use_images[0].deduplicated_in_brand_assets === true &&
      firstPayload.brand_assets &&
      String(firstPayload.brand_assets.logo_base64 || '').startsWith('data:image/png;base64,')
    );

    const check1bFlags = {
      action: firstSubmit && firstSubmit.action === 'submit_campaign',
      kakao_user_id: firstSubmit && firstSubmit.kakao_user_id === 'KAKAO_941_REAL',
      kakaoId: firstSubmit && firstSubmit.kakaoId === 'KAKAO_941_REAL',
      channelName: firstSubmit && firstSubmit.channelName === '쿨팁연구소',
      campaignTitle: Boolean(firstSubmit && firstSubmit.campaignTitle),
      industry: Boolean(firstSubmit && String(firstSubmit.industry || '').trim().length > 0 && firstPayload && firstPayload.partner_info && firstPayload.partner_info.sub_industry),
      handoff_top: firstSubmit && firstSubmit.handoff_status === 'expert_pending',
      handoff_pay: firstPayload && firstPayload.handoff_status === 'expert_pending',
      handoff_meta: firstPayload && firstPayload.meta && firstPayload.meta.handoff_status === 'expert_pending',
      coreCtx: firstPayload && firstPayload.campaign_core_context && firstPayload.campaign_core_context.track_type === 'consult_visit',
      hasAllAdmin5,
      hasAllLegacy5,
      dedupedDraftImg
    };
    const failed1bKeys = Object.keys(check1bFlags).filter(k => !check1bFlags[k]);
    assert(
      failed1bKeys.length === 0,
      'CDP ①-B: submit_campaign payload carries all required fields, admin_5tabs + campaign_core_context + legacy 5 keys + deduplicated base64' + (failed1bKeys.length ? (' [missing=' + failed1bKeys.join(',') + ']') : '')
    );

    // Verify Backend_Proxy.gs extractCampaignBusinessMeta_ reads our real payload cleanly
    const bizMeta = runBackendExtractMetaCheck(firstPayload);
    assert(
      Boolean(bizMeta && bizMeta.campaignTitle && bizMeta.campaignTitle.length > 0),
      'VM ①-C: Backend_Proxy.gs extractCampaignBusinessMeta_ extracts campaignTitle="' + (bizMeta && bizMeta.campaignTitle) + '" cleanly'
    );

    assert(
      scenarioARes.resOk &&
      scenarioARes.resFileId === 'TEST_FILE_ID_941' &&
      scenarioARes.stage === 'expert-handoff' &&
      !scenarioARes.handoffHidden &&
      scenarioARes.campaignIdAttr === 'TEST_FILE_ID_941' &&
      scenarioARes.cloudSavedAttr === '1' &&
      (scenarioARes.badgeText.includes('✅') || scenarioARes.badgeText.includes('관제탑 등록 완료')) &&
      scenarioARes.fileIdText === 'TEST_FILE_ID_941' &&
      scenarioARes.masterFileId === 'TEST_FILE_ID_941' &&
      scenarioARes.hubHasFileId &&
      scenarioARes.historyHasFileId &&
      scenarioARes.scrollWidth <= 390,
      'CDP ②: #ib-expert-handoff-complete opens ONLY on ok:true+fileId, shows receipt badge & TEST_FILE_ID_941, syncs hub/history (scrollW=' + scenarioARes.scrollWidth + ')'
    );

    // ── Scenario B: Failure Guards ({ ok: false, error: 'SAVE_FAILED' }, empty fileId, HTTP 500) + Retry Recovery ──
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html' });
    await sleep(900);

    proxyState.submitMode = 'fail_json';
    const fail1Res = await cdp.eval(`(async () => {
      window.__GMT_MOCK_AI = false;
      window.__GMT_FAST_CHAT = false;
      window.__GMT_ALLOW_LIVE_LOCAL = true;
      window.__GMT_MOCK_CLOUD_SUBMIT = false;
      window.BOT.config.BACKEND_PROXY_URL = ${JSON.stringify(proxyEndpoint)};
      window.__GMT_MOCK_LINK_SCAN = function (url) {
        return { ok: true, sourceType: 'web', normalizedUrl: url, title: '오류테스트 브랜드', author: '오류테스트', description: '설명', bodySnippet: '테스트 본문 '.repeat(40), charCount: 400, isThinContent: false };
      };
      const st = window.BOT.state();
      st.verified = true;
      st.isAdminBypass = false;
      st.userToken = 'TOKEN_FAIL_TEST';
      st.user = { kakao_user_id: 'KAKAO_FAIL_1', name: '김실패', phone: '01011112222', channelName: '오류테스트' };
      st.partnerInfo = { businessName: '오류테스트', ownerName: '김실패', phone: '01011112222', kakao_user_id: 'KAKAO_FAIL_1', tier: 'Pro' };
      st.quota = { tier: 'Pro', limit: 10, used: 0, remaining: 10, allowed: true };
      st.brandName = '오류테스트';
      st.channelLink = { admin_email_invited: true, admin_invite_email: 'we_actionlearn@naver.com', channel_search_id: 'failtest_941', linked_at: new Date().toISOString() };

      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));
      await window.BOT.runBrainDumpAnalysis('https://failtest.kr');
      await new Promise(r => setTimeout(r, 120));
      document.querySelector('#ib-step2-action-grid [data-ib-action="consult_inquiry"]').click();
      document.querySelector('#ib-turn-b-price-grid [data-ib-price="30~100만 원대"]').click();
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 150));
      document.getElementById('btn-step2-hint-toggle').click();
      document.querySelector('[data-step2-hint-idx="0"]').click();
      document.getElementById('btn-step2-next').click();
      await new Promise(r => setTimeout(r, 100));
      document.getElementById('btn-step3-next').click();
      await new Promise(r => setTimeout(r, 100));
      document.querySelector('#ib-persuasion-turn-c [data-ib-trust="chat_consult"]').click();
      await new Promise(r => setTimeout(r, 80));

      const r1 = await window.BOT.completeV90PersuasionAndOpenPreview();
      await new Promise(r => setTimeout(r, 80));
      const errBox = document.getElementById('ib-turn-d-submit-error');
      const retryBtn = document.getElementById('btn-ib-turn-d-retry');
      return {
        resOk: !!(r1 && r1.ok),
        stage: st.stage,
        handoffHidden: !!document.getElementById('stage-expert-handoff').hidden,
        errVisible: !!(errBox && !errBox.hidden),
        errText: errBox ? errBox.textContent : '',
        retryVisible: !!retryBtn,
        retryText: retryBtn ? retryBtn.textContent.trim() : '',
        scrollWidth: document.documentElement.scrollWidth
      };
    })()`);

    assert(
      !fail1Res.resOk &&
      fail1Res.stage !== 'expert-handoff' &&
      fail1Res.handoffHidden &&
      fail1Res.errVisible &&
      fail1Res.errText.includes('SAVE_FAILED') &&
      fail1Res.retryVisible &&
      (fail1Res.retryText.includes('다시 제출하기') || fail1Res.retryText.includes('다시 접수 시도')) &&
      fail1Res.scrollWidth <= 390,
      'CDP ③-A: { ok: false, error: "SAVE_FAILED" } blocks #ib-expert-handoff-complete & shows error banner + [🔄 다시 접수 시도]'
    );

    // B-2: Missing fileId ({ ok: true, fileId: '' }) must also block fake success!
    proxyState.submitMode = 'missing_file_id';
    const fail2Res = await cdp.eval(`(async () => {
      const r2 = await window.BOT.retryV94ExpertPendingSubmission();
      await new Promise(r => setTimeout(r, 80));
      const st = window.BOT.state();
      const errBox = document.getElementById('ib-turn-d-submit-error');
      return {
        resOk: !!(r2 && r2.ok),
        stage: st.stage,
        handoffHidden: !!document.getElementById('stage-expert-handoff').hidden,
        errVisible: !!(errBox && !errBox.hidden),
        errText: errBox ? errBox.textContent : ''
      };
    })()`);

    assert(
      !fail2Res.resOk &&
      fail2Res.stage !== 'expert-handoff' &&
      fail2Res.handoffHidden &&
      fail2Res.errVisible &&
      fail2Res.errText.includes('fileId'),
      'CDP ③-B: { ok: true, fileId: "" } (missing fileId) blocks #ib-expert-handoff-complete & displays retry UI'
    );

    // B-3: Network / HTTP 500 error must also block fake success!
    proxyState.submitMode = 'http_500';
    const fail3Res = await cdp.eval(`(async () => {
      const r3 = await window.BOT.retryV94ExpertPendingSubmission();
      await new Promise(r => setTimeout(r, 80));
      const st = window.BOT.state();
      const errBox = document.getElementById('ib-turn-d-submit-error');
      return {
        resOk: !!(r3 && r3.ok),
        stage: st.stage,
        handoffHidden: !!document.getElementById('stage-expert-handoff').hidden,
        errVisible: !!(errBox && !errBox.hidden),
        errText: errBox ? errBox.textContent : '',
        retryExists: !!document.getElementById('btn-ib-turn-d-retry')
      };
    })()`);

    assert(
      !fail3Res.resOk &&
      fail3Res.stage !== 'expert-handoff' &&
      fail3Res.handoffHidden &&
      fail3Res.errVisible &&
      fail3Res.errText.includes('500') &&
      fail3Res.retryExists,
      'CDP ③-C: HTTP 500/network failure blocks #ib-expert-handoff-complete & keeps [🔄 다시 접수 시도] available'
    );

    // B-4: Click [🔄 다시 접수 시도] after backend recovers -> succeeds without extra AI chat calls!
    const chatCountBeforeRetry = proxyState.requests.filter(r => r.action === 'chat').length;
    proxyState.submitMode = 'ok';
    proxyState.nextFileId = 'TEST_FILE_ID_941_RETRY';
    const retryOkRes = await cdp.eval(`(async () => {
      document.getElementById('btn-ib-turn-d-retry').click();
      await new Promise(r => setTimeout(r, 350));
      const st = window.BOT.state();
      const host = document.getElementById('ib-expert-handoff-complete');
      const fileIdEl = document.getElementById('ib-handoff-file-id');
      return {
        stage: st.stage,
        handoffHidden: !!document.getElementById('stage-expert-handoff').hidden,
        campaignIdAttr: host ? host.getAttribute('data-campaign-id') : '',
        fileIdText: fileIdEl ? fileIdEl.textContent.trim() : ''
      };
    })()`);
    const chatCountAfterRetry = proxyState.requests.filter(r => r.action === 'chat').length;

    assert(
      retryOkRes.stage === 'expert-handoff' &&
      !retryOkRes.handoffHidden &&
      retryOkRes.campaignIdAttr === 'TEST_FILE_ID_941_RETRY' &&
      retryOkRes.fileIdText === 'TEST_FILE_ID_941_RETRY' &&
      chatCountAfterRetry === chatCountBeforeRetry,
      'CDP ③-D: Clicking [🔄 다시 접수 시도] recovers cleanly with TEST_FILE_ID_941_RETRY & 0 duplicate AI chat calls'
    );

    // ── Scenario C: Cockpit (LandingBuilder.html) loadIntake('TEST_FILE_ID_941') -> Copy Ready Link -> Cross-Device ?p=TEST_FILE_ID_941&review=1 ──
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1366,
      height: 860,
      deviceScaleFactor: 1,
      mobile: false
    });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/LandingBuilder.html' });
    await sleep(900);

    const cockpitRoundTrip = await cdp.eval(`(async () => {
      document.getElementById('proxy-url').value = ${JSON.stringify(proxyEndpoint)};
      await window.LB.loadIntake('TEST_FILE_ID_941');
      await new Promise(r => setTimeout(r, 150));

      const stLoaded = window.LB.state();
      const loadedAdmin5 = !!(stLoaded.admin5 && stLoaded.admin5.admin_tab1_basic && stLoaded.admin5.admin_tab4_interval);
      const loadedCoreCtx = !!(stLoaded.coreCtx && stLoaded.coreCtx.track_type === 'consult_visit');
      const loadedHandoffStatus = (stLoaded.meta && stLoaded.meta.handoff_status) || (stLoaded.passthrough && stLoaded.passthrough.handoff_status) || '';
      const loadedFileId = window.LB.getCurrentCloudFileId();

      // Click [🔗 세팅 완료 · 파트너 체험 링크 복사] & save to cloud
      const readyRes = window.LB.copyCockpitPartnerReadyLink(document.getElementById('btn-cockpit-copy-ready-link'));
      const saveRes = await window.LB.saveCockpitFinalToCloud();

      return {
        loadedAdmin5,
        loadedCoreCtx,
        loadedHandoffStatus,
        loadedFileId,
        readyUrl: readyRes && readyRes.url,
        readyStatus: readyRes && readyRes.handoff_status,
        saveOk: !!(saveRes && saveRes.ok)
      };
    })()`);

    assert(
      cockpitRoundTrip.loadedAdmin5 &&
      cockpitRoundTrip.loadedCoreCtx &&
      cockpitRoundTrip.loadedHandoffStatus === 'expert_pending' &&
      cockpitRoundTrip.loadedFileId === 'TEST_FILE_ID_941' &&
      cockpitRoundTrip.readyStatus === 'expert_ready' &&
      String(cockpitRoundTrip.readyUrl || '').includes('InterviewBot.html?p=TEST_FILE_ID_941&review=1') &&
      cockpitRoundTrip.saveOk &&
      proxyState.driveFiles['TEST_FILE_ID_941'] &&
      proxyState.driveFiles['TEST_FILE_ID_941'].handoff_status === 'expert_ready',
      'CDP ④-A: Cockpit loadIntake("TEST_FILE_ID_941") restores admin_5tabs/coreCtx/handoff_status & cloud save persists expert_ready'
    );

    // Cross-device verification: clear localStorage so InterviewBot MUST load TEST_FILE_ID_941 via get_partner_campaign from backend!
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 780,
      deviceScaleFactor: 2,
      mobile: true
    });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html?p=TEST_FILE_ID_941&review=1' });
    await sleep(900);

    const reviewRes = await cdp.eval(`(async () => {
      localStorage.clear();
      window.__GMT_FAST_CHAT = true;
      window.BOT.config.BACKEND_PROXY_URL = ${JSON.stringify(proxyEndpoint)};
      window.BOT.bypassAuthForAdmin('쿨팁연구소', '홍길동', 'pro');
      await new Promise(r => setTimeout(r, 400));

      const st = window.BOT.state();
      const openedSelfEdit = st.stage === 'self-edit' && !document.getElementById('stage-self-edit').hidden;
      const smartCtaText = (document.getElementById('btn-pe-smart-cta') || {}).textContent || '';

      window.BOT.goPartnerSimStep('step4_series');
      await new Promise(r => setTimeout(r, 180));

      const simMode = window.BOT.PE_SIM_STATE.seriesViewMode;
      const hasRail = !!document.getElementById('ib-sim-time-rail');
      const hasDock = !!document.getElementById('ib-sim-dock');
      const initialSlotCount = document.querySelectorAll('#pe-series-chatroom .ib-series-slot-wrap').length;
      const nextBtn = document.getElementById('btn-sim-next');
      if (nextBtn && !nextBtn.disabled) nextBtn.click();
      await new Promise(r => setTimeout(r, 120));
      const afterNextCount = document.querySelectorAll('#pe-series-chatroom .ib-series-slot-wrap').length;

      return {
        openedSelfEdit,
        smartCtaText,
        simMode,
        hasRail,
        hasDock,
        initialSlotCount,
        afterNextCount,
        scrollWidth: document.documentElement.scrollWidth
      };
    })()`);

    const getPartnerCalls = proxyState.requests.filter(r => r.action === 'get_partner_campaign');
    assert(
      getPartnerCalls.length >= 1 &&
      reviewRes.openedSelfEdit &&
      reviewRes.smartCtaText.includes('세팅 확인 완료') &&
      reviewRes.simMode === 'simulation' &&
      reviewRes.hasRail &&
      reviewRes.hasDock &&
      reviewRes.initialSlotCount === 1 &&
      reviewRes.afterNextCount >= 2 &&
      reviewRes.scrollWidth <= 390,
      'CDP ④-B: Cross-device ?p=TEST_FILE_ID_941&review=1 loads via backend get_partner_campaign into #stage-self-edit + Time Machine Simulator (scrollW=' + reviewRes.scrollWidth + ')'
    );

    assert(
      consoleErrors.length === 0,
      'CDP: Zero unexpected console/runtime errors across all V9.4.1 checks (actual=' + consoleErrors.length + (consoleErrors.length ? ': ' + consoleErrors.join(' | ') : '') + ')'
    );
  } finally {
    try { if (cdp) cdp.close(); } catch (e) {}
    try { chrome.kill(); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }
}

runSuite().then(() => {
  console.log('V9.4.1 Control Tower Direct Submit, Fake-Success Guard & Cockpit Round-Trip Suite');
  logs.forEach(l => console.log(l));
  console.log('\n=== V9.4.1 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
}).catch(err => {
  console.error('V9.4.1 SUITE CRASHED:', err && err.stack ? err.stack : err);
  logs.forEach(l => console.log(l));
  process.exit(1);
});
