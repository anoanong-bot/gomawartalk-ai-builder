/**
 * Backend_Proxy.gs
 * [클라우드 보안 배관] 고마워톡 AI 캠페인 빌더 Google Apps Script 웹앱 백엔드 (V5.4 관제탑 심플 다이어트 + PRO 채널 마스터·관리자 합산 쿼터)
 *
 * 주요 기능:
 *   1) 통합 관제탑 시트 자동 초기화 & 무손실 V5 마이그레이션
 *      - setupV23ControlTowerSheet()        : 상단 모바일 리모컨(1~3행) + V5 심플 11열(+숨김 _SYS_META) + 전화번호 5열 틀고정 + 드롭다운 자동 세팅
 *      - migrateControlTowerToSimpleV5()    : 기존 관제탑 데이터를 유실 없이 11열(+숨김 _SYS_META) 구조로 자동 이관 + 채널별 마스터->관리자 정렬
 *      - sortAndGroupControlTowerRows(sheet): 동일 채널 연속 배치 & 마스터(위) -> 관리자(아래) 자동 정렬 + PRO 합산 사용횟수 동기화
 *
 *   2) doPost(e)
 *      - action === "verifyUserAndQuota" : 카카오싱크(인가코드/토큰) 검증 + 카톡 닉네임 저장 + PRO 채널 합산 10회 쿼터 검증 + 마스터->관리자 정렬
 *      - action === "verifyPartner"      : (V2.2 하위 호환) [승인파트너명단] 시트 선인증
 *      - action === "chat"               : 파트너 챗봇 AI 대화 프록시 (API 키 100% 서버 은닉, gemini-3.8-flash 기본 + 실시간 동적 모델 탐색 폴백)
 *      - action === "generate_image"     : 비주얼 슬롯 AI 이미지 생성 프록시 (imagen-4 / imagen-3 폴백)
 *      - action === "pinpoint_edit"      : 조종석(LandingBuilder.html) 탭별 핀셋 AI 수정 프록시
 *      - action === "submit_campaign"    : PRO 채널 합산 10회 검증 -> 드라이브 [파트너접수함] JSON 저장 -> 관제탑 시트 기록 & 정렬 -> 제안서 URL -> 구글 챗 알림
 *      - action === "confirm_proposal"   : Proposal.html 하단 무인 확정 폼 접수 (세팅상태="결제·세팅요청", 1회 수정메모 저장 + 정렬 + Google Chat 알림)
 *      - action === "report_issue"       : 우측 하단 플로팅 위젯 1초 제보 접수 ([파트너제보함] 9컬럼 자동 기록 + 유형 1·2 구글 챗 즉시 알림)
 *      - action === "lookup_partner"     : (V2.2 하위 호환) 파트너 시트 간편 조회
 *
 *   3) doGet(e)
 *      - action === "ping"               : 서버 상태 헬스체크
 *      - action === "list"               : [파트너접수함] 최신 .json 목록 조회 (paidOnly=1 전달 시 유료 고객 전용 필터링)
 *      - action === "list_paid"          : 조종석(LandingBuilder.html) 전용 — 유료(Starter/PRO) 행 필터링 + _SYS_META 파일ID/수정메모 반환
 *      - action === "load"               : fileId 기준 캠페인 JSON 원문 로드 (조종석용)
 *      - action === "load_proposal"      : Proposal.html 전용 — 드라이브 JSON 로드 후 민감 개인정보 제거 후 반환
 *
 * 주의: Apps Script 구문 안전성을 위해 백틱 문자를 절대 사용하지 않으며, 표준 큰따옴표(")와 + 문자열 결합만 사용합니다.
 */

var FOLDER_NAME_DEFAULT = "파트너접수함";
var SHEET_NAME_CONTROL = "파트너캠페인관제탑";
var SHEET_NAME_CONTROL_ALT = "고마워톡_통합관제탑";
var SHEET_NAME_HISTORY = "캠페인접수이력";
var SHEET_NAME_REPORTS = "파트너제보함";
var SHEET_NAME_BILLING = "AI토큰과금장부";
var SHEET_NAME_APPROVED_PARTNERS = "승인파트너명단";
var SHEET_NAME_PARTNERS = "파트너목록";
var DEFAULT_GEMINI_MODEL = "models/gemini-3.8-flash";

var TIER_LEAD = "가망고객";
var TIER_STARTER = "Starter";
var TIER_PRO = "Pro";
var PLAN_DISPLAY_PRO = "PRO";

var ROLE_MASTER = "마스터";
var ROLE_ADMIN = "관리자";
var ROLE_DISPLAY_MASTER = "👑 마스터";
var ROLE_DISPLAY_ADMIN = "↳ 관리자";

var CONFIRM_UNCHECKED = "미확인";
var CONFIRM_REQUESTED = "결제·세팅요청";
var CONFIRM_DONE = "세팅완료";

var QUOTA_LIMIT_LEAD_TOTAL = 2;
var QUOTA_LIMIT_STARTER_MONTHLY = 2;
var QUOTA_LIMIT_PRO_MONTHLY = 10;

var CIRCUIT_BREAKER_THRESHOLD = 3;

// V4.5 2-Track 토큰·과금 장부 & 일 3,000원 서킷 브레이커 상수
var BILLING_LEDGER_PROP_KEY = "GMT_V45_BILLING_LEDGER";
var BILLING_DAILY_FREE_USER_PROP_KEY = "GMT_V45_DAILY_FREE_USER_CALLS";
var TRACK_FREE_FUNNEL = "FREE_FUNNEL";
var TRACK_PAID_PRODUCTION = "PAID_PRODUCTION";
var DEFAULT_USD_TO_KRW = 1450;
var DEFAULT_DAILY_FREE_LIMIT_KRW = 3000;
var DAILY_FREE_CHAT_LIMIT = 6;
var MAX_THINKING_BUDGET = 512;

var BILLING_HEADERS_V45 = [
  "기록일시",
  "회계트랙",
  "유형",
  "모델",
  "등급",
  "사용자ID",
  "입력토큰",
  "출력토큰",
  "추론토큰",
  "총토큰",
  "이미지장수",
  "예상USD",
  "예상KRW"
];

// V5.4 관제탑 심플 11열(+12열 숨김 _SYS_META) 표준 헤더
var CONTROL_HEADERS_V5 = [
  "채널명",
  "역할",
  "성함",
  "카톡 닉네임",
  "전화번호",
  "플랜",
  "사용횟수",
  "세팅상태",
  "접수일시",
  "상세보기",
  "비고",
  "_SYS_META"
];
var CONTROL_VISIBLE_COL_COUNT_V5 = 11;
var CONTROL_TOTAL_COL_COUNT_V5 = 12;
var CONTROL_SYS_META_HEADER = "_SYS_META";
var CONTROL_DETAIL_HEADER = "상세보기";

// 레거시 V2.3 헤더 목록 (마이그레이션 및 구 시트 하위 호환 참조용)
var CONTROL_HEADERS_V23 = [
  "접수일시",
  "kakao_user_id",
  "실명",
  "전화번호",
  "업종",
  "등급",
  "누적사용횟수",
  "당월사용횟수",
  "최근사용월(YYYY-MM)",
  "제안서고유URL",
  "세팅확정상태",
  "고객1회수정메모",
  "드라이브JSON링크",
  "파일ID",
  "진행상태·회로차단로그",
  "연동플랫폼",
  "잔여크레딧",
  "외부매핑상태"
];

var REPORT_HEADERS_V25 = [
  "접수일시",
  "제보유형",
  "화면·단계",
  "파트너정보",
  "업종·컨텍스트요약",
  "한줄메모",
  "카톡인앱여부",
  "블랙박스JSON",
  "처리상태"
];

var HISTORY_HEADERS_V25 = [
  "접수일시",
  "kakao_user_id",
  "실명",
  "전화번호",
  "등급",
  "회차",
  "업종",
  "제안서고유URL",
  "드라이브JSON링크",
  "파일ID",
  "세팅확정상태",
  "고객수정메모"
];

var HCOL_CREATED_AT = 0;
var HCOL_KAKAO_ID = 1;
var HCOL_REAL_NAME = 2;
var HCOL_PHONE = 3;
var HCOL_TIER = 4;
var HCOL_ROUND = 5;
var HCOL_INDUSTRY = 6;
var HCOL_PROPOSAL_URL = 7;
var HCOL_DRIVE_LINK = 8;
var HCOL_FILE_ID = 9;
var HCOL_CONFIRM_STATUS = 10;
var HCOL_REVISION_MEMO = 11;

var CONTROL_ROW_HEIGHT_PX = 36;
var CONTROL_MAGNIFIER_HEADER = "상세보기";
var CONTROL_MAGNIFIER_COL_WIDTH = 74;

/* =========================================================================
 * 공통 유틸리티
 * ========================================================================= */
function getProp_(key, fallback) {
  var val = PropertiesService.getScriptProperties().getProperty(key);
  return (val !== null && val !== undefined && String(val).trim() !== "") ? String(val).trim() : (fallback || "");
}

function setProp_(key, val) {
  PropertiesService.getScriptProperties().setProperty(key, String(val));
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function isValidDateObject_(val) {
  return Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime());
}

function formatDateKst_(dateObj, pattern) {
  var d = isValidDateObject_(dateObj) ? dateObj : new Date();
  var fmt = pattern || "yyyy-MM-dd HH:mm";
  if (typeof Utilities !== "undefined" && Utilities && typeof Utilities.formatDate === "function") {
    try {
      return Utilities.formatDate(d, "Asia/Seoul", fmt);
    } catch (e) {}
  }
  // Node 테스트 등 Utilities 미존재 환경용 Asia/Seoul(UTC+9) 폴백
  var kst = new Date(d.getTime() + (9 * 60 * 60 * 1000));
  var y = String(kst.getUTCFullYear());
  var mo = String(kst.getUTCMonth() + 1);
  if (mo.length < 2) mo = "0" + mo;
  var da = String(kst.getUTCDate());
  if (da.length < 2) da = "0" + da;
  var hh = String(kst.getUTCHours());
  if (hh.length < 2) hh = "0" + hh;
  var mi = String(kst.getUTCMinutes());
  if (mi.length < 2) mi = "0" + mi;
  var ss = String(kst.getUTCSeconds());
  if (ss.length < 2) ss = "0" + ss;
  if (fmt === "yyyy-MM") return y + "-" + mo;
  if (fmt === "yyyy-MM-dd") return y + "-" + mo + "-" + da;
  if (fmt === "yyyyMMdd") return y + mo + da;
  if (fmt === "yyyyMMdd_HHmm") return y + mo + da + "_" + hh + mi;
  if (fmt === "yyyyMMdd_HHmmss") return y + mo + da + "_" + hh + mi + ss;
  if (fmt === "yyyy-MM-dd HH:mm:ss") return y + "-" + mo + "-" + da + " " + hh + ":" + mi + ":" + ss;
  return y + "-" + mo + "-" + da + " " + hh + ":" + mi;
}

function cellToCleanString_(val) {
  if (val === null || val === undefined || typeof val === "boolean") return "";
  if (isValidDateObject_(val)) return formatDateKst_(val, "yyyy-MM-dd HH:mm");
  return String(val).trim();
}

function cellToInt_(val, fallback) {
  var fb = (typeof fallback === "number" && isFinite(fallback)) ? fallback : 0;
  if (val === null || val === undefined || val === "" || typeof val === "boolean") return fb;
  if (typeof val === "number") return isFinite(val) ? Math.max(0, Math.floor(val)) : fb;
  var parsed = parseInt(String(val).trim(), 10);
  return isNaN(parsed) ? fb : Math.max(0, parsed);
}

function getCurrentYearMonth_() {
  return formatDateKst_(new Date(), "yyyy-MM");
}

function getCurrentDateKey_() {
  return formatDateKst_(new Date(), "yyyy-MM-dd");
}

function getNowDisplay_() {
  return formatDateKst_(new Date(), "yyyy-MM-dd HH:mm:ss");
}

function getShortNowDisplay_() {
  return formatDateKst_(new Date(), "yyyy-MM-dd HH:mm");
}

// 카카오 전화번호(+82 10-1234-5678 / +82 1012345678 / 010-1234-5678) -> 01012345678 정규화
function normalizePhone_(raw) {
  if (raw === null || raw === undefined || typeof raw === "boolean" || isValidDateObject_(raw)) return "";
  var s = String(raw).trim();
  var digits = s.replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (/^\+?\s*82/.test(s) || digits.indexOf("8210") === 0) {
    digits = digits.replace(/^82/, "");
  }
  if (digits.charAt(0) !== "0") {
    digits = "0" + digits;
  }
  return digits;
}

// 시트 날짜 자동 변환 방지용 YYYY-MM 정규화 (접수일시 YYYY-MM-DD HH:mm에서도 자동 파싱)
function normalizeYearMonth_(val) {
  if (val === null || val === undefined || val === "" || typeof val === "boolean") return "";
  if (isValidDateObject_(val)) {
    return formatDateKst_(val, "yyyy-MM");
  }
  var s = String(val).trim();
  var m = s.match(/^(\d{4})[-\/\.\s]+(\d{1,2})/);
  if (m) {
    var mm = m[2].length === 1 ? ("0" + m[2]) : m[2];
    return m[1] + "-" + mm;
  }
  return "";
}

function normalizeTier_(raw) {
  var s = String(raw === null || raw === undefined ? "" : raw).trim().toLowerCase();
  if (s === "pro") return TIER_PRO;
  if (s === "starter") return TIER_STARTER;
  return TIER_LEAD;
}

function formatPlanDisplay_(tier) {
  var t = normalizeTier_(tier);
  if (t === TIER_PRO) return PLAN_DISPLAY_PRO;
  if (t === TIER_STARTER) return TIER_STARTER;
  return TIER_LEAD;
}

function isPaidTier_(tier) {
  var t = normalizeTier_(tier);
  return (t === TIER_STARTER || t === TIER_PRO);
}

function tierRank_(tier) {
  var t = normalizeTier_(tier);
  if (t === TIER_PRO) return 3;
  if (t === TIER_STARTER) return 2;
  return 1;
}

function normalizeChannelKey_(channelName, channelId) {
  var cname = cellToCleanString_(channelName)
    .toLowerCase()
    .replace(/\s+/g, "");
  if (cname && cname.indexOf("__unassigned_") !== 0) return cname;
  var cid = cellToCleanString_(channelId)
    .toLowerCase()
    .replace(/\s+/g, "");
  return (cid && cid.indexOf("__unassigned_") !== 0) ? ("id:" + cid) : "";
}

function isUnassignedChannelKey_(ck) {
  var s = String(ck === null || ck === undefined ? "" : ck).trim();
  return !s || s.indexOf("__unassigned_") === 0;
}

function buildUnassignedChannelKey_(rec, rowIndexOpt) {
  var r = rec || {};
  var uid = cellToCleanString_(r.kakaoId);
  var ph = normalizePhone_(r.phone);
  var rIdx = (typeof rowIndexOpt === "number" && Number.isFinite(rowIndexOpt))
    ? rowIndexOpt
    : ((typeof r.rowNum === "number" && r.rowNum > 0) ? r.rowNum : 0);
  var token = uid || ph || ("row" + rIdx);
  return "__unassigned_" + token + "_" + rIdx;
}

function isSameChannel_(keyA, idA, keyB, idB) {
  var nIdA = cellToCleanString_(idA).toLowerCase().replace(/\s+/g, "");
  var nIdB = cellToCleanString_(idB).toLowerCase().replace(/\s+/g, "");
  if (nIdA && nIdB && nIdA === nIdB) return true;
  var kA = String(keyA || "").trim();
  var kB = String(keyB || "").trim();
  if (isUnassignedChannelKey_(kA) || isUnassignedChannelKey_(kB)) return false;
  if (kA && kB && kA === kB) return true;
  return false;
}

function normalizeRole_(rawRole, tierOpt) {
  if (tierOpt !== undefined && tierOpt !== null && normalizeTier_(tierOpt) !== TIER_PRO) {
    return ROLE_MASTER;
  }
  var cleaned = String(rawRole === null || rawRole === undefined ? "" : rawRole)
    .replace(/[👑↳└→\->]/g, "")
    .trim()
    .toLowerCase();
  if (cleaned === "관리자" || cleaned.indexOf("관리자") !== -1 || cleaned === "admin" || cleaned === "manager" || cleaned === "staff") {
    return ROLE_ADMIN;
  }
  return ROLE_MASTER;
}

function formatRoleDisplay_(role, tierOpt) {
  var canonical = normalizeRole_(role, tierOpt);
  return (canonical === ROLE_ADMIN) ? ROLE_DISPLAY_ADMIN : ROLE_DISPLAY_MASTER;
}

function rolePriority_(role, tierOpt) {
  return normalizeRole_(role, tierOpt) === ROLE_ADMIN ? 2 : 1;
}

