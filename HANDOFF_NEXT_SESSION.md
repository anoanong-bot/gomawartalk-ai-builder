# Handoff — V8.7 Completed (2026-12-24)

## [완료된 기능]
- **V8.7 프론트엔드 단독 전면 수리 패치 완료** (`Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs`, `Proposal.html` 3개 파일 `git diff b0ecc96` 0바이트 무변경 잠금 엄수 · 조종석 UI 배지 `V8.7` 동기화):
  1. **고정 높이 3단 모바일 앱 프레임 복구 — 상단 타이틀 · 하단 보라색 CTA 상시 고정 & PC 떨림 원천 차단 (`InterviewBot.html`, `LandingBuilder.html`):**
     - `#stage-self-edit` 뷰포트 고정(`100dvh` / `100vh`, `overflow: hidden`), 최상단 내비게이션 및 4단계 컨트롤 바(`#pe-top-control-bar`) `flex: 0 0 auto` 상시 고정.
     - 단일 통합 모바일 프레임(`.pe-unified-phone-frame#pe-unified-phone-frame`) 내부 3단 분리: **1단** 고정 앱 타이틀 바(`.pe-unified-app-header`, `48px`) · **2단** 중앙 단독 스크롤 뷰포트(`.pe-phone-scroll-viewport`, `overflow-y: scroll; scrollbar-gutter: stable;`) · **3단** 하단 고정 보라색 신청 CTA 바(`.pe-phone-sticky-cta-bar`).
     - `LandingBuilder.html?embed=partner_preview&landingOnly=1&v=8.7` 내부 중복 헤더·프레임 테두리 숨김 및 폭 100% 맞춤, `#mobile-shell.is-self-edit-stage`에서 하단 법적 푸터 비간섭 숨김으로 풀 스마트폰 화면 확보.
  2. **`③ 신청폼` 실제 고마워톡(`test II`) 회색 딤 타이틀 바 + 최상단(`0px`) 무여백 밀착 (`InterviewBot.html`):**
     - `② 신청페이지`와 동일한 `#pe-unified-phone-frame`·`#pe-unified-app-header` 공유로 상단 Y좌표 오차 `0px`.
     - `③ 신청폼` 진입 시 `.is-form-dimmed` 회색 딤 타이틀 바(`#7A7E85`) + `0px` 간격·`border-radius: 0` 순백 풀폭 신청폼 시트 + 하단 고정 2열 `#pe-form-sticky-foot`(`취소` / 보라색 `제출하기`) 완결.
  3. **우하단 플로팅 버블(`✏️ 수정하기` ↔ `↩ 체험 화면`) + 빨간 수정 베젤(`#EF4444`) + 스크롤 점프 `0px` + 조건부 하단 트레이 (`InterviewBot.html`):**
     - 기존 하단 토글 버튼(`#btn-pe-inline-edit-toggle`) 및 상단 안내 배너(`#pe-inline-edit-banner`) 전면 폐지 ➔ 우하단 플로팅 버블(`#btn-pe-floating-edit-bubble`) + 3px 코랄 레드 수정 베젤(`.is-edit-red-bezel`: `#EF4444`) 적용.
     - 수정 모드 ON/OFF 토글 시 `renderT2()`/`GMT_PARTNER_PREVIEW_RENDER`/스크롤 리셋 완전 제거 및 `savedScrollTop` 보존으로 `scrollTop` 변동 `0px`.
     - 프레임 바깥 조건부 하단 트레이: 수정 1개 이상(`editCount >= 1`) & 토스트 닫힘 시 `#pe-edit-chip-tray` + `[수정 반영 요청 (N개)]` 노출; 0개일 때는 세팅 확정 후 파트너에게 하단 바 완전 숨김, 시안 검토 중/가망고객만 단일 확정 CTA 노출.
  4. **타겟 요소 바로 아래에 붙는 수정 토스트 팝업(`Anchor-Right-Above-Toast`) (`InterviewBot.html`, `LandingBuilder.html`):**
     - `#pe-live-field-dock`을 `.pe-unified-phone-frame` 내부 하단 플렉스 슬롯에 도킹(본문 요소 클릭 시 CTA 바 일시 숨김 / `landing.apply_btn_text` 클릭 시 CTA 바 바로 위 유지).
     - iframe 클릭 요소 `elRect` 기반 `alignTargetRightAboveToast()`로 타겟 하단을 토스트 상단보다 정확히 `18px` 위 정렬(실측 `18.1px`), `focus({ preventScroll: true })`, 닫힘 시 스크롤 위치 유지.
  5. **썸네일 하단 좌우 라운드 근본 원인 제거 & 실제 PNG 픽셀 RGB 실측 (`LandingBuilder.html`, `InterviewBot.html`):**
     - 잔존 라운드의 근본 원인(`#tab1-thumb-card.card`의 `border-radius: 14px; overflow: hidden;` 미초기화)을 CSS 및 `renderT1()`/`applyPartnerPreviewResponsiveScale()` JS 루프로 완전 제거(`&v=8.7`).
     - 헤드리스 크롬 CDP `Page.captureScreenshot` PNG 실측 디코딩으로 카톡 썸네일 하단 좌·우 모서리 안쪽 픽셀이 흰색 배경이 아닌 실제 썸네일 RGB임을 증명.
  6. **실제 헤드리스 크롬 실측 테스트(`test_v87`) & 전 30개 스위트 100% 통과:**
     - `tests/test_v87_floating_bubble_toast_anchor_and_pixel_proof.js` **18/18 PASS**, `test_v54`~`test_v87` 전 **30개 스위트 0 FAIL**, 잠금 3파일 `git diff b0ecc96` 0바이트, 금지어 0건, 공개 API 키 0건, `PRD.md`(Section 73) 및 `HANDOFF_NEXT_SESSION.md` 동기화 완료.

## [다음 세션 체크리스트]
- [ ] Google Apps Script 웹앱 편집기에 `Backend_Proxy.gs`(V8.3-0) 코드 반영 및 새 배포 업데이트 (`doGet?action=ping` → `version: "V8.3-0"` 확인)
- [ ] GitHub `Push origin` 배포 (V8.7 커밋 포함 반영)
- [ ] 실서버 모바일(iOS Safari/Android Chrome)·PC 브라우저에서 ① 카톡 썸네일 하단 칼직각(90°) 밀착, ② `② 신청페이지` 상단 타이틀·하단 보라색 CTA 상시 고정 & 중앙 단독 스크롤, ③ 우하단 플로팅 버블(`✏️ 수정하기` ↔ `↩ 체험 화면`) + 빨간 베젤 + 스크롤 점프 `0px`, ④ 요소 클릭 시 토스트 바로 위 `18px` 자동 정렬, ⑤ `③ 신청폼` 회색 딤 헤더 최상단 밀착 최종 육안 검수
