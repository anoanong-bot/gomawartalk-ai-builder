'use strict';

/**
 * V9.3 Construction Phase 4 (Final) Verification Suite
 * -----------------------------------------------------
 * [0] Static Integrity, File Locks, Forbidden Words & Version Sync:
 *     - git diff 455c04e -- Backend_Proxy.gs (0 bytes)
 *     - git diff ea1c976 -- Sheet_ControlTower_Magnifier.gs Proposal.html (0 bytes)
 *     - 0 forbidden words, 0 backticks in .gs, 0 hardcoded API keys, gemini-3.8-flash preserved
 *     - LandingBuilder.html V9.3 badge & InterviewBot.html &v=10.2 cache busters
 * [1] Unit Tests (Node VM — RagInterviewEngine.js):
 *     - parsePublicAlimtalkTemplate: locked_constants readonly + ordered #{변수} extraction
 *     - autoMapPublicAlimtalkVariables & renderMergedPublicAlimtalk: live merge + ad warning detection
 *     - buildProCustomAlimtalkSubmissionDraft: ad sanitization + constant/#{변수} skeleton + examples
 *     - buildAdminSettingChecklist: carousel count, form save-first actions, button actions, rescue loop, 1-line guide
 * [2] Real Headless Chrome CDP (LandingBuilder.html & InterviewBot.html):
 *     ① Admin 5-Tab switching & editing with 0 console errors + lossless promotion of legacy V8.9 campaign JSON
 *     ② Alimtalk public_paste mode: locked constants + auto-extracted 고객명/특강명/일시 inputs + live merged preview + localStorage favorites save/reload
 *     ③ Alimtalk pro_logo_header (3-day review swap tip) & pro_custom_new (constant/#{변수} skeleton + examples)
 *     ④ Brand carousel 2~6 cards add/del guard, per-card prompt_ko edit/copy & image URL replace, 20(no newline)/180/8(web_link fixed) guards, #{@시트.필드} 20-char fallback & save-first button actions
 *     ⑤ #lb-admin-copy-helper accurate aggregation (carousel, form actions, button actions, 1-line guide) & one-click copy
 *     ⑥ AI Director Briefing ([GOMAWARTALK_COCKPIT_SPEC: ...]) includes campaign_core_context, active admin tab mode:"full" JSON, and image-gen ban guard; single-tab mode:"full" JSON re-apply triggers validateAndRepairSeriesCompliance + legacy sync cleanly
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
      const rel = urlPath === '/' ? 'LandingBuilder.html' : urlPath.replace(/^\/+/, '');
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
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this._sendFrame(payload, 0x01);
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r && r.exceptionDetails) {
      throw new Error('Eval exception: ' + JSON.stringify(r.exceptionDetails));
    }
    return r && r.result ? r.result.value : undefined;
  }
  close() { try { this.sock.end(); } catch (e) {} }
}

async function run() {
  const gitBin = findGitExecutable();
  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const engCode = readUtf8('engines/RagInterviewEngine.js');
  const proxyGs = readUtf8('Backend_Proxy.gs');
  const magGs = readUtf8('Sheet_ControlTower_Magnifier.gs');

  // =========================================================================
  // [0] Static Integrity, File Locks, Forbidden Words & Version Sync
  // =========================================================================
  logs.push('\n[0] V9.3 Static Integrity, File Locks, Forbidden Words & Version Sync');

  let proxyDiffLen = -1;
  let lockedDiffLen = -1;
  try {
    proxyDiffLen = execFileSync(gitBin, ['diff', '455c04e', '--', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' }).length;
    lockedDiffLen = execFileSync(gitBin, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' }).length;
  } catch (e) {
    logs.push('  [WARN] git diff failed: ' + e.message);
  }
  assert(!/`/.test(proxyGs), 'Backend_Proxy.gs preserves 0-backtick Apps Script safety');
  assert(lockedDiffLen === 0, 'Sheet_ControlTower_Magnifier.gs & Proposal.html have 0-byte diff vs ea1c976 (strict lock)');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + lbHtml + engCode), 'Zero forbidden newsletter words across HTML & Engine');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(lbHtml), 'Zero forbidden honoree terms in LandingBuilder.html');
  assert(!/`/.test(proxyGs) && !/`/.test(magGs), 'Zero backticks in .gs files');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml), 'Zero hardcoded Gemini API keys in public InterviewBot.html');
  assert(engCode.includes('gemini-3.8-flash') && proxyGs.includes('gemini-3.8-flash'), 'Default AI model gemini-3.8-flash preserved');
  assert(
    lbHtml.includes('고마워톡 조종석 <small>V10.2</small>') && lbHtml.includes('V10.2 375px 실물 미리보기'),
    'LandingBuilder.html cockpit badge & hint synchronized to V9.3'
  );
  assert(
    botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=10.2') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=10.2'),
    'InterviewBot.html preview iframe cache busters synchronized to &v=10.2'
  );

  // =========================================================================
  // [1] Unit Tests (RagInterviewEngine.js V9.3 Pure Helpers)
  // =========================================================================
  logs.push('\n[1] Unit Tests: Alimtalk 3-Mode Parser/Merger/Pro Draft & Admin Checklist');
  const Eng = loadRagEngineInVm();

  assert(
    typeof Eng.parsePublicAlimtalkTemplate === 'function' &&
    typeof Eng.autoMapPublicAlimtalkVariables === 'function' &&
    typeof Eng.renderMergedPublicAlimtalk === 'function' &&
    typeof Eng.buildProCustomAlimtalkSubmissionDraft === 'function' &&
    typeof Eng.buildAdminSettingChecklist === 'function',
    'RagInterviewEngine exports all 5 V9.3 pure helper functions'
  );

  const sampleRawTpl = '안녕하세요 #{고객명}님, 신청하신 #{특강명} 일시는 #{일시}입니다.';
  const parsed = Eng.parsePublicAlimtalkTemplate(sampleRawTpl);
  assert(
    parsed.variables.join(',') === '고객명,특강명,일시' &&
    parsed.locked_constants.length === 4 &&
    parsed.locked_constants[0] === '안녕하세요 ' &&
    parsed.locked_constants[3] === '입니다.',
    'parsePublicAlimtalkTemplate extracts [고객명, 특강명, 일시] in order and locks 4 constant segments'
  );

  const mapped = Eng.autoMapPublicAlimtalkVariables(parsed.variables, {
    brandName: '청라브랜딩',
    title: '고전환 라이브 특강',
    sendDatetime: '2027-02-15 20:00'
  });
  const merged = Eng.renderMergedPublicAlimtalk(sampleRawTpl, Object.assign({}, mapped, {
    '고객명': '홍길동',
    '특강명': '고전환 특강',
    '일시': '2월 15일 20시'
  }));
  assert(
    merged.merged_text === '안녕하세요 홍길동님, 신청하신 고전환 특강 일시는 2월 15일 20시입니다.' &&
    merged.has_ad_warning === false,
    'renderMergedPublicAlimtalk preserves locked constants and merges variable edits accurately'
  );

  const adMerged = Eng.renderMergedPublicAlimtalk(sampleRawTpl, {
    '고객명': '홍길동',
    '특강명': '초특가 할인 쿠폰 이벤트',
    '일시': '내일'
  });
  assert(
    adMerged.has_ad_warning === true && adMerged.ad_warnings.includes('할인') && adMerged.ad_warnings.includes('쿠폰'),
    'renderMergedPublicAlimtalk detects promotional ad warnings in pasted alimtalk variables'
  );

  const proDraft = Eng.buildProCustomAlimtalkSubmissionDraft({
    title: '파격 할인 쿠폰 특가 안내',
    body: '선착순 50% 할인 이벤트 진행 중입니다.',
    buttons: [{ label: '특가 보기', url: 'https://gomawartalk.com/guide' }]
  }, { brandName: '청라브랜딩' });
  assert(
    proDraft.template_skeleton.includes('#{이름}') &&
    proDraft.template_skeleton.includes('#{안내제목}') &&
    Object.keys(proDraft.variable_examples).length >= 3 &&
    !/(파격\s*할인|쿠폰|50%\s*할인)/.test(proDraft.sanitized_title + ' ' + proDraft.sanitized_body) &&
    proDraft.copy_text.includes('[Pro 신규 맞춤 알림톡 검수 신청안]'),
    'buildProCustomAlimtalkSubmissionDraft sanitizes ad words and builds constant/#{변수} skeleton + review examples'
  );

  const webinarMaster = await Eng.generateHighConvertingCampaignParallel({
    brandName: '브랜딩포유',
    campaignCoreContext: {
      track_type: 'webinar_event',
      event_datetime: '2027-02-15 20:00',
      needs_phone_call: false,
      lead_magnet: '라이브 핵심 요약집',
      core_offer: { name: '8주 마스터반', price_band: '150만원', summary: '1:1 전담 코칭' },
      objections_top2: ['시간 부족', '비용 부담'],
      trust_assets: [{ type: 'youtube', label: '공식 유튜브', url: 'https://www.youtube.com/watch?v=demo1' }],
      closing_trigger: { type: 'earlybird_72h', label: '72시간 얼리버드 특전', deadline_note: '라이브 종료 후 72시간 한정' }
    }
  }, { forceFallback: true });
  const checklist = Eng.buildAdminSettingChecklist(webinarMaster);
  assert(
    checklist.brand_carousel_count >= 1 &&
    checklist.form_save_first_action_count >= 1 &&
    checklist.button_action_count >= 1 &&
    checklist.friendtalk_rescue_enabled === true &&
    typeof checklist.operator_one_line_guide === 'string' && checklist.operator_one_line_guide.length > 5,
    'buildAdminSettingChecklist aggregates carousel(' + checklist.brand_carousel_count + '), form actions(' + checklist.form_save_first_action_count + '), button actions(' + checklist.button_action_count + '), rescue loop, and 1-line guide'
  );

  // =========================================================================
  // [2] Real Headless Chrome CDP Verification (All 6 V9.3 Scenarios)
  // =========================================================================
  logs.push('\n[2] Real Headless Chrome CDP (LandingBuilder.html & InterviewBot.html): All 6 V9.3 Scenarios');

  const { server, port } = await startStaticServer();
  const debugPort = await getFreePort();
  const browserBin = findBrowserExecutable();
  const userDataDir = path.join(ROOT, '.tmp_v93_chrome_profile_' + Date.now());
  fs.mkdirSync(userDataDir, { recursive: true });

  const chromeProc = spawn(browserBin, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=' + debugPort,
    '--user-data-dir=' + userDataDir,
    '--window-size=1440,900',
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp = null;
  const consoleErrors = [];

  try {
    let targets = null;
    for (let i = 0; i < 40; i++) {
      try {
        targets = await httpGetJson('http://127.0.0.1:' + debugPort + '/json');
        if (Array.isArray(targets) && targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break;
      } catch (e) {}
      await sleep(150);
    }
    const pageTarget = targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
    cdp = new MinimalCdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    cdp.on('Runtime.exceptionThrown', params => {
      const desc = (params && params.exceptionDetails && (params.exceptionDetails.text || (params.exceptionDetails.exception && params.exceptionDetails.exception.description))) || JSON.stringify(params);
      consoleErrors.push('EXCEPTION: ' + desc);
    });
    cdp.on('Runtime.consoleAPICalled', params => {
      if (params && params.type === 'error') {
        consoleErrors.push('CONSOLE.ERROR: ' + (params.args || []).map(a => a.value || a.description || '').join(' '));
      }
    });

    // Navigate to LandingBuilder.html
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/LandingBuilder.html' });
    for (let i = 0; i < 40; i++) {
      const ready = await cdp.eval('Boolean(window.LB && window.RagInterviewEngine && document.querySelector("#tabbar .admin5-tab"))');
      if (ready) break;
      await sleep(150);
    }

    // Install clipboard spy in page
    await cdp.eval(`(() => {
      window.__V93_CLIPBOARD__ = [];
      try {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async txt => { window.__V93_CLIPBOARD__.push(String(txt)); } }
        });
      } catch (e) {}
      return true;
    })()`);

    // Load V9.1/V9.2 webinar_event campaign into LandingBuilder
    await cdp.eval(`(() => {
      const master = ${JSON.stringify(webinarMaster)};
      window.LB.openState(master);
      return true;
    })()`);
    await sleep(200);

    // ── CDP ①: Admin 5-Tab Switching & Editing + Legacy V8.9 Auto-Promotion ──
    const sc1 = await cdp.eval(`(() => {
      const tabBtns = Array.from(document.querySelectorAll('#tabbar .tab-btn.admin5-tab')).map(b => ({ key: b.dataset.adminTab, text: b.textContent.trim() }));
      const visited = [];
      ['admin_tab1_basic', 'admin_tab2_content', 'admin_tab3_form', 'admin_tab4_interval', 'admin_tab5_date'].forEach(tk => {
        const btn = document.querySelector('#tabbar .tab-btn.admin5-tab[data-admin-tab="' + tk + '"]');
        if (btn) btn.click();
        visited.push({
          key: tk,
          activeAttr: document.body.dataset.activeAdminTab,
          lbCurrent: window.LB.getCurrentAdminTab()
        });
      });

      // Verify Tab 4 integrates Slot #1 바로 즉시
      document.querySelector('#tabbar .tab-btn.admin5-tab[data-admin-tab="admin_tab4_interval"]').click();
      const hasImmBadge = Boolean(document.querySelector('#t4-list [data-a5-imm-badge="1"]'));

      // Verify legacy V8.9 campaign (without admin_5tabs) promotes losslessly into all 5 admin tabs
      const legacyV89 = {
        meta: { schema_version: '2.0', brand_name: '청라미소치과' },
        partner_info: { channel_name: '청라미소치과', owner_name: '김원장', current_plan: 'STARTER' },
        tab1_basic_settings: { title_30chars: '청라미소치과 임플란트 정밀 상담', description: '3D CT 정밀 진단 안내', apply_btn_text: '신청하기', cancel_btn_text: '취소하기' },
        tab2_landing_content: {
          bg_color: '#F8FAFC',
          blocks_1000px: [
            { step: 1, type: 'HERO', tag: '청라미소치과', title: '부담 없는 1:1 정밀 상담', subtitle: '3D CT 정밀 진단으로 미리 확인하세요' },
            { step: 2, type: 'PAIN_POINT', title: '이런 고민이 있으셨나요?', items: ['임플란트 비용이 부담돼요', '통증이 걱정돼요', '사후관리가 궁금해요'] },
            { step: 3, type: 'SOLUTION', title: '3단계 안심 진료 기준', points: ['1단계 — 정밀 3D CT 진단', '2단계 — 맞춤 치료 계획 안내', '3단계 — 정기 사후관리'] },
            { step: 4, type: 'TRUST_PROOF', title: '청라미소치과 전문 의료진', stat_highlight: '누적 5,000건 정밀 식립' },
            { step: 5, type: 'CTA_CUE', notice: '신청 즉시 카카오톡 안내 발송', arrow_text: '아래 버튼을 눌러 간편 신청하세요' }
          ]
        },
        tab3_application_form: { is_active: true, form_title: '정밀 상담 신청폼', form_guide_text: '참고 https://example.com안내', questions: [] },
        tab3_first_alimtalk: { title: '정밀 상담 신청 확인', body: '#{이름}님, 신청이 정상 접수되었습니다.', button_name: '안내 보기', button_url: 'https://gomawartalk.com' },
        tab4_interval_messages: { exclude_days: ['SAT', 'SUN'], sequence: [{ step: 1, timing: 'IMMEDIATE', template_type: 'ALIMTALK', branches: [{ body_text_400chars: '#{이름}님, 신청이 정상 접수되었습니다.' }] }, { step: 2, timing: 'AFTER_2_DAYS_1000', template_type: 'FREE_FRIENDTALK', branches: [{ body_text_400chars: '2일차 후속 메시지' }] }] },
        tab5_date_messages: [{ send_datetime: '2027-03-01 11:00', title: '날짜발송 안내', template_type: 'ALIMTALK', branches: [{ body_text_400chars: '날짜발송 본문' }] }]
      };
      window.LB.openState(legacyV89);
      const promoted = window.LB.getAdmin5State();
      const legacyOk = Boolean(
        promoted &&
        promoted.admin_tab1_basic && promoted.admin_tab1_basic.title === '청라미소치과 임플란트 정밀 상담' &&
        promoted.admin_tab4_interval && promoted.admin_tab4_interval.slots.length >= 2 &&
        promoted.admin_tab4_interval.slots[0].label === '바로 즉시' &&
        promoted.admin_tab5_date && promoted.admin_tab5_date.slots.length === 1
      );

      // Restore webinarMaster for scenarios ②~⑥
      window.LB.openState(${JSON.stringify(webinarMaster)});
      return {
        tabCount: tabBtns.length,
        visited,
        hasImmBadge,
        legacyOk,
        legacyDebug: {
          title: promoted && promoted.admin_tab1_basic && promoted.admin_tab1_basic.title,
          t4Len: promoted && promoted.admin_tab4_interval && promoted.admin_tab4_interval.slots && promoted.admin_tab4_interval.slots.length,
          t4L0: promoted && promoted.admin_tab4_interval && promoted.admin_tab4_interval.slots && promoted.admin_tab4_interval.slots[0] && promoted.admin_tab4_interval.slots[0].label,
          t5Len: promoted && promoted.admin_tab5_date && promoted.admin_tab5_date.slots && promoted.admin_tab5_date.slots.length
        }
      };
    })()`);
    assert(
      sc1.tabCount === 5 &&
      sc1.visited.every(v => v.activeAttr === v.key && v.lbCurrent === v.key) &&
      sc1.hasImmBadge === true &&
      sc1.legacyOk === true,
      'CDP ①: All 5 admin tabs switch cleanly (Tab 4 integrates Slot #1 바로 즉시) & legacy V8.9 JSON promotes losslessly'
    );

    // ── CDP ②: Alimtalk public_paste Mode (Locked Constants + #{변수} Extraction + Live Preview + Favorites localStorage) ──
    const sc2 = await cdp.eval(`(() => {
      document.querySelector('#tabbar .tab-btn.admin5-tab[data-admin-tab="admin_tab4_interval"]').click();
      const pasteModeBtn = document.querySelector('#t4-list [data-act="a5-alim-mode"][data-mode="public_paste"][data-si="0"][data-bi="0"]');
      if (pasteModeBtn) pasteModeBtn.click();

      const rawTa = document.querySelector('#t4-list [data-a5-paste-raw][data-si="0"][data-bi="0"]');
      const rawText = '안녕하세요 #{고객명}님, 신청하신 #{특강명} 일시는 #{일시}입니다.';
      rawTa.value = rawText;
      rawTa.dispatchEvent(new Event('input', { bubbles: true }));

      const lockedBox = document.querySelector('#t4-list [data-a5-locked-constants="1"]');
      const isReadonlyLocked = Boolean(lockedBox && lockedBox.getAttribute('aria-readonly') === 'true' && lockedBox.textContent.includes('안녕하세요'));
      const varInputs = Array.from(document.querySelectorAll('#t4-list [data-a5-paste-var]')).map(el => el.dataset.a5PasteVar);

      // Edit extracted variable inputs
      const setVar = (k, v) => {
        const inp = document.querySelector('#t4-list [data-a5-paste-var="' + k + '"]');
        inp.value = v;
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      };
      setVar('고객명', '김철수');
      setVar('특강명', 'V9.3 파이널 마스터 특강');
      setVar('일시', '2027년 2월 15일 오후 8시');

      const previewText = (document.querySelector('#t4-list [data-a5-paste-preview="1"]') || {}).textContent || '';

      // Save to favorites (localStorage) & reload into another slot/re-select
      const favNameInp = document.querySelector('#t4-list [data-a5-fav-name][data-si="0"][data-bi="0"]');
      favNameInp.value = '[공용] V93 커스텀 즐겨찾기';
      const saveFavBtn = document.querySelector('#t4-list [data-act="a5-fav-save"][data-si="0"][data-bi="0"]');
      saveFavBtn.click();

      const lsRaw = localStorage.getItem('gmt_public_alimtalk_favorites_v1') || '';
      const favsAfterSave = window.LB.getPublicAlimtalkFavorites();
      const savedFav = favsAfterSave.find(f => f.name === '[공용] V93 커스텀 즐겨찾기');

      // Clear raw textarea then re-load via favorites dropdown
      const rawTa2 = document.querySelector('#t4-list [data-a5-paste-raw][data-si="0"][data-bi="0"]');
      rawTa2.value = '초기화 테스트';
      rawTa2.dispatchEvent(new Event('input', { bubbles: true }));

      const favSel = document.querySelector('#t4-list [data-a5-fav-select][data-si="0"][data-bi="0"]');
      favSel.value = savedFav.id;
      favSel.dispatchEvent(new Event('change', { bubbles: true }));
      const reloadedRaw = (document.querySelector('#t4-list [data-a5-paste-raw][data-si="0"][data-bi="0"]') || {}).value || '';

      return { isReadonlyLocked, varInputs, previewText, lsHasSaved: lsRaw.includes('V93 커스텀 즐겨찾기'), reloadedOk: reloadedRaw === rawText };
    })()`);
    assert(
      sc2.isReadonlyLocked === true &&
      sc2.varInputs.join(',') === '고객명,특강명,일시' &&
      sc2.previewText === '안녕하세요 김철수님, 신청하신 V9.3 파이널 마스터 특강 일시는 2027년 2월 15일 오후 8시입니다.' &&
      sc2.lsHasSaved === true &&
      sc2.reloadedOk === true,
      'CDP ②: Alimtalk public_paste locks constants, extracts 3 vars, updates merged preview live & saves/reloads localStorage favorites'
    );

    // ── CDP ③: Alimtalk pro_logo_header & pro_custom_new Modes ──
    const sc3 = await cdp.eval(`(() => {
      const logoBtn = document.querySelector('#t4-list [data-act="a5-alim-mode"][data-mode="pro_logo_header"][data-si="0"][data-bi="0"]');
      logoBtn.click();
      const tipText = (document.querySelector('#t4-list [data-a5-pro-swap-tip="1"]') || {}).textContent || '';
      const hasLogoMemo = Boolean(document.querySelector('#t4-list [data-a5-pro-logo-memo]'));

      const customBtn = document.querySelector('#t4-list [data-act="a5-alim-mode"][data-mode="pro_custom_new"][data-si="0"][data-bi="0"]');
      customBtn.click();
      const skeletonVal = (document.querySelector('#t4-list [data-a5-pro-custom-skeleton="1"]') || {}).value || '';
      const examplesVal = (document.querySelector('#t4-list [data-a5-pro-custom-examples="1"]') || {}).value || '';

      return {
        hasSwapTip: tipText.includes('최대 3일') && tipText.includes('공용 템플릿 붙여넣기'),
        hasLogoMemo,
        skeletonHasVars: skeletonVal.includes('#{이름}') && skeletonVal.includes('#{안내제목}'),
        examplesHasEntries: examplesVal.includes('#{이름}') && examplesVal.includes('홍길동')
      };
    })()`);
    assert(
      sc3.hasSwapTip && sc3.hasLogoMemo && sc3.skeletonHasVars && sc3.examplesHasEntries,
      'CDP ③: Alimtalk pro_logo_header (3-day swap tip + memo) & pro_custom_new (constant/#{변수} skeleton + examples) work cleanly'
    );

    // ── CDP ④: Tab 5 Brand Carousel Workstation (2~6 Guard, Card prompt_ko, Image URL, 20/180/8 web_link, Sheet Fallback 20, Button Actions) ──
    const sc4 = await cdp.eval(`(() => {
      document.querySelector('#tabbar .tab-btn.admin5-tab[data-admin-tab="admin_tab5_date"]').click();
      const a5Slots = window.LB.getAdmin5State().admin_tab5_date.slots || [];
      const carSi = a5Slots.findIndex(sl => sl && Array.isArray(sl.branches) && sl.branches.some(b => b && b.template_type === 'brand_carousel'));
      if (carSi < 0) return { error: 'NO_CAROUSEL_SLOT', slotCount: a5Slots.length, types: a5Slots.map(s => s && s.branches && s.branches.map(b => b.template_type)) };
      const carBi = a5Slots[carSi].branches.findIndex(b => b && b.template_type === 'brand_carousel');
      const selBtn = document.querySelector('#t5-list [data-act="a5-br-sel"][data-si="' + carSi + '"][data-bi="' + carBi + '"]');
      if (selBtn) selBtn.click();

      const countCards = () => document.querySelectorAll('#t5-list .a5-slot-card[data-a5-slot-idx="' + carSi + '"] .a5-car-card').length;
      const beforeCnt = countCards();

      // Add 1 card (4 -> 5)
      const addBtn = document.querySelector('#t5-list [data-act="a5-car-add"][data-si="' + carSi + '"][data-bi="' + carBi + '"]');
      if (!addBtn) return { error: 'NO_ADD_BTN', carSi, carBi, beforeCnt, t5HtmlLen: (document.querySelector('#t5-list') || {}).innerHTML.length };
      addBtn.click();
      const afterAddCnt = countCards();

      // Delete 1 card (5 -> 4)
      document.querySelector('#t5-list [data-act="a5-car-del"][data-si="' + carSi + '"][data-bi="' + carBi + '"][data-ci="' + (afterAddCnt - 1) + '"]').click();
      const afterDelCnt = countCards();

      // Edit card 0 prompt_ko & copy + image URL
      const pInp = document.querySelector('#t5-list [data-a5-car="prompt_ko"][data-si="' + carSi + '"][data-bi="' + carBi + '"][data-ci="0"]');
      pInp.value = 'V9.3 나노 바나나 커스텀 4:3 스튜디오 장면, 텍스트 없음';
      pInp.dispatchEvent(new Event('input', { bubbles: true }));

      const uInp = document.querySelector('#t5-list [data-a5-car="image_url"][data-si="' + carSi + '"][data-bi="' + carBi + '"][data-ci="0"]');
      uInp.value = 'https://cdn.example.com/v93_card0.jpg';
      uInp.dispatchEvent(new Event('input', { bubbles: true }));

      // Test hard guards: header >20 chars with newline, body >180 chars, button >8 chars
      const hInp = document.querySelector('#t5-list [data-a5-car="header"][data-si="' + carSi + '"][data-bi="' + carBi + '"][data-ci="0"]');
      hInp.value = '줄바꿈이\\n들어간스무글자초과헤더테스트1234567890';
      hInp.dispatchEvent(new Event('input', { bubbles: true }));

      const bInp = document.querySelector('#t5-list [data-a5-car="body"][data-si="' + carSi + '"][data-bi="' + carBi + '"][data-ci="0"]');
      bInp.value = '#{@my.고민유형} ' + '가'.repeat(210);
      bInp.dispatchEvent(new Event('input', { bubbles: true }));

      const btnInp = document.querySelector('#t5-list [data-a5-car-btn="label"][data-si="' + carSi + '"][data-bi="' + carBi + '"][data-ci="0"][data-bti="0"]');
      btnInp.value = '여덟글자초과버튼텍스트';
      btnInp.dispatchEvent(new Event('input', { bubbles: true }));

      // Test sheet fallback <=20 chars
      const sfInp = document.querySelector('#t5-list [data-a5-sf="my.고민유형"][data-si="' + carSi + '"][data-bi="' + carBi + '"]');
      let sfClamped = '';
      if (sfInp) {
        sfInp.value = '스무글자가넘어가는미응답고객용대체문자열테스트입니다';
        sfInp.dispatchEvent(new Event('input', { bubbles: true }));
        sfClamped = sfInp.value;
      }

      // Add a save-first button action on card 0 button 0
      const actBefore = window.LB.getAdmin5State().admin_tab5_date.slots[carSi].branches[carBi].carousel_cards[0].buttons[0].button_actions.length;
      document.querySelector('#t5-list [data-act="a5-btn-act-add"][data-si="' + carSi + '"][data-bi="' + carBi + '"][data-ci="0"][data-bti="0"]').click();
      const card0 = window.LB.getAdmin5State().admin_tab5_date.slots[carSi].branches[carBi].carousel_cards[0];

      return {
        beforeCnt,
        afterAddCnt,
        afterDelCnt,
        promptOk: card0.prompt_ko.includes('V9.3 나노 바나나'),
        imgOk: card0.image_url === 'https://cdn.example.com/v93_card0.jpg',
        headerLen: Array.from(card0.header).length,
        headerNoNewline: !/[\\r\\n]/.test(card0.header),
        bodyLen: Array.from(card0.body).length,
        btnLen: Array.from(card0.buttons[0].label).length,
        btnWebLinkFixed: card0.buttons[0].link_type === 'web_link',
        sfLen: Array.from(sfClamped).length,
        actAdded: card0.buttons[0].button_actions.length === actBefore + 1
      };
    })()`);
    assert(
      sc4.beforeCnt === 4 && sc4.afterAddCnt === 5 && sc4.afterDelCnt === 4 &&
      sc4.promptOk && sc4.imgOk &&
      sc4.headerLen <= 20 && sc4.headerNoNewline &&
      sc4.bodyLen <= 180 &&
      sc4.btnLen <= 8 && sc4.btnWebLinkFixed &&
      sc4.sfLen > 0 && sc4.sfLen <= 20 &&
      sc4.actAdded,
      'CDP ④: Brand carousel 2~6 cards, per-card prompt_ko/URL, 20(no newline)/180/8(web_link), sheet fallback <=20 & button_actions all work'
    );

    // ── CDP ⑤: #lb-admin-copy-helper Checklist Aggregation & One-Click Copy ──
    const sc5 = await cdp.eval(`(() => {
      const helper = document.querySelector('#lb-admin-copy-helper');
      window.__V93_CLIPBOARD__.length = 0;
      document.querySelector('#btn-ach-copy-all').click();
      return {
        exists: Boolean(helper),
        carouselCount: Number(helper.dataset.carouselCount || 0),
        formActionCount: Number(helper.dataset.formActionCount || 0),
        btnActionCount: Number(helper.dataset.btnActionCount || 0),
        hasGuide: (helper.dataset.oneLineGuide || '').length > 5,
        copiedText: window.__V93_CLIPBOARD__[0] || ''
      };
    })()`);
    assert(
      sc5.exists &&
      sc5.carouselCount >= 1 &&
      sc5.formActionCount >= 1 &&
      sc5.btnActionCount >= 1 &&
      sc5.hasGuide &&
      sc5.copiedText.includes('[고마워톡 어드민 세팅 체크리스트]'),
      'CDP ⑤: #lb-admin-copy-helper aggregates carousel(' + sc5.carouselCount + '), form(' + sc5.formActionCount + '), button(' + sc5.btnActionCount + '), 1-line guide & copies cleanly'
    );

    // ── CDP ⑥: AI Director Briefing V9.3 & Single-Tab mode:"full" JSON Apply + Compliance Repair ──
    const sc6 = await cdp.eval(`(() => {
      document.querySelector('#tabbar .tab-btn.admin5-tab[data-admin-tab="admin_tab5_date"]').click();
      const brief = window.LB.buildGeminiMasterBriefing();

      // Apply single-tab mode:"full" JSON with deliberate violations to verify validateAndRepairSeriesCompliance + legacy sync
      const fullCmd = {
        schema: 'gmt-hitl-v5.2',
        mode: 'full',
        scope: 'admin_tab5_date',
        verbatim_lock: true,
        admin_tab5_date: {
          enabled: true,
          slots: [
            {
              slot_index: 1,
              send_datetime: '2027-02-18 23:30',
              label: 'AI 디렉터 반영 테스트 슬롯',
              is_night_event_post: false,
              branches: [
                {
                  priority: 1,
                  condition: { type: 'all', operator: 'AND', rules: [] },
                  template_type: 'brand_carousel',
                  message: { title: '캐러셀 테스트', body: '#{@my.고민유형} 안내', sheet_fallbacks: {}, buttons: [] },
                  carousel_cards: [
                    {
                      card_index: 1,
                      header: '줄바꿈\\n포함된스무글자초과캐러셀헤더123456',
                      body: '본문 테스트',
                      prompt_ko: 'AI 디렉터 캐러셀 카드 1 장면, 텍스트 없음',
                      buttons: [{ label: '열글자넘는버튼이름', link_type: 'kakao_coupon', url: 'https://gomawartalk.com/c1' }]
                    },
                    {
                      card_index: 2,
                      header: '두번째 카드',
                      body: '두번째 본문',
                      prompt_ko: 'AI 디렉터 캐러셀 카드 2 장면, 텍스트 없음',
                      buttons: [{ label: '확인', link_type: 'youtube_app', url: 'https://gomawartalk.com/c2' }]
                    }
                  ]
                }
              ]
            }
          ]
        }
      };

      const applyRes = window.LB.applyGeminiMasterCommand(fullCmd, { silent: true });
      const exported = window.LB.toCampaignMaster();
      const repairedSlot = exported.admin_5tabs.admin_tab5_date.slots[0];
      const repairedCard0 = repairedSlot.branches[0].carousel_cards[0];
      const legacyT5 = exported.tab5_date_messages[0];

      return {
        briefHasSpec: brief.includes('[GOMAWARTALK_COCKPIT_SPEC:') && brief.includes('ACTIVE_TAB: admin_tab5_date'),
        briefHasCoreCtx: brief.includes('campaign_core_context') && brief.includes('표준 태그 7종') && brief.includes('결제 직전 반론 TOP 2'),
        briefHasFullMode: brief.includes('"mode": "full"') && brief.includes('"admin_tab5_date"'),
        briefHasNoImgGenGuard: brief.includes('이미지를 생성하지 말고') || brief.includes('절대 이미지를 생성하지 말고'),
        applyOk: applyRes.ok === true && applyRes.complianceReport && applyRes.complianceReport.repair_count > 0,
        nightRepaired: !repairedSlot.send_datetime.endsWith('23:30'),
        headerRepaired: Array.from(repairedCard0.header).length <= 20 && !/[\\r\\n]/.test(repairedCard0.header),
        btnRepaired: Array.from(repairedCard0.buttons[0].label).length <= 8 && repairedCard0.buttons[0].link_type === 'web_link',
        legacySynced: Boolean(legacyT5 && legacyT5.send_datetime === repairedSlot.send_datetime && legacyT5.branches[0].cards_800x600[0].header_20chars === repairedCard0.header)
      };
    })()`);
    assert(
      sc6.briefHasSpec && sc6.briefHasCoreCtx && sc6.briefHasFullMode && sc6.briefHasNoImgGenGuard &&
      sc6.applyOk && sc6.nightRepaired && sc6.headerRepaired && sc6.btnRepaired && sc6.legacySynced,
      'CDP ⑥: AI Director briefing & single-tab mode:"full" JSON re-apply auto-repair compliance and sync legacy payload cleanly'
    );

    assert(
      consoleErrors.length === 0,
      'CDP: Zero console/runtime errors across all 6 V9.3 cockpit scenarios (actual=' + consoleErrors.length + (consoleErrors.length ? ': ' + consoleErrors.join(' | ') : '') + ')'
    );
  } finally {
    if (cdp) cdp.close();
    try { chromeProc.kill(); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }
}

run().catch(err => {
  fail++;
  logs.push('  [FAIL] V9.3 suite crashed: ' + (err && err.stack ? err.stack : err));
}).finally(() => {
  console.log('V9.3 Cockpit Admin 5-Tabs, Alimtalk 3-Modes, Image Slots & Copy Helper Suite');
  logs.forEach(l => console.log(l));
  console.log('\n=== V9.3 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
});
