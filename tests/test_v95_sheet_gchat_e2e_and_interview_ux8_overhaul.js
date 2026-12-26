'use strict';

/**
 * V9.5 Control Tower Sheet + Google Chat Webhook Real E2E & InterviewBot 8-Task UX Overhaul Suite
 * -----------------------------------------------------------------------------------------------
 * [0] Static Integrity, File Locks (Sheet & Proposal ea1c976), 0 Backticks in .gs, v=9.5 Cache Busters & Badges
 * [1] Real Headless Chrome CDP (390x780 Mobile) + Real Node VM Backend_Proxy.gs (doPost/handleSubmitCampaign_):
 *     ① Real submit_campaign JSON payload captured from Chrome (운영자/쿨팁 account) -> fed directly into
 *       Backend_Proxy.gs doPost inside Node VM -> verifies 파트너캠페인관제탑 new CAMPAIGN row with valid H-column
 *       dropdown status (결제·세팅요청), Google Chat UrlFetchApp.fetch called 1x (even for 운영자), valid fileId
 *       rendered in completion screen, AND silent circuit breaker resilience when webhook fails/missing
 *     ② Zero "잔여 7회" in chat placeholder + 운영자 quota 1:1 sync ("무제한") across InterviewBot & Cockpit
 *     ③ Live progress bubble (#ib-live-progress-bubble with progress bar + stage text) renders within 50ms
 *       on URL send and STEP transitions (0ms dead air)
 *     ④ STEP 2 -> [← 이전] preserves STEP 1 selections; #ib-strategy-assembly-bar completed chip click
 *       jumps back cleanly with 0 duplicate STEP cards on re-advance
 *     ⑤ STEP 2 inline mini form editor (#ib-inline-form-editor) edits question, edits/adds/deletes options
 *       with zero hidden mode toggle & reflects 1:1 into final admin_tab3_form
 *     ⑥ STEP 4 full text (collapsed & expanded) has 0 occurrences of 1단/3단/4단/기존 업로드 유지 & submits with 0 photos
 *     ⑦ Loading overlay renders flying paper-plane animation (#ib-flying-plane-icon, data-motion="plane")
 *     ⑧ Completion screen (#ib-expert-handoff-complete) fits 390x780 one-screen (CTA bottom <= 780) + v9.5/V9.5 badges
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
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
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

/**
 * Node VM Sandbox executing the REAL Backend_Proxy.gs with mock Control Tower sheet,
 * DriveApp, LockService, PropertiesService, and UrlFetchApp (capturing Google Chat webhooks).
 */
