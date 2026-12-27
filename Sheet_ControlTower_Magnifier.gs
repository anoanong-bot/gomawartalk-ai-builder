/**
 * Sheet_ControlTower_Magnifier.gs
 * [구글 시트 관제탑 돋보기·양방향 이동·자동정렬·마이그레이션 UI 모듈] 고마워톡 통합 관제탑 (V7.2 심플 12열 + 숨김 _SYS_META)
 *
 * 주요 기능:
 *   1) onOpen()                              : 상단 커스텀 메뉴 [🔍 관제탑 돋보기] 생성
 *      - 🔍 선택한 행 상세보기 모달 열기
 *      - 🔄 채널별 마스터→관리자 정렬
 *      - 🔄 전체 시트 최신 날짜순 정렬
 *      - ✨ 관제탑 심플 컬럼 마이그레이션 (데이터 보존)
 *      - 📏 행 높이 36px 통일 + 전화번호 틀 고정
 *      - ⚙️ 돋보기·자동정렬 트리거 설치 (최초 1회)
 *   2) installMagnifierEditTrigger()         : 설치형 onEdit 트리거(onMagnifierSheetEdit) 1클릭 자동 등록
 *   3) onMagnifierSheetEdit(e)               : 헤더 이름 기반 동적 컬럼 탐색 (관제탑 + 캠페인접수이력 양 시트 지원)
 *      - [상세보기] 체크박스 클릭 감지 -> 체크 해제 후 업그레이드된 상세 모달 즉시 오픈 (관제탑/이력 공통)
 *      - 관제탑 [완료] 체크박스 클릭 감지 -> 세팅완료 전환 후 [캠페인접수이력] 이동 + 양 시트 최신 날짜순 정렬
 *      - [캠페인접수이력] [관제탑 이동] 체크박스 클릭 감지 -> 작업상태 복원 후 관제탑 복귀 + 양 시트 최신 날짜순 정렬
 *      - [채널명 / 역할 / 플랜] 수동 수정 감지 -> 마스터(위)->관리자(아래) 최신순 자동 정렬 + 36px 행 높이 유지
 *   4) buildRowMagnifierHtml_(sheet, row)    : 740x660 HTML 상세 모달 생성
 *      - 상단 요약: 채널명, 플랜·역할(마스터/관리자), 성함(카톡 닉네임), 전화번호, 접수일시, 양 시트 통합 채널 합산 사용량
 *      - 중단 비즈니스 내용: 캠페인 요약, 신청 질문/태그, 파트너 요청사항·수정메모, 운영자 비고
 *      - 하단 접이식 [⚙️ 시스템·연동 상세]: 파일 ID(드라이브 원본 JSON 바로가기 링크), 카카오 ID, 회로차단/과금 상태, 시스템 로그
 *
 * 호환성:
 *   - Backend_Proxy.gs와 같은 GAS 프로젝트에 함께 두어도 변수/함수 충돌이 없도록 MAG_ / mag 접두사를 사용합니다.
 *   - 시트 바인딩 단독 프로젝트에 이 파일만 붙여넣어도 100% 독립 동작합니다.
 *   - Apps Script 구문 안전성을 위해 백틱 문자를 절대 사용하지 않으며 표준 큰따옴표(")와 + 문자열 결합만 사용합니다.
 */

var MAG_SHEET_NAME_CONTROL = "파트너캠페인관제탑";
var MAG_SHEET_NAME_CONTROL_ALT = "고마워톡_통합관제탑";
var MAG_SHEET_NAME_HISTORY = "캠페인접수이력";
var MAG_SHEET_NAME_MEMBER_LEDGER = "회원·리드원장";
var MAG_MEMBER_LEDGER_HEADERS = [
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
var MAG_ROW_HEIGHT_PX = 36;
var MAG_COL_WIDTH_PX = 74;
var MAG_EDIT_HANDLER_NAME = "onMagnifierSheetEdit";

var MAG_HEADERS_V5 = [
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

var MAG_HISTORY_HEADERS_V5 = [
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

var MAG_PLAN_OPTIONS_V72 = [
  "가망고객",
  "Starter",
  "PRO",
  "운영자"
];
var MAG_PLAN_OPTIONS_V71 = MAG_PLAN_OPTIONS_V72;

var MAG_SETTING_STATUS_OPTIONS_V64 = [
  "미확인",
  "시안검토중",
  "시안수정요청",
  "결제·세팅요청",
  "수정요청",
  "세팅완료"
];

function magEnsureSettingStatusValidationV64_(sheet, targetRowOpt) {
  if (!sheet) return false;
  try {
    var schema = magGetSchema_(sheet);
    var m = schema.map;
    if (m.settingStatus === -1) return false;
    var colIdx = m.settingStatus + 1;
    var dataStart = schema.dataStartRow;
    var lastRow = (typeof sheet.getLastRow === "function") ? sheet.getLastRow() : dataStart;
    var maxRows = Math.max(
      typeof sheet.getMaxRows === "function" ? sheet.getMaxRows() : 1000,
      lastRow,
      targetRowOpt || dataStart
    );
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInList(MAG_SETTING_STATUS_OPTIONS_V64, true)
      .setAllowInvalid(true)
      .setHelpText("세팅 상태를 선택하세요: 미확인 / 시안검토중 / 시안수정요청 / 결제·세팅요청 / 수정요청 / 세팅완료")
      .build();
    sheet.getRange(dataStart, colIdx, Math.max(1, maxRows - (dataStart - 1)), 1).setDataValidation(rule);
    if (targetRowOpt && targetRowOpt >= dataStart) {
      sheet.getRange(targetRowOpt, colIdx).setDataValidation(rule);
    }
    return true;
  } catch (err) {
    Logger.log("[magEnsureSettingStatusValidationV64_ Warning] " + err);
    return false;
  }
}

function magEnsurePlanValidationV71_(sheet, targetRowOpt) {
  if (!sheet) return false;
  try {
    var schema = magGetSchema_(sheet);
    var m = schema.map;
    if (m.plan === -1) return false;
    var colIdx = m.plan + 1;
    var dataStart = schema.dataStartRow;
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
            existingVals.length === MAG_PLAN_OPTIONS_V72.length &&
            existingVals.indexOf("가망고객") !== -1 &&
            existingVals.indexOf("Starter") !== -1 &&
            existingVals.indexOf("PRO") !== -1 &&
            existingVals.indexOf("운영자") !== -1 &&
            existingVals.indexOf("PRO(운영자)") === -1) {
          needsUpgrade = false;
        }
      }
    } catch (chkErr) {
      needsUpgrade = true;
    }
    if (!needsUpgrade) return false;

    var ruleBuilder = SpreadsheetApp.newDataValidation()
      .requireValueInList(MAG_PLAN_OPTIONS_V72, true)
      .setAllowInvalid(true);
    if (typeof ruleBuilder.setHelpText === "function") {
      ruleBuilder.setHelpText("플랜을 선택하세요: 가망고객 / Starter / PRO / 운영자");
    }
    var rule = ruleBuilder.build();
    sheet.getRange(dataStart, colIdx, Math.max(1, maxRows - (dataStart - 1)), 1).setDataValidation(rule);
    if (targetRowOpt && targetRowOpt >= dataStart) {
      sheet.getRange(targetRowOpt, colIdx).setDataValidation(rule);
    }
    return true;
  } catch (err) {
    Logger.log("[magEnsurePlanValidationV71_ Warning] " + err);
    return false;
  }
}

function magApplyPlanConditionalFormattingV71_(sheet, startRowOpt) {
  if (!sheet) return false;
  try {
    if (typeof SpreadsheetApp === "undefined" || !SpreadsheetApp ||
        typeof SpreadsheetApp.newConditionalFormatRule !== "function" ||
        typeof sheet.getConditionalFormatRules !== "function" ||
        typeof sheet.setConditionalFormatRules !== "function") {
      return false;
    }
    var schema = magGetSchema_(sheet);
    var m = schema.map;
    if (m.plan === -1) return false;
    var planCol = m.plan + 1;
    var dataStart = startRowOpt || schema.dataStartRow;
    var lastRow = (typeof sheet.getLastRow === "function") ? sheet.getLastRow() : dataStart;
    var maxRows = Math.max(
      typeof sheet.getMaxRows === "function" ? sheet.getMaxRows() : 1000,
      lastRow,
      dataStart
    );
    var planRange = sheet.getRange(dataStart, planCol, Math.max(1, maxRows - (dataStart - 1)), 1);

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
      { label: "가망고객", bg: "#F1F5F9", fg: "#475569", bold: false },
      { label: "Starter", bg: "#E0F2FE", fg: "#0369A1", bold: true },
      { label: "PRO", bg: "#EEF2FF", fg: "#3730A3", bold: true },
      { label: "운영자", bg: "#0F172A", fg: "#E2E8F0", bold: true }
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
    Logger.log("[magApplyPlanConditionalFormattingV71_ Warning] " + err);
    return false;
  }
}

function magSyncRemoteHeaderV71_(sheet) {
  if (!sheet) return false;
  try {
    var schema = magGetSchema_(sheet);
    if (schema.headerRow < 4) return false;
    var a1 = magCellStr_(sheet.getRange(1, 1).getValue());
    if (!a1 || a1.indexOf("고마워톡 통합 관제탑") !== -1) {
      sheet.getRange(1, 1).setValue("고마워톡 통합 관제탑 (V7.2)");
    }
    var h1 = magCellStr_(sheet.getRange(1, 8).getValue());
    if (h1 === "PRO") {
      sheet.getRange(1, 9).setValue("=COUNTIF(F5:F,\"PRO\")");
    }
    var d3 = magCellStr_(sheet.getRange(3, 4).getValue());
    if (!d3 || d3.indexOf("F열 플랜") !== -1) {
      sheet.getRange(3, 4).setValue("F열 플랜: 가망고객 / Starter / PRO / 운영자");
    }
    return true;
  } catch (err) {
    Logger.log("[magSyncRemoteHeaderV71_ Warning] " + err);
    return false;
  }
}

/* =========================================================================
 * 1. 상단 커스텀 메뉴 생성 (시트 열릴 때 자동 실행)
 * ========================================================================= */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu("🔍 관제탑 돋보기")
      .addItem("🔍 선택한 행 상세보기 모달 열기", "openSelectedRowMagnifierModal")
      .addItem("🧹 작업중만 보기 (완료·비작업 숨김)", "showActiveWorkQueueOnlyMenu")
      .addItem("👁️ 완료 내역 포함 전체 보기", "showAllControlTowerRowsMenu")
      .addSeparator()
      .addItem("🔄 채널별 마스터→관리자 정렬", "sortControlTowerByChannelMenu")
      .addItem("🔄 전체 시트 최신 날짜순 정렬", "sortAllOperationalSheetsMenu")
      .addItem("🔄 회원 정보(채널·역할·플랜) 양 시트 일괄 동기화", "syncAllMemberProfilesToHistoryMenu")
      .addSeparator()
      .addItem("✨ 관제탑 심플 컬럼 마이그레이션 (데이터 보존)", "migrateControlTowerToSimpleV5Menu")
      .addItem("📏 행 높이 36px 통일 + 전화번호 틀 고정", "normalizeControlTowerRowsMenu")
      .addItem("⚙️ 돋보기·자동정렬 트리거 설치 (최초 1회)", "installMagnifierEditTrigger")
      .addToUi();
  } catch (err) {
    Logger.log("[onOpen Warning] " + err);
  }
}

/* =========================================================================
 * 2. 동적 시트·헤더·메타 탐색 유틸리티 (고정 S열 하드코딩 100% 제거)
 * ========================================================================= */
function magIsControlSheetName_(name) {
  var s = String(name || "").trim();
  return (s === MAG_SHEET_NAME_CONTROL || s === MAG_SHEET_NAME_CONTROL_ALT);
}

function magIsHistorySheetName_(name) {
  var s = String(name || "").trim();
  return (s === MAG_SHEET_NAME_HISTORY);
}

function magIsSupportedSheetName_(name) {
  return magIsControlSheetName_(name) || magIsHistorySheetName_(name);
}

function magGetSpreadsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    var propId = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
    if (propId) {
      ss = SpreadsheetApp.openById(String(propId).trim());
    }
  }
  return ss;
}

function magGetControlSheet_() {
  var ss = magGetSpreadsheet_();
  if (!ss) return null;
  return ss.getSheetByName(MAG_SHEET_NAME_CONTROL) || ss.getSheetByName(MAG_SHEET_NAME_CONTROL_ALT) || null;
}

function magDetectHeaderRow_(sheet) {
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
      if (cell === "_SYS_META") hasSysMeta = true;
      if (cell === "kakao_user_id") hasLegacyUid = true;
    }
    if ((hasChannel && (hasPhone || hasRole || hasSysMeta)) || hasLegacyUid) {
      return i + 1;
    }
  }
  return 4;
}

function magFindHeaderIdx_(headers, aliases) {
  for (var a = 0; a < aliases.length; a++) {
    var target = String(aliases[a] || "").trim().toLowerCase().replace(/\s+/g, "");
    for (var i = 0; i < headers.length; i++) {
      var h = String(headers[i] || "").trim().toLowerCase().replace(/\s+/g, "");
      if (h && h === target) return i;
    }
  }
  return -1;
}

function magGetSchema_(sheet, headerRowOpt) {
  var hRow = headerRowOpt || magDetectHeaderRow_(sheet);
  var rawCols = MAG_HEADERS_V5.length;
  if (sheet) {
    var lastCol = (typeof sheet.getLastColumn === "function") ? sheet.getLastColumn() : 0;
    var maxCol = (typeof sheet.getMaxColumns === "function") ? sheet.getMaxColumns() : 0;
    rawCols = Math.max(lastCol, MAG_HEADERS_V5.length);
    if (maxCol > 0 && rawCols > maxCol) rawCols = maxCol;
  }
  var headers = (sheet && sheet.getLastRow() >= hRow)
    ? sheet.getRange(hRow, 1, 1, rawCols).getValues()[0]
    : MAG_HEADERS_V5.slice();

  var map = {
    channelName: magFindHeaderIdx_(headers, ["채널명", "채널", "상호명", "브랜드명"]),
    role: magFindHeaderIdx_(headers, ["역할"]),
    realName: magFindHeaderIdx_(headers, ["성함", "실명"]),
    kakaoNickname: magFindHeaderIdx_(headers, ["카톡 닉네임", "카톡닉네임", "카카오닉네임", "닉네임"]),
    phone: magFindHeaderIdx_(headers, ["전화번호", "연락처"]),
    plan: magFindHeaderIdx_(headers, ["플랜", "등급"]),
    usage: magFindHeaderIdx_(headers, ["사용횟수"]),
    settingStatus: magFindHeaderIdx_(headers, ["세팅상태", "세팅확정상태"]),
    createdAt: magFindHeaderIdx_(headers, ["접수일시"]),
    detail: magFindHeaderIdx_(headers, ["상세보기", "🔍 상세", "🔍상세"]),
    complete: magFindHeaderIdx_(headers, ["완료", "완료이동", "아카이브"]),
    moveToControl: magFindHeaderIdx_(headers, ["관제탑 이동", "관제탑이동", "관제탑 복귀", "관제탑복귀"]),
    note: magFindHeaderIdx_(headers, ["비고", "운영자비고", "운영자메모"]),
    sysMeta: magFindHeaderIdx_(headers, ["_SYS_META"]),
    // 레거시 V2.3 / 구 캠페인접수이력(V2.5) 하위 호환
    kakaoId: magFindHeaderIdx_(headers, ["kakao_user_id", "카카오ID"]),
    industry: magFindHeaderIdx_(headers, ["업종"]),
    totalUsed: magFindHeaderIdx_(headers, ["누적사용횟수"]),
    monthlyUsed: magFindHeaderIdx_(headers, ["당월사용횟수"]),
    lastMonth: magFindHeaderIdx_(headers, ["최근사용월(YYYY-MM)", "최근사용월"]),
    proposalUrl: magFindHeaderIdx_(headers, ["제안서고유URL"]),
    revisionMemo: magFindHeaderIdx_(headers, ["고객1회수정메모", "고객수정메모"]),
    driveLink: magFindHeaderIdx_(headers, ["드라이브JSON링크"]),
    fileId: magFindHeaderIdx_(headers, ["파일ID", "파일 ID"]),
    statusLog: magFindHeaderIdx_(headers, ["진행상태·회로차단로그", "진행상태"])
  };

  var lastNonEmpty = 0;
  for (var i = headers.length - 1; i >= 0; i--) {
    if (String(headers[i] || "").trim() !== "") {
      lastNonEmpty = i + 1;
      break;
    }
  }
  var isSimpleV5 = (map.sysMeta !== -1) || (map.channelName !== -1 && map.role !== -1 && map.kakaoNickname !== -1);
  var isV55 = isSimpleV5 && (map.complete !== -1 || map.moveToControl !== -1);
  var colCount = isV55
    ? Math.max(MAG_HEADERS_V5.length, lastNonEmpty)
    : (isSimpleV5
      ? Math.max((map.sysMeta !== -1 ? (map.sysMeta + 1) : 12), lastNonEmpty)
      : Math.max(lastNonEmpty, 12));

  return {
    headerRow: hRow,
    dataStartRow: hRow + 1,
    headers: headers,
    map: map,
    isSimpleV5: isSimpleV5,
    isV55: isV55,
    colCount: colCount
  };
}

