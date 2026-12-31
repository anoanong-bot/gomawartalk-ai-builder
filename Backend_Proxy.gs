/**
 * Backend_Proxy.gs
 * [클라우드 보안 배관] 고마워톡 AI 캠페인 빌더 Google Apps Script 웹앱 백엔드 (V8.3 런타임 최적화 · 안전 락 가드 · 통합 관제탑 워크플로우)
 *
 * 주요 기능:
 *   1) 통합 관제탑(파트너캠페인관제탑) ↔ 캠페인접수이력 양방향 워크플로우 & V8.3 고속 배치 시트 제어
 *      - setupV23ControlTowerSheet()        : 상단 리모컨(1~3행) + 심플 12열(+숨김 _SYS_META) + 전화번호 5열 틀고정 + 4종 플랜 드롭다운(가망고객/Starter/PRO/운영자)
 *      - migrateControlTowerToSimpleV5()    : 기존 V2.3/V5.4/V5.5 관제탑 및 캠페인접수이력 백업 후 무손실 V5.5 구조 이관
 *      - archiveControlTowerRowToHistory()  : 관제탑 [완료] 체크 -> 세팅완료 전환 후 [캠페인접수이력] 이동 + 양 시트 최신순 정렬
 *      - restoreHistoryRowToControlTower()  : [캠페인접수이력] [관제탑 이동] 체크 -> 작업상태 복원 후 관제탑 복귀 + 양 시트 최신순 정렬
 *      - sortAndGroupControlTowerRows(sheet): 동일 채널 최신순 그룹핑 & 마스터->관리자 정렬 + 양 시트 PRO 합산 사용횟수 동기화 + ensureRangeDropdownsBatch_ 컬럼 일괄 서식
 *      - prependRowBelowHeaderFast_()       : 과금장부/파트너제보함 2행 O(1) 단일 행 삽입 + 1행 다크 헤더 서식 상속 화이트 초기화
 *      - sortAllOperationalSheetsByLatestDate(): 운영 전 시트 최신 날짜 최상단(내림차순) 정렬
 *
 *   2) doPost(e) — 모든 시트 변경 액션에 LockService 미획득(locked === false) SERVER_BUSY 안전 차단 적용
 *      - action === "verifyUserAndQuota"      : 카카오싱크 검증 + 전화번호 선차단 + Fast-Path 조회 + 채널 합산 쿼터(운영자 무제한) + 세션 토큰 발급
 *      - action === "chat"                    : 파트너 AI 인터뷰 프록시 (API 키 서버 은닉, gemini-3.8-flash 기본 + /v1beta/models 동적 폴백 + 2-Track 과금/회로차단)
 *      - action === "submit_campaign"         : 쿼터 검증 -> 드라이브 JSON 저장 -> 관제탑 기록·정렬 -> 작업자 귀속 -> 구글 챗 알림
 *      - action === "confirm_proposal"        : 무인 세팅 확정 접수 (세팅상태="결제·세팅요청", 수정메모 저장 + 정렬 + 구글 챗 알림)
 *      - action === "report_issue"            : 플로팅 제보·VIP 맞춤 견적 접수 ([파트너제보함] O(1) 상단 1행 삽입 + 긴급/VIP 구글 챗 알림)
 *      - action === "save_cockpit_final"      : 조종석(LandingBuilder.html) 최종본 드라이브·관제탑 동기화 저장
 *      - action === "list_partner_campaigns"  : 파트너/운영자 허브 캠페인 목록 및 실시간 작업자 역할(마스터/관리자/운영자) 조회
 *      - action === "get_partner_campaign"    : 소유권 검증(비소유 운영자 읽기·체험 전용 통과) 후 캠페인 JSON 및 수정 정책 조회
 *      - action === "submit_partner_revision" : 파트너 셀프 수정 diff 계산·드라이브 저장·시안 무료 3회/세팅 후 1회 차감·고속 행 동기화
 *      - action === "request_admin_setting"   : 파트너 시안 확정 -> 세팅 요청 전환 및 담당자 알림
 *      - action === "clone_partner_campaign"  : 기존 캠페인 사본 복제 (권한·쿼터 선검증 + 락 보호 + 시안검토중 초기화)
 *      - action === "billing_stats" / "set_billing_config" / "log_blocked_free_visitor" / "record_client_image_usage" / "checkQuota"
 *      - 하위 호환 프론트엔드 래퍼 유지: "verifyPartner", "generate_image", "pinpoint_edit"
 *
 *   3) doGet(e)
 *      - action === "ping"                  : 서버 상태 헬스체크 (version: "V8.3-0")
 *      - action === "list" / "list_paid"    : 조종석 유료(Starter/PRO/운영자) 캠페인 목록 (Fast-Path 관제탑 1회 읽기 + 이력 1회 결합)
 *      - action === "load" / "load_proposal": 드라이브 캠페인 JSON 로드
 *      - action === "list_partner_campaigns" / "get_partner_campaign" / "checkQuota" / "billing_stats" / "circuit_status"
 *
 * 주의: Apps Script 구문 안전성을 위해 백틱 문자를 절대 사용하지 않으며, 표준 큰따옴표(")와 + 문자열 결합만 사용합니다.
 */

var FOLDER_NAME_DEFAULT = "파트너접수함";
var SHEET_NAME_CONTROL = "파트너캠페인관제탑";
var SHEET_NAME_CONTROL_ALT = "고마워톡_통합관제탑";
var SHEET_NAME_HISTORY = "캠페인접수이력";
var SHEET_NAME_MEMBER_LEDGER = "회원·리드원장";
var SHEET_NAME_REPORTS = "파트너제보함";
var SHEET_NAME_BILLING = "AI토큰과금장부";
var SHEET_NAME_APPROVED_PARTNERS = "승인파트너명단";
var DEFAULT_GEMINI_MODEL = "models/gemini-3.8-flash";
var GCHAT_DEDUP_PROP_KEY = "GMT_V1052_GCHAT_DEDUP";
var MEMBER_LEDGER_HEADERS = [
  "최근활동일시",
  "최초방문일시",
  "이름",
  "연락처",
  "뒷4자리",
  "채널명",
  "플랜",
  "현재진행단계",
  "최근캠페인명",
  "최근파일ID",
  "카카오ID",
  "설계초안목록JSON"
];

var TIER_LEAD = "가망고객";
var TIER_STARTER = "Starter";
var TIER_PRO = "Pro";
var TIER_OPERATOR = "OPERATOR";
var PLAN_DISPLAY_PRO = "PRO";
var PLAN_DISPLAY_PRO_ADMIN = "PRO(운영자)";
var PLAN_DISPLAY_ADMIN = "운영자";
var PLAN_OPTIONS_V72 = [
  TIER_LEAD,
  TIER_STARTER,
  PLAN_DISPLAY_PRO,
  PLAN_DISPLAY_ADMIN
];
var PLAN_OPTIONS_V71 = PLAN_OPTIONS_V72;

var ROLE_MASTER = "마스터";
var ROLE_ADMIN = "관리자";
var ROLE_DISPLAY_MASTER = "👑 마스터";
var ROLE_DISPLAY_ADMIN = "↳ 관리자";

var CONFIRM_UNCHECKED = "미확인";
var CONFIRM_DRAFT_REVIEW = "시안검토중";
var CONFIRM_DRAFT_REVISION = "시안수정요청";
var CONFIRM_REQUESTED = "결제·세팅요청";
var CONFIRM_REVISION_REQUESTED = "수정요청";
var CONFIRM_DONE = "세팅완료";
var SETTING_STATUS_OPTIONS_V64 = [
  CONFIRM_UNCHECKED,
  CONFIRM_DRAFT_REVIEW,
  CONFIRM_DRAFT_REVISION,
  CONFIRM_REQUESTED,
  CONFIRM_REVISION_REQUESTED,
  CONFIRM_DONE
];
var DRAFT_FREE_EDIT_LIMIT = 3;
var FREE_EDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 레거시 호환 상수 (V6.4는 시안 3회 무료 -> 세팅 요청 확정 -> 이후 1회 차감)

var QUOTA_LIMIT_LEAD_TOTAL = 2;
var QUOTA_LIMIT_STARTER_MONTHLY = 2;
var QUOTA_LIMIT_PRO_MONTHLY = 10;
var QUOTA_LIMIT_OPERATOR_UNLIMITED = 9999;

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

// V10.3 일일 무료 전문가 세팅 슬롯 캡(Daily Cap) & 토스페이먼츠 표준 주문 카탈로그
var DAILY_FREE_CONCIERGE_LIMIT_DEFAULT = 3;
var DAILY_FREE_CONCIERGE_PROP_KEY = "GMT_V103_DAILY_FREE_CONCIERGE_SLOTS";
var V103_PAYMENT_ORDERS_PROP_KEY = "GMT_V103_PAYMENT_ORDERS";
var V103_PAYMENT_SKU_CATALOG = {
  membership_annual: {
    sku: "membership_annual",
    amount: 290000,
    orderName: "고마워톡 연간 멤버십 (2개월 무료 · 최저 실비 발송 · 패스트트랙 · 추가세팅 59,000원 해금)",
    grantsTier: "membership_annual",
    requiresAnnualMembership: false
  },
  membership_monthly: {
    sku: "membership_monthly",
    amount: 29000,
    orderName: "고마워톡 월간 멤버십 (최저 실비 발송 · 패스트트랙)",
    grantsTier: "membership_monthly",
    requiresAnnualMembership: false
  },
  concierge_single_general: {
    sku: "concierge_single_general",
    amount: 149000,
    orderName: "고마워톡 전문가 맞춤 캠페인 추가 세팅 (일반/월간 회원 정가)",
    grantsTier: "",
    requiresAnnualMembership: false
  },
  concierge_single_annual_member: {
    sku: "concierge_single_annual_member",
    amount: 59000,
    orderName: "고마워톡 연간 멤버십 전용 전문가 추가 세팅 (특혜가)",
    grantsTier: "",
    requiresAnnualMembership: true
  },
  annual_plus_concierge_bundle: {
    sku: "annual_plus_concierge_bundle",
    amount: 349000,
    orderName: "고마워톡 연간 멤버십 + 전문가 추가 세팅 1건 동시 패키지",
    grantsTier: "membership_annual",
    requiresAnnualMembership: false
  }
};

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

// V5.5 관제탑 심플 12열(+13열 숨김 _SYS_META) 표준 헤더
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
  "완료",
  "비고",
  "_SYS_META"
];
var HISTORY_HEADERS_V5 = [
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
  "관제탑 이동",
  "비고",
  "_SYS_META"
];
var CONTROL_VISIBLE_COL_COUNT_V5 = 12;
var CONTROL_TOTAL_COL_COUNT_V5 = 13;
var CONTROL_SYS_META_HEADER = "_SYS_META";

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

var CONTROL_ROW_HEIGHT_PX = 36;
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

function buildServerBusyResponse_() {
  var msg = "잠시 요청이 몰리고 있습니다. 2~3초 후 다시 시도해 주세요.";
  return {
    ok: false,
    code: "SERVER_BUSY",
    message: msg,
    error: msg
  };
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

/**
 * [V6.1.1] 인코딩 깨짐 오염 문자열("??", "???", "\uFFFD" 포함 등) 방어 헬퍼
 *  - 공백 제외 전체가 물음표(/^\?+$/)이거나 유니코드 대체문자(\uFFFD) 포함 시 빈 문자열("")로 정제
 */
function sanitizeCorruptedText_(val) {
  var s = cellToCleanString_(val);
  if (!s) return "";
  if (s.indexOf("\uFFFD") !== -1) return "";
  var compact = s.replace(/\s+/g, "");
  if (!compact || /^\?+$/.test(compact)) return "";
  return s;
}

function getUtf8Charset_() {
  return (typeof Utilities !== "undefined" && Utilities && Utilities.Charset && Utilities.Charset.UTF_8)
    ? Utilities.Charset.UTF_8
    : "UTF-8";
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

function isAdminPlanLabel_(raw) {
  var s = String(raw === null || raw === undefined ? "" : raw).trim().toLowerCase();
  if (!s) return false;
  return (
    s === "operator" ||
    s.indexOf("admin") !== -1 ||
    s.indexOf("운영자") !== -1 ||
    s.indexOf("master") !== -1 ||
    s.indexOf("마스터") !== -1
  );
}

function getAdminKakaoIdsList_() {
  var raw = String(getProp_("ADMIN_KAKAO_IDS", "") || "").trim();
  if (!raw) return [];
  var parts = raw.split(/[,;\r\n]+/);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var id = String(parts[i] || "").trim();
    if (id) out.push(id);
  }
  return out;
}

function isAdminKakaoId_(kakaoId) {
  var uid = cellToCleanString_(kakaoId);
  if (!uid) return false;
  var list = getAdminKakaoIdsList_();
  for (var i = 0; i < list.length; i++) {
    if (list[i] === uid) return true;
  }
  return false;
}

function isAdminOperator_(callerAuth, lookupOpt) {
  var auth = callerAuth || {};
  var uid = cellToCleanString_(auth.kakaoId || auth.kakao_user_id || "");
  if (uid && isAdminKakaoId_(uid)) return true;
  var lk = lookupOpt || null;
  if (lk) {
    if (lk.isAdminOperator === true) return true;
    if (lk.latestProfileRecord && (lk.latestProfileRecord.isAdminOperator === true || isAdminPlanLabel_(lk.latestProfileRecord.rawPlan))) {
      return true;
    }
    var matched = (lk.controlMatchedRecords || []).concat(lk.historyMatchedRecords || []);
    for (var j = 0; j < matched.length; j++) {
      var mRec = matched[j];
      if (mRec && (mRec.isAdminOperator === true || isAdminPlanLabel_(mRec.rawPlan))) {
        return true;
      }
    }
  }
  return false;
}

function normalizeTier_(raw) {
  var s = String(raw === null || raw === undefined ? "" : raw).trim().toLowerCase();
  if (isAdminPlanLabel_(s)) return TIER_OPERATOR;
  if (s === "pro" || s.indexOf("pro(") === 0 || s.indexOf("pro/") === 0 || s.indexOf("pro ") === 0 || s === "membership_monthly" || s === "membership_annual" || s.indexOf("멤버십") !== -1) return TIER_PRO;
  if (s === "starter" || s === "general" || s === "일반 회원" || s === "일반회원") return TIER_STARTER;
  return TIER_LEAD;
}

function normalizeV10PlanTier_(rawV10, sheetTier, isOpFlag) {
  if (isOpFlag === true || normalizeTier_(sheetTier) === TIER_OPERATOR) return "operator";
  var s = String(rawV10 === null || rawV10 === undefined ? "" : rawV10).trim().toLowerCase();
  if (s === "operator" || s.indexOf("운영자") !== -1 || s.indexOf("admin") !== -1) return "operator";
  if (s === "membership_annual" || s.indexOf("연간") !== -1 || s.indexOf("annual") !== -1) return "membership_annual";
  if (s === "membership_monthly" || s.indexOf("월간") !== -1 || s.indexOf("monthly") !== -1) return "membership_monthly";
  if (s === "general" || s.indexOf("일반") !== -1) return "general";
  var st = normalizeTier_(sheetTier);
  if (st === TIER_PRO) return "membership_monthly";
  return "general";
}

function getDailyFreeConciergeLimit_() {
  var raw = getProp_("DAILY_FREE_CONCIERGE_LIMIT", "");
  var n = parseInt(raw, 10);
  return (isFinite(n) && n > 0) ? n : DAILY_FREE_CONCIERGE_LIMIT_DEFAULT;
}

function readDailyFreeConciergeStore_() {
  var raw = getProp_(DAILY_FREE_CONCIERGE_PROP_KEY, "");
  if (!raw) return {};
  try {
    var parsed = JSON.parse(raw);
    return (parsed && typeof parsed === "object") ? parsed : {};
  } catch (e) {
    return {};
  }
}

function getDailyFreeConciergeSlotStatus_(dateKeyOpt) {
  var dateKst = cellToCleanString_(dateKeyOpt || "") || getCurrentDateKey_();
  var limit = getDailyFreeConciergeLimit_();
  var store = readDailyFreeConciergeStore_();
  var used = Math.max(0, parseInt(store[dateKst], 10) || 0);
  var remaining = Math.max(0, limit - used);
  return {
    ok: true,
    dateKst: dateKst,
    limit: limit,
    used: used,
    remaining: remaining,
    isClosed: remaining <= 0
  };
}

function consumeDailyFreeConciergeSlot_(dateKeyOpt) {
  var dateKst = cellToCleanString_(dateKeyOpt || "") || getCurrentDateKey_();
  var limit = getDailyFreeConciergeLimit_();
  var store = readDailyFreeConciergeStore_();
  var used = Math.max(0, parseInt(store[dateKst], 10) || 0);
  if (used >= limit) {
    return {
      ok: false,
      errorCode: "DAILY_FREE_SLOT_CLOSED",
      dateKst: dateKst,
      limit: limit,
      used: used,
      remaining: 0,
      isClosed: true,
      message: "오늘의 무료 전문가 세팅 슬롯이 마감되었습니다."
    };
  }
  var nextUsed = used + 1;
  store[dateKst] = nextUsed;
  var keys = Object.keys(store).sort();
  if (keys.length > 7) {
    for (var i = 0; i < keys.length - 7; i++) {
      delete store[keys[i]];
    }
  }
  setProp_(DAILY_FREE_CONCIERGE_PROP_KEY, JSON.stringify(store));
  var nextRem = Math.max(0, limit - nextUsed);
  return {
    ok: true,
    dateKst: dateKst,
    limit: limit,
    used: nextUsed,
    remaining: nextRem,
    isClosed: nextRem <= 0
  };
}

function readV103PaymentOrdersStore_() {
  var raw = getProp_(V103_PAYMENT_ORDERS_PROP_KEY, "");
  if (!raw) return {};
  try {
    var parsed = JSON.parse(raw);
    return (parsed && typeof parsed === "object") ? parsed : {};
  } catch (e) {
    return {};
  }
}

function saveV103PaymentOrderRecord_(orderRec) {
  if (!orderRec || !orderRec.orderId) return;
  var store = readV103PaymentOrdersStore_();
  store[orderRec.orderId] = orderRec;
  var keys = Object.keys(store);
  if (keys.length > 50) {
    keys.sort();
    for (var i = 0; i < keys.length - 50; i++) {
      delete store[keys[i]];
    }
  }
  setProp_(V103_PAYMENT_ORDERS_PROP_KEY, JSON.stringify(store));
}

function findV103PaymentOrderRecord_(orderId) {
  var oid = cellToCleanString_(orderId || "");
  if (!oid) return null;
  var store = readV103PaymentOrdersStore_();
  return store[oid] || null;
}

function appendV10NoteTags_(existingNote, v10PlanTier, queueLane, paidOrderId) {
  var note = String(existingNote || "").trim();
  var tags = [];
  if (v10PlanTier === "membership_annual") {
    tags.push("[멤버십-연간·패스트트랙]");
  } else if (v10PlanTier === "membership_monthly") {
    tags.push("[멤버십-월간]");
  } else if (v10PlanTier === "general") {
    tags.push("[일반회원]");
  }
  if (queueLane === "welcome_daily_slot") {
    tags.push("[웰컴무료슬롯]");
  }
  if (paidOrderId) {
    tags.push("[주문:" + paidOrderId + "]");
  }
  for (var i = 0; i < tags.length; i++) {
    if (note.indexOf(tags[i]) === -1) {
      note = note ? (tags[i] + " " + note) : tags[i];
    }
  }
  return note;
}

function isOperatorTier_(tier) {
  return normalizeTier_(tier) === TIER_OPERATOR;
}

function isChannelSharedTier_(tier) {
  var t = normalizeTier_(tier);
  return (t === TIER_PRO || t === TIER_OPERATOR);
}

function formatPlanDisplay_(tier, rawPlanOpt) {
  var rp = cellToCleanString_(rawPlanOpt || "");
  if (rp && isAdminPlanLabel_(rp)) return PLAN_DISPLAY_ADMIN;
  var t = normalizeTier_(tier);
  if (t === TIER_OPERATOR) return PLAN_DISPLAY_ADMIN;
  if (t === TIER_PRO) return PLAN_DISPLAY_PRO;
  if (t === TIER_STARTER) return TIER_STARTER;
  return TIER_LEAD;
}

function isPaidTier_(tier) {
  var t = normalizeTier_(tier);
  return (t === TIER_STARTER || t === TIER_PRO || t === TIER_OPERATOR);
}

function tierRank_(tier) {
  var t = normalizeTier_(tier);
  if (t === TIER_OPERATOR) return 4;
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
  if (tierOpt !== undefined && tierOpt !== null && !isChannelSharedTier_(tierOpt)) {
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

function formatUsageDisplay_(tier, personalTotalUsed, personalMonthlyUsed, channelMonthlyUsed, channelMemberCount, personalFreeActions) {
  var t = normalizeTier_(tier);
  var pTot = Math.max(0, parseInt(personalTotalUsed, 10) || 0);
  var pMon = Math.max(0, parseInt(personalMonthlyUsed, 10) || 0);
  var chMon = Math.max(0, parseInt(channelMonthlyUsed, 10) || 0);
  var members = Math.max(1, parseInt(channelMemberCount, 10) || 1);
  var pFree = Math.max(0, parseInt(personalFreeActions, 10) || 0);
  if (t === TIER_OPERATOR) {
    return pMon + "회 (무제한)";
  }
  if (t === TIER_PRO) {
    if (members > 1 || chMon !== pMon || pFree > 0) {
      if (pFree > 0) {
        return chMon + "/" + QUOTA_LIMIT_PRO_MONTHLY + "회 (본인 " + pMon + " · 수정참여 " + pFree + ")";
      }
      return chMon + "/" + QUOTA_LIMIT_PRO_MONTHLY + "회 (본인 " + pMon + ")";
    }
    return chMon + "/" + QUOTA_LIMIT_PRO_MONTHLY + "회";
  }
  if (t === TIER_STARTER) {
    return pMon + "/" + QUOTA_LIMIT_STARTER_MONTHLY + "회";
  }
  return pTot + "/" + QUOTA_LIMIT_LEAD_TOTAL + "회";
}

function resolveActorRoleLabel_(roleRaw, planRaw, isAdminFlag) {
  if (isAdminFlag === true || normalizeTier_(planRaw) === TIER_OPERATOR || isAdminPlanLabel_(planRaw) || String(roleRaw || "").indexOf("운영자") !== -1) {
    return "운영자";
  }
  var normRole = normalizeRole_(roleRaw, planRaw);
  return normRole === ROLE_ADMIN ? "관리자" : "마스터";
}

function buildMemberRoleDirectory_(records) {
  var dir = {
    byKakaoId: {},
    byPhone: {},
    byChannelName: {},
    byName: {}
  };
  var list = Array.isArray(records) ? records : [];
  function putIfBetter_(mapObj, key, roleLabel, priority, ts) {
    if (!key) return;
    var cur = mapObj[key];
    if (!cur || priority > cur.priority || (priority === cur.priority && ts >= cur.ts)) {
      mapObj[key] = { roleLabel: roleLabel, priority: priority, ts: ts };
    }
  }
  for (var i = 0; i < list.length; i++) {
    var rec = list[i];
    if (!rec || typeof rec !== "object") continue;
    var uid = cellToCleanString_(rec.kakaoId || "");
    var ph = normalizePhone_(rec.phone || "");
    var phValid = isValidPhoneForMatch_(ph);
    var rName = cellToCleanString_(rec.realName || "");
    var chKey = normalizeChannelKey_(rec.channelName || "", rec.channelId || "");
    var priority = (rec._sourceSheet === "HISTORY") ? 1 : 2;
    var ts = getEffectiveSortTimestampMs_(rec) || parseTimestampMs_(rec.createdAt) || i;
    var roleLabel = resolveActorRoleLabel_(rec.role, rec.plan, rec.isAdminOperator === true || isAdminPlanLabel_(rec.rawPlan || rec.plan));
    if (uid) putIfBetter_(dir.byKakaoId, uid, roleLabel, priority, ts);
    if (phValid) putIfBetter_(dir.byPhone, ph, roleLabel, priority, ts);
    if (rName) {
      var nameKey = rName.toLowerCase();
      if (chKey && !isUnassignedChannelKey_(chKey)) {
        putIfBetter_(dir.byChannelName, chKey + "::" + nameKey, roleLabel, priority, ts);
      }
      putIfBetter_(dir.byName, nameKey, roleLabel, priority, ts);
    }
  }
  return dir;
}

function resolveActorRoleFromDirectory_(actorObj, dir, hostRec) {
  var a = (actorObj && typeof actorObj === "object") ? actorObj : {};
  var d = (dir && typeof dir === "object") ? dir : null;
  if (d) {
    var uid = cellToCleanString_(a.actorKakaoId || a.kakaoId || a.kakao_user_id || "");
    if (uid && d.byKakaoId && d.byKakaoId[uid]) {
      return d.byKakaoId[uid].roleLabel;
    }
    var ph = normalizePhone_(a.actorPhone || a.phone || "");
    if (isValidPhoneForMatch_(ph) && d.byPhone && d.byPhone[ph]) {
      return d.byPhone[ph].roleLabel;
    }
    var aName = cellToCleanString_(a.actorName || a.name || a.realName || "");
    if (aName) {
      var nKey = aName.toLowerCase();
      var hostCk = hostRec ? normalizeChannelKey_(hostRec.channelName || "", hostRec.channelId || "") : "";
      if (hostCk && !isUnassignedChannelKey_(hostCk) && d.byChannelName && d.byChannelName[hostCk + "::" + nKey]) {
        return d.byChannelName[hostCk + "::" + nKey].roleLabel;
      }
      if (d.byName && d.byName[nKey]) {
        return d.byName[nKey].roleLabel;
      }
    }
  }
  var fallbackPlan = a.plan || a.tier || (hostRec ? hostRec.plan : "");
  var fallbackAdmin = (a.isAdmin === true || a.isAdminOperator === true);
  return resolveActorRoleLabel_(a.actorRole || a.role || (hostRec ? hostRec.role : ""), fallbackPlan, fallbackAdmin);
}

function enrichActorEntryWithMemberRole_(actorObj, dir, hostRec) {
  if (!actorObj || typeof actorObj !== "object") return null;
  var copy = {};
  var ks = Object.keys(actorObj);
  for (var i = 0; i < ks.length; i++) {
    copy[ks[i]] = actorObj[ks[i]];
  }
  copy.actorRole = resolveActorRoleFromDirectory_(copy, dir, hostRec);
  return copy;
}

function enrichActorHistoryList_(historyList, dir, hostRec) {
  if (!Array.isArray(historyList)) return [];
  var out = [];
  for (var i = 0; i < historyList.length; i++) {
    var enriched = enrichActorEntryWithMemberRole_(historyList[i], dir, hostRec);
    if (enriched) out.push(enriched);
  }
  return out;
}

function resolveRecordActorsWithDirectory_(rec, dir, fallbackCreatedAt) {
  var r = rec || {};
  var lastDiff = (r.lastPartnerDiff && typeof r.lastPartnerDiff === "object") ? r.lastPartnerDiff : null;
  var realName = cellToCleanString_(r.realName || r.kakaoNickname || "");
  var rawCreated = (r.createdBy && typeof r.createdBy === "object")
    ? r.createdBy
    : (realName ? {
        action: "submit_campaign",
        actorKakaoId: r.kakaoId || "",
        actorPhone: normalizePhone_(r.phone || ""),
        actorName: realName,
        actorNickname: r.kakaoNickname || "",
        actorRole: resolveActorRoleLabel_(r.role, r.plan, r.isAdminOperator),
        at: fallbackCreatedAt || r.originalCreatedAt || r.createdAt || "",
        charged: 1,
        changedCount: 0
      } : null);
  var rawModified = (r.lastModifiedBy && typeof r.lastModifiedBy === "object")
    ? r.lastModifiedBy
    : ((lastDiff && lastDiff.revisedByName) ? {
        action: "submit_partner_revision",
        actorKakaoId: lastDiff.revisedByKakaoId || "",
        actorPhone: normalizePhone_(lastDiff.revisedByPhone || ""),
        actorName: lastDiff.revisedByName,
        actorNickname: lastDiff.revisedByNickname || "",
        actorRole: resolveActorRoleLabel_(lastDiff.revisedByRole, r.plan, false),
        at: lastDiff.revisedAt || "",
        charged: (Number(lastDiff.creditCost) > 0 ? 1 : 0),
        changedCount: lastDiff.changedCount || 0
      } : null);
  var rawConfirmed = (r.confirmedBy && typeof r.confirmedBy === "object")
    ? r.confirmedBy
    : ((r.settingConfirmed && r.settingRequestedBy) ? {
        action: "request_admin_setting",
        actorKakaoId: (rawModified && rawModified.actorName === r.settingRequestedBy && rawModified.actorKakaoId)
          ? rawModified.actorKakaoId
          : ((rawCreated && rawCreated.actorName === r.settingRequestedBy && rawCreated.actorKakaoId) ? rawCreated.actorKakaoId : ""),
        actorPhone: (rawModified && rawModified.actorName === r.settingRequestedBy && rawModified.actorPhone)
          ? rawModified.actorPhone
          : ((rawCreated && rawCreated.actorName === r.settingRequestedBy && rawCreated.actorPhone) ? rawCreated.actorPhone : ""),
        actorName: r.settingRequestedBy,
        actorNickname: "",
        actorRole: "",
        at: r.settingRequestedAt || "",
        charged: 0,
        changedCount: 0
      } : null);
  return {
    createdBy: enrichActorEntryWithMemberRole_(rawCreated, dir, r),
    lastModifiedBy: enrichActorEntryWithMemberRole_(rawModified, dir, r),
    confirmedBy: enrichActorEntryWithMemberRole_(rawConfirmed, dir, r),
    actorHistory: enrichActorHistoryList_(r.actorHistory, dir, r)
  };
}

function recordActorAction_(rec, entry, dirOpt) {
  if (!rec || !entry) return [];
  var finalEntry = dirOpt ? enrichActorEntryWithMemberRole_(entry, dirOpt, rec) : entry;
  return appendActorHistoryToRecord_(rec, finalEntry);
}

function buildActorEntry_(action, actorInfo, opts) {
  var info = actorInfo || {};
  var options = opts || {};
  var roleLabel = resolveActorRoleLabel_(info.actorRole || info.role, info.plan || info.tier, info.isAdmin === true || info.isAdminOperator === true);
  var nameVal = cellToCleanString_(info.actorName || info.name || info.realName || info.actorNickname || info.kakaoNickname || "파트너");
  var nickVal = sanitizeCorruptedText_(cellToCleanString_(info.actorNickname || info.kakaoNickname || ""));
  var atVal = cellToCleanString_(options.at || info.at || formatDateKst_(new Date(), "yyyy-MM-dd HH:mm"));
  var chargedNum = (Number(options.charged !== undefined ? options.charged : info.charged) > 0) ? 1 : 0;
  var changedNum = Math.max(0, parseInt(options.changedCount !== undefined ? options.changedCount : info.changedCount, 10) || 0);
  return {
    action: cellToCleanString_(action || info.action || "submit_campaign"),
    actorKakaoId: cellToCleanString_(info.actorKakaoId || info.kakaoId || info.kakao_user_id || ""),
    actorPhone: normalizePhone_(info.actorPhone || info.phone || ""),
    actorName: nameVal,
    actorNickname: nickVal,
    actorRole: roleLabel,
    at: atVal,
    charged: chargedNum,
    changedCount: changedNum
  };
}

function formatActorBadgeText_(actorObj) {
  if (!actorObj || typeof actorObj !== "object") return "";
  var role = cellToCleanString_(actorObj.actorRole || actorObj.role || "마스터");
  var name = cellToCleanString_(actorObj.actorName || actorObj.name || actorObj.actorNickname || "파트너");
  if (role === "운영자") return "🛡️ 운영자 " + name;
  if (role === "관리자") return "↳ 관리자 " + name;
  return "👑 마스터 " + name;
}

function formatActorShortText_(actorObj) {
  if (!actorObj || typeof actorObj !== "object") return "";
  var role = cellToCleanString_(actorObj.actorRole || actorObj.role || "마스터");
  var name = cellToCleanString_(actorObj.actorName || actorObj.name || actorObj.actorNickname || "파트너");
  return role + " " + name;
}

function buildActorSummaryTag_(rec, memberRoleDirOpt) {
  if (!rec || typeof rec !== "object") return "";
  var resolved = resolveRecordActorsWithDirectory_(rec, memberRoleDirOpt || null, rec.originalCreatedAt || rec.createdAt || "");
  var created = resolved.createdBy;
  var modified = resolved.lastModifiedBy;
  var confirmed = resolved.confirmedBy;

  var parts = [];
  if (created && created.actorName) {
    parts.push("최초 " + formatActorShortText_(created));
  }
  if (modified && modified.actorName) {
    var cnt = Math.max(0, parseInt(modified.changedCount || (rec.lastPartnerDiff && rec.lastPartnerDiff.changedCount) || 0, 10) || 0);
    parts.push("수정 " + formatActorShortText_(modified) + (cnt > 0 ? ("(" + cnt + "건)") : ""));
  }
  if (confirmed && confirmed.actorName) {
    parts.push("확정 " + formatActorShortText_(confirmed));
  }
  if (parts.length === 0) return "";
  return "[작업: " + parts.join(" → ") + "]";
}

function upsertActorNoteSummary_(existingNote, rec) {
  var base = String(existingNote || "")
    .replace(/\s*\[작업:[^\]]*\]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  var tag = buildActorSummaryTag_(rec);
  if (!tag) return base;
  return base ? (base + " " + tag) : tag;
}

function appendActorHistoryToRecord_(rec, entry) {
  if (!rec || !entry) return [];
  if (!Array.isArray(rec.actorHistory)) rec.actorHistory = [];
  rec.actorHistory.push(entry);
  if (rec.actorHistory.length > 30) {
    rec.actorHistory = rec.actorHistory.slice(rec.actorHistory.length - 30);
  }
  if (entry.action === "submit_campaign" || entry.action === "clone_partner_campaign") {
    if (!rec.createdBy) rec.createdBy = entry;
  } else if (entry.action === "submit_partner_revision") {
    rec.lastModifiedBy = entry;
  } else if (entry.action === "request_admin_setting" || entry.action === "confirm_proposal") {
    rec.confirmedBy = entry;
  }
  rec.note = upsertActorNoteSummary_(rec.note, rec);
  return rec.actorHistory;
}

function appendActorHistoryToCampaignJson_(jsonObj, entry, recOpt) {
  if (!jsonObj || typeof jsonObj !== "object" || !entry) return jsonObj;
  if (!jsonObj.meta || typeof jsonObj.meta !== "object") jsonObj.meta = {};
  if (!Array.isArray(jsonObj.meta.actor_history)) jsonObj.meta.actor_history = [];
  jsonObj.meta.actor_history.push(entry);
  if (jsonObj.meta.actor_history.length > 40) {
    jsonObj.meta.actor_history = jsonObj.meta.actor_history.slice(jsonObj.meta.actor_history.length - 40);
  }
  if (entry.action === "submit_campaign" || entry.action === "clone_partner_campaign") {
    if (!jsonObj.meta.created_by) jsonObj.meta.created_by = entry;
  } else if (entry.action === "submit_partner_revision") {
    jsonObj.meta.last_modified_by = entry;
  } else if (entry.action === "request_admin_setting" || entry.action === "confirm_proposal") {
    jsonObj.meta.confirmed_by = entry;
  }
  if (recOpt && typeof recOpt === "object") {
    if (recOpt.createdBy && !jsonObj.meta.created_by) jsonObj.meta.created_by = recOpt.createdBy;
    if (recOpt.lastModifiedBy && !jsonObj.meta.last_modified_by) jsonObj.meta.last_modified_by = recOpt.lastModifiedBy;
    if (recOpt.confirmedBy && !jsonObj.meta.confirmed_by) jsonObj.meta.confirmed_by = recOpt.confirmedBy;
  }
  return jsonObj;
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
  var utf8 = getUtf8Charset_();
  var payloadObj = {
    uid: String(kakaoUserId || ""),
    name: sanitizeCorruptedText_(name || ""),
    phone: normalizePhone_(phone || ""),
    nick: sanitizeCorruptedText_(kakaoNickname || ""),
    ym: getCurrentYearMonth_()
  };
  var payloadB64 = Utilities.base64EncodeWebSafe(JSON.stringify(payloadObj), utf8);
  var sigBytes = Utilities.computeHmacSha256Signature(payloadB64, getTokenSigningSecret_(), utf8);
  var sigB64 = Utilities.base64EncodeWebSafe(sigBytes);
  return payloadB64 + "." + sigB64;
}

function verifyUserToken_(tokenStr) {
  try {
    var utf8 = getUtf8Charset_();
    var s = String(tokenStr || "").trim();
    var dotIdx = s.indexOf(".");
    if (dotIdx <= 0) return null;
    var payloadB64 = s.slice(0, dotIdx);
    var sigB64 = s.slice(dotIdx + 1);
    var expectedBytes = Utilities.computeHmacSha256Signature(payloadB64, getTokenSigningSecret_(), utf8);
    var expectedSig = Utilities.base64EncodeWebSafe(expectedBytes);
    if (sigB64 !== expectedSig) return null;
    var decodedBytes = Utilities.base64DecodeWebSafe(payloadB64);
    var jsonText = Utilities.newBlob(decodedBytes).getDataAsString("UTF-8");
    var parsed = JSON.parse(jsonText);
    if (parsed && typeof parsed === "object") {
      if (parsed.nick !== undefined) parsed.nick = sanitizeCorruptedText_(parsed.nick);
      if (parsed.name !== undefined) parsed.name = sanitizeCorruptedText_(parsed.name);
    }
    return parsed;
  } catch (e) {
    Logger.log("[verifyUserToken_ ERROR] " + e);
    return null;
  }
}

function buildProposalUrl_(fileId) {
  // V8.0: 신규 발급 캠페인 확인 링크·제안서 URL·구글챗 알림 링크를 InterviewBot.html?edit=<fileId>로 통일
  var unified = buildPartnerEditUrl_(fileId);
  if (unified) return unified;
  var fid = String(fileId || "").trim();
  return "InterviewBot.html?edit=" + encodeURIComponent(fid);
}

function buildPartnerEditUrl_(fileId) {
  var fid = String(fileId || "").trim();
  if (!fid) return "";
  var base = getProp_("INTERVIEW_BOT_URL", "");
  if (!base) {
    var builderUrl = getProp_("BUILDER_URL", "");
    if (builderUrl && builderUrl.indexOf("LandingBuilder.html") !== -1) {
      base = builderUrl.replace("LandingBuilder.html", "InterviewBot.html");
    }
  }
  if (!base) {
    var propUrl = getProp_("PROPOSAL_URL", "");
    if (propUrl && propUrl.indexOf("Proposal.html") !== -1) {
      base = propUrl.replace("Proposal.html", "InterviewBot.html");
    }
  }
  if (!base) {
    base = "https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html";
  }
  var sep = (base.indexOf("?") === -1) ? "?" : "&";
  return base + sep + "edit=" + encodeURIComponent(fid);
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
    complete: matchHeaderIndex_(headers, ["완료", "완료이동", "아카이브"]),
    moveToControl: matchHeaderIndex_(headers, ["관제탑 이동", "관제탑이동", "관제탑 복귀", "관제탑복귀"]),
    note: matchHeaderIndex_(headers, ["비고", "운영자비고", "운영자메모"]),
    sysMeta: matchHeaderIndex_(headers, ["_SYS_META"]),
    // 레거시 V2.3 / 구 캠페인접수이력(V2.5) 컬럼 하위 호환 인덱스
    kakaoId: matchHeaderIndex_(headers, ["kakao_user_id", "카카오ID"]),
    industry: matchHeaderIndex_(headers, ["업종"]),
    round: matchHeaderIndex_(headers, ["회차"]),
    totalUsed: matchHeaderIndex_(headers, ["누적사용횟수"]),
    monthlyUsed: matchHeaderIndex_(headers, ["당월사용횟수"]),
    lastMonth: matchHeaderIndex_(headers, ["최근사용월(YYYY-MM)", "최근사용월"]),
    proposalUrl: matchHeaderIndex_(headers, ["제안서고유URL"]),
    revisionMemo: matchHeaderIndex_(headers, ["고객1회수정메모", "고객수정메모"]),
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
  var isV55 = isSimpleV5 && (map.complete !== -1 || map.moveToControl !== -1);
  var isHistorySchema = (map.moveToControl !== -1);
  var colCount = isV55
    ? Math.max(CONTROL_TOTAL_COL_COUNT_V5, lastNonEmptyHeaderCol)
    : (isSimpleV5
      ? Math.max((map.sysMeta !== -1 ? (map.sysMeta + 1) : 12), lastNonEmptyHeaderCol)
      : Math.max(lastNonEmptyHeaderCol, map.externalMapping !== -1 ? CONTROL_HEADERS_V23.length : HISTORY_HEADERS_V25.length));

  return {
    headerRow: hRow,
    dataStartRow: hRow + 1,
    headers: headers,
    map: map,
    isSimpleV5: isSimpleV5,
    isV55: isV55,
    isHistorySchema: isHistorySchema,
    colCount: colCount,
    visibleColCount: (map.sysMeta !== -1) ? map.sysMeta : (isV55 ? CONTROL_VISIBLE_COL_COUNT_V5 : (isSimpleV5 ? 11 : Math.min(colCount, CONTROL_HEADERS_V23.length)))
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
  var kakaoNickname = sanitizeCorruptedText_(m.kakaoNickname !== -1 ? readCellByMap_(rowArr, m.kakaoNickname) : "") || sanitizeCorruptedText_(meta.kakaoNickname);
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
    result.kakaoNickname = sanitizeCorruptedText_(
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
  var metaRawPlan = cellToCleanString_(meta.rawPlan || "");
  var isAdminOpRow = rawPlanStr !== ""
    ? isAdminPlanLabel_(rawPlanStr)
    : (isAdminPlanLabel_(metaRawPlan) || (meta.isAdminOperator === true) || normalizeTier_(meta.plan) === TIER_OPERATOR);
  var plan = isAdminOpRow
    ? TIER_OPERATOR
    : normalizeTier_(rawPlanStr !== "" ? rawPlanStr : (meta.plan || TIER_LEAD));

  var channelName = cellToCleanString_(m.channelName !== -1 ? readCellByMap_(rowArr, m.channelName) : "") || cellToCleanString_(meta.channelName);
  var channelId = cellToCleanString_(meta.channelId);
  var channelKey = normalizeChannelKey_(channelName, channelId);

  var rawRole = (m.role !== -1) ? cellToCleanString_(readCellByMap_(rowArr, m.role)) : cellToCleanString_(meta.role || ROLE_MASTER);
  var role = normalizeRole_(rawRole, plan);

  var realName = cellToCleanString_(m.realName !== -1 ? readCellByMap_(rowArr, m.realName) : "") || cellToCleanString_(meta.realName);
  var kakaoNickname = sanitizeCorruptedText_(m.kakaoNickname !== -1 ? readCellByMap_(rowArr, m.kakaoNickname) : "") || sanitizeCorruptedText_(meta.kakaoNickname);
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

  var prevSettingStatus = cellToCleanString_(meta.prevSettingStatus);
  var completedAt = cellToCleanString_(meta.completedAt);
  var completedAtMs = (typeof meta.completedAtMs === "number" && Number.isFinite(meta.completedAtMs) && meta.completedAtMs > 0)
    ? meta.completedAtMs
    : 0;
  var originalCreatedAt = formatCellTimestamp_(meta.originalCreatedAt || "");
  var cloudSavedAt = cellToCleanString_(meta.cloudSavedAt);
  var postCompleteEditCount = (typeof meta.postCompleteEditCount === "number" && Number.isFinite(meta.postCompleteEditCount))
    ? Math.max(0, Math.floor(meta.postCompleteEditCount))
    : 0;
  var draftEditCount = (typeof meta.draftEditCount === "number" && Number.isFinite(meta.draftEditCount))
    ? Math.max(0, Math.floor(meta.draftEditCount))
    : 0;
  var settingConfirmed = (meta.settingConfirmed === true);
  var settingRequestedAt = cellToCleanString_(meta.settingRequestedAt);
  var settingRequestedBy = cellToCleanString_(meta.settingRequestedBy);
  var freeEditUsedAt = cellToCleanString_(meta.freeEditUsedAt);
  var paidRevisionHistory = Array.isArray(meta.paidRevisionHistory)
    ? meta.paidRevisionHistory.map(function (x) { return formatCellTimestamp_(x); }).filter(Boolean)
    : [];
  var campaignTitle = cellToCleanString_(meta.campaignTitle);
  var lastPartnerDiff = (meta.lastPartnerDiff && typeof meta.lastPartnerDiff === "object") ? meta.lastPartnerDiff : null;
  var clonedFromFileId = cellToCleanString_(meta.clonedFromFileId);
  var v55RowMode = cellToCleanString_(meta.v55RowMode);
  var legacyMonthlyBonus = (typeof meta.legacyMonthlyBonus === "number" && Number.isFinite(meta.legacyMonthlyBonus))
    ? Math.max(0, Math.floor(meta.legacyMonthlyBonus))
    : null;
  var legacyTotalBonus = (typeof meta.legacyTotalBonus === "number" && Number.isFinite(meta.legacyTotalBonus))
    ? Math.max(0, Math.floor(meta.legacyTotalBonus))
    : null;
  var legacyBonusMonth = normalizeYearMonth_(meta.legacyBonusMonth || "");
  var createdAtMs = (typeof meta.createdAtMs === "number" && Number.isFinite(meta.createdAtMs) && meta.createdAtMs > 0)
    ? meta.createdAtMs
    : 0;
  var actorHistory = Array.isArray(meta.actorHistory) ? meta.actorHistory.slice() : [];
  var createdBy = (meta.createdBy && typeof meta.createdBy === "object") ? meta.createdBy : null;
  var lastModifiedBy = (meta.lastModifiedBy && typeof meta.lastModifiedBy === "object") ? meta.lastModifiedBy : null;
  var confirmedBy = (meta.confirmedBy && typeof meta.confirmedBy === "object") ? meta.confirmedBy : null;
  var personalFreeActions = (typeof meta.personalFreeActions === "number" && Number.isFinite(meta.personalFreeActions))
    ? Math.max(0, Math.floor(meta.personalFreeActions))
    : 0;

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
    rawPlan: isAdminOpRow ? PLAN_DISPLAY_ADMIN : "",
    isAdminOperator: isAdminOpRow,
    personalTotalUsed: personalTotalUsed,
    personalMonthlyUsed: personalMonthlyUsed,
    activeMonth: activeMonth,
    settingStatus: settingStatus,
    prevSettingStatus: prevSettingStatus,
    completedAt: completedAt,
    completedAtMs: completedAtMs,
    originalCreatedAt: originalCreatedAt,
    cloudSavedAt: cloudSavedAt,
    postCompleteEditCount: postCompleteEditCount,
    draftEditCount: draftEditCount,
    settingConfirmed: settingConfirmed,
    settingRequestedAt: settingRequestedAt,
    settingRequestedBy: settingRequestedBy,
    freeEditUsedAt: freeEditUsedAt,
    paidRevisionHistory: paidRevisionHistory,
    campaignTitle: campaignTitle,
    lastPartnerDiff: lastPartnerDiff,
    clonedFromFileId: clonedFromFileId,
    v55RowMode: v55RowMode,
    legacyMonthlyBonus: legacyMonthlyBonus,
    legacyTotalBonus: legacyTotalBonus,
    legacyBonusMonth: legacyBonusMonth,
    createdAt: createdAt,
    createdAtMs: createdAtMs,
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
    actorHistory: actorHistory,
    createdBy: createdBy,
    lastModifiedBy: lastModifiedBy,
    confirmedBy: confirmedBy,
    personalFreeActions: personalFreeActions,
    v10PlanTier: cellToCleanString_(meta.v10PlanTier || ""),
    queueLane: cellToCleanString_(meta.queueLane || ""),
    paidOrderId: cellToCleanString_(meta.paidOrderId || ""),
    handoffStatus: cellToCleanString_(meta.handoffStatus || ""),
    partnerName: cellToCleanString_(meta.partnerName || ""),
    brandName: cellToCleanString_(meta.brandName || ""),
    channelSearchId: cellToCleanString_(meta.channelSearchId || ""),
    applicantPhone: cellToCleanString_(meta.applicantPhone || ""),
    clientDraftId: cellToCleanString_(meta.clientDraftId || ""),
    visualAssetCount: (typeof meta.visualAssetCount === "number" && Number.isFinite(meta.visualAssetCount))
      ? Math.max(0, Math.floor(meta.visualAssetCount))
      : 0,
    rawMeta: meta,
    _rawKakaoNicknameCell: cellToCleanString_(m.kakaoNickname !== -1 ? readCellByMap_(rowArr, m.kakaoNickname) : "")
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
    kakaoNickname: sanitizeCorruptedText_(rec.kakaoNickname || ""),
    channelName: String(rec.channelName || ""),
    channelKey: isUnassignedChannelKey_(normChannelKey) ? "" : normChannelKey,
    channelId: String(rec.channelId || ""),
    role: normalizeRole_(rec.role, rec.plan),
    plan: normalizeTier_(rec.plan),
    tier: normalizeTier_(rec.plan),
    rawPlan: (rec.isAdminOperator || isAdminPlanLabel_(rec.rawPlan) || normalizeTier_(rec.plan) === TIER_OPERATOR) ? PLAN_DISPLAY_ADMIN : "",
    isAdminOperator: !!(rec.isAdminOperator || isAdminPlanLabel_(rec.rawPlan) || normalizeTier_(rec.plan) === TIER_OPERATOR),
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
  if (rec.prevSettingStatus) {
    metaObj.prevSettingStatus = String(rec.prevSettingStatus);
  }
  if (rec.completedAt) {
    metaObj.completedAt = String(rec.completedAt);
  }
  if (typeof rec.completedAtMs === "number" && Number.isFinite(rec.completedAtMs) && rec.completedAtMs > 0) {
    metaObj.completedAtMs = rec.completedAtMs;
  }
  if (rec.originalCreatedAt) {
    metaObj.originalCreatedAt = String(rec.originalCreatedAt);
  }
  if (rec.cloudSavedAt) {
    metaObj.cloudSavedAt = String(rec.cloudSavedAt);
  }
  if (typeof rec.postCompleteEditCount === "number" && Number.isFinite(rec.postCompleteEditCount) && rec.postCompleteEditCount > 0) {
    metaObj.postCompleteEditCount = Math.max(0, Math.floor(rec.postCompleteEditCount));
  }
  if (typeof rec.draftEditCount === "number" && Number.isFinite(rec.draftEditCount) && rec.draftEditCount > 0) {
    metaObj.draftEditCount = Math.max(0, Math.floor(rec.draftEditCount));
  }
  if (rec.settingConfirmed === true) {
    metaObj.settingConfirmed = true;
  }
  if (rec.settingRequestedAt) {
    metaObj.settingRequestedAt = String(rec.settingRequestedAt);
  }
  if (rec.settingRequestedBy) {
    metaObj.settingRequestedBy = String(rec.settingRequestedBy);
  }
  if (rec.freeEditUsedAt) {
    metaObj.freeEditUsedAt = String(rec.freeEditUsedAt);
  }
  if (Array.isArray(rec.paidRevisionHistory) && rec.paidRevisionHistory.length > 0) {
    metaObj.paidRevisionHistory = rec.paidRevisionHistory.slice();
  }
  if (rec.campaignTitle) {
    metaObj.campaignTitle = String(rec.campaignTitle).slice(0, 120);
  }
  if (rec.lastPartnerDiff && typeof rec.lastPartnerDiff === "object") {
    metaObj.lastPartnerDiff = rec.lastPartnerDiff;
  }
  if (rec.clonedFromFileId) {
    metaObj.clonedFromFileId = String(rec.clonedFromFileId);
  }
  if (rec.v55RowMode) {
    metaObj.v55RowMode = String(rec.v55RowMode);
  }
  if (rec.handoffStatus) {
    metaObj.handoffStatus = String(rec.handoffStatus);
  }
  if (rec.v10PlanTier) {
    metaObj.v10PlanTier = String(rec.v10PlanTier);
  }
  if (rec.queueLane) {
    metaObj.queueLane = String(rec.queueLane);
  }
  if (rec.paidOrderId) {
    metaObj.paidOrderId = String(rec.paidOrderId);
  }
  if (rec.partnerName) {
    metaObj.partnerName = String(rec.partnerName).slice(0, 80);
  }
  if (rec.brandName) {
    metaObj.brandName = String(rec.brandName).slice(0, 80);
  }
  if (rec.channelSearchId) {
    metaObj.channelSearchId = String(rec.channelSearchId).slice(0, 80);
  }
  if (rec.applicantPhone) {
    metaObj.applicantPhone = String(rec.applicantPhone).slice(0, 40);
  }
  if (rec.clientDraftId) {
    metaObj.clientDraftId = String(rec.clientDraftId).slice(0, 100);
  }
  if (typeof rec.visualAssetCount === "number" && Number.isFinite(rec.visualAssetCount) && rec.visualAssetCount > 0) {
    metaObj.visualAssetCount = Math.max(0, Math.floor(rec.visualAssetCount));
  }
  if (typeof rec.legacyMonthlyBonus === "number" && Number.isFinite(rec.legacyMonthlyBonus)) {
    metaObj.legacyMonthlyBonus = Math.max(0, Math.floor(rec.legacyMonthlyBonus));
  }
  if (typeof rec.legacyTotalBonus === "number" && Number.isFinite(rec.legacyTotalBonus)) {
    metaObj.legacyTotalBonus = Math.max(0, Math.floor(rec.legacyTotalBonus));
  }
  if (rec.legacyBonusMonth) {
    metaObj.legacyBonusMonth = String(rec.legacyBonusMonth);
  }
  if (typeof rec.createdAtMs === "number" && Number.isFinite(rec.createdAtMs) && rec.createdAtMs > 0) {
    metaObj.createdAtMs = rec.createdAtMs;
  }
  if (rec.circuitBreaker) {
    metaObj.circuitBreaker = String(rec.circuitBreaker);
  }
  if (rec.billingMeta && typeof rec.billingMeta === "object" && Object.keys(rec.billingMeta).length > 0) {
    metaObj.billingMeta = rec.billingMeta;
  }
  if (Array.isArray(rec.actorHistory) && rec.actorHistory.length > 0) {
    metaObj.actorHistory = rec.actorHistory.slice(-30);
  }
  if (rec.createdBy && typeof rec.createdBy === "object") {
    metaObj.createdBy = rec.createdBy;
  }
  if (rec.lastModifiedBy && typeof rec.lastModifiedBy === "object") {
    metaObj.lastModifiedBy = rec.lastModifiedBy;
  }
  if (rec.confirmedBy && typeof rec.confirmedBy === "object") {
    metaObj.confirmedBy = rec.confirmedBy;
  }
  if (typeof rec.personalFreeActions === "number" && Number.isFinite(rec.personalFreeActions) && rec.personalFreeActions > 0) {
    metaObj.personalFreeActions = Math.max(0, Math.floor(rec.personalFreeActions));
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
  var usageDisplay = usageDisplayOpt || formatUsageDisplay_(rec.plan, rec.personalTotalUsed, effMonthly, chMonthly, rec.channelMemberCount || 1, rec.personalFreeActions || 0);

  if (schema.isSimpleV5) {
    if (m.channelName !== -1) row[m.channelName] = String(rec.channelName || "");
    if (m.role !== -1) row[m.role] = formatRoleDisplay_(rec.role, rec.plan);
    if (m.realName !== -1) row[m.realName] = String(rec.realName || "");
    if (m.kakaoNickname !== -1) row[m.kakaoNickname] = sanitizeCorruptedText_(rec.kakaoNickname || "");
    if (m.phone !== -1) row[m.phone] = String(rec.phone || "");
    if (m.plan !== -1) row[m.plan] = formatPlanDisplay_(rec.plan, rec.rawPlan);
    if (m.usage !== -1) row[m.usage] = usageDisplay;
    if (m.settingStatus !== -1) row[m.settingStatus] = String(rec.settingStatus || CONFIRM_UNCHECKED);
    if (m.createdAt !== -1) row[m.createdAt] = rec.createdAt ? formatCellTimestamp_(rec.createdAt) : "";
    if (m.detail !== -1) row[m.detail] = false;
    if (m.complete !== -1) row[m.complete] = false;
    if (m.moveToControl !== -1) row[m.moveToControl] = false;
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

function getEffectiveSortTimestampMs_(rec) {
  if (!rec) return 0;
  var cellMs = safeTimestampMs_(rec.createdAt);
  var metaMs = (typeof rec.createdAtMs === "number" && Number.isFinite(rec.createdAtMs) && rec.createdAtMs > 0)
    ? rec.createdAtMs
    : 0;
  if (cellMs > 0 && metaMs > 0 && Math.abs(cellMs - metaMs) <= 60000) {
    return metaMs;
  }
  return cellMs || 0;
}

function readAllControlRecords_(sheet, schemaOpt, sourceTagOpt) {
  var schema = schemaOpt || getControlSchema_(sheet);
  var out = [];
  if (!sheet) return { schema: schema, records: out, rawValues: [] };
  var lastRow = sheet.getLastRow();
  if (lastRow <= schema.headerRow) return { schema: schema, records: out, rawValues: [] };
  var numRows = lastRow - schema.headerRow;
  var values = sheet.getRange(schema.headerRow + 1, 1, numRows, schema.colCount).getValues();
  var srcTag = sourceTagOpt || "CONTROL";
  for (var i = 0; i < values.length; i++) {
    var rec = parseControlRow_(values[i], schema, schema.headerRow + 1 + i);
    if (!rec.isEmpty) {
      rec._sourceSheet = srcTag;
      out.push(rec);
    }
  }
  return { schema: schema, records: out, rawValues: values };
}

function readAllHistoryRecords_(ssOpt) {
  var ss = ssOpt || getControlSpreadsheet_();
  if (!ss) return { sheet: null, schema: null, records: [], rawValues: [] };
  var hSheet = ss.getSheetByName(SHEET_NAME_HISTORY);
  if (!hSheet) return { sheet: null, schema: null, records: [], rawValues: [] };
  var hSchema = isV5SheetHeaderReady_(hSheet, HISTORY_HEADERS_V5, 1)
    ? buildFixedV5Schema_(1, true)
    : getControlSchema_(hSheet);
  var loaded = readAllControlRecords_(hSheet, hSchema, "HISTORY");
  return { sheet: hSheet, schema: loaded.schema, records: loaded.records, rawValues: loaded.rawValues };
}

function readCombinedControlAndHistoryRecords_(ssOpt, controlSheetOpt) {
  var ss = ssOpt ||
    ((controlSheetOpt && typeof controlSheetOpt.getParent === "function") ? controlSheetOpt.getParent() : null) ||
    getControlSpreadsheet_();
  var cSheet = controlSheetOpt || (ss ? findControlSheet_(ss) : null);
  var cLoaded = cSheet ? readAllControlRecords_(cSheet, null, "CONTROL") : { schema: null, records: [] };
  var hLoaded = readAllHistoryRecords_(ss);
  var combined = cLoaded.records.concat(hLoaded.records);
  return {
    ss: ss,
    controlSheet: cSheet,
    controlSchema: cLoaded.schema,
    controlRecords: cLoaded.records,
    historySheet: hLoaded.sheet,
    historySchema: hLoaded.schema,
    historyRecords: hLoaded.records,
    combinedRecords: combined
  };
}

function getEffectiveRecordMonthly_(rec, currentMonth) {
  var ym = normalizeYearMonth_(rec.createdAt) || normalizeYearMonth_(rec.activeMonth);
  if (ym && ym === currentMonth) {
    return Math.max(0, parseInt(rec.personalMonthlyUsed, 10) || 0);
  }
  return 0;
}

function computeCombinedUserAndChannelUsage_(records, currentMonth) {
  var list = Array.isArray(records) ? records : [];
  var curMonth = currentMonth || getCurrentYearMonth_();

  // 1) 동일 사용자(kakaoId 또는 유효 전화번호) 그룹 통합 (다중 캠페인 행 및 양 시트 합산 중복 방지)
  var userBuckets = [];
  var uidToIdx = {};
  var phoneToIdx = {};
  var recToUserKey = [];

  for (var i = 0; i < list.length; i++) {
    var rec = list[i];
    var uid = cellToCleanString_(rec.kakaoId);
    var ph = normalizePhone_(rec.phone || "");
    var phValid = isValidPhoneForMatch_(ph);

    var uIdx = -1;
    if (uid && uidToIdx.hasOwnProperty(uid)) {
      uIdx = uidToIdx[uid];
    } else if (phValid && phoneToIdx.hasOwnProperty(ph)) {
      uIdx = phoneToIdx[ph];
    }

    if (uIdx === -1) {
      uIdx = userBuckets.length;
      var uKey = uid
        ? ("UID::" + uid)
        : (phValid ? ("PH::" + ph) : ("ROW::" + (rec._sourceSheet || "CTRL") + "::" + (rec.rowNum || i) + "::" + i));
      userBuckets.push({
        userKey: uKey,
        kakaoId: uid,
        phone: phValid ? ph : "",
        realName: rec.realName || "",
        kakaoNickname: rec.kakaoNickname || "",
        plan: normalizeTier_(rec.plan),
        role: normalizeRole_(rec.role, rec.plan),
        channelName: rec.channelName || "",
        channelId: rec.channelId || "",
        channelKey: "",
        latestRolePrioritySrc: -1,
        latestRoleTs: -1,
        currentMonthFileIds: {},
        allFileIds: {},
        createdFileIds: {},
        paidEditEventIds: {},
        freeEditEventIds: {},
        freeParticipatedFileIds: {},
        maxLegacyMonthlyBonus: 0,
        maxLegacyTotalBonus: 0,
        monthlyUsed: 0,
        totalUsed: 0,
        personalFreeActions: 0,
        createdCount: 0,
        paidEditCount: 0,
        freeEditCount: 0,
        records: []
      });
    }

    var ub = userBuckets[uIdx];
    ub.records.push(rec);
    recToUserKey.push(ub.userKey);
    if (uid) {
      uidToIdx[uid] = uIdx;
      if (!ub.kakaoId) ub.kakaoId = uid;
    }
    if (phValid) {
      phoneToIdx[ph] = uIdx;
      if (!ub.phone) ub.phone = ph;
    }

    var rPlan = normalizeTier_(rec.plan);
    if (tierRank_(rPlan) > tierRank_(ub.plan)) {
      ub.plan = rPlan;
    }
    if (rec.realName && (!ub.realName || ub.realName === "고객님" || ub.realName === "파트너님")) {
      ub.realName = rec.realName;
    }
    if (rec.kakaoNickname) {
      ub.kakaoNickname = rec.kakaoNickname;
    }
    var rCk = normalizeChannelKey_(rec.channelName, rec.channelId);
    if (!isUnassignedChannelKey_(rCk)) {
      ub.channelKey = rCk;
      if (rec.channelName) ub.channelName = rec.channelName;
      if (rec.channelId) ub.channelId = rec.channelId;
    }

    // 역할은 관제탑 활성 행 우선 + 최신 시각 우선 (운영자 시트 수동 역할 수정 즉시 반영)
    var srcPri = (rec._sourceSheet === "HISTORY") ? 1 : 2;
    var rTs = getEffectiveSortTimestampMs_(rec);
    if (srcPri > ub.latestRolePrioritySrc || (srcPri === ub.latestRolePrioritySrc && rTs >= ub.latestRoleTs)) {
      ub.latestRolePrioritySrc = srcPri;
      ub.latestRoleTs = rTs;
      ub.role = normalizeRole_(rec.role, ub.plan);
    }

    var fidPre = cellToCleanString_(rec.fileId);
    var rowMode = cellToCleanString_(rec.v55RowMode);
    var effMon = getEffectiveRecordMonthly_(rec, curMonth);

    var legacyMonBonus = 0;
    var legacyTotBonus = 0;
    if (rowMode === "CAMPAIGN" || rowMode === "LOGIN") {
      if (typeof rec.legacyMonthlyBonus === "number" && rec.legacyMonthlyBonus > 0 && rec.legacyBonusMonth === curMonth) {
        legacyMonBonus = rec.legacyMonthlyBonus;
      }
      if (typeof rec.legacyTotalBonus === "number" && rec.legacyTotalBonus > 0) {
        legacyTotBonus = rec.legacyTotalBonus;
      }
    } else if (typeof rec.legacyMonthlyBonus === "number" || typeof rec.legacyTotalBonus === "number") {
      if (typeof rec.legacyMonthlyBonus === "number" && rec.legacyMonthlyBonus > 0 && rec.legacyBonusMonth === curMonth) {
        legacyMonBonus = rec.legacyMonthlyBonus;
      }
      if (typeof rec.legacyTotalBonus === "number" && rec.legacyTotalBonus > 0) {
        legacyTotBonus = rec.legacyTotalBonus;
      }
    } else {
      // 레거시 V2.3 / V5.4 무태그 행 호환: fileId 없으면 당월/누적 그대로, fileId 있으면 1건 초과분만 보정
      if (!fidPre) {
        legacyMonBonus = effMon;
        legacyTotBonus = Math.max(0, parseInt(rec.personalTotalUsed, 10) || 0);
      } else {
        legacyMonBonus = Math.max(0, effMon - 1);
        legacyTotBonus = Math.max(0, (parseInt(rec.personalTotalUsed, 10) || 0) - 1);
      }
    }

    if (legacyMonBonus > ub.maxLegacyMonthlyBonus) ub.maxLegacyMonthlyBonus = legacyMonBonus;
    if (legacyTotBonus > ub.maxLegacyTotalBonus) ub.maxLegacyTotalBonus = legacyTotBonus;
  }

  // V8.0 Pass 2: 실제 실행자(Actor) 기준 유료 1회 차감 귀속 & 차감 0회 수정참여(personalFreeActions) 정밀 집계
  function resolveActorBucket_(actorObj, fallbackUserIdx, hostRec) {
    if (actorObj && typeof actorObj === "object") {
      var aUid = cellToCleanString_(actorObj.actorKakaoId || actorObj.kakaoId || "");
      var aPh = normalizePhone_(actorObj.actorPhone || actorObj.phone || "");
      var aPhValid = isValidPhoneForMatch_(aPh);
      if (aUid && uidToIdx.hasOwnProperty(aUid)) {
        return userBuckets[uidToIdx[aUid]];
      }
      if (aPhValid && phoneToIdx.hasOwnProperty(aPh)) {
        return userBuckets[phoneToIdx[aPh]];
      }
      if (aUid || aPhValid) {
        var newIdx = userBuckets.length;
        var aKey = aUid ? ("UID::" + aUid) : ("PH::" + aPh);
        var hostCk = hostRec ? normalizeChannelKey_(hostRec.channelName, hostRec.channelId) : "";
        var aPlan = hostRec ? normalizeTier_(hostRec.plan) : TIER_PRO;
        var aRole = resolveActorRoleLabel_(actorObj.actorRole || actorObj.role, aPlan, false);
        var createdBucket = {
          userKey: aKey,
          kakaoId: aUid,
          phone: aPhValid ? aPh : "",
          realName: cellToCleanString_(actorObj.actorName || actorObj.name || "파트너"),
          kakaoNickname: sanitizeCorruptedText_(cellToCleanString_(actorObj.actorNickname || actorObj.kakaoNickname || "")),
          plan: aPlan,
          role: aRole === "관리자" ? ROLE_ADMIN : ROLE_MASTER,
          channelName: (hostRec && hostRec.channelName) ? hostRec.channelName : "",
          channelId: (hostRec && hostRec.channelId) ? hostRec.channelId : "",
          channelKey: isUnassignedChannelKey_(hostCk) ? "" : hostCk,
          latestRolePrioritySrc: 0,
          latestRoleTs: 0,
          currentMonthFileIds: {},
          allFileIds: {},
          createdFileIds: {},
          paidEditEventIds: {},
          freeEditEventIds: {},
          freeParticipatedFileIds: {},
          maxLegacyMonthlyBonus: 0,
          maxLegacyTotalBonus: 0,
          monthlyUsed: 0,
          totalUsed: 0,
          personalFreeActions: 0,
          createdCount: 0,
          paidEditCount: 0,
          freeEditCount: 0,
          records: []
        };
        userBuckets.push(createdBucket);
        if (aUid) uidToIdx[aUid] = newIdx;
        if (aPhValid) phoneToIdx[aPh] = newIdx;
        return createdBucket;
      }
    }
    return (fallbackUserIdx >= 0 && userBuckets[fallbackUserIdx]) ? userBuckets[fallbackUserIdx] : null;
  }

  for (var ri = 0; ri < list.length; ri++) {
    var rec2 = list[ri];
    var ownerKey = recToUserKey[ri];
    var ownerIdx = -1;
    for (var bi = 0; bi < userBuckets.length; bi++) {
      if (userBuckets[bi].userKey === ownerKey) { ownerIdx = bi; break; }
    }
    var fid = cellToCleanString_(rec2.fileId);
    var origCreatedMonth = normalizeYearMonth_(rec2.originalCreatedAt || "") || normalizeYearMonth_(rec2.createdAt) || normalizeYearMonth_(rec2.activeMonth);

    // 2-A) 신규 생성 / 사본 복제 1회 귀속 (createdBy 실행자 우선, 레거시는 행 소유자 폴백)
    if (fid) {
      var creatorBucket = resolveActorBucket_(rec2.createdBy, ownerIdx, rec2);
      if (creatorBucket) {
        creatorBucket.allFileIds[fid] = true;
        creatorBucket.createdFileIds[fid] = true;
        if (origCreatedMonth === curMonth) {
          creatorBucket.currentMonthFileIds[fid] = true;
        }
      }
    }

    // 2-B) 구조화 actorHistory 기반 유료 수정 귀속 + 무료 수정·확정 참여(personalFreeActions) 집계
    var structuredPaidAtSet = {};
    var aHist = Array.isArray(rec2.actorHistory) ? rec2.actorHistory : [];
    for (var ai = 0; ai < aHist.length; ai++) {
      var act = aHist[ai];
      if (!act || typeof act !== "object") continue;
      var actName = cellToCleanString_(act.action || "");
      var actAt = cellToCleanString_(act.at || "");
      var actYm = normalizeYearMonth_(actAt) || origCreatedMonth;
      var actCharged = Number(act.charged) > 0 ? 1 : 0;
      var actBucket = resolveActorBucket_(act, ownerIdx, rec2);
      if (!actBucket) continue;

      if (actName === "submit_partner_revision") {
        var revKey = (fid || ("ROW_" + ri)) + "::ACT_REV::" + actAt + "::" + cellToCleanString_(act.actorKakaoId || act.actorPhone || act.actorName || "") + "::" + actCharged;
        if (actCharged > 0) {
          structuredPaidAtSet[actAt] = true;
          actBucket.allFileIds[revKey] = true;
          actBucket.paidEditEventIds[revKey] = true;
          if (actYm && actYm === curMonth) {
            actBucket.currentMonthFileIds[revKey] = true;
          }
        } else {
          actBucket.freeEditEventIds[revKey] = true;
          var partKey = fid || revKey;
          if (!actYm || actYm === curMonth) {
            actBucket.freeParticipatedFileIds[partKey] = true;
          }
        }
      } else if (actName === "request_admin_setting" || actName === "confirm_proposal") {
        var confKey = (fid || ("ROW_" + ri)) + "::ACT_CONF::" + actAt + "::" + cellToCleanString_(act.actorKakaoId || act.actorPhone || act.actorName || "");
        actBucket.freeEditEventIds[confKey] = true;
        var confPartKey = fid || confKey;
        if (!actYm || actYm === curMonth) {
          actBucket.freeParticipatedFileIds[confPartKey] = true;
        }
      }
    }

    // 2-C) 레거시 문자열 paidRevisionHistory 안전 폴백 (구조화 actorHistory에 이미 집계되지 않은 유료 수정분만 행 소유자에 귀속)
    if (fid) {
      var ownerBucket = (ownerIdx >= 0) ? userBuckets[ownerIdx] : null;
      var paidHist = Array.isArray(rec2.paidRevisionHistory) ? rec2.paidRevisionHistory : [];
      for (var phIdx = 0; phIdx < paidHist.length; phIdx++) {
        var revTs = cellToCleanString_(paidHist[phIdx]);
        if (revTs && structuredPaidAtSet[revTs]) continue;
        var revYm = normalizeYearMonth_(revTs);
        var revEventKey = fid + "::PAID_REV::" + phIdx + "::" + revTs;
        if (ownerBucket) {
          ownerBucket.allFileIds[revEventKey] = true;
          ownerBucket.paidEditEventIds[revEventKey] = true;
          if (revYm && revYm === curMonth) {
            ownerBucket.currentMonthFileIds[revEventKey] = true;
          }
        }
      }
    }
  }

  var byUserKey = {};
  var byChannel = {};

  for (var u = 0; u < userBuckets.length; u++) {
    var b = userBuckets[u];
    b.role = normalizeRole_(b.role, b.plan);
    var curFileCnt = Object.keys(b.currentMonthFileIds).length;
    var allFileCnt = Object.keys(b.allFileIds).length;
    b.monthlyUsed = curFileCnt + b.maxLegacyMonthlyBonus;
    b.totalUsed = Math.max(b.monthlyUsed, allFileCnt + b.maxLegacyTotalBonus);
    b.createdCount = Object.keys(b.createdFileIds).length;
    b.paidEditCount = Object.keys(b.paidEditEventIds).length;
    b.freeEditCount = Object.keys(b.freeEditEventIds).length;
    b.personalFreeActions = Object.keys(b.freeParticipatedFileIds).length;
    byUserKey[b.userKey] = b;

    if (b.plan !== TIER_PRO) continue;
    // 채널명이 비어 있는 파트너는 공용 그룹 합산 대상에서 완전 제외 (행별 독립 쿼터)
    var ck = normalizeChannelKey_(b.channelName, b.channelId);
    if (isUnassignedChannelKey_(ck)) continue;

    if (!byChannel[ck]) {
      byChannel[ck] = {
        channelKey: ck,
        channelName: b.channelName || "",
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
    var ch = byChannel[ck];
    ch.totalMonthlyUsed += b.monthlyUsed;
    ch.memberCount += 1;
    if (b.role === ROLE_MASTER) {
      ch.masterMonthlyUsed += b.monthlyUsed;
      ch.hasMaster = true;
      if (!ch.masterKakaoId && b.kakaoId) ch.masterKakaoId = b.kakaoId;
      if (!ch.masterPhone && b.phone) ch.masterPhone = b.phone;
    } else {
      ch.adminMonthlyUsed += b.monthlyUsed;
    }
    if (!ch.channelName && b.channelName) ch.channelName = b.channelName;
    ch.members.push({
      userKey: b.userKey,
      name: b.realName,
      kakaoNickname: b.kakaoNickname,
      kakaoId: b.kakaoId,
      phone: b.phone || "",
      role: b.role,
      monthlyUsed: b.monthlyUsed,
      totalUsed: b.totalUsed,
      personalFreeActions: b.personalFreeActions,
      createdCount: b.createdCount,
      paidEditCount: b.paidEditCount,
      freeEditCount: b.freeEditCount
    });
  }

  return {
    byUserKey: byUserKey,
    recToUserKey: recToUserKey,
    byChannel: byChannel
  };
}

function computeChannelUsageMap_(records, currentMonth) {
  return computeCombinedUserAndChannelUsage_(records, currentMonth).byChannel;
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
 * 0-B. 통합 관제탑 시트 스키마 자동 초기화 함수 (V5.5 심플 12열 + 숨김 _SYS_META)
 * ========================================================================= */
function buildV5RemoteRows_() {
  return [
    [
      "고마워톡 통합 관제탑 (V7.2)",
      "총 활성건",
      "=COUNTA(C5:C)",
      "가망고객",
      "=COUNTIF(F5:F,\"가망고객\")",
      "Starter",
      "=COUNTIF(F5:F,\"Starter\")",
      "PRO",
      "=COUNTIF(F5:F,\"PRO\")",
      "세팅완료",
      "=COUNTIF(H5:H,\"세팅완료\")",
      "",
      ""
    ],
    [
      "운영 가이드",
      "PRO 동일 채널은 마스터(위)->관리자(아래) 최신순 정렬 & 월 10회 합산",
      "",
      "",
      "",
      "결제·세팅요청",
      "=COUNTIF(H5:H,\"결제·세팅요청\")",
      "기준월",
      "=TEXT(TODAY(),\"yyyy-mm\")",
      "상세보기",
      "J열 상세 / K열 완료→이력",
      "",
      ""
    ],
    [
      "드롭다운 안내",
      "B열 역할: 👑 마스터 / ↳ 관리자",
      "",
      "F열 플랜: 가망고객 / Starter / PRO / 운영자",
      "",
      "H열 세팅상태: 미확인 / 시안검토중 / 시안수정요청 / 결제·세팅요청 / 수정요청 / 세팅완료",
      "",
      "",
      "4행 헤더 삭제 금지",
      "",
      "K열 완료 체크→이력 이동",
      "M열 _SYS_META 자동 숨김",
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

  // 레거시 V2.3의 구 드롭다운/유효성 검사(특히 구 K열 세팅확정상태 등) 잔존으로 인한 쓰기 차단 방지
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

  // 플랜 드롭다운 (V7.2 4종: 가망고객 / Starter / PRO / 운영자)
  if (m.plan !== -1) {
    var planBuilder = SpreadsheetApp.newDataValidation()
      .requireValueInList(PLAN_OPTIONS_V72, true)
      .setAllowInvalid(true);
    if (typeof planBuilder.setHelpText === "function") {
      planBuilder.setHelpText("플랜을 선택하세요: 가망고객 / Starter / PRO / 운영자");
    }
    var planRule = planBuilder.build();
    sheet.getRange(dataStart, m.plan + 1, dataRowCount, 1).setDataValidation(planRule);
  }

  // 세팅상태 드롭다운 (V6.4 6종: 미확인 / 시안검토중 / 시안수정요청 / 결제·세팅요청 / 수정요청 / 세팅완료 — 레거시 값 유실 방지를 위해 allowInvalid 허용)
  if (m.settingStatus !== -1) {
    var confirmRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(SETTING_STATUS_OPTIONS_V64, true)
      .setAllowInvalid(true)
      .setHelpText("세팅 상태를 선택하세요: 미확인 / 시안검토중 / 시안수정요청 / 결제·세팅요청 / 수정요청 / 세팅완료")
      .build();
    sheet.getRange(dataStart, m.settingStatus + 1, dataRowCount, 1).setDataValidation(confirmRule);
  }

  // 컬럼 폭 지정 (심플 12열 + 숨김 _SYS_META)
  var actionColWidth = schema.isHistorySchema ? 88 : 68;
  var v5Widths = [165, 108, 96, 125, 130, 92, 138, 125, 142, 74, actionColWidth, 220, 60];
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

  applyPlanConditionalFormattingV71_(sheet, dataStart);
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
    if (existingSchema.isV55) {
      isExistingV5 = true;
    } else if (sheet.getLastRow() >= 5) {
      // 기존 운영 데이터가 있는 V2.3 또는 V5.4 시트는 파괴하지 않고 무손실 마이그레이션 수행
      return migrateControlTowerToSimpleV5(sheet);
    }
  } else {
    sheet = ss.insertSheet(SHEET_NAME_CONTROL);
  }

  var totalCols = CONTROL_HEADERS_V5.length; // 13 (12 visible + _SYS_META)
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

  Logger.log("[setupV23ControlTowerSheet] V5.5 심플 통합 관제탑 시트 초기화 완료: " + sheet.getName());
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

/**
 * [V6.1.1] 시트 헤더가 이미 V5.5/V6.0 13열 표준 규격과 100% 일치하는지 초경량 체크
 *  - 일치 시 무거운 서식 API(clearDataValidations / setDataValidation / setRowHeights / hideColumns / setFrozenColumns) 재적용 즉시 생략
 */
function isV5SheetHeaderReady_(sheet, expectedHeadersOpt, expectedHeaderRowOpt) {
  if (!sheet) return false;
  var expectedHeaders = expectedHeadersOpt || CONTROL_HEADERS_V5;
  var hRow = expectedHeaderRowOpt || (expectedHeaders === HISTORY_HEADERS_V5 ? 1 : 4);
  var expectedCols = expectedHeaders.length;
  try {
    if (sheet.getLastRow() < hRow) return false;
    var maxCols = (typeof sheet.getMaxColumns === "function") ? sheet.getMaxColumns() : expectedCols;
    if (maxCols < expectedCols) return false;
    var headerRowVals = sheet.getRange(hRow, 1, 1, expectedCols).getValues()[0];
    if (!headerRowVals || headerRowVals.length < expectedCols) return false;
    for (var i = 0; i < expectedCols; i++) {
      if (String(headerRowVals[i] || "").trim() !== String(expectedHeaders[i] || "").trim()) {
        return false;
      }
    }
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * [V6.1.1] 관제탑 V5.5/V6.0 스키마 확보 (4행 13열 헤더가 이미 준비되어 있으면 서식 재적용 없이 즉시 반환)
 */
function ensureControlTowerV5Schema_(sheetOpt) {
  var sheet = sheetOpt || getOrInitControlSheet_();
  if (!sheet) return null;
  if (isV5SheetHeaderReady_(sheet, CONTROL_HEADERS_V5, 4)) {
    return sheet;
  }
  setupV23ControlTowerSheet();
  var ss = (typeof sheet.getParent === "function") ? (sheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
  return ss ? (findControlSheet_(ss) || sheet) : sheet;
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

/**
 * [V8.3] 헤더(1행) 바로 아래(2행) O(1) 단일 행 삽입 헬퍼
 *  - 기존 데이터 행이 없으면(lastRow < 2) 2행에 바로 기록
 *  - insertRowBefore 지원 시 2행에 1행 삽입 후 1행 다크 헤더 서식 상속을 화이트 본문 서식으로 초기화 (전체 읽기/정렬 생략)
 *  - insertRowBefore 미구현 테스트 모킹 환경에서는 기존 배열 prepend 폴백
 */
function prependRowBelowHeaderFast_(sheet, rowValues, colCount) {
  if (!sheet || !Array.isArray(rowValues)) return -1;
  var cols = (typeof colCount === "number" && colCount > 0) ? colCount : rowValues.length;
  var lastRow = (typeof sheet.getLastRow === "function") ? sheet.getLastRow() : 1;

  if (lastRow < 2) {
    var firstRng = sheet.getRange(2, 1, 1, cols);
    firstRng.setValues([rowValues]);
    if (typeof firstRng.setBackground === "function") firstRng.setBackground("#FFFFFF");
    if (typeof firstRng.setFontColor === "function") firstRng.setFontColor("#0F172A");
    if (typeof firstRng.setFontWeight === "function") firstRng.setFontWeight("normal");
    return 2;
  }

  if (typeof sheet.insertRowBefore === "function") {
    sheet.insertRowBefore(2);
    var topRng = sheet.getRange(2, 1, 1, cols);
    topRng.setValues([rowValues]);
    if (typeof topRng.setBackground === "function") topRng.setBackground("#FFFFFF");
    if (typeof topRng.setFontColor === "function") topRng.setFontColor("#0F172A");
    if (typeof topRng.setFontWeight === "function") topRng.setFontWeight("normal");
    return 2;
  }

  var existingRows = sheet.getRange(2, 1, lastRow - 1, cols).getValues();
  var combinedRows = [rowValues].concat(existingRows);
  sheet.getRange(2, 1, combinedRows.length, cols).setValues(combinedRows);
  return 2;
}

/**
 * [V8.3] 연속된 numRows 범위에 텍스트 서식(@) 및 역할/플랜/세팅상태 드롭다운을 컬럼 단위 1회 일괄 적용
 */
function ensureRangeDropdownsBatch_(sheet, startRow, numRows, schemaOpt) {
  if (!sheet || !startRow || !numRows || numRows < 1) return;
  var schema = schemaOpt || getControlSchema_(sheet);
  var m = schema.map;

  function setColTextFormat_(colZeroIdx) {
    if (colZeroIdx === -1) return;
    var rng = sheet.getRange(startRow, colZeroIdx + 1, numRows, 1);
    if (rng && typeof rng.setNumberFormat === "function") {
      rng.setNumberFormat("@");
    }
  }

  setColTextFormat_(m.phone);
  setColTextFormat_(m.createdAt);
  setColTextFormat_(m.kakaoId);
  setColTextFormat_(m.lastMonth);

  if (m.role !== -1) {
    var roleRule = SpreadsheetApp.newDataValidation()
      .requireValueInList([ROLE_DISPLAY_MASTER, ROLE_DISPLAY_ADMIN], true)
      .setAllowInvalid(true)
      .build();
    var roleRng = sheet.getRange(startRow, m.role + 1, numRows, 1);
    if (roleRng && typeof roleRng.setDataValidation === "function") {
      roleRng.setDataValidation(roleRule);
    }
  }
  if (m.plan !== -1) {
    var tierBuilder = SpreadsheetApp.newDataValidation()
      .requireValueInList(PLAN_OPTIONS_V72, true)
      .setAllowInvalid(true);
    if (typeof tierBuilder.setHelpText === "function") {
      tierBuilder.setHelpText("플랜을 선택하세요: 가망고객 / Starter / PRO / 운영자");
    }
    var tierRule = tierBuilder.build();
    var planRng = sheet.getRange(startRow, m.plan + 1, numRows, 1);
    if (planRng && typeof planRng.setDataValidation === "function") {
      planRng.setDataValidation(tierRule);
    }
  }
  if (m.settingStatus !== -1) {
    var confirmRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(SETTING_STATUS_OPTIONS_V64, true)
      .setAllowInvalid(true)
      .build();
    var statusRng = sheet.getRange(startRow, m.settingStatus + 1, numRows, 1);
    if (statusRng && typeof statusRng.setDataValidation === "function") {
      statusRng.setDataValidation(confirmRule);
    }
  }
}

function ensureRowDropdowns_(sheet, rowNumber, schemaOpt) {
  if (!sheet || !rowNumber) return;
  ensureRangeDropdownsBatch_(sheet, rowNumber, 1, schemaOpt);
}

/**
 * [V6.4] 관리자가 수동 마이그레이션을 실행하기 전에도 '시안검토중'/'시안수정요청' 기록 시
 * 기존 4종 드롭다운 유효성 에러가 발생하지 않도록 세팅상태 열 DataValidation을 6종으로 자동 보강
 */
function ensureSettingStatusValidationV64_(sheet, targetRowOpt) {
  if (!sheet) return false;
  try {
    var schema = getControlSchema_(sheet);
    var m = schema.map;
    if (m.settingStatus === -1) return false;
    var colIdx = m.settingStatus + 1;
    var dataStart = schema.headerRow + 1;
    var lastRow = (typeof sheet.getLastRow === "function") ? sheet.getLastRow() : dataStart;
    var maxRows = Math.max(
      typeof sheet.getMaxRows === "function" ? sheet.getMaxRows() : 1000,
      lastRow,
      targetRowOpt || dataStart
    );
    var checkRow = (targetRowOpt && targetRowOpt >= dataStart) ? targetRowOpt : dataStart;
    var needsUpgrade = true;
    try {
      var existingDv = sheet.getRange(checkRow, colIdx).getDataValidation();
      if (existingDv) {
        var existingVals = null;
        if (typeof existingDv.getCriteriaValues === "function") {
          var cv = existingDv.getCriteriaValues();
          if (Array.isArray(cv) && Array.isArray(cv[0])) existingVals = cv[0];
        } else if (Array.isArray(existingDv.values)) {
          existingVals = existingDv.values;
        }
        if (Array.isArray(existingVals) &&
            existingVals.indexOf(CONFIRM_DRAFT_REVIEW) !== -1 &&
            existingVals.indexOf(CONFIRM_DRAFT_REVISION) !== -1 &&
            existingVals.indexOf(CONFIRM_REQUESTED) !== -1 &&
            existingVals.indexOf(CONFIRM_REVISION_REQUESTED) !== -1 &&
            existingVals.indexOf(CONFIRM_DONE) !== -1) {
          needsUpgrade = false;
        }
      }
    } catch (chkErr) {
      needsUpgrade = true;
    }
    if (!needsUpgrade) return false;

    var confirmRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(SETTING_STATUS_OPTIONS_V64, true)
      .setAllowInvalid(true)
      .setHelpText("세팅 상태를 선택하세요: 미확인 / 시안검토중 / 시안수정요청 / 결제·세팅요청 / 수정요청 / 세팅완료")
      .build();
    var dataRowCount = Math.max(1, maxRows - (dataStart - 1));
    sheet.getRange(dataStart, colIdx, dataRowCount, 1).setDataValidation(confirmRule);
    if (targetRowOpt && targetRowOpt >= dataStart) {
      sheet.getRange(targetRowOpt, colIdx).setDataValidation(confirmRule);
    }
    return true;
  } catch (err) {
    Logger.log("[ensureSettingStatusValidationV64_ Warning] " + err);
    return false;
  }
}

/**
 * [V7.1] F열(플랜) 5종 드롭다운 자동 보강 (가망고객 / Starter / PRO / PRO(운영자) / 운영자)
 */
function ensurePlanValidationV71_(sheet, targetRowOpt) {
  if (!sheet) return false;
  try {
    var schema = getControlSchema_(sheet);
    var m = schema.map;
    if (m.plan === -1) return false;
    var colIdx = m.plan + 1;
    var dataStart = schema.headerRow + 1;
    var lastRow = (typeof sheet.getLastRow === "function") ? sheet.getLastRow() : dataStart;
    var maxRows = Math.max(
      typeof sheet.getMaxRows === "function" ? sheet.getMaxRows() : 1000,
      lastRow,
      targetRowOpt || dataStart
    );
    var checkRow = (targetRowOpt && targetRowOpt >= dataStart) ? targetRowOpt : dataStart;
    var needsUpgrade = true;
    try {
      var existingDv = sheet.getRange(checkRow, colIdx).getDataValidation();
      if (existingDv) {
        var existingVals = null;
        if (typeof existingDv.getCriteriaValues === "function") {
          var cv = existingDv.getCriteriaValues();
          if (Array.isArray(cv) && Array.isArray(cv[0])) existingVals = cv[0];
        } else if (Array.isArray(existingDv.values)) {
          existingVals = existingDv.values;
        }
        if (Array.isArray(existingVals) &&
            existingVals.length === PLAN_OPTIONS_V72.length &&
            existingVals.indexOf(TIER_LEAD) !== -1 &&
            existingVals.indexOf(TIER_STARTER) !== -1 &&
            existingVals.indexOf(PLAN_DISPLAY_PRO) !== -1 &&
            existingVals.indexOf(PLAN_DISPLAY_ADMIN) !== -1 &&
            existingVals.indexOf(PLAN_DISPLAY_PRO_ADMIN) === -1) {
          needsUpgrade = false;
        }
      }
    } catch (chkErr) {
      needsUpgrade = true;
    }
    if (!needsUpgrade) return false;

    var planBuilder = SpreadsheetApp.newDataValidation()
      .requireValueInList(PLAN_OPTIONS_V72, true)
      .setAllowInvalid(true);
    if (typeof planBuilder.setHelpText === "function") {
      planBuilder.setHelpText("플랜을 선택하세요: 가망고객 / Starter / PRO / 운영자");
    }
    var planRule = planBuilder.build();
    var dataRowCount = Math.max(1, maxRows - (dataStart - 1));
    sheet.getRange(dataStart, colIdx, dataRowCount, 1).setDataValidation(planRule);
    if (targetRowOpt && targetRowOpt >= dataStart) {
      sheet.getRange(targetRowOpt, colIdx).setDataValidation(planRule);
    }
    return true;
  } catch (err) {
    Logger.log("[ensurePlanValidationV71_ Warning] " + err);
    return false;
  }
}

/**
 * [V7.1] F열(플랜) 조건부 서식 보강 — 기존 가망고객/Starter/PRO 보존 + PRO(운영자)/운영자 다크 네이비·슬레이트 강조
 */
function applyPlanConditionalFormattingV71_(sheet, startRowOpt) {
  if (!sheet) return false;
  try {
    if (typeof SpreadsheetApp === "undefined" || !SpreadsheetApp ||
        typeof SpreadsheetApp.newConditionalFormatRule !== "function" ||
        typeof sheet.getConditionalFormatRules !== "function" ||
        typeof sheet.setConditionalFormatRules !== "function") {
      return false;
    }
    var schema = getControlSchema_(sheet);
    var m = schema.map;
    if (m.plan === -1) return false;
    var planCol = m.plan + 1;
    var dataStart = startRowOpt || (schema.headerRow + 1);
    var lastRow = (typeof sheet.getLastRow === "function") ? sheet.getLastRow() : dataStart;
    var maxRows = Math.max(
      typeof sheet.getMaxRows === "function" ? sheet.getMaxRows() : 1000,
      lastRow,
      dataStart
    );
    var dataRowCount = Math.max(1, maxRows - (dataStart - 1));
    var planRange = sheet.getRange(dataStart, planCol, dataRowCount, 1);

    var existingRules = sheet.getConditionalFormatRules() || [];
    var keptRules = [];
    for (var i = 0; i < existingRules.length; i++) {
      var rule = existingRules[i];
      var isPlanColRule = false;
      try {
        var ranges = (rule && typeof rule.getRanges === "function") ? (rule.getRanges() || []) : [];
        if (ranges.length === 1 &&
            typeof ranges[0].getColumn === "function" &&
            typeof ranges[0].getNumColumns === "function" &&
            ranges[0].getColumn() === planCol &&
            ranges[0].getNumColumns() === 1) {
          isPlanColRule = true;
        }
      } catch (rErr) {}
      if (!isPlanColRule) keptRules.push(rule);
    }

    var styles = [
      { label: TIER_LEAD, bg: "#F1F5F9", fg: "#475569", bold: false },
      { label: TIER_STARTER, bg: "#E0F2FE", fg: "#0369A1", bold: true },
      { label: PLAN_DISPLAY_PRO, bg: "#EEF2FF", fg: "#3730A3", bold: true },
      { label: PLAN_DISPLAY_ADMIN, bg: "#0F172A", fg: "#E2E8F0", bold: true }
    ];
    for (var s = 0; s < styles.length; s++) {
      var st = styles[s];
      var builder = SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo(st.label)
        .setBackground(st.bg)
        .setFontColor(st.fg);
      if (st.bold && typeof builder.setBold === "function") {
        builder.setBold(true);
      }
      builder.setRanges([planRange]);
      keptRules.push(builder.build());
    }
    sheet.setConditionalFormatRules(keptRules);
    return true;
  } catch (err) {
    Logger.log("[applyPlanConditionalFormattingV71_ Warning] " + err);
    return false;
  }
}

/**
 * [V7.1] 기존 관제탑 시트 1~3행 헤더(A1 버전, I1 PRO 집계 수식, D3 F열 드롭다운 안내) 최신 동기화
 */
function syncControlTowerHeaderV71_(sheet) {
  if (!sheet) return false;
  try {
    var schema = getControlSchema_(sheet);
    if (schema.headerRow < 4) return false;
    var remoteRows = buildV5RemoteRows_();
    var a1 = cellToCleanString_(sheet.getRange(1, 1).getValue());
    if (!a1 || a1.indexOf("고마워톡 통합 관제탑") !== -1) {
      sheet.getRange(1, 1).setValue(remoteRows[0][0]);
    }
    var h1 = cellToCleanString_(sheet.getRange(1, 8).getValue());
    if (h1 === "PRO") {
      sheet.getRange(1, 9).setValue(remoteRows[0][8]);
    }
    var d3 = cellToCleanString_(sheet.getRange(3, 4).getValue());
    if (!d3 || d3.indexOf("F열 플랜") !== -1) {
      sheet.getRange(3, 4).setValue(remoteRows[2][3]);
    }
    return true;
  } catch (err) {
    Logger.log("[syncControlTowerHeaderV71_ Warning] " + err);
    return false;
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

function ensureCheckboxCell_(sheet, rowIdx, colIdx) {
  if (!sheet || !rowIdx || !colIdx || colIdx < 1) return;
  try {
    var cell = sheet.getRange(rowIdx, colIdx);
    var hasCheckbox = false;
    try {
      var dv = (typeof cell.getDataValidation === "function") ? cell.getDataValidation() : null;
      if (dv && typeof dv.getCriteriaType === "function" && SpreadsheetApp.DataValidationCriteria) {
        hasCheckbox = (dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.CHECKBOX);
      }
    } catch (dvErr) {}

    if (!hasCheckbox && typeof cell.insertCheckboxes === "function") {
      cell.insertCheckboxes();
      cell.setValue(false);
    } else if (cell.getValue() === "" || cell.getValue() === null) {
      cell.setValue(false);
    }
    if (typeof cell.setHorizontalAlignment === "function") {
      cell.setHorizontalAlignment("center");
    }
    if (typeof cell.setVerticalAlignment === "function") {
      cell.setVerticalAlignment("middle");
    }
  } catch (err) {
    Logger.log("[ensureCheckboxCell_ Warning] " + err);
  }
}

function ensureCheckboxColumnRange_(sheet, startRow, numRows, colIdx) {
  if (!sheet || !startRow || numRows < 1 || !colIdx || colIdx < 1) return;
  try {
    var rng = sheet.getRange(startRow, colIdx, numRows, 1);
    if (typeof rng.insertCheckboxes === "function") {
      rng.insertCheckboxes();
    }
    var falses = [];
    for (var i = 0; i < numRows; i++) falses.push([false]);
    rng.setValues(falses);
    if (typeof rng.setHorizontalAlignment === "function") rng.setHorizontalAlignment("center");
    if (typeof rng.setVerticalAlignment === "function") rng.setVerticalAlignment("middle");
  } catch (err) {
    Logger.log("[ensureCheckboxColumnRange_ Warning] " + err);
  }
}

function enforceCompactControlTowerRow_(sheet, rowIdx) {
  if (!sheet || !rowIdx || rowIdx < 2) return;
  try {
    var sheetName = (typeof sheet.getName === "function") ? String(sheet.getName() || "").trim() : "";
    var isControlSheet = (sheetName === SHEET_NAME_CONTROL || sheetName === SHEET_NAME_CONTROL_ALT);
    var isHistorySheet = (sheetName === SHEET_NAME_HISTORY);
    var schema = (isControlSheet || isHistorySheet) ? getControlSchema_(sheet) : null;
    var fmtCols = schema
      ? schema.colCount
      : Math.max(1, typeof sheet.getLastColumn === "function" ? sheet.getLastColumn() : 12);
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

    if (schema) {
      if (schema.map.detail !== -1) {
        ensureCheckboxCell_(sheet, rowIdx, schema.map.detail + 1);
      }
      if (schema.map.complete !== -1) {
        ensureCheckboxCell_(sheet, rowIdx, schema.map.complete + 1);
      }
      if (schema.map.moveToControl !== -1) {
        ensureCheckboxCell_(sheet, rowIdx, schema.map.moveToControl + 1);
      }
      if (schema.map.sysMeta !== -1 && typeof sheet.hideColumns === "function") {
        try { sheet.hideColumns(schema.map.sysMeta + 1); } catch (eHide) {}
      }
    }
  } catch (err) {
    Logger.log("[enforceCompactControlTowerRow_ Warning] " + err);
  }
}

/* =========================================================================
 * 0-D. 동일 채널 최신순 그룹핑 & 마스터(위) -> 관리자(아래) -> 동일 역할 내 최신순 자동 정렬
 *      + 양 시트(관제탑 + 캠페인접수이력) 통합 PRO 합산 사용횟수 동기화
 * ========================================================================= */
function sortAndGroupControlTowerRows(sheetOpt, optsOpt) {
  var opts = optsOpt || {};
  var lightweight = !!opts.lightweight;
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
  var controlRecs = [];
  for (var i = 0; i < rawValues.length; i++) {
    var rec = parseControlRow_(rawValues[i], schema, hRow + 1 + i);
    if (rec.isEmpty) continue;
    rec._sourceSheet = "CONTROL";
    // Starter 및 무료/가망고객은 역할 '마스터' 강제 고정
    rec.plan = normalizeTier_(rec.plan);
    rec.role = normalizeRole_(rec.role, rec.plan);
    var normCk = normalizeChannelKey_(rec.channelName, rec.channelId);
    rec.channelKey = isUnassignedChannelKey_(normCk) ? "" : normCk;

    var ts = getEffectiveSortTimestampMs_(rec);
    var regTs = safeTimestampMs_(rec.registeredAt) || ts;
    items.push({
      rec: rec,
      recIdx: controlRecs.length,
      origIdx: i,
      ts: ts,
      regTs: regTs,
      rolePriority: rolePriority_(rec.role, rec.plan)
    });
    controlRecs.push(rec);
  }

  if (items.length === 0) {
    return { ok: true, sortedRows: 0, groupCount: 0, rowHeight: CONTROL_ROW_HEIGHT_PX };
  }

  // 관제탑 + 캠페인접수이력 양 시트 합산 사용횟수 계산 (채널명 공백 행은 독립 격리)
  var ss = (typeof sheet.getParent === "function") ? (sheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
  var historyLoaded = readAllHistoryRecords_(ss);
  var combinedRecs = controlRecs.concat(historyLoaded.records || []);
  var usageState = computeCombinedUserAndChannelUsage_(combinedRecs, currentMonth);
  var chUsageMap = usageState.byChannel;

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

  // 2차 정렬: 동일 채널 그룹 내부 — 마스터(1) -> 관리자(2)
  // 3차 정렬: 동일 역할 내 최신 접수일시 내림차순 (공백은 하단)
  var sortedRows = [];
  var sortedItems = [];
  for (var g = 0; g < groupList.length; g++) {
    var gItems = groupList[g].items;
    gItems.sort(function (a, b) {
      if (a.rolePriority !== b.rolePriority) return a.rolePriority - b.rolePriority;
      var tsA = (typeof a.ts === "number" && Number.isFinite(a.ts)) ? a.ts : 0;
      var tsB = (typeof b.ts === "number" && Number.isFinite(b.ts)) ? b.ts : 0;
      if (tsB !== tsA) return tsB - tsA;
      var regA = (typeof a.regTs === "number" && Number.isFinite(a.regTs)) ? a.regTs : 0;
      var regB = (typeof b.regTs === "number" && Number.isFinite(b.regTs)) ? b.regTs : 0;
      if (regB !== regA) return regB - regA;
      return a.origIdx - b.origIdx;
    });

    for (var k = 0; k < gItems.length; k++) {
      var itemEntry = gItems[k];
      var recObj = itemEntry.rec;
      var uKey = usageState.recToUserKey[itemEntry.recIdx];
      var uBucket = uKey ? usageState.byUserKey[uKey] : null;
      var effMon = uBucket ? uBucket.monthlyUsed : getEffectiveRecordMonthly_(recObj, currentMonth);
      var effTot = uBucket ? uBucket.totalUsed : recObj.personalTotalUsed;
      var effFree = uBucket ? (uBucket.personalFreeActions || 0) : (recObj.personalFreeActions || 0);
      recObj.personalTotalUsed = effTot;
      recObj.personalFreeActions = effFree;
      if (recObj.activeMonth === currentMonth || effMon > 0) {
        recObj.personalMonthlyUsed = effMon;
      }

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
        effTot,
        effMon,
        recObj.channelMonthlyUsed,
        recObj.channelMemberCount,
        effFree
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

  // 정렬 후 행 높이 36px 고정 + CLIP + middle + 체크박스(상세보기/완료) + 관리자 시각적 배경 구분
  // [V6.1.1] 로그인 Fast-Path(lightweight: true)에서는 느린 전체 행 높이/드롭다운 루프 생략
  var writtenCount = sortedItems.length;
  if (writtenCount > 0 && !lightweight) {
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
      ensureCheckboxColumnRange_(sheet, hRow + 1, writtenCount, schema.map.detail + 1);
    }
    if (schema.map.complete !== -1) {
      ensureCheckboxColumnRange_(sheet, hRow + 1, writtenCount, schema.map.complete + 1);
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

    ensureRangeDropdownsBatch_(sheet, hRow + 1, writtenCount, schema);
    ensurePlanValidationV71_(sheet);
    applyPlanConditionalFormattingV71_(sheet, hRow + 1);
  }

  if (!lightweight && schema.map.sysMeta !== -1 && typeof sheet.hideColumns === "function") {
    try { sheet.hideColumns(schema.map.sysMeta + 1); } catch (eH) {}
  }

  // [V10.5.2] 정렬 후 행 인덱스에 맞춰 작업중 행 표시(showRows) · 비작업/완료 행 자동 숨김(hideRows) 동기화
  if (!opts.skipVisibilitySync && writtenCount > 0) {
    applyActiveQueueRowVisibility_(sheet, hRow + 1, sortedItems);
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
 * 0-D1. [V10.5.2] 2탭 역할 분리: 회원·리드원장 보조 탭 & 관제탑 활성 작업대기열 뷰 & 순수 1줄 구글챗 알림
 * ========================================================================= */
function isActiveWorkQueueStatus_(status) {
  var st = cellToCleanString_(status || "");
  return (
    st === CONFIRM_REQUESTED ||
    st === CONFIRM_REVISION_REQUESTED ||
    st === CONFIRM_DRAFT_REVISION ||
    st === CONFIRM_UNCHECKED
  );
}

function isPureLoginControlRecord_(rec) {
  if (!rec || rec.isEmpty) return false;
  var fid = cellToCleanString_(rec.fileId || "");
  if (fid) return false;
  return (String(rec.v55RowMode || "").toUpperCase() === "LOGIN" || (!rec.campaignTitle && !rec.driveLink && !rec.proposalUrl));
}

function applyActiveQueueRowVisibility_(sheet, startRow, items) {
  var visibleCount = 0;
  var hiddenCount = 0;
  if (!sheet || !Array.isArray(items) || items.length === 0) {
    return { visibleCount: 0, hiddenCount: 0 };
  }
  for (var i = 0; i < items.length; i++) {
    var rec = items[i];
    var rowNum = startRow + i;
    var hasFile = !!cellToCleanString_(rec && rec.fileId);
    var isActive = hasFile && !isPureLoginControlRecord_(rec) && isActiveWorkQueueStatus_(rec.settingStatus);
    if (isActive) {
      visibleCount++;
      if (typeof sheet.showRows === "function") {
        try { sheet.showRows(rowNum, 1); } catch (eShow) {}
      }
    } else {
      hiddenCount++;
      if (typeof sheet.hideRows === "function") {
        try { sheet.hideRows(rowNum, 1); } catch (eHide) {}
      }
    }
  }
  return { visibleCount: visibleCount, hiddenCount: hiddenCount };
}

function ensureMemberLedgerSheet_(ssOpt) {
  var ss = ssOpt || getControlSpreadsheet_();
  if (!ss) return null;
  var sheet = ss.getSheetByName(SHEET_NAME_MEMBER_LEDGER);
  var isNew = false;
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME_MEMBER_LEDGER);
    isNew = true;
  }
  var colCount = MEMBER_LEDGER_HEADERS.length;
  var firstRowEmpty = true;
  if (!isNew && sheet.getLastRow() >= 1) {
    var firstVal = cellToCleanString_(sheet.getRange(1, 1).getValue());
    if (firstVal) firstRowEmpty = false;
  }
  if (isNew || firstRowEmpty) {
    if (sheet.getMaxColumns && sheet.getMaxColumns() < colCount) {
      try { sheet.insertColumnsAfter(sheet.getMaxColumns(), colCount - sheet.getMaxColumns()); } catch (eCol) {}
    }
    var hdrRange = sheet.getRange(1, 1, 1, colCount);
    hdrRange.setValues([MEMBER_LEDGER_HEADERS]);
    try {
      hdrRange
        .setBackground("#182232")
        .setFontColor("#FFFFFF")
        .setFontWeight("bold")
        .setHorizontalAlignment("center")
        .setVerticalAlignment("middle");
    } catch (eStyle) {}
    if (typeof sheet.setFrozenRows === "function") {
      try { sheet.setFrozenRows(1); } catch (eFrz) {}
    }
    var widths = [135, 135, 95, 125, 70, 145, 95, 145, 220, 160, 130, 260];
    for (var wi = 0; wi < widths.length; wi++) {
      if (typeof sheet.setColumnWidth === "function") {
        try { sheet.setColumnWidth(wi + 1, widths[wi]); } catch (eW) {}
      }
    }
    try {
      if (typeof SpreadsheetApp !== "undefined" && SpreadsheetApp && typeof SpreadsheetApp.newDataValidation === "function") {
        var maxR = Math.max(typeof sheet.getMaxRows === "function" ? sheet.getMaxRows() : 200, 50);
        var planRule = SpreadsheetApp.newDataValidation()
          .requireValueInList(PLAN_OPTIONS_V72, true)
          .setAllowInvalid(true)
          .build();
        sheet.getRange(2, 7, Math.max(1, maxR - 1), 1).setDataValidation(planRule);
      }
    } catch (eDv) {}
  }
  return sheet;
}

function parseMemberLedgerDraftsJson_(rawJson) {
  var s = cellToCleanString_(rawJson || "");
  if (!s) return [];
  try {
    var parsed = JSON.parse(s);
    if (!Array.isArray(parsed)) return [];
    var out = [];
    for (var i = 0; i < parsed.length; i++) {
      if (parsed[i] && typeof parsed[i] === "object") out.push(parsed[i]);
    }
    out.sort(function (a, b) {
      var ta = Number(a.updatedAtMs || a.createdAtMs || 0) || safeTimestampMs_(a.updatedAt || a.createdAt || "");
      var tb = Number(b.updatedAtMs || b.createdAtMs || 0) || safeTimestampMs_(b.updatedAt || b.createdAt || "");
      return tb - ta;
    });
    return out;
  } catch (e) {
    return [];
  }
}

function readAllMemberLedgerRows_(ssOpt) {
  var ss = ssOpt || getControlSpreadsheet_();
  if (!ss) return { sheet: null, rows: [] };
  var sheet = ss.getSheetByName(SHEET_NAME_MEMBER_LEDGER);
  if (!sheet || sheet.getLastRow() <= 1) return { sheet: sheet, rows: [] };
  var numRows = sheet.getLastRow() - 1;
  var colCount = MEMBER_LEDGER_HEADERS.length;
  var vals = sheet.getRange(2, 1, numRows, colCount).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var name = cellToCleanString_(r[2]);
    var phone = normalizePhone_(r[3] || "");
    var kakaoId = cellToCleanString_(r[10]);
    var channelName = cellToCleanString_(r[5]);
    if (!name && !phone && !kakaoId && !channelName) continue;
    var rawPlan = cellToCleanString_(r[6]);
    var normPlan = normalizeTier_(rawPlan || TIER_LEAD);
    out.push({
      rowNum: 2 + i,
      lastActiveAt: formatCellTimestamp_(r[0]),
      firstVisitAt: formatCellTimestamp_(r[1]),
      name: name,
      phone: phone,
      phoneDigits: isValidPhoneForMatch_(phone) ? phone : "",
      last4: cellToCleanString_(r[4]) || (phone.length >= 4 ? phone.slice(-4) : ""),
      channelName: channelName,
      plan: normPlan,
      rawPlan: rawPlan,
      isAdminOperator: (normPlan === TIER_OPERATOR || isAdminPlanLabel_(rawPlan)),
      stage: cellToCleanString_(r[7]),
      latestCampaignTitle: cellToCleanString_(r[8]),
      latestFileId: cellToCleanString_(r[9]),
      kakaoId: kakaoId,
      blueprintDrafts: parseMemberLedgerDraftsJson_(r[11]),
      blueprintDraftsJson: cellToCleanString_(r[11])
    });
  }
  return { sheet: sheet, rows: out };
}

function findMemberLedgerRow_(ssOpt, kakaoId, phone) {
  var targetUid = cellToCleanString_(kakaoId || "");
  var targetPhone = normalizePhone_(phone || "");
  var targetPhoneValid = isValidPhoneForMatch_(targetPhone);
  if (!targetUid && !targetPhoneValid) return null;
  var loaded = readAllMemberLedgerRows_(ssOpt);
  for (var i = 0; i < loaded.rows.length; i++) {
    var rec = loaded.rows[i];
    var uidMatch = (targetUid !== "" && rec.kakaoId !== "" && rec.kakaoId === targetUid);
    var phoneMatch = (targetPhoneValid && isValidPhoneForMatch_(rec.phone) && rec.phone === targetPhone);
    if (uidMatch || phoneMatch) {
      return { sheet: loaded.sheet, record: rec };
    }
  }
  return null;
}

function memberLedgerStageRank_(stage) {
  var s = cellToCleanString_(stage || "");
  if (!s) return 0;
  if (s === "로그인") return 1;
  if (s.indexOf("설계완료") !== -1) return 2;
  if (s === "시안검토중") return 3;
  if (s.indexOf("세팅요청") !== -1 || s.indexOf("유료의뢰") !== -1 || s === CONFIRM_REQUESTED) return 4;
  if (s.indexOf("수정요청") !== -1 || s === CONFIRM_REVISION_REQUESTED || s === CONFIRM_DRAFT_REVISION) return 5;
  if (s === CONFIRM_DONE) return 6;
  return 2;
}

function upsertMemberLedgerRow_(ssOpt, info, optsOpt) {
  var ss = ssOpt || getControlSpreadsheet_();
  if (!ss) return { ok: false, isNew: false, rowNum: -1, record: null };
  var opts = optsOpt || {};
  var d = info || {};
  var kakaoId = cellToCleanString_(d.kakaoId || d.kakao_user_id || "");
  var phone = normalizePhone_(d.phone || "");
  var phoneValid = isValidPhoneForMatch_(phone);
  if (!kakaoId && !phoneValid) {
    return { ok: false, isNew: false, rowNum: -1, record: null };
  }

  var sheet = ensureMemberLedgerSheet_(ss);
  if (!sheet) return { ok: false, isNew: false, rowNum: -1, record: null };

  var nowShort = cellToCleanString_(d.nowShort || "") || getShortNowDisplay_();
  var found = findMemberLedgerRow_(ss, kakaoId, phone);
  var colCount = MEMBER_LEDGER_HEADERS.length;

  var incomingName = sanitizeCorruptedText_(d.name || d.realName || "");
  var incomingChannel = cellToCleanString_(d.channelName || "");
  var incomingStage = cellToCleanString_(d.stage || "");
  var incomingTitle = cellToCleanString_(d.latestCampaignTitle || "");
  var incomingFileId = cellToCleanString_(d.latestFileId || "");
  var incomingPlan = d.plan ? normalizeTier_(d.plan) : "";

  if (found && found.record) {
    var cur = found.record;
    var nextName = incomingName && incomingName !== "고객님" && incomingName !== "파트너님"
      ? incomingName
      : (cur.name || incomingName || "고객님");
    var nextPhone = phoneValid ? phone : cur.phone;
    var nextLast4 = nextPhone && nextPhone.length >= 4 ? nextPhone.slice(-4) : (cur.last4 || "");
    var nextKakaoId = kakaoId || cur.kakaoId;
    var nextChannel = (incomingChannel && (opts.forceChannelName || !cur.channelName || incomingChannel !== cur.channelName))
      ? incomingChannel
      : cur.channelName;

    // 플랜: 기존 원장 플랜 보존 (opts.forcePlan === true일 때만 명시 덮어쓰기)
    var nextPlanTier = cur.plan || TIER_LEAD;
    if (opts.forcePlan === true && incomingPlan) {
      nextPlanTier = incomingPlan;
    } else if (!cur.rawPlan && incomingPlan) {
      nextPlanTier = incomingPlan;
    }
    var nextPlanDisplay = formatPlanDisplay_(nextPlanTier, (opts.forcePlan === true ? d.rawPlan : cur.rawPlan));

    var nextStage = cur.stage || "로그인";
    if (incomingStage) {
      if (opts.preserveHigherStage === true) {
        if (memberLedgerStageRank_(incomingStage) >= memberLedgerStageRank_(cur.stage)) {
          nextStage = incomingStage;
        }
      } else {
        nextStage = incomingStage;
      }
    }

    var nextTitle = incomingTitle || cur.latestCampaignTitle || "";
    var nextFileId = incomingFileId || cur.latestFileId || "";

    var drafts = Array.isArray(cur.blueprintDrafts) ? cur.blueprintDrafts.slice() : [];
    if (d.addOrUpdateDraft && typeof d.addOrUpdateDraft === "object") {
      var nd = d.addOrUpdateDraft;
      var ndClientId = cellToCleanString_(nd.clientDraftId || "");
      var ndFileId = cellToCleanString_(nd.fileId || "");
      var filtered = [];
      for (var di = 0; di < drafts.length; di++) {
        var ex = drafts[di];
        if (!ex) continue;
        if (ndClientId && cellToCleanString_(ex.clientDraftId) === ndClientId) continue;
        if (ndFileId && cellToCleanString_(ex.fileId) === ndFileId) continue;
        filtered.push(ex);
      }
      filtered.unshift(nd);
      filtered.sort(function (a, b) {
        return (Number(b.updatedAtMs || b.createdAtMs || 0)) - (Number(a.updatedAtMs || a.createdAtMs || 0));
      });
      drafts = filtered.slice(0, 20);
    }
    if (d.removeDraftClientId || d.removeDraftFileId) {
      var rmClient = cellToCleanString_(d.removeDraftClientId || "");
      var rmFile = cellToCleanString_(d.removeDraftFileId || "");
      var kept = [];
      for (var ki = 0; ki < drafts.length; ki++) {
        var kd = drafts[ki];
        if (!kd) continue;
        if (rmClient && cellToCleanString_(kd.clientDraftId) === rmClient) continue;
        if (rmFile && cellToCleanString_(kd.fileId) === rmFile) continue;
        kept.push(kd);
      }
      drafts = kept;
    }

    var draftsStr = drafts.length > 0 ? JSON.stringify(drafts) : "";
    var rowOut = [
      nowShort,
      cur.firstVisitAt || nowShort,
      nextName,
      nextPhone,
      nextLast4,
      nextChannel,
      nextPlanDisplay,
      nextStage,
      nextTitle,
      nextFileId,
      nextKakaoId,
      draftsStr
    ];
    sheet.getRange(cur.rowNum, 1, 1, colCount).setValues([rowOut]);
    return {
      ok: true,
      isNew: false,
      rowNum: cur.rowNum,
      record: {
        rowNum: cur.rowNum,
        lastActiveAt: nowShort,
        firstVisitAt: cur.firstVisitAt || nowShort,
        name: nextName,
        phone: nextPhone,
        phoneDigits: isValidPhoneForMatch_(nextPhone) ? nextPhone : "",
        last4: nextLast4,
        channelName: nextChannel,
        plan: nextPlanTier,
        rawPlan: nextPlanDisplay,
        isAdminOperator: (nextPlanTier === TIER_OPERATOR),
        stage: nextStage,
        latestCampaignTitle: nextTitle,
        latestFileId: nextFileId,
        kakaoId: nextKakaoId,
        blueprintDrafts: drafts,
        blueprintDraftsJson: draftsStr
      }
    };
  }

  // 신규 회원 등록
  var newPlanTier = incomingPlan || TIER_LEAD;
  var newPlanDisplay = formatPlanDisplay_(newPlanTier, d.rawPlan || "");
  var newLast4 = phone && phone.length >= 4 ? phone.slice(-4) : "";
  var newDrafts = (d.addOrUpdateDraft && typeof d.addOrUpdateDraft === "object") ? [d.addOrUpdateDraft] : [];
  var newDraftsStr = newDrafts.length > 0 ? JSON.stringify(newDrafts) : "";
  var newRowNum = Math.max(2, sheet.getLastRow() + 1);
  var newRowOut = [
    nowShort,
    cellToCleanString_(d.firstVisitAt || "") || nowShort,
    incomingName || "고객님",
    phone,
    newLast4,
    incomingChannel,
    newPlanDisplay,
    incomingStage || "로그인",
    incomingTitle,
    incomingFileId,
    kakaoId,
    newDraftsStr
  ];
  sheet.getRange(newRowNum, 1, 1, colCount).setValues([newRowOut]);
  return {
    ok: true,
    isNew: true,
    rowNum: newRowNum,
    record: {
      rowNum: newRowNum,
      lastActiveAt: nowShort,
      firstVisitAt: newRowOut[1],
      name: newRowOut[2],
      phone: phone,
      phoneDigits: phoneValid ? phone : "",
      last4: newLast4,
      channelName: incomingChannel,
      plan: newPlanTier,
      rawPlan: newPlanDisplay,
      isAdminOperator: (newPlanTier === TIER_OPERATOR),
      stage: newRowOut[7],
      latestCampaignTitle: incomingTitle,
      latestFileId: incomingFileId,
      kakaoId: kakaoId,
      blueprintDrafts: newDrafts,
      blueprintDraftsJson: newDraftsStr
    }
  };
}

function enforceActiveWorkQueueView_(sheetOpt, optsOpt) {
  var opts = optsOpt || {};
  var sheet = sheetOpt || getOrInitControlSheet_();
  if (!sheet) return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
  var ss = (typeof sheet.getParent === "function") ? (sheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
  var schema = getControlSchema_(sheet);
  var loaded = readAllControlRecords_(sheet, schema, "CONTROL");
  var records = loaded.records || [];
  var visibleActiveRows = 0;
  var hiddenInactiveRows = 0;
  var migratedLoginRows = 0;
  var rowsToDelete = [];

  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    if (!rec || rec.isEmpty) continue;
    if (isPureLoginControlRecord_(rec)) {
      if (!opts.skipMigration) {
        upsertMemberLedgerRow_(ss, {
          kakaoId: rec.kakaoId,
          phone: rec.phone,
          name: rec.realName,
          channelName: rec.channelName,
          plan: rec.plan,
          rawPlan: rec.rawPlan,
          stage: "로그인",
          firstVisitAt: rec.registeredAt || rec.createdAt || getShortNowDisplay_(),
          nowShort: rec.createdAt || getShortNowDisplay_()
        }, { preserveHigherStage: true });
        migratedLoginRows++;
      }
      if (opts.deleteLegacyLoginRows === true && typeof sheet.deleteRow === "function") {
        rowsToDelete.push(rec.rowNum);
      } else if (typeof sheet.hideRows === "function") {
        try { sheet.hideRows(rec.rowNum, 1); } catch (eHL) {}
        hiddenInactiveRows++;
      }
      continue;
    }

    if (isActiveWorkQueueStatus_(rec.settingStatus)) {
      visibleActiveRows++;
      if (typeof sheet.showRows === "function") {
        try { sheet.showRows(rec.rowNum, 1); } catch (eSA) {}
      }
    } else {
      hiddenInactiveRows++;
      if (typeof sheet.hideRows === "function") {
        try { sheet.hideRows(rec.rowNum, 1); } catch (eHI) {}
      }
      if (rec.settingStatus === CONFIRM_DONE && (rec.kakaoId || isValidPhoneForMatch_(rec.phone))) {
        upsertMemberLedgerRow_(ss, {
          kakaoId: rec.kakaoId,
          phone: rec.phone,
          name: rec.realName,
          channelName: rec.channelName,
          plan: rec.plan,
          rawPlan: rec.rawPlan,
          stage: CONFIRM_DONE,
          latestCampaignTitle: rec.campaignTitle || rec.brandName || rec.channelName,
          latestFileId: rec.fileId
        }, { preserveHigherStage: false });
      }
    }
  }

  if (rowsToDelete.length > 0) {
    rowsToDelete.sort(function (a, b) { return b - a; });
    for (var di = 0; di < rowsToDelete.length; di++) {
      try { sheet.deleteRow(rowsToDelete[di]); } catch (eDel) {}
    }
  }

  return {
    ok: true,
    visibleActiveRows: visibleActiveRows,
    hiddenInactiveRows: hiddenInactiveRows,
    migratedLoginRows: migratedLoginRows,
    deletedLoginRows: rowsToDelete.length
  };
}

function showAllControlTowerRows_(sheetOpt) {
  var sheet = sheetOpt || getOrInitControlSheet_();
  if (!sheet) return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
  var schema = getControlSchema_(sheet);
  var lastRow = sheet.getLastRow();
  var count = Math.max(0, lastRow - schema.headerRow);
  if (count > 0 && typeof sheet.showRows === "function") {
    try { sheet.showRows(schema.headerRow + 1, count); } catch (eShowAll) {}
  }
  return { ok: true, shownRows: count };
}

function updateControlTowerCampaignStatus_(fileId, nextStatus, optsOpt) {
  var fid = cellToCleanString_(fileId || "");
  var targetStatus = sanitizeSettingStatusV64_(nextStatus || "", CONFIRM_REQUESTED);
  if (!fid) return { ok: false, error: "fileId가 필요합니다." };

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(8000);
  if (locked === false) return buildServerBusyResponse_();
  try {
    var cSheet = getOrInitControlSheet_();
    if (!cSheet) return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
    var ss = (typeof cSheet.getParent === "function") ? (cSheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
    var found = findCampaignRecordByFileId_(ss, cSheet, fid);
    if (!found || !found.record) {
      return { ok: false, notFound: true, error: "해당 캠페인(" + fid + ")을 찾을 수 없습니다." };
    }
    var rec = found.record;
    var nowDate = new Date();
    var nowShort = formatDateKst_(nowDate, "yyyy-MM-dd HH:mm");
    rec.settingStatus = targetStatus;
    if (targetStatus === CONFIRM_DONE) {
      rec.completedAt = nowShort;
      rec.completedAtMs = nowDate.getTime();
    }
    rec.statusLog = appendLogEntry_(rec.statusLog, "세팅상태 변경 -> " + targetStatus);
    found.sheet.getRange(rec.rowNum, 1, 1, found.schema.colCount).setValues([serializeControlRow_(rec, found.schema)]);

    var hiddenRow = false;
    if (found.source === "CONTROL") {
      if (isActiveWorkQueueStatus_(targetStatus)) {
        if (typeof found.sheet.showRows === "function") {
          try { found.sheet.showRows(rec.rowNum, 1); } catch (eS) {}
        }
      } else {
        if (typeof found.sheet.hideRows === "function") {
          try { found.sheet.hideRows(rec.rowNum, 1); hiddenRow = true; } catch (eH) {}
        }
      }
    }

    if (rec.kakaoId || isValidPhoneForMatch_(rec.phone)) {
      upsertMemberLedgerRow_(ss, {
        kakaoId: rec.kakaoId,
        phone: rec.phone,
        name: rec.realName,
        channelName: rec.channelName,
        plan: rec.plan,
        rawPlan: rec.rawPlan,
        stage: targetStatus,
        latestCampaignTitle: rec.campaignTitle || rec.brandName || rec.channelName,
        latestFileId: rec.fileId
      }, { preserveHigherStage: false });
    }

    return {
      ok: true,
      fileId: fid,
      rowNum: rec.rowNum,
      settingStatus: targetStatus,
      rowHidden: hiddenRow,
      sheetName: found.sheet.getName()
    };
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (eRel) {}
    }
  }
}

/* ── [V10.5.2] 순수 1줄 모바일 구글챗 알림 엔진 (줄바꿈 0건 · URL 0건 · 멱등 중복 차단) ── */
function sanitizeSingleLineGChatMessage_(rawMsg) {
  var s = String(rawMsg === null || rawMsg === undefined ? "" : rawMsg);
  s = s.replace(/https?:\/\/\S+/gi, "");
  s = s.replace(/[\r\n\t]+/g, " ");
  s = s.replace(/\s{2,}/g, " ").trim();
  return s;
}

function formatCustomerTag1Line_(name, phone, channelName) {
  var cleanName = sanitizeCorruptedText_(name || "") || "고객";
  cleanName = cleanName.replace(/[\r\n\t]+/g, " ").trim();
  var digits = normalizePhone_(phone || "").replace(/[^0-9]/g, "");
  var last4 = (digits.length >= 4) ? digits.slice(-4) : (digits || "0000");
  var cleanCh = cellToCleanString_(channelName || "").replace(/[\r\n\t\s]+/g, "");
  if (cleanCh) {
    return cleanName + "(" + last4 + "·" + cleanCh + ")";
  }
  return cleanName + "(" + last4 + ")";
}

function stripRedundantChannelPrefix_(campaignTitle, channelName) {
  var title = cellToCleanString_(campaignTitle || "").replace(/[\r\n\t]+/g, " ").trim();
  var ch = cellToCleanString_(channelName || "").trim();
  if (!title) return ch || "맞춤 캠페인";
  if (!ch) return title;
  var escCh = ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var re = new RegExp("^" + escCh + "\\s*[·\\-:|/]\\s*", "i");
  var stripped = title.replace(re, "").trim();
  if (stripped) return stripped;
  var compactCh = ch.replace(/\s+/g, "");
  if (compactCh && compactCh !== ch) {
    var escCompact = compactCh.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    var re2 = new RegExp("^" + escCompact + "\\s*[·\\-:|/]\\s*", "i");
    var stripped2 = title.replace(re2, "").trim();
    if (stripped2) return stripped2;
  }
  return title;
}

function claimGChatAlertOnce_(dedupKey) {
  var key = cellToCleanString_(dedupKey || "");
  if (!key) return true;
  try {
    var raw = getProp_(GCHAT_DEDUP_PROP_KEY, "");
    var store = {};
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") store = parsed;
    }
    if (store[key]) return false;
    store[key] = new Date().getTime();
    var allKeys = Object.keys(store);
    if (allKeys.length > 200) {
      allKeys.sort(function (a, b) { return (store[a] || 0) - (store[b] || 0); });
      for (var i = 0; i < allKeys.length - 200; i++) {
        delete store[allKeys[i]];
      }
    }
    setProp_(GCHAT_DEDUP_PROP_KEY, JSON.stringify(store));
    return true;
  } catch (e) {
    return true;
  }
}

function send1LineFirstVisitAlert_(name, phone, channelName, planLabel, dedupKey) {
  if (dedupKey && !claimGChatAlertOnce_("FIRST_VISIT::" + dedupKey)) {
    return { ok: false, skipped: true, deduplicated: true };
  }
  var tag = formatCustomerTag1Line_(name, phone, channelName);
  var pLbl = cellToCleanString_(planLabel || TIER_LEAD) || TIER_LEAD;
  var msg = sanitizeSingleLineGChatMessage_("👋 [첫방문] " + tag + " · " + pLbl + " 로그인");
  return postGoogleChatWebhook_(msg, -1);
}

function send1LineBlueprintAlert_(name, phone, channelName, campaignTitle, clientDraftId) {
  if (clientDraftId && !claimGChatAlertOnce_("BLUEPRINT::" + clientDraftId)) {
    return { ok: false, skipped: true, deduplicated: true };
  }
  var tag = formatCustomerTag1Line_(name, phone, channelName);
  var titleClean = stripRedundantChannelPrefix_(campaignTitle, channelName);
  var msg = sanitizeSingleLineGChatMessage_("👀 [설계완료] " + tag + " · " + titleClean);
  return postGoogleChatWebhook_(msg, -1);
}

function send1LineSubmitAlert_(name, phone, channelName, campaignTitle, isPaidFastTrack, dedupKey, sheetRowForLog) {
  if (dedupKey && !claimGChatAlertOnce_("SUBMIT::" + dedupKey)) {
    return { ok: false, skipped: true, deduplicated: true };
  }
  var tag = formatCustomerTag1Line_(name, phone, channelName);
  var titleClean = stripRedundantChannelPrefix_(campaignTitle, channelName);
  var prefix = isPaidFastTrack ? "👑 [유료의뢰] " : "🚨 [세팅요청] ";
  var suffix = isPaidFastTrack ? " (패스트트랙)" : " (무료첫세팅)";
  var msg = sanitizeSingleLineGChatMessage_(prefix + tag + " · " + titleClean + suffix);
  return postGoogleChatWebhook_(msg, sheetRowForLog || -1);
}

function send1LinePhotoUploadAlert_(name, phone, channelName, campaignTitle, photoCount, fileId) {
  var cnt = Math.max(1, parseInt(photoCount, 10) || 1);
  var tag = formatCustomerTag1Line_(name, phone, channelName);
  var titleClean = stripRedundantChannelPrefix_(campaignTitle, channelName);
  var msg = sanitizeSingleLineGChatMessage_("📸 [사진등록] " + tag + " · " + titleClean + " (사진 " + cnt + "장)");
  return postGoogleChatWebhook_(msg, -1);
}

function send1LineRevisionAlert_(name, phone, channelName, campaignTitle, fileId, requestId) {
  if (requestId && !claimGChatAlertOnce_("REVISION::" + fileId + "::" + requestId)) {
    return { ok: false, skipped: true, deduplicated: true };
  }
  var tag = formatCustomerTag1Line_(name, phone, channelName);
  var titleClean = stripRedundantChannelPrefix_(campaignTitle, channelName);
  var msg = sanitizeSingleLineGChatMessage_("✏️ [수정요청] " + tag + " · " + titleClean);
  return postGoogleChatWebhook_(msg, -1);
}

/* ── [V10.5.2] 가망고객 설계도 도달 시 회원·리드원장 동기화 (doPost action="sync_blueprint_lead") ── */
function handleSyncBlueprintLead_(body) {
  var req = body || {};
  var payload = (req.payload && typeof req.payload === "object") ? req.payload : {};
  var meta = (payload.meta && typeof payload.meta === "object") ? payload.meta : {};
  var partner = (payload.partner_info && typeof payload.partner_info === "object") ? payload.partner_info : {};

  var kakaoId = cellToCleanString_(req.kakao_user_id || req.kakaoId || partner.kakao_user_id || "");
  var ownerName = sanitizeCorruptedText_(req.name || partner.owner_name || "");
  var normPhone = normalizePhone_(req.phone || partner.phone || "");
  var rawToken = cellToCleanString_(req.userToken || req.partnerToken || req.sessionToken || "");
  if (rawToken) {
    var dec = verifyUserToken_(rawToken);
    if (dec) {
      if (dec.uid) kakaoId = String(dec.uid);
      if (dec.name && (!ownerName || ownerName === "고객님" || ownerName === "파트너님")) ownerName = sanitizeCorruptedText_(dec.name);
      var tp = normalizePhone_(dec.phone || "");
      if (isValidPhoneForMatch_(tp)) normPhone = tp;
    }
  }
  if (!ownerName) ownerName = "고객님";
  if (!kakaoId && !isValidPhoneForMatch_(normPhone)) {
    return { ok: false, error: "회원 식별자(kakaoId 또는 phone)가 필요합니다." };
  }

  var clientDraftId = cellToCleanString_(
    req.clientDraftId || req.client_draft_id ||
    payload.clientDraftId || meta.clientDraftId || meta.blueprint_draft_id ||
    ("draft_bp_" + new Date().getTime())
  );
  var brandName = cellToCleanString_(req.brandName || req.channelName || meta.brand_name || partner.channel_name || "");
  var channelName = cellToCleanString_(req.channelName || brandName || partner.channel_name || "");
  var rawCampaignTitle = cellToCleanString_(req.campaignTitle || req.title || meta.campaign_title || (payload.campaign_core_context && payload.campaign_core_context.core_offer && payload.campaign_core_context.core_offer.name) || brandName || "맞춤 캠페인");
  var cleanCampaignTitle = stripRedundantChannelPrefix_(rawCampaignTitle, channelName);
  var fullDisplayTitle = cellToCleanString_(req.title || "") || (channelName && cleanCampaignTitle && cleanCampaignTitle !== channelName ? (channelName + " · " + cleanCampaignTitle) : cleanCampaignTitle);

  var now = new Date();
  var nowMs = (typeof req.updatedAtMs === "number" && Number.isFinite(req.updatedAtMs) && req.updatedAtMs > 0) ? req.updatedAtMs : now.getTime();
  var createdAtMs = (typeof req.createdAtMs === "number" && Number.isFinite(req.createdAtMs) && req.createdAtMs > 0) ? req.createdAtMs : nowMs;
  var tsShort = formatDateKst_(new Date(nowMs), "yyyy-MM-dd HH:mm");
  var tsCreated = formatDateKst_(new Date(createdAtMs), "yyyy-MM-dd HH:mm");
  var tsFile = formatDateKst_(now, "yyyyMMdd_HHmmss");

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(8000);
  if (locked === false) return buildServerBusyResponse_();

  var savedFileId = "";
  var driveUrl = "";
  var isDuplicateDraft = false;
  var ledgerChannel = channelName;
  var ledgerOwnerName = ownerName;
  var ledgerPhone = normPhone;

  try {
    var ss = getControlSpreadsheet_();
    if (!ss) return { ok: false, error: "스프레드시트가 연결되지 않았습니다." };
    var existingLedger = findMemberLedgerRow_(ss, kakaoId, normPhone);
    var existingDraftObj = null;
    if (existingLedger && existingLedger.record && Array.isArray(existingLedger.record.blueprintDrafts)) {
      for (var i = 0; i < existingLedger.record.blueprintDrafts.length; i++) {
        var dItem = existingLedger.record.blueprintDrafts[i];
        if (dItem && cellToCleanString_(dItem.clientDraftId) === clientDraftId) {
          existingDraftObj = dItem;
          break;
        }
      }
      if (!ledgerChannel && existingLedger.record.channelName) ledgerChannel = existingLedger.record.channelName;
      if ((!ledgerOwnerName || ledgerOwnerName === "고객님") && existingLedger.record.name) ledgerOwnerName = existingLedger.record.name;
      if (!isValidPhoneForMatch_(ledgerPhone) && isValidPhoneForMatch_(existingLedger.record.phone)) ledgerPhone = existingLedger.record.phone;
    }

    var savePayload = (payload && typeof payload === "object" && Object.keys(payload).length > 0)
      ? JSON.parse(JSON.stringify(payload))
      : { meta: {}, partner_info: {} };
    if (!savePayload.meta || typeof savePayload.meta !== "object") savePayload.meta = {};
    if (!savePayload.partner_info || typeof savePayload.partner_info !== "object") savePayload.partner_info = {};
    savePayload.handoff_status = "blueprint_pending";
    savePayload.clientDraftId = clientDraftId;
    savePayload.meta.handoff_status = "blueprint_pending";
    savePayload.meta.clientDraftId = clientDraftId;
    savePayload.meta.blueprint_draft_id = clientDraftId;
    savePayload.meta.brand_name = brandName || ledgerChannel;
    savePayload.meta.campaign_title = fullDisplayTitle;
    savePayload.partner_info.kakao_user_id = kakaoId;
    savePayload.partner_info.phone = ledgerPhone;
    savePayload.partner_info.owner_name = ledgerOwnerName;
    savePayload.partner_info.channel_name = ledgerChannel || brandName;

    if (existingDraftObj && cellToCleanString_(existingDraftObj.fileId)) {
      isDuplicateDraft = true;
      savedFileId = cellToCleanString_(existingDraftObj.fileId);
      savePayload.meta.file_id = savedFileId;
      try {
        var exFile = DriveApp.getFileById(savedFileId);
        if (exFile) {
          exFile.setContent(JSON.stringify(savePayload, null, 2));
          if (typeof exFile.getUrl === "function") driveUrl = exFile.getUrl() || "";
        }
      } catch (eUpd) {}
    } else {
      var folder = getOrCreateIntakeFolder_();
      var safeCh = String(ledgerChannel || brandName || "설계초안").replace(/[\\\/:*?"<>|\s]+/g, "_");
      var safeNm = String(ledgerOwnerName || "고객").replace(/[\\\/:*?"<>|\s]+/g, "_");
      var draftFileName = tsFile + "_BP_" + safeCh + "_" + safeNm + ".json";
      var createdFile = folder.createFile(draftFileName, JSON.stringify(savePayload, null, 2), MimeType.PLAIN_TEXT);
      savedFileId = createdFile.getId();
      driveUrl = (typeof createdFile.getUrl === "function") ? (createdFile.getUrl() || "") : "";
      savePayload.meta.file_id = savedFileId;
      try { createdFile.setContent(JSON.stringify(savePayload, null, 2)); } catch (eIdW) {}
    }

    var draftEntry = {
      fileId: savedFileId,
      clientDraftId: clientDraftId,
      title: fullDisplayTitle,
      campaignTitle: cleanCampaignTitle,
      channelName: ledgerChannel || brandName,
      brandName: brandName || ledgerChannel,
      ownerKakaoId: kakaoId,
      ownerPhoneDigits: isValidPhoneForMatch_(ledgerPhone) ? ledgerPhone : "",
      createdAt: (existingDraftObj && existingDraftObj.createdAt) ? existingDraftObj.createdAt : tsCreated,
      createdAtMs: (existingDraftObj && Number(existingDraftObj.createdAtMs) > 0) ? Number(existingDraftObj.createdAtMs) : createdAtMs,
      updatedAt: tsShort,
      updatedAtMs: nowMs,
      handoff_status: "blueprint_pending",
      settingStatus: "전략설계완료",
      displayStatus: "전략 설계 완료 · 무료 세팅 신청 대기",
      driveUrl: driveUrl,
      alertSent: true
    };

    upsertMemberLedgerRow_(ss, {
      kakaoId: kakaoId,
      phone: ledgerPhone,
      name: ledgerOwnerName,
      channelName: ledgerChannel || brandName,
      plan: (existingLedger && existingLedger.record) ? existingLedger.record.plan : TIER_LEAD,
      stage: "설계완료(신청대기)",
      latestCampaignTitle: cleanCampaignTitle,
      latestFileId: savedFileId,
      nowShort: tsShort,
      addOrUpdateDraft: draftEntry
    }, { preserveHigherStage: true, forceChannelName: !!ledgerChannel });
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (eRel) {}
    }
  }

  // 최초 설계 완료 시에만 1회 순수 1줄 구글챗 알림 (재열람·중복 동기화 시 발송 0건)
  var webhookNotified = false;
  if (!isDuplicateDraft && req.skipGoogleChatAlert !== true) {
    try {
      var bpAlertRes = send1LineBlueprintAlert_(ledgerOwnerName, ledgerPhone, ledgerChannel || brandName, cleanCampaignTitle, clientDraftId);
      webhookNotified = !!(bpAlertRes && bpAlertRes.ok);
    } catch (eBpChat) {}
  }

  return {
    ok: true,
    fileId: savedFileId,
    clientDraftId: clientDraftId,
    channelName: ledgerChannel || brandName,
    campaignTitle: cleanCampaignTitle,
    title: fullDisplayTitle,
    driveUrl: driveUrl,
    createdAtMs: createdAtMs,
    updatedAtMs: nowMs,
    updatedAt: tsShort,
    ledgerUpdated: true,
    deduplicated: isDuplicateDraft,
    webhookNotified: webhookNotified
  };
}

/* =========================================================================
 * 0-D2. [V5.5] 캠페인접수이력 V5.5 12열(+_SYS_META) 구조 통일, 양방향 이동 & 전 시트 최신순 정렬
 * ========================================================================= */
function ensureCampaignHistorySheet_(ssOpt) {
  var ss = ssOpt || getControlSpreadsheet_();
  if (!ss) return null;
  var sheet = ss.getSheetByName(SHEET_NAME_HISTORY);
  var totalCols = HISTORY_HEADERS_V5.length; // 13

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME_HISTORY);
    if (typeof sheet.getMaxColumns === "function" && sheet.getMaxColumns() < totalCols) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), totalCols - sheet.getMaxColumns());
    }
    if (typeof sheet.getMaxRows === "function" && sheet.getMaxRows() < 1000) {
      sheet.insertRowsAfter(sheet.getMaxRows(), 1000 - sheet.getMaxRows());
    }
    sheet.getRange(1, 1, 1, totalCols)
      .setValues([HISTORY_HEADERS_V5])
      .setBackground("#182232")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold")
      .setHorizontalAlignment("center")
      .setVerticalAlignment("middle");
    if (typeof sheet.setRowHeight === "function") {
      sheet.setRowHeight(1, 30);
    }
    applyV5SheetLayoutAndValidations_(sheet, 2);
    return sheet;
  }

  // [V6.1.1] 1행 헤더가 이미 13열 V5.5/V6.0 규격과 일치하면 서식/마이그레이션 재적용 즉시 건너뜀
  if (isV5SheetHeaderReady_(sheet, HISTORY_HEADERS_V5, 1)) {
    return sheet;
  }

  var existingSchema = getControlSchema_(sheet);
  if (!existingSchema.isV55 || existingSchema.map.moveToControl === -1) {
    migrateCampaignHistoryToSimpleV5_(ss, sheet);
    sheet = ss.getSheetByName(SHEET_NAME_HISTORY);
  }
  return sheet;
}

function migrateCampaignHistoryToSimpleV5_(ssOpt, historySheetOpt) {
  var ss = ssOpt ||
    ((historySheetOpt && typeof historySheetOpt.getParent === "function") ? historySheetOpt.getParent() : null) ||
    getControlSpreadsheet_();
  var sheet = historySheetOpt || (ss ? ss.getSheetByName(SHEET_NAME_HISTORY) : null);
  if (!sheet) {
    return { ok: true, skipped: true, migratedRows: 0 };
  }

  var backupSheetName = createMigrationBackupTab_(ss, sheet, "백업_이력_");
  var oldSchema = getControlSchema_(sheet);
  var oldHeaderRow = oldSchema.headerRow;
  var oldLastRow = sheet.getLastRow();
  var beforeCount = 0;
  var oldRecords = [];
  var currentMonth = getCurrentYearMonth_();

  if (oldLastRow > oldHeaderRow) {
    var oldData = sheet.getRange(oldHeaderRow + 1, 1, oldLastRow - oldHeaderRow, oldSchema.colCount).getValues();
    for (var i = 0; i < oldData.length; i++) {
      var rawRow = oldData[i];
      if (!isValidRawControlRow_(rawRow, oldSchema)) continue;
      beforeCount++;

      var rec = parseControlRow_(rawRow, oldSchema, oldHeaderRow + 1 + i);
      rec.isEmpty = false;
      rec._sourceSheet = "HISTORY";
      rec.plan = normalizeTier_(rec.plan);
      rec.role = normalizeRole_(rec.role, rec.plan);

      if ((!rec.channelName || !rec.kakaoNickname) && rec.fileId) {
        var restored = tryRestoreChannelMetaFromDrive_(rec.fileId);
        if (!rec.channelName && restored.channelName) rec.channelName = restored.channelName;
        if (!rec.kakaoNickname && restored.kakaoNickname) rec.kakaoNickname = restored.kakaoNickname;
      }
      if (!rec.channelName && rec.industry && !rec.note) {
        rec.note = "[업종: " + rec.industry + "]";
      }
      if (!oldSchema.isSimpleV5) {
        rec.v55RowMode = rec.fileId ? "CAMPAIGN" : "LEGACY";
        if (!rec.fileId) {
          var legacyEff = getEffectiveRecordMonthly_(rec, currentMonth);
          rec.legacyMonthlyBonus = legacyEff;
          rec.legacyBonusMonth = legacyEff > 0 ? currentMonth : "";
          rec.legacyTotalBonus = Math.max(1, rec.personalTotalUsed || 1);
        } else {
          rec.legacyMonthlyBonus = 0;
          rec.legacyTotalBonus = 0;
        }
      }
      var normCk = normalizeChannelKey_(rec.channelName, rec.channelId);
      rec.channelKey = isUnassignedChannelKey_(normCk) ? "" : normCk;
      oldRecords.push(rec);
    }
  }

  var fixedHistorySchema = buildFixedV5Schema_(1, true);
  var totalCols = HISTORY_HEADERS_V5.length; // 13
  var migratedMatrix = [];
  if (oldRecords.length > 0) {
    var cSheet = ss ? findControlSheet_(ss) : null;
    var cRecs = cSheet ? readAllControlRecords_(cSheet, null, "CONTROL").records : [];
    var usageState = computeCombinedUserAndChannelUsage_(oldRecords.concat(cRecs), currentMonth);
    var chMap = usageState.byChannel;

    for (var r = 0; r < oldRecords.length; r++) {
      var recItem = oldRecords[r];
      var uKey = usageState.recToUserKey[r];
      var uBucket = uKey ? usageState.byUserKey[uKey] : null;
      var effMon = uBucket ? uBucket.monthlyUsed : getEffectiveRecordMonthly_(recItem, currentMonth);
      var effTot = uBucket ? uBucket.totalUsed : Math.max(1, recItem.personalTotalUsed);
      var effFree = uBucket ? (uBucket.personalFreeActions || 0) : (recItem.personalFreeActions || 0);
      recItem.personalTotalUsed = effTot;
      recItem.personalMonthlyUsed = effMon;
      recItem.personalFreeActions = effFree;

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
      var usageText = formatUsageDisplay_(recItem.plan, effTot, effMon, recItem.channelMonthlyUsed, recItem.channelMemberCount, effFree);
      migratedMatrix.push(serializeControlRow_(recItem, fixedHistorySchema, usageText));
    }
  }

  var afterCount = migratedMatrix.length;
  if (afterCount !== beforeCount) {
    var abortMsg = "캠페인접수이력 마이그레이션 행 수 불일치로 중단했습니다. (변환 전: " + beforeCount + "행 / 변환 후: " + afterCount + "행)";
    Logger.log("[migrateCampaignHistoryToSimpleV5_ ABORTED] " + abortMsg);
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

  var curMaxCols = (typeof sheet.getMaxColumns === "function") ? sheet.getMaxColumns() : totalCols;
  var curMaxRows = (typeof sheet.getMaxRows === "function") ? Math.max(sheet.getMaxRows(), oldLastRow, 10) : Math.max(oldLastRow, 10);
  try {
    var clrCols = Math.max(curMaxCols, oldSchema.colCount, totalCols);
    if (typeof sheet.getMaxColumns === "function" && clrCols > sheet.getMaxColumns()) clrCols = sheet.getMaxColumns();
    var preClr = sheet.getRange(2, 1, Math.max(1, curMaxRows - 1), Math.max(1, clrCols));
    if (typeof preClr.clearDataValidations === "function") preClr.clearDataValidations();
  } catch (preClrErr) {}

  if (curMaxCols < totalCols && typeof sheet.insertColumnsAfter === "function") {
    sheet.insertColumnsAfter(curMaxCols, totalCols - curMaxCols);
  }
  var nowMaxCols = (typeof sheet.getMaxColumns === "function") ? sheet.getMaxColumns() : totalCols;
  if (nowMaxCols > totalCols) {
    var delOk = false;
    try {
      if (typeof sheet.deleteColumns === "function") {
        sheet.deleteColumns(totalCols + 1, nowMaxCols - totalCols);
        delOk = true;
      }
    } catch (dErr) {}
    if (!delOk) {
      try { sheet.getRange(1, totalCols + 1, Math.max(oldLastRow, 10), nowMaxCols - totalCols).clearContent(); } catch (cErr) {}
    }
  }

  sheet.getRange(1, 1, 1, totalCols)
    .setValues([HISTORY_HEADERS_V5])
    .setBackground("#182232")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle");
  if (typeof sheet.setRowHeight === "function") {
    sheet.setRowHeight(1, 30);
  }

  var clearEndRow = Math.max(oldLastRow, 1 + migratedMatrix.length);
  if (clearEndRow >= 2) {
    var blankGrid = [];
    for (var br = 0; br < (clearEndRow - 1); br++) {
      var bRow = [];
      for (var bc = 0; bc < totalCols; bc++) bRow.push("");
      blankGrid.push(bRow);
    }
    sheet.getRange(2, 1, clearEndRow - 1, totalCols).setValues(blankGrid);
  }
  if (migratedMatrix.length > 0) {
    sheet.getRange(2, 1, migratedMatrix.length, totalCols).setValues(migratedMatrix);
  }

  applyV5SheetLayoutAndValidations_(sheet, 2);
  sortCampaignHistorySheet_(sheet);

  return {
    ok: true,
    sheetName: sheet.getName(),
    backupSheetName: backupSheetName,
    beforeCount: beforeCount,
    afterCount: afterCount,
    migratedRows: migratedMatrix.length,
    visibleColumns: CONTROL_VISIBLE_COL_COUNT_V5,
    totalColumns: CONTROL_TOTAL_COL_COUNT_V5
  };
}

function sortCampaignHistorySheet_(sheetOpt, optsOpt) {
  var opts = optsOpt || {};
  var lightweight = !!opts.lightweight;
  var ss = (sheetOpt && typeof sheetOpt.getParent === "function")
    ? (sheetOpt.getParent() || getControlSpreadsheet_())
    : getControlSpreadsheet_();
  var sheet = sheetOpt || (ss ? ss.getSheetByName(SHEET_NAME_HISTORY) : null);
  if (!sheet) {
    return { ok: true, skipped: true, sortedRows: 0, rowHeight: CONTROL_ROW_HEIGHT_PX };
  }

  var schema = getControlSchema_(sheet);
  var hRow = schema.headerRow;
  var lastRow = sheet.getLastRow();
  if (lastRow <= hRow) {
    return { ok: true, sheetName: sheet.getName(), sortedRows: 0, rowHeight: CONTROL_ROW_HEIGHT_PX };
  }

  var numRows = lastRow - hRow;
  var rawValues = sheet.getRange(hRow + 1, 1, numRows, schema.colCount).getValues();
  var currentMonth = getCurrentYearMonth_();
  var items = [];
  var historyRecs = [];

  for (var i = 0; i < rawValues.length; i++) {
    var rec = parseControlRow_(rawValues[i], schema, hRow + 1 + i);
    if (rec.isEmpty) continue;
    rec._sourceSheet = "HISTORY";
    rec.plan = normalizeTier_(rec.plan);
    rec.role = normalizeRole_(rec.role, rec.plan);
    var normCk = normalizeChannelKey_(rec.channelName, rec.channelId);
    rec.channelKey = isUnassignedChannelKey_(normCk) ? "" : normCk;
    items.push({
      rec: rec,
      recIdx: historyRecs.length,
      origIdx: i,
      ts: getEffectiveSortTimestampMs_(rec)
    });
    historyRecs.push(rec);
  }

  if (items.length === 0) {
    return { ok: true, sheetName: sheet.getName(), sortedRows: 0, rowHeight: CONTROL_ROW_HEIGHT_PX };
  }

  // 관제탑 + 캠페인접수이력 양 시트 통합 사용횟수 계산
  var cSheet = ss ? findControlSheet_(ss) : null;
  var cRecs = cSheet ? readAllControlRecords_(cSheet, null, "CONTROL").records : [];
  var usageState = computeCombinedUserAndChannelUsage_(historyRecs.concat(cRecs), currentMonth);
  var chUsageMap = usageState.byChannel;

  // 최신 접수일시 최상단(내림차순), 공백 날짜는 하단 배치
  items.sort(function (a, b) {
    var tsA = (typeof a.ts === "number" && Number.isFinite(a.ts)) ? a.ts : 0;
    var tsB = (typeof b.ts === "number" && Number.isFinite(b.ts)) ? b.ts : 0;
    if (tsB !== tsA) return tsB - tsA;
    return a.origIdx - b.origIdx;
  });

  var sortedRows = [];
  for (var k = 0; k < items.length; k++) {
    var it = items[k];
    var recObj = it.rec;
    var uKey = usageState.recToUserKey[it.recIdx];
    var uBucket = uKey ? usageState.byUserKey[uKey] : null;
    var effMon = uBucket ? uBucket.monthlyUsed : getEffectiveRecordMonthly_(recObj, currentMonth);
    var effTot = uBucket ? uBucket.totalUsed : recObj.personalTotalUsed;
    var effFree = uBucket ? (uBucket.personalFreeActions || 0) : (recObj.personalFreeActions || 0);
    recObj.personalTotalUsed = effTot;
    recObj.personalFreeActions = effFree;
    if (recObj.activeMonth === currentMonth || effMon > 0) {
      recObj.personalMonthlyUsed = effMon;
    }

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
    var usageText = formatUsageDisplay_(recObj.plan, effTot, effMon, recObj.channelMonthlyUsed, recObj.channelMemberCount, effFree);
    sortedRows.push(serializeControlRow_(recObj, schema, usageText));
  }

  while (sortedRows.length < numRows) {
    var blank = [];
    for (var bc = 0; bc < schema.colCount; bc++) blank.push("");
    sortedRows.push(blank);
  }

  sheet.getRange(hRow + 1, 1, sortedRows.length, schema.colCount).setValues(sortedRows);

  var writtenCount = items.length;
  if (writtenCount > 0 && !lightweight) {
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
      ensureCheckboxColumnRange_(sheet, hRow + 1, writtenCount, schema.map.detail + 1);
    }
    if (schema.map.moveToControl !== -1) {
      ensureCheckboxColumnRange_(sheet, hRow + 1, writtenCount, schema.map.moveToControl + 1);
    }
    ensureRangeDropdownsBatch_(sheet, hRow + 1, writtenCount, schema);
    ensurePlanValidationV71_(sheet);
    applyPlanConditionalFormattingV71_(sheet, hRow + 1);
    if (schema.map.sysMeta !== -1 && typeof sheet.hideColumns === "function") {
      try { sheet.hideColumns(schema.map.sysMeta + 1); } catch (eH) {}
    }
    applyControlTowerFreeze_(sheet);
  }

  return {
    ok: true,
    sheetName: sheet.getName(),
    sortedRows: writtenCount,
    rowHeight: CONTROL_ROW_HEIGHT_PX
  };
}

/**
 * [V5.5] 관제탑 [완료] 체크박스 TRUE -> 세팅완료 전환 + [캠페인접수이력] 이동 + 양 시트 최신순 자동 정렬
 */
function archiveControlTowerRowToHistory(controlSheetOpt, rowNum) {
  var cSheet = controlSheetOpt || getOrInitControlSheet_();
  if (!cSheet) {
    return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
  }
  var ss = (typeof cSheet.getParent === "function") ? (cSheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
  var cSchema = getControlSchema_(cSheet);
  if (!rowNum || rowNum <= cSchema.headerRow || rowNum > cSheet.getLastRow()) {
    return { ok: false, error: "유효한 관제탑 데이터 행 번호가 아닙니다: " + rowNum };
  }

  var rowArr = cSheet.getRange(rowNum, 1, 1, cSchema.colCount).getValues()[0];
  var rec = parseControlRow_(rowArr, cSchema, rowNum);
  if (rec.isEmpty) {
    if (cSchema.map.complete !== -1) cSheet.getRange(rowNum, cSchema.map.complete + 1).setValue(false);
    return { ok: false, error: "빈 행은 캠페인접수이력으로 이동할 수 없습니다." };
  }

  var prevStatus = rec.settingStatus || CONFIRM_UNCHECKED;
  var nowComplete = new Date();
  var completedAt = formatDateKst_(nowComplete, "yyyy-MM-dd HH:mm");
  rec.prevSettingStatus = prevStatus;
  if (!rec.originalCreatedAt && rec.createdAt) {
    rec.originalCreatedAt = rec.createdAt;
  }
  rec.completedAt = completedAt;
  rec.completedAtMs = nowComplete.getTime();
  rec.settingStatus = CONFIRM_DONE;
  rec.statusLog = appendLogEntry_(
    rec.statusLog,
    "관제탑 완료 처리 -> 캠페인접수이력 이동 (기존 세팅상태: " + prevStatus + ")"
  );

  var hSheet = ensureCampaignHistorySheet_(ss);
  if (!hSheet) {
    return { ok: false, error: "캠페인접수이력 시트를 생성하거나 찾을 수 없습니다." };
  }
  var hSchema = getControlSchema_(hSheet);
  var targetRow = Math.max(hSchema.headerRow + 1, hSheet.getLastRow() + 1);
  var hRowOut = serializeControlRow_(rec, hSchema);
  hSheet.getRange(targetRow, 1, 1, hSchema.colCount).setValues([hRowOut]);
  ensureRowDropdowns_(hSheet, targetRow);
  enforceCompactControlTowerRow_(hSheet, targetRow);

  // 관제탑에서 원본 행 삭제
  if (typeof cSheet.deleteRow === "function") {
    cSheet.deleteRow(rowNum);
  }

  // 이동 직후 두 시트 모두 최신 날짜 최상단 자동 정렬 + 사용횟수 동기화 + 36px 고정 + 회원·리드원장 완료 동기화
  if (ss && (rec.kakaoId || isValidPhoneForMatch_(rec.phone))) {
    try {
      upsertMemberLedgerRow_(ss, {
        kakaoId: rec.kakaoId,
        phone: rec.phone,
        name: rec.realName,
        channelName: rec.channelName,
        plan: rec.plan,
        stage: CONFIRM_DONE,
        latestCampaignTitle: rec.campaignTitle || rec.channelName,
        latestFileId: rec.fileId || "",
        nowShort: completedAt
      }, { preserveHigherStage: false });
    } catch (eLedArch) {}
  }
  var cSort = sortAndGroupControlTowerRows(cSheet);
  var hSort = sortCampaignHistorySheet_(hSheet);

  return {
    ok: true,
    action: "ARCHIVE_TO_HISTORY",
    fileId: rec.fileId || "",
    realName: rec.realName || "",
    channelName: rec.channelName || "",
    prevSettingStatus: prevStatus,
    completedAt: completedAt,
    settingStatus: CONFIRM_DONE,
    controlRows: cSort.sortedRows || 0,
    historyRows: hSort.sortedRows || 0
  };
}

/**
 * [V5.5] 캠페인접수이력 [관제탑 이동] 체크박스 TRUE -> 관제탑 복귀 + 작업상태 복원 + 양 시트 최신순 자동 정렬
 */
function restoreHistoryRowToControlTower(historySheetOpt, rowNum) {
  var ss = (historySheetOpt && typeof historySheetOpt.getParent === "function")
    ? (historySheetOpt.getParent() || getControlSpreadsheet_())
    : getControlSpreadsheet_();
  var hSheet = historySheetOpt || (ss ? ss.getSheetByName(SHEET_NAME_HISTORY) : null);
  if (!hSheet) {
    return { ok: false, error: "캠페인접수이력 시트를 찾을 수 없습니다." };
  }
  var hSchema = getControlSchema_(hSheet);
  if (!rowNum || rowNum <= hSchema.headerRow || rowNum > hSheet.getLastRow()) {
    return { ok: false, error: "유효한 캠페인접수이력 데이터 행 번호가 아닙니다: " + rowNum };
  }

  var rowArr = hSheet.getRange(rowNum, 1, 1, hSchema.colCount).getValues()[0];
  var rec = parseControlRow_(rowArr, hSchema, rowNum);
  if (rec.isEmpty) {
    if (hSchema.map.moveToControl !== -1) hSheet.getRange(rowNum, hSchema.map.moveToControl + 1).setValue(false);
    return { ok: false, error: "빈 행은 관제탑으로 이동할 수 없습니다." };
  }

  var prevStatus = cellToCleanString_(rec.prevSettingStatus || (rec.rawMeta && rec.rawMeta.prevSettingStatus));
  if (rec.settingStatus === CONFIRM_DONE) {
    if (prevStatus && prevStatus !== CONFIRM_DONE) {
      rec.settingStatus = prevStatus;
    } else {
      rec.settingStatus = CONFIRM_REQUESTED;
    }
  }
  rec.statusLog = appendLogEntry_(
    rec.statusLog,
    "캠페인접수이력 -> 관제탑 복귀 (복원 세팅상태: " + rec.settingStatus + ")"
  );

  var cSheet = (ss ? findControlSheet_(ss) : null) || getOrInitControlSheet_();
  if (!cSheet) {
    return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
  }
  var cSchema = getControlSchema_(cSheet);
  var targetRow = Math.max(cSchema.headerRow + 1, cSheet.getLastRow() + 1);
  var cRowOut = serializeControlRow_(rec, cSchema);
  cSheet.getRange(targetRow, 1, 1, cSchema.colCount).setValues([cRowOut]);
  ensureRowDropdowns_(cSheet, targetRow);
  enforceCompactControlTowerRow_(cSheet, targetRow);

  // 캠페인접수이력에서 원본 행 삭제
  if (typeof hSheet.deleteRow === "function") {
    hSheet.deleteRow(rowNum);
  }

  // 복귀 직후 두 시트 모두 최신 날짜 최상단 자동 정렬 + 사용횟수 동기화 + 36px 고정
  var cSort = sortAndGroupControlTowerRows(cSheet);
  var hSort = sortCampaignHistorySheet_(hSheet);

  return {
    ok: true,
    action: "RESTORE_TO_CONTROL",
    fileId: rec.fileId || "",
    realName: rec.realName || "",
    channelName: rec.channelName || "",
    restoredSettingStatus: rec.settingStatus,
    controlRows: cSort.sortedRows || 0,
    historyRows: hSort.sortedRows || 0
  };
}

/* =========================================================================
 * 0-D3. [V6.0.1] 회원 정보(채널명·역할·플랜) 양 시트 실시간/일괄 동기화 & 카톡 닉네임 자동 채움(Backfill)
 * ========================================================================= */
function buildPhoneRequiredBlockedResponse_() {
  var msg = "전화번호가 없는 계정입니다. 본인인증(전화번호)이 등록된 카카오 계정으로 로그인해 주세요.";
  return {
    ok: false,
    success: false,
    verified: false,
    allowed: false,
    code: "PHONE_NUMBER_REQUIRED",
    message: msg,
    error: msg
  };
}

function isSameMemberIdentity_(uidA, phoneA, uidB, phoneB) {
  var aUid = cellToCleanString_(uidA);
  var bUid = cellToCleanString_(uidB);
  var aPh = normalizePhone_(phoneA || "");
  var bPh = normalizePhone_(phoneB || "");
  var aPhOk = isValidPhoneForMatch_(aPh);
  var bPhOk = isValidPhoneForMatch_(bPh);

  if (!aUid && !aPhOk) return false;
  if (!bUid && !bPhOk) return false;

  if (aUid && bUid) {
    return aUid === bUid;
  }
  return (aPhOk && bPhOk && aPh === bPh);
}

function extractRowMemberIdentity_(rowArr, schema) {
  var m = schema.map;
  var meta = (m.sysMeta !== -1) ? parseSysMeta_(readCellByMap_(rowArr, m.sysMeta)) : {};
  var kakaoId = cellToCleanString_(m.kakaoId !== -1 ? readCellByMap_(rowArr, m.kakaoId) : "") || cellToCleanString_(meta.kakaoId);
  var phone = normalizePhone_((m.phone !== -1 ? readCellByMap_(rowArr, m.phone) : "") || meta.phone || "");
  return {
    meta: meta,
    kakaoId: kakaoId,
    phone: phone,
    hasValidIdentity: !!(kakaoId || isValidPhoneForMatch_(phone))
  };
}

function applyMemberProfileToRawRow_(rowArr, schema, profile) {
  var m = schema.map;
  var meta = (m.sysMeta !== -1) ? parseSysMeta_(readCellByMap_(rowArr, m.sysMeta)) : {};
  var targetPlan = normalizeTier_(profile.plan);
  var targetRawPlan = cellToCleanString_(profile.rawPlan || "");
  var targetIsAdminOp = !!(profile.isAdminOperator || isAdminPlanLabel_(targetRawPlan) || targetPlan === TIER_OPERATOR);
  if (targetIsAdminOp) targetPlan = TIER_OPERATOR;
  var targetRole = normalizeRole_(profile.role, targetPlan);
  var targetChannelName = cellToCleanString_(profile.channelName);
  var targetChannelId = cellToCleanString_(profile.channelId);
  var normCk = normalizeChannelKey_(targetChannelName, targetChannelId);
  var targetChannelKey = isUnassignedChannelKey_(normCk) ? "" : normCk;
  var roleDisplay = formatRoleDisplay_(targetRole, targetPlan);
  var planDisplay = formatPlanDisplay_(targetPlan, targetIsAdminOp ? PLAN_DISPLAY_ADMIN : "");

  var changed = false;
  if (m.channelName !== -1 && cellToCleanString_(rowArr[m.channelName]) !== targetChannelName) {
    rowArr[m.channelName] = targetChannelName;
    changed = true;
  }
  if (m.role !== -1 && cellToCleanString_(rowArr[m.role]) !== roleDisplay) {
    rowArr[m.role] = roleDisplay;
    changed = true;
  }
  if (m.plan !== -1 && cellToCleanString_(rowArr[m.plan]) !== planDisplay) {
    rowArr[m.plan] = planDisplay;
    changed = true;
  }
  if (m.sysMeta !== -1) {
    var prevMetaChannelName = cellToCleanString_(meta.channelName);
    var prevMetaChannelKey = cellToCleanString_(meta.channelKey);
    var prevMetaRole = cellToCleanString_(meta.role);
    var prevMetaPlan = cellToCleanString_(meta.plan);
    var prevMetaTier = cellToCleanString_(meta.tier);
    var prevMetaRawPlan = cellToCleanString_(meta.rawPlan);
    var prevMetaIsAdminOp = !!meta.isAdminOperator;
    var nextMetaRawPlan = targetIsAdminOp ? PLAN_DISPLAY_ADMIN : "";
    if (prevMetaChannelName !== targetChannelName ||
        prevMetaChannelKey !== targetChannelKey ||
        prevMetaRole !== targetRole ||
        prevMetaPlan !== targetPlan ||
        prevMetaTier !== targetPlan ||
        prevMetaRawPlan !== nextMetaRawPlan ||
        prevMetaIsAdminOp !== targetIsAdminOp) {
      changed = true;
    }
    meta.channelName = targetChannelName;
    meta.channelId = targetChannelId;
    meta.channelKey = targetChannelKey;
    meta.role = targetRole;
    meta.plan = targetPlan;
    meta.tier = targetPlan;
    meta.rawPlan = nextMetaRawPlan;
    meta.isAdminOperator = targetIsAdminOp;
    rowArr[m.sysMeta] = JSON.stringify(meta);
  }
  return changed;
}

/**
 * [V6.0.1] 관제탑에서 회원(채널명/역할/플랜) 수정 시 동일 회원의 관제탑 타 행 + 캠페인접수이력 전체 행 실시간 동기화
 */
function syncMemberProfileAcrossSheets_(controlSheetOpt, editedRowNum) {
  var cSheet = controlSheetOpt || getOrInitControlSheet_();
  if (!cSheet) {
    return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
  }
  var cSchema = getControlSchema_(cSheet);
  var lastRow = cSheet.getLastRow();
  if (!editedRowNum || editedRowNum < cSchema.dataStartRow || editedRowNum > lastRow) {
    return { ok: false, skipped: true, error: "유효한 관제탑 데이터 행 번호가 아닙니다: " + editedRowNum };
  }

  var cNumRows = lastRow - cSchema.headerRow;
  var cVals = cSheet.getRange(cSchema.dataStartRow, 1, cNumRows, cSchema.colCount).getValues();
  var editedIdx = editedRowNum - cSchema.dataStartRow;
  var editedRow = cVals[editedIdx];
  if (!editedRow || !isValidRawControlRow_(editedRow, cSchema)) {
    return { ok: true, skipped: true, syncedControlRows: 0, syncedHistoryRows: 0, totalSyncedRows: 0 };
  }

  var m = cSchema.map;
  var srcId = extractRowMemberIdentity_(editedRow, cSchema);
  var srcMeta = srcId.meta;
  var newChannelName = (m.channelName !== -1)
    ? cellToCleanString_(readCellByMap_(editedRow, m.channelName))
    : cellToCleanString_(srcMeta.channelName);
  var rawPlan = (m.plan !== -1)
    ? cellToCleanString_(readCellByMap_(editedRow, m.plan))
    : cellToCleanString_(srcMeta.plan || srcMeta.tier || TIER_LEAD);
  var newPlan = normalizeTier_(rawPlan);
  var rawRole = (m.role !== -1)
    ? cellToCleanString_(readCellByMap_(editedRow, m.role))
    : cellToCleanString_(srcMeta.role || ROLE_MASTER);
  var newRole = normalizeRole_(rawRole, newPlan);
  var prevChannelName = cellToCleanString_(srcMeta.channelName);
  var newChannelId = (newChannelName && newChannelName === prevChannelName)
    ? cellToCleanString_(srcMeta.channelId)
    : "";
  var normCk = normalizeChannelKey_(newChannelName, newChannelId);
  var newChannelKey = isUnassignedChannelKey_(normCk) ? "" : normCk;

  var targetProfile = {
    channelName: newChannelName,
    channelId: newChannelId,
    channelKey: newChannelKey,
    role: newRole,
    plan: newPlan,
    rawPlan: isAdminPlanLabel_(rawPlan) ? rawPlan : "",
    isAdminOperator: isAdminPlanLabel_(rawPlan)
  };

  var canPropagate = srcId.hasValidIdentity;
  var syncedControlRows = 0;
  var controlDirty = false;

  // 1) 관제탑: 수정 행 정규화 + 동일 회원의 다른 행 동기화 (kakaoId·전화번호 둘 다 없으면 단독 행만 갱신)
  for (var i = 0; i < cVals.length; i++) {
    if (!isValidRawControlRow_(cVals[i], cSchema)) continue;
    if (i === editedIdx) {
      applyMemberProfileToRawRow_(cVals[i], cSchema, targetProfile);
      controlDirty = true;
      continue;
    }
    if (!canPropagate) continue;
    var candC = extractRowMemberIdentity_(cVals[i], cSchema);
    if (!candC.hasValidIdentity) continue;
    if (isSameMemberIdentity_(srcId.kakaoId, srcId.phone, candC.kakaoId, candC.phone)) {
      if (applyMemberProfileToRawRow_(cVals[i], cSchema, targetProfile)) {
        syncedControlRows++;
        controlDirty = true;
      }
    }
  }
  if (controlDirty) {
    cSheet.getRange(cSchema.dataStartRow, 1, cVals.length, cSchema.colCount).setValues(cVals);
  }

  // 2) 캠페인접수이력: 동일 회원의 모든 과거 행 동기화
  var ss = (typeof cSheet.getParent === "function") ? (cSheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
  var hSheet = ss ? ss.getSheetByName(SHEET_NAME_HISTORY) : null;
  var syncedHistoryRows = 0;
  if (canPropagate && hSheet) {
    var hSchema = getControlSchema_(hSheet);
    var hLastRow = hSheet.getLastRow();
    if (hLastRow >= hSchema.dataStartRow) {
      var hNumRows = hLastRow - hSchema.headerRow;
      var hVals = hSheet.getRange(hSchema.dataStartRow, 1, hNumRows, hSchema.colCount).getValues();
      var historyDirty = false;
      for (var j = 0; j < hVals.length; j++) {
        if (!isValidRawControlRow_(hVals[j], hSchema)) continue;
        var candH = extractRowMemberIdentity_(hVals[j], hSchema);
        if (!candH.hasValidIdentity) continue;
        if (isSameMemberIdentity_(srcId.kakaoId, srcId.phone, candH.kakaoId, candH.phone)) {
          if (applyMemberProfileToRawRow_(hVals[j], hSchema, targetProfile)) {
            syncedHistoryRows++;
            historyDirty = true;
          }
        }
      }
      if (historyDirty) {
        hSheet.getRange(hSchema.dataStartRow, 1, hVals.length, hSchema.colCount).setValues(hVals);
      }
    }
  }

  // 3) 동기화 직후 양 시트 합산 사용횟수 최신화 및 자동 정렬
  sortAndGroupControlTowerRows(cSheet);
  if (hSheet) {
    sortCampaignHistorySheet_(hSheet);
  }

  return {
    ok: true,
    isolated: !canPropagate,
    kakaoId: srcId.kakaoId,
    phone: srcId.phone,
    channelName: newChannelName,
    channelKey: newChannelKey,
    role: newRole,
    plan: newPlan,
    syncedControlRows: syncedControlRows,
    syncedHistoryRows: syncedHistoryRows,
    totalSyncedRows: syncedControlRows + syncedHistoryRows
  };
}

/**
 * [V6.0.1] 관제탑 회원별 최신(채널명·역할·플랜) 기준으로 관제탑 타 행 및 캠페인접수이력 과거 행 전체 일괄 동기화
 */
function syncAllMemberProfilesToHistory_(ssOpt, controlSheetOpt) {
  var ss = ssOpt || getControlSpreadsheet_();
  var cSheet = controlSheetOpt || (ss ? findControlSheet_(ss) : null) || getOrInitControlSheet_();
  if (!cSheet) {
    return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
  }
  if (!ss && typeof cSheet.getParent === "function") {
    ss = cSheet.getParent() || getControlSpreadsheet_();
  }

  var cSchema = getControlSchema_(cSheet);
  var cLastRow = cSheet.getLastRow();
  if (cLastRow < cSchema.dataStartRow) {
    return { ok: true, memberCount: 0, syncedControlRows: 0, syncedHistoryRows: 0, totalSyncedRows: 0, skippedIsolatedRows: 0 };
  }

  var cNumRows = cLastRow - cSchema.headerRow;
  var cVals = cSheet.getRange(cSchema.dataStartRow, 1, cNumRows, cSchema.colCount).getValues();
  var cm = cSchema.map;

  // 1) 관제탑 행을 최신순으로 스캔하여 회원별 최신 프로필 맵 구축 (kakaoId 우선, 없으면 유효 전화번호; 둘 다 없으면 격리 제외)
  var candidates = [];
  var skippedIsolatedRows = 0;
  for (var i = 0; i < cVals.length; i++) {
    var row = cVals[i];
    if (!isValidRawControlRow_(row, cSchema)) continue;
    var idInfo = extractRowMemberIdentity_(row, cSchema);
    if (!idInfo.hasValidIdentity) {
      skippedIsolatedRows++;
      continue;
    }
    var rec = parseControlRow_(row, cSchema, cSchema.dataStartRow + i);
    var chName = (cm.channelName !== -1) ? cellToCleanString_(readCellByMap_(row, cm.channelName)) : rec.channelName;
    var rawPl = (cm.plan !== -1) ? cellToCleanString_(readCellByMap_(row, cm.plan)) : rec.plan;
    var isAdminOpCand = isAdminPlanLabel_(rawPl) || (rawPl === "" && !!rec.isAdminOperator);
    var effRawPl = isAdminOpCand ? PLAN_DISPLAY_ADMIN : "";
    var normPl = isAdminOpCand ? TIER_OPERATOR : normalizeTier_(rawPl);
    var rawRl = (cm.role !== -1) ? cellToCleanString_(readCellByMap_(row, cm.role)) : rec.role;
    var normRl = normalizeRole_(rawRl, normPl);
    var chId = (chName && chName === cellToCleanString_(idInfo.meta.channelName)) ? cellToCleanString_(idInfo.meta.channelId) : "";
    var normCk = normalizeChannelKey_(chName, chId);
    candidates.push({
      idx: i,
      ts: getEffectiveSortTimestampMs_(rec),
      kakaoId: idInfo.kakaoId,
      phone: idInfo.phone,
      channelName: chName,
      channelId: chId,
      channelKey: isUnassignedChannelKey_(normCk) ? "" : normCk,
      role: normRl,
      plan: normPl,
      rawPlan: isAdminOpCand ? (effRawPl || PLAN_DISPLAY_ADMIN) : "",
      isAdminOperator: isAdminOpCand
    });
  }

  candidates.sort(function (a, b) {
    if (b.ts !== a.ts) return b.ts - a.ts;
    return a.idx - b.idx;
  });

  var memberProfiles = [];
  for (var c = 0; c < candidates.length; c++) {
    var cand = candidates[c];
    var exists = false;
    for (var mp = 0; mp < memberProfiles.length; mp++) {
      if (isSameMemberIdentity_(memberProfiles[mp].kakaoId, memberProfiles[mp].phone, cand.kakaoId, cand.phone)) {
        exists = true;
        break;
      }
    }
    if (!exists) {
      memberProfiles.push(cand);
    }
  }

  function findProfileForRow_(candUid, candPhone) {
    // 비공백 kakaoId 일치 최우선
    if (candUid) {
      for (var p1 = 0; p1 < memberProfiles.length; p1++) {
        if (memberProfiles[p1].kakaoId && memberProfiles[p1].kakaoId === candUid) {
          return memberProfiles[p1];
        }
      }
    }
    // kakaoId가 없거나 상대방이 사전등록 행(kakaoId 공백)인 경우 유효 전화번호 일치 폴백
    for (var p2 = 0; p2 < memberProfiles.length; p2++) {
      if (isSameMemberIdentity_(memberProfiles[p2].kakaoId, memberProfiles[p2].phone, candUid, candPhone)) {
        return memberProfiles[p2];
      }
    }
    return null;
  }

  // 2) 관제탑 내 동일 회원의 구형/불일치 행 일괄 보정
  var syncedControlRows = 0;
  var controlDirty = false;
  for (var ci = 0; ci < cVals.length; ci++) {
    if (!isValidRawControlRow_(cVals[ci], cSchema)) continue;
    var cId = extractRowMemberIdentity_(cVals[ci], cSchema);
    if (!cId.hasValidIdentity) continue;
    var profC = findProfileForRow_(cId.kakaoId, cId.phone);
    if (!profC) continue;
    if (applyMemberProfileToRawRow_(cVals[ci], cSchema, profC)) {
      syncedControlRows++;
      controlDirty = true;
    }
  }
  if (controlDirty) {
    cSheet.getRange(cSchema.dataStartRow, 1, cVals.length, cSchema.colCount).setValues(cVals);
  }

  // 3) 캠페인접수이력 과거 행 전체 일괄 보정
  var hSheet = ss ? ss.getSheetByName(SHEET_NAME_HISTORY) : null;
  var syncedHistoryRows = 0;
  if (hSheet) {
    var hSchema = getControlSchema_(hSheet);
    var hLastRow = hSheet.getLastRow();
    if (hLastRow >= hSchema.dataStartRow) {
      var hNumRows = hLastRow - hSchema.headerRow;
      var hVals = hSheet.getRange(hSchema.dataStartRow, 1, hNumRows, hSchema.colCount).getValues();
      var historyDirty = false;
      for (var hi = 0; hi < hVals.length; hi++) {
        if (!isValidRawControlRow_(hVals[hi], hSchema)) continue;
        var hId = extractRowMemberIdentity_(hVals[hi], hSchema);
        if (!hId.hasValidIdentity) continue;
        var profH = findProfileForRow_(hId.kakaoId, hId.phone);
        if (!profH) continue;
        if (applyMemberProfileToRawRow_(hVals[hi], hSchema, profH)) {
          syncedHistoryRows++;
          historyDirty = true;
        }
      }
      if (historyDirty) {
        hSheet.getRange(hSchema.dataStartRow, 1, hVals.length, hSchema.colCount).setValues(hVals);
      }
    }
  }

  // 4) 양 시트 합산 사용횟수 최신화 + 자동 정렬
  sortAndGroupControlTowerRows(cSheet);
  if (hSheet) {
    sortCampaignHistorySheet_(hSheet);
  }

  return {
    ok: true,
    memberCount: memberProfiles.length,
    syncedControlRows: syncedControlRows,
    syncedHistoryRows: syncedHistoryRows,
    totalSyncedRows: syncedControlRows + syncedHistoryRows,
    skippedIsolatedRows: skippedIsolatedRows
  };
}

/**
 * [V6.0.1 / V6.1.1] 기존 회원 재로그인 / 캠페인 제출·수정 시 카톡 닉네임 양 시트(관제탑 + 캠페인접수이력) 자동 채움(Backfill) & 오염값("???") 복구
 *  - 오염값("???", "\uFFFD" 등)은 절대 기록하거나 정상 값을 덮어쓰지 않음
 *  - 변경된 행의 닉네임/_SYS_META 셀만 최소 비용으로 업데이트
 */
function backfillMemberKakaoNicknameAcrossSheets_(ssOpt, controlSheetOpt, kakaoUserId, normPhone, kakaoNickname) {
  var nick = sanitizeCorruptedText_(kakaoNickname);
  if (!nick) {
    return { ok: true, updatedControlRows: 0, updatedHistoryRows: 0, totalUpdatedRows: 0 };
  }
  var uid = cellToCleanString_(kakaoUserId);
  var phone = normalizePhone_(normPhone || "");
  if (!uid && !isValidPhoneForMatch_(phone)) {
    return { ok: true, updatedControlRows: 0, updatedHistoryRows: 0, totalUpdatedRows: 0 };
  }

  var ss = ssOpt || getControlSpreadsheet_();
  var cSheet = controlSheetOpt || (ss ? findControlSheet_(ss) : null);
  var hSheet = ss ? ss.getSheetByName(SHEET_NAME_HISTORY) : null;

  function applyNickToSheet_(sheet) {
    if (!sheet) return 0;
    var schema = getControlSchema_(sheet);
    var lastRow = sheet.getLastRow();
    if (lastRow < schema.dataStartRow) return 0;
    var numRows = lastRow - schema.headerRow;
    var vals = sheet.getRange(schema.dataStartRow, 1, numRows, schema.colCount).getValues();
    var m = schema.map;
    var updated = 0;

    for (var i = 0; i < vals.length; i++) {
      if (!isValidRawControlRow_(vals[i], schema)) continue;
      var rowId = extractRowMemberIdentity_(vals[i], schema);
      if (!rowId.hasValidIdentity) continue;
      if (!isSameMemberIdentity_(uid, phone, rowId.kakaoId, rowId.phone)) continue;

      var rowNum = schema.dataStartRow + i;
      var cellChanged = false;
      var metaChanged = false;
      if (m.kakaoNickname !== -1) {
        var rawCellNick = cellToCleanString_(vals[i][m.kakaoNickname]);
        if (rawCellNick !== nick) {
          vals[i][m.kakaoNickname] = nick;
          cellChanged = true;
        }
      }
      var nextMetaJson = "";
      if (m.sysMeta !== -1) {
        var meta = parseSysMeta_(readCellByMap_(vals[i], m.sysMeta));
        var rawMetaNick = cellToCleanString_(meta.kakaoNickname);
        if (rawMetaNick !== nick) {
          meta.kakaoNickname = nick;
          nextMetaJson = JSON.stringify(meta);
          vals[i][m.sysMeta] = nextMetaJson;
          metaChanged = true;
        }
      }
      if (cellChanged || metaChanged) {
        if (cellChanged && m.kakaoNickname !== -1) {
          sheet.getRange(rowNum, m.kakaoNickname + 1).setValue(nick);
        }
        if (metaChanged && m.sysMeta !== -1) {
          sheet.getRange(rowNum, m.sysMeta + 1).setValue(nextMetaJson);
        }
        updated++;
      }
    }
    return updated;
  }

  var updatedControlRows = applyNickToSheet_(cSheet);
  var updatedHistoryRows = applyNickToSheet_(hSheet);
  return {
    ok: true,
    nickname: nick,
    updatedControlRows: updatedControlRows,
    updatedHistoryRows: updatedHistoryRows,
    totalUpdatedRows: updatedControlRows + updatedHistoryRows
  };
}

/**
 * [V5.5] 범용 최신 날짜 최상단(내림차순) 정렬 — 날짜/일시 열 보유 모든 운영 시트 지원 (백업 탭 자동 제외)
 */
function sortSheetByLatestDateDesc_(sheet, optionsOpt) {
  if (!sheet) return { ok: false, error: "시트가 없습니다." };
  var name = (typeof sheet.getName === "function") ? String(sheet.getName() || "").trim() : "";
  if (name.indexOf("백업_") === 0) {
    return { ok: true, skipped: true, reason: "BACKUP_SHEET", sheetName: name, sortedRows: 0 };
  }
  if (name === SHEET_NAME_CONTROL || name === SHEET_NAME_CONTROL_ALT) {
    return sortAndGroupControlTowerRows(sheet);
  }
  if (name === SHEET_NAME_HISTORY) {
    return sortCampaignHistorySheet_(sheet);
  }

  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return { ok: true, skipped: true, reason: "NO_DATA_ROWS", sheetName: name, sortedRows: 0 };
  }

  var scanRows = Math.min(lastRow, 10);
  var lastCol = (typeof sheet.getLastColumn === "function") ? sheet.getLastColumn() : 0;
  var maxCol = (typeof sheet.getMaxColumns === "function") ? sheet.getMaxColumns() : 20;
  var scanCols = lastCol > 0 ? Math.min(lastCol, maxCol || lastCol) : Math.min(20, maxCol || 20);
  if (scanCols < 1) {
    return { ok: true, skipped: true, reason: "NO_COLUMNS", sheetName: name, sortedRows: 0 };
  }

  var dateAliases = [
    "접수일시", "기록일시", "발생일시", "생성일시", "등록일시", "수정일시", "처리일시",
    "일시", "날짜", "created_at", "createdat", "timestamp", "date", "time"
  ];
  var headerVals = sheet.getRange(1, 1, scanRows, scanCols).getValues();
  var headerRow = -1;
  var dateColIdx = -1;
  var dateHeaderName = "";
  var colCount = scanCols;

  for (var r = 0; r < headerVals.length; r++) {
    var row = headerVals[r];
    var foundIdx = matchHeaderIndex_(row, dateAliases);
    if (foundIdx !== -1) {
      headerRow = r + 1;
      dateColIdx = foundIdx;
      dateHeaderName = String(row[foundIdx] || "").trim();
      var nonEmptyLast = 0;
      for (var c = row.length - 1; c >= 0; c--) {
        if (String(row[c] || "").trim() !== "") {
          nonEmptyLast = c + 1;
          break;
        }
      }
      if (nonEmptyLast > 0) colCount = Math.max(nonEmptyLast, lastCol || nonEmptyLast);
      if (maxCol > 0 && colCount > maxCol) colCount = maxCol;
      break;
    }
  }

  if (headerRow === -1 || dateColIdx === -1) {
    return { ok: true, skipped: true, reason: "NO_DATE_COLUMN", sheetName: name, sortedRows: 0 };
  }
  if (lastRow <= headerRow) {
    return { ok: true, sheetName: name, headerRow: headerRow, dateHeader: dateHeaderName, sortedRows: 0 };
  }

  var numRows = lastRow - headerRow;
  var data = sheet.getRange(headerRow + 1, 1, numRows, colCount).getValues();
  var nonEmptyItems = [];
  for (var i = 0; i < data.length; i++) {
    var rowArr = data[i];
    var hasAny = false;
    for (var j = 0; j < rowArr.length; j++) {
      if (rowArr[j] !== "" && rowArr[j] !== null && rowArr[j] !== undefined) {
        hasAny = true;
        break;
      }
    }
    if (!hasAny) continue;
    nonEmptyItems.push({
      row: rowArr,
      ts: safeTimestampMs_(rowArr[dateColIdx]),
      origIdx: i
    });
  }

  nonEmptyItems.sort(function (a, b) {
    var tsA = (typeof a.ts === "number" && Number.isFinite(a.ts)) ? a.ts : 0;
    var tsB = (typeof b.ts === "number" && Number.isFinite(b.ts)) ? b.ts : 0;
    if (tsB !== tsA) return tsB - tsA;
    return a.origIdx - b.origIdx;
  });

  var outGrid = [];
  for (var k = 0; k < nonEmptyItems.length; k++) {
    outGrid.push(nonEmptyItems[k].row);
  }
  while (outGrid.length < numRows) {
    var blank = [];
    for (var bc = 0; bc < colCount; bc++) blank.push("");
    outGrid.push(blank);
  }

  sheet.getRange(headerRow + 1, 1, outGrid.length, colCount).setValues(outGrid);

  return {
    ok: true,
    sheetName: name,
    headerRow: headerRow,
    dateHeader: dateHeaderName,
    sortedRows: nonEmptyItems.length
  };
}

function sortAllOperationalSheetsByLatestDate(ssOpt) {
  var ss = ssOpt || getControlSpreadsheet_();
  if (!ss) {
    return { ok: false, error: "연결된 스프레드시트를 찾을 수 없습니다.", sortedSheets: [], skippedSheets: [], totalSortedSheets: 0 };
  }

  var sheets = [];
  if (typeof ss.getSheets === "function") {
    sheets = ss.getSheets() || [];
  } else {
    var knownNames = [SHEET_NAME_CONTROL, SHEET_NAME_CONTROL_ALT, SHEET_NAME_HISTORY, SHEET_NAME_BILLING, SHEET_NAME_REPORTS];
    for (var i = 0; i < knownNames.length; i++) {
      var found = ss.getSheetByName(knownNames[i]);
      if (found) sheets.push(found);
    }
  }

  var sortedSheets = [];
  var skippedSheets = [];
  for (var sIdx = 0; sIdx < sheets.length; sIdx++) {
    var sh = sheets[sIdx];
    if (!sh) continue;
    var res = sortSheetByLatestDateDesc_(sh);
    if (res && res.ok && !res.skipped) {
      sortedSheets.push({
        sheetName: res.sheetName || sh.getName(),
        sortedRows: res.sortedRows || 0
      });
    } else {
      skippedSheets.push({
        sheetName: (res && res.sheetName) || sh.getName(),
        reason: (res && res.reason) || "SKIPPED"
      });
    }
  }

  return {
    ok: true,
    sortedSheets: sortedSheets,
    skippedSheets: skippedSheets,
    totalSortedSheets: sortedSheets.length
  };
}

/* =========================================================================
 * 0-E. 기존 관제탑 시트 무손실 V5.5 심플 컬럼 마이그레이션 (2중 안전장치: 자동 백업 + 행 수 검증)
 * ========================================================================= */
function createMigrationBackupTab_(ss, sheet, prefixOpt) {
  var prefix = prefixOpt || "백업_V23_";
  var backupName = prefix + formatDateKst_(new Date(), "yyyyMMdd_HHmm");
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

function buildFixedV5Schema_(headerRowOpt, isHistoryOpt) {
  var hRow = headerRowOpt || (isHistoryOpt ? 1 : 4);
  var isHist = !!isHistoryOpt;
  return {
    headerRow: hRow,
    dataStartRow: hRow + 1,
    headers: isHist ? HISTORY_HEADERS_V5.slice() : CONTROL_HEADERS_V5.slice(),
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
      complete: isHist ? -1 : 10,
      moveToControl: isHist ? 10 : -1,
      note: 11,
      sysMeta: 12,
      kakaoId: -1,
      industry: -1,
      round: -1,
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
    isV55: true,
    isHistorySchema: isHist,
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
  var backupSheetName = createMigrationBackupTab_(ss, sheet, "백업_V23_");

  var oldSchema = getControlSchema_(sheet);
  var oldHeaderRow = oldSchema.headerRow;
  var oldLastRow = sheet.getLastRow();
  var beforeCount = 0;
  var oldRecords = [];
  var currentMonth = getCurrentYearMonth_();

  if (oldLastRow > oldHeaderRow) {
    var oldData = sheet.getRange(oldHeaderRow + 1, 1, oldLastRow - oldHeaderRow, oldSchema.colCount).getValues();
    for (var i = 0; i < oldData.length; i++) {
      var rawRow = oldData[i];
      if (!isValidRawControlRow_(rawRow, oldSchema)) continue;
      beforeCount++;

      var rec = parseControlRow_(rawRow, oldSchema, oldHeaderRow + 1 + i);
      rec.isEmpty = false;
      rec._sourceSheet = "CONTROL";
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

      // V2.3 / V5.4 -> V5.5 이관 시 당월·누적 레거시 사용량 보정치 보존 (중복 카운트 방지)
      if (!oldSchema.isV55 && !rec.v55RowMode) {
        var effOldMon = getEffectiveRecordMonthly_(rec, currentMonth);
        var effOldTot = Math.max(0, parseInt(rec.personalTotalUsed, 10) || 0);
        if (!rec.fileId) {
          rec.v55RowMode = (effOldMon > 0 || effOldTot > 0) ? "LEGACY" : "LOGIN";
          rec.legacyMonthlyBonus = effOldMon;
          rec.legacyBonusMonth = effOldMon > 0 ? currentMonth : "";
          rec.legacyTotalBonus = effOldTot;
        } else if (effOldMon > 1 || effOldTot > 1) {
          rec.v55RowMode = "LEGACY";
          rec.legacyMonthlyBonus = Math.max(0, effOldMon - 1);
          rec.legacyBonusMonth = (effOldMon > 1) ? currentMonth : "";
          rec.legacyTotalBonus = Math.max(0, effOldTot - 1);
        } else {
          rec.v55RowMode = "CAMPAIGN";
          rec.legacyMonthlyBonus = 0;
          rec.legacyBonusMonth = "";
          rec.legacyTotalBonus = 0;
        }
      }

      var normCk = normalizeChannelKey_(rec.channelName, rec.channelId);
      rec.channelKey = isUnassignedChannelKey_(normCk) ? "" : normCk;
      oldRecords.push(rec);
    }
  }

  // 기존 구형 [캠페인접수이력] 탭이 존재하면 함께 백업 후 V5.5 12열(+_SYS_META) 구조로 무손실 변환
  var historyMigration = null;
  var existingHistSheet = ss ? ss.getSheetByName(SHEET_NAME_HISTORY) : null;
  if (existingHistSheet) {
    var existingHistSchema = getControlSchema_(existingHistSheet);
    if (!existingHistSchema.isV55 || existingHistSchema.map.moveToControl === -1) {
      historyMigration = migrateCampaignHistoryToSimpleV5_(ss, existingHistSheet);
    }
  }

  // 고정 13열 V5.5 스키마로 변환 행렬을 원본 수정 전에 메모리에서 먼저 완조립
  var fixedV5Schema = buildFixedV5Schema_(4, false);
  var totalCols = CONTROL_HEADERS_V5.length; // 13
  var migratedMatrix = [];
  if (oldRecords.length > 0) {
    var hLoadedForMig = readAllHistoryRecords_(ss);
    var usageState = computeCombinedUserAndChannelUsage_(oldRecords.concat(hLoadedForMig.records || []), currentMonth);
    var chMap = usageState.byChannel;
    for (var r = 0; r < oldRecords.length; r++) {
      var recItem = oldRecords[r];
      var uKey = usageState.recToUserKey[r];
      var uBucket = uKey ? usageState.byUserKey[uKey] : null;
      var effMon = uBucket ? uBucket.monthlyUsed : getEffectiveRecordMonthly_(recItem, currentMonth);
      var effTot = uBucket ? uBucket.totalUsed : recItem.personalTotalUsed;
      var effFree = uBucket ? (uBucket.personalFreeActions || 0) : (recItem.personalFreeActions || 0);
      recItem.personalTotalUsed = effTot;
      recItem.personalFreeActions = effFree;
      if (recItem.activeMonth === currentMonth || effMon > 0) {
        recItem.personalMonthlyUsed = effMon;
      }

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
        effTot,
        effMon,
        recItem.channelMonthlyUsed,
        recItem.channelMemberCount,
        effFree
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

  // 기존 14열 이후 불필요 구 컬럼(최근사용월/연동플랫폼/외부매핑상태/구 S열 등) 정리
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
    // 병합 셀 등으로 deleteColumns 실패 시에도 구 14열 이후 헤더/내용을 확실히 비워 스키마 충돌 차단
    if (!deletedExtraCols) {
      try {
        var clearRows = Math.max(oldLastRow, 10);
        sheet.getRange(1, totalCols + 1, clearRows, currentMaxColsNow - totalCols).clearContent();
      } catch (clrExtraErr) {
        Logger.log("[migrateControlTowerToSimpleV5 clearExtraCols Warning] " + clrExtraErr);
      }
    }
  }

  // 1~3행 모바일 리모컨 + 4행 V5.5 심플 12열(+숨김 _SYS_META) 헤더 재구성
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

  // 기존 데이터 행 영역 초기화 후 V5.5 스키마로 무손실 이관 기록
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
  // 채널별 마스터->관리자 최신순 자동 정렬 + 36px 행 높이 + 상세보기/완료 체크박스 일괄 적용
  var sortInfo = sortAndGroupControlTowerRows(sheet);

  if (ss && ss.getSheetByName(SHEET_NAME_HISTORY)) {
    sortCampaignHistorySheet_(ss.getSheetByName(SHEET_NAME_HISTORY));
  }

  Logger.log(
    "[migrateControlTowerToSimpleV5] V5.5 무손실 이관 완료: " + beforeCount + "행 -> " + migratedMatrix.length +
    "행 (백업탭: " + (backupSheetName || "미생성") + ") / 틀고정 " +
    freezeInfo.frozenRows + "행 " + freezeInfo.frozenColumns + "열 / 그룹 " + (sortInfo.groupCount || 0) + "개"
  );
  return {
    ok: true,
    sheetName: sheet.getName(),
    backupSheetName: backupSheetName,
    historyMigration: historyMigration,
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
      ensureCheckboxColumnRange_(sheet, schema.headerRow + 1, normalizedRows, schema.map.detail + 1);
      if (typeof sheet.setColumnWidth === "function") {
        sheet.setColumnWidth(schema.map.detail + 1, CONTROL_MAGNIFIER_COL_WIDTH);
      }
    }
    if (schema.map.complete !== -1) {
      ensureCheckboxColumnRange_(sheet, schema.headerRow + 1, normalizedRows, schema.map.complete + 1);
    }

    if (schema.map.sysMeta !== -1 && typeof sheet.hideColumns === "function") {
      try { sheet.hideColumns(schema.map.sysMeta + 1); } catch (hErr) {}
    }
  }
  syncControlTowerHeaderV71_(sheet);
  ensurePlanValidationV71_(sheet);
  applyPlanConditionalFormattingV71_(sheet, schema.headerRow + 1);

  // 보조 탭 [캠페인접수이력]도 동일하게 36px · CLIP · 체크박스 · 5열 틀고정 통일
  var historyNormalized = 0;
  try {
    var ss = getControlSpreadsheet_();
    var hSheet = ss ? ss.getSheetByName(SHEET_NAME_HISTORY) : null;
    if (hSheet) {
      var hSchema = getControlSchema_(hSheet);
      if (hSheet.getLastRow() > hSchema.headerRow) {
        historyNormalized = hSheet.getLastRow() - hSchema.headerRow;
        var hRange = hSheet.getRange(hSchema.headerRow + 1, 1, historyNormalized, hSchema.colCount);
        if (SpreadsheetApp.WrapStrategy && typeof hRange.setWrapStrategy === "function") {
          hRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
        } else if (typeof hRange.setWrap === "function") {
          hRange.setWrap(false);
        }
        hRange.setVerticalAlignment("middle");
        if (typeof hSheet.setRowHeights === "function") {
          hSheet.setRowHeights(hSchema.headerRow + 1, historyNormalized, CONTROL_ROW_HEIGHT_PX);
        } else {
          for (var hr = hSchema.headerRow + 1; hr <= hSheet.getLastRow(); hr++) {
            hSheet.setRowHeight(hr, CONTROL_ROW_HEIGHT_PX);
          }
        }
        if (hSchema.map.detail !== -1) {
          ensureCheckboxColumnRange_(hSheet, hSchema.headerRow + 1, historyNormalized, hSchema.map.detail + 1);
        }
        if (hSchema.map.moveToControl !== -1) {
          ensureCheckboxColumnRange_(hSheet, hSchema.headerRow + 1, historyNormalized, hSchema.map.moveToControl + 1);
        }
        if (hSchema.map.sysMeta !== -1 && typeof hSheet.hideColumns === "function") {
          try { hSheet.hideColumns(hSchema.map.sysMeta + 1); } catch (hHideErr) {}
        }
        ensurePlanValidationV71_(hSheet);
        applyPlanConditionalFormattingV71_(hSheet, hSchema.headerRow + 1);
        applyControlTowerFreeze_(hSheet);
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
        version: "V8.3-0",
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

    if (action === "list_partner_campaigns" || action === "get_partner_campaigns") {
      return jsonResponse_(handleListPartnerCampaigns_(params));
    }

    if (action === "get_partner_campaign") {
      return jsonResponse_(handleGetPartnerCampaign_(params));
    }

    if (action === "scanReferenceUrl" || action === "scan_reference_url") {
      return jsonResponse_(handleScanReferenceUrl_(params));
    }

    if (action === "get_daily_slot_status" || action === "getDailySlotStatus") {
      return jsonResponse_(getDailyFreeConciergeSlotStatus_(params.dateKst || ""));
    }

    if (action === "get_home_landing_config" || action === "getHomeLandingConfig") {
      return jsonResponse_(handleGetHomeLandingConfig_());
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

    if (action === "save_cockpit_final") {
      return jsonResponse_(handleSaveCockpitFinal_(body));
    }

    if (action === "list_partner_campaigns" || action === "get_partner_campaigns") {
      return jsonResponse_(handleListPartnerCampaigns_(body));
    }

    if (action === "sync_blueprint_lead" || action === "syncBlueprintLead") {
      return jsonResponse_(handleSyncBlueprintLead_(body));
    }

    if (action === "update_campaign_status" || action === "set_campaign_status" || action === "mark_campaign_complete") {
      var nextSt = (action === "mark_campaign_complete") ? CONFIRM_DONE : (body.settingStatus || body.status || "");
      return jsonResponse_(updateControlTowerCampaignStatus_(body.fileId, nextSt, body));
    }

    if (action === "get_partner_campaign") {
      return jsonResponse_(handleGetPartnerCampaign_(body));
    }

    if (action === "submit_partner_revision") {
      return jsonResponse_(handleSubmitPartnerRevision_(body));
    }

    if (action === "request_admin_setting") {
      return jsonResponse_(handleRequestAdminSetting_(body));
    }

    if (action === "clone_partner_campaign") {
      return jsonResponse_(handleClonePartnerCampaign_(body));
    }

    if (action === "scanReferenceUrl" || action === "scan_reference_url") {
      return jsonResponse_(handleScanReferenceUrl_(body));
    }

    if (action === "analyze_youtube_deep" || action === "analyzeYoutubeDeep") {
      return jsonResponse_(handleAnalyzeYoutubeDeep_(body));
    }

    if (action === "get_daily_slot_status" || action === "getDailySlotStatus") {
      return jsonResponse_(getDailyFreeConciergeSlotStatus_(body.dateKst || ""));
    }

    if (action === "prepare_payment_order" || action === "preparePaymentOrder") {
      return jsonResponse_(handlePreparePaymentOrder_(body));
    }

    if (action === "get_home_landing_config" || action === "getHomeLandingConfig") {
      return jsonResponse_(handleGetHomeLandingConfig_());
    }

    if (action === "save_home_landing_config" || action === "saveHomeLandingConfig") {
      return jsonResponse_(handleSaveHomeLandingConfig_(body));
    }

    if (action === "upload_home_landing_media" || action === "uploadHomeLandingMedia") {
      return jsonResponse_(handleUploadHomeLandingMedia_(body));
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
  var text = res.getContentText("UTF-8");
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
  var text = res.getContentText("UTF-8");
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

  var kakaoNickname = sanitizeCorruptedText_(profile.nickname || props.nickname || "");
  var realName = sanitizeCorruptedText_(account.name || "") || kakaoNickname || "고객님";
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

  if (normTier === TIER_OPERATOR) {
    var opLimit = QUOTA_LIMIT_OPERATOR_UNLIMITED;
    return {
      tier: TIER_OPERATOR,
      planLabel: PLAN_DISPLAY_ADMIN,
      isOperator: true,
      isAdmin: true,
      isUnlimited: true,
      displayLabel: "무제한",
      role: role,
      channelName: (chInfo && chInfo.channelName) || "",
      channelKey: (chInfo && chInfo.channelKey) || "",
      isChannelShared: false,
      quotaType: "UNLIMITED",
      limit: opLimit,
      used: effectiveMonthly,
      remaining: opLimit,
      allowed: true,
      totalUsed: normTotal,
      monthlyUsed: effectiveMonthly,
      personalUsed: effectiveMonthly,
      channelUsed: effectiveMonthly,
      masterUsed: effectiveMonthly,
      adminUsed: 0,
      channelMemberCount: 1,
      lastUsedMonth: normLastMonth || currentMonth,
      currentMonth: currentMonth,
      monthResetApplied: monthResetApplied,
      message: "운영자 무제한 계정입니다.",
      ctaType: ""
    };
  }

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
      planLabel: PLAN_DISPLAY_PRO,
      isOperator: false,
      isAdmin: false,
      isUnlimited: false,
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
    planLabel: formatPlanDisplay_(normTier),
    isOperator: false,
    isAdmin: false,
    isUnlimited: false,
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

/* =========================================================================
 * [V5.5] 중복 행 안전 정리 (다중 캠페인 개별 보존: 서로 다른 fileId 행은 절대 병합하지 않음!)
 *  - 동일 fileId 완전 중복 행 또는 동일인의 빈(fileId 공백) 유령 로그인 중복 행만 정리
 * ========================================================================= */
function deduplicateControlTowerRows_(sheet, headerRow) {
  var result = { mergedGroups: 0, deletedRows: 0 };
  if (!sheet) return result;
  try {
    var schema = getControlSchema_(sheet, headerRow);
    var loaded = readAllControlRecords_(sheet, schema, "CONTROL");
    var records = loaded.records;
    if (records.length <= 1) return result;

    var dupGroupsMap = {};
    var dupGroupsList = [];

    function pushDupGroup_(key, rec) {
      if (!dupGroupsMap[key]) {
        dupGroupsMap[key] = { key: key, items: [] };
        dupGroupsList.push(dupGroupsMap[key]);
      }
      dupGroupsMap[key].items.push(rec);
    }

    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      var fid = cellToCleanString_(rec.fileId);
      if (fid) {
        // 동일 fileId가 2행 이상 중복 기록된 경우만 병합 (서로 다른 fileId 캠페인은 개별 보존!)
        pushDupGroup_("FILE::" + fid, rec);
      } else {
        var rUid = cellToCleanString_(rec.kakaoId);
        var rPhone = normalizePhone_(rec.phone || "");
        var hasValidPhone = isValidPhoneForMatch_(rPhone);
        if (rUid) {
          pushDupGroup_("EMPTY_UID::" + rUid, rec);
        } else if (hasValidPhone) {
          pushDupGroup_("EMPTY_PH::" + rPhone, rec);
        }
      }
    }

    var rowsToDelete = [];
    for (var g = 0; g < dupGroupsList.length; g++) {
      var items = dupGroupsList[g].items;
      if (items.length <= 1) continue;

      result.mergedGroups++;
      var keepRec = items[0];
      var merged = JSON.parse(JSON.stringify(items[items.length - 1]));
      var bestTier = TIER_LEAD;
      var hasAdminOp = false;
      for (var k = 0; k < items.length; k++) {
        var r = items[k];
        if (tierRank_(r.plan) > tierRank_(bestTier)) bestTier = r.plan;
        if (r.isAdminOperator || isOperatorTier_(r.plan) || isAdminPlanLabel_(r.rawPlan)) {
          hasAdminOp = true;
        }
        if (r.kakaoId && !merged.kakaoId) merged.kakaoId = r.kakaoId;
        if (r.realName && (!merged.realName || merged.realName === "고객님")) merged.realName = r.realName;
        if (r.kakaoNickname && !merged.kakaoNickname) merged.kakaoNickname = r.kakaoNickname;
        if (isValidPhoneForMatch_(r.phone) && !isValidPhoneForMatch_(merged.phone)) merged.phone = r.phone;
        if (r.channelName && !merged.channelName) merged.channelName = r.channelName;
        if (r.note && !merged.note) merged.note = r.note;
        if (r.personalTotalUsed > merged.personalTotalUsed) merged.personalTotalUsed = r.personalTotalUsed;
        if (r.personalMonthlyUsed > merged.personalMonthlyUsed) merged.personalMonthlyUsed = r.personalMonthlyUsed;
      }
      merged.plan = hasAdminOp ? TIER_OPERATOR : bestTier;
      merged.rawPlan = hasAdminOp ? PLAN_DISPLAY_ADMIN : "";
      merged.isAdminOperator = hasAdminOp;
      merged.role = normalizeRole_(merged.role, merged.plan);
      merged.channelKey = normalizeChannelKey_(merged.channelName, merged.channelId);

      var serialized = serializeControlRow_(merged, schema);
      sheet.getRange(keepRec.rowNum, 1, 1, schema.colCount).setValues([serialized]);
      ensureRowDropdowns_(sheet, keepRec.rowNum, schema);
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
    openEmptyFileRecord: null,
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
  var loaded = readAllControlRecords_(sheet, schema, "CONTROL");
  result.schema = schema;
  result.allRecords = loaded.records;

  var targetUid = String(kakaoUserId || "").trim();
  var targetPhone = normalizePhone_(normPhone || "");
  var targetPhoneValid = isValidPhoneForMatch_(targetPhone);
  var bestTs = -1;

  for (var i = 0; i < loaded.records.length; i++) {
    var rec = loaded.records[i];
    var uidMatch = (targetUid !== "" && rec.kakaoId !== "" && rec.kakaoId === targetUid);
    var phoneMatch = (targetPhoneValid && isValidPhoneForMatch_(rec.phone) && rec.phone === targetPhone);
    if (!uidMatch && !phoneMatch) continue;

    result.matchedIndices.push(rec.rowNum);
    var rTs = getEffectiveSortTimestampMs_(rec);
    if (result.latestRecord === null || rTs >= bestTs) {
      bestTs = rTs;
      result.latestRowNumber = rec.rowNum;
      result.latestRecord = rec;
    }

    if (!rec.fileId && result.openEmptyFileRowNumber === -1) {
      result.openEmptyFileRowNumber = rec.rowNum;
      result.openEmptyFileRecord = rec;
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

/**
 * [V5.5] 관제탑 + 캠페인접수이력 양 시트 통합 사용자 조회
 *  - 관제탑 행을 모두 완료로 이관해 0건이더라도 캠페인접수이력에서 플랜/역할/채널명 승계
 *  - 양 시트 고유 fileId + 레거시 보정 합산 사용량 산출
 */
function hasDuplicateControlRecords_(records) {
  if (!records || records.length <= 1) return false;
  var seen = {};
  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    var fid = cellToCleanString_(rec.fileId);
    var key = "";
    if (fid) {
      key = "FILE::" + fid;
    } else {
      var rUid = cellToCleanString_(rec.kakaoId);
      var rPhone = normalizePhone_(rec.phone || "");
      if (rUid) {
        key = "EMPTY_UID::" + rUid;
      } else if (isValidPhoneForMatch_(rPhone)) {
        key = "EMPTY_PH::" + rPhone;
      }
    }
    if (key) {
      if (seen[key]) return true;
      seen[key] = true;
    }
  }
  return false;
}

function findUserRowsAcrossSheets_(ss, controlSheet, headerRow, kakaoUserId, normPhone, currentMonthOpt, preloadedOpt) {
  var currentMonth = currentMonthOpt || getCurrentYearMonth_();
  var pre = preloadedOpt || {};
  var cLoaded = pre.cLoaded || null;
  if (!cLoaded) {
    var cSchema = controlSheet ? getControlSchema_(controlSheet, headerRow) : null;
    cLoaded = controlSheet ? readAllControlRecords_(controlSheet, cSchema, "CONTROL") : { schema: null, records: [], rawValues: [] };
  }
  var hLoaded = pre.hLoaded || readAllHistoryRecords_(ss);
  var combinedRecords = cLoaded.records.concat(hLoaded.records || []);

  var targetUid = String(kakaoUserId || "").trim();
  var targetPhone = normalizePhone_(normPhone || "");
  var targetPhoneValid = isValidPhoneForMatch_(targetPhone);

  var controlMatched = [];
  var historyMatched = [];
  var openEmptyFileRowNumber = -1;
  var openEmptyFileRecord = null;
  var latestControlRecord = null;
  var latestControlTs = -1;
  var latestHistoryRecord = null;
  var latestHistoryTs = -1;
  var bestTier = TIER_LEAD;
  var latestLastMonth = "";
  var hasAdminOperatorRow = isAdminKakaoId_(targetUid);

  for (var i = 0; i < combinedRecords.length; i++) {
    var rec = combinedRecords[i];
    var uidMatch = (targetUid !== "" && rec.kakaoId !== "" && rec.kakaoId === targetUid);
    var phoneMatch = (targetPhoneValid && isValidPhoneForMatch_(rec.phone) && rec.phone === targetPhone);
    if (!uidMatch && !phoneMatch) continue;

    if (rec.isAdminOperator === true || isAdminPlanLabel_(rec.rawPlan)) {
      hasAdminOperatorRow = true;
    }
    if (tierRank_(rec.plan) > tierRank_(bestTier)) {
      bestTier = rec.plan;
    }
    var rMonth = normalizeYearMonth_(rec.createdAt) || normalizeYearMonth_(rec.activeMonth);
    if (rMonth && (!latestLastMonth || rMonth > latestLastMonth)) {
      latestLastMonth = rMonth;
    }

    var rTs = getEffectiveSortTimestampMs_(rec);
    if (rec._sourceSheet === "HISTORY") {
      historyMatched.push(rec);
      if (latestHistoryRecord === null || rTs >= latestHistoryTs) {
        latestHistoryTs = rTs;
        latestHistoryRecord = rec;
      }
    } else {
      controlMatched.push(rec);
      if (!rec.fileId && openEmptyFileRowNumber === -1) {
        openEmptyFileRowNumber = rec.rowNum;
        openEmptyFileRecord = rec;
      }
      if (latestControlRecord === null || rTs >= latestControlTs) {
        latestControlTs = rTs;
        latestControlRecord = rec;
      }
    }
  }

  var latestProfileRecord = null;
  if (latestControlRecord && latestHistoryRecord) {
    // 관제탑 활성 행과 이력 행이 모두 있을 때: 최신 시각 우선 (단, 채널/역할 보강을 위해 두 기록 참조)
    latestProfileRecord = (latestControlTs >= latestHistoryTs) ? latestControlRecord : latestHistoryRecord;
  } else {
    latestProfileRecord = latestControlRecord || latestHistoryRecord || null;
  }

  // 양 시트 통합 사용량 산출 (고유 fileId 중복 제거 + 레거시 보정)
  var usageState = computeCombinedUserAndChannelUsage_(combinedRecords, currentMonth);
  var matchedUserBucket = null;
  var allUserKeys = Object.keys(usageState.byUserKey);
  for (var uk = 0; uk < allUserKeys.length; uk++) {
    var ub = usageState.byUserKey[allUserKeys[uk]];
    var uMatch = (targetUid !== "" && ub.kakaoId === targetUid) ||
      (targetPhoneValid && ub.phone && ub.phone === targetPhone);
    if (uMatch) {
      matchedUserBucket = ub;
      break;
    }
  }

  var combinedTotalUsed = matchedUserBucket ? matchedUserBucket.totalUsed : 0;
  var combinedMonthlyUsed = matchedUserBucket ? matchedUserBucket.monthlyUsed : 0;
  var matchedIndices = [];
  for (var ci = 0; ci < controlMatched.length; ci++) {
    matchedIndices.push(controlMatched[ci].rowNum);
  }

  return {
    schema: cLoaded.schema,
    historySheet: hLoaded.sheet,
    controlRecords: cLoaded.records,
    historyRecords: hLoaded.records,
    combinedRecords: combinedRecords,
    allRecords: combinedRecords,
    matchedIndices: matchedIndices,
    controlMatchedRecords: controlMatched,
    historyMatchedRecords: historyMatched,
    hasAnyHistoryOrControl: (controlMatched.length > 0 || historyMatched.length > 0),
    latestRowNumber: latestControlRecord ? latestControlRecord.rowNum : -1,
    latestRecord: latestControlRecord,
    latestHistoryRecord: latestHistoryRecord,
    latestProfileRecord: latestProfileRecord,
    openEmptyFileRowNumber: openEmptyFileRowNumber,
    openEmptyFileRecord: openEmptyFileRecord,
    isAdminOperator: hasAdminOperatorRow,
    bestTier: hasAdminOperatorRow ? TIER_PRO : bestTier,
    bestRole: latestProfileRecord ? normalizeRole_(latestProfileRecord.role, hasAdminOperatorRow ? TIER_PRO : bestTier) : ROLE_MASTER,
    maxTotalUsed: combinedTotalUsed,
    latestMonthlyUsed: combinedMonthlyUsed,
    latestLastMonth: combinedMonthlyUsed > 0 ? currentMonth : (latestLastMonth || currentMonth),
    usageState: usageState,
    userBucket: matchedUserBucket
  };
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

    var scanPool = Array.isArray(allRecords) ? allRecords.slice() : [];
    try {
      var ledgerScan = readAllMemberLedgerRows_(getControlSpreadsheet_());
      if (ledgerScan && Array.isArray(ledgerScan.rows) && ledgerScan.rows.length > 0) {
        var firstMasterByChannel = {};
        for (var li = 0; li < ledgerScan.rows.length; li++) {
          var lr = ledgerScan.rows[li];
          if (!lr || !lr.channelName) continue;
          var lrCk = normalizeChannelKey_(lr.channelName, "");
          if (isUnassignedChannelKey_(lrCk)) continue;
          var lrRole = ROLE_MASTER;
          if (normalizeTier_(lr.plan) === TIER_PRO) {
            if (!firstMasterByChannel[lrCk]) {
              firstMasterByChannel[lrCk] = true;
              lrRole = ROLE_MASTER;
            } else {
              lrRole = ROLE_ADMIN;
            }
          }
          scanPool.push({
            channelName: lr.channelName,
            channelId: "",
            plan: lr.plan,
            role: lrRole,
            kakaoId: lr.kakaoId,
            phone: lr.phone
          });
        }
      }
    } catch (eLedScan) {}

    for (var i = 0; i < scanPool.length; i++) {
      var r = scanPool[i];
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

    if (tier === TIER_OPERATOR) {
      if (reqRole) {
        role = normalizeRole_(reqRole, tier);
      } else if (currentRec) {
        role = normalizeRole_(currentRec.role, tier);
      } else {
        role = ROLE_MASTER;
      }
      channelName = existingChannelName || channelName;
    } else if (hasProInChannel) {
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
 * 카카오싱크 인증 & PRO 채널 합산 쿼터 서버단 강제 검증 엔트리포인트 (V5.5 양 시트 통합 조회)
 */
function verifyUserAndQuota(body) {
  var req = body || {};
  var currentMonth = getCurrentYearMonth_();

  // 1) 기존 로컬 테스트용 localhost / file:// / ?admin=1 프리패스 우회 유지
  if (isLocalOrAdminBypass_(req)) {
    var adminName = sanitizeCorruptedText_(req.name || req.owner_name || "") || "관리자(로컬테스트)";
    var adminNick = sanitizeCorruptedText_(req.kakaoNickname || req.kakao_nickname || req.nickname || adminName);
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
    var tokenNick = sanitizeCorruptedText_(decoded.nick || "") || sanitizeCorruptedText_(req.kakaoNickname || req.kakao_nickname || req.nickname || "");
    profile = {
      kakao_user_id: String(decoded.uid),
      name: sanitizeCorruptedText_(decoded.name || "") || "고객님",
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

  profile.kakaoNickname = sanitizeCorruptedText_(profile.kakaoNickname || profile.kakao_nickname || "");
  profile.kakao_nickname = profile.kakaoNickname;
  var reqNick = sanitizeCorruptedText_(req.kakaoNickname || req.kakao_nickname || req.nickname || "");
  if (!profile.kakaoNickname && reqNick) {
    profile.kakaoNickname = reqNick;
    profile.kakao_nickname = reqNick;
  }

  // [V6.0.1] 전화번호 미등록(실명 미인증) 카카오 계정 로그인 즉시 선차단 (유령 행 0건 · 세션 토큰 미발급)
  var verifiedNormPhone = normalizePhone_(profile && profile.phone ? profile.phone : "");
  if (!isValidPhoneForMatch_(verifiedNormPhone)) {
    return buildPhoneRequiredBlockedResponse_();
  }
  profile.phone = verifiedNormPhone;

  // 3) [V6.1.1 Fast-Path] 관제탑 + 캠페인접수이력 1회 읽기, 변경 없음 시 시트 쓰기/서식/정렬 완전 생략
  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(10000);
  if (locked === false) {
    return buildServerBusyResponse_();
  }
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

    var ss = (typeof sheet.getParent === "function") ? (sheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
    var isV5HeaderReady = isV5SheetHeaderReady_(sheet, CONTROL_HEADERS_V5, 4);
    var headerRow = isV5HeaderReady ? 4 : detectControlHeaderRow_(sheet);
    var schema = isV5HeaderReady ? buildFixedV5Schema_(4, false) : getControlSchema_(sheet, headerRow);

    var cLoaded = readAllControlRecords_(sheet, schema, "CONTROL");
    if (hasDuplicateControlRecords_(cLoaded.records)) {
      deduplicateControlTowerRows_(sheet, headerRow);
      cLoaded = readAllControlRecords_(sheet, schema, "CONTROL");
    }
    var hLoaded = readAllHistoryRecords_(ss);
    var lookup = findUserRowsAcrossSheets_(ss, sheet, headerRow, profile.kakao_user_id, profile.phone, currentMonth, {
      cLoaded: cLoaded,
      hLoaded: hLoaded
    });
    schema = lookup.schema || schema;
    var nowMs = new Date().getTime();
    var nowShort = getShortNowDisplay_();
    var reqChannelName = String(req.channelName || req.channel_name || req.businessName || "").trim();
    var reqChannelId = String(req.channelId || req.channel_id || "").trim();
    var reqRole = String(req.role || "").trim();

    var tier = TIER_LEAD;
    var role = ROLE_MASTER;
    var channelName = reqChannelName;
    var channelId = reqChannelId;
    var channelKey = normalizeChannelKey_(channelName, channelId);
    var totalUsed = lookup.maxTotalUsed || 0;
    var monthlyUsed = lookup.latestMonthlyUsed || 0;
    var lastMonth = lookup.latestLastMonth || currentMonth;

    var rowInserted = false;
    var rowValueChanged = false;
    var createdAtChanged = false;
    var channelOrRoleChanged = false;
    var updatedControlRowNum = -1;
    var isFirstVisitForAlert = false;
    var firstVisitAlertName = profile.name;
    var firstVisitAlertPhone = profile.phone;
    var firstVisitAlertChannel = "";
    var firstVisitAlertPlanLabel = TIER_LEAD;

    var ledgerFound = findMemberLedgerRow_(ss, profile.kakao_user_id, profile.phone);
    var ledgerRec = ledgerFound ? ledgerFound.record : null;
    var isAdminAccount = isAdminOperator_({ kakaoId: profile.kakao_user_id }, lookup) ||
      !!(ledgerRec && (ledgerRec.isAdminOperator || ledgerRec.plan === TIER_OPERATOR));

    // [V10.5.2] 플랜 양방향 호환: 회원·리드원장 플랜 우선 참조 (원장 미존재 시 관제탑/이력 승계)
    var resolvedSheetOrLedgerTier = TIER_LEAD;
    if (isAdminAccount) {
      resolvedSheetOrLedgerTier = TIER_OPERATOR;
    } else if (ledgerRec && ledgerRec.rawPlan) {
      resolvedSheetOrLedgerTier = ledgerRec.plan;
    } else if (lookup.hasAnyHistoryOrControl) {
      resolvedSheetOrLedgerTier = lookup.bestTier;
    } else {
      var legacyTier = lookupLegacyApprovedTier_(profile.phone, profile.email);
      resolvedSheetOrLedgerTier = legacyTier || (req.plan || req.tier ? normalizeTier_(req.plan || req.tier) : TIER_LEAD);
    }

    if (!lookup.hasAnyHistoryOrControl) {
      // [V10.5.2] 최초/신규 로그인: 파트너캠페인관제탑 메인 탭에 LOGIN 행을 추가하지 않고 회원·리드원장에만 upsert!
      var resolvedNew = resolveChannelAndRoleForUser_(
        lookup.combinedRecords,
        ledgerRec ? { channelName: ledgerRec.channelName, channelId: "", role: ROLE_MASTER, plan: resolvedSheetOrLedgerTier } : null,
        reqChannelName, reqChannelId, reqRole, resolvedSheetOrLedgerTier, profile.kakao_user_id, profile.phone
      );
      tier = isAdminAccount ? TIER_OPERATOR : resolvedNew.tier;
      role = resolvedNew.role;
      channelName = resolvedNew.channelName || (ledgerRec ? ledgerRec.channelName : "");
      channelId = resolvedNew.channelId;
      channelKey = normalizeChannelKey_(channelName, channelId);

      var ledgerUpsertNew = upsertMemberLedgerRow_(ss, {
        kakaoId: profile.kakao_user_id,
        phone: profile.phone,
        name: profile.name,
        channelName: channelName,
        plan: tier,
        stage: "로그인",
        nowShort: nowShort
      }, { preserveHigherStage: true });
      if (ledgerUpsertNew && ledgerUpsertNew.isNew) {
        isFirstVisitForAlert = true;
        firstVisitAlertName = (ledgerUpsertNew.record && ledgerUpsertNew.record.name) || profile.name;
        firstVisitAlertPhone = profile.phone;
        firstVisitAlertChannel = (ledgerUpsertNew.record && ledgerUpsertNew.record.channelName) || channelName;
        firstVisitAlertPlanLabel = formatPlanDisplay_(tier);
      }
    } else if (lookup.controlMatchedRecords.length === 0) {
      // 모든 이전 캠페인이 [완료] 처리되어 캠페인접수이력에만 존재하는 재방문 파트너 -> 이력·원장에서 플랜/역할/채널명 승계 (메인 탭 LOGIN 행 추가 금지!)
      var histProfile = lookup.latestHistoryRecord || lookup.latestProfileRecord;
      var resolvedReturning = resolveChannelAndRoleForUser_(
        lookup.combinedRecords, histProfile, reqChannelName, reqChannelId, reqRole, resolvedSheetOrLedgerTier, profile.kakao_user_id, profile.phone
      );
      tier = isAdminAccount ? TIER_OPERATOR : resolvedReturning.tier;
      role = resolvedReturning.role;
      channelName = resolvedReturning.channelName || (ledgerRec ? ledgerRec.channelName : "");
      channelId = resolvedReturning.channelId;
      channelKey = normalizeChannelKey_(channelName, channelId);
      if (!profile.kakaoNickname && histProfile && histProfile.kakaoNickname) {
        profile.kakaoNickname = sanitizeCorruptedText_(histProfile.kakaoNickname);
        profile.kakao_nickname = profile.kakaoNickname;
      }

      upsertMemberLedgerRow_(ss, {
        kakaoId: profile.kakao_user_id,
        phone: profile.phone,
        name: profile.name || (histProfile ? histProfile.realName : "파트너님"),
        channelName: channelName,
        plan: tier,
        stage: "로그인",
        nowShort: nowShort
      }, { preserveHigherStage: true });
    } else {
      // [V6.1.1 / V10.5.2 Fast-Path] 관제탑에 기존 행 존재: 실제 변경 값이 있을 때만 최소 갱신 + 원장 동기화
      var targetRec = lookup.openEmptyFileRecord || lookup.latestRecord;
      var targetRowNum = targetRec.rowNum;
      var resolvedExist = resolveChannelAndRoleForUser_(
        lookup.combinedRecords, lookup.latestProfileRecord || targetRec, reqChannelName, reqChannelId, reqRole, resolvedSheetOrLedgerTier, profile.kakao_user_id, profile.phone
      );
      tier = isAdminAccount ? TIER_OPERATOR : resolvedExist.tier;
      role = resolvedExist.role;
      channelName = resolvedExist.channelName || (ledgerRec ? ledgerRec.channelName : "");
      channelId = resolvedExist.channelId;
      channelKey = normalizeChannelKey_(channelName, channelId);

      var preMapExist = lookup.usageState ? lookup.usageState.byChannel : computeChannelUsageMap_(lookup.combinedRecords, currentMonth);
      var preBucketExist = (tier === TIER_PRO && channelKey && !isUnassignedChannelKey_(channelKey) && preMapExist[channelKey]) ? preMapExist[channelKey] : null;
      var existChMonthly = preBucketExist ? preBucketExist.totalMonthlyUsed : monthlyUsed;
      var existChMembers = preBucketExist ? preBucketExist.memberCount : 1;
      var expectedUsageText = formatUsageDisplay_(tier, totalUsed, monthlyUsed, existChMonthly, existChMembers);

      var updatedRec = JSON.parse(JSON.stringify(targetRec));
      if (!updatedRec.kakaoId && profile.kakao_user_id) updatedRec.kakaoId = profile.kakao_user_id;
      if (profile.name && (!updatedRec.realName || updatedRec.realName === "고객님" || updatedRec.realName === "대표님")) {
        updatedRec.realName = profile.name;
      }
      if (profile.kakaoNickname) {
        updatedRec.kakaoNickname = profile.kakaoNickname;
      } else if (updatedRec.kakaoNickname) {
        profile.kakaoNickname = sanitizeCorruptedText_(updatedRec.kakaoNickname);
        profile.kakao_nickname = profile.kakaoNickname;
      }
      if (profile.phone && !isValidPhoneForMatch_(updatedRec.phone)) {
        updatedRec.phone = profile.phone;
      }
      if (channelName) updatedRec.channelName = channelName;
      if (channelId) updatedRec.channelId = channelId;
      updatedRec.channelKey = channelKey;
      updatedRec.plan = tier;
      if (tier === TIER_OPERATOR) {
        updatedRec.rawPlan = PLAN_DISPLAY_ADMIN;
        updatedRec.isAdminOperator = true;
      }
      updatedRec.role = role;
      updatedRec.personalTotalUsed = totalUsed;
      updatedRec.personalMonthlyUsed = monthlyUsed;
      updatedRec.channelMonthlyUsed = existChMonthly;
      updatedRec.masterMonthlyUsed = preBucketExist ? preBucketExist.masterMonthlyUsed : (role === ROLE_MASTER ? monthlyUsed : 0);
      updatedRec.adminMonthlyUsed = preBucketExist ? preBucketExist.adminMonthlyUsed : (role === ROLE_ADMIN ? monthlyUsed : 0);
      updatedRec.channelMemberCount = existChMembers;
      if (lastMonth !== currentMonth && isPaidTier_(tier) && monthlyUsed === 0) {
        updatedRec.personalMonthlyUsed = 0;
        updatedRec.activeMonth = currentMonth;
      }

      var updatedRowArr = serializeControlRow_(updatedRec, schema, expectedUsageText);
      var rawRowIdx = targetRowNum - schema.dataStartRow;
      var rawRow = (cLoaded.rawValues && rawRowIdx >= 0 && rawRowIdx < cLoaded.rawValues.length)
        ? cLoaded.rawValues[rawRowIdx]
        : null;
      var mCols = schema.map;

      if (!rawRow) {
        rowValueChanged = true;
      } else if (schema.isSimpleV5) {
        var checkColKeys = ["channelName", "role", "realName", "kakaoNickname", "phone", "plan", "usage", "settingStatus", "createdAt"];
        for (var cki = 0; cki < checkColKeys.length; cki++) {
          var ckName = checkColKeys[cki];
          var cIdx = mCols[ckName];
          if (cIdx === -1) continue;
          var oldCellStr = (ckName === "phone")
            ? normalizePhone_(rawRow[cIdx] || "")
            : cellToCleanString_(rawRow[cIdx]);
          var newCellStr = (ckName === "phone")
            ? normalizePhone_(updatedRowArr[cIdx] || "")
            : cellToCleanString_(updatedRowArr[cIdx]);
          if (oldCellStr !== newCellStr) {
            rowValueChanged = true;
            if (ckName === "createdAt") createdAtChanged = true;
            if (ckName === "channelName" || ckName === "role" || ckName === "plan") channelOrRoleChanged = true;
          }
        }
        var tRawMeta = targetRec.rawMeta || {};
        if (
          cellToCleanString_(tRawMeta.kakaoId) !== cellToCleanString_(updatedRec.kakaoId) ||
          cellToCleanString_(tRawMeta.kakaoNickname) !== cellToCleanString_(updatedRec.kakaoNickname) ||
          cellToCleanString_(tRawMeta.channelName) !== cellToCleanString_(updatedRec.channelName) ||
          cellToCleanString_(tRawMeta.channelKey) !== cellToCleanString_(isUnassignedChannelKey_(updatedRec.channelKey) ? "" : updatedRec.channelKey) ||
          normalizeRole_(tRawMeta.role || ROLE_MASTER, tRawMeta.plan || tier) !== updatedRec.role ||
          normalizeTier_(tRawMeta.plan || tier) !== updatedRec.plan
        ) {
          rowValueChanged = true;
        }
      } else {
        var legacyKeys = ["kakaoId", "realName", "phone", "plan", "totalUsed", "monthlyUsed", "lastMonth"];
        for (var lki = 0; lki < legacyKeys.length; lki++) {
          var lIdx = mCols[legacyKeys[lki]];
          if (lIdx === -1) continue;
          if (cellToCleanString_(rawRow[lIdx]) !== cellToCleanString_(updatedRowArr[lIdx])) {
            rowValueChanged = true;
          }
        }
      }

      if (rowValueChanged) {
        sheet.getRange(targetRowNum, 1, 1, schema.colCount).setValues([updatedRowArr]);
        if (!isV5HeaderReady) {
          ensureRowDropdowns_(sheet, targetRowNum);
          enforceCompactControlTowerRow_(sheet, targetRowNum);
        }
        updatedControlRowNum = targetRowNum;
      }

      // 기존 관제탑 회원도 원장에 미등록된 경우 동기화
      if (!ledgerRec) {
        upsertMemberLedgerRow_(ss, {
          kakaoId: profile.kakao_user_id,
          phone: profile.phone,
          name: updatedRec.realName || profile.name,
          channelName: channelName,
          plan: tier,
          stage: targetRec.settingStatus || "로그인",
          latestCampaignTitle: targetRec.campaignTitle || "",
          latestFileId: targetRec.fileId || "",
          nowShort: nowShort
        }, { preserveHigherStage: true });
      }
    }

    // [V6.0.1 / V6.1.1] 정상 UTF-8 카톡 닉네임 수집 시 빈칸 또는 오염값("???") 행이 존재할 때만 양 시트 최소 비용 복구·채움
    if (profile.kakaoNickname) {
      var cleanNickTarget = sanitizeCorruptedText_(profile.kakaoNickname);
      var needsNicknameBackfill = false;
      if (cleanNickTarget) {
        var allMatchedForNick = lookup.controlMatchedRecords.concat(lookup.historyMatchedRecords);
        for (var ni = 0; ni < allMatchedForNick.length; ni++) {
          var nRec = allMatchedForNick[ni];
          if (nRec._sourceSheet === "CONTROL" && nRec.rowNum === updatedControlRowNum) continue;
          var nRawCell = cellToCleanString_(nRec._rawKakaoNicknameCell);
          var nRawMetaNick = cellToCleanString_(nRec.rawMeta && nRec.rawMeta.kakaoNickname);
          if (nRawCell !== cleanNickTarget || nRawMetaNick !== cleanNickTarget) {
            needsNicknameBackfill = true;
            break;
          }
        }
      }
      if (needsNicknameBackfill) {
        backfillMemberKakaoNicknameAcrossSheets_(ss, sheet, profile.kakao_user_id, profile.phone, cleanNickTarget);
      }
    }

    // [V6.1.1] 행 추가 / 접수일시 변경 / 채널·역할 변경 시에만 경량 정렬 수행 (로그인 경로에서는 느린 행별 setRowHeights 루프 생략)
    var needsSort = schema.isSimpleV5 && (rowInserted || createdAtChanged || channelOrRoleChanged);
    if (needsSort) {
      sortAndGroupControlTowerRows(sheet, { lightweight: true });
    }

    // [V6.1.1] 행 삽입·구조 변경이 없는 Fast-Path는 초기 1회 조회 결과를 재사용하여 시트 재읽기 완전 생략
    var chUsageMap = lookup.usageState ? lookup.usageState.byChannel : computeChannelUsageMap_(lookup.combinedRecords, currentMonth);
    if (rowInserted || needsSort) {
      var postLookupUser = findUserRowsAcrossSheets_(ss, sheet, headerRow, profile.kakao_user_id, profile.phone, currentMonth);
      chUsageMap = postLookupUser.usageState ? postLookupUser.usageState.byChannel : chUsageMap;
      totalUsed = postLookupUser.maxTotalUsed;
      monthlyUsed = postLookupUser.latestMonthlyUsed;
      lastMonth = postLookupUser.latestLastMonth;
    }
    var chBucket = (tier === TIER_PRO && channelKey && !isUnassignedChannelKey_(channelKey) && chUsageMap[channelKey]) ? chUsageMap[channelKey] : null;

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

    var isOperatorUser = (tier === TIER_OPERATOR);

    // [V10.5.2] 최초 로그인 등록 시 계정당 1회 순수 1줄 구글챗 알림 (재로그인/새로고침 중복 차단)
    if (isFirstVisitForAlert && req.skipGoogleChatAlert !== true) {
      try {
        var fvDedupId = profile.kakao_user_id || profile.phone;
        send1LineFirstVisitAlert_(firstVisitAlertName, firstVisitAlertPhone, firstVisitAlertChannel, firstVisitAlertPlanLabel, fvDedupId);
      } catch (eFvAlert) {}
    }

    return {
      ok: true,
      verified: true,
      isAdminBypass: false,
      tier: tier,
      planLabel: formatPlanDisplay_(tier),
      isOperator: isOperatorUser,
      isAdmin: isOperatorUser,
      isUnlimited: isOperatorUser,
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
        tier: tier,
        planLabel: formatPlanDisplay_(tier),
        isOperator: isOperatorUser,
        isAdmin: isOperatorUser,
        isUnlimited: isOperatorUser,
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
      var token = Utilities.base64EncodeWebSafe(tokenRaw, getUtf8Charset_());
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
    if (name === HOME_LANDING_CONFIG_FILENAME) continue;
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

  // [V8.3 Fast-Path] 관제탑 1회 읽기 -> 중복 존재 시에만 정리 후 재읽기 + 캠페인접수이력 1회 결합 (3중 읽기 제거)
  var isV5HeaderReady = isV5SheetHeaderReady_(sheet, CONTROL_HEADERS_V5, 4);
  var headerRow = isV5HeaderReady ? 4 : detectControlHeaderRow_(sheet);
  var schema = isV5HeaderReady ? buildFixedV5Schema_(4, false) : getControlSchema_(sheet, headerRow);
  var cLoaded = readAllControlRecords_(sheet, schema, "CONTROL");
  if (hasDuplicateControlRecords_(cLoaded.records)) {
    deduplicateControlTowerRows_(sheet, headerRow);
    cLoaded = readAllControlRecords_(sheet, schema, "CONTROL");
  }
  var records = cLoaded.records;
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
  var ss = (typeof sheet.getParent === "function") ? (sheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
  var hLoaded = readAllHistoryRecords_(ss);
  var combinedRecords = records.concat(hLoaded.records || []);
  var usageState = computeCombinedUserAndChannelUsage_(combinedRecords, currentMonth);
  var memberRoleDir = buildMemberRoleDirectory_(combinedRecords);
  var chUsageMap = usageState.byChannel;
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
    var tsVal = getEffectiveSortTimestampMs_(rec) || (fMeta ? fMeta.ts : (parseTimestampMs_(createdDisplay) || (i + 1)));

    var chBucket = (tier === TIER_PRO && rec.channelKey && chUsageMap[rec.channelKey]) ? chUsageMap[rec.channelKey] : null;
    var uKey = usageState.recToUserKey[i];
    var uBucket = uKey ? usageState.byUserKey[uKey] : null;
    var effMon = uBucket ? uBucket.monthlyUsed : getEffectiveRecordMonthly_(rec, currentMonth);
    var effTot = uBucket ? uBucket.totalUsed : rec.personalTotalUsed;

    var lastDiff = (rec.lastPartnerDiff && typeof rec.lastPartnerDiff === "object") ? rec.lastPartnerDiff : null;
    var resolvedActors = resolveRecordActorsWithDirectory_(rec, memberRoleDir, createdDisplay);
    var createdByOut = resolvedActors.createdBy;
    var lastModByOut = resolvedActors.lastModifiedBy;
    var confirmedByOut = resolvedActors.confirmedBy;
    paidList.push({
      id: fileId,
      fileId: fileId,
      name: fMeta ? fMeta.name : fallbackName,
      campaignTitle: rec.campaignTitle || "",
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
      totalUsed: effTot,
      monthlyUsed: effMon,
      personalFreeActions: uBucket ? (uBucket.personalFreeActions || 0) : (rec.personalFreeActions || 0),
      channelMonthlyUsed: chBucket ? chBucket.totalMonthlyUsed : effMon,
      masterMonthlyUsed: chBucket ? chBucket.masterMonthlyUsed : effMon,
      adminMonthlyUsed: chBucket ? chBucket.adminMonthlyUsed : 0,
      lastUsedMonth: normalizeYearMonth_(createdDisplay) || rec.activeMonth || "",
      proposalUrl: buildPartnerEditUrl_(fileId),
      partnerEditUrl: buildPartnerEditUrl_(fileId),
      confirmStatus: rec.settingStatus || CONFIRM_UNCHECKED,
      settingConfirmed: !!(rec.settingConfirmed === true),
      settingRequestedAt: rec.settingRequestedAt || "",
      draftEditCount: rec.draftEditCount || 0,
      isDraftRevisionRequested: (rec.settingStatus === CONFIRM_DRAFT_REVISION),
      isRevisionRequested: (rec.settingStatus === CONFIRM_REVISION_REQUESTED || rec.settingStatus === CONFIRM_DRAFT_REVISION),
      revisionMemo: rec.revisionMemo || "",
      partnerRevisionMemo: (lastDiff && lastDiff.partnerRevisionMemo) ? String(lastDiff.partnerRevisionMemo) : "",
      lastPartnerDiff: lastDiff,
      createdBy: createdByOut,
      lastModifiedBy: lastModByOut,
      confirmedBy: confirmedByOut,
      actorHistory: resolvedActors.actorHistory,
      actorSummaryText: buildActorSummaryTag_(rec, memberRoleDir),
      cloudSavedAt: rec.cloudSavedAt || "",
      note: rec.note || "",
      driveLink: rec.driveLink || ("https://drive.google.com/file/d/" + fileId + "/view"),
      statusLog: rec.statusLog || "",
      sheetRow: rec.rowNum
    });
  }

  paidList.sort(function (a, b) {
    var aRev = (a.confirmStatus === CONFIRM_REVISION_REQUESTED || a.confirmStatus === CONFIRM_DRAFT_REVISION) ? 1 : 0;
    var bRev = (b.confirmStatus === CONFIRM_REVISION_REQUESTED || b.confirmStatus === CONFIRM_DRAFT_REVISION) ? 1 : 0;
    if (bRev !== aRev) return bRev - aRev;
    return b.ts - a.ts;
  });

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

    // 메인 관제탑에 없는 완료/이전 회차 fileId인 경우 [캠페인접수이력] 탭에서 스키마 동적 조회
    if (!foundControlByFileId) {
      var hLoadedMeta = readAllHistoryRecords_(getControlSpreadsheet_());
      for (var hi = 0; hi < hLoadedMeta.records.length; hi++) {
        var hRec = hLoadedMeta.records[hi];
        if (String(hRec.fileId || "").trim() === fileId) {
          proposalMeta.tier = normalizeTier_(hRec.plan);
          proposalMeta.liveTier = proposalMeta.tier;
          liveTier = proposalMeta.tier;
          proposalMeta.confirmStatus = String(hRec.settingStatus || CONFIRM_UNCHECKED).trim();
          proposalMeta.hasRevisionMemo = (String(hRec.revisionMemo || "").trim() !== "");
          proposalMeta.createdAt = formatCellTimestamp_(hRec.createdAt) || proposalMeta.createdAt;
          if (!lookupKakaoId) lookupKakaoId = String(hRec.kakaoId || "").trim();
          if (!lookupPhone) lookupPhone = normalizePhone_(hRec.phone || "");
          break;
        }
      }
    }

    // 이전 회차 fileId이거나 직접 fileId 매칭이 없더라도, 양 시트 동일인 행의 실시간 플랜(liveTier) 최우선 적용
    if (sheet && !foundLiveControlTier && (lookupKakaoId || lookupPhone)) {
      var ssLive = (typeof sheet.getParent === "function") ? (sheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
      var ownerLookup = findUserRowsAcrossSheets_(ssLive, sheet, headerRow, lookupKakaoId, lookupPhone);
      if (ownerLookup && ownerLookup.hasAnyHistoryOrControl) {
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
  var tab1L = p.tab1_landing || {};
  var a5Basic = (p.admin_5tabs && p.admin_5tabs.admin_tab1_basic) ? p.admin_5tabs.admin_tab1_basic : {};
  var campaignTitle = String(a5Basic.title || tab1L.admin_title || tab1.title_30chars || tab1.admin_title || tab1.title || meta.campaign_title || "").trim();
  if (campaignTitle) summaryParts.push(campaignTitle);
  if (meta.concept_summary || meta.campaign_concept) summaryParts.push(String(meta.concept_summary || meta.campaign_concept).trim());
  else if (partner.flow_title) summaryParts.push(String(partner.flow_title).trim());

  var requestParts = [];
  if (Array.isArray(meta.pinned_consult_notes) && meta.pinned_consult_notes.length > 0) {
    requestParts.push(meta.pinned_consult_notes.join(" / "));
  }
  if (meta.partner_memo) requestParts.push(String(meta.partner_memo).trim());

  return {
    campaignTitle: campaignTitle.slice(0, 120),
    campaignSummary: summaryParts.join(" · ").slice(0, 300),
    appliedQuestions: questions.slice(0, 5).join(" | ").slice(0, 300),
    appliedTags: tags.slice(0, 10).join(", ").slice(0, 300),
    partnerRequest: requestParts.join(" / ").slice(0, 400)
  };
}

/* =========================================================================
 * 5. 캠페인 접수 처리: PRO 채널 합산 10회 강제 검증 -> 드라이브 저장 -> 시트 기록 & 정렬 -> 알림
 * ========================================================================= */
function sanitizeSettingStatusV64_(rawStatus, fallback) {
  var st = cellToCleanString_(rawStatus || "");
  for (var i = 0; i < SETTING_STATUS_OPTIONS_V64.length; i++) {
    if (SETTING_STATUS_OPTIONS_V64[i] === st) return st;
  }
  return fallback || CONFIRM_UNCHECKED;
}

function formatTrackSummaryForAlert_(coreCtx, fallbackText) {
  var c = (coreCtx && typeof coreCtx === "object") ? coreCtx : null;
  if (!c) return fallbackText || "-";
  var tMap = {
    webinar_event: "날짜 지정 라이브·설명회" + (c.event_datetime ? (" (" + c.event_datetime + ")") : ""),
    consult_visit: "상시 1:1·방문 상담 트랙",
    direct_offer: "상시 직결 안내·판매 트랙",
    care_referral: "사후관리·재방문·지인 소개 3통 트랙"
  };
  var parts = [];
  if (c.track_type && tMap[c.track_type]) parts.push(tMap[c.track_type]);
  if (c.lead_magnet) parts.push("무료혜택: " + String(c.lead_magnet).slice(0, 48));
  if (c.core_offer && c.core_offer.name) {
    var offerLine = String(c.core_offer.name).slice(0, 48);
    if (c.core_offer.price_band) offerLine += " (" + String(c.core_offer.price_band).slice(0, 24) + ")";
    parts.push("본상품: " + offerLine);
  }
  return parts.length ? parts.join(" / ") : (fallbackText || "-");
}

function countVisualAssetsInPayloadServer_(payload) {
  if (!payload || typeof payload !== "object") return 0;
  var meta = (payload.meta && typeof payload.meta === "object") ? payload.meta : {};
  if (typeof meta.visual_asset_count === "number" && Number.isFinite(meta.visual_asset_count) && meta.visual_asset_count >= 0) {
    return Math.floor(meta.visual_asset_count);
  }
  var count = 0;
  var hasLogo = !!(
    (payload.brand && (payload.brand.logo_url || payload.brand.logo)) ||
    (payload.brand_assets && payload.brand_assets.logo_base64)
  );
  if (hasLogo) count += 1;
  var mustList = Array.isArray(payload.must_use)
    ? payload.must_use
    : ((payload.tabs_5_drafts && payload.tabs_5_drafts.tab1_landing && Array.isArray(payload.tabs_5_drafts.tab1_landing.must_use_images))
      ? payload.tabs_5_drafts.tab1_landing.must_use_images
      : []);
  for (var i = 0; i < mustList.length; i++) {
    var it = mustList[i];
    if (it && (it.data_url || it.image_url || it.dataUrl || it.src)) {
      count += 1;
    }
  }
  return count;
}

function mergeVisualAssetsIntoCampaignJsonServer_(existingObj, incomingObj, fileId, tsShort) {
  var base = (existingObj && typeof existingObj === "object") ? existingObj : {};
  var inc = (incomingObj && typeof incomingObj === "object") ? incomingObj : {};
  if (!base.meta || typeof base.meta !== "object") base.meta = {};
  base.meta.file_id = fileId;
  base.meta.cloud_saved_at = tsShort;
  base.meta.visual_assets_updated_at = tsShort;
  if (inc.meta && typeof inc.meta === "object") {
    if (inc.meta.visual_asset_count !== undefined) base.meta.visual_asset_count = inc.meta.visual_asset_count;
    if (inc.meta.visual_assets_meta) base.meta.visual_assets_meta = inc.meta.visual_assets_meta;
    if (inc.meta.clientDraftId) base.meta.clientDraftId = inc.meta.clientDraftId;
  }
  if (inc.brand && typeof inc.brand === "object") {
    base.brand = base.brand && typeof base.brand === "object" ? base.brand : {};
    var bKeys = Object.keys(inc.brand);
    for (var bi = 0; bi < bKeys.length; bi++) {
      base.brand[bKeys[bi]] = inc.brand[bKeys[bi]];
    }
  }
  if (inc.brand_assets && typeof inc.brand_assets === "object") {
    base.brand_assets = base.brand_assets && typeof base.brand_assets === "object" ? base.brand_assets : {};
    var baKeys = Object.keys(inc.brand_assets);
    for (var bai = 0; bai < baKeys.length; bai++) {
      base.brand_assets[baKeys[bai]] = inc.brand_assets[baKeys[bai]];
    }
  }
  if (Array.isArray(inc.must_use)) {
    base.must_use = inc.must_use;
  }
  if (inc.tabs_5_drafts && inc.tabs_5_drafts.tab1_landing) {
    if (!base.tabs_5_drafts || typeof base.tabs_5_drafts !== "object") base.tabs_5_drafts = {};
    if (!base.tabs_5_drafts.tab1_landing || typeof base.tabs_5_drafts.tab1_landing !== "object") base.tabs_5_drafts.tab1_landing = {};
    if (Array.isArray(inc.tabs_5_drafts.tab1_landing.must_use_images)) {
      base.tabs_5_drafts.tab1_landing.must_use_images = inc.tabs_5_drafts.tab1_landing.must_use_images;
    }
    if (inc.tabs_5_drafts.tab1_landing.profile_photo_mode) {
      base.tabs_5_drafts.tab1_landing.profile_photo_mode = inc.tabs_5_drafts.tab1_landing.profile_photo_mode;
    }
  }
  if (inc.tab1_basic_settings && inc.tab1_basic_settings.thumbnail_500x280) {
    if (!base.tab1_basic_settings || typeof base.tab1_basic_settings !== "object") base.tab1_basic_settings = {};
    if (!base.tab1_basic_settings.thumbnail_500x280 || typeof base.tab1_basic_settings.thumbnail_500x280 !== "object") {
      base.tab1_basic_settings.thumbnail_500x280 = {};
    }
    var incTh = inc.tab1_basic_settings.thumbnail_500x280;
    var thKeys = ["visual_image", "visual_source", "must_use_protected", "show_visual", "image_url"];
    for (var ti = 0; ti < thKeys.length; ti++) {
      if (incTh[thKeys[ti]] !== undefined) base.tab1_basic_settings.thumbnail_500x280[thKeys[ti]] = incTh[thKeys[ti]];
    }
  }
  if (inc.tab1_landing && typeof inc.tab1_landing === "object") {
    if (!base.tab1_landing || typeof base.tab1_landing !== "object") base.tab1_landing = {};
    if (inc.tab1_landing.hero && inc.tab1_landing.hero.visual) {
      if (!base.tab1_landing.hero || typeof base.tab1_landing.hero !== "object") base.tab1_landing.hero = {};
      base.tab1_landing.hero.visual = inc.tab1_landing.hero.visual;
    }
    if (inc.tab1_landing.section3_solution && inc.tab1_landing.section3_solution.visual) {
      if (!base.tab1_landing.section3_solution || typeof base.tab1_landing.section3_solution !== "object") base.tab1_landing.section3_solution = {};
      base.tab1_landing.section3_solution.visual = inc.tab1_landing.section3_solution.visual;
    }
    if (inc.tab1_landing.section4_trust && typeof inc.tab1_landing.section4_trust === "object") {
      if (!base.tab1_landing.section4_trust || typeof base.tab1_landing.section4_trust !== "object") base.tab1_landing.section4_trust = {};
      if (inc.tab1_landing.section4_trust.visual) base.tab1_landing.section4_trust.visual = inc.tab1_landing.section4_trust.visual;
      if (inc.tab1_landing.section4_trust.profile) {
        if (!base.tab1_landing.section4_trust.profile || typeof base.tab1_landing.section4_trust.profile !== "object") {
          base.tab1_landing.section4_trust.profile = {};
        }
        if (inc.tab1_landing.section4_trust.profile.image_url !== undefined) {
          base.tab1_landing.section4_trust.profile.image_url = inc.tab1_landing.section4_trust.profile.image_url;
        }
      }
    }
  }
  if (inc.tab2_landing_content && Array.isArray(inc.tab2_landing_content.blocks_1000px)) {
    if (!base.tab2_landing_content || typeof base.tab2_landing_content !== "object") base.tab2_landing_content = {};
    if (!Array.isArray(base.tab2_landing_content.blocks_1000px) || !base.tab2_landing_content.blocks_1000px.length) {
      base.tab2_landing_content.blocks_1000px = inc.tab2_landing_content.blocks_1000px;
    } else {
      for (var k = 0; k < inc.tab2_landing_content.blocks_1000px.length; k++) {
        var ib = inc.tab2_landing_content.blocks_1000px[k];
        var bb = base.tab2_landing_content.blocks_1000px[k];
        if (!ib || !bb) continue;
        if (ib.visual_image !== undefined) bb.visual_image = ib.visual_image;
        if (ib.visual_source !== undefined) bb.visual_source = ib.visual_source;
        if (ib.must_use_protected !== undefined) bb.must_use_protected = ib.must_use_protected;
        if (ib.image_url !== undefined) bb.image_url = ib.image_url;
        if (ib.visual !== undefined) bb.visual = ib.visual;
        if (ib.layout) bb.layout = ib.layout;
        if (ib.role !== undefined) bb.role = ib.role;
        if (ib.no_people !== undefined) bb.no_people = ib.no_people;
      }
    }
  }
  if (inc.admin_5tabs && typeof inc.admin_5tabs === "object") {
    if (!base.admin_5tabs || typeof base.admin_5tabs !== "object") {
      base.admin_5tabs = inc.admin_5tabs;
    } else {
      if (inc.admin_5tabs.admin_tab1_basic && base.admin_5tabs.admin_tab1_basic) {
        if (inc.admin_5tabs.admin_tab1_basic.brand_logo_url !== undefined) {
          base.admin_5tabs.admin_tab1_basic.brand_logo_url = inc.admin_5tabs.admin_tab1_basic.brand_logo_url;
        }
        if (inc.admin_5tabs.admin_tab1_basic.thumbnail && inc.admin_5tabs.admin_tab1_basic.thumbnail.image_url !== undefined) {
          if (!base.admin_5tabs.admin_tab1_basic.thumbnail) base.admin_5tabs.admin_tab1_basic.thumbnail = {};
          base.admin_5tabs.admin_tab1_basic.thumbnail.image_url = inc.admin_5tabs.admin_tab1_basic.thumbnail.image_url;
          if (inc.admin_5tabs.admin_tab1_basic.thumbnail.source !== undefined) {
            base.admin_5tabs.admin_tab1_basic.thumbnail.source = inc.admin_5tabs.admin_tab1_basic.thumbnail.source;
          }
        }
      }
      if (inc.admin_5tabs.admin_tab2_content && Array.isArray(inc.admin_5tabs.admin_tab2_content.blocks) &&
          base.admin_5tabs.admin_tab2_content && Array.isArray(base.admin_5tabs.admin_tab2_content.blocks)) {
        for (var ai = 0; ai < inc.admin_5tabs.admin_tab2_content.blocks.length; ai++) {
          var aib = inc.admin_5tabs.admin_tab2_content.blocks[ai];
          var abb = base.admin_5tabs.admin_tab2_content.blocks[ai];
          if (!aib || !abb) continue;
          if (aib.image_url !== undefined) abb.image_url = aib.image_url;
          if (aib.visual_image !== undefined) abb.visual_image = aib.visual_image;
          if (aib.visual_source !== undefined) abb.visual_source = aib.visual_source;
          if (aib.visual !== undefined) abb.visual = aib.visual;
          if (aib.must_use_protected !== undefined) abb.must_use_protected = aib.must_use_protected;
          if (aib.layout) abb.layout = aib.layout;
        }
      }
    }
  }
  if (inc.campaign_core_context && typeof inc.campaign_core_context === "object") {
    if (!base.campaign_core_context || typeof base.campaign_core_context !== "object") base.campaign_core_context = {};
    if (inc.campaign_core_context.brand_logo_url !== undefined) {
      base.campaign_core_context.brand_logo_url = inc.campaign_core_context.brand_logo_url;
    }
    if (inc.campaign_core_context.visual_assets_meta) {
      base.campaign_core_context.visual_assets_meta = inc.campaign_core_context.visual_assets_meta;
    }
    base.meta.campaign_core_context = base.campaign_core_context;
  }
  return base;
}

function handleSubmitCampaign_(body, internalOpts) {
  var req = body || {};
  var payload = req.payload ? req.payload : req;
  var partner = payload.partner_info || {};
  var meta = payload.meta || {};
  var authInfo = req.auth || payload.auth || {};
  var handoffStatus = cellToCleanString_(req.handoff_status || payload.handoff_status || meta.handoff_status || "");

  var isAdminBypass = isLocalOrAdminBypass_(req) || isLocalOrAdminBypass_(payload) || isLocalOrAdminBypass_(authInfo);

  // 서명 토큰 또는 전달 필드에서 사용자 식별자 해석
  var kakaoUserId = String(req.kakao_user_id || req.kakaoId || authInfo.kakao_user_id || authInfo.kakaoId || partner.kakao_user_id || "").trim();
  var ownerName = String(req.name || authInfo.name || partner.owner_name || "파트너님").trim();
  var kakaoNickname = sanitizeCorruptedText_(req.kakaoNickname || req.kakao_nickname || authInfo.kakaoNickname || authInfo.kakao_nickname || partner.kakao_nickname || partner.kakaoNickname || "");
  var normPhone = normalizePhone_(req.phone || authInfo.phone || partner.phone || "");
  var reqApplicantPhone = normalizePhone_(
    req.applicantPhone || req.applicant_phone ||
    (payload.campaign_core_context && payload.campaign_core_context.kakao_channel_link && payload.campaign_core_context.kakao_channel_link.applicant_phone) ||
    (meta.campaign_core_context && meta.campaign_core_context.kakao_channel_link && meta.campaign_core_context.kakao_channel_link.applicant_phone) ||
    ""
  );
  if (!isValidPhoneForMatch_(normPhone) && isValidPhoneForMatch_(reqApplicantPhone)) {
    normPhone = reqApplicantPhone;
  }
  var reqPartnerName = cellToCleanString_(req.partnerName || req.partner_name || authInfo.partnerName || partner.partner_name || "");
  var reqBrandName = cellToCleanString_(req.brandName || req.brand_name || meta.brand_name || partner.brand_name || "");
  var reqChannelSearchId = cellToCleanString_(
    req.channelSearchId || req.channel_search_id || partner.channel_search_id || meta.channel_search_id ||
    (payload.campaign_core_context && payload.campaign_core_context.kakao_channel_link && payload.campaign_core_context.kakao_channel_link.channel_search_id) ||
    (meta.campaign_core_context && meta.campaign_core_context.kakao_channel_link && meta.campaign_core_context.kakao_channel_link.channel_search_id) ||
    ""
  );
  var reqChannelName = String(reqPartnerName || req.channelName || req.channel_name || partner.channel_name || reqBrandName || "").trim();
  var reqChannelId = String(req.channelId || req.channel_id || partner.channel_id || partner.channel_id_num || "").trim();
  var reqRole = String(req.role || authInfo.role || partner.role || "").trim();

  var rawSubmitToken = String(req.userToken || authInfo.userToken || req.sessionToken || authInfo.sessionToken || "").trim();
  if (rawSubmitToken) {
    var decoded = verifyUserToken_(rawSubmitToken);
    if (decoded) {
      if (decoded.uid) kakaoUserId = String(decoded.uid);
      if (decoded.name && (!ownerName || ownerName === "대표님" || ownerName === "파트너님")) ownerName = String(decoded.name);
      var decodedNick = sanitizeCorruptedText_(decoded.nick || "");
      if (decodedNick && !kakaoNickname) kakaoNickname = decodedNick;
      if (kakaoUserId === "ADMIN_LOCAL_TEST") {
        isAdminBypass = true;
      } else {
        var tokenPhone = normalizePhone_(decoded.phone || "");
        if (!isValidPhoneForMatch_(tokenPhone)) {
          return buildPhoneRequiredBlockedResponse_();
        }
        normPhone = tokenPhone;
      }
    }
  }

  if (!kakaoUserId && isAdminBypass) {
    kakaoUserId = "ADMIN_LOCAL_TEST";
  }

  // [V6.0.1 / V10.4] 전화번호 미등록 카카오 계정 우회 차단 유지 (단, 비로그인 무료 이벤트 페이지에서 검색용 아이디로 응모하는 가망고객은 허용)
  var isUnauthChannelEventApply = (
    handoffStatus === "expert_pending" &&
    reqChannelSearchId !== "" &&
    !rawSubmitToken &&
    !kakaoUserId
  );
  if (!isAdminBypass && !isUnauthChannelEventApply && !isValidPhoneForMatch_(normPhone)) {
    return buildPhoneRequiredBlockedResponse_();
  }

  var now = new Date();
  var tsFile = Utilities.formatDate(now, "Asia/Seoul", "yyyyMMdd_HHmmss");
  var tsShort = Utilities.formatDate(now, "Asia/Seoul", "yyyy-MM-dd HH:mm");
  var tsDisplay = Utilities.formatDate(now, "Asia/Seoul", "yyyy-MM-dd HH:mm:ss");
  var currentMonth = getCurrentYearMonth_();

  var skipLock = !!(internalOpts && internalOpts.skipLock === true);
  var lock = skipLock ? null : LockService.getScriptLock();
  var locked = skipLock ? false : lock.tryLock(10000);
  if (!skipLock && locked === false) {
    return buildServerBusyResponse_();
  }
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
  var finalSettingStatus = CONFIRM_UNCHECKED;
  var finalAlertPhone = normPhone || String(partner.phone || "");
  var finalAlertTitle = String(req.campaignTitle || meta.campaign_title || "").trim();
  var v10PlanTier = "general";
  var queueLane = "standard";
  var paidOrderId = cellToCleanString_(req.paidOrderId || req.paid_order_id || payload.paidOrderId || meta.paidOrderId || "");
  var existingFileId = cellToCleanString_(req.fileId || req.existingFileId || payload.existingFileId || meta.existing_file_id || "");
  var clientDraftId = cellToCleanString_(
    req.clientDraftId || req.client_draft_id ||
    payload.clientDraftId || payload.client_draft_id ||
    (payload._SYS_META && payload._SYS_META.clientDraftId) ||
    meta.clientDraftId || meta.client_draft_id || ""
  );
  var isVisualAssetUpdate = !!(
    req.visualAssetUpdate === true ||
    req.updateVisualAssetsOnly === true ||
    req.mergeVisualAssets === true ||
    meta.visual_asset_update === true
  );
  var incomingVisualCount = (typeof req.visualAssetCount === "number" && Number.isFinite(req.visualAssetCount))
    ? Math.max(0, Math.floor(req.visualAssetCount))
    : countVisualAssetsInPayloadServer_(payload);
  var dailySlotResult = null;
  var todayDateKey = getCurrentDateKey_();

  try {
    var sheet = getOrInitControlSheet_();
    var ss = (sheet && typeof sheet.getParent === "function") ? (sheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
    var headerRow = sheet ? detectControlHeaderRow_(sheet) : 4;
    if (sheet) {
      deduplicateControlTowerRows_(sheet, headerRow);
    }
    var lookup = (sheet && (kakaoUserId || normPhone))
      ? findUserRowsAcrossSheets_(ss, sheet, headerRow, kakaoUserId, normPhone, currentMonth)
      : null;
    var schema = (lookup && lookup.schema) || (sheet ? getControlSchema_(sheet, headerRow) : null);
    var combinedRecords = (lookup && lookup.combinedRecords)
      ? lookup.combinedRecords
      : (sheet ? readCombinedControlAndHistoryRecords_(ss, sheet).combinedRecords : []);
    var profileRec = (lookup && lookup.latestProfileRecord) ? lookup.latestProfileRecord : null;
    var emptySlotRec = (lookup && lookup.openEmptyFileRecord) ? lookup.openEmptyFileRecord : null;
    var emptySlotRowNum = (lookup && lookup.openEmptyFileRowNumber > 0) ? lookup.openEmptyFileRowNumber : -1;

    // [V10.5-3] 기존 fileId 비주얼 자산 병합 업데이트 또는 당일 동일 clientDraftId 멱등성 가드 (중복 행 / 무료 슬롯 중복 차감 원천 차단)
    var matchedExistingFound = null;
    var matchedByClientDraft = false;
    if (sheet && schema) {
      if (existingFileId) {
        matchedExistingFound = findCampaignRecordByFileId_(ss, sheet, existingFileId);
      } else if (clientDraftId && !req.isCloneSubmit) {
        var controlListIdem = readAllControlRecords_(sheet, schema, "CONTROL").records;
        for (var ci = 0; ci < controlListIdem.length; ci++) {
          var candRec = controlListIdem[ci];
          if (!candRec || !candRec.fileId || candRec.clientDraftId !== clientDraftId) continue;
          var candDatePrefix = String(candRec.originalCreatedAt || candRec.createdAt || "").slice(0, 10);
          if (!candDatePrefix || candDatePrefix === todayDateKey) {
            matchedExistingFound = { sheet: sheet, schema: schema, record: candRec };
            matchedByClientDraft = true;
            break;
          }
        }
      }
    }

    if (matchedExistingFound && matchedExistingFound.record && matchedExistingFound.record.fileId) {
      var existRec = matchedExistingFound.record;
      var existSheet = matchedExistingFound.sheet;
      var existSchema = matchedExistingFound.schema;
      var matchedFid = String(existRec.fileId || "").trim();
      var mergedDriveUrl = existRec.driveLink || ("https://drive.google.com/file/d/" + matchedFid + "/view");
      var mergedProposalUrl = existRec.proposalUrl || buildProposalUrl_(matchedFid);

      try {
        var existDriveFile = DriveApp.getFileById(matchedFid);
        if (existDriveFile) {
          var existingJsonObj = null;
          try {
            var rawExistStr = existDriveFile.getBlob().getDataAsString();
            if (rawExistStr) existingJsonObj = JSON.parse(rawExistStr);
          } catch (parseExistErr) {
            existingJsonObj = null;
          }
          var nextJsonObj = null;
          if (isVisualAssetUpdate && existingJsonObj) {
            nextJsonObj = mergeVisualAssetsIntoCampaignJsonServer_(existingJsonObj, payload, matchedFid, tsShort);
          } else {
            nextJsonObj = payload;
            if (!nextJsonObj.meta || typeof nextJsonObj.meta !== "object") nextJsonObj.meta = {};
            nextJsonObj.meta.file_id = matchedFid;
            nextJsonObj.meta.cloud_saved_at = tsShort;
            if (clientDraftId) {
              nextJsonObj.meta.clientDraftId = clientDraftId;
              if (!nextJsonObj._SYS_META || typeof nextJsonObj._SYS_META !== "object") nextJsonObj._SYS_META = {};
              nextJsonObj._SYS_META.clientDraftId = clientDraftId;
            }
            if (existingJsonObj && Array.isArray(existingJsonObj.actor_history) && !Array.isArray(nextJsonObj.actor_history)) {
              nextJsonObj.actor_history = existingJsonObj.actor_history;
            }
          }
          existDriveFile.setContent(JSON.stringify(nextJsonObj, null, 2));
          if (typeof existDriveFile.getUrl === "function") {
            mergedDriveUrl = existDriveFile.getUrl() || mergedDriveUrl;
          }
        }
      } catch (driveUpdateErr) {
        Logger.log("[handleSubmitCampaign_ Existing File Update Warning] fileId=" + matchedFid + " / " + driveUpdateErr);
      }

      existRec.cloudSavedAt = tsShort;
      if (clientDraftId) existRec.clientDraftId = clientDraftId;
      if (isVisualAssetUpdate || incomingVisualCount > 0) {
        existRec.visualAssetCount = incomingVisualCount;
      }
      var idemLog = isVisualAssetUpdate
        ? ("로고·사진 비주얼 자산 병합 반영 (" + incomingVisualCount + "장 / fileId:" + matchedFid + ")")
        : ("중복 제출 멱등 갱신 완료 (clientDraftId:" + clientDraftId + " / fileId:" + matchedFid + ")");
      existRec.statusLog = appendLogEntry_(existRec.statusLog, idemLog);
      if (existSheet && existSchema && existRec.rowNum > 0) {
        existSheet.getRange(existRec.rowNum, 1, 1, existSchema.colCount).setValues([serializeControlRow_(existRec, existSchema)]);
        enforceCompactControlTowerRow_(existSheet, existRec.rowNum);
      }

      var photoAlertSent = false;
      if (isVisualAssetUpdate && incomingVisualCount > 0 && req.skipGoogleChatAlert !== true) {
        try {
          var photoAlertName = existRec.realName || ownerName || "고객";
          var photoAlertPhone = existRec.phone || normPhone || "";
          var photoAlertCh = existRec.channelName || reqChannelName || existRec.brandName || "";
          var photoAlertTitle = existRec.campaignTitle || finalAlertTitle || existRec.brandName || photoAlertCh || "맞춤 캠페인";
          var pAlertRes = send1LinePhotoUploadAlert_(photoAlertName, photoAlertPhone, photoAlertCh, photoAlertTitle, incomingVisualCount, matchedFid);
          photoAlertSent = !!(pAlertRes && pAlertRes.ok);
        } catch (ePhotoChat) {}
      }

      var curDailyStatus = getDailyFreeConciergeSlotStatus_();
      var existTier = existRec.plan || TIER_STARTER;
      return {
        ok: true,
        fileId: matchedFid,
        fileName: existRec.campaignTitle || matchedFid,
        driveUrl: mergedDriveUrl,
        proposalUrl: mergedProposalUrl,
        createdAt: existRec.createdAt || tsDisplay,
        updatedAt: tsDisplay,
        tier: existTier,
        plan: formatPlanDisplay_(existTier),
        v10PlanTier: existRec.v10PlanTier || "general",
        queueLane: existRec.queueLane || "welcome_daily_slot",
        paidOrderId: existRec.paidOrderId || paidOrderId,
        dailySlot: curDailyStatus,
        role: existRec.role || ROLE_MASTER,
        partnerName: existRec.partnerName || existRec.channelName || reqPartnerName,
        channelName: existRec.channelName || reqChannelName,
        brandName: existRec.brandName || existRec.channelName || reqBrandName,
        channelSearchId: existRec.channelSearchId || reqChannelSearchId,
        settingStatus: existRec.settingStatus || CONFIRM_REQUESTED,
        handoff_status: existRec.handoffStatus || handoffStatus || "expert_pending",
        idempotentReused: matchedByClientDraft,
        visualMerged: isVisualAssetUpdate,
        visualAssetCount: existRec.visualAssetCount || incomingVisualCount,
        webhookNotified: photoAlertSent,
        isPaid: isPaidTier_(existTier)
      };
    }

    var currentTotalUsed = lookup ? lookup.maxTotalUsed : 0;
    var currentMonthlyUsed = lookup ? lookup.latestMonthlyUsed : 0;
    var lastUsedMonth = lookup ? lookup.latestLastMonth : "";

    var submitLedgerFound = (ss && (kakaoUserId || normPhone)) ? findMemberLedgerRow_(ss, kakaoUserId, normPhone) : null;
    var submitLedgerRec = submitLedgerFound ? submitLedgerFound.record : null;
    var isOpSubmit = isAdminOperator_({ kakaoId: kakaoUserId }, lookup) ||
      isAdminPlanLabel_(req.plan || req.tier || "") ||
      !!(submitLedgerRec && (submitLedgerRec.isAdminOperator || submitLedgerRec.plan === TIER_OPERATOR));
    var baseTier = TIER_LEAD;
    if (isOpSubmit) {
      baseTier = TIER_OPERATOR;
    } else if (submitLedgerRec && submitLedgerRec.rawPlan) {
      baseTier = submitLedgerRec.plan;
    } else if (lookup && lookup.hasAnyHistoryOrControl) {
      baseTier = lookup.bestTier;
    } else if (isAdminBypass) {
      baseTier = TIER_PRO;
    } else {
      var legacyTier = lookupLegacyApprovedTier_(normPhone, partner.email || "");
      baseTier = legacyTier || (req.plan || req.tier ? normalizeTier_(req.plan || req.tier) : TIER_LEAD);
    }

    // V10.4 과제 5: 로그인 파트너(profileRec.channelName 또는 reqPartnerName)와 인터뷰 브랜드명(reqBrandName)이 다를 때도
    //              관제탑/허브 조회 키(channelName)는 파트너 식별자로 일관 보존하여 허브 목록 증발 방지!
    var effectiveChannelInput = reqPartnerName ||
      ((profileRec && profileRec.channelName && reqBrandName && reqBrandName !== profileRec.channelName) ? profileRec.channelName : "") ||
      reqChannelName ||
      (profileRec && profileRec.channelName) ||
      reqBrandName;
    var resolvedCh = resolveChannelAndRoleForUser_(
      combinedRecords, profileRec, effectiveChannelInput, reqChannelId, reqRole, baseTier, kakaoUserId, normPhone
    );
    userTier = isOpSubmit ? TIER_OPERATOR : resolvedCh.tier;
    userRole = resolvedCh.role;
    resolvedChannelName = resolvedCh.channelName;
    resolvedChannelKey = resolvedCh.channelKey;

    // [V10.3] V10 등급 해석 & 시트 드롭다운 유효성 보호 + 일일 무료 슬롯 캡 / 패스트트랙 라우팅
    var rawV10Hint = cellToCleanString_(
      req.v10PlanTier || req.v10_plan_tier ||
      payload.v10PlanTier || payload.v10_plan_tier ||
      meta.v10PlanTier || meta.v10_plan_tier ||
      (profileRec && profileRec.v10PlanTier) || ""
    );
    var matchedOrderRec = paidOrderId ? findV103PaymentOrderRecord_(paidOrderId) : null;
    if (matchedOrderRec && matchedOrderRec.grantsTier) {
      rawV10Hint = matchedOrderRec.grantsTier;
    }
    v10PlanTier = normalizeV10PlanTier_(rawV10Hint, userTier, isOpSubmit || userTier === TIER_OPERATOR);
    if (v10PlanTier === "operator") {
      userTier = TIER_OPERATOR;
    } else if (v10PlanTier === "membership_annual" || v10PlanTier === "membership_monthly") {
      if (tierRank_(userTier) < tierRank_(TIER_PRO)) {
        userTier = TIER_PRO;
      }
    } else if (handoffStatus === "expert_pending" || rawV10Hint === "general" || cellToCleanString_(req.plan || req.tier || "") === "일반 회원") {
      if (tierRank_(userTier) < tierRank_(TIER_STARTER)) {
        userTier = TIER_STARTER;
      }
    }

    var isPaidMembershipOrOrder = (
      v10PlanTier === "membership_monthly" ||
      v10PlanTier === "membership_annual" ||
      v10PlanTier === "operator" ||
      !!paidOrderId
    );
    var isFastTrackSubmit = isPaidMembershipOrOrder || isOpSubmit || isAdminBypass;
    var isNewWelcomeFreeConcierge = (
      handoffStatus === "expert_pending" &&
      !isFastTrackSubmit &&
      !existingFileId &&
      !req.isCloneSubmit
    );

    if (isNewWelcomeFreeConcierge) {
      var preSlotStatus = getDailyFreeConciergeSlotStatus_();
      if (preSlotStatus.isClosed || preSlotStatus.remaining <= 0) {
        return {
          ok: false,
          errorCode: "DAILY_FREE_SLOT_CLOSED",
          dateKst: preSlotStatus.dateKst,
          limit: preSlotStatus.limit,
          used: preSlotStatus.used,
          remaining: 0,
          isClosed: true,
          message: "오늘의 무료 전문가 세팅 슬롯이 마감되었습니다."
        };
      }
      queueLane = "welcome_daily_slot";
    } else if (isFastTrackSubmit) {
      queueLane = "fast_track";
    } else {
      queueLane = "standard";
    }

    var chUsageBefore = computeChannelUsageMap_(combinedRecords, currentMonth);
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

    // (1) 서버단 등급·PRO 채널 합산 횟수 강제 검증 (관리자 로컬 프리패스 및 유료 단건/패키지 주문 제외)
    if (!isAdminBypass && !paidOrderId) {
      var preQuota = evaluateQuota_(userTier, currentTotalUsed, currentMonthlyUsed, lastUsedMonth, currentMonth, preChannelCtx);
      if (!preQuota.allowed) {
        return {
          ok: false,
          quotaExceeded: true,
          code: "QUOTA_EXCEEDED",
          tier: preQuota.tier,
          role: userRole,
          channelName: resolvedChannelName,
          quota: preQuota,
          message: preQuota.message,
          error: preQuota.message,
          ctaType: preQuota.ctaType
        };
      }
    }

    // 신규 무료 웰컴 세팅 의뢰인 경우 쿼터 통과 직후 당일 슬롯 1건 차감
    if (isNewWelcomeFreeConcierge) {
      dailySlotResult = consumeDailyFreeConciergeSlot_();
      if (!dailySlotResult.ok) {
        return dailySlotResult;
      }
    }

    // (2) 구글 드라이브 [파트너접수함]에 .json 파일 저장 (구글 시트 50,000자 셀 한계 우회)
    var chName = String(resolvedChannelName || partner.channel_name || "미지정채널").replace(/[\\\/:*?"<>|\s]+/g, "_");
    var safeOwner = String(ownerName || "파트너님").replace(/[\\\/:*?"<>|\s]+/g, "_");
    fileName = tsFile + "_" + chName + "_" + safeOwner + ".json";

    var folder = getOrCreateIntakeFolder_();
    var submitActorAction = cellToCleanString_(req.actorAction || (req.isCloneSubmit ? "clone_partner_campaign" : "submit_campaign"));
    var submitActorEntry = buildActorEntry_(submitActorAction, {
      actorKakaoId: kakaoUserId || (profileRec ? profileRec.kakaoId : ""),
      actorPhone: normPhone || String(partner.phone || "") || (profileRec ? profileRec.phone : ""),
      actorName: ownerName,
      actorNickname: kakaoNickname || (profileRec ? profileRec.kakaoNickname : ""),
      actorRole: resolveActorRoleLabel_(userRole, userTier, userTier === TIER_OPERATOR),
      plan: userTier
    }, {
      at: tsShort,
      charged: isOperatorTier_(userTier) ? 0 : 1,
      changedCount: 0
    });
    appendActorHistoryToCampaignJson_(payload, submitActorEntry, null);
    if (clientDraftId) {
      if (!payload.meta || typeof payload.meta !== "object") payload.meta = {};
      payload.meta.clientDraftId = clientDraftId;
      if (!payload._SYS_META || typeof payload._SYS_META !== "object") payload._SYS_META = {};
      payload._SYS_META.clientDraftId = clientDraftId;
    }
    var jsonStr = JSON.stringify(payload, null, 2);
    savedFile = folder.createFile(fileName, jsonStr, MimeType.PLAIN_TEXT);
    var fileId = savedFile.getId();
    driveUrl = savedFile.getUrl();
    proposalUrl = buildProposalUrl_(fileId);

    // (3) [V5.5] 다중 캠페인 개별 보존:
    //     - 사전등록/최초 로그인 빈 행(fileId 공백)이 있으면 해당 빈 행을 제자리 채움
    //     - 이미 fileId가 있는 기존 캠페인이 있으면 덮어쓰지 않고 새 활성 캠페인 행으로 추가!
    var nextTotalUsed = currentTotalUsed + 1;
    var nextMonthlyUsed = effPrevPersonalMonthly + 1;
    var industryDisplay = String(
      partner.sub_industry || partner.industry_label || partner.industry_code || ""
    ).trim();
    var bizMeta = extractCampaignBusinessMeta_(payload);

    var resolvedUid = kakaoUserId || (profileRec ? profileRec.kakaoId : "") || ("LEGACY_" + (normPhone || tsFile));
    var resolvedName = ownerName;
    var resolvedPhone = normPhone || String(partner.phone || "") || (profileRec ? profileRec.phone : "");
    var resolvedNick = kakaoNickname || (profileRec ? profileRec.kakaoNickname : "");

    if (sheet && schema) {
      try {
        var fillEmptySlot = (emptySlotRowNum > 0 && emptySlotRec);
        var preservedLegacyMonthly = 0;
        var preservedLegacyTotal = 0;
        var preservedLegacyMonth = "";
        if (fillEmptySlot) {
          if (typeof emptySlotRec.legacyMonthlyBonus === "number" && emptySlotRec.legacyMonthlyBonus > 0) {
            preservedLegacyMonthly = emptySlotRec.legacyMonthlyBonus;
            preservedLegacyMonth = emptySlotRec.legacyBonusMonth || currentMonth;
          } else if (emptySlotRec.v55RowMode !== "LOGIN" && emptySlotRec.v55RowMode !== "CAMPAIGN") {
            var emptyEffMon = getEffectiveRecordMonthly_(emptySlotRec, currentMonth);
            if (emptyEffMon > 0) {
              preservedLegacyMonthly = emptyEffMon;
              preservedLegacyMonth = currentMonth;
            }
          }
          if (typeof emptySlotRec.legacyTotalBonus === "number" && emptySlotRec.legacyTotalBonus > 0) {
            preservedLegacyTotal = emptySlotRec.legacyTotalBonus;
          } else if (emptySlotRec.v55RowMode !== "LOGIN" && emptySlotRec.v55RowMode !== "CAMPAIGN" && emptySlotRec.personalTotalUsed > 0) {
            preservedLegacyTotal = emptySlotRec.personalTotalUsed;
          }
        }

        var baseProfile = fillEmptySlot ? emptySlotRec : profileRec;
        var adminPlanSrc = (baseProfile && (baseProfile.isAdminOperator || isAdminPlanLabel_(baseProfile.rawPlan)))
          ? baseProfile
          : ((profileRec && (profileRec.isAdminOperator || isAdminPlanLabel_(profileRec.rawPlan))) ? profileRec : null);
        var targetRec = {
          rowNum: fillEmptySlot ? emptySlotRowNum : -1,
          channelName: (baseProfile && baseProfile.channelName) || "",
          channelId: (baseProfile && baseProfile.channelId) || "",
          channelKey: (baseProfile && baseProfile.channelKey) || "",
          role: (baseProfile && baseProfile.role) || ROLE_MASTER,
          realName: (baseProfile && baseProfile.realName) || "",
          kakaoNickname: (baseProfile && baseProfile.kakaoNickname) || "",
          phone: (baseProfile && baseProfile.phone) || "",
          plan: (baseProfile && baseProfile.plan) || TIER_LEAD,
          rawPlan: (userTier === TIER_OPERATOR || adminPlanSrc) ? PLAN_DISPLAY_ADMIN : "",
          isAdminOperator: !!(userTier === TIER_OPERATOR || adminPlanSrc),
          personalTotalUsed: nextTotalUsed,
          personalMonthlyUsed: nextMonthlyUsed,
          activeMonth: currentMonth,
          settingStatus: CONFIRM_UNCHECKED,
          createdAt: tsShort,
          createdAtMs: (req.minCreatedAtMs && now.getTime() <= Number(req.minCreatedAtMs)) ? (Number(req.minCreatedAtMs) + 1000) : now.getTime(),
          originalCreatedAt: tsShort,
          registeredAt: (baseProfile && baseProfile.registeredAt) || tsShort,
          note: (fillEmptySlot && emptySlotRec.note) ? emptySlotRec.note : "",
          kakaoId: (baseProfile && baseProfile.kakaoId) || "",
          industry: industryDisplay || (baseProfile && baseProfile.industry) || "",
          fileId: fileId,
          driveLink: driveUrl,
          proposalUrl: proposalUrl,
          revisionMemo: "",
          campaignTitle: bizMeta.campaignTitle || "",
          campaignSummary: bizMeta.campaignSummary || "",
          appliedQuestions: bizMeta.appliedQuestions || "",
          appliedTags: bizMeta.appliedTags || "",
          partnerRequest: bizMeta.partnerRequest || "",
          clonedFromFileId: String(req.clonedFromFileId || meta.cloned_from_file_id || "").trim(),
          postCompleteEditCount: 0,
          draftEditCount: 0,
          settingConfirmed: false,
          settingRequestedAt: "",
          settingRequestedBy: "",
          paidRevisionHistory: [],
          v55RowMode: "CAMPAIGN",
          legacyMonthlyBonus: preservedLegacyMonthly,
          legacyTotalBonus: preservedLegacyTotal,
          legacyBonusMonth: preservedLegacyMonth,
          statusLog: fillEmptySlot ? (emptySlotRec.statusLog || "") : "",
          circuitBreaker: "",
          billingMeta: {}
        };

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
        targetRec.handoffStatus = handoffStatus;
        targetRec.v10PlanTier = v10PlanTier;
        targetRec.queueLane = queueLane;
        targetRec.paidOrderId = paidOrderId;
        targetRec.partnerName = reqPartnerName || resolvedChannelName || targetRec.channelName;
        targetRec.brandName = reqBrandName || reqChannelName || resolvedChannelName;
        targetRec.channelSearchId = reqChannelSearchId;
        targetRec.applicantPhone = reqApplicantPhone || targetRec.phone;
        targetRec.clientDraftId = clientDraftId;
        targetRec.visualAssetCount = incomingVisualCount;
        var rawNextSettingStatus = (handoffStatus === "expert_pending")
          ? CONFIRM_REQUESTED
          : ((req.forceDraftReviewStatus === true || isPaidTier_(userTier)) ? CONFIRM_DRAFT_REVIEW : CONFIRM_UNCHECKED);
        targetRec.settingStatus = sanitizeSettingStatusV64_(rawNextSettingStatus, CONFIRM_UNCHECKED);
        finalSettingStatus = targetRec.settingStatus;
        finalAlertPhone = reqApplicantPhone || targetRec.phone || finalAlertPhone;
        finalAlertTitle = targetRec.campaignTitle || finalAlertTitle || targetRec.brandName || resolvedChannelName;
        targetRec.channelName = resolvedChannelName || targetRec.channelName;
        targetRec.channelId = resolvedCh.channelId || targetRec.channelId;
        targetRec.channelKey = normalizeChannelKey_(targetRec.channelName, targetRec.channelId);

        submitActorEntry.actorKakaoId = targetRec.kakaoId || submitActorEntry.actorKakaoId;
        submitActorEntry.actorPhone = targetRec.phone || submitActorEntry.actorPhone;
        submitActorEntry.actorName = targetRec.realName || submitActorEntry.actorName;
        submitActorEntry.actorNickname = targetRec.kakaoNickname || submitActorEntry.actorNickname;
        submitActorEntry.actorRole = resolveActorRoleLabel_(targetRec.role, targetRec.plan, targetRec.isAdminOperator);
        submitActorEntry.charged = isOperatorTier_(targetRec.plan) ? 0 : 1;
        targetRec.createdBy = submitActorEntry;
        targetRec.actorHistory = [submitActorEntry];
        targetRec.note = upsertActorNoteSummary_(targetRec.note, targetRec);
        if (handoffStatus === "expert_pending" || rawV10Hint || paidOrderId || queueLane === "welcome_daily_slot") {
          targetRec.note = appendV10NoteTags_(targetRec.note, v10PlanTier, queueLane, paidOrderId);
        }
        if (reqChannelSearchId && String(targetRec.note || "").indexOf(reqChannelSearchId) === -1) {
          targetRec.note = (targetRec.note ? (targetRec.note + " ") : "") + "[검색ID:" + reqChannelSearchId + "]";
        }
        if (reqBrandName && reqBrandName !== targetRec.channelName && String(targetRec.note || "").indexOf(reqBrandName) === -1) {
          targetRec.note = (targetRec.note ? (targetRec.note + " ") : "") + "[브랜드:" + reqBrandName + "]";
        }
        if (handoffStatus === "expert_pending" && String(targetRec.note || "").indexOf("[전문가 맞춤 제작 의뢰 접수]") === -1) {
          targetRec.note = targetRec.note
            ? ("[전문가 맞춤 제작 의뢰 접수] " + targetRec.note)
            : "[전문가 맞춤 제작 의뢰 접수]";
        }

        var logSummary = (handoffStatus === "expert_pending" ? "[전문가 맞춤 제작 의뢰 접수] " : "") +
          "캠페인 JSON 저장 완료 (" + formatPlanDisplay_(userTier) + " · " + targetRec.role + " / 본인 누적 " + nextTotalUsed + "회 · 당월 " + nextMonthlyUsed + "회 / fileId:" + fileId + ")";
        targetRec.statusLog = appendLogEntry_(targetRec.statusLog, logSummary);

        var rowValuesOut = serializeControlRow_(targetRec, schema);
        if (fillEmptySlot) {
          writeRowNum = emptySlotRowNum;
        } else {
          writeRowNum = Math.max(headerRow + 1, sheet.getLastRow() + 1);
        }
        ensureSettingStatusValidationV64_(sheet, writeRowNum);
        sheet.getRange(writeRowNum, 1, 1, schema.colCount).setValues([rowValuesOut]);
        ensureRowDropdowns_(sheet, writeRowNum);
        enforceCompactControlTowerRow_(sheet, writeRowNum);

        // [V6.0.1] 카톡 닉네임 수집 시 동일 회원의 관제탑·캠페인접수이력 전체 행 자동 채움(Backfill)
        if (resolvedNick) {
          backfillMemberKakaoNicknameAcrossSheets_(ss, sheet, resolvedUid, resolvedPhone, resolvedNick);
        }

        // 관제탑 최신순·마스터->관리자 자동 정렬 + 양 시트 사용횟수 표기 동기화 + 활성 행 숨김 해제
        if (schema.isSimpleV5) {
          sortAndGroupControlTowerRows(sheet);
          var cAfterList = readAllControlRecords_(sheet, schema, "CONTROL").records;
          for (var wi = 0; wi < cAfterList.length; wi++) {
            if (cAfterList[wi].fileId === fileId) {
              writeRowNum = cAfterList[wi].rowNum;
              break;
            }
          }
          if (writeRowNum > headerRow && typeof sheet.showRows === "function" && isActiveWorkQueueStatus_(targetRec.settingStatus)) {
            try { sheet.showRows(writeRowNum, 1); } catch (eShowNew) {}
          }
          if (ss && ss.getSheetByName(SHEET_NAME_HISTORY)) {
            sortCampaignHistorySheet_(ss.getSheetByName(SHEET_NAME_HISTORY));
          }
        }

        // [V10.5.2] 회원·리드원장 동시 동기화 (진행단계·채널명 갱신 및 제출 완료된 설계 초안 정리)
        if (ss && (resolvedUid || isValidPhoneForMatch_(resolvedPhone))) {
          try {
            upsertMemberLedgerRow_(ss, {
              kakaoId: (resolvedUid && resolvedUid.indexOf("LEGACY_") !== 0) ? resolvedUid : "",
              phone: resolvedPhone,
              name: resolvedName,
              channelName: targetRec.channelName || resolvedChannelName,
              plan: userTier,
              stage: isFastTrackSubmit ? "유료의뢰" : targetRec.settingStatus,
              latestCampaignTitle: stripRedundantChannelPrefix_(finalAlertTitle || targetRec.campaignTitle || targetRec.brandName || targetRec.channelName, targetRec.channelName),
              latestFileId: fileId,
              nowShort: tsShort,
              removeDraftClientId: clientDraftId,
              removeDraftFileId: fileId
            }, { preserveHigherStage: false, forceChannelName: !!targetRec.channelName });
          } catch (eLedgerSub) {}
        }
      } catch (sheetErr) {
        Logger.log("[Sheet Log Warning] " + sheetErr);
      }
    }

    // 최종 양 시트(관제탑 + 캠페인접수이력) 기준 PRO 채널 합산 쿼터 반환
    var afterCombined = (sheet && schema) ? readCombinedControlAndHistoryRecords_(ss, sheet).combinedRecords : [];
    var usageAfter = computeCombinedUserAndChannelUsage_(afterCombined, currentMonth);
    var chUsageAfter = usageAfter.byChannel;
    var chBucketAfter = (userTier === TIER_PRO && resolvedChannelKey && chUsageAfter[resolvedChannelKey])
      ? chUsageAfter[resolvedChannelKey]
      : null;
    var postUserLookup = (sheet && (resolvedUid || resolvedPhone))
      ? findUserRowsAcrossSheets_(ss, sheet, headerRow, resolvedUid, resolvedPhone, currentMonth)
      : null;
    var finalTotalUsed = postUserLookup ? Math.max(nextTotalUsed, postUserLookup.maxTotalUsed) : nextTotalUsed;
    var finalMonthlyUsed = postUserLookup ? Math.max(nextMonthlyUsed, postUserLookup.latestMonthlyUsed) : nextMonthlyUsed;

    var postChannelCtx = {
      role: userRole,
      channelName: resolvedChannelName,
      channelKey: resolvedChannelKey,
      channelMonthlyUsed: chBucketAfter ? chBucketAfter.totalMonthlyUsed : finalMonthlyUsed,
      masterMonthlyUsed: chBucketAfter ? chBucketAfter.masterMonthlyUsed : (userRole === ROLE_MASTER ? finalMonthlyUsed : 0),
      adminMonthlyUsed: chBucketAfter ? chBucketAfter.adminMonthlyUsed : (userRole === ROLE_ADMIN ? finalMonthlyUsed : 0),
      memberCount: chBucketAfter ? chBucketAfter.memberCount : 1
    };

    updatedQuota = evaluateQuota_(userTier, finalTotalUsed, finalMonthlyUsed, currentMonth, currentMonth, postChannelCtx);
  } finally {
    if (locked && lock) {
      lock.releaseLock();
    }
  }

  // (4) 구글 챗 즉시 알림 (모든 신규 전문가 세팅 응모 welcome_daily_slot / fast_track 포함 전원 발송 · 사본 복제 시에만 오발송 차단 · 침묵형 회로 차단기 보호)
  var webhookResult = { ok: false, skipped: true };
  if (req.skipGoogleChatAlert !== true && !req.isCloneSubmit) {
    try {
      webhookResult = sendGoogleChatAlert_(partner, meta, fileName, savedFile.getId(), userTier, proposalUrl, writeRowNum, submitActorEntry, {
        channelName: resolvedChannelName,
        partnerName: reqPartnerName || resolvedChannelName,
        brandName: reqBrandName || resolvedChannelName,
        channelSearchId: reqChannelSearchId,
        applicantPhone: reqApplicantPhone || finalAlertPhone,
        ownerName: ownerName,
        phone: finalAlertPhone,
        planDisplay: formatPlanDisplay_(userTier),
        campaignTitle: finalAlertTitle || reqBrandName || resolvedChannelName,
        handoffStatus: handoffStatus,
        v10PlanTier: v10PlanTier,
        queueLane: queueLane,
        paidOrderId: paidOrderId,
        clientDraftId: clientDraftId,
        coreContext: payload.campaign_core_context || meta.campaign_core_context || null
      });
    } catch (alertErr) {
      Logger.log("[submit_campaign GoogleChat Circuit Breaker] " + alertErr);
      webhookResult = { ok: false, error: String(alertErr) };
    }
  }

  return {
    ok: true,
    fileId: savedFile.getId(),
    fileName: fileName,
    driveUrl: driveUrl,
    proposalUrl: proposalUrl,
    createdAt: tsDisplay,
    tier: userTier,
    plan: formatPlanDisplay_(userTier),
    v10PlanTier: v10PlanTier,
    queueLane: queueLane,
    paidOrderId: paidOrderId,
    dailySlot: dailySlotResult || getDailyFreeConciergeSlotStatus_(),
    role: userRole,
    partnerName: reqPartnerName || resolvedChannelName,
    channelName: resolvedChannelName,
    brandName: reqBrandName || resolvedChannelName,
    channelSearchId: reqChannelSearchId,
    settingStatus: finalSettingStatus,
    handoff_status: handoffStatus,
    webhookNotified: !!(webhookResult && webhookResult.ok),
    isPaid: isPaidTier_(userTier),
    quota: updatedQuota
  };
}

/* =========================================================================
 * [V10.3 과제 4] 토스페이먼츠 표준 결제 주문 준비 & 체리피커 방어 서버 검증
 *                (doPost action="prepare_payment_order")
 * ========================================================================= */
function handlePreparePaymentOrder_(body) {
  var req = body || {};
  var sku = cellToCleanString_(req.sku || req.productSku || "");
  var skuSpec = V103_PAYMENT_SKU_CATALOG[sku] || null;
  if (!skuSpec) {
    return {
      ok: false,
      errorCode: "INVALID_SKU",
      allowedSkus: Object.keys(V103_PAYMENT_SKU_CATALOG),
      message: "지원하지 않는 결제 상품(SKU)입니다."
    };
  }

  var authInfo = req.auth || {};
  var kakaoUserId = cellToCleanString_(req.kakao_user_id || req.kakaoId || authInfo.kakao_user_id || authInfo.kakaoId || "");
  var phone = normalizePhone_(req.phone || authInfo.phone || "");
  var customerName = cellToCleanString_(req.customerName || req.name || authInfo.name || "파트너님");
  var channelName = cellToCleanString_(req.channelName || req.channel_name || "");
  var rawToken = cellToCleanString_(req.userToken || authInfo.userToken || req.sessionToken || "");
  if (rawToken) {
    var decoded = verifyUserToken_(rawToken);
    if (decoded) {
      if (decoded.uid) kakaoUserId = String(decoded.uid);
      if (decoded.phone) phone = normalizePhone_(decoded.phone);
      if (decoded.name && (!customerName || customerName === "파트너님")) customerName = String(decoded.name);
    }
  }

  var lookup = null;
  try {
    if (kakaoUserId || phone) {
      var sheet = getOrInitControlSheet_();
      if (sheet) {
        var ss = (typeof sheet.getParent === "function") ? (sheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
        var headerRow = detectControlHeaderRow_(sheet);
        lookup = findUserRowsAcrossSheets_(ss, sheet, headerRow, kakaoUserId, phone, getCurrentYearMonth_());
      }
    }
  } catch (lkErr) {
    Logger.log("[prepare_payment_order lookup warn] " + lkErr);
  }

  var profileRec = (lookup && lookup.latestProfileRecord) ? lookup.latestProfileRecord : null;
  var reqV10Hint = cellToCleanString_(req.currentV10PlanTier || req.v10PlanTier || req.v10_plan_tier || req.currentTier || "");
  var reqSheetHint = cellToCleanString_(req.tier || req.plan || "");
  var isOp = isAdminOperator_({ kakaoId: kakaoUserId }, lookup) || isAdminPlanLabel_(reqSheetHint) || reqV10Hint.toLowerCase() === "operator";

  var currentV10Tier = "general";
  if (isOp) {
    currentV10Tier = "operator";
  } else if (profileRec && profileRec.v10PlanTier) {
    currentV10Tier = normalizeV10PlanTier_(profileRec.v10PlanTier, lookup ? lookup.bestTier : reqSheetHint, false);
  } else if (reqV10Hint) {
    currentV10Tier = normalizeV10PlanTier_(reqV10Hint, lookup ? lookup.bestTier : reqSheetHint, false);
  } else if (lookup && lookup.hasAnyHistoryOrControl) {
    currentV10Tier = normalizeV10PlanTier_("", lookup.bestTier, false);
  } else {
    currentV10Tier = normalizeV10PlanTier_("", reqSheetHint, false);
  }

  // 체리피커 방어 서버단 하드 가드: 연간 멤버십 미보유자(일반 / 월간 멤버십)의 59,000원 단독 결제 원천 차단
  if (skuSpec.requiresAnnualMembership && currentV10Tier !== "membership_annual" && currentV10Tier !== "operator") {
    return {
      ok: false,
      errorCode: "ANNUAL_MEMBERSHIP_REQUIRED",
      requestedSku: sku,
      currentV10PlanTier: currentV10Tier,
      allowedSkus: ["concierge_single_general", "annual_plus_concierge_bundle"],
      message: "59,000원 추가 세팅 특혜는 연간 멤버십 보유 파트너 전용입니다. 일반/월간 회원은 단건 정가(149,000원) 또는 연간 멤버십+추가 세팅 패키지(349,000원)를 선택해 주세요."
    };
  }

  var nowMs = new Date().getTime();
  var randPart = Math.floor(100000 + Math.random() * 900000);
  var orderId = "GMT_ORD_" + nowMs + "_" + randPart;
  var createdAt = getNowDisplay_();
  var orderRec = {
    orderId: orderId,
    sku: sku,
    amount: skuSpec.amount,
    orderName: skuSpec.orderName,
    grantsTier: skuSpec.grantsTier || "",
    currentV10PlanTier: currentV10Tier,
    kakaoUserId: kakaoUserId,
    phone: phone,
    customerName: customerName,
    channelName: channelName,
    createdAt: createdAt
  };
  saveV103PaymentOrderRecord_(orderRec);

  var chatRes = { ok: false };
  try {
    var chatMsg =
      "[💳 멤버십/패스트트랙 신청 접수]\n" +
      "- 주문번호: " + orderId + "\n" +
      "- 상품명: " + skuSpec.orderName + " (" + sku + ")\n" +
      "- 결제금액: " + Number(skuSpec.amount).toLocaleString() + "원\n" +
      "- 신청자: " + customerName + (phone ? (" (" + phone + ")") : "") + "\n" +
      "- 채널명: " + (channelName || "-") + "\n" +
      "- 기존 등급: " + currentV10Tier + "\n" +
      "- 접수시각: " + createdAt;
    chatRes = postGoogleChatWebhook_(chatMsg, -1);
  } catch (chatErr) {
    Logger.log("[prepare_payment_order GoogleChat Circuit Breaker] " + chatErr);
    chatRes = { ok: false };
  }

  return {
    ok: true,
    orderId: orderId,
    sku: sku,
    amount: skuSpec.amount,
    orderName: skuSpec.orderName,
    grantsTier: skuSpec.grantsTier || "",
    currentV10PlanTier: currentV10Tier,
    customerName: customerName,
    channelName: channelName,
    webhookNotified: !!(chatRes && chatRes.ok),
    createdAt: createdAt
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
  var confirmAtShort = formatDateKst_(new Date(), "yyyy-MM-dd HH:mm");
  var confirmActorEntry = null;
  var confirmCreatedBy = null;

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(10000);
  if (locked === false) {
    return buildServerBusyResponse_();
  }
  try {
    var sheet = getOrInitControlSheet_();
    if (!sheet) {
      return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
    }

    var headerRow = detectControlHeaderRow_(sheet);
    var schema = getControlSchema_(sheet, headerRow);
    var loaded = readAllControlRecords_(sheet, schema);
    var ssConf = (typeof sheet.getParent === "function") ? (sheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
    var combinedConf = readCombinedControlAndHistoryRecords_(ssConf, sheet);
    var confirmRoleDir = buildMemberRoleDirectory_(combinedConf.combinedRecords || loaded.records);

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
        rec.settingConfirmed = true;
        if (!rec.settingRequestedAt) rec.settingRequestedAt = confirmAtShort;
        rec.revisionMemo = storedMemo;
        rec.partnerRequest = storedMemo;
        var confActorKakaoId = cellToCleanString_(req.kakao_user_id || req.kakaoId || rec.kakaoId || "");
        var confActorPhone = normalizePhone_(req.phone || customerPhone || rec.phone || "");
        var confActorName = cellToCleanString_(req.actorName || req.name || customerName || rec.realName || "고객님");
        var confResolvedRole = resolveActorRoleFromDirectory_({
          actorKakaoId: confActorKakaoId,
          actorPhone: confActorPhone,
          actorName: confActorName,
          actorRole: req.role || rec.role,
          plan: rec.plan,
          isAdminOperator: rec.isAdminOperator
        }, confirmRoleDir, rec);
        confirmActorEntry = buildActorEntry_("confirm_proposal", {
          actorKakaoId: confActorKakaoId,
          actorPhone: confActorPhone,
          actorName: confActorName,
          actorNickname: cellToCleanString_(req.kakaoNickname || rec.kakaoNickname || ""),
          actorRole: confResolvedRole,
          plan: rec.plan
        }, { at: confirmAtShort, charged: 0, changedCount: 0 });
        if (!rec.createdBy && rec.realName) {
          rec.createdBy = buildActorEntry_("submit_campaign", {
            actorKakaoId: rec.kakaoId || "",
            actorPhone: rec.phone || "",
            actorName: rec.realName,
            actorNickname: rec.kakaoNickname || "",
            actorRole: resolveActorRoleFromDirectory_({
              actorKakaoId: rec.kakaoId || "",
              actorPhone: rec.phone || "",
              actorName: rec.realName,
              actorRole: rec.role,
              plan: rec.plan,
              isAdminOperator: rec.isAdminOperator
            }, confirmRoleDir, rec),
            plan: rec.plan
          }, { at: rec.originalCreatedAt || rec.createdAt || confirmAtShort, charged: 1, changedCount: 0 });
        }
        confirmCreatedBy = rec.createdBy;
        rec.settingRequestedBy = confirmActorEntry.actorName;
        recordActorAction_(rec, confirmActorEntry, confirmRoleDir);
        try {
          var cfFile = DriveApp.getFileById(fileId);
          if (cfFile) {
            var cfJson = JSON.parse(cfFile.getBlob().getDataAsString("UTF-8"));
            appendActorHistoryToCampaignJson_(cfJson, confirmActorEntry, rec);
            cfFile.setContent(JSON.stringify(cfJson, null, 2));
          }
        } catch (cfDriveErr) {}
        rec.statusLog = appendLogEntry_(
          rec.statusLog,
          "HUMAN_QA_READY 확정 접수 (" + selectedPlan + " / " + modeLabel + " · 확정자: " + formatActorBadgeText_(confirmActorEntry) + ")"
        );
        ensureSettingStatusValidationV64_(sheet, matchedRowNum);
        sheet.getRange(matchedRowNum, 1, 1, schema.colCount).setValues([serializeControlRow_(rec, schema)]);
        enforceCompactControlTowerRow_(sheet, matchedRowNum);
        break;
      }
    }

    var matchedHistoryRowNum = -1;
    var historyOwnerUid = "";
    var hLoadedConfirm = readAllHistoryRecords_(getControlSpreadsheet_());
    var hSheet = hLoadedConfirm.sheet;
    var hSchemaConfirm = hLoadedConfirm.schema;
    if (hSheet && hSchemaConfirm && hLoadedConfirm.records.length > 0) {
      for (var hi = 0; hi < hLoadedConfirm.records.length; hi++) {
        var hRecC = hLoadedConfirm.records[hi];
        if (String(hRecC.fileId || "").trim() === fileId) {
          matchedHistoryRowNum = hRecC.rowNum;
          historyOwnerUid = String(hRecC.kakaoId || "").trim();
          if (matchedRowNum === -1) {
            customerName = String(hRecC.realName || "").trim() || customerName || "고객님";
            customerPhone = normalizePhone_(hRecC.phone || "") || customerPhone;
            customerIndustry = String(hRecC.industry || "").trim() || customerIndustry;
            currentTier = normalizeTier_(hRecC.plan);
            proposalUrl = String(hRecC.proposalUrl || "").trim() || proposalUrl;
            driveLink = String(hRecC.driveLink || "").trim() || driveLink;
          }
          hRecC.settingStatus = CONFIRM_REQUESTED;
          hRecC.revisionMemo = storedMemo;
          hRecC.partnerRequest = storedMemo;
          hRecC.statusLog = appendLogEntry_(
            hRecC.statusLog,
            "HUMAN_QA_READY 확정 접수 (" + selectedPlan + " / " + modeLabel + ")"
          );
          hSheet.getRange(matchedHistoryRowNum, 1, 1, hSchemaConfirm.colCount).setValues([serializeControlRow_(hRecC, hSchemaConfirm)]);
          enforceCompactControlTowerRow_(hSheet, matchedHistoryRowNum);
          sortCampaignHistorySheet_(hSheet);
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
    proposalUrl: buildPartnerEditUrl_(fileId),
    driveLink: driveLink,
    actorEntry: confirmActorEntry,
    createdBy: confirmCreatedBy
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

    return recordCircuitBreakerError_("WEBHOOK", "HTTP " + code + " " + res.getContentText("UTF-8").slice(0, 120), sheetRowForLog);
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

function sendGoogleChatAlert_(partner, meta, fileName, fileId, tier, proposalUrl, sheetRowForLog, actorEntryOpt, extraOpt) {
  try {
    var extra = (extraOpt && typeof extraOpt === "object") ? extraOpt : {};
    var channelName = String(extra.channelName || (meta && meta.brand_name) || (partner && partner.channel_name) || "").trim();
    var interviewBrand = String(extra.brandName || (meta && meta.brand_name) || (partner && partner.brand_name) || "").trim();
    var displayChannel = channelName || interviewBrand;
    var campaignTitle = String(extra.campaignTitle || (meta && meta.campaign_title) || interviewBrand || displayChannel || "맞춤 캠페인").trim();
    var ownerName = String(extra.ownerName || (actorEntryOpt && actorEntryOpt.actorName) || (partner && partner.owner_name) || "고객").trim();
    var phoneDisplay = String(extra.applicantPhone || extra.phone || (actorEntryOpt && actorEntryOpt.actorPhone) || (partner && partner.phone) || "").trim();
    var isFastTrackLane = (String(extra.queueLane || "").trim() === "fast_track") || !!extra.paidOrderId || isOperatorTier_(tier) || (normalizeTier_(tier) === TIER_PRO && String(extra.queueLane || "").trim() !== "welcome_daily_slot");
    var dedupKey = cellToCleanString_(extra.clientDraftId || fileId || "");
    return send1LineSubmitAlert_(ownerName, phoneDisplay, displayChannel, campaignTitle, isFastTrackLane, dedupKey, sheetRowForLog || -1);
  } catch (chatErr) {
    Logger.log("[sendGoogleChatAlert_ Circuit Breaker] " + chatErr);
    return { ok: false };
  }
}

function sendHumanQaReadyAlert_(info) {
  try {
    var d = info || {};
    var ownerName = String((d.actorEntry && d.actorEntry.actorName) || d.customerName || "고객").trim();
    var phoneDisplay = String(d.customerPhone || (d.actorEntry && d.actorEntry.actorPhone) || "").trim();
    var chName = String(d.channelName || d.industry || "").trim();
    var titleText = String(d.campaignTitle || d.industry || chName || "맞춤 캠페인").trim();
    var isPaid = isPaidTier_(d.currentTier);
    var dedupKey = d.fileId ? ("CONFIRM::" + d.fileId) : "";
    return send1LineSubmitAlert_(ownerName, phoneDisplay, chName, titleText, isPaid, dedupKey, d.sheetRow || -1);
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
      rowNumber = prependRowBelowHeaderFast_(rSheet, rowValues, REPORT_HEADERS_V25.length);
      sheetSaved = (rowNumber > 0);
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
 * 8. Gemini API 프록시 (gemini-3.8-flash 기본 + 실시간 /v1beta/models 다중 폴백 & 캐시)
 * ========================================================================= */
function fetchAvailableGeminiModels_(apiKey) {
  var url = "https://generativelanguage.googleapis.com/v1beta/models?key=" + encodeURIComponent(apiKey);
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) {
    return [DEFAULT_GEMINI_MODEL];
  }
  var data = JSON.parse(res.getContentText("UTF-8"));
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
    var text = res.getContentText("UTF-8");
    // 일부 모델에서 thinkingConfig 또는 responseMimeType 미지원(400) 시 옵션 제거 후 1회 재시도
    if (code === 400 && (curMime || curThinking !== null)) {
      if (/thinking|budget/i.test(text)) curThinking = null;
      if (/responseMimeType|mime/i.test(text)) curMime = "";
      res = invokeGeminiEndpoint_(apiKey, modelName, promptText, systemPrompt, temperature, resolvedMaxTokens, curMime, curThinking);
      code = res.getResponseCode();
      text = res.getContentText("UTF-8");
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
      var listJson = JSON.parse(listRes.getContentText("UTF-8") || "{}");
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
    try { rawTxt = resObj.getContentText("UTF-8") || ""; } catch (e0) {}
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
            var dG = JSON.parse(resG.getContentText("UTF-8") || "{}");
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
          var dI = JSON.parse(resI.getContentText("UTF-8") || "{}");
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
        var ssChat = (typeof sheet.getParent === "function") ? (sheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
        var hRow = detectControlHeaderRow_(sheet);
        var lookup = findUserRowsAcrossSheets_(ssChat, sheet, hRow, userId, decoded.phone || "");
        if (lookup && lookup.hasAnyHistoryOrControl) {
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

    // 감사 로그 시트 기록 (best-effort · V5.5 최신 일시 최상단 내림차순 유지)
    try {
      var bSheet = getOrCreateBillingSheet_();
      if (bSheet) {
        var newBillingRow = [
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
        ];
        prependRowBelowHeaderFast_(bSheet, newBillingRow, BILLING_HEADERS_V45.length);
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

/* =========================================================================
 * 10. [V6.0] 파트너 셀프 수정 루프 & 조종석 클라우드 동기화 엔진
 *     - save_cockpit_final      : 조종석 최종본 드라이브 덮어쓰기 + _SYS_META.cloudSavedAt 기록
 *     - list_partner_campaigns  : 양 시트 메타 고속 조회(드라이브 파일 열람 0건) + 월별 필터 + 10건 페이지네이션 + PRO 팀 공유 / 공백 채널 격리
 *     - get_partner_campaign    : 소유권 / 동일 PRO 채널 권한 검증 + 드라이브 JSON + 무료 수정 정책 반환
 *     - submit_partner_revision : 7일 이내 1회 무료 차감 엔진 + 알림톡 고정영역 서버 잠금 + diff 기록 + 이력->관제탑 최상단 '수정요청' 자동 복귀
 *     - clone_partner_campaign  : 과거 캠페인 원클릭 복제 -> 신규 fileId 생성 + 1회 차감
 * ========================================================================= */
function verifyCockpitAdminAuth_(req) {
  var body = req || {};
  var configuredKey = getProp_("ADMIN_API_KEY", "") || getProp_("COCKPIT_ADMIN_KEY", "");
  if (configuredKey) {
    var provided = String(body.adminKey || body.adminSecret || body.apiKey || "").trim();
    if (provided && provided === configuredKey) {
      return { ok: true, mode: "ADMIN_KEY" };
    }
    if (isLocalOrAdminBypass_(body)) {
      return { ok: true, mode: "ADMIN_BYPASS" };
    }
    return { ok: false, error: "조종석 관리자 인증 키(adminKey)가 일치하지 않습니다." };
  }
  if (isLocalOrAdminBypass_(body)) {
    return { ok: true, mode: "ADMIN_BYPASS" };
  }
  if (body.userToken) {
    var dec = verifyUserToken_(body.userToken);
    if (dec && dec.uid === "ADMIN_LOCAL_TEST") {
      return { ok: true, mode: "ADMIN_TOKEN" };
    }
    return { ok: false, error: "파트너 일반 토큰으로는 조종석 최종본 덮어쓰기를 호출할 수 없습니다." };
  }
  if (body.cockpitAuth === true || String(body.source || "").toUpperCase() === "COCKPIT") {
    return { ok: true, mode: "COCKPIT_SESSION" };
  }
  return { ok: false, error: "조종석 관리자 인증이 필요합니다." };
}

function resolvePartnerCallerAuth_(req) {
  var body = req || {};
  if (isLocalOrAdminBypass_(body)) {
    var aUid = String(body.kakao_user_id || body.kakaoUserId || "ADMIN_LOCAL_TEST").trim() || "ADMIN_LOCAL_TEST";
    var aName = String(body.name || "관리자(로컬테스트)").trim();
    var aPhone = normalizePhone_(body.phone || "01000000000");
    var aNick = sanitizeCorruptedText_(body.kakaoNickname || body.kakao_nickname || aName);
    return {
      ok: true,
      isAdminBypass: true,
      kakaoId: aUid,
      name: aName,
      phone: aPhone,
      kakaoNickname: aNick
    };
  }
  if (body.userToken) {
    var dec = verifyUserToken_(body.userToken);
    if (!dec || !dec.uid) {
      return { ok: false, code: "INVALID_TOKEN", error: "세션 토큰이 유효하지 않습니다. 카카오로 다시 로그인해 주세요." };
    }
    var tokenIsAdmin = (String(dec.uid) === "ADMIN_LOCAL_TEST");
    var tokenNormPhone = normalizePhone_(dec.phone || "");
    if (!tokenIsAdmin && !isValidPhoneForMatch_(tokenNormPhone)) {
      return buildPhoneRequiredBlockedResponse_();
    }
    return {
      ok: true,
      isAdminBypass: tokenIsAdmin,
      kakaoId: String(dec.uid),
      name: sanitizeCorruptedText_(dec.name || "") || "파트너님",
      phone: tokenNormPhone,
      kakaoNickname: sanitizeCorruptedText_(dec.nick || "")
    };
  }
  if (body.accessToken) {
    var p = fetchKakaoProfileByAccessToken_(body.accessToken);
    var accNormPhone = normalizePhone_(p.phone || "");
    if (!isValidPhoneForMatch_(accNormPhone)) {
      return buildPhoneRequiredBlockedResponse_();
    }
    return {
      ok: true,
      isAdminBypass: false,
      kakaoId: String(p.kakao_user_id || ""),
      name: sanitizeCorruptedText_(p.name || "") || "파트너님",
      phone: accNormPhone,
      kakaoNickname: sanitizeCorruptedText_(p.kakaoNickname || "")
    };
  }
  return { ok: false, code: "AUTH_REQUIRED", error: "카카오 로그인 인증(userToken)이 필요합니다." };
}

function parseKstTimestampMsV6_(raw) {
  if (raw === null || raw === undefined || raw === "") return 0;
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (isValidDateObject_(raw)) return raw.getTime();
  var s = String(raw).trim();
  if (!s) return 0;
  var m = s.match(/^(\d{4})[-\/\.]\s*(\d{1,2})[-\/\.]\s*(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (m) {
    var utcMs = Date.UTC(
      parseInt(m[1], 10),
      parseInt(m[2], 10) - 1,
      parseInt(m[3], 10),
      m[4] ? parseInt(m[4], 10) : 0,
      m[5] ? parseInt(m[5], 10) : 0,
      m[6] ? parseInt(m[6], 10) : 0
    ) - (9 * 60 * 60 * 1000);
    return Number.isFinite(utcMs) ? utcMs : 0;
  }
  return safeTimestampMs_(s);
}

function evaluatePartnerRevisionPolicy_(rec, nowMsOpt) {
  var r = rec || {};
  var rawMeta = (r.rawMeta && typeof r.rawMeta === "object") ? r.rawMeta : {};
  var settingStatus = cellToCleanString_(r.settingStatus || r.confirmStatus || "");
  var completedAtStr = cellToCleanString_(r.completedAt || rawMeta.completedAt || "");
  var completedAtMs = (typeof r.completedAtMs === "number" && Number.isFinite(r.completedAtMs) && r.completedAtMs > 0)
    ? r.completedAtMs
    : parseKstTimestampMsV6_(completedAtStr);
  var isCompleted = !!(settingStatus === CONFIRM_DONE || completedAtStr || completedAtMs > 0);
  var settingConfirmed = !!(r.settingConfirmed === true || rawMeta.settingConfirmed === true);
  var settingRequestedAt = cellToCleanString_(r.settingRequestedAt || rawMeta.settingRequestedAt || "");
  var isPostSettingRequest = !!(isCompleted || settingConfirmed);

  var draftEditCount = (typeof r.draftEditCount === "number" && Number.isFinite(r.draftEditCount))
    ? Math.max(0, Math.floor(r.draftEditCount))
    : ((typeof rawMeta.draftEditCount === "number" && Number.isFinite(rawMeta.draftEditCount)) ? Math.max(0, Math.floor(rawMeta.draftEditCount)) : 0);
  var postCount = (typeof r.postCompleteEditCount === "number" && Number.isFinite(r.postCompleteEditCount))
    ? Math.max(0, Math.floor(r.postCompleteEditCount))
    : 0;

  var freeLimit = DRAFT_FREE_EDIT_LIMIT;
  var freeRemaining = isPostSettingRequest ? 0 : Math.max(0, freeLimit - draftEditCount);

  if (!isPostSettingRequest && draftEditCount < freeLimit) {
    return {
      phase: "DRAFT_FREE",
      isPostSettingRequest: false,
      isCompleted: false,
      settingConfirmed: false,
      settingRequestedAt: "",
      creditCost: 0,
      freeEditEligible: true,
      consumesFreeSlot: true,
      consumesDraftFreeSlot: true,
      draftEditCount: draftEditCount,
      freeDraftEditsLimit: freeLimit,
      freeDraftEditsRemaining: freeRemaining,
      postCompleteEditCount: postCount,
      completedAt: "",
      reason: "DRAFT_FREE_EDIT",
      badgeText: "무료 수정 " + freeRemaining + "회 남음",
      bannerText: "시안 검토 단계 · 무료 수정 " + freeLimit + "회 중 " + freeRemaining + "회 남음"
    };
  }

  if (!isPostSettingRequest) {
    return {
      phase: "DRAFT_PAID",
      isPostSettingRequest: false,
      isCompleted: false,
      settingConfirmed: false,
      settingRequestedAt: "",
      creditCost: 1,
      freeEditEligible: false,
      consumesFreeSlot: false,
      consumesDraftFreeSlot: false,
      draftEditCount: draftEditCount,
      freeDraftEditsLimit: freeLimit,
      freeDraftEditsRemaining: 0,
      postCompleteEditCount: postCount,
      completedAt: "",
      reason: "DRAFT_FREE_EXHAUSTED",
      badgeText: "무료 " + freeLimit + "회 소진 · 수정 시 1회 차감",
      bannerText: "시안 무료 수정(" + freeLimit + "회) 소진 · 추가 수정 시 월 이용횟수 1회 차감"
    };
  }

  return {
    phase: isCompleted ? "POST_COMPLETE_PAID" : "POST_SETTING_PAID",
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
    reason: isCompleted ? "POST_COMPLETE_PAID" : "POST_SETTING_REQUEST_PAID",
    badgeText: "수정 시 1회 차감",
    bannerText: "세팅 요청 확정됨 · 내용 수정 시 월 이용횟수 1회 차감"
  };
}

function canPartnerAccessCampaignRecord_(callerProfile, rec) {
  if (!callerProfile || !rec) return false;
  if (callerProfile.isAdminBypass) return true;

  var cUid = cellToCleanString_(callerProfile.kakaoId);
  var cPhone = normalizePhone_(callerProfile.phone || "");
  var cPhoneValid = isValidPhoneForMatch_(cPhone);

  var rUid = cellToCleanString_(rec.kakaoId);
  var rPhone = normalizePhone_(rec.phone || "");
  var isOwner = (cUid !== "" && rUid !== "" && cUid === rUid) ||
    (cPhoneValid && isValidPhoneForMatch_(rPhone) && cPhone === rPhone);
  if (isOwner) return true;

  // PRO / 운영자 동일 채널 팀 공유: 양쪽 모두 PRO 또는 운영자 플랜이고 채널명(channelKey)이 비어 있지 않은 동일 채널인 경우만 공유 허용
  var callerTier = normalizeTier_(callerProfile.tier);
  var recTier = normalizeTier_(rec.plan);
  var callerCk = normalizeChannelKey_(callerProfile.channelName, callerProfile.channelId);
  var recCk = normalizeChannelKey_(rec.channelName, rec.channelId);
  var recPartnerCk = rec.partnerName ? normalizeChannelKey_(rec.partnerName, "") : "";
  if (isChannelSharedTier_(callerTier) && isChannelSharedTier_(recTier) &&
      !isUnassignedChannelKey_(callerCk) &&
      ((!isUnassignedChannelKey_(recCk) && isSameChannel_(callerCk, callerProfile.channelId, recCk, rec.channelId)) ||
       (!isUnassignedChannelKey_(recPartnerCk) && isSameChannel_(callerCk, callerProfile.channelId, recPartnerCk, "")))) {
    return true;
  }

  return false;
}

function findCampaignRecordByFileId_(ss, controlSheet, fileId) {
  var fid = cellToCleanString_(fileId);
  if (!fid) return null;
  var combined = readCombinedControlAndHistoryRecords_(ss, controlSheet);
  for (var i = 0; i < combined.controlRecords.length; i++) {
    if (cellToCleanString_(combined.controlRecords[i].fileId) === fid) {
      return {
        source: "CONTROL",
        sheet: combined.controlSheet,
        schema: combined.controlSchema,
        record: combined.controlRecords[i],
        combined: combined
      };
    }
  }
  for (var j = 0; j < combined.historyRecords.length; j++) {
    if (cellToCleanString_(combined.historyRecords[j].fileId) === fid) {
      return {
        source: "HISTORY",
        sheet: combined.historySheet,
        schema: combined.historySchema,
        record: combined.historyRecords[j],
        combined: combined
      };
    }
  }
  return null;
}

function resolveCallerContextFromSheets_(ss, controlSheet, callerAuth, currentMonth) {
  var headerRow = controlSheet ? detectControlHeaderRow_(controlSheet) : 4;
  var lookup = (controlSheet && (callerAuth.kakaoId || callerAuth.phone))
    ? findUserRowsAcrossSheets_(ss, controlSheet, headerRow, callerAuth.kakaoId, callerAuth.phone, currentMonth)
    : null;
  var ledgerMatch = (ss && (callerAuth.kakaoId || callerAuth.phone))
    ? findMemberLedgerRow_(ss, callerAuth.kakaoId, callerAuth.phone)
    : null;
  var ledgerRec = ledgerMatch ? ledgerMatch.record : null;
  var profileRec = (lookup && lookup.latestProfileRecord) ? lookup.latestProfileRecord : null;
  var isAdminOp = isAdminOperator_(callerAuth, lookup) || !!(ledgerRec && (ledgerRec.isAdminOperator || ledgerRec.plan === TIER_OPERATOR));
  var tier = callerAuth.isAdminBypass
    ? TIER_PRO
    : (isAdminOp
      ? TIER_OPERATOR
      : ((ledgerRec && ledgerRec.rawPlan)
        ? ledgerRec.plan
        : (lookup && lookup.hasAnyHistoryOrControl ? lookup.bestTier : TIER_LEAD)));
  var role = profileRec ? normalizeRole_(profileRec.role, tier) : ROLE_MASTER;
  var channelName = (profileRec && cellToCleanString_(profileRec.channelName)) || (ledgerRec && cellToCleanString_(ledgerRec.channelName)) || "";
  var channelId = profileRec ? cellToCleanString_(profileRec.channelId) : "";
  var channelKey = normalizeChannelKey_(channelName, channelId);
  if (isUnassignedChannelKey_(channelKey)) channelKey = "";

  var usageState = (lookup && lookup.usageState)
    ? lookup.usageState
    : computeCombinedUserAndChannelUsage_(lookup ? lookup.combinedRecords : [], currentMonth);
  var chBucket = (tier === TIER_PRO && channelKey && usageState.byChannel[channelKey])
    ? usageState.byChannel[channelKey]
    : null;
  var totalUsed = lookup ? lookup.maxTotalUsed : 0;
  var monthlyUsed = lookup ? lookup.latestMonthlyUsed : 0;
  var lastMonth = lookup ? lookup.latestLastMonth : currentMonth;
  var chCtx = {
    role: role,
    channelName: channelName,
    channelKey: channelKey,
    channelMonthlyUsed: chBucket ? chBucket.totalMonthlyUsed : monthlyUsed,
    masterMonthlyUsed: chBucket ? chBucket.masterMonthlyUsed : (role === ROLE_MASTER ? monthlyUsed : 0),
    adminMonthlyUsed: chBucket ? chBucket.adminMonthlyUsed : (role === ROLE_ADMIN ? monthlyUsed : 0),
    memberCount: chBucket ? chBucket.memberCount : 1
  };
  var quota = callerAuth.isAdminBypass
    ? {
        tier: TIER_PRO, role: ROLE_MASTER, channelName: channelName, channelKey: channelKey,
        isChannelShared: false, quotaType: "MONTHLY", limit: 999, used: 0, remaining: 999,
        allowed: true, totalUsed: totalUsed, monthlyUsed: 0, personalUsed: 0, channelUsed: 0,
        masterUsed: 0, adminUsed: 0, currentMonth: currentMonth, message: "관리자 프리패스"
      }
    : evaluateQuota_(tier, totalUsed, monthlyUsed, lastMonth, currentMonth, chCtx);

  return {
    isAdminBypass: !!callerAuth.isAdminBypass,
    isAdmin: isAdminOp,
    kakaoId: callerAuth.kakaoId,
    name: (profileRec && profileRec.realName) || callerAuth.name || "파트너님",
    kakaoNickname: (profileRec && profileRec.kakaoNickname) || callerAuth.kakaoNickname || "",
    phone: normalizePhone_((profileRec && profileRec.phone) || callerAuth.phone || ""),
    tier: tier,
    role: role,
    channelName: channelName,
    channelId: channelId,
    channelKey: channelKey,
    quota: quota,
    lookup: lookup
  };
}

/**
 * [V7.0] 운영자 읽기·체험 모드(adminPreview)에서 대상 캠페인 소유 파트너의 실제 등급·쿼터·표시 정보 계산
 */
function resolveRecordOwnerContextForPreview_(ss, controlSheet, rec, currentMonth, preloadedCombinedOpt) {
  var r = rec || {};
  var headerRow = controlSheet ? detectControlHeaderRow_(controlSheet) : 4;
  var ownerUid = cellToCleanString_(r.kakaoId);
  var ownerPhone = normalizePhone_(r.phone || "");
  var preOpt = null;
  if (preloadedCombinedOpt && preloadedCombinedOpt.controlRecords) {
    preOpt = {
      cLoaded: {
        schema: preloadedCombinedOpt.controlSchema || (controlSheet ? getControlSchema_(controlSheet, headerRow) : null),
        records: preloadedCombinedOpt.controlRecords || [],
        rawValues: []
      },
      hLoaded: {
        sheet: preloadedCombinedOpt.historySheet || null,
        schema: preloadedCombinedOpt.historySchema || null,
        records: preloadedCombinedOpt.historyRecords || [],
        rawValues: []
      }
    };
  }
  var ownerLookup = (controlSheet && (ownerUid || isValidPhoneForMatch_(ownerPhone)))
    ? findUserRowsAcrossSheets_(ss, controlSheet, headerRow, ownerUid, ownerPhone, currentMonth, preOpt)
    : null;
  var ownerProfile = (ownerLookup && ownerLookup.latestProfileRecord) ? ownerLookup.latestProfileRecord : r;
  var ownerTier = (ownerLookup && ownerLookup.hasAnyHistoryOrControl)
    ? normalizeTier_(ownerLookup.bestTier)
    : normalizeTier_(r.plan);
  var ownerRole = normalizeRole_((ownerProfile && ownerProfile.role) || r.role, ownerTier);
  var ownerChannelName = cellToCleanString_((ownerProfile && ownerProfile.channelName) || r.channelName || "");
  var ownerChannelId = cellToCleanString_((ownerProfile && ownerProfile.channelId) || r.channelId || "");
  var ownerChannelKey = normalizeChannelKey_(ownerChannelName, ownerChannelId);
  if (isUnassignedChannelKey_(ownerChannelKey)) ownerChannelKey = "";

  var usageState = (ownerLookup && ownerLookup.usageState)
    ? ownerLookup.usageState
    : computeCombinedUserAndChannelUsage_(ownerLookup ? ownerLookup.combinedRecords : [r], currentMonth);
  var chBucket = (ownerTier === TIER_PRO && ownerChannelKey && usageState.byChannel[ownerChannelKey])
    ? usageState.byChannel[ownerChannelKey]
    : null;
  var totalUsed = ownerLookup ? ownerLookup.maxTotalUsed : Math.max(0, parseInt(r.personalTotalUsed, 10) || 0);
  var monthlyUsed = ownerLookup ? ownerLookup.latestMonthlyUsed : Math.max(0, parseInt(r.personalMonthlyUsed, 10) || 0);
  var lastMonth = ownerLookup ? ownerLookup.latestLastMonth : (normalizeYearMonth_(r.createdAt) || normalizeYearMonth_(r.activeMonth) || currentMonth);
  var chCtx = {
    role: ownerRole,
    channelName: ownerChannelName,
    channelKey: ownerChannelKey,
    channelMonthlyUsed: chBucket ? chBucket.totalMonthlyUsed : monthlyUsed,
    masterMonthlyUsed: chBucket ? chBucket.masterMonthlyUsed : (ownerRole === ROLE_MASTER ? monthlyUsed : 0),
    adminMonthlyUsed: chBucket ? chBucket.adminMonthlyUsed : (ownerRole === ROLE_ADMIN ? monthlyUsed : 0),
    memberCount: chBucket ? chBucket.memberCount : 1
  };
  var ownerQuota = evaluateQuota_(ownerTier, totalUsed, monthlyUsed, lastMonth, currentMonth, chCtx);
  var partnerName = cellToCleanString_(r.realName || r.kakaoNickname || (ownerProfile && ownerProfile.realName) || (ownerProfile && ownerProfile.kakaoNickname) || "파트너");

  return {
    tier: ownerTier,
    role: ownerRole,
    channelName: ownerChannelName,
    quota: ownerQuota,
    ownerDisplay: {
      partnerName: partnerName,
      channelName: ownerChannelName,
      tier: ownerTier
    }
  };
}

function mapDisplayStatusForPartner_(settingStatus, sourceSheet, settingConfirmedOpt) {
  var st = cellToCleanString_(settingStatus);
  if (st === CONFIRM_DONE || sourceSheet === "HISTORY") return "세팅완료";
  if (st === CONFIRM_REVISION_REQUESTED) return "수정요청";
  if (st === CONFIRM_DRAFT_REVISION) return "시안수정요청";
  if (st === CONFIRM_REQUESTED && settingConfirmedOpt === true) return "세팅요청";
  if (st === CONFIRM_DRAFT_REVIEW) return "시안검토중";
  return "시안검토중";
}

function fingerprintMediaServer_(val) {
  if (!val) return "";
  var s = String(val).trim();
  if (!s) return "";
  if (s.length <= 80) return s;
  var h = 5381;
  var step = s.length > 2048 ? Math.floor(s.length / 512) : 1;
  for (var i = 0; i < s.length; i += step) {
    h = (((h << 5) + h) ^ s.charCodeAt(i)) >>> 0;
  }
  var mid = Math.floor(s.length / 2);
  return "IMG:" + s.length + ":" + h.toString(16) + ":" + s.slice(0, 24) + ":" + s.slice(mid, mid + 16) + ":" + s.slice(-24);
}

function extractMediaSlotFingerprintServer_(slotObj) {
  var o = (slotObj && typeof slotObj === "object") ? slotObj : {};
  var rawImg = o.visual_image || o.visual_url || o.drive_url || o.url || o.fileId || o.file_id || "";
  var imgFp = fingerprintMediaServer_(rawImg);
  var pu = (o.partnerUploaded === true || o.visual_source === "partner_upload") ? "PU1" : "PU0";
  if (!imgFp && pu === "PU0") return "";
  return imgFp + "|" + pu;
}

function formatPartnerDiffLabelServer_(path) {
  var p = String(path || "").trim();
  if (!p) return "";
  if (p === "photos.thumb") return "썸네일 사진";
  if (p === "photos.block1") return "1단 사진";
  if (p === "photos.block3") return "3단 사진";
  if (p === "photos.block4") return "4단 사진";
  if (p === "memo.partnerRevisionMemo") return "추가 요청 메모";
  if (p === "landing.admin_title") return "타이틀";
  if (p === "landing.description") return "설명문구";
  if (p === "landing.apply_btn_text") return "신청 버튼명";
  if (p.indexOf("landing.thumb_") === 0) return "썸네일 문구";
  if (p === "landing.block1.tag") return "1단 배지";
  if (p === "landing.block1.title") return "1단 제목";
  if (p === "landing.block1.subtitle") return "1단 부제";
  if (p.indexOf("landing.block1.") === 0) return "1단 문구";
  if (p === "landing.block2.title") return "2단 제목";
  if (p.indexOf("landing.block2.") === 0) return "2단 문구";
  if (p === "landing.block3.title") return "3단 제목";
  if (p.indexOf("landing.block3.") === 0) return "3단 문구";
  if (p === "landing.block4.title") return "4단 제목";
  if (p.indexOf("landing.block4.") === 0) return "4단 소개";
  if (p.indexOf("landing.block5.") === 0) return "5단 안내";
  if (p.indexOf("form.") === 0) return "신청질문";
  if (p.indexOf("alimtalk.tab3") === 0) return "첫 알림톡";
  if (p.indexOf("alimtalk.tab4") === 0) return "며칠뒤 알림톡";
  if (p.indexOf("alimtalk.tab5") === 0) return "날짜지정 알림톡";
  return p;
}

function formatPartnerDiffSummaryServer_(changedPaths) {
  var list = Array.isArray(changedPaths) ? changedPaths : [];
  var labels = [];
  var seen = {};
  for (var i = 0; i < list.length; i++) {
    var lbl = formatPartnerDiffLabelServer_(list[i]);
    if (lbl && !seen[lbl]) {
      seen[lbl] = true;
      labels.push(lbl);
    }
  }
  if (!labels.length) return "";
  if (labels.length <= 4) return labels.join(", ");
  return labels.slice(0, 4).join(", ") + " 외 " + (labels.length - 4) + "건";
}

function sanitizeBannedTermServer_(text) {
  var bannedRe = new RegExp("\\uB274\\uC2A4\\uB808\\uD130", "gi");
  return String(text === null || text === undefined ? "" : text).replace(bannedRe, "정기 소식");
}

function buildEditableSnapshotServer_(campaignJson) {
  var d = (campaignJson && typeof campaignJson === "object") ? campaignJson : {};
  var t1 = d.tab1_basic_settings || {};
  var t1L = d.tab1_landing || {};
  var thumb = t1.thumbnail_500x280 || {};
  var t2 = d.tab2_landing_content || {};
  var blocks = Array.isArray(t2.blocks_1000px) ? t2.blocks_1000px : (Array.isArray(t2.blocks) ? t2.blocks : []);
  function getBlk_(step) {
    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i] && Number(blocks[i].step) === step) return blocks[i];
    }
    return blocks[step - 1] || {};
  }
  var b1 = getBlk_(1);
  var b2 = getBlk_(2);
  var b3 = getBlk_(3);
  var b4 = getBlk_(4);
  var b5 = getBlk_(5);
  var prof = (b4.profile && typeof b4.profile === "object") ? b4.profile : {};
  var t3 = d.tab3_application_form || d.tab2_application_form || {};
  var qs = Array.isArray(t3.questions) ? t3.questions : [];
  var map = {};

  map["landing.admin_title"] = cellToCleanString_(t1L.admin_title || t1.title_30chars || "");
  map["landing.description"] = cellToCleanString_(t1.description || "");
  map["landing.apply_btn_text"] = cellToCleanString_(t1.apply_btn_text || "");
  map["landing.thumb_badge"] = cellToCleanString_(thumb.badge || "");
  map["landing.thumb_headline"] = cellToCleanString_(thumb.headline || "");
  map["landing.thumb_subtext"] = cellToCleanString_(thumb.subtext || "");

  map["landing.block1.tag"] = cellToCleanString_(b1.tag || "");
  map["landing.block1.title"] = cellToCleanString_(b1.title || "");
  map["landing.block1.subtitle"] = cellToCleanString_(b1.subtitle || "");
  map["landing.block1.spec_1"] = cellToCleanString_(b1.spec_1 || "");
  map["landing.block1.spec_2"] = cellToCleanString_(b1.spec_2 || "");
  map["landing.block1.spec_3"] = cellToCleanString_(b1.spec_3 || "");

  map["landing.block2.title"] = cellToCleanString_(b2.title || "");
  var b2Items = Array.isArray(b2.items) ? b2.items : [];
  for (var i2 = 0; i2 < b2Items.length; i2++) {
    var it2 = b2Items[i2];
    var it2Val = (it2 && typeof it2 === "object") ? (it2.text || it2.title || it2.head || "") : it2;
    map["landing.block2.items[" + i2 + "]"] = cellToCleanString_(it2Val);
  }
  map["landing.block2.lead"] = cellToCleanString_(b2.lead || "");
  map["landing.block2.bottom_quote"] = cellToCleanString_(b2.bottom_quote || "");

  map["landing.block3.title"] = cellToCleanString_(b3.title || "");
  var b3Points = Array.isArray(b3.points) ? b3.points : [];
  for (var i3 = 0; i3 < b3Points.length; i3++) {
    var pt3 = b3Points[i3];
    var pt3Val = (pt3 && typeof pt3 === "object") ? (pt3.text || pt3.title || pt3.desc || "") : pt3;
    map["landing.block3.points[" + i3 + "]"] = cellToCleanString_(pt3Val);
  }

  map["landing.block4.title"] = cellToCleanString_(b4.title || "");
  map["landing.block4.profile_name"] = cellToCleanString_(prof.name || "");
  map["landing.block4.profile_role"] = cellToCleanString_(prof.role || "");
  map["landing.block4.profile_bio"] = cellToCleanString_(prof.bio || "");
  map["landing.block4.profile_quote"] = cellToCleanString_(prof.quote || "");
  var s4ProfSrv = (d.tab1_landing && d.tab1_landing.section4_trust && d.tab1_landing.section4_trust.profile && typeof d.tab1_landing.section4_trust.profile === "object")
    ? d.tab1_landing.section4_trust.profile
    : {};
  var pBadges = (Array.isArray(prof.badges) && prof.badges.length > 0)
    ? prof.badges
    : ((Array.isArray(b4.profile_badges) && b4.profile_badges.length > 0)
      ? b4.profile_badges
      : (Array.isArray(s4ProfSrv.badges) ? s4ProfSrv.badges : []));
  for (var ib = 0; ib < pBadges.length; ib++) {
    map["landing.block4.profile_badges[" + ib + "]"] = cellToCleanString_(pBadges[ib]);
  }
  map["landing.block4.stat_highlight"] = cellToCleanString_(b4.stat_highlight || "");
  map["landing.block4.rec1_title"] = cellToCleanString_(b4.rec1_title || "");
  map["landing.block4.rec1_body"] = cellToCleanString_(b4.rec1_body || "");
  map["landing.block4.rec2_title"] = cellToCleanString_(b4.rec2_title || "");
  map["landing.block4.rec2_body"] = cellToCleanString_(b4.rec2_body || "");

  map["landing.block5.notice"] = cellToCleanString_(b5.notice || "");
  map["landing.block5.arrow_text"] = cellToCleanString_(b5.arrow_text || "");
  map["landing.block5.sum_method"] = cellToCleanString_(b5.sum_method || "");
  map["landing.block5.sum_benefit"] = cellToCleanString_(b5.sum_benefit || "");
  map["landing.block5.sum_timing"] = cellToCleanString_(b5.sum_timing || "");
  map["landing.block5.sum_notice"] = cellToCleanString_(b5.sum_notice || "");

  map["form.form_title"] = cellToCleanString_(t3.form_title || "");
  map["form.form_guide_text"] = cellToCleanString_(t3.form_guide_text || "");
  for (var qi = 0; qi < qs.length; qi++) {
    var q = qs[qi];
    if (!q) continue;
    map["form.questions[" + qi + "].question_text"] = cellToCleanString_(q.question_text || q.question || q.title || "");
    var opts = Array.isArray(q.options) ? q.options : [];
    for (var oi = 0; oi < opts.length; oi++) {
      var op = opts[oi];
      var txt = (typeof op === "object" && op) ? (op.answer_text || op.text || op.label || "") : op;
      map["form.questions[" + qi + "].options[" + oi + "].answer_text"] = cellToCleanString_(txt);
    }
  }

  // 알림톡 #{변수} 슬롯
  if (d.tab3_first_alimtalk && d.tab3_first_alimtalk.variables && typeof d.tab3_first_alimtalk.variables === "object") {
    var v3 = d.tab3_first_alimtalk.variables;
    var k3 = Object.keys(v3);
    for (var a3i = 0; a3i < k3.length; a3i++) {
      if (k3[a3i] === "이름" || k3[a3i].charAt(0) === "@") continue;
      map["alimtalk.tab3.variables." + k3[a3i]] = cellToCleanString_(v3[k3[a3i]]);
    }
  }
  var seq4 = (d.tab4_interval_messages && Array.isArray(d.tab4_interval_messages.sequence)) ? d.tab4_interval_messages.sequence : [];
  for (var m4 = 0; m4 < seq4.length; m4++) {
    var brs4 = (seq4[m4] && Array.isArray(seq4[m4].branches)) ? seq4[m4].branches : [];
    for (var b4i = 0; b4i < brs4.length; b4i++) {
      var v4 = (brs4[b4i] && brs4[b4i].variables && typeof brs4[b4i].variables === "object") ? brs4[b4i].variables : null;
      if (!v4) continue;
      var k4 = Object.keys(v4);
      for (var vk4 = 0; vk4 < k4.length; vk4++) {
        if (k4[vk4] === "이름" || k4[vk4].charAt(0) === "@") continue;
        map["alimtalk.tab4[" + m4 + "].branches[" + b4i + "].variables." + k4[vk4]] = cellToCleanString_(v4[k4[vk4]]);
      }
    }
  }
  var items5 = Array.isArray(d.tab5_date_messages) ? d.tab5_date_messages : [];
  for (var m5 = 0; m5 < items5.length; m5++) {
    var brs5 = (items5[m5] && Array.isArray(items5[m5].branches)) ? items5[m5].branches : [];
    for (var b5i = 0; b5i < brs5.length; b5i++) {
      var v5 = (brs5[b5i] && brs5[b5i].variables && typeof brs5[b5i].variables === "object") ? brs5[b5i].variables : null;
      if (!v5) continue;
      var k5 = Object.keys(v5);
      for (var vk5 = 0; vk5 < k5.length; vk5++) {
        if (k5[vk5] === "이름" || k5[vk5].charAt(0) === "@") continue;
        map["alimtalk.tab5[" + m5 + "].branches[" + b5i + "].variables." + k5[vk5]] = cellToCleanString_(v5[k5[vk5]]);
      }
    }
  }

  map["photos.thumb"] = extractMediaSlotFingerprintServer_(thumb);
  map["photos.block1"] = extractMediaSlotFingerprintServer_(b1);
  map["photos.block3"] = extractMediaSlotFingerprintServer_(b3);
  map["photos.block4"] = extractMediaSlotFingerprintServer_(b4);

  return map;
}

function normalizePartnerDiffPathServer_(rawPath) {
  var p = cellToCleanString_(rawPath || "");
  if (!p) return "";
  if (p === "tab1_basic_settings.title_30chars" || p === "tab1_landing.admin_title") return "landing.admin_title";
  if (p === "tab1_basic_settings.description") return "landing.description";
  if (p === "tab1_basic_settings.apply_btn_text") return "landing.apply_btn_text";
  if (p === "tab1_basic_settings.thumbnail_500x280.badge") return "landing.thumb_badge";
  if (p === "tab1_basic_settings.thumbnail_500x280.headline") return "landing.thumb_headline";
  if (p === "tab1_basic_settings.thumbnail_500x280.subtext") return "landing.thumb_subtext";
  if (p === "tab1_basic_settings.thumbnail_500x280.visual_image") return "photos.thumb";
  if (p === "_partner_revision.partnerRevisionMemo") return "memo.partnerRevisionMemo";

  var blkM = p.match(/^tab2_landing_content\.blocks(?:_1000px)?\[(\d+)\]\.(.+)$/);
  if (blkM) {
    var stepNum = parseInt(blkM[1], 10) + 1;
    var rest = blkM[2];
    if (rest === "visual_image") return "photos.block" + stepNum;
    if (stepNum === 4) {
      if (rest === "profile.name") return "landing.block4.profile_name";
      if (rest === "profile.role") return "landing.block4.profile_role";
      if (rest === "profile.bio") return "landing.block4.profile_bio";
      if (rest === "profile.quote") return "landing.block4.profile_quote";
      var pbM = rest.match(/^profile\.badges\[(\d+)\]$/);
      if (pbM) return "landing.block4.profile_badges[" + pbM[1] + "]";
    }
    return "landing.block" + stepNum + "." + rest;
  }
  if (p === "tab3_application_form.form_title" || p === "tab2_application_form.form_title") return "form.form_title";
  if (p === "tab3_application_form.form_guide_text" || p === "tab2_application_form.form_guide_text") return "form.form_guide_text";
  var qM = p.match(/^tab[23]_application_form\.(questions\[\d+\](?:\.options\[\d+\])?\.[a-zA-Z0-9_]+)$/);
  if (qM) return "form." + qM[1];
  if (p.indexOf("tab3_first_alimtalk.variables.") === 0) {
    return "alimtalk.tab3.variables." + p.slice("tab3_first_alimtalk.variables.".length);
  }
  var a4M = p.match(/^tab4_interval_messages\.sequence\[(\d+)\]\.branches\[(\d+)\]\.variables\.(.+)$/);
  if (a4M) return "alimtalk.tab4[" + a4M[1] + "].branches[" + a4M[2] + "].variables." + a4M[3];
  var a5M = p.match(/^tab5_date_messages\[(\d+)\]\.branches\[(\d+)\]\.variables\.(.+)$/);
  if (a5M) return "alimtalk.tab5[" + a5M[1] + "].branches[" + a5M[2] + "].variables." + a5M[3];
  return p;
}

function diffPathToStoragePathServer_(rawPath) {
  var p = normalizePartnerDiffPathServer_(rawPath);
  if (!p) return "";
  if (p === "landing.admin_title") return "tab1_basic_settings.title_30chars";
  if (p === "landing.description") return "tab1_basic_settings.description";
  if (p === "landing.apply_btn_text") return "tab1_basic_settings.apply_btn_text";
  if (p === "landing.thumb_badge") return "tab1_basic_settings.thumbnail_500x280.badge";
  if (p === "landing.thumb_headline") return "tab1_basic_settings.thumbnail_500x280.headline";
  if (p === "landing.thumb_subtext") return "tab1_basic_settings.thumbnail_500x280.subtext";
  if (p === "photos.thumb") return "tab1_basic_settings.thumbnail_500x280.visual_image";
  if (p === "memo.partnerRevisionMemo") return "_partner_revision.partnerRevisionMemo";
  var phM = p.match(/^photos\.block([1-5])$/);
  if (phM) return "tab2_landing_content.blocks_1000px[" + (parseInt(phM[1], 10) - 1) + "].visual_image";
  var lbM = p.match(/^landing\.block([1-5])\.(.+)$/);
  if (lbM) {
    var idx = parseInt(lbM[1], 10) - 1;
    var field = lbM[2];
    if (idx === 3) {
      if (field === "profile_name") return "tab2_landing_content.blocks_1000px[3].profile.name";
      if (field === "profile_role") return "tab2_landing_content.blocks_1000px[3].profile.role";
      if (field === "profile_bio") return "tab2_landing_content.blocks_1000px[3].profile.bio";
      if (field === "profile_quote") return "tab2_landing_content.blocks_1000px[3].profile.quote";
      var pbM = field.match(/^profile_badges\[(\d+)\]$/);
      if (pbM) return "tab2_landing_content.blocks_1000px[3].profile.badges[" + pbM[1] + "]";
    }
    return "tab2_landing_content.blocks_1000px[" + idx + "]." + field;
  }
  if (p === "form.form_title") return "tab3_application_form.form_title";
  if (p === "form.form_guide_text") return "tab3_application_form.form_guide_text";
  if (p.indexOf("form.questions[") === 0) return "tab3_application_form." + p.slice(5);
  if (p.indexOf("alimtalk.tab3.variables.") === 0) return "tab3_first_alimtalk.variables." + p.slice("alimtalk.tab3.variables.".length);
  var a4M = p.match(/^alimtalk\.tab4\[(\d+)\]\.branches\[(\d+)\]\.variables\.(.+)$/);
  if (a4M) return "tab4_interval_messages.sequence[" + a4M[1] + "].branches[" + a4M[2] + "].variables." + a4M[3];
  var a5M = p.match(/^alimtalk\.tab5\[(\d+)\]\.branches\[(\d+)\]\.variables\.(.+)$/);
  if (a5M) return "tab5_date_messages[" + a5M[1] + "].branches[" + a5M[2] + "].variables." + a5M[3];
  return p;
}

function classifyPartnerDiffServer_(path, beforeVal, afterVal) {
  var canon = normalizePartnerDiffPathServer_(path);
  if (canon.indexOf("photos.") === 0 || canon.indexOf("memo.") === 0) return "substantive";
  var bStr = String(beforeVal === undefined || beforeVal === null ? "" : beforeVal);
  var aStr = String(afterVal === undefined || afterVal === null ? "" : afterVal);
  if (bStr === aStr) return "whitespace_only";
  var bc = bStr.replace(/\s+/g, "");
  var ac = aStr.replace(/\s+/g, "");
  if (bc === ac && bc.length > 0) return "whitespace_only";
  return "substantive";
}

function computePartnerDiffServer_(beforeJson, afterJson, optsOpt) {
  var opts = (optsOpt && typeof optsOpt === "object") ? optsOpt : {};
  var bSnap = buildEditableSnapshotServer_(beforeJson);
  var aSnap = buildEditableSnapshotServer_(afterJson);
  var keySet = {};
  var bk = Object.keys(bSnap);
  var ak = Object.keys(aSnap);
  var i;
  for (i = 0; i < bk.length; i++) keySet[bk[i]] = true;
  for (i = 0; i < ak.length; i++) keySet[ak[i]] = true;

  var keys = Object.keys(keySet).sort();
  var changedPaths = [];
  var changedSet = {};
  var beforeMap = {};
  var afterMap = {};
  var storagePathMap = {};
  var substantivePaths = [];
  var whitespaceOnlyPaths = [];
  for (i = 0; i < keys.length; i++) {
    var k = keys[i];
    var prev = bSnap[k] || "";
    var next = aSnap[k] || "";
    if (prev !== next) {
      changedPaths.push(k);
      changedSet[k] = true;
      storagePathMap[k] = diffPathToStoragePathServer_(k);
      if (k.indexOf("photos.") === 0) {
        beforeMap[k] = prev ? "(기존 이미지)" : "(이미지 없음)";
        afterMap[k] = next ? "(새 이미지 적용됨)" : "(이미지 없음)";
      } else {
        beforeMap[k] = prev.length > 240 ? (prev.slice(0, 240) + "…") : prev;
        afterMap[k] = next.length > 240 ? (next.slice(0, 240) + "…") : next;
      }
      if (classifyPartnerDiffServer_(k, prev, next) === "whitespace_only") {
        whitespaceOnlyPaths.push(k);
      } else {
        substantivePaths.push(k);
      }
    }
  }

  // 사진 교체 슬롯 4종 명시적 보강 (photoChanges 또는 patch.photos에 전달된 슬롯은 절대 누락 금지)
  var photoSlots = ["thumb", "block1", "block3", "block4"];
  var patchPhotos = (opts.patchPhotos && typeof opts.patchPhotos === "object") ? opts.patchPhotos : {};
  var photoChanges = (opts.photoChanges && typeof opts.photoChanges === "object") ? opts.photoChanges : {};
  for (var pi = 0; pi < photoSlots.length; pi++) {
    var slotKey = photoSlots[pi];
    var pPath = "photos." + slotKey;
    var hasPatchImg = !!(patchPhotos[slotKey] && (typeof patchPhotos[slotKey] === "string" || typeof patchPhotos[slotKey] === "object"));
    var hasChangeFlag = !!(photoChanges[slotKey] === true || (photoChanges[slotKey] && photoChanges[slotKey].changed === true));
    if ((hasPatchImg || hasChangeFlag) && !changedSet[pPath]) {
      changedPaths.push(pPath);
      changedSet[pPath] = true;
      storagePathMap[pPath] = diffPathToStoragePathServer_(pPath);
      beforeMap[pPath] = bSnap[pPath] ? "(기존 이미지)" : "(이미지 없음)";
      afterMap[pPath] = "(새 이미지 적용됨)";
      substantivePaths.push(pPath);
    }
  }

  // 추가 요청 메모 입력·변경 정식 포함
  var memoText = cellToCleanString_(opts.partnerMemo || "");
  var prevMemoText = cellToCleanString_(opts.beforeMemo || "");
  if (memoText && (memoText !== prevMemoText || changedPaths.length === 0)) {
    if (!changedSet["memo.partnerRevisionMemo"]) {
      changedPaths.push("memo.partnerRevisionMemo");
      changedSet["memo.partnerRevisionMemo"] = true;
      storagePathMap["memo.partnerRevisionMemo"] = "_partner_revision.partnerRevisionMemo";
      beforeMap["memo.partnerRevisionMemo"] = prevMemoText ? (prevMemoText.length > 240 ? (prevMemoText.slice(0, 240) + "…") : prevMemoText) : "(메모 없음)";
      afterMap["memo.partnerRevisionMemo"] = memoText.length > 240 ? (memoText.slice(0, 240) + "…") : memoText;
      substantivePaths.push("memo.partnerRevisionMemo");
    }
  }

  // 클라이언트 보고 변경 항목 보강 (서버 스냅샷 비교 누락 안전망)
  if (changedPaths.length === 0 && Array.isArray(opts.clientChangedFields) && opts.clientChangedFields.length > 0) {
    for (var ci = 0; ci < opts.clientChangedFields.length; ci++) {
      var cf = normalizePartnerDiffPathServer_(opts.clientChangedFields[ci]);
      if (cf && !changedSet[cf]) {
        changedPaths.push(cf);
        changedSet[cf] = true;
        storagePathMap[cf] = diffPathToStoragePathServer_(cf);
        beforeMap[cf] = bSnap[cf] || "";
        afterMap[cf] = aSnap[cf] || "";
        substantivePaths.push(cf);
      }
    }
  }

  var labels = [];
  var labelSeen = {};
  for (var li = 0; li < changedPaths.length; li++) {
    var lbl = formatPartnerDiffLabelServer_(changedPaths[li]);
    if (lbl && !labelSeen[lbl]) {
      labelSeen[lbl] = true;
      labels.push(lbl);
    }
  }

  return {
    changedPaths: changedPaths,
    beforeMap: beforeMap,
    afterMap: afterMap,
    storagePathMap: storagePathMap,
    substantivePaths: substantivePaths,
    whitespaceOnlyPaths: whitespaceOnlyPaths,
    changedCount: changedPaths.length,
    changedLabels: labels,
    summaryText: formatPartnerDiffSummaryServer_(changedPaths)
  };
}

function applyPartnerEditsServerSafe_(baseJson, patchObj) {
  var out = JSON.parse(JSON.stringify(baseJson || {}));
  var p = (patchObj && typeof patchObj === "object") ? patchObj : {};
  function cl_(v) { return sanitizeBannedTermServer_(String(v === null || v === undefined ? "" : v)); }

  if (p.landing && typeof p.landing === "object") {
    var L = p.landing;
    if (!out.tab1_basic_settings) out.tab1_basic_settings = {};
    if (!out.tab1_basic_settings.thumbnail_500x280) out.tab1_basic_settings.thumbnail_500x280 = {};
    if (!out.tab1_landing) out.tab1_landing = {};
    if (!out.tab2_landing_content) out.tab2_landing_content = {};
    if (!Array.isArray(out.tab2_landing_content.blocks_1000px)) {
      if (Array.isArray(out.tab2_landing_content.blocks) && out.tab2_landing_content.blocks.length > 0) {
        out.tab2_landing_content.blocks_1000px = JSON.parse(JSON.stringify(out.tab2_landing_content.blocks));
      } else {
        out.tab2_landing_content.blocks_1000px = [
          { step: 1, type: "hero" }, { step: 2, type: "empathy" },
          { step: 3, type: "solution" }, { step: 4, type: "authority" }, { step: 5, type: "cta" }
        ];
      }
    }
    var blocks = out.tab2_landing_content.blocks_1000px;
    function ensBlk_(st) {
      for (var bi = 0; bi < blocks.length; bi++) {
        if (blocks[bi] && Number(blocks[bi].step) === st) return blocks[bi];
      }
      while (blocks.length < st) blocks.push({ step: blocks.length + 1 });
      return blocks[st - 1];
    }
    if (L.admin_title !== undefined) {
      var t30 = cl_(L.admin_title).trim().slice(0, 30);
      out.tab1_basic_settings.title_30chars = t30;
      out.tab1_landing.admin_title = t30;
    }
    if (L.description !== undefined) out.tab1_basic_settings.description = cl_(L.description);
    if (L.apply_btn_text !== undefined) out.tab1_basic_settings.apply_btn_text = cl_(L.apply_btn_text);
    if (L.thumb_badge !== undefined) out.tab1_basic_settings.thumbnail_500x280.badge = cl_(L.thumb_badge);
    if (L.thumb_headline !== undefined) out.tab1_basic_settings.thumbnail_500x280.headline = cl_(L.thumb_headline);
    if (L.thumb_subtext !== undefined) out.tab1_basic_settings.thumbnail_500x280.subtext = cl_(L.thumb_subtext);

    var b1 = ensBlk_(1), b2 = ensBlk_(2), b3 = ensBlk_(3), b4 = ensBlk_(4), b5 = ensBlk_(5);
    if (L.block1 && typeof L.block1 === "object") {
      var f1 = ["tag", "title", "subtitle", "spec_1", "spec_2", "spec_3"];
      for (var i1 = 0; i1 < f1.length; i1++) {
        if (L.block1[f1[i1]] !== undefined) b1[f1[i1]] = cl_(L.block1[f1[i1]]);
      }
    }
    if (L.block2 && typeof L.block2 === "object") {
      if (L.block2.title !== undefined) b2.title = cl_(L.block2.title);
      if (Array.isArray(L.block2.items)) {
        b2.items = L.block2.items.map(function (x) { return cl_(x).trim(); }).filter(Boolean);
      }
      if (L.block2.lead !== undefined) b2.lead = cl_(L.block2.lead);
      if (L.block2.bottom_quote !== undefined) b2.bottom_quote = cl_(L.block2.bottom_quote);
    }
    if (L.block3 && typeof L.block3 === "object") {
      if (L.block3.title !== undefined) b3.title = cl_(L.block3.title);
      if (Array.isArray(L.block3.points)) {
        b3.points = L.block3.points.map(function (x) { return cl_(x).trim(); }).filter(Boolean);
      }
    }
    if (L.block4 && typeof L.block4 === "object") {
      if (L.block4.title !== undefined) b4.title = cl_(L.block4.title);
      if (!b4.profile || typeof b4.profile !== "object") b4.profile = { name: "", role: "", badges: [], bio: "", quote: "" };
      if (L.block4.profile_name !== undefined) b4.profile.name = cl_(L.block4.profile_name);
      if (L.block4.profile_role !== undefined) b4.profile.role = cl_(L.block4.profile_role);
      if (L.block4.profile_bio !== undefined) b4.profile.bio = cl_(L.block4.profile_bio);
      if (L.block4.profile_quote !== undefined) b4.profile.quote = cl_(L.block4.profile_quote);
      if (Array.isArray(L.block4.profile_badges)) {
        var nextSrvBadges = L.block4.profile_badges.map(function (x) { return cl_(x).trim(); }).filter(Boolean);
        b4.profile.badges = nextSrvBadges.slice();
        b4.profile_badges = nextSrvBadges.slice();
        if (!out.tab1_landing || typeof out.tab1_landing !== "object") out.tab1_landing = {};
        if (!out.tab1_landing.section4_trust || typeof out.tab1_landing.section4_trust !== "object") out.tab1_landing.section4_trust = {};
        if (!out.tab1_landing.section4_trust.profile || typeof out.tab1_landing.section4_trust.profile !== "object") {
          out.tab1_landing.section4_trust.profile = { name: b4.profile.name || "", role: b4.profile.role || "", badges: [], bio: b4.profile.bio || "", quote: b4.profile.quote || "" };
        }
        out.tab1_landing.section4_trust.profile.badges = nextSrvBadges.slice();
      }
      if (out.tab1_landing && out.tab1_landing.section4_trust && out.tab1_landing.section4_trust.profile) {
        out.tab1_landing.section4_trust.profile.name = b4.profile.name || "";
        out.tab1_landing.section4_trust.profile.role = b4.profile.role || "";
        out.tab1_landing.section4_trust.profile.bio = b4.profile.bio || "";
        out.tab1_landing.section4_trust.profile.quote = b4.profile.quote || "";
      }
      var f4 = ["stat_highlight", "rec1_title", "rec1_body", "rec2_title", "rec2_body"];
      for (var i4 = 0; i4 < f4.length; i4++) {
        if (L.block4[f4[i4]] !== undefined) b4[f4[i4]] = cl_(L.block4[f4[i4]]);
      }
    }
    if (L.block5 && typeof L.block5 === "object") {
      var f5 = ["notice", "arrow_text", "sum_method", "sum_benefit", "sum_timing", "sum_notice"];
      for (var i5 = 0; i5 < f5.length; i5++) {
        if (L.block5[f5[i5]] !== undefined) b5[f5[i5]] = cl_(L.block5[f5[i5]]);
      }
    }
  }

  if (p.form && typeof p.form === "object") {
    if (!out.tab3_application_form) out.tab3_application_form = { is_active: true, form_title: "", form_guide_text: "", questions: [] };
    if (p.form.form_title !== undefined) out.tab3_application_form.form_title = cl_(p.form.form_title);
    if (p.form.form_guide_text !== undefined) out.tab3_application_form.form_guide_text = cl_(p.form.form_guide_text);
    if (Array.isArray(p.form.questions) && Array.isArray(out.tab3_application_form.questions)) {
      for (var qi = 0; qi < p.form.questions.length; qi++) {
        var pq = p.form.questions[qi];
        var eq = out.tab3_application_form.questions[qi];
        if (!pq || !eq) continue;
        if (pq.question_text !== undefined) eq.question_text = cl_(pq.question_text);
        if (Array.isArray(pq.options) && Array.isArray(eq.options)) {
          for (var oi = 0; oi < pq.options.length; oi++) {
            var po = pq.options[oi];
            var eo = eq.options[oi];
            if (!eo) continue;
            var ansVal = (typeof po === "object" && po) ? po.answer_text : po;
            if (ansVal !== undefined) {
              if (typeof eo === "object") eo.answer_text = cl_(ansVal);
              else eq.options[oi] = cl_(ansVal);
            }
          }
        }
      }
    }
  }

  // 서버단 알림톡 고정 영역 잠금: 오직 #{변수} 값(variables)만 병합하고 template_id/고정본문/고정이미지/버튼 절대 불변!
  if (p.alimtalkVariables && typeof p.alimtalkVariables === "object") {
    var av = p.alimtalkVariables;
    if (av.tab3 && typeof av.tab3 === "object" && out.tab3_first_alimtalk) {
      if (!out.tab3_first_alimtalk.variables || typeof out.tab3_first_alimtalk.variables !== "object") {
        out.tab3_first_alimtalk.variables = {};
      }
      var t3k = Object.keys(av.tab3);
      for (var t3i = 0; t3i < t3k.length; t3i++) {
        if (!t3k[t3i] || t3k[t3i] === "이름" || t3k[t3i].charAt(0) === "@") continue;
        out.tab3_first_alimtalk.variables[t3k[t3i]] = cl_(av.tab3[t3k[t3i]]);
      }
    }
    if (av.tab4 && typeof av.tab4 === "object" && out.tab4_interval_messages && Array.isArray(out.tab4_interval_messages.sequence)) {
      var s4Keys = Object.keys(av.tab4);
      for (var s4i = 0; s4i < s4Keys.length; s4i++) {
        var m4 = s4Keys[s4i].match(/^(\d+)_(\d+)$/);
        if (!m4) continue;
        var msg4 = out.tab4_interval_messages.sequence[parseInt(m4[1], 10)];
        var br4 = msg4 && Array.isArray(msg4.branches) ? msg4.branches[parseInt(m4[2], 10)] : null;
        if (!br4) continue;
        if (!br4.variables || typeof br4.variables !== "object") br4.variables = {};
        var vals4 = av.tab4[s4Keys[s4i]] || {};
        var vk4List = Object.keys(vals4);
        for (var v4i = 0; v4i < vk4List.length; v4i++) {
          var k4n = vk4List[v4i];
          if (!k4n || k4n === "이름" || k4n.charAt(0) === "@") continue;
          br4.variables[k4n] = cl_(vals4[k4n]);
        }
      }
    }
    if (av.tab5 && typeof av.tab5 === "object" && Array.isArray(out.tab5_date_messages)) {
      var s5Keys = Object.keys(av.tab5);
      for (var s5i = 0; s5i < s5Keys.length; s5i++) {
        var m5 = s5Keys[s5i].match(/^(\d+)_(\d+)$/);
        if (!m5) continue;
        var msg5 = out.tab5_date_messages[parseInt(m5[1], 10)];
        var br5 = msg5 && Array.isArray(msg5.branches) ? msg5.branches[parseInt(m5[2], 10)] : null;
        if (!br5) continue;
        if (!br5.variables || typeof br5.variables !== "object") br5.variables = {};
        var vals5 = av.tab5[s5Keys[s5i]] || {};
        var vk5List = Object.keys(vals5);
        for (var v5i = 0; v5i < vk5List.length; v5i++) {
          var k5n = vk5List[v5i];
          if (!k5n || k5n === "이름" || k5n.charAt(0) === "@") continue;
          br5.variables[k5n] = cl_(vals5[k5n]);
        }
      }
    }
  }

  if (p.photos && typeof p.photos === "object") {
    function extractPhotoVal_(raw) {
      if (!raw) return "";
      if (typeof raw === "string") return raw.trim();
      if (typeof raw === "object") {
        return String(raw.dataUrl || raw.url || raw.visual_image || raw.drive_url || "").trim();
      }
      return "";
    }
    var thumbVal = extractPhotoVal_(p.photos.thumb);
    if (thumbVal) {
      if (!out.tab1_basic_settings) out.tab1_basic_settings = {};
      if (!out.tab1_basic_settings.thumbnail_500x280) out.tab1_basic_settings.thumbnail_500x280 = {};
      out.tab1_basic_settings.thumbnail_500x280.visual_image = thumbVal;
      out.tab1_basic_settings.thumbnail_500x280.visual_source = "partner_upload";
      out.tab1_basic_settings.thumbnail_500x280.partnerUploaded = true;
      out.tab1_basic_settings.thumbnail_500x280.show_visual = true;
      out.tab1_basic_settings.thumbnail_500x280.zoom = 100;
      out.tab1_basic_settings.thumbnail_500x280.scale = 1;
      out.tab1_basic_settings.thumbnail_500x280.pos_x = 50;
      out.tab1_basic_settings.thumbnail_500x280.pos_y = 50;
      out.tab1_basic_settings.thumbnail_500x280.pan_x = 0;
      out.tab1_basic_settings.thumbnail_500x280.pan_y = 0;
    }
    var photoSteps = [[1, extractPhotoVal_(p.photos.block1)], [3, extractPhotoVal_(p.photos.block3)], [4, extractPhotoVal_(p.photos.block4)]];
    var hasAnyBlockPhoto = !!(photoSteps[0][1] || photoSteps[1][1] || photoSteps[2][1]);
    if (hasAnyBlockPhoto) {
      if (!out.tab2_landing_content || typeof out.tab2_landing_content !== "object") {
        out.tab2_landing_content = {};
      }
      if (!Array.isArray(out.tab2_landing_content.blocks_1000px)) {
        if (Array.isArray(out.tab2_landing_content.blocks) && out.tab2_landing_content.blocks.length > 0) {
          out.tab2_landing_content.blocks_1000px = JSON.parse(JSON.stringify(out.tab2_landing_content.blocks));
        } else {
          out.tab2_landing_content.blocks_1000px = [
            { step: 1, type: "hero" }, { step: 2, type: "empathy" },
            { step: 3, type: "solution" }, { step: 4, type: "authority" }, { step: 5, type: "cta" }
          ];
        }
      }
    }
    for (var ps = 0; ps < photoSteps.length; ps++) {
      var stepN = photoSteps[ps][0];
      var imgVal = photoSteps[ps][1];
      if (!imgVal) continue;
      if (!out.tab2_landing_content || !Array.isArray(out.tab2_landing_content.blocks_1000px)) continue;
      var targetBlk = null;
      for (var bk = 0; bk < out.tab2_landing_content.blocks_1000px.length; bk++) {
        if (out.tab2_landing_content.blocks_1000px[bk] && Number(out.tab2_landing_content.blocks_1000px[bk].step) === stepN) {
          targetBlk = out.tab2_landing_content.blocks_1000px[bk];
          break;
        }
      }
      if (!targetBlk) {
        while (out.tab2_landing_content.blocks_1000px.length < stepN) {
          out.tab2_landing_content.blocks_1000px.push({ step: out.tab2_landing_content.blocks_1000px.length + 1 });
        }
        targetBlk = out.tab2_landing_content.blocks_1000px[stepN - 1];
      }
      if (targetBlk) {
        targetBlk.visual_image = imgVal;
        targetBlk.visual_source = "partner_upload";
        targetBlk.partnerUploaded = true;
        targetBlk.show_visual = true;
        targetBlk.hidden = false;
        targetBlk.zoom = 100;
        targetBlk.scale = 1;
        targetBlk.pos_x = 50;
        targetBlk.pos_y = 50;
        targetBlk.pan_x = 0;
        targetBlk.pan_y = 0;
        targetBlk.frame_ratio = "auto";
        if (stepN === 4) {
          targetBlk.no_people = false;
        }
      }
    }
  }

  return out;
}

/**
 * [V6.0] 조종석 [☁️ 최종본 클라우드 반영] (doPost action="save_cockpit_final")
 */
function handleSaveCockpitFinal_(body) {
  var req = body || {};
  var authCheck = verifyCockpitAdminAuth_(req);
  if (!authCheck.ok) {
    return { ok: false, unauthorized: true, code: "UNAUTHORIZED", error: authCheck.error };
  }

  var fileId = cellToCleanString_(req.fileId || "");
  var payload = (req.payload && typeof req.payload === "object") ? req.payload : null;
  if (!payload) {
    return { ok: false, error: "저장할 캠페인 JSON(payload)이 필요합니다." };
  }

  var now = new Date();
  var cloudSavedAt = formatDateKst_(now, "yyyy-MM-dd HH:mm");
  var acknowledgePartnerDiff = (req.acknowledgePartnerDiff === true);

  if (!payload.meta || typeof payload.meta !== "object") payload.meta = {};
  payload.meta.cloud_saved_at = cloudSavedAt;
  if (acknowledgePartnerDiff && payload._partner_revision && typeof payload._partner_revision === "object") {
    payload._partner_revision.acknowledged = true;
    payload._partner_revision.acknowledgedAt = cloudSavedAt;
  }

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(10000);
  if (locked === false) {
    return buildServerBusyResponse_();
  }
  try {
    var createdNewFile = false;
    var driveUrl = "";
    if (fileId) {
      payload.meta.file_id = fileId;
      var file = DriveApp.getFileById(fileId);
      if (!file) {
        return { ok: false, error: "드라이브 파일(" + fileId + ")을 찾을 수 없습니다." };
      }
      file.setContent(JSON.stringify(payload, null, 2));
      driveUrl = (typeof file.getUrl === "function") ? file.getUrl() : ("https://drive.google.com/file/d/" + fileId + "/view");
    } else {
      var folder = getOrCreateIntakeFolder_();
      var chNm = String((payload.partner_info && payload.partner_info.channel_name) || (payload.meta && payload.meta.brand_name) || "조종석작업").replace(/[\\\/:*?"<>|\s]+/g, "_");
      var fName = formatDateKst_(now, "yyyyMMdd_HHmmss") + "_" + chNm + "_cockpit.json";
      var newFile = folder.createFile(fName, JSON.stringify(payload, null, 2), MimeType.PLAIN_TEXT);
      fileId = newFile.getId();
      payload.meta.file_id = fileId;
      try { newFile.setContent(JSON.stringify(payload, null, 2)); } catch (eId) {}
      driveUrl = (typeof newFile.getUrl === "function") ? newFile.getUrl() : ("https://drive.google.com/file/d/" + fileId + "/view");
      createdNewFile = true;
    }

    // 시트(관제탑 또는 캠페인접수이력)의 _SYS_META에 cloudSavedAt 및 최신 타이틀 기록
    var sheetUpdated = false;
    var updatedSheetName = "";
    try {
      var cSheet = getOrInitControlSheet_();
      var ss = (cSheet && typeof cSheet.getParent === "function") ? (cSheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
      var found = findCampaignRecordByFileId_(ss, cSheet, fileId);
      if (found && found.sheet && found.schema && found.record) {
        var rec = found.record;
        var bizMeta = extractCampaignBusinessMeta_(payload);
        rec.cloudSavedAt = cloudSavedAt;
        if (bizMeta.campaignTitle) rec.campaignTitle = bizMeta.campaignTitle;
        if (bizMeta.campaignSummary) rec.campaignSummary = bizMeta.campaignSummary;
        if (acknowledgePartnerDiff && rec.lastPartnerDiff && typeof rec.lastPartnerDiff === "object") {
          rec.lastPartnerDiff.acknowledged = true;
          rec.lastPartnerDiff.acknowledgedAt = cloudSavedAt;
        }
        rec.statusLog = appendLogEntry_(rec.statusLog, "조종석 최종본 클라우드 반영 완료 (" + cloudSavedAt + ")");
        if (req.settingStatus || req.markComplete === true) {
          var nextCockpitSt = (req.markComplete === true) ? CONFIRM_DONE : sanitizeSettingStatusV64_(req.settingStatus, rec.settingStatus);
          rec.settingStatus = nextCockpitSt;
          if (nextCockpitSt === CONFIRM_DONE) {
            rec.completedAt = cloudSavedAt;
            rec.completedAtMs = now.getTime();
          }
        }
        found.sheet.getRange(rec.rowNum, 1, 1, found.schema.colCount).setValues([serializeControlRow_(rec, found.schema)]);
        enforceCompactControlTowerRow_(found.sheet, rec.rowNum);
        if (found.source === "CONTROL" && (req.settingStatus || req.markComplete === true)) {
          if (isActiveWorkQueueStatus_(rec.settingStatus)) {
            if (typeof found.sheet.showRows === "function") {
              try { found.sheet.showRows(rec.rowNum, 1); } catch (eShowCk) {}
            }
          } else {
            if (typeof found.sheet.hideRows === "function") {
              try { found.sheet.hideRows(rec.rowNum, 1); } catch (eHideCk) {}
            }
          }
          if (ss && (rec.kakaoId || isValidPhoneForMatch_(rec.phone))) {
            try {
              upsertMemberLedgerRow_(ss, {
                kakaoId: rec.kakaoId,
                phone: rec.phone,
                name: rec.realName,
                channelName: rec.channelName,
                plan: rec.plan,
                stage: rec.settingStatus,
                latestCampaignTitle: rec.campaignTitle || rec.channelName,
                latestFileId: fileId,
                nowShort: cloudSavedAt
              }, { preserveHigherStage: false });
            } catch (eLedCk) {}
          }
        }
        sheetUpdated = true;
        updatedSheetName = found.sheet.getName();
      }
    } catch (shErr) {
      Logger.log("[handleSaveCockpitFinal_ Sheet Sync Warning] " + shErr);
    }

    return {
      ok: true,
      fileId: fileId,
      createdNewFile: createdNewFile,
      driveUrl: driveUrl,
      partnerEditUrl: buildPartnerEditUrl_(fileId),
      cloudSavedAt: cloudSavedAt,
      cloudSavedTimeShort: cloudSavedAt.slice(11, 16),
      sheetUpdated: sheetUpdated,
      updatedSheetName: updatedSheetName,
      acknowledgedPartnerDiff: acknowledgePartnerDiff
    };
  } finally {
    if (locked) lock.releaseLock();
  }
}

/**
 * [V6.0] 파트너 내 캠페인 함 고속 조회 (doGet/doPost action="list_partner_campaigns")
 * - 드라이브 파일을 일괄 열지 않고 관제탑 + 캠페인접수이력 시트 행 메타만 조회하여 1초 내 응답
 * - 최신순 기본 10건 페이지네이션 + YYYY-MM 월별 필터 + PRO 동일 채널 마스터/관리자 팀 공유 + 공백 채널 격리
 */
function handleListPartnerCampaigns_(req) {
  var body = req || {};
  var callerAuth = resolvePartnerCallerAuth_(body);
  if (!callerAuth.ok) {
    return callerAuth;
  }

  var currentMonth = getCurrentYearMonth_();
  var nowMs = (typeof body.nowMs === "number" && Number.isFinite(body.nowMs) && body.nowMs > 0)
    ? body.nowMs
    : new Date().getTime();
  var monthFilter = cellToCleanString_(body.month || body.ym || "");
  if (monthFilter.toUpperCase() === "ALL") monthFilter = "";
  var wantAll = (
    body.all === true ||
    String(body.all || "").toLowerCase() === "true" ||
    String(body.all || "") === "1" ||
    String(body.limit || "").toLowerCase() === "all" ||
    (body.limit === undefined && body.offset === undefined)
  );
  var offset = wantAll ? 0 : Math.max(0, parseInt(body.offset, 10) || 0);
  var limit = parseInt(body.limit, 10);
  if (wantAll) {
    limit = 1000;
  } else {
    if (isNaN(limit) || limit <= 0) limit = 500;
    if (limit > 1000) limit = 1000;
  }

  var cSheet = getOrInitControlSheet_();
  var ss = (cSheet && typeof cSheet.getParent === "function") ? (cSheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
  var caller = resolveCallerContextFromSheets_(ss, cSheet, callerAuth, currentMonth);
  var combined = readCombinedControlAndHistoryRecords_(ss, cSheet);

  // 중복 fileId / clientDraftId 제거 (관제탑 우선) + 소유권 엄격 필터링
  var seenFileIds = {};
  var seenDraftIds = {};
  var visibleRecords = [];
  var allRecs = combined.controlRecords.concat(combined.historyRecords || []);
  for (var i = 0; i < allRecs.length; i++) {
    var rec = allRecs[i];
    var fid = cellToCleanString_(rec.fileId);
    if (!fid) continue;
    if (seenFileIds[fid]) continue;
    if (!canPartnerAccessCampaignRecord_(caller, rec)) continue;
    seenFileIds[fid] = true;
    if (rec.clientDraftId) seenDraftIds[cellToCleanString_(rec.clientDraftId)] = true;
    visibleRecords.push(rec);
  }

  // 전체 가용 월 목록 (YYYY-MM 내림차순)
  var listRoleDir = buildMemberRoleDirectory_(combined.combinedRecords);
  var monthSet = {};
  var cardsAll = [];
  var callerUidClean = cellToCleanString_(caller.kakaoId || "");
  var callerPhoneClean = normalizePhone_(caller.phone || "");
  for (var j = 0; j < visibleRecords.length; j++) {
    var r = visibleRecords[j];
    var createdStr = formatCellTimestamp_(r.createdAt || r.originalCreatedAt || "");
    var origStr = formatCellTimestamp_(r.originalCreatedAt || r.createdAt || "");
    var ym = normalizeYearMonth_(createdStr) || normalizeYearMonth_(origStr) || normalizeYearMonth_(r.activeMonth);
    if (ym) monthSet[ym] = true;

    var policy = evaluatePartnerRevisionPolicy_(r, nowMs);
    var authorRole = normalizeRole_(r.role, r.plan);
    var authorName = cellToCleanString_(r.realName || r.kakaoNickname || "파트너");
    var resolvedCardActors = resolveRecordActorsWithDirectory_(r, listRoleDir, origStr || createdStr);
    var titleDisplay = cellToCleanString_(r.campaignTitle) ||
      (r.campaignSummary ? String(r.campaignSummary).split(" · ")[0].trim() : "") ||
      (r.channelName ? (r.channelName + " 캠페인") : ("캠페인 (" + String(r.fileId).slice(0, 8) + ")"));

    var recOwnerUid = cellToCleanString_(r.kakaoId || "");
    var recOwnerPhone = normalizePhone_(r.phone || "");
    var isDirectOwner = (callerUidClean !== "" && recOwnerUid !== "" && callerUidClean === recOwnerUid) ||
      (isValidPhoneForMatch_(callerPhoneClean) && isValidPhoneForMatch_(recOwnerPhone) && callerPhoneClean === recOwnerPhone);
    var recSortMs = getEffectiveSortTimestampMs_(r) || safeTimestampMs_(r.cloudSavedAt || r.createdAt || r.originalCreatedAt || "");

    var card = {
      fileId: r.fileId,
      clientDraftId: r.clientDraftId || "",
      ownerKakaoId: recOwnerUid,
      ownerPhoneDigits: isValidPhoneForMatch_(recOwnerPhone) ? recOwnerPhone : "",
      teamShared: !isDirectOwner,
      title: titleDisplay,
      channelName: r.channelName || "",
      partnerName: r.partnerName || r.channelName || "",
      brandName: r.brandName || r.channelName || "",
      channelSearchId: r.channelSearchId || "",
      handoff_status: r.handoffStatus || "",
      v10PlanTier: r.v10PlanTier || "",
      queueLane: r.queueLane || "",
      visualAssetCount: r.visualAssetCount || 0,
      industry: r.industry || "",
      authorName: authorName,
      authorRole: (resolvedCardActors.createdBy && resolvedCardActors.createdBy.actorRole) || authorRole,
      authorRoleText: ((resolvedCardActors.createdBy && resolvedCardActors.createdBy.actorRole) || authorRole) + " " + authorName,
      authorRoleBadge: (((resolvedCardActors.createdBy && resolvedCardActors.createdBy.actorRole) || authorRole) === ROLE_ADMIN ? "↳ 관리자 " : "👑 마스터 ") + authorName,
      createdBy: resolvedCardActors.createdBy,
      lastModifiedBy: resolvedCardActors.lastModifiedBy,
      confirmedBy: resolvedCardActors.confirmedBy,
      actorHistory: resolvedCardActors.actorHistory,
      createdAt: createdStr,
      updatedAt: createdStr,
      createdAtMs: r.createdAtMs || safeTimestampMs_(origStr || createdStr) || recSortMs,
      updatedAtMs: recSortMs,
      sortTsMs: recSortMs,
      originalCreatedAt: origStr,
      completedAt: r.completedAt || "",
      completedAtMs: r.completedAtMs || 0,
      cloudSavedAt: r.cloudSavedAt || "",
      month: ym,
      settingStatus: r.settingStatus || CONFIRM_UNCHECKED,
      settingConfirmed: !!(r.settingConfirmed === true),
      settingRequestedAt: r.settingRequestedAt || "",
      draftEditCount: r.draftEditCount || 0,
      freeDraftEditsRemaining: policy.freeDraftEditsRemaining,
      isPostSettingRequest: !!policy.isPostSettingRequest,
      displayStatus: mapDisplayStatusForPartner_(r.settingStatus, r._sourceSheet, r.settingConfirmed === true),
      sheetSource: r._sourceSheet || "CONTROL",
      plan: formatPlanDisplay_(r.plan),
      postCompleteEditCount: r.postCompleteEditCount || 0,
      freeEditAvailable: !!policy.freeEditEligible,
      revisionPolicy: policy,
      partnerEditUrl: buildPartnerEditUrl_(r.fileId),
      hasPartnerDiff: !!(r.lastPartnerDiff && Array.isArray(r.lastPartnerDiff.changedPaths) && r.lastPartnerDiff.changedPaths.length > 0),
      partnerRevisionMemo: (r.lastPartnerDiff && r.lastPartnerDiff.partnerRevisionMemo) ? String(r.lastPartnerDiff.partnerRevisionMemo) : ""
    };
    cardsAll.push(card);
  }

  // [V10.5.2] 회원·리드원장의 본인 설계 초안(타 기기 로그인 호환) 엄격 매칭(kakaoId/phoneDigits) 병합
  var ledgerSelf = findMemberLedgerRow_(ss, caller.kakaoId, caller.phone);
  if (ledgerSelf && ledgerSelf.record && Array.isArray(ledgerSelf.record.blueprintDrafts)) {
    var lRec = ledgerSelf.record;
    for (var ldi = 0; ldi < lRec.blueprintDrafts.length; ldi++) {
      var ld = lRec.blueprintDrafts[ldi];
      if (!ld || !ld.fileId) continue;
      var lFid = cellToCleanString_(ld.fileId);
      var lDid = cellToCleanString_(ld.clientDraftId || "");
      if (seenFileIds[lFid] || (lDid && seenDraftIds[lDid])) continue;
      seenFileIds[lFid] = true;
      if (lDid) seenDraftIds[lDid] = true;

      var ldUpdatedMs = Number(ld.updatedAtMs || ld.createdAtMs || 0) || safeTimestampMs_(ld.updatedAt || ld.createdAt || "") || nowMs;
      var ldCreatedMs = Number(ld.createdAtMs || 0) || safeTimestampMs_(ld.createdAt || "") || ldUpdatedMs;
      var ldCreatedStr = formatCellTimestamp_(ld.createdAt || "") || formatDateKst_(new Date(ldCreatedMs), "yyyy-MM-dd HH:mm");
      var ldUpdatedStr = formatCellTimestamp_(ld.updatedAt || "") || formatDateKst_(new Date(ldUpdatedMs), "yyyy-MM-dd HH:mm");
      var ldYm = normalizeYearMonth_(ldUpdatedStr) || normalizeYearMonth_(ldCreatedStr);
      if (ldYm) monthSet[ldYm] = true;

      cardsAll.push({
        fileId: lFid,
        clientDraftId: lDid,
        ownerKakaoId: cellToCleanString_(ld.ownerKakaoId || lRec.kakaoId || caller.kakaoId || ""),
        ownerPhoneDigits: isValidPhoneForMatch_(ld.ownerPhoneDigits || lRec.phone) ? normalizePhone_(ld.ownerPhoneDigits || lRec.phone) : "",
        teamShared: false,
        title: cellToCleanString_(ld.title || ld.campaignTitle || ld.channelName || "맞춤 전략 설계도"),
        channelName: cellToCleanString_(ld.channelName || lRec.channelName || ""),
        partnerName: cellToCleanString_(ld.channelName || lRec.channelName || ""),
        brandName: cellToCleanString_(ld.brandName || ld.channelName || ""),
        handoff_status: "blueprint_pending",
        settingStatus: "전략설계완료",
        displayStatus: "전략 설계 완료 · 무료 세팅 신청 대기",
        createdAt: ldCreatedStr,
        updatedAt: ldUpdatedStr,
        originalCreatedAt: ldCreatedStr,
        createdAtMs: ldCreatedMs,
        updatedAtMs: ldUpdatedMs,
        sortTsMs: Math.max(ldUpdatedMs, ldCreatedMs),
        month: ldYm,
        settingConfirmed: false,
        sheetSource: "LEDGER",
        plan: formatPlanDisplay_(lRec.plan || caller.tier),
        driveUrl: cellToCleanString_(ld.driveUrl || "")
      });
    }
  }

  // [V10.5.2] 최종 캠페인 배열 무조건 최신순(b.sortTsMs - a.sortTsMs 내림차순) 강제 정렬
  cardsAll.sort(function (a, b) {
    var sa = Number(a.sortTsMs || a.updatedAtMs || a.createdAtMs || 0);
    var sb = Number(b.sortTsMs || b.updatedAtMs || b.createdAtMs || 0);
    return sb - sa;
  });

  var availableMonths = Object.keys(monthSet).sort(function (a, b) { return b.localeCompare(a); });
  var filteredCards = monthFilter
    ? cardsAll.filter(function (c) { return c.month === monthFilter; })
    : cardsAll;

  var pageItems = filteredCards.slice(offset, offset + limit);
  var hasMore = (offset + pageItems.length) < filteredCards.length;

  return {
    ok: true,
    total: cardsAll.length,
    filteredTotal: filteredCards.length,
    offset: offset,
    limit: limit,
    hasMore: hasMore,
    month: monthFilter,
    availableMonths: availableMonths,
    campaigns: pageItems,
    user: {
      kakao_user_id: caller.kakaoId,
      name: caller.name,
      kakaoNickname: caller.kakaoNickname,
      tier: caller.tier,
      role: caller.role,
      channelName: caller.channelName,
      channelKey: caller.channelKey
    },
    quota: caller.quota
  };
}

/**
 * [V6.0] 단일 캠페인 로드 (소유권 / 동일 PRO 채널 권한 검증 + 드라이브 JSON 반환)
 */
function handleGetPartnerCampaign_(req) {
  var body = req || {};
  var callerAuth = resolvePartnerCallerAuth_(body);
  if (!callerAuth.ok) {
    return callerAuth;
  }

  var fileId = cellToCleanString_(body.fileId || body.edit || "");
  if (!fileId) {
    return { ok: false, error: "조회할 캠페인 fileId가 필요합니다." };
  }

  var currentMonth = getCurrentYearMonth_();
  var nowMs = (typeof body.nowMs === "number" && Number.isFinite(body.nowMs) && body.nowMs > 0)
    ? body.nowMs
    : new Date().getTime();

  var cSheet = getOrInitControlSheet_();
  var ss = (cSheet && typeof cSheet.getParent === "function") ? (cSheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
  var caller = resolveCallerContextFromSheets_(ss, cSheet, callerAuth, currentMonth);
  var found = findCampaignRecordByFileId_(ss, cSheet, fileId);

  if (!found || !found.record) {
    // [V10.5.2] 회원·리드원장에 저장된 본인 설계 초안(blueprint_pending) 타 기기 로드 지원
    var ledgerOwner = findMemberLedgerRow_(ss, caller.kakaoId, caller.phone);
    var matchedLedgerDraft = null;
    if (ledgerOwner && ledgerOwner.record && Array.isArray(ledgerOwner.record.blueprintDrafts)) {
      for (var ldi = 0; ldi < ledgerOwner.record.blueprintDrafts.length; ldi++) {
        if (cellToCleanString_(ledgerOwner.record.blueprintDrafts[ldi].fileId) === fileId) {
          matchedLedgerDraft = ledgerOwner.record.blueprintDrafts[ldi];
          break;
        }
      }
    }
    if (matchedLedgerDraft) {
      try {
        var bpFile = DriveApp.getFileById(fileId);
        var bpJson = JSON.parse(bpFile.getBlob().getDataAsString("UTF-8"));
        return {
          ok: true,
          fileId: fileId,
          status: "전략설계완료",
          handoff_status: "blueprint_pending",
          campaign: bpJson,
          rowMeta: {
            sheetSource: "LEDGER",
            channelName: matchedLedgerDraft.channelName || ledgerOwner.record.channelName || "",
            settingStatus: "전략설계완료",
            handoff_status: "blueprint_pending",
            createdAt: matchedLedgerDraft.createdAt || "",
            updatedAt: matchedLedgerDraft.updatedAt || ""
          },
          user: {
            kakao_user_id: caller.kakaoId,
            name: caller.name,
            role: caller.role,
            tier: caller.tier,
            channelName: caller.channelName,
            isAdmin: !!(caller.isAdmin === true)
          },
          quota: caller.quota
        };
      } catch (eBpLoad) {}
    }
    return { ok: false, notFound: true, code: "NOT_FOUND", error: "해당 캠페인(" + fileId + ")을 찾을 수 없습니다." };
  }

  var rec = found.record;
  var isOwnerOrTeam = canPartnerAccessCampaignRecord_(caller, rec);
  var isAdminPreview = false;
  if (!isOwnerOrTeam) {
    if (caller.isAdmin === true) {
      isAdminPreview = true;
    } else {
      return {
        ok: false,
        forbidden: true,
        code: "FORBIDDEN",
        error: "접근 권한이 없습니다. 본인 계정 또는 동일 PRO 채널의 마스터·관리자 계정으로 로그인해 주세요."
      };
    }
  }

  var campaignObj = null;
  try {
    var file = DriveApp.getFileById(fileId);
    var raw = file.getBlob().getDataAsString("UTF-8");
    campaignObj = JSON.parse(raw);
  } catch (driveErr) {
    return { ok: false, error: "드라이브 캠페인 파일을 불러오지 못했습니다: " + driveErr };
  }

  var policy = evaluatePartnerRevisionPolicy_(rec, nowMs);
  var getRoleDir = buildMemberRoleDirectory_((found.combined && found.combined.combinedRecords) ? found.combined.combinedRecords : [rec]);
  var resolvedGetActors = resolveRecordActorsWithDirectory_(rec, getRoleDir, rec.originalCreatedAt || rec.createdAt || "");
  var authorRole = (resolvedGetActors.createdBy && resolvedGetActors.createdBy.actorRole) || normalizeRole_(rec.role, rec.plan);
  var ownerPreviewCtx = isAdminPreview
    ? resolveRecordOwnerContextForPreview_(ss, cSheet, rec, currentMonth, found.combined)
    : null;
  var effectiveTier = isAdminPreview ? ownerPreviewCtx.tier : caller.tier;
  var effectiveQuota = isAdminPreview ? ownerPreviewCtx.quota : caller.quota;

  var resp = {
    ok: true,
    fileId: fileId,
    adminPreview: isAdminPreview,
    adminReadOnly: isAdminPreview,
    tier: effectiveTier,
    draftRevisionCount: rec.draftEditCount || 0,
    freeRevisionRemaining: policy.freeDraftEditsRemaining,
    settingConfirmed: !!(rec.settingConfirmed === true),
    status: rec.settingStatus || CONFIRM_UNCHECKED,
    campaign: campaignObj,
    rowMeta: {
      sheetSource: found.source,
      channelName: rec.channelName || "",
      authorName: rec.realName || "",
      authorRole: authorRole,
      settingStatus: rec.settingStatus || CONFIRM_UNCHECKED,
      settingConfirmed: !!(rec.settingConfirmed === true),
      settingRequestedAt: rec.settingRequestedAt || "",
      settingRequestedBy: rec.settingRequestedBy || "",
      draftEditCount: rec.draftEditCount || 0,
      freeDraftEditsRemaining: policy.freeDraftEditsRemaining,
      isPostSettingRequest: !!policy.isPostSettingRequest,
      displayStatus: mapDisplayStatusForPartner_(rec.settingStatus, found.source, rec.settingConfirmed === true),
      createdAt: rec.createdAt || "",
      originalCreatedAt: rec.originalCreatedAt || rec.createdAt || "",
      completedAt: rec.completedAt || "",
      completedAtMs: rec.completedAtMs || 0,
      cloudSavedAt: rec.cloudSavedAt || "",
      postCompleteEditCount: rec.postCompleteEditCount || 0,
      freeEditUsedAt: rec.freeEditUsedAt || "",
      paidRevisionHistory: rec.paidRevisionHistory || [],
      lastPartnerDiff: rec.lastPartnerDiff || null,
      createdBy: resolvedGetActors.createdBy,
      lastModifiedBy: resolvedGetActors.lastModifiedBy,
      confirmedBy: resolvedGetActors.confirmedBy,
      actorHistory: resolvedGetActors.actorHistory,
      partnerEditUrl: buildPartnerEditUrl_(fileId)
    },
    revisionPolicy: policy,
    user: {
      kakao_user_id: caller.kakaoId,
      name: caller.name,
      role: caller.role,
      tier: caller.tier,
      channelName: caller.channelName,
      isAdmin: !!(caller.isAdmin === true)
    },
    quota: effectiveQuota
  };
  if (isAdminPreview && ownerPreviewCtx) {
    resp.ownerDisplay = ownerPreviewCtx.ownerDisplay;
  }
  return resp;
}

var PARTNER_REVISION_REQ_CACHE_ = {};

function getCachedPartnerRevisionResult_(requestId) {
  var rid = cellToCleanString_(requestId || "");
  if (!rid) return null;
  var cacheKey = "GMT_REV_REQ_" + rid.slice(0, 64);
  if (PARTNER_REVISION_REQ_CACHE_[cacheKey]) {
    try {
      return JSON.parse(JSON.stringify(PARTNER_REVISION_REQ_CACHE_[cacheKey]));
    } catch (eMem) {}
  }
  try {
    if (typeof CacheService !== "undefined" && CacheService && typeof CacheService.getScriptCache === "function") {
      var raw = CacheService.getScriptCache().get(cacheKey);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.ok) return parsed;
      }
    }
  } catch (eCache) {}
  return null;
}

function cachePartnerRevisionResult_(requestId, resultObj) {
  var rid = cellToCleanString_(requestId || "");
  if (!rid || !resultObj || !resultObj.ok) return;
  var cacheKey = "GMT_REV_REQ_" + rid.slice(0, 64);
  try {
    PARTNER_REVISION_REQ_CACHE_[cacheKey] = JSON.parse(JSON.stringify(resultObj));
  } catch (eMem) {}
  try {
    if (typeof CacheService !== "undefined" && CacheService && typeof CacheService.getScriptCache === "function") {
      CacheService.getScriptCache().put(cacheKey, JSON.stringify(resultObj), 180);
    }
  } catch (eCache) {}
}

function syncTargetRowAndChannelUsageFast_(ss, cSheet, cSchema, found, rec, currentMonth, creditCost) {
  var cRecs = (found && found.combined && Array.isArray(found.combined.controlRecords)) ? found.combined.controlRecords : [];
  var hRecs = (found && found.combined && Array.isArray(found.combined.historyRecords)) ? found.combined.historyRecords : [];
  var combinedRecs = cRecs.concat(hRecs);
  var usageState = computeCombinedUserAndChannelUsage_(combinedRecs, currentMonth);
  var chUsageMap = usageState.byChannel || {};
  var targetIdx = -1;
  for (var i = 0; i < combinedRecs.length; i++) {
    if (combinedRecs[i] === rec || (combinedRecs[i] && combinedRecs[i].fileId === rec.fileId)) {
      targetIdx = i;
      break;
    }
  }
  var uKey = (targetIdx !== -1 && usageState.recToUserKey) ? usageState.recToUserKey[targetIdx] : "";
  var uBucket = uKey ? usageState.byUserKey[uKey] : null;
  var effMon = uBucket ? uBucket.monthlyUsed : getEffectiveRecordMonthly_(rec, currentMonth);
  var effTot = uBucket ? uBucket.totalUsed : rec.personalTotalUsed;
  var effFree = uBucket ? (uBucket.personalFreeActions || 0) : (rec.personalFreeActions || 0);
  rec.personalTotalUsed = effTot;
  rec.personalFreeActions = effFree;
  if (rec.activeMonth === currentMonth || effMon > 0) {
    rec.personalMonthlyUsed = effMon;
  }
  var normCk = normalizeChannelKey_(rec.channelName, rec.channelId);
  rec.channelKey = isUnassignedChannelKey_(normCk) ? "" : normCk;
  var chBucket = (rec.plan === TIER_PRO && !isUnassignedChannelKey_(rec.channelKey) && chUsageMap[rec.channelKey]) ? chUsageMap[rec.channelKey] : null;
  if (chBucket) {
    rec.channelMonthlyUsed = chBucket.totalMonthlyUsed;
    rec.masterMonthlyUsed = chBucket.masterMonthlyUsed;
    rec.adminMonthlyUsed = chBucket.adminMonthlyUsed;
    rec.channelMemberCount = chBucket.memberCount;
  } else {
    rec.channelMonthlyUsed = effMon;
    rec.masterMonthlyUsed = (rec.role === ROLE_MASTER) ? effMon : 0;
    rec.adminMonthlyUsed = (rec.role === ROLE_ADMIN) ? effMon : 0;
    rec.channelMemberCount = 1;
  }
  var targetUsageText = formatUsageDisplay_(rec.plan, effTot, effMon, rec.channelMonthlyUsed, rec.channelMemberCount, effFree);
  cSheet.getRange(rec.rowNum, 1, 1, cSchema.colCount).setValues([serializeControlRow_(rec, cSchema, targetUsageText)]);

  // V8.0: 유료 차감(creditCost > 0)뿐 아니라 차감 0회 무료 수정·확정 참여 시에도 동일 PRO 채널 멤버 행의 사용횟수·메타를 즉시 동기화
  if (cSchema.map.usage !== -1 && rec.plan === TIER_PRO && !isUnassignedChannelKey_(rec.channelKey)) {
    var usageCol1 = cSchema.map.usage + 1;
    var sysMetaCol1 = (cSchema.map.sysMeta !== -1) ? (cSchema.map.sysMeta + 1) : -1;
    for (var ci = 0; ci < cRecs.length; ci++) {
      var peer = cRecs[ci];
      if (!peer || peer.rowNum === rec.rowNum || !peer.rowNum) continue;
      var peerCk = normalizeChannelKey_(peer.channelName, peer.channelId);
      if (isSameChannel_(rec.channelKey, rec.channelId, peerCk, peer.channelId)) {
        var peerKey = usageState.recToUserKey ? usageState.recToUserKey[ci] : "";
        var peerBucket = peerKey ? usageState.byUserKey[peerKey] : null;
        var peerMon = peerBucket ? peerBucket.monthlyUsed : getEffectiveRecordMonthly_(peer, currentMonth);
        var peerTot = peerBucket ? peerBucket.totalUsed : peer.personalTotalUsed;
        var peerFree = peerBucket ? (peerBucket.personalFreeActions || 0) : (peer.personalFreeActions || 0);
        peer.personalMonthlyUsed = peerMon;
        peer.personalTotalUsed = peerTot;
        peer.personalFreeActions = peerFree;
        if (chBucket) {
          peer.channelMonthlyUsed = chBucket.totalMonthlyUsed;
          peer.masterMonthlyUsed = chBucket.masterMonthlyUsed;
          peer.adminMonthlyUsed = chBucket.adminMonthlyUsed;
          peer.channelMemberCount = chBucket.memberCount;
        }
        var peerUsageText = formatUsageDisplay_(
          peer.plan,
          peerTot,
          peerMon,
          chBucket ? chBucket.totalMonthlyUsed : peerMon,
          chBucket ? chBucket.memberCount : 1,
          peerFree
        );
        cSheet.getRange(peer.rowNum, usageCol1).setValue(peerUsageText);
        if (sysMetaCol1 !== -1) {
          cSheet.getRange(peer.rowNum, sysMetaCol1).setValue(buildSysMetaJson_(peer));
        }
      }
    }
  }
}

/**
 * [V6.0/V7.5] 파트너 셀프 수정 제출 (doPost action="submit_partner_revision")
 * - requestId 중복 클릭 방지 + 사진 4종/추가 요청 메모/텍스트 전체 정확 Diff (변경 항목 0건 버그 근본 해결)
 * - 운영자 플랜(plan === '운영자') 무제한 차감 0회 정합 + 타깃 행 고속 업데이트 (타임아웃 근본 해결)
 * - LockService 임계 구간 최소화 (구글챗 웹훅은 락 해제 후 try/catch 실행)
 */
function handleSubmitPartnerRevision_(body) {
  var req = body || {};
  var callerAuth = resolvePartnerCallerAuth_(req);
  if (!callerAuth.ok) {
    return callerAuth;
  }

  var fileId = cellToCleanString_(req.fileId || "");
  if (!fileId) {
    return { ok: false, error: "수정할 캠페인 fileId가 필요합니다." };
  }

  var requestId = cellToCleanString_(req.requestId || "");
  if (requestId) {
    var cachedRes = getCachedPartnerRevisionResult_(requestId);
    if (cachedRes) {
      cachedRes.deduplicated = true;
      return cachedRes;
    }
  }

  var nowMs = (typeof req.nowMs === "number" && Number.isFinite(req.nowMs) && req.nowMs > 0)
    ? req.nowMs
    : new Date().getTime();
  var nowDate = new Date(nowMs);
  var tsShort = formatDateKst_(nowDate, "yyyy-MM-dd HH:mm");
  var currentMonth = formatDateKst_(nowDate, "yyyy-MM");
  var partnerMemo = sanitizeBannedTermServer_(cellToCleanString_(req.partnerRevisionMemo || req.memo || ""));

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(8000);
  if (locked === false) {
    return buildServerBusyResponse_();
  }
  var pendingChatMsg = "";
  var finalResponse = null;

  try {
    var cSheet = getOrInitControlSheet_();
    if (!cSheet) {
      return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
    }
    var ss = (typeof cSheet.getParent === "function") ? (cSheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
    var caller = resolveCallerContextFromSheets_(ss, cSheet, callerAuth, currentMonth);
    var found = findCampaignRecordByFileId_(ss, cSheet, fileId);
    if (!found || !found.record) {
      return { ok: false, notFound: true, code: "NOT_FOUND", error: "해당 캠페인(" + fileId + ")을 찾을 수 없습니다." };
    }

    var rec = found.record;
    if (!canPartnerAccessCampaignRecord_(caller, rec)) {
      if (caller.isAdmin === true) {
        return {
          ok: false,
          forbidden: true,
          adminReadOnly: true,
          code: "ADMIN_READONLY_PREVIEW",
          message: "운영자 읽기·체험 모드에서는 제출이나 횟수 차감이 실행되지 않습니다.",
          error: "운영자 읽기·체험 모드에서는 제출이나 횟수 차감이 실행되지 않습니다."
        };
      }
      return {
        ok: false,
        forbidden: true,
        code: "FORBIDDEN",
        error: "이 캠페인을 수정할 권한이 없습니다."
      };
    }

    var policy = evaluatePartnerRevisionPolicy_(rec, nowMs);
    var isOperatorAccount = isOperatorTier_(caller.tier) || (caller.isAdmin === true && isOperatorTier_(rec.plan));
    var effectiveCreditCost = isOperatorAccount ? 0 : policy.creditCost;

    // 유료 수정(1회 차감) 시 당월 잔여 한도 강제 검증 (운영자 무제한/관리자 프리패스는 예외 없이 즉시 통과)
    if (effectiveCreditCost > 0 && !caller.isAdminBypass && !isOperatorAccount) {
      if (!caller.quota.allowed || Number(caller.quota.remaining) <= 0) {
        return {
          ok: false,
          quotaExceeded: true,
          code: "QUOTA_EXCEEDED",
          revisionPolicy: policy,
          quota: caller.quota,
          error: caller.quota.message || "이번 달 사용 한도가 모두 소진되어 유료 수정을 제출할 수 없습니다."
        };
      }
    }

    // 기존 드라이브 JSON 로드 + 서버단 안전 패치 (알림톡 고정 영역 잠금!) + 사진·메모 포함 정확 diff 산출
    var driveFile = DriveApp.getFileById(fileId);
    var beforeJson = JSON.parse(driveFile.getBlob().getDataAsString("UTF-8"));
    var patchObj = (req.patch && typeof req.patch === "object") ? req.patch : {};
    var prevMemo = cellToCleanString_(
      (beforeJson && beforeJson._partner_revision && beforeJson._partner_revision.partnerRevisionMemo) ||
      rec.revisionMemo || ""
    );
    var afterJson = applyPartnerEditsServerSafe_(beforeJson, patchObj);
    var diff = computePartnerDiffServer_(beforeJson, afterJson, {
      partnerMemo: partnerMemo,
      beforeMemo: prevMemo,
      patchPhotos: (patchObj && patchObj.photos) ? patchObj.photos : null,
      photoChanges: (req.photoChanges && typeof req.photoChanges === "object") ? req.photoChanges : null,
      clientChangedFields: Array.isArray(req.changedFields) ? req.changedFields : null
    });

    var revRoleDir = buildMemberRoleDirectory_((found.combined && found.combined.combinedRecords) ? found.combined.combinedRecords : [rec]);
    var revActorRole = resolveActorRoleFromDirectory_({
      actorKakaoId: caller.kakaoId || "",
      actorPhone: caller.phone || "",
      actorName: caller.name || "파트너",
      actorRole: caller.role,
      plan: caller.tier,
      isAdmin: caller.isAdmin === true
    }, revRoleDir, rec);
    var revActorEntry = buildActorEntry_("submit_partner_revision", {
      actorKakaoId: caller.kakaoId || "",
      actorPhone: caller.phone || "",
      actorName: caller.name || "파트너",
      actorNickname: caller.kakaoNickname || "",
      actorRole: revActorRole,
      plan: caller.tier
    }, {
      at: tsShort,
      charged: effectiveCreditCost > 0 ? 1 : 0,
      changedCount: diff.changedCount
    });
    if (!rec.createdBy && rec.realName) {
      rec.createdBy = buildActorEntry_("submit_campaign", {
        actorKakaoId: rec.kakaoId || "",
        actorPhone: rec.phone || "",
        actorName: rec.realName,
        actorNickname: rec.kakaoNickname || "",
        actorRole: resolveActorRoleFromDirectory_({
          actorKakaoId: rec.kakaoId || "",
          actorPhone: rec.phone || "",
          actorName: rec.realName,
          actorRole: rec.role,
          plan: rec.plan,
          isAdminOperator: rec.isAdminOperator
        }, revRoleDir, rec),
        plan: rec.plan
      }, { at: rec.originalCreatedAt || rec.createdAt || tsShort, charged: 1, changedCount: 0 });
    }
    recordActorAction_(rec, revActorEntry, revRoleDir);

    var revisionRecord = {
      revisedAt: tsShort,
      revisedByName: revActorEntry.actorName,
      revisedByRole: revActorEntry.actorRole,
      revisedByKakaoId: revActorEntry.actorKakaoId,
      revisedByPhone: revActorEntry.actorPhone,
      revisedByNickname: revActorEntry.actorNickname,
      createdBy: rec.createdBy || null,
      lastModifiedBy: revActorEntry,
      confirmedBy: rec.confirmedBy || null,
      actorEntry: revActorEntry,
      partnerRevisionMemo: partnerMemo,
      changedPaths: diff.changedPaths,
      changedLabels: diff.changedLabels,
      summaryText: diff.summaryText,
      beforeMap: diff.beforeMap,
      afterMap: diff.afterMap,
      storagePathMap: diff.storagePathMap,
      substantivePaths: diff.substantivePaths,
      whitespaceOnlyPaths: diff.whitespaceOnlyPaths,
      changedCount: diff.changedCount,
      creditCost: effectiveCreditCost,
      policyPhase: isOperatorAccount ? "OPERATOR_UNLIMITED" : policy.phase,
      requestId: requestId || "",
      acknowledged: false
    };
    afterJson._partner_revision = revisionRecord;
    appendActorHistoryToCampaignJson_(afterJson, revActorEntry, rec);
    driveFile.setContent(JSON.stringify(afterJson, null, 2));

    // 원본 생성월 보존 (originalCreatedAt) + V6.4 차감/시안 카운터 반영
    if (!rec.originalCreatedAt) {
      rec.originalCreatedAt = rec.createdAt || tsShort;
    }
    rec.createdAt = tsShort;
    rec.createdAtMs = nowMs;
    var nextSettingStatus = policy.isPostSettingRequest ? CONFIRM_REVISION_REQUESTED : CONFIRM_DRAFT_REVISION;
    rec.settingStatus = nextSettingStatus;
    var bizAfter = extractCampaignBusinessMeta_(afterJson);
    if (bizAfter.campaignTitle) rec.campaignTitle = bizAfter.campaignTitle;
    if (bizAfter.campaignSummary) rec.campaignSummary = bizAfter.campaignSummary;
    if (bizAfter.appliedQuestions) rec.appliedQuestions = bizAfter.appliedQuestions;
    if (partnerMemo) {
      rec.revisionMemo = partnerMemo;
      rec.partnerRequest = partnerMemo;
    }

    if (!policy.isPostSettingRequest) {
      rec.draftEditCount = Math.max(0, parseInt(rec.draftEditCount, 10) || 0) + 1;
      if (effectiveCreditCost > 0) {
        if (!Array.isArray(rec.paidRevisionHistory)) rec.paidRevisionHistory = [];
        rec.paidRevisionHistory.push(tsShort);
      }
    } else {
      rec.settingConfirmed = true;
      rec.postCompleteEditCount = Math.max(0, parseInt(rec.postCompleteEditCount, 10) || 0) + 1;
      if (effectiveCreditCost > 0) {
        if (!Array.isArray(rec.paidRevisionHistory)) rec.paidRevisionHistory = [];
        rec.paidRevisionHistory.push(tsShort);
      }
    }

    // 시트 _SYS_META에는 경량 diff 요약 저장 (셀 용량 보호)
    var compactBefore = {};
    var cKeys = diff.changedPaths.slice(0, 30);
    for (var ck = 0; ck < cKeys.length; ck++) {
      compactBefore[cKeys[ck]] = diff.beforeMap[cKeys[ck]] || "";
    }
    rec.lastPartnerDiff = {
      changedPaths: diff.changedPaths.slice(0, 50),
      changedLabels: diff.changedLabels.slice(0, 20),
      summaryText: diff.summaryText,
      beforeMap: compactBefore,
      changedCount: diff.changedCount,
      revisedAt: tsShort,
      partnerRevisionMemo: partnerMemo.slice(0, 500),
      revisedByName: caller.name || "파트너",
      revisedByRole: caller.role || ROLE_MASTER,
      creditCost: effectiveCreditCost,
      acknowledged: false
    };

    var phaseLogText = isOperatorAccount ? "운영자 무제한" : policy.phase;
    var logLabel = "파트너 셀프 수정 제출 (" + phaseLogText + " · 차감 " + effectiveCreditCost + "회 · 시안수정 " + (rec.draftEditCount || 0) + "회 · 변경 " + diff.changedCount + "건" + (diff.summaryText ? ("[" + diff.summaryText + "]") : "") + " · 수정자: " + (caller.name || "파트너") + ")";
    rec.statusLog = appendLogEntry_(rec.statusLog, logLabel);

    var restoredFromHistory = false;
    var cSchema = getControlSchema_(cSheet);
    var prevNick = sanitizeCorruptedText_(rec.kakaoNickname || "");
    var revNick = sanitizeCorruptedText_(callerAuth.kakaoNickname || req.kakaoNickname || req.kakao_nickname || caller.kakaoNickname || "");
    if (revNick) {
      rec.kakaoNickname = revNick;
    }

    if (found.source === "HISTORY" && found.sheet) {
      // 캠페인접수이력 -> 통합관제탑 복귀 (경량 정렬만 수행해 전체 서식/드롭다운 병목 제거)
      var insertRow = Math.max(cSchema.headerRow + 1, cSheet.getLastRow() + 1);
      ensureSettingStatusValidationV64_(cSheet, insertRow);
      cSheet.getRange(insertRow, 1, 1, cSchema.colCount).setValues([serializeControlRow_(rec, cSchema)]);
      ensureRowDropdowns_(cSheet, insertRow);
      enforceCompactControlTowerRow_(cSheet, insertRow);
      if (typeof found.sheet.deleteRow === "function") {
        found.sheet.deleteRow(rec.rowNum);
      }
      restoredFromHistory = true;
      sortAndGroupControlTowerRows(cSheet, { lightweight: true });
    } else {
      // [V7.5 고속 경로] 해당 캠페인 행(및 동일 PRO 채널 사용횟수 셀)만 타깃 업데이트 + 숨김 해제
      syncTargetRowAndChannelUsageFast_(ss, cSheet, cSchema, found, rec, currentMonth, effectiveCreditCost);
      if (rec.rowNum > cSchema.headerRow && typeof cSheet.showRows === "function") {
        try { cSheet.showRows(rec.rowNum, 1); } catch (eShowRev) {}
      }
    }

    // [V10.5.2] 회원·리드원장 진행단계 동기화 (수정요청 / 시안수정요청)
    if (ss && (rec.kakaoId || isValidPhoneForMatch_(rec.phone))) {
      try {
        upsertMemberLedgerRow_(ss, {
          kakaoId: rec.kakaoId,
          phone: rec.phone,
          name: rec.realName || caller.name,
          channelName: rec.channelName,
          plan: rec.plan,
          stage: nextSettingStatus,
          latestCampaignTitle: rec.campaignTitle || rec.brandName || rec.channelName,
          latestFileId: fileId,
          nowShort: tsShort
        }, { preserveHigherStage: false });
      } catch (eLedgerRev) {}
    }

    // 닉네임이 새로 보완된 경우에만 백필 실행 (불필요한 양 시트 스캔 생략)
    if (revNick && revNick !== prevNick) {
      backfillMemberKakaoNicknameAcrossSheets_(ss, cSheet, caller.kakaoId, caller.phone, revNick);
    }

    // 갱신 후 최신 쿼터 및 정책 산출
    var callerAfter = resolveCallerContextFromSheets_(ss, cSheet, callerAuth, currentMonth);
    var nextPolicy = evaluatePartnerRevisionPolicy_(rec, nowMs);

    var revTitle1Line = stripRedundantChannelPrefix_(rec.campaignTitle || rec.brandName || rec.channelName || "맞춤 캠페인", rec.channelName);
    var revTag1Line = formatCustomerTag1Line_(caller.name || rec.realName || "고객", caller.phone || rec.phone || "", rec.channelName || "");
    pendingChatMsg = sanitizeSingleLineGChatMessage_("✏️ [수정요청] " + revTag1Line + " · " + revTitle1Line);

    finalResponse = {
      ok: true,
      fileId: fileId,
      requestId: requestId || "",
      settingStatus: nextSettingStatus,
      settingConfirmed: !!(rec.settingConfirmed === true),
      draftEditCount: rec.draftEditCount || 0,
      freeDraftEditsRemaining: nextPolicy.freeDraftEditsRemaining,
      restoredFromHistory: restoredFromHistory,
      creditCost: effectiveCreditCost,
      isOperatorUnlimited: isOperatorAccount,
      revisionPolicy: policy,
      nextRevisionPolicy: nextPolicy,
      postCompleteEditCount: rec.postCompleteEditCount || 0,
      freeEditUsedAt: rec.freeEditUsedAt || "",
      paidRevisionHistory: rec.paidRevisionHistory || [],
      diff: revisionRecord,
      revisedAt: tsShort,
      quota: callerAfter.quota
    };
    if (requestId) {
      cachePartnerRevisionResult_(requestId, finalResponse);
    }
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (eRel) {}
    }
  }

  // [V7.5] 락 해제 후 구글챗 웹훅 전송 (지연·실패 시에도 사용자 응답 차단/에러 유발 절대 금지)
  if (pendingChatMsg) {
    try {
      postGoogleChatWebhook_(pendingChatMsg, -1);
    } catch (chatErr) {}
  }

  return finalResponse;
}

/**
 * [V6.4/V7.5] 파트너 최종 시안 확정 · 세팅 요청 (doPost action="request_admin_setting")
 * - 추가 이용횟수 차감 0회 (최초 캠페인 생성 시 1회 이미 반영됨)
 * - 타깃 행 고속 업데이트 + 락 해제 후 구글챗 알림 (지연·타임아웃 방지)
 */
function handleRequestAdminSetting_(body) {
  var req = body || {};
  var callerAuth = resolvePartnerCallerAuth_(req);
  if (!callerAuth.ok) {
    return callerAuth;
  }

  var fileId = cellToCleanString_(req.fileId || "");
  if (!fileId) {
    return { ok: false, error: "세팅 요청할 캠페인 fileId가 필요합니다." };
  }

  var requestId = cellToCleanString_(req.requestId || "");
  if (requestId) {
    var cachedSetRes = getCachedPartnerRevisionResult_("SET_" + requestId);
    if (cachedSetRes) {
      cachedSetRes.deduplicated = true;
      return cachedSetRes;
    }
  }

  var nowMs = (typeof req.nowMs === "number" && Number.isFinite(req.nowMs) && req.nowMs > 0)
    ? req.nowMs
    : new Date().getTime();
  var nowDate = new Date(nowMs);
  var tsShort = formatDateKst_(nowDate, "yyyy-MM-dd HH:mm");
  var currentMonth = formatDateKst_(nowDate, "yyyy-MM");
  var partnerMemo = sanitizeBannedTermServer_(cellToCleanString_(req.partnerMemo || req.memo || ""));

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(8000);
  if (locked === false) {
    return buildServerBusyResponse_();
  }
  var pendingChatMsg = "";
  var finalResponse = null;

  try {
    var cSheet = getOrInitControlSheet_();
    if (!cSheet) {
      return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
    }
    var ss = (typeof cSheet.getParent === "function") ? (cSheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
    var caller = resolveCallerContextFromSheets_(ss, cSheet, callerAuth, currentMonth);
    var found = findCampaignRecordByFileId_(ss, cSheet, fileId);
    if (!found || !found.record) {
      return { ok: false, notFound: true, code: "NOT_FOUND", error: "해당 캠페인(" + fileId + ")을 찾을 수 없습니다." };
    }

    var rec = found.record;
    if (!canPartnerAccessCampaignRecord_(caller, rec)) {
      if (caller.isAdmin === true) {
        return {
          ok: false,
          forbidden: true,
          adminReadOnly: true,
          code: "ADMIN_READONLY_PREVIEW",
          message: "운영자 읽기·체험 모드에서는 제출이나 횟수 차감이 실행되지 않습니다.",
          error: "운영자 읽기·체험 모드에서는 제출이나 횟수 차감이 실행되지 않습니다."
        };
      }
      return {
        ok: false,
        forbidden: true,
        code: "FORBIDDEN",
        error: "이 캠페인의 세팅을 요청할 권한이 없습니다."
      };
    }

    var setRoleDir = buildMemberRoleDirectory_((found.combined && found.combined.combinedRecords) ? found.combined.combinedRecords : [rec]);
    var requesterLabel = cellToCleanString_(caller.name || caller.kakaoNickname || rec.realName || "파트너");
    var setActorRole = resolveActorRoleFromDirectory_({
      actorKakaoId: caller.kakaoId || "",
      actorPhone: caller.phone || "",
      actorName: requesterLabel,
      actorRole: caller.role,
      plan: caller.tier,
      isAdmin: caller.isAdmin === true
    }, setRoleDir, rec);
    var setActorEntry = buildActorEntry_("request_admin_setting", {
      actorKakaoId: caller.kakaoId || "",
      actorPhone: caller.phone || "",
      actorName: requesterLabel,
      actorNickname: caller.kakaoNickname || "",
      actorRole: setActorRole,
      plan: caller.tier
    }, { at: tsShort, charged: 0, changedCount: 0 });
    if (!rec.createdBy && rec.realName) {
      rec.createdBy = buildActorEntry_("submit_campaign", {
        actorKakaoId: rec.kakaoId || "",
        actorPhone: rec.phone || "",
        actorName: rec.realName,
        actorNickname: rec.kakaoNickname || "",
        actorRole: resolveActorRoleFromDirectory_({
          actorKakaoId: rec.kakaoId || "",
          actorPhone: rec.phone || "",
          actorName: rec.realName,
          actorRole: rec.role,
          plan: rec.plan,
          isAdminOperator: rec.isAdminOperator
        }, setRoleDir, rec),
        plan: rec.plan
      }, { at: rec.originalCreatedAt || rec.createdAt || tsShort, charged: 1, changedCount: 0 });
    }
    recordActorAction_(rec, setActorEntry, setRoleDir);

    // 드라이브 JSON 메타 동기화 (실패 시 시트 기록은 정상 진행)
    try {
      var driveFile = DriveApp.getFileById(fileId);
      if (driveFile) {
        var jsonObj = JSON.parse(driveFile.getBlob().getDataAsString("UTF-8"));
        if (!jsonObj.meta || typeof jsonObj.meta !== "object") jsonObj.meta = {};
        jsonObj.meta.setting_confirmed = true;
        jsonObj.meta.setting_requested_at = tsShort;
        jsonObj.meta.setting_requested_by = requesterLabel;
        jsonObj._setting_confirmation = {
          settingConfirmed: true,
          settingRequestedAt: tsShort,
          settingRequestedBy: requesterLabel,
          confirmedBy: setActorEntry,
          partnerMemo: partnerMemo
        };
        appendActorHistoryToCampaignJson_(jsonObj, setActorEntry, rec);
        driveFile.setContent(JSON.stringify(jsonObj, null, 2));
      }
    } catch (driveSyncErr) {
      Logger.log("[handleRequestAdminSetting_ Drive Sync Warning] " + driveSyncErr);
    }

    if (!rec.originalCreatedAt) {
      rec.originalCreatedAt = rec.createdAt || tsShort;
    }
    rec.settingConfirmed = true;
    rec.settingRequestedAt = tsShort;
    rec.settingRequestedBy = requesterLabel;
    rec.settingStatus = CONFIRM_REQUESTED;
    rec.createdAt = tsShort;
    rec.createdAtMs = nowMs;
    if (partnerMemo) {
      rec.revisionMemo = partnerMemo;
      rec.partnerRequest = partnerMemo;
    }
    rec.statusLog = appendLogEntry_(
      rec.statusLog,
      "파트너 최종 시안 확정 · 세팅 요청 (" + requesterLabel + " / 추가 차감 0회)"
    );

    var prevNick = sanitizeCorruptedText_(rec.kakaoNickname || "");
    var reqNick = sanitizeCorruptedText_(callerAuth.kakaoNickname || req.kakaoNickname || req.kakao_nickname || caller.kakaoNickname || "");
    if (reqNick) {
      rec.kakaoNickname = reqNick;
    }

    var restoredFromHistory = false;
    var cSchema = getControlSchema_(cSheet);

    if (found.source === "HISTORY" && found.sheet) {
      var insertRow = Math.max(cSchema.headerRow + 1, cSheet.getLastRow() + 1);
      ensureSettingStatusValidationV64_(cSheet, insertRow);
      cSheet.getRange(insertRow, 1, 1, cSchema.colCount).setValues([serializeControlRow_(rec, cSchema)]);
      ensureRowDropdowns_(cSheet, insertRow);
      enforceCompactControlTowerRow_(cSheet, insertRow);
      if (typeof found.sheet.deleteRow === "function") {
        found.sheet.deleteRow(rec.rowNum);
      }
      restoredFromHistory = true;
      sortAndGroupControlTowerRows(cSheet, { lightweight: true });
    } else {
      syncTargetRowAndChannelUsageFast_(ss, cSheet, cSchema, found, rec, currentMonth, 0);
      if (rec.rowNum > cSchema.headerRow && typeof cSheet.showRows === "function") {
        try { cSheet.showRows(rec.rowNum, 1); } catch (eShowSet) {}
      }
    }

    if (ss && (rec.kakaoId || isValidPhoneForMatch_(rec.phone))) {
      try {
        upsertMemberLedgerRow_(ss, {
          kakaoId: rec.kakaoId,
          phone: rec.phone,
          name: rec.realName || requesterLabel,
          channelName: rec.channelName,
          plan: rec.plan,
          stage: CONFIRM_REQUESTED,
          latestCampaignTitle: rec.campaignTitle || rec.brandName || rec.channelName,
          latestFileId: fileId,
          nowShort: tsShort
        }, { preserveHigherStage: false });
      } catch (eLedgerSet) {}
    }

    if (reqNick && reqNick !== prevNick) {
      backfillMemberKakaoNicknameAcrossSheets_(ss, cSheet, caller.kakaoId, caller.phone, reqNick);
    }

    var callerAfter = resolveCallerContextFromSheets_(ss, cSheet, callerAuth, currentMonth);
    var nextPolicy = evaluatePartnerRevisionPolicy_(rec, nowMs);

    var setTitle1Line = stripRedundantChannelPrefix_(rec.campaignTitle || rec.brandName || rec.channelName || "맞춤 캠페인", rec.channelName);
    var setTag1Line = formatCustomerTag1Line_(requesterLabel || rec.realName || "고객", caller.phone || rec.phone || "", rec.channelName || "");
    var setIsPaid = isPaidTier_(rec.plan);
    pendingChatMsg = sanitizeSingleLineGChatMessage_(
      (setIsPaid ? "👑 [유료의뢰] " : "🚨 [세팅요청] ") + setTag1Line + " · " + setTitle1Line + (setIsPaid ? " (패스트트랙)" : " (무료첫세팅)")
    );

    finalResponse = {
      ok: true,
      fileId: fileId,
      requestId: requestId || "",
      settingStatus: CONFIRM_REQUESTED,
      settingConfirmed: true,
      settingRequestedAt: tsShort,
      settingRequestedBy: requesterLabel,
      creditCost: 0,
      restoredFromHistory: restoredFromHistory,
      revisionPolicy: nextPolicy,
      quota: callerAfter.quota
    };
    if (requestId) {
      cachePartnerRevisionResult_("SET_" + requestId, finalResponse);
    }
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (eRel) {}
    }
  }

  if (pendingChatMsg) {
    try {
      postGoogleChatWebhook_(pendingChatMsg, -1);
    } catch (chatErr) {}
  }

  return finalResponse;
}

/**
 * [V7.1] 사본 복제 제목 생성기 — 중복 '(사본)' 방지 및 무제/레거시 '캠페인 (ID)' null-safe 처리
 */
function buildClonedCampaignTitle_(rawTitle, fallbackChannelName) {
  var clean = sanitizeBannedTermServer_(cellToCleanString_(rawTitle || ""));
  if (/^캠페인\s*\([A-Za-z0-9_-]{4,}\)$/.test(clean)) {
    clean = "";
  }
  if (!clean) {
    var ch = sanitizeBannedTermServer_(cellToCleanString_(fallbackChannelName || ""));
    clean = ch ? (ch + " 캠페인") : "캠페인";
  }
  if (/\(사본\)\s*$/.test(clean)) {
    clean = clean.replace(/\s*\(사본\)\s*$/, "").trim();
    if (!clean) clean = "캠페인";
  }
  var suffix = " (사본)";
  var maxBaseLen = 30 - suffix.length;
  var base = clean.length > maxBaseLen ? clean.slice(0, maxBaseLen).trim() : clean;
  if (!base) base = "캠페인";
  return base + suffix;
}

/**
 * [V7.1] 과거 캠페인 원클릭 복제 생성 (doPost action="clone_partner_campaign")
 * - ① 소유권/비소유 운영자 차단 -> ② 월간 한도 최우선 검사(초과 시 파일/시트/알림 0건)
 * - ③ 5대 탭 깊은 복사 + '(사본)' 명명 + 시안검토중/무료수정 3회 초기화
 * - ④ 관제탑 구글챗 [신규 인터뷰 접수] 오발송 완전 차단
 */
function handleClonePartnerCampaign_(body) {
  var req = body || {};
  var callerAuth = resolvePartnerCallerAuth_(req);
  if (!callerAuth.ok) {
    return callerAuth;
  }

  var sourceFileId = cellToCleanString_(req.sourceFileId || req.fileId || "");
  if (!sourceFileId) {
    return { ok: false, code: "INVALID_PARAM", message: "복제할 원본 캠페인 sourceFileId가 필요합니다.", error: "복제할 원본 캠페인 sourceFileId가 필요합니다." };
  }

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(8000);
  if (locked === false) {
    return buildServerBusyResponse_();
  }

  try {
    var currentMonth = getCurrentYearMonth_();
  var cSheet = getOrInitControlSheet_();
  var ss = (cSheet && typeof cSheet.getParent === "function") ? (cSheet.getParent() || getControlSpreadsheet_()) : getControlSpreadsheet_();
  var caller = resolveCallerContextFromSheets_(ss, cSheet, callerAuth, currentMonth);
  var found = findCampaignRecordByFileId_(ss, cSheet, sourceFileId);
  if (!found || !found.record) {
    return { ok: false, notFound: true, code: "NOT_FOUND", message: "복제할 원본 캠페인을 찾을 수 없습니다.", error: "복제할 원본 캠페인을 찾을 수 없습니다." };
  }

  // (1) 소유권 검증 최우선 (비소유 운영자: ADMIN_READONLY_PREVIEW / 타인: FORBIDDEN)
  if (!canPartnerAccessCampaignRecord_(caller, found.record)) {
    if (caller.isAdmin === true) {
      return {
        ok: false,
        forbidden: true,
        adminReadOnly: true,
        code: "ADMIN_READONLY_PREVIEW",
        message: "운영자 읽기·체험 모드에서는 제출이나 횟수 차감이 실행되지 않습니다.",
        error: "운영자 읽기·체험 모드에서는 제출이나 횟수 차감이 실행되지 않습니다."
      };
    }
    return {
      ok: false,
      forbidden: true,
      code: "FORBIDDEN",
      message: "원본 캠페인을 복제할 권한이 없습니다.",
      error: "원본 캠페인을 복제할 권한이 없습니다."
    };
  }

  // (2) 월간 이용횟수 한도 최우선 검사 (Fail-Fast: 초과 시 드라이브 0건 · 시트 0건 · 구글챗 0건)
  if (!caller.isAdminBypass) {
    var preCallerQuota = caller.quota || null;
    if (!preCallerQuota || !preCallerQuota.allowed || Number(preCallerQuota.remaining) <= 0) {
      var qMsg = (preCallerQuota && preCallerQuota.message)
        ? preCallerQuota.message
        : "이번 달 이용횟수를 모두 사용했습니다.";
      return {
        ok: false,
        quotaExceeded: true,
        code: "QUOTA_EXCEEDED",
        tier: preCallerQuota ? preCallerQuota.tier : caller.tier,
        role: caller.role,
        channelName: caller.channelName,
        quota: preCallerQuota,
        message: qMsg,
        error: qMsg,
        ctaType: preCallerQuota ? preCallerQuota.ctaType : "UPGRADE"
      };
    }
  }

  // (3) 원본 5대 탭 JSON null-safe 깊은 복사
  var srcPayload = {};
  try {
    var srcFile = DriveApp.getFileById(sourceFileId);
    var rawJsonStr = srcFile.getBlob().getDataAsString("UTF-8");
    var parsedSrc = rawJsonStr ? JSON.parse(rawJsonStr) : {};
    srcPayload = (parsedSrc && typeof parsedSrc === "object") ? parsedSrc : {};
  } catch (readErr) {
    return {
      ok: false,
      code: "SOURCE_READ_ERROR",
      message: "원본 캠페인 데이터를 불러오지 못했습니다.",
      error: "원본 캠페인 데이터를 불러오지 못했습니다: " + readErr
    };
  }

  var clonedPayload = JSON.parse(JSON.stringify(srcPayload));
  if (req.patch && typeof req.patch === "object") {
    clonedPayload = applyPartnerEditsServerSafe_(clonedPayload, req.patch);
  }
  delete clonedPayload._partner_revision;
  if (!clonedPayload.meta || typeof clonedPayload.meta !== "object") clonedPayload.meta = {};
  clonedPayload.meta.cloned_from_file_id = sourceFileId;
  clonedPayload.meta.cloned_at = formatDateKst_(new Date(), "yyyy-MM-dd HH:mm");
  clonedPayload.meta.is_clone = true;

  if (!clonedPayload.tab1_basic_settings || typeof clonedPayload.tab1_basic_settings !== "object") {
    clonedPayload.tab1_basic_settings = {};
  }
  if (!clonedPayload.tab1_landing || typeof clonedPayload.tab1_landing !== "object") {
    clonedPayload.tab1_landing = {};
  }

  var explicitTitle = cellToCleanString_(req.newTitle || "");
  var origTitle = cellToCleanString_(
    clonedPayload.tab1_landing.admin_title ||
    clonedPayload.tab1_basic_settings.title_30chars ||
    found.record.campaignTitle ||
    ""
  );
  var finalTitle = explicitTitle
    ? sanitizeBannedTermServer_(explicitTitle).slice(0, 30)
    : buildClonedCampaignTitle_(origTitle, found.record.channelName || caller.channelName || "");

  clonedPayload.tab1_basic_settings.title_30chars = finalTitle;
  clonedPayload.tab1_landing.admin_title = finalTitle;

  // (4) 시트/드라이브 저장 (구글챗 신규 인터뷰 접수 알림 완전 차단 + 시안검토중 상태 강제 초기화)
  var submitRes = handleSubmitCampaign_({
    action: "submit_campaign",
    actorAction: "clone_partner_campaign",
    userToken: req.userToken || "",
    adminBypass: caller.isAdminBypass,
    kakao_user_id: caller.kakaoId,
    name: caller.name,
    kakaoNickname: caller.kakaoNickname,
    phone: caller.phone,
    channelName: caller.channelName || found.record.channelName || "",
    role: caller.role,
    clonedFromFileId: sourceFileId,
    isCloneSubmit: true,
    skipGoogleChatAlert: true,
    forceDraftReviewStatus: true,
    minCreatedAtMs: found.record.createdAtMs || 0,
    payload: clonedPayload
  }, { skipLock: true });

  if (submitRes && submitRes.ok) {
    var newFileId = submitRes.fileId;
    var nowMs = new Date().getTime();
    var clonedPolicy = evaluatePartnerRevisionPolicy_({
      settingStatus: CONFIRM_DRAFT_REVIEW,
      settingConfirmed: false,
      draftEditCount: 0,
      postCompleteEditCount: 0
    }, nowMs);
    var authorRole = normalizeRole_(submitRes.role || caller.role, submitRes.tier || caller.tier);
    var authorName = cellToCleanString_(caller.name || caller.kakaoNickname || "파트너");
    var createdShort = formatDateKst_(new Date(), "yyyy-MM-dd HH:mm");
    var clonedCard = {
      fileId: newFileId,
      title: finalTitle,
      channelName: submitRes.channelName || caller.channelName || found.record.channelName || "",
      industry: found.record.industry || "",
      authorName: authorName,
      authorRole: authorRole,
      authorRoleText: authorRole + " " + authorName,
      authorRoleBadge: (authorRole === ROLE_ADMIN ? "↳ 관리자 " : "👑 마스터 ") + authorName,
      createdBy: buildActorEntry_("clone_partner_campaign", {
        actorKakaoId: caller.kakaoId || "",
        actorPhone: caller.phone || "",
        actorName: authorName,
        actorNickname: caller.kakaoNickname || "",
        actorRole: resolveActorRoleLabel_(authorRole, submitRes.tier || caller.tier, caller.isAdmin === true),
        plan: submitRes.tier || caller.tier
      }, { at: createdShort, charged: isOperatorTier_(submitRes.tier || caller.tier) ? 0 : 1, changedCount: 0 }),
      lastModifiedBy: null,
      confirmedBy: null,
      actorHistory: [],
      createdAt: createdShort,
      updatedAt: createdShort,
      originalCreatedAt: createdShort,
      completedAt: "",
      completedAtMs: 0,
      cloudSavedAt: "",
      month: currentMonth,
      settingStatus: CONFIRM_DRAFT_REVIEW,
      settingConfirmed: false,
      settingRequestedAt: "",
      draftEditCount: 0,
      draftRevisionCount: 0,
      freeDraftEditsRemaining: clonedPolicy.freeDraftEditsRemaining,
      isPostSettingRequest: false,
      displayStatus: mapDisplayStatusForPartner_(CONFIRM_DRAFT_REVIEW, "CONTROL", false),
      sheetSource: "CONTROL",
      plan: formatPlanDisplay_(submitRes.tier || caller.tier),
      postCompleteEditCount: 0,
      freeEditAvailable: true,
      revisionPolicy: clonedPolicy,
      partnerEditUrl: buildPartnerEditUrl_(newFileId),
      hasPartnerDiff: false,
      partnerRevisionMemo: "",
      clonedFromFileId: sourceFileId
    };
    submitRes.campaignId = newFileId;
    submitRes.campaignTitle = finalTitle;
    submitRes.clonedFromFileId = sourceFileId;
    submitRes.settingStatus = CONFIRM_DRAFT_REVIEW;
    submitRes.settingConfirmed = false;
    submitRes.draftRevisionCount = 0;
    submitRes.freeDraftEditsRemaining = clonedPolicy.freeDraftEditsRemaining;
    submitRes.campaign = clonedCard;
  }
  return submitRes;
  } finally {
    if (locked) {
      lock.releaseLock();
    }
  }
}

/* =========================================================================
 * V9.0 경량 URL 텍스트 추출 액션 (scanReferenceUrl) & SSRF 방어 헬퍼
 * ========================================================================= */
var MAX_SCAN_CHARS = 2000;
var MAX_SCAN_RAW_HTML_CHARS = 180000;
var MIN_VALID_SCAN_CHARS = 80;

function isBlockedPrivateIpOrHost_(hostRaw) {
  var host = String(hostRaw || "").trim().toLowerCase();
  if (!host) return true;
  // Strip IPv6 brackets
  if (host.charAt(0) === "[" && host.charAt(host.length - 1) === "]") {
    host = host.slice(1, -1);
  }
  // Remove trailing dot
  host = host.replace(/\.+$/, "");
  if (!host) return true;

  // Block IPv6 loopback, link-local, unique-local, unspecified, IPv4-mapped IPv6
  if (host.indexOf(":") !== -1) {
    if (
      host === "::1" || host === "::" ||
      /^0*:0*:0*:0*:0*:0*:0*:[01]$/.test(host) ||
      /^f[cd][0-9a-f]{2}:/i.test(host) ||
      /^fe[89ab][0-9a-f]:/i.test(host) ||
      /^::ffff:/i.test(host)
    ) {
      return true;
    }
    return true; // Block all raw IPv6 literals for strict SSRF hygiene
  }

  // Block localhost & internal domain suffixes
  if (
    host === "localhost" ||
    host === "metadata" ||
    host === "metadata.google.internal" ||
    host === "instance-data" ||
    /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|arpa|localdomain)$/.test(host)
  ) {
    return true;
  }

  // Block single-label hostnames or pure integer / hex / octal obfuscated IPs
  if (host.indexOf(".") === -1) {
    return true;
  }
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }

  // Check dotted IPv4 (including octal/hex segments)
  var parts = host.split(".");
  var allNumericLike = parts.length === 4 && parts.every(function (p) {
    return /^(?:0x[0-9a-f]+|\d+)$/i.test(p);
  });
  if (allNumericLike) {
    var octets = [];
    for (var i = 0; i < 4; i++) {
      var seg = parts[i];
      var val;
      if (/^0x/i.test(seg)) {
        val = parseInt(seg, 16);
      } else if (seg.length > 1 && seg.charAt(0) === "0") {
        // Octal notation attempt -> block immediately
        return true;
      } else {
        val = parseInt(seg, 10);
      }
      if (isNaN(val) || val < 0 || val > 255) return true;
      octets.push(val);
    }
    var a = octets[0], b = octets[1];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  // Require valid domain characters and alphabetic TLD
  if (!/^[a-z0-9.-]+$/.test(host)) return true;
  var tld = parts[parts.length - 1];
  if (!/^[a-z]{2,24}$/.test(tld)) return true;
  return false;
}

function extractYoutubeVideoId_(rawUrl) {
  var s = String(rawUrl || "").trim();
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) {
    s = "https://" + s.replace(/^\/+/, "");
  }
  var mHost = s.match(/^https?:\/\/([^\/?#]+)([^\s#]*)/i);
  if (!mHost) return "";
  var host = String(mHost[1] || "").toLowerCase().replace(/:\d+$/, "");
  var rest = String(mHost[2] || "");
  if (!/(?:^|\.)(?:youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host)) return "";
  var id = "";
  if (host === "youtu.be" || host === "www.youtu.be") {
    var mShort = rest.match(/^\/([A-Za-z0-9_-]{11})(?:[\/?&#]|$)/);
    if (mShort && mShort[1]) id = mShort[1];
  }
  if (!id) {
    var mWatch = rest.match(/[?&]v=([A-Za-z0-9_-]{11})(?:[&#]|$)/);
    if (mWatch && mWatch[1]) id = mWatch[1];
  }
  if (!id) {
    var mPath = rest.match(/^\/(?:shorts|live|embed|v)\/([A-Za-z0-9_-]{11})(?:[\/?&#]|$)/i);
    if (mPath && mPath[1]) id = mPath[1];
  }
  return id;
}

function isGenericYoutubeShellTitle_(titleRaw) {
  var t = cleanScanPlainText_(titleRaw || "", 300)
    .replace(/\s*[-|:]\s*YouTube\s*$/i, "")
    .trim();
  if (!t) return true;
  var low = t.toLowerCase();
  return (
    low === "youtube" ||
    low === "youtube - broadcast yourself" ||
    low === "youtube - broadcast yourself." ||
    low === "youtube music" ||
    low === "youtube shorts" ||
    low === "유튜브" ||
    low === "home" ||
    low === "watch" ||
    low === "before you continue to youtube" ||
    low === "youtube에 계속하기 전에"
  );
}

function cleanYoutubeTitle_(titleRaw) {
  var t = cleanScanPlainText_(titleRaw || "", 300)
    .replace(/\s*[-|:]\s*YouTube\s*$/i, "")
    .trim();
  if (isGenericYoutubeShellTitle_(t)) return "";
  return t;
}

function isGenericYoutubeBoilerplateDesc_(descRaw) {
  var d = cleanScanPlainText_(descRaw || "", 600).toLowerCase();
  if (!d) return true;
  if (d.indexOf("enjoy the videos and music you love, upload original content") !== -1) return true;
  if (d.indexOf("youtube에서 마음에 드는 동영상과 음악을 감상하고") !== -1) return true;
  if (d.indexOf("share your videos with friends, family, and the world") !== -1) return true;
  return false;
}

function validateAndNormalizeScanUrl_(rawUrl) {
  var input = String(rawUrl || "").trim();
  if (!input) {
    return { ok: false, blocked: true, code: "INVALID_URL", error: "스캔할 URL이 비어 있습니다." };
  }
  if (input.length > 1500) {
    return { ok: false, blocked: true, code: "INVALID_URL", error: "URL 길이가 너무 깁니다." };
  }
  // Reject non-http(s) explicit schemes
  var schemeMatch = input.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (schemeMatch) {
    var scheme = schemeMatch[1].toLowerCase();
    if (scheme !== "http" && scheme !== "https") {
      return { ok: false, blocked: true, code: "SSRF_BLOCKED", error: "http/https 주소만 지원합니다." };
    }
  } else {
    input = "https://" + input.replace(/^\/+/, "");
  }

  var urlMatch = input.match(/^(https?):\/\/([^\/?#]+)([^\s#]*)/i);
  if (!urlMatch) {
    return { ok: false, blocked: true, code: "INVALID_URL", error: "올바른 웹 주소 형식이 아닙니다." };
  }
  var proto = urlMatch[1].toLowerCase();
  var authority = urlMatch[2];
  var restPath = urlMatch[3] || "";

  // Reject userinfo (@) in authority to prevent SSRF parser confusion
  if (authority.indexOf("@") !== -1) {
    return { ok: false, blocked: true, code: "SSRF_BLOCKED", error: "허용되지 않은 주소 형식입니다." };
  }

  var hostOnly = authority;
  var portMatch = authority.match(/^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/);
  if (!portMatch) {
    return { ok: false, blocked: true, code: "INVALID_URL", error: "호스트 형식을 확인할 수 없습니다." };
  }
  hostOnly = String(portMatch[1] || "").toLowerCase();
  var portStr = portMatch[2] || "";
  if (portStr && portStr !== "80" && portStr !== "443") {
    return { ok: false, blocked: true, code: "SSRF_BLOCKED", error: "표준 웹 포트(80/443)만 허용됩니다." };
  }

  if (isBlockedPrivateIpOrHost_(hostOnly)) {
    return { ok: false, blocked: true, code: "SSRF_BLOCKED", error: "내부망 또는 로컬 주소에는 접근할 수 없습니다." };
  }

  var normalizedUrl = proto + "://" + hostOnly + (portStr ? (":" + portStr) : "") + restPath;
  var sourceType = "web";
  var youtubeVideoId = "";

  // 1) Naver Blog normalization -> https://m.blog.naver.com/{blogId}/{logNo}
  if (hostOnly === "blog.naver.com" || hostOnly === "m.blog.naver.com") {
    sourceType = "naver_blog";
    var nbDirect = restPath.match(/^\/([A-Za-z0-9_.-]+)\/(\d+)(?:[\/?]|$)/);
    if (nbDirect) {
      normalizedUrl = "https://m.blog.naver.com/" + nbDirect[1] + "/" + nbDirect[2];
    } else {
      var nbBid = restPath.match(/[?&]blogId=([A-Za-z0-9_.-]+)/i);
      var nbLog = restPath.match(/[?&]logNo=(\d+)/i);
      if (nbBid && nbLog) {
        normalizedUrl = "https://m.blog.naver.com/" + nbBid[1] + "/" + nbLog[1];
      } else if (hostOnly === "blog.naver.com") {
        normalizedUrl = "https://m.blog.naver.com" + restPath;
      }
    }
  } else if (/(?:^|\.)(?:youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(hostOnly)) {
    sourceType = "youtube";
    youtubeVideoId = extractYoutubeVideoId_(normalizedUrl);
    if (youtubeVideoId) {
      normalizedUrl = "https://www.youtube.com/watch?v=" + youtubeVideoId;
    }
  } else if (/(?:^|\.)(?:instagram\.com|instagr\.am)$/.test(hostOnly)) {
    sourceType = "instagram";
  }

  return {
    ok: true,
    sourceType: sourceType,
    normalizedUrl: normalizedUrl,
    host: hostOnly,
    youtubeVideoId: youtubeVideoId
  };
}

function decodeHtmlEntitiesBasic_(str) {
  var s = String(str || "");
  if (!s) return "";
  s = s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, function (_, code) {
      var n = parseInt(code, 10);
      return (n >= 32 && n <= 65535) ? String.fromCharCode(n) : " ";
    })
    .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
      var n = parseInt(hex, 16);
      return (n >= 32 && n <= 65535) ? String.fromCharCode(n) : " ";
    });
  return s;
}

function unescapeJsonStringLiteral_(raw) {
  var s = String(raw || "");
  if (!s) return "";
  try {
    return JSON.parse("\"" + s.replace(/\\"/g, "\\\"").replace(/\r/g, "\\r").replace(/\n/g, "\\n") + "\"");
  } catch (e) {
    return s
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, " ")
      .replace(/\\t/g, " ")
      .replace(/\\"/g, "\"")
      .replace(/\\\\/g, "\\")
      .replace(/\\u([0-9a-fA-F]{4})/g, function (_, h) {
        return String.fromCharCode(parseInt(h, 16));
      });
  }
}

function cleanScanPlainText_(str, maxLen) {
  var s = decodeHtmlEntitiesBasic_(str);
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ");
  s = s.replace(/[ \t\f\v]+/g, " ");
  s = s.replace(/\r?\n\s*/g, "\n");
  s = s.replace(/\n{3,}/g, "\n\n").trim();
  if (maxLen && s.length > maxLen) {
    s = s.slice(0, maxLen).trim();
  }
  return s;
}

function extractMetaTagContent_(html, attrName, attrVal) {
  var safeVal = attrVal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var re1 = new RegExp("<meta[^>]+\\b" + attrName + "\\s*=\\s*[\"']" + safeVal + "[\"'][^>]*\\bcontent\\s*=\\s*[\"']([^\"']*)[\"']", "i");
  var m1 = html.match(re1);
  if (m1 && m1[1]) return cleanScanPlainText_(m1[1], 600);
  var re2 = new RegExp("<meta[^>]+\\bcontent\\s*=\\s*[\"']([^\"']*)[\"'][^>]*\\b" + attrName + "\\s*=\\s*[\"']" + safeVal + "[\"']", "i");
  var m2 = html.match(re2);
  if (m2 && m2[1]) return cleanScanPlainText_(m2[1], 600);
  return "";
}

function stripNonContentHtmlToText_(html) {
  var s = String(html || "");
  s = s.replace(/<!--[\s\S]*?-->/g, " ");
  s = s.replace(/<(script|style|noscript|svg|nav|footer|iframe|template|head)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  s = s.replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)\b[^>]*>/gi, "\n");
  s = s.replace(/<[^>]+>/g, " ");
  return cleanScanPlainText_(s, MAX_SCAN_CHARS);
}

function computeEffectiveScanLength_(title, description, bodySnippet, sourceType) {
  var parts = [title || "", description || "", bodySnippet || ""];
  var seen = {};
  var merged = [];
  for (var i = 0; i < parts.length; i++) {
    var seg = String(parts[i] || "").replace(/\s+/g, " ").trim();
    if (!seg) continue;
    // Strip generic platform suffix noise
    seg = seg
      .replace(/\s*[-|:]\s*(?:YouTube|Instagram|네이버\s*블로그|NAVER\s*Blog)\s*$/gi, "")
      .replace(/^(?:Login\s*[•·-]\s*Instagram|Instagram|YouTube|네이버\s*블로그|로그인)$/gi, "")
      .trim();
    if (!seg) continue;
    var normKey = seg.toLowerCase();
    if (seen[normKey]) continue;
    // Avoid counting exact substring duplicates
    var isDup = false;
    for (var j = 0; j < merged.length; j++) {
      if (merged[j].toLowerCase().indexOf(normKey) !== -1) {
        isDup = true;
        break;
      }
    }
    if (!isDup) {
      seen[normKey] = true;
      merged.push(seg);
    }
  }
  var combined = merged.join(" ").replace(/\s+/g, " ").trim();
  if (sourceType === "instagram" && /(?:login|로그인|계정이\s*없으신가요|sign\s*up)/i.test(combined) && combined.length < 160) {
    return 0;
  }
  return combined.length;
}

function extractYoutubeHtmlMeta_(htmlRaw) {
  var html = String(htmlRaw || "").slice(0, MAX_SCAN_RAW_HTML_CHARS);
  var titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  var titleTag = titleTagMatch ? cleanScanPlainText_(titleTagMatch[1], 300) : "";
  var ogTitle = extractMetaTagContent_(html, "property", "og:title") || extractMetaTagContent_(html, "name", "twitter:title");
  var ogDesc = extractMetaTagContent_(html, "property", "og:description") || extractMetaTagContent_(html, "name", "description") || extractMetaTagContent_(html, "name", "twitter:description");
  var metaAuthor = extractMetaTagContent_(html, "name", "author") || "";

  var ytShortDescMatch = html.match(/"shortDescription"\s*:\s*"((?:\\.|[^"\\])*)"/);
  var ytAttrDescMatch = !ytShortDescMatch ? html.match(/"description"\s*:\s*\{\s*"simpleText"\s*:\s*"((?:\\.|[^"\\])*)"/) : null;
  var ytChannelMatch = html.match(/"ownerChannelName"\s*:\s*"((?:\\.|[^"\\])*)"/) || html.match(/"author"\s*:\s*"((?:\\.|[^"\\])*)"/);
  var ytTitleJsonMatch = html.match(/"videoDetails"\s*:\s*\{[\s\S]{0,600}?"title"\s*:\s*"((?:\\.|[^"\\])*)"/);

  var title = "";
  var candidates = [
    ytTitleJsonMatch && ytTitleJsonMatch[1] ? unescapeJsonStringLiteral_(ytTitleJsonMatch[1]) : "",
    ogTitle,
    titleTag
  ];
  for (var i = 0; i < candidates.length; i++) {
    var cleaned = cleanYoutubeTitle_(candidates[i]);
    if (cleaned) {
      title = cleaned;
      break;
    }
  }

  var author = "";
  var rawAuthor = (ytChannelMatch && ytChannelMatch[1]) ? cleanScanPlainText_(unescapeJsonStringLiteral_(ytChannelMatch[1]), 160) : cleanScanPlainText_(metaAuthor, 160);
  if (rawAuthor && !isGenericYoutubeShellTitle_(rawAuthor)) {
    author = rawAuthor;
  }

  var ytDescRaw = (ytShortDescMatch && ytShortDescMatch[1]) || (ytAttrDescMatch && ytAttrDescMatch[1]) || "";
  var ytDescClean = ytDescRaw ? cleanScanPlainText_(unescapeJsonStringLiteral_(ytDescRaw), MAX_SCAN_CHARS) : "";
  if (isGenericYoutubeBoilerplateDesc_(ytDescClean)) ytDescClean = "";
  var ogDescClean = isGenericYoutubeBoilerplateDesc_(ogDesc) ? "" : cleanScanPlainText_(ogDesc, MAX_SCAN_CHARS);
  var description = ytDescClean || ogDescClean || "";

  return {
    title: title,
    author: author,
    description: description
  };
}

/**
 * V9.6 3단계 YouTube 메타 추출 파이프라인 (Data API v3 -> oEmbed 폴백 -> 보조 HTML 메타 보강)
 * - 데이터센터 IP 봇 차단으로 인한 <title>YouTube</title> 껍데기 제목을 원천 차단하고,
 *   절대 확보된 실제 제목/채널명을 범용 껍데기 문자열로 덮어쓰지 않습니다.
 */
function fetchYoutubeLightweightContext_(urlMeta, fetchOpts) {
  var opts = fetchOpts || {};
  var videoId = (urlMeta && urlMeta.youtubeVideoId) || extractYoutubeVideoId_((urlMeta && urlMeta.normalizedUrl) || "");
  var watchUrl = videoId ? ("https://www.youtube.com/watch?v=" + videoId) : ((urlMeta && urlMeta.normalizedUrl) || "");
  var title = "";
  var author = "";
  var description = "";
  var tags = [];
  var channelId = "";
  var channelDescription = "";
  var pinnedOrTopComments = [];
  var youtubeFetchMethod = "";
  var fetchStatus = 0;

  // [1순위] YouTube Data API v3 (스크립트 속성 YOUTUBE_API_KEY가 설정된 경우)
  var ytApiKey = getProp_("YOUTUBE_API_KEY", "");
  if (ytApiKey && videoId && !opts.skipDataApi) {
    try {
      var apiUrl = "https://www.googleapis.com/youtube/v3/videos?part=snippet&id=" + encodeURIComponent(videoId) + "&key=" + encodeURIComponent(ytApiKey);
      var apiRes = UrlFetchApp.fetch(apiUrl, {
        method: "get",
        muteHttpExceptions: true,
        followRedirects: true
      });
      var apiCode = apiRes && typeof apiRes.getResponseCode === "function" ? Number(apiRes.getResponseCode()) : 0;
      if (apiCode >= 200 && apiCode < 300) {
        fetchStatus = apiCode;
        var apiJson = JSON.parse(String(apiRes.getContentText("UTF-8") || "{}").slice(0, 60000));
        var item = (apiJson && Array.isArray(apiJson.items) && apiJson.items[0]) ? apiJson.items[0] : null;
        var snippet = (item && item.snippet && typeof item.snippet === "object") ? item.snippet : null;
        if (snippet) {
          var apiTitle = cleanYoutubeTitle_(snippet.title || "");
          var apiAuthor = cleanScanPlainText_(snippet.channelTitle || "", 160);
          var apiDesc = cleanScanPlainText_(snippet.description || "", MAX_SCAN_CHARS);
          var apiChannelId = cleanScanPlainText_(snippet.channelId || "", 100);
          if (isGenericYoutubeBoilerplateDesc_(apiDesc)) apiDesc = "";
          if (apiTitle) title = apiTitle;
          if (apiAuthor && !isGenericYoutubeShellTitle_(apiAuthor)) author = apiAuthor;
          if (apiDesc) description = apiDesc;
          if (apiChannelId) channelId = apiChannelId;
          if (Array.isArray(snippet.tags)) {
            for (var ti = 0; ti < snippet.tags.length && tags.length < 20; ti++) {
              var tg = cleanScanPlainText_(snippet.tags[ti], 40);
              if (tg) tags.push(tg);
            }
          }
          if (title || description) {
            youtubeFetchMethod = "data_api_v3";
          }
        }
      }
    } catch (apiErr) {}

    // [V10.1 1단계 경량 확장 A] channelId 확보 시 채널 소개글(channelDescription) 무료 수집
    if (channelId) {
      try {
        var chUrl = "https://www.googleapis.com/youtube/v3/channels?part=snippet&id=" + encodeURIComponent(channelId) + "&key=" + encodeURIComponent(ytApiKey);
        var chRes = UrlFetchApp.fetch(chUrl, {
          method: "get",
          muteHttpExceptions: true,
          followRedirects: true
        });
        var chCode = chRes && typeof chRes.getResponseCode === "function" ? Number(chRes.getResponseCode()) : 0;
        if (chCode >= 200 && chCode < 300) {
          var chJson = JSON.parse(String(chRes.getContentText("UTF-8") || "{}").slice(0, 40000));
          var chItem = (chJson && Array.isArray(chJson.items) && chJson.items[0]) ? chJson.items[0] : null;
          var chSnip = (chItem && chItem.snippet && typeof chItem.snippet === "object") ? chItem.snippet : null;
          if (chSnip && chSnip.description) {
            var chDescClean = cleanScanPlainText_(chSnip.description, 1200);
            if (!isGenericYoutubeBoilerplateDesc_(chDescClean)) {
              channelDescription = chDescClean;
            }
          }
        }
      } catch (chErr) {}
    }

    // [V10.1 1단계 경량 확장 B] commentThreads 상위 5개 댓글 조회 -> 채널 운영자 고정/직접 댓글 우선 추출 (403 commentsDisabled 등 침묵 폴백)
    try {
      var cmtUrl = "https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=" + encodeURIComponent(videoId) + "&maxResults=5&order=relevance&key=" + encodeURIComponent(ytApiKey);
      var cmtRes = UrlFetchApp.fetch(cmtUrl, {
        method: "get",
        muteHttpExceptions: true,
        followRedirects: true
      });
      var cmtCode = cmtRes && typeof cmtRes.getResponseCode === "function" ? Number(cmtRes.getResponseCode()) : 0;
      if (cmtCode >= 200 && cmtCode < 300) {
        var cmtJson = JSON.parse(String(cmtRes.getContentText("UTF-8") || "{}").slice(0, 60000));
        var cmtItems = (cmtJson && Array.isArray(cmtJson.items)) ? cmtJson.items : [];
        var rawComments = [];
        for (var ci = 0; ci < cmtItems.length; ci++) {
          var cItem = cmtItems[ci];
          var topWrap = (cItem && cItem.snippet && cItem.snippet.topLevelComment && cItem.snippet.topLevelComment.snippet)
            ? cItem.snippet.topLevelComment.snippet
            : null;
          if (!topWrap) continue;
          var cText = cleanScanPlainText_(topWrap.textOriginal || topWrap.textDisplay || "", 500);
          if (!cText) continue;
          var cAuthor = cleanScanPlainText_(topWrap.authorDisplayName || "", 80);
          var cAuthorChannelId = cleanScanPlainText_((topWrap.authorChannelId && topWrap.authorChannelId.value) || "", 100);
          var cLikes = Number(topWrap.likeCount || 0) || 0;
          var isOwner = !!(channelId && cAuthorChannelId && cAuthorChannelId === channelId);
          rawComments.push({
            author: cAuthor,
            authorChannelId: cAuthorChannelId,
            text: cText,
            likeCount: cLikes,
            isChannelOwner: isOwner
          });
        }
        rawComments.sort(function (a, b) {
          if (a.isChannelOwner !== b.isChannelOwner) return a.isChannelOwner ? -1 : 1;
          return (b.likeCount || 0) - (a.likeCount || 0);
        });
        pinnedOrTopComments = rawComments.slice(0, 5);
      }
    } catch (cmtErr) {}
  }

  // [2순위] YouTube oEmbed API (API 키 미설정/실패 시 차단 없이 실제 제목·채널명 즉시 확보)
  if ((!title || !author) && videoId && !opts.skipOembed) {
    try {
      var oembedUrl = "https://www.youtube.com/oembed?url=" + encodeURIComponent(watchUrl) + "&format=json";
      var oRes = UrlFetchApp.fetch(oembedUrl, {
        method: "get",
        muteHttpExceptions: true,
        followRedirects: true
      });
      var oCode = oRes && typeof oRes.getResponseCode === "function" ? Number(oRes.getResponseCode()) : 0;
      if (oCode >= 200 && oCode < 300) {
        if (!fetchStatus) fetchStatus = oCode;
        var oJson = JSON.parse(String(oRes.getContentText("UTF-8") || "{}").slice(0, 12000));
        var oTitle = cleanYoutubeTitle_(oJson && oJson.title ? oJson.title : "");
        var oAuthor = cleanScanPlainText_(oJson && oJson.author_name ? oJson.author_name : "", 160);
        if (!title && oTitle) title = oTitle;
        if (!author && oAuthor && !isGenericYoutubeShellTitle_(oAuthor)) author = oAuthor;
        if (!youtubeFetchMethod && (oTitle || oAuthor)) {
          youtubeFetchMethod = "oembed";
        }
      }
    } catch (oErr) {}
  }

  // [3순위] 보조 HTML 메타 보강 (더보기란 설명이 비어 있거나 제목이 비어 있는 경우에만 시도, 실제 제목 덮어쓰기 절대 금지)
  if ((!description || !title) && watchUrl && !opts.skipHtml) {
    try {
      var htmlRes = UrlFetchApp.fetch(watchUrl, {
        method: "get",
        muteHttpExceptions: true,
        followRedirects: true,
        headers: {
          "User-Agent": "Mozilla/5.0 (Linux; Android 13; SM-S908B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
          "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7"
        }
      });
      var htmlCode = htmlRes && typeof htmlRes.getResponseCode === "function" ? Number(htmlRes.getResponseCode()) : 0;
      if (htmlCode >= 200 && htmlCode < 400) {
        if (!fetchStatus) fetchStatus = htmlCode;
        var rawHtml = String(htmlRes.getContentText("UTF-8") || "").slice(0, MAX_SCAN_RAW_HTML_CHARS);
        if (rawHtml) {
          var htmlMeta = extractYoutubeHtmlMeta_(rawHtml);
          if (!title && htmlMeta.title) title = htmlMeta.title;
          if (!author && htmlMeta.author) author = htmlMeta.author;
          if (!description && htmlMeta.description) description = htmlMeta.description;
          if (!youtubeFetchMethod && (htmlMeta.title || htmlMeta.description)) {
            youtubeFetchMethod = "html";
          }
        }
      }
    } catch (hErr) {}
  }

  // 최종 안전 필터: 범용 껍데기 제목("YouTube", "YouTube - Broadcast Yourself") 절대 통과 금지
  title = cleanYoutubeTitle_(title);
  if (isGenericYoutubeShellTitle_(author)) author = "";
  if (isGenericYoutubeBoilerplateDesc_(description)) description = "";

  var bodySnippet = description ? description.slice(0, MAX_SCAN_CHARS) : "";
  if (pinnedOrTopComments.length > 0 && bodySnippet.length < MAX_SCAN_CHARS - 40) {
    var ownerNote = pinnedOrTopComments[0];
    var cmtPrefix = ownerNote.isChannelOwner ? "\n[채널 운영자 고정·직접 댓글] " : "\n[상위 핵심 댓글] ";
    bodySnippet = (bodySnippet + cmtPrefix + ownerNote.text).slice(0, MAX_SCAN_CHARS);
  }
  if (channelDescription && bodySnippet.length < MAX_SCAN_CHARS - 40) {
    bodySnippet = (bodySnippet + "\n[채널 소개] " + channelDescription.slice(0, 400)).slice(0, MAX_SCAN_CHARS);
  }
  if (tags.length > 0 && bodySnippet && bodySnippet.length < MAX_SCAN_CHARS - 20) {
    var tagLine = "\n태그: " + tags.join(", ");
    bodySnippet = (bodySnippet + tagLine).slice(0, MAX_SCAN_CHARS);
  }
  var descSummary = description ? description.slice(0, 500) : "";

  var hasRealTitle = !!(title && !isGenericYoutubeShellTitle_(title));
  var effectiveCharCount = computeEffectiveScanLength_(title, descSummary, bodySnippet, "youtube");
  var descEffectiveLen = computeEffectiveScanLength_("", descSummary, bodySnippet, "youtube");
  var isThinContent = (effectiveCharCount < MIN_VALID_SCAN_CHARS) || (descEffectiveLen < 30);

  return {
    ok: true,
    sourceType: "youtube",
    normalizedUrl: watchUrl,
    videoId: videoId,
    channelId: channelId,
    title: title,
    author: author,
    description: descSummary,
    channelDescription: channelDescription,
    pinnedOrTopComments: pinnedOrTopComments,
    bodySnippet: bodySnippet,
    tags: tags,
    hasRealTitle: hasRealTitle,
    charCount: bodySnippet.length,
    effectiveCharCount: effectiveCharCount,
    isThinContent: isThinContent,
    youtubeFetchMethod: youtubeFetchMethod || "html",
    fetchStatus: fetchStatus || 200
  };
}

function extractLightweightPageContext_(htmlRaw, urlMeta, fetchOpts) {
  var html = String(htmlRaw || "").slice(0, MAX_SCAN_RAW_HTML_CHARS);
  var sourceType = (urlMeta && urlMeta.sourceType) || "web";
  var titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  var titleTag = titleTagMatch ? cleanScanPlainText_(titleTagMatch[1], 300) : "";
  var ogTitle = extractMetaTagContent_(html, "property", "og:title") || extractMetaTagContent_(html, "name", "twitter:title");
  var ogDesc = extractMetaTagContent_(html, "property", "og:description") || extractMetaTagContent_(html, "name", "description") || extractMetaTagContent_(html, "name", "twitter:description");
  var author = extractMetaTagContent_(html, "name", "author") || extractMetaTagContent_(html, "property", "og:site_name") || "";
  var title = ogTitle || titleTag || "";
  var description = ogDesc || "";
  var bodySnippet = "";
  var hasRealTitle = false;
  var youtubeFetchMethod = "";

  if (sourceType === "youtube") {
    var ytMeta = extractYoutubeHtmlMeta_(html);
    title = ytMeta.title;
    author = ytMeta.author;
    description = ytMeta.description;
    youtubeFetchMethod = "html";

    // Optional lightweight YouTube oEmbed supplement when title or author is missing
    if ((!title || !author) && urlMeta && urlMeta.normalizedUrl && !(fetchOpts && fetchOpts.skipOembed)) {
      try {
        var oembedUrl = "https://www.youtube.com/oembed?url=" + encodeURIComponent(urlMeta.normalizedUrl) + "&format=json";
        var oRes = UrlFetchApp.fetch(oembedUrl, { method: "get", muteHttpExceptions: true, followRedirects: true });
        if (oRes && oRes.getResponseCode() >= 200 && oRes.getResponseCode() < 300) {
          var oJson = JSON.parse(String(oRes.getContentText("UTF-8") || "{}").slice(0, 8000));
          var oTitle = cleanYoutubeTitle_(oJson.title || "");
          var oAuthor = cleanScanPlainText_(oJson.author_name || "", 160);
          if (!title && oTitle) {
            title = oTitle;
            youtubeFetchMethod = "oembed";
          }
          if (!author && oAuthor && !isGenericYoutubeShellTitle_(oAuthor)) author = oAuthor;
        }
      } catch (oe) {}
    }

    title = cleanYoutubeTitle_(title);
    hasRealTitle = !!title;
    if (description) {
      bodySnippet = description.slice(0, MAX_SCAN_CHARS);
      description = description.slice(0, 500);
    }
  } else if (sourceType === "naver_blog") {
    title = title.replace(/\s*:\s*네이버\s*블로그\s*$/i, "").trim();
    var nbMainMatch =
      html.match(/<div[^>]+class=["'][^"']*se-main-container[^"']*["'][^>]*>([\s\S]*)/i) ||
      html.match(/<div[^>]+id=["'](?:postViewArea|viewTypeSelector|_post_property)["'][^>]*>([\s\S]*)/i) ||
      html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
    var nbTargetHtml = nbMainMatch ? nbMainMatch[1] : html;
    bodySnippet = stripNonContentHtmlToText_(nbTargetHtml);
    if (!bodySnippet && description) {
      bodySnippet = description.slice(0, MAX_SCAN_CHARS);
    }
  } else if (sourceType === "instagram") {
    var igBody = description || "";
    bodySnippet = cleanScanPlainText_(igBody, MAX_SCAN_CHARS);
  } else {
    var mainMatch =
      html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) ||
      html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i) ||
      html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    bodySnippet = stripNonContentHtmlToText_(mainMatch ? mainMatch[1] : html);
    if (!bodySnippet && description) {
      bodySnippet = description.slice(0, MAX_SCAN_CHARS);
    }
  }

  if (bodySnippet.length > MAX_SCAN_CHARS) {
    bodySnippet = bodySnippet.slice(0, MAX_SCAN_CHARS);
  }
  var effectiveCharCount = computeEffectiveScanLength_(title, description, bodySnippet, sourceType);
  var isThinContent = effectiveCharCount < MIN_VALID_SCAN_CHARS;
  if (sourceType === "youtube") {
    var ytDescLen = computeEffectiveScanLength_("", description, bodySnippet, "youtube");
    isThinContent = isThinContent || (ytDescLen < 30);
  }

  return {
    sourceType: sourceType,
    normalizedUrl: (urlMeta && urlMeta.normalizedUrl) || "",
    videoId: (urlMeta && urlMeta.youtubeVideoId) || "",
    title: title,
    author: author,
    description: description,
    bodySnippet: bodySnippet,
    hasRealTitle: sourceType === "youtube" ? hasRealTitle : !!title,
    youtubeFetchMethod: youtubeFetchMethod || "",
    charCount: bodySnippet.length,
    effectiveCharCount: effectiveCharCount,
    isThinContent: isThinContent
  };
}

function handleScanReferenceUrl_(payload) {
  var p = payload || {};
  var rawUrl = String(p.url || p.referenceUrl || p.link || "").trim();
  var checked = validateAndNormalizeScanUrl_(rawUrl);
  if (!checked.ok) {
    return {
      ok: false,
      blocked: !!checked.blocked,
      code: checked.code || "SSRF_BLOCKED",
      error: checked.error || "허용되지 않는 URL입니다.",
      isThinContent: true
    };
  }

  // V9.6: YouTube 링크는 3단계 파이프라인(Data API v3 -> oEmbed 폴백 -> 보조 HTML 보강)으로 정밀 추출
  if (checked.sourceType === "youtube") {
    return fetchYoutubeLightweightContext_(checked, {});
  }

  var fetchRes = null;
  var statusCode = 0;
  var rawHtml = "";
  try {
    fetchRes = UrlFetchApp.fetch(checked.normalizedUrl, {
      method: "get",
      muteHttpExceptions: true,
      followRedirects: true,
      headers: {
        "User-Agent": "Mozilla/5.0 (Linux; Android 13; SM-S908B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
        "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7"
      }
    });
    statusCode = fetchRes && typeof fetchRes.getResponseCode === "function" ? Number(fetchRes.getResponseCode()) : 0;
    if (statusCode >= 200 && statusCode < 400 && fetchRes && typeof fetchRes.getContentText === "function") {
      rawHtml = String(fetchRes.getContentText("UTF-8") || "").slice(0, MAX_SCAN_RAW_HTML_CHARS);
    }
  } catch (err) {
    return {
      ok: true,
      sourceType: checked.sourceType,
      normalizedUrl: checked.normalizedUrl,
      title: "",
      author: "",
      description: "",
      bodySnippet: "",
      charCount: 0,
      effectiveCharCount: 0,
      isThinContent: true,
      fetchFailed: true,
      fetchError: String(err && err.message ? err.message : err)
    };
  }

  if (statusCode < 200 || statusCode >= 400 || !rawHtml) {
    return {
      ok: true,
      sourceType: checked.sourceType,
      normalizedUrl: checked.normalizedUrl,
      title: "",
      author: "",
      description: "",
      bodySnippet: "",
      charCount: 0,
      effectiveCharCount: 0,
      isThinContent: true,
      fetchFailed: true,
      fetchStatus: statusCode
    };
  }

  var extracted = extractLightweightPageContext_(rawHtml, checked, {});
  return {
    ok: true,
    sourceType: extracted.sourceType,
    normalizedUrl: extracted.normalizedUrl,
    title: extracted.title,
    author: extracted.author,
    description: extracted.description,
    bodySnippet: extracted.bodySnippet,
    charCount: extracted.charCount,
    effectiveCharCount: extracted.effectiveCharCount,
    isThinContent: extracted.isThinContent,
    fetchStatus: statusCode
  };
}

/* =========================================================================
 * [V10.1 과제 1-2단계] 조종석 전용 Gemini 유튜브 영상 직접 시청 심화 분석
 *  - action: "analyze_youtube_deep" (Human-in-the-Loop 조종석 전용, 파트너 화면 미노출)
 *  - 1차: Gemini API(gemini-3.8-flash 기본 + /v1beta/models 동적 폴백)에
 *         file_data: { file_uri: youtubeUrl, mime_type: "video/*" } 직접 전달
 *  - 2차: 비공개/제한 영상 등으로 비디오 URI 거부 시 1단계 메타데이터
 *         (제목·더보기란·고정댓글·채널소개) 통합 텍스트 기반 심화 추론 자동 폴백
 * ========================================================================= */
function invokeGeminiMultimodalEndpoint_(apiKey, modelName, partsArray, systemPrompt, temperature, maxTokens, responseMimeType, thinkingBudget) {
  var cleanName = modelName.indexOf("models/") === 0 ? modelName : ("models/" + modelName);
  var endpoint = "https://generativelanguage.googleapis.com/v1beta/" + cleanName + ":generateContent?key=" + encodeURIComponent(apiKey);
  var genConfig = {
    temperature: temperature !== undefined ? temperature : 0.35,
    maxOutputTokens: maxTokens || 2048
  };
  if (responseMimeType) {
    genConfig.responseMimeType = String(responseMimeType);
  }
  if (thinkingBudget !== undefined && thinkingBudget !== null && /flash/i.test(cleanName)) {
    var cappedBudget = Math.min(MAX_THINKING_BUDGET, Math.max(0, Number(thinkingBudget) || 0));
    genConfig.thinkingConfig = { thinkingBudget: cappedBudget };
  }
  var payload = {
    contents: [{ role: "user", parts: Array.isArray(partsArray) ? partsArray : [] }],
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

function callGeminiMultimodalWithUsage_(partsArray, systemPrompt, temperature, maxTokens, responseMimeType, thinkingBudget) {
  var apiKey = getProp_("GEMINI_API_KEY", "");
  if (!apiKey) {
    throw new Error("스크립트 속성에 GEMINI_API_KEY가 설정되지 않았습니다.");
  }
  var resolvedMaxTokens = Math.max(Number(maxTokens) || 0, 2048);
  var rawThinking = (thinkingBudget !== undefined && thinkingBudget !== null) ? Number(thinkingBudget) : 0;
  var resolvedThinking = isNaN(rawThinking) ? 0 : Math.min(MAX_THINKING_BUDGET, Math.max(0, rawThinking));

  var tried = {};
  var tryOrder = [DEFAULT_GEMINI_MODEL];
  var lastCode = 0;
  var lastText = "";

  function attemptModel_(modelName) {
    if (!modelName || tried[modelName]) return null;
    tried[modelName] = true;
    var curMime = responseMimeType || "";
    var curThinking = resolvedThinking;
    var res = invokeGeminiMultimodalEndpoint_(apiKey, modelName, partsArray, systemPrompt, temperature, resolvedMaxTokens, curMime, curThinking);
    var code = res.getResponseCode();
    var text = res.getContentText("UTF-8");
    if (code === 400 && (curMime || curThinking !== null) && !/file_uri|video|permission|unavailable|private/i.test(text)) {
      if (/thinking|budget/i.test(text)) curThinking = null;
      if (/responseMimeType|mime/i.test(text)) curMime = "";
      res = invokeGeminiMultimodalEndpoint_(apiKey, modelName, partsArray, systemPrompt, temperature, resolvedMaxTokens, curMime, curThinking);
      code = res.getResponseCode();
      text = res.getContentText("UTF-8");
    }
    lastCode = code;
    lastText = text;
    if (code === 200) {
      var parsed = JSON.parse(text);
      var extracted = extractGeminiResponseText_(parsed);
      if (extracted && String(extracted).trim() !== "") {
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

  // 비디오 자체 권한/비공개 오류(400/403)가 아닌 모델 404 등일 때만 /v1beta/models 동적 폴백
  if (lastCode === 404 || lastCode === 429 || lastCode >= 500 || !lastCode) {
    var discovered = fetchAvailableGeminiModels_(apiKey);
    var attempts = 0;
    for (var j = 0; j < discovered.length && attempts < 3; j++) {
      var candModel = discovered[j];
      if (tried[candModel]) continue;
      attempts++;
      var fallbackRes = attemptModel_(candModel);
      if (fallbackRes !== null) return fallbackRes;
    }
  }

  throw new Error("Gemini 비디오 직접 분석 불가 (HTTP " + lastCode + "): " + String(lastText || "").slice(0, 180));
}

function parseYoutubeDeepInsightJson_(rawText) {
  var s = String(rawText || "").trim();
  if (!s) return null;
  var cleaned = s.replace(/^\u0060\u0060\u0060(?:json)?\s*/i, "").replace(/\s*\u0060\u0060\u0060$/, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch (e1) {
    var firstBrace = cleaned.indexOf("{");
    var lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch (e2) {}
    }
  }
  return null;
}

function buildDeterministicYoutubeDeepInsight_(meta) {
  var m = meta || {};
  var title = String(m.title || "").trim() || "핵심 유튜브 영상";
  var author = String(m.author || "").trim() || "채널 전문가";
  var desc = String(m.description || "").trim();
  var chDesc = String(m.channelDescription || "").trim();
  var comments = Array.isArray(m.pinnedOrTopComments) ? m.pinnedOrTopComments : [];
  var ownerComment = "";
  for (var i = 0; i < comments.length; i++) {
    if (comments[i] && comments[i].isChannelOwner && comments[i].text) {
      ownerComment = String(comments[i].text).trim();
      break;
    }
  }
  var topComment = ownerComment || (comments[0] && comments[0].text ? String(comments[0].text).trim() : "");
  var combined = [title, desc, ownerComment, chDesc].filter(Boolean).join(" ");
  var hasUrlInComment = /https?:\/\/[^\s]+/.test(ownerComment);

  var hiddenOffer = hasUrlInComment
    ? ("고정댓글 안내 링크 및 핵심 신청 오퍼: " + ownerComment.slice(0, 140))
    : (topComment
        ? ("댓글·더보기란 연결 행동: " + topComment.slice(0, 120))
        : (desc
            ? ("더보기란 안내 기반 핵심 오퍼: " + desc.slice(0, 120))
            : (author + " 채널의 무료 진단·특강 신청 유도")));

  var ahaMoment = author + "의 '" + title + "' 영상은 시청자가 막연하게 느끼던 핵심 원인을 실전 사례와 단계별 기준으로 명쾌하게 정리해 줍니다.";
  if (desc && desc.length >= 20) {
    ahaMoment = title + " — " + desc.split(/[\n.!?]/)[0].slice(0, 110) + " 관점으로 기존 시행착오를 줄이는 핵심 통찰을 제시합니다.";
  }

  return {
    speaker_tone: author + " 특유의 현장 경험 기반 차분하고 직설적인 실전 코칭 화법",
    core_aha_moment: ahaMoment,
    target_pain_points: [
      "정보는 많지만 내 상황에 바로 적용할 검증된 기준을 못 찾는 답답함",
      "혼자 시도하다가 시행착오와 시간·비용을 낭비할지 모른다는 불안",
      "전문가 없이 시작했을 때 중간에 포기하거나 놓치는 핵심 포인트 우려"
    ],
    hidden_offer_or_cta: hiddenOffer,
    story_hook_angles: [
      "'" + title.slice(0, 36) + "' 영상에서 가장 많은 시청자가 무릎을 친 핵심 기준 1가지",
      "대부분이 반대로 알고 있는 실수 패턴과 " + author + "이(가) 검증한 돌파구",
      (hasUrlInComment ? "고정댓글로만 공유된 신청 혜택과 " : "") + "지금 바로 내 상태를 점검하는 30초 체크포인트"
    ]
  };
}

function normalizeYoutubeDeepInsight_(rawInsight, fallbackMeta) {
  var fb = buildDeterministicYoutubeDeepInsight_(fallbackMeta);
  var src = (rawInsight && typeof rawInsight === "object") ? rawInsight : {};

  function cleanStr_(val, defaultVal, maxLen) {
    var s = cleanScanPlainText_(val || "", maxLen || 300);
    s = s.replace(/\uB274\uC2A4\uB808\uD130/g, "맞춤 안내");
    return s || defaultVal;
  }

  function cleanArr3_(val, defaultArr) {
    var arr = Array.isArray(val) ? val : [];
    var out = [];
    for (var i = 0; i < arr.length && out.length < 3; i++) {
      var item = cleanStr_(arr[i], "", 160);
      if (item && out.indexOf(item) === -1) out.push(item);
    }
    for (var j = 0; j < defaultArr.length && out.length < 3; j++) {
      if (out.indexOf(defaultArr[j]) === -1) out.push(defaultArr[j]);
    }
    return out.slice(0, 3);
  }

  return {
    speaker_tone: cleanStr_(src.speaker_tone, fb.speaker_tone, 220),
    core_aha_moment: cleanStr_(src.core_aha_moment, fb.core_aha_moment, 320),
    target_pain_points: cleanArr3_(src.target_pain_points, fb.target_pain_points),
    hidden_offer_or_cta: cleanStr_(src.hidden_offer_or_cta, fb.hidden_offer_or_cta, 240),
    story_hook_angles: cleanArr3_(src.story_hook_angles, fb.story_hook_angles)
  };
}

function handleAnalyzeYoutubeDeep_(body) {
  var p = body || {};
  var rawUrl = String(p.url || p.youtubeUrl || p.videoUrl || "").trim();
  var explicitId = String(p.videoId || "").trim();
  var videoId = /^[A-Za-z0-9_-]{11}$/.test(explicitId) ? explicitId : extractYoutubeVideoId_(rawUrl);
  if (!videoId) {
    return {
      ok: false,
      code: "INVALID_YOUTUBE_URL",
      error: "유효한 유튜브 영상 URL 또는 videoId가 필요합니다."
    };
  }
  var watchUrl = "https://www.youtube.com/watch?v=" + videoId;

  // 1단계 무료 경량 컨텍스트 확보 (제목·채널·더보기란·채널소개·고정댓글)
  var stage1 = null;
  try {
    stage1 = fetchYoutubeLightweightContext_({
      normalizedUrl: watchUrl,
      sourceType: "youtube",
      youtubeVideoId: videoId
    }, {});
  } catch (s1Err) {
    stage1 = null;
  }

  var clientMeta = (p.metadata && typeof p.metadata === "object") ? p.metadata : {};
  var metaSummary = {
    videoId: videoId,
    youtubeUrl: watchUrl,
    title: (stage1 && stage1.title) || cleanYoutubeTitle_(clientMeta.title || p.title || ""),
    author: (stage1 && stage1.author) || cleanScanPlainText_(clientMeta.author || p.author || "", 160),
    description: (stage1 && stage1.description) || cleanScanPlainText_(clientMeta.description || p.description || "", 1500),
    channelId: (stage1 && stage1.channelId) || "",
    channelDescription: (stage1 && stage1.channelDescription) || cleanScanPlainText_(clientMeta.channelDescription || "", 1200),
    pinnedOrTopComments: (stage1 && Array.isArray(stage1.pinnedOrTopComments) && stage1.pinnedOrTopComments.length)
      ? stage1.pinnedOrTopComments
      : (Array.isArray(clientMeta.pinnedOrTopComments) ? clientMeta.pinnedOrTopComments.slice(0, 5) : []),
    tags: (stage1 && Array.isArray(stage1.tags)) ? stage1.tags : []
  };

  var sysPrompt = [
    "당신은 고마워톡 전문가 조종석 전용 유튜브 설득 전략 분석가입니다.",
    "영상의 실제 음성·화법·핵심 논리·고정댓글/더보기란 오퍼를 정밀 분석하여 카카오 시나리오 3안 피칭 연료 JSON만 출력하세요.",
    "반드시 아래 5개 키를 모두 포함한 순수 JSON 객체만 반환하고, 마크다운 설명이나 정기 소식지 금지어는 절대 쓰지 마세요:",
    "{",
    "  \"speaker_tone\": \"화자의 실제 말투·설득 화법 특징 (1~2문장)\",",
    "  \"core_aha_moment\": \"시청자의 마음이 확 열리는 결정적 통찰·차별점 (1~2문장)\",",
    "  \"target_pain_points\": [\"핵심 고객 고통·결핍 1\", \"고통 2\", \"고통 3\"],",
    "  \"hidden_offer_or_cta\": \"영상·고정댓글·더보기란에서 연결하려는 핵심 오퍼·행동\",",
    "  \"story_hook_angles\": [\"메시지 시나리오용 훅 소재 1\", \"훅 소재 2\", \"훅 소재 3\"]",
    "}"
  ].join("\n");

  var commentLines = [];
  for (var ci = 0; ci < metaSummary.pinnedOrTopComments.length; ci++) {
    var cm = metaSummary.pinnedOrTopComments[ci];
    if (!cm || !cm.text) continue;
    commentLines.push((cm.isChannelOwner ? "[채널운영자 고정/직접댓글] " : "[상위댓글] ") + cm.text);
  }
  var contextBlock = [
    "유튜브 URL: " + watchUrl,
    "영상 제목: " + (metaSummary.title || "(제목 미확보)"),
    "채널명: " + (metaSummary.author || "(채널명 미확보)"),
    metaSummary.description ? ("더보기란 설명: " + metaSummary.description) : "",
    metaSummary.channelDescription ? ("채널 소개글: " + metaSummary.channelDescription) : "",
    commentLines.length ? ("고정/상위 댓글:\n" + commentLines.join("\n")) : ""
  ].filter(Boolean).join("\n\n");

  var apiKey = getProp_("GEMINI_API_KEY", "");
  if (apiKey) {
    // [1차 시도] Gemini API에 공개 유튜브 영상 URI 직접 전달(file_data: video/*)
    try {
      var videoParts = [
        { file_data: { file_uri: watchUrl, mime_type: "video/*" } },
        { text: "위 유튜브 영상을 직접 시청하고 화자의 말투·음성 뉘앙스·핵심 설득 논리·숨은 오퍼를 추출해 JSON으로 답하세요.\n\n[보조 메타데이터]\n" + contextBlock }
      ];
      var directRes = callGeminiMultimodalWithUsage_(videoParts, sysPrompt, 0.35, 2048, "application/json", 0);
      var parsedDirect = parseYoutubeDeepInsightJson_(directRes && directRes.text);
      if (parsedDirect) {
        return {
          ok: true,
          videoId: videoId,
          youtubeUrl: watchUrl,
          analysisMode: "gemini_video_direct",
          model: directRes.model || DEFAULT_GEMINI_MODEL,
          metadata: metaSummary,
          insight: normalizeYoutubeDeepInsight_(parsedDirect, metaSummary)
        };
      }
    } catch (directErr) {
      // 비공개/제한 영상 등으로 비디오 URI 직접 분석 거부 시 2차 메타데이터 통합 심화 추론으로 무중단 폴백
    }

    // [2차 폴백] 1단계 통합 텍스트(제목·더보기란·고정댓글·채널소개) 기반 Gemini 심화 추론
    try {
      var fallbackPrompt = "아래 유튜브 영상의 제목, 채널 소개글, 더보기란, 채널 운영자 고정/상위 댓글을 정밀 추론하여 화법·Aha Moment·고객 결핍 3가지·숨은 오퍼·훅 소재 3가지를 JSON으로 도출하세요.\n\n" + contextBlock;
      var textRes = callGeminiWithUsage_(fallbackPrompt, sysPrompt, 0.35, 2048, "application/json", 0);
      var parsedFallback = parseYoutubeDeepInsightJson_(textRes && textRes.text);
      if (parsedFallback) {
        return {
          ok: true,
          videoId: videoId,
          youtubeUrl: watchUrl,
          analysisMode: "metadata_deep_fallback",
          model: textRes.model || DEFAULT_GEMINI_MODEL,
          metadata: metaSummary,
          insight: normalizeYoutubeDeepInsight_(parsedFallback, metaSummary)
        };
      }
    } catch (fallbackErr) {}
  }

  // [3차 무중단 안전 폴백] API 키 미설정/일시 장애 시에도 1단계 메타 기반 결정론적 심화 인사이트 즉시 반환
  return {
    ok: true,
    videoId: videoId,
    youtubeUrl: watchUrl,
    analysisMode: "metadata_deep_fallback",
    model: "deterministic_metadata_fallback",
    metadata: metaSummary,
    insight: normalizeYoutubeDeepInsight_(null, metaSummary)
  };
}

/* =========================================================================
 * 12. [V12.0 / Stage 20] 앞단 홈페이지 CMS 설정 & 정지 이미지·GIF 업로드 API
 *     - get_home_landing_config   : 공개 조회 (UTF-8, 파일 미존재 시 config: null)
 *     - save_home_landing_config  : 조종석 관리자 인증 기반 스키마/URL 검증 및 제자리 덮어쓰기
 *     - upload_home_landing_media : 관리자 인증 + MIME 화이트리스트 + GIF 프레임 무손실 Drive 업로드
 * ========================================================================= */
var HOME_LANDING_CONFIG_FILENAME = "gmt_home_landing_config.json";
var HOME_LANDING_MEDIA_FOLDER_NAME = "gmt_home_media";
var HOME_LANDING_MEDIA_MAX_BYTES = 8 * 1024 * 1024;
var HOME_LANDING_ALLOWED_MIME_EXT = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm"
};

function isSafeHomeLandingMediaUrl_(rawUrl) {
  var s = String(rawUrl === null || rawUrl === undefined ? "" : rawUrl).trim();
  if (!s) return true;
  var compact = s.replace(/[\u0000-\u001F\u007F\s]+/g, "");
  var lower = compact.toLowerCase();
  if (lower.indexOf("javascript:") === 0 || lower.indexOf("vbscript:") === 0 || lower.indexOf("data:text/") === 0 || lower.indexOf("data:image/svg") === 0) {
    return false;
  }
  if (/^https:\/\//i.test(compact)) return true;
  if (/^assets\/[A-Za-z0-9._\/-]+$/.test(compact) && compact.indexOf("..") === -1) return true;
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+\/=]+$/i.test(compact)) return true;
  return false;
}

function validateHomeLandingConfigNode_(node, depth, keyName) {
  if (depth > 8) return { ok: false, error: "설정 객체 중첩 깊이가 허용 범위를 초과했습니다." };
  if (node === null || node === undefined) return { ok: true };
  var t = typeof node;
  if (t === "boolean" || t === "number") return { ok: true };
  if (t === "string") {
    if (node.indexOf("[object Object]") !== -1) {
      return { ok: false, error: "잘못된 직렬화 문자열([object Object])이 포함되어 있습니다." };
    }
    if (keyName === "imageUrl" || keyName === "fallbackUrl" || keyName === "url") {
      if (!isSafeHomeLandingMediaUrl_(node)) {
        return { ok: false, code: "INVALID_URL", error: "허용되지 않는 URL 스킴입니다 (" + keyName + ")." };
      }
    }
    return { ok: true };
  }
  if (Array.isArray(node)) {
    if (node.length > 40) return { ok: false, error: "배열 항목 수가 상한(40)을 초과했습니다." };
    for (var i = 0; i < node.length; i++) {
      var rArr = validateHomeLandingConfigNode_(node[i], depth + 1, "");
      if (!rArr.ok) return rArr;
    }
    return { ok: true };
  }
  if (t === "object") {
    var keys = Object.keys(node);
    if (keys.length > 60) return { ok: false, error: "객체 키 수가 상한(60)을 초과했습니다." };
    for (var k = 0; k < keys.length; k++) {
      var kn = keys[k];
      var rObj = validateHomeLandingConfigNode_(node[kn], depth + 1, kn);
      if (!rObj.ok) return rObj;
    }
    return { ok: true };
  }
  return { ok: false, error: "지원하지 않는 데이터 타입입니다." };
}

function getOrCreateHomeMediaFolder_() {
  var configuredId = getProp_("HOME_LANDING_MEDIA_FOLDER_ID", "");
  if (configuredId) {
    try {
      return DriveApp.getFolderById(configuredId);
    } catch (eCfg) {}
  }
  var intake = getOrCreateIntakeFolder_();
  if (intake && typeof intake.getFoldersByName === "function") {
    var subIter = intake.getFoldersByName(HOME_LANDING_MEDIA_FOLDER_NAME);
    if (subIter.hasNext()) return subIter.next();
    if (typeof intake.createFolder === "function") {
      return intake.createFolder(HOME_LANDING_MEDIA_FOLDER_NAME);
    }
  }
  var rootIter = DriveApp.getFoldersByName(HOME_LANDING_MEDIA_FOLDER_NAME);
  if (rootIter.hasNext()) return rootIter.next();
  return DriveApp.createFolder(HOME_LANDING_MEDIA_FOLDER_NAME);
}

function handleGetHomeLandingConfig_() {
  var folder = getOrCreateIntakeFolder_();
  var iter = folder.getFilesByName(HOME_LANDING_CONFIG_FILENAME);
  if (!iter.hasNext()) {
    return { ok: true, config: null, updatedAt: "" };
  }
  var file = iter.next();
  var raw = file.getBlob().getDataAsString("UTF-8");
  var parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch (eParse) {
    return { ok: true, config: null, updatedAt: "" };
  }
  return {
    ok: true,
    config: (parsed && typeof parsed === "object" && !Array.isArray(parsed)) ? parsed : null,
    updatedAt: String((parsed && parsed.updatedAt) || ""),
    fileId: file.getId()
  };
}

function handleSaveHomeLandingConfig_(body) {
  var req = body || {};
  var authCheck = verifyCockpitAdminAuth_(req);
  if (!authCheck.ok) {
    return { ok: false, unauthorized: true, code: "UNAUTHORIZED", error: authCheck.error };
  }
  var cfg = req.config;
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) {
    return { ok: false, code: "INVALID_CONFIG", error: "저장할 홈페이지 설정 객체(config)가 필요합니다." };
  }
  var check = validateHomeLandingConfigNode_(cfg, 0, "");
  if (!check.ok) {
    return { ok: false, code: check.code || "INVALID_CONFIG", error: check.error };
  }

  var safeCopy = JSON.parse(JSON.stringify(cfg));
  var updatedAt = new Date().toISOString();
  safeCopy.schemaVersion = cellToCleanString_(safeCopy.schemaVersion || "") || "gmt-home-cms-v1";
  safeCopy.updatedAt = updatedAt;

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(10000);
  if (locked === false) {
    return buildServerBusyResponse_();
  }
  try {
    var folder = getOrCreateIntakeFolder_();
    var jsonText = JSON.stringify(safeCopy, null, 2);
    var iter = folder.getFilesByName(HOME_LANDING_CONFIG_FILENAME);
    var fileId = "";
    if (iter.hasNext()) {
      var existing = iter.next();
      existing.setContent(jsonText);
      fileId = existing.getId();
    } else {
      var created = folder.createFile(HOME_LANDING_CONFIG_FILENAME, jsonText, MimeType.PLAIN_TEXT);
      fileId = created.getId();
    }
    return {
      ok: true,
      updatedAt: updatedAt,
      fileId: fileId
    };
  } finally {
    if (locked) lock.releaseLock();
  }
}

function handleUploadHomeLandingMedia_(body) {
  var req = body || {};
  var authCheck = verifyCockpitAdminAuth_(req);
  if (!authCheck.ok) {
    return { ok: false, unauthorized: true, code: "UNAUTHORIZED", error: authCheck.error };
  }

  var slotKey = cellToCleanString_(req.slotKey || "media").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || "media";
  var mimeType = String(req.mimeType || "").trim().toLowerCase();
  var rawPayload = String(req.base64Data || req.dataBase64 || req.dataUrl || "").trim();
  var dataUriMatch = rawPayload.match(/^data:([^;,\s]+);base64,([\s\S]+)$/i);
  if (dataUriMatch) {
    if (!mimeType) mimeType = String(dataUriMatch[1] || "").trim().toLowerCase();
    rawPayload = String(dataUriMatch[2] || "");
  }
  var cleanBase64 = rawPayload.replace(/\s+/g, "");
  var ext = HOME_LANDING_ALLOWED_MIME_EXT[mimeType] || "";
  if (!ext) {
    return { ok: false, code: "UNSUPPORTED_MIME", error: "허용되지 않는 미디어 MIME 형식입니다: " + (mimeType || "empty") };
  }
  if (!cleanBase64) {
    return { ok: false, code: "EMPTY_MEDIA", error: "업로드할 Base64 미디어 데이터가 비어 있습니다." };
  }
  if (cleanBase64.length > Math.ceil(HOME_LANDING_MEDIA_MAX_BYTES * 1.4)) {
    return { ok: false, code: "FILE_TOO_LARGE", error: "미디어 파일 용량이 8MB 상한을 초과했습니다." };
  }

  var bytes = Utilities.base64Decode(cleanBase64);
  if (!bytes || !bytes.length) {
    return { ok: false, code: "DECODE_FAILED", error: "Base64 디코딩에 실패했습니다." };
  }
  if (bytes.length > HOME_LANDING_MEDIA_MAX_BYTES) {
    return { ok: false, code: "FILE_TOO_LARGE", error: "미디어 파일 용량이 8MB 상한을 초과했습니다." };
  }

  var stamp = formatDateKst_(new Date(), "yyyyMMdd_HHmmss");
  var safeFileName = "gmt_home_" + slotKey + "_" + stamp + "." + ext;
  var blob = Utilities.newBlob(bytes, mimeType, safeFileName);
  var mediaFolder = getOrCreateHomeMediaFolder_();
  var savedFile = mediaFolder.createFile(blob);
  if (typeof savedFile.setSharing === "function" && typeof DriveApp !== "undefined" && DriveApp.Access && DriveApp.Permission) {
    savedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  }
  var fileId = savedFile.getId();
  return {
    ok: true,
    fileId: fileId,
    slotKey: slotKey,
    mimeType: mimeType,
    mediaType: (mimeType.indexOf("video/") === 0 ? "video" : "image"),
    imageUrl: "https://lh3.googleusercontent.com/d/" + fileId,
    fallbackUrl: "https://drive.google.com/uc?export=view&id=" + fileId
  };
}
