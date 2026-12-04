const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = 'c:\\gomawartalk-ai-builder';
let pass = 0;
let fail = 0;
const logs = [];

function assert(cond, label) {
  if (cond) {
    pass++;
    logs.push('  [PASS] ' + label);
  } else {
    fail++;
    logs.push('  [FAIL] ' + label);
  }
}

function readUtf8(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function createGasSandbox(gsSrc) {
  const props = {};
  const cacheMap = {};
  const sheetRows = {
    파트너캠페인관제탑: [
      ['title'], ['info'], ['note'],
      ['접수일시', 'kakao_user_id', '실명', '전화번호', '업종', '등급', '누적사용횟수', '당월사용횟수', '최근사용월(YYYY-MM)', '제안서고유URL', '세팅확정상태', '고객1회수정메모', '드라이브JSON링크', '파일ID', '진행상태·회로차단로그', '연동플랫폼', '잔여크레딧', '외부매핑상태'],
      ['2026-12-03 09:00:00', 'FREE_UID_1', '무료고객', '01011112222', '카페', '가망고객', 0, 0, '2026-12', '', '미확인', '', '', '', '', 'NATIVE', '-', '-'],
      ['2026-12-03 09:00:00', 'PAID_UID_1', '유료파트너', '01033334444', '학원', 'Pro', 0, 0, '2026-12', '', '미확인', '', '', '', '', 'NATIVE', '-', '-'],
      ['2026-12-03 09:00:00', 'STARTER_UID_1', '스타터파트너', '01055556666', '치과', 'Starter', 0, 0, '2026-12', '', '미확인', '', '', '', '', 'NATIVE', '-', '-']
    ]
  };
  const fetchCalls = [];

  function makeSheet(name) {
    if (!sheetRows[name]) sheetRows[name] = [];
    const s = {
      getName: () => name,
      getLastRow: () => sheetRows[name].length,
      getMaxColumns: () => 20,
      getMaxRows: () => 1000,
      insertColumnsAfter: () => {},
      insertRowsAfter: () => {},
      setFrozenRows: () => {},
      setColumnWidth: () => {},
      deleteRow: (r) => { sheetRows[name].splice(r - 1, 1); },
      getDataRange: () => ({ getValues: () => sheetRows[name].map(r => r.slice()) }),
      getRange: (r, c, nr, nc) => {
        const rows = nr || 1;
        const cols = nc || 1;
        const rangeObj = {
          getValue: () => (sheetRows[name][r - 1] && sheetRows[name][r - 1][c - 1] !== undefined) ? sheetRows[name][r - 1][c - 1] : '',
          getValues: () => {
            const out = [];
            for (let i = 0; i < rows; i++) {
              const row = sheetRows[name][r - 1 + i] || [];
              const slice = [];
              for (let j = 0; j < cols; j++) slice.push(row[c - 1 + j] !== undefined ? row[c - 1 + j] : '');
              out.push(slice);
            }
            return out;
          },
          setValue: (v) => {
            while (sheetRows[name].length < r) sheetRows[name].push([]);
            sheetRows[name][r - 1][c - 1] = v;
            return rangeObj;
          },
          setValues: (vals) => {
            for (let i = 0; i < vals.length; i++) {
              while (sheetRows[name].length < r + i) sheetRows[name].push([]);
              for (let j = 0; j < vals[i].length; j++) {
                sheetRows[name][r - 1 + i][c - 1 + j] = vals[i][j];
              }
            }
            return rangeObj;
          },
          setBackground: () => rangeObj,
          setFontColor: () => rangeObj,
          setFontWeight: () => rangeObj,
          setFontSize: () => rangeObj,
          setHorizontalAlignment: () => rangeObj,
          setVerticalAlignment: () => rangeObj,
          setNumberFormat: () => rangeObj,
          setDataValidation: () => rangeObj,
          setWrap: () => rangeObj
        };
        return rangeObj;
      }
    };
    return s;
  }

  const fakeSs = {
    getUrl: () => 'https://docs.google.com/spreadsheets/d/mock',
    getSheetByName: (n) => sheetRows[n] ? makeSheet(n) : null,
    insertSheet: (n) => { sheetRows[n] = []; return makeSheet(n); }
  };

  props.GEMINI_API_KEY = 'MOCK_TEST_KEY_ONLY';
  props.USER_TOKEN_SECRET = 'MOCK_SECRET';

  const box = {
    console,
    Date, Math, JSON, Number, String, Boolean, Array, Object, RegExp, Error, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    Logger: { log: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in props ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (k in cacheMap ? cacheMap[k] : null),
        put: (k, v) => { cacheMap[k] = String(v); }
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    SpreadsheetApp: {
      openById: () => fakeSs,
      getActiveSpreadsheet: () => fakeSs,
      newDataValidation: () => {
        const b = { requireValueInList: () => b, setAllowInvalid: () => b, setHelpText: () => b, build: () => ({}) };
        return b;
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({ text: txt, setMimeType: () => ({ text: txt, getContent: () => txt }) })
    },
    Utilities: {
      formatDate: (d, tz, fmt) => {
        const dt = d instanceof Date ? d : new Date();
        const p2 = n => String(n).padStart(2, '0');
        const y = dt.getFullYear(), mo = p2(dt.getMonth() + 1), da = p2(dt.getDate()), h = p2(dt.getHours()), mi = p2(dt.getMinutes()), s = p2(dt.getSeconds());
        if (fmt === 'yyyy-MM') return y + '-' + mo;
        if (fmt === 'yyyy-MM-dd') return y + '-' + mo + '-' + da;
        if (fmt === 'yyyy-MM-dd HH:mm') return y + '-' + mo + '-' + da + ' ' + h + ':' + mi;
        return y + '-' + mo + '-' + da + ' ' + h + ':' + mi + ':' + s;
      },
      base64EncodeWebSafe: (x) => Buffer.from(Array.isArray(x) ? Buffer.from(x) : String(x), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64DecodeWebSafe: (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64'),
      newBlob: (buf) => ({ getDataAsString: () => Buffer.from(buf).toString('utf8') }),
      computeHmacSha256Signature: (msg, sec) => Array.from(Buffer.from(String(msg) + ':' + String(sec)))
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        fetchCalls.push({ url, opts });
        if (String(url).indexOf(':predict') !== -1) {
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify({ predictions: [{ bytesBase64Encoded: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }] })
          };
        }
        return {
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"ok":true,"summary":"테스트 응답"}' }] } }],
            usageMetadata: {
              promptTokenCount: 1000,
              candidatesTokenCount: 500,
              thoughtsTokenCount: 100,
              totalTokenCount: 1600
            }
          })
        };
      }
    }
  };

  vm.createContext(box);
  vm.runInContext(gsSrc, box);
  return { box, props, sheetRows, fetchCalls };
}

