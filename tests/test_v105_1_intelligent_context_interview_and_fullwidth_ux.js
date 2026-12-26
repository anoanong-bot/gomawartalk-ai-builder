'use strict';

/**
 * V10.5-1 Intelligent Context-Aware Interview (Live Gemini Fuel) & Modern AI Full-Width Focus Canvas UX Suite
 * -----------------------------------------------------------------------------------------------------------
 * [0] 4-File 0-Byte Lock Verification, Static Integrity, Zero Clichés, v10.5-1 Badge & Engine Cache Buster
 * [1] Pure Engine Verification: detectCommercialOfferPresence (non-commercial comedy vs commercial offer),
 *     buildDynamicContextualInterviewFuelFallback, generateContextualInterviewFuelOptions (0 clichés)
 * [2] Real Headless Chrome CDP (390x780 Mobile):
 *     ① Full-width focus card (>= 345px), no old avatar column, 0px horizontal overflow, 0 vertical char breaks
 *     ② Non-commercial YouTube comedy scan -> Intelligent Reverse-Question Card -> bottom chat resolves real offer
 *     ③ Manual selection (✓) + [다음 →] advance (0 auto-advance across Steps 1~4)
 *     ④ Real-time Gemini proxy 1-shot contextual fuel call -> Steps 2/3/4 dynamically populated, 0 cliché pollution
 *     ⑤ Happy Call 2-option radio separated exclusively into Step 3 (신청폼 설계), 0 logo/photo UI across Steps 1~4
 *     ⑥ Collapsed 1-line completed summary bars (`✓ ... [수정]`) & back (`←`) navigation + Blueprint transition
 *     ⑦ Completed Mirror View (`?p=<fileId>&review=1`, `expert_ready`) intact rendering check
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
      const masked = (b1 & 0x80) !== 0;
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
      const maskBytes = masked ? 4 : 0;
      if (this.buf.length < offset + maskBytes + len) return;
      let payload = this.buf.slice(offset + maskBytes, offset + maskBytes + len);
      if (masked) {
        const m = this.buf.slice(offset, offset + 4);
        payload = Buffer.from(payload);
        for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3];
      }
      this.buf = this.buf.slice(offset + maskBytes + len);
      if (opcode === 0x8) return;
      if (opcode === 0x9) { this._sendRaw(0xA, payload); continue; }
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
  _sendRaw(opcode, payloadBuf) {
    const len = payloadBuf.length;
    const mask = crypto.randomBytes(4);
    let header;
    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | len;
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
    this.socket.write(Buffer.concat([header, mask, masked]));
  }
  send(method, params) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this._sendRaw(0x1, Buffer.from(JSON.stringify({ id, method, params: params || {} }), 'utf8'));
    });
  }
  async evalJson(expr) {
    const r = await this.send('Runtime.evaluate', {
      expression: `(async () => { ${expr} })()`,
      awaitPromise: true,
      returnByValue: true
    });
    if (r && r.exceptionDetails) {
      throw new Error('Browser eval exception: ' + JSON.stringify(r.exceptionDetails));
    }
    return r && r.result ? r.result.value : undefined;
  }
  close() {
    try { if (this.socket) this.socket.destroy(); } catch (e) {}
  }
}

async function run() {
  logs.push('================ V10.5-1 INTELLIGENT CONTEXT INTERVIEW & FULL-WIDTH UX SUITE ================');

  // ── [0] 4-File 0-Byte Lock Verification & Static Integrity ──
  logs.push('[0] 4-File 0-Byte Lock Guard, Static Integrity, Zero Clichés & v10.5-1 Badge');
  const gitExe = findGitExecutable();
  const diffEa = execFileSync(gitExe, ['diff', 'ea1c976', '--', 'Sheet_ControlTower_Magnifier.gs', 'Proposal.html'], { cwd: ROOT, encoding: 'utf8' });
  assert(diffEa.length === 0, 'Locked 0-byte diff vs ea1c976 for Sheet_ControlTower_Magnifier.gs & Proposal.html');

  const diff023 = execFileSync(gitExe, ['diff', '0236f05', '--', 'LandingBuilder.html', 'Backend_Proxy.gs'], { cwd: ROOT, encoding: 'utf8' });
  assert(diff023.length === 0, 'Locked 0-byte diff vs 0236f05 for LandingBuilder.html & Backend_Proxy.gs');

  const ibSrc = readUtf8('InterviewBot.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const lbSrc = readUtf8('LandingBuilder.html');
  const bpSrc = readUtf8('Backend_Proxy.gs');

  const FORBIDDEN_NL = '\uB274\uC2A4\uB808\uD130';
  assert(!ibSrc.includes(FORBIDDEN_NL) && !engSrc.includes(FORBIDDEN_NL) && !lbSrc.includes(FORBIDDEN_NL) && !bpSrc.includes(FORBIDDEN_NL),
    'Zero Kakao Alimtalk forbidden word across all core files');
  const ibWithoutIntro = ibSrc.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', '');
  assert(!ibWithoutIntro.includes('대표님') && !ibWithoutIntro.includes('사장님'),
    'Zero honoree forbidden terms in InterviewBot.html');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(ibSrc) && !/AIzaSy[A-Za-z0-9_-]{20,}/.test(engSrc),
    'Zero hardcoded Gemini API keys in InterviewBot.html or RagInterviewEngine.js');
  assert(ibSrc.includes('id="ib-header-version-tag" aria-label="버전 10.5-2">v10.5-2</span>'),
    'InterviewBot.html mini version badge updated to v10.5-2');
  assert(ibSrc.includes('engines/RagInterviewEngine.js?v=10.5.2'),
    'InterviewBot.html loads engines/RagInterviewEngine.js?v=10.5.2');
  assert(lbSrc.includes('<small>V10.4</small>'),
    'LandingBuilder.html remains locked at V10.4');

  const CLICHE_LIST = ['내 체형·취향', '승인·매출 변화', '내 사업·상황 숫자', '첫 방문 고객 한정 1회 체험'];
  const clicheHitsInSource = CLICHE_LIST.filter(c => ibSrc.includes(c) || engSrc.includes(c));
  assert(clicheHitsInSource.length === 0,
    'Zero hardcoded cliché strings remain in InterviewBot.html or RagInterviewEngine.js (hits=' + clicheHitsInSource.length + ')');

  // ── [1] Pure Engine Verification ──
  logs.push('\n[1] Pure Engine Verification (Commercial Offer Branching & Dynamic Contextual Fuel)');
  const engCtx = {
    window: {},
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
    Promise,
    setTimeout,
    clearTimeout,
    localStorage: { getItem: () => '', setItem: () => {}, removeItem: () => {} },
    location: { protocol: 'file:', hostname: '' }
  };
  engCtx.window = engCtx;
  vm.createContext(engCtx);
  vm.runInContext(engSrc, engCtx, { filename: 'RagInterviewEngine.js' });
  const Eng = engCtx.RagInterviewEngine;

  const comedyOfferCheck = Eng.detectCommercialOfferPresence({
    sourceType: 'youtube',
    title: '2000년대 학원 추억 및 Y2K 감성 코미디 콘텐츠',
    description: '2000년대 초등 시절 추억과 공감 코미디! 댓글 참여하고 구독과 좋아요 부탁해요',
    bodySnippet: '2000년대 학원 추억 공감 코미디 영상입니다. 댓글 참여 유도 및 채널 구독·입소문 확산'
  });
  assert(comedyOfferCheck.has_clear_commercial_offer === false && comedyOfferCheck.detected_offer_name === '',
    'detectCommercialOfferPresence flags Y2K comedy YouTube video as non-commercial (has_clear_commercial_offer=false, empty offer name)');

  const commercialOfferCheck = Eng.detectCommercialOfferPresence({
    sourceType: 'web',
    title: '초등 사고력 수학 온라인 특강 수강 신청 모집',
    description: '초등학생 학부모를 위한 사고력 수학 온라인 특강 30만원대 정규반 모집 및 무료 진단 안내',
    bodySnippet: '사고력 수학 온라인 특강 수강 신청 안내 및 커리큘럼'
  });
  assert(commercialOfferCheck.has_clear_commercial_offer === true && commercialOfferCheck.detected_offer_name.includes('사고력 수학'),
    'detectCommercialOfferPresence detects explicit commercial offer (has_clear_commercial_offer=true)');

  const dynFallback = Eng.buildDynamicContextualInterviewFuelFallback({
    coreOfferName: '초등 사고력 수학 온라인 특강',
    industryTopic: '초등 사고력 수학',
    targetCustomer: '초등학생 학부모',
    desired_customer_action: 'direct_purchase',
    priceBand: '30~100만 원대'
  });
  const fbJson = JSON.stringify(dynFallback);
  assert(
    dynFallback.step2_free_benefits.length === 3 &&
    dynFallback.step3_form_question && dynFallback.step3_form_question.options.length >= 3 &&
    dynFallback.step4_core_strengths.length === 3 &&
    dynFallback.step4_hesitations.length === 4 &&
    fbJson.includes('초등 사고력 수학') &&
    CLICHE_LIST.every(c => !fbJson.includes(c)),
    'Dynamic fallback builds full Steps 2/3/4 schema using partner offer words with 0 hardcoded clichés'
  );

  // ── [2] Real Headless Chrome CDP (390x780 Mobile) ──
  logs.push('\n[2] Real Headless Chrome CDP (390x780 Mobile InterviewBot.html E2E Verification)');
  const port = await getFreePort();
  const cdpPort = await getFreePort();
  const proxyCalls = [];

  const mockExpertCampaign = {
    handoff_status: 'expert_ready',
    meta: {
      brand_name: '사고력수학랩',
      campaign_title: '초등 사고력 수학 온라인 특강',
      handoff_status: 'expert_ready'
    },
    partner_info: { channel_name: '사고력수학랩' },
    tab1_landing: {
      admin_title: '초등 사고력 수학 무료 진단 가이드',
      admin_desc: '초등 학부모를 위한 사고력 수학 핵심 학습 로드맵을 무료로 보내드립니다.'
    },
    tab2_landing_content: {
      blocks_1000px: [
        { type: 'hero', headline: '초등 사고력 수학, 집에서 15분 만에 감 잡는 법', body: '무료 진단 가이드를 카톡으로 바로 받아보세요.' }
      ]
    },
    tab3_form: {
      fields: [{ label: '현재 가장 고민되는 수학 영역은 무엇인가요?', type: 'radio', options: ['연산 실수', '서술형 문제', '사고력 확장'] }]
    },
    admin_5tabs: {
      tab1_landing: { admin_title: '초등 사고력 수학 무료 진단 가이드', admin_desc: '핵심 학습 로드맵 무료 제공' },
      tab2_form: { question: '현재 가장 고민되는 수학 영역은 무엇인가요?', options: ['연산 실수', '서술형 문제', '사고력 확장'], sheet_field: 'my.고민유형' },
      tab3_immediate: { title: '무료 진단 가이드 도착 안내', body: '신청하신 초등 사고력 수학 무료 진단 가이드가 도착했습니다.' },
      tab4_interval: [{ offsetDays: 1, title: '사고력 수학 핵심 원리 1일차', body: '아이 눈높이 사고력 확장 핵심 기준을 확인해 보세요.' }],
      tab5_date: []
    },
    campaign_core_context: {
      lead_magnet: '초등 사고력 수학 무료 진단 가이드',
      core_offer: { name: '초등 사고력 수학 온라인 특강', price_band: '30~100만 원대' },
      aha_moment: '하루 15분 놀이식 사고력 교구로 아이가 먼저 수학 문제를 풀겠다고 나설 때'
    }
  };

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1:' + port);
    if (u.pathname === '/mock-proxy') {
      if (req.method === 'GET') {
        const act = u.searchParams.get('action') || '';
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        if (act === 'load' || act === 'get_partner_campaign') {
          return res.end(JSON.stringify({
            ok: true,
            fileId: u.searchParams.get('fileId') || 'file_v105_ready',
            campaign: mockExpertCampaign,
            data: mockExpertCampaign,
            rowMeta: { settingStatus: '세팅완료', settingConfirmed: true, handoff_status: 'expert_ready' }
          }));
        }
        return res.end(JSON.stringify({ ok: true, remaining: 3, limit: 3 }));
      }
      let body = '';
      req.on('data', ch => { body += ch; });
      req.on('end', () => {
        let payload = {};
        try { payload = JSON.parse(body || '{}'); } catch (e) {}
        proxyCalls.push({ action: payload.action, chatPhase: payload.chatPhase, userText: payload.userText || '', url: payload.url || '' });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });

        if (payload.action === 'scan_url') {
          return res.end(JSON.stringify({
            ok: true,
            sourceType: 'youtube',
            normalizedUrl: payload.url || 'https://youtu.be/y2kComedy99',
            title: '2000년대 학원 추억 및 Y2K 감성 코미디 콘텐츠',
            author: '추억코미디TV',
            description: '2000년대 초등 시절 추억과 공감 코미디! 댓글 참여 유도 및 채널 구독·입소문 확산',
            bodySnippet: '2000년대 학원 추억 및 Y2K 감성 코미디 콘텐츠입니다. 그 시절 학원 셔틀버스와 구몬 밀린 추억 공감 예능 영상! 댓글 참여와 구독 부탁해요.',
            charCount: 168,
            isThinContent: false
          }));
        }

        if (payload.action === 'chat' && payload.chatPhase === 'link_scan_summary') {
          return res.end(JSON.stringify({
            ok: true,
            reply: JSON.stringify({
              industryTopic: '2000년대 학원 추억 및 Y2K 감성 코미디 콘텐츠',
              targetCustomer: '2000년대 초등 시절 추억과 공감 코미디를 즐기는 대중',
              recommendedTrack: 'consult_visit',
              recommendedTrackLabel: '댓글 참여 유도 및 채널 구독·입소문 확산',
              has_clear_commercial_offer: false,
              detectedOfferName: '',
              recommendedAction: 'consult_inquiry',
              recommendedPriceBand: '상담 후 견적'
            })
          }));
        }

        if (payload.action === 'chat' && payload.chatPhase === 'interview_contextual_fuel') {
          return res.end(JSON.stringify({
            ok: true,
            reply: JSON.stringify({
              step2_free_benefits: [
                {
                  tag: '추천 1 · 레벨 진단 PDF',
                  title: '초등 사고력 수학 학년별 핵심 유형 자가 진단표 PDF',
                  reason: '우리 아이 사고력 수학 수준을 집에서 5분 만에 무료로 확인해 볼 수 있어 학부모 신청률이 높습니다.'
                },
                {
                  tag: '추천 2 · 무료 맛보기 워크북',
                  title: '초등 사고력 수학 온라인 특강 핵심 맛보기 문제집 10선',
                  reason: '결제 전에 실제 수업 문제 난이도와 흥미도를 직접 체험해 볼 수 있어 전환 장벽을 낮춥니다.'
                },
                {
                  tag: '추천 3 · 학부모 로드맵',
                  title: '연산에서 서술형·사고력 수학으로 넘어가는 학년별 로드맵',
                  reason: '초등 수학 공부 방향을 고민하는 학부모가 카톡을 남기고 바로 받아보고 싶어하는 실속 자료입니다.'
                }
              ],
              step3_form_question: {
                question: '우리 아이 초등 사고력 수학에서 지금 가장 먼저 잡아주고 싶은 부분은 무엇인가요?',
                options: [
                  '문장제·서술형 문제를 스스로 이해하는 힘',
                  '단순 연산 실수 줄이고 풀이 습관 잡기',
                  '수학을 지루해하지 않고 흥미 붙이기',
                  '상위권 심화·경시 기초 탄탄하게 다지기'
                ],
                fallback_text: '사고력 수학 맞춤'
              },
              step4_core_strengths: [
                {
                  title: '암기식 문제 풀이가 아니라 아이 스스로 원리를 발견하는 15분 사고력 수업',
                  sub: '정답만 외우는 학원과 다르게 아이가 풀이 과정을 말로 설명하는 변화를 보여줍니다.'
                },
                {
                  title: '실제 수강 학부모들이 남긴 서술형 점수 상승과 자기주도 습관 변화 후기',
                  sub: '비슷한 학년 아이의 실제 변화 사례가 학부모의 등록 결정을 앞당깁니다.'
                },
                {
                  title: '온라인 특강 수강 후 매주 1:1 오답 피드백으로 끝까지 챙기는 관리 시스템',
                  sub: '온라인 강의는 완강이 어렵다는 걱정을 밀착 피드백 체계로 해소합니다.'
                }
              ],
              step4_hesitations: [
                '온라인 특강이라 아이가 집중해서 끝까지 들을지 걱정',
                '30~100만 원대 수강료 대비 실제 성적·습관 변화가 있을지 의심',
                '현재 다니는 학원 숙제와 병행할 시간이 부족할까 봐',
                '우리 아이 현재 수학 수준에 난이도가 너무 어렵지 않을지 고민'
              ]
            })
          }));
        }

        if (payload.action === 'get_partner_campaign') {
          return res.end(JSON.stringify({
            ok: true,
            fileId: payload.fileId || 'file_v105_ready',
            campaign: mockExpertCampaign,
            data: mockExpertCampaign,
            rowMeta: { settingStatus: '세팅완료', settingConfirmed: true, handoff_status: 'expert_ready' }
          }));
        }

        return res.end(JSON.stringify({ ok: true, remaining: 3, limit: 3 }));
      });
      return;
    }

    const relPath = decodeURIComponent(u.pathname.replace(/^\/+/, '')) || 'InterviewBot.html';
    const fullPath = path.join(ROOT, relPath);
    if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    const mime = ext === '.html' ? 'text/html; charset=utf-8'
      : ext === '.js' ? 'application/javascript; charset=utf-8'
      : ext === '.css' ? 'text/css; charset=utf-8'
      : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    res.end(fs.readFileSync(fullPath));
  });

  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));

  const browserExe = findBrowserExecutable();
  const userDataDir = path.join(ROOT, 'tests', '.tmp_v105_1_profile_' + Date.now());
  const browserProc = spawn(browserExe, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--remote-debugging-port=' + cdpPort,
    '--window-size=390,780',
    '--user-data-dir=' + userDataDir,
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    let targets = null;
    for (let i = 0; i < 40; i++) {
      try {
        targets = await httpGetJson('http://127.0.0.1:' + cdpPort + '/json');
        if (Array.isArray(targets) && targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl)) break;
      } catch (e) {}
      await sleep(150);
    }
    const pageTarget = targets && targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
    assert(!!pageTarget, 'Headless Chrome CDP target connected');

    cdp = new MinimalCdpClient(pageTarget.webSocketDebuggerUrl);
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
    cdp.on('Runtime.exceptionThrown', params => {
      consoleErrors.push(JSON.stringify(params));
    });

    const baseUrl = 'http://127.0.0.1:' + port + '/InterviewBot.html?v=10.5.1';
    await cdp.send('Page.navigate', { url: baseUrl });
    await sleep(900);

    // Configure local proxy + enable live local proxy call for our mock Gemini server
    const initInfo = await cdp.evalJson(`
      window.__GMT_ALLOW_LIVE_LOCAL = true;
      window.BOT.config.BACKEND_PROXY_URL = 'http://127.0.0.1:${port}/mock-proxy';
      if (window.RagInterviewEngine && window.RagInterviewEngine.saveConfig) {
        window.RagInterviewEngine.saveConfig({ proxyUrl: 'http://127.0.0.1:${port}/mock-proxy' });
      }
      localStorage.clear();
      const st = window.BOT.state();
      st.verified = true;
      st.user = { kakao_user_id: 'v105_user', channelName: '쿨팁', phone: '010-1234-5678', tier: '가망고객' };
      st.partnerInfo = { ownerName: '김파트너', businessName: '사고력수학랩', phone: '010-1234-5678', tier: '가망고객' };
      st.quota = { tier: '가망고객', limit: 2, used: 0, remaining: 2, allowed: true, channelName: '쿨팁' };
      st.partnerToken = 'tok_v105';
      st.userToken = 'tok_v105';
      document.querySelectorAll('#gate-auth, #partner-gate, #login-gate, #quota-blocked-gate').forEach(el => { el.hidden = true; });
      if (document.getElementById('consult-app')) document.getElementById('consult-app').hidden = false;
      window.BOT.goStage('brain');
      return {
        verTag: (document.getElementById('ib-header-version-tag') || {}).textContent || '',
        viewportW: window.innerWidth
      };
    `);
    assert(initInfo.verTag === 'v10.5-2', 'Mobile 390x780 header version tag renders v10.5-2 (got: ' + initInfo.verTag + ')');
    assert(initInfo.viewportW === 390, 'Viewport width verified at 390px');

    // ── ③ Non-Commercial YouTube Comedy Scan -> Intelligent Reverse-Question Card ──
    const step1ReverseRes = await cdp.evalJson(`
      await window.BOT.runV90ReferenceLinkScan('https://youtu.be/y2kComedy99', 'https://youtu.be/y2kComedy99');
      await new Promise(r => setTimeout(r, 120));
      const revCard = document.getElementById('ib-step1-reverse-question-card');
      const comCard = document.getElementById('ib-link-summary-gate');
      const rect = revCard ? revCard.getBoundingClientRect() : null;
      const cs = document.getElementById('chat-stream');
      const visibleAvatars = Array.from(document.querySelectorAll('#chat-stream .chat-bot-avatar')).filter(el => el.offsetParent !== null);
      const bottomBar = document.getElementById('brain-dump-textarea');
      const asmTexts = Array.from(document.querySelectorAll('#ib-strategy-assembly-bar .ib-asm-pill')).map(p => p.textContent.trim());
      const st = window.BOT.state();
      const visibleLogoOrFile = Array.from(document.querySelectorAll('#chat-stream input[type="file"], #chat-stream #ib-v90-logo-slot')).filter(el => el.offsetParent !== null);
      return {
        hasReverseCard: !!revCard,
        hasCommercialCardPrematurely: !!comCard,
        reverseCardText: revCard ? revCard.textContent : '',
        cardWidth: rect ? Math.round(rect.width) : 0,
        docOverflow: document.documentElement.scrollWidth - window.innerWidth,
        chatOverflow: cs ? (cs.scrollWidth - cs.clientWidth) : 0,
        visibleAvatarCount: visibleAvatars.length,
        coreOfferCopiedComedy: Boolean(st.v90 && st.v90.coreDraft && st.v90.coreDraft.core_offer && st.v90.coreDraft.core_offer.name),
        bottomChatActive: Boolean(bottomBar && bottomBar.offsetParent !== null && !bottomBar.disabled),
        asmTexts,
        visibleLogoOrFileCount: visibleLogoOrFile.length
      };
    `);

    assert(step1ReverseRes.hasReverseCard && !step1ReverseRes.hasCommercialCardPrematurely,
      'Non-commercial comedy YouTube scan opens Intelligent Reverse-Question Card first (no mechanical offer/action card)');
    assert(
      step1ReverseRes.reverseCardText.includes('2000년대 학원 추억 및 Y2K 감성 코미디 콘텐츠') &&
      step1ReverseRes.reverseCardText.includes('최종적으로 안내하거나 판매하고 싶은 상품·서비스'),
      'Reverse-question card summarizes detected content and asks for actual commercial product/goal'
    );
    assert(!step1ReverseRes.coreOfferCopiedComedy,
      'Comedy content topic is NOT copied into core_offer.name');
    assert(step1ReverseRes.cardWidth >= 345,
      'Full-width focus card width >= 345px on 390px mobile (measured: ' + step1ReverseRes.cardWidth + 'px)');
    assert(step1ReverseRes.visibleAvatarCount === 0,
      'Legacy left purple avatar column is completely hidden in focus canvas');
    assert(step1ReverseRes.docOverflow <= 0 && step1ReverseRes.chatOverflow <= 0,
      'Zero horizontal overflow on 390px mobile (docOverflow=' + step1ReverseRes.docOverflow + ', chatOverflow=' + step1ReverseRes.chatOverflow + ')');
    assert(step1ReverseRes.bottomChatActive,
      'Universal bottom chat input stays active and unlocked during Step 1 reverse-question');
    assert(
      step1ReverseRes.asmTexts.length === 4 &&
      step1ReverseRes.asmTexts[0].includes('1. 목표 상품') &&
      step1ReverseRes.asmTexts[1].includes('2. 신청페이지') &&
      step1ReverseRes.asmTexts[2].includes('3. 신청폼') &&
      step1ReverseRes.asmTexts[3].includes('4. 카톡 시리즈'),
      'Top progress bar displays 4 outcome-centric stages: 1. 목표 상품 → 2. 신청페이지 → 3. 신청폼 → 4. 카톡 시리즈'
    );
    assert(step1ReverseRes.visibleLogoOrFileCount === 0,
      'Zero logo/photo upload UI exposed on Step 1 reverse-question');

    // Submit real product via universal bottom chat input!
    const step1ResolvedRes = await cdp.evalJson(`
      const ta = document.getElementById('brain-dump-textarea');
      ta.value = '초등 사고력 수학 온라인 특강';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('btn-gemini-send').click();
      await new Promise(r => setTimeout(r, 150));

      const comCard = document.getElementById('ib-link-summary-gate');
      const offerVal = (document.getElementById('ib-turn-b-offer-name') || {}).value || '';
      // Tap a price chip and verify ZERO auto-advance!
      const priceChip = document.querySelector('#ib-link-summary-gate [data-ib-price="30~100만 원대"]');
      if (priceChip) priceChip.click();
      await new Promise(r => setTimeout(r, 180));
      const stillOnStep1AfterPriceTap = !!document.getElementById('ib-link-summary-gate') && !document.getElementById('ib-persuasion-turn-b');
      const priceChipSelected = Boolean(priceChip && priceChip.classList.contains('is-selected'));
      // Verify Happy Call is NOT in Step 1!
      const happyCallInStep1 = !!document.getElementById('ib-happycall-radio-group') || !!document.getElementById('ib-turn-a-phone-toggle');
      const rect = comCard ? comCard.getBoundingClientRect() : null;
      return {
        hasComCard: !!comCard,
        offerVal,
        stillOnStep1AfterPriceTap,
        priceChipSelected,
        happyCallInStep1,
        cardWidth: rect ? Math.round(rect.width) : 0
      };
    `);

    assert(step1ResolvedRes.hasComCard && step1ResolvedRes.offerVal === '초등 사고력 수학 온라인 특강',
      'Submitting real product via bottom chat resolves Step 1 commercial offer cleanly (' + step1ResolvedRes.offerVal + ')');
    assert(step1ResolvedRes.stillOnStep1AfterPriceTap && step1ResolvedRes.priceChipSelected,
      'Step 1 price chip tap highlights ✓ selection WITHOUT auto-advancing');
    assert(!step1ResolvedRes.happyCallInStep1,
      'Happy Call contact toggle is completely removed from Step 1');
    assert(step1ResolvedRes.cardWidth >= 345,
      'Step 1 commercial card width >= 345px (measured: ' + step1ResolvedRes.cardWidth + 'px)');

    // ── ④ Click [다음 →] on Step 1 -> Live Gemini 1-Shot Contextual Fuel -> Step 2 ──
    const step2Res = await cdp.evalJson(`
      document.getElementById('btn-confirm-link-summary').click();
      await new Promise(r => setTimeout(r, 320));

      const card2 = document.getElementById('ib-persuasion-turn-b');
      const rect = card2 ? card2.getBoundingClientRect() : null;
      const summaryBars = Array.from(document.querySelectorAll('#ib-focus-completed-stack .ib-focus-summary-bar')).map(b => b.textContent.trim());
      const hasSwipeDeck = !!document.getElementById('ib-free-benefit-swipe-deck');
      document.getElementById('btn-step2-hint-toggle').click();
      const benefitCards = Array.from(document.querySelectorAll('[data-step2-hint-idx]'));
      // Tap 2nd benefit hint row and verify ZERO auto-advance!
      if (benefitCards[1]) benefitCards[1].click();
      await new Promise(r => setTimeout(r, 180));
      const stillOnStep2AfterTap = !!document.getElementById('ib-persuasion-turn-b') && !document.getElementById('ib-focus-step-3');
      const secondCardSelected = Boolean(benefitCards[1] && benefitCards[1].classList.contains('is-applied'));
      const happyCallInStep2 = !!document.getElementById('ib-happycall-radio-group') || !!document.getElementById('ib-turn-a-phone-toggle');
      const visibleLogoOrFile = Array.from(document.querySelectorAll('#chat-stream input[type="file"], #chat-stream #ib-v90-logo-slot')).filter(el => el.offsetParent !== null);
      const cardText = card2 ? card2.textContent : '';
      return {
        hasCard2: !!card2,
        cardWidth: rect ? Math.round(rect.width) : 0,
        summaryBars,
        hasSwipeDeck,
        benefitCount: benefitCards.length,
        stillOnStep2AfterTap,
        secondCardSelected,
        happyCallInStep2,
        visibleLogoOrFileCount: visibleLogoOrFile.length,
        cardText,
        bottomChatActive: Boolean(document.getElementById('brain-dump-textarea') && !document.getElementById('brain-dump-textarea').disabled)
      };
    `);

    const fuelApiCalls = proxyCalls.filter(c => c.action === 'chat' && c.chatPhase === 'interview_contextual_fuel');
    assert(fuelApiCalls.length === 1,
      'Step 1 [다음 →] triggers real-time Gemini proxy 1-shot contextual fuel call (count=' + fuelApiCalls.length + ')');
    assert(step2Res.hasCard2 && step2Res.cardWidth >= 345,
      'Step 2 (신청페이지 설계) renders full-width >= 345px (measured: ' + step2Res.cardWidth + 'px)');
    assert(!step2Res.hasSwipeDeck && step2Res.benefitCount === 3,
      'Old horizontal swipe deck (#ib-free-benefit-swipe-deck) removed; 3 vertical full-width Gemini benefit cards rendered');
    assert(step2Res.cardText.includes('초등 사고력 수학') && CLICHE_LIST.every(c => !step2Res.cardText.includes(c)),
      'Step 2 benefits dynamically match partner offer with 0 cliché pollution');
    assert(step2Res.stillOnStep2AfterTap && step2Res.secondCardSelected,
      'Step 2 benefit card tap highlights ✓ selection WITHOUT auto-advancing');
    assert(!step2Res.happyCallInStep2 && step2Res.visibleLogoOrFileCount === 0,
      'Zero Happy Call UI and 0 logo/photo slots on Step 2');
    assert(step2Res.summaryBars.length === 1 && step2Res.summaryBars[0].includes('1. 목표 상품') && step2Res.summaryBars[0].includes('초등 사고력 수학 온라인 특강'),
      'Completed Step 1 collapses into 1-line summary bar above Step 2 card');

    // ── ⑤ Click [다음 →] on Step 2 -> Step 3 (신청폼 설계 + 해피콜 분리) & Back/Edit Test ──
    const step3Res = await cdp.evalJson(`
      document.getElementById('btn-step2-next').click();
      await new Promise(r => setTimeout(r, 150));

      const card3 = document.getElementById('ib-focus-step-3');
      const rect = card3 ? card3.getBoundingClientRect() : null;
      const summaryBars = Array.from(document.querySelectorAll('#ib-focus-completed-stack .ib-focus-summary-bar')).map(b => b.textContent.trim());
      const happyCallBox = document.getElementById('ib-happycall-section');
      const kakaoOnlyBtn = document.getElementById('btn-happycall-kakao-only');
      const phoneYesBtn = document.getElementById('btn-happycall-phone-yes');
      const defaultKakaoSelected = Boolean(kakaoOnlyBtn && kakaoOnlyBtn.classList.contains('is-selected'));

      // Tap Happy Call Yes radio and verify ZERO auto-advance + ✓ state update
      if (phoneYesBtn) phoneYesBtn.click();
      await new Promise(r => setTimeout(r, 160));
      const stillOnStep3AfterHappyCallTap = !!document.getElementById('ib-focus-step-3') && !document.getElementById('ib-persuasion-turn-c');
      const phoneYesSelected = Boolean(phoneYesBtn && phoneYesBtn.classList.contains('is-selected'));
      const needsPhoneState = Boolean(window.BOT.state().v90.coreDraft.needs_phone_call);

      // Measure vertical char splitting on all buttons and badges inside Step 3
      const splitBadges = [];
      Array.from(card3.querySelectorAll('button, .ib-v90-badge, .ib-choice-tag, .ib-choice-check-badge')).forEach(el => {
        const txt = (el.textContent || '').trim();
        const r = el.getBoundingClientRect();
        if (txt.length >= 2 && txt.length <= 4 && r.height > 44 && r.width < 36) {
          splitBadges.push(txt + '(' + Math.round(r.width) + 'x' + Math.round(r.height) + ')');
        }
      });

      const visibleLogoOrFile = Array.from(document.querySelectorAll('#chat-stream input[type="file"], #chat-stream #ib-v90-logo-slot')).filter(el => el.offsetParent !== null);
      const cardText = card3 ? card3.textContent : '';

      // Test [수정] on Step 2 summary bar -> jumps back to Step 2, then [다음 →] returns to Step 3!
      const editStep2Btn = document.querySelector('[data-summary-edit-step="2"]');
      if (editStep2Btn) editStep2Btn.click();
      await new Promise(r => setTimeout(r, 100));
      const jumpedBackToStep2 = !!document.getElementById('ib-persuasion-turn-b');
      document.getElementById('btn-step2-next').click();
      await new Promise(r => setTimeout(r, 100));
      const returnedToStep3 = !!document.getElementById('ib-focus-step-3');

      return {
        hasCard3: !!card3,
        cardWidth: rect ? Math.round(rect.width) : 0,
        summaryBars,
        hasHappyCallBox: !!happyCallBox,
        happyCallDescOk: Boolean(happyCallBox && happyCallBox.textContent.includes('신청폼에서 이름과 번호를 별도 수집합니다')),
        defaultKakaoSelected,
        stillOnStep3AfterHappyCallTap,
        phoneYesSelected,
        needsPhoneState,
        splitBadges,
        visibleLogoOrFileCount: visibleLogoOrFile.length,
        cardText,
        jumpedBackToStep2,
        returnedToStep3
      };
    `);

    assert(step3Res.hasCard3 && step3Res.cardWidth >= 345,
      'Step 3 (신청폼 설계) renders full-width >= 345px (measured: ' + step3Res.cardWidth + 'px)');
    assert(step3Res.hasHappyCallBox && step3Res.happyCallDescOk && step3Res.defaultKakaoSelected,
      'Step 3 houses Happy Call 2-option radio with explicit name/phone collection notice and default Kakao-only ✓');
    assert(step3Res.stillOnStep3AfterHappyCallTap && step3Res.phoneYesSelected && step3Res.needsPhoneState,
      'Step 3 Happy Call tap updates ✓ & needs_phone_call=true WITHOUT auto-advancing');
    assert(step3Res.splitBadges.length === 0,
      'Zero vertical character splitting (선/택 bug) on badges/buttons (splits=' + step3Res.splitBadges.length + ')');
    assert(step3Res.cardText.includes('초등 사고력 수학') && CLICHE_LIST.every(c => !step3Res.cardText.includes(c)),
      'Step 3 classifying question dynamically matches partner offer with 0 cliché pollution');
    assert(step3Res.summaryBars.length === 2 && step3Res.jumpedBackToStep2 && step3Res.returnedToStep3,
      'Completed Steps 1 & 2 collapse into 1-line summary bars and [수정] jumps back cleanly');
    assert(step3Res.visibleLogoOrFileCount === 0,
      'Zero logo/photo upload UI exposed on Step 3');

    // ── ⑥ Click [다음 →] on Step 3 -> Step 4 (카톡 시리즈 설계) -> [설계 결과 확인하기 →] -> Blueprint ──
    const step4Res = await cdp.evalJson(`
      document.getElementById('btn-step3-next').click();
      await new Promise(r => setTimeout(r, 150));

      const card4 = document.getElementById('ib-persuasion-turn-c');
      const rect = card4 ? card4.getBoundingClientRect() : null;
      const summaryBars = Array.from(document.querySelectorAll('#ib-focus-completed-stack .ib-focus-summary-bar')).map(b => b.textContent.trim());
      const strengthCards = Array.from(document.querySelectorAll('#ib-step3-aha-chips [data-ib-aha-chip]'));
      const hesitationChips = Array.from(document.querySelectorAll('#ib-turn-c-obj-grid [data-ib-obj]'));
      const visibleLogoOrFile = Array.from(document.querySelectorAll('#chat-stream input[type="file"], #chat-stream #ib-v90-logo-slot, #chat-stream [data-v90-photo-slot], #chat-stream #ib-turn-d-visual-box')).filter(el => el.offsetParent !== null);
      const cardText = card4 ? card4.textContent : '';

      // Open Step 4 hint accordion & tap 2nd strength hint -> verify applied without auto-advance
      document.getElementById('btn-step4-hint-toggle').click();
      if (strengthCards[1]) strengthCards[1].click();
      await new Promise(r => setTimeout(r, 140));
      const stillOnStep4AfterTap = !!document.getElementById('ib-persuasion-turn-c');
      const secondStrengthSelected = Boolean(strengthCards[1] && strengthCards[1].classList.contains('is-applied'));

      // Check circular ← back button from Step 4 -> Step 3 -> back to Step 4
      document.getElementById('btn-ib-turn-c-prev').click();
      await new Promise(r => setTimeout(r, 100));
      const backToStep3Ok = !!document.getElementById('ib-focus-step-3');
      document.getElementById('btn-step3-next').click();
      await new Promise(r => setTimeout(r, 100));

      // Click [설계 결과 확인하기 →] -> #stage-blueprint
      document.getElementById('btn-ib-turn-d-finish').click();
      await new Promise(r => setTimeout(r, 320));
      const bpView = document.getElementById('ib-strategic-blueprint-view');
      const bpReady = Boolean(bpView && bpView.getAttribute('data-blueprint-ready') === '1');
      const bpText = bpView ? bpView.textContent : '';

      return {
        hasCard4: !!card4,
        cardWidth: rect ? Math.round(rect.width) : 0,
        summaryBarsCount: summaryBars.length,
        strengthCount: strengthCards.length,
        hesitationCount: hesitationChips.length,
        visibleLogoOrFileCount: visibleLogoOrFile.length,
        cardText,
        stillOnStep4AfterTap,
        secondStrengthSelected,
        backToStep3Ok,
        bpReady,
        bpText
      };
    `);

    const fuelApiCallsAfterAll = proxyCalls.filter(c => c.action === 'chat' && c.chatPhase === 'interview_contextual_fuel');
    assert(fuelApiCallsAfterAll.length === 1,
      'Steps 2 -> 3 -> 4 transitions require 0 extra Gemini calls (total 1-shot calls=' + fuelApiCallsAfterAll.length + ')');
    assert(step4Res.hasCard4 && step4Res.cardWidth >= 345 && step4Res.summaryBarsCount === 3,
      'Step 4 (카톡 시리즈 설계) renders full-width >= 345px with 3 collapsed summary bars above (width=' + step4Res.cardWidth + 'px)');
    assert(step4Res.strengthCount === 3 && step4Res.hesitationCount === 4,
      'Step 4 renders 3 Gemini contextual strengths and 4 contextual hesitations');
    assert(step4Res.cardText.includes('사고력') && CLICHE_LIST.every(c => !step4Res.cardText.includes(c)),
      'Step 4 core strengths & hesitations dynamically match partner offer with 0 cliché pollution');
    assert(step4Res.visibleLogoOrFileCount === 0,
      'Zero logo/photo upload UI exposed on Step 4');
    assert(step4Res.stillOnStep4AfterTap && step4Res.secondStrengthSelected && step4Res.backToStep3Ok,
      'Step 4 manual ✓ selection and ← back button work smoothly without auto-advance');
    assert(step4Res.bpReady && step4Res.bpText.includes('초등 사고력 수학 온라인 특강') && CLICHE_LIST.every(c => !step4Res.bpText.includes(c)),
      'Blueprint stage (#stage-blueprint) receives clean contextual data with 0 cliché pollution');

    // ── ⑦ Completed Mirror View (?p=<fileId>&review=1, expert_ready) Intact Verification ──
    const mirrorUrl = 'http://127.0.0.1:' + port + '/InterviewBot.html?p=file_v105_ready&review=1&v=10.5.1';
    await cdp.send('Page.navigate', { url: mirrorUrl });
    await sleep(600);

    const mirrorRes = await cdp.evalJson(`
      window.BOT.config.BACKEND_PROXY_URL = 'http://127.0.0.1:${port}/mock-proxy';
      const st = window.BOT.state();
      st.verified = true;
      st.user = { kakao_user_id: 'v105_user', channelName: '사고력수학랩', phone: '010-1234-5678', tier: 'PRO' };
      st.partnerToken = 'tok_v105';
      st.userToken = 'tok_v105';
      document.querySelectorAll('#gate-auth, #partner-gate, #login-gate, #quota-blocked-gate').forEach(el => { el.hidden = true; });
      if (document.getElementById('consult-app')) document.getElementById('consult-app').hidden = false;
      window.BOT.openGeneratedCampaignInSelfEdit(${JSON.stringify(mockExpertCampaign)}, {
        fileId: 'file_v105_ready',
        isReviewLink: true,
        rowMeta: { settingStatus: '세팅완료', settingConfirmed: true, handoff_status: 'expert_ready' }
      });
      await new Promise(r => setTimeout(r, 250));
      const selfEditStage = document.getElementById('stage-self-edit');
      const landingTab = document.getElementById('pe-preview-tab1');
      const formTab = document.getElementById('pe-step-form');
      const stepPills = Array.from(document.querySelectorAll('#stage-self-edit .pe-flow-step-pill')).map(p => p.textContent.trim());
      return {
        selfEditVisible: Boolean(selfEditStage && !selfEditStage.hidden),
        hasLandingDom: !!landingTab,
        hasFormDom: !!formTab,
        stepPills,
        selfEditText: selfEditStage ? selfEditStage.textContent : ''
      };
    `);
    assert(
      mirrorRes.selfEditVisible &&
      mirrorRes.hasLandingDom &&
      mirrorRes.hasFormDom &&
      mirrorRes.stepPills.some(p => p.includes('신청페이지')) &&
      mirrorRes.stepPills.some(p => p.includes('신청폼')) &&
      mirrorRes.selfEditText.includes('초등 사고력 수학'),
      'Completed mirror view (?p=<fileId>&review=1, expert_ready) preserves landing page, form, and series rendering intact'
    );

    assert(consoleErrors.length === 0,
      'Zero uncaught runtime exceptions during full V10.5-1 mobile E2E run (errors=' + consoleErrors.length + ')');
  } finally {
    if (cdp) cdp.close();
    try { browserProc.kill(); } catch (e) {}
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  console.log(logs.join('\n'));
  console.log('\nSUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('[FATAL V10.5-1 TEST ERROR]', err);
  process.exit(1);
});
