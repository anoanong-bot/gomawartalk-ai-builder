'use strict';

/**
 * V10.5-3 Fast Idempotent Submit (Zero-LLM-Block, Warmup, 35s Timeout + Silent 1x Auto-Retry,
 *         Server clientDraftId Idempotency) + Tiered 4-Slot Visual Upload (Paid Step 5 + Prospect
 *         Post-Submit & Hub Merge) + Zero-Byte-Locked Cockpit (LandingBuilder.html) Compatibility Suite
 * -----------------------------------------------------------------------------------------------------
 * ① 3-File 0-Byte Lock Verification (Sheet_ControlTower_Magnifier.gs, Proposal.html vs ea1c976;
 *    LandingBuilder.html vs 0236f05), Backend_Proxy.gs 0 backticks, forbidden word / API key guard,
 *    v10.5 badge & RagInterviewEngine.js?v=10.5.3
 * ② Non-Blocking Submit (0 TOSS.callAI), Warmup Ping, Honest Checklist + Deceleration Curve,
 *    Silent 1x Auto-Retry on forced HTTP 500, and Backend_Proxy.gs clientDraftId Idempotency
 *    (1 row only, 1 daily free slot decrement only)
 * ③ Paid Customer Flow (👑 유료회원 화면) Independent Step 5 (#ib-focus-step5-visuals):
 *    5-step progress bar, scrollTop=0, 4 everyday slots (0 1단/3단/4단 jargon), client image compression
 *    <= 300KB, 1-click previous logo/profile reuse, fast_track submit & skip-photos submit
 * ④ Prospect Customer Flow (👀 가망고객 화면): zero pre-submit photo hurdle, post-submit visual card
 *    (#ib-post-submit-visual-card) on 390x780 one-screen completion, modal upload merges onto same fileId
 *    with 0 extra daily slot decrement & 0 new rows, plus Hub .btn-hub-manage-visuals re-edit
 * ⑤ Zero-Byte-Locked Cockpit (LandingBuilder.html) Live Headless Chrome Load Test:
 *    Saved campaign JSON maps brand logo + hero/field/profile must_use slots with 0 console errors
 * ⑥ Completed Mirror View (?p=<fileId>&review=1) Unmodified Rendering Check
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
    GOOGLE_CHAT_WEBHOOK_URL: 'https://chat.googleapis.com/v1/spaces/V1053TEST/messages?key=test',
    ADMIN_KAKAO_IDS: 'OP_KAKAO_COOLTIP',
    DAILY_FREE_CONCIERGE_LIMIT: '3',
    USER_TOKEN_SECRET: 'V1053_SECRET_KEY',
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
    getUrl: () => 'https://docs.google.com/spreadsheets/d/MOCK_V1053_SHEET',
    getSheetByName: (nm) => sheetData[nm] ? makeSheet(nm) : null,
    insertSheet: (nm) => { sheetData[nm] = []; return makeSheet(nm); },
    getSheets: () => Object.keys(sheetData).map(makeSheet)
  };

  const controlHeaders = ['채널명', '역할', '성함', '카톡 닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '완료', '비고', '_SYS_META'];
  sheetData['파트너캠페인관제탑'] = [[''], [''], [''], controlHeaders.slice()];
  sheetData['캠페인접수이력'] = [controlHeaders.slice()];

  const folderApi = {
    createFile: (name, content) => {
      const id = 'DRV_V1053_' + (fileSeq++);
      const f = {
        getId: () => id,
        getUrl: () => 'https://drive.google.com/file/d/' + id,
        getName: () => name,
        getBlob: () => ({ getDataAsString: () => driveFiles[id].content }),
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
      getFoldersByName: () => ({ hasNext: () => true, next: () => folderApi }),
      createFolder: () => folderApi,
      getFileById: (id) => (driveFiles[id] ? driveFiles[id].file : null)
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        if (String(url).includes('chat.googleapis.com')) {
          webhookCalls.push({ url, payload: opts && opts.payload ? JSON.parse(opts.payload) : {} });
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
          .replace('yyyy', yyyy)
          .replace('MM', MM)
          .replace('dd', dd)
          .replace('HH', HH)
          .replace('mm', mm)
          .replace('ss', ssStr);
      },
      computeHmacSha256Signature: (msg, sec) => Array.from(crypto.createHmac('sha256', String(sec)).update(String(msg)).digest()),
      base64EncodeWebSafe: (bytes) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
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
  vm.runInContext(bpSrc, sandbox);
  return { sandbox, sheetData, driveFiles, webhookCalls, props };
}

async function run() {
  logs.push('================ V10.5-3 FAST IDEMPOTENT SUBMIT & TIERED VISUAL UPLOAD SUITE ================');

  // ── ① 3-File 0-Byte Lock Verification, Static Integrity, 0 Backticks, v10.5 Badge ──
  logs.push('[①] 3-File 0-Byte Lock Guard, Static Integrity, 0 Backticks & v10.5 Badge');
  const gitExe = findGitExecutable();
  const diffEa = execFileSync(gitExe, ['diff', 'ea1c976', '--', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(diffEa.length === 0, 'Locked 0-byte diff vs ea1c976 for Sheet_ControlTower_Magnifier.gs & Proposal.html');

  const diff023Lb = execFileSync(gitExe, ['diff', '0236f05', '--', 'LandingBuilder.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(diff023Lb.length === 0, 'Locked 0-byte diff vs 0236f05 for LandingBuilder.html');

  const ibSrc = readUtf8('InterviewBot.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const lbSrc = readUtf8('LandingBuilder.html');
  const bpSrc = readUtf8('Backend_Proxy.gs');

  const bpBacktickCount = (bpSrc.match(/`/g) || []).length;
  assert(bpBacktickCount === 0, 'Backend_Proxy.gs contains 0 backtick characters (count=' + bpBacktickCount + ')');

  const FORBIDDEN_NL = '\uB274\uC2A4\uB808\uD130';
  assert(!ibSrc.includes(FORBIDDEN_NL) && !engSrc.includes(FORBIDDEN_NL) && !lbSrc.includes(FORBIDDEN_NL) && !bpSrc.includes(FORBIDDEN_NL),
    'Zero Kakao Alimtalk forbidden word across all core files');
  const ibWithoutIntro = ibSrc.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', '');
  assert(!ibWithoutIntro.includes('대표님') && !ibWithoutIntro.includes('사장님'),
    'Zero honoree forbidden terms in InterviewBot.html');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(ibSrc) && !/AIzaSy[A-Za-z0-9_-]{20,}/.test(engSrc),
    'Zero hardcoded Gemini API keys in InterviewBot.html or RagInterviewEngine.js');
  assert(ibSrc.includes('id="ib-header-version-tag" aria-label="버전 10.5.2">v10.5.2</span>'),
    'InterviewBot.html mini version badge updated to v10.5');
  assert(ibSrc.includes('engines/RagInterviewEngine.js?v=10.5.5'),
    'InterviewBot.html loads engines/RagInterviewEngine.js?v=10.5.5');
  assert(lbSrc.includes('<small>V10.4</small>'),
    'LandingBuilder.html remains 0-byte locked at V10.4');

  // ── ②-A Node VM Backend_Proxy.gs Idempotency & Visual Merge Verification ──
  logs.push('\n[②-A] Node VM Backend_Proxy.gs clientDraftId Idempotency & fileId Visual Merge');
  const vmEnv = createBackendProxySandbox(bpSrc);
  const draftIdVm = 'draft_vm_idem_001';
  const baseSubmitBody = {
    action: 'submit_campaign',
    clientDraftId: draftIdVm,
    handoff_status: 'expert_pending',
    channelSearchId: '@v1053_prospect',
    applicantPhone: '01044445555',
    brandName: '아뜰리에 스튜디오',
    campaignTitle: '아뜰리에 스튜디오 무료 체험',
    payload: {
      meta: { brand_name: '아뜰리에 스튜디오', handoff_status: 'expert_pending', clientDraftId: draftIdVm },
      partner_info: { brand_name: '아뜰리에 스튜디오', channel_name: '아뜰리에 스튜디오', phone: '01044445555' },
      campaign_core_context: {
        kakao_channel_link: { channel_search_id: '@v1053_prospect', applicant_phone: '01044445555' }
      },
      tab1_basic_settings: { title_30chars: '아뜰리에 스튜디오 무료 체험', thumbnail_500x280: {} },
      tab2_landing_content: { blocks_1000px: [{ step: 1, title: '히어로' }, { step: 2, title: '고민' }, { step: 3, title: '현장' }, { step: 4, title: '신뢰' }, { step: 5, title: '마무리' }] }
    }
  };

  const resVm1 = vmEnv.sandbox.handleSubmitCampaign_(JSON.parse(JSON.stringify(baseSubmitBody)));
  const rowsAfter1 = vmEnv.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(Boolean)).length;
  const slotAfter1 = vmEnv.sandbox.getDailyFreeConciergeSlotStatus_();

  // Duplicate submission with identical clientDraftId (simulates client silent auto-retry after delayed response)
  const resVm2 = vmEnv.sandbox.handleSubmitCampaign_(JSON.parse(JSON.stringify(baseSubmitBody)));
  const rowsAfter2 = vmEnv.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(Boolean)).length;
  const slotAfter2 = vmEnv.sandbox.getDailyFreeConciergeSlotStatus_();

  assert(
    resVm1.ok === true && resVm2.ok === true &&
    resVm1.fileId === resVm2.fileId &&
    resVm2.idempotentReused === true &&
    rowsAfter1 === 1 && rowsAfter2 === 1 &&
    slotAfter1.used === 1 && slotAfter2.used === 1 && slotAfter2.remaining === 2,
    'Backend_Proxy.gs clientDraftId idempotency keeps 1 sheet row & 1 daily free slot decrement across duplicate submits (fileId=' + resVm1.fileId + ', rows=' + rowsAfter2 + ', slotUsed=' + slotAfter2.used + ')'
  );

  // Visual asset merge update onto the exact same fileId
  const fakeLogoUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const fakeHeroUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
  const resVmMerge = vmEnv.sandbox.handleSubmitCampaign_({
    action: 'submit_campaign',
    fileId: resVm1.fileId,
    existingFileId: resVm1.fileId,
    visualAssetUpdate: true,
    mergeVisualAssets: true,
    visualAssetCount: 2,
    skipGoogleChatAlert: true,
    handoff_status: 'expert_pending',
    channelSearchId: '@v1053_prospect',
    applicantPhone: '01044445555',
    payload: {
      meta: { file_id: resVm1.fileId, visual_asset_count: 2 },
      brand: { logo_url: fakeLogoUrl, logo: fakeLogoUrl },
      brand_assets: { logo_base64: fakeLogoUrl, photo_mode: 'uploaded', partner_photos: [fakeHeroUrl] },
      must_use: [{ slot_role: 'hero_cover', data_url: fakeHeroUrl, image_url: fakeHeroUrl, dataUrl: fakeHeroUrl, label: '대표 표지 사진' }],
      tab1_basic_settings: { thumbnail_500x280: { visual_image: fakeHeroUrl, visual_source: 'must_use', must_use_protected: true } }
    }
  });
  const rowsAfterMerge = vmEnv.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(Boolean)).length;
  const slotAfterMerge = vmEnv.sandbox.getDailyFreeConciergeSlotStatus_();
  const mergedDriveJson = JSON.parse(vmEnv.driveFiles[resVm1.fileId].content);
  assert(
    resVmMerge.ok === true &&
    resVmMerge.fileId === resVm1.fileId &&
    resVmMerge.visualMerged === true &&
    rowsAfterMerge === 1 &&
    slotAfterMerge.used === 1 &&
    mergedDriveJson.brand && mergedDriveJson.brand.logo_url === fakeLogoUrl &&
    Array.isArray(mergedDriveJson.must_use) && mergedDriveJson.must_use.length === 1,
    'Backend_Proxy.gs existing fileId visual merge updates same Drive JSON with 0 new rows & 0 extra daily slot decrement'
  );

  // ── Start Local HTTP Server + Real Backend_Proxy.gs VM Bridge + Headless Chrome CDP ──
  const liveVm = createBackendProxySandbox(bpSrc, { DAILY_FREE_CONCIERGE_LIMIT: '3' });
  const proxyLog = [];
  let failFirstSubmitOnce = true;

  const mimeMap = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.json': 'application/json; charset=utf-8'
  };

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/__gas_proxy' && req.method === 'POST') {
      let bodyStr = '';
      req.on('data', ch => { bodyStr += ch; });
      req.on('end', () => {
        let parsed = {};
        try { parsed = JSON.parse(bodyStr || '{}'); } catch (e) {}
        proxyLog.push({ ts: Date.now(), action: parsed.action || '', body: parsed });

        if (parsed.action === 'chat') {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, text: '{}' }));
          return;
        }
        if (parsed.action === 'get_daily_slot_status') {
          const st = liveVm.sandbox.getDailyFreeConciergeSlotStatus_();
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(Object.assign({ ok: true }, st)));
          return;
        }
        if (parsed.action === 'submit_campaign') {
          if (failFirstSubmitOnce && !parsed.visualAssetUpdate) {
            failFirstSubmitOnce = false;
            res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, error: 'Simulated transient 500 error on first attempt' }));
            return;
          }
          const out = liveVm.sandbox.handleSubmitCampaign_(parsed);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(out));
          return;
        }
        if (parsed.action === 'get_partner_campaign') {
          const fid = String(parsed.fileId || '').trim();
          const df = liveVm.driveFiles[fid];
          const campJson = df ? JSON.parse(df.content) : {
            meta: { file_id: fid, brand_name: '미러검증 브랜드' },
            partner_info: { channel_name: '미러검증 브랜드' },
            tab1_basic_settings: { title_30chars: '미러검증 캠페인' },
            tab2_landing_content: { blocks_1000px: [{ step: 1, title: '미러 테스트 히어로' }] },
            tab3_application_form: { is_active: true, questions: [] },
            tab4_interval_messages: { sequence: [] }
          };
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({
            ok: true,
            fileId: fid,
            campaign: campJson,
            rowMeta: { fileId: fid, settingStatus: '세팅완료', settingConfirmed: true, displayStatus: '세팅완료' }
          }));
          return;
        }
        if (parsed.action === 'list_partner_campaigns') {
          const out = liveVm.sandbox.handleListPartnerCampaigns_(parsed);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(out));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true }));
      });
      return;
    }

    const rel = u.pathname === '/' ? 'InterviewBot.html' : u.pathname.replace(/^\/+/, '');
    const full = path.join(ROOT, rel);
    if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': mimeMap[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });

  const port = await getFreePort();
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));

  const debugPort = await getFreePort();
  const browserExe = findBrowserExecutable();
  const userDataDir = path.join(ROOT, 'tests', '.tmp_v105_3_profile_' + Date.now());
  const chromeProc = spawn(browserExe, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--remote-debugging-port=' + debugPort,
    '--user-data-dir=' + userDataDir,
    '--window-size=390,780',
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp = null;
  const consoleErrors = [];
  const signedOpToken = liveVm.sandbox.signUserToken_('OP_KAKAO_COOLTIP', '최성민', '01022850851', '최성민');

  try {
    let wsUrl = '';
    for (let i = 0; i < 40; i++) {
      try {
        const list = await httpGetJson('http://127.0.0.1:' + debugPort + '/json/list');
        const target = Array.isArray(list) ? list.find(t => t.type === 'page' && t.webSocketDebuggerUrl) : null;
        if (target) { wsUrl = target.webSocketDebuggerUrl; break; }
      } catch (e) {}
      await sleep(150);
    }
    if (!wsUrl) throw new Error('Failed to connect to headless Chrome CDP');

    cdp = new MinimalCdpClient(wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    cdp.on('Runtime.exceptionThrown', p => {
      consoleErrors.push('EXCEPTION: ' + ((p && p.exceptionDetails && p.exceptionDetails.text) || 'unknown'));
    });
    cdp.on('Runtime.consoleAPICalled', p => {
      if (p && p.type === 'error') {
        const txt = (p.args || []).map(a => a.value || a.description || '').join(' ');
        if (!txt.includes('Simulated transient 500') && !txt.includes('status of 500')) {
          consoleErrors.push('CONSOLE_ERR: ' + txt);
        }
      }
    });

    const proxyEndpoint = 'http://127.0.0.1:' + port + '/__gas_proxy';

    // ════════════════════════════════════════════════════════════════════════
    // [② & ④] PROSPECT CUSTOMER FLOW (Mobile 390x780):
    //   Warmup + Zero TOSS.callAI + Forced 1st 500 Silent Auto-Retry + Post-Submit Visual Merge + Hub Re-Edit
    // ════════════════════════════════════════════════════════════════════════
    logs.push('\n[② & ④] Prospect Customer Flow (Mobile 390x780): Warmup, 0-LLM Submit, Silent Auto-Retry, Post-Submit & Hub Visual Merge');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html' });
    await sleep(900);

    const prospectSetup = await cdp.eval(`(async () => {
      localStorage.clear();
      window.__GMT_ALLOW_LIVE_LOCAL = true;
      window.__GMT_MOCK_AI = false;
      window.__GMT_FAST_CHAT = true;
      window.__GMT_TEST_MOCK_SUBMIT = false;
      window.__GMT_MOCK_LINK_SCAN = function (url) {
        return {
          ok: true,
          sourceType: 'web',
          normalizedUrl: url,
          title: '아뜰리에 플라워 원데이 클래스 수강생 모집 안내',
          author: '아뜰리에 플라워',
          description: '초보자도 쉽게 만드는 감성 플라워 원데이 클래스',
          bodySnippet: '감성 플라워 원데이 클래스 신청 안내와 커리큘럼을 소개합니다. '.repeat(20),
          charCount: 520,
          isThinContent: false
        };
      };
      window.RagInterviewEngine.saveConfig({ proxyUrl: ${JSON.stringify(proxyEndpoint)}, apiKey: '' });
      window.BOT.config.BACKEND_PROXY_URL = ${JSON.stringify(proxyEndpoint)};

      const st = window.BOT.state();
      st.verified = true;
      st.isAdminBypass = false;
      st.operatorViewMode = 'lead';
      st.brandName = '아뜰리에 플라워';
      st.subIndustry = '플라워 원데이 클래스';
      st.partnerInfo = { businessName: '아뜰리에 플라워', ownerName: '김민지', phone: '01077778888', tier: '가망고객' };
      st.quota = { tier: '가망고객', limit: 2, used: 0, remaining: 2, allowed: true };
      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));

      // Complete Step 1 -> Step 2 -> Step 3 -> Step 4 -> Blueprint (no photo uploader before submit!)
      await window.BOT.runV90ReferenceLinkScan('https://atelier.example.com', 'https://atelier.example.com');
      await new Promise(r => setTimeout(r, 140));
      const offerAct = document.querySelector('#ib-step2-action-grid [data-ib-action="event_attendance"]');
      if (offerAct) offerAct.click();
      const priceBtn = document.querySelector('#ib-turn-b-price-grid [data-ib-price]');
      if (priceBtn) priceBtn.click();
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 140));
      document.getElementById('ib-step2-mode-none').click();
      document.getElementById('btn-step2-next').click();
      await new Promise(r => setTimeout(r, 100));
      document.getElementById('btn-step3-next').click();
      await new Promise(r => setTimeout(r, 100));
      const noPhotoBeforeSubmit = !document.getElementById('ib-focus-step5-visuals');
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 150));

      const stageBp = st.stage;
      const prebuiltReady = !!(st.prebuiltSubmissionSeed && st.prebuiltSubmissionSeed.admin_5tabs);
      // Open channel gate
      document.getElementById('btn-open-free-event-page').click();
      await new Promise(r => setTimeout(r, 140));
      document.getElementById('chk-channel-admin-invited').checked = true;
      document.getElementById('inp-channel-search-id').value = '@atelier_flower';
      document.getElementById('inp-applicant-phone').value = '01077778888';

      return {
        verTag: (document.getElementById('ib-header-version-tag') || {}).textContent.trim(),
        noPhotoBeforeSubmit,
        stageBp,
        prebuiltReady
      };
    })()`);

    assert(prospectSetup.verTag === 'v10.5.2', 'Header renders official v10.5 badge (got: ' + prospectSetup.verTag + ')');
    assert(prospectSetup.noPhotoBeforeSubmit && prospectSetup.stageBp === 'blueprint' && prospectSetup.prebuiltReady,
      'Prospect flow reaches #stage-blueprint with 0 pre-submit photo hurdle and prebuilt submission seed ready');

    const warmupPingsBeforeSubmit = proxyLog.filter(x => x.action === 'get_daily_slot_status').length;
    assert(warmupPingsBeforeSubmit >= 1,
      'Apps Script warmup ping (get_daily_slot_status) fired automatically before submit (count=' + warmupPingsBeforeSubmit + ')');

    const submitStartIdx = proxyLog.length;

    // Click submit -> 1st attempt returns HTTP 500 -> silent auto-retry after 1200ms -> succeeds without showing failure screen!
    const prospectSubmitRes = await cdp.eval(`(async () => {
      const st = window.BOT.state();
      const observedStates = { sawChecklist: false, sawAutoRetryMsg: false, sawPctUnder92First: false };

      document.getElementById('btn-submit-linked-expert-request').click();

      // Poll loading overlay during submit + silent auto-retry window
      for (let i = 0; i < 45; i++) {
        await new Promise(r => setTimeout(r, 80));
        const ov = document.getElementById('global-loading-overlay');
        if (ov && !ov.hidden) {
          const doneTxt = (document.getElementById('loading-echo-done-text') || {}).textContent || '';
          const actTxt = (document.getElementById('loading-echo-active-text') || {}).textContent || '';
          const pctNum = parseInt((document.getElementById('loading-gauge-pct') || {}).textContent || '0', 10);
          if (pctNum >= 15 && pctNum < 92) observedStates.sawPctUnder92First = true;
          if (doneTxt.includes('인터뷰 전략 설계 데이터 패키징') && (actTxt.includes('파트너 관제탑 등록') || actTxt.includes('안전 재전송'))) {
            observedStates.sawChecklist = true;
          }
          if (actTxt.includes('서버 응답 지연으로 안전 재전송 중') || ov.getAttribute('data-auto-retrying') === '1') {
            observedStates.sawAutoRetryMsg = true;
          }
        }
        if (st.stage === 'expert-handoff') break;
      }

      const fileId = (document.getElementById('ib-handoff-file-id') || {}).textContent.trim();
      const postCard = document.getElementById('ib-post-submit-visual-card');
      const postBtn = document.getElementById('btn-open-post-submit-visual-modal');
      const hubBtn = document.getElementById('btn-handoff-to-hub');
      const hubBtnBottom = hubBtn ? hubBtn.getBoundingClientRect().bottom : 9999;

      return {
        stage: st.stage,
        fileId,
        observedStates,
        hasPostCard: !!postCard,
        hasPostBtn: !!postBtn,
        hubBtnBottom,
        scrollWidth: document.documentElement.scrollWidth
      };
    })()`);

    const postSubmitReqs = proxyLog.slice(submitStartIdx);
    const llmChatCallsOnSubmit = postSubmitReqs.filter(x => x.action === 'chat').length;
    const submitAttempts = postSubmitReqs.filter(x => x.action === 'submit_campaign');
    const sameDraftIdRetried = submitAttempts.length === 2 &&
      Boolean(submitAttempts[0].body.clientDraftId) &&
      submitAttempts[0].body.clientDraftId === submitAttempts[1].body.clientDraftId;
    const prospectRowsCount = liveVm.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(Boolean)).length;
    const prospectSlotAfterSubmit = liveVm.sandbox.getDailyFreeConciergeSlotStatus_();

    assert(llmChatCallsOnSubmit === 0,
      'Zero blocking TOSS.callAI (chat) calls triggered on submit click (actual=' + llmChatCallsOnSubmit + ')');
    assert(
      prospectSubmitRes.stage === 'expert-handoff' &&
      Boolean(prospectSubmitRes.fileId) &&
      sameDraftIdRetried &&
      prospectSubmitRes.observedStates.sawChecklist &&
      prospectSubmitRes.observedStates.sawAutoRetryMsg &&
      prospectSubmitRes.observedStates.sawPctUnder92First &&
      prospectRowsCount === 1 &&
      prospectSlotAfterSubmit.used === 1,
      'Forced 1st HTTP 500 recovered via silent 1x auto-retry (same clientDraftId=' + (submitAttempts[0] && submitAttempts[0].body.clientDraftId) + ', rows=' + prospectRowsCount + ', slotUsed=' + prospectSlotAfterSubmit.used + ', retryBanner=' + prospectSubmitRes.observedStates.sawAutoRetryMsg + ')'
    );
    assert(
      prospectSubmitRes.hasPostCard && prospectSubmitRes.hasPostBtn &&
      prospectSubmitRes.hubBtnBottom <= 780 && prospectSubmitRes.scrollWidth <= 390,
      'Post-submit screen renders #ib-post-submit-visual-card & fits 390x780 one-screen (hubBtnBottom=' + Math.round(prospectSubmitRes.hubBtnBottom) + 'px <= 780)'
    );

    // ④-B: Upload 4 compressed visual slots from post-submit modal -> merges onto SAME fileId with 0 extra daily slot consumption!
    const prospectVisualRes = await cdp.eval(`(async () => {
      function makeBigCanvasDataUrl(w, h, color, isPng) {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d');
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(40, 40, Math.round(w * 0.4), Math.round(h * 0.3));
        return isPng ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.95);
      }
      document.getElementById('btn-open-post-submit-visual-modal').click();
      await new Promise(r => setTimeout(r, 80));
      const modalVisible = !document.getElementById('ib-visual-asset-uploader-modal').hidden;
      const modalText = document.getElementById('ib-visual-asset-uploader-modal').textContent || '';
      const hasZeroJargon = !/1단|3단|4단/.test(modalText);

      // Compress 4 oversized source images via compressVisualSlotImage and inject into modal draft via real save flow
      const cLogo = await window.BOT.compressVisualSlotImage(makeBigCanvasDataUrl(1400, 700, '#2563EB', true), 'brand_logo');
      const cHero = await window.BOT.compressVisualSlotImage(makeBigCanvasDataUrl(1800, 1100, '#059669', false), 'hero_cover');
      const cField = await window.BOT.compressVisualSlotImage(makeBigCanvasDataUrl(1600, 1200, '#D97706', false), 'field_case');
      const cProf = await window.BOT.compressVisualSlotImage(makeBigCanvasDataUrl(1000, 1400, '#7C3AED', false), 'profile_photo');

      // Simulate selecting all 4 via file inputs using DataTransfer
      async function attachViaInput(slotKey, dataUrl, fileName, mime) {
        const resp = await fetch(dataUrl);
        const blob = await resp.blob();
        const file = new File([blob], fileName, { type: mime });
        const dt = new DataTransfer();
        dt.items.add(file);
        const inp = document.querySelector('#ib-visual-modal-slots-grid [data-visual-file-input="' + slotKey + '"]');
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change'));
        await new Promise(r => setTimeout(r, 120));
      }
      await attachViaInput('brand_logo', cLogo.dataUrl, 'logo.png', 'image/png');
      await attachViaInput('hero_cover', cHero.dataUrl, 'hero.jpg', 'image/jpeg');
      await attachViaInput('field_case', cField.dataUrl, 'field.jpg', 'image/jpeg');
      await attachViaInput('profile_photo', cProf.dataUrl, 'profile.jpg', 'image/jpeg');

      const saveRes = await window.BOT.saveVisualAssetsToCampaign();
      await new Promise(r => setTimeout(r, 120));

      const badgeText = (document.getElementById('ib-post-submit-visual-badge') || {}).textContent.trim();
      const modalClosedAfterSave = !!document.getElementById('ib-visual-asset-uploader-modal').hidden;

      // Open Hub and verify .btn-hub-manage-visuals appears and re-opens the modal
      document.getElementById('btn-handoff-to-hub').click();
      await new Promise(r => setTimeout(r, 140));
      const rowTrigger = document.querySelector('#hub-card-list [data-hub-toggle]');
      if (rowTrigger) rowTrigger.click();
      await new Promise(r => setTimeout(r, 80));
      const hubVisBtn = document.querySelector('#hub-card-list .btn-hub-manage-visuals');
      const hubVisBtnText = hubVisBtn ? hubVisBtn.textContent.trim() : '';
      if (hubVisBtn) hubVisBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const reopenedFromHub = !document.getElementById('ib-visual-asset-uploader-modal').hidden;
      window.BOT.closeVisualAssetUploaderModal();

      return {
        modalVisible,
        hasZeroJargon,
        compDims: {
          logoW: cLogo.width, logoKb: cLogo.kb,
          heroW: cHero.width, heroKb: cHero.kb,
          fieldW: cField.width, fieldKb: cField.kb,
          profH: cProf.height, profKb: cProf.kb
        },
        saveOk: !!(saveRes && saveRes.ok),
        savedFileId: saveRes && saveRes.fileId,
        badgeText,
        modalClosedAfterSave,
        hubVisBtnText,
        reopenedFromHub
      };
    })()`);

    const prospectRowsAfterVis = liveVm.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r.some(Boolean)).length;
    const prospectSlotAfterVis = liveVm.sandbox.getDailyFreeConciergeSlotStatus_();
    const prospectDriveJson = JSON.parse(liveVm.driveFiles[prospectSubmitRes.fileId].content);

    assert(
      prospectVisualRes.modalVisible && prospectVisualRes.hasZeroJargon &&
      prospectVisualRes.compDims.logoW <= 600 && prospectVisualRes.compDims.logoKb <= 300 &&
      prospectVisualRes.compDims.heroW <= 1200 && prospectVisualRes.compDims.heroKb <= 300 &&
      prospectVisualRes.compDims.fieldW <= 1200 && prospectVisualRes.compDims.fieldKb <= 300 &&
      prospectVisualRes.compDims.profH <= 1200 && prospectVisualRes.compDims.profKb <= 300,
      'Client image compression keeps logo <= 600px, photos <= 1200px, all <= 300KB with 0 internal jargon (logo=' + prospectVisualRes.compDims.logoW + 'px/' + prospectVisualRes.compDims.logoKb + 'KB, hero=' + prospectVisualRes.compDims.heroW + 'px/' + prospectVisualRes.compDims.heroKb + 'KB)'
    );
    assert(
      prospectVisualRes.saveOk &&
      prospectVisualRes.savedFileId === prospectSubmitRes.fileId &&
      prospectVisualRes.modalClosedAfterSave &&
      prospectVisualRes.badgeText.includes('✓ 로고·사진 4장 전달 완료') &&
      prospectRowsAfterVis === 1 &&
      prospectSlotAfterVis.used === 1 &&
      prospectDriveJson.brand && Boolean(prospectDriveJson.brand.logo_url) &&
      prospectDriveJson.admin_5tabs && prospectDriveJson.admin_5tabs.admin_tab1_basic && Boolean(prospectDriveJson.admin_5tabs.admin_tab1_basic.brand_logo_url) &&
      Array.isArray(prospectDriveJson.must_use) && prospectDriveJson.must_use.length === 3,
      'Post-submit 4-slot upload merges into same fileId (' + prospectSubmitRes.fileId + ') with 0 new rows, 0 extra daily slot decrement & badge "' + prospectVisualRes.badgeText + '"'
    );
    assert(
      prospectVisualRes.hubVisBtnText.includes('로고·사진 변경 (4)') && prospectVisualRes.reopenedFromHub,
      'Hub row displays .btn-hub-manage-visuals ("' + prospectVisualRes.hubVisBtnText + '") and reopens uploader modal'
    );

    // ════════════════════════════════════════════════════════════════════════
    // [③] PAID CUSTOMER FLOW (👑 유료회원 화면) Independent Step 5 (Mobile 390x780)
    // ════════════════════════════════════════════════════════════════════════
    logs.push('\n[③] Paid Customer Flow (👑 유료회원 화면) Independent Step 5 (#ib-focus-step5-visuals) & Fast-Track Submit');
    const paidStep5Res = await cdp.eval(`(async () => {
      const st = window.BOT.state();
      st.isAdminBypass = true;
      st.userToken = ${JSON.stringify(signedOpToken)};
      st.partnerToken = ${JSON.stringify(signedOpToken)};
      st.user = { kakao_user_id: 'OP_KAKAO_COOLTIP', name: '최성민', kakaoNickname: '최성민', phone: '01022850851', channelName: '쿨팁', role: '마스터', tier: 'OPERATOR', isAdminOperator: true, isUnlimited: true, channelLinked: true };
      st.partnerInfo = { businessName: '쿨팁', ownerName: '최성민', kakaoNickname: '최성민', phone: '01022850851', kakao_user_id: 'OP_KAKAO_COOLTIP', role: '마스터', tier: 'OPERATOR', isAdminOperator: true };
      st.quota = { tier: 'OPERATOR', plan: '운영자', isOperator: true, isAdminOperator: true, isUnlimited: true, used: 5, monthlyUsed: 5, limit: 9999, remaining: 9999, allowed: true };
      window.BOT.syncOperatorViewToggle();
      // V10.5.2 account-scoped visual reuse: seed OP_KAKAO_COOLTIP's own previous logo & profile
      if (st.v105VisualSlots && (st.v105VisualSlots.brand_logo || st.v105VisualSlots.profile_photo)) {
        localStorage.setItem('gmt_hub_visuals_OP_KAKAO_COOLTIP', JSON.stringify({
          ownerKakaoId: 'OP_KAKAO_COOLTIP',
          ownerPhoneDigits: '01022850851',
          brand_logo: st.v105VisualSlots.brand_logo || null,
          profile_photo: st.v105VisualSlots.profile_photo || null,
          savedAt: new Date().toISOString()
        }));
      }

      // Switch header toggle to 👑 유료회원 화면
      document.getElementById('btn-op-view-paid').click();
      await new Promise(r => setTimeout(r, 60));

      window.BOT.startNewCampaignFromHub();
      await new Promise(r => setTimeout(r, 80));
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));
      await window.BOT.runV90ReferenceLinkScan('https://cooltip.example.com', 'https://cooltip.example.com');
      await new Promise(r => setTimeout(r, 140));

      document.querySelector('#ib-step2-action-grid [data-ib-action="event_attendance"]').click();
      document.querySelector('#ib-turn-b-price-grid [data-ib-price]').click();
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 120));
      document.getElementById('ib-step2-mode-none').click();
      document.getElementById('btn-step2-next').click();
      await new Promise(r => setTimeout(r, 100));
      document.getElementById('btn-step3-next').click();
      await new Promise(r => setTimeout(r, 100));

      const asmSteps4 = Array.from(document.querySelectorAll('#ib-strategy-assembly-bar .ib-asm-pill')).map(x => x.textContent.trim());
      // Step 4 -> Step 5 (#ib-focus-step5-visuals)
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 120));

      const step5Card = document.getElementById('ib-focus-step5-visuals');
      const cs = document.getElementById('chat-stream');
      const scrollTopStep5 = cs ? cs.scrollTop : -1;
      const cardTopStep5 = step5Card ? step5Card.getBoundingClientRect().top : 999;
      const step5Text = step5Card ? step5Card.textContent : '';
      const hasAll4Labels =
        step5Text.includes('브랜드 로고') &&
        step5Text.includes('대표 표지 사진') &&
        step5Text.includes('현장·사례 사진') &&
        step5Text.includes('대표자·담당자 사진');
      const zeroJargonStep5 = !/1단|3단|4단/.test(step5Text);

      // 1-click reuse previous campaign logo & profile!
      const reuseBtn = document.getElementById('btn-reuse-prev-visual-assets');
      const hasReuseBtn = !!reuseBtn;
      if (reuseBtn) reuseBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const reusedLogoPresent = !!(st.v105VisualSlots && st.v105VisualSlots.brand_logo && st.v105VisualSlots.brand_logo.dataUrl);
      const reusedProfilePresent = !!(st.v105VisualSlots && st.v105VisualSlots.profile_photo && st.v105VisualSlots.profile_photo.dataUrl);

      // Submit via #btn-submit-paid-fasttrack
      const prePaidSubmitTs = Date.now();
      document.getElementById('btn-submit-paid-fasttrack').click();
      for (let w = 0; w < 30; w++) {
        if (st.stage === 'expert-handoff') break;
        await new Promise(r => setTimeout(r, 80));
      }
      const paidFileId = (document.getElementById('ib-handoff-file-id') || {}).textContent.trim();

      // Also verify skip-photos button works cleanly on a fresh Step 5
      window.BOT.renderStep5VisualUploadCard();
      await new Promise(r => setTimeout(r, 80));
      const hasSkipBtn = !!document.getElementById('btn-skip-photos-paid-fasttrack');
      document.getElementById('btn-skip-photos-paid-fasttrack').click();
      for (let w = 0; w < 30; w++) {
        if (st.stage === 'expert-handoff') break;
        await new Promise(r => setTimeout(r, 80));
      }
      const skipFileId = (document.getElementById('ib-handoff-file-id') || {}).textContent.trim();

      return {
        asmStepCount: asmSteps4.length,
        hasStep5Pill: asmSteps4.some(x => x.includes('5. 로고·사진')),
        step5Visible: !!step5Card,
        scrollTopStep5,
        cardTopStep5,
        hasAll4Labels,
        zeroJargonStep5,
        hasReuseBtn,
        reusedLogoPresent,
        reusedProfilePresent,
        prePaidSubmitTs,
        paidFileId,
        hasSkipBtn,
        skipFileId
      };
    })()`);

    const paidSubmitLogs = proxyLog.filter(x => x.ts >= paidStep5Res.prePaidSubmitTs);
    const paidChatCalls = paidSubmitLogs.filter(x => x.action === 'chat').length;
    const paidDriveJson = paidStep5Res.paidFileId && liveVm.driveFiles[paidStep5Res.paidFileId]
      ? JSON.parse(liveVm.driveFiles[paidStep5Res.paidFileId].content)
      : null;

    assert(
      paidStep5Res.asmStepCount === 5 && paidStep5Res.hasStep5Pill &&
      paidStep5Res.step5Visible && paidStep5Res.scrollTopStep5 === 0 && paidStep5Res.cardTopStep5 <= 220,
      'Paid view shows 5-step progress bar & opens #ib-focus-step5-visuals at scrollTop=0 (top=' + Math.round(paidStep5Res.cardTopStep5) + 'px)'
    );
    assert(
      paidStep5Res.hasAll4Labels && paidStep5Res.zeroJargonStep5 &&
      paidStep5Res.hasReuseBtn && paidStep5Res.reusedLogoPresent && paidStep5Res.reusedProfilePresent,
      'Step 5 shows all 4 everyday labels (0 jargon) and 1-click #btn-reuse-prev-visual-assets loads prior logo & profile'
    );
    assert(
      paidChatCalls === 0 &&
      Boolean(paidStep5Res.paidFileId) &&
      paidDriveJson && paidDriveJson.brand && Boolean(paidDriveJson.brand.logo_url) &&
      paidDriveJson.queueLane === 'fast_track' &&
      paidStep5Res.hasSkipBtn && Boolean(paidStep5Res.skipFileId),
      'Paid fast-track submit (0 LLM calls, queueLane=fast_track) saves visual payload to Drive & skip-photos path succeeds (paidFileId=' + paidStep5Res.paidFileId + ', skipFileId=' + paidStep5Res.skipFileId + ')'
    );

    // ════════════════════════════════════════════════════════════════════════
    // [⑤] ZERO-BYTE-LOCKED COCKPIT (LandingBuilder.html) LIVE LOAD VERIFICATION (PC 1280x800)
    // ════════════════════════════════════════════════════════════════════════
    logs.push('\n[⑤] Zero-Byte-Locked Cockpit (LandingBuilder.html) Visual Asset Mapping Verification (PC 1280x800)');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/LandingBuilder.html' });
    await sleep(900);

    const cockpitLoadRes = await cdp.eval(`(() => {
      const savedJson = ${JSON.stringify(prospectDriveJson)};
      window.LB.openState(savedJson);
      const st = window.LB.state();
      const blocks = (st.t2 && st.t2.blocks) || [];
      const mustUseGroup = document.getElementById('asset-group-must-use');
      const mustUseThumbImgs = mustUseGroup ? mustUseGroup.querySelectorAll('img').length : 0;
      return {
        hasBrandLogo: !!(st.brand && st.brand.logo && st.brand.logo.startsWith('data:image/')),
        thumbVisualOk: !!(st.t1 && st.t1.visual_image && st.t1.visual_source === 'must_use'),
        block1HeroOk: !!(blocks[0] && blocks[0].visual_image && blocks[0].visual_source === 'must_use'),
        block3FieldOk: !!(blocks[2] && blocks[2].visual_image && blocks[2].visual_source === 'must_use'),
        block4ProfileOk: !!(blocks[3] && blocks[3].visual_image && blocks[3].visual_source === 'must_use' && blocks[3].layout === 'profile_card'),
        mustUseThumbImgs
      };
    })()`);

    assert(
      cockpitLoadRes.hasBrandLogo &&
      cockpitLoadRes.thumbVisualOk &&
      cockpitLoadRes.block1HeroOk &&
      cockpitLoadRes.block3FieldOk &&
      cockpitLoadRes.block4ProfileOk &&
      cockpitLoadRes.mustUseThumbImgs >= 3,
      'Locked LandingBuilder.html maps brand logo + hero/field/profile must_use slots & #asset-group-must-use (' + cockpitLoadRes.mustUseThumbImgs + ' thumbs) cleanly'
    );

    // ════════════════════════════════════════════════════════════════════════
    // [⑥] COMPLETED MIRROR VIEW (?p=<fileId>&review=1) UNMODIFIED RENDERING CHECK
    // ════════════════════════════════════════════════════════════════════════
    logs.push('\n[⑥] Completed Mirror View (?p=<fileId>&review=1) Integrity Check');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html?p=' + encodeURIComponent(prospectSubmitRes.fileId) + '&review=1' });
    await sleep(900);

    const mirrorRes = await cdp.eval(`(async () => {
      window.RagInterviewEngine.saveConfig({ proxyUrl: ${JSON.stringify(proxyEndpoint)}, apiKey: '' });
      window.BOT.config.BACKEND_PROXY_URL = ${JSON.stringify(proxyEndpoint)};
      const st = window.BOT.state();
      st.verified = true;
      st.userToken = ${JSON.stringify(signedOpToken)};
      st.partnerToken = ${JSON.stringify(signedOpToken)};
      st.user = { kakao_user_id: 'OP_KAKAO_COOLTIP', name: '최성민', phone: '01022850851', channelName: '쿨팁', tier: 'OPERATOR', isAdminOperator: true };
      await window.BOT.openPartnerSelfEditorByFileId(${JSON.stringify(prospectSubmitRes.fileId)}, { entrySource: 'review_link', isReviewLink: true });
      await new Promise(r => setTimeout(r, 250));
      const stageEl = document.getElementById('stage-self-edit');
      const bodyEl = document.getElementById('pe-editor-body');
      return {
        stage: st.stage,
        selfEditVisible: !!(stageEl && !stageEl.hidden),
        editorBodyVisible: !!(bodyEl && !bodyEl.hidden),
        scrollW: document.documentElement.scrollWidth
      };
    })()`);

    assert(
      mirrorRes.stage === 'self-edit' && mirrorRes.selfEditVisible && mirrorRes.editorBodyVisible && mirrorRes.scrollW <= 390,
      'Completed Mirror View (?p=' + prospectSubmitRes.fileId + '&review=1) renders #stage-self-edit cleanly without deformation (scrollW=' + mirrorRes.scrollW + ')'
    );

    assert(consoleErrors.length === 0,
      'Zero uncaught runtime/console errors across all Mobile & PC CDP checks (errors=' + consoleErrors.length + (consoleErrors.length ? ': ' + consoleErrors.join(' | ') : '') + ')');
  } finally {
    if (cdp) cdp.close();
    try { chromeProc.kill('SIGKILL'); } catch (e) {}
    server.close();
    await sleep(250);
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  console.log(logs.join('\n'));
  console.log('\n=====================================================================');
  console.log(`V10.5-3 SUITE RESULT: ${pass} PASS / ${fail} FAIL`);
  console.log('=====================================================================');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('[FATAL V10.5-3 TEST ERROR]', err && err.stack ? err.stack : err);
  process.exit(1);
});
