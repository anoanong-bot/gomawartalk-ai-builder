/**
 * Sheet_ControlTower_Magnifier.gs
 * [구글 시트 관제탑 돋보기 UI 모듈] 고마워톡_통합관제탑 (파트너캠페인관제탑)
 *
 * 주요 기능:
 *   1) onOpen()                        : 상단 커스텀 메뉴 [🔍 관제탑 돋보기] 생성
 *   2) installMagnifierEditTrigger()   : 설치형 onEdit 트리거(onMagnifierSheetEdit) 1클릭 자동 등록
 *   3) onMagnifierSheetEdit(e)         : 파트너캠페인관제탑 S열(19열) 체크박스 클릭 감지 -> 체크 해제 후 상세 모달 즉시 오픈
 *   4) openSelectedRowMagnifierModal() : 메뉴에서 현재 선택된 행의 상세 모달 즉시 오픈
 *   5) openRowMagnifierModal_(s, row)  : 720x620 HTML 상세 모달 (요약 바 / 바로가기 / L열 수정메모 / O열 로그 뷰어 + 원클릭 복사)
 *   6) normalizeAllControlTowerRows()  : 1~4행 가로 고정 + 전화번호|업종 세로 틀 고정 + 5행~끝 36px·CLIP 통일 + S열 체크박스 일괄 세팅
 *
 * 호환성:
 *   - Backend_Proxy.gs와 같은 GAS 프로젝트에 함께 두어도 변수/내부 헬퍼 충돌이 없도록 MAG_ 접두사를 사용합니다.
 *   - 시트 바인딩 단독 프로젝트(확장 프로그램 > Apps Script)에 이 파일만 붙여넣어도 100% 독립 동작합니다.
 *   - Apps Script 구문 안전성을 위해 백틱 문자를 절대 사용하지 않으며 표준 큰따옴표(")와 + 문자열 결합만 사용합니다.
 */

var MAG_SHEET_NAME_CONTROL = "파트너캠페인관제탑";
var MAG_SHEET_NAME_HISTORY = "캠페인접수이력";
var MAG_HEADER_ROW = 4;
var MAG_DATA_START_ROW = 5;
var MAG_BASE_COL_COUNT = 18; // A~R열 (1~18열 인덱스 절대 유지)
var MAG_COL_INDEX = 19;      // S열 (19열 돋보기 체크박스 전용)
var MAG_ROW_HEIGHT_PX = 36;
var MAG_COL_WIDTH_PX = 64;
var MAG_HEADER_LABEL = "🔍상세";
var MAG_EDIT_HANDLER_NAME = "onMagnifierSheetEdit";

/* =========================================================================
 * 1. 상단 커스텀 메뉴 생성 (시트 열릴 때 자동 실행)
 * ========================================================================= */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu("🔍 관제탑 돋보기")
      .addItem("🔍 선택한 행 로그·메모 크게 보기", "openSelectedRowMagnifierModal")
      .addSeparator()
      .addItem("📏 행 높이 36px 통일 + 전화번호 틀 고정", "normalizeAllControlTowerRows")
      .addItem("⚙️ S열 돋보기 클릭 자동열기 설치 (최초 1회)", "installMagnifierEditTrigger")
      .addToUi();
  } catch (err) {
    Logger.log("[onOpen Warning] " + err);
  }
}

/* =========================================================================
 * 2. 설치형 onEdit 트리거 1클릭 자동 등록 (최초 1회)
 *    - 단순 onEdit 트리거는 HtmlService 모달 권한이 없어 설치형 트리거가 필수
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
    "S열(🔍상세) 돋보기 클릭 자동열기 트리거가 정상 설치되었습니다.\n\n" +
    "- 대상 시트: " + MAG_SHEET_NAME_CONTROL + "\n" +
    "- 작동 방식: 5행 이후 S열 체크박스 클릭 시 체크 자동 해제 + 상세 모달 즉시 표시" +
    (removedCount > 0 ? ("\n- 기존 중복 트리거 정리: " + removedCount + "건") : "");

  try {
    SpreadsheetApp.getUi().alert("⚙️ 관제탑 돋보기 설치 완료", msg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (uiErr) {
    Logger.log("[installMagnifierEditTrigger] " + msg);
  }
  return { ok: true, handler: MAG_EDIT_HANDLER_NAME, removedDuplicates: removedCount };
}

/* =========================================================================
 * 3. S열(19열) 돋보기 체크박스 클릭 감지 핸들러 (설치형 onEdit 트리거)
 * ========================================================================= */
