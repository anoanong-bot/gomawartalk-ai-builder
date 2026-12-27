# Handoff — 개발환경 정비 2단계 완료: 레거시 버전 테스트 아카이브 격리(`tests/archive/`) & `ARCHITECTURE.md` 도면 기반 7대 핵심 테스트 스위트 · 통합 러너 구축 (2026-12-27)

## [필수 진입 지침 — 모든 차기 세션 최우선 필독]
- **작업 착수 전 1순위:** 모든 AI 에이전트는 코드를 열거나 수정하기 전에 반드시 루트의 [`ARCHITECTURE.md`](ARCHITECTURE.md)를 먼저 읽고, 5대 시각 도면에서 작업 대상 블록을 지목한 뒤 **4대 시공 판정(`[수정(Modify)]` / `[교체(Replace)]` / `[삭제(Delete)]` / `[추가(Add)]`)**을 선언하고 시공한다.
- **표준 회귀 검증 게이트:** 모든 코드 변경 후 반드시 `node tests/run_active_suites.js` (7대 핵심 도메인 스위트, `suite_01` ~ `suite_07`)를 실행하여 **7 PASS / 0 FAIL**을 확인한다.
- **문서 갱신 규칙:** 작업 완료 시 `ARCHITECTURE.md` 하단에 날짜별 섹션을 이어 붙이지 말고 도면·매핑표를 **제자리 덮어쓰기(In-place Update, 360줄 이내 예산)**로만 최신화하며, 한 줄 이력은 본 `HANDOFF_NEXT_SESSION.md`에 기록한다.
- **아카이브 참조 규칙:** 과거 `PRD.md`(Section 0~92) 원문은 [`docs/PRD_HISTORY_ARCHIVE.md`](docs/PRD_HISTORY_ARCHIVE.md)에, 과거 버전 누적 테스트(`test_v40`~`test_v105_5`, 64개)는 `tests/archive/`에 격리 보관되어 있다.

## [완료된 기능]
- **개발환경 정비 2단계 완료 (운영 코드 7개 파일 및 `data/` `b8f6075` 대비 0바이트 무변경 잠금 · `node tests/run_active_suites.js` 7 PASS / 0 FAIL):**
  1. **레거시 버전 테스트 일체 아카이브 격리 (`tests/archive/`):**
     - `tests/` 루트에 누적된 64개 버전별 테스트(`test_v40_*.js` ~ `test_v105_5_*.js`)를 `git mv`로 `tests/archive/`에 원문 무변경 격리 보관(`LandingBuilder.html?selftest`가 참조하는 `tests/phase1_selftest.js` 및 `tests/cdp_run.ps1`는 그대로 보존).
  2. **차기 3단계 모듈 분리 호환 번들 로더 & 공용 런타임 구축:**
     - `tests/helpers/frontend_bundle.js`(`readInterviewBotBundle()`, `readLandingBuilderBundle()`, `readProposalBundle()`, `checkBundleJsSyntax()`): HTML 내 로컬 `<link rel="stylesheet">` / `<script src>`(쿼리스트링 제외)를 자동 수집해 물리 파일 분리 전·후 동일한 정적·구문 검증을 보장.
     - `tests/helpers/test_runtime.js`: `os.tmpdir()` 기반 임시 브라우저 프로필 자동 정리(워크스페이스 `.tmp_cdp_*` 0개 유지), 경량 CDP 클라이언트, GAS Node VM 공용 샌드박스 구축.
  3. **`ARCHITECTURE.md` §0~§5 도면 1:1 매칭 7대 핵심 도메인 스위트 & 통합 러너 구축:**
     - `suite_01_architecture_and_security_guards.js` (§0·§5 헌법·문법·보안·금지어·Mermaid)
     - `suite_02_auth_quota_and_billing_circuit.js` (§1·§3 전화번호 차단·UTF-8 닉네임·등급/PRO 합산 쿼터·2-Track 서킷브레이커)
     - `suite_03_control_tower_ledger_and_gchat.js` (§3·§4 원장/활성작업열 분리·`세팅완료` 자동 숨김/이력 복귀·6종 순수 1줄 구글챗)
     - `suite_04_hub_isolation_and_welcome_routing.js` (§2·§3 환영 홈·동명이인 다계정 허브 격리·최신순 정렬·복제·헤더 0px 비겹침)
     - `suite_05_v105_unified_interview_and_blueprint.js` (§2 4대 진입점 단일화·비상업 역질문·1~4단계·`scrollTop=0`·분기 설계도·PC CTA 정렬)
     - `suite_06_fast_submit_and_tiered_visuals.js` (§2·§4 0-LLM 멱등 제출·1회 자동 재시도·유료 5단계/가망 4슬롯 병합)
     - `suite_07_cockpit_and_partner_review_mirror.js` (§1·§2 조종석 4슬롯 매핑·`gmt-hitl-v5.2` 비주얼 하드 락·1,000px 분할 슬라이싱·파트너 미러 뷰/`ADMIN_READONLY_PREVIEW`)
     - `tests/run_active_suites.js`: 7대 스위트 순차 실행, 스위트별 PASS/FAIL·소요시간 요약표 출력, 실패 시 `exit(1)`.
  4. **`ARCHITECTURE.md` §5 제자리 현행화:** §5-2 활성 7대 스위트 매핑표 및 `node tests/run_active_suites.js` 게이트 반영(전체 301줄, 340줄 예산 이내 유지).
- **이전 기준선 (`b8f6075` / 개발환경 정비 1단계 & `5dbc3bb` / `V10.5.2`, 운영 코드 0바이트 유지):**
  - `ARCHITECTURE.md` 단일 시각 설계도 SSOT 구축, ` 내 캠페인 함` 다계정 격리·최신순 정렬, 관제탑 활성열/원장 2탭 분리, 모바일 구글챗 순수 1줄 6종 알림.

## [다음 세션 체크리스트]
- [ ] **Apps Script `Backend_Proxy.gs` & `Sheet_ControlTower_Magnifier.gs` 실서버 배포 업데이트 + GitHub `Push origin` 배포:** `Backend_Proxy.gs` 웹앱 새 버전 배포 및 시트 바인딩 `Sheet_ControlTower_Magnifier.gs` 반영 후, 실서버 스프레드시트에서 `🧹 작업중만 보기 (완료·비작업 숨김)` 1회 실행 + 다계정(`01022850851` `쿨팁` ↔ `01032590851` `QR 마스터`) 허브 격리·최신순 정렬·순수 1줄 구글챗 알림 최종 스모크 검수.
- [ ] **개발환경 정비 3단계 (`ARCHITECTURE.md` §5-3):** `InterviewBot.html`(34,439줄) 기능별 `<script src>` 모듈 분리(`ib-auth-hub.js`, `ib-interview-focus.js`, `ib-blueprint-handoff.js`, `ib-self-edit-mirror.js`) 시공 및 `node tests/run_active_suites.js` 7 PASS / 0 FAIL 게이트 검증.
- [ ] **차기 원스톱 온보딩 로드맵 (`docs/PRD_HISTORY_ARCHIVE.md` Section 87):** 레거시 파트너센터 폐지 및 `InterviewBot.html` 원스톱 온보딩 통합(NICE 본인인증 일원화, 전용 URL 슬러그 실시간 등록, 토스페이먼츠 실결제·정기구독 일원화).
