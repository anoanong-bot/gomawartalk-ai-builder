# Handoff — V8.1 Completed (2026-12-24)

## [완료된 기능]
- **V8.1 원클릭 고객 여정 시뮬레이터 & 플로우식 핀 수정(Pin-to-Edit) 전면 개편 완료:**
  1. **작업 이력 바(`#pe-team-actor-bar`) 1줄 접이식 개편 · `(13건)` 제거 · 역할 오표기 버그 수리** (`Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs`, `engines/RagInterviewEngine.js`, `InterviewBot.html`):
     - `buildMemberRoleDirectory_`, `resolveActorRoleFromDirectory_`, `recordActorAction_` 도입 및 `list_paid` / `list_partner_campaigns` / `get_partner_campaign` / `confirm_proposal` / `submit_partner_revision` / `request_admin_setting` / 돋보기 모달 전 구간에 실행자 본인(`actorKakaoId` 우선 ➔ 정규화 `actorPhone` ➔ 동일 채널·성함 폴백)의 멤버 행 역할(`마스터`/`관리자`/`운영자`) 일관 매핑 적용.
     - 파트너 화면(`#pe-team-actor-bar`, `#stage-hub`)에서 `(13건)` 내부 JSON 필드 수 노출 완전 제거(조종석 `#partner-diff-banner` 상세에서만 유지).
     - `#pe-team-actor-bar`를 평소 1줄 요약 바(`최근 작업 · [역할 배지] 성함 (MM/DD HH:mm)` + `이력 ▾`) ➔ 클릭 시 3행(`최초 신청` / `최근 수정` / `세팅 확정`)이 펼쳐지는 접이식 아코디언으로 개편.
  2. **상단 `체험|보기|수정` 스위치 폐지 & 4단계 실제 고마워톡 고객 관통 시뮬레이션** (`InterviewBot.html`, `LandingBuilder.html`):
     - `#pe-mode-switch` 폐지, 상단 바에 좌측 4단계 드롭다운(`#pe-tab-select`) + 우측 `[↻ 처음부터]`(`#btn-pe-sim-reset`)만 배치.
     - `① 고객 유입 (썸네일·링크·QR)`: `💬 카톡 공유` / `📱 SNS · 블로그` / `📷 매장 · 강의 QR`(순수 클라이언트 SVG QR + `?edit=` 비노출 시안 체험용 배지) 3채널 쇼케이스 ➔ 클릭 시 `② 신청페이지` 직행.
     - `② 신청페이지`: 실물 미러(`landingOnly: true`) + 하단 보라색 신청 CTA ➔ 클릭 시 데모 카카오 1초 로그인 바텀시트(`#pe-kakao-login-sheet`) 호출.
     - `③ 신청폼`: 딤 배경 위 순정 화이트 모달(자동 연동 배지, `PHONE` 질문 시에만 번호 입력란, 약관 동의, `취소`/`제출하기`) ➔ `이대로 신청 할까요?` 확인 팝업(`#pe-apply-confirm-popup`) ➔ `④ 메시지 시리즈` 직행. 0문항 캠페인은 드롭다운 `③ 신청폼 (미사용 · 1초 접수)` 표기 및 로그인 직후 확인 팝업 직행.
     - `④ 메시지 시리즈`: 공식 3단 타임라인 바(`[⚡ 신청직후] ──▶ [⏱ 간격발송 (N)] ──▶ [📅 날짜발송 (M)]` + `[⏸ / ▶]`, 미설정 흐림/스킵), 4.5초 게이지·타임워프·맞춤 분기·캐로셀·미친추 3단 구제 및 사용자 조작 시 Smart Pause.
  3. **구글 플로우식 '화면 콕 찍어 수정(Pin-to-Edit)' · 번호 칩 바구니 · 확인 팝업 내 차감 고지** (`InterviewBot.html`, `LandingBuilder.html`):
     - `[✏️ 화면 찍어 수정]` 토글 + `GMT_PARTNER_PIN_MODE`/`GMT_PARTNER_PIN_TAP`/`GMT_PARTNER_SIM_APPLY_CLICK` 크로스프레임 연동 + 부모 창 하단 미니 수정 시트(`#pe-pin-editor-sheet`, V7.6 줄바꿈 삭제 공백 보정 및 실사 사진 압축 교체, 4단 배지 3중 경로 동기화) + 화면 번호 핀(`①`, `②`...).
     - 하단 수정 칩 바구니(`#pe-edit-chip-tray`) 점프/개별 원복(`×` 및 번호 재정렬)/기타 요청 메모 연동.
     - 압박 없는 하단 바(버튼 `(1회 차감)` 문구 전면 제거, 세팅 확정 후 수정 0건 시 단일 `[✏️ 화면 찍어 수정하기]`만 노출) + 최종 확인 팝업(`#pe-submit-confirm-modal`) 내부 ①~N 요약·추가 메모·차감 정책 안내 및 `submit_partner_revision` 제출 왕복, `가망고객` 시작 팝업(`#pe-prospect-start-modal` ➔ `confirm_proposal`), V7.0 `adminPreview` 읽기 전용 잠금 유지.
  4. **조종석 `V8.1` 배지 동기화 & 전 24개 회귀 테스트 0 FAIL 완결:**
     - 신규 `tests/test_v81_flow_sim_and_pin_edit.js` **41/41 PASS**
     - 전체 회귀 스위트(`test_v54` ~ `test_v81`) **24개 스위트 전원 PASS (0 FAIL)**
     - 정적 무결성: `.gs` 백틱 0건, 금지어 0건, 공개 파일 API 키 0건, 기본 모델 `gemini-3.8-flash` 유지, 전 파일 V8 구문 검사 통과.

## [다음 세션 체크리스트]
- [ ] GitHub `Push origin` 배포 (`InterviewBot.html`, `LandingBuilder.html`, `engines/RagInterviewEngine.js`)
- [ ] Google Apps Script `Backend_Proxy.gs` 및 `Sheet_ControlTower_Magnifier.gs` 새 버전 배포 (실행자 멤버 역할 디렉터리 일관 매핑 반영)
- [ ] 실전 모바일/PC 브라우저에서 ① 유입(카톡/SNS/QR) ➔ ② 신청페이지·데모 카카오 1초 로그인 ➔ ③ 순정 신청폼·확인 팝업 ➔ ④ 3단 메시지 시리즈 자동/수동 재생 및 Pin-to-Edit(`①`~`N` 칩·원복·최종 확인 팝업) 최종 육안 검수
