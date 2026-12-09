/**
 * tests/test_v60_partner_self_edit_loop.js
 * 고마워톡 V6.0 파트너 셀프 수정 루프 & 조종석 클라우드 동기화 전수 자동화 검증 스위트
 *
 * 검증 7대 시나리오:
 *  [0] 정적 무결성 (0 백틱, 금지어 0건, 구형 모델 0건, 존칭 금지어 0건, V6.0 배지, 세팅상태 드롭다운 4종)
 *  [1] 조종석 변경 감지(🔴 dirty state) -> save_cockpit_final 클라우드 덮어쓰기 반영 & 미저장 이탈 가드
 *  [2] 내 캠페인 함 최근 10건 페이지네이션 + YYYY-MM 월별 필터 + PRO 팀 공유 & 공백 채널 격리 (드라이브 열람 0건)
 *  [3] ?edit=<fileId> 직행 링크 파라미터 복원 + 타인 계정 무단 접근 차단(FORBIDDEN) + 돋보기 모달 수정 링크 복사
 *  [4] 알림톡 템플릿 고정 영역 잠금(수정 불가) & #{변수} 전용 편집/미리보기 치환 + 신청폼/랜딩/실사 사진/메모 저장
 *  [5] 7일(168h) 이내 1회 무료 차감 엔진 4종 + 타월 생성 캠페인 당월 유료 수정 쿼터 합산 + 한도 소진 차단
 *  [6] 캠페인접수이력 5회차 캠페인 수정 제출 -> 고마워톡_통합관제탑 최상단 자동 복귀('수정요청', 완료=FALSE) & 조종석 diff 하이라이트
 *  [7] 과거 캠페인 [복사해서 새 캠페인으로 만들기] -> 신규 fileId 생성 & 당월 쿼터 1회 차감
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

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

function createGasSandbox(backendSrc, magnifierSrc) {
  const props = {
    SPREADSHEET_ID: 'MOCK_SS_V60',
    USER_TOKEN_SECRET: 'V60_TEST_SECRET',
    INTERVIEW_BOT_URL: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html'
  };
  const sheetData = {};
  const sheetOrder = [];
  const sheetMeta = {};
  const driveFiles = {};
  let driveSeq = 1;
  let driveReadCalls = 0;

  function ensureMeta(name) {
    if (!sheetMeta[name]) {
      sheetMeta[name] = {
        frozenRows: 0,
        frozenColumns: 0,
        hiddenCols: {},
        rowHeights: {},
        validations: {},
        colWidths: {}
      };
    }
    return sheetMeta[name];
  }

  function formatKstMock(dateObj, fmt) {
    const d = (dateObj instanceof Date && !isNaN(dateObj.getTime())) ? dateObj : new Date();
    const kst = new Date(d.getTime() + 9 * 3600000);
    const p2 = n => String(n).padStart(2, '0');
    const y = kst.getUTCFullYear();
    const mo = p2(kst.getUTCMonth() + 1);
    const da = p2(kst.getUTCDate());
    const hh = p2(kst.getUTCHours());
    const mi = p2(kst.getUTCMinutes());
    const ss = p2(kst.getUTCSeconds());
    if (fmt === 'yyyy-MM') return y + '-' + mo;
    if (fmt === 'yyyy-MM-dd') return y + '-' + mo + '-' + da;
    if (fmt === 'yyyyMMdd') return '' + y + mo + da;
    if (fmt === 'yyyyMMdd_HHmm') return '' + y + mo + da + '_' + hh + mi;
    if (fmt === 'yyyyMMdd_HHmmss') return '' + y + mo + da + '_' + hh + mi + ss;
    if (fmt === 'yyyy-MM-dd HH:mm:ss') return y + '-' + mo + '-' + da + ' ' + hh + ':' + mi + ':' + ss;
    return y + '-' + mo + '-' + da + ' ' + hh + ':' + mi;
  }

  function makeSheet(name) {
    if (!sheetData[name]) {
      sheetData[name] = [];
      sheetOrder.push(name);
    }
    const meta = ensureMeta(name);
    const sh = {
      getName: () => name,
      getParent: () => ssObj,
      getLastRow: () => {
        const rows = sheetData[name];
        for (let i = rows.length - 1; i >= 0; i--) {
          if (rows[i] && rows[i].some(v => v !== '' && v !== null && v !== undefined)) return i + 1;
        }
        return 0;
      },
      getLastColumn: () => {
        let max = 0;
        sheetData[name].forEach(r => { if (r && r.length > max) max = r.length; });
        return max;
      },
      getMaxRows: () => Math.max(1000, sheetData[name].length),
      getMaxColumns: () => Math.max(13, sh.getLastColumn()),
      insertRowsAfter: () => {},
      insertColumnsAfter: () => {},
      deleteColumns: (startCol, count) => {
        sheetData[name].forEach(r => { if (r) r.splice(startCol - 1, count); });
      },
      deleteRow: (rowNum) => {
        sheetData[name].splice(rowNum - 1, 1);
      },
      setFrozenRows: (n) => { meta.frozenRows = n; },
      setFrozenColumns: (n) => { meta.frozenColumns = n; },
      setColumnWidth: (c, w) => { meta.colWidths[c] = w; },
      hideColumns: (c) => { meta.hiddenCols[c] = true; },
      setRowHeight: (r, h) => { meta.rowHeights[r] = h; },
      setRowHeights: (r, n, h) => { for (let i = 0; i < n; i++) meta.rowHeights[r + i] = h; },
      copyTo: (ss) => {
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
      appendRow: (arr) => {
        sheetData[name].push(arr.slice());
      },
      getDataRange: () => sh.getRange(1, 1, Math.max(1, sh.getLastRow()), Math.max(1, sh.getLastColumn())),
      getRange: (r, c, nr, nc) => {
        const numR = nr || 1;
        const numC = nc || 1;
        const rng = {
          getSheet: () => sh,
          getRow: () => r,
          getColumn: () => c,
          getValues: () => {
            const out = [];
            for (let i = 0; i < numR; i++) {
              const row = sheetData[name][r - 1 + i] || [];
              const sliced = [];
              for (let j = 0; j < numC; j++) {
                sliced.push(row[c - 1 + j] !== undefined ? row[c - 1 + j] : '');
              }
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
              for (let j = 0; j < mat[i].length; j++) {
                row[c - 1 + j] = mat[i][j];
              }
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
          clearDataValidations: () => { meta.validations = {}; return rng; },
          setDataValidation: (rule) => {
            for (let j = 0; j < numC; j++) {
              meta.validations[(r) + ':' + (c + j)] = rule;
              meta.validations['col:' + (c + j)] = rule;
            }
            return rng;
          },
          getDataValidation: () => meta.validations[r + ':' + c] || null,
          insertCheckboxes: () => {
            meta.validations[r + ':' + c] = { getCriteriaType: () => 'CHECKBOX' };
            return rng;
          },
          setNumberFormat: () => rng,
          setWrapStrategy: () => rng,
          setWrap: () => rng,
          setVerticalAlignment: () => rng,
          setHorizontalAlignment: () => rng,
          setBackground: () => rng,
          setBackgrounds: () => rng,
          setFontColor: () => rng,
          setFontWeight: () => rng,
          setFontSize: () => rng
        };
        return rng;
      }
    };
    return sh;
  }

  const ssObj = {
    getSheetByName: (nm) => sheetData[nm] ? makeSheet(nm) : null,
    insertSheet: (nm) => makeSheet(nm),
    getSheets: () => sheetOrder.map(nm => makeSheet(nm)),
    toast: () => {}
  };

  function makeDriveFile(id, name, content, createdDate) {
    const rec = {
      id: id,
      name: name,
      content: content,
      created: createdDate || new Date()
    };
    driveFiles[id] = rec;
    return wrapDriveFile(rec);
  }

  function wrapDriveFile(rec) {
    return {
      getId: () => rec.id,
      getName: () => rec.name,
      getUrl: () => 'https://drive.google.com/file/d/' + rec.id + '/view',
      getDateCreated: () => rec.created,
      getBlob: () => {
        driveReadCalls++;
        return { getDataAsString: () => rec.content };
      },
      setContent: (newContent) => {
        rec.content = String(newContent);
      }
    };
  }

  const intakeFolder = {
    getName: () => '파트너접수함',
    createFile: (name, content) => {
      const fid = 'FILE_V60_' + (driveSeq++);
      return makeDriveFile(fid, name, content, new Date());
    },
    getFiles: () => {
      const list = Object.keys(driveFiles).map(k => wrapDriveFile(driveFiles[k]));
      let idx = 0;
      return {
        hasNext: () => idx < list.length,
        next: () => list[idx++]
      };
    }
  };

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    Logger: { log: () => {} },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _text: txt,
        setMimeType: function () { return this; },
        getContent: function () { return this._text; }
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props.hasOwnProperty(k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    CacheService: {
      getScriptCache: () => ({ get: () => null, put: () => {} })
    },
    Utilities: {
      formatDate: (d, tz, fmt) => formatKstMock(d, fmt),
      base64EncodeWebSafe: (input) => {
        const buf = Buffer.isBuffer(input) ? input : (Array.isArray(input) ? Buffer.from(input) : Buffer.from(String(input), 'utf8'));
        return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      },
      base64DecodeWebSafe: (str) => {
        const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
        return Array.from(Buffer.from(b64, 'base64'));
      },
      newBlob: (bytes) => ({
        getDataAsString: () => Buffer.from(bytes).toString('utf8')
      }),
      computeHmacSha256Signature: (data, secret) => {
        return Array.from(crypto.createHmac('sha256', String(secret)).update(String(data)).digest());
      }
    },
    SpreadsheetApp: {
      WrapStrategy: { CLIP: 'CLIP' },
      DataValidationCriteria: { CHECKBOX: 'CHECKBOX' },
      openById: () => ssObj,
      getActiveSpreadsheet: () => ssObj,
      flush: () => {},
      newDataValidation: () => {
        const rule = { values: [], allowInvalid: true, helpText: '' };
        const b = {
          requireValueInList: (vals) => { rule.values = vals.slice(); return b; },
          setAllowInvalid: (v) => { rule.allowInvalid = !!v; return b; },
          setHelpText: (t) => { rule.helpText = t; return b; },
          build: () => rule
        };
        return b;
      },
      getUi: () => ({
        ButtonSet: { OK: 'OK' },
        alert: () => {},
        showModalDialog: () => {},
        createMenu: () => {
          const m = { addItem: () => m, addSeparator: () => m, addToUi: () => {} };
          return m;
        }
      })
    },
    HtmlService: {
      createHtmlOutput: (html) => ({
        _html: html,
        setWidth: function () { return this; },
        setHeight: function () { return this; }
      })
    },
    DriveApp: {
      getFolderById: () => intakeFolder,
      getFoldersByName: () => ({ hasNext: () => true, next: () => intakeFolder }),
      createFolder: () => intakeFolder,
      getFileById: (fid) => {
        if (!driveFiles[fid]) throw new Error('Drive file not found: ' + fid);
        return wrapDriveFile(driveFiles[fid]);
      }
    },
    UrlFetchApp: {
      fetch: () => ({ getResponseCode: () => 200, getContentText: () => '{}' })
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(backendSrc + '\n' + magnifierSrc, sandbox, { filename: 'V60_GAS_COMBINED.gs' });

  function post(body) {
    const out = sandbox.doPost({ postData: { contents: JSON.stringify(body) } });
    return JSON.parse(out.getContent());
  }
  function get(params) {
    const out = sandbox.doGet({ parameter: params || {} });
    return JSON.parse(out.getContent());
  }

  return {
    box: sandbox,
    props,
    sheetData,
    sheetMeta,
    driveFiles,
    post,
    get,
    getDriveReadCalls: () => driveReadCalls,
    resetDriveReadCalls: () => { driveReadCalls = 0; },
    createDriveFileDirect: (id, name, obj) => makeDriveFile(id, name, JSON.stringify(obj, null, 2), new Date())
  };
}

function createSampleCampaignJson(title, channelName) {
  return {
    source_platform: 'NATIVE',
    meta: {
      schema_version: '2.0',
      brand_name: channelName || '라온치과',
      landing_style: 'empathy_story'
    },
    partner_info: {
      owner_name: '김원장',
      channel_name: channelName || '라온치과',
      current_plan: 'PRO'
    },
    brand_assets: {
      primary_color: '#1E3932',
      secondary_color: '#F6F5F0',
      design_theme: 'soft_card'
    },
    tab1_landing: {
      admin_title: title || '겨울 임플란트 무료 상담',
      landing_style: 'empathy_story'
    },
    tab1_basic_settings: {
      channel_name: channelName || '라온치과',
      title_30chars: title || '겨울 임플란트 무료 상담',
      description: '3D CT 정밀 진단으로 부담 없이 확인하세요',
      apply_btn_text: '무료 상담 신청하기',
      thumbnail_500x280: {
        badge: '선착순 1:1 진단',
        headline: '통증 걱정 없는 정밀 임플란트',
        subtext: '전문의가 직접 진단합니다',
        visual_image: null
      }
    },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'hero', tag: '겨울 특별 상담', title: '치과가 무서워 미루셨나요?', subtitle: '아프지 않게 1:1로 확인해 드립니다', visual_image: null },
        { step: 2, type: 'empathy', title: '이런 고민이 있으신가요?', items: ['어금니가 시려요', '비용이 걱정돼요'], lead: '혼자 고민하지 마세요', bottom_quote: '정확한 진단이 먼저입니다' },
        { step: 3, type: 'solution', title: '3단계 안심 진료', points: ['1단계 CT 촬영', '2단계 맞춤 계획', '3단계 사후 관리'], visual_image: null },
        { step: 4, type: 'authority', title: '대표 원장 소개', profile: { name: '김원장', role: '통합치의학과 전문의', badges: ['서울대 치대 졸업', '임플란트 15년'], bio: '정직한 진료를 약속합니다', quote: '가족을 치료하는 마음으로' }, visual_image: null },
        { step: 5, type: 'cta', notice: '신청 즉시 카톡 안내가 발송됩니다', arrow_text: '아래 버튼을 눌러 10초 신청' }
      ]
    },
    tab3_application_form: {
      is_active: true,
      form_title: '간편 사전 진단 설문',
      form_guide_text: '정확한 안내를 위해 아래 1가지만 선택해 주세요.',
      questions: [
        {
          order: 1,
          type: 'MULTIPLE_CHOICE',
          required: true,
          question_text: '가장 고민되는 치아 부위는 어디인가요?',
          options: [
            { answer_text: '어금니 임플란트', actions_after_save: [{ action_type: 'TAG', operation: 'ATTACH', target: '어금니관심' }] },
            { answer_text: '앞니 심미 보철', actions_after_save: [{ action_type: 'TAG', operation: 'ATTACH', target: '앞니관심' }] }
          ]
        }
      ]
    },
    tab3_first_alimtalk: {
      template_id: 'tpl_fixed_001',
      template_name: '카카오 승인 접수 안내',
      header_text: '접수 확인 안내',
      template_image: 'https://cdn.example.com/kakao_approved_header.png',
      template_body: '#{이름}님, 신청이 정상 접수되었습니다.\n\n[안내 제목] #{안내제목}\n[예약 일시] #{예약일시}\n\n본 메시지는 카카오 승인 고정 템플릿입니다.',
      variables: {
        '안내제목': '겨울 임플란트 정밀 상담',
        '예약일시': '평일 오전 10시~오후 6시'
      },
      buttons: [{ name: '오시는 길 확인', url: 'https://map.example.com/raon' }]
    },
    tab4_interval_messages: {
      sequence: [
        {
          step: 1,
          timing: 'AFTER_1_DAY_0900',
          template_type: 'ALIMTALK',
          template_id: 'tpl_fixed_002',
          branches: [
            {
              priority: 1,
              condition_desc: '전체 신청자',
              template_id: 'tpl_fixed_002',
              template_body: '#{이름}님께 #{콘텐츠 제목} 자료를 보내드립니다.\n내용: #{콘텐츠 소개}',
              variables: {
                '콘텐츠 제목': '임플란트 관리 가이드',
                '콘텐츠 소개': '수술 후 3일간 주의사항 정리'
              },
              buttons: [{ name: '가이드 보기', url: 'https://raon.example.com/guide' }]
            }
          ]
        }
      ]
    },
    tab5_date_messages: []
  };
}

function loadRagEngineInNode() {
  const manualSrc = readUtf8('data/GomawartalkManual.js');
  const tplSrc = readUtf8('data/AlimtalkTemplates.js');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const ctx = {
    window: {},
    console,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
    Error,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout,
    clearTimeout
  };
  ctx.window = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(manualSrc + '\n' + tplSrc + '\n' + engSrc, ctx, { filename: 'RagInterviewEngine_V60.js' });
  return ctx.RagInterviewEngine;
}

async function run() {
  logs.push('=== V6.0 Partner Self-Edit Loop & Cockpit Cloud Sync Verification Suite ===');

  const backendSrc = readUtf8('Backend_Proxy.gs');
  const magnifierSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  const lbHtml = readUtf8('LandingBuilder.html');
  const botHtml = readUtf8('InterviewBot.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');

  // ──────────────────────────────────────────────────────────────────────────
  // [0] Static Integrity, V6.0 Badge, Setting Status Dropdown & Syntax Checks
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[0] Static Integrity, V6.0 Badge & Dropdown Spec');
  assert(backendSrc.indexOf('`') === -1, 'Backend_Proxy.gs has 0 backticks');
  assert(magnifierSrc.indexOf('`') === -1, 'Sheet_ControlTower_Magnifier.gs has 0 backticks');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(backendSrc + magnifierSrc + lbHtml + botHtml + engSrc), '0 banned Kakao Alimtalk newsletter terms across all modified files');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(backendSrc + magnifierSrc + lbHtml + botHtml + engSrc), '0 legacy text Gemini 1.5/2.0/2.5 references');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml), 'InterviewBot.html has 0 hardcoded GEMINI_API_KEY');
  const botWithoutIntro = botHtml.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', '');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(botWithoutIntro + lbHtml), '0 forbidden honoree terms in InterviewBot.html & LandingBuilder.html');
  assert(lbHtml.includes('고마워톡 조종석 <small>V6.0</small>'), 'LandingBuilder.html top-left version badge updated to V6.0');
  assert(lbHtml.includes('gmt-hitl-v5.2') && lbHtml.includes('GOMAWARTALK_COCKPIT_SPEC'), 'LandingBuilder.html preserves gmt-hitl-v5.2 & GOMAWARTALK_COCKPIT_SPEC');
  assert(lbHtml.includes('id="btn-cloud-save-final"') && lbHtml.includes('id="cloud-dirty-dot"'), 'LandingBuilder.html renders prominent [☁️ 최종본 클라우드 반영] button & 🔴 dirty dot');
  assert(lbHtml.includes('beforeunload') && lbHtml.includes('confirmDiscardDirtyChanges'), 'LandingBuilder.html includes dirty-state navigation & beforeunload exit guards');
  assert(lbHtml.includes('id="btn-copy-partner-edit-link"'), 'LandingBuilder.html includes [🔗 파트너 전용 수정 링크 복사] button');
  assert(botHtml.includes('id="stage-hub"') && botHtml.includes('id="stage-self-edit"'), 'InterviewBot.html includes #stage-hub (내 캠페인 함) and #stage-self-edit (셀프 수정 에디터)');
  assert(botHtml.includes('🔒 카카오 승인 템플릿 고정 영역 (수정 불가)'), 'InterviewBot.html locks Kakao Alimtalk fixed template region');

  // Verify Partner Self-Edit photo section does NOT expose AI image regen or crop/zoom sliders
  const pePhotoIdx = botHtml.indexOf('function renderPartnerSelfEditPhotos()');
  const pePhotoEnd = botHtml.indexOf('function collectPartnerSelfEditPatch()', pePhotoIdx);
  const pePhotoSlice = botHtml.slice(pePhotoIdx, pePhotoEnd > pePhotoIdx ? pePhotoEnd : (pePhotoIdx + 1200));
  assert(pePhotoSlice.includes('새 사진으로 교체') && !/AI\s*이미지\s*재생성|zoom|crop|vstudio/i.test(pePhotoSlice),
    'Partner Self-Edit photo tab allows direct photo replacement without AI regen or zoom/crop controls');

  const Eng = loadRagEngineInNode();
  const PE = Eng.PartnerEdit;
  assert(!!PE && typeof PE.computePartnerCampaignDiff === 'function' && typeof PE.evaluateRevisionPolicy === 'function',
    'RagInterviewEngine.PartnerEdit exports diff, Alimtalk variable & policy helpers');

  // ──────────────────────────────────────────────────────────────────────────
  // [1] Scenario 1: Cockpit Dirty State (🔴) -> save_cockpit_final & Guards
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[1] Scenario 1: Cockpit Dirty State (🔴) -> save_cockpit_final Cloud Overwrite & Auth Guard');
  const sb1 = createGasSandbox(backendSrc, magnifierSrc);
  sb1.box.setupV23ControlTowerSheet();

  // Verify settingStatus dropdown validation includes '수정요청'
  const statusRule = sb1.sheetMeta['파트너캠페인관제탑'].validations['col:8'];
  assert(
    statusRule && Array.isArray(statusRule.values) &&
    statusRule.values.includes('미확인') &&
    statusRule.values.includes('결제·세팅요청') &&
    statusRule.values.includes('수정요청') &&
    statusRule.values.includes('세팅완료'),
    'Control Tower 세팅상태 dropdown includes all 4 V6.0 values including 수정요청'
  );

  // Create initial campaign for Master
  const masterToken = sb1.box.signUserToken_('K_MASTER_1', '김원장', '01011112222', '원장닉');
  const sampleJson = createSampleCampaignJson('초기 캠페인 제목', '라온치과');
  // Seed PRO tier first
  sb1.post({ action: 'verifyUserAndQuota', userToken: masterToken, plan: 'PRO', channelName: '라온치과' });
  const sub1 = sb1.post({ action: 'submit_campaign', userToken: masterToken, payload: sampleJson });
  assert(sub1.ok === true && !!sub1.fileId, 'Initial PRO campaign created: ' + sub1.fileId);

  // Dirty state fingerprint check
  const fpInitial = PE.computeCockpitFingerprint(sampleJson);
  const editedForCockpit = JSON.parse(JSON.stringify(sampleJson));
  editedForCockpit.tab1_basic_settings.title_30chars = '조종석에서 다듬은 최종 제목';
  editedForCockpit.tab1_landing.admin_title = '조종석에서 다듬은 최종 제목';
  editedForCockpit.meta.landing_style = 'authority_expert';
  const fpDirty = PE.computeCockpitFingerprint(editedForCockpit);
  assert(fpDirty !== fpInitial, 'Cockpit fingerprint immediately detects dirty change (🔴 activated)');

  // Partner non-admin token must be blocked from save_cockpit_final
  const unauthSave = sb1.post({ action: 'save_cockpit_final', userToken: masterToken, fileId: sub1.fileId, payload: editedForCockpit });
  assert(unauthSave.ok === false && unauthSave.code === 'UNAUTHORIZED', 'save_cockpit_final rejects non-admin partner token (UNAUTHORIZED)');

  // Cockpit admin save succeeds and overwrites Drive JSON + records cloudSavedAt in _SYS_META
  const cloudSaveRes = sb1.post({
    action: 'save_cockpit_final',
    cockpitAuth: true,
    source: 'COCKPIT',
    fileId: sub1.fileId,
    payload: editedForCockpit
  });
  assert(cloudSaveRes.ok === true && cloudSaveRes.fileId === sub1.fileId && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(cloudSaveRes.cloudSavedAt),
    'save_cockpit_final overwrites Drive JSON and records KST cloudSavedAt: ' + cloudSaveRes.cloudSavedAt);

  const savedDriveObj = JSON.parse(sb1.driveFiles[sub1.fileId].content);
  assert(savedDriveObj.tab1_basic_settings.title_30chars === '조종석에서 다듬은 최종 제목' && savedDriveObj.meta.cloud_saved_at === cloudSaveRes.cloudSavedAt,
    'Drive file content accurately updated to cockpit final version');

  const ctrlRowsAfterSave = sb1.sheetData['파트너캠페인관제탑'].slice(4).filter(r => r && r[2]);
  const savedSysMeta = JSON.parse(ctrlRowsAfterSave[0][12]);
  assert(savedSysMeta.cloudSavedAt === cloudSaveRes.cloudSavedAt && savedSysMeta.campaignTitle === '조종석에서 다듬은 최종 제목',
    '_SYS_META records cloudSavedAt and synced campaignTitle');

  // Verify fingerprint matches baseline after save (🔴 cleared)
  assert(PE.computeCockpitFingerprint(savedDriveObj) === PE.computeCockpitFingerprint(editedForCockpit),
    'Fingerprint matches saved baseline after cloud save (🔴 cleared -> ✅)');

  // ──────────────────────────────────────────────────────────────────────────
  // [2] Scenario 2: My Campaigns Hub (10-item Pagination, YYYY-MM Filter, PRO Team Share & Empty-Channel Isolation)
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[2] Scenario 2: My Campaigns Hub (Pagination 10/page, Month Filter, PRO Team Share, Empty-Channel Isolation, 0 Drive Reads)');
  const sb2 = createGasSandbox(backendSrc, magnifierSrc);
  sb2.box.setupV23ControlTowerSheet();
  const cSheet2 = sb2.box.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('파트너캠페인관제탑');
  const hSheet2 = sb2.box.ensureCampaignHistorySheet_(sb2.box.SpreadsheetApp.getActiveSpreadsheet());

  const tMaster = sb2.box.signUserToken_('PRO_M_1', '이마스터', '01020001111', '마스터닉');
  const tAdmin = sb2.box.signUserToken_('PRO_A_1', '박관리자', '01020002222', '관리자닉');
  const tBlank1 = sb2.box.signUserToken_('BLANK_1', '공백고객1', '01030001111', '공백1');
  const tBlank2 = sb2.box.signUserToken_('BLANK_2', '공백고객2', '01030002222', '공백2');
  const tOther = sb2.box.signUserToken_('OTHER_1', '타채널원장', '01040001111', '타채널');

  // Seed 14 campaigns for PRO channel "청라치과": 8 in 2026-12 (Control+History), 6 in 2026-11 (History)
  const fixedCtrlSchema = sb2.box.buildFixedV5Schema_(4, false);
  const fixedHistSchema = sb2.box.buildFixedV5Schema_(1, true);

  let cRowPtr = 5;
  let hRowPtr = 2;
  for (let i = 1; i <= 14; i++) {
    const isDec = i <= 8;
    const dayStr = String(isDec ? (10 + i) : (10 + (i - 8))).padStart(2, '0');
    const ym = isDec ? '2026-12' : '2026-11';
    const dtStr = ym + '-' + dayStr + ' 10:00';
    const isAdminAuthor = (i % 3 === 0);
    const fid = 'FILE_HUB_' + String(i).padStart(2, '0');
    sb2.createDriveFileDirect(fid, fid + '.json', createSampleCampaignJson('청라치과 캠페인 #' + i, '청라치과'));
    const rec = {
      channelName: '청라치과',
      channelKey: '청라치과',
      role: isAdminAuthor ? '관리자' : '마스터',
      realName: isAdminAuthor ? '박관리자' : '이마스터',
      kakaoNickname: isAdminAuthor ? '관리자닉' : '마스터닉',
      phone: isAdminAuthor ? '01020002222' : '01020001111',
      plan: 'Pro',
      personalTotalUsed: 1,
      personalMonthlyUsed: 1,
      activeMonth: ym,
      settingStatus: isDec && i >= 6 ? '결제·세팅요청' : '세팅완료',
      createdAt: dtStr,
      originalCreatedAt: dtStr,
      completedAt: (isDec && i >= 6) ? '' : (ym + '-' + dayStr + ' 18:00'),
      kakaoId: isAdminAuthor ? 'PRO_A_1' : 'PRO_M_1',
      fileId: fid,
      campaignTitle: '청라치과 캠페인 #' + i,
      v55RowMode: 'CAMPAIGN'
    };
    if (isDec && i >= 6) {
      cSheet2.getRange(cRowPtr++, 1, 1, 13).setValues([sb2.box.serializeControlRow_(rec, fixedCtrlSchema)]);
    } else {
      hSheet2.getRange(hRowPtr++, 1, 1, 13).setValues([sb2.box.serializeControlRow_(rec, fixedHistSchema)]);
    }
  }

  // Seed 2 empty-channel PRO users & 1 other PRO channel user
  const extraRecs = [
    { kakaoId: 'BLANK_1', realName: '공백고객1', phone: '01030001111', channelName: '', channelKey: '', plan: 'Pro', fileId: 'FILE_BLANK_1', campaignTitle: '공백1 캠페인' },
    { kakaoId: 'BLANK_2', realName: '공백고객2', phone: '01030002222', channelName: '', channelKey: '', plan: 'Pro', fileId: 'FILE_BLANK_2', campaignTitle: '공백2 캠페인' },
    { kakaoId: 'OTHER_1', realName: '타채널원장', phone: '01040001111', channelName: '강남피부과', channelKey: '강남피부과', plan: 'Pro', fileId: 'FILE_OTHER_1', campaignTitle: '강남피부과 캠페인' }
  ];
  extraRecs.forEach(er => {
    sb2.createDriveFileDirect(er.fileId, er.fileId + '.json', createSampleCampaignJson(er.campaignTitle, er.channelName));
    cSheet2.getRange(cRowPtr++, 1, 1, 13).setValues([sb2.box.serializeControlRow_(Object.assign({
      role: '마스터', createdAt: '2026-12-09 09:00', originalCreatedAt: '2026-12-09 09:00', activeMonth: '2026-12',
      settingStatus: '결제·세팅요청', personalTotalUsed: 1, personalMonthlyUsed: 1, v55RowMode: 'CAMPAIGN'
    }, er), fixedCtrlSchema)]);
  });

  // Reset Drive read counter -> list_partner_campaigns must perform 0 Drive file reads!
  sb2.resetDriveReadCalls();
  const hubPage1 = sb2.post({ action: 'list_partner_campaigns', userToken: tMaster, offset: 0, limit: 10 });
  assert(sb2.getDriveReadCalls() === 0, 'list_partner_campaigns reads 0 Drive files (fast sheet-meta only)');
  assert(hubPage1.ok === true && hubPage1.total === 14 && hubPage1.campaigns.length === 10 && hubPage1.hasMore === true,
    'Hub page 1 returns latest 10/14 campaigns with hasMore=true');
  assert(hubPage1.campaigns[0].fileId === 'FILE_HUB_08', 'Hub page 1 sorted latest first (FILE_HUB_08 on top)');
  assert(hubPage1.availableMonths.join(',') === '2026-12,2026-11', 'availableMonths lists 2026-12, 2026-11 descending');
  assert(hubPage1.campaigns.some(c => c.authorRoleBadge.includes('👑 마스터')) && hubPage1.campaigns.some(c => c.authorRoleBadge.includes('↳ 관리자')),
    'PRO team campaigns show both 👑 마스터 and ↳ 관리자 author badges');

  const hubPage2 = sb2.post({ action: 'list_partner_campaigns', userToken: tMaster, offset: 10, limit: 10 });
  assert(hubPage2.ok === true && hubPage2.campaigns.length === 4 && hubPage2.hasMore === false,
    'Hub page 2 returns remaining 4 campaigns with hasMore=false');

  const hubNov = sb2.post({ action: 'list_partner_campaigns', userToken: tAdmin, month: '2026-11', offset: 0, limit: 10 });
  assert(hubNov.ok === true && hubNov.filteredTotal === 6 && hubNov.campaigns.length === 6 && hubNov.campaigns.every(c => c.month === '2026-11'),
    'PRO Admin shares same channel list and month=2026-11 filters accurately to 6 campaigns');

  const hubBlank1 = sb2.post({ action: 'list_partner_campaigns', userToken: tBlank1 });
  assert(hubBlank1.ok === true && hubBlank1.total === 1 && hubBlank1.campaigns[0].fileId === 'FILE_BLANK_1',
    'Empty-channel PRO user #1 strictly isolated to own campaign only (0 cross-account leakage)');
  const hubBlank2 = sb2.post({ action: 'list_partner_campaigns', userToken: tBlank2 });
  assert(hubBlank2.ok === true && hubBlank2.total === 1 && hubBlank2.campaigns[0].fileId === 'FILE_BLANK_2',
    'Empty-channel PRO user #2 strictly isolated to own campaign only');

  // ──────────────────────────────────────────────────────────────────────────
  // [3] Scenario 3: ?edit=<fileId> Direct Link Restore & Unauthorized Block
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[3] Scenario 3: ?edit=<fileId> Direct Link Restore, Old Campaign Access & Unauthorized Block');
  // Admin can directly open old campaign #14 (outside recent 10!) via ?edit=FILE_HUB_14
  const getOldByAdmin = sb2.post({ action: 'get_partner_campaign', userToken: tAdmin, fileId: 'FILE_HUB_14' });
  assert(getOldByAdmin.ok === true && getOldByAdmin.fileId === 'FILE_HUB_14' && getOldByAdmin.campaign.tab1_landing.admin_title === '청라치과 캠페인 #14',
    'Same PRO channel Admin opens old campaign #14 (outside recent 10) via get_partner_campaign');

  // Unrelated PRO user blocked immediately
  const getBlockedOther = sb2.post({ action: 'get_partner_campaign', userToken: tOther, fileId: 'FILE_HUB_14' });
  assert(getBlockedOther.ok === false && getBlockedOther.forbidden === true && getBlockedOther.code === 'FORBIDDEN',
    'Unrelated account blocked immediately on ?edit=<fileId> with FORBIDDEN');

  // Empty-channel PRO user #2 blocked from empty-channel PRO user #1's campaign
  const getBlockedBlank = sb2.post({ action: 'get_partner_campaign', userToken: tBlank2, fileId: 'FILE_BLANK_1' });
  assert(getBlockedBlank.ok === false && getBlockedBlank.forbidden === true && getBlockedBlank.code === 'FORBIDDEN',
    'Empty-channel PRO user #2 blocked from empty-channel PRO user #1 campaign');

  // Verify Magnifier modal renders [🔗 파트너 전용 수정 링크 복사] button with ?edit=<fileId>
  const magBuilt = sb2.box.buildRowMagnifierHtml_(cSheet2, 5);
  assert(magBuilt.html.includes('🔗 파트너 전용 수정 링크 복사') && magBuilt.html.includes('InterviewBot.html?edit='),
    'Control Tower [🔍 상세] modal renders [🔗 파트너 전용 수정 링크 복사] with ?edit=<fileId>');

  // Verify InterviewBot.html preserves ?edit= via capturePendingEditParamOnLoad & OAuth state
  assert(botHtml.includes('capturePendingEditParamOnLoad') && botHtml.includes("state=' + encodeURIComponent('edit:'"),
    'InterviewBot.html preserves ?edit=<fileId> across Kakao OAuth redirect via storage + state param');

  // ──────────────────────────────────────────────────────────────────────────
  // [4] Scenario 4: Alimtalk Fixed Lock + #{Variable} Preview + Form/Landing/Photo/Memo Save
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[4] Scenario 4: Alimtalk Fixed Template Lock, #{Variable} Preview & Partner Self-Edit Patch');
  const slotsExtracted = PE.extractAlimtalkSlots(sampleJson);
  assert(slotsExtracted.length === 2, 'Extracts both Tab 3 & Tab 4 Alimtalk template slots');
  assert(slotsExtracted[0].variableNames.join(',') === '안내제목,예약일시' && !slotsExtracted[0].variableNames.includes('이름'),
    'Extracts only editable #{variables} (안내제목, 예약일시) excluding system #{이름}');
  const previewSubst = PE.renderAlimtalkPreviewText(slotsExtracted[0].fixedBody, { '안내제목': '새해 스페셜 상담', '예약일시': '토요일 오전 11시' });
  assert(previewSubst.includes('홍길동님') && previewSubst.includes('새해 스페셜 상담') && previewSubst.includes('토요일 오전 11시'),
    'Alimtalk preview accurately substitutes #{변수} values while keeping fixed template text intact');

  // Submit partner revision with landing, form, Alimtalk variable, photo, memo AND attempted tamper on fixed template body
  const fakePhotoDataUrl = 'data:image/jpeg;base64,' + 'A'.repeat(240);
  const revRes4 = sb1.post({
    action: 'submit_partner_revision',
    userToken: masterToken,
    fileId: sub1.fileId,
    partnerRevisionMemo: '1단 배경을 조금 더 밝은 분위기로 부탁드려요',
    patch: {
      landing: {
        admin_title: '123456789012345678901234567890초과절단테스트',
        block1: { title: '파트너가 직접 고친 히어로 대제목' },
        block4: { profile_bio: '파트너가 직접 보강한 전문의 약력' }
      },
      form: {
        form_guide_text: '파트너가 수정한 설문 안내문',
        questions: [{ question_text: '원하시는 상담 분야를 골라주세요', options: [{ answer_text: '어금니 정밀 임플란트' }, { answer_text: '앞니 심미 라미네이트' }] }]
      },
      alimtalkVariables: {
        tab3: { '안내제목': '변경된 안내 제목', '예약일시': '주말 오후 2시' },
        tab4: { '0_0': { '콘텐츠 제목': '업데이트된 임플란트 가이드' } }
      },
      // Attempted tamper of locked template body (must be ignored by server!)
      tab3_first_alimtalk: { template_body: '해킹된 고정 본문', template_image: 'https://evil.test/x.png' },
      photos: { block4: fakePhotoDataUrl }
    }
  });
  assert(revRes4.ok === true && revRes4.creditCost === 0 && revRes4.revisionPolicy.phase === 'PRE_COMPLETE',
    'Pre-complete partner revision succeeds with 0 credit cost');
  const afterDrive4 = JSON.parse(sb1.driveFiles[sub1.fileId].content);
  assert(afterDrive4.tab1_basic_settings.title_30chars.length === 30 && afterDrive4.tab1_landing.admin_title.length === 30,
    'admin_title strictly enforces 30-char limit on server');
  assert(afterDrive4.tab3_application_form.questions[0].options[0].answer_text === '어금니 정밀 임플란트' &&
         afterDrive4.tab3_application_form.questions[0].options[0].actions_after_save[0].target === '어금니관심',
    'Survey option text updated while preserving TAG/SHEET actions_after_save intact');
  assert(afterDrive4.tab3_first_alimtalk.variables['안내제목'] === '변경된 안내 제목' &&
         afterDrive4.tab3_first_alimtalk.template_body.includes('본 메시지는 카카오 승인 고정 템플릿입니다.') &&
         afterDrive4.tab3_first_alimtalk.template_image === 'https://cdn.example.com/kakao_approved_header.png',
    'Alimtalk #{variable} updated while locked template body & image remain 100% immutable');
  assert(afterDrive4.tab2_landing_content.blocks_1000px[3].visual_image === fakePhotoDataUrl &&
         afterDrive4.tab2_landing_content.blocks_1000px[3].visual_source === 'partner_upload',
    'Partner real photo slot (block4) updated with visual_source=partner_upload');
  assert(afterDrive4._partner_revision && afterDrive4._partner_revision.partnerRevisionMemo === '1단 배경을 조금 더 밝은 분위기로 부탁드려요' &&
         afterDrive4._partner_revision.changedPaths.includes('landing.block1.title') &&
         afterDrive4._partner_revision.changedPaths.includes('photos.block4') &&
         afterDrive4._partner_revision.changedPaths.includes('alimtalk.tab3.variables.안내제목'),
    '_partner_revision records memo and exact changedPaths (landing, form, Alimtalk variable, photo)');

  // ──────────────────────────────────────────────────────────────────────────
  // [5] Scenario 5: 4 Revision Billing Cases + Cross-Month Paid Revision + Quota 0 Block
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[5] Scenario 5: 7-Day(168h) 1-Free-Edit Engine (4 Cases) + Cross-Month Quota + Exhausted Block');
  const sb5 = createGasSandbox(backendSrc, magnifierSrc);
  sb5.box.setupV23ControlTowerSheet();
  const stToken = sb5.box.signUserToken_('STARTER_U1', '한스타터', '01055556666', '스타터닉');
  sb5.post({ action: 'verifyUserAndQuota', userToken: stToken, plan: 'Starter', channelName: '스타터학원' });

  // Starter submits 1st campaign in current month (used: 1/2)
  const stSub1 = sb5.post({ action: 'submit_campaign', userToken: stToken, payload: createSampleCampaignJson('스타터 1회차', '스타터학원') });
  assert(stSub1.ok === true && stSub1.quota.used === 1 && stSub1.quota.remaining === 1,
    'Starter 1st campaign created (1/2 used, 1 remaining)');

  // Case 1: Pre-complete edit -> 0 credit, postCompleteEditCount stays 0
  const case1 = sb5.post({
    action: 'submit_partner_revision',
    userToken: stToken,
    fileId: stSub1.fileId,
    patch: { landing: { block1: { title: '완료 전 수정 1' } } }
  });
  assert(case1.ok === true && case1.creditCost === 0 && case1.postCompleteEditCount === 0 && case1.quota.used === 1,
    'Case 1 (Pre-complete): 0 credit deducted, postCompleteEditCount=0, quota stays 1/2');

  // Complete & archive stSub1 -> completedAt recorded
  const cSheet5 = sb5.box.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('파트너캠페인관제탑');
  const arch5 = sb5.box.archiveControlTowerRowToHistory(cSheet5, 5);
  assert(arch5.ok === true && !!arch5.completedAt, 'Starter 1st campaign archived with completedAt=' + arch5.completedAt);
  const completedMs = sb5.box.parseKstTimestampMsV6_(arch5.completedAt);

  // Case 2: Within 7 days (+3 days = 72h <= 168h), 1st post-complete edit -> 0 credit, postCompleteEditCount=1, freeEditUsedAt recorded
  const within7dMs = completedMs + (3 * 24 * 60 * 60 * 1000);
  const case2 = sb5.post({
    action: 'submit_partner_revision',
    userToken: stToken,
    fileId: stSub1.fileId,
    nowMs: within7dMs,
    patch: { landing: { block1: { title: '완료 후 3일째 1회 무료 수정' } } }
  });
  assert(case2.ok === true && case2.creditCost === 0 && case2.revisionPolicy.phase === 'FREE_7D' &&
         case2.postCompleteEditCount === 1 && !!case2.freeEditUsedAt && case2.quota.used === 1,
    'Case 2 (Within 7d, 1st edit): 0 credit deducted, postCompleteEditCount=1, freeEditUsedAt set, quota stays 1/2');

  // Case 3: Still within 7 days (+4 days), 2nd post-complete edit -> 1 credit deducted! (Starter quota becomes 2/2)
  const stillWithin7dMs = completedMs + (4 * 24 * 60 * 60 * 1000);
  const case3 = sb5.post({
    action: 'submit_partner_revision',
    userToken: stToken,
    fileId: stSub1.fileId,
    nowMs: stillWithin7dMs,
    patch: { landing: { block1: { title: '완료 후 4일째 2회차 유료 수정' } } }
  });
  assert(case3.ok === true && case3.creditCost === 1 && case3.revisionPolicy.reason === 'FREE_QUOTA_USED' &&
         case3.paidRevisionHistory.length === 1 && case3.quota.used === 2 && case3.quota.remaining === 0,
    'Case 3 (Within 7d, 2nd edit): 1 credit deducted, paidRevisionHistory recorded, Starter quota becomes 2/2 (remaining=0)');

  // Case 4-B: Quota exhausted (remaining=0) -> next paid revision BLOCKED!
  const beforeBlockedJson = sb5.driveFiles[stSub1.fileId].content;
  const caseBlocked = sb5.post({
    action: 'submit_partner_revision',
    userToken: stToken,
    fileId: stSub1.fileId,
    nowMs: stillWithin7dMs + 3600000,
    patch: { landing: { block1: { title: '한도 소진 차단 테스트' } } }
  });
  assert(caseBlocked.ok === false && caseBlocked.quotaExceeded === true && caseBlocked.code === 'QUOTA_EXCEEDED' &&
         sb5.driveFiles[stSub1.fileId].content === beforeBlockedJson,
    'Quota exhausted (remaining=0) immediately blocks paid revision without mutating Drive JSON');

  // Case 4-A & Cross-Month Quota: Campaign created & completed in PREVIOUS month (2026-11), 1st edit on Day 8 (>168h) in CURRENT month (2026-12)
  const sbCross = createGasSandbox(backendSrc, magnifierSrc);
  sbCross.box.setupV23ControlTowerSheet();
  const cSheetC = sbCross.box.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('파트너캠페인관제탑');
  const hSheetC = sbCross.box.ensureCampaignHistorySheet_(sbCross.box.SpreadsheetApp.getActiveSpreadsheet());
  const crossToken = sbCross.box.signUserToken_('CROSS_STARTER', '박타월', '01077778888', '타월닉');
  sbCross.createDriveFileDirect('FILE_NOV_OLD', 'nov.json', createSampleCampaignJson('11월 완료 캠페인', '타월스튜디오'));
  const novRec = {
    channelName: '타월스튜디오',
    channelKey: '타월스튜디오',
    role: '마스터',
    realName: '박타월',
    kakaoNickname: '타월닉',
    phone: '01077778888',
    plan: 'Starter',
    personalTotalUsed: 1,
    personalMonthlyUsed: 1,
    activeMonth: '2026-11',
    settingStatus: '세팅완료',
    createdAt: '2026-11-28 10:00',
    originalCreatedAt: '2026-11-28 10:00',
    completedAt: '2026-11-30 10:00',
    completedAtMs: sbCross.box.parseKstTimestampMsV6_('2026-11-30 10:00'),
    postCompleteEditCount: 0,
    paidRevisionHistory: [],
    kakaoId: 'CROSS_STARTER',
    fileId: 'FILE_NOV_OLD',
    campaignTitle: '11월 완료 캠페인',
    v55RowMode: 'CAMPAIGN'
  };
  hSheetC.getRange(2, 1, 1, 13).setValues([sbCross.box.serializeControlRow_(novRec, sbCross.box.buildFixedV5Schema_(1, true))]);

  // Day 8 after 2026-11-30 10:00 -> 2026-12-08 11:00 (193 hours > 168h!)
  const day8Ms = sbCross.box.parseKstTimestampMsV6_('2026-12-08 11:00');
  const case4Cross = sbCross.post({
    action: 'submit_partner_revision',
    userToken: crossToken,
    fileId: 'FILE_NOV_OLD',
    nowMs: day8Ms,
    patch: { landing: { block1: { title: '8일 경과 유료 수정 (12월 차감)' } } }
  });
  assert(case4Cross.ok === true && case4Cross.creditCost === 1 && case4Cross.revisionPolicy.reason === 'EXPIRED_7D',
    'Case 4 (Day 8 > 168h, even 1st edit): charges 1 credit (EXPIRED_7D)');
  assert(case4Cross.quota.used === 1 && case4Cross.quota.remaining === 1 && case4Cross.quota.totalUsed === 2,
    'Cross-month quota exact: Nov creation (1) + Dec paid revision (1) => Dec monthly used=1/2, total=2 (0 double-count, 0 omission)');

  // Verify originalCreatedAt is preserved as 2026-11-28 10:00 while createdAt updated to 2026-12-08 11:00
  const restoredCrossRow = sbCross.sheetData['파트너캠페인관제탑'][4];
  const restoredCrossMeta = JSON.parse(restoredCrossRow[12]);
  assert(restoredCrossMeta.originalCreatedAt === '2026-11-28 10:00' &&
         restoredCrossMeta.paidRevisionHistory[0] === '2026-12-08 11:00',
    'originalCreatedAt (2026-11-28) preserved while paidRevisionHistory records 2026-12-08 11:00');

  // ──────────────────────────────────────────────────────────────────────────
  // [6] Scenario 6: Archived 5th Campaign Revision -> Auto-Return to Control Tower Top ('수정요청', 완료=FALSE) & Cockpit Diff Highlight
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[6] Scenario 6: Archived 5th Campaign Revision -> Auto-Return to Control Tower Top (수정요청) & Cockpit Diff Highlight');
  const sb6 = createGasSandbox(backendSrc, magnifierSrc);
  sb6.box.setupV23ControlTowerSheet();
  const p6Token = sb6.box.signUserToken_('PRO_5TH', '최성민', '01099990000', '성민닉');
  sb6.post({ action: 'verifyUserAndQuota', userToken: p6Token, plan: 'PRO', channelName: '성민스튜디오' });

  const createdIds6 = [];
  for (let i = 1; i <= 5; i++) {
    const r = sb6.post({ action: 'submit_campaign', userToken: p6Token, payload: createSampleCampaignJson('성민 ' + i + '회차', '성민스튜디오') });
    createdIds6.push(r.fileId);
  }
  const cSheet6 = sb6.box.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('파트너캠페인관제탑');
  // Archive 5th campaign (currently at top row 5)
  const row5MetaBefore = JSON.parse(sb6.sheetData['파트너캠페인관제탑'][4][12]);
  const fifthFileId = row5MetaBefore.fileId;
  sb6.box.archiveControlTowerRowToHistory(cSheet6, 5);
  const histAfterArch = sb6.sheetData['캠페인접수이력'].slice(1).filter(r => r && r[2]);
  assert(histAfterArch.length === 1 && JSON.parse(histAfterArch[0][12]).fileId === fifthFileId,
    '5th campaign archived cleanly to 캠페인접수이력');

  // Partner submits revision on archived 5th campaign
  const rev5th = sb6.post({
    action: 'submit_partner_revision',
    userToken: p6Token,
    fileId: fifthFileId,
    partnerRevisionMemo: '5회차 썸네일 문구와 1단 제목 수정했습니다!',
    patch: {
      landing: {
        admin_title: '성민 5회차 수정본',
        block1: { title: '수정된 5회차 히어로 대제목' }
      }
    }
  });
  assert(rev5th.ok === true && rev5th.restoredFromHistory === true && rev5th.settingStatus === '수정요청',
    'Archived 5th campaign revision returns restoredFromHistory=true & settingStatus=수정요청');

  const histAfterRev = sb6.sheetData['캠페인접수이력'].slice(1).filter(r => r && r[2]);
  assert(histAfterRev.length === 0, '5th campaign removed from 캠페인접수이력 upon auto-return');

  const topCtrlRow6 = sb6.sheetData['파트너캠페인관제탑'][4];
  const topCtrlMeta6 = JSON.parse(topCtrlRow6[12]);
  assert(topCtrlMeta6.fileId === fifthFileId && topCtrlRow6[7] === '수정요청' && topCtrlRow6[10] === false,
    '5th campaign placed at TOP row of 고마워톡_통합관제탑 with 세팅상태=수정요청 and 완료=FALSE');

  // Verify Cockpit list_paid prioritizes '수정요청' item at index 0 with diff metadata
  const paidRes6 = sb6.get({ action: 'list_paid' });
  assert(paidRes6.ok === true && paidRes6.files[0].fileId === fifthFileId &&
         paidRes6.files[0].confirmStatus === '수정요청' && paidRes6.files[0].isRevisionRequested === true &&
         paidRes6.files[0].partnerRevisionMemo === '5회차 썸네일 문구와 1단 제목 수정했습니다!' &&
         paidRes6.files[0].lastPartnerDiff.changedPaths.includes('landing.block1.title'),
    'Cockpit list_paid prioritizes [✏️ 수정요청] campaign at index 0 with memo & diff paths');

  // Verify LandingBuilder.html has orange [✏️ 수정요청], [✏️ 파트너 수정됨], [📋 복사] UI markup
  assert(lbHtml.includes('✏️ 수정요청') && lbHtml.includes('✏️ 파트너 수정됨') && lbHtml.includes('📋 복사') && lbHtml.includes('applyPartnerDiffHighlights'),
    'LandingBuilder.html provides [✏️ 수정요청] badge and [✏️ 파트너 수정됨] + [📋 복사] diff highlights');

  // ──────────────────────────────────────────────────────────────────────────
  // [7] Scenario 7: Clone Past Campaign into New Campaign (New fileId + 1 Credit Deduction)
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[7] Scenario 7: Clone Past Campaign -> New fileId Created & 1 Credit Deducted');
  const cloneRes = sbCross.post({
    action: 'clone_partner_campaign',
    userToken: crossToken,
    sourceFileId: 'FILE_NOV_OLD',
    newTitle: '12월 복제 신규 캠페인'
  });
  assert(cloneRes.ok === true && !!cloneRes.fileId && cloneRes.fileId !== 'FILE_NOV_OLD' && cloneRes.clonedFromFileId === 'FILE_NOV_OLD',
    'clone_partner_campaign creates brand new fileId (' + cloneRes.fileId + ') distinct from source FILE_NOV_OLD');
  assert(cloneRes.quota.used === 2 && cloneRes.quota.remaining === 0,
    'Clone deducts 1 credit from current month quota (Starter 1/2 -> 2/2, remaining=0)');
  const clonedDrive = JSON.parse(sbCross.driveFiles[cloneRes.fileId].content);
  assert(clonedDrive.tab1_landing.admin_title === '12월 복제 신규 캠페인' &&
         clonedDrive.meta.cloned_from_file_id === 'FILE_NOV_OLD' &&
         !clonedDrive._partner_revision,
    'Cloned Drive JSON carries copied structure, new title, cloned_from_file_id and clean revision history');

  // Attempt 2nd clone when quota is 0 -> blocked!
  const cloneBlocked = sbCross.post({
    action: 'clone_partner_campaign',
    userToken: crossToken,
    sourceFileId: 'FILE_NOV_OLD'
  });
  assert(cloneBlocked.ok === false && cloneBlocked.quotaExceeded === true,
    'Clone blocked when monthly quota is exhausted (0 remaining)');

  logs.push('\n=== V6.0 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V6.0 TEST CRASH:', err);
  process.exit(1);
});