function magIsAdminPlanLabel_(raw) {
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

function magNormalizeTier_(raw) {
  var s = String(raw === null || raw === undefined ? "" : raw).trim().toLowerCase();
  if (magIsAdminPlanLabel_(s)) return "OPERATOR";
  if (s === "pro" || s.indexOf("pro(") === 0 || s.indexOf("pro/") === 0 || s.indexOf("pro ") === 0) return "Pro";
  if (s === "starter") return "Starter";
  return "가망고객";
}

function magFormatPlan_(tier, rawPlanOpt) {
  var rp = magCellStr_(rawPlanOpt || "");
  if (rp && magIsAdminPlanLabel_(rp)) return "운영자";
  var t = magNormalizeTier_(tier);
  if (t === "OPERATOR") return "운영자";
  if (t === "Pro") return "PRO";
  return t;
}

function magNormalizeRole_(raw, tierOpt) {
  if (tierOpt !== undefined && tierOpt !== null) {
    var nt = magNormalizeTier_(tierOpt);
    if (nt !== "Pro" && nt !== "OPERATOR") return "마스터";
  }
  var s = String(raw === null || raw === undefined ? "" : raw)
    .replace(/[👑↳└→\->]/g, "")
    .trim()
    .toLowerCase();
  if (s === "관리자" || s.indexOf("관리자") !== -1 || s === "admin" || s === "manager" || s === "staff") {
    return "관리자";
  }
  return "마스터";
}

function magFormatRole_(role, tierOpt) {
  return magNormalizeRole_(role, tierOpt) === "관리자" ? "↳ 관리자" : "👑 마스터";
}

function magIsValidDate_(val) {
  return Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime());
}

function magFormatDateKst_(dateObj, pattern) {
  var d = magIsValidDate_(dateObj) ? dateObj : new Date();
  var fmt = pattern || "yyyy-MM-dd HH:mm";
  if (typeof Utilities !== "undefined" && Utilities && typeof Utilities.formatDate === "function") {
    try {
      return Utilities.formatDate(d, "Asia/Seoul", fmt);
    } catch (e) {}
  }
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
  if (fmt === "yyyyMMdd_HHmm") return y + mo + da + "_" + hh + mi;
  if (fmt === "yyyyMMdd_HHmmss") return y + mo + da + "_" + hh + mi + ss;
  return y + "-" + mo + "-" + da + " " + hh + ":" + mi;
}

function magCellStr_(val) {
  if (val === null || val === undefined || typeof val === "boolean") return "";
  if (magIsValidDate_(val)) return magFormatDateKst_(val, "yyyy-MM-dd HH:mm");
  return String(val).trim();
}

function magCellInt_(val, fallback) {
  var fb = (typeof fallback === "number" && isFinite(fallback)) ? fallback : 0;
  if (val === null || val === undefined || val === "" || typeof val === "boolean") return fb;
  if (typeof val === "number") return isFinite(val) ? Math.max(0, Math.floor(val)) : fb;
  var n = parseInt(String(val).trim(), 10);
  return isNaN(n) ? fb : Math.max(0, n);
}

function magNormalizeChannelKey_(channelName, channelId) {
  var cn = magCellStr_(channelName).toLowerCase().replace(/\s+/g, "");
  if (cn && cn.indexOf("__unassigned_") !== 0) return cn;
  var cid = magCellStr_(channelId).toLowerCase().replace(/\s+/g, "");
  return (cid && cid.indexOf("__unassigned_") !== 0) ? ("id:" + cid) : "";
}

function magIsUnassignedChannelKey_(ck) {
  var s = String(ck === null || ck === undefined ? "" : ck).trim();
  return !s || s.indexOf("__unassigned_") === 0;
}

function magBuildUnassignedChannelKey_(kakaoId, phone, origIdx) {
  var uid = magCellStr_(kakaoId);
  var ph = magCellStr_(phone).replace(/[^0-9]/g, "");
  var idx = (typeof origIdx === "number" && Number.isFinite(origIdx)) ? origIdx : 0;
  var token = uid || ph || ("row" + idx);
  return "__unassigned_" + token + "_" + idx;
}

function magNormalizeYearMonth_(val) {
  if (val === null || val === undefined || val === "" || typeof val === "boolean") return "";
  if (magIsValidDate_(val)) {
    return magFormatDateKst_(val, "yyyy-MM");
  }
  var s = String(val).trim();
  var m = s.match(/^(\d{4})[-\/\.\s]+(\d{1,2})/);
  if (m) {
    var mm = m[2].length === 1 ? ("0" + m[2]) : m[2];
    return m[1] + "-" + mm;
  }
  return "";
}

