'use strict';

/**
 * V9.2 Construction Phase 3 Verification Suite
 * --------------------------------------------
 * [0] Static Integrity & File Locks:
 *     - git diff 455c04e -- Backend_Proxy.gs (0 bytes)
 *     - git diff ea1c976 -- Sheet_ControlTower_Magnifier.gs Proposal.html (0 bytes)
 *     - 0 forbidden words, 0 backticks in .gs, 0 hardcoded API keys, gemini-3.8-flash preserved
 *     - LandingBuilder.html V9.2 badge & InterviewBot.html &v=9.4 cache busters
 * [1] Unit Tests (Node VM):
 *     - buildUnifiedSeriesTimeline: merges tab4 (slots[0] 바로 즉시 pinned #1 + interval) & tab5 chronologically with exact reverse coords
 *     - evaluateTimelineForPersonaPath: hot_attended vs cold_missed branching + skipped_reason (🔕) on webinar_event & consult_visit
 *     - updateUnifiedTimelineSlot: reverse-maps edits to admin_tab4_interval.slots[0] + legacy tab3_first_alimtalk, and carousel card 20/180/8 clamping
 *     - Legacy V8.9 payload auto-promotion compatibility
 * [2] Real Headless Chrome CDP Mobile Emulation (390x780, mobile: true):
 *     ① webinar_event unified chronological timeline (9 slots) + #ib-series-strategy-bar (track, cost, ratio, 1-line guide)
 *     ② #ib-series-path-switcher: hot_attended (night alimtalk + next-day 09:00 brand_carousel) <-> cold_missed (night 🔕 skip chip + next-day 09:00 다시보기 alimtalk)
 *     ③ 390x780 horizontal overflow proof: documentElement.scrollWidth <= 390 while carousel track scrollWidth > clientWidth
 *     ④ Tag-action button tap opens #ib-series-action-toast without navigating away
 *     ⑤ Inline slot editor reverse-mapping: immediate slot -> admin_tab4_interval.slots[0] + tab3_first_alimtalk; carousel card -> 20(no newline)/180/8 clamping + admin_tab5_date sync + dirty state
 *     ⑥ Legacy V8.9 payload loads into unified timeline with 0 console errors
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
    this.sock = null;
    this.buf = Buffer.alloc(0);
    this.nextId = 1;
    this.pending = new Map();
    this.eventHandlers = new Map();
  }
  on(method, fn) {
    if (!this.eventHandlers.has(method)) this.eventHandlers.set(method, []);
    this.eventHandlers.get(method).push(fn);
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
      sock.on('error', reject);
      sock.on('data', chunk => {
        this.buf = Buffer.concat([this.buf, chunk]);
        if (!upgraded) {
          const idx = this.buf.indexOf('\r\n\r\n');
          if (idx === -1) return;
          const head = this.buf.slice(0, idx).toString('utf8');
          this.buf = this.buf.slice(idx + 4);
          if (!head.includes('101')) return reject(new Error('WS upgrade failed: ' + head));
          upgraded = true;
          resolve();
        }
        this._drainFrames();
      });
    });
  }
  _drainFrames() {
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
      if (opcode === 0x08) { try { this.sock.end(); } catch (e) {} return; }
      if (opcode === 0x09) { this._sendFrame(payload, 0x0a); continue; }
      if (opcode === 0x01) {
        let msg;
        try { msg = JSON.parse(payload.toString('utf8')); } catch (e) { continue; }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else resolve(msg.result);
        } else if (msg.method && this.eventHandlers.has(msg.method)) {
          this.eventHandlers.get(msg.method).forEach(fn => { try { fn(msg.params); } catch (e) {} });
        }
      }
    }
  }
  _sendFrame(dataBuf, opcode) {
    const mask = crypto.randomBytes(4);
    const len = dataBuf.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x80 | (opcode || 0x01);
      header[1] = 0x80 | len;
      mask.copy(header, 2);
    } else if (len < 65536) {
      header = Buffer.alloc(8);
      header[0] = 0x80 | (opcode || 0x01);
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
      mask.copy(header, 4);
    } else {
      header = Buffer.alloc(14);
      header[0] = 0x80 | (opcode || 0x01);
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
      mask.copy(header, 10);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = dataBuf[i] ^ mask[i % 4];
    this.sock.write(Buffer.concat([header, masked]));
  }
  send(method, params) {
    const id = this.nextId++;
    const payload = Buffer.from(JSON.stringify({ id, method, params: params || {} }), 'utf8');
    this._sendFrame(payload, 0x01);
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
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res && res.exceptionDetails) {
      const errTxt = (res.exceptionDetails.exception && res.exceptionDetails.exception.description) ||
        res.exceptionDetails.text || 'Runtime.evaluate exception';
      throw new Error(errTxt);
    }
    return res && res.result ? res.result.value : undefined;
  }
  close() {
    try { this.sock.destroy(); } catch (e) {}
  }
}

async function run() {
  /* ── [0] Static Integrity & File Locks ── */
  logs.push('\n[0] V9.2 Static Integrity, File Locks, Forbidden Words & Version Sync');
  const gitBin = findGitExecutable();
  let diffBackend = '';
  let diffSheetProp = '';
  try {
    diffBackend = execFileSync(gitBin, ['diff', '455c04e', '--', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' });
    diffSheetProp = execFileSync(gitBin, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  } catch (e) {
    diffBackend = 'GIT_ERR:' + e.message;
  }
  assert(diffBackend.length === 0, 'Backend_Proxy.gs has 0-byte diff vs 455c04e (strict lock)');
  assert(diffSheetProp.length === 0, 'Sheet_ControlTower_Magnifier.gs & Proposal.html have 0-byte diff vs ea1c976 (strict lock)');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const ragJs = readUtf8('engines/RagInterviewEngine.js');
  const backendGs = readUtf8('Backend_Proxy.gs');
  const sheetGs = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const forbiddenWord = '\uB274\uC2A4\uB808\uD130';

  assert(
    !botHtml.includes(forbiddenWord) && !lbHtml.includes(forbiddenWord) && !ragJs.includes(forbiddenWord),
    'Zero forbidden words across InterviewBot.html, LandingBuilder.html, RagInterviewEngine.js'
  );
  assert(
    !backendGs.includes('`') && !sheetGs.includes('`'),
    'Zero backticks in .gs files'
  );
  assert(
    !/AIza[0-9A-Za-z\-_]{20,}/.test(botHtml) && !/AIza[0-9A-Za-z\-_]{20,}/.test(ragJs),
    'Zero hardcoded Gemini API keys in public files'
  );
  assert(
    ragJs.includes('gemini-3.8-flash') && backendGs.includes('gemini-3.8-flash'),
    'Default AI model gemini-3.8-flash preserved'
  );
  assert(
    lbHtml.includes('고마워톡 조종석 <small>V9.4</small>') && lbHtml.includes('V9.4 375px 실물 미리보기'),
    'LandingBuilder.html cockpit badge & hint synchronized to V9.2'
  );
  assert(
    botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=9.4') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=9.4'),
    'InterviewBot.html preview iframe cache busters synchronized to &v=9.4'
  );

  /* ── [1] Unit Tests in Node VM ── */
  logs.push('\n[1] Unit Tests: Unified Timeline Assembler, Persona Path Evaluator & Slot Reverse-Mapper');
  const Engine = loadRagEngineInVm();
  assert(
    typeof Engine.buildUnifiedSeriesTimeline === 'function' &&
    typeof Engine.evaluateTimelineForPersonaPath === 'function' &&
    typeof Engine.updateUnifiedTimelineSlot === 'function',
    'RagInterviewEngine exports buildUnifiedSeriesTimeline, evaluateTimelineForPersonaPath, updateUnifiedTimelineSlot'
  );

  const webinarMaster = await Engine.generateHighConvertingCampaignParallel({
    brandName: '성장아카데미',
    campaignCoreContext: {
      track_type: 'webinar_event',
      event_datetime: '2027-02-10 20:00',
      needs_phone_call: false,
      lead_magnet: '매출 3배 실전 체크리스트',
      core_offer: { name: '8주 매출 클리닉', price_band: '120만 원', summary: '1:1 전담 코칭' },
      objections_top2: ['시간이 부족할까 봐 걱정', '비용 대비 효과가 있을지 고민'],
      trust_assets: [
        { type: 'youtube', label: '대표 유튜브', url: 'https://www.youtube.com/watch?v=demo123' },
        { type: 'review_blog', label: '후기 모음', url: 'https://blog.naver.com/demo/123' }
      ],
      closing_trigger: { type: 'earlybird_72h', label: '72시간 얼리버드 특전', deadline_note: '라이브 후 72시간 한정' }
    }
  });

  const timeline = Engine.buildUnifiedSeriesTimeline(webinarMaster);
  assert(
    timeline.length === 9 &&
    timeline[0].sourceTab === 'admin_tab4_interval' &&
    timeline[0].slotIndex === 0 &&
    timeline[0].timingLabel === '바로 즉시' &&
    timeline[1].sourceTab === 'admin_tab5_date' &&
    timeline[1].slotIndex === 0 &&
    timeline[5].isNightEventPost === true &&
    timeline[6].sourceTab === 'admin_tab5_date' &&
    timeline[6].slotIndex === 5,
    'buildUnifiedSeriesTimeline merges tab4 slots[0] (바로 즉시 #1) + 8 tab5 webinar slots chronologically with exact source coords'
  );

  const hotEval = Engine.evaluateTimelineForPersonaPath(timeline, 'hot_attended');
  const coldEval = Engine.evaluateTimelineForPersonaPath(timeline, 'cold_missed');
  assert(
    hotEval[5].isSkippedForPath === false &&
    hotEval[5].selectedBranch.template_type === 'public_alimtalk' &&
    hotEval[6].isSkippedForPath === false &&
    hotEval[6].selectedBranch.template_type === 'brand_carousel' &&
    hotEval[6].selectedBranch.carousel_cards.length >= 2 &&
    hotEval[6].selectedBranch.carousel_cards.length <= 6 &&
    hotEval[8].isSkippedForPath === false,
    'hot_attended path selects night post-live alimtalk + next-day 09:00 1st-priority brand_carousel + closing countdown'
  );
  assert(
    coldEval[5].isSkippedForPath === true &&
    coldEval[5].skippedBadgeText.includes('🔕') &&
    coldEval[6].isSkippedForPath === false &&
    coldEval[6].selectedBranchPriority === 2 &&
    coldEval[6].selectedBranch.template_type === 'public_alimtalk' &&
    coldEval[6].selectedBranch.message.body.includes('다시보기') &&
    coldEval[8].isSkippedForPath === true,
    'cold_missed path marks night & closing slots as skipped (🔕) and routes next-day 09:00 to 2nd-priority 다시보기 alimtalk'
  );

  // Reverse-mapping unit verification: immediate slot + carousel card clamping
  const immEdit = Engine.updateUnifiedTimelineSlot(
    webinarMaster,
    { sourceTab: 'admin_tab4_interval', slotIndex: 0, branchPriority: 1 },
    { body: '#{이름}님, V9.2 인라인 편집으로 수정된 신청 접수 안내입니다.' }
  );
  assert(
    immEdit.ok === true &&
    webinarMaster.admin_5tabs.admin_tab4_interval.slots[0].branches[0].message.body.includes('V9.2 인라인 편집') &&
    webinarMaster.tab3_first_alimtalk.body.includes('V9.2 인라인 편집'),
    'updateUnifiedTimelineSlot(tab4[0]) updates admin_tab4_interval.slots[0] AND legacy tab3_first_alimtalk simultaneously'
  );

  const longHeader = '줄바꿈\n포함된스무글자초과캐러셀헤더테스트입니다';
  const longBody = Array.from({ length: 14 }, (_, i) => (i + 1) + '번째 줄 내용 테스트 텍스트').join('\n');
  const carEdit = Engine.updateUnifiedTimelineSlot(
    webinarMaster,
    { sourceTab: 'admin_tab5_date', slotIndex: 5, branchPriority: 1 },
    {
      cardIndex: 0,
      header: longHeader,
      body: longBody,
      buttons: [{ label: '여덟글자초과버튼문구테스트' }]
    }
  );
  const editedCard0 = webinarMaster.admin_5tabs.admin_tab5_date.slots[5].branches[0].carousel_cards[0];
  assert(
    carEdit.ok === true &&
    !editedCard0.header.includes('\n') &&
    Array.from(editedCard0.header).length <= 20 &&
    Array.from(editedCard0.body).length <= 180 &&
    (editedCard0.body.match(/\n/g) || []).length <= 10 &&
    Array.from(editedCard0.buttons[0].label).length <= 8 &&
    webinarMaster.tab5_date_messages[5].branches[0].cards_800x600[0].header_20chars === editedCard0.header,
    'updateUnifiedTimelineSlot(brand_carousel) clamps header<=20 (no newline), body<=180 (<=10 breaks), btn<=8 & syncs legacy tab5'
  );

  // Legacy V8.9 payload without admin_5tabs auto-promotion
  const legacyV89Payload = {
    meta: { brand_name: '구형레거시브랜드', schema_version: 'gmt-hitl-v5.2' },
    tab1_basic_settings: { title_30chars: '구형 캠페인 무료 신청', description: '레거시 호환 확인', apply_btn_text: '무료 신청하기' },
    tab3_first_alimtalk: { title: '신청 확인', body: '#{이름}님, 구형 레거시 신청이 접수되었습니다.', button_name: '안내 보기', button_url: 'https://gomawartalk.com' },
    tab4_interval_messages: {
      enabled: true,
      exclude_days: ['일'],
      sequence: [
        { step: 1, timing: 'AFTER_1_DAY_1000', template_type: 'ALIMTALK', branches: [{ body_text_400chars: '#{이름}님, 1일 뒤 안내입니다.' }] }
      ]
    },
    tab5_date_messages: []
  };
  const legacyTl = Engine.buildUnifiedSeriesTimeline(legacyV89Payload);
  const legacyHot = Engine.evaluateTimelineForPersonaPath(legacyTl, 'hot_attended');
  const legacyCold = Engine.evaluateTimelineForPersonaPath(legacyTl, 'cold_missed');
  assert(
    legacyTl.length === 2 &&
    legacyTl[0].timingLabel === '바로 즉시' &&
    legacyTl[1].excludeWeekdaysNote.includes('일') &&
    legacyHot.length === 2 && legacyCold.length === 2 &&
    !legacyHot[0].isSkippedForPath && !legacyCold[0].isSkippedForPath,
    'Legacy V8.9 campaign without admin_5tabs auto-promotes cleanly and evaluates safely on both persona paths'
  );

  /* ── [2] Real Headless Chrome CDP Mobile Emulation (390x780) ── */
  logs.push('\n[2] Real Headless Chrome CDP Mobile Emulation (390x780): All 6 V9.2 Scenarios');
  const { server, port } = await startStaticServer();
  const cdpPort = await getFreePort();
  const browserBin = findBrowserExecutable();
  const userDataDir = path.join(ROOT, '.tmp_cdp_v92_' + Date.now());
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
    if (!wsUrl) throw new Error('Chrome CDP websocket endpoint unavailable');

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

    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html' });
    await sleep(900);

    // Mount webinar_event V9.2 campaign in #stage-self-edit Step 4
    const check123 = await cdp.eval(`(async () => {
      const E = window.RagInterviewEngine;
      const master = await E.generateHighConvertingCampaignParallel({
        brandName: '성장아카데미',
        campaignCoreContext: {
          track_type: 'webinar_event',
          event_datetime: '2027-02-10 20:00',
          needs_phone_call: false,
          lead_magnet: '매출 3배 실전 체크리스트',
          core_offer: { name: '8주 매출 클리닉', price_band: '120만 원', summary: '1:1 전담 코칭' },
          objections_top2: ['시간이 부족할까 봐 걱정', '비용 대비 효과가 있을지 고민'],
          trust_assets: [
            { type: 'youtube', label: '대표 유튜브', url: 'https://www.youtube.com/watch?v=demo123' },
            { type: 'review_blog', label: '후기 모음', url: 'https://blog.naver.com/demo/123' }
          ],
          closing_trigger: { type: 'earlybird_72h', label: '72시간 얼리버드 특전', deadline_note: '라이브 후 72시간 한정' }
        }
      });

      window.BOT.bypassAuthForAdmin();
      const ST = window.BOT.state();
      ST.stage = 'self-edit';
      document.querySelectorAll('.stage-pane').forEach(p => { p.hidden = (p.id !== 'stage-self-edit'); });
      ST.selfEdit.campaign = JSON.parse(JSON.stringify(master));
      ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(master));
      ST.selfEdit.initialState = JSON.parse(JSON.stringify(master));
      window.BOT.renderPartnerSelfEditor();
      window.BOT.goPartnerSimStep('step4_series');
      // V9.4 defaults Step 4 to Time Machine simulation mode (1st msg); switch to [📋 전체 한눈에] for V9.2 full-timeline assertions
      window.BOT.togglePartnerSeriesShowAll(true);
      await new Promise(r => setTimeout(r, 200));

      const stratBar = document.getElementById('ib-series-strategy-bar');
      const switcher = document.getElementById('ib-series-path-switcher');
      const hotBtn = switcher && switcher.querySelector('[data-series-path="hot_attended"]');
      const coldBtn = switcher && switcher.querySelector('[data-series-path="cold_missed"]');

      const hotSlotEls = Array.from(document.querySelectorAll('#pe-series-chatroom .ib-series-slot-wrap'));
      const hotNightEl = document.querySelector('#pe-series-chatroom .ib-series-slot-wrap[data-source-tab="admin_tab5_date"][data-slot-index="4"]');
      const hotNextDayEl = document.querySelector('#pe-series-chatroom .ib-series-slot-wrap[data-source-tab="admin_tab5_date"][data-slot-index="5"]');
      const carouselTrack = document.querySelector('#pe-series-chatroom .pe-series-carousel-track');
      const carouselCards = carouselTrack ? carouselTrack.querySelectorAll('.kk-carousel-card').length : 0;

      // Measure 390x780 overflow & internal carousel scrollability
      const docScrollW = document.documentElement.scrollWidth;
      const winInnerW = window.innerWidth;
      const trackScrollW = carouselTrack ? carouselTrack.scrollWidth : 0;
      const trackClientW = carouselTrack ? carouselTrack.clientWidth : 0;

      // Click tag-action button (라이브 입장하기 on 1h before slot) and verify preview toast without navigation
      const hrefBefore = location.href;
      const liveEnterBtn = document.querySelector('#pe-series-chatroom [data-series-action-btn="1"][data-btn-tags*="라이브입장"]');
      if (liveEnterBtn) liveEnterBtn.click();
      await new Promise(r => setTimeout(r, 120));
      const toastEl = document.getElementById('ib-series-action-toast');
      const toastVisible = !!(toastEl && !toastEl.hidden);
      const toastText = (document.getElementById('ib-action-toast-msg') || {}).textContent || '';
      const toastUrlHref = (document.getElementById('ib-action-toast-url') || {}).getAttribute('href') || '';
      const stayedOnSamePage = (location.href === hrefBefore);

      // Switch to cold_missed path & verify night skip chip + next-day 다시보기 alimtalk
      if (coldBtn) coldBtn.click();
      await new Promise(r => setTimeout(r, 150));
      const coldNightEl = document.querySelector('#pe-series-chatroom .ib-series-slot-wrap[data-source-tab="admin_tab5_date"][data-slot-index="4"]');
      const coldNextDayEl = document.querySelector('#pe-series-chatroom .ib-series-slot-wrap[data-source-tab="admin_tab5_date"][data-slot-index="5"]');

      // Switch back to hot_attended for Check ⑤ inline editing
      const hotBtnAgain = document.querySelector('#ib-series-path-switcher [data-series-path="hot_attended"]');
      if (hotBtnAgain) hotBtnAgain.click();
      await new Promise(r => setTimeout(r, 150));

      return {
        stratBarExists: !!stratBar,
        stratBarText: stratBar ? stratBar.textContent : '',
        switcherExists: !!switcher,
        hotActiveInitially: !!(hotBtn && hotBtn.classList.contains('is-active')),
        hotSlotCount: hotSlotEls.length,
        firstSlotTiming: hotSlotEls[0] ? hotSlotEls[0].textContent : '',
        hotNightIsAlimtalk: !!(hotNightEl && hotNightEl.getAttribute('data-template-type') === 'public_alimtalk' && hotNightEl.getAttribute('data-skipped-for-path') !== 'true'),
        hotNextDayIsCarousel: !!(hotNextDayEl && hotNextDayEl.getAttribute('data-template-type') === 'brand_carousel'),
        carouselCards,
        docScrollW,
        winInnerW,
        trackScrollW,
        trackClientW,
        toastVisible,
        toastText,
        toastUrlHref,
        stayedOnSamePage,
        coldNightSkipped: !!(coldNightEl && coldNightEl.getAttribute('data-skipped-for-path') === 'true' && coldNightEl.textContent.includes('🔕')),
        coldNextDayIsReplayAlimtalk: !!(coldNextDayEl && coldNextDayEl.getAttribute('data-template-type') === 'public_alimtalk' && coldNextDayEl.textContent.includes('다시보기'))
      };
    })()`);

    assert(
      check123.stratBarExists &&
      check123.stratBarText.includes('웨비나 72시간 클로징') &&
      check123.stratBarText.includes('1명 풀코스 약') &&
      check123.stratBarText.includes('결제완료') &&
      check123.hotSlotCount === 9 &&
      check123.firstSlotTiming.includes('바로 즉시'),
      'CDP ①: webinar_event renders 9 chronological slots (바로 즉시 #1 + 8 date slots) & #ib-series-strategy-bar (track, cost, guide)'
    );
    assert(
      check123.switcherExists &&
      check123.hotActiveInitially &&
      check123.hotNightIsAlimtalk &&
      check123.hotNextDayIsCarousel &&
      check123.carouselCards >= 2 && check123.carouselCards <= 6 &&
      check123.coldNightSkipped &&
      check123.coldNextDayIsReplayAlimtalk,
      'CDP ②: #ib-series-path-switcher flips night slot (alimtalk <-> 🔕 skip chip) & next-day 09:00 (brand_carousel <-> 다시보기 alimtalk)'
    );
    assert(
      check123.docScrollW <= 390 &&
      check123.winInnerW === 390 &&
      check123.trackScrollW > check123.trackClientW,
      'CDP ③: 390x780 mobile zero page overflow (docScrollW=' + check123.docScrollW + ' <= 390) & carousel internal swipe (scrollW=' + check123.trackScrollW + ' > clientW=' + check123.trackClientW + ')'
    );
    assert(
      check123.toastVisible &&
      check123.toastText.includes('라이브입장') &&
      check123.toastText.includes('태그 자동 부착') &&
      check123.toastUrlHref.startsWith('http') &&
      check123.stayedOnSamePage,
      'CDP ④: Tapping tag-action button opens interactive #ib-series-action-toast with external URL preview without navigating away'
    );

    // Check ⑤: Inline slot editor UI reverse-mapping (Slot 0 immediate + Slot 6 next-day 09:00 brand_carousel)
    const check5 = await cdp.eval(`(async () => {
      // 1) Open editor for slot 0 (바로 즉시) via button click
      const editBtn0 = document.querySelector('#pe-series-chatroom [data-open-slot-editor="1"][data-source-tab="admin_tab4_interval"][data-slot-index="0"]');
      if (editBtn0) editBtn0.click();
      await new Promise(r => setTimeout(r, 120));
      const bodyInp0 = document.getElementById('ib-se-body');
      const hasFallbackInput = !!document.querySelector('#ib-se-fallbacks-wrap [data-se-fb-key]');
      if (bodyInp0) {
        bodyInp0.value = '#{이름}님, CDP 인라인 편집으로 갱신된 바로 즉시 안내입니다. #{@my.고민유형}';
        bodyInp0.oninput();
      }
      const saveBtn = document.getElementById('btn-ib-se-save');
      if (saveBtn) saveBtn.click();
      await new Promise(r => setTimeout(r, 150));

      const campAfter0 = window.BOT.state().selfEdit.campaign;
      const immSyncedAdmin = campAfter0.admin_5tabs.admin_tab4_interval.slots[0].branches[0].message.body.includes('CDP 인라인 편집');
      const immSyncedLegacy = campAfter0.tab3_first_alimtalk.body.includes('CDP 인라인 편집');

      // 2) Open editor for next-day 09:00 brand_carousel (admin_tab5_date slotIndex 5)
      const editBtnCar = document.querySelector('#pe-series-chatroom [data-open-slot-editor="1"][data-source-tab="admin_tab5_date"][data-slot-index="5"]');
      if (editBtnCar) editBtnCar.click();
      await new Promise(r => setTimeout(r, 120));
      const cardTabsCount = document.querySelectorAll('#ib-se-card-tabs .ib-se-card-tab').length;
      const hdrInp = document.getElementById('ib-se-card-header');
      const carBodyInp = document.getElementById('ib-se-card-body');
      const carBtnInp = document.getElementById('ib-se-card-btn-0');
      if (hdrInp) {
        hdrInp.value = '개행\\n포함된20자초과캐러셀제목테스트12345';
        hdrInp.oninput();
      }
      if (carBodyInp) {
        carBodyInp.value = 'CDP에서 수정된 캐러셀 카드 1 본문입니다.';
        carBodyInp.oninput();
      }
      if (carBtnInp) {
        carBtnInp.value = '여덟글자넘는버튼라벨테스트';
        carBtnInp.oninput();
      }
      const saveBtn2 = document.getElementById('btn-ib-se-save');
      if (saveBtn2) saveBtn2.click();
      await new Promise(r => setTimeout(r, 150));

      const campAfterCar = window.BOT.state().selfEdit.campaign;
      const card0 = campAfterCar.admin_5tabs.admin_tab5_date.slots[5].branches[0].carousel_cards[0];
      const renderedTitle = (document.querySelector('#pe-series-chatroom [data-source-tab="admin_tab5_date"][data-slot-index="5"] .kk-carousel-title') || {}).textContent || '';

      return {
        hasFallbackInput,
        immSyncedAdmin,
        immSyncedLegacy,
        cardTabsCount,
        card0Header: card0.header,
        card0HeaderLen: Array.from(card0.header).length,
        card0HasNewline: card0.header.includes('\\n'),
        card0Body: card0.body,
        card0BtnLabel: card0.buttons[0].label,
        card0BtnLen: Array.from(card0.buttons[0].label).length,
        renderedTitleMatches: renderedTitle === card0.header,
        isDirtyAfterEdits: window.BOT.isPartnerSelfEditDirty()
      };
    })()`);

    assert(
      check5.hasFallbackInput &&
      check5.immSyncedAdmin &&
      check5.immSyncedLegacy &&
      check5.cardTabsCount >= 2 &&
      !check5.card0HasNewline &&
      check5.card0HeaderLen <= 20 &&
      check5.card0Body.includes('CDP에서 수정된 캐러셀') &&
      check5.card0BtnLen <= 8 &&
      check5.renderedTitleMatches &&
      check5.isDirtyAfterEdits === true,
      'CDP ⑤: Inline slot editor syncs immediate slot (admin+legacy), clamps carousel card (20 no-newline/180/8), updates DOM & dirty state'
    );

    // Check ⑥: Legacy V8.9 payload without admin_5tabs loads & renders cleanly with 0 console errors
    const check6 = await cdp.eval(`(async () => {
      const legacyCamp = {
        meta: { brand_name: '구형브랜드스튜디오', schema_version: 'gmt-hitl-v5.2' },
        tab1_basic_settings: { title_30chars: '구형 무료 가이드 신청', description: 'V8.9 구형 캠페인 테스트', apply_btn_text: '무료 신청하기' },
        tab2_landing_content: { blocks_1000px: [{ step: 1, title: '구형 1단 제목' }] },
        tab3_application_form: { is_active: true, form_title: '간편 신청', questions: [] },
        tab3_first_alimtalk: { title: '신청 확인', body: '#{이름}님, 구형 V8.9 신청 접수 완료!', button_name: '안내 보기', button_url: 'https://gomawartalk.com' },
        tab4_interval_messages: {
          enabled: true,
          sequence: [
            { step: 1, timing: 'AFTER_2_DAYS_1000', template_type: 'ALIMTALK', branches: [{ body_text_400chars: '#{이름}님, 2일 뒤 후속 안내입니다.' }] }
          ]
        },
        tab5_date_messages: []
      };
      const ST = window.BOT.state();
      ST.selfEdit.campaign = JSON.parse(JSON.stringify(legacyCamp));
      ST.selfEdit.originalDraft = JSON.parse(JSON.stringify(legacyCamp));
      ST.selfEdit.initialState = JSON.parse(JSON.stringify(legacyCamp));
      window.BOT.renderPartnerSelfEditor();
      window.BOT.goPartnerSimStep('step4_series');
      window.BOT.togglePartnerSeriesShowAll(true);
      await new Promise(r => setTimeout(r, 150));

      const slots = document.querySelectorAll('#pe-series-chatroom .ib-series-slot-wrap');
      const txt = (document.getElementById('pe-step-series') || {}).textContent || '';
      const hasPromoted = !!(ST.selfEdit.campaign.admin_5tabs && ST.selfEdit.campaign.admin_5tabs.admin_tab4_interval);
      const docW = document.documentElement.scrollWidth;
      return {
        hasPromoted,
        slotCount: slots.length,
        hasLegacyImmediate: txt.includes('구형 V8.9 신청 접수 완료'),
        hasSinglePathNote: txt.includes('단일 경로 캠페인'),
        docW
      };
    })()`);

    assert(
      check6.hasPromoted &&
      check6.slotCount === 2 &&
      check6.hasLegacyImmediate &&
      check6.hasSinglePathNote &&
      check6.docW <= 390,
      'CDP ⑥: Legacy V8.9 payload auto-promotes & renders cleanly in unified timeline with single-path notice and 0 overflow'
    );
    assert(
      consoleErrors.length === 0,
      'CDP: Zero console/runtime errors throughout all V9.2 mobile checks (actual=' + consoleErrors.length + (consoleErrors.length ? ': ' + consoleErrors.join(' | ') : '') + ')'
    );
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill('SIGKILL'); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }
}

run()
  .catch(err => {
    fail++;
    logs.push('  [FAIL] V9.2 suite crashed: ' + (err && err.stack ? err.stack : err));
  })
  .finally(() => {
    console.log('V9.2 Unified Timeline, Path Switcher & Carousel Inline Edit Suite');
    console.log(logs.join('\n'));
    console.log('\n=== V9.2 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
    process.exit(fail > 0 ? 1 : 0);
  });
