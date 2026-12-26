'use strict';

/**
 * V10.4 Minimal Step 1/2 UX · Free Benefit Swipe Card Deck · Plan A Strategic Blueprint & Strikethrough CTA ·
 *       Security-Assured Free Setup Event Page · Submission / Hub / Control Tower / Google Chat E2E Fix Suite
 * -------------------------------------------------------------------------------------------------------------
 * [0] Static Integrity, File Locks (ea1c976), 0 Backticks in .gs, Forbidden Words, V10.4 Badges & Cache Busters
 * [1] Pure Engine Verification: buildFreeBenefitRecommendations, buildStrategicBlueprintData, friendly summary direction
 * [2] Real Node VM (Backend_Proxy.gs): PartnerName('쿨팁') != BrandName submit, Control Tower row, Google Chat webhook
 *     (welcome_daily_slot & fast_track), Hub list_partner_campaigns persistence, & phone-guard compatibility
 * [3] Real Headless Chrome CDP (390x780 Mobile InterviewBot.html <-> Live Node VM Backend_Proxy.gs):
 *     ① Step 1 Summary Card minimal UI (← icon only, 0 ⭕, 0 '추천 세일즈 트랙', direct bottom chat edit)
 *     ② Step 2 Single-Question Micro-Step auto-advance (Q2-1 -> Q2-2 -> Q2-3 #ib-free-benefit-swipe-deck -> Step 3)
 *     ③ Plan A #ib-strategic-blueprint-view + <span class="ib-cta-strike">149,000원</span> CTA + Hub local backup restore
 *     ④ Security-Assured Event Page (#ib-kakao-channel-link-gate + #ib-security-assurance-box + copy/validation)
 *     ⑤ Failure guard (no fake success + retry button) & Full E2E submit -> Sheet + Google Chat Webhook + Hub reload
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

/* ── Real Node VM Sandbox for Backend_Proxy.gs ── */
function createBackendProxySandbox(bpSrc, initialProps) {
  const props = Object.assign({
    GOOGLE_CHAT_WEBHOOK_URL: 'https://chat.googleapis.com/v1/spaces/V104TEST/messages?key=test',
    ADMIN_KAKAO_IDS: 'K_OP_ADMIN_V104',
    DAILY_FREE_CONCIERGE_LIMIT: '5',
    USER_TOKEN_SECRET: 'V104_SECRET_KEY',
    BUILDER_URL: 'https://gomawartalk.com/LandingBuilder.html'
  }, initialProps || {});

  const sheetData = {};
  const webhookCalls = [];
  const driveFiles = {};
  let fileSeq = 1;

  function makeSheet(name) {
    if (!sheetData[name]) sheetData[name] = [];
    const rows = sheetData[name];
    function ensureRows(rEnd, cEnd) {
      while (rows.length < rEnd) rows.push([]);
      for (let r = 0; r < rEnd; r++) {
        while (rows[r].length < cEnd) rows[r].push('');
      }
    }
    function makeRange(row, col, numRows, numCols) {
      const r0 = Math.max(1, row) - 1;
      const c0 = Math.max(1, col) - 1;
      const nr = Math.max(1, numRows || 1);
      const nc = Math.max(1, numCols || 1);
      const api = {
        getValues: () => {
          ensureRows(r0 + nr, c0 + nc);
          const out = [];
          for (let i = 0; i < nr; i++) out.push(rows[r0 + i].slice(c0, c0 + nc));
          return out;
        },
        getValue: () => {
          ensureRows(r0 + 1, c0 + 1);
          return rows[r0][c0];
        },
        setValues: (vals) => {
          ensureRows(r0 + vals.length, c0 + (vals[0] ? vals[0].length : 1));
          for (let i = 0; i < vals.length; i++) {
            for (let j = 0; j < vals[i].length; j++) {
              rows[r0 + i][c0 + j] = vals[i][j];
            }
          }
          return api;
        },
        setValue: (v) => { ensureRows(r0 + 1, c0 + 1); rows[r0][c0] = v; return api; },
        clearContent: () => {
          ensureRows(r0 + nr, c0 + nc);
          for (let i = 0; i < nr; i++) {
            for (let j = 0; j < nc; j++) rows[r0 + i][c0 + j] = '';
          }
          return api;
        },
        clearDataValidations: () => api,
        setDataValidation: () => api,
        setFontWeight: () => api,
        setFontColor: () => api,
        setBackground: () => api,
        setBackgrounds: () => api,
        setFontWeights: () => api,
        setFontColors: () => api,
        setHorizontalAlignment: () => api,
        setVerticalAlignment: () => api,
        setFontSize: () => api,
        setWrap: () => api,
        setWrapStrategy: () => api,
        setNumberFormat: () => api,
        setBorder: () => api,
        merge: () => api,
        insertCheckboxes: () => api
      };
      return api;
    }
    const sh = {
      getName: () => name,
      getParent: () => ss,
      getLastRow: () => {
        for (let i = rows.length - 1; i >= 0; i--) {
          if (rows[i] && rows[i].some(v => v !== '' && v !== null && v !== undefined)) return i + 1;
        }
        return 0;
      },
      getLastColumn: () => rows.reduce((m, r) => Math.max(m, r ? r.length : 0), 0),
      getMaxRows: () => Math.max(rows.length, 50),
      getMaxColumns: () => Math.max(sh.getLastColumn(), 13),
      getRange: (r, c, nr, nc) => makeRange(r, c, nr || 1, nc || 1),
      getDataRange: () => makeRange(1, 1, Math.max(1, sh.getLastRow()), Math.max(1, sh.getLastColumn())),
      appendRow: (arr) => { rows.push(arr.slice()); return sh; },
      insertRowBefore: (idx) => { rows.splice(Math.max(0, idx - 1), 0, []); return sh; },
      deleteRow: (idx) => { rows.splice(Math.max(0, idx - 1), 1); return sh; },
      setFrozenRows: () => sh,
      setFrozenColumns: () => sh,
      setColumnWidth: () => sh,
      setRowHeight: () => sh,
      setRowHeights: () => sh,
      hideColumns: () => sh,
      clearConditionalFormatRules: () => sh
    };
    return sh;
  }

  const ss = {
    getUrl: () => 'https://docs.google.com/spreadsheets/d/MOCK_V104_SHEET',
    getSheetByName: (nm) => sheetData[nm] ? makeSheet(nm) : null,
    insertSheet: (nm) => { sheetData[nm] = []; return makeSheet(nm); },
    getSheets: () => Object.keys(sheetData).map(makeSheet)
  };

  const controlHeaders = ['채널명', '역할', '성함', '카톡 닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '완료', '비고', '_SYS_META'];
  sheetData['파트너캠페인관제탑'] = [[''], [''], [''], controlHeaders.slice()];
  sheetData['캠페인접수이력'] = [controlHeaders.slice()];

  const folderApi = {
    createFile: (name, content) => {
      const id = 'DRV_V104_' + (fileSeq++);
      const f = {
        getId: () => id,
        getUrl: () => 'https://drive.google.com/file/d/' + id,
        getName: () => name,
        getBlob: () => ({ getDataAsString: () => content }),
        setContent: (c) => { driveFiles[id].content = c; }
      };
      driveFiles[id] = { id, name, content, file: f };
      return f;
    }
  };

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    RegExp,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    Logger: { log: () => {} },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        deleteProperty: (k) => { delete props[k]; }
      })
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => {}
      })
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      openById: () => ss,
      WrapStrategy: { CLIP: 'CLIP', WRAP: 'WRAP' },
      newDataValidation: () => {
        const dv = {
          requireValueInList: () => dv,
          setAllowInvalid: () => dv,
          build: () => ({})
        };
        return dv;
      }
    },
    DriveApp: {
      getFoldersByName: () => ({
        hasNext: () => true,
        next: () => folderApi
      }),
      createFolder: () => folderApi,
      getFileById: (id) => {
        if (!driveFiles[id]) throw new Error('File not found: ' + id);
        return driveFiles[id].file;
      }
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        const bodyStr = String((opts && opts.payload) || '');
        if (String(url).includes('chat.googleapis.com')) {
          let parsed = {};
          try { parsed = JSON.parse(bodyStr); } catch (e) {}
          webhookCalls.push({ url, text: parsed.text || bodyStr });
          return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ name: 'spaces/V104TEST/messages/1' }) };
        }
        return { getResponseCode: () => 200, getContentText: () => '{}' };
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType: function () { return this; },
        getContent: function () { return this._txt; }
      })
    },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      MacAlgorithm: { HMAC_SHA_256: 'HMAC_SHA_256' },
      computeHmacSha256Signature: (msg, sec) => {
        const buf = crypto.createHmac('sha256', String(sec)).update(String(msg)).digest();
        return Array.from(buf).map(b => (b > 127 ? b - 256 : b));
      },
      base64Encode: (v) => Buffer.from(Array.isArray(v) ? v.map(b => (b < 0 ? b + 256 : b)) : String(v)).toString('base64'),
      base64EncodeWebSafe: (v) => Buffer.from(Array.isArray(v) ? v.map(b => (b < 0 ? b + 256 : b)) : String(v)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
      base64DecodeWebSafe: (s) => {
        const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
        const b64 = String(s).replace(/-/g, '+').replace(/_/g, '/') + pad;
        return Array.from(Buffer.from(b64, 'base64'));
      },
      newBlob: (bytes) => ({
        getDataAsString: () => Buffer.from(Array.isArray(bytes) ? bytes.map(b => (b < 0 ? b + 256 : b)) : String(bytes)).toString('utf8')
      }),
      formatDate: (d, tz, fmt) => {
        const dt = (d instanceof Date && !isNaN(d.getTime())) ? d : new Date();
        const kst = new Date(dt.getTime() + 9 * 3600000);
        const p2 = n => String(n).padStart(2, '0');
        const y = kst.getUTCFullYear();
        const mo = p2(kst.getUTCMonth() + 1);
        const da = p2(kst.getUTCDate());
        const hh = p2(kst.getUTCHours());
        const mi = p2(kst.getUTCMinutes());
        const ss2 = p2(kst.getUTCSeconds());
        if (fmt === 'yyyy-MM') return y + '-' + mo;
        if (fmt === 'yyyy-MM-dd') return y + '-' + mo + '-' + da;
        if (fmt === 'yyyyMMdd_HHmmss') return y + mo + da + '_' + hh + mi + ss2;
        if (fmt === 'yyyy-MM-dd HH:mm:ss') return y + '-' + mo + '-' + da + ' ' + hh + ':' + mi + ':' + ss2;
        return y + '-' + mo + '-' + da + ' ' + hh + ':' + mi;
      }
    }
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(bpSrc, ctx, { filename: 'Backend_Proxy.gs' });
  return { box: ctx, sheetData, webhookCalls, driveFiles, props };
}

