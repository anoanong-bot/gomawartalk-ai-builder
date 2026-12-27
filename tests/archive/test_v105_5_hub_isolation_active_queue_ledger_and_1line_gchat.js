'use strict';

/**
 * V10.5.2 (test_v105_5) Hub Multi-Account Isolation & Newest-First Sorting +
 *                       Control Tower Active Work Queue / Member-Lead Ledger 2-Tab Split +
 *                       Pure 1-Line Mobile Google Chat Alerts + Zero-Byte Cockpit Lock Suite
 * ------------------------------------------------------------------------------------------
 * ① Lock Guards & Syntax Verification:
 *    - 0-byte git diff vs 6d766b7 for LandingBuilder.html
 *    - 0-byte git diff vs ea1c976 for Proposal.html
 *    - 0 backticks in Backend_Proxy.gs & Sheet_ControlTower_Magnifier.gs
 *    - 0 forbidden Kakao Alimtalk terms & 0 hardcoded API keys
 *    - v10.5.2 header badge, engines/RagInterviewEngine.js?v=10.5.5, strict JS syntax checks
 * ② Same-Name Multi-Account Hub Isolation (Headless Chrome CDP 390x780):
 *    - Account A ('최성민', 01022850851, '쿨팁', 2 campaigns + legacy shared cache pollution)
 *    - Switch to Account B ('최성민', 01032590851, 'QR 마스터', '햇부사 사과 가정용 5kg·선물세트')
 *    - Assert 0 '쿨팁' campaigns visible, ONLY 'QR 마스터' campaign visible with YYYY.MM.DD date,
 *      scoped localStorage keys isolated, legacy shared keys purged
 * ③ Hub Newest-First (Top Index 0) Forced Sorting (Headless Chrome CDP 390x780):
 *    - 3 campaigns created at t1 < t2 < t3 (2 submitted + 1 unsubmitted blueprint draft at t3)
 *    - Assert card index 0 is newest (t3), index 1 is t2, index 2 is t1, all with YYYY.MM.DD date
 * ④ Control Tower 2-Tab Split & Active Work Queue Exposure (Node VM: Backend_Proxy.gs + Magnifier):
 *    - New login & sync_blueprint_lead write ONLY to '회원·리드원장', 0 rows in '파트너캠페인관제탑',
 *      0 daily free slot decrement; cross-device get_partner_campaigns returns own blueprint draft
 *      and strictly excludes same-name other account
 *    - submit_campaign writes to top of '파트너캠페인관제탑' with 'QR 마스터' visible & unhidden
 *    - Changing status to '세팅완료' via Backend_Proxy.gs & Sheet_ControlTower_Magnifier.gs onEdit
 *      immediately calls hideRows + syncs '회원·리드원장' stage='세팅완료' while preserving hub & mirror view
 *    - Bidirectional plan sync: editing plan in '회원·리드원장' immediately takes effect on verifyUserAndQuota
 *    - Magnifier onOpen menus include '🧹 작업중만 보기 (완료·비작업 숨김)' & '👁️ 완료 내역 포함 전체 보기'
 * ⑤ Pure 1-Line Mobile Google Chat Alerts (Node VM):
 *    - Verify all 6 templates: 첫방문, 설계완료, 세팅요청(무료첫세팅), 유료의뢰(패스트트랙), 사진등록, 수정요청
 *    - Assert 0 newlines, 0 http/https URLs, exact '이름(뒷4자리·채널명)' / '이름(뒷4자리)' format,
 *      and 0 duplicate alerts on re-login / blueprint re-open / idempotent re-submit
 * ⑥ Zero-Byte-Locked Cockpit (LandingBuilder.html) & Mirror View (?p=<fileId>&review=1) Live Load (CDP):
 *    - Cockpit loads '결제·세팅요청' campaign and identifies 'QR 마스터' cleanly with 0 console errors
 *    - Completed Mirror View renders cleanly with 0 console errors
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
          'Sec-WebSocket-Version': '13',
          'Sec-WebSocket-Key': key
        }
      });
      req.on('upgrade', (res, socket) => {
        this.socket = socket;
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
      if (this.buf.length < off + len) return;
      const payload = this.buf.slice(off, off + len);
      this.buf = this.buf.slice(off + len);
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
    for (let i = 0; i < buf.length; i++) masked[i] = buf[i] ^ mask[i % 4];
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
  close() {
    try { this.socket && this.socket.destroy(); } catch (e) {}
  }
}

/* ── Real Node VM Sandbox for Backend_Proxy.gs + Sheet_ControlTower_Magnifier.gs ── */
function createCombinedGasSandbox(bpSrc, magSrc, initialProps) {
  const props = Object.assign({
    GOOGLE_CHAT_WEBHOOK_URL: 'https://chat.googleapis.com/v1/spaces/V1055TEST/messages?key=test',
    ADMIN_KAKAO_IDS: 'KAKAO_OP_COOLTIP',
    DAILY_FREE_CONCIERGE_LIMIT: '3',
    USER_TOKEN_SECRET: 'V1055_SECRET_KEY',
    BUILDER_URL: 'https://gomawartalk.com/LandingBuilder.html'
  }, initialProps || {});

  const sheetData = {};
  const hiddenRowsBySheet = {};
  const webhookCalls = [];
  const driveFiles = {};
  const menuItems = [];
  let fileSeq = 1;

  function makeSheet(name) {
    if (!sheetData[name]) sheetData[name] = [];
    if (!hiddenRowsBySheet[name]) hiddenRowsBySheet[name] = new Set();
    const rows = sheetData[name];
    const hiddenSet = hiddenRowsBySheet[name];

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
        getSheet: () => sh,
        getRow: () => row,
        getColumn: () => col,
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
        getDataValidation: () => null,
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
      hideRows: (startRow, numRows) => {
        const cnt = Math.max(1, numRows || 1);
        for (let r = startRow; r < startRow + cnt; r++) hiddenSet.add(r);
        return sh;
      },
      showRows: (startRow, numRows) => {
        const cnt = Math.max(1, numRows || 1);
        for (let r = startRow; r < startRow + cnt; r++) hiddenSet.delete(r);
        return sh;
      },
      isRowHiddenByUser: (r) => hiddenSet.has(r),
      setFrozenRows: () => sh,
      setFrozenColumns: () => sh,
      setColumnWidth: () => sh,
      setRowHeight: () => sh,
      setRowHeights: () => sh,
      hideColumns: () => sh,
      getConditionalFormatRules: () => [],
      setConditionalFormatRules: () => sh,
      clearConditionalFormatRules: () => sh
    };
    return sh;
  }

  const ss = {
    getUrl: () => 'https://docs.google.com/spreadsheets/d/MOCK_V1055_SHEET',
    getSheetByName: (nm) => sheetData[nm] ? makeSheet(nm) : null,
    insertSheet: (nm) => { sheetData[nm] = []; hiddenRowsBySheet[nm] = new Set(); return makeSheet(nm); },
    getSheets: () => Object.keys(sheetData).map(makeSheet),
    toast: () => {}
  };

  const controlHeaders = ['채널명', '역할', '성함', '카톡 닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '완료', '비고', '_SYS_META'];
  sheetData['파트너캠페인관제탑'] = [[''], [''], [''], controlHeaders.slice()];
  sheetData['캠페인접수이력'] = [controlHeaders.slice()];

  const folderApi = {
    createFile: (name, content) => {
      const id = 'DRV_V1055_' + (fileSeq++);
      const f = {
        getId: () => id,
        getUrl: () => 'https://drive.google.com/file/d/' + id,
        getName: () => name,
        getDateCreated: () => new Date(),
        getBlob: () => ({ getDataAsString: () => driveFiles[id].content }),
        setContent: (c) => { driveFiles[id].content = c; }
      };
      driveFiles[id] = { id, name, content, file: f };
      return f;
    },
    getFiles: () => {
      const list = Object.values(driveFiles).map(x => x.file);
      let idx = 0;
      return {
        hasNext: () => idx < list.length,
        next: () => list[idx++]
      };
    }
  };

  const uiMenuApi = {
    addItem: (caption, fnName) => { menuItems.push({ caption, fnName }); return uiMenuApi; },
    addSeparator: () => uiMenuApi,
    addToUi: () => {}
  };

  const sandbox = {
    console, Date, Math, JSON, RegExp, Array, Object, String, Number, Boolean, Error,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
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
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      openById: () => ss,
      getUi: () => ({
        createMenu: () => uiMenuApi,
        alert: () => {},
        ButtonSet: { OK: 'OK' }
      }),
      WrapStrategy: { CLIP: 'CLIP', WRAP: 'WRAP' },
      newDataValidation: () => {
        const dv = {
          requireValueInList: () => dv,
          setAllowInvalid: () => dv,
          setHelpText: () => dv,
          build: () => ({})
        };
        return dv;
      },
      newConditionalFormatRule: () => {
        const cf = {
          whenTextEqualTo: () => cf,
          setBackground: () => cf,
          setFontColor: () => cf,
          setBold: () => cf,
          setRanges: () => cf,
          build: () => ({})
        };
        return cf;
      }
    },
    DriveApp: {
      getFoldersByName: () => ({ hasNext: () => true, next: () => folderApi }),
      createFolder: () => folderApi,
      getFileById: (id) => (driveFiles[id] ? driveFiles[id].file : null)
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        const u = String(url);
        if (u.includes('chat.googleapis.com')) {
          webhookCalls.push({ url: u, payload: opts && opts.payload ? JSON.parse(opts.payload) : {} });
        }
        if (u.includes('kapi.kakao.com/v2/user/me')) {
          const authHdr = String((opts && opts.headers && opts.headers.Authorization) || '');
          if (authHdr.includes('TOK_QR_MASTER')) {
            return {
              getResponseCode: () => 200,
              getContentText: () => JSON.stringify({
                id: 'KAKAO_PROSPECT_QR',
                kakao_account: {
                  name: '최성민',
                  phone_number: '+82 10-3259-0851',
                  profile: { nickname: 'QR마스터' }
                }
              })
            };
          }
          if (authHdr.includes('TOK_COOLTIP_OP')) {
            return {
              getResponseCode: () => 200,
              getContentText: () => JSON.stringify({
                id: 'KAKAO_OP_COOLTIP',
                kakao_account: {
                  name: '최성민',
                  phone_number: '+82 10-2285-0851',
                  profile: { nickname: '쿨팁운영자' }
                }
              })
            };
          }
        }
        return {
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify({ ok: true })
        };
      }
    },
    Utilities: {
      formatDate: (d, tz, pat) => {
        const dt = d instanceof Date ? d : new Date();
        const kst = new Date(dt.getTime() + 9 * 3600 * 1000);
        const yyyy = String(kst.getUTCFullYear());
        const MM = String(kst.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(kst.getUTCDate()).padStart(2, '0');
        const HH = String(kst.getUTCHours()).padStart(2, '0');
        const mm = String(kst.getUTCMinutes()).padStart(2, '0');
        const ssStr = String(kst.getUTCSeconds()).padStart(2, '0');
        return String(pat)
          .replace('yyyy', yyyy).replace('MM', MM).replace('dd', dd)
          .replace('HH', HH).replace('mm', mm).replace('ss', ssStr);
      },
      computeHmacSha256Signature: (msg, sec) => Array.from(crypto.createHmac('sha256', String(sec)).update(String(msg)).digest()),
      base64EncodeWebSafe: (bytes) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
      base64DecodeWebSafe: (b64) => {
        let s = String(b64).replace(/-/g, '+').replace(/_/g, '/');
        while (s.length % 4) s += '=';
        return Buffer.from(s, 'base64');
      },
      base64Encode: (strOrBytes) => Buffer.isBuffer(strOrBytes) ? strOrBytes.toString('base64') : Buffer.from(String(strOrBytes), 'utf8').toString('base64'),
      base64Decode: (b64) => Buffer.from(String(b64), 'base64'),
      newBlob: (buf) => ({ getDataAsString: () => Buffer.from(buf).toString('utf8') })
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType: function () { return this; },
        getContent: function () { return this._txt; }
      })
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(bpSrc, sandbox, { filename: 'Backend_Proxy.gs' });
  vm.runInContext(magSrc, sandbox, { filename: 'Sheet_ControlTower_Magnifier.gs' });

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
    webhookCalls,
    driveFiles,
    menuItems,
    props,
    callPost,
    callGet
  };
}