function onMagnifierSheetEdit(e) {
  try {
    if (!e || !e.range) return;
    var sheet = e.range.getSheet();
    if (!sheet || sheet.getName() !== MAG_SHEET_NAME_CONTROL) return;

    var row = e.range.getRow();
    var col = e.range.getColumn();
    if (row < MAG_DATA_START_ROW || col !== MAG_COL_INDEX) return;

    var rawVal = (typeof e.value !== "undefined") ? e.value : e.range.getValue();
    var isChecked = (rawVal === true || String(rawVal || "").toUpperCase() === "TRUE" || e.range.getValue() === true);
    if (!isChecked) return;

    // 체크박스를 버튼처럼 즉시 해제한 뒤 상세 모달 오픈
    e.range.setValue(false);
    SpreadsheetApp.flush();

    openRowMagnifierModal_(sheet, row);
  } catch (err) {
    Logger.log("[onMagnifierSheetEdit ERROR] " + err);
  }
}

/* =========================================================================
 * 4. 상단 메뉴에서 현재 선택된 행 상세보기 실행
 * ========================================================================= */
function openSelectedRowMagnifierModal() {
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    ui.alert("활성 스프레드시트를 찾을 수 없습니다.");
    return;
  }

  var sheet = ss.getActiveSheet();
  if (!sheet || sheet.getName() !== MAG_SHEET_NAME_CONTROL) {
    ui.alert(
      "시트 안내",
      "[" + MAG_SHEET_NAME_CONTROL + "] 시트에서 고객 데이터 행(5행 이후)을 선택한 뒤 실행해 주세요.",
      ui.ButtonSet.OK
    );
    return;
  }

  var activeRange = sheet.getActiveRange();
  var row = activeRange ? activeRange.getRow() : 0;
  if (row < MAG_DATA_START_ROW) {
    ui.alert(
      "행 선택 안내",
      "5행 이후의 고객 데이터 행을 선택한 뒤 다시 실행해 주세요. (현재 선택: " + row + "행)",
      ui.ButtonSet.OK
    );
    return;
  }

  openRowMagnifierModal_(sheet, row);
}

/* =========================================================================
 * 5. 기존 시트 일괄 정리 (행 높이 36px · CLIP · 전화번호|업종 틀 고정 · S열 체크박스)
 * ========================================================================= */
function magApplyControlTowerFreeze_(sheet) {
  var result = { frozenRows: MAG_HEADER_ROW, frozenColumns: 4 };
  if (!sheet) return result;
  var phoneColIdx = 4; // D열 기본 폴백
  var headers = sheet.getRange(MAG_HEADER_ROW, 1, 1, MAG_BASE_COL_COUNT).getValues()[0];
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i] || "").trim() === "전화번호") {
      phoneColIdx = i + 1;
      break;
    }
  }
  sheet.setFrozenRows(MAG_HEADER_ROW);
  sheet.setFrozenColumns(phoneColIdx);
  result.frozenColumns = phoneColIdx;
  return result;
}

