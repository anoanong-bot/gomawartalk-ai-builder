# Handoff — 개발환경 정비 1단계 완료: 단일 시각 설계도(`ARCHITECTURE.md`) SSOT 구축 · 레거시 PRD 아카이브 분리 · 로컬 Mermaid 미리보기 세팅 (2026-12-27)

## [필수 진입 지침 — 모든 차기 세션 최우선 필독]
- **작업 착수 전 1순위:** 모든 AI 에이전트는 코드를 열거나 수정하기 전에 반드시 루트의 [`ARCHITECTURE.md`](ARCHITECTURE.md)를 먼저 읽고, 5대 시각 도면에서 작업 대상 블록을 지목한 뒤 **4대 시공 판정(`[수정(Modify)]` / `[교체(Replace)]` / `[삭제(Delete)]` / `[추가(Add)]`)**을 선언하고 시공한다.
- **문서 갱신 규칙:** 작업 완료 시 `ARCHITECTURE.md` 하단에 날짜별 섹션을 이어 붙이지 말고 도면·매핑표를 **제자리 덮어쓰기(In-place Update)**로만 최신화하며, 한 줄 이력은 본 `HANDOFF_NEXT_SESSION.md`에 기록한다.
- **아카이브 참조 규칙:** 루트 `PRD.md`는 리다이렉트 스텁이며, 과거 V2.0~V10.5.2(Section 0~92) 원문은 [`docs/PRD_HISTORY_ARCHIVE.md`](docs/PRD_HISTORY_ARCHIVE.md)에 보관되어 있다. 과거 폐기 스펙을 현행 요구사항으로 오해하지 않는다.

## [완료된 기능]
- **개발환경 정비 1단계 완료 (운영 코드 6개 파일 `5dbc3bb` 대비 0바이트 무변경 잠금 · `engines/ImageCapturer.js` / `data/*` / `tests/*` 무변경 · 전 49개 테스트 스위트 49 PASS / 0 FAIL):**
  1. **레거시 `PRD.md` 무손실 아카이브 분리 & 루트 리다이렉트 스텁 전환:**
     - 기존 `PRD.md`(Section 0~92, 2,728줄, 590,504바이트)를 SHA-256 100% 동일하게 `docs/PRD_HISTORY_ARCHIVE.md`로 이관.
     - 루트 `PRD.md`를 11줄 안내 스텁으로 교체(`ARCHITECTURE.md` SSOT 원칙 + `test_v104` Section 87 로드맵 정합성 100% 유지).
  2. **실측 코드(`5dbc3bb`) 100% 기반 단일 시각 설계도 `ARCHITECTURE.md` 구축:**
     - 헌법 섹션(4대 시공 판정 게이트 & In-place Update 규칙) + 5대 표준 Mermaid 도면(① 전체 시스템·클라우드 배관 `flowchart LR`, ② 파트너·운영자 화면 동선 `flowchart TD`, ③ 시트·드라이브·로컬스토리지 계정격리 ERD `erDiagram`, ④ 행동 단계별 DB·1줄 구글챗 알림 타이밍도 `sequenceDiagram`, ⑤ 핵심 7개 파일 실측 줄 수 매핑표 & 3단계 `InterviewBot.html` 모듈 분리 목표 예산 `flowchart LR`) 작성.
  3. **로컬 PC 에디터 Mermaid 미리보기(`Ctrl+Shift+V`) 환경 구성:**
     - `.vscode/extensions.json`에 `"bierner.markdown-mermaid"` 권장 확장 등록 및 로컬 CLI 자동 설치 시도 완료.
- **직전 운영 코드 기준선 (`5dbc3bb` / `V10.5.2`, 0바이트 유지):**
  - `내 캠페인 함`(`#stage-hub`) 동명이인 다계정 격리(`gmt_hub_*_<acctScope>`) & 최신순 정렬, 관제탑 2탭 역할 분리(`파트너캠페인관제탑` 활성 대기열 자동 숨김 vs `회원·리드원장`), 모바일 구글챗 순수 1줄 5대 시점(6종) 알림, 전 49개 스위트(`test_v54`~`test_v105_5`) 49 PASS / 0 FAIL.

## [다음 세션 체크리스트]
- [ ] **Apps Script `Backend_Proxy.gs` & `Sheet_ControlTower_Magnifier.gs` 실서버 배포 업데이트 + GitHub `Push origin` 배포:** `Backend_Proxy.gs` 웹앱 새 버전 배포 및 시트 바인딩 `Sheet_ControlTower_Magnifier.gs` 반영 후, 실서버 스프레드시트에서 `🧹 작업중만 보기 (완료·비작업 숨김)` 1회 실행 + 다계정(`01022850851` `쿨팁` ↔ `01032590851` `QR 마스터`) 허브 격리·최신순 정렬·순수 1줄 구글챗 알림 최종 스모크 검수.
- [ ] **개발환경 정비 2단계 / 3단계 (`ARCHITECTURE.md` §5-2):** `InterviewBot.html`(34,439줄) 기능별 `<script src>` 모듈 분리(`ib-auth-hub.js`, `ib-interview-focus.js`, `ib-blueprint-handoff.js`, `ib-self-edit-mirror.js`) 및 테스트 게이트 유지.
- [ ] **차기 원스톱 온보딩 로드맵 (`docs/PRD_HISTORY_ARCHIVE.md` Section 87):** 레거시 파트너센터 폐지 및 `InterviewBot.html` 원스톱 온보딩 통합(NICE 본인인증 일원화, 전용 URL 슬러그 실시간 등록, 토스페이먼츠 실결제·정기구독 일원화).
