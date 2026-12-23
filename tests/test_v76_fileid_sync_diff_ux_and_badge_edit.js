'use strict';
/**
 * 고마워톡 V7.6 실전 검수 5대 오류 일괄 수정 전수 자동화 검증 스위트
 *  [1] 파트너 수정 링크 최신 fileId 강제 동기화 (CURRENT_CLOUD_FILE_ID + meta.file_id)
 *  [2] 저장 후에도 파트너 수정 비교창 유지 & 조종석 본문 원문(수정 전 원문) 표기
 *  [3] 모바일 자연 줄바꿈(word-break: keep-all; text-wrap: balance;) & 엔터 삭제 시 자동 띄어쓰기 보정 + 비교창 구분
 *  [4] 4단 프로필 배지(section4_trust profile.badges) 캔버스 직접 클릭 편집 -> 상태·JSON 즉시 반영
 *  [5] 파트너 Diff 경로 매핑 통일 (_partner_revision.changedPaths <-> thumbnail_500x280 / blocks_1000px)
 *  [6] 정적 무결성 (백틱 0건, 금지어 0건, 구형 모델 0건, 공개 파일 API 키 0건, V7.6 배지)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const readUtf8 = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
function assert(cond, msg) {
  if (cond) {
    pass++;
    console.log('  [PASS] ' + msg);
  } else {
    fail++;
    console.error('  [FAIL] ' + msg);
  }
}

console.log('=== V7.6 FileId Sync, Persistent Diff Review, Smart Newline Space, Badge Edit & Unified Diff Path Suite ===\n');

const lbHtml = readUtf8('LandingBuilder.html');
const botHtml = readUtf8('InterviewBot.html');
const ragJs = readUtf8('engines/RagInterviewEngine.js');
const proxyGs = readUtf8('Backend_Proxy.gs');
const magGs = readUtf8('Sheet_ControlTower_Magnifier.gs');

// ── [0] 정적 무결성 & CSS 자연 줄바꿈 검증 ──
console.log('[0] Static Integrity, V7.6 Badge & Mobile Word-Break / Text-Wrap CSS');
const BANNED_RE = new RegExp('\\uB274\\uC2A4\\uB808\\uD130', 'i');
assert(!BANNED_RE.test(lbHtml) && !BANNED_RE.test(botHtml) && !BANNED_RE.test(ragJs) && !BANNED_RE.test(proxyGs),
  '0 forbidden Kakao newsletter terms across all V7.6 files');
assert(!/`/.test(proxyGs) && !/`/.test(magGs), '0 backticks in Backend_Proxy.gs and Sheet_ControlTower_Magnifier.gs');
assert(!/AIzaSy[A-Za-z0-9_-]{20,}/.test(botHtml), '0 hardcoded Gemini API keys in InterviewBot.html');
assert(!/gemini-(?:1\.5|2\.0|2\.5)-/i.test(lbHtml) && !/gemini-(?:1\.5|2\.0|2\.5)-/i.test(botHtml) && !/gemini-(?:1\.5|2\.0|2\.5)-/i.test(ragJs),
  '0 deprecated Gemini 1.5/2.0/2.5 model references');
assert(lbHtml.includes('고마워톡 조종석 <small>V7.6</small>') && lbHtml.includes('🚀 V7.6 375px 실물 미리보기 · 출고 시 1,000px 고해상도 자동 렌더링'),
  'LandingBuilder.html top badge and secondary hint updated to V7.6');

// Fix 3 CSS checks
assert(
  /\.lb-title\{[^}]*word-break:keep-all;text-wrap:balance/.test(lbHtml) &&
  /\.pain-item-head\{[^}]*word-break:keep-all;text-wrap:balance/.test(lbHtml) &&
  /\.sol-item-head\{[^}]*word-break:keep-all;text-wrap:balance/.test(lbHtml) &&
  /\.trust-profile-badge\{[^}]*word-break:keep-all;text-wrap:balance/.test(lbHtml) &&
  /\.pe-kk-title\{[^}]*word-break:keep-all;text-wrap:balance/.test(lbHtml),
  'LandingBuilder.html applies word-break: keep-all; text-wrap: balance; to title and card copy rules'
);
assert(
  /\.pe-card-title\s*\{[^}]*word-break:\s*keep-all;\s*text-wrap:\s*balance;/.test(botHtml) &&
  /\.pe-mfp-title\s*\{[^}]*word-break:\s*keep-all;\s*text-wrap:\s*balance;/.test(botHtml) &&
  /\.pe-kk-body\s*\{[^}]*word-break:\s*keep-all;[^}]*text-wrap:\s*balance;/.test(botHtml) &&
  /\.hub-row-title\s*\{[^}]*word-break:\s*keep-all;\s*text-wrap:\s*balance;/.test(botHtml) &&
  /\.pe-acc-summary\s*\{[^}]*word-break:\s*keep-all;\s*text-wrap:\s*balance;/.test(botHtml),
  'InterviewBot.html applies word-break: keep-all; text-wrap: balance; to title and card copy rules'
);

// Fix 2 CSS capture & embed isolation
assert(
  lbHtml.includes('body.capturing .partner-diff-inline-bar,body.embed-partner-preview .partner-diff-inline-bar{display:none!important}') &&
  lbHtml.includes('body.capturing .partner-diff-highlight,body.embed-partner-preview .partner-diff-highlight{outline:none!important;background-color:inherit!important}'),
  'Cockpit inline diff bars and highlights are completely hidden during PNG capture and partner iframe preview'
);

// ── [1] RagInterviewEngine.js + Backend_Proxy.gs Unified Diff Path Mapping & Whitespace Classification ──
console.log('\n[1] Fix 5 & Fix 3: RagInterviewEngine.js & Backend_Proxy.gs Unified Diff Path Mapping');
const ragSandbox = { window: {}, console, Date, Math, JSON, Object, Array, RegExp, String, Number, Boolean, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent };
ragSandbox.globalThis = ragSandbox.window;
vm.runInNewContext(ragJs, ragSandbox);
const PE = ragSandbox.window.GomawarPartnerEdit;

assert(!!PE && typeof PE.normalizePartnerDiffPath === 'function' && typeof PE.diffPathToStoragePath === 'function' && typeof PE.resolveValueByDiffPath === 'function' && typeof PE.classifyDiffChange === 'function',
  'GomawarPartnerEdit exports normalizePartnerDiffPath, diffPathToStoragePath, resolveValueByDiffPath, classifyDiffChange');

const pathPairs = [
  ['landing.admin_title', 'tab1_basic_settings.title_30chars'],
  ['landing.description', 'tab1_basic_settings.description'],
  ['landing.apply_btn_text', 'tab1_basic_settings.apply_btn_text'],
  ['landing.thumb_badge', 'tab1_basic_settings.thumbnail_500x280.badge'],
  ['landing.thumb_headline', 'tab1_basic_settings.thumbnail_500x280.headline'],
  ['landing.thumb_subtext', 'tab1_basic_settings.thumbnail_500x280.subtext'],
  ['photos.thumb', 'tab1_basic_settings.thumbnail_500x280.visual_image'],
  ['landing.block1.tag', 'tab2_landing_content.blocks_1000px[0].tag'],
  ['landing.block1.title', 'tab2_landing_content.blocks_1000px[0].title'],
  ['landing.block1.subtitle', 'tab2_landing_content.blocks_1000px[0].subtitle'],
  ['photos.block1', 'tab2_landing_content.blocks_1000px[0].visual_image'],
  ['landing.block2.items[1]', 'tab2_landing_content.blocks_1000px[1].items[1]'],
  ['landing.block3.points[2]', 'tab2_landing_content.blocks_1000px[2].points[2]'],
  ['photos.block3', 'tab2_landing_content.blocks_1000px[2].visual_image'],
  ['landing.block4.profile_name', 'tab2_landing_content.blocks_1000px[3].profile.name'],
  ['landing.block4.profile_badges[0]', 'tab2_landing_content.blocks_1000px[3].profile.badges[0]'],
  ['landing.block4.profile_bio', 'tab2_landing_content.blocks_1000px[3].profile.bio'],
  ['photos.block4', 'tab2_landing_content.blocks_1000px[3].visual_image'],
  ['landing.block5.notice', 'tab2_landing_content.blocks_1000px[4].notice'],
  ['landing.block5.arrow_text', 'tab2_landing_content.blocks_1000px[4].arrow_text'],
  ['form.form_title', 'tab3_application_form.form_title'],
  ['form.questions[0].options[1].answer_text', 'tab3_application_form.questions[0].options[1].answer_text'],
  ['alimtalk.tab3.variables.안내제목', 'tab3_first_alimtalk.variables.안내제목'],
  ['memo.partnerRevisionMemo', '_partner_revision.partnerRevisionMemo']
];

let allRoundTripOk = true;
pathPairs.forEach(([canon, storage]) => {
  if (PE.diffPathToStoragePath(canon) !== storage || PE.normalizePartnerDiffPath(storage) !== canon) {
    allRoundTripOk = false;
    console.error('    Path mismatch:', canon, '<->', storage, 'got:', PE.diffPathToStoragePath(canon), PE.normalizePartnerDiffPath(storage));
  }
});
assert(allRoundTripOk, 'All 24 canonical <-> storage diff path pairs round-trip cleanly');

const baseCampaign = {
  meta: { brand_name: '바른수학', file_id: 'master_old_000' },
  tab1_basic_settings: {
    title_30chars: '수학 내신 무료 진단',
    description: '기존 설명문구입니다',
    apply_btn_text: '무료 신청하기',
    thumbnail_500x280: { badge: '중고등 수학', headline: '첫줄\n둘째줄', subtext: '기존 부제', visual_image: 'data:image/png;base64,OLDTHUMB' }
  },
  tab2_landing_content: {
    blocks_1000px: [
      { step: 1, type: 'hero', tag: '중고등 수학', title: '첫줄\n둘째줄', subtitle: '기존 부제', visual_image: 'data:image/png;base64,OLD1' },
      { step: 2, type: 'empathy', title: '고민 제목', items: [{ icon: 'check', text: '오답이 반복돼요' }, '개념이 흔들려요'], lead: '기존 리드', bottom_quote: '기존 하단' },
      { step: 3, type: 'solution', title: '해결 제목', points: ['1:1 오답 클리닉', '주간 테스트'], visual_image: 'data:image/png;base64,OLD3' },
      { step: 4, type: 'authority', title: '강사 소개', layout: 'profile_card', profile: { name: '장희지 원장', role: '대표 강사', badges: ['서울대 수학과', '12년 경력'], bio: '학생 눈높이 맞춤 지도', quote: '포기하지 않으면 오릅니다' }, visual_image: 'data:image/png;base64,OLD4' },
      { step: 5, type: 'cta', notice: '선착순 마감 안내', arrow_text: '아래 버튼으로 신청하세요' }
    ]
  },
  tab3_application_form: {
    form_title: '간편 신청폼',
    form_guide_text: '안내문구',
    questions: [{ question_text: '학년을 선택하세요', options: [{ answer_text: '중등' }, { answer_text: '고등' }] }]
  },
  tab3_first_alimtalk: { template_id: 'tpl_1', variables: { 안내제목: '기존 안내' } }
};

const afterCampaign = PE.applyPartnerEditsToCampaignJson(baseCampaign, {
  landing: {
    admin_title: '수학 내신 1:1 무료 진단',
    thumb_headline: '첫줄 둘째줄',
    block1: { title: '첫줄 둘째줄' },
    block2: { items: ['오답이 매번 반복돼요', '개념이 흔들려요'] },
    block4: { profile_badges: ['서울대 수학과 수석', '12년 경력'] }
  },
  photos: { block4: 'data:image/jpeg;base64,NEWPHOTO4' }
});

const clientDiff = PE.computePartnerCampaignDiff(baseCampaign, afterCampaign, {
  photoChanges: { block4: { changed: true } },
  partnerMemo: '4단 배지 강조 부탁드려요'
});
assert(clientDiff.changedPaths.includes('landing.admin_title') && clientDiff.changedPaths.includes('landing.block2.items[0]') &&
  clientDiff.changedPaths.includes('landing.block4.profile_badges[0]') && clientDiff.changedPaths.includes('photos.block4') &&
  clientDiff.changedPaths.includes('landing.thumb_headline') && clientDiff.changedPaths.includes('landing.block1.title'),
  'computePartnerCampaignDiff detects admin_title, object-wrapped block2.items[0], block4.profile_badges[0], photos.block4, and whitespace changes');
assert(clientDiff.beforeMap['landing.block2.items[0]'] === '오답이 반복돼요',
  'buildEditableSnapshot unwraps object-type block2.items cleanly (not [object Object])');
assert(clientDiff.whitespaceOnlyPaths.includes('landing.thumb_headline') && clientDiff.whitespaceOnlyPaths.includes('landing.block1.title') &&
  !clientDiff.whitespaceOnlyPaths.includes('landing.admin_title') && clientDiff.substantivePaths.includes('landing.admin_title') &&
  clientDiff.substantivePaths.includes('landing.block4.profile_badges[0]') && clientDiff.substantivePaths.includes('photos.block4'),
  'classifyDiffChange cleanly separates substantive text/photo edits from whitespace/newline-only edits');
assert(PE.resolveValueByDiffPath(afterCampaign, 'tab1_basic_settings.thumbnail_500x280.headline') === '첫줄 둘째줄' &&
  PE.resolveValueByDiffPath(afterCampaign, 'tab2_landing_content.blocks_1000px[3].profile.badges[0]') === '서울대 수학과 수석',
  'resolveValueByDiffPath resolves storage-schema paths directly against saved campaign structure');

// Backend_Proxy.gs server diff & save_cockpit_final verification
const gsSandbox = {
  console, Date, Math, JSON, Object, Array, RegExp, String, Number, Boolean, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
  Logger: { log: () => {} },
  Utilities: {
    formatDate: () => '2026-12-24 10:30',
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    computeDigest: () => [1, 2, 3, 4]
  },
  MimeType: { PLAIN_TEXT: 'text/plain' },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => '' }) },
  DriveApp: (() => {
    const files = {};
    const makeFile = (id, content) => {
      files[id] = { id, content };
      return {
        getId: () => id,
        getUrl: () => 'https://drive.google.com/file/d/' + id + '/view',
        setContent: c => { files[id].content = c; },
        getBlob: () => ({ getDataAsString: () => files[id].content })
      };
    };
    return {
      _files: files,
      getFileById: id => files[id] ? makeFile(id, files[id].content) : makeFile(id, '{}'),
      getFoldersByName: () => ({ hasNext: () => true, next: () => ({ createFile: (name, content) => makeFile('new_drive_file_888', content) }) })
    };
  })()
};
vm.runInNewContext(proxyGs, gsSandbox);

const serverDiff = gsSandbox.computePartnerDiffServer_(baseCampaign, afterCampaign, {
  photoChanges: { block4: { changed: true } },
  partnerMemo: '4단 배지 강조 부탁드려요'
});
assert(
  serverDiff.changedPaths.includes('landing.admin_title') &&
  serverDiff.changedPaths.includes('landing.block4.profile_badges[0]') &&
  serverDiff.storagePathMap['landing.thumb_headline'] === 'tab1_basic_settings.thumbnail_500x280.headline' &&
  serverDiff.storagePathMap['landing.block4.profile_badges[0]'] === 'tab2_landing_content.blocks_1000px[3].profile.badges[0]' &&
  serverDiff.whitespaceOnlyPaths.includes('landing.block1.title') &&
  serverDiff.substantivePaths.includes('landing.admin_title'),
  'Backend_Proxy.gs computePartnerDiffServer_ produces unified storagePathMap, beforeMap, afterMap, and whitespace/substantive split'
);

// Verify handleSaveCockpitFinal_ records payload.meta.file_id and preserves acknowledged=false when acknowledgePartnerDiff is false
const savePayload = JSON.parse(JSON.stringify(afterCampaign));
savePayload._partner_revision = { changedPaths: serverDiff.changedPaths, beforeMap: serverDiff.beforeMap, acknowledged: false };
const saveResExisting = gsSandbox.handleSaveCockpitFinal_({
  source: 'COCKPIT',
  cockpitAuth: true,
  adminBypass: true,
  fileId: 'row_latest_file_999',
  acknowledgePartnerDiff: false,
  payload: savePayload
});
const savedDriveJson = JSON.parse(gsSandbox.DriveApp._files['row_latest_file_999'].content);
assert(saveResExisting.ok === true && saveResExisting.fileId === 'row_latest_file_999' && savedDriveJson.meta.file_id === 'row_latest_file_999' && savedDriveJson._partner_revision.acknowledged === false,
  'Backend handleSaveCockpitFinal_ persists meta.file_id=fileId and keeps _partner_revision.acknowledged=false when acknowledgePartnerDiff=false');

// ── [2] InterviewBot.html Fix 3 Runtime: 엔터 삭제 시 자동 공백 1칸 보정 ──
console.log('\n[2] Fix 3 Runtime: InterviewBot.html Newline Delete Auto-Space Correction');
const fnStart = botHtml.indexOf('const PE_JOIN_CHAR_RE =');
const fnEnd = botHtml.indexOf("if ($('#pe-editor-body')) {", fnStart);
assert(fnStart > 0 && fnEnd > fnStart, 'Located fixJoinedCharsAfterNewlineDelete helper in InterviewBot.html');
const botHelperCtx = { console };
vm.runInNewContext(botHtml.slice(fnStart, fnEnd), botHelperCtx);
const fixNewline = botHelperCtx.fixJoinedCharsAfterNewlineDelete;

const r1 = fixNewline('안녕\n하세요', '안녕하세요', 2);
assert(r1.fixed === true && r1.value === '안녕 하세요' && r1.caret === 3, 'Korean + \\n + Korean -> auto-inserts 1 space ("안녕 하세요")');
const r2 = fixNewline('무료\n3회', '무료3회', 2);
assert(r2.fixed === true && r2.value === '무료 3회' && r2.caret === 3, 'Korean + \\n + Number -> auto-inserts 1 space ("무료 3회")');
const r3 = fixNewline('AI\n가이드', 'AI가이드', 2);
assert(r3.fixed === true && r3.value === 'AI 가이드' && r3.caret === 3, 'English + \\n + Korean -> auto-inserts 1 space ("AI 가이드")');
const r4 = fixNewline('첫줄\n\n둘째줄', '첫줄둘째줄', 2);
assert(r4.fixed === true && r4.value === '첫줄 둘째줄' && r4.caret === 3, 'Multi-newline (\\n\\n) deleted between chars -> auto-inserts 1 space');
const r5 = fixNewline('안녕 \n하세요', '안녕 하세요', 3);
assert(r5.fixed === false && r5.value === '안녕 하세요', 'Already has space before \\n -> does NOT double-space');
const r6 = fixNewline('안녕하세요.\n반갑습니다', '안녕하세요.반갑습니다', 6);
assert(r6.fixed === false && r6.value === '안녕하세요.반갑습니다', 'Punctuation before \\n -> does NOT force space');
const r7 = fixNewline('\n첫줄', '첫줄', 0);
assert(r7.fixed === false && r7.value === '첫줄', 'Leading newline deletion -> does NOT insert leading space');
assert(botHtml.includes('handlePartnerTextareaNewlineKeydown') && botHtml.includes("addEventListener('beforeinput'"),
  'InterviewBot.html binds both desktop keydown (Backspace/Delete) and mobile IME beforeinput/input fallback');

// ── [3] LandingBuilder.html Runtime Verification: Fixes 1, 2, 3, 4, 5 in Live-Like DOM ──
console.log('\n[3] Fixes 1~5 Live Runtime Verification in LandingBuilder.html');
// Extract and test key functions from LandingBuilder.html in a lightweight DOM harness
assert(lbHtml.includes('let CURRENT_CLOUD_FILE_ID = \'\';') && lbHtml.includes('function syncCurrentCloudFileId('),
  'LandingBuilder.html defines CURRENT_CLOUD_FILE_ID and syncCurrentCloudFileId()');
assert(lbHtml.includes('ackPartnerDiffOnSave: false'),
  'LandingBuilder.html sets CLOUD_SYNC_STATE.ackPartnerDiffOnSave = false by default');
assert(lbHtml.includes('id="btn-dismiss-partner-diff" data-act="ack-partner-diff">✅ 검수 완료 · 알림 닫기</button>'),
  'LandingBuilder.html renders dedicated [✅ 검수 완료 · 알림 닫기] button');
assert(lbHtml.includes('✏️ 실제 문구·사진 변경 (') && lbHtml.includes('↩️ 줄바꿈·띄어쓰기 정리 ('),
  'LandingBuilder.html partner diff banner separates [실제 문구·사진 변경] and [줄바꿈·띄어쓰기 정리]');
assert(lbHtml.includes("beforeBox.textContent = '수정 전 원문: ' + beforeStr;") && lbHtml.includes("pill.textContent = '✏️ 파트너 수정됨';"),
  'LandingBuilder.html inline diff bar renders both [✏️ 파트너 수정됨] pill and [수정 전 원문]');
assert(lbHtml.includes('class="trust-profile-badge ed" contenteditable="true" data-single data-f="profile_badges" data-badge-idx="'),
  'LandingBuilder.html renders 4단 profile badges as directly click-editable contenteditable pills');
assert(lbHtml.includes("const badgeEls = $$('.trust-profile-badge[data-badge-idx]', el);") &&
  lbHtml.includes('b.profile.badges = badgeEls.map(be => readText(be).trim()).filter(Boolean);'),
  'LandingBuilder.html syncLandingFromDom() reads edited 4단 profile badges directly into state & JSON');

// Execute actual LandingBuilder.html functions (syncCurrentCloudFileId, buildCockpitPartnerEditUrl, saveCockpitFinalToCloud, loadIntake, renderPartnerDiffBanner, applyPartnerDiffHighlights, syncLandingFromDom) in VM!
const lbScriptStart = lbHtml.lastIndexOf('<script>');
const lbScriptEnd = lbHtml.lastIndexOf('</script>');
const lbScript = lbHtml.slice(lbScriptStart + 8, lbScriptEnd);

// Minimal DOM tree implementation supporting querySelector/querySelectorAll, insertBefore, classList, attributes, innerHTML
class MockEl {
  constructor(tag, id) {
    this.tagName = String(tag || 'DIV').toUpperCase();
    this.id = id || '';
    this.className = '';
    this.attrs = {};
    this.dataset = {};
    this.children = [];
    this.parentElement = null;
    this.hidden = false;
    this.disabled = false;
    this.title = '';
    this.value = '';
    this._text = '';
    this._html = '';
    this.style = {};
    this.classList = {
      add: (...cs) => {
        const cur = new Set(this.className.split(/\s+/).filter(Boolean));
        cs.forEach(c => cur.add(c));
        this.className = Array.from(cur).join(' ');
      },
      remove: (...cs) => {
        const cur = new Set(this.className.split(/\s+/).filter(Boolean));
        cs.forEach(c => cur.delete(c));
        this.className = Array.from(cur).join(' ');
      },
      toggle: (c, force) => {
        const has = this.classList.contains(c);
        const on = force === undefined ? !has : !!force;
        if (on) this.classList.add(c); else this.classList.remove(c);
      },
      contains: c => this.className.split(/\s+/).filter(Boolean).includes(c)
    };
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'id') this.id = String(v);
    if (k === 'class') this.className = String(v);
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      this.dataset[camel] = String(v);
    }
  }
  getAttribute(k) { return this.attrs[k] !== undefined ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(ch) {
    if (ch.parentElement) ch.parentElement.removeChild(ch);
    ch.parentElement = this;
    this.children.push(ch);
    return ch;
  }
  insertBefore(newNode, refNode) {
    if (newNode.parentElement) newNode.parentElement.removeChild(newNode);
    const idx = this.children.indexOf(refNode);
    newNode.parentElement = this;
    if (idx === -1) this.children.push(newNode);
    else this.children.splice(idx, 0, newNode);
    return newNode;
  }
  removeChild(ch) {
    const idx = this.children.indexOf(ch);
    if (idx !== -1) this.children.splice(idx, 1);
    ch.parentElement = null;
  }
  remove() { if (this.parentElement) this.parentElement.removeChild(this); }
  get nextSibling() {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return (idx !== -1 && idx + 1 < this.parentElement.children.length) ? this.parentElement.children[idx + 1] : null;
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v || ''); }
  get innerText() { return this._text; }
  set innerText(v) { this._text = String(v || ''); }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v || ''); }
  matchesSimple(sel) {
    let s = sel.trim();
    if (!s) return false;
    const idM = s.match(/#([a-zA-Z0-9_-]+)/);
    if (idM && this.id !== idM[1]) return false;
    s = s.replace(/#[a-zA-Z0-9_-]+/g, '');
    const attrRe = /\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g;
    let am;
    while ((am = attrRe.exec(s)) !== null) {
      const k = am[1], v = am[2];
      const actual = this.attrs[k];
      if (v === undefined) { if (actual === undefined) return false; }
      else { if (actual !== v) return false; }
    }
    s = s.replace(attrRe, '');
    const clsRe = /\.([a-zA-Z0-9_-]+)/g;
    let cm;
    while ((cm = clsRe.exec(s)) !== null) {
      if (!this.classList.contains(cm[1])) return false;
    }
    s = s.replace(clsRe, '').trim();
    if (s && this.tagName !== s.toUpperCase()) return false;
    return true;
  }
  querySelectorAll(selector) {
    const out = [];
    const parts = selector.split(',').map(x => x.trim()).filter(Boolean);
    const walk = (node, ancestors) => {
      for (const ch of node.children) {
        const nextAnc = ancestors.concat([node]);
        for (const p of parts) {
          const tokens = p.split(/\s+/).filter(Boolean);
          if (ch.matchesSimple(tokens[tokens.length - 1])) {
            let ok = true;
            let searchIdx = nextAnc.length - 1;
            for (let ti = tokens.length - 2; ti >= 0; ti--) {
              let found = false;
              while (searchIdx >= 0) {
                if (nextAnc[searchIdx].matchesSimple(tokens[ti])) { found = true; searchIdx--; break; }
                searchIdx--;
              }
              if (!found) { ok = false; break; }
            }
            if (ok && !out.includes(ch)) out.push(ch);
          }
        }
        walk(ch, nextAnc);
      }
    };
    walk(this, []);
    return out;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

// Build isolated slice of LandingBuilder's V7.6 functions to run directly
const lbCloudStart = lbScript.indexOf('/* ═══════════════ V6.0/V7.6 조종석 클라우드 동기화');
const lbCloudEnd = lbScript.indexOf('/* ═══════════════ 프리셋 / JSON / 접수함 ═══════════════ */');
const lbSyncStart = lbScript.indexOf('function syncLandingFromDom()');
const lbSyncEnd = lbScript.indexOf('/* ═══════════════ 상태 → CampaignMaster.json V2.0 ═══════════════ */');
const lbLoadStart = lbScript.indexOf('async function loadIntake(id)');
const lbLoadEnd = lbScript.indexOf('async function compressFile(file)');

