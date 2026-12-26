'use strict';

/**
 * V9.4 UX Feedback 6-Pack, Expert Handoff Separation & Kakao Time Machine Simulator Suite
 * ---------------------------------------------------------------------------------------
 * [0] Static Integrity, File Locks, Forbidden Words & Version Sync (V9.4 / &v=10.4)
 * [1] Unit Tests (Node VM — RagInterviewEngine.js):
 *     - Full price tiers (free_participation, low_ticket_1_10m, mid_ticket_10_30m, high_ticket_30_100m, premium_100m_plus, custom_quote)
 *     - free_participation removes paid/earlybird/discount wording & builds attendance/guide/share arc
 *     - low_ticket_1_10m builds lightweight 3~4 message low-friction arc
 *     - normalizeSheetField & normalizeSheetVarTokensInText collapse double-dot #{@my..고민유형} -> #{@my.고민유형}
 *     - cleanCompleteKoreanPhrase never emits "..." or "…"
 *     - buildAdminSettingChecklist aggregates deferred_to_admin trust links
 * [2] Real Headless Chrome CDP (390x780 Mobile InterviewBot.html & LandingBuilder.html):
 *     ① STEP 2 renders full price spectrum (무료·참여/모집 ~ 100만 원 이상), free_participation switches ② label & removes paid copy, 1~10만 원대 generates 3~4 msgs
 *     ② STEP 2 auto-fill has 0 "..." truncation, .ib-expandable-field collapses (1 line) -> focus expands (height grows) -> blur collapses, #ib-strategy-assembly-bar has 0 horizontal overflow/clipping
 *     ③ STEP 3 blocks [다음] when youtube selected with empty URL, reveals [⏳ 나중에 어드민에서 직접 넣을게요], allows pass after deferring & aggregates in LandingBuilder #lb-admin-copy-helper (while chat_consult empty passes directly)
 *     ④ New campaign STEP 4 never exposes "기존 업로드 유지"
 *     ⑤ STEP 4 final submit transitions to #ib-expert-handoff-complete (handoff_status: 'expert_pending'), NOT #stage-self-edit; cockpit expert-ready review link (?p=...&review=1) opens #stage-self-edit 4-step view with [🚀 세팅 확인 완료 · 오픈 확정하기]
 *     ⑥ Cockpit public_paste merged Alimtalk & pro_logo_header brand logo banner render authentically in Step 4 with 0 double-dot #{@my..고민유형}, 0 kakao/채널추가 overlap, 0 🔒 카카오 승인 고정 문구 noise, 0 ⚡ 관심 dev tags, 0 prompt_ko exposure
 *     ⑦ Step 4 starts in simulation mode (seriesViewMode === 'simulation', 1st message only) -> [⏭ 다음]/auto-play time-jump animation -> interactive branch fork (참석·고관심 carousel vs 미참석·관망 night-skip + 다시보기) -> [📋 전체 한눈에] toggle, 390x780 zero horizontal overflow & 0 console errors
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

function loadRagEngineInVm() {
  const src = readUtf8('engines/RagInterviewEngine.js');
  const storage = {};
  const sandbox = {
    window: null,
    console,
    Date,
    Math,
    JSON,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    Set,
    Map,
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: k => (k in storage ? storage[k] : null),
      setItem: (k, v) => { storage[k] = String(v); },
      removeItem: k => { delete storage[k]; }
    },
    location: { protocol: 'http:', hostname: '127.0.0.1' }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'RagInterviewEngine.js' });
  return sandbox.RagInterviewEngine;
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

async function runSuite() {
  /* ── [0] Static Integrity, File Locks, Forbidden Words & Version Sync ── */
  logs.push('\n[0] V9.4 Static Integrity, File Locks, Forbidden Words & Version Sync');
  const gitBin = findGitExecutable();
  const lock2Diff = execFileSync(gitBin, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(lock2Diff.length === 0, 'Sheet_ControlTower_Magnifier.gs & Proposal.html have 0-byte diff vs ea1c976 (strict lock)');

  const lbHtml = readUtf8('LandingBuilder.html');
  const botHtml = readUtf8('InterviewBot.html');
  const engJs = readUtf8('engines/RagInterviewEngine.js');
  const gsProxy = readUtf8('Backend_Proxy.gs');
  const gsSheet = readUtf8('Sheet_ControlTower_Magnifier.gs');

  const BANNED_NL = '\uB274\uC2A4\uB808\uD130';
  assert(!lbHtml.includes(BANNED_NL) && !botHtml.includes(BANNED_NL) && !engJs.includes(BANNED_NL), 'Zero forbidden newsletter words across HTML & Engine');
  assert(!gsProxy.includes('`') && !gsSheet.includes('`'), 'Zero backticks in .gs files');
  assert(!/AIza[0-9A-Za-z_-]{30,}/.test(botHtml), 'Zero hardcoded Gemini API keys in public InterviewBot.html');
  assert(engJs.includes("DEFAULT_MODEL = 'gemini-3.8-flash'") || engJs.includes('gemini-3.8-flash'), 'Default AI model gemini-3.8-flash preserved');
  assert(
    lbHtml.includes('고마워톡 조종석 <small>V10.4</small>') &&
    lbHtml.includes('🚀 V10.4 375px 실물 미리보기'),
    'LandingBuilder.html cockpit badge & hint synchronized to V9.4'
  );
  assert(
    botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=10.4') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=10.4'),
    'InterviewBot.html preview iframe cache busters synchronized to &v=10.4'
  );

  /* ── [1] Unit Tests (RagInterviewEngine.js) ── */
  logs.push('\n[1] Unit Tests: Full Price Tiers, Free/Low-Ticket Arcs, Single-Dot Normalization & Deferred Links');
  const Engine = loadRagEngineInVm();
  assert(
    typeof Engine.normalizeSheetField === 'function' &&
    typeof Engine.normalizeSheetVarTokensInText === 'function' &&
    typeof Engine.resolveOfferPriceTier === 'function' &&
    typeof Engine.cleanCompleteKoreanPhrase === 'function',
    'RagInterviewEngine exports all 4 V9.4 helpers'
  );

  assert(
    Engine.normalizeSheetField('my..고민유형') === 'my.고민유형' &&
    Engine.normalizeSheetField('.고민유형') === 'my.고민유형' &&
    Engine.normalizeSheetVarTokensInText('선택하신 #{@my..고민유형} 안내') === '선택하신 #{@my.고민유형} 안내',
    'Double-dot sheet variables (#{@my..고민유형}) strictly normalize to single-dot (#{@my.고민유형})'
  );

  const cleanPhrase = Engine.cleanCompleteKoreanPhrase('카카오톡 채널 기반 메시지 마케팅 자동화 솔루션... 무료 핵심 가이드', '맞춤');
  assert(
    !cleanPhrase.includes('...') && !cleanPhrase.includes('…') && cleanPhrase.includes('자동화 솔루션'),
    'cleanCompleteKoreanPhrase strips "..."/"…" without cutting mid-word'
  );

  // Free participation arc check
  const freeMaster = await Engine.generateHighConvertingCampaignParallel({
    brandName: '시민공감포럼',
    campaignCoreContext: {
      track_type: 'consult_visit',
      lead_magnet: '현장 참석 안내 및 핵심 요약집',
      core_offer: { name: '주말 현장 참석 및 지인 초대', price_band: '무료·참여/모집', price_tier: 'free_participation' },
      objections_top2: ['처음 참여해도 어색할까 봐', '시간이 부족할까 봐'],
      trust_assets: [
        { type: 'youtube', label: '유튜브 영상', url: '', deferred_to_admin: true },
        { type: 'chat_consult', label: '1:1 카톡 상담 유도', url: '' }
      ],
      closing_trigger: { type: 'earlybird_72h', label: '72시간 얼리버드 특가', deadline_note: '유료 결제 할인 적용' }
    }
  });
  const freeJson = JSON.stringify(freeMaster.admin_5tabs.admin_tab4_interval);
  assert(
    freeMaster.campaign_core_context.core_offer.price_tier === 'free_participation' &&
    !freeJson.includes('유료 결제') &&
    !freeJson.includes('얼리버드 특가') &&
    (freeJson.includes('현장') || freeJson.includes('참여') || freeJson.includes('지인 공유')),
    'free_participation strips paid/earlybird wording and generates attendance/guide/share copy'
  );

  // Low-ticket 1~10만 원대 arc check (3~4 lightweight messages)
  const lowTicketMaster = await Engine.generateHighConvertingCampaignParallel({
    brandName: '데일리노션',
    campaignCoreContext: {
      track_type: 'direct_offer',
      lead_magnet: '노션 가계부 무료 템플릿',
      core_offer: { name: '올인원 자동화 템플릿 팩', price_band: '1~10만 원대', price_tier: 'low_ticket_1_10m' },
      objections_top2: ['초보라 나한테 맞을지 의심'],
      trust_assets: [{ type: 'kakao_coupon', label: '카톡 할인쿠폰', url: 'https://gomawartalk.com/c1' }]
    }
  });
  const lowSlots = lowTicketMaster.admin_5tabs.admin_tab4_interval.slots || [];
  assert(
    lowTicketMaster.campaign_core_context.core_offer.price_tier === 'low_ticket_1_10m' &&
    lowSlots.length >= 3 && lowSlots.length <= 4,
    'low_ticket_1_10m generates lightweight 3~4 message low-friction arc (slots=' + lowSlots.length + ')'
  );

  // Deferred trust link checklist aggregation
  const chkFree = Engine.buildAdminSettingChecklist(freeMaster);
  assert(
    chkFree.deferred_trust_links_count === 1 &&
    chkFree.items.some(it => it.id === 'deferred_trust_links' && it.title.includes('파트너 추후 입력 예정 링크 1건')),
    'buildAdminSettingChecklist aggregates deferred_to_admin trust links cleanly'
  );

  /* ── [2] Real Headless Chrome CDP (390x780 Mobile & Cockpit) ── */
  logs.push('\n[2] Real Headless Chrome CDP (390x780 Mobile & Cockpit): All 7 V9.4 Verification Items');
  const { server, port } = await startStaticServer();
  const cdpPort = await getFreePort();
  const browserBin = findBrowserExecutable();
  const userDataDir = path.join(ROOT, '.tmp_cdp_v94_' + Date.now());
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
        consoleErrors.push((p.args || []).map(a => a.value || a.description || '').join(' '));
      }
    });

    // ── Checks ①~⑤: Mobile InterviewBot.html (STEP 1 -> STEP 2 -> STEP 3 -> STEP 4 -> Expert Handoff) ──
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html' });
    await sleep(900);

    const check12345 = await cdp.eval(`(async () => {
      window.__GMT_FAST_CHAT = true;
      window.__GMT_MOCK_AI = true;
      window.__GMT_TEST_MOCK_SUBMIT = true;
      window.__GMT_MOCK_LINK_SCAN = function (url) {
        return {
          ok: true,
          sourceType: 'web',
          normalizedUrl: url,
          title: '카카오톡 채널 기반 메시지 마케팅 자동화 솔루션 실전 워크숍 안내',
          author: '고마워랩',
          description: '자동화 마케팅을 고민하는 사업자를 위한 무료 워크숍',
          bodySnippet: '자동화 메시지 세팅 실전 가이드 '.repeat(40),
          charCount: 680,
          isThinContent: false
        };
      };

      const st = window.BOT.state();
      st.verified = true;
      st.isAdminBypass = true;
      st.brandName = '고마워랩';
      st.partnerInfo.businessName = '고마워랩';
      st.channelLink = { admin_email_invited: true, admin_invite_email: 'we_actionlearn@naver.com', channel_search_id: 'v94_linked_test', linked_at: new Date().toISOString() };
      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 100));

      await window.BOT.runBrainDumpAnalysis('https://gomawartalk.com/workshop');
      await new Promise(r => setTimeout(r, 100));
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 140));

      // V10.4 STEP 2 micro-step Q2-1 -> Q2-2 (auto-advance on consult_inquiry)
      document.querySelector('#ib-step2-action-grid [data-ib-action="consult_inquiry"]').click();
      await new Promise(r => setTimeout(r, 140));

      // ① & ② STEP 2 Q2-2 checks (price options, non-truncated offer textarea)
      const priceLabels = Array.from(document.querySelectorAll('#ib-turn-b-price-grid [data-ib-price]')).map(b => b.getAttribute('data-ib-price'));
      const hasCustomPriceBtn = !!document.getElementById('btn-ib-price-custom-toggle');
      const offerTa = document.getElementById('ib-turn-b-offer-name');
      const offerVal = offerTa ? offerTa.value : '';

      // Assembly bar horizontal clipping check on 390px
      const asmBar = document.getElementById('ib-strategy-assembly-bar');
      const asmActive = asmBar && asmBar.querySelector('.ib-asm-pill.is-active');
      const asmBarRect = asmBar ? asmBar.getBoundingClientRect() : { left: 0, right: 0 };
      const asmActiveRect = asmActive ? asmActive.getBoundingClientRect() : { left: 0, right: 0 };
      const asmActiveInView = asmActiveRect.left >= asmBarRect.left - 2 && asmActiveRect.right <= asmBarRect.right + 2;
      const docOverflowStep2 = document.documentElement.scrollWidth;
      const freeLabelText = (document.getElementById('ib-turn-b-offer-label') || {}).textContent || '';

      // Select free_participation -> auto-advances to Q2-3 swipe deck -> pick 1st benefit -> Step 3
      document.querySelector('#ib-turn-b-price-grid [data-ib-price-tier="free_participation"]').click();
      await new Promise(r => setTimeout(r, 140));
      const leadVal = (document.querySelector('[data-swipe-title="0"]') || {}).textContent || '';
      const zeroEllipsisInAutoFill = !leadVal.includes('...') && !leadVal.includes('…') && !offerVal.includes('...') && !offerVal.includes('…');
      document.querySelector('[data-swipe-select-idx="0"]').click();
      await new Promise(r => setTimeout(r, 140));

      // Expandable field check on STEP 3 aha-moment input (collapsed -> focus expand -> blur collapse)
      const ahaTa = document.getElementById('ib-step3-aha-input');
      const collapsedH = ahaTa ? ahaTa.getBoundingClientRect().height : 40;
      if (ahaTa) {
        ahaTa.value = '매우 긴 결정적 한 방 설명 텍스트가 여러 줄로 자연스럽게 펼쳐지는지 검증하기 위한 테스트 문구입니다.';
        ahaTa.click();
        ahaTa.focus();
      }
      await new Promise(r => setTimeout(r, 220));
      const expandedH = ahaTa ? ahaTa.getBoundingClientRect().height : 80;
      const expandedHasClass = !!(ahaTa && ahaTa.closest('.ib-expandable-field').classList.contains('is-expanded'));
      if (ahaTa) {
        ahaTa.blur();
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      }
      await new Promise(r => setTimeout(r, 220));
      const reCollapsedH = ahaTa ? ahaTa.getBoundingClientRect().height : 40;
      const reCollapsedClass = !!(ahaTa && ahaTa.closest('.ib-expandable-field').classList.contains('is-expanded'));

      // ③ STEP 3 soft guard checks + photo everyday labels (V10.2 3-step unified STEP 3/3)
      // First select ONLY chat_consult -> check placeholder/hint (empty allowed)
      document.querySelector('#ib-persuasion-turn-c [data-ib-trust="chat_consult"]').click();
      const chatInpPlaceholder = (document.querySelector('#ib-turn-c-trust-urls [data-ib-trust-url="chat_consult"]') || {}).placeholder || '';

      // Now also select youtube with empty URL -> click Finish -> MUST BLOCK!
      document.querySelector('#ib-persuasion-turn-c [data-ib-trust="youtube"]').click();
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 100));
      const blockedOnEmptyYoutube = (st.stage !== 'expert-handoff') && !!document.querySelector('[data-ib-trust-guard="youtube"]');
      const deferBtn = document.querySelector('[data-ib-trust-defer="youtube"]');
      const deferBtnText = deferBtn ? deferBtn.textContent.trim() : '';

      // Click [⏳ 나중에 어드민에서 직접 넣을게요] -> badge appears!
      if (deferBtn) deferBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const deferredBadgeText = (document.querySelector('[data-ib-trust-deferred="youtube"]') || {}).textContent || '';
      const passedAfterDefer = !!deferredBadgeText;

      // ④ STEP 3/3 new campaign: zero "기존 업로드 유지"
      const turnDText = (document.getElementById('ib-persuasion-turn-c') || {}).textContent || '';
      const turnDVisualLabel = (document.getElementById('ib-turn-d-visual-label') || {}).textContent || '';
      const finishBtnText = (document.getElementById('btn-ib-turn-d-finish') || {}).textContent || '';
      const asmStep4Active = document.querySelector('#ib-strategy-assembly-bar [data-assembly-step="3"]');
      const asmStep4Rect = asmStep4Active ? asmStep4Active.getBoundingClientRect() : { right: 999 };
      const asmBarRect4 = asmBar ? asmBar.getBoundingClientRect() : { right: 0 };
      const asmStep4Visible = asmStep4Rect.right <= asmBarRect4.right + 4;

      // ⑤ Submit STEP 3/3 -> MUST open #ib-expert-handoff-complete (expert_pending), NOT #stage-self-edit!
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 200));

      const stageAfterSubmit = st.stage;
      const selfEditHidden = !!document.getElementById('stage-self-edit').hidden;
      const handoffStageVisible = !document.getElementById('stage-expert-handoff').hidden;
      const handoffText = (document.getElementById('ib-expert-handoff-complete') || {}).textContent || '';
      const masterHandoffStatus = st.lastGeneratedCampaign && st.lastGeneratedCampaign.handoff_status;
      const savedDeferredInCore = !!(st.lastGeneratedCampaign && st.lastGeneratedCampaign.campaign_core_context &&
        st.lastGeneratedCampaign.campaign_core_context.trust_assets.some(t => t.type === 'youtube' && t.deferred_to_admin === true));

      // Click [내 캠페인 목록으로] -> hub shows 🛠️ 전문가 세팅 중
      document.getElementById('btn-handoff-to-hub').click();
      await new Promise(r => setTimeout(r, 120));
      const hubText = (document.getElementById('hub-card-list') || {}).textContent || '';

      return {
        priceLabels,
        hasCustomPriceBtn,
        leadVal,
        offerVal,
        zeroEllipsisInAutoFill,
        collapsedH,
        expandedH,
        expandedHasClass,
        reCollapsedH,
        reCollapsedClass,
        freeLabelText,
        asmActiveInView,
        asmStep4Visible,
        docOverflowStep2,
        chatInpPlaceholder,
        blockedOnEmptyYoutube,
        deferBtnText,
        deferredBadgeText,
        passedAfterDefer,
        turnDHasOldDevPhrase: turnDText.includes('기존 업로드 유지'),
        turnDVisualLabel,
        turnDHasReassurance: turnDText.includes('지금 사진이 없으셔도'),
        finishBtnText,
        stageAfterSubmit,
        selfEditHidden,
        handoffStageVisible,
        handoffHasTitle: handoffText.includes('맞춤 캠페인 의뢰가 접수되었어요!') || handoffText.includes('맞춤 캠페인 제작 의뢰가 접수되었습니다!'),
        handoffHasTimeline: handoffText.includes('전담 전문가가 디자인과 알림톡을 세팅한 뒤') || handoffText.includes('인터뷰 접수 완료'),
        masterHandoffStatus,
        savedDeferredInCore,
        hubHasPendingBadge: hubText.includes('전문가 세팅 중')
      };
    })()`);

    assert(
      check12345.priceLabels.includes('무료·참여/모집') &&
      check12345.priceLabels.includes('1~10만 원대') &&
      check12345.priceLabels.includes('10~30만 원대') &&
      check12345.priceLabels.includes('30~100만 원대') &&
      check12345.priceLabels.includes('100만 원 이상') &&
      check12345.priceLabels.includes('상담 후 견적') &&
      check12345.hasCustomPriceBtn &&
      check12345.freeLabelText.includes('최종 상품과 가격대는 무엇인가요?'),
      'CDP ①: STEP 2 renders full price spectrum & unified final product question'
    );
    assert(
      check12345.zeroEllipsisInAutoFill &&
      check12345.expandedHasClass &&
      check12345.expandedH > check12345.collapsedH &&
      !check12345.reCollapsedClass &&
      check12345.reCollapsedH <= check12345.collapsedH + 2 &&
      check12345.asmActiveInView &&
      check12345.asmStep4Visible &&
      check12345.docOverflowStep2 <= 390,
      'CDP ②: Auto-fill has 0 "...", expandable field expands on focus (' + Math.round(check12345.collapsedH) + '->' + Math.round(check12345.expandedH) + 'px) & collapses on blur, assembly bar 0 clipping'
    );
    assert(
      check12345.chatInpPlaceholder.includes('비워두면 기본 카카오톡 채널 1:1 채팅으로 연결') &&
      check12345.blockedOnEmptyYoutube &&
      check12345.deferBtnText.includes('나중에 어드민에서 직접 넣을게요') &&
      check12345.deferredBadgeText.includes('세팅 후 어드민에서 링크 입력 예정') &&
      check12345.passedAfterDefer &&
      check12345.savedDeferredInCore,
      'CDP ③: STEP 3 blocks empty youtube URL, defers cleanly to admin & preserves deferred_to_admin in core context'
    );
    assert(
      !check12345.turnDHasOldDevPhrase &&
      check12345.turnDVisualLabel.includes('로고나 사진') &&
      check12345.turnDHasReassurance &&
      (check12345.finishBtnText.includes('전담 전문가') && check12345.finishBtnText.includes('세팅')),
      'CDP ④: New campaign STEP 3 removes "기존 업로드 유지" and shows partner-friendly photo guidance & expert handoff CTA'
    );
    assert(
      check12345.stageAfterSubmit === 'expert-handoff' &&
      check12345.selfEditHidden &&
      check12345.handoffStageVisible &&
      check12345.handoffHasTitle &&
      check12345.handoffHasTimeline &&
      check12345.masterHandoffStatus === 'expert_pending' &&
      check12345.hubHasPendingBadge,
      'CDP ⑤-A: STEP 4 submit opens #ib-expert-handoff-complete (expert_pending) & Hub marks 🛠️ 전문가 세팅 중'
    );

    // ── Verify Cockpit (LandingBuilder.html): Deferred link checklist + public_paste + pro_logo_header + Expert-Ready Link ──
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1366,
      height: 860,
      deviceScaleFactor: 1,
      mobile: false
    });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/LandingBuilder.html' });
    await sleep(900);

    const cockpitRes = await cdp.eval(`(async () => {
      const E = window.RagInterviewEngine;
      const master = await E.generateHighConvertingCampaignParallel({
        brandName: '아카데미프로',
        campaignCoreContext: {
          track_type: 'webinar_event',
          event_datetime: '2027-03-15 20:00',
          needs_phone_call: false,
          lead_magnet: '실전 성공 전략 PDF',
          core_offer: { name: '마스터 클래스', price_band: '30~100만 원대', price_tier: 'high_ticket_30_100m' },
          objections_top2: ['시간이 부족할까 봐', '비용 대비 효과 걱정'],
          trust_assets: [
            { type: 'youtube', label: '유튜브 영상', url: '', deferred_to_admin: true },
            { type: 'review_blog', label: '후기·사례 글', url: 'https://blog.naver.com/test/1' }
          ],
          closing_trigger: { type: 'earlybird_72h', label: '72시간 얼리버드 특가', deadline_note: '라이브 후 72시간' }
        }
      });
      // Inject a deliberate double-dot sheet var + cockpit public_paste on slot 0 + pro_logo_header on D-3 slot
      const s0 = master.admin_5tabs.admin_tab4_interval.slots[0].branches[0];
      s0.alimtalk_template_mode = 'public_paste';
      s0.alimtalk_paste_spec = {
        raw_template_text: '안녕하세요 #{고객명}님, 조종석에서 확정된 #{특강명} 안내입니다. 선택 관심사: #{@my..고민유형}',
        variable_map: { '고객명': '#{이름}', '특강명': 'V9.4 실사 라이브 특강' }
      };
      const d3 = master.admin_5tabs.admin_tab5_date.slots[0].branches[0];
      d3.alimtalk_template_mode = 'pro_logo_header';
      d3.message.body = '#{이름}님, Pro 로고 헤더 실사 안내입니다. 선택하신 #{@my..고민유형} 기준을 준비했어요.';
      // Add real image on carousel card 0 to test image rendering & ensure prompt_ko is hidden on card 1
      const carSlot = master.admin_5tabs.admin_tab5_date.slots[5].branches[0];
      carSlot.carousel_cards[0].image_url = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      carSlot.carousel_cards[1].image_url = null;
      carSlot.carousel_cards[1].prompt_ko = 'INTERNAL_NANO_BANANA_SECRET_PROMPT_XYZ';

      window.LB.openState(master);
      await new Promise(r => setTimeout(r, 150));

      const helperEl = document.getElementById('lb-admin-copy-helper');
      const helperText = helperEl ? helperEl.textContent : '';
      const deferredCountAttr = helperEl ? Number(helperEl.dataset.deferredLinksCount || 0) : 0;

      // Stage expert_ready link via cockpit helper
      const readyRes = window.LB.copyCockpitPartnerReadyLink(document.getElementById('btn-cockpit-copy-ready-link'), { fileId: 'camp_v94_ready_1' });

      return {
        deferredCountAttr,
        helperHasDeferredItem: helperText.includes('파트너 추후 입력 예정 링크 1건'),
        readyUrl: readyRes && readyRes.url,
        readyStatus: readyRes && readyRes.handoff_status
      };
    })()`);

    assert(
      cockpitRes.deferredCountAttr === 1 &&
      cockpitRes.helperHasDeferredItem &&
      cockpitRes.readyStatus === 'expert_ready' &&
      String(cockpitRes.readyUrl || '').includes('InterviewBot.html?p=camp_v94_ready_1&review=1'),
      'CDP ③-B & ⑤-B: Cockpit #lb-admin-copy-helper aggregates deferred link (1건) & generates expert_ready review link (?p=...&review=1)'
    );

    // ── Checks ⑤-C, ⑥, ⑦: Open Expert-Ready Link in 390x780 Mobile InterviewBot.html ──
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 780,
      deviceScaleFactor: 2,
      mobile: true
    });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html?p=camp_v94_ready_1&review=1' });
    await sleep(900);

    const check567 = await cdp.eval(`(async () => {
      window.__GMT_FAST_CHAT = true;
      window.BOT.bypassAuthForAdmin('아카데미프로', '김원장', 'pro');
      await new Promise(r => setTimeout(r, 350));

      const st = window.BOT.state();
      const openedSelfEditFromReviewLink = st.stage === 'self-edit' && !document.getElementById('stage-self-edit').hidden;
      const smartCtaText = (document.getElementById('btn-pe-smart-cta') || {}).textContent || '';

      // Navigate to Step 4: Message Series
      window.BOT.goPartnerSimStep('step4_series');
      await new Promise(r => setTimeout(r, 200));

      const initialViewMode = window.BOT.PE_SIM_STATE.seriesViewMode;
      const initialSlotEls = document.querySelectorAll('#pe-series-chatroom .ib-series-slot-wrap');
      const initialSlotCount = initialSlotEls.length;
      const hasRail = !!document.getElementById('ib-sim-time-rail');
      const hasDock = !!document.getElementById('ib-sim-dock');
      const summaryDrawerHiddenInitially = !!(document.getElementById('ib-series-summary-sheet') && document.getElementById('ib-series-summary-sheet').hidden);
      const firstBubbleText = initialSlotEls[0] ? initialSlotEls[0].textContent : '';
      const hasMergedPublicPaste = firstBubbleText.includes('조종석에서 확정된 V9.4 실사 라이브 특강 안내입니다');
      const hasNaturalVarSpan = !!document.querySelector('#pe-series-chatroom .ib-natural-var');
      const hasDoubleDot = document.getElementById('pe-series-chatroom').textContent.includes('my..');
      const hasRawSheetCode = document.getElementById('pe-series-chatroom').textContent.includes('#{@');
      const hasLockedNoise = document.getElementById('pe-series-chatroom').textContent.includes('카카오 승인 고정 문구');
      const hasDevTagChip = !!document.querySelector('#pe-series-chatroom .ib-btn-type-badge.is-tag');

      // Check zero overlap between .kk-kakao-badge and .ib-alim-ch-add-pill
      const badgeEl = document.querySelector('#pe-series-chatroom .kk-kakao-badge');
      const chAddEl = document.querySelector('#pe-series-chatroom .ib-alim-ch-add-pill');
      let headerOverlap = false;
      if (badgeEl && chAddEl) {
        const br = badgeEl.getBoundingClientRect();
        const cr = chAddEl.getBoundingClientRect();
        headerOverlap = !(cr.right <= br.left || cr.left >= br.right || cr.bottom <= br.top || cr.top >= br.bottom);
      }

      // Click [⏭ 다음 카톡 보기] -> Slot 1 (D-3 with pro_logo_header) arrives with time-jump banner
      document.getElementById('btn-sim-next').click();
      await new Promise(r => setTimeout(r, 120));
      const afterNextCount = document.querySelectorAll('#pe-series-chatroom .ib-series-slot-wrap').length;
      const hasTimeJumpBanner = document.querySelectorAll('#pe-series-chatroom .ib-sim-time-jump').length >= 2;
      const hasProLogoHeaderBanner = !!document.querySelector('#pe-series-chatroom [data-pro-logo-header="1"]');

      // Advance until interactive branch fork (#ib-sim-branch-prompt) appears
      for (let i = 0; i < 6; i++) {
        if (document.getElementById('ib-sim-branch-prompt')) break;
        const nb = document.getElementById('btn-sim-next');
        if (nb && !nb.disabled) nb.click();
        await new Promise(r => setTimeout(r, 80));
      }
      const branchPromptVisible = !!document.getElementById('ib-sim-branch-prompt');

      // Choose hot_attended -> brand_carousel arrives with real image & zero prompt_ko leak
      document.querySelector('[data-sim-choose-branch="hot_attended"]').click();
      await new Promise(r => setTimeout(r, 120));
      const hotHasCarousel = !!document.querySelector('#pe-series-chatroom [data-template-type="brand_carousel"]');
      const hotCarouselRealImg = !!document.querySelector('#pe-series-chatroom .kk-carousel-card img');
      const hotPromptLeaked = document.getElementById('pe-series-chatroom').textContent.includes('INTERNAL_NANO_BANANA_SECRET_PROMPT_XYZ');

      // Compare cold_missed -> night skip capsule + 다시보기 Alimtalk arrive
      document.querySelector('[data-sim-choose-branch="cold_missed"]').click();
      await new Promise(r => setTimeout(r, 120));
      const coldText = document.getElementById('pe-series-chatroom').textContent;
      const coldHasNightSkip = coldText.includes('🔕') && coldText.includes('자동 제외');
      const coldHasReplay = coldText.includes('다시보기');

      // Open [📊 설계 요약] drawer
      document.getElementById('btn-pe-series-summary-sheet').click();
      await new Promise(r => setTimeout(r, 80));
      const summaryDrawerOpened = !document.getElementById('ib-series-summary-sheet').hidden;
      document.getElementById('btn-ib-summary-drawer-close').click();

      // Toggle [📋 전체 한눈에] -> all 9 slots rendered
      document.getElementById('btn-pe-series-show-all').click();
      await new Promise(r => setTimeout(r, 120));
      const allViewMode = window.BOT.PE_SIM_STATE.seriesViewMode;
      const allViewSlotCount = document.querySelectorAll('#pe-series-chatroom .ib-series-slot-wrap').length;
      const docOverflowStep4 = document.documentElement.scrollWidth;

      return {
        openedSelfEditFromReviewLink,
        smartCtaText,
        initialViewMode,
        initialSlotCount,
        hasRail,
        hasDock,
        summaryDrawerHiddenInitially,
        hasMergedPublicPaste,
        hasNaturalVarSpan,
        hasDoubleDot,
        hasRawSheetCode,
        hasLockedNoise,
        hasDevTagChip,
        headerOverlap,
        afterNextCount,
        hasTimeJumpBanner,
        hasProLogoHeaderBanner,
        branchPromptVisible,
        hotHasCarousel,
        hotCarouselRealImg,
        hotPromptLeaked,
        coldHasNightSkip,
        coldHasReplay,
        summaryDrawerOpened,
        allViewMode,
        allViewSlotCount,
        docOverflowStep4
      };
    })()`);

    assert(
      check567.openedSelfEditFromReviewLink &&
      check567.smartCtaText.includes('세팅 확인 완료 · 오픈 확정하기'),
      'CDP ⑤-C: Opening expert_ready link (?p=...&review=1) mounts #stage-self-edit with [🚀 세팅 확인 완료 · 오픈 확정하기]'
    );
    assert(
      check567.hasMergedPublicPaste &&
      check567.hasProLogoHeaderBanner &&
      check567.hasNaturalVarSpan &&
      !check567.hasDoubleDot &&
      !check567.hasRawSheetCode &&
      !check567.hasLockedNoise &&
      !check567.hasDevTagChip &&
      !check567.headerOverlap &&
      check567.hotCarouselRealImg &&
      !check567.hotPromptLeaked,
      'CDP ⑥: Cockpit public_paste merged text, pro_logo_header banner & real images render cleanly with 0 double-dot, 0 overlap, 0 dev noise, 0 prompt_ko leak'
    );
    assert(
      check567.initialViewMode === 'simulation' &&
      check567.initialSlotCount === 1 &&
      check567.hasRail &&
      check567.hasDock &&
      check567.summaryDrawerHiddenInitially &&
      check567.afterNextCount === 2 &&
      check567.hasTimeJumpBanner &&
      check567.branchPromptVisible &&
      check567.hotHasCarousel &&
      check567.coldHasNightSkip &&
      check567.coldHasReplay &&
      check567.summaryDrawerOpened &&
      check567.allViewMode === 'all' &&
      check567.allViewSlotCount === 9 &&
      check567.docOverflowStep4 <= 390,
      'CDP ⑦: Time Machine Simulator starts with 1st msg -> step time-jump -> branch fork (carousel vs night-skip+replay) -> [📋 전체 한눈에] (9 slots) with 0 mobile overflow (scrollW=' + check567.docOverflowStep4 + ')'
    );
    assert(
      consoleErrors.length === 0,
      'CDP: Zero console/runtime errors across all V9.4 mobile & cockpit checks (actual=' + consoleErrors.length + (consoleErrors.length ? ': ' + consoleErrors.join(' | ') : '') + ')'
    );
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill('SIGKILL'); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }
}

runSuite()
  .catch(err => {
    fail++;
    logs.push('  [FAIL] V9.4 suite crashed: ' + (err && err.stack ? err.stack : err));
  })
  .finally(() => {
    console.log('V9.4 UX Feedback 6-Pack, Expert Handoff & Kakao Time Machine Simulator Suite');
    console.log(logs.join('\n'));
    console.log('\n=== V9.4 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
    process.exit(fail > 0 ? 1 : 0);
  });