function formatCellTimestamp_(val) {
  if (val === null || val === undefined || val === "" || typeof val === "boolean") return "";
  if (isValidDateObject_(val)) {
    return formatDateKst_(val, "yyyy-MM-dd HH:mm");
  }
  var s = String(val).trim();
  if (!s) return "";
  var m = s.match(/^(\d{4})[-\/\.]\s*(\d{1,2})[-\/\.]\s*(\d{1,2})\.?(?:[T\s]+(오전|오후)?\s*(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (m) {
    var mo = m[2].length === 1 ? ("0" + m[2]) : m[2];
    var da = m[3].length === 1 ? ("0" + m[3]) : m[3];
    if (m[5] !== undefined && m[6] !== undefined) {
      var hrNum = parseInt(m[5], 10) || 0;
      if (m[4] === "오후" && hrNum < 12) hrNum += 12;
      if (m[4] === "오전" && hrNum === 12) hrNum = 0;
      var hh = hrNum < 10 ? ("0" + hrNum) : String(hrNum);
      var mi = m[6].length === 1 ? ("0" + m[6]) : m[6];
      return m[1] + "-" + mo + "-" + da + " " + hh + ":" + mi;
    }
    return m[1] + "-" + mo + "-" + da + " 00:00";
  }
  var parsedDt = new Date(s);
  if (isValidDateObject_(parsedDt)) {
    return formatDateKst_(parsedDt, "yyyy-MM-dd HH:mm");
  }
  return s;
}

function parseTimestampMs_(val) {
  if (val === null || val === undefined || val === "" || typeof val === "boolean") return 0;
  if (isValidDateObject_(val)) {
    var t = val.getTime();
    return Number.isFinite(t) ? t : 0;
  }
  var s = String(val).trim();
  if (!s) return 0;
  var m = s.match(/^(\d{4})[-\/\.]\s*(\d{1,2})[-\/\.]\s*(\d{1,2})\.?(?:[T\s]+(오전|오후)?\s*(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (m) {
    var hrNum = m[5] ? (parseInt(m[5], 10) || 0) : 0;
    if (m[4] === "오후" && hrNum < 12) hrNum += 12;
    if (m[4] === "오전" && hrNum === 12) hrNum = 0;
    var dt = new Date(
      parseInt(m[1], 10),
      parseInt(m[2], 10) - 1,
      parseInt(m[3], 10),
      hrNum,
      m[6] ? parseInt(m[6], 10) : 0,
      m[7] ? parseInt(m[7], 10) : 0
    );
    var dtMs = dt.getTime();
    return Number.isFinite(dtMs) ? dtMs : 0;
  }
  var fallback = new Date(s).getTime();
  return Number.isFinite(fallback) ? fallback : 0;
}

function safeTimestampMs_(val) {
  var ms = parseTimestampMs_(val);
  return (typeof ms === "number" && Number.isFinite(ms) && ms > 0) ? ms : 0;
}

function parseSysMeta_(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  var s = String(raw || "").trim();
  if (!s) return {};
  try {
    var parsed = JSON.parse(s);
    return (parsed && typeof parsed === "object") ? parsed : {};
  } catch (e) {
    return {};
  }
}

function parseUsageCell_(raw) {
  var s = String(raw === null || raw === undefined ? "" : raw).trim();
  if (!s) return { hasValue: false, personal: 0, total: 0 };
  var personalMatch = s.match(/본인\s*(\d+)/);
  var slashMatch = s.match(/(\d+)\s*\/\s*(\d+)/);
  var intMatch = s.match(/^(\d+)/);
  if (personalMatch) {
    return {
      hasValue: true,
      personal: parseInt(personalMatch[1], 10) || 0,
      total: slashMatch ? (parseInt(slashMatch[1], 10) || 0) : (parseInt(personalMatch[1], 10) || 0)
    };
  }
  if (slashMatch) {
    var u = parseInt(slashMatch[1], 10) || 0;
    return { hasValue: true, personal: u, total: u };
  }
  if (intMatch) {
    var n = parseInt(intMatch[1], 10) || 0;
    return { hasValue: true, personal: n, total: n };
  }
  return { hasValue: false, personal: 0, total: 0 };
}

function formatUsageDisplay_(tier, personalTotalUsed, personalMonthlyUsed, channelMonthlyUsed, channelMemberCount) {
  var t = normalizeTier_(tier);
  var pTot = Math.max(0, parseInt(personalTotalUsed, 10) || 0);
  var pMon = Math.max(0, parseInt(personalMonthlyUsed, 10) || 0);
  var chMon = Math.max(0, parseInt(channelMonthlyUsed, 10) || 0);
  var members = Math.max(1, parseInt(channelMemberCount, 10) || 1);
  if (t === TIER_PRO) {
    if (members > 1 || chMon !== pMon) {
      return chMon + "/" + QUOTA_LIMIT_PRO_MONTHLY + "회 (본인 " + pMon + ")";
    }
    return chMon + "/" + QUOTA_LIMIT_PRO_MONTHLY + "회";
  }
  if (t === TIER_STARTER) {
    return pMon + "/" + QUOTA_LIMIT_STARTER_MONTHLY + "회";
  }
  return pTot + "/" + QUOTA_LIMIT_LEAD_TOTAL + "회";
}

function isLocalOrAdminBypass_(obj) {
  if (!obj) return false;
  if (obj.adminBypass === true || obj.isAdminBypass === true || obj.isLocalTest === true) {
    return true;
  }
  var adminFlag = String(obj.admin || "").trim().toLowerCase();
  if (adminFlag === "1" || adminFlag === "true") {
    return true;
  }
  var origin = String(obj.origin || obj.clientOrigin || obj.href || "").trim().toLowerCase();
  if (origin && (origin.indexOf("file://") === 0 || origin.indexOf("localhost") !== -1 || origin.indexOf("127.0.0.1") !== -1)) {
    if (obj.bypassAuth === true || obj.localBypass === true) {
      return true;
    }
  }
  return false;
}

function getTokenSigningSecret_() {
  return getProp_("USER_TOKEN_SECRET", "") ||
    getProp_("KAKAO_REST_API_KEY", "") ||
    getProp_("GEMINI_API_KEY", "") ||
    "GOMAWARTALK_V23_DEFAULT_SECRET";
}

function signUserToken_(kakaoUserId, name, phone, kakaoNickname) {
  var payloadObj = {
    uid: String(kakaoUserId || ""),
    name: String(name || ""),
    phone: normalizePhone_(phone || ""),
    nick: String(kakaoNickname || ""),
    ym: getCurrentYearMonth_()
  };
  var payloadB64 = Utilities.base64EncodeWebSafe(JSON.stringify(payloadObj));
  var sigBytes = Utilities.computeHmacSha256Signature(payloadB64, getTokenSigningSecret_());
  var sigB64 = Utilities.base64EncodeWebSafe(sigBytes);
  return payloadB64 + "." + sigB64;
}

function verifyUserToken_(tokenStr) {
  try {
    var s = String(tokenStr || "").trim();
    var dotIdx = s.indexOf(".");
    if (dotIdx <= 0) return null;
    var payloadB64 = s.slice(0, dotIdx);
    var sigB64 = s.slice(dotIdx + 1);
    var expectedBytes = Utilities.computeHmacSha256Signature(payloadB64, getTokenSigningSecret_());
    var expectedSig = Utilities.base64EncodeWebSafe(expectedBytes);
    if (sigB64 !== expectedSig) return null;
    var decodedBytes = Utilities.base64DecodeWebSafe(payloadB64);
    var jsonText = Utilities.newBlob(decodedBytes).getDataAsString("UTF-8");
    return JSON.parse(jsonText);
  } catch (e) {
    Logger.log("[verifyUserToken_ ERROR] " + e);
    return null;
  }
}

function buildProposalUrl_(fileId) {
  var base = getProp_("PROPOSAL_URL", "");
  if (!base) {
    var builderUrl = getProp_("BUILDER_URL", "");
    if (builderUrl && builderUrl.indexOf("LandingBuilder.html") !== -1) {
      base = builderUrl.replace("LandingBuilder.html", "Proposal.html");
    } else {
      base = "Proposal.html";
    }
  }
  var sep = (base.indexOf("?") === -1) ? "?" : "&";
  return base + sep + "fileId=" + encodeURIComponent(String(fileId || ""));
}

function appendLogEntry_(existingLog, entryText) {
  var prev = String(existingLog || "").trim();
  var line = "[" + getShortNowDisplay_() + "] " + String(entryText || "").trim();
  if (!prev) return line;
  var combined = prev + "\n" + line;
  if (combined.length > 2000) {
    combined = combined.slice(combined.length - 2000);
  }
  return combined;
}

/* =========================================================================
 * 0-A. 헤더 기반 동적 컬럼 탐색 & 스키마 어댑터 (V5 심플 11열+_SYS_META / 레거시 자동 호환)
 * ========================================================================= */
function getControlSpreadsheet_() {
  var ssId = getProp_("SPREADSHEET_ID", "");
  if (ssId) {
    return SpreadsheetApp.openById(ssId);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function findControlSheet_(ss) {
  if (!ss) return null;
  return ss.getSheetByName(SHEET_NAME_CONTROL) || ss.getSheetByName(SHEET_NAME_CONTROL_ALT) || null;
}

function detectControlHeaderRow_(sheet) {
  if (!sheet) return 4;
  var lastRow = sheet.getLastRow();
  var scanLimit = Math.min(lastRow, 10);
  if (scanLimit < 1) return 4;
  var scanCols = Math.min(Math.max(typeof sheet.getLastColumn === "function" ? sheet.getLastColumn() : 12, 12), 24);
  if (typeof sheet.getMaxColumns === "function") {
    scanCols = Math.min(scanCols, sheet.getMaxColumns());
  }
  if (scanCols < 2) return 4;
  var vals = sheet.getRange(1, 1, scanLimit, scanCols).getValues();
  for (var i = 0; i < vals.length; i++) {
    var row = vals[i];
    var hasChannel = false;
    var hasPhone = false;
    var hasRole = false;
    var hasSysMeta = false;
    var hasLegacyUid = false;
    for (var c = 0; c < row.length; c++) {
      var cell = String(row[c] || "").trim();
      if (cell === "채널명") hasChannel = true;
      if (cell === "전화번호") hasPhone = true;
      if (cell === "역할") hasRole = true;
      if (cell === CONTROL_SYS_META_HEADER) hasSysMeta = true;
      if (cell === "kakao_user_id") hasLegacyUid = true;
    }
    if ((hasChannel && (hasPhone || hasRole || hasSysMeta)) || hasLegacyUid) {
      return i + 1;
    }
  }
  return 4;
}

function matchHeaderIndex_(headers, aliases) {
  for (var a = 0; a < aliases.length; a++) {
    var target = String(aliases[a] || "").trim().toLowerCase().replace(/\s+/g, "");
    for (var i = 0; i < headers.length; i++) {
      var h = String(headers[i] || "").trim().toLowerCase().replace(/\s+/g, "");
      if (h && h === target) return i;
    }
  }
  return -1;
}

function getControlSchema_(sheet, headerRowOpt) {
  var hRow = headerRowOpt || detectControlHeaderRow_(sheet);
  var rawCols = CONTROL_TOTAL_COL_COUNT_V5;
  if (sheet) {
    var lastCol = (typeof sheet.getLastColumn === "function") ? sheet.getLastColumn() : 0;
    var maxCol = (typeof sheet.getMaxColumns === "function") ? sheet.getMaxColumns() : 0;
    rawCols = Math.max(lastCol, CONTROL_TOTAL_COL_COUNT_V5);
    if (maxCol > 0) rawCols = Math.min(rawCols, Math.max(maxCol, CONTROL_TOTAL_COL_COUNT_V5));
    if (maxCol > 0 && rawCols > maxCol) rawCols = maxCol;
  }
  if (rawCols < 1) rawCols = CONTROL_TOTAL_COL_COUNT_V5;

  var headers = [];
  if (sheet && sheet.getLastRow() >= hRow) {
    headers = sheet.getRange(hRow, 1, 1, rawCols).getValues()[0];
  } else {
    headers = CONTROL_HEADERS_V5.slice();
  }

  var map = {
    channelName: matchHeaderIndex_(headers, ["채널명", "채널", "상호명", "브랜드명"]),
    role: matchHeaderIndex_(headers, ["역할"]),
    realName: matchHeaderIndex_(headers, ["성함", "실명"]),
    kakaoNickname: matchHeaderIndex_(headers, ["카톡 닉네임", "카톡닉네임", "카카오닉네임", "닉네임"]),
    phone: matchHeaderIndex_(headers, ["전화번호", "연락처"]),
    plan: matchHeaderIndex_(headers, ["플랜", "등급"]),
    usage: matchHeaderIndex_(headers, ["사용횟수"]),
    settingStatus: matchHeaderIndex_(headers, ["세팅상태", "세팅확정상태"]),
    createdAt: matchHeaderIndex_(headers, ["접수일시"]),
    detail: matchHeaderIndex_(headers, ["상세보기", "🔍 상세", "🔍상세"]),
    note: matchHeaderIndex_(headers, ["비고", "운영자비고", "운영자메모"]),
    sysMeta: matchHeaderIndex_(headers, ["_SYS_META"]),
    // 레거시 V2.3 컬럼 하위 호환 인덱스
    kakaoId: matchHeaderIndex_(headers, ["kakao_user_id", "카카오ID"]),
    industry: matchHeaderIndex_(headers, ["업종"]),
    totalUsed: matchHeaderIndex_(headers, ["누적사용횟수"]),
    monthlyUsed: matchHeaderIndex_(headers, ["당월사용횟수"]),
    lastMonth: matchHeaderIndex_(headers, ["최근사용월(YYYY-MM)", "최근사용월"]),
    proposalUrl: matchHeaderIndex_(headers, ["제안서고유URL"]),
    revisionMemo: matchHeaderIndex_(headers, ["고객1회수정메모"]),
    driveLink: matchHeaderIndex_(headers, ["드라이브JSON링크"]),
    fileId: matchHeaderIndex_(headers, ["파일ID", "파일 ID"]),
    statusLog: matchHeaderIndex_(headers, ["진행상태·회로차단로그", "진행상태"]),
    sourcePlatform: matchHeaderIndex_(headers, ["연동플랫폼"]),
    creditBalance: matchHeaderIndex_(headers, ["잔여크레딧"]),
    externalMapping: matchHeaderIndex_(headers, ["외부매핑상태"])
  };

  var lastNonEmptyHeaderCol = 0;
  for (var hi = headers.length - 1; hi >= 0; hi--) {
    if (String(headers[hi] || "").trim() !== "") {
      lastNonEmptyHeaderCol = hi + 1;
      break;
    }
  }

  var isSimpleV5 = (map.sysMeta !== -1) || (map.channelName !== -1 && map.role !== -1 && map.kakaoNickname !== -1);
  var colCount = isSimpleV5
    ? Math.max(CONTROL_TOTAL_COL_COUNT_V5, lastNonEmptyHeaderCol)
    : Math.max(lastNonEmptyHeaderCol, CONTROL_HEADERS_V23.length);

  return {
    headerRow: hRow,
    headers: headers,
    map: map,
    isSimpleV5: isSimpleV5,
    colCount: colCount,
    visibleColCount: (map.sysMeta !== -1) ? map.sysMeta : (isSimpleV5 ? CONTROL_VISIBLE_COL_COUNT_V5 : Math.min(colCount, CONTROL_HEADERS_V23.length))
  };
}

function readCellByMap_(rowArr, idx) {
  if (idx < 0 || idx >= rowArr.length) return "";
  return rowArr[idx];
}

function isValidRawControlRow_(rowArr, schema) {
  if (!rowArr || !schema || !schema.map) return false;
  var m = schema.map;
  var meta = (m.sysMeta !== -1) ? parseSysMeta_(readCellByMap_(rowArr, m.sysMeta)) : {};
  var channelName = cellToCleanString_(m.channelName !== -1 ? readCellByMap_(rowArr, m.channelName) : "") || cellToCleanString_(meta.channelName);
  var realName = cellToCleanString_(m.realName !== -1 ? readCellByMap_(rowArr, m.realName) : "") || cellToCleanString_(meta.realName);
  var kakaoNickname = cellToCleanString_(m.kakaoNickname !== -1 ? readCellByMap_(rowArr, m.kakaoNickname) : "") || cellToCleanString_(meta.kakaoNickname);
  var phone = normalizePhone_(readCellByMap_(rowArr, m.phone) || meta.phone || "");
  var kakaoId = cellToCleanString_(m.kakaoId !== -1 ? readCellByMap_(rowArr, m.kakaoId) : "") || cellToCleanString_(meta.kakaoId);
  var createdAt = formatCellTimestamp_(readCellByMap_(rowArr, m.createdAt) || meta.createdAt || "");
  var fileId = cellToCleanString_(m.fileId !== -1 ? readCellByMap_(rowArr, m.fileId) : "") || cellToCleanString_(meta.fileId);
  var driveLink = cellToCleanString_(m.driveLink !== -1 ? readCellByMap_(rowArr, m.driveLink) : "") || cellToCleanString_(meta.driveLink);
  var revisionMemo = cellToCleanString_(m.revisionMemo !== -1 ? readCellByMap_(rowArr, m.revisionMemo) : "") || cellToCleanString_(meta.revisionMemo);
  var statusLog = cellToCleanString_(m.statusLog !== -1 ? readCellByMap_(rowArr, m.statusLog) : "") || cellToCleanString_(meta.statusLog);
  var proposalUrl = cellToCleanString_(m.proposalUrl !== -1 ? readCellByMap_(rowArr, m.proposalUrl) : "") || cellToCleanString_(meta.proposalUrl);
  var note = cellToCleanString_(m.note !== -1 ? readCellByMap_(rowArr, m.note) : "") || cellToCleanString_(meta.note);
  return !!(
    channelName || realName || kakaoNickname || phone || kakaoId ||
    createdAt || fileId || driveLink || revisionMemo || statusLog || proposalUrl || note
  );
}

function tryRestoreChannelMetaFromDrive_(fileId) {
  var result = { channelName: "", kakaoNickname: "" };
  var fid = cellToCleanString_(fileId);
  if (!fid) return result;
  if (typeof DriveApp === "undefined" || !DriveApp || typeof DriveApp.getFileById !== "function") {
    return result;
  }
  try {
    var file = DriveApp.getFileById(fid);
    if (!file || typeof file.getBlob !== "function") return result;
    var raw = file.getBlob().getDataAsString("UTF-8");
    if (!raw) return result;
    var parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return result;

    var brand = (parsed.brand && typeof parsed.brand === "object") ? parsed.brand : {};
    var meta = (parsed.meta && typeof parsed.meta === "object") ? parsed.meta : {};
    var partner = (parsed.partner_info && typeof parsed.partner_info === "object") ? parsed.partner_info : {};
    var tab1 = (parsed.tab1_basic_settings && typeof parsed.tab1_basic_settings === "object") ? parsed.tab1_basic_settings : {};
    var auth = (parsed.auth && typeof parsed.auth === "object") ? parsed.auth : {};

    result.channelName = cellToCleanString_(
      brand.name ||
      meta.brand_name ||
      partner.channel_name ||
      partner.brand_name ||
      partner.business_name ||
      tab1.channel_name ||
      parsed.channelName ||
      parsed.channel_name ||
      ""
    );
    result.kakaoNickname = cellToCleanString_(
      partner.kakao_nickname ||
      partner.kakaoNickname ||
      auth.kakao_nickname ||
      auth.kakaoNickname ||
      auth.nickname ||
      parsed.kakao_nickname ||
      parsed.kakaoNickname ||
      ""
    );
  } catch (driveErr) {
    Logger.log("[tryRestoreChannelMetaFromDrive_ Skip] fileId=" + fid + " / " + driveErr);
  }
  return result;
}

function parseControlRow_(rowArr, schema, rowNum) {
  var m = schema.map;
  var meta = (m.sysMeta !== -1) ? parseSysMeta_(readCellByMap_(rowArr, m.sysMeta)) : {};

  var rawPlanCell = readCellByMap_(rowArr, m.plan);
  var rawPlanStr = cellToCleanString_(rawPlanCell);
  var plan = normalizeTier_(rawPlanStr !== "" ? rawPlanStr : (meta.plan || TIER_LEAD));

  var channelName = cellToCleanString_(m.channelName !== -1 ? readCellByMap_(rowArr, m.channelName) : "") || cellToCleanString_(meta.channelName);
  var channelId = cellToCleanString_(meta.channelId);
  var channelKey = normalizeChannelKey_(channelName, channelId);

  var rawRole = (m.role !== -1) ? cellToCleanString_(readCellByMap_(rowArr, m.role)) : cellToCleanString_(meta.role || ROLE_MASTER);
  var role = normalizeRole_(rawRole, plan);

  var realName = cellToCleanString_(m.realName !== -1 ? readCellByMap_(rowArr, m.realName) : "") || cellToCleanString_(meta.realName);
  var kakaoNickname = cellToCleanString_(m.kakaoNickname !== -1 ? readCellByMap_(rowArr, m.kakaoNickname) : "") || cellToCleanString_(meta.kakaoNickname);
  var phone = normalizePhone_(readCellByMap_(rowArr, m.phone) || meta.phone || "");
  var createdAt = formatCellTimestamp_(readCellByMap_(rowArr, m.createdAt) || meta.createdAt || "");

  var kakaoId = cellToCleanString_(m.kakaoId !== -1 ? readCellByMap_(rowArr, m.kakaoId) : "") || cellToCleanString_(meta.kakaoId);

  var usageParsed = (m.usage !== -1) ? parseUsageCell_(readCellByMap_(rowArr, m.usage)) : { hasValue: false, personal: 0, total: 0 };

  var personalTotalUsed = 0;
  if (typeof meta.personalTotalUsed === "number" && Number.isFinite(meta.personalTotalUsed)) {
    personalTotalUsed = Math.max(0, Math.floor(meta.personalTotalUsed));
  } else if (typeof meta.totalUsage === "number" && Number.isFinite(meta.totalUsage)) {
    personalTotalUsed = Math.max(0, Math.floor(meta.totalUsage));
  } else if (m.totalUsed !== -1 && cellToCleanString_(readCellByMap_(rowArr, m.totalUsed)) !== "") {
    personalTotalUsed = cellToInt_(readCellByMap_(rowArr, m.totalUsed), 0);
  } else if (usageParsed.hasValue) {
    personalTotalUsed = usageParsed.personal;
  }

  var personalMonthlyUsed = 0;
  if (typeof meta.personalMonthlyUsed === "number" && Number.isFinite(meta.personalMonthlyUsed)) {
    personalMonthlyUsed = Math.max(0, Math.floor(meta.personalMonthlyUsed));
  } else if (typeof meta.monthlyUsage === "number" && Number.isFinite(meta.monthlyUsage)) {
    personalMonthlyUsed = Math.max(0, Math.floor(meta.monthlyUsage));
  } else if (m.monthlyUsed !== -1 && cellToCleanString_(readCellByMap_(rowArr, m.monthlyUsed)) !== "") {
    personalMonthlyUsed = cellToInt_(readCellByMap_(rowArr, m.monthlyUsed), 0);
  } else if (usageParsed.hasValue) {
    personalMonthlyUsed = usageParsed.personal;
  }

  // 별도 최근사용월 열 없이 접수일시 YYYY-MM에서 우선 자동 파싱 (레거시 시트는 최근사용월 보조)
  var createdYm = normalizeYearMonth_(createdAt);
  var legacyYm = (m.lastMonth !== -1) ? normalizeYearMonth_(readCellByMap_(rowArr, m.lastMonth)) : "";
  var metaYm = normalizeYearMonth_(meta.lastUsedMonth || meta.lastActivityAt || "");
  var activeMonth = createdYm || metaYm || legacyYm;

  var settingStatus = cellToCleanString_(readCellByMap_(rowArr, m.settingStatus)) || CONFIRM_UNCHECKED;
  var note = cellToCleanString_(m.note !== -1 ? readCellByMap_(rowArr, m.note) : "") || cellToCleanString_(meta.note);

  var fileId = cellToCleanString_(m.fileId !== -1 ? readCellByMap_(rowArr, m.fileId) : "") || cellToCleanString_(meta.fileId);
  var driveLink = cellToCleanString_(m.driveLink !== -1 ? readCellByMap_(rowArr, m.driveLink) : "") || cellToCleanString_(meta.driveLink);
  var proposalUrl = cellToCleanString_(m.proposalUrl !== -1 ? readCellByMap_(rowArr, m.proposalUrl) : "") || cellToCleanString_(meta.proposalUrl);
  var revisionMemo = cellToCleanString_(m.revisionMemo !== -1 ? readCellByMap_(rowArr, m.revisionMemo) : "") || cellToCleanString_(meta.revisionMemo);
  var industry = cellToCleanString_(m.industry !== -1 ? readCellByMap_(rowArr, m.industry) : "") || cellToCleanString_(meta.industry);
  var statusLog = cellToCleanString_(m.statusLog !== -1 ? readCellByMap_(rowArr, m.statusLog) : "") || cellToCleanString_(meta.statusLog);

  var circuitBreaker = cellToCleanString_(meta.circuitBreaker);
  if (!circuitBreaker && statusLog.indexOf("CIRCUIT_BREAKER") !== -1) {
    circuitBreaker = "TRIPPED";
  }

  var hasBusinessIdentity = !!(
    channelName ||
    realName ||
    kakaoNickname ||
    phone ||
    kakaoId ||
    createdAt ||
    fileId ||
    driveLink ||
    revisionMemo ||
    statusLog ||
    proposalUrl ||
    note
  );
  var isEmpty = !hasBusinessIdentity;

  return {
    rowNum: rowNum || -1,
    isEmpty: isEmpty,
    channelName: channelName,
    channelId: channelId,
    channelKey: channelKey,
    role: role,
    realName: realName,
    kakaoNickname: kakaoNickname,
    phone: phone,
    plan: plan,
    personalTotalUsed: personalTotalUsed,
    personalMonthlyUsed: personalMonthlyUsed,
    activeMonth: activeMonth,
    settingStatus: settingStatus,
    createdAt: createdAt,
    registeredAt: cellToCleanString_(meta.registeredAt) || createdAt || "",
    note: note,
    kakaoId: kakaoId,
    industry: industry,
    fileId: fileId,
    driveLink: driveLink,
    proposalUrl: proposalUrl,
    revisionMemo: revisionMemo,
    campaignSummary: cellToCleanString_(meta.campaignSummary),
    appliedQuestions: cellToCleanString_(meta.appliedQuestions),
    appliedTags: cellToCleanString_(meta.appliedTags),
    partnerRequest: cellToCleanString_(meta.partnerRequest) || revisionMemo || "",
    statusLog: statusLog,
    circuitBreaker: circuitBreaker,
    billingMeta: (meta.billingMeta && typeof meta.billingMeta === "object") ? meta.billingMeta : {},
    channelMonthlyUsed: (typeof meta.channelMonthlyUsed === "number" && Number.isFinite(meta.channelMonthlyUsed)) ? meta.channelMonthlyUsed : personalMonthlyUsed,
    masterMonthlyUsed: (typeof meta.masterMonthlyUsed === "number" && Number.isFinite(meta.masterMonthlyUsed)) ? meta.masterMonthlyUsed : 0,
    adminMonthlyUsed: (typeof meta.adminMonthlyUsed === "number" && Number.isFinite(meta.adminMonthlyUsed)) ? meta.adminMonthlyUsed : 0,
    channelMemberCount: (typeof meta.channelMemberCount === "number" && Number.isFinite(meta.channelMemberCount)) ? meta.channelMemberCount : 1,
    rawMeta: meta
  };
}

function buildSysMetaJson_(rec) {
  var pTot = Math.max(0, parseInt(rec.personalTotalUsed, 10) || 0);
  var pMon = Math.max(0, parseInt(rec.personalMonthlyUsed, 10) || 0);
  var normChannelKey = normalizeChannelKey_(rec.channelName, rec.channelId);
  var lastUsedMonth = String(rec.activeMonth || normalizeYearMonth_(rec.createdAt) || "");
  var metaObj = {
    schemaVersion: 5,
    kakaoId: String(rec.kakaoId || ""),
    kakaoNickname: String(rec.kakaoNickname || ""),
    channelName: String(rec.channelName || ""),
    channelKey: isUnassignedChannelKey_(normChannelKey) ? "" : normChannelKey,
    channelId: String(rec.channelId || ""),
    role: normalizeRole_(rec.role, rec.plan),
    plan: normalizeTier_(rec.plan),
    personalTotalUsed: pTot,
    personalMonthlyUsed: pMon,
    totalUsage: pTot,
    monthlyUsage: pMon,
    lastUsedMonth: lastUsedMonth,
    registeredAt: String(rec.registeredAt || rec.createdAt || ""),
    industry: String(rec.industry || ""),
    fileId: String(rec.fileId || ""),
    driveLink: String(rec.driveLink || ""),
    proposalUrl: String(rec.proposalUrl || ""),
    revisionMemo: String(rec.revisionMemo || ""),
    campaignSummary: String(rec.campaignSummary || ""),
    appliedQuestions: String(rec.appliedQuestions || ""),
    appliedTags: String(rec.appliedTags || ""),
    partnerRequest: String(rec.partnerRequest || rec.revisionMemo || ""),
    statusLog: String(rec.statusLog || ""),
    channelMonthlyUsed: Math.max(0, parseInt(rec.channelMonthlyUsed, 10) || 0),
    masterMonthlyUsed: Math.max(0, parseInt(rec.masterMonthlyUsed, 10) || 0),
    adminMonthlyUsed: Math.max(0, parseInt(rec.adminMonthlyUsed, 10) || 0),
    channelMemberCount: Math.max(1, parseInt(rec.channelMemberCount, 10) || 1)
  };
  if (rec.circuitBreaker) {
    metaObj.circuitBreaker = String(rec.circuitBreaker);
  }
  if (rec.billingMeta && typeof rec.billingMeta === "object" && Object.keys(rec.billingMeta).length > 0) {
    metaObj.billingMeta = rec.billingMeta;
  }
  return JSON.stringify(metaObj);
}

function serializeControlRow_(rec, schema, usageDisplayOpt) {
  var m = schema.map;
  var colCount = schema.colCount;
  var row = [];
  for (var i = 0; i < colCount; i++) row.push("");

  var effMonthly = (rec.activeMonth === getCurrentYearMonth_()) ? rec.personalMonthlyUsed : 0;
  var chMonthly = (typeof rec.channelMonthlyUsed === "number") ? rec.channelMonthlyUsed : effMonthly;
  var usageDisplay = usageDisplayOpt || formatUsageDisplay_(rec.plan, rec.personalTotalUsed, effMonthly, chMonthly, rec.channelMemberCount || 1);

  if (schema.isSimpleV5) {
    if (m.channelName !== -1) row[m.channelName] = String(rec.channelName || "");
    if (m.role !== -1) row[m.role] = formatRoleDisplay_(rec.role, rec.plan);
    if (m.realName !== -1) row[m.realName] = String(rec.realName || "");
    if (m.kakaoNickname !== -1) row[m.kakaoNickname] = String(rec.kakaoNickname || "");
    if (m.phone !== -1) row[m.phone] = String(rec.phone || "");
    if (m.plan !== -1) row[m.plan] = formatPlanDisplay_(rec.plan);
    if (m.usage !== -1) row[m.usage] = usageDisplay;
    if (m.settingStatus !== -1) row[m.settingStatus] = String(rec.settingStatus || CONFIRM_UNCHECKED);
    if (m.createdAt !== -1) row[m.createdAt] = rec.createdAt ? formatCellTimestamp_(rec.createdAt) : "";
    if (m.detail !== -1) row[m.detail] = false;
    if (m.note !== -1) row[m.note] = String(rec.note || "");
    if (m.sysMeta !== -1) row[m.sysMeta] = buildSysMetaJson_(rec);
    return row;
  }

  // 레거시 V2.3 시트 하위 호환 직렬화
  if (m.createdAt !== -1) row[m.createdAt] = String(rec.createdAt || "");
  if (m.kakaoId !== -1) row[m.kakaoId] = String(rec.kakaoId || "");
  if (m.realName !== -1) row[m.realName] = String(rec.realName || "");
  if (m.phone !== -1) row[m.phone] = String(rec.phone || "");
  if (m.industry !== -1) row[m.industry] = String(rec.industry || rec.channelName || "");
  if (m.plan !== -1) row[m.plan] = normalizeTier_(rec.plan);
  if (m.totalUsed !== -1) row[m.totalUsed] = Math.max(0, parseInt(rec.personalTotalUsed, 10) || 0);
  if (m.monthlyUsed !== -1) row[m.monthlyUsed] = Math.max(0, parseInt(rec.personalMonthlyUsed, 10) || 0);
  if (m.lastMonth !== -1) row[m.lastMonth] = String(rec.activeMonth || "");
  if (m.proposalUrl !== -1) row[m.proposalUrl] = String(rec.proposalUrl || "");
  if (m.settingStatus !== -1) row[m.settingStatus] = String(rec.settingStatus || CONFIRM_UNCHECKED);
  if (m.revisionMemo !== -1) row[m.revisionMemo] = String(rec.revisionMemo || "");
  if (m.driveLink !== -1) row[m.driveLink] = String(rec.driveLink || "");
  if (m.fileId !== -1) row[m.fileId] = String(rec.fileId || "");
  if (m.statusLog !== -1) row[m.statusLog] = String(rec.statusLog || "");
  if (m.sourcePlatform !== -1) row[m.sourcePlatform] = "NATIVE";
  if (m.creditBalance !== -1) row[m.creditBalance] = "-";
  if (m.externalMapping !== -1) row[m.externalMapping] = "-";
  return row;
}

function readAllControlRecords_(sheet, schemaOpt) {
  var schema = schemaOpt || getControlSchema_(sheet);
  var out = [];
  if (!sheet) return { schema: schema, records: out };
  var lastRow = sheet.getLastRow();
  if (lastRow <= schema.headerRow) return { schema: schema, records: out };
  var numRows = lastRow - schema.headerRow;
  var values = sheet.getRange(schema.headerRow + 1, 1, numRows, schema.colCount).getValues();
  for (var i = 0; i < values.length; i++) {
    var rec = parseControlRow_(values[i], schema, schema.headerRow + 1 + i);
    if (!rec.isEmpty) {
      out.push(rec);
    }
  }
  return { schema: schema, records: out };
}

function getEffectiveRecordMonthly_(rec, currentMonth) {
  var ym = normalizeYearMonth_(rec.createdAt) || normalizeYearMonth_(rec.activeMonth);
  if (ym && ym === currentMonth) {
    return Math.max(0, parseInt(rec.personalMonthlyUsed, 10) || 0);
  }
  return 0;
}

function computeChannelUsageMap_(records, currentMonth) {
  var byChannel = {};
  for (var i = 0; i < records.length; i++) {
    var r = records[i];
    if (normalizeTier_(r.plan) !== TIER_PRO) continue;
    // 채널명이 비어 있는 파트너는 공용 그룹 합산 대상에서 완전 제외 (행별 독립 쿼터)
    var ck = normalizeChannelKey_(r.channelName, r.channelId);
    if (isUnassignedChannelKey_(ck)) continue;
    if (!byChannel[ck]) {
      byChannel[ck] = {
        channelKey: ck,
        channelName: r.channelName || "",
        totalMonthlyUsed: 0,
        masterMonthlyUsed: 0,
        adminMonthlyUsed: 0,
        memberCount: 0,
        hasMaster: false,
        masterKakaoId: "",
        masterPhone: "",
        members: []
      };
    }
    var bucket = byChannel[ck];
    var effMon = getEffectiveRecordMonthly_(r, currentMonth);
    var normRole = normalizeRole_(r.role, r.plan);
    bucket.totalMonthlyUsed += effMon;
    bucket.memberCount += 1;
    if (normRole === ROLE_MASTER) {
      bucket.masterMonthlyUsed += effMon;
      bucket.hasMaster = true;
      if (!bucket.masterKakaoId && r.kakaoId) bucket.masterKakaoId = r.kakaoId;
      if (!bucket.masterPhone && r.phone) bucket.masterPhone = r.phone;
    } else {
      bucket.adminMonthlyUsed += effMon;
    }
    if (!bucket.channelName && r.channelName) bucket.channelName = r.channelName;
    bucket.members.push({
      rowNum: r.rowNum,
      name: r.realName,
      kakaoNickname: r.kakaoNickname,
      kakaoId: r.kakaoId,
      role: normRole,
      monthlyUsed: effMon,
      totalUsed: r.personalTotalUsed
    });
  }
  return byChannel;
}

function appendControlRowLog_(sheet, rowNum, entryText) {
  if (!sheet || !rowNum || rowNum < 2) return;
  try {
    var schema = getControlSchema_(sheet);
    if (rowNum <= schema.headerRow) return;
    var rowArr = sheet.getRange(rowNum, 1, 1, schema.colCount).getValues()[0];
    var rec = parseControlRow_(rowArr, schema, rowNum);
    rec.statusLog = appendLogEntry_(rec.statusLog, entryText);
    if (String(entryText || "").indexOf("CIRCUIT_BREAKER") !== -1) {
      rec.circuitBreaker = String(entryText).slice(0, 160);
    }
    if (schema.isSimpleV5 && schema.map.sysMeta !== -1) {
      sheet.getRange(rowNum, schema.map.sysMeta + 1).setValue(buildSysMetaJson_(rec));
    } else if (schema.map.statusLog !== -1) {
      sheet.getRange(rowNum, schema.map.statusLog + 1).setValue(rec.statusLog);
    }
    enforceCompactControlTowerRow_(sheet, rowNum);
  } catch (err) {
    Logger.log("[appendControlRowLog_ Warning] " + err);
  }
}

/* =========================================================================
 * 0-B. 통합 관제탑 시트 스키마 자동 초기화 함수 (V5 심플 11열 + 숨김 _SYS_META)
 * ========================================================================= */
function buildV5RemoteRows_() {
  return [
    [
      "고마워톡 통합 관제탑 (V5 심플)",
      "총 파트너",
      "=COUNTA(C5:C)",
      "가망고객",
      "=COUNTIF(F5:F,\"가망고객\")",
      "Starter",
      "=COUNTIF(F5:F,\"Starter\")",
      "PRO",
      "=COUNTIF(F5:F,\"PRO\")",
      "세팅완료",
      "=COUNTIF(H5:H,\"세팅완료\")",
      ""
    ],
    [
      "운영 가이드",
      "PRO 동일 채널은 마스터(위)->관리자(아래) 자동 정렬 & 월 10회 합산",
      "",
      "",
      "",
      "결제·세팅요청",
      "=COUNTIF(H5:H,\"결제·세팅요청\")",
      "기준월",
      "=TEXT(TODAY(),\"yyyy-mm\")",
      "상세보기",
      "J열 체크박스 클릭",
      ""
    ],
    [
      "드롭다운 안내",
      "B열 역할: 👑 마스터 / ↳ 관리자",
      "",
      "F열 플랜: 가망고객 / Starter / PRO",
      "",
      "H열 세팅상태: 미확인 / 결제·세팅요청 / 세팅완료",
      "",
      "",
      "4행 헤더 삭제 금지",
      "",
      "L열 _SYS_META 자동 숨김",
      ""
    ]
  ];
}

function applyV5SheetLayoutAndValidations_(sheet, startRowOpt) {
  if (!sheet) return;
  var schema = getControlSchema_(sheet);
  var hRow = schema.headerRow;
  var dataStart = startRowOpt || (hRow + 1);
  var maxRows = Math.max(1000, typeof sheet.getMaxRows === "function" ? sheet.getMaxRows() : 1000);
  if (typeof sheet.getMaxRows === "function" && sheet.getMaxRows() < 1000) {
    sheet.insertRowsAfter(sheet.getMaxRows(), 1000 - sheet.getMaxRows());
  }
  var dataRowCount = Math.max(1, maxRows - (dataStart - 1));
  var m = schema.map;

  // 레거시 V2.3의 구 드롭다운/유효성 검사(특히 구 K열 세팅확정상태 -> 현 K열 비고) 잔존으로 인한 쓰기 차단 방지
  try {
    var fullDataRange = sheet.getRange(dataStart, 1, dataRowCount, schema.colCount);
    if (typeof fullDataRange.clearDataValidations === "function") {
      fullDataRange.clearDataValidations();
    }
  } catch (clearValErr) {
    Logger.log("[applyV5SheetLayoutAndValidations_ clearDataValidations Warning] " + clearValErr);
  }

  // 텍스트 서식 강제 (전화번호 앞자리 0 손실 방지, 접수일시 포맷 보존)
  if (m.phone !== -1) {
    sheet.getRange(dataStart, m.phone + 1, dataRowCount, 1).setNumberFormat("@");
  }
  if (m.createdAt !== -1) {
    sheet.getRange(dataStart, m.createdAt + 1, dataRowCount, 1).setNumberFormat("@");
  }
  if (m.usage !== -1) {
    sheet.getRange(dataStart, m.usage + 1, dataRowCount, 1).setNumberFormat("@");
  }

  // 역할 드롭다운 (👑 마스터 / ↳ 관리자, 직접 '마스터'/'관리자' 입력도 허용 후 자동 정규화)
  if (m.role !== -1) {
    var roleRule = SpreadsheetApp.newDataValidation()
      .requireValueInList([ROLE_DISPLAY_MASTER, ROLE_DISPLAY_ADMIN], true)
      .setAllowInvalid(true)
      .setHelpText("역할을 선택하세요: 마스터 / 관리자 (Starter·가망고객은 마스터 고정)")
      .build();
    sheet.getRange(dataStart, m.role + 1, dataRowCount, 1).setDataValidation(roleRule);
  }

  // 플랜 드롭다운 (가망고객 / Starter / PRO)
  if (m.plan !== -1) {
    var planRule = SpreadsheetApp.newDataValidation()
      .requireValueInList([TIER_LEAD, TIER_STARTER, PLAN_DISPLAY_PRO], true)
      .setAllowInvalid(true)
      .setHelpText("플랜을 선택하세요: 가망고객 / Starter / PRO")
      .build();
    sheet.getRange(dataStart, m.plan + 1, dataRowCount, 1).setDataValidation(planRule);
  }

  // 세팅상태 드롭다운 (미확인 / 결제·세팅요청 / 세팅완료 — 레거시 값 유실 방지를 위해 allowInvalid 허용)
  if (m.settingStatus !== -1) {
    var confirmRule = SpreadsheetApp.newDataValidation()
      .requireValueInList([CONFIRM_UNCHECKED, CONFIRM_REQUESTED, CONFIRM_DONE], true)
      .setAllowInvalid(true)
      .setHelpText("세팅 상태를 선택하세요: 미확인 / 결제·세팅요청 / 세팅완료")
      .build();
    sheet.getRange(dataStart, m.settingStatus + 1, dataRowCount, 1).setDataValidation(confirmRule);
  }

  // 컬럼 폭 지정 (심플 11열 + 숨김 _SYS_META)
  var v5Widths = [165, 108, 96, 125, 130, 92, 138, 125, 142, 74, 220, 60];
  if (typeof sheet.setColumnWidth === "function") {
    for (var c = 0; c < v5Widths.length && c < schema.colCount; c++) {
      sheet.setColumnWidth(c + 1, v5Widths[c]);
    }
  }

  // _SYS_META 열 자동 숨김 처리
  if (m.sysMeta !== -1 && typeof sheet.hideColumns === "function") {
    try {
      sheet.hideColumns(m.sysMeta + 1);
    } catch (hideErr) {
      Logger.log("[hideColumns Warning] " + hideErr);
    }
  }

  var dataRange = sheet.getRange(dataStart, 1, dataRowCount, schema.colCount);
  if (SpreadsheetApp.WrapStrategy && typeof dataRange.setWrapStrategy === "function") {
    dataRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  } else if (typeof dataRange.setWrap === "function") {
    dataRange.setWrap(false);
  }
  if (typeof dataRange.setVerticalAlignment === "function") {
    dataRange.setVerticalAlignment("middle");
  }

  applyControlTowerFreeze_(sheet);
}

function setupV23ControlTowerSheet() {
  var ss = getControlSpreadsheet_();
  if (!ss) {
    throw new Error("연결된 구글 스프레드시트를 찾을 수 없습니다. 스크립트 속성에 SPREADSHEET_ID를 설정하거나 시트에 바인딩된 스크립트에서 실행해 주세요.");
  }

  var sheet = findControlSheet_(ss);
  var isExistingV5 = false;

  if (sheet) {
    var existingSchema = getControlSchema_(sheet);
    if (existingSchema.isSimpleV5) {
      isExistingV5 = true;
    } else if (sheet.getLastRow() >= 5) {
      // 기존 운영 데이터가 있는 레거시 시트는 파괴하지 않고 무손실 마이그레이션 수행
      return migrateControlTowerToSimpleV5(sheet);
    }
  } else {
    sheet = ss.insertSheet(SHEET_NAME_CONTROL);
  }

  var totalCols = CONTROL_HEADERS_V5.length; // 12 (11 visible + _SYS_META)
  if (typeof sheet.getMaxColumns === "function" && sheet.getMaxColumns() < totalCols) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), totalCols - sheet.getMaxColumns());
  }
  if (typeof sheet.getMaxRows === "function" && sheet.getMaxRows() < 1000) {
    sheet.insertRowsAfter(sheet.getMaxRows(), 1000 - sheet.getMaxRows());
  }

  var remoteRows = buildV5RemoteRows_();
  sheet.getRange(1, 1, 3, totalCols).setValues(remoteRows);
  sheet.getRange(1, 1, 1, totalCols)
    .setBackground("#0F172A")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setVerticalAlignment("middle");
  sheet.getRange(2, 1, 1, totalCols)
    .setBackground("#EEF2FF")
    .setFontColor("#1E293B")
    .setFontSize(9)
    .setVerticalAlignment("middle");
  sheet.getRange(3, 1, 1, totalCols)
    .setBackground("#F8FAFC")
    .setFontColor("#475569")
    .setFontSize(9)
    .setVerticalAlignment("middle");

  sheet.getRange(4, 1, 1, totalCols)
    .setValues([CONTROL_HEADERS_V5])
    .setBackground("#182232")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle");

  if (typeof sheet.setRowHeight === "function") {
    sheet.setRowHeight(1, 32);
    sheet.setRowHeight(2, 26);
    sheet.setRowHeight(3, 22);
    sheet.setRowHeight(4, 30);
  }

  applyV5SheetLayoutAndValidations_(sheet, 5);

  Logger.log("[setupV23ControlTowerSheet] V5 심플 통합 관제탑 시트 초기화 완료: " + sheet.getName());
  return {
    ok: true,
    sheetName: sheet.getName(),
    headerRow: 4,
    columns: CONTROL_VISIBLE_COL_COUNT_V5,
    totalColumns: CONTROL_TOTAL_COL_COUNT_V5,
    schemaVersion: 5,
    existingPreserved: isExistingV5
  };
}

function getOrInitControlSheet_() {
  var ss = getControlSpreadsheet_();
  if (!ss) return null;
  var sheet = findControlSheet_(ss);
  if (!sheet) {
    setupV23ControlTowerSheet();
    sheet = findControlSheet_(ss);
  }
  return sheet;
}

function ensureRowDropdowns_(sheet, rowNumber) {
  if (!sheet || !rowNumber) return;
  var schema = getControlSchema_(sheet);
  var m = schema.map;

  if (m.phone !== -1) sheet.getRange(rowNumber, m.phone + 1).setNumberFormat("@");
  if (m.createdAt !== -1) sheet.getRange(rowNumber, m.createdAt + 1).setNumberFormat("@");
  if (m.kakaoId !== -1) sheet.getRange(rowNumber, m.kakaoId + 1).setNumberFormat("@");
  if (m.lastMonth !== -1) sheet.getRange(rowNumber, m.lastMonth + 1).setNumberFormat("@");

  if (m.role !== -1) {
    var roleRule = SpreadsheetApp.newDataValidation()
      .requireValueInList([ROLE_DISPLAY_MASTER, ROLE_DISPLAY_ADMIN], true)
      .setAllowInvalid(true)
      .build();
    sheet.getRange(rowNumber, m.role + 1).setDataValidation(roleRule);
  }
  if (m.plan !== -1) {
    var planList = schema.isSimpleV5
      ? [TIER_LEAD, TIER_STARTER, PLAN_DISPLAY_PRO]
      : [TIER_LEAD, TIER_STARTER, TIER_PRO];
    var tierRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(planList, true)
      .setAllowInvalid(true)
      .build();
    sheet.getRange(rowNumber, m.plan + 1).setDataValidation(tierRule);
  }
  if (m.settingStatus !== -1) {
    var confirmRule = SpreadsheetApp.newDataValidation()
      .requireValueInList([CONFIRM_UNCHECKED, CONFIRM_REQUESTED, CONFIRM_DONE], true)
      .setAllowInvalid(true)
      .build();
    sheet.getRange(rowNumber, m.settingStatus + 1).setDataValidation(confirmRule);
  }
}

/* =========================================================================
 * 0-C. 틀 고정(전화번호 5열까지), 36px 컴팩트 행 서식 & 동적 상세보기 체크박스
 * ========================================================================= */
function applyControlTowerFreeze_(sheet) {
  var result = { frozenRows: 4, frozenColumns: 5 };
  if (!sheet) return result;
  try {
    var schema = getControlSchema_(sheet);
    var headerRow = schema.headerRow;
    var phoneColIdx = (schema.map.phone !== -1) ? (schema.map.phone + 1) : (schema.isSimpleV5 ? 5 : 4);
    if (typeof sheet.setFrozenRows === "function") {
      sheet.setFrozenRows(headerRow);
    }
    if (typeof sheet.setFrozenColumns === "function") {
      sheet.setFrozenColumns(phoneColIdx);
    }
    result.frozenRows = headerRow;
    result.frozenColumns = phoneColIdx;
  } catch (err) {
    Logger.log("[applyControlTowerFreeze_ Warning] " + err);
  }
  return result;
}

function enforceCompactControlTowerRow_(sheet, rowIdx) {
  if (!sheet || !rowIdx || rowIdx < 2) return;
  try {
    var sheetName = (typeof sheet.getName === "function") ? String(sheet.getName() || "").trim() : "";
    var isControlSheet = (sheetName === SHEET_NAME_CONTROL || sheetName === SHEET_NAME_CONTROL_ALT);
    var isHistorySheet = (sheetName === SHEET_NAME_HISTORY);
    var schema = isControlSheet ? getControlSchema_(sheet) : null;
    var fmtCols = isControlSheet
      ? schema.colCount
      : (isHistorySheet ? HISTORY_HEADERS_V25.length : Math.max(1, typeof sheet.getLastColumn === "function" ? sheet.getLastColumn() : 12));
    if (fmtCols < 1) fmtCols = 1;

    var rowRange = sheet.getRange(rowIdx, 1, 1, fmtCols);
    if (SpreadsheetApp.WrapStrategy && typeof rowRange.setWrapStrategy === "function") {
      rowRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    } else if (typeof rowRange.setWrap === "function") {
      rowRange.setWrap(false);
    }
    if (typeof rowRange.setVerticalAlignment === "function") {
      rowRange.setVerticalAlignment("middle");
    }
    if (typeof sheet.setRowHeight === "function") {
      sheet.setRowHeight(rowIdx, CONTROL_ROW_HEIGHT_PX);
    }

    if (isControlSheet && schema && schema.map.detail !== -1) {
      var magCol = schema.map.detail + 1;
      var magCell = sheet.getRange(rowIdx, magCol);
      var hasCheckbox = false;
      try {
        var dv = (typeof magCell.getDataValidation === "function") ? magCell.getDataValidation() : null;
        if (dv && typeof dv.getCriteriaType === "function" && SpreadsheetApp.DataValidationCriteria) {
          hasCheckbox = (dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.CHECKBOX);
        }
      } catch (dvErr) {}

      if (!hasCheckbox && typeof magCell.insertCheckboxes === "function") {
        magCell.insertCheckboxes();
        magCell.setValue(false);
      } else if (magCell.getValue() === "" || magCell.getValue() === null) {
        magCell.setValue(false);
      }
      if (typeof magCell.setHorizontalAlignment === "function") {
        magCell.setHorizontalAlignment("center");
      }
      if (typeof magCell.setVerticalAlignment === "function") {
        magCell.setVerticalAlignment("middle");
      }
    }

    if (isControlSheet && schema && schema.map.sysMeta !== -1 && typeof sheet.hideColumns === "function") {
      try { sheet.hideColumns(schema.map.sysMeta + 1); } catch (eHide) {}
    }
  } catch (err) {
    Logger.log("[enforceCompactControlTowerRow_ Warning] " + err);
  }
}

/* =========================================================================
 * 0-D. 동일 채널 연속 배치 & 마스터(위) -> 관리자(아래) 자동 정렬 + PRO 합산 표기 동기화
 * ========================================================================= */
function sortAndGroupControlTowerRows(sheetOpt) {
  var sheet = sheetOpt || getOrInitControlSheet_();
  if (!sheet) {
    return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
  }

  var schema = getControlSchema_(sheet);
  var hRow = schema.headerRow;
  var lastRow = sheet.getLastRow();
  if (lastRow <= hRow) {
    return { ok: true, sortedRows: 0, groupCount: 0, rowHeight: CONTROL_ROW_HEIGHT_PX };
  }

  // 레거시 V2.3 시트(채널명/역할 컬럼 미존재)인 경우 정렬 건너뛰고 안전 종료
  if (!schema.isSimpleV5 && schema.map.channelName === -1 && schema.map.role === -1) {
    return { ok: true, skippedLegacy: true, sortedRows: 0, groupCount: 0, rowHeight: CONTROL_ROW_HEIGHT_PX };
  }

  var numRows = lastRow - hRow;
  var rawValues = sheet.getRange(hRow + 1, 1, numRows, schema.colCount).getValues();
  var currentMonth = getCurrentYearMonth_();

  var items = [];
  for (var i = 0; i < rawValues.length; i++) {
    var rec = parseControlRow_(rawValues[i], schema, hRow + 1 + i);
    if (rec.isEmpty) continue;
    // Starter 및 무료/가망고객은 역할 '마스터' 강제 고정
    rec.plan = normalizeTier_(rec.plan);
    rec.role = normalizeRole_(rec.role, rec.plan);
    var normCk = normalizeChannelKey_(rec.channelName, rec.channelId);
    rec.channelKey = isUnassignedChannelKey_(normCk) ? "" : normCk;

    var ts = safeTimestampMs_(rec.createdAt);
    var regTs = safeTimestampMs_(rec.registeredAt) || ts;
    items.push({
      rec: rec,
      origIdx: i,
      ts: ts,
      regTs: regTs,
      rolePriority: rolePriority_(rec.role, rec.plan)
    });
  }

  if (items.length === 0) {
    return { ok: true, sortedRows: 0, groupCount: 0, rowHeight: CONTROL_ROW_HEIGHT_PX };
  }

  // PRO 채널별 합산 사용횟수 계산 (채널명 공백 행은 computeChannelUsageMap_ 내부에서 제외)
  var allRecs = [];
  for (var ai = 0; ai < items.length; ai++) allRecs.push(items[ai].rec);
  var chUsageMap = computeChannelUsageMap_(allRecs, currentMonth);

  // 동일 채널 그룹핑 (빈 채널명은 행별 고유 폴백 키 __unassigned_<...>로 독립 취급)
  var groupMap = {};
  var groupList = [];
  for (var j = 0; j < items.length; j++) {
    var it = items[j];
    var ck = it.rec.channelKey;
    var gKey = !isUnassignedChannelKey_(ck)
      ? ("CH::" + ck)
      : buildUnassignedChannelKey_(it.rec, it.origIdx);
    if (!groupMap[gKey]) {
      groupMap[gKey] = {
        key: gKey,
        latestTs: (typeof it.ts === "number" && Number.isFinite(it.ts)) ? it.ts : 0,
        minOrigIdx: it.origIdx,
        items: []
      };
      groupList.push(groupMap[gKey]);
    }
    var grp = groupMap[gKey];
    grp.items.push(it);
    if (typeof it.ts === "number" && Number.isFinite(it.ts) && it.ts > grp.latestTs) {
      grp.latestTs = it.ts;
    }
    if (it.origIdx < grp.minOrigIdx) grp.minOrigIdx = it.origIdx;
  }

  // 1차 정렬: 채널 그룹 간 최신 접수일시 내림차순 (접수일시 공백 행은 0 폴백으로 하단에 원래 등록순 배치)
  groupList.sort(function (a, b) {
    var tsA = (typeof a.latestTs === "number" && Number.isFinite(a.latestTs)) ? a.latestTs : 0;
    var tsB = (typeof b.latestTs === "number" && Number.isFinite(b.latestTs)) ? b.latestTs : 0;
    if (tsB !== tsA) return tsB - tsA;
    return a.minOrigIdx - b.minOrigIdx;
  });

  // 2차 정렬: 동일 채널 그룹 내부 — 마스터(1) -> 관리자(2), 동일 역할 내 등록/접수 순
  var sortedRows = [];
  var sortedItems = [];
  for (var g = 0; g < groupList.length; g++) {
    var gItems = groupList[g].items;
    gItems.sort(function (a, b) {
      if (a.rolePriority !== b.rolePriority) return a.rolePriority - b.rolePriority;
      var regA = (typeof a.regTs === "number" && Number.isFinite(a.regTs)) ? a.regTs : 0;
      var regB = (typeof b.regTs === "number" && Number.isFinite(b.regTs)) ? b.regTs : 0;
      if (regA !== regB) return regA - regB;
      return a.origIdx - b.origIdx;
    });

    for (var k = 0; k < gItems.length; k++) {
      var recObj = gItems[k].rec;
      var effMon = getEffectiveRecordMonthly_(recObj, currentMonth);
      var ckNow = recObj.channelKey;
      var chBucket = (recObj.plan === TIER_PRO && !isUnassignedChannelKey_(ckNow) && chUsageMap[ckNow]) ? chUsageMap[ckNow] : null;
      if (chBucket) {
        recObj.channelMonthlyUsed = chBucket.totalMonthlyUsed;
        recObj.masterMonthlyUsed = chBucket.masterMonthlyUsed;
        recObj.adminMonthlyUsed = chBucket.adminMonthlyUsed;
        recObj.channelMemberCount = chBucket.memberCount;
      } else {
        recObj.channelMonthlyUsed = effMon;
        recObj.masterMonthlyUsed = (recObj.role === ROLE_MASTER) ? effMon : 0;
        recObj.adminMonthlyUsed = (recObj.role === ROLE_ADMIN) ? effMon : 0;
        recObj.channelMemberCount = 1;
      }
      var usageText = formatUsageDisplay_(
        recObj.plan,
        recObj.personalTotalUsed,
        effMon,
        recObj.channelMonthlyUsed,
        recObj.channelMemberCount
      );
      sortedRows.push(serializeControlRow_(recObj, schema, usageText));
      sortedItems.push(recObj);
    }
  }

  // 빈 행이 중간에 있었다면 하단 잔여 행 비우기
  while (sortedRows.length < numRows) {
    var blank = [];
    for (var bc = 0; bc < schema.colCount; bc++) blank.push("");
    sortedRows.push(blank);
  }

  sheet.getRange(hRow + 1, 1, sortedRows.length, schema.colCount).setValues(sortedRows);

  // 정렬 후 행 높이 36px 고정 + CLIP + middle + 체크박스 + 관리자 시각적 배경 구분
  var writtenCount = sortedItems.length;
  if (writtenCount > 0) {
    var dataRange = sheet.getRange(hRow + 1, 1, writtenCount, schema.colCount);
    if (SpreadsheetApp.WrapStrategy && typeof dataRange.setWrapStrategy === "function") {
      dataRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    } else if (typeof dataRange.setWrap === "function") {
      dataRange.setWrap(false);
    }
    if (typeof dataRange.setVerticalAlignment === "function") {
      dataRange.setVerticalAlignment("middle");
    }
    if (typeof sheet.setRowHeights === "function") {
      sheet.setRowHeights(hRow + 1, writtenCount, CONTROL_ROW_HEIGHT_PX);
    } else if (typeof sheet.setRowHeight === "function") {
      for (var r = 0; r < writtenCount; r++) {
        sheet.setRowHeight(hRow + 1 + r, CONTROL_ROW_HEIGHT_PX);
      }
    }

    if (schema.map.detail !== -1) {
      var detailRange = sheet.getRange(hRow + 1, schema.map.detail + 1, writtenCount, 1);
      if (typeof detailRange.insertCheckboxes === "function") {
        detailRange.insertCheckboxes();
      }
      var falses = [];
      for (var fi = 0; fi < writtenCount; fi++) falses.push([false]);
      detailRange.setValues(falses);
      if (typeof detailRange.setHorizontalAlignment === "function") detailRange.setHorizontalAlignment("center");
      if (typeof detailRange.setVerticalAlignment === "function") detailRange.setVerticalAlignment("middle");
    }

    // 관리자 행에 은은한 배경 음영 적용으로 종속 관계 가독성 강화
    try {
      var bgMatrix = [];
      for (var bi = 0; bi < writtenCount; bi++) {
        var bg = (sortedItems[bi].role === ROLE_ADMIN) ? "#F8FAFC" : "#FFFFFF";
        var bgRow = [];
        for (var colI = 0; colI < schema.colCount; colI++) bgRow.push(bg);
        bgMatrix.push(bgRow);
      }
      if (typeof dataRange.setBackgrounds === "function") {
        dataRange.setBackgrounds(bgMatrix);
      }
    } catch (bgErr) {}

    for (var dr = 0; dr < writtenCount; dr++) {
      ensureRowDropdowns_(sheet, hRow + 1 + dr);
    }
  }

  if (schema.map.sysMeta !== -1 && typeof sheet.hideColumns === "function") {
    try { sheet.hideColumns(schema.map.sysMeta + 1); } catch (eH) {}
  }

  return {
    ok: true,
    sheetName: sheet.getName(),
    sortedRows: writtenCount,
    groupCount: groupList.length,
    rowHeight: CONTROL_ROW_HEIGHT_PX
  };
}

/* =========================================================================
 * 0-E. 기존 관제탑 시트 무손실 V5 심플 컬럼 마이그레이션 (2중 안전장치: 자동 백업 + 행 수 검증)
 * ========================================================================= */
function createMigrationBackupTab_(ss, sheet) {
  var backupName = "백업_V23_" + formatDateKst_(new Date(), "yyyyMMdd_HHmm");
  if (!ss || !sheet || typeof sheet.copyTo !== "function") {
    return "";
  }
  try {
    var uniqueName = backupName;
    var suffix = 1;
    while (typeof ss.getSheetByName === "function" && ss.getSheetByName(uniqueName)) {
      uniqueName = backupName + "_" + suffix;
      suffix++;
    }
    var copied = sheet.copyTo(ss);
    if (copied && typeof copied.setName === "function") {
      copied.setName(uniqueName);
    }
    Logger.log("[createMigrationBackupTab_] 자동 백업 탭 생성 완료: " + uniqueName);
    return uniqueName;
  } catch (bkErr) {
    Logger.log("[createMigrationBackupTab_ Warning] " + bkErr);
    return "";
  }
}

function buildFixedV5Schema_(headerRowOpt) {
  var hRow = headerRowOpt || 4;
  return {
    headerRow: hRow,
    headers: CONTROL_HEADERS_V5.slice(),
    map: {
      channelName: 0,
      role: 1,
      realName: 2,
      kakaoNickname: 3,
      phone: 4,
      plan: 5,
      usage: 6,
      settingStatus: 7,
      createdAt: 8,
      detail: 9,
      note: 10,
      sysMeta: 11,
      kakaoId: -1,
      industry: -1,
      totalUsed: -1,
      monthlyUsed: -1,
      lastMonth: -1,
      proposalUrl: -1,
      revisionMemo: -1,
      driveLink: -1,
      fileId: -1,
      statusLog: -1,
      sourcePlatform: -1,
      creditBalance: -1,
      externalMapping: -1
    },
    isSimpleV5: true,
    colCount: CONTROL_TOTAL_COL_COUNT_V5,
    visibleColCount: CONTROL_VISIBLE_COL_COUNT_V5
  };
}

function migrateControlTowerToSimpleV5(sheetOpt) {
  var ss = (sheetOpt && typeof sheetOpt.getParent === "function")
    ? (sheetOpt.getParent() || getControlSpreadsheet_())
    : getControlSpreadsheet_();
  var sheet = sheetOpt || (ss ? findControlSheet_(ss) : null);
  if (!sheet) {
    throw new Error("통합 관제탑 시트(" + SHEET_NAME_CONTROL + ")를 찾을 수 없습니다.");
  }

  // [안전장치 1] 원본 시트를 1셀도 건드리기 전에 백업 탭(백업_V23_YYYYMMDD_HHmm) 즉시 복제
  var backupSheetName = createMigrationBackupTab_(ss, sheet);

  var oldSchema = getControlSchema_(sheet);
  var oldHeaderRow = oldSchema.headerRow;
  var oldLastRow = sheet.getLastRow();
  var beforeCount = 0;
  var oldRecords = [];

  if (oldLastRow > oldHeaderRow) {
    var oldData = sheet.getRange(oldHeaderRow + 1, 1, oldLastRow - oldHeaderRow, oldSchema.colCount).getValues();
    for (var i = 0; i < oldData.length; i++) {
      var rawRow = oldData[i];
      if (!isValidRawControlRow_(rawRow, oldSchema)) continue;
      beforeCount++;

      var rec = parseControlRow_(rawRow, oldSchema, oldHeaderRow + 1 + i);
      rec.isEmpty = false;
      rec.plan = normalizeTier_(rec.plan);
      rec.role = normalizeRole_(rec.role, rec.plan);

      // V2.3에는 채널명 열이 없으므로 파일ID가 있으면 드라이브 JSON에서 채널명/카톡닉네임 안전 복원 시도
      if ((!rec.channelName || !rec.kakaoNickname) && rec.fileId) {
        var restored = tryRestoreChannelMetaFromDrive_(rec.fileId);
        if (!rec.channelName && restored.channelName) {
          rec.channelName = restored.channelName;
        }
        if (!rec.kakaoNickname && restored.kakaoNickname) {
          rec.kakaoNickname = restored.kakaoNickname;
        }
      }

      // 채널명이 비어 있고 업종이 있으며 비고가 비어 있으면 운영자 식별용 [업종: ...] 보조 표기
      if (!rec.channelName && rec.industry && !rec.note) {
        rec.note = "[업종: " + rec.industry + "]";
      }

      var normCk = normalizeChannelKey_(rec.channelName, rec.channelId);
      rec.channelKey = isUnassignedChannelKey_(normCk) ? "" : normCk;
      oldRecords.push(rec);
    }
  }

  // 고정 12열 V5 스키마로 변환 행렬을 원본 수정 전에 메모리에서 먼저 완조립
  var fixedV5Schema = buildFixedV5Schema_(4);
  var totalCols = CONTROL_HEADERS_V5.length; // 12
  var migratedMatrix = [];
  if (oldRecords.length > 0) {
    var currentMonth = getCurrentYearMonth_();
    var chMap = computeChannelUsageMap_(oldRecords, currentMonth);
    for (var r = 0; r < oldRecords.length; r++) {
      var recItem = oldRecords[r];
      var effMon = getEffectiveRecordMonthly_(recItem, currentMonth);
      var ck = recItem.channelKey;
      var bucket = (recItem.plan === TIER_PRO && !isUnassignedChannelKey_(ck) && chMap[ck]) ? chMap[ck] : null;
      if (bucket) {
        recItem.channelMonthlyUsed = bucket.totalMonthlyUsed;
        recItem.masterMonthlyUsed = bucket.masterMonthlyUsed;
        recItem.adminMonthlyUsed = bucket.adminMonthlyUsed;
        recItem.channelMemberCount = bucket.memberCount;
      } else {
        recItem.channelMonthlyUsed = effMon;
        recItem.masterMonthlyUsed = (recItem.role === ROLE_MASTER) ? effMon : 0;
        recItem.adminMonthlyUsed = (recItem.role === ROLE_ADMIN) ? effMon : 0;
        recItem.channelMemberCount = 1;
      }
      var usageText = formatUsageDisplay_(
        recItem.plan,
        recItem.personalTotalUsed,
        effMon,
        recItem.channelMonthlyUsed,
        recItem.channelMemberCount
      );
      migratedMatrix.push(serializeControlRow_(recItem, fixedV5Schema, usageText));
    }
  }

  // [안전장치 2] 변환 전 유효 데이터 행 수(beforeCount) vs 변환 후 기록 예정 행 수(afterCount) 무결성 검증
  var afterCount = migratedMatrix.length;
  if (afterCount !== beforeCount) {
    var abortMsg = "마이그레이션 행 수 무결성 검증 실패로 메인 시트 덮어쓰기를 즉시 중단했습니다. (변환 전: " +
      beforeCount + "행 / 변환 후: " + afterCount + "행" +
      (backupSheetName ? (" · 자동 백업 탭: " + backupSheetName) : "") + ")";
    Logger.log("[migrateControlTowerToSimpleV5 ABORTED] " + abortMsg);
    try {
      if (typeof SpreadsheetApp !== "undefined" && SpreadsheetApp && typeof SpreadsheetApp.getUi === "function") {
        SpreadsheetApp.getUi().alert("⚠️ 마이그레이션 중단 (행 수 불일치)", abortMsg, SpreadsheetApp.getUi().ButtonSet.OK);
      }
    } catch (uiErr) {}
    return {
      ok: false,
      aborted: true,
      reason: "ROW_COUNT_MISMATCH",
      sheetName: sheet.getName(),
      backupSheetName: backupSheetName,
      beforeCount: beforeCount,
      afterCount: afterCount,
      migratedRows: 0,
      error: abortMsg
    };
  }

  // 기존 구 컬럼의 엄격한 데이터 유효성 검사(구 F열 Pro / 구 K열 세팅확정상태 / 구 S열 체크박스)를 쓰기 전에 선제 초기화
  var curMaxCols = (typeof sheet.getMaxColumns === "function") ? sheet.getMaxColumns() : totalCols;
  var curMaxRows = (typeof sheet.getMaxRows === "function") ? Math.max(sheet.getMaxRows(), oldLastRow, 10) : Math.max(oldLastRow, 10);
  try {
    var clearValCols = Math.max(curMaxCols, oldSchema.colCount, totalCols);
    if (typeof sheet.getMaxColumns === "function" && clearValCols > sheet.getMaxColumns()) {
      clearValCols = sheet.getMaxColumns();
    }
    var preClearRange = sheet.getRange(5, 1, Math.max(1, curMaxRows - 4), Math.max(1, clearValCols));
    if (typeof preClearRange.clearDataValidations === "function") {
      preClearRange.clearDataValidations();
    }
  } catch (preClrErr) {
    Logger.log("[migrateControlTowerToSimpleV5 preClearValidations Warning] " + preClrErr);
  }

  if (curMaxCols < totalCols && typeof sheet.insertColumnsAfter === "function") {
    sheet.insertColumnsAfter(curMaxCols, totalCols - curMaxCols);
  }

  // 기존 13열 이후 불필요 구 컬럼(최근사용월/연동플랫폼/외부매핑상태/구 S열 등) 정리
  var currentMaxColsNow = (typeof sheet.getMaxColumns === "function") ? sheet.getMaxColumns() : totalCols;
  if (currentMaxColsNow > totalCols) {
    var deletedExtraCols = false;
    try {
      if (typeof sheet.deleteColumns === "function") {
        sheet.deleteColumns(totalCols + 1, currentMaxColsNow - totalCols);
        deletedExtraCols = true;
      }
    } catch (delColErr) {
      Logger.log("[migrateControlTowerToSimpleV5 deleteColumns Warning] " + delColErr);
    }
    // 병합 셀 등으로 deleteColumns 실패 시에도 구 13열 이후 헤더/내용을 확실히 비워 스키마 충돌 차단
    if (!deletedExtraCols) {
      try {
        var clearRows = Math.max(oldLastRow, 10);
        sheet.getRange(1, totalCols + 1, clearRows, currentMaxColsNow - totalCols).clearContent();
      } catch (clrExtraErr) {
        Logger.log("[migrateControlTowerToSimpleV5 clearExtraCols Warning] " + clrExtraErr);
      }
    }
  }

  // 1~3행 모바일 리모컨 + 4행 V5 심플 11열(+숨김 _SYS_META) 헤더 재구성
  var remoteRows = buildV5RemoteRows_();
  sheet.getRange(1, 1, 3, totalCols).setValues(remoteRows);
  sheet.getRange(1, 1, 1, totalCols)
    .setBackground("#0F172A")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setVerticalAlignment("middle");
  sheet.getRange(2, 1, 1, totalCols)
    .setBackground("#EEF2FF")
    .setFontColor("#1E293B")
    .setFontSize(9)
    .setVerticalAlignment("middle");
  sheet.getRange(3, 1, 1, totalCols)
    .setBackground("#F8FAFC")
    .setFontColor("#475569")
    .setFontSize(9)
    .setVerticalAlignment("middle");

  sheet.getRange(4, 1, 1, totalCols)
    .setValues([CONTROL_HEADERS_V5])
    .setBackground("#182232")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle");

  if (typeof sheet.setRowHeight === "function") {
    sheet.setRowHeight(1, 32);
    sheet.setRowHeight(2, 26);
    sheet.setRowHeight(3, 22);
    sheet.setRowHeight(4, 30);
  }

  // 기존 데이터 행 영역 초기화 후 V5 스키마로 무손실 이관 기록
  var clearEndRow = Math.max(oldLastRow, 4 + migratedMatrix.length);
  if (clearEndRow >= 5) {
    var existingDataSpan = clearEndRow - 4;
    var emptyGrid = [];
    for (var er = 0; er < existingDataSpan; er++) {
      var eRow = [];
      for (var ec = 0; ec < totalCols; ec++) eRow.push("");
      emptyGrid.push(eRow);
    }
    sheet.getRange(5, 1, existingDataSpan, totalCols).setValues(emptyGrid);
  }

  if (migratedMatrix.length > 0) {
    sheet.getRange(5, 1, migratedMatrix.length, totalCols).setValues(migratedMatrix);
  }

  if (typeof SpreadsheetApp !== "undefined" && SpreadsheetApp && typeof SpreadsheetApp.flush === "function") {
    try { SpreadsheetApp.flush(); } catch (flErr) {}
  }

  // 틀 고정(5열 전화번호까지), 드롭다운, 숨김 _SYS_META 적용
  applyV5SheetLayoutAndValidations_(sheet, 5);
  var freezeInfo = applyControlTowerFreeze_(sheet);
  // 채널별 마스터->관리자 자동 정렬 + 36px 행 높이 + 상세보기 체크박스 일괄 적용
  var sortInfo = sortAndGroupControlTowerRows(sheet);

  Logger.log(
    "[migrateControlTowerToSimpleV5] 무손실 이관 완료: " + beforeCount + "행 -> " + migratedMatrix.length +
    "행 (백업탭: " + (backupSheetName || "미생성") + ") / 틀고정 " +
    freezeInfo.frozenRows + "행 " + freezeInfo.frozenColumns + "열 / 그룹 " + (sortInfo.groupCount || 0) + "개"
  );
  return {
    ok: true,
    sheetName: sheet.getName(),
    backupSheetName: backupSheetName,
    beforeCount: beforeCount,
    afterCount: afterCount,
    migratedRows: migratedMatrix.length,
    visibleColumns: CONTROL_VISIBLE_COL_COUNT_V5,
    totalColumns: CONTROL_TOTAL_COL_COUNT_V5,
    frozenRows: freezeInfo.frozenRows,
    frozenColumns: freezeInfo.frozenColumns,
    groupCount: sortInfo.groupCount || 0,
    rowHeight: CONTROL_ROW_HEIGHT_PX
  };
}

function normalizeAllControlTowerRows() {
  var sheet = getOrInitControlSheet_();
  if (!sheet) {
    throw new Error("통합 관제탑 시트(" + SHEET_NAME_CONTROL + ")를 찾을 수 없습니다.");
  }

  var schema = getControlSchema_(sheet);
  var freezeInfo = applyControlTowerFreeze_(sheet);
  var lastRow = sheet.getLastRow();
  var normalizedRows = 0;

  if (lastRow > schema.headerRow) {
    normalizedRows = lastRow - schema.headerRow;
    var dataRange = sheet.getRange(schema.headerRow + 1, 1, normalizedRows, schema.colCount);
    if (SpreadsheetApp.WrapStrategy && typeof dataRange.setWrapStrategy === "function") {
      dataRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    } else if (typeof dataRange.setWrap === "function") {
      dataRange.setWrap(false);
    }
    dataRange.setVerticalAlignment("middle");

    if (typeof sheet.setRowHeights === "function") {
      sheet.setRowHeights(schema.headerRow + 1, normalizedRows, CONTROL_ROW_HEIGHT_PX);
    } else {
      for (var r = schema.headerRow + 1; r <= lastRow; r++) {
        sheet.setRowHeight(r, CONTROL_ROW_HEIGHT_PX);
      }
    }

    if (schema.map.detail !== -1) {
      var magCol = schema.map.detail + 1;
      var magRange = sheet.getRange(schema.headerRow + 1, magCol, normalizedRows, 1);
      if (typeof magRange.insertCheckboxes === "function") {
        magRange.insertCheckboxes();
      }
      var falseVals = [];
      for (var i = 0; i < normalizedRows; i++) {
        falseVals.push([false]);
      }
      magRange.setValues(falseVals);
      magRange.setHorizontalAlignment("center");
      magRange.setVerticalAlignment("middle");
      if (typeof sheet.setColumnWidth === "function") {
        sheet.setColumnWidth(magCol, CONTROL_MAGNIFIER_COL_WIDTH);
      }
    }

    if (schema.map.sysMeta !== -1 && typeof sheet.hideColumns === "function") {
      try { sheet.hideColumns(schema.map.sysMeta + 1); } catch (hErr) {}
    }
  }

  // 보조 탭 [캠페인접수이력]도 동일하게 36px · CLIP 통일
  var historyNormalized = 0;
  try {
    var ss = getControlSpreadsheet_();
    var hSheet = ss ? ss.getSheetByName(SHEET_NAME_HISTORY) : null;
    if (hSheet && hSheet.getLastRow() >= 2) {
      historyNormalized = hSheet.getLastRow() - 1;
      var hRange = hSheet.getRange(2, 1, historyNormalized, HISTORY_HEADERS_V25.length);
      if (SpreadsheetApp.WrapStrategy && typeof hRange.setWrapStrategy === "function") {
        hRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
      } else if (typeof hRange.setWrap === "function") {
        hRange.setWrap(false);
      }
      hRange.setVerticalAlignment("middle");
      if (typeof hSheet.setRowHeights === "function") {
        hSheet.setRowHeights(2, historyNormalized, CONTROL_ROW_HEIGHT_PX);
      } else {
        for (var hr = 2; hr <= hSheet.getLastRow(); hr++) {
          hSheet.setRowHeight(hr, CONTROL_ROW_HEIGHT_PX);
        }
      }
    }
  } catch (hErr2) {
    Logger.log("[normalizeAllControlTowerRows History Warning] " + hErr2);
  }

  Logger.log(
    "[normalizeAllControlTowerRows] 완료: 관제탑 " + normalizedRows + "행 / 접수이력 " + historyNormalized +
    "행 (높이 36px · CLIP · 틀고정 " + freezeInfo.frozenRows + "행 " + freezeInfo.frozenColumns + "열)"
  );
  return {
    ok: true,
    sheetName: sheet.getName(),
    normalizedRows: normalizedRows,
    historyNormalizedRows: historyNormalized,
    frozenRows: freezeInfo.frozenRows,
    frozenColumns: freezeInfo.frozenColumns
  };
}

/* =========================================================================
 * doGet(e) — 조종석 직결 조회 / 유료 전용 목록 / 제안서 안전 로드 / 헬스체크
 * ========================================================================= */
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = String(params.action || "ping").trim();

    if (action === "ping") {
      return jsonResponse_({
        ok: true,
        service: "Gomawartalk Backend_Proxy",
        version: "V4.6-0",
        defaultModel: DEFAULT_GEMINI_MODEL,
        currentMonth: getCurrentYearMonth_(),
        webhookConfigured: !!getGoogleChatWebhookUrl_(),
        circuitBreaker: getCircuitBreakerStatus_(),
        timestamp: new Date().toISOString()
      });
    }

    if (action === "checkQuota" || action === "check_quota") {
      return jsonResponse_(handleCheckQuota_(params));
    }

    if (action === "billing_stats" || action === "get_billing_stats") {
      return jsonResponse_(getBillingStatsResponse_());
    }

    if (action === "circuit_status") {
      return jsonResponse_({ ok: true, circuitBreaker: getCircuitBreakerStatus_() });
    }

    if (action === "list_paid") {
      return jsonResponse_(listPaidCampaigns_());
    }

    if (action === "list") {
      var paidOnly = String(params.paidOnly || "").trim().toLowerCase();
      if (paidOnly === "1" || paidOnly === "true") {
        return jsonResponse_(listPaidCampaigns_());
      }
      return jsonResponse_(listCampaignFiles_());
    }

    if (action === "load") {
      var fileId = String(params.fileId || "").trim();
      if (!fileId) {
        return jsonResponse_({ ok: false, error: "fileId 파라미터가 필요합니다." });
      }
      var file = DriveApp.getFileById(fileId);
      var raw = file.getBlob().getDataAsString("UTF-8");
      return ContentService.createTextOutput(raw).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "load_proposal") {
      var propFileId = String(params.fileId || "").trim();
      if (!propFileId) {
        return jsonResponse_({ ok: false, error: "fileId 파라미터가 필요합니다." });
      }
      return jsonResponse_(handleLoadProposal_(propFileId));
    }

    return jsonResponse_({ ok: false, error: "지원하지 않는 GET action입니다: " + action });
  } catch (err) {
    Logger.log("[doGet ERROR] " + err);
    return jsonResponse_({ ok: false, error: String(err.message || err) });
  }
}

/* =========================================================================
 * doPost(e) — 카카오싱크 인증·횟수검증 / AI 프록시 / 캠페인 접수 / 무인 확정 폼
 * ========================================================================= */
function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    var body = JSON.parse(rawBody);
    var action = String(body.action || "").trim();

    if (action === "verifyUserAndQuota" || action === "verify_user_and_quota" || action === "kakao_auth") {
      return jsonResponse_(verifyUserAndQuota(body));
    }

    if (action === "checkQuota" || action === "check_quota") {
      return jsonResponse_(handleCheckQuota_(body));
    }

    if (action === "verifyPartner") {
      return jsonResponse_(handleVerifyPartner_(body));
    }

    if (action === "chat") {
      return jsonResponse_(handleChatProxy_(body));
    }

    if (action === "generate_image") {
      return jsonResponse_(handleGenerateImageProxy_(body));
    }

    if (action === "pinpoint_edit") {
      return jsonResponse_(handlePinpointEdit_(body));
    }

    if (action === "submit_campaign" || action === "save_intake") {
      return jsonResponse_(handleSubmitCampaign_(body));
    }

    if (action === "confirm_proposal") {
      return jsonResponse_(handleConfirmProposal_(body));
    }

    if (action === "report_issue") {
      return jsonResponse_(handleReportIssue_(body));
    }

    if (action === "lookup_partner") {
      return jsonResponse_(handleLookupPartner_(body));
    }

    if (action === "billing_stats" || action === "get_billing_stats") {
      return jsonResponse_(getBillingStatsResponse_());
    }

    if (action === "set_billing_config" || action === "update_billing_config") {
      return jsonResponse_(handleUpdateBillingConfig_(body));
    }

    if (action === "log_blocked_free_visitor") {
      return jsonResponse_(handleLogBlockedFreeVisitor_(body));
    }

    if (action === "record_client_image_usage") {
      return jsonResponse_(handleRecordClientImageUsage_(body));
    }

    return jsonResponse_({ ok: false, error: "지원하지 않는 POST action입니다: " + action });
  } catch (err) {
    Logger.log("[doPost ERROR] " + err);
    return jsonResponse_({ ok: false, error: String(err.message || err) });
  }
}

/* =========================================================================
 * 1. 카카오싱크(Kakao Sync) 인증 & 등급별 횟수 서버단 강제 검증
 * ========================================================================= */
function exchangeKakaoCodeForToken_(authCode, redirectUri) {
  var restApiKey = getProp_("KAKAO_REST_API_KEY", "");
  if (!restApiKey) {
    throw new Error("스크립트 속성에 KAKAO_REST_API_KEY가 설정되지 않았습니다.");
  }
  var resolvedRedirect = String(redirectUri || "").trim() || getProp_("KAKAO_REDIRECT_URI", "");
  if (!resolvedRedirect) {
    throw new Error("카카오싱크 인가 코드 교환에 필요한 redirectUri가 없습니다.");
  }

  var formPayload = {
    grant_type: "authorization_code",
    client_id: restApiKey,
    redirect_uri: resolvedRedirect,
    code: String(authCode || "").trim()
  };
  var clientSecret = getProp_("KAKAO_CLIENT_SECRET", "");
  if (clientSecret) {
    formPayload.client_secret = clientSecret;
  }

  var res = UrlFetchApp.fetch("https://kauth.kakao.com/oauth/token", {
    method: "post",
    contentType: "application/x-www-form-urlencoded; charset=UTF-8",
    payload: formPayload,
    muteHttpExceptions: true
  });

  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code !== 200) {
    throw new Error("카카오 토큰 교환 실패 (HTTP " + code + "): " + text.slice(0, 200));
  }
  var parsed = JSON.parse(text);
  if (!parsed.access_token) {
    throw new Error("카카오 응답에 access_token이 없습니다.");
  }
  return String(parsed.access_token);
}