function createStaticAndProxyServer(gasEnv, qrMasterCampaignJson) {
  const mimeMap = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml'
  };

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, 'http://127.0.0.1');
    if (reqUrl.pathname === '/mock-proxy') {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST,GET,OPTIONS' });
        res.end();
        return;
      }
      if (req.method === 'GET') {
        const params = Object.fromEntries(reqUrl.searchParams.entries());
        if (params.action === 'load' && params.fileId === 'DRV_COCKPIT_QR') {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
          res.end(JSON.stringify(qrMasterCampaignJson));
          return;
        }
        const gRes = gasEnv.callGet(params);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify(gRes));
        return;
      }
      let rawBody = '';
      req.on('data', ch => { rawBody += ch; });
      req.on('end', () => {
        let body = {};
        try { body = JSON.parse(rawBody || '{}'); } catch (e) {}
        const pRes = gasEnv.callPost(body);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify(pRes));
      });
      return;
    }

    let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
    if (!relPath) relPath = 'InterviewBot.html';
    const fullPath = path.join(ROOT, relPath);
    if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': mimeMap[ext] || 'application/octet-stream' });
    fs.createReadStream(fullPath).pipe(res);
  });
  return server;
}

async function launchChromeWithCdp(cdpPort, userDataDir) {
  const chromeExe = findBrowserExecutable();
  const proc = spawn(chromeExe, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=' + cdpPort,
    '--user-data-dir=' + userDataDir,
    'about:blank'
  ], { stdio: 'ignore' });

  let targets = null;
  for (let i = 0; i < 60; i++) {
    try {
      targets = await httpGetJson(`http://127.0.0.1:${cdpPort}/json`);
      if (Array.isArray(targets) && targets.some(t => t.type === 'page')) break;
    } catch (e) {}
    await sleep(150);
  }
  const pageTarget = targets && targets.find(t => t.type === 'page');
  if (!pageTarget) throw new Error('Chrome CDP page target not found');
  const cdp = new MinimalCdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('DOM.enable');
  return { proc, cdp };
}

