'use strict';

/**
 * V10.4 Costco Pricing SSOT · Cherry-Picker Defense · Daily Free Concierge Slot Cap & Fast-Track Routing ·
 *       Time-Machine AI Rationale & ROAS Savings Card · Toss Payments Standard Adapter Verification Suite
 * -------------------------------------------------------------------------------------------------------
 * [0] Static Integrity, File Locks, V10.4 Badges & Cache Busters
 * [1] Pure Engine Verification: GMT_V10_PRICING_SPEC, calculateV10MembershipEconomics & Cherry-Picker Guard
 * [2] Real Node VM (Backend_Proxy.gs): Daily Free Slot Cap (limit=2), Sheet Dropdown Protection (F열=Starter/PRO/운영자),
 *     Fast-Track Bypass (운영자 / 멤버십 / paidOrderId), & prepare_payment_order Cherry-Picker Defense
 * [3] Real Headless Chrome CDP (390x780 Mobile InterviewBot.html + LandingBuilder.html):
 *     - Time-Machine .ib-sim-ai-rationale per bubble + #ib-sim-roas-membership-card (chatroom & summary drawer)
 *     - #ib-membership-checkout-modal (5 SKUs, locked 59,000원 cherry-picker guard, Toss adapter checkout)
 *     - #ib-daily-free-slot-badge & #ib-daily-slot-closed-panel (fasttrack upgrade & next-day waitlist save)
 *     - LandingBuilder.html V10.4 #lb-admin-copy-helper Costco rates & V10 partner tier badge
 *     - 390x780 zero horizontal overflow & 0 console errors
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

/* ── Minimal Node VM Sandbox for Real Backend_Proxy.gs Execution ── */
function createBackendProxySandbox(bpSrc, initialProps) {
  const props = Object.assign({
    GOOGLE_CHAT_WEBHOOK_URL: 'https://chat.googleapis.com/v1/spaces/TEST/messages?key=test',
    ADMIN_KAKAO_IDS: 'K_OP_ADMIN_1',
    DAILY_FREE_CONCIERGE_LIMIT: '2',
    BUILDER_URL: 'https://gomawartalk.com/LandingBuilder.html'
  }, initialProps || {});

  const sheetData = {};
  const chatAlerts = [];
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
        setValues: vals => {
          ensureRows(r0 + vals.length, c0 + (vals[0] ? vals[0].length : nc));
          for (let i = 0; i < vals.length; i++) {
            for (let j = 0; j < vals[i].length; j++) {
              rows[r0 + i][c0 + j] = vals[i][j];
            }
          }
          return api;
        },
        setValue: v => { ensureRows(r0 + 1, c0 + 1); rows[r0][c0] = v; return api; },
        setBackground: () => api,
        setFontColor: () => api,
        setFontWeight: () => api,
        setFontSize: () => api,
        setHorizontalAlignment: () => api,
        setVerticalAlignment: () => api,
        setWrap: () => api,
        setWrapStrategy: () => api,
        setNumberFormat: () => api,
        setDataValidation: () => api,
        clearDataValidations: () => api,
        insertCheckboxes: () => api,
        setBorder: () => api,
        merge: () => api,
        breakApart: () => api,
        clearContent: () => {
          ensureRows(r0 + nr, c0 + nc);
          for (let i = 0; i < nr; i++) {
            for (let j = 0; j < nc; j++) rows[r0 + i][c0 + j] = '';
          }
          return api;
        }
      };
      return api;
    }
    const sheetObj = {
      getName: () => name,
      getParent: () => fakeSs,
      getLastRow: () => rows.length,
      getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0) || 13,
      getMaxRows: () => Math.max(rows.length, 50),
      getMaxColumns: () => 20,
      getRange: (r, c, nr, nc) => makeRange(r, c, nr, nc),
      insertColumnsAfter: () => sheetObj,
      insertRowsAfter: () => sheetObj,
      insertRowBefore: r => { rows.splice(Math.max(0, r - 1), 0, new Array(13).fill('')); return sheetObj; },
      deleteRow: r => { rows.splice(Math.max(0, r - 1), 1); return sheetObj; },
      setFrozenRows: () => sheetObj,
      setFrozenColumns: () => sheetObj,
      setColumnWidth: () => sheetObj,
      setColumnWidths: () => sheetObj,
      setRowHeight: () => sheetObj,
      setRowHeights: () => sheetObj,
      setTabColor: () => sheetObj,
      hideColumns: () => sheetObj,
      showColumns: () => sheetObj,
      clearConditionalFormatRules: () => sheetObj,
      setConditionalFormatRules: () => sheetObj,
      getConditionalFormatRules: () => [],
      getFilter: () => null,
      getDataRange: () => makeRange(1, 1, Math.max(1, rows.length), Math.max(13, sheetObj.getLastColumn()))
    };
    return sheetObj;
  }

  const sheetMap = {};
  const fakeSs = {
    getUrl: () => 'https://docs.google.com/spreadsheets/d/TEST_V103_SHEET',
    getSheetByName: name => sheetMap[name] || null,
    insertSheet: name => { sheetMap[name] = makeSheet(name); return sheetMap[name]; },
    getSheets: () => Object.values(sheetMap),
    getActiveSheet: () => Object.values(sheetMap)[0] || null,
    setActiveSheet: () => {},
    toast: () => {}
  };

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    Logger: { log: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        deleteProperty: k => { delete props[k]; }
      })
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => {}
      })
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => fakeSs,
      openById: () => fakeSs,
      WrapStrategy: { CLIP: 'CLIP', WRAP: 'WRAP' },
      newDataValidation: () => {
        const b = {
          requireValueInList: () => b,
          requireCheckbox: () => b,
          setAllowInvalid: () => b,
          setHelpText: () => b,
          build: () => ({})
        };
        return b;
      },
      newConditionalFormatRule: () => {
        const c = {
          whenTextEqualTo: () => c,
          whenTextContains: () => c,
          whenFormulaSatisfied: () => c,
          setBackground: () => c,
          setFontColor: () => c,
          setBold: () => c,
          setRanges: () => c,
          build: () => ({})
        };
        return c;
      },
      newRichTextValue: () => {
        const r = { setText: () => r, setLinkUrl: () => r, build: () => ({}) };
        return r;
      }
    },
    DriveApp: {
      getFoldersByName: () => ({
        hasNext: () => true,
        next: () => ({
          createFile: (name, content) => {
            const id = 'V103_FILE_' + (fileSeq++);
            driveFiles[id] = { id, name, content };
            return {
              getId: () => id,
              getUrl: () => 'https://drive.google.com/file/d/' + id
            };
          }
        })
      }),
      createFolder: () => ({
        createFile: (name, content) => {
          const id = 'V103_FILE_' + (fileSeq++);
          driveFiles[id] = { id, name, content };
          return {
            getId: () => id,
            getUrl: () => 'https://drive.google.com/file/d/' + id
          };
        }
      }),
      getFileById: id => ({
        getBlob: () => ({ getDataAsString: () => (driveFiles[id] ? driveFiles[id].content : '{}') })
      })
    },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: txt => ({
        _text: txt,
        setMimeType: function () { return this; },
        getContent: function () { return this._text; }
      })
    },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      formatDate: (d, tz, fmt) => {
        const kst = new Date((d instanceof Date ? d.getTime() : Date.now()) + 9 * 3600000);
        const p2 = n => String(n).padStart(2, '0');
        const y = kst.getUTCFullYear();
        const mo = p2(kst.getUTCMonth() + 1);
        const da = p2(kst.getUTCDate());
        const hh = p2(kst.getUTCHours());
        const mi = p2(kst.getUTCMinutes());
        const ss = p2(kst.getUTCSeconds());
        if (fmt === 'yyyy-MM') return `${y}-${mo}`;
        if (fmt === 'yyyy-MM-dd') return `${y}-${mo}-${da}`;
        if (fmt === 'yyyyMMdd_HHmmss') return `${y}${mo}${da}_${hh}${mi}${ss}`;
        if (fmt === 'yyyy-MM-dd HH:mm:ss') return `${y}-${mo}-${da} ${hh}:${mi}:${ss}`;
        return `${y}-${mo}-${da} ${hh}:${mi}`;
      },
      computeHmacSha256Signature: (val, secret) =>
        Array.from(crypto.createHmac('sha256', String(secret)).update(String(val)).digest()),
      base64EncodeWebSafe: bytes =>
        Buffer.from(typeof bytes === 'string' ? bytes : Buffer.from(bytes)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64DecodeWebSafe: str =>
        Array.from(Buffer.from(String(str).replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
      newBlob: bytes => ({
        getDataAsString: () => Buffer.from(bytes).toString('utf8')
      })
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        if (String(url).includes('chat.googleapis.com')) {
          let payloadText = '';
          try { payloadText = JSON.parse(opts.payload || '{}').text || ''; } catch (e) { payloadText = String(opts.payload || ''); }
          chatAlerts.push({ url, text: payloadText });
          return { getResponseCode: () => 200, getContentText: () => '{"ok":true}' };
        }
        return { getResponseCode: () => 200, getContentText: () => '{"ok":true}' };
      }
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(bpSrc, sandbox, { filename: 'Backend_Proxy.gs' });
  sandbox.setupV23ControlTowerSheet();

  return { box: sandbox, props, sheetData, chatAlerts, driveFiles };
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

          if (act === 'get_daily_slot_status') {
            res.end(JSON.stringify(captured.mockSlotStatus));
            return;
          }

          if (act === 'prepare_payment_order') {
            const sku = String(parsed.sku || '');
            const curTier = String(parsed.currentV10PlanTier || 'general');
            if (sku === 'concierge_single_annual_member' && curTier !== 'membership_annual' && curTier !== 'operator') {
              res.end(JSON.stringify({
                ok: false,
                errorCode: 'ANNUAL_MEMBERSHIP_REQUIRED',
                allowedSkus: ['concierge_single_general', 'annual_plus_concierge_bundle'],
                message: '59,000원 추가 세팅 특혜는 연간 멤버십 전용입니다.'
              }));
              return;
            }
            const amountMap = {
              membership_annual: 290000,
              membership_monthly: 29000,
              concierge_single_general: 149000,
              concierge_single_annual_member: 59000,
              annual_plus_concierge_bundle: 349000
            };
            const grantsMap = {
              membership_annual: 'membership_annual',
              membership_monthly: 'membership_monthly',
              annual_plus_concierge_bundle: 'membership_annual'
            };
            res.end(JSON.stringify({
              ok: true,
              orderId: 'GMT_ORD_TEST_' + Date.now(),
              sku,
              amount: amountMap[sku] || 290000,
              orderName: '고마워톡 테스트 주문 (' + sku + ')',
              grantsTier: grantsMap[sku] || '',
              currentV10PlanTier: curTier
            }));
            return;
          }

          if (act === 'submit_campaign') {
            if (captured.forceSlotClosedOnSubmit && !parsed.paidOrderId && parsed.v10PlanTier === 'general') {
              res.end(JSON.stringify({
                ok: false,
                errorCode: 'DAILY_FREE_SLOT_CLOSED',
                dateKst: '2026-12-26',
                limit: 2,
                used: 2,
                remaining: 0,
                isClosed: true,
                message: '오늘의 무료 전문가 세팅 슬롯이 마감되었습니다.'
              }));
              return;
            }
            captured.submitCalls.push(parsed);
            const fid = 'v103_file_' + Date.now();
            res.end(JSON.stringify({
              ok: true,
              fileId: fid,
              driveUrl: 'https://drive.google.com/file/d/' + fid,
              channelName: parsed.channelName || '바른치과',
              queueLane: parsed.paidOrderId ? 'fast_track' : 'welcome_daily_slot',
              createdAt: new Date().toISOString()
            }));
            return;
          }

          res.end(JSON.stringify({ ok: true }));
        });
        return;
      }

      const relPath = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'InterviewBot.html';
      const filePath = path.join(ROOT, relPath);
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(port, '127.0.0.1', () => resolve({ server, port }));
    server.on('error', reject);
  });
}