function fetchKakaoProfileByAccessToken_(accessToken) {
  var token = String(accessToken || "").trim();
  if (!token) {
    throw new Error("카카오 accessToken이 비어 있습니다.");
  }
  var res = UrlFetchApp.fetch("https://kapi.kakao.com/v2/user/me", {
    method: "get",
    headers: {
      Authorization: "Bearer " + token
    },
    muteHttpExceptions: true
  });

  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code !== 200) {
    throw new Error("카카오 사용자 정보 조회 실패 (HTTP " + code + "): " + text.slice(0, 200));
  }

  var data = JSON.parse(text);
  var account = data.kakao_account || {};
  var profile = account.profile || {};
  var props = data.properties || {};

  var kakaoUserId = String(data.id || "").trim();
  if (!kakaoUserId) {
    throw new Error("카카오 사용자 고유 ID(kakao_user_id)를 확인할 수 없습니다.");
  }

  var kakaoNickname = String(profile.nickname || props.nickname || "").trim();
  var realName = String(account.name || kakaoNickname || "").trim() || "고객님";
  var phone = normalizePhone_(account.phone_number || "");
  var email = String(account.email || "").trim().toLowerCase();

  return {
    kakao_user_id: kakaoUserId,
    name: realName,
    kakaoNickname: kakaoNickname,
    kakao_nickname: kakaoNickname,
    phone: phone,
    email: email
  };
}

