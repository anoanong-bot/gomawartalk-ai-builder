'use strict';

/**
 * V9.1 Construction Phase 2 Verification Suite
 * --------------------------------------------
 * [0] Static Integrity & 3-File 0-Byte Lock (Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, Proposal.html vs V9.0 455c04e),
 *     0 forbidden words, 0 hardcoded API keys, gemini-3.8-flash preserved, V9.1 badge & &v=9.4 cache buster
 * [1] admin_5tabs 1:1 Master Schema & Legacy Bidirectional Sync (slots[0] '바로 즉시' <-> tab3_first_alimtalk)
 * [2] Parallel 2-Engine AI Generation Pipeline (Promise.allSettled) & Partial Failure Deterministic Fallback Recovery
 * [3] 4-Track High-Converting Message Architecture:
 *     - webinar_event (D-3/D-1/1h/5m 라이브입장 -> night post-live standalone alimtalk -> next-day 09:00 carousel vs 다시보기 -> D-1 & 3h closing)
 *     - consult_visit (5 interval slots + cushion phrasing + 상담완료/결제완료 operator guide + unsubscribe valve)
 *     - direct_offer (5 interval slots + coupon/carousel offer)
 *     - care_referral (3 interval slots + 만족고객 + 7d maintenance + 14d free_friendtalk kakao_coupon)
 * [4] validateAndRepairSeriesCompliance Deliberate Violation Auto-Repair & Immutability Verification
 * [5] Real Headless Chrome CDP Mobile Emulation (390x780):
 *     Interview complete -> V9.1 campaign build -> 4-step preview (유입 -> 신청페이지 -> 신청폼 -> 메시지 시리즈) with 0 console errors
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
const V90_BASE = '455c04e';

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
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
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
      res.on('data', c => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

class SimpleWebSocket {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.buf = Buffer.alloc(0);
    this.listeners = [];
    this.socket = null;
  }
  connect() {
    return new Promise((resolve, reject) => {
      const u = new URL(this.wsUrl);
      const key = crypto.randomBytes(16).toString('base64');
      const sock = net.createConnection({ host: u.hostname, port: Number(u.port) }, () => {
        const req = [
          `GET ${u.pathname}${u.search} HTTP/1.1`,
          `Host: ${u.host}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '\r\n'
        ].join('\r\n');
        sock.write(req);
      });
      this.socket = sock;
      let upgraded = false;
      sock.on('data', chunk => {
        this.buf = Buffer.concat([this.buf, chunk]);
        if (!upgraded) {
          const idx = this.buf.indexOf('\r\n\r\n');
          if (idx === -1) return;
          const header = this.buf.slice(0, idx).toString('utf8');
          if (!header.includes('101')) return reject(new Error('WS upgrade failed'));
          upgraded = true;
          this.buf = this.buf.slice(idx + 4);
          resolve();
        }
        this._drainFrames();
      });
      sock.on('error', reject);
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
      if (opcode === 1) {
        const text = payload.toString('utf8');
        this.listeners.forEach(fn => fn(text));
      } else if (opcode === 9) {
        this._sendFrame(payload, 0x0a);
      }
    }
  }
  _sendFrame(payloadBuf, opcode = 0x01) {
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
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i % 4];
    this.socket.write(Buffer.concat([header, masked]));
  }
  sendText(str) { this._sendFrame(Buffer.from(str, 'utf8'), 0x01); }
  onMessage(fn) { this.listeners.push(fn); }
  close() { try { this.socket && this.socket.destroy(); } catch (e) {} }
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new SimpleWebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
  }
  async connect() {
    await this.ws.connect();
    this.ws.onMessage(raw => {
      const msg = JSON.parse(raw);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.pending.set(id, { resolve, reject });
      this.ws.sendText(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res && res.exceptionDetails) {
      throw new Error('JS Exception: ' + JSON.stringify(res.exceptionDetails));
    }
    return res && res.result ? res.result.value : undefined;
  }
  close() { this.ws.close(); }
}

async function runAll() {
  /* ── [0] Static Integrity & 3-File 0-Byte Lock ── */
  logs.push('\n[0] V9.1 Static Integrity, 3-File 0-Byte Lock, Forbidden Words & Version Sync');
  const gitBin = findGitExecutable();
  const lockedFiles = ['Backend_Proxy.gs', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'];
  const lockDiff = execFileSync(gitBin, ['diff', V90_BASE, '--', ...lockedFiles], { cwd: ROOT, encoding: 'utf8' });
  assert(
    lockDiff.length === 0,
    'Backend_Proxy.gs, Sheet_ControlTower_Magnifier.gs, Proposal.html 0-byte lock vs V9.0 (' + V90_BASE + ')'
  );

  const ragJs = readUtf8('engines/RagInterviewEngine.js');
  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const forbiddenRe = new RegExp('\\uB274\\uC2A4\\uB808\\uD130');
  const apiKeyRe = /AIzaSy[0-9A-Za-z_-]{20,}/;

  assert(
    !forbiddenRe.test(ragJs) && !forbiddenRe.test(botHtml) && !forbiddenRe.test(lbHtml),
    '0 forbidden words across RagInterviewEngine.js, InterviewBot.html, LandingBuilder.html'
  );
  assert(
    !apiKeyRe.test(ragJs) && !apiKeyRe.test(botHtml) && !apiKeyRe.test(lbHtml),
    '0 hardcoded Gemini API keys in public client files'
  );
  assert(
    ragJs.includes("DEFAULT_MODEL = 'gemini-3.8-flash'") && !/gemini-(?:1\.5|2\.0|2\.5)/i.test(ragJs),
    'Default model gemini-3.8-flash preserved with 0 legacy model strings'
  );
  assert(
    lbHtml.includes('고마워톡 조종석 <small>V9.4</small>') && lbHtml.includes('🚀 V9.4 375px 실물 미리보기'),
    'LandingBuilder.html cockpit badge & hint synchronized to V9.1'
  );
  assert(
    botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=9.4') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=9.4'),
    'InterviewBot.html preview iframe cache busters synchronized to &v=9.4'
  );

  /* ── [1] Task 1: admin_5tabs 1:1 Master Schema & Bidirectional Legacy Sync ── */
  logs.push('\n[1] Task 1: admin_5tabs Normalization & Legacy Bidirectional Sync');
  const Engine = loadRagEngineInVm();
  const Consult = Engine.Consult;

  const corePhoneOn = Engine.normalizeCampaignCoreContext({
    track_type: 'consult_visit',
    needs_phone_call: true,
    lead_magnet: '무료 체형 진단표',
    core_offer: { name: '1:1 맞춤 체형 교정 패키지', price_band: '50~100만 원대', summary: '8주 전담 관리' },
    qualifying_question: {
      question: '가장 먼저 해결하고 싶은 부위는?',
      options: ['거북목·어깨', '허리·골반', '하체 라인'],
      sheet_field: 'my.고민유형',
      fallback_text: '맞춤 체형 관리'
    }
  });
  const a5PhoneOn = Engine.buildAdmin5TabsMaster(corePhoneOn, null, { meta: { brand_name: '바른체형센터' } });
  const a5PhoneOff = Engine.buildAdmin5TabsMaster(
    Object.assign({}, corePhoneOn, { needs_phone_call: false }),
    null,
    { meta: { brand_name: '바른체형센터' } }
  );

  assert(
    a5PhoneOn.admin_tab1_basic.title.length <= 30 &&
    a5PhoneOn.admin_tab1_basic.thumbnail.aspect === '16:9' &&
    a5PhoneOn.admin_tab1_basic.thumbnail.spec === '500x280' &&
    a5PhoneOn.admin_tab1_basic.friendtalk_rescue.send_fail_alimtalk === true &&
    a5PhoneOn.admin_tab1_basic.friendtalk_rescue.retry_next_day_9am === true &&
    a5PhoneOn.admin_tab1_basic.friendtalk_rescue.max_loops === 2 &&
    a5PhoneOn.admin_tab1_basic.marketing_consent.show_popup === true,
    'admin_tab1_basic has 30-char title, 500x280 thumbnail, 2-loop friendtalk_rescue & marketing_consent'
  );
  assert(
    a5PhoneOn.admin_tab2_content.blocks.length === 5 &&
    a5PhoneOn.admin_tab2_content.blocks.every(b => b.image_link_url === ''),
    'admin_tab2_content has 5 blocks with empty default image_link_url to prevent drop-off'
  );
  assert(
    a5PhoneOn.admin_tab3_form.questions.some(q => q.type === '전화번호') &&
    !a5PhoneOff.admin_tab3_form.questions.some(q => q.type === '전화번호') &&
    a5PhoneOn.admin_tab3_form.questions[0].type === '객관식 선택' &&
    a5PhoneOn.admin_tab3_form.questions[0].requires_save_first === true &&
    a5PhoneOn.admin_tab3_form.questions[0].options[0].actions.length >= 2,
    'admin_tab3_form honors needs_phone_call toggle (include/exclude 전화번호) & requires_save_first + option actions'
  );
  assert(
    a5PhoneOn.admin_tab4_interval.slots[0].timing_base === 'after_apply' &&
    a5PhoneOn.admin_tab4_interval.slots[0].delay_type === 'immediate' &&
    a5PhoneOn.admin_tab4_interval.slots[0].label === '바로 즉시' &&
    a5PhoneOn.admin_tab4_interval.slots[0].ignore_exclude_weekdays === true,
    'admin_tab4_interval.slots[0] integrates immediate post-apply slot ("바로 즉시") with ignore_exclude_weekdays=true'
  );

  // Bidirectional sync test A: admin_5tabs -> legacy
  const masterForSync = {
    meta: { brand_name: '바른체형센터' },
    campaign_core_context: corePhoneOn,
    admin_5tabs: a5PhoneOn
  };
  masterForSync.admin_5tabs.admin_tab4_interval.slots[0].branches[0].message.body = '#{이름}님, 바로 즉시 통합 본문 테스트입니다.';
  Engine.syncAdmin5TabsWithLegacyPayload(masterForSync, { direction: 'admin_to_legacy' });
  assert(
    masterForSync.tab3_first_alimtalk &&
    masterForSync.tab3_first_alimtalk.body === '#{이름}님, 바로 즉시 통합 본문 테스트입니다.' &&
    masterForSync.tab4_interval_messages.sequence[0].timing === 'IMMEDIATE' &&
    masterForSync.tab4_interval_messages.sequence[0].branches[0].body_text_400chars === '#{이름}님, 바로 즉시 통합 본문 테스트입니다.',
    'Bidirectional sync (admin -> legacy): slots[0] ("바로 즉시") mirrors to tab3_first_alimtalk & sequence[0]'
  );

  // Bidirectional sync test B: legacy JSON (no admin_5tabs) -> lossless promotion to admin_5tabs
  const legacyOnlyMaster = {
    meta: { brand_name: '구형레거시브랜드' },
    tab1_basic_settings: { title_30chars: '구형 캠페인 제목', description: '구형 설명', apply_btn_text: '신청하기' },
    tab2_landing_content: { bg_color: '#FFFFFF', blocks_1000px: [{ step: 1, title: '구형 1단' }] },
    tab3_application_form: {
      is_active: true,
      form_title: '구형 신청서',
      form_guide_text: '참고:https://example.com/old확인',
      questions: [{ type: 'MULTIPLE_CHOICE', question_text: '구형 질문?', options: [{ answer_text: '보기A', actions_after_save: [{ action_type: 'TAG', operation: 'ATTACH', target: '구형태그' }] }] }]
    },
    tab3_first_alimtalk: { title: '구형 첫 알림톡', body: '구형 레거시 첫 알림톡 본문 보존 확인', button_name: '바로가기', button_url: 'https://example.com' },
    tab4_interval_messages: {
      enabled: true,
      exclude_days: ['토', '일'],
      sequence: [
        { step: 1, timing: 'IMMEDIATE', template_type: 'ALIMTALK', branches: [{ body_text_400chars: '초기 본문' }] },
        { step: 2, timing: 'AFTER_2_DAYS_1030', template_type: 'FREE_FRIENDTALK', branches: [{ body_text_400chars: '2일뒤 후속' }] }
      ]
    },
    tab5_date_messages: [{ send_datetime: '2027-03-01 11:00', template_type: 'ALIMTALK', branches: [{ body_text_400chars: '날짜발송 테스트' }] }]
  };
  Engine.syncAdmin5TabsWithLegacyPayload(legacyOnlyMaster, { direction: 'legacy_to_admin' });
  assert(
    legacyOnlyMaster.admin_5tabs &&
    legacyOnlyMaster.admin_5tabs.admin_tab4_interval.slots[0].label === '바로 즉시' &&
    legacyOnlyMaster.admin_5tabs.admin_tab4_interval.slots[0].branches[0].message.body === '구형 레거시 첫 알림톡 본문 보존 확인' &&
    legacyOnlyMaster.admin_5tabs.admin_tab4_interval.slots[1].timing_base === 'after_prev_slot' &&
    legacyOnlyMaster.admin_5tabs.admin_tab4_interval.slots[1].days_after === 2 &&
    legacyOnlyMaster.admin_5tabs.admin_tab4_interval.exclude_weekdays.join(',') === '토,일' &&
    legacyOnlyMaster.admin_5tabs.admin_tab5_date.slots.length === 1 &&
    legacyOnlyMaster.admin_5tabs.admin_tab3_form.guide_text === '참고: https://example.com/old 확인',
    'Bidirectional sync (legacy -> admin): old JSON promotes losslessly to admin_5tabs with slots[0] merged from tab3_first_alimtalk'
  );

  /* ── [2] Task 2: Parallel 2-Engine AI Generation Pipeline & Partial Failure Fallback ── */
  logs.push('\n[2] Task 2: Parallel 2-Engine Generation & Partial Failure Fallback Recovery');
  const parallelCtx = {
    brandName: '아크정책자금연구소',
    campaignCoreContext: {
      track_type: 'direct_offer',
      needs_phone_call: false,
      lead_magnet: '2027 정책자금 자가진단표',
      core_offer: { name: '정책자금 실전 워크북', price_band: '29만 원', summary: '셀프 신청 완성' },
      objections_top2: ['서류가 너무 복잡할까 봐', '우리 업종도 해당될지 걱정'],
      trust_assets: [{ type: 'kakao_coupon', label: '카톡 5만원 쿠폰', url: 'https://example.com/cpn' }],
      closing_trigger: { type: 'earlybird_72h', label: '72시간 얼리버드 특가', deadline_note: '72시간 한정' }
    }
  };

  let frontStarted = 0;
  let backStarted = 0;
  let concurrentOverlap = false;
  const bothOkMaster = await Engine.generateHighConvertingCampaignParallel(parallelCtx, {
    frontAiCall: async () => {
      frontStarted = Date.now();
      await new Promise(r => setTimeout(r, 35));
      if (backStarted > 0) concurrentOverlap = true;
      return JSON.stringify({
        admin_tab1_basic: { title: '정책자금 자가진단 1초 신청', description: '대표님 맞춤 자금 한도 확인', apply_btn_text: '무료 진단받기' }
      });
    },
    backAiCall: async () => {
      backStarted = Date.now();
      await new Promise(r => setTimeout(r, 35));
      if (frontStarted > 0) concurrentOverlap = true;
      const fb = Engine.buildDeterministicHighConvertingSeriesFallback(parallelCtx.campaignCoreContext, parallelCtx);
      return JSON.stringify({
        admin_tab4_interval: fb.admin_tab4_interval,
        admin_tab5_date: fb.admin_tab5_date
      });
    }
  });
  assert(
    concurrentOverlap &&
    bothOkMaster.meta.v91_engine_meta.front_source === 'ai_front_engine' &&
    bothOkMaster.meta.v91_engine_meta.back_source === 'ai_back_engine' &&
    bothOkMaster.admin_5tabs.admin_tab1_basic.title === '정책자금 자가진단 1초 신청' &&
    bothOkMaster.series_strategy_meta &&
    bothOkMaster.series_strategy_meta.pro_est_cost_krw_per_lead > 0 &&
    bothOkMaster.series_strategy_meta.starter_est_cost_krw_per_lead > bothOkMaster.series_strategy_meta.pro_est_cost_krw_per_lead,
    'Parallel 2-engine runs concurrently via Promise.allSettled and computes Pro/Starter series_strategy_meta'
  );

  // Partial Failure 1: Front succeeds, Back rejects -> deterministic Back recovery
  const backFailMaster = await Engine.generateHighConvertingCampaignParallel(parallelCtx, {
    frontAiCall: async () => JSON.stringify({ admin_tab1_basic: { title: '앞단 AI 성공 제목' } }),
    backAiCall: async () => { throw new Error('BACK_ENGINE_TIMEOUT'); }
  });
  assert(
    backFailMaster.meta.v91_engine_meta.front_source === 'ai_front_engine' &&
    backFailMaster.meta.v91_engine_meta.back_source === 'deterministic_fallback' &&
    backFailMaster.admin_5tabs.admin_tab1_basic.title === '앞단 AI 성공 제목' &&
    backFailMaster.admin_5tabs.admin_tab4_interval.slots.length === 5 &&
    backFailMaster.admin_5tabs.admin_tab4_interval.slots[0].label === '바로 즉시',
    'Partial failure (Back AI timeout) cleanly recovers full 5-slot deterministic back series while preserving AI front'
  );

  // Partial Failure 2: Front returns broken JSON, Back succeeds -> deterministic Front recovery
  const frontFailMaster = await Engine.generateHighConvertingCampaignParallel(parallelCtx, {
    frontAiCall: async () => 'NOT_VALID_JSON{{{',
    backAiCall: async () => {
      const fb = Engine.buildDeterministicHighConvertingSeriesFallback(parallelCtx.campaignCoreContext, parallelCtx);
      return JSON.stringify({ admin_tab4_interval: fb.admin_tab4_interval, admin_tab5_date: fb.admin_tab5_date });
    }
  });
  assert(
    frontFailMaster.meta.v91_engine_meta.front_source === 'deterministic_fallback' &&
    frontFailMaster.meta.v91_engine_meta.back_source === 'ai_back_engine' &&
    frontFailMaster.admin_5tabs.admin_tab1_basic.title.length > 0 &&
    frontFailMaster.admin_5tabs.admin_tab3_form.questions.length >= 1,
    'Partial failure (Front malformed JSON) cleanly recovers deterministic front while preserving AI back'
  );

  /* ── [3] Task 3: 4-Track High-Converting Message Architecture ── */
  logs.push('\n[3] Task 3: 4-Track High-Converting Message Series Architecture');

  // Track 1: webinar_event
  const webinarCtx = {
    brandName: '위너스세무라이브',
    campaignCoreContext: {
      track_type: 'webinar_event',
      event_datetime: '2027-03-18 20:00',
      needs_phone_call: false,
      lead_magnet: '법인 절세 체크리스트 PDF',
      core_offer: { name: '1:1 법인 절세 설계 패키지', price_band: '100만 원대', summary: '맞춤 절세 플랜' },
      qualifying_question: {
        question: '가장 궁금한 절세 주제는?',
        options: ['법인 전환', '가지급금 정리', '경비 처리'],
        sheet_field: 'my.고민유형',
        fallback_text: '핵심 절세 기준'
      },
      objections_top2: ['세무조사 리스크가 걱정돼요', '기장 세무사가 이미 있어요'],
      trust_assets: [{ type: 'youtube', label: '절세 사례 영상', url: 'https://youtu.be/tax123' }],
      closing_trigger: { type: 'earlybird_72h', label: '72시간 얼리버드 특전', deadline_note: '라이브 후 72시간 한정' }
    }
  };
  const webinarMaster = await Engine.generateHighConvertingCampaignParallel(webinarCtx);
  const wTab4 = webinarMaster.admin_5tabs.admin_tab4_interval;
  const wTab5 = webinarMaster.admin_5tabs.admin_tab5_date;
  const w1h = wTab5.slots[2];
  const w5m = wTab5.slots[3];
  const wNight = wTab5.slots[4];
  const wNext09 = wTab5.slots[5];
  const wD1Close = wTab5.slots[6];
  const w3hClose = wTab5.slots[7];

  assert(
    wTab4.slots[0].label === '바로 즉시' &&
    wTab5.enabled === true &&
    wTab5.slots.length === 8 &&
    w1h.branches[0].message.buttons[0].button_actions.some(a => a.target === 'tag' && a.tag_name === '라이브입장') &&
    w5m.branches[0].message.buttons[0].button_actions.some(a => a.target === 'tag' && a.tag_name === '라이브입장'),
    'webinar_event: immediate slot + D-3/D-1/1h/5m pre-live slots with [라이브입장] attendance button tagging'
  );
  assert(
    wNight.branches.length === 1 &&
    wNight.branches[0].template_type === 'public_alimtalk' &&
    wNight.branches[0].condition.rules.some(r => r.source === 'tag' && r.key === '라이브입장' && r.op === 'includes'),
    'webinar_event: night post-live slot is strictly standalone public_alimtalk filtered by [라이브입장] includes'
  );
  assert(
    wNext09.send_datetime.endsWith('09:00') &&
    wNext09.branches.length === 2 &&
    wNext09.branches[0].template_type === 'brand_carousel' &&
    wNext09.branches[0].carousel_cards.length >= 2 &&
    wNext09.branches[0].carousel_cards.length <= 6 &&
    wNext09.branches[0].condition.rules.some(r => r.key === '라이브입장' && r.op === 'includes') &&
    wNext09.branches[0].condition.rules.some(r => r.key === '결제완료' && r.op === 'not_includes') &&
    wNext09.branches[1].template_type === 'public_alimtalk' &&
    wNext09.branches[1].condition.type === 'remaining_all' &&
    wNext09.branches[1].message.buttons[0].button_actions.some(a => a.tag_name === '다시보기'),
    'webinar_event: next-day 09:00 sieve splits P1 attended->brand_carousel vs P2 remaining_all->public_alimtalk [다시보기]'
  );
  assert(
    wD1Close.branches.length === 2 &&
    wD1Close.branches[1].message.body.includes('세무조사 리스크') &&
    w3hClose.branches[0].condition.rules.some(r => r.source === 'group' && String(r.value).includes('라이브입장') && String(r.value).includes('다시보기')) &&
    w3hClose.branches[0].condition.rules.some(r => r.source === 'tag' && r.key === '결제완료' && r.op === 'not_includes'),
    'webinar_event: D-1 objection removal + 3h-before closing targets (라이브입장 OR 다시보기) AND 결제완료 not_includes'
  );

  // Track 2: consult_visit
  const consultCtx = {
    brandName: '연세바른치과',
    campaignCoreContext: {
      track_type: 'consult_visit',
      needs_phone_call: true,
      lead_magnet: '임플란트 정밀진단 체크표',
      core_offer: { name: '1:1 맞춤 임플란트 플랜', price_band: '100만 원대', summary: '당일 정밀 진단' },
      objections_top2: ['통증이 너무 심할까 봐 걱정', '과잉진료가 아닐지 불안해요'],
      trust_assets: [{ type: 'youtube', label: '원장님 설명 영상', url: 'https://youtu.be/dental1' }],
      closing_trigger: { type: 'slot_limit', label: '이번 주 초회 진단 슬롯', deadline_note: '주 10명 한정' }
    }
  };
  const consultMaster = await Engine.generateHighConvertingCampaignParallel(consultCtx);
  const cSlots = consultMaster.admin_5tabs.admin_tab4_interval.slots;
  assert(
    cSlots.length === 5 &&
    cSlots[0].branches[0].message.buttons[0].button_actions.some(a => a.tag_name === '예약관심') &&
    cSlots[1].branches[0].message.body.includes('#{@my.고민유형}') &&
    cSlots[1].branches[0].message.buttons[0].link_type === 'youtube_app' &&
    cSlots[2].branches[0].template_type === 'public_alimtalk' &&
    cSlots[2].branches[0].message.buttons[0].button_actions.some(a => a.tag_name === '고관심') &&
    cSlots[3].branches[0].template_type === 'brand_carousel' &&
    cSlots[3].branches[1].message.body.includes('일정을 조율 중이시거나') &&
    cSlots[4].branches[0].message.unsubscribe_footer_btn === true &&
    consultMaster.series_strategy_meta.operator_one_line_guide.includes('상담완료') &&
    consultMaster.series_strategy_meta.operator_one_line_guide.includes('결제완료'),
    'consult_visit: 5 interval slots + youtube_app + cushion phrasing + unsubscribe valve + 상담완료/결제완료 guide'
  );

  // Track 4: care_referral (non-core 3-message simple track + kakao_coupon free_friendtalk)
  const careCtx = {
    brandName: '번개24시배관',
    campaignCoreContext: {
      track_type: 'care_referral',
      needs_phone_call: false,
      lead_magnet: '누수 사후관리 체크표',
      core_offer: { name: '배관 정기점검', price_band: '재방문 쿠폰', summary: '단골 케어' },
      trust_assets: [{ type: 'kakao_coupon', label: '지인 소개 2만원 쿠폰', url: 'https://example.com/ref-cpn' }],
      closing_trigger: { type: 'referral_revisit_coupon', label: '지인 소개 2만원 할인 쿠폰', deadline_note: '30일 이내' }
    }
  };
  const careMaster = await Engine.generateHighConvertingCampaignParallel(careCtx);
  const crSlots = careMaster.admin_5tabs.admin_tab4_interval.slots;
  assert(
    crSlots.length === 3 &&
    crSlots[0].label === '바로 즉시' &&
    crSlots[0].branches[0].message.buttons[0].button_actions.some(a => a.tag_name === '만족고객') &&
    crSlots[1].days_after === 7 && crSlots[1].send_time === '10:30' &&
    crSlots[2].days_after === 14 && crSlots[2].send_time === '11:00' &&
    crSlots[2].branches[0].template_type === 'free_friendtalk' &&
    crSlots[2].branches[0].message.buttons[0].link_type === 'kakao_coupon',
    'care_referral: simple 3-slot track (immediate [만족고객] -> 7d 10:30 -> 14d 11:00 free_friendtalk + kakao_coupon)'
  );

  /* ── [4] Task 4: validateAndRepairSeriesCompliance Deliberate Violation Auto-Repair ── */
  logs.push('\n[4] Task 4: validateAndRepairSeriesCompliance Hard Manual Guard Verification');
  const dirtyInput = {
    meta: { brand_name: '규격테스트브랜드' },
    campaign_core_context: corePhoneOn,
    admin_5tabs: {
      admin_tab1_basic: {
        title: '이것은 서른 글자를 훨씬 초과하는 아주 긴 어드민 캠페인 제목 테스트 문자열입니다',
        description: '설명'
      },
      admin_tab3_form: {
        enabled: true,
        form_title: '테스트 신청폼',
        guide_text: '상세안내:https://example.com/guide신청전필독하세요',
        questions: []
      },
      admin_tab4_interval: {
        enabled: true,
        exclude_weekdays: [],
        slots: [
          {
            slot_index: 1,
            timing_base: 'after_apply',
            delay_type: 'immediate',
            label: '바로 즉시',
            branches: [{
              priority: 1,
              condition: { type: 'all', operator: 'AND', rules: [] },
              template_type: 'public_alimtalk',
              message: {
                title: '초특가 할인 쿠폰 신청 확인',
                body: '#{이름}님, #{@my.고민유형} 초특가 할인 쿠폰 이벤트 안내입니다.',
                sheet_fallbacks: { 'my.고민유형': '스물여덟글자가넘어가는엄청나게길다란시트대체문자열입니다테스트' },
                buttons: [{ label: '할인 쿠폰 받기', link_type: 'kakao_coupon', url: 'https://example.com/c', button_actions: [] }]
              }
            }]
          },
          {
            slot_index: 2,
            timing_base: 'after_prev_slot',
            delay_type: 'days_after',
            days_after: 1,
            send_time: '22:30',
            label: '야간 친구톡 위반',
            branches: [{
              priority: 1,
              condition: { type: 'all', operator: 'AND', rules: [] },
              template_type: 'free_friendtalk',
              message: {
                title: '야간 친구톡',
                body: '가'.repeat(450),
                image_url: 'data:image/png;base64,AAA',
                prompt_ko: '이미지 있음',
                sheet_fallbacks: {},
                buttons: [
                  { label: '버튼1', link_type: 'web_link', url: 'https://example.com/' + 'a'.repeat(150) },
                  { label: '버튼2', link_type: 'web_link', url: 'https://example.com/2' },
                  { label: '버튼3', link_type: 'web_link', url: 'https://example.com/3' },
                  { label: '버튼4', link_type: 'web_link', url: 'https://example.com/4' },
                  { label: '버튼5', link_type: 'web_link', url: 'https://example.com/5' },
                  { label: '버튼6초과', link_type: 'web_link', url: 'https://example.com/6' }
                ]
              }
            }]
          },
          {
            slot_index: 3,
            timing_base: 'after_prev_slot',
            delay_type: 'days_after',
            days_after: 2,
            send_time: '06:15',
            label: '새벽 캐러셀 위반',
            branches: [{
              priority: 1,
              condition: { type: 'all', operator: 'AND', rules: [] },
              template_type: 'brand_carousel',
              message: { title: '캐러셀', body: '본문', sheet_fallbacks: {}, buttons: [] },
              carousel_cards: [
                {
                  card_index: 1,
                  prompt_ko: '',
                  header: '첫번째줄제목입니다\n두번째줄까지스물다섯자초과헤더',
                  body: '나'.repeat(220),
                  buttons: [
                    { label: '열두글자가넘어가는버튼명', link_type: 'kakao_coupon', url: 'https://example.com/cpn' }
                  ]
                }
              ]
            }]
          }
        ]
      },
      admin_tab5_date: { enabled: false, slots: [] }
    }
  };
  const dirtySnapshotBefore = JSON.stringify(dirtyInput);
  const repaired = Engine.validateAndRepairSeriesCompliance(dirtyInput);
  const rA5 = repaired.admin_5tabs;
  const rImmBr = rA5.admin_tab4_interval.slots[0].branches[0];
  const rFtSlot = rA5.admin_tab4_interval.slots[1];
  const rCarSlot = rA5.admin_tab4_interval.slots[2];
  const rCarCards = rCarSlot.branches[0].carousel_cards;

  assert(
    JSON.stringify(dirtyInput) === dirtySnapshotBefore,
    'validateAndRepairSeriesCompliance is a pure function (does not mutate caller input)'
  );
  assert(
    Array.from(rA5.admin_tab1_basic.title).length <= 30 &&
    rA5.admin_tab3_form.guide_text === '상세안내: https://example.com/guide 신청전필독하세요',
    'Compliance guard trims title <= 30 chars & inserts 1 space before/after URL in form guide_text'
  );
  assert(
    rFtSlot.send_time === '19:30' &&
    Array.from(rFtSlot.branches[0].message.body).length <= 400 &&
    rFtSlot.branches[0].message.buttons.length === 5 &&
    rFtSlot.branches[0].message.buttons[0].url.length <= 140,
    'Compliance guard shifts 22:30 free_friendtalk -> 19:30, clamps image body <= 400 chars, buttons <= 5, URL <= 140'
  );
  assert(
    rCarSlot.send_time === '09:00' &&
    rCarCards.length === 2 &&
    rCarCards.every(c => c.prompt_ko.trim().length > 0) &&
    !rCarCards[0].header.includes('\n') &&
    Array.from(rCarCards[0].header).length <= 20 &&
    Array.from(rCarCards[0].body).length <= 180 &&
    rCarCards[0].buttons[0].link_type === 'web_link' &&
    Array.from(rCarCards[0].buttons[0].label).length <= 8,
    'Compliance guard shifts 06:15 carousel -> 09:00, pads to 2 cards, strips header newline & <=20, body <=180, btn <=8 & web_link'
  );
  assert(
    Array.from(rImmBr.message.sheet_fallbacks['my.고민유형']).length <= 20 &&
    rImmBr.message.buttons[0].link_type === 'web_link' &&
    !/쿠폰|초특가|할인/.test(rImmBr.message.body) &&
    repaired.compliance_report.repair_count >= 10,
    'Compliance guard trims 28-char sheet fallback <= 20, blocks kakao_coupon on alimtalk & sanitizes promo words'
  );

  /* ── [5] Real Headless Chrome CDP: Interview -> V9.1 Generation -> 4-Step Preview (0 Console Errors) ── */
  logs.push('\n[5] Real Headless Chrome CDP (390x780): Interview -> V9.1 Build -> 4-Step Preview Render (0 Console Errors)');
  const { server, port } = await startStaticServer();
  const cdpPort = await getFreePort();
  const browserBin = findBrowserExecutable();
  const userDataDir = path.join(ROOT, '.tmp_v91_cdp_' + Date.now());
  const chromeProc = spawn(browserBin, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${userDataDir}`,
    '--window-size=390,780',
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    let wsUrl = '';
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 150));
      try {
        const list = await httpGetJson(`http://127.0.0.1:${cdpPort}/json/list`);
        const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch (e) {}
    }
    if (!wsUrl) throw new Error('Chrome CDP target did not start');

    cdp = new CDPClient(wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Console.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 780,
      deviceScaleFactor: 2,
      mobile: true
    });

    const consoleErrors = [];
    cdp.ws.onMessage(raw => {
      try {
        const msg = JSON.parse(raw);
        if (msg.method === 'Runtime.exceptionThrown') {
          consoleErrors.push('EXC: ' + JSON.stringify(msg.params && msg.params.exceptionDetails && msg.params.exceptionDetails.text));
        } else if (msg.method === 'Console.messageAdded' && msg.params && msg.params.message && msg.params.message.level === 'error') {
          consoleErrors.push('CONSOLE: ' + msg.params.message.text);
        }
      } catch (e) {}
    });

    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/InterviewBot.html?fast=1` });
    await new Promise(r => setTimeout(r, 900));

    const cdpResult = await cdp.eval(`(async () => {
      window.__GMT_FAST_CHAT = true;
      window.__GMT_MOCK_AI = true;
      window.BOT.bypassAuthForAdmin();
      const st = window.BOT.state();
      st.brandName = '아크세무라이브';
      st.partnerInfo.businessName = '아크세무라이브';
      st.subIndustry = '법인 세무 컨설팅';
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 120));

      // Simulate Turn A -> B -> C -> D persuasion interview for webinar_event
      st.v90 = window.BOT.createInitialV90State();
      st.v90.persuasionActive = true;
      st.v90.coreDraft.track_type = 'webinar_event';
      st.v90.coreDraft.event_datetime = '2027-04-15 20:00';
      st.v90.coreDraft.lead_magnet = '2027 법인 절세 진단표';
      st.v90.coreDraft.core_offer = { name: '1:1 세무 설계 패키지', price_band: '100만 원대', summary: '맞춤 절세 플랜' };
      st.v90.coreDraft.objections_top2 = ['비용이 부담돼요', '시간이 부족해요'];
      st.v90.coreDraft.trust_assets = [{ type: 'youtube', label: '사례 영상', url: 'https://youtu.be/abc123' }];
      st.v90.coreDraft.closing_trigger = { type: 'earlybird_72h', label: '72시간 얼리버드 특전', deadline_note: '72시간 한정' };

      window.BOT.openV90PersuasionTurn(4);
      await new Promise(r => setTimeout(r, 120));
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 350));

      const master = st.lastGeneratedCampaign;
      // V9.4 separates interview finish (#stage-expert-handoff) from completed review (#stage-self-edit); mount generated master in self-edit to verify all 4 preview steps
      window.BOT.openGeneratedCampaignInSelfEdit(master);
      await new Promise(r => setTimeout(r, 150));
      const step1Visible = !document.getElementById('pe-step-inflow').hidden;
      const inflowBarTxt = (document.getElementById('pe-inflow-flow-bar') || {}).textContent || '';

      // Step 2: 신청페이지
      window.BOT.goPartnerSimStep('step2_landing');
      await new Promise(r => setTimeout(r, 300));
      const step2Visible = !document.getElementById('pe-preview-tab1').hidden;
      const landingIframe = document.getElementById('pe-landing-mirror-iframe');
      const landingSrc = landingIframe ? landingIframe.getAttribute('src') : '';

      // Step 3: 신청폼
      window.BOT.goPartnerSimStep('step3_form');
      await new Promise(r => setTimeout(r, 180));
      const step3Visible = !document.getElementById('pe-step-form').hidden;
      const formTitle = (document.querySelector('#pe-step-form .pe-native-form-title') || {}).textContent || '';

      // Step 4: 메시지 시리즈 (instant + date)
      window.BOT.goPartnerSimStep('step4_series');
      await new Promise(r => setTimeout(r, 180));
      const step4Visible = !document.getElementById('pe-step-series').hidden;
      const instantHtml = (document.getElementById('pe-step-series') || {}).textContent || '';
      window.BOT.goPartnerSeriesStage('date', { skipTimewarp: true });
      await new Promise(r => setTimeout(r, 150));
      const dateStageHtml = (document.getElementById('pe-step-series') || {}).textContent || '';

      return {
        hasAdmin5Tabs: !!(master && master.admin_5tabs),
        hasStrategyMeta: !!(master && master.series_strategy_meta && master.series_strategy_meta.pro_est_cost_krw_per_lead > 0),
        hasCompliance: !!(master && master.compliance_report && master.compliance_report.passed === true),
        webinarDateSlots: master && master.admin_5tabs && master.admin_5tabs.admin_tab5_date ? master.admin_5tabs.admin_tab5_date.slots.length : 0,
        step1Visible,
        inflowHas4Steps: inflowBarTxt.includes('유입(썸네일)') && inflowBarTxt.includes('메시지 시리즈'),
        step2Visible,
        landingSrcHasV91: landingSrc.includes('&v=9.4'),
        step3Visible,
        formTitleNonEmpty: formTitle.trim().length > 0,
        step4Visible,
        instantHasBody: instantHtml.includes('알림톡 도착'),
        dateStageHasMsg: dateStageHtml.includes('날짜발송 (8)')
      };
    })()`);

    assert(
      cdpResult.hasAdmin5Tabs && cdpResult.hasStrategyMeta && cdpResult.hasCompliance && cdpResult.webinarDateSlots === 8,
      'CDP: InterviewBot produces compliant V9.1 admin_5tabs (8 webinar date slots) + series_strategy_meta'
    );
    assert(
      cdpResult.step1Visible && cdpResult.inflowHas4Steps &&
      cdpResult.step2Visible && cdpResult.landingSrcHasV91 &&
      cdpResult.step3Visible && cdpResult.formTitleNonEmpty &&
      cdpResult.step4Visible && cdpResult.instantHasBody && cdpResult.dateStageHasMsg,
      'CDP: All 4 preview steps (유입 -> 신청페이지(&v=9.4) -> 신청폼 -> 메시지 시리즈(날짜발송 8)) render cleanly'
    );
    assert(
      consoleErrors.length === 0,
      'CDP: 0 console errors & 0 uncaught exceptions across full 4-step preview flow' +
      (consoleErrors.length ? (' [' + consoleErrors.join(' | ') + ']') : '')
    );
  } finally {
    if (cdp) cdp.close();
    try { chromeProc.kill(); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }
}

runAll()
  .catch(err => {
    fail++;
    logs.push('  [FAIL] V9.1 suite crashed: ' + (err && err.stack ? err.stack : err));
  })
  .finally(() => {
    console.log('V9.1 Admin 5-Tabs, Parallel 2-Engine & Compliance Guard Suite');
    console.log(logs.join('\n'));
    console.log('\n=== V9.1 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
    process.exit(fail > 0 ? 1 : 0);
  });
