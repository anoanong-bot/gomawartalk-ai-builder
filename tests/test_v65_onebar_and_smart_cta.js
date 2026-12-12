/**
 * tests/test_v65_onebar_and_smart_cta.js
 * 고마워톡 V6.5 파트너 검수·수정 화면(#stage-self-edit) 초심플 원바(드롭다운 + 보기/수정 토글 스위치),
 * 접이식 요청 메모 아코디언, 실시간 변경 감지(isDirty) & 하단 단일 스마트 버튼(Smart CTA) 전수 검증 스위트
 *
 * 검증 6대 영역 + 정적 무결성:
 *  [0] 정적 무결성: .gs 백틱 0건, 금지어 0건, 구형 모델 0건, API 키 노출 0건, V8 문법 컴파일, 조종석 V6.5 배지
 *  [1] 상단 중복 요소 전면 비노출(내부 뒤로가기/복사 줄, 4줄 정책 박스, 탭 1 요약 메타 카드, 임베드 썸네일 500x280 헤더) & 헤더 단일 버튼 이탈 확인
 *  [2] 1줄 고정 컨트롤 바(#pe-top-control-bar) 5대 탭 드롭다운(#pe-tab-select) & [보기 | 수정] 세그먼트 스위치(#pe-mode-switch) 양방향 전환
 *  [3] 접이식 요청 메모(#pe-memo-accordion) 기본 접힘 · 클릭 펼침 · 작성됨 배지 유지 · 실시간 isDirty 반영
 *  [4] 시안 단계(!isPostSettingRequest) 실시간 변경 감지 & 원복 시 단일 스마트 버튼 복귀(이대로 세팅 요청하기 <-> 수정 내용 반영 요청)
 *  [5] 메모 단독 작성 submit_partner_revision 프론트+백엔드(Backend_Proxy.gs GAS 샌드박스) 무오류 처리(시안 무료 차감 & 세팅후 1회 차감)
 *  [6] 세팅 요청 이후 단계(isPostSettingRequest) 보기/수정/변경 상태별 단일 스마트 버튼 동작 및 빈 수정 제출 차감 방지
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const backendSrc = fs.readFileSync(path.join(ROOT, 'Backend_Proxy.gs'), 'utf8');
const magnifierSrc = fs.readFileSync(path.join(ROOT, 'Sheet_ControlTower_Magnifier.gs'), 'utf8');
const botHtml = fs.readFileSync(path.join(ROOT, 'InterviewBot.html'), 'utf8');
const lbHtml = fs.readFileSync(path.join(ROOT, 'LandingBuilder.html'), 'utf8');
const ragSrc = fs.readFileSync(path.join(ROOT, 'engines', 'RagInterviewEngine.js'), 'utf8');
const manualSrc = fs.readFileSync(path.join(ROOT, 'data', 'GomawartalkManual.js'), 'utf8');
const presetsSrc = fs.readFileSync(path.join(ROOT, 'data', 'IndustryPresets.js'), 'utf8');
const alimSrc = fs.readFileSync(path.join(ROOT, 'data', 'AlimtalkTemplates.js'), 'utf8');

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

function extractMainInlineScript(htmlStr) {
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let best = '';
  let m;
  while ((m = re.exec(htmlStr)) !== null) {
    if (m[1].length > best.length) best = m[1];
  }
  return best;
}

function createSampleCampaignJson(title, channelName, ownerName) {
  return {
    meta: {
      brand_name: channelName || '청라미소치과',
      landing_style: 'empathy_story',
      design_theme: 'soft_card'
    },
    partner_info: {
      channel_name: channelName || '청라미소치과',
      owner_name: ownerName || '김원장',
      industry_label: '치과'
    },
    tab1_basic_settings: {
      channel_name: channelName || '청라미소치과',
      title_30chars: title || '겨울 임플란트 정밀 상담',
      description: '전문의 1:1 정밀 진단 안내',
      apply_btn_text: '무료 상담 신청',
      thumbnail_500x280: { badge: '겨울 혜택', headline: '통증 부담 낮춘 진단', subtext: '전문의 1:1 상담' }
    },
    tab1_landing: {
      admin_title: title || '겨울 임플란트 정밀 상담',
      landing_style: 'empathy_story'
    },
    tab2_landing_content: {
      blocks_1000px: [
        { step: 1, type: 'hero', tag: '겨울 혜택', title: '통증 부담 낮춘 진단', subtitle: '전문의 1:1 상담' },
        { step: 2, type: 'pain', title: '이런 고민 있으신가요?', items: ['통증이 걱정돼요', '비용이 막막해요', '기간이 궁금해요'] },
        { step: 3, type: 'solution', title: '3단계 안심 진료', points: ['정밀 촬영', '맞춤 계획', '사후 관리'] },
        { step: 4, type: 'trust', title: '전문의 직접 진료', profile: { name: '김원장', role: '대표원장', badges: ['전문의'], bio: '15년 경력', quote: '정직하게 진료합니다' } },
        { step: 5, type: 'cue', notice: '3초 간편 신청', arrow_text: '아래 버튼으로 신청하세요' }
      ]
    },
    tab3_application_form: {
      is_active: true,
      form_title: '간편 상담 신청',
      form_guide_text: '편하신 내용을 골라주세요.',
      questions: [
        { question_text: '가장 고민되는 부위는?', options: [{ answer_text: '어금니 임플란트' }, { answer_text: '앞니 심미치료' }] }
      ]
    },
    tab3_first_alimtalk: {
      template_id: 'TPL_001',
      template_header: '상담 접수 완료',
      template_body: '#{이름}님, #{안내제목} 신청이 접수되었습니다.',
      variables: { '안내제목': title || '겨울 임플란트 정밀 상담' },
      buttons: [{ name: '오시는 길' }]
    },
    tab4_interval_messages: { sequence: [] },
    tab5_date_messages: []
  };
}

function createMockElement(tag, id, parentContainer) {
  const attrs = {};
  const listeners = {};
  const classSet = new Set();
  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    id: id || '',
    value: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    disabled: false,
    dataset: {},
    style: {
      setProperty(k, v) { this[k] = v; },
      removeProperty(k) { delete this[k]; },
      getPropertyValue(k) { return this[k] || ''; }
    },
    files: [],
    parentNode: parentContainer || null,
    classList: {
      add: (...cs) => cs.forEach(c => classSet.add(c)),
      remove: (...cs) => cs.forEach(c => classSet.delete(c)),
      toggle: (c, f) => {
        if (f === undefined) {
          if (classSet.has(c)) { classSet.delete(c); return false; }
          classSet.add(c); return true;
        }
        if (f) classSet.add(c); else classSet.delete(c);
        return !!f;
      },
      contains: c => classSet.has(c)
    },
    get className() { return Array.from(classSet).join(' '); },
    set className(v) {
      classSet.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach(c => classSet.add(c));
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k] !== undefined ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    removeEventListener() {},
    dispatchEvent(evObj) {
      const ev = typeof evObj === 'string' ? { type: evObj, target: el } : Object.assign({ target: el }, evObj);
      if (ev.type === 'click' && typeof el.onclick === 'function') {
        el.onclick(ev);
      }
      (listeners[ev.type] || []).forEach(fn => fn(ev));
    },
    click() {
      el.dispatchEvent({ type: 'click', target: el });
    },
    closest(sel) {
      if (sel === '.pe-edit-pane' && el._inEditPane) return el;
      if (sel === '[data-mode]' && el.dataset && el.dataset.mode) return el;
      return null;
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    focus() {},
    scrollIntoView() {},
    getBoundingClientRect() { return { top: 0, left: 0, width: 375, height: 600 }; }
  };
  return el;
}

function createGasSandbox() {
  const sheetData = {};
  const sheetOrder = [];
  const sheetMeta = {};
  const driveFiles = {};
  let driveIdSeq = 1;

  function ensureMeta(name) {
    if (!sheetMeta[name]) {
      sheetMeta[name] = { validations: {}, rowHeights: {}, hiddenCols: {}, colWidths: {} };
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
      deleteColumns: (sc, cnt) => { sheetData[name].forEach(r => { if (r) r.splice(sc - 1, cnt); }); },
      deleteRow: (rowNum) => { sheetData[name].splice(rowNum - 1, 1); },
      setFrozenRows: (n) => { meta.frozenRows = n; },
      setFrozenColumns: (n) => { meta.frozenColumns = n; },
      setColumnWidth: (c, w) => { meta.colWidths[c] = w; },
      hideColumns: (c) => { meta.hiddenCols[c] = true; },
      setRowHeight: (r, h) => { meta.rowHeights[r] = h; },
      setRowHeights: (r, n, h) => { for (let i = 0; i < n; i++) meta.rowHeights[r + i] = h; },
      appendRow: (arr) => { sheetData[name].push(arr.slice()); },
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
          clearDataValidations: () => { meta.validations = {}; return rng; },
          setDataValidation: (rule) => {
            for (let j = 0; j < numC; j++) {
              meta.validations[r + ':' + (c + j)] = rule;
              meta.validations['col:' + (c + j)] = rule;
            }
            return rng;
          },
          getDataValidation: () => meta.validations[r + ':' + c] || meta.validations['col:' + c] || null,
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
          setFontFamily: () => rng,
          setBorder: () => rng,
          setNote: () => rng,
          merge: () => rng,
          breakApart: () => rng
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

  function makeDriveFile(id, name, content) {
    const rec = { id, name, content: String(content || ''), updated: new Date() };
    driveFiles[id] = rec;
    return {
      getId: () => rec.id,
      getName: () => rec.name,
      getUrl: () => 'https://drive.google.com/file/d/' + rec.id + '/view',
      getLastUpdated: () => rec.updated,
      getBlob: () => ({ getDataAsString: () => rec.content }),
      setContent: (txt) => { rec.content = String(txt || ''); rec.updated = new Date(); }
    };
  }

  const folderObj = {
    createFile: (name, content) => makeDriveFile('FILE_' + (driveIdSeq++), name, content),
    getFiles: () => {
      const arr = Object.keys(driveFiles).map(k => makeDriveFile(k, driveFiles[k].name, driveFiles[k].content));
      let idx = 0;
      return { hasNext: () => idx < arr.length, next: () => arr[idx++] };
    }
  };

  const scriptProps = {
    USER_TOKEN_SECRET: 'TEST_SECRET_V65',
    GOOGLE_CHAT_WEBHOOK_URL: 'https://chat.googleapis.com/mock'
  };

  const crypto = require('crypto');
  const box = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error, parseInt, parseFloat, isNaN, isFinite,
    encodeURIComponent, decodeURIComponent,
    Logger: { log: () => {} },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (scriptProps[k] !== undefined ? scriptProps[k] : null),
        setProperty: (k, v) => { scriptProps[k] = String(v); }
      })
    },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType() { return this; },
        getContent() { return this._txt; }
      })
    },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      formatDate: (d, tz, fmt) => formatKstMock(d, fmt),
      base64EncodeWebSafe: (data) => {
        const buf = Buffer.isBuffer(data) ? data : (Array.isArray(data) ? Buffer.from(data.map(b => b & 255)) : Buffer.from(String(data), 'utf8'));
        return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
      },
      base64DecodeWebSafe: (str) => {
        const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
        return Array.from(Buffer.from(s, 'base64'));
      },
      computeHmacSha256Signature: (msg, secret) => {
        const h = crypto.createHmac('sha256', String(secret)).update(String(msg), 'utf8').digest();
        return Array.from(h);
      },
      newBlob: (bytes) => ({
        getDataAsString: () => Buffer.from(Array.isArray(bytes) ? bytes : String(bytes)).toString('utf8')
      })
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ssObj,
      openById: () => ssObj,
      flush: () => {},
      WrapStrategy: { CLIP: 'CLIP', WRAP: 'WRAP' },
      DataValidationCriteria: { VALUE_IN_LIST: 'VALUE_IN_LIST' },
      newDataValidation: () => {
        let listVals = [];
        const b = {
          requireValueInList: (arr) => { listVals = arr.slice(); return b; },
          setAllowInvalid: () => b,
          setHelpText: () => b,
          build: () => ({
            getCriteriaType: () => 'VALUE_IN_LIST',
            getCriteriaValues: () => [listVals.slice(), true]
          })
        };
        return b;
      }
    },
    DriveApp: {
      getFoldersByName: () => ({ hasNext: () => true, next: () => folderObj }),
      createFolder: () => folderObj,
      getFileById: (id) => {
        const rec = driveFiles[id];
        if (!rec) throw new Error('File not found: ' + id);
        return {
          getId: () => rec.id,
          getName: () => rec.name,
          getUrl: () => 'https://drive.google.com/file/d/' + rec.id + '/view',
          getLastUpdated: () => rec.updated,
          getBlob: () => ({ getDataAsString: () => rec.content }),
          setContent: (txt) => { rec.content = String(txt || ''); rec.updated = new Date(); }
        };
      }
    },
    UrlFetchApp: {
      fetch: () => ({ getResponseCode: () => 200, getContentText: () => '{"ok":true}' })
    }
  };

  vm.createContext(box);
  vm.runInContext(backendSrc, box);

  function post(bodyObj) {
    const out = box.doPost({ postData: { contents: JSON.stringify(bodyObj) } });
    return JSON.parse(out.getContent());
  }

  return { box, post, driveFiles, sheetData };
}

function createInterviewBotSandbox(mockFetchHandler) {
  const elMap = {};
  const getEl = id => {
    if (!id) return null;
    if (!elMap[id]) elMap[id] = createMockElement('DIV', id);
    return elMap[id];
  };

  [
    'auth-gate', 'quota-blocked-gate', 'circuit-closed-gate', 'daily-free-exhausted-gate', 'phone-required-gate',
    'consult-app', 'kgm-chat-header', 'hdr-process-nav', 'hdr-proc-step0', 'hdr-proc-conn0', 'hdr-proc-step1', 'hdr-proc-conn', 'hdr-proc-step2',
    'hdr-bottom-gauge', 'stage-progress-fill', 'stage-progress-label', 'stage-progress-sub', 'stage-progress-top', 'q-course-bar',
    'hdr-mode-badge', 'hdr-progress-wrap', 'hdr-progress-num', 'partner-badge', 'btn-header-back', 'btn-top-campaign-hub', 'btn-top-ai-cfg',
    'kgm-workspace', 'chat-stream', 'bottom-action-sheet', 'stage-viewport', 'mobile-shell', 'flt-launcher', 'flt-sheet-backdrop',
    'stage-hub', 'stage-self-edit', 'stage-intro', 'stage-mode', 'stage-brain', 'stage-quick',
    'stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5',
    'hub-card-list', 'hub-past-wrap', 'btn-hub-toggle-past', 'hub-past-list', 'hub-team-pill', 'btn-hub-new-campaign',
    'pe-forbidden-wrap', 'pe-editor-body', 'pe-top-control-bar', 'pe-tab-select', 'pe-mode-switch', 'btn-pe-mode-preview', 'btn-pe-mode-edit',
    'pe-preview-tab1', 'pe-edit-tab1', 'pe-mirror-wrap', 'pe-mirror-loading', 'pe-landing-mirror-iframe',
    'pe-preview-tab2', 'pe-edit-tab2', 'pe-preview-tab3', 'pe-edit-tab3', 'pe-preview-tab4', 'pe-edit-tab4', 'pe-preview-tab5', 'pe-edit-tab5',
    'pe-sec-landing', 'pe-sec-photos', 'pe-sec-form', 'pe-sec-alim-tab3', 'pe-sec-alim-tab4', 'pe-sec-alim-tab5',
    'pe-photo-file-input', 'pe-memo-accordion', 'btn-pe-memo-toggle', 'pe-memo-written-badge', 'pe-memo-acc-body', 'pe-additional-memo',
    'pe-bottom-action-bar', 'btn-pe-smart-cta',
    'pe-paid-confirm-modal', 'pe-modal-title', 'pe-modal-desc', 'btn-pe-modal-cancel', 'btn-pe-modal-confirm',
    'quota-bar-row', 'quota-badge', 'quota-sub-hint', 'kakao-auth-overlay', 'kakao-auth-title', 'auth-status-box', 'btn-kakao-login',
    'pe-admin-title', 'pe-admin-title-cnt', 'pe-t1-desc', 'pe-t1-apply', 'pe-b1-tag', 'pe-b1-title', 'pe-b1-sub',
    'pe-b2-title', 'pe-b2-lead', 'pe-b2-quote', 'pe-b3-title', 'pe-b4-title', 'pe-b4-name', 'pe-b4-role', 'pe-b4-bio', 'pe-b4-badges', 'pe-b4-quote',
    'pe-b5-notice', 'pe-b5-arrow', 'pe-form-title', 'pe-form-guide'
  ].forEach(getEl);

  elMap['btn-pe-mode-preview'].dataset.mode = 'preview';
  elMap['btn-pe-mode-edit'].dataset.mode = 'edit';
  elMap['pe-tab-select'].value = 'tab1_landing';
  elMap['pe-memo-acc-body'].hidden = true;
  elMap['pe-memo-written-badge'].hidden = true;
  elMap['pe-paid-confirm-modal'].hidden = true;
  ['pe-admin-title', 'pe-t1-desc', 'pe-t1-apply', 'pe-b1-tag', 'pe-b1-title', 'pe-b1-sub',
   'pe-b2-title', 'pe-b2-lead', 'pe-b2-quote', 'pe-b3-title', 'pe-b4-title', 'pe-b4-name', 'pe-b4-role', 'pe-b4-bio', 'pe-b4-badges', 'pe-b4-quote',
   'pe-b5-notice', 'pe-b5-arrow', 'pe-form-title', 'pe-form-guide'].forEach(id => {
    elMap[id]._inEditPane = true;
  });

  const lsMap = {};
  const ssMap = {};
  const proxyCalls = [];

  const doc = {
    readyState: 'complete',
    body: createMockElement('BODY', 'body'),
    documentElement: createMockElement('HTML', 'html'),
    activeElement: null,
    createElement: tag => createMockElement(tag),
    getElementById: id => getEl(id),
    querySelector(sel) {
      if (!sel) return null;
      const m = sel.match(/^#([A-Za-z0-9_-]+)$/);
      if (m) {
        if (m[1] === 'pe-policy-banner' || m[1] === 'pe-tab1-meta-summary' || m[1] === 'btn-pe-back-hub' || m[1] === 'btn-pe-clone-new' || m[1] === 'btn-pe-request-setting' || m[1] === 'btn-pe-submit-revision') {
          return null;
        }
        return getEl(m[1]);
      }
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '#pe-mode-switch [data-mode]') return [elMap['btn-pe-mode-preview'], elMap['btn-pe-mode-edit']];
      return [];
    },
    addEventListener() {},
    removeEventListener() {}
  };

  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: () => 1,
    URL: global.URL,
    URLSearchParams: global.URLSearchParams,
    document: doc,
    localStorage: {
      getItem: k => (lsMap[k] !== undefined ? lsMap[k] : null),
      setItem: (k, v) => { lsMap[k] = String(v); },
      removeItem: k => { delete lsMap[k]; }
    },
    sessionStorage: {
      getItem: k => (ssMap[k] !== undefined ? ssMap[k] : null),
      setItem: (k, v) => { ssMap[k] = String(v); },
      removeItem: k => { delete ssMap[k]; }
    },
    history: { pushState() {}, replaceState() {} },
    location: {
      protocol: 'https:',
      origin: 'https://anoanong-bot.github.io',
      hostname: 'anoanong-bot.github.io',
      href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html',
      search: '',
      hash: ''
    },
    navigator: { userAgent: 'Mozilla/5.0 (iPhone)', clipboard: { writeText: async () => {} } },
    innerWidth: 375,
    innerHeight: 812,
    scrollTo() {},
    addEventListener() {},
    removeEventListener() {},
    fetch: async (url, opts) => {
      const bodyObj = opts && opts.body ? JSON.parse(opts.body) : {};
      proxyCalls.push({ url, body: bodyObj });
      if (typeof mockFetchHandler === 'function') {
        const resObj = await mockFetchHandler(bodyObj);
        return { ok: true, status: 200, json: async () => resObj, text: async () => JSON.stringify(resObj) };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true, campaigns: [] }), text: async () => '{"ok":true,"campaigns":[]}' };
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);

  vm.runInContext(manualSrc, sandbox);
  vm.runInContext(alimSrc, sandbox);
  vm.runInContext(presetsSrc, sandbox);
  vm.runInContext(ragSrc, sandbox);
  vm.runInContext(extractMainInlineScript(botHtml), sandbox);

  return {
    BOT: sandbox.window.BOT,
    ST: sandbox.window.BOT.state(),
    PartnerEditHelper: sandbox.window.RagInterviewEngine.PartnerEdit,
    elMap,
    proxyCalls
  };
}

function loadLandingBuilderEmbedSandbox() {
  const elMap = {};
  const lblNodes = [createMockElement('DIV'), createMockElement('DIV')];
  const rootEl = createMockElement('HTML');
  const bodyEl = createMockElement('BODY');
  rootEl.clientWidth = 375;

  const getEl = id => {
    if (!id) return createMockElement('DIV');
    if (!elMap[id]) elMap[id] = createMockElement('DIV', id);
    return elMap[id];
  };

  const doc = {
    documentElement: rootEl,
    body: bodyEl,
    getElementById: id => getEl(id),
    querySelector: sel => (sel && sel.startsWith('#') ? getEl(sel.slice(1).split(/[\s.[\]:>]/)[0]) : null),
    querySelectorAll: sel => {
      if (sel && sel.includes('.embed-preview-section-lbl')) return lblNodes;
      return [];
    },
    createElement: tag => createMockElement(tag),
    addEventListener() {},
    removeEventListener() {}
  };

  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, Set, Map,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: fn => { if (typeof fn === 'function') fn(); return 1; },
    URL: global.URL,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    location: {
      protocol: 'https:',
      origin: 'https://anoanong-bot.github.io',
      href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/LandingBuilder.html?embed=partner_preview',
      search: '?embed=partner_preview',
      hash: ''
    },
    navigator: { clipboard: { writeText: async () => {} } },
    document: doc,
    innerWidth: 375,
    innerHeight: 812,
    ResizeObserver: null,
    fetch: async () => ({ ok: true, json: async () => ({}) }),
    addEventListener() {},
    removeEventListener() {},
    parent: { postMessage() {} }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);

  vm.runInContext(manualSrc, sandbox);
  vm.runInContext(alimSrc, sandbox);
  vm.runInContext(presetsSrc, sandbox);
  vm.runInContext(ragSrc, sandbox);
  vm.runInContext(extractMainInlineScript(lbHtml), sandbox);

  return { LB: sandbox.window.LB, lblNodes, rootEl, bodyEl };
}

async function run() {
  logs.push('=== V6.5 One-Bar (Dropdown + Toggle Switch) & Single Smart CTA Verification Suite ===');

  // ──────────────────────────────────────────────────────────────────────────
  // [0] Static Integrity, Security & V6.5 Version Badge
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[0] Static Integrity, Security & V6.5 Version Badge');
  assert(backendSrc.indexOf('`') === -1 && magnifierSrc.indexOf('`') === -1,
    'Backend_Proxy.gs and Sheet_ControlTower_Magnifier.gs contain 0 backticks');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(backendSrc + magnifierSrc + botHtml + lbHtml + ragSrc),
    '0 banned Kakao Alimtalk newsletter terms across all files');
  assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml + lbHtml),
    '0 hardcoded GEMINI_API_KEY in InterviewBot.html & LandingBuilder.html');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(backendSrc + botHtml + lbHtml + ragSrc),
    '0 legacy Gemini 1.5/2.0/2.5 text model references');
  let compiled = true;
  try {
    new vm.Script(extractMainInlineScript(botHtml));
    new vm.Script(extractMainInlineScript(lbHtml));
    new vm.Script(ragSrc);
  } catch (e) {
    compiled = false;
    logs.push('  Compile error: ' + e.message);
  }
  assert(compiled, 'InterviewBot.html, LandingBuilder.html & RagInterviewEngine.js compile cleanly in V8');
  assert(
    lbHtml.includes('고마워톡 조종석 <small>V7.4</small>') &&
    lbHtml.includes('V7.4 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링'),
    'LandingBuilder.html updates cockpit version badge and secondary hint to V6.9'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // [1] Removal of Top 5-Layer Clutter, Duplicate Buttons, Policy Box, Tab1 Meta Card & Embed Thumbnail Header
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[1] Top Redundant Elements Removed & Embed Thumbnail Header Hidden');
  const selfEditSlice = botHtml.slice(botHtml.indexOf('id="stage-self-edit"'), botHtml.indexOf('id="pe-paid-confirm-modal"'));
  assert(
    !selfEditSlice.includes('id="btn-pe-back-hub"') &&
    !selfEditSlice.includes('id="btn-pe-clone-new"') &&
    !selfEditSlice.includes('class="pe-top-bar"'),
    '#stage-self-edit removes duplicate internal back/clone button row (.pe-top-bar)'
  );
  assert(
    !selfEditSlice.includes('id="pe-policy-banner"') &&
    !selfEditSlice.includes('class="pe-policy-banner'),
    '#stage-self-edit removes 4-line top policy banner (#pe-policy-banner)'
  );
  assert(
    !selfEditSlice.includes('id="pe-tab1-meta-summary"') &&
    !selfEditSlice.includes('class="pe-t1-meta-card"'),
    'Tab 1 preview removes duplicate top campaign summary metadata card'
  );
  assert(
    !selfEditSlice.includes('id="btn-pe-request-setting"') &&
    !selfEditSlice.includes('id="btn-pe-submit-revision"') &&
    selfEditSlice.includes('id="pe-bottom-action-bar"') &&
    selfEditSlice.includes('id="btn-pe-smart-cta"'),
    'Bottom action bar renders ONLY a single Smart CTA button (#btn-pe-smart-cta) inside #pe-bottom-action-bar'
  );
  assert(
    /body\.embed-partner-preview\s+\.embed-preview-section-lbl[\s\S]{0,120}display:\s*none!important/.test(lbHtml) &&
    !/body\.embed-partner-preview\s+\.embed-preview-section-lbl\s*\{\s*display:\s*flex/.test(lbHtml),
    'LandingBuilder.html hides internal embed thumbnail/section header (500x280 · 16:9) in body.embed-partner-preview CSS'
  );
  const lbEmb = loadLandingBuilderEmbedSandbox();
  assert(
    lbEmb.lblNodes.every(n => n.hidden === true) && lbEmb.bodyEl.classList.contains('embed-partner-preview'),
    'LandingBuilder embed runtime explicitly hides .embed-preview-section-lbl nodes'
  );

  // Header single return button label + dirty-only exit confirmation
  const botSb = createInterviewBotSandbox();
  botSb.ST.verified = true;
  botSb.ST.user = { kakaoId: 'K_V65', name: '김원장', phone: '01012345678', channelName: '청라미소치과', role: '마스터' };
  botSb.ST.quota = { tier: 'Pro', limit: 10, used: 2, remaining: 8, allowed: true };
  botSb.ST.selfEdit.fileId = 'FILE_V65';
  botSb.ST.selfEdit.campaign = createSampleCampaignJson('겨울 임플란트 정밀 상담', '청라미소치과');
  botSb.ST.selfEdit.rowMeta = { settingStatus: '시안검토중', draftEditCount: 0, settingConfirmed: false };
  botSb.ST.selfEdit.policy = botSb.PartnerEditHelper.evaluateRevisionPolicy(botSb.ST.selfEdit.rowMeta);
  botSb.ST.selfEdit.entrySource = 'hub';
  botSb.BOT.goStage('self-edit');
  botSb.BOT.renderPartnerSelfEditor();

  assert(
    botSb.elMap['btn-header-back'].textContent === '← 내 캠페인 함' &&
    botSb.elMap['btn-header-back'].hidden === false,
    'Unified left back button #btn-header-back changes label to [← 내 캠페인 함] on #stage-self-edit entered from hub (V6.9)'
  );
  // Dirty -> clicking #btn-top-campaign-hub opens leave confirmation modal
  botSb.elMap['pe-additional-memo'].value = '이탈 테스트 메모';
  botSb.elMap['pe-additional-memo'].dispatchEvent('input');
  const leaveDirtyRes = botSb.BOT.handleTopCampaignHubClick();
  assert(
    leaveDirtyRes.confirmLeaveOpened === true &&
    botSb.elMap['pe-paid-confirm-modal'].hidden === false &&
    botSb.elMap['btn-pe-modal-confirm'].dataset.mode === 'leave_self_edit',
    'Clicking #btn-top-campaign-hub while isDirty=true opens unsaved-changes leave confirmation modal'
  );
  botSb.elMap['pe-paid-confirm-modal'].hidden = true;
  // Clean -> clicking #btn-top-campaign-hub directly returns to #stage-hub without modal
  botSb.elMap['pe-additional-memo'].value = '';
  botSb.elMap['pe-additional-memo'].dispatchEvent('input');
  await botSb.BOT.handleTopCampaignHubClick();
  assert(
    botSb.ST.stage === 'hub' && botSb.elMap['pe-paid-confirm-modal'].hidden === true,
    'Clicking #btn-top-campaign-hub while isDirty=false returns directly to #stage-hub without confirmation modal'
  );

  // Return to self-edit for remaining checks
  botSb.BOT.goStage('self-edit');
  botSb.BOT.renderPartnerSelfEditor();

  // ──────────────────────────────────────────────────────────────────────────
  // [2] Sticky 1-Row Control Bar (#pe-top-control-bar): Dropdown + [보기 | 수정] Switch
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[2] Sticky 1-Row Control Bar (#pe-top-control-bar): 5-Tab Dropdown + [보기 | 수정] Switch');
  assert(
    /\.pe-top-control-bar\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;[^}]*z-index:\s*40;/s.test(botHtml) &&
    botHtml.includes('value="tab1_landing">① 썸네일 · 신청페이지</option>') &&
    botHtml.includes('value="tab2_questions">② 신청질문 (폼)</option>') &&
    botHtml.includes('value="tab3_first_alimtalk">③ 신청직후 첫 알림톡</option>') &&
    botHtml.includes('value="tab4_delay_alimtalk">④ 며칠뒤 알림톡</option>') &&
    botHtml.includes('value="tab5_date_alimtalk">⑤ 날짜지정 알림톡</option>'),
    '#pe-top-control-bar is sticky (top:0, z-index:40) with all 5 required <select id="pe-tab-select"> options'
  );
  assert(
    /\.pe-mode-switch\s*\{[^}]*background:\s*#F1F5F9/s.test(botHtml) &&
    /\.pe-mode-seg\.is-active\s*\{[^}]*background:\s*#182232;[^}]*color:\s*#FFFFFF/s.test(botHtml),
    '#pe-mode-switch uses #F1F5F9 pill track with #182232 solid navy active segment and #FFFFFF text'
  );

  // Switch all 5 tabs via #pe-tab-select change event
  const tabPairs = [
    ['tab2_questions', 'tab2'],
    ['tab3_first_alimtalk', 'tab3'],
    ['tab4_delay_alimtalk', 'tab4'],
    ['tab5_date_alimtalk', 'tab5'],
    ['tab1_landing', 'tab1']
  ];
  let allTabsSwitched = true;
  tabPairs.forEach(([optVal, paneKey]) => {
    botSb.elMap['pe-tab-select'].value = optVal;
    botSb.elMap['pe-tab-select'].dispatchEvent({ type: 'change', target: botSb.elMap['pe-tab-select'] });
    if (botSb.ST.selfEdit.activeTab !== paneKey || botSb.elMap['pe-preview-' + paneKey].hidden !== false) {
      allTabsSwitched = false;
    }
  });
  assert(allTabsSwitched, 'Selecting each option (tab1_landing ~ tab5_date_alimtalk) in #pe-tab-select switches active pane accurately');

  // Toggle [보기 | 수정] switch both directions
  botSb.elMap['btn-pe-mode-edit'].click();
  const editModeOk =
    botSb.ST.selfEdit.viewMode === 'edit' &&
    botSb.elMap['btn-pe-mode-edit'].classList.contains('is-active') &&
    !botSb.elMap['btn-pe-mode-preview'].classList.contains('is-active') &&
    botSb.elMap['pe-edit-tab1'].hidden === false &&
    botSb.elMap['pe-preview-tab1'].hidden === true;
  botSb.elMap['btn-pe-mode-preview'].click();
  const previewModeOk =
    botSb.ST.selfEdit.viewMode === 'preview' &&
    botSb.elMap['btn-pe-mode-preview'].classList.contains('is-active') &&
    !botSb.elMap['btn-pe-mode-edit'].classList.contains('is-active') &&
    botSb.elMap['pe-preview-tab1'].hidden === false &&
    botSb.elMap['pe-edit-tab1'].hidden === true;
  assert(editModeOk && previewModeOk, '[보기 | 수정] segmented switch (#pe-mode-switch) toggles preview <-> edit cleanly in both directions');

  // ──────────────────────────────────────────────────────────────────────────
  // [3] Collapsible Memo Accordion (#pe-memo-accordion) & Instant isDirty Detection
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[3] Collapsible Manager Memo Accordion (#pe-memo-accordion)');
  assert(
    botSb.elMap['pe-memo-acc-body'].hidden === true &&
    botSb.elMap['pe-memo-accordion'].dataset.open === 'false' &&
    botSb.elMap['pe-memo-written-badge'].hidden === true &&
    botSb.BOT.isPartnerSelfEditDirty() === false,
    '#pe-memo-accordion starts collapsed by default with [작성됨] badge hidden and isDirty=false'
  );
  botSb.elMap['btn-pe-memo-toggle'].click();
  assert(
    botSb.elMap['pe-memo-acc-body'].hidden === false &&
    botSb.elMap['pe-memo-accordion'].dataset.open === 'true',
    'Clicking #btn-pe-memo-toggle expands #pe-memo-acc-body'
  );
  botSb.elMap['pe-additional-memo'].value = '1단 사진 색감을 더 밝게 부탁드려요';
  botSb.elMap['pe-additional-memo'].dispatchEvent('input');
  assert(
    botSb.elMap['pe-memo-written-badge'].hidden === false &&
    botSb.elMap['pe-memo-acc-body'].hidden === false &&
    botSb.BOT.isPartnerSelfEditDirty() === true,
    'Typing memo immediately shows [작성됨] badge, keeps accordion open, and sets isDirty=true'
  );
  // Attempting to collapse while memo is non-empty keeps accordion open
  botSb.elMap['btn-pe-memo-toggle'].click();
  assert(
    botSb.elMap['pe-memo-acc-body'].hidden === false && botSb.elMap['pe-memo-written-badge'].hidden === false,
    'Accordion remains expanded while memo text is present'
  );
  // Clearing memo restores badge hidden + isDirty=false + allows collapsing
  botSb.elMap['pe-additional-memo'].value = '   ';
  botSb.elMap['pe-additional-memo'].dispatchEvent('input');
  botSb.elMap['btn-pe-memo-toggle'].click();
  assert(
    botSb.elMap['pe-memo-written-badge'].hidden === true &&
    botSb.elMap['pe-memo-acc-body'].hidden === true &&
    botSb.BOT.isPartnerSelfEditDirty() === false,
    'Clearing memo (whitespace only) hides [작성됨], restores isDirty=false, and allows collapsing'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // [4] Draft Stage Real-Time Smart CTA Switching & Revert-to-Clean Recovery
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[4] Draft Stage (!isPostSettingRequest) Smart CTA Switching & Revert Recovery');
  botSb.ST.selfEdit.rowMeta = { settingStatus: '시안검토중', draftEditCount: 1, settingConfirmed: false };
  botSb.ST.selfEdit.policy = botSb.PartnerEditHelper.evaluateRevisionPolicy(botSb.ST.selfEdit.rowMeta); // 2 free left
  botSb.elMap['pe-admin-title'].value = '겨울 임플란트 정밀 상담';
  botSb.BOT.renderPartnerSelfEditor();

  // 4-1: Clean draft -> [이대로 세팅 요청] (V7.4 2-button preview mode)
  assert(
    (botSb.elMap['btn-pe-smart-cta'].textContent === '이대로 세팅 요청' || botSb.elMap['btn-pe-smart-cta'].textContent === '이대로 세팅 요청하기') &&
    botSb.elMap['btn-pe-smart-cta'].disabled === false &&
    botSb.elMap['btn-pe-smart-cta'].classList.contains('is-primary'),
    'Clean draft state displays solid dark CTA [이대로 세팅 요청]'
  );

  // Clicking [이대로 세팅 요청하기] opens exact final confirmation modal
  botSb.elMap['pe-paid-confirm-modal'].hidden = true;
  botSb.elMap['btn-pe-smart-cta'].click();
  assert(
    botSb.elMap['pe-paid-confirm-modal'].hidden === false &&
    botSb.elMap['pe-modal-desc'].textContent.includes('현재 5개 탭 시안으로 최종 확정하고 고마워톡 어드민 세팅을 요청하시겠습니까?') &&
    botSb.elMap['pe-modal-desc'].textContent.includes('세팅 요청 이후 내용을 수정하실 경우 월 이용횟수 1회가 차감됩니다.') &&
    botSb.elMap['btn-pe-modal-confirm'].dataset.mode === 'request_setting',
    'Clicking [이대로 세팅 요청하기] opens exact final confirmation modal'
  );
  botSb.elMap['pe-paid-confirm-modal'].hidden = true;

  // 4-2: Editing text field -> [수정 내용 반영 요청 (무료 2회 남음)], reverting text -> [이대로 세팅 요청하기]
  botSb.elMap['pe-admin-title'].value = '수정된 임플란트 캠페인';
  botSb.elMap['pe-editor-body'].dispatchEvent({ type: 'input', target: botSb.elMap['pe-admin-title'] });
  const afterEditLabel = botSb.elMap['btn-pe-smart-cta'].textContent;
  botSb.elMap['pe-admin-title'].value = '겨울 임플란트 정밀 상담';
  botSb.elMap['pe-editor-body'].dispatchEvent({ type: 'input', target: botSb.elMap['pe-admin-title'] });
  const afterRevertLabel = botSb.elMap['btn-pe-smart-cta'].textContent;
  assert(
    afterEditLabel === '수정 내용 반영 요청 (무료 2회 남음)' &&
    (afterRevertLabel === '이대로 세팅 요청' || afterRevertLabel === '이대로 세팅 요청하기'),
    'Editing field switches CTA to [수정 내용 반영 요청 (무료 2회 남음)] and reverting field restores [이대로 세팅 요청]'
  );

  // 4-3: Memo-only input -> [수정 내용 반영 요청 (무료 2회 남음)], clearing memo -> [이대로 세팅 요청]
  botSb.elMap['pe-additional-memo'].value = '썸네일 배경을 좀 더 따뜻하게 해주세요';
  botSb.elMap['pe-additional-memo'].dispatchEvent('input');
  const afterMemoLabel = botSb.elMap['btn-pe-smart-cta'].textContent;
  botSb.elMap['pe-additional-memo'].value = '';
  botSb.elMap['pe-additional-memo'].dispatchEvent('input');
  const afterMemoClearLabel = botSb.elMap['btn-pe-smart-cta'].textContent;
  assert(
    afterMemoLabel === '수정 내용 반영 요청 (무료 2회 남음)' &&
    (afterMemoClearLabel === '이대로 세팅 요청' || afterMemoClearLabel === '이대로 세팅 요청하기'),
    'Memo-only input switches CTA to [수정 내용 반영 요청 (무료 2회 남음)] and clearing restores [이대로 세팅 요청]'
  );

  // 4-4: Draft free edits exhausted (3/3 used -> freeRemaining=0) + dirty -> [수정 내용 반영 요청 (1회 차감)] + quota modal
  botSb.ST.selfEdit.rowMeta = { settingStatus: '시안수정요청', draftEditCount: 3, settingConfirmed: false };
  botSb.ST.selfEdit.policy = botSb.PartnerEditHelper.evaluateRevisionPolicy(botSb.ST.selfEdit.rowMeta);
  botSb.ST.quota = { tier: 'Pro', limit: 10, used: 4, remaining: 6, allowed: true };
  botSb.BOT.renderPartnerSelfEditor();
  botSb.elMap['pe-additional-memo'].value = '4회차 시안 유료 메모';
  botSb.elMap['pe-additional-memo'].dispatchEvent('input');
  const exhaustedLabel = botSb.elMap['btn-pe-smart-cta'].textContent;
  botSb.elMap['pe-paid-confirm-modal'].hidden = true;
  botSb.elMap['btn-pe-smart-cta'].click();
  assert(
    exhaustedLabel === '수정 내용 반영 요청 (1회 차감)' &&
    botSb.elMap['pe-paid-confirm-modal'].hidden === false &&
    botSb.elMap['pe-modal-desc'].textContent.includes('잔여 6회 -> 5회'),
    'Draft free-exhausted + dirty displays [수정 내용 반영 요청 (1회 차감)] and opens quota modal (잔여 6회 -> 5회)'
  );
  botSb.elMap['pe-paid-confirm-modal'].hidden = true;

  // ──────────────────────────────────────────────────────────────────────────
  // [5] End-to-End Memo-Only submit_partner_revision (Frontend + Backend_Proxy.gs)
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[5] Memo-Only submit_partner_revision (Frontend + Backend_Proxy.gs GAS Sandbox)');
  const gas = createGasSandbox();
  gas.box.setupV23ControlTowerSheet();
  const proTok = gas.box.signUserToken_('K_MEMO_1', '김원장', '01099887766', '미소치과');
  gas.post({ action: 'verifyUserAndQuota', userToken: proTok, plan: 'Pro', channelName: '청라미소치과' });
  const seedSub = gas.post({
    action: 'submit_campaign',
    userToken: proTok,
    payload: createSampleCampaignJson('메모단독 테스트 캠페인', '청라미소치과')
  });

  // Wire InterviewBot sandbox directly into GAS sandbox for end-to-end memo-only revision submit!
  const e2eBot = createInterviewBotSandbox(async (bodyObj) => gas.post(bodyObj));
  e2eBot.ST.verified = true;
  e2eBot.ST.user = { kakaoId: 'K_MEMO_1', name: '김원장', phone: '01099887766', channelName: '청라미소치과', role: '마스터', userToken: proTok };
  e2eBot.ST.userToken = proTok;
  e2eBot.ST.quota = { tier: 'Pro', limit: 10, used: 1, remaining: 9, allowed: true };
  e2eBot.ST.selfEdit.fileId = seedSub.fileId;
  e2eBot.ST.selfEdit.campaign = createSampleCampaignJson('메모단독 테스트 캠페인', '청라미소치과');
  e2eBot.ST.selfEdit.rowMeta = { settingStatus: '시안검토중', draftEditCount: 0, settingConfirmed: false };
  e2eBot.ST.selfEdit.policy = e2eBot.PartnerEditHelper.evaluateRevisionPolicy(e2eBot.ST.selfEdit.rowMeta);
  e2eBot.BOT.goStage('self-edit');
  e2eBot.BOT.renderPartnerSelfEditor();

  // Type ONLY memo without modifying any tab 1~5 fields
  e2eBot.elMap['pe-additional-memo'].value = '1단 사진만 따뜻한 분위기로 교체 부탁드립니다';
  e2eBot.elMap['pe-additional-memo'].dispatchEvent('input');
  const draftMemoRes = await e2eBot.BOT.executePartnerRevisionSubmit();
  const savedJsonAfterDraftMemo = JSON.parse(gas.driveFiles[seedSub.fileId].content);
  assert(
    draftMemoRes.ok === true &&
    draftMemoRes.creditCost === 0 &&
    draftMemoRes.draftEditCount === 1 &&
    draftMemoRes.freeDraftEditsRemaining === 2 &&
    draftMemoRes.settingStatus === '시안수정요청' &&
    savedJsonAfterDraftMemo._partner_revision.partnerRevisionMemo === '1단 사진만 따뜻한 분위기로 교체 부탁드립니다' &&
    savedJsonAfterDraftMemo.tab1_landing.admin_title === '메모단독 테스트 캠페인',
    'Draft stage memo-only submit_partner_revision succeeds with 0 credit, draftEditCount=1, memo saved & original copy 100% preserved'
  );

  // Confirm setting (request_admin_setting) then submit memo-only revision -> deducts 1 credit cleanly
  const reqRes = gas.post({ action: 'request_admin_setting', userToken: proTok, fileId: seedSub.fileId });
  assert(reqRes.ok === true && reqRes.settingConfirmed === true, 'request_admin_setting transitions campaign to post-setting stage');

  e2eBot.ST.selfEdit.rowMeta = { settingStatus: '결제·세팅요청', settingConfirmed: true };
  e2eBot.ST.selfEdit.policy = e2eBot.PartnerEditHelper.evaluateRevisionPolicy(e2eBot.ST.selfEdit.rowMeta);
  e2eBot.BOT.goStage('self-edit');
  e2eBot.BOT.renderPartnerSelfEditor();
  e2eBot.elMap['pe-additional-memo'].value = '세팅 후 알림톡 링크만 변경 요청드려요';
  e2eBot.elMap['pe-additional-memo'].dispatchEvent('input');
  const postMemoRes = await e2eBot.BOT.executePartnerRevisionSubmit();
  const savedJsonAfterPostMemo = JSON.parse(gas.driveFiles[seedSub.fileId].content);
  assert(
    postMemoRes.ok === true &&
    postMemoRes.creditCost === 1 &&
    postMemoRes.settingStatus === '수정요청' &&
    postMemoRes.quota.used === 2 &&
    postMemoRes.quota.remaining === 8 &&
    savedJsonAfterPostMemo._partner_revision.partnerRevisionMemo === '세팅 후 알림톡 링크만 변경 요청드려요',
    'Post-setting memo-only submit_partner_revision succeeds with 1 credit deduction (used 1->2), status=수정요청 & memo saved'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // [6] Post-Setting Stage (isPostSettingRequest=true) Smart CTA Matrix & Empty-Submit Guard
  // ──────────────────────────────────────────────────────────────────────────
  logs.push('\n[6] Post-Setting Stage (isPostSettingRequest=true) Smart CTA Matrix & Empty-Submit Guard');
  const postSb = createInterviewBotSandbox();
  postSb.ST.verified = true;
  postSb.ST.quota = { tier: 'Pro', limit: 10, used: 3, remaining: 7, allowed: true };
  postSb.ST.selfEdit.fileId = 'FILE_POST';
  postSb.ST.selfEdit.campaign = createSampleCampaignJson('확정 캠페인', '청라미소치과');
  postSb.ST.selfEdit.rowMeta = { settingStatus: '세팅완료', settingConfirmed: true };
  postSb.ST.selfEdit.policy = postSb.PartnerEditHelper.evaluateRevisionPolicy(postSb.ST.selfEdit.rowMeta);
  postSb.ST.selfEdit.viewMode = 'preview';
  postSb.elMap['pe-admin-title'].value = '확정 캠페인';
  postSb.BOT.goStage('self-edit');
  postSb.BOT.renderPartnerSelfEditor();

  // 6-1: !isDirty & preview -> outline [내용 수정하기 (제출 시 1회 차감)] -> click switches to edit mode without server call
  const stPreviewClean = postSb.elMap['btn-pe-smart-cta'].textContent;
  const previewIsOutline = postSb.elMap['btn-pe-smart-cta'].classList.contains('is-outline') && !postSb.elMap['btn-pe-smart-cta'].disabled;
  const callsBeforeClick = postSb.proxyCalls.length;
  postSb.elMap['btn-pe-smart-cta'].click();
  assert(
    stPreviewClean === '내용 수정하기 (제출 시 1회 차감)' &&
    previewIsOutline &&
    postSb.ST.selfEdit.viewMode === 'edit' &&
    postSb.elMap['btn-pe-mode-edit'].classList.contains('is-active') &&
    postSb.proxyCalls.length === callsBeforeClick,
    'Post-setting !isDirty in [보기] renders outline [내용 수정하기 (제출 시 1회 차감)] and switches to [수정] without server submission'
  );

  // 6-2: !isDirty & edit -> disabled [수정할 내용이나 메모를 입력해 주세요] & blocks empty submit
  const emptyGuardRes = postSb.BOT.handlePartnerSmartCtaClick();
  const directEmptyGuardRes = postSb.BOT.handlePartnerRevisionSubmitClick();
  assert(
    postSb.elMap['btn-pe-smart-cta'].textContent === '수정할 내용이나 메모를 입력해 주세요' &&
    postSb.elMap['btn-pe-smart-cta'].disabled === true &&
    emptyGuardRes.ok === false && emptyGuardRes.blocked === 'NO_CHANGES' &&
    directEmptyGuardRes.ok === false && directEmptyGuardRes.blocked === 'NO_CHANGES' &&
    postSb.proxyCalls.length === callsBeforeClick,
    'Post-setting !isDirty in [수정] renders disabled [수정할 내용이나 메모를 입력해 주세요] and blocks empty paid submission'
  );

  // 6-3: isDirty (edit or memo) -> solid dark [수정 내용 반영 요청 (1회 차감)] -> opens quota deduction modal
  postSb.elMap['pe-admin-title'].value = '확정 후 긴급 문구 변경';
  postSb.elMap['pe-editor-body'].dispatchEvent({ type: 'input', target: postSb.elMap['pe-admin-title'] });
  const dirtyPostLabel = postSb.elMap['btn-pe-smart-cta'].textContent;
  const dirtyPostPrimary = postSb.elMap['btn-pe-smart-cta'].classList.contains('is-primary') && !postSb.elMap['btn-pe-smart-cta'].disabled;
  postSb.elMap['pe-paid-confirm-modal'].hidden = true;
  postSb.elMap['btn-pe-smart-cta'].click();
  assert(
    dirtyPostLabel === '수정 내용 반영 요청 (1회 차감)' &&
    dirtyPostPrimary &&
    postSb.elMap['pe-paid-confirm-modal'].hidden === false &&
    postSb.elMap['pe-modal-desc'].textContent.includes('잔여 7회 -> 6회'),
    'Post-setting isDirty renders solid dark [수정 내용 반영 요청 (1회 차감)] and opens quota modal (잔여 7회 -> 6회)'
  );

  // 6-4: Quota remaining === 0 + isDirty -> disabled quota block
  postSb.elMap['pe-paid-confirm-modal'].hidden = true;
  postSb.ST.quota = { tier: 'Pro', limit: 10, used: 10, remaining: 0, allowed: false };
  postSb.BOT.updatePartnerSmartCta();
  const zeroQuotaRes = postSb.BOT.handlePartnerSmartCtaClick();
  assert(
    postSb.elMap['btn-pe-smart-cta'].textContent === '이번 달 이용횟수 소진 (제출 불가)' &&
    postSb.elMap['btn-pe-smart-cta'].disabled === true &&
    zeroQuotaRes.ok === false && zeroQuotaRes.quotaExceeded === true,
    'Post-setting quota=0 disables Smart CTA with [이번 달 이용횟수 소진 (제출 불가)] and blocks submission'
  );

  logs.push('\n=== V6.5 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V6.5 TEST CRASH:', err);
  process.exit(1);
});