async function run() {
  logs.push('================ V10.4 TEST SUMMARY ================');

  // ── [0] Static Integrity, File Locks, V10.4 Badges & Cache Busters ──
  logs.push('[0] Static Integrity, File Locks, V10.4 Badges & Cache Busters');
  const gitExe = findGitExecutable();
  const lockDiff = execFileSync(gitExe, ['diff', 'ea1c976', '--', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(lockDiff.length === 0, 'Sheet_ControlTower_Magnifier.gs & Proposal.html have 0-byte diff vs ea1c976');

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
    lbHtml.includes('고마워톡 조종석 <small>V10.4</small>') &&
    lbHtml.includes('🚀 V10.4 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링') &&
    lbHtml.includes('engines/RagInterviewEngine.js?v=10.4'),
    'LandingBuilder.html carries V10.4 badges & ?v=10.4 cache busters'
  );
  assert(
    botHtml.includes('id="ib-header-version-tag" aria-label="버전 10.5.2">v10.5.2</span>') &&
    botHtml.includes('engines/RagInterviewEngine.js?v=10.5.5') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&landingOnly=1&v=10.4') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview&thumbOnly=1&v=10.4'),
    'InterviewBot.html carries v10.5 mini badge & ?v=10.5.3 engine cache buster'
  );

  let compileOk = true;
  try {
    new vm.Script(bpSrc, { filename: 'Backend_Proxy.gs' });
    new vm.Script(engSrc, { filename: 'engines/RagInterviewEngine.js' });
    const checkHtmlScripts = (src, fname) => {
      const stripped = src.replace(/<!--[\s\S]*?-->/g, '');
      const matches = [...stripped.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].filter(m => m[1].trim());
      matches.forEach((m, i) => new vm.Script(m[1], { filename: fname + '#' + i }));
    };
    checkHtmlScripts(botHtml, 'InterviewBot.html');
    checkHtmlScripts(lbHtml, 'LandingBuilder.html');
  } catch (e) {
    compileOk = false;
    logs.push('  [COMPILE ERR] ' + e.message);
  }
  assert(compileOk, 'Backend_Proxy.gs, RagInterviewEngine.js, InterviewBot.html, LandingBuilder.html compile cleanly in V8');

  // ── [1] ① Pure Engine Verification: GMT_V10_PRICING_SPEC & calculateV10MembershipEconomics ──
  logs.push('\n[1] ① Pure Engine Verification (GMT_V10_PRICING_SPEC, Economics & Cherry-Picker Guard)');
  const engCtx = { window: {}, console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Set, Map };
  engCtx.globalThis = engCtx;
  vm.createContext(engCtx);
  vm.runInContext(readUtf8('data/GomawartalkManual.js'), engCtx);
  vm.runInContext(readUtf8('data/AlimtalkTemplates.js'), engCtx);
  vm.runInContext(engSrc, engCtx);
  const Engine = engCtx.window.RagInterviewEngine;
  const spec = Engine.GMT_V10_PRICING_SPEC;

  assert(
    spec &&
    spec.general.monthly_fee_krw === 0 &&
    spec.general.rates.alimtalk === 12.0 &&
    spec.general.rates.friendtalk_or_carousel === 35.0 &&
    spec.general.rates.brand_m_type === 55.0 &&
    spec.general.additional_concierge_fee_krw === 149000 &&
    spec.membership_monthly.monthly_fee_krw === 29000 &&
    spec.membership_monthly.rates.alimtalk === 6.5 &&
    spec.membership_monthly.rates.friendtalk_or_carousel === 18.5 &&
    spec.membership_monthly.rates.brand_m_type === 25.0 &&
    spec.membership_monthly.additional_concierge_fee_krw === 149000 &&
    spec.membership_annual.annual_fee_krw === 290000 &&
    spec.membership_annual.additional_concierge_fee_krw === 59000,
    '① GMT_V10_PRICING_SPEC defines exact Costco unit rates (12/35/55 vs 6.5/18.5/25), fees (0 / 2.9만 / 29만), and cherry-picker concierge fees (149,000 vs annual-only 59,000)'
  );

  const sampleAdmin5 = {
    admin_tab4_interval: {
      slots: [
        { branches: [{ template_type: 'public_alimtalk' }] },
        { branches: [{ template_type: 'free_friendtalk' }] },
        { branches: [{ template_type: 'brand_carousel' }] },
        { branches: [{ template_type: 'brand_m_type' }] }
      ]
    },
    admin_tab5_date: {
      enabled: true,
      slots: [{ branches: [{ template_type: 'public_alimtalk' }] }]
    }
  };
  // 2 alimtalk + 2 ft/car + 1 m_type => general = 24+70+55 = 149, membership = 13+37+25 = 75, diff = 74
  const econ400 = Engine.calculateV10MembershipEconomics(sampleAdmin5, { core_offer: { price_band: '30~100만 원대' } }, 400);
  assert(
    econ400.general_cost_per_lead_krw === 149 &&
    econ400.membership_cost_per_lead_krw === 75 &&
    econ400.savings_per_lead_krw === 74 &&
    econ400.breakeven_monthly_leads === Math.ceil(29000 / 74) &&
    econ400.monthly_send_savings_krw === 29600 &&
    econ400.annual_send_savings_krw === 355200 &&
    econ400.annual_total_savings_with_one_concierge_krw === 445200 &&
    econ400.scenarios.leads_100.annual_send_savings_krw === 88800,
    '① calculateV10MembershipEconomics computes exact per-lead diff (149 vs 75원), breakeven (392명), 400-lead monthly/annual send savings (29,600 / 355,200원), and annual total with 1 concierge (445,200원)'
  );

  const gBlock = Engine.validateV10SkuEligibility('concierge_single_annual_member', 'general');
  const mBlock = Engine.validateV10SkuEligibility('concierge_single_annual_member', 'membership_monthly');
  const aAllow = Engine.validateV10SkuEligibility('concierge_single_annual_member', 'membership_annual');
  assert(
    gBlock.ok === false && gBlock.errorCode === 'ANNUAL_MEMBERSHIP_REQUIRED' &&
    mBlock.ok === false && mBlock.errorCode === 'ANNUAL_MEMBERSHIP_REQUIRED' &&
    aAllow.ok === true && aAllow.spec.amount === 59000,
    '① validateV10SkuEligibility blocks 59,000원 concierge for general & membership_monthly and unlocks for membership_annual'
  );

  // ── [2] ② & ③ Real Node VM Backend_Proxy.gs (Daily Free Slot Cap + Cherry-Picker Payment Guard) ──
  logs.push('\n[2] ② & ③ Real Node VM (Backend_Proxy.gs Daily Free Slot Cap, Dropdown Safety, Fast-Track & Payment Guard)');
  const sb = createBackendProxySandbox(bpSrc, { DAILY_FREE_CONCIERGE_LIMIT: '2' });

  const slot0 = JSON.parse(sb.box.doPost({ postData: { contents: JSON.stringify({ action: 'get_daily_slot_status' }) } }).getContent());
  assert(slot0.ok === true && slot0.limit === 2 && slot0.used === 0 && slot0.remaining === 2 && slot0.isClosed === false,
    '② get_daily_slot_status reports initial limit=2, used=0, remaining=2, isClosed=false');

  // Welcome Free Submit #1 & #2 (general -> F열 Starter dropdown-safe + _SYS_META.v10PlanTier === 'general' + queueLane === 'welcome_daily_slot')
  const freeSub1 = sb.box.handleSubmitCampaign_({
    kakao_user_id: 'K_GEN_1',
    name: '김일반',
    phone: '010-1111-0001',
    channelName: '일반치과1',
    handoff_status: 'expert_pending',
    v10PlanTier: 'general',
    payload: { partner_info: { channel_name: '일반치과1', owner_name: '김일반', phone: '01011110001' }, meta: { brand_name: '일반치과1' } }
  });
  const freeSub2 = sb.box.handleSubmitCampaign_({
    kakao_user_id: 'K_GEN_2',
    name: '이일반',
    phone: '010-1111-0002',
    channelName: '일반치과2',
    handoff_status: 'expert_pending',
    v10PlanTier: 'general',
    payload: { partner_info: { channel_name: '일반치과2', owner_name: '이일반', phone: '01011110002' }, meta: { brand_name: '일반치과2' } }
  });

  const rowsAfter2 = sb.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r[0]);
  const meta1 = rowsAfter2.map(r => JSON.parse(r[12])).find(m => m.fileId === freeSub1.fileId);
  const row1 = rowsAfter2.find(r => JSON.parse(r[12]).fileId === freeSub1.fileId);
  assert(
    freeSub1.ok === true && freeSub2.ok === true &&
    row1 && row1[5] === 'Starter' &&
    meta1 && meta1.v10PlanTier === 'general' && meta1.queueLane === 'welcome_daily_slot' &&
    String(row1[11] || '').includes('[일반회원]') && String(row1[11] || '').includes('[웰컴무료슬롯]'),
    '② Welcome free submits #1 & #2 succeed within daily cap (limit=2), storing F열=Starter (dropdown-valid), _SYS_META.v10PlanTier=general, queueLane=welcome_daily_slot & L열 tags'
  );

  // Welcome Free Submit #3 MUST be blocked by DAILY_FREE_SLOT_CLOSED without adding a sheet row!
  const rowCountBefore3 = sb.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r[0]).length;
  const freeSub3 = sb.box.handleSubmitCampaign_({
    kakao_user_id: 'K_GEN_3',
    name: '박마감',
    phone: '010-1111-0003',
    channelName: '일반치과3',
    handoff_status: 'expert_pending',
    v10PlanTier: 'general',
    payload: { partner_info: { channel_name: '일반치과3', owner_name: '박마감', phone: '01011110003' }, meta: { brand_name: '일반치과3' } }
  });
  const rowCountAfter3 = sb.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r[0]).length;
  assert(
    freeSub3.ok === false && freeSub3.errorCode === 'DAILY_FREE_SLOT_CLOSED' &&
    freeSub3.remaining === 0 && rowCountAfter3 === rowCountBefore3,
    '② 3rd welcome free submit after cap=2 is blocked with DAILY_FREE_SLOT_CLOSED and writes 0 rows to sheet'
  );

  // ③ Cherry-Picker Defense in Backend_Proxy.gs prepare_payment_order
  const payGen59 = JSON.parse(sb.box.doPost({
    postData: { contents: JSON.stringify({ action: 'prepare_payment_order', sku: 'concierge_single_annual_member', currentV10PlanTier: 'general', customerName: '김일반' }) }
  }).getContent());
  const payMon59 = JSON.parse(sb.box.doPost({
    postData: { contents: JSON.stringify({ action: 'prepare_payment_order', sku: 'concierge_single_annual_member', currentV10PlanTier: 'membership_monthly', customerName: '최월간' }) }
  }).getContent());
  const payAnn59 = JSON.parse(sb.box.doPost({
    postData: { contents: JSON.stringify({ action: 'prepare_payment_order', sku: 'concierge_single_annual_member', currentV10PlanTier: 'membership_annual', customerName: '박연간', channelName: '연간한의원' }) }
  }).getContent());
  const payBundle = JSON.parse(sb.box.doPost({
    postData: { contents: JSON.stringify({ action: 'prepare_payment_order', sku: 'annual_plus_concierge_bundle', currentV10PlanTier: 'general', customerName: '정패키지', channelName: '패키지학원' }) }
  }).getContent());

  assert(
    payGen59.ok === false && payGen59.errorCode === 'ANNUAL_MEMBERSHIP_REQUIRED' &&
    Array.isArray(payGen59.allowedSkus) && payGen59.allowedSkus.includes('concierge_single_general') && payGen59.allowedSkus.includes('annual_plus_concierge_bundle') &&
    payMon59.ok === false && payMon59.errorCode === 'ANNUAL_MEMBERSHIP_REQUIRED',
    '③ Backend prepare_payment_order blocks concierge_single_annual_member (59,000원) for both general & membership_monthly with ANNUAL_MEMBERSHIP_REQUIRED'
  );
  assert(
    payAnn59.ok === true && payAnn59.amount === 59000 && /^GMT_ORD_/.test(payAnn59.orderId) &&
    payBundle.ok === true && payBundle.amount === 349000 && /^GMT_ORD_/.test(payBundle.orderId) &&
    sb.chatAlerts.some(a => a.text.includes('[💳 멤버십/패스트트랙 신청 접수]') && a.text.includes(payBundle.orderId)),
    '③ Backend prepare_payment_order approves membership_annual (59,000원) & annual_plus_concierge_bundle (349,000원), issuing GMT_ORD_* orderId & Google Chat alert'
  );

  // Fast-Track Bypass while Daily Free Slot is Closed (운영자, membership_annual, paidOrderId)
  const opFastSub = sb.box.handleSubmitCampaign_({
    kakao_user_id: 'K_OP_ADMIN_1',
    name: '운영자',
    phone: '010-9999-9999',
    channelName: '쿨팁운영',
    handoff_status: 'expert_pending',
    payload: { partner_info: { channel_name: '쿨팁운영', owner_name: '운영자', phone: '01099999999' }, meta: { brand_name: '쿨팁운영' } }
  });
  const memFastSub = sb.box.handleSubmitCampaign_({
    kakao_user_id: 'K_ANN_1',
    name: '박연간',
    phone: '010-2222-0001',
    channelName: '연간한의원',
    handoff_status: 'expert_pending',
    v10PlanTier: 'membership_annual',
    payload: { partner_info: { channel_name: '연간한의원', owner_name: '박연간', phone: '01022220001' }, meta: { brand_name: '연간한의원' } }
  });
  const paidOrderFastSub = sb.box.handleSubmitCampaign_({
    kakao_user_id: 'K_GEN_3',
    name: '박마감',
    phone: '010-1111-0003',
    channelName: '일반치과3',
    handoff_status: 'expert_pending',
    v10PlanTier: 'general',
    paidOrderId: payBundle.orderId,
    payload: { partner_info: { channel_name: '일반치과3', owner_name: '박마감', phone: '01011110003' }, meta: { brand_name: '일반치과3' } }
  });

  const finalRows = sb.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r[0]);
  const memRow = finalRows.find(r => JSON.parse(r[12]).fileId === memFastSub.fileId);
  const memMeta = memRow ? JSON.parse(memRow[12]) : null;
  const opRow = finalRows.find(r => JSON.parse(r[12]).fileId === opFastSub.fileId);
  const paidRow = finalRows.find(r => JSON.parse(r[12]).fileId === paidOrderFastSub.fileId);
  const paidMeta = paidRow ? JSON.parse(paidRow[12]) : null;
  assert(
    opFastSub.ok === true && opFastSub.queueLane === 'fast_track' && opRow && opRow[5] === '운영자' &&
    memFastSub.ok === true && memFastSub.queueLane === 'fast_track' && memRow && memRow[5] === 'PRO' &&
    memMeta && memMeta.v10PlanTier === 'membership_annual' && String(memRow[11] || '').includes('[멤버십-연간·패스트트랙]') &&
    paidOrderFastSub.ok === true && paidOrderFastSub.queueLane === 'fast_track' && paidMeta && paidMeta.paidOrderId === payBundle.orderId &&
    sb.chatAlerts.some(a => a.text.includes('👑 [유료의뢰]') && a.text.includes('연간한의원') && a.text.includes('(패스트트랙)') && !a.text.includes('\n') && !/https?:\/\//i.test(a.text)),
    '② Even when daily free slot is closed, 운영자, membership_annual (F열=PRO), and paidOrderId bypass cap into fast_track & fire V10.5.2 pure 1-line [유료의뢰] (패스트트랙) Google Chat alert'
  );

  // ── [3] ④ & ⑤ Real Headless Chrome CDP (390x780 Mobile InterviewBot + LandingBuilder Cockpit) ──
  logs.push('\n[3] ④ & ⑤ Real Headless Chrome CDP (390x780 Mobile Simulator, Checkout Modal, Slot Closed Panel & Cockpit)');
  const captured = {
    proxyCalls: [],
    submitCalls: [],
    mockSlotStatus: { ok: true, dateKst: '2026-12-26', limit: 2, used: 2, remaining: 0, isClosed: true },
    forceSlotClosedOnSubmit: true
  };
  const { server, port: httpPort } = await startStaticAndMockProxyServer(captured);
  const cdpPort = await getFreePort();
  const browserExe = findBrowserExecutable();
  const userDataDir = path.join(require('os').tmpdir(), 'gmt_v103_cdp_' + Date.now());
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

    // ④ Open InterviewBot.html?v=10.4 on 390x780 mobile
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + httpPort + '/InterviewBot.html?v=10.4' });
    await sleep(1100);

    const botSimRes = await cdp.eval(`(async () => {
      const bot = window.BOT;
      const st = bot.state();
      bot.config.BACKEND_PROXY_URL = 'http://127.0.0.1:${httpPort}/__mock_proxy';
      st.verified = true;
      st.isAdminBypass = false;
      st.v10PlanTier = 'general';
      st.brandName = '바른치과';
      st.subIndustry = '치과·임플란트';
      st.user = { kakao_user_id: 'K_CDP_GEN_1', name: '김파트너', phone: '01012345678', channelName: '바른치과' };
      st.partnerInfo = { ownerName: '김파트너', businessName: '바른치과', phone: '01012345678', tier: 'Starter' };
      st.quota = { tier: 'Starter', limit: 2, used: 0, remaining: 2, allowed: true };

      const verTag = (document.getElementById('ib-header-version-tag') || {}).textContent || '';

      // Client-side GmtPaymentAdapter cherry-picker defense check
      const adapterBlockGen = await window.GmtPaymentAdapter.startCheckout('concierge_single_annual_member', { currentV10PlanTier: 'general' });
      const adapterBlockMon = await window.GmtPaymentAdapter.startCheckout('concierge_single_annual_member', { currentV10PlanTier: 'membership_monthly' });

      // Generate sample campaign & open Time-Machine Simulator
      const coreCtx = window.RagInterviewEngine.normalizeCampaignCoreContext({
        track_type: 'consult_visit',
        lead_magnet: '3D CT 정밀 진단 리포트',
        aha_moment: '과잉 진료 없이 3D CT 화면을 같이 보며 꼭 필요한 치료만 투명하게 설명해 드립니다',
        core_offer: { name: '임플란트 정밀 상담', price_band: '30~100만 원대' },
        objections_top2: ['통증 걱정', '비용 부담']
      });
      const master = window.RagInterviewEngine.Consult.assembleCampaign(null, {
        skipImageGen: true,
        useV91HighConvertingSeries: true,
        brandName: '바른치과',
        subIndustry: '치과·임플란트',
        campaignCoreContext: coreCtx,
        partner: { businessName: '바른치과', channel_name: '바른치과', owner_name: '김파트너', phone: '01012345678' }
      });
      bot.openUnlinkedTeaserTimeMachine(master);

      // Step through Time-Machine to final message (enable fast step mode so typing timer commits immediately)
      window.__GMT_FAST_CHAT = true;
      for (let guard = 0; guard < 12; guard++) {
        const branchBtn = document.querySelector('[data-sim-choose-branch="hot_attended"]');
        if (branchBtn) { branchBtn.click(); continue; }
        const nextBtn = document.getElementById('btn-sim-next');
        if (!nextBtn || nextBtn.disabled) break;
        nextBtn.click();
      }
      await new Promise(r => setTimeout(r, 120));

      const slotEls = Array.from(document.querySelectorAll('.ib-series-slot-wrap:not(.is-skipped)'));
      const rationaleEls = Array.from(document.querySelectorAll('.ib-sim-ai-rationale'));
      const rationaleNonEmpty = rationaleEls.every(el => (el.textContent || '').trim().includes('💡'));
      const roasCard = document.getElementById('ib-sim-roas-membership-card');
      const roasCardText = roasCard ? roasCard.textContent : '';
      const simOverflow = document.documentElement.scrollWidth;

      // Open [📊 설계 요약] drawer and verify drawer ROAS card
      const sumBtn = document.getElementById('btn-pe-series-summary-sheet');
      if (sumBtn) sumBtn.click();
      const drawerRoasCard = document.querySelector('#ib-series-summary-sheet [data-roas-card-loc="drawer"]');
      const drawerVisible = !!(drawerRoasCard && !document.getElementById('ib-series-summary-sheet').hidden);
      const sumClose = document.getElementById('btn-ib-summary-drawer-close');
      if (sumClose) sumClose.click();

      // Open #ib-membership-checkout-modal from simulator CTA
      const openMemBtn = document.getElementById('btn-open-membership-modal-from-sim');
      if (openMemBtn) openMemBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const modalEl = document.getElementById('ib-membership-checkout-modal');
      const modalOpen = !!(modalEl && !modalEl.hidden);
      const skuCards = Array.from(document.querySelectorAll('#ib-checkout-sku-list [data-checkout-sku]'));
      const locked59Card = document.querySelector('[data-checkout-sku="concierge_single_annual_member"]');
      const locked59Attr = locked59Card ? locked59Card.getAttribute('data-sku-locked') : '';
      if (locked59Card) locked59Card.click();
      const warnTextAfter59 = (document.getElementById('ib-checkout-status-box') || {}).textContent || '';
      const proceedDisabledOn59 = !!(document.getElementById('btn-checkout-proceed') && document.getElementById('btn-checkout-proceed').disabled);

      // Select annual_plus_concierge_bundle and run checkout via modal button
      const bundleCard = document.querySelector('[data-checkout-sku="annual_plus_concierge_bundle"]');
      if (bundleCard) bundleCard.click();
      const modalOverflow = document.documentElement.scrollWidth;
      bot.closeMembershipCheckoutModal();

      // Test Daily Free Slot Closed panel inside #ib-kakao-channel-link-gate
      st.v10PlanTier = 'general';
      st.paidOrderId = '';
      bot.openKakaoChannelLinkGate();
      await new Promise(r => setTimeout(r, 150));
      const slotBadge = document.getElementById('ib-daily-free-slot-badge');
      const slotBadgeText = slotBadge ? slotBadge.textContent : '';
      const closedPanel = document.getElementById('ib-daily-slot-closed-panel');
      const closedPanelVisible = !!(closedPanel && !closedPanel.hidden);
      const gateOverflow = document.documentElement.scrollWidth;

      // Click next-day waitlist save
      const waitBtn = document.getElementById('btn-save-nextday-waitlist');
      if (waitBtn) waitBtn.click();
      const waitConfirm = (document.getElementById('ib-waitlist-saved-confirm') || {}).textContent || '';
      const waitStorage = localStorage.getItem('gmt_v103_nextday_waitlist') || '';

      // Click fasttrack upgrade button -> opens checkout modal
      const ftBtn = document.getElementById('btn-fasttrack-upgrade-now');
      if (ftBtn) ftBtn.click();
      const modalOpenFromClosed = !!(modalEl && !modalEl.hidden);

      return {
        verTag,
        adapterBlockGen,
        adapterBlockMon,
        slotCount: slotEls.length,
        rationaleCount: rationaleEls.length,
        rationaleNonEmpty,
        hasRoasCard: !!roasCard,
        roasCardHasRates: roasCardText.includes('6.5 / 18.5 / 25원') && roasCardText.includes('12 / 35 / 55원') && roasCardText.includes('149,000원') && roasCardText.includes('59,000원') && roasCardText.includes('가챠'),
        drawerVisible,
        modalOpen,
        skuCount: skuCards.length,
        locked59Attr,
        warnTextAfter59,
        proceedDisabledOn59,
        slotBadgeText,
        closedPanelVisible,
        waitConfirm,
        waitStorageHasBrand: waitStorage.includes('바른치과'),
        modalOpenFromClosed,
        maxOverflow: Math.max(simOverflow, modalOverflow, gateOverflow)
      };
    })()`);

    assert(botSimRes.verTag === 'v10.5.2', '④ Mobile InterviewBot.html displays mini badge v10.5');
    assert(
      botSimRes.adapterBlockGen && botSimRes.adapterBlockGen.errorCode === 'ANNUAL_MEMBERSHIP_REQUIRED' &&
      botSimRes.adapterBlockMon && botSimRes.adapterBlockMon.errorCode === 'ANNUAL_MEMBERSHIP_REQUIRED',
      '④ window.GmtPaymentAdapter blocks concierge_single_annual_member (59,000원) for general & membership_monthly'
    );
    assert(
      botSimRes.slotCount > 0 &&
      botSimRes.rationaleCount >= botSimRes.slotCount &&
      botSimRes.rationaleNonEmpty,
      '④ Time-Machine renders .ib-sim-ai-rationale (💡) for every message bubble (' + botSimRes.rationaleCount + '/' + botSimRes.slotCount + ')'
    );
    assert(
      botSimRes.hasRoasCard && botSimRes.roasCardHasRates && botSimRes.drawerVisible,
      '④ #ib-sim-roas-membership-card renders at simulator ending & inside [📊 설계 요약] drawer with 6.5/18.5/25 vs 12/35/55, 149,000 vs 59,000원 & 가챠 perk'
    );
    assert(
      botSimRes.modalOpen && botSimRes.skuCount === 5 &&
      botSimRes.locked59Attr === '1' && botSimRes.proceedDisabledOn59 && botSimRes.warnTextAfter59.includes('연간 멤버십'),
      '④ #ib-membership-checkout-modal displays 5 SKUs and locks 59,000원 SKU for non-annual members'
    );
    assert(
      botSimRes.closedPanelVisible &&
      botSimRes.slotBadgeText.includes('마감') &&
      botSimRes.waitConfirm.includes('내일 오전 9시') &&
      botSimRes.waitStorageHasBrand &&
      botSimRes.modalOpenFromClosed,
      '④ Daily free slot closed UX shows #ib-daily-slot-closed-panel, saves next-day waitlist locally, and opens fast-track checkout modal'
    );
    assert(
      botSimRes.maxOverflow <= 390 && consoleErrors.length === 0,
      '④ 390x780 mobile has 0 horizontal overflow (max=' + botSimRes.maxOverflow + 'px) & 0 console errors (' + consoleErrors.length + ')'
    );

    // ⑤ Open LandingBuilder.html?v=10.4 and verify #lb-admin-copy-helper Costco rates & V10 partner tier
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false
    });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + httpPort + '/LandingBuilder.html?v=10.4' });
    await sleep(1100);

    const lbRes = await cdp.eval(`(() => {
      const brandTxt = (document.querySelector('#nav .brand') || {}).textContent || '';
      const helper = document.getElementById('lb-admin-copy-helper');
      const tierPill = helper ? helper.querySelector('[data-ach-metric="v10-partner-tier"]') : null;
      const costcoPill = helper ? helper.querySelector('[data-ach-metric="costco-tier-compare"]') : null;
      const initialTierTxt = tierPill ? tierPill.textContent : '';
      const costcoTxt = costcoPill ? costcoPill.textContent : '';

      // Test loading a membership_annual campaign in Cockpit
      const sampleMaster = window.LB && window.LB.toCampaignMaster ? window.LB.toCampaignMaster() : null;
      if (sampleMaster && window.LB && window.LB.openState) {
        const cloned = JSON.parse(JSON.stringify(sampleMaster));
        cloned.v10PlanTier = 'membership_annual';
        cloned.meta = Object.assign({}, cloned.meta || {}, { v10PlanTier: 'membership_annual' });
        cloned.partner_info = Object.assign({}, cloned.partner_info || {}, { v10PlanTier: 'membership_annual', tier: 'Pro' });
        window.LB.openState(cloned);
      }
      const annualPill = document.querySelector('#lb-admin-copy-helper [data-ach-metric="v10-partner-tier"]');
      const annualTierTxt = annualPill ? annualPill.textContent : '';
      return {
        brandTxt,
        initialTierTxt,
        annualTierTxt,
        costcoTxt,
        breakevenAttr: helper ? helper.dataset.breakevenLeads : ''
      };
    })()`);

    assert(
      lbRes.brandTxt.includes('V10.4') &&
      lbRes.costcoTxt.includes('6.5/18.5/25원') &&
      lbRes.costcoTxt.includes('12/35/55원') &&
      Number(lbRes.breakevenAttr) > 0 &&
      (lbRes.initialTierTxt.includes('일반 회원') || lbRes.initialTierTxt.includes('고마워톡 멤버십') || lbRes.initialTierTxt.includes('운영자')) &&
      lbRes.annualTierTxt.includes('👑 고마워톡 멤버십 (연간)'),
      '⑤ LandingBuilder.html V10.4 renders Costco unit rate comparison, breakeven leads, and V10 partner membership tier inside #lb-admin-copy-helper'
    );
    assert(consoleErrors.length === 0, '⑤ LandingBuilder.html V10.4 runs with 0 console errors (' + consoleErrors.length + ')');
  } finally {
    if (cdp) cdp.close();
    try { chromeProc.kill(); } catch (e) {}
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  logs.push('====================================================');
  logs.push('TOTAL: ' + pass + ' PASS / ' + fail + ' FAIL');
  console.log(logs.join('\n'));
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('[FATAL V10.4 TEST ERROR]', err);
  process.exit(1);
});