function startStaticAndLiveVmProxyServer(sb, state) {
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
      const urlObj = new URL(req.url, 'http://127.0.0.1:' + port);
      if (urlObj.pathname === '/__live_vm_proxy') {
        let body = '';
        req.on('data', c => { body += c; });
        req.on('end', () => {
          let parsed = {};
          try { parsed = JSON.parse(body || '{}'); } catch (e) {}
          state.proxyCalls.push(parsed);
          if (parsed.action === 'submit_campaign') {
            state.submitCalls.push(parsed);
            if (state.forceSubmitFailure) {
              res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
              res.end(JSON.stringify({ ok: false, error: '일시적 시트 연결 장애(테스트)' }));
              return;
            }
          }
          if (parsed.action === 'scanReferenceUrl' || parsed.action === 'scan_reference_url') {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
            res.end(JSON.stringify({
              ok: true,
              sourceType: 'youtube',
              normalizedUrl: parsed.url || 'https://youtu.be/demo104',
              title: '카카오톡 기반 메시지 마케팅 솔루션 및 무료특강',
              author: '고마워톡TV',
              description: '구독자를 단골 고객으로 전환하려는 비즈니스 유튜버를 위한 무료특강 및 1:1 상담 안내',
              bodySnippet: '구독자를 단골 고객으로 전환하려는 비즈니스 유튜버에게 카카오톡 알림톡 자동화 무료특강과 솔루션을 안내합니다.',
              charCount: 160,
              isThinContent: false
            }));
            return;
          }
          // Delegate real actions to the live Node VM Backend_Proxy.gs!
          const out = sb.box.doPost({ postData: { contents: JSON.stringify(parsed) } }).getContent();
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
          res.end(out);
        });
        return;
      }

      const relPath = decodeURIComponent(urlObj.pathname.replace(/^\/+/, '')) || 'InterviewBot.html';
      const fullPath = path.join(ROOT, relPath);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        const ext = path.extname(fullPath).toLowerCase();
        res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
        fs.createReadStream(fullPath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.listen(port, '127.0.0.1', () => resolve({ server, port }));
    server.on('error', reject);
  });
}