assert(lbCloudStart > 0 && lbCloudEnd > lbCloudStart && lbSyncStart > 0 && lbLoadStart > 0,
  'Located LandingBuilder V7.6 Cloud Sync, Diff, syncLandingFromDom, and loadIntake source blocks');

// Build mock DOM for LandingBuilder runtime test
const rootDoc = new MockEl('BODY');
const makeIn = (parent, tag, id, cls, attrs, text) => {
  const e = new MockEl(tag, id);
  if (cls) e.className = cls;
  if (attrs) Object.keys(attrs).forEach(k => e.setAttribute(k, attrs[k]));
  if (text !== undefined) e.textContent = text;
  parent.appendChild(e);
  return e;
};
const proxyInp = makeIn(rootDoc, 'INPUT', 'proxy-url');
proxyInp.value = 'https://mock.proxy/exec';
makeIn(rootDoc, 'BUTTON', 'btn-cloud-save-final');
makeIn(rootDoc, 'SPAN', 'cloud-save-btn-label');
makeIn(rootDoc, 'SPAN', 'cloud-dirty-dot');
const linkBtn = makeIn(rootDoc, 'BUTTON', 'btn-copy-partner-edit-link');
const diffBanner = makeIn(rootDoc, 'DIV', 'partner-diff-banner');
const fTitleField = makeIn(rootDoc, 'DIV', '', 'field');
const fTitleRow = makeIn(fTitleField, 'DIV', '', 'copy-row');
const fTitleEl = makeIn(fTitleRow, 'DIV', 'f-title', 'box ed', {}, '수학 내신 1:1 무료 진단');
const thumbWrap = makeIn(rootDoc, 'DIV', 'thumb-frame-wrap');
const tHeadEl = makeIn(thumbWrap, 'DIV', 't-head', 't-head ed', {}, '첫줄 둘째줄');
const lcEl = makeIn(rootDoc, 'DIV', 'lc');
const b1El = makeIn(lcEl, 'SECTION', '', 'lb hero', { 'data-block-step': '1' });
makeIn(b1El, 'DIV', '', 'lb-title ed', { 'data-f': 'title' }, '첫줄 둘째줄');
const b4El = makeIn(lcEl, 'SECTION', '', 'lb trust', { 'data-block-step': '4' });
makeIn(b4El, 'DIV', '', 'lb-title ed', { 'data-f': 'title' }, '강사 소개');
const b4Card = makeIn(b4El, 'DIV', '', 'trust-profile-card');
makeIn(b4Card, 'DIV', '', 'trust-profile-name ed', { 'data-f': 'profile_name' }, '장희지 원장');
const b4BadgesWrap = makeIn(b4Card, 'DIV', '', 'trust-profile-badges');
const badge0 = makeIn(b4BadgesWrap, 'SPAN', '', 'trust-profile-badge ed', { contenteditable: 'true', 'data-single': '', 'data-f': 'profile_badges', 'data-badge-idx': '0' }, '서울대 수학과 수석');
const badge1 = makeIn(b4BadgesWrap, 'SPAN', '', 'trust-profile-badge ed', { contenteditable: 'true', 'data-single': '', 'data-f': 'profile_badges', 'data-badge-idx': '1' }, '12년 경력');