function lookupLegacyApprovedTier_(phone, email) {
  try {
    var ss = getControlSpreadsheet_();
    if (!ss) return null;
    var sheet = ss.getSheetByName(SHEET_NAME_APPROVED_PARTNERS);
    if (!sheet) return null;
    var rows = sheet.getDataRange().getValues();
    var normPhone = normalizePhone_(phone || "");
    var normEmail = String(email || "").trim().toLowerCase();

    for (var i = 1; i < rows.length; i++) {
      var rPhone = normalizePhone_(rows[i][2] || "");
      var rEmail = String(rows[i][3] || "").trim().toLowerCase();
      var rStatus = String(rows[i][4] || "").trim().toUpperCase();
      var isApproved = (rStatus === "Y" || rStatus === "승인" || rStatus === "APPROVED" || rStatus === "O");
      if (!isApproved) continue;
      if ((normPhone && rPhone && normPhone === rPhone) || (normEmail && rEmail && normEmail === rEmail)) {
        var planCol = rows[i].length > 5 ? normalizeTier_(rows[i][5]) : TIER_STARTER;
        return (planCol === TIER_PRO) ? TIER_PRO : TIER_STARTER;
      }
    }
  } catch (err) {
    Logger.log("[lookupLegacyApprovedTier_ Warning] " + err);
  }
  return null;
}

function evaluateQuota_(tier, totalUsed, storedMonthlyUsed, lastUsedMonth, currentMonth, channelInfoOpt) {
  var normTier = normalizeTier_(tier);
  var normTotal = parseInt(totalUsed, 10);
  if (isNaN(normTotal) || normTotal < 0) normTotal = 0;

  var normStoredMonthly = parseInt(storedMonthlyUsed, 10);
  if (isNaN(normStoredMonthly) || normStoredMonthly < 0) normStoredMonthly = 0;

  var normLastMonth = normalizeYearMonth_(lastUsedMonth);
  var monthResetApplied = (normLastMonth !== "" && normLastMonth !== currentMonth);
  var effectiveMonthly = (normLastMonth === currentMonth) ? normStoredMonthly : 0;

  var chInfo = (channelInfoOpt && typeof channelInfoOpt === "object") ? channelInfoOpt : null;
  var isChannelShared = !!(normTier === TIER_PRO && chInfo && chInfo.channelKey && !isUnassignedChannelKey_(chInfo.channelKey));
  var role = normalizeRole_(chInfo && chInfo.role, normTier);

  var limit = QUOTA_LIMIT_LEAD_TOTAL;
  var used = normTotal;
  var quotaType = "TOTAL";
  var allowed = false;
  var remaining = 0;
  var blockMessage = "";
  var ctaType = "";

  if (normTier === TIER_PRO) {
    limit = QUOTA_LIMIT_PRO_MONTHLY;
    var channelUsed = isChannelShared
      ? Math.max(0, parseInt(chInfo.channelMonthlyUsed, 10) || 0)
      : effectiveMonthly;
    var masterUsed = isChannelShared
      ? Math.max(0, parseInt(chInfo.masterMonthlyUsed, 10) || 0)
      : (role === ROLE_MASTER ? effectiveMonthly : 0);
    var adminUsed = isChannelShared
      ? Math.max(0, parseInt(chInfo.adminMonthlyUsed, 10) || 0)
      : (role === ROLE_ADMIN ? effectiveMonthly : 0);

    used = channelUsed;
    quotaType = "MONTHLY";
    allowed = (channelUsed < limit);
    remaining = Math.max(0, limit - channelUsed);
    if (!allowed) {
      if (isChannelShared) {
        var chTitle = chInfo.channelName ? ("[" + chInfo.channelName + "] ") : "";
        blockMessage = "이번 달(" + currentMonth + ") " + chTitle + "PRO 채널 합산 제작 한도(마스터 " + masterUsed + "회 + 관리자 " + adminUsed + "회 / 총 " + limit + "회)를 모두 사용하셨습니다. 다음 달 1일에 이용 횟수가 자동으로 초기화됩니다.";
      } else {
        blockMessage = "이번 달(" + currentMonth + ") Pro 플랜 제작 한도(월 " + limit + "회)를 모두 사용하셨습니다. 다음 달 1일에 이용 횟수가 자동으로 초기화됩니다.";
      }
      ctaType = "WAIT_NEXT_MONTH";
    }

    return {
      tier: normTier,
      role: role,
      channelName: (chInfo && chInfo.channelName) || "",
      channelKey: (chInfo && chInfo.channelKey) || "",
      isChannelShared: isChannelShared,
      quotaType: quotaType,
      limit: limit,
      used: used,
      remaining: remaining,
      allowed: allowed,
      totalUsed: normTotal,
      monthlyUsed: channelUsed,
      personalUsed: effectiveMonthly,
      channelUsed: channelUsed,
      masterUsed: masterUsed,
      adminUsed: adminUsed,
      channelMemberCount: (chInfo && chInfo.memberCount) ? chInfo.memberCount : 1,
      lastUsedMonth: normLastMonth || currentMonth,
      currentMonth: currentMonth,
      monthResetApplied: monthResetApplied,
      message: allowed ? "이용 가능합니다." : blockMessage,
      ctaType: ctaType
    };
  } else if (normTier === TIER_STARTER) {
    limit = QUOTA_LIMIT_STARTER_MONTHLY;
    used = effectiveMonthly;
    quotaType = "MONTHLY";
    allowed = (effectiveMonthly < limit);
    remaining = Math.max(0, limit - effectiveMonthly);
    if (!allowed) {
      blockMessage = "이번 달(" + currentMonth + ") Starter 플랜 제작 한도(월 " + limit + "회)를 모두 사용하셨습니다. Pro 플랜(월 10회 · 영업일 1일 패스트트랙)으로 업그레이드하거나 다음 달 1일에 이용해 주세요.";
      ctaType = "UPGRADE_TO_PRO";
    }
  } else {
    limit = QUOTA_LIMIT_LEAD_TOTAL;
    used = normTotal;
    quotaType = "TOTAL";
    allowed = (normTotal < limit);
    remaining = Math.max(0, limit - normTotal);
    if (!allowed) {
      blockMessage = "가망고객 무료 캠페인 설계 체험(누적 " + limit + "회)을 모두 사용하셨습니다. 고마워톡 Starter 또는 Pro 플랜을 도입하시면 매월 전문가 세팅을 이용하실 수 있습니다.";
      ctaType = "UPGRADE_FROM_LEAD";
    }
  }

  return {
    tier: normTier,
    role: ROLE_MASTER,
    channelName: (chInfo && chInfo.channelName) || "",
    channelKey: (chInfo && chInfo.channelKey) || "",
    isChannelShared: false,
    quotaType: quotaType,
    limit: limit,
    used: used,
    remaining: remaining,
    allowed: allowed,
    totalUsed: normTotal,
    monthlyUsed: effectiveMonthly,
    personalUsed: used,
    channelUsed: used,
    masterUsed: used,
    adminUsed: 0,
    channelMemberCount: 1,
    lastUsedMonth: normLastMonth || currentMonth,
    currentMonth: currentMonth,
    monthResetApplied: monthResetApplied,
    message: allowed ? "이용 가능합니다." : blockMessage,
    ctaType: ctaType
  };
}

function isValidPhoneForMatch_(normPhone) {
  var p = normalizePhone_(normPhone || "");
  if (!p || p.length < 9) return false;
  if (p === "01000000000" || p === "00000000000" || /^0+$/.test(p)) return false;
  return true;
}

function getOrCreateHistorySheet_() {
  var ss = getControlSpreadsheet_();
  if (!ss) return null;
  var sheet = ss.getSheetByName(SHEET_NAME_HISTORY);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME_HISTORY);
    var colCount = HISTORY_HEADERS_V25.length; // 12
    if (sheet.getMaxColumns && sheet.getMaxColumns() < colCount) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), colCount - sheet.getMaxColumns());
    }
    sheet.getRange(1, 1, 1, colCount)
      .setValues([HISTORY_HEADERS_V25])
      .setBackground("#182232")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold")
      .setHorizontalAlignment("center")
      .setVerticalAlignment("middle");
    if (sheet.setFrozenRows) sheet.setFrozenRows(1);
    var widths = [155, 130, 95, 125, 95, 70, 140, 220, 220, 200, 125, 250];
    for (var i = 0; i < widths.length; i++) {
      if (sheet.setColumnWidth) sheet.setColumnWidth(i + 1, widths[i]);
    }
  }
  return sheet;
}

function appendCampaignHistoryRow_(entry) {
  try {
    var hSheet = getOrCreateHistorySheet_();
    if (!hSheet) return -1;
    var rowNum = Math.max(2, hSheet.getLastRow() + 1);
    var rowVals = [
      String(entry.createdAt || getNowDisplay_()),
      String(entry.kakaoUserId || ""),
      String(entry.realName || ""),
      String(entry.phone || ""),
      normalizeTier_(entry.tier),
      Number(entry.round) || 1,
      String(entry.industry || ""),
      String(entry.proposalUrl || ""),
      String(entry.driveLink || ""),
      String(entry.fileId || ""),
      String(entry.confirmStatus || CONFIRM_UNCHECKED),
      String(entry.revisionMemo || "")
    ];
    hSheet.getRange(rowNum, 1, 1, HISTORY_HEADERS_V25.length).setValues([rowVals]);
    try {
      hSheet.getRange(rowNum, HCOL_KAKAO_ID + 1).setNumberFormat("@");
      hSheet.getRange(rowNum, HCOL_PHONE + 1).setNumberFormat("@");
    } catch (fmtErr) {}
    enforceCompactControlTowerRow_(hSheet, rowNum);
    return rowNum;
  } catch (err) {
    Logger.log("[appendCampaignHistoryRow_ Warning] " + err);
    return -1;
  }
}

/* =========================================================================
 * 기존 중복 행 자동 병합 정리 (1인 1행 Strict Upsert 보증 — 헤더 동적 매핑)
 *  - 동일 kakao_user_id (또는 유효 전화번호) 중복 행만 병합 (같은 채널 다른 사람은 유지!)
 * ========================================================================= */
function deduplicateControlTowerRows_(sheet, headerRow) {
  var result = { mergedGroups: 0, deletedRows: 0 };
  if (!sheet) return result;
  try {
    var schema = getControlSchema_(sheet, headerRow);
    var loaded = readAllControlRecords_(sheet, schema);
    var records = loaded.records;
    if (records.length <= 1) return result;

    var groups = [];
    var uidToGroup = {};
    var phoneToGroup = {};

    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      var rUid = String(rec.kakaoId || "").trim();
      var rPhone = normalizePhone_(rec.phone || "");
      var hasValidPhone = isValidPhoneForMatch_(rPhone);
      if (!rUid && !hasValidPhone) continue;

      var gIdx = -1;
      if (rUid && uidToGroup.hasOwnProperty(rUid)) {
        gIdx = uidToGroup[rUid];
      } else if (hasValidPhone && phoneToGroup.hasOwnProperty(rPhone)) {
        gIdx = phoneToGroup[rPhone];
      }

      if (gIdx === -1) {
        gIdx = groups.length;
        groups.push({ items: [] });
      }
      groups[gIdx].items.push(rec);
      if (rUid) uidToGroup[rUid] = gIdx;
      if (hasValidPhone) phoneToGroup[rPhone] = gIdx;
    }

    var rowsToDelete = [];

    for (var g = 0; g < groups.length; g++) {
      var items = groups[g].items;
      if (items.length <= 1) continue;

      result.mergedGroups++;
      var keepRec = items[0];
      var latestRec = items[items.length - 1];
      var merged = JSON.parse(JSON.stringify(latestRec));

      var bestTier = TIER_LEAD;
      var bestRole = ROLE_MASTER;
      var hasExplicitAdmin = false;
      var hasExplicitMaster = false;
      var maxTotal = 0;
      var latestMonth = "";
      var latestMonthly = 0;
      var distinctFiles = {};
      var distinctFileCount = 0;
      var bestUid = "";
      var bestName = "";
      var bestNick = "";
      var bestPhone = "";
      var bestChannel = "";
      var bestChannelId = "";
      var bestIndustry = "";
      var bestProposalUrl = "";
      var bestDriveLink = "";
      var bestFileId = "";
      var bestNote = "";
      var combinedLogs = [];

      for (var k = 0; k < items.length; k++) {
        var r = items[k];
        if (r.kakaoId && (!bestUid || r.kakaoId.indexOf("LEGACY_") !== 0)) bestUid = r.kakaoId;
        if (r.realName && r.realName !== "고객님" && r.realName !== "대표님") bestName = r.realName;
        else if (r.realName && !bestName) bestName = r.realName;
        if (r.kakaoNickname) bestNick = r.kakaoNickname;
        if (isValidPhoneForMatch_(r.phone)) bestPhone = r.phone;
        else if (r.phone && !bestPhone) bestPhone = r.phone;
        if (r.channelName) bestChannel = r.channelName;
        if (r.channelId) bestChannelId = r.channelId;
        if (r.industry) bestIndustry = r.industry;
        if (r.note) bestNote = r.note;
        if (tierRank_(r.plan) > tierRank_(bestTier)) bestTier = r.plan;
        if (r.role === ROLE_ADMIN) hasExplicitAdmin = true;
        if (r.role === ROLE_MASTER) hasExplicitMaster = true;
        if (r.personalTotalUsed > maxTotal) maxTotal = r.personalTotalUsed;
        if (r.fileId && !distinctFiles[r.fileId]) {
          distinctFiles[r.fileId] = true;
          distinctFileCount++;
        }
        if (r.fileId) {
          bestFileId = r.fileId;
          if (r.proposalUrl) bestProposalUrl = r.proposalUrl;
          if (r.driveLink) bestDriveLink = r.driveLink;
        }
        var mon = r.activeMonth || normalizeYearMonth_(r.createdAt);
        if (!latestMonth || mon > latestMonth) {
          latestMonth = mon;
          latestMonthly = r.personalMonthlyUsed;
        } else if (mon === latestMonth && r.personalMonthlyUsed > latestMonthly) {
          latestMonthly = r.personalMonthlyUsed;
        }
        if (r.statusLog) combinedLogs.push(r.statusLog);
      }

      bestRole = normalizeRole_(hasExplicitMaster ? ROLE_MASTER : (hasExplicitAdmin ? ROLE_ADMIN : ROLE_MASTER), bestTier);
      var accurateTotal = Math.max(maxTotal, distinctFileCount);
      var accurateMonthly = Math.min(accurateTotal, Math.max(latestMonthly, (latestMonth === getCurrentYearMonth_() && distinctFileCount > 0 && latestMonthly === 0) ? 1 : latestMonthly));

      merged.kakaoId = bestUid || merged.kakaoId;
      merged.realName = bestName || merged.realName;
      merged.kakaoNickname = bestNick || merged.kakaoNickname;
      merged.phone = bestPhone || merged.phone;
      merged.channelName = bestChannel || merged.channelName;
      merged.channelId = bestChannelId || merged.channelId;
      merged.channelKey = normalizeChannelKey_(merged.channelName, merged.channelId);
      merged.industry = bestIndustry || merged.industry;
      merged.plan = bestTier;
      merged.role = bestRole;
      merged.personalTotalUsed = accurateTotal;
      merged.personalMonthlyUsed = accurateMonthly;
      merged.activeMonth = latestMonth || getCurrentYearMonth_();
      merged.proposalUrl = bestProposalUrl || merged.proposalUrl;
      merged.driveLink = bestDriveLink || merged.driveLink;
      merged.fileId = bestFileId || merged.fileId;
      merged.note = bestNote || merged.note;

      var mergedLogText = combinedLogs.join("\n");
      if (mergedLogText.length > 1700) {
        mergedLogText = mergedLogText.slice(mergedLogText.length - 1700);
      }
      merged.statusLog = appendLogEntry_(
        mergedLogText,
        "자동정리: 동일인 중복 행 " + items.length + "건 1인1행 병합 완료 (플랜:" + bestTier + " / 누적:" + accurateTotal + "회)"
      );

      var serialized = serializeControlRow_(merged, schema);
      sheet.getRange(keepRec.rowNum, 1, 1, schema.colCount).setValues([serialized]);
      ensureRowDropdowns_(sheet, keepRec.rowNum);
      enforceCompactControlTowerRow_(sheet, keepRec.rowNum);

      for (var d = 1; d < items.length; d++) {
        rowsToDelete.push(items[d].rowNum);
      }
    }

    rowsToDelete.sort(function (a, b) { return b - a; });
    for (var delIdx = 0; delIdx < rowsToDelete.length; delIdx++) {
      if (typeof sheet.deleteRow === "function") {
        sheet.deleteRow(rowsToDelete[delIdx]);
        result.deletedRows++;
      }
    }
  } catch (err) {
    Logger.log("[deduplicateControlTowerRows_ Warning] " + err);
  }
  return result;
}

function findUserRowsInControlSheet_(sheet, headerRow, kakaoUserId, normPhone) {
  var result = {
    matchedIndices: [],
    latestRowNumber: -1,
    openEmptyFileRowNumber: -1,
    bestTier: TIER_LEAD,
    bestRole: ROLE_MASTER,
    maxTotalUsed: 0,
    latestMonthlyUsed: 0,
    latestLastMonth: "",
    latestRecord: null,
    allRecords: [],
    schema: null
  };

  if (!sheet) return result;
  var schema = getControlSchema_(sheet, headerRow);
  var loaded = readAllControlRecords_(sheet, schema);
  result.schema = schema;
  result.allRecords = loaded.records;

  var targetUid = String(kakaoUserId || "").trim();
  var targetPhone = normalizePhone_(normPhone || "");
  var targetPhoneValid = isValidPhoneForMatch_(targetPhone);

  for (var i = 0; i < loaded.records.length; i++) {
    var rec = loaded.records[i];
    var uidMatch = (targetUid !== "" && rec.kakaoId !== "" && rec.kakaoId === targetUid);
    var phoneMatch = (targetPhoneValid && isValidPhoneForMatch_(rec.phone) && rec.phone === targetPhone);
    if (!uidMatch && !phoneMatch) continue;

    result.matchedIndices.push(rec.rowNum);
    result.latestRowNumber = rec.rowNum;
    result.latestRecord = rec;

    if (!rec.fileId && result.openEmptyFileRowNumber === -1) {
      result.openEmptyFileRowNumber = rec.rowNum;
    }
    if (tierRank_(rec.plan) > tierRank_(result.bestTier)) {
      result.bestTier = rec.plan;
    }
    result.bestRole = normalizeRole_(rec.role, result.bestTier);

    if (rec.personalTotalUsed > result.maxTotalUsed) {
      result.maxTotalUsed = rec.personalTotalUsed;
    }

    var rMonth = normalizeYearMonth_(rec.createdAt) || normalizeYearMonth_(rec.activeMonth);
    var rMonthly = rec.personalMonthlyUsed;
    if (!result.latestLastMonth || rMonth > result.latestLastMonth) {
      result.latestLastMonth = rMonth;
      result.latestMonthlyUsed = rMonthly;
    } else if (rMonth === result.latestLastMonth && rMonthly > result.latestMonthlyUsed) {
      result.latestMonthlyUsed = rMonthly;
    }
  }

  return result;
}

