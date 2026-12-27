'use strict';

/**
 * tests/helpers/test_runtime.js
 * Shared lightweight test harness for the 7 active domain suites:
 * - Assertion & reporter utility
 * - Zero-dependency Headless Chrome/Edge CDP client (temp profiles live in os.tmpdir())
 * - Local static + mock proxy HTTP server
 * - Realistic GAS Node VM sandbox (Backend_Proxy.gs + Sheet_ControlTower_Magnifier.gs)
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const vm = require('vm');
const crypto = require('crypto');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');

function readUtf8(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function createSuite(title) {
  let pass = 0;
  let fail = 0;
  const logs = ['================ ' + title + ' ================'];
  return {
    section(label) {
      logs.push('\n' + label);
    },
    assert(cond, msg) {
      if (cond) {
        pass++;
        logs.push('  [PASS] ' + msg);
      } else {
        fail++;
        logs.push('  [FAIL] ' + msg);
      }
      return !!cond;
    },
    summary() {
      return { pass, fail, logs };
    },
    finish() {
      console.log(logs.join('\n'));
      console.log('\nRESULT: ' + pass + ' PASS / ' + fail + ' FAIL');
      process.exit(fail > 0 ? 1 : 0);
    }
  };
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
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
    s.on('error', reject);
  });
}

function httpGetJson(urlStr) {
  return new Promise((resolve, reject) => {
    http.get(urlStr, res => {
      let data = '';
      res.on('data', ch => { data += ch; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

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
          'Sec-WebSocket-Version': '13',
          'Sec-WebSocket-Key': key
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
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        off = 10;
      }
      const maskBytes = masked ? 4 : 0;
      if (this.buf.length < off + maskBytes + len) return;
      let payload = this.buf.slice(off + maskBytes, off + maskBytes + len);
      if (masked) {
        const m = this.buf.slice(off, off + 4);
        payload = Buffer.from(payload);
        for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3];
      }
      this.buf = this.buf.slice(off + maskBytes + len);
      if (opcode === 0x8) { try { this.socket.end(); } catch (e) {} return; }
      if (opcode === 0x9) { this._sendRaw(0xA, payload); continue; }
      if (opcode === 0x1) {
        let msg = null;
        try { msg = JSON.parse(payload.toString('utf8')); } catch (e) {}
        if (!msg) continue;
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else p.resolve(msg.result);
        } else if (msg.method && this.listeners.has(msg.method)) {
          for (const fn of this.listeners.get(msg.method)) {
            try { fn(msg.params); } catch (e) {}
          }
        }
      }
    }
  }
  _sendRaw(opcode, buf) {
    const mask = crypto.randomBytes(4);
    let header;
    if (buf.length < 126) {
      header = Buffer.from([0x80 | opcode, 0x80 | buf.length]);
    } else if (buf.length < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(buf.length, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(buf.length), 2);
    }
    const masked = Buffer.alloc(buf.length);
    for (let i = 0; i < buf.length; i++) masked[i] = buf[i] ^ mask[i & 3];
    this.socket.write(Buffer.concat([header, mask, masked]));
  }
  send(method, params) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      const data = Buffer.from(JSON.stringify({ id, method, params: params || {} }), 'utf8');
      this._sendRaw(0x1, data);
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
  async evalAsync(body) {
    return this.eval('(async () => { ' + body + ' })()');
  }
  close() {
    try { if (this.socket) this.socket.destroy(); } catch (e) {}
  }
}

async function launchHeadlessBrowser(opts) {
  const options = opts || {};
  const cdpPort = await getFreePort();
  const userDataDir = path.join(os.tmpdir(), 'gmt_suite_cdp_' + process.pid + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));
  const browserExe = findBrowserExecutable();
  const width = options.width || 390;
  const height = options.height || 780;

  const proc = spawn(browserExe, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--remote-debugging-port=' + cdpPort,
    '--window-size=' + width + ',' + height,
    '--user-data-dir=' + userDataDir,
    'about:blank'
  ], { stdio: 'ignore' });

  let targets = null;
  for (let i = 0; i < 60; i++) {
    try {
      targets = await httpGetJson('http://127.0.0.1:' + cdpPort + '/json');
      if (Array.isArray(targets) && targets.some(t => t.type === 'page' && t.webSocketDebuggerUrl)) break;
    } catch (e) {}
    await sleep(150);
  }
  const pageTarget = targets && targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
  if (!pageTarget) {
    try { proc.kill(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
    throw new Error('Headless browser CDP page target not found');
  }

  const cdp = new MinimalCdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('DOM.enable');

  const consoleErrors = [];
  cdp.on('Runtime.exceptionThrown', p => {
    const det = p && p.exceptionDetails;
    consoleErrors.push(det ? (det.text + ': ' + ((det.exception && det.exception.description) || '')) : 'Runtime.exceptionThrown');
  });

  async function close() {
    try { cdp.close(); } catch (e) {}
    try { proc.kill(); } catch (e) {}
    await sleep(120);
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  return { proc, cdp, consoleErrors, close };
}

function createStaticAndProxyServer(proxyHandler) {
  const mimeMap = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml'
  };

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, 'http://127.0.0.1');
    if (reqUrl.pathname === '/mock-proxy' || reqUrl.pathname === '/__gas_proxy') {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Methods': 'POST,GET,OPTIONS'
        });
        res.end();
        return;
      }
      if (req.method === 'GET') {
        const params = Object.fromEntries(reqUrl.searchParams.entries());
        Promise.resolve(proxyHandler ? proxyHandler({ method: 'GET', params, body: null, req, res }) : { ok: true })
          .then(out => {
            if (res.writableEnded) return;
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
            res.end(JSON.stringify(out === undefined ? { ok: true } : out));
          })
          .catch(err => {
            if (res.writableEnded) return;
            res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
            res.end(JSON.stringify({ ok: false, error: String(err && err.message || err) }));
          });
        return;
      }
      let rawBody = '';
      req.on('data', ch => { rawBody += ch; });
      req.on('end', () => {
        let body = {};
        try { body = JSON.parse(rawBody || '{}'); } catch (e) {}
        Promise.resolve(proxyHandler ? proxyHandler({ method: 'POST', params: {}, body, req, res }) : { ok: true })
          .then(out => {
            if (res.writableEnded) return;
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
            res.end(JSON.stringify(out === undefined ? { ok: true } : out));
          })
          .catch(err => {
            if (res.writableEnded) return;
            res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
            res.end(JSON.stringify({ ok: false, error: String(err && err.message || err) }));
          });
      });
      return;
    }

    let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
    if (!relPath) relPath = 'InterviewBot.html';
    const fullPath = path.resolve(ROOT, relPath);
    if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': mimeMap[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(fullPath).pipe(res);
  });

  return server;
}

function gasStringToBytes(str, charset, strictCharset) {
  const s = String(str);
  if (!strictCharset || charset === 'UTF_8' || charset === 'UTF-8') {
    return Buffer.from(s, 'utf8');
  }
  // Simulates Apps Script default ISO-8859-1 corruption when Charset.UTF_8 is omitted
  const out = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    out.push(cp <= 0x7f ? cp : 0x3f);
  }
  return Buffer.from(out);
}

function createGasSandbox(opts) {
  const options = opts || {};
  const bpSrc = options.backendSrc || readUtf8('Backend_Proxy.gs');
  const magSrc = options.loadMagnifier ? (options.magnifierSrc || readUtf8('Sheet_ControlTower_Magnifier.gs')) : '';
  const strictCharset = !!options.strictCharset;

  const props = Object.assign({
    SPREADSHEET_ID: 'MOCK_SS_ACTIVE_SUITE',
    USER_TOKEN_SECRET: 'ACTIVE_SUITE_TOKEN_SECRET',
    TOKEN_SIGNING_SECRET: 'ACTIVE_SUITE_TOKEN_SECRET',
    GEMINI_API_KEY: 'MOCK_TEST_KEY_ONLY',
    GOOGLE_CHAT_WEBHOOK_URL: 'https://chat.googleapis.com/v1/spaces/TEST/messages?key=k&token=t',
    INTERVIEW_BOT_URL: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html',
    PARTNER_BOT_URL: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html',
    BUILDER_URL: 'https://gomawartalk.com/LandingBuilder.html',
    DAILY_FREE_CONCIERGE_LIMIT: '3'
  }, options.scriptProps || {});

  const sheetData = {};
  const sheetOrder = [];
  const hiddenRowsBySheet = {};
  const sheetMeta = {};
  const driveFiles = {};
  const kakaoProfileMap = Object.assign({}, options.kakaoProfileMap || {});
  const webhookCalls = [];
  const fetchCalls = [];
  const menuItems = [];
  const cacheMap = {};
  let driveSeq = 1;

  function ensureMeta(name) {
    if (!sheetMeta[name]) {
      sheetMeta[name] = { frozenRows: 0, frozenColumns: 0, hiddenCols: {}, rowHeights: {}, validations: {}, colWidths: {}, condRules: [] };
    }
    if (!hiddenRowsBySheet[name]) hiddenRowsBySheet[name] = new Set();
    return sheetMeta[name];
  }

  function formatKst(dateObj, fmt) {
    const d = (dateObj instanceof Date && !isNaN(dateObj.getTime())) ? dateObj : new Date();
    const kst = new Date(d.getTime() + 9 * 3600000);
    const p2 = n => String(n).padStart(2, '0');
    const yyyy = String(kst.getUTCFullYear());
    const MM = p2(kst.getUTCMonth() + 1);
    const dd = p2(kst.getUTCDate());
    const HH = p2(kst.getUTCHours());
    const mm = p2(kst.getUTCMinutes());
    const ss = p2(kst.getUTCSeconds());
    return String(fmt || 'yyyy-MM-dd HH:mm')
      .replace(/yyyy/g, yyyy)
      .replace(/MM/g, MM)
      .replace(/dd/g, dd)
      .replace(/HH/g, HH)
      .replace(/mm/g, mm)
      .replace(/ss/g, ss);
  }

  function makeSheet(name) {
    if (!sheetData[name]) {
      sheetData[name] = [];
      sheetOrder.push(name);
    }
    const meta = ensureMeta(name);
    const sh = {
      getName: () => name,
      getParent: () => ss,
      getLastRow: () => {
        const rows = sheetData[name];
        for (let i = rows.length - 1; i >= 0; i--) {
          if (rows[i] && rows[i].some(v => v !== '' && v !== null && v !== undefined)) return i + 1;
        }
        return 0;
      },
      getLastColumn: () => {
        let maxC = 0;
        sheetData[name].forEach(r => { if (r && r.length > maxC) maxC = r.length; });
        return maxC;
      },
      getMaxRows: () => Math.max(1000, sheetData[name].length + 50),
      getMaxColumns: () => Math.max(15, sh.getLastColumn()),
      insertRowsAfter: () => sh,
      insertRowBefore: (r) => { sheetData[name].splice(Math.max(0, r - 1), 0, []); return sh; },
      insertRowsBefore: (r, n) => { for (let i = 0; i < n; i++) sheetData[name].splice(Math.max(0, r - 1), 0, []); return sh; },
      insertColumnsAfter: () => sh,
      deleteColumns: (sc, cnt) => { sheetData[name].forEach(r => { if (r) r.splice(sc - 1, cnt); }); return sh; },
      deleteRow: (rowNum) => { sheetData[name].splice(rowNum - 1, 1); return sh; },
      deleteRows: (rowNum, cnt) => { sheetData[name].splice(rowNum - 1, cnt); return sh; },
      setFrozenRows: (n) => { meta.frozenRows = n; return sh; },
      setFrozenColumns: (n) => { meta.frozenColumns = n; return sh; },
      setColumnWidth: (c, w) => { meta.colWidths[c] = w; return sh; },
      setColumnWidths: () => sh,
      setTabColor: () => sh,
      hideColumns: (c, n) => { const cnt = n || 1; for (let i = 0; i < cnt; i++) meta.hiddenCols[c + i] = true; return sh; },
      showColumns: (c, n) => { const cnt = n || 1; for (let i = 0; i < cnt; i++) delete meta.hiddenCols[c + i]; return sh; },
      hideRows: (r, cnt) => { const n = cnt || 1; for (let i = 0; i < n; i++) hiddenRowsBySheet[name].add(r + i); return sh; },
      showRows: (r, cnt) => { const n = cnt || 1; for (let i = 0; i < n; i++) hiddenRowsBySheet[name].delete(r + i); return sh; },
      isRowHiddenByUser: (r) => hiddenRowsBySheet[name].has(r),
      setRowHeight: (r, h) => { meta.rowHeights[r] = h; return sh; },
      setRowHeights: (r, n, h) => { for (let i = 0; i < n; i++) meta.rowHeights[r + i] = h; return sh; },
      autoResizeColumn: () => sh,
      getConditionalFormatRules: () => meta.condRules.slice(),
      setConditionalFormatRules: (rules) => { meta.condRules = Array.isArray(rules) ? rules.slice() : []; return sh; },
      clearConditionalFormatRules: () => { meta.condRules = []; return sh; },
      getFilter: () => null,
      copyTo: () => {
        const tmpName = '__copy_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        sheetData[tmpName] = sheetData[name].map(r => (r ? r.slice() : []));
        sheetOrder.push(tmpName);
        ensureMeta(tmpName);
        return {
          setName: (newNm) => {
            sheetData[newNm] = sheetData[tmpName];
            delete sheetData[tmpName];
            const idx = sheetOrder.indexOf(tmpName);
            if (idx !== -1) sheetOrder[idx] = newNm;
            sheetMeta[newNm] = sheetMeta[tmpName];
            delete sheetMeta[tmpName];
          }
        };
      },
      appendRow: (arr) => { sheetData[name].push(arr.slice()); return sh; },
      getDataRange: () => sh.getRange(1, 1, Math.max(1, sh.getLastRow()), Math.max(1, sh.getLastColumn())),
      getRange: (r, c, nr, nc) => {
        const numR = nr || 1;
        const numC = nc || 1;
        const rng = {
          getSheet: () => sh,
          getRow: () => r,
          getColumn: () => c,
          getNumRows: () => numR,
          getNumColumns: () => numC,
          getValues: () => {
            const out = [];
            for (let i = 0; i < numR; i++) {
              const row = sheetData[name][r - 1 + i] || [];
              const sliced = [];
              for (let j = 0; j < numC; j++) sliced.push(row[c - 1 + j] !== undefined ? row[c - 1 + j] : '');
              out.push(sliced);
            }
            return out;
          },
          getValue: () => {
            const row = sheetData[name][r - 1] || [];
            return row[c - 1] !== undefined ? row[c - 1] : '';
          },
          setValues: (mat) => {
            for (let i = 0; i < mat.length; i++) {
              while (sheetData[name].length < r + i) sheetData[name].push([]);
              const row = sheetData[name][r - 1 + i];
              for (let j = 0; j < mat[i].length; j++) row[c - 1 + j] = mat[i][j];
            }
            return rng;
          },
          setValue: (v) => {
            while (sheetData[name].length < r) sheetData[name].push([]);
            sheetData[name][r - 1][c - 1] = v;
            return rng;
          },
          clearContent: () => {
            for (let i = 0; i < numR; i++) {
              if (!sheetData[name][r - 1 + i]) continue;
              for (let j = 0; j < numC; j++) sheetData[name][r - 1 + i][c - 1 + j] = '';
            }
            return rng;
          },
          clearFormat: () => rng,
          clearDataValidations: () => { meta.validations = {}; return rng; },
          setDataValidation: (rule) => {
            const span = Math.min(numR, 30);
            for (let i = 0; i < span; i++) {
              for (let j = 0; j < numC; j++) meta.validations[(r + i) + ':' + (c + j)] = rule;
            }
            return rng;
          },
          getDataValidation: () => meta.validations[r + ':' + c] || null,
          insertCheckboxes: () => { meta.validations[r + ':' + c] = { getCriteriaType: () => 'CHECKBOX' }; return rng; },
          setNumberFormat: () => rng,
          setWrapStrategy: () => rng,
          setWrap: () => rng,
          setVerticalAlignment: () => rng,
          setHorizontalAlignment: () => rng,
          setBackground: () => rng,
          setBackgrounds: () => rng,
          setFontColor: () => rng,
          setFontWeight: () => rng,
          setFontSize: () => rng,
          setBorder: () => rng,
          merge: () => rng,
          breakApart: () => rng
        };
        return rng;
      }
    };
    return sh;
  }

  const ss = {
    getId: () => props.SPREADSHEET_ID,
    getUrl: () => 'https://docs.google.com/spreadsheets/d/' + props.SPREADSHEET_ID,
    getSheetByName: (nm) => (sheetData[nm] ? makeSheet(nm) : null),
    insertSheet: (nm) => makeSheet(nm),
    getSheets: () => sheetOrder.map(nm => makeSheet(nm)),
    toast: () => {}
  };

  function wrapDriveFile(rec) {
    return {
      getId: () => rec.id,
      getName: () => rec.name,
      getUrl: () => 'https://drive.google.com/file/d/' + rec.id + '/view',
      getDateCreated: () => rec.created,
      getLastUpdated: () => rec.updatedAt || rec.created,
      setSharing: () => {},
      getBlob: () => ({
        getDataAsString: (charset) => {
          const buf = Buffer.from(rec.content, 'utf8');
          if (!strictCharset || (charset && String(charset).toUpperCase().replace('_', '-') === 'UTF-8')) {
            return buf.toString('utf8');
          }
          return buf.toString('latin1');
        }
      }),
      setContent: (newContent) => { rec.content = String(newContent || ''); rec.updatedAt = new Date(); }
    };
  }

  function makeDriveFile(id, name, content) {
    const rec = { id, name: name || (id + '.json'), content: String(content || '{}'), created: new Date(), updatedAt: new Date() };
    driveFiles[id] = rec;
    return wrapDriveFile(rec);
  }

  const intakeFolder = {
    getName: () => '파트너접수함',
    createFile: (name, content) => {
      const fid = 'DRV_SUITE_' + (driveSeq++);
      return makeDriveFile(fid, name, content);
    },
    getFiles: () => {
      const list = Object.keys(driveFiles).map(k => wrapDriveFile(driveFiles[k]));
      let idx = 0;
      return { hasNext: () => idx < list.length, next: () => list[idx++] };
    },
    getFilesByName: (nm) => {
      const list = Object.keys(driveFiles).filter(k => driveFiles[k].name === nm).map(k => wrapDriveFile(driveFiles[k]));
      let idx = 0;
      return { hasNext: () => idx < list.length, next: () => list[idx++] };
    }
  };

  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    Logger: { log: () => {} },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType: function () { return this; },
        getContent: function () { return this._txt; }
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        deleteProperty: (k) => { delete props[k]; },
        getProperties: () => Object.assign({}, props)
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (Object.prototype.hasOwnProperty.call(cacheMap, k) ? cacheMap[k] : null),
        put: (k, v) => { cacheMap[k] = String(v); }
      })
    },
    Utilities: {
      Charset: { UTF_8: 'UTF_8' },
      formatDate: (d, tz, fmt) => formatKst(d, fmt),
      computeHmacSha256Signature: (msg, secret, charset) => {
        const msgBuf = gasStringToBytes(msg, charset, strictCharset);
        const secBuf = gasStringToBytes(secret, charset, strictCharset);
        return Array.from(crypto.createHmac('sha256', secBuf).update(msgBuf).digest());
      },
      base64EncodeWebSafe: (data, charset) => {
        const buf = Buffer.isBuffer(data)
          ? data
          : (Array.isArray(data) ? Buffer.from(data.map(b => b & 0xff)) : gasStringToBytes(data, charset, strictCharset));
        return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      },
      base64DecodeWebSafe: (str) => {
        let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
        while (s.length % 4) s += '=';
        return Array.from(Buffer.from(s, 'base64'));
      },
      newBlob: (bytes) => ({
        getDataAsString: (charset) => {
          const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes.map(b => b & 0xff));
          if (!strictCharset || (charset && String(charset).toUpperCase().replace('_', '-') === 'UTF-8')) {
            return buf.toString('utf8');
          }
          return buf.toString('latin1');
        }
      })
    },
    UrlFetchApp: {
      fetch: (url, fetchOpts) => {
        const u = String(url || '');
        fetchCalls.push({ url: u, opts: fetchOpts });
        if (u.indexOf('kapi.kakao.com/v2/user/me') !== -1) {
          const authHdr = (fetchOpts && fetchOpts.headers && fetchOpts.headers.Authorization) ? String(fetchOpts.headers.Authorization) : '';
          const tok = authHdr.replace(/^Bearer\s+/i, '').trim();
          const profile = kakaoProfileMap[tok];
          if (!profile) {
            return { getResponseCode: () => 401, getContentText: () => JSON.stringify({ msg: 'invalid token' }) };
          }
          const rawJson = JSON.stringify(profile);
          return {
            getResponseCode: () => 200,
            getContentText: (charset) => {
              if (strictCharset && (!charset || String(charset).toUpperCase().replace('_', '-') !== 'UTF-8')) {
                return gasStringToBytes(rawJson, null, true).toString('utf8');
              }
              return rawJson;
            }
          };
        }
        if (u.indexOf('chat.googleapis.com') !== -1) {
          let payload = {};
          try { payload = JSON.parse((fetchOpts && fetchOpts.payload) || '{}'); } catch (e) {}
          webhookCalls.push({ url: u, payload });
          return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ name: 'spaces/TEST/messages/' + webhookCalls.length }) };
        }
        if (u.indexOf(':predict') !== -1) {
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify({
              predictions: [{ bytesBase64Encoded: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }]
            })
          };
        }
        return {
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"ok":true,"summary":"테스트 응답"}' }] } }],
            usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 500, thoughtsTokenCount: 100, totalTokenCount: 1600 }
          })
        };
      }
    },
    DriveApp: {
      getFileById: (id) => {
        if (!driveFiles[id]) throw new Error('File not found: ' + id);
        return wrapDriveFile(driveFiles[id]);
      },
      getFoldersByName: () => {
        let used = false;
        return { hasNext: () => !used, next: () => { used = true; return intakeFolder; } };
      },
      createFolder: () => intakeFolder
    },
    SpreadsheetApp: {
      WrapStrategy: { CLIP: 'CLIP', WRAP: 'WRAP', OVERFLOW: 'OVERFLOW' },
      DataValidationCriteria: { CHECKBOX: 'CHECKBOX', VALUE_IN_LIST: 'VALUE_IN_LIST' },
      openById: () => ss,
      getActiveSpreadsheet: () => ss,
      flush: () => {},
      getUi: () => ({
        ButtonSet: { OK: 'OK', YES_NO: 'YES_NO' },
        Button: { YES: 'YES', OK: 'OK' },
        alert: () => 'OK',
        showModalDialog: () => {},
        createMenu: (title) => {
          const menuObj = {
            addItem: (caption, fnName) => { menuItems.push({ title, caption, fnName }); return menuObj; },
            addSeparator: () => menuObj,
            addToUi: () => {}
          };
          return menuObj;
        }
      }),
      newDataValidation: () => {
        const st = { values: [], showDropdown: true, allowInvalid: false, helpText: '' };
        const b = {
          requireValueInList: (list, showDropdown) => { st.values = Array.isArray(list) ? list.slice() : []; st.showDropdown = !!showDropdown; return b; },
          setAllowInvalid: (f) => { st.allowInvalid = !!f; return b; },
          setHelpText: (t) => { st.helpText = String(t || ''); return b; },
          build: () => ({
            values: st.values.slice(),
            allowInvalid: st.allowInvalid,
            helpText: st.helpText,
            getCriteriaType: () => 'VALUE_IN_LIST',
            getCriteriaValues: () => [st.values.slice(), st.showDropdown]
          })
        };
        return b;
      },
      newConditionalFormatRule: () => {
        const st = { textEq: '', bg: '', fg: '', bold: false, ranges: [] };
        const b = {
          whenTextEqualTo: (t) => { st.textEq = String(t || ''); return b; },
          setBackground: (bg) => { st.bg = bg; return b; },
          setFontColor: (fg) => { st.fg = fg; return b; },
          setBold: (v) => { st.bold = !!v; return b; },
          setRanges: (rgs) => { st.ranges = Array.isArray(rgs) ? rgs.slice() : []; return b; },
          build: () => Object.assign({}, st, { getRanges: () => st.ranges.slice() })
        };
        return b;
      }
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(bpSrc, sandbox, { filename: 'Backend_Proxy.gs' });
  if (options.loadMagnifier) {
    vm.runInContext(magSrc, sandbox, { filename: 'Sheet_ControlTower_Magnifier.gs' });
  }

  function callPost(body) {
    const out = sandbox.doPost({ postData: { contents: JSON.stringify(body) } });
    return JSON.parse(out.getContent());
  }
  function callGet(params) {
    const out = sandbox.doGet({ parameter: params || {} });
    return JSON.parse(out.getContent());
  }

  return {
    sandbox,
    ss,
    sheetData,
    hiddenRowsBySheet,
    sheetMeta,
    driveFiles,
    makeDriveFile,
    kakaoProfileMap,
    webhookCalls,
    fetchCalls,
    menuItems,
    props,
    callPost,
    callGet
  };
}

module.exports = {
  ROOT,
  readUtf8,
  sleep,
  createSuite,
  findBrowserExecutable,
  getFreePort,
  httpGetJson,
  MinimalCdpClient,
  launchHeadlessBrowser,
  createStaticAndProxyServer,
  createGasSandbox
};
