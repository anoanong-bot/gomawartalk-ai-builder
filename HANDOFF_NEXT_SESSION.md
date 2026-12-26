# Handoff — V10.5.1 Dead Code Purge (-6,968 Net Lines), 4-Entry Unified V10.5 Pipeline & Non-Overlapping Mobile Header Completed (2026-12-27)

## [완료된 기능]
- **고마워톡 V10.5.1 근본 리팩토링 & 핫픽스 완료 (4개 파일 0바이트 무변경 잠금: `Sheet_ControlTower_Magnifier.gs`·`Proposal.html` vs `ea1c976` 0B, `LandingBuilder.html`·`Backend_Proxy.gs` vs `4109017` 0B · 완성본 미러 뷰 `#stage-self-edit`/`?p=<fileId>&review=1` 및 `#stage-hub` 무변형 · 금지어/공개 API 키 0건 · `gemini-3.8-flash` 유지):**
  1. **폐기된 레거시 인터뷰 UI·CSS·JS 실제 삭제 (`InterviewBot.html` 순감소 `-6,968줄`):**
     - `git diff --numstat 4109017 -- InterviewBot.html`: `+1,938 / -8,906` (**실제 6,968줄 순감소**, `40,951줄 → 33,983줄`).
     - 구형 브레인덤프 말풍선 렌더러(`runBrainDumpAnalysis`, `'3대 핵심 방향'`, `#btn-phase-a-confirm` `'이 방향으로 고마워톡 내용 채우기 →'`, `buildPhaseASummaryCardHtml`, `renderBottomSheetPhaseAConfirm`, `buildQuickRepliesHtml`) 및 전용 CSS 완전 삭제.
     - 폐기된 Stage 2~5, Phase B Q1~Q5, Quick Mode, 4컷 인트로(`#stage-intro`, `#stage-mode`, `#stage-quick`, `#stage-2..5`, `#phase-bridge-overlay`), 구형 HITL 탭 컨트롤, V10.4 가로 스와이프 덱(`.ib-swipe-deck-*`) CSS, `renderStep2MicroStep` 호환 래퍼 실제 삭제 (우회 플래그·숨김 더미 DOM 0건, 인라인 JS `new Function` 문법 통과 & 미참조 데드 핸들러 0건).
  2. **4대 캠페인 시작 진입점 단일 함수(`enterV105UnifiedStep1`) 통폐합 (`InterviewBot.html`, `engines/RagInterviewEngine.js`):**
     - ① **URL 입력**(`runV90ReferenceLinkScan`), ② **1~2줄 직접 텍스트 입력**(`handleV105InitialCampaignInput`), ③ **초기 화면 `'💡 예시 보기'` 선택**, ④ **`'📋 업종 목록에서 고르기'` 선택**(`proceedFromSectorToV105Step1`) 전 경로가 `CONSULT.summarizeScannedReference` 정규화를 거쳐 단일 `enterV105UnifiedStep1` ➔ 풀폭 포커스 카드 Step 1(`358px >= 345px`, `scrollTop = 0`, 구형 말풍선 0건) ➔ Step 2~4 ➔ 분기 전략 설계도(유료는 Step 5)로만 흐르도록 일원화.
     - `openPhaseABrainStage(true)` 호출 시 `ST.phaseAHasSubmitted`, `ST.v90`, 포커스 모드를 깨끗이 초기화하여 반복 캠페인 시작 시에도 초기 진입 헬퍼가 정상 표시되도록 보강.
  3. **모바일(`390×780`)·PC(`1280×800`) 상단 헤더 & 운영자 시선 토글 비겹침 구조 정리 (`InterviewBot.html`):**
     - `#ib-operator-view-toggle`(`👀 가망고객 화면 | 👑 유료회원 화면`)을 `.app-header-top`에서 분리해 상단 헤더 바로 아래 전용 슬림 서브 바 `#ib-operator-view-subbar`(운영자 로그인 시에만 노출)로 배치.
     - `390×780` 및 `1280×800`에서 `← 처음으로`, `새 캠페인 만들기`, `v10.5.1` 배지, `✕`, `#ib-operator-view-toggle` 간 바운딩 박스 교차 면적 **`0px`** · 가로 넘침 **`0px`** 실측 완료.
  4. **배지(`v10.5.1`) · 엔진 쿼리(`?v=10.5.4`) · 신규 검증 스위트(`test_v105_4`) · 전 48개 스위트 48 PASS / 0 FAIL:**
     - `InterviewBot.html` 미니 배지 `v10.5.1`, 엔진 쿼리 `engines/RagInterviewEngine.js?v=10.5.4` 갱신, `PRD.md` Section 91 동기화.
     - 신규 `tests/test_v105_4_dead_code_purge_unified_funnel_and_header.js` **25/25 PASS** + 구형 인터뷰 진입 호출 현행화 ➔ `test_v54`~`test_v105_4` 전 **48개 스위트 48 PASS / 0 FAIL** 달성.

## [다음 세션 체크리스트]
- [ ] **Apps Script `Backend_Proxy.gs` 배포 업데이트 & GitHub `Push origin` 배포:** `Backend_Proxy.gs`(V10.5-3 멱등성·비주얼 병합) 실서버 Apps Script 웹앱 새 버전 배포 및 V10.5.1 `InterviewBot.html`·`engines/RagInterviewEngine.js` GitHub Pages 반영 후, 실서버 모바일(`390×780`)·PC(`1280×800`)에서 4대 진입점 단일 흐름(URL·직접 1~2줄·예시·업종)·헤더 비겹침·제출 속도 최종 스모크 검수.
- [ ] **차기 로드맵 착수 (`PRD.md` Section 87):** 레거시 파트너센터 폐지 및 `InterviewBot.html` 원스톱 온보딩 통합(NICE 본인인증 일원화, 전용 URL 슬러그 실시간 등록, 토스페이먼츠 실결제·정기구독 일원화).
