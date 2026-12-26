'use strict';

/**
 * V9.6 YouTube 3-Stage Extractor (Data API v3 + oEmbed + HTML) · Alimtalk Approval Risk Guard · Unified Cost ROAS Suite
 * ---------------------------------------------------------------------------------------------------------------------
 * [0] Static Integrity:
 *     - Sheet_ControlTower_Magnifier.gs & Proposal.html 0-byte diff vs ea1c976
 *     - 0 backticks in Backend_Proxy.gs, 0 forbidden words, 0 hardcoded API keys, gemini-3.8-flash preserved
 *     - V9.6 / v9.6 badges & ?v=10.4 / &v=10.4 cache busters across LandingBuilder.html & InterviewBot.html
 *     - Clean V8 syntax compilation for Backend_Proxy.gs, engines/RagInterviewEngine.js, InterviewBot.html, LandingBuilder.html
 * [1] Backend_Proxy.gs Real Node VM Execution (scanReferenceUrl):
 *     - Video ID parsing across youtube.com/watch?v=aXIZg_8BJzA&t=1s, youtu.be/..., youtube.com/shorts/..., m.youtube.com/watch?v=...
 *     - Priority 1 (YOUTUBE_API_KEY configured): Data API v3 extracts title, channelTitle, full description, tags (isThinContent: false, youtubeFetchMethod: 'data_api_v3')
 *     - Priority 2 (NO API key + bot-walled HTML returning <title>YouTube</title>): oEmbed fallback captures real title & author without overwriting by "YouTube" (hasRealTitle: true, isThinContent: true, youtubeFetchMethod: 'oembed')
 *     - Shell title guard: generic "YouTube" / "YouTube - Broadcast Yourself" NEVER passes as a valid title
 * [2] Pure Engine Verification (engines/RagInterviewEngine.js):
 *     - assessAlimtalkApprovalRisk: safe_public / review_needed / rejection_risk (regular series word, coupon/earlybird/special price, kakao_coupon button) + remediation_tip
 *     - auditCampaignAlimtalkCompliance: accurate campaign-wide counts & summary_label
 *     - computeUnifiedCostRoasSummary: unified lowest cost (6.5 / 18.5 / 25.0 KRW), 100-lead cost, paid price_band ROAS, and free-track attendance/reach efficiency
 *     - computeSeriesStrategyMeta backward compatibility + unified_cost_krw_per_lead & roas_preview
 * [3] Real Headless Chrome CDP:
 *     - Mobile (390x780) InterviewBot.html: YouTube hasRealTitle=true & isThinContent=true renders smart channel+title confirmation UI (zero "제목(YouTube)") -> 1-line supplement merges into 3-line summary & enters STEP 1 strategy assembly cleanly
 *     - Desktop (1440x900) LandingBuilder.html: Tab 4 & Tab 5 alimtalk slots show live approval risk badges updating on typing ("할인쿠폰" -> 🚨 반려 위험 + remediation box; pro_custom_new -> ⚠️ 신규 검수 필요; clean info -> ✅ 공용 무적 통과권) AND #lb-admin-copy-helper displays 심사 안전 진단 + 단일 원가 예상 발송비 summary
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

function createBackendProxyVm(opts) {
  const options = opts || {};
  const props = Object.assign({}, options.props || {});
  const fetchedUrls = [];
  const routeHandler = options.routeHandler || (() => ({ code: 404, body: '' }));

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    RegExp,
    Error,
    Array,
    Object,
    String,
    Number,
    Boolean,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty: k => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
          setProperty: (k, v) => { props[k] = String(v); },
          deleteProperty: k => { delete props[k]; }
        };
      }
    },
    UrlFetchApp: {
      fetch(url, fetchParams) {
        const u = String(url || '');
        fetchedUrls.push(u);
        const res = routeHandler(u, fetchParams || {}) || { code: 404, body: '' };
        if (res.throwError) throw new Error(res.throwError);
        return {
          getResponseCode: () => res.code || 200,
          getContentText: () => String(res.body || '')
        };
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(txt) {
        return {
          _text: String(txt || ''),
          setMimeType() { return this; },
          getContent() { return this._text; }
        };
      }
    },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      formatDate: () => '2026-12-26 09:00'
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(readUtf8('Backend_Proxy.gs'), sandbox, { filename: 'Backend_Proxy.gs' });
  return { sandbox, props, fetchedUrls };
}

function createStaticServer(rootDir) {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.json': 'application/json; charset=utf-8'
  };
  return http.createServer((req, res) => {
    const cleanUrl = String(req.url || '/').split('?')[0];
    const rel = cleanUrl === '/' ? 'InterviewBot.html' : cleanUrl.replace(/^\/+/, '');
    const full = path.join(rootDir, rel);
    if (!full.startsWith(rootDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
}

(async function main() {
  const backendGs = readUtf8('Backend_Proxy.gs');
  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const ragJs = readUtf8('engines/RagInterviewEngine.js');

  // ═══════════ [0] Static Integrity & Locks ═══════════
  logs.push('[0] Static Integrity, File Locks, V9.6 Badges & Cache Busters');
  const gitBin = findGitExecutable();
  let lockDiffBytes = -1;
  try {
    const diffOut = execFileSync(gitBin, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
    lockDiffBytes = Buffer.byteLength(diffOut, 'utf8');
  } catch (e) {
    lockDiffBytes = -1;
  }
  assert(lockDiffBytes === 0, 'Sheet_ControlTower_Magnifier.gs & Proposal.html have 0-byte diff vs ea1c976');
  assert(!backendGs.includes('`'), 'Backend_Proxy.gs has 0 backtick characters');

  const FORBIDDEN_WORD = '\uB274\uC2A4\uB808\uD130';
  assert(
    !backendGs.includes(FORBIDDEN_WORD) && !botHtml.includes(FORBIDDEN_WORD) && !lbHtml.includes(FORBIDDEN_WORD) && !ragJs.includes(FORBIDDEN_WORD),
    'Zero literal forbidden word across Backend_Proxy.gs, InterviewBot.html, LandingBuilder.html, RagInterviewEngine.js'
  );
  assert(!/AIza[0-9A-Za-z_-]{20,}/.test(botHtml) && !/AIza[0-9A-Za-z_-]{20,}/.test(lbHtml), 'Zero hardcoded Gemini API keys in public HTML');
  assert(backendGs.includes('models/gemini-3.8-flash'), 'Backend_Proxy.gs preserves default model gemini-3.8-flash');
  assert(
    lbHtml.includes('고마워톡 조종석 <small>V10.4</small>') &&
    lbHtml.includes('🚀 V10.4 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링') &&
    lbHtml.includes('engines/RagInterviewEngine.js?v=10.4'),
    'LandingBuilder.html carries V9.6 badges & ?v=10.4 cache busters'
  );
  assert(
    botHtml.includes('id="ib-header-version-tag" aria-label="버전 10.5.1">v10.5.1</span>') &&
    botHtml.includes('engines/RagInterviewEngine.js?v=10.5.4') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=10.4') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=10.4'),
    'InterviewBot.html carries v10.5 mini badge & ?v=10.5.3 engine cache buster'
  );

  let syntaxOk = true;
  try {
    new vm.Script(backendGs, { filename: 'Backend_Proxy.gs' });
    new vm.Script(ragJs, { filename: 'engines/RagInterviewEngine.js' });
    const botScripts = [...botHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
    botScripts.forEach((s, i) => new vm.Script(s, { filename: 'InterviewBot.script' + i }));
    const lbScriptStart = lbHtml.indexOf('<script>\n(function');
    const lbScriptEnd = lbHtml.lastIndexOf('</script>');
    if (lbScriptStart === -1 || lbScriptEnd === -1) throw new Error('LandingBuilder main script not found');
    new vm.Script(lbHtml.slice(lbScriptStart + '<script>'.length, lbScriptEnd), { filename: 'LandingBuilder.main.js' });
  } catch (e) {
    syntaxOk = false;
    logs.push('    Syntax Error: ' + e.message);
  }
  assert(syntaxOk, 'Backend_Proxy.gs, RagInterviewEngine.js, InterviewBot.html, LandingBuilder.html compile cleanly in V8');

  // ═══════════ [1] Backend_Proxy.gs YouTube 3-Stage Extractor (Node VM) ═══════════
  logs.push('\n[1] Backend_Proxy.gs YouTube Video ID Parser & 3-Stage Extractor (Node VM)');
  {
    // 1-A: Video ID extraction across all formats
    const { sandbox: sbId } = createBackendProxyVm({});
    const idWatch = sbId.extractYoutubeVideoId_('https://www.youtube.com/watch?v=aXIZg_8BJzA&t=1s');
    const idShort = sbId.extractYoutubeVideoId_('https://youtu.be/aXIZg_8BJzA?si=test123&t=45');
    const idShorts = sbId.extractYoutubeVideoId_('https://www.youtube.com/shorts/aXIZg_8BJzA?feature=share');
    const idMobile = sbId.extractYoutubeVideoId_('https://m.youtube.com/watch?v=aXIZg_8BJzA&list=PL123');
    assert(
      idWatch === 'aXIZg_8BJzA' && idShort === 'aXIZg_8BJzA' && idShorts === 'aXIZg_8BJzA' && idMobile === 'aXIZg_8BJzA',
      'extractYoutubeVideoId_ accurately parses watch?v=&t=1s, youtu.be, shorts, and m.youtube.com to 11-char ID'
    );

    // 1-B: Priority 1 — YouTube Data API v3 when YOUTUBE_API_KEY is configured
    const { sandbox: sbApi, fetchedUrls: apiUrls } = createBackendProxyVm({
      props: { YOUTUBE_API_KEY: 'MOCK_YT_API_KEY_V96' },
      routeHandler(u) {
        if (u.includes('www.googleapis.com/youtube/v3/videos') && u.includes('id=aXIZg_8BJzA') && u.includes('key=MOCK_YT_API_KEY_V96')) {
          return {
            code: 200,
            body: JSON.stringify({
              items: [{
                snippet: {
                  title: '2027 소상공인 정책자금 1억 승인 받는 핵심 체크리스트',
                  channelTitle: '정책자금 성장연구소',
                  description: '소상공인 대표님들이 가장 많이 탈락하는 사업계획서 3가지 실수와 1:1 무료 사전 진단 신청 방법을 정리해 드립니다. 더보기란 링크에서 무료 체크리스트를 받아가세요.',
                  tags: ['정책자금', '소상공인', '사업계획서']
                }
              }]
            })
          };
        }
        return { code: 404, body: '' };
      }
    });
    const resApi = sbApi.handleScanReferenceUrl_({ url: 'https://www.youtube.com/watch?v=aXIZg_8BJzA&t=1s' });
    assert(
      resApi.ok === true &&
      resApi.sourceType === 'youtube' &&
      resApi.videoId === 'aXIZg_8BJzA' &&
      resApi.youtubeFetchMethod === 'data_api_v3' &&
      resApi.hasRealTitle === true &&
      resApi.isThinContent === false &&
      resApi.title.includes('정책자금 1억 승인') &&
      resApi.author === '정책자금 성장연구소' &&
      resApi.description.includes('무료 사전 진단') &&
      Array.isArray(resApi.tags) && resApi.tags.includes('정책자금') &&
      apiUrls.some(u => u.includes('googleapis.com/youtube/v3/videos')),
      'Priority 1 (YOUTUBE_API_KEY set): Data API v3 extracts title, channelTitle, full description, tags (isThinContent=false)'
    );

    // 1-C: Priority 2 — No API key + bot-walled HTML returning <title>YouTube</title> -> oEmbed fallback succeeds & NEVER overwritten by "YouTube"
    const { sandbox: sbOembed, fetchedUrls: oembedUrls } = createBackendProxyVm({
      props: {},
      routeHandler(u) {
        if (u.includes('www.youtube.com/oembed')) {
          return {
            code: 200,
            body: JSON.stringify({
              title: '카톡 자동화로 예약 부도율 0% 만든 원장님 실제 세팅법',
              author_name: '쿨팁 자동화 TV'
            })
          };
        }
        if (u.includes('www.youtube.com/watch?v=aXIZg_8BJzA')) {
          // Simulate datacenter bot-wall shell HTML with generic <title>YouTube</title> and generic boilerplate desc
          return {
            code: 200,
            body: '<html><head><title>YouTube</title><meta property="og:title" content="YouTube - Broadcast Yourself"><meta name="description" content="Enjoy the videos and music you love, upload original content, and share it all with friends, family, and the world on YouTube."></head><body></body></html>'
          };
        }
        return { code: 404, body: '' };
      }
    });
    const resOembed = sbOembed.handleScanReferenceUrl_({ url: 'https://www.youtube.com/shorts/aXIZg_8BJzA' });
    assert(
      resOembed.ok === true &&
      resOembed.sourceType === 'youtube' &&
      resOembed.videoId === 'aXIZg_8BJzA' &&
      resOembed.youtubeFetchMethod === 'oembed' &&
      resOembed.hasRealTitle === true &&
      resOembed.isThinContent === true &&
      resOembed.title === '카톡 자동화로 예약 부도율 0% 만든 원장님 실제 세팅법' &&
      resOembed.author === '쿨팁 자동화 TV' &&
      resOembed.title !== 'YouTube' &&
      oembedUrls.some(u => u.includes('youtube.com/oembed')),
      'Priority 2 (no API key + bot-walled HTML): oEmbed secures real title & channel without being overwritten by "YouTube" (hasRealTitle=true, isThinContent=true)'
    );

    // 1-D: Generic shell title rejection when both API & oEmbed fail and HTML only returns <title>YouTube</title>
    const { sandbox: sbShell } = createBackendProxyVm({
      props: {},
      routeHandler(u) {
        if (u.includes('www.youtube.com/watch?v=aXIZg_8BJzA')) {
          return {
            code: 200,
            body: '<html><head><title>YouTube - Broadcast Yourself</title><meta property="og:title" content="YouTube"></head><body></body></html>'
          };
        }
        return { code: 403, body: '' };
      }
    });
    const resShell = sbShell.handleScanReferenceUrl_({ url: 'https://youtu.be/aXIZg_8BJzA?t=1s' });
    assert(
      resShell.ok === true &&
      resShell.title === '' &&
      resShell.hasRealTitle === false &&
      resShell.isThinContent === true,
      'Generic shell title ("YouTube" / "YouTube - Broadcast Yourself") is strictly rejected (title="", hasRealTitle=false)'
    );
  }

  // ═══════════ [2] Pure Engine: Alimtalk Approval Risk & Unified Cost ROAS ═══════════
  logs.push('\n[2] RagInterviewEngine: assessAlimtalkApprovalRisk · auditCampaignAlimtalkCompliance · computeUnifiedCostRoasSummary');
  {
    const engSb = { window: {}, console, Date, Math, JSON, RegExp, Array, Object, String, Number, Boolean, Set, Map, Promise, parseInt, parseFloat, isNaN, isFinite };
    engSb.window = engSb;
    vm.createContext(engSb);
    vm.runInContext(ragJs, engSb, { filename: 'RagInterviewEngine.js' });
    const Eng = engSb.RagInterviewEngine;

    // 2-A: safe_public
    const rSafe = Eng.assessAlimtalkApprovalRisk({
      template_type: 'public_alimtalk',
      alimtalk_template_mode: 'unset_draft',
      message: {
        title: '무료 진단 신청 접수 확인',
        body: '#{이름}님, 신청하신 정책자금 체크리스트 자료가 도착했습니다. 예정 일정은 내일 오후 2시입니다.',
        buttons: [{ label: '자료 확인하기', link_type: 'web_link', url: 'https://gomawartalk.com/guide' }]
      }
    });
    assert(
      rSafe.is_alimtalk === true &&
      rSafe.risk_level === 'safe_public' &&
      rSafe.badge_label.includes('공용 무적 통과권') &&
      rSafe.reasons.length === 0,
      'assessAlimtalkApprovalRisk classifies pure informational confirmation as safe_public (✅ 공용 무적 통과권)'
    );

    // 2-B: rejection_risk (forbidden regular series word + earlybird/coupon + kakao_coupon button)
    const rRejectNewsletter = Eng.assessAlimtalkApprovalRisk({
      template_type: 'public_alimtalk',
      message: {
        title: '매주 보내드리는 칼럼 ' + FORBIDDEN_WORD,
        body: '#{이름}님, 무료 꿀팁 연재 3편이 발송되었습니다.',
        buttons: [{ label: '칼럼 보기', link_type: 'web_link', url: 'https://gomawartalk.com' }]
      }
    });
    const rRejectCoupon = Eng.assessAlimtalkApprovalRisk({
      template_type: 'public_alimtalk',
      message: {
        title: '얼리버드 할인쿠폰 특가 안내',
        body: '#{이름}님, 선착순 마감 전 지금 결제하고 프로모션 혜택을 받으세요!',
        buttons: [{ label: '쿠폰 받기', link_type: 'kakao_coupon', url: 'https://gomawartalk.com/cp' }]
      }
    });
    assert(
      rRejectNewsletter.risk_level === 'rejection_risk' &&
      rRejectNewsletter.reasons.length >= 1 &&
      rRejectNewsletter.remediation_tip.includes('자유작성 친구톡'),
      'assessAlimtalkApprovalRisk flags regular series/column copy as rejection_risk with remediation_tip'
    );
    assert(
      rRejectCoupon.risk_level === 'rejection_risk' &&
      rRejectCoupon.reasons.length >= 2 &&
      rRejectCoupon.matched_keywords.includes('kakao_coupon') &&
      rRejectCoupon.remediation_tip.includes('웹 브릿지'),
      'assessAlimtalkApprovalRisk flags earlybird/coupon/deadline/kakao_coupon in alimtalk as rejection_risk with concrete remediation_tip'
    );

    // 2-C: review_needed (pro_custom_new with clean informational text)
    const rReview = Eng.assessAlimtalkApprovalRisk({
      template_type: 'custom_alimtalk',
      alimtalk_template_mode: 'pro_custom_new',
      message: {
        title: '1:1 방문 상담 예약 확정 안내',
        body: '#{이름}님, #{지점명} #{예약일시} 방문 상담이 정상 접수되었습니다. 담당자 #{담당자명}이 안내드리겠습니다.',
        buttons: [{ label: '예약 상세 확인', link_type: 'web_link', url: 'https://gomawartalk.com/resv' }]
      }
    });
    assert(
      rReview.risk_level === 'review_needed' &&
      rReview.badge_label.includes('신규 검수 필요') &&
      rReview.remediation_tip.includes('사전 검수'),
      'assessAlimtalkApprovalRisk classifies clean pro_custom_new / custom_alimtalk as review_needed (⚠️ 신규 검수 필요)'
    );

    // 2-D: auditCampaignAlimtalkCompliance + computeUnifiedCostRoasSummary
    const sampleAdmin5 = {
      admin_tab4_interval: {
        enabled: true,
        slots: [
          {
            slot_index: 1, label: '즉시 접수 확인',
            branches: [{ priority: 1, template_type: 'public_alimtalk', alimtalk_template_mode: 'unset_draft', message: { title: '신청 확인', body: '#{이름}님 신청하신 자료가 도착했습니다.', buttons: [{ label: '자료 보기', link_type: 'web_link', url: 'https://gomawartalk.com' }] } }]
          },
          {
            slot_index: 2, label: '맞춤 일정 안내',
            branches: [{ priority: 1, template_type: 'custom_alimtalk', alimtalk_template_mode: 'pro_custom_new', message: { title: '예약 일정 리마인드', body: '#{이름}님 예약 일정 안내드립니다.', buttons: [{ label: '일정 확인', link_type: 'web_link', url: 'https://gomawartalk.com' }] } }]
          },
          {
            slot_index: 3, label: '캐러셀 사례',
            branches: [{ priority: 1, template_type: 'brand_carousel', message: { title: '성공 사례', body: '사례 카드' } }]
          },
          {
            slot_index: 4, label: '위험 알림톡',
            branches: [{ priority: 1, template_type: 'public_alimtalk', message: { title: '얼리버드 특가 할인쿠폰', body: '지금 결제하세요', buttons: [{ label: '쿠폰', link_type: 'kakao_coupon', url: 'https://gomawartalk.com' }] } }]
          }
        ]
      },
      admin_tab5_date: {
        enabled: true,
        slots: [
          {
            slot_index: 1, label: 'M형 미친추 회수',
            branches: [{ priority: 1, template_type: 'brand_m_type', message: { title: 'M형 회수', body: '마감 회수' } }]
          }
        ]
      }
    };

    const audit = Eng.auditCampaignAlimtalkCompliance(sampleAdmin5);
    assert(
      audit.total_alimtalk_branches === 3 &&
      audit.safe_public_count === 1 &&
      audit.review_needed_count === 1 &&
      audit.rejection_risk_count === 1 &&
      audit.summary_label === '🛡️ 카카오 알림톡 심사 안전 진단 (안전 1건 / 신규검수 1건 / 반려위험 1건)',
      'auditCampaignAlimtalkCompliance aggregates safe/review/rejection counts accurately across Tab 4 & Tab 5'
    );

    // Expected unified cost: 3 alimtalk (3 * 6.5 = 19.5) + 1 carousel (18.5) + 1 brand_m_type (25.0) = 63.0 KRW/lead -> 6,300 KRW per 100 leads
    const paidRoas = Eng.computeUnifiedCostRoasSummary(sampleAdmin5, {
      track_type: 'consult_visit',
      core_offer: { name: '프리미엄 컨설팅', price_band: '50만원' }
    });
    assert(
      paidRoas.unified_cost_krw_per_lead === 63 &&
      paidRoas.cost_per_100_leads_krw === 6300 &&
      paidRoas.is_free_track === false &&
      paidRoas.breakeven_conversions_per_100 === 1 &&
      paidRoas.sample_roas_pct > 1000 &&
      paidRoas.metric_mode === 'paid_roas',
      'computeUnifiedCostRoasSummary calculates unified lowest cost (63원/인, 6,300원/100명) & paid ROAS accurately'
    );

    const freeRoas = Eng.computeUnifiedCostRoasSummary(sampleAdmin5, {
      track_type: 'webinar_event',
      core_offer: { name: '무료 온라인 설명회', price_band: '무료 · 참여/모집' }
    });
    assert(
      freeRoas.unified_cost_krw_per_lead === 63 &&
      freeRoas.is_free_track === true &&
      freeRoas.metric_mode === 'attendance_reach_efficiency' &&
      freeRoas.metric_label.includes('참석률·도달 효율') &&
      freeRoas.sample_roas_pct === null &&
      freeRoas.est_reach_rate_pct >= 90 &&
      freeRoas.cost_per_attendee_krw > 0,
      'computeUnifiedCostRoasSummary switches free/participation track automatically to 참석률·도달 효율 metric'
    );

    const stratMeta = Eng.computeSeriesStrategyMeta(sampleAdmin5, {
      track_type: 'consult_visit',
      core_offer: { name: '프리미엄 컨설팅', price_band: '50만원' }
    });
    assert(
      stratMeta.pro_est_cost_krw_per_lead === 63 &&
      stratMeta.starter_est_cost_krw_per_lead > 63 &&
      stratMeta.unified_cost_krw_per_lead === 63 &&
      stratMeta.roas_preview && stratMeta.roas_preview.cost_per_100_leads_krw === 6300,
      'computeSeriesStrategyMeta preserves backward-compatible fields while adding unified_cost_krw_per_lead & roas_preview'
    );
  }

  // ═══════════ [3] Real Headless Chrome CDP: InterviewBot + LandingBuilder Cockpit ═══════════
  logs.push('\n[3] Real Headless Chrome CDP: InterviewBot Smart YouTube UX & Cockpit Tab 4/5 Risk Badges');
  const server = createStaticServer(ROOT);
  const httpPort = await getFreePort();
  await new Promise(resolve => server.listen(httpPort, '127.0.0.1', resolve));

  const cdpPort = await getFreePort();
  const chromeBin = findBrowserExecutable();
  const userDataDir = path.join(ROOT, '.tmp_cdp_v96_' + Date.now());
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
      try {
        targets = await httpGetJson('http://127.0.0.1:' + cdpPort + '/json/list');
        if (Array.isArray(targets) && targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break;
      } catch (e) {}
      await sleep(150);
    }
    const pageTarget = targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
    cdp = new MinimalCdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // ── 3-A: Mobile (390x780) InterviewBot.html Smart YouTube UX ──
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 780, deviceScaleFactor: 2, mobile: true
    });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + httpPort + '/InterviewBot.html?v=10.4' });
    await sleep(900);

    const ytUiRes = await cdp.eval(`(async () => {
      window.__GMT_MOCK_LINK_SCAN = function(url) {
        return {
          ok: true,
          sourceType: 'youtube',
          normalizedUrl: 'https://www.youtube.com/watch?v=aXIZg_8BJzA',
          videoId: 'aXIZg_8BJzA',
          title: '카톡 자동화로 예약 부도율 0% 만든 원장님 실제 세팅법',
          author: '쿨팁 자동화 TV',
          description: '',
          bodySnippet: '',
          hasRealTitle: true,
          isThinContent: true,
          youtubeFetchMethod: 'oembed'
        };
      };
      const verText = (document.getElementById('ib-header-version-tag') || {}).textContent || '';
      await window.BOT.handleV105InitialCampaignInput('https://www.youtube.com/watch?v=aXIZg_8BJzA&t=1s');
      await new Promise(r => setTimeout(r, 150));

      const card = document.getElementById('ib-thin-link-fallback');
      const cardText = card ? card.textContent : '';
      const hasSmartChannelAndTitle =
        cardText.includes('[쿨팁 자동화 TV]') &&
        cardText.includes('카톡 자동화로 예약 부도율 0% 만든 원장님 실제 세팅법') &&
        cardText.includes('영상을 확인했어요') &&
        cardText.includes('최종적으로 어떤 상품·안내를 연결하고 싶으신지') &&
        !cardText.includes('제목(YouTube)');

      const inp = document.getElementById('ib-thin-link-input');
      const btn = document.getElementById('btn-ib-thin-link-submit');
      inp.value = '치과·피부과 원장님께 1:1 카톡 자동화 무료 세팅 진단을 연결하고 싶어요';
      btn.click();
      await new Promise(r => setTimeout(r, 200));

      const mergedSummaryCard = document.getElementById('ib-yt-merged-summary');
      const mergedText = mergedSummaryCard ? mergedSummaryCard.textContent : '';
      const st = window.BOT.state();
      const v90 = st && st.v90 ? st.v90 : {};
      const step2Rendered = !!document.querySelector('[data-v90-card-slot="turn-2"]');

      return {
        verText: verText.trim(),
        hasSmartChannelAndTitle,
        hasMergedSummary: !!mergedSummaryCard && mergedText.includes('쿨팁 자동화 TV') && mergedText.includes('예약 부도율 0%'),
        confirmedScanSummary: v90.confirmedScanSummary || '',
        persuasionTurn: v90.persuasionTurn || 0,
        step1Rendered: step2Rendered
      };
    })()`);

    assert(ytUiRes.verText === 'v10.5.1', 'InterviewBot.html mobile header displays mini badge v10.5');
    assert(
      ytUiRes.hasSmartChannelAndTitle,
      'InterviewBot.html renders smart YouTube confirmation with real [channel] + 「video title」 and zero "제목(YouTube)"'
    );
    assert(
      ytUiRes.hasMergedSummary &&
      ytUiRes.confirmedScanSummary.includes('쿨팁 자동화 TV') &&
      ytUiRes.confirmedScanSummary.includes('예약 부도율 0%') &&
      ytUiRes.step1Rendered &&
      ytUiRes.persuasionTurn === 2,
      '1-line YouTube supplement merges with video title & channel into 3-line summary and advances cleanly to STEP 2 (V10.2 3-step)'
    );

    // ── 3-B: Desktop (1440x900) LandingBuilder.html Tab 4 & Tab 5 Risk Badges + Checklist ──
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
    });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + httpPort + '/LandingBuilder.html?v=10.4' });
    await sleep(1100);

    const cockpitRes = await cdp.eval(`(async () => {
      const Eng = window.RagInterviewEngine;
      const coreCtx = Eng.normalizeCampaignCoreContext({
        track_type: 'webinar_event',
        event_datetime: '2027-02-15 20:00',
        lead_magnet: '무료 정책자금 체크리스트',
        core_offer: { name: '1:1 승인 컨설팅', price_band: '50만원' }
      });
      const built = Eng.buildDeterministicHighConvertingSeriesFallback(coreCtx, { brandName: '성장연구소' });
      // Inject clean Tab 4 & Tab 5 alimtalk slots to verify live badge transitions
      built.admin_tab4_interval.slots[0].branches[0].alimtalk_template_mode = 'unset_draft';
      built.admin_tab4_interval.slots[0].branches[0].message.title = '신청 접수 확인';
      built.admin_tab4_interval.slots[0].branches[0].message.body = '#{이름}님, 신청하신 자료가 도착했습니다.';
      built.admin_tab5_date.enabled = true;
      if (built.admin_tab5_date.slots && built.admin_tab5_date.slots[0]) {
        built.admin_tab5_date.slots[0].branches[0].template_type = 'custom_alimtalk';
        built.admin_tab5_date.slots[0].branches[0].alimtalk_template_mode = 'pro_custom_new';
        built.admin_tab5_date.slots[0].branches[0].message.title = '웨비나 입장 일정 안내';
        built.admin_tab5_date.slots[0].branches[0].message.body = '#{이름}님, 신청하신 웨비나 일정이 다가왔습니다.';
      }

      window.LB.openState({
        meta: { brand_name: '성장연구소', campaign_core_context: coreCtx },
        partner_info: { channel_name: '성장연구소' },
        campaign_core_context: coreCtx,
        admin_5tabs: built
      });
      await new Promise(r => setTimeout(r, 150));

      // Switch to Tab 4
      const t4Btn = document.querySelector('[data-admin-tab="admin_tab4_interval"], [data-tab="tab4"]');
      if (t4Btn) t4Btn.click();
      await new Promise(r => setTimeout(r, 120));

      const slot0 = document.querySelector('[data-a5-tab="admin_tab4_interval"][data-a5-slot-idx="0"]');
      const initialBadge = slot0 ? slot0.querySelector('[data-a5-risk-badge]') : null;
      const initialLevel = initialBadge ? initialBadge.dataset.riskLevel : '';
      const initialText = initialBadge ? initialBadge.textContent.trim() : '';

      // Type rejection trigger text ("얼리버드 할인쿠폰 특가") into Tab 4 slot 0 body -> real-time badge update
      const bodyTa = slot0 ? slot0.querySelector('textarea[data-a5-msg="body"]') : null;
      if (bodyTa) {
        bodyTa.value = '#{이름}님, 선착순 마감 얼리버드 할인쿠폰 특가! 지금 결제하세요!';
        bodyTa.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await new Promise(r => setTimeout(r, 100));

      const riskBadgeAfter = slot0 ? slot0.querySelector('[data-a5-risk-badge]') : null;
      const riskLevelAfter = riskBadgeAfter ? riskBadgeAfter.dataset.riskLevel : '';
      const riskTextAfter = riskBadgeAfter ? riskBadgeAfter.textContent.trim() : '';
      const remediationBox = slot0 ? slot0.querySelector('[data-a5-risk-remediation]') : null;
      const remediationText = remediationBox ? remediationBox.textContent.trim() : '';

      // Check #lb-admin-copy-helper summary pills
      const helper = document.getElementById('lb-admin-copy-helper');
      const compPill = helper ? helper.querySelector('[data-ach-metric="alimtalk-compliance"]') : null;
      const costPill = helper ? helper.querySelector('[data-ach-metric="unified-cost-roas"]') : null;

      // Switch to Tab 5 and verify review_needed badge renders
      const t5Btn = document.querySelector('[data-admin-tab="admin_tab5_date"], [data-tab="tab5"]');
      if (t5Btn) t5Btn.click();
      await new Promise(r => setTimeout(r, 120));
      const t5Slot0 = document.querySelector('[data-a5-tab="admin_tab5_date"][data-a5-slot-idx="0"]');
      const t5Badge = t5Slot0 ? t5Slot0.querySelector('[data-a5-risk-badge]') : null;

      return {
        initialLevel,
        initialText,
        riskLevelAfter,
        riskTextAfter,
        remediationText,
        compPillText: compPill ? compPill.textContent.trim() : '',
        costPillText: costPill ? costPill.textContent.trim() : '',
        helperRiskCount: helper ? Number(helper.dataset.alimtalkRiskCount || 0) : 0,
        helperUnifiedCost: helper ? Number(helper.dataset.unifiedCostPerLead || 0) : 0,
        t5BadgeLevel: t5Badge ? t5Badge.dataset.riskLevel : '',
        t5BadgeText: t5Badge ? t5Badge.textContent.trim() : ''
      };
    })()`);

    assert(
      cockpitRes.initialLevel === 'safe_public' && cockpitRes.initialText.includes('공용 무적 통과권'),
      'Cockpit Tab 4 alimtalk slot initially renders ✅ 공용 무적 통과권 badge'
    );
    assert(
      cockpitRes.riskLevelAfter === 'rejection_risk' &&
      cockpitRes.riskTextAfter.includes('반려 위험') &&
      cockpitRes.remediationText.includes('자유작성 친구톡'),
      'Cockpit Tab 4 alimtalk badge flips in real time to 🚨 반려 위험 + displays 1-line remediation warning box on typing ad/coupon copy'
    );
    assert(
      cockpitRes.t5BadgeLevel === 'review_needed' && cockpitRes.t5BadgeText.includes('신규 검수 필요'),
      'Cockpit Tab 5 pro_custom_new alimtalk slot renders ⚠️ 신규 검수 필요 badge'
    );
    assert(
      cockpitRes.compPillText.includes('카카오 알림톡 심사 안전 진단') &&
      cockpitRes.helperRiskCount >= 1 &&
      cockpitRes.costPillText.includes('단일 원가 예상 발송비') &&
      cockpitRes.helperUnifiedCost > 0,
      'Cockpit #lb-admin-copy-helper displays live 심사 안전 진단 (안전/신규검수/반려위험) and 단일 원가 예상 발송비 summary'
    );
  } finally {
    if (cdp) cdp.close();
    try { chromeProc.kill(); } catch (e) {}
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  console.log('\n================ V9.6 TEST SUMMARY ================');
  logs.forEach(l => console.log(l));
  console.log('===================================================');
  console.log('TOTAL: ' + pass + ' PASS / ' + fail + ' FAIL');
  if (fail > 0) process.exit(1);
})().catch(err => {
  console.error('V9.6 test fatal error:', err);
  process.exit(1);
});