function resolveChannelAndRoleForUser_(allRecords, currentRec, reqChannelName, reqChannelId, reqRole, currentTier, kakaoUserId, normPhone) {
  var channelName = cellToCleanString_(reqChannelName || (currentRec && currentRec.channelName) || "");
  var channelId = cellToCleanString_(reqChannelId || (currentRec && currentRec.channelId) || "");
  var normKey = normalizeChannelKey_(channelName, channelId);
  var hasAssignedChannel = !isUnassignedChannelKey_(normKey);
  var channelKey = hasAssignedChannel ? normKey : "";
  var tier = normalizeTier_(currentTier);
  var role = normalizeRole_(reqRole || (currentRec && currentRec.role) || ROLE_MASTER, tier);

  // 채널명이 비어 있는 행은 공용 채널 그룹 매칭에서 완전 제외 (타 파트너와 PRO 쿼터 공유·관리자 강제전환 차단)
  if (hasAssignedChannel) {
    var hasProInChannel = (tier === TIER_PRO);
    var hasOtherMaster = false;
    var existingChannelName = channelName;

    for (var i = 0; i < allRecords.length; i++) {
      var r = allRecords[i];
      var rCk = normalizeChannelKey_(r.channelName, r.channelId);
      if (isUnassignedChannelKey_(rCk)) continue;
      if (!isSameChannel_(rCk, r.channelId, channelKey, channelId)) continue;
      if (!existingChannelName && r.channelName) existingChannelName = r.channelName;
      if (normalizeTier_(r.plan) === TIER_PRO) hasProInChannel = true;

      var isSameUser = (
        (kakaoUserId && r.kakaoId && r.kakaoId === kakaoUserId) ||
        (isValidPhoneForMatch_(normPhone) && isValidPhoneForMatch_(r.phone) && r.phone === normPhone)
      );
      if (!isSameUser && normalizeRole_(r.role, r.plan) === ROLE_MASTER) {
        hasOtherMaster = true;
      }
    }

    if (hasProInChannel) {
      // 이미 마스터가 존재하는 PRO 채널에 다른 카카오 계정으로 합류하면 PRO 관리자 자동 매핑
      tier = TIER_PRO;
      if (hasOtherMaster && !(currentRec && normalizeRole_(currentRec.role, tier) === ROLE_MASTER && !reqRole)) {
        role = ROLE_ADMIN;
      } else if (reqRole) {
        role = normalizeRole_(reqRole, tier);
      } else if (currentRec) {
        role = normalizeRole_(currentRec.role, tier);
      } else {
        role = ROLE_MASTER;
      }
      channelName = existingChannelName || channelName;
    } else {
      role = ROLE_MASTER;
    }
  } else {
    role = normalizeRole_(reqRole || (currentRec && currentRec.role) || ROLE_MASTER, tier);
  }

  return {
    tier: tier,
    role: role,
    channelName: channelName,
    channelId: channelId,
    channelKey: channelKey
  };
}

/**
 * 카카오싱크 인증 & PRO 채널 합산 쿼터 서버단 강제 검증 엔트리포인트
 */
function verifyUserAndQuota(body) {
  var req = body || {};
  var currentMonth = getCurrentYearMonth_();

  // 1) 기존 로컬 테스트용 localhost / file:// / ?admin=1 프리패스 우회 유지
  if (isLocalOrAdminBypass_(req)) {
    var adminName = String(req.name || req.owner_name || "관리자(로컬테스트)").trim();
    var adminNick = String(req.kakaoNickname || req.kakao_nickname || req.nickname || adminName).trim();
    var adminPhone = normalizePhone_(req.phone || "01000000000");
    var adminUid = "ADMIN_LOCAL_TEST";
    var adminCb = getCircuitBreakerStatus_();
    return {
      ok: true,
      verified: true,
      isAdminBypass: true,
      allowed: true,
      circuitBlocked: false,
      vipFastLane: !!adminCb.tripped,
      circuitBreaker: adminCb,
      userToken: signUserToken_(adminUid, adminName, adminPhone, adminNick),
      user: {
        kakao_user_id: adminUid,
        name: adminName,
        kakaoNickname: adminNick,
        kakao_nickname: adminNick,
        role: ROLE_MASTER,
        channelName: String(req.channelName || req.channel_name || "").trim(),
        phone: adminPhone,
        email: ""
      },
      quota: {
        tier: TIER_PRO,
        role: ROLE_MASTER,
        isChannelShared: false,
        quotaType: "MONTHLY",
        limit: 999,
        used: 0,
        remaining: 999,
        allowed: true,
        totalUsed: 0,
        monthlyUsed: 0,
        personalUsed: 0,
        channelUsed: 0,
        masterUsed: 0,
        adminUsed: 0,
        lastUsedMonth: currentMonth,
        currentMonth: currentMonth,
        monthResetApplied: false,
        message: "관리자/로컬 테스트 프리패스로 인증되었습니다.",
        ctaType: ""
      }
    };
  }

  // 2) 카카오싱크 인가 코드 / 액세스 토큰 / 서명 세션 토큰에서 사용자 신원 확보
  var profile = null;
  if (req.code) {
    var exchangedToken = exchangeKakaoCodeForToken_(req.code, req.redirectUri);
    profile = fetchKakaoProfileByAccessToken_(exchangedToken);
  } else if (req.accessToken) {
    profile = fetchKakaoProfileByAccessToken_(req.accessToken);
  } else if (req.userToken) {
    var decoded = verifyUserToken_(req.userToken);
    if (!decoded || !decoded.uid) {
      return {
        ok: false,
        verified: false,
        allowed: false,
        error: "세션 토큰이 유효하지 않습니다. 카카오싱크로 다시 로그인해 주세요."
      };
    }
    var tokenNick = String(decoded.nick || req.kakaoNickname || req.kakao_nickname || req.nickname || "").trim();
    profile = {
      kakao_user_id: String(decoded.uid),
      name: String(decoded.name || "고객님"),
      kakaoNickname: tokenNick,
      kakao_nickname: tokenNick,
      phone: normalizePhone_(decoded.phone || ""),
      email: ""
    };
  } else {
    return {
      ok: false,
      verified: false,
      allowed: false,
      error: "카카오싱크 인증 정보(code 또는 accessToken)가 필요합니다."
    };
  }

  var reqNick = String(req.kakaoNickname || req.kakao_nickname || req.nickname || "").trim();
  if (!profile.kakaoNickname && reqNick) {
    profile.kakaoNickname = reqNick;
    profile.kakao_nickname = reqNick;
  }

  // 3) 통합 관제탑 시트 조회/자동 기록, PRO 역할 매칭, 채널 합산 쿼터 검증 및 마스터->관리자 정렬
  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(10000);
  try {
    var sheet = getOrInitControlSheet_();
    if (!sheet) {
      return {
        ok: false,
        verified: false,
        allowed: false,
        error: "통합 관제탑 구글 시트가 연결되지 않았습니다. SPREADSHEET_ID를 확인해 주세요."
      };
    }

    var headerRow = detectControlHeaderRow_(sheet);
    deduplicateControlTowerRows_(sheet, headerRow);
    var lookup = findUserRowsInControlSheet_(sheet, headerRow, profile.kakao_user_id, profile.phone);
    var schema = lookup.schema || getControlSchema_(sheet, headerRow);
    var nowShort = getShortNowDisplay_();
    var reqChannelName = String(req.channelName || req.channel_name || req.businessName || "").trim();
    var reqChannelId = String(req.channelId || req.channel_id || "").trim();
    var reqRole = String(req.role || "").trim();

    var tier = TIER_LEAD;
    var role = ROLE_MASTER;
    var channelName = reqChannelName;
    var channelId = reqChannelId;
    var channelKey = normalizeChannelKey_(channelName, channelId);
    var totalUsed = 0;
    var monthlyUsed = 0;
    var lastMonth = currentMonth;

    if (lookup.matchedIndices.length === 0) {
      var legacyTier = lookupLegacyApprovedTier_(profile.phone, profile.email);
      var baseTier = legacyTier || (req.plan || req.tier ? normalizeTier_(req.plan || req.tier) : TIER_LEAD);
      var resolvedNew = resolveChannelAndRoleForUser_(
        lookup.allRecords, null, reqChannelName, reqChannelId, reqRole, baseTier, profile.kakao_user_id, profile.phone
      );
      tier = resolvedNew.tier;
      role = resolvedNew.role;
      channelName = resolvedNew.channelName;
      channelId = resolvedNew.channelId;
      channelKey = resolvedNew.channelKey;

      var newRowNum = Math.max(headerRow + 1, sheet.getLastRow() + 1);
      var newRec = {
        rowNum: newRowNum,
        channelName: channelName,
        channelId: channelId,
        channelKey: channelKey,
        role: role,
        realName: profile.name,
        kakaoNickname: profile.kakaoNickname || "",
        phone: profile.phone,
        plan: tier,
        personalTotalUsed: 0,
        personalMonthlyUsed: 0,
        activeMonth: currentMonth,
        settingStatus: CONFIRM_UNCHECKED,
        createdAt: nowShort,
        registeredAt: nowShort,
        note: "",
        kakaoId: profile.kakao_user_id,
        industry: String(req.industry || "").trim(),
        fileId: "",
        driveLink: "",
        proposalUrl: "",
        revisionMemo: "",
        campaignSummary: "",
        appliedQuestions: "",
        appliedTags: "",
        partnerRequest: "",
        statusLog: appendLogEntry_("", "카카오싱크 최초 인증 (" + formatPlanDisplay_(tier) + " · " + role + (profile.kakaoNickname ? (" · 닉네임:" + profile.kakaoNickname) : "") + ")"),
        circuitBreaker: "",
        billingMeta: {}
      };
      var initRowArr = serializeControlRow_(newRec, schema);
      sheet.getRange(newRowNum, 1, 1, schema.colCount).setValues([initRowArr]);
      ensureRowDropdowns_(sheet, newRowNum);
      enforceCompactControlTowerRow_(sheet, newRowNum);
    } else {
      var targetRec = lookup.latestRecord;
      var targetRowNum = lookup.latestRowNumber;
      var resolvedExist = resolveChannelAndRoleForUser_(
        lookup.allRecords, targetRec, reqChannelName, reqChannelId, reqRole, lookup.bestTier, profile.kakao_user_id, profile.phone
      );
      tier = resolvedExist.tier;
      role = resolvedExist.role;
      channelName = resolvedExist.channelName;
      channelId = resolvedExist.channelId;
      channelKey = resolvedExist.channelKey;

      totalUsed = lookup.maxTotalUsed;
      lastMonth = lookup.latestLastMonth || normalizeYearMonth_(targetRec.createdAt) || currentMonth;
      monthlyUsed = (lastMonth === currentMonth) ? lookup.latestMonthlyUsed : 0;

      // 실명/카톡닉네임/전화번호/kakaoId/채널/역할 보강 & 월 변경 시 당월사용횟수 0 자동 리셋
      var updatedRec = JSON.parse(JSON.stringify(targetRec));
      if (!updatedRec.kakaoId && profile.kakao_user_id) updatedRec.kakaoId = profile.kakao_user_id;
      if (profile.name && (!updatedRec.realName || updatedRec.realName === "고객님" || updatedRec.realName === "대표님")) {
        updatedRec.realName = profile.name;
      }
      if (profile.kakaoNickname) {
        updatedRec.kakaoNickname = profile.kakaoNickname;
      } else if (updatedRec.kakaoNickname) {
        profile.kakaoNickname = updatedRec.kakaoNickname;
      }
      if (profile.phone && !isValidPhoneForMatch_(updatedRec.phone)) {
        updatedRec.phone = profile.phone;
      }
      if (channelName) updatedRec.channelName = channelName;
      if (channelId) updatedRec.channelId = channelId;
      updatedRec.channelKey = channelKey;
      updatedRec.plan = tier;
      updatedRec.role = role;
      if (lastMonth !== currentMonth && isPaidTier_(tier)) {
        updatedRec.personalMonthlyUsed = 0;
        updatedRec.activeMonth = currentMonth;
        monthlyUsed = 0;
      }

      var updatedRowArr = serializeControlRow_(updatedRec, schema);
      sheet.getRange(targetRowNum, 1, 1, schema.colCount).setValues([updatedRowArr]);
      ensureRowDropdowns_(sheet, targetRowNum);
      enforceCompactControlTowerRow_(sheet, targetRowNum);
    }

    // 동일 채널 연속 배치 & 마스터(위) -> 관리자(아래) 자동 정렬 + PRO 합산 사용횟수 갱신
    if (schema.isSimpleV5) {
      sortAndGroupControlTowerRows(sheet);
    }

    // 최신 시트 기준 PRO 채널 합산 사용량 재산출
    var refreshedLoaded = readAllControlRecords_(sheet, schema);
    var chUsageMap = computeChannelUsageMap_(refreshedLoaded.records, currentMonth);
    var chBucket = (tier === TIER_PRO && channelKey && chUsageMap[channelKey]) ? chUsageMap[channelKey] : null;
    var channelQuotaCtx = {
      role: role,
      channelName: channelName,
      channelKey: channelKey,
      channelMonthlyUsed: chBucket ? chBucket.totalMonthlyUsed : monthlyUsed,
      masterMonthlyUsed: chBucket ? chBucket.masterMonthlyUsed : (role === ROLE_MASTER ? monthlyUsed : 0),
      adminMonthlyUsed: chBucket ? chBucket.adminMonthlyUsed : (role === ROLE_ADMIN ? monthlyUsed : 0),
      memberCount: chBucket ? chBucket.memberCount : 1
    };

    var quota = evaluateQuota_(tier, totalUsed, monthlyUsed, lastMonth, currentMonth, channelQuotaCtx);
    var userToken = signUserToken_(profile.kakao_user_id, profile.name, profile.phone, profile.kakaoNickname);
    var cbStatus = getCircuitBreakerStatus_();
    var isPaid = isPaidTier_(tier);
    var isCircuitBlocked = !!(cbStatus && cbStatus.tripped && !isPaid);
    var isVipFastLane = !!(cbStatus && cbStatus.tripped && isPaid);
    var dailyKeys = buildNormalizedDailyKeys_(profile.kakao_user_id, req.deviceId || req.device_id, profile.phone, profile.email);
    var dailyFreeChat = isPaid
      ? { allowed: true, used: 0, limit: DAILY_FREE_CHAT_LIMIT, remaining: 999, exhausted: false, date: getCurrentDateKey_() }
      : checkAndConsumeDailyFreeChat_(dailyKeys, false);
    var isDailyFreeExhausted = !isPaid && !dailyFreeChat.allowed;

    if (isCircuitBlocked) {
      incrementBlockedFreeVisitor_();
      cbStatus = getCircuitBreakerStatus_();
    }

    return {
      ok: true,
      verified: true,
      isAdminBypass: false,
      allowed: isCircuitBlocked ? false : quota.allowed,
      circuitBlocked: isCircuitBlocked,
      vipFastLane: isVipFastLane,
      circuitBreaker: cbStatus,
      dailyFreeChat: dailyFreeChat,
      dailyFreeLimitReached: isDailyFreeExhausted,
      userToken: userToken,
      user: {
        kakao_user_id: profile.kakao_user_id,
        name: profile.name,
        kakaoNickname: profile.kakaoNickname || "",
        kakao_nickname: profile.kakaoNickname || "",
        role: role,
        channelName: channelName,
        businessName: channelName,
        channelKey: channelKey,
        phone: profile.phone,
        email: profile.email
      },
      quota: quota
    };
  } finally {
    if (locked) {
      lock.releaseLock();
    }
  }
}

/* =========================================================================
 * 2. V2.2 하위 호환: [승인파트너명단] 시트 선인증 게이트
 * ========================================================================= */
function handleVerifyPartner_(body) {
  var normPhone = normalizePhone_(body.phone || "");
  var normEmail = String(body.email || "").trim().toLowerCase();
  var nickname = String(body.nickname || "").trim();

  var ss = getControlSpreadsheet_();
  if (!ss) {
    return {
      verified: false,
      message: "관제탑 구글 시트가 연결되지 않았습니다. 관리자에게 SPREADSHEET_ID 설정을 요청해 주세요."
    };
  }

  var sheet = ss.getSheetByName(SHEET_NAME_APPROVED_PARTNERS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME_APPROVED_PARTNERS);
    sheet.appendRow(["상호명", "대표자명", "전화번호", "이메일", "승인상태"]);
  }

  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var rBizName = String(rows[i][0] || "").trim();
    var rOwnerName = String(rows[i][1] || "").trim();
    var rPhone = normalizePhone_(rows[i][2] || "");
    var rEmail = String(rows[i][3] || "").trim().toLowerCase();
    var rStatus = String(rows[i][4] || "").trim().toUpperCase();

    var isApproved = (rStatus === "Y" || rStatus === "승인" || rStatus === "APPROVED" || rStatus === "O");
    if (!isApproved) continue;

    var phoneMatch = (normPhone !== "" && rPhone !== "" && normPhone === rPhone);
    var emailMatch = (normEmail !== "" && rEmail !== "" && normEmail === rEmail);

    if (phoneMatch || emailMatch) {
      var tokenRaw = (rPhone || rEmail) + "|" + rBizName + "|" + Utilities.formatDate(new Date(), "Asia/Seoul", "yyyyMMdd");
      var token = Utilities.base64EncodeWebSafe(tokenRaw);
      return {
        verified: true,
        partnerToken: token,
        partnerInfo: {
          businessName: rBizName || (nickname ? nickname + " 채널" : "고마워톡 파트너"),
          ownerName: rOwnerName || nickname || "대표님",
          phone: rPhone || normPhone,
          email: rEmail || normEmail
        }
      };
    }
  }

  return {
    verified: false,
    message: "사전 승인된 고마워톡 파트너 전용 서비스입니다. 담당자에게 파트너 등록을 요청해 주세요."
  };
}

/* =========================================================================
 * 3. 드라이브 [파트너접수함] 폴더 확보 & 파일 목록 조회 (전체 / 유료 전용)
 * ========================================================================= */
function getOrCreateIntakeFolder_() {
  var folderId = getProp_("DRIVE_FOLDER_ID", "");
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (e) {
      Logger.log("[DRIVE_FOLDER_ID 조회 실패, 기본 폴더 탐색] " + e);
    }
  }
  var iter = DriveApp.getFoldersByName(FOLDER_NAME_DEFAULT);
  if (iter.hasNext()) {
    return iter.next();
  }
  return DriveApp.createFolder(FOLDER_NAME_DEFAULT);
}

function listCampaignFiles_() {
  var folder = getOrCreateIntakeFolder_();
  var files = folder.getFiles();
  var list = [];
  while (files.hasNext()) {
    var f = files.next();
    var name = f.getName();
    if (name.slice(-5).toLowerCase() !== ".json") continue;
    var created = f.getDateCreated();
    list.push({
      id: f.getId(),
      fileId: f.getId(),
      name: name,
      createdTime: Utilities.formatDate(created, "Asia/Seoul", "yyyy-MM-dd HH:mm"),
      ts: created.getTime()
    });
  }
  list.sort(function (a, b) { return b.ts - a.ts; });
  return {
    ok: true,
    paidOnly: false,
    folderName: folder.getName(),
    files: list.slice(0, 50)
  };
}

/**
 * doGet(action=list_paid) 및 doGet(action=list&paidOnly=1)
 * 조종석(LandingBuilder.html) 전용: 시트에서 등급이 Starter 또는 Pro인 유료 고객 행만 필터링하여
 * 고객1회수정메모, 세팅확정상태, 등급 등과 함께 반환
 */
function listPaidCampaigns_() {
  var sheet = getOrInitControlSheet_();
  if (!sheet) {
    return {
      ok: false,
      paidOnly: true,
      error: "통합 관제탑 시트를 찾을 수 없습니다.",
      files: []
    };
  }

  var headerRow = detectControlHeaderRow_(sheet);
  deduplicateControlTowerRows_(sheet, headerRow);
  var loaded = readAllControlRecords_(sheet, getControlSchema_(sheet, headerRow));
  var records = loaded.records;
  if (records.length === 0) {
    return {
      ok: true,
      paidOnly: true,
      count: 0,
      files: []
    };
  }

  // 드라이브 파일명/생성시각 매핑을 1회 패스로 구축 (N+1 조회 방지)
  var fileMetaMap = {};
  try {
    var folder = getOrCreateIntakeFolder_();
    var iter = folder.getFiles();
    while (iter.hasNext()) {
      var f = iter.next();
      var fId = f.getId();
      fileMetaMap[fId] = {
        name: f.getName(),
        ts: f.getDateCreated().getTime(),
        createdTime: Utilities.formatDate(f.getDateCreated(), "Asia/Seoul", "yyyy-MM-dd HH:mm")
      };
    }
  } catch (driveErr) {
    Logger.log("[listPaidCampaigns_ Drive Map Warning] " + driveErr);
  }

  var currentMonth = getCurrentYearMonth_();
  var chUsageMap = computeChannelUsageMap_(records, currentMonth);
  var paidList = [];

  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    var tier = normalizeTier_(rec.plan);
    if (!isPaidTier_(tier)) continue;

    var fileId = String(rec.fileId || "").trim();
    if (!fileId) continue;

    var fMeta = fileMetaMap[fileId] || null;
    var realName = String(rec.realName || "").trim();
    var channelName = String(rec.channelName || "").trim();
    var industry = String(rec.industry || "").trim();
    var createdDisplay = formatCellTimestamp_(rec.createdAt) || (fMeta ? fMeta.createdTime : "");
    var labelBase = channelName || realName || "파트너";
    var fallbackName = "[" + formatPlanDisplay_(tier) + "] " + labelBase + (industry ? ("_" + industry) : "") + ".json";
    var tsVal = fMeta ? fMeta.ts : (parseTimestampMs_(createdDisplay) || (i + 1));

    var chBucket = (tier === TIER_PRO && rec.channelKey && chUsageMap[rec.channelKey]) ? chUsageMap[rec.channelKey] : null;
    var effMon = getEffectiveRecordMonthly_(rec, currentMonth);

    paidList.push({
      id: fileId,
      fileId: fileId,
      name: fMeta ? fMeta.name : fallbackName,
      createdTime: createdDisplay,
      ts: tsVal,
      tier: tier,
      role: normalizeRole_(rec.role, tier),
      channelName: channelName,
      channelKey: rec.channelKey || "",
      ownerName: realName,
      kakaoNickname: rec.kakaoNickname || "",
      phone: normalizePhone_(rec.phone || ""),
      industry: industry,
      totalUsed: rec.personalTotalUsed,
      monthlyUsed: effMon,
      channelMonthlyUsed: chBucket ? chBucket.totalMonthlyUsed : effMon,
      masterMonthlyUsed: chBucket ? chBucket.masterMonthlyUsed : effMon,
      adminMonthlyUsed: chBucket ? chBucket.adminMonthlyUsed : 0,
      lastUsedMonth: normalizeYearMonth_(createdDisplay) || rec.activeMonth || "",
      proposalUrl: rec.proposalUrl || buildProposalUrl_(fileId),
      confirmStatus: rec.settingStatus || CONFIRM_UNCHECKED,
      revisionMemo: rec.revisionMemo || "",
      note: rec.note || "",
      driveLink: rec.driveLink || ("https://drive.google.com/file/d/" + fileId + "/view"),
      statusLog: rec.statusLog || "",
      sheetRow: rec.rowNum
    });
  }

  paidList.sort(function (a, b) { return b.ts - a.ts; });

  return {
    ok: true,
    paidOnly: true,
    count: paidList.length,
    files: paidList.slice(0, 100)
  };
}

/* =========================================================================
 * 4. Proposal.html 전용 안전 로드 (doGet?action=load_proposal&fileId=...)
 *    드라이브 JSON에서 고객 전화번호/이메일/식별자 등 민감 개인정보 제거 후 반환
 * ========================================================================= */
function sanitizeProposalCampaignJson_(campaignObj) {
  var cloned = JSON.parse(JSON.stringify(campaignObj || {}));
  var piiKeys = [
    "phone", "phone_number", "phoneNumber", "mobile", "tel", "contact",
    "email", "kakao_user_id", "kakaoUserId", "userToken", "partnerToken"
  ];

  for (var i = 0; i < piiKeys.length; i++) {
    var k = piiKeys[i];
    if (cloned.hasOwnProperty(k)) {
      delete cloned[k];
    }
    if (cloned.partner_info && cloned.partner_info.hasOwnProperty(k)) {
      delete cloned.partner_info[k];
    }
    if (cloned.meta && cloned.meta.hasOwnProperty(k)) {
      delete cloned.meta[k];
    }
    if (cloned.auth && cloned.auth.hasOwnProperty(k)) {
      delete cloned.auth[k];
    }
  }

  if (cloned.auth) {
    delete cloned.auth;
  }

  return cloned;
}

function handleLoadProposal_(fileId) {
  var file = DriveApp.getFileById(fileId);
  var rawText = file.getBlob().getDataAsString("UTF-8");
  var parsed = JSON.parse(rawText);
  var sanitized = sanitizeProposalCampaignJson_(parsed);

  var parsedPartner = (parsed && parsed.partner_info) ? parsed.partner_info : {};
  var parsedTier = parsedPartner.tier ? normalizeTier_(parsedPartner.tier) : TIER_LEAD;
  var lookupKakaoId = String(parsedPartner.kakao_user_id || (parsed && parsed.kakao_user_id) || "").trim();
  var lookupPhone = normalizePhone_(parsedPartner.phone || (parsed && parsed.phone) || "");

  // 시트에서 비민감 제안서 상태 메타데이터 보강 (헤더 동적 탐색 + _SYS_META 기반 실시간 liveTier 연동)
  var liveTier = parsedTier;
  var foundLiveControlTier = false;
  var foundControlByFileId = false;

  var proposalMeta = {
    fileId: fileId,
    tier: liveTier,
    liveTier: liveTier,
    confirmStatus: CONFIRM_UNCHECKED,
    hasRevisionMemo: false,
    createdAt: Utilities.formatDate(file.getDateCreated(), "Asia/Seoul", "yyyy-MM-dd HH:mm")
  };

  try {
    var sheet = getOrInitControlSheet_();
    var headerRow = 4;
    if (sheet) {
      headerRow = detectControlHeaderRow_(sheet);
      var loaded = readAllControlRecords_(sheet, getControlSchema_(sheet, headerRow));
      for (var i = 0; i < loaded.records.length; i++) {
        var rec = loaded.records[i];
        if (String(rec.fileId || "").trim() === fileId) {
          foundControlByFileId = true;
          foundLiveControlTier = true;
          liveTier = normalizeTier_(rec.plan);
          proposalMeta.tier = liveTier;
          proposalMeta.liveTier = liveTier;
          proposalMeta.confirmStatus = String(rec.settingStatus || CONFIRM_UNCHECKED).trim();
          proposalMeta.hasRevisionMemo = (String(rec.revisionMemo || "").trim() !== "");
          proposalMeta.createdAt = formatCellTimestamp_(rec.createdAt) || proposalMeta.createdAt;
          if (!lookupKakaoId) lookupKakaoId = String(rec.kakaoId || "").trim();
          if (!lookupPhone) lookupPhone = normalizePhone_(rec.phone || "");
          break;
        }
      }
    }

    // 메인 관제탑에 없는 이전 회차 fileId인 경우 [캠페인접수이력] 보조 탭에서 접수 상태/소유자 조회
    if (!foundControlByFileId) {
      var hSheetMeta = getControlSpreadsheet_() ? getControlSpreadsheet_().getSheetByName(SHEET_NAME_HISTORY) : null;
      if (hSheetMeta && hSheetMeta.getLastRow() > 1) {
        var hRows = hSheetMeta.getRange(2, 1, hSheetMeta.getLastRow() - 1, HISTORY_HEADERS_V25.length).getValues();
        for (var hi = hRows.length - 1; hi >= 0; hi--) {
          if (String(hRows[hi][HCOL_FILE_ID] || "").trim() === fileId) {
            proposalMeta.tier = normalizeTier_(hRows[hi][HCOL_TIER]);
            proposalMeta.liveTier = proposalMeta.tier;
            liveTier = proposalMeta.tier;
            proposalMeta.confirmStatus = String(hRows[hi][HCOL_CONFIRM_STATUS] || CONFIRM_UNCHECKED).trim();
            proposalMeta.hasRevisionMemo = (String(hRows[hi][HCOL_REVISION_MEMO] || "").trim() !== "");
            proposalMeta.createdAt = formatCellTimestamp_(hRows[hi][HCOL_CREATED_AT]) || proposalMeta.createdAt;
            if (!lookupKakaoId) lookupKakaoId = String(hRows[hi][HCOL_KAKAO_ID] || "").trim();
            if (!lookupPhone) lookupPhone = normalizePhone_(hRows[hi][HCOL_PHONE] || "");
            break;
          }
        }
      }
    }

    // 이전 회차 fileId이거나 직접 fileId 매칭이 없더라도, 파트너캠페인관제탑 동일인 행의 실시간 플랜(liveTier) 최우선 적용
    if (sheet && !foundLiveControlTier && (lookupKakaoId || lookupPhone)) {
      var ownerLookup = findUserRowsInControlSheet_(sheet, headerRow, lookupKakaoId, lookupPhone);
      if (ownerLookup && ownerLookup.matchedIndices && ownerLookup.matchedIndices.length > 0) {
        liveTier = normalizeTier_(ownerLookup.bestTier);
        foundLiveControlTier = true;
        proposalMeta.tier = liveTier;
        proposalMeta.liveTier = liveTier;
      }
    }
  } catch (metaErr) {
    Logger.log("[handleLoadProposal_ Meta Warning] " + metaErr);
  }

  return {
    ok: true,
    fileId: fileId,
    liveTier: liveTier,
    campaign: sanitized,
    proposalMeta: proposalMeta
  };
}

function extractCampaignBusinessMeta_(payload) {
  var p = payload || {};
  var meta = p.meta || {};
  var partner = p.partner_info || {};
  var tab1 = p.tab1_basic_settings || {};
  var tab2 = p.tab2_application_form || {};
  var questions = [];
  var tags = [];

  if (tab2 && Array.isArray(tab2.questions)) {
    for (var qi = 0; qi < tab2.questions.length; qi++) {
      var q = tab2.questions[qi] || {};
      var qTitle = String(q.question || q.title || q.label || "").trim();
      if (qTitle) questions.push(qTitle);
      if (Array.isArray(q.options)) {
        for (var oi = 0; oi < q.options.length; oi++) {
          var opt = q.options[oi];
          var tagVal = (typeof opt === "object" && opt) ? String(opt.tag || opt.label || "").trim() : String(opt || "").trim();
          if (tagVal && tags.indexOf(tagVal) === -1) tags.push(tagVal);
        }
      }
    }
  }

  var summaryParts = [];
  if (tab1.admin_title || tab1.title) summaryParts.push(String(tab1.admin_title || tab1.title).trim());
  if (meta.concept_summary || meta.campaign_concept) summaryParts.push(String(meta.concept_summary || meta.campaign_concept).trim());
  else if (partner.flow_title) summaryParts.push(String(partner.flow_title).trim());

  var requestParts = [];
  if (Array.isArray(meta.pinned_consult_notes) && meta.pinned_consult_notes.length > 0) {
    requestParts.push(meta.pinned_consult_notes.join(" / "));
  }
  if (meta.partner_memo) requestParts.push(String(meta.partner_memo).trim());

  return {
    campaignSummary: summaryParts.join(" · ").slice(0, 300),
    appliedQuestions: questions.slice(0, 5).join(" | ").slice(0, 300),
    appliedTags: tags.slice(0, 10).join(", ").slice(0, 300),
    partnerRequest: requestParts.join(" / ").slice(0, 400)
  };
}

/* =========================================================================
 * 5. 캠페인 접수 처리: PRO 채널 합산 10회 강제 검증 -> 드라이브 저장 -> 시트 기록 & 정렬 -> 알림
 * ========================================================================= */