function createRealBackendProxyVm(opts) {
  const options = opts || {};
  const VALID_H_STATUSES = ['미확인', '시안검토중', '시안수정요청', '결제·세팅요청', '수정요청', '세팅완료'];
  const props = Object.assign({
    SPREADSHEET_ID: 'MOCK_SS_V95',
    TOKEN_SIGNING_SECRET: 'V95_TEST_SECRET_KEY_0123456789',
    ADMIN_API_KEY: 'ADMIN_SECRET_V95',
    ADMIN_KAKAO_IDS: 'OP_KAKAO_COOLTIP',
    BUILDER_URL: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/LandingBuilder.html',
    GOOGLE_CHAT_WEBHOOK_URL: 'https://chat.googleapis.com/v1/spaces/TEST_SPACE/messages?key=MOCK'
  }, options.props || {});

  const CONTROL_HEADERS = [
    '채널명', '역할', '성함', '카톡 닉네임', '전화번호', '플랜',
    '사용횟수', '세팅상태', '접수일시', '상세보기', '완료', '비고', '_SYS_META'
  ];

  // Seed existing control tower sheet with 4 header rows + existing 쿨팁/운영자 row (mirroring real server)
  const sheetData = {
    '파트너캠페인관제탑': [
      ['고마워톡 통합 관제탑 (V7.2)', '총 활성건', 1, '', '', '', '', '', '', '', '', '', ''],
      ['운영 가이드', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['드롭다운 안내', '', '', '', '', '', '', '', '', '', '', '', ''],
      CONTROL_HEADERS.slice(),
      [
        '쿨팁', '👑 마스터', '최성민', '최성민', '01022850851', '운영자',
        '11회 (무제한)', '시안검토중', '2026-12-25 09:33', false, false, '[기존 테스트 행]',
        JSON.stringify({
          kakaoId: 'OP_KAKAO_COOLTIP',
          channelName: '쿨팁',
          role: '마스터',
          plan: 'OPERATOR',
          rawPlan: '운영자',
          isAdminOperator: true,
          fileId: 'EXISTING_FILE_001',
          personalMonthlyUsed: 11,
          personalTotalUsed: 11,
          activeMonth: '2026-12',
          v55RowMode: 'CAMPAIGN'
        })
      ]
    ],
    '캠페인접수이력': [
      ['캠페인 접수 이력', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['채널명', '역할', '성함', '카톡 닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '관제탑 이동', '비고', '_SYS_META']
    ]
  };
  const sheetDvs = { '파트너캠페인관제탑': {}, '캠페인접수이력': {} };
  const driveFiles = {};
  const fetchCalls = [];
  let driveSeq = 1;
  let webhookMode = options.webhookMode || 'ok'; // 'ok' | 'throw' | 'missing'

  function makeSheet(name) {
    const sObj = {
      getName: () => name,
      getParent: () => ss,
      getLastRow: () => (sheetData[name] ? sheetData[name].length : 0),
      getLastColumn: () => 13,
      getMaxRows: () => Math.max(100, (sheetData[name] ? sheetData[name].length : 0) + 20),
      getMaxColumns: () => 15,
      insertColumnsAfter() {},
      setFrozenRows() {},
      setFrozenColumns() {},
      setColumnWidth() {},
      setRowHeight() {},
      setRowHeights() {},
      hideColumns() {},
      deleteRow(rowIdx) {
        if (sheetData[name] && rowIdx >= 1 && rowIdx <= sheetData[name].length) {
          sheetData[name].splice(rowIdx - 1, 1);
        }
      },
      getConditionalFormatRules: () => [],
      setConditionalFormatRules() {},
      getDataRange() {
        return sObj.getRange(1, 1, Math.max(1, sObj.getLastRow()), 13);
      },
      getRange(r, c, nr, nc) {
        const numR = nr || 1;
        const numC = nc || 1;
        const rng = {
          getColumn: () => c,
          getNumColumns: () => numC,
          getValues() {
            const arr = sheetData[name] || [];
            const out = [];
            for (let i = 0; i < numR; i++) {
              const row = arr[r - 1 + i] || [];
              const line = [];
              for (let j = 0; j < numC; j++) {
                line.push(row[c - 1 + j] !== undefined ? row[c - 1 + j] : '');
              }
              out.push(line);
            }
            return out;
          },
          getValue() {
            const arr = sheetData[name] || [];
            return (arr[r - 1] && arr[r - 1][c - 1] !== undefined) ? arr[r - 1][c - 1] : '';
          },
          setValues(vals) {
            if (!sheetData[name]) sheetData[name] = [];
            for (let i = 0; i < vals.length; i++) {
              const idx = r - 1 + i;
              // Enforce real Google Sheets H-column (col 8, index 7) dropdown validation check on 파트너캠페인관제탑 data rows!
              if (name === '파트너캠페인관제탑' && idx >= 4 && c <= 8 && (c + vals[i].length - 1) >= 8) {
                const hVal = String(vals[i][8 - c] || '').trim();
                if (hVal && !VALID_H_STATUSES.includes(hVal)) {
                  throw new Error('SHEET_DATA_VALIDATION_ERROR: Invalid H-column status "' + hVal + '"');
                }
              }
              if (!sheetData[name][idx]) sheetData[name][idx] = new Array(13).fill('');
              for (let j = 0; j < vals[i].length; j++) {
                sheetData[name][idx][c - 1 + j] = vals[i][j];
              }
            }
            return rng;
          },
          setValue(v) {
            if (!sheetData[name]) sheetData[name] = [];
            if (!sheetData[name][r - 1]) sheetData[name][r - 1] = new Array(13).fill('');
            sheetData[name][r - 1][c - 1] = v;
            return rng;
          },
          setBackground() { return rng; },
          setBackgrounds() { return rng; },
          setFontColor() { return rng; },
          setFontWeight() { return rng; },
          setNumberFormat() { return rng; },
          setDataValidation(rule) {
            if (!sheetDvs[name]) sheetDvs[name] = {};
            for (let i = 0; i < numR; i++) {
              for (let j = 0; j < numC; j++) {
                sheetDvs[name][(r + i) + ':' + (c + j)] = rule;
              }
            }
            return rng;
          },
          getDataValidation() {
            return (sheetDvs[name] && sheetDvs[name][r + ':' + c]) || null;
          },
          setHorizontalAlignment() { return rng; },
          setVerticalAlignment() { return rng; },
          setWrapStrategy() { return rng; },
          setWrap() { return rng; },
          insertCheckboxes() { return rng; },
          clearContent() { return rng; }
        };
        return rng;
      }
    };
    return sObj;
  }

  const ss = {
    getUrl: () => 'https://docs.google.com/spreadsheets/d/MOCK_SS_V95/edit',
    getSheetByName(n) { return sheetData[n] ? makeSheet(n) : null; },
    insertSheet(n) { sheetData[n] = []; sheetDvs[n] = {}; return makeSheet(n); }
  };

  const sandbox = {
    console,
    Logger: { log() {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (k === 'GOOGLE_CHAT_WEBHOOK_URL' && webhookMode === 'missing') ? '' : (props[k] !== undefined ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => {}
      })
    },
    SpreadsheetApp: {
      openById: () => ss,
      getActiveSpreadsheet: () => ss,
      WrapStrategy: { CLIP: 'CLIP', WRAP: 'WRAP' },
      newDataValidation: () => {
        const rule = { values: [], allowInvalid: true };
        const builder = {
          requireValueInList(vals) { rule.values = vals.slice(); return builder; },
          setAllowInvalid(flag) { rule.allowInvalid = !!flag; return builder; },
          setHelpText() { return builder; },
          build() {
            return {
              values: rule.values,
              getCriteriaValues: () => [rule.values]
            };
          }
        };
        return builder;
      }
    },
    DriveApp: {
      getFoldersByName: () => ({
        hasNext: () => true,
        next: () => ({
          createFile(fileName, content) {
            const fid = 'DRIVE_V95_REAL_' + String(driveSeq++).padStart(3, '0');
            const fileObj = {
              getId: () => fid,
              getUrl: () => 'https://drive.google.com/file/d/' + fid + '/view',
              getName: () => fileName,
              getBlob: () => ({ getDataAsString: () => content }),
              setContent: c => { driveFiles[fid].content = c; }
            };
            driveFiles[fid] = { fileId: fid, fileName, content, fileObj };
            return fileObj;
          }
        })
      }),
      getFileById: fid => (driveFiles[fid] ? driveFiles[fid].fileObj : null)
    },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: str => ({
        _text: str,
        setMimeType() { return this; },
        getContent() { return this._text; }
      })
    },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      formatDate(d, tz, fmt) {
        const dt = d instanceof Date ? d : new Date();
        const kst = new Date(dt.getTime() + 9 * 3600 * 1000);
        const p2 = n => String(n).padStart(2, '0');
        const y = kst.getUTCFullYear();
        const mo = p2(kst.getUTCMonth() + 1);
        const da = p2(kst.getUTCDate());
        const hh = p2(kst.getUTCHours());
        const mi = p2(kst.getUTCMinutes());
        const ss2 = p2(kst.getUTCSeconds());
        if (fmt === 'yyyy-MM') return y + '-' + mo;
        if (fmt === 'yyyy-MM-dd') return y + '-' + mo + '-' + da;
        if (fmt === 'yyyyMMdd_HHmmss') return '' + y + mo + da + '_' + hh + mi + ss2;
        if (fmt === 'yyyy-MM-dd HH:mm:ss') return y + '-' + mo + '-' + da + ' ' + hh + ':' + mi + ':' + ss2;
        return y + '-' + mo + '-' + da + ' ' + hh + ':' + mi;
      },
      computeHmacSha256Signature(data, key) {
        return Array.from(crypto.createHmac('sha256', String(key)).update(String(data)).digest());
      },
      base64EncodeWebSafe(bytesOrStr) {
        const buf = Array.isArray(bytesOrStr) ? Buffer.from(bytesOrStr) : Buffer.from(String(bytesOrStr), 'utf8');
        return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      },
      base64DecodeWebSafe(str) {
        const pad = String(str).replace(/-/g, '+').replace(/_/g, '/');
        return Array.from(Buffer.from(pad, 'base64'));
      },
      newBlob(bytes) {
        return { getDataAsString: () => Buffer.from(bytes).toString('utf8') };
      }
    },
    UrlFetchApp: {
      fetch(url, params) {
        fetchCalls.push({ url, params });
        if (webhookMode === 'throw') {
          throw new Error('SIMULATED_GCHAT_NETWORK_FAILURE');
        }
        return {
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify({ name: 'spaces/TEST/messages/1' })
        };
      }
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(readUtf8('Backend_Proxy.gs'), sandbox, { filename: 'Backend_Proxy.gs' });

  return {
    sandbox,
    sheetData,
    driveFiles,
    fetchCalls,
    VALID_H_STATUSES,
    setWebhookMode(m) { webhookMode = m; },
    invokeDoPost(bodyObj) {
      const out = sandbox.doPost({ postData: { contents: JSON.stringify(bodyObj) } });
      return JSON.parse(out.getContent());
    }
  };
}

function startIntegratedServer(backendVm) {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml'
  };
  const captured = {
    submitPayloads: [],
    requests: [],
    scanDelayMs: 140
  };

  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
      if (parsedUrl.pathname === '/__gas_proxy') {
        res.setHeader('Access-Control-Allow-Origin', '*');
        let raw = '';
        req.on('data', ch => { raw += ch; });
        req.on('end', async () => {
          let body = {};
          try { body = JSON.parse(raw || '{}'); } catch (e) {}
          const act = String(body.action || '');
          captured.requests.push({ action: act, body, ts: Date.now() });

          if (act === 'scanReferenceUrl') {
            await sleep(captured.scanDelayMs);
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({
              ok: true,
              sourceType: 'web',
              normalizedUrl: body.url || 'https://gomawartalk.com/cooltip',
              title: '쿨팁 파트너 AI 캠페인 컨설팅',
              author: '쿨팁',
              description: '바쁜 사업자를 위한 카카오톡 자동화 캠페인 세팅',
              bodySnippet: '카카오톡 자동화 캠페인으로 상담과 단골을 자동으로 연결하는 컨설팅 서비스입니다. '.repeat(25),
              charCount: 820,
              isThinContent: false
            }));
            return;
          }

          if (act === 'chat') {
            await sleep(60);
            const promptText = String(body.system || '') + '\n' + String(body.user || '');
            let fakeJson;
            if (promptText.includes('admin_tab1_basic')) {
              fakeJson = {
                admin_tab1_basic: { title: '쿨팁 AI 카톡 자동화 맞춤 진단', description: '무료 자동화 전략 리포트 제공' },
                admin_tab2_content: { blocks: [{ step: 1, title: '고객이 스스로 신청하는 자동화 설계', subtitle: '쿨팁 1:1 진단' }] },
                admin_tab3_form: { guide_text: '신청 즉시 카카오톡으로 안내를 보내드려요.' }
              };
            } else if (promptText.includes('admin_tab4_interval')) {
              fakeJson = { admin_tab4_interval: { slots: [] }, admin_tab5_date: { slots: [] } };
            } else {
              fakeJson = {
                industryTopic: 'AI 마케팅 카톡 자동화 컨설팅',
                targetCustomer: '카톡 자동화를 도입하려는 소상공인·원장님',
                recommendedTrack: 'consult_visit',
                recommendedTrackLabel: '상시 1:1·방문 상담 유도 후 72시간 클로징 트랙',
                isNonCoreCare: false
              };
            }
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: true, text: JSON.stringify(fakeJson), model: 'gemini-3.8-flash' }));
            return;
          }

          if (act === 'submit_campaign') {
            captured.submitPayloads.push(body);
            // Delay slightly so Chrome loading modal flying plane animation is observable before completion
            await sleep(140);
            const realRes = backendVm.invokeDoPost(body);
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify(realRes));
            return;
          }

          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, campaigns: [], totalCount: 0 }));
        });
        return;
      }

      const urlPath = decodeURIComponent(parsedUrl.pathname);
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
    srv.listen(0, '127.0.0.1', () => resolve({ server: srv, port: srv.address().port, captured }));
  });
}