function normalizeAllControlTowerRows() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    var propId = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
    if (propId) {
      ss = SpreadsheetApp.openById(String(propId).trim());
    }
  }
  if (!ss) {
    throw new Error("연결된 스프레드시트를 찾을 수 없습니다.");
  }

  var sheet = ss.getSheetByName(MAG_SHEET_NAME_CONTROL);
  if (!sheet) {
    throw new Error("시트 [" + MAG_SHEET_NAME_CONTROL + "]를 찾을 수 없습니다.");
  }

  // 1) 1~4행 가로 고정 + 전화번호|업종 세로 틀 고정
  var freezeInfo = magApplyControlTowerFreeze_(sheet);

  // 2) S열(19열) 확보 및 4행 헤더 설정 (기존 A~R 헤더 스타일 그대로 복사)
  if (sheet.getMaxColumns() < MAG_COL_INDEX) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), MAG_COL_INDEX - sheet.getMaxColumns());
  }
  var sHeaderCell = sheet.getRange(MAG_HEADER_ROW, MAG_COL_INDEX);
  if (!String(sHeaderCell.getValue() || "").trim()) {
    try {
      sheet.getRange(MAG_HEADER_ROW, MAG_BASE_COL_COUNT)
        .copyTo(sHeaderCell, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    } catch (copyErr) {
      sHeaderCell
        .setBackground("#182232")
        .setFontColor("#FFFFFF")
        .setFontWeight("bold")
        .setHorizontalAlignment("center")
        .setVerticalAlignment("middle");
    }
    sHeaderCell.setValue(MAG_HEADER_LABEL);
  }
  sheet.setColumnWidth(MAG_COL_INDEX, MAG_COL_WIDTH_PX);

  // 3) 5행 ~ lastRow 전체 CLIP · middle · 높이 36px · S열 체크박스 일괄 적용
  var lastRow = sheet.getLastRow();
  var normalizedRows = 0;
  if (lastRow >= MAG_DATA_START_ROW) {
    normalizedRows = lastRow - (MAG_DATA_START_ROW - 1);
    var dataRange = sheet.getRange(MAG_DATA_START_ROW, 1, normalizedRows, MAG_BASE_COL_COUNT);
    if (SpreadsheetApp.WrapStrategy && typeof dataRange.setWrapStrategy === "function") {
      dataRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    } else {
      dataRange.setWrap(false);
    }
    dataRange.setVerticalAlignment("middle");

    if (typeof sheet.setRowHeights === "function") {
      sheet.setRowHeights(MAG_DATA_START_ROW, normalizedRows, MAG_ROW_HEIGHT_PX);
    } else {
      for (var r = MAG_DATA_START_ROW; r <= lastRow; r++) {
        sheet.setRowHeight(r, MAG_ROW_HEIGHT_PX);
      }
    }

    var magRange = sheet.getRange(MAG_DATA_START_ROW, MAG_COL_INDEX, normalizedRows, 1);
    magRange.insertCheckboxes();
    var falseMatrix = [];
    for (var i = 0; i < normalizedRows; i++) {
      falseMatrix.push([false]);
    }
    magRange.setValues(falseMatrix);
    magRange.setHorizontalAlignment("center");
    magRange.setVerticalAlignment("middle");
  }

  // 보조 탭 [캠페인접수이력]도 함께 정리
  var historyNormalized = 0;
  var hSheet = ss.getSheetByName(MAG_SHEET_NAME_HISTORY);
  if (hSheet && hSheet.getLastRow() >= 2) {
    historyNormalized = hSheet.getLastRow() - 1;
    var hCols = Math.min(hSheet.getLastColumn() || 12, 12);
    var hRange = hSheet.getRange(2, 1, historyNormalized, hCols);
    if (SpreadsheetApp.WrapStrategy && typeof hRange.setWrapStrategy === "function") {
      hRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    } else {
      hRange.setWrap(false);
    }
    hRange.setVerticalAlignment("middle");
    if (typeof hSheet.setRowHeights === "function") {
      hSheet.setRowHeights(2, historyNormalized, MAG_ROW_HEIGHT_PX);
    } else {
      for (var hr = 2; hr <= hSheet.getLastRow(); hr++) {
        hSheet.setRowHeight(hr, MAG_ROW_HEIGHT_PX);
      }
    }
  }

  try {
    ss.toast(
      "관제탑 " + normalizedRows + "행 정리 완료 (높이 36px · CLIP · " + freezeInfo.frozenRows + "행/" + freezeInfo.frozenColumns + "열 틀고정)",
      "📏 관제탑 정리 완료",
      5
    );
  } catch (toastErr) {}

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
 * 6. 상세 모달 HTML 렌더링 (width: 720, height: 620)
 * ========================================================================= */
function magEscapeHtml_(raw) {
  return String(raw === null || raw === undefined ? "" : raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function magFormatCellVal_(val) {
  if (val === null || val === undefined) return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, "Asia/Seoul", "yyyy-MM-dd HH:mm");
  }
  return String(val).trim();
}

function magSafeHttpUrl_(raw) {
  var s = String(raw === null || raw === undefined ? "" : raw).trim();
  if (/^https?:\/\//i.test(s)) {
    return s;
  }
  return "";
}

function magPickByHeader_(headerMap, rowVals, headerName, fallbackIdx) {
  var idx = headerMap.hasOwnProperty(headerName) ? headerMap[headerName] : fallbackIdx;
  if (idx < 0 || idx >= rowVals.length) return "";
  return magFormatCellVal_(rowVals[idx]);
}

function openRowMagnifierModal_(sheet, row) {
  var headers = sheet.getRange(MAG_HEADER_ROW, 1, 1, MAG_BASE_COL_COUNT).getValues()[0];
  var rowVals = sheet.getRange(row, 1, 1, MAG_BASE_COL_COUNT).getValues()[0];

  var headerMap = {};
  for (var i = 0; i < headers.length; i++) {
    var key = String(headers[i] || "").trim();
    if (key) headerMap[key] = i;
  }

  var createdAt = magPickByHeader_(headerMap, rowVals, "접수일시", 0);
  var realName = magPickByHeader_(headerMap, rowVals, "실명", 2) || "이름 미등록";
  var phone = magPickByHeader_(headerMap, rowVals, "전화번호", 3) || "-";
  var industry = magPickByHeader_(headerMap, rowVals, "업종", 4) || "-";
  var tier = magPickByHeader_(headerMap, rowVals, "등급", 5) || "가망고객";
  var totalUsed = magPickByHeader_(headerMap, rowVals, "누적사용횟수", 6) || "0";
  var monthlyUsed = magPickByHeader_(headerMap, rowVals, "당월사용횟수", 7) || "0";
  var lastMonth = magPickByHeader_(headerMap, rowVals, "최근사용월(YYYY-MM)", 8);
  var proposalUrl = magSafeHttpUrl_(magPickByHeader_(headerMap, rowVals, "제안서고유URL", 9));
  var confirmStatus = magPickByHeader_(headerMap, rowVals, "세팅확정상태", 10) || "미확인";
  var revisionMemo = magPickByHeader_(headerMap, rowVals, "고객1회수정메모", 11);
  var driveJsonUrl = magSafeHttpUrl_(magPickByHeader_(headerMap, rowVals, "드라이브JSON링크", 12));
  var fileId = magPickByHeader_(headerMap, rowVals, "파일ID", 13);
  var statusLog = magPickByHeader_(headerMap, rowVals, "진행상태·회로차단로그", 14);
  var platform = magPickByHeader_(headerMap, rowVals, "연동플랫폼", 15);

  var tierClass = "badge-lead";
  if (tier.toLowerCase() === "pro") tierClass = "badge-pro";
  else if (tier.toLowerCase() === "starter") tierClass = "badge-starter";

  var confirmClass = "badge-neutral";
  if (confirmStatus.indexOf("요청") !== -1) confirmClass = "badge-warn";
  else if (confirmStatus.indexOf("완료") !== -1) confirmClass = "badge-done";

  var usageText = "누적 " + totalUsed + "회 / 당월 " + monthlyUsed + "회" + (lastMonth ? (" (" + lastMonth + ")") : "");

  var proposalBtnHtml = proposalUrl
    ? ("<a class=\"link-btn link-primary\" href=\"" + magEscapeHtml_(proposalUrl) + "\" target=\"_blank\" rel=\"noopener noreferrer\">📄 제안서 새 탭 열기 ↗</a>")
    : "<span class=\"link-btn link-disabled\">📄 제안서 URL 없음</span>";

  var driveBtnHtml = driveJsonUrl
    ? ("<a class=\"link-btn link-secondary\" href=\"" + magEscapeHtml_(driveJsonUrl) + "\" target=\"_blank\" rel=\"noopener noreferrer\">🗂️ 드라이브 JSON 열기 ↗</a>")
    : "<span class=\"link-btn link-disabled\">🗂️ 드라이브 JSON 없음</span>";

  var memoBodyHtml = revisionMemo
    ? ("<div class=\"memo-text\">" + magEscapeHtml_(revisionMemo) + "</div>")
    : "<div class=\"memo-empty\">등록된 메모 없음</div>";

  var logDisplayText = statusLog || "기록된 진행상태·회로차단 로그가 없습니다.";

  var html = ""
    + "<!DOCTYPE html>"
    + "<html lang=\"ko\">"
    + "<head>"
    + "<meta charset=\"utf-8\">"
    + "<style>"
    + "* { box-sizing: border-box; }"
    + "body { margin: 0; padding: 16px 18px 18px; font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', -apple-system, BlinkMacSystemFont, sans-serif; background: #F8FAFC; color: #0F172A; font-size: 13.5px; line-height: 1.5; }"
    + ".summary-bar { background: #0F172A; color: #FFFFFF; border-radius: 12px; padding: 14px 16px; margin-bottom: 12px; }"
    + ".summary-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }"
    + ".name-group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }"
    + ".customer-name { font-size: 18px; font-weight: 800; letter-spacing: -0.02em; }"
    + ".row-chip { font-size: 11.5px; color: #94A3B8; background: rgba(255,255,255,0.09); padding: 2px 8px; border-radius: 999px; }"
    + ".badge { display: inline-flex; align-items: center; padding: 3px 9px; border-radius: 999px; font-size: 12px; font-weight: 700; }"
    + ".badge-pro { background: #4F46E5; color: #FFFFFF; }"
    + ".badge-starter { background: #0284C7; color: #FFFFFF; }"
    + ".badge-lead { background: #334155; color: #E2E8F0; }"
    + ".badge-warn { background: #F59E0B; color: #111827; }"
    + ".badge-done { background: #10B981; color: #FFFFFF; }"
    + ".badge-neutral { background: #475569; color: #E2E8F0; }"
    + ".meta-grid { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12.5px; color: #CBD5E1; }"
    + ".meta-item strong { color: #FFFFFF; font-weight: 600; }"
    + ".links-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }"
    + ".link-btn { display: inline-flex; align-items: center; gap: 5px; padding: 8px 13px; border-radius: 9px; font-size: 12.5px; font-weight: 700; text-decoration: none; border: 1px solid transparent; }"
    + ".link-primary { background: #2563EB; color: #FFFFFF; }"
    + ".link-primary:hover { background: #1D4ED8; }"
    + ".link-secondary { background: #FFFFFF; color: #0F172A; border-color: #CBD5E1; }"
    + ".link-secondary:hover { background: #F1F5F9; }"
    + ".link-disabled { background: #E2E8F0; color: #64748B; cursor: default; }"
    + ".file-id-note { margin-left: auto; font-size: 11px; color: #64748B; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }"
    + ".card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px 14px; margin-bottom: 12px; }"
    + ".card-memo { border-color: #FCD34D; background: #FFFBEB; }"
    + ".card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }"
    + ".card-title { font-size: 13px; font-weight: 800; color: #1E293B; }"
    + ".card-memo .card-title { color: #92400E; }"
    + ".memo-text { white-space: pre-wrap; word-break: break-word; font-size: 13.5px; color: #451A03; line-height: 1.55; max-height: 112px; overflow-y: auto; }"
    + ".memo-empty { font-size: 13px; color: #92400E; opacity: 0.72; }"
    + ".copy-btn { appearance: none; border: 1px solid #CBD5E1; background: #F8FAFC; color: #0F172A; border-radius: 8px; padding: 5px 10px; font-size: 12px; font-weight: 700; cursor: pointer; }"
    + ".copy-btn:hover { background: #E2E8F0; }"
    + ".copy-btn.copied { background: #10B981; border-color: #10B981; color: #FFFFFF; }"
    + ".log-viewer { background: #0F172A; color: #E2E8F0; border-radius: 9px; padding: 12px 13px; height: 245px; overflow-y: auto; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.6; white-space: pre-wrap; word-break: break-word; }"
    + ".footer-row { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; color: #64748B; }"
    + ".close-btn { appearance: none; border: 1px solid #CBD5E1; background: #FFFFFF; color: #334155; border-radius: 8px; padding: 6px 14px; font-size: 12.5px; font-weight: 700; cursor: pointer; }"
    + ".close-btn:hover { background: #F1F5F9; }"
    + "</style>"
    + "</head>"
    + "<body>"
    + "  <div class=\"summary-bar\">"
    + "    <div class=\"summary-top\">"
    + "      <div class=\"name-group\">"
    + "        <span class=\"customer-name\">" + magEscapeHtml_(realName) + "</span>"
    + "        <span class=\"badge " + tierClass + "\">" + magEscapeHtml_(tier) + "</span>"
    + "        <span class=\"badge " + confirmClass + "\">" + magEscapeHtml_(confirmStatus) + "</span>"
    + "      </div>"
    + "      <span class=\"row-chip\">" + row + "행" + (platform ? (" · " + magEscapeHtml_(platform)) : "") + "</span>"
    + "    </div>"
    + "    <div class=\"meta-grid\">"
    + "      <span class=\"meta-item\">📞 <strong>" + magEscapeHtml_(phone) + "</strong></span>"
    + "      <span class=\"meta-item\">🏢 <strong>" + magEscapeHtml_(industry) + "</strong></span>"
    + "      <span class=\"meta-item\">📊 <strong>" + magEscapeHtml_(usageText) + "</strong></span>"
    + (createdAt ? ("      <span class=\"meta-item\">🕒 " + magEscapeHtml_(createdAt) + "</span>") : "")
    + "    </div>"
    + "  </div>"
    + "  <div class=\"links-row\">"
    + "    " + proposalBtnHtml
    + "    " + driveBtnHtml
    + (fileId ? ("    <span class=\"file-id-note\">fileId: " + magEscapeHtml_(fileId) + "</span>") : "")
    + "  </div>"
    + "  <div class=\"card card-memo\">"
    + "    <div class=\"card-head\">"
    + "      <div class=\"card-title\">📝 고객 1회 수정 메모 (L열)</div>"
    + "    </div>"
    + "    " + memoBodyHtml
    + "  </div>"
    + "  <div class=\"card\">"
    + "    <div class=\"card-head\">"
    + "      <div class=\"card-title\">📜 진행상태·회로차단로그 (O열)</div>"
    + "      <button type=\"button\" id=\"btn-copy-log\" class=\"copy-btn\" onclick=\"copyFullLog()\">📋 전체 로그 복사</button>"
    + "    </div>"
    + "    <pre id=\"log-viewer\" class=\"log-viewer\">" + magEscapeHtml_(logDisplayText) + "</pre>"
    + "  </div>"
    + "  <div class=\"footer-row\">"
    + "    <span>최신 로그가 하단에 자동 스크롤됩니다.</span>"
    + "    <button type=\"button\" class=\"close-btn\" onclick=\"google.script.host.close()\">닫기</button>"
    + "  </div>"
    + "  <script>"
    + "    (function () {"
    + "      var viewer = document.getElementById('log-viewer');"
    + "      if (viewer) { viewer.scrollTop = viewer.scrollHeight; }"
    + "    })();"
    + "    function copyFullLog() {"
    + "      var viewer = document.getElementById('log-viewer');"
    + "      var btn = document.getElementById('btn-copy-log');"
    + "      var text = viewer ? (viewer.textContent || viewer.innerText || '') : '';"
    + "      function markCopied() {"
    + "        if (!btn) return;"
    + "        btn.textContent = '✅ 복사 완료';"
    + "        btn.classList.add('copied');"
    + "        setTimeout(function () {"
    + "          btn.textContent = '📋 전체 로그 복사';"
    + "          btn.classList.remove('copied');"
    + "        }, 1800);"
    + "      }"
    + "      if (navigator.clipboard && navigator.clipboard.writeText) {"
    + "        navigator.clipboard.writeText(text).then(markCopied).catch(function () { fallbackCopy(text, markCopied); });"
    + "      } else {"
    + "        fallbackCopy(text, markCopied);"
    + "      }"
    + "    }"
    + "    function fallbackCopy(text, onDone) {"
    + "      var ta = document.createElement('textarea');"
    + "      ta.value = text;"
    + "      ta.style.position = 'fixed';"
    + "      ta.style.opacity = '0';"
    + "      document.body.appendChild(ta);"
    + "      ta.select();"
    + "      try { document.execCommand('copy'); } catch (e) {}"
    +      "document.body.removeChild(ta);"
    + "      if (onDone) onDone();"
    + "    }"
    + "  </script>"
    + "</body>"
    + "</html>";

  var htmlOutput = HtmlService.createHtmlOutput(html)
    .setWidth(720)
    .setHeight(620);

  SpreadsheetApp.getUi().showModalDialog(
    htmlOutput,
    "🔍 관제탑 상세보기 — " + realName + " (" + row + "행)"
  );
}