function handleSubmitCampaign_(body) {
  var req = body || {};
  var payload = req.payload ? req.payload : req;
  var partner = payload.partner_info || {};
  var meta = payload.meta || {};
  var authInfo = req.auth || payload.auth || {};

  var isAdminBypass = isLocalOrAdminBypass_(req) || isLocalOrAdminBypass_(payload) || isLocalOrAdminBypass_(authInfo);

  // 서명 토큰 또는 전달 필드에서 사용자 식별자 해석
  var kakaoUserId = String(req.kakao_user_id || authInfo.kakao_user_id || partner.kakao_user_id || "").trim();
  var ownerName = String(req.name || authInfo.name || partner.owner_name || "파트너님").trim();
  var kakaoNickname = String(req.kakaoNickname || req.kakao_nickname || authInfo.kakaoNickname || authInfo.kakao_nickname || partner.kakao_nickname || partner.kakaoNickname || "").trim();
  var normPhone = normalizePhone_(req.phone || authInfo.phone || partner.phone || "");
  var reqChannelName = String(req.channelName || req.channel_name || partner.channel_name || meta.brand_name || "").trim();
  var reqChannelId = String(req.channelId || req.channel_id || partner.channel_id || partner.channel_id_num || "").trim();
  var reqRole = String(req.role || authInfo.role || partner.role || "").trim();

  if (req.userToken || authInfo.userToken) {
    var decoded = verifyUserToken_(req.userToken || authInfo.userToken);
    if (decoded) {
      if (decoded.uid) kakaoUserId = String(decoded.uid);
      if (decoded.name && (!ownerName || ownerName === "대표님" || ownerName === "파트너님")) ownerName = String(decoded.name);
      if (decoded.phone && !normPhone) normPhone = normalizePhone_(decoded.phone);
      if (decoded.nick && !kakaoNickname) kakaoNickname = String(decoded.nick);
      if (kakaoUserId === "ADMIN_LOCAL_TEST") {
        isAdminBypass = true;
      }
    }
  }

  if (!kakaoUserId && isAdminBypass) {
    kakaoUserId = "ADMIN_LOCAL_TEST";
  }

  var now = new Date();
  var tsFile = Utilities.formatDate(now, "Asia/Seoul", "yyyyMMdd_HHmmss");
  var tsShort = Utilities.formatDate(now, "Asia/Seoul", "yyyy-MM-dd HH:mm");
  var tsDisplay = Utilities.formatDate(now, "Asia/Seoul", "yyyy-MM-dd HH:mm:ss");
  var currentMonth = getCurrentYearMonth_();

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(10000);
  var savedFile = null;
  var fileName = "";
  var proposalUrl = "";
  var driveUrl = "";
  var userTier = TIER_LEAD;
  var userRole = ROLE_MASTER;
  var resolvedChannelName = reqChannelName;
  var resolvedChannelKey = normalizeChannelKey_(reqChannelName, reqChannelId);
  var updatedQuota = null;
  var writeRowNum = -1;

  try {
    var sheet = getOrInitControlSheet_();
    var headerRow = sheet ? detectControlHeaderRow_(sheet) : 4;
    if (sheet) {
      deduplicateControlTowerRows_(sheet, headerRow);
    }
    var lookup = (sheet && (kakaoUserId || normPhone))
      ? findUserRowsInControlSheet_(sheet, headerRow, kakaoUserId, normPhone)
      : null;
    var schema = (lookup && lookup.schema) || (sheet ? getControlSchema_(sheet, headerRow) : null);
    var allRecords = (lookup && lookup.allRecords) ? lookup.allRecords : (sheet ? readAllControlRecords_(sheet, schema).records : []);
    var existingRec = (lookup && lookup.latestRecord) ? lookup.latestRecord : null;

    var currentTotalUsed = lookup ? lookup.maxTotalUsed : 0;
    var currentMonthlyUsed = lookup ? lookup.latestMonthlyUsed : 0;
    var lastUsedMonth = lookup ? lookup.latestLastMonth : "";

    var baseTier = TIER_LEAD;
    if (lookup && lookup.matchedIndices.length > 0) {
      baseTier = lookup.bestTier;
    } else if (isAdminBypass) {
      baseTier = TIER_PRO;
    } else {
      var legacyTier = lookupLegacyApprovedTier_(normPhone, partner.email || "");
      baseTier = legacyTier || (req.plan || req.tier ? normalizeTier_(req.plan || req.tier) : TIER_LEAD);
    }

    var resolvedCh = resolveChannelAndRoleForUser_(
      allRecords, existingRec, reqChannelName, reqChannelId, reqRole, baseTier, kakaoUserId, normPhone
    );
    userTier = resolvedCh.tier;
    userRole = resolvedCh.role;
    resolvedChannelName = resolvedCh.channelName;
    resolvedChannelKey = resolvedCh.channelKey;

    var chUsageBefore = computeChannelUsageMap_(allRecords, currentMonth);
    var chBucketBefore = (userTier === TIER_PRO && resolvedChannelKey && chUsageBefore[resolvedChannelKey])
      ? chUsageBefore[resolvedChannelKey]
      : null;
    var effPrevPersonalMonthly = (normalizeYearMonth_(lastUsedMonth) === currentMonth) ? currentMonthlyUsed : 0;
    var preChannelCtx = {
      role: userRole,
      channelName: resolvedChannelName,
      channelKey: resolvedChannelKey,
      channelMonthlyUsed: chBucketBefore ? chBucketBefore.totalMonthlyUsed : effPrevPersonalMonthly,
      masterMonthlyUsed: chBucketBefore ? chBucketBefore.masterMonthlyUsed : (userRole === ROLE_MASTER ? effPrevPersonalMonthly : 0),
      adminMonthlyUsed: chBucketBefore ? chBucketBefore.adminMonthlyUsed : (userRole === ROLE_ADMIN ? effPrevPersonalMonthly : 0),
      memberCount: chBucketBefore ? chBucketBefore.memberCount : 1
    };

    // (1) 서버단 등급·PRO 채널 합산 횟수 강제 검증 (관리자 로컬 프리패스 제외)
    if (!isAdminBypass) {
      var preQuota = evaluateQuota_(userTier, currentTotalUsed, currentMonthlyUsed, lastUsedMonth, currentMonth, preChannelCtx);
      if (!preQuota.allowed) {
        return {
          ok: false,
          quotaExceeded: true,
          tier: preQuota.tier,
          role: userRole,
          channelName: resolvedChannelName,
          quota: preQuota,
          error: preQuota.message,
          ctaType: preQuota.ctaType
        };
      }
    }

    // (2) 구글 드라이브 [파트너접수함]에 .json 파일 저장 (구글 시트 50,000자 셀 한계 우회)
    var chName = String(resolvedChannelName || partner.channel_name || "미지정채널").replace(/[\\\/:*?"<>|\s]+/g, "_");
    var safeOwner = String(ownerName || "파트너님").replace(/[\\\/:*?"<>|\s]+/g, "_");
    fileName = tsFile + "_" + chName + "_" + safeOwner + ".json";

    var folder = getOrCreateIntakeFolder_();
    var jsonStr = JSON.stringify(payload, null, 2);
    savedFile = folder.createFile(fileName, jsonStr, MimeType.PLAIN_TEXT);
    var fileId = savedFile.getId();
    driveUrl = savedFile.getUrl();
    proposalUrl = buildProposalUrl_(fileId);

    // (3) 횟수 차감 및 V5 통합 관제탑 기록 + 채널별 마스터->관리자 자동 정렬
    var nextTotalUsed = currentTotalUsed + 1;
    var nextMonthlyUsed = effPrevPersonalMonthly + 1;
    var industryDisplay = String(
      partner.sub_industry || partner.industry_label || partner.industry_code || ""
    ).trim();
    var bizMeta = extractCampaignBusinessMeta_(payload);

    var resolvedUid = kakaoUserId || ("LEGACY_" + (normPhone || tsFile));
    var resolvedName = ownerName;
    var resolvedPhone = normPhone || String(partner.phone || "");
    var resolvedNick = kakaoNickname || (existingRec ? existingRec.kakaoNickname : "");

    if (sheet && schema) {
      try {
        var targetRec = existingRec ? JSON.parse(JSON.stringify(existingRec)) : {
          rowNum: -1,
          channelName: "",
          channelId: "",
          channelKey: "",
          role: ROLE_MASTER,
          realName: "",
          kakaoNickname: "",
          phone: "",
          plan: TIER_LEAD,
          personalTotalUsed: 0,
          personalMonthlyUsed: 0,
          activeMonth: currentMonth,
          settingStatus: CONFIRM_UNCHECKED,
          createdAt: tsShort,
          registeredAt: tsShort,
          note: "",
          kakaoId: "",
          industry: "",
          fileId: "",
          driveLink: "",
          proposalUrl: "",
          revisionMemo: "",
          campaignSummary: "",
          appliedQuestions: "",
          appliedTags: "",
          partnerRequest: "",
          statusLog: "",
          circuitBreaker: "",
          billingMeta: {}
        };

        var prevFileId = String(targetRec.fileId || "").trim();
        var prevConfirm = String(targetRec.settingStatus || "").trim();
        var prevMemo = String(targetRec.revisionMemo || "").trim();

        if (!targetRec.kakaoId || (resolvedUid && resolvedUid.indexOf("LEGACY_") !== 0)) {
          targetRec.kakaoId = resolvedUid;
        } else {
          resolvedUid = targetRec.kakaoId;
        }
        if (resolvedName && resolvedName !== "고객님" && resolvedName !== "대표님" && resolvedName !== "파트너님") {
          targetRec.realName = resolvedName;
        } else if (!targetRec.realName) {
          targetRec.realName = resolvedName;
        } else {
          resolvedName = targetRec.realName;
        }
        if (resolvedNick) targetRec.kakaoNickname = resolvedNick;
        if (isValidPhoneForMatch_(resolvedPhone)) {
          targetRec.phone = resolvedPhone;
        } else if (!targetRec.phone) {
          targetRec.phone = resolvedPhone;
        } else {
          resolvedPhone = targetRec.phone;
        }

        // 관리자가 지정한 기존 유료 플랜은 절대 가망고객으로 강등하지 않고 보존
        if (tierRank_(targetRec.plan) > tierRank_(userTier)) {
          userTier = targetRec.plan;
        }
        targetRec.plan = userTier;
        targetRec.role = normalizeRole_(userRole, userTier);
        targetRec.channelName = resolvedChannelName || targetRec.channelName;
        targetRec.channelId = resolvedCh.channelId || targetRec.channelId;
        targetRec.channelKey = normalizeChannelKey_(targetRec.channelName, targetRec.channelId);
        targetRec.industry = industryDisplay || targetRec.industry;
        targetRec.personalTotalUsed = nextTotalUsed;
        targetRec.personalMonthlyUsed = nextMonthlyUsed;
        targetRec.activeMonth = currentMonth;
        targetRec.createdAt = tsShort;
        if (!targetRec.registeredAt) targetRec.registeredAt = tsShort;
        targetRec.settingStatus = CONFIRM_UNCHECKED;
        targetRec.fileId = fileId;
        targetRec.driveLink = driveUrl;
        targetRec.proposalUrl = proposalUrl;
        targetRec.campaignSummary = bizMeta.campaignSummary || targetRec.campaignSummary;
        targetRec.appliedQuestions = bizMeta.appliedQuestions || targetRec.appliedQuestions;
        targetRec.appliedTags = bizMeta.appliedTags || targetRec.appliedTags;
        if (bizMeta.partnerRequest) targetRec.partnerRequest = bizMeta.partnerRequest;

        var logSummary = "캠페인 JSON 저장 완료 (" + formatPlanDisplay_(userTier) + " · " + targetRec.role + " / 본인 누적 " + nextTotalUsed + "회 · 당월 " + nextMonthlyUsed + "회 / fileId:" + fileId + ")";
        if (prevFileId && prevFileId !== fileId) {
          logSummary = "이전회차 아카이브(fileId:" + prevFileId + ", 상태:" + (prevConfirm || CONFIRM_UNCHECKED) + (prevMemo ? (", 메모:" + prevMemo.slice(0, 40)) : "") + ") -> " + logSummary;
        }
        targetRec.statusLog = appendLogEntry_(targetRec.statusLog, logSummary);

        var rowValuesOut = serializeControlRow_(targetRec, schema);
        if (lookup && lookup.matchedIndices.length > 0) {
          writeRowNum = lookup.matchedIndices[0];
          sheet.getRange(writeRowNum, 1, 1, schema.colCount).setValues([rowValuesOut]);
        } else {
          writeRowNum = Math.max(headerRow + 1, sheet.getLastRow() + 1);
          sheet.getRange(writeRowNum, 1, 1, schema.colCount).setValues([rowValuesOut]);
        }
        ensureRowDropdowns_(sheet, writeRowNum);
        enforceCompactControlTowerRow_(sheet, writeRowNum);

        // 동일 채널 연속 배치 & 마스터(위) -> 관리자(아래) 자동 정렬 + PRO 채널 합산 사용횟수 셀 동기화
        if (schema.isSimpleV5) {
          sortAndGroupControlTowerRows(sheet);
          var postLookup = findUserRowsInControlSheet_(sheet, headerRow, resolvedUid, resolvedPhone);
          if (postLookup && postLookup.latestRowNumber > 0) {
            writeRowNum = postLookup.latestRowNumber;
          }
        }

        // 회차별 제안서·JSON 링크 보존용 보조 탭 [캠페인접수이력]에 건별 1행 기록
        appendCampaignHistoryRow_({
          createdAt: tsDisplay,
          kakaoUserId: resolvedUid,
          realName: resolvedName,
          phone: resolvedPhone,
          tier: userTier,
          round: nextTotalUsed,
          industry: industryDisplay,
          proposalUrl: proposalUrl,
          driveLink: driveUrl,
          fileId: fileId,
          confirmStatus: CONFIRM_UNCHECKED,
          revisionMemo: ""
        });
      } catch (sheetErr) {
        Logger.log("[Sheet Log Warning] " + sheetErr);
      }
    }

    // 최종 정렬·갱신된 시트 기준 PRO 채널 합산 쿼터 반환
    var afterRecords = (sheet && schema) ? readAllControlRecords_(sheet, schema).records : [];
    var chUsageAfter = computeChannelUsageMap_(afterRecords, currentMonth);
    var chBucketAfter = (userTier === TIER_PRO && resolvedChannelKey && chUsageAfter[resolvedChannelKey])
      ? chUsageAfter[resolvedChannelKey]
      : null;
    var postChannelCtx = {
      role: userRole,
      channelName: resolvedChannelName,
      channelKey: resolvedChannelKey,
      channelMonthlyUsed: chBucketAfter ? chBucketAfter.totalMonthlyUsed : nextMonthlyUsed,
      masterMonthlyUsed: chBucketAfter ? chBucketAfter.masterMonthlyUsed : (userRole === ROLE_MASTER ? nextMonthlyUsed : 0),
      adminMonthlyUsed: chBucketAfter ? chBucketAfter.adminMonthlyUsed : (userRole === ROLE_ADMIN ? nextMonthlyUsed : 0),
      memberCount: chBucketAfter ? chBucketAfter.memberCount : 1
    };

    updatedQuota = evaluateQuota_(userTier, nextTotalUsed, nextMonthlyUsed, currentMonth, currentMonth, postChannelCtx);
  } finally {
    if (locked) {
      lock.releaseLock();
    }
  }

  // (4) 구글 챗 즉시 알림
  sendGoogleChatAlert_(partner, meta, fileName, savedFile.getId(), userTier, proposalUrl, writeRowNum);

  return {
    ok: true,
    fileId: savedFile.getId(),
    fileName: fileName,
    driveUrl: driveUrl,
    proposalUrl: proposalUrl,
    createdAt: tsDisplay,
    tier: userTier,
    role: userRole,
    channelName: resolvedChannelName,
    isPaid: isPaidTier_(userTier),
    quota: updatedQuota
  };
}

/* =========================================================================
 * 6. Proposal.html 하단 무인 확정 폼 처리 (doPost action="confirm_proposal")
 * ========================================================================= */
function handleConfirmProposal_(body) {
  var req = body || {};
  var fileId = String(req.fileId || "").trim();
  if (!fileId) {
    return { ok: false, error: "fileId가 필요합니다." };
  }

  var rawPlan = String(req.selectedPlan || req.plan || req.requestedPlan || TIER_STARTER).trim();
  var selectedPlan = (rawPlan.toLowerCase().indexOf("pro") !== -1) ? TIER_PRO : TIER_STARTER;

  var rawMode = String(req.settingMode || req.mode || "AS_IS").trim().toUpperCase();
  var memoInput = String(req.revisionMemo || req.memo || req.editMemo || "").trim();
  var isEditMode = (rawMode === "EDIT_ONCE" || rawMode === "EDIT" || rawMode === "MODIFY" || memoInput !== "");
  var modeLabel = isEditMode ? "1회 수정 메모 포함" : "제안서 시나리오 그대로 세팅";

  var storedMemo = isEditMode
    ? ("[희망플랜: " + selectedPlan + "] " + (memoInput || "일부 문구 수정 요청"))
    : ("[희망플랜: " + selectedPlan + "] 제안서 시나리오 그대로 세팅 요청");

  var customerName = String(req.name || req.ownerName || "").trim();
  var customerPhone = normalizePhone_(req.phone || "");
  var customerIndustry = String(req.industry || "").trim();
  var currentTier = TIER_LEAD;
  var proposalUrl = buildProposalUrl_(fileId);
  var driveLink = "";
  var matchedRowNum = -1;

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(10000);
  try {
    var sheet = getOrInitControlSheet_();
    if (!sheet) {
      return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
    }

    var headerRow = detectControlHeaderRow_(sheet);
    var schema = getControlSchema_(sheet, headerRow);
    var loaded = readAllControlRecords_(sheet, schema);

    for (var i = 0; i < loaded.records.length; i++) {
      var rec = loaded.records[i];
      if (String(rec.fileId || "").trim() === fileId) {
        matchedRowNum = rec.rowNum;
        customerName = String(rec.realName || "").trim() || customerName || "고객님";
        customerPhone = normalizePhone_(rec.phone || "") || customerPhone;
        customerIndustry = String(rec.industry || "").trim() || customerIndustry;
        currentTier = normalizeTier_(rec.plan);
        proposalUrl = String(rec.proposalUrl || "").trim() || proposalUrl;
        driveLink = String(rec.driveLink || "").trim();

        rec.settingStatus = CONFIRM_REQUESTED;
        rec.revisionMemo = storedMemo;
        rec.partnerRequest = storedMemo;
        rec.statusLog = appendLogEntry_(
          rec.statusLog,
          "HUMAN_QA_READY 확정 접수 (" + selectedPlan + " / " + modeLabel + ")"
        );
        sheet.getRange(matchedRowNum, 1, 1, schema.colCount).setValues([serializeControlRow_(rec, schema)]);
        enforceCompactControlTowerRow_(sheet, matchedRowNum);
        break;
      }
    }

    var matchedHistoryRowNum = -1;
    var historyOwnerUid = "";
    var hSheet = getControlSpreadsheet_() ? getControlSpreadsheet_().getSheetByName(SHEET_NAME_HISTORY) : null;
    if (hSheet && hSheet.getLastRow() > 1) {
      var hVals = hSheet.getRange(2, 1, hSheet.getLastRow() - 1, HISTORY_HEADERS_V25.length).getValues();
      for (var hi = hVals.length - 1; hi >= 0; hi--) {
        if (String(hVals[hi][HCOL_FILE_ID] || "").trim() === fileId) {
          matchedHistoryRowNum = 2 + hi;
          historyOwnerUid = String(hVals[hi][HCOL_KAKAO_ID] || "").trim();
          if (matchedRowNum === -1) {
            customerName = String(hVals[hi][HCOL_REAL_NAME] || "").trim() || customerName || "고객님";
            customerPhone = normalizePhone_(hVals[hi][HCOL_PHONE] || "") || customerPhone;
            customerIndustry = String(hVals[hi][HCOL_INDUSTRY] || "").trim() || customerIndustry;
            currentTier = normalizeTier_(hVals[hi][HCOL_TIER]);
            proposalUrl = String(hVals[hi][HCOL_PROPOSAL_URL] || "").trim() || proposalUrl;
            driveLink = String(hVals[hi][HCOL_DRIVE_LINK] || "").trim() || driveLink;
          }
          hSheet.getRange(matchedHistoryRowNum, HCOL_CONFIRM_STATUS + 1).setValue(CONFIRM_REQUESTED);
          hSheet.getRange(matchedHistoryRowNum, HCOL_REVISION_MEMO + 1).setValue(storedMemo);
          enforceCompactControlTowerRow_(hSheet, matchedHistoryRowNum);
          break;
        }
      }
    }

    // 이전 회차 fileId가 [캠페인접수이력]에서 확정된 경우, 메인 관제탑 동일인 행에도 누적 반영
    if (matchedRowNum === -1 && matchedHistoryRowNum !== -1 && (historyOwnerUid || customerPhone)) {
      var ownerLookup = findUserRowsInControlSheet_(sheet, headerRow, historyOwnerUid, customerPhone);
      if (ownerLookup && ownerLookup.latestRecord) {
        matchedRowNum = ownerLookup.latestRowNumber;
        var ownerRec = JSON.parse(JSON.stringify(ownerLookup.latestRecord));
        ownerRec.settingStatus = CONFIRM_REQUESTED;
        ownerRec.revisionMemo = storedMemo;
        ownerRec.partnerRequest = storedMemo;
        ownerRec.statusLog = appendLogEntry_(
          ownerRec.statusLog,
          "이전회차 HUMAN_QA_READY 확정 (fileId:" + fileId + " / " + selectedPlan + " / " + modeLabel + ")"
        );
        sheet.getRange(matchedRowNum, 1, 1, schema.colCount).setValues([serializeControlRow_(ownerRec, schema)]);
        enforceCompactControlTowerRow_(sheet, matchedRowNum);
      }
    }

    if (matchedRowNum === -1 && matchedHistoryRowNum === -1) {
      return {
        ok: false,
        error: "해당 fileId(" + fileId + ")에 일치하는 관제탑 또는 접수이력 행을 찾을 수 없습니다."
      };
    }

    if (matchedRowNum !== -1 && schema.isSimpleV5) {
      sortAndGroupControlTowerRows(sheet);
      var reloaded = readAllControlRecords_(sheet, schema).records;
      for (var ri = 0; ri < reloaded.length; ri++) {
        if (reloaded[ri].fileId === fileId) {
          matchedRowNum = reloaded[ri].rowNum;
          break;
        }
      }
    }
  } finally {
    if (locked) {
      lock.releaseLock();
    }
  }

  // Google Chat 스페이스 웹훅(HUMAN_QA_READY) 즉시 알림 발송
  var webhookResult = sendHumanQaReadyAlert_({
    fileId: fileId,
    sheetRow: matchedRowNum,
    customerName: customerName,
    customerPhone: customerPhone,
    industry: customerIndustry,
    currentTier: currentTier,
    selectedPlan: selectedPlan,
    modeLabel: modeLabel,
    revisionMemo: storedMemo,
    proposalUrl: proposalUrl,
    driveLink: driveLink
  });

  return {
    ok: true,
    fileId: fileId,
    confirmStatus: CONFIRM_REQUESTED,
    selectedPlan: selectedPlan,
    settingMode: isEditMode ? "EDIT_ONCE" : "AS_IS",
    revisionMemo: storedMemo,
    webhookNotified: webhookResult.ok
  };
}

/* =========================================================================
 * 7. Google Chat 웹훅 & 3회 연속 에러 회로 차단기 (Silent Circuit Breaker)
 * ========================================================================= */
function getGoogleChatWebhookUrl_() {
  var primary = String(getProp_("GOOGLE_CHAT_WEBHOOK_URL", "") || "").trim();
  if (primary) return primary;
  var alias1 = String(getProp_("GCHAT_WEBHOOK_URL", "") || "").trim();
  if (alias1) return alias1;
  var alias2 = String(getProp_("CHAT_WEBHOOK_URL", "") || "").trim();
  if (alias2) return alias2;
  return "";
}

function postGoogleChatWebhook_(textMessage, sheetRowForLog) {
  try {
    var webhookUrl = getGoogleChatWebhookUrl_();
    if (!webhookUrl) {
      var missingMsg = "[⚠️구글챗미발송: 스크립트속성 GOOGLE_CHAT_WEBHOOK_URL 미등록]";
      Logger.log("[GoogleChat] " + missingMsg);
      if (sheetRowForLog && sheetRowForLog > 0) {
        var sheet = getOrInitControlSheet_();
        if (sheet) {
          appendControlRowLog_(sheet, sheetRowForLog, missingMsg);
        }
      }
      return { ok: false, skipped: true, reason: "WEBHOOK_URL_MISSING" };
    }

    var res = UrlFetchApp.fetch(webhookUrl, {
      method: "post",
      contentType: "application/json; charset=UTF-8",
      payload: JSON.stringify({ text: textMessage }),
      muteHttpExceptions: true
    });

    var code = res.getResponseCode();
    if (code >= 200 && code < 300) {
      setProp_("WEBHOOK_CONSECUTIVE_ERRORS", "0");
      return { ok: true, code: code };
    }

    return recordCircuitBreakerError_("WEBHOOK", "HTTP " + code + " " + res.getContentText().slice(0, 120), sheetRowForLog);
  } catch (chatErr) {
    Logger.log("[GoogleChat Circuit Breaker] 웹훅 발송 실패(무시됨): " + chatErr);
    return recordCircuitBreakerError_("WEBHOOK", String(chatErr.message || chatErr), sheetRowForLog);
  }
}

function recordCircuitBreakerError_(channelName, errSummary, sheetRowForLog) {
  try {
    var propKey = channelName + "_CONSECUTIVE_ERRORS";
    var prevCount = parseInt(getProp_(propKey, "0"), 10);
    if (isNaN(prevCount) || prevCount < 0) prevCount = 0;
    var nextCount = prevCount + 1;
    setProp_(propKey, String(nextCount));

    var isTripped = (nextCount >= CIRCUIT_BREAKER_THRESHOLD);
    var logLabel = isTripped
      ? ("CIRCUIT_BREAKER [" + channelName + "] " + nextCount + "회 연속 오류: " + errSummary)
      : ("WARN [" + channelName + "] 오류(" + nextCount + "/" + CIRCUIT_BREAKER_THRESHOLD + "): " + errSummary);

    Logger.log("[" + channelName + " ERROR TRACKER] " + logLabel);

    if (sheetRowForLog && sheetRowForLog > 0) {
      var sheet = getOrInitControlSheet_();
      if (sheet) {
        appendControlRowLog_(sheet, sheetRowForLog, logLabel);
      }
    }

    return { ok: false, tripped: isTripped, consecutiveErrors: nextCount };
  } catch (trackerErr) {
    Logger.log("[recordCircuitBreakerError_ ERROR] " + trackerErr);
    return { ok: false, tripped: false };
  }
}

function sendGoogleChatAlert_(partner, meta, fileName, fileId, tier, proposalUrl, sheetRowForLog) {
  try {
    var builderUrl = getProp_("BUILDER_URL", "LandingBuilder.html");
    var ss = getControlSpreadsheet_();
    var sheetUrl = ss ? ss.getUrl() : "";
    var brandName = String((meta && meta.brand_name) || (partner && partner.channel_name) || "상호 미입력").trim();
    var industryText = String((partner && (partner.sub_industry || partner.sector_label || partner.industry_code)) || "-").trim();
    var flowText = String((partner && (partner.flow_title || partner.track_id)) || "").trim();
    var industryFlow = flowText ? (industryText + " / " + flowText) : industryText;

    var text =
      "🔔 [신규 인터뷰 접수 — 24시간 내 제안서 검토·발송 대기]\n" +
      "- 상호·브랜드명: " + brandName + "\n" +
      "- 파트너: " + ((partner && partner.owner_name) || "-") + " (" + ((partner && partner.phone) || "-") + ") · 등급: [" + (tier || TIER_LEAD) + "]\n" +
      "- 업종·선택 흐름: " + industryFlow + "\n" +
      "- 제안서 검수 링크: " + (proposalUrl || buildProposalUrl_(fileId)) + "\n" +
      "- 관제탑 시트 바로가기: " + (sheetUrl || "스프레드시트 직접 열기") + "\n" +
      "- 대표님 조종석: " + builderUrl + "\n" +
      "- 저장 파일: " + fileName + " (ID: " + fileId + ")";

    return postGoogleChatWebhook_(text, sheetRowForLog || -1);
  } catch (chatErr) {
    Logger.log("[sendGoogleChatAlert_ Circuit Breaker] " + chatErr);
    return { ok: false };
  }
}

function sendHumanQaReadyAlert_(info) {
  try {
    var builderUrl = getProp_("BUILDER_URL", "LandingBuilder.html");
    var ss = getControlSpreadsheet_();
    var sheetUrl = ss ? ss.getUrl() : "";

    var text =
      "🚀 [세팅 확정 신청 도착] [HUMAN_QA_READY]\n" +
      "- 고객명: " + (info.customerName || "-") + " (" + (info.customerPhone || "-") + ")\n" +
      "- 업종: " + (info.industry || "-") + "\n" +
      "- 현재 시트 등급: " + (info.currentTier || TIER_LEAD) + " -> 희망 요금제: " + (info.selectedPlan || TIER_STARTER) + "\n" +
      "- 세팅 방식: " + (info.modeLabel || "-") + "\n" +
      "- 고객 1회 수정 메모: " + (info.revisionMemo || "-") + "\n" +
      "- 제안서 URL: " + (info.proposalUrl || "-") + "\n" +
      "- 드라이브 JSON: " + (info.driveLink || info.fileId || "-") + "\n" +
      "- 조치 안내: 입금 확인 후 시트 " + info.sheetRow + "행 [등급]을 " + info.selectedPlan + "(으)로 변경하면 조종석에 즉시 노출됩니다.\n" +
      "- 관제탑 시트: " + (sheetUrl || "스프레드시트 직접 열기") + "\n" +
      "- 대표님 조종석: " + builderUrl;

    return postGoogleChatWebhook_(text, info.sheetRow);
  } catch (err) {
    Logger.log("[sendHumanQaReadyAlert_ Circuit Breaker] " + err);
    return { ok: false };
  }
}

/* =========================================================================
 * 7-B. 우측 하단 플로팅 위젯 1초 블랙박스 제보 수집 (doPost action="report_issue")
 *      - [파트너제보함] 시트 탭 미존재 시 9컬럼 헤더 자동 생성 후 1행 기록
 *      - 제보유형 1(AI 문구 불일치) / 2(버튼·화면 오류) 시 구글 챗 즉시 요약 푸시
 * ========================================================================= */
function getOrCreateReportSheet_() {
  var ss = getControlSpreadsheet_();
  if (!ss) return null;
  var sheet = ss.getSheetByName(SHEET_NAME_REPORTS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME_REPORTS);
    var colCount = REPORT_HEADERS_V25.length; // 9
    if (sheet.getMaxColumns && sheet.getMaxColumns() < colCount) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), colCount - sheet.getMaxColumns());
    }
    sheet.getRange(1, 1, 1, colCount)
      .setValues([REPORT_HEADERS_V25])
      .setBackground("#182232")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold")
      .setHorizontalAlignment("center")
      .setVerticalAlignment("middle");
    if (sheet.setFrozenRows) sheet.setFrozenRows(1);
    var widths = [155, 165, 130, 150, 240, 240, 100, 320, 95];
    for (var i = 0; i < widths.length; i++) {
      if (sheet.setColumnWidth) sheet.setColumnWidth(i + 1, widths[i]);
    }
  }
  return sheet;
}

