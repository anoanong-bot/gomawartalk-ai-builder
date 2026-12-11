'use strict';
/**
 * V6.7 Automated Verification Suite:
 *  [1] 0ms Welcome Concierge (#stage-welcome) on normal login & cached auto-login restore (zero step-bar/launcher flash)
 *  [2] 3 choice cards: New Campaign -> interview("brain"), Manage Hub -> #stage-hub (with ← 처음으로), Conditional Resume Draft -> #stage-self-edit
 *  [3] ?edit=<campaignId> direct entry skips welcome concierge and lands straight on #stage-self-edit
 *  [4] 14-day Auth Cache TTL expiration -> auto-purge & relogin notice; legacy cache without timestamp -> safe migration
 *  [5] Background list_partner_campaigns syncs latest tier/quota/channel into ST & localStorage cache; explicit auth invalid -> safe logout
 *  [6] One-tap account switch (다른 계정으로 전환) on #stage-welcome & #stage-hub clears cache/memory, logs out Kakao.Auth, returns to #auth-gate with prompt=login
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const INTERVIEW_PATH = path.join(ROOT, 'InterviewBot.html');
const BUILDER_PATH = path.join(ROOT, 'LandingBuilder.html');

let passCount = 0;
let failCount = 0;
const logs = [];

function assert(cond, msg) {
  if (cond) {
    passCount++;
    logs.push('  [PASS] ' + msg);
  } else {
    failCount++;
    logs.push('  [FAIL] ' + msg);
  }
}

function makeFakeElement(id) {
  const classes = new Set();
  const listeners = {};
  const el = {
    id: id || '',
    tagName: 'DIV',
    hidden: false,
    disabled: false,
    value: '',
    textContent: '',
    innerHTML: '',
    scrollTop: 0,
    offsetHeight: 40,
    style: {
      setProperty(k, v) { this[k] = v; },
      removeProperty(k) { delete this[k]; }
    },
    dataset: {},
    attributes: {},
    classList: {
      add(...cs) { cs.forEach(c => classes.add(c)); },
      remove(...cs) { cs.forEach(c => classes.delete(c)); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        return !!force;
      },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { this.attributes[k] = String(v); },
    getAttribute(k) { return this.attributes[k] || null; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    removeEventListener() {},
    click() {
      if (typeof this.onclick === 'function') this.onclick({ target: this, preventDefault() {}, stopPropagation() {} });
      (listeners.click || []).forEach(fn => fn({ target: this, preventDefault() {}, stopPropagation() {} }));
    },
    focus() {},
    scrollIntoView() {},
    getBoundingClientRect() { return { top: 0, bottom: 40, left: 0, right: 375, width: 375, height: 40 }; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    appendChild(child) { return child; },
    closest() { return null; }
  };
  return el;
}

function createStorageMock() {
  const store = new Map();
  return {
    _store: store,
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); }
  };
}

function loadInterviewBotSandbox(opts) {
  const o = opts || {};
  const html = fs.readFileSync(INTERVIEW_PATH, 'utf8');
  const scriptMatches = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
  const mainScript = scriptMatches.length ? scriptMatches[scriptMatches.length - 1].replace(/^<script>|<\/script>$/g, '') : '';
  if (!mainScript) throw new Error('Main InterviewBot script not found');

  const elMap = {};
  const getEl = (id) => {
    const key = String(id || '').replace(/^#/, '');
    if (!elMap[key]) elMap[key] = makeFakeElement(key);
    return elMap[key];
  };

  [
    'mobile-shell', 'kgm-chat-header', 'hdr-process-nav', 'hdr-bottom-gauge', 'stage-progress-fill',
    'stage-progress-label', 'stage-progress-sub', 'stage-progress-top', 'q-course-bar', 'hdr-mode-badge',
    'btn-top-campaign-hub', 'btn-top-ai-cfg', 'partner-badge', 'quota-badge', 'quota-bar-row', 'quota-sub-hint',
    'auth-gate', 'auth-status-box', 'btn-kakao-login', 'consult-app', 'kgm-workspace', 'stage-viewport',
    'chat-stream', 'bottom-action-sheet', 'flt-launcher', 'flt-sheet-backdrop', 'kakao-auth-overlay',
    'kakao-auth-title', 'kakao-auth-sub', 'quota-blocked-gate', 'circuit-closed-gate', 'daily-free-exhausted-gate',
    'phone-required-gate', 'phase-bridge-overlay', 'phase-bridge-logo',
    'stage-welcome', 'wc-greeting-text', 'wc-status-sub', 'wc-hub-sub',
    'btn-wc-new-campaign', 'btn-wc-manage-hub', 'btn-wc-resume-draft', 'wc-resume-sub',
    'wc-account-footer', 'wc-account-label', 'btn-wc-switch-account',
    'stage-hub', 'btn-hub-back-welcome', 'hub-team-pill', 'btn-hub-new-campaign', 'hub-card-list',
    'hub-past-wrap', 'btn-hub-toggle-past', 'hub-past-list',
    'hub-account-footer', 'hub-account-label', 'btn-hub-switch-account',
    'stage-self-edit', 'pe-editor-body', 'pe-forbidden-wrap', 'pe-mirror-wrap', 'pe-mirror-loading',
    'pe-tab-select', 'btn-pe-mode-preview', 'btn-pe-mode-edit', 'btn-pe-smart-cta',
    'stage-intro', 'stage-mode', 'stage-brain', 'stage-quick',
    'stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5'
  ].forEach(getEl);

  const localStorage = o.localStorage || createStorageMock();
  const sessionStorage = o.sessionStorage || createStorageMock();

  let kakaoLogoutCalled = 0;
  let kakaoTokenValue = 'KAKAO_ACCESS_TOK_V67';
  const kakaoMock = {
    Auth: {
      getAccessToken() { return kakaoTokenValue; },
      setAccessToken(v) { kakaoTokenValue = v; },
      logout(cb) {
        kakaoLogoutCalled++;
        kakaoTokenValue = null;
        if (typeof cb === 'function') cb();
      }
    }
  };

  const Toss = {
    getProxyUrl: () => 'https://script.google.com/macros/s/MOCK_V67/exec',
    verifyUserAndQuota: async () => ({
      ok: true, verified: true, userToken: 'TOK_V67',
      user: { kakao_user_id: 'K67_1', name: '김원장', kakaoNickname: '김원장닉', channelName: '청라미소치과', role: '마스터', phone: '01012345678' },
      quota: { tier: 'Starter', limit: 2, used: 1, remaining: 1, allowed: true }
    }),
    listPartnerCampaigns: async () => ({
      ok: true, total: 0, filteredTotal: 0, hasMore: false, availableMonths: [], campaigns: []
    }),
    loadPartnerCampaign: async (url, body) => ({
      ok: true,
      fileId: body.fileId || 'FILE_EDIT_67',
      campaign: {
        fileId: body.fileId || 'FILE_EDIT_67',
        title: '겨울 임플란트 정밀 상담',
        channelName: '청라미소치과',
        settingStatus: '시안검토중',
        settingConfirmed: false,
        landing_page: { headline: '겨울 임플란트', blocks: [] },
        form_questions: [],
        alimtalk_first: { template: '안녕하세요 #{고객명}님' }
      },
      quota: { tier: 'Starter', limit: 2, used: 1, remaining: 1, allowed: true }
    })
  };
  if (typeof o.onConfigureToss === 'function') o.onConfigureToss(Toss);

  const locationObj = {
    protocol: 'https:',
    origin: 'https://partner.gomawartalk.kr',
    pathname: '/InterviewBot.html',
    search: o.search || '',
    href: 'https://partner.gomawartalk.kr/InterviewBot.html' + (o.search || '')
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    JSON,
    Promise,
    URLSearchParams,
    encodeURIComponent,
    decodeURIComponent,
    AbortController: typeof AbortController !== 'undefined' ? AbortController : function () { this.signal = {}; this.abort = () => {}; },
    localStorage,
    sessionStorage,
    location: locationObj,
    history: {
      replaceState(_s, _t, url) {
        if (typeof url === 'string') {
          const qIdx = url.indexOf('?');
          locationObj.search = qIdx >= 0 ? url.slice(qIdx) : '';
        }
      },
      pushState() {}
    },
    navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
    Kakao: kakaoMock,
    TossBackendClient: Toss,
    ConsultEngine: {
      TOTAL_Q: 5,
      Q_META: [
        { courseLabel: '① 신청페이지' }, { courseLabel: '② 신청질문' },
        { courseLabel: '③ 첫 알림톡' }, { courseLabel: '④ 며칠뒤 알림톡' }, { courseLabel: '⑤ 날짜지정' }
      ],
      assembleCampaign: () => ({})
    },
    RagInterviewEngine: {
      Toss: Toss,
      getConfig: () => ({ proxyUrl: 'https://script.google.com/macros/s/MOCK_V67/exec', model: 'gemini-3.8-flash' }),
      saveConfig: () => {}
    },
    document: {
      documentElement: makeFakeElement('html'),
      body: makeFakeElement('body'),
      getElementById: (id) => getEl(id),
      querySelector: (sel) => {
        if (typeof sel === 'string' && sel.startsWith('#') && !sel.includes(' ')) {
          return getEl(sel.slice(1));
        }
        return null;
      },
      querySelectorAll: () => [],
      createElement: (tag) => { const e = makeFakeElement(''); e.tagName = String(tag).toUpperCase(); return e; },
      addEventListener: () => {}
    },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.window.innerWidth = 390;
  sandbox.window.innerHeight = 844;
  sandbox.window.addEventListener = () => {};
  sandbox.window.scrollTo = () => {};

  vm.createContext(sandbox);
  const engineFiles = [
    path.join(ROOT, 'data', 'GomawartalkManual.js'),
    path.join(ROOT, 'data', 'IndustryPresets.js'),
    path.join(ROOT, 'data', 'AlimtalkTemplates.js'),
    path.join(ROOT, 'engines', 'RagInterviewEngine.js'),
    path.join(ROOT, 'engines', 'PartnerSelfEditHelper.js')
  ];
  for (const ef of engineFiles) {
    if (fs.existsSync(ef)) {
      vm.runInContext(fs.readFileSync(ef, 'utf8'), sandbox, { filename: path.basename(ef) });
    }
  }
  if (sandbox.RagInterviewEngine && sandbox.RagInterviewEngine.Toss) {
    Object.assign(sandbox.RagInterviewEngine.Toss, Toss);
  }
  vm.runInContext(mainScript, sandbox, { filename: 'InterviewBot.html' });

  return {
    sandbox,
    BOT: sandbox.BOT,
    ST: sandbox.BOT.state(),
    elMap,
    localStorage,
    sessionStorage,
    locationObj,
    getKakaoLogoutCalled: () => kakaoLogoutCalled,
    getKakaoTokenValue: () => kakaoTokenValue
  };
}

async function run() {
  logs.push('=== V6.7 Welcome Concierge & Auth Safeguards Test Suite ===');

  // -------------------------------------------------------------------------
  // [1] 0ms Welcome Concierge on Normal Login & Cached Auto-Login Restore
  // -------------------------------------------------------------------------
  logs.push('\n[1] 0ms Welcome Concierge on Normal Login & Cached Auto-Login Restore');
  let resolveBgList = null;
  const sb1 = loadInterviewBotSandbox({
    onConfigureToss: (Toss) => {
      Toss.listPartnerCampaigns = () => new Promise(resolve => {
        resolveBgList = () => resolve({
          ok: true,
          total: 2,
          filteredTotal: 2,
          campaigns: [
            { fileId: 'FILE_DRAFT_1', title: '봄맞이 스케일링 캠페인', channelName: '청라미소치과', settingStatus: '시안검토중', settingConfirmed: false },
            { fileId: 'FILE_DONE_1', title: '연말 감사 이벤트', channelName: '청라미소치과', settingStatus: '세팅완료', settingConfirmed: true }
          ],
          quota: { tier: 'Starter', limit: 2, used: 1, remaining: 1, allowed: true }
        });
      });
    }
  });

  const pUnlock = sb1.BOT.unlockPartnerApp(
    { ownerName: '김원장', businessName: '청라미소치과', kakao_user_id: 'K67_1', phone: '01012345678' },
    'TOK_V67',
    false,
    { tier: 'Starter', limit: 2, used: 1, remaining: 1, allowed: true }
  );

  // Immediately (0ms, before background list resolves):
  assert(sb1.ST.stage === 'welcome' && sb1.elMap['stage-welcome'].hidden === false,
    'Normal login renders #stage-welcome immediately (0ms) without waiting for list_partner_campaigns');
  assert(sb1.elMap['hdr-process-nav'].hidden === true && sb1.elMap['btn-top-campaign-hub'].hidden === true && sb1.elMap['flt-launcher'].hidden === true,
    '#stage-welcome hides top step bar, duplicate #btn-top-campaign-hub, and floating #flt-launcher');
  assert(sb1.elMap['wc-greeting-text'].textContent.includes('안녕하세요, 김원장님! 고마워톡 캠페인 매니저입니다.'),
    'Welcome greeting bubble renders partner name immediately without typing delay');
  assert(sb1.elMap['btn-wc-resume-draft'].hidden === true,
    'Conditional resume-draft card stays hidden until background campaign hydration completes');

  resolveBgList();
  await pUnlock;
  assert(sb1.elMap['wc-status-sub'].hidden === false && sb1.elMap['wc-status-sub'].textContent.includes('현재 검토 중인 시안이 1건 있어요.') && sb1.elMap['wc-status-sub'].textContent.includes('이번 달 잔여 이용횟수 1회'),
    'Background hydration updates sub-line with pending draft count (1건) and Starter remaining quota (1회)');
  assert(sb1.elMap['wc-hub-sub'].textContent.includes('진행 중 1건 · 시안 확인 및 수정'),
    'Background hydration updates Manage Hub card subtitle with active count');
  assert(sb1.elMap['btn-wc-resume-draft'].hidden === false && sb1.elMap['wc-resume-sub'].textContent.includes('봄맞이 스케일링 캠페인 이어서 검토하기'),
    'Background hydration reveals conditional resume-draft card for latest unconfirmed draft');

  // -------------------------------------------------------------------------
  // [2] 3 Choice Cards Navigation & Bidirectional Hub <-> Welcome Flow
  // -------------------------------------------------------------------------
  logs.push('\n[2] 3 Choice Cards & Bidirectional Hub <-> Welcome Navigation');
  sb1.elMap['btn-wc-manage-hub'].click();
  await new Promise(r => setTimeout(r, 10));
  assert(sb1.ST.stage === 'hub' && sb1.elMap['stage-hub'].hidden === false && sb1.elMap['stage-welcome'].hidden === true,
    'Clicking [내 캠페인 관리 · 수정하기] transitions to #stage-hub');

  sb1.elMap['btn-hub-back-welcome'].click();
  assert(sb1.ST.stage === 'welcome' && sb1.elMap['stage-welcome'].hidden === false,
    'Clicking [← 처음으로] inside #stage-hub returns cleanly to #stage-welcome');

  sb1.elMap['btn-wc-resume-draft'].click();
  await new Promise(r => setTimeout(r, 20));
  assert(sb1.ST.stage === 'self-edit',
    'Clicking [방금 작업하던 시안 바로 보기] opens #stage-self-edit directly');

  sb1.BOT.openWelcomeConciergeStage();
  sb1.elMap['btn-wc-new-campaign'].click();
  assert(sb1.ST.stage === 'brain',
    'Clicking [새 캠페인 만들기] enters interview step 1 ("brain") directly');

  // -------------------------------------------------------------------------
  // [3] ?edit=<campaignId> Direct Entry Skips Welcome Concierge
  // -------------------------------------------------------------------------
  logs.push('\n[3] ?edit=<campaignId> Direct Entry Preserved');
  const sbEdit = loadInterviewBotSandbox({ search: '?edit=FILE_DIRECT_99' });
  const editRoute = await sbEdit.BOT.unlockPartnerApp(
    { ownerName: '박원장', businessName: '해피치과', kakao_user_id: 'K67_EDIT', phone: '01099990000' },
    'TOK_EDIT',
    false,
    { tier: 'Pro', limit: 10, used: 1, remaining: 9, allowed: true }
  );
  assert(editRoute && editRoute.route === 'self-edit' && sbEdit.ST.stage === 'self-edit',
    '?edit=FILE_DIRECT_99 skips #stage-welcome and lands straight on #stage-self-edit');

  // -------------------------------------------------------------------------
  // [4] 14-Day Auth Cache TTL Expiration & Legacy Cache Migration
  // -------------------------------------------------------------------------
  logs.push('\n[4] 14-Day Auth Cache TTL Expiration & Legacy Cache Migration');
  const sharedLS = createStorageMock();
  const sharedSS = createStorageMock();
  const sbTtl = loadInterviewBotSandbox({ localStorage: sharedLS, sessionStorage: sharedSS });

  // 4-A: Legacy cache without savedAt/lastVerifiedAt -> safely migrates instead of logging out
  const legacyPayload = {
    verified: true,
    partnerInfo: { ownerName: '이원장', businessName: '미소치과', kakao_user_id: 'K67_LEG' },
    user: { kakao_user_id: 'K67_LEG', channelName: '미소치과' },
    token: 'TOK_LEGACY',
    quota: { tier: 'Starter', limit: 2, used: 0, remaining: 2, allowed: true }
  };
  sharedLS.setItem(sbTtl.BOT.PERSISTENT_AUTH_CACHE_KEY, JSON.stringify(legacyPayload));
  const nowBase = 1765500000000;
  const migrated = sbTtl.BOT.loadTabAuthSession(nowBase);
  assert(migrated && migrated.verified === true && migrated.savedAt === nowBase && migrated.lastVerifiedAt === nowBase,
    'Legacy cache without timestamp is NOT logged out and migrates safely with current timestamp');

  // 4-B: Cache within 14 days (13 days old) -> stays valid
  const within14 = sbTtl.BOT.loadTabAuthSession(nowBase + 13 * 24 * 60 * 60 * 1000);
  assert(within14 && within14.verified === true,
    'Auth cache within 14 days (13d) remains valid for auto-login');

  // 4-C: Cache older than 14 days (14d + 1s) -> auto-purged & relogin notice set
  const expired = sbTtl.BOT.loadTabAuthSession(nowBase + 14 * 24 * 60 * 60 * 1000 + 1000);
  assert(expired === null && sharedLS.getItem(sbTtl.BOT.PERSISTENT_AUTH_CACHE_KEY) === null && sharedSS.getItem(sbTtl.BOT.TAB_AUTH_SESSION_KEY) === null,
    'Auth cache older than 14 days is automatically purged from both localStorage and sessionStorage');
  assert(sbTtl.ST.lastAuthExpiredNotice === '로그인 유효기간(14일)이 만료되었습니다. 카카오로 다시 로그인해 주세요.',
    '14-day expiration sets calm relogin notice for #auth-gate');

  // -------------------------------------------------------------------------
  // [5] Background Tier/Quota Sync & Explicit Auth Invalidation
  // -------------------------------------------------------------------------
  logs.push('\n[5] Background Tier/Quota Sync & Explicit Auth Invalidation');
  const syncLS = createStorageMock();
  const syncSS = createStorageMock();
  const sbSync = loadInterviewBotSandbox({
    localStorage: syncLS,
    sessionStorage: syncSS,
    onConfigureToss: (Toss) => {
      Toss.listPartnerCampaigns = async () => ({
        ok: true,
        total: 1,
        filteredTotal: 1,
        campaigns: [{ fileId: 'F_SYNC_1', title: '신규 프로모션', channelName: '청라미소치과PRO', settingStatus: '시안검토중', settingConfirmed: false }],
        quota: { tier: 'Pro', limit: 10, used: 2, remaining: 8, allowed: true }
      });
    }
  });
  await sbSync.BOT.unlockPartnerApp(
    { ownerName: '김원장', businessName: '청라미소치과', kakao_user_id: 'K67_SYNC' },
    'TOK_SYNC',
    false,
    { tier: 'Starter', limit: 2, used: 1, remaining: 1, allowed: true }
  );
  const persistedAfterSync = JSON.parse(syncLS.getItem(sbSync.BOT.PERSISTENT_AUTH_CACHE_KEY) || '{}');
  assert(sbSync.ST.quota.tier === 'Pro' && sbSync.ST.quota.remaining === 8,
    'Background list_partner_campaigns updates in-memory ST.quota from Starter -> Pro (remaining 8)');
  assert(persistedAfterSync.quota && persistedAfterSync.quota.tier === 'Pro' && persistedAfterSync.quota.remaining === 8,
    'Background sync persists latest Pro tier & remaining quota into localStorage auth cache');

  // Explicit auth invalidation -> clears cache & returns to #auth-gate
  const sbRevoke = loadInterviewBotSandbox({
    onConfigureToss: (Toss) => {
      Toss.listPartnerCampaigns = async () => ({ ok: false, errorCode: 'AUTH_INVALID', message: '권한이 해제되었습니다.' });
    }
  });
  const revokeRes = await sbRevoke.BOT.unlockPartnerApp(
    { ownerName: '해제계정', businessName: '테스트', kakao_user_id: 'K67_REV' },
    'TOK_REV',
    false,
    { tier: 'Starter', limit: 2, used: 0, remaining: 2, allowed: true }
  );
  assert(revokeRes && revokeRes.authInvalid === true && sbRevoke.elMap['auth-gate'].hidden === false && sbRevoke.ST.verified === false,
    'Explicit AUTH_INVALID server response clears cache and returns safely to #auth-gate');

  // -------------------------------------------------------------------------
  // [6] One-Tap Account Switch Footer (#stage-welcome & #stage-hub) + prompt=login
  // -------------------------------------------------------------------------
  logs.push('\n[6] One-Tap Account Switch Footer & Kakao prompt=login');
  assert(sbSync.elMap['wc-account-label'].textContent === '김원장(청라미소치과) 계정으로 로그인됨',
    '#stage-welcome footer renders "{파트너명}({채널명}) 계정으로 로그인됨"');
  assert(sbSync.elMap['hub-account-label'].textContent === '김원장(청라미소치과) 계정으로 로그인됨',
    '#stage-hub footer renders "{파트너명}({채널명}) 계정으로 로그인됨"');

  const swRes = await sbSync.BOT.switchPartnerAccount();
  assert(swRes && swRes.switched === true && sbSync.getKakaoLogoutCalled() === 1 && sbSync.getKakaoTokenValue() === null,
    'switchPartnerAccount logs out Kakao.Auth safely and clears access token');
  assert(sbSync.ST.verified === false && sbSync.ST.hub.campaigns.length === 0 && sbSync.elMap['auth-gate'].hidden === false,
    'switchPartnerAccount resets ST.hub/auth state and returns to #auth-gate');
  assert(syncLS.getItem(sbSync.BOT.PERSISTENT_AUTH_CACHE_KEY) === null && syncSS.getItem(sbSync.BOT.TAB_AUTH_SESSION_KEY) === null,
    'switchPartnerAccount purges both localStorage and sessionStorage auth caches');
  assert(syncSS.getItem(sbSync.BOT.FORCE_KAKAO_RESELECT_KEY) === '1',
    'switchPartnerAccount sets FORCE_KAKAO_RESELECT_KEY so next Kakao login forces account re-selection (prompt=login)');

  // Verify LandingBuilder.html V6.7 version badge
  const builderHtml = fs.readFileSync(BUILDER_PATH, 'utf8');
  assert(builderHtml.includes('<small>V6.7</small>') && builderHtml.includes('V6.7 375px 실물 미리보기'),
    'LandingBuilder.html updates cockpit version badge and secondary hint to V6.7');

  logs.push(`\n=== V6.7 SUMMARY: ${passCount} PASS / ${failCount} FAIL ===`);
  console.log(logs.join('\n'));
  process.exit(failCount > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V6.7 TEST CRASH:', err);
  process.exit(1);
});