async function run() {
  const bpSrc = readUtf8('Backend_Proxy.gs');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const ibSrc = readUtf8('InterviewBot.html');
  const lbSrc = readUtf8('LandingBuilder.html');
  const prdSrc = readUtf8('PRD.md');
  const gitBin = findGitExecutable();

  // ── [0] Static Integrity, File Locks & V10.4 Badges ──
  logs.push('[0] Static Integrity, File Locks, V10.4 Badges & PRD Roadmap');
  const lockedDiff = execFileSync(gitBin, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(lockedDiff.length === 0, 'Sheet_ControlTower_Magnifier.gs & Proposal.html have 0-byte diff vs ea1c976');
  assert(!bpSrc.includes('`'), 'Backend_Proxy.gs has 0 backtick characters');

  const FORBIDDEN_NL = '\uB274\uC2A4\uB808\uD130';
  assert(!bpSrc.includes(FORBIDDEN_NL) && !engSrc.includes(FORBIDDEN_NL) && !ibSrc.includes(FORBIDDEN_NL) && !lbSrc.includes(FORBIDDEN_NL),
    'Zero literal forbidden word across Backend_Proxy.gs, RagInterviewEngine.js, InterviewBot.html, LandingBuilder.html');
  const ibWithoutV46Intro = ibSrc.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', '');
  assert(!ibWithoutV46Intro.includes('대표님') && !ibWithoutV46Intro.includes('사장님') && !lbSrc.includes('대표님') && !lbSrc.includes('사장님'),
    'Zero honoree forbidden terms (대표님/사장님) in InterviewBot.html & LandingBuilder.html');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(ibSrc) && !/AIzaSy[A-Za-z0-9_-]{20,}/.test(lbSrc),
    'Zero hardcoded Gemini API keys in public HTML');
  assert(bpSrc.includes('models/gemini-3.8-flash'), 'Backend_Proxy.gs preserves default model gemini-3.8-flash');
  assert(lbSrc.includes('V10.4') && lbSrc.includes('?v=10.4') && !lbSrc.includes('?v=10.3'),
    'LandingBuilder.html carries V10.4 badges & ?v=10.4 cache busters');
  assert(ibSrc.includes('v10.4') && ibSrc.includes('?v=10.4') && ibSrc.includes('&v=10.4') && !ibSrc.includes('?v=10.3') && !ibSrc.includes('&v=10.3'),
    'InterviewBot.html carries v10.4 mini badge & ?v=10.4 / &v=10.4 cache busters');
  assert(prdSrc.includes('87. V10.4') && prdSrc.includes('NICE 본인인증') && prdSrc.includes('슬러그') && prdSrc.includes('토스페이먼츠'),
    'PRD.md Section 87 documents V10.4 and the legacy Partner Center deprecation / one-stop onboarding roadmap');

  // V8 compile check
  let compileOk = true;
  try {
    new vm.Script(bpSrc, { filename: 'Backend_Proxy.gs' });
    new vm.Script(engSrc, { filename: 'engines/RagInterviewEngine.js' });
    const checkHtmlScripts = (src, fname) => {
      const stripped = src.replace(/<!--[\s\S]*?-->/g, '');
      const matches = [...stripped.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].filter(m => m[1].trim());
      matches.forEach((m, i) => new vm.Script(m[1], { filename: fname + '#' + i }));
    };
    checkHtmlScripts(ibSrc, 'InterviewBot.html');
    checkHtmlScripts(lbSrc, 'LandingBuilder.html');
  } catch (e) {
    compileOk = false;
    logs.push('    Compile error: ' + e.message);
  }
  assert(compileOk, 'Backend_Proxy.gs, RagInterviewEngine.js, InterviewBot.html, LandingBuilder.html compile cleanly in V8');

  // ── [1] Pure Engine Verification ──
  logs.push('\n[1] Pure Engine Verification (Free Benefit Deck & Plan A Blueprint Builder)');
  const engBox = vm.createContext({ window: {}, console, Date, Math, JSON, Array, Object, String, Number, Boolean, RegExp });
  vm.runInContext(readUtf8('data/GomawartalkManual.js'), engBox);
  vm.runInContext(readUtf8('data/AlimtalkTemplates.js'), engBox);
  vm.runInContext(engSrc, engBox);
  const Engine = engBox.window.RagInterviewEngine;

  const freeCards = Engine.buildFreeBenefitRecommendations({
    industryTopic: '소상공인 정책자금 컨설팅',
    coreOfferName: '1:1 정책자금 심화 컨설팅',
    desired_customer_action: 'consult_inquiry'
  });
  assert(
    Array.isArray(freeCards) && freeCards.length === 3 &&
    freeCards.every(c => c.tag && c.title && c.conversionPoint && !c.title.includes('...')),
    'buildFreeBenefitRecommendations produces 3 tailored cards with full non-truncated titles & conversion points'
  );

  const sampleCore = Engine.normalizeCampaignCoreContext({
    track_type: 'consult_visit',
    lead_magnet: freeCards[0].title,
    aha_moment: '내 사업 숫자를 넣어 10분 만에 승인 가능 기준을 직접 확인시켜 드립니다',
    core_offer: { name: '1:1 정책자금 심화 컨설팅', price_band: '30~100만 원대' },
    objections_top2: ['비용 대비 효과 걱정', '시간 부족']
  });
  const sampleMaster = Engine.Consult.assembleCampaign(null, {
    skipImageGen: true,
    useV91HighConvertingSeries: true,
    brandName: '정책자금연구소',
    subIndustry: '정책자금 컨설팅',
    campaignCoreContext: sampleCore
  });
  const bpData = Engine.buildStrategicBlueprintData(sampleMaster, sampleCore);
  assert(
    bpData && Array.isArray(bpData.formulaNodes) && bpData.formulaNodes.length === 4 &&
    Array.isArray(bpData.timelineHooks) && bpData.timelineHooks.length >= 3 && bpData.timelineHooks.length <= 5 &&
    bpData.timelineHooks.every(h => h.timing && h.hookTitle && !h.hookTitle.includes('#{@')) &&
    bpData.costPerLeadKrw > 0,
    'buildStrategicBlueprintData builds 4 formula nodes + 3~5 clean hook timeline items with zero #{@...} variable tokens'
  );

  // ── [2] Real Node VM E2E (Backend_Proxy.gs: PartnerName != BrandName + Sheet + Google Chat + Hub Reload) ──
  logs.push('\n[2] Real Node VM (Backend_Proxy.gs PartnerName Preservation, Control Tower, Google Chat & Hub Reload)');
  const sb = createBackendProxySandbox(bpSrc, { DAILY_FREE_CONCIERGE_LIMIT: '5' });

  // Seed logged-in partner '쿨팁' user token
  const cooltipToken = sb.box.signUserToken_('K_COOLTIP_1', '최파트너', '01055551234', '쿨팁닉');
  // Submit as '쿨팁' with a DIFFERENT brandName ('김대표 정책자금 연구소') and search ID ('@policy_kim_2027')
  const vmSub1 = JSON.parse(sb.box.doPost({
    postData: {
      contents: JSON.stringify({
        action: 'submit_campaign',
        userToken: cooltipToken,
        kakao_user_id: 'K_COOLTIP_1',
        name: '최파트너',
        phone: '010-5555-1234',
        partnerName: '쿨팁',
        channelName: '쿨팁',
        brandName: '김대표 정책자금 연구소',
        channelSearchId: '@policy_kim_2027',
        campaignTitle: '김대표 정책자금 연구소 · 정책자금 1:1 심화 컨설팅',
        handoff_status: 'expert_pending',
        v10PlanTier: 'general',
        payload: {
          partner_info: { channel_name: '쿨팁', partner_name: '쿨팁', brand_name: '김대표 정책자금 연구소', owner_name: '최파트너', phone: '01055551234' },
          meta: { brand_name: '김대표 정책자금 연구소', campaign_title: '김대표 정책자금 연구소 · 정책자금 1:1 심화 컨설팅', handoff_status: 'expert_pending' },
          campaign_core_context: Object.assign({}, sampleCore, {
            kakao_channel_link: { admin_email_invited: true, channel_search_id: '@policy_kim_2027' }
          })
        }
      })
    }
  }).getContent());

  const ctRows1 = sb.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r[0]);
  const vmRow1 = ctRows1.find(r => { try { return JSON.parse(r[12]).fileId === vmSub1.fileId; } catch (e) { return false; } });
  const vmMeta1 = vmRow1 ? JSON.parse(vmRow1[12]) : null;
  assert(
    vmSub1.ok === true && !!vmSub1.fileId && vmSub1.queueLane === 'welcome_daily_slot' &&
    vmRow1 && vmRow1[0] === '쿨팁' && vmRow1[7] === '결제·세팅요청' &&
    vmMeta1 && vmMeta1.brandName === '김대표 정책자금 연구소' && vmMeta1.channelSearchId === '@policy_kim_2027' &&
    String(vmRow1[11] || '').includes('@policy_kim_2027'),
    '⑤ VM submit_campaign saves row under partnerName(쿨팁) with 결제·세팅요청, brandName & channelSearchId preserved'
  );
  assert(
    sb.webhookCalls.length >= 1 &&
    sb.webhookCalls.some(w => w.text.includes('@policy_kim_2027') && w.text.includes('김대표 정책자금 연구소') && w.text.includes('일일 무료 웰컴 슬롯')),
    '⑤ VM submit_campaign fires Google Chat webhook for welcome_daily_slot with channelSearchId & brandName'
  );

  // Also test fast_track Google Chat webhook delivery
  const vmSubFast = JSON.parse(sb.box.doPost({
    postData: {
      contents: JSON.stringify({
        action: 'submit_campaign',
        kakao_user_id: 'K_OP_ADMIN_V104',
        name: '운영자',
        phone: '010-9999-8888',
        partnerName: '쿨팁운영',
        channelName: '쿨팁운영',
        brandName: '패스트트랙클리닉',
        channelSearchId: '@fast_clinic_kr',
        handoff_status: 'expert_pending',
        v10PlanTier: 'membership_annual',
        payload: {
          partner_info: { channel_name: '쿨팁운영', owner_name: '운영자', phone: '01099998888' },
          meta: { brand_name: '패스트트랙클리닉', handoff_status: 'expert_pending' }
        }
      })
    }
  }).getContent());
  assert(
    vmSubFast.ok === true && vmSubFast.queueLane === 'fast_track' &&
    sb.webhookCalls.some(w => w.text.includes('[⚡ 패스트트랙 우선 세팅]') && w.text.includes('@fast_clinic_kr') && w.text.includes('패스트트랙클리닉')),
    '⑤ VM submit_campaign also fires Google Chat webhook for fast_track with search ID & brandName'
  );

  // Re-query Hub list_partner_campaigns for '쿨팁' — MUST return vmSub1 without evaporating!
  const hubListRes = JSON.parse(sb.box.doPost({
    postData: {
      contents: JSON.stringify({
        action: 'list_partner_campaigns',
        userToken: cooltipToken
      })
    }
  }).getContent());
  const foundInHub = (hubListRes.campaigns || []).find(c => c.fileId === vmSub1.fileId);
  assert(
    hubListRes.ok === true && !!foundInHub &&
    foundInHub.handoff_status === 'expert_pending' &&
    foundInHub.brandName === '김대표 정책자금 연구소' &&
    foundInHub.channelSearchId === '@policy_kim_2027',
    '⑤ Hub list_partner_campaigns for 쿨팁 finds the submitted campaign with handoff_status, brandName & channelSearchId intact'
  );

  // ── [3] Real Headless Chrome CDP (390x780 Mobile InterviewBot <-> Live Node VM Backend_Proxy.gs) ──
  logs.push('\n[3] Real Headless Chrome CDP (390x780 Mobile Full E2E Flow)');
  const cdpSb = createBackendProxySandbox(bpSrc, { DAILY_FREE_CONCIERGE_LIMIT: '5' });
  const cdpCooltipToken = cdpSb.box.signUserToken_('K_CDP_COOLTIP', '최파트너', '01077778888', '쿨팁닉');
  const serverState = { proxyCalls: [], submitCalls: [], forceSubmitFailure: false };
  const { server, port: httpPort } = await startStaticAndLiveVmProxyServer(cdpSb, serverState);
  const cdpPort = await getFreePort();
  const browserExe = findBrowserExecutable();
  const userDataDir = path.join(require('os').tmpdir(), 'gmt_v104_cdp_' + Date.now());
  const chromeProc = spawn(browserExe, [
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
        const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch (e) {}
    }
    if (!wsUrl) throw new Error('Headless Chrome CDP failed to start');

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
    cdp.on('Runtime.exceptionThrown', p => consoleErrors.push(JSON.stringify(p.exceptionDetails || p)));
    cdp.on('Runtime.consoleAPICalled', p => {
      if (p.type === 'error') consoleErrors.push((p.args || []).map(a => a.value || a.description).join(' '));
    });

    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + httpPort + '/InterviewBot.html?v=10.4' });
    await sleep(1100);

    // Phase A: Step 1 Minimal Summary Card + Direct Bottom Chat Edit
    const step1Res = await cdp.eval(`(async () => {
      const bot = window.BOT;
      const st = bot.state();
      window.__GMT_FAST_CHAT = true;
      window.__GMT_BLOCK_LIVE_AI = true;
      bot.config.BACKEND_PROXY_URL = 'http://127.0.0.1:${httpPort}/__live_vm_proxy';
      localStorage.clear();
      st.verified = true;
      st.isAdminBypass = false;
      st.v10PlanTier = 'general';
      st.userToken = ${JSON.stringify(cdpCooltipToken)};
      st.partnerToken = ${JSON.stringify(cdpCooltipToken)};
      st.user = { kakao_user_id: 'K_CDP_COOLTIP', name: '최파트너', kakaoNickname: '쿨팁닉', phone: '01077778888', channelName: '쿨팁' };
      st.partnerInfo = { ownerName: '최파트너', businessName: '강남스마트치과', phone: '01077778888', tier: 'Starter' };
      st.quota = { tier: 'Starter', limit: 2, used: 0, remaining: 2, allowed: true, channelName: '쿨팁' };
      st.brandName = '강남스마트치과';
      st.phaseABrandPending = false;
      bot.goStage('brain');

      await bot.runV90ReferenceLinkScan('https://youtu.be/demo104', 'https://youtu.be/demo104');
      await new Promise(r => setTimeout(r, 80));

      const gate = document.getElementById('ib-link-summary-gate');
      const gateText = gate ? gate.textContent : '';
      const backIcon = document.getElementById('btn-summary-back-icon');
      const confirmBtn = document.getElementById('btn-confirm-link-summary');
      const oldBtnsCount = document.querySelectorAll('#btn-ib-summary-prev, #btn-ib-summary-confirm, #btn-ib-summary-edit, #btn-ib-summary-reset').length;
      const chatTa = document.getElementById('brain-dump-textarea');
      const chatDisabled = !chatTa || !!chatTa.disabled;
      const chatPh = chatTa ? chatTa.getAttribute('placeholder') : '';
      const trackValBefore = (document.getElementById('ib-summary-val-track') || {}).textContent || '';

      // Type edit directly into bottom chat input and click send
      chatTa.value = '특강이 아니라 1:1 방문 상담이야';
      chatTa.dispatchEvent(new Event('input'));
      document.getElementById('btn-gemini-send').click();
      await new Promise(r => setTimeout(r, 80));

      const updatedGateText = (document.getElementById('ib-link-summary-gate') || {}).textContent || '';
      const updatedTrackVal = (document.getElementById('ib-summary-val-track') || {}).textContent || '';
      const overflowStep1 = document.documentElement.scrollWidth;

      // Click primary CTA to proceed to Step 2
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 120));

      return {
        hasBackIconOnly: !!(backIcon && backIcon.textContent.trim() === '←' && backIcon.getAttribute('aria-label') === '다시 입력'),
        hasConfirmBtn: !!(confirmBtn && confirmBtn.textContent.includes('이 내용으로 시작하기') && !confirmBtn.textContent.includes('⭕')),
        hasNoRedCircle: !gateText.includes('⭕'),
        hasNoSalesTrackJargon: !gateText.includes('추천 세일즈 트랙') && !trackValBefore.trim().endsWith('트랙'),
        hasFriendlyDirLabel: gateText.includes('③ 추천 설득 방향'),
        oldBtnsCount,
        chatActive: !chatDisabled && chatPh.includes('수정하거나 덧붙일 내용'),
        directChatApplied: updatedTrackVal.includes('상담') && !updatedTrackVal.endsWith('트랙') && updatedGateText.includes('수정 내용 반영 완료'),
        overflowStep1
      };
    })()`);

    assert(
      step1Res.hasBackIconOnly && step1Res.hasConfirmBtn && step1Res.hasNoRedCircle &&
      step1Res.hasNoSalesTrackJargon && step1Res.hasFriendlyDirLabel && step1Res.oldBtnsCount === 0 &&
      step1Res.chatActive && step1Res.directChatApplied && step1Res.overflowStep1 <= 390,
      '① Step 1 Summary Card: ← icon-only back, solid start CTA (0 ⭕, 0 old 4 buttons), 0 "추천 세일즈 트랙", active bottom chat direct edit reflected immediately'
    );

    // Phase B: Step 2 Single-Question Micro-Step Auto-Advance & Free Benefit Swipe Card Deck
    const step2Res = await cdp.eval(`(async () => {
      const cardQ1 = document.getElementById('ib-persuasion-turn-b');
      const q1Sub = cardQ1 ? cardQ1.getAttribute('data-step2-sub') : '';
      const q1Text = cardQ1 ? cardQ1.textContent : '';
      const formEditorHidden = !!(document.getElementById('ib-inline-form-editor') && document.getElementById('ib-inline-form-editor').hidden);

      // Tap general goal chip ('1:1 상담·문의 남기기') -> auto-advance to Q2-2!
      const consultChip = cardQ1.querySelector('[data-ib-action="consult_inquiry"]');
      consultChip.click();
      await new Promise(r => setTimeout(r, 120));

      const cardQ2 = document.getElementById('ib-persuasion-turn-b');
      const q2Sub = cardQ2 ? cardQ2.getAttribute('data-step2-sub') : '';
      const q2Label = (document.getElementById('ib-turn-b-offer-label') || {}).textContent || '';
      const offerTa = document.getElementById('ib-turn-b-offer-name');
      offerTa.value = '임플란트 정밀 상담 및 3D 맞춤 치료 플랜';
      offerTa.dispatchEvent(new Event('input'));
      const offerNoEllipsis = window.getComputedStyle(offerTa).textOverflow !== 'ellipsis';

      // Tap price chip ('30~100만 원대') -> auto-advance to Q2-3 Swipe Card Deck!
      const priceChip = cardQ2.querySelector('[data-ib-price="30~100만 원대"]');
      priceChip.click();
      await new Promise(r => setTimeout(r, 120));

      const cardQ3 = document.getElementById('ib-persuasion-turn-b');
      const q3Sub = cardQ3 ? cardQ3.getAttribute('data-step2-sub') : '';
      const swipeDeck = document.getElementById('ib-free-benefit-swipe-deck');
      const swipeCards = Array.from(document.querySelectorAll('#ib-free-benefit-swipe-deck .ib-swipe-card'));
      const swipeTrackStyle = document.getElementById('ib-swipe-deck-track') ? window.getComputedStyle(document.getElementById('ib-swipe-deck-track')) : null;
      const overflowQ3 = document.documentElement.scrollWidth;

      // Navigate deck next arrow -> pick 2nd card -> auto-advance to Step 3!
      document.getElementById('btn-swipe-deck-next').click();
      await new Promise(r => setTimeout(r, 60));
      const dot1Active = !!(document.querySelector('[data-swipe-dot="1"]') && document.querySelector('[data-swipe-dot="1"]').classList.contains('is-active'));
      const card2SelectBtn = document.querySelector('[data-swipe-select-idx="1"]');
      card2SelectBtn.click();
      await new Promise(r => setTimeout(r, 140));

      const step3Card = document.getElementById('ib-persuasion-turn-c');
      return {
        q1Sub,
        hasNoInternalJargon: !q1Text.includes('AI 자율 시나리오') && !q1Text.includes('미니 신청폼'),
        formEditorHidden,
        autoAdvancedToQ2: q2Sub === '2',
        q2LabelUnified: q2Label.includes('최종적으로 구매·신청하길 원하는 최종 상품과 가격대는 무엇인가요?'),
        offerNoEllipsis,
        autoAdvancedToQ3: q3Sub === '3' && !!swipeDeck,
        swipeCardCount: swipeCards.length,
        swipeHasSnap: !!(swipeTrackStyle && String(swipeTrackStyle.overflowX || '').includes('auto')),
        dot1Active,
        advancedToStep3: !!step3Card,
        overflowQ3
      };
    })()`);

    assert(
      step2Res.q1Sub === '1' && step2Res.hasNoInternalJargon && step2Res.formEditorHidden &&
      step2Res.autoAdvancedToQ2 && step2Res.q2LabelUnified && step2Res.offerNoEllipsis &&
      step2Res.autoAdvancedToQ3 && step2Res.swipeCardCount === 4 && step2Res.swipeHasSnap &&
      step2Res.dot1Active && step2Res.advancedToStep3 && step2Res.overflowQ3 <= 390,
      '② Step 2 Micro-Step & Swipe Deck: 0 "AI 자율 시나리오", hidden form editor, Q2-1->Q2-2->Q2-3 auto-advance, 4-card swipe deck -> Step 3 (0 overflow)'
    );

    // Phase C: Step 3 -> Plan A Strategic Blueprint + Strikethrough CTA + Hub Auto-Backup Persistence
    const step3BpRes = await cdp.eval(`(async () => {
      // Pick 1st aha chip and complete Step 3
      const ahaChip = document.querySelector('[data-ib-aha-chip="0"]');
      if (ahaChip) ahaChip.click();
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 150));

      const bpStage = document.getElementById('stage-blueprint');
      const bpView = document.getElementById('ib-strategic-blueprint-view');
      const bpText = bpView ? bpView.textContent : '';
      const selfEditHidden = !!(document.getElementById('stage-self-edit') && document.getElementById('stage-self-edit').hidden);
      const ctaBtn = document.getElementById('btn-open-free-event-page');
      const strikeEl = ctaBtn ? ctaBtn.querySelector('.ib-cta-strike') : null;
      const hookItems = Array.from(document.querySelectorAll('#ib-bp-timeline .ib-bp-timeline-item'));
      const overflowBp = document.documentElement.scrollWidth;

      // Click ← 처음으로 -> should go to Hub and KEEP the blueprint draft card without evaporating!
      document.getElementById('btn-header-back').click();
      await new Promise(r => setTimeout(r, 120));
      const hubStageVisible = !!(document.getElementById('stage-hub') && !document.getElementById('stage-hub').hidden);
      const hubText = (document.getElementById('hub-card-list') || {}).textContent || '';
      const bpRow = document.querySelector('#hub-card-list .hub-row.is-blueprint-pending');
      if (bpRow) {
        const trig = bpRow.querySelector('[data-hub-toggle]');
        if (trig) trig.click();
      }
      await new Promise(r => setTimeout(r, 60));
      const resumeBtn = document.querySelector('[data-hub-resume-blueprint]');
      if (resumeBtn) resumeBtn.click();
      await new Promise(r => setTimeout(r, 100));
      const bpRestored = !!(document.getElementById('stage-blueprint') && !document.getElementById('stage-blueprint').hidden);

      return {
        bpVisible: !!(bpStage && !bpStage.hidden && bpView),
        selfEditHidden,
        noRawVars: !bpText.includes('#{@'),
        hasFormulaAndLock: bpText.includes('무료 혜택 신청 유입') && bpText.includes('전담 전문가가 직접 완성해 보내드립니다'),
        hookCount: hookItems.length,
        hasStrikeCta: !!(strikeEl && strikeEl.textContent.includes('149,000원') && ctaBtn.textContent.includes('첫 전문가 세팅 무료 신청')),
        hubStageVisible,
        savedInHub: hubText.includes('전략 설계 완료 · 무료 세팅 신청 대기'),
        bpRestored,
        overflowBp
      };
    })()`);

    assert(
      serverState.submitCalls.length === 0 &&
      step3BpRes.bpVisible && step3BpRes.selfEditHidden && step3BpRes.noRawVars &&
      step3BpRes.hasFormulaAndLock && step3BpRes.hookCount >= 3 && step3BpRes.hookCount <= 5 &&
      step3BpRes.hasStrikeCta && step3BpRes.hubStageVisible && step3BpRes.savedInHub &&
      step3BpRes.bpRestored && step3BpRes.overflowBp <= 390,
      '③ Plan A Blueprint: 0 submit calls pre-apply, #ib-strategic-blueprint-view + 149,000원 strike CTA rendered, survives ← 처음으로 into Hub and restores cleanly'
    );

    // Phase D: Security-Assured Event Page + Validation + Failure Guard (No Fake Complete)
    serverState.forceSubmitFailure = true;
    const gateRes = await cdp.eval(`(async () => {
      document.getElementById('btn-open-free-event-page').click();
      await new Promise(r => setTimeout(r, 150));

      const gate = document.getElementById('ib-kakao-channel-link-gate');
      const secBox = document.getElementById('ib-security-assurance-box');
      const secText = secBox ? secBox.textContent : '';
      const benefitText = (document.getElementById('ib-event-benefit-summary') || {}).textContent || '';
      const overflowGate = document.documentElement.scrollWidth;

      // Copy admin email
      document.getElementById('btn-copy-gmt-admin-email').click();
      const copiedAttr = document.getElementById('btn-copy-gmt-admin-email').getAttribute('data-copied');

      // Try submitting unchecked -> blocked
      document.getElementById('btn-submit-linked-expert-request').click();
      await new Promise(r => setTimeout(r, 50));
      const err1 = (document.getElementById('ib-channel-gate-error') || {}).textContent || '';

      // Check invite, leave search ID empty -> blocked
      document.getElementById('chk-channel-admin-invited').checked = true;
      document.getElementById('inp-channel-search-id').value = '';
      document.getElementById('btn-submit-linked-expert-request').click();
      await new Promise(r => setTimeout(r, 50));
      const err2 = (document.getElementById('ib-channel-gate-error') || {}).textContent || '';

      // Fill search ID & phone -> submit while server forces failure -> MUST NOT fake complete, MUST show retry button!
      document.getElementById('inp-channel-search-id').value = '@gangnam_smart_dental';
      document.getElementById('inp-applicant-phone').value = '010-7777-8888';
      document.getElementById('btn-submit-linked-expert-request').click();
      await new Promise(r => setTimeout(r, 250));

      const handoffHiddenOnFail = !!(document.getElementById('stage-expert-handoff') && document.getElementById('stage-expert-handoff').hidden);
      const gateReopenedOnFail = !!(gate && !gate.hidden);
      const retryBtn = document.getElementById('btn-ib-chgate-retry');

      return {
        gateOpen: !!(gate && !gate.hidden),
        hasBenefit3: benefitText.includes('①') && benefitText.includes('②') && benefitText.includes('③'),
        hasSecurityAssurance: secText.includes('소유권 100% 유지') && secText.includes('비밀번호도 요구하지') && secText.includes('자동 해제'),
        copiedOk: copiedAttr === '1',
        blockedUnchecked: err1.includes('Step 1'),
        blockedEmptyId: err2.includes('Step 2'),
        handoffHiddenOnFail,
        gateReopenedOnFail,
        hasRetryBtn: !!(retryBtn && retryBtn.textContent.includes('다시 제출하기')),
        overflowGate
      };
    })()`);

    assert(
      gateRes.gateOpen && gateRes.hasBenefit3 && gateRes.hasSecurityAssurance &&
      gateRes.copiedOk && gateRes.blockedUnchecked && gateRes.blockedEmptyId &&
      gateRes.handoffHiddenOnFail && gateRes.gateReopenedOnFail && gateRes.hasRetryBtn && gateRes.overflowGate <= 390,
      '④ Event Gate & Error Guard: security assurance box (ownership/no-pw/auto-revoke), copy & validation, and failure shows retry without fake complete'
    );

    // Phase E: Recover server -> Click [🔄 다시 제출하기] -> Verify Live VM Sheet + Webhook + Hub Reload
    serverState.forceSubmitFailure = false;
    const e2eSubmitRes = await cdp.eval(`(async () => {
      document.getElementById('btn-ib-chgate-retry').click();
      await new Promise(r => setTimeout(r, 450));

      const handoffStage = document.getElementById('stage-expert-handoff');
      const handoffVisible = !!(handoffStage && !handoffStage.hidden);
      const gateClosedAfterSuccess = !!(document.getElementById('ib-kakao-channel-link-gate') && document.getElementById('ib-kakao-channel-link-gate').hidden);
      const receiptFileId = (document.getElementById('ib-handoff-file-id') || {}).textContent || '';
      const receiptSearchId = (document.getElementById('ib-handoff-channel-search-id') || {}).textContent || '';
      const overflowDone = document.documentElement.scrollWidth;

      // Navigate to Hub and force live refresh from Backend_Proxy.gs list_partner_campaigns!
      await window.BOT.openCampaignHub(true);
      await new Promise(r => setTimeout(r, 250));
      const hubCards = Array.from(document.querySelectorAll('#hub-card-list .hub-row'));
      const matchedCard = hubCards.find(el => el.getAttribute('data-hub-file') === receiptFileId);
      const matchedStatus = matchedCard ? matchedCard.textContent : '';
      const overflowHub = document.documentElement.scrollWidth;

      return {
        handoffVisible: handoffVisible && gateClosedAfterSuccess,
        receiptFileId,
        receiptSearchId,
        hubFoundSubmitted: !!matchedCard,
        hubShowsExpertPending: matchedStatus.includes('전문가 세팅 중'),
        overflowMax: Math.max(overflowDone, overflowHub)
      };
    })()`);

    const cdpSheetRows = cdpSb.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r[0]);
    const cdpSavedRow = cdpSheetRows.find(r => { try { return JSON.parse(r[12]).fileId === e2eSubmitRes.receiptFileId; } catch (e) { return false; } });
    const e2eOk = (
      e2eSubmitRes.handoffVisible && /^DRV_V104_/.test(e2eSubmitRes.receiptFileId) &&
      e2eSubmitRes.receiptSearchId === '@gangnam_smart_dental' &&
      cdpSavedRow && cdpSavedRow[0] === '쿨팁' && cdpSavedRow[7] === '결제·세팅요청' &&
      cdpSb.webhookCalls.length >= 1 &&
      cdpSb.webhookCalls.some(w => w.text.includes('@gangnam_smart_dental') && w.text.includes('강남스마트치과')) &&
      e2eSubmitRes.hubFoundSubmitted && e2eSubmitRes.hubShowsExpertPending
    );
    if (!e2eOk) {
      logs.push('    DEBUG E2E: ' + JSON.stringify({
        e2eSubmitRes,
        savedRowCol0: cdpSavedRow && cdpSavedRow[0],
        savedRowCol7: cdpSavedRow && cdpSavedRow[7],
        webhookCount: cdpSb.webhookCalls.length,
        webhookSample: cdpSb.webhookCalls[0] && cdpSb.webhookCalls[0].text.slice(0, 260)
      }));
    }
    assert(
      e2eOk,
      '⑤ Full CDP <-> Live VM E2E: 쿨팁 submits 강남스마트치과(@gangnam_smart_dental) -> Sheet row + Google Chat webhook + Hub reload persistence verified!'
    );

    assert(
      e2eSubmitRes.overflowMax <= 390 && consoleErrors.length === 0,
      '390x780 mobile has 0 horizontal overflow (max=' + e2eSubmitRes.overflowMax + 'px) & 0 console errors (' + consoleErrors.length + ')'
    );
  } finally {
    if (cdp) cdp.close();
    try { chromeProc.kill(); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  console.log('================ V10.4 TEST SUMMARY ================');
  console.log(logs.join('\n'));
  console.log('====================================================');
  console.log('TOTAL: ' + pass + ' PASS / ' + fail + ' FAIL');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V10.4 TEST CRASH:', err);
  process.exit(1);
});