const copiedTexts = [];
const fetchCalls = [];
let mockState = {
  meta: { file_id: 'master_old_000', brand_name: '바른수학', cloud_saved_at: '' },
  partner: { channel_name: '바른수학', owner_name: '장희지', current_plan: 'PRO', pro_upgrade_requested: true },
  brand: { logo: null, logo_auto_clean: true },
  t1: { title: '수학 내신 1:1 무료 진단', desc: '기존 설명문구입니다', apply: '무료 신청하기', badge: '중고등 수학', headline: '첫줄 둘째줄', subtext: '기존 부제', visual_image: 'data:image/png;base64,OLDTHUMB' },
  t2: {
    blocks: [
      { step: 1, type: 'hero', tag: '중고등 수학', title: '첫줄 둘째줄', subtitle: '기존 부제', visual_image: 'data:image/png;base64,OLD1' },
      { step: 2, type: 'empathy', title: '고민 제목', items: ['오답이 매번 반복돼요', '개념이 흔들려요'], lead: '기존 리드', bottom_quote: '기존 하단' },
      { step: 3, type: 'solution', title: '해결 제목', points: ['1:1 오답 클리닉', '주간 테스트'], visual_image: 'data:image/png;base64,OLD3' },
      { step: 4, type: 'authority', title: '강사 소개', layout: 'profile_card', profile: { name: '장희지 원장', role: '대표 강사', badges: ['서울대 수학과 수석', '12년 경력'], bio: '학생 눈높이 맞춤 지도', quote: '포기하지 않으면 오릅니다' }, visual_image: 'data:image/jpeg;base64,NEWPHOTO4' },
      { step: 5, type: 'cta', notice: '선착순 마감 안내', arrow_text: '아래 버튼으로 신청하세요' }
    ]
  },
  partner_revision: {
    revisedAt: '2026-12-24 10:20',
    revisedByName: '장희지',
    revisedByRole: '마스터',
    partnerRevisionMemo: '4단 배지 강조 부탁드려요',
    // Intentionally include storage-schema paths to prove Fix 5 unified mapping!
    changedPaths: [
      'tab1_basic_settings.title_30chars',
      'tab1_basic_settings.thumbnail_500x280.headline',
      'tab2_landing_content.blocks_1000px[0].title',
      'tab2_landing_content.blocks_1000px[3].profile.badges[0]'
    ],
    beforeMap: {
      'tab1_basic_settings.title_30chars': '수학 내신 무료 진단',
      'tab1_basic_settings.thumbnail_500x280.headline': '첫줄\n둘째줄',
      'tab2_landing_content.blocks_1000px[0].title': '첫줄\n둘째줄',
      'landing.block4.profile_badges[0]': '서울대 수학과'
    },
    acknowledged: false
  }
};

