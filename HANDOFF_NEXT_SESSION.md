# Handoff — V9.5 Control Tower Sheet + Google Chat Webhook E2E & InterviewBot 8-Task UX Overhaul Completed (2026-12-25)

## [완료된 기능]
- **V9.5 실서버 8대 중대 이슈 전면 해결 (`Sheet_ControlTower_Magnifier.gs` & `Proposal.html` `git diff ea1c976` 0바이트 무변경 잠금 · `.gs` 백틱 0건 · `gemini-3.8-flash` & V8.3 보안·락 가드 100% 유지):**
  1. **관제탑 시트 저장 + 구글챗 웹훅 즉시 알림 E2E 직결 & `?v=9.5` 캐시 무력화 (`Backend_Proxy.gs`, `InterviewBot.html`, `LandingBuilder.html`, `engines/RagInterviewEngine.js`):**
     - `InterviewBot.html`·`LandingBuilder.html` 전 로컬 스크립트·리소스·미리보기 iframe 쿼리를 `?v=9.5` / `&v=9.5`로 갱신하고, `LandingBuilder.html`(`V9.5`)과 `InterviewBot.html` 상단 헤더(`#ib-header-version-tag`: `v9.5`) 양쪽에 버전 식별 배지를 표기.
     - `finalizeV94ExpertPendingSubmission`에서 `isAdminBypass`/`isAdminOperator`/`운영자`/`쿨팁` 여부를 불문하고 실서버에서는 예외 없이 `Backend_Proxy.gs` `action: 'submit_campaign'`을 `await` 호출(오직 로컬 자동화 테스트 플래그 `window.__GMT_TEST_MOCK_SUBMIT === true`만 목 허용), 로그인 세션(`ST.partner`/`ST.user`/`ST.quota`/storage)의 인증·식별자(`kakao_user_id`, `name`, `kakaoNickname`, `phone`, `channelName`, `role`, `plan`, `sessionToken`/`userToken`) 누락 없이 매핑.
     - `Backend_Proxy.gs` `handleSubmitCampaign_`에 `H열(세팅상태)` 드롭다운 유효성 가드(`sanitizeSettingStatusV64_`) 적용(`expert_pending` 시 허용값 `결제·세팅요청` + 비고·상태로그 `[전문가 맞춤 제작 의뢰 접수]` 기록) 및 시트 저장 직후 `운영자` 테스트 계정 포함 전원 구글챗 웹훅 알림 카드(채널명·성함·연락처·플랜·캠페인명·트랙 요약·Drive `fileId`·조종석 바로가기) 발송 + 침묵형 회로 차단기 보호 완비.
  2. **채팅창 `잔여 7회` 오표기 제거 & 관제탑·조종석 쿼터 1:1 동기화 (`InterviewBot.html`, `LandingBuilder.html`):**
     - 채팅 입력창 플레이스홀더에서 턴 기반 `잔여 7회`를 제거(`고마워에게 편하게 적어주세요 (엔터=줄바꿈)`).
     - `운영자` 계정의 인터뷰봇 배지(`운영자 · 무제한 (N회 사용)` / `N회 사용 (무제한)`)와 조종석 `normalizePaidTier`(`🛡️ 운영자 · 무제한`)를 관제탑 시트와 1:1 동기화.
  3. **전 대화 단계 무응답 공백 0초 「실시간 진행 로딩 버블(`#ib-live-progress-bubble`)」 (`InterviewBot.html`):**
     - URL 링크 입력 및 모든 단계 전환(브랜드명·1~2줄 소개·요약 확인·STEP 1→2→3→4) 클릭 즉시(< 50ms) `고마워` 아바타 + 애니메이션 프로그레스 바 + 단계 문구 버블을 렌더링하고 응답 완료 시 자연스럽게 카드로 교체.
  4. **전 단계 `[← 이전]` 뒤로가기 & 상단 `#ib-strategy-assembly-bar` 완료 칩 클릭 복귀 (`InterviewBot.html`):**
     - 3줄 요약 카드 및 STEP 1~4 하단 `[← 이전]` + `[다음 ... →]` 2열 배치, 상단 완료 스텝 칩 클릭 점프, `captureCurrentV90TurnDraft` 입력값 보존 및 `data-v90-card-slot` 중복 카드 방지 구현.
  5. **STEP 2 직관적 미니 신청폼 인라인 편집기(`#ib-inline-form-editor`) (`InterviewBot.html`, `engines/RagInterviewEngine.js`):**
     - 숨김 토글 없이 상시 노출 `Q.` 질문 입력 + `○` 라디오·답변 입력·`✕` 삭제(최소 2개) + `[+ 답변 보기 추가]`(최대 5개) 구현 및 `campaign_core_context.qualifying_question` → `admin_tab3_form` 최우선 1:1 반영.
  6. **STEP 4 `1단·3단·4단` 내부 용어 100% 제거 & 사진 미업로드 안심 UX (`InterviewBot.html`):**
     - `1단`·`3단`·`4단`·`기존 업로드 유지` 0건 제거, 상단 안심 안내 + 기본 접힘 토글(`📷 내 로고·사진 직접 첨부하기 (선택) ▾`) + 일상어 4슬롯(`🏷️ 브랜드 로고`, `🌟 대표 표지 사진`, `📸 현장·사례 사진`, `👤 대표자·담당자 사진`, 조종석 호환 키 유지).
  7. **전달 중 로딩 모달 종이비행기 애니메이션(`#ib-flying-plane-icon`) 복원 (`InterviewBot.html`):**
     - STEP 4 제출 로딩 시 연필(`pencil`) 대신 대각선 활공·부유 종이비행기 SVG 애니메이션(`data-motion="plane"`) 복원.
  8. **접수 완료 화면(`#ib-expert-handoff-complete`) 모바일(`390×780`) 원스크린 심플 개편 (`InterviewBot.html`):**
     - 긴 3단계 타임라인 박스 제거 → 상단 종이비행기 체크 아이콘 + 타이틀 1줄 + 안내 2줄 + 3행 컴팩트 요약(`캠페인`·`진행 방식`·`접수번호 ✅ <fileId>`) + `확인 (내 캠페인 목록)` 버튼 단일 카드(하단 버튼 `bottom <= 780px` 원스크린 노출).
  9. **실전 결합 검증(`test_v95`) 및 전 39개 스위트 39 PASS / 0 FAIL 달성:**
     - `tests/test_v95_sheet_gchat_e2e_and_interview_ux8_overhaul.js` **19/19 PASS** (Node VM 실제 `Backend_Proxy.gs` `doPost` + 헤드리스 크롬 CDP `390×780` 실결합 검증).
     - `test_v54`~`test_v95` 전 **39개 스위트 39 PASS / 0 FAIL**, `PRD.md`(Section 82) 및 `HANDOFF_NEXT_SESSION.md` 동기화 완료.

## [다음 세션 체크리스트]
- [ ] **Apps Script 새 버전 배포 필수:** `Backend_Proxy.gs`가 보강되었으므로 Google Apps Script 편집기에 최신 `Backend_Proxy.gs`를 반영하고 **새 버전 배포(Deploy > Manage deployments > New version)** 실행(스크립트 속성 `GOOGLE_CHAT_WEBHOOK_URL` 등록 여부 함께 확인).
- [ ] GitHub `Push origin` 배포 (`InterviewBot.html`, `LandingBuilder.html`, `engines/RagInterviewEngine.js` `?v=9.5` 캐시 버스터 및 `v9.5`/`V9.5` 배지 즉시 반영).
- [ ] 실서버 스모크 테스트 1건 실행: `InterviewBot.html` 상단 `v9.5` 확인 → URL 입력 즉시 진행 버블 확인 → STEP 2 인라인 신청폼 편집 & `[← 이전]` 확인 → STEP 4 사진 미첨부 제출(종이비행기 모달 + 원스크린 완료 화면 `fileId` 확인) → `파트너캠페인관제탑` H열 `결제·세팅요청` 행 등록 및 구글챗 웹훅 수신 확인.