function handleReportIssue_(body) {
  body = body || {};
  var tsDisplay = getNowDisplay_();
  var issueType = String(body.issueType || body.issue_type || "").trim();
  var reasonType = String(body.reasonType || body.reason_type || issueType || "general").trim();
  var isVipQuote = (issueType === "VIP_CUSTOM_QUOTE" || reasonType === "VIP_CUSTOM_QUOTE");
  var reasonLabel = String(
    body.reasonLabel ||
    body.reason_label ||
    (isVipQuote ? "🛠️ 맞춤 제작·연동 문의 (100만 원+ · 전화인터뷰 요청)" : (reasonType || "기타 제보"))
  ).trim();
  var memo = String(body.memo || "").trim();

  var rawItems = body.selectedItems || body.selected_items || [];
  var vipItemsList = [];
  if (Array.isArray(rawItems)) {
    for (var vi = 0; vi < rawItems.length; vi++) {
      var itemStr = String(rawItems[vi] || "").trim();
      if (itemStr) vipItemsList.push(itemStr);
    }
  } else if (typeof rawItems === "string" && rawItems.trim()) {
    vipItemsList.push(rawItems.trim());
  }
  var vipItemsText = vipItemsList.join(", ");

  var snapObj = body.blackbox_snapshot || body.blackboxSnapshot || {};
  if (typeof snapObj === "string") {
    try {
      snapObj = JSON.parse(snapObj);
    } catch (parseErr) {
      snapObj = { raw: snapObj };
    }
  }
  if (!snapObj || typeof snapObj !== "object") {
    snapObj = {};
  }

  var pageName = String(snapObj.page || body.page || "Unknown").trim();
  var stepVal = String(snapObj.step !== undefined && snapObj.step !== null ? snapObj.step : "").trim();
  var pageAndStep = stepVal ? (pageName + " / " + stepVal) : pageName;

  var pObj = snapObj.partner || {};
  var contactName = String(body.contactName || body.contact_name || pObj.name || "").trim();
  var contactPhone = normalizePhone_(body.contactPhone || body.contact_phone || pObj.phone || "");
  var partnerParts = [];
  if (contactName) partnerParts.push(contactName);
  if (contactPhone) partnerParts.push("(" + contactPhone + ")");
  if (pObj.tier) partnerParts.push("[" + String(pObj.tier) + "]");
  if (pObj.kakao_user_id) partnerParts.push("id:" + String(pObj.kakao_user_id));
  var partnerInfo = partnerParts.join(" ") || "-";

  var ctxParts = [];
  if (snapObj.sector) ctxParts.push("분야:" + String(snapObj.sector));
  if (snapObj.rawSubIndustry) ctxParts.push("원문:" + String(snapObj.rawSubIndustry));
  if (snapObj.cleanLabel) ctxParts.push("정제:" + String(snapObj.cleanLabel));
  if (snapObj.selectedFlow) ctxParts.push("흐름:" + String(snapObj.selectedFlow));
  if (snapObj.currentQuestion) ctxParts.push("질문:" + String(snapObj.currentQuestion));
  if (snapObj.fileId) ctxParts.push("fileId:" + String(snapObj.fileId));
  if (snapObj.channelName) ctxParts.push("채널:" + String(snapObj.channelName));
  var contextSummary = ctxParts.join(" | ").slice(0, 500) || "-";

  var sheetMemo = memo || "(메모 없음)";
  if (isVipQuote) {
    var vipMemoParts = [];
    if (vipItemsText) vipMemoParts.push("[희망항목: " + vipItemsText + "]");
    if (memo) vipMemoParts.push(memo);
    vipMemoParts.push("[100만 원+ · 전화인터뷰 요청]");
    sheetMemo = vipMemoParts.join(" ") || "[100만 원+ · 전화인터뷰 요청]";
  }

  var isInAppBool = !!(snapObj.isKakaoInApp || snapObj.kakaoInApp);
  var kakaoInAppLabel = isInAppBool ? "Y (카톡인앱)" : "N";
  var blackboxJsonStr = "";
  try {
    if (isVipQuote) {
      snapObj.vipQuote = {
        issueType: "VIP_CUSTOM_QUOTE",
        selectedItems: vipItemsList,
        contactName: contactName,
        contactPhone: contactPhone,
        minEstimateLabel: "100만 원+ · 전화인터뷰 요청"
      };
    }
    blackboxJsonStr = JSON.stringify(snapObj);
    if (blackboxJsonStr.length > 45000) {
      blackboxJsonStr = blackboxJsonStr.slice(0, 45000) + "...(truncated)";
    }
  } catch (serErr) {
    blackboxJsonStr = "{}";
  }

  var rowNumber = -1;
  var sheetSaved = false;
  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(8000);
  try {
    var rSheet = getOrCreateReportSheet_();
    if (rSheet) {
      rowNumber = Math.max(2, rSheet.getLastRow() + 1);
      var rowValues = [
        tsDisplay,
        reasonLabel,
        pageAndStep,
        partnerInfo,
        contextSummary,
        sheetMemo,
        kakaoInAppLabel,
        blackboxJsonStr,
        "접수"
      ];
      rSheet.getRange(rowNumber, 1, 1, REPORT_HEADERS_V25.length).setValues([rowValues]);
      sheetSaved = true;
    }
  } catch (sheetErr) {
    Logger.log("[handleReportIssue_ Sheet Warning] " + sheetErr);
  } finally {
    if (locked) {
      lock.releaseLock();
    }
  }

  var isUrgentType = (
    reasonType === "ai_mismatch" ||
    reasonType === "ui_bug" ||
    reasonType === "1" ||
    reasonType === "2" ||
    reasonLabel.indexOf("안 맞") !== -1 ||
    reasonLabel.indexOf("이상해") !== -1
  );
  var notified = false;
  if (isVipQuote) {
    try {
      var vipMsg =
        "🛠️ [맞춤 제작·연동 문의 도착! (100만 원+ · 전화인터뷰 요청)]\n" +
        "- 성함·연락처: " + (contactName || "-") + " (" + (contactPhone || "-") + ")\n" +
        "- 희망 구축 항목: " + (vipItemsText || "맞춤 상담 요청") + "\n" +
        "- 요청 내용: " + (memo || "(상세 내용 전화인터뷰 요청)") + "\n" +
        "- 최소 견적 기준: 100만 원+ · 전화인터뷰 요청\n" +
        "- 유입 화면·업종: " + pageAndStep + " | " + contextSummary + "\n" +
        "- 시트기록: " + SHEET_NAME_REPORTS + (rowNumber > 0 ? (" " + rowNumber + "행") : " (시트 미연결)");
      var vipHookRes = postGoogleChatWebhook_(vipMsg, -1);
      notified = !!(vipHookRes && vipHookRes.ok);
    } catch (vipNotifyErr) {
      Logger.log("[handleReportIssue_ VIP Notify Warning] " + vipNotifyErr);
      notified = false;
    }
  } else if (isUrgentType) {
    try {
      var chatMsg =
        "🚨 [파트너 현장 제보] 파트너 현장 제보 도착\n" +
        "- 제보유형: " + reasonLabel + "\n" +
        "- 화면·단계: " + pageAndStep + "\n" +
        "- 파트너: " + partnerInfo + "\n" +
        "- 업종·컨텍스트: " + contextSummary + "\n" +
        "- 한줄메모: " + (memo || "(미입력)") + "\n" +
        "- 카톡인앱: " + kakaoInAppLabel + "\n" +
        "- 시트기록: " + SHEET_NAME_REPORTS + (rowNumber > 0 ? (" " + rowNumber + "행") : " (시트 미연결)");
      var hookRes = postGoogleChatWebhook_(chatMsg, -1);
      notified = !!(hookRes && hookRes.ok);
    } catch (notifyErr) {
      Logger.log("[handleReportIssue_ Notify Warning] " + notifyErr);
      notified = false;
    }
  }

  return {
    ok: true,
    sheetName: SHEET_NAME_REPORTS,
    sheetSaved: sheetSaved,
    rowNumber: rowNumber,
    notified: notified,
    issueType: isVipQuote ? "VIP_CUSTOM_QUOTE" : (issueType || reasonType),
    reasonType: reasonType,
    createdAt: tsDisplay
  };
}

/* =========================================================================
 * 8. V2.2 하위 호환: 파트너 시트 간편 조회
 * ========================================================================= */
function handleLookupPartner_(body) {
  var name = String(body.owner_name || "").trim();
  var phone = normalizePhone_(body.phone || "");
  try {
    var ss = getControlSpreadsheet_();
    var sheet = ss ? (ss.getSheetByName(SHEET_NAME_APPROVED_PARTNERS) || ss.getSheetByName(SHEET_NAME_PARTNERS)) : null;
    if (sheet) {
      var rows = sheet.getDataRange().getValues();
      for (var i = 1; i < rows.length; i++) {
        var rPhone = normalizePhone_(rows[i][2] || rows[i][1] || "");
        if ((phone && rPhone === phone) || (name && String(rows[i][1] || rows[i][0]).trim() === name)) {
          return {
            ok: true,
            found: true,
            owner_name: rows[i][1] || rows[i][0],
            phone: rPhone,
            channel_name: rows[i][0] || rows[i][2],
            channel_id_num: String(rows[i][3] || ""),
            current_plan: "STARTER"
          };
        }
      }
    }
  } catch (err) {
    Logger.log("[lookup_partner] " + err);
  }
  return {
    ok: true,
    found: false,
    owner_name: name,
    phone: body.phone || "",
    channel_name: name ? (name + " 채널") : "신규 파트너 채널",
    channel_id_num: "",
    current_plan: "STARTER"
  };
}

/* =========================================================================
 * 9. Gemini API 프록시 (gemini-3.8-flash 기본 + 실시간 /v1beta/models 다중 폴백 & 캐시)
 * ========================================================================= */
function fetchAvailableGeminiModels_(apiKey) {
  var url = "https://generativelanguage.googleapis.com/v1beta/models?key=" + encodeURIComponent(apiKey);
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) {
    return [DEFAULT_GEMINI_MODEL];
  }
  var data = JSON.parse(res.getContentText());
  var models = data.models || [];
  var candidates = [];

  for (var i = 0; i < models.length; i++) {
    var mName = String(models[i].name || "");
    var methods = models[i].supportedGenerationMethods || [];
    if (mName.indexOf("gemini") === -1 || methods.indexOf("generateContent") === -1) continue;
    if (/embedding|aqa|tts|audio|robotics|computer-use|image|vision|veo|imagen|learnlm|live|nano/i.test(mName)) continue;
    candidates.push(mName);
  }

  candidates.sort(function (a, b) {
    var score = function (s) {
      var v = 0;
      if (s === DEFAULT_GEMINI_MODEL) v += 1000;
      if (/flash/i.test(s) && !/lite/i.test(s)) v += 140;
      else if (/flash/i.test(s)) v += 90;
      if (/pro/i.test(s)) v += 60;
      if (!/exp|preview|thinking/i.test(s)) v += 45;
      var m = s.match(/gemini-(\d+(?:\.\d+)?)/i);
      if (m) v += parseFloat(m[1]) * 20;
      return v;
    };
    return score(b) - score(a);
  });

  return candidates.length ? candidates : [DEFAULT_GEMINI_MODEL];
}

function fetchAvailableGeminiModel_(apiKey) {
  var list = fetchAvailableGeminiModels_(apiKey);
  return list.length ? list[0] : DEFAULT_GEMINI_MODEL;
}

function extractGeminiResponseText_(parsed) {
  var cand = parsed && parsed.candidates && parsed.candidates[0];
  var parts = (cand && cand.content && cand.content.parts) || [];
  var out = "";
  var allText = "";
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (!p || !p.text) continue;
    allText += String(p.text);
    if (!p.thought) {
      out += String(p.text);
    }
  }
  return out || allText;
}

function invokeGeminiEndpoint_(apiKey, modelName, promptText, systemPrompt, temperature, maxTokens, responseMimeType, thinkingBudget) {
  var cleanName = modelName.indexOf("models/") === 0 ? modelName : ("models/" + modelName);
  var endpoint = "https://generativelanguage.googleapis.com/v1beta/" + cleanName + ":generateContent?key=" + encodeURIComponent(apiKey);
  var genConfig = {
    temperature: temperature !== undefined ? temperature : 0.4,
    maxOutputTokens: maxTokens || 4096
  };
  if (responseMimeType) {
    genConfig.responseMimeType = String(responseMimeType);
  }
  // V4.5 품질 유지 + 숨은 추론(thinking) 토큰 누수 원천 차단 (상한 MAX_THINKING_BUDGET 캡 적용)
  if (thinkingBudget !== undefined && thinkingBudget !== null && /flash/i.test(cleanName)) {
    var cappedBudget = Math.min(MAX_THINKING_BUDGET, Math.max(0, Number(thinkingBudget) || 0));
    genConfig.thinkingConfig = { thinkingBudget: cappedBudget };
  }
  var payload = {
    contents: [{ role: "user", parts: [{ text: promptText }] }],
    generationConfig: genConfig
  };
  if (systemPrompt) {
    payload.systemInstruction = { parts: [{ text: systemPrompt }] };
  }
  return UrlFetchApp.fetch(endpoint, {
    method: "post",
    contentType: "application/json; charset=UTF-8",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
}

function extractUsageMetadata_(parsed) {
  var um = (parsed && parsed.usageMetadata) ? parsed.usageMetadata : {};
  var pTok = Number(um.promptTokenCount || 0) || 0;
  var cTok = Number(um.candidatesTokenCount || 0) || 0;
  var tTok = Number(um.thoughtsTokenCount || 0) || 0;
  var totTok = Number(um.totalTokenCount || 0) || (pTok + cTok + tTok);
  return {
    promptTokenCount: pTok,
    candidatesTokenCount: cTok,
    thoughtsTokenCount: tTok,
    totalTokenCount: totTok
  };
}

function callGeminiWithUsage_(promptText, systemPrompt, temperature, maxTokens, responseMimeType, thinkingBudget) {
  var apiKey = getProp_("GEMINI_API_KEY", "");
  if (!apiKey) {
    throw new Error("스크립트 속성에 GEMINI_API_KEY가 설정되지 않았습니다.");
  }

  var resolvedMaxTokens = Math.max(Number(maxTokens) || 0, 2048);
  var rawThinking = (thinkingBudget !== undefined && thinkingBudget !== null) ? Number(thinkingBudget) : 0;
  var resolvedThinking = isNaN(rawThinking) ? 0 : Math.min(MAX_THINKING_BUDGET, Math.max(0, rawThinking));

  var cache = null;
  var cachedModel = "";
  try {
    cache = CacheService.getScriptCache();
    cachedModel = String(cache.get("ACTIVE_GEMINI_MODEL_CACHE") || "").trim();
  } catch (cacheErr) {}

  var tried = {};
  var tryOrder = [];
  if (cachedModel) tryOrder.push(cachedModel);
  if (tryOrder.indexOf(DEFAULT_GEMINI_MODEL) === -1) tryOrder.push(DEFAULT_GEMINI_MODEL);

  var lastCode = 0;
  var lastText = "";

  function attemptModel_(modelName) {
    if (!modelName || tried[modelName]) return null;
    tried[modelName] = true;
    var curMime = responseMimeType || "";
    var curThinking = resolvedThinking;
    var res = invokeGeminiEndpoint_(apiKey, modelName, promptText, systemPrompt, temperature, resolvedMaxTokens, curMime, curThinking);
    var code = res.getResponseCode();
    var text = res.getContentText();
    // 일부 모델에서 thinkingConfig 또는 responseMimeType 미지원(400) 시 옵션 제거 후 1회 재시도
    if (code === 400 && (curMime || curThinking !== null)) {
      if (/thinking|budget/i.test(text)) curThinking = null;
      if (/responseMimeType|mime/i.test(text)) curMime = "";
      res = invokeGeminiEndpoint_(apiKey, modelName, promptText, systemPrompt, temperature, resolvedMaxTokens, curMime, curThinking);
      code = res.getResponseCode();
      text = res.getContentText();
    }
    lastCode = code;
    lastText = text;
    if (code === 200) {
      var parsed = JSON.parse(text);
      var extracted = extractGeminiResponseText_(parsed);
      if (extracted && String(extracted).trim() !== "") {
        try {
          if (cache) cache.put("ACTIVE_GEMINI_MODEL_CACHE", modelName, 600);
        } catch (ce) {}
        setProp_("GEMINI_CONSECUTIVE_ERRORS", "0");
        return {
          text: extracted,
          model: modelName,
          usage: extractUsageMetadata_(parsed)
        };
      }
    }
    return null;
  }

  for (var i = 0; i < tryOrder.length; i++) {
    var okRes = attemptModel_(tryOrder[i]);
    if (okRes !== null) return okRes;
  }

  // 기본/캐시 모델 실패 시 실시간 /v1beta/models 탐색 후 상위 4개 후보 순차 시도
  var discovered = fetchAvailableGeminiModels_(apiKey);
  var attempts = 0;
  for (var j = 0; j < discovered.length && attempts < 4; j++) {
    var candModel = discovered[j];
    if (tried[candModel]) continue;
    attempts++;
    var fallbackRes = attemptModel_(candModel);
    if (fallbackRes !== null) return fallbackRes;
  }

  var cb = recordCircuitBreakerError_("GEMINI", "HTTP " + lastCode + " " + String(lastText || "").slice(0, 120), -1);
  if (cb && cb.tripped) {
    postGoogleChatWebhook_(
      "🚨 [회로차단] [CIRCUIT_BREAKER] Gemini API 3회 연속 오류 감지!\n- HTTP " + lastCode + ": " + String(lastText || "").slice(0, 160),
      -1
    );
  }
  throw new Error("Gemini API 오류 (HTTP " + lastCode + "): " + String(lastText || "").slice(0, 200));
}

function callGemini_(promptText, systemPrompt, temperature, maxTokens, responseMimeType, thinkingBudget) {
  var result = callGeminiWithUsage_(promptText, systemPrompt, temperature, maxTokens, responseMimeType, thinkingBudget);
  return result.text;
}

function enforceKoreanImagePrompt_(rawPrompt, slotRole) {
  var p = String(rawPrompt || "").trim();
  var role = String(slotRole || "").trim().toLowerCase();
  if (!p) {
    p = "Warm sunlit modern South Korean interior lifestyle scene with smiling authentic Korean people";
  }
  var subjectPart = p.replace(/,?\s*NO white doctor lab coat.*$/i, "").replace(/,?\s*MUST depict authentic Korean people.*$/i, "");
  var isMedical = /\b(?:doctor|physician|medical\s+clinic|hospital|dental)\b|의사|병원|의원|치과|한의원|약국/i.test(subjectPart);
  var closeupGuard = "tight medium close-up portrait shot (85mm lens, f/1.8 shallow depth of field creamy bokeh), ONLY 1 or 2 authentic Korean people in frame, main subjects' warm facial expressions and hands/objects filling 65% to 75% of the frame, clear eye contact or warm close interaction, NO wide-angle full room interior shot, NO distant small figures, NO crowd or 3-4+ people sitting far away";
  var thumbSingleFocalGuard = "Asymmetric commercial poster composition: place the SINGLE main subject (1 warm smiling Korean specialist OR 1 tightly framed Korean parent-and-child silhouette) strictly in the RIGHT THIRD (right 35% of frame) looking slightly left, while keeping the ENTIRE LEFT 45% clean softly blurred warm negative space with ZERO second person, ZERO face, ZERO silhouette on the left side";
  var headroomGuard = "horizontal 16:9 wide-medium framing, eyes positioned strictly along the upper-third line, generous 25% headroom empty background space above the top of the head, NEVER crop the forehead or top of head";
  var attireGuard = "NO white doctor lab coat, NO hospital gown, NO stethoscope — wear warm smart-casual beige/oatmeal/navy jacket or soft knitwear";
  var parts = [p];
  if (role === "thumb" && !/RIGHT THIRD/i.test(p)) {
    parts.push(thumbSingleFocalGuard);
  }
  if (!/25%\s*headroom/i.test(p) || !/NEVER crop the forehead/i.test(p)) {
    parts.push(headroomGuard);
  }
  if (!/authentic Korean people/i.test(p) || !/NO Western\/Caucasian/i.test(p)) {
    parts.push("MUST depict authentic Korean people with natural Korean facial features (East Asian Korean family, parents, children, or specialists in South Korea), realistic modern South Korean interior and lifestyle context, warm natural daylight, high-end editorial photography, natural skin texture, genuine warm expressions, NO Western/Caucasian/non-Korean faces, NO distorted fingers, NO text, NO letters, NO watermarks");
  }
  if (!/65%\s*to\s*75%/i.test(p) || !/1 or 2 authentic Korean people/i.test(p)) {
    parts.push(closeupGuard);
  }
  if (!isMedical && !/NO white doctor lab coat/i.test(p)) {
    parts.push(attireGuard);
  }
  return parts.join(", ");
}

function handleGenerateImageProxy_(body) {
  var apiKey = getProp_("GEMINI_API_KEY", "");
  if (!apiKey) {
    return { ok: false, error: "스크립트 속성에 GEMINI_API_KEY가 설정되지 않았습니다." };
  }
  // V4.5: 관제탑 수동 이미지 생성은 횟수 제한·무료 서킷 브레이커 미적용 (트랙 B 원가 장부에만 정확 기록)
  // V4.7~V5.0: 모든 AI 이미지 생성 요청에 한국인 인물·우측 단일 포컬(썸네일)·헤드룸 25% 강제 가드 적용
  // V4.8.1: v1beta/models 동적 탐색 + 듀얼 프로토콜(:generateContent + :predict) + 하드코딩 폴백 워터폴
  var promptText = enforceKoreanImagePrompt_(body.prompt || "", body.slotRole || "");
  var aspectRatio = String(body.aspectRatio || "4:3");

  var queue = [];
  var seen = {};
  function pushCandidate_(protocol, rawName) {
    var nm = String(rawName || "").trim();
    if (!nm) return;
    if (nm.indexOf("models/") !== 0) nm = "models/" + nm;
    var key = protocol + "::" + nm.toLowerCase();
    if (seen[key]) return;
    seen[key] = true;
    queue.push({ protocol: protocol, name: nm });
  }

  // 1) GET /v1beta/models 실시간 동적 탐색 (Gemini Native Image + Imagen)
  try {
    var listUrl = "https://generativelanguage.googleapis.com/v1beta/models?key=" + encodeURIComponent(apiKey);
    var listRes = UrlFetchApp.fetch(listUrl, { method: "get", muteHttpExceptions: true });
    if (listRes.getResponseCode() === 200) {
      var listJson = JSON.parse(listRes.getContentText() || "{}");
      var allModels = Array.isArray(listJson.models) ? listJson.models : [];
      var discoveredGemini = [];
      var discoveredImagen = [];
      for (var mIdx = 0; mIdx < allModels.length; mIdx++) {
        var item = allModels[mIdx] || {};
        var mName = String(item.name || "");
        var methods = Array.isArray(item.supportedGenerationMethods) ? item.supportedGenerationMethods : [];
        var lower = mName.toLowerCase();
        var canGenContent = methods.indexOf("generateContent") !== -1;
        var canPredict = methods.indexOf("predict") !== -1;
        if (lower.indexOf("models/imagen-") === 0 && canPredict) {
          discoveredImagen.push(mName);
        } else if (lower.indexOf("image") !== -1 && lower.indexOf("imagen-") === -1 && canGenContent) {
          discoveredGemini.push(mName);
        }
      }
      discoveredGemini.sort(function (a, b) {
        function scoreG(s) {
          var l = s.toLowerCase();
          if (l.indexOf("2.5-flash-image") !== -1 && l.indexOf("preview") === -1) return 100;
          if (l.indexOf("3.1-flash-image") !== -1) return 95;
          if (l.indexOf("2.5-flash-image") !== -1) return 90;
          if (l.indexOf("3-pro-image") !== -1) return 85;
          if (l.indexOf("flash") !== -1) return 75;
          return 50;
        }
        return scoreG(b) - scoreG(a);
      });
      discoveredImagen.sort(function (a, b) {
        function scoreI(s) {
          var l = s.toLowerCase();
          if (l.indexOf("imagen-4.0-fast") !== -1) return 95;
          if (l.indexOf("imagen-4.0-generate") !== -1) return 90;
          if (l.indexOf("imagen-3.0-generate-002") !== -1) return 85;
          if (l.indexOf("imagen-3") !== -1) return 75;
          return 50;
        }
        return scoreI(b) - scoreI(a);
      });
      for (var dg = 0; dg < discoveredGemini.length; dg++) pushCandidate_("generateContent", discoveredGemini[dg]);
      for (var di = 0; di < discoveredImagen.length; di++) pushCandidate_("predict", discoveredImagen[di]);
    }
  } catch (eList) {
    // 목록 조회 실패 시 아래 검증된 하드코딩 워터폴로 자동 진행
  }

  // 2) listModels 실패/누락 대비 검증된 듀얼 프로토콜 하드코딩 워터폴
  var fallbackWaterfall = [
    { protocol: "generateContent", name: "models/gemini-2.5-flash-image" },
    { protocol: "predict", name: "models/imagen-3.0-generate-002" },
    { protocol: "predict", name: "models/imagen-4.0-fast-generate-001" },
    { protocol: "generateContent", name: "models/gemini-2.0-flash-exp-image-generation" },
    { protocol: "generateContent", name: "models/gemini-3-pro-image-preview" },
    { protocol: "predict", name: "models/imagen-4.0-generate-001" }
  ];
  for (var fIdx = 0; fIdx < fallbackWaterfall.length; fIdx++) {
    pushCandidate_(fallbackWaterfall[fIdx].protocol, fallbackWaterfall[fIdx].name);
  }

  var lastStatus = 0;
  var lastErrMsg = "응답 가능한 이미지 모델 없음";
  var attempts = [];

  function parseApiError_(resObj) {
    var code = resObj.getResponseCode();
    var rawTxt = "";
    try { rawTxt = resObj.getContentText() || ""; } catch (e0) {}
    var msg = "HTTP " + code;
    try {
      var parsed = JSON.parse(rawTxt);
      if (parsed && parsed.error && parsed.error.message) {
        msg = String(parsed.error.message);
      }
    } catch (e1) {
      if (rawTxt) msg = rawTxt.slice(0, 180);
    }
    return { code: code, message: msg };
  }

  function extractGeminiImageDataUrl_(jsonObj) {
    var cands = (jsonObj && Array.isArray(jsonObj.candidates)) ? jsonObj.candidates : [];
    for (var ci = 0; ci < cands.length; ci++) {
      var parts = (cands[ci] && cands[ci].content && Array.isArray(cands[ci].content.parts)) ? cands[ci].content.parts : [];
      for (var pi = 0; pi < parts.length; pi++) {
        var inl = parts[pi] && (parts[pi].inlineData || parts[pi].inline_data);
        if (inl && inl.data) {
          var mime = inl.mimeType || inl.mime_type || "image/png";
          return "data:" + mime + ";base64," + inl.data;
        }
      }
    }
    return "";
  }

  for (var i = 0; i < queue.length; i++) {
    var cand = queue[i];
    try {
      var dataUrl = "";
      if (cand.protocol === "generateContent") {
        var modAttempts = [["TEXT", "IMAGE"], ["IMAGE"]];
        for (var ma = 0; ma < modAttempts.length; ma++) {
          var epG = "https://generativelanguage.googleapis.com/v1beta/" + cand.name + ":generateContent?key=" + encodeURIComponent(apiKey);
          var resG = UrlFetchApp.fetch(epG, {
            method: "post",
            contentType: "application/json; charset=UTF-8",
            payload: JSON.stringify({
              contents: [{ parts: [{ text: promptText }] }],
              generationConfig: { responseModalities: modAttempts[ma] }
            }),
            muteHttpExceptions: true
          });
          var codeG = resG.getResponseCode();
          if (codeG === 200) {
            var dG = JSON.parse(resG.getContentText() || "{}");
            dataUrl = extractGeminiImageDataUrl_(dG);
            if (dataUrl) break;
            lastStatus = 200;
            lastErrMsg = cand.name + " 응답에 inlineData 이미지가 없습니다.";
            attempts.push(cand.name + "(no-inlineData)");
            break;
          } else {
            var errG = parseApiError_(resG);
            lastStatus = errG.code;
            lastErrMsg = errG.message;
            attempts.push(cand.name + "(" + errG.code + ")");
            if (codeG !== 400) break;
          }
        }
      } else {
        var epI = "https://generativelanguage.googleapis.com/v1beta/" + cand.name + ":predict?key=" + encodeURIComponent(apiKey);
        var resI = UrlFetchApp.fetch(epI, {
          method: "post",
          contentType: "application/json; charset=UTF-8",
          payload: JSON.stringify({
            instances: [{ prompt: promptText }],
            parameters: { sampleCount: 1, aspectRatio: aspectRatio || "4:3" }
          }),
          muteHttpExceptions: true
        });
        var codeI = resI.getResponseCode();
        if (codeI === 200) {
          var dI = JSON.parse(resI.getContentText() || "{}");
          var pred = (dI.predictions && dI.predictions[0]) || (dI.generatedImages && dI.generatedImages[0]);
          var b64 = pred && (pred.bytesBase64Encoded || (pred.image && (pred.image.bytesBase64Encoded || pred.image.imageBytes)));
          var mimeI = (pred && (pred.mimeType || (pred.image && pred.image.mimeType))) || "image/png";
          if (b64) {
            dataUrl = "data:" + mimeI + ";base64," + b64;
          } else {
            lastStatus = 200;
            lastErrMsg = cand.name + " 응답에 bytesBase64Encoded 이미지가 없습니다.";
            attempts.push(cand.name + "(no-bytes)");
          }
        } else {
          var errI = parseApiError_(resI);
          lastStatus = errI.code;
          lastErrMsg = errI.message;
          attempts.push(cand.name + "(" + errI.code + ")");
        }
      }

      if (dataUrl) {
        var billedImg = recordBillingUsage_({
          track: TRACK_PAID_PRODUCTION,
          kind: "IMAGE",
          model: cand.name,
          tier: "ADMIN",
          userId: "CONTROL_TOWER",
          imageCount: 1
        });
        return {
          ok: true,
          dataUrl: dataUrl,
          engine: cand.name,
          protocol: cand.protocol,
          billingTrack: TRACK_PAID_PRODUCTION,
          costUsd: billedImg.costUsd,
          costKrw: billedImg.costKrw
        };
      }
    } catch (eCand) {
      lastErrMsg = String((eCand && eCand.message) || eCand || "네트워크 오류");
      attempts.push(cand.name + "(exception)");
    }
  }

  return {
    ok: false,
    error: "AI 이미지 생성 실패 (HTTP " + (lastStatus || 0) + ": " + lastErrMsg + ")",
    lastStatus: lastStatus,
    attempts: attempts
  };
}

function extractJsonSafe_(rawText) {
  var s = String(rawText || "");
  var start = s.indexOf("{");
  var end = s.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch (e) {
    return null;
  }
}

function resolveChatBillingContext_(body) {
  body = body || {};
  var isAdmin = isLocalOrAdminBypass_(body);
  var userId = String(body.kakao_user_id || body.kakaoUserId || "").trim();
  var deviceId = String(body.deviceId || body.device_id || "").trim();
  var tier = TIER_LEAD;
  var track = TRACK_FREE_FUNNEL;

  if (isAdmin) {
    return {
      isAdmin: true,
      tier: TIER_PRO,
      track: TRACK_PAID_PRODUCTION,
      userId: userId || "ADMIN_LOCAL_TEST",
      dailyKey: userId || deviceId || "ADMIN_LOCAL_TEST"
    };
  }

  var tokenStr = String(body.userToken || body.partnerToken || "").trim();
  var decoded = tokenStr ? verifyUserToken_(tokenStr) : null;
  if (decoded && decoded.uid) {
    userId = String(decoded.uid);
    if (userId === "ADMIN_LOCAL_TEST") {
      return {
        isAdmin: true,
        tier: TIER_PRO,
        track: TRACK_PAID_PRODUCTION,
        userId: userId,
        dailyKey: userId
      };
    }
    try {
      var sheet = getOrInitControlSheet_();
      if (sheet) {
        var hRow = detectControlHeaderRow_(sheet);
        var lookup = findUserRowsInControlSheet_(sheet, hRow, userId, decoded.phone || "");
        if (lookup && lookup.matchedIndices && lookup.matchedIndices.length > 0) {
          tier = normalizeTier_(lookup.bestTier);
        }
      }
    } catch (lookupErr) {
      Logger.log("[resolveChatBillingContext_ Warning] " + lookupErr);
    }
  } else if (body.tier && isPaidTier_(body.tier) && body.source === "control_tower") {
    tier = normalizeTier_(body.tier);
  }

  track = isPaidTier_(tier) ? TRACK_PAID_PRODUCTION : TRACK_FREE_FUNNEL;
  var dailyKeys = buildNormalizedDailyKeys_(userId, deviceId, (decoded && decoded.phone) || body.phone || "", body.email || "");
  return {
    isAdmin: false,
    tier: tier,
    track: track,
    userId: userId || deviceId || "ANON_FREE",
    dailyKey: userId || deviceId || "ANON_FREE",
    dailyKeys: dailyKeys
  };
}

function handleCheckQuota_(req) {
  req = req || {};
  var ctx = resolveChatBillingContext_(req);
  var isPaid = isPaidTier_(ctx.tier) || ctx.isAdmin;
  var cb = getCircuitBreakerStatus_();
  var daily = isPaid
    ? { allowed: true, used: 0, limit: DAILY_FREE_CHAT_LIMIT, remaining: 999, exhausted: false, date: getCurrentDateKey_() }
    : checkAndConsumeDailyFreeChat_(ctx.dailyKeys || ctx.dailyKey, false);
  return {
    ok: true,
    tier: ctx.tier,
    isPaid: isPaid,
    dailyFreeChat: daily,
    dailyFreeLimitReached: !isPaid && !daily.allowed,
    circuitBreaker: cb,
    circuitBlocked: !!(cb && cb.tripped && !isPaid)
  };
}

function handleChatProxy_(body) {
  body = body || {};
  var ctx = resolveChatBillingContext_(body);
  var chatPhase = String(body.chatPhase || body.phase || "").trim().toLowerCase();

  // 트랙 A (무료 회원) 이중 방어선: 1) 일 3,000원 서킷 브레이커 차단 + 2) 일일 무료 호출 상한(6회, KST 기준) 어뷰징 차단
  if (ctx.track === TRACK_FREE_FUNNEL) {
    var cb = getCircuitBreakerStatus_();
    if (cb && cb.tripped) {
      return {
        ok: false,
        circuitBlocked: true,
        code: "FREE_CIRCUIT_BREAKER",
        circuitBreaker: cb,
        error: "오늘 사용량 폭주로 무료 이용이 마감되었어요"
      };
    }
    var countTowardDailyCap = (chatPhase === "phase_a" || chatPhase === "phase_a_revise" || chatPhase === "");
    if (countTowardDailyCap) {
      var dailyStatus = checkAndConsumeDailyFreeChat_(ctx.dailyKeys || ctx.dailyKey, false);
      if (!dailyStatus.allowed) {
        return {
          ok: false,
          dailyFreeLimitExceeded: true,
          dailyFreeLimitReached: true,
          code: "DAILY_FREE_LIMIT_REACHED",
          dailyUsed: dailyStatus.used,
          dailyLimit: dailyStatus.limit,
          error: "오늘 무료 대화 횟수(" + dailyStatus.limit + "회)를 모두 사용하셨어요."
        };
      }
    }
  }

  var userText = String(body.userText || "");
  var sys = String(body.systemPrompt || "당신은 고마워톡 전문 컨설턴트입니다. 카카오 알림톡 규정을 준수하여 친절하게 답변하세요.");
  var tb = (body.thinkingBudget !== undefined && body.thinkingBudget !== null) ? body.thinkingBudget : 0;
  var aiRes = callGeminiWithUsage_(userText, sys, body.temperature, body.maxOutputTokens || 4096, body.responseMimeType || "", tb);

  var billed = recordBillingUsage_({
    track: ctx.track,
    kind: "TEXT",
    model: aiRes.model,
    tier: ctx.tier,
    userId: ctx.userId,
    usage: aiRes.usage,
    isNewSession: body.isNewSession === true
  });

  var dailyAfter = null;
  if (ctx.track === TRACK_FREE_FUNNEL && (chatPhase === "phase_a" || chatPhase === "phase_a_revise" || chatPhase === "")) {
    dailyAfter = checkAndConsumeDailyFreeChat_(ctx.dailyKeys || ctx.dailyKey, true);
  }

  return {
    ok: true,
    reply: aiRes.text,
    model: aiRes.model,
    usage: aiRes.usage,
    billingTrack: ctx.track,
    costUsd: billed.costUsd,
    costKrw: billed.costKrw,
    dailyFreeChat: dailyAfter
  };
}

function handlePinpointEdit_(body) {
  var tabId = String(body.tabId || "tab1");
  var instruction = String(body.instruction || "");
  var currentTabJson = JSON.stringify(body.currentData || {});
  var sys = "당신은 고마워톡 캠페인 카피라이터입니다. 사용자의 수정 지시를 반영해 입력된 JSON과 동일한 구조의 JSON만 반환하세요. 알림톡 금지어(할인, 특가, 이벤트, 무료증정)는 알림톡 영역에 절대 넣지 마세요.";
  var prompt = "현재 탭(" + tabId + ") 데이터:\n" + currentTabJson + "\n\n수정 지시:\n" + instruction + "\n\n수정된 JSON만 중괄호로 감싸서 출력하세요.";
  var aiRes = callGeminiWithUsage_(prompt, sys, 0.4, 4096, "application/json", 0);
  var billed = recordBillingUsage_({
    track: TRACK_PAID_PRODUCTION,
    kind: "TEXT",
    model: aiRes.model,
    tier: "ADMIN",
    userId: "CONTROL_TOWER",
    usage: aiRes.usage,
    isNewSession: false
  });
  var updated = extractJsonSafe_(aiRes.text);
  if (!updated) {
    return { ok: false, error: "AI 응답에서 JSON을 추출하지 못했습니다.", raw: aiRes.text };
  }
  return {
    ok: true,
    updatedData: updated,
    model: aiRes.model,
    usage: aiRes.usage,
    billingTrack: TRACK_PAID_PRODUCTION,
    costUsd: billed.costUsd,
    costKrw: billed.costKrw
  };
}

/* =========================================================================
 * 9. 대표님 구글 챗 웹훅 1초 진단 함수 (Apps Script 에디터에서 직접 실행)
 * ========================================================================= */
function testGoogleChatWebhook() {
  var webhookUrl = getGoogleChatWebhookUrl_();
  if (!webhookUrl) {
    var msg = "[testGoogleChatWebhook] 스크립트 속성에 GOOGLE_CHAT_WEBHOOK_URL(또는 GCHAT_WEBHOOK_URL / CHAT_WEBHOOK_URL)이 등록되어 있지 않습니다.";
    Logger.log(msg);
    return { ok: false, webhookConfigured: false, message: msg };
  }
  var nowStr = getNowDisplay_();
  var text =
    "🔔 [고마워톡 웹훅 진단 성공]\n" +
    "- 시각: " + nowStr + "\n" +
    "- 상태: GOOGLE_CHAT_WEBHOOK_URL 정상 연결 확인 완료\n" +
    "- 안내: 이제 인터뷰봇 신규 접수·세팅 확정·현장 제보 알림이 즉시 도착합니다.";
  var result = postGoogleChatWebhook_(text, -1);
  Logger.log("[testGoogleChatWebhook] 결과: " + JSON.stringify(result));
  return {
    ok: !!(result && result.ok),
    webhookConfigured: true,
    code: result && result.code ? result.code : 0,
    result: result
  };
}

/* =========================================================================
 * 10. V4.5 2-Track 실측 토큰·과금 장부 & 일일 3,000원 무료 서킷 브레이커 엔진
 *     - 트랙 A (FREE_FUNNEL): 무료 회원 인터뷰봇 API 비용 -> 서킷 브레이커 단독 연동
 *     - 트랙 B (PAID_PRODUCTION): Starter/Pro 유료 회원 + 관제탑 수동 이미지 생성 (횟수 제한 없음, 서킷 브레이커 미연동)
 * ========================================================================= */
function getModelPricing_(modelName, isImage) {
  var m = String(modelName || "").toLowerCase();
  if (isImage || /imagen/i.test(m)) {
    if (/imagen-3/i.test(m)) {
      return { kind: "IMAGE", perImageUsd: 0.03, label: "Imagen 3 ($0.03/장)" };
    }
    return { kind: "IMAGE", perImageUsd: 0.04, label: "Imagen 4 ($0.04/장)" };
  }
  if (/pro/i.test(m)) {
    return { kind: "TEXT", inPer1M: 1.25, outPer1M: 10.0, label: "Gemini Pro ($1.25 / $10.00)" };
  }
  if (/lite/i.test(m)) {
    return { kind: "TEXT", inPer1M: 0.10, outPer1M: 0.40, label: "Gemini Flash-Lite ($0.10 / $0.40)" };
  }
  // 표준 고성능 Flash (gemini-3.8-flash 등)
  return { kind: "TEXT", inPer1M: 0.30, outPer1M: 2.50, label: "Gemini Flash ($0.30 / $2.50)" };
}

function roundMoney_(n, digits) {
  var p = Math.pow(10, digits || 2);
  return Math.round((Number(n) || 0) * p) / p;
}

function calculateTextCost_(modelName, usage, usdToKrw) {
  var u = usage || {};
  var pTok = Math.max(0, Number(u.promptTokenCount) || 0);
  var cTok = Math.max(0, Number(u.candidatesTokenCount) || 0);
  var tTok = Math.max(0, Number(u.thoughtsTokenCount) || 0);
  var rate = getModelPricing_(modelName, false);
  var fx = (Number(usdToKrw) > 0) ? Number(usdToKrw) : DEFAULT_USD_TO_KRW;
  var usd = ((pTok / 1000000) * rate.inPer1M) + (((cTok + tTok) / 1000000) * rate.outPer1M);
  var krw = usd * fx;
  return {
    usd: roundMoney_(usd, 6),
    krw: roundMoney_(krw, 2),
    rate: rate
  };
}

function calculateImageCost_(modelName, imageCount, usdToKrw) {
  var cnt = Math.max(0, Number(imageCount) || 0);
  var rate = getModelPricing_(modelName, true);
  var fx = (Number(usdToKrw) > 0) ? Number(usdToKrw) : DEFAULT_USD_TO_KRW;
  var usd = cnt * rate.perImageUsd;
  var krw = usd * fx;
  return {
    usd: roundMoney_(usd, 6),
    krw: roundMoney_(krw, 2),
    rate: rate
  };
}

function createEmptyTodayBucket_(dateKey) {
  return {
    date: dateKey || getCurrentDateKey_(),
    freeTextCalls: 0,
    freePromptTokens: 0,
    freeOutputTokens: 0,
    freeThoughtTokens: 0,
    freeTotalTokens: 0,
    freeCostUsd: 0,
    freeCostKrw: 0,
    paidTextCalls: 0,
    paidPromptTokens: 0,
    paidOutputTokens: 0,
    paidThoughtTokens: 0,
    paidTotalTokens: 0,
    paidTextCostUsd: 0,
    paidTextCostKrw: 0,
    paidImageCount: 0,
    paidImageCostUsd: 0,
    paidImageCostKrw: 0,
    blockedFreeVisitorsToday: 0,
    interviewSessionsToday: 0
  };
}

function createEmptyMonthBucket_(ymKey) {
  return {
    ym: ymKey || getCurrentYearMonth_(),
    freeTextCalls: 0,
    freeTotalTokens: 0,
    freeCostUsd: 0,
    freeCostKrw: 0,
    paidTextCalls: 0,
    paidTotalTokens: 0,
    paidTextCostUsd: 0,
    paidTextCostKrw: 0,
    paidImageCount: 0,
    paidImageCostUsd: 0,
    paidImageCostKrw: 0,
    blockedFreeVisitorsMonth: 0,
    interviewSessionsMonth: 0
  };
}

function loadBillingLedger_() {
  var todayKey = getCurrentDateKey_();
  var monthKey = getCurrentYearMonth_();
  var raw = getProp_(BILLING_LEDGER_PROP_KEY, "");
  var ledger = null;
  if (raw) {
    try {
      ledger = JSON.parse(raw);
    } catch (e) {
      ledger = null;
    }
  }
  if (!ledger || typeof ledger !== "object") {
    ledger = {};
  }
  if (!ledger.config || typeof ledger.config !== "object") {
    ledger.config = {};
  }
  if (!(Number(ledger.config.dailyFreeLimitKrw) > 0)) {
    ledger.config.dailyFreeLimitKrw = DEFAULT_DAILY_FREE_LIMIT_KRW;
  }
  if (!(Number(ledger.config.usdToKrw) > 0)) {
    ledger.config.usdToKrw = DEFAULT_USD_TO_KRW;
  }
  if (ledger.config.overrideFreeSpendKrw === undefined) {
    ledger.config.overrideFreeSpendKrw = null;
  }
  if (ledger.config.prepaidCreditKrw === undefined || isNaN(Number(ledger.config.prepaidCreditKrw))) {
    ledger.config.prepaidCreditKrw = 0;
  }

  if (!ledger.today || ledger.today.date !== todayKey) {
    ledger.today = createEmptyTodayBucket_(todayKey);
  }
  if (!ledger.month || ledger.month.ym !== monthKey) {
    ledger.month = createEmptyMonthBucket_(monthKey);
  }
  return ledger;
}

function saveBillingLedger_(ledger) {
  setProp_(BILLING_LEDGER_PROP_KEY, JSON.stringify(ledger));
}

function getCircuitBreakerStatus_(ledgerOpt) {
  var ledger = ledgerOpt || loadBillingLedger_();
  var cfg = ledger.config || {};
  var td = ledger.today || createEmptyTodayBucket_(getCurrentDateKey_());
  var limitKrw = (Number(cfg.dailyFreeLimitKrw) > 0) ? Number(cfg.dailyFreeLimitKrw) : DEFAULT_DAILY_FREE_LIMIT_KRW;
  var actualFreeKrw = roundMoney_(Number(td.freeCostKrw) || 0, 2);
  var hasOverride = (cfg.overrideFreeSpendKrw !== null && cfg.overrideFreeSpendKrw !== undefined && String(cfg.overrideFreeSpendKrw).trim() !== "" && !isNaN(Number(cfg.overrideFreeSpendKrw)));
  var overrideVal = hasOverride ? Math.max(0, Number(cfg.overrideFreeSpendKrw)) : null;
  // 오직 트랙 A(무료 유입 비용)만 서킷 브레이커 기준! 트랙 B(유료/이미지)는 절대 합산 금지!
  var effectiveFreeKrw = hasOverride ? roundMoney_(overrideVal, 2) : actualFreeKrw;
  var ratioPct = limitKrw > 0 ? roundMoney_((effectiveFreeKrw / limitKrw) * 100, 1) : 0;
  var tripped = (effectiveFreeKrw >= limitKrw);
  var warning = (!tripped && ratioPct >= 80);

  return {
    tripped: tripped,
    warning: warning,
    isTestOverride: hasOverride,
    overrideFreeSpendKrw: overrideVal,
    actualFreeSpendKrw: actualFreeKrw,
    effectiveFreeSpendKrw: effectiveFreeKrw,
    dailyFreeLimitKrw: limitKrw,
    usageRatioPct: ratioPct,
    blockedFreeVisitorsToday: Number(td.blockedFreeVisitorsToday) || 0,
    date: td.date || getCurrentDateKey_()
  };
}

function getOrCreateBillingSheet_() {
  var ss = getControlSpreadsheet_();
  if (!ss) return null;
  var sheet = ss.getSheetByName(SHEET_NAME_BILLING);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME_BILLING);
    var colCount = BILLING_HEADERS_V45.length;
    if (sheet.getMaxColumns && sheet.getMaxColumns() < colCount) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), colCount - sheet.getMaxColumns());
    }
    sheet.getRange(1, 1, 1, colCount)
      .setValues([BILLING_HEADERS_V45])
      .setBackground("#182232")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold")
      .setHorizontalAlignment("center")
      .setVerticalAlignment("middle");
    if (sheet.setFrozenRows) sheet.setFrozenRows(1);
  }
  return sheet;
}

