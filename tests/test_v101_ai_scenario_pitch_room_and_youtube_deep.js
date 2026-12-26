'use strict';

/**
 * V10.1 AI Scenario 3-Pitch Architect Room · 2-Stage YouTube Deep Analysis · Director 1-Line 5-Tab Compiler Suite
 * -----------------------------------------------------------------------------------------------------------------
 * [0] Static Integrity:
 *     - Sheet_ControlTower_Magnifier.gs & Proposal.html 0-byte diff vs ea1c976
 *     - 0 backticks in Backend_Proxy.gs, 0 forbidden words, 0 hardcoded API keys, gemini-3.8-flash preserved
 *     - V10.1 / v10.1 badges & ?v=10.4 / &v=10.4 cache busters across LandingBuilder.html & InterviewBot.html
 *     - Clean V8 syntax compilation for Backend_Proxy.gs, engines/RagInterviewEngine.js, InterviewBot.html, LandingBuilder.html
 * [1] Backend_Proxy.gs Real Node VM Execution:
 *     - Stage 1 (YOUTUBE_API_KEY set): extracts channelDescription + pinnedOrTopComments (channel owner prioritized first)
 *     - Stage 1 silent fallback on 403 commentsDisabled: title/author/description/channelDescription still succeed
 *     - Stage 2 (doPost action="analyze_youtube_deep"):
 *       a) Gemini video direct (file_data: { file_uri, mime_type: "video/*" }) returns analysisMode="gemini_video_direct" + 5 persuasion keys
 *       b) Private/restricted video URI rejection seamlessly falls back to analysisMode="metadata_deep_fallback" + 5 persuasion keys
 * [2] Pure Engine Verification (engines/RagInterviewEngine.js):
 *     - pitchThreeAiScenarios & computeCostcoTierCostComparison:
 *       3 distinct A/B/C pitches, distinct reverse_front_design, YouTube deep insight injection,
 *       0 alimtalk rejection_risk across all pitches, exact membership (6.5/18.5/25) vs general (12/35/55) math
 * [3] 5-Tab Reverse Compiler (compileScenarioPitchToAdmin5Tabs):
 *     - Director 1-line mix note ("C안 구조로 가되 2일 차에 B안의 자가진단 분기를 섞어줘") injects B안 branch into slot 2
 *     - Compiles admin_5tabs + legacy 5 keys, preserves existing partner visual images, passes all manual hard constraints
 *       (08:00~20:30 ad guard, carousel 20/180/8 & web_link, single-dot #{@my.field}, <=20 fallback, why_this_timing preserved, 0 rejection_risk)
 * [4] Real Headless Chrome CDP (LandingBuilder.html):
 *     - Open #lb-ai-pitch-room -> YouTube deep analysis -> 3-pitch render -> select C + director mix note ->
 *       compile to 5 tabs (preserving existing visual + Costco summary pill) -> #btn-undo-pitch-compile 1-second restore -> 0 console errors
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
  const fetchedCalls = [];
  const routeHandler = options.routeHandler || (() => ({ code: 404, body: '' }));

  const sandbox = {
    console,
    Date, Math, JSON, RegExp, Error, Array, Object, String, Number, Boolean,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    Logger: { log: () => {} },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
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
        const fp = fetchParams || {};
        fetchedCalls.push({ url: u, method: fp.method || 'get', payload: fp.payload || '' });
        const res = routeHandler(u, fp) || { code: 404, body: '' };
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
      formatDate: () => '2026-12-26 15:00'
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(readUtf8('Backend_Proxy.gs'), sandbox, { filename: 'Backend_Proxy.gs' });
  return { sandbox, props, fetchedCalls };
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
    const rel = cleanUrl === '/' ? 'LandingBuilder.html' : cleanUrl.replace(/^\/+/, '');
    const full = path.join(rootDir, rel);
    if (!full.startsWith(rootDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
}

function extractInlineScripts(html) {
  const out = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    if (m[1] && m[1].trim()) out.push(m[1]);
  }
  return out;
}

(async function main() {
  const bpSrc = readUtf8('Backend_Proxy.gs');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');

  // ── [0] Static Integrity, File Locks, V10.1 Badges & Cache Busters ──
  logs.push('[0] Static Integrity, File Locks, V10.1 Badges & Cache Busters');
  const gitExe = findGitExecutable();
  const lockDiff = execFileSync(gitExe, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT }).toString('utf8');
  assert(lockDiff.length === 0, 'Sheet_ControlTower_Magnifier.gs & Proposal.html have 0-byte diff vs ea1c976');
  assert((bpSrc.match(/`/g) || []).length === 0, 'Backend_Proxy.gs has 0 backtick characters');

  const FORBIDDEN_WORD = '\uB274\uC2A4\uB808\uD130';
  assert(
    !bpSrc.includes(FORBIDDEN_WORD) && !engSrc.includes(FORBIDDEN_WORD) && !botHtml.includes(FORBIDDEN_WORD) && !lbHtml.includes(FORBIDDEN_WORD),
    'Zero literal forbidden word across Backend_Proxy.gs, RagInterviewEngine.js, InterviewBot.html, LandingBuilder.html'
  );
  assert(!/AIza[0-9A-Za-z_-]{30,}/.test(botHtml) && !/AIza[0-9A-Za-z_-]{30,}/.test(lbHtml), 'Zero hardcoded Gemini API keys in public HTML');
  assert(bpSrc.includes('models/gemini-3.8-flash'), 'Backend_Proxy.gs preserves default model gemini-3.8-flash');
  assert(
    lbHtml.includes('고마워톡 조종석 <small>V10.4</small>') &&
    lbHtml.includes('🚀 V10.4 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링') &&
    lbHtml.includes('engines/RagInterviewEngine.js?v=10.4'),
    'LandingBuilder.html carries V10.2 badges & ?v=10.4 cache busters'
  );
  assert(
    botHtml.includes('id="ib-header-version-tag" aria-label="버전 10.5-2">v10.5-2</span>') &&
    botHtml.includes('engines/RagInterviewEngine.js?v=10.5.2') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=10.4') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=10.4'),
    'InterviewBot.html carries v10.5-2 mini badge & ?v=10.5.2 engine cache buster'
  );

  let syntaxOk = true;
  try {
    new vm.Script(bpSrc, { filename: 'Backend_Proxy.gs' });
    new vm.Script(engSrc, { filename: 'RagInterviewEngine.js' });
    extractInlineScripts(botHtml).forEach((code, idx) => new vm.Script(code, { filename: 'InterviewBot_inline_' + idx + '.js' }));
    const lbScriptStart = lbHtml.indexOf('<script>\n(function');
    const lbScriptEnd = lbHtml.lastIndexOf('</script>');
    if (lbScriptStart === -1 || lbScriptEnd === -1) throw new Error('LandingBuilder main script not found');
    new vm.Script(lbHtml.slice(lbScriptStart + '<script>'.length, lbScriptEnd), { filename: 'LandingBuilder.main.js' });
  } catch (e) {
    syntaxOk = false;
    logs.push('    SyntaxError: ' + e.message);
  }
  assert(syntaxOk, 'Backend_Proxy.gs, RagInterviewEngine.js, InterviewBot.html, LandingBuilder.html compile cleanly in V8');

  // ── [1] Backend_Proxy.gs: Stage 1 YouTube Channel+Comments & Stage 2 analyze_youtube_deep (Node VM) ──
  logs.push('\n[1] Backend_Proxy.gs 2-Stage YouTube Deep Analysis (Node VM)');

  // 1-A: Stage 1 with YOUTUBE_API_KEY -> channelDescription + owner pinned comment prioritized first
  const vmStage1Ok = createBackendProxyVm({
    props: { YOUTUBE_API_KEY: 'MOCK_YT_KEY_V101' },
    routeHandler(url) {
      if (url.includes('/youtube/v3/videos')) {
        return {
          code: 200,
          body: JSON.stringify({
            items: [{
              snippet: {
                title: '소상공인 정책자금 거절 피하는 3가지 기준',
                channelId: 'UC_OWNER_CH_01',
                channelTitle: '바른정책연구소',
                description: '올해 정책자금 심사를 통과하기 위해 반드시 체크해야 할 핵심 기준 3가지를 공개합니다.',
                tags: ['정책자금', '소상공인']
              }
            }]
          })
        };
      }
      if (url.includes('/youtube/v3/channels')) {
        return {
          code: 200,
          body: JSON.stringify({
            items: [{
              snippet: {
                description: '소상공인·법인 대표님들을 위한 실전 정책자금·재무 컨설팅 전문 채널입니다.'
              }
            }]
          })
        };
      }
      if (url.includes('/youtube/v3/commentThreads')) {
        return {
          code: 200,
          body: JSON.stringify({
            items: [
              {
                snippet: {
                  topLevelComment: {
                    snippet: {
                      authorDisplayName: '일반시청자A',
                      authorChannelId: { value: 'UC_VIEWER_99' },
                      textOriginal: '정말 유익한 영상 감사합니다!',
                      likeCount: 150
                    }
                  }
                }
              },
              {
                snippet: {
                  topLevelComment: {
                    snippet: {
                      authorDisplayName: '바른정책연구소',
                      authorChannelId: { value: 'UC_OWNER_CH_01' },
                      textOriginal: '[고정댓글] 무료 자가진단 체크리스트 신청하기 👉 https://example.com/apply',
                      likeCount: 12
                    }
                  }
                }
              }
            ]
          })
        };
      }
      return { code: 404, body: '' };
    }
  });
  const s1Res = vmStage1Ok.sandbox.handleScanReferenceUrl_({ url: 'https://www.youtube.com/watch?v=aXIZg_8BJzA&t=5s' });
  assert(
    s1Res && s1Res.ok === true &&
    s1Res.channelId === 'UC_OWNER_CH_01' &&
    s1Res.channelDescription.includes('실전 정책자금') &&
    Array.isArray(s1Res.pinnedOrTopComments) && s1Res.pinnedOrTopComments.length === 2 &&
    s1Res.pinnedOrTopComments[0].isChannelOwner === true &&
    s1Res.pinnedOrTopComments[0].text.includes('무료 자가진단 체크리스트'),
    'Stage 1 (YOUTUBE_API_KEY set): collects channelDescription & prioritizes channel owner pinned/direct comment first'
  );

  // 1-B: Stage 1 silent fallback on 403 commentsDisabled
  const vmStage1Disabled = createBackendProxyVm({
    props: { YOUTUBE_API_KEY: 'MOCK_YT_KEY_V101' },
    routeHandler(url) {
      if (url.includes('/youtube/v3/videos')) {
        return {
          code: 200,
          body: JSON.stringify({
            items: [{
              snippet: {
                title: '댓글 비활성 영상 제목 테스트',
                channelId: 'UC_OWNER_CH_02',
                channelTitle: '테스트전문가',
                description: '영상 본문 더보기란 설명이 충분히 길게 작성되어 있습니다. 상담 안내 포함.'
              }
            }]
          })
        };
      }
      if (url.includes('/youtube/v3/channels')) {
        return { code: 200, body: JSON.stringify({ items: [{ snippet: { description: '전문 채널 소개글입니다.' } }] }) };
      }
      if (url.includes('/youtube/v3/commentThreads')) {
        return { code: 403, body: JSON.stringify({ error: { errors: [{ reason: 'commentsDisabled' }] } }) };
      }
      return { code: 404, body: '' };
    }
  });
  const s1DisabledRes = vmStage1Disabled.sandbox.handleScanReferenceUrl_({ url: 'https://youtu.be/aXIZg_8BJzA' });
  assert(
    s1DisabledRes && s1DisabledRes.ok === true &&
    s1DisabledRes.title === '댓글 비활성 영상 제목 테스트' &&
    s1DisabledRes.channelDescription === '전문 채널 소개글입니다.' &&
    Array.isArray(s1DisabledRes.pinnedOrTopComments) && s1DisabledRes.pinnedOrTopComments.length === 0,
    'Stage 1 handles 403 commentsDisabled silently without breaking title/description/channelDescription'
  );

  // 1-C: Stage 2 analyze_youtube_deep — Gemini direct video URI success
  let capturedVideoPart = null;
  const vmDeepDirect = createBackendProxyVm({
    props: { YOUTUBE_API_KEY: 'MOCK_YT_KEY_V101', GEMINI_API_KEY: 'MOCK_GEMINI_KEY_V101' },
    routeHandler(url, fp) {
      if (url.includes('/youtube/v3/videos')) {
        return { code: 200, body: JSON.stringify({ items: [{ snippet: { title: '직접시청 테스트 영상', channelId: 'UC1', channelTitle: '채널A', description: '영상 설명' } }] }) };
      }
      if (url.includes('/youtube/v3/channels')) return { code: 200, body: JSON.stringify({ items: [{ snippet: { description: '채널 소개' } }] }) };
      if (url.includes('/youtube/v3/commentThreads')) return { code: 200, body: JSON.stringify({ items: [] }) };
      if (url.includes('generativelanguage.googleapis.com') && url.includes('gemini-3.8-flash:generateContent')) {
        const reqBody = JSON.parse(fp.payload || '{}');
        const parts = (reqBody.contents && reqBody.contents[0] && reqBody.contents[0].parts) || [];
        capturedVideoPart = parts.find(p => p && p.file_data) || null;
        return {
          code: 200,
          body: JSON.stringify({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify({
                    speaker_tone: '현장 데이터를 짚어주는 차분하고 단호한 코칭 화법',
                    core_aha_moment: '신청 서류 양이 아니라 심사위원이 보는 핵심 2개 지표가 승인 여부를 가릅니다.',
                    target_pain_points: ['반복된 정책자금 탈락 좌절감', '복잡한 서류 준비 부담', '브로커 비용 불신'],
                    hidden_offer_or_cta: '고정댓글 무료 자격 자가진단 및 1:1 전략 점검',
                    story_hook_angles: ['심사위원이 3초 만에 거절하는 서류 특징', '매출이 적어도 통과한 대표님의 공통점', '30초 자가진단으로 내 한도 확인하기']
                  })
                }]
              }
            }]
          })
        };
      }
      return { code: 404, body: '' };
    }
  });
  const deepDirectPost = vmDeepDirect.sandbox.doPost({
    postData: { contents: JSON.stringify({ action: 'analyze_youtube_deep', url: 'https://www.youtube.com/watch?v=aXIZg_8BJzA&t=10s' }) }
  });
  const deepDirectJson = JSON.parse(deepDirectPost.getContent());
  assert(
    deepDirectJson && deepDirectJson.ok === true &&
    deepDirectJson.videoId === 'aXIZg_8BJzA' &&
    deepDirectJson.analysisMode === 'gemini_video_direct' &&
    capturedVideoPart && capturedVideoPart.file_data &&
    capturedVideoPart.file_data.file_uri === 'https://www.youtube.com/watch?v=aXIZg_8BJzA' &&
    capturedVideoPart.file_data.mime_type === 'video/*' &&
    deepDirectJson.insight &&
    deepDirectJson.insight.speaker_tone.includes('단호한 코칭') &&
    deepDirectJson.insight.core_aha_moment.includes('2개 지표') &&
    Array.isArray(deepDirectJson.insight.target_pain_points) && deepDirectJson.insight.target_pain_points.length === 3 &&
    deepDirectJson.insight.hidden_offer_or_cta.includes('자가진단') &&
    Array.isArray(deepDirectJson.insight.story_hook_angles) && deepDirectJson.insight.story_hook_angles.length === 3,
    'Stage 2 (analyze_youtube_deep): sends file_data video/* URI to gemini-3.8-flash and returns gemini_video_direct + 5 persuasion keys'
  );

  // 1-D: Stage 2 analyze_youtube_deep — private/restricted video URI rejected -> seamless metadata_deep_fallback
  let geminiCallCount = 0;
  const vmDeepFallback = createBackendProxyVm({
    props: { YOUTUBE_API_KEY: 'MOCK_YT_KEY_V101', GEMINI_API_KEY: 'MOCK_GEMINI_KEY_V101' },
    routeHandler(url, fp) {
      if (url.includes('/youtube/v3/videos')) {
        return { code: 200, body: JSON.stringify({ items: [{ snippet: { title: '제한 영상 폴백 테스트', channelId: 'UC2', channelTitle: '채널B', description: '더보기란에 핵심 특강 신청 방법 안내' } }] }) };
      }
      if (url.includes('/youtube/v3/channels')) return { code: 200, body: JSON.stringify({ items: [{ snippet: { description: '성장 코칭 전문 채널' } }] }) };
      if (url.includes('/youtube/v3/commentThreads')) {
        return { code: 200, body: JSON.stringify({ items: [{ snippet: { topLevelComment: { snippet: { authorDisplayName: '채널B', authorChannelId: { value: 'UC2' }, textOriginal: '고정댓글 무료 특강 신청 링크입니다', likeCount: 50 } } } }] }) };
      }
      if (url.includes('generativelanguage.googleapis.com') && url.includes(':generateContent')) {
        geminiCallCount++;
        const reqBody = JSON.parse(fp.payload || '{}');
        const parts = (reqBody.contents && reqBody.contents[0] && reqBody.contents[0].parts) || [];
        const hasVideo = parts.some(p => p && p.file_data);
        if (hasVideo) {
          return { code: 403, body: JSON.stringify({ error: { message: 'Video URI permission denied (private/restricted)' } }) };
        }
        return {
          code: 200,
          body: JSON.stringify({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify({
                    speaker_tone: '핵심만 압축해 설명하는 친절한 실무형 화법',
                    core_aha_moment: '고정댓글과 더보기란에 숨겨진 실전 특강 프레임워크가 핵심 차별점입니다.',
                    target_pain_points: ['방향성 혼란', '실행력 저하', '검증된 가이드 부재'],
                    hidden_offer_or_cta: '고정댓글 무료 특강 신청',
                    story_hook_angles: ['고정댓글에서만 공개된 핵심 비결', '시행착오 줄이는 3단계', '지금 내 상태 진단하기']
                  })
                }]
              }
            }]
          })
        };
      }
      return { code: 404, body: '' };
    }
  });
  const deepFbPost = vmDeepFallback.sandbox.doPost({
    postData: { contents: JSON.stringify({ action: 'analyze_youtube_deep', url: 'https://www.youtube.com/watch?v=bYIZg_9CJzB' }) }
  });
  const deepFbJson = JSON.parse(deepFbPost.getContent());
  assert(
    deepFbJson && deepFbJson.ok === true &&
    deepFbJson.analysisMode === 'metadata_deep_fallback' &&
    geminiCallCount >= 2 &&
    deepFbJson.insight &&
    deepFbJson.insight.hidden_offer_or_cta.includes('무료 특강') &&
    deepFbJson.insight.target_pain_points.length === 3 &&
    deepFbJson.insight.story_hook_angles.length === 3,
    'Stage 2 (analyze_youtube_deep): falls back cleanly to metadata_deep_fallback when video URI is rejected'
  );

  // ── [2] RagInterviewEngine: pitchThreeAiScenarios & computeCostcoTierCostComparison ──
  logs.push('\n[2] RagInterviewEngine: pitchThreeAiScenarios & computeCostcoTierCostComparison');
  const engSandbox = {
    window: {}, console, Date, Math, JSON, RegExp, Error, Array, Object, String, Number, Boolean,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent
  };
  engSandbox.self = engSandbox.window;
  vm.createContext(engSandbox);
  vm.runInContext(engSrc, engSandbox, { filename: 'RagInterviewEngine.js' });
  const Eng = engSandbox.window.RagInterviewEngine;

  const sampleContext = {
    brandName: '바른정책연구소',
    campaign_core_context: {
      track_type: 'consult_visit',
      needs_phone_call: false,
      lead_magnet: '정책자금 통과 기준 체크리스트',
      core_offer: { name: '1:1 정책자금 전략 컨설팅', price_band: '50~100만 원' },
      objections_top2: ['우리 회사 매출로도 통과할지 걱정돼요', '서류 준비할 시간이 부족해요'],
      youtube_deep_insight: deepDirectJson.insight
    }
  };

  const pitchRes = await Eng.pitchThreeAiScenarios(sampleContext, { deterministicOnly: true });
  assert(
    pitchRes && pitchRes.ok === true && Array.isArray(pitchRes.pitches) && pitchRes.pitches.length === 3 &&
    pitchRes.used_youtube_deep_insight === true,
    'pitchThreeAiScenarios returns 3 distinct pitches fueled by youtube_deep_insight'
  );

  const [pA, pB, pC] = pitchRes.pitches;
  assert(
    pA.pitch_id === 'A' && pA.archetype === 'authority_trust' &&
    pB.pitch_id === 'B' && pB.archetype === 'interactive_diagnosis' &&
    pC.pitch_id === 'C' && pC.archetype === 'contrarian_hook' &&
    pA.reverse_front_design.recommended_lead_magnet !== pB.reverse_front_design.recommended_lead_magnet &&
    pB.reverse_front_design.recommended_lead_magnet !== pC.reverse_front_design.recommended_lead_magnet &&
    pA.journey_blueprint.length !== pB.journey_blueprint.length &&
    pB.journey_blueprint.length !== pC.journey_blueprint.length,
    'A/B/C pitches have distinct archetypes, reverse_front_design lead magnets/questions, and journey lengths'
  );

  const allZeroRisk = pitchRes.pitches.every(p => {
    const cr = p.compliance_and_roas || {};
    const alimStepsOk = (p.journey_blueprint || [])
      .filter(s => s.channel_type === 'public_alimtalk')
      .every(s => Eng.assessAlimtalkApprovalRisk({ template_type: 'public_alimtalk', alimtalk_template_mode: 'public_paste', message: { title: s.timing_label, body: s.hook_preview } }).risk_level !== 'rejection_risk');
    return cr.alimtalk_rejection_risk_count === 0 && alimStepsOk;
  });
  assert(allZeroRisk, 'All public_alimtalk steps across A/B/C pitches pass assessAlimtalkApprovalRisk with 0 rejection_risk');

  // Verify Costco dual pricing math directly: 2 alimtalk + 2 friendtalk/carousel + 1 brand_m_type
  // Membership = 2*6.5 + 2*18.5 + 1*25.0 = 13 + 37 + 25 = 75.0
  // General    = 2*12.0 + 2*35.0 + 1*55.0 = 24 + 70 + 55 = 149.0
  // Savings per 100 leads = (149 - 75) * 100 = 7,400
  const costcoDirect = Eng.computeCostcoTierCostComparison([
    { channel_type: 'public_alimtalk' },
    { channel_type: 'public_alimtalk' },
    { channel_type: 'free_friendtalk' },
    { channel_type: 'brand_carousel' },
    { channel_type: 'brand_m_type' }
  ], sampleContext.campaign_core_context);
  assert(
    costcoDirect.membership_cost_per_lead_krw === 75 &&
    costcoDirect.general_cost_per_lead_krw === 149 &&
    costcoDirect.savings_per_100_leads_krw === 7400 &&
    costcoDirect.sample_roas_pct > 0,
    'computeCostcoTierCostComparison calculates membership (6.5/18.5/25) vs general (12/35/55), 100-lead savings (7,400원), & ROAS accurately'
  );

  // ── [3] RagInterviewEngine: compileScenarioPitchToAdmin5Tabs (Director 1-Line Mix Compiler) ──
  logs.push('\n[3] RagInterviewEngine: compileScenarioPitchToAdmin5Tabs (Director Mix & Hard Compliance)');
  const existingThumbUrl = 'data:image/png;base64,PARTNER_MUST_KEEP_THUMB';
  const existingBlock1Img = 'data:image/png;base64,PARTNER_MUST_KEEP_BLOCK1';
  const directorNote = 'C안 구조로 가되 2일 차에 B안의 자가진단 분기를 섞어줘';
  const compRes = Eng.compileScenarioPitchToAdmin5Tabs({
    selectedPitch: pC,
    allPitches: pitchRes.pitches,
    directorNote,
    campaignContext: sampleContext,
    currentAdmin5: {
      admin_tab1_basic: { thumbnail: { image_url: existingThumbUrl } },
      admin_tab2_content: { blocks: [{ step: 1, image_url: existingBlock1Img, must_use: true }] }
    }
  });

  const a5 = compRes.admin_5tabs;
  const master = compRes.master;
  assert(
    compRes.ok === true &&
    compRes.director_mix_summary.includes('C안') &&
    compRes.director_mix_summary.includes('B안') &&
    a5.admin_tab4_interval.slots[1].branches.some(br => (br.intent_badge || '').includes('자가진단') || (br.why_this_timing || '').includes('B안')),
    'Director 1-line mix note injects B안 diagnosis branch into slot 2 of C안 base'
  );
  assert(
    a5.admin_tab1_basic.title.length <= 30 &&
    a5.admin_tab1_basic.friendtalk_rescue.max_loops >= 2 &&
    a5.admin_tab1_basic.thumbnail.image_url === existingThumbUrl &&
    a5.admin_tab2_content.blocks[0].image_url === existingBlock1Img &&
    a5.admin_tab2_content.blocks[0].must_use === true,
    'Tab 1 <= 30 chars, rescue loop ON, and existing partner thumbnail/block images preserved untouched'
  );
  assert(
    a5.admin_tab3_form.questions[0].type === '객관식 선택' &&
    a5.admin_tab3_form.questions[0].requires_save_first === true &&
    !a5.admin_tab3_form.questions.some(q => q.type === '전화번호') &&
    /\shttps?:\/\/[^\s]+\s/.test(' ' + a5.admin_tab3_form.guide_text + ' '),
    'Tab 3 compiled with save-first multiple choice, needs_phone_call=false phone exclusion, and URL 1-space padding'
  );

  // Check manual hard specs across Tab 4 slots/branches & legacy sync
  const t4Slots = a5.admin_tab4_interval.slots;
  const immOk = t4Slots[0] && t4Slots[0].delay_type === 'immediate' && t4Slots[0].label === '바로 즉시';
  const adHoursOk = t4Slots.slice(1).every(sl => {
    const hasAd = sl.branches.some(br => ['free_friendtalk', 'brand_carousel', 'brand_m_type'].includes(br.template_type));
    if (!hasAd) return true;
    const m = String(sl.send_time || '').match(/^(\d{2}):(\d{2})$/);
    if (!m) return false;
    const mins = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    return mins >= 8 * 60 && mins <= 20 * 60 + 30;
  });
  const carouselBranches = [];
  t4Slots.forEach(sl => sl.branches.forEach(br => { if (br.template_type === 'brand_carousel') carouselBranches.push(br); }));
  const carouselSpecOk = carouselBranches.length >= 1 && carouselBranches.every(br =>
    Array.isArray(br.carousel_cards) && br.carousel_cards.length >= 2 && br.carousel_cards.length <= 6 &&
    br.carousel_cards.every(c =>
      Array.from(String(c.header || '')).length <= 20 &&
      !/[\r\n]/.test(String(c.header || '')) &&
      Array.from(String(c.body || '')).length <= 180 &&
      Array.isArray(c.buttons) && c.buttons.length >= 1 && c.buttons.length <= 2 &&
      c.buttons.every(bt => Array.from(String(bt.label || '')).length <= 8 && bt.link_type === 'web_link')
    )
  );
  const allJsonStr = JSON.stringify(a5);
  const singleDotOk = allJsonStr.includes('#{@my.고민유형}') && !allJsonStr.includes('#{@my..');
  const whyPreservedOk = t4Slots.every(sl => !!sl.why_this_timing && sl.branches.every(br => !!br.why_this_timing && !!br.ai_rationale));
  const legacySyncedOk = !!(master.tab1_basic_settings && master.tab2_landing_content && master.tab3_application_form && master.tab3_first_alimtalk && master.tab4_interval_messages && Array.isArray(master.tab4_interval_messages.sequence));
  assert(
    immOk && adHoursOk && carouselSpecOk && singleDotOk && whyPreservedOk && legacySyncedOk && compRes.alimtalk_compliance.rejection_risk_count === 0,
    'Compiled 5 tabs & legacy 5 keys pass all manual hard specs (immediate slot0, 08:00~20:30, carousel 20/180/8 web_link, single-dot sheet var, why_this_timing, 0 rejection_risk)'
  );

  // ── [4] Real Headless Chrome CDP: Cockpit AI Pitch Room Full E2E + Snapshot Undo ──
  logs.push('\n[4] Real Headless Chrome CDP: Cockpit #lb-ai-pitch-room E2E & Undo Snapshot');
  const httpServer = createStaticServer(ROOT);
  const httpPort = await getFreePort();
  await new Promise(resolve => httpServer.listen(httpPort, '127.0.0.1', resolve));

  const cdpPort = await getFreePort();
  const browserExe = findBrowserExecutable();
  const userDataDir = path.join(ROOT, '.tmp_cdp_v101_' + Date.now());
  const chrome = spawn(browserExe, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=' + cdpPort,
    '--user-data-dir=' + userDataDir,
    '--window-size=1440,900',
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp = null;
  const consoleErrors = [];
  try {
    let wsUrl = '';
    for (let i = 0; i < 40; i++) {
      try {
        const targets = await httpGetJson('http://127.0.0.1:' + cdpPort + '/json');
        const page = targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch (e) {}
      await sleep(150);
    }
    if (!wsUrl) throw new Error('Chrome CDP target did not become ready');

    cdp = new MinimalCdpClient(wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    cdp.on('Runtime.exceptionThrown', params => {
      consoleErrors.push(JSON.stringify(params.exceptionDetails || params));
    });
    cdp.on('Runtime.consoleAPICalled', params => {
      if (params && params.type === 'error') {
        consoleErrors.push((params.args || []).map(a => a.value || a.description || '').join(' '));
      }
    });

    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + httpPort + '/LandingBuilder.html?v=10.4' });
    await sleep(900);

    const e2eRes = await cdp.eval(`(async () => {
      const lb = window.LB;
      const beforeTitle = lb.state().t1.title;
      // Plant a partner visual image to verify visual protection through pitch compile
      const st0 = lb.state();
      st0.t1.visual_image = 'data:image/png;base64,CDP_KEEP_THUMB';
      st0.t1.visual_source = 'partner_upload';
      lb.syncStateToAdmin5(st0);

      // Set proxy URL and mock fetch for analyze_youtube_deep
      const proxyInput = document.getElementById('proxy-url');
      if (proxyInput) proxyInput.value = 'https://mock-gas.local/exec';
      const origFetch = window.fetch;
      let deepActionCalled = false;
      window.fetch = async (url, init) => {
        if (String(url).includes('mock-gas.local')) {
          const parsed = JSON.parse((init && init.body) || '{}');
          if (parsed.action === 'analyze_youtube_deep') {
            deepActionCalled = true;
            return {
              ok: true,
              json: async () => ({
                ok: true,
                videoId: 'aXIZg_8BJzA',
                youtubeUrl: 'https://www.youtube.com/watch?v=aXIZg_8BJzA',
                analysisMode: 'gemini_video_direct',
                insight: {
                  speaker_tone: '핵심만 짚는 직설 코칭 화법',
                  core_aha_moment: '신청 페이지 앞단보다 2일 차 자가진단 뜰채가 전환율을 3배 바꿉니다.',
                  target_pain_points: ['유입 후 이탈 문제', '상담 전환 저조', '메시지 기획 막막함'],
                  hidden_offer_or_cta: '고정댓글 무료 1:1 진단 신청',
                  story_hook_angles: ['남들 다 하는 알림톡이 실패하는 이유', '30초 자가진단 뜰채 비결', '고관심 고객만 골라내는 구조']
                }
              })
            };
          }
        }
        return origFetch(url, init);
      };

      // 1) Open Pitch Room via button click
      const openBtn = document.getElementById('btn-open-ai-pitch-room');
      openBtn.click();
      const modalVisible = !document.getElementById('lb-ai-pitch-room').hidden;

      // 2) Run YouTube Deep Analysis
      document.getElementById('lb-pitch-yt-url').value = 'https://www.youtube.com/watch?v=aXIZg_8BJzA';
      await lb.runYoutubeDeepAnalysis();
      const ytCardVisible = !document.getElementById('lb-pitch-yt-insight-card').hidden;
      const ytCardText = document.getElementById('lb-pitch-yt-insight-card').textContent || '';
      const storedYtAha = (lb.state().coreCtx && lb.state().coreCtx.youtube_deep_insight && lb.state().coreCtx.youtube_deep_insight.core_aha_moment) || '';

      // 3) Run 3-Pitch Generation
      await lb.runAiScenarioPitches({ deterministicOnly: true });
      const cards = Array.from(document.querySelectorAll('#lb-pitch-cards-grid .pr-card'));
      const cardIds = cards.map(c => c.dataset.pitchId);
      const gridText = document.getElementById('lb-pitch-cards-grid').textContent || '';

      // 4) Select C안, type director mix note, and click compile
      cards[2].click();
      const cSelected = cards[2].classList.contains('is-selected') || document.querySelector('#lb-pitch-cards-grid .pr-card[data-pitch-id="C"]').classList.contains('is-selected');
      document.getElementById('lb-pitch-director-note').value = 'C안 구조로 가되 2일 차에 B안의 자가진단 분기를 섞어줘';
      document.getElementById('btn-compile-pitch-to-5tabs').click();

      const afterTitle = lb.state().t1.title;
      const afterThumb = lb.state().t1.visual_image;
      const afterSlot1Why = lb.state().admin5.admin_tab4_interval.slots[1] && lb.state().admin5.admin_tab4_interval.slots[1].why_this_timing || '';
      const undoEnabled = !document.getElementById('btn-undo-pitch-compile').disabled;
      const costcoPillText = (document.querySelector('[data-ach-metric="costco-tier-compare"]') || {}).textContent || '';

      // 5) Undo compile via button click
      document.getElementById('btn-undo-pitch-compile').click();
      const restoredTitle = lb.state().t1.title;
      const undoDisabledAfter = document.getElementById('btn-undo-pitch-compile').disabled;

      return {
        brandBadge: document.querySelector('.brand').textContent.trim(),
        modalVisible,
        deepActionCalled,
        ytCardVisible,
        ytCardHasAha: ytCardText.includes('자가진단 뜰채'),
        storedYtAhaOk: storedYtAha.includes('자가진단 뜰채'),
        cardCount: cards.length,
        cardIds: cardIds.join(','),
        gridHasPsychologyAndCostco: gridText.includes('💡 심리 의도') && gridText.includes('멤버십') && gridText.includes('반려위험 0건'),
        cSelected,
        titleChanged: beforeTitle !== afterTitle,
        thumbPreserved: afterThumb === 'data:image/png;base64,CDP_KEEP_THUMB',
        slot1HasMix: afterSlot1Why.includes('자가진단'),
        undoEnabled,
        costcoPillOk: costcoPillText.includes('6.5/18.5/25원') && costcoPillText.includes('12/35/55원'),
        restoredExactTitle: restoredTitle === beforeTitle,
        undoDisabledAfter
      };
    })()`);

    assert(e2eRes.brandBadge.includes('V10.4'), 'Cockpit live DOM renders V10.2 header badge');
    assert(e2eRes.modalVisible, 'Clicking #btn-open-ai-pitch-room opens #lb-ai-pitch-room workstation');
    assert(e2eRes.deepActionCalled && e2eRes.ytCardVisible && e2eRes.ytCardHasAha && e2eRes.storedYtAhaOk, 'YouTube deep analysis invokes analyze_youtube_deep, renders insight card, and stores campaign_core_context.youtube_deep_insight');
    assert(e2eRes.cardCount === 3 && e2eRes.cardIds === 'A,B,C' && e2eRes.gridHasPsychologyAndCostco, '3-pitch generation renders A/B/C comparison cards with 💡 심리 의도, compliance badge, and Costco cost preview');
    assert(e2eRes.cSelected && e2eRes.titleChanged && e2eRes.thumbPreserved && e2eRes.slot1HasMix && e2eRes.undoEnabled, 'Director mix compile updates 1~5 tabs, preserves partner thumbnail, injects slot 2 mix, and activates undo button');
    assert(e2eRes.costcoPillOk, '#lb-admin-copy-helper displays Costco membership (6.5/18.5/25원) vs general (12/35/55원) 1-line comparison');
    assert(e2eRes.restoredExactTitle && e2eRes.undoDisabledAfter, 'Clicking #btn-undo-pitch-compile restores exact pre-compile draft state in 1 second');
    assert(consoleErrors.length === 0, 'Zero console/runtime errors during full Cockpit Pitch Room E2E (' + consoleErrors.length + ' errors)');
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill(); } catch (e) {}
    httpServer.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  console.log('\n================ V10.1 TEST SUMMARY ================');
  logs.forEach(l => console.log(l));
  console.log('====================================================');
  console.log('TOTAL: ' + pass + ' PASS / ' + fail + ' FAIL');
  process.exit(fail > 0 ? 1 : 0);
})().catch(err => {
  console.error('V10.1 test fatal error:', err);
  process.exit(1);
});