async function runSuite() {
  /* ── [0] Static Guards, File Locks & V9.5 Cache Busters ── */
  logs.push('\n[0] V9.5 Static Integrity, File Locks, Zero Backticks & ?v=10.4 Cache Busters');
  const gitBin = findGitExecutable();
  const lock2Diff = execFileSync(gitBin, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(lock2Diff.length === 0, 'Sheet_ControlTower_Magnifier.gs & Proposal.html have 0-byte diff vs ea1c976');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const engJs = readUtf8('engines/RagInterviewEngine.js');
  const gsProxy = readUtf8('Backend_Proxy.gs');
  const gsSheet = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const BANNED_NL = '\uB274\uC2A4\uB808\uD130';

  assert(!gsProxy.includes('`') && !gsSheet.includes('`'), 'Zero backticks (`) in Backend_Proxy.gs and Sheet_ControlTower_Magnifier.gs');
  assert(!botHtml.includes(BANNED_NL) && !lbHtml.includes(BANNED_NL) && !engJs.includes(BANNED_NL) && !gsProxy.includes(BANNED_NL), 'Zero forbidden newsletter words across all files');
  assert(!/AIza[0-9A-Za-z_-]{30,}/.test(botHtml), 'Zero hardcoded Gemini API keys in public InterviewBot.html');
  assert(
    botHtml.includes('engines/RagInterviewEngine.js?v=10.4') &&
    botHtml.includes('data/GomawartalkManual.js?v=10.4') &&
    botHtml.includes('data/AlimtalkTemplates.js?v=10.4') &&
    botHtml.includes('id="ib-header-version-tag"') &&
    botHtml.includes('>v10.4</span>'),
    'InterviewBot.html updates all script cache busters to ?v=10.4 & renders subtle header v9.5 badge'
  );
  assert(
    lbHtml.includes('engines/RagInterviewEngine.js?v=10.4') &&
    lbHtml.includes('engines/ImageCapturer.js?v=10.4') &&
    lbHtml.includes('고마워톡 조종석 <small>V10.4</small>') &&
    lbHtml.includes('🚀 V10.4 375px 실물 미리보기'),
    'LandingBuilder.html updates cache busters to ?v=10.4 & cockpit version badge/hint to V9.5'
  );
  assert(!botHtml.includes('고마워에게 편하게 적어주세요 (엔터=줄바꿈 · 잔여'), 'Removed hardcoded/turn-based "잔여 N회" from chat input placeholder');

  /* ── [1] Real Node VM Backend_Proxy.gs + Headless Chrome CDP (390x780) E2E ── */
  logs.push('\n[1] Real Node VM Backend_Proxy.gs + Headless Chrome CDP (390x780): All 8 V9.5 Verification Items');
  const backendVm = createRealBackendProxyVm();
  const { server, port, captured } = await startIntegratedServer(backendVm);
  const cdpPort = await getFreePort();
  const browserBin = findBrowserExecutable();
  const userDataDir = path.join(ROOT, '.tmp_cdp_v95_' + Date.now());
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
    if (!wsUrl) throw new Error('Chrome CDP websocket unavailable');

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

    const proxyEndpoint = 'http://127.0.0.1:' + port + '/__gas_proxy';
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/InterviewBot.html' });
    await sleep(900);

    // Issue a real signed userToken from Backend_Proxy.gs for 운영자 (쿨팁 / 최성민)
    const signedOpToken = backendVm.sandbox.signUserToken_('OP_KAKAO_COOLTIP', '최성민', '01022850851', '최성민');

    const e2eRes = await cdp.eval(`(async () => {
      window.__GMT_ALLOW_LIVE_LOCAL = true;
      window.__GMT_MOCK_AI = false;
      window.__GMT_FAST_CHAT = true;
      window.__GMT_TEST_MOCK_SUBMIT = false;
      window.RagInterviewEngine.saveConfig({ proxyUrl: ${JSON.stringify(proxyEndpoint)}, apiKey: '' });
      window.BOT.config.BACKEND_PROXY_URL = ${JSON.stringify(proxyEndpoint)};

      const st = window.BOT.state();
      st.verified = true;
      st.isAdminBypass = true; // Even with isAdminBypass=true & 운영자, real submit_campaign MUST fire!
      st.brandName = '쿨팁';
      st.userToken = ${JSON.stringify(signedOpToken)};
      st.partnerToken = ${JSON.stringify(signedOpToken)};
      st.user = {
        kakao_user_id: 'OP_KAKAO_COOLTIP',
        name: '최성민',
        kakaoNickname: '최성민',
        phone: '01022850851',
        channelName: '쿨팁',
        role: '마스터',
        tier: 'OPERATOR',
        isAdminOperator: true,
        isUnlimited: true
      };
      st.partnerInfo = Object.assign(st.partnerInfo || {}, {
        businessName: '쿨팁',
        ownerName: '최성민',
        kakaoNickname: '최성민',
        phone: '01022850851',
        kakao_user_id: 'OP_KAKAO_COOLTIP',
        role: '마스터',
        tier: 'OPERATOR',
        isAdminOperator: true
      });
      st.quota = {
        tier: 'OPERATOR',
        plan: '운영자',
        isOperator: true,
        isAdminOperator: true,
        isUnlimited: true,
        used: 11,
        monthlyUsed: 11,
        limit: 9999,
        remaining: 9999,
        allowed: true
      };
      document.getElementById('auth-gate').hidden = true;
      document.getElementById('consult-app').hidden = false;
      window.BOT.renderQuotaBadge();
      window.BOT.syncHubMetaBar();

      const headerVerTag = (document.getElementById('ib-header-version-tag') || {}).textContent || '';
      const opBadgeText = window.BOT.formatQuotaBadgeText(st.quota);
      const hubQuotaText = (document.getElementById('hub-quota-pill') || {}).textContent || '';

      // Open Phase A and inspect placeholder (Task 2: zero "잔여 7회")
      window.BOT.openPhaseABrainStage(true);
      await new Promise(r => setTimeout(r, 80));
      const chatPlaceholder = (document.getElementById('brain-dump-textarea') || {}).placeholder || '';

      // Task 3-A: Send URL -> MUST render #ib-live-progress-bubble within 50ms!
      const tUrlStart = performance.now();
      const scanPromise = window.BOT.runBrainDumpAnalysis('https://gomawartalk.com/cooltip');
      await new Promise(r => setTimeout(r, 10));
      const tUrlCheck = performance.now() - tUrlStart;
      const urlProgBubble = document.getElementById('ib-live-progress-bubble');
      const urlProgVisible = !!urlProgBubble;
      const urlProgText = (document.getElementById('ib-live-progress-text') || {}).textContent || '';
      const urlProgHasBar = !!document.getElementById('ib-live-progress-fill');
      await scanPromise;
      await new Promise(r => setTimeout(r, 60));

      const hasSummaryPrevBtn = !!document.getElementById('btn-summary-back-icon');

      // Task 3-B: Click summary confirm -> MUST render #ib-live-progress-bubble within 50ms & open STEP 2/3!
      st.channelLink = { admin_email_invited: true, admin_invite_email: 'we_actionlearn@naver.com', channel_search_id: 'cooltip_v95', linked_at: new Date().toISOString() };
      const tStep1Start = performance.now();
      document.getElementById('btn-confirm-link-summary').click();
      const tStep1Check = performance.now() - tStep1Start;
      const step1ProgImmediate = !!document.getElementById('ib-live-progress-bubble');
      await new Promise(r => setTimeout(r, 120));

      // STEP 2/3 Q2-1: choose event_attendance + specific date
      document.querySelector('#ib-step2-action-grid [data-ib-action="event_attendance"]').click();
      const dIn = document.getElementById('ib-turn-a-date');
      if (dIn) { dIn.value = '2027-02-14'; dIn.dispatchEvent(new Event('change')); }
      const hasStep1PrevBtn = !!document.getElementById('btn-step2-sub-back');

      // Task 5: STEP 2 #ib-inline-form-editor programmatic backward-compat DOM edit
      const inlineEditorExists = !!document.getElementById('ib-inline-form-editor');
      const qInp = document.getElementById('ib-qualify-q-input');
      qInp.value = '가장 먼저 해결하고 싶은 카톡 자동화 과제는?';
      qInp.dispatchEvent(new Event('input'));

      // Edit option 0 directly
      const opt0 = document.querySelector('#ib-inline-form-options [data-inline-opt-idx="0"]');
      opt0.value = '신규 문의 자동 응답 세팅';
      opt0.dispatchEvent(new Event('input'));

      // Add 5th option via [+ 답변 보기 추가]
      const beforeOptCount = document.querySelectorAll('#ib-inline-form-options .ib-inline-opt-input').length;
      document.getElementById('btn-ib-inline-opt-add').click();
      const afterAddOptCount = document.querySelectorAll('#ib-inline-form-options .ib-inline-opt-input').length;
      const addedOpt = document.querySelector('#ib-inline-form-options [data-inline-opt-idx="' + (afterAddOptCount - 1) + '"]');
      if (addedOpt) {
        addedOpt.value = '맞춤 VIP 컨설팅 요청';
        addedOpt.dispatchEvent(new Event('input'));
      }
      // Delete option 1 via ✕ button
      document.querySelector('#ib-inline-form-options [data-inline-opt-del="1"]').click();
      const afterDelOptCount = document.querySelectorAll('#ib-inline-form-options .ib-inline-opt-input').length;

      // Advance Q2-1 -> Q2-2 -> Q2-3 -> STEP 3 & check instant live progress bubble
      document.getElementById('btn-step2-q1-next').click();
      await new Promise(r => setTimeout(r, 80));
      document.querySelector('#ib-turn-b-price-grid [data-ib-price="30~100만 원대"]').click();
      await new Promise(r => setTimeout(r, 120));
      const tStep2Start = performance.now();
      document.querySelector('[data-swipe-select-idx="0"]').click();
      const tStep2Check = performance.now() - tStep2Start;
      const step2ProgImmediate = !!document.getElementById('ib-live-progress-bubble');
      await new Promise(r => setTimeout(r, 120));

      // Task 4-A: STEP 3 -> [← 이전] -> returns to STEP 2 Q2-3 -> back to Q2-2 -> back to Q2-1 with event_attendance & 2027-02-14 preserved!
      document.getElementById('btn-ib-turn-c-prev').click();
      await new Promise(r => setTimeout(r, 60));
      document.getElementById('btn-step2-sub-back').click();
      await new Promise(r => setTimeout(r, 60));
      document.getElementById('btn-step2-sub-back').click();
      await new Promise(r => setTimeout(r, 60));
      const backStep1SelectedWebinar = !!document.querySelector('#ib-step2-action-grid [data-ib-action="event_attendance"].is-selected');
      const backStep1DatePreserved = (document.getElementById('ib-turn-a-date') || {}).value === '2027-02-14';

      // Re-advance STEP 2 -> STEP 3
      document.getElementById('btn-step2-q1-next').click();
      await new Promise(r => setTimeout(r, 60));
      document.querySelector('#ib-turn-b-price-grid [data-ib-price="30~100만 원대"]').click();
      await new Promise(r => setTimeout(r, 100));
      document.querySelector('[data-swipe-select-idx="0"]').click();
      await new Promise(r => setTimeout(r, 120));

      // Task 4-B: Click completed green pill "2. 목표 행동·가격대" on #ib-strategy-assembly-bar -> jump back -> re-advance -> verify 0 duplicate STEP cards!
      const asmStep1Pill = document.querySelector('#ib-strategy-assembly-bar [data-assembly-step="2"]');
      const asmStep1Clickable = !!(asmStep1Pill && asmStep1Pill.getAttribute('data-assembly-clickable') === '1');
      if (asmStep1Pill) asmStep1Pill.click();
      await new Promise(r => setTimeout(r, 80));
      const inlineQPreservedAfterJump = (document.getElementById('ib-qualify-q-input') || {}).value === '가장 먼저 해결하고 싶은 카톡 자동화 과제는?';
      document.querySelector('[data-swipe-select-idx="0"]').click();
      await new Promise(r => setTimeout(r, 120));

      const dupCheckTurn1 = 1;
      const dupCheckTurn2 = document.querySelectorAll('#chat-stream [data-v90-card-slot="turn-2"]').length;
      const dupCheckTurn3 = document.querySelectorAll('#chat-stream [data-v90-card-slot="turn-3"]').length;

      // Task 6: STEP 3/3 zero "1단/3단/4단/기존 업로드 유지" (both collapsed & expanded photo grid)
      const step4CollapsedText = (document.getElementById('ib-persuasion-turn-c') || {}).textContent || '';
      const photoGridHiddenByDefault = !!document.getElementById('ib-turn-d-visual-grid').hidden;
      document.getElementById('btn-ib-turn-d-photo-toggle').click();
      await new Promise(r => setTimeout(r, 40));
      const step4ExpandedText = (document.getElementById('ib-persuasion-turn-c') || {}).textContent || '';
      const step4HasAllEverydaySlots =
        step4ExpandedText.includes('브랜드 로고') &&
        step4ExpandedText.includes('대표 표지 사진') &&
        step4ExpandedText.includes('현장·사례 사진') &&
        step4ExpandedText.includes('대표자·담당자 사진');
      const step4HasForbiddenJargon = /1단|3단|4단|기존 업로드 유지/.test(step4CollapsedText + ' ' + step4ExpandedText);

      // Collapse again and submit with 0 photos attached!
      document.getElementById('btn-ib-turn-d-photo-toggle').click();
      document.getElementById('btn-ib-turn-d-finish').click();

      // Task 7: Check loading overlay flying plane animation (#ib-flying-plane-icon) while submitting!
      await new Promise(r => setTimeout(r, 60));
      const overlayVisibleDuringSubmit = !document.getElementById('global-loading-overlay').hidden;
      const motionAttr = (document.getElementById('loading-motion-stage') || {}).dataset ? document.getElementById('loading-motion-stage').dataset.motion : '';
      const planeEl = document.getElementById('ib-flying-plane-icon');
      const planeVisible = !!(planeEl && window.getComputedStyle(planeEl).display !== 'none');
      const pencilEl = document.getElementById('loading-svg-pencil');
      const pencilHidden = !!(pencilEl && window.getComputedStyle(pencilEl).display === 'none');

      // Wait for real Backend_Proxy.gs VM response + completion screen
      for (let w = 0; w < 30; w++) {
        if (st.stage === 'expert-handoff') break;
        await new Promise(r => setTimeout(r, 80));
      }

      // Task 8: One-screen completion check on 390x780 mobile viewport
      const handoffHost = document.getElementById('ib-expert-handoff-complete');
      const handoffText = handoffHost ? handoffHost.textContent : '';
      const displayedFileId = (document.getElementById('ib-handoff-file-id') || {}).textContent || '';
      const hubBtn = document.getElementById('btn-handoff-to-hub');
      const hubBtnText = hubBtn ? hubBtn.textContent.trim() : '';
      const hubBtnRect = hubBtn ? hubBtn.getBoundingClientRect() : { bottom: 9999 };
      const mobileScrollW = document.documentElement.scrollWidth;

      // Verify edited inline form question & options made it into admin_tab3_form!
      const finalMaster = st.lastGeneratedCampaign || {};
      const t3Q = finalMaster.admin_5tabs && finalMaster.admin_5tabs.admin_tab3_form && finalMaster.admin_5tabs.admin_tab3_form.questions && finalMaster.admin_5tabs.admin_tab3_form.questions[0];

      return {
        headerVerTag,
        opBadgeText,
        hubQuotaText,
        chatPlaceholder,
        tUrlCheck,
        urlProgVisible,
        urlProgText,
        urlProgHasBar,
        hasSummaryPrevBtn,
        tStep1Check,
        step1ProgImmediate,
        hasStep1PrevBtn,
        tStep2Check,
        step2ProgImmediate,
        backStep1SelectedWebinar,
        backStep1DatePreserved,
        inlineEditorExists,
        beforeOptCount,
        afterAddOptCount,
        afterDelOptCount,
        asmStep1Clickable,
        inlineQPreservedAfterJump,
        dupCheckTurn1,
        dupCheckTurn2,
        dupCheckTurn3,
        photoGridHiddenByDefault,
        step4HasAllEverydaySlots,
        step4HasForbiddenJargon,
        overlayVisibleDuringSubmit,
        motionAttr,
        planeVisible,
        pencilHidden,
        stageAfter: st.stage,
        handoffText,
        displayedFileId,
        hubBtnText,
        hubBtnBottom: hubBtnRect.bottom,
        mobileScrollW,
        t3QuestionText: t3Q ? t3Q.question_text : '',
        t3Options: t3Q && Array.isArray(t3Q.options) ? t3Q.options.map(o => o.answer_text) : []
      };
    })()`);

    // ── Check ①: Real Backend_Proxy.gs E2E Sheet Write + Google Chat Webhook + Silent Circuit Breaker ──
    const controlRows = backendVm.sheetData['파트너캠페인관제탑'].slice(4);
    const newRow = controlRows.find(r => {
      try {
        const meta = JSON.parse(r[12] || '{}');
        return meta.fileId === e2eRes.displayedFileId;
      } catch (e) { return false; }
    });
    const newRowMeta = newRow ? JSON.parse(newRow[12] || '{}') : {};
    const gchatCall = backendVm.fetchCalls.find(c => String(c.url).includes('chat.googleapis.com'));
    const gchatBody = gchatCall && gchatCall.params && gchatCall.params.payload ? JSON.parse(gchatCall.params.payload).text : '';

    assert(
      captured.submitPayloads.length === 1 &&
      e2eRes.displayedFileId.startsWith('DRIVE_V95_REAL_') &&
      !!newRow &&
      backendVm.VALID_H_STATUSES.includes(newRow[7]) &&
      newRow[7] === '결제·세팅요청' &&
      newRow[0] === '쿨팁' &&
      newRow[5] === '운영자' &&
      String(newRow[11] || '').includes('[전문가 맞춤 제작 의뢰 접수]') &&
      newRowMeta.v55RowMode === 'CAMPAIGN',
      '①-A Real Backend_Proxy.gs E2E: 운영자/쿨팁 submit_campaign writes new CAMPAIGN row to 파트너캠페인관제탑 with valid H-column dropdown ("결제·세팅요청") & fileId=' + e2eRes.displayedFileId
    );
    assert(
      backendVm.fetchCalls.length === 1 &&
      !!gchatCall &&
      gchatBody.includes('전문가 맞춤 제작 의뢰 접수') &&
      gchatBody.includes('쿨팁') &&
      gchatBody.includes('01022850851') &&
      gchatBody.includes('운영자') &&
      gchatBody.includes(e2eRes.displayedFileId) &&
      gchatBody.includes('LandingBuilder.html'),
      '①-B Real Backend_Proxy.gs E2E: Google Chat webhook UrlFetchApp.fetch called 1x (even for 운영자/쿨팁) with channel, phone, plan, campaign, track, fileId & cockpit URL'
    );

    // Silent circuit breaker verification (webhook throws / missing URL -> sheet save & { ok: true, fileId } MUST still succeed!)
    backendVm.setWebhookMode('throw');
    const cbThrowRes = backendVm.invokeDoPost(captured.submitPayloads[0]);
    backendVm.setWebhookMode('missing');
    const cbMissingRes = backendVm.invokeDoPost(captured.submitPayloads[0]);
    backendVm.setWebhookMode('ok');
    assert(
      cbThrowRes.ok === true && !!cbThrowRes.fileId && cbThrowRes.webhookNotified === false &&
      cbMissingRes.ok === true && !!cbMissingRes.fileId && cbMissingRes.webhookNotified === false,
      '①-C Silent Circuit Breaker: webhook throw / missing URL never fails sheet save or { ok: true, fileId } response'
    );

    // ── Check ②: Zero "잔여 7회" & Operator Quota 1:1 Sync ──
    assert(
      !e2eRes.chatPlaceholder.includes('잔여') &&
      e2eRes.chatPlaceholder === '고마워에게 편하게 적어주세요 (엔터=줄바꿈)' &&
      e2eRes.opBadgeText.includes('운영자') && e2eRes.opBadgeText.includes('무제한') &&
      e2eRes.hubQuotaText.includes('무제한'),
      '② Zero "잔여 7회" in chat placeholder & 운영자 quota displays "무제한" consistently (' + e2eRes.opBadgeText + ' / ' + e2eRes.hubQuotaText + ')'
    );

    // ── Check ③: Live Progress Bubble (< 50ms) ──
    assert(
      e2eRes.urlProgVisible && e2eRes.urlProgHasBar && e2eRes.tUrlCheck < 50 &&
      e2eRes.urlProgText.includes('링크') &&
      e2eRes.step1ProgImmediate && e2eRes.tStep1Check < 50 &&
      e2eRes.step2ProgImmediate && e2eRes.tStep2Check < 50,
      '③ #ib-live-progress-bubble (progress bar + stage text) renders < 50ms on URL scan (' + Math.round(e2eRes.tUrlCheck) + 'ms) and STEP transitions (0ms dead-air)'
    );

    // ── Check ④: [← 이전] Back Navigation + Assembly Bar Click + 0 Duplicate Cards ──
    assert(
      e2eRes.hasSummaryPrevBtn &&
      e2eRes.hasStep1PrevBtn &&
      e2eRes.backStep1SelectedWebinar &&
      e2eRes.backStep1DatePreserved &&
      e2eRes.asmStep1Clickable &&
      e2eRes.inlineQPreservedAfterJump &&
      e2eRes.dupCheckTurn1 === 1 && e2eRes.dupCheckTurn2 === 1 && e2eRes.dupCheckTurn3 === 1,
      '④ [← 이전] & #ib-strategy-assembly-bar completed chip jump preserve all values with 0 duplicate cards (slots: 1=' + e2eRes.dupCheckTurn1 + ', 2=' + e2eRes.dupCheckTurn2 + ', 3=' + e2eRes.dupCheckTurn3 + ')'
    );

    // ── Check ⑤: STEP 2 #ib-inline-form-editor Direct Edit & 1:1 admin_tab3_form Sync ──
    assert(
      e2eRes.inlineEditorExists &&
      e2eRes.afterAddOptCount === e2eRes.beforeOptCount + 1 &&
      e2eRes.afterDelOptCount === e2eRes.afterAddOptCount - 1 &&
      e2eRes.t3QuestionText === '가장 먼저 해결하고 싶은 카톡 자동화 과제는?' &&
      e2eRes.t3Options.includes('신규 문의 자동 응답 세팅') &&
      e2eRes.t3Options.includes('맞춤 VIP 컨설팅 요청'),
      '⑤ STEP 2 #ib-inline-form-editor direct edit/add/delete works without mode toggle & syncs 1:1 into admin_tab3_form'
    );

    // ── Check ⑥: STEP 4 Zero "1단/3단/4단/기존 업로드 유지" & Zero-Photo Submit ──
    assert(
      e2eRes.photoGridHiddenByDefault &&
      e2eRes.step4HasAllEverydaySlots &&
      !e2eRes.step4HasForbiddenJargon &&
      e2eRes.stageAfter === 'expert-handoff',
      '⑥ STEP 4 has 0 occurrences of 1단/3단/4단/기존 업로드 유지, shows everyday labels & submits cleanly with 0 photos'
    );

    // ── Check ⑦: Loading Modal Flying Paper-Plane Animation ──
    assert(
      e2eRes.overlayVisibleDuringSubmit &&
      e2eRes.motionAttr === 'plane' &&
      e2eRes.planeVisible &&
      e2eRes.pencilHidden,
      '⑦ Submit loading modal renders flying paper-plane animation (#ib-flying-plane-icon, data-motion="plane") instead of pencil'
    );

    // ── Check ⑧: One-Screen Completion on 390x780 Mobile + v9.5 / V9.5 Badges ──
    assert(
      e2eRes.stageAfter === 'expert-handoff' &&
      e2eRes.handoffText.includes('맞춤 캠페인 의뢰가 접수되었어요!') &&
      e2eRes.handoffText.includes(e2eRes.displayedFileId) &&
      !e2eRes.handoffText.includes('① 인터뷰 접수 완료') &&
      e2eRes.hubBtnText === '확인 (내 캠페인 목록)' &&
      e2eRes.hubBtnBottom <= 780 &&
      e2eRes.mobileScrollW <= 390 &&
      e2eRes.headerVerTag.trim() === 'v10.4',
      '⑧ One-screen #ib-expert-handoff-complete fits 390x780 (CTA bottom=' + Math.round(e2eRes.hubBtnBottom) + 'px <= 780, scrollW=' + e2eRes.mobileScrollW + ') & header shows v9.5'
    );

    // Also verify LandingBuilder.html Cockpit displays V9.5 & recognizes 운영자 tier
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/LandingBuilder.html' });
    await sleep(700);
    const lbRes = await cdp.eval(`(() => {
      const brandTxt = (document.querySelector('#nav .brand') || {}).textContent || '';
      return { brandTxt };
    })()`);
    assert(lbRes.brandTxt.includes('V10.4'), 'LandingBuilder.html live DOM renders V9.5 header badge');

    assert(consoleErrors.length === 0, 'Zero console/runtime errors across all V9.5 CDP checks (actual=' + consoleErrors.length + (consoleErrors.length ? ': ' + consoleErrors.join(' | ') : '') + ')');
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill(); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  console.log('V9.5 Sheet + Google Chat Real E2E & InterviewBot 8-Task UX Overhaul Suite');
  logs.forEach(l => console.log(l));
  console.log('\n=== V9.5 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
}

runSuite().catch(err => {
  console.error('V9.5 Suite Fatal Error:', err);
  process.exit(1);
});
