# Handoff — V10.5.2 Hub Multi-Account Isolation & Newest-First Sorting, Control Tower 2-Tab Split (Active Queue vs Member Ledger) & Pure 1-Line Mobile Google Chat Alerts Completed (2026-12-27)

## [완료된 기능]
- **고마워톡 V10.5.2 운영 정합성 시공 완료 (2개 프론트 파일 0바이트 무변경 잠금: `Proposal.html` vs `ea1c976` 0B, `LandingBuilder.html` vs `6d766b7` 0B · `.gs` 파일 백틱 0건 · 금지어/공개 API 키 0건 · `gemini-3.8-flash` 및 세팅 완료 미러 뷰 `?p=<fileId>&review=1` 무결성 유지):**
  1. **`내 캠페인 함`(`#stage-hub`) 동명이인 다계정 완벽 격리 & 무조건 최신순(최상단) 정렬 (`InterviewBot.html`, `Backend_Proxy.gs`, `engines/RagInterviewEngine.js`):**
     - 모든 로컬 초안·접수 캐시·비주얼 캐시·서버 캠페인 목록 응답에 `ownerKakaoId`와 `ownerPhoneDigits` 필수 기록, 성함(`userName`)·브랜드명 단독 매칭 전면 금지(`doesHubItemBelongToAccount`, `canPartnerAccessCampaignRecord_`).
     - `localStorage` 키를 `acctScope = kakaoId || phoneDigits`로 물리 분리(`gmt_hub_drafts_<acctScope>`, `gmt_hub_submits_<acctScope>`, `gmt_hub_visuals_<acctScope>`), 로그인(`unlockPartnerApp`) 및 `다른 계정으로 전환`(`switchPartnerAccount`) 시 구형 공용 캐시 즉시 정리.
     - 모든 항목(설계 완료 대기 초안 포함)에 숫자형 `createdAtMs`/`updatedAtMs`/`sortTsMs` 및 `YYYY.MM.DD`(`설계 YYYY.MM.DD` / `접수 YYYY.MM.DD`) 날짜 표기 부여, `fileId`·`clientDraftId` 중복 제거 후 `b.sortTsMs - a.sortTsMs` 내림차순 강제 정렬.
  2. **관제탑 스프레드시트 2탭 역할 분리 — `파트너캠페인관제탑`(현재 작업중 전용) vs `회원·리드원장` (`Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs`, `InterviewBot.html`):**
     - `회원·리드원장` 보조 탭 자동 생성(`ensureMemberLedgerSheet_`), 최초·재방문 로그인(`verifyUserAndQuota`) 시 메인 탭에 `LOGIN` 행을 추가하지 않고 원장에만 upsert하며 원장-관제탑 양방향 플랜 동기화 및 PRO 채널 합류 역할 자동 매핑 지원.
     - 전략 설계도(`#stage-blueprint`) 도달 시 `sync_blueprint_lead` 액션으로 드라이브 초안 JSON 저장 및 `회원·리드원장`(`설계완료(신청대기)`, `설계초안목록JSON`) 기록 — 메인 탭 행 추가 0건 · 일일 무료 슬롯/월 횟수 차감 0건 · 타 기기 로그인 시 `list_partner_campaigns` / `get_partner_campaigns` 자동 복원.
     - `파트너캠페인관제탑` 메인 탭 활성 작업 상태(`결제·세팅요청`, `수정요청`, `시안수정요청`, `미확인`)만 집중 노출(`enforceActiveWorkQueueView_`): 세팅 완료 등 비활성 전환 시(`update_campaign_status`, `handleSaveCockpitFinal_`, `Sheet_ControlTower_Magnifier.gs` `onMagnifierSheetEdit`) 즉시 `hideRows` 자동 숨김 + `회원·리드원장` 동기화(허브·미러 뷰 조회 100% 보존), 상단 메뉴 `🧹 작업중만 보기 (완료·비작업 숨김)` & `👁️ 완료 내역 포함 전체 보기` 2종 추가.
  3. **모바일 구글챗 순수 1줄 알림 전면 개편 (`Backend_Proxy.gs`, `InterviewBot.html`):**
     - 줄바꿈(`\n`) 0건 · URL(`http://`, `https://`) 0건 단일 행 포맷(`sanitizeSingleLineGChatMessage_`) 및 `이름(뒷4자리·채널명)` / 무채널 `이름(뒷4자리)` 표기 통일 + ScriptProperties 멱등 중복 차단(`claimGChatAlertOnce_`).
     - 5대 시점(6종) 1:1 발송: `👋 [첫방문]`, `👀 [설계완료]`, `🚨 [세팅요청] (무료첫세팅)`, `👑 [유료의뢰] (패스트트랙)`, `📸 [사진등록] (사진 N장)`, `✏️ [수정요청]`.
  4. **배지(`v10.5.2`) · 엔진 쿼리(`?v=10.5.5`) · 신규 실측 테스트(`test_v105_5`) · 전 49개 스위트 49 PASS / 0 FAIL:**
     - `InterviewBot.html` 미니 배지 `v10.5.2`, 엔진 쿼리 `engines/RagInterviewEngine.js?v=10.5.5` 갱신, `PRD.md` Section 92 동기화.
     - 신규 `tests/test_v105_5_hub_isolation_active_queue_ledger_and_1line_gchat.js` **58/58 PASS** + 기존 스위트 V10.5.2 규격 정합화 ➔ `test_v54`~`test_v105_5` 전 **49개 스위트 49 PASS / 0 FAIL** 달성.

## [다음 세션 체크리스트]
- [ ] **Apps Script `Backend_Proxy.gs` & `Sheet_ControlTower_Magnifier.gs` 실서버 배포 업데이트 + GitHub `Push origin` 배포:** `Backend_Proxy.gs` 웹앱 새 버전 배포 및 시트 바인딩 `Sheet_ControlTower_Magnifier.gs` 반영 후, 실서버 스프레드시트에서 `🧹 작업중만 보기 (완료·비작업 숨김)` 1회 실행(기존 `LOGIN` 행 `회원·리드원장` 자동 이관 및 완료 행 숨김) + 다계정(`01022850851` `쿨팁` ↔ `01032590851` `QR 마스터`) 허브 격리·최신순 정렬·순수 1줄 구글챗 알림 최종 스모크 검수.
- [ ] **차기 로드맵 착수 (`PRD.md` Section 87):** 레거시 파트너센터 폐지 및 `InterviewBot.html` 원스톱 온보딩 통합(NICE 본인인증 일원화, 전용 URL 슬러그 실시간 등록, 토스페이먼츠 실결제·정기구독 일원화).
