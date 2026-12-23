/**
 * 고마워톡 V8.0 단일 포털 통합 · 마스터/관리자 작업자 정밀 추적 · 4단 배지 실시간 반영 핫픽스 E2E 검증 스위트
 *
 * 검증 범위:
 *  [0] 정적 무결성 (.gs 백틱 0건, 금지어 0건, 공개 파일 API 키 0건, 구형 모델 0건, V8.0 배지, V8 문법 통과)
 *  [1] 과제 1: 정식 권한자 전용 로그인 잠금(FORBIDDEN / PRO 팀공유 / 운영자 adminPreview 읽기전용) & Proposal.html?fileId= 리다이렉트 & 통합 URL
 *  [2] 과제 2: #stage-self-edit [🎬 체험 | 👀 보기 | ✏️ 수정] 타임워프 시뮬레이터 · 빈 사진 슬롯 에디토리얼 마스킹 · 등급별 기본모드/하단 CTA
 *  [3] 과제 3: 브랜딩포유 실전 시나리오 (관리자 김미향 생성 -> 마스터 김정은 수정·확정) 사용횟수·비고·모달·웹훅·조종석·캠페인함 작업자 귀속 E2E
 *  [4] 과제 4: 4단 프로필 알약 배지 [수정 -> 보기(화면)] GMT_PARTNER_PREVIEW_RENDER 즉시 반영 + 서버 왕복 + 조종석 직접 클릭 수정 & dirty 유지 E2E
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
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

function readUtf8(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function createGasSandbox(extraProps, initialSheets, initialFiles) {
  const propsMap = Object.assign({
    PROPOSAL_URL: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/Proposal.html',
    BUILDER_URL: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/LandingBuilder.html',
    INTERVIEW_BOT_URL: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html',
    GOOGLE_CHAT_WEBHOOK_URL: 'https://chat.googleapis.com/v1/spaces/TEST/messages?key=k&token=t',
    ADMIN_KAKAO_IDS: 'OP_ADMIN_999'
  }, extraProps || {});

  const sheets = {};
  const makeSheet = (name, rows) => {
    const data = (rows || []).map(r => r.slice());
    return {
      _name: name,
      _data: data,
      getName: () => name,
      getParent: () => ss,
      getLastRow: () => data.length,
      getLastColumn: () => data.reduce((m, r) => Math.max(m, r.length), 0) || 13,
      getMaxColumns: () => Math.max(15, data.reduce((m, r) => Math.max(m, r.length), 0)),
      getMaxRows: () => Math.max(100, data.length + 20),
      getRange(row, col, numRows, numCols) {
        const nr = numRows || 1;
        const nc = numCols || 1;
        return {
          getValues() {
            const out = [];
            for (let r = 0; r < nr; r++) {
              const srcRow = data[row - 1 + r] || [];
              const copy = [];
              for (let c = 0; c < nc; c++) copy.push(srcRow[col - 1 + c] !== undefined ? srcRow[col - 1 + c] : '');
              out.push(copy);
            }
            return out;
          },
          getValue() {
            const srcRow = data[row - 1] || [];
            return srcRow[col - 1] !== undefined ? srcRow[col - 1] : '';
          },
          setValues(vals) {
            for (let r = 0; r < vals.length; r++) {
              while (data.length < row - 1 + r + 1) data.push([]);
              const targetRow = data[row - 1 + r];
              for (let c = 0; c < vals[r].length; c++) {
                targetRow[col - 1 + c] = vals[r][c];
              }
            }
            return this;
          },
          setValue(v) {
            while (data.length < row) data.push([]);
            data[row - 1][col - 1] = v;
            return this;
          },
          setDataValidation() { return this; },
          clearDataValidations() { return this; },
          setWrapStrategy() { return this; },
          setWrap() { return this; },
          setVerticalAlignment() { return this; },
          setHorizontalAlignment() { return this; },
          setFontWeight() { return this; },
          setFontSize() { return this; },
          setFontColor() { return this; },
          setBackground() { return this; },
          setBackgrounds() { return this; },
          setNumberFormat() { return this; },
          insertCheckboxes() { return this; },
          merge() { return this; },
          clearContent() { return this; },
          setFontFamily() { return this; }
        };
      },
      deleteRow(r) { data.splice(r - 1, 1); },
      setRowHeight() {},
      setRowHeights() {},
      setColumnWidth() {},
      hideColumns() {},
      setFrozenRows() {},
      getConditionalFormatRules: () => [],
      setConditionalFormatRules() {}
    };
  };

  Object.keys(initialSheets || {}).forEach(k => {
    sheets[k] = makeSheet(k, initialSheets[k]);
  });

  const ss = {
    getUrl: () => 'https://docs.google.com/spreadsheets/d/TEST_SHEET/edit',
    getSheetByName: name => sheets[name] || null,
    getSheets: () => Object.values(sheets),
    insertSheet: name => { sheets[name] = makeSheet(name, []); return sheets[name]; },
    getActiveSheet: () => sheets['고마워톡_통합관제탑'] || Object.values(sheets)[0]
  };

  const files = {};
  let fileSeq = 1;
  const makeDriveFile = (id, name, content) => {
    const obj = {
      _id: id,
      _name: name,
      _content: String(content || '{}'),
      _created: new Date(),
      getId: () => obj._id,
      getName: () => obj._name,
      getUrl: () => 'https://drive.google.com/file/d/' + obj._id + '/view',
      getDateCreated: () => obj._created,
      getBlob: () => ({ getDataAsString: () => obj._content }),
      setContent: str => { obj._content = String(str); }
    };
    files[id] = obj;
    return obj;
  };
  Object.keys(initialFiles || {}).forEach(id => {
    makeDriveFile(id, id + '.json', initialFiles[id]);
  });

  const webhookCalls = [];
  const sandbox = {
    console,
    Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    Logger: { log: () => {} },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (Object.prototype.hasOwnProperty.call(propsMap, k) ? propsMap[k] : ''),
        setProperty: (k, v) => { propsMap[k] = String(v); }
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    CacheService: {
      getScriptCache: () => {
        const c = {};
        return { get: k => c[k] || null, put: (k, v) => { c[k] = v; } };
      }
    },
    Utilities: {
      formatDate: (d, tz, fmt) => {
        const dt = new Date(d.getTime() + 9 * 3600 * 1000);
        const pad = n => String(n).padStart(2, '0');
        return fmt
          .replace('yyyy', dt.getUTCFullYear())
          .replace('MM', pad(dt.getUTCMonth() + 1))
          .replace('dd', pad(dt.getUTCDate()))
          .replace('HH', pad(dt.getUTCHours()))
          .replace('mm', pad(dt.getUTCMinutes()))
          .replace('ss', pad(dt.getUTCSeconds()));
      },
      Charset: { UTF_8: 'utf8' },
      base64EncodeWebSafe: s => (Buffer.isBuffer(s) ? s : Buffer.from(Array.isArray(s) ? s : String(s))).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
      base64DecodeWebSafe: s => Array.from(Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
      newBlob: buf => ({ getDataAsString: () => Buffer.from(buf).toString('utf8') }),
      computeHmacSha256Signature: (d, k) => Array.from(require('crypto').createHmac('sha256', String(k)).update(String(d)).digest())
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      openById: () => ss,
      WrapStrategy: { CLIP: 'CLIP' },
      newDataValidation: () => ({
        requireValueInList() { return this; },
        setAllowInvalid() { return this; },
        build() { return {}; }
      }),
      newConditionalFormatRule: () => ({
        whenTextEqualTo() { return this; },
        setBackground() { return this; },
        setFontColor() { return this; },
        setBold() { return this; },
        setRanges() { return this; },
        build() { return {}; }
      })
    },
    DriveApp: {
      getFileById: id => {
        if (!files[id]) throw new Error('File not found: ' + id);
        return files[id];
      },
      getFoldersByName: () => ({
        hasNext: () => true,
        next: () => ({
          createFile: (name, content) => makeDriveFile('NEW_FILE_' + (fileSeq++), name, content),
          getFiles: () => {
            const list = Object.values(files);
            let idx = 0;
            return { hasNext: () => idx < list.length, next: () => list[idx++] };
          }
        })
      })
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        webhookCalls.push({ url, payload: opts && opts.payload ? JSON.parse(opts.payload) : null });
        return { getResponseCode: () => 200, getContentText: () => '{"ok":true}' };
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: s => ({ setMimeType: () => s })
    }
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(readUtf8('Backend_Proxy.gs'), sandbox, { filename: 'Backend_Proxy.gs' });
  vm.runInContext(readUtf8('Sheet_ControlTower_Magnifier.gs'), sandbox, { filename: 'Sheet_ControlTower_Magnifier.gs' });
  return { sandbox, ss, sheets, files, webhookCalls };
}

async function run() {
  logs.push('=== V8.0 Unified Portal · Actor Attribution · 4-Badge Sync E2E Suite ===\n');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const propHtml = readUtf8('Proposal.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const gsSrc = readUtf8('Backend_Proxy.gs');
  const magSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');

  // ── [0] 정적 무결성 ──
  logs.push('[0] Static Integrity & V8.0 Invariants');
  assert(!/`/.test(gsSrc) && !/`/.test(magSrc), '0 backticks in Backend_Proxy.gs and Sheet_ControlTower_Magnifier.gs');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + lbHtml + propHtml + engSrc + gsSrc + magSrc), '0 forbidden Kakao newsletter terms across all files');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml + propHtml + engSrc), '0 hardcoded Gemini API keys in public files');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + lbHtml + propHtml + engSrc + gsSrc), '0 deprecated Gemini 1.5/2.0/2.5 text model references');
  assert(engSrc.includes('gemini-3.8-flash') && gsSrc.includes('gemini-3.8-flash'), 'Default Gemini model remains gemini-3.8-flash');
  assert(lbHtml.includes('고마워톡 조종석 <small>V8.0</small>') && lbHtml.includes('🚀 V8.0 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링'), 'LandingBuilder.html badge synced to V8.0');

  let compileOk = true;
  try {
    [gsSrc, magSrc, engSrc].forEach((s, i) => new vm.Script(s, { filename: 'js_' + i }));
    [botHtml, lbHtml, propHtml].forEach((h, i) => {
      const nc = h.replace(/<!--[\s\S]*?-->/g, '');
      const sc = [...nc.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
      sc.forEach((code, j) => new vm.Script(code, { filename: 'html_' + i + '_' + j }));
    });
  } catch (e) {
    compileOk = false;
    logs.push('  [ERR] Compile error: ' + e.message);
  }
  assert(compileOk, 'All HTML/JS/GS files pass V8 syntax compilation cleanly');

  // ── [1] 과제 1: 로그인 잠금(FORBIDDEN) & Proposal.html?fileId= 리다이렉트 & 통합 URL ──
  logs.push('\n[1] Task 1: Auth Lock (No ?view=), Proposal.html Redirect Bridge & Unified URLs');
  assert(!botHtml.includes('?view=') && !gsSrc.includes('action === "public_view"'), 'No unauthenticated public ?view= mode exists');
  assert(propHtml.length < 6000 && propHtml.includes('location.replace(targetUrl)') && propHtml.includes('InterviewBot.html'), 'Proposal.html replaced with lightweight redirect bridge');

  // Execute Proposal.html redirect script directly in VM
  let replacedUrl = '';
  let linkHref = '';
  const propScript = propHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
  const propVm = {
    URLSearchParams,
    location: { search: '?fileId=FILE_BFU_001&utm=kakao', replace: u => { replacedUrl = u; } },
    document: { getElementById: () => ({ setAttribute: (k, v) => { if (k === 'href') linkHref = v; } }) },
    window: {}
  };
  vm.createContext(propVm);
  vm.runInContext(propScript, propVm);
  assert(replacedUrl === 'InterviewBot.html?edit=FILE_BFU_001&utm=kakao' && linkHref === replacedUrl,
    'Proposal.html?fileId=FILE_BFU_001&utm=kakao immediately calls location.replace("InterviewBot.html?edit=FILE_BFU_001&utm=kakao")');

  const curYm = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 7);
  const nowStr = curYm + '-24 09:00';
  const V5_HEADERS = ['채널명', '역할', '실명', '카톡닉네임', '전화번호', '플랜', '사용횟수', '세팅상태', '접수일시', '상세보기', '완료', '비고', '_SYS_META'];

  const baseCampaignJson = {
    meta: { brand_name: '브랜딩포유', file_id: 'FILE_BFU_001' },
    partner_info: { channel_name: '브랜딩포유', owner_name: '김미향', phone: '010-2222-3333', sub_industry: '퍼스널 브랜딩' },
    raw_interview_log: [{ role: 'user', text: '모두의창업 특강 강사 박사 수료 10년 경력 대표님' }],
    tab1_basic_settings: { title_30chars: '브랜딩포유 무료 진단', description: '퍼스널 브랜딩 진단', apply_btn_text: '무료 진단 신청하기', thumbnail_500x280: { badge: '브랜딩', headline: '브랜딩 진단', subtext: '3분 신청' } },
    tab1_landing: {
      admin_title: '브랜딩포유 무료 진단',
      section4_trust: {
        profile: { name: '김정은 대표', role: '대표', badges: ['모두의창업 특강 강사', '12년 브랜드 디렉터'], bio: '브랜딩 전문가', quote: '브랜드는 신뢰입니다' }
      }
    },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'HERO', tag: '브랜딩', title: '브랜딩 진단', subtitle: '3분 신청', visual_image: null },
        { step: 2, type: 'PAIN', title: '고민 포인트', items: ['홍보가 막막해요', '문의가 적어요'], lead: '해결해 드려요', bottom_quote: '지금 시작하세요' },
        { step: 3, type: 'SOLUTION', title: '핵심 해결책', points: ['1단계 진단', '2단계 설계'], visual_image: null },
        {
          step: 4, type: 'TRUST', title: '브랜드 소개', layout: 'profile_card',
          profile: { name: '김정은 대표', role: '대표', badges: ['모두의창업 특강 강사', '12년 브랜드 디렉터'], bio: '브랜딩 전문가', quote: '브랜드는 신뢰입니다' },
          profile_badges: ['모두의창업 특강 강사', '12년 브랜드 디렉터'],
          stat_highlight: '브랜드는 신뢰입니다', visual_image: null
        },
        { step: 5, type: 'CUE', notice: '3초 신청', arrow_text: '아래 버튼 클릭' }
      ]
    },
    tab3_application_form: {
      is_active: true, form_title: '간편 신청', form_guide_text: '항목을 선택해 주세요',
      questions: [{ order: 1, type: 'MULTIPLE_CHOICE', required: true, question_text: '현재 단계는?', options: [{ answer_text: '예비 창업자' }, { answer_text: '운영 중인 대표' }] }]
    },
    tab3_first_alimtalk: { body: '브랜딩포유 신청이 접수되었습니다.' },
    tab4_interval_messages: { sequence: [{ step: 1, timing: 'IMMEDIATE', template_type: 'ALIMTALK', branches: [{ body_text_400chars: '즉시 환영' }] }, { step: 2, timing: 'AFTER_1_DAY_0900', template_type: 'FREE_FRIENDTALK', branches: [{ body_text_400chars: 'A 맞춤 안내' }, { body_text_400chars: 'B 맞춤 안내' }] }] },
    tab5_date_messages: [{ send_datetime: '2026-12-30 10:00', title: '연말 특강', template_type: 'BRAND_CAROUSEL', branches: [{ cards_800x600: [{ header_20chars: '특강 혜택 1', body_180chars: '내용 1', button_8chars: '신청' }, { header_20chars: '특강 혜택 2', body_180chars: '내용 2', button_8chars: '확인' }] }] }]
  };

  const bfuAdminMeta = {
    schemaVersion: 5, kakaoId: 'K_ADMIN_MH', kakaoNickname: '미향', channelName: '브랜딩포유', channelKey: '브랜딩포유',
    role: '관리자', plan: 'Pro', personalTotalUsed: 1, personalMonthlyUsed: 1, lastUsedMonth: curYm,
    fileId: 'FILE_BFU_001', v55RowMode: 'CAMPAIGN', originalCreatedAt: nowStr,
    createdBy: { action: 'submit_campaign', actorKakaoId: 'K_ADMIN_MH', actorPhone: '01022223333', actorName: '김미향', actorNickname: '미향', actorRole: '관리자', at: nowStr, charged: 1, changedCount: 0 },
    actorHistory: [{ action: 'submit_campaign', actorKakaoId: 'K_ADMIN_MH', actorPhone: '01022223333', actorName: '김미향', actorNickname: '미향', actorRole: '관리자', at: nowStr, charged: 1, changedCount: 0 }]
  };
  const bfuMasterMeta = {
    schemaVersion: 5, kakaoId: 'K_MASTER_JE', kakaoNickname: '정은', channelName: '브랜딩포유', channelKey: '브랜딩포유',
    role: '마스터', plan: 'Pro', personalTotalUsed: 0, personalMonthlyUsed: 0, lastUsedMonth: curYm,
    fileId: '', v55RowMode: 'LOGIN'
  };
  const starterMeta = {
    schemaVersion: 5, kakaoId: 'K_STARTER_1', kakaoNickname: '스타터', channelName: '', channelKey: '',
    role: '마스터', plan: 'Starter', personalTotalUsed: 1, personalMonthlyUsed: 1, lastUsedMonth: curYm,
    fileId: 'FILE_ST_001', v55RowMode: 'CAMPAIGN', originalCreatedAt: nowStr
  };
  const outsiderMeta = {
    schemaVersion: 5, kakaoId: 'K_OUTSIDER_9', kakaoNickname: '외부인', channelName: '타채널', channelKey: '타채널',
    role: '마스터', plan: 'Starter', personalTotalUsed: 0, personalMonthlyUsed: 0, lastUsedMonth: curYm,
    fileId: '', v55RowMode: 'LOGIN'
  };
  const opMeta = {
    schemaVersion: 5, kakaoId: 'OP_ADMIN_999', kakaoNickname: '대표운영자', channelName: '고마워톡운영', channelKey: '고마워톡운영',
    role: '마스터', plan: 'OPERATOR', rawPlan: '운영자', isAdminOperator: true, personalTotalUsed: 0, personalMonthlyUsed: 0, lastUsedMonth: curYm,
    fileId: '', v55RowMode: 'LOGIN'
  };

  const gas = createGasSandbox({}, {
    '고마워톡_통합관제탑': [
      ['고마워톡 통합 관제탑 (V7.2)', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['안내', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['드롭다운', '', '', '', '', '', '', '', '', '', '', '', ''],
      V5_HEADERS,
      ['브랜딩포유', '👑 마스터', '김정은', '정은', '010-1111-2222', 'PRO', '1/10회 (본인 0)', '미확인', nowStr, false, false, '', JSON.stringify(bfuMasterMeta)],
      ['브랜딩포유', '↳ 관리자', '김미향', '미향', '010-2222-3333', 'PRO', '1/10회 (본인 1)', '시안검토중', nowStr, false, false, '중요 고객사', JSON.stringify(bfuAdminMeta)],
      ['', '👑 마스터', '박스타터', '스타터', '010-3333-4444', 'Starter', '1/2회', '시안검토중', nowStr, false, false, '', JSON.stringify(starterMeta)],
      ['타채널', '👑 마스터', '최외부', '외부인', '010-9999-8888', 'Starter', '0/2회', '미확인', nowStr, false, false, '', JSON.stringify(outsiderMeta)],
      ['고마워톡운영', '👑 마스터', '운영자', '대표운영자', '010-0000-9999', '운영자', '0회 (무제한)', '미확인', nowStr, false, false, '', JSON.stringify(opMeta)]
    ],
    '캠페인접수이력': [V5_HEADERS]
  }, {
    'FILE_BFU_001': JSON.stringify(baseCampaignJson),
    'FILE_ST_001': JSON.stringify(baseCampaignJson)
  });

  const sb = gas.sandbox;
  assert(sb.buildProposalUrl_('FILE_BFU_001').includes('InterviewBot.html?edit=FILE_BFU_001'),
    'Backend buildProposalUrl_ issues unified InterviewBot.html?edit=<fileId> link');

  const mkToken = (uid, name, phone) => sb.signUserToken_(uid, name, phone, name);
  const tokOutsider = mkToken('K_OUTSIDER_9', '최외부', '01099998888');
  const tokStarter = mkToken('K_STARTER_1', '박스타터', '01033334444');
  const tokMaster = mkToken('K_MASTER_JE', '김정은', '01011112222');
  const tokAdmin = mkToken('K_ADMIN_MH', '김미향', '01022223333');
  const tokOperator = mkToken('OP_ADMIN_999', '운영자', '01000009999');

  const resForbidStarter = sb.handleGetPartnerCampaign_({ userToken: tokOutsider, fileId: 'FILE_ST_001' });
  assert(resForbidStarter.ok === false && resForbidStarter.code === 'FORBIDDEN', 'Unauthorized user gets FORBIDDEN on Starter campaign');
  const resForbidPro = sb.handleGetPartnerCampaign_({ userToken: tokOutsider, fileId: 'FILE_BFU_001' });
  assert(resForbidPro.ok === false && resForbidPro.code === 'FORBIDDEN', 'Outsider gets FORBIDDEN on PRO channel campaign');
  const resStarterSelf = sb.handleGetPartnerCampaign_({ userToken: tokStarter, fileId: 'FILE_ST_001' });
  assert(resStarterSelf.ok === true && resStarterSelf.adminPreview === false, 'Starter owner accesses own campaign normally');
  const resMasterTeam = sb.handleGetPartnerCampaign_({ userToken: tokMaster, fileId: 'FILE_BFU_001' });
  assert(resMasterTeam.ok === true && resMasterTeam.adminPreview === false, 'Same-channel PRO 마스터 accesses 관리자 campaign');
  const resOpPreview = sb.handleGetPartnerCampaign_({ userToken: tokOperator, fileId: 'FILE_BFU_001' });
  assert(resOpPreview.ok === true && resOpPreview.adminPreview === true && resOpPreview.adminReadOnly === true,
    'Operator on other channel gets adminPreview: true read-only passthrough');
  const resOpWriteBlocked = sb.handleSubmitPartnerRevision_({ userToken: tokOperator, fileId: 'FILE_BFU_001', patch: {} });
  assert(resOpWriteBlocked.ok === false && resOpWriteBlocked.code === 'ADMIN_READONLY_PREVIEW',
    'Operator read-only preview write attempt is blocked with ADMIN_READONLY_PREVIEW');

  // ── [2] 과제 2: 🎬 체험 | 👀 보기 | ✏️ 수정 시뮬레이터 & 빈 사진 슬롯 마스킹 & 등급별 CTA ──
  logs.push('\n[2] Task 2: 3-Mode Experience Simulator, Empty Photo Slot Masking & Tier-Based CTA');
  assert(
    botHtml.includes('data-pe-mode="experience"') &&
    botHtml.includes('data-pe-mode="preview"') &&
    botHtml.includes('data-pe-mode="edit"') &&
    botHtml.includes('id="pe-experience-pane"') &&
    botHtml.includes('id="pe-exp-phone-shell"') &&
    botHtml.includes('id="pe-exp-steps-row"') &&
    botHtml.includes('peExpGaugeFill 5s linear forwards') &&
    botHtml.includes('id="pe-exp-cursor"') &&
    botHtml.includes('id="pe-exp-timewarp"') &&
    botHtml.includes('🌙 하루가 지났습니다 · D+1 오전 09:00') &&
    botHtml.includes('🗓️ 지정일 정각') &&
    botHtml.includes('⚡ 신청폼 선택에 따라 카톡 내용이 달라집니다') &&
    botHtml.includes('id="pe-exp-carousel-track"') &&
    botHtml.includes('🛡️ 채널 추가 안 한 고객은 어떻게 받나요?') &&
    botHtml.includes('Ch+ 채널 추가') &&
    botHtml.includes('+1 구독 완료') &&
    botHtml.includes('id="pe-exp-landing-iframe"') &&
    botHtml.includes('LandingBuilder.html?embed=partner_preview'),
    'InterviewBot.html absorbs full Proposal interactive experience simulator (silver phone, 5s gauge, cursor, timewarp, A/B switch, carousel, 3-step rescue, cockpit mirror)'
  );
  assert(
    botHtml.includes('Starter · 연 24만 원') &&
    botHtml.includes('Pro · 연 40만 원') &&
    botHtml.includes('이대로 고마워톡 시작 · 세팅 신청하기') &&
    botHtml.includes("ST.selfEdit.viewMode = isProspectTierForSelfEdit() ? 'experience' : 'preview'"),
    'Prospect defaults to 🎬 체험 with Starter(24만)/Pro(40만) + confirm_proposal CTA, while Paid/Operator default to 👀 보기'
  );
  assert(
    lbHtml.includes('body.embed-partner-preview .pe-editorial-visual-mask') &&
    lbHtml.includes('body.embed-partner-preview .vslot-placeholder-overlay') &&
    lbHtml.includes('data-editorial-mask-slot='),
    'LandingBuilder.html masks empty photo slots with clean brand-color editorial visual card in embed-partner-preview (hiding maker placeholder copy)'
  );

  // ── [3] 과제 3: 브랜딩포유 마스터/관리자 작업자 정밀 귀속 E2E ──
  logs.push('\n[3] Task 3: Actor Tracking & Attribution E2E (관리자 김미향 생성 -> 마스터 김정은 수정·확정)');
  const revRes = sb.handleSubmitPartnerRevision_({
    userToken: tokMaster,
    fileId: 'FILE_BFU_001',
    requestId: 'req_v80_bfu_1',
    patch: {
      landing: {
        admin_title: '브랜딩포유 무료 브랜딩 진단',
        block4: {
          profile_badges: ['모두의창업 특강 강사', '퍼스널브랜딩 대표 컨설턴트', '15년 브랜드 전략가']
        }
      }
    },
    partnerRevisionMemo: '4단 배지 문구 수정했습니다.'
  });
  assert(revRes.ok === true && revRes.creditCost === 0, 'PRO 마스터 김정은 submits free draft revision on 관리자 김미향 campaign');

  const confirmRes = sb.handleRequestAdminSetting_({
    userToken: tokMaster,
    fileId: 'FILE_BFU_001',
    requestId: 'req_v80_set_1',
    partnerMemo: '이대로 세팅 부탁드립니다'
  });
  assert(confirmRes.ok === true && confirmRes.settingConfirmed === true, 'PRO 마스터 김정은 confirms setting on 관리자 김미향 campaign');

  // Inspect Control Tower rows
  const ctrlData = gas.sheets['고마워톡_통합관제탑']._data;
  const masterRow = ctrlData.find(r => r[2] === '김정은');
  const adminRow = ctrlData.find(r => r[2] === '김미향');
  assert(masterRow && String(masterRow[6]).includes('1/10회 (본인 0 · 수정참여 1)'),
    '마스터 김정은 row usage immediately shows [1/10회 (본인 0 · 수정참여 1)] (got: ' + (masterRow && masterRow[6]) + ')');
  assert(adminRow && String(adminRow[6]).includes('1/10회 (본인 1)'),
    '관리자 김미향 row usage shows [1/10회 (본인 1)] (got: ' + (adminRow && adminRow[6]) + ')');
  assert(adminRow && String(adminRow[11]).includes('중요 고객사') &&
    String(adminRow[11]).includes('[작업: 최초 관리자 김미향 → 수정 마스터 김정은(') &&
    String(adminRow[11]).includes('→ 확정 마스터 김정은]'),
    '비고 column preserves manual operator note and appends structured actor flow tag (got: ' + (adminRow && adminRow[11]) + ')');

  // Now 마스터 김정은 does a POST-CONFIRMATION PAID revision (charged: 1) -> must be attributed to 마스터 김정은 본인 1, NOT 김미향!
  const paidRevRes = sb.handleSubmitPartnerRevision_({
    userToken: tokMaster,
    fileId: 'FILE_BFU_001',
    requestId: 'req_v80_bfu_paid_2',
    patch: {
      landing: {
        admin_title: '브랜딩포유 프리미엄 진단'
      }
    }
  });
  assert(paidRevRes.ok === true && paidRevRes.creditCost === 1, 'Post-confirmation revision by 마스터 김정은 charges 1 credit');
  const masterRowAfterPaid = gas.sheets['고마워톡_통합관제탑']._data.find(r => r[2] === '김정은');
  const adminRowAfterPaid = gas.sheets['고마워톡_통합관제탑']._data.find(r => r[2] === '김미향');
  assert(masterRowAfterPaid && String(masterRowAfterPaid[6]).includes('2/10회 (본인 1 · 수정참여 1)'),
    'Paid revision by 마스터 김정은 is attributed to 마스터 본인 1: [2/10회 (본인 1 · 수정참여 1)] (got: ' + (masterRowAfterPaid && masterRowAfterPaid[6]) + ')');
  assert(adminRowAfterPaid && String(adminRowAfterPaid[6]).includes('2/10회 (본인 1)'),
    '관리자 김미향 personal count stays 1 (not inflated by 마스터 paid edit): [2/10회 (본인 1)] (got: ' + (adminRowAfterPaid && adminRowAfterPaid[6]) + ')');

  // Inspect Drive JSON actor_history & _partner_revision
  const savedDriveJson = JSON.parse(gas.files['FILE_BFU_001']._content);
  assert(
    Array.isArray(savedDriveJson.meta && savedDriveJson.meta.actor_history) &&
    savedDriveJson.meta.actor_history.length >= 3 &&
    savedDriveJson.meta.created_by && savedDriveJson.meta.created_by.actorName === '김미향' &&
    savedDriveJson.meta.last_modified_by && savedDriveJson.meta.last_modified_by.actorName === '김정은' &&
    savedDriveJson.meta.confirmed_by && savedDriveJson.meta.confirmed_by.actorName === '김정은',
    'Drive JSON records structured meta.actor_history, created_by(김미향), last_modified_by(김정은), confirmed_by(김정은)'
  );

  // Inspect Magnifier Modal HTML
  const adminRowIdx = gas.sheets['고마워톡_통합관제탑']._data.findIndex(r => r[2] === '김미향') + 1;
  const magBuilt = sb.buildRowMagnifierHtml_(gas.sheets['고마워톡_통합관제탑'], adminRowIdx);
  assert(
    magBuilt && magBuilt.html.includes('👥 채널 작업자 요약') &&
    magBuilt.html.includes('↳ 관리자 김미향') &&
    magBuilt.html.includes('👑 마스터 김정은') &&
    magBuilt.html.includes('생성 ') &&
    magBuilt.html.includes('유료수정 ') &&
    magBuilt.html.includes('무료수정 ') &&
    magBuilt.html.includes('InterviewBot.html?edit=FILE_BFU_001'),
    'Magnifier modal displays 👥 채널 작업자 요약 card (creator, modifier, confirmer, per-member stats) & unified link'
  );

  // Inspect Google Chat webhooks
  const chatTexts = gas.webhookCalls.map(w => (w.payload && w.payload.text) || '').join('\n---\n');
  assert(
    chatTexts.includes('작업자: 👑 마스터 김정은 (최초 신청: ↳ 관리자 김미향)') &&
    chatTexts.includes('InterviewBot.html?edit=FILE_BFU_001'),
    'Google Chat webhooks clearly show 작업자: 👑 마스터 김정은 (최초 신청: ↳ 관리자 김미향) and unified portal link'
  );

  // Inspect list_paid and list_partner_campaigns
  const paidRes = sb.listPaidCampaigns_();
  const bfuPaidRow = (paidRes.files || []).find(f => f.fileId === 'FILE_BFU_001');
  assert(
    bfuPaidRow &&
    bfuPaidRow.createdBy && bfuPaidRow.createdBy.actorName === '김미향' &&
    bfuPaidRow.lastModifiedBy && bfuPaidRow.lastModifiedBy.actorName === '김정은' &&
    bfuPaidRow.confirmedBy && bfuPaidRow.confirmedBy.actorName === '김정은' &&
    String(bfuPaidRow.proposalUrl).includes('InterviewBot.html?edit=FILE_BFU_001'),
    'handleListPaid_ returns createdBy(김미향), lastModifiedBy(김정은), confirmedBy(김정은) & unified URL for cockpit'
  );
  const hubRes = sb.handleListPartnerCampaigns_({ userToken: tokMaster });
  const bfuHubRow = (hubRes.campaigns || []).find(c => c.fileId === 'FILE_BFU_001');
  assert(
    bfuHubRow && bfuHubRow.createdBy && bfuHubRow.lastModifiedBy && bfuHubRow.confirmedBy,
    'handleListPartnerCampaigns_ exposes createdBy, lastModifiedBy, confirmedBy for PRO team UI'
  );

  // ── [4] 과제 4: 4단 프로필 알약 배지 [수정 -> 보기(화면)] 실시간 반영 + 서버 왕복 + 조종석 직접 편집 E2E ──
  logs.push('\n[4] Task 4: 4-Badge Sync (Edit -> Preview GMT_PARTNER_PREVIEW_RENDER + Server Round-Trip + Cockpit Direct Edit)');

  // 4-A) Server round-trip verified in savedDriveJson from Task 3 revision!
  const srvB4 = savedDriveJson.tab2_landing_content.blocks_1000px[3];
  const expectedNewBadges = ['모두의창업 특강 강사', '퍼스널브랜딩 대표 컨설턴트', '15년 브랜드 전략가'];
  assert(
    JSON.stringify(srvB4.profile.badges) === JSON.stringify(expectedNewBadges) &&
    JSON.stringify(srvB4.profile_badges) === JSON.stringify(expectedNewBadges) &&
    JSON.stringify(savedDriveJson.tab1_landing.section4_trust.profile.badges) === JSON.stringify(expectedNewBadges),
    'Backend applyPartnerEditsServerSafe_ writes edited 4단 badges to ALL 3 JSON paths without character loss'
  );
  assert(
    revRes.diff && revRes.diff.changedPaths.some(p => p.indexOf('landing.block4.profile_badges[') === 0) &&
    revRes.diff.afterMap['landing.block4.profile_badges[1]'] === '퍼스널브랜딩 대표 컨설턴트',
    'Backend computePartnerDiffServer_ accurately captures 4단 badge before/after diff'
  );

  // 4-B) Client RagInterviewEngine.js applyPartnerEditsToCampaignJson writes all 3 paths
  const engCtx = { window: {}, console };
  vm.createContext(engCtx);
  vm.runInContext(engSrc, engCtx);
  const PE = engCtx.window.GomawarPartnerEdit;
  const clientMerged = PE.applyPartnerEditsToCampaignJson(baseCampaignJson, {
    landing: {
      block4: {
        profile_badges: ['모두의창업 특강 강사', '스타트업 대표 멘토', '브랜드 원장']
      }
    }
  });
  assert(
    JSON.stringify(clientMerged.tab1_landing.section4_trust.profile.badges) === JSON.stringify(['모두의창업 특강 강사', '스타트업 대표 멘토', '브랜드 원장']) &&
    JSON.stringify(clientMerged.tab2_landing_content.blocks_1000px[3].profile.badges) === JSON.stringify(['모두의창업 특강 강사', '스타트업 대표 멘토', '브랜드 원장']) &&
    JSON.stringify(clientMerged.tab2_landing_content.blocks_1000px[3].profile_badges) === JSON.stringify(['모두의창업 특강 강사', '스타트업 대표 멘토', '브랜드 원장']),
    'Client PartnerEdit.applyPartnerEditsToCampaignJson writes 4단 badges to all 3 paths for GMT_PARTNER_PREVIEW_RENDER'
  );

  // 4-C) LandingBuilder.html stateFromData + extractPartnerProfileFromCampaignData NEVER strips 강사/대표/원장 and NEVER overwrites saved badges with interview text!
  const lbScript = lbHtml.slice(lbHtml.lastIndexOf('<script>') + 8, lbHtml.lastIndexOf('</script>'));
  const extStart = lbScript.indexOf('function extractPartnerProfileFromCampaignData(');
  const extEnd = lbScript.indexOf('function stateFromData(');
  const extractFnSrc = lbScript.slice(extStart, extEnd);
  const lbTestCtx = { console, Set, Array, String, Number, Object, RegExp };
  vm.createContext(lbTestCtx);
  vm.runInContext(extractFnSrc, lbTestCtx);

  const extractedProfile = lbTestCtx.extractPartnerProfileFromCampaignData(clientMerged, {
    partner: { channel_name: '브랜딩포유' },
    t2: { blocks: [{}, {}, {}, { profile: { badges: ['옛날 배지'] } }] },
    hitl: { raw_interview_log: [{ text: '모두의창업 특강 강사 박사 수료 10년 임상 경력 대표님' }] }
  });
  assert(
    JSON.stringify(extractedProfile.badges) === JSON.stringify(['모두의창업 특강 강사', '스타트업 대표 멘토', '브랜드 원장']),
    'LandingBuilder extractPartnerProfileFromCampaignData preserves saved 4단 badges verbatim (no 강사->강 truncation, no raw-interview overwrite)'
  );

  // Verify cockpit CSS & direct click-edit guard + embed read-only lock
  assert(
    lbHtml.includes('.trust-profile-badge{display:inline-block;') &&
    lbHtml.includes("t.closest('#lc .trust-profile-badge.ed')") &&
    lbHtml.includes('scheduleCloudDirtyCheck();') &&
    lbHtml.includes('isEmbedReadOnly') &&
    lbHtml.includes('aria-readonly="true"'),
    'LandingBuilder cockpit enables inline-block contenteditable direct edit + click-guard + dirty check, while embed-partner-preview keeps badges read-only'
  );

  // Verify LandingBuilder cockpit UI includes actor attribution helpers for intake list, QA bar, and diff banner
  assert(
    lbHtml.includes('function formatCockpitActorBadge(') &&
    lbHtml.includes('function buildCockpitActorStripHtml(') &&
    lbHtml.includes('최초 신청: ') &&
    lbHtml.includes('최근 수정: ') &&
    lbHtml.includes('확정 요청: '),
    'LandingBuilder cockpit renders actor badges across intake list, top QA status bar, and #partner-diff-banner'
  );

  logs.push('\n=== V8.0 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  console.log(logs.join('\n'));
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V8.0 TEST CRASH:', err);
  process.exit(1);
});