const lbSandbox = {
  console, Date, Math, JSON, Object, Array, RegExp, String, Number, Boolean, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, setTimeout, clearTimeout,
  window: { GomawarPartnerEdit: PE },
  location: { href: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/LandingBuilder.html', protocol: 'https:', hostname: 'anoanong-bot.github.io' },
  document: {
    createElement: tag => new MockEl(tag),
    querySelector: s => rootDoc.querySelector(s),
    querySelectorAll: s => rootDoc.querySelectorAll(s)
  },
  $: (s, root) => (root || rootDoc).querySelector(s),
  $$: (s, root) => (root || rootDoc).querySelectorAll(s),
  esc: s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  readText: el => el ? String(el.textContent || '') : '',
  toast: () => {},
  copyText: txt => copiedTexts.push(txt),
  confirm: () => true,
  S: mockState,
  ACTIVE_QA_META: null,
  PAID_INTAKE_LIST: [
    {
      id: 'row_latest_file_999',
      fileId: 'row_latest_file_999',
      tier: 'Pro',
      ownerName: '장희지',
      channelName: '바른수학',
      // Deliberately stale master URL in sheet row metadata to prove Fix 1 blocks it!
      partnerEditUrl: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html?edit=master_old_000',
      cloudSavedAt: ''
    }
  ],
  normalizePaidTier: t => t || 'Pro',
  stateFromData: d => {
    const s = JSON.parse(JSON.stringify(mockState));
    s.meta.file_id = String((d && d.meta && d.meta.file_id) || '').trim();
    s.partner_revision = d && d._partner_revision ? JSON.parse(JSON.stringify(d._partner_revision)) : s.partner_revision;
    return s;
  },
  syncFromDom: () => { lbSandbox.syncLandingFromDom(); },
  toCampaignMaster: () => ({
    meta: { file_id: lbSandbox.getCurFileId() || lbSandbox.S.meta.file_id || '' },
    tab1_basic_settings: {
      title_30chars: lbSandbox.S.t1.title,
      description: lbSandbox.S.t1.desc,
      apply_btn_text: lbSandbox.S.t1.apply,
      thumbnail_500x280: { badge: lbSandbox.S.t1.badge, headline: lbSandbox.S.t1.headline, subtext: lbSandbox.S.t1.subtext, visual_image: lbSandbox.S.t1.visual_image }
    },
    tab2_landing_content: { blocks_1000px: JSON.parse(JSON.stringify(lbSandbox.S.t2.blocks)) },
    _partner_revision: JSON.parse(JSON.stringify(lbSandbox.S.partner_revision))
  }),
  renderAll: () => { lbSandbox.renderPartnerDiffBanner(); lbSandbox.applyPartnerDiffHighlights(); },
  renderExternalPlatformGuard: () => {},
  renderQuickModeBanner: () => {},
  renderPaidIntakeList: () => {},
  applyNormalizedPartnerLogo: () => {},
  fetch: async (url, opts) => {
    fetchCalls.push({ url, opts });
    if (url.includes('action=load')) {
      return {
        json: async () => ({
          meta: { file_id: 'master_old_000', brand_name: '바른수학' },
          partner_info: { tier: 'Pro', owner_name: '장희지', channel_name: '바른수학' },
          _partner_revision: JSON.parse(JSON.stringify(mockState.partner_revision))
        })
      };
    }
    const body = JSON.parse(opts.body);
    return {
      json: async () => ({
        ok: true,
        fileId: body.fileId === 'row_latest_file_999' ? 'cloud_saved_file_777' : (body.fileId || 'cloud_saved_file_777'),
        cloudSavedAt: '2026-12-24 10:35',
        cloudSavedTimeShort: '10:35',
        partnerEditUrl: 'https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html?edit=cloud_saved_file_777'
      })
    };
  }
};
const runnerCode =
  lbScript.slice(lbCloudStart, lbCloudEnd) + '\n' +
  lbScript.slice(lbSyncStart, lbSyncEnd) + '\n' +
  lbScript.slice(lbLoadStart, lbLoadEnd) + '\n' +
  'function getCurFileId() { return CURRENT_CLOUD_FILE_ID; }\n';
vm.runInNewContext(runnerCode, lbSandbox);

(async () => {
  // Test Fix 1A: loadIntake forces CURRENT_CLOUD_FILE_ID and S.meta.file_id to row's latest fileId (overriding stale JSON meta.file_id & stale partnerEditUrl)
  await lbSandbox.loadIntake('row_latest_file_999');
  assert(lbSandbox.getCurFileId() === 'row_latest_file_999' && lbSandbox.window.CURRENT_CLOUD_FILE_ID === 'row_latest_file_999' && lbSandbox.S.meta.file_id === 'row_latest_file_999',
    'Fix 1A: loadIntake immediately syncs CURRENT_CLOUD_FILE_ID and S.meta.file_id to row fileId (overriding stale master_old_000)');
  const copiedAfterLoad = lbSandbox.copyCockpitPartnerEditLink(linkBtn);
  assert(copiedAfterLoad.endsWith('?edit=row_latest_file_999') && !copiedAfterLoad.includes('master_old_000'),
    'Fix 1A: [파트너 전용 수정 링크 복사] copies latest row fileId (?edit=row_latest_file_999), never stale master_old_000');

  // Test Fix 2 & Fix 3 & Fix 5 after loadIntake: banner shows grouped diff + inline badges show 원문
  assert(diffBanner.hidden === false &&
    diffBanner.innerHTML.includes('✏️ 파트너 수정 내역 비교') &&
    diffBanner.innerHTML.includes('id="btn-dismiss-partner-diff"') &&
    diffBanner.innerHTML.includes('data-diff-group="substantive"') &&
    diffBanner.innerHTML.includes('data-diff-group="whitespace_only"') &&
    diffBanner.innerHTML.includes('수학 내신 무료 진단') &&
    diffBanner.innerHTML.includes('서울대 수학과 수석'),
    'Fix 2/3/5: Top diff banner displays unified storage-path before/after comparison grouped into [실제 문구·사진 변경] & [줄바꿈·띄어쓰기 정리]');

  const inlineBars = rootDoc.querySelectorAll('.partner-diff-inline-bar');
  const barTexts = inlineBars.map(b => b.children.map(c => c.textContent).join(' | '));
  assert(inlineBars.length === 4 &&
    barTexts.some(t => t.includes('✏️ 파트너 수정됨') && t.includes('수정 전 원문: 수학 내신 무료 진단')) &&
    barTexts.some(t => t.includes('✏️ 파트너 수정됨') && t.includes('수정 전 원문: 서울대 수학과')) &&
    barTexts.some(t => t.includes('↩️ 줄바꿈·띄어쓰기 정리') && t.includes('수정 전 원문: 첫줄\n둘째줄')),
    'Fix 2/3/5: Cockpit inline badges render [✏️ 파트너 수정됨] + [수정 전 원문] above admin title, thumb headline, block1 title, and 4단 badge');

  // Verify inline bar is placed BEFORE the field/copy-row (above modified item)
  assert(fTitleField.children[0].classList.contains('partner-diff-inline-bar') && fTitleField.children[1] === fTitleRow,
    'Fix 2: Inline diff bar is inserted directly ABOVE the modified cockpit field');

  // Test Fix 1B & Fix 2: Red [저장] updates CURRENT_CLOUD_FILE_ID/meta.file_id AND keeps diff banner + inline highlights open!
  const saveRes = await lbSandbox.saveCockpitFinalToCloud();
  assert(saveRes && saveRes.ok === true && lbSandbox.getCurFileId() === 'cloud_saved_file_777' && lbSandbox.S.meta.file_id === 'cloud_saved_file_777',
    'Fix 1B: Red [저장] immediately updates CURRENT_CLOUD_FILE_ID and S.meta.file_id to latest saved fileId (cloud_saved_file_777)');
  const copiedAfterSave = lbSandbox.copyCockpitPartnerEditLink(linkBtn);
  assert(copiedAfterSave.endsWith('?edit=cloud_saved_file_777'),
    'Fix 1B: [파트너 전용 수정 링크 복사] immediately reflects newly saved fileId (?edit=cloud_saved_file_777)');
  assert(diffBanner.hidden === false && lbSandbox.S.partner_revision.acknowledged === false &&
    diffBanner.innerHTML.includes('저장됨 (10:35)') && rootDoc.querySelectorAll('.partner-diff-inline-bar').length === 4,
    'Fix 2: After red [저장], top [파트너 수정 내역 비교] box AND inline 원문 badges stay OPEN (not auto-closed)');

  // Test Fix 2: Explicit [✅ 검수 완료 · 알림 닫기] dismisses banner & inline highlights
  lbSandbox.S.partner_revision.acknowledged = true;
  if (lbSandbox.ACTIVE_QA_META && lbSandbox.ACTIVE_QA_META.lastPartnerDiff) lbSandbox.ACTIVE_QA_META.lastPartnerDiff.acknowledged = true;
  lbSandbox.renderPartnerDiffBanner();
  lbSandbox.applyPartnerDiffHighlights();
  assert(diffBanner.hidden === true && rootDoc.querySelectorAll('.partner-diff-inline-bar').length === 0,
    'Fix 2: Clicking [✅ 검수 완료 · 알림 닫기] closes top comparison box and clears inline highlights');

  // Test Fix 4: Direct canvas edit on 4단 blue pill badge -> immediately updates state & toCampaignMaster() JSON
  badge0.textContent = '서울대 수학과 최우등 졸업';
  badge1.textContent = '15년 대치동 경력';
  lbSandbox.syncLandingFromDom();
  const masterAfterBadgeEdit = lbSandbox.toCampaignMaster();
  assert(
    lbSandbox.S.t2.blocks[3].profile.badges[0] === '서울대 수학과 최우등 졸업' &&
    lbSandbox.S.t2.blocks[3].profile.badges[1] === '15년 대치동 경력' &&
    masterAfterBadgeEdit.tab2_landing_content.blocks_1000px[3].profile.badges[0] === '서울대 수학과 최우등 졸업' &&
    masterAfterBadgeEdit.tab2_landing_content.blocks_1000px[3].profile.badges[1] === '15년 대치동 경력',
    'Fix 4: Direct edit on 4단 profile badge pills syncs immediately to state and CampaignMaster JSON'
  );

  console.log('\n=== V7.6 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail ? 1 : 0);
})().catch(err => {
  console.error('V7.6 TEST CRASH:', err);
  process.exit(1);
});