function recordBillingUsage_(entry) {
  entry = entry || {};
  var track = (entry.track === TRACK_PAID_PRODUCTION) ? TRACK_PAID_PRODUCTION : TRACK_FREE_FUNNEL;
  var kind = (entry.kind === "IMAGE") ? "IMAGE" : "TEXT";
  var model = String(entry.model || DEFAULT_GEMINI_MODEL);
  var tier = String(entry.tier || TIER_LEAD);
  var userId = String(entry.userId || "-");
  var usage = entry.usage || {};
  var imageCount = (kind === "IMAGE") ? Math.max(1, Number(entry.imageCount) || 1) : 0;

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(8000);
  var costObj = { usd: 0, krw: 0 };
  try {
    var ledger = loadBillingLedger_();
    var fx = ledger.config.usdToKrw || DEFAULT_USD_TO_KRW;
    if (kind === "IMAGE") {
      costObj = calculateImageCost_(model, imageCount, fx);
      // 관제탑 수동 이미지 생성은 무조건 트랙 B에 기록
      ledger.today.paidImageCount += imageCount;
      ledger.today.paidImageCostUsd = roundMoney_(ledger.today.paidImageCostUsd + costObj.usd, 6);
      ledger.today.paidImageCostKrw = roundMoney_(ledger.today.paidImageCostKrw + costObj.krw, 2);
      ledger.month.paidImageCount += imageCount;
      ledger.month.paidImageCostUsd = roundMoney_(ledger.month.paidImageCostUsd + costObj.usd, 6);
      ledger.month.paidImageCostKrw = roundMoney_(ledger.month.paidImageCostKrw + costObj.krw, 2);
    } else {
      var pTok = Math.max(0, Number(usage.promptTokenCount) || 0);
      var cTok = Math.max(0, Number(usage.candidatesTokenCount) || 0);
      var tTok = Math.max(0, Number(usage.thoughtsTokenCount) || 0);
      var totTok = Math.max(0, Number(usage.totalTokenCount) || (pTok + cTok + tTok));
      costObj = calculateTextCost_(model, {
        promptTokenCount: pTok,
        candidatesTokenCount: cTok,
        thoughtsTokenCount: tTok
      }, fx);

      if (track === TRACK_FREE_FUNNEL) {
        ledger.today.freeTextCalls += 1;
        ledger.today.freePromptTokens += pTok;
        ledger.today.freeOutputTokens += cTok;
        ledger.today.freeThoughtTokens += tTok;
        ledger.today.freeTotalTokens += totTok;
        ledger.today.freeCostUsd = roundMoney_(ledger.today.freeCostUsd + costObj.usd, 6);
        ledger.today.freeCostKrw = roundMoney_(ledger.today.freeCostKrw + costObj.krw, 2);

        ledger.month.freeTextCalls += 1;
        ledger.month.freeTotalTokens += totTok;
        ledger.month.freeCostUsd = roundMoney_(ledger.month.freeCostUsd + costObj.usd, 6);
        ledger.month.freeCostKrw = roundMoney_(ledger.month.freeCostKrw + costObj.krw, 2);
      } else {
        ledger.today.paidTextCalls += 1;
        ledger.today.paidPromptTokens += pTok;
        ledger.today.paidOutputTokens += cTok;
        ledger.today.paidThoughtTokens += tTok;
        ledger.today.paidTotalTokens += totTok;
        ledger.today.paidTextCostUsd = roundMoney_(ledger.today.paidTextCostUsd + costObj.usd, 6);
        ledger.today.paidTextCostKrw = roundMoney_(ledger.today.paidTextCostKrw + costObj.krw, 2);

        ledger.month.paidTextCalls += 1;
        ledger.month.paidTotalTokens += totTok;
        ledger.month.paidTextCostUsd = roundMoney_(ledger.month.paidTextCostUsd + costObj.usd, 6);
        ledger.month.paidTextCostKrw = roundMoney_(ledger.month.paidTextCostKrw + costObj.krw, 2);
      }

      if (entry.isNewSession) {
        ledger.today.interviewSessionsToday += 1;
        ledger.month.interviewSessionsMonth += 1;
      }
    }

    saveBillingLedger_(ledger);

    // 감사 로그 시트 기록 (best-effort)
    try {
      var bSheet = getOrCreateBillingSheet_();
      if (bSheet) {
        var nextR = Math.max(2, bSheet.getLastRow() + 1);
        bSheet.getRange(nextR, 1, 1, BILLING_HEADERS_V45.length).setValues([[
          getNowDisplay_(),
          track,
          kind,
          model,
          tier,
          userId,
          Number(usage.promptTokenCount) || 0,
          Number(usage.candidatesTokenCount) || 0,
          Number(usage.thoughtsTokenCount) || 0,
          Number(usage.totalTokenCount) || 0,
          imageCount,
          costObj.usd,
          costObj.krw
        ]]);
      }
    } catch (sheetErr) {
      Logger.log("[recordBillingUsage_ Sheet Warning] " + sheetErr);
    }
  } finally {
    if (locked) lock.releaseLock();
  }

  return {
    track: track,
    kind: kind,
    costUsd: costObj.usd,
    costKrw: costObj.krw
  };
}

function incrementBlockedFreeVisitor_() {
  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(5000);
  try {
    var ledger = loadBillingLedger_();
    ledger.today.blockedFreeVisitorsToday = (Number(ledger.today.blockedFreeVisitorsToday) || 0) + 1;
    ledger.month.blockedFreeVisitorsMonth = (Number(ledger.month.blockedFreeVisitorsMonth) || 0) + 1;
    saveBillingLedger_(ledger);
    return ledger.today.blockedFreeVisitorsToday;
  } finally {
    if (locked) lock.releaseLock();
  }
}

function handleLogBlockedFreeVisitor_(body) {
  var count = incrementBlockedFreeVisitor_();
  return {
    ok: true,
    blockedFreeVisitorsToday: count,
    circuitBreaker: getCircuitBreakerStatus_()
  };
}

function handleRecordClientImageUsage_(body) {
  body = body || {};
  var count = Math.max(1, Number(body.imageCount) || 1);
  var model = String(body.model || "models/imagen-4.0-generate-001");
  var res = recordBillingUsage_({
    track: TRACK_PAID_PRODUCTION,
    kind: "IMAGE",
    model: model,
    tier: "ADMIN",
    userId: "CONTROL_TOWER_CLIENT",
    imageCount: count
  });
  return {
    ok: true,
    recorded: res,
    stats: getBillingStatsResponse_()
  };
}

function buildNormalizedDailyKeys_(kakaoUserId, deviceId, phone, email) {
  var keys = [];
  var uid = String(kakaoUserId || "").trim();
  if (uid && uid !== "ADMIN_LOCAL_TEST" && uid !== "ANON_FREE") {
    keys.push("KAKAO:" + uid);
  }
  var dev = String(deviceId || "").trim();
  if (dev && dev !== "DEV_FALLBACK") {
    keys.push("DEV:" + dev);
  }
  var ph = normalizePhone_(phone || "");
  if (ph && ph !== "01000000000") {
    keys.push("PH:" + ph);
  }
  var em = String(email || "").trim().toLowerCase();
  if (em && em.indexOf("@") !== -1) {
    keys.push("EM:" + em);
  }
  if (keys.length === 0) {
    keys.push("ANON_FREE");
  }
  return keys;
}

function checkAndConsumeDailyFreeChat_(userKeyOrKeys, consume) {
  var todayKey = getCurrentDateKey_();
  var keyList = [];
  if (Object.prototype.toString.call(userKeyOrKeys) === "[object Array]") {
    for (var i = 0; i < userKeyOrKeys.length; i++) {
      var k = String(userKeyOrKeys[i] || "").trim();
      if (k && keyList.indexOf(k) === -1) keyList.push(k);
    }
  } else {
    var singleKey = String(userKeyOrKeys || "ANON_FREE").trim() || "ANON_FREE";
    keyList.push(singleKey);
  }
  if (keyList.length === 0) keyList.push("ANON_FREE");

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(5000);
  try {
    var raw = getProp_(BILLING_DAILY_FREE_USER_PROP_KEY, "");
    var store = null;
    if (raw) {
      try { store = JSON.parse(raw); } catch (e) { store = null; }
    }
    if (!store || store.date !== todayKey || !store.counts) {
      store = { date: todayKey, counts: {} };
    }
    var used = 0;
    for (var j = 0; j < keyList.length; j++) {
      var c = Number(store.counts[keyList[j]]) || 0;
      if (c > used) used = c;
    }
    if (!consume) {
      return {
        allowed: used < DAILY_FREE_CHAT_LIMIT,
        used: used,
        limit: DAILY_FREE_CHAT_LIMIT,
        remaining: Math.max(0, DAILY_FREE_CHAT_LIMIT - used),
        exhausted: used >= DAILY_FREE_CHAT_LIMIT,
        date: todayKey
      };
    }
    used += 1;
    for (var m = 0; m < keyList.length; m++) {
      store.counts[keyList[m]] = used;
    }
    setProp_(BILLING_DAILY_FREE_USER_PROP_KEY, JSON.stringify(store));
    return {
      allowed: used <= DAILY_FREE_CHAT_LIMIT,
      used: used,
      limit: DAILY_FREE_CHAT_LIMIT,
      remaining: Math.max(0, DAILY_FREE_CHAT_LIMIT - used),
      exhausted: used >= DAILY_FREE_CHAT_LIMIT,
      date: todayKey
    };
  } finally {
    if (locked) lock.releaseLock();
  }
}

function getBillingStatsResponse_() {
  var ledger = loadBillingLedger_();
  var td = ledger.today;
  var mo = ledger.month;
  var cfg = ledger.config;
  var cb = getCircuitBreakerStatus_(ledger);

  var todayPaidTotalUsd = roundMoney_((td.paidTextCostUsd || 0) + (td.paidImageCostUsd || 0), 6);
  var todayPaidTotalKrw = roundMoney_((td.paidTextCostKrw || 0) + (td.paidImageCostKrw || 0), 2);
  var todayGrandUsd = roundMoney_((td.freeCostUsd || 0) + todayPaidTotalUsd, 6);
  var todayGrandKrw = roundMoney_((td.freeCostKrw || 0) + todayPaidTotalKrw, 2);

  var monthPaidTotalUsd = roundMoney_((mo.paidTextCostUsd || 0) + (mo.paidImageCostUsd || 0), 6);
  var monthPaidTotalKrw = roundMoney_((mo.paidTextCostKrw || 0) + (mo.paidImageCostKrw || 0), 2);
  var monthGrandUsd = roundMoney_((mo.freeCostUsd || 0) + monthPaidTotalUsd, 6);
  var monthGrandKrw = roundMoney_((mo.freeCostKrw || 0) + monthPaidTotalKrw, 2);

  var totalTextSessions = Math.max(
    Number(mo.interviewSessionsMonth) || 0,
    Math.ceil(((mo.freeTextCalls || 0) + (mo.paidTextCalls || 0)) / 2)
  );
  var avgInterviewCostKrw = totalTextSessions > 0
    ? roundMoney_(((mo.freeCostKrw || 0) + (mo.paidTextCostKrw || 0)) / totalTextSessions, 1)
    : 0;

  var prepaidCreditKrw = Math.max(0, Number(cfg.prepaidCreditKrw) || 0);
  var prepaidRemainingKrw = roundMoney_(prepaidCreditKrw - monthGrandKrw, 2);

  return {
    ok: true,
    today: Object.assign({}, td, {
      paidTotalUsd: todayPaidTotalUsd,
      paidTotalKrw: todayPaidTotalKrw,
      grandTotalUsd: todayGrandUsd,
      grandTotalKrw: todayGrandKrw
    }),
    month: Object.assign({}, mo, {
      paidTotalUsd: monthPaidTotalUsd,
      paidTotalKrw: monthPaidTotalKrw,
      grandTotalUsd: monthGrandUsd,
      grandTotalKrw: monthGrandKrw
    }),
    config: cfg,
    circuitBreaker: cb,
    avgInterviewCostKrw: avgInterviewCostKrw,
    prepaidCreditKrw: prepaidCreditKrw,
    prepaidRemainingKrw: prepaidRemainingKrw,
    timestamp: new Date().toISOString()
  };
}

function handleUpdateBillingConfig_(body) {
  body = body || {};
  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(8000);
  try {
    var ledger = loadBillingLedger_();
    if (body.dailyFreeLimitKrw !== undefined && body.dailyFreeLimitKrw !== null && String(body.dailyFreeLimitKrw).trim() !== "") {
      var lim = Number(body.dailyFreeLimitKrw);
      if (!isNaN(lim) && lim >= 100) {
        ledger.config.dailyFreeLimitKrw = Math.round(lim);
      }
    }
    if (body.usdToKrw !== undefined && body.usdToKrw !== null && String(body.usdToKrw).trim() !== "") {
      var fx = Number(body.usdToKrw);
      if (!isNaN(fx) && fx >= 500) {
        ledger.config.usdToKrw = Math.round(fx);
      }
    }
    if (body.prepaidCreditKrw !== undefined && body.prepaidCreditKrw !== null && String(body.prepaidCreditKrw).trim() !== "") {
      var cr = Number(body.prepaidCreditKrw);
      if (!isNaN(cr) && cr >= 0) {
        ledger.config.prepaidCreditKrw = Math.round(cr);
      }
    }
    if (body.restoreReal === true || body.clearOverride === true) {
      ledger.config.overrideFreeSpendKrw = null;
    } else if (body.overrideFreeSpendKrw !== undefined) {
      if (body.overrideFreeSpendKrw === null || String(body.overrideFreeSpendKrw).trim() === "") {
        ledger.config.overrideFreeSpendKrw = null;
      } else {
        var ov = Number(body.overrideFreeSpendKrw);
        if (!isNaN(ov) && ov >= 0) {
          ledger.config.overrideFreeSpendKrw = Math.round(ov);
        }
      }
    }
    saveBillingLedger_(ledger);
  } finally {
    if (locked) lock.releaseLock();
  }
  return getBillingStatsResponse_();
}