function magParseSysMeta_(raw) {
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

function magParseUsageCell_(raw) {
  var s = String(raw === null || raw === undefined ? "" : raw).trim();
  if (!s) return { hasValue: false, personal: 0, total: 0 };
  var pm = s.match(/본인\s*(\d+)/);
  var sm = s.match(/(\d+)\s*\/\s*(\d+)/);
  var im = s.match(/^(\d+)/);
  if (pm) {
    return { hasValue: true, personal: parseInt(pm[1], 10) || 0, total: sm ? (parseInt(sm[1], 10) || 0) : (parseInt(pm[1], 10) || 0) };
  }
  if (sm) {
    var u = parseInt(sm[1], 10) || 0;
    return { hasValue: true, personal: u, total: u };
  }
  if (im) {
    var n = parseInt(im[1], 10) || 0;
    return { hasValue: true, personal: n, total: n };
  }
  return { hasValue: false, personal: 0, total: 0 };
}

function magReadCell_(rowArr, idx) {
  if (idx < 0 || idx >= rowArr.length) return "";
  return rowArr[idx];
}

function magEscapeHtml_(raw) {
  return String(raw === null || raw === undefined ? "" : raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function magFormatCellVal_(val) {
  if (val === null || val === undefined || val === "" || typeof val === "boolean") return "";
  if (magIsValidDate_(val)) {
    return magFormatDateKst_(val, "yyyy-MM-dd HH:mm");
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
  return s;
}

function magSafeTimestampMs_(val) {
  if (val === null || val === undefined || val === "" || typeof val === "boolean") return 0;
  if (magIsValidDate_(val)) {
    var t = val.getTime();
    return (Number.isFinite(t) && t > 0) ? t : 0;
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
    var ms = dt.getTime();
    return (Number.isFinite(ms) && ms > 0) ? ms : 0;
  }
  var fb = new Date(s).getTime();
  return (Number.isFinite(fb) && fb > 0) ? fb : 0;
}

function magTryRestoreChannelMetaFromDrive_(fileId) {
  var result = { channelName: "", kakaoNickname: "" };
  var fid = magCellStr_(fileId);
  if (!fid) return result;
  if (typeof DriveApp === "undefined" || !DriveApp || typeof DriveApp.getFileById !== "function") {
    return result;
  }
  try {
    var f = DriveApp.getFileById(fid);
    if (!f || typeof f.getBlob !== "function") return result;
    var raw = f.getBlob().getDataAsString("UTF-8");
    if (!raw) return result;
    var parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return result;
    var brand = (parsed.brand && typeof parsed.brand === "object") ? parsed.brand : {};
    var meta = (parsed.meta && typeof parsed.meta === "object") ? parsed.meta : {};
    var partner = (parsed.partner_info && typeof parsed.partner_info === "object") ? parsed.partner_info : {};
    var tab1 = (parsed.tab1_basic_settings && typeof parsed.tab1_basic_settings === "object") ? parsed.tab1_basic_settings : {};
    var auth = (parsed.auth && typeof parsed.auth === "object") ? parsed.auth : {};
    result.channelName = magCellStr_(
      brand.name || meta.brand_name || partner.channel_name || partner.brand_name ||
      partner.business_name || tab1.channel_name || parsed.channelName || parsed.channel_name || ""
    );
    result.kakaoNickname = magCellStr_(
      partner.kakao_nickname || partner.kakaoNickname || auth.kakao_nickname ||
      auth.kakaoNickname || auth.nickname || parsed.kakao_nickname || parsed.kakaoNickname || ""
    );
  } catch (e) {
    Logger.log("[magTryRestoreChannelMetaFromDrive_ Skip] " + fid + " / " + e);
  }
  return result;
}

function magIsValidRawRow_(rowArr, schema) {
  if (!rowArr || !schema || !schema.map) return false;
  var m = schema.map;
  var meta = (m.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(rowArr, m.sysMeta)) : {};
  var chName = magCellStr_(m.channelName !== -1 ? magReadCell_(rowArr, m.channelName) : "") || magCellStr_(meta.channelName);
  var realName = magCellStr_(m.realName !== -1 ? magReadCell_(rowArr, m.realName) : "") || magCellStr_(meta.realName);
  var nick = magCellStr_(m.kakaoNickname !== -1 ? magReadCell_(rowArr, m.kakaoNickname) : "") || magCellStr_(meta.kakaoNickname);
  var phone = magCellStr_(m.phone !== -1 ? magReadCell_(rowArr, m.phone) : "") || magCellStr_(meta.phone);
  var kakaoId = magCellStr_(m.kakaoId !== -1 ? magReadCell_(rowArr, m.kakaoId) : "") || magCellStr_(meta.kakaoId);
  var createdAt = magFormatCellVal_(m.createdAt !== -1 ? magReadCell_(rowArr, m.createdAt) : "") || magFormatCellVal_(meta.createdAt);
  var fileId = magCellStr_(m.fileId !== -1 ? magReadCell_(rowArr, m.fileId) : "") || magCellStr_(meta.fileId);
  var driveLink = magCellStr_(m.driveLink !== -1 ? magReadCell_(rowArr, m.driveLink) : "") || magCellStr_(meta.driveLink);
  var revisionMemo = magCellStr_(m.revisionMemo !== -1 ? magReadCell_(rowArr, m.revisionMemo) : "") || magCellStr_(meta.revisionMemo);
  var statusLog = magCellStr_(m.statusLog !== -1 ? magReadCell_(rowArr, m.statusLog) : "") || magCellStr_(meta.statusLog);
  var proposalUrl = magCellStr_(m.proposalUrl !== -1 ? magReadCell_(rowArr, m.proposalUrl) : "") || magCellStr_(meta.proposalUrl);
  var note = magCellStr_(m.note !== -1 ? magReadCell_(rowArr, m.note) : "") || magCellStr_(meta.note);
  return !!(chName || realName || nick || phone || kakaoId || createdAt || fileId || driveLink || revisionMemo || statusLog || proposalUrl || note);
}

function magCreateBackupTab_(ss, sheet) {
  var base = "백업_V23_" + magFormatDateKst_(new Date(), "yyyyMMdd_HHmm");
  if (!ss || !sheet || typeof sheet.copyTo !== "function") return "";
  try {
    var name = base;
    var seq = 1;
    while (typeof ss.getSheetByName === "function" && ss.getSheetByName(name)) {
      name = base + "_" + seq;
      seq++;
    }
    var copy = sheet.copyTo(ss);
    if (copy && typeof copy.setName === "function") copy.setName(name);
    return name;
  } catch (e) {
    Logger.log("[magCreateBackupTab_ Warning] " + e);
    return "";
  }
}

function magSafeHttpUrl_(raw) {
  var s = String(raw === null || raw === undefined ? "" : raw).trim();
  if (/^https?:\/\//i.test(s)) {
    return s;
  }
  return "";
}

function magBuildPartnerEditUrl_(fileId) {
  var fid = String(fileId || "").trim();
  if (!fid) return "";
  if (typeof buildPartnerEditUrl_ === "function") {
    return buildPartnerEditUrl_(fid);
  }
  var base = "";
  try {
    var props = PropertiesService.getScriptProperties();
    base = String(props.getProperty("INTERVIEW_BOT_URL") || "").trim();
    if (!base) {
      var bUrl = String(props.getProperty("BUILDER_URL") || "").trim();
      if (bUrl && bUrl.indexOf("LandingBuilder.html") !== -1) {
        base = bUrl.replace("LandingBuilder.html", "InterviewBot.html");
      }
    }
    if (!base) {
      var pUrl = String(props.getProperty("PROPOSAL_URL") || "").trim();
      if (pUrl && pUrl.indexOf("Proposal.html") !== -1) {
        base = pUrl.replace("Proposal.html", "InterviewBot.html");
      }
    }
  } catch (e) {}
  if (!base) {
    base = "https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html";
  }
  var sep = (base.indexOf("?") === -1) ? "?" : "&";
  return base + sep + "edit=" + encodeURIComponent(fid);
}

/* =========================================================================
 * 3. 설치형 onEdit 트리거 1클릭 자동 등록 (최초 1회)
 * ========================================================================= */
function installMagnifierEditTrigger() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("활성화된 구글 스프레드시트를 찾을 수 없습니다. 구글 시트의 [확장 프로그램 > Apps Script]에서 실행해 주세요.");
  }

  var existingTriggers = ScriptApp.getProjectTriggers();
  var removedCount = 0;
  for (var i = 0; i < existingTriggers.length; i++) {
    if (existingTriggers[i].getHandlerFunction() === MAG_EDIT_HANDLER_NAME) {
      ScriptApp.deleteTrigger(existingTriggers[i]);
      removedCount++;
    }
  }

  ScriptApp.newTrigger(MAG_EDIT_HANDLER_NAME)
    .forSpreadsheet(ss)
    .onEdit()
    .create();

  var msg =
    "관제탑 [상세보기] 클릭 모달 + [채널명/역할/플랜] 수정 시 자동 정렬 트리거가 정상 설치되었습니다.\n\n" +
    "- 대상 시트: " + MAG_SHEET_NAME_CONTROL + " / " + MAG_SHEET_NAME_CONTROL_ALT + "\n" +
    "- 작동 방식: [상세보기] 체크박스 클릭 시 상세 모달 즉시 표시, [채널명/역할/플랜] 변경 시 마스터->관리자 자동 정렬" +
    (removedCount > 0 ? ("\n- 기존 중복 트리거 정리: " + removedCount + "건") : "");

  try {
    SpreadsheetApp.getUi().alert("⚙️ 관제탑 자동 트리거 설치 완료", msg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (uiErr) {
    Logger.log("[installMagnifierEditTrigger] " + msg);
  }
  return { ok: true, handler: MAG_EDIT_HANDLER_NAME, removedDuplicates: removedCount };
}

/* =========================================================================
 * 4. 설치형 onEdit 핸들러: 관제탑 + 캠페인접수이력 양 시트 지원
 *    - [상세보기] 체크박스 클릭 -> 모달 오픈 (양 시트 공통)
 *    - 관제탑 [완료] 체크박스 클릭 -> 세팅완료 전환 후 [캠페인접수이력] 이동 + 양 시트 최신순 정렬
 *    - [캠페인접수이력] [관제탑 이동] 체크박스 클릭 -> 작업상태 복원 후 관제탑 복귀 + 양 시트 최신순 정렬
 *    - [채널명 / 역할 / 플랜] 수동 수정 -> 자동 정렬 + 36px 고정
 * ========================================================================= */
function magIsCheckboxTriggered_(e) {
  var rawVal = (typeof e.value !== "undefined") ? e.value : e.range.getValue();
  var rawStr = String(rawVal === null || rawVal === undefined ? "" : rawVal).trim().toUpperCase();
  return (rawVal === true || rawStr === "TRUE" || rawStr === "🔍 상세" || e.range.getValue() === true);
}

function onMagnifierSheetEdit(e) {
  try {
    if (!e || !e.range) return;
    var sheet = e.range.getSheet();
    if (!sheet) return;
    var sheetName = sheet.getName();
    var isControl = magIsControlSheetName_(sheetName);
    var isHistory = magIsHistorySheetName_(sheetName);
    if (!isControl && !isHistory) return;

    var schema = magGetSchema_(sheet);
    var row = e.range.getRow();
    var col = e.range.getColumn();
    if (row < schema.dataStartRow) return;

    var detailCol = (schema.map.detail !== -1) ? (schema.map.detail + 1) : -1;
    var completeCol = (schema.map.complete !== -1) ? (schema.map.complete + 1) : -1;
    var moveToControlCol = (schema.map.moveToControl !== -1) ? (schema.map.moveToControl + 1) : -1;
    var channelCol = (schema.map.channelName !== -1) ? (schema.map.channelName + 1) : -1;
    var roleCol = (schema.map.role !== -1) ? (schema.map.role + 1) : -1;
    var planCol = (schema.map.plan !== -1) ? (schema.map.plan + 1) : -1;
    var settingStatusCol = (schema.map.settingStatus !== -1) ? (schema.map.settingStatus + 1) : -1;
    var createdAtCol = (schema.map.createdAt !== -1) ? (schema.map.createdAt + 1) : -1;

    // 1) 동적 [상세보기] 체크박스 클릭 감지 -> 체크 해제 후 모달 즉시 오픈 (관제탑 + 캠페인접수이력 공통)
    if (detailCol !== -1 && col === detailCol) {
      if (!magIsCheckboxTriggered_(e)) return;
      e.range.setValue(false);
      if (typeof SpreadsheetApp.flush === "function") SpreadsheetApp.flush();
      openRowMagnifierModal_(sheet, row);
      return;
    }

    // 2) 관제탑 [완료] 체크박스 클릭 감지 -> [캠페인접수이력] 이동 + 양 시트 최신순 정렬
    if (isControl && completeCol !== -1 && col === completeCol) {
      if (!magIsCheckboxTriggered_(e)) return;
      var archiveRes = (typeof archiveControlTowerRowToHistory === "function")
        ? archiveControlTowerRowToHistory(sheet, row)
        : magArchiveRowToHistoryStandalone_(sheet, row);
      try {
        var ssA = magGetSpreadsheet_();
        if (ssA && archiveRes && archiveRes.ok) {
          ssA.toast(
            "[" + (archiveRes.channelName || archiveRes.realName || "파트너") + "] 세팅완료 처리 후 [캠페인접수이력]으로 이동했습니다.",
            "✅ 완료 이력 이동",
            5
          );
        }
      } catch (tA) {}
      return;
    }

    // 3) [캠페인접수이력] [관제탑 이동] 체크박스 클릭 감지 -> 관제탑 복귀 + 양 시트 최신순 정렬
    if (isHistory && moveToControlCol !== -1 && col === moveToControlCol) {
      if (!magIsCheckboxTriggered_(e)) return;
      var restoreRes = (typeof restoreHistoryRowToControlTower === "function")
        ? restoreHistoryRowToControlTower(sheet, row)
        : magRestoreRowToControlStandalone_(sheet, row);
      try {
        var ssR = magGetSpreadsheet_();
        if (ssR && restoreRes && restoreRes.ok) {
          ssR.toast(
            "[" + (restoreRes.channelName || restoreRes.realName || "파트너") + "] 관제탑으로 복귀했습니다. (상태: " + (restoreRes.restoredSettingStatus || "결제·세팅요청") + ")",
            "↩️ 관제탑 복귀 완료",
            5
          );
        }
      } catch (tR) {}
      return;
    }

    // 3-B) [V10.5.2] 관제탑 [세팅상태] 수동 변경 감지 -> 세팅완료/비활성 상태 즉시 자동 숨김(hideRows) + 회원·리드원장 동기화
    if (isControl && settingStatusCol !== -1 && col === settingStatusCol) {
      var nextStatusVal = magCellStr_((typeof e.value !== "undefined" && e.value !== null) ? e.value : e.range.getValue());
      var rowValsSt = sheet.getRange(row, 1, 1, schema.colCount).getValues()[0];
      var sysMetaSt = (schema.map.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(rowValsSt, schema.map.sysMeta)) : {};
      var nowStDate = new Date();
      var nowStShort = magFormatDateKst_(nowStDate, "yyyy-MM-dd HH:mm");
      if (schema.map.sysMeta !== -1) {
        sysMetaSt.settingStatus = nextStatusVal;
        if (nextStatusVal === "세팅완료") {
          if (!sysMetaSt.completedAt) sysMetaSt.completedAt = nowStShort;
          if (!sysMetaSt.completedAtMs) sysMetaSt.completedAtMs = nowStDate.getTime();
        }
        sheet.getRange(row, schema.map.sysMeta + 1).setValue(JSON.stringify(sysMetaSt));
      }
      var stRowId = magExtractRowIdentity_(rowValsSt, schema);
      var stChName = magCellStr_(schema.map.channelName !== -1 ? magReadCell_(rowValsSt, schema.map.channelName) : "") || magCellStr_(sysMetaSt.channelName);
      var stRealName = magCellStr_(schema.map.realName !== -1 ? magReadCell_(rowValsSt, schema.map.realName) : "") || magCellStr_(sysMetaSt.realName);
      var stPlanRaw = magCellStr_(schema.map.plan !== -1 ? magReadCell_(rowValsSt, schema.map.plan) : "") || magCellStr_(sysMetaSt.plan);
      var ssSt = magGetSpreadsheet_();
      if (ssSt && (stRowId.kakaoId || stRowId.phone)) {
        var ledgerPayloadSt = {
          kakaoId: stRowId.kakaoId,
          phone: stRowId.phone,
          name: stRealName,
          channelName: stChName,
          plan: stPlanRaw || "가망고객",
          stage: nextStatusVal || "세팅완료",
          latestCampaignTitle: magCellStr_(sysMetaSt.campaignTitle || stChName),
          latestFileId: magCellStr_(sysMetaSt.fileId),
          nowShort: nowStShort
        };
        if (typeof upsertMemberLedgerRow_ === "function") {
          upsertMemberLedgerRow_(ssSt, ledgerPayloadSt, { preserveHigherStage: false });
        } else {
          magUpsertMemberLedgerRowStandalone_(ssSt, ledgerPayloadSt, { preserveHigherStage: false });
        }
      }
      if (!magIsActiveWorkQueueStatus_(nextStatusVal)) {
        if (typeof sheet.hideRows === "function") {
          try { sheet.hideRows(row, 1); } catch (eHideSt) {}
        }
      } else {
        if (typeof sheet.showRows === "function") {
          try { sheet.showRows(row, 1); } catch (eShowSt) {}
        }
      }
      return;
    }

    // 4) [V6.0.1 / V7.1 / V10.5.2] 운영자가 관제탑 [채널명 / 역할 / 플랜] 수동 변경 시 양 시트·회원원장 실시간 동기화 + 자동 정렬
    if (isControl && ((channelCol !== -1 && col === channelCol) ||
        (roleCol !== -1 && col === roleCol) ||
        (planCol !== -1 && col === planCol))) {
      if (planCol !== -1 && col === planCol) {
        if (typeof ensurePlanValidationV71_ === "function") {
          ensurePlanValidationV71_(sheet, row);
        } else {
          magEnsurePlanValidationV71_(sheet, row);
        }
      }
      // 회원·리드원장에도 채널명·플랜 즉시 동기화
      try {
        var ssProf = magGetSpreadsheet_();
        var rowValsProf = sheet.getRange(row, 1, 1, schema.colCount).getValues()[0];
        var profId = magExtractRowIdentity_(rowValsProf, schema);
        var profMeta = (schema.map.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(rowValsProf, schema.map.sysMeta)) : {};
        var profCh = magCellStr_(schema.map.channelName !== -1 ? magReadCell_(rowValsProf, schema.map.channelName) : "") || magCellStr_(profMeta.channelName);
        var profPlan = magCellStr_(schema.map.plan !== -1 ? magReadCell_(rowValsProf, schema.map.plan) : "") || magCellStr_(profMeta.plan);
        var profName = magCellStr_(schema.map.realName !== -1 ? magReadCell_(rowValsProf, schema.map.realName) : "") || magCellStr_(profMeta.realName);
        if (ssProf && (profId.kakaoId || profId.phone)) {
          var profPayload = {
            kakaoId: profId.kakaoId,
            phone: profId.phone,
            name: profName,
            channelName: profCh,
            plan: profPlan,
            rawPlan: profPlan
          };
          if (typeof upsertMemberLedgerRow_ === "function") {
            upsertMemberLedgerRow_(ssProf, profPayload, { forcePlan: !!profPlan, forceChannelName: !!profCh, preserveHigherStage: true });
          } else {
            magUpsertMemberLedgerRowStandalone_(ssProf, profPayload, { forcePlan: !!profPlan, forceChannelName: !!profCh, preserveHigherStage: true });
          }
        }
      } catch (eSyncLed) {}
      if (typeof syncMemberProfileAcrossSheets_ === "function") {
        syncMemberProfileAcrossSheets_(sheet, row);
      } else {
        magSyncMemberProfileAcrossSheetsStandalone_(sheet, row);
      }
      return;
    }

    if (isControl && (createdAtCol !== -1 && col === createdAtCol)) {
      if (typeof sortAndGroupControlTowerRows === "function") {
        sortAndGroupControlTowerRows(sheet);
      } else {
        magSortAndGroupStandalone_(sheet);
      }
      return;
    }

    if (isHistory && ((channelCol !== -1 && col === channelCol) ||
        (roleCol !== -1 && col === roleCol) ||
        (planCol !== -1 && col === planCol) ||
        (createdAtCol !== -1 && col === createdAtCol))) {
      if (typeof sortCampaignHistorySheet_ === "function") {
        sortCampaignHistorySheet_(sheet);
      } else {
        magSortHistoryStandalone_(sheet);
      }
    }
  } catch (err) {
    Logger.log("[onMagnifierSheetEdit ERROR] " + err);
  }
}

/* =========================================================================
 * 5. 메뉴 액션 래퍼 (Backend_Proxy.gs 공존 및 단독 실행 모두 100% 호환)
 * ========================================================================= */
function openSelectedRowMagnifierModal() {
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    ui.alert("활성 스프레드시트를 찾을 수 없습니다.");
    return;
  }

  var sheet = ss.getActiveSheet();
  if (!sheet || !magIsSupportedSheetName_(sheet.getName())) {
    ui.alert(
      "시트 안내",
      "[" + MAG_SHEET_NAME_CONTROL + "] 또는 [" + MAG_SHEET_NAME_HISTORY + "] 시트에서 고객 데이터 행을 선택한 뒤 실행해 주세요.",
      ui.ButtonSet.OK
    );
    return;
  }

  var schema = magGetSchema_(sheet);
  var activeRange = sheet.getActiveRange();
  var row = activeRange ? activeRange.getRow() : 0;
  if (row < schema.dataStartRow) {
    ui.alert(
      "행 선택 안내",
      schema.dataStartRow + "행 이후의 고객 데이터 행을 선택한 뒤 다시 실행해 주세요. (현재 선택: " + row + "행)",
      ui.ButtonSet.OK
    );
    return;
  }

  openRowMagnifierModal_(sheet, row);
}

function showActiveWorkQueueOnlyMenu() {
  var sheet = magGetControlSheet_();
  if (!sheet) {
    throw new Error("통합 관제탑 시트를 찾을 수 없습니다.");
  }
  var res = (typeof enforceActiveWorkQueueView_ === "function")
    ? enforceActiveWorkQueueView_(sheet)
    : magEnforceActiveWorkQueueViewStandalone_(sheet);
  try {
    var ss = magGetSpreadsheet_();
    if (ss) {
      ss.toast(
        "작업중 " + (res.visibleActiveRows || 0) + "건 표시 · 완료/비작업 " + (res.hiddenInactiveRows || 0) + "건 숨김 완료",
        "🧹 작업중만 보기",
        5
      );
    }
  } catch (tErr) {}
  return res;
}

function showAllControlTowerRowsMenu() {
  var sheet = magGetControlSheet_();
  if (!sheet) {
    throw new Error("통합 관제탑 시트를 찾을 수 없습니다.");
  }
  var res = (typeof showAllControlTowerRows_ === "function")
    ? showAllControlTowerRows_(sheet)
    : magShowAllControlTowerRowsStandalone_(sheet);
  try {
    var ss = magGetSpreadsheet_();
    if (ss) {
      ss.toast(
        "완료 내역 포함 전체 " + (res.shownRows || 0) + "행 숨김 해제 완료",
        "👁️ 전체 보기",
        5
      );
    }
  } catch (tErr) {}
  return res;
}

function magIsActiveWorkQueueStatus_(status) {
  var st = magCellStr_(status || "");
  return (
    st === "결제·세팅요청" ||
    st === "수정요청" ||
    st === "시안수정요청" ||
    st === "미확인"
  );
}

function magUpsertMemberLedgerRowStandalone_(ss, info, optsOpt) {
  if (!ss || !info) return { ok: false };
  var opts = optsOpt || {};
  var kakaoId = magCellStr_(info.kakaoId || "");
  var phone = magNormalizePhone_(info.phone || "");
  var phoneValid = magIsValidPhoneForMatch_(phone);
  if (!kakaoId && !phoneValid) return { ok: false };

  var sheet = ss.getSheetByName(MAG_SHEET_NAME_MEMBER_LEDGER);
  if (!sheet) {
    sheet = ss.insertSheet(MAG_SHEET_NAME_MEMBER_LEDGER);
    sheet.getRange(1, 1, 1, MAG_MEMBER_LEDGER_HEADERS.length).setValues([MAG_MEMBER_LEDGER_HEADERS]);
  }
  var lastRow = sheet.getLastRow();
  var nowShort = magCellStr_(info.nowShort || "") || magFormatDateKst_(new Date(), "yyyy-MM-dd HH:mm");
  var colCount = MAG_MEMBER_LEDGER_HEADERS.length;
  var foundRowNum = -1;
  var foundVals = null;
  if (lastRow >= 2) {
    var allVals = sheet.getRange(2, 1, lastRow - 1, colCount).getValues();
    for (var i = 0; i < allVals.length; i++) {
      var rPhone = magNormalizePhone_(allVals[i][3] || "");
      var rUid = magCellStr_(allVals[i][10]);
      if ((kakaoId && rUid && kakaoId === rUid) || (phoneValid && magIsValidPhoneForMatch_(rPhone) && phone === rPhone)) {
        foundRowNum = 2 + i;
        foundVals = allVals[i];
        break;
      }
    }
  }
  var planDisp = magFormatPlan_(info.plan || "가망고객", info.rawPlan || "");
  var last4 = phone && phone.length >= 4 ? phone.slice(-4) : "";
  if (foundRowNum !== -1 && foundVals) {
    var nextCh = (info.channelName && (opts.forceChannelName || !magCellStr_(foundVals[5]))) ? magCellStr_(info.channelName) : magCellStr_(foundVals[5]);
    var nextPlan = (opts.forcePlan && info.plan) ? planDisp : (magCellStr_(foundVals[6]) || planDisp);
    var nextStage = magCellStr_(info.stage || "") || magCellStr_(foundVals[7]) || "로그인";
    var nextTitle = magCellStr_(info.latestCampaignTitle || "") || magCellStr_(foundVals[8]);
    var nextFid = magCellStr_(info.latestFileId || "") || magCellStr_(foundVals[9]);
    var outRow = [
      nowShort,
      magFormatCellVal_(foundVals[1]) || nowShort,
      magCellStr_(info.name) || magCellStr_(foundVals[2]) || "고객님",
      phoneValid ? phone : magNormalizePhone_(foundVals[3] || ""),
      last4 || magCellStr_(foundVals[4]),
      nextCh,
      nextPlan,
      nextStage,
      nextTitle,
      nextFid,
      kakaoId || magCellStr_(foundVals[10]),
      magCellStr_(foundVals[11])
    ];
    sheet.getRange(foundRowNum, 1, 1, colCount).setValues([outRow]);
    return { ok: true, isNew: false, rowNum: foundRowNum };
  }
  var newRowNum = Math.max(2, lastRow + 1);
  var newRow = [
    nowShort,
    nowShort,
    magCellStr_(info.name) || "고객님",
    phone,
    last4,
    magCellStr_(info.channelName),
    planDisp,
    magCellStr_(info.stage) || "로그인",
    magCellStr_(info.latestCampaignTitle),
    magCellStr_(info.latestFileId),
    kakaoId,
    ""
  ];
  sheet.getRange(newRowNum, 1, 1, colCount).setValues([newRow]);
  return { ok: true, isNew: true, rowNum: newRowNum };
}

function magEnforceActiveWorkQueueViewStandalone_(sheetOpt) {
  var sheet = sheetOpt || magGetControlSheet_();
  if (!sheet) return { ok: false };
  var ss = magGetSpreadsheet_();
  var schema = magGetSchema_(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow <= schema.headerRow) {
    return { ok: true, visibleActiveRows: 0, hiddenInactiveRows: 0, migratedLoginRows: 0 };
  }
  var numRows = lastRow - schema.headerRow;
  var vals = sheet.getRange(schema.headerRow + 1, 1, numRows, schema.colCount).getValues();
  var visibleActiveRows = 0;
  var hiddenInactiveRows = 0;
  var migratedLoginRows = 0;
  for (var i = 0; i < vals.length; i++) {
    var rowNum = schema.headerRow + 1 + i;
    var r = vals[i];
    if (!magIsValidRawRow_(r, schema)) continue;
    var meta = (schema.map.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(r, schema.map.sysMeta)) : {};
    var fid = magCellStr_(schema.map.fileId !== -1 ? magReadCell_(r, schema.map.fileId) : "") || magCellStr_(meta.fileId);
    var st = magCellStr_(schema.map.settingStatus !== -1 ? magReadCell_(r, schema.map.settingStatus) : "") || magCellStr_(meta.settingStatus);
    var rowId = magExtractRowIdentity_(r, schema);
    var chNm = magCellStr_(schema.map.channelName !== -1 ? magReadCell_(r, schema.map.channelName) : "") || magCellStr_(meta.channelName);
    var rlNm = magCellStr_(schema.map.realName !== -1 ? magReadCell_(r, schema.map.realName) : "") || magCellStr_(meta.realName);
    var plNm = magCellStr_(schema.map.plan !== -1 ? magReadCell_(r, schema.map.plan) : "") || magCellStr_(meta.plan);

    if (!fid) {
      if (ss && (rowId.kakaoId || rowId.phone)) {
        magUpsertMemberLedgerRowStandalone_(ss, {
          kakaoId: rowId.kakaoId,
          phone: rowId.phone,
          name: rlNm,
          channelName: chNm,
          plan: plNm,
          stage: "로그인"
        }, { preserveHigherStage: true });
        migratedLoginRows++;
      }
      if (typeof sheet.hideRows === "function") {
        try { sheet.hideRows(rowNum, 1); } catch (eH1) {}
      }
      hiddenInactiveRows++;
      continue;
    }

    if (magIsActiveWorkQueueStatus_(st)) {
      if (typeof sheet.showRows === "function") {
        try { sheet.showRows(rowNum, 1); } catch (eS1) {}
      }
      visibleActiveRows++;
    } else {
      if (typeof sheet.hideRows === "function") {
        try { sheet.hideRows(rowNum, 1); } catch (eH2) {}
      }
      hiddenInactiveRows++;
      if (st === "세팅완료" && ss && (rowId.kakaoId || rowId.phone)) {
        magUpsertMemberLedgerRowStandalone_(ss, {
          kakaoId: rowId.kakaoId,
          phone: rowId.phone,
          name: rlNm,
          channelName: chNm,
          plan: plNm,
          stage: "세팅완료",
          latestFileId: fid
        }, { preserveHigherStage: false });
      }
    }
  }
  return {
    ok: true,
    visibleActiveRows: visibleActiveRows,
    hiddenInactiveRows: hiddenInactiveRows,
    migratedLoginRows: migratedLoginRows
  };
}

function magShowAllControlTowerRowsStandalone_(sheetOpt) {
  var sheet = sheetOpt || magGetControlSheet_();
  if (!sheet) return { ok: false };
  var schema = magGetSchema_(sheet);
  var lastRow = sheet.getLastRow();
  var count = Math.max(0, lastRow - schema.headerRow);
  if (count > 0 && typeof sheet.showRows === "function") {
    try { sheet.showRows(schema.headerRow + 1, count); } catch (eSa) {}
  }
  return { ok: true, shownRows: count };
}

function sortControlTowerByChannelMenu() {
  var sheet = magGetControlSheet_();
  if (!sheet) {
    throw new Error("통합 관제탑 시트를 찾을 수 없습니다.");
  }
  var res = (typeof sortAndGroupControlTowerRows === "function")
    ? sortAndGroupControlTowerRows(sheet)
    : magSortAndGroupStandalone_(sheet);
  try {
    var ss = magGetSpreadsheet_();
    if (ss) {
      ss.toast(
        "채널별 마스터->관리자 최신순 정렬 완료 (" + (res.sortedRows || 0) + "행 / " + (res.groupCount || 0) + "개 그룹 · 높이 36px)",
        "🔄 정렬 완료",
        5
      );
    }
  } catch (tErr) {}
  return res;
}

function sortAllOperationalSheetsMenu() {
  var ss = magGetSpreadsheet_();
  if (!ss) {
    throw new Error("활성 스프레드시트를 찾을 수 없습니다.");
  }
  var res = (typeof sortAllOperationalSheetsByLatestDate === "function")
    ? sortAllOperationalSheetsByLatestDate(ss)
    : magSortAllOperationalSheetsStandalone_(ss);
  try {
    ss.toast(
      "전체 운영 시트 " + (res.totalSortedSheets || 0) + "개 최신 날짜순(내림차순) 정렬 완료",
      "🔄 전체 시트 정렬 완료",
      5
    );
  } catch (tErr) {}
  return res;
}

function syncAllMemberProfilesToHistoryMenu() {
  var ss = magGetSpreadsheet_();
  if (!ss) {
    throw new Error("활성 스프레드시트를 찾을 수 없습니다.");
  }
  var cSheet = magGetControlSheet_();
  if (!cSheet) {
    throw new Error("통합 관제탑 시트를 찾을 수 없습니다.");
  }
  var res = (typeof syncAllMemberProfilesToHistory_ === "function")
    ? syncAllMemberProfilesToHistory_(ss, cSheet)
    : magSyncAllMemberProfilesToHistoryStandalone_(ss, cSheet);

  var summaryMsg =
    "관제탑 최신 회원 정보(채널명·역할·플랜) 기준으로 양 시트 일괄 동기화를 완료했습니다.\n\n" +
    "- 기준 회원 수: " + (res.memberCount || 0) + "명\n" +
    "- 관제탑 보정 행: " + (res.syncedControlRows || 0) + "건\n" +
    "- 캠페인접수이력 보정 행: " + (res.syncedHistoryRows || 0) + "건\n" +
    "- 총 보정 건수: " + (res.totalSyncedRows || 0) + "건" +
    ((res.skippedIsolatedRows || 0) > 0 ? ("\n- 식별정보 공백 격리 행(미동기화): " + res.skippedIsolatedRows + "건") : "");

  try {
    SpreadsheetApp.getUi().alert("🔄 회원 정보 양 시트 일괄 동기화 완료", summaryMsg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (uiErr) {
    Logger.log("[syncAllMemberProfilesToHistoryMenu] " + summaryMsg);
  }
  return res;
}

function migrateControlTowerToSimpleV5Menu() {
  var sheet = magGetControlSheet_();
  if (!sheet) {
    throw new Error("통합 관제탑 시트를 찾을 수 없습니다.");
  }
  var res = (typeof migrateControlTowerToSimpleV5 === "function")
    ? migrateControlTowerToSimpleV5(sheet)
    : magMigrateStandalone_(sheet);
  try {
    var ss = magGetSpreadsheet_();
    if (ss) {
      if (res && res.aborted) {
        ss.toast(
          res.error || "행 수 검증 실패로 마이그레이션을 중단했습니다.",
          "⚠️ 마이그레이션 중단",
          8
        );
      } else {
        ss.toast(
          "심플 V5 마이그레이션 완료 (" + (res.migratedRows || 0) + "행 보존 · 5열 틀고정 · _SYS_META 숨김" +
          (res.backupSheetName ? (" · 백업: " + res.backupSheetName) : "") + ")",
          "✨ 마이그레이션 완료",
          6
        );
      }
    }
  } catch (tErr) {}
  return res;
}

function normalizeControlTowerRowsMenu() {
  if (typeof normalizeAllControlTowerRows === "function") {
    var res = normalizeAllControlTowerRows();
    try {
      var ss = magGetSpreadsheet_();
      if (ss) {
        ss.toast(
          "관제탑 " + (res.normalizedRows || 0) + "행 정리 완료 (높이 36px · 틀고정 " + res.frozenRows + "행/" + res.frozenColumns + "열)",
          "📏 관제탑 정리 완료",
          5
        );
      }
    } catch (e) {}
    return res;
  }
  return magNormalizeStandalone_();
}

/* =========================================================================
 * 6. 단독 실행(Standalone) 대비 정렬·정리·마이그레이션 폴백 구현
 * ========================================================================= */
function magApplyFreeze_(sheet) {
  var schema = magGetSchema_(sheet);
  var phoneColIdx = (schema.map.phone !== -1) ? (schema.map.phone + 1) : (schema.isSimpleV5 ? 5 : 4);
  if (typeof sheet.setFrozenRows === "function") sheet.setFrozenRows(schema.headerRow);
  if (typeof sheet.setFrozenColumns === "function") sheet.setFrozenColumns(phoneColIdx);
  return { frozenRows: schema.headerRow, frozenColumns: phoneColIdx };
}

function magNormalizeStandalone_(sheetOpt) {
  var sheet = sheetOpt || magGetControlSheet_();
  if (!sheet) throw new Error("통합 관제탑 시트를 찾을 수 없습니다.");
  var schema = magGetSchema_(sheet);
  var freezeInfo = magApplyFreeze_(sheet);
  var lastRow = sheet.getLastRow();
  var normalizedRows = 0;
  if (lastRow >= schema.dataStartRow) {
    normalizedRows = lastRow - schema.headerRow;
    var range = sheet.getRange(schema.dataStartRow, 1, normalizedRows, schema.colCount);
    if (SpreadsheetApp.WrapStrategy && typeof range.setWrapStrategy === "function") {
      range.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    } else if (typeof range.setWrap === "function") {
      range.setWrap(false);
    }
    range.setVerticalAlignment("middle");
    if (typeof sheet.setRowHeights === "function") {
      sheet.setRowHeights(schema.dataStartRow, normalizedRows, MAG_ROW_HEIGHT_PX);
    } else {
      for (var r = schema.dataStartRow; r <= lastRow; r++) sheet.setRowHeight(r, MAG_ROW_HEIGHT_PX);
    }
    var cbCols = [];
    if (schema.map.detail !== -1) cbCols.push(schema.map.detail + 1);
    if (schema.map.complete !== -1) cbCols.push(schema.map.complete + 1);
    if (schema.map.moveToControl !== -1) cbCols.push(schema.map.moveToControl + 1);
    for (var ci = 0; ci < cbCols.length; ci++) {
      var dRange = sheet.getRange(schema.dataStartRow, cbCols[ci], normalizedRows, 1);
      if (typeof dRange.insertCheckboxes === "function") dRange.insertCheckboxes();
      var falses = [];
      for (var i = 0; i < normalizedRows; i++) falses.push([false]);
      dRange.setValues(falses);
      dRange.setHorizontalAlignment("center");
      dRange.setVerticalAlignment("middle");
    }
    if (schema.map.sysMeta !== -1 && typeof sheet.hideColumns === "function") {
      try { sheet.hideColumns(schema.map.sysMeta + 1); } catch (e) {}
    }
  }
  magSyncRemoteHeaderV71_(sheet);
  magEnsurePlanValidationV71_(sheet);
  magApplyPlanConditionalFormattingV71_(sheet, schema.dataStartRow);
  return {
    ok: true,
    sheetName: sheet.getName(),
    normalizedRows: normalizedRows,
    frozenRows: freezeInfo.frozenRows,
    frozenColumns: freezeInfo.frozenColumns
  };
}

function magSortAndGroupStandalone_(sheet) {
  var schema = magGetSchema_(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow < schema.dataStartRow || !schema.isSimpleV5) {
    return { ok: true, sortedRows: 0, groupCount: 0, rowHeight: MAG_ROW_HEIGHT_PX };
  }
  var numRows = lastRow - schema.headerRow;
  var vals = sheet.getRange(schema.dataStartRow, 1, numRows, schema.colCount).getValues();
  var m = schema.map;
  var curYm = magFormatDateKst_(new Date(), "yyyy-MM");
  var items = [];
  for (var i = 0; i < vals.length; i++) {
    var row = vals[i].slice();
    if (!magIsValidRawRow_(row, schema)) continue;
    var meta = (m.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(row, m.sysMeta)) : {};
    var chName = magCellStr_(magReadCell_(row, m.channelName)) || magCellStr_(meta.channelName);
    var rawPlanCellStr = magCellStr_(magReadCell_(row, m.plan));
    var isAdminOpRow = rawPlanCellStr !== ""
      ? magIsAdminPlanLabel_(rawPlanCellStr)
      : (magIsAdminPlanLabel_(magCellStr_(meta.rawPlan || "")) || (meta.isAdminOperator === true) || magNormalizeTier_(meta.plan) === "OPERATOR");
    var plan = isAdminOpRow
      ? "OPERATOR"
      : magNormalizeTier_(rawPlanCellStr || meta.plan || "가망고객");
    var role = magNormalizeRole_(magCellStr_(magReadCell_(row, m.role)) || meta.role || "마스터", plan);
    var phone = magCellStr_(magReadCell_(row, m.phone)) || magCellStr_(meta.phone);
    var kakaoId = magCellStr_(meta.kakaoId);
    var createdStr = magFormatCellVal_(magReadCell_(row, m.createdAt));

    var rawCk = magNormalizeChannelKey_(chName, meta.channelId || "");
    var ck = magIsUnassignedChannelKey_(rawCk) ? "" : rawCk;
    var ts = magSafeTimestampMs_(createdStr);
    var ym = magNormalizeYearMonth_(createdStr) || magNormalizeYearMonth_(meta.lastUsedMonth || "");
    var usageParsed = (m.usage !== -1) ? magParseUsageCell_(magReadCell_(row, m.usage)) : { hasValue: false, personal: 0 };
    var pMon = (typeof meta.personalMonthlyUsed === "number" && Number.isFinite(meta.personalMonthlyUsed))
      ? meta.personalMonthlyUsed
      : ((typeof meta.monthlyUsage === "number" && Number.isFinite(meta.monthlyUsage)) ? meta.monthlyUsage : (usageParsed.hasValue ? usageParsed.personal : 0));
    var pTot = (typeof meta.personalTotalUsed === "number" && Number.isFinite(meta.personalTotalUsed))
      ? meta.personalTotalUsed
      : ((typeof meta.totalUsage === "number" && Number.isFinite(meta.totalUsage)) ? meta.totalUsage : pMon);
    var effMon = (ym === curYm) ? pMon : 0;

    items.push({
      row: row,
      meta: meta,
      rawPlan: isAdminOpRow ? "운영자" : "",
      isAdminOperator: isAdminOpRow,
      chName: chName,
      ck: ck,
      kakaoId: kakaoId,
      phone: phone,
      plan: plan,
      role: role,
      effMon: effMon,
      pTot: pTot,
      rolePri: role === "관리자" ? 2 : 1,
      ts: ts,
      origIdx: i
    });
  }

  var chTotals = {};
  for (var c = 0; c < items.length; c++) {
    var it0 = items[c];
    if (it0.plan !== "Pro" || magIsUnassignedChannelKey_(it0.ck)) continue;
    if (!chTotals[it0.ck]) chTotals[it0.ck] = { total: 0, master: 0, admin: 0, count: 0 };
    chTotals[it0.ck].total += it0.effMon;
    chTotals[it0.ck].count += 1;
    if (it0.role === "마스터") chTotals[it0.ck].master += it0.effMon;
    else chTotals[it0.ck].admin += it0.effMon;
  }

  var groupMap = {};
  var groups = [];
  for (var j = 0; j < items.length; j++) {
    var it = items[j];
    var gk = !magIsUnassignedChannelKey_(it.ck)
      ? ("CH::" + it.ck)
      : magBuildUnassignedChannelKey_(it.kakaoId, it.phone, it.origIdx);
    if (!groupMap[gk]) {
      groupMap[gk] = {
        latestTs: (typeof it.ts === "number" && Number.isFinite(it.ts)) ? it.ts : 0,
        minOrig: it.origIdx,
        items: []
      };
      groups.push(groupMap[gk]);
    }
    groupMap[gk].items.push(it);
    if (typeof it.ts === "number" && Number.isFinite(it.ts) && it.ts > groupMap[gk].latestTs) {
      groupMap[gk].latestTs = it.ts;
    }
  }

  groups.sort(function (a, b) {
    var tsA = (typeof a.latestTs === "number" && Number.isFinite(a.latestTs)) ? a.latestTs : 0;
    var tsB = (typeof b.latestTs === "number" && Number.isFinite(b.latestTs)) ? b.latestTs : 0;
    if (tsB !== tsA) return tsB - tsA;
    return a.minOrig - b.minOrig;
  });

  var outRows = [];
  for (var g = 0; g < groups.length; g++) {
    var gItems = groups[g].items;
    gItems.sort(function (a, b) {
      if (a.rolePri !== b.rolePri) return a.rolePri - b.rolePri;
      var tsA = (typeof a.ts === "number" && Number.isFinite(a.ts)) ? a.ts : 0;
      var tsB = (typeof b.ts === "number" && Number.isFinite(b.ts)) ? b.ts : 0;
      if (tsB !== tsA) return tsB - tsA;
      return a.origIdx - b.origIdx;
    });
    for (var k = 0; k < gItems.length; k++) {
      var cur = gItems[k];
      if (m.role !== -1) cur.row[m.role] = magFormatRole_(cur.role, cur.plan);
      if (m.plan !== -1) cur.row[m.plan] = magFormatPlan_(cur.plan, cur.rawPlan);
      if (m.detail !== -1) cur.row[m.detail] = false;
      if (m.complete !== -1) cur.row[m.complete] = false;
      if (m.moveToControl !== -1) cur.row[m.moveToControl] = false;
      var bucket = (cur.plan === "Pro" && !magIsUnassignedChannelKey_(cur.ck) && chTotals[cur.ck]) ? chTotals[cur.ck] : null;
      if (m.usage !== -1) {
        if (cur.plan === "OPERATOR") {
          cur.row[m.usage] = cur.effMon + "회 (무제한)";
        } else if (cur.plan === "Pro") {
          var chTot = bucket ? bucket.total : cur.effMon;
          cur.row[m.usage] = (bucket && (bucket.count > 1 || chTot !== cur.effMon))
            ? (chTot + "/10회 (본인 " + cur.effMon + ")")
            : (chTot + "/10회");
        } else if (cur.plan === "Starter") {
          cur.row[m.usage] = cur.effMon + "/2회";
        } else {
          cur.row[m.usage] = cur.pTot + "/2회";
        }
      }
      if (m.sysMeta !== -1) {
        cur.meta.channelName = cur.chName;
        cur.meta.role = cur.role;
        cur.meta.plan = cur.plan;
        cur.meta.tier = cur.plan;
        cur.meta.rawPlan = (cur.isAdminOperator || cur.plan === "OPERATOR") ? "운영자" : "";
        cur.meta.isAdminOperator = !!(cur.isAdminOperator || cur.plan === "OPERATOR");
        cur.meta.channelKey = cur.ck;
        if (bucket) {
          cur.meta.channelMonthlyUsed = bucket.total;
          cur.meta.masterMonthlyUsed = bucket.master;
          cur.meta.adminMonthlyUsed = bucket.admin;
          cur.meta.channelMemberCount = bucket.count;
        } else {
          cur.meta.channelMonthlyUsed = cur.effMon;
          cur.meta.masterMonthlyUsed = (cur.role === "마스터") ? cur.effMon : 0;
          cur.meta.adminMonthlyUsed = (cur.role === "관리자") ? cur.effMon : 0;
          cur.meta.channelMemberCount = 1;
        }
        cur.row[m.sysMeta] = JSON.stringify(cur.meta);
      }
      outRows.push(cur.row);
    }
  }

  while (outRows.length < numRows) {
    var blank = [];
    for (var bc = 0; bc < schema.colCount; bc++) blank.push("");
    outRows.push(blank);
  }
  sheet.getRange(schema.dataStartRow, 1, outRows.length, schema.colCount).setValues(outRows);
  magNormalizeStandalone_(sheet);
  return { ok: true, sortedRows: items.length, groupCount: groups.length, rowHeight: MAG_ROW_HEIGHT_PX };
}

function magEnsureHistorySheetStandalone_(ss) {
  if (!ss) return null;
  var hSheet = ss.getSheetByName(MAG_SHEET_NAME_HISTORY);
  var totalCols = MAG_HISTORY_HEADERS_V5.length;
  if (!hSheet) {
    hSheet = ss.insertSheet(MAG_SHEET_NAME_HISTORY);
    if (typeof hSheet.getMaxColumns === "function" && hSheet.getMaxColumns() < totalCols) {
      hSheet.insertColumnsAfter(hSheet.getMaxColumns(), totalCols - hSheet.getMaxColumns());
    }
    hSheet.getRange(1, 1, 1, totalCols).setValues([MAG_HISTORY_HEADERS_V5]);
    if (typeof hSheet.setFrozenRows === "function") hSheet.setFrozenRows(1);
    if (typeof hSheet.setFrozenColumns === "function") hSheet.setFrozenColumns(5);
    if (typeof hSheet.hideColumns === "function") {
      try { hSheet.hideColumns(totalCols); } catch (eH) {}
    }
  }
  return hSheet;
}

function magSortHistoryStandalone_(sheet) {
  if (!sheet) return { ok: true, sortedRows: 0 };
  var schema = magGetSchema_(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow < schema.dataStartRow) return { ok: true, sortedRows: 0 };
  var numRows = lastRow - schema.headerRow;
  var vals = sheet.getRange(schema.dataStartRow, 1, numRows, schema.colCount).getValues();
  var m = schema.map;
  var items = [];
  for (var i = 0; i < vals.length; i++) {
    var row = vals[i].slice();
    if (!magIsValidRawRow_(row, schema)) continue;
    var ts = magSafeTimestampMs_(m.createdAt !== -1 ? magReadCell_(row, m.createdAt) : "");
    if (m.detail !== -1) row[m.detail] = false;
    if (m.moveToControl !== -1) row[m.moveToControl] = false;
    items.push({ row: row, ts: ts, origIdx: i });
  }
  items.sort(function (a, b) {
    if (b.ts !== a.ts) return b.ts - a.ts;
    return a.origIdx - b.origIdx;
  });
  var out = [];
  for (var k = 0; k < items.length; k++) out.push(items[k].row);
  while (out.length < numRows) {
    var b = [];
    for (var c = 0; c < schema.colCount; c++) b.push("");
    out.push(b);
  }
  sheet.getRange(schema.dataStartRow, 1, out.length, schema.colCount).setValues(out);
  magNormalizeStandalone_(sheet);
  return { ok: true, sheetName: sheet.getName(), sortedRows: items.length };
}

function magNormalizePhone_(raw) {
  if (raw === null || raw === undefined || typeof raw === "boolean" || magIsValidDate_(raw)) return "";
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

function magIsValidPhoneForMatch_(normPhone) {
  var p = magNormalizePhone_(normPhone || "");
  if (!p || p.length < 9) return false;
  if (p === "01000000000" || p === "00000000000" || /^0+$/.test(p)) return false;
  return true;
}

function magIsSameMemberIdentity_(uidA, phoneA, uidB, phoneB) {
  var aUid = magCellStr_(uidA);
  var bUid = magCellStr_(uidB);
  var aPh = magNormalizePhone_(phoneA || "");
  var bPh = magNormalizePhone_(phoneB || "");
  var aPhOk = magIsValidPhoneForMatch_(aPh);
  var bPhOk = magIsValidPhoneForMatch_(bPh);

  if (!aUid && !aPhOk) return false;
  if (!bUid && !bPhOk) return false;

  if (aUid && bUid) {
    return aUid === bUid;
  }
  return (aPhOk && bPhOk && aPh === bPh);
}

function magExtractRowIdentity_(rowArr, schema) {
  var m = schema.map;
  var meta = (m.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(rowArr, m.sysMeta)) : {};
  var kakaoId = magCellStr_(m.kakaoId !== -1 ? magReadCell_(rowArr, m.kakaoId) : "") || magCellStr_(meta.kakaoId);
  var phone = magNormalizePhone_((m.phone !== -1 ? magReadCell_(rowArr, m.phone) : "") || meta.phone || "");
  return {
    meta: meta,
    kakaoId: kakaoId,
    phone: phone,
    hasValidIdentity: !!(kakaoId || magIsValidPhoneForMatch_(phone))
  };
}

function magApplyMemberProfileToRow_(rowArr, schema, profile) {
  var m = schema.map;
  var meta = (m.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(rowArr, m.sysMeta)) : {};
  var targetPlan = magNormalizeTier_(profile.plan);
  var targetRawPlan = magCellStr_(profile.rawPlan || "");
  var targetIsAdminOp = !!(profile.isAdminOperator || magIsAdminPlanLabel_(targetRawPlan) || targetPlan === "OPERATOR");
  if (targetIsAdminOp) targetPlan = "OPERATOR";
  var targetRole = magNormalizeRole_(profile.role, targetPlan);
  var targetChannelName = magCellStr_(profile.channelName);
  var targetChannelId = magCellStr_(profile.channelId);
  var rawCk = magNormalizeChannelKey_(targetChannelName, targetChannelId);
  var targetChannelKey = magIsUnassignedChannelKey_(rawCk) ? "" : rawCk;
  var roleDisplay = magFormatRole_(targetRole, targetPlan);
  var planDisplay = magFormatPlan_(targetPlan, targetIsAdminOp ? "운영자" : "");

  var changed = false;
  if (m.channelName !== -1 && magCellStr_(rowArr[m.channelName]) !== targetChannelName) {
    rowArr[m.channelName] = targetChannelName;
    changed = true;
  }
  if (m.role !== -1 && magCellStr_(rowArr[m.role]) !== roleDisplay) {
    rowArr[m.role] = roleDisplay;
    changed = true;
  }
  if (m.plan !== -1 && magCellStr_(rowArr[m.plan]) !== planDisplay) {
    rowArr[m.plan] = planDisplay;
    changed = true;
  }
  if (m.sysMeta !== -1) {
    var nextMetaRawPlan = targetIsAdminOp ? "운영자" : "";
    if (magCellStr_(meta.channelName) !== targetChannelName ||
        magCellStr_(meta.channelKey) !== targetChannelKey ||
        magCellStr_(meta.role) !== targetRole ||
        magCellStr_(meta.plan) !== targetPlan ||
        magCellStr_(meta.tier) !== targetPlan ||
        magCellStr_(meta.rawPlan) !== nextMetaRawPlan ||
        (!!meta.isAdminOperator) !== targetIsAdminOp) {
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

function magSyncMemberProfileAcrossSheetsStandalone_(controlSheet, editedRowNum) {
  var cSheet = controlSheet || magGetControlSheet_();
  if (!cSheet) return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
  var cSchema = magGetSchema_(cSheet);
  var lastRow = cSheet.getLastRow();
  if (!editedRowNum || editedRowNum < cSchema.dataStartRow || editedRowNum > lastRow) {
    return { ok: false, skipped: true };
  }

  var cNumRows = lastRow - cSchema.headerRow;
  var cVals = cSheet.getRange(cSchema.dataStartRow, 1, cNumRows, cSchema.colCount).getValues();
  var editedIdx = editedRowNum - cSchema.dataStartRow;
  var editedRow = cVals[editedIdx];
  if (!editedRow || !magIsValidRawRow_(editedRow, cSchema)) {
    return { ok: true, skipped: true, syncedControlRows: 0, syncedHistoryRows: 0, totalSyncedRows: 0 };
  }

  var cm = cSchema.map;
  var srcId = magExtractRowIdentity_(editedRow, cSchema);
  var newChannelName = (cm.channelName !== -1) ? magCellStr_(magReadCell_(editedRow, cm.channelName)) : magCellStr_(srcId.meta.channelName);
  var rawPlanCell = (cm.plan !== -1) ? magCellStr_(magReadCell_(editedRow, cm.plan)) : magCellStr_(srcId.meta.rawPlan || srcId.meta.plan || srcId.meta.tier || "가망고객");
  var newPlan = magNormalizeTier_(rawPlanCell);
  var newIsAdminOp = magIsAdminPlanLabel_(rawPlanCell);
  var newRole = magNormalizeRole_((cm.role !== -1) ? magCellStr_(magReadCell_(editedRow, cm.role)) : (srcId.meta.role || "마스터"), newPlan);
  var newChannelId = (newChannelName && newChannelName === magCellStr_(srcId.meta.channelName)) ? magCellStr_(srcId.meta.channelId) : "";
  var rawCk = magNormalizeChannelKey_(newChannelName, newChannelId);
  var newChannelKey = magIsUnassignedChannelKey_(rawCk) ? "" : rawCk;
  var targetProfile = {
    channelName: newChannelName,
    channelId: newChannelId,
    channelKey: newChannelKey,
    role: newRole,
    plan: newPlan,
    rawPlan: newIsAdminOp ? rawPlanCell : "",
    isAdminOperator: newIsAdminOp
  };

  var canPropagate = srcId.hasValidIdentity;
  var syncedControlRows = 0;
  var cDirty = false;
  for (var i = 0; i < cVals.length; i++) {
    if (!magIsValidRawRow_(cVals[i], cSchema)) continue;
    if (i === editedIdx) {
      magApplyMemberProfileToRow_(cVals[i], cSchema, targetProfile);
      cDirty = true;
      continue;
    }
    if (!canPropagate) continue;
    var candC = magExtractRowIdentity_(cVals[i], cSchema);
    if (!candC.hasValidIdentity) continue;
    if (magIsSameMemberIdentity_(srcId.kakaoId, srcId.phone, candC.kakaoId, candC.phone)) {
      if (magApplyMemberProfileToRow_(cVals[i], cSchema, targetProfile)) {
        syncedControlRows++;
        cDirty = true;
      }
    }
  }
  if (cDirty) {
    cSheet.getRange(cSchema.dataStartRow, 1, cVals.length, cSchema.colCount).setValues(cVals);
  }

  var ss = (typeof cSheet.getParent === "function") ? (cSheet.getParent() || magGetSpreadsheet_()) : magGetSpreadsheet_();
  var hSheet = ss ? ss.getSheetByName(MAG_SHEET_NAME_HISTORY) : null;
  var syncedHistoryRows = 0;
  if (canPropagate && hSheet) {
    var hSchema = magGetSchema_(hSheet);
    var hLastRow = hSheet.getLastRow();
    if (hLastRow >= hSchema.dataStartRow) {
      var hNumRows = hLastRow - hSchema.headerRow;
      var hVals = hSheet.getRange(hSchema.dataStartRow, 1, hNumRows, hSchema.colCount).getValues();
      var hDirty = false;
      for (var j = 0; j < hVals.length; j++) {
        if (!magIsValidRawRow_(hVals[j], hSchema)) continue;
        var candH = magExtractRowIdentity_(hVals[j], hSchema);
        if (!candH.hasValidIdentity) continue;
        if (magIsSameMemberIdentity_(srcId.kakaoId, srcId.phone, candH.kakaoId, candH.phone)) {
          if (magApplyMemberProfileToRow_(hVals[j], hSchema, targetProfile)) {
            syncedHistoryRows++;
            hDirty = true;
          }
        }
      }
      if (hDirty) {
        hSheet.getRange(hSchema.dataStartRow, 1, hVals.length, hSchema.colCount).setValues(hVals);
      }
    }
  }

  magSortAndGroupStandalone_(cSheet);
  if (hSheet) {
    magSortHistoryStandalone_(hSheet);
  }

  return {
    ok: true,
    isolated: !canPropagate,
    channelName: newChannelName,
    channelKey: newChannelKey,
    role: newRole,
    plan: newPlan,
    syncedControlRows: syncedControlRows,
    syncedHistoryRows: syncedHistoryRows,
    totalSyncedRows: syncedControlRows + syncedHistoryRows
  };
}

function magSyncAllMemberProfilesToHistoryStandalone_(ssOpt, controlSheetOpt) {
  var ss = ssOpt || magGetSpreadsheet_();
  var cSheet = controlSheetOpt || (ss ? (ss.getSheetByName(MAG_SHEET_NAME_CONTROL) || ss.getSheetByName(MAG_SHEET_NAME_CONTROL_ALT)) : null) || magGetControlSheet_();
  if (!cSheet) return { ok: false, error: "통합 관제탑 시트를 찾을 수 없습니다." };
  if (!ss && typeof cSheet.getParent === "function") ss = cSheet.getParent() || magGetSpreadsheet_();

  var cSchema = magGetSchema_(cSheet);
  var cLastRow = cSheet.getLastRow();
  if (cLastRow < cSchema.dataStartRow) {
    return { ok: true, memberCount: 0, syncedControlRows: 0, syncedHistoryRows: 0, totalSyncedRows: 0, skippedIsolatedRows: 0 };
  }

  var cNumRows = cLastRow - cSchema.headerRow;
  var cVals = cSheet.getRange(cSchema.dataStartRow, 1, cNumRows, cSchema.colCount).getValues();
  var cm = cSchema.map;
  var candidates = [];
  var skippedIsolatedRows = 0;

  for (var i = 0; i < cVals.length; i++) {
    if (!magIsValidRawRow_(cVals[i], cSchema)) continue;
    var idInfo = magExtractRowIdentity_(cVals[i], cSchema);
    if (!idInfo.hasValidIdentity) {
      skippedIsolatedRows++;
      continue;
    }
    var chName = (cm.channelName !== -1) ? magCellStr_(magReadCell_(cVals[i], cm.channelName)) : magCellStr_(idInfo.meta.channelName);
    var rawPlCell = (cm.plan !== -1) ? magCellStr_(magReadCell_(cVals[i], cm.plan)) : magCellStr_(idInfo.meta.rawPlan || idInfo.meta.plan || idInfo.meta.tier || "가망고객");
    var isAdminOpRow = rawPlCell !== ""
      ? magIsAdminPlanLabel_(rawPlCell)
      : (magIsAdminPlanLabel_(magCellStr_(idInfo.meta.rawPlan || "")) || (idInfo.meta.isAdminOperator === true) || magNormalizeTier_(idInfo.meta.plan) === "OPERATOR");
    var pl = isAdminOpRow ? "OPERATOR" : magNormalizeTier_(rawPlCell);
    var rl = magNormalizeRole_((cm.role !== -1) ? magCellStr_(magReadCell_(cVals[i], cm.role)) : (idInfo.meta.role || "마스터"), pl);
    var chId = (chName && chName === magCellStr_(idInfo.meta.channelName)) ? magCellStr_(idInfo.meta.channelId) : "";
    var rawCk = magNormalizeChannelKey_(chName, chId);
    var ts = magSafeTimestampMs_(cm.createdAt !== -1 ? magReadCell_(cVals[i], cm.createdAt) : "");
    candidates.push({
      idx: i,
      ts: ts,
      kakaoId: idInfo.kakaoId,
      phone: idInfo.phone,
      channelName: chName,
      channelId: chId,
      channelKey: magIsUnassignedChannelKey_(rawCk) ? "" : rawCk,
      role: rl,
      plan: pl,
      rawPlan: isAdminOpRow ? "운영자" : "",
      isAdminOperator: isAdminOpRow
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
      if (magIsSameMemberIdentity_(memberProfiles[mp].kakaoId, memberProfiles[mp].phone, cand.kakaoId, cand.phone)) {
        exists = true;
        break;
      }
    }
    if (!exists) memberProfiles.push(cand);
  }

  function findProfile_(candUid, candPhone) {
    if (candUid) {
      for (var p1 = 0; p1 < memberProfiles.length; p1++) {
        if (memberProfiles[p1].kakaoId && memberProfiles[p1].kakaoId === candUid) {
          return memberProfiles[p1];
        }
      }
    }
    for (var p2 = 0; p2 < memberProfiles.length; p2++) {
      if (magIsSameMemberIdentity_(memberProfiles[p2].kakaoId, memberProfiles[p2].phone, candUid, candPhone)) {
        return memberProfiles[p2];
      }
    }
    return null;
  }

  var syncedControlRows = 0;
  var cDirty = false;
  for (var ci = 0; ci < cVals.length; ci++) {
    if (!magIsValidRawRow_(cVals[ci], cSchema)) continue;
    var cId = magExtractRowIdentity_(cVals[ci], cSchema);
    if (!cId.hasValidIdentity) continue;
    var profC = findProfile_(cId.kakaoId, cId.phone);
    if (!profC) continue;
    if (magApplyMemberProfileToRow_(cVals[ci], cSchema, profC)) {
      syncedControlRows++;
      cDirty = true;
    }
  }
  if (cDirty) {
    cSheet.getRange(cSchema.dataStartRow, 1, cVals.length, cSchema.colCount).setValues(cVals);
  }

  var hSheet = ss ? ss.getSheetByName(MAG_SHEET_NAME_HISTORY) : null;
  var syncedHistoryRows = 0;
  if (hSheet) {
    var hSchema = magGetSchema_(hSheet);
    var hLastRow = hSheet.getLastRow();
    if (hLastRow >= hSchema.dataStartRow) {
      var hNumRows = hLastRow - hSchema.headerRow;
      var hVals = hSheet.getRange(hSchema.dataStartRow, 1, hNumRows, hSchema.colCount).getValues();
      var hDirty = false;
      for (var hi = 0; hi < hVals.length; hi++) {
        if (!magIsValidRawRow_(hVals[hi], hSchema)) continue;
        var hId = magExtractRowIdentity_(hVals[hi], hSchema);
        if (!hId.hasValidIdentity) continue;
        var profH = findProfile_(hId.kakaoId, hId.phone);
        if (!profH) continue;
        if (magApplyMemberProfileToRow_(hVals[hi], hSchema, profH)) {
          syncedHistoryRows++;
          hDirty = true;
        }
      }
      if (hDirty) {
        hSheet.getRange(hSchema.dataStartRow, 1, hVals.length, hSchema.colCount).setValues(hVals);
      }
    }
  }

  magSortAndGroupStandalone_(cSheet);
  if (hSheet) {
    magSortHistoryStandalone_(hSheet);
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

function magArchiveRowToHistoryStandalone_(controlSheet, rowNum) {
  var ss = (controlSheet && typeof controlSheet.getParent === "function") ? (controlSheet.getParent() || magGetSpreadsheet_()) : magGetSpreadsheet_();
  var schema = magGetSchema_(controlSheet);
  var rowVals = controlSheet.getRange(rowNum, 1, 1, schema.colCount).getValues()[0];
  var m = schema.map;
  var meta = (m.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(rowVals, m.sysMeta)) : {};
  var prevStatus = (m.settingStatus !== -1 ? magCellStr_(magReadCell_(rowVals, m.settingStatus)) : "") || "미확인";
  meta.prevSettingStatus = prevStatus;
  meta.completedAt = magFormatDateKst_(new Date(), "yyyy-MM-dd HH:mm");
  if (m.settingStatus !== -1) rowVals[m.settingStatus] = "세팅완료";
  if (m.detail !== -1) rowVals[m.detail] = false;
  if (m.complete !== -1) rowVals[m.complete] = false;
  if (m.sysMeta !== -1) rowVals[m.sysMeta] = JSON.stringify(meta);

  var hSheet = magEnsureHistorySheetStandalone_(ss);
  var hSchema = magGetSchema_(hSheet);
  var targetRow = Math.max(hSchema.dataStartRow, hSheet.getLastRow() + 1);
  magEnsurePlanValidationV71_(hSheet, targetRow);
  magEnsureSettingStatusValidationV64_(hSheet, targetRow);
  hSheet.getRange(targetRow, 1, 1, Math.min(rowVals.length, hSchema.colCount)).setValues([rowVals.slice(0, hSchema.colCount)]);
  if (typeof controlSheet.deleteRow === "function") controlSheet.deleteRow(rowNum);
  magSortAndGroupStandalone_(controlSheet);
  magSortHistoryStandalone_(hSheet);
  return {
    ok: true,
    channelName: m.channelName !== -1 ? magCellStr_(rowVals[m.channelName]) : "",
    realName: m.realName !== -1 ? magCellStr_(rowVals[m.realName]) : "",
    prevSettingStatus: prevStatus,
    completedAt: meta.completedAt
  };
}

function magRestoreRowToControlStandalone_(historySheet, rowNum) {
  var ss = (historySheet && typeof historySheet.getParent === "function") ? (historySheet.getParent() || magGetSpreadsheet_()) : magGetSpreadsheet_();
  var hSchema = magGetSchema_(historySheet);
  var rowVals = historySheet.getRange(rowNum, 1, 1, hSchema.colCount).getValues()[0];
  var m = hSchema.map;
  var meta = (m.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(rowVals, m.sysMeta)) : {};
  var curStatus = (m.settingStatus !== -1 ? magCellStr_(magReadCell_(rowVals, m.settingStatus)) : "") || "세팅완료";
  var restoredStatus = curStatus;
  if (curStatus === "세팅완료") {
    restoredStatus = (meta.prevSettingStatus && meta.prevSettingStatus !== "세팅완료") ? meta.prevSettingStatus : "결제·세팅요청";
  }
  if (m.settingStatus !== -1) rowVals[m.settingStatus] = restoredStatus;
  if (m.detail !== -1) rowVals[m.detail] = false;
  if (m.moveToControl !== -1) rowVals[m.moveToControl] = false;
  if (m.sysMeta !== -1) rowVals[m.sysMeta] = JSON.stringify(meta);

  var cSheet = magGetControlSheet_();
  var cSchema = magGetSchema_(cSheet);
  var targetRow = Math.max(cSchema.dataStartRow, cSheet.getLastRow() + 1);
  magEnsurePlanValidationV71_(cSheet, targetRow);
  magEnsureSettingStatusValidationV64_(cSheet, targetRow);
  cSheet.getRange(targetRow, 1, 1, Math.min(rowVals.length, cSchema.colCount)).setValues([rowVals.slice(0, cSchema.colCount)]);
  if (typeof historySheet.deleteRow === "function") historySheet.deleteRow(rowNum);
  magSortAndGroupStandalone_(cSheet);
  magSortHistoryStandalone_(historySheet);
  return {
    ok: true,
    channelName: m.channelName !== -1 ? magCellStr_(rowVals[m.channelName]) : "",
    realName: m.realName !== -1 ? magCellStr_(rowVals[m.realName]) : "",
    restoredSettingStatus: restoredStatus
  };
}

function magSortAllOperationalSheetsStandalone_(ss) {
  var sheets = (ss && typeof ss.getSheets === "function") ? (ss.getSheets() || []) : [];
  var sorted = [];
  var dateAliases = ["접수일시", "기록일시", "발생일시", "생성일시", "등록일시", "일시", "날짜", "timestamp", "date"];
  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    if (!sh) continue;
    var nm = String(sh.getName() || "").trim();
    if (nm.indexOf("백업_") === 0) continue;
    if (magIsControlSheetName_(nm)) {
      magSortAndGroupStandalone_(sh);
      sorted.push(nm);
      continue;
    }
    if (magIsHistorySheetName_(nm)) {
      magSortHistoryStandalone_(sh);
      sorted.push(nm);
      continue;
    }
    var lr = sh.getLastRow();
    if (lr <= 1) continue;
    var scanR = Math.min(lr, 10);
    var scanC = Math.min(Math.max(typeof sh.getLastColumn === "function" ? sh.getLastColumn() : 12, 1), 20);
    var hdrs = sh.getRange(1, 1, scanR, scanC).getValues();
    var hRow = -1;
    var dCol = -1;
    for (var r = 0; r < hdrs.length; r++) {
      var idx = magFindHeaderIdx_(hdrs[r], dateAliases);
      if (idx !== -1) { hRow = r + 1; dCol = idx; break; }
    }
    if (hRow === -1 || lr <= hRow) continue;
    var nRows = lr - hRow;
    var data = sh.getRange(hRow + 1, 1, nRows, scanC).getValues();
    var list = [];
    for (var j = 0; j < data.length; j++) {
      list.push({ row: data[j], ts: magSafeTimestampMs_(data[j][dCol]), origIdx: j });
    }
    list.sort(function (a, b) { return b.ts !== a.ts ? (b.ts - a.ts) : (a.origIdx - b.origIdx); });
    var out = [];
    for (var k = 0; k < list.length; k++) out.push(list[k].row);
    sh.getRange(hRow + 1, 1, out.length, scanC).setValues(out);
    sorted.push(nm);
  }
  return { ok: true, sortedSheets: sorted, totalSortedSheets: sorted.length };
}

function magMigrateStandalone_(sheet) {
  // Backend_Proxy.gs가 없는 단독 시트 프로젝트에서도 2중 안전장치(백업 탭 + 행 수 검증)로 무손실 이관 지원
  var ss = (sheet && typeof sheet.getParent === "function") ? (sheet.getParent() || magGetSpreadsheet_()) : magGetSpreadsheet_();
  var backupSheetName = magCreateBackupTab_(ss, sheet);

  var oldSchema = magGetSchema_(sheet);
  var lastRow = sheet.getLastRow();
  var oldRows = (lastRow >= oldSchema.dataStartRow)
    ? sheet.getRange(oldSchema.dataStartRow, 1, lastRow - oldSchema.headerRow, oldSchema.colCount).getValues()
    : [];
  var m = oldSchema.map;
  var curYm = magFormatDateKst_(new Date(), "yyyy-MM");
  var beforeCount = 0;
  var migrated = [];

  for (var i = 0; i < oldRows.length; i++) {
    var r = oldRows[i];
    if (!magIsValidRawRow_(r, oldSchema)) continue;
    beforeCount++;

    var prevMeta = (m.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(r, m.sysMeta)) : {};
    var chName = magCellStr_(m.channelName !== -1 ? magReadCell_(r, m.channelName) : "") || magCellStr_(prevMeta.channelName);
    var realName = magCellStr_(m.realName !== -1 ? magReadCell_(r, m.realName) : "") || magCellStr_(prevMeta.realName);
    var nick = magCellStr_(m.kakaoNickname !== -1 ? magReadCell_(r, m.kakaoNickname) : "") || magCellStr_(prevMeta.kakaoNickname);
    var phone = magCellStr_(m.phone !== -1 ? magReadCell_(r, m.phone) : "") || magCellStr_(prevMeta.phone);
    var rawPlanCell = magCellStr_(m.plan !== -1 ? magReadCell_(r, m.plan) : "");
    var effectiveRawPlan = rawPlanCell || magCellStr_(prevMeta.rawPlan || "");
    var isAdminOpRow = magIsAdminPlanLabel_(effectiveRawPlan) || (prevMeta.isAdminOperator === true);
    var plan = magNormalizeTier_(rawPlanCell || prevMeta.plan || "가망고객");
    var role = magNormalizeRole_(magCellStr_(m.role !== -1 ? magReadCell_(r, m.role) : "") || prevMeta.role || "마스터", plan);
    var status = magCellStr_(m.settingStatus !== -1 ? magReadCell_(r, m.settingStatus) : "") || "미확인";
    var createdAt = magFormatCellVal_(m.createdAt !== -1 ? magReadCell_(r, m.createdAt) : "") || magFormatCellVal_(prevMeta.createdAt);
    var note = magCellStr_(m.note !== -1 ? magReadCell_(r, m.note) : "") || magCellStr_(prevMeta.note);
    var kakaoId = magCellStr_(m.kakaoId !== -1 ? magReadCell_(r, m.kakaoId) : "") || magCellStr_(prevMeta.kakaoId);
    var fileId = magCellStr_(m.fileId !== -1 ? magReadCell_(r, m.fileId) : "") || magCellStr_(prevMeta.fileId);
    var industry = magCellStr_(m.industry !== -1 ? magReadCell_(r, m.industry) : "") || magCellStr_(prevMeta.industry);

    if ((!chName || !nick) && fileId) {
      var restored = magTryRestoreChannelMetaFromDrive_(fileId);
      if (!chName && restored.channelName) chName = restored.channelName;
      if (!nick && restored.kakaoNickname) nick = restored.kakaoNickname;
    }
    if (!chName && industry && !note) {
      note = "[업종: " + industry + "]";
    }

    var pTot = (typeof prevMeta.personalTotalUsed === "number" && Number.isFinite(prevMeta.personalTotalUsed))
      ? prevMeta.personalTotalUsed
      : ((typeof prevMeta.totalUsage === "number" && Number.isFinite(prevMeta.totalUsage))
        ? prevMeta.totalUsage
        : (m.totalUsed !== -1 ? magCellInt_(magReadCell_(r, m.totalUsed), 0) : 0));
    var pMon = (typeof prevMeta.personalMonthlyUsed === "number" && Number.isFinite(prevMeta.personalMonthlyUsed))
      ? prevMeta.personalMonthlyUsed
      : ((typeof prevMeta.monthlyUsage === "number" && Number.isFinite(prevMeta.monthlyUsage))
        ? prevMeta.monthlyUsage
        : (m.monthlyUsed !== -1 ? magCellInt_(magReadCell_(r, m.monthlyUsed), 0) : 0));

    var lastUsedMonth = magNormalizeYearMonth_(createdAt) ||
      (m.lastMonth !== -1 ? magNormalizeYearMonth_(magReadCell_(r, m.lastMonth)) : "") ||
      magNormalizeYearMonth_(prevMeta.lastUsedMonth || "");
    var effMon = (lastUsedMonth === curYm) ? pMon : 0;
    var normCk = magNormalizeChannelKey_(chName, prevMeta.channelId || "");

    var metaOut = {
      schemaVersion: 5,
      kakaoId: kakaoId,
      kakaoNickname: nick,
      channelName: chName,
      channelKey: magIsUnassignedChannelKey_(normCk) ? "" : normCk,
      role: role,
      plan: plan,
      rawPlan: isAdminOpRow ? "운영자" : "",
      isAdminOperator: isAdminOpRow,
      personalTotalUsed: pTot,
      personalMonthlyUsed: pMon,
      totalUsage: pTot,
      monthlyUsage: pMon,
      lastUsedMonth: lastUsedMonth,
      registeredAt: magCellStr_(prevMeta.registeredAt) || createdAt || "",
      industry: industry,
      fileId: fileId,
      driveLink: magCellStr_(m.driveLink !== -1 ? magReadCell_(r, m.driveLink) : "") || magCellStr_(prevMeta.driveLink),
      proposalUrl: magCellStr_(m.proposalUrl !== -1 ? magReadCell_(r, m.proposalUrl) : "") || magCellStr_(prevMeta.proposalUrl),
      revisionMemo: magCellStr_(m.revisionMemo !== -1 ? magReadCell_(r, m.revisionMemo) : "") || magCellStr_(prevMeta.revisionMemo),
      statusLog: magCellStr_(m.statusLog !== -1 ? magReadCell_(r, m.statusLog) : "") || magCellStr_(prevMeta.statusLog)
    };

    migrated.push([
      chName,
      magFormatRole_(role, plan),
      realName,
      nick,
      phone,
      magFormatPlan_(plan, isAdminOpRow ? "운영자" : ""),
      (plan === "OPERATOR" ? (effMon + "회 (무제한)") : (plan === "Pro" ? (effMon + "/10회") : (plan === "Starter" ? (effMon + "/2회") : (pTot + "/2회")))),
      status,
      createdAt,
      false,
      false,
      note,
      JSON.stringify(metaOut)
    ]);
  }

  var afterCount = migrated.length;
  if (afterCount !== beforeCount) {
    var errMsg = "단독 마이그레이션 행 수 검증 실패로 덮어쓰기를 중단했습니다. (변환 전: " + beforeCount + "행 / 변환 후: " + afterCount + "행)";
    try { SpreadsheetApp.getUi().alert("⚠️ 마이그레이션 중단 (행 수 불일치)", errMsg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (uiE) {}
    return { ok: false, aborted: true, reason: "ROW_COUNT_MISMATCH", backupSheetName: backupSheetName, beforeCount: beforeCount, afterCount: afterCount, migratedRows: 0, error: errMsg };
  }

  var totalCols = MAG_HEADERS_V5.length;
  try {
    var clearCols = (typeof sheet.getMaxColumns === "function") ? sheet.getMaxColumns() : Math.max(oldSchema.colCount, totalCols);
    var clearRows = (typeof sheet.getMaxRows === "function") ? Math.max(sheet.getMaxRows(), lastRow, 10) : Math.max(lastRow, 10);
    var dvRange = sheet.getRange(5, 1, Math.max(1, clearRows - 4), Math.max(1, clearCols));
    if (typeof dvRange.clearDataValidations === "function") dvRange.clearDataValidations();
  } catch (dvClrErr) {}

  if (typeof sheet.getMaxColumns === "function" && sheet.getMaxColumns() < totalCols && typeof sheet.insertColumnsAfter === "function") {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), totalCols - sheet.getMaxColumns());
  }
  if (typeof sheet.getMaxColumns === "function" && sheet.getMaxColumns() > totalCols) {
    var deletedExtra = false;
    try {
      if (typeof sheet.deleteColumns === "function") {
        sheet.deleteColumns(totalCols + 1, sheet.getMaxColumns() - totalCols);
        deletedExtra = true;
      }
    } catch (e) {}
    if (!deletedExtra) {
      try { sheet.getRange(1, totalCols + 1, Math.max(lastRow, 10), sheet.getMaxColumns() - totalCols).clearContent(); } catch (e2) {}
    }
  }
  sheet.getRange(4, 1, 1, totalCols).setValues([MAG_HEADERS_V5]);

  var clearEnd = Math.max(lastRow, 4 + migrated.length);
  if (clearEnd >= 5) {
    var blankGrid = [];
    for (var br = 0; br < (clearEnd - 4); br++) {
      var bRow = [];
      for (var bc = 0; bc < totalCols; bc++) bRow.push("");
      blankGrid.push(bRow);
    }
    sheet.getRange(5, 1, clearEnd - 4, totalCols).setValues(blankGrid);
  }
  if (migrated.length > 0) {
    sheet.getRange(5, 1, migrated.length, totalCols).setValues(migrated);
  }
  if (typeof SpreadsheetApp !== "undefined" && SpreadsheetApp && typeof SpreadsheetApp.flush === "function") {
    try { SpreadsheetApp.flush(); } catch (fErr) {}
  }
  var freezeInfo = magApplyFreeze_(sheet);
  magSyncRemoteHeaderV71_(sheet);
  magEnsurePlanValidationV71_(sheet);
  magApplyPlanConditionalFormattingV71_(sheet, 5);
  magEnsureSettingStatusValidationV64_(sheet);
  if (typeof sheet.hideColumns === "function") {
    try { sheet.hideColumns(totalCols); } catch (eH) {}
  }
  var sortRes = magSortAndGroupStandalone_(sheet);
  return {
    ok: true,
    sheetName: sheet.getName(),
    backupSheetName: backupSheetName,
    beforeCount: beforeCount,
    afterCount: afterCount,
    migratedRows: migrated.length,
    visibleColumns: 12,
    totalColumns: totalCols,
    frozenRows: freezeInfo.frozenRows,
    frozenColumns: freezeInfo.frozenColumns,
    groupCount: sortRes.groupCount || 0,
    rowHeight: MAG_ROW_HEIGHT_PX
  };
}

/* =========================================================================
 * 7. 업그레이드된 상세 모달 HTML 빌드 & 렌더링 (width: 740, height: 660)
 *    - 상단 핵심 요약: 채널명, 플랜·역할, 성함(카톡 닉네임), 전화번호, 접수일시, 양 시트 통합 채널 합산 사용량
 *    - 중단 비즈니스 내용: 캠페인 요약, 신청 질문/태그, 파트너 요청사항·수정메모, 비고
 *    - 하단 접이식 [⚙️ 시스템·연동 상세]: 파일 ID(드라이브 바로가기), 카카오 ID, 회로차단/과금 상태, 로그
 * ========================================================================= */
function magComputeChannelSummaryForRow_(sheet, schema, targetChannelKey, targetPlan) {
  var summary = {
    isProChannel: false,
    totalMonthly: 0,
    masterMonthly: 0,
    adminMonthly: 0,
    limit: 10,
    memberCount: 0,
    members: []
  };
  if (magNormalizeTier_(targetPlan) !== "Pro" || magIsUnassignedChannelKey_(targetChannelKey) || !sheet) return summary;

  // Backend_Proxy.gs 공존 시 양 시트(관제탑 + 캠페인접수이력) 통합·중복제거 집계 엔진 최우선 사용
  if (typeof readCombinedControlAndHistoryRecords_ === "function" && typeof computeCombinedUserAndChannelUsage_ === "function") {
    try {
      var ssComb = (typeof sheet.getParent === "function") ? (sheet.getParent() || magGetSpreadsheet_()) : magGetSpreadsheet_();
      var combined = readCombinedControlAndHistoryRecords_(ssComb);
      var usage = computeCombinedUserAndChannelUsage_(combined.combinedRecords, magFormatDateKst_(new Date(), "yyyy-MM"));
      var bucket = usage && usage.byChannel ? usage.byChannel[targetChannelKey] : null;
      if (bucket) {
        summary.isProChannel = true;
        summary.totalMonthly = bucket.totalMonthlyUsed || 0;
        summary.masterMonthly = bucket.masterMonthlyUsed || 0;
        summary.adminMonthly = bucket.adminMonthlyUsed || 0;
        summary.memberCount = bucket.memberCount || 0;
        summary.members = bucket.members || [];
        return summary;
      }
    } catch (combErr) {
      Logger.log("[magComputeChannelSummaryForRow_ Combined Fallback] " + combErr);
    }
  }

  // 단독 실행(Standalone) 시 관제탑 + 캠페인접수이력 양 시트에서 사용자/fileId 중복 제거 집계
  var ss = (typeof sheet.getParent === "function") ? (sheet.getParent() || magGetSpreadsheet_()) : magGetSpreadsheet_();
  var targetSheets = [];
  if (ss) {
    var cs = ss.getSheetByName(MAG_SHEET_NAME_CONTROL) || ss.getSheetByName(MAG_SHEET_NAME_CONTROL_ALT);
    var hs = ss.getSheetByName(MAG_SHEET_NAME_HISTORY);
    if (cs) targetSheets.push(cs);
    if (hs) targetSheets.push(hs);
  }
  if (targetSheets.length === 0) targetSheets.push(sheet);

  var curYm = magFormatDateKst_(new Date(), "yyyy-MM");
  var userMap = {};
  var userList = [];

  for (var sIdx = 0; sIdx < targetSheets.length; sIdx++) {
    var sh = targetSheets[sIdx];
    var sc = magGetSchema_(sh);
    var lr = sh.getLastRow();
    if (lr < sc.dataStartRow) continue;
    var m = sc.map;
    var vals = sh.getRange(sc.dataStartRow, 1, lr - sc.headerRow, sc.colCount).getValues();
    for (var i = 0; i < vals.length; i++) {
      var r = vals[i];
      var meta = (m.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(r, m.sysMeta)) : {};
      var chName = magCellStr_(m.channelName !== -1 ? magReadCell_(r, m.channelName) : "") || magCellStr_(meta.channelName);
      var ck = magNormalizeChannelKey_(chName, meta.channelId || "");
      if (magIsUnassignedChannelKey_(ck) || ck !== targetChannelKey) continue;

      var plan = magNormalizeTier_((m.plan !== -1 ? magReadCell_(r, m.plan) : "") || meta.plan || "가망고객");
      if (plan !== "Pro") continue;

      var role = magNormalizeRole_((m.role !== -1 ? magReadCell_(r, m.role) : "") || meta.role || "마스터", plan);
      var uid = magCellStr_(m.kakaoId !== -1 ? magReadCell_(r, m.kakaoId) : "") || magCellStr_(meta.kakaoId);
      var ph = magCellStr_(m.phone !== -1 ? magReadCell_(r, m.phone) : "").replace(/[^0-9]/g, "");
      var uKey = uid ? ("UID:" + uid) : (ph ? ("PH:" + ph) : ("ROW:" + sIdx + ":" + i));

      if (!userMap[uKey]) {
        userMap[uKey] = {
          name: String((m.realName !== -1 ? magReadCell_(r, m.realName) : "") || meta.realName || "파트너").trim(),
          kakaoNickname: String((m.kakaoNickname !== -1 ? magReadCell_(r, m.kakaoNickname) : "") || meta.kakaoNickname || "").trim(),
          kakaoId: uid,
          phone: ph,
          role: role,
          fileIds: {},
          maxLegacy: 0
        };
        userList.push(userMap[uKey]);
      }
      var ub = userMap[uKey];
      var fid = magCellStr_(m.fileId !== -1 ? magReadCell_(r, m.fileId) : "") || magCellStr_(meta.fileId);
      var createdAt = magFormatCellVal_((m.createdAt !== -1 ? magReadCell_(r, m.createdAt) : "") || meta.createdAt || "");
      var ym = magNormalizeYearMonth_(createdAt) || magNormalizeYearMonth_(meta.lastUsedMonth || "");
      var usageParsed = (m.usage !== -1) ? magParseUsageCell_(magReadCell_(r, m.usage)) : { hasValue: false, personal: 0 };
      var pMon = (typeof meta.personalMonthlyUsed === "number")
        ? meta.personalMonthlyUsed
        : (m.monthlyUsed !== -1 ? (parseInt(magReadCell_(r, m.monthlyUsed), 10) || 0) : (usageParsed.hasValue ? usageParsed.personal : 0));
      var effMon = (!ym || ym === curYm) ? pMon : 0;

      if (fid && (!ym || ym === curYm)) {
        ub.fileIds[fid] = true;
      } else if (!fid && effMon > ub.maxLegacy) {
        ub.maxLegacy = effMon;
      }
    }
  }

  for (var u = 0; u < userList.length; u++) {
    var mItem = userList[u];
    var mUsed = Object.keys(mItem.fileIds).length + mItem.maxLegacy;
    summary.isProChannel = true;
    summary.totalMonthly += mUsed;
    summary.memberCount += 1;
    if (mItem.role === "마스터") summary.masterMonthly += mUsed;
    else summary.adminMonthly += mUsed;
    summary.members.push({
      name: mItem.name,
      kakaoNickname: mItem.kakaoNickname,
      kakaoId: mItem.kakaoId || "",
      phone: mItem.phone || "",
      role: mItem.role,
      monthlyUsed: mUsed
    });
  }
  return summary;
}

function buildRowMagnifierHtml_(sheet, row) {
  var schema = magGetSchema_(sheet);
  var m = schema.map;
  var rowVals = sheet.getRange(row, 1, 1, schema.colCount).getValues()[0];
  var meta = (m.sysMeta !== -1) ? magParseSysMeta_(magReadCell_(rowVals, m.sysMeta)) : {};

  var channelName = String((m.channelName !== -1 ? magReadCell_(rowVals, m.channelName) : "") || meta.channelName || "").trim();
  var rawPlanCell = String((m.plan !== -1 ? magReadCell_(rowVals, m.plan) : "") || "").trim();
  var effectiveRawPlan = rawPlanCell || String(meta.rawPlan || "").trim();
  var isAdminOpRow = magIsAdminPlanLabel_(effectiveRawPlan) || (meta.isAdminOperator === true);
  var plan = magNormalizeTier_(rawPlanCell || meta.plan || "가망고객");
  var planLabel = magFormatPlan_(plan, isAdminOpRow ? "운영자" : "");
  var role = magNormalizeRole_((m.role !== -1 ? magReadCell_(rowVals, m.role) : "") || meta.role || "마스터", plan);
  var roleLabel = magFormatRole_(role, plan);
  var realName = String((m.realName !== -1 ? magReadCell_(rowVals, m.realName) : "") || meta.realName || "이름 미등록").trim();
  var kakaoNickname = String((m.kakaoNickname !== -1 ? magReadCell_(rowVals, m.kakaoNickname) : "") || meta.kakaoNickname || "").trim();
  var phone = String((m.phone !== -1 ? magReadCell_(rowVals, m.phone) : "") || meta.phone || "-").trim() || "-";
  var createdAt = magFormatCellVal_((m.createdAt !== -1 ? magReadCell_(rowVals, m.createdAt) : "") || meta.createdAt || "") || "-";
  var settingStatus = String((m.settingStatus !== -1 ? magReadCell_(rowVals, m.settingStatus) : "") || "미확인").trim() || "미확인";
  var note = String((m.note !== -1 ? magReadCell_(rowVals, m.note) : "") || meta.note || "").trim();
  var usageRaw = (m.usage !== -1) ? magFormatCellVal_(magReadCell_(rowVals, m.usage)) : "";

  var kakaoId = String((m.kakaoId !== -1 ? magReadCell_(rowVals, m.kakaoId) : "") || meta.kakaoId || "").trim();
  var channelKey = magNormalizeChannelKey_(channelName, meta.channelId || "") || String(meta.channelKey || "").trim();
  var industry = String((m.industry !== -1 ? magReadCell_(rowVals, m.industry) : "") || meta.industry || "").trim();
  var fileId = String((m.fileId !== -1 ? magReadCell_(rowVals, m.fileId) : "") || meta.fileId || "").trim();
  var driveJsonUrl = magSafeHttpUrl_((m.driveLink !== -1 ? magReadCell_(rowVals, m.driveLink) : "") || meta.driveLink || (fileId ? ("https://drive.google.com/file/d/" + fileId + "/view") : ""));
  var partnerEditUrl = magSafeHttpUrl_(magBuildPartnerEditUrl_(fileId));
  var proposalUrl = partnerEditUrl || magSafeHttpUrl_((m.proposalUrl !== -1 ? magReadCell_(rowVals, m.proposalUrl) : "") || meta.proposalUrl || "");
  var cloudSavedAt = String(meta.cloudSavedAt || "").trim();
  var lastPartnerDiff = (meta.lastPartnerDiff && typeof meta.lastPartnerDiff === "object") ? meta.lastPartnerDiff : null;
  var diffChangedCount = (lastPartnerDiff && Array.isArray(lastPartnerDiff.changedPaths)) ? lastPartnerDiff.changedPaths.length : 0;
  var revisionMemo = String((m.revisionMemo !== -1 ? magReadCell_(rowVals, m.revisionMemo) : "") || meta.revisionMemo || "").trim();
  var campaignSummary = String(meta.campaignSummary || "").trim();
  var appliedQuestions = String(meta.appliedQuestions || "").trim();
  var appliedTags = String(meta.appliedTags || "").trim();
  var partnerRequest = String(meta.partnerRequest || revisionMemo || "").trim();
  var statusLog = String((m.statusLog !== -1 ? magReadCell_(rowVals, m.statusLog) : "") || meta.statusLog || "").trim();
  var circuitBreaker = String(meta.circuitBreaker || "").trim();
  if (!circuitBreaker && statusLog.indexOf("CIRCUIT_BREAKER") !== -1) {
    circuitBreaker = "경고 감지 (로그 확인 필요)";
  }
  var billingMetaStr = (meta.billingMeta && typeof meta.billingMeta === "object" && Object.keys(meta.billingMeta).length > 0)
    ? JSON.stringify(meta.billingMeta)
    : "";

  var usageParsed = magParseUsageCell_(usageRaw);
  var personalTotal = (typeof meta.personalTotalUsed === "number")
    ? meta.personalTotalUsed
    : (m.totalUsed !== -1 ? (parseInt(magReadCell_(rowVals, m.totalUsed), 10) || 0) : usageParsed.personal);
  var personalMonthly = (typeof meta.personalMonthlyUsed === "number")
    ? meta.personalMonthlyUsed
    : (m.monthlyUsed !== -1 ? (parseInt(magReadCell_(rowVals, m.monthlyUsed), 10) || 0) : usageParsed.personal);

  // PRO 채널 합산 사용량 실시간 집계
  var chSummary = magComputeChannelSummaryForRow_(sheet, schema, channelKey, plan);
  var usageHeadline = "";
  var memberChipsHtml = "";
  if (plan === "OPERATOR") {
    usageHeadline = "운영자 무제한 계정 · 이번 달 " + personalMonthly + "회 (누적 " + personalTotal + "회)";
  } else if (plan === "Pro") {
    var mUsed = chSummary.isProChannel ? chSummary.masterMonthly : (role === "마스터" ? personalMonthly : 0);
    var aUsed = chSummary.isProChannel ? chSummary.adminMonthly : (role === "관리자" ? personalMonthly : 0);
    var tUsed = chSummary.isProChannel ? chSummary.totalMonthly : personalMonthly;
    usageHeadline = "마스터 " + mUsed + "회 + 관리자 " + aUsed + "회 / 총 10회 (합산 " + tUsed + "/10회)";
    if (chSummary.members.length > 0) {
      var chipList = [];
      for (var mi = 0; mi < chSummary.members.length; mi++) {
        var mb = chSummary.members[mi];
        var mbNick = mb.kakaoNickname ? ("(" + mb.kakaoNickname + ")") : "";
        var mbFree = Math.max(0, parseInt(mb.personalFreeActions || mb.freeEditCount || 0, 10) || 0);
        var mbSuffix = " · " + mb.monthlyUsed + "회" + (mbFree > 0 ? (" · 수정참여 " + mbFree) : "");
        chipList.push(
          "<span class=\"member-chip\">" +
          magEscapeHtml_((mb.role === "마스터" ? "👑 " : "↳ ") + mb.name + mbNick + mbSuffix) +
          "</span>"
        );
      }
      memberChipsHtml = "<div class=\"member-chips\">" + chipList.join("") + "</div>";
    }
  } else if (plan === "Starter") {
    usageHeadline = "당월 " + personalMonthly + "회 / 월 2회 (누적 " + personalTotal + "회)";
  } else {
    usageHeadline = "무료 체험 " + personalTotal + "회 / 총 2회";
  }

  var displayTitle = channelName || realName;
  var nameWithNick = kakaoNickname ? (realName + " (" + kakaoNickname + ")") : realName;

  var tierClass = "badge-lead";
  if (isAdminOpRow) tierClass = "badge-pro-admin";
  else if (plan === "Pro") tierClass = "badge-pro";
  else if (plan === "Starter") tierClass = "badge-starter";

  var roleClass = (role === "관리자") ? "badge-admin" : "badge-master";

  var confirmClass = "badge-neutral";
  if (settingStatus.indexOf("요청") !== -1) confirmClass = "badge-warn";
  else if (settingStatus.indexOf("완료") !== -1) confirmClass = "badge-done";

  var proposalBtnHtml = proposalUrl
    ? ("<a class=\"link-btn link-primary\" href=\"" + magEscapeHtml_(proposalUrl) + "\" target=\"_blank\" rel=\"noopener noreferrer\">📄 캠페인 확인 · 체험 열기 ↗</a>")
    : "<span class=\"link-btn link-disabled\">📄 캠페인 확인 URL 없음</span>";

  var magMemberRoleDir = { byKakaoId: {}, byPhone: {}, byName: {} };
  function magRegisterMemberRole_(uidVal, phVal, nameVal, roleVal) {
    var rNorm = (String(roleVal || "").indexOf("운영자") !== -1) ? "운영자" : ((String(roleVal || "").indexOf("관리자") !== -1) ? "관리자" : "마스터");
    var uStr = String(uidVal || "").trim();
    var pStr = String(phVal || "").replace(/[^0-9]/g, "");
    var nStr = String(nameVal || "").trim().toLowerCase();
    if (uStr && !magMemberRoleDir.byKakaoId[uStr]) magMemberRoleDir.byKakaoId[uStr] = rNorm;
    if (pStr.length >= 9 && !magMemberRoleDir.byPhone[pStr]) magMemberRoleDir.byPhone[pStr] = rNorm;
    if (nStr && !magMemberRoleDir.byName[nStr]) magMemberRoleDir.byName[nStr] = rNorm;
  }
  if (chSummary && Array.isArray(chSummary.members)) {
    for (var mri = 0; mri < chSummary.members.length; mri++) {
      var cm = chSummary.members[mri];
      if (cm) magRegisterMemberRole_(cm.kakaoId || "", cm.phone || "", cm.name || "", cm.role || "마스터");
    }
  }
  magRegisterMemberRole_(kakaoId, phone, realName, isAdminOpRow ? "운영자" : role);

  function magResolveActorRole_(actObj, fallbackRole) {
    var a = (actObj && typeof actObj === "object") ? actObj : {};
    var aUid = String(a.actorKakaoId || a.kakaoId || "").trim();
    var aPh = String(a.actorPhone || a.phone || "").replace(/[^0-9]/g, "");
    var aNm = String(a.actorName || a.name || "").trim().toLowerCase();
    if (aUid && magMemberRoleDir.byKakaoId[aUid]) return magMemberRoleDir.byKakaoId[aUid];
    if (aPh.length >= 9 && magMemberRoleDir.byPhone[aPh]) return magMemberRoleDir.byPhone[aPh];
    if (aNm && magMemberRoleDir.byName[aNm]) return magMemberRoleDir.byName[aNm];
    return String(a.actorRole || fallbackRole || "마스터");
  }

  function magFormatActorChip_(actObj, fallbackRole, fallbackName) {
    var aRole = magResolveActorRole_(actObj, fallbackRole);
    var aName = (actObj && actObj.actorName) ? String(actObj.actorName) : String(fallbackName || "");
    if (!aName) return "-";
    var prefix = (aRole === "운영자") ? "🛡️ 운영자 " : ((aRole === "관리자") ? "↳ 관리자 " : "👑 마스터 ");
    return prefix + aName;
  }

  var createdByObj = (meta.createdBy && typeof meta.createdBy === "object")
    ? meta.createdBy
    : (realName ? { actorKakaoId: kakaoId, actorPhone: phone, actorRole: isAdminOpRow ? "운영자" : role, actorName: realName } : null);
  var modifiedByObj = (meta.lastModifiedBy && typeof meta.lastModifiedBy === "object")
    ? meta.lastModifiedBy
    : ((lastPartnerDiff && lastPartnerDiff.revisedByName)
      ? { actorKakaoId: lastPartnerDiff.revisedByKakaoId || "", actorPhone: lastPartnerDiff.revisedByPhone || "", actorRole: lastPartnerDiff.revisedByRole || "마스터", actorName: lastPartnerDiff.revisedByName, changedCount: lastPartnerDiff.changedCount || 0 }
      : null);
  var confirmedByObj = (meta.confirmedBy && typeof meta.confirmedBy === "object")
    ? meta.confirmedBy
    : ((meta.settingConfirmed === true && meta.settingRequestedBy)
      ? { actorRole: "", actorName: meta.settingRequestedBy }
      : null);

  var actorStatsRowsHtml = "";
  if (chSummary.members && chSummary.members.length > 0) {
    var statChips = [];
    for (var si = 0; si < chSummary.members.length; si++) {
      var sm = chSummary.members[si];
      var sPrefix = (sm.role === "마스터") ? "👑 마스터 " : "↳ 관리자 ";
      var cCnt = Math.max(0, parseInt(sm.createdCount !== undefined ? sm.createdCount : sm.monthlyUsed, 10) || 0);
      var pCnt = Math.max(0, parseInt(sm.paidEditCount || 0, 10) || 0);
      var fCnt = Math.max(0, parseInt(sm.freeEditCount || sm.personalFreeActions || 0, 10) || 0);
      statChips.push(
        "<span class=\"actor-stat-chip\">" +
        magEscapeHtml_(sPrefix + sm.name + " · 생성 " + cCnt + " · 유료수정 " + pCnt + " · 무료수정 " + fCnt) +
        "</span>"
      );
    }
    actorStatsRowsHtml = "<div class=\"actor-stats-row\">" + statChips.join("") + "</div>";
  }

  var actorSummaryCardHtml = ""
    + "<div class=\"card card-actor\" id=\"actor-summary-card\">"
    + "  <div class=\"card-head\"><div class=\"card-title\">👥 채널 작업자 요약</div></div>"
    + "  <div class=\"actor-pill-row\">"
    + "    <span class=\"actor-kv\"><strong>최초 신청:</strong> " + magEscapeHtml_(magFormatActorChip_(createdByObj, role, realName)) + "</span>"
    + "    <span class=\"actor-sep\">|</span>"
    + "    <span class=\"actor-kv\"><strong>최근 수정:</strong> " + magEscapeHtml_(modifiedByObj ? (magFormatActorChip_(modifiedByObj) + (modifiedByObj.changedCount ? (" (" + modifiedByObj.changedCount + "건)") : "")) : "없음") + "</span>"
    + "    <span class=\"actor-sep\">|</span>"
    + "    <span class=\"actor-kv\"><strong>세팅 확정:</strong> " + magEscapeHtml_(confirmedByObj ? magFormatActorChip_(confirmedByObj) : "미확정") + "</span>"
    + "  </div>"
    + actorStatsRowsHtml
    + "</div>";

  var driveBtnHtml = driveJsonUrl
    ? ("<a class=\"link-btn link-secondary\" href=\"" + magEscapeHtml_(driveJsonUrl) + "\" target=\"_blank\" rel=\"noopener noreferrer\">🗂️ 드라이브 원본 JSON 열기 ↗</a>")
    : "<span class=\"link-btn link-disabled\">🗂️ 드라이브 JSON 없음</span>";

  var partnerEditBtnHtml = partnerEditUrl
    ? ("<button type=\"button\" id=\"btn-copy-partner-edit\" class=\"link-btn link-edit\" data-edit-url=\"" + magEscapeHtml_(partnerEditUrl) + "\" onclick=\"copyPartnerEditLink()\">🔗 파트너 전용 수정 링크 복사</button>")
    : "<span class=\"link-btn link-disabled\">🔗 파트너 수정 링크 없음</span>";

  var cloudDiffMetaHtml = "";
  if (cloudSavedAt || diffChangedCount > 0) {
    cloudDiffMetaHtml = "<div class=\"biz-row\"><span class=\"biz-label\">클라우드·수정</span><div class=\"biz-val\">" +
      magEscapeHtml_(
        (cloudSavedAt ? ("☁️ 최종 클라우드 반영: " + cloudSavedAt) : "☁️ 클라우드 반영 이력 없음") +
        (diffChangedCount > 0 ? (" · ✏️ 파트너 수정 항목 " + diffChangedCount + "건 (" + (lastPartnerDiff.revisedAt || "") + ")") : "")
      ) + "</div></div>";
  }

  var bizRowsHtml = "";
  if (campaignSummary) {
    bizRowsHtml += "<div class=\"biz-row\"><span class=\"biz-label\">캠페인 요약</span><div class=\"biz-val\">" + magEscapeHtml_(campaignSummary) + "</div></div>";
  }
  if (industry) {
    bizRowsHtml += "<div class=\"biz-row\"><span class=\"biz-label\">업종·분야</span><div class=\"biz-val\">" + magEscapeHtml_(industry) + "</div></div>";
  }
  if (appliedQuestions) {
    bizRowsHtml += "<div class=\"biz-row\"><span class=\"biz-label\">신청 질문</span><div class=\"biz-val\">" + magEscapeHtml_(appliedQuestions) + "</div></div>";
  }
  if (appliedTags) {
    bizRowsHtml += "<div class=\"biz-row\"><span class=\"biz-label\">신청 태그</span><div class=\"biz-val\">" + magEscapeHtml_(appliedTags) + "</div></div>";
  }
  if (!bizRowsHtml) {
    bizRowsHtml = "<div class=\"biz-empty\">아직 접수된 캠페인 요약·신청 질문 데이터가 없습니다. (인터뷰 접수 완료 시 자동 기록됩니다)</div>";
  }

  var memoBodyHtml = partnerRequest
    ? ("<div class=\"memo-text\">" + magEscapeHtml_(partnerRequest) + "</div>")
    : "<div class=\"memo-empty\">등록된 파트너 요청사항 / 수정 메모 없음</div>";

  var noteBlockHtml = note
    ? ("<div class=\"note-strip\"><strong>📌 운영자 비고:</strong> " + magEscapeHtml_(note) + "</div>")
    : "";

  var fileIdHtml = fileId
    ? (driveJsonUrl
      ? ("<a class=\"sys-link\" href=\"" + magEscapeHtml_(driveJsonUrl) + "\" target=\"_blank\" rel=\"noopener noreferrer\">" + magEscapeHtml_(fileId) + " ↗</a>")
      : ("<code>" + magEscapeHtml_(fileId) + "</code>"))
    : "<span class=\"muted\">미생성</span>";

  var logDisplayText = statusLog || "기록된 진행상태·시스템 로그가 없습니다.";

  var html = ""
    + "<!DOCTYPE html>"
    + "<html lang=\"ko\">"
    + "<head>"
    + "<meta charset=\"utf-8\">"
    + "<style>"
    + "* { box-sizing: border-box; }"
    + "body { margin: 0; padding: 16px 18px 18px; font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', -apple-system, BlinkMacSystemFont, sans-serif; background: #F8FAFC; color: #0F172A; font-size: 13.5px; line-height: 1.5; }"
    + ".summary-bar { background: #0F172A; color: #FFFFFF; border-radius: 12px; padding: 14px 16px; margin-bottom: 12px; }"
    + ".summary-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }"
    + ".title-group { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }"
    + ".channel-title { font-size: 18px; font-weight: 800; letter-spacing: -0.02em; }"
    + ".row-chip { font-size: 11.5px; color: #94A3B8; background: rgba(255,255,255,0.09); padding: 2px 8px; border-radius: 999px; }"
    + ".badge { display: inline-flex; align-items: center; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 700; }"
    + ".badge-pro { background: #4F46E5; color: #FFFFFF; }"
    + ".badge-pro-admin { background: #1E293B; color: #F8FAFC; border: 1px solid #475569; }"
    + ".badge-starter { background: #0284C7; color: #FFFFFF; }"
    + ".badge-lead { background: #334155; color: #E2E8F0; }"
    + ".badge-master { background: #F59E0B; color: #111827; }"
    + ".badge-admin { background: #38BDF8; color: #0F172A; }"
    + ".badge-warn { background: #F97316; color: #FFFFFF; }"
    + ".badge-done { background: #10B981; color: #FFFFFF; }"
    + ".badge-neutral { background: #475569; color: #E2E8F0; }"
    + ".meta-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 14px; font-size: 12.5px; color: #CBD5E1; }"
    + ".meta-item strong { color: #FFFFFF; font-weight: 600; }"
    + ".usage-banner { margin-top: 10px; padding: 8px 11px; border-radius: 9px; background: rgba(255,255,255,0.08); font-size: 12.5px; color: #E2E8F0; }"
    + ".usage-banner strong { color: #FDE047; }"
    + ".member-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }"
    + ".member-chip { font-size: 11.5px; background: rgba(255,255,255,0.12); color: #F8FAFC; padding: 2px 8px; border-radius: 999px; }"
    + ".links-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }"
    + ".link-btn { display: inline-flex; align-items: center; gap: 5px; padding: 8px 13px; border-radius: 9px; font-size: 12.5px; font-weight: 700; text-decoration: none; border: 1px solid transparent; }"
    + ".link-primary { background: #2563EB; color: #FFFFFF; }"
    + ".link-secondary { background: #FFFFFF; color: #0F172A; border-color: #CBD5E1; }"
    + ".link-edit { background: #FFF7ED; color: #C2410C; border-color: #FDBA74; cursor: pointer; }"
    + ".link-edit.copied { background: #10B981; color: #FFFFFF; border-color: #10B981; }"
    + ".link-disabled { background: #E2E8F0; color: #64748B; cursor: default; }"
    + ".card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px 14px; margin-bottom: 11px; }"
    + ".card-actor { border-color: #CBD5E1; background: #F8FAFC; }"
    + ".actor-pill-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; font-size: 12.5px; color: #0F172A; }"
    + ".actor-kv strong { color: #475569; font-weight: 700; margin-right: 3px; }"
    + ".actor-sep { color: #CBD5E1; }"
    + ".actor-stats-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; padding-top: 8px; border-top: 1px dashed #E2E8F0; }"
    + ".actor-stat-chip { font-size: 11.5px; background: #FFFFFF; border: 1px solid #E2E8F0; color: #334155; padding: 3px 9px; border-radius: 999px; font-weight: 600; }"
    + ".card-memo { border-color: #FCD34D; background: #FFFBEB; }"
    + ".card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }"
    + ".card-title { font-size: 13px; font-weight: 800; color: #1E293B; }"
    + ".card-memo .card-title { color: #92400E; }"
    + ".biz-row { display: flex; gap: 10px; padding: 4px 0; border-bottom: 1px dashed #E2E8F0; font-size: 13px; }"
    + ".biz-row:last-child { border-bottom: none; }"
    + ".biz-label { flex: 0 0 84px; color: #64748B; font-weight: 700; }"
    + ".biz-val { flex: 1; color: #0F172A; word-break: break-word; }"
    + ".biz-empty { font-size: 12.5px; color: #64748B; }"
    + ".memo-text { white-space: pre-wrap; word-break: break-word; font-size: 13px; color: #451A03; line-height: 1.55; max-height: 100px; overflow-y: auto; }"
    + ".memo-empty { font-size: 12.5px; color: #92400E; opacity: 0.72; }"
    + ".note-strip { margin-top: 8px; padding-top: 8px; border-top: 1px dashed #F59E0B; font-size: 12.5px; color: #78350F; }"
    + "details.sys-details { background: #FFFFFF; border: 1px solid #CBD5E1; border-radius: 12px; padding: 10px 14px; margin-bottom: 12px; }"
    + "details.sys-details summary { cursor: pointer; font-size: 13px; font-weight: 800; color: #334155; list-style: none; display: flex; align-items: center; justify-content: space-between; }"
    + "details.sys-details summary::-webkit-details-marker { display: none; }"
    + ".sys-body { margin-top: 10px; padding-top: 10px; border-top: 1px solid #E2E8F0; }"
    + ".sys-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 12px; font-size: 12px; margin-bottom: 10px; }"
    + ".sys-kv { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 6px 9px; }"
    + ".sys-k { display: block; font-size: 11px; color: #64748B; font-weight: 700; margin-bottom: 2px; }"
    + ".sys-v { color: #0F172A; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; word-break: break-all; }"
    + ".sys-link { color: #2563EB; text-decoration: underline; font-weight: 700; }"
    + ".muted { color: #94A3B8; }"
    + ".copy-btn { appearance: none; border: 1px solid #CBD5E1; background: #F8FAFC; color: #0F172A; border-radius: 8px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; cursor: pointer; }"
    + ".copy-btn.copied { background: #10B981; border-color: #10B981; color: #FFFFFF; }"
    + ".log-viewer { background: #0F172A; color: #E2E8F0; border-radius: 9px; padding: 10px 12px; height: 155px; overflow-y: auto; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; line-height: 1.55; white-space: pre-wrap; word-break: break-word; margin: 0; }"
    + ".footer-row { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; color: #64748B; }"
    + ".close-btn { appearance: none; border: 1px solid #CBD5E1; background: #FFFFFF; color: #334155; border-radius: 8px; padding: 6px 14px; font-size: 12.5px; font-weight: 700; cursor: pointer; }"
    + "</style>"
    + "</head>"
    + "<body>"
    + "  <div class=\"summary-bar\">"
    + "    <div class=\"summary-top\">"
    + "      <div class=\"title-group\">"
    + "        <span class=\"channel-title\">" + magEscapeHtml_(displayTitle) + "</span>"
    + "        <span class=\"badge " + tierClass + "\">" + magEscapeHtml_(planLabel) + "</span>"
    + "        <span class=\"badge " + roleClass + "\">" + magEscapeHtml_(roleLabel) + "</span>"
    + "        <span class=\"badge " + confirmClass + "\">" + magEscapeHtml_(settingStatus) + "</span>"
    + "      </div>"
    + "      <span class=\"row-chip\">" + row + "행</span>"
    + "    </div>"
    + "    <div class=\"meta-grid\">"
    + "      <span class=\"meta-item\">👤 <strong>" + magEscapeHtml_(nameWithNick) + "</strong></span>"
    + "      <span class=\"meta-item\">📞 <strong>" + magEscapeHtml_(phone) + "</strong></span>"
    + "      <span class=\"meta-item\">🕒 <strong>" + magEscapeHtml_(createdAt) + "</strong></span>"
    + "      <span class=\"meta-item\">🏷️ 채널명: <strong>" + magEscapeHtml_(channelName || "미입력") + "</strong></span>"
    + "    </div>"
    + "    <div class=\"usage-banner\">"
    + "      📊 채널 합산 사용량: <strong>" + magEscapeHtml_(usageHeadline) + "</strong>"
    + memberChipsHtml
    + "    </div>"
    + "  </div>"
    + "  <div class=\"links-row\">"
    + "    " + proposalBtnHtml
    + "    " + driveBtnHtml
    + "    " + partnerEditBtnHtml
    + "  </div>"
    + "  " + actorSummaryCardHtml
    + "  <div class=\"card\">"
    + "    <div class=\"card-head\"><div class=\"card-title\">📋 캠페인 요약 · 신청 질문 / 태그</div></div>"
    + "    " + bizRowsHtml
    + "    " + cloudDiffMetaHtml
    + "  </div>"
    + "  <div class=\"card card-memo\">"
    + "    <div class=\"card-head\"><div class=\"card-title\">📝 파트너 요청사항 · 1회 수정 메모</div></div>"
    + "    " + memoBodyHtml
    + "    " + noteBlockHtml
    + "  </div>"
    + "  <details class=\"sys-details\">"
    + "    <summary><span>⚙️ 시스템·연동 상세 (파일 ID · 카카오 ID · 회로차단/과금 · 로그)</span><span style=\"font-size:11px;color:#64748B\">클릭하여 펼치기 ▾</span></summary>"
    + "    <div class=\"sys-body\">"
    + "      <div class=\"sys-grid\">"
    + "        <div class=\"sys-kv\"><span class=\"sys-k\">파일 ID (드라이브 원본 JSON)</span><span class=\"sys-v\">" + fileIdHtml + "</span></div>"
    + "        <div class=\"sys-kv\"><span class=\"sys-k\">카카오 ID (kakao_user_id)</span><span class=\"sys-v\">" + magEscapeHtml_(kakaoId || "-") + "</span></div>"
    + "        <div class=\"sys-kv\"><span class=\"sys-k\">채널 식별키 / 개인 사용량</span><span class=\"sys-v\">" + magEscapeHtml_((channelKey || "-") + " · 개인 누적 " + personalTotal + " / 당월 " + personalMonthly) + "</span></div>"
    + "        <div class=\"sys-kv\"><span class=\"sys-k\">회로차단 / 과금 상태</span><span class=\"sys-v\">" + magEscapeHtml_((circuitBreaker || "정상") + (billingMetaStr ? (" · " + billingMetaStr) : "")) + "</span></div>"
    + "      </div>"
    + "      <div class=\"card-head\">"
    + "        <div class=\"card-title\">📜 진행상태·시스템 로그</div>"
    + "        <button type=\"button\" id=\"btn-copy-log\" class=\"copy-btn\" onclick=\"copyFullLog()\">📋 전체 로그 복사</button>"
    + "      </div>"
    + "      <pre id=\"log-viewer\" class=\"log-viewer\">" + magEscapeHtml_(logDisplayText) + "</pre>"
    + "    </div>"
    + "  </details>"
    + "  <div class=\"footer-row\">"
    + "    <span>숨김 _SYS_META와 시트 데이터를 실시간 통합 표시합니다.</span>"
    + "    <button type=\"button\" class=\"close-btn\" onclick=\"google.script.host.close()\">닫기</button>"
    + "  </div>"
    + "  <script>"
    + "    function copyPartnerEditLink() {"
    + "      var btn = document.getElementById('btn-copy-partner-edit');"
    + "      var url = btn ? (btn.getAttribute('data-edit-url') || '') : '';"
    + "      if (!url) return;"
    + "      function markCopied() {"
    + "        if (!btn) return;"
    + "        btn.textContent = '✅ 파트너 수정 링크 복사됨';"
    + "        btn.classList.add('copied');"
    + "        setTimeout(function () { btn.textContent = '🔗 파트너 전용 수정 링크 복사'; btn.classList.remove('copied'); }, 2000);"
    + "      }"
    + "      if (navigator.clipboard && navigator.clipboard.writeText) {"
    + "        navigator.clipboard.writeText(url).then(markCopied).catch(function () { fallbackCopy(url, markCopied); });"
    + "      } else { fallbackCopy(url, markCopied); }"
    + "    }"
    + "    function copyFullLog() {"
    + "      var viewer = document.getElementById('log-viewer');"
    + "      var btn = document.getElementById('btn-copy-log');"
    + "      var text = viewer ? (viewer.textContent || viewer.innerText || '') : '';"
    + "      function markCopied() {"
    + "        if (!btn) return;"
    + "        btn.textContent = '✅ 복사 완료';"
    + "        btn.classList.add('copied');"
    + "        setTimeout(function () { btn.textContent = '📋 전체 로그 복사'; btn.classList.remove('copied'); }, 1800);"
    + "      }"
    + "      if (navigator.clipboard && navigator.clipboard.writeText) {"
    + "        navigator.clipboard.writeText(text).then(markCopied).catch(function () { fallbackCopy(text, markCopied); });"
    + "      } else { fallbackCopy(text, markCopied); }"
    + "    }"
    + "    function fallbackCopy(text, onDone) {"
    + "      var ta = document.createElement('textarea');"
    + "      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';"
    + "      document.body.appendChild(ta); ta.select();"
    + "      try { document.execCommand('copy'); } catch (e) {}"
    + "      document.body.removeChild(ta);"
    + "      if (onDone) onDone();"
    + "    }"
    + "  </script>"
    + "</body>"
    + "</html>";

  return {
    html: html,
    title: "🔍 관제탑 상세보기 — " + displayTitle + " (" + row + "행)",
    meta: {
      channelName: channelName,
      plan: plan,
      role: role,
      realName: realName,
      kakaoNickname: kakaoNickname,
      fileId: fileId,
      partnerEditUrl: partnerEditUrl,
      cloudSavedAt: cloudSavedAt,
      kakaoId: kakaoId,
      channelSummary: chSummary
    }
  };
}

function openRowMagnifierModal_(sheet, row) {
  var built = buildRowMagnifierHtml_(sheet, row);
  var htmlOutput = HtmlService.createHtmlOutput(built.html)
    .setWidth(740)
    .setHeight(660);

  SpreadsheetApp.getUi().showModalDialog(htmlOutput, built.title);
  return built;
}