async function run() {
  logs.push('================ V10.5.2 (v105_5) HUB ISOLATION, ACTIVE QUEUE/LEDGER 2-TAB SPLIT & 1-LINE GCHAT SUITE ================');

  // ── ① Lock Guards, Zero Backticks, Forbidden Words, Badge & Syntax ──
  logs.push('[①] 2-File 0-Byte Locks, 0 Backticks in .gs, Forbidden Words, Badge & Syntax');
  const git = findGitExecutable();
  const diffProp = execFileSync(git, ['diff', 'ea1c976', '--', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(diffProp.length === 0, 'Proposal.html has 0-byte diff vs ea1c976');
  const diffLb = execFileSync(git, ['diff', '6d766b7', '--', 'LandingBuilder.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(diffLb.length === 0, 'LandingBuilder.html has 0-byte diff vs 6d766b7');

  const bpSrc = readUtf8('Backend_Proxy.gs');
  const magSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const ibSrc = readUtf8('InterviewBot.html');
  const ragSrc = readUtf8('engines/RagInterviewEngine.js');

  assert((bpSrc.match(/`/g) || []).length === 0, 'Backend_Proxy.gs contains 0 backtick characters');
  assert((magSrc.match(/`/g) || []).length === 0, 'Sheet_ControlTower_Magnifier.gs contains 0 backtick characters');
  assert(
    !bpSrc.includes('\uB274\uC2A4\uB808\uD130') &&
    !magSrc.includes('\uB274\uC2A4\uB808\uD130') &&
    !ibSrc.includes('\uB274\uC2A4\uB808\uD130') &&
    !ragSrc.includes('\uB274\uC2A4\uB808\uD130'),
    'Zero Kakao Alimtalk forbidden word across all modified files'
  );
  assert(
    !/AIza[0-9A-Za-z\-_]{30,}/.test(ibSrc) && !/AIza[0-9A-Za-z\-_]{30,}/.test(ragSrc),
    'Zero hardcoded Gemini API keys in public files'
  );
  assert(ibSrc.includes('id="ib-header-version-tag" aria-label="버전 10.5.2">v10.5.2</span>'), 'InterviewBot.html mini badge updated to v10.5.2');
  assert(ibSrc.includes('engines/RagInterviewEngine.js?v=10.5.5'), 'InterviewBot.html loads engines/RagInterviewEngine.js?v=10.5.5');

  let ibSyntaxOk = false;
  try {
    const m = ibSrc.match(/<script>\r?\n([\s\S]*?)\r?\n<\/script>\s*<\/body>/);
    if (m) { new Function(m[1]); ibSyntaxOk = true; }
  } catch (e) {}
  assert(ibSyntaxOk, 'InterviewBot.html inline <script> passes strict new Function() syntax check');

  // ── ④ & ⑤ Node VM Tests: 2-Tab Split, Active Queue Auto-Hide, Ledger Bidirectional Plan, & 6 Pure 1-Line GChat Alerts ──
  logs.push('[④ & ⑤] Control Tower 2-Tab Split (Active Queue vs Member Ledger) & 6 Pure 1-Line Google Chat Alerts');
  const gas = createCombinedGasSandbox(bpSrc, magSrc);

  // Check onOpen menu items in Sheet_ControlTower_Magnifier.gs
  gas.sandbox.onOpen();
  assert(
    gas.menuItems.some(m => m.caption === '🧹 작업중만 보기 (완료·비작업 숨김)' && m.fnName === 'showActiveWorkQueueOnlyMenu') &&
    gas.menuItems.some(m => m.caption === '👁️ 완료 내역 포함 전체 보기' && m.fnName === 'showAllControlTowerRowsMenu'),
    'Sheet_ControlTower_Magnifier.gs onOpen registers both active-queue toggle menus while preserving magnifier menu'
  );

  // 1) First-visit login for Prospect Account B ('최성민', 01032590851, no channel yet)
  const loginB1 = gas.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_QR_MASTER' });
  assert(loginB1.ok === true && loginB1.tier === '가망고객', 'Account B first login succeeds as 가망고객');
  const controlRowsAfterLogin = gas.sheetData['파트너캠페인관제탑'].length - 4;
  const ledgerRowsAfterLogin = (gas.sheetData['회원·리드원장'] || []).length - 1;
  assert(controlRowsAfterLogin === 0, 'New Kakao login adds 0 LOGIN rows to 파트너캠페인관제탑 main tab');
  assert(ledgerRowsAfterLogin === 1, 'New Kakao login auto-creates 회원·리드원장 and records member row (1 row)');

  // Check Alert ①: 첫방문 (no channelName -> 이름(뒷4자리))
  assert(gas.webhookCalls.length === 1, 'First-visit login fires exactly 1 Google Chat alert');
  const alertFirstVisit = String((gas.webhookCalls[0] && gas.webhookCalls[0].payload && gas.webhookCalls[0].payload.text) || '');
  assert(
    alertFirstVisit === '👋 [첫방문] 최성민(0851) · 가망고객 로그인' &&
    !alertFirstVisit.includes('\n') && !/https?:\/\//i.test(alertFirstVisit),
    'Alert ① [첫방문] matches exact pure 1-line format without channel: ' + alertFirstVisit
  );

  // Re-login same Account B -> 0 duplicate alert!
  const loginB2 = gas.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_QR_MASTER' });
  assert(loginB2.ok === true && gas.webhookCalls.length === 1, 'Re-login / refresh sends 0 duplicate [첫방문] alerts');

  // Also login Operator Account A ('최성민', 01022850851, '쿨팁')
  const loginA = gas.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_COOLTIP_OP', channelName: '쿨팁' });
  assert(loginA.ok === true && loginA.tier === 'OPERATOR', 'Account A (same name 최성민, 01022850851) logs in as OPERATOR');
  assert(gas.sheetData['파트너캠페인관제탑'].length - 4 === 0, 'Operator login also adds 0 LOGIN rows to 파트너캠페인관제탑');
  assert(gas.webhookCalls.length === 2, 'Account A first login fires 1 alert (total=2)');
  const alertFirstVisitWithCh = String(gas.webhookCalls[1].payload.text || '');
  assert(
    alertFirstVisitWithCh.includes('👋 [첫방문] 최성민(0851·쿨팁)') && !alertFirstVisitWithCh.includes('\n') && !/https?:\/\//i.test(alertFirstVisitWithCh),
    'Alert ① with channelName formats 이름(뒷4자리·채널명): ' + alertFirstVisitWithCh
  );

  // 2) Prospect Account B reaches blueprint -> sync_blueprint_lead
  const qrDraftPayload = {
    meta: { brand_name: 'QR 마스터', campaign_title: '햇부사 사과 가정용 5kg·선물세트' },
    partner_info: { channel_name: 'QR 마스터', owner_name: '최성민', phone: '01032590851', kakao_user_id: 'KAKAO_PROSPECT_QR' },
    tab1_basic_settings: { channel_name: 'QR 마스터', title_30chars: '햇부사 사과 가정용 5kg·선물세트' },
    tab1_landing: { admin_title: '햇부사 사과 가정용 5kg·선물세트' },
    tab2_landing_content: { blocks_1000px: [{ step: 1, title: '햇부사 사과 사전예약' }, { step: 2, title: '공감' }, { step: 3, title: '해결' }, { step: 4, title: '신뢰' }, { step: 5, title: '신청' }] }
  };
  const bpSync1 = gas.callPost({
    action: 'sync_blueprint_lead',
    userToken: loginB1.userToken,
    clientDraftId: 'draft_qr_apple_01',
    channelName: 'QR 마스터',
    brandName: 'QR 마스터',
    campaignTitle: '햇부사 사과 가정용 5kg·선물세트',
    title: 'QR 마스터 · 햇부사 사과 가정용 5kg·선물세트',
    payload: qrDraftPayload
  });
  assert(bpSync1.ok === true && !!bpSync1.fileId && bpSync1.ledgerUpdated === true, 'sync_blueprint_lead saves draft JSON to Drive & updates 회원·리드원장');
  assert(gas.sheetData['파트너캠페인관제탑'].length - 4 === 0, 'sync_blueprint_lead adds 0 rows to 파트너캠페인관제탑 main tab');
  const slotAfterBp = gas.callGet({ action: 'get_daily_slot_status' });
  assert(slotAfterBp.used === 0 && slotAfterBp.remaining === 3, 'sync_blueprint_lead decrements 0 daily free slots');

  // Check Alert ②: 설계완료
  assert(gas.webhookCalls.length === 3, 'sync_blueprint_lead fires exactly 1 [설계완료] alert');
  const alertBp = String(gas.webhookCalls[2].payload.text || '');
  assert(
    alertBp === '👀 [설계완료] 최성민(0851·QR마스터) · 햇부사 사과 가정용 5kg·선물세트' &&
    !alertBp.includes('\n') && !/https?:\/\//i.test(alertBp),
    'Alert ② [설계완료] matches exact pure 1-line format: ' + alertBp
  );

  // Re-opening / re-syncing same clientDraftId sends 0 duplicate alerts
  const bpSyncDup = gas.callPost({
    action: 'sync_blueprint_lead',
    userToken: loginB1.userToken,
    clientDraftId: 'draft_qr_apple_01',
    channelName: 'QR 마스터',
    campaignTitle: '햇부사 사과 가정용 5kg·선물세트',
    payload: qrDraftPayload
  });
  assert(bpSyncDup.ok === true && bpSyncDup.deduplicated === true && gas.webhookCalls.length === 3, 'Re-syncing same blueprint draft sends 0 duplicate [설계완료] alerts');

  // Cross-device lookup via get_partner_campaigns: Account B sees own blueprint draft, Account A sees 0 of Account B!
  const hubBFromLedger = gas.callPost({ action: 'get_partner_campaigns', userToken: loginB1.userToken });
  assert(
    hubBFromLedger.ok === true && hubBFromLedger.campaigns.length === 1 &&
    hubBFromLedger.campaigns[0].handoff_status === 'blueprint_pending' &&
    hubBFromLedger.campaigns[0].displayStatus === '전략 설계 완료 · 무료 세팅 신청 대기' &&
    hubBFromLedger.campaigns[0].ownerPhoneDigits === '01032590851',
    'Cross-device get_partner_campaigns returns Account B ledger blueprint draft with strict ownerPhoneDigits'
  );
  const hubACrossCheck = gas.callPost({ action: 'get_partner_campaigns', userToken: loginA.userToken });
  assert(
    hubACrossCheck.ok === true && hubACrossCheck.campaigns.length === 0,
    'Same-name Account A (최성민, 01022850851) receives 0 campaigns belonging to Account B (01032590851)'
  );

  // 3) Free first setting submit for Account B ('QR 마스터') -> Alert ③-a [세팅요청] (무료첫세팅)
  const submitB = gas.callPost({
    action: 'submit_campaign',
    userToken: loginB1.userToken,
    clientDraftId: 'draft_qr_apple_01',
    channelName: 'QR 마스터',
    brandName: 'QR 마스터',
    campaignTitle: '햇부사 사과 가정용 5kg·선물세트',
    handoff_status: 'expert_pending',
    v10PlanTier: 'general',
    queueLane: 'welcome_daily_slot',
    payload: qrDraftPayload
  });
  assert(submitB.ok === true && !!submitB.fileId, 'Account B free setting submit succeeds (fileId=' + submitB.fileId + ')');
  assert(gas.sheetData['파트너캠페인관제탑'].length - 4 === 1, 'submit_campaign writes 1 active row to 파트너캠페인관제탑');
  assert(
    gas.sheetData['파트너캠페인관제탑'][4][0] === 'QR 마스터' &&
    gas.sheetData['파트너캠페인관제탑'][4][7] === '결제·세팅요청' &&
    !gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(5),
    'Top data row (row 5) of 파트너캠페인관제탑 shows channelName="QR 마스터", status="결제·세팅요청", and is NOT hidden'
  );
  assert(gas.webhookCalls.length === 4, 'Free first setting submit fires 1 [세팅요청] alert');
  const alertFreeSubmit = String(gas.webhookCalls[3].payload.text || '');
  assert(
    alertFreeSubmit === '🚨 [세팅요청] 최성민(0851·QR마스터) · 햇부사 사과 가정용 5kg·선물세트 (무료첫세팅)' &&
    !alertFreeSubmit.includes('\n') && !/https?:\/\//i.test(alertFreeSubmit),
    'Alert ③-a [세팅요청] matches exact pure 1-line format: ' + alertFreeSubmit
  );

  // Duplicate idempotent submit with same clientDraftId -> 0 duplicate alert & 0 duplicate row
  const submitBDup = gas.callPost({
    action: 'submit_campaign',
    userToken: loginB1.userToken,
    clientDraftId: 'draft_qr_apple_01',
    channelName: 'QR 마스터',
    campaignTitle: '햇부사 사과 가정용 5kg·선물세트',
    handoff_status: 'expert_pending',
    payload: qrDraftPayload
  });
  assert(submitBDup.ok === true && submitBDup.idempotentReused === true && gas.webhookCalls.length === 4, 'Duplicate clientDraftId submit fires 0 duplicate alerts');

  // 4) Paid fast-track submit for Account A ('쿨팁') -> Alert ③-b [유료의뢰] (패스트트랙)
  const cooltipPayload = {
    meta: { brand_name: '쿨팁', campaign_title: '2000년대 학원 추억 코미디' },
    partner_info: { channel_name: '쿨팁', owner_name: '최성민', phone: '01022850851', kakao_user_id: 'KAKAO_OP_COOLTIP' },
    tab1_basic_settings: { channel_name: '쿨팁', title_30chars: '2000년대 학원 추억 코미디' }
  };
  const submitA = gas.callPost({
    action: 'submit_campaign',
    userToken: loginA.userToken,
    clientDraftId: 'draft_cooltip_01',
    channelName: '쿨팁',
    brandName: '쿨팁',
    campaignTitle: '2000년대 학원 추억 코미디',
    handoff_status: 'expert_pending',
    v10PlanTier: 'operator',
    queueLane: 'fast_track',
    payload: cooltipPayload
  });
  assert(submitA.ok === true && !!submitA.fileId, 'Account A paid fast-track submit succeeds');
  assert(gas.webhookCalls.length === 5, 'Paid fast-track submit fires 1 [유료의뢰] alert');
  const alertPaidSubmit = String(gas.webhookCalls[4].payload.text || '');
  assert(
    alertPaidSubmit === '👑 [유료의뢰] 최성민(0851·쿨팁) · 2000년대 학원 추억 코미디 (패스트트랙)' &&
    !alertPaidSubmit.includes('\n') && !/https?:\/\//i.test(alertPaidSubmit),
    'Alert ③-b [유료의뢰] matches exact pure 1-line format: ' + alertPaidSubmit
  );

  // 5) Photo visual asset merge upload onto existing Account B fileId -> Alert ④ [사진등록]
  const photoMergeB = gas.callPost({
    action: 'submit_campaign',
    userToken: loginB1.userToken,
    fileId: submitB.fileId,
    existingFileId: submitB.fileId,
    visualAssetUpdate: true,
    mergeVisualAssets: true,
    visualAssetCount: 2,
    channelName: 'QR 마스터',
    campaignTitle: '햇부사 사과 가정용 5kg·선물세트',
    payload: qrDraftPayload
  });
  assert(photoMergeB.ok === true && photoMergeB.visualMerged === true && photoMergeB.webhookNotified === true, 'Visual asset merge succeeds & notifies');
  assert(gas.webhookCalls.length === 6, 'Photo merge fires 1 [사진등록] alert');
  const alertPhoto = String(gas.webhookCalls[5].payload.text || '');
  assert(
    alertPhoto === '📸 [사진등록] 최성민(0851·QR마스터) · 햇부사 사과 가정용 5kg·선물세트 (사진 2장)' &&
    !alertPhoto.includes('\n') && !/https?:\/\//i.test(alertPhoto),
    'Alert ④ [사진등록] matches exact pure 1-line format: ' + alertPhoto
  );

  // 6) Mark Account B campaign as '세팅완료' via Backend_Proxy.gs -> auto hideRows + ledger synced + hub/mirror still accessible
  const markDoneB = gas.callPost({
    action: 'update_campaign_status',
    fileId: submitB.fileId,
    settingStatus: '세팅완료'
  });
  assert(
    markDoneB.ok === true && markDoneB.rowHidden === true &&
    gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(markDoneB.rowNum),
    'Backend_Proxy.gs status change to 세팅완료 automatically calls hideRows on 파트너캠페인관제탑'
  );
  const ledgerRowB = gas.sheetData['회원·리드원장'].find((r, idx) => idx > 0 && String(r[3]) === '01032590851');
  assert(ledgerRowB && ledgerRowB[7] === '세팅완료', '회원·리드원장 stage synced to 세팅완료');

  // Verify hub & mirror view still read hidden 세팅완료 campaign seamlessly
  const hubBAfterDone = gas.callPost({ action: 'list_partner_campaigns', userToken: loginB1.userToken });
  const getBAfterDone = gas.callPost({ action: 'get_partner_campaign', userToken: loginB1.userToken, fileId: submitB.fileId });
  assert(
    hubBAfterDone.ok === true && hubBAfterDone.campaigns.some(c => c.fileId === submitB.fileId && c.settingStatus === '세팅완료') &&
    getBAfterDone.ok === true && getBAfterDone.campaign && getBAfterDone.campaign.meta.brand_name === 'QR 마스터',
    'Hidden 세팅완료 row remains 100% readable by Hub (list_partner_campaigns) & Mirror View (get_partner_campaign)'
  );

  // 7) Partner revision request on Account B -> unhides row + Alert ⑤ [수정요청]
  const revB = gas.callPost({
    action: 'submit_partner_revision',
    userToken: loginB1.userToken,
    fileId: submitB.fileId,
    requestId: 'rev_qr_01',
    patch: { landing: { admin_title: '햇부사 사과 가정용 5kg·선물세트' } },
    partnerRevisionMemo: '문구 조금만 더 부드럽게 부탁드려요'
  });
  assert(revB.ok === true && !gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(markDoneB.rowNum), 'Revision request succeeds & unhides active row in 파트너캠페인관제탑');
  assert(gas.webhookCalls.length === 7, 'Partner revision fires 1 [수정요청] alert');
  const alertRev = String(gas.webhookCalls[6].payload.text || '');
  assert(
    alertRev === '✏️ [수정요청] 최성민(0851·QR마스터) · 햇부사 사과 가정용 5kg·선물세트' &&
    !alertRev.includes('\n') && !/https?:\/\//i.test(alertRev),
    'Alert ⑤ [수정요청] matches exact pure 1-line format: ' + alertRev
  );

  // Verify ALL 7 webhook payloads across the entire run have 0 newlines and 0 URLs
  const allClean1Line = gas.webhookCalls.every(wc => {
    const txt = String((wc.payload && wc.payload.text) || '');
    return txt.length > 0 && !txt.includes('\n') && !txt.includes('\r') && !/https?:\/\//i.test(txt);
  });
  assert(allClean1Line, 'ALL 6 alert types (7 total webhook payloads) strictly contain 0 newlines and 0 URLs');

  // 8) Magnifier onEdit trigger: editing 세팅상태 column to '세팅완료' auto-hides row & updates ledger; menu toggles work
  const cSheetObj = gas.ss.getSheetByName('파트너캠페인관제탑');
  cSheetObj.getRange(markDoneB.rowNum, 8).setValue('세팅완료');
  gas.sandbox.onMagnifierSheetEdit({
    range: cSheetObj.getRange(markDoneB.rowNum, 8),
    value: '세팅완료'
  });
  assert(
    gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(markDoneB.rowNum),
    'Sheet_ControlTower_Magnifier.gs onMagnifierSheetEdit auto-hides row immediately when 세팅상태 becomes 세팅완료'
  );
  const showAllRes = gas.sandbox.showAllControlTowerRowsMenu();
  assert(showAllRes.ok === true && !gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(markDoneB.rowNum), 'showAllControlTowerRowsMenu unhides all completed rows');
  const activeOnlyRes = gas.sandbox.showActiveWorkQueueOnlyMenu();
  assert(activeOnlyRes.ok === true && gas.hiddenRowsBySheet['파트너캠페인관제탑'].has(markDoneB.rowNum), 'showActiveWorkQueueOnlyMenu re-hides completed rows while keeping active work rows visible');

  // 9) Bidirectional plan sync: admin edits Account B plan in '회원·리드원장' to 'PRO' -> verifyUserAndQuota immediately returns 'Pro'
  const ledgerSheetObj = gas.ss.getSheetByName('회원·리드원장');
  const bLedgerRowIdx = gas.sheetData['회원·리드원장'].findIndex((r, idx) => idx > 0 && String(r[3]) === '01032590851') + 1;
  ledgerSheetObj.getRange(bLedgerRowIdx, 7).setValue('PRO');
  const loginBAfterUpgrade = gas.callPost({ action: 'verifyUserAndQuota', accessToken: 'TOK_QR_MASTER' });
  assert(loginBAfterUpgrade.ok === true && loginBAfterUpgrade.tier === 'Pro', 'Changing plan in 회원·리드원장 immediately applies on verifyUserAndQuota (PRO)');

  // ── Headless Chrome CDP Live E2E Tests: ② Hub Isolation, ③ Sorting, ⑥ Cockpit & Mirror View ──
  logs.push('[②, ③, ⑥] Headless Chrome CDP (390x780 & 1280x800): Multi-Account Hub Isolation, Sorting, Cockpit & Mirror View');
  const qrCockpitJson = {
    fileId: 'DRV_COCKPIT_QR',
    meta: { file_id: 'DRV_COCKPIT_QR', brand_name: 'QR 마스터', campaign_title: '햇부사 사과 가정용 5kg·선물세트', handoff_status: 'expert_pending' },
    partner_info: { channel_name: 'QR 마스터', brand_name: 'QR 마스터', owner_name: '최성민', phone: '01032590851', tier: 'Starter' },
    brand: { name: 'QR 마스터', primary_color: '#1D4ED8', secondary_color: '#EFF6FF' },
    tab1_basic_settings: { channel_name: 'QR 마스터', title_30chars: '햇부사 사과 가정용 5kg·선물세트', description: '수확 직후 당도 선별 사전예약', apply_btn_text: '사전예약 신청하기' },
    tab1_landing: { admin_title: '햇부사 사과 가정용 5kg·선물세트', description: '수확 직후 당도 선별 사전예약' },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'hero', tag: 'QR 마스터', title: '햇부사 사과 가정용 5kg·선물세트', subtitle: '수확 직후 산지직송 사전예약' },
        { step: 2, type: 'empathy', title: '이런 고민 있으셨나요?', items: ['선물용 사과 품질 걱정'] },
        { step: 3, type: 'solution', title: '당도 선별 산지직송', points: ['14브릭스 이상 선별'] },
        { step: 4, type: 'authority', title: 'QR 마스터 농원 약속', profile: { name: '최성민', role: '대표', badges: ['산지직송'], bio: '청송 햇부사 전문' } },
        { step: 5, type: 'cta', notice: '지금 알림 신청하세요', arrow_text: '아래 버튼 클릭' }
      ]
    },
    tab3_application_form: { is_active: true, form_title: '햇부사 사전예약 알림', questions: [{ question_text: '원하시는 구성을 선택해 주세요', options: [{ answer_text: '가정용 5kg' }, { answer_text: '선물세트 5kg' }] }] },
    tab3_first_alimtalk: { template_id: 'TPL_01', body: '#{이름}님 사전예약 알림이 접수되었습니다.', variables: { 안내: '수확 직후 알림' } }
  };

  const server = createStaticAndProxyServer(gas, qrCockpitJson);
  const port = await getFreePort();
  const cdpPort = await getFreePort();
  const userDataDir = path.join(__dirname, '.tmp_v1055_chrome_' + Date.now());
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));

  let chromeProc = null;
  let cdp = null;
  const consoleErrors = [];

  try {
    const launched = await launchChromeWithCdp(cdpPort, userDataDir);
    chromeProc = launched.proc;
    cdp = launched.cdp;
    cdp.on('Runtime.exceptionThrown', p => {
      consoleErrors.push(p && p.exceptionDetails ? (p.exceptionDetails.text + ': ' + ((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || '')) : 'exception');
    });

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/InterviewBot.html` });
    await sleep(1100);

    // ② Same-name multi-account isolation in live browser DOM (390x780)
    const isolationRes = await cdp.eval(`(async function() {
      const api = window.BOT || window.__GMT_PARTNER_BOT_TEST__ || window.__GMT_TEST_API;
      window.__GMT_TEST_MOCK_SUBMIT = true;
      // Inject legacy shared unscoped cache pollution (simulating pre-V10.5.2 browser state)
      localStorage.setItem('gmt_v104_local_blueprint_drafts', JSON.stringify([{
        fileId: 'legacy_cooltip_leak',
        title: '쿨팁 · 레거시 공용 캐시 유출 건',
        brandName: '쿨팁',
        channelName: '쿨팁',
        handoff_status: 'blueprint_pending',
        createdAt: '2026-12-26T08:00:00.000Z'
      }]));

      // Account A: 최성민 / 01022850851 / 쿨팁 (2 campaigns)
      const st = api.state();
      st.user = { kakao_user_id: 'KAKAO_OP_COOLTIP', name: '최성민', phone: '01022850851', channelName: '쿨팁', role: '마스터' };
      api.unlockPartnerApp({ businessName: '쿨팁', ownerName: '최성민', phone: '01022850851', kakao_user_id: 'KAKAO_OP_COOLTIP', tier: 'OPERATOR' }, 'TOK_A', false, { tier: 'OPERATOR', isUnlimited: true, limit: 9999, remaining: 9999, allowed: true });
      st.brandName = '쿨팁';
      st.activeBlueprintDraftId = 'draft_a_1';
      st.activeClientDraftId = 'draft_a_1';
      api.saveV104LocalBlueprintDraft({ meta: { brand_name: '쿨팁' }, campaign_core_context: { core_offer: { name: '2000년대 학원 추억 코미디' } } }, { core_offer: { name: '2000년대 학원 추억 코미디' } }, { draftId: 'draft_a_1', nowMs: 1798300000000 });
      api.saveV94SubmittedHistoryEntry({ fileId: 'DRV_A_2', clientDraftId: 'draft_a_2', campaignTitle: '쿨팁 · 위키 만들기 강의', brandName: '쿨팁', channelName: '쿨팁', createdAtMs: 1798310000000, updatedAtMs: 1798310000000 });

      const acctAKey = 'gmt_hub_drafts_KAKAO_OP_COOLTIP';
      const hasAcctAKey = !!localStorage.getItem(acctAKey);

      // Switch account to Account B: 최성민 (same name!) / 01032590851 / QR 마스터
      await api.switchPartnerAccount();
      st.user = { kakao_user_id: 'KAKAO_PROSPECT_QR', name: '최성민', phone: '01032590851', channelName: 'QR 마스터', role: '마스터' };
      api.unlockPartnerApp({ businessName: 'QR 마스터', ownerName: '최성민', phone: '01032590851', kakao_user_id: 'KAKAO_PROSPECT_QR', tier: '가망고객' }, 'TOK_B', false, { tier: '가망고객', limit: 2, used: 0, remaining: 2, allowed: true });
      st.brandName = 'QR 마스터';
      st.activeBlueprintDraftId = 'draft_b_qr';
      st.activeClientDraftId = 'draft_b_qr';
      api.saveV104LocalBlueprintDraft(
        { meta: { brand_name: 'QR 마스터' }, campaign_core_context: { core_offer: { name: '햇부사 사과 가정용 5kg·선물세트' } } },
        { core_offer: { name: '햇부사 사과 가정용 5kg·선물세트' } },
        { draftId: 'draft_b_qr', nowMs: 1798337000000 }
      );
      api.goStage('hub');
      api.renderCampaignHub();

      const cards = Array.from(document.querySelectorAll('#hub-card-list .hub-row')).map(el => ({
        fileId: el.getAttribute('data-hub-file'),
        title: (el.querySelector('.hub-row-title') && el.querySelector('.hub-row-title').textContent) || '',
        status: (el.querySelector('.hub-row-status') && el.querySelector('.hub-row-status').textContent) || '',
        meta: (el.querySelector('.hub-row-meta') && el.querySelector('.hub-row-meta').textContent) || ''
      }));
      return {
        hasAcctAKey,
        hasAcctBKey: !!localStorage.getItem('gmt_hub_drafts_KAKAO_PROSPECT_QR'),
        legacyKeyPurged: localStorage.getItem('gmt_v104_local_blueprint_drafts') === null,
        cards
      };
    })()`);

    assert(isolationRes.hasAcctAKey && isolationRes.hasAcctBKey, 'Account-scoped localStorage keys physically separated (gmt_hub_drafts_<acctA> vs gmt_hub_drafts_<acctB>)');
    assert(isolationRes.legacyKeyPurged, 'Legacy unscoped shared localStorage key purged on login/switch');
    assert(
      isolationRes.cards.length === 1 &&
      !isolationRes.cards.some(c => c.title.includes('쿨팁')) &&
      isolationRes.cards[0].title.includes('QR 마스터') &&
      isolationRes.cards[0].title.includes('햇부사 사과 가정용 5kg·선물세트') &&
      /\d{4}\.\d{2}\.\d{2}/.test(isolationRes.cards[0].status) &&
      /\d{4}\.\d{2}\.\d{2}/.test(isolationRes.cards[0].meta),
      'Account B (최성민, 01032590851) Hub shows 0 쿨팁 campaigns & ONLY QR 마스터 campaign with YYYY.MM.DD date'
    );

    // ③ Newest-first forced sorting (3 campaigns at t1 < t2 < t3, newest blueprint draft at index 0)
    const sortRes = await cdp.eval(`(function() {
      const api = window.BOT || window.__GMT_PARTNER_BOT_TEST__ || window.__GMT_TEST_API;
      const st = api.state();
      const baseMs = Date.UTC(2026, 11, 27, 1, 0, 0); // 2026-12-27 10:00 KST
      // Clear current B scoped storage for clean 3-item sort test
      localStorage.removeItem('gmt_hub_drafts_KAKAO_PROSPECT_QR');
      localStorage.removeItem('gmt_hub_submits_KAKAO_PROSPECT_QR');
      st.hub.campaigns = [
        {
          fileId: 'DRV_SORT_OLD',
          ownerKakaoId: 'KAKAO_PROSPECT_QR',
          ownerPhoneDigits: '01032590851',
          title: '1번 과거 접수 캠페인',
          channelName: 'QR 마스터',
          settingStatus: '결제·세팅요청',
          createdAt: '2026-12-25 10:00',
          updatedAt: '2026-12-25 10:00',
          createdAtMs: baseMs - 48 * 3600 * 1000,
          updatedAtMs: baseMs - 48 * 3600 * 1000
        },
        {
          fileId: 'DRV_SORT_MID',
          ownerKakaoId: 'KAKAO_PROSPECT_QR',
          ownerPhoneDigits: '01032590851',
          title: '2번 중간 접수 캠페인',
          channelName: 'QR 마스터',
          settingStatus: '결제·세팅요청',
          createdAt: '2026-12-26 10:00',
          updatedAt: '2026-12-26 10:00',
          createdAtMs: baseMs - 24 * 3600 * 1000,
          updatedAtMs: baseMs - 24 * 3600 * 1000
        }
      ];
      // Most recent (t3) is an unsubmitted blueprint draft!
      st.brandName = 'QR 마스터';
      st.activeBlueprintDraftId = 'draft_sort_newest';
      st.activeClientDraftId = 'draft_sort_newest';
      api.saveV104LocalBlueprintDraft(
        { meta: { brand_name: 'QR 마스터' }, campaign_core_context: { core_offer: { name: '3번 방금 만든 최신 설계도' } } },
        { core_offer: { name: '3번 방금 만든 최신 설계도' } },
        { draftId: 'draft_sort_newest', nowMs: baseMs }
      );
      api.renderCampaignHub();
      return Array.from(document.querySelectorAll('#hub-card-list .hub-row')).map(el => ({
        fileId: el.getAttribute('data-hub-file'),
        title: (el.querySelector('.hub-row-title') && el.querySelector('.hub-row-title').textContent) || '',
        status: (el.querySelector('.hub-row-status') && el.querySelector('.hub-row-status').textContent) || '',
        sortTs: Number(el.getAttribute('data-sort-ts') || 0)
      }));
    })()`);

    assert(
      sortRes.length === 3 &&
      sortRes[0].title.includes('3번 방금 만든 최신 설계도') &&
      sortRes[1].title.includes('2번 중간 접수 캠페인') &&
      sortRes[2].title.includes('1번 과거 접수 캠페인') &&
      sortRes[0].sortTs > sortRes[1].sortTs && sortRes[1].sortTs > sortRes[2].sortTs &&
      sortRes.every(x => /\d{4}\.\d{2}\.\d{2}/.test(x.status)),
      'Hub strictly sorts 3 campaigns newest-first (newest blueprint draft at index 0) with YYYY.MM.DD on every card'
    );

    // ⑥-a Zero-Byte-Locked Cockpit (LandingBuilder.html) loads '결제·세팅요청' campaign and identifies 'QR 마스터'
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/LandingBuilder.html` });
    await sleep(1100);
    const cockpitRes = await cdp.eval(`(function() {
      const camp = ${JSON.stringify(qrCockpitJson)};
      if (window.LB && typeof window.LB.openState === 'function') {
        window.LB.openState(camp);
      }
      const st = (window.LB && typeof window.LB.state === 'function') ? window.LB.state() : null;
      const bodyText = document.body ? document.body.innerText : '';
      const chNameFromState = String(
        (st && st.brand && st.brand.name) ||
        (st && st.partner && (st.partner.channel_name || st.partner.businessName)) ||
        (st && st.meta && st.meta.brand_name) ||
        (st && st.t1 && st.t1.channel_name) ||
        ''
      );
      return {
        hasQrMasterInDom: bodyText.includes('QR 마스터') || chNameFromState.includes('QR 마스터'),
        cockpitLoaded: !!(window.LB && st),
        chNameFromState
      };
    })()`);
    assert(cockpitRes.cockpitLoaded && cockpitRes.hasQrMasterInDom, 'Zero-byte-locked LandingBuilder.html cleanly loads and identifies "QR 마스터" channelName (state=' + cockpitRes.chNameFromState + ')');

    // ⑥-b Completed Mirror View (?p=<fileId>&review=1) integrity check
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/InterviewBot.html?p=${encodeURIComponent(submitB.fileId)}&review=1` });
    await sleep(900);
    const mirrorRes = await cdp.eval(`(function() {
      const api = window.BOT || window.__GMT_PARTNER_BOT_TEST__ || window.__GMT_TEST_API;
      const st = api ? api.state() : null;
      return {
        hasSelfEditStage: !!document.getElementById('stage-self-edit'),
        booted: !!st
      };
    })()`);
    assert(mirrorRes.hasSelfEditStage && mirrorRes.booted, 'Completed Mirror View (?p=<fileId>&review=1) DOM & runtime intact');
    assert(consoleErrors.length === 0, 'Zero uncaught runtime errors in Headless Chrome CDP (' + consoleErrors.length + ' errors)');
  } finally {
    if (cdp) cdp.close();
    if (chromeProc) { try { chromeProc.kill(); } catch (e) {} }
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  console.log(logs.join('\n'));
  console.log(`\nRESULT: ${pass} PASS / ${fail} FAIL`);
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error(logs.join('\n'));
  console.error('FATAL:', err);
  process.exit(1);
});