async function run() {
  logs.push('=== V4.5 Token Savings, Turn Caps, 2-Track Billing & Circuit Breaker Verification ===');

  const botHtml = readUtf8('InterviewBot.html');
  const lbHtml = readUtf8('LandingBuilder.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const manualSrc = readUtf8('data/GomawartalkManual.js');
  const gsSrc = readUtf8('Backend_Proxy.gs');

  // [1] Static Integrity, Cache Bust ?v=4.6.1 (InterviewBot) / ?v=4.6.0 (Locked LandingBuilder), Thinking Cap & Zero Forbidden Terms
  logs.push('\n[1] V4.5/V4.6.1 Static Integrity, Cache Bust ?v=4.6.1 & Zero Live-API Leaks');
  assert(botHtml.includes('engines/RagInterviewEngine.js?v=4.6.3'), 'InterviewBot.html loads RagInterviewEngine.js?v=4.6.3');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=4.8.1'), 'LandingBuilder.html loads RagInterviewEngine.js?v=4.8.1');
  assert(gsSrc.indexOf('`') === -1, 'Backend_Proxy.gs maintains 0 backticks');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(botHtml + lbHtml + engSrc + gsSrc), '0 legacy text gemini-1.5/2.0/2.5 references');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(botHtml + lbHtml + engSrc + manualSrc + gsSrc), '0 banned newsletter words');
  // V4.6 인트로 확정 문구("바쁜 사장님 대신 고객 챙기는 일을 도와드리는") 1곳 외 레거시 호칭 0건
  const botWithoutV46Intro = botHtml.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', '');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(botWithoutV46Intro + lbHtml + engSrc + manualSrc), '0 honoree forbidden terms in client HTML/JS (excluding V4.6 finalized intro copy)');

  // Verify V8 syntax of all modified JS/GS files
  new vm.Script(gsSrc, { filename: 'Backend_Proxy.gs' });
  new vm.Script(engSrc, { filename: 'RagInterviewEngine.js' });
  const stripHtmlComments = (h) => String(h || '').replace(/<!--[\s\S]*?-->/g, '');
  const lbInline = stripHtmlComments(lbHtml).match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/i);
  assert(!!lbInline, 'LandingBuilder.html inline script found');
  new vm.Script(lbInline[1], { filename: 'LandingBuilder.html' });
  const botInline = stripHtmlComments(botHtml).match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/i);
  assert(!!botInline, 'InterviewBot.html inline script found');
  new vm.Script(botInline[1], { filename: 'InterviewBot.html' });
  assert(true, 'Backend_Proxy.gs, RagInterviewEngine.js, InterviewBot.html & LandingBuilder.html all compile in V8');

  // Verify Phase B -> Stage 5 Summary & Submit use 0 Gemini API calls (100% local)
  const enterS5Src = botHtml.match(/async function enterStage5Summary\(revisionText\) \{[\s\S]*?\r?\n\}/)[0];
  assert(enterS5Src.includes('Consult.localSummary(') && !enterS5Src.includes('Consult.summarize('), 'V4.5 1+1 Architecture: enterStage5Summary uses 100% local 0-won summary (0 Gemini API calls)');
  const genSubSrc = botHtml.match(/async function generateAndSubmitCampaign\(\) \{[\s\S]*?\r?\n\}/)[0];
  assert(genSubSrc.includes('Consult.assembleCampaign(null, ctx)') && !genSubSrc.includes('Consult.generateCampaign('), 'V4.5 1+1 Architecture: generateAndSubmitCampaign assembles 100% locally (0 Gemini API calls)');
  const batchBindSrc = botHtml.match(/async function ensureStage3ExamplesBound\(opts\) \{[\s\S]*?\r?\n\}/)[0];
  assert(batchBindSrc.includes('ST.examplesPrefetchKey === batchKey') && batchBindSrc.includes('ST.examplesPrefetchPromise'), 'V4.5 1+1 Architecture: ensureStage3ExamplesBound caches per direction key (0 duplicate batch calls)');

  // [2] Engine Token Thinking Cap & Local/Headless Live-API Guard
  logs.push('\n[2] Engine Thinking Budget Cap & Local/Headless Test Live-API Guard');
  let liveFetchCount = 0;
  const engBox = {
    window: null,
    location: { protocol: 'file:', hostname: '' },
    __GMT_FAST_CHAT: true,
    __GMT_MOCK_AI: true,
    fetch: async () => { liveFetchCount++; throw new Error('SHOULD_NOT_FETCH'); },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  };
  engBox.window = engBox;
  vm.createContext(engBox);
  vm.runInContext(manualSrc, engBox);
  vm.runInContext(engSrc, engBox);
  const Eng = engBox.RagInterviewEngine;
  assert(Eng.capThinkingBudget(undefined) === 0 && Eng.capThinkingBudget(256) === 256 && Eng.capThinkingBudget(99999) === 512, 'Thinking budget capped at 512 (default 0)');
  assert(Eng.isLiveAiBlockedForTest() === true, 'file:// + __GMT_FAST_CHAT/__GMT_MOCK_AI activates live AI guard');
  assert(Eng.Consult.hasAiAvailable({ mode: 'partner', proxyUrl: Eng.DEFAULT_PROXY_URL }) === false, 'Consult.hasAiAvailable returns false under local/headless guard');

  let blockedCallErr = null;
  try {
    await Eng.Toss.callAI({ mode: 'partner', proxyUrl: Eng.DEFAULT_PROXY_URL, system: 'sys', user: 'hi' });
  } catch (e) {
    blockedCallErr = e;
  }
  assert(blockedCallErr && blockedCallErr.code === 'LOCAL_TEST_GUARD' && liveFetchCount === 0, 'TOSS.callAI rejects with LOCAL_TEST_GUARD and performs 0 network fetches');

  let blockedImgErr = null;
  try {
    await Eng.generateImage('coffee shop', { proxyUrl: Eng.DEFAULT_PROXY_URL });
  } catch (e) {
    blockedImgErr = e;
  }
  assert(blockedImgErr && blockedImgErr.code === 'LOCAL_TEST_GUARD' && liveFetchCount === 0, 'generateImage rejects with LOCAL_TEST_GUARD and performs 0 network fetches');

  // [3] Phase A Free (3 turns / daily 6) & Paid (10 turns) Cap & Exact Placeholders
  logs.push('\n[3] Phase A Turn Caps & Exact Placeholder Strings (Free vs Paid)');
  const turnCode = botHtml.match(/const BILLING_SIM_STORAGE_KEY = 'gmt_v45_billing_state';[\s\S]*?function getPhaseAConfirmPlaceholder\(turnStateOpt\) \{[\s\S]*?\r?\n\}/)[0];
  const lsMap = {};
  const mockLS = {
    getItem: k => (k in lsMap ? lsMap[k] : null),
    setItem: (k, v) => { lsMap[k] = String(v); },
    removeItem: k => { delete lsMap[k]; }
  };
  const turnST = { quota: { tier: '가망고객' }, phaseATurnsUsed: 0, phaseATurnLimit: 3 };
  const turnApi = new Function('ST', 'isPaidTier', 'localStorage', turnCode + '\nreturn { getPhaseATurnState, getPhaseAConfirmPlaceholder, incrementDailyFreePhaseACount, getDailyFreePhaseACount };')(
    turnST,
    t => t === 'Starter' || t === 'Pro',
    mockLS
  );

  // Free user progression: 1st input -> rem 2 -> 2nd -> rem 1 -> 3rd -> rem 0 (locked)
  turnST.phaseATurnsUsed = 1; turnApi.incrementDailyFreePhaseACount(1);
  assert(turnApi.getPhaseAConfirmPlaceholder() === '보완할 내용을 적어주세요 (무료 잔여 2회)', 'Free after 1st input: exact placeholder "보완할 내용을 적어주세요 (무료 잔여 2회)"');
  turnST.phaseATurnsUsed = 2; turnApi.incrementDailyFreePhaseACount(1);
  assert(turnApi.getPhaseAConfirmPlaceholder() === '보완할 내용을 적어주세요 (무료 잔여 1회)', 'Free after 2nd turn: exact placeholder "보완할 내용을 적어주세요 (무료 잔여 1회)"');
  turnST.phaseATurnsUsed = 3; turnApi.incrementDailyFreePhaseACount(1);
  const freeEndState = turnApi.getPhaseATurnState();
  assert(freeEndState.locked === true && turnApi.getPhaseAConfirmPlaceholder(freeEndState) === '무료 대화가 끝났어요. 위 버튼으로 진행해 주세요', 'Free after 3rd turn: chat bar locked with exact copy "무료 대화가 끝났어요. 위 버튼으로 진행해 주세요"');

  // Simulate X reset abuse: 2nd campaign uses 3 more turns (daily = 6), 3rd reset must stay locked!
  turnST.phaseATurnsUsed = 0;
  turnApi.incrementDailyFreePhaseACount(3);
  assert(turnApi.getDailyFreePhaseACount() === 6 && turnApi.getPhaseATurnState().locked === true, 'Free X-reset anti-abuse: daily 6-turn safety cap locks free user even after resetting campaign');

  // Paid Starter & Pro progression: 10 turns, NO tier name in placeholder
  for (const paidTier of ['Starter', 'Pro']) {
    turnST.quota.tier = paidTier;
    turnST.phaseATurnsUsed = 1;
    assert(turnApi.getPhaseAConfirmPlaceholder() === '보완할 내용을 적어주세요 (잔여 9회)', paidTier + ' after 1st input: exact placeholder "보완할 내용을 적어주세요 (잔여 9회)" (no tier name)');
    turnST.phaseATurnsUsed = 2;
    assert(turnApi.getPhaseAConfirmPlaceholder() === '보완할 내용을 적어주세요 (잔여 8회)', paidTier + ' after 2nd turn: exact placeholder "보완할 내용을 적어주세요 (잔여 8회)"');
    turnST.phaseATurnsUsed = 10;
    const paidEnd = turnApi.getPhaseATurnState();
    assert(paidEnd.locked === true && turnApi.getPhaseAConfirmPlaceholder(paidEnd) === '보완 대화가 완료되었어요. 위 버튼으로 진행해 주세요', paidTier + ' after 10th turn: chat bar locked with exact copy "보완 대화가 완료되었어요. 위 버튼으로 진행해 주세요"');
  }

  // Confirm button stays enabled even when chat bar is locked!
  const confirmFnSrc = botHtml.match(/function renderBottomSheetPhaseAConfirm\(\) \{[\s\S]*?\r?\n\}/)[0];
  assert(confirmFnSrc.includes('id="btn-phase-a-confirm">이 방향으로 고마워톡 내용 채우기 →</button>') && !confirmFnSrc.includes('btn-phase-a-confirm" disabled') && confirmFnSrc.includes('{ locked: turnState.locked }'), 'When chat bar locks at 0 remaining, [이 방향으로 고마워톡 내용 채우기 →] remains 100% open & clickable');

  // [4] Backend_Proxy.gs 2-Track Billing Ledger, Circuit Breaker & Simulator Runtime Verification
  logs.push('\n[4] Backend_Proxy.gs 2-Track Billing Ledger, Daily Cap & 3,000 KRW Circuit Breaker Runtime');
  const { box: gas, fetchCalls, sheetRows } = createGasSandbox(gsSrc);

  const freeToken = gas.signUserToken_('FREE_UID_1', '무료고객', '01011112222');
  const proToken = gas.signUserToken_('PAID_UID_1', '유료파트너', '01033334444');
  const starterToken = gas.signUserToken_('STARTER_UID_1', '스타터파트너', '01055556666');

  // 4-1. Free chat call -> Track A only
  const freeChat1 = gas.handleChatProxy_({
    userToken: freeToken,
    chatPhase: 'phase_a',
    isNewSession: true,
    userText: '카페 홍보 도와줘',
    thinkingBudget: 2048 // should be capped to 512!
  });
  assert(freeChat1.ok === true && freeChat1.billingTrack === 'FREE_FUNNEL' && freeChat1.usage.totalTokenCount === 1600, 'Backend Track A: Free chat records real usageMetadata under FREE_FUNNEL');
  const sentBody1 = JSON.parse(fetchCalls[0].opts.payload);
  assert(sentBody1.generationConfig.thinkingConfig.thinkingBudget === 512, 'Backend Thinking Cap: thinkingBudget=2048 clamped to 512');

  // 4-2. Paid chat call + Control Tower manual image generation -> Track B ONLY!
  const proChat1 = gas.handleChatProxy_({
    userToken: proToken,
    chatPhase: 'phase_a',
    isNewSession: true,
    userText: '학원 설명회 기획해줘'
  });
  assert(proChat1.ok === true && proChat1.billingTrack === 'PAID_PRODUCTION', 'Backend Track B: Pro chat records under PAID_PRODUCTION');

  // Generate 100 manual images in Control Tower -> huge Track B spend (~5,800 KRW) MUST NOT trip Free Circuit Breaker!
  for (let i = 0; i < 100; i++) {
    const imgRes = gas.handleGenerateImageProxy_({ prompt: 'bright korean coffee shop', aspectRatio: '16:9' });
    if (!imgRes.ok || imgRes.billingTrack !== 'PAID_PRODUCTION') {
      assert(false, 'Control Tower manual image generation failed at #' + (i + 1));
      break;
    }
  }
  const statsAfterTrackB = gas.getBillingStatsResponse_();
  assert(statsAfterTrackB.today.paidImageCount === 100 && statsAfterTrackB.today.paidImageCostKrw >= 4000, 'Backend Track B: 100 Control Tower manual images recorded without cap (' + statsAfterTrackB.today.paidImageCostKrw + ' KRW)');
  assert(statsAfterTrackB.today.freeCostKrw < 50 && statsAfterTrackB.circuitBreaker.tripped === false, 'Backend Isolation: Track B >= 5,800 KRW NEVER trips Track A Free Circuit Breaker (Track A=' + statsAfterTrackB.today.freeCostKrw + ' KRW)');
  assert(sheetRows['AI토큰과금장부'] && sheetRows['AI토큰과금장부'].length >= 103, 'Backend Audit Sheet: AI토큰과금장부 auto-created and logged all Track A & B entries');

  // 4-3. Daily Free Chat Cap (6 turns/day) blocks 7th call
  for (let t = 2; t <= 6; t++) {
    const r = gas.handleChatProxy_({ userToken: freeToken, chatPhase: 'phase_a', userText: '테스트 ' + t });
    assert(r.ok === true, 'Backend Daily Free Cap: Free call #' + t + '/6 allowed');
  }
  const fetchBefore7th = fetchCalls.length;
  const freeChat7 = gas.handleChatProxy_({ userToken: freeToken, chatPhase: 'phase_a', userText: '7번째 어뷰징' });
  assert(freeChat7.ok === false && freeChat7.dailyFreeLimitExceeded === true && fetchCalls.length === fetchBefore7th, 'Backend Daily Free Cap: 7th free call blocked before Gemini API (0 tokens spent)');

  // 4-4. Control Tower Simulator: Force overrideFreeSpendKrw = 3100 -> Circuit Breaker ON!
  const realFreeSpendBeforeSim = statsAfterTrackB.today.freeCostKrw;
  const simOnStats = gas.handleUpdateBillingConfig_({ overrideFreeSpendKrw: 3100 });
  assert(simOnStats.circuitBreaker.tripped === true && simOnStats.circuitBreaker.isTestOverride === true && simOnStats.circuitBreaker.effectiveFreeSpendKrw === 3100, 'Simulator ON: overrideFreeSpendKrw=3100 trips circuit breaker immediately');
  assert(simOnStats.circuitBreaker.actualFreeSpendKrw >= realFreeSpendBeforeSim && simOnStats.circuitBreaker.actualFreeSpendKrw < 100, 'Simulator ON: Real measured freeCostKrw ledger is 100% preserved (' + simOnStats.circuitBreaker.actualFreeSpendKrw + ' KRW)');

  // Free user login during Circuit Breaker ON -> blocked + visitor counter incremented!
  const freeVerifyBlocked = gas.verifyUserAndQuota({ userToken: freeToken });
  assert(freeVerifyBlocked.ok === true && freeVerifyBlocked.circuitBlocked === true && freeVerifyBlocked.allowed === false, 'Circuit ON + Free Login: blocked with circuitBlocked=true');
  assert(freeVerifyBlocked.circuitBreaker.blockedFreeVisitorsToday === 1, 'Circuit ON + Free Login: blockedFreeVisitorsToday incremented to 1');

  // Free user chat during Circuit Breaker ON -> double-blocked at backend before Gemini API!
  const fetchBeforeCbChat = fetchCalls.length;
  const freeChatCb = gas.handleChatProxy_({ userToken: freeToken, chatPhase: 'phase_a', userText: '우회 시도' });
  assert(freeChatCb.ok === false && freeChatCb.circuitBlocked === true && fetchCalls.length === fetchBeforeCbChat, 'Circuit ON + Free Chat: Backend double-blocks before Gemini API (0 fetches)');

  // Paid Starter & Pro login during Circuit Breaker ON -> ALLOWED + vipFastLane=true!
  const starterVerifyVip = gas.verifyUserAndQuota({ userToken: starterToken });
  const proVerifyVip = gas.verifyUserAndQuota({ userToken: proToken });
  assert(starterVerifyVip.allowed === true && starterVerifyVip.circuitBlocked === false && starterVerifyVip.vipFastLane === true, 'Circuit ON + Starter Login: allowed=true & vipFastLane=true');
  assert(proVerifyVip.allowed === true && proVerifyVip.circuitBlocked === false && proVerifyVip.vipFastLane === true, 'Circuit ON + Pro Login: allowed=true & vipFastLane=true');

  // Paid chat & Control Tower image generation STILL work while Circuit Breaker is ON!
  const proChatDuringCb = gas.handleChatProxy_({ userToken: proToken, chatPhase: 'phase_a', userText: '폭주 중 유료 이용' });
  const imgDuringCb = gas.handleGenerateImageProxy_({ prompt: 'studio portrait', aspectRatio: '16:9' });
  assert(proChatDuringCb.ok === true && imgDuringCb.ok === true, 'Circuit ON: Paid partner chat & Control Tower manual image generation remain 100% unrestricted');

  // Simulator OFF (Restore real values) -> Circuit Breaker immediately disarms!
  const simOffStats = gas.handleUpdateBillingConfig_({ restoreReal: true });
  assert(simOffStats.circuitBreaker.tripped === false && simOffStats.circuitBreaker.isTestOverride === false && simOffStats.circuitBreaker.overrideFreeSpendKrw === null, 'Simulator Restore: restoreReal=true clears override & disarms circuit breaker cleanly');
  const freeVerifyRestored = gas.verifyUserAndQuota({ userToken: freeToken });
  assert(freeVerifyRestored.allowed === true && freeVerifyRestored.circuitBlocked === false, 'Simulator Restore: Free user login immediately allowed again');

  // [5] InterviewBot Closing Screen, VIP 2.5s Banner & In-Progress Protection + Control Tower UI Markup
  logs.push('\n[5] InterviewBot Circuit UX (Exact Copy), In-Progress Protection & Control Tower UI');
  const closingMustHave = [
    'id="circuit-closed-gate"',
    '🔥 실시간 사용량 폭주',
    '오늘 사용량 폭주로 무료 이용이 마감되었어요',
    '내일 다시 방문해 주세요!',
    '*유료 파트너는 제한 없이 이용 중입니다',
    'id="btn-circuit-closed-ok"'
  ];
  closingMustHave.forEach(s => assert(botHtml.includes(s), 'Free Surge Closing Screen contains exact element: ' + s));

  const vipMustHave = [
    'id="vip-fastlane-banner"',
    '⚡ 현재 사용량 폭주',
    '유료 파트너 전용 라인으로 즉시 연결되었습니다.',
    'showVipFastLaneBanner(2500)'
  ];
  vipMustHave.forEach(s => assert(botHtml.includes(s), 'Paid 2.5s VIP Fast-Lane Banner contains exact element: ' + s));
  assert(botHtml.includes('purgeStaleDraftAndSessionStorage();') && botHtml.includes("return { action: 'auth_gate_fresh'"), 'V4.6.1 Policy: Reload/revisit purges draft & starts on #auth-gate while preserving daily 6-turn quota & circuit breaker');

  const cockpitMustHave = [
    'id="menu-billing"',
    'id="ws-billing"',
    '⚡ AI 토큰 · 예상 과금 &amp; 서킷 브레이커 관제 패널',
    'id="ct-sim-active-badge"',
    'id="ct-track-a-bar-fill"',
    'id="ct-paid-text-krw"',
    'id="ct-paid-img-krw"',
    'id="ct-avg-interview-krw"',
    'id="ct-prepaid-input"',
    'id="ct-prepaid-remaining"',
    'id="ct-blocked-visitors"',
    'id="ct-daily-limit-input"',
    'id="ct-override-spend-input"',
    'id="btn-ct-apply-override"',
    'id="btn-ct-reset-override"',
    '실측값으로 복원 (테스트 해제)',
    '테스트 금액 적용'
  ];
  cockpitMustHave.forEach(s => assert(lbHtml.includes(s), 'Control Tower (LandingBuilder.html) contains billing/simulator element: ' + s));

  logs.push('\n=== V4.5 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.stdout.write(logs.join('\n') + '\n');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('V4.5 TEST CRASH:', err);
  process.exit(1);
});
