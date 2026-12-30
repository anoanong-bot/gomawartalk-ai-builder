/**
 * engines/RagInterviewEngine.js
 * [범용 엔진 2] 지식 카트리지 교체형 'RAG Q&A' + 다회차 심층 상담 & Gemini REST/프록시 하이브리드 엔진
 *
 * - 타 프로젝트에도 100% 재활용 가능한 범용 대화/상담 엔진
 * - 일반 <script src="engines/RagInterviewEngine.js"> 로드 (file:// 더블클릭 100% 호환, window.RagInterviewEngine 노출)
 * - 로컬 테스트용 Gemini API Key 직결(gemini-3.8-flash 기본 + 실시간 동적 모델 탐색 폴백) + 배포용 Backend Proxy URL 자동 라우팅
 * - localStorage 공유 브릿지를 통해 InterviewBot.html <-> LandingBuilder.html 간 API 설정 및 생성 캠페인 즉시 공유
 */
(function (global) {
  'use strict';

  var STORAGE_KEYS = {
    API_KEY: 'gmt_gemini_api_key',
    MODEL: 'gmt_gemini_model',
    PROXY_URL: 'gmt_proxy_url',
    LEGACY_PROXY: 'gmt_bot_proxy',
    BRIDGE_CAMPAIGN: 'gmt_bridge_campaign'
  };

  var DEFAULT_MODEL = 'gemini-3.8-flash';
  var DEFAULT_PROXY_URL = 'https://script.google.com/macros/s/AKfycbz-XDsBzinTqayvknhpCbCvHDFUC86exY9rs6AuxUGWFGg-NPiLET5QiekTHL1XuY9Tlw/exec';
  var BANNED_RE = new RegExp('\\uB274\\uC2A4\\uB808\\uD130', 'g');
  var CACHED_DISCOVERED_MODELS = null;
  var MAX_THINKING_BUDGET = 512;

  // ★ V4.5 개발·자동화 테스트 시 실서버 유료 API 토큰 차감 원천 차단 가드
  function isLocalOrHeadlessHost() {
    try {
      var loc = global && global.location;
      if (!loc) return false;
      var proto = String(loc.protocol || '').toLowerCase();
      var host = String(loc.hostname || '').toLowerCase();
      return proto === 'file:' || host === 'localhost' || host === '127.0.0.1';
    } catch (e) {
      return false;
    }
  }

  function isLiveAiBlockedForTest(opts) {
    opts = opts || {};
    if (opts.forceLive === true) return false;
    if (global && (global.__GMT_MOCK_AI === true || global.__GMT_FAST_CHAT === true)) {
      return true;
    }
    if (isLocalOrHeadlessHost() && !(global && global.__GMT_ALLOW_LIVE_LOCAL === true) && !opts.allowLiveInLocal) {
      return true;
    }
    return false;
  }

  function capThinkingBudget(rawBudget) {
    if (rawBudget === undefined || rawBudget === null || rawBudget === '') return 0;
    var n = Number(rawBudget);
    if (!isFinite(n) || n < 0) return 0;
    return Math.min(MAX_THINKING_BUDGET, Math.round(n));
  }

  // ─────────────────────────────────────────────────────────────
  // 1. 공유 설정 & 브릿지 스토리지 (InterviewBot <-> LandingBuilder)
  // ─────────────────────────────────────────────────────────────
  function getConfig() {
    var apiKey = '', model = DEFAULT_MODEL, proxyUrl = DEFAULT_PROXY_URL;
    try {
      apiKey = (localStorage.getItem(STORAGE_KEYS.API_KEY) || '').trim();
      var savedModel = (localStorage.getItem(STORAGE_KEYS.MODEL) || '').trim();
      // 구형 모델명이 localStorage에 남아 있으면 자동으로 gemini-3.8-flash로 마이그레이션
      if (!savedModel || /^gemini-[12]\./i.test(savedModel)) {
        model = DEFAULT_MODEL;
      } else {
        model = savedModel;
      }
      var savedProxy = (localStorage.getItem(STORAGE_KEYS.PROXY_URL) || localStorage.getItem(STORAGE_KEYS.LEGACY_PROXY) || '').trim();
      proxyUrl = savedProxy || DEFAULT_PROXY_URL;
    } catch (e) {}
    return {
      apiKey: apiKey,
      model: model,
      proxyUrl: proxyUrl,
      hasDirectKey: apiKey.length >= 10,
      hasProxy: proxyUrl.length >= 8,
      isConnected: apiKey.length >= 10 || proxyUrl.length >= 8
    };
  }

  function saveConfig(cfg) {
    cfg = cfg || {};
    try {
      if (cfg.apiKey !== undefined) localStorage.setItem(STORAGE_KEYS.API_KEY, String(cfg.apiKey || '').trim());
      if (cfg.model !== undefined) localStorage.setItem(STORAGE_KEYS.MODEL, String(cfg.model || DEFAULT_MODEL).trim() || DEFAULT_MODEL);
      if (cfg.proxyUrl !== undefined) {
        var p = String(cfg.proxyUrl || '').trim();
        localStorage.setItem(STORAGE_KEYS.PROXY_URL, p);
        localStorage.setItem(STORAGE_KEYS.LEGACY_PROXY, p);
      }
    } catch (e) {}
    return getConfig();
  }

  function saveBridgeCampaign(campaignObj) {
    try {
      var clean = sanitizeObject(campaignObj);
      localStorage.setItem(STORAGE_KEYS.BRIDGE_CAMPAIGN, JSON.stringify({
        savedAt: new Date().toISOString(),
        campaign: clean
      }));
      return true;
    } catch (e) {
      // QuotaExceededError 방어: 중복 저장된 이미지만 정리하여 파트너 첨부 실사/로고는 최대한 보존
      try {
        var slim = JSON.parse(JSON.stringify(sanitizeObject(campaignObj)));
        if (slim && slim.brand_assets && slim.brand_assets.block_images_base64) {
          slim.brand_assets.block_images_base64 = {};
        }
        // partner_photos가 blocks visual_image에 이미 매핑되어 있으면 중복 사본만 제거
        if (slim && slim.brand_assets && Array.isArray(slim.brand_assets.partner_photos) && slim.brand_assets.partner_photos.length) {
          slim.brand_assets.partner_photos = [];
        }
        localStorage.setItem(STORAGE_KEYS.BRIDGE_CAMPAIGN, JSON.stringify({
          savedAt: new Date().toISOString(),
          campaign: slim
        }));
        return true;
      } catch (e2) {
        try {
          var slim2 = JSON.parse(JSON.stringify(sanitizeObject(campaignObj)));
          if (slim2 && slim2.brand_assets) {
            slim2.brand_assets.block_images_base64 = {};
            slim2.brand_assets.partner_photos = [];
          }
          if (slim2 && slim2.tab2_landing_content && Array.isArray(slim2.tab2_landing_content.blocks_1000px)) {
            slim2.tab2_landing_content.blocks_1000px.forEach(function (b) {
              if (b.visual_image && b.visual_image.length > 350000) b.visual_image = null;
            });
          }
          localStorage.setItem(STORAGE_KEYS.BRIDGE_CAMPAIGN, JSON.stringify({
            savedAt: new Date().toISOString(),
            campaign: slim2
          }));
          return true;
        } catch (e3) {
          return false;
        }
      }
    }
  }

  function getBridgeCampaign(consume) {
    try {
      var raw = localStorage.getItem(STORAGE_KEYS.BRIDGE_CAMPAIGN);
      if (!raw) return null;
      if (consume) localStorage.removeItem(STORAGE_KEYS.BRIDGE_CAMPAIGN);
      var parsed = JSON.parse(raw);
      return parsed && parsed.campaign ? parsed.campaign : parsed;
    } catch (e) {
      return null;
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 2. 금지어 정화 & 범용 표시 문자열 정규화(toCleanDisplayText) & 알림톡 채널추가 유도 문구 차단 & JSON 안전 추출기
  // ─────────────────────────────────────────────────────────────
  // ★ V4.4.1: 어떤 형태의 객체·중첩 배열(질문/간격/날짜지정/칩 객체 등)이 들어와도 "[object Object]" 없이 사람이 읽을 핵심 텍스트만 안전 추출
  function toCleanDisplayText(val, fallback, _depth) {
    var fb = (fallback !== undefined && fallback !== null) ? String(fallback).replace(/\[object Object\]/g, '').trim() : '';
    var depth = _depth || 0;
    if (val == null || depth > 6) return fb;
    if (typeof val === 'string') {
      var s = val.replace(/\[object Object\]/g, '').replace(/\s+/g, ' ').trim();
      return s || fb;
    }
    if (typeof val === 'number' || typeof val === 'boolean') {
      return String(val);
    }
    if (Array.isArray(val)) {
      var arrParts = [];
      for (var i = 0; i < val.length; i++) {
        var itemStr = toCleanDisplayText(val[i], '', depth + 1);
        if (itemStr && arrParts.indexOf(itemStr) === -1) arrParts.push(itemStr);
      }
      return arrParts.join(' · ') || fb;
    }
    if (typeof val === 'object') {
      if (Array.isArray(val.slots) && val.slots.length > 0) {
        var slotStrs = val.slots.map(function (sl) {
          return toCleanDisplayText(sl, '', depth + 1);
        }).filter(Boolean);
        if (slotStrs.length) return slotStrs.join(' / ');
      }
      if (val.question !== undefined && val.question !== null) {
        var qStr = toCleanDisplayText(val.question, '', depth + 1);
        var opts = Array.isArray(val.options) ? val.options : (Array.isArray(val.choices) ? val.choices : null);
        if (qStr && opts && opts.length) {
          var optStrs = opts.map(function (o) {
            var ot = toCleanDisplayText(o, '', depth + 1);
            return ot ? ("'" + ot + "'") : '';
          }).filter(Boolean);
          if (optStrs.length) return qStr + ' — ' + optStrs.join(' / ');
        }
        if (qStr) return qStr;
      }
      if (val.date) {
        var dtStr = String(val.date).trim();
        var tmStr = toCleanDisplayText(val.timeKo || val.time || val.time24 || '', '', depth + 1);
        var msgStr = toCleanDisplayText(val.message || val.message_hint || val.body || val.text || val.title || val.label || '', '', depth + 1);
        var head = [dtStr, tmStr].filter(Boolean).join(' ');
        if (head && msgStr) return head + ' — ' + msgStr;
        if (head) return head;
      }
      if (Array.isArray(val.days) && val.days.length > 0) {
        var daysLabel = val.days.map(function (d) { return String(d) + '일'; }).join(' · ') + ' 뒤';
        var lblStr = toCleanDisplayText(val.label || val.title || '', '', depth + 1);
        var hintStr = toCleanDisplayText(val.message_hint || val.message || val.body || val.text || '', '', depth + 1);
        if (hintStr) return (lblStr && hintStr.indexOf(lblStr) === -1) ? (lblStr + ' — ' + hintStr) : hintStr;
        if (lblStr) return lblStr;
        return daysLabel + ' 자동 발송';
      }
      var keys = ['text', 'body', 'message', 'message_hint', 'label', 'title', 'name', 'value', 'summary', 'headline', 'content', 'draftText', 'description'];
      for (var k = 0; k < keys.length; k++) {
        if (val[keys[k]] !== undefined && val[keys[k]] !== null) {
          var extracted = toCleanDisplayText(val[keys[k]], '', depth + 1);
          if (extracted) return extracted;
        }
      }
      if (typeof val.days === 'number') return val.days + '일 뒤 자동 발송';
      if (val.time || val.timeKo || val.time24) {
        return toCleanDisplayText(val.timeKo || val.time || val.time24, fb, depth + 1);
      }
      return fb;
    }
    return fb;
  }

  function sanitizeText(str) {
    var base = (typeof str === 'object' && str !== null)
      ? toCleanDisplayText(str, '')
      : String(str == null ? '' : str);
    return base.replace(/\[object Object\]/g, '').replace(BANNED_RE, '정기 칼럼·소식');
  }

  // 카카오 알림톡 심사 규정 준수: 알림톡 본문 내 '채널 추가 유도 문구' 100% 제거
  function stripAlimtalkChannelAddSolicitation(str) {
    var s = sanitizeText(str);
    if (!s) return '';
    // 괄호 안의 채널 추가 유도 문구 통째 제거
    s = s.replace(/\s*\([^)]*(?:채널\s*추가|채널을\s*추가|\[?\s*Ch\+?\s*채널\s*추가\s*\]?)[^)]*\)/gi, '');
    // 문장 단위 채널 추가 유도 표현 제거
    var lines = s.split(/\r?\n/);
    var filtered = [];
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (/(?:채널\s*추가를\s*(?:꼭\s*)?(?:눌러|부탁|해주|해\s*주|클릭|완료)|채널\s*추가\s*(?:부탁|후|유도|하시면|를\s*눌러)|채널을\s*추가하시면|상단\s*(?:노란색\s*)?\[?\s*채널\s*추가\s*\]?)/i.test(ln)) {
        // 해당 문장만 문장 경계에서 도려내고 앞부분 정상 안내가 있으면 유지
        var cleanedLine = ln
          .replace(/(?:^|[.!?\n]\s*)[^.!?\n]*(?:채널\s*추가를\s*(?:꼭\s*)?(?:눌러|부탁|해주|해\s*주|클릭|완료)|채널\s*추가\s*(?:부탁|후|유도|하시면|를\s*눌러)|채널을\s*추가하시면|상단\s*(?:노란색\s*)?\[?\s*채널\s*추가\s*\]?)[^.!?\n]*[.!?]?/gi, '')
          .trim();
        if (cleanedLine) filtered.push(cleanedLine);
      } else {
        filtered.push(ln);
      }
    }
    return filtered.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // ★ V3.1 카카오 알림톡 쿠폰·광고어 차단 (알림톡에는 쿠폰·할인권·특가·무료증정 절대 불가 ➔ 순수 정보성 접수 확인으로 정화)
  var ALIMTALK_PROMO_RE = /(?:할인\s*쿠폰|웰컴\s*쿠폰|감사\s*쿠폰|재방문\s*쿠폰|카톡\s*쿠폰|쿠폰|할인권|무료\s*증정권|무료\s*증정|사은품\s*증정|특가\s*할인|\d+\s*(?:%|원|천원|만원)\s*할인|1\+1\s*쿠폰|사이즈업\s*쿠폰|타임세일|프로모션\s*혜택)/gi;

  function stripAlimtalkPromoCopy(str, fallbackTopic) {
    var s = stripAlimtalkChannelAddSolicitation(str);
    if (!s) return '';
    if (!ALIMTALK_PROMO_RE.test(s)) {
      ALIMTALK_PROMO_RE.lastIndex = 0;
      return s;
    }
    ALIMTALK_PROMO_RE.lastIndex = 0;
    var topicLabel = String(fallbackTopic || '').replace(ALIMTALK_PROMO_RE, '').replace(/\s+/g, ' ').trim();
    ALIMTALK_PROMO_RE.lastIndex = 0;
    // 쿠폰·할인 문구가 포함된 문장만 제거하고 순수 정보성 접수 확인 문장으로 대체
    var cleanLines = s.split(/\r?\n/).map(function (ln) {
      if (!ALIMTALK_PROMO_RE.test(ln)) {
        ALIMTALK_PROMO_RE.lastIndex = 0;
        return ln;
      }
      ALIMTALK_PROMO_RE.lastIndex = 0;
      return '';
    }).filter(Boolean);
    if (cleanLines.length) {
      return cleanLines.join('\n').trim();
    }
    return (topicLabel ? (tFirst(topicLabel, 24) + ' ') : '') + '신청이 정상 접수되었습니다. 신청 내역과 상세 안내 사항은 아래 버튼에서 바로 확인하실 수 있습니다.';
  }

  function sanitizeQ3ExampleChip(str) {
    var s = stripAlimtalkChannelAddSolicitation(str);
    if (!s) return '';
    s = s
      .replace(/첫\s*방문\s*웰컴\s*쿠폰/g, '신청 내역 확인 안내')
      .replace(/웰컴\s*혜택\s*안내/g, '신청 내역 확인 링크')
      .replace(/(?:할인|웰컴|카톡|무료)?\s*(?:쿠폰|할인권|무료\s*증정권|무료\s*증정)/g, '신청 내역 확인 안내')
      .replace(/\d+\s*(?:%|원|천원|만원)\s*할인/g, '신청 접수 안내')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return s;
  }

  // 파트너가 Q1~Q5(특히 Q1/Q3)에 입력한 쿠폰·할인·핵심 혜택을 추출해 ④ 첫 번째 광고 메시지에 100% 반영
  // ★ V3.2 단어 경계 기반 안전 추출: 글자 수 자르기({0,24})로 '단골' → '골'처럼 앞글자가 잘리는 버그 원천 차단!
  function extractPromoOfferFromAnswers(answersObj) {
    var A = answersObj || {};
    var sources = [A[3], A[1], A[4], A[5], A[8]].map(function (v) { return toCleanDisplayText(v, ''); }).filter(Boolean);
    var kwRe = /(?:\d{1,3}(?:,\d{3})*\s*(?:%|원|천원|만원)\s*)?(?:할인\s*쿠폰|웰컴\s*쿠폰|감사\s*쿠폰|재방문\s*쿠폰|카톡\s*쿠폰|무료\s*증정권|무료\s*증정|사이즈업\s*쿠폰|1\+1\s*쿠폰|쿠폰|할인권|사이즈업|1\+1|\d{1,3}(?:,\d{3})*\s*(?:%|원|천원|만원)\s*할인|특가\s*혜택|특가|체험권|우대권|사은품)/;
    var leadingStopRe = /^(?:신청|즉시|가입|가입시|초대해서|드리는|보내드릴게요|발송할게요|위해|위한|및|또는|그리고|고객님께|분들께|을|를|은|는|이|가|과|와|의|로|으로)$/;
    var trailingVerbRe = /^(?:바로|즉시|보내|발송|드리|제공|지급|안내|드립니다|드릴게요|할게요|하고|합니다|해요|해|증정합니다|받아가세요|챙겨가세요)/;

    for (var i = 0; i < sources.length; i++) {
      var clauses = sources[i].split(/[\r\n.!?]+/).map(function (c) { return c.trim(); }).filter(Boolean);
      for (var ci = 0; ci < clauses.length; ci++) {
        var clause = clauses[ci];
        var m = clause.match(kwRe);
        if (!m) continue;
        var kw = m[0].replace(/\s+/g, ' ').trim();
        var before = clause.slice(0, m.index).trim();
        var after = clause.slice(m.index + m[0].length).trim();

        // 앞쪽 수식어는 반드시 공백(어절) 단위로만 취합 — 단어 중간 절단 0%
        var beforeTokens = before ? before.split(/\s+/).filter(Boolean) : [];
        // '위한'/'위해'가 있으면 그 뒤 수식어부터 취합하되, 없으면 최근 3어절 이내만 취합
        var cutIdx = -1;
        for (var bi = beforeTokens.length - 1; bi >= 0; bi--) {
          if (/^(?:위한|위해|통해|맞춰)$/.test(beforeTokens[bi])) {
            cutIdx = bi + 1;
            break;
          }
        }
        var prefixPool = cutIdx >= 0 ? beforeTokens.slice(cutIdx) : beforeTokens;
        var pickedPre = [];
        var preLen = 0;
        for (var pi = prefixPool.length - 1; pi >= 0; pi--) {
          var tok = prefixPool[pi].replace(/^[,/·(「'"“‘]+|[,/·)「'"”’]+$/g, '');
          if (!tok || leadingStopRe.test(tok)) break;
          // 직전 어절이 접속 조사('~과/~와/~및')로 끝나면 앞 절과 분리
          if (pickedPre.length > 0 && /(?:과|와)$/.test(tok) && tok.length >= 3) break;
          if (pickedPre.length >= 3 || (preLen + tok.length + 1) > 16) break;
          pickedPre.unshift(tok);
          preLen += tok.length + 1;
        }
        while (pickedPre.length && leadingStopRe.test(pickedPre[0])) {
          pickedPre.shift();
        }

        // 뒤쪽 어절: 서술어/조사 시작 전 명사 1어절(예: 혜택/증정)까지만 안전 포함
        var afterTokens = after ? after.split(/\s+/).filter(Boolean) : [];
        var pickedPost = [];
        if (afterTokens.length) {
          var t0 = afterTokens[0].replace(/^(?:을|를|은|는|이|가|도|까지)$/, '').replace(/(?:을|를|은|는|이|가|도)$/, '').replace(/[,/·)「'"”’]+$/g, '');
          if (t0 && /^(?:혜택|증정|이벤트|할인|제공|쿠폰)$/.test(t0) && kw.indexOf(t0) === -1 && !trailingVerbRe.test(afterTokens[0])) {
            pickedPost.push(t0);
          }
        }

        var phrase = pickedPre.concat([kw], pickedPost).join(' ').replace(/\s+/g, ' ').trim();
        // 어절 단위 안전 길이 제한 (단어 중간 자르기 금지)
        if (tLen(phrase) > 30) {
          var words = phrase.split(' ');
          while (words.length > 1 && tLen(words.join(' ')) > 30) {
            words.shift();
          }
          phrase = words.join(' ');
        }

        if (phrase.length >= 2) {
          var hasCouponWord = /쿠폰|할인권|무료\s*증정|할인|1\+1|사이즈업|체험권|우대권/.test(phrase);
          return {
            hasPromo: true,
            isCoupon: /쿠폰|할인권|할인/.test(phrase),
            phrase: phrase,
            rawSource: sources[i],
            buttonLabel: /쿠폰|할인권/.test(phrase)
              ? '할인 쿠폰 바로 받기'
              : (hasCouponWord ? '전용 혜택 바로 받기' : '특별 혜택 확인하기')
          };
        }
      }
    }
    return { hasPromo: false, isCoupon: false, phrase: '', rawSource: '', buttonLabel: '' };
  }

  function sanitizeObject(obj) {
    if (obj == null) return obj;
    try {
      return JSON.parse(sanitizeText(JSON.stringify(obj)));
    } catch (e) {
      return obj;
    }
  }

  function extractJson(rawText) {
    var s = sanitizeText(rawText).trim();
    if (!s) return null;
    // 마크다운 ```json ... ``` 제거
    var fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) s = fenced[1].trim();
    try { return JSON.parse(s); } catch (e) {}

    var firstBrace = s.indexOf('{');
    var lastBrace = s.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try { return JSON.parse(s.slice(firstBrace, lastBrace + 1)); } catch (e2) {}
    }
    var firstBracket = s.indexOf('[');
    var lastBracket = s.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      try { return JSON.parse(s.slice(firstBracket, lastBracket + 1)); } catch (e3) {}
    }
    return null;
  }

  // ─────────────────────────────────────────────────────────────
  // 3. 지식 카트리지 로컬 RAG 검색 & 질문 의도 감지
  // ─────────────────────────────────────────────────────────────
  function detectQuestionIntent(text) {
    var t = String(text || '').trim();
    if (!t) return false;
    var questionPatterns = [
      /\?$/,
      /인가요|인지요|되나요|가능한가요|있나요|할까요\?/,
      /어떻게\s*(쓰|하|설정|연동|발송)/,
      /얼마|요금제|가격|플랜\s*차이|건당\s*몇\s*원/,
      /알림톡\s*규정|친구톡\s*차이|뜰채|시트\s*변수|야간\s*제한|채널\s*추가\s*전|채널\s*미추가|브랜드메시지/
    ];
    return questionPatterns.some(function (p) { return p.test(t); });
  }

  function searchKnowledge(query, cartridge) {
    var list = Array.isArray(cartridge) ? cartridge : (global.GomawartalkManual || global.GOMAWARTALK_MANUAL || []);
    var q = String(query || '').toLowerCase();
    var tokens = q.replace(/[^\uAC00-\uD7A3a-z0-9\s]/g, ' ').split(/\s+/).filter(function (w) { return w.length >= 2; });
    var scored = list.map(function (item) {
      var hay = ((item.topic || '') + ' ' + (item.content || '')).toLowerCase();
      var score = 0;
      tokens.forEach(function (tk) {
        if ((item.topic || '').toLowerCase().indexOf(tk) !== -1) score += 4;
        if (hay.indexOf(tk) !== -1) score += 2;
      });
      return { item: item, score: score };
    }).sort(function (a, b) { return b.score - a.score; });

    var top = scored.filter(function (x) { return x.score > 0; }).slice(0, 2);
    if (!top.length) return '';
    return top.map(function (t) {
      return '📌 ' + t.item.topic + '\n' + String(t.item.content || '').trim();
    }).join('\n\n────────────────\n\n');
  }

  // ─────────────────────────────────────────────────────────────
  // 4. Gemini REST API 직결 (gemini-3.8-flash 기본 + 실시간 동적 모델 탐색 폴백) + Proxy 하이브리드 호출
  // ─────────────────────────────────────────────────────────────
  function discoverActiveModels(apiKey) {
    if (CACHED_DISCOVERED_MODELS && CACHED_DISCOVERED_MODELS.apiKey === apiKey) {
      return Promise.resolve(CACHED_DISCOVERED_MODELS);
    }
    var url = 'https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(apiKey);
    return fetch(url)
      .then(function (res) { return res.json(); })
      .then(function (data) {
        var list = (data && data.models) || [];
        var textModels = [];
        var imagenModels = [];
        var geminiImageModels = [];

        list.forEach(function (m) {
          var id = String(m.name || '').replace(/^models\//, '');
          var methods = m.supportedGenerationMethods || [];
          var lower = id.toLowerCase();

          // ① Imagen 계열 (:predict)
          if (/^imagen-[34]/i.test(id) && (methods.indexOf('predict') !== -1 || methods.length === 0)) {
            if (imagenModels.indexOf(id) === -1) imagenModels.push(id);
          }

          // ② Gemini 계열 (:generateContent)
          if (/^gemini-/i.test(id) && methods.indexOf('generateContent') !== -1) {
            if (/image/i.test(lower)) {
              if (geminiImageModels.indexOf(id) === -1) geminiImageModels.push(id);
            }
            if (!/embedding|aqa|tts|audio|robotics|computer-use|image-generation/i.test(lower)) {
              if (textModels.indexOf(id) === -1) textModels.push(id);
            }
          }
        });

        // 최신 버전 및 flash 우선 정렬
        textModels.sort(function (a, b) {
          var score = function (s) {
            var v = 0;
            if (s === DEFAULT_MODEL) v += 1000;
            if (/flash/i.test(s) && !/lite/i.test(s)) v += 100;
            if (/pro/i.test(s)) v += 60;
            var m = s.match(/gemini-(\d+(?:\.\d+)?)/i);
            if (m) v += parseFloat(m[1]) * 20;
            return v;
          };
          return score(b) - score(a);
        });

        imagenModels.sort(function (a, b) {
          return (/imagen-4/i.test(b) ? 10 : 0) - (/imagen-4/i.test(a) ? 10 : 0);
        });

        // 텍스트 모델들 중 멀티모달 이미지 출력 후보도 후순위로 추가
        textModels.forEach(function (tm) {
          if (/flash/i.test(tm) && geminiImageModels.indexOf(tm) === -1) {
            geminiImageModels.push(tm);
          }
        });

        var result = {
          apiKey: apiKey,
          textModels: textModels,
          imagenModels: imagenModels,
          geminiImageModels: geminiImageModels
        };
        if (textModels.length || imagenModels.length) {
          CACHED_DISCOVERED_MODELS = result;
        }
        return result;
      })
      .catch(function () {
        return { apiKey: apiKey, textModels: [], imagenModels: [], geminiImageModels: [] };
      });
  }

  function callGeminiDirectModel(apiKey, modelName, opts) {
    var cleanModel = String(modelName || DEFAULT_MODEL).replace(/^models\//, '');
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(cleanModel) + ':generateContent?key=' + encodeURIComponent(apiKey);
    var contents = opts.contents;
    if (!Array.isArray(contents) || !contents.length) {
      contents = [{ role: 'user', parts: [{ text: String(opts.userText || opts.prompt || '') }] }];
    }
    var genCfg = {
      temperature: opts.temperature !== undefined ? opts.temperature : 0.45,
      maxOutputTokens: opts.maxOutputTokens || 4096
    };
    if (opts.responseMimeType) genCfg.responseMimeType = opts.responseMimeType;
    if (opts.responseSchema) genCfg.responseSchema = opts.responseSchema;
    if (/flash/i.test(cleanModel)) {
      genCfg.thinkingConfig = { thinkingBudget: capThinkingBudget(opts.thinkingBudget) };
    }

    var body = {
      contents: contents,
      generationConfig: genCfg
    };
    if (opts.systemInstruction) {
      body.systemInstruction = { parts: [{ text: String(opts.systemInstruction) }] };
    }

    var fetchOpts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    };
    if (opts.signal) {
      if (opts.signal.aborted) {
        var preAbort = new Error('USER_ABORTED');
        preAbort.name = 'AbortError';
        preAbort.code = 'USER_ABORTED';
        return Promise.reject(preAbort);
      }
      fetchOpts.signal = opts.signal;
    }

    return fetch(url, fetchOpts).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok || data.error) {
          var msg = (data && data.error && data.error.message) ? data.error.message : ('HTTP ' + res.status);
          var err = new Error(msg);
          err.status = res.status;
          throw err;
        }
        var cand = data.candidates && data.candidates[0];
        var parts = (cand && cand.content && cand.content.parts) || [];
        var nonThought = parts.filter(function (p) { return p && !p.thought && p.text; }).map(function (p) { return p.text; }).join('');
        var text = nonThought || parts.map(function (p) { return p.text || ''; }).join('');
        return sanitizeText(text);
      });
    });
  }

  function callGemini(opts) {
    opts = opts || {};
    if (global && (global.__GMT_MOCK_AI === true || global.__GMT_FAST_CHAT === true) && !opts.forceLive) {
      var mockErr = new Error('LOCAL_TEST_GUARD: 헤드리스/모의 테스트 모드에서는 실서버 유료 API 호출이 차단됩니다.');
      mockErr.code = 'LOCAL_TEST_GUARD';
      return Promise.reject(mockErr);
    }
    var cfg = getConfig();
    var apiKey = (opts.apiKey || cfg.apiKey || '').trim();
    var model = (opts.model || cfg.model || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
    var proxyUrl = (opts.proxyUrl || cfg.proxyUrl || '').trim();

    // ① 로컬 Gemini API 키가 있으면 gemini-3.8-flash 기본 호출 후, 404/종료 시 실시간 /v1beta/models 조회로 활성 모델 자동 폴백
    if (apiKey) {
      return callGeminiDirectModel(apiKey, model, opts).catch(function (err) {
        if (err && (err.name === 'AbortError' || err.code === 'USER_ABORTED' || (opts.signal && opts.signal.aborted))) {
          throw err;
        }
        var shouldFallback = err.status === 404 || err.status === 400 || /not found|no longer available|not supported|deprecated|invalid/i.test(err.message || '');
        if (!shouldFallback) throw err;
        return discoverActiveModels(apiKey).then(function (disc) {
          var candidates = (disc.textModels || []).filter(function (m) { return m !== model; });
          if (!candidates.length) throw err;
          var idx = 0;
          function tryNext(lastErr) {
            if (opts.signal && opts.signal.aborted) {
              var abErr = new Error('USER_ABORTED');
              abErr.name = 'AbortError';
              abErr.code = 'USER_ABORTED';
              throw abErr;
            }
            if (idx >= candidates.length || idx >= 4) throw lastErr;
            var nextModel = candidates[idx++];
            return callGeminiDirectModel(apiKey, nextModel, opts).catch(function (e2) {
              if (e2 && (e2.name === 'AbortError' || e2.code === 'USER_ABORTED')) throw e2;
              return tryNext(e2);
            });
          }
          return tryNext(err);
        });
      });
    }

    // ② Backend Proxy URL이 있으면 프록시 경유 (로컬 file:///localhost 자동화 테스트 시 실서버 토큰 차감 차단)
    if (proxyUrl) {
      if (isLiveAiBlockedForTest(opts)) {
        var guardErr = new Error('LOCAL_TEST_GUARD: 로컬/테스트 환경에서는 실서버 AI 프록시 호출이 자동 차단됩니다.');
        guardErr.code = 'LOCAL_TEST_GUARD';
        return Promise.reject(guardErr);
      }
      var payload = opts.proxyPayload || {
        action: opts.action || 'chat',
        mode: opts.mode || 'CHAT',
        userText: opts.userText || opts.prompt || '',
        systemPrompt: opts.systemInstruction || '',
        thinkingBudget: capThinkingBudget(opts.thinkingBudget),
        conversationHistory: opts.contents || []
      };
      var proxyFetchOpts = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      };
      if (opts.signal) {
        if (opts.signal.aborted) {
          var preAbortProxy = new Error('USER_ABORTED');
          preAbortProxy.name = 'AbortError';
          preAbortProxy.code = 'USER_ABORTED';
          return Promise.reject(preAbortProxy);
        }
        proxyFetchOpts.signal = opts.signal;
      }
      return fetch(proxyUrl, proxyFetchOpts).then(function (res) {
        if (!res.ok) throw new Error('프록시 서버 응답 오류 (HTTP ' + res.status + ')');
        return res.json();
      }).then(function (data) {
        if (data.error) throw new Error(data.error);
        if (data.updatedData) return JSON.stringify(sanitizeObject(data.updatedData));
        return sanitizeText(data.reply || data.text || JSON.stringify(data));
      });
    }

    return Promise.reject(new Error('AI 엔진이 연결되지 않았습니다. 상단 우측 [🔑 AI 엔진 설정]에서 Gemini API Key(AIza...) 또는 Backend Proxy URL을 입력해 주세요.'));
  }

  // ─────────────────────────────────────────────────────────────
  // 4-B. AI 비주얼 이미지 생성 엔진 (Gemini 한글->영문 프롬프트 직결 + Imagen 3/4 & Gemini Image 폴백)
  // ─────────────────────────────────────────────────────────────
  var IMAGE_PROMPT_SUFFIX = '16:9 wide aspect ratio, shallow depth of field, clean commercial photography, no text, no letters, no watermark, high resolution';

  function ensureImagePromptSuffix(p) {
    var base = String(p || '').trim()
      .replace(/^["'`]+|["'`]+$/g, '')
      .replace(/,?\s*16:9 wide aspect ratio.*$/i, '')
      .replace(/,?\s*clean commercial photography.*$/i, '')
      .replace(/[,.\s]+$/, '');
    if (!base) base = 'Modern professional studio scene, warm natural lighting, premium commercial aesthetic';
    return base + ', ' + IMAGE_PROMPT_SUFFIX;
  }

  // [실제 Gemini API 직결] 사용자가 입력한 한글 장면 묘사를 100% 충실하게 상업 사진용 영문 프롬프트로 번역·구체화
  // (가짜 템플릿 폴백 절대 없음 — 실패 시 정확한 에러를 그대로 throw)
  function translateKoreanToImagePrompt(koreanText, opts) {
    opts = opts || {};
    var kor = String(koreanText || '').trim();
    if (!kor) {
      return Promise.reject(new Error('한글 장면 묘사를 입력해 주세요.'));
    }
    var cfg = getConfig();
    var apiKey = (opts.apiKey || cfg.apiKey || '').trim();
    var proxyUrl = (opts.proxyUrl || cfg.proxyUrl || '').trim();

    if (!apiKey && !proxyUrl) {
      return Promise.reject(new Error('Gemini API Key가 설정되지 않았습니다. 상단 우측 [🔑 AI 엔진 설정] 버튼을 눌러 Gemini API Key(AIza...)를 먼저 등록해 주세요.'));
    }

    var sysInstruction = [
      'You are a world-class commercial photography director and Imagen prompt engineer.',
      'Your task is to translate and expand the user\'s Korean scene description into a vivid, realistic, high-end commercial photography prompt in English (2 to 3 detailed sentences).',
      'STRICT RULES:',
      '1. Faithfully depict 100% of the exact scene, subjects, facial expressions, emotions, actions, lighting, and environment described by the user in Korean.',
      '2. NEVER mix in unrelated default templates (do NOT add random bright desks, tablets, or upward achievement graphs unless the user explicitly asked for them).',
      '3. When the user mentions Korean people or Korean students (e.g., 한국 학생들), explicitly specify "Korean students" or "Korean people" in an authentic Korean setting.',
      '4. Output ONLY the pure English scene description sentence(s) without quotes, markdown, explanations, or prefixes.'
    ].join('\n');

    return callGemini({
      apiKey: apiKey,
      proxyUrl: proxyUrl,
      temperature: 0.25,
      maxOutputTokens: 350,
      systemInstruction: sysInstruction,
      userText: '다음 한글 장면 지시를 영문 상업 사진 프롬프트로 정확히 번역·구체화해 주세요:\n' + kor
    }).then(function (engRaw) {
      var cleaned = String(engRaw || '').trim().replace(/^["'`]+|["'`]+$/g, '').replace(/\r?\n+/g, ' ').trim();
      if (!cleaned) {
        throw new Error('Gemini API로부터 빈 응답이 반환되었습니다.');
      }
      return ensureImagePromptSuffix(cleaned);
    });
  }

  // 캠페인 주제 맞춤형 에디토리얼 스마트 컬러 테마 자동 매칭
  function detectSmartEditorialTheme(text) {
    var hay = String(text || '').toLowerCase();
    // 1) 식품·농산물·유기농·자연·라이프스타일 → Deep Forest Green & Warm Ivory
    if (/상추|무농약|유기농|농산물|채소|야채|샐러드|과일|농장|산지|직송|새벽배송|식품|식탁|반찬|도시락|베이커리|건강식|자연|플라워|꽃|식물|원두|차|티|다이어트|로컬푸드/i.test(hay)) {
      return { key: 'forest', label: '딥 포레스트 그린 & 웜 아이보리', primary: '#1B3B2B', secondary: '#FAF8F5' };
    }
    // 2) 뷰티·클래스·감성 모임·패션·공방 → Warm Espresso & Soft Sand
    if (/뷰티|화장품|스킨케어|에스테틱|네일|헤어|향수|캔들|도예|공방|요가|필라테스|감성|모임|독서|와인|아트|드로잉|웨딩|패션|코디|쇼핑몰|카페|디저트|브런치/i.test(hay)) {
      return { key: 'espresso', label: '웜 에스프레소 & 소프트 샌드', primary: '#2C221E', secondary: '#FBF9F6' };
    }
    // 3) 강의·지식·비즈니스·금융·교육·의료 → Editorial Charcoal Navy & Pure Cool Gray
    return { key: 'charcoal', label: '에디토리얼 차콜 네이비 & 퓨어 쿨 그레이', primary: '#182232', secondary: '#F6F7F9' };
  }

  // ── V5.3: Zero-Industry-DNA 핵심 유틸 (30자 어절 축약 · 2층 오퍼 분리 · 히어로 슬롯 중복 제거 · 인물 없는 공간 비주얼) ──
  function enforceAdminTitleLimit(rawTitle, maxLen) {
    var limit = Number(maxLen) > 0 ? Number(maxLen) : 30;
    var s = String(rawTitle == null ? '' : rawTitle)
      .replace(/[\r\n]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s) return '';
    var cp = function (str) { return Array.from(String(str || '')).length; };
    var cleanDangling = function (str) {
      var out = String(str || '').replace(/[\s·|—:\-,/(\[]+$/, '').trim();
      var words = out.split(/\s+/).filter(Boolean);
      while (words.length > 1 && /^(?:을|를|은|는|이|가|의|에|에서|으로|로|과|와|및|또는|위한|대한|통한|하는|되는|있는|없는|속|같은|따른|위해|통해)$/.test(words[words.length - 1])) {
        words.pop();
      }
      out = words.join(' ').replace(/[\s·|—:\-,/(\[]+$/, '').trim();
      // 열린 괄호/대괄호 짝 정리
      if ((out.match(/\(/g) || []).length > (out.match(/\)/g) || []).length) {
        out = out.replace(/\([^)]*$/, '').trim();
      }
      if ((out.match(/\[/g) || []).length > (out.match(/\]/g) || []).length) {
        out = out.replace(/\[[^\]]*$/, '').trim();
      }
      return out.replace(/\s+/g, ' ').trim();
    };
    if (cp(s) <= limit) return cleanDangling(s);

    // 1단계: 대괄호 내 부가어 / 괄호 부연 설명 제거
    var cur = s;
    cur = cur.replace(/^\s*\[(?:사전\s*신청|신청|안내|모집|무료\s*신청|선착순\s*모집|전용\s*혜택|전문\s*진단|특별\s*모집|이벤트|무료)\]\s*/g, '').trim();
    if (cp(cur) <= limit) return cleanDangling(cur);

    cur = cur.replace(/\s*\[[^\]]{1,16}\]\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (cp(cur) <= limit) return cleanDangling(cur);

    cur = cur.replace(/\s*\([^)]{1,18}\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (cp(cur) <= limit) return cleanDangling(cur);

    // 2단계: 부수 수식어(사전 신청, 안내, 참여, 전략, 작성법 등)부터 어절 단위로 순차 정리
    var auxPhrases = [
      '사전 신청 안내', '사전신청 안내', '무료 사전 신청', '사전 신청', '사전신청',
      '사전 접수', '신청 안내', '참여 안내', '모집 안내', '무료 신청', '무료 참여',
      '안내', '참여', '접수', '모집', '전략', '작성법', '공략법', '완전정복',
      '총정리', '필독', '특별', '전용', '핵심', '실전', '맞춤', '로드맵', '가이드', '비법', '꿀팁'
    ];
    for (var i = 0; i < auxPhrases.length && cp(cur) > limit; i++) {
      var ph = auxPhrases[i];
      var escaped = ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var reEnd = new RegExp('(?:\\s+|·|\\||—|-)' + escaped + '$');
      var next = cur.replace(reEnd, '').replace(/\s+/g, ' ').trim();
      if (next !== cur && cp(next) >= 8) {
        cur = cleanDangling(next);
        if (cp(cur) <= limit) return cur;
      }
      var reMid = new RegExp('(?:^|\\s+)' + escaped + '(?=\\s+|$)');
      var nextMid = cur.replace(reMid, ' ').replace(/\s+/g, ' ').trim();
      if (nextMid !== cur && cp(nextMid) >= 8) {
        cur = cleanDangling(nextMid);
        if (cp(cur) <= limit) return cur;
      }
    }

    // 3단계: 의미 절 구분자(— / | / · / : / ,) 기준 완결 절 축약
    var clauses = cur.split(/\s*(?:—|\||·|:|,)\s*/).filter(Boolean);
    if (clauses.length > 1) {
      var acc = '';
      for (var c = 0; c < clauses.length; c++) {
        var cand = acc ? (acc + ' · ' + clauses[c]) : clauses[c];
        if (cp(cand) <= limit) acc = cand;
        else break;
      }
      if (acc && cp(acc) >= 8) return cleanDangling(acc);
    }

    // 4단계: 최종 어절 단위 드롭 (절대 글자/음절 중간 절단 금지!)
    var tokens = cur.split(/\s+/).filter(Boolean);
    var picked = [];
    for (var t = 0; t < tokens.length; t++) {
      var candTok = picked.concat(tokens[t]).join(' ');
      if (cp(candTok) <= limit) picked.push(tokens[t]);
      else break;
    }
    var outTok = cleanDangling(picked.join(' '));
    if (outTok && cp(outTok) <= limit) return outTok;

    // 단일 초장문 무공백 토큰인 경우에만 최후의 수단으로 limit 자 이내 유지
    return Array.from(cur).slice(0, limit).join('').trim();
  }

  function stripInternalBackEndMeta(rawText) {
    var s = String(rawText == null ? '' : rawText);
    if (!s) return '';
    return s
      .replace(/[^.\n!?]*(?:유료\s*(?:코칭|강의|컨설팅|프로그램|상품|전환)|후속\s*(?:마케팅\s*)?(?:수주|매출|전환|계약|세일즈)|수익화(?:로|를|에)|내부\s*기획\s*의도|자연스럽게\s*(?:연결|전환|유도)(?:합니다|해요|됩니다|시켜|하도록))[^.\n!?]*[.!?]?/g, '')
      .replace(/자연스럽게\s*(?:연결|전환|유도)(?:합니다|해요|됩니다|합니다\.)/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function deduplicateHeroSlots(eyebrow, title) {
    var eb = String(eyebrow || '').replace(/\s+/g, ' ').trim();
    var tt = String(title || '').trim();
    if (!eb || !tt) return { eyebrow: eb, title: tt };
    // eyebrow의 핵심 명사구 추출 (구분자 · / | 앞 또는 전체)
    var ebParts = eb.split(/\s*[·|\/]\s*/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length >= 4; });
    var flatTitle = tt.replace(/\r\n/g, '\n');
    for (var i = 0; i < ebParts.length; i++) {
      var phrase = ebParts[i];
      var escPhrase = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var leadRe = new RegExp('^' + escPhrase + '(?:\\s*[,·:\\-]?\\s*|\\n+)');
      if (leadRe.test(flatTitle)) {
        var stripped = flatTitle.replace(leadRe, '').replace(/^(?:을|를|은|는|이|가|의|에|에서|으로|로|을\s*위한|를\s*위한)\s+/, '').trim();
        if (Array.from(stripped.replace(/\n/g, '')).length >= 8) {
          return { eyebrow: eb, title: stripped };
        }
      }
      // 2어절 이상 공통 접두 구문 검사 (예: "2027 희망리턴패키지")
      var ebWords = phrase.split(/\s+/).filter(Boolean);
      if (ebWords.length >= 2) {
        var twoWord = ebWords.slice(0, 2).join(' ');
        if (twoWord.length >= 5) {
          var escTwo = twoWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          var twoRe = new RegExp('^' + escTwo + '(?:\\s*[,·:\\-]?\\s*|\\n+)');
          if (twoRe.test(flatTitle)) {
            var stripped2 = flatTitle.replace(twoRe, '').replace(/^(?:을|를|은|는|이|가|의|에|에서|으로|로)\s+/, '').trim();
            if (Array.from(stripped2.replace(/\n/g, '')).length >= 8) {
              return { eyebrow: eb, title: stripped2 };
            }
          }
        }
      }
    }
    return { eyebrow: eb, title: tt };
  }

  function buildSection4SpaceVisualPromptKo(ctx) {
    ctx = ctx || {};
    var hay = [
      ctx.brandName, ctx.subIndustry, ctx.topic, ctx.coreOffer, ctx.landingStyle, ctx.contextText
    ].filter(Boolean).join(' ').toLowerCase();
    var NO_PEOPLE_TAG = '(인물·얼굴 노출 없음 / NO people, NO human faces)';

    if (/카페|커피|베이커리|디저트|식당|음식|요리|반찬|농산물|과일|식품/.test(hay)) {
      return '따뜻한 자연광이 드는 정돈된 원목 테이블 위 깔끔한 세라믹 식기와 계절 오브제가 놓인 감성적인 공간 전경 실사 사진 ' + NO_PEOPLE_TAG;
    }
    if (/뷰티|에스테틱|공방|플라워|향수|캔들|도예|인테리어|스튜디오|필라테스|요가|웰니스/.test(hay)) {
      return '부드러운 자연광이 스며드는 미니멀하고 정돈된 원목 스튜디오 공간과 린넨·세라믹 오브제 실사 사진 ' + NO_PEOPLE_TAG;
    }
    if (/특강|세미나|웨비나|워크숍|포럼|강연|모임|커뮤니티/.test(hay)) {
      return '자연광이 드는 깔끔한 모던 세미나실 전경, 정돈된 원목 테이블 위 노트북과 깔끔한 무지 다이어리·만년필 실사 사진 ' + NO_PEOPLE_TAG;
    }
    if (/쇼핑몰|패션|브랜드|커머스|상품|패키지|선물/.test(hay)) {
      return '따스한 자연광 아래 정갈하게 진열된 미니멀 쇼룸 공간과 감각적인 패키지 오브제 실사 사진 ' + NO_PEOPLE_TAG;
    }
    return '자연광이 드는 깔끔하고 신뢰감 있는 모던 비즈니스 상담 공간, 원목 테이블 위 노트북과 정돈된 무지 다이어리·따뜻한 조명 실사 사진 ' + NO_PEOPLE_TAG;
  }

  // 캠페인 초기 로드시 기본 영문 프롬프트 생성기 (초기 기본값 세팅 전용 · Zero-Industry-DNA)
  function buildEnglishImagePrompt(ctx) {
    ctx = ctx || {};
    var raw = String(ctx.customInstruction || ctx.copyText || '').trim();
    var slotRole = String(ctx.slotRole || 'hero');
    var hay = (raw + ' ' + (ctx.channelName || '') + ' ' + (ctx.title || '')).toLowerCase();

    if (slotRole === 'slot3' || slotRole === 'trust') {
      var spaceSubject = 'Warm sunlit modern South Korean consultation studio interior, tidy natural oak table with a sleek laptop, clean blank notebook, and warm architectural lighting, editorial architectural photography, NO people, NO human faces, NO portraits';
      if (/카페|커피|베이커리|식당|음식|식품|농산물|과일/i.test(hay)) {
        spaceSubject = 'Warm sunlit modern South Korean artisan table with handcrafted ceramic vessels, warm linen texture, and natural morning light, editorial still life photography, NO people, NO human faces';
      } else if (/뷰티|공방|플라워|필라테스|요가|스튜디오|인테리어/i.test(hay)) {
        spaceSubject = 'Calm sunlit modern South Korean wood-toned studio space with natural linen, stone textures, and soft botanical shadows, editorial interior photography, NO people, NO human faces';
      }
      return ensureImagePromptSuffix(spaceSubject);
    }

    var subject = 'Modern editorial South Korean workspace and lifestyle scene, warm natural window sunlight, clean balanced composition';
    if (/상추|무농약|유기농|샐러드|채소|야채|농산물|농장|산지|직송/i.test(hay)) {
      subject = 'Freshly harvested dewy organic green vegetables on a warm wooden table in soft morning sunlight, editorial food photography';
    } else if (/식품|과일|반찬|도시락|베이커리|건강식|빵|디저트/i.test(hay)) {
      subject = 'Artisan fresh Korean gourmet food plated beautifully on ceramic dishware over a warm linen table in soft natural daylight, editorial food photography';
    } else if (/유튜브|지식창업|웨비나|특강|세미나|브랜딩|마케팅|컨설팅|사업계획서|창업|법인|세무|법무|노무/i.test(hay)) {
      subject = 'Bright modern South Korean business seminar and advisory space with warm oak desk, sleek laptop, blank notebook, and natural morning sunlight, refined editorial photography';
    } else if (/뷰티|화장품|스킨케어|향수|캔들|도예|공방|요가|필라테스/i.test(hay)) {
      subject = 'Minimalist luxury beauty and wellness editorial still life with natural stone textures, warm linen, and soft golden hour shadows';
    } else if (/카페|매장|식당|음료|쿠폰|멤버십|원두/i.test(hay)) {
      subject = 'Cozy specialty coffee shop counter with artisan latte art, warm ambient pendant lights, and natural wooden textures';
    } else if (/쇼핑몰|패션|신상|코디|옷장|라이프스타일|화보|커머스/i.test(hay)) {
      subject = 'Minimalist luxury showroom with curated seasonal items on a sleek display, soft studio lighting, editorial lookbook aesthetic';
    }

    var roleDesc = '';
    if (slotRole === 'thumb') {
      roleDesc = 'hero thumbnail key visual, strong focal point, rich editorial contrast';
    } else if (slotRole === 'slot1' || slotRole === 'hero') {
      roleDesc = 'wide hero banner photography, inspiring main subject';
    } else if (slotRole === 'slot2' || slotRole === 'solution') {
      roleDesc = 'tangible checklist and practical preparation editorial scene, refined styling';
    }

    if (raw && !/[\uAC00-\uD7A3]/.test(raw) && raw.length >= 15) {
      return ensureImagePromptSuffix(raw);
    }

    return ensureImagePromptSuffix(subject + (roleDesc ? ', ' + roleDesc : ''));
  }

  function callImagenEndpoint(apiKey, modelName, promptText, aspectRatio) {
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelName) + ':predict?key=' + encodeURIComponent(apiKey);
    var body = {
      instances: [{ prompt: promptText }],
      parameters: {
        sampleCount: 1,
        aspectRatio: aspectRatio || '16:9'
      }
    };
    var fetchOpts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    };
    if (opts.signal) {
      if (opts.signal.aborted) {
        var preAbort = new Error('USER_ABORTED');
        preAbort.name = 'AbortError';
        preAbort.code = 'USER_ABORTED';
        return Promise.reject(preAbort);
      }
      fetchOpts.signal = opts.signal;
    }

    return fetch(url, fetchOpts).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok || data.error) {
          throw new Error((data && data.error && data.error.message) || (modelName + ' HTTP ' + res.status));
        }
        var pred = (data.predictions && data.predictions[0]) || (data.generatedImages && data.generatedImages[0]);
        var b64 = pred && (
          pred.bytesBase64Encoded ||
          (pred.image && (pred.image.bytesBase64Encoded || pred.image.imageBytes))
        );
        if (!b64) throw new Error(modelName + ' 응답에 이미지 데이터(bytesBase64Encoded)가 없습니다.');
        var mime = (pred && (pred.mimeType || (pred.image && pred.image.mimeType))) || 'image/png';
        return 'data:' + mime + ';base64,' + b64;
      });
    });
  }

  function callGeminiImageModel(apiKey, modelName, promptText) {
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelName) + ':generateContent?key=' + encodeURIComponent(apiKey);
    var body = {
      contents: [{
        parts: [{ text: 'Generate a high-resolution commercial photograph: ' + promptText }]
      }],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE']
      }
    };
    var fetchOpts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    };
    if (opts.signal) {
      if (opts.signal.aborted) {
        var preAbort = new Error('USER_ABORTED');
        preAbort.name = 'AbortError';
        preAbort.code = 'USER_ABORTED';
        return Promise.reject(preAbort);
      }
      fetchOpts.signal = opts.signal;
    }

    return fetch(url, fetchOpts).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok || data.error) {
          throw new Error((data && data.error && data.error.message) || (modelName + ' HTTP ' + res.status));
        }
        var cands = data.candidates || [];
        for (var c = 0; c < cands.length; c++) {
          var parts = (cands[c].content && cands[c].content.parts) || [];
          for (var i = 0; i < parts.length; i++) {
            var inl = parts[i].inlineData || parts[i].inline_data;
            if (inl && inl.data) {
              var mime = inl.mimeType || inl.mime_type || 'image/png';
              return 'data:' + mime + ';base64,' + inl.data;
            }
          }
        }
        throw new Error(modelName + ' 응답에 inlineData 이미지가 없습니다.');
      });
    });
  }

  function generateImage(promptOrInstruction, opts) {
    opts = opts || {};
    if (global && (global.__GMT_MOCK_AI === true || global.__GMT_FAST_CHAT === true) && !opts.forceLive) {
      var mockImgErr = new Error('LOCAL_TEST_GUARD: 테스트 모드에서는 실서버 이미지 API 호출이 차단됩니다.');
      mockImgErr.code = 'LOCAL_TEST_GUARD';
      return Promise.reject(mockImgErr);
    }
    var cfg = getConfig();
    var apiKey = (opts.apiKey || cfg.apiKey || '').trim();
    var proxyUrl = (opts.proxyUrl || cfg.proxyUrl || '').trim();
    var targetW = opts.width || 888;
    var targetH = opts.height || 500;
    var aspectRatio = opts.aspectRatio || '16:9';

    if (!apiKey && !proxyUrl) {
      return Promise.reject(new Error('Gemini API Key가 설정되지 않았습니다. 상단 우측 [🔑 AI 엔진 설정]에서 API 키(AIza...)를 먼저 등록해 주세요.'));
    }

    var rawInput = String(promptOrInstruction || '').trim();
    var hasKorean = /[\uAC00-\uD7A3]/.test(rawInput);

    // 1단계: 한글 지시어가 포함되어 있으면 실제 Gemini API로 영문 프롬프트 변환을 먼저 수행
    var promptPromise = hasKorean
      ? translateKoreanToImagePrompt(rawInput, { apiKey: apiKey, proxyUrl: proxyUrl })
      : Promise.resolve(ensureImagePromptSuffix(rawInput));

    function finalizeDataUrl(rawDataUrl, usedPrompt, engineUsed) {
      if (global.ImageCapturer && typeof global.ImageCapturer.normalizeToCoverDataUrl === 'function') {
        return global.ImageCapturer.normalizeToCoverDataUrl(rawDataUrl, targetW, targetH, 0.85)
          .then(function (normUrl) {
            return { dataUrl: normUrl, prompt: usedPrompt, engine: engineUsed };
          })
          .catch(function () {
            return { dataUrl: rawDataUrl, prompt: usedPrompt, engine: engineUsed };
          });
      }
      return Promise.resolve({ dataUrl: rawDataUrl, prompt: usedPrompt, engine: engineUsed });
    }

    return promptPromise.then(function (finalPrompt) {
      if (typeof opts.onPromptResolved === 'function') {
        try { opts.onPromptResolved(finalPrompt); } catch (e) {}
      }
      if (apiKey) {
        var errors = [];
        // 1차: imagen-4.0-generate-001:predict -> 2차: imagen-3.0-generate-002:predict
        // 3차(종료/404 시): GET /v1beta/models 실시간 조회로 활성 imagen-4*, imagen-3*, 이미지 지원 gemini-* 모델 순차 탐색 호출
        return callImagenEndpoint(apiKey, 'imagen-4.0-generate-001', finalPrompt, aspectRatio)
          .then(function (dUrl) { return finalizeDataUrl(dUrl, finalPrompt, 'imagen-4.0-generate-001'); })
          .catch(function (e1) {
            errors.push('imagen-4.0-generate-001: ' + e1.message);
            return callImagenEndpoint(apiKey, 'imagen-3.0-generate-002', finalPrompt, aspectRatio)
              .then(function (dUrl) { return finalizeDataUrl(dUrl, finalPrompt, 'imagen-3.0-generate-002'); });
          })
          .catch(function (e2) {
            errors.push('imagen-3.0-generate-002: ' + e2.message);
            return discoverActiveModels(apiKey).then(function (disc) {
              var queue = [];
              (disc.imagenModels || []).forEach(function (m) {
                if (m !== 'imagen-4.0-generate-001' && m !== 'imagen-3.0-generate-002') {
                  queue.push({ type: 'imagen', id: m });
                }
              });
              (disc.geminiImageModels || []).forEach(function (m) {
                queue.push({ type: 'gemini', id: m });
              });
              if (!queue.length) {
                queue.push({ type: 'gemini', id: DEFAULT_MODEL });
              }
              var qIdx = 0;
              function nextCandidate() {
                if (qIdx >= queue.length || qIdx >= 5) {
                  throw new Error(errors.join(' | '));
                }
                var cand = queue[qIdx++];
                var p = cand.type === 'imagen'
                  ? callImagenEndpoint(apiKey, cand.id, finalPrompt, aspectRatio)
                  : callGeminiImageModel(apiKey, cand.id, finalPrompt);
                return p.then(function (dUrl) {
                  return finalizeDataUrl(dUrl, finalPrompt, cand.id);
                }).catch(function (errCand) {
                  errors.push(cand.id + ': ' + errCand.message);
                  return nextCandidate();
                });
              }
              return nextCandidate();
            });
          });
      }
      if (isLiveAiBlockedForTest(opts)) {
        var guardImgErr = new Error('LOCAL_TEST_GUARD: 로컬 테스트 환경에서는 실서버 이미지 프록시 호출이 차단됩니다.');
        guardImgErr.code = 'LOCAL_TEST_GUARD';
        return Promise.reject(guardImgErr);
      }
      return fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'generate_image',
          prompt: finalPrompt,
          aspectRatio: aspectRatio,
          billingTrack: 'PAID_PRODUCTION',
          source: 'control_tower'
        })
      }).then(function (res) {
        if (!res.ok) throw new Error('프록시 이미지 생성 오류 HTTP ' + res.status);
        return res.json();
      }).then(function (data) {
        if (!data || !data.dataUrl) throw new Error((data && data.error) || '프록시 이미지 응답 없음');
        return finalizeDataUrl(data.dataUrl, finalPrompt, data.engine || 'backend-proxy').then(function (out) {
          out.billingTrack = data.billingTrack || 'PAID_PRODUCTION';
          if (data.costUsd !== undefined) out.costUsd = data.costUsd;
          if (data.costKrw !== undefined) out.costKrw = data.costKrw;
          return out;
        });
      });
    });
  }

  // ─────────────────────────────────────────────────────────────
  // 5. 기존 RagInterviewEngine 클래스 (하위 호환 100% 유지)
  // ─────────────────────────────────────────────────────────────
  function RagInterviewEngine(options) {
    options = options || {};
    this.knowledgeCartridge = options.knowledgeCartridge || [];
    this.interviewSteps = options.interviewSteps || [];
    this.proxyUrl = options.proxyUrl || '';
    this.onMessage = options.onMessage || function () {};
    this.onStateChange = options.onStateChange || function () {};
    this.onComplete = options.onComplete || function () {};

    this.state = {
      phase: 'IDLE',
      stepIndex: 0,
      answers: {},
      pendingStepIndex: 0,
      conversationHistory: [],
      isProcessing: false
    };
    this._systemPrompt = null;
  }

  RagInterviewEngine.prototype.init = function () {
    this.state.phase = 'INTERVIEW';
    this.state.stepIndex = 0;
    this.state.answers = {};
    this.state.conversationHistory = [];
    this._systemPrompt = this._buildSystemPrompt();
    this._askCurrentStep();
    this.onStateChange(this.state);
  };

  RagInterviewEngine.prototype.sendUserMessage = function (userText) {
    if (this.state.isProcessing || !String(userText || '').trim()) return;
    this.state.isProcessing = true;
    this.onMessage('user', userText);
    this.state.conversationHistory.push({ role: 'user', parts: [{ text: userText }] });
    var self = this;

    if (this._detectQuestionIntent(userText) && this.state.phase === 'INTERVIEW') {
      this.state.pendingStepIndex = this.state.stepIndex;
      this.state.phase = 'QA_MODE';
      this.onStateChange(this.state);

      this._callProxy(userText, 'QA').then(function (answer) {
        self.onMessage('model', answer);
        self.state.conversationHistory.push({ role: 'model', parts: [{ text: answer }] });
        setTimeout(function () {
          self.state.phase = 'INTERVIEW';
          self.state.stepIndex = self.state.pendingStepIndex;
          self.onStateChange(self.state);
          self._askCurrentStep();
          self.state.isProcessing = false;
        }, 400);
      }).catch(function (err) {
        var fallback = searchKnowledge(userText, self.knowledgeCartridge);
        self.onMessage('model', fallback || ('답변 생성 중 안내: ' + err.message));
        self.state.phase = 'INTERVIEW';
        self.state.isProcessing = false;
      });
      return;
    }

    var currentStep = this.interviewSteps[this.state.stepIndex];
    if (currentStep) {
      this._processAnswer(currentStep, userText).then(function (aiReply) {
        if (aiReply) {
          self.onMessage('model', aiReply);
          self.state.conversationHistory.push({ role: 'model', parts: [{ text: aiReply }] });
        }
        self.state.stepIndex++;
        if (self.state.stepIndex >= self.interviewSteps.length) {
          self.state.phase = 'COMPLETE';
          self.onStateChange(self.state);
          self.onComplete(self.state.answers);
        } else {
          self.state.phase = 'INTERVIEW';
          self.onStateChange(self.state);
          self._askCurrentStep();
        }
        self.state.isProcessing = false;
      });
    } else {
      this.state.isProcessing = false;
    }
  };

  RagInterviewEngine.prototype._detectQuestionIntent = function (text) {
    return detectQuestionIntent(text);
  };

  RagInterviewEngine.prototype._askCurrentStep = function () {
    var step = this.interviewSteps[this.state.stepIndex];
    if (!step) return;
    var message = step.question;
    if (step.options && step.options.length > 0) {
      message += '\n\n' + step.options.map(function (opt, i) { return (i + 1) + ') ' + opt; }).join('\n');
    }
    this.onMessage('model', message, step.renderType || 'TEXT', step.options || []);
    this.state.conversationHistory.push({ role: 'model', parts: [{ text: message }] });
  };

  RagInterviewEngine.prototype._processAnswer = function (step, userText) {
    this.state.answers[step.key] = userText;
    if (step.requiresAI) return this._callProxy(userText, 'PROCESS_ANSWER', step);
    if (step.confirmMessage) return Promise.resolve(step.confirmMessage.replace('{{answer}}', userText));
    return Promise.resolve(null);
  };

  RagInterviewEngine.prototype._callProxy = function (userText, mode) {
    return callGemini({
      proxyUrl: this.proxyUrl,
      mode: mode,
      userText: userText,
      systemInstruction: this._systemPrompt,
      contents: this.state.conversationHistory.slice(-10)
    });
  };

  RagInterviewEngine.prototype._buildSystemPrompt = function () {
    var knowledgeText = (this.knowledgeCartridge || []).map(function (item) {
      return '[' + (item.topic || item.category || '지식') + ']\n' + (item.content || '');
    }).join('\n\n');
    return '당신은 고마워톡 전문 AI 마케팅 기획자이자 상담 컨설턴트입니다.\n=== 지식 베이스 ===\n' + knowledgeText;
  };

  RagInterviewEngine.prototype.reset = function () {
    this.state = { phase: 'IDLE', stepIndex: 0, answers: {}, pendingStepIndex: 0, conversationHistory: [], isProcessing: false };
    this._systemPrompt = null;
    this.onStateChange(this.state);
  };

  RagInterviewEngine.prototype.getAnswers = function () { return Object.assign({}, this.state.answers); };
  RagInterviewEngine.prototype.getProgress = function () {
    if (!this.interviewSteps || !this.interviewSteps.length) return 0;
    return Math.min(this.state.stepIndex / this.interviewSteps.length, 1.0);
  };

  // ─────────────────────────────────────────────────────────────
  // 6. 토스(Toss)식 '8단계 1문 1답 스무고개' 파트너 인터뷰 엔진 (모바일 파트너 챗봇 전용)
  //    - 응답 JSON: { replyText, currentStep, singleTopicOptions: [], isReadyForSummary }
  //    - 파트너 모드: Backend_Proxy.gs(action:"chat", 파트너 토큰 필수)만 사용 → API 키 서버 은닉
  //    - 관리자 모드: localStorage Gemini API Key 직결 (키 없으면 오프라인 시뮬레이션)
  // ─────────────────────────────────────────────────────────────
  var TOSS = {};
  var TOSS_TEMPLATE_ID = 'f5af8a838d06a71e678e565a513d34a61ffa7b1c';
  var TOSS_BANNED_LIT = '\uB274\uC2A4\uB808\uD130';

  TOSS.MAX_REPLY = 110;
  TOSS.MAX_OPTION = 22;
  TOSS.TOTAL_STEPS = 8;
  TOSS.STEPS = [
    { n: 1, key: 'topic',  label: '핵심 주제',     q: '이번에 어떤 클래스·상품·모임을 알리고 싶으신가요?' },
    { n: 2, key: 'target', label: '핵심 타겟',     q: '주로 어떤 분들이 신청하면 가장 좋을까요?' },
    { n: 3, key: 'tone',   label: '언어와 말투',   q: '안내 페이지와 카톡 문구는 어떤 언어·분위기로 적을까요?' },
    { n: 4, key: 'pain',   label: '고객 고민',     q: '그분들이 평소 가장 답답해하거나 고민하는 점은 무엇인가요?' },
    { n: 5, key: 'gift',   label: '첫 무료 혜택',  q: '카카오로 신청하면 첫 카톡으로 바로 보내드릴 무료 자료나 혜택은 무엇으로 할까요?' },
    { n: 6, key: 'proof',  label: '신뢰 강점',     q: '고객이 믿고 신청할 수 있게 자랑할 만한 경력이나 성과 숫자가 있나요?' },
    { n: 7, key: 'form',   label: '신청 질문',     q: '신청할 때 고객에게 꼭 물어보고 싶은 질문을 골라 주세요. (1~2개)' },
    { n: 8, key: 'flow',   label: '이후 카톡 소식', q: '첫 선물을 보낸 뒤에는 어떤 흐름으로 카톡 소식을 이어갈까요?' }
  ];

  // 내부 전문용어 → 일상 언어 치환 (파트너 화면 노출 전 최종 방어막)
  var TOSS_JARGON = [
    [/1\s*회차\s*알림톡/g, '첫 무료 선물 카톡'],
    [/미끼\s*(자료|상품|혜택)?/g, '첫 무료 선물'],
    [/뜰채\s*분기?/g, '맞춤 안내'],
    [/\d+\s*번\s*트랙/g, '맞춤 방식'],
    [/청사진/g, '기획 요약'],
    [/제로\s*베이스/g, '맞춤'],
    [/웹진\s*앵커/g, '소식 페이지 바로가기'],
    [/앵커/g, '바로가기'],
    [new RegExp(TOSS_BANNED_LIT, 'g'), '정기 소식']
  ];

  function tCp(s) { return Array.from(typeof s === 'object' && s !== null ? toCleanDisplayText(s, '') : String(s == null ? '' : s)); }
  function tLen(s) { return tCp(s).length; }
  function tFirst(s, n) {
    var a = tCp(toCleanDisplayText(s, ''));
    return a.length > n ? a.slice(0, n).join('') : a.join('');
  }

  TOSS.cleanJargon = function (text) {
    var t = (typeof text === 'object' && text !== null) ? toCleanDisplayText(text, '') : String(text == null ? '' : text).replace(/\[object Object\]/g, '');
    TOSS_JARGON.forEach(function (r) { t = t.replace(r[0], r[1]); });
    return t;
  };

  // 카카오 전화번호(+82 10-1234-5678 / +82 1012345678 / 010-1234-5678) → 숫자만 01012345678
  TOSS.normalizePhone = function (raw) {
    var s = String(raw == null ? '' : raw).trim();
    var d = s.replace(/[^0-9]/g, '');
    if (!d) return '';
    if (/^\+?\s*82/.test(s)) d = d.slice(2);
    if (d.charAt(0) !== '0') d = '0' + d;
    return d;
  };

  // **강조** 마크다운을 날것의 별표 없이 <strong> HTML로 안전 변환
  TOSS.toHtml = function (text) {
    var s = String(text == null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    s = s.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*+/g, '').replace(/`+/g, '').replace(/^#+\s*/gm, '');
    return s.replace(/\r?\n/g, '<br>');
  };

  // 공백 포함 110자 이내 강제 (문장 경계 우선 절단)
  TOSS.clampReply = function (text, max) {
    max = max || TOSS.MAX_REPLY;
    var t = TOSS.cleanJargon(String(text == null ? '' : text)).replace(/\r?\n{2,}/g, '\n').trim();
    if (tLen(t.replace(/\*\*/g, '')) <= max) return t;
    var plain = t.replace(/\*\*/g, '');
    var chars = tCp(plain);
    var cut = chars.slice(0, max).join('');
    var idx = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '), cut.lastIndexOf('요. '), cut.lastIndexOf('요? '));
    if (idx > max * 0.45) cut = cut.slice(0, idx + 1);
    else cut = tCp(cut).slice(0, max - 1).join('') + '…';
    return cut.trim();
  };

  TOSS.defaultOptions = function (step, answers) {
    answers = answers || {};
    var topic = String(answers[1] || '');
    var foreign = /외국인|k-?pop|케이팝|한국어|korean|유학/i.test(topic + ' ' + String(answers[2] || ''));
    switch (Number(step)) {
      case 1: return ['온라인 클래스·강의', '오프라인 모임·행사', '상품·서비스 소개', '무료 상담·진단'];
      case 2:
        if (foreign) return ['한국어 입문 외국인', 'K-POP 팬 학습자', '유학·취업 준비생', '한국 문화 관심자'];
        if (/학원|수학|영어|입시|학생|과외|공부/.test(topic)) return ['초등 학부모', '중·고등 학부모', '직접 공부할 학생', '성인 학습자'];
        return ['20~30대 직장인', '육아 중인 부모님', '창업을 준비하는 분', '자기계발에 관심 많은 분'];
      case 3:
        if (foreign || /외국인|영어/.test(String(answers[2] || ''))) return ['한국어와 영어 함께', '한국어로만', '영어 위주로', '일본어도 함께'];
        return ['친근하고 다정하게', '전문적이고 믿음직하게', '열정적이고 에너지 있게', '간결하고 담백하게'];
      case 4: return ['시간이 부족해요', '어디서 시작할지 몰라요', '혼자서는 꾸준히 못 해요', '비용이 부담돼요'];
      case 5: return ['핵심 요약 PDF 자료', '일정·오시는 길 안내', '체크리스트·워크시트', '신청 내역·안내 링크'];
      case 6: return ['경력 5년 이상', '누적 수강생·고객 수', '실제 후기·성과 사례', '자격증·수상 경력'];
      case 7: return ['현재 수준은 어느 정도세요?', '가장 궁금한 점은 뭔가요?', '신청 목적이 무엇인가요?', '선호하는 시간대는요?'];
      case 8: return ['정기 연재 (매주 소식)', '3~7일 챌린지', '행사 전 일정 안내', '쿠폰·혜택 발송'];
      default: return [];
    }
  };

  // 선택지: 3~4개, 각 22자 이내, 별표·전문용어 제거. 부족하면 단계별 기본 선택지로 보충
  TOSS.cleanOptions = function (arr, step, answers) {
    var out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (o) {
      var s = (o && typeof o === 'object') ? (o.label || o.text || '') : o;
      s = TOSS.cleanJargon(String(s == null ? '' : s)).replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
      if (!s) return;
      if (tLen(s) > TOSS.MAX_OPTION) s = tCp(s).slice(0, TOSS.MAX_OPTION).join('');
      if (out.indexOf(s) === -1) out.push(s);
    });
    out = out.slice(0, 4);
    if (out.length < 3 && Number(step) >= 1 && Number(step) <= 8) {
      TOSS.defaultOptions(step, answers).forEach(function (d) {
        if (out.length < 4 && out.indexOf(d) === -1) out.push(d);
      });
    }
    return out.slice(0, 4);
  };

  TOSS.buildSystemPrompt = function () {
    var jargonList = ['1회차 알림톡', '미끼 자료', '뜰채 분기', '3번 트랙', '청사진', '제로베이스', '웹진 앵커', TOSS_BANNED_LIT].join(', ');
    return [
      '당신은 고마워톡 파트너님이 카카오 신청 캠페인을 만들 수 있도록 돕는 다정한 마케팅 도우미입니다.',
      '토스 앱처럼 "한 번에 질문 딱 하나"만 묻는 8단계 스무고개로 진행합니다.',
      '',
      '[절대 대화 수칙]',
      'A. replyText는 인사치레·앞선 답변 복창 없이 공백 포함 110자 이내(모바일 2~3줄)로 아주 짧고 다정한 존댓말로 쓰세요.',
      'B. 한 턴에는 오직 1개의 질문만 하세요. 두 가지를 한꺼번에 묻지 마세요. ("~와 ~는 어떻게 할까요?" 금지)',
      'C. 내부 전문용어(' + jargonList + ')를 파트너에게 절대 쓰지 마세요. "첫 무료 선물", "신청할 때 물어볼 질문", "이후 카톡 소식" 같은 일상 언어만 쓰세요.',
      'D. singleTopicOptions에는 "현재 질문 하나"에만 해당하는 짧고 직관적인 선택지 3~4개(각 22자 이내, 마침표·말줄임 없이)만 넣으세요. 다른 주제를 섞지 마세요.',
      'E. 마크다운 별표는 핵심 단어 강조용 **굵게**만 최소로 쓰고, 목록·제목 기호는 쓰지 마세요.',
      '',
      '[8단계 질문 순서]',
      'Step 1 핵심 주제: 이번에 어떤 클래스·상품·모임을 알리고 싶으신가요?',
      'Step 2 핵심 타겟: 주로 어떤 분들이 신청하면 가장 좋을까요? (Step 1 답변에 딱 맞는 타겟 3~4개를 선택지로)',
      'Step 3 언어와 말투: 안내 페이지와 카톡 문구는 어떤 언어·분위기로 적을까요? (외국인 대상이면 "한국어와 영어 함께" 등 언어 선택지, 내국인이면 친근함/전문성/열정 등 말투 선택지)',
      'Step 4 고객 고민: 그분들이 평소 가장 답답해하거나 고민하는 점은 무엇인가요? (주제·타겟에 맞춘 고민 선택지)',
      'Step 5 첫 무료 혜택: 카카오 1초 신청 직후 첫 카톡으로 바로 보내드릴 무료 자료나 혜택은 무엇으로 할까요?',
      'Step 6 신뢰 강점: 고객이 믿고 신청할 수 있게 자랑할 만한 경력·강점·성과 숫자가 있나요?',
      'Step 7 신청 질문: 신청할 때 고객에게 물어보고 싶은 객관식 질문을 골라 주세요. (1~2개 복수 선택 가능 — 선택지는 "물어볼 질문" 후보 3~4개)',
      'Step 8 이후 카톡 소식: 첫 선물 뒤에는 어떤 흐름(정기 연재 / 며칠 챌린지 / 행사 전 안내 / 쿠폰 발송 등)으로 카톡 소식을 이어갈까요?',
      '',
      '[매 턴 판단 규칙] 입력에는 pendingStep(P: 방금 물어본 질문 번호)과 파트너의 방금 메시지가 주어집니다.',
      '1) 메시지가 P번 질문에 대한 답이면: 짧게 받아주고 다음 질문(P+1)을 던지세요. currentStep=P+1. 단, P가 8이면 질문 대신 "정리해 드릴게요" 정도로 마무리하고 isReadyForSummary=true, currentStep=8, singleTopicOptions=[].',
      '2) 메시지가 고마워톡 기능·요금·규정에 대한 질문이면: [참고 지식]으로 1문장 이내로 쉽게 답한 뒤 같은 질문 P를 다시 짧게 묻고 currentStep=P.',
      '3) 메시지가 앞선 답을 고치는 말이면: 반영했다고 짧게 말하고 같은 질문 P를 다시 묻고 currentStep=P.',
      '4) 답이 모호하면: 같은 질문 P를 더 쉬운 말로 다시 묻고 currentStep=P.',
      '파트너가 선택지 버튼을 눌러 보낸 메시지(isButtonAnswer=true)는 반드시 규칙 1의 답으로 처리하세요.',
      '',
      '[출력] 아래 JSON 객체만 출력하세요. (설명·코드블록 금지)',
      '{"replyText":"110자 이내 말풍선","currentStep":1,"singleTopicOptions":["선택지1","선택지2","선택지3"],"isReadyForSummary":false}'
    ].join('\n');
  };

  TOSS.formatAnswers = function (answers) {
    return TOSS.STEPS.map(function (s) {
      var cleanVal = answers ? toCleanDisplayText(answers[s.n], '') : '';
      return cleanVal ? ('Step ' + s.n + ' ' + s.label + ': ' + cleanVal) : null;
    }).filter(Boolean).join('\n') || '(아직 받은 답 없음)';
  };

  TOSS.buildTurnPrompt = function (ctx) {
    var know = '';
    if (detectQuestionIntent(ctx.userText) || /알림톡|친구톡|캐러셀|요금|플랜|규정|고마워톡/.test(String(ctx.userText || ''))) {
      var k = searchKnowledge(ctx.userText, global.GomawartalkManual || global.GOMAWARTALK_MANUAL || []);
      if (k) know = String(k).slice(0, 700);
    }
    return [
      '[파트너] ' + (ctx.partnerName || '파트너님'),
      '[지금까지 받은 답]',
      TOSS.formatAnswers(ctx.answers),
      '',
      'pendingStep(P) = ' + ctx.pendingStep,
      'AI가 방금 한 질문: "' + String(ctx.lastQuestion || '') + '"',
      'isButtonAnswer = ' + (ctx.isButtonAnswer ? 'true' : 'false'),
      '[파트너의 방금 메시지]',
      String(ctx.userText || ''),
      know ? ('\n[참고 지식]\n' + know) : '',
      '\n위 규칙대로 JSON 객체만 출력하세요.'
    ].join('\n');
  };

  TOSS.postProxy = function (url, body, opts) {
    opts = opts || {};
    var u = String(url || '').trim();
    if (!u) return Promise.reject(new Error('서버 연결 주소(BACKEND_PROXY_URL)가 설정되지 않았어요.'));
    var act = body && body.action ? String(body.action) : '';
    if ((act === 'chat' || act === 'generate_image' || act === 'pinpoint_edit') && isLiveAiBlockedForTest(opts)) {
      var guardErr = new Error('LOCAL_TEST_GUARD: 로컬/자동화 테스트 환경에서는 실서버 유료 API(' + act + ') 호출이 차단됩니다.');
      guardErr.code = 'LOCAL_TEST_GUARD';
      return Promise.reject(guardErr);
    }
    var timeoutMs = Number(opts.timeoutMs) || 25000;
    var timeoutReason = opts.timeoutReason || ((act === 'verifyUserAndQuota' || act === 'list_partner_campaigns') ? 'AUTH_TIMEOUT' : 'REQUEST_TIMEOUT');
    var extSignal = opts.signal || null;
    if (extSignal && extSignal.aborted) {
      var preReason = extSignal.reason;
      var preIsAuthTimeout = !!(preReason && (preReason.code === 'AUTH_TIMEOUT' || preReason.message === 'AUTH_TIMEOUT'));
      var preAb = new Error(preIsAuthTimeout ? 'AUTH_TIMEOUT' : 'USER_ABORTED');
      preAb.name = 'AbortError';
      preAb.code = preIsAuthTimeout ? 'AUTH_TIMEOUT' : 'USER_ABORTED';
      return Promise.reject(preAb);
    }
    var controller = (typeof AbortController === 'function') ? new AbortController() : null;
    var timedOutByProxy = false;
    var timer = controller ? setTimeout(function () {
      timedOutByProxy = true;
      try {
        var abReason = new Error(timeoutReason);
        abReason.name = 'AbortError';
        abReason.code = timeoutReason;
        controller.abort(abReason);
      } catch (e) {
        try { controller.abort(); } catch (e2) {}
      }
    }, timeoutMs) : null;
    var onExtAbort = null;
    if (extSignal && controller && typeof extSignal.addEventListener === 'function') {
      onExtAbort = function () {
        try { controller.abort(extSignal.reason); } catch (e) { try { controller.abort(); } catch (e2) {} }
      };
      extSignal.addEventListener('abort', onExtAbort, { once: true });
    }
    var cleanupAbort = function () {
      if (timer) { clearTimeout(timer); timer = null; }
      if (extSignal && onExtAbort && typeof extSignal.removeEventListener === 'function') {
        try { extSignal.removeEventListener('abort', onExtAbort); } catch (e) {}
      }
    };
    var fetchOpts = {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // Apps Script CORS 사전요청(preflight) 회피
      body: JSON.stringify(body)
    };
    if (controller) fetchOpts.signal = controller.signal;
    else if (extSignal) fetchOpts.signal = extSignal;
    return fetch(u, fetchOpts).then(function (res) {
      cleanupAbort();
      if (!res.ok) throw new Error('서버 응답 오류 (HTTP ' + res.status + ')');
      return res.json();
    }).then(function (data) {
      if (data && data.error && !opts.allowErrorPayload && !data.quotaExceeded) {
        var e = new Error(data.error);
        e.code = data.code || '';
        e.circuitBlocked = !!data.circuitBlocked;
        e.dailyFreeLimitExceeded = !!data.dailyFreeLimitExceeded;
        e.data = data;
        throw e;
      }
      return data;
    }).catch(function (err) {
      cleanupAbort();
      if (timedOutByProxy) {
        var toErr = new Error(timeoutReason);
        toErr.name = 'AbortError';
        toErr.code = timeoutReason;
        throw toErr;
      }
      if (extSignal && extSignal.aborted) {
        var extReason = extSignal.reason;
        var isExtAuthTimeout = !!(extReason && (extReason.code === 'AUTH_TIMEOUT' || extReason.message === 'AUTH_TIMEOUT'));
        var userAb = new Error(isExtAuthTimeout ? 'AUTH_TIMEOUT' : 'USER_ABORTED');
        userAb.name = 'AbortError';
        userAb.code = isExtAuthTimeout ? 'AUTH_TIMEOUT' : 'USER_ABORTED';
        throw userAb;
      }
      throw err;
    });
  };

  TOSS.reportIssue = function (proxyUrl, payload) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'report_issue' }, payload || {}), {
      allowErrorPayload: true,
      timeoutMs: 15000
    });
  };

  TOSS.getBillingStats = function (proxyUrl) {
    return TOSS.postProxy(proxyUrl, { action: 'get_billing_stats' }, {
      allowErrorPayload: true,
      timeoutMs: 15000
    });
  };

  TOSS.setBillingConfig = function (proxyUrl, configPayload) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'set_billing_config' }, configPayload || {}), {
      allowErrorPayload: true,
      timeoutMs: 15000
    });
  };

  TOSS.logBlockedFreeVisitor = function (proxyUrl, payload) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'log_blocked_free_visitor' }, payload || {}), {
      allowErrorPayload: true,
      timeoutMs: 10000
    });
  };

  TOSS.checkQuota = function (proxyUrl, payload) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'checkQuota' }, payload || {}), {
      allowErrorPayload: true,
      timeoutMs: 10000
    });
  };

  TOSS.recordClientImageUsage = function (proxyUrl, payload) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'record_client_image_usage' }, payload || {}), {
      allowErrorPayload: true,
      timeoutMs: 10000
    });
  };

  // AI 호출 라우터: admin → 로컬 Gemini 키 직결(없으면 Proxy 자동 폴백) / partner → Backend_Proxy 경유
  TOSS.callAI = function (o) {
    o = o || {};
    if (isLiveAiBlockedForTest(o)) {
      var testErr = new Error('LOCAL_TEST_GUARD: 로컬/자동화 테스트 환경에서는 실서버 유료 API 호출이 차단됩니다.');
      testErr.code = 'LOCAL_TEST_GUARD';
      return Promise.reject(testErr);
    }
    var cfg = getConfig();
    var proxyUrl = String(o.proxyUrl || cfg.proxyUrl || '').trim();
    var maxTokens = Math.max(Number(o.maxOutputTokens) || 0, 1024);
    var tb = capThinkingBudget(o.thinkingBudget);
    if (o.mode === 'admin' && cfg.hasDirectKey) {
      return callGemini({
        apiKey: cfg.apiKey,
        systemInstruction: o.system,
        userText: o.user,
        responseMimeType: o.responseMimeType !== undefined ? o.responseMimeType : 'application/json',
        temperature: o.temperature !== undefined ? o.temperature : 0.4,
        maxOutputTokens: maxTokens,
        thinkingBudget: tb,
        signal: o.signal || null,
        forceLive: !!o.forceLive,
        allowLiveInLocal: !!o.allowLiveInLocal
      });
    }
    if (proxyUrl) {
      return TOSS.postProxy(proxyUrl, {
        action: 'chat',
        partnerToken: o.token || '',
        userToken: o.userToken || o.token || '',
        kakao_user_id: o.kakao_user_id || '',
        deviceId: o.deviceId || '',
        tier: o.tier || '',
        chatPhase: o.chatPhase || '',
        isNewSession: !!o.isNewSession,
        systemPrompt: o.system,
        userText: o.user,
        responseMimeType: o.responseMimeType !== undefined ? o.responseMimeType : 'application/json',
        temperature: o.temperature !== undefined ? o.temperature : 0.4,
        maxOutputTokens: maxTokens,
        thinkingBudget: tb
      }, { timeoutMs: o.timeoutMs || 24000, signal: o.signal || null, forceLive: !!o.forceLive, allowLiveInLocal: !!o.allowLiveInLocal }).then(function (d) { return sanitizeText(d.reply || d.text || ''); });
    }
    var ne = new Error('NO_LOCAL_KEY'); ne.code = 'NO_LOCAL_KEY';
    return Promise.reject(ne);
  };

  // 오프라인 시뮬레이션 (관리자 로컬 테스트 + Gemini 키 미등록 시에만 사용)
  TOSS.offlineTurn = function (ctx) {
    var P = Number(ctx.pendingStep) || 1;
    var txt = String(ctx.userText || '');
    var isQ = !ctx.isButtonAnswer && /\?$|인가요|있나요|얼마|어떻게|차이/.test(txt) && txt.length < 60;
    if (isQ) {
      return {
        replyText: '그건 담당자가 자세히 안내해 드려요. 먼저 이 질문부터 가볍게 답해 주세요 🙂\n**' + TOSS.STEPS[P - 1].q + '**',
        currentStep: P, singleTopicOptions: TOSS.defaultOptions(P, ctx.answers), isReadyForSummary: false
      };
    }
    if (P >= 8) {
      return { replyText: '답변 감사해요! 지금까지 내용을 **한 장으로 정리**해 드릴게요.', currentStep: 8, singleTopicOptions: [], isReadyForSummary: true };
    }
    var next = P + 1;
    var ans = Object.assign({}, ctx.answers); ans[P] = txt;
    var lead = ['좋아요!', '알겠어요.', '좋은 방향이에요.', '네, 확인했어요.', '멋져요!', '좋아요.', '네, 알겠어요.'][P - 1] || '좋아요!';
    return {
      replyText: lead + ' ' + (next === 7 ? '이제 신청 때 물어볼 질문이에요.\n' : '') + '**' + TOSS.STEPS[next - 1].q + '**',
      currentStep: next,
      singleTopicOptions: TOSS.defaultOptions(next, ans),
      isReadyForSummary: false
    };
  };

  // 1턴 처리: AI 응답을 정규화(110자·1질문·선택지 규격·전문용어 방어)
  TOSS.runTurn = function (ctx) {
    var P = Number(ctx.pendingStep) || 1;
    var done = function (raw) {
      var obj = (typeof raw === 'string') ? extractJson(raw) : raw;
      if (!obj || typeof obj !== 'object' || !String(obj.replyText || '').trim()) {
        throw new Error('AI 응답을 이해하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
      var cs = Number(obj.currentStep);
      if (!isFinite(cs)) cs = P;
      cs = Math.max(P, Math.min(P + 1, cs));
      var ready = (P === 8) && obj.isReadyForSummary === true;
      if (ctx.isButtonAnswer && P === 8) ready = true;
      var advanced = ready || cs > P;
      var step = ready ? 8 : cs;
      var opts = ready ? [] : TOSS.cleanOptions(obj.singleTopicOptions, step, ctx.answers);
      return {
        replyText: TOSS.clampReply(obj.replyText, TOSS.MAX_REPLY),
        currentStep: step,
        singleTopicOptions: opts,
        isReadyForSummary: ready,
        allowMultiple: !ready && step === 7,
        advanced: advanced
      };
    };
    return TOSS.callAI({
      mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token,
      system: TOSS.buildSystemPrompt(), user: TOSS.buildTurnPrompt(ctx),
      temperature: 0.45, maxOutputTokens: 1024
    }).then(done);
  };

  // ── 기획 요약 카드 (타겟 / 핵심 카피 컨셉 / 첫 혜택 / 신청 질문 / 카톡 발송 흐름)
  TOSS.localSummary = function (A) {
    A = A || {};
    var qs = toCleanDisplayText(A[7], '').split(/\s*\/\s*|\n/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 2);
    return {
      target: tFirst(A[2] || '-', 40),
      concept: tFirst((toCleanDisplayText(A[4], '') ? ('"' + tFirst(A[4], 22) + '" 고민을 ') : '') + (toCleanDisplayText(A[1], '') || '핵심 주제') + '로 해결해 드려요', 60),
      gift: tFirst(A[5] || '-', 40),
      questions: qs.length ? qs : ['(신청 질문 미선택)'],
      flow: tFirst(A[8] || '-', 40)
    };
  };

  TOSS.summarize = function (ctx, revisionText) {
    var sys = [
      '당신은 고마워톡 마케팅 도우미입니다. 파트너님의 8가지 답변을 모바일에서 한눈에 보이는 기획 요약으로 정리하세요.',
      '각 항목은 40자 이내의 쉬운 일상 언어로 쓰고, 전문용어(' + ['1회차 알림톡', '미끼 자료', '뜰채 분기', '청사진', '제로베이스', '웹진 앵커', TOSS_BANNED_LIT].join(', ') + ')는 쓰지 마세요.',
      '출력 JSON: {"target":"","concept":"핵심 카피 컨셉 한 줄(60자 이내)","gift":"첫 무료 혜택","questions":["신청할 때 물어볼 질문1","질문2"],"flow":"카톡 소식 이어가는 흐름"}'
    ].join('\n');
    var user = '[파트너님 답변]\n' + TOSS.formatAnswers(ctx.answers) +
      (ctx.notes && ctx.notes.length ? ('\n[추가 메모]\n' + ctx.notes.join('\n')) : '') +
      (ctx.prevSummary ? ('\n[이전 요약]\n' + JSON.stringify(ctx.prevSummary)) : '') +
      (revisionText ? ('\n[파트너님 수정 요청 — 반드시 반영]\n' + revisionText) : '') + '\n\nJSON만 출력하세요.';
    return TOSS.callAI({ mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token, system: sys, user: user, temperature: 0.3, maxOutputTokens: 1024 })
      .then(function (raw) {
        var o = extractJson(raw);
        if (!o || !o.target) throw new Error('요약 파싱 실패');
        var qs = (Array.isArray(o.questions) ? o.questions : []).map(function (q) { return tFirst(TOSS.cleanJargon(q), 40); }).filter(Boolean).slice(0, 2);
        return {
          target: tFirst(TOSS.cleanJargon(o.target), 40),
          concept: tFirst(TOSS.cleanJargon(o.concept), 60),
          gift: tFirst(TOSS.cleanJargon(o.gift), 40),
          questions: qs.length ? qs : TOSS.localSummary(ctx.answers).questions,
          flow: tFirst(TOSS.cleanJargon(o.flow), 40)
        };
      });
  };

  // ── 최종 제작: 100% 제로베이스 CampaignMaster.json V2.0 (프리셋 문구 복사 0%)
  TOSS.buildGenerationPrompt = function (ctx) {
    var schema = {
      tab1_basic_settings: {
        thumbnail_500x280: { badge: '16자 이내 포인트 배지', headline: '썸네일 헤드카피(2줄 이내)', subtext: '보조 한 줄', imagePrompt: 'English commercial photo prompt, 16:9, no text' },
        title_30chars: '[신청] 30자 이내 타이틀', description: '1~2문장 설명', apply_btn_text: '신청하기 버튼명', cancel_btn_text: '소식 그만 받기 (신청취소)'
      },
      tab2_landing_content: { blocks_1000px: [
        { step: 1, type: 'HERO', tag: '타겟 배지', title: '메인 헤드카피', subtitle: '서브카피', spec_1: '핵심 혜택1', spec_2: '핵심 혜택2', spec_3: '핵심 혜택3', imagePrompt: 'English photo prompt for hero scene, no text' },
        { step: 2, type: 'PAIN_POINT', title: '공감 질문', lead: '리드 문구', items: ['고민1', '고민2', '고민3'], bottom_quote: '해결 연결 한 줄' },
        { step: 3, type: 'SOLUTION', title: '해결책 타이틀', points: ['1편. …', '2편. …', '3편. …'], imagePrompt: 'English photo prompt for guide/material mockup, no text' },
        { step: 4, type: 'TRUST_PROOF', title: '신뢰 타이틀', stat_highlight: '핵심 성과/강점 한 줄', rec1_title: '추천 대상 제목', rec1_body: '설명', rec2_title: '기대 효과 제목', rec2_body: '설명', imagePrompt: 'English photo prompt for trust/positive change scene, no text' },
        { step: 5, type: 'BOTTOM_CUE', sum_method: '신청 방식', sum_benefit: '제공 혜택', sum_timing: '발송 시점', sum_notice: '안내 사항', notice: '하단 안내', arrow_text: '아래 [신청하기] 버튼을 눌러 지금 바로 신청하세요' }
      ] },
      tab3_application_form: { form_title: '10초 설문 제목', form_guide_text: '안내 문구', questions: [
        { question_text: '파트너가 고른 질문1', options: [{ answer_text: '보기1', tag: '태그1', sheet_field: '고객진단.항목1', sheet_value: '값1' }, { answer_text: '보기2', tag: '태그2', sheet_field: '고객진단.항목1', sheet_value: '값2' }, { answer_text: '보기3', tag: '태그3', sheet_field: '고객진단.항목1', sheet_value: '값3' }] }
      ] },
      tab4_sequence: [
        { step: 1, timing: 'IMMEDIATE', template_type: 'ALIMTALK', has_spotlight_branch: false, condition_desc: '모두 (전체 신청자)', content_title: '신청 확인용 제목(광고어 금지)', content_intro: '순수 접수 확인·첫 자료 안내만 작성(광고어·채널 추가 유도 문구 절대 금지)', btn_name: '첫 자료 확인하기' },
        {
          step: 2, timing: 'AFTER_1_DAY_0900', template_type: 'FREE_FRIENDTALK', has_spotlight_branch: true,
          branch_pair: [
            { priority: 1, option_label: '선택지A(적극/숙련/핵심니즈)', tag: '태그A', badge: '선택지A 맞춤 배지', headline: '선택지A 눈높이에 맞춘 완전히 다른 헤드라인', subtext: '선택지A 보조문구', body_text: '#{이름}님! 선택지A 대상의 공감 첫 문장과 구체적 제공 가치 본문(기계식 치환 금지)', btn_name: '선택지A 전용 버튼' },
            { priority: 2, option_label: '선택지B(입문/고민중/나머지)', tag: '나머지모두', badge: '선택지B 맞춤 배지', headline: '선택지B 눈높이에 맞춘 완전히 다른 헤드라인', subtext: '선택지B 보조문구', body_text: '#{이름}님! 선택지B 대상의 공감 첫 문장과 완전히 다른 제공 가치 본문(기계식 치환 금지)', btn_name: '선택지B 전용 버튼' }
          ]
        },
        { step: 3, timing: 'AFTER_3_DAYS_0900', template_type: 'BRAND_CAROUSEL', has_spotlight_branch: false, condition_desc: '모두 (전체 신청자)', cards: [{ header_20chars: '카드1 제목', body_180chars: '본문', button_8chars: '자세히보기' }, { header_20chars: '카드2 제목', body_180chars: '본문', button_8chars: '신청하기' }] },
        { step: 4, timing: 'AFTER_7_DAYS_1000', template_type: 'FREE_FRIENDTALK', has_spotlight_branch: false, condition_desc: '모두 (전체 신청자)', badge: '광고 3회차 · 마감 혜택', headline: '최종 혜택 및 상담 안내', subtext: '보조문구', body_text: '#{이름}님! 마지막 혜택과 상담 일정을 확인해 보세요.', btn_name: '혜택 자세히 보기' }
      ],
      use_webzine: true,
      webzine_studio: { webzine_title: '매거진 타이틀', sections: [
        { anchor_id: 'sec-1', type: 'ARTICLE_CARD', badge: 'PART 01', title: '1. 제목', body: '본문 3~4문장' },
        { anchor_id: 'sec-2', type: 'MULTI_CATEGORY_TABS', badge: 'PART 02', title: '2. 유형별 안내', tabs: [{ label: '유형1', content: '내용' }, { label: '유형2', content: '내용' }, { label: '유형3', content: '내용' }] },
        { anchor_id: 'sec-3', type: 'STAT_AND_FAQ', badge: 'PART 03', title: '3. 성과 & 질문', stat_label: '지표명', stat_value: 98, stat_unit: '%', q: '자주 묻는 질문', a: '답변' },
        { anchor_id: 'sec-cta', type: 'FLOATING_CTA', button_text: 'CTA 버튼명', link: 'https://gomawartalk.com' }
      ] }
    };
    var sys = [
      '당신은 고마워톡 수석 카피라이터입니다. 파트너님의 인터뷰 원문만을 유일한 재료(Source of Truth)로 캠페인 전체 문구를 100% 새로 작문하세요.',
      '규칙: 1) [Zero-Industry-DNA 절대 원칙] 학원·아이 성적·문제집·오답·풀이 습관·병원·임상·원장님 등 특정 업종 샘플 문구를 절대 복사·혼입하지 말고 오직 이번 인터뷰 원문에서 출발하세요. 2) 금지어(' + TOSS_BANNED_LIT + ')는 쓰지 마세요.',
      '3) [2층 정보 분리 원칙 — Front-end vs Back-end] 인터뷰 원문에서 고객에게 당장 제안하는 1차 핵심 오퍼(Front-end: 무료 특강, 사전 진단, 체크리스트 등)와 파트너의 내부 수익화/연계 목적(Back-end: 유료 코칭 전환, 후속 마케팅 수주 등)을 철저히 분리하세요. 히어로와 CTA에는 오직 고객 관점의 1차 오퍼 혜택만 담고, "자연스럽게 연결합니다" 같은 내부 기획 의도(메타 설명투)를 고객 카피에 절대 노출하지 마세요.',
      '4) [슬롯 간 키워드 중복 방지] hero.tag(eyebrow 배지)에 사용한 핵심 명사구(예: 2027 희망리턴패키지)를 바로 아래 hero.title(대제목) 첫머리에 반복하지 마세요.',
      '5) [admin_title(title_30chars) 30자 이하 필수] 신청페이지 타이틀(title_30chars)은 어드민에서 30자 초과 시 잘리므로 공백 포함 반드시 22~27자 이내(최대 30자 이하)의 완결된 제목으로 작성하세요.',
      '6) [모바일 가독성 텍스트 다이어트] 히어로 대제목(hero.title) 최대 2줄·총 22자 이내, 히어로 부제(hero.subtitle) 최대 2줄·총 32자 이내, 섹션2(PAIN_POINT) 항목은 간결한 "핵심 포인트 — 짧은 보조문" 구조, 섹션2 하단 브릿지(bottom_quote) 최대 2줄·총 28자 이내(3~4줄 장문 금지), 섹션3(SOLUTION) 3단계는 "굵은 단계명 — 1줄 핵심 요약"으로 간결하게 작성하세요.',
      '7) [대표 프로필 미첨부 시 인물 생성 금지] 파트너가 본인 프로필 사진을 첨부하지 않은 경우, 섹션4(TRUST_PROOF) 이미지 프롬프트에 가짜 AI 인물/얼굴을 절대 생성하지 말고, 해당 브랜드 톤에 맞는 인물 없는 정돈된 공간·오브제·분위기 실사 사진("NO people, NO human faces")으로 작성하세요.',
      '8) 알림톡(ALIMTALK · 1회차)에는 쿠폰/할인권/할인/특가/이벤트/무료증정 같은 광고성 단어 및 "채널 추가를 눌러주세요", "채널 추가 부탁드려요" 같은 채널 추가 유도 문구를 본문에 절대 쓰지 마세요(카카오 심사 반려 사유). 만약 파트너가 쿠폰·할인 혜택을 언급했다면 알림톡은 순수 정보성 접수 확인으로 작성하고, 쿠폰·할인 내용은 반드시 2회차(④ 첫 번째 광고 메시지) 본문과 버튼에 100% 정확히 반영하세요. 시트 변수는 #{@시트명.필드명} 형식.',
      '9) 말투(Step 3)와 파트너가 선택한 설득 스타일(landing_style) 및 언어(예: 한국어+영어 병기)를 모든 문구에 일관되게 반영하세요. 신청 질문(Step 7)의 question_text는 반드시 고객에게 묻는 정중한 1줄 질문으로 변환하고, 파트너가 명시한 선택지를 최우선 추출해 options에 넣으세요(최대 2문항).',
      '10) [원포인트 맞춤 분기 절대 원칙 — 단 1개 핵심 회차 × 2종 대비 원고] 캠페인 전체에서 딱 1개 핵심 메시지 회차(기본: tab4_sequence 2회차)에만 has_spotlight_branch=true와 극명하게 대비되는 2종의 맞춤 원고 branch_pair를 작성하고, 나머지 모든 회차는 has_spotlight_branch=false 공통 단일 원고 1개로 작성하세요. 기계식 단어 대입("[예] 신청자 전용 가이드" 등) 100% 금지.',
      '11) [알림톡 1 : 광고 3 황금 비율] 신청 즉시 알림톡(1회) + 후속 광고 메시지(이미지형/캐러셀 3회) 1:3 비율로 구성. imagePrompt는 반드시 영어, "no text, no letters" 포함.',
      '출력은 아래 스키마와 동일한 키 구조의 JSON 객체 하나만.'
    ].join('\n');
    var user = '[파트너님 답변]\n' + TOSS.formatAnswers(ctx.answers) +
      (ctx.notes && ctx.notes.length ? ('\n[추가 메모]\n' + ctx.notes.join('\n')) : '') +
      (ctx.summary ? ('\n[확정된 기획 요약]\n' + JSON.stringify(ctx.summary)) : '') +
      '\n\n[출력 스키마]\n' + JSON.stringify(schema);
    return { system: sys, user: user };
  };

  TOSS.fallbackContent = function (A, partner) {
    A = A || {};
    var topic = toCleanDisplayText(A[1], '맞춤 캠페인'), target = toCleanDisplayText(A[2], ''), pain = toCleanDisplayText(A[4], ''), gift = toCleanDisplayText(A[5], '핵심 자료');
    var proof = toCleanDisplayText(A[6], ''), flow = toCleanDisplayText(A[8], '');
    var painItems = pain.split(/\s*[\n,/·]\s*/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 3);
    ['혼자서는 어디서부터 시작할지 막막해요', '시간과 노력을 들여도 결과가 아쉬워요'].forEach(function (g) { if (painItems.length < 3) painItems.push(g); });
    var qList = toCleanDisplayText(A[7], '').split(/\s*\/\s*|\n/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 2);
    if (!qList.length) qList = ['신청 목적이 무엇인가요?'];
    var themeEn = Engine_buildPrompt(topic + ' ' + target);
    return {
      tab1_basic_settings: {
        thumbnail_500x280: { badge: tFirst(target || '신청 안내', 16), headline: tFirst(topic, 26), subtext: tFirst('카카오로 1초 신청 · ' + gift, 32), imagePrompt: themeEn },
        title_30chars: enforceAdminTitleLimit(topic, 30), description: tFirst(stripInternalBackEndMeta(topic + ' — 카카오로 신청하고 ' + gift + '을(를) 받아보세요.'), 120),
        apply_btn_text: '1초 만에 신청하기', cancel_btn_text: '소식 그만 받기 (신청취소)'
      },
      tab2_landing_content: { blocks_1000px: [
        { step: 1, type: 'HERO', tag: tFirst(target || '신청 안내', 18), title: tFirst(topic, 40), subtitle: tFirst('카카오로 1초 신청하면 ' + gift + '을(를) 바로 보내드려요', 60), spec_1: tFirst(gift, 26), spec_2: '카카오톡 1초 신청 · 즉시 발송', spec_3: tFirst(flow || '이어지는 카톡 소식 제공', 26), imagePrompt: themeEn },
        { step: 2, type: 'PAIN_POINT', title: '혹시 이런 고민이 있으신가요?', lead: '하나라도 해당된다면 끝까지 확인해 보세요.', items: painItems, bottom_quote: tFirst(topic + ', 이렇게 도와드려요.', 50) },
        { step: 3, type: 'SOLUTION', title: tFirst(topic + ' 이렇게 도와드려요', 40), points: ['1편. ' + tFirst(gift, 30), '2편. 맞춤 안내를 카톡으로 이어서', '3편. 궁금한 점 1:1 안내'], imagePrompt: themeEn },
        { step: 4, type: 'TRUST_PROOF', title: '믿고 신청하셔도 좋은 이유', stat_highlight: tFirst(proof || '신청자 한 분 한 분께 꼼꼼히 안내합니다', 50), rec1_title: '이런 분께 추천해요', rec1_body: tFirst(target || topic, 60), rec2_title: '신청 즉시 받아보세요', rec2_body: tFirst(gift, 60), imagePrompt: themeEn },
        { step: 5, type: 'BOTTOM_CUE', sum_method: '카카오 원클릭 로그인 (10초 간편 접수)', sum_benefit: tFirst(gift, 40), sum_timing: '신청 완료 즉시 카카오톡 발송', sum_notice: '상단 노란색 [채널 추가] 클릭 시 후속 소식 수신', notice: '카카오 로그인 한 번으로 별도 입력 없이 즉시 접수됩니다', arrow_text: '아래 [신청하기] 버튼을 눌러 지금 바로 신청하세요' }
      ] },
      tab3_application_form: { form_title: '신청 전 10초 설문', form_guide_text: '정확한 맞춤 안내 발송을 위해 아래 항목을 선택해 주세요.', questions: qList.map(function (q, i) {
        return parseSurveyQuestionFromAnswer(q, topic + ' ' + target, i);
      }) },
      tab4_sequence: [
        { step: 1, timing: 'IMMEDIATE', template_type: 'ALIMTALK', condition_desc: '모두 (전체 신청자)', content_title: tFirst(topic, 20) + ' 신청 접수 확인', content_intro: stripAlimtalkPromoCopy(gift, topic) || '신청이 정상 접수되었습니다. 신청 내역과 상세 안내는 아래 버튼에서 바로 확인해 보세요.', btn_name: '신청 내역 확인하기' },
        { step: 2, timing: 'AFTER_1_DAY_0900', template_type: 'FREE_FRIENDTALK', condition_desc: '모두 (전체 신청자)', badge: tFirst(target || '채널 친구 전용', 14), headline: tFirst(topic, 30), subtext: tFirst(gift, 30), body_text: '#{이름}님! ' + tFirst(topic, 26) + ' 관련 두 번째 소식을 보내드려요. ' + tFirst(flow || gift, 70), btn_name: '자세히 보기' },
        { step: 3, timing: 'AFTER_3_DAYS_0900', template_type: 'BRAND_CAROUSEL', condition_desc: '모두 (전체 신청자)', cards: buildDomainCarouselCards(topic, gift, target) },
        { step: 4, timing: 'AFTER_7_DAYS_1000', template_type: 'FREE_FRIENDTALK', condition_desc: '모두 (전체 신청자)', badge: '마감 혜택 · 상담 안내', headline: tFirst(topic, 24) + ' 최종 안내', subtext: '채널 친구 전용 마지막 혜택', body_text: '#{이름}님! 보내드린 안내는 잘 살펴보셨나요? 놓치면 아쉬운 특별 혜택과 일정을 지금 확인해 보세요.', btn_name: '혜택 자세히 보기' }
      ],
      use_webzine: /연재|챌린지|칼럼|소식|정기/.test(flow),
      webzine_studio: { webzine_title: tFirst(topic, 24) + ' 매거진', sections: [
        { anchor_id: 'sec-1', type: 'ARTICLE_CARD', badge: 'PART 01', title: '1. ' + tFirst(topic, 24), body: tFirst(gift + ' — ' + (target || ''), 120) },
        { anchor_id: 'sec-2', type: 'MULTI_CATEGORY_TABS', badge: 'PART 02', title: '2. 이런 분께 안내해요', tabs: [{ label: '처음이에요', content: '처음 시작하는 분께 맞춘 안내입니다.' }, { label: '해봤어요', content: '경험이 있는 분께 맞춘 안내입니다.' }, { label: '고민 중', content: '고민 중인 분께 맞춘 안내입니다.' }] },
        { anchor_id: 'sec-3', type: 'STAT_AND_FAQ', badge: 'PART 03', title: '3. 자주 묻는 질문', stat_label: '신청자 안내 만족도', stat_value: 98, stat_unit: '%', q: '신청하면 무엇을 받나요?', a: tFirst(gift, 80) + '을(를) 첫 카톡으로 보내드려요.' },
        { anchor_id: 'sec-cta', type: 'FLOATING_CTA', button_text: '지금 신청하기', link: 'https://gomawartalk.com' }
      ] }
    };
  };

  // fallbackContent 내부에서 쓰는 영문 이미지 프롬프트 생성 도우미 (한글 주제 키워드 → 영어 장면)
  function Engine_buildPrompt(text) {
    return buildEnglishImagePrompt({ customInstruction: text, slotRole: 'slot1' });
  }

  // ★ V2.8.2 원포인트 맞춤 분기 엔진 (단 1개 핵심 회차 × 2종 진짜 맞춤 원고 · 기계식 단어 대입 100% 차단)
  var MECHANICAL_BRANCH_RE = /\[(?:예|아니오|모름)\]|선택하신\s*[「'"\[]?(?:예|아니오|모름|[^\s」'"\]]{1,12})[」'"\]]?\s*기준에\s*맞춰|신청자\s*전용\s*가이드|집중\s*완성\s*로드맵|물음에\s*맞춰\s*필요한\s*핵심\s*얘기만/i;

  function isMechanicalBranchCopy(text) {
    return MECHANICAL_BRANCH_RE.test(String(text == null ? '' : text));
  }

  function pickKoreanParticle(word, consonantParticle, vowelParticle) {
    var w = String(word || '').replace(/[\s"'‘’“”()\[\]?!.,]+$/g, '');
    if (!w) return vowelParticle;
    var code = w.charCodeAt(w.length - 1);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      return ((code - 0xAC00) % 28 !== 0) ? consonantParticle : vowelParticle;
    }
    return vowelParticle;
  }

  function buildDomainCarouselCards(topic, gift, target) {
    var cleanTopic = tFirst(String(topic || '맞춤 안내').replace(/^\[[^\]]+\]\s*/, ''), 18) || '핵심 안내';
    var cleanGift = tFirst(String(gift || '준비된 핵심 안내와 혜택을 확인해 보세요.'), 110);
    var hay = (cleanTopic + ' ' + cleanGift + ' ' + String(target || '')).toLowerCase();
    if (/사과|과일|나주배|신고배|배\s*(?:농원|농장|과수원|선물|직송|즙)|딸기|귤|감귤|복숭아|포도|농원|농장|과수원|산지|직송|농산물|채소|상추|반찬|식품|한우|수산/i.test(hay)) {
      return [
        { header_20chars: tFirst(cleanTopic + ' 산지 소식', 20), body_180chars: '#{이름}님! 산지에서 갓 수확해 가장 신선한 시기에 보내드리는 ' + cleanTopic + ' 구성과 특징을 한눈에 확인해 보세요.', button_8chars: '구성살펴보기' },
        { header_20chars: '실제 구매 고객 후기', body_180chars: '아삭한 식감과 진한 당도로 재주문율이 가장 높은 인기 구성을 생생한 후기와 함께 모았습니다.', button_8chars: '후기확인하기' },
        { header_20chars: '채널 친구 전용 혜택', body_180chars: tFirst(cleanGift || '이번 시즌 한정으로 준비한 산지 직송 혜택과 주문 안내를 지금 바로 확인해 보세요.', 140), button_8chars: '혜택받기' }
      ];
    }
    return [
      { header_20chars: tFirst(cleanTopic + ' 핵심 안내', 20), body_180chars: tFirst('#{이름}님! ' + cleanGift, 140), button_8chars: '자세히보기' },
      { header_20chars: '실제 이용 고객 후기', body_180chars: '먼저 경험하신 고객님들의 생생한 후기와 만족 포인트를 카드 한 장으로 정리했습니다.', button_8chars: '후기보기' },
      { header_20chars: '전용 혜택·상담 안내', body_180chars: '궁금한 점이나 예약·주문 안내가 필요하시면 아래 버튼에서 바로 이어가실 수 있어요.', button_8chars: '혜택확인' }
    ];
  }

  // ★ V3.1 Q2 신청질문 보기 최우선 추출기 (따옴표 '...' / "..." / 「...」 ➔ 괄호 (A/B) ➔ 'A와 B'·슬래시·쉼표)
  function extractSurveyOptionsFromText(rawText) {
    var q = String(rawText || '').trim();
    if (!q) return [];
    var out = [];
    var pushOpt = function (raw) {
      var s = String(raw || '')
        .replace(/^[\s"'‘’“”「」『』\[\]·\-•]+|[\s"'‘’“”「」『』\[\]·\-•]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      // 짝이 맞지 않는 외곽 괄호만 제거하고 '(상)'·'(하)' 같은 정상 괄호 표기는 보존
      if (s.charAt(0) === '(' && s.indexOf(')') === -1) s = s.slice(1).trim();
      if (s.charAt(s.length - 1) === ')' && s.indexOf('(') === -1) s = s.slice(0, -1).trim();
      if (!s || s.length < 2 || s.length > 32) return;
      if (/^(?:필수|선택|질문|보기|객관식|옵션|예시|참고)$/.test(s)) return;
      if (out.indexOf(s) === -1) out.push(s);
    };

    // 1) 작은따옴표('...'), 큰따옴표("..."), 둥근따옴표(‘...’ / “...”), 낫표(「...」) 최우선 추출
    var quoteRe = /(?:'([^'\n]{2,32})'|"([^"\n]{2,32})"|‘([^’\n]{2,32})’|“([^”\n]{2,32})”|「([^」\n]{2,32})」|『([^』\n]{2,32})』)/g;
    var qm;
    while ((qm = quoteRe.exec(q)) !== null) {
      pushOpt(qm[1] || qm[2] || qm[3] || qm[4] || qm[5] || qm[6]);
    }
    if (out.length >= 2) return out.slice(0, 5);

    // 2) 최외곽 괄호 안의 구분자 보기 (중첩 괄호 '(어느 정도 익숙해요 (상) / 기초 (하))' 완벽 지원)
    var firstOpen = q.indexOf('(');
    var lastClose = q.lastIndexOf(')');
    if (firstOpen !== -1 && lastClose > firstOpen + 3 && (lastClose - firstOpen) <= 120) {
      var parenInner = q.slice(firstOpen + 1, lastClose).trim();
      if (/[\/·,|]/.test(parenInner)) {
        parenInner.split(/\s*[\/·,|]\s*/).forEach(pushOpt);
        if (out.length >= 2) return out.slice(0, 5);
      }
    }

    // 3) 본문 내 슬래시(/) 또는 'A와 B로' / 'A 또는 B' 패턴 추출
    if (q.indexOf('/') !== -1) {
      var slashClause = q.replace(/^[^:：?？]*[:：?？]\s*/, '');
      var sParts = slashClause.split(/\s*\/\s*/);
      if (sParts.length >= 2 && sParts.length <= 5) {
        sParts.forEach(function (p) {
          var cleaned = p.replace(/\s*(?:중|사이|로|으로)\s*(?:선택|고르|파악|나눠|분류|구분).*$/, '').trim();
          pushOpt(cleaned);
        });
        if (out.length >= 2) return out.slice(0, 5);
      }
    }

    var abMatch = q.match(/([가-힣a-zA-Z0-9\s·]{2,22}?)(?:와|과|또는|혹은|vs)\s+([가-힣a-zA-Z0-9\s·]{2,22}?)(?:로|으로|중|사이|를|을|에|의|\s*(?:취향|유형|구분|나눠|분류|파악|선택|비교))/);
    if (abMatch && abMatch[1] && abMatch[2]) {
      var leftA = abMatch[1].replace(/^.*(?:질문해|물어봐|물어보고|선택해|골라|중에서)\s*/, '').trim();
      var rightB = abMatch[2].trim();
      pushOpt(leftA);
      pushOpt(rightB);
      if (out.length >= 2) return out.slice(0, 5);
    }

    return [];
  }

  // ★ V3.1 파트너 시점 서술형 문장(~할게요/~파악합니다/~물어보고 싶어요) → 고객에게 묻는 자연스러운 1줄 질문 변환
  function isPartnerNarrativeQuestion(text) {
    var s = String(text || '').trim();
    if (!s) return false;
    return /(?:할게요|할께요|합니다|해요|하고\s*싶어요|하고\s*싶습니다|파악할|파악하려|물어보고\s*싶|물어볼게요|여쭤볼게요|질문해\s|질문해서|나눌게요|분류할게요|구분할게요|받으려고|받겠습니다|취향을\s*파악)/i.test(s);
  }

  function convertPartnerNarrativeToCustomerQuestion(rawText, extractedOpts, topicSeed) {
    var s = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!s) return '관심 있는 항목을 선택해 주세요.';

    // 이미 고객에게 묻는 깨끗한 질문이고 파트너 서술어가 없는 경우 최외곽 괄호 보기만 정리
    if (!isPartnerNarrativeQuestion(s)) {
      var cleanDirect = s;
      var pOpen = cleanDirect.indexOf('(');
      var pClose = cleanDirect.lastIndexOf(')');
      if (pOpen > 1 && pClose > pOpen + 3 && /[\/·,|]/.test(cleanDirect.slice(pOpen + 1, pClose))) {
        cleanDirect = (cleanDirect.slice(0, pOpen) + ' ' + cleanDirect.slice(pClose + 1)).replace(/\s+/g, ' ').trim();
      } else {
        cleanDirect = cleanDirect.replace(/\s*\([^)]{3,95}\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
      }
      if (cleanDirect && cleanDirect.length >= 4 && !/['"‘’“”]/.test(cleanDirect)) {
        if (!/[?.!요]$/.test(cleanDirect)) cleanDirect += pickKoreanParticle(cleanDirect, '을', '를') + ' 선택해 주세요.';
        return cleanDirect;
      }
    }

    // 1) "선호하는 사과 크기를 질문해 '...'와 '...'로 취향을 파악할게요." → 핵심 명사구 추출
    var subj = '';
    var beforeVerb = s.match(/^(.{2,34}?)(?:을|를)\s*(?:질문해|질문해서|질문하고|물어봐|물어보고|물어보며|여쭤봐|여쭤보고|확인해|파악해|조사해|선택받아|고르게)/);
    if (beforeVerb && beforeVerb[1]) {
      subj = beforeVerb[1].trim();
    } else {
      // 따옴표 및 뒤쪽 서술 절 제거 후 핵심 주어/목적어 추출
      subj = s
        .replace(/(?:'[^'\n]*'|"[^"\n]*"|‘[^’\n]*’|“[^”\n]*”|「[^」\n]*」)/g, ' ')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/(?:을|를)?\s*(?:질문해|질문해서|질문하고|물어보고|물어볼|여쭤볼|확인해|파악할|파악합니다|취향을\s*파악|구분할|나눌|분류할|받으려).*$/g, '')
        .replace(/\s*(?:와|과|로|으로)\s*$/g, '')
        .replace(/^(?:고객에게|고객님께|신청할\s*때|신청\s*시|신청자에게)\s*/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    if (subj && subj.length >= 2) {
      subj = subj
        .replace(/^(?:고객에게|고객님께|신청할\s*때|신청\s*시|신청자에게|주로|평소)\s*/g, '')
        .replace(/^선호하는\s+/, '선호하시는 ')
        .replace(/^원하는\s+/, '원하시는 ')
        .replace(/^희망하는\s+/, '희망하시는 ')
        .replace(/^관심\s*있는\s+/, '관심 있으신 ')
        .replace(/^기대하는\s+/, '기대하시는 ')
        .replace(/^고민하는\s+/, '고민 중이신 ')
        .replace(/^찾는\s+/, '찾으시는 ')
        .replace(/(?:을|를|이|가|은|는)$/, '')
        .trim();
      if (subj && subj.length >= 2 && subj.length <= 28) {
        var part = pickKoreanParticle(subj, '을', '를');
        return subj + part + ' 선택해 주세요.';
      }
    }

    // 2) 추출된 보기가 있으면 보기 성격에 맞춰 고객 질문 생성
    var optsJoined = (Array.isArray(extractedOpts) ? extractedOpts.join(' ') : '') + ' ' + String(topicSeed || '');
    if (/중소과|대과|크기|사이즈/i.test(optsJoined)) return '선호하시는 크기를 선택해 주세요.';
    if (/선물|가정용|실속/i.test(optsJoined)) return '구매 용도를 선택해 주세요.';
    if (/학년|초등|중등|고등|수능/i.test(optsJoined)) return '현재 자녀분의 학년을 선택해 주세요.';
    if (/시간|오전|오후|저녁|주말/i.test(optsJoined)) return '선호하시는 시간대를 선택해 주세요.';
    if (/수준|입문|기초|고급|회화/i.test(optsJoined)) return '현재 수준을 선택해 주세요.';
    return '가장 관심 있는 항목을 선택해 주세요.';
  }

  function inferSmartSurveyOptions(qText, topicSeed, qIdx) {
    var qi = Number(qIdx) || 0;
    var q = String(qText || '');
    var hay = (q + ' ' + String(topicSeed || '')).toLowerCase();
    var fieldName = '고객진단.유형' + (qi > 0 ? (qi + 1) : '');

    // 1) 질문/답변 텍스트 안에 명시된 구체 선택지(따옴표·괄호·슬래시·A와 B) 최우선 추출
    var explicit = extractSurveyOptionsFromText(q);
    if (explicit.length >= 2) {
      return explicit.slice(0, 5).map(function (p, oi) {
        var cleanTag = p.replace(/[^가-힣a-zA-Z0-9]/g, '').slice(0, 12) || ('유형' + (oi + 1));
        return { answer_text: p, tag: cleanTag, sheet_field: fieldName, sheet_value: p };
      });
    }

    // 2) 업종·상품 맥락별 현실적인 선택지 (타 업종 기계적 폴백 '실전 전략/기초 안내' 영구 폐기!)
    if (/사과|과일|나주배|신고배|배\s*(?:농원|농장|과수원|선물|직송|즙)|딸기|귤|감귤|복숭아|포도|농원|농장|과수원|산지|직송|농산물|농수산/i.test(hay)) {
      if (/크기|사이즈|중소과|대과/i.test(hay)) {
        return [
          { answer_text: '한 손에 쏙 들어오는 중소과', tag: '중소과선호', sheet_field: '고객취향.크기', sheet_value: '중소과' },
          { answer_text: '묵직하고 큼직한 대과', tag: '대과선호', sheet_field: '고객취향.크기', sheet_value: '대과' }
        ];
      }
      return [
        { answer_text: '집에서 편하게 먹는 가정용 실속 구성', tag: '가정용실속', sheet_field: '고객취향.용도', sheet_value: '가정용 실속' },
        { answer_text: '정성 담아 보내는 선물용 프리미엄 구성', tag: '선물용프리미엄', sheet_field: '고객취향.용도', sheet_value: '선물용 프리미엄' }
      ];
    }
    if (/한국어|k-?pop|외국인|영어|일본어|중국어|회화|어학|토익|korean/i.test(hay)) {
      return [
        { answer_text: '어느 정도 익숙해요 (상)', tag: '실전고급', sheet_field: '고객진단.수준', sheet_value: '실전 고급' },
        { answer_text: '기초 회화는 가능해요 (중)', tag: '중급회화', sheet_field: '고객진단.수준', sheet_value: '중급 회화' },
        { answer_text: '처음이라 기초부터 배우고 싶어요 (하)', tag: '기초입문', sheet_field: '고객진단.수준', sheet_value: '기초 입문' }
      ];
    }
    if (/정치|선거|후보|시장|의원|공약|유권자|개소식|캠프/i.test(hay)) {
      return [
        { answer_text: '광역교통·출퇴근 환경 개선', tag: '광역교통', sheet_field: '시민관심.현안', sheet_value: '광역교통' },
        { answer_text: '돌봄·교육·생활 복지 확충', tag: '생활복지', sheet_field: '시민관심.현안', sheet_value: '생활복지' }
      ];
    }
    if (/교회|기독교|집회|부흥회|수련회|협회|동호회|커뮤니티|독서|러닝|모임/i.test(hay)) {
      return [
        { answer_text: '처음 참여해요 (신규 안내 희망)', tag: '신규참여', sheet_field: '참여유형.구분', sheet_value: '처음 참여' },
        { answer_text: '기존 참여자예요 (일정·소식 수신)', tag: '기존참여', sheet_field: '참여유형.구분', sheet_value: '기존 참여' }
      ];
    }
    if (/카페|매장|식당|음료|빵|베이커리|쇼핑몰|패션|뷰티|식품|상추|반찬|원두|한우|수산|커머스|마켓|스토어/i.test(hay)) {
      return [
        { answer_text: '대표 인기 구성 바로 이용', tag: '인기구성', sheet_field: '고객취향.선택', sheet_value: '인기 구성' },
        { answer_text: '처음이신 분을 위한 추천 구성', tag: '추천구성', sheet_field: '고객취향.선택', sheet_value: '추천 구성' }
      ];
    }
    return [
      { answer_text: '구체적인 1:1 맞춤 안내·상담 희망', tag: '맞춤상담', sheet_field: fieldName, sheet_value: '1:1 맞춤 상담' },
      { answer_text: '핵심 정보·소식부터 가볍게 받아보기', tag: '정보수신', sheet_field: fieldName, sheet_value: '핵심 정보 수신' }
    ];
  }

  function parseSurveyQuestionFromAnswer(rawText, topicSeed, qIdx) {
    var options = inferSmartSurveyOptions(rawText, topicSeed, qIdx);
    var extractedLabels = extractSurveyOptionsFromText(rawText);
    var questionText = convertPartnerNarrativeToCustomerQuestion(rawText, extractedLabels.length ? extractedLabels : options.map(function (o) { return o.answer_text; }), topicSeed);
    return {
      question_text: questionText,
      options: options,
      hasExplicitOptions: extractedLabels.length >= 2
    };
  }

  function extractFormOptionPair(questions) {
    var qs = Array.isArray(questions) ? questions : [];
    var mc = null;
    for (var i = 0; i < qs.length; i++) {
      if (qs[i] && Array.isArray(qs[i].options) && qs[i].options.length >= 2) {
        mc = qs[i];
        break;
      }
    }
    if (!mc) return null;
    var normOpt = function (op, idx) {
      var ans = String((op && (op.answer_text || op.text)) || ('선택지 ' + (idx + 1))).trim();
      var tag = '';
      var sheetVal = ans;
      if (op && Array.isArray(op.actions_after_save)) {
        op.actions_after_save.forEach(function (a) {
          if (a && a.action_type === 'TAG' && a.target) tag = String(a.target).trim();
          if (a && a.action_type === 'SHEET' && a.value != null && String(a.value).trim()) sheetVal = String(a.value).trim();
        });
      }
      if (!tag) tag = String((op && op.tag) || ans.replace(/[^가-힣a-zA-Z0-9]/g, '').slice(0, 12) || ('유형' + (idx + 1)));
      return { answer_text: ans, tag: tag, sheet_value: sheetVal };
    };
    var opts = mc.options.map(normOpt);
    var optA = opts[0];
    var optB = opts.length >= 3 ? opts[opts.length - 1] : opts[1];
    return {
      question_text: String(mc.question_text || '관심 항목을 선택해 주세요.'),
      optA: optA,
      optB: optB
    };
  }

  function isBeginnerOptionLabel(txt) {
    return /초보|입문|기초|처음|고민|모르|모름|아니오|없음|아직|예방|천천히|\(하\)|^하$|하급|중등\s*기초|중1|생활\s*복지/i.test(String(txt || ''));
  }

  function isAdvancedOptionLabel(txt) {
    return /고급|심화|실전|숙련|마스터|상위권|수능|고등|고3|바로|즉시|적극|\(상\)|^상$|상급|^예$|^네$|있음|정밀\s*진단|광역\s*교통/i.test(String(txt || ''));
  }

  function buildSpotlightBranchPair(ctx) {
    ctx = ctx || {};
    var optA = ctx.optA || { answer_text: '맞춤 안내·상담 희망', tag: '맞춤상담', sheet_value: '맞춤 상담' };
    var optB = ctx.optB || { answer_text: '핵심 정보부터 받아보기', tag: '정보수신', sheet_value: '정보 수신' };
    var topic = String(ctx.topic || ctx.channel || '맞춤 캠페인').trim();
    var channel = String(ctx.channel || '맞춤 브랜드').trim();
    var baseUrl = String(ctx.baseUrl || 'https://gomawartalk.com');
    var firstSheet = String(ctx.firstSheet || '고객진단.유형');
    var templateType = String(ctx.templateType || 'FREE_FRIENDTALK');
    var videoInfo = ctx.videoInfo || { isVideo: false, badge: '▶ YOUTUBE', defaultUrl: 'https://www.youtube.com/watch?v=gomawartalk' };
    var promoOffer = ctx.promoOffer || { hasPromo: false, phrase: '', buttonLabel: '' };
    var aiPair = Array.isArray(ctx.aiPair) ? ctx.aiPair : null;

    var hay = [topic, channel, ctx.questionText || '', optA.answer_text, optB.answer_text].join(' ');
    var fbA = {}; fbA[firstSheet] = optA.sheet_value || optA.answer_text;
    var fbB = {}; fbB[firstSheet] = optB.sheet_value || optB.answer_text;
    var promoSuffix = (promoOffer && promoOffer.hasPromo && promoOffer.phrase && templateType !== 'ALIMTALK')
      ? ('\n🎁 채널 친구 전용 혜택: ' + promoOffer.phrase + '도 아래 버튼에서 바로 챙겨가세요!')
      : '';
    var promoBtnOverride = (promoOffer && promoOffer.hasPromo && promoOffer.buttonLabel && templateType !== 'ALIMTALK')
      ? promoOffer.buttonLabel
      : '';

    // 1) AI가 기계식 치환 없이 진짜로 대비되는 2종 원고를 줬으면 그대로 채택
    if (aiPair && aiPair.length >= 2) {
      var a0 = aiPair[0] || {};
      var a1 = aiPair[1] || {};
      var h0 = String(a0.headline || (a0.image_copy && a0.image_copy.headline) || (a0.variables && a0.variables['콘텐츠 제목']) || '').trim();
      var h1 = String(a1.headline || (a1.image_copy && a1.image_copy.headline) || (a1.variables && a1.variables['콘텐츠 제목']) || '').trim();
      var b0 = String(a0.body_text || a0.body_text_400chars || (a0.variables && a0.variables['콘텐츠 소개']) || '').trim();
      var b1 = String(a1.body_text || a1.body_text_400chars || (a1.variables && a1.variables['콘텐츠 소개']) || '').trim();
      var btn0 = String(a0.btn_name || (a0.buttons && a0.buttons[0] && a0.buttons[0].name) || '').trim();
      var btn1 = String(a1.btn_name || (a1.buttons && a1.buttons[0] && a1.buttons[0].name) || '').trim();
      var validAi = h0 && h1 && b0 && b1 && h0 !== h1 && b0 !== b1 &&
        !isMechanicalBranchCopy(h0 + ' ' + b0 + ' ' + btn0) &&
        !isMechanicalBranchCopy(h1 + ' ' + b1 + ' ' + btn1);
      if (validAi) {
        if (promoSuffix && b0.indexOf(promoOffer.phrase) === -1) b0 = b0 + promoSuffix;
        if (promoSuffix && b1.indexOf(promoOffer.phrase) === -1) b1 = b1 + promoSuffix;
        var safeB0 = templateType === 'ALIMTALK' ? stripAlimtalkPromoCopy(b0, topic) : b0;
        var safeB1 = templateType === 'ALIMTALK' ? stripAlimtalkPromoCopy(b1, topic) : b1;
        return [
          {
            priority: 1,
            spotlight_slot: 'A',
            persona_name: '김민지',
            persona_icon: '🙋‍♀️',
            option_label: optA.answer_text,
            tag: optA.tag,
            condition_desc: '태그 = ' + optA.tag,
            template_id: TOSS_TEMPLATE_ID,
            variables: { '콘텐츠 제목': tFirst(h0, 40), '콘텐츠 소개': safeB0 },
            sheet_fallback_strings: fbA,
            image_ratio: '800x400',
            image_copy: { badge: tFirst(a0.badge || (a0.image_copy && a0.image_copy.badge) || '1순위 핵심 맞춤', 20), headline: tFirst(h0, 34), subtext: tFirst(a0.subtext || (a0.image_copy && a0.image_copy.subtext) || (channel + ' 맞춤 안내'), 32) },
            media_preview: videoInfo.isVideo ? { type: 'YOUTUBE', badge: videoInfo.badge, duration: '04:15', title: tFirst(h0, 36), url: videoInfo.defaultUrl } : null,
            body_text_400chars: safeB0,
            buttons: [{ name: tFirst(promoBtnOverride || btn0 || '맞춤 안내 보기', 14), link_type: 'WL', webzine_anchor: '#sec-1', url: baseUrl + '#sec-1' }],
            cards_800x600: Array.isArray(ctx.defaultCards) ? ctx.defaultCards : []
          },
          {
            priority: 2,
            spotlight_slot: 'B',
            persona_name: '박준호',
            persona_icon: '🙋‍♂️',
            option_label: optB.answer_text,
            tag: optB.tag,
            condition_desc: '나머지 모두 (' + optB.answer_text + ')',
            template_id: TOSS_TEMPLATE_ID,
            variables: { '콘텐츠 제목': tFirst(h1, 40), '콘텐츠 소개': safeB1 },
            sheet_fallback_strings: fbB,
            image_ratio: '800x400',
            image_copy: { badge: tFirst(a1.badge || (a1.image_copy && a1.image_copy.badge) || '2순위 맞춤 안내', 20), headline: tFirst(h1, 34), subtext: tFirst(a1.subtext || (a1.image_copy && a1.image_copy.subtext) || (channel + ' 맞춤 안내'), 32) },
            media_preview: videoInfo.isVideo ? { type: 'YOUTUBE', badge: videoInfo.badge, duration: '05:20', title: tFirst(h1, 36), url: videoInfo.defaultUrl } : null,
            body_text_400chars: safeB1,
            buttons: [{ name: tFirst(promoBtnOverride || btn1 || '맞춤 구성 보기', 14), link_type: 'WL', webzine_anchor: '#sec-2', url: baseUrl + '#sec-2' }],
            cards_800x600: Array.isArray(ctx.defaultCards) ? ctx.defaultCards : []
          }
        ];
      }
    }

    // 2) 도메인·상품·눈높이별 극명하게 대비되는 고품질 2종 맞춤 원고 생성 (기계식 치환 0%)
    var pair;
    var directOptionOrder = false;
    if (/사과|과일|나주배|신고배|배\s*(?:농원|농장|과수원|선물|직송|즙)|딸기|귤|감귤|복숭아|포도|농원|농장|과수원|산지|직송|농산물|농수산/i.test(hay)) {
      directOptionOrder = true;
      var lblA = optA.answer_text;
      var lblB = optB.answer_text;
      pair = {
        adv: {
          badge: '산지 직송 · 맞춤 추천',
          headline: tFirst(lblA + ' 딱 맞게 골라 담았습니다', 32),
          subtext: '산지 직송 당도 선별 구성',
          body: '#{이름}님! 고르신 "' + lblA + '" 취향에 맞춰 껍질째 아삭하게 드시기 좋은 당도 선별 수확 물량만 골라 안내해 드려요. 집에서 매일 신선하게 즐기는 알뜰 구성과 보관 팁을 확인해 보세요.' + promoSuffix,
          btn: promoBtnOverride || (videoInfo.isVideo ? '▶ 산지 수확 영상 보기' : '맞춤 구성 바로 보기')
        },
        beg: {
          badge: '최상급 선별 · 프리미엄 추천',
          headline: tFirst(lblB + ' 최상급 선별 안내', 32),
          subtext: '과즙 가득 큼직한 특품 구성',
          body: '#{이름}님! 고르신 "' + lblB + '" 취향에 맞춰 크기와 때깔, 당도까지 깐깐하게 고른 최상급 수확 구성만 따로 모았습니다. 소중한 분께 선물하시거나 풍성하게 드시기 좋은 구성을 지금 만나보세요.' + promoSuffix,
          btn: promoBtnOverride || (videoInfo.isVideo ? '▶ 프리미엄 선별 영상 보기' : '프리미엄 구성 보기')
        }
      };
    } else if (/한국어|k-?pop|외국인|영어|일본어|중국어|회화|어학|토익|korean/i.test(hay)) {
      pair = {
        adv: {
          badge: '실전 고급 표현 마스터',
          headline: '한국어를 완벽히 마스터해 봅시다!',
          subtext: '현지인처럼 자연스러운 실전 고급 편',
          body: '#{이름}님! 기본 표현은 이미 탄탄하시니, 오늘은 현지인이 실제 대화에서 매일 쓰는 실전 고급 표현 3가지와 미묘한 뉘앙스 비교 노트를 보내드려요.' + promoSuffix,
          btn: promoBtnOverride || (videoInfo.isVideo ? '▶ 고급 표현 영상 보기' : '고급 표현 3가지 보기')
        },
        beg: {
          badge: '처음이어도 쉬운 첫걸음',
          headline: '처음이어도 괜찮아요! 기초 인사말부터',
          subtext: '오늘 바로 써먹는 쉬운 입문 편',
          body: '#{이름}님, 처음 시작할 땐 누구나 막막해요. 복잡한 문법 대신 오늘 바로 소리 내어 써먹을 수 있는 쉬운 기초 인사말 5문장과 발음 포인트부터 함께 익혀봐요!' + promoSuffix,
          btn: promoBtnOverride || (videoInfo.isVideo ? '▶ 기초 5문장 영상 보기' : '기초 5문장 따라하기')
        }
      };
    } else if (/정치|선거|후보|시장|의원|공약|유권자|개소식|캠프/i.test(hay)) {
      pair = {
        adv: {
          badge: '광역교통·핵심 현안 공약',
          headline: '막힌 출퇴근길부터 뚫는 교통 실행 계획',
          subtext: '단계별 노선 확충·예산 로드맵',
          body: '#{이름}님! 매일 아침 출퇴근 정체로 겪으시는 불편을 가장 먼저 해결하겠습니다. 광역교통 확충 일정과 권역별 추진 계획을 투명하게 정리해 보내드립니다.',
          btn: videoInfo.isVideo ? '▶ 교통 공약 영상 보기' : '교통 공약 세부안 보기'
        },
        beg: {
          badge: '우리 동네 생활·복지 공약',
          headline: '아이 키우기 좋고 안전한 동네 실행안',
          subtext: '돌봄·교육·생활 SOC 밀착 개선',
          body: '#{이름}님! 거창한 구호보다 당장 가족과 이웃이 피부로 느끼는 돌봄·주차·생활 안전부터 바꾸겠습니다. 우리 동네 생활 밀착 공약 카드를 편하게 살펴보세요.',
          btn: videoInfo.isVideo ? '▶ 생활 공약 영상 보기' : '생활·복지 계획 보기'
        }
      };
    } else if (/카페|매장|식당|음료|빵|베이커리|쇼핑몰|패션|뷰티|식품|상추|반찬|원두|커머스|마켓|스토어/i.test(hay)) {
      directOptionOrder = true;
      pair = {
        adv: {
          badge: tFirst(optA.answer_text + ' 맞춤 추천', 22),
          headline: '단골이 가장 먼저 찾는 베스트 구성',
          subtext: '만족도 1위 시그니처 셀렉션',
          body: '#{이름}님! 선택하신 "' + optA.answer_text + '" 취향에 맞춰 재이용률이 가장 높은 시그니처 구성과 알뜰 이용 팁만 쏙 골라 모았습니다.' + promoSuffix,
          btn: promoBtnOverride || (videoInfo.isVideo ? '▶ 인기 구성 영상 보기' : '인기 구성 바로 보기')
        },
        beg: {
          badge: tFirst(optB.answer_text + ' 맞춤 추천', 22),
          headline: '실패 없이 만족하는 맞춤 추천 3가지',
          subtext: '부담 없이 고르는 맞춤 셀렉션',
          body: '#{이름}님! 선택하신 "' + optB.answer_text + '" 취향에 딱 맞는 추천 구성 3가지와 실패 없는 선택 요령을 깔끔하게 정리해 드려요.' + promoSuffix,
          btn: promoBtnOverride || (videoInfo.isVideo ? '▶ 맞춤 추천 영상 보기' : '맞춤 추천 보기')
        }
      };
    } else {
      directOptionOrder = true;
      pair = {
        adv: {
          badge: '맞춤 추천 안내',
          headline: tFirst(optA.answer_text + ' 맞춤 핵심 안내', 32),
          subtext: '선택하신 조건에 꼭 맞춘 구성',
          body: '#{이름}님! "' + optA.answer_text + '" 항목을 선택해 주셔서 꼭 필요한 핵심 안내와 맞춤 진행 방법만 한눈에 정리해 보내드립니다.' + promoSuffix,
          btn: promoBtnOverride || (videoInfo.isVideo ? '▶ 맞춤 안내 영상 보기' : '맞춤 안내 바로 보기')
        },
        beg: {
          badge: '핵심 포인트 안내',
          headline: tFirst(optB.answer_text + ' 맞춤 핵심 안내', 32),
          subtext: '부담 없이 살펴보는 핵심 요약',
          body: '#{이름}님! "' + optB.answer_text + '" 항목에 맞춰 가장 많이 궁금해하시는 핵심 포인트와 실제 사례를 읽기 쉽게 정리해 보내드려요.' + promoSuffix,
          btn: promoBtnOverride || (videoInfo.isVideo ? '▶ 핵심 안내 영상 보기' : '핵심 안내 자세히 보기')
        }
      };
    }

    // 선택지 A와 B의 눈높이 성향(기초/입문 vs 심화/실전)에 맞춰 정확히 배정
    var aLooksBeginner = !directOptionOrder && isBeginnerOptionLabel(optA.answer_text) && !isAdvancedOptionLabel(optA.answer_text);
    var bLooksAdvanced = !directOptionOrder && isAdvancedOptionLabel(optB.answer_text) && !isBeginnerOptionLabel(optB.answer_text);
    var swapPolarity = aLooksBeginner || (bLooksAdvanced && !isAdvancedOptionLabel(optA.answer_text));
    var specA = swapPolarity ? pair.beg : pair.adv;
    var specB = swapPolarity ? pair.adv : pair.beg;

    var makeBranch = function (slot, priority, personaName, personaIcon, opt, condDesc, spec, fbObj, anchor, dur) {
      var body = templateType === 'ALIMTALK' ? stripAlimtalkPromoCopy(spec.body, topic) : spec.body;
      var mp = videoInfo.isVideo
        ? { type: 'YOUTUBE', badge: videoInfo.badge, duration: dur, title: tFirst(spec.headline, 36), url: videoInfo.defaultUrl }
        : null;
      var btns = videoInfo.isVideo
        ? [
            { name: videoInfo.buttonLabel || '▶ 유튜브에서 영상 바로 보기', link_type: 'WL', youtube_app: true, webzine_anchor: anchor, url: videoInfo.defaultUrl },
            { name: tFirst(spec.btn.replace(/^▶\s*/, ''), 14), link_type: 'WL', webzine_anchor: anchor, url: baseUrl + anchor }
          ]
        : [{ name: tFirst(spec.btn, 14), link_type: 'WL', webzine_anchor: anchor, url: baseUrl + anchor }];
      return {
        priority: priority,
        spotlight_slot: slot,
        persona_name: personaName,
        persona_icon: personaIcon,
        option_label: opt.answer_text,
        tag: opt.tag,
        condition_desc: condDesc,
        template_id: TOSS_TEMPLATE_ID,
        variables: { '콘텐츠 제목': tFirst(spec.headline, 40), '콘텐츠 소개': body },
        sheet_fallback_strings: fbObj,
        image_ratio: '800x400',
        image_copy: { badge: spec.badge, headline: spec.headline, subtext: spec.subtext },
        media_preview: mp,
        body_text_400chars: body,
        buttons: btns,
        cards_800x600: Array.isArray(ctx.defaultCards) ? ctx.defaultCards : []
      };
    };

    return [
      makeBranch('A', 1, '김민지', '🙋‍♀️', optA, '태그 = ' + optA.tag, specA, fbA, '#sec-1', '04:15'),
      makeBranch('B', 2, '박준호', '🙋‍♂️', optB, '나머지 모두 (' + optB.answer_text + ')', specB, fbB, '#sec-2', '05:20')
    ];
  }

  // ★ 캠페인 전체에서 정확히 단 1개 핵심 회차에만 has_spotlight_branch=true + 2종 맞춤 원고 적용
  function applyOnePointSpotlightBranch(master, opts) {
    if (!master || typeof master !== 'object') return master;
    opts = opts || {};
    var t3 = master.tab3_application_form || {};
    var skipQ = !!(t3.skip_custom_question || (master.meta && master.meta.schedule_config && master.meta.schedule_config.skip_form_question));
    var formPair = skipQ ? null : extractFormOptionPair(t3.questions);

    var seq = (master.tab4_interval_messages && Array.isArray(master.tab4_interval_messages.sequence)) ? master.tab4_interval_messages.sequence : [];
    var t5 = Array.isArray(master.tab5_date_messages) ? master.tab5_date_messages : [];
    var intervalEnabled = !(master.tab4_interval_messages && master.tab4_interval_messages.enabled === false) &&
      !(master.meta && master.meta.schedule_config && master.meta.schedule_config.interval_config && master.meta.schedule_config.interval_config.enabled === false);

    // 먼저 모든 회차를 공통 단일 원고(has_spotlight_branch: false, branches 1개)로 초기화
    var resetToCommon = function (stepObj, defaultCond) {
      if (!stepObj) return;
      stepObj.has_spotlight_branch = false;
      stepObj.branch_pair = null;
      stepObj.spotlight_meta = null;
      if (Array.isArray(stepObj.branches) && stepObj.branches.length > 0) {
        var b0 = Object.assign({}, stepObj.branches[0], {
          priority: 1,
          condition_desc: defaultCond || '모두 (전체 신청자)'
        });
        stepObj.branches = [b0];
      }
    };
    seq.forEach(function (st) { resetToCommon(st, '모두 (전체 신청자)'); });
    t5.forEach(function (st) { resetToCommon(st, '전체 신청자 동시 발송'); });

    if (!formPair) {
      if (master.meta) {
        master.meta.spotlight_branch = { active: false, target_scope: null, sim_step: null };
      }
      return master;
    }

    // 스포트라이트 대상 딱 1곳 선정: 기본 ④ 간격발송 첫 핵심 회차(seq[1]) -> 없으면 ⑤ 날짜발송(t5[0]) -> 없으면 ③ 첫 알림톡(seq[0])
    var targetStep = null;
    var targetScope = null;
    var simStep = null;
    if (intervalEnabled && seq.length >= 2) {
      targetStep = seq[1];
      targetScope = 'tab4_step2';
      simStep = 4;
    } else if (t5.length > 0) {
      targetStep = t5[0];
      targetScope = 'tab5_slot1';
      simStep = 5;
    } else if (seq.length >= 1) {
      targetStep = seq[0];
      targetScope = 'tab4_step1';
      simStep = 3;
    }

    if (!targetStep) {
      if (master.meta) master.meta.spotlight_branch = { active: false, target_scope: null, sim_step: null };
      return master;
    }

    var channel = (master.meta && master.meta.brand_name) || (master.partner_info && master.partner_info.channel_name) || '맞춤 브랜드';
    var topic = opts.topic || (master.tab1_basic_settings && master.tab1_basic_settings.thumbnail_500x280 && master.tab1_basic_settings.thumbnail_500x280.headline) || channel;
    var baseUrl = (master.meta && master.meta.webzine_base_url) || 'https://gomawartalk.com';
    var firstSheet = opts.firstSheet || '고객진단.유형';
    var videoInfo = opts.videoInfo || { isVideo: !!(master.tab4_interval_messages && master.tab4_interval_messages.has_video_media), badge: '▶ YOUTUBE', defaultUrl: 'https://www.youtube.com/watch?v=gomawartalk' };
    var aiPair = opts.aiPair || (Array.isArray(targetStep._rawAiPair) ? targetStep._rawAiPair : null);
    var defaultCards = (targetStep.branches && targetStep.branches[0] && Array.isArray(targetStep.branches[0].cards_800x600)) ? targetStep.branches[0].cards_800x600 : [];

    var pair = buildSpotlightBranchPair({
      optA: formPair.optA,
      optB: formPair.optB,
      questionText: formPair.question_text,
      topic: topic,
      channel: channel,
      baseUrl: baseUrl,
      firstSheet: firstSheet,
      templateType: targetStep.template_type || 'FREE_FRIENDTALK',
      videoInfo: videoInfo,
      promoOffer: opts.promoOffer || null,
      aiPair: aiPair,
      defaultCards: defaultCards
    });

    targetStep.has_spotlight_branch = true;
    targetStep.branch_pair = pair;
    targetStep.branches = pair.slice();
    targetStep.spotlight_meta = {
      question_text: formPair.question_text,
      optionA: { label: formPair.optA.answer_text, tag: formPair.optA.tag, persona: '김민지', icon: '🙋‍♀️' },
      optionB: { label: formPair.optB.answer_text, tag: formPair.optB.tag, persona: '박준호', icon: '🙋‍♂️' }
    };
    delete targetStep._rawAiPair;

    if (master.meta) {
      master.meta.spotlight_branch = {
        active: true,
        target_scope: targetScope,
        sim_step: simStep,
        optionA: formPair.optA.answer_text,
        optionB: formPair.optB.answer_text
      };
    }
    return master;
  }

  // ★ V2.6 동적 발송 주기 판별기 (+1일/+3일 하드코딩 폐지: 월간/주간/행사 D-Day/단기 자동 분기)
  function detectCampaignCadence(seedText) {
    var s = String(seedText || '');
    if (/매월|월간|한\s*달|달마다|정기\s*인터뷰|월간지|매달|AFTER_1_MONTH/i.test(s)) {
      return {
        type: 'MONTHLY',
        label: '월간 정기 연재',
        step1: {
          timing: 'IMMEDIATE',
          shortLabel: '신청 즉시',
          chatDateOffsetDays: 0,
          sendTimeLabel: '방금 전'
        },
        step2: {
          timing: 'AFTER_1_MONTH_1000',
          shortLabel: '+1개월 뒤',
          badge: '🗓️ 한 달이 지났습니다 · 월간 1호 정기 발송',
          sub: '약속한 다음 달 정기 소식이 자동으로 도착합니다',
          chatDateOffsetDays: 30,
          sendTimeLabel: '오전 10:00'
        },
        step3: {
          timing: 'AFTER_2_MONTHS_1000',
          shortLabel: '+2개월 뒤',
          badge: '🗓️ 두 달째 · 월간 2호 정기 연재',
          sub: '매월 거르지 않고 관계가 깊어지는 정기 발송',
          chatDateOffsetDays: 60,
          sendTimeLabel: '오전 10:00'
        },
        step4: {
          timing: 'AFTER_3_MONTHS_1000',
          shortLabel: '+3개월 뒤',
          badge: '🗓️ 세 달째 · 월간 3호 정기 연재',
          sub: '세 번째 월간 광고 메시지로 단골 팬덤을 완성합니다',
          chatDateOffsetDays: 90,
          sendTimeLabel: '오전 10:00'
        }
      };
    }
    if (/매주|주간|주보|챌린지|일주일|주\s*1회|AFTER_7_DAYS/i.test(s)) {
      return {
        type: 'WEEKLY',
        label: '주간 정기 소통',
        step1: {
          timing: 'IMMEDIATE',
          shortLabel: '신청 즉시',
          chatDateOffsetDays: 0,
          sendTimeLabel: '방금 전'
        },
        step2: {
          timing: 'AFTER_7_DAYS_0900',
          shortLabel: '다음 주(2회)',
          badge: '📅 일주일이 지났습니다 · 주간 2회차 발송',
          sub: '매주 정해진 시간에 다음 편 소식이 도착합니다',
          chatDateOffsetDays: 7,
          sendTimeLabel: '오전 09:00'
        },
        step3: {
          timing: 'AFTER_14_DAYS_0900',
          shortLabel: '2주 뒤(3회)',
          badge: '📅 2주째 · 주간 3회차 정기 발송',
          sub: '꾸준한 주간 소통으로 신뢰가 자연스럽게 쌓입니다',
          chatDateOffsetDays: 14,
          sendTimeLabel: '오전 09:00'
        },
        step4: {
          timing: 'AFTER_21_DAYS_0900',
          shortLabel: '3주 뒤(4회)',
          badge: '📅 3주째 · 주간 4회차 전환 안내',
          sub: '3주간 쌓인 신뢰를 실제 참여·신청으로 이어갑니다',
          chatDateOffsetDays: 21,
          sendTimeLabel: '오전 09:00'
        }
      };
    }
    if (/개소식|세미나|설명회|집회|부흥회|행사|출판기념회|강연|포럼|콘서트|D-3|당일\s*안내|EVENT_D_MINUS/i.test(s)) {
      return {
        type: 'EVENT',
        label: '행사 D-Day 리마인드',
        step1: {
          timing: 'IMMEDIATE',
          shortLabel: '접수 확인',
          chatDateOffsetDays: 0,
          sendTimeLabel: '방금 전'
        },
        step2: {
          timing: 'EVENT_D_MINUS_3_0900',
          shortLabel: '행사 3일 전',
          badge: '⏰ 행사 3일 전입니다 · 사전 리마인드',
          sub: '참석 일정과 오시는 길 안내가 자동 발송됩니다',
          chatDateOffsetDays: 4,
          sendTimeLabel: '오전 09:00'
        },
        step3: {
          timing: 'EVENT_DAY_MORNING_0830',
          shortLabel: '행사 당일',
          badge: '🔔 행사 당일 오전 · 현장 입장 안내',
          sub: '놓치지 않도록 당일 최종 안내가 도착합니다',
          chatDateOffsetDays: 7,
          sendTimeLabel: '오전 08:30'
        },
        step4: {
          timing: 'EVENT_AFTER_1_DAY_1000',
          shortLabel: '행사 다음 날',
          badge: '💌 행사 다음 날 · 감사 및 후속 안내',
          sub: '참석 감사 인사와 함께 후속 자료·상담을 안내합니다',
          chatDateOffsetDays: 8,
          sendTimeLabel: '오전 10:00'
        }
      };
    }
    return {
      type: 'SHORT',
      label: '단기 집중 안내',
      step1: {
        timing: 'IMMEDIATE',
        shortLabel: '즉시 알림톡',
        chatDateOffsetDays: 0,
        sendTimeLabel: '방금 전'
      },
      step2: {
        timing: 'AFTER_1_DAY_0900',
        shortLabel: '+1일 뒤',
        badge: '🌙 하루가 지났습니다 · D+1 오전 09:00',
        sub: '선택하신 답변에 맞춘 광고 메시지가 자동 발송됩니다',
        chatDateOffsetDays: 1,
        sendTimeLabel: '오전 09:00'
      },
      step3: {
        timing: 'AFTER_3_DAYS_0900',
        shortLabel: '+3일 뒤',
        badge: '🌅 3일이 지났습니다 · D+3 오전 10:00',
        sub: '핵심 사례·커리큘럼 카드가 자동 도착합니다',
        chatDateOffsetDays: 3,
        sendTimeLabel: '오전 10:00'
      },
      step4: {
        timing: 'AFTER_7_DAYS_0900',
        shortLabel: '+7일 뒤',
        badge: '✨ 일주일 뒤 · D+7 마감 혜택 안내',
        sub: '채널 친구 전용 최종 혜택·상담 안내가 자동 발송됩니다',
        chatDateOffsetDays: 7,
        sendTimeLabel: '오전 10:00'
      }
    };
  }

  // ★ V2.6 영상·유튜브 콘텐츠 감지 (인터뷰 영상 / 유튜브 / 쇼츠 캠페인 시 16:9 유튜브 카드 & 앱 연결 버튼 자동 주입)
  function detectVideoMedia(seedText) {
    var s = String(seedText || '');
    var isVideo = /영상|유튜브|youtube|쇼츠|shorts|인터뷰\s*영상|강의\s*영상|동영상|비디오/i.test(s);
    return {
      isVideo: isVideo,
      badge: '▶ YOUTUBE',
      buttonLabel: '▶ 유튜브에서 영상 바로 보기',
      defaultUrl: 'https://www.youtube.com/watch?v=gomawartalk'
    };
  }

  TOSS.assembleCampaign = function (g, A, partner, extra) {
    g = (g && typeof g === 'object') ? g : {};
    extra = extra || {};
    partner = partner || {};
    var fb = TOSS.fallbackContent(A, partner);
    var now = new Date(), p2 = function (n) { return String(n).padStart(2, '0'); };
    var ymd = now.getFullYear() + p2(now.getMonth() + 1) + p2(now.getDate());
    var rawBrand = String(extra.brandName || partner.brandName || partner.businessName || partner.channel_name || '').trim();
    if (/(?:\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8|\uD30C\uD2B8\uB108\uB2D8)\s*$/.test(rawBrand)) rawBrand = '';
    var channel = rawBrand || '맞춤 브랜드 채널';

    var gT1 = g.tab1_basic_settings || {}, fT1 = fb.tab1_basic_settings;
    var th = Object.assign({}, fT1.thumbnail_500x280, gT1.thumbnail_500x280 || {});
    var gBlocks = g.tab2_landing_content && g.tab2_landing_content.blocks_1000px;
    var blocks = (Array.isArray(gBlocks) && gBlocks.length === 5) ? gBlocks : fb.tab2_landing_content.blocks_1000px;
    blocks = blocks.map(function (b, i) {
      var f = fb.tab2_landing_content.blocks_1000px[i];
      var o = Object.assign({}, f, b);
      o.step = i + 1;
      if (o.step === 1) {
        o.title = stripInternalBackEndMeta(o.title || '');
        o.subtitle = stripInternalBackEndMeta(o.subtitle || '');
        var deduped = deduplicateHeroSlots(o.tag || '', o.title || '');
        o.tag = deduped.eyebrow;
        o.title = deduped.title;
      }
      if (o.step === 1 || o.step === 3 || o.step === 4) {
        o.show_visual = true;
        o.imagePrompt = ensureImagePromptSuffix(o.imagePrompt || f.imagePrompt);
      }
      if (o.step === 5) o.arrow_text = stripInternalBackEndMeta(String(o.arrow_text || f.arrow_text).replace(/\uBCF4\uB77C\uC0C9\s*/g, ''));
      return o;
    });
    th.imagePrompt = ensureImagePromptSuffix(th.imagePrompt || fT1.thumbnail_500x280.imagePrompt);

    // 신청폼 질문 (최대 2문항, 보기 2개 이상인 것만 채택 · 파트너 서술문 자동 고객질문화 & 명시 선택지 최우선 보존)
    var gq = g.tab3_application_form && g.tab3_application_form.questions;
    var rawQs = (Array.isArray(gq) ? gq : []).filter(function (q) { return q && q.question_text && Array.isArray(q.options) && q.options.length >= 2; }).slice(0, 2);
    if (!rawQs.length) rawQs = fb.tab3_application_form.questions;
    var rawQ2Source = String((A && A[7]) || '').trim();
    var parsedQ2Source = rawQ2Source ? parseSurveyQuestionFromAnswer(rawQ2Source, [A && A[1], channel].filter(Boolean).join(' '), 0) : null;
    if (parsedQ2Source && rawQs.length > 0) {
      if (parsedQ2Source.hasExplicitOptions) {
        // 파트너가 따옴표/괄호 등으로 직접 적은 선택지가 있으면 AI/폴백보다 최우선 반영!
        rawQs[0] = Object.assign({}, rawQs[0], {
          question_text: isPartnerNarrativeQuestion(rawQs[0].question_text) || rawQs[0].question_text === rawQ2Source
            ? parsedQ2Source.question_text
            : convertPartnerNarrativeToCustomerQuestion(rawQs[0].question_text, parsedQ2Source.options.map(function (o) { return o.answer_text; }), channel),
          options: parsedQ2Source.options
        });
      } else if (isPartnerNarrativeQuestion(rawQs[0].question_text)) {
        rawQs[0] = Object.assign({}, rawQs[0], {
          question_text: convertPartnerNarrativeToCustomerQuestion(rawQs[0].question_text, rawQs[0].options.map(function (o) { return o.answer_text; }), channel)
        });
      }
    }
    var firstSheet = '';
    var questions = rawQs.map(function (q, qi) {
      var cleanQText = convertPartnerNarrativeToCustomerQuestion(String(q.question_text), (q.options || []).map(function (o) { return o && o.answer_text; }), channel);
      return {
        order: qi + 1, type: 'MULTIPLE_CHOICE', required: true, question_text: cleanQText,
        options: q.options.slice(0, 5).map(function (op, oi) {
          var sf = String(op.sheet_field || ('고객진단.항목' + (qi + 1)));
          if (sf.indexOf('.') === -1) sf = '고객진단.' + sf;
          if (!firstSheet) firstSheet = sf;
          return {
            answer_text: String(op.answer_text || ('선택지 ' + (oi + 1))),
            actions_after_save: [
              { action_type: 'TAG', operation: 'ATTACH', target: String(op.tag || ('태그_' + (qi + 1) + '_' + (oi + 1))) },
              { action_type: 'SHEET', data_type: 'STRING', operation: 'ATTACH', field_name: sf, value: String(op.sheet_value || ('값' + (oi + 1))) }
            ]
          };
        })
      };
    });
    var fbSheet = {}; fbSheet[firstSheet] = '고객님';

    var promoOffer = extra.promoOffer || extractPromoOfferFromAnswers(A);
    var baseUrl = 'https://gomawartalk.com/webzine/' + ymd + '.html';
    var gSeq = g.tab4_sequence;
    var rawSeq = (Array.isArray(gSeq) && gSeq.length >= 2) ? gSeq.slice(0, 5) : fb.tab4_sequence.slice();
    // V3.0 황금 비율(알림톡 1 : 광고 3) 보장: AI가 3단계까지만 생성한 경우 4번째 광고 스텝 자동 보강
    while (rawSeq.length < 4) {
      rawSeq.push(fb.tab4_sequence[rawSeq.length] || fb.tab4_sequence[3]);
    }

    var cadenceSeed = [
      extra.cadenceSeed,
      A && A[1], A && A[2], A && A[5], A && A[8],
      channel, th.headline,
      rawSeq.map(function (s) { return (s && (s.timing || '') + ' ' + (s.body_text || '') + ' ' + (s.content_intro || '') + ' ' + (s.headline || '')) || ''; }).join(' ')
    ].filter(Boolean).join(' ');
    var cadence = detectCampaignCadence(cadenceSeed);
    var videoInfo = detectVideoMedia(cadenceSeed);

    var sequence = rawSeq.map(function (s, idx) {
      var cadStep = idx === 0 ? cadence.step1 : (idx === 1 ? cadence.step2 : (idx === 2 ? cadence.step3 : (cadence.step4 || cadence.step3)));
      var tt = s.template_type || (idx === 0 ? 'ALIMTALK' : idx === 1 ? 'FREE_FRIENDTALK' : idx === 2 ? 'BRAND_CAROUSEL' : 'FREE_FRIENDTALK');
      var cards = (Array.isArray(s.cards) && s.cards.length >= 2 ? s.cards : fb.tab4_sequence[2].cards).slice(0, 6).map(function (c, ci) {
        return {
          card_index: ci + 1, header_20chars: tFirst(c.header_20chars || ('카드 ' + (ci + 1)), 20), body_180chars: tFirst(c.body_180chars || '', 180),
          button_8chars: tFirst(c.button_8chars || '자세히보기', 8), webzine_anchor: ci === 0 ? '#sec-1' : '#sec-cta', button_url: baseUrl + (ci === 0 ? '#sec-1' : '#sec-cta')
        };
      });
      var anchor = '#sec-' + Math.min(idx + 1, 3);
      var rawTiming = String(s.timing || '').trim();
      var resolvedTiming = cadStep.timing;
      if (cadence.type === 'SHORT' && rawTiming) resolvedTiming = rawTiming;

      var mediaPreview = null;
      var stepButtons = [{ name: tFirst(s.btn_name || '자세히 보기', 14), link_type: 'WL', webzine_anchor: anchor, url: baseUrl + anchor }];
      var bodyText = s.body_text || ('#{이름}님! #{@' + firstSheet + '} 맞춤 안내를 보내드려요.');

      if (videoInfo.isVideo && idx >= 1) {
        var epTitle = idx === 1
          ? (cadence.type === 'MONTHLY' ? ('[월간 1호 인터뷰] ' + tFirst(th.headline, 22)) : ('[핵심 인터뷰 영상] ' + tFirst(th.headline, 22)))
          : (cadence.type === 'MONTHLY' ? ('[월간 2호 인터뷰] ' + tFirst(th.headline, 22)) : ('[후속 인터뷰 영상] ' + tFirst(th.headline, 22)));
        mediaPreview = {
          type: 'YOUTUBE',
          badge: videoInfo.badge,
          duration: idx === 1 ? '04:32' : '06:18',
          title: tFirst(epTitle, 38),
          url: videoInfo.defaultUrl
        };
        stepButtons = [{
          name: videoInfo.buttonLabel,
          link_type: 'WL',
          youtube_app: true,
          webzine_anchor: anchor,
          url: videoInfo.defaultUrl
        }];
        if (cadence.type === 'MONTHLY' && (!s.body_text || /어제 받아보신/.test(s.body_text))) {
          bodyText = idx === 1
            ? ('#{이름}님, 이번 달 정기 인터뷰 영상이 공개되었습니다.\n▶ 맞춤 안내 : #{@' + firstSheet + '} 주제로 선정한 실전 사례 인터뷰와 핵심 체크포인트')
            : ('#{이름}님, 두 번째 월간 인터뷰 영상이 도착했습니다.\n▶ 맞춤 안내 : #{@' + firstSheet + '} 심화 Q&A와 현장 노하우를 유튜브에서 바로 확인해 보세요.');
        }
      } else if (cadence.type === 'MONTHLY' && idx >= 1 && (!s.body_text || /어제 받아보신/.test(s.body_text))) {
        bodyText = idx === 1
          ? ('#{이름}님, 이번 달 정기 브리핑이 도착했습니다.\n▶ 맞춤 안내 : #{@' + firstSheet + '} 고객을 위한 실전 체크리스트와 이달의 핵심 요약')
          : ('#{이름}님, 두 번째 달 정기 브리핑을 보내드립니다.\n▶ 맞춤 안내 : #{@' + firstSheet + '} 후속 실천 가이드와 주요 일정을 확인해 보세요.');
      }

      var rawIntro = s.content_intro || '신청이 정상 접수되었습니다. 신청 내역과 상세 안내는 아래 버튼에서 바로 확인해 보세요.';
      var safeIntro = (tt === 'ALIMTALK') ? stripAlimtalkPromoCopy(rawIntro, channel || th.headline) : rawIntro;
      var safeBody = (tt === 'ALIMTALK') ? stripAlimtalkPromoCopy(bodyText, channel || th.headline) : bodyText;
      var safeTitle = (tt === 'ALIMTALK')
        ? tFirst((s.content_title || (th.headline + ' 신청 접수 확인')).replace(ALIMTALK_PROMO_RE, '').replace(/\s{2,}/g, ' ').trim() || (channel + ' 신청 접수 확인'), 40)
        : tFirst(s.content_title || (th.headline + ' 안내'), 40);
      if (tt === 'ALIMTALK') { ALIMTALK_PROMO_RE.lastIndex = 0; }

      // ★ V3.1 파트너가 Q1/Q3/Q4에 쿠폰·할인 혜택을 입력한 경우 ④ 첫 번째 광고 메시지(idx === 1) 본문과 버튼에 100% 반영!
      if (idx === 1 && tt !== 'ALIMTALK' && promoOffer && promoOffer.hasPromo && promoOffer.phrase) {
        if (safeBody.indexOf(promoOffer.phrase) === -1) {
          safeBody = safeBody + '\n🎁 ' + promoOffer.phrase + ' 혜택을 아래 버튼에서 바로 받아가세요!';
        }
        if (promoOffer.buttonLabel) {
          stepButtons = [{ name: tFirst(promoOffer.buttonLabel, 14), link_type: 'WL', webzine_anchor: anchor, url: baseUrl + anchor }];
        }
      }

      return {
        step: idx + 1,
        timing: resolvedTiming,
        step_short_label: cadStep.shortLabel,
        timewarp_badge: cadStep.badge || '',
        timewarp_sub: cadStep.sub || '',
        chat_date_offset_days: cadStep.chatDateOffsetDays,
        send_time_label: cadStep.sendTimeLabel,
        media_preview: mediaPreview,
        template_type: tt, template_id: TOSS_TEMPLATE_ID,
        has_spotlight_branch: false,
        branch_pair: null,
        _rawAiPair: Array.isArray(s.branch_pair) && s.branch_pair.length >= 2 ? s.branch_pair : null,
        branches: [{
          priority: 1, condition_desc: '모두 (전체 신청자)', template_id: TOSS_TEMPLATE_ID,
          variables: { '콘텐츠 제목': safeTitle, '콘텐츠 소개': safeIntro || '신청이 정상 접수되었습니다. 신청 내역과 상세 안내는 아래 버튼에서 바로 확인해 보세요.' },
          sheet_fallback_strings: fbSheet, image_ratio: '800x400',
          image_copy: { badge: (idx === 1 && promoOffer && promoOffer.hasPromo) ? tFirst(promoOffer.phrase, 20) : (s.badge || th.badge), headline: s.headline || th.headline, subtext: s.subtext || th.subtext },
          media_preview: mediaPreview,
          body_text_400chars: safeBody,
          buttons: stepButtons,
          cards_800x600: cards
        }]
      };
    });

    var useWebzine = (typeof g.use_webzine === 'boolean') ? g.use_webzine : fb.use_webzine;
    var wz = (g.webzine_studio && Array.isArray(g.webzine_studio.sections) && g.webzine_studio.sections.length >= 2) ? g.webzine_studio : fb.webzine_studio;
    var gBa = g.brand_assets || {};
    var themeSeed = [A && A[1], A && A[2], A && A[5], channel, th.headline].filter(Boolean).join(' ');
    var smartTheme = detectSmartEditorialTheme(themeSeed);

    var builtMaster = {
      source_platform: 'NATIVE',
      credit_balance: null,
      external_mapping: null,
      meta: { schema_version: '2.0', brand_name: channel, campaign_id: ymd + '_' + String(channel).replace(/\s+/g, '') + '_01', created_at: now.toISOString(), mode: 'FULL_SET', use_webzine: !!useWebzine, webzine_base_url: baseUrl, source: 'partner_bot_toss8', auto_generate_visuals: true, message_ratio: { alimtalk: 1, ad: 3, label: '알림톡 1 : 광고 3' } },
      partner_info: { owner_name: partner.ownerName || '', phone: partner.phone || '', email: partner.email || '', channel_name: channel, channel_id_num: '', current_plan: 'STARTER', pro_upgrade_requested: false, industry_code: 'custom_ai', track_id: '' },
      brand_assets: { primary_color: gBa.primary_color || smartTheme.primary, secondary_color: gBa.secondary_color || smartTheme.secondary, font_theme: gBa.font_theme || 'modern', logo_base64: null, block_images_base64: { block_1: null, block_2: null, block_3: null, block_4: null, block_5: null } },
      tab1_basic_settings: {
        channel_name: channel,
        thumbnail_500x280: th, title_30chars: enforceAdminTitleLimit(gT1.title_30chars || fT1.title_30chars, 30), description: stripInternalBackEndMeta(gT1.description || fT1.description),
        apply_btn_text: stripInternalBackEndMeta(gT1.apply_btn_text || fT1.apply_btn_text), cancel_btn_text: gT1.cancel_btn_text || fT1.cancel_btn_text,
        video_preview: videoInfo.isVideo ? { enabled: true, badge: videoInfo.badge, title: tFirst(th.headline + ' 소개 영상', 34), duration: '03:20', url: videoInfo.defaultUrl } : null,
        show_apply_btn: true, show_top_bar: true, form_only_mode: false, failure_notice_alimtalk: true, friendtalk_rescue_2times: true, marketing_consent_popup: true
      },
      tab2_landing_content: { output_mode: 'FULL', bg_color: smartTheme.secondary, use_shorts_landing: !!videoInfo.isVideo, shorts_youtube_url: videoInfo.isVideo ? videoInfo.defaultUrl : '', blocks_1000px: blocks, branch_links: ['', '', '', '', ''] },
      tab3_application_form: {
        is_active: true,
        form_title: (g.tab3_application_form && g.tab3_application_form.form_title) || fb.tab3_application_form.form_title,
        form_guide_text: (g.tab3_application_form && g.tab3_application_form.form_guide_text) || fb.tab3_application_form.form_guide_text,
        questions: questions
      },
      tab4_interval_messages: {
        quick_single_mode: false,
        exclude_days: ['SAT', 'SUN'],
        cadence_type: cadence.type,
        cadence_label: cadence.label,
        has_video_media: !!videoInfo.isVideo,
        sequence: sequence
      },
      tab5_date_messages: [{ quick_single_mode: false, send_datetime: ymd.slice(0, 4) + '-' + ymd.slice(4, 6) + '-' + ymd.slice(6, 8) + ' 10:00', title: tFirst(th.headline, 24) + ' — 일정 안내', template_type: 'BRAND_CAROUSEL', has_spotlight_branch: false, branch_pair: null, branches: [Object.assign({}, sequence[sequence.length - 1].branches[0], { priority: 1, condition_desc: '전체 신청자 동시 발송' })] }],
      webzine_studio: wz
    };
    applyOnePointSpotlightBranch(builtMaster, {
      topic: (A && A[1]) || th.headline,
      firstSheet: firstSheet,
      videoInfo: videoInfo,
      promoOffer: promoOffer
    });
    return sanitizeObject(builtMaster);
  };

  TOSS.generateCampaign = function (ctx) {
    var p = TOSS.buildGenerationPrompt(ctx);
    return TOSS.callAI({ mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token, system: p.system, user: p.user, temperature: 0.55, maxOutputTokens: 8192 })
      .then(function (raw) {
        var obj = extractJson(raw);
        if (!obj) throw new Error('AI 제작 결과를 읽지 못했어요. 다시 시도해 주세요.');
        return TOSS.assembleCampaign(obj, ctx.answers, ctx.partner);
      });
  };

  TOSS._lastWarmupAtByUrl = TOSS._lastWarmupAtByUrl || {};

  TOSS.warmupProxy = function (proxyUrl, opts) {
    opts = opts || {};
    var u = String(proxyUrl || '').trim();
    if (!u || typeof fetch !== 'function') return Promise.resolve({ ok: false, skipped: true });
    var now = Date.now();
    var minGapMs = Number(opts.minGapMs) || 45000;
    if (!opts.force && TOSS._lastWarmupAtByUrl[u] && (now - TOSS._lastWarmupAtByUrl[u]) < minGapMs) {
      return Promise.resolve({ ok: true, cached: true });
    }
    TOSS._lastWarmupAtByUrl[u] = now;
    return TOSS.postProxy(u, { action: 'get_daily_slot_status', warmup: true }, {
      allowErrorPayload: true,
      timeoutMs: Number(opts.timeoutMs) || 12000
    }).catch(function () {
      return { ok: false, warmupError: true };
    });
  };

  function isRetryableSubmitFailure_(err, data) {
    if (data && typeof data === 'object') {
      if (data.quotaExceeded || data.errorCode === 'DAILY_FREE_SLOT_CLOSED' || data.code === 'PHONE_REQUIRED' || data.code === 'UNAUTHORIZED') {
        return false;
      }
      if (data.code === 'SERVER_BUSY' || data.serverBusy === true) {
        return true;
      }
      return false;
    }
    if (!err) return false;
    if (err.data && (err.data.quotaExceeded || err.data.errorCode === 'DAILY_FREE_SLOT_CLOSED' || err.data.code === 'PHONE_REQUIRED' || err.data.code === 'UNAUTHORIZED')) {
      return false;
    }
    var msg = String(err.message || err || '');
    var code = String(err.code || err.name || '');
    if (/HTTP\s*4\d\d/i.test(msg)) return false;
    if (code === 'AbortError' || code === 'REQUEST_TIMEOUT' || code === 'LOCAL_TEST_GUARD') {
      return code !== 'LOCAL_TEST_GUARD';
    }
    if (/HTTP\s*5\d\d|timeout|network|failed to fetch|load failed|unexpected token|json|server_busy/i.test(msg)) {
      return true;
    }
    if (err.name === 'TypeError' || err.name === 'SyntaxError') return true;
    return false;
  }

  TOSS.submitCampaign = function (proxyUrl, tokenOrOpts, master) {
    var opts = (tokenOrOpts && typeof tokenOrOpts === 'object')
      ? tokenOrOpts
      : { partnerToken: String(tokenOrOpts || '') };
    var m = (master && typeof master === 'object') ? master : {};
    var pInfo = (m.partner_info && typeof m.partner_info === 'object') ? m.partner_info : {};
    var mMeta = (m.meta && typeof m.meta === 'object') ? m.meta : {};
    var t1Land = (m.tab1_landing && typeof m.tab1_landing === 'object') ? m.tab1_landing : {};
    var t1Basic = (m.tab1_basic_settings && typeof m.tab1_basic_settings === 'object') ? m.tab1_basic_settings : {};
    var a5Basic = (m.admin_5tabs && m.admin_5tabs.admin_tab1_basic && typeof m.admin_5tabs.admin_tab1_basic === 'object') ? m.admin_5tabs.admin_tab1_basic : {};
    var resolvedKakaoId = String(opts.kakao_user_id || opts.kakaoId || pInfo.kakao_user_id || '').trim();
    var resolvedName = String(opts.name || pInfo.owner_name || '').trim();
    var resolvedNick = String(opts.kakaoNickname || opts.kakao_nickname || pInfo.kakao_nickname || pInfo.kakaoNickname || '').trim();
    var resolvedPhone = String(opts.phone || pInfo.phone || '').trim();
    var resolvedRole = String(opts.role || pInfo.role || '').trim();
    var resolvedPlan = String(opts.plan || opts.tier || pInfo.tier || '').trim();
    var resolvedSessionToken = String(opts.sessionToken || opts.userToken || opts.partnerToken || '').trim();
    var resolvedChannel = String(opts.channelName || opts.channel_name || pInfo.channel_name || mMeta.brand_name || t1Basic.channel_name || '').trim();
    var resolvedPartnerName = String(opts.partnerName || opts.partner_name || resolvedChannel || '').trim();
    var resolvedBrandName = String(opts.brandName || opts.brand_name || mMeta.brand_name || pInfo.brand_name || resolvedChannel || '').trim();
    var resolvedTitle = String(opts.campaignTitle || t1Land.admin_title || t1Basic.title_30chars || a5Basic.title || mMeta.campaign_title || resolvedBrandName || resolvedChannel || '').trim();
    var resolvedIndustry = String(opts.industry || pInfo.sub_industry || pInfo.industry_label || pInfo.industry_code || mMeta.industry_code || '').trim();
    var resolvedHandoff = String(opts.handoff_status || m.handoff_status || mMeta.handoff_status || '').trim();
    var resolvedV10Tier = String(opts.v10PlanTier || opts.v10_plan_tier || m.v10PlanTier || mMeta.v10PlanTier || '').trim();
    var resolvedPaidOrderId = String(opts.paidOrderId || opts.paid_order_id || m.paidOrderId || mMeta.paidOrderId || '').trim();
    var resolvedQueueLane = String(opts.queueLane || opts.queue_lane || m.queueLane || mMeta.queueLane || '').trim();
    var resolvedExistingFileId = String(opts.existingFileId || opts.fileId || mMeta.existing_file_id || '').trim();
    var resolvedClientDraftId = String(
      opts.clientDraftId || opts.client_draft_id ||
      m.clientDraftId || mMeta.clientDraftId ||
      (m._SYS_META && m._SYS_META.clientDraftId) ||
      ('draft_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8))
    ).trim();
    if (m && typeof m === 'object') {
      m.clientDraftId = resolvedClientDraftId;
      if (!m.meta || typeof m.meta !== 'object') m.meta = {};
      m.meta.clientDraftId = resolvedClientDraftId;
      if (!m._SYS_META || typeof m._SYS_META !== 'object') m._SYS_META = {};
      m._SYS_META.clientDraftId = resolvedClientDraftId;
    }
    var resolvedSearchId = String(
      opts.channelSearchId || opts.channel_search_id ||
      (m.campaign_core_context && m.campaign_core_context.kakao_channel_link && m.campaign_core_context.kakao_channel_link.channel_search_id) ||
      (mMeta.campaign_core_context && mMeta.campaign_core_context.kakao_channel_link && mMeta.campaign_core_context.kakao_channel_link.channel_search_id) ||
      ''
    ).trim();
    var resolvedApplicantPhone = String(opts.applicantPhone || opts.applicant_phone || '').trim();
    var payloadBody = {
      action: 'submit_campaign',
      clientDraftId: resolvedClientDraftId,
      partnerToken: opts.partnerToken || opts.userToken || resolvedSessionToken,
      userToken: opts.userToken || resolvedSessionToken,
      sessionToken: resolvedSessionToken,
      kakao_user_id: resolvedKakaoId,
      kakaoId: resolvedKakaoId,
      name: resolvedName,
      kakaoNickname: resolvedNick,
      phone: resolvedPhone || resolvedApplicantPhone,
      applicantPhone: resolvedApplicantPhone || resolvedPhone,
      role: resolvedRole,
      plan: resolvedPlan,
      tier: resolvedPlan,
      v10PlanTier: resolvedV10Tier,
      paidOrderId: resolvedPaidOrderId,
      partnerName: resolvedPartnerName,
      channelName: resolvedChannel,
      brandName: resolvedBrandName,
      channelSearchId: resolvedSearchId,
      campaignTitle: resolvedTitle,
      industry: resolvedIndustry,
      handoff_status: resolvedHandoff,
      adminBypass: !!opts.adminBypass,
      skip_image_gen: opts.skip_image_gen !== false,
      auth: {
        kakao_user_id: resolvedKakaoId,
        kakaoId: resolvedKakaoId,
        name: resolvedName,
        kakaoNickname: resolvedNick,
        phone: resolvedPhone || resolvedApplicantPhone,
        role: resolvedRole,
        plan: resolvedPlan,
        partnerName: resolvedPartnerName,
        userToken: opts.userToken || resolvedSessionToken,
        sessionToken: resolvedSessionToken,
        adminBypass: !!opts.adminBypass
      },
      payload: master
    };
    if (resolvedQueueLane) payloadBody.queueLane = resolvedQueueLane;
    if (resolvedExistingFileId) {
      payloadBody.fileId = resolvedExistingFileId;
      payloadBody.existingFileId = resolvedExistingFileId;
    }
    if (opts.visualAssetUpdate === true || opts.mergeVisualAssets === true) {
      payloadBody.visualAssetUpdate = true;
      payloadBody.mergeVisualAssets = true;
    }
    if (typeof opts.visualAssetCount === 'number' && Number.isFinite(opts.visualAssetCount)) {
      payloadBody.visualAssetCount = Math.max(0, Math.floor(opts.visualAssetCount));
    }
    if (opts.skipGoogleChatAlert === true) {
      payloadBody.skipGoogleChatAlert = true;
    }

    var timeoutMs = Number(opts.timeoutMs) || 35000;
    var retryDelayMs = (opts.retryDelayMs !== undefined && Number.isFinite(Number(opts.retryDelayMs)))
      ? Math.max(0, Number(opts.retryDelayMs))
      : 1200;
    var allowAutoRetry = opts.disableAutoRetry !== true;

    function executeOnce() {
      return TOSS.postProxy(proxyUrl, payloadBody, {
        allowErrorPayload: true,
        timeoutMs: timeoutMs
      });
    }

    return executeOnce().then(function (res) {
      if (allowAutoRetry && isRetryableSubmitFailure_(null, res)) {
        if (typeof opts.onAutoRetry === 'function') {
          try { opts.onAutoRetry({ attempt: 1, reason: (res && (res.code || res.error)) || 'SERVER_BUSY', clientDraftId: resolvedClientDraftId }); } catch (eCb1) {}
        }
        return new Promise(function (resolve) { setTimeout(resolve, retryDelayMs); }).then(function () {
          return executeOnce().then(function (retryRes) {
            if (retryRes && typeof retryRes === 'object') retryRes._autoRetried = true;
            return retryRes;
          });
        });
      }
      return res;
    }).catch(function (err) {
      if (!allowAutoRetry || !isRetryableSubmitFailure_(err, null)) {
        throw err;
      }
      if (typeof opts.onAutoRetry === 'function') {
        try { opts.onAutoRetry({ attempt: 1, error: err, reason: (err && (err.code || err.message)) || 'NETWORK_ERROR', clientDraftId: resolvedClientDraftId }); } catch (eCb2) {}
      }
      return new Promise(function (resolve) { setTimeout(resolve, retryDelayMs); }).then(function () {
        return executeOnce().then(function (retryRes) {
          if (retryRes && typeof retryRes === 'object') retryRes._autoRetried = true;
          return retryRes;
        });
      });
    });
  };

  TOSS.verifyUserAndQuota = function (proxyUrl, payload, opts) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'verifyUserAndQuota' }, payload || {}), Object.assign({
      allowErrorPayload: true,
      timeoutMs: 25000,
      timeoutReason: 'AUTH_TIMEOUT'
    }, opts || {}));
  };

  TOSS.verifyPartner = function (proxyUrl, payload) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'verifyPartner' }, payload || {}));
  };

  /* ─────────────────────────────────────────────────────────────
   * V6.0 파트너 셀프 수정 루프 & 조종석 클라우드 동기화 Proxy 래퍼
   * ───────────────────────────────────────────────────────────── */
  TOSS.listPartnerCampaigns = function (proxyUrl, payload, opts) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'list_partner_campaigns' }, payload || {}), Object.assign({
      allowErrorPayload: true,
      timeoutMs: 25000,
      timeoutReason: 'AUTH_TIMEOUT'
    }, opts || {}));
  };

  TOSS.getPartnerCampaign = function (proxyUrl, payload) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'get_partner_campaign' }, payload || {}), {
      allowErrorPayload: true,
      timeoutMs: 20000
    });
  };

  TOSS.syncBlueprintLead = function (proxyUrl, payload, opts) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'sync_blueprint_lead' }, payload || {}), Object.assign({
      allowErrorPayload: true,
      timeoutMs: 20000
    }, opts || {}));
  };

  TOSS.scanReferenceUrl = function (proxyUrl, url, opts) {
    opts = opts || {};
    var targetUrl = String(url || '').trim();
    if (global && typeof global.__GMT_MOCK_LINK_SCAN === 'function') {
      return Promise.resolve().then(function () {
        return global.__GMT_MOCK_LINK_SCAN(targetUrl, opts);
      });
    }
    if (global && global.__GMT_MOCK_LINK_SCAN && typeof global.__GMT_MOCK_LINK_SCAN === 'object') {
      var mockMap = global.__GMT_MOCK_LINK_SCAN;
      if (mockMap[targetUrl]) return Promise.resolve(JSON.parse(JSON.stringify(mockMap[targetUrl])));
      if (mockMap['*']) return Promise.resolve(JSON.parse(JSON.stringify(mockMap['*'])));
    }
    return TOSS.postProxy(proxyUrl, {
      action: 'scanReferenceUrl',
      url: targetUrl,
      userToken: opts.userToken || '',
      partnerToken: opts.partnerToken || ''
    }, {
      allowErrorPayload: true,
      timeoutMs: Number(opts.timeoutMs) || 18000,
      signal: opts.signal || null
    });
  };

  TOSS.submitPartnerRevision = function (proxyUrl, payload, opts) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'submit_partner_revision' }, payload || {}), Object.assign({
      allowErrorPayload: true,
      timeoutMs: 48000
    }, opts || {}));
  };

  TOSS.requestAdminSetting = function (proxyUrl, payload, opts) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'request_admin_setting' }, payload || {}), Object.assign({
      allowErrorPayload: true,
      timeoutMs: 48000
    }, opts || {}));
  };

  TOSS.confirmProposal = function (proxyUrl, payload, opts) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'confirm_proposal' }, payload || {}), Object.assign({
      allowErrorPayload: true,
      timeoutMs: 48000
    }, opts || {}));
  };

  TOSS.clonePartnerCampaign = function (proxyUrl, payload, opts) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'clone_partner_campaign' }, payload || {}), Object.assign({
      allowErrorPayload: true,
      timeoutMs: 45000
    }, opts || {}));
  };

  TOSS.saveCockpitFinal = function (proxyUrl, payload) {
    return TOSS.postProxy(proxyUrl, Object.assign({ action: 'save_cockpit_final' }, payload || {}), {
      allowErrorPayload: true,
      timeoutMs: 30000
    });
  };

  // ─────────────────────────────────────────────────────────────
  // 7. 5단계 컨설턴트 인터뷰 엔진 (RagInterviewEngine.Consult)
  //    - Step 1: 6대 마스터 분야 + 1줄 세부 업종
  //    - Step 2: 선택 분야 언어로 번역된 6대 운영 플로우 미리보기 + AI 흐름 추천
  //    - Step 3: Tap-to-Edit 주관식 5단계 심층 인터뷰 + 실시간 매뉴얼 검문소(Feasibility Guardrail) + 분리된 기능 Q&A
  //    - Step 4: 브랜드 에셋 수집(로고 · 컬러 5종/직접선택 · 실사 사진 최대 3장 또는 AI 자동 생성)
  //    - Step 5: 최종 요약 컨펌 -> 100% 제로베이스 CampaignMaster.json 생성 & 조종석 직결
  // ─────────────────────────────────────────────────────────────
  var CONSULT = {};
  CONSULT.TOTAL_Q = 5;
  CONSULT.Q_META = [
    {
      n: 1,
      key: 'landing_screen',
      courseLabel: '① 신청페이지',
      label: '① 신청페이지',
      tabRef: '탭 2 · 신청페이지',
      nextCta: '다음: ② 신청 질문 고르기 →',
      analogyBadge: '',
      guideLine: '파트너님의 랜딩페이지(신청페이지) 메인 주제가 됩니다.',
      usageHint: '파트너님의 랜딩페이지(신청페이지) 메인 주제가 됩니다.'
    },
    {
      n: 2,
      key: 'form_question',
      courseLabel: '② 신청질문',
      label: '② 신청질문',
      tabRef: '탭 3 · 신청폼',
      nextCta: '다음: ③ 첫 알림톡 내용 정하기 →',
      analogyBadge: '',
      guideLine: '선택한 답변에 따라 고객에게 꼬리표(태그)가 붙어 맞춤 광고 메시지가 달라집니다.',
      usageHint: '선택한 답변에 따라 고객에게 꼬리표(태그)가 붙어 맞춤 광고 메시지가 달라집니다.'
    },
    {
      n: 3,
      key: 'first_kakao',
      courseLabel: '③ 첫 알림톡',
      label: '③ 첫 알림톡',
      tabRef: '탭 4 · 즉시 확인 알림톡',
      nextCta: '다음: ④ 며칠 뒤 자동 카톡 →',
      analogyBadge: '',
      guideLine: '신청 버튼을 누르자마자 24시간 즉시 도착하는 접수 확인 알림톡입니다.',
      usageHint: '신청 버튼을 누르자마자 1초 만에 도착할 환영·접수확인 첫 알림톡 내용을 담아요.'
    },
    {
      n: 4,
      key: 'interval_auto',
      courseLabel: '④ 며칠뒤 자동',
      label: '④ 며칠뒤 자동',
      tabRef: '탭 4 · 간격발송',
      nextCta: '다음: ⑤ 날짜·시간 지정 카톡 →',
      analogyBadge: '🌱 오늘 신청한 분에겐 내일, 모레 신청한 분에겐 글피! 사람마다 신청한 날부터 순서대로 챙겨줘요.',
      guideLine: '신청한 날부터 며칠 간격으로 자동 발송할 후속 광고 메시지입니다.',
      usageHint: '신청한 날을 기준으로 며칠 간격으로 보낼 자동 안부·정보 카톡(탭 4 간격발송)을 정해요.'
    },
    {
      n: 5,
      key: 'date_reserve',
      courseLabel: '⑤ 날짜지정',
      label: '⑤ 날짜지정',
      tabRef: '탭 5 · 날짜지정 예약',
      nextCta: '완료 · 브랜드 스타일 입력하기 →',
      analogyBadge: '🗓️ 언제 신청했든 상관없이, 지정하신 정확한 날짜와 시각에 다 같이 발송돼요.',
      guideLine: '달력의 특정 날짜·시각에 신청자 전원에게 동시 발송할 예약 메시지입니다.',
      usageHint: '달력의 특정 날짜와 시각에 신청자 전원에게 동시 발송할 예약 카톡(탭 5)을 설정해요.'
    }
  ];

  // ── V2.7 스마트 자동 토스(Auto-Toss) 날짜·시각·간격 파서 ──
  CONSULT.formatTime24ToKo = function (time24) {
    var m = String(time24 || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return '오전 9:00';
    var h = parseInt(m[1], 10);
    var min = m[2];
    if (!isFinite(h) || h < 0 || h > 23) h = 9;
    var isPm = h >= 12;
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return (isPm ? '오후 ' : '오전 ') + h12 + ':' + min;
  };

  CONSULT.toTime24 = function (ampm, hour12, minute) {
    var h = parseInt(hour12, 10);
    var m = parseInt(minute, 10);
    if (!isFinite(h) || h < 1 || h > 12) h = 9;
    if (!isFinite(m) || m < 0 || m > 59) m = 0;
    var isPm = String(ampm || 'AM').toUpperCase() === 'PM' || ampm === '오후';
    var h24 = isPm ? (h === 12 ? 12 : h + 12) : (h === 12 ? 0 : h);
    return String(h24).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  };

  CONSULT.splitTime24 = function (time24) {
    var m = String(time24 || '09:00').match(/^(\d{1,2}):(\d{2})$/);
    var h24 = m ? parseInt(m[1], 10) : 9;
    var min = m ? parseInt(m[2], 10) : 0;
    if (!isFinite(h24) || h24 < 0 || h24 > 23) h24 = 9;
    if (!isFinite(min) || min < 0 || min > 59) min = 0;
    var ampm = h24 >= 12 ? 'PM' : 'AM';
    var h12 = h24 % 12;
    if (h12 === 0) h12 = 12;
    return {
      ampm: ampm,
      hour12: h12,
      minute: min,
      time24: String(h24).padStart(2, '0') + ':' + String(min).padStart(2, '0'),
      timeKo: (ampm === 'PM' ? '오후 ' : '오전 ') + h12 + ':' + String(min).padStart(2, '0')
    };
  };

  function parseKoreanTimeFromText(text, defaultTime24) {
    var s = String(text || '');
    var def = CONSULT.splitTime24(defaultTime24 || '09:00');
    var m = s.match(/(오전|오후|아침|저녁|밤|새벽)?\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분|\s*(반))?/);
    if (m) {
      var mer = m[1] || '';
      var h = parseInt(m[2], 10);
      var min = m[3] ? parseInt(m[3], 10) : (m[4] ? 30 : 0);
      if (isFinite(h) && h >= 0 && h <= 23 && isFinite(min) && min >= 0 && min <= 59) {
        if (/오후|저녁|밤/.test(mer)) {
          if (h < 12) h += 12;
        } else if (/오전|아침|새벽/.test(mer)) {
          if (h === 12) h = 0;
        } else if (h >= 1 && h <= 6) {
          h += 12;
        }
        return Object.assign(CONSULT.splitTime24(String(h).padStart(2, '0') + ':' + String(min).padStart(2, '0')), { matched: true, matchedText: m[0] });
      }
    }
    var m2 = s.match(/(오전|오후)?\s*(\d{1,2}):(\d{2})/);
    if (m2) {
      var mer2 = m2[1] || '';
      var h2 = parseInt(m2[2], 10);
      var min2 = parseInt(m2[3], 10);
      if (isFinite(h2) && h2 >= 0 && h2 <= 23 && isFinite(min2) && min2 >= 0 && min2 <= 59) {
        if (mer2 === '오후' && h2 < 12) h2 += 12;
        if (mer2 === '오전' && h2 === 12) h2 = 0;
        return Object.assign(CONSULT.splitTime24(String(h2).padStart(2, '0') + ':' + String(min2).padStart(2, '0')), { matched: true, matchedText: m2[0] });
      }
    }
    return Object.assign(def, { matched: false, matchedText: '' });
  }

  function cleanScheduleMessageHint(raw, matchedParts) {
    var s = String(raw || '').trim();
    (matchedParts || []).forEach(function (part) {
      if (part) s = s.replace(part, ' ');
    });
    s = s
      .replace(/^[\s,.\-·:에의로부터까지]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    return s || String(raw || '').trim();
  }

  // ── V3.0 카카오 메시지 성격 자동 분류(알림톡 vs 광고) & 야간 규정(20:00~08:00) 검증 ──
  CONSULT.stripAlimtalkChannelAddSolicitation = stripAlimtalkChannelAddSolicitation;
  TOSS.stripAlimtalkChannelAddSolicitation = stripAlimtalkChannelAddSolicitation;

  var PROMO_MESSAGE_RE = /할인|특가|쿠폰|이벤트|무료\s*증정|프로모션|광고|홍보|모집|결제|구매|오픈런|공구|세일|타임세일|칼럼|연재|영상|유튜브|youtube|쇼츠|후기|레시피|소식|브리핑|매거진|혜택|체험권|우대|정규반|얼리버드|신메뉴|신상|인터뷰|주보|묵상|카드뉴스/i;
  var INFO_ALIMTALK_RE = /예약\s*(확인|안내|확정|알림)|신청\s*(확인|완료|접수)|참석\s*(확인|안내|리마인드)|일정\s*(안내|리마인드|알림)|오시는\s*길|주차\s*안내|입장\s*안내|준비물|주의사항|금식|복약|서류\s*준비|접속\s*링크|리마인드|휴진|당일\s*안내|개강\s*안내|반\s*배정|출석\s*확인|등록\s*확인|알림톡/i;

  CONSULT.classifyKakaoMessageType = function (qNum, text) {
    var n = Number(qNum) || 0;
    var s = String(text || '').trim();
    if (n === 3) {
      var hasCouponInQ3 = /쿠폰|할인권|할인|특가|무료\s*증정/.test(s);
      var b3 = hasCouponInQ3
        ? '🔵 알림톡 (정보성 · 쿠폰·할인 내용은 ④ 광고 메시지에 자동 배치돼요)'
        : '🔵 알림톡 (정보성 · 24시간 즉시 발송)';
      return {
        type: 'INFO_ALIMTALK',
        badge: b3,
        badgeText: b3,
        shortLabel: '알림톡',
        allowNight: true,
        isPromo: false
      };
    }
    if (n === 4 || n === 5) {
      var hasPromo = PROMO_MESSAGE_RE.test(s);
      var hasInfo = INFO_ALIMTALK_RE.test(s);
      if (hasPromo) {
        var bp = '🟡 광고 (오후 8시~오전 8시 발송 제한)';
        return {
          type: 'PROMO_FRIENDTALK',
          badge: bp,
          badgeText: bp,
          shortLabel: '광고',
          allowNight: false,
          isPromo: true
        };
      }
      if (hasInfo || n === 5) {
        var bi = '🔵 알림톡 (정보성 · 24시간 발송 가능)';
        return {
          type: 'INFO_ALIMTALK',
          badge: bi,
          badgeText: bi,
          shortLabel: '알림톡',
          allowNight: true,
          isPromo: false
        };
      }
      var bp2 = '🟡 광고 (오후 8시~오전 8시 발송 제한)';
      return {
        type: 'PROMO_FRIENDTALK',
        badge: bp2,
        badgeText: bp2,
        shortLabel: '광고',
        allowNight: false,
        isPromo: true
      };
    }
    return null;
  };

  CONSULT.isNightRestrictedTime = function (time24) {
    var m = String(time24 || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return false;
    var h = parseInt(m[1], 10);
    if (!isFinite(h) || h < 0 || h > 23) return false;
    // 카카오 공식 규정: 오후 8시(20:00) ~ 다음 날 오전 8시(07:59)
    return (h >= 20 || h < 8);
  };

  CONSULT.checkNightPolicyForMessage = function (qNum, text, time24List) {
    var msgType = CONSULT.classifyKakaoMessageType(qNum, text);
    if (!msgType || msgType.allowNight) {
      return { blocked: false, msgType: msgType };
    }
    var times = Array.isArray(time24List) ? time24List.filter(Boolean) : [];
    var parsedT = parseKoreanTimeFromText(text, '');
    if (parsedT && parsedT.matched && parsedT.time24) {
      times.push(parsedT.time24);
    }
    var hasNightTime = times.some(function (t) { return CONSULT.isNightRestrictedTime(t); });
    var hasNightWord = /(야간|새벽|심야|자정|밤\s*\d{1,2}시|20시|20:00|21시|22시|23시|오후\s*8시|저녁\s*8시|오후\s*9시|오후\s*10시|오후\s*11시|오전\s*[1-7]시)/i.test(String(text || ''));
    if (!hasNightTime && !hasNightWord) {
      return { blocked: false, msgType: msgType };
    }
    var exactMsg = '이 내용은 광고 메시지라 카카오 정책상 오후 8시~오전 8시에는 발송되지 않아요. 오후 7:30 이전이나 오전 8:00 이후로 맞춰보세요!';
    var safeText = String(text || '').trim();
    var eveningDraft = safeText
      .replace(/(오후\s*8시|저녁\s*8시|20시|20:00|오후\s*9시|오후\s*10시|오후\s*11시|21시|22시|23시|밤\s*\d{1,2}시|새벽\s*\d{1,2}시|오전\s*[1-7]시|야간|심야|새벽)/g, '오후 7시 30분');
    if (eveningDraft === safeText) eveningDraft = '오후 7:30에 ' + safeText;
    var morningDraft = safeText
      .replace(/(오후\s*8시|저녁\s*8시|20시|20:00|오후\s*9시|오후\s*10시|오후\s*11시|21시|22시|23시|밤\s*\d{1,2}시|새벽\s*\d{1,2}시|오전\s*[1-7]시|야간|심야|새벽)/g, '오전 8시');
    if (morningDraft === safeText) morningDraft = '오전 8:00에 ' + safeText;

    return {
      blocked: true,
      message: exactMsg,
      msgType: msgType,
      guardrail: {
        ruleId: 'night_friendtalk',
        title: '광고 메시지 야간 발송 제한 (오후 8시~오전 8시)',
        reason: exactMsg,
        exactMessage: exactMsg,
        alternatives: [
          {
            label: '오후 7:30(19:30)으로 발송 시각 맞추기',
            detail: '카카오 광고 메시지 마감(오후 8시) 직전인 오후 7:30에 안전하게 발송되도록 맞춰드려요.',
            suggestedTime24: '19:30',
            draftText: eveningDraft
          },
          {
            label: '오전 8:00(08:00) 이후로 발송 시각 맞추기',
            detail: '아침 열람률이 높은 오전 8:00 이후로 맞춰 카카오 규정 위반 없이 발송해 드려요.',
            suggestedTime24: '08:00',
            draftText: morningDraft
          }
        ]
      }
    };
  };

  // ★ V4.6 미래 날짜 강제 보정 유틸 (2026년 이후 현재 시점 기준 미래 날짜만 허용 — 과거 연도 2025년 버그 원천 차단)
  function getTodayBaseDate(refDate) {
    var d = refDate instanceof Date ? new Date(refDate.getTime()) : new Date();
    if (d.getFullYear() < 2026) {
      d.setFullYear(2026);
    }
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function formatDateToYmd(d) {
    var p2 = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }

  function ensureFutureDateYmd(rawDateStr, fallbackOffsetDays, refDate) {
    var base = getTodayBaseDate(refDate);
    var offset = (typeof fallbackOffsetDays === 'number' && isFinite(fallbackOffsetDays) && fallbackOffsetDays >= 1)
      ? Math.round(fallbackOffsetDays)
      : 7;
    var fallbackDate = new Date(base.getTime() + offset * 86400000);
    var s = String(rawDateStr || '').trim();
    var m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
    if (!m) return formatDateToYmd(fallbackDate);
    var yr = parseInt(m[1], 10);
    var mo = parseInt(m[2], 10);
    var dy = parseInt(m[3], 10);
    if (!isFinite(yr) || !isFinite(mo) || !isFinite(dy) || mo < 1 || mo > 12 || dy < 1 || dy > 31) {
      return formatDateToYmd(fallbackDate);
    }
    var minYear = base.getFullYear();
    if (yr < minYear) yr = minYear;
    var cand = new Date(yr, mo - 1, dy);
    cand.setHours(0, 0, 0, 0);
    if (isNaN(cand.getTime()) || cand.getTime() < base.getTime()) {
      var bumped = new Date(minYear, mo - 1, dy);
      bumped.setHours(0, 0, 0, 0);
      if (isNaN(bumped.getTime()) || bumped.getTime() < base.getTime()) {
        return formatDateToYmd(fallbackDate);
      }
      return formatDateToYmd(bumped);
    }
    return formatDateToYmd(cand);
  }

  // Q1~Q3 자유 답변에서 미래 특정 날짜·시각(Q5 최대 3슬롯) 또는 간격 주기(Q4)를 감지해 자동 토스 데이터 생성 (RECURRING 모드 완전 폐지)
  CONSULT.autoTossScheduleHints = function (text, opts) {
    opts = opts || {};
    var s = String(text || '').trim();
    if (!s) return { hasAny: false, interval: null, dateReservation: null };

    var refDate = getTodayBaseDate(opts.refDate);
    var refYear = refDate.getFullYear();
    var refMonth = refDate.getMonth() + 1;
    var refDay = refDate.getDate();

    var dateReservation = null;
    var interval = null;

    // 1) 특정 날짜 최대 3개 추출 (YYYY-MM-DD / YYYY.MM.DD / YYYY년 M월 D일 / M월 D일) -> Q5 SLOTS (ONCE)
    var dateRe = /(?:(\d{4})[-./년]\s*)?(\d{1,2})\s*(?:[-./]\s*(\d{1,2})(?!\s*시)|월\s*(\d{1,2})\s*일?)/g;
    var foundSlots = [];
    var matchedDateTokens = [];
    var m;
    while ((m = dateRe.exec(s)) !== null && foundSlots.length < 3) {
      var hasYear = !!m[1];
      var yr = hasYear ? parseInt(m[1], 10) : refYear;
      var mo = parseInt(m[2], 10);
      var dy = parseInt(m[3] || m[4], 10);
      if (!isFinite(mo) || !isFinite(dy) || mo < 1 || mo > 12 || dy < 1 || dy > 31) continue;
      if (yr < refYear) yr = refYear;
      if (yr === refYear && (mo < refMonth || (mo === refMonth && dy < refDay))) {
        yr = refYear + 1;
      }
      var dateStr = ensureFutureDateYmd(
        yr + '-' + String(mo).padStart(2, '0') + '-' + String(dy).padStart(2, '0'),
        (foundSlots.length + 1) * 7,
        refDate
      );
      var parsedParts = dateStr.split('-');
      mo = parseInt(parsedParts[1], 10);
      dy = parseInt(parsedParts[2], 10);
      var afterCtx = s.slice(m.index, Math.min(s.length, m.index + m[0].length + 22));
      var tInfo = parseKoreanTimeFromText(afterCtx, '');
      if (!tInfo.matched) tInfo = parseKoreanTimeFromText(s, '09:00');
      matchedDateTokens.push(m[0]);
      if (tInfo.matchedText) matchedDateTokens.push(tInfo.matchedText);
      var slotMsg = cleanScheduleMessageHint(s, [m[0], tInfo.matchedText]);
      foundSlots.push({
        date: dateStr,
        time24: tInfo.time24,
        timeKo: tInfo.timeKo,
        ampm: tInfo.ampm,
        hour12: tInfo.hour12,
        minute: tInfo.minute,
        displayLabel: mo + '월 ' + dy + '일 ' + tInfo.timeKo,
        message: slotMsg,
        message_hint: slotMsg,
        autoTossed: true
      });
    }

    if (foundSlots.length > 0) {
      var first = foundSlots[0];
      var cleanMsgAll = cleanScheduleMessageHint(s, matchedDateTokens);
      dateReservation = {
        mode: 'ONCE',
        date: first.date,
        time24: first.time24,
        timeKo: first.timeKo,
        ampm: first.ampm,
        hour12: first.hour12,
        minute: first.minute,
        displayLabel: foundSlots.length === 1 ? first.displayLabel : (first.displayLabel + ' 외 ' + (foundSlots.length - 1) + '건'),
        message_hint: cleanMsgAll || first.message_hint,
        draftText: cleanMsgAll || first.message_hint,
        slots: foundSlots,
        autoTossed: true
      };
    }

    // 2) 신청일 기준 에버그린 간격 (N일 뒤/간격/마다, 일주일마다, 한 달 간격, 매월/매주 정기 연재 -> 모두 Q4 간격발송으로 매핑)
    var monthIntM = s.match(/(한\s*달\s*(마다|간격|뒤|후)|30일\s*(마다|간격|뒤|후)|월\s*1\s*회|달마다|(?:매월|매달)(?:\s*(?:말일|마지막\s*날|\d{1,2}\s*일))?)/);
    var weekIntM = !monthIntM ? s.match(/(일주일\s*(마다|간격|뒤|후)|7일\s*(마다|간격|뒤|후)|주\s*1\s*회|(?:매주|주마다)(?:\s*[월화수목금토일](?:요일)?)?)/) : null;
    var dayIntM = (!monthIntM && !weekIntM) ? s.match(/(\d{1,2})\s*일\s*(뒤|후|간격|마다)|(?:이틀|사흘)\s*(뒤|후|간격|마다)|격일/) : null;

    if (monthIntM) {
      var mHint = cleanScheduleMessageHint(s, [monthIntM[0]]);
      interval = {
        enabled: true,
        preset: 'MONTHLY_30D',
        cadenceType: 'MONTHLY',
        label: '한 달(30일)마다 정기 발송',
        days: [30, 60],
        displayLabel: '한 달(30일)마다 정기 발송',
        message_hint: mHint,
        draftText: '한 달(30일)마다 정기 발송 — ' + mHint,
        autoTossed: true
      };
    } else if (weekIntM) {
      var wHint = cleanScheduleMessageHint(s, [weekIntM[0]]);
      interval = {
        enabled: true,
        preset: 'WEEKLY_7D',
        cadenceType: 'WEEKLY',
        label: '일주일(7일)마다 정기 발송',
        days: [7, 14],
        displayLabel: '일주일(7일)마다 정기 발송',
        message_hint: wHint,
        draftText: '일주일(7일)마다 정기 발송 — ' + wHint,
        autoTossed: true
      };
    } else if (dayIntM) {
      var nDays = dayIntM[1] ? parseInt(dayIntM[1], 10) : (/사흘/.test(dayIntM[0]) ? 3 : 2);
      var dPreset = nDays >= 25 ? 'MONTHLY_30D' : (nDays >= 6 && nDays <= 8 ? 'WEEKLY_7D' : 'D1_D3');
      var dCadence = dPreset === 'MONTHLY_30D' ? 'MONTHLY' : (dPreset === 'WEEKLY_7D' ? 'WEEKLY' : 'SHORT');
      var dLabel = dPreset === 'MONTHLY_30D' ? '한 달(30일)마다 정기 발송' : (dPreset === 'WEEKLY_7D' ? '일주일(7일)마다 정기 발송' : '1일 · 3일 뒤 연속 챙기기');
      var dHint = cleanScheduleMessageHint(s, [dayIntM[0]]);
      var dispInt = dayIntM[0].trim();
      interval = {
        enabled: true,
        preset: dPreset,
        cadenceType: dCadence,
        label: dLabel,
        days: dPreset === 'D1_D3' ? [nDays, Math.max(nDays * 2, 3)] : (dPreset === 'WEEKLY_7D' ? [7, 14] : [30, 60]),
        displayLabel: dispInt,
        message_hint: dHint,
        draftText: dispInt + '으로 ' + dHint,
        autoTossed: true
      };
    }

    return {
      hasAny: !!(interval || dateReservation),
      interval: interval,
      dateReservation: dateReservation
    };
  };

  // 추가 내부 용어 필터링 (시트 정수 더하기 등 절대 미노출)
  var CONSULT_JARGON = [
    [/시트\s*정수\s*더하기/g, '포인트 자동 적립'],
    [/시트\s*액션/g, '고객 맞춤 기록'],
    [/뜰채\s*조건?\s*분기?/g, '유형별 맞춤 자동 발송'],
    [/1\s*회차\s*알림톡/g, '신청 즉시 첫 알림톡'],
    [/미끼\s*(자료|상품|혜택)?/g, '첫 무료 혜택'],
    [/\d+\s*번\s*트랙/g, '선택하신 운영 흐름'],
    [/청사진/g, '캠페인 기획안'],
    [/제로\s*베이스/g, '맞춤 제작'],
    [/웹진\s*앵커/g, '모바일 페이지 바로가기'],
    [new RegExp(TOSS_BANNED_LIT, 'g'), '정기 칼럼·소식']
  ];

  CONSULT.toCleanDisplayText = toCleanDisplayText;

  CONSULT.cleanPartnerText = function (text) {
    var t = TOSS.cleanJargon(toCleanDisplayText(text, ''));
    CONSULT_JARGON.forEach(function (r) { t = t.replace(r[0], r[1]); });
    return sanitizeText(t);
  };

  CONSULT.getCatalog = function () {
    return global.GOMAWARTALK_CONSULT_CATALOG || global.GomawartalkConsultCatalog || { colorThemes: [], sectors: [] };
  };

  CONSULT.getFeasibilityRules = function () {
    return global.GOMAWARTALK_FEASIBILITY_RULES || global.GomawartalkFeasibilityRules || [];
  };

  CONSULT.getSector = function (sectorId) {
    var cat = CONSULT.getCatalog();
    var list = cat.sectors || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === sectorId) return list[i];
    }
    return list[0] || null;
  };

  CONSULT.matchSubDomainPack = function (sectorId, subIndustry) {
    var cat = CONSULT.getCatalog();
    var packs = cat.subDomainPacks || {};
    var sub = String(subIndustry || '').trim();
    if (!sub) return null;
    var keys = Object.keys(packs);
    for (var i = 0; i < keys.length; i++) {
      var p = packs[keys[i]];
      if (!p || !p.re) continue;
      if (p.excludeRe && p.excludeRe.test(sub)) continue;
      if (p.re.test(sub)) return { key: keys[i], pack: p };
    }
    return null;
  };

  CONSULT.isPoliticsDomain = function (text) {
    var s = String(text || '').trim();
    if (!s) return false;
    var matched = CONSULT.matchSubDomainPack('', s);
    if (matched && matched.key === 'politics_public') return true;
    var polRe = /(정치|선거|후보|구청장|군수|도지사|국회의원|시의원|도의원|구의원|지자체|선거\s*캠프|출마|당선|정당|공약|유권자|의정|개소식|출판기념회|선거사무소)|((?:^|[\s·,])(?:[가-힣]{2,4}\s*)?시장(?=\s|$|님|후보|선거|출마|당선|캠프))|((?:^|[\s·,])의원(?=\s|$|실|후보|활동))/i;
    var exRe = /전통시장|재래시장|주식시장|부동산\s*시장|시장\s*조사|마케팅\s*시장|한의원|치과의원|산부인과의원|여성의원|피부과의원|내과의원|정형외과의원|안과의원|소아과의원/i;
    return !exRe.test(s) && polRe.test(s);
  };

  // 정치·선거·공공 도메인 금기 상업어 정화 (공직선거법 오해 방지)
  var POLITICS_COMMERCIAL_FIX = [
    [/첫\s*혜택\s*즉시\s*발급/g, '핵심 공약 요약 안내'],
    [/혜택\s*즉시\s*발급/g, '핵심 정책 자료 안내'],
    [/무료\s*사은품|사은품|무료\s*증정/g, '정책 요약 안내서'],
    [/할인\s*쿠폰|쿠폰/g, '정책 안내 카드'],
    [/구매\s*유도|결제\s*유도/g, '유권자 소통·참여'],
    [/매출\s*전환|매출\s*극대화|매출/g, '유권자 공감·지지'],
    [/브랜드\s*팬덤/g, '지역 지지자 소통'],
    [/첫\s*이용\s*고객\s*전용\s*우대\s*혜택|특별\s*혜택|첫\s*혜택|무료\s*혜택/g, '핵심 공약·의정 자료'],
    [/할인|특가|프로모션/g, '정책 소식']
  ];

  CONSULT.cleanPoliticsText = function (text) {
    var t = CONSULT.cleanPartnerText(text);
    POLITICS_COMMERCIAL_FIX.forEach(function (r) { t = t.replace(r[0], r[1]); });
    return t;
  };

  // ── V4.3 구어체 추임새·군더더기 완벽 제거기 (편하게 입력해도 핵심 비즈니스 의미만 정밀 보존)
  var SPEECH_LEAD_FILLER_RE = /^(?:(?:어+|음+|아+|에+|으+|그+|그게|저기|저기요|있잖아|있잖아요|일단|사실|솔직히|말하자면|뭐랄까|그러니까|근까|근데|그런데|그래서|그리고|네|예|음\.\.\.|어\.\.\.)[\s,]+)+/i;
  var SPEECH_SELF_PREAMBLE_RE = /^(?:(?:내|내가|나는|난|제|제가|저는|전|저희|저희는|저희가|우리|우리는|우리가|우린)[\s,]+)?(?:(?:지금|이번에|앞으로|딱|좀|한번)\s+)?(?:(?:하고\s*싶은|하려는|할려는|해보고\s*싶은|만들고\s*싶은|원하는|생각하고\s*있는|고민하고\s*있는)\s*(?:거는|건|게|것은|것|내용은|캠페인은))[\s,:]+/i;
  var SPEECH_MID_FILLER_RE = /(?:^|\s)(?:어+|음+|아+|그게|저기요?|있잖아요?|말하자면|뭐랄까|그러니까|근까)(?=\s|$)/g;
  var SPEECH_TRAILING_CRM_RE = /\s*(?:그런|이런|요런|저런)?\s*(?:카톡|카카오톡|카카오)?\s*(?:crm|씨알엠|자동화|캠페인|시스템|서비스|프로그램|봇|챗봇)(?:을|를|이|가)?\s*(?:만들고\s*싶[어어요습다]*|하고\s*싶[어어요습다]*|해보고\s*싶[어어요습다]*|구축하고\s*싶[어어요습다]*|돌리고\s*싶[어어요습다]*|운영하고\s*싶[어어요습다]*|세팅하고\s*싶[어어요습다]*|부탁[해요드립니다]*)?\s*[.!~]*$/i;
  var LABEL_STOPWORD_RE = /^(?:어|어어|음|음음|아|아아|그|그게|내|내가|나|나는|난|제|제가|저|저는|전|저기|저희|저희는|저희가|우리|우리는|우리가|우린|있잖아|있잖아요|일단|사실|솔직히|말하자면|뭐랄까|그러니까|근데|그런데|그래서|그리고|하고|싶은|싶어|싶어요|싶습니다|거는|건|게|것은|것|하려는|할려는|원하는|만들고|그런|이런|저런|어디서나|자동으로|보내고|보내주고|문의하고|받고|알리고|하는|있는|되는|카톡|카카오톡|crm|씨알엠|작은|조그만|이번에|새로|현재|지금|혼자|직접|열심히|전문가인데|전문가인데요|전문가입니다|운영하는데|운영해요|운영합니다|하는데|하는데요|인데요|입니다|이에요|예요)$/i;

  CONSULT.cleanSpeechFillers = function (rawText) {
    var s = String(rawText == null ? '' : rawText).replace(/\s+/g, ' ').trim();
    if (!s) return '';
    for (var pass = 0; pass < 3; pass++) {
      var prev = s;
      s = s.replace(SPEECH_LEAD_FILLER_RE, '').trim();
      s = s.replace(SPEECH_SELF_PREAMBLE_RE, '').trim();
      s = s.replace(/^(?:내|내가|나는|난|제|제가|저는|전|저희는|저희가|우리는|우리가|우린)\s+(?=(?:하고\s*싶은|하려는|할려는|원하는|만들고\s*싶은))/i, '').trim();
      if (s === prev) break;
    }
    s = s.replace(SPEECH_MID_FILLER_RE, ' ').replace(/\s+/g, ' ').trim();
    s = s.replace(SPEECH_TRAILING_CRM_RE, '').trim();
    s = s.replace(/\s*(?:만들고|하고|해보고|구축하고|진행하고)\s*싶(?:어|어요|습니다|다)?\s*[.!~]*$/i, '').trim();
    s = s.replace(/\s+(?:그런|이런|요런)\s*$/g, '').trim();
    return s.replace(/^[,.\s]+|[,.\s]+$/g, '').trim();
  };

  // 사용자 자유 입력문 스마트 정제 & [핵심 업종 명사 / 캠페인 목표] 의미 기반 추출 엔진 (앞 2어절 기계 절단 완전 폐기!)
  CONSULT.sanitizeSubIndustryLabel = function (rawInput, sectorId) {
    var raw = String(rawInput == null ? '' : rawInput).replace(/\s+/g, ' ').trim();
    var sec = CONSULT.getSector(sectorId);
    var fallbackShort = (sec && sec.shortTitle && sec.id !== 'other') ? sec.shortTitle : '맞춤 캠페인';
    if (!raw) {
      return { cleanLabel: fallbackShort, extractedGoal: '', isConversational: false, isPolitics: false };
    }

    var cleaned = CONSULT.cleanSpeechFillers(raw) || raw;
    var isPolitics = CONSULT.isPoliticsDomain(cleaned);
    var convRe = /(목표(야|예요|이에요|입니다)?|하고\s*싶(어|어요|습니다|다)?|모으고\s*싶|늘리고\s*싶|알리고\s*싶|운영\s*(중|하고|해요|합니다)|하는데|하고\s*있|준비\s*(중|하고)|당선|출마|입니다$|이에요$|예요$|거야$|이야$|어요$|아요$|해요$|야$|해$)/;
    var isConv = convRe.test(raw) || raw.length > 14;

    var extractedGoal = '';
    if (isConv) {
      extractedGoal = cleaned
        .replace(/^(정치인|사업가|자영업자|대표|원장)\s+/g, '')
        .replace(/\s*목표야$/g, '을 목표로 캠페인을 진행하고 싶어요.')
        .replace(/\s*목표예요$/g, '을 목표로 캠페인을 진행하고 싶어요.')
        .replace(/\s*목표입니다$/g, '을 목표로 캠페인을 진행하고 싶어요.')
        .replace(/하고\s*싶어$/g, '하고 싶어요.')
        .replace(/모으고\s*싶어$/g, '모으고 싶어요.')
        .replace(/야$/g, '를 알리고 소통하고 싶어요.')
        .trim();
      if (extractedGoal && !/[.?!요다]$/.test(extractedGoal)) {
        extractedGoal = extractedGoal + ' 목표로 캠페인을 진행하고 싶어요.';
      }
    }

    // 1) 스마트 도메인 의미 매칭 우선 (문장 전체에서 핵심 사업·주제 라벨 추출)
    var smartDet = detectSectorFromBrainDump(cleaned);
    if (smartDet && smartDet.subIndustry) {
      return {
        cleanLabel: smartDet.subIndustry,
        extractedGoal: extractedGoal,
        isConversational: isConv,
        isPolitics: isPolitics
      };
    }

    var label = cleaned;
    // 2) 정치/선거 도메인 명사 정제 ("정치인 남양주 시장" -> "남양주 시장 후보")
    if (isPolitics) {
      label = label
        .replace(/\s*(당선|출마|홍보|모집|확보|유치|증대|달성|구축)?\s*목표(야|예요|이에요|입니다|로|임)?.*$/g, '')
        .replace(/^정치인\s+/g, '')
        .replace(/(입니다|이에요|예요|거야|이야|어요|아요|해요|할래요|할래|야|해)\s*[.!?]*$/g, '')
        .trim();
      if (/(시장|구청장|군수|도지사|국회의원|시의원|도의원|구의원|의원)$/.test(label) && !/(후보|캠프|의원실)$/.test(label)) {
        label = label + ' 후보';
      }
      if (!label || label === '정치' || label === '선거') {
        label = '선거·의정 캠프';
      }
      return {
        cleanLabel: tFirst(label, 16),
        extractedGoal: extractedGoal,
        isConversational: isConv,
        isPolitics: true
      };
    }

    // 3) 구어체 종결·서술부 정리 (문장 앞의 '하고 싶은 거는'은 이미 cleanSpeechFillers로 제거됨)
    label = label
      .replace(/^(?:나는|난|저는|전|저희는|저희가|저희|제가|우리는|우리가|내가|우린)\s+/g, '')
      .replace(/\s*(당선|출마|홍보|모집|확보|유치|증대|달성|구축)?\s*목표(야|예요|이에요|입니다|로|임)?$/g, '')
      .replace(/\s*(운영\s*(중|하고|해요|합니다)|하는데요?|하고\s*있(어|어요|습니다)|준비\s*중|전문가인데요?|전문가입니다|업체인데요?|업체입니다).*$/g, '')
      .replace(/(입니다|이에요|예요|인데요?|거야|이야|어요|아요|해요|할래요|할래|야|해)\s*[.!?]*$/g, '')
      .replace(/([가-힣]{2,6})에서\s+/g, '$1 ')
      .replace(/\s+/g, ' ')
      .trim();

    // 4) 의미 있는 핵심 명사 토큰만 선별 (추임새·대명사·서술어 조각 0% 보장)
    var tokens = label.split(/\s+/).map(function (tok) {
      return tok
        .replace(/^[,/·(「'"“‘]+|[,/·)「'"”’]+$/g, '')
        .replace(/(?:에서|으로|로|까지|부터|에게|한테)$/, '')
        .replace(/(?:을|를|이|가|은|는|의|에|와|과|도)$/, '');
    }).filter(function (tok) {
      if (!tok || tok.length < 2) return false;
      if (LABEL_STOPWORD_RE.test(tok)) return false;
      if (/(?:하고|하는|되는|보내고|받고|문의하고|만들고|싶은|싶어|인데|인데요|해요|합니다|해요|려고)$/.test(tok)) return false;
      return true;
    });

    if (tokens.length) {
      var built = '';
      for (var w = 0; w < tokens.length && w < 3; w++) {
        var next = built ? (built + ' ' + tokens[w]) : tokens[w];
        if (Array.from(next).length <= 16) built = next;
        else break;
      }
      label = built || tokens[0];
    } else {
      label = fallbackShort;
    }

    label = label.replace(/\s*(을|를|이|가|은|는|의|에|로|와|과)$/g, '').trim() || fallbackShort;
    if (LABEL_STOPWORD_RE.test(label) || Array.from(label).length < 2) {
      label = fallbackShort;
    }

    return {
      cleanLabel: label,
      extractedGoal: extractedGoal,
      isConversational: isConv,
      isPolitics: isPolitics
    };
  };

  function interpolateSub(str, subLabel) {
    return String(str == null ? '' : str).replace(/\{SUB\}/g, subLabel || '우리 브랜드');
  }

  function shortenPill(text, maxChars) {
    maxChars = maxChars || 13;
    var s = String(text == null ? '' : text)
      .replace(/\(.*?\)/g, '')
      .replace(/카카오\s*1초\s*/g, '')
      .replace(/신청\s*즉시\s*/g, '즉시 ')
      .replace(/자동\s*발송|발송$/g, '')
      .replace(/안내\s*&.*/g, '안내')
      .replace(/\s+/g, ' ')
      .trim();
    // 앞 핵심 구절 우선 추출
    var cut = s.split(/\s*[+➔→·]\s*/)[0] || s;
    if (tLen(cut) < 5 && s.length > cut.length) cut = s;
    return tFirst(cut, maxChars);
  }

  CONSULT.buildFlowPills = function (flow) {
    var icons = ['📋', '💬', '⏰'];
    var fallbacks = ['간편 신청 체크', '즉시 첫 안내 카톡', '후속 자동 카톡'];
    if (flow && Array.isArray(flow.pills) && flow.pills.length === 3) {
      return flow.pills.map(function (p, i) {
        var cleanPill = toCleanDisplayText(p, fallbacks[i]);
        return { icon: icons[i], text: CONSULT.cleanPartnerText(tFirst(cleanPill, 15)) || fallbacks[i] };
      });
    }
    var pipe = (flow && Array.isArray(flow.pipeline)) ? flow.pipeline : [];
    return [0, 1, 2].map(function (i) {
      var raw = toCleanDisplayText(pipe[i], fallbacks[i]);
      return { icon: icons[i], text: CONSULT.cleanPartnerText(shortenPill(raw, 13)) || fallbacks[i] };
    });
  };

  CONSULT.getBestFlowId = function (sectorId, subIndustry) {
    var sub = String(subIndustry || '').toLowerCase();
    if (CONSULT.isPoliticsDomain(sub)) return 'FLOW_4';
    if (/산부인과|병원|의원|치과|한의원|검진|설명회|세미나|웨비나|특강/.test(sub)) return 'FLOW_1';
    if (/세무|법무|변호사|노무|학원|수학|영어|패션|쇼핑몰|피부|필라테스/.test(sub)) return 'FLOW_4';
    if (/교회|기독교|집회|부흥회|수련회|협회|모임|커뮤니티|후원|비영리/.test(sub)) return 'FLOW_3';
    if (/카페|식당|매장|네일|헤어|베이커리|유치원|호텔|스튜디오|인테리어/.test(sub)) return 'FLOW_2';
    var map = {
      online_edu: 'FLOW_2',
      academy: 'FLOW_4',
      professional: 'FLOW_4',
      local_store: 'FLOW_2',
      commerce: 'FLOW_4',
      community: 'FLOW_3',
      other: 'FLOW_2'
    };
    return map[sectorId] || 'FLOW_2';
  };

  // 타 업종 용어 오염 0% 보장 — 세부 업종 전용 6대 플로우 로컬 생성기 (구어체 원문 접두사 결합 완전 금지!)
  CONSULT.getFlowsForContext = function (sectorId, subIndustry) {
    var rawSub = String(subIndustry || '').trim();
    var sec = CONSULT.getSector(sectorId);
    var parsed = CONSULT.sanitizeSubIndustryLabel(rawSub, sectorId);
    var matched = CONSULT.matchSubDomainPack(sectorId, rawSub) || CONSULT.matchSubDomainPack(sectorId, parsed.cleanLabel);
    var srcFlows = null;
    if (matched && matched.pack && Array.isArray(matched.pack.flows)) {
      srcFlows = matched.pack.flows;
    } else if (sec && Array.isArray(sec.flows)) {
      srcFlows = sec.flows;
    } else {
      return [];
    }
    var subLabel = parsed.cleanLabel || (sec ? sec.shortTitle : '우리 브랜드');
    var cleanFn = parsed.isPolitics ? CONSULT.cleanPoliticsText : CONSULT.cleanPartnerText;

    return srcFlows.map(function (f) {
      var title = interpolateSub(f.title, subLabel);
      var built = {
        id: f.id,
        trackId: f.trackId,
        icon: f.icon,
        badge: cleanFn(f.badge || ''),
        title: cleanFn(title),
        summary: cleanFn(interpolateSub(f.summary, subLabel)),
        useWebzine: !!f.useWebzine,
        pipeline: (f.pipeline || []).map(function (p) {
          return {
            step: p.step,
            text: cleanFn(interpolateSub(p.text, subLabel))
          };
        })
      };
      built.pills = CONSULT.buildFlowPills(built).map(function (x) { return cleanFn(x.text); });
      return built;
    });
  };

  CONSULT.hasAiAvailable = function (ctx) {
    ctx = ctx || {};
    if (isLiveAiBlockedForTest(ctx)) return false;
    var cfg = getConfig();
    var pUrl = String(ctx.proxyUrl || cfg.proxyUrl || '').trim();
    if (ctx.mode === 'admin') {
      return !!(cfg.hasDirectKey || pUrl.length >= 8);
    }
    return pUrl.length >= 8;
  };

  // Step 2: 사용자 자유 입력문 스마트 정제({cleanIndustryLabel, extractedGoal}) + 세부 업종 100% 맞춤형 6대 플로우 실시간 AI 생성
  CONSULT.generateSubIndustryFlows = function (ctx) {
    ctx = ctx || {};
    var sec = CONSULT.getSector(ctx.sectorId);
    var rawSub = String(ctx.rawSubIndustry || ctx.subIndustry || (sec ? sec.shortTitle : '')).trim();
    var parsed = CONSULT.sanitizeSubIndustryLabel(rawSub, ctx.sectorId);
    var isPolitics = parsed.isPolitics;
    var cleanFn = isPolitics ? CONSULT.cleanPoliticsText : CONSULT.cleanPartnerText;
    var localFlows = CONSULT.getFlowsForContext(ctx.sectorId, rawSub);

    // 세부 업종이 없거나 AI 미연결이면 즉시 정제 라벨 + 오염 없는 로컬 6대 플로우 반환
    if (!rawSub || !CONSULT.hasAiAvailable(ctx)) {
      return Promise.resolve({
        cleanIndustryLabel: parsed.cleanLabel,
        extractedGoal: parsed.extractedGoal,
        flows: localFlows,
        source: 'local_clean'
      });
    }

    var baseRef = localFlows.map(function (f, i) {
      return (i + 1) + '. [' + f.id + '] ' + f.title;
    }).join('\n');

    var politicsRule = isPolitics
      ? [
          '★ [정치·선거·공공 도메인 특별 가드레일 — 공직선거법 준수 필수]',
          '- 상업 용어("첫 혜택 즉시 발급", "할인 쿠폰", "무료 사은품", "구매 유도", "매출 전환", "브랜드 팬덤", "결제 유도", "특가")를 단 한 글자도 절대 쓰지 마세요!',
          '- 고마워톡 실제 기능(신청페이지 1초 연동, 신청폼 객관식 지역/현안 태그 분기, 간격발송 쇼츠·카드뉴스 연재, 날짜발송 행사 리마인드)에 맞춘 선거·의정 맞춤 6대 흐름으로 구성하세요:',
          '  FLOW_4(지역구·관심 현안별 맞춤 공약 분기형), FLOW_1(개소식·출판기념회·간담회 참석 리마인드형), FLOW_3(주간 현장 행보·유튜브 쇼츠 소식 연재형), FLOW_2(시민 정책 제안·우리 동네 민원 접수형), FLOW_5(자원봉사·서포터즈 참여 안내형), FLOW_6(주요 의정활동·팩트체크 알림형)'
        ].join('\n')
      : '3) 6개 흐름은 FLOW_1(일정·예약 리마인드), FLOW_2(가이드·핵심 자료 발급), FLOW_3(정기 칼럼·소식 연재), FLOW_4(유형 진단 & 맞춤 분기), FLOW_5(열독·참여 포인트 격려), FLOW_6(현장 QR 체크인·통합 안내) 구조를 유지하되 이름과 내용을 100% 해당 업종 현장 용어로 자연스럽게 작성하세요.';

    var sys = [
      '당신은 고마워톡 수석 마케팅·소통 컨설턴트입니다.',
      '사용자가 자유롭게 적은 [원본 입력문]에서 1) 깔끔한 명사형 업종/캠페인 라벨(cleanIndustryLabel, 공백 포함 12자 이내, 서술어·구어체 어미 절대 금지 예: "남양주 시장 후보 캠프", "남양주 카페"), 2) 입력문에 담긴 목표(extractedGoal, 없으면 빈 문자열), 3) 해당 도메인 100% 전용 6가지 카톡 운영 흐름(flows)을 JSON으로 작성하세요.',
      '절대 규칙:',
      '1) 사용자의 구어체 문장("~야", "~목표야", "~하고 싶어")을 카드 제목이나 배지에 기계적으로 이어붙이지 마세요!',
      '2) 타 업종 용어 오염 및 내부 시스템 용어(뜰채, 시트 정수 더하기, 1회차 알림톡, 트랙 번호, ' + TOSS_BANNED_LIT + ') 절대 금지.',
      politicsRule,
      '4) 출력 JSON만: {"cleanIndustryLabel":"12자이내명사","extractedGoal":"목표한문장또는빈문자","flows":[{"id":"FLOW_1","title":"자연스러운한국어제목","badge":"짧은뱃지","pills":["10자내외1","10자내외2","10자내외3"],"summary":"1줄 요약","pipeline":[{"step":"신청페이지","text":"..."},{"step":"즉시 첫 카톡","text":"..."},{"step":"후속 자동 카톡","text":"..."}]}]} (정확히 6개)'
    ].join('\n');

    var user = '[선택 분야] ' + (sec ? sec.title : '기타 업종') +
      '\n[사용자 원본 입력문] ' + rawSub +
      '\n[1차 정제 명사 라벨 참고] ' + parsed.cleanLabel +
      '\n[6개 슬롯 참고]\n' + baseRef +
      '\n\nJSON만 출력하세요.';

    return TOSS.callAI({
      mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token,
      system: sys, user: user, responseMimeType: 'application/json',
      temperature: 0.35, maxOutputTokens: 4096
    }).then(function (raw) {
      var obj = extractJson(raw);
      var arr = obj && Array.isArray(obj.flows) ? obj.flows : null;
      var aiLabelRaw = (obj && obj.cleanIndustryLabel) ? String(obj.cleanIndustryLabel).trim() : '';
      var cleanLabel = aiLabelRaw ? CONSULT.sanitizeSubIndustryLabel(aiLabelRaw, ctx.sectorId).cleanLabel : parsed.cleanLabel;
      var extractedGoal = (obj && obj.extractedGoal && String(obj.extractedGoal).trim())
        ? cleanFn(String(obj.extractedGoal).trim())
        : parsed.extractedGoal;

      if (!arr || arr.length < 6) {
        return { cleanIndustryLabel: cleanLabel, extractedGoal: extractedGoal, flows: localFlows, source: 'local_clean' };
      }
      var merged = localFlows.map(function (lf, idx) {
        var af = arr.find(function (x) { return x && x.id === lf.id; }) || arr[idx] || {};
        var pipe = (Array.isArray(af.pipeline) && af.pipeline.length === 3)
          ? af.pipeline.map(function (p, pi) {
              return {
                step: (lf.pipeline[pi] && lf.pipeline[pi].step) || p.step || '',
                text: cleanFn(p.text || (lf.pipeline[pi] && lf.pipeline[pi].text) || '')
              };
            })
          : lf.pipeline;
        var built = {
          id: lf.id,
          trackId: lf.trackId,
          icon: lf.icon,
          badge: cleanFn(af.badge || lf.badge || ''),
          title: cleanFn(af.title || lf.title),
          summary: cleanFn(af.summary || lf.summary),
          useWebzine: lf.useWebzine,
          pipeline: pipe,
          pills: (Array.isArray(af.pills) && af.pills.length === 3)
            ? af.pills.map(function (x) { return cleanFn(tFirst(x, 14)); })
            : null
        };
        built.pills = CONSULT.buildFlowPills(built).map(function (x) { return cleanFn(x.text); });
        return built;
      });
      return {
        cleanIndustryLabel: cleanLabel,
        extractedGoal: extractedGoal,
        flows: merged,
        source: 'ai_realtime'
      };
    }).catch(function () {
      return {
        cleanIndustryLabel: parsed.cleanLabel,
        extractedGoal: parsed.extractedGoal,
        flows: localFlows,
        source: 'local_clean'
      };
    });
  };

  CONSULT.getFlow = function (sectorId, flowId, customFlows, subIndustry, customScenarioData) {
    if (customScenarioData && (flowId === 'CUSTOM_AI_FLOW' || customScenarioData.id === flowId || customScenarioData.flowId === flowId)) {
      return customScenarioData;
    }
    var flows = (Array.isArray(customFlows) && customFlows.length)
      ? customFlows
      : CONSULT.getFlowsForContext(sectorId, subIndustry);
    for (var i = 0; i < flows.length; i++) {
      if (flows[i].id === flowId) return flows[i];
    }
    return flows[0] || null;
  };

  CONSULT.getDefaultColorForSector = function (sectorId, subIndustry) {
    var cat = CONSULT.getCatalog();
    var themes = cat.colorThemes || [];
    var hay = String(subIndustry || '').toLowerCase();
    // 세부 업종 키워드 우선 반영
    if (/산부인과|산후|여성의원|상추|무농약|유기농|농장|채소|과일|산지|식품|건강|교회|봉사|힐링/.test(hay)) {
      return themes.find(function (t) { return t.id === 'forest'; }) || themes[0];
    }
    if (/뷰티|피부|네일|헤어|카페|베이커리|공방|필라테스|요가|디저트|웨딩|스튜디오/.test(hay)) {
      return themes.find(function (t) { return t.id === 'espresso'; }) || themes[2];
    }
    if (/패션|쇼핑몰|의류|코디|코스메틱|리빙|라이프스타일/.test(hay)) {
      return themes.find(function (t) { return t.id === 'burgundy'; }) || themes[4];
    }
    var sec = CONSULT.getSector(sectorId);
    var defId = (sec && sec.defaultColorId) || 'charcoal';
    return themes.find(function (t) { return t.id === defId; }) || themes[0];
  };

  function cleanUnsupportedReasonText(reason) {
    return String(reason || '').replace(/\s*기능\s*$/, '').trim() || '해당 요청';
  }

  // ── 1) 실시간 고마워톡 매뉴얼 검문소 (로컬 즉시 1차 방어막 — V4.6 Q1/Q2/Q4/Q5 알림톡 광고어 오작동 차단 제거 & Q3 비차단 팁 전환)
  CONSULT.checkFeasibilityLocal = function (userText, opts) {
    opts = opts || {};
    var txt = String(userText || '').trim();
    if (!txt) return { feasible: true };

    var qNum = Number(opts.qNum) || 0;

    // V4.6: 1/5 신청페이지, 2/5 신청질문에서는 알림톡 광고어 및 미지원 기능 차단 검사를 100% 비적용!
    if (qNum === 1 || qNum === 2) {
      return { feasible: true };
    }

    // V4.6: 3/5 첫 알림톡에서는 할인·특가·쿠폰 등이 입력되어도 절대 다음 진행을 막지 않고 부드러운 비차단 안내 팁만 반환!
    if (qNum === 3) {
      var hasPromoInQ3 = /(?:할인|특가|쿠폰|이벤트|무료\s*증정|프로모션|세일|사은품)/.test(txt);
      return {
        feasible: true,
        softTip: hasPromoInQ3
          ? '💡 첫 알림톡은 정보성 접수 안내로 발송되며, 혜택 문구는 전담 매니저가 카카오 심사 기준에 맞춰 안전하게 다듬어 세팅해 드려요.'
          : ''
      };
    }

    // V3.0/V4.6: Q4/Q5 야간 발송 정책 검증 (정보성 알림톡은 24시간 허용, 광고 메시지만 20:00~08:00 안내)
    if (qNum === 4 || qNum === 5) {
      var nightCheck = CONSULT.checkNightPolicyForMessage(qNum, txt, opts.time24List);
      if (nightCheck.blocked && nightCheck.guardrail) {
        return {
          feasible: false,
          ruleId: nightCheck.guardrail.ruleId,
          title: nightCheck.guardrail.title,
          reason: cleanUnsupportedReasonText(nightCheck.guardrail.reason),
          exactMessage: nightCheck.guardrail.exactMessage,
          alternatives: nightCheck.guardrail.alternatives
        };
      }
      // V4.6: 4/5 며칠뒤 자동 · 5/5 날짜지정에서는 알림톡 광고어/미지원 기능 차단 검사를 100% 제거!
      return { feasible: true };
    }

    var rules = CONSULT.getFeasibilityRules();
    for (var i = 0; i < rules.length; i++) {
      var rule = rules[i];
      // 정보성 알림톡은 24시간 발송 가능하므로 night_friendtalk 규칙 적용 제외
      if (rule.id === 'night_friendtalk') {
        var cls = CONSULT.classifyKakaoMessageType(qNum || 4, txt);
        if (cls && cls.allowNight) continue;
      }
      var pats = rule.patterns || [];
      for (var j = 0; j < pats.length; j++) {
        if (pats[j].test(txt)) {
          return {
            feasible: false,
            ruleId: rule.id,
            title: rule.title,
            reason: cleanUnsupportedReasonText(rule.reason),
            alternatives: (rule.alternatives || []).slice(0, 2)
          };
        }
      }
    }
    return { feasible: true };
  };

  // ── 2) Step 2: 파트너 주관식 목표 100% 보존 AI 맞춤 운영 흐름 생성 (정형 객관식으로 덮어쓰기 금지!)
  CONSULT.buildCustomScenarioExamples = function (goalText, subLabel, isPolitics) {
    var rawGoal = CONSULT.cleanSpeechFillers(goalText || '');
    var sub = String(subLabel || '우리 브랜드').trim();
    var topic = rawGoal
      .replace(/(?:을|를)?\s*(?:하고\s*싶어요|만들고\s*싶어요|늘리고\s*싶어요|알리고\s*싶어요|진행하고\s*싶어요|목표예요|목표입니다)\.?$/g, '')
      .trim() || rawGoal || sub;
    var shortTopic = tFirst(topic, 26);
    var hay = (rawGoal + ' ' + sub);
    var isPcQuote = /조립\s*PC|PC\s*조립|맞춤\s*PC|게이밍\s*PC|PC\s*견적|컴퓨터\s*조립|컴퓨터\s*견적/i.test(hay);
    var isGeneralQuote = !isPcQuote && /견적|인테리어|리모델링|시공|설치|청소|이사|정비|수리|제작\s*문의/i.test(hay);

    if (isPcQuote) {
      return {
        1: [
          "전국 어디서나 용도와 예산만 고르면 1분 만에 맞춤 조립 PC 견적서를 카톡으로 받아보는 신청페이지",
          "게이밍·영상편집·사무용별 가성비 추천 사양과 투명한 부품 견적을 비교해 주는 맞춤 PC 상담 신청페이지",
          "용산 전문가가 직접 검수·안전 배송·A/S까지 책임지는 전국 맞춤 조립 PC 무료 견적 신청페이지"
        ],
        2: [
          "주로 사용하실 PC 용도를 선택해 주세요 — '고성능 게이밍' / '영상편집·디자인 작업' / '사무·가성비 입문'",
          "생각하시는 PC 예산대를 선택해 주세요 — '100만 원 이하 실속형' / '150만 원대 인기형' / '프리미엄 하이엔드'",
          "희망하시는 견적 안내 방식을 선택해 주세요 — '카톡 견적서 바로 받기' / '부품 비교 상담 희망' / '당일 출고 가능 모델 추천'"
        ],
        3: [
          "맞춤 PC 견적 문의가 정상 접수되었습니다. 선택하신 용도·예산 기준 견적 안내 절차와 예상 회신 시간을 첫 알림톡으로 바로 보내드릴게요.",
          "조립 PC 견적 신청이 완료되었습니다. 담당 전문가 배정 안내와 부품 호환·안전 배송 기준 안내 링크를 1초 만에 발송할게요.",
          "견적 접수가 확인되었습니다. 신청 내역 확인 링크와 자주 묻는 조립·배송·A/S 안내 페이지를 첫 알림톡으로 보내드릴게요."
        ],
        4: [
          "1일 뒤 용도별 인기 조립 PC 추천 사양 가이드를 보내고, 3일 뒤 실제 전국 출고 후기와 조립비 우대 혜택 광고를 자동 발송합니다.",
          "3일 뒤 예산별 가성비 부품 조합 비교와 실제 구매 고객 후기, 1:1 재견적 상담 안내 광고를 보내드립니다.",
          "7일 뒤 이번 달 추천 조립 PC 스펙표와 전국 안전 배송·A/S 보장 혜택 안내 광고를 자동으로 챙겨드립니다."
        ],
        5: [
          "이번 주 금요일 오전 10시에 주말 한정 인기 조립 PC 특가 및 무료 조립 혜택 마감 안내를 신청자 전원에게 동시 발송합니다.",
          "다음 주 월요일 오전 9시 30분에 신규 그래픽카드·CPU 입고 소식과 빠른 출고 예약 안내를 전원에게 발송합니다.",
          "이달 말일 오전 10시에 월말 한정 가성비 PC 구성 및 무료 안전 배송 마감 리마인드 광고를 예약 발송합니다."
        ]
      };
    }

    if (isGeneralQuote) {
      return {
        1: [
          "조건과 희망 일정만 선택하면 1분 만에 투명한 '" + shortTopic + "' 맞춤 견적서를 카톡으로 받아보는 신청페이지",
          "'" + shortTopic + "' 실제 시공·진행 사례와 항목별 예상 비용을 한눈에 보고 무료 상담을 신청하는 페이지",
          "불필요한 추가 비용 없이 전문가와 1:1로 비교해 보는 '" + shortTopic + "' 무료 견적·상담 신청페이지"
        ],
        2: [
          "가장 원하시는 서비스 범위를 선택해 주세요 — '전체 맞춤 진행' / '부분·핵심 항목만' / '비용 비교 먼저'",
          "생각하시는 진행 시기를 선택해 주세요 — '이번 달 빠른 진행' / '1~2개월 이내' / '사전 예산 확인 단계'",
          "희망하시는 안내 방식을 선택해 주세요 — '카톡 견적서 먼저 받기' / '전화 1:1 상담' / '현장·방문 실측 예약'"
        ],
        3: [
          "'" + shortTopic + "' 견적 문의가 정상 접수되었습니다. 접수 내역 확인과 예상 견적 안내 절차를 첫 알림톡으로 바로 보내드릴게요.",
          "신청이 완료되었습니다. 담당 전문가 확인 후 안내드리는 절차와 사전 체크리스트 링크를 첫 알림톡으로 1초 만에 발송할게요.",
          "상담 접수가 확정되었습니다. 신청 내역 확인 링크와 자주 묻는 진행 절차·일정 안내를 첫 알림톡으로 전해드릴게요."
        ],
        4: [
          "1일 뒤 '" + shortTopic + "' 견적 볼 때 꼭 확인할 체크 포인트를 보내고, 3일 뒤 실제 진행 사례와 특별 우대 혜택 광고를 자동 발송합니다.",
          "3일 뒤 실제 고객 후기와 예산별 추천 구성 비교, 빠른 일정 확보 안내 광고를 자동으로 챙겨드립니다.",
          "7일 뒤 이달 추천 패키지 안내와 1:1 재견적·상담 예약 혜택 광고를 자동 발송합니다."
        ],
        5: [
          "이번 주 금요일 오전 10시에 이달 예약 마감 임박 안내와 우선 상담 혜택을 신청자 전원에게 동시 발송합니다.",
          "다음 주 월요일 오전 9시 30분에 신규 시즌 일정 오픈 소식과 빠른 접수 링크를 전원에게 발송합니다.",
          "이달 말일 오전 10시에 월말 한정 특별 우대 혜택 마감 리마인드 광고를 신청자 전원에게 예약 발송합니다."
        ]
      };
    }

    var q1List = isPolitics
      ? [
          "'" + shortTopic + "'에 관심 있는 지역 유권자를 위해 핵심 공약 요약집과 1초 소통 등록을 받는 신청페이지",
          "'" + shortTopic + "' 현안 간담회·행사 일정과 오시는 길을 안내하고 참석자를 모집하는 신청페이지",
          "'" + shortTopic + "' 진행 경과와 현장 활동 소식을 카톡으로 정기 전달하는 소통 신청페이지"
        ]
      : [
          "'" + shortTopic + "'에 관심 있는 고객을 위해 핵심 안내와 간편 신청 혜택을 한눈에 보여주는 신청페이지",
          "'" + shortTopic + "'을 고민 중인 고객이 부담 없이 1분 만에 무료 상담·체험을 신청하는 페이지",
          "'" + shortTopic + "' 실제 후기와 진행 과정을 보여주고 1초 간편 신청을 받는 모집 신청페이지"
        ];

    var q2List;
    if (/복근|바디프로필|헬스|피트니스|다이어트|운동|요가|필라테스|\bPT\b|식단/i.test(hay)) {
      q2List = [
        "현재 운동 경험을 선택해 주세요 — '운동이 처음인 입문자' / '헬스장 유경험자' / '바디프로필·대회 준비'",
        "가장 집중하고 싶은 목표를 선택해 주세요 — '6주 복근·체지방 감량' / '탄탄한 바디라인·근력' / '식단·루틴 밀착 관리'",
        "희망하시는 참여 시간대를 선택해 주세요 — '출근 전 오전반' / '퇴근 후 저녁반' / '주말 집중반'"
      ];
    } else if (/학원|강의|클래스|특강|교육|수학|영어|한국어|입시|코딩|세미나|수강생/i.test(hay)) {
      q2List = [
        "현재 실력·경험 단계를 선택해 주세요 — '완전 처음 입문자' / '기초 경험 있음' / '실전 심화 목표'",
        "가장 해결하고 싶은 고민을 선택해 주세요 — '기초 개념 정리' / '실전 적용·피드백' / '단기 성과 달성'",
        "희망하시는 수강 방식을 선택해 주세요 — '현장 오프라인 참여' / '온라인 라이브 참여' / '상담 먼저 받기'"
      ];
    } else if (/사과|과일|농원|식품|쇼핑몰|브랜드|상품|공구|구매|매장|카페/i.test(hay)) {
      q2List = [
        "가장 관심 있는 구성을 선택해 주세요 — '가성비 실속 구성' / '프리미엄 선물 구성' / '정기 배송 체험'",
        "주로 이용하시는 목적을 선택해 주세요 — '본인·가족용' / '지인·거래처 선물용' / '첫 체험 먼저'",
        "선호하시는 혜택 안내 방식을 선택해 주세요 — '오픈 정각 알림' / '첫 구매 할인 쿠폰' / '신상 소식 받기'"
      ];
    } else if (isPolitics) {
      q2List = [
        "가장 관심 있는 지역 현안을 선택해 주세요 — '교통·주차 개선' / '교육·보육 지원' / '주거·생활 안전'",
        "거주하시는 권역을 선택해 주세요 — '중심 권역' / '북부 권역' / '남부·외곽 권역'",
        "희망하시는 소통 방식을 선택해 주세요 — '정책 소식 수신' / '간담회 참석' / '현안 의견 제안'"
      ];
    } else {
      q2List = [
        "'" + tFirst(shortTopic, 14) + "' 현재 준비 단계를 선택해 주세요 — '처음 알아보는 중' / '비교·검토 단계' / '바로 시작 희망'",
        "가장 먼저 해결하고 싶은 고민을 선택해 주세요 — '핵심 방법·과정 궁금' / '비용·혜택 비교' / '1:1 맞춤 상담 희망'",
        "희망하시는 안내 방식을 선택해 주세요 — '자료·사례 먼저 받기' / '무료 체험·진단 예약' / '빠른 전화·카톡 상담'"
      ];
    }

    var q3List = [
      "신청 접수 확인과 함께 '" + shortTopic + "' 핵심 요약 가이드 및 일정 안내 링크를 첫 알림톡으로 바로 보내드릴게요.",
      "신청 완료 확인과 함께 '" + shortTopic + "' 사전 준비 체크리스트와 신청 내역 확인 링크를 1초 만에 발송할게요.",
      "접수 확정 안내와 함께 '" + shortTopic + "' 담당자 안내 및 자주 묻는 질문 정리본을 첫 알림톡으로 드릴게요."
    ];

    var q4List = [
      "1일 뒤 '" + shortTopic + "' 실전 핵심 팁을 보내고, 3일 뒤 실제 성공 후기와 맞춤 신청 혜택을 자동 발송하고 싶어요.",
      "일주일(7일)마다 '" + shortTopic + "' 관련 실전 노하우와 참여자 후기를 순서대로 챙겨드리고 싶어요.",
      "한 달(30일)마다 '" + shortTopic + "' 신규 기수 소식과 핵심 리포트를 자동으로 보내드리고 싶어요."
    ];

    var q5List = [
      "이번 주 금요일 오전 9시 30분에 '" + shortTopic + "' 마감 임박 안내와 우선 신청 링크를 전원에게 동시 발송하고 싶어요.",
      "다음 주 수요일 오전 10시에 '" + shortTopic + "' 시작 전 최종 일정과 준비물 안내를 한 번에 보내고 싶어요.",
      "이달 말일 오전 9시에 '" + shortTopic + "' 얼리버드 특별 혜택 마감 안내를 신청자 전원에게 예약 발송하고 싶어요."
    ];

    // ★ V4.6.2 Phase A Turn 1 본질(targetPainPoint · coreOffer · keyPillars) 직결 반영
    var essenceCtx = (arguments[4] && typeof arguments[4] === 'object') ? arguments[4] : null;
    var essPain = essenceCtx ? toCleanDisplayText(essenceCtx.targetPainPoint, '') : '';
    var essAudience = essenceCtx ? toCleanDisplayText(essenceCtx.targetAudience, '') : '';
    var essOffer = essenceCtx ? toCleanDisplayText(essenceCtx.coreOffer, '') : '';
    var essStyleKey = essenceCtx ? normalizeLandingStyle(essenceCtx.landingStyle || '') : '';
    var essStyleMeta = essStyleKey ? LANDING_PERSUASION_STYLES[essStyleKey] : null;
    var essPillars = (essenceCtx && Array.isArray(essenceCtx.keyPillars))
      ? essenceCtx.keyPillars.map(function (p) { return toCleanDisplayText(p, ''); }).filter(Boolean).slice(0, 6)
      : [];
    var toneHint = String(arguments[3] || '');
    var isPlayfulTone = /유쾌|위트|재밌|재미|밸런스|테스트|퀴즈/.test(toneHint);

    if (!isPolitics && !isPlayfulTone && (essPillars.length >= 2 || (essPain && essOffer))) {
      var pShortOffer = tFirst(essOffer || shortTopic, 34);
      var pShortPain = tFirst(essPain || essAudience, 36);
      var p1 = essPillars[0] || '';
      var p2 = essPillars[1] || '';
      var p3 = essPillars[2] || '';
      var p4 = essPillars[3] || '';
      var p5 = essPillars[4] || '';
      var p6 = essPillars[5] || '';
      var pEarly = [p1, p2, p3].filter(Boolean).join('·') || shortTopic;
      var pLater = [p4, p5, p6].filter(Boolean).join('·') || pShortOffer;
      if (essStyleKey === 'authority_expert') {
        q1List = [
          pShortPain
            ? (pShortPain + '을(를) 객관적 근거·체계로 정밀 점검하는 ' + pShortOffer + ' 진단·상담 신청페이지')
            : (sub + ' 전문 시스템으로 정밀 진단하는 ' + pShortOffer + ' 1:1 상담 신청페이지'),
          pEarly + ' 핵심 기준과 ' + pLater + ' 전문 시스템을 비교 점검하고 1:1 정밀 상담을 예약하는 페이지',
          sub + ' 전문가가 검증된 원칙으로 정리한 ' + pShortOffer + ' 사전 진단·상담 신청페이지'
        ];
      } else if (essStyleKey === 'benefit_commerce') {
        q1List = [
          pShortOffer + ' 핵심 혜택과 차별화 특장점 3가지를 한눈에 비교하고 한정 특전을 신청하는 페이지',
          pEarly + ' 실속 구성과 ' + pLater + ' 실제 변화 포인트를 보고 전용 혜택을 바로 받는 신청페이지',
          sub + ' 신청자 전용 ' + pShortOffer + ' 한정 혜택·체험권 즉시 신청페이지'
        ];
      } else if (essStyleKey === 'event_recruit') {
        q1List = [
          pShortOffer + ' 핵심 커리큘럼과 필수 참여 대상을 확인하고 선착순 자리를 신청하는 모집 페이지',
          pEarly + '부터 ' + pLater + '까지 한 번에 익히는 ' + sub + ' 참여 모집·특전 신청페이지',
          sub + ' 주최 ' + pShortOffer + ' 선착순 자리 예약 및 참여 특전 신청페이지'
        ];
      } else {
        q1List = [
          pShortPain
            ? (pShortPain + '을 위해 ' + pShortOffer + '을(를) 부담 없이 받아보는 공감 가이드 신청페이지')
            : (pShortOffer + ' 핵심 내용을 부담 없이 받아보는 신청페이지'),
          pEarly + ' 일상 체크 포인트와 ' + pLater + ' 실천 가이드를 따뜻하게 안내하고 1초 신청하는 페이지',
          sub + ' 전문가가 진심을 담아 정리한 ' + pShortOffer + ' 무료 가이드·안심 상담 신청페이지'
        ];
      }
      q2List = [
        '현재 가장 걱정되거나 먼저 확인하고 싶은 항목을 선택해 주세요 — \'' + tFirst(p1 ? (p1 + (p2 ? ('·' + p2) : '') + ' 확인') : '현재 상태 점검', 18) + '\' / \'' + tFirst(p4 || p3 || '가정·실천 방법 궁금', 18) + '\' / \'' + tFirst(p6 || p5 || '전문가 1:1 상담 희망', 18) + '\'',
        '지금 가장 마음이 쓰이는 상황을 골라주세요 — \'기다려도 될지 막막해요\' / \'집에서 먼저 해볼 방법이 궁금해요\' / \'체계적인 개별 상담을 받고 싶어요\'',
        '가장 먼저 받아보고 싶은 안내 구성을 선택해 주세요 — \'' + tFirst(pEarly, 18) + '\' / \'' + tFirst(pLater, 18) + '\' / \'전체 시리즈 순서대로 받기\''
      ];
      q3List = [
        '신청이 정상 접수되었습니다. ' + tFirst(essOffer || shortTopic, 34) + ' 확인 링크와 진행 순서 안내를 첫 알림톡으로 바로 보내드릴게요.',
        '접수가 완료되었습니다. 선택하신 고민에 맞춘 ' + tFirst(pEarly, 26) + ' 첫 회차 안내 링크를 첫 알림톡으로 1초 만에 전해드릴게요.',
        '신청 확인이 완료되었습니다. ' + sub + ' 핵심 안내 자료 열람 방법과 자주 묻는 질문 링크를 첫 알림톡으로 보내드릴게요.'
      ];
      q4List = [
        '1일 뒤 ' + pEarly + ' 일상 관찰·실천 핵심 가이드를 보내고, 3일 뒤 ' + pLater + ' 심화 안내와 1:1 상담 연결 메시지를 자동 발송합니다.',
        '1일 뒤 ' + tFirst(p1 || shortTopic, 16) + '·' + tFirst(p2 || '핵심 단서', 16) + ' 체크포인트, 4일 뒤 ' + tFirst(p4 || p3 || '실천 코칭', 20) + ', 7일 뒤 ' + tFirst(p5 || p6 || '개별 상담 안내', 20) + ' 시리즈를 발송합니다.',
        '2일 뒤 실제 변화 사례와 ' + tFirst(p5 || p4 || '검증된 전문 근거', 20) + '를 전하고, 5일 뒤 부담 없는 ' + sub + ' 맞춤 상담 안내를 자동 발송합니다.'
      ];
      q5List = [
        '이번 주 금요일 오전 10시에 ' + sub + ' ' + tFirst(pShortOffer, 22) + ' Q&A·상담 일정 안내를 신청자 전원에게 동시 발송합니다.',
        '다음 주 수요일 오전 9시 30분에 ' + tFirst(pLater, 24) + ' 집중 안내와 사전 예약 링크를 전원에게 예약 발송합니다.',
        '이달 말일 오전 10시에 다음 달 ' + sub + ' 개별 상담·교육 우선 접수 오픈 안내를 신청자 전원에게 발송합니다.'
      ];
    } else if (!isPolitics && !isPlayfulTone && essStyleMeta) {
      var stOffer = tFirst(essOffer || shortTopic, 28);
      if (essStyleKey === 'authority_expert') {
        q1List = [
          "'" + stOffer + "' 핵심 원인을 전문 기준으로 정밀 진단하고 1:1 상담을 예약하는 신청페이지",
          sub + " 검증된 3단계 전문 시스템과 핵심 근거를 확인하고 맞춤 진단을 신청하는 페이지",
          "'" + stOffer + "' 선택 기준 체크리스트를 확인하고 1:1 전문가 상담을 접수하는 신청페이지"
        ];
      } else if (essStyleKey === 'benefit_commerce') {
        q1List = [
          "'" + stOffer + "' 핵심 혜택과 차별화 특장점 3가지를 비교하고 한정 특전을 신청하는 페이지",
          "'" + stOffer + "' 실제 변화·만족 포인트와 제공 구성을 확인하고 전용 혜택을 받는 신청페이지",
          sub + " 신청자 전용 '" + stOffer + "' 한정 혜택·체험권 즉시 신청페이지"
        ];
      } else if (essStyleKey === 'event_recruit') {
        q1List = [
          "'" + stOffer + "' 모집 핵심 브리핑과 커리큘럼을 확인하고 선착순 자리를 신청하는 페이지",
          "'" + stOffer + "' 필수 참여 대상 체크 후 참여 특전과 선착순 접수를 완료하는 모집 페이지",
          sub + " 주최 '" + stOffer + "' 일정·순서를 확인하고 빠르게 참여 신청하는 페이지"
        ];
      } else {
        q1List = [
          "'" + stOffer + "' 혼자 고민하던 마음을 안심시키고 일상 실천 3단계 가이드를 받는 신청페이지",
          "'" + stOffer + "' 고민 공감 질문과 진정성 있는 실천 가이드를 부담 없이 신청하는 페이지",
          sub + "의 따뜻한 시선으로 정리한 '" + stOffer + "' 무료 가이드·안심 상담 신청페이지"
        ];
      }
    }

    // ★ V4.6 Phase A 톤앤매너(유쾌·감성·혜택·전문·심플) 컨셉 상속 지원
    if (isPlayfulTone && !isPolitics) {
      q1List = [
        "'" + shortTopic + "' 10초 자가진단으로 내 유형 찾고 맞춤 꿀팁 받는 유쾌한 참여 신청페이지",
        "피식 웃으며 참여하는 '" + shortTopic + "' 밸런스 게임 & 맞춤 추천 신청페이지",
        "지루한 설명 대신 딱 3초 만에 확인하는 '" + shortTopic + "' 재미있는 진단·혜택 신청페이지"
      ];
      q2List = [
        "지금 내 상태에 가장 가까운 쪽은? — '완전 공감! 지금 바로 필요해요' / '살짝 궁금해서 구경 왔어요' / '제대로 한 번 바꿔볼래요'",
        "'" + tFirst(shortTopic, 12) + "' 취향 밸런스 선택! — '짧고 굵은 핵심 꿀팁파' / '차근차근 친절 가이드파' / '직접 체험·상담 직진파'",
        "가장 먼저 해결하고 싶은 미니 미션은? — '오늘 당장 써먹을 1분 팁' / '실패 없는 추천 조합' / '깜짝 혜택 먼저 챙기기'"
      ];
      q3List = [
        "참여 완료! 고르신 답변이 안전하게 접수되었어요. 선택하신 유형에 맞춘 결과 확인 안내를 첫 알림톡으로 바로 보내드릴게요.",
        "접수가 완료되었습니다. 방금 선택하신 진단 결과 안내와 이용 방법 링크를 첫 알림톡으로 1초 만에 전해드릴게요.",
        "신청이 정상 확인되었습니다. 내 유형 맞춤 요약 가이드와 진행 일정 안내 링크를 첫 알림톡으로 바로 확인해 보세요."
      ];
      q4List = [
        "1일 뒤 피식 웃으며 1분 만에 따라 하는 '" + shortTopic + "' 핵심 꿀팁 짤막 가이드를 보내고, 3일 뒤 실제 참여자 생생 후기와 깜짝 혜택 광고를 자동 발송합니다.",
        "2일 뒤 '이런 분들께 딱 맞아요' 유형별 재미있는 비교 카드를 보내고, 5일 뒤 채널 친구 전용 혜택 광고를 챙겨드립니다.",
        "1일 뒤 가볍게 읽히는 체크리스트, 4일 뒤 인기 사례 Top3, 7일 뒤 마감 임박 리마인드 광고를 시리즈로 발송합니다."
      ];
      q5List = [
        "다가오는 주말 전 금요일 오전 10시에 '" + shortTopic + "' 깜짝 선착순 혜택 마감 안내를 신청자 전원에게 동시 발송합니다.",
        "다음 주 월요일 오전 9시 30분에 새 주를 가볍게 여는 '" + shortTopic + "' 특별 추천 소식을 전원에게 예약 발송합니다.",
        "이달 말일 오전 10시에 이달 한정 재미있는 참여 이벤트 마감 리마인드를 전원에게 동시 발송합니다."
      ];
    } else if (/감성|따뜻|스토리|진심|공감/.test(toneHint) && !isPolitics) {
      q1List = [
        "바쁜 일상 속 작은 여유, '" + shortTopic + "' 진심 어린 이야기와 맞춤 안내를 전하는 신청페이지",
        "'" + shortTopic + "' 고민을 혼자 안고 계신 분께 따뜻하게 다가가는 1:1 공감 신청페이지",
        "처음이라 망설여지는 분도 편안하게 시작하는 '" + shortTopic + "' 스토리·안내 신청페이지"
      ];
      q2List = [
        "요즘 가장 마음이 쓰이는 부분을 골라주세요 — '처음이라 차근차근 알고 싶어요' / '내 상황에 맞는 이야기가 궁금해요' / '편하게 상담받아 보고 싶어요'",
        "어떤 속도로 안내받으시면 좋을까요? — '핵심 이야기 먼저 천천히' / '실제 후기부터 찬찬히' / '가까운 일정으로 바로 만남'",
        "가장 기대하시는 변화는 무엇인가요? — '마음 놓이는 확실한 해결' / '꾸준히 이어가는 좋은 습관' / '믿고 맡길 전문가와의 연결'"
      ];
    } else if (/혜택|할인|쿠폰|특가|이벤트|선착순|전환/.test(toneHint) && !isPolitics) {
      q1List = [
        "지금 신청하면 채널 친구 전용 혜택까지 한 번에! '" + shortTopic + "' 특별 모집 신청페이지",
        "선착순 마감 전 꼭 챙겨야 할 '" + shortTopic + "' 핵심 혜택·무료 체험 신청페이지",
        "복잡한 절차 없이 카카오 1초 신청으로 바로 연결되는 '" + shortTopic + "' 우대 혜택 신청페이지"
      ];
    }

    return { 1: q1List, 2: q2List, 3: q3List, 4: q4List, 5: q5List };
  };

  CONSULT.recommendFlow = function (ctx) {
    ctx = ctx || {};
    var sec = CONSULT.getSector(ctx.sectorId);
    var sub = String(ctx.subIndustry || (sec ? sec.shortTitle : '')).trim();
    var flows = (Array.isArray(ctx.customFlows) && ctx.customFlows.length)
      ? ctx.customFlows
      : CONSULT.getFlowsForContext(ctx.sectorId, sub);
    var goal = String(ctx.goalText || '').trim();
    var shortGoal = tFirst(goal || sub || '맞춤 캠페인', 24);

    function buildCustomFlowObject(baseFlow, customTitle, customSummary, customReason) {
      var base = baseFlow || flows[0] || { id: 'FLOW_4', trackId: 'TRACK_4', useWebzine: true };
      var finalTitle = CONSULT.cleanPartnerText(customTitle || (shortGoal + ' 맞춤 자동화 흐름'));
      var finalSummary = CONSULT.cleanPartnerText(customSummary || ("'" + shortGoal + "' 목표에 맞춰 신청페이지부터 맞춤 카톡까지 자동으로 연결하는 전용 흐름입니다."));
      var finalReason = CONSULT.cleanPartnerText(customReason || ("적어주신 '" + shortGoal + "' 목표를 중심으로 신청페이지·맞춤 질문·자동 후속 카톡을 일관되게 연결해 전환율을 높여드려요."));
      return {
        id: 'CUSTOM_AI_FLOW',
        flowId: 'CUSTOM_AI_FLOW',
        baseFlowId: base.id || 'FLOW_4',
        trackId: base.trackId || 'TRACK_4',
        icon: '✨',
        badge: 'AI 맞춤 추천',
        isCustomScenario: true,
        goalText: goal,
        title: finalTitle,
        flowTitle: finalTitle,
        summary: finalSummary,
        reason: finalReason,
        useWebzine: !!base.useWebzine,
        pipeline: [
          { step: '신청페이지', text: "'" + tFirst(shortGoal, 18) + "' 핵심 소개 및 1초 간편 신청" },
          { step: '즉시 첫 카톡', text: '신청 접수 확인 알림톡 및 핵심 가이드 즉시 발송' },
          { step: '후속 자동 카톡', text: '선택한 고객 유형별 맞춤 광고·후기·마감 안내 자동 발송' }
        ],
        pills: [
          tFirst(shortGoal, 12) + ' 신청',
          '즉시 접수 알림톡',
          '유형별 맞춤 광고'
        ]
      };
    }

    function localPick() {
      var g = goal.toLowerCase();
      var pickId = 'FLOW_4';
      var reason = "적어주신 '" + shortGoal + "' 목표에 맞춰 고객 성향별 맞춤 카톡을 자동 분기 발송하면 상담·등록 전환율이 가장 높아져요.";
      if (/설명회|세미나|웨비나|특강|일정|마감|신고|예약|리마인드|노쇼|행사|오픈런|공구|프리오더|진료|검진/.test(g)) {
        pickId = 'FLOW_1';
        reason = "적어주신 '" + shortGoal + "' 일정에 맞춰 D-3·D-1 자동 리마인드를 보내면 노쇼를 크게 줄이고 참여율을 끌어올릴 수 있어요.";
      } else if (/연재|칼럼|매주|정기|주보|챌린지|팬덤|구독|레시피|소식/.test(g)) {
        pickId = 'FLOW_3';
        reason = "적어주신 '" + shortGoal + "' 목표에 맞춰 주기적인 콘텐츠와 안내를 자동 발송하며 신뢰와 신청 전환을 차곡차곡 쌓아드려요.";
      } else if (/스탬프|적립|포인트|vip|단골|출석|완주|개근|재방문/.test(g)) {
        pickId = 'FLOW_5';
        reason = "적어주신 '" + shortGoal + "' 목표에 맞춰 참여 횟수와 관심을 자동 누적해 핵심 고객을 단골로 전환해 드려요.";
      } else if (/qr|현장|테이블|로비|택배|박스|체크인|오프라인|대기실/.test(g)) {
        pickId = 'FLOW_6';
        reason = "적어주신 '" + shortGoal + "' 현장에서 QR 스캔 3초 만에 고객을 모으고 안내와 후속 카톡까지 자동으로 이어드려요.";
      } else if (/무료|쿠폰|체험|가이드|자료|워크북|모집/.test(g) && !/진단|유형|분기|맞춤/.test(g)) {
        pickId = 'FLOW_2';
        reason = "적어주신 '" + shortGoal + "' 목표에 맞춰 신규 고객이 부담 없이 1초 신청하고 핵심 안내와 후속 카톡을 받아보게 설계해 드려요.";
      }
      var found = CONSULT.getFlow(ctx.sectorId, pickId, flows, sub) || flows[0];
      return buildCustomFlowObject(found, shortGoal + ' 맞춤 자동화 흐름', null, reason);
    }

    if (!CONSULT.hasAiAvailable(ctx)) {
      return Promise.resolve(localPick());
    }

    var flowSummaryList = flows.map(function (f, idx) {
      return (idx + 1) + '. [' + f.id + '] ' + f.title + ' — ' + f.summary;
    }).join('\n');

    var sys = [
      '당신은 고마워톡 수석 마케팅 컨설턴트입니다.',
      '파트너가 직접 적은 [파트너 주관식 목표]를 최우선으로 반영하여, 기존 정형화된 타 업종/타 주제 흐름으로 덮어쓰지 말고 파트너 목표 전용 카톡 자동화 흐름을 설계해 주세요.',
      '내부 전문용어(뜰채, 시트 정수 더하기, 트랙 번호, ' + TOSS_BANNED_LIT + ')는 절대 쓰지 말고 쉬운 일상 언어로 작성하세요.',
      '출력 JSON만: {"baseFlowId":"FLOW_1~FLOW_6 중 구조 기반 1개","flowTitle":"파트너 주관식 목표가 담긴 자연스러운 흐름 제목(24자 이내)","summary":"파트너 목표 중심 1줄 요약(55자 이내)","reason":"파트너 목표에 이 흐름이 효과적인 이유 1~2문장"}'
    ].join('\n');

    var user = '[분야] ' + (sec ? sec.title : '') + ' / [세부 업종] ' + sub +
      '\n[★ 최우선 파트너 주관식 목표] ' + goal +
      '\n\n[구조 참고용 6가지 기본 틀]\n' + flowSummaryList +
      '\n\nJSON만 출력하세요.';

    return TOSS.callAI({
      mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token,
      system: sys, user: user, responseMimeType: 'application/json',
      temperature: 0.3, maxOutputTokens: 600
    }).then(function (raw) {
      var obj = extractJson(raw);
      if (!obj || (!obj.flowTitle && !obj.baseFlowId && !obj.flowId)) return localPick();
      var baseId = obj.baseFlowId || obj.flowId || 'FLOW_4';
      var matched = flows.find(function (f) { return f.id === baseId; }) || flows[0];
      return buildCustomFlowObject(
        matched,
        obj.flowTitle || (shortGoal + ' 맞춤 자동화 흐름'),
        obj.summary || '',
        obj.reason || localPick().reason
      );
    }).catch(function () {
      return localPick();
    });
  };

  // ── 3) Step 3: 업종·플로우·주관식 목표 맥락에 100% 맞춘 살아있는 질문 & Tap-to-Edit 예시 칩 3개 생성
  var GENERIC_Q2_EXAMPLES = [
    "현재 가장 궁금하신 내용을 선택해 주세요 — '서비스 내용 확인' / '비용·혜택 문의' / '상담·예약 희망'",
    "문의하시는 목적을 선택해 주세요 — '처음 알아보는 중' / '비교·검토 중' / '바로 시작 희망'",
    "희망하시는 연락 방식을 선택해 주세요 — '카톡 안내' / '전화 상담' / '방문 예약'"
  ];
  CONSULT.ensureQ2Examples = function (chips, subPack, sec, sub) {
    var isValid = function (c) { return typeof c === 'string' && /—\s*'[^']+'/.test(c); };
    var list = Array.isArray(chips) ? chips.filter(isValid) : [];
    if (list.length >= 3) return list.slice(0, 3);
    var pool = [];
    if (subPack && subPack.pack && subPack.pack.examples && subPack.pack.examples[2]) {
      pool = subPack.pack.examples[2].map(function (x) { return interpolateSub(x, sub); }).filter(isValid);
    }
    if (pool.length < 3 && sec && sec.examples && sec.examples[2]) {
      pool = pool.concat(sec.examples[2].filter(isValid));
    }
    var merged = list.concat(pool).concat(GENERIC_Q2_EXAMPLES);
    var out = [];
    merged.forEach(function (c) { if (out.length < 3 && out.indexOf(c) === -1) out.push(c); });
    return out;
  };
  CONSULT.buildLocalQuestionPack = function (qNum, ctx) {
    ctx = ctx || {};
    var sec = CONSULT.getSector(ctx.sectorId);
    var rawSub = String(ctx.rawSubIndustry || ctx.subIndustry || (sec ? sec.shortTitle : '비즈니스')).trim();
    var parsed = CONSULT.sanitizeSubIndustryLabel(rawSub, ctx.sectorId);
    var sub = String(ctx.subIndustry ? CONSULT.sanitizeSubIndustryLabel(ctx.subIndustry, ctx.sectorId).cleanLabel : parsed.cleanLabel).trim();
    var isPolitics = parsed.isPolitics || CONSULT.isPoliticsDomain(sub);
    var cleanFn = isPolitics ? CONSULT.cleanPoliticsText : CONSULT.cleanPartnerText;

    var customGoal = String(ctx.customScenarioInput || (ctx.customScenarioData && ctx.customScenarioData.goalText) || '').trim();
    var flow = CONSULT.getFlow(ctx.sectorId, ctx.flowId, ctx.customFlows, rawSub, ctx.customScenarioData);
    var flowTitle = flow ? flow.title : '카카오 자동 운영 흐름';
    var A = ctx.answers || {};
    var owner = String(ctx.ownerName || '파트너님').trim();
    var meta = CONSULT.Q_META[qNum - 1] || CONSULT.Q_META[0];
    var subPack = CONSULT.matchSubDomainPack(ctx.sectorId, rawSub) || CONSULT.matchSubDomainPack(ctx.sectorId, sub);
    var batchMap = ctx.customExamplesMap || null;
    var batchChips = (batchMap && Array.isArray(batchMap[qNum]) && batchMap[qNum].length >= 2) ? batchMap[qNum] : null;
    var toneContext = String(ctx.toneStyle || ctx.campaignConcept || '').trim();
    var csd = (ctx.customScenarioData && typeof ctx.customScenarioData === 'object') ? ctx.customScenarioData : {};
    var resolvedStyle = normalizeLandingStyle(ctx.landingStyle || csd.landingStyle || '') || '';
    var essenceCtx = {
      refinedCategory: toCleanDisplayText(ctx.refinedCategory || csd.refinedCategory || sub, ''),
      targetAudience: toCleanDisplayText(ctx.targetAudience || csd.targetAudience, ''),
      targetPainPoint: toCleanDisplayText(ctx.targetPainPoint || csd.targetPainPoint, ''),
      coreOffer: toCleanDisplayText(ctx.coreOffer || csd.coreOffer || customGoal, ''),
      landingStyle: resolvedStyle,
      keyPillars: Array.isArray(ctx.keyPillars) && ctx.keyPillars.length
        ? ctx.keyPillars
        : (Array.isArray(csd.keyPillars) ? csd.keyPillars : [])
    };
    var hasRichEssence = !!(essenceCtx.keyPillars.length >= 2 || (essenceCtx.targetPainPoint && essenceCtx.coreOffer));
    var customScenarioMap = (customGoal || toneContext || hasRichEssence || (qNum === 1 && resolvedStyle))
      ? CONSULT.buildCustomScenarioExamples(customGoal || essenceCtx.coreOffer || sub, sub, isPolitics, toneContext, essenceCtx)
      : null;
    var rawChips = batchChips
      ? batchChips.slice(0, 3)
      : (customScenarioMap && Array.isArray(customScenarioMap[qNum])
        ? customScenarioMap[qNum].slice(0, 3)
        : ((subPack && subPack.pack && subPack.pack.examples && subPack.pack.examples[qNum])
          ? subPack.pack.examples[qNum].map(function (x) { return interpolateSub(x, sub); })
          : ((sec && sec.examples && sec.examples[qNum]) ? sec.examples[qNum].slice(0, 3) : [])));

    var qText = '';
    var labelText = meta.label;
    var hintText = meta.usageHint;
    var guideLine = meta.guideLine || '';

    // ② 신청질문: 어떤 경로(자유 발화 / 업종 선택 / 오프라인 폴백)로 와도 업종 맞춤 객관식 예시 3개 100% 보장 (단, Phase A 톤앤매너·4대 본질 컨셉이 있으면 최우선 유지!)
    if (qNum === 2) {
      if (!batchChips && !toneContext && !hasRichEssence && subPack && subPack.pack && subPack.pack.examples && subPack.pack.examples[2]) {
        rawChips = subPack.pack.examples[2].map(function (x) { return interpolateSub(x, sub); });
      }
      rawChips = CONSULT.ensureQ2Examples(rawChips, subPack, sec, sub);
    }

    if (qNum === 1) {
      qText = (ctx.customQ1Text && String(ctx.customQ1Text).trim())
        ? String(ctx.customQ1Text).trim()
        : (isPolitics
          ? '어떤 지역 현안이나 관심사를 가진 유권자가 이 신청페이지에서 신청하게 만들까요?'
          : '어떤 고민이나 목표를 가진 고객이 이 신청페이지에서 신청하게 만들까요?');
    } else if (qNum === 2) {
      qText = isPolitics
        ? '유권자마다 맞춤 카톡을 다르게 보내기 위해, 신청할 때 어떤 객관식 질문을 물어볼까요?'
        : '고객마다 맞춤 카톡을 다르게 보내기 위해, 신청할 때 어떤 객관식 질문을 물어볼까요?';
    } else if (qNum === 3) {
      qText = '신청 버튼을 누르자마자 1초 만에 도착할 환영·접수확인 첫 알림톡에는 어떤 내용을 담을까요?';
    } else if (qNum === 4) {
      qText = '신청한 날을 기준으로, 며칠 간격으로 자동 안부·정보 카톡을 챙겨드릴까요?';
    } else {
      qText = '달력의 특정 날짜와 시간을 콕 찍어 신청자 전원에게 동시에 보낼 카톡이 있나요?';
    }

    return {
      qNum: qNum,
      courseLabel: meta.courseLabel,
      label: labelText,
      tabRef: meta.tabRef || '',
      nextCta: meta.nextCta || '',
      analogyBadge: meta.analogyBadge || '',
      guideLine: guideLine,
      usageHint: hintText,
      questionText: cleanFn(qText),
      exampleChips: rawChips.slice(0, 3).map(function (c) {
        var cleaned = cleanFn(c);
        return qNum === 3 ? sanitizeQ3ExampleChip(cleaned) : cleaned;
      })
    };
  };

  CONSULT.formatConsultAnswers = function (answers) {
    return CONSULT.Q_META.map(function (m) {
      var cleanVal = answers ? toCleanDisplayText(answers[m.n], '') : '';
      return cleanVal ? ('Q' + m.n + ' [' + m.label + ']: ' + cleanVal) : null;
    }).filter(Boolean).join('\n') || '(아직 입력된 답변 없음)';
  };

  CONSULT.buildGuardrailManualSummary = function () {
    var rules = CONSULT.getFeasibilityRules();
    return rules.map(function (r, idx) {
      return (idx + 1) + ') [불가] ' + r.title + ' → 사유: ' + r.reason +
        ' / 대안: ' + (r.alternatives || []).map(function (a) { return a.label; }).join(' 또는 ');
    }).join('\n');
  };

  // STEP 2 -> STEP 3 전환 시 1회 JSON 호출로 Q1~Q5 전체 맞춤 예시(각 3개, 총 15개) + Q1 질문을 한 번에 동적 생성
  CONSULT.generateConsultExamplesBatch = function (ctx) {
    ctx = ctx || {};
    var sec = CONSULT.getSector(ctx.sectorId);
    var rawSub = String(ctx.rawSubIndustry || ctx.subIndustry || (sec ? sec.shortTitle : '')).trim();
    var parsed = CONSULT.sanitizeSubIndustryLabel(rawSub, ctx.sectorId);
    var sub = String(ctx.subIndustry ? CONSULT.sanitizeSubIndustryLabel(ctx.subIndustry, ctx.sectorId).cleanLabel : parsed.cleanLabel).trim();
    var isPolitics = parsed.isPolitics || CONSULT.isPoliticsDomain(sub);
    var cleanFn = isPolitics ? CONSULT.cleanPoliticsText : CONSULT.cleanPartnerText;
    var customGoal = String(ctx.customScenarioInput || (ctx.customScenarioData && ctx.customScenarioData.goalText) || '').trim();
    var extractedGoal = String(customGoal || ctx.extractedGoal || parsed.extractedGoal || '').trim();
    var flow = CONSULT.getFlow(ctx.sectorId, ctx.flowId, ctx.customFlows, rawSub, ctx.customScenarioData);
    var localMap = {};
    for (var n = 1; n <= CONSULT.TOTAL_Q; n++) {
      localMap[n] = CONSULT.buildLocalQuestionPack(n, ctx).exampleChips;
    }
    var localQ1Text = CONSULT.buildLocalQuestionPack(1, ctx).questionText;

    if (!sub || !CONSULT.hasAiAvailable(ctx)) {
      return Promise.resolve({
        q1QuestionText: localQ1Text,
        examplesMap: localMap,
        source: 'local_clean'
      });
    }

    var politicsRule = isPolitics
      ? [
          '★ [정치·선거·공공 도메인 금기어 규칙 — 공직선거법 준수]',
          '- 상업적 용어("첫 혜택 즉시 발급", "할인 쿠폰", "무료 사은품", "구매 유도", "매출 전환", "브랜드 팬덤", "특가", "할인")는 단 한 글자도 절대 쓰지 마세요.',
          '- q3는 반드시 "핵심 공약 요약집, 개소식·간담회 안내, 의정 보고서, 현안 팩트체크 카드, 비전 쇼츠 영상 링크" 등 합법적 정책·소통 자료로만 작성하세요.'
        ].join('\n')
      : '';

    var todayYmd = formatDateToYmd(getTodayBaseDate());
    var toneStyle = toCleanDisplayText(ctx.toneStyle, '');
    var campaignConcept = toCleanDisplayText(ctx.campaignConcept, '');
    var consultingReply = toCleanDisplayText(ctx.consultingReply, '');
    var briefingSummary = toCleanDisplayText(ctx.brainBriefingSummary, '');
    var csdBatch = (ctx.customScenarioData && typeof ctx.customScenarioData === 'object') ? ctx.customScenarioData : {};
    var refinedCategory = toCleanDisplayText(ctx.refinedCategory || csdBatch.refinedCategory || sub, '');
    var targetAudience = toCleanDisplayText(ctx.targetAudience || csdBatch.targetAudience, '');
    var targetPainPoint = toCleanDisplayText(ctx.targetPainPoint || csdBatch.targetPainPoint, '');
    var coreOffer = toCleanDisplayText(ctx.coreOffer || csdBatch.coreOffer, '');
    var batchLandingStyle = normalizeLandingStyle(ctx.landingStyle || csdBatch.landingStyle || '') || '';
    var batchStyleMeta = batchLandingStyle ? LANDING_PERSUASION_STYLES[batchLandingStyle] : null;
    var keyPillars = (Array.isArray(ctx.keyPillars) && ctx.keyPillars.length)
      ? ctx.keyPillars.map(function (p) { return toCleanDisplayText(p, ''); }).filter(Boolean).slice(0, 6)
      : (Array.isArray(csdBatch.keyPillars) ? csdBatch.keyPillars.map(function (p) { return toCleanDisplayText(p, ''); }).filter(Boolean).slice(0, 6) : []);
    var phaseAHistText = Array.isArray(ctx.phaseAHistory)
      ? ctx.phaseAHistory.slice(-6).map(function (h) {
          return (h && h.role === 'user' ? '파트너: ' : '고마워: ') + toCleanDisplayText(h && h.text, '');
        }).filter(Boolean).join('\n')
      : '';

    var sys = [
      '당신은 고마워톡 수석 컨설턴트입니다. [세부 업종], [타깃 고객·고민], [핵심 제안 가치], [핵심 소재·회차], [확정된 4대 랜딩 설득 스타일], 그리고 앞단 방향 잡기에서 합의된 [톤앤매너·기획 컨셉]을 100% 상속해 Q1~Q5 맞춤 예시 각 3개(총 15개)와 Q1 질문 1문장을 JSON 하나로 작성하세요.',
      '규칙: 타 업종 혼입·URL/홈페이지 안내 오독·내부 용어(뜰채, 트랙 번호, ' + TOSS_BANNED_LIT + ') 금지. 각 예시 35~75자. 핵심 타깃 고민·제안 가치·확정된 랜딩 설득 스타일·구체 소재가 q1~q5 보기에 생생하게 살아나야 합니다!',
      politicsRule,
      '- q1(① 신청페이지): ' + (isPolitics ? '지역 유권자 대상 공약·소통 주제' : '확정된 4대 랜딩 설득 스타일의 톤·CTA와 타깃 고민·핵심 제안 가치가 살아있는 모집 주제'),
      "- q2(② 신청질문): 반드시 순수 질문과 선택지 형식 \"질문 — '선택지1' / '선택지2' / '선택지3'\" (앞단 원문 문장 그대로 붙여넣기 절대 금지! 핵심 고민·관찰 단서·유형 분기 질문 작성)",
      '- q3(③ 첫 알림톡): ' + (isPolitics ? '등록 확인·공약/행사 안내(상업어·채널추가 유도 금지)' : '순수 접수확인 정보성 알림톡(쿠폰·할인·특가·이벤트·무료증정·채널추가 유도 절대 금지)'),
      '- q4(④ 며칠뒤 자동): 핵심 소재·회차를 1차·2차·3차 흐름으로 이어주는 후속 메시지 아이디어 3종',
      '- q5(⑤ 날짜지정): 오늘(' + todayYmd + ') 이후의 미래 날짜·시각 1회 예약 발송 3종 (과거 연도 2024년/2025년 절대 금지! 매월/매주 반복 금지)',
      'JSON만 출력: {"q1QuestionText":"...","q1":["..","..",".."],"q2":["..","..",".."],"q3":["..","..",".."],"q4":["..","..",".."],"q5":["..","..",".."]}'
    ].filter(Boolean).join('\n');

    var user = '[오늘 날짜] ' + todayYmd +
      '\n[세부 업종] ' + (sec ? sec.title : '기타') + ' / ' + (refinedCategory || sub) +
      (targetAudience ? ('\n[타깃 고객(Target Audience)] ' + targetAudience) : '') +
      (targetPainPoint ? ('\n[핵심 타깃·고민(Pain Point)] ' + targetPainPoint) : '') +
      (coreOffer ? ('\n[핵심 제안 가치(Core Offer)] ' + coreOffer) : '') +
      (batchStyleMeta ? ('\n[확정된 4대 랜딩 설득 스타일] ' + batchStyleMeta.label + ' (' + batchStyleMeta.key + ') · 흐름: ' + batchStyleMeta.flow.join(' → ') + ' · CTA 톤: ' + batchStyleMeta.ctaTone) : '') +
      (keyPillars.length ? ('\n[핵심 소재·회차(Key Pillars)] ' + keyPillars.join(', ')) : '') +
      (customGoal && customGoal !== coreOffer ? ('\n[목표] ' + customGoal) : '') +
      (extractedGoal && extractedGoal !== customGoal && extractedGoal !== coreOffer ? ('\n[보조목표] ' + extractedGoal) : '') +
      (toneStyle ? ('\n[합의된 톤앤매너] ' + toneStyle) : '') +
      (campaignConcept ? ('\n[합의된 핵심 컨셉] ' + campaignConcept) : '') +
      (briefingSummary ? ('\n[합의된 방향 요약] ' + briefingSummary) : '') +
      (consultingReply ? ('\n[고마워 컨설팅 제안] ' + consultingReply) : '') +
      (phaseAHistText ? ('\n[앞단 대화 맥락]\n' + phaseAHistText) : '') +
      (flow ? ('\n[흐름] ' + flow.title) : '') +
      '\nJSON만 출력하세요.';

    return TOSS.callAI({
      mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token, userToken: ctx.userToken || ctx.token,
      kakao_user_id: ctx.kakao_user_id || '', deviceId: ctx.deviceId || '', tier: ctx.tier || '',
      chatPhase: 'phase_b_batch', isNewSession: false,
      system: sys, user: user, responseMimeType: 'application/json',
      temperature: 0.4, maxOutputTokens: 2560, thinkingBudget: 0
    }).then(function (raw) {
      var obj = extractJson(raw);
      if (!obj || typeof obj !== 'object') {
        return { q1QuestionText: localQ1Text, examplesMap: localMap, source: 'local_clean' };
      }
      var mergedMap = {};
      var aiFilledCount = 0;
      for (var q = 1; q <= CONSULT.TOTAL_Q; q++) {
        var arr = obj['q' + q] || (obj.examples && (obj.examples[q] || obj.examples[String(q)]));
        if (Array.isArray(arr) && arr.length >= 3) {
          var cleaned = arr.slice(0, 3).map(function (c) {
            var s = cleanFn(String(c || '').trim());
            return q === 3 ? sanitizeQ3ExampleChip(s) : s;
          }).filter(Boolean);
          if (cleaned.length === 3) {
            mergedMap[q] = cleaned;
            aiFilledCount++;
            continue;
          }
        }
        mergedMap[q] = localMap[q];
      }
      return {
        q1QuestionText: obj.q1QuestionText ? cleanFn(obj.q1QuestionText) : localQ1Text,
        examplesMap: mergedMap,
        source: aiFilledCount >= 3 ? 'ai_batch' : 'local_clean'
      };
    }).catch(function () {
      return { q1QuestionText: localQ1Text, examplesMap: localMap, source: 'local_clean' };
    });
  };

  // Q1 시작 시: 미리 받아둔 Q1~Q5 배치가 있으면 즉시 반환, 없으면 1회 배치 호출로 Q1~Q5 전체 생성 후 Q1 반환
  CONSULT.getInitialQ1 = function (ctx) {
    ctx = ctx || {};
    if (ctx.customExamplesMap && Array.isArray(ctx.customExamplesMap[1]) && ctx.customExamplesMap[1].length >= 2) {
      var readyPack = CONSULT.buildLocalQuestionPack(1, ctx);
      readyPack.examplesMap = ctx.customExamplesMap;
      readyPack.source = 'ai_prefetched';
      return Promise.resolve(readyPack);
    }

    return CONSULT.generateConsultExamplesBatch(ctx).then(function (batch) {
      var pack = CONSULT.buildLocalQuestionPack(1, Object.assign({}, ctx, {
        customExamplesMap: batch.examplesMap,
        customQ1Text: batch.q1QuestionText
      }));
      pack.examplesMap = batch.examplesMap;
      pack.q1QuestionText = batch.q1QuestionText;
      pack.source = batch.source;
      return pack;
    });
  };

  // 매 답변 제출 시: ① 고마워톡 매뉴얼 불가능 기능 검증(Feasibility Guardrail) ② 통과 시 다음 맥락 질문 + Tap-to-Edit 예시 칩 3개 생성
  CONSULT.evaluateAndAdvance = function (ctx) {
    ctx = ctx || {};
    var qNum = Number(ctx.qNum) || 1;
    var userText = String(ctx.userText || '').trim();
    var sec = CONSULT.getSector(ctx.sectorId);
    var rawSub = String(ctx.rawSubIndustry || ctx.subIndustry || (sec ? sec.shortTitle : '')).trim();
    var parsed = CONSULT.sanitizeSubIndustryLabel(rawSub, ctx.sectorId);
    var sub = String(ctx.subIndustry ? CONSULT.sanitizeSubIndustryLabel(ctx.subIndustry, ctx.sectorId).cleanLabel : parsed.cleanLabel).trim();
    var isPolitics = parsed.isPolitics || CONSULT.isPoliticsDomain(sub);
    var cleanFn = isPolitics ? CONSULT.cleanPoliticsText : CONSULT.cleanPartnerText;
    var flow = CONSULT.getFlow(ctx.sectorId, ctx.flowId, ctx.customFlows, rawSub, ctx.customScenarioData);

    // ① 1차 하드 가드레일 (로컬 매뉴얼 정규식 + 카카오 야간 20:00~08:00 정밀 검문 — 온라인/오프라인 무관 100% 차단)
    var localCheck = CONSULT.checkFeasibilityLocal(userText, { qNum: qNum, time24List: ctx.time24List });
    if (!localCheck.feasible) {
      return Promise.resolve({
        feasible: false,
        guardrail: {
          ruleId: localCheck.ruleId,
          title: localCheck.title,
          reason: localCheck.reason,
          exactMessage: localCheck.exactMessage || '',
          alternatives: localCheck.alternatives
        }
      });
    }

    var nextAnswers = Object.assign({}, ctx.answers || {});
    nextAnswers[qNum] = userText;
    var isLastQ = qNum >= CONSULT.TOTAL_Q;
    var nextQNum = isLastQ ? CONSULT.TOTAL_Q : (qNum + 1);
    var localNext = isLastQ ? null : CONSULT.buildLocalQuestionPack(nextQNum, Object.assign({}, ctx, { answers: nextAnswers }));

    // 오프라인(키/프록시 미설정) 즉시 진행
    if (!CONSULT.hasAiAvailable(ctx)) {
      return Promise.resolve({
        feasible: true,
        completedInterview: isLastQ,
        ackText: isLastQ ? '5가지 핵심 내용을 아주 잘 정리해 주셨어요! 이제 브랜드 로고와 컬러·사진을 담아볼까요?' : '',
        nextPack: localNext
      });
    }

    // ② 2차 AI 심층 매뉴얼 검문소 + 다음 맥락 질문 & 예시 칩 3개 동적 생성
    var nextMeta = CONSULT.Q_META[nextQNum - 1];
    var politicsLine = isPolitics
      ? '※ [정치·선거 도메인] 상업 용어("첫 혜택 즉시 발급", "할인 쿠폰", "무료 사은품", "구매 유도", "매출 전환", "브랜드 팬덤") 사용을 전면 금지합니다.'
      : '';
    var sys = [
      '당신은 고마워톡(카카오톡 자동화 플랫폼) 수석 컨설턴트입니다.',
      '지금은 파트너의 Q' + qNum + ' 답변을 검토하고, 1) 고마워톡 시스템에서 물리적으로 불가능한 기능이 포함됐는지 먼저 검문한 뒤, 2) 가능할 때만 다음 질문과 예시 칩 3개를 만듭니다.',
      '',
      '[절대 매뉴얼 검문 기준 — 아래 중 하나라도 파트너 답변에 요구되면 반드시 feasible=false로 차단하세요!]',
      CONSULT.buildGuardrailManualSummary(),
      '※ 위 목록 외라도 "실시간 맞춤 영상/음성/이미지 즉석 자동 제작 발송", "카톡방 내 실시간 AI 1:1 자유 채팅 상담", "채널 추가 전 고객 광고 메시지 강제 발송", "알림톡 본문에 할인·특가·쿠폰 또는 채널 추가 유도 문구 기재", "고마워톡 자체 카드결제창/장바구니 내장", "신청폼 내 사진·서류 파일 업로드", "야간(20:00~08:00) 광고 메시지 발송", "한 회차 6개 이상 다중 분기"가 포함되면 절대 통과시키지 마세요!',
      '※ 단, 예약·신청 확인·일정 리마인드 같은 정보성 알림톡은 야간 20시 이후 포함 24시간 언제든 발송 가능하므로 야간 시간이라도 절대 차단하지 마세요!',
      '※ 단, 파트너가 정상적인 목표·고민·자료·안내·상담·예약·기존 링크 연결·객관식 분류 등을 적었다면 반드시 feasible=true로 통과시키세요.',
      '※ exampleChips 3개는 반드시 사용자가 입력한 [세부 업종](' + sub + ')과 직전 답변 맥락에만 100% 맞춰 작성하고, 다른 업종 예시를 단 한 글자도 절대 섞지 마세요.',
      politicsLine,
      '',
      '[응답 JSON 규격]',
      'A) 불가능한 기능 감지 시 (다음 질문으로 절대 넘어가지 않음):',
      '{"feasible":false,"title":"한 줄 요약","reason":"고마워톡에서 지원하지 않는 정확한 사유(파트너님, 고마워톡에서는 [이 부분] 기능은 지원하지 않아요. 에 들어갈 명사구)","alternatives":[{"label":"대안1 제목","detail":"고마워톡 기능으로 구현하는 친절한 설명 1~2문장","draftText":"파트너가 아래 칸에 채워 바로 쓸 수 있는 1인칭 수정 문장"},{"label":"대안2 제목","detail":"대안2 설명 1~2문장","draftText":"대안2 1인칭 수정 문장"}]}',
      '',
      'B) 구현 가능 시 (feasible=true):',
      isLastQ
        ? '{"feasible":true,"completedInterview":true,"ackText":"5가지 답변을 바탕으로 브랜드 스타일 단계로 넘어가는 따뜻한 한 문장"}'
        : ('{"feasible":true,"completedInterview":false,"questionText":"직전 답변을 짧게 공감하며 자연스럽게 이어가는 Q' + nextQNum + '(' + nextMeta.label + ') 맞춤 질문 (2문장 이내, 핵심만 **굵게**, 내부 전문용어 및 ' + TOSS_BANNED_LIT + ' 절대 금지)","exampleChips":["[' + sub + '] 전용 현실적 1인칭 예시1 (40~80자)","[' + sub + '] 전용 예시2","[' + sub + '] 전용 예시3"]}')
    ].filter(Boolean).join('\n');

    var user = '[분야] ' + (sec ? sec.title : '') +
      '\n[세부 업종 — 타 업종 혼입 절대 금지] ' + sub +
      '\n[선택 운영 흐름] ' + (flow ? (flow.title + ' — ' + flow.summary) : '') +
      '\n[지금까지 받은 답변]\n' + CONSULT.formatConsultAnswers(nextAnswers) +
      '\n\n[방금 검토할 Q' + qNum + ' 답변]\n' + userText +
      '\n\nJSON만 출력하세요.';

    return TOSS.callAI({
      mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token,
      system: sys, user: user, responseMimeType: 'application/json',
      temperature: 0.35, maxOutputTokens: 3072
    }).then(function (raw) {
      var obj = extractJson(raw);
      if (!obj || typeof obj !== 'object') {
        return { feasible: true, completedInterview: isLastQ, ackText: '', nextPack: localNext };
      }
      if (obj.feasible === false && obj.reason) {
        var alts = Array.isArray(obj.alternatives) ? obj.alternatives.slice(0, 2).map(function (a) {
          return {
            label: cleanFn(a.label || '고마워톡 맞춤 대안'),
            detail: cleanFn(a.detail || ''),
            draftText: cleanFn(a.draftText || a.detail || '')
          };
        }) : [];
        return {
          feasible: false,
          guardrail: {
            ruleId: 'ai_guardrail',
            title: cleanFn(obj.title || '고마워톡 기능 지원 여부 확인'),
            reason: cleanFn(obj.reason),
            alternatives: alts
          }
        };
      }
      if (isLastQ) {
        return {
          feasible: true,
          completedInterview: true,
          ackText: cleanFn(obj.ackText || '모든 핵심 내용을 잘 들었어요! 이제 브랜드 스타일을 담아볼까요?'),
          nextPack: null
        };
      }
      var chips = (Array.isArray(obj.exampleChips) && obj.exampleChips.length >= 3)
        ? obj.exampleChips.slice(0, 3).map(function (c) {
            var s = cleanFn(c);
            return nextQNum === 3 ? sanitizeQ3ExampleChip(s) : s;
          })
        : localNext.exampleChips;
      if (nextQNum === 2 && !(chips.length >= 3 && chips.every(function (c) { return /—\s*'[^']+'/.test(c); }))) {
        chips = localNext.exampleChips;
      }
      return {
        feasible: true,
        completedInterview: false,
        nextPack: {
          qNum: nextQNum,
          courseLabel: localNext.courseLabel,
          label: localNext.label,
          tabRef: localNext.tabRef,
          nextCta: localNext.nextCta,
          analogyBadge: localNext.analogyBadge,
          guideLine: localNext.guideLine,
          usageHint: localNext.usageHint,
          questionText: localNext.questionText,
          exampleChips: chips
        }
      };
    }).catch(function () {
      return { feasible: true, completedInterview: isLastQ, ackText: '', nextPack: localNext };
    });
  };

  var VIP_CUSTOM_QUOTE_ANSWER = '기본 캠페인 자동화는 현재 플랜만으로 충분히 경제적으로 운영하실 수 있습니다. 만약 우리 매장 맞춤 견적 계산기, 스탬프·적립 프로그램, 외부 결제·DB 연동 같은 맞춤 프로그램이 필요하시다면 검증된 전문가가 거품 없이 합리적으로 제작해 카톡에 바로 연결해 드립니다. 먼저 전문가가 1:1 전화 상담으로 꼭 필요한 기능만 파악해 알맞은 견적을 안내해 드려요.';

  function isVipCustomQuoteQuestion(q) {
    return /견적\s*프로그램|견적\s*계산기|스탬프|적립\s*프로그램|결제.*연동|API\s*연동|외부\s*DB|외부\s*연동|자사몰|CRM|풀파워|모든\s*카톡.*다르게|답변별로\s*모든|전\s*구간.*분기|정밀\s*다중\s*분기|맞춤\s*구축|맞춤구축|맞춤\s*제작|별도\s*견적/i.test(String(q || ''));
  }

  // ── 4) 별도 분리된 [💬 고마워톡 기능 가능 여부 물어보기] Q&A 엔진
  CONSULT.VIP_CUSTOM_QUOTE_ANSWER = VIP_CUSTOM_QUOTE_ANSWER;
  CONSULT.isVipCustomQuoteQuestion = isVipCustomQuoteQuestion;

  CONSULT.askFeatureQA = function (questionText, ctx) {
    ctx = ctx || {};
    var q = String(questionText || '').trim();
    if (!q) return Promise.resolve('궁금한 고마워톡 기능이나 요금·규정을 편하게 적어 주세요!');

    if (isVipCustomQuoteQuestion(q)) {
      return Promise.resolve(VIP_CUSTOM_QUOTE_ANSWER);
    }

    var localGuard = CONSULT.checkFeasibilityLocal(q);
    var ragSnippet = searchKnowledge(q, global.GOMAWARTALK_MANUAL || global.GomawartalkManual || []);

    function localAnswer() {
      if (!localGuard.feasible) {
        var altLines = (localGuard.alternatives || []).map(function (a, i) {
          return (i + 1) + ') **' + a.label + '**: ' + a.detail;
        }).join('\n');
        return CONSULT.cleanPartnerText(
          '파트너님, 고마워톡에서는 **' + cleanUnsupportedReasonText(localGuard.reason) + '** 기능은 지원하지 않아요.\n\n대신 이런 방법으로 구현하시면 효과가 아주 좋아요:\n' + altLines
        );
      }
      if (ragSnippet) {
        return CONSULT.cleanPartnerText(ragSnippet.slice(0, 520));
      }
      return '고마워톡은 **카카오 1초 신청 ➔ 즉시 알림톡(1회) ➔ 채널 친구 대상 후속 광고 메시지(이미지형/캐러셀 3회) 및 날짜 예약 발송**을 지원해요. 요금제(Starter 연 24만 / Pro 연 40만), 맞춤 구축, 신청폼 분류, 모바일 웹진 연동 등 궁금한 기능을 물어보시면 바로 안내해 드릴게요!';
    }

    if (!CONSULT.hasAiAvailable(ctx)) {
      return Promise.resolve(localAnswer());
    }

    var sys = [
      '당신은 고마워톡 공식 매뉴얼 기반 친절한 기능 상담원입니다.',
      '아래 [고마워톡 공식 매뉴얼]과 [지원 불가 및 대안 규칙]에만 근거하여 사실대로 정확히 답변하세요.',
      '불가능한 기능이면 먼저 "파트너님, 고마워톡에서는 ~ 기능은 지원하지 않아요."라고 명확히 말한 뒤, 고마워톡에서 가능한 스마트 대안 2가지를 쉽게 알려주세요.',
      '우리 매장 맞춤 견적 계산기, 스탬프·적립 프로그램, 외부 결제·DB 연동, 정밀 다중 분기 등 맞춤 프로그램 문의 시에는 가격 숫자를 언급하지 말고, 기본 플랜으로 충분히 경제적으로 운영 가능하며 필요 시 검증된 전문가가 1:1 전화 상담으로 꼭 필요한 기능만 파악해 거품 없이 합리적으로 제작·연동해 드린다고 친절히 안내하세요.',
      '내부 전문용어(뜰채, 시트 정수 더하기, ' + TOSS_BANNED_LIT + ')는 쉬운 일상 언어로 바꿔서 4~6문장 이내로 깔끔하게 답하세요.',
      '',
      '[지원 불가 및 대안 규칙]\n' + CONSULT.buildGuardrailManualSummary(),
      ragSnippet ? ('\n[관련 공식 매뉴얼 발췌]\n' + ragSnippet) : ''
    ].join('\n');

    return TOSS.callAI({
      mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token,
      system: sys, user: '파트너 질문: ' + q, responseMimeType: '',
      temperature: 0.25, maxOutputTokens: 700
    }).then(function (raw) {
      var s = String(raw || '').trim();
      // 혹시 JSON으로 오면 텍스트 추출
      if (s.charAt(0) === '{') {
        var j = extractJson(s);
        s = (j && (j.answer || j.reply || j.text)) || s;
      }
      return CONSULT.cleanPartnerText(s || localAnswer());
    }).catch(function () {
      return localAnswer();
    });
  };

  // ★ V4.6 시리즈 메시지 정규화 유틸 (최대 3+3개 · 누적 일수 자동 합산 · 2026+ 미래 날짜 강제 · [object Object] 0건)
  function pad2Num(n) {
    return String(Math.max(0, Number(n) || 0)).padStart(2, '0');
  }

  function normalizeFollowUpSeries(rawList, fallbackHint) {
    if (!Array.isArray(rawList) || !rawList.length) return [];
    var cum = 0;
    return rawList.slice(0, 3).map(function (item, idx) {
      var it = item && typeof item === 'object' ? item : {};
      var off = Math.max(1, Math.min(365, parseInt(it.offsetDays !== undefined ? it.offsetDays : (it.days || (idx === 0 ? 1 : (idx === 1 ? 3 : 7))), 10) || 1));
      cum += off;
      var hr = parseInt(it.hour !== undefined ? it.hour : 9, 10);
      if (!isFinite(hr) || hr < 8 || hr > 21) hr = 9;
      var mn = parseInt(it.minute !== undefined ? it.minute : 0, 10);
      if (!isFinite(mn) || mn < 0 || mn > 59) mn = 0;
      var msg = toCleanDisplayText(it.message || it.body || it.text || it.message_hint || fallbackHint || '', '');
      var title = toCleanDisplayText(it.title || it.label || '', '') || (idx === 0 ? '1차 후속 안내' : (idx === 1 ? '2차 맞춤 혜택·가이드' : '3차 마감·방문 리마인드'));
      var time24 = pad2Num(hr) + ':' + pad2Num(mn);
      return {
        stepOrder: idx + 2,
        offsetDays: off,
        cumulativeDays: cum,
        hour: hr,
        minute: mn,
        time24: time24,
        timeKo: CONSULT.formatTime24ToKo(time24),
        target: toCleanDisplayText(it.target, '모두') || '모두',
        title: title,
        message: msg
      };
    });
  }

  function normalizeScheduledSeries(rawList, fallbackHint) {
    if (!Array.isArray(rawList) || !rawList.length) return [];
    return rawList.slice(0, 3).map(function (item, idx) {
      var it = item && typeof item === 'object' ? item : {};
      var dateStr = ensureFutureDateYmd(it.date || it.send_date || '', (idx + 1) * 7);
      var rawTime = String(it.time || it.time24 || it.send_time || '10:00').trim();
      var tmMatch = rawTime.match(/(\d{1,2}):(\d{2})/);
      var time24 = tmMatch ? (pad2Num(Math.min(23, parseInt(tmMatch[1], 10))) + ':' + pad2Num(Math.min(59, parseInt(tmMatch[2], 10)))) : '10:00';
      var timeKo = CONSULT.formatTime24ToKo(time24);
      var msg = toCleanDisplayText(it.message || it.body || it.text || it.message_hint || fallbackHint || '', '');
      var title = toCleanDisplayText(it.title || it.label || '', '') || (idx === 0 ? '마감·혜택 안내' : (idx === 1 ? '사전·일정 안내' : '시즌·월말 안내'));
      return {
        stepOrder: idx + 1,
        date: dateStr,
        time: time24,
        time24: time24,
        timeKo: timeKo,
        datetimeLabel: dateStr + ' ' + time24,
        target: toCleanDisplayText(it.target, '모두') || '모두',
        title: title,
        message: msg
      };
    });
  }

  function mapOffsetDaysToTimingCode(offsetDays) {
    var d = Math.max(1, parseInt(offsetDays, 10) || 1);
    if (d <= 1) return 'AFTER_1_DAY';
    if (d <= 3) return 'AFTER_3_DAYS';
    if (d <= 7) return 'AFTER_7_DAYS';
    if (d <= 14) return 'AFTER_14_DAYS';
    return 'AFTER_30_DAYS';
  }

  // ── 5) Step 5: 최종 요약 카드 생성 (고마워톡 5대 탭 1:1 요약 + V4.6 시리즈 3+3 반영)
  CONSULT.localSummary = function (ctx) {
    ctx = ctx || {};
    var sec = CONSULT.getSector(ctx.sectorId);
    var flow = CONSULT.getFlow(ctx.sectorId, ctx.flowId, ctx.customFlows, ctx.subIndustry, ctx.customScenarioData);
    var customGoal = toCleanDisplayText(ctx.customScenarioInput || (ctx.customScenarioData && ctx.customScenarioData.goalText), '');
    var A = ctx.answers || {};
    var intCfg = ctx.intervalConfig || null;
    var dateRes = ctx.dateReservation || null;
    var followSeries = ctx.followUpEnabled === false ? [] : normalizeFollowUpSeries(ctx.followUpSeries);
    var schedSeries = ctx.scheduledEnabled === false ? [] : normalizeScheduledSeries(ctx.scheduledSeries);
    var a1Txt = toCleanDisplayText(A[1], '');
    var a2Txt = toCleanDisplayText(A[2], '');
    var a3Txt = toCleanDisplayText(A[3], '');
    var a4Txt = toCleanDisplayText(A[4], '');
    var a5Txt = toCleanDisplayText(A[5], '');
    var q2Txt = a2Txt || '추가 질문 없이 이름·연락처만 간단히 받기';
    var q4Fallback = '';
    if (ctx.followUpEnabled === false || (intCfg && (intCfg.enabled === false || intCfg.preset === 'SKIP'))) {
      q4Fallback = '며칠 뒤 자동 카톡은 안 보냄 (건너뛰기)';
    } else if (followSeries.length > 0) {
      q4Fallback = followSeries.map(function (fs) {
        return '신청 ' + fs.cumulativeDays + '일 후(' + fs.time24 + ') ' + tFirst(fs.message || fs.title, 28);
      }).join(' · ');
    } else {
      q4Fallback = toCleanDisplayText(intCfg, '1일 · 3일 뒤 자동 후속 안부 카톡');
    }
    var q4Txt = (followSeries.length > 0) ? q4Fallback : (a4Txt || q4Fallback);
    var dateSlots = (dateRes && Array.isArray(dateRes.slots)) ? dateRes.slots.filter(function (sl) { return sl && sl.date; }).slice(0, 3) : [];
    var q5Fallback = '날짜 지정 카톡은 안 보냄 (건너뛰기)';
    if (ctx.scheduledEnabled !== false && schedSeries.length > 0) {
      q5Fallback = schedSeries.map(function (ss) {
        return ss.datetimeLabel + ' ' + tFirst(ss.message || ss.title, 26);
      }).join(' · ');
    } else if (dateRes && dateRes.mode !== 'SKIP') {
      if (dateSlots.length > 0) {
        q5Fallback = dateSlots.map(function (sl, idx) {
          var tKo = sl.timeKo || CONSULT.formatTime24ToKo(sl.time24 || '09:00');
          var slMsg = toCleanDisplayText(sl.message || sl.message_hint || sl.text || sl.body, '');
          return (idx + 1) + '차: ' + sl.date + ' ' + tKo + (slMsg ? (' — ' + slMsg) : '');
        }).join(' / ');
      } else if (dateRes.date) {
        var singleMsg = toCleanDisplayText(dateRes.message || dateRes.message_hint || dateRes.text || dateRes.body, '');
        q5Fallback = dateRes.date + ' ' + (dateRes.timeKo || dateRes.time24 || '') + (singleMsg ? (' — ' + singleMsg) : '');
      }
    }
    var q5Txt = (schedSeries.length > 0) ? q5Fallback : (a5Txt || q5Fallback);
    var flowTxt = [q4Txt, q5Txt].filter(Boolean).join(' / ');
    var subClean = toCleanDisplayText(ctx.subIndustry, '');
    return {
      sectorLine: (sec ? (sec.icon + ' ' + sec.title) : '') + (subClean ? (' · ' + subClean) : ''),
      flowTitle: flow ? toCleanDisplayText(flow.title, '맞춤 카카오 운영 흐름') : (customGoal ? (tFirst(customGoal, 22) + ' 맞춤 자동화 흐름') : '맞춤 카카오 운영 흐름'),
      goalTopic: tFirst(a1Txt || customGoal || subClean || '맞춤 신청페이지', 75),
      formQ: tFirst(q2Txt, 80),
      targetPain: tFirst(q2Txt, 80),
      firstGift: tFirst(a3Txt || '신청 즉시 발송되는 환영·접수확인 첫 알림톡', 75),
      intervalAuto: tFirst(q4Txt, 110),
      trustProof: tFirst(q4Txt, 110),
      dateReserve: tFirst(q5Txt, 110),
      formAndFlow: tFirst(flowTxt, 110),
      followUpCount: followSeries.length,
      scheduledCount: schedSeries.length,
      useWebzine: flow ? !!flow.useWebzine : /연재|칼럼|챌린지|웹진|주보/.test(flowTxt)
    };
  };

  CONSULT.summarize = function (ctx, revisionText) {
    var local = CONSULT.localSummary(ctx);
    if (!CONSULT.hasAiAvailable(ctx)) {
      if (revisionText) {
        local.goalTopic = tFirst(local.goalTopic + ' · ' + toCleanDisplayText(revisionText, ''), 85);
      }
      return Promise.resolve(local);
    }

    var sys = [
      '당신은 고마워톡 마케팅 컨설턴트입니다. 파트너님의 분야·선택 흐름·5단계 답변(① 신청페이지 ② 신청질문 ③ 첫 알림톡 ④ 며칠뒤 자동 ⑤ 날짜지정)을 모바일 최종 확인 카드용으로 깔끔히 요약하세요.',
      '내부 전문용어(뜰채, 시트 정수 더하기, ' + TOSS_BANNED_LIT + ')는 절대 쓰지 말고 쉬운 일상 언어로 각 항목을 50~80자 이내로 정리하세요.',
      '출력 JSON만: {"goalTopic":"① 신청페이지 요약","formQ":"② 신청질문 요약","firstGift":"③ 첫 알림톡 요약","intervalAuto":"④ 며칠뒤 자동 요약","dateReserve":"⑤ 날짜지정 요약","useWebzine":true}'
    ].join('\n');

    var user = '[분야/세부업종] ' + local.sectorLine +
      '\n[선택 운영 흐름] ' + local.flowTitle +
      '\n[5단계 답변]\n' + CONSULT.formatConsultAnswers(ctx.answers) +
      (ctx.notes && ctx.notes.length ? ('\n[수정 메모]\n' + ctx.notes.map(function (n) { return toCleanDisplayText(n, ''); }).filter(Boolean).join('\n')) : '') +
      (revisionText ? ('\n[방금 요청한 수정 사항 — 반드시 반영]\n' + toCleanDisplayText(revisionText, '')) : '') +
      '\n\nJSON만 출력하세요.';

    return TOSS.callAI({
      mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token,
      system: sys, user: user, temperature: 0.3, maxOutputTokens: 1024
    }).then(function (raw) {
      var o = extractJson(raw);
      if (!o || !toCleanDisplayText(o.goalTopic, '')) return local;
      var formQVal = CONSULT.cleanPartnerText(toCleanDisplayText(o.formQ || o.targetPain, local.formQ));
      var intVal = CONSULT.cleanPartnerText(toCleanDisplayText(o.intervalAuto || o.trustProof, local.intervalAuto));
      var dateVal = CONSULT.cleanPartnerText(toCleanDisplayText(o.dateReserve || o.formAndFlow, local.dateReserve));
      return {
        sectorLine: local.sectorLine,
        flowTitle: local.flowTitle,
        goalTopic: CONSULT.cleanPartnerText(toCleanDisplayText(o.goalTopic, local.goalTopic)),
        formQ: formQVal,
        targetPain: formQVal,
        firstGift: CONSULT.cleanPartnerText(toCleanDisplayText(o.firstGift, local.firstGift)),
        intervalAuto: intVal,
        trustProof: intVal,
        dateReserve: dateVal,
        formAndFlow: dateVal,
        useWebzine: typeof o.useWebzine === 'boolean' ? o.useWebzine : local.useWebzine
      };
    }).catch(function () {
      return local;
    });
  };

  // ── 6) 100% 제로베이스 CampaignMaster.json V2.0 생성 + 5대 탭 스케줄(간격·날짜지정) & 브랜드 에셋 연동
  CONSULT.assembleCampaign = function (aiJson, ctx) {
    ctx = ctx || {};
    var rawA = ctx.answers || {};
    var A = {
      1: toCleanDisplayText(rawA[1], ''),
      2: toCleanDisplayText(rawA[2], ''),
      3: toCleanDisplayText(rawA[3], ''),
      4: toCleanDisplayText(rawA[4], ''),
      5: toCleanDisplayText(rawA[5], '')
    };
    var partner = ctx.partner || {};
    var sec = CONSULT.getSector(ctx.sectorId);
    var customGoal = toCleanDisplayText(ctx.customScenarioInput || (ctx.customScenarioData && ctx.customScenarioData.goalText), '');
    var flow = CONSULT.getFlow(ctx.sectorId, ctx.flowId, ctx.customFlows, ctx.subIndustry, ctx.customScenarioData);
    var brand = ctx.brandAssets || {};
    var photos = Array.isArray(brand.photos) ? brand.photos.filter(Boolean).slice(0, 3) : [];
    var photoMode = (brand.photoMode === 'ai_auto' || !photos.length) ? 'ai_auto' : 'uploaded';

    // Q4(간격발송) / Q5(날짜지정) 구조화 데이터 정규화 (미전달 시 답변 텍스트에서 스마트 추론)
    var rawInt = ctx.intervalConfig || null;
    var rawDate = ctx.dateReservation || null;
    var q2Skipped = !!(ctx.skipFormQuestion || /추가\s*질문\s*없이|이름[·,\s]*연락처만/.test(String(A[2] || '')));

    var q4SkipText = /안\s*보냄|건너뛰기|없어요|미사용/.test(String(A[4] || ''));
    var intervalConfig = rawInt ? Object.assign({}, rawInt) : null;
    if (!intervalConfig) {
      var parsed4 = CONSULT.autoTossScheduleHints(String(A[4] || ''));
      if (q4SkipText) {
        intervalConfig = { enabled: false, preset: 'SKIP', label: '건너뛰기 (안 보냄)', days: [], message_hint: '' };
      } else if (parsed4.interval) {
        intervalConfig = {
          enabled: true,
          preset: parsed4.interval.preset,
          label: parsed4.interval.label,
          days: parsed4.interval.days,
          message_hint: String(A[4] || parsed4.interval.message_hint || '')
        };
      } else {
        intervalConfig = {
          enabled: true,
          preset: 'D1_D3',
          label: '1일 · 3일 뒤 연속 챙기기',
          days: [1, 3],
          message_hint: String(A[4] || '')
        };
      }
    }

    var q5SkipText = /없어요|건너뛰기|안\s*보냄|미사용/.test(String(A[5] || ''));
    var dateReservation = rawDate ? Object.assign({}, rawDate) : null;
    if (!dateReservation) {
      var parsed5 = CONSULT.autoTossScheduleHints(String(A[5] || ''));
      if (q5SkipText) {
        dateReservation = { mode: 'SKIP', date: '', time24: '', timeKo: '', message_hint: '', slots: [] };
      } else if (parsed5.dateReservation) {
        dateReservation = Object.assign({}, parsed5.dateReservation);
      } else {
        dateReservation = { mode: 'SKIP', date: '', time24: '', timeKo: '', message_hint: '', slots: [] };
      }
    }
    var normalizedSlots = [];
    if (dateReservation.mode !== 'SKIP') {
      if (Array.isArray(dateReservation.slots) && dateReservation.slots.length > 0) {
        normalizedSlots = dateReservation.slots.filter(function (sl) { return sl && sl.date; }).slice(0, 3).map(function (sl) {
          var t24 = sl.time24 || '09:00';
          var tKo = sl.timeKo || CONSULT.formatTime24ToKo(t24);
          var msg = String(sl.message || sl.message_hint || dateReservation.message_hint || '').trim();
          return {
            date: String(sl.date),
            time24: t24,
            timeKo: tKo,
            message: msg,
            message_hint: msg
          };
        });
      } else if (dateReservation.date) {
        var singleT24 = dateReservation.time24 || '09:00';
        var singleTKo = dateReservation.timeKo || CONSULT.formatTime24ToKo(singleT24);
        var singleMsg = String(dateReservation.message_hint || '').trim();
        normalizedSlots = [{
          date: String(dateReservation.date),
          time24: singleT24,
          timeKo: singleTKo,
          message: singleMsg,
          message_hint: singleMsg
        }];
      }
    }
    if (normalizedSlots.length > 0) {
      dateReservation.mode = 'ONCE';
      dateReservation.date = normalizedSlots[0].date;
      dateReservation.time24 = normalizedSlots[0].time24;
      dateReservation.timeKo = normalizedSlots[0].timeKo;
      dateReservation.message_hint = normalizedSlots[0].message_hint || dateReservation.message_hint || '';
      dateReservation.slots = normalizedSlots;
    } else {
      dateReservation.mode = 'SKIP';
      dateReservation.date = '';
      dateReservation.time24 = '';
      dateReservation.timeKo = '';
      dateReservation.slots = [];
    }

    // 기존 TOSS.assembleCampaign의 탄탄한 구조 조립기를 재활용하되 5대 탭 답변 + Phase A Turn 1 본질(refinedCategory, targetPainPoint, coreOffer, keyPillars) 최우선 매핑
    var csdEss = (ctx.customScenarioData && typeof ctx.customScenarioData === 'object') ? ctx.customScenarioData : {};
    var pConcept = (ctx.phaseAConcept && typeof ctx.phaseAConcept === 'object') ? ctx.phaseAConcept : {};
    var essRefinedCat = toCleanDisplayText(ctx.refinedCategory || pConcept.refinedCategory || csdEss.refinedCategory || ctx.subIndustry, '');
    var essPainPoint = toCleanDisplayText(ctx.targetPainPoint || pConcept.targetPainPoint || csdEss.targetPainPoint, '');
    var essCoreOffer = toCleanDisplayText(ctx.coreOffer || pConcept.coreOffer || csdEss.coreOffer || customGoal, '');
    var rawEssPillars = (Array.isArray(ctx.keyPillars) && ctx.keyPillars.length)
      ? ctx.keyPillars
      : ((Array.isArray(pConcept.keyPillars) && pConcept.keyPillars.length)
        ? pConcept.keyPillars
        : (Array.isArray(csdEss.keyPillars) ? csdEss.keyPillars : []));
    var essKeyPillars = rawEssPillars.map(function (p) { return toCleanDisplayText(p, ''); }).filter(Boolean).slice(0, 6);

    var mappedAnswers = {
      1: A[1] || essCoreOffer || customGoal || essRefinedCat || (sec ? sec.title : '맞춤 캠페인'),
      2: essPainPoint || A[1] || customGoal || (essRefinedCat ? essRefinedCat + ' 핵심 고객' : '핵심 타겟 고객'),
      3: '신뢰감 있고 친근한 존댓말',
      4: essPainPoint || A[1] || customGoal || '현실적인 핵심 고민',
      5: A[3] || essCoreOffer || '신청 즉시 발송되는 환영·접수확인 카톡',
      6: (essKeyPillars.length ? essKeyPillars.join(' · ') : '') || essRefinedCat || customGoal || '검증된 전문성 및 신뢰 안내',
      7: q2Skipped ? '' : (A[2] || '현재 어떤 항목이 가장 궁금하신가요?'),
      8: [flow ? flow.title : '', essCoreOffer || customGoal, essKeyPillars.join('·'), A[4], A[5]].filter(Boolean).join(' — ')
    };

    var resolvedBrandName = String(ctx.brandName || brand.brandName || partner.businessName || partner.channel_name || '').trim();
    if (/(?:\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8|\uD30C\uD2B8\uB108\uB2D8)\s*$/.test(resolvedBrandName)) resolvedBrandName = '';
    var presetCadenceHint = intervalConfig.preset === 'MONTHLY_30D'
      ? 'AFTER_1_MONTH 매월 정기 발송'
      : (intervalConfig.preset === 'WEEKLY_7D' ? 'AFTER_7_DAYS 매주 정기 발송' : '');
    var cadenceSeed = [
      presetCadenceHint,
      ctx.subIndustry,
      flow ? flow.title : '',
      flow ? flow.summary : '',
      A[1], A[2], A[3], A[4], A[5]
    ].filter(Boolean).join(' ');
    var consultPromoOffer = extractPromoOfferFromAnswers(A);
    var master = TOSS.assembleCampaign(aiJson, mappedAnswers, partner, {
      brandName: resolvedBrandName || ctx.subIndustry || '',
      cadenceSeed: cadenceSeed,
      promoOffer: consultPromoOffer
    });

    // 입력된 상호명·브랜드명 최우선 바인딩 (meta.brand_name, partner_info.channel_name, tab1_basic_settings.channel_name)
    var finalBrand = resolvedBrandName || ctx.subIndustry || master.partner_info.channel_name || '맞춤 브랜드';
    master.meta.brand_name = finalBrand;
    master.meta.org_name = finalBrand;
    master.meta.partner_name = finalBrand;
    master.partner_info.channel_name = finalBrand;
    if (master.tab1_basic_settings) {
      master.tab1_basic_settings.channel_name = finalBrand;
    }

    // V4.6 구조화된 시리즈 메시지 배열(followUpSeries 최대 3개, scheduledSeries 최대 3개) 정식 정규화 및 최우선 반영
    var normalizedFollowUpSeries = (ctx.followUpEnabled === false)
      ? []
      : normalizeFollowUpSeries(ctx.followUpSeries, A[4]);
    var normalizedScheduledSeries = (ctx.scheduledEnabled === false)
      ? []
      : normalizeScheduledSeries(ctx.scheduledSeries, A[5]);
    if (normalizedScheduledSeries.length > 0) {
      dateReservation = {
        mode: 'ONCE',
        date: normalizedScheduledSeries[0].date,
        time24: normalizedScheduledSeries[0].time24,
        timeKo: normalizedScheduledSeries[0].timeKo,
        message_hint: normalizedScheduledSeries[0].message,
        slots: normalizedScheduledSeries.map(function (ss) {
          return {
            date: ss.date,
            time24: ss.time24,
            timeKo: ss.timeKo,
            title: ss.title,
            target: ss.target,
            message: ss.message,
            message_hint: ss.message
          };
        })
      };
    } else if (ctx.scheduledEnabled === false) {
      dateReservation = { mode: 'SKIP', date: '', time24: '', timeKo: '', message_hint: '', slots: [] };
    }
    if (normalizedFollowUpSeries.length > 0) {
      intervalConfig = {
        enabled: true,
        preset: 'CUSTOM_SERIES',
        label: normalizedFollowUpSeries.map(function (f) { return '신청 ' + f.cumulativeDays + '일 후'; }).join(' · '),
        days: normalizedFollowUpSeries.map(function (f) { return f.cumulativeDays; }),
        message_hint: normalizedFollowUpSeries.map(function (f) { return f.message || f.title; }).join(' / ')
      };
    } else if (ctx.followUpEnabled === false) {
      intervalConfig = { enabled: false, preset: 'SKIP', label: '건너뛰기 (안 보냄)', days: [], message_hint: '' };
    }

    // V2.7 + V4.6: Q2(신청질문 건너뛰기) & Q4(간격발송 시리즈) & Q5(날짜지정 시리즈) 구조화 데이터 저장
    master.followUpSeries = normalizedFollowUpSeries;
    master.scheduledSeries = normalizedScheduledSeries;
    master.meta.schedule_config = {
      skip_form_question: q2Skipped,
      interval_config: {
        enabled: intervalConfig.enabled !== false && intervalConfig.preset !== 'SKIP',
        preset: intervalConfig.preset || 'D1_D3',
        label: intervalConfig.label || '',
        days: Array.isArray(intervalConfig.days) ? intervalConfig.days.slice() : [],
        message_hint: String(intervalConfig.message_hint || '')
      },
      date_reservation: {
        mode: dateReservation.mode || 'SKIP',
        date: String(dateReservation.date || ''),
        time24: String(dateReservation.time24 || ''),
        timeKo: String(dateReservation.timeKo || ''),
        message_hint: String(dateReservation.message_hint || ''),
        slots: Array.isArray(dateReservation.slots) ? dateReservation.slots.slice(0, 3) : []
      },
      followUpSeries: normalizedFollowUpSeries,
      scheduledSeries: normalizedScheduledSeries
    };

    if (master.tab3_application_form) {
      master.tab3_application_form.skip_custom_question = q2Skipped;
    }

    if (master.tab4_interval_messages) {
      master.tab4_interval_messages.enabled = master.meta.schedule_config.interval_config.enabled;
      master.tab4_interval_messages.interval_config = master.meta.schedule_config.interval_config;
      if (intervalConfig.preset === 'MONTHLY_30D') {
        master.tab4_interval_messages.cadence_type = 'MONTHLY';
        master.tab4_interval_messages.cadence_label = '한 달(30일)마다 정기 발송';
      } else if (intervalConfig.preset === 'WEEKLY_7D') {
        master.tab4_interval_messages.cadence_type = 'WEEKLY';
        master.tab4_interval_messages.cadence_label = '일주일(7일)마다 정기 발송';
      }
      // V4.6: 파트너가 시리즈 빌더에서 직접 구성한 followUpSeries(최대 3개)를 tab4_interval_messages.sequence(1번째 즉시 + 2~4번째 후속)에 100% 직결!
      if (normalizedFollowUpSeries.length > 0 && Array.isArray(master.tab4_interval_messages.sequence) && master.tab4_interval_messages.sequence.length > 0) {
        var firstImmediateStep = master.tab4_interval_messages.sequence[0];
        var existingSeq = master.tab4_interval_messages.sequence;
        var baseUrlSeries = (master.meta && master.meta.webzine_base_url) || 'https://gomawartalk.com';
        var builtFollowSteps = normalizedFollowUpSeries.map(function (fs, idx) {
          var templateStep = existingSeq[idx + 1] || existingSeq[existingSeq.length - 1] || {};
          var templateBr = (templateStep.branches && templateStep.branches[0]) ? templateStep.branches[0] : {};
          var stepBody = CONSULT.cleanPartnerText(fs.message || (finalBrand + ' 후속 맞춤 안내 메시지입니다.'));
          var stepTitle = CONSULT.cleanPartnerText(fs.title || ('신청 ' + fs.cumulativeDays + '일 후 안내'));
          var br0 = Object.assign({}, templateBr, {
            priority: 1,
            condition_desc: fs.target || '모두 (전체 신청자)',
            image_copy: {
              badge: '신청 ' + fs.cumulativeDays + '일 후 · ' + fs.time24,
              headline: tFirst(stepTitle, 30),
              subtext: finalBrand + ' 맞춤 자동 안내'
            },
            body_text_400chars: stepBody,
            buttons: (Array.isArray(templateBr.buttons) && templateBr.buttons.length)
              ? templateBr.buttons
              : [{ name: '자세히 보기', link_type: 'WL', url: baseUrlSeries + '#sec-cta' }]
          });
          var stepBranches = [br0];
          if (templateStep.has_spotlight_branch && Array.isArray(templateStep.branches) && templateStep.branches.length >= 2) {
            stepBranches = [br0, Object.assign({}, templateStep.branches[1], { body_text_400chars: stepBody })];
          }
          return Object.assign({}, templateStep, {
            step: fs.stepOrder,
            timing: mapOffsetDaysToTimingCode(fs.offsetDays),
            offset_days: fs.offsetDays,
            cumulative_days: fs.cumulativeDays,
            send_hour: fs.hour,
            send_minute: fs.minute,
            send_time_24: fs.time24,
            send_time_label: fs.timeKo,
            step_short_label: '신청 ' + fs.cumulativeDays + '일 후',
            timewarp_badge: '신청 ' + fs.cumulativeDays + '일 후 · ' + fs.timeKo + ' 자동 발송',
            timewarp_sub: '바로 앞 메시지로부터 ' + fs.offsetDays + '일 뒤 ' + fs.time24 + '에 자동 발송됩니다',
            chat_date_offset_days: fs.cumulativeDays,
            title: stepTitle,
            target: fs.target || '모두',
            template_type: idx === 1 && templateStep.template_type === 'CAROUSEL' ? 'CAROUSEL' : 'FREE_FRIENDTALK',
            branches: stepBranches
          });
        });
        master.tab4_interval_messages.sequence = [firstImmediateStep].concat(builtFollowSteps);
      } else if (ctx.followUpEnabled === false && Array.isArray(master.tab4_interval_messages.sequence) && master.tab4_interval_messages.sequence.length > 0) {
        master.tab4_interval_messages.sequence = [master.tab4_interval_messages.sequence[0]];
      }
    }

    var dr = master.meta.schedule_config.date_reservation;
    if (dr.mode === 'ONCE' && Array.isArray(dr.slots) && dr.slots.length > 0) {
      var seqLastBranch = (master.tab4_interval_messages && master.tab4_interval_messages.sequence && master.tab4_interval_messages.sequence.length)
        ? master.tab4_interval_messages.sequence[master.tab4_interval_messages.sequence.length - 1].branches[0]
        : {};
      master.tab5_date_messages = dr.slots.slice(0, 3).map(function (sl, sIdx) {
        var slTime24 = sl.time24 || '10:00';
        var slTimeKo = sl.timeKo || CONSULT.formatTime24ToKo(slTime24);
        var slHint = toCleanDisplayText(sl.message || sl.message_hint, '') || (finalBrand + ' 지정 일정 안내');
        var slTitle = toCleanDisplayText(sl.title, '') || tFirst(slHint, 28);
        var slClass = CONSULT.classifyKakaoMessageType(5, slHint);
        var slTemplateType = (slClass && slClass.type === 'ALIMTALK_INFO') ? 'ALIMTALK' : 'FREE_FRIENDTALK';
        var slBody = slTemplateType === 'ALIMTALK'
          ? stripAlimtalkChannelAddSolicitation(slHint)
          : CONSULT.cleanPartnerText(slHint);
        var slBranch = Object.assign({}, seqLastBranch, {
          condition_desc: sl.target || '모두 (전체 신청자 동시 발송)',
          body_text_400chars: slBody,
          image_copy: {
            badge: sl.date + ' ' + slTimeKo + ' 정각 예약',
            headline: tFirst(slTitle, 30),
            subtext: finalBrand + ' 공식 안내'
          }
        });
        return {
          quick_single_mode: false,
          slot_index: sIdx + 1,
          stepOrder: sIdx + 1,
          mode: 'ONCE',
          send_date: ensureFutureDateYmd(sl.date, (sIdx + 1) * 7),
          send_time: slTime24,
          send_time_ko: slTimeKo,
          send_datetime: ensureFutureDateYmd(sl.date, (sIdx + 1) * 7) + ' ' + slTime24,
          target: sl.target || '모두',
          title: slTitle,
          message_hint: slHint,
          template_type: slTemplateType,
          message_category: slClass ? slClass.type : 'ALIMTALK_INFO',
          branches: [slBranch]
        };
      });
    } else if ((rawDate && rawDate.mode === 'SKIP') || ctx.scheduledEnabled === false) {
      master.tab5_date_messages = [];
    }

    // V3.0 알림톡 1 : 광고 3 황금 비율 보장 (단, V4.6 시리즈 빌더로 파트너가 직접 구성한 경우 파트너 구성 개수를 100% 존중!)
    var seqArr = (master.tab4_interval_messages && Array.isArray(master.tab4_interval_messages.sequence))
      ? master.tab4_interval_messages.sequence
      : [];
    var hasCustomSeriesBuilder = normalizedFollowUpSeries.length > 0 || ctx.followUpEnabled === false;
    var hasDateAds = Array.isArray(master.tab5_date_messages) && master.tab5_date_messages.length > 0;
    if (!hasCustomSeriesBuilder && master.meta.schedule_config.interval_config.enabled && !hasDateAds && seqArr.length === 3) {
      var cadFor4 = detectCampaignCadence(cadenceSeed);
      var cad4 = cadFor4.step4 || cadFor4.step3;
      var vid4 = detectVideoMedia(cadenceSeed);
      var prevAd = seqArr[1] && seqArr[1].branches && seqArr[1].branches[0] ? seqArr[1].branches[0] : {};
      var baseUrl4 = (master.meta && master.meta.webzine_base_url) || 'https://gomawartalk.com';
      seqArr.push({
        step: 4,
        timing: cad4.timing,
        step_short_label: cad4.shortLabel,
        timewarp_badge: cad4.badge || '',
        timewarp_sub: cad4.sub || '',
        chat_date_offset_days: cad4.chatDateOffsetDays,
        send_time_label: cad4.sendTimeLabel,
        media_preview: vid4.isVideo ? { type: 'YOUTUBE', badge: vid4.badge, duration: '05:10', title: tFirst(finalBrand + ' 후속 안내 영상', 34), url: vid4.defaultUrl } : null,
        template_type: 'FREE_FRIENDTALK',
        template_id: TOSS_TEMPLATE_ID,
        has_spotlight_branch: false,
        branch_pair: null,
        branches: [{
          priority: 1,
          condition_desc: '모두 (전체 신청자)',
          template_id: TOSS_TEMPLATE_ID,
          variables: prevAd.variables || { '콘텐츠 제목': finalBrand + ' 최종 안내', '콘텐츠 소개': '' },
          sheet_fallback_strings: prevAd.sheet_fallback_strings || {},
          image_ratio: '800x400',
          image_copy: {
            badge: cad4.shortLabel + ' · 채널 친구 전용',
            headline: tFirst(finalBrand + ' 최종 혜택 · 상담 안내', 30),
            subtext: '놓치기 전 바로 확인해 보세요'
          },
          media_preview: vid4.isVideo ? { type: 'YOUTUBE', badge: vid4.badge, duration: '05:10', title: tFirst(finalBrand + ' 후속 안내 영상', 34), url: vid4.defaultUrl } : null,
          body_text_400chars: '#{이름}님! ' + finalBrand + '에서 준비한 채널 친구 전용 마지막 안내를 보내드려요. 궁금하신 점이나 예약·상담이 필요하시면 아래 버튼으로 편하게 이어가세요.',
          buttons: vid4.isVideo
            ? [{ name: vid4.buttonLabel, link_type: 'WL', youtube_app: true, webzine_anchor: '#sec-cta', url: vid4.defaultUrl }]
            : [{ name: '최종 혜택 확인하기', link_type: 'WL', webzine_anchor: '#sec-cta', url: baseUrl4 + '#sec-cta' }],
          cards_800x600: prevAd.cards_800x600 || []
        }]
      });
    }
    var adCountTotal = seqArr.filter(function (s, i) { return i > 0 && s && s.template_type !== 'ALIMTALK'; }).length +
      (Array.isArray(master.tab5_date_messages) ? master.tab5_date_messages.length : 0);
    master.meta.message_ratio = {
      alimtalk: 1,
      ad: 3,
      total_ads: Math.max(3, adCountTotal),
      label: '알림톡 1 : 광고 3'
    };

    // Part 2: 모선(Mother-Hub) 외부 플랫폼 확장 소켓 3종 (기본 본체 NATIVE)
    master.source_platform = (ctx.sourcePlatform && String(ctx.sourcePlatform).trim()) || 'NATIVE';
    master.credit_balance = (ctx.creditBalance !== undefined) ? ctx.creditBalance : null;
    master.external_mapping = (ctx.externalMapping !== undefined) ? ctx.externalMapping : null;

    // Part 1: Q&A 대화 중 파트너가 [📌 이번 설계에 반영]으로 고정한 요청 기록
    master.pinned_consult_notes = Array.isArray(ctx.pinnedConsultNotes)
      ? ctx.pinnedConsultNotes.map(function (item) {
          return typeof item === 'string' ? item.trim() : (item && item.text ? String(item.text).trim() : '');
        }).filter(Boolean)
      : [];

    // 메타 & 파트너 정보 강화 (V2.3: 텍스트 5대 탭 JSON 전용 생성 — 인터뷰 단계 이미지 생성 보류)
    var skipImageGen = ctx.skipImageGen !== false;
    master.meta.source = 'partner_bot_consult5';
    master.meta.skip_image_gen = skipImageGen;
    master.meta.generation_mode = skipImageGen ? 'TEXT_ONLY_5TABS' : 'FULL_WITH_VISUALS';
    master.meta.auto_generate_visuals = !skipImageGen;
    if (ctx.summary && typeof ctx.summary.useWebzine === 'boolean') {
      master.meta.use_webzine = ctx.summary.useWebzine;
    } else if (flow && typeof flow.useWebzine === 'boolean') {
      master.meta.use_webzine = flow.useWebzine;
    }

    master.partner_info.kakao_user_id = partner.kakao_user_id || '';
    master.partner_info.tier = partner.tier || '가망고객';
    master.partner_info.current_plan = (partner.tier === 'Pro') ? 'PRO' : (partner.tier === 'Starter' ? 'STARTER' : 'LEAD');
    master.partner_info.sector_id = ctx.sectorId || '';
    master.partner_info.sector_label = sec ? sec.title : '';
    master.partner_info.sub_industry = ctx.subIndustry || '';
    master.partner_info.flow_id = flow ? flow.id : '';
    master.partner_info.flow_title = flow ? flow.title : '';
    master.partner_info.track_id = flow ? flow.trackId : '';
    master.partner_info.custom_scenario_input = customGoal || '';
    master.partner_info.industry_code = 'custom_ai';

    // Step 4 브랜드 컬러 / 로고 / 실사 사진 정확히 주입
    var defColor = CONSULT.getDefaultColorForSector(ctx.sectorId, ctx.subIndustry || A[1]);
    var primary = brand.primaryColor || (defColor && defColor.primary) || '#182232';
    var secondary = brand.secondaryColor || (defColor && defColor.secondary) || '#F6F7F9';

    master.brand_assets.primary_color = primary;
    master.brand_assets.secondary_color = secondary;
    master.brand_assets.color_theme_id = brand.colorThemeId || (defColor && defColor.id) || 'charcoal';
    master.brand_assets.color_theme_label = brand.colorThemeLabel || (defColor && defColor.label) || '';
    master.brand_assets.logo_base64 = brand.logoBase64 || null;
    master.brand_assets._original_partner_logo = brand.logoBase64 || null;
    if (!master.brand || typeof master.brand !== 'object') master.brand = {};
    master.brand._original_partner_logo = brand.logoBase64 || null;
    master.brand_assets.logo_mode = brand.logoBase64 ? 'image' : (brand.logoMode || 'text_auto');
    master.brand_assets.photo_mode = photoMode;
    master.brand_assets.partner_photos = photos.slice();
    master.tab2_landing_content.bg_color = secondary;

    // ★ V4.6.2 + V4.9.1 Phase A 본질(refinedCategory, targetAudience, targetPainPoint, coreOffer, keyPillars) & 4대 랜딩 설득 스타일(meta.landing_style)을 최종 JSON에 직결!
    var essTargetAudience = toCleanDisplayText(ctx.targetAudience || pConcept.targetAudience || csdEss.targetAudience || essPainPoint, '');
    var essConceptSummary = toCleanDisplayText(ctx.conceptSummary || pConcept.conceptSummary || csdEss.conceptSummary || essCoreOffer || A[1], '');
    var explicitStyleKey = normalizeLandingStyle(
      ctx.landingStyle || (ctx.brand && ctx.brand.landing_style) || (brand && brand.landingStyle) ||
      (ctx.tabs5Drafts && ctx.tabs5Drafts.tab1_landing && ctx.tabs5Drafts.tab1_landing.landing_style) ||
      pConcept.landingStyle || csdEss.landingStyle ||
      (ctx.brainBriefing && (ctx.brainBriefing.selectedLandingStyle || ctx.brainBriefing.recommendedLandingStyle)) || ''
    );
    var partnerSelectedStyle = !!(
      ctx.landingStyleSelectedByPartner ||
      (ctx.brand && ctx.brand.landing_style) ||
      (brand && brand.landingStyle) ||
      (ctx.tabs5Drafts && ctx.tabs5Drafts.tab1_landing && ctx.tabs5Drafts.tab1_landing.landing_style) ||
      ctx.landingStyle
    );
    var resolvedLandingStyle = explicitStyleKey || recommendLandingStyle({
      rawText: [A[1], essTargetAudience, essPainPoint, essCoreOffer, essKeyPillars.join(' ')].filter(Boolean).join(' '),
      refinedCategory: essRefinedCat || ctx.subIndustry || '',
      targetAudience: essTargetAudience,
      targetPainPoint: essPainPoint,
      coreOffer: essCoreOffer || A[1] || '',
      keyPillars: essKeyPillars,
      toneStyle: pConcept.toneStyle || csdEss.toneStyle || '',
      sectorId: ctx.sectorId || ''
    }).key;

    master.meta.landing_style = resolvedLandingStyle;
    master.meta.landing_style_source = partnerSelectedStyle ? 'partner' : (explicitStyleKey ? 'json' : 'inferred');
    master.brand = Object.assign({}, master.brand || {}, {
      landing_style: resolvedLandingStyle,
      landing_style_source: master.meta.landing_style_source
    });
    master.brand_assets.landing_style = resolvedLandingStyle;
    if (master.tab2_landing_content) {
      master.tab2_landing_content.landing_style = resolvedLandingStyle;
    }
    master.meta.campaign_essence = {
      refinedCategory: essRefinedCat || ctx.subIndustry || '',
      targetAudience: essTargetAudience || '',
      targetPainPoint: essPainPoint || '',
      coreOffer: essCoreOffer || A[1] || '',
      conceptSummary: essConceptSummary || essCoreOffer || A[1] || '',
      keyPillars: essKeyPillars.slice(),
      landingStyle: resolvedLandingStyle
    };
    var blocks = master.tab2_landing_content.blocks_1000px || [];
    if (!aiJson && (essPainPoint || essKeyPillars.length >= 2)) {
      var heroHeadline = tFirst(A[1] || essCoreOffer || finalBrand, 40);
      var heroSub = essPainPoint
        ? tFirst(essPainPoint + '을(를) 위한 맞춤 안내', 60)
        : tFirst(essCoreOffer || '카카오로 1초 신청하면 핵심 가이드를 바로 보내드려요', 60);
      if (blocks[0]) {
        blocks[0].tag = tFirst(essRefinedCat || finalBrand, 18);
        blocks[0].title = heroHeadline;
        blocks[0].subtitle = heroSub;
        if (essKeyPillars.length >= 2) {
          blocks[0].spec_1 = tFirst(essKeyPillars.slice(0, 3).join('·'), 26);
          blocks[0].spec_2 = '카카오톡 1초 신청 · 즉시 발송';
          blocks[0].spec_3 = tFirst(essKeyPillars.slice(3, 6).join('·') || essCoreOffer, 26);
        }
      }
      if (blocks[1] && essPainPoint) {
        var painBullets = [essPainPoint];
        if (essKeyPillars.length >= 2) {
          painBullets.push(tFirst(essKeyPillars.slice(0, 2).join('·') + ' 같은 일상 신호를 어떻게 봐야 할지 막막해요', 46));
          painBullets.push(tFirst(essKeyPillars.slice(-2).join('·') + '처럼 검증된 실천 방법이 궁금해요', 46));
        } else {
          painBullets.push('기다려야 할지 지금 시작해야 할지 판단 기준이 필요해요');
          painBullets.push('내 상황에 딱 맞는 현실적인 가이드부터 확인하고 싶어요');
        }
        blocks[1].items = painBullets.slice(0, 3);
        blocks[1].bottom_quote = tFirst((essCoreOffer || heroHeadline) + ', 지금 차근차근 확인해 보세요.', 50);
      }
      if (blocks[2] && essKeyPillars.length >= 2) {
        var solPts = [];
        if (essKeyPillars.length >= 4) {
          solPts.push('1편. ' + tFirst(essKeyPillars.slice(0, Math.min(3, essKeyPillars.length - 2)).join('·') + ' 핵심 관찰 포인트', 36));
          solPts.push('2편. ' + tFirst(essKeyPillars[Math.min(3, essKeyPillars.length - 2)], 36));
          solPts.push('3편. ' + tFirst(essKeyPillars.slice(Math.min(4, essKeyPillars.length - 1)).join(' · '), 36));
        } else {
          essKeyPillars.slice(0, 3).forEach(function (kp, kIdx) {
            solPts.push((kIdx + 1) + '편. ' + tFirst(kp, 36));
          });
        }
        blocks[2].title = tFirst((essCoreOffer || heroHeadline) + ' 핵심 구성', 40);
        blocks[2].points = solPts;
      }
      if (blocks[3]) {
        if (essKeyPillars.length) {
          blocks[3].stat_highlight = tFirst((essRefinedCat ? (essRefinedCat + ' · ') : '') + essKeyPillars.slice(-2).join(' & '), 50);
        }
        if (essPainPoint) blocks[3].rec1_body = tFirst(essPainPoint, 60);
        if (essCoreOffer) blocks[3].rec2_body = tFirst(essCoreOffer, 60);
      }
      if (master.tab1_basic_settings && master.tab1_basic_settings.thumbnail_500x280) {
        master.tab1_basic_settings.thumbnail_500x280.badge = tFirst(essRefinedCat || finalBrand, 16);
        master.tab1_basic_settings.thumbnail_500x280.headline = tFirst(heroHeadline, 34);
        master.tab1_basic_settings.thumbnail_500x280.subtext = tFirst(essKeyPillars.length ? essKeyPillars.slice(0, 3).join('·') : heroSub, 36);
      }
    }

    // ★ 파트너 첨부 실사 우선 배치 규칙:
    //   사진 1 -> 1단 Hero 비주얼 슬롯(및 탭 1 썸네일 비주얼)
    //   사진 2 -> 3단 Solution 비주얼 슬롯
    //   사진 3 -> 4단 Trust 비주얼 슬롯
    //   비어 있는 슬롯(또는 ai_auto 선택 시)은 visual_image = null로 두어 조종석에서 AI 자동 생성!
    if (photoMode === 'uploaded' && photos.length > 0) {
      if (photos[0]) {
        master.tab1_basic_settings.thumbnail_500x280.visual_image = photos[0];
        master.tab1_basic_settings.thumbnail_500x280.visual_source = 'partner_upload';
        if (blocks[0]) { blocks[0].visual_image = photos[0]; blocks[0].visual_source = 'partner_upload'; }
      }
      if (photos[1] && blocks[2]) {
        blocks[2].visual_image = photos[1];
        blocks[2].visual_source = 'partner_upload';
      }
      if (photos[2] && blocks[3]) {
        blocks[3].visual_image = photos[2];
        blocks[3].visual_source = 'partner_upload';
      }
    } else {
      master.tab1_basic_settings.thumbnail_500x280.visual_image = null;
      [0, 2, 3].forEach(function (idx) {
        if (blocks[idx]) blocks[idx].visual_image = null;
      });
    }

    // V2.8.2/V3.1: 최종 Q2(설문 유무) · Q4(간격발송 활성) · Q5(날짜지정 슬롯) 기준으로 캠페인당 단 1개 핵심 회차에만 원포인트 맞춤 분기 적용 + 쿠폰/혜택 100% 반영
    applyOnePointSpotlightBranch(master, {
      topic: A[1] || ctx.subIndustry || finalBrand,
      videoInfo: detectVideoMedia(cadenceSeed),
      promoOffer: consultPromoOffer
    });

    // ★ V4.6: 파트너가 4/5·5/5 시리즈 빌더에서 직접 작성/선택한 메시지 원문은 원포인트 분기 후처리에서도 100% 무손실 보존!
    if (normalizedFollowUpSeries.length > 0 && master.tab4_interval_messages && Array.isArray(master.tab4_interval_messages.sequence)) {
      normalizedFollowUpSeries.forEach(function (fs, idx) {
        var seqItem = master.tab4_interval_messages.sequence[idx + 1];
        if (seqItem && Array.isArray(seqItem.branches) && seqItem.branches[0] && fs.message) {
          seqItem.branches[0].body_text_400chars = CONSULT.cleanPartnerText(fs.message);
        }
      });
    }

    // ★ V5.1-Step1 Human-in-the-Loop 무손실 직렬화 (raw_interview_log · direction_brief · tabs_5_drafts + meta.hitl_draft_pack)
    var normalizeHitlImageList = function (arr, forceUsage) {
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (it) { return it && (it.dataUrl || it.url); }).map(function (it, idx) {
        var u = forceUsage || (it.usage === 'reference' ? 'reference' : 'must_use');
        return {
          id: String(it.id || ('img_' + u + '_' + (idx + 1))),
          dataUrl: String(it.dataUrl || it.url || ''),
          usage: u,
          roleTag: CONSULT.cleanPartnerText(it.roleTag || (u === 'must_use' ? '매장/현장' : '전체 구성')),
          caption: CONSULT.cleanPartnerText(it.caption || ''),
          fileName: String(it.fileName || ''),
          kb: Number(it.kb) || 0
        };
      });
    };
    var normalizeActualLinks = function (arr) {
      if (!Array.isArray(arr)) return [];
      return arr.map(function (lk) {
        if (!lk) return null;
        var u = String(lk.url || '').trim();
        var lbl = CONSULT.cleanPartnerText(lk.label || lk.name || '');
        if (!u && !lbl) return null;
        return { label: lbl || '바로가기', url: u };
      }).filter(Boolean);
    };

    var rawLogSrc = Array.isArray(ctx.rawInterviewLog)
      ? ctx.rawInterviewLog
      : (Array.isArray(ctx.raw_interview_log) ? ctx.raw_interview_log : []);
    var normalizedRawLog = rawLogSrc.map(function (entry, idx) {
      if (typeof entry === 'string') {
        return { turn: idx + 1, role: 'partner', text: String(entry), timestamp: '' };
      }
      if (!entry || typeof entry !== 'object') return null;
      var txt = String(entry.text || '').trim();
      if (!txt) return null;
      return {
        turn: Number(entry.turn) || (idx + 1),
        role: String(entry.role || 'partner'),
        text: txt,
        timestamp: String(entry.timestamp || '')
      };
    }).filter(Boolean);

    var bbHitl = (ctx.brainBriefing && typeof ctx.brainBriefing === 'object') ? ctx.brainBriefing : {};
    var cat6Raw = ctx.category6 || pConcept.category6 || csdEss.category6 || bbHitl.category6 || '';
    var cat6Meta = cat6Raw
      ? getDirectionCategory6Meta(cat6Raw)
      : detectCampaignDirectionCategory6([A[1], essTargetAudience, essCoreOffer, essRefinedCat].filter(Boolean).join(' '), ctx.sectorId);
    var essConversionGoal = toCleanDisplayText(
      ctx.conversionGoal || pConcept.conversionGoal || csdEss.conversionGoal || bbHitl.conversionGoal,
      extractConversionGoalLocal([A[1], essCoreOffer].filter(Boolean).join(' '), cat6Meta, essRefinedCat || finalBrand)
    );

    var directionBrief = {
      category_6: cat6Meta.key,
      category_6_label: cat6Meta.label,
      target_audience: essTargetAudience || (essRefinedCat ? (essRefinedCat + ' 핵심 관심 고객') : '핵심 타깃 고객'),
      brand_name: finalBrand,
      core_offer: essCoreOffer || A[1] || finalBrand,
      conversion_goal: essConversionGoal,
      internal_style_hint: resolvedLandingStyle
    };

    var rawTabs = (ctx.tabs5Drafts && typeof ctx.tabs5Drafts === 'object')
      ? ctx.tabs5Drafts
      : ((ctx.tabs_5_drafts && typeof ctx.tabs_5_drafts === 'object') ? ctx.tabs_5_drafts : {});
    var t1In = rawTabs.tab1_landing || {};
    var t2In = rawTabs.tab2_questions || {};
    var t3In = rawTabs.tab3_first_alimtalk || {};
    var t4In = rawTabs.tab4_delay_alimtalk || {};
    var t5In = rawTabs.tab5_date_alimtalk || {};

    var t1AllImgs = Array.isArray(t1In.images) ? t1In.images : [];
    var t1MustUse = Array.isArray(t1In.must_use_images)
      ? normalizeHitlImageList(t1In.must_use_images, 'must_use')
      : normalizeHitlImageList(t1AllImgs.filter(function (x) { return x && x.usage !== 'reference'; }), 'must_use');
    var t1Reference = Array.isArray(t1In.reference_images)
      ? normalizeHitlImageList(t1In.reference_images, 'reference')
      : normalizeHitlImageList(t1AllImgs.filter(function (x) { return x && x.usage === 'reference'; }), 'reference');

    var t3Links = normalizeActualLinks(t3In.actual_links);
    var t4Links = normalizeActualLinks(t4In.actual_links);
    var t5Links = normalizeActualLinks(t5In.actual_links);
    var t3Imgs = normalizeHitlImageList(t3In.images || [], null);

    var tabs5Drafts = {
      tab1_landing: {
        draft_copy: CONSULT.cleanPartnerText(t1In.draft_copy || A[1] || directionBrief.core_offer),
        partner_edited: !!(t1In.partner_edited || (ctx.userEditedQ && ctx.userEditedQ[1])),
        partner_memo: CONSULT.cleanPartnerText(t1In.partner_memo || ''),
        must_use_images: t1MustUse,
        reference_images: t1Reference
      },
      tab2_questions: {
        draft_questions: CONSULT.cleanPartnerText(t2In.draft_questions || A[2] || (q2Skipped ? '추가 질문 없이 이름·연락처만 간단히 받기' : '')),
        partner_edited: !!(t2In.partner_edited || (ctx.userEditedQ && ctx.userEditedQ[2])),
        partner_memo: CONSULT.cleanPartnerText(t2In.partner_memo || '')
      },
      tab3_first_alimtalk: {
        draft_message: stripAlimtalkChannelAddSolicitation(t3In.draft_message || A[3] || ''),
        partner_edited: !!(t3In.partner_edited || (ctx.userEditedQ && ctx.userEditedQ[3])),
        partner_memo: CONSULT.cleanPartnerText(t3In.partner_memo || ''),
        actual_links: t3Links,
        images: t3Imgs
      },
      tab4_delay_alimtalk: {
        draft_series: normalizedFollowUpSeries.slice(),
        partner_edited: !!(t4In.partner_edited || (ctx.userEditedQ && ctx.userEditedQ[4])),
        partner_memo: CONSULT.cleanPartnerText(t4In.partner_memo || ''),
        actual_links: t4Links
      },
      tab5_date_alimtalk: {
        draft_series: normalizedScheduledSeries.slice(),
        partner_edited: !!(t5In.partner_edited || (ctx.userEditedQ && ctx.userEditedQ[5])),
        partner_memo: CONSULT.cleanPartnerText(t5In.partner_memo || ''),
        actual_links: t5Links
      }
    };

    // Tab 1 '꼭 넣을 사진(must_use_images)' + 대표 프로필 사진(role: "profile") 전용 바인딩 & 인물 없는 공간·분위기 AI 폴백
    var profilePhotoMode = String(
      t1In.profile_photo_mode ||
      (brand && brand.profilePhotoMode) ||
      ctx.profilePhotoMode ||
      ''
    ).trim();
    var profileMustImg = t1MustUse.find(function (im) {
      return im && im.dataUrl && (im.role === 'profile' || /본인\s*프로필|대표\s*프로필|강사\s*프로필|프로필/.test(String(im.roleTag || '')));
    }) || null;
    var nonProfileMustImgs = t1MustUse.filter(function (im) { return im !== profileMustImg; });

    if (!photos.length && nonProfileMustImgs.length > 0) {
      var mustUrls = nonProfileMustImgs.slice(0, 3).map(function (im) { return im.dataUrl; }).filter(Boolean);
      if (mustUrls.length) {
        master.brand_assets.photo_mode = 'uploaded';
        master.brand_assets.partner_photos = mustUrls.slice();
        if (mustUrls[0]) {
          master.tab1_basic_settings.thumbnail_500x280.visual_image = mustUrls[0];
          master.tab1_basic_settings.thumbnail_500x280.visual_source = 'partner_upload';
          if (blocks[0]) { blocks[0].visual_image = mustUrls[0]; blocks[0].visual_source = 'partner_upload'; }
        }
        if (mustUrls[1] && blocks[2]) { blocks[2].visual_image = mustUrls[1]; blocks[2].visual_source = 'partner_upload'; }
      }
    }

    // 4단 신뢰(section4_trust) 프로필 사진 vs 인물 없는 공간·분위기 사진 자동 분기
    var spacePromptKo = buildSection4SpaceVisualPromptKo({
      brandName: finalBrand,
      subIndustry: ctx.subIndustry || essRefinedCat || '',
      topic: A[1] || '',
      coreOffer: essCoreOffer || '',
      landingStyle: resolvedLandingStyle,
      contextText: [A[1], essTargetAudience, essCoreOffer].filter(Boolean).join(' ')
    });
    var section4Visual = null;
    if (profileMustImg && profileMustImg.dataUrl && profilePhotoMode !== 'space_ai') {
      section4Visual = {
        show: true,
        source: 'partner_upload',
        role: 'profile',
        image: profileMustImg.dataUrl,
        no_people: false,
        prompt_ko: ''
      };
      if (blocks[3]) {
        blocks[3].show_visual = true;
        blocks[3].visual_image = profileMustImg.dataUrl;
        blocks[3].visual_source = 'partner_upload';
        blocks[3].role = 'profile';
        blocks[3].layout = 'profile_card';
      }
      master.brand_assets.profile_photo_mode = 'upload';
    } else {
      section4Visual = {
        show: true,
        source: 'ai',
        role: 'space_atmosphere',
        image: null,
        no_people: true,
        prompt_ko: spacePromptKo
      };
      if (blocks[3]) {
        blocks[3].show_visual = true;
        if (blocks[3].visual_source !== 'partner_upload' || profilePhotoMode === 'space_ai') {
          blocks[3].visual_image = null;
          blocks[3].visual_source = 'ai';
        }
        blocks[3].no_people = true;
        blocks[3].prompt_ko = spacePromptKo;
        blocks[3].imagePrompt = buildEnglishImagePrompt({ customInstruction: [finalBrand, ctx.subIndustry, A[1]].join(' '), slotRole: 'slot3' });
      }
      master.brand_assets.profile_photo_mode = 'space_ai';
    }

    // admin_title 30자 이하 자동 보장 + tab1_landing 정규화 미러링
    if (master.tab1_basic_settings) {
      master.tab1_basic_settings.title_30chars = enforceAdminTitleLimit(master.tab1_basic_settings.title_30chars || finalBrand, 30);
    }
    if (blocks[0]) {
      blocks[0].title = stripInternalBackEndMeta(blocks[0].title || '');
      blocks[0].subtitle = stripInternalBackEndMeta(blocks[0].subtitle || '');
      var dedupHero = deduplicateHeroSlots(blocks[0].tag || '', blocks[0].title || '');
      blocks[0].tag = dedupHero.eyebrow;
      blocks[0].title = dedupHero.title;
    }
    master.tab1_landing = {
      admin_title: (master.tab1_basic_settings && master.tab1_basic_settings.title_30chars) || enforceAdminTitleLimit(finalBrand, 30),
      landing_style: resolvedLandingStyle,
      hero: {
        eyebrow: (blocks[0] && blocks[0].tag) || '',
        title: (blocks[0] && blocks[0].title) || '',
        subtitle: (blocks[0] && blocks[0].subtitle) || ''
      },
      section4_trust: {
        title: (blocks[3] && blocks[3].title) || '',
        stat_highlight: (blocks[3] && blocks[3].stat_highlight) || '',
        visual: section4Visual
      }
    };
    if (tabs5Drafts && tabs5Drafts.tab1_landing) {
      tabs5Drafts.tab1_landing.landing_style = resolvedLandingStyle;
      tabs5Drafts.tab1_landing.profile_photo_mode = master.brand_assets.profile_photo_mode;
    }

    // Tab 3/4/5 실제 연결 링크(actual_links)가 입력되었으면 해당 알림톡/후속/날짜지정 버튼에 반영
    if (t3Links.length && master.tab4_interval_messages && Array.isArray(master.tab4_interval_messages.sequence) && master.tab4_interval_messages.sequence[0]) {
      var seq0Br = master.tab4_interval_messages.sequence[0].branches && master.tab4_interval_messages.sequence[0].branches[0];
      if (seq0Br) {
        seq0Br.buttons = t3Links.filter(function (l) { return l.url; }).map(function (l) {
          return { name: l.label || '자세히 보기', link_type: 'WL', url: l.url };
        });
      }
    }
    if (t4Links.length && master.tab4_interval_messages && Array.isArray(master.tab4_interval_messages.sequence) && master.tab4_interval_messages.sequence[1]) {
      var seq1Br = master.tab4_interval_messages.sequence[1].branches && master.tab4_interval_messages.sequence[1].branches[0];
      if (seq1Br && t4Links[0] && t4Links[0].url) {
        seq1Br.buttons = t4Links.filter(function (l) { return l.url; }).map(function (l) {
          return { name: l.label || '자세히 보기', link_type: 'WL', url: l.url };
        });
      }
    }
    if (t5Links.length && Array.isArray(master.tab5_date_messages) && master.tab5_date_messages[0]) {
      var d0Br = master.tab5_date_messages[0].branches && master.tab5_date_messages[0].branches[0];
      if (d0Br && t5Links[0] && t5Links[0].url) {
        d0Br.buttons = t5Links.filter(function (l) { return l.url; }).map(function (l) {
          return { name: l.label || '자세히 보기', link_type: 'WL', url: l.url };
        });
      }
    }

    master.raw_interview_log = normalizedRawLog;
    master.direction_brief = directionBrief;
    master.tabs_5_drafts = tabs5Drafts;
    master.meta.hitl_draft_pack = {
      version: '5.1-step1',
      raw_interview_log: normalizedRawLog,
      direction_brief: directionBrief,
      tabs_5_drafts: tabs5Drafts
    };

    // ★ V9.0 Step 0 공통 핵심 맥락 (campaign_core_context) 정규화 탑재 (기존 gmt-hitl-v5.2 100% 하위 호환 유지)
    var coreContext = CONSULT.buildCampaignCoreContext(ctx, master);
    master.campaign_core_context = coreContext;
    master.meta.campaign_core_context = coreContext;
    master.campaign_recurrence_mode = coreContext.campaign_recurrence_mode || 'evergreen';
    master.meta.campaign_recurrence_mode = master.campaign_recurrence_mode;
    if (master.campaign_recurrence_mode === 'evergreen' && !(dr && dr.mode === 'ONCE' && Array.isArray(dr.slots) && dr.slots.length > 0)) {
      master.tab5_date_messages = [];
      if (master.tab5_date_alimtalk && typeof master.tab5_date_alimtalk === 'object') {
        master.tab5_date_alimtalk.enabled = false;
      }
    }
    if (ctx.confirmedScanSummary) {
      master.meta.confirmed_scan_summary = sanitizeText(String(ctx.confirmedScanSummary || '')).slice(0, 600);
    }

    // qualifying_question 및 needs_phone_call 신청폼 연동 (파트너가 폼 질문을 직접 작성·건너뛰기 하지 않은 경우 자동 보강)
    if (master.tab3_form_questions && Array.isArray(master.tab3_form_questions.questions)) {
      if (coreContext.qualifying_question && coreContext.qualifying_question.question && !q2Skipped && !master.tab3_form_questions.questions.length) {
        master.tab3_form_questions.questions.push({
          id: 'q_qualify_1',
          type: 'RADIO',
          required: true,
          question_text: coreContext.qualifying_question.question,
          sheet_field: coreContext.qualifying_question.sheet_field,
          sheet_var: coreContext.qualifying_question.sheet_var,
          fallback_text: coreContext.qualifying_question.fallback_text,
          options: (coreContext.qualifying_question.options || []).map(function (optLabel, oIdx) {
            return {
              label: optLabel,
              tag: oIdx === 0 ? coreContext.standard_tags.interest : (coreContext.standard_tags.interest + '_' + (oIdx + 1))
            };
          })
        });
      }
      if (coreContext.needs_phone_call === true) {
        var hasPhoneQ = master.tab3_form_questions.questions.some(function (q) {
          return q && (String(q.type || '').toUpperCase() === 'PHONE' || /전화번호|연락처|해피콜/.test(String(q.question_text || '')));
        });
        if (!hasPhoneQ) {
          master.tab3_form_questions.questions.push({
            id: 'q_phone_happycall',
            type: 'PHONE',
            required: true,
            question_text: '해피콜·전화 안내를 받으실 휴대폰 번호를 남겨주세요',
            options: []
          });
        }
      }
    }

    // ★ V9.1: admin_5tabs 자동 동기화 탑재 (레거시 호출 시 legacy_to_admin 무손실 승격, V9.1 고전환 모드 시 4대 트랙 빌더 + 규격 교정 + 양방향 미러링)
    if (!ctx.skipV91AutoSync) {
      if (ctx.useV91HighConvertingSeries === true) {
        master.admin_5tabs = CONSULT.buildDeterministicHighConvertingSeriesFallback(coreContext, Object.assign({}, ctx, { existingMaster: master }));
        master = CONSULT.validateAndRepairSeriesCompliance(master);
        var smV91 = CONSULT.computeSeriesStrategyMeta(master.admin_5tabs, coreContext);
        master.series_strategy_meta = smV91;
        master.meta.series_strategy_meta = smV91;
      } else {
        CONSULT.syncAdmin5TabsWithLegacyPayload(master, { direction: 'legacy_to_admin' });
        var smLeg = CONSULT.computeSeriesStrategyMeta(master.admin_5tabs, coreContext);
        master.series_strategy_meta = smLeg;
        master.meta.series_strategy_meta = smLeg;
      }
    }

    return sanitizeObject(master);
  };

  CONSULT.generateCampaign = function (ctx) {
    ctx = ctx || {};
    var sec = CONSULT.getSector(ctx.sectorId);
    var customGoal = toCleanDisplayText(ctx.customScenarioInput || (ctx.customScenarioData && ctx.customScenarioData.goalText), '');
    var flow = CONSULT.getFlow(ctx.sectorId, ctx.flowId, ctx.customFlows, ctx.subIndustry, ctx.customScenarioData);
    var rawA = ctx.answers || {};
    var A = {
      1: toCleanDisplayText(rawA[1], ''),
      2: toCleanDisplayText(rawA[2], ''),
      3: toCleanDisplayText(rawA[3], ''),
      4: toCleanDisplayText(rawA[4], ''),
      5: toCleanDisplayText(rawA[5], '')
    };

    var mappedAnswers = {
      1: '[' + (sec ? sec.shortTitle : '') + ' · ' + (ctx.subIndustry || '') + '] ' + (A[1] || customGoal || ''),
      2: A[1] || customGoal || '',
      3: '신뢰감 있고 친근한 존댓말',
      4: A[1] || customGoal || '',
      5: A[3] || '',
      6: ctx.subIndustry || customGoal || '',
      7: ctx.skipFormQuestion ? '' : (A[2] || ''),
      8: [flow ? (flow.title + ' (' + flow.summary + ')') : '', customGoal, A[4], A[5]].filter(Boolean).join(' — ')
    };

    var pinnedList = Array.isArray(ctx.pinnedConsultNotes)
      ? ctx.pinnedConsultNotes.map(function (item) {
          return typeof item === 'string' ? item.trim() : (item && item.text ? String(item.text).trim() : '');
        }).filter(Boolean)
      : [];

    var selectedStyle = normalizeLandingStyle(
      ctx.landingStyle || (ctx.brand && ctx.brand.landing_style) || (ctx.brandAssets && ctx.brandAssets.landingStyle) ||
      (ctx.tabs5Drafts && ctx.tabs5Drafts.tab1_landing && ctx.tabs5Drafts.tab1_landing.landing_style) || ''
    );
    var selectedStyleMeta = selectedStyle ? LANDING_PERSUASION_STYLES[selectedStyle] : null;
    var profMode = String(
      (ctx.tabs5Drafts && ctx.tabs5Drafts.tab1_landing && ctx.tabs5Drafts.tab1_landing.profile_photo_mode) ||
      ctx.profilePhotoMode || 'space_ai'
    );
    var genNotes = (ctx.notes || []).concat([
      '선택 분야: ' + (sec ? sec.title : '') + ' / 세부 업종: ' + (ctx.subIndustry || ''),
      '선택 운영 흐름: ' + (flow ? flow.title : '')
    ]);
    if (ctx.campaignCoreContext || ctx.campaign_core_context) {
      var normCoreForGen = CONSULT.normalizeCampaignCoreContext(ctx.campaignCoreContext || ctx.campaign_core_context);
      genNotes.push('트랙 유형: ' + normCoreForGen.track_type + (normCoreForGen.event_datetime ? (' (' + normCoreForGen.event_datetime + ')') : ''));
      if (normCoreForGen.lead_magnet) genNotes.push('무료 미끼 혜택: ' + normCoreForGen.lead_magnet);
      if (normCoreForGen.core_offer && normCoreForGen.core_offer.name) {
        genNotes.push('유료 본상품: ' + normCoreForGen.core_offer.name + (normCoreForGen.core_offer.price_band ? (' (' + normCoreForGen.core_offer.price_band + ')') : ''));
      }
      if (normCoreForGen.objections_top2 && normCoreForGen.objections_top2.length) {
        genNotes.push('핵심 반론 TOP2: ' + normCoreForGen.objections_top2.join(' / '));
      }
      if (normCoreForGen.closing_trigger && normCoreForGen.closing_trigger.label) {
        genNotes.push('마감 명분: ' + normCoreForGen.closing_trigger.label);
      }
    }
    if (ctx.confirmedScanSummary) {
      genNotes.push('확정 링크 3줄 요약: ' + sanitizeText(ctx.confirmedScanSummary).slice(0, 420));
    }
    if (selectedStyleMeta) {
      genNotes.push('🎯 파트너 선택 랜딩 설득 스타일(brand.landing_style): ' + selectedStyleMeta.key + ' (' + selectedStyleMeta.label + ' — ' + selectedStyleMeta.ctaTone + ')');
    }
    genNotes.push(profMode === 'upload'
      ? '📸 대표/전문가 본인 프로필 사진 첨부됨 (section4_trust에 파트너 업로드 이미지 사용)'
      : '🌿 대표 프로필 사진 미첨부 — section4_trust 이미지는 인물·얼굴 없는 공간·오브제·분위기 실사 사진(NO people, NO human faces)으로 프롬프트 작성 필수');
    if (customGoal) {
      genNotes.push('★ 파트너가 STEP 2에서 직접 입력한 최우선 주관식 목표: ' + customGoal);
    }
    if (pinnedList.length) {
      genNotes.push('📌 파트너가 Q&A에서 이번 설계에 반영해 달라고 고정한 요청: ' + pinnedList.join(' / '));
    }

    var p = TOSS.buildGenerationPrompt({
      answers: mappedAnswers,
      notes: genNotes,
      summary: ctx.summary
    });

    return TOSS.callAI({
      mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token,
      system: p.system, user: p.user, temperature: 0.55, maxOutputTokens: 8192
    }).then(function (raw) {
      var obj = extractJson(raw);
      if (!obj) throw new Error('AI 제작 결과를 읽지 못했어요.');
      return CONSULT.assembleCampaign(obj, ctx);
    });
  };

  // ─────────────────────────────────────────────────────────────
  // 8. V4.0 캠페인 본질 혁신 엔진
  //    (1) Consult.localAnalyzeBrainDump / Consult.analyzeBrainDump
  //        - 자유 발화(음성·주관식) 분석 -> 핵심 의도 요약 + 불가 기능/카카오 규정 실시간 교정 + 5단 코스 자동 초안 채움 + 부족 문항 핀셋 도출
  //    (2) Consult.localAnalyzeQuickMessages / Consult.analyzeQuickMessages / Consult.assembleQuickMessageCampaign
  //        - 유료 파트너 전용 단발·시리즈 퀵 모드 (알림톡 vs 광고 자동 판별 + 날짜/간격 발송 직렬화)
  // ─────────────────────────────────────────────────────────────
  function detectSectorFromBrainDump(text) {
    var noUrl = String(text || '').replace(/(?:https?:\/\/[^\s)）\]】,"']+|\bwww\.[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+(?:\/[^\s)）\]】,"']*)?)/gi, ' ');
    var s = CONSULT.cleanSpeechFillers(noUrl) || noUrl;
    if (/국회의원|시장\s*후보|구청장|시의원|도의원|군수|선거|공약|의정|캠프|후보자|지역구/.test(s)) {
      return { sectorId: 'community', subIndustry: '정치·의정 캠프' };
    }
    if (/조립\s*PC|PC\s*조립|맞춤\s*PC|게이밍\s*PC|PC\s*견적|컴퓨터\s*조립|컴퓨터\s*견적|컴퓨터\s*수리|노트북\s*견적/i.test(s)) {
      var pcLbl = /전국/.test(s) ? '조립 PC · 전국 맞춤 견적' : (/견적/.test(s) ? '조립 PC · 맞춤 견적' : '조립 PC 전문');
      return { sectorId: 'ecommerce', subIndustry: pcLbl };
    }
    if (/인테리어|리모델링|도배|장판|타일|욕실\s*시공|주방\s*시공|건축\s*시공|간판\s*제작/.test(s)) {
      return { sectorId: 'local_store', subIndustry: /견적/.test(s) ? '인테리어 · 맞춤 견적' : '인테리어·시공' };
    }
    if (/입주\s*청소|이사\s*청소|에어컨\s*청소|줄눈|방역|해충|포장\s*이사|용달/.test(s)) {
      return { sectorId: 'local_store', subIndustry: /이사/.test(s) ? '이사·운송 견적' : '청소·홈케어' };
    }
    if (/자동차|중고차|신차|렌터카|리스|자동차\s*정비|카센터|디테일링|세차|썬팅|블랙박스/.test(s)) {
      return { sectorId: 'local_store', subIndustry: /중고차|신차|리스|렌터카/.test(s) ? '자동차 상담·견적' : '자동차 정비·케어' };
    }
    if (/웨딩|결혼식|스튜디오|사진관|프로필\s*촬영|가족사진|돌잔치|꽃집|플라워/.test(s)) {
      return { sectorId: 'local_store', subIndustry: /웨딩|결혼/.test(s) ? '웨딩·예식 상담' : '스튜디오·촬영' };
    }
    if (/애견|반려견|반려묘|강아지|고양이|펫|동물병원|애견\s*미용|애견\s*유치원/.test(s)) {
      return { sectorId: 'local_store', subIndustry: '반려동물·펫 케어' };
    }
    if (/교회|집회|부흥회|예배|목사|성도|사찰|성당|후원|협회|동호회|커뮤니티|동창회|모임/.test(s)) {
      return { sectorId: 'community', subIndustry: /교회|집회|예배|성도/.test(s) ? '교회·신앙 모임' : '협회·커뮤니티' };
    }
    if (/ABA|아동\s*발달|발달\s*연구소|발달\s*센터|언어\s*치료|감각\s*통합|놀이\s*치료|작업\s*치료|미술\s*치료|인지\s*치료|조기\s*개입|EIBI|Social\s*ABCs|특수\s*교육/i.test(s)) {
      var devSub = /ABA/i.test(s)
        ? '아동발달·ABA센터'
        : (/언어\s*치료|감각\s*통합|놀이\s*치료/.test(s) ? '아동발달·치료센터' : '아동발달·상담센터');
      return { sectorId: 'professional', subIndustry: devSub };
    }
    if (/심리\s*상담|부부\s*상담|청소년\s*상담|아동\s*상담|심리\s*센터|멘탈\s*케어/.test(s)) {
      return { sectorId: 'professional', subIndustry: '심리상담센터' };
    }
    if (/학원|수학|영어|국어|입시|교습소|공부방|원생|학부모|설명회|방학\s*특강|레벨테스트/.test(s)) {
      var eduSub = /초등[^.\n]{0,12}영어\s*공부방|영어\s*공부방/.test(s)
        ? (/초등/.test(s) ? '초등 영어 공부방' : '영어 공부방')
        : (/공부방/.test(s) ? '공부방·교습소' : (/수학/.test(s) ? '수학학원' : (/영어/.test(s) ? '영어학원' : '교육·입시 학원')));
      return { sectorId: 'academy', subIndustry: eduSub };
    }
    // 본문에 '병원 진단 대기' 등 비교·대기 맥락만 있고 실제 주체가 다른 경우를 오탐하지 않도록 정제 후 매칭
    var clinicScan = s.replace(/병원\s*(?:진단|검사|예약|진료)\s*(?:예약\s*)?(?:만\s*)?(?:기다리|대기|전|대신)/g, ' ');
    if (/치과|병원|의원|한의원|피부과|성형외과|산부인과|약국|검진|진료|내원|도수\s*치료/.test(clinicScan)) {
      return { sectorId: 'professional', subIndustry: /치과/.test(clinicScan) ? '치과 병의원' : (/한의원/.test(clinicScan) ? '한의원' : '병의원·클리닉') };
    }
    if (/세무|회계|법무|변호사|노무|변리사|특허|부동산|분양|보험|컨설팅|절세|기장/.test(s)) {
      return { sectorId: 'professional', subIndustry: /세무|회계|절세/.test(s) ? '세무·회계 전문' : (/부동산|분양/.test(s) ? '부동산·분양 상담' : '전문직 컨설팅') };
    }
    if (/카페|식당|음식점|베이커리|빵집|네일|미용실|헤어|뷰티|피부관리|헬스|PT|필라테스|요가|복근|매장|가게|점포|공방/.test(s)) {
      return { sectorId: 'local_store', subIndustry: /헬스|PT|필라테스|요가|복근/.test(s) ? 'PT·피트니스' : (/카페|베이커리/.test(s) ? '카페·베이커리' : (/공방/.test(s) ? '원데이·공방 클래스' : '오프라인 매장')) };
    }
    if (/쇼핑몰|스마트스토어|농원|사과|과일|농산물|커머스|프리오더|공구|공동구매|신상|브랜드|굿즈|택배|배송/.test(s)) {
      return { sectorId: 'ecommerce', subIndustry: /사과|과일|농원|농산물/.test(s) ? '산지직송 농수산' : '온라인 커머스·브랜드' };
    }
    if (/강의|특강|웨비나|코칭|유튜브|유튜버|지식창업|전자책|VOD|클래스|온라인\s*수업|멘토링|강사/.test(s)) {
      return { sectorId: 'online_edu', subIndustry: '온라인 강의·코칭' };
    }
    return { sectorId: 'other', subIndustry: '' };
  }

  // ── V4.1~V4.3 1인칭 구어체 정제 필터: "나는 병원으로 하는데 ~하려고 해" / "어 내 하고 싶은 거는 용산에서 PC 조립하는 전문가인데..." 정제
  //    (업종·신분만 말하고 주제가 없으면 hasTopic=false -> ① 신청페이지 빈칸 유지 & 고마워 되묻기)
  var COLLOQ_IDENT_RE = /병원|의원|치과|한의원|약국|클리닉|세무|회계|법무|변호사|노무|법률|인테리어|시공|업체|회사|학원|교습소|공부방|카페|식당|음식점|가게|매장|사업|사무소|미용|네일|헤어|헬스|필라테스|요가|쇼핑몰|스토어|농원|교회|원장|사장|업종|운영|의사|강사|디자이너|설계사|부동산|중개|전문직|프리랜서|자영업|전문가|공방|스튜디오|[가-힣]{1,6}사$/;
  var COLLOQ_STOP_RE = /^(?:어|음|아|그|그게|내|내가|저|나|제|우리|저희|그냥|좀|이번|지금|요즘|하려고|해요|하는데|있어요|있는데|합니다|입니다|해서|하고|싶은|거는|건|게|그런|및|으로|로)$/;
  var COLLOQ_ENDW_RE = /^(?:하는데요?|운영하는데요?|운영해요|운영합니다|운영하고|일하는데요?|입니다|이에요|예요|인데요?|전문가인데요?|전문가입니다)$/;
  var COLLOQ_SUFW_RE = /(?:으로|로)?(?:하는데요?|운영하는데요?|운영해요|운영합니다|운영중이에요|운영중입니다|인데요?|입니다|이에요|예요|이라서요?|이라|이고요?|이구요)$/;
  var COLLOQ_TAIL_RE = /\s*(?:(?:받|하|해|드리)?(?:으려고|려고)\s*(?:해요?|합니다|하는데요?|요)?|(?:받|하|만들)?고\s*싶[어습][가-힣]*|(?:할|을)까\s*(?:합니다|해요?|싶[어습][가-힣]*)|해\s*주세요|해주세요|해\s*줘요?|부탁\s*(?:드립니다|드려요|해요)|하려는데요?|하고자\s*합니다|하는데요?|합니다|해요|할게요|싶어요|싶습니다|예요|이에요|입니다|인데요?)\s*[.!~]*\s*$/;
  var COLLOQ_FIRST_PERSON_RE = /(?:^|\s)(?:나는|난|저는|저희는|저희가|제가|우리는|우리가|어\s+내)\s|하는데요?\s*$|려고요|할까\s*합니다|해\s*주세요|해주세요|하고\s*싶은\s*거는/;

  function stripColloquialSentence(s) {
    s = CONSULT.cleanSpeechFillers(s || '');
    s = s.replace(/^(?:나는|난|저는|전|저희는|저희가|저희|제가|우리는|우리가|내가|우린)\s+/, '');
    // "용산에서 PC 조립하는 전문가인데 전국 어디서나 ..." 처럼 '전문가인데/운영하는데' 앞 신분 소개절과 뒤 본론 분리
    var identSplit = s.match(/^(.{2,36}?(?:전문가|업체|매장|가게|사무소|병원|치과|한의원|학원|공방|대표|원장)(?:인데요?|입니다|이에요|예요|이고요?))\s+(.{4,})$/);
    if (identSplit && identSplit[2]) {
      s = identSplit[2].trim();
    } else {
      var words = s.split(' ');
      for (var i = 0; i < Math.min(words.length, 5); i++) {
        var stem = null;
        if (COLLOQ_ENDW_RE.test(words[i].replace(/,$/, ''))) stem = '';
        else if (COLLOQ_SUFW_RE.test(words[i].replace(/,$/, ''))) stem = words[i].replace(/,$/, '').replace(COLLOQ_SUFW_RE, '');
        if (stem === null) continue;
        var lead = words.slice(0, i).concat(stem ? [stem] : []).map(function (x) {
          return x.replace(/(?:으로|로)$/, '').replace(/(?:은|는|이|가|도|을|를)$/, '');
        });
        if (lead.length && lead.every(function (x) { return COLLOQ_IDENT_RE.test(x); })) {
          s = words.slice(i + 1).join(' ').replace(/^[,\s]+/, '');
          break;
        }
      }
    }
    for (var k = 0; k < 3; k++) {
      var next = s.replace(COLLOQ_TAIL_RE, '').trim();
      if (next === s) break;
      s = next;
    }
    s = s
      .replace(/보내는\s*$/, '자동 발송')
      .replace(/보내고\s*$/, '자동 발송')
      .replace(/문의하고\s*$/, '견적 문의')
      .replace(/([가-힣A-Za-z0-9]{2,})[을를]$/, '$1')
      .replace(/([가-힣A-Za-z0-9]{2,})하$/, '$1')
      .replace(/알리$/, '안내')
      .replace(/모으$/, '모집');
    s = s.replace(/([가-힣A-Za-z0-9]{2,})[을를]\s+(모집|예약|접수|신청|안내|발송|진행|운영|개최|판매|오픈|문의)/g, '$1 $2');
    return s.replace(/\s+/g, ' ').replace(/^[,.\s]+|[,.\s]+$/g, '').trim();
  }

  // ── V4.6.2 노이즈 격리(URL·연락처·짝 깨진 괄호 정제) & 안전 문장 분리기(URL/소수점/회차 마침표 절단 방지) ──
  var NOISE_URL_RE = /(?:https?:\/\/[^\s)）\]】,"']+|\bwww\.[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+(?:\/[^\s)）\]】,"']*)?|\b[a-zA-Z0-9-]+(?:\.(?:co\.kr|or\.kr|go\.kr|ac\.kr|re\.kr|kr|com|net|org|io|me|shop|store|site|app))\b(?:\/[^\s)）\]】,"']*)?)/gi;
  var NOISE_EMAIL_RE = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
  var NOISE_PHONE_RE = /(?:\b01[016789]|\b02|\b0[3-9]\d|\b1[568]\d{2})[-.\s]?\d{3,4}[-.\s]?\d{4}\b/g;

  function balanceAndCleanParens(str) {
    var s = String(str == null ? '' : str);
    if (!s) return '';
    // 빈 괄호 및 배경 노이즈만 남은 괄호(예: (홈페이지 ), (웹사이트: )) 제거
    s = s.replace(/\(\s*(?:홈페이지|웹사이트|사이트|블로그|인스타|링크|URL|주소|문의|연락처)?\s*[:：\-·]?\s*\)/gi, '');
    // 짝이 깨진 여는 괄호/닫는 괄호 정리
    var out = '';
    var stack = [];
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === '(') {
        stack.push(out.length);
        out += ch;
      } else if (ch === ')') {
        if (stack.length > 0) {
          stack.pop();
          out += ch;
        }
      } else {
        out += ch;
      }
    }
    while (stack.length > 0) {
      var openPos = stack.pop();
      out = out.slice(0, openPos) + ' ' + out.slice(openPos + 1);
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  function stripBackgroundNoiseForParsing(rawText) {
    var s = String(rawText == null ? '' : rawText);
    if (!s) return '';
    // 괄호 안의 홈페이지/URL/전화번호 부가 메모 우선 정제
    s = s.replace(/\([^)]*(?:https?:\/\/|www\.|\.(?:co\.kr|kr|com|net|org|io)|홈페이지|웹사이트|사이트\s*주소)[^)]*\)/gi, ' ');
    s = s.replace(NOISE_URL_RE, ' ');
    s = s.replace(NOISE_EMAIL_RE, ' ');
    s = s.replace(NOISE_PHONE_RE, ' ');
    return balanceAndCleanParens(s).replace(/\s+([,.)?!])/g, '$1').replace(/\s+/g, ' ').trim();
  }

  function splitSentencesSafe(rawText) {
    var s = String(rawText == null ? '' : rawText).trim();
    if (!s) return [];
    var tokens = [];
    var mask = function (m) {
      var idx = tokens.length;
      tokens.push(m);
      return '__GMTTOK' + idx + '__';
    };
    var masked = s
      .replace(NOISE_URL_RE, mask)
      .replace(NOISE_EMAIL_RE, mask)
      .replace(/\b\d+\.\d+(?:\.\d+)*\b/g, mask)
      .replace(/(^|\s)(\d+(?:-\d+)?)\.(?=\s|$)/g, function (_all, sp, num) {
        return sp + mask(num + '.');
      });
    return masked
      .split(/(?:[.!?]+(?=\s|$)|\r?\n+)/)
      .map(function (part) {
        return part.replace(/__GMTTOK(\d+)__/g, function (_m, i) {
          return tokens[Number(i)] || '';
        }).trim();
      })
      .filter(Boolean);
  }

  function stripOrgDirectorPreamble(clause) {
    var s = balanceAndCleanParens(String(clause || '').trim());
    if (!s) return '';
    // 예: "청라ABA아동발달연구소 민건홍 원장님의 4개 그룹 중 첫 번째인 '1그룹(영유아 치료 시작 고민)' 부모님 대상 ..."
    s = s.replace(/^.{2,42}?(?:연구소|센터|클리닉|병원|의원|한의원|학원|공부방|회사|스튜디오|공방|협회|교회|사무소)?\s*[가-힣]{2,4}\s*(?:원장님?|\uB300\uD45C\uB2D8?|대표|소장님?|선생님?|목사님?|교수님?|강사님?|박사님?)의\s*/i, '');
    s = s.replace(/^\d+개\s*(?:그룹|과정|단계|반)\s*중\s*(?:첫\s*번째|두\s*번째|세\s*번째|\d+번째)인\s*/i, '');
    return balanceAndCleanParens(s);
  }

  function trimPhraseClean(str, maxLen) {
    var s = balanceAndCleanParens(String(str == null ? '' : str).replace(/\s+/g, ' ').trim());
    if (!s || !maxLen || s.length <= maxLen) {
      return s.replace(/[\s,·]+(?:및|와|과|의|또는|혹은)?\s*$/, '').replace(/[,·\s]+$/, '').trim();
    }
    var words = s.split(' ');
    var out = '';
    for (var i = 0; i < words.length; i++) {
      var cand = out ? (out + ' ' + words[i]) : words[i];
      if (cand.length > maxLen) break;
      out = cand;
    }
    if (!out) out = s.slice(0, maxLen);
    return balanceAndCleanParens(out.replace(/[\s,·]+(?:및|와|과|의|또는|혹은|을|를|은|는|이|가)?\s*$/, '').replace(/[,·\s]+$/, '').trim());
  }

  function condensePainPointForSummary(painText, maxLen) {
    var s = balanceAndCleanParens(String(painText || '').replace(/\s+/g, ' ').trim());
    if (!s) return '';
    if (s.length <= maxLen) return s;
    // 쉼표로 구분된 후반 핵심 절(예: "병원 진단 예약만 기다리며 막막해하는 영유아 부모님")이 있으면 우선 보존
    var commaParts = s.split(/\s*,\s*/).filter(Boolean);
    if (commaParts.length >= 2) {
      var tail = commaParts[commaParts.length - 1].trim();
      if (tail.length >= 10 && tail.length <= maxLen) return tail;
    }
    // 문장 끝 핵심 타깃 명사를 보존하도록 뒤쪽 어절 우선 유지
    var words = s.split(' ');
    var kept = [];
    var len = 0;
    for (var i = words.length - 1; i >= 0; i--) {
      var w = words[i];
      if (len + w.length + (kept.length ? 1 : 0) > maxLen) break;
      kept.unshift(w);
      len += w.length + (kept.length > 1 ? 1 : 0);
    }
    return kept.length >= 2 ? kept.join(' ').replace(/^[,·\s]+/, '') : trimPhraseClean(s, maxLen);
  }

  // ═══════════════════════════════════════════════════════════════
  // ★ V4.9.1: 4대 랜딩 설득 스타일 (LandingBuilder.html V4.9와 키 100% 일치) + Phase A 자유 티키타카 유틸
  // ═══════════════════════════════════════════════════════════════
  var LANDING_STYLE_KEYS = ['empathy_story', 'authority_expert', 'benefit_commerce', 'event_recruit'];
  var LANDING_PERSUASION_STYLES = {
    empathy_story: {
      key: 'empathy_story',
      label: '공감·스토리형',
      shortLabel: '공감·스토리',
      icon: '💛',
      badge: '불안 공감·안심',
      bestFor: '불안·망설임이 큰 타깃 (예: 영유아 부모, 첫 시작 고민 고객)',
      flow: ['고민 공감 질문', '안심 브릿지', '일상 실천 3단계 가이드', '진정성 스토리·추천 대상', '부담 없는 가이드 신청'],
      ctaTone: '부담 없는 무료 가이드·체크리스트 신청'
    },
    authority_expert: {
      key: 'authority_expert',
      label: '권위·전문가형',
      shortLabel: '권위·전문가',
      icon: '🏛️',
      badge: '전문·체계 검증',
      bestFor: '실력·객관적 근거·체계 검증이 중요한 타깃 (예: 전문 컨설팅, 진단, 전문 기관)',
      flow: ['정밀 문제 진단', '차별화된 3단계 전문 시스템', '검증된 근거·현장 원칙', '정밀 상담 대상', '1:1 진단·상담 예약'],
      ctaTone: '전문 기준 점검 및 1:1 진단·상담 예약'
    },
    benefit_commerce: {
      key: 'benefit_commerce',
      label: '혜택·상품판매형',
      shortLabel: '혜택·상품형',
      icon: '🎁',
      badge: '특전·즉시 전환',
      bestFor: '직관적 혜택·특장점이 중요한 서비스·체험권·커머스',
      flow: ['핵심 혜택·특전 강조', '차별화 특장점 3가지', '실제 변화·만족 포인트', '제공 구성 안내', '한정 혜택 즉시 신청'],
      ctaTone: '신청자 전용 한정 혜택·체험권 즉시 신청'
    },
    event_recruit: {
      key: 'event_recruit',
      label: '이벤트·모집형',
      shortLabel: '이벤트·모집',
      icon: '📣',
      badge: '선착순·참여 모집',
      bestFor: '설명회, 특강, 무료 체험단, 챌린지·원데이 클래스 모집',
      flow: ['모집 핵심 브리핑', '필수 참여 대상 체크', '핵심 커리큘럼·순서', '주최 신뢰·참여 특전', '선착순 자리 신청'],
      ctaTone: '마감 전 선착순 자리·참여 신청 완료'
    }
  };

  function normalizeLandingStyle(raw) {
    var s = String(raw == null ? '' : raw).trim().toLowerCase();
    if (!s) return '';
    if (LANDING_PERSUASION_STYLES[s]) return s;
    if (/empathy|story|공감|스토리/.test(s)) return 'empathy_story';
    if (/authority|expert|clinic|권위|전문가|진단/.test(s)) return 'authority_expert';
    if (/benefit|commerce|offer|sale|혜택|상품|판매/.test(s)) return 'benefit_commerce';
    if (/event|recruit|webinar|seminar|이벤트|모집|특강/.test(s)) return 'event_recruit';
    return '';
  }

  function recommendLandingStyle(ctx) {
    ctx = ctx || {};
    var text = [
      ctx.rawText, ctx.refinedCategory, ctx.targetAudience, ctx.targetPainPoint,
      ctx.coreOffer, ctx.toneStyle, Array.isArray(ctx.keyPillars) ? ctx.keyPillars.join(' ') : ''
    ].filter(Boolean).join(' ');
    var sectorId = String(ctx.sectorId || '');
    var scores = {
      empathy_story: 0,
      authority_expert: 0,
      benefit_commerce: 0,
      event_recruit: 0
    };

    // 1) 이벤트·모집형 신호 (설명회, 특강, 세미나, 체험단, 챌린지, 선착순, 원데이, 기수)
    if (/설명회|세미나|웨비나|특강|체험단|챌린지|원데이|공개\s*강좌|간담회|오픈\s*클래스|선착순\s*모집|기수\s*모집|모집\s*이벤트|참가자\s*모집|밸런스\s*게임|밸런스\s*테스트/.test(text)) {
      scores.event_recruit += 5;
    }
    if (/모집|선착순|마감|커리큘럼|참여\s*특전|오픈런|행사|초대/.test(text)) {
      scores.event_recruit += 2;
    }

    // 2) 혜택·상품판매형 신호 (할인, 쿠폰, 특가, 체험권, 견적, 쇼핑몰, 패키지, 공구, 무료 체험, 방문 혜택)
    if (/할인|쿠폰|특가|체험권|우대권|공동구매|공구|쇼핑몰|신상|패키지|상품\s*판매|가격\s*혜택|첫\s*방문\s*혜택|견적서|조립\s*PC|맞춤\s*PC|무료\s*체험/.test(text)) {
      scores.benefit_commerce += 5;
    }
    if (/혜택|특전|증정|1\+1|리뷰|가성비|구성|배송|주문|예약\s*할인/.test(text)) {
      scores.benefit_commerce += 2;
    }
    if (sectorId === 'ecommerce' || sectorId === 'local_store') {
      scores.benefit_commerce += 2;
    }

    // 3) 권위·전문가형 신호 (타 기관 전원, 3그룹, 임상 근거, 정밀 진단, 체계·시스템, BCBA, 세무/법무/의료 전문)
    if (/타\s*기관|전원\s*고민|옮겨야|3그룹|정밀\s*진단|전문\s*시스템|임상\s*데이터|검증된\s*임상|전문\s*기관|재상담|치료\s*효과가\s*더디|효과가\s*없어|정체된|원장\s*직접|소장\s*직접|체계적\s*검증/.test(text)) {
      scores.authority_expert += 6;
    }
    if (/임상|진단|시스템|원칙|전문가|BCBA|QBA|KBA|세무|회계|법무|변호사|노무|컨설팅|병원|클리닉|치과|한의원|정형외과|피부과|성형/.test(text)) {
      scores.authority_expert += 2;
    }
    if (sectorId === 'professional') {
      scores.authority_expert += 2;
    }

    // 4) 공감·스토리형 신호 (불안, 망설임, 영유아 부모, 1그룹, 치료 시작 고민, 기다려 보라고, 막막, 관찰 가이드, 일상 실천)
    if (/1그룹|치료\s*시작\s*고민|기다려\s*보라|아빠도\s*늦게|말이\s*늦|진단\s*예약만\s*기다리|막막해하는|영유아\s*부모|불안|망설|혼자\s*고민|안심|발달\s*관찰\s*가이드|발달관찰가이드/.test(text)) {
      scores.empathy_story += 7;
    }
    if (/공감|스토리|따뜻|위로|부담\s*없이|천천히|첫\s*시작|초보|부모님|학부모|일상\s*실천|가이드/.test(text)) {
      scores.empathy_story += 2;
    }

    // 톤 지시 반영
    if (/감성|공감|따뜻/.test(String(ctx.toneStyle || ''))) scores.empathy_story += 3;
    if (/전문|신뢰|권위/.test(String(ctx.toneStyle || ''))) scores.authority_expert += 3;
    if (/혜택|전환/.test(String(ctx.toneStyle || ''))) scores.benefit_commerce += 3;
    if (/유쾌|위트/.test(String(ctx.toneStyle || ''))) scores.event_recruit += 3;

    var bestKey = 'empathy_story';
    var bestScore = -1;
    for (var i = 0; i < LANDING_STYLE_KEYS.length; i++) {
      var k = LANDING_STYLE_KEYS[i];
      if (scores[k] > bestScore) {
        bestScore = scores[k];
        bestKey = k;
      }
    }

    var reasons = {
      empathy_story: '불안·망설임이 큰 고객의 마음을 먼저 안심시키고 부담 없이 가이드를 신청하게 이끄는 구조가 가장 잘 맞아요.',
      authority_expert: '실력·객관적 근거와 체계적인 전문 시스템을 신뢰감 있게 검증받아야 하는 고객에게 가장 설득력이 높아요.',
      benefit_commerce: '핵심 혜택과 차별화 특장점을 직관적으로 보여줘 빠른 체험·신청 전환을 이끄는 데 가장 효과적이에요.',
      event_recruit: '참여 대상과 핵심 커리큘럼·특전을 한눈에 정리해 선착순 신청을 유도하는 모집 구조가 가장 잘 어울려요.'
    };
    return {
      key: bestKey,
      meta: LANDING_PERSUASION_STYLES[bestKey],
      reason: reasons[bestKey]
    };
  }

  // ★ V5.1-Step1 전 업종 중립 6대 캠페인 방향 (강사 편향 제거 · 센터/병원/매장/커머스/전문직/교육/모임 전 업종 공용)
  var CAMPAIGN_DIRECTION_CATEGORIES_6 = [
    { key: 'consult_inquiry', num: 1, label: '상담·진단·문의 접수', shortLabel: '상담·문의 접수', defaultGoal: '1:1 상담·진단 예약 및 문의 접수' },
    { key: 'store_visit', num: 2, label: '매장 방문·예약 신청', shortLabel: '매장 방문·예약', defaultGoal: '매장 방문 및 예약 확정' },
    { key: 'event_recruit', num: 3, label: '모임·설명회·이벤트 모집', shortLabel: '모임·이벤트 모집', defaultGoal: '행사·모임·설명회 참가 신청 완료' },
    { key: 'coupon_trial', num: 4, label: '쿠폰·무료체험 혜택 제공', shortLabel: '쿠폰·무료체험', defaultGoal: '혜택·쿠폰 수령 후 첫 체험 및 방문 전환' },
    { key: 'product_preorder', num: 5, label: '상품·서비스 판매·사전예약', shortLabel: '상품 판매·사전예약', defaultGoal: '상품 구매·사전예약 및 주문 전환' },
    { key: 'info_series', num: 6, label: '유용한 정보·체크리스트·소식 발송', shortLabel: '정보·체크리스트', defaultGoal: '핵심 자료 수령 후 지속 신뢰·상담 연결' }
  ];

  function getDirectionCategory6Meta(catKey) {
    var k = String(catKey || '').trim().toLowerCase();
    for (var i = 0; i < CAMPAIGN_DIRECTION_CATEGORIES_6.length; i++) {
      if (CAMPAIGN_DIRECTION_CATEGORIES_6[i].key === k) return CAMPAIGN_DIRECTION_CATEGORIES_6[i];
    }
    return CAMPAIGN_DIRECTION_CATEGORIES_6[0];
  }

  function detectCampaignDirectionCategory6(text, sectorId) {
    var t = String(text || '');
    var sec = String(sectorId || '');
    var scores = {
      consult_inquiry: 0,
      store_visit: 0,
      event_recruit: 0,
      coupon_trial: 0,
      product_preorder: 0,
      info_series: 0
    };
    if (/상담|진단|문의|견적|검진|초진|전원|재상담|컨설팅|세무|법무|회계|노무|병원|치과|한의원|클리닉|발달|ABA|치료|심리|인테리어/.test(t)) scores.consult_inquiry += 4;
    if (/방문\s*예약|매장\s*방문|오프라인\s*매장|가게|식당|카페|베이커리|미용실|헤어|네일|에스테틱|필라테스|요가|PT|헬스|예약\s*신청|방문\s*유도/.test(t)) scores.store_visit += 4;
    if (/설명회|세미나|웨비나|모임|동호회|커뮤니티|간담회|오픈\s*클래스|원데이|챌린지|체험단|이벤트\s*모집|참가자\s*모집|선착순\s*모집|집회|행사|초대/.test(t)) scores.event_recruit += 5;
    if (/쿠폰|할인권|무료\s*체험|체험권|첫\s*방문\s*혜택|샘플|증정|1\+1|특가\s*혜택|할인\s*혜택|우대권/.test(t)) scores.coupon_trial += 5;
    if (/판매|사전\s*예약|사전예약|공구|공동구매|쇼핑몰|신상|주문|배송|산지\s*직송|과일|식품|패키지\s*구매|출시|론칭|커머스|제품/.test(t)) scores.product_preorder += 4;
    if (/체크리스트|자료집|유용한\s*정보|꿀팁|소식|칼럼|리포트|정기\s*안내|팁\s*발송/.test(t)) scores.info_series += 6;
    if (/가이드|PDF|관찰\s*가이드/.test(t)) scores.info_series += 4;

    if (sec === 'professional') scores.consult_inquiry += 2;
    else if (sec === 'local_store') scores.store_visit += 2;
    else if (sec === 'community') scores.event_recruit += 2;
    else if (sec === 'ecommerce') scores.product_preorder += 2;

    var bestKey = 'consult_inquiry';
    var bestScore = -1;
    for (var i = 0; i < CAMPAIGN_DIRECTION_CATEGORIES_6.length; i++) {
      var k = CAMPAIGN_DIRECTION_CATEGORIES_6[i].key;
      if (scores[k] > bestScore) {
        bestScore = scores[k];
        bestKey = k;
      }
    }
    return getDirectionCategory6Meta(bestKey);
  }

  function extractConversionGoalLocal(rawText, cat6Meta, subLabel) {
    var t = String(rawText || '').replace(/\s+/g, ' ').trim();
    var meta = cat6Meta || CAMPAIGN_DIRECTION_CATEGORIES_6[0];
    var biz = toCleanDisplayText(subLabel, '');
    if (/견적/.test(t)) return '맞춤 견적 문의 접수 및 상담·계약 연결';
    if (/전원|타\s*기관|정밀\s*진단/.test(t)) return '1:1 정밀 진단 및 방문 상담 예약';
    if (/상담\s*예약|상담\s*문의|상담\s*연결|상담받|무료\s*상담/.test(t)) return '1:1 맞춤 상담 예약 확정';
    if (/방문\s*예약|매장\s*방문|첫\s*방문|내원|재방문/.test(t)) return '매장·현장 방문 예약 및 이용 전환';
    if (/설명회|세미나|간담회|모임|행사|클래스|챌린지/.test(t)) return '모임·행사 참가 신청 및 당일 참석 유도';
    if (/쿠폰|무료\s*체험|체험권|체험\s*신청/.test(t)) return '혜택·체험 신청 후 실제 방문 및 본 서비스 전환';
    if (/사전\s*예약|사전예약|구매|주문|판매|공구|재구매/.test(t)) return '상품 사전예약·구매 및 단골 재주문 전환';
    if (/가이드|체크리스트|자료|소식|관찰\s*가이드/.test(t)) return '핵심 자료 수령 후 자연스러운 상담·방문 연결';
    return biz ? (biz + ' ' + meta.defaultGoal) : meta.defaultGoal;
  }

  function stripPhaseACopywritingQuestions(str) {
    var s = stripPhaseAFlowMentions(str);
    if (!s) return '';
    // 지엽적 카피라이팅·디자인·4대 스타일 질문 문장 제거 (전문가가 2단계에서 직접 수행)
    var sentences = s.split(/(?<=[.!?])\s+/);
    var forbiddenRe = /(?:헤드카피|카피\s*후보|후보\s*3가지|신청\s*버튼\s*문구|버튼\s*문구|안심\s*약속\s*위치|섹션\s*위치|4대\s*랜딩|랜딩\s*스타일|공감·스토리형|권위·전문가형|혜택·상품판매형|이벤트·모집형|질문형으로\s*갈까요|공감형으로\s*갈까요)/;
    var kept = sentences.filter(function (sent) { return !forbiddenRe.test(sent); });
    return kept.join(' ').replace(/\s{2,}/g, ' ').trim();
  }

  function stripPhaseAFlowMentions(str) {
    var s = CONSULT.cleanPartnerText(String(str == null ? '' : str));
    if (!s) return '';
    // Phase A(방향 잡기) 응답에 카톡 흐름·알림톡 여정·후속 발송·4대 스타일 카드 문구가 섞이지 않도록 정제
    s = s
      .replace(/알림톡\s*여정/g, '캠페인 방향')
      .replace(/카톡\s*흐름/g, '캠페인 구성')
      .replace(/고마워톡\s*자동\s*시리즈로\s*이어주는/g, '핵심 메시지로 담아내는')
      .replace(/후속\s*(?:카톡|자동)?\s*시리즈/g, '핵심 안내 구성')
      .replace(/즉시\s*(?:오는\s*)?첫\s*알림톡/g, '핵심 신청 안내')
      .replace(/며칠\s*뒤\s*자동\s*(?:시리즈|발송|카톡)?/g, '단계별 핵심 안내')
      .replace(/알림톡/g, '안내 메시지')
      .replace(/추천\s*랜딩\s*스타일/g, '핵심 방향')
      .replace(/4대\s*랜딩\s*(?:설득\s*)?스타일/g, '캠페인 방향')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return s;
  }

  function buildPhaseADiscoveryQuestions(ctx) {
    ctx = ctx || {};
    // ★ V5.1-Step1 마지막 턴(7회차, 잔여 0회)에서는 추가 질문(물음표) 및 칩을 절대 출력하지 않음!
    if (ctx.isFinalTurn) {
      return {
        followUpQuestion: '',
        quickReplies: []
      };
    }

    var cat = toCleanDisplayText(ctx.refinedCategory, '우리 사업장');
    var cat6 = ctx.category6Meta || detectCampaignDirectionCategory6(
      [ctx.rawText, cat, ctx.targetAudience, ctx.coreOffer, ctx.conversionGoal].filter(Boolean).join(' '),
      ctx.sectorId
    );
    var hasTarget = !!(toCleanDisplayText(ctx.targetPainPoint, '') || (toCleanDisplayText(ctx.targetAudience, '').length >= 8 && !/핵심 관심 고객$/.test(String(ctx.targetAudience || ''))));
    var hasOffer = !!toCleanDisplayText(ctx.coreOffer, '');
    var hasGoal = !!toCleanDisplayText(ctx.conversionGoal, '');

    // 1) 짧은 업종·소개만 입력된 경우: 전 업종 중립 단일 질문 (1턴 1결정)
    if (ctx.needsTopicFollowUp) {
      if (/발달|ABA|언어|치료|심리|상담/.test(cat)) {
        return {
          followUpQuestion: '이번에 가장 먼저 도와드리고 싶은 타깃 고객은 어떤 분들인가요?',
          quickReplies: [
            '시작을 망설이는 영유아·초기 상담 고객',
            '다른 곳과 비교·검증 중인 재상담 고객',
            '무료 점검·설명회 참여 희망 고객'
          ]
        };
      }
      if (/병원|치과|한의원|클리닉|도수|재활/.test(cat)) {
        return {
          followUpQuestion: '이번에 가장 먼저 만나고 싶은 고객층은 어떤 분들인가요?',
          quickReplies: [
            '처음 방문·검진을 고민하는 신규 고객',
            '증상·원인 정밀 상담이 필요한 고객',
            '첫 방문 우대·체험 혜택 관심 고객'
          ]
        };
      }
      if (/카페|식당|매장|베이커리|미용|네일|필라테스|요가|PT|헬스/.test(cat)) {
        return {
          followUpQuestion: '이번 캠페인으로 어떤 고객을 가장 먼저 불러모으고 싶으신가요?',
          quickReplies: [
            '첫 방문·무료체험에 관심 있는 신규 고객',
            '재방문 혜택을 받을 기존 단골 고객',
            '시즌 신메뉴·특별 이벤트 관심 고객'
          ]
        };
      }
      if (/쇼핑몰|과일|식품|농산물|커머스|제품|상품/.test(cat)) {
        return {
          followUpQuestion: '이번에 어떤 고객에게 어떤 상품이나 혜택을 알리고 싶으신가요?',
          quickReplies: [
            '신상품·산지직송 사전예약 관심 고객',
            '첫 구매 할인·체험 혜택 대상 고객',
            '기존 구매 고객 재주문 안내'
          ]
        };
      }
      return {
        followUpQuestion: '이번 캠페인으로 가장 먼저 알리고 싶은 대상과 핵심 제안은 무엇인가요?',
        quickReplies: [
          '상담·진단·문의를 받고 싶어요',
          '매장 방문·예약이나 쿠폰 혜택을 알리고 싶어요',
          '모임·행사 모집이나 상품 판매를 알리고 싶어요'
        ]
      };
    }

    // 2) 수정 요청 직후: 딱 1개 확인 질문 + 즉시 이동 확정 칩
    if (ctx.isRevision) {
      return {
        followUpQuestion: '수정해 드린 3가지 핵심 방향(대상 · 제안 · 최종 목표)이 의도하신 대로 맞으실까요?',
        quickReplies: [
          '네, 이 방향이 맞아요',
          '타깃 고객이나 제안을 조금 더 다듬고 싶어요'
        ]
      };
    }

    // 3) 타깃 고객 · 핵심 제안 · 최종 목표 중 부족한 1가지만 집중 확인 (1턴 1결정 · 4대 스타일/카피 질문 0건)
    if (!hasTarget) {
      return {
        followUpQuestion: '이 제안을 가장 반길 핵심 고객층(상황이나 고민)을 한 가지로 좁히면 누구일까요?',
        quickReplies: [
          '처음 접해보는 신규 관심 고객',
          '이미 비교·검토 중인 적극 고객',
          '네, 이 방향이 맞아요'
        ]
      };
    }
    if (!hasOffer) {
      return {
        followUpQuestion: '고객이 부담 없이 신청하도록 건넬 핵심 제안(혜택·상담·예약·자료·상품 등)은 무엇인가요?',
        quickReplies: [
          '무료 상담·진단 또는 견적 안내',
          '첫 방문·무료체험·쿠폰 혜택 제공',
          '유용한 자료·체크리스트 또는 행사 참여'
        ]
      };
    }
    if (!hasGoal) {
      return {
        followUpQuestion: '신청을 받은 뒤 최종적으로 고객이 어떤 행동(방문, 상담 예약, 구매, 참여 등)까지 이어지길 바라시나요?',
        quickReplies: [
          '1:1 상담·방문 예약 확정',
          '쿠폰·체험 사용 또는 상품 구매',
          '네, 이 방향이 맞아요'
        ]
      };
    }

    // 4) 3대 팩트가 모두 선명히 정리된 경우: 깔끔한 단일 방향 확인 질문 + 즉시 이동 확정 칩!
    var goalChip = (cat6 && cat6.key === 'store_visit')
      ? '방문 예약 조건·혜택을 더 구체화하고 싶어요'
      : (cat6 && cat6.key === 'product_preorder')
        ? '상품 구성·가격 혜택을 더 강조하고 싶어요'
        : (cat6 && cat6.key === 'event_recruit')
          ? '모임 일정·참여 대상을 조금 더 수정할게요'
          : '대상이나 제안을 한 가지 더 보완할게요';

    return {
      followUpQuestion: '위 3가지 핵심 방향(대상 · 제안 · 최종 목표)이 파트너님 의도와 맞으실까요?',
      quickReplies: [
        '네, 이 방향이 맞아요',
        goalChip
      ]
    };
  }

  // V4.6.2 Signal vs. Noise 4대 본질(세부 업종 · 핵심 타깃 고민 · 핵심 제안 가치 · 핵심 소재/회차) 로컬 정밀 추출기
  function extractCampaignEssenceLocal(rawText, det, fallbackTopic) {
    var cleanedNoise = stripBackgroundNoiseForParsing(rawText);
    var cleaned = CONSULT.cleanSpeechFillers(cleanedNoise) || cleanedNoise;
    var sentences = splitSentencesSafe(cleanedNoise);
    var refinedCategory = (det && det.subIndustry) ? det.subIndustry : '';
    if (!refinedCategory) {
      var parsedLbl = CONSULT.sanitizeSubIndustryLabel(cleaned, det ? det.sectorId : 'other');
      refinedCategory = (parsedLbl && parsedLbl.cleanLabel) ? parsedLbl.cleanLabel : '맞춤 캠페인';
    }

    // 1) 핵심 소재·회차 키워드(keyPillars) 추출: 괄호 안 쉼표/중점 나열 소재 및 회차·가이드 명칭 포착
    var keyPillars = [];
    var pushPillar = function (item) {
      var v = balanceAndCleanParens(String(item || '')
        .replace(/^['"‘’“”「」·\-•\s]+|['"‘’“”「」·\-•\s]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim());
      if (!v || v.length < 2 || v.length > 32) return;
      if (/^(?:홈페이지|웹사이트|사이트|그룹|참고|예시|기타|등)$/.test(v)) return;
      if (keyPillars.indexOf(v) === -1) keyPillars.push(v);
    };

    var parenRe = /\(([^()]{4,180})\)/g;
    var pm;
    while ((pm = parenRe.exec(cleanedNoise)) !== null) {
      var inner = pm[1].trim();
      if (/[,·/、]/.test(inner)) {
        var parts = inner.split(/\s*[,·/、]\s*/).filter(Boolean);
        if (parts.length >= 2) {
          parts.forEach(pushPillar);
        }
      }
    }

    // 2) 회차·시리즈·가이드 핵심 자산명 추출 (예: "발달관찰가이드 1-1~1-5회차")
    var offerAsset = '';
    var assetMatch = cleanedNoise.match(/([가-힣A-Za-z0-9]{2,20}(?:관찰\s*가이드|가이드|체크리스트|워크북|커리큘럼|프로그램|코칭|체험단|체험|클래스|특강|설명회|레벨테스트|세미나|리포트|진단|상담|견적서|견적|검진|접종|키트|시리즈)(?:\s*\d+(?:-\d+)?\s*[~～-]\s*\d+(?:-\d+)?\s*회차)?)/);
    if (assetMatch && assetMatch[1]) {
      offerAsset = balanceAndCleanParens(assetMatch[1].replace(/\s+/g, ' ').trim());
    }

    // 3) 핵심 타깃과 진짜 고민(targetPainPoint) 추출
    var targetPainPoint = '';
    var targetGroupShort = '';
    for (var i = 0; i < sentences.length; i++) {
      var sent = sentences[i];
      if (/(?:타깃은|타겟은|대상은|핵심\s*타깃|핵심\s*고객|고객층은)/.test(sent)) {
        targetPainPoint = sent
          .replace(/^.*?(?:타깃은|타겟은|대상은|핵심\s*타깃은|핵심\s*고객은|고객층은)\s*/, '')
          .replace(/\s*(?:이에요|예요|입니다|분들이에요|분들입니다)\.?$/, '')
          .trim();
        break;
      }
    }
    if (!targetPainPoint) {
      var bestPainCand = '';
      for (var j = 0; j < sentences.length; j++) {
        var sj = sentences[j];
        if (!/(?:고민|걱정|막막|기다리|망설|불안|힘들|어려|늦거나|아파|뻐근|부족)/.test(sj) || /기획하고\s*싶|녹여\s*주/.test(sj)) continue;
        var strippedJ = stripOrgDirectorPreamble(sj)
          .replace(/\s*(?:이에요|예요|입니다)\.?$/, '')
          .replace(/(?:안내하고\s*싶어요|제안하고\s*싶어요|신청받고\s*싶어요|알리고\s*싶어요)\.?$/, '')
          .trim();
        // 실제 고객 고민(말이 늦/기다리/막막/불안/걱정)이 담긴 문장을 기관·직함 소개 문장보다 최우선 선택
        var isRichPain = /(?:말이\s*늦|발달이\s*걱정|진단\s*예약|기다리|막막|불안|망설|아파|뻐근|힘들|어려)/.test(strippedJ);
        var isIntroSentence = /(?:연구소장|원장님|BCBA|QBA|KBA|대상$)/.test(sj) && !isRichPain;
        if (isRichPain) {
          targetPainPoint = strippedJ;
          break;
        }
        if (!isIntroSentence && !bestPainCand) bestPainCand = strippedJ;
        else if (!bestPainCand) bestPainCand = strippedJ;
      }
      if (!targetPainPoint && bestPainCand) targetPainPoint = bestPainCand;
    }
    if (targetPainPoint) {
      // 문장 안에 "~께 ~를 안내하고 싶어요" 같은 오퍼 후반부가 붙어 있으면 타깃 고민 앞부분만 깔끔히 절단
      targetPainPoint = targetPainPoint.replace(/\s*부모님께\s+.+$/, ' 부모님').replace(/\s*분들께\s+.+$/, ' 분들').replace(/\s*고객께\s+.+$/, ' 고객');
    }
    if (targetPainPoint) {
      targetPainPoint = balanceAndCleanParens(targetPainPoint);
      var tgM = targetPainPoint.match(/((?:영유아|유아|초등|중등|고등|신혼|예비|3040|2030|직장인|초보|신규|기존)?\s*(?:부모님|학부모|직장인|창업자|초등학생|중학생|고등학생|수험생|\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8|어머니|환자분|수강생|고객님|여성|남성|시니어|청년))$/);
      if (tgM && tgM[1]) targetGroupShort = tgM[1].replace(/\s+/g, ' ').trim();
    }
    if (!targetGroupShort) {
      var dM = cleanedNoise.match(/((?:영유아|유아|초등|중등|고등|신혼|예비|3040|2030|직장인|초보|신규|기존)?\s*(?:부모님|학부모|직장인|수강생|환자|고객님|회원|어머니))\s*대상/);
      if (dM && dM[1]) {
        targetGroupShort = balanceAndCleanParens(dM[1].replace(/\s+/g, ' ').trim());
      }
    }

    // 4) 핵심 제안 가치(coreOffer) 합성 (URL/원장님 직함 노이즈 철저 분리 · 어절 절단 0%)
    var coreOffer = '';
    if (offerAsset && (targetGroupShort || keyPillars.length >= 2)) {
      var tailValue = '';
      if (keyPillars.length >= 2) {
        var actionPillars = keyPillars.filter(function (p) { return /코칭|교육|상담|가이드|체크|진단|체험|근거/.test(p); });
        var pickedVal = (actionPillars.length ? actionPillars : keyPillars.slice(-2)).slice(0, 2).join('·');
        if (pickedVal && offerAsset.indexOf(pickedVal) === -1) tailValue = ' 및 ' + pickedVal + ' 연결';
      }
      var prefixTarget = targetGroupShort ? (trimPhraseClean(targetGroupShort, 16) + ' 맞춤 ') : '';
      coreOffer = balanceAndCleanParens(prefixTarget + offerAsset + tailValue);
    } else if (fallbackTopic) {
      coreOffer = balanceAndCleanParens(fallbackTopic);
    } else if (offerAsset) {
      coreOffer = offerAsset;
    }

    // 5) V4.9.1 Phase A 핵심 이해 브리핑(consultingReply) — 카톡 흐름/알림톡 언급 0건, 타깃 고민·핵심 컨셉·소재(keyPillars) 중심!
    var flowPreview = '';
    var consultingReply = '';
    var shortAsset = trimPhraseClean(offerAsset || coreOffer || refinedCategory, 24);
    var shortTarget = trimPhraseClean(targetGroupShort || '관심 고객', 14);
    var shortPain = targetPainPoint ? condensePainPointForSummary(targetPainPoint, 42) : '';
    var targetAudience = targetPainPoint
      ? targetPainPoint
      : (targetGroupShort ? (refinedCategory + ' 관련 고민이 있는 ' + targetGroupShort) : (refinedCategory + ' 핵심 관심 고객'));
    var conceptSummary = coreOffer || offerAsset || fallbackTopic || (refinedCategory + ' 핵심 가치 제안');

    if (keyPillars.length >= 2) {
      var pGroup1 = keyPillars.slice(0, Math.min(3, keyPillars.length - 1)).join('·');
      var pGroup2 = keyPillars.slice(Math.min(3, keyPillars.length - 1), 6).join(' · ');
      var painLead = shortPain
        ? ('**' + shortPain + '**의 마음을 먼저 정확히 짚어 안심시켜 드리는 게 이번 캠페인의 핵심이에요! ')
        : ('**' + refinedCategory + '** 고객의 실제 고민에 먼저 공감하며 신뢰를 쌓는 구성이 핵심이에요! ');
      consultingReply = painLead +
        '**' + shortAsset + '**을(를) 중심 오퍼로 세우고, **' +
        pGroup1 + (pGroup2 ? (' · ' + pGroup2) : '') + '** 핵심 맥락을 랜딩페이지의 설득 흐름에 자연스럽게 녹여내면 첫인상부터 신뢰가 확 살아나요.';
    } else if (coreOffer && targetPainPoint) {
      consultingReply = '**' + shortPain + '**의 고민에 정확히 공감하면서 **' + trimPhraseClean(coreOffer, 30) + '**로 부담 없이 첫 접점을 여는 방향이 아주 좋아요! ' +
        '타깃 고객·제안·최종 목표 3가지를 깔끔하게 정리해 두었어요.';
    }

    return {
      noiseCleaned: cleanedNoise,
      refinedCategory: refinedCategory,
      targetAudience: CONSULT.cleanPartnerText(targetAudience),
      targetPainPoint: targetPainPoint,
      targetGroupShort: targetGroupShort,
      coreOffer: coreOffer,
      conceptSummary: CONSULT.cleanPartnerText(conceptSummary),
      offerAsset: offerAsset,
      keyPillars: keyPillars.slice(0, 6),
      flowPreview: '',
      consultingReply: stripPhaseAFlowMentions(consultingReply)
    };
  }

  // V4.3~V4.9.1 스마트 비즈니스 의미 추출기 (Phase A 카톡 흐름·알림톡 전면 퇴출 · 타깃 고객/컨셉 중심)
  CONSULT.extractSmartBusinessProfile = function (rawText, det, cleanTopic, essence) {
    var noiseFree = stripBackgroundNoiseForParsing(rawText || '');
    var cleaned = CONSULT.cleanSpeechFillers(noiseFree) || noiseFree;
    var regionMatch = cleaned.match(/(용산|강남|서초|송파|마포|홍대|성수|여의도|분당|판교|일산|수원|용인|인천|청라|부천|안양|남양주|대전|대구|부산|광주|울산|세종|제주|청주|천안|창원|전주|포항|김해|양산|서울|경기)(?:구|시|동|역)?(?:에서|에|의|\s)/);
    var region = regionMatch ? regionMatch[1] : '';
    var isNationwide = /전국|어디서나|비대면|택배|온라인/.test(cleaned);
    var hasQuote = /견적서|견적|사양|비교/.test(cleaned);
    var isPc = /조립\s*PC|PC\s*조립|맞춤\s*PC|게이밍\s*PC|PC\s*견적|컴퓨터\s*조립|컴퓨터\s*견적/i.test(cleaned);

    var ess = essence || extractCampaignEssenceLocal(rawText, det, cleanTopic);
    var subLabel = (ess && ess.refinedCategory) || (det && det.subIndustry) || '';
    if (!subLabel) {
      var parsedLbl = CONSULT.sanitizeSubIndustryLabel(cleaned, det ? det.sectorId : 'other');
      subLabel = (parsedLbl && parsedLbl.cleanLabel) ? parsedLbl.cleanLabel : '맞춤 캠페인';
    }

    var gomawarSummary = '';
    var gomawarFollowUp = '';
    var needsTopicFollowUp = !cleanTopic;

    if (needsTopicFollowUp) {
      var shortBiz = subLabel.replace(/·클리닉$/, '').replace(/·컨설팅$/, '').trim() || '사업장';
      var askHint = /발달|ABA|언어|치료|심리/.test(subLabel)
        ? '어떤 부모님·아이의 어떤 고민을 가장 먼저 도와드리고 싶으신가요?'
        : (/병의원|치과|한의원/.test(subLabel)
          ? '어떤 고민을 가진 환자분들께 어떤 진료·상담 가치를 먼저 전하고 싶으신가요?'
          : (/학원|교육|공부방/.test(subLabel)
            ? '어떤 고민을 가진 학생·학부모님께 어떤 설명회·진단·특강을 제안하고 싶으신가요?'
            : (/세무|회계|법무|전문직/.test(subLabel)
              ? '어떤 고민을 가진 고객에게 어떤 전문 진단·상담 가치를 전하고 싶으신가요?'
              : '이번 캠페인으로 어떤 고객의 어떤 고민을 가장 먼저 돕고 싶으신가요?')));
      gomawarFollowUp = '**' + shortBiz + '**의 전문성이 잘 느껴지네요! ' + askHint;
      gomawarSummary = gomawarFollowUp;
    } else if (isPc && hasQuote) {
      var locPrefix = region ? (region + ' ') : '';
      var tgtText = isNationwide ? '전국 고객에게 맞춤 PC 견적 신청' : '고객에게 맞춤 PC 견적 신청';
      var sendText = /견적서/.test(cleaned) ? '투명한 사양·견적서 제안' : '맞춤 견적 제안';
      gomawarSummary = locPrefix + '조립 PC 전문점으로서 **' + tgtText + '**을 받고, 고객 용도에 딱 맞는 **' + sendText + '**으로 신뢰를 얻는 캠페인 방향이시군요!';
    } else if (hasQuote) {
      var qLoc = region ? (region + ' ') : '';
      var qTgt = isNationwide ? '전국 고객에게' : '관심 고객에게';
      gomawarSummary = qLoc + '**' + subLabel + '** 사업장으로서 ' + qTgt + ' **맞춤 견적 문의**를 받고, 투명한 기준과 전문성으로 신뢰를 주는 캠페인 방향이시군요!';
    } else if (ess && ess.targetPainPoint && ess.keyPillars && ess.keyPillars.length >= 2) {
      var pText = condensePainPointForSummary(ess.targetPainPoint, 42);
      var oText = trimPhraseClean(ess.offerAsset || ess.coreOffer || cleanTopic, 34);
      var oPart = pickKoreanParticle(oText, '을', '를');
      var kText = ess.keyPillars.slice(0, 4).join('·');
      gomawarSummary = '**' + pText + '**을 위해 **' + oText + '**' + oPart + ' 핵심 가치로 제안하고, ' + kText + ' 핵심 맥락을 설득력 있게 담아내는 캠페인 방향으로 정리했어요!';
    } else if (ess && ess.targetPainPoint) {
      var pText2 = condensePainPointForSummary(ess.targetPainPoint, 42);
      var oText2 = trimPhraseClean(ess.coreOffer || cleanTopic, 36);
      var oPart2 = pickKoreanParticle(oText2, '을', '를');
      gomawarSummary = '**' + pText2 + '**의 고민에 깊이 공감하며 **' + oText2 + '**' + oPart2 + ' 핵심 가치로 제안하는 캠페인 방향으로 정리했어요!';
    } else {
      var sLoc = region ? (region + ' ') : '';
      var shortTopicClean = trimPhraseClean(cleanTopic, 40);
      var sPart = pickKoreanParticle(shortTopicClean, '을', '를');
      gomawarSummary = sLoc + '**' + subLabel + '**의 강점을 살려 **' + shortTopicClean + '**' + sPart + ' 핵심 가치로 제안하는 캠페인 방향으로 정리했어요!';
    }

    return {
      cleanedSpeech: cleaned,
      region: region,
      isNationwide: isNationwide,
      hasQuote: hasQuote,
      isPc: isPc,
      badgeLabel: subLabel,
      refinedCategory: subLabel,
      targetAudience: ess ? ess.targetAudience : '',
      targetPainPoint: ess ? ess.targetPainPoint : '',
      coreOffer: ess ? (ess.coreOffer || cleanTopic) : cleanTopic,
      conceptSummary: ess ? (ess.conceptSummary || ess.coreOffer || cleanTopic) : cleanTopic,
      keyPillars: ess ? ess.keyPillars : [],
      needsTopicFollowUp: needsTopicFollowUp,
      gomawarSummary: stripPhaseAFlowMentions(gomawarSummary),
      gomawarFollowUp: stripPhaseAFlowMentions(gomawarFollowUp)
    };
  };

  CONSULT.extractCampaignTopic = function (rawText) {
    var noiseFree = stripBackgroundNoiseForParsing(rawText == null ? '' : rawText);
    var t = CONSULT.cleanSpeechFillers(noiseFree);
    if (!t) return { topic: '', hasTopic: false };
    // ★ V4.9.1: 기관명·성함·직함·자격증만 나열한 짧은 자기소개 입력은 성급히 결론짓지 않고 되묻기(hasTopic:false)로 유도!
    var hasCampaignIntentWord = /(?:신청|모집|안내|상담|가이드|체험|할인|쿠폰|이벤트|특강|설명회|세미나|견적|진단|검진|코칭|시리즈|홍보|알리|고민|부모|학부모|고객|환자|수강생|학생|직장인|타깃|타겟|랜딩|캠페인|기획|만들|받고|보내|유치|방문|예약|판매|공구|챌린지)/.test(t);
    var looksLikeCredentialIntro = /(?:연구소|센터|클리닉|병원|의원|한의원|학원|스튜디오|공방|사무소|대표|원장|소장|연구소장|강사|교수|선생님|분석가|전문가|BCBA|QBA|KBA|자격|박사|석사)/i.test(t);
    if (!hasCampaignIntentWord && looksLikeCredentialIntro && t.length <= 90) {
      return { topic: '', hasTopic: false };
    }
    // PC 조립·견적 발화 전용 클린 토픽 재작성 (원문 잘림/추임새 잔류 0%)
    if (/조립\s*PC|PC\s*조립|맞춤\s*PC|PC\s*견적|컴퓨터\s*조립|컴퓨터\s*견적/i.test(t) && /견적|문의|신청|상담|발송|보내/.test(t)) {
      var pcScope = /전국|어디서나/.test(t) ? '전국 ' : '';
      var pcLoc = /용산/.test(t) ? '용산 전문가 ' : '';
      return { topic: pcLoc + pcScope + '맞춤 조립 PC 견적 신청 및 견적서 자동 안내', hasTopic: true };
    }
    // 1) 다문장·구조화 기획 입력(타깃 + 가이드/체험/코칭/시리즈 등 본질 소재 포함)은 기관/원장님 직함 소개를 건너뛰고 핵심 제안 가치를 직접 합성
    var sentences = splitSentencesSafe(t);
    var detPreview = detectSectorFromBrainDump(t);
    var essPreview = extractCampaignEssenceLocal(rawText, detPreview, '');
    if (essPreview.offerAsset && (sentences.length >= 2 || essPreview.keyPillars.length >= 2 || /원장님?|\uB300\uD45C\uB2D8?/.test(noiseFree))) {
      var synthesized = essPreview.coreOffer || essPreview.offerAsset;
      if (synthesized && synthesized.length >= 4) {
        return { topic: tFirst(CONSULT.cleanPartnerText(balanceAndCleanParens(synthesized)), 80), hasTopic: true };
      }
    }
    for (var i = 0; i < sentences.length; i++) {
      var preCleaned = stripOrgDirectorPreamble(sentences[i]);
      var s = stripColloquialSentence(preCleaned);
      s = balanceAndCleanParens(s);
      if (!s) continue;
      var core = s.replace(/[^가-힣A-Za-z0-9\s]/g, ' ').split(/\s+/).filter(function (w) {
        if (!w || COLLOQ_STOP_RE.test(w)) return false;
        var bare = w.replace(/(?:으로|로|에서)$/, '').replace(/(?:은|는|이|가|도|을|를)$/, '');
        return !COLLOQ_IDENT_RE.test(bare);
      });
      if (core.join('').length < 2) continue;
      if (/(?:예약|접수|신청|모집)$/.test(s)) s += ' 및 안내';
      else if (!/(?:안내|이벤트|행사|상담|체험|특강|설명회|할인|오픈|캠페인|소식|가이드|진단|검진|접종|발송|시리즈|코칭|교육)$/.test(s)) s += ' 안내';
      return { topic: tFirst(CONSULT.cleanPartnerText(balanceAndCleanParens(s)), 80), hasTopic: true };
    }
    return { topic: '', hasTopic: false };
  };

  // ★ V4.6 매뉴얼 기반 진짜 AI 컨설팅 대화 — 파트너 의도·톤앤매너 감지기 & 고마워톡 5대 무기 역제안 생성기
  function detectToneDirective(text) {
    var s = String(text || '').trim();
    if (!s) return null;
    if (/유쾌|재밌|재미|웃|위트|밸런스|테스트|퀴즈|MBTI|밈|유머|가볍고|신나|재치|펀|fun/i.test(s)) {
      return { key: 'fun', label: '유쾌·위트형' };
    }
    if (/감성|따뜻|스토리|진심|공감|부드럽|힐링|위로/.test(s)) {
      return { key: 'warm', label: '감성·공감형' };
    }
    if (/혜택|할인|쿠폰|특가|이벤트|선착순|파격|전환|매출|프로모션/.test(s)) {
      return { key: 'benefit', label: '혜택·전환형' };
    }
    if (/전문|신뢰|프리미엄|고급|진지|권위|체계|데이터/.test(s)) {
      return { key: 'pro', label: '전문·신뢰형' };
    }
    if (/심플|간단|짧게|핵심만|담백|깔끔/.test(s)) {
      return { key: 'simple', label: '심플·직관형' };
    }
    return null;
  }

  function buildManualConsultingProposal(tone, subLabel, cleanTopic, rawRevise, prevBriefing) {
    var baseSub = toCleanDisplayText(subLabel, '우리 사업장');
    var baseTopic = toCleanDisplayText(cleanTopic || (prevBriefing && prevBriefing.cleanTopic), baseSub + ' 맞춤 안내');
    var reviseClean = toCleanDisplayText(rawRevise, '');
    var shortBiz = tFirst(baseSub, 14);
    var shortTopic = tFirst(baseTopic, 26);

    if (tone && tone.key === 'fun') {
      var isOfficeOrBody = /직장인|거북목|도수|한의원|병원|클리닉|필라테스|요가|PT|헬스|운동|체형|자세/.test(baseSub + ' ' + baseTopic + ' ' + reviseClean);
      var q2Idea = isOfficeOrBody
        ? "오후 3시 내 거북목·컨디션 각도 테스트 — '이미 모니터 속으로 들어감' / '슬슬 뻐근한 주의 단계' / '아직은 꼿꼿한 바른 자세파'"
        : ("10초 취향 밸런스 테스트! — '빠르게 핵심만 쏙쏙파' / '재미있게 하나씩 구경파' / '바로 체험·혜택 직진파'");
      var d1Idea = isOfficeOrBody
        ? '책상 앞 1분 스트레칭 짤막 가이드 & 웃음 포인트 카드'
        : (shortBiz + '에서 가장 많이 웃고 공감한 1분 꿀팁 짤막 가이드');
      var consultingReply = isOfficeOrBody
        ? ('좋아요 파트너님! 딱딱한 홍보 대신 고객분들이 피식 웃으며 빠져들 수 있게 **\'오후 3시 내 거북목·컨디션 각도 테스트\' 같은 유쾌한 10초 자가진단**으로 첫 화면을 열고, **책상 앞 1분 스트레칭 짤막 가이드**로 가볍게 참여 장벽을 낮추는 유쾌한 컨셉은 어떠세요?')
        : ('좋아요 파트너님! 고객분들이 피식 웃으며 부담 없이 참여할 수 있게 **\'10초 자가진단·밸런스 게임\'**으로 첫 화면을 열고, **1분 꿀팁 짤막 가이드**와 참여 특전으로 흥미를 끌어올리는 유쾌한 컨셉은 어떠세요?');
      var revisedTopic = isOfficeOrBody
        ? ('피식 웃으며 참여하는 ' + shortBiz + ' 10초 자가진단 & 1분 꿀팁 캠페인')
        : ('피식 웃으며 참여하는 ' + shortBiz + ' 10초 밸런스 테스트 & 맞춤 추천 캠페인');
      return {
        toneStyle: tone.label,
        recommendedLandingStyle: 'event_recruit',
        campaignConcept: '유쾌한 10초 자가진단·밸런스 게임 참여형 컨셉',
        consultingReply: consultingReply,
        gomawarSummary: '**' + shortBiz + '**의 딱딱한 홍보 대신 **재미있는 10초 자가진단·밸런스 테스트**로 참여 장벽을 확 낮추고, **1분 꿀팁 짤막 가이드**로 가볍게 호감을 쌓는 유쾌한 컨셉으로 방향을 바꿨어요!',
        cleanTopic: revisedTopic,
        flowPreview: '',
        drafts: {
          1: revisedTopic,
          2: q2Idea,
          3: '참여 완료! 선택하신 자가진단 답변이 정상 접수되었어요. 내 유형별 맞춤 결과 안내와 이용 방법 링크를 첫 알림톡으로 바로 확인해 보세요.',
          4: '1일 뒤 ' + d1Idea + '를 보내고, 3일 뒤 실제 참여자 생생 후기와 채널 친구 전용 깜짝 혜택을 자동 발송합니다.'
        }
      };
    }

    if (tone && tone.key === 'warm') {
      var warmReply = '따뜻한 공감이 느껴지는 방향 정말 좋아요! **랜딩 첫 화면을 진심 어린 고민 공감 질문**으로 열고, 고객의 불안한 마음을 안심시킨 뒤 **일상 실천 가이드와 따뜻한 1:1 안내**로 자연스럽게 이어지는 공감·스토리 컨셉은 어떠세요?';
      var warmTopic = shortBiz + ' 진심 공감 스토리 & 1:1 따뜻한 맞춤 안내';
      return {
        toneStyle: tone.label,
        recommendedLandingStyle: 'empathy_story',
        campaignConcept: '진심 공감 스토리텔링 & 부담 없는 1:1 안내 컨셉',
        consultingReply: warmReply,
        gomawarSummary: '**' + shortBiz + '**만의 따뜻한 시선으로 고객 고민에 먼저 공감하고, **안심 브릿지와 일상 실천 가이드**로 부담 없이 마음을 여는 감성·공감 방향으로 다시 정리했어요!',
        cleanTopic: warmTopic,
        flowPreview: '',
        drafts: {
          1: warmTopic,
          2: "요즘 가장 마음이 쓰이는 고민을 편하게 골라주세요 — '처음이라 차근차근 알고 싶어요' / '내 상황에 맞는 이야기가 궁금해요' / '부담 없이 상담받아 보고 싶어요'",
          3: '신청이 따뜻하게 접수되었습니다. 선택하신 고민에 맞춘 안내 순서와 기본 이용 가이드를 첫 알림톡으로 바로 전해드릴게요.',
          4: '1일 뒤 실제 고객의 따뜻한 변화 스토리를 전해드리고, 3일 뒤 편하게 방문·상담하실 수 있는 맞춤 초대 안내를 자동 발송합니다.'
        }
      };
    }

    if (tone && tone.key === 'benefit') {
      var benReply = '전환을 확 끌어올리는 혜택 강조형으로 바꿔볼게요! **랜딩 최상단에 핵심 혜택과 차별화 특장점 3가지**를 선명하게 보여주고, 실제 변화·만족 포인트와 **신청자 전용 한정 혜택**으로 빠른 결정을 이끄는 구성은 어떠세요?';
      var benTopic = shortBiz + ' 신청자 전용 특별 혜택 & 선착순 모집';
      return {
        toneStyle: tone.label,
        recommendedLandingStyle: 'benefit_commerce',
        campaignConcept: '핵심 혜택·특장점 강조 & 한정 특전 즉시 전환 컨셉',
        consultingReply: benReply,
        gomawarSummary: '**' + shortBiz + '** 신청페이지에서 확실한 참여 혜택과 차별화 특장점을 직관적으로 제시해 빠른 체험·신청 전환을 끌어올리는 방향으로 재설계했어요!',
        cleanTopic: benTopic,
        flowPreview: '',
        drafts: {
          1: benTopic,
          2: "가장 받고 싶은 혜택을 선택해 주세요 — '첫 방문 특별 우대' / '맞춤 상담·체험 우선권' / '이달 한정 패키지 혜택'",
          3: '신청이 정상 접수되었습니다. 접수 내역 확인과 이용 절차 안내를 첫 알림톡으로 1초 만에 보내드릴게요.',
          4: '1일 뒤 채널 친구 전용 특별 혜택 안내를 보내고, 3일 뒤 실제 이용 후기와 마감 임박 리마인드 광고를 자동 발송합니다.'
        }
      };
    }

    if (tone && tone.key === 'pro') {
      var proReply = '전문성과 신뢰감이 돋보이는 구성으로 다듬어 볼게요! **고객이 겪는 문제의 구조적 원인을 정밀하게 진단**하고, **차별화된 3단계 전문 시스템과 검증된 근거·원칙**을 선명하게 보여줘 1:1 정밀 상담으로 이끄는 권위·전문가 컨셉은 어떠세요?';
      var proTopic = shortBiz + ' 전문가 진단 & 맞춤형 1:1 컨설팅 신청';
      return {
        toneStyle: tone.label,
        recommendedLandingStyle: 'authority_expert',
        campaignConcept: '정밀 문제 진단 · 3단계 전문 시스템 & 검증 근거 중심 신뢰 컨셉',
        consultingReply: proReply,
        gomawarSummary: '**' + shortBiz + '**의 전문성이 한눈에 전해지도록 **정밀 문제 진단과 검증된 3단계 전문 시스템**을 전면에 세우는 권위·신뢰 중심으로 업그레이드했어요!',
        cleanTopic: proTopic,
        flowPreview: '',
        drafts: {
          1: proTopic,
          2: "현재 가장 중점적으로 검토 중인 항목을 선택해 주세요 — '정밀 진단·현황 점검' / '실제 사례·비용 비교' / '전담 전문가 1:1 상담'",
          3: '상담 신청이 정상 접수되었습니다. 담당 전문가 배정 절차와 사전 준비 체크리스트 링크를 첫 알림톡으로 바로 안내해 드릴게요.',
          4: '1일 뒤 실제 해결 사례와 핵심 판단 기준 리포트를 보내고, 3일 뒤 1:1 전담 상담 우선 예약 안내를 자동 발송합니다.'
        }
      };
    }

    if (tone && tone.key === 'simple') {
      var simReply = '군더더기 없이 딱 핵심만 깔끔하게 줄여볼게요! **고객이 3초 만에 이해할 핵심 가치 1가지**와 **간결한 3가지 포인트**만으로 부담 없이 바로 신청하게 만드는 심플·직관 컨셉은 어떠세요?';
      var simTopic = shortBiz + ' 10초 간편 신청 & 핵심 가이드 안내';
      return {
        toneStyle: tone.label,
        recommendedLandingStyle: 'benefit_commerce',
        campaignConcept: '군더더기 없는 핵심 가치 1줄 & 10초 간편 신청 컨셉',
        consultingReply: simReply,
        gomawarSummary: '**' + shortBiz + '** 고객이 3초 만에 핵심 혜택을 이해하고 부담 없이 바로 신청할 수 있도록 군더더기를 싹 뺀 심플·직관 방향으로 정리했어요!',
        cleanTopic: simTopic,
        flowPreview: '',
        drafts: {
          1: simTopic,
          3: '신청이 완료되었습니다. 핵심 안내와 이용 방법 링크를 첫 알림톡으로 바로 보내드릴게요.',
          4: '1일 뒤 핵심 안내 요약과 바로 예약·문의할 수 있는 깔끔한 후속 메시지를 자동 발송합니다.'
        }
      };
    }

    // 일반 구체적 수정 요청 (예: "20대 직장인 여성 타겟으로 바꿔줘", "주말 클래스 강조해줘" 등)
    var revSnippet = tFirst(reviseClean.replace(/(?:으로|로)?\s*(?:바꿔\s*줘|해\s*줘|수정해\s*줘|추가해\s*줘|넣어\s*줘|반영해\s*줘|추천해\s*줘)\.?$/g, '').trim() || reviseClean, 34);
    var genReply = '말씀해 주신 **\'' + revSnippet + '\'** 포인트를 중심에 두고 방향을 다시 잡아봤어요! 타깃 고객의 고민부터 랜딩 헤드라인과 핵심 가치 제안까지 이 포인트가 또렷하게 살아나도록 반영해 드렸어요.';
    var genTopic = revSnippet ? (shortBiz + ' · ' + revSnippet) : baseTopic;
    return {
      toneStyle: (prevBriefing && prevBriefing.toneStyle) || '맞춤 기획형',
      recommendedLandingStyle: '',
      campaignConcept: revSnippet + ' 중심 맞춤 보완 컨셉',
      consultingReply: genReply,
      gomawarSummary: '**' + shortBiz + '** 캠페인에 요청하신 **\'' + revSnippet + '\'** 방향을 반영해 타깃 고객·컨셉과 랜딩 설득 구도를 새로 정리했어요!',
      cleanTopic: tFirst(genTopic, 60),
      flowPreview: '',
      drafts: {
        1: tFirst(genTopic, 68),
        4: '1일 뒤 ' + revSnippet + ' 핵심 안내와 사례를 보내고, 3일 뒤 채널 친구 전용 혜택 및 방문·상담 안내를 자동 발송합니다.'
      }
    };
  }

  CONSULT.localAnalyzeBrainDump = function (rawText, ctx) {
    ctx = ctx || {};
    var isRevision = !!ctx.isRevision;
    var reviseRequest = String(ctx.reviseRequest || '').trim();
    var prevBriefing = (ctx.previousBriefing && typeof ctx.previousBriefing === 'object') ? ctx.previousBriefing : null;
    var text = String(rawText || '').replace(/\s+/g, ' ').trim();
    var noiseFreeText = stripBackgroundNoiseForParsing(text);
    var cleanedSpeech = CONSULT.cleanSpeechFillers(noiseFreeText);
    var topicInfo = CONSULT.extractCampaignTopic(text);
    var cleanTopic = topicInfo.hasTopic ? topicInfo.topic : (prevBriefing && prevBriefing.cleanTopic ? prevBriefing.cleanTopic : '');
    var det = detectSectorFromBrainDump(cleanedSpeech || noiseFreeText || text);
    var sectorId = (det.sectorId && det.sectorId !== 'other') ? det.sectorId : ((prevBriefing && prevBriefing.sectorId) || ctx.sectorId || det.sectorId || 'other');
    var secObj = CONSULT.getSector(sectorId);
    var subLabel = det.subIndustry || (prevBriefing && prevBriefing.subIndustry) || ctx.subIndustry || (secObj && secObj.id !== 'other' ? secObj.shortTitle : '');
    if (!subLabel || LABEL_STOPWORD_RE.test(subLabel)) {
      var parsedLbl = CONSULT.sanitizeSubIndustryLabel(cleanedSpeech || noiseFreeText || text, sectorId);
      if (parsedLbl && parsedLbl.cleanLabel && parsedLbl.cleanLabel.length >= 2) {
        subLabel = parsedLbl.cleanLabel;
      } else {
        subLabel = (secObj ? secObj.shortTitle : '맞춤 캠페인');
      }
    }
    var essence = extractCampaignEssenceLocal(text, { sectorId: sectorId, subIndustry: subLabel }, cleanTopic);
    var bizProfile = CONSULT.extractSmartBusinessProfile(text, { sectorId: sectorId, subIndustry: subLabel }, cleanTopic, essence);
    subLabel = (prevBriefing && prevBriefing.subIndustry && isRevision && (!det.subIndustry || det.sectorId === 'other'))
      ? prevBriefing.subIndustry
      : (bizProfile.badgeLabel || subLabel);

    // 1. 고마워톡 기능·카카오 규정 정밀 스캔 (다중 항목 전부 수집)
    var adviceList = [];
    var seenRuleIds = {};
    var rules = CONSULT.getFeasibilityRules() || [];
    for (var i = 0; i < rules.length; i++) {
      var rule = rules[i];
      if (!rule || seenRuleIds[rule.id]) continue;
      if (rule.id === 'night_friendtalk') {
        var nc = CONSULT.checkNightPolicyForMessage(4, text, []);
        if (!nc || !nc.blocked) continue;
      }
      var pats = rule.patterns || [];
      var matched = false;
      for (var j = 0; j < pats.length; j++) {
        if (pats[j].test(text)) { matched = true; break; }
      }
      if (matched) {
        seenRuleIds[rule.id] = true;
        var alt0 = (rule.alternatives && rule.alternatives[0]) || { title: '고마워톡 맞춤 대안 구성', detail: '고마워톡 공식 자동화 흐름으로 더 안정적으로 구현할 수 있어요.' };
        var shortUnsupported = rule.title || '해당 기능';
        var shortAlt = alt0.title || '고마워톡 공식 대안';
        adviceList.push({
          ruleId: rule.id,
          unsupportedItem: shortUnsupported,
          reason: cleanUnsupportedReasonText(rule.reason || ''),
          alternativeTitle: shortAlt,
          alternativeDetail: alt0.detail || '',
          coachingCopy: '파트너님, [' + shortUnsupported + ']은 지원되지 않지만 대신 고마워톡의 [' + shortAlt + ']으로 구성하면 효과가 훨씬 뛰어납니다!'
        });
      }
    }

    // 추가 카카오 규정 체크: 첫 알림톡에 할인/쿠폰/이벤트 직접 발송 언급 시 실시간 교정
    var mentionsFirstAlimtalkPromo = /(?:첫\s*알림톡|즉시\s*(?:오는\s*)?알림톡|알림톡(?:으로|에|에서)?)[^.\n]{0,30}(?:쿠폰|할인|특가|무료\s*증정|이벤트|프로모션)|(?:쿠폰|할인|특가|무료\s*증정|이벤트)[^.\n]{0,24}(?:첫\s*알림톡|알림톡으로)/.test(text);
    if (mentionsFirstAlimtalkPromo && !seenRuleIds['alimtalk_promo_split']) {
      seenRuleIds['alimtalk_promo_split'] = true;
      adviceList.push({
        ruleId: 'alimtalk_promo_split',
        unsupportedItem: '첫 알림톡 내 할인·쿠폰 직접 발송',
        reason: '카카오 심사 규정상 첫 알림톡은 순수 접수 확인·정보 안내만 가능하며 할인·쿠폰·이벤트 문구는 반려됩니다.',
        alternativeTitle: '첫 알림톡(접수 확인) 직후 첫 광고에 쿠폰·혜택 자동 발송',
        alternativeDetail: '신청 즉시 순수 정보성 첫 알림톡으로 100% 도달시킨 뒤, 후속 첫 광고 메시지에 할인 쿠폰과 혜택 버튼을 자동 발송해 드립니다.',
        coachingCopy: '파트너님, [첫 알림톡 내 할인·쿠폰 직접 발송]은 카카오 규정상 지원되지 않지만 대신 고마워톡의 [첫 알림톡(접수 확인) 직후 첫 광고에 쿠폰·혜택 자동 발송]으로 구성하면 효과가 훨씬 뛰어납니다!'
      });
    }

    // 2. 5단 코스 자동 초안 추출 (Smart Pre-fill) & 부족 항목(missingQuestions) 판별
    var tossHints = CONSULT.autoTossScheduleHints(text);
    var promoOffer = extractPromoOfferFromAnswers({ 1: text, 3: text, 4: text });
    var parsedSurvey = parseSurveyQuestionFromAnswer(noiseFreeText, subLabel, 0);
    var hasSurveySignal = !!(
      (parsedSurvey && parsedSurvey.hasExplicitOptions) ||
      /(?:질문|설문|객관식|선택지|분기|유형별|수준별|학년별|관심사별|고민별|구분해서|나누어|나눠서)/.test(noiseFreeText)
    );
    var hasFirstMsgSignal = /(?:즉시|바로\s*(?:안내|발송|보내|전송|지급)|첫\s*알림톡|접수\s*확인|환영|가이드|PDF|자료집|체크리스트|오시는\s*길|입장권|예약\s*확인|링크\s*발송|견적서(?:를|도)?\s*(?:자동으로\s*)?(?:보내|발송))/.test(noiseFreeText) || mentionsFirstAlimtalkPromo;
    var hasIntervalSignal = !!(
      tossHints.interval ||
      /(?:후속|며칠\s*뒤|다음\s*날|익일|1일\s*뒤|3일\s*뒤|일주일|매주|매월|연재|칼럼|리마인드|시리즈|회차|쿠폰|할인|이벤트|혜택|방문\s*유도|재방문|상담\s*유도)/.test(noiseFreeText)
    );
    var hasDateSignal = !!(tossHints.dateReservation && tossHints.dateReservation.date);

    var prefilledAnswers = {};
    var prefilledMap = { 1: false, 2: false, 3: false, 4: false, 5: false };

    // Q1 (① 신청페이지): 구어체를 정제한 실질 캠페인 주제가 있을 때만 채움 (업종·신분만 말한 경우 빈칸 유지)
    if (cleanTopic) {
      prefilledAnswers[1] = cleanTopic;
      prefilledMap[1] = true;
    }

    // Q2 (② 신청질문): 설문·분기 신호가 있을 때만 자동 초안 채움
    if (hasSurveySignal) {
      if (parsedSurvey && parsedSurvey.hasExplicitOptions && parsedSurvey.options.length >= 2) {
        var optStr = parsedSurvey.options.slice(0, 3).map(function (o) { return "'" + o.answer_text + "'"; }).join(' / ');
        prefilledAnswers[2] = parsedSurvey.question_text + ' — ' + optStr;
      } else {
        prefilledAnswers[2] = '현재 가장 관심 있는 항목을 선택해 주세요 — ' + "'빠른 상담·체험 희망' / '핵심 안내 자료 먼저 보기' / '맞춤 일정·비용 확인'";
      }
      prefilledMap[2] = true;
    }

    // Q3 (③ 첫 알림톡): 즉시 안내·가이드 신호 시 카카오 규정 준수 정보성 원고로 안전 정제해 채움
    if (hasFirstMsgSignal) {
      var q3Subject = (essence && essence.offerAsset) ? essence.offerAsset : (subLabel + ' 핵심 안내·이용 방법');
      var q3Raw = bizProfile.isPc
        ? '맞춤 조립 PC 견적 문의가 정상 접수되었습니다. 선택하신 용도·예산에 맞춘 견적서 확인 절차와 예상 회신 안내를 첫 알림톡으로 바로 보내드립니다.'
        : ('신청 즉시 접수 확인과 ' + tFirst(q3Subject, 36) + ' 확인 링크를 순수 정보성 첫 알림톡으로 자동 발송합니다.');
      var cleanQ3 = stripAlimtalkPromoCopy(q3Raw, subLabel);
      prefilledAnswers[3] = cleanQ3;
      prefilledMap[3] = true;
    }

    // Q4 (④ 며칠뒤 자동): 간격·후속·시리즈·쿠폰 신호 시 실제 핵심 소재(keyPillars) 반영해 세팅
    var suggestedInterval = null;
    if (hasIntervalSignal) {
      if (tossHints.interval) {
        suggestedInterval = Object.assign({}, tossHints.interval);
      } else {
        suggestedInterval = {
          enabled: true,
          preset: 'D1_D3',
          label: '1일 · 3일 뒤 연속 챙기기',
          days: [1, 3],
          displayLabel: '1일 · 3일 뒤 연속 챙기기',
          message_hint: ''
        };
      }
      var pillarLine = (essence && essence.keyPillars && essence.keyPillars.length >= 2)
        ? essence.keyPillars.slice(0, 4).join('·')
        : '';
      var q4Body = pillarLine
        ? (suggestedInterval.label + ' 일정으로 ' + pillarLine + ' 핵심 맥락을 순차적으로 전하는 후속 맞춤 시리즈를 자동 발송합니다.')
        : (promoOffer && promoOffer.hasPromo
          ? (suggestedInterval.label + ' 일정으로 채널 친구 전용 ' + promoOffer.phrase + ' 및 핵심 사례 광고 메시지를 자동 발송합니다.')
          : (suggestedInterval.label + ' 일정으로 고객 관심사에 맞춘 핵심 안내와 상담·방문 유도 광고 메시지를 자동 발송합니다.'));
      suggestedInterval.message_hint = q4Body;
      prefilledAnswers[4] = q4Body;
      prefilledMap[4] = true;
    }

    // Q5 (⑤ 날짜지정): 구체적 날짜·시각 감지 시 자동 세팅 (2026+ 미래 날짜 보장)
    var suggestedDateReservation = null;
    if (hasDateSignal) {
      suggestedDateReservation = Object.assign({}, tossHints.dateReservation);
      var safeQ5Date = ensureFutureDateYmd(suggestedDateReservation.date, 7);
      suggestedDateReservation.date = safeQ5Date;
      var slotMsg = suggestedDateReservation.message_hint || (tFirst(subLabel + ' 주요 일정·행사 안내', 42));
      suggestedDateReservation.slots = [{
        date: safeQ5Date,
        time24: suggestedDateReservation.time24 || '09:30',
        timeKo: suggestedDateReservation.timeKo || CONSULT.formatTime24ToKo(suggestedDateReservation.time24 || '09:30'),
        message: slotMsg,
        message_hint: slotMsg
      }];
      prefilledAnswers[5] = safeQ5Date + ' ' + (suggestedDateReservation.timeKo || '오전 9:30') + ' 정각에 ' + slotMsg + ' 발송';
      prefilledMap[5] = true;
    }

    // 3. V4.6.2 + V4.9.1 첫 턴 원샷 본질 추출 & 방향 잡기 3요소(① 타깃 고객 · ② 핵심 컨셉 · ③ 4대 랜딩 스타일) + 자유 티키타카 질문·빠른 답변 칩
    var toneDir = detectToneDirective(isRevision ? reviseRequest : noiseFreeText);
    var refinedCategory = bizProfile.refinedCategory || subLabel;
    var targetPainPoint = (essence && essence.targetPainPoint) || (prevBriefing && prevBriefing.targetPainPoint) || '';
    var targetAudience = (essence && essence.targetAudience) || targetPainPoint || (prevBriefing && prevBriefing.targetAudience) || (refinedCategory + ' 핵심 관심 고객');
    var coreOffer = (essence && essence.coreOffer) || cleanTopic || (prevBriefing && prevBriefing.coreOffer) || '';
    var conceptSummary = (essence && essence.conceptSummary) || coreOffer || cleanTopic || (prevBriefing && prevBriefing.conceptSummary) || '';
    var keyPillars = (essence && essence.keyPillars && essence.keyPillars.length)
      ? essence.keyPillars.slice(0, 6)
      : (prevBriefing && Array.isArray(prevBriefing.keyPillars) ? prevBriefing.keyPillars.slice(0, 6) : []);
    var consultingReply = (!isRevision && !bizProfile.needsTopicFollowUp && essence && essence.consultingReply) ? essence.consultingReply : '';
    var toneStyle = (prevBriefing && prevBriefing.toneStyle) || (toneDir ? toneDir.label : '');
    var campaignConcept = (prevBriefing && prevBriefing.campaignConcept) ||
      (coreOffer && targetPainPoint ? (tFirst(targetPainPoint, 28) + ' 맞춤 ' + tFirst(coreOffer, 28)) : '');
    var flowPreview = '';
    var gomawarSummaryOut = bizProfile.gomawarSummary;
    var finalCleanTopic = cleanTopic;
    var needsFollowUpOut = isRevision ? false : bizProfile.needsTopicFollowUp;
    var propStyleOverride = '';

    if (isRevision && reviseRequest) {
      var prop = buildManualConsultingProposal(toneDir, subLabel, cleanTopic, reviseRequest, prevBriefing);
      toneStyle = prop.toneStyle || toneStyle;
      campaignConcept = prop.campaignConcept || campaignConcept;
      consultingReply = stripPhaseAFlowMentions(prop.consultingReply);
      gomawarSummaryOut = stripPhaseAFlowMentions(prop.gomawarSummary);
      finalCleanTopic = CONSULT.cleanPartnerText(prop.cleanTopic || cleanTopic);
      conceptSummary = CONSULT.cleanPartnerText(prop.cleanTopic || prop.campaignConcept || conceptSummary);
      propStyleOverride = normalizeLandingStyle(prop.recommendedLandingStyle || '');
      if (prop.drafts) {
        [1, 2, 3, 4, 5].forEach(function (qn) {
          if (prop.drafts[qn]) {
            prefilledAnswers[qn] = qn === 3 ? stripAlimtalkPromoCopy(prop.drafts[qn], subLabel) : CONSULT.cleanPartnerText(prop.drafts[qn]);
            prefilledMap[qn] = true;
          }
        });
      }
    } else if (toneDir && toneDir.key === 'fun' && !needsFollowUpOut && keyPillars.length < 2) {
      // 첫 턴에 명시적으로 유쾌·밸런스 게임을 요청했고 별도 커리큘럼/소재 목록이 없는 경우에만 유쾌 컨셉 반영
      var initProp = buildManualConsultingProposal(toneDir, subLabel, cleanTopic, noiseFreeText, null);
      toneStyle = initProp.toneStyle;
      campaignConcept = initProp.campaignConcept;
      consultingReply = stripPhaseAFlowMentions(initProp.consultingReply);
      gomawarSummaryOut = stripPhaseAFlowMentions(initProp.gomawarSummary);
      finalCleanTopic = CONSULT.cleanPartnerText(initProp.cleanTopic || cleanTopic);
      conceptSummary = CONSULT.cleanPartnerText(initProp.cleanTopic || initProp.campaignConcept || conceptSummary);
      propStyleOverride = normalizeLandingStyle(initProp.recommendedLandingStyle || '');
      if (initProp.drafts) {
        [1, 2, 3, 4].forEach(function (qn) {
          if (initProp.drafts[qn] && !prefilledMap[qn]) {
            prefilledAnswers[qn] = qn === 3 ? stripAlimtalkPromoCopy(initProp.drafts[qn], subLabel) : CONSULT.cleanPartnerText(initProp.drafts[qn]);
            prefilledMap[qn] = true;
          }
        });
      }
    }

    var styleRec = recommendLandingStyle({
      rawText: text + ' ' + reviseRequest,
      refinedCategory: refinedCategory,
      targetAudience: targetAudience,
      targetPainPoint: targetPainPoint,
      coreOffer: coreOffer || finalCleanTopic,
      keyPillars: keyPillars,
      toneStyle: toneStyle,
      sectorId: sectorId
    });
    var recommendedLandingStyle = propStyleOverride || styleRec.key;
    var recommendedLandingStyleReason = (propStyleOverride && LANDING_PERSUASION_STYLES[propStyleOverride])
      ? recommendLandingStyle({ toneStyle: toneStyle, rawText: LANDING_PERSUASION_STYLES[propStyleOverride].label }).reason
      : styleRec.reason;

    // ★ V5.1-Step1 전 업종 중립 6대 방향 분류 & ③ 최종 목표 추출 (4대 스타일은 내부 추천값으로만 조용히 기록)
    var category6Meta = detectCampaignDirectionCategory6(
      [text, reviseRequest, refinedCategory, targetAudience, coreOffer, finalCleanTopic].filter(Boolean).join(' '),
      sectorId
    );
    var conversionGoal = extractConversionGoalLocal(
      [text, reviseRequest, finalCleanTopic].filter(Boolean).join(' '),
      category6Meta,
      refinedCategory
    );

    var discoveryQa = buildPhaseADiscoveryQuestions({
      rawText: text + ' ' + reviseRequest,
      sectorId: sectorId,
      needsTopicFollowUp: needsFollowUpOut,
      refinedCategory: refinedCategory,
      targetAudience: targetAudience,
      targetPainPoint: targetPainPoint,
      coreOffer: coreOffer || finalCleanTopic,
      conversionGoal: conversionGoal,
      category6Meta: category6Meta,
      keyPillars: keyPillars,
      landingStyle: recommendedLandingStyle,
      isRevision: isRevision,
      reviseRequest: reviseRequest,
      isFinalTurn: !!ctx.isFinalTurn
    });

    var missingQuestions = [];
    for (var q = 1; q <= 5; q++) {
      if (!prefilledMap[q]) missingQuestions.push(q);
    }

    var summaryLine1 = finalCleanTopic
      ? stripPhaseACopywritingQuestions(gomawarSummaryOut.replace(/\*\*/g, ''))
      : ('[' + subLabel + '] 업종으로 확인했어요. 어떤 고객에게 무엇을 제안하고 싶으신지 편하게 적어주세요.');
    var summaryLine2 = conversionGoal ? ('최종 목표: ' + conversionGoal) : '';

    return {
      source: 'local',
      sectorId: sectorId,
      subIndustry: subLabel,
      refinedCategory: refinedCategory,
      badgeLabel: refinedCategory || subLabel,
      category6: category6Meta.key,
      category6Label: category6Meta.label,
      targetAudience: CONSULT.cleanPartnerText(targetAudience),
      targetPainPoint: targetPainPoint,
      coreOffer: coreOffer || finalCleanTopic,
      conceptSummary: CONSULT.cleanPartnerText(conceptSummary || coreOffer || finalCleanTopic),
      conversionGoal: CONSULT.cleanPartnerText(conversionGoal),
      keyPillars: keyPillars,
      internalStyleHint: recommendedLandingStyle,
      recommendedLandingStyle: recommendedLandingStyle,
      recommendedLandingStyleReason: recommendedLandingStyleReason,
      selectedLandingStyle: recommendedLandingStyle,
      followUpQuestion: ctx.isFinalTurn ? '' : stripPhaseACopywritingQuestions(discoveryQa.followUpQuestion),
      quickReplies: ctx.isFinalTurn ? [] : discoveryQa.quickReplies.slice(0, 3),
      cleanedSpeech: cleanedSpeech,
      businessProfile: bizProfile,
      needsTopicFollowUp: needsFollowUpOut,
      toneStyle: toneStyle,
      campaignConcept: campaignConcept,
      consultingReply: stripPhaseACopywritingQuestions(consultingReply),
      flowPreview: '',
      gomawarSummary: stripPhaseACopywritingQuestions(gomawarSummaryOut),
      gomawarFollowUp: stripPhaseACopywritingQuestions(bizProfile.gomawarFollowUp),
      goalSummary: summaryLine1 + (summaryLine2 ? ('\n' + summaryLine2) : ''),
      summaryLine1: summaryLine1,
      summaryLine2: summaryLine2,
      cleanTopic: finalCleanTopic,
      adviceList: adviceList,
      prefilledAnswers: prefilledAnswers,
      prefilledMap: prefilledMap,
      missingQuestions: missingQuestions,
      intervalConfig: suggestedInterval,
      dateReservation: suggestedDateReservation,
      customScenarioData: {
        flowId: 'CUSTOM_AI_FLOW',
        isCustomScenario: true,
        goalText: finalCleanTopic,
        refinedCategory: refinedCategory,
        category6: category6Meta.key,
        category6Label: category6Meta.label,
        targetAudience: CONSULT.cleanPartnerText(targetAudience),
        targetPainPoint: targetPainPoint,
        coreOffer: coreOffer || finalCleanTopic,
        conceptSummary: CONSULT.cleanPartnerText(conceptSummary || coreOffer || finalCleanTopic),
        conversionGoal: CONSULT.cleanPartnerText(conversionGoal),
        landingStyle: recommendedLandingStyle,
        internalStyleHint: recommendedLandingStyle,
        keyPillars: keyPillars,
        toneStyle: toneStyle,
        campaignConcept: campaignConcept,
        flowTitle: tFirst(subLabel + (toneStyle ? (' · ' + toneStyle) : ' 맞춤 캠페인'), 28),
        reason: summaryLine1,
        pills: [
          tFirst(subLabel + ' 신청', 14),
          '즉시 첫 알림톡',
          hasDateSignal ? '정각 예약·자동 발송' : '후속 맞춤 시리즈'
        ],
        useWebzine: /칼럼|연재|웹진|주보|스토리|가이드|시리즈/.test(text)
      }
    };
  };

  CONSULT.analyzeBrainDump = function (rawText, ctx) {
    ctx = ctx || {};
    if (ctx.signal && ctx.signal.aborted) {
      var preAbErr = new Error('USER_ABORTED');
      preAbErr.name = 'AbortError';
      preAbErr.code = 'USER_ABORTED';
      return Promise.reject(preAbErr);
    }
    var local = CONSULT.localAnalyzeBrainDump(rawText, ctx);
    if (!CONSULT.hasAiAvailable(ctx) || String(rawText || '').trim().length < 2) {
      return Promise.resolve(local);
    }

    var isRevision = !!ctx.isRevision;
    var isFinalTurn = !!ctx.isFinalTurn;
    var reviseRequest = String(ctx.reviseRequest || '').trim();
    var prevBriefing = (ctx.previousBriefing && typeof ctx.previousBriefing === 'object') ? ctx.previousBriefing : null;
    var historyList = Array.isArray(ctx.conversationHistory) ? ctx.conversationHistory.slice(-8) : [];
    var historyText = historyList.map(function (h) {
      return (h && h.role === 'user' ? '파트너: ' : '고마워: ') + toCleanDisplayText(h && h.text, '');
    }).filter(Boolean).join('\n');

    // ★ V5.1-Step1 Phase A(방향 잡기) 전 업종 중립 · 3대 방향 팩트 · 1턴 1결정 프롬프트 (4대 스타일·세부 카피 질문·강사 편향 완전 금지!)
    var sys = [
      '당신은 고마워톡 캠페인 방향 정리 도우미 "고마워"입니다. 지금 단계는 [② 방향 잡기]이며, 어떤 업종(센터, 병원, 로컬 매장, 커머스, 전문직, 교육, 모임 등)이 들어와도 편견 없이 아래 3가지 핵심 방향 팩트만 깔끔히 정리·보완하세요.',
      '[3대 핵심 방향 팩트]',
      '1) targetAudience (① 타깃 고객): 누구에게(어떤 상황·고민·니즈를 가진 고객에게) 알리고 싶은지',
      '2) coreOffer (② 핵심 제안): 이번에 무엇을 제공하거나 제안하는지 (혜택, 상담, 예약, 쿠폰, 자료, 상품 등)',
      '3) conversionGoal (③ 최종 목표): 신청 및 안내를 통해 최종적으로 어떤 행동(방문, 상담 예약, 구매, 참여 등)을 기대하는지',
      '[6대 중립 캠페인 방향 (category6)]',
      '- consult_inquiry(상담·진단·문의 접수), store_visit(매장 방문·예약 신청), event_recruit(모임·설명회·이벤트 모집), coupon_trial(쿠폰·무료체험 혜택 제공), product_preorder(상품·서비스 판매·사전예약), info_series(유용한 정보·체크리스트·소식 발송)',
      '[절대 금지 규칙]',
      '- Phase A에서는 절대 알림톡/카톡 흐름을 언급하지 마세요 ("카톡 흐름", "알림톡", "알림톡 여정", "며칠뒤", "후속 발송" 금지).',
      '- 파트너에게 4대 랜딩 스타일(공감·스토리형, 권위·전문가형, 혜택·상품판매형, 이벤트·모집형) 선택을 묻거나 언급하지 마세요! (recommendedLandingStyle JSON 필드에만 내부 참고용으로 조용히 기록하세요.)',
      '- 지엽적인 카피라이팅·디자인 질문을 절대 하지 마세요 ("헤드카피를 공감형으로 갈까요 질문형으로 갈까요?", "헤드카피 후보 3가지를 볼까요?", "신청 버튼 문구를 무엇으로 할까요?", "안심 약속 위치를 조정할까요?" 등 엄격 금지!). 문구·디자인은 2단계에서 사람 전문가가 직접 다듬습니다.',
      '- 강사·수강생·강의·가이드북 위주의 편향된 예시·용어를 억지로 끼워 넣지 마세요. 파트너 업종 언어를 그대로 존중하세요.',
      '[1턴 1결정 및 마지막 턴 규칙]',
      '- followUpQuestion은 반드시 3대 방향 팩트 중 확인·보완이 필요한 **단 1개의 핵심 질문**만 제시하세요 (질문 2개 나열 금지).',
      '- quickReplies는 최대 2~3개(각 24자 이내)로 구성하고, 방향이 충분히 잡혔다면 "네, 이 방향이 맞아요" 칩을 첫 번째로 포함하세요.',
      (isFinalTurn ? '- ★ 현재 마지막(7회차) 응답입니다! followUpQuestion은 반드시 빈 문자열(""), quickReplies는 빈 배열([])로 출력하고, 물음표(?)가 들어간 추가 질문을 절대 출력하지 마세요.' : '- 짧은 기관명·직함 자기소개만 입력된 경우에만 needsTopicFollowUp=true, cleanTopic=""로 두고 대상·제안을 묻는 1문장만 제시하세요.'),
      '[노이즈 격리]',
      '- URL(http/www/.co.kr/.com), 전화번호, 주소, 직함·자격증 나열은 배경 참고로만 두고 cleanTopic 주인공으로 삼지 마세요.',
      '- 미지원 기능·카카오 규정 위반 요청이 명시된 경우에만 advice 제시. 금지어(' + TOSS_BANNED_LIT + ') 금지, 호칭 "파트너님".',
      'JSON만 출력: {"needsTopicFollowUp":false,"gomawarFollowUp":"","sectorId":"online_edu|academy|professional|local_store|ecommerce|community|other","category6":"consult_inquiry|store_visit|event_recruit|coupon_trial|product_preorder|info_series","refinedCategory":"16자이내","subIndustry":"16자이내","targetAudience":"① 타깃 고객 1~2줄","targetPainPoint":"고객 고민·니즈 1줄","coreOffer":"② 핵심 제안 1~2줄","conceptSummary":"핵심 제안 요약 1줄","conversionGoal":"③ 최종 목표 1줄","keyPillars":["핵심소재1","핵심소재2"],"recommendedLandingStyle":"empathy_story|authority_expert|benefit_commerce|event_recruit","consultingReply":"파트너 의도에 맞장구치고 3대 팩트를 짚어주는 브리핑(2문장 이내, 알림톡·스타일·카피질문 금지)","gomawarSummary":"핵심 방향 요약 1~2문장(**핵심어**)","followUpQuestion":"단 1개의 핵심 확인 질문(마지막 턴이면 빈 문자열)","quickReplies":["네, 이 방향이 맞아요","보완 보기"],"cleanTopic":"노이즈 제거된 핵심 주제","advice":[{"unsupportedItem":"...","alternativeTitle":"...","coachingCopy":"파트너님, [...]은 지원되지 않지만 대신 고마워톡의 [...]으로 구성하면 효과가 훨씬 뛰어납니다!"}],"drafts":{"1":"","2":"","3":"","4":"","5":""}}'
    ].join('\n');

    var userParts = [];
    if (isRevision && prevBriefing) {
      userParts.push('[직전까지 정리된 3대 방향]\n' + JSON.stringify({
        refinedCategory: prevBriefing.refinedCategory || prevBriefing.subIndustry || '',
        category6: prevBriefing.category6 || '',
        targetAudience: prevBriefing.targetAudience || '',
        coreOffer: prevBriefing.coreOffer || '',
        conversionGoal: prevBriefing.conversionGoal || '',
        keyPillars: Array.isArray(prevBriefing.keyPillars) ? prevBriefing.keyPillars : [],
        cleanTopic: prevBriefing.cleanTopic || ''
      }));
    }
    if (historyText) {
      userParts.push('[이전 대화 이력]\n' + historyText);
    }
    if (isRevision && reviseRequest) {
      userParts.push('[★ 파트너의 이번 보완·답변 원문 — 최우선 반영!]\n' + reviseRequest);
    } else {
      userParts.push('[파트너 첫 입력 원문 — 노이즈 분리 후 3대 방향 팩트 추출!]\n' + String(rawText || '').trim());
    }
    var auxHints = {};
    if (local.needsTopicFollowUp && !isRevision) auxHints.possiblyIndustryOnly = true;
    if (isFinalTurn) auxHints.isFinalTurn = true;
    if (local.adviceList && local.adviceList.length) {
      auxHints.warnings = local.adviceList.map(function (a) { return a.unsupportedItem; });
    }
    if (Object.keys(auxHints).length) {
      userParts.push('[규정·입력 점검 참고] ' + JSON.stringify(auxHints));
    }
    userParts.push('JSON만 출력하세요. Phase A에서는 절대 알림톡/카톡 흐름, 4대 스타일 질문, 헤드카피/버튼 문구 질문을 언급하지 마세요.');

    return Promise.resolve().then(function () {
      return TOSS.callAI({
        mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token, userToken: ctx.userToken || ctx.token,
        kakao_user_id: ctx.kakao_user_id || '', deviceId: ctx.deviceId || '', tier: ctx.tier || '',
        chatPhase: ctx.chatPhase || (isRevision ? 'phase_a_revise' : 'phase_a'), isNewSession: !!ctx.isNewSession,
        signal: ctx.signal || null,
        forceLive: !!ctx.forceLive,
        allowLiveInLocal: !!ctx.allowLiveInLocal,
        system: sys, user: userParts.join('\n\n'), temperature: isRevision ? 0.5 : 0.35, maxOutputTokens: 2048, thinkingBudget: 0
      });
    }).then(function (raw) {
      if (ctx.signal && ctx.signal.aborted) {
        var abAfter = new Error('USER_ABORTED');
        abAfter.name = 'AbortError';
        abAfter.code = 'USER_ABORTED';
        throw abAfter;
      }
      var o = extractJson(raw);
      if (!o || typeof o !== 'object') return local;
      var merged = Object.assign({}, local, { source: 'ai' });
      if (o.sectorId && CONSULT.getSector(o.sectorId)) merged.sectorId = o.sectorId;
      if (o.category6) {
        var c6 = getDirectionCategory6Meta(o.category6);
        merged.category6 = c6.key;
        merged.category6Label = c6.label;
      }
      var aiCatRaw = String(o.refinedCategory || o.subIndustry || '').trim();
      if (aiCatRaw) {
        var cleanAiSub = CONSULT.cleanSpeechFillers(balanceAndCleanParens(aiCatRaw));
        if (cleanAiSub && cleanAiSub.length >= 2 && !LABEL_STOPWORD_RE.test(cleanAiSub)) {
          var finalCat = CONSULT.cleanPartnerText(tFirst(cleanAiSub, 18));
          merged.refinedCategory = finalCat;
          merged.subIndustry = finalCat;
          merged.badgeLabel = finalCat;
        }
      }
      if (o.needsTopicFollowUp === true && !o.cleanTopic) {
        merged.needsTopicFollowUp = true;
        if (o.gomawarFollowUp && String(o.gomawarFollowUp).trim().length >= 6) {
          merged.gomawarFollowUp = stripPhaseACopywritingQuestions(String(o.gomawarFollowUp).trim());
        }
      }
      if (o.targetAudience && String(o.targetAudience).trim().length >= 4) {
        merged.targetAudience = stripPhaseACopywritingQuestions(balanceAndCleanParens(String(o.targetAudience).trim()));
      }
      if (o.targetPainPoint && String(o.targetPainPoint).trim().length >= 4) {
        merged.targetPainPoint = stripPhaseACopywritingQuestions(balanceAndCleanParens(String(o.targetPainPoint).trim()));
        if (!o.targetAudience) merged.targetAudience = merged.targetPainPoint;
      }
      if (o.coreOffer && String(o.coreOffer).trim().length >= 4) {
        merged.coreOffer = stripPhaseACopywritingQuestions(balanceAndCleanParens(String(o.coreOffer).trim()));
      }
      if (o.conceptSummary && String(o.conceptSummary).trim().length >= 4) {
        merged.conceptSummary = stripPhaseACopywritingQuestions(balanceAndCleanParens(String(o.conceptSummary).trim()));
      } else if (merged.coreOffer) {
        merged.conceptSummary = merged.coreOffer;
      }
      if (o.conversionGoal && String(o.conversionGoal).trim().length >= 4) {
        merged.conversionGoal = stripPhaseACopywritingQuestions(balanceAndCleanParens(String(o.conversionGoal).trim()));
      }
      if (Array.isArray(o.keyPillars) && o.keyPillars.length) {
        var aiPillars = o.keyPillars
          .map(function (p) { return CONSULT.cleanPartnerText(balanceAndCleanParens(toCleanDisplayText(p, ''))); })
          .filter(function (p) { return p && p.length >= 2; })
          .slice(0, 6);
        if (aiPillars.length) merged.keyPillars = aiPillars;
      }
      if (o.toneStyle && String(o.toneStyle).trim()) {
        merged.toneStyle = CONSULT.cleanPartnerText(tFirst(String(o.toneStyle).trim(), 18));
      }
      if (o.campaignConcept && String(o.campaignConcept).trim()) {
        merged.campaignConcept = stripPhaseACopywritingQuestions(String(o.campaignConcept).trim());
      }
      var aiStyle = normalizeLandingStyle(o.recommendedLandingStyle || o.landingStyle || '');
      if (aiStyle) {
        merged.internalStyleHint = aiStyle;
        merged.recommendedLandingStyle = aiStyle;
        merged.selectedLandingStyle = aiStyle;
      }
      if (o.consultingReply && String(o.consultingReply).trim().length >= 8) {
        merged.consultingReply = stripPhaseACopywritingQuestions(balanceAndCleanParens(String(o.consultingReply).trim()));
      }
      if (o.gomawarSummary && String(o.gomawarSummary).trim().length >= 8) {
        merged.gomawarSummary = stripPhaseACopywritingQuestions(balanceAndCleanParens(String(o.gomawarSummary).trim()));
      }
      if (isFinalTurn) {
        merged.followUpQuestion = '';
        merged.quickReplies = [];
      } else {
        if (o.followUpQuestion && String(o.followUpQuestion).trim().length >= 6) {
          var cleanFq = stripPhaseACopywritingQuestions(balanceAndCleanParens(String(o.followUpQuestion).trim()));
          // 1턴 1결정 보장: 물음표가 2개 이상이면 첫 번째 핵심 질문 1개만 유지
          var firstQIdx = cleanFq.indexOf('?');
          if (firstQIdx !== -1 && cleanFq.indexOf('?', firstQIdx + 1) !== -1) {
            cleanFq = cleanFq.slice(0, firstQIdx + 1).trim();
          }
          if (cleanFq.length >= 6) merged.followUpQuestion = cleanFq;
        }
        if (Array.isArray(o.quickReplies) && o.quickReplies.length >= 2) {
          var aiQr = o.quickReplies
            .map(function (qItem) { return stripPhaseACopywritingQuestions(tFirst(toCleanDisplayText(qItem, ''), 34)); })
            .filter(function (qItem) { return qItem && qItem.length >= 2; })
            .slice(0, 3);
          if (aiQr.length >= 2) merged.quickReplies = aiQr;
        }
      }
      if (o.cleanTopic && String(o.cleanTopic).trim().length >= 4) {
        merged.cleanTopic = CONSULT.cleanPartnerText(tFirst(balanceAndCleanParens(String(o.cleanTopic).trim()), 80));
        merged.needsTopicFollowUp = false;
      } else if (merged.coreOffer && !merged.needsTopicFollowUp && !merged.cleanTopic) {
        merged.cleanTopic = tFirst(merged.coreOffer, 80);
      }
      merged.flowPreview = '';
      if (o.summaryLine1) merged.summaryLine1 = stripPhaseACopywritingQuestions(String(o.summaryLine1).trim());
      else if (merged.gomawarSummary) merged.summaryLine1 = merged.gomawarSummary.replace(/\*\*/g, '');
      merged.summaryLine2 = merged.conversionGoal ? ('최종 목표: ' + merged.conversionGoal) : '';
      merged.goalSummary = [merged.summaryLine1, merged.summaryLine2].filter(Boolean).join('\n');

      // 로컬에서 잡힌 필수 불가 기능 가드레일은 절대 누락시키지 않고 AI 조언과 병합
      if (Array.isArray(o.advice) && o.advice.length) {
        var extraAdvice = o.advice.filter(function (a) { return a && a.coachingCopy; }).map(function (a) {
          return {
            ruleId: 'ai_advice',
            unsupportedItem: CONSULT.cleanPartnerText(a.unsupportedItem || '요청 항목'),
            alternativeTitle: CONSULT.cleanPartnerText(a.alternativeTitle || '고마워톡 맞춤 대안'),
            coachingCopy: CONSULT.cleanPartnerText(a.coachingCopy)
          };
        });
        if (!merged.adviceList.length) merged.adviceList = extraAdvice.slice(0, 2);
      }

      if (o.drafts && typeof o.drafts === 'object') {
        var nextAnswers = Object.assign({}, local.prefilledAnswers);
        var nextMap = Object.assign({}, local.prefilledMap);
        for (var q = 1; q <= 5; q++) {
          var v = String(o.drafts[String(q)] || '').trim();
          if (q === 1) {
            if (!v && merged.cleanTopic && !merged.needsTopicFollowUp) v = merged.cleanTopic;
          } else if (COLLOQ_FIRST_PERSON_RE.test(v)) {
            v = '';
          }
          if (v.length >= 6) {
            if (q === 3) v = stripAlimtalkPromoCopy(v, merged.subIndustry);
            nextAnswers[q] = CONSULT.cleanPartnerText(balanceAndCleanParens(v));
            nextMap[q] = true;
          }
        }
        var nextMissing = [];
        for (var k = 1; k <= 5; k++) {
          if (!nextMap[k]) nextMissing.push(k);
        }
        merged.prefilledAnswers = nextAnswers;
        merged.prefilledMap = nextMap;
        merged.missingQuestions = nextMissing;
      }
      if (merged.customScenarioData) {
        merged.customScenarioData.goalText = merged.cleanTopic || merged.customScenarioData.goalText;
        merged.customScenarioData.refinedCategory = merged.refinedCategory || merged.subIndustry;
        merged.customScenarioData.category6 = merged.category6 || 'consult_inquiry';
        merged.customScenarioData.category6Label = merged.category6Label || '상담·진단·문의 접수';
        merged.customScenarioData.targetAudience = merged.targetAudience || '';
        merged.customScenarioData.targetPainPoint = merged.targetPainPoint || '';
        merged.customScenarioData.coreOffer = merged.coreOffer || merged.cleanTopic || '';
        merged.customScenarioData.conceptSummary = merged.conceptSummary || merged.coreOffer || merged.cleanTopic || '';
        merged.customScenarioData.conversionGoal = merged.conversionGoal || '';
        merged.customScenarioData.landingStyle = merged.recommendedLandingStyle || 'empathy_story';
        merged.customScenarioData.internalStyleHint = merged.internalStyleHint || merged.recommendedLandingStyle || 'empathy_story';
        merged.customScenarioData.keyPillars = Array.isArray(merged.keyPillars) ? merged.keyPillars.slice(0, 6) : [];
        merged.customScenarioData.toneStyle = merged.toneStyle || '';
        merged.customScenarioData.campaignConcept = merged.campaignConcept || '';
        merged.customScenarioData.flowTitle = tFirst(merged.subIndustry + (merged.toneStyle ? (' · ' + merged.toneStyle) : ' 맞춤 캠페인'), 28);
        merged.customScenarioData.reason = merged.summaryLine1;
      }
      return sanitizeObject(merged);
    }).catch(function (err) {
      if (err && (err.name === 'AbortError' || err.code === 'USER_ABORTED' || (ctx.signal && ctx.signal.aborted))) {
        throw err;
      }
      if (err && (err.circuitBlocked || err.dailyFreeLimitExceeded)) {
        throw err;
      }
      return local;
    });
  };

  // ── V4.0 Phase 2: 유료 파트너 전용 단발·시리즈 메시지 퀵 모드 분석기 & 직렬화기
  function defaultFutureDateStr(offsetDays) {
    var base = getTodayBaseDate();
    var d = new Date(base.getTime() + (Math.max(1, Number(offsetDays) || 7)) * 86400000);
    return formatDateToYmd(d);
  }

  CONSULT.localAnalyzeQuickMessages = function (rawText, ctx) {
    ctx = ctx || {};
    var text = String(rawText || '').replace(/\s+/g, ' ').trim();
    var brand = String(ctx.brandName || '우리 브랜드').trim() || '우리 브랜드';
    if (!text) {
      return { source: 'local', items: [], guideSummary: '' };
    }

    // 접속사/쉼표/줄바꿈으로 1~3개 메시지 의도 분리
    var rawParts = text
      .split(/(?:그리고|또\s*하나|하나랑|하나와|하고\s*,|,\s*그리고|,\s*연휴\s*끝나고|,\s*이후|;\s*|\n+)/)
      .map(function (p) { return p.replace(/^(?:그리고|또|이어서|그\s*다음에?)\s*/, '').trim(); })
      .filter(function (p) { return p.length >= 4; });
    if (!rawParts.length) rawParts = [text];
    rawParts = rawParts.slice(0, 3);

    var items = rawParts.map(function (clause, idx) {
      var isAd = /(?:광고|이벤트|할인|쿠폰|특가|프로모션|혜택|세일|신메뉴|오픈\s*기념|증정|선착순|모집|가을\s*이벤트|봄\s*이벤트|여름\s*이벤트|겨울\s*이벤트|블랙프라이데이)/.test(clause);
      var isExplicitInfo = /(?:휴무|영업시간|휴진|공지|일정\s*안내|장소\s*변경|예약\s*확인|접수\s*확인|결제\s*확인|배송\s*안내|알림톡)/.test(clause);
      // 할인·쿠폰·이벤트 키워드가 있으면 무조건 광고로 판별 (카카오 심사 규정 우선)
      var category = isAd ? 'AD_MESSAGE' : (isExplicitInfo ? 'ALIMTALK_INFO' : 'AD_MESSAGE');
      var hintDate = CONSULT.autoTossScheduleHints(clause);
      var suggestedDate = (hintDate && hintDate.dateReservation && hintDate.dateReservation.date)
        ? hintDate.dateReservation.date
        : defaultFutureDateStr((idx + 1) * 2);
      var suggestedTime24 = (hintDate && hintDate.dateReservation && hintDate.dateReservation.time24)
        ? hintDate.dateReservation.time24
        : (idx === 0 ? '10:00' : '11:00');
      var intervalDays = idx === 0 ? 1 : (idx === 1 ? 3 : 7);

      var cleanClause = clause
        .replace(/(?:알림톡|광고\s*메시지|광고|메시지)?\s*(?:하나랑|하나와|하나|1건|2건)?\s*(?:세팅해\s*주세요|만들어\s*주세요|보내고\s*싶어요|보내주세요|부탁해요|부탁드립니다)\.?$/g, '')
        .trim() || clause;
      var shortTitle = tFirst(cleanClause, 24);

      if (category === 'ALIMTALK_INFO') {
        var safeInfoBody = stripAlimtalkChannelAddSolicitation(stripAlimtalkPromoCopy(
          '안녕하세요 #{이름}님, ' + brand + '입니다.\n\n' +
          '■ 안내 내용\n' + cleanClause + ' 관련 일정을 안내해 드립니다.\n\n' +
          '이용에 참고해 주시길 바라며, 궁금하신 점은 아래 버튼으로 편하게 확인해 주세요.',
          shortTitle
        ));
        return {
          id: 'qm_' + (idx + 1),
          index: idx + 1,
          category: 'ALIMTALK_INFO',
          template_type: 'ALIMTALK',
          typeLabel: '알림톡',
          typeBadge: '📢 알림톡 (순수 정보성 · 24시간 가능)',
          complianceNote: '순수 정보·공지 안내로 분류되어 24시간 발송 가능합니다. (쿠폰·할인어 사용 불가)',
          title: shortTitle,
          body: safeInfoBody,
          buttonName: '상세 안내 보기',
          sendDate: suggestedDate,
          sendTime24: suggestedTime24,
          intervalDays: intervalDays
        };
      }

      var adBody = '#{이름}님, 안녕하세요! ' + brand + '입니다.\n\n' +
        '✨ ' + cleanClause + ' 소식을 채널 친구분들께 가장 먼저 전해드려요!\n' +
        '지금 아래 버튼을 눌러 자세한 혜택과 참여 방법을 확인해 보세요.';
      return {
        id: 'qm_' + (idx + 1),
        index: idx + 1,
        category: 'AD_MESSAGE',
        template_type: 'FREE_FRIENDTALK',
        typeLabel: '광고',
        typeBadge: '🎁 광고 (혜택·쿠폰·이미지 가능 · 08:00~20:00)',
        complianceNote: '혜택·이벤트·쿠폰·이미지 포함이 가능한 광고 메시지입니다. (오후 8시~오전 8시 야간 발송 제한)',
        title: shortTitle,
        body: adBody,
        buttonName: /쿠폰|할인/.test(clause) ? '혜택 쿠폰 받기' : '이벤트 자세히 보기',
        sendDate: suggestedDate,
        sendTime24: suggestedTime24,
        intervalDays: intervalDays
      };
    });

    var alimCnt = items.filter(function (x) { return x.category === 'ALIMTALK_INFO'; }).length;
    var adCnt = items.length - alimCnt;
    var guideSummary = '총 ' + items.length + '건의 메시지를 카카오 규정에 맞춰 자동 분류했어요 (알림톡 ' + alimCnt + '건 · 광고 ' + adCnt + '건).';
    return sanitizeObject({
      source: 'local',
      items: items,
      guideSummary: guideSummary
    });
  };

  CONSULT.analyzeQuickMessages = function (rawText, ctx) {
    ctx = ctx || {};
    var local = CONSULT.localAnalyzeQuickMessages(rawText, ctx);
    if (!CONSULT.hasAiAvailable(ctx) || String(rawText || '').trim().length < 4) {
      return Promise.resolve(local);
    }

    var brand = String(ctx.brandName || '우리 브랜드').trim() || '우리 브랜드';
    var sys = [
      '당신은 고마워톡 유료 파트너 전담 메시지 기획자입니다.',
      '파트너님의 단발·시리즈 메시지 요청을 최대 3개 메시지로 분리하고, 카카오 심사 규정에 따라 각 메시지를 반드시 ALIMTALK_INFO(알림톡: 순수 정보성·휴무/일정/공지·24시간 가능·쿠폰/할인어 불가) 또는 AD_MESSAGE(광고: 혜택/쿠폰/이벤트/이미지 가능·오후 8시~오전 8시 발송 제한)로 판별해 완성도 높은 초안 원고를 작성하세요.',
      '금지어(' + TOSS_BANNED_LIT + ') 절대 사용 금지. 호칭은 항상 "파트너님"으로 통일하고 공식 용어(알림톡, 광고, 채널 추가 전)만 사용하며, 알림톡 본문에 채널 추가 유도 문구를 절대 넣지 마세요.',
      '출력 JSON만: {"guideSummary":"1줄요약","items":[{"category":"ALIMTALK_INFO|AD_MESSAGE","title":"24자이내제목","body":"완성원고(#{이름}님 포함)","buttonName":"12자이내버튼명","complianceNote":"규정가이드1줄"}]}'
    ].join('\n');

    var user = '[브랜드/채널명] ' + brand + '\n[파트너님 요청]\n' + String(rawText || '').trim() + '\n\nJSON만 출력하세요.';
    return Promise.resolve().then(function () {
      return TOSS.callAI({
        mode: ctx.mode, proxyUrl: ctx.proxyUrl, token: ctx.token,
        system: sys, user: user, temperature: 0.35, maxOutputTokens: 2048
      });
    }).then(function (raw) {
      var o = extractJson(raw);
      if (!o || !Array.isArray(o.items) || !o.items.length) return local;
      var items = o.items.slice(0, 3).map(function (it, idx) {
        var base = local.items[idx] || local.items[0];
        var isAlim = String(it.category || '').toUpperCase() === 'ALIMTALK_INFO';
        // 혹시 AI가 할인/쿠폰 내용을 ALIMTALK_INFO로 잘못 분류했으면 강제 교정
        if (isAlim && /(?:쿠폰|할인|특가|세일|이벤트|프로모션|무료\s*증정)/.test(String(it.title || '') + ' ' + String(it.body || ''))) {
          isAlim = false;
        }
        var rawBody = CONSULT.cleanPartnerText(String(it.body || (base && base.body) || ''));
        var finalBody = isAlim ? stripAlimtalkChannelAddSolicitation(stripAlimtalkPromoCopy(rawBody, it.title || brand)) : rawBody;
        return {
          id: 'qm_' + (idx + 1),
          index: idx + 1,
          category: isAlim ? 'ALIMTALK_INFO' : 'AD_MESSAGE',
          template_type: isAlim ? 'ALIMTALK' : 'FREE_FRIENDTALK',
          typeLabel: isAlim ? '알림톡' : '광고',
          typeBadge: isAlim ? '📢 알림톡 (순수 정보성 · 24시간 가능)' : '🎁 광고 (혜택·쿠폰·이미지 가능 · 08:00~20:00)',
          complianceNote: CONSULT.cleanPartnerText(it.complianceNote || (isAlim
            ? '순수 정보·공지 안내로 24시간 발송 가능합니다. (쿠폰·할인어 사용 불가)'
            : '혜택·쿠폰·이미지 포함이 가능한 광고 메시지입니다. (오후 8시~오전 8시 발송 제한)')),
          title: CONSULT.cleanPartnerText(tFirst(it.title || (base && base.title) || ('메시지 ' + (idx + 1)), 24)),
          body: finalBody,
          buttonName: CONSULT.cleanPartnerText(tFirst(it.buttonName || (base && base.buttonName) || '자세히 보기', 14)),
          sendDate: (base && base.sendDate) || defaultFutureDateStr((idx + 1) * 2),
          sendTime24: (base && base.sendTime24) || '10:00',
          intervalDays: (base && base.intervalDays) || (idx === 0 ? 1 : (idx === 1 ? 3 : 7))
        };
      });
      return sanitizeObject({
        source: 'ai',
        items: items,
        guideSummary: CONSULT.cleanPartnerText(o.guideSummary || local.guideSummary)
      });
    }).catch(function () {
      return local;
    });
  };

  CONSULT.assembleQuickMessageCampaign = function (ctx) {
    ctx = ctx || {};
    var now = new Date();
    var p2 = function (n) { return String(n).padStart(2, '0'); };
    var ymd = now.getFullYear() + p2(now.getMonth() + 1) + p2(now.getDate());
    var partner = ctx.partner || {};
    var rawBrand = String(ctx.brandName || partner.businessName || partner.channel_name || '').trim();
    if (/(?:\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8|\uD30C\uD2B8\uB108\uB2D8)\s*$/.test(rawBrand)) rawBrand = '';
    var channel = rawBrand || '파트너 브랜드 채널';
    var deliveryType = (String(ctx.deliveryType || 'DATE').toUpperCase() === 'INTERVAL') ? 'INTERVAL' : 'DATE';
    var items = Array.isArray(ctx.items) && ctx.items.length ? ctx.items.slice(0, 3) : CONSULT.localAnalyzeQuickMessages(ctx.rawText || '공지 안내', { brandName: channel }).items;
    var baseUrl = 'https://gomawartalk.com';

    var seqList = items.map(function (it, idx) {
      var isAlim = it.category === 'ALIMTALK_INFO' || it.template_type === 'ALIMTALK';
      var tType = isAlim ? 'ALIMTALK' : 'FREE_FRIENDTALK';
      var days = Math.max(1, Number(it.intervalDays) || (idx === 0 ? 1 : (idx === 1 ? 3 : 7)));
      var t24 = it.sendTime24 || '10:00';
      var bodyText = isAlim ? stripAlimtalkChannelAddSolicitation(stripAlimtalkPromoCopy(it.body || '', it.title || channel)) : String(it.body || '');
      return {
        step: idx + 1,
        timing: 'AFTER_' + days + '_DAYS_' + t24.replace(':', ''),
        step_short_label: '+' + days + '일 뒤',
        send_time_label: CONSULT.formatTime24ToKo(t24),
        template_type: tType,
        template_id: TOSS_TEMPLATE_ID,
        has_spotlight_branch: false,
        branch_pair: null,
        branches: [{
          priority: 1,
          condition_desc: '모두 (기존 캠페인 수신자)',
          template_id: TOSS_TEMPLATE_ID,
          variables: { '콘텐츠 제목': tFirst(it.title || channel, 40), '콘텐츠 소개': bodyText },
          sheet_fallback_strings: {},
          image_ratio: '800x400',
          image_copy: { badge: isAlim ? '공지 알림톡' : '이벤트·안내 광고', headline: tFirst(it.title || channel, 28), subtext: channel },
          body_text_400chars: bodyText,
          buttons: [{ name: tFirst(it.buttonName || '자세히 보기', 14), link_type: 'WL', webzine_anchor: '', url: baseUrl }],
          cards_800x600: []
        }]
      };
    });

    var dateList = items.map(function (it, idx) {
      var isAlim = it.category === 'ALIMTALK_INFO' || it.template_type === 'ALIMTALK';
      var tType = isAlim ? 'ALIMTALK' : 'FREE_FRIENDTALK';
      var sDate = it.sendDate || defaultFutureDateStr((idx + 1) * 2);
      var t24 = it.sendTime24 || '10:00';
      var tKo = CONSULT.formatTime24ToKo(t24);
      var bodyText = isAlim ? stripAlimtalkChannelAddSolicitation(stripAlimtalkPromoCopy(it.body || '', it.title || channel)) : String(it.body || '');
      return {
        quick_single_mode: deliveryType === 'DATE',
        slot_index: idx + 1,
        mode: 'ONCE',
        send_date: sDate,
        send_time: t24,
        send_time_ko: tKo,
        send_datetime: sDate + ' ' + t24,
        title: tFirst(it.title || ('지정 발송 ' + (idx + 1)), 28),
        message_hint: it.title || '',
        template_type: tType,
        message_category: isAlim ? 'ALIMTALK_INFO' : 'AD_MESSAGE',
        has_spotlight_branch: false,
        branch_pair: null,
        branches: [{
          priority: 1,
          condition_desc: '기존 고객 전체 동시 발송',
          template_id: TOSS_TEMPLATE_ID,
          variables: { '콘텐츠 제목': tFirst(it.title || channel, 40), '콘텐츠 소개': bodyText },
          sheet_fallback_strings: {},
          image_ratio: '800x400',
          image_copy: { badge: sDate + ' ' + tKo + ' 예약', headline: tFirst(it.title || channel, 28), subtext: channel },
          body_text_400chars: bodyText,
          buttons: [{ name: tFirst(it.buttonName || '자세히 보기', 14), link_type: 'WL', webzine_anchor: '', url: baseUrl }],
          cards_800x600: []
        }]
      };
    });

    var tier = partner.tier || 'Starter';
    var master = {
      source_platform: 'NATIVE',
      credit_balance: null,
      external_mapping: null,
      meta: {
        schema_version: '2.0',
        brand_name: channel,
        campaign_id: ymd + '_' + String(channel).replace(/\s+/g, '') + '_QM',
        created_at: now.toISOString(),
        mode: 'QUICK_MESSAGE',
        quick_delivery_type: deliveryType,
        quick_raw_request: String(ctx.rawText || '').trim(),
        use_webzine: false,
        webzine_base_url: baseUrl,
        source: 'partner_bot_quick_v4',
        skip_image_gen: true,
        generation_mode: 'QUICK_MESSAGE_ONLY',
        auto_generate_visuals: false
      },
      partner_info: {
        kakao_user_id: partner.kakao_user_id || '',
        owner_name: partner.ownerName || '',
        phone: partner.phone || '',
        email: partner.email || '',
        channel_name: channel,
        channel_id_num: '',
        tier: tier,
        current_plan: tier === 'Pro' ? 'PRO' : 'STARTER',
        pro_upgrade_requested: false,
        sub_industry: '파트너 단발·시리즈 퀵 세팅',
        flow_title: deliveryType === 'INTERVAL' ? '기존 캠페인 간격발송 추가 (퀵 모드)' : '특정 날짜·시각 지정 발송 (퀵 모드)',
        industry_code: 'quick_message'
      },
      brand_assets: {
        primary_color: '#182232',
        secondary_color: '#F6F7F9',
        font_theme: 'modern',
        logo_base64: null,
        logo_mode: 'text_auto',
        photo_mode: 'ai_auto',
        partner_photos: [],
        block_images_base64: { block_1: null, block_2: null, block_3: null, block_4: null, block_5: null }
      },
      tab1_basic_settings: {
        channel_name: channel,
        thumbnail_500x280: { badge: '파트너 단발·시리즈 퀵 세팅', headline: tFirst(items[0] ? items[0].title : channel, 28), subtext: '신청페이지 생략 · 메시지 전용 요청' },
        title_30chars: tFirst('[퀵 세팅] ' + (items[0] ? items[0].title : channel), 30),
        description: '신청페이지 생략 — 기존 고객 대상 단발·시리즈 메시지 세팅 요청',
        apply_btn_text: '신청하기',
        cancel_btn_text: '신청취소',
        show_apply_btn: false,
        show_top_bar: true,
        form_only_mode: false,
        failure_notice_alimtalk: true,
        friendtalk_rescue_2times: true,
        marketing_consent_popup: true
      },
      tab2_landing_content: { output_mode: 'FULL', bg_color: '#F6F7F9', use_shorts_landing: false, shorts_youtube_url: '', blocks_1000px: [], branch_links: ['', '', '', '', ''] },
      tab3_application_form: { is_active: false, skip_custom_question: true, form_title: '', form_guide_text: '', questions: [] },
      tab4_interval_messages: {
        enabled: deliveryType === 'INTERVAL',
        quick_single_mode: deliveryType === 'INTERVAL',
        exclude_days: [],
        cadence_type: 'QUICK_SERIES',
        cadence_label: deliveryType === 'INTERVAL' ? '기존 캠페인 간격발송 추가 (퀵 모드)' : '날짜발송 전용 퀵 모드',
        has_video_media: false,
        sequence: seqList
      },
      tab5_date_messages: dateList,
      pinned_consult_notes: Array.isArray(ctx.pinnedConsultNotes) ? ctx.pinnedConsultNotes : [],
      webzine_studio: { webzine_title: channel, sections: [] }
    };
    return sanitizeObject(master);
  };

  // ── V4.3 / V4.6 Phase B (1/5 ~ 5/5) 객관식 보기 선택 + 선택 바탕 수정 & 시리즈 메시지 추천 빌더
  function sanitizeQ2CleanChoiceCard(rawText, sub) {
    var s = toCleanDisplayText(rawText, '');
    if (!s) return '';
    // 이미 깔끔한 "질문 — '보기1' / '보기2' / '보기3'" 형식이면 질문 앞부분의 원문 잡음만 정제
    if (/—\s*'[^']+'/.test(s)) {
      var parts = s.split(/\s*—\s*/);
      var qHead = convertPartnerNarrativeToCustomerQuestion(parts[0], sub);
      var tail = parts.slice(1).join(' — ').trim();
      return (qHead || parts[0].trim()) + ' — ' + tail;
    }
    var parsed = parseSurveyQuestionFromAnswer(s, sub, 0);
    if (parsed && parsed.options && parsed.options.length >= 2) {
      var optsJoined = parsed.options.slice(0, 3).map(function (o) { return "'" + toCleanDisplayText(o.answer_text, '') + "'"; }).filter(Boolean).join(' / ');
      if (optsJoined) return parsed.question_text + ' — ' + optsJoined;
    }
    return '';
  }

  CONSULT.buildFollowUpSeriesRecommendations = function (ctx, roundIndex) {
    ctx = ctx || {};
    var sub = toCleanDisplayText(ctx.refinedCategory || ctx.subIndustry, '우리 사업장');
    var topic = toCleanDisplayText(ctx.coreOffer || ctx.customScenarioInput || (ctx.answers && ctx.answers[1]) || sub, sub);
    var shortTopic = tFirst(topic, 24);
    var toneHint = String(ctx.toneStyle || ctx.campaignConcept || '');
    var isFun = /유쾌|위트|재밌|재미|밸런스|테스트|퀴즈/.test(toneHint);
    var csdF = (ctx.customScenarioData && typeof ctx.customScenarioData === 'object') ? ctx.customScenarioData : {};
    var rawKP = (Array.isArray(ctx.keyPillars) && ctx.keyPillars.length)
      ? ctx.keyPillars
      : (Array.isArray(csdF.keyPillars) ? csdF.keyPillars : []);
    var kp = rawKP.map(function (p) { return toCleanDisplayText(p, ''); }).filter(Boolean).slice(0, 6);
    var kpEarly = kp.length >= 2 ? kp.slice(0, Math.min(3, kp.length - 1)).join('·') : '';
    var kpMid = kp.length >= 4 ? kp[Math.min(3, kp.length - 2)] : (kp[2] || '');
    var kpLate = kp.length >= 4 ? kp.slice(Math.min(4, kp.length - 1)).join('·') : (kp[kp.length - 1] || '');
    var batchQ4 = (ctx.customExamplesMap && Array.isArray(ctx.customExamplesMap[4])) ? ctx.customExamplesMap[4] : [];
    var idx = Math.max(0, Math.min(2, Number(roundIndex) || 0));

    var rec0 = toCleanDisplayText(batchQ4[idx], '');
    if (idx === 0) {
      return [
        {
          badge: kpEarly ? '✨ 추천 1 · 핵심 관찰·1차' : '✨ 추천 1 · 후기·신뢰',
          title: kpEarly ? (tFirst(kpEarly, 20) + ' 핵심 가이드') : (isFun ? '1분 만에 읽히는 짤막 꿀팁 가이드' : '실제 후기 & 핵심 신뢰 안내'),
          offsetDays: 1,
          hour: 9,
          minute: 0,
          message: rec0 || (kpEarly
            ? ('어제 신청해 주신 \'' + shortTopic + '\' 첫 번째 후속 안내예요. 일상에서 바로 확인할 수 있는 ' + kpEarly + ' 핵심 관찰 포인트를 정리해 보내드립니다.')
            : (isFun
              ? ('어제 참여해 주신 ' + sub + ' 테스트 결과, 흥미로우셨나요? 오늘은 1분 만에 바로 써먹는 \'' + shortTopic + '\' 핵심 꿀팁 3가지를 가볍게 정리해 보내드려요!')
              : ('어제 신청해 주신 \'' + shortTopic + '\' 잘 확인하셨나요? 실제 이용 고객님들이 가장 만족하신 생생 후기와 핵심 포인트를 보내드립니다.')))
        },
        {
          badge: '추천 2 · 맞춤 체크리스트',
          title: '신청 고객 전용 핵심 체크리스트',
          offsetDays: 1,
          hour: 10,
          minute: 0,
          message: '처음 시작하실 때 놓치기 쉬운 ' + sub + ' 필수 체크리스트 3가지를 정리했어요. 1분만 투자해 확인해 보세요!'
        },
        {
          badge: '추천 3 · Q&A 해소',
          title: '자주 묻는 질문 TOP 3 안내',
          offsetDays: 2,
          hour: 11,
          minute: 0,
          message: sub + ' 신청자분들이 가장 많이 물어보시는 질문 TOP 3와 솔직한 답변을 한눈에 보기 쉽게 정리해 보내드립니다.'
        }
      ];
    }
    if (idx === 1) {
      return [
        {
          badge: kpMid ? '✨ 추천 1 · 실천 코칭·2차' : '✨ 추천 1 · 맞춤 혜택',
          title: kpMid ? (tFirst(kpMid, 22) + ' 안내') : (isFun ? '채널 친구 전용 깜짝 혜택 오픈' : '채널 친구 전용 특별 혜택 안내'),
          offsetDays: 3,
          hour: 10,
          minute: 0,
          message: rec0 || (kpMid
            ? ('두 번째 후속 안내예요. ' + sub + '에서 강조하는 ' + kpMid + ' 실천 방법과 실제 적용 팁을 정리해 보내드립니다.')
            : (isFun
              ? ('기다리셨죠? ' + sub + ' 채널 친구분들께만 살짝 열어드리는 \'' + shortTopic + '\' 깜짝 우대 혜택을 챙겨가세요!')
              : (sub + ' 채널 친구님께만 드리는 \'' + shortTopic + '\' 특별 우대 혜택과 맞춤 상담 우선 예약 링크를 보내드립니다.')))
        },
        {
          badge: '추천 2 · 비교·사례',
          title: '유형별 추천 구성·성공 사례',
          offsetDays: 3,
          hour: 14,
          minute: 0,
          message: '나와 비슷한 고민을 가졌던 고객님들은 어떻게 해결했을까요? ' + sub + ' 실제 진행 사례와 추천 구성을 비교해 보세요.'
        },
        {
          badge: '추천 3 · 체험 초대',
          title: '부담 없는 1:1 체험·상담 초대',
          offsetDays: 4,
          hour: 10,
          minute: 0,
          message: '아직 망설여지신다면 먼저 가볍게 1:1 안내부터 받아보세요. ' + sub + ' 담당 매니저가 편하게 도와드립니다.'
        }
      ];
    }
    return [
      {
        badge: kpLate ? '✨ 추천 1 · 근거·상담 연결' : '✨ 추천 1 · 마감 리마인드',
        title: kpLate ? (tFirst(kpLate, 22) + ' & 1:1 상담') : '혜택 마감 전 마지막 방문·예약 안내',
        offsetDays: 3,
        hour: 10,
        minute: 0,
        message: rec0 || (kpLate
          ? ('세 번째 안내로 ' + kpLate + ' 핵심 내용과 부담 없는 1:1 개별 상담 연결 링크를 정리해 보내드립니다.')
          : ('신청해 주신 \'' + shortTopic + '\' 전용 혜택 마감이 얼마 남지 않았어요! 놓치기 전에 아래 링크에서 편한 일정을 잡아보세요.'))
      },
      {
        badge: '추천 2 · 재방문 챙김',
        title: '일주일 뒤 안부 & 1:1 재상담',
        offsetDays: 7,
        hour: 11,
        minute: 0,
        message: '잘 지내고 계신가요? ' + sub + ' 이용 중 궁금한 점이 생기셨다면 언제든 편하게 카톡으로 물어보세요!'
      },
      {
        badge: '추천 3 · VIP 안내',
        title: '이달 추천 프로그램·신규 소식',
        offsetDays: 7,
        hour: 15,
        minute: 0,
        message: sub + '에서 이번 달 가장 인기 있는 구성과 신규 소식을 채널 친구분들께 가장 먼저 안내해 드립니다.'
      }
    ];
  };

  CONSULT.buildScheduledSeriesRecommendations = function (ctx) {
    ctx = ctx || {};
    var sub = toCleanDisplayText(ctx.subIndustry, '우리 사업장');
    var topic = toCleanDisplayText(ctx.customScenarioInput || (ctx.answers && ctx.answers[1]) || sub, sub);
    var shortTopic = tFirst(topic, 24);
    var toneHint = String(ctx.toneStyle || ctx.campaignConcept || '');
    var isFun = /유쾌|위트|재밌|재미|밸런스|테스트|퀴즈/.test(toneHint);
    var batchQ5 = (ctx.customExamplesMap && Array.isArray(ctx.customExamplesMap[5])) ? ctx.customExamplesMap[5] : [];
    var base = getTodayBaseDate();
    var nextMonthFirst = new Date(base.getFullYear(), base.getMonth() + 1, 1);
    var d1 = defaultFutureDateStr(7);
    var d2 = defaultFutureDateStr(14);
    var d3 = ensureFutureDateYmd(formatDateToYmd(nextMonthFirst), 21);

    return [
      {
        badge: '✨ 추천 1 · 마감·혜택 안내',
        title: '마감·혜택 안내',
        date: d1,
        time: '10:00',
        message: toCleanDisplayText(batchQ5[0], '') || (isFun
          ? ('놓치면 살짝 아쉬운 ' + sub + ' \'' + shortTopic + '\' 깜짝 혜택 마감이 다가왔어요! 오늘 안에 가볍게 챙겨가세요.')
          : (sub + ' \'' + shortTopic + '\' 이달 한정 특별 혜택 마감 임박 안내와 우선 예약 링크를 신청자 전원에게 발송합니다.'))
      },
      {
        badge: '추천 2 · 사전·일정 안내',
        title: '사전·일정 안내',
        date: d2,
        time: '09:30',
        message: toCleanDisplayText(batchQ5[1], '') || (sub + ' \'' + shortTopic + '\' 주요 일정·준비 사항 및 오시는 길 안내를 신청자 전원에게 정각 동시 발송합니다.')
      },
      {
        badge: '추천 3 · 시즌·월말 안내',
        title: '시즌·월말 안내',
        date: d3,
        time: '10:00',
        message: toCleanDisplayText(batchQ5[2], '') || ('새로운 달을 맞아 ' + sub + '에서 준비한 시즌 추천 구성과 채널 친구 전용 특별 소식을 가장 먼저 전해드립니다.')
      }
    ];
  };

  CONSULT.buildPhaseBStepOptions = function (qNum, ctx) {
    ctx = ctx || {};
    var pack = CONSULT.buildLocalQuestionPack(qNum, ctx);
    var chips = (pack && Array.isArray(pack.exampleChips) ? pack.exampleChips : [])
      .map(function (c) { return toCleanDisplayText(c, ''); })
      .filter(Boolean)
      .slice(0, 3);
    var prefilled = toCleanDisplayText(ctx.prefilledAnswer, '');
    var sub = toCleanDisplayText(ctx.subIndustry, '맞춤 캠페인');

    // Phase A에서 이미 도출된 맞춤 초안이 있고 기존 보기와 다르면 1번 추천 보기로 승격 (단, Q2는 순수 질문+선택지 형식만 허용!)
    if (prefilled && prefilled.length >= 6 && !/건너뛰기|안 보냄|추가 질문 없이/.test(prefilled)) {
      var cleanPre = qNum === 3
        ? sanitizeQ3ExampleChip(stripAlimtalkPromoCopy(prefilled, sub))
        : (qNum === 2 ? sanitizeQ2CleanChoiceCard(prefilled, sub) : prefilled);
      if (cleanPre && cleanPre.length >= 6) {
        var dupIdx = chips.findIndex(function (c) { return c.trim() === cleanPre.trim(); });
        if (dupIdx === -1) {
          chips = [cleanPre].concat(chips.slice(0, 2));
        } else if (dupIdx > 0) {
          chips.splice(dupIdx, 1);
          chips.unshift(cleanPre);
        }
      }
    }

    if (qNum === 2) {
      chips = chips.map(function (c) {
        return sanitizeQ2CleanChoiceCard(c, sub) || c;
      }).filter(Boolean);
    } else if (qNum === 3) {
      chips = chips.map(function (c) {
        return sanitizeQ3ExampleChip(stripAlimtalkPromoCopy(c, sub));
      }).filter(Boolean);
    }

    var q4Presets = [
      { preset: 'D1_D3', label: '1일 · 3일 뒤 연속 발송', days: [1, 3] },
      { preset: 'D3', label: '3일 뒤 맞춤 후속 발송', days: [3] },
      { preset: 'D7', label: '7일(일주일) 뒤 리마인드', days: [7] }
    ];
    var q5Badges = ['마감·혜택 안내', '사전·일정 안내', '시즌·월말 안내'];
    var q5Offsets = [7, 14, 21];
    var q5Times = ['10:00', '09:30', '10:00'];

    var trimWordSafe = function (s, maxLen) {
      var chars = Array.from(String(s || '').trim());
      if (chars.length <= maxLen) return chars.join('');
      var cut = chars.slice(0, maxLen).join('');
      var sp = cut.lastIndexOf(' ');
      return (sp >= Math.floor(maxLen * 0.55) ? cut.slice(0, sp) : cut).trim() + '…';
    };

    var makeCardTitle = function (text, idx) {
      var raw = String(text || '').replace(/\s+/g, ' ').trim();
      if (qNum === 2) {
        var parts = raw.split(/\s*—\s*/);
        return trimWordSafe(parts[0] || raw, 28);
      }
      if (qNum === 4) {
        return q4Presets[idx] ? q4Presets[idx].label : ('추천 간격 ' + (idx + 1));
      }
      if (qNum === 5) {
        return q5Badges[idx] || ('추천 일정 ' + (idx + 1));
      }
      var first = raw.split(/[.!?]\s+/)[0] || raw;
      return trimWordSafe(first, 28);
    };

    var options = chips.slice(0, 3).map(function (txt, idx) {
      var cleanTxt = toCleanDisplayText(txt, '');
      var badge = idx === 0 ? '✨ 추천 1' : ('추천 ' + (idx + 1));
      var opt = {
        id: 'opt_' + qNum + '_' + idx,
        index: idx,
        badge: badge,
        isRecommended: idx === 0,
        title: makeCardTitle(cleanTxt, idx),
        text: cleanTxt,
        isSkip: false
      };
      if (qNum === 4) {
        var p4 = q4Presets[idx] || q4Presets[0];
        var h4 = CONSULT.autoTossScheduleHints(txt);
        opt.intervalPreset = (h4 && h4.interval && h4.interval.preset) ? h4.interval.preset : p4.preset;
        opt.intervalLabel = (h4 && h4.interval && h4.interval.label) ? h4.interval.label : p4.label;
        opt.intervalDays = (h4 && h4.interval && h4.interval.days) ? h4.interval.days : p4.days;
      }
      if (qNum === 5) {
        var h5 = CONSULT.autoTossScheduleHints(txt);
        var rawSuggested = (h5 && h5.dateReservation && h5.dateReservation.date)
          ? h5.dateReservation.date
          : defaultFutureDateStr(q5Offsets[idx] || 7);
        opt.suggestedDate = ensureFutureDateYmd(rawSuggested, q5Offsets[idx] || 7);
        opt.suggestedTime24 = (h5 && h5.dateReservation && h5.dateReservation.time24)
          ? h5.dateReservation.time24
          : (q5Times[idx] || '10:00');
      }
      return opt;
    });

    if (qNum === 2) {
      options.push({
        id: 'skip',
        index: 3,
        badge: '선택',
        title: '건너뛰기 (질문 없이 이름·연락처만 받기)',
        text: '추가 질문 없이 이름·연락처만 간단히 받기',
        isSkip: true
      });
    } else if (qNum === 4) {
      options.push({
        id: 'skip',
        index: 3,
        badge: '선택',
        title: '건너뛰기 (며칠 뒤 자동 카톡 안 보냄)',
        text: '며칠 뒤 자동 카톡은 안 보냄 (건너뛰기)',
        isSkip: true,
        intervalPreset: 'SKIP'
      });
    } else if (qNum === 5) {
      options.push({
        id: 'skip',
        index: 3,
        badge: '선택',
        title: '건너뛰기 (특정 날짜 지정 발송 안 함)',
        text: '날짜 지정 카톡은 안 보냄 (건너뛰기)',
        isSkip: true
      });
    }

    return {
      qNum: qNum,
      pack: pack,
      options: options
    };
  };

  // ★ V5.1-Step1 방향 잡기 결과 기반 5개 탭 자동 배치 초안 생성기 (1/5~5/5 재질문 방지)
  CONSULT.buildFiveTabHitlDrafts = function (ctx) {
    ctx = ctx || {};
    var sub = toCleanDisplayText(ctx.refinedCategory || ctx.subIndustry, '우리 사업장');
    var target = toCleanDisplayText(ctx.targetAudience || ctx.targetPainPoint, sub + ' 관심 고객');
    var offer = toCleanDisplayText(ctx.coreOffer || ctx.cleanTopic || ctx.customScenarioInput, sub + ' 맞춤 안내');
    var goal = toCleanDisplayText(ctx.conversionGoal, '상담·방문 신청 연결');
    var pre = ctx.prefilledAnswers || {};

    var tab1Copy = toCleanDisplayText(pre[1], '') ||
      (target + '을(를) 위한 ' + offer + ' 안내 (' + goal + ')');
    var tab2Q = toCleanDisplayText(pre[2], '') ||
      '현재 가장 관심 있거나 궁금한 항목을 선택해 주세요 — \'빠른 상담·예약 희망\' / \'상세 안내 자료 먼저 보기\' / \'비용·일정 문의\'';
    var tab3Raw = toCleanDisplayText(pre[3], '') ||
      ('신청이 정상 접수되었습니다. 요청하신 ' + tFirst(offer, 28) + ' 관련 상세 안내와 이용 절차를 바로 확인하실 수 있습니다.');
    var tab3Msg = stripAlimtalkPromoCopy(tab3Raw, sub);
    var brandForGreet = CONSULT.cleanBrandName(ctx.brandName);
    if (brandForGreet && !/^안녕하세요/.test(tab3Msg)) tab3Msg = '안녕하세요, ' + brandForGreet + '입니다. ' + tab3Msg;

    return {
      tab1_landing: {
        draft_copy: CONSULT.cleanPartnerText(tab1Copy),
        partner_edited: false,
        partner_memo: '',
        must_use_images: [],
        reference_images: []
      },
      tab2_questions: {
        draft_questions: CONSULT.cleanPartnerText(tab2Q),
        partner_edited: false,
        partner_memo: ''
      },
      tab3_first_alimtalk: {
        draft_message: CONSULT.cleanPartnerText(tab3Msg),
        partner_edited: false,
        partner_memo: '',
        actual_links: [],
        images: []
      },
      tab4_delay_alimtalk: {
        draft_series: [],
        partner_edited: false,
        partner_memo: '',
        actual_links: []
      },
      tab5_date_alimtalk: {
        draft_series: [],
        partner_edited: false,
        partner_memo: '',
        actual_links: []
      }
    };
  };

  // ★ V5.1.1 브랜드명 정리 (앞뒤 공백 · 선행 @ · 감싼 따옴표 제거)
  CONSULT.cleanBrandName = function (raw) {
    var s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    s = s.replace(/^[@＠\s]+/, '').replace(/^["'“”‘’「『\[]+|["'“”‘’」』\]]+$/g, '').trim();
    return s.slice(0, 40);
  };

  // ★ V5.1.1 파트너가 직접 언급한 발송 간격(일) 추출 — 없으면 0
  CONSULT.extractExplicitIntervalDays = function (text) {
    var s = String(text || '');
    if (!s) return 0;
    if (/일주일|1\s*주일|한\s*주에|주\s*1\s*회|매주|7\s*일\s*(?:마다|간격|뒤|후|주기|에\s*한)/.test(s)) return 7;
    if (/열흘|10\s*일\s*(?:마다|간격|뒤|후|주기|에\s*한)/.test(s)) return 10;
    if (/이틀|2\s*일\s*(?:마다|간격|뒤|후|주기|에\s*한)/.test(s)) return 2;
    if (/사흘|3\s*일\s*(?:마다|간격|뒤|후|주기|에\s*한)/.test(s)) return 3;
    var m = s.match(/(\d{1,2})\s*일\s*(?:마다|간격|뒤|후|주기|에\s*한)/);
    if (m) {
      var n = parseInt(m[1], 10);
      if (n >= 1 && n <= 30) return n;
    }
    return 0;
  };

  // ★ V5.1.1 며칠뒤 알림톡 추천: 기본 '1일 뒤' (명시 주기가 있으면 우선) + 브랜드 인사말
  (function () {
    var origFollow = CONSULT.buildFollowUpSeriesRecommendations;
    var origSched = CONSULT.buildScheduledSeriesRecommendations;
    var greet = function (msg, brand) {
      var m = String(msg || '');
      if (!brand || !m || /^안녕하세요/.test(m)) return m;
      return '안녕하세요, ' + brand + '입니다. ' + m;
    };
    if (typeof origFollow === 'function') {
      CONSULT.buildFollowUpSeriesRecommendations = function (ctx, roundIndex) {
        var recs = origFollow.call(CONSULT, ctx, roundIndex) || [];
        var brand = CONSULT.cleanBrandName(ctx && ctx.brandName);
        var days = Number(ctx && ctx.preferredIntervalDays) || 1;
        return recs.map(function (r) {
          return Object.assign({}, r, { offsetDays: days, message: greet(r.message, brand) });
        });
      };
    }
    var origStepOpts = CONSULT.buildPhaseBStepOptions;
    if (typeof origStepOpts === 'function') {
      CONSULT.buildPhaseBStepOptions = function (qNum, ctx) {
        var out = origStepOpts.call(CONSULT, qNum, ctx);
        var brand = CONSULT.cleanBrandName(ctx && ctx.brandName);
        if (Number(qNum) === 3 && brand && out && Array.isArray(out.options)) {
          out = Object.assign({}, out, {
            options: out.options.map(function (o) {
              return (o && !o.isSkip && o.text) ? Object.assign({}, o, { text: greet(o.text, brand) }) : o;
            })
          });
        }
        return out;
      };
    }
    if (typeof origSched === 'function') {
      CONSULT.buildScheduledSeriesRecommendations = function (ctx, roundIndex) {
        var recs = origSched.call(CONSULT, ctx, roundIndex) || [];
        var brand = CONSULT.cleanBrandName(ctx && ctx.brandName);
        return recs.map(function (r) { return Object.assign({}, r, { message: greet(r.message, brand) }); });
      };
    }
  })();
  // 정적 헬퍼 노출
  RagInterviewEngine.CAMPAIGN_DIRECTION_CATEGORIES_6 = CAMPAIGN_DIRECTION_CATEGORIES_6;
  RagInterviewEngine.detectCampaignDirectionCategory6 = detectCampaignDirectionCategory6;
  RagInterviewEngine.extractConversionGoalLocal = extractConversionGoalLocal;
  RagInterviewEngine.stripPhaseACopywritingQuestions = stripPhaseACopywritingQuestions;
  RagInterviewEngine.buildFiveTabHitlDrafts = CONSULT.buildFiveTabHitlDrafts;
  CONSULT.CAMPAIGN_DIRECTION_CATEGORIES_6 = CAMPAIGN_DIRECTION_CATEGORIES_6;
  CONSULT.detectCampaignDirectionCategory6 = detectCampaignDirectionCategory6;
  CONSULT.extractConversionGoalLocal = extractConversionGoalLocal;
  CONSULT.stripPhaseACopywritingQuestions = stripPhaseACopywritingQuestions;
  RagInterviewEngine.DEFAULT_MODEL = DEFAULT_MODEL;
  RagInterviewEngine.DEFAULT_PROXY_URL = DEFAULT_PROXY_URL;
  RagInterviewEngine.MAX_THINKING_BUDGET = MAX_THINKING_BUDGET;
  RagInterviewEngine.isLiveAiBlockedForTest = isLiveAiBlockedForTest;
  RagInterviewEngine.capThinkingBudget = capThinkingBudget;
  RagInterviewEngine.getTodayBaseDate = getTodayBaseDate;
  RagInterviewEngine.ensureFutureDateYmd = ensureFutureDateYmd;
  RagInterviewEngine.defaultFutureDateStr = defaultFutureDateStr;
  RagInterviewEngine.normalizeFollowUpSeries = normalizeFollowUpSeries;
  RagInterviewEngine.normalizeScheduledSeries = normalizeScheduledSeries;
  RagInterviewEngine.detectToneDirective = detectToneDirective;
  RagInterviewEngine.cleanUnsupportedReasonText = cleanUnsupportedReasonText;
  RagInterviewEngine.LANDING_STYLE_KEYS = LANDING_STYLE_KEYS;
  RagInterviewEngine.LANDING_PERSUASION_STYLES = LANDING_PERSUASION_STYLES;
  RagInterviewEngine.normalizeLandingStyle = normalizeLandingStyle;
  RagInterviewEngine.recommendLandingStyle = recommendLandingStyle;
  RagInterviewEngine.enforceAdminTitleLimit = enforceAdminTitleLimit;
  RagInterviewEngine.stripInternalBackEndMeta = stripInternalBackEndMeta;
  RagInterviewEngine.deduplicateHeroSlots = deduplicateHeroSlots;
  RagInterviewEngine.buildSection4SpaceVisualPromptKo = buildSection4SpaceVisualPromptKo;
  RagInterviewEngine.stripPhaseAFlowMentions = stripPhaseAFlowMentions;
  CONSULT.LANDING_STYLE_KEYS = LANDING_STYLE_KEYS;
  CONSULT.LANDING_PERSUASION_STYLES = LANDING_PERSUASION_STYLES;
  CONSULT.normalizeLandingStyle = normalizeLandingStyle;
  CONSULT.recommendLandingStyle = recommendLandingStyle;
  CONSULT.enforceAdminTitleLimit = enforceAdminTitleLimit;
  CONSULT.stripInternalBackEndMeta = stripInternalBackEndMeta;
  CONSULT.deduplicateHeroSlots = deduplicateHeroSlots;
  CONSULT.buildSection4SpaceVisualPromptKo = buildSection4SpaceVisualPromptKo;
  CONSULT.stripPhaseAFlowMentions = stripPhaseAFlowMentions;
  CONSULT.ensureFutureDateYmd = ensureFutureDateYmd;
  CONSULT.defaultFutureDateStr = defaultFutureDateStr;
  CONSULT.normalizeFollowUpSeries = normalizeFollowUpSeries;
  CONSULT.normalizeScheduledSeries = normalizeScheduledSeries;
  CONSULT.cleanUnsupportedReasonText = cleanUnsupportedReasonText;
  RagInterviewEngine.getConfig = getConfig;
  RagInterviewEngine.saveConfig = saveConfig;
  RagInterviewEngine.saveBridgeCampaign = saveBridgeCampaign;
  RagInterviewEngine.getBridgeCampaign = getBridgeCampaign;
  RagInterviewEngine.discoverActiveModels = discoverActiveModels;
  RagInterviewEngine.detectSmartEditorialTheme = detectSmartEditorialTheme;
  RagInterviewEngine.detectCampaignCadence = detectCampaignCadence;
  RagInterviewEngine.detectVideoMedia = detectVideoMedia;
  RagInterviewEngine.isMechanicalBranchCopy = isMechanicalBranchCopy;
  RagInterviewEngine.buildSpotlightBranchPair = buildSpotlightBranchPair;
  RagInterviewEngine.applyOnePointSpotlightBranch = applyOnePointSpotlightBranch;
  RagInterviewEngine.parseSurveyQuestionFromAnswer = parseSurveyQuestionFromAnswer;
  RagInterviewEngine.extractSurveyOptionsFromText = extractSurveyOptionsFromText;
  RagInterviewEngine.convertPartnerNarrativeToCustomerQuestion = convertPartnerNarrativeToCustomerQuestion;
  RagInterviewEngine.extractPromoOfferFromAnswers = extractPromoOfferFromAnswers;
  RagInterviewEngine.stripAlimtalkPromoCopy = stripAlimtalkPromoCopy;
  RagInterviewEngine.sanitizeQ3ExampleChip = sanitizeQ3ExampleChip;
  RagInterviewEngine.cleanSpeechFillers = CONSULT.cleanSpeechFillers;
  RagInterviewEngine.extractSmartBusinessProfile = CONSULT.extractSmartBusinessProfile;
  RagInterviewEngine.buildPhaseBStepOptions = CONSULT.buildPhaseBStepOptions;
  RagInterviewEngine.autoTossScheduleHints = CONSULT.autoTossScheduleHints;
  RagInterviewEngine.callGemini = callGemini;
  RagInterviewEngine.generateImage = generateImage;
  RagInterviewEngine.translateKoreanToImagePrompt = translateKoreanToImagePrompt;
  RagInterviewEngine.buildEnglishImagePrompt = buildEnglishImagePrompt;
  RagInterviewEngine.ensureImagePromptSuffix = ensureImagePromptSuffix;
  RagInterviewEngine.extractJson = extractJson;
  RagInterviewEngine.toCleanDisplayText = toCleanDisplayText;
  RagInterviewEngine.sanitizeText = sanitizeText;
  RagInterviewEngine.sanitizeObject = sanitizeObject;
  RagInterviewEngine.detectQuestionIntent = detectQuestionIntent;
  RagInterviewEngine.searchKnowledge = searchKnowledge;
  RagInterviewEngine.normalizePhone = TOSS.normalizePhone;
  /* ─────────────────────────────────────────────────────────────
   * V6.0 파트너 셀프 수정 루프 & 조종석 클라우드 동기화 공용 스키마/디프/알림톡 변수 헬퍼
   * ───────────────────────────────────────────────────────────── */
  var PARTNER_EDIT = {};
  PARTNER_EDIT.DRAFT_FREE_EDIT_LIMIT = 3;
  PARTNER_EDIT.HUB_RECENT_WINDOW_DAYS = 30;
  PARTNER_EDIT.HUB_RECENT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000; // 30일 (720시간)
  PARTNER_EDIT.FREE_EDIT_WINDOW_HOURS = 168; // 레거시 호환 상수
  PARTNER_EDIT.FREE_EDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

  function peCleanStr(v) {
    return String(v === null || v === undefined ? '' : v).trim();
  }

  function peFingerprintMedia(val) {
    if (!val) return '';
    var s = String(val).trim();
    if (!s) return '';
    if (s.length <= 80) return s;
    return 'IMG:' + s.length + ':' + s.slice(0, 32) + ':' + s.slice(-32);
  }

  function peParseKstTimestampMs(raw) {
    if (raw === null || raw === undefined || raw === '') return 0;
    if (typeof raw === 'number' && isFinite(raw) && raw > 0) return raw;
    if (Object.prototype.toString.call(raw) === '[object Date]' && !isNaN(raw.getTime())) return raw.getTime();
    var s = String(raw).trim();
    if (!s) return 0;
    var m = s.match(/^(\d{4})[-\/\.]\s*(\d{1,2})[-\/\.]\s*(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
    if (m) {
      // KST (UTC+9) 기준 고정 해석
      var utcMs = Date.UTC(
        parseInt(m[1], 10),
        parseInt(m[2], 10) - 1,
        parseInt(m[3], 10),
        m[4] ? parseInt(m[4], 10) : 0,
        m[5] ? parseInt(m[5], 10) : 0,
        m[6] ? parseInt(m[6], 10) : 0
      ) - (9 * 60 * 60 * 1000);
      return isFinite(utcMs) ? utcMs : 0;
    }
    var fb = new Date(s).getTime();
    return isFinite(fb) ? fb : 0;
  }

  PARTNER_EDIT.parseKstTimestampMs = peParseKstTimestampMs;

  PARTNER_EDIT.evaluateRevisionPolicy = function (meta, nowMsOpt) {
    var m = (meta && typeof meta === 'object') ? meta : {};
    var rawMeta = (m.rawMeta && typeof m.rawMeta === 'object') ? m.rawMeta : {};
    var settingStatus = peCleanStr(m.settingStatus || m.confirmStatus || '');
    var completedAtStr = peCleanStr(m.completedAt || rawMeta.completedAt || '');
    var completedAtMs = (typeof m.completedAtMs === 'number' && isFinite(m.completedAtMs) && m.completedAtMs > 0)
      ? m.completedAtMs
      : peParseKstTimestampMs(completedAtStr);
    var isCompleted = !!(settingStatus === '세팅완료' || completedAtStr || completedAtMs > 0);
    var settingConfirmed = !!(m.settingConfirmed === true || rawMeta.settingConfirmed === true);
    var settingRequestedAt = peCleanStr(m.settingRequestedAt || rawMeta.settingRequestedAt || '');
    var isPostSettingRequest = !!(isCompleted || settingConfirmed);

    var draftEditCount = (typeof m.draftEditCount === 'number' && isFinite(m.draftEditCount))
      ? Math.max(0, Math.floor(m.draftEditCount))
      : ((typeof rawMeta.draftEditCount === 'number' && isFinite(rawMeta.draftEditCount)) ? Math.max(0, Math.floor(rawMeta.draftEditCount)) : 0);
    var postCount = Math.max(0, parseInt(m.postCompleteEditCount, 10) || 0);
    var freeLimit = PARTNER_EDIT.DRAFT_FREE_EDIT_LIMIT;
    var freeRemaining = isPostSettingRequest ? 0 : Math.max(0, freeLimit - draftEditCount);

    if (!isPostSettingRequest && draftEditCount < freeLimit) {
      return {
        phase: 'DRAFT_FREE',
        isPostSettingRequest: false,
        isCompleted: false,
        settingConfirmed: false,
        settingRequestedAt: '',
        creditCost: 0,
        freeEditEligible: true,
        consumesFreeSlot: true,
        consumesDraftFreeSlot: true,
        draftEditCount: draftEditCount,
        freeDraftEditsLimit: freeLimit,
        freeDraftEditsRemaining: freeRemaining,
        postCompleteEditCount: postCount,
        completedAt: '',
        reason: 'DRAFT_FREE_EDIT',
        badgeText: '무료 수정 ' + freeRemaining + '회 남음',
        bannerText: '시안 검토 단계 · 무료 수정 ' + freeLimit + '회 중 ' + freeRemaining + '회 남음'
      };
    }

    if (!isPostSettingRequest) {
      return {
        phase: 'DRAFT_PAID',
        isPostSettingRequest: false,
        isCompleted: false,
        settingConfirmed: false,
        settingRequestedAt: '',
        creditCost: 1,
        freeEditEligible: false,
        consumesFreeSlot: false,
        consumesDraftFreeSlot: false,
        draftEditCount: draftEditCount,
        freeDraftEditsLimit: freeLimit,
        freeDraftEditsRemaining: 0,
        postCompleteEditCount: postCount,
        completedAt: '',
        reason: 'DRAFT_FREE_EXHAUSTED',
        badgeText: '무료 ' + freeLimit + '회 소진 · 수정 시 1회 차감',
        bannerText: '시안 무료 수정(' + freeLimit + '회) 소진 · 추가 수정 시 월 이용횟수 1회 차감'
      };
    }

    return {
      phase: isCompleted ? 'POST_COMPLETE_PAID' : 'POST_SETTING_PAID',
      isPostSettingRequest: true,
      isCompleted: isCompleted,
      settingConfirmed: settingConfirmed,
      settingRequestedAt: settingRequestedAt,
      creditCost: 1,
      freeEditEligible: false,
      consumesFreeSlot: false,
      consumesDraftFreeSlot: false,
      draftEditCount: draftEditCount,
      freeDraftEditsLimit: freeLimit,
      freeDraftEditsRemaining: 0,
      postCompleteEditCount: postCount,
      completedAt: completedAtStr,
      reason: isCompleted ? 'POST_COMPLETE_PAID' : 'POST_SETTING_REQUEST_PAID',
      badgeText: '수정 시 1회 차감',
      bannerText: '세팅 요청 확정됨 · 내용 수정 시 월 이용횟수 1회 차감'
    };
  };

  PARTNER_EDIT.partitionHubCampaigns = function (campaigns, nowMsOpt) {
    var list = Array.isArray(campaigns) ? campaigns : [];
    var nowMs = (typeof nowMsOpt === 'number' && isFinite(nowMsOpt) && nowMsOpt > 0) ? nowMsOpt : Date.now();
    var recent = [];
    var past = [];
    var resolveSortTs = function (item) {
      if (!item || typeof item !== 'object') return 0;
      var nums = [item.sortTsMs, item.updatedAtMs, item.createdAtMs, item.completedAtMs];
      var best = 0;
      for (var ni = 0; ni < nums.length; ni++) {
        var nv = Number(nums[ni]);
        if (isFinite(nv) && nv > best) best = nv;
      }
      var strs = [item.updatedAt, item.cloudSavedAt, item.createdAt, item.originalCreatedAt, item.completedAt];
      for (var si = 0; si < strs.length; si++) {
        var pv = peParseKstTimestampMs(strs[si]);
        if (isFinite(pv) && pv > best) best = pv;
      }
      return best;
    };
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c) continue;
      var st = peCleanStr(c.settingStatus || '');
      var disp = peCleanStr(c.displayStatus || '');
      var isDone = (st === '세팅완료' || disp === '세팅완료');
      if (!isDone) {
        recent.push(c);
        continue;
      }
      var refMs = (typeof c.completedAtMs === 'number' && isFinite(c.completedAtMs) && c.completedAtMs > 0)
        ? c.completedAtMs
        : (
          peParseKstTimestampMs(c.completedAt) ||
          peParseKstTimestampMs(c.cloudSavedAt) ||
          peParseKstTimestampMs(c.updatedAt) ||
          peParseKstTimestampMs(c.createdAt) ||
          peParseKstTimestampMs(c.originalCreatedAt)
        );
      if (refMs > 0 && (nowMs - refMs) > PARTNER_EDIT.HUB_RECENT_WINDOW_MS) {
        past.push(c);
      } else {
        recent.push(c);
      }
    }
    var sortDesc = function (a, b) {
      return resolveSortTs(b) - resolveSortTs(a);
    };
    recent.sort(sortDesc);
    past.sort(sortDesc);
    return {
      recent: recent,
      past: past
    };
  };

  PARTNER_EDIT.extractAlimtalkVariableNames = function (text, existingVarsOpt) {
    var names = [];
    var seen = {};
    var addName = function (raw) {
      var k = String(raw || '').trim();
      if (!k || k === '이름' || k.charAt(0) === '@') return;
      if (!seen[k]) {
        seen[k] = true;
        names.push(k);
      }
    };
    var src = String(text || '');
    var re = /#\{([^}]+)\}/g;
    var m;
    while ((m = re.exec(src)) !== null) {
      addName(m[1]);
    }
    if (existingVarsOpt && typeof existingVarsOpt === 'object') {
      Object.keys(existingVarsOpt).forEach(function (k) { addName(k); });
    }
    return names;
  };

  PARTNER_EDIT.renderAlimtalkPreviewText = function (templateBody, varValues, sheetFallbacks) {
    var txt = String(templateBody || '');
    var vars = (varValues && typeof varValues === 'object') ? varValues : {};
    var fb = (sheetFallbacks && typeof sheetFallbacks === 'object') ? sheetFallbacks : {};
    var isDemoNameKey = function (k) {
      return k === '이름' || k === '고객명' || k === '성함' || k === '신청자명' || k === '회원명' || k === '고객이름';
    };
    txt = txt.replace(/#\{\s*(?:이름|고객명|성함|신청자명|회원명|고객이름)\s*\}/g, '홍길동');
    txt = txt.replace(/#\{@([^}]+)\}/g, function (_, key) {
      var k = String(key || '').trim();
      return (fb[k] !== undefined && String(fb[k]).trim() !== '') ? String(fb[k]) : ('[' + k + ']');
    });
    txt = txt.replace(/#\{([^}]+)\}/g, function (_, key) {
      var k = String(key || '').trim();
      if (isDemoNameKey(k)) return '홍길동';
      if (k.charAt(0) === '@') return '[' + k.slice(1) + ']';
      return (vars[k] !== undefined && String(vars[k]).trim() !== '') ? String(vars[k]) : ('[' + k + ']');
    });
    return txt;
  };

  PARTNER_EDIT.lookupAlimtalkTemplate = function (templateId, templatesOpt) {
    var tid = peCleanStr(templateId);
    if (!tid) return null;
    var list = Array.isArray(templatesOpt)
      ? templatesOpt
      : (typeof global !== 'undefined' && Array.isArray(global.AlimtalkTemplates)
        ? global.AlimtalkTemplates
        : (typeof global !== 'undefined' && Array.isArray(global.GOMAWARTALK_ALIMTALK_TEMPLATES) ? global.GOMAWARTALK_ALIMTALK_TEMPLATES : []));
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].template_id === tid) return list[i];
    }
    return null;
  };

  PARTNER_EDIT.extractAlimtalkSlots = function (campaignJson, templatesOpt) {
    var d = (campaignJson && typeof campaignJson === 'object') ? campaignJson : {};
    var slots = [];

    // 1) 탭 3 신청직후 첫 알림톡
    if (d.tab3_first_alimtalk && typeof d.tab3_first_alimtalk === 'object') {
      var a3 = d.tab3_first_alimtalk;
      var tpl3 = PARTNER_EDIT.lookupAlimtalkTemplate(a3.template_id, templatesOpt);
      var lockedBody3 = peCleanStr(a3.template_body || (tpl3 && tpl3.body_text) || a3.body || '');
      var vars3 = (a3.variables && typeof a3.variables === 'object') ? Object.assign({}, a3.variables) : {};
      var varNames3 = PARTNER_EDIT.extractAlimtalkVariableNames(lockedBody3, vars3);
      if (varNames3.length === 0 && (a3.title || a3.body)) {
        // 일반 기본 알림톡에 #{변수}가 아직 없고 title/body가 분리된 경우, 고정 틀 내부 변수 슬롯으로 안전 래핑
        if (a3.template_id && tpl3 && tpl3.body_text) {
          lockedBody3 = tpl3.body_text;
          varNames3 = PARTNER_EDIT.extractAlimtalkVariableNames(lockedBody3, vars3);
        }
      }
      if (lockedBody3 || varNames3.length > 0) {
        var btns3 = Array.isArray(a3.buttons) && a3.buttons.length
          ? a3.buttons.map(function (bt) { return { name: peCleanStr(bt.name || bt.title || '상세 안내'), url: peCleanStr(bt.url || '') }; })
          : (a3.button_name ? [{ name: peCleanStr(a3.button_name), url: peCleanStr(a3.button_url || '') }] : []);
        slots.push({
          slotId: 'tab3',
          scope: 'tab3',
          pathPrefix: 'alimtalk.tab3.variables',
          label: '③ 신청직후 첫 알림톡',
          templateId: peCleanStr(a3.template_id),
          templateName: peCleanStr(a3.template_name || (tpl3 && tpl3.name) || '신청 확인 알림톡'),
          headerText: peCleanStr(a3.header_text || (tpl3 && tpl3.header) || a3.title || '알림톡 도착'),
          fixedImage: peCleanStr(a3.template_image || (tpl3 && tpl3.image_url) || ''),
          fixedBody: lockedBody3,
          fixedButtons: btns3,
          variableNames: varNames3,
          variables: vars3,
          sheetFallbacks: (a3.sheet_fallback_strings && typeof a3.sheet_fallback_strings === 'object') ? a3.sheet_fallback_strings : {}
        });
      }
    }

    // 2) 탭 4 며칠뒤 알림톡
    var seq4 = (d.tab4_interval_messages && Array.isArray(d.tab4_interval_messages.sequence))
      ? d.tab4_interval_messages.sequence
      : [];
    seq4.forEach(function (msg, mi) {
      if (!msg || !Array.isArray(msg.branches)) return;
      msg.branches.forEach(function (br, bi) {
        if (!br) return;
        var tpl = PARTNER_EDIT.lookupAlimtalkTemplate(br.template_id || msg.template_id, templatesOpt);
        var isAlim = (msg.template_type === 'ALIMTALK') || !!tpl || (br.variables && Object.keys(br.variables).length > 0) || /#\{[^}]+\}/.test(String(br.body_text_400chars || ''));
        if (!isAlim) return;
        var lockedBody = peCleanStr(br.template_body || (tpl && tpl.body_text) || br.body_text_400chars || '');
        var vars = (br.variables && typeof br.variables === 'object') ? Object.assign({}, br.variables) : {};
        var varNames = PARTNER_EDIT.extractAlimtalkVariableNames(lockedBody, vars);
        if (!varNames.length && !lockedBody) return;
        slots.push({
          slotId: 'tab4_' + mi + '_' + bi,
          scope: 'tab4',
          msgIndex: mi,
          branchIndex: bi,
          pathPrefix: 'alimtalk.tab4[' + mi + '].branches[' + bi + '].variables',
          label: '④ 며칠뒤 ' + (mi + 1) + '회차' + (msg.branches.length > 1 ? (' (' + (br.condition_desc || ('분기 ' + (bi + 1))) + ')') : ''),
          timing: peCleanStr(msg.timing || ''),
          templateId: peCleanStr(br.template_id || msg.template_id),
          templateName: peCleanStr((tpl && tpl.name) || '카카오 승인 알림톡 템플릿'),
          headerText: peCleanStr((tpl && tpl.header) || br.header_text || '알림톡 도착'),
          fixedImage: peCleanStr(br.template_image || br.image_base64 || (tpl && tpl.image_url) || ''),
          fixedBody: lockedBody,
          fixedButtons: (Array.isArray(br.buttons) ? br.buttons : []).map(function (bt) {
            return { name: peCleanStr(bt.name || ''), url: peCleanStr(bt.url || '') };
          }),
          variableNames: varNames,
          variables: vars,
          sheetFallbacks: (br.sheet_fallback_strings && typeof br.sheet_fallback_strings === 'object') ? br.sheet_fallback_strings : {}
        });
      });
    });

    // 3) 탭 5 날짜지정 알림톡
    var items5 = Array.isArray(d.tab5_date_messages) ? d.tab5_date_messages : [];
    items5.forEach(function (msg, mi) {
      if (!msg || !Array.isArray(msg.branches)) return;
      msg.branches.forEach(function (br, bi) {
        if (!br) return;
        var tpl = PARTNER_EDIT.lookupAlimtalkTemplate(br.template_id || msg.template_id, templatesOpt);
        var isAlim = (msg.template_type === 'ALIMTALK') || !!tpl || (br.variables && Object.keys(br.variables).length > 0) || /#\{[^}]+\}/.test(String(br.body_text_400chars || ''));
        if (!isAlim) return;
        var lockedBody = peCleanStr(br.template_body || (tpl && tpl.body_text) || br.body_text_400chars || '');
        var vars = (br.variables && typeof br.variables === 'object') ? Object.assign({}, br.variables) : {};
        var varNames = PARTNER_EDIT.extractAlimtalkVariableNames(lockedBody, vars);
        if (!varNames.length && !lockedBody) return;
        slots.push({
          slotId: 'tab5_' + mi + '_' + bi,
          scope: 'tab5',
          msgIndex: mi,
          branchIndex: bi,
          pathPrefix: 'alimtalk.tab5[' + mi + '].branches[' + bi + '].variables',
          label: '⑤ 날짜지정 ' + (mi + 1) + '회차' + (msg.send_datetime ? (' · ' + msg.send_datetime) : ''),
          timing: peCleanStr(msg.send_datetime || ''),
          templateId: peCleanStr(br.template_id || msg.template_id),
          templateName: peCleanStr((tpl && tpl.name) || '카카오 승인 알림톡 템플릿'),
          headerText: peCleanStr((tpl && tpl.header) || br.header_text || '알림톡 도착'),
          fixedImage: peCleanStr(br.template_image || br.image_base64 || (tpl && tpl.image_url) || ''),
          fixedBody: lockedBody,
          fixedButtons: (Array.isArray(br.buttons) ? br.buttons : []).map(function (bt) {
            return { name: peCleanStr(bt.name || ''), url: peCleanStr(bt.url || '') };
          }),
          variableNames: varNames,
          variables: vars,
          sheetFallbacks: (br.sheet_fallback_strings && typeof br.sheet_fallback_strings === 'object') ? br.sheet_fallback_strings : {}
        });
      });
    });

    return slots;
  };

  PARTNER_EDIT.buildEditableSnapshot = function (campaignJson) {
    var d = (campaignJson && typeof campaignJson === 'object') ? campaignJson : {};
    var t1 = d.tab1_basic_settings || {};
    var t1L = d.tab1_landing || {};
    var thumb = t1.thumbnail_500x280 || {};
    var t2 = d.tab2_landing_content || {};
    var blocks = Array.isArray(t2.blocks_1000px) ? t2.blocks_1000px : (Array.isArray(t2.blocks) ? t2.blocks : []);
    var getBlock = function (step) {
      for (var i = 0; i < blocks.length; i++) {
        if (blocks[i] && Number(blocks[i].step) === step) return blocks[i];
      }
      return blocks[step - 1] || {};
    };
    var b1 = getBlock(1), b2 = getBlock(2), b3 = getBlock(3), b4 = getBlock(4), b5 = getBlock(5);
    var prof = (b4.profile && typeof b4.profile === 'object') ? b4.profile : {};
    var t3 = d.tab3_application_form || d.tab2_application_form || {};
    var qs = Array.isArray(t3.questions) ? t3.questions : [];

    var map = {};
    map['landing.admin_title'] = peCleanStr(t1L.admin_title || t1.title_30chars || '');
    map['landing.description'] = peCleanStr(t1.description || '');
    map['landing.apply_btn_text'] = peCleanStr(t1.apply_btn_text || '');
    map['landing.thumb_badge'] = peCleanStr(thumb.badge || '');
    map['landing.thumb_headline'] = peCleanStr(thumb.headline || '');
    map['landing.thumb_subtext'] = peCleanStr(thumb.subtext || '');

    map['landing.block1.tag'] = peCleanStr(b1.tag || '');
    map['landing.block1.title'] = peCleanStr(b1.title || '');
    map['landing.block1.subtitle'] = peCleanStr(b1.subtitle || '');
    map['landing.block1.spec_1'] = peCleanStr(b1.spec_1 || '');
    map['landing.block1.spec_2'] = peCleanStr(b1.spec_2 || '');
    map['landing.block1.spec_3'] = peCleanStr(b1.spec_3 || '');

    map['landing.block2.eyebrow'] = peCleanStr(b2.eyebrow || '');
    map['landing.block2.title'] = peCleanStr(b2.title || '');
    var b2Items = Array.isArray(b2.items) ? b2.items : [];
    for (var i2 = 0; i2 < b2Items.length; i2++) {
      var it2 = b2Items[i2];
      var it2Val = (it2 && typeof it2 === 'object') ? (it2.text || it2.title || it2.head || '') : it2;
      map['landing.block2.items[' + i2 + ']'] = peCleanStr(it2Val);
    }
    map['landing.block2.lead'] = peCleanStr(b2.lead || '');
    map['landing.block2.bottom_quote'] = peCleanStr(b2.bottom_quote || '');

    map['landing.block3.eyebrow'] = peCleanStr(b3.eyebrow || '');
    map['landing.block3.title'] = peCleanStr(b3.title || '');
    var b3Points = Array.isArray(b3.points) ? b3.points : [];
    for (var i3 = 0; i3 < b3Points.length; i3++) {
      var pt3 = b3Points[i3];
      var pt3Val = (pt3 && typeof pt3 === 'object') ? (pt3.text || pt3.title || pt3.desc || '') : pt3;
      map['landing.block3.points[' + i3 + ']'] = peCleanStr(pt3Val);
    }

    map['landing.block4.eyebrow'] = peCleanStr(b4.eyebrow || '');
    map['landing.block4.title'] = peCleanStr(b4.title || '');
    map['landing.block4.profile_name'] = peCleanStr(prof.name || '');
    map['landing.block4.profile_role'] = peCleanStr(prof.role || '');
    map['landing.block4.profile_bio'] = peCleanStr(prof.bio || '');
    map['landing.block4.profile_quote'] = peCleanStr(prof.quote || '');
    var s4Prof = (d.tab1_landing && d.tab1_landing.section4_trust && d.tab1_landing.section4_trust.profile && typeof d.tab1_landing.section4_trust.profile === 'object')
      ? d.tab1_landing.section4_trust.profile
      : {};
    var pBadges = Array.isArray(prof.badges) && prof.badges.length
      ? prof.badges
      : (Array.isArray(b4.profile_badges) && b4.profile_badges.length
        ? b4.profile_badges
        : (Array.isArray(s4Prof.badges) ? s4Prof.badges : []));
    for (var ib = 0; ib < pBadges.length; ib++) {
      map['landing.block4.profile_badges[' + ib + ']'] = peCleanStr(pBadges[ib]);
    }
    map['landing.block4.stat_highlight'] = peCleanStr(b4.stat_highlight || '');
    map['landing.block4.rec1_title'] = peCleanStr(b4.rec1_title || '');
    map['landing.block4.rec1_body'] = peCleanStr(b4.rec1_body || '');
    map['landing.block4.rec2_title'] = peCleanStr(b4.rec2_title || '');
    map['landing.block4.rec2_body'] = peCleanStr(b4.rec2_body || '');

    map['landing.block5.eyebrow'] = peCleanStr(b5.eyebrow || '');
    map['landing.block5.notice'] = peCleanStr(b5.notice || '');
    map['landing.block5.arrow_text'] = peCleanStr(b5.arrow_text || '');
    map['landing.block5.sum_method'] = peCleanStr(b5.sum_method || '');
    map['landing.block5.sum_benefit'] = peCleanStr(b5.sum_benefit || '');
    map['landing.block5.sum_timing'] = peCleanStr(b5.sum_timing || '');
    map['landing.block5.sum_notice'] = peCleanStr(b5.sum_notice || '');

    // 신청폼(사전 설문)
    map['form.form_title'] = peCleanStr(t3.form_title || '');
    map['form.form_guide_text'] = peCleanStr(t3.form_guide_text || '');
    qs.forEach(function (q, qi) {
      if (!q) return;
      map['form.questions[' + qi + '].question_text'] = peCleanStr(q.question_text || q.question || q.title || '');
      var opts = Array.isArray(q.options) ? q.options : [];
      opts.forEach(function (op, oi) {
        var txt = (typeof op === 'object' && op) ? (op.answer_text || op.text || op.label || '') : op;
        map['form.questions[' + qi + '].options[' + oi + '].answer_text'] = peCleanStr(txt);
      });
    });

    // 알림톡 #{변수} 슬롯만
    var alimSlots = PARTNER_EDIT.extractAlimtalkSlots(d);
    alimSlots.forEach(function (sl) {
      (sl.variableNames || []).forEach(function (vn) {
        map[sl.pathPrefix + '.' + vn] = peCleanStr((sl.variables && sl.variables[vn]) || '');
      });
    });

    // 실사 사진 슬롯 지문 (dataURL · Drive URL · fileId · partnerUploaded 모두 감지)
    var slotFp = function (slotObj) {
      var o = (slotObj && typeof slotObj === 'object') ? slotObj : {};
      var raw = o.visual_image || o.visual_url || o.drive_url || o.url || o.fileId || o.file_id || '';
      var fp = peFingerprintMedia(raw);
      var pu = (o.partnerUploaded === true || o.visual_source === 'partner_upload') ? 'PU1' : 'PU0';
      if (!fp && pu === 'PU0') return '';
      return fp + '|' + pu;
    };
    map['photos.thumb'] = slotFp(thumb);
    map['photos.block1'] = slotFp(b1);
    map['photos.block3'] = slotFp(b3);
    map['photos.block4'] = slotFp(b4);

    return map;
  };

  /* ── V7.6: _partner_revision.changedPaths <-> 실제 저장 구조(thumbnail_500x280 / blocks_1000px) 통합 경로 매퍼 ── */
  PARTNER_EDIT.normalizePartnerDiffPath = function (rawPath) {
    var p = String(rawPath || '').trim();
    if (!p) return '';
    if (p === 'tab1_basic_settings.title_30chars' || p === 'tab1_landing.admin_title') return 'landing.admin_title';
    if (p === 'tab1_basic_settings.description') return 'landing.description';
    if (p === 'tab1_basic_settings.apply_btn_text') return 'landing.apply_btn_text';
    if (p === 'tab1_basic_settings.thumbnail_500x280.badge') return 'landing.thumb_badge';
    if (p === 'tab1_basic_settings.thumbnail_500x280.headline') return 'landing.thumb_headline';
    if (p === 'tab1_basic_settings.thumbnail_500x280.subtext') return 'landing.thumb_subtext';
    if (p === 'tab1_basic_settings.thumbnail_500x280.visual_image') return 'photos.thumb';
    if (p === '_partner_revision.partnerRevisionMemo') return 'memo.partnerRevisionMemo';

    var blkM = p.match(/^tab2_landing_content\.blocks(?:_1000px)?\[(\d+)\]\.(.+)$/);
    if (blkM) {
      var stepNum = parseInt(blkM[1], 10) + 1;
      var rest = blkM[2];
      if (rest === 'visual_image') return 'photos.block' + stepNum;
      if (stepNum === 4) {
        if (rest === 'profile.name') return 'landing.block4.profile_name';
        if (rest === 'profile.role') return 'landing.block4.profile_role';
        if (rest === 'profile.bio') return 'landing.block4.profile_bio';
        if (rest === 'profile.quote') return 'landing.block4.profile_quote';
        var pbM = rest.match(/^profile\.badges\[(\d+)\]$/);
        if (pbM) return 'landing.block4.profile_badges[' + pbM[1] + ']';
      }
      return 'landing.block' + stepNum + '.' + rest;
    }

    if (p === 'tab3_application_form.form_title' || p === 'tab2_application_form.form_title') return 'form.form_title';
    if (p === 'tab3_application_form.form_guide_text' || p === 'tab2_application_form.form_guide_text') return 'form.form_guide_text';
    var qM = p.match(/^tab[23]_application_form\.(questions\[\d+\](?:\.options\[\d+\])?\.[a-zA-Z0-9_]+)$/);
    if (qM) return 'form.' + qM[1];
    if (p.indexOf('tab3_first_alimtalk.variables.') === 0) {
      return 'alimtalk.tab3.variables.' + p.slice('tab3_first_alimtalk.variables.'.length);
    }
    var a4M = p.match(/^tab4_interval_messages\.sequence\[(\d+)\]\.branches\[(\d+)\]\.variables\.(.+)$/);
    if (a4M) return 'alimtalk.tab4[' + a4M[1] + '].branches[' + a4M[2] + '].variables.' + a4M[3];
    var a5M = p.match(/^tab5_date_messages\[(\d+)\]\.branches\[(\d+)\]\.variables\.(.+)$/);
    if (a5M) return 'alimtalk.tab5[' + a5M[1] + '].branches[' + a5M[2] + '].variables.' + a5M[3];
    return p;
  };

  PARTNER_EDIT.diffPathToStoragePath = function (rawPath) {
    var p = PARTNER_EDIT.normalizePartnerDiffPath(rawPath);
    if (!p) return '';
    if (p === 'landing.admin_title') return 'tab1_basic_settings.title_30chars';
    if (p === 'landing.description') return 'tab1_basic_settings.description';
    if (p === 'landing.apply_btn_text') return 'tab1_basic_settings.apply_btn_text';
    if (p === 'landing.thumb_badge') return 'tab1_basic_settings.thumbnail_500x280.badge';
    if (p === 'landing.thumb_headline') return 'tab1_basic_settings.thumbnail_500x280.headline';
    if (p === 'landing.thumb_subtext') return 'tab1_basic_settings.thumbnail_500x280.subtext';
    if (p === 'photos.thumb') return 'tab1_basic_settings.thumbnail_500x280.visual_image';
    if (p === 'memo.partnerRevisionMemo') return '_partner_revision.partnerRevisionMemo';

    var phM = p.match(/^photos\.block([1-5])$/);
    if (phM) return 'tab2_landing_content.blocks_1000px[' + (parseInt(phM[1], 10) - 1) + '].visual_image';

    var lbM = p.match(/^landing\.block([1-5])\.(.+)$/);
    if (lbM) {
      var idx = parseInt(lbM[1], 10) - 1;
      var field = lbM[2];
      if (idx === 3) {
        if (field === 'profile_name') return 'tab2_landing_content.blocks_1000px[3].profile.name';
        if (field === 'profile_role') return 'tab2_landing_content.blocks_1000px[3].profile.role';
        if (field === 'profile_bio') return 'tab2_landing_content.blocks_1000px[3].profile.bio';
        if (field === 'profile_quote') return 'tab2_landing_content.blocks_1000px[3].profile.quote';
        var pbM = field.match(/^profile_badges\[(\d+)\]$/);
        if (pbM) return 'tab2_landing_content.blocks_1000px[3].profile.badges[' + pbM[1] + ']';
      }
      return 'tab2_landing_content.blocks_1000px[' + idx + '].' + field;
    }

    if (p === 'form.form_title') return 'tab3_application_form.form_title';
    if (p === 'form.form_guide_text') return 'tab3_application_form.form_guide_text';
    if (p.indexOf('form.questions[') === 0) return 'tab3_application_form.' + p.slice(5);
    if (p.indexOf('alimtalk.tab3.variables.') === 0) return 'tab3_first_alimtalk.variables.' + p.slice('alimtalk.tab3.variables.'.length);
    var a4M = p.match(/^alimtalk\.tab4\[(\d+)\]\.branches\[(\d+)\]\.variables\.(.+)$/);
    if (a4M) return 'tab4_interval_messages.sequence[' + a4M[1] + '].branches[' + a4M[2] + '].variables.' + a4M[3];
    var a5M = p.match(/^alimtalk\.tab5\[(\d+)\]\.branches\[(\d+)\]\.variables\.(.+)$/);
    if (a5M) return 'tab5_date_messages[' + a5M[1] + '].branches[' + a5M[2] + '].variables.' + a5M[3];
    return p;
  };

  PARTNER_EDIT.resolveValueByDiffPath = function (campaignJson, rawPath) {
    var d = (campaignJson && typeof campaignJson === 'object') ? campaignJson : {};
    var canon = PARTNER_EDIT.normalizePartnerDiffPath(rawPath);
    if (!canon) return '';
    if (canon === 'memo.partnerRevisionMemo') {
      return peCleanStr((d._partner_revision && d._partner_revision.partnerRevisionMemo) || '');
    }
    var snap = PARTNER_EDIT.buildEditableSnapshot(d);
    if (Object.prototype.hasOwnProperty.call(snap, canon)) {
      return snap[canon];
    }
    var storagePath = PARTNER_EDIT.diffPathToStoragePath(canon);
    var tokens = storagePath.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
    var cur = d;
    for (var i = 0; i < tokens.length; i++) {
      if (cur === null || cur === undefined) return '';
      cur = cur[tokens[i]];
    }
    if (cur && typeof cur === 'object') {
      return peCleanStr(cur.text || cur.title || cur.answer_text || cur.head || '');
    }
    return peCleanStr(cur);
  };

  PARTNER_EDIT.classifyDiffChange = function (path, beforeVal, afterVal) {
    var canon = PARTNER_EDIT.normalizePartnerDiffPath(path);
    if (canon.indexOf('photos.') === 0 || canon.indexOf('memo.') === 0) return 'substantive';
    if (beforeVal === undefined || beforeVal === null) return 'substantive';
    var bStr = String(beforeVal);
    var aStr = String(afterVal === undefined || afterVal === null ? '' : afterVal);
    if (bStr === aStr) return 'whitespace_only';
    var bCompact = bStr.replace(/\s+/g, '');
    var aCompact = aStr.replace(/\s+/g, '');
    if (bCompact === aCompact && bCompact.length > 0) return 'whitespace_only';
    return 'substantive';
  };

  PARTNER_EDIT.computePartnerCampaignDiff = function (beforeJson, afterJson, opts) {
    var o = (opts && typeof opts === 'object') ? opts : {};
    var beforeSnap = PARTNER_EDIT.buildEditableSnapshot(beforeJson);
    var afterSnap = PARTNER_EDIT.buildEditableSnapshot(afterJson);
    var keysMap = {};
    Object.keys(beforeSnap).forEach(function (k) { keysMap[k] = true; });
    Object.keys(afterSnap).forEach(function (k) { keysMap[k] = true; });

    var changedPaths = [];
    var changedSet = {};
    var beforeMap = {};
    var afterMap = {};
    var storagePathMap = {};
    var substantivePaths = [];
    var whitespaceOnlyPaths = [];
    Object.keys(keysMap).sort().forEach(function (k) {
      var prev = beforeSnap[k] || '';
      var next = afterSnap[k] || '';
      if (prev !== next) {
        changedPaths.push(k);
        changedSet[k] = true;
        storagePathMap[k] = PARTNER_EDIT.diffPathToStoragePath(k);
        if (k.indexOf('photos.') === 0) {
          beforeMap[k] = prev ? '(기존 이미지)' : '(이미지 없음)';
          afterMap[k] = next ? '(새 이미지 적용됨)' : '(이미지 없음)';
        } else {
          beforeMap[k] = prev.length > 240 ? (prev.slice(0, 240) + '…') : prev;
          afterMap[k] = next.length > 240 ? (next.slice(0, 240) + '…') : next;
        }
        if (PARTNER_EDIT.classifyDiffChange(k, prev, next) === 'whitespace_only') {
          whitespaceOnlyPaths.push(k);
        } else {
          substantivePaths.push(k);
        }
      }
    });

    if (o.photoChanges && typeof o.photoChanges === 'object') {
      ['thumb', 'block1', 'block3', 'block4'].forEach(function (sk) {
        var pk = 'photos.' + sk;
        if ((o.photoChanges[sk] === true || (o.photoChanges[sk] && o.photoChanges[sk].changed === true)) && !changedSet[pk]) {
          changedPaths.push(pk);
          changedSet[pk] = true;
          storagePathMap[pk] = PARTNER_EDIT.diffPathToStoragePath(pk);
          beforeMap[pk] = beforeSnap[pk] ? '(기존 이미지)' : '(이미지 없음)';
          afterMap[pk] = '(새 이미지 적용됨)';
          substantivePaths.push(pk);
        }
      });
    }
    var memoTxt = String(o.partnerMemo || '').trim();
    if (memoTxt && !changedSet['memo.partnerRevisionMemo']) {
      changedPaths.push('memo.partnerRevisionMemo');
      changedSet['memo.partnerRevisionMemo'] = true;
      storagePathMap['memo.partnerRevisionMemo'] = '_partner_revision.partnerRevisionMemo';
      beforeMap['memo.partnerRevisionMemo'] = '(메모 없음)';
      afterMap['memo.partnerRevisionMemo'] = memoTxt.length > 240 ? (memoTxt.slice(0, 240) + '…') : memoTxt;
      substantivePaths.push('memo.partnerRevisionMemo');
    }

    return {
      changedPaths: changedPaths,
      beforeMap: beforeMap,
      afterMap: afterMap,
      storagePathMap: storagePathMap,
      substantivePaths: substantivePaths,
      whitespaceOnlyPaths: whitespaceOnlyPaths,
      changedCount: changedPaths.length
    };
  };

  PARTNER_EDIT.applyPartnerEditsToCampaignJson = function (baseJson, patch) {
    var out = JSON.parse(JSON.stringify(baseJson || {}));
    var p = (patch && typeof patch === 'object') ? patch : {};

    var cleanVal = function (v) {
      return sanitizeText(String(v === null || v === undefined ? '' : v));
    };

    // 1) 신청페이지(랜딩) 텍스트
    if (p.landing && typeof p.landing === 'object') {
      var L = p.landing;
      if (!out.tab1_basic_settings) out.tab1_basic_settings = {};
      if (!out.tab1_basic_settings.thumbnail_500x280) out.tab1_basic_settings.thumbnail_500x280 = {};
      if (!out.tab1_landing) out.tab1_landing = {};
      if (!out.tab2_landing_content) out.tab2_landing_content = {};
      if (!Array.isArray(out.tab2_landing_content.blocks_1000px)) {
        if (Array.isArray(out.tab2_landing_content.blocks) && out.tab2_landing_content.blocks.length) {
          out.tab2_landing_content.blocks_1000px = JSON.parse(JSON.stringify(out.tab2_landing_content.blocks));
        } else {
          out.tab2_landing_content.blocks_1000px = [
            { step: 1, type: 'hero' },
            { step: 2, type: 'empathy' },
            { step: 3, type: 'solution' },
            { step: 4, type: 'authority' },
            { step: 5, type: 'cta' }
          ];
        }
      }
      var blocks = out.tab2_landing_content.blocks_1000px;
      var ensureBlock = function (step) {
        for (var i = 0; i < blocks.length; i++) {
          if (blocks[i] && Number(blocks[i].step) === step) return blocks[i];
        }
        while (blocks.length < step) blocks.push({ step: blocks.length + 1 });
        return blocks[step - 1];
      };

      if (L.admin_title !== undefined) {
        var title30 = enforceAdminTitleLimit(cleanVal(L.admin_title), 30);
        out.tab1_basic_settings.title_30chars = title30;
        out.tab1_landing.admin_title = title30;
      }
      if (L.description !== undefined) out.tab1_basic_settings.description = cleanVal(L.description);
      if (L.apply_btn_text !== undefined) out.tab1_basic_settings.apply_btn_text = cleanVal(L.apply_btn_text);
      if (L.thumb_badge !== undefined) out.tab1_basic_settings.thumbnail_500x280.badge = cleanVal(L.thumb_badge);
      if (L.thumb_headline !== undefined) out.tab1_basic_settings.thumbnail_500x280.headline = cleanVal(L.thumb_headline);
      if (L.thumb_subtext !== undefined) out.tab1_basic_settings.thumbnail_500x280.subtext = cleanVal(L.thumb_subtext);

      var b1 = ensureBlock(1), b2 = ensureBlock(2), b3 = ensureBlock(3), b4 = ensureBlock(4), b5 = ensureBlock(5);
      if (L.block1 && typeof L.block1 === 'object') {
        ['tag', 'title', 'subtitle', 'spec_1', 'spec_2', 'spec_3'].forEach(function (f) {
          if (L.block1[f] !== undefined) b1[f] = cleanVal(L.block1[f]);
        });
      }
      if (L.block2 && typeof L.block2 === 'object') {
        if (L.block2.eyebrow !== undefined) b2.eyebrow = cleanVal(L.block2.eyebrow);
        if (L.block2.title !== undefined) b2.title = cleanVal(L.block2.title);
        if (Array.isArray(L.block2.items)) {
          var prevB2Items = Array.isArray(b2.items) ? b2.items : [];
          b2.items = L.block2.items.map(function (x, idx) {
            var cleaned = cleanVal((x && typeof x === 'object') ? (x.text || x.title || '') : x);
            if (!cleaned) return null;
            var prev = prevB2Items[idx];
            if (prev && typeof prev === 'object' && prev.icon) {
              return Object.assign({}, prev, { text: cleaned });
            }
            return cleaned;
          }).filter(Boolean);
        }
        if (L.block2.lead !== undefined) b2.lead = cleanVal(L.block2.lead);
        if (L.block2.bottom_quote !== undefined) b2.bottom_quote = cleanVal(L.block2.bottom_quote);
      }
      if (L.block3 && typeof L.block3 === 'object') {
        if (L.block3.eyebrow !== undefined) b3.eyebrow = cleanVal(L.block3.eyebrow);
        if (L.block3.title !== undefined) b3.title = cleanVal(L.block3.title);
        if (Array.isArray(L.block3.points)) b3.points = L.block3.points.map(function (x) { return cleanVal(x); }).filter(Boolean);
      }
      if (L.block4 && typeof L.block4 === 'object') {
        if (L.block4.eyebrow !== undefined) b4.eyebrow = cleanVal(L.block4.eyebrow);
        if (L.block4.title !== undefined) b4.title = cleanVal(L.block4.title);
        if (!b4.profile || typeof b4.profile !== 'object') b4.profile = { name: '', role: '', badges: [], bio: '', quote: '' };
        if (L.block4.profile_name !== undefined) b4.profile.name = cleanVal(L.block4.profile_name);
        if (L.block4.profile_role !== undefined) b4.profile.role = cleanVal(L.block4.profile_role);
        if (L.block4.profile_bio !== undefined) b4.profile.bio = cleanVal(L.block4.profile_bio);
        if (L.block4.profile_quote !== undefined) b4.profile.quote = cleanVal(L.block4.profile_quote);
        if (Array.isArray(L.block4.profile_badges)) {
          var nextBadges = L.block4.profile_badges.map(function (x) { return cleanVal(x); }).filter(Boolean).slice(0, 6);
          b4.profile.badges = nextBadges.slice();
          b4.profile_badges = nextBadges.slice();
          if (!out.tab1_landing || typeof out.tab1_landing !== 'object') out.tab1_landing = {};
          if (!out.tab1_landing.section4_trust || typeof out.tab1_landing.section4_trust !== 'object') out.tab1_landing.section4_trust = {};
          if (!out.tab1_landing.section4_trust.profile || typeof out.tab1_landing.section4_trust.profile !== 'object') {
            out.tab1_landing.section4_trust.profile = { name: b4.profile.name || '', role: b4.profile.role || '', badges: [], bio: b4.profile.bio || '', quote: b4.profile.quote || '' };
          }
          out.tab1_landing.section4_trust.profile.badges = nextBadges.slice();
        }
        if (out.tab1_landing && out.tab1_landing.section4_trust && out.tab1_landing.section4_trust.profile) {
          out.tab1_landing.section4_trust.profile.name = b4.profile.name || '';
          out.tab1_landing.section4_trust.profile.role = b4.profile.role || '';
          out.tab1_landing.section4_trust.profile.bio = b4.profile.bio || '';
          out.tab1_landing.section4_trust.profile.quote = b4.profile.quote || '';
        }
        ['stat_highlight', 'rec1_title', 'rec1_body', 'rec2_title', 'rec2_body'].forEach(function (f) {
          if (L.block4[f] !== undefined) b4[f] = cleanVal(L.block4[f]);
        });
      }
      if (L.block5 && typeof L.block5 === 'object') {
        ['eyebrow', 'notice', 'arrow_text', 'sum_method', 'sum_benefit', 'sum_timing', 'sum_notice'].forEach(function (f) {
          if (L.block5[f] !== undefined) b5[f] = cleanVal(L.block5[f]);
        });
      }
    }

    // 2) 신청폼(사전 설문) 텍스트 (태그·시트 매핑 100% 보존)
    if (p.form && typeof p.form === 'object') {
      if (!out.tab3_application_form) out.tab3_application_form = { is_active: true, form_title: '', form_guide_text: '', questions: [] };
      var F = p.form;
      if (F.form_title !== undefined) out.tab3_application_form.form_title = cleanVal(F.form_title);
      if (F.form_guide_text !== undefined) out.tab3_application_form.form_guide_text = cleanVal(F.form_guide_text);
      if (Array.isArray(F.questions)) {
        var existingQs = Array.isArray(out.tab3_application_form.questions) ? out.tab3_application_form.questions : [];
        F.questions.forEach(function (pq, qi) {
          if (!pq || !existingQs[qi]) return;
          if (pq.question_text !== undefined) existingQs[qi].question_text = cleanVal(pq.question_text);
          if (Array.isArray(pq.options) && Array.isArray(existingQs[qi].options)) {
            pq.options.forEach(function (po, oi) {
              if (!existingQs[qi].options[oi]) return;
              var newAns = (typeof po === 'object' && po) ? po.answer_text : po;
              if (newAns !== undefined) {
                if (typeof existingQs[qi].options[oi] === 'object') {
                  existingQs[qi].options[oi].answer_text = cleanVal(newAns);
                } else {
                  existingQs[qi].options[oi] = cleanVal(newAns);
                }
              }
            });
          }
        });
      }
    }

    // 3) 알림톡 #{변수} 전용 패치 (템플릿 상수/이미지/버튼/template_id 절대 불변 잠금!)
    if (p.alimtalkVariables && typeof p.alimtalkVariables === 'object') {
      var av = p.alimtalkVariables;
      if (av.tab3 && typeof av.tab3 === 'object' && out.tab3_first_alimtalk) {
        if (!out.tab3_first_alimtalk.variables || typeof out.tab3_first_alimtalk.variables !== 'object') {
          out.tab3_first_alimtalk.variables = {};
        }
        Object.keys(av.tab3).forEach(function (vk) {
          if (!vk || vk === '이름' || vk.charAt(0) === '@') return;
          out.tab3_first_alimtalk.variables[vk] = cleanVal(av.tab3[vk]);
        });
      }
      if (av.tab4 && typeof av.tab4 === 'object' && out.tab4_interval_messages && Array.isArray(out.tab4_interval_messages.sequence)) {
        Object.keys(av.tab4).forEach(function (slotKey) {
          var m = slotKey.match(/^(\d+)_(\d+)$/);
          if (!m) return;
          var mi = parseInt(m[1], 10), bi = parseInt(m[2], 10);
          var msg = out.tab4_interval_messages.sequence[mi];
          var br = msg && Array.isArray(msg.branches) ? msg.branches[bi] : null;
          if (!br) return;
          if (!br.variables || typeof br.variables !== 'object') br.variables = {};
          var vals = av.tab4[slotKey] || {};
          Object.keys(vals).forEach(function (vk) {
            if (!vk || vk === '이름' || vk.charAt(0) === '@') return;
            br.variables[vk] = cleanVal(vals[vk]);
          });
        });
      }
      if (av.tab5 && typeof av.tab5 === 'object' && Array.isArray(out.tab5_date_messages)) {
        Object.keys(av.tab5).forEach(function (slotKey) {
          var m = slotKey.match(/^(\d+)_(\d+)$/);
          if (!m) return;
          var mi = parseInt(m[1], 10), bi = parseInt(m[2], 10);
          var msg = out.tab5_date_messages[mi];
          var br = msg && Array.isArray(msg.branches) ? msg.branches[bi] : null;
          if (!br) return;
          if (!br.variables || typeof br.variables !== 'object') br.variables = {};
          var vals = av.tab5[slotKey] || {};
          Object.keys(vals).forEach(function (vk) {
            if (!vk || vk === '이름' || vk.charAt(0) === '@') return;
            br.variables[vk] = cleanVal(vals[vk]);
          });
        });
      }
    }

    // 4) 파트너 본인 실사 사진 교체 (thumb, block1, block3, block4 — 구도 기본값 초기화 + partnerUploaded: true)
    if (p.photos && typeof p.photos === 'object') {
      var ph = p.photos;
      if (ph.thumb && typeof ph.thumb === 'string') {
        if (!out.tab1_basic_settings) out.tab1_basic_settings = {};
        if (!out.tab1_basic_settings.thumbnail_500x280) out.tab1_basic_settings.thumbnail_500x280 = {};
        out.tab1_basic_settings.thumbnail_500x280.visual_image = ph.thumb;
        out.tab1_basic_settings.thumbnail_500x280.visual_source = 'partner_upload';
        out.tab1_basic_settings.thumbnail_500x280.partnerUploaded = true;
        out.tab1_basic_settings.thumbnail_500x280.show_visual = true;
        out.tab1_basic_settings.thumbnail_500x280.zoom = 100;
        out.tab1_basic_settings.thumbnail_500x280.scale = 1;
        out.tab1_basic_settings.thumbnail_500x280.pos_x = 50;
        out.tab1_basic_settings.thumbnail_500x280.pos_y = 50;
        out.tab1_basic_settings.thumbnail_500x280.pan_x = 0;
        out.tab1_basic_settings.thumbnail_500x280.pan_y = 0;
      }
      var applyBlockPhoto = function (stepNum, imgData) {
        if (!imgData || typeof imgData !== 'string') return;
        if (!out.tab2_landing_content) out.tab2_landing_content = {};
        if (!Array.isArray(out.tab2_landing_content.blocks_1000px)) {
          out.tab2_landing_content.blocks_1000px = Array.isArray(out.tab2_landing_content.blocks)
            ? JSON.parse(JSON.stringify(out.tab2_landing_content.blocks))
            : [
                { step: 1, type: 'hero' }, { step: 2, type: 'empathy' },
                { step: 3, type: 'solution' }, { step: 4, type: 'authority' }, { step: 5, type: 'cta' }
              ];
        }
        var target = null;
        for (var bi = 0; bi < out.tab2_landing_content.blocks_1000px.length; bi++) {
          if (out.tab2_landing_content.blocks_1000px[bi] && Number(out.tab2_landing_content.blocks_1000px[bi].step) === stepNum) {
            target = out.tab2_landing_content.blocks_1000px[bi];
            break;
          }
        }
        if (!target) {
          while (out.tab2_landing_content.blocks_1000px.length < stepNum) {
            out.tab2_landing_content.blocks_1000px.push({ step: out.tab2_landing_content.blocks_1000px.length + 1 });
          }
          target = out.tab2_landing_content.blocks_1000px[stepNum - 1];
        }
        if (target) {
          target.visual_image = imgData;
          target.visual_source = 'partner_upload';
          target.partnerUploaded = true;
          target.show_visual = true;
          target.hidden = false;
          target.zoom = 100;
          target.scale = 1;
          target.pos_x = 50;
          target.pos_y = 50;
          target.pan_x = 0;
          target.pan_y = 0;
          target.frame_ratio = 'auto';
          if (stepNum === 4) {
            target.no_people = false;
            if (!out.tab1_landing) out.tab1_landing = {};
            if (!out.tab1_landing.section4_trust) out.tab1_landing.section4_trust = { visual: {} };
            out.tab1_landing.section4_trust.visual = Object.assign({}, out.tab1_landing.section4_trust.visual, {
              show: true,
              source: 'partner_upload',
              no_people: false
            });
          }
        }
      };
      applyBlockPhoto(1, ph.block1);
      applyBlockPhoto(3, ph.block3);
      applyBlockPhoto(4, ph.block4);
    }

    return out;
  };

  // V6.1: section2_pain 패치 정규화 (title -> headline 매핑 + 문자열 배열 items -> { icon, text } 객체 배열 자동 정규화)
  function getDefaultSection2PainIcons(styleKey) {
    if (styleKey === 'authority_expert') return ['target', 'chart', 'compass'];
    if (styleKey === 'benefit_commerce') return ['sparkles', 'gift', 'check'];
    if (styleKey === 'event_recruit') return ['check', 'calendar', 'bell'];
    return ['check', 'chat', 'compass'];
  }

  function normalizeSection2PainPatch(rawPatch, existingBlock, styleKey) {
    var p = (rawPatch && typeof rawPatch === 'object') ? rawPatch : {};
    var prev = (existingBlock && typeof existingBlock === 'object') ? existingBlock : {};
    var defaults = getDefaultSection2PainIcons(styleKey || 'empathy_story');
    var prevIcons = Array.isArray(prev.item_icons) ? prev.item_icons : [];
    var prevObjs = Array.isArray(prev.items_normalized) ? prev.items_normalized : [];
    var out = {};
    if (p.eyebrow !== undefined) out.eyebrow = String(p.eyebrow == null ? '' : p.eyebrow);
    var nextHeadline = p.headline !== undefined ? p.headline : (p.title !== undefined ? p.title : undefined);
    if (nextHeadline !== undefined) {
      var cleanHead = String(nextHeadline == null ? '' : nextHeadline);
      out.headline = cleanHead;
      out.title = cleanHead;
    }
    if (Array.isArray(p.items) && p.items.length) {
      out.items = p.items.map(function (it, idx) {
        var existingIcon = (prevIcons[idx] && String(prevIcons[idx]).trim()) ||
          (prevObjs[idx] && prevObjs[idx].icon && String(prevObjs[idx].icon).trim()) ||
          defaults[idx % defaults.length];
        if (it && typeof it === 'object') {
          var objIcon = (it.icon && String(it.icon).trim()) || existingIcon;
          var objText = String(it.text !== undefined ? it.text : (it.body !== undefined ? it.body : (it.label !== undefined ? it.label : '')));
          return { icon: objIcon, text: objText };
        }
        return { icon: existingIcon, text: String(it == null ? '' : it) };
      });
      out.itemTexts = out.items.map(function (x) { return x.text; });
      out.itemIcons = out.items.map(function (x) { return x.icon; });
    }
    if (Array.isArray(p.item_icons) && p.item_icons.length) {
      out.itemIcons = p.item_icons.map(function (ic, idx) {
        return (ic && String(ic).trim()) || defaults[idx % defaults.length];
      });
      if (Array.isArray(out.items)) {
        out.items = out.items.map(function (it, idx) {
          return { icon: out.itemIcons[idx] || it.icon, text: it.text };
        });
      }
    }
    if (p.bridge !== undefined || p.bottom_quote !== undefined) {
      out.bottom_quote = String(p.bridge !== undefined ? p.bridge : p.bottom_quote);
    }
    return out;
  }

  // V8.4: 실물 미노출 유령 항목(Zero Ghost Fields) 차단 규칙 & 가시 편집 키 추출기
  PARTNER_EDIT.GHOST_FIELDS = [
    'landing.thumb_badge',
    'landing.thumb_subtext',
    'landing.block2.lead',
    'landing.block4.profile_role',
    'landing.block5.sum_notice'
  ];

  PARTNER_EDIT.isGhostEditableField = function (fieldKey) {
    var k = PARTNER_EDIT.normalizePartnerDiffPath(fieldKey);
    if (!k) return false;
    return PARTNER_EDIT.GHOST_FIELDS.indexOf(k) !== -1;
  };

  PARTNER_EDIT.getVisibleEditableKeys = function (campaignJson) {
    var d = (campaignJson && typeof campaignJson === 'object') ? campaignJson : {};
    var t1 = d.tab1_basic_settings || {};
    var t1L = d.tab1_landing || {};
    var thumb = t1.thumbnail_500x280 || {};
    var t2 = d.tab2_landing_content || {};
    var blocks = Array.isArray(t2.blocks_1000px) ? t2.blocks_1000px : (Array.isArray(t2.blocks) ? t2.blocks : []);
    var getBlock = function (step) {
      for (var i = 0; i < blocks.length; i++) {
        if (blocks[i] && Number(blocks[i].step) === step) return blocks[i];
      }
      return blocks[step - 1] || {};
    };
    var b1 = getBlock(1), b2 = getBlock(2), b3 = getBlock(3), b4 = getBlock(4), b5 = getBlock(5);
    var prof = (b4.profile && typeof b4.profile === 'object') ? b4.profile : {};
    var keys = [];
    // ① 고객 유입 (thumb_badge, apply_btn_text 제외!)
    if (thumb.show_visual !== false) keys.push('photos.thumb');
    keys.push('landing.thumb_headline', 'landing.admin_title', 'landing.description');
    // ② 신청페이지 1~5단 실제 가시 요소만
    if (b1.show_visual !== false) keys.push('photos.block1');
    keys.push('landing.block1.tag', 'landing.block1.title', 'landing.block1.subtitle', 'landing.block1.spec_1', 'landing.block1.spec_2', 'landing.block1.spec_3');
    keys.push('landing.block2.eyebrow', 'landing.block2.title');
    var b2Items = Array.isArray(b2.items) ? b2.items : [];
    for (var i2 = 0; i2 < b2Items.length; i2++) keys.push('landing.block2.items.' + i2);
    keys.push('landing.block2.bottom_quote');
    if (b3.show_visual !== false) keys.push('photos.block3');
    keys.push('landing.block3.eyebrow', 'landing.block3.title');
    var b3Pts = Array.isArray(b3.points) ? b3.points : [];
    for (var i3 = 0; i3 < b3Pts.length; i3++) keys.push('landing.block3.points.' + i3);
    if (b4.show_visual !== false) keys.push('photos.block4');
    keys.push('landing.block4.eyebrow', 'landing.block4.title');
    var isProfileCard = (b4.layout === 'profile_card');
    var pfName = peCleanStr(prof.name || '');
    var pfBio = peCleanStr(prof.bio || '');
    var s4Prof = (t1L.section4_trust && t1L.section4_trust.profile) || {};
    var pBadges = Array.isArray(prof.badges) && prof.badges.length
      ? prof.badges
      : (Array.isArray(b4.profile_badges) && b4.profile_badges.length ? b4.profile_badges : (Array.isArray(s4Prof.badges) ? s4Prof.badges : []));
    var cleanedBadges = pBadges.map(function (x) { return peCleanStr(x); }).filter(Boolean).slice(0, 6);
    if (isProfileCard) {
      if (pfName || (d.partner_info && (d.partner_info.owner_name || d.partner_info.channel_name))) keys.push('landing.block4.profile_name');
      for (var ib1 = 0; ib1 < cleanedBadges.length; ib1++) keys.push('landing.block4.profile_badges.' + ib1);
      if (pfBio) keys.push('landing.block4.profile_bio');
      var cardQuote = peCleanStr(prof.quote || b4.stat_highlight || '');
      if (cardQuote && cardQuote !== pfBio) keys.push('landing.block4.profile_quote');
    } else {
      if (pfName) keys.push('landing.block4.profile_name');
      for (var ib2 = 0; ib2 < cleanedBadges.length; ib2++) keys.push('landing.block4.profile_badges.' + ib2);
      if (pfBio) keys.push('landing.block4.profile_bio');
      if (peCleanStr(b4.stat_highlight || prof.quote || '')) keys.push('landing.block4.stat_highlight');
    }
    keys.push('landing.block4.rec1_title', 'landing.block4.rec1_body', 'landing.block4.rec2_title', 'landing.block4.rec2_body');
    keys.push('landing.block5.eyebrow', 'landing.block5.sum_method', 'landing.block5.sum_benefit', 'landing.block5.sum_timing', 'landing.block5.notice', 'landing.block5.arrow_text');
    // ② 신청페이지 하단 보라색 신청 버튼
    keys.push('landing.apply_btn_text');
    // ③ 신청폼
    var t3 = d.tab3_application_form || d.tab2_application_form || {};
    var qs = Array.isArray(t3.questions) ? t3.questions : [];
    if (qs.length > 0) {
      keys.push('form.form_title', 'form.form_guide_text');
      qs.forEach(function (q, qi) {
        if (!q) return;
        keys.push('form.questions.' + qi + '.question_text');
        var opts = Array.isArray(q.options) ? q.options : [];
        opts.forEach(function (op, oi) { keys.push('form.questions.' + qi + '.options.' + oi); });
      });
    }
    // ④ 메시지 시리즈 #{변수}
    var alimSlots = PARTNER_EDIT.extractAlimtalkSlots(d);
    alimSlots.forEach(function (sl) {
      (sl.variableNames || []).forEach(function (vn) {
        var k = sl.slotId === 'tab3' ? ('alimtalk.tab3.' + vn) : ('alimtalk.' + sl.scope + '.' + sl.msgIndex + '_' + sl.branchIndex + '.' + vn);
        keys.push(k);
      });
    });
    return keys;
  };

  PARTNER_EDIT.normalizeSection2PainPatch = normalizeSection2PainPatch;
  if (typeof global !== 'undefined' && global.RagInterviewEngine) {
    global.RagInterviewEngine.normalizeSection2PainPatch = normalizeSection2PainPatch;
    global.RagInterviewEngine.getDefaultSection2PainIcons = getDefaultSection2PainIcons;
  }

  PARTNER_EDIT.computeCockpitFingerprint = function (campaignMaster) {
    var d = (campaignMaster && typeof campaignMaster === 'object') ? campaignMaster : {};
    var editSnap = PARTNER_EDIT.buildEditableSnapshot(d);
    var extra = {
      landing_style: (d.meta && d.meta.landing_style) || (d.brand && d.brand.landing_style) || '',
      design_theme: (d.brand_assets && d.brand_assets.design_theme) || '',
      primary_color: (d.brand_assets && d.brand_assets.primary_color) || '',
      secondary_color: (d.brand_assets && d.brand_assets.secondary_color) || '',
      logo: peFingerprintMedia(d.brand_assets && d.brand_assets.logo_base64),
      channel_name: (d.partner_info && d.partner_info.channel_name) || '',
      owner_name: (d.partner_info && d.partner_info.owner_name) || '',
      t3_body: (d.tab3_first_alimtalk && d.tab3_first_alimtalk.body) || '',
      t3_title: (d.tab3_first_alimtalk && d.tab3_first_alimtalk.title) || '',
      t3_btn: (d.tab3_first_alimtalk && d.tab3_first_alimtalk.button_name) || '',
      t3_url: (d.tab3_first_alimtalk && d.tab3_first_alimtalk.button_url) || '',
      t4_sig: ((d.tab4_interval_messages && d.tab4_interval_messages.sequence) || []).map(function (m) {
        return {
          t: m.timing || '',
          tp: m.template_type || '',
          br: (m.branches || []).map(function (b) {
            return {
              c: b.condition_desc || '',
              tid: b.template_id || '',
              v: b.variables || {},
              body: b.body_text_400chars || '',
              img: peFingerprintMedia(b.image_base64),
              btns: b.buttons || []
            };
          })
        };
      }),
      t5_sig: (Array.isArray(d.tab5_date_messages) ? d.tab5_date_messages : []).map(function (m) {
        return {
          dt: m.send_datetime || '',
          ti: m.title || '',
          tp: m.template_type || '',
          br: (m.branches || []).map(function (b) {
            return {
              c: b.condition_desc || '',
              tid: b.template_id || '',
              v: b.variables || {},
              body: b.body_text_400chars || '',
              img: peFingerprintMedia(b.image_base64),
              btns: b.buttons || []
            };
          })
        };
      })
    };
    return JSON.stringify({ s: editSnap, x: extra });
  };

  PARTNER_EDIT.normalizeActorEntry = function (entry) {
    if (!entry || typeof entry !== 'object') return null;
    var rawRole = String(entry.actorRole || entry.role || '마스터').trim();
    var role = rawRole.indexOf('운영자') !== -1 ? '운영자' : (rawRole.indexOf('관리자') !== -1 ? '관리자' : '마스터');
    var name = String(entry.actorName || entry.name || entry.actorNickname || '').trim();
    if (!name) return null;
    return {
      action: String(entry.action || '').trim(),
      actorKakaoId: String(entry.actorKakaoId || entry.kakaoId || '').trim(),
      actorPhone: String(entry.actorPhone || entry.phone || '').trim(),
      actorName: name,
      actorNickname: String(entry.actorNickname || entry.kakaoNickname || '').trim(),
      actorRole: role,
      at: String(entry.at || '').trim(),
      charged: Number(entry.charged) > 0 ? 1 : 0,
      changedCount: Math.max(0, parseInt(entry.changedCount, 10) || 0)
    };
  };

  PARTNER_EDIT.formatActorBadge = function (entry) {
    var norm = PARTNER_EDIT.normalizeActorEntry(entry);
    if (!norm) return '';
    if (norm.actorRole === '운영자') return '🛡️ 운영자 ' + norm.actorName;
    if (norm.actorRole === '관리자') return '↳ 관리자 ' + norm.actorName;
    return '👑 마스터 ' + norm.actorName;
  };

  PARTNER_EDIT.formatActorShortDate = function (atStr) {
    var s = String(atStr || '').trim();
    if (!s) return '';
    var m = s.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/);
    if (m) {
      var mm = String(m[2]).padStart(2, '0');
      var dd = String(m[3]).padStart(2, '0');
      if (m[4] !== undefined && m[5] !== undefined) {
        return mm + '/' + dd + ' ' + String(m[4]).padStart(2, '0') + ':' + String(m[5]).padStart(2, '0');
      }
      return mm + '/' + dd;
    }
    return s;
  };

  PARTNER_EDIT.resolveConsistentActorRoles = function (info) {
    var d = info || {};
    var cr = PARTNER_EDIT.normalizeActorEntry(d.createdBy);
    var md = PARTNER_EDIT.normalizeActorEntry(d.lastModifiedBy);
    var cf = PARTNER_EDIT.normalizeActorEntry(d.confirmedBy);
    var hist = Array.isArray(d.actorHistory) ? d.actorHistory.map(PARTNER_EDIT.normalizeActorEntry).filter(Boolean) : [];
    var all = [cr, md, cf].concat(hist).filter(Boolean);
    var roleByUid = {};
    var roleByPhone = {};
    var roleByName = {};
    var pri = function (r) { return r === '운영자' ? 3 : (r === '마스터' ? 2 : 1); };
    all.forEach(function (a) {
      var r = a.actorRole || '마스터';
      if (a.actorKakaoId) {
        if (!roleByUid[a.actorKakaoId] || pri(r) > pri(roleByUid[a.actorKakaoId])) roleByUid[a.actorKakaoId] = r;
      }
      if (a.actorPhone && a.actorPhone.length >= 9) {
        if (!roleByPhone[a.actorPhone] || pri(r) > pri(roleByPhone[a.actorPhone])) roleByPhone[a.actorPhone] = r;
      }
      var nk = String(a.actorName || '').trim().toLowerCase();
      if (nk) {
        if (!roleByName[nk] || pri(r) > pri(roleByName[nk])) roleByName[nk] = r;
      }
    });
    function fixRole(a) {
      if (!a) return null;
      var out = Object.assign({}, a);
      var nk = String(out.actorName || '').trim().toLowerCase();
      if (out.actorKakaoId && roleByUid[out.actorKakaoId]) out.actorRole = roleByUid[out.actorKakaoId];
      else if (out.actorPhone && roleByPhone[out.actorPhone]) out.actorRole = roleByPhone[out.actorPhone];
      else if (nk && roleByName[nk]) out.actorRole = roleByName[nk];
      return out;
    }
    return {
      createdBy: fixRole(cr),
      lastModifiedBy: fixRole(md),
      confirmedBy: fixRole(cf)
    };
  };

  PARTNER_EDIT.buildPartnerActorBarModel = function (info) {
    var fixed = PARTNER_EDIT.resolveConsistentActorRoles(info);
    var stageOrder = { confirmed: 3, modified: 2, created: 1 };
    var rawRows = [
      { key: 'confirmed', label: '세팅 확정', entry: fixed.confirmedBy },
      { key: 'modified', label: '최근 수정', entry: fixed.lastModifiedBy },
      { key: 'created', label: '최초 신청', entry: fixed.createdBy }
    ].filter(function (row) { return !!row.entry; }).map(function (row) {
      var e = row.entry;
      var tsMs = peParseKstTimestampMs(e.at);
      return {
        key: row.key,
        label: row.label,
        hasEntry: true,
        role: e.actorRole,
        roleBadge: e.actorRole === '운영자' ? '🛡️ 운영자' : (e.actorRole === '관리자' ? '↳ 관리자' : '👑 마스터'),
        name: e.actorName,
        time: PARTNER_EDIT.formatActorShortDate(e.at),
        rawAt: String(e.at || ''),
        tsMs: tsMs || 0
      };
    });

    // V8.2: 최신순(내림차순) 정렬 — 가장 최근 작업이 1행, '최초 신청(created)'은 항상 맨 아래 행
    rawRows.sort(function (a, b) {
      if (a.key === 'created' && b.key !== 'created') return 1;
      if (b.key === 'created' && a.key !== 'created') return -1;
      if (a.tsMs && b.tsMs && a.tsMs !== b.tsMs) return b.tsMs - a.tsMs;
      if (a.rawAt && b.rawAt && a.rawAt !== b.rawAt) return b.rawAt.localeCompare(a.rawAt);
      return (stageOrder[b.key] || 0) - (stageOrder[a.key] || 0);
    });

    var topRow = rawRows[0] || null;
    return {
      hasAny: rawRows.length > 0,
      count: rawRows.length,
      latest: topRow ? {
        key: topRow.key,
        actionLabel: topRow.label,
        role: topRow.role,
        roleBadge: topRow.roleBadge,
        name: topRow.name,
        time: topRow.time
      } : null,
      rows: rawRows
    };
  };

  /* ── V8.2: 신청직후(IMMEDIATE) 분리 & 자연 한글 발송 시점 포매터 ── */
  PARTNER_EDIT.isImmediateSeriesMessage = function (msg) {
    if (!msg || typeof msg !== 'object') return false;
    var raw = String(msg.timing || '').trim();
    var upper = raw.toUpperCase();
    if (upper === 'IMMEDIATE' || upper === 'INSTANT' || upper === 'NOW' || upper === 'AFTER_0_MIN' || upper === 'AFTER_0_DAYS' || upper === 'AFTER_0_DAY') {
      return true;
    }
    if (/^(IMMEDIATE|INSTANT|AFTER_0_(?:MIN|MINUTES?|DAYS?|HOURS?)|0\s*(?:분|초|일|시간)?(?:\s*뒤|\s*후)?|즉시(?:\s*발송)?|신청\s*직후(?:\s*발송)?)$/i.test(raw)) {
      return true;
    }
    if (msg.is_immediate === true) return true;
    if (typeof msg.delay_minutes === 'number' && msg.delay_minutes === 0 && (!msg.delay_days || Number(msg.delay_days) === 0) && (!raw || /즉시|직후/i.test(raw))) {
      return true;
    }
    return false;
  };

  PARTNER_EDIT.formatPartnerTimingKorean = function (timingRaw, scope, idx) {
    var raw = String(timingRaw || '').trim();
    var formatKoAmPm = function (hhNum, mmStr) {
      var hh = Number(hhNum);
      var mm = String(mmStr || '00').padStart(2, '0');
      var h12 = hh % 12;
      if (h12 === 0) h12 = 12;
      var hPad = String(h12).padStart(2, '0');
      return (hh < 12 ? '오전 ' : '오후 ') + hPad + ':' + mm;
    };

    if (scope === 'tab3' || scope === 'instant') return '신청 직후';
    if (PARTNER_EDIT.isImmediateSeriesMessage({ timing: raw })) return '신청 직후';

    // ISO / YYYY-MM-DD HH:mm 날짜 형식 (날짜발송)
    var mIso = raw.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2}))?/);
    if (mIso) {
      var yy = parseInt(mIso[1], 10);
      var mo = parseInt(mIso[2], 10);
      var dd = parseInt(mIso[3], 10);
      var daysKo = ['일', '월', '화', '수', '목', '금', '토'];
      var dtObj = new Date(yy, mo - 1, dd);
      var dow = isNaN(dtObj.getTime()) ? '' : ('(' + daysKo[dtObj.getDay()] + ')');
      var datePart = mo + '월 ' + dd + '일' + dow;
      if (mIso[4] !== undefined && mIso[5] !== undefined) {
        return datePart + ' ' + formatKoAmPm(parseInt(mIso[4], 10), mIso[5]);
      }
      return datePart;
    }

    // AFTER_N_DAYS_HHMM / AFTER_N_DAY_HHMM
    var mDayTime = raw.match(/^AFTER_(\d+)_DAYS?_(\d{2})(\d{2})$/i);
    if (mDayTime) {
      return parseInt(mDayTime[1], 10) + '일 뒤 · ' + formatKoAmPm(parseInt(mDayTime[2], 10), mDayTime[3]);
    }
    var mDay = raw.match(/^AFTER_(\d+)_DAYS?$/i);
    if (mDay) {
      return parseInt(mDay[1], 10) + '일 뒤';
    }
    var mMonthTime = raw.match(/^AFTER_(\d+)_MONTHS?_(\d{2})(\d{2})$/i);
    if (mMonthTime) {
      return parseInt(mMonthTime[1], 10) + '개월 뒤 · ' + formatKoAmPm(parseInt(mMonthTime[2], 10), mMonthTime[3]);
    }
    var mMonth = raw.match(/^AFTER_(\d+)_MONTHS?$/i);
    if (mMonth) {
      return parseInt(mMonth[1], 10) + '개월 뒤';
    }
    var mWeekTime = raw.match(/^AFTER_(\d+)_WEEKS?_(\d{2})(\d{2})$/i);
    if (mWeekTime) {
      return parseInt(mWeekTime[1], 10) + '주 뒤 · ' + formatKoAmPm(parseInt(mWeekTime[2], 10), mWeekTime[3]);
    }
    var mWeek = raw.match(/^AFTER_(\d+)_WEEKS?$/i);
    if (mWeek) {
      return parseInt(mWeek[1], 10) + '주 뒤';
    }
    var mHour = raw.match(/^AFTER_(\d+)_HOURS?$/i);
    if (mHour) {
      return parseInt(mHour[1], 10) + '시간 뒤';
    }
    var mMin = raw.match(/^AFTER_(\d+)_MIN(?:UTES?)?$/i);
    if (mMin) {
      return parseInt(mMin[1], 10) + '분 뒤';
    }
    if (scope === 'tab5' || scope === 'date') {
      return raw ? raw : ('지정일 ' + ((Number(idx) || 0) + 1) + '회차');
    }
    // 내부 영문 상수(예: AFTER_..., DELAY_...)가 남지 않도록 안전 변환
    if (/^[A-Z0-9_]+$/.test(raw)) {
      var nMatch = raw.match(/(\d+)/);
      return nMatch ? (nMatch[1] + '일 뒤') : (((Number(idx) || 0) + 1) + '회차 발송');
    }
    return raw || (((Number(idx) || 0) + 1) + '회차 발송');
  };

  PARTNER_EDIT.formatTimewarpHeading = function (timingRaw, scope, idx) {
    var koTiming = PARTNER_EDIT.formatPartnerTimingKorean(timingRaw, scope, idx);
    if (scope === 'tab5' || scope === 'date') {
      return '🗓️ ' + koTiming;
    }
    var raw = String(timingRaw || '').trim();
    var mDay = raw.match(/AFTER_(\d+)_DAYS?/i);
    if (mDay) {
      var dNum = parseInt(mDay[1], 10);
      var lead = dNum === 1 ? '하루가 지났습니다' : (dNum + '일이 지났습니다');
      return '🌙 ' + lead + ' · ' + koTiming.replace(' · ', ' ');
    }
    var mMonth = raw.match(/AFTER_(\d+)_MONTHS?/i);
    if (mMonth) {
      var mNum = parseInt(mMonth[1], 10);
      var mLead = mNum === 1 ? '한 달이 지났습니다' : (mNum + '개월이 지났습니다');
      return '🌙 ' + mLead + ' · ' + koTiming.replace(' · ', ' ');
    }
    return '🌙 시간이 지났습니다 · ' + koTiming.replace(' · ', ' ');
  };

  PARTNER_EDIT.buildActorSummaryLine = function (info, opts) {
    var options = opts || {};
    var fixed = PARTNER_EDIT.resolveConsistentActorRoles(info);
    var parts = [];
    var cr = PARTNER_EDIT.formatActorBadge(fixed.createdBy);
    var md = PARTNER_EDIT.formatActorBadge(fixed.lastModifiedBy);
    var cf = PARTNER_EDIT.formatActorBadge(fixed.confirmedBy);
    if (cr) parts.push('최초 신청: ' + cr);
    if (md) {
      var cnt = (options.includeChangedCount === true && fixed.lastModifiedBy && fixed.lastModifiedBy.changedCount)
        ? (' (' + fixed.lastModifiedBy.changedCount + '건)')
        : '';
      parts.push('최근 수정: ' + md + cnt);
    }
    if (cf) parts.push('세팅 확정: ' + cf);
    return parts.join(' · ');
  };

  /* =========================================================================
   * V9.0 Step 0 공통 핵심 맥락(campaign_core_context) 빌더 · 정규화 · 링크 요약 · 트랙 판별
   * ========================================================================= */
  var CORE_CONTEXT_TRACK_TYPES = ['webinar_event', 'consult_visit', 'direct_offer', 'care_referral'];
  var ALLOWED_TRUST_ASSET_TYPES = ['youtube', 'review_blog', 'kakao_coupon', 'chat_consult'];
  var ALLOWED_ALIMTALK_TEMPLATE_MODES = ['unset_draft', 'public_paste', 'pro_logo_header', 'pro_custom_new'];
  var DEFAULT_STANDARD_TAGS = {
    interest: '관심',
    attendance: '라이브입장',
    visit_intent: '예약관심',
    manual_done: '상담완료',
    revival: '다시보기',
    hot_lead: '고관심',
    paid_exclude: '결제완료'
  };

  var NON_CORE_CARE_RE = /(?:긴급\s*출동|열쇠|도어락|배관|누수|하수구|싱크대\s*막힘|보일러\s*수리|에어컨\s*(?:수리|청소)|세탁소|빨래방|이삿짐|용달|퀵서비스|견인|세차|철물점|편의점|분식|김밥|국밥|카페|커피숍|베이커리|빵집|반찬가게|정육점|동네\s*(?:매장|가게|식당|맛집|미용실)|네일샵|미용실|헤어샵|안경점|약국|꽃집)/i;
  var WEBINAR_EVENT_RE = /(?:웨비나|라이브|설명회|특강|세미나|워크숍|원데이\s*클래스|공개\s*강의|무료\s*강의|오픈\s*세션|챌린지\s*모집|오프라인\s*모임)/i;
  var DIRECT_OFFER_RE = /(?:직결\s*판매|바로\s*구매|쇼핑몰|스마트스토어|공동구매|사전예약\s*판매|패키지\s*구매|정기\s*구독|이커머스|전자책\s*판매|온라인\s*강의\s*바로\s*결제)/i;
  var ONE_TIME_RECURRENCE_RE = /(?:세미나|웨비나|특강|박람회|설명회|컨퍼런스|콘퍼런스|라이브|기수|\d+\s*기\s*모집|사전\s*예약|얼리버드|\d{1,2}\s*월\s*\d{1,2}\s*일|\b20\d{2}[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2}\b|(?:오전|오후)\s*\d{1,2}\s*시|(?:토요일|일요일)(?!\s*(?:·|,|및)?\s*(?:공휴일\s*)?휴무))/i;

  CONSULT.inferCampaignRecurrenceMode = function (seedInput) {
    if (seedInput == null) return 'evergreen';
    if (typeof seedInput === 'string') {
      var strClean = sanitizeText(seedInput).trim();
      if (!strClean) return 'evergreen';
      return ONE_TIME_RECURRENCE_RE.test(strClean) ? 'one_time' : 'evergreen';
    }
    if (typeof seedInput === 'object') {
      var explicitMode = String(seedInput.campaign_recurrence_mode || seedInput.recurrenceMode || '').trim();
      if (seedInput.userManualRecurrence === true && (explicitMode === 'evergreen' || explicitMode === 'one_time')) {
        return explicitMode;
      }
      var textChunks = [
        seedInput.rawText,
        seedInput.brainDumpText,
        seedInput.title,
        seedInput.description,
        seedInput.bodySnippet,
        seedInput.rawBodySnippet,
        seedInput.industryTopic,
        seedInput.detectedOfferName,
        seedInput.confirmedScanSummary,
        seedInput.eventText,
        seedInput.core_offer && seedInput.core_offer.name
      ].map(function (v) { return sanitizeText(toCleanDisplayText(v, '')).trim(); }).filter(Boolean);
      if (textChunks.length > 0) {
        if (ONE_TIME_RECURRENCE_RE.test(textChunks.join(' '))) return 'one_time';
        return 'evergreen';
      }
      if (
        seedInput.desired_customer_action === 'event_attendance' ||
        seedInput.track_type === 'webinar_event' ||
        Boolean(String(seedInput.event_datetime || '').trim())
      ) {
        return 'one_time';
      }
    }
    return 'evergreen';
  };

  function trimFallbackText20(raw, defaultFallback) {
    var clean = sanitizeText(toCleanDisplayText(raw, '')).replace(/\s+/g, ' ').trim();
    if (!clean) clean = sanitizeText(defaultFallback || '맞춤 안내').trim() || '맞춤 안내';
    var chars = Array.from(clean);
    if (chars.length > 20) {
      clean = chars.slice(0, 20).join('').trim();
    }
    while (clean.length > 20) {
      clean = clean.slice(0, clean.length - 1).trim();
    }
    return clean || '맞춤 안내';
  }

  function normalizeEventDatetime(raw, trackType) {
    if (trackType !== 'webinar_event') return '';
    var s = String(raw || '').trim();
    if (s) {
      var m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2}))?/);
      if (m) {
        var yyyy = m[1];
        var mo = String(Math.max(1, Math.min(12, parseInt(m[2], 10) || 1))).padStart(2, '0');
        var dd = String(Math.max(1, Math.min(31, parseInt(m[3], 10) || 1))).padStart(2, '0');
        var hh = m[4] !== undefined ? String(Math.max(0, Math.min(23, parseInt(m[4], 10) || 0))).padStart(2, '0') : '20';
        var mi = m[5] !== undefined ? String(Math.max(0, Math.min(59, parseInt(m[5], 10) || 0))).padStart(2, '0') : '00';
        return yyyy + '-' + mo + '-' + dd + ' ' + hh + ':' + mi;
      }
    }
    var fallbackDate = (typeof CONSULT.defaultFutureDateStr === 'function')
      ? CONSULT.defaultFutureDateStr(7)
      : '2027-01-15';
    return fallbackDate + ' 20:00';
  }

  CONSULT.detectBusinessTrackProfile = function (text, scanMeta) {
    var combined = [
      String(text || ''),
      scanMeta && scanMeta.title ? scanMeta.title : '',
      scanMeta && scanMeta.description ? scanMeta.description : '',
      scanMeta && scanMeta.bodySnippet ? scanMeta.bodySnippet.slice(0, 600) : ''
    ].filter(Boolean).join(' ');

    if (NON_CORE_CARE_RE.test(combined)) {
      return {
        track_type: 'care_referral',
        isNonCoreCare: true,
        label: '이용 후 만족도 체크 → 정기 점검 → 지인 소개/재방문 쿠폰(3통) 트랙',
        shortLabel: '사후관리·소개 3통 트랙',
        diagnosisNote: '이 업종은 긴 설득 메시지보다 한 번 이용한 고객에게 만족도 체크 → 정기 점검 알림 → 지인 소개/재방문 쿠폰 3통을 자동 발송하는 편이 실제 매출에 훨씬 유리합니다.'
      };
    }
    if (WEBINAR_EVENT_RE.test(combined)) {
      return {
        track_type: 'webinar_event',
        isNonCoreCare: false,
        label: '라이브/설명회 유도 후 72시간 클로징 트랙',
        shortLabel: '날짜 지정 라이브·설명회',
        diagnosisNote: '일정이 정해진 라이브·설명회는 신청 직후 안내와 행사 전 리마인드, 종료 직후 72시간 클로징 흐름이 전환율이 가장 높습니다.'
      };
    }
    if (DIRECT_OFFER_RE.test(combined)) {
      return {
        track_type: 'direct_offer',
        isNonCoreCare: false,
        label: '혜택 경험 → 신뢰 증거 → 72시간 직결 구매 트랙',
        shortLabel: '상시 직결 판매',
        diagnosisNote: '무료 혜택이나 첫 경험 이후 5통의 신뢰·반론 해소 메시지로 바로 결제를 이끌어내는 구조가 적합합니다.'
      };
    }
    return {
      track_type: 'consult_visit',
      isNonCoreCare: false,
      label: '라이브/상담 유도 후 72시간 클로징 트랙',
      shortLabel: '상시 1:1·방문 상담',
      diagnosisNote: '고관여 업종은 앞단 무료 자료·진단으로 부담 없이 유입시킨 뒤 5통의 설득 메시지로 상담·방문과 본상품 결제를 연결하는 구조가 가장 효과적입니다.'
    };
  };

  CONSULT.recommendQualifyingQuestion = function (topicOrCtx) {
    var seed = '';
    var trackType = 'consult_visit';
    if (typeof topicOrCtx === 'string') {
      seed = topicOrCtx;
    } else if (topicOrCtx && typeof topicOrCtx === 'object') {
      trackType = String(topicOrCtx.track_type || 'consult_visit');
      seed = [
        topicOrCtx.industryTopic,
        topicOrCtx.subIndustry,
        topicOrCtx.targetCustomer,
        topicOrCtx.lead_magnet,
        topicOrCtx.core_offer && topicOrCtx.core_offer.name
      ].filter(Boolean).join(' ');
    }
    if (trackType === 'care_referral' || NON_CORE_CARE_RE.test(seed)) {
      return {
        question: '이번 이용 후 가장 도움이 되었던 부분이나 다음에 필요하신 관리가 있으신가요?',
        options: ['정기 점검 알림 받기', '지인·가족 소개 혜택 받기', '다음 재방문 쿠폰 받기'],
        sheet_field: 'my.고민유형',
        sheet_var: '#{@my.고민유형}',
        fallback_text: trimFallbackText20('정기 관리 안내')
      };
    }
    if (/정책자금|지원사업|세무|법인|창업|컨설팅|소상공인/.test(seed)) {
      return {
        question: '현재 가장 먼저 해결하고 싶은 자금·사업 과제는 무엇인가요?',
        options: ['올해 정책자금·지원금 자격 진단', '운전자금·시설자금 한도 확보', '세무·법인 전환 및 절세 전략', '초기 창업·사업계획서 준비'],
        sheet_field: 'my.고민유형',
        sheet_var: '#{@my.고민유형}',
        fallback_text: trimFallbackText20('맞춤 자금 진단')
      };
    }
    if (/병원|치과|한의원|피부|성형|다이어트|필라테스|PT|체형/.test(seed)) {
      return {
        question: '가장 우선으로 개선하고 싶은 부위나 고민은 무엇인가요?',
        options: ['통증·체형 교정 및 회복', '집중 관리 프로그램 상담', '비용·기간 맞춤 견적 확인', '첫 방문 체험 먼저 받아보기'],
        sheet_field: 'my.고민유형',
        sheet_var: '#{@my.고민유형}',
        fallback_text: trimFallbackText20('맞춤 케어 상담')
      };
    }
    if (WEBINAR_EVENT_RE.test(seed) || trackType === 'webinar_event') {
      return {
        question: '이번 라이브·설명회에서 가장 기대하시는 핵심 주제는 무엇인가요?',
        options: ['초보도 바로 따라하는 핵심 전략', '실제 성공 사례와 수익 구조', '우리 상황에 맞는 1:1 적용법', '전체 로드맵과 Q&A 확인'],
        sheet_field: 'my.고민유형',
        sheet_var: '#{@my.고민유형}',
        fallback_text: trimFallbackText20('핵심 실전 전략')
      };
    }
    return {
      question: '현재 가장 먼저 해결하고 싶은 고민이나 관심 분야는 무엇인가요?',
      options: ['내 상황에 맞는 맞춤 진단 받기', '실제 사례와 비용·구성 확인', '전문가 1:1 상담으로 방향 잡기', '무료 자료·혜택 먼저 살펴보기'],
      sheet_field: 'my.고민유형',
      sheet_var: '#{@my.고민유형}',
      fallback_text: trimFallbackText20('맞춤 핵심 고민')
    };
  };

  /* ── [V10.5-1 과제 2] 링크 스캔 결과 상업 오퍼 유무 정밀 판별 (비상품 콘텐츠 vs 판매 상품·서비스) ── */
  var V105_NON_COMMERCIAL_CONTENT_RE = /(?:코미디|개그|예능|유머|패러디|브이로그|vlog|일상\s*(?:영상|브이로그|기록|공유)|추억|감성\s*(?:코미디|영상|브이로그)|리액션|먹방|쇼츠|shorts|밈|meme|웃긴|레전드|썰\s*풀|플레이리스트|asmr|게임\s*(?:실황|방송)|댓글\s*참여|채널\s*구독|입소문\s*확산|구독과\s*좋아요)/i;
  var V105_EXPLICIT_COMMERCIAL_OFFER_RE = /(?:수강\s*신청|강의\s*(?:신청|모집|구매|등록)|특강\s*(?:신청|모집|안내)|설명회\s*(?:신청|모집)|컨설팅\s*(?:신청|문의|상담)|무료\s*진단|1\s*:\s*1\s*상담|정밀\s*상담|상담\s*(?:신청|예약|문의)|방문\s*예약|체험\s*방문|사전\s*예약|예약\s*(?:주문|문의)|선물\s*세트|단골\s*재구매|재구매|진료\s*예약|시술\s*(?:예약|안내|이벤트)|구매\s*하기|판매\s*(?:중|가격|안내)|결제|견적\s*(?:문의|상담)|스마트스토어|쇼핑몰|브랜드\s*스토어|회원권|체험권|정규\s*등록|클래스\s*(?:모집|신청|등록)|프로그램\s*(?:모집|신청|등록)|패키지\s*(?:할인|구매|안내)|정기\s*배송|구독\s*플랜|매장\s*(?:방문|예약)|오프라인\s*매장|\d+\s*만\s*원)/i;

  CONSULT.detectCommercialOfferPresence = function (scanResult, summaryObj) {
    var sr = (scanResult && typeof scanResult === 'object') ? scanResult : {};
    var sum = (summaryObj && typeof summaryObj === 'object') ? summaryObj : {};
    var title = sanitizeText(sr.title || '').trim();
    var desc = sanitizeText(sr.description || '').trim();
    var body = sanitizeText(sr.bodySnippet || sr.rawBodySnippet || '').slice(0, 1600).trim();
    var topic = sanitizeText(sum.industryTopic || '').trim();
    var target = sanitizeText(sum.targetCustomer || '').trim();
    var dir = sanitizeText(sum.recommendedTrackLabel || '').trim();
    var combined = [title, desc, body, topic, target, dir].filter(Boolean).join(' ');

    var hasNonCommercial = V105_NON_COMMERCIAL_CONTENT_RE.test(combined);
    var hasExplicitCommercial = V105_EXPLICIT_COMMERCIAL_OFFER_RE.test(combined);
    var hasClearCommercialOffer = hasExplicitCommercial || !hasNonCommercial;

    // 유튜브 등 콘텐츠 링크인데 상업 판매 신호가 전무하고 댓글/구독/추억/코미디 성격이면 비상품 분기
    if (!hasExplicitCommercial && hasNonCommercial) {
      hasClearCommercialOffer = false;
    }

    var contentSummaryLabel = v94CleanCompleteKoreanPhrase(topic || title || desc, '링크 콘텐츠');
    var detectedOfferName = hasClearCommercialOffer
      ? v94CleanCompleteKoreanPhrase(sum.detectedOfferName || topic || title, '맞춤 상품·서비스')
      : '';

    var recommendedAction = 'consult_inquiry';
    var recommendedPriceBand = '상담 후 견적';
    if (WEBINAR_EVENT_RE.test(combined) && hasClearCommercialOffer) {
      recommendedAction = 'event_attendance';
      recommendedPriceBand = '무료·참여/모집';
    } else if (/사전\s*예약|선물\s*세트|예약\s*주문|산지\s*직송|가정용|재구매/.test(combined) && hasClearCommercialOffer) {
      recommendedAction = 'direct_purchase';
      recommendedPriceBand = '1~10만 원대';
    } else if (NON_CORE_CARE_RE.test(combined) && hasClearCommercialOffer) {
      recommendedAction = 'revisit_referral';
      recommendedPriceBand = '1~10만 원대';
    } else if (/매장|지점|방문|오프라인|치과|병원|한의원|피부과|클리닉|필라테스|스튜디오|공방|미용|카페|PT|체형\s*교정/.test(combined) && hasClearCommercialOffer) {
      recommendedAction = 'store_visit';
      recommendedPriceBand = '10~30만 원대';
    } else if (DIRECT_OFFER_RE.test(combined) && hasClearCommercialOffer) {
      recommendedAction = 'direct_purchase';
      recommendedPriceBand = '10~30만 원대';
    } else if (/특강|강의|클래스|코스|아카데미|교육|코칭/.test(combined) && hasClearCommercialOffer) {
      recommendedAction = 'direct_purchase';
      recommendedPriceBand = '30~100만 원대';
    }

    if (/무료|참여\s*모집/.test(combined) && hasClearCommercialOffer && !/\d+\s*만\s*원|정규\s*등록|1\s*:\s*1\s*정밀\s*상담/.test(combined)) {
      recommendedPriceBand = '무료·참여/모집';
    } else if (/100\s*만\s*원\s*이상|고액|프리미엄\s*컨설팅|임플란트|법인/.test(combined) && hasClearCommercialOffer) {
      recommendedPriceBand = '100만 원 이상';
    }

    return sanitizeObject({
      has_clear_commercial_offer: !!hasClearCommercialOffer,
      content_summary_label: contentSummaryLabel,
      detected_offer_name: detectedOfferName,
      recommended_action: recommendedAction,
      recommended_price_band: recommendedPriceBand,
      reason: hasClearCommercialOffer
        ? '입력 내용에서 실제 안내·판매 중인 상품 또는 상담·모집 오퍼가 확인되었습니다.'
        : '내용이 정보·예능·일상 중심으로 파악되어 최종 판매·모집 목표를 먼저 확인합니다.'
    });
  };

  CONSULT.summarizeScannedReference = function (scanResult, opts) {
    opts = opts || {};
    var sr = (scanResult && typeof scanResult === 'object') ? scanResult : {};
    var title = sanitizeText(sr.title || '').trim();
    var author = sanitizeText(sr.author || '').trim();
    var desc = sanitizeText(sr.description || '').trim();
    var body = sanitizeText(sr.bodySnippet || '').slice(0, 2000).trim();
    var mergedText = [title, desc, body].filter(Boolean).join(' ');
    var trackInfo = CONSULT.detectBusinessTrackProfile(mergedText, sr);

    var buildLocalSummary = function () {
      var industryTopic = '';
      var cleanDirectLead = function (rawStr) {
        return String(rawStr || '')
          .replace(/^[^\s가-힣A-Za-z0-9]{1,3}\s+/, '')
          .replace(/(?:고객에게|분들께|대상으로)\s*/g, '')
          .replace(/\s*(?:받고|받으며|알리고|만들고|이어지게\s*하고|연결하고)\s*싶(?:어요|습니다|다)\.?$/g, '')
          .replace(/\s*(?:하고\s*싶(?:어요|습니다|다)|원합니다|원해요)\.?$/g, '')
          .replace(/\s+/g, ' ')
          .trim();
      };
      if (title) {
        industryTopic = v94CleanCompleteKoreanPhrase(
          cleanDirectLead(title.replace(/\s*[-|:·]\s*(?:네이버\s*블로그|YouTube|유튜브|공식).*$/i, '').trim()),
          '맞춤 비즈니스 캠페인'
        );
      } else if (desc) {
        industryTopic = v94CleanCompleteKoreanPhrase(cleanDirectLead(desc), '맞춤 비즈니스 캠페인');
      } else {
        var firstSentence = cleanDirectLead(body.split(/[\n.!?]/)[0] || '');
        industryTopic = v94CleanCompleteKoreanPhrase(firstSentence || '맞춤 비즈니스 캠페인', '맞춤 비즈니스 캠페인');
      }
      var targetCustomer = '';
      var tMatch = mergedText.match(/([가-힣A-Za-z0-9\s]{2,28}(?:사업자|대표님|원장님|소상공인|직장인|학부모|부모님|예비\s*창업자|초보자|고객님|수강생|환자분|신혼부부|자영업자|프리랜서|시청자|대중|단골\s*고객|고객))/);
      if (tMatch && tMatch[1] && tMatch[1].trim().length >= 3) {
        targetCustomer = tFirst(tMatch[1].replace(/\s+/g, ' ').trim(), 44);
      } else if (trackInfo.isNonCoreCare) {
        targetCustomer = '이미 서비스를 한 번 이용한 기존·동네 고객';
      } else if (desc && desc !== title) {
        targetCustomer = tFirst(desc.split(/[\n.!?]/)[0] || '', 44);
      } else {
        targetCustomer = industryTopic + '에 관심 있는 핵심 잠재 고객';
      }

      var cleanDirection = String(trackInfo.label || '').replace(/\s*세일즈\s*트랙\s*$/g, '').replace(/\s*트랙\s*$/g, '').trim() || '맞춤 신뢰 누적 및 자연스러운 신청 유도';
      var commercialInfo = CONSULT.detectCommercialOfferPresence(sr, {
        industryTopic: industryTopic,
        targetCustomer: targetCustomer,
        recommendedTrackLabel: cleanDirection
      });

      var confirmedLines = [
        '업종·주제: ' + industryTopic,
        '주요 타깃: ' + targetCustomer,
        '추천 설득 방향: ' + cleanDirection
      ];
      if (author) confirmedLines.push('운영 채널: ' + tFirst(author, 30));

      var localRecurrenceMode = CONSULT.inferCampaignRecurrenceMode({
        title: title,
        description: desc,
        bodySnippet: body,
        industryTopic: industryTopic,
        detectedOfferName: commercialInfo.has_clear_commercial_offer ? commercialInfo.detected_offer_name : ''
      });

      return {
        sourceType: sr.sourceType || 'web',
        normalizedUrl: sr.normalizedUrl || '',
        industryTopic: sanitizeText(industryTopic),
        targetCustomer: sanitizeText(targetCustomer),
        recommendedTrack: trackInfo.track_type,
        recommendedTrackLabel: cleanDirection,
        isNonCoreCare: trackInfo.isNonCoreCare,
        diagnosisNote: trackInfo.diagnosisNote,
        author: author,
        has_clear_commercial_offer: commercialInfo.has_clear_commercial_offer,
        detectedOfferName: commercialInfo.has_clear_commercial_offer ? commercialInfo.detected_offer_name : '',
        recommendedAction: commercialInfo.recommended_action,
        recommendedPriceBand: commercialInfo.recommended_price_band,
        campaign_recurrence_mode: localRecurrenceMode,
        confirmedScanSummary: sanitizeText(confirmedLines.join('\n'))
      };
    };

    var localSummary = buildLocalSummary();
    if (!CONSULT.hasAiAvailable(opts) || isLiveAiBlockedForTest(opts)) {
      return Promise.resolve(localSummary);
    }

    var sys = [
      '당신은 비즈니스 링크 텍스트(최대 2,000자)를 오독 없이 정확히 3줄로 압축하고 실제 판매·모집 상품 유무를 판별하는 전략 브리퍼입니다.',
      '없는 상품이나 과장된 타깃을 절대 지어내지 말고, 제공된 원문 팩트만 기반으로 아래 JSON만 출력하세요.',
      '코미디·브이로그·일상·추억·단순 예능/정보 영상처럼 실제 판매·모집 중인 상품이나 서비스가 명확하지 않으면 반드시 has_clear_commercial_offer를 false로, detectedOfferName을 빈 문자열("")로 반환하세요.',
      '금지어(' + TOSS_BANNED_LIT + ') 및 "트랙"이라는 내부 용어 절대 금지.',
      'JSON: {"industryTopic":"파악한 업종·주제 1줄(40자이내)","targetCustomer":"주요 타깃 고객 1줄(40자이내)","recommendedTrack":"webinar_event|consult_visit|direct_offer|care_referral","recommendedTrackLabel":"추천 설득 방향 1줄","has_clear_commercial_offer":true,"detectedOfferName":"실제 판매·모집 상품명(없으면 빈 문자열)","recommendedAction":"consult_inquiry|event_attendance|direct_purchase|store_visit|revisit_referral","recommendedPriceBand":"무료·참여/모집|1~10만 원대|10~30만 원대|30~100만 원대|100만 원 이상|상담 후 견적"}'
    ].join('\n');
    var usr = [
      '출처 유형: ' + (sr.sourceType || 'web'),
      '제목: ' + title,
      '채널/작성자: ' + author,
      '설명: ' + desc,
      '본문 발췌(최대 2000자): ' + body
    ].join('\n');

    return Promise.resolve().then(function () {
      return TOSS.callAI({
        mode: opts.mode,
        proxyUrl: opts.proxyUrl,
        token: opts.token || opts.userToken || '',
        userToken: opts.userToken || opts.token || '',
        kakao_user_id: opts.kakao_user_id || '',
        deviceId: opts.deviceId || '',
        tier: opts.tier || '',
        chatPhase: 'link_scan_summary',
        system: sys,
        user: usr,
        temperature: 0.2,
        maxOutputTokens: 512,
        thinkingBudget: 0,
        signal: opts.signal || null,
        forceLive: !!opts.forceLive,
        allowLiveInLocal: !!opts.allowLiveInLocal
      });
    }).then(function (raw) {
      var parsed = extractJson(raw);
      if (!parsed || typeof parsed !== 'object') return localSummary;
      var nextTrack = CORE_CONTEXT_TRACK_TYPES.indexOf(parsed.recommendedTrack) !== -1
        ? parsed.recommendedTrack
        : localSummary.recommendedTrack;
      var nextIndustry = sanitizeText(toCleanDisplayText(parsed.industryTopic, localSummary.industryTopic));
      var nextTarget = sanitizeText(toCleanDisplayText(parsed.targetCustomer, localSummary.targetCustomer));
      var nextTrackLabel = sanitizeText(toCleanDisplayText(parsed.recommendedTrackLabel, localSummary.recommendedTrackLabel))
        .replace(/\s*세일즈\s*트랙\s*$/g, '')
        .replace(/\s*트랙\s*$/g, '')
        .trim() || localSummary.recommendedTrackLabel;

      var recheck = CONSULT.detectCommercialOfferPresence(sr, {
        industryTopic: nextIndustry,
        targetCustomer: nextTarget,
        recommendedTrackLabel: nextTrackLabel,
        detectedOfferName: parsed.detectedOfferName || ''
      });
      var hasOffer = (typeof parsed.has_clear_commercial_offer === 'boolean')
        ? parsed.has_clear_commercial_offer
        : recheck.has_clear_commercial_offer;
      // 비상품 콘텐츠 안전 재검증: 코미디/일상 콘텐츠인데 명시적 판매어가 없으면 강제 false
      if (hasOffer && !recheck.has_clear_commercial_offer && !V105_EXPLICIT_COMMERCIAL_OFFER_RE.test(String(parsed.detectedOfferName || '') + ' ' + mergedText)) {
        hasOffer = false;
      }
      var nextOfferName = hasOffer
        ? sanitizeText(toCleanDisplayText(parsed.detectedOfferName, recheck.detected_offer_name || nextIndustry))
        : '';
      var validActions = ['consult_inquiry', 'event_attendance', 'direct_purchase', 'store_visit', 'revisit_referral'];
      var nextAction = validActions.indexOf(parsed.recommendedAction) !== -1
        ? parsed.recommendedAction
        : recheck.recommended_action;
      var nextPriceBand = sanitizeText(toCleanDisplayText(parsed.recommendedPriceBand, recheck.recommended_price_band));

      var summaryLines = [
        '업종·주제: ' + nextIndustry,
        '주요 타깃: ' + nextTarget,
        '추천 설득 방향: ' + nextTrackLabel
      ];
      if (author) summaryLines.push('운영 채널: ' + tFirst(author, 30));
      var parsedRecurrenceMode = CONSULT.inferCampaignRecurrenceMode({
        title: title,
        description: desc,
        bodySnippet: body,
        industryTopic: nextIndustry,
        detectedOfferName: nextOfferName
      });
      return {
        sourceType: sr.sourceType || 'web',
        normalizedUrl: sr.normalizedUrl || '',
        industryTopic: nextIndustry,
        targetCustomer: nextTarget,
        recommendedTrack: nextTrack,
        recommendedTrackLabel: nextTrackLabel,
        isNonCoreCare: nextTrack === 'care_referral',
        diagnosisNote: trackInfo.diagnosisNote,
        author: author,
        has_clear_commercial_offer: hasOffer,
        detectedOfferName: nextOfferName,
        recommendedAction: nextAction,
        recommendedPriceBand: nextPriceBand,
        campaign_recurrence_mode: parsedRecurrenceMode,
        confirmedScanSummary: sanitizeText(summaryLines.join('\n'))
      };
    }).catch(function () {
      return localSummary;
    });
  };

  /* ── V9.4 유틸: 단일 점 시트 변수 정규화 · 가격대 티어 판별 · 절단('...') 없는 완결 한국어 구문 추출 ── */
  function v94NormalizeSheetField(raw) {
    var s = String(raw == null ? '' : raw).trim();
    s = s.replace(/^[#{@\s]+/, '').replace(/[}\s]+$/, '');
    s = s.replace(/\.{2,}/g, '.').replace(/^\.+|\.+$/g, '');
    if (!s) return 'my.고민유형';
    // my.my.고민유형 -> my.고민유형
    while (/^my\.my\./i.test(s)) {
      s = s.replace(/^my\.my\./i, 'my.');
    }
    if (!/^my\./i.test(s)) {
      s = 'my.' + s.replace(/^\.+/, '');
    }
    s = s.replace(/\.{2,}/g, '.').replace(/\.+$/, '');
    return s === 'my' ? 'my.고민유형' : s;
  }

  function v94NormalizeSheetVarTokensInText(text) {
    var s = String(text == null ? '' : text);
    if (!s || s.indexOf('#{@') === -1) return s;
    return s.replace(/#\{@([^}]+)\}/g, function (_, inner) {
      var cleaned = String(inner || '').trim()
        .replace(/\.{2,}/g, '.')
        .replace(/^\.+|\.+$/g, '');
      while (/^my\.my\./i.test(cleaned)) {
        cleaned = cleaned.replace(/^my\.my\./i, 'my.');
      }
      return '#{@' + (cleaned || 'my.고민유형') + '}';
    });
  }

  function v94ResolveOfferPriceTier(priceBandOrTier, trackType) {
    var raw = String(priceBandOrTier || '').trim();
    var low = raw.toLowerCase();
    if (!raw) return trackType === 'care_referral' ? 'care_coupon' : 'high_ticket_30_100m';
    if (low === 'free_participation' || /무료|참여\s*\/\s*모집|참여·모집|무료\s*모집|무료\s*참여|집회|무료\s*구독/.test(raw)) {
      return 'free_participation';
    }
    if (low === 'low_ticket_1_10m' || /1\s*~\s*10만|1만\s*~\s*10만|소액|저가|1~9만/.test(raw)) {
      return 'low_ticket_1_10m';
    }
    if (low === 'mid_ticket_10_30m' || /10\s*~\s*30만/.test(raw)) {
      return 'mid_ticket_10_30m';
    }
    if (low === 'high_ticket_30_100m' || /30\s*~\s*100만|30\s*~\s*50만|50\s*~\s*100만/.test(raw)) {
      return 'high_ticket_30_100m';
    }
    if (low === 'premium_100m_plus' || /100만\s*원?\s*이상|고액|프리미엄/.test(raw)) {
      return 'premium_100m_plus';
    }
    if (low === 'custom_quote' || /상담\s*후\s*견적|맞춤\s*견적|별도\s*문의/.test(raw)) {
      return 'custom_quote';
    }
    if (low === 'care_coupon' || /재방문|단골\s*쿠폰|소개\s*쿠폰/.test(raw)) {
      return 'care_coupon';
    }
    return 'custom_direct';
  }

  function v94CleanCompleteKoreanPhrase(rawText, fallback) {
    var s = sanitizeText(toCleanDisplayText(rawText, '')).replace(/\s+/g, ' ').trim();
    s = s.replace(/(?:\.\.\.|…)+\s*$/g, '').replace(/(?:\.\.\.|…)+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!s) return sanitizeText(fallback || '').trim();
    // 구분자(-, |, ·, —) 기준으로 지나치게 긴 부가 설명이 붙은 경우 첫 핵심 명사구만 깔끔히 추출 (글자수 절단 '...' 금지)
    if (Array.from(s).length > 36) {
      var parts = s.split(/\s*(?:\||—| - | · |,)\s*/).map(function (p) { return p.trim(); }).filter(Boolean);
      if (parts.length > 1 && Array.from(parts[0]).length >= 4) {
        s = parts[0];
      }
    }
    return s;
  }

  CONSULT.normalizeCampaignCoreContext = function (raw, fallbackOpt) {
    var src = (raw && typeof raw === 'object') ? raw : {};
    var fb = (fallbackOpt && typeof fallbackOpt === 'object') ? fallbackOpt : {};

    var rawRecurrence = String(src.campaign_recurrence_mode || fb.campaign_recurrence_mode || '').trim();
    var hasExplicitRecurrence = (rawRecurrence === 'evergreen' || rawRecurrence === 'one_time');
    var recurrenceMode = hasExplicitRecurrence
      ? rawRecurrence
      : CONSULT.inferCampaignRecurrenceMode(src);

    var rawTrack = String(src.track_type || fb.track_type || 'consult_visit').trim();
    var trackType = CORE_CONTEXT_TRACK_TYPES.indexOf(rawTrack) !== -1 ? rawTrack : 'consult_visit';
    if (recurrenceMode === 'evergreen' && trackType === 'webinar_event') {
      var actHint = String(src.desired_customer_action || fb.desired_customer_action || '').trim();
      trackType = actHint === 'direct_purchase' ? 'direct_offer' : (actHint === 'revisit_referral' ? 'care_referral' : 'consult_visit');
    } else if (recurrenceMode === 'one_time' && hasExplicitRecurrence && trackType !== 'webinar_event') {
      trackType = 'webinar_event';
    }

    var eventDatetime = recurrenceMode === 'evergreen'
      ? ''
      : normalizeEventDatetime(src.event_datetime || fb.event_datetime || '', recurrenceMode === 'one_time' ? 'webinar_event' : trackType);
    var needsPhoneCall = typeof src.needs_phone_call === 'boolean'
      ? src.needs_phone_call
      : (typeof fb.needs_phone_call === 'boolean' ? fb.needs_phone_call : false);

    var leadMagnetModeRaw = String(src.lead_magnet_mode || fb.lead_magnet_mode || '').trim();
    var noExtraLeadMagnet = (src.no_extra_lead_magnet === true) ||
      (leadMagnetModeRaw === 'direct_apply') ||
      (src.no_extra_lead_magnet !== false && leadMagnetModeRaw !== 'free_benefit' && fb.no_extra_lead_magnet === true);
    var leadMagnetMode = noExtraLeadMagnet ? 'direct_apply' : 'free_benefit';
    var leadMagnet = noExtraLeadMagnet
      ? sanitizeText(toCleanDisplayText(src.lead_magnet || '', '')).slice(0, 140)
      : sanitizeText(toCleanDisplayText(src.lead_magnet || fb.lead_magnet, '')).slice(0, 140);
    var rawOffer = (src.core_offer && typeof src.core_offer === 'object') ? src.core_offer : {};
    var fbOffer = (fb.core_offer && typeof fb.core_offer === 'object') ? fb.core_offer : {};
    var resolvedPriceBand = sanitizeText(toCleanDisplayText(rawOffer.price_band || fbOffer.price_band, '')).slice(0, 60);
    var resolvedPriceTier = v94ResolveOfferPriceTier(rawOffer.price_tier || resolvedPriceBand || fbOffer.price_tier || fbOffer.price_band, trackType);
    var rawExplicitPrice = (rawOffer.actual_ticket_price_krw !== undefined && rawOffer.actual_ticket_price_krw !== null && rawOffer.actual_ticket_price_krw !== '')
      ? Number(rawOffer.actual_ticket_price_krw)
      : ((fbOffer.actual_ticket_price_krw !== undefined && fbOffer.actual_ticket_price_krw !== null && fbOffer.actual_ticket_price_krw !== '')
          ? Number(fbOffer.actual_ticket_price_krw)
          : NaN);
    var coreOffer = {
      name: sanitizeText(toCleanDisplayText(rawOffer.name || fbOffer.name || (typeof src.core_offer === 'string' ? src.core_offer : ''), '')).slice(0, 120),
      price_band: resolvedPriceBand,
      price_tier: resolvedPriceTier,
      summary: sanitizeText(toCleanDisplayText(rawOffer.summary || fbOffer.summary || rawOffer.name || fbOffer.name, '')).slice(0, 160)
    };
    if (Number.isFinite(rawExplicitPrice) && rawExplicitPrice >= 0) {
      coreOffer.actual_ticket_price_krw = Math.round(rawExplicitPrice);
    }

    var rawQual = (src.qualifying_question && typeof src.qualifying_question === 'object') ? src.qualifying_question : {};
    var fbQual = (fb.qualifying_question && typeof fb.qualifying_question === 'object') ? fb.qualifying_question : CONSULT.recommendQualifyingQuestion({
      track_type: trackType,
      lead_magnet: leadMagnet,
      core_offer: coreOffer
    });
    var sheetFieldRaw = v94NormalizeSheetField(rawQual.sheet_field || fbQual.sheet_field || 'my.고민유형');
    var sheetVar = '#{@' + sheetFieldRaw + '}';
    var qualOptsRaw = Array.isArray(rawQual.options) && rawQual.options.length ? rawQual.options : (Array.isArray(fbQual.options) ? fbQual.options : []);
    var qualOptions = qualOptsRaw
      .map(function (o) { return sanitizeText(toCleanDisplayText(o, '')).slice(0, 48); })
      .filter(Boolean)
      .slice(0, 5);
    var qualifyingQuestion = {
      question: sanitizeText(toCleanDisplayText(rawQual.question || fbQual.question, '현재 가장 먼저 해결하고 싶은 고민은 무엇인가요?')).slice(0, 120),
      options: qualOptions,
      sheet_field: sheetFieldRaw,
      sheet_var: sheetVar,
      fallback_text: trimFallbackText20(rawQual.fallback_text || fbQual.fallback_text || (qualOptions[0] || '맞춤 안내'), '맞춤 안내')
    };

    var rawObj = Array.isArray(src.objections_top2)
      ? src.objections_top2
      : (Array.isArray(fb.objections_top2) ? fb.objections_top2 : []);
    var objectionsTop2 = [];
    rawObj.forEach(function (item) {
      var cleanItem = sanitizeText(toCleanDisplayText(item, '')).slice(0, 80);
      if (cleanItem && objectionsTop2.indexOf(cleanItem) === -1 && objectionsTop2.length < 2) {
        objectionsTop2.push(cleanItem);
      }
    });

    var rawTrust = Array.isArray(src.trust_assets)
      ? src.trust_assets
      : (Array.isArray(fb.trust_assets) ? fb.trust_assets : []);
    var trustAssets = rawTrust.map(function (ta) {
      if (!ta || typeof ta !== 'object') return null;
      var tType = String(ta.type || '').trim();
      if (ALLOWED_TRUST_ASSET_TYPES.indexOf(tType) === -1) return null;
      var defaultLabels = {
        youtube: '유튜브 영상',
        review_blog: '후기·사례 글',
        kakao_coupon: '카톡 할인쿠폰',
        chat_consult: '1:1 카톡 상담 유도'
      };
      var cleanUrl = String(ta.url || '').trim().slice(0, 500);
      return {
        type: tType,
        label: sanitizeText(toCleanDisplayText(ta.label, defaultLabels[tType] || tType)).slice(0, 60),
        url: cleanUrl,
        deferred_to_admin: !cleanUrl && !!ta.deferred_to_admin
      };
    }).filter(Boolean);

    var rawClosing = (src.closing_trigger && typeof src.closing_trigger === 'object') ? src.closing_trigger : {};
    var fbClosing = (fb.closing_trigger && typeof fb.closing_trigger === 'object') ? fb.closing_trigger : {};
    var defaultClosingType = trackType === 'care_referral' ? 'referral_revisit_coupon' : 'earlybird_72h';
    var defaultClosingLabel = trackType === 'care_referral' ? '지인 소개·재방문 특별 쿠폰' : '72시간 얼리버드 특가';
    var closingTrigger = {
      type: sanitizeText(toCleanDisplayText(rawClosing.type || fbClosing.type, defaultClosingType)).slice(0, 48),
      label: sanitizeText(toCleanDisplayText(rawClosing.label || fbClosing.label, defaultClosingLabel)).slice(0, 80),
      deadline_note: sanitizeText(toCleanDisplayText(rawClosing.deadline_note || fbClosing.deadline_note, trackType === 'care_referral' ? '이용 후 30일 이내 재방문·지인 소개 시 적용' : '신청 후 72시간 골든타임 한정 혜택')).slice(0, 120)
    };

    var rawTags = (src.standard_tags && typeof src.standard_tags === 'object') ? src.standard_tags : {};
    var standardTags = {
      interest: sanitizeText(toCleanDisplayText(rawTags.interest, DEFAULT_STANDARD_TAGS.interest)),
      attendance: sanitizeText(toCleanDisplayText(rawTags.attendance, DEFAULT_STANDARD_TAGS.attendance)),
      visit_intent: sanitizeText(toCleanDisplayText(rawTags.visit_intent, DEFAULT_STANDARD_TAGS.visit_intent)),
      manual_done: sanitizeText(toCleanDisplayText(rawTags.manual_done, DEFAULT_STANDARD_TAGS.manual_done)),
      revival: sanitizeText(toCleanDisplayText(rawTags.revival, DEFAULT_STANDARD_TAGS.revival)),
      hot_lead: sanitizeText(toCleanDisplayText(rawTags.hot_lead, DEFAULT_STANDARD_TAGS.hot_lead)),
      paid_exclude: sanitizeText(toCleanDisplayText(rawTags.paid_exclude, DEFAULT_STANDARD_TAGS.paid_exclude))
    };

    var rawVis = (src.visual_assets && typeof src.visual_assets === 'object')
      ? src.visual_assets
      : ((fb.visual_assets && typeof fb.visual_assets === 'object') ? fb.visual_assets : {});
    var visualAssets = {
      logo_mode: rawVis.logo_mode === 'image' || !!rawVis.logo_base64 ? 'image' : 'text_auto',
      logo_base64: rawVis.logo_base64 || null,
      primary_color: String(rawVis.primary_color || '#182232'),
      secondary_color: String(rawVis.secondary_color || '#F6F7F9'),
      photo_mode: rawVis.photo_mode === 'uploaded' ? 'uploaded' : 'ai_auto',
      landing_slots: Array.isArray(rawVis.landing_slots) ? rawVis.landing_slots.slice(0, 5) : [],
      carousel_recycle_pool: Array.isArray(rawVis.carousel_recycle_pool) ? rawVis.carousel_recycle_pool.slice(0, 6) : []
    };

    var rawMode = String(src.alimtalk_template_mode || fb.alimtalk_template_mode || 'unset_draft').trim();
    var alimtalkTemplateMode = ALLOWED_ALIMTALK_TEMPLATE_MODES.indexOf(rawMode) !== -1 ? rawMode : 'unset_draft';

    var rawYtDeep = (src.youtube_deep_insight && typeof src.youtube_deep_insight === 'object')
      ? src.youtube_deep_insight
      : ((fb.youtube_deep_insight && typeof fb.youtube_deep_insight === 'object') ? fb.youtube_deep_insight : null);
    var youtubeDeepInsight = null;
    if (rawYtDeep) {
      var ytIns = (rawYtDeep.insight && typeof rawYtDeep.insight === 'object') ? rawYtDeep.insight : rawYtDeep;
      youtubeDeepInsight = sanitizeObject({
        videoId: String(rawYtDeep.videoId || ytIns.videoId || '').trim().slice(0, 32),
        youtubeUrl: String(rawYtDeep.youtubeUrl || ytIns.youtubeUrl || '').trim().slice(0, 300),
        analysisMode: String(rawYtDeep.analysisMode || ytIns.analysisMode || 'metadata_deep_fallback').trim(),
        speaker_tone: sanitizeText(toCleanDisplayText(ytIns.speaker_tone, '')).slice(0, 240),
        core_aha_moment: sanitizeText(toCleanDisplayText(ytIns.core_aha_moment, '')).slice(0, 340),
        target_pain_points: (Array.isArray(ytIns.target_pain_points) ? ytIns.target_pain_points : [])
          .map(function (x) { return sanitizeText(toCleanDisplayText(x, '')).slice(0, 160); })
          .filter(Boolean)
          .slice(0, 3),
        hidden_offer_or_cta: sanitizeText(toCleanDisplayText(ytIns.hidden_offer_or_cta, '')).slice(0, 260),
        story_hook_angles: (Array.isArray(ytIns.story_hook_angles) ? ytIns.story_hook_angles : [])
          .map(function (x) { return sanitizeText(toCleanDisplayText(x, '')).slice(0, 160); })
          .filter(Boolean)
          .slice(0, 3),
        metadata: (rawYtDeep.metadata && typeof rawYtDeep.metadata === 'object') ? sanitizeObject(rawYtDeep.metadata) : null
      });
    }

    var desiredActionRaw = sanitizeText(toCleanDisplayText(src.desired_customer_action || fb.desired_customer_action, '')).slice(0, 120);
    var desiredActionLabelMap = {
      consult_inquiry: '1:1 상담·문의 남기기',
      event_attendance: '특정 날짜 설명회·행사 참석',
      direct_purchase: '상품·프로그램 바로 신청',
      store_visit: '매장 방문·예약',
      revisit_referral: '기존 고객 재방문·지인 소개'
    };
    var desiredActionLabel = sanitizeText(toCleanDisplayText(
      src.desired_customer_action_label || fb.desired_customer_action_label || desiredActionLabelMap[desiredActionRaw] || desiredActionRaw,
      ''
    )).slice(0, 140);
    var ahaMoment = sanitizeText(toCleanDisplayText(src.aha_moment || fb.aha_moment, '')).slice(0, 360);
    var scenarioDriverMode = String(src.scenario_driver_mode || fb.scenario_driver_mode || 'ai_autonomous').trim() || 'ai_autonomous';

    var rawChLink = (src.kakao_channel_link && typeof src.kakao_channel_link === 'object')
      ? src.kakao_channel_link
      : ((fb.kakao_channel_link && typeof fb.kakao_channel_link === 'object') ? fb.kakao_channel_link : null);
    var kakaoChannelLink = null;
    if (rawChLink && (rawChLink.channel_search_id || rawChLink.admin_email_invited)) {
      kakaoChannelLink = sanitizeObject({
        admin_email_invited: !!rawChLink.admin_email_invited,
        admin_invite_email: String(rawChLink.admin_invite_email || 'we_actionlearn@naver.com').trim().slice(0, 120),
        channel_search_id: sanitizeText(toCleanDisplayText(rawChLink.channel_search_id, '')).slice(0, 80),
        linked_at: String(rawChLink.linked_at || '').trim().slice(0, 60)
      });
    }

    var inferredStrategy = (src.inferred_scenario_strategy && typeof src.inferred_scenario_strategy === 'object')
      ? sanitizeObject(src.inferred_scenario_strategy)
      : ((fb.inferred_scenario_strategy && typeof fb.inferred_scenario_strategy === 'object')
          ? sanitizeObject(fb.inferred_scenario_strategy)
          : null);

    var normalizedCore = {
      schema_version: 'v10.2',
      campaign_recurrence_mode: recurrenceMode,
      track_type: trackType,
      event_datetime: eventDatetime,
      needs_phone_call: needsPhoneCall,
      desired_customer_action: desiredActionRaw,
      desired_customer_action_label: desiredActionLabel,
      aha_moment: ahaMoment,
      scenario_driver_mode: scenarioDriverMode,
      lead_magnet: leadMagnet,
      lead_magnet_mode: leadMagnetMode,
      no_extra_lead_magnet: noExtraLeadMagnet,
      core_offer: coreOffer,
      qualifying_question: qualifyingQuestion,
      objections_top2: objectionsTop2,
      trust_assets: trustAssets,
      closing_trigger: closingTrigger,
      standard_tags: standardTags,
      visual_assets: visualAssets,
      alimtalk_template_mode: alimtalkTemplateMode
    };
    if (kakaoChannelLink) {
      normalizedCore.kakao_channel_link = kakaoChannelLink;
    }
    if (inferredStrategy) {
      normalizedCore.inferred_scenario_strategy = inferredStrategy;
    }
    if (youtubeDeepInsight) {
      normalizedCore.youtube_deep_insight = youtubeDeepInsight;
    }
    return sanitizeObject(normalizedCore);
  };

  /* ── [V10.2 과제 1] 고정 트랙 폐지 ➔ AI 자율 시나리오 전략 추론기 (inferOptimalScenarioStrategyFromFuel) ── */
  CONSULT.inferOptimalScenarioStrategyFromFuel = function (fuelContext) {
    var src = (fuelContext && typeof fuelContext === 'object') ? fuelContext : {};
    var coreIn = (src.campaign_core_context && typeof src.campaign_core_context === 'object')
      ? src.campaign_core_context
      : ((src.coreDraft && typeof src.coreDraft === 'object') ? src.coreDraft : src);

    var rawAction = sanitizeText(toCleanDisplayText(
      src.desired_customer_action || coreIn.desired_customer_action,
      ''
    )).trim();
    var actionLabel = sanitizeText(toCleanDisplayText(
      src.desired_customer_action_label || coreIn.desired_customer_action_label || rawAction,
      ''
    )).trim();
    var actionBlob = (rawAction + ' ' + actionLabel).toLowerCase();
    var eventDatetime = sanitizeText(toCleanDisplayText(src.event_datetime || coreIn.event_datetime, '')).trim();
    var priceBand = sanitizeText(toCleanDisplayText(
      src.price_band || (src.core_offer && src.core_offer.price_band) || (coreIn.core_offer && coreIn.core_offer.price_band),
      ''
    )).trim();
    var ahaMoment = sanitizeText(toCleanDisplayText(src.aha_moment || coreIn.aha_moment, '')).trim();
    var rawObjs = Array.isArray(src.top_objections)
      ? src.top_objections
      : (Array.isArray(src.objections_top2)
          ? src.objections_top2
          : (Array.isArray(coreIn.objections_top2) ? coreIn.objections_top2 : []));
    var objections = rawObjs.map(function (o) { return sanitizeText(toCleanDisplayText(o, '')).trim(); }).filter(Boolean).slice(0, 2);

    var rawRecurrenceFuel = String(src.campaign_recurrence_mode || coreIn.campaign_recurrence_mode || '').trim();
    var isEventHybrid = rawRecurrenceFuel === 'evergreen'
      ? false
      : (rawRecurrenceFuel === 'one_time' || rawAction === 'event_attendance' || !!eventDatetime || /설명회|행사|라이브|웨비나|특강|세미나/.test(actionBlob));
    var isCareLoop = rawAction === 'revisit_referral' || /재방문|지인\s*소개|사후\s*관리|단골|리텐션/.test(actionBlob);
    var isDirectOffer = rawAction === 'direct_purchase' || /바로\s*신청|바로\s*구매|결제|상품/.test(actionBlob);
    var isStoreVisit = rawAction === 'store_visit' || /매장\s*방문|방문\s*예약|오프라인|내원/.test(actionBlob);

    var preTrack = isEventHybrid
      ? 'webinar_event'
      : (isCareLoop ? 'care_referral' : (isDirectOffer ? 'direct_offer' : 'consult_visit'));
    var priceTier = v94ResolveOfferPriceTier(
      src.price_tier || (src.core_offer && src.core_offer.price_tier) || (coreIn.core_offer && coreIn.core_offer.price_tier) || priceBand,
      preTrack
    );

    var strategyArchetype = 'high_trust_interval_journey';
    var strategyLabel = '간격 신뢰 누적 여정 (고관여 상담·방문 최적화)';
    var recommendedTrack = 'consult_visit';
    var journeyRhythm = '신청 직후 기준 제시 → Aha Moment 심화 → 반론 해소 캐러셀 → 맞춤 행동 제안';
    var recommendedSlotCount = 5;

    if (isEventHybrid) {
      strategyArchetype = 'date_interval_hybrid';
      strategyLabel = '날짜+간격 하이브리드 여정 (행사·설명회 참석률 & 72시간 전환 최적화)';
      recommendedTrack = 'webinar_event';
      journeyRhythm = '신청 직후 기대감 점화(간격) → D-1·당일 입장 리마인드(날짜) → 종료 직후 Aha Moment 복기 & 전환';
      recommendedSlotCount = 6;
    } else if (isCareLoop) {
      strategyArchetype = 'care_referral_loop';
      strategyLabel = '사후관리·재방문·지인 소개 3통 루프';
      recommendedTrack = 'care_referral';
      journeyRhythm = '이용 직후 만족도 체크 → 7일 뒤 관리·Aha 포인트 리마인드 → 14일 뒤 재방문·소개 쿠폰';
      recommendedSlotCount = 3;
    } else if (priceTier === 'low_ticket_1_10m' || priceTier === 'free_participation' || (isDirectOffer && priceTier !== 'premium_100m_plus')) {
      strategyArchetype = 'lightweight_fast_conversion';
      strategyLabel = '저저항 경쾌 전환 여정 (빠른 가치 체험 → 가벼운 행동 유도)';
      recommendedTrack = isDirectOffer ? 'direct_offer' : (priceTier === 'low_ticket_1_10m' ? 'direct_offer' : 'consult_visit');
      journeyRhythm = '신청 직후 즉시 가치 전달 → +1일 Aha Moment 활용 사례 → +2일 경쾌한 혜택·신청 안내';
      recommendedSlotCount = 4;
    } else if (isStoreVisit) {
      strategyArchetype = 'high_trust_interval_journey';
      strategyLabel = '오프라인 방문·예약 신뢰 누적 여정';
      recommendedTrack = 'consult_visit';
      journeyRhythm = '신청 직후 위치·준비 안내 → +1일 Aha Moment 현장 증거 → +2일 사례 캐러셀 → 예약 확정 유도';
      recommendedSlotCount = 5;
    }

    var ahaAnchor = ahaMoment
      ? ('결정적 한 방("' + v91TrimChars(ahaMoment, 60) + '")을 2~3회차 핵심 전환 훅으로 배치')
      : '파트너 고유의 검증 기준과 실제 변화 사례를 2~3회차 핵심 전환 훅으로 배치';
    var objCounter = objections.length
      ? ('주요 망설임("' + objections.join(' / ') + '")을 반론 해소 슬롯과 캐러셀 증거로 선제 제거')
      : '고객이 결제·예약 직전 느끼는 시간·비용 우려를 사례 중심으로 선제 해소';

    return sanitizeObject({
      scenario_driver_mode: 'ai_autonomous',
      campaign_recurrence_mode: rawRecurrenceFuel === 'evergreen' || rawRecurrenceFuel === 'one_time'
        ? rawRecurrenceFuel
        : (isEventHybrid ? 'one_time' : 'evergreen'),
      strategy_archetype: strategyArchetype,
      strategy_label: strategyLabel,
      recommended_track_type: recommendedTrack,
      desired_customer_action: rawAction || (isEventHybrid ? 'event_attendance' : (isCareLoop ? 'revisit_referral' : (isDirectOffer ? 'direct_purchase' : 'consult_inquiry'))),
      desired_customer_action_label: actionLabel || (isEventHybrid ? '특정 날짜 설명회·행사 참석' : (isCareLoop ? '기존 고객 재방문·지인 소개' : (isDirectOffer ? '상품·프로그램 바로 신청' : '1:1 상담·문의 남기기'))),
      price_tier: priceTier,
      price_band: priceBand,
      recommended_slot_count: recommendedSlotCount,
      journey_rhythm: journeyRhythm,
      aha_hook_anchor: ahaAnchor,
      primary_objection_counter: objCounter,
      aha_moment_used: ahaMoment,
      strategy_rationale_ko: strategyLabel + ' · ' + ahaAnchor + ' · ' + objCounter
    });
  };

  CONSULT.buildAhaMomentSuggestions = function (ctx) {
    var fuel = CONSULT.buildDynamicContextualInterviewFuelFallback(ctx || {});
    return (fuel.step4_core_strengths || []).map(function (item) {
      return sanitizeText(item && item.title ? item.title : '').trim();
    }).filter(Boolean);
  };

  CONSULT.buildCampaignCoreContext = function (ctx, master) {
    ctx = ctx || {};
    master = master || {};
    var inputCore = ctx.campaignCoreContext || ctx.campaign_core_context || (master.meta && master.meta.campaign_core_context) || {};
    var ba = ctx.brandAssets || master.brand_assets || {};
    var photos = Array.isArray(ba.photos)
      ? ba.photos
      : (Array.isArray(ba.partner_photos) ? ba.partner_photos : []);
    var photoMeta = Array.isArray(ba.photoMeta)
      ? ba.photoMeta
      : (Array.isArray(ba.partner_photo_meta) ? ba.partner_photo_meta : []);
    var photoTags = Array.isArray(ba.photoTags)
      ? ba.photoTags
      : (Array.isArray(ba.partner_photo_tags) ? ba.partner_photo_tags : []);
    var blocks = (master.tab2_landing_content && Array.isArray(master.tab2_landing_content.blocks_1000px))
      ? master.tab2_landing_content.blocks_1000px
      : [];

    var slotMapDefs = [
      { slot: 1, section: 'hero_thumbnail', blockIdx: 0, defaultTag: '메인/배경' },
      { slot: 2, section: 'solution_section3', blockIdx: 2, defaultTag: '매장/현장' },
      { slot: 3, section: 'trust_section4', blockIdx: 3, defaultTag: '본인 프로필' }
    ];
    var landingSlots = slotMapDefs.map(function (def, i) {
      var metaItem = photoMeta[i] || {};
      var bItem = blocks[def.blockIdx] || {};
      var imgUrl = photos[i] || bItem.visual_image || null;
      return {
        slot: def.slot,
        section: def.section,
        role_tag: sanitizeText(metaItem.roleTag || photoTags[i] || def.defaultTag),
        caption: sanitizeText(metaItem.caption || ''),
        has_image: !!imgUrl,
        source: imgUrl ? 'partner_upload' : 'ai_auto',
        data_url: imgUrl || null
      };
    });
    var carouselRecyclePool = landingSlots
      .filter(function (sl) { return sl.has_image && sl.data_url; })
      .map(function (sl, idx) {
        return {
          index: idx + 1,
          slot: sl.slot,
          section: sl.section,
          role_tag: sl.role_tag,
          source: sl.source,
          data_url: sl.data_url
        };
      });

    var seedText = [
      ctx.subIndustry,
      ctx.customScenarioInput,
      ctx.confirmedScanSummary,
      ctx.answers && ctx.answers[1],
      ctx.phaseAConcept && ctx.phaseAConcept.coreOffer
    ].filter(Boolean).join(' ');
    var detected = CONSULT.detectBusinessTrackProfile(seedText);
    var A = ctx.answers || {};
    var fallbackCore = {
      track_type: detected.track_type,
      event_datetime: (ctx.dateReservation && ctx.dateReservation.date)
        ? (ctx.dateReservation.date + ' ' + (ctx.dateReservation.time24 || '20:00'))
        : '',
      needs_phone_call: false,
      lead_magnet: toCleanDisplayText(A[3] || A[1] || (ctx.phaseAConcept && ctx.phaseAConcept.coreOffer), '무료 맞춤 안내 및 혜택'),
      core_offer: {
        name: toCleanDisplayText((ctx.phaseAConcept && ctx.phaseAConcept.coreOffer) || ctx.subIndustry || ctx.brandName, '맞춤 프리미엄 프로그램'),
        price_band: detected.track_type === 'care_referral' ? '재방문·단골 쿠폰' : '상담 후 견적',
        summary: toCleanDisplayText(ctx.conversionGoal || (ctx.phaseAConcept && ctx.phaseAConcept.conversionGoal), '')
      },
      qualifying_question: CONSULT.recommendQualifyingQuestion({
        track_type: inputCore.track_type || detected.track_type,
        industryTopic: ctx.subIndustry || '',
        lead_magnet: inputCore.lead_magnet || A[1] || ''
      }),
      objections_top2: ['비용 대비 효과 걱정', '바빠서 못 따라갈까 봐'],
      trust_assets: [],
      closing_trigger: {
        type: (inputCore.track_type || detected.track_type) === 'care_referral' ? 'referral_revisit_coupon' : 'earlybird_72h',
        label: (inputCore.track_type || detected.track_type) === 'care_referral' ? '지인 소개·재방문 특별 쿠폰' : '72시간 얼리버드 특가',
        deadline_note: (inputCore.track_type || detected.track_type) === 'care_referral' ? '이용 후 30일 이내 재방문·소개 시 적용' : '신청 후 72시간 골든타임 한정 혜택'
      },
      visual_assets: {
        logo_mode: (ba.logoBase64 || ba.logo_base64) ? 'image' : 'text_auto',
        logo_base64: ba.logoBase64 || ba.logo_base64 || null,
        primary_color: ba.primaryColor || ba.primary_color || '#182232',
        secondary_color: ba.secondaryColor || ba.secondary_color || '#F6F7F9',
        photo_mode: carouselRecyclePool.length > 0 ? 'uploaded' : 'ai_auto',
        landing_slots: landingSlots,
        carousel_recycle_pool: carouselRecyclePool
      },
      alimtalk_template_mode: 'unset_draft'
    };

    var mergedInput = Object.assign({}, inputCore);
    if (!mergedInput.visual_assets || !Array.isArray(mergedInput.visual_assets.landing_slots) || !mergedInput.visual_assets.landing_slots.length) {
      mergedInput.visual_assets = fallbackCore.visual_assets;
    } else {
      mergedInput.visual_assets = Object.assign({}, fallbackCore.visual_assets, mergedInput.visual_assets);
    }

    if (mergedInput.desired_customer_action || mergedInput.aha_moment || mergedInput.scenario_driver_mode === 'ai_autonomous') {
      var inferred = CONSULT.inferOptimalScenarioStrategyFromFuel(mergedInput);
      if (!mergedInput.track_type || mergedInput.scenario_driver_mode === 'ai_autonomous') {
        mergedInput.track_type = inferred.recommended_track_type;
      }
      mergedInput.scenario_driver_mode = 'ai_autonomous';
      mergedInput.inferred_scenario_strategy = inferred;
    }

    return CONSULT.normalizeCampaignCoreContext(mergedInput, fallbackCore);
  };

  /* =========================================================================
   * V9.1 공사 2단계:
   *  1) 고마워톡 어드민 5탭 1:1 마스터 스키마(admin_5tabs) & 레거시 양방향 동기화 어댑터
   *  2) 고마워톡 매뉴얼 하드 규격 자동 검증·교정기(validateAndRepairSeriesCompliance)
   *  3) 4대 트랙 고전환 메시지 아키텍처 결정론적 빌더(buildDeterministicHighConvertingSeriesFallback)
   *  4) 앞단(탭 1~3) + 뒷단(탭 4~5) 2-엔진 병렬 AI 생성 파이프라인(generateHighConvertingCampaignParallel)
   * ========================================================================= */
  var V91_PRICING = {
    PRO: { alimtalk: 6.5, ad: 18.5, brand_m_type: 25.0 },
    STARTER: { alimtalk: 8.5, ad: 21.5, brand_m_type: 25.0 }
  };
  var V91_ADMIN_Q_TYPES = ['단문형', '장문형', '객관식 선택', '이메일', '전화번호'];
  var V91_TEMPLATE_TYPES = ['public_alimtalk', 'custom_alimtalk', 'free_friendtalk', 'brand_carousel', 'brand_m_type'];
  var V91_AD_TEMPLATE_TYPES = ['free_friendtalk', 'brand_carousel', 'brand_m_type'];
  var V91_WEEKDAYS_KO = ['월', '화', '수', '목', '금', '토', '일'];
  var V91_DEFAULT_FALLBACK_URL = 'https://gomawartalk.com';

  function v91DeepClone(obj) {
    try { return JSON.parse(JSON.stringify(obj)); } catch (e) { return obj; }
  }

  function v91TrimChars(str, maxLen) {
    var clean = sanitizeText(str == null ? '' : String(str)).trim();
    var arr = Array.from(clean);
    if (arr.length <= maxLen) return clean;
    return arr.slice(0, maxLen).join('').trim();
  }

  function v91ClampLineBreaks(str, maxBreaks) {
    var s = sanitizeText(str == null ? '' : String(str)).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    var lines = s.split('\n');
    if (lines.length <= maxBreaks + 1) return s;
    var head = lines.slice(0, maxBreaks);
    var tail = lines.slice(maxBreaks).map(function (ln) { return ln.trim(); }).filter(Boolean).join(' ');
    return head.concat(tail ? [tail] : []).join('\n');
  }

  function v91EnsureFormGuideUrlSpacing(rawText) {
    var s = sanitizeText(rawText == null ? '' : String(rawText));
    if (!s) return '';
    // URL(http:// 또는 https://) 앞뒤 공백 1칸 강제 보장 (한글·기호가 바로 붙은 경우도 분리)
    var urlRe = /https?:\/\/[^\s"'<>()가-힣ㄱ-ㅎㅏ-ㅣ]+/g;
    var out = '';
    var lastIdx = 0;
    var match;
    while ((match = urlRe.exec(s)) !== null) {
      var url = match[0];
      var start = match.index;
      var end = start + url.length;
      var before = s.slice(lastIdx, start);
      if (before.length > 0 && !/\s$/.test(before)) {
        before = before + ' ';
      } else if (out.length > 0 && before.length === 0 && !/\s$/.test(out)) {
        before = ' ';
      }
      out += before + url;
      var nextChar = s.charAt(end);
      if (nextChar && !/\s/.test(nextChar)) {
        out += ' ';
      }
      lastIdx = end;
    }
    out += s.slice(lastIdx);
    return out.replace(/[ \t]{2,}/g, ' ').trim();
  }

  function v91NormalizeUrl(rawUrl, maxLen) {
    var lim = maxLen || 140;
    var u = String(rawUrl || '').trim();
    if (!u) return V91_DEFAULT_FALLBACK_URL;
    if (!/^https?:\/\//i.test(u)) {
      if (/^www\./i.test(u) || /^[a-z0-9-]+\.[a-z]{2,}/i.test(u)) {
        u = 'https://' + u;
      } else {
        u = V91_DEFAULT_FALLBACK_URL;
      }
    }
    if (u.length > lim) {
      u = u.slice(0, lim);
    }
    return u;
  }

  function v91MapLegacyQTypeToAdmin(rawType) {
    var t = String(rawType || '').trim();
    if (V91_ADMIN_Q_TYPES.indexOf(t) !== -1) return t;
    var u = t.toUpperCase();
    if (u === 'MULTIPLE_CHOICE' || u === 'RADIO' || u === 'CHECKBOX' || u === 'SELECT') return '객관식 선택';
    if (u === 'PHONE' || u === 'TEL') return '전화번호';
    if (u === 'EMAIL') return '이메일';
    if (u === 'LONG_TEXT' || u === 'TEXTAREA') return '장문형';
    return '단문형';
  }

  function v91MapAdminQTypeToLegacy(adminType) {
    var t = v91MapLegacyQTypeToAdmin(adminType);
    if (t === '객관식 선택') return 'MULTIPLE_CHOICE';
    if (t === '전화번호') return 'PHONE';
    if (t === '이메일') return 'EMAIL';
    if (t === '장문형') return 'LONG_TEXT';
    return 'SHORT_TEXT';
  }

  function v91MapLegacyTemplateToAdmin(rawTpl) {
    var t = String(rawTpl || '').trim();
    if (V91_TEMPLATE_TYPES.indexOf(t) !== -1) return t;
    var u = t.toUpperCase();
    if (u === 'CAROUSEL' || u === 'BRAND_CAROUSEL') return 'brand_carousel';
    if (u === 'BRAND_M_TYPE' || u === 'M_TYPE') return 'brand_m_type';
    if (u === 'FREE_FRIENDTALK' || u === 'FRIENDTALK') return 'free_friendtalk';
    if (u === 'CUSTOM_ALIMTALK') return 'custom_alimtalk';
    return 'public_alimtalk';
  }

  function v91MapAdminTemplateToLegacy(adminTpl) {
    var t = v91MapLegacyTemplateToAdmin(adminTpl);
    if (t === 'brand_carousel') return 'CAROUSEL';
    if (t === 'brand_m_type') return 'BRAND_M_TYPE';
    if (t === 'free_friendtalk') return 'FREE_FRIENDTALK';
    return 'ALIMTALK';
  }

  function v91NormalizeActionItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    // 레거시 포맷({ action_type: 'TAG'|'SHEET', operation, target, field_name, data_type, value }) 자동 흡수
    var target = String(raw.target || '').toLowerCase();
    if (raw.action_type) {
      target = String(raw.action_type).toUpperCase() === 'SHEET' ? 'sheet' : 'tag';
    }
    if (target !== 'tag' && target !== 'sheet') {
      target = raw.sheet_field || raw.field_name ? 'sheet' : 'tag';
    }
    var rawMode = String(raw.mode || raw.operation || 'attach').toLowerCase();
    var mode = 'attach';
    if (rawMode === 'remove' || rawMode === 'detach' || rawMode === 'delete') mode = 'remove';
    else if (rawMode === 'add' || rawMode === 'increment' || rawMode === 'plus') mode = 'add';
    else mode = 'attach';

    if (target === 'tag') {
      var tagName = sanitizeText(raw.tag_name || (raw.action_type ? raw.target : '') || raw.value || '').trim();
      if (!tagName) return null;
      return {
        target: 'tag',
        mode: mode === 'remove' ? 'remove' : 'attach',
        tag_name: v91TrimChars(tagName, 24)
      };
    }

    var sheetField = sanitizeText(raw.sheet_field || raw.field_name || 'my.고민유형').trim();
    if (!sheetField) sheetField = 'my.고민유형';
    var rawVt = String(raw.value_type || raw.data_type || 'string').toLowerCase();
    var valueType = 'string';
    if (rawVt === 'int' || rawVt === 'integer' || rawVt === 'number') valueType = 'int';
    else if (rawVt === 'datetime' || rawVt === 'date') valueType = 'datetime';
    else valueType = 'string';

    // 규격: 'add'는 'int' 전용!
    if (mode === 'add' && valueType !== 'int') {
      mode = 'attach';
    }
    var val = raw.value !== undefined && raw.value !== null ? raw.value : (valueType === 'int' ? 1 : '');
    if (valueType === 'int') {
      var num = Number(val);
      val = isFinite(num) ? Math.round(num) : 1;
    } else {
      val = sanitizeText(val).trim();
    }
    return {
      target: 'sheet',
      mode: mode,
      sheet_field: sheetField,
      value_type: valueType,
      value: val
    };
  }

  function v91NormalizeActionsList(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length && out.length < 5; i++) {
      var norm = v91NormalizeActionItem(list[i]);
      if (norm) out.push(norm);
    }
    return out;
  }

  function v91ConvertActionsToLegacyAfterSave(actions) {
    return v91NormalizeActionsList(actions).map(function (a) {
      if (a.target === 'tag') {
        return {
          action_type: 'TAG',
          operation: a.mode === 'remove' ? 'REMOVE' : 'ATTACH',
          target: a.tag_name
        };
      }
      return {
        action_type: 'SHEET',
        data_type: a.value_type === 'int' ? 'INTEGER' : (a.value_type === 'datetime' ? 'DATETIME' : 'STRING'),
        operation: a.mode === 'add' ? 'ADD' : (a.mode === 'remove' ? 'REMOVE' : 'SET'),
        field_name: a.sheet_field,
        value: a.value
      };
    });
  }

  function v91NormalizeConditionRule(r) {
    if (!r || typeof r !== 'object') return null;
    var src = String(r.source || 'tag').toLowerCase();
    if (src !== 'tag' && src !== 'sheet' && src !== 'group') src = 'tag';
    var key = sanitizeText(r.key || '').trim();
    if (!key) return null;
    var validOps = ['includes', 'not_includes', '=', '!=', '>=', '<='];
    var op = validOps.indexOf(String(r.op || 'includes')) !== -1 ? String(r.op) : 'includes';
    var out = { source: src, key: key, op: op };
    if (r.value !== undefined && r.value !== null && r.value !== '') {
      out.value = (typeof r.value === 'number') ? r.value : sanitizeText(r.value);
    }
    if (src === 'group' && Array.isArray(r.rules)) {
      out.rules = r.rules.map(v91NormalizeConditionRule).filter(Boolean);
    }
    return out;
  }

  function v91FormatConditionSummaryKo(cond) {
    if (!cond || cond.type === 'all') return '모두 (전체 신청자)';
    var ruleDescs = (Array.isArray(cond.rules) ? cond.rules : []).map(function (r) {
      if (r.source === 'group') {
        var inner = Array.isArray(r.rules) && r.rules.length
          ? r.rules.map(function (ir) { return ir.key; }).join(' ' + (r.key || 'OR') + ' ')
          : String(r.value || r.key || '');
        return '(' + inner + ') ' + (r.op === 'not_includes' ? '미포함' : '포함');
      }
      if (r.source === 'tag') {
        return '[' + r.key + '] ' + (r.op === 'not_includes' ? '미포함' : '포함');
      }
      return r.key + ' ' + r.op + ' ' + (r.value !== undefined ? r.value : '');
    });
    if (cond.type === 'remaining_all') {
      return ruleDescs.length ? ('나머지 모두 (' + ruleDescs.join(' ' + (cond.operator || 'AND') + ' ') + ')') : '나머지 모두';
    }
    return ruleDescs.join(' ' + (cond.operator || 'AND') + ' ') || '조건 충족 고객';
  }

  function v91NormalizeCondition(rawCond) {
    if (!rawCond || typeof rawCond !== 'object') {
      return { type: 'all', operator: 'AND', rules: [], summary_ko: '모두 (전체 신청자)' };
    }
    var type = String(rawCond.type || 'all').trim();
    if (type !== 'all' && type !== 'remaining_all' && type !== 'filter') type = 'all';
    var operator = String(rawCond.operator || 'AND').toUpperCase() === 'OR' ? 'OR' : 'AND';
    var rules = Array.isArray(rawCond.rules) ? rawCond.rules.map(v91NormalizeConditionRule).filter(Boolean) : [];
    var out = { type: type, operator: operator, rules: rules };
    out.summary_ko = sanitizeText(rawCond.summary_ko || v91FormatConditionSummaryKo(out));
    return out;
  }

  function v91ParseDatetimeParts(dtStr) {
    var m = String(dtStr || '').trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2}))?/);
    if (!m) return { y: 2027, mo: 1, d: 20, h: 20, mi: 0 };
    return {
      y: parseInt(m[1], 10) || 2027,
      mo: Math.max(1, Math.min(12, parseInt(m[2], 10) || 1)),
      d: Math.max(1, Math.min(31, parseInt(m[3], 10) || 1)),
      h: m[4] !== undefined ? Math.max(0, Math.min(23, parseInt(m[4], 10) || 0)) : 20,
      mi: m[5] !== undefined ? Math.max(0, Math.min(59, parseInt(m[5], 10) || 0)) : 0
    };
  }

  function v91FormatUtcParts(dt) {
    var p2 = function (n) { return String(n).padStart(2, '0'); };
    return dt.getUTCFullYear() + '-' + p2(dt.getUTCMonth() + 1) + '-' + p2(dt.getUTCDate()) + ' ' + p2(dt.getUTCHours()) + ':' + p2(dt.getUTCMinutes());
  }

  function v91ShiftDatetime(baseDtStr, deltaDays, opts) {
    opts = opts || {};
    var p = v91ParseDatetimeParts(baseDtStr);
    var ms = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, 0);
    if (deltaDays) ms += Number(deltaDays) * 86400000;
    if (opts.deltaMinutes) ms += Number(opts.deltaMinutes) * 60000;
    var next = new Date(ms);
    if (opts.overrideTime) {
      var tm = String(opts.overrideTime).match(/^(\d{1,2}):(\d{2})$/);
      if (tm) {
        next.setUTCHours(Math.max(0, Math.min(23, parseInt(tm[1], 10) || 0)), Math.max(0, Math.min(59, parseInt(tm[2], 10) || 0)), 0, 0);
      }
    }
    return v91FormatUtcParts(next);
  }

  function v91ParseTimeMinutes(timeStr) {
    var m = String(timeStr || '').trim().match(/(\d{1,2}):(\d{2})/);
    if (!m) return null;
    var hh = parseInt(m[1], 10);
    var mi = parseInt(m[2], 10);
    if (!isFinite(hh) || !isFinite(mi) || hh < 0 || hh > 23 || mi < 0 || mi > 59) return null;
    return hh * 60 + mi;
  }

  function v91ClampAdTime(timeStr) {
    var mins = v91ParseTimeMinutes(timeStr);
    if (mins === null) return { time: '10:00', repaired: false };
    if (mins < 480) return { time: '09:00', repaired: true, reason: 'before_0800' };
    if (mins > 1230) return { time: '19:30', repaired: true, reason: 'after_2030' };
    var p2 = function (n) { return String(n).padStart(2, '0'); };
    return { time: p2(Math.floor(mins / 60)) + ':' + p2(mins % 60), repaired: false };
  }

  function v91ExtractSheetVarKeys(text) {
    var keys = [];
    var s = String(text || '');
    var re = /#\{@([^}]+)\}/g;
    var m;
    while ((m = re.exec(s)) !== null) {
      var k = String(m[1] || '').trim();
      if (k && keys.indexOf(k) === -1) keys.push(k);
    }
    return keys;
  }

  function v91SanitizeAlimtalkText(str, fallbackTopic) {
    var s = stripAlimtalkPromoCopy(str, fallbackTopic);
    if (!s) return '';
    // 알림톡 정보성 준수 추가 정화 (할인·특가·쿠폰·프로모션·이벤트 등 광고 표현 제거)
    s = s
      .replace(/(?:초특가|파격\s*할인|타임세일|한정\s*특가|얼리버드\s*특가|특별\s*할인|할인\s*혜택|프로모션)/gi, '맞춤 안내')
      .replace(/(?:할인\s*쿠폰|재방문\s*쿠폰|지인\s*소개\s*쿠폰|카톡\s*쿠폰|쿠폰|할인권)/gi, '전용 안내')
      .replace(/\d+\s*(?:%|원|천원|만원)\s*할인/gi, '맞춤 구성 안내')
      .replace(/\uBCF4\uB77C\uC0C9\s*/g, '')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
    return sanitizeText(s);
  }

  function v91NormalizeButton(rawBtn, templateType) {
    if (!rawBtn || typeof rawBtn !== 'object') return null;
    var lbl = sanitizeText(rawBtn.label || rawBtn.name || '자세히 보기').trim() || '자세히 보기';
    var rawLt = String(rawBtn.link_type || 'web_link').trim();
    var linkType = 'web_link';
    if (rawLt === 'youtube_app' || rawBtn.youtube_app === true) linkType = 'youtube_app';
    else if (rawLt === 'kakao_coupon' || rawBtn.kakao_coupon === true) linkType = 'kakao_coupon';
    else linkType = 'web_link';

    return {
      label: v91TrimChars(lbl, templateType === 'brand_carousel' ? 8 : 14),
      link_type: linkType,
      url: v91NormalizeUrl(rawBtn.url || rawBtn.button_url || V91_DEFAULT_FALLBACK_URL, 140),
      button_actions: v91NormalizeActionsList(rawBtn.button_actions || rawBtn.actions || [])
    };
  }

  function v91BuildFriendtalkPromptKoV8(hookCopy, primaryColor) {
    var colorTxt = (primaryColor && /^#[0-9a-f]{3,8}$/i.test(String(primaryColor).trim()))
      ? (String(primaryColor).trim() + ' 또는 오프화이트 #F4F6FA')
      : '브랜드 메인컬러 또는 오프화이트 #F4F6FA';
    var cleanHook = sanitizeText(hookCopy || '').replace(/[\r\n]+/g, ' ').trim();
    var hookLabel = cleanHook ? v91TrimChars(cleanHook, 14) : '핵심 혜택 지금 확인';
    return '모바일 카카오톡 말풍선(500x250px) 초가독성 2:1 가로 광고 배너(800x400). 가로 연결 리본·웨이브·상단 알약 배지·하단 보조 띠 없음. 깔끔한 고대비 단색 배경(' + colorTxt + ') 위 좌측 58%에 세로 높이 60%를 채우는 초대형 굵은 한글 고딕 2줄 카피("' + hookLabel + '", 핵심어 1개 고대비 포인트 컬러 강조) 딱 1덩어리만 배치하고, 우측 42%에 잔글씨 없는 큼직한 단일 핵심 상징 오브제 1개를 세로 75% 크기로 꽉 차게 배치. 가짜 AI 인물 얼굴·깨알 UI 글씨·워터마크 없음.';
  }

  function v91BuildCarouselPanoramaPromptKoV8(cardCount, topicHint) {
    var n = Math.max(2, Math.min(6, Number(cardCount) || 3));
    var hint = sanitizeText(topicHint || '').replace(/[\r\n]+/g, ' ').trim();
    return '16:9 가로 와이드 ' + n + '연속 연결 파노라마 카드뉴스 배너 1장(조종석 4:3 ' + n + '분할 세이프존: 상단 30%·하단 30% 깨끗한 단색 배경 여백, 정중앙 40% 가로 띠 안에만 배치). 세로 분할선 없이 [좌측 딥 브랜드컬러 → 중앙 오프화이트(#F4F6FA) → 우측 딥 브랜드컬러+골드] 배경 명암 반전과 좌→우 경계를 끊김 없이 관통하는 유선형 컬러 리본 1개로 연결. 작은 알약 배지·하단 보조 띠·깨알 UI 텍스트 없이 각 구간마다 초대형 볼드 한글 2줄 카피(8~12자) 1덩어리와 글씨 없는 대형 단일 상징 오브제 1개만 선명하게 배치. 가짜 AI 인물 얼굴·워터마크 없음.' + (hint ? (' 주제 흐름: ' + hint + '.') : '');
  }

  function v91NormalizeCarouselCard(rawCard, idx, brandName, fallbackPool) {
    var c = (rawCard && typeof rawCard === 'object') ? rawCard : {};
    var poolItem = (Array.isArray(fallbackPool) && fallbackPool.length) ? fallbackPool[idx % fallbackPool.length] : null;
    var imgUrl = c.image_url || c.image || c.image_base64 || (poolItem && poolItem.data_url) || null;
    var headerRaw = sanitizeText(c.header || c.header_20chars || c.title || ((brandName || '맞춤') + ' 핵심 안내 ' + (idx + 1))).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
    var bodyRaw = sanitizeText(c.body || c.body_180chars || c.desc || '핵심 구성과 실제 사례를 한눈에 확인해 보세요.');
    var promptKo = '';

    var rawBtns = Array.isArray(c.buttons) ? c.buttons : [];
    if (!rawBtns.length && (c.button_8chars || c.button_name)) {
      rawBtns = [{ label: c.button_8chars || c.button_name, link_type: 'web_link', url: c.button_url || V91_DEFAULT_FALLBACK_URL, button_actions: c.button_actions || [] }];
    }
    var buttons = rawBtns.map(function (b) { return v91NormalizeButton(b, 'brand_carousel'); }).filter(Boolean);
    if (!buttons.length) {
      buttons = [{ label: '자세히보기', link_type: 'web_link', url: V91_DEFAULT_FALLBACK_URL, button_actions: [] }];
    }
    return {
      card_index: idx + 1,
      image_url: imgUrl,
      prompt_ko: promptKo,
      header: headerRaw,
      body: bodyRaw,
      buttons: buttons
    };
  }

  function v91NormalizeBranch(rawBr, priorityIdx, coreCtx, brandName) {
    var b = (rawBr && typeof rawBr === 'object') ? rawBr : {};
    var tplType = v91MapLegacyTemplateToAdmin(b.template_type || (Array.isArray(b.carousel_cards) && b.carousel_cards.length ? 'brand_carousel' : 'public_alimtalk'));
    var rawMode = String(b.alimtalk_template_mode || (coreCtx && coreCtx.alimtalk_template_mode) || 'unset_draft').trim();
    var alimMode = ALLOWED_ALIMTALK_TEMPLATE_MODES.indexOf(rawMode) !== -1 ? rawMode : 'unset_draft';

    var rawMsg = (b.message && typeof b.message === 'object') ? b.message : {};
    var title = v94NormalizeSheetVarTokensInText(sanitizeText(rawMsg.title || b.title || (b.variables && b.variables['콘텐츠 제목']) || (brandName + ' 안내')).trim());
    var body = v94NormalizeSheetVarTokensInText(sanitizeText(rawMsg.body || b.body_text_400chars || b.template_body || (b.variables && b.variables['콘텐츠 소개']) || '').trim());
    var imgUrl = rawMsg.image_url !== undefined ? rawMsg.image_url : (b.image_base64 || b.image_url || null);
    var primaryColor = (coreCtx && coreCtx.brand_primary_color) || '';
    var rawCards = Array.isArray(b.carousel_cards) ? b.carousel_cards : (Array.isArray(b.cards_800x600) ? b.cards_800x600 : []);
    var rawPanoPrompt = sanitizeText(rawMsg.panorama_prompt_ko || b.panorama_prompt_ko || '').trim();
    var promptKo = sanitizeText(rawMsg.prompt_ko || '').trim();
    var panoramaPromptKo = rawPanoPrompt;
    if (tplType === 'brand_carousel') {
      panoramaPromptKo = rawPanoPrompt || promptKo || v91BuildCarouselPanoramaPromptKoV8(rawCards.length || 3, brandName + ' ' + title);
      promptKo = panoramaPromptKo;
    } else if ((tplType === 'free_friendtalk' || tplType === 'brand_m_type') && !promptKo && (imgUrl || (b.image_copy && b.image_copy.headline))) {
      promptKo = v91BuildFriendtalkPromptKoV8((b.image_copy && b.image_copy.headline) || title || brandName, primaryColor);
    }
    var fallbacks = {};
    var srcFb = (rawMsg.sheet_fallbacks && typeof rawMsg.sheet_fallbacks === 'object')
      ? rawMsg.sheet_fallbacks
      : ((b.sheet_fallback_strings && typeof b.sheet_fallback_strings === 'object') ? b.sheet_fallback_strings : {});
    Object.keys(srcFb).forEach(function (k) {
      var cleanK = v94NormalizeSheetField(k);
      fallbacks[cleanK] = sanitizeText(srcFb[k]);
    });
    if (coreCtx && coreCtx.qualifying_question && coreCtx.qualifying_question.sheet_field) {
      var sf = coreCtx.qualifying_question.sheet_field;
      if (body.indexOf('#{@' + sf + '}') !== -1 && !fallbacks[sf]) {
        fallbacks[sf] = trimFallbackText20(coreCtx.qualifying_question.fallback_text, '맞춤 안내');
      }
    }

    var rawBtns = Array.isArray(rawMsg.buttons) ? rawMsg.buttons : (Array.isArray(b.buttons) ? b.buttons : []);
    var buttons = rawBtns.map(function (bt) { return v91NormalizeButton(bt, tplType); }).filter(Boolean);

    var rawPaste = (b.alimtalk_paste_spec && typeof b.alimtalk_paste_spec === 'object') ? b.alimtalk_paste_spec : {};
    var alimPasteSpec = {
      raw_template_text: sanitizeText(rawPaste.raw_template_text !== undefined ? rawPaste.raw_template_text : body),
      locked_constants: Array.isArray(rawPaste.locked_constants) ? rawPaste.locked_constants.map(sanitizeText).filter(Boolean) : [],
      variable_map: (rawPaste.variable_map && typeof rawPaste.variable_map === 'object') ? sanitizeObject(rawPaste.variable_map) : Object.assign({}, b.variables || {}),
      favorite_name: sanitizeText(rawPaste.favorite_name || ''),
      header_type: sanitizeText(rawPaste.header_type || ''),
      header_subtitle: sanitizeText(rawPaste.header_subtitle || ''),
      header_title: sanitizeText(rawPaste.header_title || ''),
      header_image_url: String(rawPaste.header_image_url || '').trim(),
      extra_info: sanitizeText(rawPaste.extra_info || ''),
      channel_add_enabled: rawPaste.channel_add_enabled !== false,
      pro_logo_memo: sanitizeText(rawPaste.pro_logo_memo || ''),
      pro_custom_draft: (rawPaste.pro_custom_draft && typeof rawPaste.pro_custom_draft === 'object') ? sanitizeObject(rawPaste.pro_custom_draft) : null
    };

    var pool = (coreCtx && coreCtx.visual_assets && Array.isArray(coreCtx.visual_assets.carousel_recycle_pool))
      ? coreCtx.visual_assets.carousel_recycle_pool
      : [];
    var carouselCards = tplType === 'brand_carousel'
      ? rawCards.map(function (card, ci) { return v91NormalizeCarouselCard(card, ci, brandName, pool); })
      : [];

    var cond = v91NormalizeCondition(b.condition || (b.condition_desc && !/^모두/.test(String(b.condition_desc))
      ? { type: 'filter', operator: 'AND', rules: [], summary_ko: b.condition_desc }
      : { type: 'all', operator: 'AND', rules: [] }));

    var rationale = sanitizeText(b.why_this_timing || b.ai_rationale || '').trim();
    return {
      priority: Math.max(1, Math.min(5, Number(b.priority) || (priorityIdx + 1))),
      condition: cond,
      template_type: tplType,
      alimtalk_template_mode: alimMode,
      alimtalk_paste_spec: alimPasteSpec,
      message: {
        title: title,
        body: body,
        image_url: imgUrl,
        prompt_ko: promptKo,
        panorama_prompt_ko: panoramaPromptKo,
        sheet_fallbacks: fallbacks,
        buttons: buttons,
        unsubscribe_footer_btn: !!(rawMsg.unsubscribe_footer_btn || b.unsubscribe_footer_btn)
      },
      carousel_cards: carouselCards,
      intent_badge: sanitizeText(b.intent_badge || (tplType === 'brand_carousel' ? '🔥 맞춤 제안 캐러셀' : '💬 단계별 설득 안내')).trim(),
      why_this_timing: rationale,
      ai_rationale: rationale
    };
  }

  function v91ParseTimingDaysAndTime(timingStr) {
    var raw = String(timingStr || '').trim();
    if (!raw || PARTNER_EDIT.isImmediateSeriesMessage({ timing: raw })) {
      return { immediate: true, days: 0, time: '' };
    }
    var mDayTime = raw.match(/^AFTER_(\d+)_DAYS?_(\d{2})(\d{2})$/i);
    if (mDayTime) {
      return { immediate: false, days: Math.max(1, Math.min(30, parseInt(mDayTime[1], 10) || 1)), time: mDayTime[2] + ':' + mDayTime[3] };
    }
    var mDay = raw.match(/^AFTER_(\d+)_DAYS?$/i);
    if (mDay) {
      return { immediate: false, days: Math.max(1, Math.min(30, parseInt(mDay[1], 10) || 1)), time: '10:00' };
    }
    var mWeek = raw.match(/^AFTER_(\d+)_WEEKS?(?:_(\d{2})(\d{2}))?$/i);
    if (mWeek) {
      return { immediate: false, days: Math.max(1, Math.min(30, (parseInt(mWeek[1], 10) || 1) * 7)), time: mWeek[2] ? (mWeek[2] + ':' + mWeek[3]) : '10:00' };
    }
    var mMon = raw.match(/^AFTER_(\d+)_MONTHS?(?:_(\d{2})(\d{2}))?$/i);
    if (mMon) {
      return { immediate: false, days: 30, time: mMon[2] ? (mMon[2] + ':' + mMon[3]) : '10:00' };
    }
    return { immediate: false, days: 1, time: '10:00' };
  }

  function v91FormatLegacyTimingCode(slot) {
    if (!slot || slot.delay_type === 'immediate' || slot.timing_base === 'after_apply') return 'IMMEDIATE';
    var d = Math.max(1, Math.min(30, Number(slot.days_after) || 1));
    var tClean = String(slot.send_time || '10:00').replace(':', '').slice(0, 4);
    if (tClean.length !== 4) tClean = '1000';
    return 'AFTER_' + d + (d === 1 ? '_DAY_' : '_DAYS_') + tClean;
  }

  /* ── [과제 1] 어드민 5탭 1:1 마스터 빌더 (buildAdmin5TabsMaster) ── */
  CONSULT.buildAdmin5TabsMaster = function (coreCtxInput, partialTabs, legacyMaster) {
    var master = (legacyMaster && typeof legacyMaster === 'object') ? legacyMaster : {};
    var coreCtx = CONSULT.normalizeCampaignCoreContext(
      coreCtxInput || master.campaign_core_context || (master.meta && master.meta.campaign_core_context) || {}
    );
    var p = (partialTabs && typeof partialTabs === 'object') ? partialTabs : {};
    var brandName = sanitizeText(
      (master.meta && master.meta.brand_name) ||
      (master.partner_info && master.partner_info.channel_name) ||
      (master.tab1_basic_settings && master.tab1_basic_settings.channel_name) ||
      (coreCtx.core_offer && coreCtx.core_offer.name) ||
      '맞춤 브랜드'
    ).trim() || '맞춤 브랜드';

    var vis = coreCtx.visual_assets || {};
    var slotsVis = Array.isArray(vis.landing_slots) ? vis.landing_slots : [];
    var slot1Img = (slotsVis[0] && slotsVis[0].data_url) || null;
    var slot2Img = (slotsVis[1] && slotsVis[1].data_url) || null;
    var slot3Img = (slotsVis[2] && slotsVis[2].data_url) || null;

    // 1) admin_tab1_basic
    var legT1 = master.tab1_basic_settings || {};
    var legThumb = legT1.thumbnail_500x280 || {};
    var inT1 = (p.admin_tab1_basic && typeof p.admin_tab1_basic === 'object') ? p.admin_tab1_basic : {};
    var inThumb = (inT1.thumbnail && typeof inT1.thumbnail === 'object') ? inT1.thumbnail : {};
    var rawTitle = inT1.title || legT1.title_30chars || (coreCtx.lead_magnet ? (brandName + ' ' + coreCtx.lead_magnet) : (brandName + ' 무료 신청'));
    var logoExplicitlyCleared = !!(
      (master.brand_assets && master.brand_assets.logo_base64 === null) ||
      (master.brand && master.brand.logo === null)
    );
    var resolvedBrandLogoUrl = logoExplicitlyCleared ? '' : String(
      inT1.brand_logo_url ||
      (master.brand && (master.brand.logo_url || master.brand.logo)) ||
      (master.brand_assets && master.brand_assets.logo_base64) ||
      coreCtx.brand_logo_url || ''
    ).trim();
    var adminTab1 = {
      title: v91TrimChars(rawTitle, 30),
      description: sanitizeText(inT1.description || legT1.description || (coreCtx.lead_magnet ? (coreCtx.lead_magnet + ' · 카카오 1초 무료 신청') : (brandName + ' 맞춤 무료 안내를 카카오톡으로 받아보세요.'))),
      brand_logo_url: resolvedBrandLogoUrl,
      thumbnail: {
        image_url: inThumb.image_url !== undefined ? inThumb.image_url : (legThumb.visual_image || slot1Img || null),
        source: inThumb.source || legThumb.visual_source || '',
        prompt_ko: sanitizeText(inThumb.prompt_ko || legThumb.prompt_ko || (brandName + ' ' + (coreCtx.lead_magnet || '대표 서비스') + ' 신뢰감 있는 16:9 가로형 고해상도 썸네일 장면, 텍스트 없음')),
        aspect: '16:9',
        spec: '500x280'
      },
      apply_btn_text: v91TrimChars(inT1.apply_btn_text || legT1.apply_btn_text || '무료 신청하기', 16) || '무료 신청하기',
      cancel_btn_text: v91TrimChars(inT1.cancel_btn_text || legT1.cancel_btn_text || '신청 취소 / 수신거부', 20) || '신청 취소 / 수신거부',
      show_apply_btn: inT1.show_apply_btn !== false,
      show_top_bar: inT1.show_top_bar !== false,
      form_only_mode: inT1.form_only_mode === true,
      friendtalk_rescue: {
        send_fail_alimtalk: !(inT1.friendtalk_rescue && inT1.friendtalk_rescue.send_fail_alimtalk === false),
        retry_next_day_9am: !(inT1.friendtalk_rescue && inT1.friendtalk_rescue.retry_next_day_9am === false),
        max_loops: Math.max(1, Math.min(2, Number((inT1.friendtalk_rescue && inT1.friendtalk_rescue.max_loops) || 2)))
      },
      marketing_consent: {
        show_popup: inT1.marketing_consent && typeof inT1.marketing_consent.show_popup === 'boolean'
          ? inT1.marketing_consent.show_popup
          : (legT1.marketing_consent_popup !== false),
        note: sanitizeText(
          (inT1.marketing_consent && inT1.marketing_consent.note) ||
          '브랜드메시지 M형(채널 미추가 수신동의 고객 회수) 발송 기반 확보를 위해 마케팅 수신동의 팝업 ON 권장'
        )
      }
    };

    // 2) admin_tab2_content
    var legT2 = master.tab2_landing_content || {};
    var inT2 = (p.admin_tab2_content && typeof p.admin_tab2_content === 'object') ? p.admin_tab2_content : {};
    var rawBlocks = Array.isArray(inT2.blocks) && inT2.blocks.length
      ? inT2.blocks
      : (Array.isArray(legT2.blocks_1000px) ? legT2.blocks_1000px : []);
    var defaultBlocks = [
      { step: 1, block_type: 'image_1000px', tag: v91TrimChars(brandName, 18), title: v91TrimChars(coreCtx.lead_magnet || adminTab1.title, 34), subtitle: sanitizeText(adminTab1.description), spec_1: '핵심 기준 정리', spec_2: '카카오 1초 간편 신청', spec_3: '즉시 맞춤 발송', image_url: slot1Img, prompt_ko: brandName + ' 메인 히어로 1000px 에디토리얼 장면, 깨끗한 자연광, 텍스트 없음', image_link_url: '' },
      { step: 2, block_type: 'image_1000px', title: '이런 고민, 혼자 막막하셨죠?', items: [coreCtx.objections_top2[0] || '비용 대비 확실한 결과가 나올지 걱정이에요', coreCtx.objections_top2[1] || '바쁜 일정 속에 제대로 챙길 수 있을지 고민돼요', '내 상황에 딱 맞는 현실적인 기준부터 알고 싶어요'], bottom_quote: '핵심 기준만 먼저 확인하셔도 시행착오를 크게 줄일 수 있습니다.', image_url: null, prompt_ko: '', image_link_url: '' },
      { step: 3, block_type: 'image_1000px', title: v91TrimChars((coreCtx.core_offer && coreCtx.core_offer.name) ? (coreCtx.core_offer.name + ' 핵심 구성') : (brandName + ' 3단계 핵심 솔루션'), 36), points: ['1편. 내 상황에 맞는 핵심 진단 기준 정리', '2편. 실제 고객 해결 사례와 검증된 진행 방식', '3편. 바로 적용 가능한 실행 체크리스트 안내'], image_url: slot2Img, prompt_ko: brandName + ' 실제 현장·서비스 진행 분위기 1000px 고해상도 실사, 텍스트 없음', image_link_url: '' },
      { step: 4, block_type: 'image_1000px', title: brandName + '이 신뢰받는 이유', profile: { name: brandName, bio: sanitizeText((coreCtx.core_offer && coreCtx.core_offer.summary) || (brandName + ' 전담 팀이 처음부터 끝까지 책임 안내합니다.')), badges: ['검증된 실무 노하우', '맞춤 1:1 케어'], quote: '부담 없이 먼저 확인해 보시고 결정하셔도 충분합니다.' }, stat_highlight: '신청 즉시 카카오톡 맞춤 안내 발송', image_url: slot3Img, prompt_ko: slot3Img ? '' : (brandName + ' 정돈된 전문 공간과 분위기 1000px 인테리어 실사, 인물 없음, 텍스트 없음'), image_link_url: '' },
      { step: 5, block_type: 'image_1000px', notice: sanitizeText((coreCtx.closing_trigger && coreCtx.closing_trigger.deadline_note) || '신청 즉시 카카오톡으로 안내가 발송됩니다.'), arrow_text: '아래 신청 버튼을 눌러 1초 만에 받아보세요', sum_method: '카카오톡 간편 신청', sum_benefit: v91TrimChars(coreCtx.lead_magnet || '맞춤 핵심 안내', 30), sum_timing: coreCtx.event_datetime ? coreCtx.event_datetime : '신청 즉시 자동 발송', image_url: null, prompt_ko: '', image_link_url: '' }
    ];
    var blocksSource = rawBlocks.length ? rawBlocks.slice(0, 5) : defaultBlocks;
    var normalizedBlocks = blocksSource.map(function (b, idx) {
      var step = Number(b.step) || (idx + 1);
      var defB = defaultBlocks[Math.min(4, step - 1)] || defaultBlocks[0];
      var bType = (b.block_type === 'youtube_shorts' || b.block_type === 'rich_text') ? b.block_type : 'image_1000px';
      var mappedPhoto = step === 1 ? slot1Img : (step === 3 ? slot2Img : (step === 4 ? slot3Img : null));
      var imgUrl = b.image_url !== undefined ? b.image_url : (b.visual_image || mappedPhoto || null);
      var arrowClean = sanitizeText(b.arrow_text || defB.arrow_text || '').replace(/\uBCF4\uB77C\uC0C9\s*/g, '').trim();
      var outB = Object.assign({}, defB, b, {
        step: step,
        block_type: bType,
        width_px: 1000,
        image_url: imgUrl,
        prompt_ko: sanitizeText(b.prompt_ko || defB.prompt_ko || ''),
        image_link_url: typeof b.image_link_url === 'string' ? b.image_link_url.trim() : ''
      });
      if (step === 5) outB.arrow_text = arrowClean || '아래 신청 버튼을 눌러 1초 만에 받아보세요';
      return outB;
    });
    var ytAsset = (coreCtx.trust_assets || []).find(function (ta) { return ta && ta.type === 'youtube' && ta.url; });
    var adminTab2 = {
      bg_color: String(inT2.bg_color || legT2.bg_color || vis.secondary_color || '#F6F7F9'),
      apply_bg_all: inT2.apply_bg_all !== false,
      use_youtube_shorts_block: !!(inT2.use_youtube_shorts_block || legT2.use_shorts_landing),
      youtube_shorts_url: String(inT2.youtube_shorts_url || legT2.shorts_youtube_url || (ytAsset ? ytAsset.url : '') || '').trim(),
      blocks: normalizedBlocks
    };

    // 3) admin_tab3_form
    var legT3Form = master.tab3_application_form || {};
    var inT3 = (p.admin_tab3_form && typeof p.admin_tab3_form === 'object') ? p.admin_tab3_form : {};
    var qq = coreCtx.qualifying_question || CONSULT.recommendQualifyingQuestion(coreCtx);
    var stdTags = coreCtx.standard_tags || DEFAULT_STANDARD_TAGS;
    var buildDefaultQualQuestion = function () {
      var opts = (Array.isArray(qq.options) && qq.options.length ? qq.options : ['맞춤 진단 받기', '사례·비용 확인', '1:1 상담 방향 잡기']).slice(0, 5);
      return {
        id: 'q_qualify_1',
        type: '객관식 선택',
        required: true,
        question_text: qq.question || '현재 가장 먼저 해결하고 싶은 고민은 무엇인가요?',
        sheet_field: qq.sheet_field || 'my.고민유형',
        sheet_var: qq.sheet_var || '#{@my.고민유형}',
        fallback_text: trimFallbackText20(qq.fallback_text, '맞춤 안내'),
        requires_save_first: true,
        options: opts.map(function (optText, oi) {
          return {
            answer_text: sanitizeText(optText),
            actions: [
              { target: 'sheet', mode: 'attach', sheet_field: qq.sheet_field || 'my.고민유형', value_type: 'string', value: sanitizeText(optText) },
              { target: 'tag', mode: 'attach', tag_name: oi === 0 ? stdTags.interest : (stdTags.interest + '_' + (oi + 1)) }
            ]
          };
        })
      };
    };

    var hasExplicitCoreQual = !!(qq && qq.question && Array.isArray(qq.options) && qq.options.length >= 2);
    var rawFormQs = Array.isArray(inT3.questions) && inT3.questions.length
      ? inT3.questions
      : (hasExplicitCoreQual
          ? [buildDefaultQualQuestion()]
          : (Array.isArray(legT3Form.questions) && legT3Form.questions.length ? legT3Form.questions : [buildDefaultQualQuestion()]));

    var normFormQs = rawFormQs.map(function (q, qi) {
      if (!q || typeof q !== 'object') return null;
      var qType = v91MapLegacyQTypeToAdmin(q.type || q.field_type || (Array.isArray(q.options) && q.options.length ? '객관식 선택' : '단문형'));
      var qText = sanitizeText(q.question_text || q.question || ('질문 ' + (qi + 1))).trim();
      var item = {
        id: String(q.id || ('q_' + (qi + 1))),
        type: qType,
        required: q.required !== false,
        question_text: qText
      };
      if (qType === '객관식 선택') {
        item.requires_save_first = true;
        item.sheet_field = sanitizeText(q.sheet_field || (qi === 0 ? (qq.sheet_field || 'my.고민유형') : '')).trim();
        item.sheet_var = item.sheet_field ? ('#{@' + item.sheet_field + '}') : '';
        item.fallback_text = trimFallbackText20(q.fallback_text || (qi === 0 ? qq.fallback_text : ''), '맞춤 안내');
        var rawOpts = Array.isArray(q.options) ? q.options : [];
        item.options = rawOpts.map(function (op, oi) {
          var ansText = (typeof op === 'object' && op) ? sanitizeText(op.answer_text || op.text || op.label || ('보기 ' + (oi + 1))) : sanitizeText(op);
          var rawActs = (typeof op === 'object' && op) ? (op.actions || op.actions_after_save || []) : [];
          var acts = v91NormalizeActionsList(rawActs);
          if (!acts.length && item.sheet_field) {
            acts.push({ target: 'sheet', mode: 'attach', sheet_field: item.sheet_field, value_type: 'string', value: ansText });
            acts.push({ target: 'tag', mode: 'attach', tag_name: (typeof op === 'object' && op && op.tag) ? sanitizeText(op.tag) : (oi === 0 ? stdTags.interest : (stdTags.interest + '_' + (oi + 1))) });
          }
          return {
            answer_text: ansText,
            actions: acts.slice(0, 5)
          };
        }).filter(function (o) { return !!o.answer_text; });
      }
      return item;
    }).filter(Boolean);

    // needs_phone_call === true 일 때만 유선 해피콜 전화번호 문항 포함, false면 자동 제외!
    if (coreCtx.needs_phone_call === true) {
      var hasPhone = normFormQs.some(function (q) { return q.type === '전화번호'; });
      if (!hasPhone) {
        normFormQs.push({
          id: 'q_phone_happycall',
          type: '전화번호',
          required: true,
          question_text: '유선 해피콜 안내를 받으실 휴대폰 번호를 입력해 주세요'
        });
      }
    } else {
      normFormQs = normFormQs.filter(function (q) { return q.type !== '전화번호'; });
    }

    var adminTab3 = {
      enabled: inT3.enabled !== false && legT3Form.is_active !== false,
      form_title: sanitizeText(inT3.form_title || legT3Form.form_title || (adminTab1.title + ' 간편 신청')).trim(),
      guide_text: v91EnsureFormGuideUrlSpacing(
        inT3.guide_text || legT3Form.form_guide_text ||
        '아래 질문에 1가지만 선택해 주시면 카카오 알림톡으로 맞춤 안내를 바로 보내드립니다.'
      ),
      needs_phone_call: coreCtx.needs_phone_call === true,
      kakao_phone_auto_collect_note: coreCtx.needs_phone_call === true
        ? '유선 해피콜 캠페인으로 전화번호 문항이 자동 포함되었습니다.'
        : '카카오 로그인으로 전화번호가 자동 비노출 수집되므로 이탈 방지를 위해 별도 전화번호 문항을 제외했습니다.',
      questions: normFormQs
    };

    // 4) admin_tab4_interval (1번 slots[0] = '바로 즉시' 통합!)
    var legT3First = master.tab3_first_alimtalk || null;
    var legT4 = master.tab4_interval_messages || {};
    var legSeq = Array.isArray(legT4.sequence) ? legT4.sequence : [];
    var inT4 = (p.admin_tab4_interval && typeof p.admin_tab4_interval === 'object') ? p.admin_tab4_interval : {};
    var rawExDays = Array.isArray(inT4.exclude_weekdays) ? inT4.exclude_weekdays : (Array.isArray(legT4.exclude_days) ? legT4.exclude_days : []);
    var excludeWeekdays = rawExDays.filter(function (d) { return V91_WEEKDAYS_KO.indexOf(d) !== -1; });

    var buildImmediateDefaultSlot = function () {
      var firstLeg = (legSeq[0] && PARTNER_EDIT.isImmediateSeriesMessage(legSeq[0])) ? legSeq[0] : null;
      var firstLegBr = (firstLeg && Array.isArray(firstLeg.branches) && firstLeg.branches[0]) ? firstLeg.branches[0] : {};
      var immBody = (legT3First && (legT3First.body || legT3First.message)) ||
        firstLegBr.body_text_400chars ||
        ('#{이름}님, ' + brandName + ' 신청이 정상 접수되었습니다.\n선택하신 ' + (qq.sheet_var || '#{@my.고민유형}') + ' 맞춤 안내를 아래 버튼에서 바로 확인해 주세요.');
      var immBtns = (legT3First && legT3First.button_name)
        ? [{ label: legT3First.button_name, link_type: 'web_link', url: legT3First.button_url || V91_DEFAULT_FALLBACK_URL, button_actions: [{ target: 'tag', mode: 'attach', tag_name: stdTags.interest }] }]
        : (Array.isArray(firstLegBr.buttons) && firstLegBr.buttons.length ? firstLegBr.buttons : [{ label: '신청 안내 확인하기', link_type: 'web_link', url: V91_DEFAULT_FALLBACK_URL, button_actions: [{ target: 'tag', mode: 'attach', tag_name: stdTags.interest }] }]);
      return {
        slot_index: 1,
        timing_base: 'after_apply',
        delay_type: 'immediate',
        label: '바로 즉시',
        ignore_exclude_weekdays: true,
        days_after: 0,
        send_time: '',
        branches: [v91NormalizeBranch({
          priority: 1,
          condition: { type: 'all', operator: 'AND', rules: [] },
          template_type: 'public_alimtalk',
          alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
          message: {
            title: (legT3First && legT3First.title) || (brandName + ' 신청 접수 확인'),
            body: immBody,
            image_url: null,
            prompt_ko: '',
            sheet_fallbacks: (qq.sheet_field ? (function () { var o = {}; o[qq.sheet_field] = trimFallbackText20(qq.fallback_text, '맞춤 안내'); return o; })() : {}),
            buttons: immBtns,
            unsubscribe_footer_btn: false
          },
          intent_badge: '🎯 신청 직후 자동 발송 · 클릭 시 [' + stdTags.interest + '] 태깅'
        }, 0, coreCtx, brandName)]
      };
    };

    var rawT4Slots = Array.isArray(inT4.slots) && inT4.slots.length ? inT4.slots : null;
    var normT4Slots = [];
    if (rawT4Slots) {
      rawT4Slots.forEach(function (sl, idx) {
        if (!sl || typeof sl !== 'object') return;
        var isImm = idx === 0 || sl.delay_type === 'immediate' || sl.timing_base === 'after_apply';
        var rawBrs = Array.isArray(sl.branches) && sl.branches.length ? sl.branches : [{}];
        var branches = rawBrs.slice(0, 5).map(function (br, bi) { return v91NormalizeBranch(br, bi, coreCtx, brandName); });
        var slotWhy = sanitizeText(sl.why_this_timing || sl.ai_rationale || (branches[0] && branches[0].why_this_timing) || '').trim();
        if (isImm && normT4Slots.length === 0) {
          normT4Slots.push({
            slot_index: 1,
            timing_base: 'after_apply',
            delay_type: 'immediate',
            label: '바로 즉시',
            ignore_exclude_weekdays: true,
            days_after: 0,
            send_time: '',
            why_this_timing: slotWhy,
            ai_rationale: slotWhy,
            branches: branches
          });
        } else {
          var dAfter = Math.max(1, Math.min(30, Number(sl.days_after || sl.offset_days) || 1));
          var sTime = String(sl.send_time || sl.send_time_24 || '10:00').trim();
          normT4Slots.push({
            slot_index: normT4Slots.length + 1,
            timing_base: 'after_prev_slot',
            delay_type: 'days_after',
            label: sanitizeText(sl.label || ('바로 앞 메시지로부터 ' + dAfter + '일 뒤 ' + sTime)),
            ignore_exclude_weekdays: false,
            days_after: dAfter,
            send_time: sTime,
            why_this_timing: slotWhy,
            ai_rationale: slotWhy,
            branches: branches
          });
        }
      });
    } else if (legSeq.length > 0) {
      legSeq.forEach(function (seqItem, idx) {
        var parsedT = v91ParseTimingDaysAndTime(seqItem.timing);
        var rawBrs = Array.isArray(seqItem.branches) && seqItem.branches.length ? seqItem.branches : [{}];
        var branches = rawBrs.slice(0, 5).map(function (br, bi) {
          var brIn = Object.assign({ template_type: seqItem.template_type || br.template_type }, br);
          if (idx === 0 && parsedT.immediate && legT3First) {
            brIn.message = Object.assign({}, brIn.message || {}, {
              title: legT3First.title || (br.variables && br.variables['콘텐츠 제목']) || (brandName + ' 신청 접수 확인'),
              body: legT3First.body || legT3First.message || br.body_text_400chars || ''
            });
            if (legT3First.button_name) {
              brIn.buttons = [{ label: legT3First.button_name, link_type: 'web_link', url: legT3First.button_url || V91_DEFAULT_FALLBACK_URL, button_actions: [] }];
            }
          }
          return v91NormalizeBranch(brIn, bi, coreCtx, brandName);
        });
        if (idx === 0 && parsedT.immediate) {
          normT4Slots.push({
            slot_index: 1,
            timing_base: 'after_apply',
            delay_type: 'immediate',
            label: '바로 즉시',
            ignore_exclude_weekdays: true,
            days_after: 0,
            send_time: '',
            branches: branches
          });
        } else {
          var dAfterLeg = Math.max(1, Math.min(30, Number(seqItem.offset_days || parsedT.days) || 1));
          var sTimeLeg = String(seqItem.send_time_24 || parsedT.time || '10:00');
          normT4Slots.push({
            slot_index: normT4Slots.length + 1,
            timing_base: 'after_prev_slot',
            delay_type: 'days_after',
            label: sanitizeText(seqItem.step_short_label || ('바로 앞 메시지로부터 ' + dAfterLeg + '일 뒤 ' + sTimeLeg)),
            ignore_exclude_weekdays: false,
            days_after: dAfterLeg,
            send_time: sTimeLeg,
            branches: branches
          });
        }
      });
    }

    // slots[0]은 반드시 '바로 즉시' 통합 보장!
    if (!normT4Slots.length || normT4Slots[0].delay_type !== 'immediate') {
      normT4Slots.unshift(buildImmediateDefaultSlot());
    }
    normT4Slots.forEach(function (sl, idx) {
      sl.slot_index = idx + 1;
      if (idx === 0) {
        sl.timing_base = 'after_apply';
        sl.delay_type = 'immediate';
        sl.label = '바로 즉시';
        sl.ignore_exclude_weekdays = true;
        sl.days_after = 0;
        sl.send_time = '';
      } else {
        sl.timing_base = 'after_prev_slot';
        sl.delay_type = 'days_after';
        sl.ignore_exclude_weekdays = false;
      }
    });

    var adminTab4 = {
      enabled: inT4.enabled !== false && legT4.enabled !== false,
      exclude_weekdays: excludeWeekdays,
      slots: normT4Slots
    };

    // 5) admin_tab5_date
    var legT5 = Array.isArray(master.tab5_date_messages) ? master.tab5_date_messages : [];
    var inT5 = (p.admin_tab5_date && typeof p.admin_tab5_date === 'object') ? p.admin_tab5_date : {};
    var rawT5Slots = Array.isArray(inT5.slots) ? inT5.slots : legT5;
    var normT5Slots = rawT5Slots.map(function (sl, idx) {
      if (!sl || typeof sl !== 'object') return null;
      var rawBrs = Array.isArray(sl.branches) && sl.branches.length ? sl.branches : [{}];
      var branches = rawBrs.slice(0, 5).map(function (br, bi) {
        return v91NormalizeBranch(Object.assign({ template_type: sl.template_type || br.template_type }, br), bi, coreCtx, brandName);
      });
      var dtStr = String(sl.send_datetime || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}$/.test(dtStr)) {
        var dtParts = v91ParseDatetimeParts(dtStr || coreCtx.event_datetime || '2027-01-20 10:00');
        dtStr = v91FormatUtcParts(new Date(Date.UTC(dtParts.y, dtParts.mo - 1, dtParts.d, dtParts.h, dtParts.mi, 0)));
      }
      var t5Why = sanitizeText(sl.why_this_timing || sl.ai_rationale || (branches[0] && branches[0].why_this_timing) || '').trim();
      return {
        slot_index: idx + 1,
        send_datetime: dtStr,
        label: sanitizeText(sl.label || sl.title || ('지정일 발송 #' + (idx + 1))),
        is_night_event_post: !!sl.is_night_event_post,
        why_this_timing: t5Why,
        ai_rationale: t5Why,
        branches: branches
      };
    }).filter(Boolean);

    var adminTab5 = {
      enabled: typeof inT5.enabled === 'boolean' ? inT5.enabled : normT5Slots.length > 0,
      slots: normT5Slots
    };

    var builtAdmin5 = {
      schema_version: 'admin-5tabs-v9.1',
      max_series_slots: 15,
      admin_tab1_basic: adminTab1,
      admin_tab2_content: adminTab2,
      admin_tab3_form: adminTab3,
      admin_tab4_interval: adminTab4,
      admin_tab5_date: adminTab5
    };
    if (typeof CONSULT.enforceMaxSeriesSlots15 === 'function') {
      CONSULT.enforceMaxSeriesSlots15(builtAdmin5);
    }
    return sanitizeObject(builtAdmin5);
  };

  /* ── [과제 1-6] 레거시 5키 ⇄ admin_5tabs 양방향 무손실 동기화 어댑터 ── */
  function v91ConvertAdminBranchToLegacy(br) {
    var msg = br.message || {};
    var legacyBtns = (Array.isArray(msg.buttons) ? msg.buttons : []).map(function (bt) {
      return {
        name: bt.label || '자세히 보기',
        link_type: bt.link_type === 'kakao_coupon' ? 'KC' : 'WL',
        youtube_app: bt.link_type === 'youtube_app',
        kakao_coupon: bt.link_type === 'kakao_coupon',
        url: bt.url || V91_DEFAULT_FALLBACK_URL,
        button_actions: v91DeepClone(bt.button_actions || [])
      };
    });
    var legacyCards = (Array.isArray(br.carousel_cards) ? br.carousel_cards : []).map(function (c, ci) {
      var b0 = (Array.isArray(c.buttons) && c.buttons[0]) ? c.buttons[0] : null;
      var b1 = (Array.isArray(c.buttons) && c.buttons[1]) ? c.buttons[1] : null;
      return {
        card_index: ci + 1,
        header_20chars: c.header || '',
        body_180chars: c.body || '',
        button_8chars: b0 ? b0.label : '자세히보기',
        button_url: b0 ? b0.url : V91_DEFAULT_FALLBACK_URL,
        button2_8chars: b1 ? b1.label : '',
        button2_url: b1 ? b1.url : '',
        image: c.image_url || null,
        prompt_ko: c.prompt_ko || '',
        buttons: (Array.isArray(c.buttons) ? c.buttons : []).map(function (cb) {
          return { name: cb.label, link_type: 'WL', url: cb.url, button_actions: v91DeepClone(cb.button_actions || []) };
        })
      };
    });
    var condSummary = (br.condition && br.condition.summary_ko) || v91FormatConditionSummaryKo(br.condition);
    return {
      priority: br.priority || 1,
      condition_desc: condSummary,
      condition: v91DeepClone(br.condition || { type: 'all', operator: 'AND', rules: [] }),
      template_type: v91MapAdminTemplateToLegacy(br.template_type),
      admin_template_type: br.template_type,
      alimtalk_template_mode: br.alimtalk_template_mode || 'unset_draft',
      template_id: TOSS_TEMPLATE_ID,
      variables: Object.assign({
        '콘텐츠 제목': msg.title || '',
        '콘텐츠 소개': msg.body || ''
      }, (br.alimtalk_paste_spec && br.alimtalk_paste_spec.variable_map) || {}),
      sheet_fallback_strings: v91DeepClone(msg.sheet_fallbacks || {}),
      image_ratio: '800x400',
      image_copy: {
        badge: br.intent_badge || '',
        headline: v91TrimChars(msg.title || '', 30),
        subtext: ''
      },
      image_base64: msg.image_url || null,
      prompt_ko: msg.prompt_ko || '',
      panorama_prompt_ko: msg.panorama_prompt_ko || '',
      body_text_400chars: msg.body || '',
      buttons: legacyBtns,
      cards_800x600: legacyCards,
      intent_badge: br.intent_badge || '',
      unsubscribe_footer_btn: !!msg.unsubscribe_footer_btn
    };
  }

  CONSULT.syncAdmin5TabsWithLegacyPayload = function (masterInput, opts) {
    opts = opts || {};
    var master = (masterInput && typeof masterInput === 'object') ? masterInput : {};
    var coreCtx = CONSULT.normalizeCampaignCoreContext(
      master.campaign_core_context || (master.meta && master.meta.campaign_core_context) || {}
    );
    master.campaign_core_context = coreCtx;
    if (!master.meta || typeof master.meta !== 'object') master.meta = {};
    master.meta.campaign_core_context = coreCtx;

    var hasAdmin5 = !!(master.admin_5tabs && typeof master.admin_5tabs === 'object' && master.admin_5tabs.admin_tab4_interval);
    var direction = opts.direction || (hasAdmin5 ? 'admin_to_legacy' : 'legacy_to_admin');

    if (direction === 'legacy_to_admin') {
      master.admin_5tabs = CONSULT.buildAdmin5TabsMaster(coreCtx, null, master);
      return master;
    }

    // admin_to_legacy: admin_5tabs를 정규화한 뒤 레거시 5키로 양방향 미러링!
    var a5 = CONSULT.buildAdmin5TabsMaster(coreCtx, master.admin_5tabs, master);
    master.admin_5tabs = a5;

    // 1) tab1_basic_settings & tab1_landing
    var t1 = a5.admin_tab1_basic;
    if (!master.tab1_basic_settings || typeof master.tab1_basic_settings !== 'object') master.tab1_basic_settings = {};
    master.tab1_basic_settings.title_30chars = v91TrimChars(t1.title, 30);
    master.tab1_basic_settings.description = t1.description;
    master.tab1_basic_settings.apply_btn_text = t1.apply_btn_text;
    master.tab1_basic_settings.cancel_btn_text = t1.cancel_btn_text;
    master.tab1_basic_settings.show_apply_btn = t1.show_apply_btn !== false;
    master.tab1_basic_settings.show_top_bar = t1.show_top_bar !== false;
    master.tab1_basic_settings.form_only_mode = !!t1.form_only_mode;
    master.tab1_basic_settings.failure_notice_alimtalk = !!(t1.friendtalk_rescue && t1.friendtalk_rescue.send_fail_alimtalk);
    master.tab1_basic_settings.friendtalk_rescue_2times = !!(t1.friendtalk_rescue && t1.friendtalk_rescue.max_loops >= 2);
    master.tab1_basic_settings.marketing_consent_popup = !!(t1.marketing_consent && t1.marketing_consent.show_popup);
    if (!master.tab1_basic_settings.thumbnail_500x280) master.tab1_basic_settings.thumbnail_500x280 = {};
    master.tab1_basic_settings.thumbnail_500x280.prompt_ko = t1.thumbnail.prompt_ko;
    if (t1.thumbnail.image_url) {
      master.tab1_basic_settings.thumbnail_500x280.visual_image = t1.thumbnail.image_url;
      master.tab1_basic_settings.thumbnail_500x280.visual_source = t1.thumbnail.source || master.tab1_basic_settings.thumbnail_500x280.visual_source || 'partner_upload';
      if (master.tab1_basic_settings.thumbnail_500x280.visual_source === 'must_use') {
        master.tab1_basic_settings.thumbnail_500x280.must_use_protected = true;
      }
    }
    var logoClearedInMaster = !!(
      (master.brand_assets && master.brand_assets.logo_base64 === null) ||
      (master.brand && master.brand.logo === null)
    );
    if (t1.brand_logo_url && !logoClearedInMaster) {
      if (!master.brand || typeof master.brand !== 'object') master.brand = {};
      master.brand.logo_url = t1.brand_logo_url;
      if (!master.brand.logo) master.brand.logo = t1.brand_logo_url;
      if (!master.brand_assets || typeof master.brand_assets !== 'object') master.brand_assets = {};
      if (!master.brand_assets.logo_base64) master.brand_assets.logo_base64 = t1.brand_logo_url;
      master.campaign_core_context.brand_logo_url = t1.brand_logo_url;
    }
    if (!master.tab1_landing || typeof master.tab1_landing !== 'object') master.tab1_landing = {};
    master.tab1_landing.admin_title = master.tab1_basic_settings.title_30chars;

    // 2) tab2_landing_content
    var t2 = a5.admin_tab2_content;
    if (!master.tab2_landing_content || typeof master.tab2_landing_content !== 'object') master.tab2_landing_content = {};
    master.tab2_landing_content.bg_color = t2.bg_color;
    master.tab2_landing_content.use_shorts_landing = !!t2.use_youtube_shorts_block;
    master.tab2_landing_content.shorts_youtube_url = t2.youtube_shorts_url || '';
    var existingBlocks = Array.isArray(master.tab2_landing_content.blocks_1000px) ? master.tab2_landing_content.blocks_1000px : [];
    master.tab2_landing_content.blocks_1000px = t2.blocks.map(function (b, idx) {
      var prev = existingBlocks[idx] || {};
      var merged = Object.assign({}, prev, b, {
        step: b.step || (idx + 1),
        prompt_ko: b.prompt_ko || prev.prompt_ko || '',
        visual_image: b.image_url !== undefined ? b.image_url : (prev.visual_image || null)
      });
      if (merged.visual_image) {
        merged.visual_source = (b.visual && b.visual.source) || b.visual_source || prev.visual_source || 'partner_upload';
        if (merged.visual_source === 'must_use') merged.must_use_protected = true;
      }
      return merged;
    });

    // 3) tab3_application_form
    var t3f = a5.admin_tab3_form;
    master.tab3_application_form = {
      is_active: t3f.enabled !== false,
      form_title: t3f.form_title,
      form_guide_text: t3f.guide_text,
      skip_custom_question: t3f.questions.length === 0,
      questions: t3f.questions.map(function (q, qi) {
        var outQ = {
          id: q.id || ('q_' + (qi + 1)),
          order: qi + 1,
          type: v91MapAdminQTypeToLegacy(q.type),
          admin_type: q.type,
          required: q.required !== false,
          question_text: q.question_text
        };
        if (q.type === '객관식 선택') {
          outQ.requires_save_first = true;
          outQ.sheet_field = q.sheet_field || '';
          outQ.sheet_var = q.sheet_var || '';
          outQ.fallback_text = q.fallback_text || '';
          outQ.options = (Array.isArray(q.options) ? q.options : []).map(function (op) {
            return {
              answer_text: op.answer_text,
              actions: v91DeepClone(op.actions || []),
              actions_after_save: v91ConvertActionsToLegacyAfterSave(op.actions || [])
            };
          });
        }
        return outQ;
      })
    };

    // 4) admin_tab4_interval.slots[0] ('바로 즉시') -> tab3_first_alimtalk & tab4_interval_messages.sequence[0]
    var t4 = a5.admin_tab4_interval;
    var immSlot = t4.slots[0];
    var immBr = (immSlot && immSlot.branches && immSlot.branches[0]) ? immSlot.branches[0] : null;
    var immBtn0 = (immBr && immBr.message && Array.isArray(immBr.message.buttons) && immBr.message.buttons[0]) ? immBr.message.buttons[0] : null;
    master.tab3_first_alimtalk = {
      template_id: TOSS_TEMPLATE_ID,
      alimtalk_template_mode: (immBr && immBr.alimtalk_template_mode) || coreCtx.alimtalk_template_mode || 'unset_draft',
      title: (immBr && immBr.message && immBr.message.title) || (t1.title + ' 신청 확인'),
      body: (immBr && immBr.message && immBr.message.body) || '',
      button_name: immBtn0 ? immBtn0.label : '자세히 보기',
      button_url: immBtn0 ? immBtn0.url : V91_DEFAULT_FALLBACK_URL,
      intent_badge: (immBr && immBr.intent_badge) || ''
    };

    var cumDays = 0;
    var legacySeq = t4.slots.map(function (sl, sIdx) {
      var isImm = sIdx === 0 || sl.delay_type === 'immediate';
      var offDays = isImm ? 0 : Math.max(1, Number(sl.days_after) || 1);
      cumDays = isImm ? 0 : (cumDays + offDays);
      var legacyBrs = (Array.isArray(sl.branches) ? sl.branches : []).map(v91ConvertAdminBranchToLegacy);
      var primaryTpl = (sl.branches && sl.branches[0]) ? v91MapAdminTemplateToLegacy(sl.branches[0].template_type) : 'ALIMTALK';
      return {
        step: sIdx + 1,
        timing: v91FormatLegacyTimingCode(sl),
        timing_base: sl.timing_base,
        is_immediate: isImm,
        offset_days: offDays,
        cumulative_days: cumDays,
        send_time_24: sl.send_time || '',
        step_short_label: isImm ? '바로 즉시' : ('+' + cumDays + '일 뒤'),
        timewarp_badge: isImm ? '신청 직후 즉시 발송' : sl.label,
        template_type: primaryTpl,
        template_id: TOSS_TEMPLATE_ID,
        has_spotlight_branch: legacyBrs.length >= 2,
        branch_pair: legacyBrs.length >= 2 ? legacyBrs.slice(0, 2) : null,
        branches: legacyBrs
      };
    });
    master.tab4_interval_messages = Object.assign({}, master.tab4_interval_messages || {}, {
      enabled: t4.enabled !== false,
      exclude_days: t4.exclude_weekdays.slice(),
      sequence: legacySeq
    });

    // 5) admin_tab5_date -> tab5_date_messages & tab5_date_alimtalk
    var t5 = a5.admin_tab5_date;
    master.tab5_date_messages = (Array.isArray(t5.slots) ? t5.slots : []).map(function (sl, sIdx) {
      var legacyBrs = (Array.isArray(sl.branches) ? sl.branches : []).map(v91ConvertAdminBranchToLegacy);
      var primaryTpl = (sl.branches && sl.branches[0]) ? v91MapAdminTemplateToLegacy(sl.branches[0].template_type) : 'ALIMTALK';
      var dtParts = String(sl.send_datetime || '').split(/\s+/);
      return {
        quick_single_mode: false,
        slot_index: sIdx + 1,
        stepOrder: sIdx + 1,
        mode: 'ONCE',
        send_date: dtParts[0] || '',
        send_time: dtParts[1] || '10:00',
        send_datetime: sl.send_datetime,
        title: sl.label || ('지정일 발송 #' + (sIdx + 1)),
        template_type: primaryTpl,
        has_spotlight_branch: legacyBrs.length >= 2,
        branch_pair: legacyBrs.length >= 2 ? legacyBrs.slice(0, 2) : null,
        branches: legacyBrs
      };
    });
    master.tab5_date_alimtalk = { enabled: t5.enabled && master.tab5_date_messages.length > 0 };

    // tabs_5_drafts 호환 미러링
    if (master.tabs_5_drafts && typeof master.tabs_5_drafts === 'object') {
      if (!master.tabs_5_drafts.tab3_first_alimtalk) master.tabs_5_drafts.tab3_first_alimtalk = {};
      master.tabs_5_drafts.tab3_first_alimtalk.draft_message = master.tab3_first_alimtalk.body;
    }

    return master;
  };

  /* ── [과제 4] 고마워톡 매뉴얼 하드 규격 자동 검증·교정기 (validateAndRepairSeriesCompliance) ── */
  CONSULT.validateAndRepairSeriesCompliance = function (payload) {
    var data = v91DeepClone(payload && typeof payload === 'object' ? payload : {});
    var repairs = [];
    var recordRepair = function (code, pathStr, detail) {
      repairs.push({ code: code, path: pathStr, detail: sanitizeText(detail) });
    };

    var coreCtx = CONSULT.normalizeCampaignCoreContext(
      data.campaign_core_context || (data.meta && data.meta.campaign_core_context) || {}
    );
    var defaultFallbackText = trimFallbackText20(
      (coreCtx.qualifying_question && coreCtx.qualifying_question.fallback_text) || '맞춤 안내',
      '맞춤 안내'
    );
    var brandName = sanitizeText(
      (data.meta && data.meta.brand_name) ||
      (data.partner_info && data.partner_info.channel_name) ||
      '브랜드'
    ).trim() || '브랜드';

    // admin_5tabs가 없고 bare 5탭 객체(admin_tab1_basic 등) 또는 레거시만 들어온 경우 승격하여 동일 규칙으로 전수 검사
    var isBareAdmin5 = !!(
      !data.admin_5tabs &&
      (data.admin_tab1_basic || data.admin_tab2_content || data.admin_tab3_form || data.admin_tab4_interval || data.admin_tab5_date)
    );
    if (isBareAdmin5) {
      data.admin_5tabs = CONSULT.buildAdmin5TabsMaster(coreCtx, data, data);
    } else if (!(data.admin_5tabs && typeof data.admin_5tabs === 'object')) {
      data.admin_5tabs = CONSULT.buildAdmin5TabsMaster(coreCtx, null, data);
    }
    var a5 = data.admin_5tabs;

    // 1) admin_tab1_basic.title <= 30자
    if (a5.admin_tab1_basic) {
      var origTitle = String(a5.admin_tab1_basic.title || '');
      var trimmedTitle = v91TrimChars(origTitle, 30);
      if (trimmedTitle !== origTitle) {
        a5.admin_tab1_basic.title = trimmedTitle;
        recordRepair('TITLE_30_TRIM', 'admin_tab1_basic.title', '타이틀을 30자 이내로 자동 트리밍했습니다.');
      }
    }

    // 2) admin_tab3_form.guide_text URL 앞뒤 공백 1칸 강제 보장
    if (a5.admin_tab3_form && typeof a5.admin_tab3_form.guide_text === 'string') {
      var origGuide = a5.admin_tab3_form.guide_text;
      var fixedGuide = v91EnsureFormGuideUrlSpacing(origGuide);
      if (fixedGuide !== origGuide) {
        a5.admin_tab3_form.guide_text = fixedGuide;
        recordRepair('FORM_GUIDE_URL_SPACING', 'admin_tab3_form.guide_text', '신청폼 안내문 내 URL 앞뒤 공백 1칸을 보정했습니다.');
      }
    }

    // 3) 탭 4(간격발송) & 탭 5(날짜발송) 슬롯·분기 전수 검사 및 자동 교정
    var repairSlotList = function (slots, scopeName) {
      if (!Array.isArray(slots)) return;
      slots.forEach(function (sl, sIdx) {
        if (!sl || typeof sl !== 'object') return;
        var slotPath = scopeName + '.slots[' + sIdx + ']';
        var branches = Array.isArray(sl.branches) ? sl.branches : [];
        var hasAdBranch = branches.some(function (b) { return b && V91_AD_TEMPLATE_TYPES.indexOf(b.template_type) !== -1; });

        // [규칙 1] 야간 발송 시간 가드 (08:00 ~ 20:30)
        if (hasAdBranch && sl.delay_type !== 'immediate') {
          if (scopeName === 'admin_tab4_interval' && sl.send_time) {
            var clampedInt = v91ClampAdTime(sl.send_time);
            if (clampedInt.repaired) {
              recordRepair('NIGHT_TIME_GUARD', slotPath + '.send_time', sl.send_time + ' -> ' + clampedInt.time + ' (08:00~20:30 주간 안전 시각 보정)');
              sl.send_time = clampedInt.time;
            }
          } else if (scopeName === 'admin_tab5_date' && sl.send_datetime) {
            var dtParts = String(sl.send_datetime).split(/\s+/);
            var datePart = dtParts[0] || '2027-01-20';
            var timePart = dtParts[1] || '10:00';
            var mins = v91ParseTimeMinutes(timePart);
            if (mins !== null && (mins < 480 || mins > 1230)) {
              if (sl.is_night_event_post) {
                // 야간 라이브 종료 직후 슬롯은 반드시 알림톡만 허용!
                branches.forEach(function (b, bi) {
                  if (b && V91_AD_TEMPLATE_TYPES.indexOf(b.template_type) !== -1) {
                    recordRepair('NIGHT_POST_EVENT_ALIMTALK', slotPath + '.branches[' + bi + '].template_type', b.template_type + ' -> public_alimtalk (야간 종료 직후 슬롯은 정보성 알림톡만 허용)');
                    b.template_type = 'public_alimtalk';
                    b.carousel_cards = [];
                  }
                });
              } else {
                var clampedDate = v91ClampAdTime(timePart);
                recordRepair('NIGHT_TIME_GUARD', slotPath + '.send_datetime', sl.send_datetime + ' -> ' + datePart + ' ' + clampedDate.time + ' (08:00~20:30 주간 안전 시각 보정)');
                sl.send_datetime = datePart + ' ' + clampedDate.time;
              }
            }
          }
        }

        // 각 분기별 템플릿·버튼·글자수·시트 대체문자열·알림톡 금지어 전수 교정
        branches.forEach(function (br, bIdx) {
          if (!br || typeof br !== 'object') return;
          var brPath = slotPath + '.branches[' + bIdx + ']';
          var tpl = v91MapLegacyTemplateToAdmin(br.template_type);
          br.template_type = tpl;
          if (!br.message || typeof br.message !== 'object') br.message = { title: '', body: '', image_url: null, prompt_ko: '', sheet_fallbacks: {}, buttons: [] };
          var msg = br.message;
          if (!msg.sheet_fallbacks || typeof msg.sheet_fallbacks !== 'object') msg.sheet_fallbacks = {};
          if (!Array.isArray(msg.buttons)) msg.buttons = [];

          // [규칙 2] 템플릿별 버튼 옵션 하드 제약
          msg.buttons.forEach(function (bt, bti) {
            if (!bt || typeof bt !== 'object') return;
            var origUrl = String(bt.url || '');
            var fixedUrl = v91NormalizeUrl(origUrl, 140);
            if (fixedUrl !== origUrl) {
              bt.url = fixedUrl;
              recordRepair('BUTTON_URL_NORM', brPath + '.message.buttons[' + bti + '].url', '버튼 URL을 http(s):// 및 140자 이내로 보정했습니다.');
            }
            if (bt.link_type === 'youtube_app' && tpl !== 'public_alimtalk' && tpl !== 'custom_alimtalk' && tpl !== 'free_friendtalk') {
              bt.link_type = 'web_link';
              recordRepair('YOUTUBE_APP_TEMPLATE_GUARD', brPath + '.message.buttons[' + bti + '].link_type', tpl + '에서는 youtube_app 불가 -> web_link 교정');
            }
            if (bt.link_type === 'kakao_coupon' && tpl !== 'free_friendtalk') {
              bt.link_type = 'web_link';
              recordRepair('KAKAO_COUPON_TEMPLATE_GUARD', brPath + '.message.buttons[' + bti + '].link_type', tpl + '에서는 kakao_coupon 불가 -> web_link 교정');
            }
            bt.button_actions = v91NormalizeActionsList(bt.button_actions || []);
          });

          // [규칙 3-A] 자유작성(free_friendtalk) 규격
          if (tpl === 'free_friendtalk') {
            var hasImg = !!(msg.image_url || (msg.prompt_ko && String(msg.prompt_ko).trim()));
            var maxBodyLen = hasImg ? 400 : 1000;
            var origBody = String(msg.body || '');
            if (Array.from(origBody).length > maxBodyLen) {
              msg.body = v91TrimChars(origBody, maxBodyLen);
              recordRepair('FRIENDTALK_BODY_LIMIT', brPath + '.message.body', '자유작성 본문을 ' + maxBodyLen + '자 이내로 트리밍했습니다.');
            }
            if (msg.buttons.length > 5) {
              msg.buttons = msg.buttons.slice(0, 5);
              recordRepair('FRIENDTALK_BUTTON_MAX5', brPath + '.message.buttons', '자유작성 버튼을 최대 5개로 제한했습니다.');
            }
          }

          // [규칙 3-B] 브랜드 캐러셀(brand_carousel) 규격: 2~6장, prompt_ko, header<=20 줄바꿈X, body<=180 줄바꿈<=10, 버튼 1~2개·<=8자·web_link
          if (tpl === 'brand_carousel') {
            var cards = Array.isArray(br.carousel_cards) ? br.carousel_cards : [];
            if (cards.length < 2) {
              var pool = (coreCtx.visual_assets && coreCtx.visual_assets.carousel_recycle_pool) || [];
              while (cards.length < 2) {
                cards.push(v91NormalizeCarouselCard({
                  header: brandName + ' 핵심 안내 ' + (cards.length + 1),
                  body: v91TrimChars(msg.body || '핵심 혜택과 실제 사례를 확인해 보세요.', 180),
                  buttons: [{ label: '자세히보기', link_type: 'web_link', url: V91_DEFAULT_FALLBACK_URL, button_actions: [] }]
                }, cards.length, brandName, pool));
              }
              recordRepair('CAROUSEL_MIN_2_CARDS', brPath + '.carousel_cards', '캐러셀 카드를 최소 2장으로 자동 보강했습니다.');
            }
            if (cards.length > 6) {
              cards = cards.slice(0, 6);
              recordRepair('CAROUSEL_MAX_6_CARDS', brPath + '.carousel_cards', '캐러셀 카드를 최대 6장으로 제한했습니다.');
            }
            if (!String(msg.panorama_prompt_ko || '').trim()) {
              var syncedPano = String(msg.prompt_ko || '').trim() || v91BuildCarouselPanoramaPromptKoV8(cards.length, brandName + ' ' + (msg.title || '맞춤 안내'));
              msg.panorama_prompt_ko = syncedPano;
              msg.prompt_ko = syncedPano;
            } else if (!String(msg.prompt_ko || '').trim()) {
              msg.prompt_ko = msg.panorama_prompt_ko;
            }
            br.carousel_cards = cards.map(function (card, ci) {
              var cPath = brPath + '.carousel_cards[' + ci + ']';
              card.card_index = ci + 1;
              card.prompt_ko = '';
              // header <= 20자 & 줄바꿈 제거
              var origHeader = String(card.header || '');
              var cleanHeader = v91TrimChars(origHeader.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim(), 20);
              if (!cleanHeader) cleanHeader = v91TrimChars(brandName + ' 안내 ' + (ci + 1), 20);
              if (cleanHeader !== origHeader) {
                card.header = cleanHeader;
                recordRepair('CAROUSEL_HEADER_20', cPath + '.header', '캐러셀 헤더 줄바꿈 제거 및 20자 이내 보정');
              }
              // body <= 180자 & 줄바꿈 <= 10회
              var origCBody = String(card.body || '');
              var fixedCBody = v91TrimChars(v91ClampLineBreaks(origCBody, 10), 180);
              if (fixedCBody !== origCBody) {
                card.body = fixedCBody;
                recordRepair('CAROUSEL_BODY_180', cPath + '.body', '캐러셀 본문 180자·줄바꿈 10회 이내 보정');
              }
              // 버튼 1~2개, label <= 8자, link_type === 'web_link' 고정
              var cBtns = Array.isArray(card.buttons) ? card.buttons.filter(Boolean) : [];
              if (!cBtns.length) {
                cBtns = [{ label: '자세히보기', link_type: 'web_link', url: V91_DEFAULT_FALLBACK_URL, button_actions: [] }];
                recordRepair('CAROUSEL_BTN_MIN1', cPath + '.buttons', '캐러셀 카드 기본 버튼 1개 추가');
              } else if (cBtns.length > 2) {
                cBtns = cBtns.slice(0, 2);
                recordRepair('CAROUSEL_BTN_MAX2', cPath + '.buttons', '캐러셀 카드 버튼 최대 2개 제한');
              }
              card.buttons = cBtns.map(function (cb, cbi) {
                var cbPath = cPath + '.buttons[' + cbi + ']';
                if (cb.link_type !== 'web_link') {
                  recordRepair('CAROUSEL_BTN_WEBLINK_ONLY', cbPath + '.link_type', cb.link_type + ' -> web_link (캐러셀 버튼은 web_link 고정)');
                  cb.link_type = 'web_link';
                }
                var origCbLbl = String(cb.label || '');
                var fixedCbLbl = v91TrimChars(origCbLbl, 8) || '자세히';
                if (fixedCbLbl !== origCbLbl) {
                  cb.label = fixedCbLbl;
                  recordRepair('CAROUSEL_BTN_LABEL_8', cbPath + '.label', '캐러셀 버튼명 8자 이내 보정');
                }
                cb.url = v91NormalizeUrl(cb.url, 140);
                cb.button_actions = v91NormalizeActionsList(cb.button_actions || []);
                return cb;
              });
              return card;
            });
          }

          // [V9.4 규칙 0] 이중 점 시트 변수(#{@my..고민유형} -> #{@my.고민유형}) 전수 정규화
          var normMsgTitle = v94NormalizeSheetVarTokensInText(msg.title || '');
          if (normMsgTitle !== String(msg.title || '')) {
            msg.title = normMsgTitle;
            recordRepair('SHEET_VAR_SINGLE_DOT', brPath + '.message.title', '시트 변수의 이중 점을 단일 점으로 정규화했습니다.');
          }
          var normMsgBody = v94NormalizeSheetVarTokensInText(msg.body || '');
          if (normMsgBody !== String(msg.body || '')) {
            msg.body = normMsgBody;
            recordRepair('SHEET_VAR_SINGLE_DOT', brPath + '.message.body', '시트 변수의 이중 점을 단일 점으로 정규화했습니다.');
          }
          if (br.alimtalk_paste_spec && typeof br.alimtalk_paste_spec === 'object') {
            if (br.alimtalk_paste_spec.raw_template_text) {
              br.alimtalk_paste_spec.raw_template_text = v94NormalizeSheetVarTokensInText(br.alimtalk_paste_spec.raw_template_text);
            }
            if (br.alimtalk_paste_spec.variable_map && typeof br.alimtalk_paste_spec.variable_map === 'object') {
              Object.keys(br.alimtalk_paste_spec.variable_map).forEach(function (vk) {
                br.alimtalk_paste_spec.variable_map[vk] = v94NormalizeSheetVarTokensInText(br.alimtalk_paste_spec.variable_map[vk]);
              });
            }
          }
          if (Array.isArray(br.carousel_cards)) {
            br.carousel_cards.forEach(function (c) {
              if (!c) return;
              if (c.header) c.header = v94NormalizeSheetVarTokensInText(c.header);
              if (c.body) c.body = v94NormalizeSheetVarTokensInText(c.body);
            });
          }
          var normalizedFbObj = {};
          Object.keys(msg.sheet_fallbacks).forEach(function (sk) {
            var cleanSk = v94NormalizeSheetField(sk);
            normalizedFbObj[cleanSk] = msg.sheet_fallbacks[sk];
          });
          msg.sheet_fallbacks = normalizedFbObj;

          // [규칙 4-A] 시트 치환 대체 문자열 (<= 20자) 자동 보충·트리밍
          var textsToScan = [msg.title, msg.body];
          if (br.alimtalk_paste_spec && br.alimtalk_paste_spec.raw_template_text) {
            textsToScan.push(br.alimtalk_paste_spec.raw_template_text);
          }
          if (br.alimtalk_paste_spec && br.alimtalk_paste_spec.variable_map) {
            Object.keys(br.alimtalk_paste_spec.variable_map).forEach(function (vk) {
              textsToScan.push(String(br.alimtalk_paste_spec.variable_map[vk] || ''));
            });
          }
          (br.carousel_cards || []).forEach(function (c) {
            textsToScan.push(c.header, c.body);
          });
          var foundSheetKeys = v91ExtractSheetVarKeys(textsToScan.join('\n'));
          foundSheetKeys.forEach(function (sk) {
            var cur = msg.sheet_fallbacks[sk];
            if (!cur || !String(cur).trim()) {
              msg.sheet_fallbacks[sk] = defaultFallbackText;
              recordRepair('SHEET_FALLBACK_FILL', brPath + '.message.sheet_fallbacks.' + sk, '누락된 시트 대체 문자열 자동 보충 (' + defaultFallbackText + ')');
            }
          });
          Object.keys(msg.sheet_fallbacks).forEach(function (sk) {
            var origFb = String(msg.sheet_fallbacks[sk] || '');
            var fixedFb = trimFallbackText20(origFb, defaultFallbackText);
            if (fixedFb !== origFb) {
              msg.sheet_fallbacks[sk] = fixedFb;
              recordRepair('SHEET_FALLBACK_20', brPath + '.message.sheet_fallbacks.' + sk, '시트 대체 문자열을 20자 이내로 보정했습니다.');
            }
          });

          // [규칙 4-B] 알림톡(public_alimtalk / custom_alimtalk) 광고성 금지어 정보성 정화
          if (tpl === 'public_alimtalk' || tpl === 'custom_alimtalk') {
            var origATitle = String(msg.title || '');
            var cleanATitle = v91SanitizeAlimtalkText(origATitle, brandName);
            if (cleanATitle !== origATitle) {
              msg.title = cleanATitle;
              recordRepair('ALIMTALK_INFO_TITLE', brPath + '.message.title', '알림톡 제목의 광고성 표현을 정보성 문구로 정화했습니다.');
            }
            var origABody = String(msg.body || '');
            var cleanABody = v91SanitizeAlimtalkText(origABody, brandName);
            if (cleanABody !== origABody) {
              msg.body = cleanABody;
              recordRepair('ALIMTALK_INFO_BODY', brPath + '.message.body', '알림톡 본문의 광고성 표현을 정보성 문구로 정화했습니다.');
            }
            msg.buttons.forEach(function (bt, bti) {
              var origBLbl = String(bt.label || '');
              var cleanBLbl = v91TrimChars(v91SanitizeAlimtalkText(origBLbl, '안내 확인'), 14) || '상세 안내 확인';
              if (cleanBLbl !== origBLbl) {
                bt.label = cleanBLbl;
                recordRepair('ALIMTALK_INFO_BTN', brPath + '.message.buttons[' + bti + '].label', '알림톡 버튼의 광고성 표현을 정보성 문구로 정화했습니다.');
              }
            });
          }
        });
      });
    };

    if (a5.admin_tab4_interval) repairSlotList(a5.admin_tab4_interval.slots, 'admin_tab4_interval');
    if (a5.admin_tab5_date) repairSlotList(a5.admin_tab5_date.slots, 'admin_tab5_date');

    // [Stage 5] 탭 4(간격발송) + 탭 5(날짜발송) 합산 최대 15개 시리즈 하드 캡 강제
    if (typeof CONSULT.enforceMaxSeriesSlots15 === 'function') {
      var capRes = CONSULT.enforceMaxSeriesSlots15(a5);
      if (capRes && capRes.capped) {
        recordRepair('SERIES_MAX_15_CAP', 'admin_5tabs', '기본 자동화 시리즈 최대 15개 상한에 맞춰 ' + capRes.removed + '개 초과 슬롯을 정리했습니다.');
        data.series_cap_notice = V106_SERIES_CAP_NOTICE;
      }
    }

    // 전역 금지어 정화 + 레거시 미러링 갱신
    data = sanitizeObject(data);
    CONSULT.syncAdmin5TabsWithLegacyPayload(data, { direction: 'admin_to_legacy' });
    if (isBareAdmin5 && data.admin_5tabs) {
      data.admin_tab1_basic = data.admin_5tabs.admin_tab1_basic;
      data.admin_tab2_content = data.admin_5tabs.admin_tab2_content;
      data.admin_tab3_form = data.admin_5tabs.admin_tab3_form;
      data.admin_tab4_interval = data.admin_5tabs.admin_tab4_interval;
      data.admin_tab5_date = data.admin_5tabs.admin_tab5_date;
    }
    var report = {
      passed: true,
      repair_count: repairs.length,
      repairs: repairs
    };
    data.compliance_report = report;
    if (!data.meta || typeof data.meta !== 'object') data.meta = {};
    data.meta.compliance_report = report;
    return data;
  };

  /* ── [과제 3] 4대 트랙 고전환 메시지 아키텍처 결정론적 빌더 ── */
  CONSULT.buildDeterministicHighConvertingSeriesFallback = function (coreCtxInput, ctx) {
    ctx = ctx || {};
    var coreCtx = CONSULT.normalizeCampaignCoreContext(coreCtxInput || ctx.campaignCoreContext || {});
    var brandName = sanitizeText(
      ctx.brandName ||
      (ctx.partner && (ctx.partner.businessName || ctx.partner.channel_name)) ||
      (coreCtx.core_offer && coreCtx.core_offer.name) ||
      '맞춤 브랜드'
    ).trim() || '맞춤 브랜드';

    var track = coreCtx.track_type || 'consult_visit';
    var leadMagnet = sanitizeText(coreCtx.lead_magnet || '무료 핵심 가이드').trim();
    var offerName = sanitizeText((coreCtx.core_offer && coreCtx.core_offer.name) || (brandName + ' 본 프로그램')).trim();
    var offerPrice = sanitizeText((coreCtx.core_offer && coreCtx.core_offer.price_band) || '맞춤 견적').trim();
    var priceTier = (coreCtx.core_offer && coreCtx.core_offer.price_tier) || v94ResolveOfferPriceTier(offerPrice, track);
    var isFreeParticipation = (priceTier === 'free_participation');
    var isLowTicket = (priceTier === 'low_ticket_1_10m');
    var qq = coreCtx.qualifying_question || CONSULT.recommendQualifyingQuestion(coreCtx);
    var sheetField = v94NormalizeSheetField(qq.sheet_field || 'my.고민유형');
    var sheetVar = '#{@' + sheetField + '}';
    var sheetFb = trimFallbackText20(qq.fallback_text, '맞춤 안내');
    var fbMap = {};
    fbMap[sheetField] = sheetFb;

    var obj1 = sanitizeText((coreCtx.objections_top2 && coreCtx.objections_top2[0]) || (isFreeParticipation ? '처음 참여해도 어색하지 않을지 걱정돼요' : '비용 대비 확실한 효과가 나올지 고민돼요'));
    var obj2 = sanitizeText((coreCtx.objections_top2 && coreCtx.objections_top2[1]) || '시간이 부족해서 끝까지 따라갈 수 있을지 걱정돼요');
    var closingLabel = sanitizeText((coreCtx.closing_trigger && coreCtx.closing_trigger.label) || (isFreeParticipation ? '현장 참석 및 지인 초대 안내' : '72시간 한정 특전'));
    if (isFreeParticipation) {
      closingLabel = closingLabel.replace(/72시간\s*얼리버드\s*특가|얼리버드\s*특가|유료\s*결제|특별\s*할인/g, '현장 참석 및 지인 공유 안내');
    }
    var closingNote = sanitizeText((coreCtx.closing_trigger && coreCtx.closing_trigger.deadline_note) || (isFreeParticipation ? '행사·모임 시작 전 지인과 함께 참여해 주세요' : '마감 전 신청 시 적용'));
    if (isFreeParticipation) {
      closingNote = closingNote.replace(/얼리버드\s*특가\s*적용|유료\s*결제|할인\s*적용/g, '지인 공유 및 현장 참여 안내');
    }
    var tags = coreCtx.standard_tags || DEFAULT_STANDARD_TAGS;

    var trustList = Array.isArray(coreCtx.trust_assets) ? coreCtx.trust_assets : [];
    var ytAsset = trustList.find(function (t) { return t && t.type === 'youtube'; }) || null;
    var blogAsset = trustList.find(function (t) { return t && t.type === 'review_blog'; }) || null;
    var couponAsset = trustList.find(function (t) { return t && t.type === 'kakao_coupon'; }) || null;
    var chatAsset = trustList.find(function (t) { return t && t.type === 'chat_consult'; }) || null;

    var ytUrl = v91NormalizeUrl((ytAsset && ytAsset.url) || 'https://www.youtube.com/watch?v=gomawartalk', 140);
    var blogUrl = v91NormalizeUrl((blogAsset && blogAsset.url) || 'https://gomawartalk.com/reviews', 140);
    var couponUrl = v91NormalizeUrl((couponAsset && couponAsset.url) || 'https://gomawartalk.com/coupon', 140);
    var chatUrl = v91NormalizeUrl((chatAsset && chatAsset.url) || 'https://gomawartalk.com/consult', 140);
    var mainUrl = V91_DEFAULT_FALLBACK_URL;

    var pool = (coreCtx.visual_assets && Array.isArray(coreCtx.visual_assets.carousel_recycle_pool))
      ? coreCtx.visual_assets.carousel_recycle_pool
      : [];
    var poolImg = function (idx) { return (pool[idx] && pool[idx].data_url) ? pool[idx].data_url : null; };

    var mkRule = function (key, op) { return { source: 'tag', key: key, op: op || 'includes' }; };
    var mkOrGroup = function (tagKeys) {
      return {
        source: 'group',
        key: 'OR',
        op: 'includes',
        value: tagKeys.join('|'),
        rules: tagKeys.map(function (tk) { return mkRule(tk, 'includes'); })
      };
    };

    var buildOfferCarouselCards = function (contextLabel, btnTagName) {
      var act = btnTagName ? [{ target: 'tag', mode: 'attach', tag_name: btnTagName }] : [];
      if (isFreeParticipation) {
        return [
          {
            card_index: 1,
            image_url: poolImg(0),
            prompt_ko: '',
            header: v91TrimChars(contextLabel + ' 핵심 요약', 20),
            body: v91TrimChars(sheetVar + ' 관심 포인트와 ' + offerName + ' 참여 핵심 내용을 한눈에 정리했습니다.', 180),
            buttons: [{ label: '핵심요약', link_type: 'web_link', url: mainUrl, button_actions: act }]
          },
          {
            card_index: 2,
            image_url: poolImg(1),
            prompt_ko: '',
            header: v91TrimChars(offerName + ' 안내', 20),
            body: v91TrimChars('처음 참여하시는 분도 편하게 함께하실 수 있도록 ' + offerName + ' 상세 일정과 준비 사항을 안내해 드립니다.', 180),
            buttons: [{ label: '참여안내', link_type: 'web_link', url: mainUrl, button_actions: act }]
          },
          {
            card_index: 3,
            image_url: poolImg(2),
            prompt_ko: '',
            header: '참여자 현장 분위기',
            body: v91TrimChars('함께 참여하신 분들의 생생한 현장 후기와 주요 하이라이트를 확인해 보세요.', 180),
            buttons: [{ label: '현장후기', link_type: 'web_link', url: blogUrl, button_actions: act }]
          },
          {
            card_index: 4,
            image_url: poolImg(0),
            prompt_ko: '',
            header: '지인과 함께 참여하기',
            body: v91TrimChars('주변에 함께하면 좋은 지인·동료에게 이 안내를 공유하고 같이 참여해 보세요.', 180),
            buttons: [{ label: '지인공유', link_type: 'web_link', url: mainUrl, button_actions: act }]
          }
        ];
      }
      return [
        {
          card_index: 1,
          image_url: poolImg(0),
          prompt_ko: '',
          header: v91TrimChars(contextLabel + ' 핵심 요약', 20),
          body: v91TrimChars(sheetVar + ' 고민 해결을 위한 3가지 핵심 기준과 바로 적용할 실전 포인트를 정리했습니다.', 180),
          buttons: [{ label: '핵심요약', link_type: 'web_link', url: mainUrl, button_actions: act }]
        },
        {
          card_index: 2,
          image_url: poolImg(1),
          prompt_ko: '',
          header: v91TrimChars(offerName, 20),
          body: v91TrimChars(offerName + ' (' + offerPrice + ') 핵심 커리큘럼과 1:1 전담 케어 구성을 확인해 보세요.', 180),
          buttons: [{ label: '구성보기', link_type: 'web_link', url: mainUrl, button_actions: act }]
        },
        {
          card_index: 3,
          image_url: poolImg(2),
          prompt_ko: '',
          header: '실제 고객 해결 사례',
          body: v91TrimChars('비슷한 고민을 가졌던 분들이 ' + brandName + '과 함께 문제를 해결한 실제 변화 기록입니다.', 180),
          buttons: [{ label: '후기확인', link_type: 'web_link', url: blogUrl, button_actions: act }]
        },
        {
          card_index: 4,
          image_url: poolImg(0),
          prompt_ko: '',
          header: v91TrimChars(closingLabel, 20),
          body: v91TrimChars(closingNote + ' · 지금 신청 시 우선 안내 및 한정 혜택을 함께 받아보실 수 있습니다.', 180),
          buttons: [{ label: '혜택신청', link_type: 'web_link', url: chatUrl, button_actions: act }]
        }
      ];
    };

    var adminTab4 = { enabled: true, exclude_weekdays: [], slots: [] };
    var adminTab5 = { enabled: false, slots: [] };

    if (track === 'webinar_event') {
      // ── 트랙 1: 일정 지정 라이브·설명회형 ──
      var evDt = coreCtx.event_datetime || normalizeEventDatetime('', 'webinar_event');
      var dtD3 = v91ShiftDatetime(evDt, -3, { overrideTime: '10:00' });
      var dtD1 = v91ShiftDatetime(evDt, -1, { overrideTime: '19:00' });
      var dt1h = v91ShiftDatetime(evDt, 0, { deltaMinutes: -60 });
      var dt5m = v91ShiftDatetime(evDt, 0, { deltaMinutes: -5 });
      var dtNightPost = v91ShiftDatetime(evDt, 0, { deltaMinutes: 90 }); // 예: 20:00 시작 -> 21:30 종료 직후 야간
      var dtNextMorning = v91ShiftDatetime(evDt, 1, { overrideTime: '09:00' });
      var dtCloseD1 = v91ShiftDatetime(evDt, 2, { overrideTime: '14:00' });
      var dtClose3h = v91ShiftDatetime(evDt, 3, { overrideTime: '18:00' });

      // 탭 4: 1번 바로 즉시 (알림톡)
      adminTab4.slots = [{
        slot_index: 1,
        timing_base: 'after_apply',
        delay_type: 'immediate',
        label: '바로 즉시',
        ignore_exclude_weekdays: true,
        days_after: 0,
        send_time: '',
        branches: [{
          priority: 1,
          condition: { type: 'all', operator: 'AND', rules: [] },
          template_type: 'public_alimtalk',
          alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
          message: {
            title: brandName + ' 라이브·설명회 신청 완료',
            body: '#{이름}님, ' + brandName + ' 일정(' + evDt + ') 신청이 정상 완료되었습니다.\n선택하신 ' + sheetVar + ' 관련 핵심 사전 안내를 아래 버튼에서 먼저 확인해 주세요.',
            image_url: null,
            prompt_ko: '',
            sheet_fallbacks: v91DeepClone(fbMap),
            buttons: [{
              label: '사전 안내 확인하기',
              link_type: 'web_link',
              url: mainUrl,
              button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.interest }]
            }],
            unsubscribe_footer_btn: false
          },
          intent_badge: '🎯 일정 각인 + 사전 안내 클릭 시 [' + tags.interest + '] 자동 태깅'
        }]
      }];

      // 탭 5: 전반전(4통) + 후반전(종료 후 72시간 4통)
      adminTab5.enabled = true;
      adminTab5.slots = [
        // 전반전 1: D-3
        {
          slot_index: 1,
          send_datetime: dtD3,
          label: 'D-3 핵심 기준 미리보기',
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: 'D-3 라이브 핵심 기준 미리보기',
              body: '#{이름}님, 3일 뒤(' + evDt + ') 진행되는 ' + brandName + ' 라이브에서 ' + sheetVar + ' 핵심 기준을 공개합니다.\n참석 전 미리 살펴보실 핵심 포인트를 안내드립니다.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: v91DeepClone(fbMap),
              buttons: [{
                label: ytAsset ? '유튜브 미리보기' : '핵심 기준 보기',
                link_type: ytAsset ? 'youtube_app' : 'web_link',
                url: ytAsset ? ytUrl : mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.interest }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '✨ D-3 기대감 점화 및 노쇼 방지 미리보기'
          }]
        },
        // 전반전 2: D-1
        {
          slot_index: 2,
          send_datetime: dtD1,
          label: 'D-1 실시간 참석 안내',
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: '내일 ' + brandName + ' 라이브 일정 안내',
              body: '#{이름}님, 내일(' + evDt + ') 라이브가 진행됩니다.\n실시간 참석자께는 ' + leadMagnet + ' 자료와 Q&A 세션을 안내해 드리오니 일정을 꼭 체크해 주세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: v91DeepClone(fbMap),
              buttons: [{ label: '일정 및 준비물 확인', link_type: 'web_link', url: mainUrl, button_actions: [] }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '🔔 D-1 실시간 참석자 전용 자료 예고'
          }]
        },
        // 전반전 3: 당일 1시간 전 (라이브입장 태깅)
        {
          slot_index: 3,
          send_datetime: dt1h,
          label: '당일 1시간 전 입장 링크',
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: '1시간 뒤 라이브 시작 안내',
              body: '#{이름}님, 1시간 뒤(' + evDt + ') ' + brandName + ' 라이브가 시작됩니다.\n아래 입장 버튼을 눌러 접속 환경을 미리 확인해 주세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{
                label: '라이브 입장하기',
                link_type: ytAsset ? 'youtube_app' : 'web_link',
                url: ytAsset ? ytUrl : mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.attendance }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '⚡ 1시간 전 알림 · 입장 클릭 시 [' + tags.attendance + '] 자동 출석체크'
          }]
        },
        // 전반전 4: 당일 5분 전 (라이브입장 태깅)
        {
          slot_index: 4,
          send_datetime: dt5m,
          label: '당일 5분 전 즉시 입장',
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: '5분 뒤 라이브 입장 안내',
              body: '#{이름}님, 잠시 후 5분 뒤 라이브가 시작됩니다.\n지금 바로 아래 버튼으로 입장해 주세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{
                label: '지금 바로 입장',
                link_type: ytAsset ? 'youtube_app' : 'web_link',
                url: ytAsset ? ytUrl : mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.attendance }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '🚀 5분 전 직행 입장 · 클릭 시 [' + tags.attendance + '] 자동 태깅'
          }]
        },
        // 후반전 1: 야간 라이브 종료 직후 (반드시 정보성 알림톡 + 라이브입장 포함 단독)
        {
          slot_index: 5,
          send_datetime: dtNightPost,
          label: '라이브 종료 직후 참석자 약속 자료 (야간 알림톡)',
          is_night_event_post: true,
          branches: [{
            priority: 1,
            condition: {
              type: 'filter',
              operator: 'AND',
              rules: [mkRule(tags.attendance, 'includes')]
            },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: '라이브 참석 감사 및 약속 자료 전달',
              body: '#{이름}님, 오늘 ' + brandName + ' 라이브에 끝까지 함께해 주셔서 감사합니다.\n방송 중 안내드린 ' + leadMagnet + ' 자료를 아래 버튼으로 바로 받아보실 수 있습니다.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{
                label: '약속 자료 받기',
                link_type: 'web_link',
                url: mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.hot_lead }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '🌙 야간 안전 알림톡 · [' + tags.attendance + '] 참석자 단독 발송 (미참석자 제외)'
          }]
        },
        // 후반전 2: 익일 09:00 (뜰채 2갈래: 1순위 브랜드 캐러셀 vs 2순위 미참석 다시보기 알림톡)
        {
          slot_index: 6,
          send_datetime: dtNextMorning,
          label: '익일 오전 09:00 참석·미참석 뜰채 분기',
          branches: [
            {
              priority: 1,
              condition: {
                type: 'filter',
                operator: 'AND',
                rules: [mkRule(tags.attendance, 'includes'), mkRule(tags.paid_exclude, 'not_includes')]
              },
              template_type: 'brand_carousel',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: brandName + ' 72시간 특별 제안',
                body: '#{이름}님, 어제 라이브에서 확인하신 ' + sheetVar + ' 해결 로드맵과 ' + offerName + ' 72시간 특전을 카드로 정리했습니다.',
                image_url: poolImg(0),
                prompt_ko: v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' 72시간 특별 제안'),
                panorama_prompt_ko: v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' 72시간 특별 제안'),
                sheet_fallbacks: v91DeepClone(fbMap),
                buttons: [],
                unsubscribe_footer_btn: false
              },
              carousel_cards: buildOfferCarouselCards('라이브 72시간 특전', tags.hot_lead),
              intent_badge: '🔥 [' + tags.attendance + '] 미결제자 전용 4장 클로징 캐러셀 + [' + tags.hot_lead + '] 태깅'
            },
            {
              priority: 2,
              condition: {
                type: 'remaining_all',
                operator: 'AND',
                rules: [mkRule(tags.paid_exclude, 'not_includes')]
              },
              template_type: 'public_alimtalk',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: '어제 라이브 핵심 요약 · 한정 다시보기 안내',
                body: '#{이름}님, 어제 일정으로 라이브 참석이 어려우셨나요?\n신청하신 ' + sheetVar + ' 핵심 요약본과 한정 다시보기 링크를 안내해 드립니다.',
                image_url: null,
                prompt_ko: '',
                sheet_fallbacks: v91DeepClone(fbMap),
                buttons: [{
                  label: '핵심 요약·다시보기',
                  link_type: ytAsset ? 'youtube_app' : 'web_link',
                  url: ytAsset ? ytUrl : mainUrl,
                  button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.revival }]
                }],
                unsubscribe_footer_btn: false
              },
              intent_badge: '♻️ 미참석자 구제 알림톡 · 클릭 시 [' + tags.revival + '] 관심자 부활 선별'
            }
          ]
        },
        // 후반전 3: 마감 D-1 주간 (1순위 고관심 vs 2순위 참석OR다시보기 반론 해소)
        {
          slot_index: 7,
          send_datetime: dtCloseD1,
          label: '마감 D-1 주간 뜰채 분기 (고관심 vs 반론 제거)',
          branches: [
            {
              priority: 1,
              condition: {
                type: 'filter',
                operator: 'AND',
                rules: [mkRule(tags.hot_lead, 'includes'), mkRule(tags.paid_exclude, 'not_includes')]
              },
              template_type: couponAsset ? 'free_friendtalk' : 'public_alimtalk',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: offerName + ' 마지막 궁금증 1:1 안내',
                body: '#{이름}님, ' + offerName + ' 내용을 꼼꼼히 살펴봐 주셨네요!\n결정 전 마지막으로 궁금하신 부분이나 ' + (couponAsset ? '전용 쿠폰 혜택 적용' : '진행 일정 조율') + '을 1:1로 도와드릴게요.',
                image_url: couponAsset ? poolImg(0) : null,
                prompt_ko: couponAsset ? v91BuildFriendtalkPromptKoV8(offerName + ' 전용 쿠폰 혜택') : '',
                sheet_fallbacks: {},
                buttons: [
                  couponAsset
                    ? { label: '전용 쿠폰 받기', link_type: 'kakao_coupon', url: couponUrl, button_actions: [] }
                    : { label: '1:1 맞춤 문의하기', link_type: 'web_link', url: chatUrl, button_actions: [] }
                ],
                unsubscribe_footer_btn: false
              },
              intent_badge: '🎯 [' + tags.hot_lead + '] 미결제자 전용 막판 망설임 해소'
            },
            {
              priority: 2,
              condition: {
                type: 'filter',
                operator: 'AND',
                rules: [
                  mkOrGroup([tags.attendance, tags.revival]),
                  mkRule(tags.hot_lead, 'not_includes'),
                  mkRule(tags.paid_exclude, 'not_includes')
                ]
              },
              template_type: 'public_alimtalk',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: '가장 많이 묻는 2가지 질문 답변 안내',
                body: '#{이름}님, 많은 분들이 신청 전 아래 2가지를 가장 고민하십니다.\n1) ' + obj1 + '\n2) ' + obj2 + '\n실제 사례 기준으로 명쾌하게 정리한 답변을 확인해 보세요.',
                image_url: null,
                prompt_ko: '',
                sheet_fallbacks: {},
                buttons: [{
                  label: '답변·사례 확인하기',
                  link_type: 'web_link',
                  url: blogUrl,
                  button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.hot_lead }]
                }],
                unsubscribe_footer_btn: false
              },
              intent_badge: '🛡️ 참석·다시보기 관심자 반론 TOP 2 제거 (무관심자 자동 제외)'
            }
          ]
        },
        // 후반전 4: 마감 3시간 전 (주간 안전 시각, 살아있는 관심자 한정 + M형 옵션)
        {
          slot_index: 8,
          send_datetime: dtClose3h,
          label: '마감 3시간 전 최종 카운트다운',
          branches: [
            {
              priority: 1,
              condition: {
                type: 'filter',
                operator: 'AND',
                rules: [
                  mkOrGroup([tags.attendance, tags.revival]),
                  mkRule(tags.paid_exclude, 'not_includes')
                ]
              },
              template_type: 'public_alimtalk',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: offerName + ' 마감 3시간 전 안내',
                body: '#{이름}님, 안내드린 ' + offerName + ' 신청 접수가 3시간 뒤 마감됩니다.\n' + sheetVar + ' 해결을 이번 기회에 시작하실 분들은 아래 링크에서 최종 일정을 확인해 주세요.',
                image_url: null,
                prompt_ko: '',
                sheet_fallbacks: v91DeepClone(fbMap),
                buttons: [{ label: '마감 전 최종 확인', link_type: 'web_link', url: chatUrl, button_actions: [] }],
                unsubscribe_footer_btn: true
              },
              intent_badge: '⏰ (' + tags.attendance + ' OR ' + tags.revival + ') 미결제자 최종 마감 알림'
            },
            {
              priority: 2,
              condition: {
                type: 'filter',
                operator: 'AND',
                rules: [
                  mkOrGroup([tags.attendance, tags.revival]),
                  mkRule(tags.paid_exclude, 'not_includes'),
                  mkRule('수신동의', 'includes')
                ]
              },
              template_type: 'brand_m_type',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: offerName + ' 마감 임박 안내',
                body: '#{이름}님, ' + closingLabel + ' 접수가 곧 종료됩니다. 마케팅 수신동의 고객님께 마지막 신청 링크를 전해드립니다.',
                image_url: poolImg(0),
                prompt_ko: v91BuildFriendtalkPromptKoV8(offerName + ' 마감 임박 안내'),
                sheet_fallbacks: {},
                buttons: [{ label: '지금 신청하기', link_type: 'web_link', url: chatUrl, button_actions: [] }],
                unsubscribe_footer_btn: true
              },
              intent_badge: '📣 채널 미추가 수신동의 고객 회수용 브랜드 M형 선택 슬롯'
            }
          ]
        }
      ];
    } else if (track === 'consult_visit' && isFreeParticipation) {
      // ── V9.4 무료·참여/모집 (상시 참여·현장 안내·지인 공유 4통) ──
      adminTab4.slots = [
        {
          slot_index: 1,
          timing_base: 'after_apply',
          delay_type: 'immediate',
          label: '바로 즉시',
          ignore_exclude_weekdays: true,
          days_after: 0,
          send_time: '',
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: brandName + ' 참여 신청 완료 및 핵심 안내',
              body: '#{이름}님, ' + brandName + ' ' + offerName + ' 신청이 정상 접수되었습니다.\n요청하신 ' + leadMagnet + ' 내용과 참여 방법을 아래 버튼에서 바로 확인해 주세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{
                label: '참여 안내 확인',
                link_type: 'web_link',
                url: mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.visit_intent }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '🎯 신청 즉시 참여 안내 전달 + 클릭 시 [' + tags.visit_intent + '] 자동 태깅'
          }]
        },
        {
          slot_index: 2,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 1,
          send_time: '10:00',
          label: '바로 앞 메시지로부터 1일 뒤 10:00',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: sheetVar + ' 맞춤 참여 준비 가이드',
              body: '#{이름}님, 신청 시 선택해 주신 [' + sheetVar + '] 관심사에 맞춰 ' + offerName + ' 참여 전 확인하시면 좋은 핵심 안내를 정리했습니다.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: v91DeepClone(fbMap),
              buttons: [{
                label: ytAsset ? '유튜브 안내 보기' : '참여 가이드 보기',
                link_type: ytAsset ? 'youtube_app' : 'web_link',
                url: ytAsset ? ytUrl : mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.interest }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '💬 [' + sheetVar + '] 맞춤 참여 준비 안내로 참석률 극대화'
          }]
        },
        {
          slot_index: 3,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 1,
          send_time: '11:00',
          label: '바로 앞 메시지로부터 1일 뒤 11:00',
          ignore_exclude_weekdays: false,
          branches: [
            {
              priority: 1,
              condition: { type: 'filter', operator: 'AND', rules: [mkOrGroup([tags.visit_intent, tags.interest])] },
              template_type: 'brand_carousel',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: offerName + ' 현장 안내 & 지인 공유',
                body: '#{이름}님, ' + offerName + ' 현장 분위기·상세 안내와 지인과 함께 참여하는 방법을 카드로 정리했습니다.',
                image_url: poolImg(0),
                prompt_ko: v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' ' + offerName + ' 현장 참여·지인 공유'),
                panorama_prompt_ko: v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' ' + offerName + ' 현장 참여·지인 공유'),
                sheet_fallbacks: v91DeepClone(fbMap),
                buttons: [],
                unsubscribe_footer_btn: false
              },
              carousel_cards: buildOfferCarouselCards(offerName, tags.hot_lead),
              intent_badge: '🔥 관심 참여자 전용 현장 안내·지인 공유 카드'
            },
            {
              priority: 2,
              condition: { type: 'remaining_all', operator: 'AND', rules: [] },
              template_type: 'public_alimtalk',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: offerName + ' 참여 전 자주 묻는 질문',
                body: '#{이름}님, 참여 전 많이 궁금해하시는 2가지를 정리했습니다.\n1) ' + obj1 + '\n2) ' + obj2 + '\n부담 없이 확인하시고 편하게 참여해 주세요.',
                image_url: null,
                prompt_ko: '',
                sheet_fallbacks: {},
                buttons: [{ label: '참여 안내 보기', link_type: 'web_link', url: chatUrl, button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.visit_intent }] }],
                unsubscribe_footer_btn: false
              },
              intent_badge: '🛡️ 미확인 신청자 부담 완화 및 참석 유도 안내'
            }
          ]
        },
        {
          slot_index: 4,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 2,
          send_time: '14:00',
          label: '바로 앞 메시지로부터 2일 뒤 14:00',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: offerName + ' 지인 공유 및 참여 확인 안내',
              body: '#{이름}님, ' + brandName + ' ' + offerName + ' 소식을 주변 지인·동료와 함께 나누고 싶으시다면 아래 안내 링크를 편하게 공유해 주세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{ label: '참여 링크 공유하기', link_type: 'web_link', url: mainUrl, button_actions: [] }],
              unsubscribe_footer_btn: true
            },
            intent_badge: '🤝 지인 공유 확산 및 참여 확정 리마인드'
          }]
        }
      ];
    } else if ((track === 'consult_visit' || track === 'direct_offer') && isLowTicket) {
      // ── V9.4 1~10만 원대 저저항 경쾌 전환 구조 (3~4통: 핵심 가치 확인 -> 활용 예시 -> 가벼운 혜택/쿠폰 클로징) ──
      adminTab4.slots = [
        {
          slot_index: 1,
          timing_base: 'after_apply',
          delay_type: 'immediate',
          label: '바로 즉시',
          ignore_exclude_weekdays: true,
          days_after: 0,
          send_time: '',
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: brandName + ' ' + leadMagnet + ' 도착',
              body: '#{이름}님, 신청하신 ' + leadMagnet + ' 안내를 바로 보내드립니다.\n핵심 가치와 사용법을 1분 만에 확인해 보세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{
                label: '핵심 가치 확인',
                link_type: 'web_link',
                url: mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.interest }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '⚡ 1~10만 원대 저저항 1통 · 핵심 가치 즉시 확인'
          }]
        },
        {
          slot_index: 2,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 1,
          send_time: '10:30',
          label: '바로 앞 메시지로부터 1일 뒤 10:30',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: offerName + ' 실제 활용 예시 안내',
              body: '#{이름}님, [' + sheetVar + '] 상황에서 ' + offerName + '을 실제로 어떻게 활용하시는지 생생한 예시와 후기를 가볍게 정리해 드립니다.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: v91DeepClone(fbMap),
              buttons: [{
                label: ytAsset ? '활용 영상 보기' : '활용 예시 보기',
                link_type: ytAsset ? 'youtube_app' : 'web_link',
                url: ytAsset ? ytUrl : blogUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.hot_lead }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '✨ 2통 · 부담 없는 활용 예시와 후기 공유'
          }]
        },
        {
          slot_index: 3,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 2,
          send_time: '11:00',
          label: '바로 앞 메시지로부터 2일 뒤 11:00',
          ignore_exclude_weekdays: false,
          branches: [
            {
              priority: 1,
              condition: {
                type: 'filter',
                operator: 'AND',
                rules: [mkOrGroup([tags.interest, tags.hot_lead]), mkRule(tags.paid_exclude, 'not_includes')]
              },
              template_type: couponAsset ? 'free_friendtalk' : 'brand_carousel',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: offerName + ' 가벼운 첫 시작 혜택',
                body: '#{이름}님! ' + offerName + ' (' + offerPrice + ')을 부담 없이 시작하실 수 있도록 ' + closingLabel + ' 혜택을 챙겨드렸어요.',
                image_url: poolImg(0),
                prompt_ko: couponAsset
                  ? v91BuildFriendtalkPromptKoV8(offerName + ' 첫 시작 혜택')
                  : v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' ' + offerName + ' 혜택'),
                panorama_prompt_ko: couponAsset
                  ? ''
                  : v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' ' + offerName + ' 혜택'),
                sheet_fallbacks: v91DeepClone(fbMap),
                buttons: couponAsset
                  ? [{ label: '혜택 쿠폰 받기', link_type: 'kakao_coupon', url: couponUrl, button_actions: [] }]
                  : [{ label: '혜택 확인하기', link_type: 'web_link', url: mainUrl, button_actions: [] }],
                unsubscribe_footer_btn: true
              },
              carousel_cards: couponAsset ? [] : buildOfferCarouselCards(offerName + ' 혜택', tags.hot_lead),
              intent_badge: '🎁 3통 · 1~10만 원대 가벼운 혜택/쿠폰 저저항 클로징'
            },
            {
              priority: 2,
              condition: {
                type: 'remaining_all',
                operator: 'AND',
                rules: [mkRule(tags.paid_exclude, 'not_includes')]
              },
              template_type: 'public_alimtalk',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: offerName + ' 간단 확인 안내',
                body: '#{이름}님, ' + offerName + ' 선택 전 궁금하신 점(' + obj1 + ')을 짧게 정리해 두었습니다. 편하실 때 가볍게 확인해 보세요.',
                image_url: null,
                prompt_ko: '',
                sheet_fallbacks: {},
                buttons: [{ label: '간단 안내 보기', link_type: 'web_link', url: mainUrl, button_actions: [] }],
                unsubscribe_footer_btn: true
              },
              intent_badge: '💬 미확인 신청자 가벼운 Q&A 안내'
            }
          ]
        }
      ];
      if (track === 'consult_visit') {
        adminTab4.slots.push({
          slot_index: 4,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 2,
          send_time: '14:00',
          label: '바로 앞 메시지로부터 2일 뒤 14:00',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: {
              type: 'filter',
              operator: 'AND',
              rules: [mkOrGroup([tags.interest, tags.hot_lead]), mkRule(tags.paid_exclude, 'not_includes')]
            },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: offerName + ' 1:1 가벼운 문의 안내',
              body: '#{이름}님, ' + offerName + ' 이용 전 궁금한 점이 있으시면 카톡으로 짧게 물어보셔도 바로 안내해 드립니다.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{ label: '가볍게 문의하기', link_type: 'web_link', url: chatUrl, button_actions: [] }],
              unsubscribe_footer_btn: true
            },
            intent_badge: '🤝 4통 · 저저항 1:1 문의 연결 마무리'
          }]
        });
      }
    } else if (track === 'consult_visit') {
      // ── 트랙 2: 상시 1:1·방문 상담형 (간격발송 5통 + 오프라인 누수 방지 안전망) ──
      adminTab4.slots = [
        {
          slot_index: 1,
          timing_base: 'after_apply',
          delay_type: 'immediate',
          label: '바로 즉시',
          ignore_exclude_weekdays: true,
          days_after: 0,
          send_time: '',
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: brandName + ' 무료 진단·안내 접수 완료',
              body: '#{이름}님, ' + brandName + ' 신청이 정상 접수되었습니다.\n요청하신 ' + leadMagnet + ' 자료와 함께 방문·상담 전 체크포인트를 보내드립니다.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{
                label: '상담 일정 확인',
                link_type: 'web_link',
                url: chatUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.visit_intent }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '🎯 클릭 시 [' + tags.visit_intent + '] 자동 태깅'
          }]
        },
        {
          slot_index: 2,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 1,
          send_time: '10:00',
          label: '바로 앞 메시지로부터 1일 뒤 10:00',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: sheetVar + ' 맞춤 해결 기준 안내',
              body: '#{이름}님, 신청하실 때 선택해 주신 [' + sheetVar + '] 고민은 많은 분들이 처음 방향 잡기에서 가장 어려워하십니다.\n시행착오 없이 확인하실 핵심 판단 기준을 정리해 드립니다.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: v91DeepClone(fbMap),
              buttons: [{
                label: ytAsset ? '유튜브 기준 보기' : '해결 기준 보기',
                link_type: ytAsset ? 'youtube_app' : 'web_link',
                url: ytAsset ? ytUrl : mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.interest }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '💬 신청폼 [' + sheetVar + '] 호명 공감 + 해결 기준' + (ytAsset ? ' (유튜브 앱 직행)' : '')
          }]
        },
        {
          slot_index: 3,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 1,
          send_time: '11:00',
          label: '바로 앞 메시지로부터 1일 뒤 11:00',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: brandName + ' 실제 고객 해결 사례 안내',
              body: '#{이름}님, ' + sheetVar + ' 고민으로 ' + brandName + '을 찾으셨던 실제 고객님의 해결 과정과 결과를 정리해 보내드립니다.\n상담 전 실제 사례를 먼저 확인해 보세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: v91DeepClone(fbMap),
              buttons: [{
                label: '실제 사례 확인',
                link_type: 'web_link',
                url: blogUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.hot_lead }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '🏆 100% 도달 정보성 사례 알림톡 · 클릭 시 [' + tags.hot_lead + '] 태깅'
          }]
        },
        {
          slot_index: 4,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 2,
          send_time: '10:00',
          label: '바로 앞 메시지로부터 2일 뒤 10:00',
          ignore_exclude_weekdays: false,
          branches: [
            {
              priority: 1,
              condition: {
                type: 'filter',
                operator: 'AND',
                rules: [
                  mkOrGroup([tags.visit_intent, tags.manual_done, tags.hot_lead]),
                  mkRule(tags.paid_exclude, 'not_includes')
                ]
              },
              template_type: 'brand_carousel',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: brandName + ' 맞춤 제안 요약',
                body: '#{이름}님께 딱 맞는 ' + offerName + ' 구성과 실제 후기, 초회 한정 혜택을 카드로 정리해 드립니다.',
                image_url: poolImg(0),
                prompt_ko: v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' 1:1 맞춤 제안'),
                panorama_prompt_ko: v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' 1:1 맞춤 제안'),
                sheet_fallbacks: v91DeepClone(fbMap),
                buttons: [],
                unsubscribe_footer_btn: false
              },
              carousel_cards: buildOfferCarouselCards('1:1 맞춤 제안', tags.hot_lead),
              intent_badge: '🔥 고관심·예약관심 고객 전용 클로징 캐러셀'
            },
            {
              priority: 2,
              condition: {
                type: 'remaining_all',
                operator: 'AND',
                rules: [mkRule(tags.paid_exclude, 'not_includes')]
              },
              template_type: 'public_alimtalk',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: '상담·방문 전 자주 묻는 질문 안내',
                body: '#{이름}님, 일정을 조율 중이시거나 아직 안내를 확인 전이신 분들을 위해 자주 묻는 2가지 답변을 정리했습니다.\n1) ' + obj1 + '\n2) ' + obj2 + '\n부담 없이 참고해 보시고 편한 시간에 문의해 주세요.',
                image_url: null,
                prompt_ko: '',
                sheet_fallbacks: {},
                buttons: [{
                  label: '자주 묻는 질문',
                  link_type: 'web_link',
                  url: chatUrl,
                  button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.visit_intent }]
                }],
                unsubscribe_footer_btn: false
              },
              intent_badge: '🛡️ 오프라인 예약자 배려 쿠션 화법 + 반론 TOP 2 해소'
            }
          ]
        },
        {
          slot_index: 5,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 1,
          send_time: '14:00',
          label: '바로 앞 메시지로부터 1일 뒤 14:00',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: {
              type: 'filter',
              operator: 'AND',
              rules: [
                mkOrGroup([tags.visit_intent, tags.manual_done, tags.hot_lead]),
                mkRule(tags.paid_exclude, 'not_includes')
              ]
            },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: '이번 주 1:1 상담 슬롯 마감 안내',
              body: '#{이름}님, 이번 주 ' + brandName + ' 우선 상담 슬롯과 초회 안내 마감이 임박했습니다.\n일정 조율이 필요하시면 아래 버튼에서 편하게 남겨주세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{ label: '상담 일정 예약', link_type: 'web_link', url: chatUrl, button_actions: [] }],
              unsubscribe_footer_btn: true
            },
            intent_badge: '⏰ 관심군 최종 슬롯 마감 + [소식 그만 받기] 안전밸브'
          }]
        }
      ];
    } else if (track === 'direct_offer' && isFreeParticipation) {
      // ── V9.4 무료·참여/모집 (직결 참여·구독·공유 3통) ──
      adminTab4.slots = [
        {
          slot_index: 1,
          timing_base: 'after_apply',
          delay_type: 'immediate',
          label: '바로 즉시',
          ignore_exclude_weekdays: true,
          days_after: 0,
          send_time: '',
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: brandName + ' ' + offerName + ' 참여 안내',
              body: '#{이름}님, ' + brandName + ' 신청이 정상 완료되었습니다.\n' + leadMagnet + ' 자료와 ' + offerName + ' 참여 방법을 지금 바로 확인해 보세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{
                label: '참여 안내 확인',
                link_type: 'web_link',
                url: mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.interest }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '🎯 즉시 참여 안내 전달 + [' + tags.interest + '] 태깅'
          }]
        },
        {
          slot_index: 2,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 1,
          send_time: '10:00',
          label: '바로 앞 메시지로부터 1일 뒤 10:00',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: sheetVar + ' 참여 핵심 가이드',
              body: '#{이름}님, 선택해 주신 [' + sheetVar + '] 주제로 ' + offerName + '에 바로 참여하실 수 있는 핵심 가이드를 보내드립니다.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: v91DeepClone(fbMap),
              buttons: [{
                label: ytAsset ? '유튜브 안내 보기' : '핵심 가이드 보기',
                link_type: ytAsset ? 'youtube_app' : 'web_link',
                url: ytAsset ? ytUrl : mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.hot_lead }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '✨ 참여율 극대화 맞춤 가이드 안내'
          }]
        },
        {
          slot_index: 3,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 2,
          send_time: '11:00',
          label: '바로 앞 메시지로부터 2일 뒤 11:00',
          ignore_exclude_weekdays: false,
          branches: [
            {
              priority: 1,
              condition: { type: 'filter', operator: 'AND', rules: [mkOrGroup([tags.interest, tags.hot_lead])] },
              template_type: 'brand_carousel',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: offerName + ' 참여 요약 & 지인 공유',
                body: '#{이름}님, ' + offerName + ' 현장 안내와 주변 지인에게 공유할 핵심 카드를 정리해 드립니다.',
                image_url: poolImg(0),
                prompt_ko: v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' ' + offerName + ' 참여·지인 공유'),
                panorama_prompt_ko: v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' ' + offerName + ' 참여·지인 공유'),
                sheet_fallbacks: v91DeepClone(fbMap),
                buttons: [],
                unsubscribe_footer_btn: true
              },
              carousel_cards: buildOfferCarouselCards(offerName, tags.hot_lead),
              intent_badge: '🤝 참여자 현장 안내 + 지인 공유 유도 카드'
            },
            {
              priority: 2,
              condition: { type: 'remaining_all', operator: 'AND', rules: [] },
              template_type: 'public_alimtalk',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: offerName + ' 놓치지 않게 다시 안내드려요',
                body: '#{이름}님, 아직 안내를 못 보셨다면 아래 버튼에서 ' + offerName + ' 참여 방법과 일정을 가볍게 확인해 보세요.',
                image_url: null,
                prompt_ko: '',
                sheet_fallbacks: {},
                buttons: [{ label: '참여 방법 확인', link_type: 'web_link', url: mainUrl, button_actions: [] }],
                unsubscribe_footer_btn: true
              },
              intent_badge: '🔔 미확인 신청자 참여 리마인드'
            }
          ]
        }
      ];
    } else if (track === 'direct_offer') {
      // ── 트랙 3: 상시 직결 판매형 (간격발송 5통) ──
      adminTab4.slots = [
        {
          slot_index: 1,
          timing_base: 'after_apply',
          delay_type: 'immediate',
          label: '바로 즉시',
          ignore_exclude_weekdays: true,
          days_after: 0,
          send_time: '',
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: brandName + ' 무료 자료·안내 전달',
              body: '#{이름}님, 신청하신 ' + leadMagnet + ' 자료를 바로 보내드립니다.\n아래 버튼을 눌러 즉시 확인해 보세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{
                label: '무료 자료 확인',
                link_type: 'web_link',
                url: mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.interest }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '🎯 신청 즉시 자료 전달 + 클릭 시 [' + tags.interest + '] 태깅'
          }]
        },
        {
          slot_index: 2,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 1,
          send_time: '10:00',
          label: '바로 앞 메시지로부터 1일 뒤 10:00',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: sheetVar + ' 맞춤 문제 진단 안내',
              body: '#{이름}님, [' + sheetVar + '] 유형에서 가장 많이 놓치는 핵심 체크포인트를 진단해 드립니다.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: v91DeepClone(fbMap),
              buttons: [{
                label: ytAsset ? '유튜브 진단 보기' : '맞춤 진단 보기',
                link_type: ytAsset ? 'youtube_app' : 'web_link',
                url: ytAsset ? ytUrl : mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.interest }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '💬 [' + sheetVar + '] 맞춤 문제 진단 알림톡'
          }]
        },
        {
          slot_index: 3,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 1,
          send_time: '11:00',
          label: '바로 앞 메시지로부터 1일 뒤 11:00',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: offerName + ' 실전 활용 사례 안내',
              body: '#{이름}님, ' + offerName + '을 먼저 이용하신 분들의 실제 활용 사례와 후기를 전해드립니다.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{
                label: '실전 사례 보기',
                link_type: 'web_link',
                url: blogUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.hot_lead }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '🏆 실전 사례 100% 도달 + 클릭 시 [' + tags.hot_lead + '] 태깅'
          }]
        },
        {
          slot_index: 4,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 2,
          send_time: '10:00',
          label: '바로 앞 메시지로부터 2일 뒤 10:00',
          ignore_exclude_weekdays: false,
          branches: [
            couponAsset
              ? {
                  priority: 1,
                  condition: {
                    type: 'filter',
                    operator: 'AND',
                    rules: [mkRule(tags.hot_lead, 'includes'), mkRule(tags.paid_exclude, 'not_includes')]
                  },
                  template_type: 'free_friendtalk',
                  alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
                  message: {
                    title: offerName + ' 전용 쿠폰 혜택',
                    body: '#{이름}님! ' + offerName + '에 관심을 보여주셔서 감사드리며, 바로 사용 가능한 카톡 전용 할인 쿠폰(' + closingLabel + ')을 보내드립니다.',
                    image_url: poolImg(0),
                    prompt_ko: v91BuildFriendtalkPromptKoV8(offerName + ' 전용 할인 쿠폰'),
                    sheet_fallbacks: {},
                    buttons: [{ label: '카톡 쿠폰 받기', link_type: 'kakao_coupon', url: couponUrl, button_actions: [] }],
                    unsubscribe_footer_btn: false
                  },
                  intent_badge: '🎁 [' + tags.hot_lead + '] 전용 자유작성 + 카톡 쿠폰 직결'
                }
              : {
                  priority: 1,
                  condition: {
                    type: 'filter',
                    operator: 'AND',
                    rules: [mkRule(tags.hot_lead, 'includes'), mkRule(tags.paid_exclude, 'not_includes')]
                  },
                  template_type: 'brand_carousel',
                  alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
                  message: {
                    title: offerName + ' 핵심 구성·혜택',
                    body: '#{이름}님을 위한 ' + offerName + ' 구성과 ' + closingLabel + ' 안내를 카드로 정리했습니다.',
                    image_url: poolImg(0),
                    prompt_ko: v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' ' + offerName + ' 핵심 구성·혜택'),
                    panorama_prompt_ko: v91BuildCarouselPanoramaPromptKoV8(4, brandName + ' ' + offerName + ' 핵심 구성·혜택'),
                    sheet_fallbacks: v91DeepClone(fbMap),
                    buttons: [],
                    unsubscribe_footer_btn: false
                  },
                  carousel_cards: buildOfferCarouselCards(offerName, tags.hot_lead),
                  intent_badge: '🔥 [' + tags.hot_lead + '] 미결제자 전용 클로징 캐러셀'
                },
            {
              priority: 2,
              condition: {
                type: 'remaining_all',
                operator: 'AND',
                rules: [mkRule(tags.paid_exclude, 'not_includes')]
              },
              template_type: 'public_alimtalk',
              alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
              message: {
                title: '구매 전 가장 많이 묻는 2가지 안내',
                body: '#{이름}님, ' + offerName + ' 선택 전 많이 궁금해하시는 2가지를 정리했습니다.\n1) ' + obj1 + '\n2) ' + obj2 + '\n상세 기준을 확인해 보세요.',
                image_url: null,
                prompt_ko: '',
                sheet_fallbacks: {},
                buttons: [{ label: '상세 안내 확인', link_type: 'web_link', url: mainUrl, button_actions: [] }],
                unsubscribe_footer_btn: false
              },
              intent_badge: '🛡️ 미결제 고객 반론 TOP 2 해소 알림톡'
            }
          ]
        },
        {
          slot_index: 5,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 1,
          send_time: '14:00',
          label: '바로 앞 메시지로부터 1일 뒤 14:00',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: {
              type: 'filter',
              operator: 'AND',
              rules: [
                mkOrGroup([tags.interest, tags.hot_lead]),
                mkRule(tags.paid_exclude, 'not_includes')
              ]
            },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: offerName + ' 안내 마감 임박',
              body: '#{이름}님, ' + offerName + ' 신청 안내가 오늘 마감됩니다.\n필요하신 분은 아래 링크에서 마지막 구성을 확인해 주세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{ label: '마감 전 확인하기', link_type: 'web_link', url: mainUrl, button_actions: [] }],
              unsubscribe_footer_btn: true
            },
            intent_badge: '⏰ 관심자 최종 마감 클로징 + 수신거부 안전밸브'
          }]
        }
      ];
    } else {
      // ── 트랙 4: 비주력 사후관리·재방문·소개 트랙 (간격발송 심플 3통) ──
      adminTab4.slots = [
        {
          slot_index: 1,
          timing_base: 'after_apply',
          delay_type: 'immediate',
          label: '바로 즉시',
          ignore_exclude_weekdays: true,
          days_after: 0,
          send_time: '',
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: brandName + ' 이용 감사 및 만족도 확인',
              body: '#{이름}님, ' + brandName + '을 이용해 주셔서 진심으로 감사합니다.\n서비스는 만족스러우셨나요? 아래 버튼으로 1초 만에 의견을 남겨주시면 더 꼼꼼히 챙겨드리겠습니다.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: {},
              buttons: [{
                label: '만족해요 확인하기',
                link_type: 'web_link',
                url: mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: '만족고객' }]
              }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '💚 이용 감사 + 원탭 [만족고객] 자동 태깅'
          }]
        },
        {
          slot_index: 2,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 7,
          send_time: '10:30',
          label: '바로 앞 메시지로부터 7일 뒤 10:30',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'public_alimtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: brandName + ' 정기 점검·유지관리 안내',
              body: '#{이름}님, 이용하신 지 일주일이 지나 ' + sheetVar + ' 관련 정기 점검 및 유지관리 꿀팁을 보내드립니다.\n불편하신 점이 있으면 언제든 편하게 문의해 주세요.',
              image_url: null,
              prompt_ko: '',
              sheet_fallbacks: v91DeepClone(fbMap),
              buttons: [{ label: '관리 꿀팁 확인', link_type: 'web_link', url: mainUrl, button_actions: [] }],
              unsubscribe_footer_btn: false
            },
            intent_badge: '🛠️ 7일 뒤 업종 맞춤 정기 점검·유지관리 꿀팁'
          }]
        },
        {
          slot_index: 3,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          days_after: 14,
          send_time: '11:00',
          label: '바로 앞 메시지로부터 14일 뒤 11:00',
          ignore_exclude_weekdays: false,
          branches: [{
            priority: 1,
            condition: { type: 'all', operator: 'AND', rules: [] },
            template_type: 'free_friendtalk',
            alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
            message: {
              title: brandName + ' 재방문·지인 소개 쿠폰',
              body: '#{이름}님! ' + brandName + ' 단골 고객님께만 드리는 재이용 및 지인 소개 할인 쿠폰(' + closingLabel + ')을 준비했습니다.\n가족·지인분께 공유해 주셔도 함께 혜택을 받으실 수 있어요!',
              image_url: poolImg(0),
              prompt_ko: v91BuildFriendtalkPromptKoV8(brandName + ' 재방문 감사 쿠폰'),
              sheet_fallbacks: {},
              buttons: [{
                label: couponAsset ? '카톡 쿠폰 받기' : '소개 혜택 확인',
                link_type: couponAsset ? 'kakao_coupon' : 'web_link',
                url: couponAsset ? couponUrl : mainUrl,
                button_actions: [{ target: 'tag', mode: 'attach', tag_name: tags.hot_lead }]
              }],
              unsubscribe_footer_btn: true
            },
            intent_badge: '🎁 14일 뒤 재방문·지인 소개 쿠폰 발송' + (couponAsset ? ' (카톡 쿠폰 링크)' : '')
          }]
        }
      ];
    }

    if (isFreeParticipation && track === 'webinar_event' && adminTab5 && Array.isArray(adminTab5.slots)) {
      // V9.4 무료·참여/모집 웨비나/행사형: 유료 결제·얼리버드 가격 할인 문구 전면 제거 -> 참석률 극대화 + 현장 안내 + 지인 공유 유도
      adminTab5.slots.forEach(function (sl) {
        if (!sl || !Array.isArray(sl.branches)) return;
        sl.branches.forEach(function (br) {
          if (!br) return;
          if (br.condition && Array.isArray(br.condition.rules)) {
            br.condition.rules = br.condition.rules.filter(function (r) { return !(r && r.key === tags.paid_exclude); });
          }
          if (br.message) {
            br.message.title = String(br.message.title || '')
              .replace(/72시간\s*특별\s*제안/g, '현장 참석 요약 & 지인 공유')
              .replace(/마지막\s*궁금증\s*1:1\s*안내/g, '현장 참여 후속 안내')
              .replace(/마감\s*3시간\s*전\s*안내/g, '지인 초대·참여 안내')
              .replace(/마감\s*임박\s*안내/g, '함께 참여 안내')
              .replace(/결제|얼리버드\s*특가|가격\s*할인|할인\s*쿠폰/g, '현장 참여');
            br.message.body = String(br.message.body || '')
              .replace(/72시간\s*특전을\s*카드로\s*정리했습니다\./g, '핵심 요약과 지인 공유 가이드를 카드로 정리했습니다.')
              .replace(/전용\s*쿠폰\s*혜택\s*적용/g, '지인 초대 및 현장 참여 안내')
              .replace(/마케팅\s*수신동의\s*고객님께\s*마지막\s*신청\s*링크를\s*전해드립니다\./g, '주변 지인과 함께 참여하실 수 있도록 안내 링크를 전해드립니다.')
              .replace(/신청\s*접수가\s*3시간\s*뒤\s*마감됩니다\./g, '참여 및 지인 공유 안내를 다시 한 번 전해드립니다.')
              .replace(/유료\s*결제|얼리버드\s*특가|얼리버드\s*가격\s*할인|가격\s*할인/g, '무료 현장 참여');
          }
          if (br.intent_badge) {
            br.intent_badge = String(br.intent_badge)
              .replace(/미결제자\s*전용\s*4장\s*클로징\s*캐러셀/g, '참석자 전용 현장 요약·지인 공유 4장 카드')
              .replace(/미결제자/g, '참석·관심자');
          }
        });
      });
    }

    // V10.2: 파트너 핵심 심리 연료(aha_moment)를 시나리오 메시지(2~3회차)에 살아 숨쉬게 주입
    var ahaFuel = sanitizeText(coreCtx.aha_moment || '').trim();
    if (ahaFuel) {
      var ahaShort = v91TrimChars(ahaFuel, 88);
      var injectAhaToSlots = function (slotArr) {
        if (!Array.isArray(slotArr) || slotArr.length < 2) return false;
        var targetSl = slotArr[1];
        if (!targetSl || !Array.isArray(targetSl.branches) || !targetSl.branches.length) return false;
        var injected = false;
        targetSl.branches.forEach(function (br) {
          if (br && br.message && typeof br.message.body === 'string' && br.message.body.indexOf(ahaShort.slice(0, 14)) === -1) {
            br.message.body = br.message.body + '\n\n💡 ' + brandName + '이 다르게 평가받는 핵심 포인트: ' + ahaShort;
            injected = true;
          }
        });
        return injected;
      };
      if (!injectAhaToSlots(adminTab4.slots)) {
        injectAhaToSlots(adminTab5.slots);
      }
    }

    var built = CONSULT.buildAdmin5TabsMaster(coreCtx, {
      admin_tab4_interval: adminTab4,
      admin_tab5_date: adminTab5
    }, ctx.existingMaster || {
      meta: { brand_name: brandName },
      partner_info: { channel_name: brandName }
    });
    return built;
  };

  /* ── [V9.6 과제 2] 카카오 알림톡 심사 반려 리스크 자동 판정기 (assessAlimtalkApprovalRisk / auditCampaignAlimtalkCompliance) ── */
  var V96_UNIFIED_PRICING = {
    alimtalk: 6.5,
    friendtalk_or_carousel: 18.5,
    brand_m_type: 25.0
  };

  var V96_NEWSLETTER_SERIES_PATTERNS = [
    { re: /\uB274\uC2A4\uB808\uD130/, label: '정기 소식지 금지어' },
    { re: /매주\s*보내\s*드리는\s*(?:칼럼|소식|꿀팁|리포트|콘텐츠)?/, label: '매주 보내드리는 칼럼' },
    { re: /매주\s*(?:발송|전해\s*드리는|연재)\s*(?:칼럼|소식|꿀팁|리포트)?/, label: '매주 정기 발송' },
    { re: /꿀팁\s*연재/, label: '꿀팁 연재' },
    { re: /무료\s*(?:칼럼|소식지|연재)/, label: '무료 연재·칼럼' },
    { re: /정기\s*(?:칼럼|소식지)\s*(?:발송|연재)/, label: '정기 칼럼 발송' },
    { re: /주간\s*(?:칼럼|매거진|리포트)\s*발송/, label: '주간 매거진 발송' }
  ];

  var V96_AD_REJECTION_PATTERNS = [
    { re: /할인\s*쿠폰/, label: '할인쿠폰' },
    { re: /얼리버드/, label: '얼리버드' },
    { re: /초특가|한정\s*특가|특가/, label: '특가' },
    { re: /선착순\s*마감|선착순/, label: '선착순 마감' },
    { re: /마감\s*임박|긴급\s*마감/, label: '마감 임박' },
    { re: /지금\s*결제|바로\s*결제|즉시\s*결제|결제하기/, label: '지금 결제' },
    { re: /지금\s*구매|즉시\s*구매|바로\s*구매/, label: '구매 유도' },
    { re: /프로모션/, label: '프로모션' },
    { re: /쿠폰/, label: '쿠폰' },
    { re: /\d+\s*(?:%|원|천원|만원)\s*할인|파격\s*할인|특별\s*할인|할인/, label: '할인' },
    { re: /최저가|타임세일|무료\s*증정|사은품|경품/, label: '판촉·증정' }
  ];

  var V96_PURE_INFO_PATTERN = /신청|접수|완료|확인|예약|일정|리마인드|도착|전달|안내|입장|참여|문의|감사|점검|가이드|자료|등록|발급|상담/;

  function v96AssessSingleAlimtalkBranch(branchInput) {
    var br = (branchInput && typeof branchInput === 'object') ? branchInput : {};
    var rawTpl = String(br.template_type || '').trim();
    var tplLower = rawTpl.toLowerCase();
    if (
      tplLower === 'free_friendtalk' ||
      tplLower === 'brand_carousel' ||
      tplLower === 'brand_m_type'
    ) {
      return {
        is_alimtalk: false,
        risk_level: 'not_applicable',
        badge_label: '💬 광고/브랜드 (심사 불필요)',
        badge_full_label: '💬 광고/브랜드 (심사 불필요)',
        reasons: [],
        matched_keywords: [],
        remediation_tip: ''
      };
    }

    var msg = (br.message && typeof br.message === 'object') ? br.message : br;
    var mode = String(br.alimtalk_template_mode || msg.alimtalk_template_mode || 'unset_draft').trim();
    var title = String(msg.title || '').trim();
    var body = String(msg.body || '').trim();
    var buttons = Array.isArray(msg.buttons) ? msg.buttons : (Array.isArray(br.buttons) ? br.buttons : []);
    var pasteMerged = '';
    if (mode === 'public_paste' && br.alimtalk_paste_spec && br.alimtalk_paste_spec.raw_template_text) {
      try {
        var mRes = CONSULT.renderMergedPublicAlimtalk(
          br.alimtalk_paste_spec.raw_template_text,
          br.alimtalk_paste_spec.variable_map || {}
        );
        pasteMerged = String((mRes && mRes.merged_text) || '');
      } catch (e) {}
    }

    var btnLabels = buttons.map(function (bt) { return String((bt && (bt.label || bt.name)) || ''); }).join(' ');
    var fullText = [title, body, pasteMerged, btnLabels].filter(Boolean).join('\n');

    var reasons = [];
    var matchedKeywords = [];
    var hasNewsletterViolation = false;
    var hasAdViolation = false;
    var hasCouponButton = false;

    V96_NEWSLETTER_SERIES_PATTERNS.forEach(function (item) {
      if (item.re.test(fullText)) {
        hasNewsletterViolation = true;
        if (matchedKeywords.indexOf(item.label) === -1) matchedKeywords.push(item.label);
      }
    });

    var matchedAdLabels = [];
    V96_AD_REJECTION_PATTERNS.forEach(function (item) {
      if (item.re.test(fullText)) {
        hasAdViolation = true;
        if (matchedAdLabels.indexOf(item.label) === -1) matchedAdLabels.push(item.label);
        if (matchedKeywords.indexOf(item.label) === -1) matchedKeywords.push(item.label);
      }
    });

    buttons.forEach(function (bt) {
      if (!bt || typeof bt !== 'object') return;
      var lt = String(bt.link_type || '').trim().toLowerCase();
      if (lt === 'kakao_coupon' || lt === 'kc' || bt.kakao_coupon === true) {
        hasCouponButton = true;
        if (matchedKeywords.indexOf('kakao_coupon') === -1) matchedKeywords.push('kakao_coupon');
      }
    });

    if (hasNewsletterViolation) {
      reasons.push('무료 소식지·연재형 발송 표현 감지 (카카오 알림톡 정보성 규정 위반)');
    }
    if (hasAdViolation) {
      reasons.push('직접 할인·쿠폰·특가·마감 압박·구매 유도 표현 감지 (' + matchedAdLabels.join(', ') + ')');
    }
    if (hasCouponButton) {
      reasons.push('알림톡 슬롯에 카카오 쿠폰(kakao_coupon) 버튼 연결 감지 (자유작성 친구톡 전용)');
    }

    if (reasons.length > 0) {
      var tip = (hasAdViolation || hasCouponButton)
        ? "쿠폰·마감 세일즈는 심사 없는 [자유작성 친구톡/브랜드 캐러셀]로 옮기고, 알림톡은 '신청하신 안내 페이지 도착' 문구 + 웹 브릿지 버튼만 사용하세요."
        : "정기 칼럼·연재 발송은 카카오 알림톡 심사 반려 대상입니다. 심사 없는 [자유작성 친구톡]으로 옮기고, 알림톡은 '신청하신 안내 페이지 도착' 문구 + 웹 브릿지 버튼만 사용하세요.";
      return {
        is_alimtalk: true,
        risk_level: 'rejection_risk',
        badge_label: '🚨 반려 위험',
        badge_full_label: '🚨 반려 위험 · 친구톡/웹 브릿지 전환 권장',
        reasons: reasons,
        matched_keywords: matchedKeywords,
        remediation_tip: tip
      };
    }

    // 2단계: 정책 위반 표현은 0건이지만 신규 검수가 필요한 경우 (pro_custom_new / pro_logo_header / custom_alimtalk / 다수 변수)
    var varMatches = fullText.match(/#\{[^{}\r\n]+\}/g) || [];
    var uniqueVars = [];
    varMatches.forEach(function (tok) {
      if (uniqueVars.indexOf(tok) === -1) uniqueVars.push(tok);
    });
    var reviewReasons = [];
    if (mode === 'pro_custom_new') {
      reviewReasons.push('맞춤 알림톡 신규 검수 모드(pro_custom_new) — 카카오 사전 승인 필요');
    } else if (mode === 'pro_logo_header') {
      reviewReasons.push('브랜드 로고 헤더형(pro_logo_header) — 카카오 사전 승인 필요');
    } else if (tplLower === 'custom_alimtalk') {
      reviewReasons.push('맞춤 알림톡(custom_alimtalk) — 신규 정보성 템플릿 검수 필요');
    }
    if (uniqueVars.length >= 5) {
      reviewReasons.push('치환 변수 다수(' + uniqueVars.length + '개) 포함 — 변수 예시값 사전 검수 필요');
    }
    if (!reviewReasons.length && fullText.length >= 80 && !V96_PURE_INFO_PATTERN.test(fullText)) {
      reviewReasons.push('표준 신청·일정 확인 외 신규 정보성 문구 — 사전 검수 권장');
    }

    if (reviewReasons.length > 0) {
      return {
        is_alimtalk: true,
        risk_level: 'review_needed',
        badge_label: '⚠️ 신규 검수 필요',
        badge_full_label: '⚠️ 신규 검수 필요 · 정보성 검증',
        reasons: reviewReasons,
        matched_keywords: [],
        remediation_tip: '신규 맞춤 템플릿은 카카오 사전 검수(통상 최대 3영업일)가 필요합니다. 대기 중에는 [공용 템플릿 붙여넣기]로 먼저 오픈 후 승인 완료 시 교체하세요.'
      };
    }

    return {
      is_alimtalk: true,
      risk_level: 'safe_public',
      badge_label: '✅ 공용 무적 통과권',
      badge_full_label: '✅ 공용 무적 통과권',
      reasons: [],
      matched_keywords: [],
      remediation_tip: ''
    };
  }

  CONSULT.assessAlimtalkApprovalRisk = function (slotOrBranch) {
    if (!slotOrBranch || typeof slotOrBranch !== 'object') {
      return v96AssessSingleAlimtalkBranch({});
    }
    if (Array.isArray(slotOrBranch.branches)) {
      var rank = { not_applicable: 0, safe_public: 1, review_needed: 2, rejection_risk: 3 };
      var worst = null;
      var branchResults = [];
      slotOrBranch.branches.forEach(function (br, idx) {
        var r = v96AssessSingleAlimtalkBranch(br);
        branchResults.push(Object.assign({ branch_priority: (br && br.priority) || (idx + 1) }, r));
        if (!worst || (rank[r.risk_level] || 0) > (rank[worst.risk_level] || 0)) {
          worst = r;
        }
      });
      return Object.assign({}, worst || v96AssessSingleAlimtalkBranch({}), { branch_results: branchResults });
    }
    return v96AssessSingleAlimtalkBranch(slotOrBranch);
  };

  CONSULT.auditCampaignAlimtalkCompliance = function (admin5Tabs) {
    var input = (admin5Tabs && typeof admin5Tabs === 'object') ? admin5Tabs : {};
    var a5 = (input.admin_tab4_interval || input.admin_tab5_date)
      ? input
      : ((input.admin_5tabs && typeof input.admin_5tabs === 'object') ? input.admin_5tabs : {});

    var safeCount = 0;
    var reviewCount = 0;
    var rejectionCount = 0;
    var totalAlimtalk = 0;
    var findings = [];

    var inspectList = function (slots, tabKey, tabLabel) {
      if (!Array.isArray(slots)) return;
      slots.forEach(function (sl, sIdx) {
        if (!sl || !Array.isArray(sl.branches)) return;
        sl.branches.forEach(function (br, bIdx) {
          if (!br) return;
          var res = v96AssessSingleAlimtalkBranch(br);
          if (!res.is_alimtalk) return;
          totalAlimtalk++;
          if (res.risk_level === 'rejection_risk') rejectionCount++;
          else if (res.risk_level === 'review_needed') reviewCount++;
          else safeCount++;

          findings.push({
            tab_key: tabKey,
            tab_label: tabLabel,
            slot_index: sIdx + 1,
            branch_priority: br.priority || (bIdx + 1),
            slot_label: sl.label || (tabLabel + ' #' + (sIdx + 1)),
            risk_level: res.risk_level,
            badge_label: res.badge_label,
            badge_full_label: res.badge_full_label,
            reasons: res.reasons,
            matched_keywords: res.matched_keywords,
            remediation_tip: res.remediation_tip
          });
        });
      });
    };

    if (a5.admin_tab4_interval) inspectList(a5.admin_tab4_interval.slots, 'admin_tab4_interval', '탭 4 간격발송');
    if (a5.admin_tab5_date && a5.admin_tab5_date.enabled !== false) inspectList(a5.admin_tab5_date.slots, 'admin_tab5_date', '탭 5 날짜발송');

    var overall = rejectionCount > 0 ? 'rejection_risk' : (reviewCount > 0 ? 'review_needed' : 'safe_public');
    var summaryLabel = '🛡️ 카카오 알림톡 심사 안전 진단 (안전 ' + safeCount + '건 / 신규검수 ' + reviewCount + '건 / 반려위험 ' + rejectionCount + '건)';

    return {
      total_alimtalk_branches: totalAlimtalk,
      safe_public_count: safeCount,
      review_needed_count: reviewCount,
      rejection_risk_count: rejectionCount,
      overall_status: overall,
      summary_label: summaryLabel,
      findings: findings
    };
  };

  /* ── [V9.6 / Stage 7] 단일 최저 원가 기반 ROAS 시뮬레이션 & 정밀 한국어 판매가 파서 ── */
  function v107ParseActualTicketPriceKrw(rawInput) {
    if (typeof rawInput === 'number' && Number.isFinite(rawInput) && rawInput >= 0) {
      return { parsed: true, amount: Math.round(rawInput) };
    }
    var raw = String(rawInput || '').trim();
    if (!raw) return { parsed: false, amount: 0 };
    var clean = raw.replace(/,/g, '').trim();
    if (/^(?:0|0\s*원|무료|무료\s*행사|무료\s*참여|무료\s*모집|무료·참여\/모집|공짜|없음)$/i.test(clean) || /무료\s*(?:행사|특강|웨비나|설명회|모집|참여|구독)/.test(clean)) {
      return { parsed: true, amount: 0 };
    }
    var rangeMan = clean.match(/(\d+(?:\.\d+)?)\s*~\s*(\d+(?:\.\d+)?)\s*만/);
    if (rangeMan) {
      var a = parseFloat(rangeMan[1]);
      var b = parseFloat(rangeMan[2]);
      if (isFinite(a) && isFinite(b) && a >= 0 && b >= a) {
        return { parsed: true, amount: Math.round(((a + b) / 2) * 10000) };
      }
    }
    var eokMatch = clean.match(/(\d+(?:\.\d+)?)\s*억(?:\s*(\d+(?:\.\d+)?)\s*천\s*만?)?/);
    if (eokMatch) {
      var eokAmt = Math.round(parseFloat(eokMatch[1]) * 100000000) + (eokMatch[2] ? Math.round(parseFloat(eokMatch[2]) * 10000000) : 0);
      if (isFinite(eokAmt) && eokAmt >= 0) return { parsed: true, amount: eokAmt };
    }
    var manCheon = clean.match(/(\d+(?:\.\d+)?)\s*만\s*(\d+(?:\.\d+)?)\s*천/);
    if (manCheon) {
      var mcAmt = Math.round(parseFloat(manCheon[1]) * 10000 + parseFloat(manCheon[2]) * 1000);
      if (isFinite(mcAmt) && mcAmt >= 0) return { parsed: true, amount: mcAmt };
    }
    var plusMan = clean.match(/(\d+(?:\.\d+)?)\s*만\s*원?\s*이상/);
    if (plusMan) {
      var basePlus = parseFloat(plusMan[1]);
      if (isFinite(basePlus) && basePlus > 0) return { parsed: true, amount: Math.round(basePlus * 10000) };
    }
    var singleMan = clean.match(/(\d+(?:\.\d+)?)\s*만/);
    if (singleMan) {
      var sm = parseFloat(singleMan[1]);
      if (isFinite(sm) && sm >= 0) return { parsed: true, amount: Math.round(sm * 10000) };
    }
    var singleCheon = clean.match(/(\d+(?:\.\d+)?)\s*천\s*원?/);
    if (singleCheon) {
      var sc = parseFloat(singleCheon[1]);
      if (isFinite(sc) && sc >= 0) return { parsed: true, amount: Math.round(sc * 1000) };
    }
    var wonMatch = clean.match(/(\d{1,9})\s*원/);
    if (wonMatch) {
      var wv = parseInt(wonMatch[1], 10);
      if (isFinite(wv) && wv >= 0) return { parsed: true, amount: wv };
    }
    if (/^\d{1,9}$/.test(clean)) {
      var rawNum = parseInt(clean, 10);
      if (isFinite(rawNum) && rawNum >= 0) return { parsed: true, amount: rawNum };
    }
    return { parsed: false, amount: 0 };
  }

  function v96ParseTicketPriceKrw(priceBand, priceTier) {
    var parsed = v107ParseActualTicketPriceKrw(priceBand);
    if (parsed && parsed.parsed) return parsed.amount;
    if (priceTier === 'free_participation') return 0;
    if (priceTier === 'low_ticket_1_10m') return 55000;
    if (priceTier === 'mid_ticket_10_30m') return 200000;
    if (priceTier === 'high_ticket_30_100m') return 500000;
    if (priceTier === 'premium_100m_plus') return 1500000;
    if (priceTier === 'care_coupon') return 80000;
    return 300000;
  }

  CONSULT.computeUnifiedCostRoasSummary = function (admin5Tabs, coreCtxInput) {
    var input = (admin5Tabs && typeof admin5Tabs === 'object') ? admin5Tabs : {};
    var a5 = (input.admin_tab4_interval || input.admin_tab5_date)
      ? input
      : ((input.admin_5tabs && typeof input.admin_5tabs === 'object') ? input.admin_5tabs : {});
    var rawCoreIn = coreCtxInput || input.campaign_core_context || (input.meta && input.meta.campaign_core_context) || {};
    var coreCtx = CONSULT.normalizeCampaignCoreContext(rawCoreIn);
    if (rawCoreIn && rawCoreIn.core_offer && rawCoreIn.core_offer.actual_ticket_price_krw !== undefined && rawCoreIn.core_offer.actual_ticket_price_krw !== null && rawCoreIn.core_offer.actual_ticket_price_krw !== '') {
      coreCtx.core_offer.actual_ticket_price_krw = Number(rawCoreIn.core_offer.actual_ticket_price_krw);
    }

    var slots = []
      .concat((a5.admin_tab4_interval && Array.isArray(a5.admin_tab4_interval.slots)) ? a5.admin_tab4_interval.slots : [])
      .concat((a5.admin_tab5_date && a5.admin_tab5_date.enabled !== false && Array.isArray(a5.admin_tab5_date.slots)) ? a5.admin_tab5_date.slots : []);

    var unifiedPerLead = 0;
    var alimtalkCount = 0;
    var friendtalkCarouselCount = 0;
    var brandMCount = 0;

    slots.forEach(function (sl) {
      if (!sl || !Array.isArray(sl.branches) || !sl.branches.length) return;
      var primary = sl.branches[0];
      var tpl = (primary && primary.template_type) || 'public_alimtalk';
      if (tpl === 'public_alimtalk' || tpl === 'custom_alimtalk') {
        alimtalkCount++;
        unifiedPerLead += V96_UNIFIED_PRICING.alimtalk;
      } else if (tpl === 'brand_m_type') {
        brandMCount++;
        unifiedPerLead += V96_UNIFIED_PRICING.brand_m_type;
      } else {
        friendtalkCarouselCount++;
        unifiedPerLead += V96_UNIFIED_PRICING.friendtalk_or_carousel;
      }
    });

    unifiedPerLead = Math.round(unifiedPerLead * 10) / 10;
    var costPer100 = Math.round(unifiedPerLead * 100);
    var priceBand = sanitizeText((coreCtx.core_offer && coreCtx.core_offer.price_band) || '').trim();
    var priceTier = (coreCtx.core_offer && coreCtx.core_offer.price_tier) || v94ResolveOfferPriceTier(priceBand, coreCtx.track_type);
    var explicitNumPrice = (coreCtx.core_offer && coreCtx.core_offer.actual_ticket_price_krw !== undefined && coreCtx.core_offer.actual_ticket_price_krw !== null && coreCtx.core_offer.actual_ticket_price_krw !== '')
      ? Number(coreCtx.core_offer.actual_ticket_price_krw)
      : NaN;
    var hasExplicitPrice = Number.isFinite(explicitNumPrice) && explicitNumPrice >= 0;
    var isFreeTrack = hasExplicitPrice
      ? (explicitNumPrice === 0)
      : ((priceTier === 'free_participation') || /무료|참여\s*\/\s*모집|참여·모집|무료\s*모집|무료\s*참여/.test(priceBand));

    var breakdown = {
      alimtalk_count: alimtalkCount,
      alimtalk_unit_krw: V96_UNIFIED_PRICING.alimtalk,
      friendtalk_carousel_count: friendtalkCarouselCount,
      friendtalk_carousel_unit_krw: V96_UNIFIED_PRICING.friendtalk_or_carousel,
      brand_m_type_count: brandMCount,
      brand_m_type_unit_krw: V96_UNIFIED_PRICING.brand_m_type,
      total_slots: alimtalkCount + friendtalkCarouselCount + brandMCount
    };

    if (isFreeTrack) {
      var estReachPct = 96;
      var estAttendancePct = coreCtx.track_type === 'webinar_event' ? 62 : 55;
      var costPerAttendee = unifiedPerLead > 0 ? Math.round(unifiedPerLead / (estAttendancePct / 100)) : 0;
      return {
        pricing_policy: 'unified_lowest_v96',
        unit_rates_krw: v91DeepClone(V96_UNIFIED_PRICING),
        unified_cost_krw_per_lead: unifiedPerLead,
        cost_per_100_leads_krw: costPer100,
        price_band: priceBand || '무료 · 참여/모집',
        price_tier: 'free_participation',
        is_free_track: true,
        metric_mode: 'attendance_reach_efficiency',
        metric_label: '참석률·도달 효율',
        estimated_ticket_price_krw: 0,
        breakeven_conversions_per_100: 0,
        sample_conversion_rate_pct: null,
        sample_conversions_per_100: null,
        sample_revenue_per_100_krw: null,
        sample_roas_pct: null,
        sample_roas_multiple: null,
        conv_1_revenue_krw: 0,
        conv_1_multiple: 0,
        conv_3_revenue_krw: 0,
        conv_3_multiple: 0,
        est_reach_rate_pct: estReachPct,
        est_attendance_rate_pct: estAttendancePct,
        cost_per_attendee_krw: costPerAttendee,
        breakdown: breakdown,
        summary_ko: '참석률·도달 효율 — 1인당 약 ' + unifiedPerLead + '원 (100명 ' + costPer100.toLocaleString() + '원 · 예상 도달률 ' + estReachPct + '% · 예상 참석률 ' + estAttendancePct + '% · 참석자 1인당 약 ' + costPerAttendee + '원)'
      };
    }

    var ticketPrice = hasExplicitPrice ? Math.round(explicitNumPrice) : v96ParseTicketPriceKrw(priceBand, priceTier);
    var sampleConvPct = 2;
    if (priceTier === 'low_ticket_1_10m') sampleConvPct = 5;
    else if (priceTier === 'mid_ticket_10_30m') sampleConvPct = 3;
    else if (priceTier === 'premium_100m_plus') sampleConvPct = 1;
    else if (priceTier === 'care_coupon') sampleConvPct = 10;

    var sampleConvs = Math.max(1, Math.round(100 * sampleConvPct / 100));
    var sampleRevenue = sampleConvs * ticketPrice;
    var breakevenConvs = ticketPrice > 0 ? Math.max(1, Math.ceil(costPer100 / ticketPrice)) : 1;
    var sampleRoasPct = costPer100 > 0 ? Math.round((sampleRevenue / costPer100) * 100) : 0;
    var sampleRoasMultiple = costPer100 > 0 ? Math.round((sampleRevenue / costPer100) * 10) / 10 : 0;
    var conv1Rev = ticketPrice;
    var conv3Rev = ticketPrice * 3;
    var conv1Mult = costPer100 > 0 ? Math.round((conv1Rev / costPer100) * 10) / 10 : 0;
    var conv3Mult = costPer100 > 0 ? Math.round((conv3Rev / costPer100) * 10) / 10 : 0;

    return {
      pricing_policy: 'unified_lowest_v96',
      unit_rates_krw: v91DeepClone(V96_UNIFIED_PRICING),
      unified_cost_krw_per_lead: unifiedPerLead,
      cost_per_100_leads_krw: costPer100,
      price_band: priceBand || '상담 후 견적',
      price_tier: priceTier,
      is_free_track: false,
      metric_mode: 'paid_roas',
      metric_label: '예상 ROAS',
      estimated_ticket_price_krw: ticketPrice,
      breakeven_conversions_per_100: breakevenConvs,
      sample_conversion_rate_pct: sampleConvPct,
      sample_conversions_per_100: sampleConvs,
      sample_revenue_per_100_krw: sampleRevenue,
      sample_roas_pct: sampleRoasPct,
      sample_roas_multiple: sampleRoasMultiple,
      conv_1_revenue_krw: conv1Rev,
      conv_1_multiple: conv1Mult,
      conv_3_revenue_krw: conv3Rev,
      conv_3_multiple: conv3Mult,
      est_reach_rate_pct: 96,
      est_attendance_rate_pct: null,
      cost_per_attendee_krw: null,
      breakdown: breakdown,
      summary_ko: '1인당 약 ' + unifiedPerLead + '원 (100명 ' + costPer100.toLocaleString() + '원) · 손익분기 ' + breakevenConvs + '건 전환 · ' + sampleConvPct + '% 전환 시 예상 ROAS ' + sampleRoasPct.toLocaleString() + '% (' + sampleRoasMultiple + '배)'
    };
  };

  /* ── [과제 2-C] 비용/전략 요약 메타 계산기 (computeSeriesStrategyMeta) ── */
  CONSULT.computeSeriesStrategyMeta = function (admin5Tabs, coreCtxInput) {
    var a5 = (admin5Tabs && typeof admin5Tabs === 'object') ? admin5Tabs : {};
    var coreCtx = CONSULT.normalizeCampaignCoreContext(coreCtxInput || {});
    var slots = []
      .concat((a5.admin_tab4_interval && Array.isArray(a5.admin_tab4_interval.slots)) ? a5.admin_tab4_interval.slots : [])
      .concat((a5.admin_tab5_date && a5.admin_tab5_date.enabled !== false && Array.isArray(a5.admin_tab5_date.slots)) ? a5.admin_tab5_date.slots : []);

    var proCost = 0;
    var starterCost = 0;
    var alimtalkCount = 0;
    var adMsgCount = 0;
    var activeBranchCount = 0;

    slots.forEach(function (sl) {
      if (!sl || !Array.isArray(sl.branches) || !sl.branches.length) return;
      var primary = sl.branches[0];
      var tpl = primary.template_type || 'public_alimtalk';
      if (tpl === 'public_alimtalk' || tpl === 'custom_alimtalk') {
        alimtalkCount++;
        proCost += V91_PRICING.PRO.alimtalk;
        starterCost += V91_PRICING.STARTER.alimtalk;
      } else if (tpl === 'brand_m_type') {
        adMsgCount++;
        proCost += V91_PRICING.PRO.brand_m_type;
        starterCost += V91_PRICING.STARTER.brand_m_type;
      } else {
        adMsgCount++;
        proCost += V91_PRICING.PRO.ad;
        starterCost += V91_PRICING.STARTER.ad;
      }
      sl.branches.forEach(function (br) {
        if (br && br.condition && br.condition.type !== 'all') activeBranchCount++;
      });
    });

    var guideByTrack = {
      consult_visit: "전화 예약·직접 방문 고객은 어드민 [명단 보기]에서 '상담완료' 태그를, 결제 완료 고객은 '결제완료' 태그를 붙여주세요",
      webinar_event: "라이브 입장 링크 클릭 시 '라이브입장' 태그가 자동 부착되며, 결제 완료 고객은 어드민 [명단 보기]에서 '결제완료' 태그를 붙여주세요",
      direct_offer: "결제 완료 고객은 어드민 [명단 보기]에서 '결제완료' 태그를 붙여주시면 이후 마감·클로징 메시지가 자동 제외됩니다",
      care_referral: "서비스 이용 후 3통의 사후관리·소개 쿠폰이 자동 발송되며, 재이용·소개 완료 고객은 어드민 [명단 보기]에서 '결제완료' 태그로 관리해 주세요"
    };

    var roasPreview = CONSULT.computeUnifiedCostRoasSummary(a5, coreCtx);

    return {
      pro_est_cost_krw_per_lead: Math.round(proCost * 10) / 10,
      starter_est_cost_krw_per_lead: Math.round(starterCost * 10) / 10,
      unified_cost_krw_per_lead: roasPreview.unified_cost_krw_per_lead,
      cost_per_100_leads_krw: roasPreview.cost_per_100_leads_krw,
      roas_preview: roasPreview,
      alimtalk_count: alimtalkCount,
      ad_msg_count: adMsgCount,
      ratio_label: '알림톡 ' + alimtalkCount + ' : 광고/브랜드 ' + adMsgCount,
      active_branch_count: activeBranchCount,
      operator_one_line_guide: guideByTrack[coreCtx.track_type] || guideByTrack.consult_visit
    };
  };

  /* ── [과제 2-B] 앞단(탭 1~3) + 뒷단(탭 4~5) 전담 프롬프트 빌더 ── */
  CONSULT.buildFrontEnginePrompt = function (coreCtxInput, ctx) {
    ctx = ctx || {};
    var coreCtx = CONSULT.normalizeCampaignCoreContext(coreCtxInput || {});
    var brandName = sanitizeText(ctx.brandName || (coreCtx.core_offer && coreCtx.core_offer.name) || '맞춤 브랜드');
    var sys = [
      '당신은 고마워톡 앞단 랜딩·신청폼 전문 카피라이터(Engine 1)입니다.',
      '반드시 JSON 객체만 출력하고, 금지어(' + TOSS_BANNED_LIT + ')와 색상 고정 단어(\uBCF4\uB77C\uC0C9)를 절대 쓰지 마세요.',
      '이미지를 직접 생성하지 말고, 나노 바나나 한글 장면 프롬프트(prompt_ko)만 작성하세요.',
      '규격:',
      '- admin_tab1_basic.title은 30자 이내, apply_btn_text는 1줄 간결 문구',
      '- admin_tab2_content.blocks는 1~5단 설득 구조, 일반 신청 캠페인은 image_link_url을 빈 문자열("")로 유지',
      '- admin_tab3_form.guide_text에 URL 포함 시 앞뒤 공백 1칸 필수',
      '- needs_phone_call이 true일 때만 전화번호 문항 포함, false면 전화번호 문항 제외',
      '- 객관식 선택 질문은 requires_save_first: true와 각 보기별 최대 5개 actions(tag/sheet) 포함',
      '출력 JSON 키: {"admin_tab1_basic":{...},"admin_tab2_content":{...},"admin_tab3_form":{...}}'
    ].join('\n');
    var usr = JSON.stringify({
      brand_name: brandName,
      confirmed_scan_summary: sanitizeText(ctx.confirmedScanSummary || ''),
      campaign_core_context: {
        track_type: coreCtx.track_type,
        event_datetime: coreCtx.event_datetime,
        needs_phone_call: coreCtx.needs_phone_call,
        lead_magnet: coreCtx.lead_magnet,
        core_offer: coreCtx.core_offer,
        qualifying_question: coreCtx.qualifying_question,
        objections_top2: coreCtx.objections_top2,
        trust_assets: coreCtx.trust_assets,
        closing_trigger: coreCtx.closing_trigger,
        standard_tags: coreCtx.standard_tags
      }
    });
    return { system: sys, user: usr };
  };

  CONSULT.buildBackEnginePrompt = function (coreCtxInput, ctx) {
    ctx = ctx || {};
    var coreCtx = CONSULT.normalizeCampaignCoreContext(coreCtxInput || {});
    var brandName = sanitizeText(ctx.brandName || (coreCtx.core_offer && coreCtx.core_offer.name) || '맞춤 브랜드');
    var sys = [
      '당신은 고마워톡 뒷단 고전환 메시지 시리즈 클로징 전략가(Engine 2)입니다.',
      '반드시 JSON 객체만 출력하고, 금지어(' + TOSS_BANNED_LIT + ')를 절대 쓰지 마세요.',
      '이미지를 직접 생성하지 말고, 자유작성 친구톡(free_friendtalk)은 모바일 500x250 3요소 임팩트 공식으로 message.prompt_ko를, 브랜드 캐러셀(brand_carousel)은 carousel_cards[i].prompt_ko를 빈 문자열("")로 비우고 message.panorama_prompt_ko(및 호환용 prompt_ko) 1개만 정교하게 작성하세요.',
      '필수 규격:',
      '- admin_tab4_interval.slots[0]은 반드시 신청 직후(timing_base:"after_apply", delay_type:"immediate", label:"바로 즉시") 통합',
      '- admin_tab4_interval.slots[1..N]은 바로 앞 메시지로부터(timing_base:"after_prev_slot", days_after:1..30, send_time:"HH:mm")',
      '- 각 슬롯 내부 branches는 1~5순위 뜰채 분기 + condition + template_type + message(sheet_fallbacks <= 20자) + intent_badge 포함',
      '- 광고성/브랜드 메시지(free_friendtalk, brand_carousel, brand_m_type)는 반드시 08:00~20:30 주간 시각만 허용 (야간 라이브 종료 직후는 반드시 public_alimtalk + 라이브입장 단독)',
      '- youtube_app은 알림톡·자유작성만 허용, kakao_coupon은 free_friendtalk만 허용, brand_carousel은 2~6장·header<=20자(줄바꿈X)·body<=180자·버튼1~2개(<=8자, web_link 고정)',
      '- 트랙 공식: webinar_event(전반전 D-3/D-1/1h/5m 라이브입장 + 야간 종료직후 참석자 단독 알림톡 + 익일 09:00 캐러셀vs다시보기 + 마감 D-1 + 3h전), consult_visit(간격 5통 + 2순위 쿠션 화법 + 5번 수신거부), direct_offer(간격 5통), care_referral(심플 3통 만족도->7일점검->14일소개쿠폰)',
      '- 가격대 연동(V9.4): core_offer.price_tier === "free_participation"이면 유료 결제·얼리버드 가격 할인 표현을 전면 제거하고 참석률 극대화+현장 안내+지인 공유 유도 시나리오로 작성. "low_ticket_1_10m"(1~10만 원대)이면 무거운 고관여 다단계 압박 대신 경쾌한 3~4통 저저항 전환 구조(핵심 가치 확인->활용 예시->가벼운 혜택/쿠폰 클로징)로 작성.',
      '- 시트 변수는 반드시 단일 점 형식(#{@my.고민유형})만 사용하고 이중 점(#{@my..고민유형}) 절대 금지.',
      '출력 JSON 키: {"admin_tab4_interval":{...},"admin_tab5_date":{...}}'
    ].join('\n');
    var usr = JSON.stringify({
      brand_name: brandName,
      confirmed_scan_summary: sanitizeText(ctx.confirmedScanSummary || ''),
      campaign_core_context: {
        track_type: coreCtx.track_type,
        event_datetime: coreCtx.event_datetime,
        needs_phone_call: coreCtx.needs_phone_call,
        lead_magnet: coreCtx.lead_magnet,
        core_offer: coreCtx.core_offer,
        qualifying_question: coreCtx.qualifying_question,
        objections_top2: coreCtx.objections_top2,
        trust_assets: coreCtx.trust_assets,
        closing_trigger: coreCtx.closing_trigger,
        standard_tags: coreCtx.standard_tags,
        alimtalk_template_mode: coreCtx.alimtalk_template_mode
      }
    });
    return { system: sys, user: usr };
  };

  /* ── [과제 2] 앞단(탭 1~3) + 뒷단(탭 4~5) 병렬 생성 파이프라인 (Promise.allSettled) ── */
  CONSULT.generateHighConvertingCampaignParallel = function (ctx, opts) {
    ctx = ctx || {};
    opts = opts || {};

    // Step A: 공통 핵심 맥락(campaign_core_context) 정규화·잠금 + 기본 마스터 토대 확보
    var baseMaster = opts.existingMaster
      ? v91DeepClone(opts.existingMaster)
      : CONSULT.assembleCampaign(null, Object.assign({}, ctx, { skipV91AutoSync: true }));
    var coreCtx = CONSULT.buildCampaignCoreContext(ctx, baseMaster);
    baseMaster.campaign_core_context = coreCtx;
    if (!baseMaster.meta || typeof baseMaster.meta !== 'object') baseMaster.meta = {};
    baseMaster.meta.campaign_core_context = coreCtx;

    var deterministic5Tabs = CONSULT.buildDeterministicHighConvertingSeriesFallback(coreCtx, Object.assign({}, ctx, { existingMaster: baseMaster }));
    var frontPrompt = CONSULT.buildFrontEnginePrompt(coreCtx, ctx);
    var backPrompt = CONSULT.buildBackEnginePrompt(coreCtx, ctx);

    var customFrontCall = typeof opts.frontAiCall === 'function' ? opts.frontAiCall : null;
    var customBackCall = typeof opts.backAiCall === 'function' ? opts.backAiCall : null;
    var customCaller = typeof opts.aiCaller === 'function' ? opts.aiCaller : null;
    var canCallLiveAi = !!(customFrontCall || customBackCall || customCaller || (CONSULT.hasAiAvailable(opts) && !isLiveAiBlockedForTest(opts)));

    var invokeEngine = function (which, promptObj) {
      if (which === 'front' && customFrontCall) return Promise.resolve().then(function () { return customFrontCall(promptObj, coreCtx); });
      if (which === 'back' && customBackCall) return Promise.resolve().then(function () { return customBackCall(promptObj, coreCtx); });
      if (customCaller) return Promise.resolve().then(function () { return customCaller(which, promptObj, coreCtx); });
      if (!canCallLiveAi) return Promise.reject(new Error('SKIP_LIVE_AI_LOCAL_FALLBACK'));
      return TOSS.callAI({
        mode: opts.mode || ctx.mode,
        proxyUrl: opts.proxyUrl || ctx.proxyUrl,
        token: opts.token || ctx.token || '',
        userToken: opts.userToken || opts.token || ctx.token || '',
        kakao_user_id: opts.kakao_user_id || '',
        deviceId: opts.deviceId || '',
        tier: opts.tier || '',
        chatPhase: which === 'front' ? 'v91_front_engine' : 'v91_back_engine',
        system: promptObj.system,
        user: promptObj.user,
        temperature: which === 'front' ? 0.45 : 0.35,
        maxOutputTokens: 2048,
        thinkingBudget: 0,
        signal: opts.signal || null,
        forceLive: !!opts.forceLive,
        allowLiveInLocal: !!opts.allowLiveInLocal
      });
    };

    var parseEnginePayload = function (raw) {
      if (!raw) return null;
      if (typeof raw === 'object') return raw;
      return extractJson(String(raw));
    };

    // Step B: 2개 전담 엔진 병렬 호출 (Promise.allSettled)
    var pFront = canCallLiveAi ? invokeEngine('front', frontPrompt) : Promise.reject(new Error('LOCAL_FALLBACK'));
    var pBack = canCallLiveAi ? invokeEngine('back', backPrompt) : Promise.reject(new Error('LOCAL_FALLBACK'));

    return Promise.allSettled([pFront, pBack]).then(function (results) {
      var frontRes = results[0];
      var backRes = results[1];
      var frontParsed = (frontRes.status === 'fulfilled') ? parseEnginePayload(frontRes.value) : null;
      var backParsed = (backRes.status === 'fulfilled') ? parseEnginePayload(backRes.value) : null;

      var hasValidFront = !!(frontParsed && (frontParsed.admin_tab1_basic || frontParsed.admin_tab2_content || frontParsed.admin_tab3_form));
      var hasValidBack = !!(backParsed && (backParsed.admin_tab4_interval || backParsed.admin_tab5_date));

      // Step C: 부분 실패 복원 폴백 병합
      var mergedPartial = {
        admin_tab1_basic: (hasValidFront && frontParsed.admin_tab1_basic)
          ? Object.assign({}, deterministic5Tabs.admin_tab1_basic, frontParsed.admin_tab1_basic)
          : deterministic5Tabs.admin_tab1_basic,
        admin_tab2_content: (hasValidFront && frontParsed.admin_tab2_content)
          ? Object.assign({}, deterministic5Tabs.admin_tab2_content, frontParsed.admin_tab2_content)
          : deterministic5Tabs.admin_tab2_content,
        admin_tab3_form: (hasValidFront && frontParsed.admin_tab3_form)
          ? Object.assign({}, deterministic5Tabs.admin_tab3_form, frontParsed.admin_tab3_form)
          : deterministic5Tabs.admin_tab3_form,
        admin_tab4_interval: (hasValidBack && backParsed.admin_tab4_interval && Array.isArray(backParsed.admin_tab4_interval.slots) && backParsed.admin_tab4_interval.slots.length)
          ? backParsed.admin_tab4_interval
          : deterministic5Tabs.admin_tab4_interval,
        admin_tab5_date: (hasValidBack && backParsed.admin_tab5_date && Array.isArray(backParsed.admin_tab5_date.slots))
          ? backParsed.admin_tab5_date
          : deterministic5Tabs.admin_tab5_date
      };

      baseMaster.admin_5tabs = CONSULT.buildAdmin5TabsMaster(coreCtx, mergedPartial, baseMaster);

      // 매뉴얼 하드 규격 자동 검증·교정 + 레거시 양방향 미러링
      var compliantMaster = CONSULT.validateAndRepairSeriesCompliance(baseMaster);

      // 비용·전략 요약 메타 산출
      var strategyMeta = CONSULT.computeSeriesStrategyMeta(compliantMaster.admin_5tabs, coreCtx);
      compliantMaster.series_strategy_meta = strategyMeta;
      compliantMaster.meta.series_strategy_meta = strategyMeta;
      compliantMaster.meta.v91_engine_meta = {
        pipeline: 'parallel_2engine_v9.1',
        front_source: hasValidFront ? 'ai_front_engine' : 'deterministic_fallback',
        back_source: hasValidBack ? 'ai_back_engine' : 'deterministic_fallback',
        partial_fallback_used: (hasValidFront !== hasValidBack) || (!hasValidFront && !hasValidBack),
        track_type: coreCtx.track_type
      };
      return compliantMaster;
    });
  };

  /* ═══════════════════════════════════════════════════════════════════════════
   * V9.2 공사 3단계:
   *  1) 탭 4(바로 즉시 포함) + 탭 5 시간순 통합 타임라인 어셈블러 (buildUnifiedSeriesTimeline)
   *  2) 2대 페르소나 경로 시뮬레이션 평가기 (evaluateTimelineForPersonaPath)
   *  3) 원본 슬롯 정확 역매핑 인라인 업데이트 & 레거시 양방향 동기화 (updateUnifiedTimelineSlot)
   * ═══════════════════════════════════════════════════════════════════════════ */
  function v92FormatKoreanDateTime(dtStr) {
    var p = v91ParseDatetimeParts(dtStr);
    var dt = new Date(Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, 0));
    var wdays = ['일', '월', '화', '수', '목', '금', '토'];
    var wd = wdays[dt.getUTCDay()];
    var ampm = p.h < 12 ? '오전' : '오후';
    var h12 = p.h % 12 === 0 ? 12 : (p.h % 12);
    var p2 = function (n) { return String(n).padStart(2, '0'); };
    return p.mo + '월 ' + p.d + '일(' + wd + ') ' + ampm + ' ' + p2(h12) + ':' + p2(p.mi);
  }

  function v92BuildDateSlotTimingPill(slot, coreCtx) {
    var lbl = sanitizeText((slot && slot.label) || '').trim();
    var p = v91ParseDatetimeParts((slot && slot.send_datetime) || '');
    var p2 = function (n) { return String(n).padStart(2, '0'); };
    var hhmm = p2(p.h) + ':' + p2(p.mi);
    if (lbl) {
      if (/^D-\d+/i.test(lbl)) {
        var dCode = lbl.match(/^(D-\d+)/i)[1].toUpperCase();
        return dCode + ' ' + hhmm;
      }
      if (/1시간\s*전/.test(lbl)) return '당일 1시간 전 (' + hhmm + ')';
      if (/5분\s*전/.test(lbl)) return '당일 5분 전 (' + hhmm + ')';
      if (/종료\s*직후/.test(lbl) || (slot && slot.is_night_event_post)) return '종료 직후 · ' + hhmm + ' (야간)';
      if (/익일/.test(lbl)) return '익일 ' + hhmm;
      if (/마감\s*D-1/i.test(lbl)) return '마감 D-1 ' + hhmm;
      if (/마감\s*3시간\s*전/.test(lbl)) return '마감 3시간 전 (' + hhmm + ')';
    }
    return v92FormatKoreanDateTime((slot && slot.send_datetime) || '');
  }

  function v92EvaluateRule(rule, tagSet, sheetMap) {
    if (!rule || typeof rule !== 'object') return true;
    var src = String(rule.source || 'tag').toLowerCase();
    var op = String(rule.op || 'includes');
    if (src === 'group') {
      var inner = Array.isArray(rule.rules) ? rule.rules : [];
      var joinOr = String(rule.key || 'OR').toUpperCase() === 'OR';
      var matched = inner.length === 0
        ? true
        : (joinOr
          ? inner.some(function (ir) { return v92EvaluateRule(ir, tagSet, sheetMap); })
          : inner.every(function (ir) { return v92EvaluateRule(ir, tagSet, sheetMap); }));
      return op === 'not_includes' ? !matched : matched;
    }
    if (src === 'tag') {
      var hasTag = tagSet.has(String(rule.key || '').trim());
      return op === 'not_includes' ? !hasTag : hasTag;
    }
    if (src === 'sheet') {
      var sVal = sheetMap && Object.prototype.hasOwnProperty.call(sheetMap, rule.key) ? sheetMap[rule.key] : '';
      var cmpVal = rule.value !== undefined ? rule.value : '';
      if (op === '=') return String(sVal) === String(cmpVal);
      if (op === '!=') return String(sVal) !== String(cmpVal);
      if (op === '>=') return Number(sVal) >= Number(cmpVal);
      if (op === '<=') return Number(sVal) <= Number(cmpVal);
      if (op === 'not_includes') return String(sVal).indexOf(String(cmpVal)) === -1;
      return String(sVal).indexOf(String(cmpVal)) !== -1;
    }
    return true;
  }

  function v92EvaluateCondition(cond, tagSet, sheetMap) {
    if (!cond || typeof cond !== 'object' || cond.type === 'all') return true;
    var rules = Array.isArray(cond.rules) ? cond.rules : [];
    if (!rules.length) return true;
    var isOr = String(cond.operator || 'AND').toUpperCase() === 'OR';
    return isOr
      ? rules.some(function (r) { return v92EvaluateRule(r, tagSet, sheetMap); })
      : rules.every(function (r) { return v92EvaluateRule(r, tagSet, sheetMap); });
  }

  function v92CollectAttachTagsFromBranch(branch) {
    var out = [];
    if (!branch || typeof branch !== 'object') return out;
    var pushFromBtns = function (btns) {
      if (!Array.isArray(btns)) return;
      btns.forEach(function (bt) {
        if (!bt || !Array.isArray(bt.button_actions)) return;
        bt.button_actions.forEach(function (act) {
          if (act && act.target === 'tag' && act.mode === 'attach' && act.tag_name) {
            var tn = String(act.tag_name).trim();
            if (tn && out.indexOf(tn) === -1) out.push(tn);
          }
        });
      });
    };
    if (branch.message) pushFromBtns(branch.message.buttons);
    if (Array.isArray(branch.carousel_cards)) {
      branch.carousel_cards.forEach(function (card) {
        if (card) pushFromBtns(card.buttons);
      });
    }
    return out;
  }

  function v92BuildBranchBadgeText(branch, hasMultiBranch) {
    if (!branch) return '발송 자동 제외';
    var cond = branch.condition || { type: 'all', rules: [] };
    var pri = Number(branch.priority) || 1;
    if (!hasMultiBranch && cond.type === 'all') return '전체';
    if (cond.type === 'all') return pri + '순위 · 전체';
    var summary = String(cond.summary_ko || '');
    var intent = String(branch.intent_badge || '');
    if (cond.type === 'remaining_all') {
      if (/미참석|다시보기|부활/.test(intent + ' ' + summary)) return pri + '순위 · 미참석 부활';
      if (/쿠션|오프라인/.test(intent + ' ' + summary)) return pri + '순위 · 미확인·쿠션';
      return pri + '순위 · 나머지 전체';
    }
    var rules = Array.isArray(cond.rules) ? cond.rules : [];
    var flatKeys = [];
    rules.forEach(function (r) {
      if (!r) return;
      if (r.source === 'tag' && r.op !== 'not_includes') flatKeys.push(r.key);
      if (r.source === 'group' && Array.isArray(r.rules)) {
        r.rules.forEach(function (ir) {
          if (ir && ir.source === 'tag' && ir.op !== 'not_includes') flatKeys.push(ir.key);
        });
      }
    });
    if (flatKeys.indexOf('라이브입장') !== -1 && flatKeys.indexOf('다시보기') !== -1) return pri + '순위 · 참석·다시보기';
    if (flatKeys.indexOf('라이브입장') !== -1) return pri + '순위 · 참석자';
    if (flatKeys.indexOf('고관심') !== -1 && flatKeys.indexOf('예약관심') !== -1) return pri + '순위 · 예약·고관심';
    if (flatKeys.indexOf('고관심') !== -1) return pri + '순위 · 고관심';
    if (flatKeys.indexOf('예약관심') !== -1) return pri + '순위 · 예약관심';
    if (flatKeys.indexOf('수신동의') !== -1) return pri + '순위 · 채널 미추가 M형';
    return pri + '순위 · 조건 충족';
  }

  /* ── [V9.2 과제 1-1] 탭 4(바로 즉시 포함) + 탭 5 시간순 통합 타임라인 어셈블러 ── */
  CONSULT.buildUnifiedSeriesTimeline = function (campaignOrAdmin5, opts) {
    opts = opts || {};
    var input = (campaignOrAdmin5 && typeof campaignOrAdmin5 === 'object') ? campaignOrAdmin5 : {};
    var a5 = null;
    var coreCtx = null;

    if (input.admin_tab4_interval || input.admin_tab5_date) {
      a5 = v91DeepClone(input);
      coreCtx = CONSULT.normalizeCampaignCoreContext(opts.coreContext || {});
    } else if (input.admin_5tabs && input.admin_5tabs.admin_tab4_interval) {
      a5 = v91DeepClone(input.admin_5tabs);
      coreCtx = CONSULT.normalizeCampaignCoreContext(
        opts.coreContext || input.campaign_core_context || (input.meta && input.meta.campaign_core_context) || {}
      );
    } else {
      // 구형 V8.9 이하 레거시 페이로드 자동 승격
      var clonedLegacy = v91DeepClone(input);
      CONSULT.syncAdmin5TabsWithLegacyPayload(clonedLegacy, { direction: 'legacy_to_admin' });
      a5 = clonedLegacy.admin_5tabs;
      coreCtx = CONSULT.normalizeCampaignCoreContext(clonedLegacy.campaign_core_context || {});
    }

    var t4 = (a5 && a5.admin_tab4_interval) ? a5.admin_tab4_interval : { enabled: true, exclude_weekdays: [], slots: [] };
    var t5 = (a5 && a5.admin_tab5_date) ? a5.admin_tab5_date : { enabled: false, slots: [] };
    var t4Slots = Array.isArray(t4.slots) ? t4.slots : [];
    var t5Slots = (t5.enabled !== false && Array.isArray(t5.slots)) ? t5.slots : [];

    // 기준 신청 시각 산정 (지정일 발송이 있으면 가장 이른 발송일 4일 전 10:00 기준, 없으면 2027-01-10 10:00)
    var baseApplyMs = Date.UTC(2027, 0, 10, 10, 0, 0);
    if (opts.baseApplyDatetime) {
      var bp = v91ParseDatetimeParts(opts.baseApplyDatetime);
      baseApplyMs = Date.UTC(bp.y, bp.mo - 1, bp.d, bp.h, bp.mi, 0);
    } else if (t5Slots.length > 0) {
      var earliestT5 = Infinity;
      t5Slots.forEach(function (sl) {
        if (!sl || !sl.send_datetime) return;
        var sp = v91ParseDatetimeParts(sl.send_datetime);
        var ms = Date.UTC(sp.y, sp.mo - 1, sp.d, sp.h, sp.mi, 0);
        if (ms < earliestT5) earliestT5 = ms;
      });
      if (isFinite(earliestT5)) {
        baseApplyMs = earliestT5 - (4 * 86400000);
      }
    }

    var exDays = Array.isArray(t4.exclude_weekdays) ? t4.exclude_weekdays.filter(Boolean) : [];
    var exNoteCommon = exDays.length > 0 ? ('제외 요일(' + exDays.join('·') + ') 발송 건너뜀') : '';
    var items = [];

    // 1) 탭 4 (간격발송: 0번 '바로 즉시' + 1..N번 '바로 앞 메시지로부터' 누적 계산)
    var cumDays = 0;
    var prevMs = baseApplyMs;
    t4Slots.forEach(function (sl, sIdx) {
      if (!sl || typeof sl !== 'object') return;
      var isImm = sIdx === 0 || sl.delay_type === 'immediate' || sl.timing_base === 'after_apply';
      var branches = (Array.isArray(sl.branches) ? v91DeepClone(sl.branches) : []).sort(function (a, b) {
        return (Number(a && a.priority) || 9) - (Number(b && b.priority) || 9);
      });
      var hasMulti = branches.length > 1 || branches.some(function (b) { return b && b.condition && b.condition.type !== 'all'; });

      if (isImm && sIdx === 0) {
        items.push({
          timelineId: 'admin_tab4_interval:0',
          sourceTab: 'admin_tab4_interval',
          slotIndex: 0,
          isImmediate: true,
          isNightEventPost: false,
          timingLabel: '바로 즉시',
          slotLabel: sanitizeText(sl.label || '바로 즉시'),
          sendDatetime: '',
          sendTime: '신청 직후',
          daysAfter: 0,
          cumulativeDays: 0,
          sortTimestampMs: -1,
          excludeWeekdaysNote: exDays.length > 0 ? '즉시 발송 (요일 제외 미적용)' : '',
          why_this_timing: sanitizeText(sl.why_this_timing || sl.ai_rationale || (branches[0] && (branches[0].why_this_timing || branches[0].ai_rationale)) || '').trim(),
          ai_rationale: sanitizeText(sl.ai_rationale || sl.why_this_timing || (branches[0] && (branches[0].ai_rationale || branches[0].why_this_timing)) || '').trim(),
          branches: branches,
          hasMultiBranch: hasMulti
        });
      } else {
        var dAfter = Math.max(1, Math.min(30, Number(sl.days_after) || 1));
        cumDays += dAfter;
        var sTime = String(sl.send_time || '10:00').trim();
        var tMin = v91ParseTimeMinutes(sTime);
        var hh = tMin !== null ? Math.floor(tMin / 60) : 10;
        var mi = tMin !== null ? (tMin % 60) : 0;
        var nextDt = new Date(prevMs + dAfter * 86400000);
        nextDt.setUTCHours(hh, mi, 0, 0);
        prevMs = nextDt.getTime();
        var p2 = function (n) { return String(n).padStart(2, '0'); };
        var hhmmStr = p2(hh) + ':' + p2(mi);

        items.push({
          timelineId: 'admin_tab4_interval:' + sIdx,
          sourceTab: 'admin_tab4_interval',
          slotIndex: sIdx,
          isImmediate: false,
          isNightEventPost: false,
          timingLabel: '+' + cumDays + '일 뒤 ' + hhmmStr,
          slotLabel: sanitizeText(sl.label || ('바로 앞 메시지로부터 ' + dAfter + '일 뒤 ' + hhmmStr)),
          sendDatetime: v91FormatUtcParts(nextDt),
          sendTime: hhmmStr,
          daysAfter: dAfter,
          cumulativeDays: cumDays,
          sortTimestampMs: prevMs,
          excludeWeekdaysNote: exNoteCommon,
          why_this_timing: sanitizeText(sl.why_this_timing || sl.ai_rationale || (branches[0] && (branches[0].why_this_timing || branches[0].ai_rationale)) || '').trim(),
          ai_rationale: sanitizeText(sl.ai_rationale || sl.why_this_timing || (branches[0] && (branches[0].ai_rationale || branches[0].why_this_timing)) || '').trim(),
          branches: branches,
          hasMultiBranch: hasMulti
        });
      }
    });

    // 2) 탭 5 (날짜발송: 절대 일시 send_datetime 기준)
    t5Slots.forEach(function (sl, sIdx) {
      if (!sl || typeof sl !== 'object') return;
      var sp = v91ParseDatetimeParts(sl.send_datetime || '');
      var slotMs = Date.UTC(sp.y, sp.mo - 1, sp.d, sp.h, sp.mi, 0);
      var p2 = function (n) { return String(n).padStart(2, '0'); };
      var hhmm = p2(sp.h) + ':' + p2(sp.mi);
      var branches = (Array.isArray(sl.branches) ? v91DeepClone(sl.branches) : []).sort(function (a, b) {
        return (Number(a && a.priority) || 9) - (Number(b && b.priority) || 9);
      });
      var hasMulti = branches.length > 1 || branches.some(function (b) { return b && b.condition && b.condition.type !== 'all'; });

      items.push({
        timelineId: 'admin_tab5_date:' + sIdx,
        sourceTab: 'admin_tab5_date',
        slotIndex: sIdx,
        isImmediate: false,
        isNightEventPost: !!sl.is_night_event_post,
        timingLabel: v92BuildDateSlotTimingPill(sl, coreCtx),
        koreanDatetime: v92FormatKoreanDateTime(sl.send_datetime || ''),
        slotLabel: sanitizeText(sl.label || ('지정일 발송 #' + (sIdx + 1))),
        sendDatetime: String(sl.send_datetime || ''),
        sendTime: hhmm,
        daysAfter: 0,
        cumulativeDays: 0,
        sortTimestampMs: slotMs,
        excludeWeekdaysNote: '',
        why_this_timing: sanitizeText(sl.why_this_timing || sl.ai_rationale || (branches[0] && (branches[0].why_this_timing || branches[0].ai_rationale)) || '').trim(),
        ai_rationale: sanitizeText(sl.ai_rationale || sl.why_this_timing || (branches[0] && (branches[0].ai_rationale || branches[0].why_this_timing)) || '').trim(),
        branches: branches,
        hasMultiBranch: hasMulti
      });
    });

    // 3) 기준 시각 대비 시간순 통합 정렬 (admin_tab4_interval.slots[0] '바로 즉시'는 항상 최상단 1번째 고정)
    items.sort(function (a, b) {
      var aPin = (a.sourceTab === 'admin_tab4_interval' && a.slotIndex === 0) ? 0 : 1;
      var bPin = (b.sourceTab === 'admin_tab4_interval' && b.slotIndex === 0) ? 0 : 1;
      if (aPin !== bPin) return aPin - bPin;
      if (a.sortTimestampMs !== b.sortTimestampMs) return a.sortTimestampMs - b.sortTimestampMs;
      if (a.sourceTab !== b.sourceTab) return a.sourceTab === 'admin_tab4_interval' ? -1 : 1;
      return a.slotIndex - b.slotIndex;
    });

    if (items.length > 15) {
      items = items.slice(0, 15);
    }
    items.forEach(function (it, idx) {
      it.timelineIndex = idx;
      it.displayStep = idx + 1;
      if (!it.ai_rationale && !it.why_this_timing && typeof CONSULT.buildSlotAiRationale === 'function') {
        var autoRat = CONSULT.buildSlotAiRationale(it, (it.branches && it.branches[0]) || null, idx, coreCtx);
        it.why_this_timing = autoRat;
        it.ai_rationale = autoRat;
      }
    });

    return items;
  };

  /* ── [V9.2 과제 1-2] 2대 페르소나 경로 시뮬레이션 평가기 (hot_attended vs cold_missed) ── */
  CONSULT.evaluateTimelineForPersonaPath = function (timelineOrCampaign, pathKey, opts) {
    opts = opts || {};
    var normalizedPath = (String(pathKey || '').trim() === 'cold_missed') ? 'cold_missed' : 'hot_attended';
    var timeline = Array.isArray(timelineOrCampaign)
      ? v91DeepClone(timelineOrCampaign)
      : CONSULT.buildUnifiedSeriesTimeline(timelineOrCampaign, opts);

    var activeTags = new Set();
    if (Array.isArray(opts.initialTags)) {
      opts.initialTags.forEach(function (t) {
        var s = String(t || '').trim();
        if (s) activeTags.add(s);
      });
    }
    var sheetMap = (opts.sheetValues && typeof opts.sheetValues === 'object') ? Object.assign({}, opts.sheetValues) : {};
    var EXCLUDED_AUTO_TAGS = ['결제완료', '상담완료', '수신거부'];

    return timeline.map(function (item) {
      var branches = (Array.isArray(item.branches) ? item.branches : []).slice().sort(function (a, b) {
        return (Number(a && a.priority) || 9) - (Number(b && b.priority) || 9);
      });
      var tagsBefore = Array.from(activeTags);
      var selectedBranch = null;

      for (var i = 0; i < branches.length; i++) {
        var br = branches[i];
        if (!br) continue;
        if (v92EvaluateCondition(br.condition, activeTags, sheetMap)) {
          selectedBranch = v91DeepClone(br);
          break;
        }
      }

      var isSkipped = !selectedBranch;
      var skippedReason = '';
      var skippedBadgeText = '';

      if (isSkipped) {
        skippedReason = item.isNightEventPost
          ? 'night_attended_only_excluded'
          : 'unengaged_condition_excluded';
        skippedBadgeText = '🔕 미참석·무관심 고객 발송 자동 제외 (야간 스팸·채널 차단 방지)';
      } else if (normalizedPath === 'hot_attended') {
        // 참석·고관심 페르소나는 안내·입장·사례 버튼을 순차 클릭하며 태그를 획득 (단, 결제완료/상담완료는 미획득 상태 유지)
        var gained = v92CollectAttachTagsFromBranch(selectedBranch);
        gained.forEach(function (tn) {
          if (EXCLUDED_AUTO_TAGS.indexOf(tn) === -1) {
            activeTags.add(tn);
          }
        });
      }

      return Object.assign({}, item, {
        personaPath: normalizedPath,
        simulatedTagsBefore: tagsBefore,
        simulatedTagsAfter: Array.from(activeTags),
        selectedBranch: selectedBranch,
        selectedBranchPriority: selectedBranch ? (Number(selectedBranch.priority) || 1) : null,
        branchBadgeText: isSkipped ? '발송 자동 제외' : v92BuildBranchBadgeText(selectedBranch, !!item.hasMultiBranch),
        isSkippedForPath: isSkipped,
        skippedReason: skippedReason,
        skippedBadgeText: skippedBadgeText
      });
    });
  };

  /* ── [V9.2 과제 3-3] 원본 슬롯 정확 역매핑 인라인 업데이트 & 규격 교정·레거시 양방향 동기화 ── */
  CONSULT.updateUnifiedTimelineSlot = function (campaignInput, coords, patch, opts) {
    opts = opts || {};
    var mutate = opts.mutate !== false;
    var master = mutate
      ? (campaignInput && typeof campaignInput === 'object' ? campaignInput : {})
      : v91DeepClone(campaignInput && typeof campaignInput === 'object' ? campaignInput : {});

    if (!master.admin_5tabs || !master.admin_5tabs.admin_tab4_interval) {
      CONSULT.syncAdmin5TabsWithLegacyPayload(master, { direction: 'legacy_to_admin' });
    }

    var c = (coords && typeof coords === 'object') ? coords : {};
    var p = (patch && typeof patch === 'object') ? patch : {};
    var sourceTab = (c.sourceTab === 'admin_tab5_date') ? 'admin_tab5_date' : 'admin_tab4_interval';
    var slotIndex = Math.max(0, Number(c.slotIndex) || 0);
    var branchPriority = Number(c.branchPriority || c.priority) || 1;

    var tabObj = master.admin_5tabs && master.admin_5tabs[sourceTab];
    if (!tabObj || !Array.isArray(tabObj.slots) || !tabObj.slots[slotIndex]) {
      return { ok: false, error: 'SLOT_NOT_FOUND', campaign: master };
    }
    var slot = tabObj.slots[slotIndex];
    if (!Array.isArray(slot.branches) || !slot.branches.length) {
      return { ok: false, error: 'BRANCH_NOT_FOUND', campaign: master };
    }

    var targetBranch = slot.branches.find(function (br) {
      return br && Number(br.priority) === branchPriority;
    }) || slot.branches[0];

    var tpl = targetBranch.template_type || 'public_alimtalk';
    var isAlimtalk = (tpl === 'public_alimtalk' || tpl === 'custom_alimtalk');

    if (tpl === 'brand_carousel') {
      if (Array.isArray(p.carousel_cards) && p.carousel_cards.length) {
        targetBranch.carousel_cards = p.carousel_cards.slice(0, 6).map(function (cardIn, ci) {
          var prevCard = (Array.isArray(targetBranch.carousel_cards) && targetBranch.carousel_cards[ci]) || {};
          var headerClean = v91TrimChars(String(cardIn.header !== undefined ? cardIn.header : (prevCard.header || '')).replace(/[\r\n]+/g, ' '), 20);
          var bodyClean = v91TrimChars(v91ClampLineBreaks(cardIn.body !== undefined ? cardIn.body : (prevCard.body || ''), 10), 180);
          var srcBtns = Array.isArray(cardIn.buttons) ? cardIn.buttons : (Array.isArray(prevCard.buttons) ? prevCard.buttons : []);
          var normBtns = srcBtns.slice(0, 2).map(function (bt, bi) {
            var prevBt = (Array.isArray(prevCard.buttons) && prevCard.buttons[bi]) || {};
            return {
              label: v91TrimChars(bt && bt.label !== undefined ? bt.label : (prevBt.label || '자세히보기'), 8) || '자세히보기',
              link_type: 'web_link',
              url: v91NormalizeUrl((bt && bt.url) || prevBt.url || V91_DEFAULT_FALLBACK_URL, 140),
              button_actions: v91NormalizeActionsList((bt && bt.button_actions) || prevBt.button_actions || [])
            };
          });
          if (!normBtns.length) {
            normBtns = [{ label: '자세히보기', link_type: 'web_link', url: V91_DEFAULT_FALLBACK_URL, button_actions: [] }];
          }
          return Object.assign({}, prevCard, {
            card_index: ci + 1,
            image_url: cardIn.image_url !== undefined ? cardIn.image_url : (prevCard.image_url || null),
            prompt_ko: cardIn.prompt_ko !== undefined ? sanitizeText(cardIn.prompt_ko) : (prevCard.prompt_ko || ''),
            header: headerClean,
            body: bodyClean,
            buttons: normBtns
          });
        });
      } else if (typeof p.cardIndex === 'number' && Array.isArray(targetBranch.carousel_cards) && targetBranch.carousel_cards[p.cardIndex]) {
        var ciSingle = p.cardIndex;
        var prevC = targetBranch.carousel_cards[ciSingle];
        if (p.header !== undefined) prevC.header = v91TrimChars(String(p.header).replace(/[\r\n]+/g, ' '), 20);
        if (p.body !== undefined) prevC.body = v91TrimChars(v91ClampLineBreaks(p.body, 10), 180);
        if (Array.isArray(p.buttons)) {
          prevC.buttons = p.buttons.slice(0, 2).map(function (bt, bi) {
            var pb = (Array.isArray(prevC.buttons) && prevC.buttons[bi]) || {};
            return {
              label: v91TrimChars(bt && bt.label !== undefined ? bt.label : (pb.label || '자세히보기'), 8) || '자세히보기',
              link_type: 'web_link',
              url: v91NormalizeUrl((bt && bt.url) || pb.url || V91_DEFAULT_FALLBACK_URL, 140),
              button_actions: v91NormalizeActionsList((bt && bt.button_actions) || pb.button_actions || [])
            };
          });
        }
      }
      if (p.title !== undefined && targetBranch.message) {
        targetBranch.message.title = sanitizeText(p.title).trim();
      }
    } else {
      if (!targetBranch.message || typeof targetBranch.message !== 'object') {
        targetBranch.message = { title: '', body: '', image_url: null, prompt_ko: '', sheet_fallbacks: {}, buttons: [], unsubscribe_footer_btn: false };
      }
      if (isAlimtalk && p.alimtalk_variable_map && typeof p.alimtalk_variable_map === 'object') {
        // [Stage 5] 알림톡 고정 상수·버튼명 완전 잠금 & #{변수} 전용 안전 재조립
        if (!targetBranch.alimtalk_paste_spec || typeof targetBranch.alimtalk_paste_spec !== 'object') {
          var initRaw = String(targetBranch.message.body || '');
          var parsedInit = CONSULT.parsePublicAlimtalkTemplate(initRaw);
          targetBranch.alimtalk_paste_spec = {
            raw_template_text: initRaw,
            locked_constants: parsedInit.locked_constants,
            variable_map: {}
          };
        }
        var spec = targetBranch.alimtalk_paste_spec;
        if (!spec.raw_template_text) {
          spec.raw_template_text = String(targetBranch.message.body || '');
        }
        var prevVarMap = (spec.variable_map && typeof spec.variable_map === 'object') ? spec.variable_map : {};
        var nextVarMap = Object.assign({}, prevVarMap);
        Object.keys(p.alimtalk_variable_map).forEach(function (vk) {
          var cleanKey = String(vk || '').trim();
          if (!cleanKey || /^(?:이름|고객명|성함|신청자명|회원명|고객이름)$/.test(cleanKey)) return;
          nextVarMap[cleanKey] = v91SanitizeAlimtalkText(p.alimtalk_variable_map[vk], '맞춤 안내');
        });
        spec.variable_map = nextVarMap;
        var reassembledBody = CONSULT.renderMergedPublicAlimtalk(spec.raw_template_text, nextVarMap);
        if (reassembledBody && typeof reassembledBody.merged_text === 'string') {
          targetBranch.message.body = v91SanitizeAlimtalkText(reassembledBody.merged_text, '맞춤 안내');
        }
        if (spec.header_title) {
          var reassembledHdr = CONSULT.renderMergedPublicAlimtalk(spec.header_title, nextVarMap);
          if (reassembledHdr && typeof reassembledHdr.merged_text === 'string') {
            targetBranch.message.title = v91SanitizeAlimtalkText(reassembledHdr.merged_text, '맞춤 안내');
          }
        }
      } else {
        if (p.title !== undefined) {
          targetBranch.message.title = isAlimtalk
            ? v91SanitizeAlimtalkText(p.title, '맞춤 안내')
            : sanitizeText(p.title).trim();
        }
        if (p.body !== undefined) {
          var nextBody = isAlimtalk
            ? v91SanitizeAlimtalkText(p.body, '맞춤 안내')
            : sanitizeText(p.body);
          if (tpl === 'free_friendtalk') {
            var hasVis = !!(targetBranch.message.image_url || targetBranch.message.prompt_ko);
            nextBody = v91TrimChars(nextBody, hasVis ? 400 : 1000);
          }
          targetBranch.message.body = nextBody;
          if (targetBranch.alimtalk_paste_spec && typeof targetBranch.alimtalk_paste_spec === 'object') {
            targetBranch.alimtalk_paste_spec.raw_template_text = nextBody;
          }
        }
        if (Array.isArray(p.buttons) && !isAlimtalk) {
          var prevBtns = Array.isArray(targetBranch.message.buttons) ? targetBranch.message.buttons : [];
          targetBranch.message.buttons = p.buttons.slice(0, 5).map(function (bt, bi) {
            var prevB = prevBtns[bi] || {};
            return v91NormalizeButton({
              label: bt && bt.label !== undefined ? bt.label : (prevB.label || '자세히 보기'),
              link_type: (bt && bt.link_type) || prevB.link_type || 'web_link',
              url: (bt && bt.url) || prevB.url || V91_DEFAULT_FALLBACK_URL,
              button_actions: (bt && bt.button_actions) || prevB.button_actions || []
            }, tpl);
          }).filter(Boolean);
        }
      }
      if (p.sheet_fallbacks && typeof p.sheet_fallbacks === 'object') {
        var nextFb = Object.assign({}, targetBranch.message.sheet_fallbacks || {});
        Object.keys(p.sheet_fallbacks).forEach(function (sfKey) {
          nextFb[sfKey] = trimFallbackText20(p.sheet_fallbacks[sfKey], '맞춤 안내');
        });
        targetBranch.message.sheet_fallbacks = nextFb;
      }
      if (typeof p.unsubscribe_footer_btn === 'boolean' && !isAlimtalk) {
        targetBranch.message.unsubscribe_footer_btn = p.unsubscribe_footer_btn;
      }
    }

    if (p.intent_badge !== undefined) {
      targetBranch.intent_badge = sanitizeText(p.intent_badge).trim();
    }

    // 매뉴얼 하드 규격 자동 검증·교정 + 레거시 5키(tab3_first_alimtalk / tab4 / tab5) 양방향 동기화
    var repaired = CONSULT.validateAndRepairSeriesCompliance(master);
    master.admin_5tabs = repaired.admin_5tabs;
    master.compliance_report = repaired.compliance_report;
    CONSULT.syncAdmin5TabsWithLegacyPayload(master, { direction: 'admin_to_legacy' });

    var coreCtx = CONSULT.normalizeCampaignCoreContext(
      master.campaign_core_context || (master.meta && master.meta.campaign_core_context) || {}
    );
    var sm = CONSULT.computeSeriesStrategyMeta(master.admin_5tabs, coreCtx);
    master.series_strategy_meta = sm;
    if (!master.meta || typeof master.meta !== 'object') master.meta = {};
    master.meta.series_strategy_meta = sm;

    return {
      ok: true,
      sourceTab: sourceTab,
      slotIndex: slotIndex,
      branchPriority: targetBranch.priority,
      complianceReport: master.compliance_report,
      campaign: master
    };
  };

  /* ═══════════════════════════════════════════════════════════════════════════
   * V9.3 공사 4단계:
   *  1) 공용 100종 알림톡 붙여넣기 #{변수} 자동 추출·고정상수 잠금 파서 (parsePublicAlimtalkTemplate)
   *  2) 현재 슬롯 초안 -> 변수 지능 매핑기 (autoMapPublicAlimtalkVariables)
   *  3) 실시간 합본 미리보기 & 광고 금지어 감지기 (renderMergedPublicAlimtalk)
   *  4) Pro 신규 맞춤 알림톡 [고정 상수 + #{변수}] & [검수 예시값] 생성기 (buildProCustomAlimtalkSubmissionDraft)
   *  5) 첫 20명 세팅용 어드민 수동 체크리스트 집계기 (buildAdminSettingChecklist)
   * ═══════════════════════════════════════════════════════════════════════════ */
  var V93_DEFAULT_PUBLIC_ALIMTALK_FAVORITES = [
    {
      id: 'preset_public_event_confirm',
      name: '[공용] 특강·라이브 신청 확인',
      raw_template_text: '안녕하세요 #{고객명}님,\n신청하신 #{특강명} 일시는 #{일시}입니다.\n사전 안내 및 입장 링크는 아래에서 확인해 주세요.\n안내 링크: #{안내링크}',
      is_preset: true
    },
    {
      id: 'preset_public_case_guide',
      name: '[공용] 사례·가이드 자료 전달',
      raw_template_text: '#{고객명}님, 요청하신 #{자료명} 자료를 보내드립니다.\n핵심 내용: #{핵심내용}\n자세한 내용은 아래 버튼에서 바로 확인해 주세요.',
      is_preset: true
    },
    {
      id: 'preset_public_consult_remind',
      name: '[공용] 상담·방문 일정 리마인드',
      raw_template_text: '안녕하세요 #{고객명}님,\n#{브랜드명} #{일정명} 안내드립니다.\n예정 일시: #{일시}\n준비 및 확인 사항: #{확인사항}',
      is_preset: true
    }
  ];

  var V93_ALIMTALK_AD_WARNING_WORDS = [
    '할인', '특가', '쿠폰', '이벤트', '선착순', '무료 증정', '무료증정',
    '마감 임박', '마감임박', '최저가', '프로모션', '파격', '세일', '사은품', '경품', '초특가'
  ];

  function v93DetectAlimtalkAdWarnings(text) {
    var s = String(text || '');
    var found = [];
    if (/\uB274\uC2A4\uB808\uD130/.test(s)) found.push(TOSS_BANNED_LIT);
    V93_ALIMTALK_AD_WARNING_WORDS.forEach(function (w) {
      if (s.indexOf(w) !== -1 && found.indexOf(w) === -1) found.push(w);
    });
    return found;
  }

  CONSULT.getDefaultPublicAlimtalkFavorites = function () {
    return v91DeepClone(V93_DEFAULT_PUBLIC_ALIMTALK_FAVORITES);
  };

  CONSULT.parsePublicAlimtalkTemplate = function (rawTemplateText) {
    var raw = String(rawTemplateText == null ? '' : rawTemplateText).replace(/\r\n/g, '\n');
    var segments = [];
    var lockedConstants = [];
    var variables = [];
    var variableOccurrences = [];
    var re = /#\{([^{}\r\n]+)\}/g;
    var lastIdx = 0;
    var m;

    while ((m = re.exec(raw)) !== null) {
      if (m.index > lastIdx) {
        var constPart = raw.slice(lastIdx, m.index);
        segments.push({ type: 'constant', text: constPart, locked: true });
        lockedConstants.push(constPart);
      }
      var varName = String(m[1] || '').trim();
      var token = m[0];
      var isSheetVar = varName.charAt(0) === '@';
      var isAutoKakao = varName === '이름';
      segments.push({
        type: 'variable',
        name: varName,
        token: token,
        is_sheet_var: isSheetVar,
        is_auto_kakao: isAutoKakao
      });
      variableOccurrences.push({ name: varName, token: token, index: m.index });
      if (varName && variables.indexOf(varName) === -1) {
        variables.push(varName);
      }
      lastIdx = m.index + token.length;
    }

    if (lastIdx < raw.length) {
      var tailConst = raw.slice(lastIdx);
      segments.push({ type: 'constant', text: tailConst, locked: true });
      lockedConstants.push(tailConst);
    }

    return {
      raw_template_text: raw,
      segments: segments,
      locked_constants: lockedConstants,
      variables: variables,
      variable_occurrences: variableOccurrences,
      has_variables: variables.length > 0
    };
  };

  CONSULT.autoMapPublicAlimtalkVariables = function (variableNames, slotDraftCtx) {
    var names = Array.isArray(variableNames) ? variableNames : [];
    var ctx = (slotDraftCtx && typeof slotDraftCtx === 'object') ? slotDraftCtx : {};
    var coreCtx = ctx.coreContext ? CONSULT.normalizeCampaignCoreContext(ctx.coreContext) : null;
    var brandName = sanitizeText(ctx.brandName || (coreCtx && coreCtx.core_offer && coreCtx.core_offer.name) || '브랜드').trim();
    var title = sanitizeText(ctx.title || (coreCtx && coreCtx.lead_magnet) || (brandName + ' 안내')).trim();
    var body = sanitizeText(ctx.body || '').trim();
    var bodyOneLine = body.replace(/\s*\r?\n\s*/g, ' ').trim();
    var datetimeStr = sanitizeText(ctx.sendDatetime || (coreCtx && coreCtx.event_datetime) || '신청 확인 후 안내').trim();
    var btnUrl = sanitizeText(ctx.buttonUrl || V91_DEFAULT_FALLBACK_URL).trim();
    var sheetVar = (coreCtx && coreCtx.qualifying_question && coreCtx.qualifying_question.sheet_var)
      ? coreCtx.qualifying_question.sheet_var
      : (ctx.sheetVar || '#{@my.고민유형}');

    var out = {};
    names.forEach(function (vn) {
      var k = String(vn || '').trim();
      if (!k) return;
      if (ctx.existingValues && ctx.existingValues[k] !== undefined && String(ctx.existingValues[k]).trim() !== '') {
        out[k] = String(ctx.existingValues[k]);
        return;
      }
      if (k.charAt(0) === '@') {
        out[k] = '#{' + k + '}';
      } else if (/^(이름|고객명|성함|신청자명|회원명)$/.test(k) || /고객명|신청자/.test(k)) {
        out[k] = '#{이름}';
      } else if (/특강|행사|세미나|강의|자료명|가이드|제목|프로그램|캠페인|일정명/.test(k)) {
        out[k] = v91TrimChars(title, 40);
      } else if (/일시|날짜|시간|일정/.test(k)) {
        out[k] = datetimeStr || '일정 안내 확인';
      } else if (/링크|주소|url/i.test(k)) {
        out[k] = btnUrl || V91_DEFAULT_FALLBACK_URL;
      } else if (/브랜드|채널|상호|업체/.test(k)) {
        out[k] = brandName;
      } else if (/고민|유형|관심|주제|항목/.test(k)) {
        out[k] = sheetVar;
      } else if (/장소|위치/.test(k)) {
        out[k] = '온라인 라이브 / 상세 안내 확인';
      } else {
        var cleanedSnippet = v91SanitizeAlimtalkText(bodyOneLine || title, title);
        out[k] = v91TrimChars(cleanedSnippet, 60);
      }
    });
    return out;
  };

  CONSULT.renderMergedPublicAlimtalk = function (rawTemplateText, variableValues) {
    var parsed = CONSULT.parsePublicAlimtalkTemplate(rawTemplateText);
    var vals = (variableValues && typeof variableValues === 'object') ? variableValues : {};
    var missing = [];
    var mergedParts = parsed.segments.map(function (seg) {
      if (seg.type === 'constant') return seg.text;
      var rawVal = Object.prototype.hasOwnProperty.call(vals, seg.name) ? vals[seg.name] : '';
      var strVal = String(rawVal == null ? '' : rawVal);
      if (!strVal.trim()) {
        if (missing.indexOf(seg.name) === -1) missing.push(seg.name);
        return seg.token;
      }
      return strVal;
    });
    var mergedText = mergedParts.join('');
    var adWarnings = v93DetectAlimtalkAdWarnings(mergedText);
    return {
      merged_text: mergedText,
      parsed: parsed,
      locked_constants: parsed.locked_constants.slice(),
      variables: parsed.variables.slice(),
      missing_variables: missing,
      ad_warnings: adWarnings,
      has_ad_warning: adWarnings.length > 0,
      char_count: Array.from(mergedText).length
    };
  };

  CONSULT.buildProCustomAlimtalkSubmissionDraft = function (slotDraft, opts) {
    opts = opts || {};
    var draft = (slotDraft && typeof slotDraft === 'object') ? slotDraft : {};
    var coreCtx = opts.coreContext ? CONSULT.normalizeCampaignCoreContext(opts.coreContext) : null;
    var brandName = sanitizeText(opts.brandName || draft.brandName || '브랜드').trim() || '브랜드';
    var rawTitle = sanitizeText(draft.title || (brandName + ' 신청 안내')).trim();
    var rawBody = sanitizeText(draft.body || '').trim();
    var cleanTitle = v91SanitizeAlimtalkText(rawTitle, brandName + ' 안내');
    var cleanBody = v91SanitizeAlimtalkText(rawBody || (brandName + ' 신청 확인 및 맞춤 안내드립니다.'), brandName + ' 안내');
    var buttons = Array.isArray(draft.buttons) ? draft.buttons : [];
    var primaryBtn = buttons[0] || { label: '상세 안내 확인', url: V91_DEFAULT_FALLBACK_URL };
    var cleanBtnLabel = v91TrimChars(v91SanitizeAlimtalkText(primaryBtn.label || '상세 안내 확인', '안내 확인'), 14) || '상세 안내 확인';
    var cleanBtnUrl = v91NormalizeUrl(primaryBtn.url || V91_DEFAULT_FALLBACK_URL, 140);
    var scheduleExample = sanitizeText(draft.sendDatetime || (coreCtx && coreCtx.event_datetime) || '2027-01-20 10:00').trim();
    var sheetVar = (coreCtx && coreCtx.qualifying_question && coreCtx.qualifying_question.sheet_var) || '#{@my.고민유형}';
    var sheetFb = (coreCtx && coreCtx.qualifying_question && coreCtx.qualifying_question.fallback_text) || '맞춤 안내';

    // 고정 상수 구간 + #{변수} 분리 표준 검수 양식 자동 생성
    var templateName = '[Pro 맞춤] ' + v91TrimChars(brandName + ' ' + cleanTitle, 28);
    var templateSkeleton = [
      '안녕하세요 #{이름}님,',
      brandName + '에서 신청하신 #{안내제목} 관련 안내드립니다.',
      '',
      '■ 핵심 안내: #{핵심안내}',
      '■ 확인 일정: #{일정안내}',
      '',
      '아래 버튼을 통해 상세 안내 내용을 확인해 주세요.'
    ].join('\n');

    var sanitizedSummary = v91TrimChars(cleanBody.replace(/#\{[^}]+\}/g, '').replace(/\s+/g, ' ').trim() || cleanTitle, 90);
    var variableExamples = {
      '이름': '홍길동',
      '안내제목': v91TrimChars(cleanTitle, 30),
      '핵심안내': sanitizedSummary || (sheetFb + ' 기준 핵심 요약 자료'),
      '일정안내': scheduleExample
    };

    var removedAdWords = v93DetectAlimtalkAdWarnings(rawTitle + ' ' + rawBody);
    var parsedSkeleton = CONSULT.parsePublicAlimtalkTemplate(templateSkeleton);

    var copyLines = [
      '[Pro 신규 맞춤 알림톡 검수 신청안]',
      '- 템플릿명: ' + templateName,
      '- 공개 범위: 일부채널 (Pro 전용 · 브랜드 로고 헤더 선택 가능)',
      '- 광고성 정화 결과: ' + (removedAdWords.length ? ('감지된 광고 표현(' + removedAdWords.join(', ') + ') 정보성 자동 정화 완료') : '순수 정보성 적합'),
      '',
      '[1] 고정 상수 + #{변수} 분리 본문 (어드민 등록용)',
      templateSkeleton,
      '',
      '[2] 카카오 검수 신청용 변수 예시값',
      Object.keys(variableExamples).map(function (k) {
        return '- #{' + k + '} : ' + variableExamples[k];
      }).join('\n'),
      '',
      '[3] 버튼 구성 (웹링크)',
      '- 버튼명: ' + cleanBtnLabel,
      '- 연결 URL: ' + cleanBtnUrl,
      '',
      '[참고] 검수(통상 최대 3영업일) 대기 중에는 [공용 템플릿 붙여넣기]로 먼저 오픈 후 승인 완료 시 즉시 교체하세요.'
    ];

    return {
      template_name: templateName,
      template_skeleton: templateSkeleton,
      locked_constants: parsedSkeleton.locked_constants,
      variables: parsedSkeleton.variables,
      variable_examples: variableExamples,
      sanitized_title: cleanTitle,
      sanitized_body: cleanBody,
      removed_ad_words: removedAdWords,
      button: { label: cleanBtnLabel, url: cleanBtnUrl },
      sheet_var_hint: sheetVar,
      copy_text: copyLines.join('\n')
    };
  };

  CONSULT.buildAdminSettingChecklist = function (campaignOrAdmin5) {
    var input = (campaignOrAdmin5 && typeof campaignOrAdmin5 === 'object') ? campaignOrAdmin5 : {};
    var a5 = null;
    var coreCtx = null;
    if (input.admin_tab4_interval || input.admin_tab5_date) {
      a5 = input;
      coreCtx = CONSULT.normalizeCampaignCoreContext({});
    } else if (input.admin_5tabs && typeof input.admin_5tabs === 'object') {
      a5 = input.admin_5tabs;
      coreCtx = CONSULT.normalizeCampaignCoreContext(input.campaign_core_context || (input.meta && input.meta.campaign_core_context) || {});
    } else {
      var cloned = v91DeepClone(input);
      CONSULT.syncAdmin5TabsWithLegacyPayload(cloned, { direction: 'legacy_to_admin' });
      a5 = cloned.admin_5tabs || {};
      coreCtx = CONSULT.normalizeCampaignCoreContext(cloned.campaign_core_context || {});
    }

    var carouselSlots = [];
    var buttonActionCount = 0;
    var proReviewCount = 0;
    var sheetFallbackCount = 0;

    var scanSlots = function (slots, tabLabel) {
      if (!Array.isArray(slots)) return;
      slots.forEach(function (sl, sIdx) {
        if (!sl || !Array.isArray(sl.branches)) return;
        sl.branches.forEach(function (br, bIdx) {
          if (!br) return;
          if (br.template_type === 'brand_carousel') {
            carouselSlots.push({
              tab: tabLabel,
              slotIndex: sIdx + 1,
              branchPriority: br.priority || (bIdx + 1),
              cardCount: Array.isArray(br.carousel_cards) ? br.carousel_cards.length : 0,
              label: sl.label || (tabLabel + ' #' + (sIdx + 1))
            });
          }
          if (br.alimtalk_template_mode === 'pro_logo_header' || br.alimtalk_template_mode === 'pro_custom_new') {
            proReviewCount++;
          }
          if (br.message && br.message.sheet_fallbacks && typeof br.message.sheet_fallbacks === 'object') {
            sheetFallbackCount += Object.keys(br.message.sheet_fallbacks).length;
          }
          var btns = (br.message && Array.isArray(br.message.buttons)) ? br.message.buttons : [];
          btns.forEach(function (bt) {
            if (bt && Array.isArray(bt.button_actions) && bt.button_actions.length) {
              buttonActionCount += bt.button_actions.length;
            }
          });
          if (Array.isArray(br.carousel_cards)) {
            br.carousel_cards.forEach(function (c) {
              if (c && Array.isArray(c.buttons)) {
                c.buttons.forEach(function (bt) {
                  if (bt && Array.isArray(bt.button_actions) && bt.button_actions.length) {
                    buttonActionCount += bt.button_actions.length;
                  }
                });
              }
            });
          }
        });
      });
    };

    if (a5.admin_tab4_interval) scanSlots(a5.admin_tab4_interval.slots, '탭 4 간격발송');
    if (a5.admin_tab5_date && a5.admin_tab5_date.enabled !== false) scanSlots(a5.admin_tab5_date.slots, '탭 5 날짜발송');

    // 신청폼 객관식 선저장 액션 집계
    var formSaveFirstActionCount = 0;
    var formQs = (a5.admin_tab3_form && Array.isArray(a5.admin_tab3_form.questions)) ? a5.admin_tab3_form.questions : [];
    formQs.forEach(function (q) {
      var qType = String((q && q.type) || '').trim();
      var isMc = (qType === '객관식 선택' || qType === 'MULTIPLE_CHOICE' || qType === 'multiple_choice');
      if (isMc && Array.isArray(q.options)) {
        q.options.forEach(function (op) {
          var acts = (op && Array.isArray(op.actions) && op.actions.length)
            ? op.actions
            : ((op && Array.isArray(op.actions_after_save)) ? op.actions_after_save : []);
          formSaveFirstActionCount += acts.length;
        });
      }
    });

    var rescue = (a5.admin_tab1_basic && a5.admin_tab1_basic.friendtalk_rescue) || {
      send_fail_alimtalk: true, retry_next_day_9am: true, max_loops: 2
    };
    var strategyMeta = (input.series_strategy_meta) || (input.meta && input.meta.series_strategy_meta) || CONSULT.computeSeriesStrategyMeta(a5, coreCtx);
    var alimtalkCompliance = CONSULT.auditCampaignAlimtalkCompliance(a5);
    var unifiedCostRoas = CONSULT.computeUnifiedCostRoasSummary(a5, coreCtx);
    var costcoComparison = CONSULT.computeCostcoTierCostComparison(a5, coreCtx);
    var v10Economics = (typeof CONSULT.calculateV10MembershipEconomics === 'function')
      ? CONSULT.calculateV10MembershipEconomics(a5, coreCtx, 100)
      : null;
    var oneLineGuide = (strategyMeta && strategyMeta.operator_one_line_guide)
      ? strategyMeta.operator_one_line_guide
      : '결제 완료 고객에게 [결제완료] 태그만 수동 부착하면 후속 마감 메시지가 자동 중단됩니다.';

    var items = [
      {
        id: 'alimtalk_compliance_audit',
        required: alimtalkCompliance.rejection_risk_count > 0 || alimtalkCompliance.review_needed_count > 0,
        count: alimtalkCompliance.total_alimtalk_branches,
        title: alimtalkCompliance.summary_label,
        detail: alimtalkCompliance.rejection_risk_count > 0
          ? ('반려 위험 ' + alimtalkCompliance.rejection_risk_count + '건 감지 — 쿠폰·할인·마감 표현은 [자유작성 친구톡/캐러셀]로 옮기고 알림톡은 정보성 문구 + 웹 브릿지만 유지하세요.')
          : (alimtalkCompliance.review_needed_count > 0
            ? ('신규 검수 필요 ' + alimtalkCompliance.review_needed_count + '건 — 검수 대기 중에는 [공용 템플릿 붙여넣기]로 먼저 오픈 후 승인 시 교체하세요.')
            : '모든 알림톡 슬롯이 순수 정보성 공용 통과 기준을 충족합니다.')
      },
      {
        id: 'unified_cost_roas_summary',
        required: true,
        count: unifiedCostRoas.unified_cost_krw_per_lead,
        title: '💰 단일 원가 예상 발송비 (1인당 약 ' + unifiedCostRoas.unified_cost_krw_per_lead + '원)',
        detail: unifiedCostRoas.summary_ko + ' · ' + costcoComparison.comparison_line_ko
      },
      {
        id: 'brand_carousel_prereg',
        required: carouselSlots.length > 0,
        count: carouselSlots.length,
        title: '브랜드 캐러셀 선등록 (' + carouselSlots.length + '건)',
        detail: carouselSlots.length > 0
          ? ('[템플릿 관리 > 브랜드 템플릿 관리]에서 캐러셀 ' + carouselSlots.length + '건(' + carouselSlots.map(function (c) { return c.label + ' ' + c.cardCount + '장'; }).join(', ') + ')을 먼저 등록한 뒤 탭 4·5에서 연결하세요.')
          : '현재 캠페인에 브랜드 캐러셀 슬롯이 없습니다.'
      },
      {
        id: 'form_save_first_actions',
        required: formSaveFirstActionCount > 0,
        count: formSaveFirstActionCount,
        title: '신청폼 객관식 선저장 후 보기 액션 (' + formSaveFirstActionCount + '건)',
        detail: '탭 3 신청폼에서 객관식 질문을 먼저 [저장]한 뒤 다시 열어 보기별 태그·시트 액션 ' + formSaveFirstActionCount + '건을 등록하세요.'
      },
      {
        id: 'message_button_actions',
        required: buttonActionCount > 0,
        count: buttonActionCount,
        title: '메시지 버튼 클릭 태그 액션 선저장 (' + buttonActionCount + '건)',
        detail: '탭 4·5 각 메시지를 먼저 [저장]한 뒤 다시 열어 버튼 클릭 시 자동 태깅 액션 ' + buttonActionCount + '건을 연결하세요.'
      },
      {
        id: 'tab1_friendtalk_rescue',
        required: true,
        count: rescue.max_loops || 2,
        title: '탭 1 친구톡 실패 2회 자동 구제 루프 체크',
        detail: (rescue.send_fail_alimtalk !== false && rescue.retry_next_day_9am !== false)
          ? '채널 미추가 고객 구제: [친구톡 실패 시 안내 알림톡 발송] + [익일 09시 자동 재발송(최대 ' + (rescue.max_loops || 2) + '회)] 체크 권장'
          : '현재 구제 루프가 비활성화되어 있습니다. 도달률 확보를 위해 활성화를 권장합니다.'
      },
      {
        id: 'operator_manual_tag_guide',
        required: true,
        count: 1,
        title: '운영자 1줄 수동 태그 가이드',
        detail: oneLineGuide
      }
    ];

    var deferredTrustLinks = (coreCtx && Array.isArray(coreCtx.trust_assets))
      ? coreCtx.trust_assets.filter(function (ta) { return ta && ta.deferred_to_admin === true && !String(ta.url || '').trim(); })
      : [];

    if (deferredTrustLinks.length > 0) {
      items.push({
        id: 'deferred_trust_links',
        required: true,
        count: deferredTrustLinks.length,
        title: '🔗 파트너 추후 입력 예정 링크 ' + deferredTrustLinks.length + '건 (어드민 버튼 URL 교체 안내 필요)',
        detail: '파트너가 나중에 어드민에서 직접 입력하기로 선택한 신뢰 자료: ' +
          deferredTrustLinks.map(function (ta) { return ta.label || ta.type; }).join(', ') +
          ' — 세팅 완료 시 어드민 해당 버튼 URL 교체 위치를 안내해 주세요.'
      });
    }

    if (proReviewCount > 0) {
      items.push({
        id: 'pro_alimtalk_review_swap',
        required: true,
        count: proReviewCount,
        title: 'Pro 맞춤 알림톡 카카오 검수 대기 스왑 (' + proReviewCount + '건)',
        detail: '검수(최대 3일) 대기 중에는 [공용 템플릿 붙여넣기]로 먼저 오픈한 뒤 승인 완료 시 교체하세요.'
      });
    }

    var chLink = (coreCtx && coreCtx.kakao_channel_link && typeof coreCtx.kakao_channel_link === 'object')
      ? coreCtx.kakao_channel_link
      : null;
    var chSearchId = chLink ? String(chLink.channel_search_id || '').trim() : '';
    var chAdminEmail = chLink ? String(chLink.admin_invite_email || 'we_actionlearn@naver.com').trim() : 'we_actionlearn@naver.com';
    var chAdminInvited = !!(chLink && chLink.admin_email_invited);
    var partnerAha = sanitizeText((coreCtx && coreCtx.aha_moment) || '').trim();

    if (chSearchId) {
      items.unshift({
        id: 'kakao_channel_link_info',
        required: true,
        count: 1,
        title: '🔑 카톡채널 검색용 아이디: ' + chSearchId + ' (' + chAdminEmail + (chAdminInvited ? ' 초대 확인)' : ' 초대 확인 필요)'),
        detail: '카카오톡 채널 관리자센터 초대를 수락한 뒤 검색용 아이디 [' + chSearchId + ']로 고마워톡 어드민 연동을 완료하세요.'
      });
    }
    if (partnerAha) {
      items.unshift({
        id: 'partner_aha_moment_fuel',
        required: false,
        count: 1,
        title: '💡 파트너 결정적 한 방(Aha Moment): ' + v91TrimChars(partnerAha, 90),
        detail: '고객의 마음이 확 열리는 핵심 증거·비결입니다. 신청페이지 1~3단 카피와 메시지 2~3회차 전환 훅에 최우선 반영하세요.'
      });
    }

    return {
      brand_carousel_count: carouselSlots.length,
      carousel_slots: carouselSlots,
      form_save_first_action_count: formSaveFirstActionCount,
      button_action_count: buttonActionCount,
      sheet_fallback_count: sheetFallbackCount,
      pro_review_count: proReviewCount,
      deferred_trust_links_count: deferredTrustLinks.length,
      deferred_trust_links: deferredTrustLinks,
      friendtalk_rescue_enabled: !!(rescue.send_fail_alimtalk !== false && rescue.retry_next_day_9am !== false),
      operator_one_line_guide: oneLineGuide,
      kakao_channel_link: chLink,
      channel_search_id: chSearchId,
      aha_moment: partnerAha,
      alimtalk_compliance: alimtalkCompliance,
      unified_cost_roas: unifiedCostRoas,
      costco_cost_comparison: costcoComparison,
      v10_membership_economics: v10Economics,
      items: items
    };
  };

  /* =========================================================================
   * [V10.1 과제 2 & 3] AI 시나리오 3안 피칭 아키텍트 + 코스트코형 이원화 단가 비교
   *                    + 감독 한 줄 디렉팅 기반 admin_5tabs 5탭 일괄 역산 컴파일러
   * ========================================================================= */
  var V101_COSTCO_RATES = {
    membership: { alimtalk: 6.5, friendtalk_or_carousel: 18.5, brand_m_type: 25.0 },
    general: { alimtalk: 12.0, friendtalk_or_carousel: 35.0, brand_m_type: 55.0 }
  };

  function v101ClassifyChannelBucket(rawType) {
    var t = String(rawType || 'public_alimtalk').trim().toLowerCase();
    if (t === 'public_alimtalk' || t === 'custom_alimtalk' || t === 'alimtalk') return 'alimtalk';
    if (t === 'brand_m_type' || t === 'm_type') return 'brand_m_type';
    return 'friendtalk_or_carousel';
  }

  CONSULT.computeCostcoTierCostComparison = function (journeyOrAdmin5, coreCtxInput) {
    var coreCtx = CONSULT.normalizeCampaignCoreContext(
      coreCtxInput ||
      (journeyOrAdmin5 && (journeyOrAdmin5.campaign_core_context || (journeyOrAdmin5.meta && journeyOrAdmin5.meta.campaign_core_context))) ||
      {}
    );

    var channelList = [];
    if (Array.isArray(journeyOrAdmin5)) {
      journeyOrAdmin5.forEach(function (step) {
        if (!step) return;
        channelList.push(v101ClassifyChannelBucket(step.channel_type || step.template_type || 'public_alimtalk'));
      });
    } else if (journeyOrAdmin5 && typeof journeyOrAdmin5 === 'object') {
      var a5 = (journeyOrAdmin5.admin_tab4_interval || journeyOrAdmin5.admin_tab5_date)
        ? journeyOrAdmin5
        : ((journeyOrAdmin5.admin_5tabs && typeof journeyOrAdmin5.admin_5tabs === 'object') ? journeyOrAdmin5.admin_5tabs : {});
      var slots = []
        .concat((a5.admin_tab4_interval && Array.isArray(a5.admin_tab4_interval.slots)) ? a5.admin_tab4_interval.slots : [])
        .concat((a5.admin_tab5_date && a5.admin_tab5_date.enabled !== false && Array.isArray(a5.admin_tab5_date.slots)) ? a5.admin_tab5_date.slots : []);
      slots.forEach(function (sl) {
        if (!sl || !Array.isArray(sl.branches) || !sl.branches.length) return;
        var br0 = sl.branches[0];
        channelList.push(v101ClassifyChannelBucket((br0 && br0.template_type) || 'public_alimtalk'));
      });
    }

    var alimCnt = 0;
    var ftCarCnt = 0;
    var mTypeCnt = 0;
    var memPerLead = 0;
    var genPerLead = 0;

    channelList.forEach(function (bucket) {
      if (bucket === 'alimtalk') {
        alimCnt++;
        memPerLead += V101_COSTCO_RATES.membership.alimtalk;
        genPerLead += V101_COSTCO_RATES.general.alimtalk;
      } else if (bucket === 'brand_m_type') {
        mTypeCnt++;
        memPerLead += V101_COSTCO_RATES.membership.brand_m_type;
        genPerLead += V101_COSTCO_RATES.general.brand_m_type;
      } else {
        ftCarCnt++;
        memPerLead += V101_COSTCO_RATES.membership.friendtalk_or_carousel;
        genPerLead += V101_COSTCO_RATES.general.friendtalk_or_carousel;
      }
    });

    memPerLead = Math.round(memPerLead * 10) / 10;
    genPerLead = Math.round(genPerLead * 10) / 10;
    var memPer100 = Math.round(memPerLead * 100);
    var genPer100 = Math.round(genPerLead * 100);
    var savePerLead = Math.round((genPerLead - memPerLead) * 10) / 10;
    var savePer100 = Math.max(0, genPer100 - memPer100);
    var savePct = genPerLead > 0 ? Math.round(((genPerLead - memPerLead) / genPerLead) * 100) : 0;

    var priceBand = sanitizeText((coreCtx.core_offer && coreCtx.core_offer.price_band) || '').trim();
    var priceTier = (coreCtx.core_offer && coreCtx.core_offer.price_tier) || v94ResolveOfferPriceTier(priceBand, coreCtx.track_type);
    var isFreeTrack = (priceTier === 'free_participation') || /무료|참여\s*\/\s*모집|참여·모집|무료\s*모집|무료\s*참여/.test(priceBand);

    var sampleRoasPct = null;
    var sampleRoasMultiple = null;
    var metricLabel = '예상 ROAS';
    if (isFreeTrack) {
      metricLabel = '참석률·도달 효율';
    } else {
      var ticketPrice = v96ParseTicketPriceKrw(priceBand, priceTier);
      var convPct = priceTier === 'low_ticket_1_10m' ? 5 : (priceTier === 'mid_ticket_10_30m' ? 3 : (priceTier === 'premium_100m_plus' ? 1 : (priceTier === 'care_coupon' ? 10 : 2)));
      var convs = Math.max(1, Math.round(100 * convPct / 100));
      var rev = convs * ticketPrice;
      sampleRoasPct = memPer100 > 0 ? Math.round((rev / memPer100) * 100) : 0;
      sampleRoasMultiple = memPer100 > 0 ? Math.round((rev / memPer100) * 10) / 10 : 0;
    }

    return {
      rates: v91DeepClone(V101_COSTCO_RATES),
      counts: {
        alimtalk: alimCnt,
        friendtalk_or_carousel: ftCarCnt,
        brand_m_type: mTypeCnt,
        total: alimCnt + ftCarCnt + mTypeCnt
      },
      membership_cost_per_lead_krw: memPerLead,
      general_cost_per_lead_krw: genPerLead,
      membership_cost_per_100_leads_krw: memPer100,
      general_cost_per_100_leads_krw: genPer100,
      savings_per_lead_krw: savePerLead,
      savings_per_100_leads_krw: savePer100,
      savings_pct: savePct,
      is_free_track: isFreeTrack,
      metric_label: metricLabel,
      sample_roas_pct: sampleRoasPct,
      sample_roas_multiple: sampleRoasMultiple,
      comparison_line_ko: '멤버십 실비 ' + memPerLead + '원/인(6.5/18.5/25원) vs 일반 ' + genPerLead + '원/인(12/35/55원) · 100명당 ' + savePer100.toLocaleString() + '원 절감'
    };
  };

  function v101ExtractContextBundle(rawCtx) {
    var src = (rawCtx && typeof rawCtx === 'object') ? rawCtx : {};
    var coreIn = src.campaign_core_context || src.coreCtx || (src.meta && src.meta.campaign_core_context) || src;
    var coreCtx = CONSULT.normalizeCampaignCoreContext(coreIn);
    var ytRaw = src.youtube_deep_insight || coreCtx.youtube_deep_insight || null;
    if (ytRaw && typeof ytRaw === 'object') {
      coreCtx.youtube_deep_insight = ytRaw.insight ? Object.assign({}, ytRaw.insight, {
        videoId: ytRaw.videoId || '',
        youtubeUrl: ytRaw.youtubeUrl || '',
        analysisMode: ytRaw.analysisMode || 'metadata_deep_fallback',
        metadata: ytRaw.metadata || null
      }) : ytRaw;
    }
    var brandName = sanitizeText(
      src.brandName ||
      (src.partner && (src.partner.channel_name || src.partner.businessName)) ||
      (src.meta && src.meta.brand_name) ||
      (coreCtx.core_offer && coreCtx.core_offer.name) ||
      '파트너 브랜드'
    ).trim() || '파트너 브랜드';
    var leadMagnet = sanitizeText(coreCtx.lead_magnet || (brandName + ' 무료 핵심 가이드')).trim();
    var offerName = sanitizeText((coreCtx.core_offer && coreCtx.core_offer.name) || (brandName + ' 맞춤 프로그램')).trim();
    var priceBand = sanitizeText((coreCtx.core_offer && coreCtx.core_offer.price_band) || '').trim();
    var priceTier = (coreCtx.core_offer && coreCtx.core_offer.price_tier) || v94ResolveOfferPriceTier(priceBand, coreCtx.track_type);
    var isFree = priceTier === 'free_participation';
    var yt = coreCtx.youtube_deep_insight || null;
    var ahaMoment = sanitizeText(coreCtx.aha_moment || (yt && yt.core_aha_moment) || '').trim();
    var desiredActionLabel = sanitizeText(coreCtx.desired_customer_action_label || coreCtx.desired_customer_action || '').trim();
    var obj1 = sanitizeText((coreCtx.objections_top2 && coreCtx.objections_top2[0]) || (yt && Array.isArray(yt.target_pain_points) && yt.target_pain_points[0]) || '내 상황에도 진짜 적용될지 확신이 서지 않는 고민');
    var obj2 = sanitizeText((coreCtx.objections_top2 && coreCtx.objections_top2[1]) || (yt && Array.isArray(yt.target_pain_points) && yt.target_pain_points[1]) || '시간과 비용을 들였다가 시행착오만 겪을까 봐 생기는 망설임');
    var interviewSummary = sanitizeText(src.interviewTranscript || src.interviewSummary || '').slice(0, 600);
    var scanSummary = sanitizeText(src.scanSummary || src.confirmedScanSummary || '').slice(0, 600);
    return {
      coreCtx: coreCtx,
      brandName: brandName,
      leadMagnet: leadMagnet,
      offerName: offerName,
      priceBand: priceBand,
      priceTier: priceTier,
      isFree: isFree,
      yt: yt,
      ahaMoment: ahaMoment,
      desiredActionLabel: desiredActionLabel,
      obj1: obj1,
      obj2: obj2,
      interviewSummary: interviewSummary,
      scanSummary: scanSummary
    };
  }

  function v101NormalizeSendTime(rawTime, isAd) {
    var m = String(rawTime || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    var hh = m ? Math.max(0, Math.min(23, parseInt(m[1], 10) || 0)) : 12;
    var mi = m ? Math.max(0, Math.min(59, parseInt(m[2], 10) || 0)) : 10;
    var norm = String(hh).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
    return isAd ? v91ClampAdTime(norm) : norm;
  }

  function v101EnforceAlimtalkConstitutionOnBlueprint(blueprint, brandName) {
    var list = Array.isArray(blueprint) ? blueprint : [];
    var safeCount = 0;
    var sanitizedSteps = list.map(function (st, idx) {
      var step = Object.assign({}, st || {});
      step.step_no = idx + 1;
      var ch = String(step.channel_type || 'public_alimtalk').trim();
      if (ch !== 'public_alimtalk' && ch !== 'free_friendtalk' && ch !== 'brand_carousel' && ch !== 'brand_m_type') {
        ch = 'public_alimtalk';
      }
      step.timing_kind = (step.timing_kind === 'immediate' || step.timing_kind === 'date') ? step.timing_kind : (idx === 0 ? 'immediate' : 'interval');
      if (idx === 0) {
        step.timing_kind = 'immediate';
        step.timing_label = step.timing_label || '신청 직후';
        step.days_after = 0;
        step.send_time = '';
        ch = 'public_alimtalk';
      } else if (step.timing_kind === 'interval') {
        step.days_after = Math.max(1, Math.min(30, Number(step.days_after) || 1));
        step.send_time = v101NormalizeSendTime(step.send_time || '12:10', ch !== 'public_alimtalk');
      } else {
        step.send_time = v101NormalizeSendTime(step.send_time || '19:00', ch !== 'public_alimtalk');
      }

      step.hook_preview = sanitizeText(step.hook_preview || '').trim();
      step.why_this_timing = sanitizeText(step.why_this_timing || '고객 심리 흐름에 맞춘 단계별 신뢰 전환 타이밍').trim();
      step.target_branch_summary = sanitizeText(step.target_branch_summary || (idx === 0 ? '전체 신청자' : '미결제 신청자 전체 (결제완료 제외)')).trim();

      if (ch === 'public_alimtalk') {
        var risk = CONSULT.assessAlimtalkApprovalRisk({
          template_type: 'public_alimtalk',
          alimtalk_template_mode: 'public_paste',
          message: { title: step.timing_label + ' 안내', body: step.hook_preview, buttons: [{ label: '안내 확인', link_type: 'web_link' }] }
        });
        if (risk.risk_level === 'rejection_risk') {
          if (idx === 0) {
            step.hook_preview = v91SanitizeAlimtalkText(step.hook_preview, brandName) ||
              (brandName + ' 신청 접수 확인 및 요청하신 안내 페이지 도착 알림(웹 브릿지 연결)');
          } else {
            // 쿠폰·할인·마감 압박 성격이면 심사 없는 자유작성 친구톡으로 자동 격리
            ch = 'free_friendtalk';
            step.send_time = v101NormalizeSendTime(step.send_time || '12:10', true);
          }
        }
      }
      if (ch === 'public_alimtalk') safeCount++;
      step.channel_type = ch;
      return step;
    });
    return { steps: sanitizedSteps, alimtalkSafeCount: safeCount };
  }

  function v101FinalizePitchComplianceAndRoas(pitch, coreCtx, brandName) {
    var p = Object.assign({}, pitch || {});
    var enforced = v101EnforceAlimtalkConstitutionOnBlueprint(p.journey_blueprint, brandName);
    p.journey_blueprint = enforced.steps;

    // 모든 알림톡 슬롯의 반려 리스크 0건 최종 재검증
    var riskCount = 0;
    p.journey_blueprint.forEach(function (st) {
      if (st.channel_type === 'public_alimtalk') {
        var r = CONSULT.assessAlimtalkApprovalRisk({
          template_type: 'public_alimtalk',
          alimtalk_template_mode: 'public_paste',
          message: { title: st.timing_label + ' 안내', body: st.hook_preview, buttons: [{ label: '안내 확인', link_type: 'web_link' }] }
        });
        if (r.risk_level === 'rejection_risk') riskCount++;
      }
    });

    var costco = CONSULT.computeCostcoTierCostComparison(p.journey_blueprint, coreCtx);
    p.compliance_and_roas = {
      alimtalk_rejection_risk_count: riskCount,
      alimtalk_safe_count: enforced.alimtalkSafeCount,
      compliance_badge: riskCount === 0 ? '🛡️ 알림톡 심사 안전 · 반려위험 0건' : ('🚨 반려위험 ' + riskCount + '건 점검 필요'),
      membership_cost_per_lead_krw: costco.membership_cost_per_lead_krw,
      general_cost_per_lead_krw: costco.general_cost_per_lead_krw,
      membership_cost_per_100_leads_krw: costco.membership_cost_per_100_leads_krw,
      general_cost_per_100_leads_krw: costco.general_cost_per_100_leads_krw,
      savings_per_lead_krw: costco.savings_per_lead_krw,
      savings_per_100_leads_krw: costco.savings_per_100_leads_krw,
      savings_pct: costco.savings_pct,
      is_free_track: costco.is_free_track,
      metric_label: costco.metric_label,
      sample_roas_pct: costco.sample_roas_pct,
      sample_roas_multiple: costco.sample_roas_multiple,
      comparison_line_ko: costco.comparison_line_ko,
      counts: costco.counts
    };
    return sanitizeObject(p);
  }

  CONSULT.buildDeterministicThreeScenarioPitches = function (contextInput) {
    var b = v101ExtractContextBundle(contextInput);
    var yt = b.yt;
    var hasYt = !!(yt && (yt.core_aha_moment || yt.speaker_tone || yt.hidden_offer_or_cta));
    var partnerAha = sanitizeText(b.ahaMoment || '').trim();
    var ytAha = partnerAha || (hasYt ? sanitizeText(yt.core_aha_moment || '').trim() : '');
    var hasAhaFuel = !!ytAha;
    var ytTone = hasYt ? sanitizeText(yt.speaker_tone || '').trim() : '';
    var ytOffer = hasYt ? sanitizeText(yt.hidden_offer_or_cta || '').trim() : '';
    var ytHooks = (hasYt && Array.isArray(yt.story_hook_angles)) ? yt.story_hook_angles : [];
    var isWebinar = b.coreCtx.track_type === 'webinar_event';
    var closeOfferCopy = b.isFree ? (b.offerName + ' 현장 참석·지인 공유 안내') : (b.offerName + ' 맞춤 우선 제안');

    // ── A안: 정공법 권위·신뢰형 (authority_trust · 5통) ──
    var pitchA = {
      pitch_id: 'A',
      archetype: 'authority_trust',
      archetype_label: '🏛️ 정공법 권위·신뢰형',
      title: b.brandName + ' 검증 기준·사례 정공법 신뢰 여정',
      one_line_thesis: hasAhaFuel
        ? ('핵심 결정적 한 방("' + v91TrimChars(ytAha, 48) + '")과 검증된 사례를 차분하게 쌓아 의심을 신뢰로 바꾼 뒤 전환합니다.')
        : ('검증된 기준, 실제 성공 사례, 핵심 반론 해소를 단계적으로 배치해 고객이 스스로 상담·신청을 결정하게 만듭니다.'),
      emotion_curve: ['1. 안심·접수 확인', '2. 기준 납득·권위 형성', '3. 핵심 의심 해소', '4. 구성·증거 확신', '5. 차분한 행동 결단'],
      reverse_front_design: {
        recommended_lead_magnet: hasYt
          ? (b.brandName + ' 실전 검증 기준표 + 핵심 사례 리포트 무료 열람')
          : (b.leadMagnet + ' — 실패 없는 선택을 위한 전문가 검증 기준표'),
        recommended_form_question: {
          question: '지금 가장 먼저 확인하고 싶은 핵심 기준은 무엇인가요?',
          sheet_field: 'my.고민유형',
          sheet_var: '#{@my.고민유형}',
          fallback_text: '핵심 검증 기준',
          options: [
            { text: '내 상황에 맞는 정확한 기준·진단', tag: '기준진단관심' },
            { text: '실제 성공 사례와 변화 데이터', tag: '사례검증관심' },
            { text: '진행 기간·비용과 맞춤 구성 확인', tag: '비용구성관심' },
            { text: '전문가 1:1 방향 점검 먼저 받기', tag: '상담우선관심' }
          ]
        }
      },
      journey_blueprint: [
        {
          step_no: 1,
          timing_label: '신청 직후',
          timing_kind: 'immediate',
          days_after: 0,
          send_time: '',
          channel_type: 'public_alimtalk',
          target_branch_summary: '전체 신청자 (클릭 시 [관심] 자동 태깅)',
          hook_preview: '#{이름}님, ' + b.brandName + ' 신청이 접수되었습니다. 선택하신 #{@my.고민유형} 기준 안내 페이지가 도착했습니다.',
          why_this_timing: '신청 직후 1분 골든타임에 순수 정보성 문지기 알림톡으로 즉시 신뢰와 첫 클릭을 확보합니다.'
        },
        {
          step_no: 2,
          timing_label: '+1일 12:10',
          timing_kind: 'interval',
          days_after: 1,
          send_time: '12:10',
          channel_type: 'free_friendtalk',
          target_branch_summary: '1순위 [관심] 클릭자 심화 사례 / 2순위 미클릭자 핵심 요약 (결제완료 제외)',
          hook_preview: (ytHooks[0] ? (ytHooks[0] + ' — ') : '') + b.brandName + '이 현장에서 검증한 실제 변화 사례와 선택 기준 3가지를 전해드립니다.',
          why_this_timing: '점심 직후 여유 시간대에 권위 사례를 제시해 전문가에 대한 첫 신뢰 장벽을 낮춥니다.'
        },
        {
          step_no: 3,
          timing_label: isWebinar ? 'D-1 19:00' : '+2일 19:00',
          timing_kind: isWebinar ? 'date' : 'interval',
          days_after: isWebinar ? 0 : 1,
          date_offset: isWebinar ? -1 : 0,
          send_time: '19:00',
          channel_type: 'public_alimtalk',
          target_branch_summary: '미결제 신청자 전체 (웹 브릿지 클릭 시 [고관심] 태깅)',
          hook_preview: '#{이름}님, 신청하신 #{@my.고민유형} 관련 핵심 체크포인트와 자주 묻는 질문 정리본이 준비되어 안내드립니다.',
          why_this_timing: '퇴근 후 깊이 고민하는 저녁 시간에 심사 안전한 정보성 알림톡으로 핵심 반론("' + v91TrimChars(b.obj1, 24) + '") 웹 브릿지를 열어줍니다.'
        },
        {
          step_no: 4,
          timing_label: '+3일 12:30',
          timing_kind: 'interval',
          days_after: 1,
          send_time: '12:30',
          channel_type: 'brand_carousel',
          target_branch_summary: '1순위 [고관심] 맞춤 구성 캐러셀 / 2순위 일반 신청자 사례+구성 캐러셀 (결제완료 제외)',
          hook_preview: '4장 비주얼 캐러셀: 1) 핵심 기준 요약 → 2) ' + b.offerName + ' 구성 → 3) 실제 고객 변화 → 4) 1:1 안내 연결',
          why_this_timing: '텍스트 설득 다음 날 스와이프형 캐러셀로 시각적 증거와 상품 구조를 한눈에 납득시킵니다.'
        },
        {
          step_no: 5,
          timing_label: '+5일 18:30',
          timing_kind: 'interval',
          days_after: 2,
          send_time: '18:30',
          channel_type: 'free_friendtalk',
          target_branch_summary: '미결제 신청자 전체 (결제완료 제외 · 하단 수신거부 안전장치 포함)',
          hook_preview: (ytOffer ? (v91TrimChars(ytOffer, 54) + ' · ') : '') + b.obj2 + ' 고민을 덜어드리는 ' + closeOfferCopy + ' 최종 안내입니다.',
          why_this_timing: '5일 차 저녁에 과도한 압박 없이 차분한 최종 결정 포인트와 상담·신청 문을 열어 고전환을 마무리합니다.'
        }
      ]
    };

    // ── B안: 참여·자가진단 게임화형 (interactive_diagnosis · 6통) ──
    var pitchB = {
      pitch_id: 'B',
      archetype: 'interactive_diagnosis',
      archetype_label: '🎮 참여·자가진단 게임화형',
      title: b.brandName + ' 30초 자가진단 & 뜰채 분기 몰입 여정',
      one_line_thesis: '고객이 스스로 고민 유형을 진단·클릭하게 유도해 태그를 수집하고, 선택한 유형별로 완전히 다른 맞춤 처방 스토리를 펼쳐 몰입도와 전환율을 끌어올립니다.',
      emotion_curve: ['1. 호기심·자가진단 참여', '2. 내 유형 발견(공감)', '3. 유형별 맞춤 처방', '4. 시각 비교·확신', '5. 참여자 전용 분기 제안', '6. 실천 체크·최종 전환'],
      reverse_front_design: {
        recommended_lead_magnet: '30초 미니 자가진단 — 내 ' + b.brandName + ' 준비 단계와 맞춤 처방 리포트 즉시 받기',
        recommended_form_question: {
          question: '현재 내 상황에 가장 가까운 자가진단 유형을 1가지 선택해 주세요',
          sheet_field: 'my.고민유형',
          sheet_var: '#{@my.고민유형}',
          fallback_text: '맞춤 진단 유형',
          options: [
            { text: '유형 A: 처음 시작이라 전체 로드맵이 막막해요', tag: '자가진단_입문형' },
            { text: '유형 B: 해봤지만 성과가 멈춰 원인을 찾고 싶어요', tag: '자가진단_정체형' },
            { text: '유형 C: 빠르게 실행할 실전 전략·도구가 필요해요', tag: '자가진단_실행형' },
            { text: '유형 D: 전문가와 내 케이스를 바로 점검받고 싶어요', tag: '자가진단_고관심' }
          ]
        }
      },
      journey_blueprint: [
        {
          step_no: 1,
          timing_label: '신청 직후',
          timing_kind: 'immediate',
          days_after: 0,
          send_time: '',
          channel_type: 'public_alimtalk',
          target_branch_summary: '전체 신청자 (버튼 클릭 시 [진단결과열람] 태그 부착)',
          hook_preview: '#{이름}님, 선택하신 #{@my.고민유형} 자가진단 결과 요약 페이지가 도착했습니다. 아래 버튼에서 바로 확인해 주세요.',
          why_this_timing: '자가진단 직후 결과가 가장 궁금한 순간에 정보성 알림톡으로 열어 90% 이상 오픈율과 첫 행동 데이터를 확보합니다.'
        },
        {
          step_no: 2,
          timing_label: '+1일 11:30',
          timing_kind: 'interval',
          days_after: 1,
          send_time: '11:30',
          channel_type: 'free_friendtalk',
          target_branch_summary: '1순위 [자가진단_고관심/실행형] 심화 미션 / 2순위 [입문/정체형] 1분 체크 미션 (결제완료 제외)',
          hook_preview: '1분 미니 미션: #{@my.고민유형} 분들이 가장 먼저 점검해야 할 체크리스트 3개 중 내게 해당하는 항목을 눌러보세요.',
          why_this_timing: '2일 차 오전에 가벼운 클릭 미션을 던져 능동 참여자([고관심])와 관망자를 정밀 뜰채로 갈라냅니다.'
        },
        {
          step_no: 3,
          timing_label: '+2일 19:00',
          timing_kind: 'interval',
          days_after: 1,
          send_time: '19:00',
          channel_type: 'public_alimtalk',
          target_branch_summary: '미결제 신청자 전체 (유형별 맞춤 웹 브릿지 연결)',
          hook_preview: '#{이름}님, #{@my.고민유형} 유형 고객을 위해 요청하신 단계별 실천 가이드 안내가 업데이트되었습니다.',
          why_this_timing: '참여 다음 날 저녁에 심사 안전한 정보성 알림톡으로 유형별 처방 가이드를 전달해 "나를 정확히 안다"는 신뢰를 만듭니다.'
        },
        {
          step_no: 4,
          timing_label: '+3일 13:00',
          timing_kind: 'interval',
          days_after: 1,
          send_time: '13:00',
          channel_type: 'brand_carousel',
          target_branch_summary: '1순위 [고관심] 유형별 변화 사례 캐러셀 / 2순위 전체 비교 캐러셀 (결제완료 제외)',
          hook_preview: '4장 유형별 처방 캐러셀: 입문형·정체형·실행형 각각의 비포/애프터 변화와 ' + b.offerName + ' 매칭 가이드',
          why_this_timing: '내 유형과 다른 유형의 해결 사례를 좌우 스와이프로 비교하게 만들어 자연스럽게 본 오퍼의 필요성을 체감시킵니다.'
        },
        {
          step_no: 5,
          timing_label: '+4일 18:00',
          timing_kind: 'interval',
          days_after: 1,
          send_time: '18:00',
          channel_type: 'free_friendtalk',
          target_branch_summary: '1순위 [고관심] 1:1 우선 제안 / 2순위 미참여자 가벼운 재진단 초대 (결제완료 제외)',
          hook_preview: (ytHooks[2] ? (ytHooks[2] + ' · ') : '') + '진단에 참여해 주신 #{이름}님께만 드리는 ' + closeOfferCopy + ' 맞춤 안내입니다.',
          why_this_timing: '태그로 걸러진 고관심 참여자에게는 직결 제안을, 미참여자에게는 낮은 허들의 재초대를 보내 이탈을 최소화합니다.'
        },
        {
          step_no: 6,
          timing_label: '+6일 12:00',
          timing_kind: 'interval',
          days_after: 2,
          send_time: '12:00',
          channel_type: 'public_alimtalk',
          target_branch_summary: '미결제 신청자 전체 (최종 안내 확인 웹 브릿지)',
          hook_preview: '#{이름}님, 신청하신 ' + b.brandName + ' 자가진단 리포트 및 안내 일정 확인 페이지 열람 기간 안내드립니다.',
          why_this_timing: '여정 마지막 날 점심에 무리한 압박 대신 깔끔한 열람 확인 정보성 알림톡으로 숨은 결단 고객을 부드럽게 회수합니다.'
        }
      ]
    };

    // ── C안: 역발상 호기심·반전 훅형 (contrarian_hook · 4통 밀도형, 일정형이면 날짜 1통 포함 5통) ──
    var pitchC = {
      pitch_id: 'C',
      archetype: 'contrarian_hook',
      archetype_label: '⚡ 역발상 호기심·반전 훅형',
      title: b.brandName + ' 통념 파괴 반전 인사이트 & 고관심 뜰채 여정',
      one_line_thesis: hasAhaFuel
        ? ('업계가 당연하게 말하는 상식을 깨고 핵심 결정적 한 방("' + v91TrimChars(ytTone || ytAha, 44) + '")의 반전 훅으로 경계심을 무장해제한 뒤 고관심 고객만 정밀하게 건져 올립니다.')
        : ('뻔한 홍보 문구를 버리고 "왜 남들 다 하는 방식이 오히려 실패하는가?"라는 역설적 질문으로 경계심을 허문 뒤 고관심 고객만 빠르게 전환합니다.'),
      emotion_curve: ['1. 통념 자극·호기심 폭발', '2. 아하 모먼트(경계심 해제)', '3. 반전 증거·시각 충격', '4. 고관심 전용 직행 결단'],
      reverse_front_design: {
        recommended_lead_magnet: hasYt
          ? ('"남들 다 하는 방식이 막히는 진짜 이유" — ' + b.brandName + ' 반전 핵심 리포트 무료 공개')
          : ('"열심히 할수록 손해 보는 3가지 착각" — ' + b.brandName + ' 역발상 돌파 가이드'),
        recommended_form_question: {
          question: '지금까지 시도하면서 가장 억울했거나 막혔던 지점은 무엇인가요?',
          sheet_field: 'my.고민유형',
          sheet_var: '#{@my.고민유형}',
          fallback_text: '핵심 막힘 지점',
          options: [
            { text: '남들 따라 해봤는데 기대만큼 결과가 안 나왔어요', tag: '반전공감_시행착오' },
            { text: '정보가 서로 달라 무엇이 진짜 기준인지 헷갈려요', tag: '반전공감_기준혼란' },
            { text: '비용·시간만 쓰고 제자리걸음일까 봐 망설여져요', tag: '반전공감_리스크우려' }
          ]
        }
      },
      journey_blueprint: [
        {
          step_no: 1,
          timing_label: '신청 직후',
          timing_kind: 'immediate',
          days_after: 0,
          send_time: '',
          channel_type: 'public_alimtalk',
          target_branch_summary: '전체 신청자 (클릭 시 [반전리포트열람] 태깅)',
          hook_preview: '#{이름}님, 요청하신 ' + b.brandName + ' 핵심 리포트(#{@my.고민유형} 관점 정리본)가 도착하여 안내드립니다.',
          why_this_timing: '강렬한 호기심으로 신청한 직후 군더더기 없는 정보성 알림톡으로 즉시 리포트 웹 브릿지에 진입시킵니다.'
        },
        {
          step_no: 2,
          timing_label: '+1일 19:30',
          timing_kind: 'interval',
          days_after: 1,
          send_time: '19:30',
          channel_type: 'free_friendtalk',
          target_branch_summary: '1순위 [반전리포트열람] 심화 반전 스토리 / 2순위 미열람자 역설 질문 재자극 (결제완료 제외)',
          hook_preview: (ytHooks[1] || ('대부분이 정반대로 알고 있는 ' + b.brandName + ' 실패 패턴 1가지')) + ' — ' + (ytAha ? v91TrimChars(ytAha, 68) : '왜 기존 방식으로는 ' + v91TrimChars(b.obj1, 24) + ' 문제가 반복될까요?'),
          why_this_timing: '다음 날 저녁 스크롤을 멈추는 역발상 스토리로 "이 사람은 다르다"는 강렬한 아하 모먼트를 심습니다.'
        },
        {
          step_no: 3,
          timing_label: '+2일 12:20',
          timing_kind: 'interval',
          days_after: 1,
          send_time: '12:20',
          channel_type: 'brand_carousel',
          target_branch_summary: '미결제 신청자 전체 (버튼 클릭 시 [고관심] 자동 태깅)',
          hook_preview: '3장 반전 증거 캐러셀: 1) 흔한 착각 vs 진짜 원인 → 2) 방식만 바꾼 실제 결과 → 3) ' + b.offerName + ' 핵심 설계',
          why_this_timing: '말뿐인 주장이 아님을 3장 압축 대비 캐러셀로 시각 증명하고, 스와이프 후 클릭한 진짜 고관심 고객만 태깅합니다.'
        },
        {
          step_no: 4,
          timing_label: '+4일 18:10',
          timing_kind: 'interval',
          days_after: 2,
          send_time: '18:10',
          channel_type: 'free_friendtalk',
          target_branch_summary: '1순위 [고관심] 직행 오퍼 / 2순위 일반 고객 핵심 1줄 재점화 (결제완료 제외)',
          hook_preview: '기존 방식에서 벗어나고 싶은 #{이름}님을 위한 ' + closeOfferCopy + (ytOffer ? (' — ' + v91TrimChars(ytOffer, 50)) : ' 최종 안내'),
          why_this_timing: '짧고 굵은 4통 밀도 설계로 발송비는 가장 낮추면서 경계심이 풀린 고관심 고객만 선별 클로징합니다.'
        }
      ]
    };

    if (isWebinar) {
      pitchC.journey_blueprint.splice(3, 0, {
        step_no: 4,
        timing_label: 'D-1 19:00',
        timing_kind: 'date',
        days_after: 0,
        date_offset: -1,
        send_time: '19:00',
        channel_type: 'public_alimtalk',
        target_branch_summary: '전체 신청자 (라이브 사전 입장 링크 안내)',
        hook_preview: '#{이름}님, 내일 진행되는 ' + b.brandName + ' 라이브 일정과 실시간 입장 안내 페이지를 미리 확인해 주세요.',
        why_this_timing: '일정형 캠페인에서 D-1 저녁 정보성 알림톡으로 노쇼를 방지하고 라이브 참석률을 끌어올립니다.'
      });
    }

    return [
      v101FinalizePitchComplianceAndRoas(pitchA, b.coreCtx, b.brandName),
      v101FinalizePitchComplianceAndRoas(pitchB, b.coreCtx, b.brandName),
      v101FinalizePitchComplianceAndRoas(pitchC, b.coreCtx, b.brandName)
    ];
  };

  CONSULT.pitchThreeAiScenarios = async function (contextInput, opts) {
    opts = opts || {};
    var b = v101ExtractContextBundle(contextInput);
    var detPitches = CONSULT.buildDeterministicThreeScenarioPitches(contextInput);
    var cfg = (typeof RagInterviewEngine.getConfig === 'function') ? RagInterviewEngine.getConfig() : { isConnected: false };
    var shouldCallLive = opts.useLiveAi === true && !opts.deterministicOnly && cfg.isConnected && typeof RagInterviewEngine.callGemini === 'function';

    if (shouldCallLive) {
      try {
        var sys = [
          '당신은 고마워톡 시나리오-우선(Scenario-First) AI 아키텍트입니다.',
          '고정 트랙에 문구만 끼워 넣지 말고, 백지(First Principles)에서 결이 완전히 다른 A/B/C 3가지 카카오 데이트 여정 시나리오를 설계해 순수 JSON만 출력하세요.',
          '- A안(pitch_id:"A", archetype:"authority_trust"): 정공법 권위·신뢰형',
          '- B안(pitch_id:"B", archetype:"interactive_diagnosis"): 참여·자가진단 게임화형',
          '- C안(pitch_id:"C", archetype:"contrarian_hook"): 역발상 호기심·반전 훅형',
          '- 카카오 알림톡 심사 헌법: public_alimtalk 슬롯은 100% 무미건조한 신청·일정·자료 도착 문지기 문구 + 웹 브릿지만 허용. 쿠폰·할인·마감 압박·정기 소식지는 반드시 free_friendtalk 또는 brand_carousel에 배치.',
          '- 절대 금지어(' + TOSS_BANNED_LIT + ') 및 색상 고정 단어(\uBCF4\uB77C\uC0C9) 사용 금지.',
          '- 출력 형식: {"pitches":[{pitch_id, archetype, archetype_label, title, one_line_thesis, emotion_curve, reverse_front_design:{recommended_lead_magnet, recommended_form_question:{question, sheet_field, options:[{text, tag}]}}, journey_blueprint:[{step_no, timing_label, timing_kind, days_after, send_time, channel_type, target_branch_summary, hook_preview, why_this_timing}]}]}'
        ].join('\n');
        var usr = JSON.stringify({
          brand_name: b.brandName,
          aha_moment: b.ahaMoment || '',
          desired_customer_action: b.desiredActionLabel || '',
          campaign_core_context: b.coreCtx,
          interview_summary: b.interviewSummary,
          scan_summary: b.scanSummary,
          youtube_deep_insight: b.yt || null
        });
        var rawReply = await RagInterviewEngine.callGemini({
          systemPrompt: sys,
          messages: [{ role: 'user', text: usr }],
          temperature: 0.65,
          maxOutputTokens: 4096,
          responseMimeType: 'application/json'
        });
        var parsed = extractJson(rawReply);
        if (parsed && Array.isArray(parsed.pitches) && parsed.pitches.length === 3) {
          var normalizedPitches = parsed.pitches.map(function (aiP, idx) {
            var fbP = detPitches[idx];
            var merged = Object.assign({}, fbP, aiP || {}, {
              pitch_id: fbP.pitch_id,
              archetype: fbP.archetype,
              archetype_label: sanitizeText((aiP && aiP.archetype_label) || fbP.archetype_label),
              title: sanitizeText((aiP && aiP.title) || fbP.title),
              one_line_thesis: sanitizeText((aiP && aiP.one_line_thesis) || fbP.one_line_thesis),
              emotion_curve: (aiP && Array.isArray(aiP.emotion_curve) && aiP.emotion_curve.length >= 3) ? aiP.emotion_curve.map(sanitizeText) : fbP.emotion_curve,
              reverse_front_design: (aiP && aiP.reverse_front_design && aiP.reverse_front_design.recommended_lead_magnet)
                ? aiP.reverse_front_design
                : fbP.reverse_front_design,
              journey_blueprint: (aiP && Array.isArray(aiP.journey_blueprint) && aiP.journey_blueprint.length >= 3)
                ? aiP.journey_blueprint
                : fbP.journey_blueprint
            });
            return v101FinalizePitchComplianceAndRoas(merged, b.coreCtx, b.brandName);
          });
          return {
            ok: true,
            mode: 'ai_live',
            generated_at: new Date().toISOString(),
            used_youtube_deep_insight: !!b.yt,
            pitches: normalizedPitches
          };
        }
      } catch (aiErr) {}
    }

    return {
      ok: true,
      mode: 'deterministic_architect',
      generated_at: new Date().toISOString(),
      used_youtube_deep_insight: !!b.yt,
      pitches: detPitches
    };
  };

  function v101StripInternalMonetizationJargon(text) {
    return sanitizeText(text || '')
      .replace(/(?:뒷단\s*(?:세일즈|클로징|수익화|업셀|결제\s*유도)|고가\s*(?:업셀|결제\s*전환)|내부\s*수익화\s*의도|세일즈\s*퍼널\s*설계)/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function v101ParseDirectorMixInstruction(directorNote, selectedPitch, allPitches) {
    var note = sanitizeText(directorNote || '').trim();
    var pitches = Array.isArray(allPitches) ? allPitches : [];
    var findPitch = function (id) {
      for (var i = 0; i < pitches.length; i++) {
        if (pitches[i] && String(pitches[i].pitch_id || '').toUpperCase() === id) return pitches[i];
      }
      return null;
    };
    var mixPitchId = '';
    if (note) {
      var selId = String((selectedPitch && selectedPitch.pitch_id) || 'A').toUpperCase();
      var candidates = ['A', 'B', 'C'].filter(function (id) { return id !== selId; });
      for (var ci = 0; ci < candidates.length; ci++) {
        var cid = candidates[ci];
        if (new RegExp(cid + '\\s*안').test(note)) {
          mixPitchId = cid;
          break;
        }
      }
      if (!mixPitchId && /자가진단|게임화|진단\s*분기/.test(note) && selId !== 'B') mixPitchId = 'B';
      else if (!mixPitchId && /역발상|반전\s*훅|통념/.test(note) && selId !== 'C') mixPitchId = 'C';
      else if (!mixPitchId && /권위|정공법|사례\s*중심/.test(note) && selId !== 'A') mixPitchId = 'A';
    }
    var dayMatch = note.match(/(\d+)\s*(?:일\s*차|일차|일\s*뒤|번\s*슬롯|통\s*째|번째)/);
    var targetStepIdx = dayMatch ? Math.max(1, parseInt(dayMatch[1], 10) - 1) : 1; // 0-based (2일 차 -> index 1)
    var mixPitch = mixPitchId ? findPitch(mixPitchId) : null;
    var wantsDiagnosisBranch = /자가진단|진단\s*분기|미션\s*분기|유형별/.test(note) || (mixPitch && mixPitch.archetype === 'interactive_diagnosis');
    var wantsPhoneCall = /유선\s*전화|전화\s*상담|해피콜/.test(note) ? true : (/전화번호\s*제외|전화\s*없이/.test(note) ? false : null);
    return {
      rawNote: note,
      mixPitchId: mixPitchId,
      mixPitch: mixPitch,
      targetStepIdx: targetStepIdx,
      wantsDiagnosisBranch: !!wantsDiagnosisBranch,
      wantsPhoneCall: wantsPhoneCall
    };
  }

  CONSULT.compileScenarioPitchToAdmin5Tabs = function (opts) {
    opts = opts || {};
    var allPitches = Array.isArray(opts.allPitches) ? opts.allPitches : [];
    var selectedPitch = opts.selectedPitch || allPitches[0] || null;
    var ctxIn = opts.campaignContext || opts.campaign_core_context || opts.coreCtx || (opts.currentMaster && opts.currentMaster.campaign_core_context) || {};
    var b = v101ExtractContextBundle(Object.assign({}, ctxIn, {
      brandName: opts.brandName || (ctxIn && ctxIn.brandName) || (opts.currentMaster && opts.currentMaster.partner_info && opts.currentMaster.partner_info.channel_name) || ''
    }));
    if (!selectedPitch) {
      allPitches = CONSULT.buildDeterministicThreeScenarioPitches(ctxIn);
      selectedPitch = allPitches[0];
    }

    var coreCtx = v91DeepClone(b.coreCtx);
    var director = v101ParseDirectorMixInstruction(opts.directorNote || '', selectedPitch, allPitches);
    if (director.wantsPhoneCall !== null) {
      coreCtx.needs_phone_call = director.wantsPhoneCall;
    }

    // 기존 파트너 비주얼·로고 보호용 추출
    var prevMaster = (opts.currentMaster && typeof opts.currentMaster === 'object') ? opts.currentMaster : {};
    var prevAdmin5 = (opts.currentAdmin5 && typeof opts.currentAdmin5 === 'object')
      ? opts.currentAdmin5
      : ((prevMaster.admin_5tabs && typeof prevMaster.admin_5tabs === 'object') ? prevMaster.admin_5tabs : {});
    var isValidExistingImg = function (v) {
      return typeof v === 'string' && v.trim() !== '' && v.trim() !== '[IMAGE_SET]';
    };
    var prevThumbImg = (prevAdmin5.admin_tab1_basic && prevAdmin5.admin_tab1_basic.thumbnail && isValidExistingImg(prevAdmin5.admin_tab1_basic.thumbnail.image_url))
      ? prevAdmin5.admin_tab1_basic.thumbnail.image_url
      : ((prevMaster.tab1_basic_settings && prevMaster.tab1_basic_settings.thumbnail_500x280 && isValidExistingImg(prevMaster.tab1_basic_settings.thumbnail_500x280.visual_image))
          ? prevMaster.tab1_basic_settings.thumbnail_500x280.visual_image
          : ((prevMaster.tab1_landing && isValidExistingImg(prevMaster.tab1_landing.visual_image)) ? prevMaster.tab1_landing.visual_image : null));
    var prevBlocks = (prevAdmin5.admin_tab2_content && Array.isArray(prevAdmin5.admin_tab2_content.blocks))
      ? prevAdmin5.admin_tab2_content.blocks
      : ((prevMaster.tab2_landing_content && Array.isArray(prevMaster.tab2_landing_content.blocks_1000px)) ? prevMaster.tab2_landing_content.blocks_1000px : []);

    // 앞단 역산 데이터 준비
    var rfd = (selectedPitch.reverse_front_design && typeof selectedPitch.reverse_front_design === 'object')
      ? selectedPitch.reverse_front_design
      : {};
    var leadMagnetTitle = v101StripInternalMonetizationJargon(rfd.recommended_lead_magnet || b.leadMagnet || (b.brandName + ' 무료 핵심 안내'));
    var formQSpec = (rfd.recommended_form_question && typeof rfd.recommended_form_question === 'object')
      ? rfd.recommended_form_question
      : null;

    // 만약 감독 디렉팅이 B안 자가진단 분기를 섞으라고 지시했고 현재 선택안이 B안이 아니면 B안의 진단 보기/태그를 자연스럽게 융합
    if (director.wantsDiagnosisBranch && director.mixPitch && director.mixPitch.reverse_front_design && director.mixPitch.reverse_front_design.recommended_form_question && selectedPitch.pitch_id !== 'B') {
      var mixQ = director.mixPitch.reverse_front_design.recommended_form_question;
      if (!formQSpec || !Array.isArray(formQSpec.options) || formQSpec.options.length < 3) {
        formQSpec = mixQ;
      }
    }

    var sheetField = v94NormalizeSheetField((formQSpec && formQSpec.sheet_field) || (coreCtx.qualifying_question && coreCtx.qualifying_question.sheet_field) || 'my.고민유형');
    var sheetVar = '#{@' + sheetField + '}';
    var rawFormOpts = (formQSpec && Array.isArray(formQSpec.options) && formQSpec.options.length)
      ? formQSpec.options
      : [
          { text: '내 상황에 맞는 맞춤 진단', tag: '맞춤진단관심' },
          { text: '실제 사례와 핵심 기준 확인', tag: '사례기준관심' },
          { text: '전문가 1:1 방향 안내', tag: '상담우선관심' }
        ];
    var normalizedFormOpts = rawFormOpts.slice(0, 4).map(function (op, oi) {
      var txt = sanitizeText((typeof op === 'object' && op) ? (op.text || op.answer_text || op.label || ('보기 ' + (oi + 1))) : op).trim();
      var tag = sanitizeText((typeof op === 'object' && op && op.tag) ? op.tag : ('유형_' + (oi + 1))).trim();
      return {
        answer_text: txt,
        actions: [
          { target: 'sheet', mode: 'attach', sheet_field: sheetField, value_type: 'string', value: txt },
          { target: 'tag', mode: 'attach', tag_name: v91TrimChars(tag, 24) }
        ]
      };
    });
    var sheetFallback20 = trimFallbackText20(
      (formQSpec && formQSpec.fallback_text) || (normalizedFormOpts[0] && normalizedFormOpts[0].answer_text) || '맞춤 안내',
      '맞춤 안내'
    );
    var fbMap = {};
    fbMap[sheetField] = sheetFallback20;

    coreCtx.lead_magnet = leadMagnetTitle;
    coreCtx.qualifying_question = {
      question: sanitizeText((formQSpec && formQSpec.question) || '현재 가장 먼저 해결하고 싶은 고민은 무엇인가요?').slice(0, 120),
      options: normalizedFormOpts.map(function (o) { return o.answer_text; }),
      sheet_field: sheetField,
      sheet_var: sheetVar,
      fallback_text: sheetFallback20
    };

    var stdTags = coreCtx.standard_tags || DEFAULT_STANDARD_TAGS;
    var trustList = Array.isArray(coreCtx.trust_assets) ? coreCtx.trust_assets : [];
    var ytAsset = trustList.find(function (t) { return t && t.type === 'youtube'; }) || null;
    var blogAsset = trustList.find(function (t) { return t && t.type === 'review_blog'; }) || null;
    var chatAsset = trustList.find(function (t) { return t && t.type === 'chat_consult'; }) || null;
    var mainUrl = V91_DEFAULT_FALLBACK_URL;
    var blogUrl = v91NormalizeUrl((blogAsset && blogAsset.url) || 'https://gomawartalk.com/reviews', 140);
    var chatUrl = v91NormalizeUrl((chatAsset && chatAsset.url) || 'https://gomawartalk.com/consult', 140);

    // 1) admin_tab1_basic (30자 이내 제목 + 비주얼 보호 + 채널 미추가 2회 구제 루프)
    var compiledTab1Title = v91TrimChars(
      v101StripInternalMonetizationJargon(b.brandName + ' ' + leadMagnetTitle.split(/[—\-·:]/)[0].trim()),
      30
    );
    var compiledTab1 = {
      title: compiledTab1Title,
      description: v101StripInternalMonetizationJargon(leadMagnetTitle + ' — 10초 간편 신청 후 카카오톡으로 바로 받아보세요.'),
      thumbnail: {
        image_url: prevThumbImg || null,
        prompt_ko: (prevAdmin5.admin_tab1_basic && prevAdmin5.admin_tab1_basic.thumbnail && prevAdmin5.admin_tab1_basic.thumbnail.prompt_ko) ||
          (b.brandName + ' ' + compiledTab1Title + ' 따뜻한 자연광 에디토리얼 16:9 썸네일, 우측 인물 포컬, 좌측 깔끔한 여백, 텍스트 없음'),
        aspect: '16:9',
        spec: '500x280'
      },
      apply_btn_text: selectedPitch.archetype === 'interactive_diagnosis' ? '30초 자가진단 무료 시작' : '무료 핵심 가이드 받기',
      cancel_btn_text: '신청 취소 / 수신거부',
      show_apply_btn: true,
      show_top_bar: true,
      form_only_mode: false,
      friendtalk_rescue: { send_fail_alimtalk: true, retry_next_day_9am: true, max_loops: 2 },
      marketing_consent: { show_popup: true, note: '카카오톡 무료 안내 수신을 위해 마케팅 정보 수신 동의 팝업을 표시합니다.' }
    };

    // 2) admin_tab2_content (1~5단 설득 카피 · 1차 무료 오퍼 매력 집중 · 기존 이미지 100% 보존)
    var ytPains = (b.yt && Array.isArray(b.yt.target_pain_points) && b.yt.target_pain_points.length)
      ? b.yt.target_pain_points
      : [b.obj1, b.obj2, '혼자서 방향을 잡으려다 시간과 에너지를 소모하는 답답함'];
    var ytAhaClean = v101StripInternalMonetizationJargon((b.yt && b.yt.core_aha_moment) || selectedPitch.one_line_thesis || '');
    var rawTab2Blocks = [
      {
        step: 1,
        tag: selectedPitch.archetype === 'contrarian_hook' ? '핵심 반전 가이드' : (selectedPitch.archetype === 'interactive_diagnosis' ? '30초 무료 자가진단' : '무료 핵심 리포트'),
        title: v101StripInternalMonetizationJargon(leadMagnetTitle),
        subtitle: v101StripInternalMonetizationJargon(ytAhaClean || (b.brandName + '의 핵심 노하우를 지금 부담 없이 무료로 확인해 보세요.')),
        prompt_ko: b.brandName + ' 대표 핵심 장면 — 밝고 신뢰감 있는 한국인 전문가 미디엄 클로즈업, 따뜻한 자연광, 텍스트 없음'
      },
      {
        step: 2,
        title: '혹시 이런 고민으로 멈춰 계신가요?',
        items: ytPains.slice(0, 3).map(v101StripInternalMonetizationJargon),
        prompt_ko: '고민을 정리하는 한국인 고객의 일상 장면, 자연스러운 실내 자연광, 텍스트 없음'
      },
      {
        step: 3,
        title: '이번 무료 안내에서 바로 얻어가는 3가지',
        points: [
          '핵심 기준 요약 — ' + v101StripInternalMonetizationJargon(leadMagnetTitle),
          '유형별 맞춤 적용법 — ' + (normalizedFormOpts[0] ? normalizedFormOpts[0].answer_text : '내 상황 맞춤 포인트'),
          '실제 사례 기반 체크포인트 — 시행착오를 줄이는 핵심 순서'
        ],
        prompt_ko: b.brandName + ' 핵심 가이드와 체계적 체크리스트를 함께 확인하는 한국인 전문가, 4:3 밝은 실사, 텍스트 없음'
      },
      {
        step: 4,
        title: b.brandName + '이 현장에서 검증한 신뢰 기준',
        stat_highlight: '실제 현장 사례와 검증된 기준으로 정리한 무료 안내',
        prompt_ko: b.brandName + ' 깔끔하고 전문적인 한국 공간에서 환하게 웃는 전문가 프로필 실사, 텍스트 없음'
      },
      {
        step: 5,
        notice: '아래 간단한 질문 1가지만 선택하시면 카카오톡으로 바로 보내드립니다.',
        arrow_text: '👇 아래 신청 버튼에서 10초 만에 무료로 받아보세요',
        prompt_ko: '스마트폰으로 카카오톡 안내를 확인하며 안심하는 한국인 고객, 밝은 자연광, 텍스트 없음'
      }
    ];
    var compiledBlocks = rawTab2Blocks.map(function (blk, idx) {
      var prevB = prevBlocks[idx] || {};
      var keptImg = isValidExistingImg(prevB.image_url)
        ? prevB.image_url
        : (isValidExistingImg(prevB.visual_image) ? prevB.visual_image : null);
      var outB = Object.assign({}, prevB, blk, {
        step: idx + 1,
        image_url: keptImg,
        visual_image: keptImg,
        prompt_ko: blk.prompt_ko || prevB.prompt_ko || ''
      });
      if (prevB.must_use) outB.must_use = prevB.must_use;
      return outB;
    });
    var compiledTab2 = {
      bg_color: (prevAdmin5.admin_tab2_content && prevAdmin5.admin_tab2_content.bg_color) || '#F6F7F9',
      apply_bg_all: true,
      use_youtube_shorts_block: !!(prevAdmin5.admin_tab2_content && prevAdmin5.admin_tab2_content.use_youtube_shorts_block),
      youtube_shorts_url: (prevAdmin5.admin_tab2_content && prevAdmin5.admin_tab2_content.youtube_shorts_url) || (ytAsset && ytAsset.url) || '',
      blocks: compiledBlocks
    };

    // 3) admin_tab3_form (객관식 선저장 + 자동 태그/시트 액션 + needs_phone_call 규칙 + URL 앞뒤 공백 1칸)
    var guideBase = '아래 질문에 1가지만 선택해 주시면 카카오 알림톡으로 맞춤 안내를 바로 보내드립니다. 상세 안내: ' + mainUrl + ' 에서 언제든 확인하실 수 있습니다.';
    var formQuestions = [
      {
        id: 'q_pitch_qual_1',
        type: '객관식 선택',
        required: true,
        requires_save_first: true,
        question_text: coreCtx.qualifying_question.question,
        sheet_field: sheetField,
        sheet_var: sheetVar,
        fallback_text: sheetFallback20,
        options: normalizedFormOpts
      }
    ];
    if (coreCtx.needs_phone_call === true) {
      formQuestions.push({
        id: 'q_phone_happycall',
        type: '전화번호',
        required: true,
        question_text: '유선 해피콜 안내를 받으실 휴대폰 번호를 입력해 주세요'
      });
    }
    var compiledTab3 = {
      enabled: true,
      form_title: v91TrimChars(compiledTab1Title + ' 간편 신청', 36),
      guide_text: v91EnsureFormGuideUrlSpacing(guideBase),
      needs_phone_call: coreCtx.needs_phone_call === true,
      questions: formQuestions
    };

    // 4) & 5) admin_tab4_interval + admin_tab5_date 역산 컴파일 (+ 감독 믹스 디렉팅 반영)
    var bpSteps = v91DeepClone(Array.isArray(selectedPitch.journey_blueprint) ? selectedPitch.journey_blueprint : []);
    var mixSummary = '';

    // 감독 디렉팅 믹스 실행: 타 안(예: B안 자가진단 분기)을 지정 일차/슬롯에 정교하게 혼합
    if (director.rawNote && director.mixPitch && Array.isArray(director.mixPitch.journey_blueprint) && director.mixPitch.journey_blueprint.length > 1) {
      var donorStep = director.mixPitch.journey_blueprint[Math.min(1, director.mixPitch.journey_blueprint.length - 1)];
      var targetIdx = Math.min(Math.max(1, director.targetStepIdx), Math.max(1, bpSteps.length - 1));
      if (bpSteps[targetIdx]) {
        bpSteps[targetIdx]._director_mixed_branch = {
          source_pitch_id: director.mixPitch.pitch_id,
          source_archetype: director.mixPitch.archetype,
          hook_preview: donorStep.hook_preview,
          why_this_timing: '[감독 디렉팅 믹스: ' + director.mixPitch.pitch_id + '안 요소 결합] ' + director.rawNote + ' — ' + (donorStep.why_this_timing || ''),
          target_branch_summary: donorStep.target_branch_summary
        };
        bpSteps[targetIdx].why_this_timing = (bpSteps[targetIdx].why_this_timing || '') + ' · [감독 지시 반영: ' + director.rawNote + ']';
        mixSummary = selectedPitch.pitch_id + '안 베이스 + ' + (targetIdx + 1) + '번 슬롯(' + bpSteps[targetIdx].timing_label + ')에 ' + director.mixPitch.pitch_id + '안 분기 믹스 완료';
      }
    } else if (director.rawNote) {
      if (bpSteps[1]) {
        bpSteps[1].why_this_timing = (bpSteps[1].why_this_timing || '') + ' · [감독 지시 반영: ' + director.rawNote + ']';
      }
      mixSummary = selectedPitch.pitch_id + '안 베이스 + 감독 디렉팅("' + v91TrimChars(director.rawNote, 40) + '") 반영 완료';
    }

    var pool = (coreCtx.visual_assets && Array.isArray(coreCtx.visual_assets.carousel_recycle_pool))
      ? coreCtx.visual_assets.carousel_recycle_pool
      : [];
    var poolImg = function (idx) { return (pool[idx] && pool[idx].data_url) ? pool[idx].data_url : null; };
    var paidExcludeRule = { source: 'tag', key: stdTags.paid_exclude || '결제완료', op: 'not_includes' };
    var hotLeadTag = stdTags.hot_lead || '고관심';
    var interestTag = stdTags.interest || '관심';

    var buildCompiledCarouselCards = function (stepObj) {
      var baseHook = sanitizeText(stepObj.hook_preview || '').trim();
      return [
        {
          card_index: 1,
          image_url: poolImg(0),
          prompt_ko: '',
          header: v91TrimChars(b.brandName + ' 핵심 요약', 20),
          body: v91TrimChars(sheetVar + ' 관점에서 가장 먼저 확인해야 할 핵심 기준과 포인트를 정리했습니다.', 180),
          buttons: [{ label: '핵심요약', link_type: 'web_link', url: mainUrl, button_actions: [{ target: 'tag', mode: 'attach', tag_name: hotLeadTag }] }]
        },
        {
          card_index: 2,
          image_url: poolImg(1),
          prompt_ko: '',
          header: '실제 변화 사례 비교',
          body: v91TrimChars(baseHook || (b.brandName + '과 함께 문제를 해결한 실제 사례와 변화 데이터를 확인해 보세요.'), 180),
          buttons: [{ label: '사례보기', link_type: 'web_link', url: blogUrl, button_actions: [{ target: 'tag', mode: 'attach', tag_name: hotLeadTag }] }]
        },
        {
          card_index: 3,
          image_url: poolImg(2),
          prompt_ko: '',
          header: v91TrimChars(b.offerName, 20),
          body: v91TrimChars(b.offerName + (b.priceBand ? (' (' + b.priceBand + ')') : '') + ' 핵심 구성과 1:1 안내 절차를 지금 확인해 보세요.', 180),
          buttons: [{ label: '자세히보기', link_type: 'web_link', url: chatUrl, button_actions: [{ target: 'tag', mode: 'attach', tag_name: hotLeadTag }] }]
        }
      ];
    };

    var buildBranchesForStep = function (stepObj, isImmediateSlot) {
      var ch = stepObj.channel_type || 'public_alimtalk';
      var why = sanitizeText(stepObj.why_this_timing || '고객 심리 흐름에 맞춘 단계별 설계').trim();
      var hook = sanitizeText(stepObj.hook_preview || '').trim();
      if (isImmediateSlot) {
        return [{
          priority: 1,
          condition: { type: 'all', operator: 'AND', rules: [] },
          template_type: 'public_alimtalk',
          alimtalk_template_mode: 'public_paste',
          message: {
            title: v91TrimChars(b.brandName + ' 신청 접수 확인', 30),
            body: '#{이름}님, ' + b.brandName + ' 신청이 정상 접수되었습니다.\n선택하신 ' + sheetVar + ' 맞춤 안내 페이지가 도착했으니 아래 버튼에서 확인해 주세요.',
            image_url: null,
            prompt_ko: '',
            sheet_fallbacks: v91DeepClone(fbMap),
            buttons: [{
              label: '안내 페이지 확인',
              link_type: 'web_link',
              url: mainUrl,
              button_actions: [{ target: 'tag', mode: 'attach', tag_name: interestTag }]
            }],
            unsubscribe_footer_btn: false
          },
          intent_badge: '🎯 신청 직후 공용 문지기 알림톡 · 클릭 시 [' + interestTag + '] 자동 태깅',
          why_this_timing: why,
          ai_rationale: why
        }];
      }

      var branches = [];
      // 1순위 뜰채 분기: 감독 믹스 분기(예: B안 자가진단 분기) 또는 고관심/자가진단 타겟 분기
      if (stepObj._director_mixed_branch) {
        var mx = stepObj._director_mixed_branch;
        var diagTag = mx.source_archetype === 'interactive_diagnosis' ? '자가진단참여' : hotLeadTag;
        branches.push({
          priority: 1,
          condition: {
            type: 'filter',
            operator: 'AND',
            rules: [
              { source: 'tag', key: interestTag, op: 'includes' },
              paidExcludeRule
            ],
            summary_ko: '[' + interestTag + '] 포함 AND [결제완료] 미포함 (감독 믹스 ' + mx.source_pitch_id + '안 분기)'
          },
          template_type: ch === 'brand_carousel' ? 'brand_carousel' : 'free_friendtalk',
          alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
          message: {
            title: v91TrimChars(b.brandName + ' 자가진단 맞춤 분기 안내', 30),
            body: '#{이름}님, ' + sheetVar + ' 유형을 위해 준비한 1분 자가진단 체크포인트입니다.\n' + (mx.hook_preview || hook),
            image_url: null,
            prompt_ko: ch === 'brand_carousel'
              ? v91BuildCarouselPanoramaPromptKoV8(3, b.brandName + ' 자가진단 맞춤 안내')
              : v91BuildFriendtalkPromptKoV8(b.brandName + ' 자가진단 체크'),
            panorama_prompt_ko: ch === 'brand_carousel'
              ? v91BuildCarouselPanoramaPromptKoV8(3, b.brandName + ' 자가진단 맞춤 안내')
              : '',
            sheet_fallbacks: v91DeepClone(fbMap),
            buttons: [{
              label: '자가진단 확인',
              link_type: 'web_link',
              url: mainUrl,
              button_actions: [
                { target: 'tag', mode: 'attach', tag_name: diagTag },
                { target: 'tag', mode: 'attach', tag_name: hotLeadTag }
              ]
            }],
            unsubscribe_footer_btn: false
          },
          carousel_cards: ch === 'brand_carousel' ? buildCompiledCarouselCards(stepObj) : [],
          intent_badge: '🎛️ 감독 믹스(' + mx.source_pitch_id + '안 자가진단 분기) · 클릭 시 [' + diagTag + '] 태깅',
          why_this_timing: mx.why_this_timing || why,
          ai_rationale: mx.why_this_timing || why
        });
      } else if (ch === 'free_friendtalk' || ch === 'brand_carousel') {
        branches.push({
          priority: 1,
          condition: {
            type: 'filter',
            operator: 'AND',
            rules: [
              { source: 'tag', key: hotLeadTag, op: 'includes' },
              paidExcludeRule
            ],
            summary_ko: '[' + hotLeadTag + '] 포함 AND [결제완료] 미포함'
          },
          template_type: ch,
          alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
          message: {
            title: v91TrimChars(b.brandName + ' ' + stepObj.timing_label + ' 고관심 안내', 30),
            body: '#{이름}님, ' + sheetVar + '에 높은 관심을 보여주셔서 핵심 내용을 먼저 전해드립니다.\n' + hook,
            image_url: null,
            prompt_ko: ch === 'brand_carousel'
              ? v91BuildCarouselPanoramaPromptKoV8(3, b.brandName + ' 고관심 맞춤 안내')
              : v91BuildFriendtalkPromptKoV8(b.brandName + ' 고관심 핵심 안내'),
            panorama_prompt_ko: ch === 'brand_carousel'
              ? v91BuildCarouselPanoramaPromptKoV8(3, b.brandName + ' 고관심 맞춤 안내')
              : '',
            sheet_fallbacks: v91DeepClone(fbMap),
            buttons: [{
              label: ch === 'brand_carousel' ? '자세히보기' : '맞춤 안내 확인',
              link_type: 'web_link',
              url: chatUrl,
              button_actions: [{ target: 'tag', mode: 'attach', tag_name: hotLeadTag }]
            }],
            unsubscribe_footer_btn: false
          },
          carousel_cards: ch === 'brand_carousel' ? buildCompiledCarouselCards(stepObj) : [],
          intent_badge: '🔥 1순위 [' + hotLeadTag + '] 고관심 뜰채 분기',
          why_this_timing: why,
          ai_rationale: why
        });
      }

      // 기본/2순위 안전 분기 (결제완료 제외)
      var fallbackPrio = branches.length + 1;
      if (ch === 'public_alimtalk') {
        branches.push({
          priority: fallbackPrio,
          condition: {
            type: 'filter',
            operator: 'AND',
            rules: [paidExcludeRule],
            summary_ko: '[결제완료] 미포함 신청자 전체'
          },
          template_type: 'public_alimtalk',
          alimtalk_template_mode: 'public_paste',
          message: {
            title: v91TrimChars(b.brandName + ' ' + stepObj.timing_label + ' 안내', 30),
            body: v91SanitizeAlimtalkText(hook || ('#{이름}님, 신청하신 ' + sheetVar + ' 관련 안내 페이지가 도착하여 전해드립니다.'), b.brandName),
            image_url: null,
            prompt_ko: '',
            sheet_fallbacks: v91DeepClone(fbMap),
            buttons: [{
              label: '안내 페이지 보기',
              link_type: 'web_link',
              url: mainUrl,
              button_actions: [{ target: 'tag', mode: 'attach', tag_name: hotLeadTag }]
            }],
            unsubscribe_footer_btn: false
          },
          intent_badge: '🛡️ 공용 정보성 알림톡 문지기 · 웹 브릿지 클릭 시 [' + hotLeadTag + '] 태깅',
          why_this_timing: why,
          ai_rationale: why
        });
      } else {
        branches.push({
          priority: fallbackPrio,
          condition: {
            type: 'filter',
            operator: 'AND',
            rules: [paidExcludeRule],
            summary_ko: '[결제완료] 미포함 일반 신청자'
          },
          template_type: ch,
          alimtalk_template_mode: coreCtx.alimtalk_template_mode || 'unset_draft',
          message: {
            title: v91TrimChars(b.brandName + ' ' + stepObj.timing_label + ' 핵심 안내', 30),
            body: '#{이름}님, ' + sheetVar + ' 고민 해결을 위한 ' + b.brandName + ' 핵심 안내입니다.\n' + hook,
            image_url: null,
            prompt_ko: ch === 'brand_carousel'
              ? v91BuildCarouselPanoramaPromptKoV8(3, b.brandName + ' ' + stepObj.timing_label + ' 핵심 안내')
              : v91BuildFriendtalkPromptKoV8(b.brandName + ' ' + stepObj.timing_label),
            panorama_prompt_ko: ch === 'brand_carousel'
              ? v91BuildCarouselPanoramaPromptKoV8(3, b.brandName + ' ' + stepObj.timing_label + ' 핵심 안내')
              : '',
            sheet_fallbacks: v91DeepClone(fbMap),
            buttons: [{
              label: ch === 'brand_carousel' ? '핵심보기' : '내용 확인하기',
              link_type: 'web_link',
              url: mainUrl,
              button_actions: [{ target: 'tag', mode: 'attach', tag_name: hotLeadTag }]
            }],
            unsubscribe_footer_btn: false
          },
          carousel_cards: ch === 'brand_carousel' ? buildCompiledCarouselCards(stepObj) : [],
          intent_badge: ch === 'brand_carousel' ? '🎠 브랜드 캐러셀 설득 분기' : '💬 단계별 자유작성 설득 분기',
          why_this_timing: why,
          ai_rationale: why
        });
      }
      return branches.slice(0, 5);
    };

    var tab4Slots = [];
    var tab5Slots = [];
    var evDt = coreCtx.event_datetime || normalizeEventDatetime('', 'webinar_event');

    bpSteps.forEach(function (st, idx) {
      var isImm = idx === 0 || st.timing_kind === 'immediate';
      var why = sanitizeText(st.why_this_timing || '고객 심리 흐름에 맞춘 타이밍 설계').trim();
      if (isImm && tab4Slots.length === 0) {
        tab4Slots.push({
          slot_index: 1,
          timing_base: 'after_apply',
          delay_type: 'immediate',
          label: '바로 즉시',
          ignore_exclude_weekdays: true,
          days_after: 0,
          send_time: '',
          why_this_timing: why,
          ai_rationale: why,
          branches: buildBranchesForStep(st, true)
        });
      } else if (st.timing_kind === 'date') {
        var dOff = typeof st.date_offset === 'number' ? st.date_offset : -1;
        var dtStr = v91ShiftDatetime(evDt, dOff, { overrideTime: st.send_time || '19:00' });
        tab5Slots.push({
          slot_index: tab5Slots.length + 1,
          send_datetime: dtStr,
          label: sanitizeText(st.timing_label || ('지정일 발송 #' + (tab5Slots.length + 1))),
          is_night_event_post: false,
          why_this_timing: why,
          ai_rationale: why,
          branches: buildBranchesForStep(st, false)
        });
      } else {
        var dAfter = Math.max(1, Math.min(30, Number(st.days_after) || 1));
        var sTime = v101NormalizeSendTime(st.send_time || '12:10', st.channel_type !== 'public_alimtalk');
        tab4Slots.push({
          slot_index: tab4Slots.length + 1,
          timing_base: 'after_prev_slot',
          delay_type: 'days_after',
          label: sanitizeText(st.timing_label || ('바로 앞 메시지로부터 ' + dAfter + '일 뒤 ' + sTime)),
          ignore_exclude_weekdays: false,
          days_after: dAfter,
          send_time: sTime,
          why_this_timing: why,
          ai_rationale: why,
          branches: buildBranchesForStep(st, false)
        });
      }
    });

    // 마지막 자유작성 슬롯에 하단 수신거부 안전장치 부여
    if (tab4Slots.length > 1) {
      var lastSl = tab4Slots[tab4Slots.length - 1];
      if (lastSl && Array.isArray(lastSl.branches)) {
        lastSl.branches.forEach(function (br) {
          if (br && br.template_type === 'free_friendtalk' && br.message) {
            br.message.unsubscribe_footer_btn = true;
          }
        });
      }
    }

    var draftMaster = Object.assign({}, v91DeepClone(prevMaster), {
      meta: Object.assign({}, (prevMaster.meta && typeof prevMaster.meta === 'object') ? v91DeepClone(prevMaster.meta) : {}, {
        brand_name: b.brandName,
        campaign_core_context: coreCtx,
        ai_pitch_applied: {
          pitch_id: selectedPitch.pitch_id,
          archetype: selectedPitch.archetype,
          title: selectedPitch.title,
          director_note: director.rawNote,
          director_mix_summary: mixSummary,
          compiled_at: new Date().toISOString()
        }
      }),
      campaign_core_context: coreCtx,
      admin_5tabs: {
        schema_version: 'admin-5tabs-v9.1',
        admin_tab1_basic: compiledTab1,
        admin_tab2_content: compiledTab2,
        admin_tab3_form: compiledTab3,
        admin_tab4_interval: {
          enabled: true,
          exclude_weekdays: (prevAdmin5.admin_tab4_interval && Array.isArray(prevAdmin5.admin_tab4_interval.exclude_weekdays))
            ? prevAdmin5.admin_tab4_interval.exclude_weekdays.slice()
            : [],
          slots: tab4Slots
        },
        admin_tab5_date: {
          enabled: tab5Slots.length > 0,
          slots: tab5Slots
        }
      }
    });

    // 후처리 무결성: 매뉴얼 하드 규격 자동 교정 + 레거시 5키 양방향 동기화
    var repairedMaster = CONSULT.validateAndRepairSeriesCompliance(draftMaster);
    var syncedMaster = CONSULT.syncAdmin5TabsWithLegacyPayload(repairedMaster, { direction: 'admin_to_legacy' });
    var alimtalkCompliance = CONSULT.auditCampaignAlimtalkCompliance(syncedMaster.admin_5tabs);
    var costcoComparison = CONSULT.computeCostcoTierCostComparison(syncedMaster.admin_5tabs, syncedMaster.campaign_core_context);
    syncedMaster.series_strategy_meta = CONSULT.computeSeriesStrategyMeta(syncedMaster.admin_5tabs, syncedMaster.campaign_core_context);
    syncedMaster.series_strategy_meta.costco_cost_comparison = costcoComparison;

    return {
      ok: true,
      master: syncedMaster,
      admin_5tabs: syncedMaster.admin_5tabs,
      campaign_core_context: syncedMaster.campaign_core_context,
      selected_pitch_id: selectedPitch.pitch_id,
      director_note: director.rawNote,
      director_mix_summary: mixSummary,
      compliance_report: syncedMaster.compliance_report || { passed: true, repair_count: 0, repairs: [] },
      alimtalk_compliance: alimtalkCompliance,
      costco_cost_comparison: costcoComparison
    };
  };

  RagInterviewEngine.buildCampaignCoreContext = CONSULT.buildCampaignCoreContext;
  RagInterviewEngine.normalizeCampaignCoreContext = CONSULT.normalizeCampaignCoreContext;
  RagInterviewEngine.inferCampaignRecurrenceMode = CONSULT.inferCampaignRecurrenceMode;
  RagInterviewEngine.detectBusinessTrackProfile = CONSULT.detectBusinessTrackProfile;
  RagInterviewEngine.summarizeScannedReference = CONSULT.summarizeScannedReference;
  RagInterviewEngine.recommendQualifyingQuestion = CONSULT.recommendQualifyingQuestion;

  // V9.1 Exports
  RagInterviewEngine.buildAdmin5TabsMaster = CONSULT.buildAdmin5TabsMaster;
  RagInterviewEngine.syncAdmin5TabsWithLegacyPayload = CONSULT.syncAdmin5TabsWithLegacyPayload;
  RagInterviewEngine.validateAndRepairSeriesCompliance = CONSULT.validateAndRepairSeriesCompliance;
  RagInterviewEngine.buildDeterministicHighConvertingSeriesFallback = CONSULT.buildDeterministicHighConvertingSeriesFallback;
  RagInterviewEngine.computeSeriesStrategyMeta = CONSULT.computeSeriesStrategyMeta;
  RagInterviewEngine.buildFrontEnginePrompt = CONSULT.buildFrontEnginePrompt;
  RagInterviewEngine.buildBackEnginePrompt = CONSULT.buildBackEnginePrompt;
  RagInterviewEngine.generateHighConvertingCampaignParallel = CONSULT.generateHighConvertingCampaignParallel;
  RagInterviewEngine.ensureFormGuideUrlSpacing = v91EnsureFormGuideUrlSpacing;

  // V9.2 Exports
  RagInterviewEngine.buildUnifiedSeriesTimeline = CONSULT.buildUnifiedSeriesTimeline;
  RagInterviewEngine.evaluateTimelineForPersonaPath = CONSULT.evaluateTimelineForPersonaPath;
  RagInterviewEngine.updateUnifiedTimelineSlot = CONSULT.updateUnifiedTimelineSlot;
  RagInterviewEngine.sanitizeAlimtalkCopy = v91SanitizeAlimtalkText;

  // V9.3 Exports
  RagInterviewEngine.getDefaultPublicAlimtalkFavorites = CONSULT.getDefaultPublicAlimtalkFavorites;
  RagInterviewEngine.parsePublicAlimtalkTemplate = CONSULT.parsePublicAlimtalkTemplate;
  RagInterviewEngine.autoMapPublicAlimtalkVariables = CONSULT.autoMapPublicAlimtalkVariables;
  RagInterviewEngine.renderMergedPublicAlimtalk = CONSULT.renderMergedPublicAlimtalk;
  RagInterviewEngine.buildProCustomAlimtalkSubmissionDraft = CONSULT.buildProCustomAlimtalkSubmissionDraft;
  RagInterviewEngine.buildAdminSettingChecklist = CONSULT.buildAdminSettingChecklist;
  RagInterviewEngine.detectAlimtalkAdWarnings = v93DetectAlimtalkAdWarnings;

  // V9.4 Exports
  RagInterviewEngine.normalizeSheetField = v94NormalizeSheetField;
  RagInterviewEngine.normalizeSheetVarTokensInText = v94NormalizeSheetVarTokensInText;
  RagInterviewEngine.resolveOfferPriceTier = v94ResolveOfferPriceTier;
  RagInterviewEngine.parseActualTicketPriceKrw = v107ParseActualTicketPriceKrw;
  RagInterviewEngine.cleanCompleteKoreanPhrase = v94CleanCompleteKoreanPhrase;

  // V9.6 Exports
  RagInterviewEngine.assessAlimtalkApprovalRisk = CONSULT.assessAlimtalkApprovalRisk;
  RagInterviewEngine.auditCampaignAlimtalkCompliance = CONSULT.auditCampaignAlimtalkCompliance;
  RagInterviewEngine.computeUnifiedCostRoasSummary = CONSULT.computeUnifiedCostRoasSummary;

  // V10.1 Exports
  RagInterviewEngine.computeCostcoTierCostComparison = CONSULT.computeCostcoTierCostComparison;
  RagInterviewEngine.buildDeterministicThreeScenarioPitches = CONSULT.buildDeterministicThreeScenarioPitches;
  RagInterviewEngine.pitchThreeAiScenarios = CONSULT.pitchThreeAiScenarios;
  RagInterviewEngine.compileScenarioPitchToAdmin5Tabs = CONSULT.compileScenarioPitchToAdmin5Tabs;

  /* =========================================================================
   * [V10.3 과제 1 & 3] 코스트코형 가격·단가 단일 진실 원천(SSOT) · 체리피커 방어
   *                    경제성·손익분기 계산기 · 타임머신 AI 심리 해설 보강기
   * ========================================================================= */
  var GMT_V10_PRICING_SPEC = {
    version: 'V10.3',
    currency: 'KRW',
    tiers: {
      general: {
        tier_id: 'general',
        display_name: '일반 회원',
        badge_label: '일반 회원 (월 0원)',
        sheet_plan_value: 'Starter',
        sheet_note_tag: '[일반회원]',
        monthly_fee_krw: 0,
        annual_fee_krw: 0,
        rates: { alimtalk: 12.0, friendtalk_or_carousel: 35.0, brand_m_type: 55.0 },
        additional_concierge_fee_krw: 149000,
        welcome_first_concierge_fee_krw: 0,
        welcome_slot_note: '카톡 채널 연동 웰컴 선물: 첫 AI 전문가 맞춤 세팅 1회 0원 (일일 한정 슬롯 · 3~5영업일)',
        fast_track: false,
        sla_label: '일일 한정 슬롯 · 3~5영업일',
        annual_concierge_discount_unlocked: false
      },
      membership_monthly: {
        tier_id: 'membership_monthly',
        display_name: '고마워톡 멤버십 (월간)',
        badge_label: '👑 고마워톡 멤버십 (월간)',
        sheet_plan_value: 'PRO',
        sheet_note_tag: '[멤버십-월간]',
        monthly_fee_krw: 29000,
        annual_fee_krw: 348000,
        rates: { alimtalk: 6.5, friendtalk_or_carousel: 18.5, brand_m_type: 25.0 },
        additional_concierge_fee_krw: 149000,
        cherry_picker_guard_note: '월간 멤버십의 추가 전문가 세팅비는 정가 149,000원입니다 (연간 멤버십 전용 59,000원 특혜)',
        fast_track: true,
        sla_label: '최우선 패스트트랙 (24~48시간 우선 처리)',
        annual_concierge_discount_unlocked: false
      },
      membership_annual: {
        tier_id: 'membership_annual',
        display_name: '고마워톡 멤버십 (연간)',
        badge_label: '👑 고마워톡 멤버십 (연간)',
        sheet_plan_value: 'PRO',
        sheet_note_tag: '[멤버십-연간·패스트트랙]',
        monthly_fee_krw: 24167,
        annual_fee_krw: 290000,
        free_months: 2,
        rates: { alimtalk: 6.5, friendtalk_or_carousel: 18.5, brand_m_type: 25.0 },
        additional_concierge_fee_krw: 59000,
        fast_track: true,
        sla_label: '최우선 패스트트랙 (24~48시간 우선 처리)',
        annual_concierge_discount_unlocked: true,
        tier3_custom_funnel_perk: '3층 맞춤형 유입 장치(가챠·쿠폰함·실시간 견적기·진단 테스트) 우대가 및 우선 개발 배정'
      },
      operator: {
        tier_id: 'operator',
        display_name: '운영자',
        badge_label: '🛡️ 운영자 · 무제한',
        sheet_plan_value: '운영자',
        sheet_note_tag: '[운영자·패스트트랙]',
        monthly_fee_krw: 0,
        annual_fee_krw: 0,
        rates: { alimtalk: 6.5, friendtalk_or_carousel: 18.5, brand_m_type: 25.0 },
        additional_concierge_fee_krw: 0,
        fast_track: true,
        unlimited: true,
        sla_label: '운영자 패스트트랙 (즉시 처리)',
        annual_concierge_discount_unlocked: true
      }
    },
    general: null,
    membership_monthly: null,
    membership_annual: null,
    operator: null,
    skus: {
      membership_annual: {
        sku: 'membership_annual',
        orderName: '고마워톡 연간 멤버십 (2개월 무료 · 최저 실비 발송 · 패스트트랙 · 추가세팅 59,000원 해금)',
        shortTitle: '고마워톡 연간 멤버십',
        priceLabel: '290,000원 / 년 (2개월 무료)',
        amount: 290000,
        billingCycle: 'annual',
        grantsTier: 'membership_annual',
        requiresAnnualMembership: false,
        recommended: true,
        badge: '🏆 BEST 추천 · 2개월 무료',
        summary: '최저 실비(6.5/18.5/25원) + 24~48시간 패스트트랙 + 추가 세팅 59,000원 특혜 해금 + 3층 유입장치 우대'
      },
      membership_monthly: {
        sku: 'membership_monthly',
        orderName: '고마워톡 월간 멤버십 (최저 실비 발송 · 패스트트랙)',
        shortTitle: '고마워톡 월간 멤버십',
        priceLabel: '29,000원 / 월',
        amount: 29000,
        billingCycle: 'monthly',
        grantsTier: 'membership_monthly',
        requiresAnnualMembership: false,
        recommended: false,
        badge: '⚡ 부담 없는 시작',
        summary: '최저 실비(6.5/18.5/25원) + 24~48시간 패스트트랙 (※ 추가 전문가 세팅은 정가 149,000원 적용)'
      },
      concierge_single_general: {
        sku: 'concierge_single_general',
        orderName: '고마워톡 전문가 맞춤 캠페인 추가 세팅 (일반/월간 회원 정가)',
        shortTitle: '전문가 맞춤 캠페인 추가 세팅',
        priceLabel: '149,000원 / 건',
        amount: 149000,
        billingCycle: 'one_time',
        grantsTier: null,
        requiresAnnualMembership: false,
        recommended: false,
        badge: '단건 의뢰 (정가)',
        summary: '일반·월간 회원용 추가 캠페인 세팅 단건 (패스트트랙 우선 배정 포함)'
      },
      concierge_single_annual_member: {
        sku: 'concierge_single_annual_member',
        orderName: '고마워톡 연간 멤버십 전용 전문가 추가 세팅 (특혜가)',
        shortTitle: '연간 멤버십 전용 추가 세팅',
        priceLabel: '59,000원 / 건 (연간 전용)',
        amount: 59000,
        billingCycle: 'one_time',
        grantsTier: null,
        requiresAnnualMembership: true,
        recommended: false,
        badge: '👑 연간 회원 전용 60%↓',
        summary: '연간 멤버십 보유 파트너 전용 특혜가 (정가 149,000원 → 59,000원 · 90,000원 절감)'
      },
      annual_plus_concierge_bundle: {
        sku: 'annual_plus_concierge_bundle',
        orderName: '고마워톡 연간 멤버십 + 전문가 추가 세팅 1건 동시 패키지',
        shortTitle: '연간 멤버십 + 추가 세팅 1건 패키지',
        priceLabel: '349,000원 (즉시 9만원 절감)',
        amount: 349000,
        billingCycle: 'annual_bundle',
        grantsTier: 'membership_annual',
        requiresAnnualMembership: false,
        recommended: false,
        badge: '🎁 동시 가입 패키지',
        summary: '연간 멤버십(29만) + 추가 세팅 특혜(5.9만) 즉시 동시 적용 · 패스트트랙 바로 착수'
      }
    }
  };
  GMT_V10_PRICING_SPEC.general = GMT_V10_PRICING_SPEC.tiers.general;
  GMT_V10_PRICING_SPEC.membership_monthly = GMT_V10_PRICING_SPEC.tiers.membership_monthly;
  GMT_V10_PRICING_SPEC.membership_annual = GMT_V10_PRICING_SPEC.tiers.membership_annual;
  GMT_V10_PRICING_SPEC.operator = GMT_V10_PRICING_SPEC.tiers.operator;

  CONSULT.GMT_V10_PRICING_SPEC = GMT_V10_PRICING_SPEC;

  CONSULT.resolveV10PlanTier = function (rawInput) {
    if (rawInput && typeof rawInput === 'object') {
      var explicit = String(
        rawInput.v10PlanTier ||
        rawInput.v10_plan_tier ||
        (rawInput._SYS_META && rawInput._SYS_META.v10PlanTier) ||
        (rawInput.rawMeta && rawInput.rawMeta.v10PlanTier) ||
        ''
      ).trim().toLowerCase();
      if (explicit === 'operator' || explicit === 'membership_annual' || explicit === 'membership_monthly' || explicit === 'general') {
        return explicit;
      }
      if (rawInput.isOperator === true || rawInput.isAdminOperator === true || rawInput.isUnlimited === true) {
        return 'operator';
      }
      return CONSULT.resolveV10PlanTier(rawInput.tier || rawInput.plan || rawInput.planLabel || rawInput.current_plan || '');
    }
    var s = String(rawInput === null || rawInput === undefined ? '' : rawInput).trim().toLowerCase();
    if (!s) return 'general';
    if (s === 'operator' || s.indexOf('운영자') !== -1 || s.indexOf('admin') !== -1) return 'operator';
    if (s === 'membership_annual' || s.indexOf('연간') !== -1 || s.indexOf('annual') !== -1) return 'membership_annual';
    if (s === 'membership_monthly' || s.indexOf('월간') !== -1 || s.indexOf('monthly') !== -1 || s === 'pro' || s.indexOf('pro(') === 0 || s.indexOf('멤버십') !== -1) {
      return 'membership_monthly';
    }
    return 'general';
  };

  CONSULT.formatV10PlanBadge = function (rawTier) {
    var t = CONSULT.resolveV10PlanTier(rawTier);
    var spec = GMT_V10_PRICING_SPEC.tiers[t] || GMT_V10_PRICING_SPEC.tiers.general;
    return spec.badge_label;
  };

  CONSULT.validateV10SkuEligibility = function (skuId, currentTierInput) {
    var key = String(skuId || '').trim();
    var skuSpec = GMT_V10_PRICING_SPEC.skus[key] || null;
    var currentTier = CONSULT.resolveV10PlanTier(currentTierInput);
    if (!skuSpec) {
      return {
        ok: false,
        errorCode: 'INVALID_SKU',
        currentTier: currentTier,
        allowedSkus: Object.keys(GMT_V10_PRICING_SPEC.skus),
        message: '지원하지 않는 결제 상품(SKU)입니다.'
      };
    }
    if (skuSpec.requiresAnnualMembership && currentTier !== 'membership_annual' && currentTier !== 'operator') {
      return {
        ok: false,
        errorCode: 'ANNUAL_MEMBERSHIP_REQUIRED',
        currentTier: currentTier,
        sku: key,
        allowedSkus: ['concierge_single_general', 'annual_plus_concierge_bundle'],
        message: '추가 세팅 59,000원 특혜는 연간 멤버십 보유 파트너 전용입니다. 일반/월간 회원은 단건 정가(149,000원) 또는 연간 멤버십+추가 세팅 패키지(349,000원)를 선택해 주세요.'
      };
    }
    return {
      ok: true,
      currentTier: currentTier,
      sku: key,
      spec: v91DeepClone(skuSpec)
    };
  };

  CONSULT.calculateV10MembershipEconomics = function (admin5Tabs, coreContext, monthlyLeads) {
    var costco = CONSULT.computeCostcoTierCostComparison(admin5Tabs, coreContext);
    var roas = CONSULT.computeUnifiedCostRoasSummary(admin5Tabs, coreContext);
    var leadsNum = Number(monthlyLeads);
    var leads = (Number.isFinite(leadsNum) && leadsNum > 0) ? Math.round(leadsNum) : 100;

    var genPerLead = Number(costco.general_cost_per_lead_krw) || 0;
    var memPerLead = Number(costco.membership_cost_per_lead_krw) || 0;
    var diffPerLead = Math.round(Math.max(0, genPerLead - memPerLead) * 10) / 10;

    var monthlyFee = GMT_V10_PRICING_SPEC.tiers.membership_monthly.monthly_fee_krw; // 29,000
    var annualFee = GMT_V10_PRICING_SPEC.tiers.membership_annual.annual_fee_krw;   // 290,000
    var conciergeGeneral = GMT_V10_PRICING_SPEC.tiers.general.additional_concierge_fee_krw; // 149,000
    var conciergeMonthly = GMT_V10_PRICING_SPEC.tiers.membership_monthly.additional_concierge_fee_krw; // 149,000
    var conciergeAnnual = GMT_V10_PRICING_SPEC.tiers.membership_annual.additional_concierge_fee_krw; // 59,000
    var conciergeDiscountPerOrder = conciergeGeneral - conciergeAnnual; // 90,000

    var breakevenMonthlyLeads = diffPerLead > 0 ? Math.ceil(monthlyFee / diffPerLead) : 0;
    var breakevenAnnualAvgLeads = diffPerLead > 0 ? Math.ceil((annualFee / 12) / diffPerLead) : 0;

    function calcScenario(leadCount) {
      var mGen = Math.round(genPerLead * leadCount);
      var mMem = Math.round(memPerLead * leadCount);
      var mSendSave = Math.max(0, mGen - mMem);
      var aSendSave = mSendSave * 12;
      var aTotalSaveWithOneConcierge = aSendSave + conciergeDiscountPerOrder;
      return {
        monthly_leads: leadCount,
        monthly_general_send_cost_krw: mGen,
        monthly_membership_send_cost_krw: mMem,
        monthly_send_savings_krw: mSendSave,
        annual_send_savings_krw: aSendSave,
        net_monthly_savings_after_monthly_fee_krw: mSendSave - monthlyFee,
        net_annual_savings_after_annual_fee_krw: aSendSave - annualFee,
        annual_concierge_1order_savings_krw: conciergeDiscountPerOrder,
        annual_total_savings_with_one_concierge_krw: aTotalSaveWithOneConcierge,
        net_annual_total_savings_with_one_concierge_krw: aTotalSaveWithOneConcierge - annualFee
      };
    }

    var primary = calcScenario(leads);
    return {
      pricing_version: GMT_V10_PRICING_SPEC.version,
      rates: {
        general: v91DeepClone(GMT_V10_PRICING_SPEC.tiers.general.rates),
        membership: v91DeepClone(GMT_V10_PRICING_SPEC.tiers.membership_annual.rates)
      },
      concierge_fees_krw: {
        general: conciergeGeneral,
        membership_monthly: conciergeMonthly,
        membership_annual: conciergeAnnual,
        annual_discount_per_order: conciergeDiscountPerOrder
      },
      membership_fees_krw: {
        monthly: monthlyFee,
        annual: annualFee,
        annual_free_months: 2
      },
      counts: v91DeepClone(costco.counts),
      general_cost_per_lead_krw: genPerLead,
      membership_cost_per_lead_krw: memPerLead,
      savings_per_lead_krw: diffPerLead,
      savings_pct: costco.savings_pct,
      breakeven_monthly_leads: breakevenMonthlyLeads,
      breakeven_annual_monthly_leads: breakevenAnnualAvgLeads,
      monthly_leads: leads,
      monthly_general_send_cost_krw: primary.monthly_general_send_cost_krw,
      monthly_membership_send_cost_krw: primary.monthly_membership_send_cost_krw,
      monthly_send_savings_krw: primary.monthly_send_savings_krw,
      annual_send_savings_krw: primary.annual_send_savings_krw,
      net_monthly_savings_after_monthly_fee_krw: primary.net_monthly_savings_after_monthly_fee_krw,
      net_annual_savings_after_annual_fee_krw: primary.net_annual_savings_after_annual_fee_krw,
      annual_total_savings_with_one_concierge_krw: primary.annual_total_savings_with_one_concierge_krw,
      net_annual_total_savings_with_one_concierge_krw: primary.net_annual_total_savings_with_one_concierge_krw,
      scenarios: {
        leads_100: calcScenario(100),
        leads_400: calcScenario(400)
      },
      roas_summary: roas,
      costco_comparison: costco,
      summary_ko: '1인 풀코스 멤버십 ' + memPerLead + '원 vs 일반 ' + genPerLead + '원 (월 ' + breakevenMonthlyLeads + '명 유입 시 멤버십 본전 · 월 ' + leads + '명 기준 연간 발송비 ' + primary.annual_send_savings_krw.toLocaleString() + '원 + 추가세팅 1건 포함 총 ' + primary.annual_total_savings_with_one_concierge_krw.toLocaleString() + '원 절감)'
    };
  };

  CONSULT.buildSlotAiRationale = function (item, branch, idx, coreCtx) {
    var br = (branch && typeof branch === 'object') ? branch : ((item && Array.isArray(item.branches) && item.branches[0]) || {});
    var existing = sanitizeText(
      br.ai_rationale || br.why_this_timing ||
      (item && (item.ai_rationale || item.why_this_timing)) ||
      ''
    ).trim();
    if (existing) {
      return existing.indexOf('💡') === 0 ? existing : ('💡 ' + existing);
    }
    var tpl = String(br.template_type || 'public_alimtalk');
    var timingLbl = String((item && item.timingLabel) || '').trim();
    var isImm = !!(item && item.isImmediate) || idx === 0;
    var isDate = !!(item && item.sourceTab === 'admin_tab5_date');
    var isNight = !!(item && item.isNightEventPost);
    var aha = sanitizeText((coreCtx && coreCtx.aha_moment) || '').trim();

    if (isImm) {
      return '💡 왜 지금일까요? 신청 직후 기대감과 도파민이 가장 높을 때 알림톡으로 즉시 자료·안내를 전달해 첫 클릭 행동을 이끌어냅니다.';
    }
    if (isNight) {
      return '💡 왜 지금일까요? 행사·라이브 직후 열기가 식기 전에 핵심 정리와 다음 행동 링크를 건네 전환 골든타임을 잡습니다.';
    }
    if (isDate) {
      return '💡 왜 지금일까요? ' + (timingLbl || '지정 일시') + '에 맞춰 노쇼를 줄이고 참석·확인 기대감을 끌어올리는 리마인드 타이밍입니다.';
    }
    if (tpl === 'brand_carousel') {
      return '💡 왜 지금일까요? 고객이 비교·고민할 시점에 카드 스와이프 캐러셀로 ' + (aha ? ('핵심 증거(' + v91TrimChars(aha, 28) + ')와 ') : '') + '실제 후기·혜택을 시각적으로 각인시킵니다.';
    }
    if (tpl === 'brand_m_type') {
      return '💡 왜 지금일까요? 채널 추가를 놓친 마케팅 동의 고객까지 폭넓게 도달해 이탈 직전 관심을 다시 불러옵니다.';
    }
    if (tpl === 'free_friendtalk') {
      if (idx >= 2) {
        return '💡 왜 지금일까요? 망설임이 남아 있는 미결제 고객에게 부담 없는 혜택·마감 리마인드를 건네 최종 결정을 돕습니다.';
      }
      return '💡 왜 지금일까요? 첫 신청의 기억이 선명한 시점에 핵심 포인트와 신뢰 사례를 가볍게 리마인드해 다음 행동으로 연결합니다.';
    }
    return '💡 왜 지금일까요? 고객 심리 흐름에 맞춰 신뢰를 차곡차곡 쌓고 자연스럽게 다음 단계로 안내하는 최적 타이밍입니다.';
  };

  /* ── [V10.5-2 과제 2] 핵심 주제 명사구 정제기 & 무절단 완결 한국어 카피 유틸 ── */
  var V105_DANGLING_TAIL_RE = /^(?:및|또는|그리고|과|와|의|을|를|은|는|이|가|에|에서|으로|로|부터|까지|대한|위한|통한|하는|되는|있는|없는|바로|가장|따라|잘|더|꼭|너무|정말|매우|좀|그냥|만드는|알려주는|다루는|가르쳐주는|소개하는|해드립니다|드립니다|합니다|해요|됩니다|입니다|있을지|없을지|될지|할지|인지|wi|[a-zA-Z]{1,2})$/i;

  function ensureCompleteKoreanCopy(rawText, maxChars, fallback) {
    var limit = Math.max(8, Number(maxChars) || 48);
    var fb = sanitizeText(toCleanDisplayText(fallback, '')).trim();
    var s = sanitizeText(toCleanDisplayText(rawText, ''))
      .replace(/#\{@[^}]+\}/g, '')
      .replace(/#\{[^}]+\}/g, '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/\.{2,}|…+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s) return fb;

    var stripDanglingWords = function (text) {
      var cur = String(text || '').replace(/[\s,·|—:\-/(\[]+$/, '').trim();
      var words = cur.split(/\s+/).filter(Boolean);
      while (words.length > 1 && V105_DANGLING_TAIL_RE.test(words[words.length - 1].replace(/[.!?'"”’)\]]+$/g, ''))) {
        words.pop();
      }
      cur = words.join(' ').replace(/[\s,·|—:\-/(\[]+$/, '').trim();
      if ((cur.match(/\(/g) || []).length > (cur.match(/\)/g) || []).length) {
        cur = cur.replace(/\([^)]*$/, '').trim();
      }
      return cur;
    };

    if (Array.from(s).length <= limit) {
      return stripDanglingWords(s) || fb;
    }

    // 1) 문장 경계가 있으면 첫 완결 문장 우선
    var sentParts = s.split(/(?<=[.!?])\s+/).filter(Boolean);
    if (sentParts.length > 1 && Array.from(sentParts[0]).length <= limit && Array.from(sentParts[0]).length >= 8) {
      return stripDanglingWords(sentParts[0]) || fb;
    }

    // 2) 공백(어절) 단위로만 안전 축약 — 단어 중간 .slice() 절대 금지!
    var tokens = s.split(/\s+/).filter(Boolean);
    var outTokens = [];
    var curLen = 0;
    for (var i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      var addLen = (outTokens.length ? 1 : 0) + Array.from(tk).length;
      if (outTokens.length > 0 && (curLen + addLen) > limit) break;
      if (outTokens.length === 0 && addLen > limit) {
        outTokens.push(tk);
        break;
      }
      outTokens.push(tk);
      curLen += addLen;
    }
    var joined = stripDanglingWords(outTokens.join(' '));
    return joined || fb || s;
  }

  function extractConciseTopicNoun(rawText, fallback) {
    var fb = sanitizeText(toCleanDisplayText(fallback, '우리 서비스')).trim() || '우리 서비스';
    var s = sanitizeText(toCleanDisplayText(rawText, ''))
      .replace(/[\r\n]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s) return fb;

    // 영문-한글 혼용 대표 표현 자연화 (예: wiki를 만드는 방법을 알려주는 강의 -> 위키 제작 강의)
    s = s.replace(/\bwiki\b/gi, '위키');
    s = s.replace(/\bnotion\b/gi, '노션');
    s = s.replace(/\bblog\b/gi, '블로그');

    // 장황한 관형절·서술어 패턴을 간결한 명사구로 정제
    s = s
      .replace(/(?:을|를)\s*만드는\s*방법(?:을|이)?\s*(?:알려\s*주는|가르쳐\s*주는|다루는|소개하는|설명하는)?/g, ' 제작 ')
      .replace(/(?:을|를)\s*만드는\s*법(?:을|이)?\s*(?:알려\s*주는|가르쳐\s*주는|다루는|소개하는)?/g, ' 제작 ')
      .replace(/(?:을|를)\s*(?:구축|제작|설계|개설)하는\s*(?:방법|법)(?:을|이)?\s*(?:알려\s*주는|가르쳐\s*주는|다루는|소개하는)?/g, ' 구축 ')
      .replace(/(?:을|를)\s*(?:운영|활용|사용|시작|관리|작성)하는\s*(?:방법|법)(?:을|이)?\s*(?:알려\s*주는|가르쳐\s*주는|다루는|소개하는)?/g, ' 활용 ')
      .replace(/(?:하는|되는|배우는)\s*방법(?:을|이)?\s*(?:알려\s*주는|가르쳐\s*주는|다루는|소개하는)?/g, ' 실전 ')
      .replace(/(?:을|를)\s*알려\s*주는/g, ' ')
      .replace(/(?:을|를)\s*가르쳐\s*주는/g, ' ')
      .replace(/(?:을|를)\s*다루는/g, ' ')
      .replace(/(?:을|를)\s*위한\s*/g, ' ')
      .replace(/(?:에|에게)\s*대한\s*/g, ' ')
      .replace(/(?:을|를)\s*대행\s*해\s*드립니다/g, ' 대행')
      .replace(/(?:대행\s*)?(?:해\s*드립니다|해드립니다|드립니다|알려드립니다|제공합니다|진행합니다|운영합니다|도와드립니다|해드려요|알려드려요|합니다|해요|됩니다|입니다)\s*[.!?]*$/g, '')
      .replace(/(?:걱정됩니다|고민입니다|궁금합니다|어렵습니다|힘듭니다|부담됩니다)\s*[.!?]*$/g, '')
      .replace(/^(?:초보(?:자)?|입문자|누구나|쉽고\s*빠르게|하루\s*만에|완전\s*초보)\s+(?=[가-힣A-Za-z0-9]{2,}\s+[가-힣A-Za-z0-9]{2,})/g, '')
      .replace(/[.!?…~]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    // 불용어/조사 어절 제거 및 어절 단위 길이 정리 (단어 중간 절단 절대 금지)
    var rawWords = s.split(/\s+/).filter(Boolean);
    var cleanedWords = [];
    for (var i = 0; i < rawWords.length; i++) {
      var w = rawWords[i].replace(/^[,·/'"“‘(\[]+|[,·/'"”’)\]]+$/g, '').trim();
      if (!w) continue;
      if (V105_DANGLING_TAIL_RE.test(w)) continue;
      // 끝 조사 제거 (길이가 3자 이상인 명사+조사만 안전 정리)
      if (Array.from(w).length >= 3 && /(?:을|를|은|는|이|가)$/.test(w) && !/(?:강의|관리|요리|수리|대리|세무|노무|기장|코칭|컨설팅|클래스|프로그램|서비스|특강|세미나|설명회|상담|체험|교육|학원|병원|클리닉|매장|카페|식당|스토어|브랜드|위키)$/.test(w)) {
        w = w.replace(/(?:을|를)$/, '');
      }
      if (w && cleanedWords.indexOf(w) === -1) {
        cleanedWords.push(w);
      }
    }

    if (!cleanedWords.length) return fb;

    // 최대 3~4어절, 공백 포함 16자 이내의 핵심 명사구로 정리 (초과 시 앞 수식어/불필요 어절 정리, 어절 중간 절단 없음)
    var candidate = cleanedWords.join(' ');
    if (Array.from(candidate).length > 16 && cleanedWords.length > 3) {
      // 앞 핵심 2~3어절 + 마지막 핵심 명사 보존 시도
      var head = cleanedWords.slice(0, 2);
      var tail = cleanedWords[cleanedWords.length - 1];
      var combo = (head.indexOf(tail) === -1) ? head.concat([tail]).join(' ') : head.join(' ');
      if (Array.from(combo).length <= 16) {
        candidate = combo;
      } else {
        candidate = cleanedWords.slice(0, 3).join(' ');
      }
    }
    if (Array.from(candidate).length > 18 && cleanedWords.length > 2) {
      var trimmed = [];
      var len = 0;
      for (var k = 0; k < cleanedWords.length; k++) {
        var wk = cleanedWords[k];
        var nextLen = (trimmed.length ? 1 : 0) + Array.from(wk).length;
        if (trimmed.length > 0 && (len + nextLen) > 16) break;
        trimmed.push(wk);
        len += nextLen;
      }
      candidate = trimmed.join(' ');
    }

    return ensureCompleteKoreanCopy(candidate, 18, fb);
  }

  function extractConciseHesitationNoun(rawHesitation, fallback) {
    var fb = sanitizeText(toCleanDisplayText(fallback, '시작 전 막연한 우려')).trim();
    var s = sanitizeText(toCleanDisplayText(rawHesitation, ''))
      .replace(/[\r\n]+/g, ' ')
      .replace(/[.!?…~]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s) return fb;

    if (/컴퓨터|IT|기술|코딩|기계|초보|잘\s*몰라|따라갈|따라\s*갈/.test(s)) {
      return '기초 지식 부족에 대한 부담';
    }
    if (/비용|가격|수강료|비싸|돈|결제/.test(s)) {
      return '비용 대비 효과에 대한 고민';
    }
    if (/시간|바빠|바쁜|꾸준히|완강|병행/.test(s)) {
      return '시간 부족과 꾸준한 참여 부담';
    }
    if (/효과|결과|성과|믿을|신뢰|의심|진짜/.test(s)) {
      return '실제 성과와 신뢰에 대한 의문';
    }
    if (/나에게|맞을지|수준|난이도|초급|심화/.test(s)) {
      return '내 상황·수준 적합성 고민';
    }

    s = s
      .replace(/\s*(?:걱정됩니다|고민입니다|불안합니다|의심됩니다|부담됩니다|어렵습니다|힘듭니다|걱정돼요|고민돼요|걱정이에요|고민이에요|걱정|고민|의심|우려|부담)\s*$/g, '')
      .replace(/\s*(?:할지|될지|있을지|없을지|맞을지|괜찮을지)\s*$/g, '')
      .trim();
    var concise = ensureCompleteKoreanCopy(s, 16, '');
    return concise ? (concise + ' 우려') : fb;
  }

  /* ── [V10.5-1/V10.5-2 과제 2·4] 하드코딩 클리셰 0건 동적 폴백 & 실시간 Gemini 맞춤 인터뷰 연료 1회 일괄 생성기 ── */
  var V105_CLICHE_BLOCK_RE = new RegExp('(?:\\uB0B4\\s*\\uCCB4\\uD615\\u00B7\\uCDE8\\uD5A5|\\uC2B9\\uC778\\u00B7\\uB9E4\\uCD9C\\s*\\uBCC0\\uD654|\\uB0B4\\s*\\uC0AC\\uC5C5\\u00B7\\uC0C1\\uD669\\s*\\uC22B\\uC790|\\uCCAB\\s*\\uBC29\\uBB38\\s*\\uACE0\\uAC1D\\s*\\uD55C\\uC815\\s*1\\uD68C\\s*\\uCCB4\\uD5D8)', 'i');

  function sanitizeV105FuelText(raw, fallback, maxChars) {
    var s = sanitizeText(toCleanDisplayText(raw, '')).replace(/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/g, '파트너').trim();
    if (!s || V105_CLICHE_BLOCK_RE.test(s)) {
      return sanitizeText(fallback || '').trim();
    }
    return maxChars ? ensureCompleteKoreanCopy(s, maxChars, fallback || s) : s;
  }

  CONSULT.extractConciseTopicNoun = extractConciseTopicNoun;
  CONSULT.extractConciseHesitationNoun = extractConciseHesitationNoun;
  CONSULT.ensureCompleteKoreanCopy = ensureCompleteKoreanCopy;

  CONSULT.buildDynamicContextualInterviewFuelFallback = function (ctx) {
    ctx = ctx || {};
    var offerRaw = sanitizeText(toCleanDisplayText(
      ctx.coreOfferName || (ctx.core_offer && ctx.core_offer.name) || '',
      ''
    )).trim();
    var topicRaw = sanitizeText(toCleanDisplayText(
      ctx.industryTopic || ctx.subIndustry || ctx.brandName || '',
      ''
    )).trim();
    var targetRaw = sanitizeText(toCleanDisplayText(
      ctx.targetCustomer || ctx.targetAudience || '',
      ''
    )).trim();
    var actionRaw = sanitizeText(toCleanDisplayText(ctx.desired_customer_action || '', '')).trim();
    var priceRaw = sanitizeText(toCleanDisplayText(
      ctx.priceBand || (ctx.core_offer && ctx.core_offer.price_band) || '',
      ''
    )).trim();

    var topicNoun = extractConciseTopicNoun(offerRaw || topicRaw, '우리 서비스');
    var targetNoun = targetRaw ? extractConciseTopicNoun(targetRaw, '관심 고객') : '관심 고객';

    var isRevisit = actionRaw === 'revisit_referral';
    var isEvent = actionRaw === 'event_attendance';

    var step2Benefits = isRevisit
      ? [
          {
            id: 'dyn_benefit_1',
            tag: '재방문 혜택',
            title: ensureCompleteKoreanCopy(topicNoun + ' 기존 고객 감사 우대권', 26, '기존 고객 감사 우대권'),
            reason: '이미 경험한 고객에게 자연스러운 재방문 명분을 제공합니다.',
            conversionPoint: '이미 경험한 고객에게 자연스러운 재방문 명분을 제공합니다.'
          },
          {
            id: 'dyn_benefit_2',
            tag: '지인 소개',
            title: ensureCompleteKoreanCopy(topicNoun + ' 지인 동반 감사 쿠폰팩', 26, '지인 동반 감사 쿠폰팩'),
            reason: '지인과 함께 나누는 혜택이 자발적 소개로 이어집니다.',
            conversionPoint: '지인과 함께 나누는 혜택이 자발적 소개로 이어집니다.'
          },
          {
            id: 'dyn_benefit_3',
            tag: '활용 가이드',
            title: ensureCompleteKoreanCopy(topicNoun + ' 사후 핵심 활용 가이드', 26, '사후 핵심 활용 가이드'),
            reason: '세심한 사후 안내로 브랜드 신뢰와 재이용률을 높입니다.',
            conversionPoint: '세심한 사후 안내로 브랜드 신뢰와 재이용률을 높입니다.'
          }
        ]
      : isEvent
      ? [
          {
            id: 'dyn_benefit_1',
            tag: '사전 요약본',
            title: ensureCompleteKoreanCopy(topicNoun + ' 사전 핵심 요약집', 26, '사전 핵심 요약집'),
            reason: '미리 받아보는 요약 자료가 기대감과 참석률을 함께 높입니다.',
            conversionPoint: '미리 받아보는 요약 자료가 기대감과 참석률을 함께 높입니다.'
          },
          {
            id: 'dyn_benefit_2',
            tag: '우선 답변권',
            title: ensureCompleteKoreanCopy(topicNoun + ' 사전 질문 우선 답변권', 26, '사전 질문 우선 답변권'),
            reason: '내 고민을 직접 다뤄준다는 확신이 신청을 이끌어냅니다.',
            conversionPoint: '내 고민을 직접 다뤄준다는 확신이 신청을 이끌어냅니다.'
          },
          {
            id: 'dyn_benefit_3',
            tag: '실전 시트',
            title: ensureCompleteKoreanCopy(topicNoun + ' 실전 따라하기 체크표', 26, '실전 따라하기 체크표'),
            reason: '바로 써먹을 실용적 자료가 신청 장벽을 낮춥니다.',
            conversionPoint: '바로 써먹을 실용적 자료가 신청 장벽을 낮춥니다.'
          }
        ]
      : [
          {
            id: 'dyn_benefit_1',
            tag: '핵심 가이드',
            title: ensureCompleteKoreanCopy(topicNoun + ' 시작 전 핵심 체크표', 26, '시작 전 핵심 체크표'),
            reason: '결정 전 꼭 궁금한 기준을 정리해 첫 신청 장벽을 낮춥니다.',
            conversionPoint: '결정 전 꼭 궁금한 기준을 정리해 첫 신청 장벽을 낮춥니다.'
          },
          {
            id: 'dyn_benefit_2',
            tag: '맞춤 비교표',
            title: ensureCompleteKoreanCopy(topicNoun + ' 내 상황 맞춤 비교표', 26, '내 상황 맞춤 비교표'),
            reason: '나에게 맞는지 가볍게 확인하려는 고객의 신청을 유도합니다.',
            conversionPoint: '나에게 맞는지 가볍게 확인하려는 고객의 신청을 유도합니다.'
          },
          {
            id: 'dyn_benefit_3',
            tag: '미리보기',
            title: ensureCompleteKoreanCopy(topicNoun + ' 실제 후기·미리보기', 26, '실제 후기·미리보기'),
            reason: '진행 분위기와 후기를 먼저 확인시켜 신뢰를 빠르게 얻습니다.',
            conversionPoint: '진행 분위기와 후기를 먼저 확인시켜 신뢰를 빠르게 얻습니다.'
          }
        ];

    var step3Question = {
      question: ensureCompleteKoreanCopy(topicNoun + '에서 지금 가장 먼저 확인하고 싶은 부분은 무엇인가요?', 46, '지금 가장 먼저 확인하고 싶은 부분은 무엇인가요?'),
      options: [
        ensureCompleteKoreanCopy(topicNoun + ' 핵심 구성과 진행 방식', 28, '핵심 구성과 진행 방식'),
        '내 상황에 잘 맞는지 먼저 확인하기',
        '실제 참여 후기와 변화 사례 살펴보기',
        priceRaw ? ensureCompleteKoreanCopy(priceRaw + ' 기준 비용·혜택 안내', 28, '비용·일정 및 맞춤 혜택 안내') : '비용·일정 및 맞춤 혜택 안내'
      ],
      sheet_field: 'my.고민유형',
      sheet_var: '#{@my.고민유형}',
      fallback_text: trimFallbackText20(topicNoun + ' 맞춤 안내')
    };

    var step4Strengths = [
      {
        title: ensureCompleteKoreanCopy(topicNoun + '만의 투명한 진행 기준', 26, '투명한 진행 기준과 체계적 구성'),
        sub: '막연한 홍보 대신 실제 진행 흐름과 기준을 투명하게 보여줄 때 고객의 마음이 열립니다.'
      },
      {
        title: ensureCompleteKoreanCopy(targetNoun + ' 눈높이 설명과 실제 후기', 26, '눈높이 맞춤 설명과 실제 만족 후기'),
        sub: '비슷한 고민을 가진 분들의 솔직한 경험과 변화 사례가 가장 강력한 설득 증거가 됩니다.'
      },
      {
        title: ensureCompleteKoreanCopy(topicNoun + ' 신청 전·후 밀착 케어', 26, '신청 전·후 끝까지 챙기는 밀착 케어'),
        sub: '시작 전 궁금증부터 완료 후 관리까지 책임감 있게 챙겨준다는 신뢰를 각인시킵니다.'
      }
    ];

    var step4Hesitations = [
      '비용 대비 기대한 만큼 만족할지 걱정',
      '시간을 내서 꾸준히 참여·활용할 수 있을지 고민',
      '초보자도 어렵지 않게 잘 따라갈 수 있을지 우려',
      '다른 대안과 비교했을 때 어떤 차이가 있는지 고민'
    ];

    return sanitizeObject({
      source: 'dynamic_fallback',
      topicNoun: topicNoun,
      step2_free_benefits: step2Benefits,
      step3_form_question: step3Question,
      step4_core_strengths: step4Strengths,
      step4_hesitations: step4Hesitations
    });
  };

  CONSULT.generateContextualInterviewFuelOptions = function (ctx, opts) {
    ctx = ctx || {};
    opts = opts || {};
    var fallbackFuel = CONSULT.buildDynamicContextualInterviewFuelFallback(ctx);
    var hasAi = CONSULT.hasAiAvailable(opts);
    var blocked = isLiveAiBlockedForTest(opts);
    if (!hasAi || blocked) {
      return Promise.resolve(fallbackFuel);
    }

    var offerName = sanitizeText(toCleanDisplayText(ctx.coreOfferName || (ctx.core_offer && ctx.core_offer.name) || '', '')).trim();
    var topicNoun = extractConciseTopicNoun(offerName || ctx.industryTopic || ctx.subIndustry || '', '맞춤 서비스');
    var topic = sanitizeText(toCleanDisplayText(ctx.industryTopic || ctx.subIndustry || '', '')).trim();
    var target = sanitizeText(toCleanDisplayText(ctx.targetCustomer || '', '')).trim();
    var actionLabel = sanitizeText(toCleanDisplayText(ctx.desired_customer_action_label || ctx.desired_customer_action || '', '')).trim();
    var priceBand = sanitizeText(toCleanDisplayText(ctx.priceBand || (ctx.core_offer && ctx.core_offer.price_band) || '', '')).trim();
    var summaryText = sanitizeText(toCleanDisplayText(ctx.confirmedScanSummary || '', '')).trim();

    var sys = [
      '당신은 카카오톡 자동 설득 캠페인 인터뷰를 설계하는 시니어 카피라이터 겸 전략 기획자입니다.',
      '파트너가 확정한 최종 상품·서비스, 타깃 고객, 목표 행동, 가격대, 링크 요약을 읽고 단계 2(신청페이지 무료 혜택 아이디어 힌트 3개), 단계 3(신청폼 고객 분류 질문 1개), 단계 4(카톡 시리즈 강점 힌트 3개·고객 망설임 4개)를 JSON으로 한 번에 생성하세요.',
      '절대 규칙:',
      '1. 파트너가 입력한 긴 문장을 그대로 복사해 뒤에 단어를 덧붙이지 말 것(예: "wiki를 만드는 방법을 알려주는 강의 현장에서..." 같은 어색한 결합 금지). 반드시 핵심 주제를 소화하여 카피라이터가 쓴 것처럼 자연스럽고 완결된 짧은 한국어 제목(공백 포함 14~24자 이내)으로만 작성할 것.',
      '2. 반드시 파트너의 실제 업종·상품·타깃 맥락만 반영하고, 타 업종 범용 B2B 마케팅·체형·컨설팅·오프라인 체험권 클리셰 문구를 절대 쓰지 마세요.',
      '3. 금지어(' + TOSS_BANNED_LIT + ', \uB300\uD45C\uB2D8, \uC0AC\uC7A5\uB2D8)를 절대 사용하지 마세요.',
      '4. 말줄임표("...")나 단어 중간 잘림 없이 완결된 한국어 문장으로 작성하세요.',
      '5. 오직 아래 JSON 스키마만 출력하세요:',
      '{"step2_free_benefits":[{"tag":"짧은 유형","title":"공백 포함 14~24자 완결 무료 혜택 제목","reason":"짧은 이유 1줄"}],"step3_form_question":{"question":"신청폼 고객 분류용 객관식 질문 1개","options":["보기1","보기2","보기3","보기4"],"fallback_text":"10자이내 기본값"},"step4_core_strengths":[{"title":"공백 포함 14~24자 완결 강점 제목","sub":"짧은 이유 1줄"}],"step4_hesitations":["짧은 망설임1","짧은 망설임2","짧은 망설임3","짧은 망설임4"]}'
    ].join('\n');

    var usr = [
      '핵심 주제 명사구: ' + topicNoun,
      '최종 상품·서비스 원문: ' + (offerName || topic || '맞춤 서비스'),
      '파악한 업종·주제: ' + (topic || topicNoun || ''),
      '주요 타깃 고객: ' + (target || '관심 고객'),
      '원하는 최종 행동: ' + (actionLabel || '상담·신청'),
      '예상 가격대: ' + (priceBand || '상담 후 견적'),
      summaryText ? ('링크 원문 요약:\n' + summaryText) : ''
    ].filter(Boolean).join('\n');

    return Promise.resolve().then(function () {
      return TOSS.callAI({
        mode: opts.mode,
        proxyUrl: opts.proxyUrl,
        token: opts.token || opts.userToken || '',
        userToken: opts.userToken || opts.token || '',
        kakao_user_id: opts.kakao_user_id || '',
        deviceId: opts.deviceId || '',
        tier: opts.tier || '',
        chatPhase: 'interview_contextual_fuel',
        system: sys,
        user: usr,
        temperature: 0.35,
        maxOutputTokens: 1200,
        thinkingBudget: 0,
        signal: opts.signal || null,
        forceLive: !!opts.forceLive,
        allowLiveInLocal: !!opts.allowLiveInLocal
      });
    }).then(function (raw) {
      var parsed = extractJson(raw);
      if (!parsed || typeof parsed !== 'object') return fallbackFuel;

      var rawBenefits = Array.isArray(parsed.step2_free_benefits) ? parsed.step2_free_benefits : [];
      var benefits = [];
      for (var bi = 0; bi < 3; bi++) {
        var fbB = fallbackFuel.step2_free_benefits[bi];
        var rb = rawBenefits[bi] || {};
        var bTitle = sanitizeV105FuelText(rb.title, fbB.title, 48);
        var bReason = sanitizeV105FuelText(rb.reason || rb.conversionPoint, fbB.reason, 84);
        var bTag = sanitizeV105FuelText(rb.tag, fbB.tag, 18);
        benefits.push({
          id: 'gemini_benefit_' + (bi + 1),
          tag: bTag,
          title: bTitle,
          reason: bReason,
          conversionPoint: bReason
        });
      }

      var rq = (parsed.step3_form_question && typeof parsed.step3_form_question === 'object') ? parsed.step3_form_question : {};
      var rqOpts = Array.isArray(rq.options)
        ? rq.options.map(function (o) { return sanitizeV105FuelText(o, '', 36); }).filter(Boolean).slice(0, 4)
        : [];
      var formQuestion = {
        question: sanitizeV105FuelText(rq.question, fallbackFuel.step3_form_question.question, 64),
        options: rqOpts.length >= 3 ? rqOpts : fallbackFuel.step3_form_question.options.slice(),
        sheet_field: 'my.고민유형',
        sheet_var: '#{@my.고민유형}',
        fallback_text: trimFallbackText20(sanitizeV105FuelText(rq.fallback_text, fallbackFuel.step3_form_question.fallback_text))
      };

      var rawStrs = Array.isArray(parsed.step4_core_strengths) ? parsed.step4_core_strengths : [];
      var strengths = [];
      for (var si = 0; si < 3; si++) {
        var fbS = fallbackFuel.step4_core_strengths[si];
        var rs = rawStrs[si] || {};
        strengths.push({
          title: sanitizeV105FuelText(typeof rs === 'string' ? rs : rs.title, fbS.title, 52),
          sub: sanitizeV105FuelText(typeof rs === 'string' ? fbS.sub : (rs.sub || rs.reason), fbS.sub, 84)
        });
      }

      var rawHes = Array.isArray(parsed.step4_hesitations) ? parsed.step4_hesitations : [];
      var hesitations = rawHes
        .map(function (h) { return sanitizeV105FuelText(h, '', 42); })
        .filter(Boolean)
        .slice(0, 4);
      while (hesitations.length < 4) {
        hesitations.push(fallbackFuel.step4_hesitations[hesitations.length]);
      }

      return sanitizeObject({
        source: 'gemini_live',
        topicNoun: topicNoun,
        step2_free_benefits: benefits,
        step3_form_question: formQuestion,
        step4_core_strengths: strengths,
        step4_hesitations: hesitations
      });
    }).catch(function () {
      return fallbackFuel;
    });
  };

  /* ── [V10.4 하위 호환 & V10.5-1/V10.5-2 정화] 업종·상품 맞춤 무료 혜택 3선 추천기 (하드코딩 클리셰 0건) ── */
  CONSULT.buildFreeBenefitRecommendations = function (ctx) {
    var fuel = CONSULT.buildDynamicContextualInterviewFuelFallback(ctx || {});
    return sanitizeObject(fuel.step2_free_benefits || []);
  };

  CONSULT.buildStrategicBlueprintData = function (campaign, coreCtxInput) {
    var c = (campaign && typeof campaign === 'object') ? campaign : {};
    var core = (coreCtxInput && typeof coreCtxInput === 'object')
      ? coreCtxInput
      : (c.campaign_core_context || (c.meta && c.meta.campaign_core_context) || {});
    var brandName = sanitizeText(toCleanDisplayText(
      (c.meta && c.meta.brand_name) || (c.partner_info && c.partner_info.channel_name) || '',
      '우리 브랜드'
    )).trim();
    var coreOfferRaw = sanitizeText(toCleanDisplayText(
      (core.core_offer && core.core_offer.name) || (c.meta && c.meta.campaign_title) || '',
      '핵심 프로그램'
    )).trim();
    var topicNoun = extractConciseTopicNoun(coreOfferRaw || brandName, '우리 서비스');
    var priceBand = sanitizeText(toCleanDisplayText(
      (core.core_offer && core.core_offer.price_band) || '',
      '맞춤 안내'
    )).trim();
    var noExtraLeadMagnet = (core.no_extra_lead_magnet === true) || (core.lead_magnet_mode === 'direct_apply');
    var leadMagnetMode = noExtraLeadMagnet ? 'direct_apply' : 'free_benefit';
    var leadMagnetRaw = sanitizeText(toCleanDisplayText(
      core.lead_magnet || (noExtraLeadMagnet ? '' : (c.tab1_landing && c.tab1_landing.admin_title)) || '',
      noExtraLeadMagnet ? '' : (topicNoun + ' 핵심 가이드')
    )).trim();
    var leadMagnetClean = noExtraLeadMagnet
      ? (topicNoun + ' 바로 신청·예약')
      : ensureCompleteKoreanCopy(leadMagnetRaw, 32, topicNoun + ' 무료 혜택');

    var ahaRaw = sanitizeText(toCleanDisplayText(core.aha_moment || '', '')).trim();
    var ahaClean = ahaRaw ? ensureCompleteKoreanCopy(ahaRaw, 54, '') : '';
    var qualifyQ = (core.qualifying_question && core.qualifying_question.question)
      ? ensureCompleteKoreanCopy(core.qualifying_question.question, 48, '고객 관심사·고민 유형 자동 분류')
      : '고객 핵심 관심사·고민 유형 자동 분류';
    var objections = Array.isArray(core.objections_top2)
      ? core.objections_top2.map(function (o) { return sanitizeText(o).trim(); }).filter(Boolean)
      : [];
    var primaryHesitationNoun = objections[0] ? extractConciseHesitationNoun(objections[0], '시작 전 막연한 우려') : '';

    var desiredAction = String(core.desired_customer_action || '').trim();
    var trackType = String(core.track_type || '').trim();
    var rawRecurrenceBp = String(core.campaign_recurrence_mode || c.campaign_recurrence_mode || (c.meta && c.meta.campaign_recurrence_mode) || '').trim();
    var recurrenceModeBp = (rawRecurrenceBp === 'evergreen' || rawRecurrenceBp === 'one_time')
      ? rawRecurrenceBp
      : ((desiredAction === 'event_attendance' || trackType === 'webinar_event') ? 'one_time' : 'evergreen');
    var goalType = 'consultation';
    if (recurrenceModeBp === 'one_time') {
      goalType = 'live_event';
    } else if (desiredAction === 'store_visit' || desiredAction === 'revisit_referral' || trackType === 'care_referral') {
      goalType = 'visit_retention';
    } else if (desiredAction === 'direct_purchase' || trackType === 'direct_offer') {
      goalType = 'direct_offer';
    }

    var goalLabelMap = {
      live_event: '라이브·설명회·특강형',
      consultation: '1:1 상담·문의형',
      direct_offer: '강의·상품 판매형',
      visit_retention: '매장 방문·재방문형'
    };
    var headlineMap = {
      live_event: topicNoun + ' 참석률을 끌어올리고 72시간 내 결제로 이어가는 자동 분기 설계도',
      consultation: topicNoun + ' 문의를 고관심 고객으로 선별해 72시간 내 계약하는 자동 분기 설계도',
      direct_offer: topicNoun + ' 관심 고객을 자동 분류해 72시간 골든타임에 결제시키는 설득 설계도',
      visit_retention: topicNoun + ' 예약 방문부터 재방문·소개까지 자동으로 이어가는 단골 분기 설계도'
    };

    var econ = CONSULT.calculateV10MembershipEconomics(c.admin_5tabs || c, core, 100);
    var costPerLead = Math.round(Number(econ.membership_cost_per_lead_krw) || 75);
    var generalCostPerLead = Math.round(Number(econ.general_cost_per_lead_krw) || 149);
    var msgCount = Math.max(5, Number(econ.total_messages) || 5);

    var phase1 = goalType === 'live_event'
      ? {
          badge: 'Phase 1 · 사전 예열 & 노쇼 방어',
          title: '신청부터 시작 10분 전까지 참석률 극대화',
          steps: [
            {
              timing: '신청 직후',
              title: noExtraLeadMagnet
                ? (topicNoun + ' 참가 접수 확정 & 관심사 자동 분류')
                : (leadMagnetClean + ' 즉시 전달 & 관심사 자동 분류'),
              detail: noExtraLeadMagnet
                ? '신청 즉시 참가 확정을 안내하고 고객 고민 유형을 자동 기록합니다.'
                : '약속한 무료 혜택을 0초 만에 전달하고 고객 관심사를 자동 태깅합니다.'
            },
            {
              timing: 'D-3 · D-1 리마인드',
              title: '핵심 미리보기 & 우리만의 강점 예열',
              detail: ahaClean || (topicNoun + '에서만 얻어갈 핵심 인사이트와 차별점을 미리 각인합니다.')
            },
            {
              timing: '시작 직전 (1시간·5분 전)',
              title: '입장 링크 연속 독려로 노쇼 완벽 방어',
              detail: '바쁜 일정에 잊지 않도록 시작 직전 입장 링크를 자동 발송해 실제 참석률을 높입니다.'
            }
          ]
        }
      : {
          badge: 'Phase 1 · 초기 신뢰 각인 & 반응 유도',
          title: '신청 직후 0초 응대부터 핵심 강점 각인까지',
          steps: [
            {
              timing: '신청 직후 (0초)',
              title: noExtraLeadMagnet
                ? (topicNoun + ' 신청 접수 확정 & 고민 유형 자동 태깅')
                : (leadMagnetClean + ' 즉시 전달 & 고민 유형 자동 태깅'),
              detail: noExtraLeadMagnet
                ? '신청이 접수되자마자 진행 안내를 보내고 고객 상황별 맞춤 태그를 자동 분류합니다.'
                : '기대감이 가장 높은 순간 약속한 혜택을 즉시 전달하고 고객 관심사를 자동 분류합니다.'
            },
            {
              timing: '+1일 차',
              title: '우리만의 결정적 강점·사례로 초기 신뢰 각인',
              detail: ahaClean || (topicNoun + '의 투명한 진행 기준과 실제 고객 변화 사례를 선명하게 보여줍니다.')
            },
            {
              timing: '+2일 차',
              title: goalType === 'visit_retention'
                ? '방문 혜택·예약 안내로 실제 발걸음 유도'
                : '핵심 안내·사례 클릭 반응 유도',
              detail: '단순 조회 고객 중 실제 예약·상담 의사가 높은 고관심 고객을 자동으로 가려냅니다.'
            }
          ]
        };

    var branchCore = goalType === 'live_event'
      ? {
          badge: '⚡ 고마워톡 뜰채 자동 분기',
          title: '라이브 실제 참석 여부 자동 체크',
          subtitle: '참석자와 미참석자를 자동으로 분리해 상황에 딱 맞는 2갈래 후속 설득을 실행합니다.',
          trackALabel: '참석자',
          trackBLabel: '미참석자'
        }
      : {
          badge: '⚡ 고마워톡 뜰채 자동 분기',
          title: '핵심 안내 클릭·예약 반응 자동 체크',
          subtitle: '링크 클릭·예약 반응 여부에 따라 고관심 고객과 미열람 관망 고객을 자동 분리합니다.',
          trackALabel: '고관심 반응 고객',
          trackBLabel: '미열람·관망 고객'
        };

    var hesitationStepTitle = primaryHesitationNoun
      ? (primaryHesitationNoun + ' 선제 해소 & 검증 근거 제시')
      : '고객 핵심 망설임 선제 해소 & 검증 사례 제시';

    var trackA = {
      key: 'track_a',
      badge: goalType === 'live_event' ? '🟢 트랙 A · 참석자' : '🟢 트랙 A · 고관심 반응 고객',
      title: '72시간 골든타임 결제 클로징',
      steps: [
        {
          timing: '직후',
          title: '핵심 요약 + 72시간 한정 본 과정 특별 혜택 오픈',
          detail: topicNoun + ' 핵심 요점과 함께 72시간 한정으로 열리는 특별 혜택을 안내합니다.'
        },
        {
          timing: '+24~48시간',
          title: hesitationStepTitle,
          detail: '결정을 망설이게 만드는 대표 우려를 실제 사례와 명확한 기준으로 덜어냅니다.'
        },
        {
          timing: '72시간 마감 전',
          title: '혜택 종료 리마인드로 최종 결제·계약 확정',
          detail: '마감 직전 마지막 알림으로 결단을 이끌어냅니다. (결제 완료자는 자동 발송 제외)'
        }
      ]
    };

    var trackB = {
      key: 'track_b',
      badge: goalType === 'live_event' ? '🟠 트랙 B · 미참석자' : '🟠 트랙 B · 미열람 관망 고객',
      title: '부담 없는 재점화 & 고관심 구제',
      steps: [
        {
          timing: '재점화 1회차',
          title: goalType === 'live_event'
            ? '핵심 요약 하이라이트 & 재참여 기회 안내'
            : '핵심 요약 하이라이트 & 가벼운 재상담 안내',
          detail: '결제 압박 대신 핵심 요약본을 부담 없이 건네 다시 관심을 열어봅니다.'
        },
        {
          timing: '반응 선별 전환',
          title: '요약본 클릭 반응 고객만 자동 선별해 맞춤 제안',
          detail: '요약본을 클릭한 고객만 고관심으로 자동 분류해 맞춤 제안으로 패자부활 전환합니다.'
        }
      ]
    };

    var previewGreeting = goalType === 'live_event'
      ? ('[' + brandName + '] ' + topicNoun + ' 함께해 주셔서 감사합니다.')
      : ('[' + brandName + '] ' + topicNoun + ' 관심 가져주셔서 감사합니다.');
    var previewMid = primaryHesitationNoun
      ? (primaryHesitationNoun + ' 때문에 망설이셨다면, 실제 참여 사례와 단계별 안내를 먼저 확인해 보세요.')
      : (ahaClean ? ('핵심 포인트: ' + ahaClean) : (topicNoun + '의 실제 진행 기준과 고객 변화 사례를 한눈에 정리해 두었습니다.'));
    var previewClose = goalType === 'live_event'
      ? '참석자 전용 72시간 한정 혜택은 마감 전까지 아래 버튼에서 바로 확인하실 수 있습니다.'
      : '지금 확인하시는 분께 드리는 72시간 한정 맞춤 안내 혜택을 아래 버튼에서 살펴보세요.';

    var kakaoPreview = {
      senderName: brandName,
      badge: goalType === 'live_event' ? '72시간 클로징 카톡 미리보기' : '핵심 설득 카톡 미리보기',
      header: topicNoun + ' 핵심 안내',
      body: [previewGreeting, previewMid, previewClose].join('\n\n'),
      buttonLabel: goalType === 'live_event'
        ? '72시간 한정 혜택 확인하기'
        : (goalType === 'consultation' ? '맞춤 상담 일정 확인하기' : '상세 안내 바로 확인하기')
    };

    var expertChecklist = [
      '맞춤 신청페이지 & 디자인 제작',
      '참석·반응 자동 분기 폼 & 메시지 세팅',
      '카카오 알림톡 심사 통과 검수 완료'
    ];

    var timelineHooks = phase1.steps.map(function (st, idx) {
      return {
        stepNum: idx + 1,
        timing: st.timing,
        strategyTag: phase1.badge,
        hookTitle: st.title,
        psychReason: st.detail
      };
    }).concat(trackA.steps.map(function (st, idx) {
      return {
        stepNum: phase1.steps.length + idx + 1,
        timing: st.timing,
        strategyTag: trackA.title,
        hookTitle: st.title,
        psychReason: st.detail
      };
    }));

    return sanitizeObject({
      brandName: brandName,
      campaign_recurrence_mode: recurrenceModeBp,
      topicNoun: topicNoun,
      coreOfferName: coreOfferRaw,
      priceBand: priceBand,
      goalType: goalType,
      goalLabel: goalLabelMap[goalType] || '맞춤 자동 분기형',
      leadMagnetMode: leadMagnetMode,
      noExtraLeadMagnet: noExtraLeadMagnet,
      leadMagnet: leadMagnetClean,
      qualifyingLabel: qualifyQ,
      ahaMoment: ahaClean,
      headline: headlineMap[goalType] || (topicNoun + ' 자동 분기 & 72시간 클로징 설계도'),
      economicsBadgeText: '1인 풀코스 발송비 약 ' + costPerLead + '원 · 채널 미추가 고객 알림톡 자동 구제 포함',
      messageCount: msgCount,
      costPerLeadKrw: costPerLead,
      generalCostPerLeadKrw: generalCostPerLead,
      phase1: phase1,
      branchCore: branchCore,
      phase2: {
        trackA: trackA,
        trackB: trackB
      },
      kakaoPreview: kakaoPreview,
      expertChecklist: expertChecklist,
      timelineHooks: timelineHooks,
      economics: econ
    });
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * [V10.5-3 과제 4] 4슬롯 로고·사진 비주얼 자산 ➔ 조종석(LandingBuilder.html 무변경) 기존 스키마 정밀 매핑
   *   1) brand_logo    -> brand.logo_url, brand.logo, brand_assets.logo_base64, admin_tab1_basic.brand_logo_url,
   *                       campaign_core_context.brand_logo_url, pro_logo_header 로고 참조 필드
   *   2) hero_cover    -> must_use[slot_role='hero_cover'], tab1_basic_settings.thumbnail_500x280,
   *                       admin_tab2_content.blocks[0] / tab2_landing_content.blocks_1000px[0] / tab1_landing.hero.visual
   *   3) field_case    -> must_use[slot_role='field_case'],
   *                       admin_tab2_content.blocks[2] / tab2_landing_content.blocks_1000px[2] / tab1_landing.section3_solution.visual
   *   4) profile_photo -> must_use[slot_role='profile_photo'],
   *                       admin_tab2_content.blocks[3] / tab2_landing_content.blocks_1000px[3] (profile_card) /
   *                       tab1_landing.section4_trust.visual & section4_trust.profile.image_url
   * ─────────────────────────────────────────────────────────────────────────── */
  CONSULT.applyVisualAssetsToMasterPayload = function (masterInput, visualSlotsInput) {
    var master = (masterInput && typeof masterInput === 'object') ? masterInput : {};
    var raw = (visualSlotsInput && typeof visualSlotsInput === 'object') ? visualSlotsInput : {};

    function normalizeSlotItem(entry, slotKey, defaultLabel, defaultRoleTag, defaultRole) {
      if (!entry) return null;
      var url = typeof entry === 'string'
        ? entry.trim()
        : String(entry.dataUrl || entry.data_url || entry.image_url || entry.src || '').trim();
      if (!url) return null;
      var w = Number(entry.width || entry.w || 0) || 0;
      var h = Number(entry.height || entry.h || 0) || 0;
      var ori = String(entry.orientation || (w > 0 && h > 0 ? (w / h < 0.92 ? 'portrait' : (w / h > 1.12 ? 'landscape' : 'square')) : (slotKey === 'profile_photo' ? 'portrait' : 'landscape')));
      return {
        id: String(entry.id || ('v105_' + slotKey)),
        slot_role: slotKey,
        role: defaultRole || slotKey,
        roleTag: String(entry.roleTag || defaultRoleTag),
        label: String(entry.label || defaultLabel),
        usage: 'must_use',
        data_url: url,
        image_url: url,
        dataUrl: url,
        src: url,
        width: w,
        height: h,
        orientation: ori,
        kb: Number(entry.kb || 0) || Math.max(1, Math.round((url.length * 0.75) / 1024)),
        fileName: String(entry.fileName || (slotKey + '.jpg'))
      };
    }

    var logoItem = normalizeSlotItem(raw.brand_logo || raw.logo, 'brand_logo', '브랜드 로고', '브랜드 로고', 'logo');
    var heroItem = normalizeSlotItem(raw.hero_cover || raw.hero, 'hero_cover', '대표 표지 사진', '대표 표지', 'hero');
    var fieldItem = normalizeSlotItem(raw.field_case || raw.field, 'field_case', '현장·사례 사진', '현장/사례', 'field');
    var profileItem = normalizeSlotItem(raw.profile_photo || raw.profile, 'profile_photo', '대표자·담당자 사진', '본인 프로필', 'profile');

    var activeCount = [logoItem, heroItem, fieldItem, profileItem].filter(Boolean).length;
    if (!master.meta || typeof master.meta !== 'object') master.meta = {};
    if (!master.brand || typeof master.brand !== 'object') master.brand = {};
    if (!master.brand_assets || typeof master.brand_assets !== 'object') master.brand_assets = {};
    if (!master.campaign_core_context || typeof master.campaign_core_context !== 'object') {
      master.campaign_core_context = master.meta.campaign_core_context || {};
    }
    master.meta.campaign_core_context = master.campaign_core_context;
    master.meta.visual_asset_count = activeCount;
    master.meta.visual_assets_meta = {
      has_brand_logo: !!logoItem,
      has_hero_cover: !!heroItem,
      has_field_case: !!fieldItem,
      has_profile_photo: !!profileItem,
      count: activeCount
    };
    master.campaign_core_context.visual_assets_meta = Object.assign({}, master.meta.visual_assets_meta);

    // 1) brand_logo 매핑
    if (logoItem) {
      var logoUrl = logoItem.image_url;
      master.brand.logo_url = logoUrl;
      master.brand.logo = logoUrl;
      master.brand._original_partner_logo = logoUrl;
      master.brand_assets.logo_base64 = logoUrl;
      master.brand_assets._original_partner_logo = logoUrl;
      master.campaign_core_context.brand_logo_url = logoUrl;
      if (master.admin_5tabs && master.admin_5tabs.admin_tab1_basic) {
        master.admin_5tabs.admin_tab1_basic.brand_logo_url = logoUrl;
      }
      // 알림톡 pro_logo_header 로고 참조 필드 동기화
      var stampProLogoRef = function (slotsArr) {
        if (!Array.isArray(slotsArr)) return;
        slotsArr.forEach(function (sl) {
          if (!sl || !Array.isArray(sl.branches)) return;
          sl.branches.forEach(function (br) {
            if (!br || typeof br !== 'object') return;
            var tplType = String(br.template_type || '').toUpperCase();
            var tplMode = String(br.alimtalk_template_mode || '');
            if (tplMode === 'pro_logo_header' || tplType === 'ALIMTALK' || tplType.indexOf('알림톡') !== -1) {
              if (!br.paste_spec || typeof br.paste_spec !== 'object') br.paste_spec = {};
              br.paste_spec.brand_logo_url = logoUrl;
              br.pro_logo_url = logoUrl;
            }
          });
        });
      };
      if (master.admin_5tabs && master.admin_5tabs.admin_tab4_interval) {
        stampProLogoRef(master.admin_5tabs.admin_tab4_interval.slots);
      }
      if (master.admin_5tabs && master.admin_5tabs.admin_tab5_date) {
        stampProLogoRef(master.admin_5tabs.admin_tab5_date.slots);
      }
      if (master.tab3_first_alimtalk && typeof master.tab3_first_alimtalk === 'object') {
        master.tab3_first_alimtalk.pro_logo_url = logoUrl;
      }
    }

    // 2) must_use 배열 및 tabs_5_drafts.tab1_landing.must_use_images 구성
    //    LandingBuilder.html applyMustUseImageToState 배치 순서와 100% 일치: hero_cover -> slot 1, field_case -> slot 3, profile_photo -> slot 4 (profile_card)
    var photoMustList = [heroItem, fieldItem, profileItem].filter(Boolean);
    master.must_use = photoMustList.map(function (it) {
      return {
        id: it.id,
        slot_role: it.slot_role,
        role: it.role,
        roleTag: it.roleTag,
        label: it.label,
        data_url: it.data_url,
        image_url: it.image_url,
        dataUrl: it.dataUrl,
        src: it.src,
        width: it.width,
        height: it.height,
        orientation: it.orientation,
        kb: it.kb,
        fileName: it.fileName,
        usage: 'must_use'
      };
    });

    if (photoMustList.length > 0) {
      if (!master.tabs_5_drafts || typeof master.tabs_5_drafts !== 'object') master.tabs_5_drafts = {};
      if (!master.tabs_5_drafts.tab1_landing || typeof master.tabs_5_drafts.tab1_landing !== 'object') {
        master.tabs_5_drafts.tab1_landing = {};
      }
      master.tabs_5_drafts.tab1_landing.must_use_images = master.must_use.map(function (x) { return Object.assign({}, x); });
      if (profileItem) master.tabs_5_drafts.tab1_landing.profile_photo_mode = 'upload';

      if (master.meta.hitl_draft_pack && typeof master.meta.hitl_draft_pack === 'object') {
        if (!master.meta.hitl_draft_pack.tabs_5_drafts) master.meta.hitl_draft_pack.tabs_5_drafts = {};
        if (!master.meta.hitl_draft_pack.tabs_5_drafts.tab1_landing) master.meta.hitl_draft_pack.tabs_5_drafts.tab1_landing = {};
        master.meta.hitl_draft_pack.tabs_5_drafts.tab1_landing.must_use_images = master.must_use.map(function (x) { return Object.assign({}, x); });
      }

      master.brand_assets.photo_mode = 'uploaded';
      master.brand_assets.partner_photos = photoMustList.map(function (x) { return x.image_url; });
      master.brand_assets.partner_photo_tags = photoMustList.map(function (x) { return x.roleTag; });
      master.brand_assets.partner_photo_meta = photoMustList.map(function (x, idx) {
        return { slot: idx + 1, id: x.id, slot_role: x.slot_role, role: x.role, roleTag: x.roleTag, label: x.label, fileName: x.fileName, kb: x.kb };
      });
    }

    // 3) admin_tab2_content + 레거시 tab1_basic_settings / tab2_landing_content / tab1_landing 정밀 매핑
    if (!master.tab1_basic_settings || typeof master.tab1_basic_settings !== 'object') master.tab1_basic_settings = {};
    if (!master.tab1_basic_settings.thumbnail_500x280 || typeof master.tab1_basic_settings.thumbnail_500x280 !== 'object') {
      master.tab1_basic_settings.thumbnail_500x280 = {};
    }
    if (!master.tab1_landing || typeof master.tab1_landing !== 'object') master.tab1_landing = {};
    if (!master.tab2_landing_content || typeof master.tab2_landing_content !== 'object') master.tab2_landing_content = {};
    var legBlocks = Array.isArray(master.tab2_landing_content.blocks_1000px) ? master.tab2_landing_content.blocks_1000px : [];
    var a5Blocks = (master.admin_5tabs && master.admin_5tabs.admin_tab2_content && Array.isArray(master.admin_5tabs.admin_tab2_content.blocks))
      ? master.admin_5tabs.admin_tab2_content.blocks
      : [];

    function bindBlockVisual(blockObj, item, extra) {
      if (!blockObj || !item) return;
      blockObj.show_visual = true;
      blockObj.visual_image = item.image_url;
      blockObj.image_url = item.image_url;
      blockObj.visual_source = 'must_use';
      blockObj.must_use_protected = true;
      blockObj.visual = Object.assign({}, blockObj.visual || {}, {
        show: true,
        source: 'must_use',
        slot_role: item.slot_role,
        image_url: item.image_url,
        image: item.image_url
      });
      if (extra && typeof extra === 'object') {
        Object.keys(extra).forEach(function (ek) { blockObj[ek] = extra[ek]; });
      }
    }

    // hero_cover -> 1단 히어로 & 썸네일
    if (heroItem) {
      master.tab1_basic_settings.thumbnail_500x280.show_visual = true;
      master.tab1_basic_settings.thumbnail_500x280.visual_image = heroItem.image_url;
      master.tab1_basic_settings.thumbnail_500x280.visual_source = 'must_use';
      master.tab1_basic_settings.thumbnail_500x280.must_use_protected = true;
      if (master.admin_5tabs && master.admin_5tabs.admin_tab1_basic) {
        if (!master.admin_5tabs.admin_tab1_basic.thumbnail) master.admin_5tabs.admin_tab1_basic.thumbnail = {};
        master.admin_5tabs.admin_tab1_basic.thumbnail.image_url = heroItem.image_url;
        master.admin_5tabs.admin_tab1_basic.thumbnail.source = 'must_use';
      }
      bindBlockVisual(legBlocks[0], heroItem);
      bindBlockVisual(a5Blocks[0], heroItem);
      if (!master.tab1_landing.hero || typeof master.tab1_landing.hero !== 'object') master.tab1_landing.hero = {};
      master.tab1_landing.hero.visual = {
        show: true,
        source: 'must_use',
        slot_role: 'hero_cover',
        image_url: heroItem.image_url,
        image: heroItem.image_url
      };
    }

    // field_case -> 3단 현장/사례
    if (fieldItem) {
      bindBlockVisual(legBlocks[2], fieldItem);
      bindBlockVisual(a5Blocks[2], fieldItem);
      if (!master.tab1_landing.section3_solution || typeof master.tab1_landing.section3_solution !== 'object') {
        master.tab1_landing.section3_solution = {};
      }
      master.tab1_landing.section3_solution.visual = {
        show: true,
        source: 'must_use',
        slot_role: 'field_case',
        image_url: fieldItem.image_url,
        image: fieldItem.image_url
      };
    }

    // profile_photo -> 4단 신뢰 프로필 (profile_card)
    if (profileItem) {
      master.brand_assets.profile_photo_mode = 'upload';
      bindBlockVisual(legBlocks[3], profileItem, { role: 'profile', layout: 'profile_card', no_people: false });
      bindBlockVisual(a5Blocks[3], profileItem, { role: 'profile', layout: 'profile_card', no_people: false });
      if (!master.tab1_landing.section4_trust || typeof master.tab1_landing.section4_trust !== 'object') {
        master.tab1_landing.section4_trust = {};
      }
      master.tab1_landing.section4_trust.visual = {
        show: true,
        source: 'must_use',
        slot_role: 'profile_photo',
        role: 'profile',
        image: profileItem.image_url,
        image_url: profileItem.image_url,
        no_people: false,
        prompt_ko: ''
      };
      if (!master.tab1_landing.section4_trust.profile || typeof master.tab1_landing.section4_trust.profile !== 'object') {
        master.tab1_landing.section4_trust.profile = {};
      }
      master.tab1_landing.section4_trust.profile.image_url = profileItem.image_url;
      if (a5Blocks[3] && a5Blocks[3].profile && typeof a5Blocks[3].profile === 'object') {
        a5Blocks[3].profile.image_url = profileItem.image_url;
      }
    }

    return master;
  };

  // V10.2 Exports
  RagInterviewEngine.inferOptimalScenarioStrategyFromFuel = CONSULT.inferOptimalScenarioStrategyFromFuel;
  RagInterviewEngine.buildAhaMomentSuggestions = CONSULT.buildAhaMomentSuggestions;

  // V10.3 Exports
  RagInterviewEngine.GMT_V10_PRICING_SPEC = GMT_V10_PRICING_SPEC;
  RagInterviewEngine.resolveV10PlanTier = CONSULT.resolveV10PlanTier;
  RagInterviewEngine.formatV10PlanBadge = CONSULT.formatV10PlanBadge;
  RagInterviewEngine.validateV10SkuEligibility = CONSULT.validateV10SkuEligibility;
  RagInterviewEngine.calculateV10MembershipEconomics = CONSULT.calculateV10MembershipEconomics;
  RagInterviewEngine.buildSlotAiRationale = CONSULT.buildSlotAiRationale;
  global.GMT_V10_PRICING_SPEC = GMT_V10_PRICING_SPEC;

  // V10.4 Exports
  RagInterviewEngine.buildFreeBenefitRecommendations = CONSULT.buildFreeBenefitRecommendations;
  RagInterviewEngine.buildStrategicBlueprintData = CONSULT.buildStrategicBlueprintData;

  /* ── [Stage 5] 메시지 시리즈 최대 15개 상한 강제 및 초과 요청 감지기 ── */
  var V106_MAX_SERIES_SLOTS = 15;
  var V106_SERIES_CAP_NOTICE = '기본 자동화 설계는 전환 효율이 가장 높은 최대 15개 시리즈까지 제작되며, 그 이상의 대규모 시리즈는 별도 문의를 통해 견적 후 전문가가 맞춤 제작해 드립니다.';

  CONSULT.enforceMaxSeriesSlots15 = function (admin5OrMaster) {
    var obj = (admin5OrMaster && typeof admin5OrMaster === 'object') ? admin5OrMaster : null;
    if (!obj) return { capped: false, total: 0, removed: 0, max: V106_MAX_SERIES_SLOTS };
    var a5 = (obj.admin_tab4_interval || obj.admin_tab5_date) ? obj : (obj.admin_5tabs || null);
    if (!a5 || typeof a5 !== 'object') return { capped: false, total: 0, removed: 0, max: V106_MAX_SERIES_SLOTS };
    var t4 = (a5.admin_tab4_interval && Array.isArray(a5.admin_tab4_interval.slots)) ? a5.admin_tab4_interval.slots : [];
    var t5 = (a5.admin_tab5_date && Array.isArray(a5.admin_tab5_date.slots)) ? a5.admin_tab5_date.slots : [];
    var beforeTotal = t4.length + t5.length;
    if (beforeTotal <= V106_MAX_SERIES_SLOTS) {
      return { capped: false, total: beforeTotal, removed: 0, max: V106_MAX_SERIES_SLOTS };
    }
    var keptT4 = t4.slice(0, V106_MAX_SERIES_SLOTS);
    var remainForT5 = Math.max(0, V106_MAX_SERIES_SLOTS - keptT4.length);
    var keptT5 = t5.slice(0, remainForT5);
    if (a5.admin_tab4_interval && Array.isArray(a5.admin_tab4_interval.slots)) {
      a5.admin_tab4_interval.slots = keptT4.map(function (sl, i) {
        if (sl && typeof sl === 'object') sl.slot_index = i + 1;
        return sl;
      });
    }
    if (a5.admin_tab5_date && Array.isArray(a5.admin_tab5_date.slots)) {
      a5.admin_tab5_date.slots = keptT5.map(function (sl, i) {
        if (sl && typeof sl === 'object') sl.slot_index = i + 1;
        return sl;
      });
    }
    var afterTotal = keptT4.length + keptT5.length;
    return {
      capped: true,
      total: afterTotal,
      removed: beforeTotal - afterTotal,
      max: V106_MAX_SERIES_SLOTS,
      notice: V106_SERIES_CAP_NOTICE
    };
  };

  CONSULT.detectOverSeriesCapRequest = function (rawText) {
    var s = String(rawText || '').trim();
    if (!s) return { exceeded: false, requestedCount: 0, max: V106_MAX_SERIES_SLOTS, notice: '' };
    var patterns = [
      /(\d{2,4})\s*(?:개|통|회|회차|편)\s*(?:짜리\s*)?(?:시리즈|메시지|카톡|알림톡|친구톡|자동\s*발송|발송|만들|짜|구성|설계|보내)/g,
      /(?:시리즈|메시지|카톡|알림톡|친구톡|회차|자동\s*발송)[^\d원명년]{0,12}(\d{2,4})\s*(?:개|통|회|회차|편|일)/g,
      /(\d{2,4})\s*일\s*(?:동안\s*)?(?:매일|연속|시리즈|메시지|카톡|발송)/g
    ];
    var maxFound = 0;
    patterns.forEach(function (re) {
      var m;
      while ((m = re.exec(s)) !== null) {
        var n = parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxFound) maxFound = n;
      }
    });
    if (maxFound > V106_MAX_SERIES_SLOTS) {
      return {
        exceeded: true,
        requestedCount: maxFound,
        max: V106_MAX_SERIES_SLOTS,
        notice: V106_SERIES_CAP_NOTICE
      };
    }
    return { exceeded: false, requestedCount: maxFound, max: V106_MAX_SERIES_SLOTS, notice: '' };
  };

  // V10.5-1 / V10.5-2 / V10.5-3 / Stage 5 Exports
  RagInterviewEngine.MAX_SERIES_SLOTS = V106_MAX_SERIES_SLOTS;
  RagInterviewEngine.SERIES_CAP_NOTICE = V106_SERIES_CAP_NOTICE;
  RagInterviewEngine.enforceMaxSeriesSlots15 = CONSULT.enforceMaxSeriesSlots15;
  RagInterviewEngine.detectOverSeriesCapRequest = CONSULT.detectOverSeriesCapRequest;
  RagInterviewEngine.detectCommercialOfferPresence = CONSULT.detectCommercialOfferPresence;
  RagInterviewEngine.buildDynamicContextualInterviewFuelFallback = CONSULT.buildDynamicContextualInterviewFuelFallback;
  RagInterviewEngine.generateContextualInterviewFuelOptions = CONSULT.generateContextualInterviewFuelOptions;
  RagInterviewEngine.extractConciseTopicNoun = CONSULT.extractConciseTopicNoun;
  RagInterviewEngine.extractConciseHesitationNoun = CONSULT.extractConciseHesitationNoun;
  RagInterviewEngine.ensureCompleteKoreanCopy = CONSULT.ensureCompleteKoreanCopy;
  RagInterviewEngine.applyVisualAssetsToMasterPayload = CONSULT.applyVisualAssetsToMasterPayload;

  RagInterviewEngine.PartnerEdit = PARTNER_EDIT;
  global.GomawarPartnerEdit = PARTNER_EDIT;

  RagInterviewEngine.Toss = TOSS;
  RagInterviewEngine.Consult = CONSULT;

  global.RagInterviewEngine = RagInterviewEngine;
})(typeof window !== 'undefined' ? window : this);
