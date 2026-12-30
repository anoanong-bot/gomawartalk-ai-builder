# Handoff — 개발환경 정비 3단계 완결: `InterviewBot.html` 외부 CSS & 4대 도메인 JS 모듈 물리 분리 + 비대화 방지 줄 수 상한 가드 적용 (2026-12-27)

## [필수 진입 지침 — 모든 차기 세션 최우선 필독]
- **작업 착수 전 1순위:** 모든 AI 에이전트는 코드를 열거나 수정하기 전에 반드시 루트의 [`ARCHITECTURE.md`](ARCHITECTURE.md)를 먼저 읽고, 5대 시각 도면에서 작업 대상 블록을 지목한 뒤 **4대 시공 판정(`[수정(Modify)]` / `[교체(Replace)]` / `[삭제(Delete)]` / `[추가(Add)]`)**을 선언하고 시공한다.
- **표준 회귀 검증 게이트:** 모든 코드 변경 후 반드시 `node tests/run_active_suites.js` (7대 핵심 도메인 스위트, `suite_01` ~ `suite_07`)를 실행하여 **7 PASS / 0 FAIL**을 확인한다.
- **문서 갱신 규칙:** 작업 완료 시 `ARCHITECTURE.md` 하단에 날짜별 섹션을 이어 붙이지 말고 도면·매핑표를 **제자리 덮어쓰기(In-place Update, 340줄 이내 예산)**로만 최신화하며, 한 줄 이력은 본 `HANDOFF_NEXT_SESSION.md`에 기록한다.
- **아카이브 참조 규칙:** 과거 `PRD.md`(Section 0~92) 원문은 [`docs/PRD_HISTORY_ARCHIVE.md`](docs/PRD_HISTORY_ARCHIVE.md)에, 과거 버전 누적 테스트(`test_v40`~`test_v105_5`, 64개)는 `tests/archive/`에 격리 보관되어 있다.

## [완료된 기능]
- **Stage 8-1 (`V10.9`, 2026-12-30) 완료:** 파트너 미리보기 4/4(`modules/ib-partner-review.js` · `styles/interview-bot.css`) 상단 `Ch+ 채널 추가 | 알림톡 차단` 바 `flex-shrink: 0`/`min-height: 44px` 무잘림 교정 및 280ms 접힘 분리, 2.35초 3단계 호흡 프로스티드 다크 타임머신(경과일 캡슐+초대형 발송시각 헤드라인+1.9초 노란 진행 게이지+즉시 스킵), 다중 분기 슬롯 전용 친화형 맞춤 발송 대상 바(`formatFriendlyBranchTabLabel`), 스팸 방지 중심 단칼 1줄 AI 포인트(`buildCrispPartnerPoint`), 말풍선 내 신청폼 선택 치환값 카카오 옐로우 형광펜 밑줄 완성(잠금 파일 0바이트 무변경 · 로컬 커밋 대기).
- **Stage 7 (`V10.8`, 2026-12-30) 완료:** 파트너 미리보기 4/4(`modules/ib-partner-review.js` · `modules/ib-core-state.js` · `styles/interview-bot.css` · `InterviewBot.html`) 1.15초 프로스티드 블러+3D 위트 플립 카드 타임머신(즉시 스킵·`💬 카톡!` 배지)·`M/D` 분수 오해 라벨 근절(한글 시점 표기), 리얼 `채널 추가`(+1) 플로팅 및 상단 바·말풍선 동시 접힘 소멸·`💛 친구 추가됨` 앱바 토글, 광폭 카톡 말풍선·3층 초슬림 독(`3px` 진행선·`[컬러 배지] 단칼 1줄 AI 포인트`·`[💰 예상 수익]`·`원문 URL 확인` 완전 삭제), 인터뷰 1단계 본상품 객단가 정밀 파싱(`engines/RagInterviewEngine.js` `parseActualTicketPriceKrw` · `modules/ib-interview-v105.js`) 및 상시 가격 선택창 삭제·숨김식 `객단가 {금액} ✎`·3단 세로 타워(Vertical Skyscraper)+상승 곡선(`[💰 예상 수익]`) 모달 개편 완료(잠금 파일 0바이트 무변경).
- **Stage 6 통합 (`V10.7`, 2026-12-30) 완료:** 파트너 미리보기 4/4(`modules/ib-partner-review.js` · `modules/ib-core-state.js` · `styles/interview-bot.css`) 상단 0px 풀스크린 실물 카톡(외곽 무스크롤 셸·구형 상단 2줄 헤더 및 가짜 `+ 메시지 입력` 바 완전 삭제·알림톡 `image_banner`/`FOR YOU` 헤더 중복 교정), 하단 고정 조종 독(6자 이내 압축 스텝 칩·`[📊 성과]`/`[✏️ 수정]`/`[📋]`·2줄 무절단 `🧠 AI 설계 의도`·좌하단 `[☰ 4/4 메시지 시리즈 ▾]` 통일·우하단 `#FEE500` 노란 타임머신 알약 및 마지막 회차 `[↺]`/`[📊 예상 매출 그래프 ▶]` 피날레 연결), 토스풍 밝은 3단 애니메이션 막대그래프·카운트업 ROAS 모달(`position: fixed; z-index: 9999`·뒤쪽 시작하기 CTA `visibility: hidden` 격리·활성 슬롯 통수 1:1 집계·빠른 판매가 칩·0원 비용 절감 그래프 전환) 완성 및 `LandingBuilder`/`RagInterviewEngine` v8.0 모바일 비주얼 규격 동기화 검증(잠금 파일 0바이트 무변경).
- **Stage 6 (`V10.7`, 2026-12-30) 완료:** `LandingBuilder.html` 브리핑 스펙 `V10.7` 및 친구톡(500×250 모바일 단독 3요소) vs 캐러셀(4:3 연결 파노라마 1장·개별 카드 `prompt_ko: ""`) 비주얼 분리 가드 반영, 복사 버튼 구버전 `"글자 없음"`/`매트 3D` 접미어 제거·원문 보존·v8.0 폴백 교체, 친구톡 `[프롬프트·URL 편집 ▾]` 접힘 드로어 1줄 가이드 수납, `engines/RagInterviewEngine.js` 친구톡/M형·캐러셀 기본 프롬프트 생성 및 정규화 로직 v8.0 전면 교체(잠금 파일 0바이트 무변경).
- **Stage 5 (`V10.6.5`, 2026-12-30) 완료:** 파트너 카톡 미리보기(`modules/ib-partner-review.js` · `styles/interview-bot.css`) 실물 1:1 카카오톡 단일 장면 타임머신 개편(폰 내부 오염 배지·가짜 칩·플로팅 알약·시트 점선 박스·고객 대면 금지어 0건, 알림톡 3유형 헤더·`FOR YOU` 배너·본죽 1:1 친구톡 16px 대칭 타이틀 패딩·4:3 파노라마 캐러셀, 폰 외부 프로세스 스텝 바·`🧠 AI 설계 의도` 1줄·0.58초 데이-체인지 타임머신 전환), 알림톡 인라인 수정 `#{변수}` 전용 입력 및 고정 상수·버튼명 완전 잠금, `RagInterviewEngine.js`/`ib-interview-v105.js` 15개 시리즈 하드 캡·초과 별도 문의 안내 및 `[설계 요약]`/클로징 모달 실제 객단가 실시간 ROAS·컨시어지 카드 완성(잠금 파일 0바이트 무변경).
- **Stage 4 (`V10.6.4`, 2026-12-30) 완료:** `LandingBuilder.html` 탭 4·5 고마워톡 어드민 1:1 2단 UX(크림색 1줄 주의 띠·`특정 요일 발송 제외` 토글·`[시나리오 목록 | 카톡 흐름 보기]` 스위치·슬림 타임라인 목록 + 각 분기 1줄 `🧠 AI 설계 의도` 인라인 편집·하단 중앙 `+ 메시지 추가` 및 탭 4+5 합산 15개 초과 차단 토스트·가로 카톡 스토리보드) & 단일 공용 상세 편집 모달(`< 1 / N >` 연속 이동·세션 `✓ 복사됨` 미니 복사·알림톡 연보라 변수칸/트랙 A·B/접힘 아코디언·캐러셀 개별 프롬프트 제거 및 파노라마 슬라이서 일원화·모바일 폰 베젤 미리보기 `(광고) {채널명}` 및 `수신거부: 홈 > 채널 차단`) 완성(잠금 파일 0바이트 무변경).
- **Stage 3 (`V10.6.3`, 2026-12-30) 완료:** `LandingBuilder.html` 탭 4·5 브랜드 캐러셀 파노라마 1장 `Ctrl+V`/파일 투입 → `N`장(`800×600`) 무왜곡 연속 분할 슬라이서(상단·중앙·하단 즉시 재분할 캐싱, 통합 프롬프트 복사, 전체 JPG 일괄 저장, `panorama_prompt_ko` 보존) & 좌측 가로 카드 탭 전환, 친구톡·캐러셀 1줄 초슬림 미디어 바(프롬프트·URL 기본 접힘) 및 우측 카톡 미리보기 직접 클릭·`Ctrl+V` 투입, `#{@시트.필드}` 자동 대체값 치환 렌더링, 어드민 1:1 실물 알림톡(`kakao` 원형 배지·`#F6F7F9` `FOR YOU` SVG 일러스트 헤더·상단 배너 `Ctrl+V`·`채널 추가` 버튼) 및 보관함 JSON 텍스트/파일 일괄 등록·실물 미니 미리보기 완성(잠금 파일 0바이트 무변경).
- **Stage 2 (`V10.6.2`, 2026-12-30) 완료:** `data/AlimtalkTemplates.js` 3유형(공용 배너/상단 변수 강조표기/브랜드 로고) 스키마·실전 시드 확장 + `LandingBuilder.html` 승인 알림톡 1분 복붙 보관함 모달(`gmt_approved_alimtalk_vault_v1`), 탭 4·5 브리핑 `## 2-B` 자동 주입(타 브랜드 격리), 2트랙 카드·고정상수 광고어 감지·3유형 실물 카톡 프리뷰, `why_this_timing` AI 의도 배지, 친구톡/캐러셀(2~6장) `Ctrl+V` 경량 압축·JPG 저장·가로 스와이프 프리뷰 및 `mode:"full"` 비주얼 보호 호환성 완성(잠금 파일 0바이트 무변경).
- **Stage 1 (`V10.6.1`, 2026-12-30) 완료:** `ARCHITECTURE.md` §2-B 조종석·Gemini HITL 흐름도 신설 및 §5-1 줄 수 현행화(340줄 이하 유지) + `LandingBuilder.html` 상단 AI 피칭 룸 버튼 비노출 격리·탭 4/5 보조 박스 4종 기본 접힘 및 슬롯 조건/클릭 액션 컴팩트 토글 슬림화(잠금 파일 0바이트 무변경).
- **개발환경 정비 3단계(완결) 완료 (타 운영 파일 7개 및 `data/` `cfca250` 대비 0바이트 무변경 잠금 · `node tests/run_active_suites.js` 7 PASS / 0 FAIL):**
  1. **`InterviewBot.html`(34,439줄) 무변형 물리 모듈 분리 (`?v=10.6.0`, `file://` 100% 호환 클래식 `<script src>`):**
     - `InterviewBot.html`: **1,082줄** (순수 HTML DOM 마크업 + 외부 CSS/4대 JS 로더 셸, 인라인 `<style>`/`<script>` 0줄)
     - `styles/interview-bot.css`: **13,361줄** (인라인 `<style>` 전량 추출, 404 0건, 모바일/PC 스타일 100% 동일 유지)
     - `modules/ib-core-state.js`: **5,080줄** (`PARTNER_BOT_CONFIG`, `ST`, 카카오 OAuth/14일 TTL/`PHONE_NUMBER_REQUIRED`, 52px 헤더 & 운영자 서브바, `goStage`, 계정스코프 스토리지, 일일 슬롯/결제 어댑터)
     - `modules/ib-hub.js`: **1,334줄** (`#stage-welcome` 환영 컨시어지, `#stage-hub` 다계정 격리·최신순 정렬·30일/지난 캠페인 아코디언, 사본 복제, 계정 전환)
     - `modules/ib-interview-v105.js`: **5,496줄** (4대 진입점 `enterV105UnifiedStep1`, 풀폭 1~5단계, 분기 72h 설계도 `sync_blueprint_lead`, 채널 연동 게이트, 0-LLM 멱등 제출, 4슬롯 경량 압축 모달)
     - `modules/ib-partner-review.js`: **8,144줄** (`#stage-self-edit` 실물 미러 `postMessage`, 5탭·보기/수정 스위치·단독 아코디언·스마트 CTA·운영자 읽기 전용, 이벤트 바인딩, `window.BOT`, 최하단 앱 초기 부트스트랩)
  2. **비대화 방지 줄 수 예산 가드 영구 적용 (`tests/suite_01_architecture_and_security_guards.js`):**
     - `InterviewBot.html <= 2,800줄`, 인라인 `<style>`/`<script>` 0줄, `type="module"` 금지, 5개 분리 파일 존재·연결 검증, 개별 JS 모듈당 `<= 9,500줄` 상한 가드 영구 추가.
  3. **`ARCHITECTURE.md` §1·§5 제자리 현행화:** 실측 줄 수·모듈 분리 완료 도면 반영(전체 320줄 이내, 340줄 예산 및 Mermaid 무오류 확인).
  4. **크로스-모듈·CDP 전수 검증:** 4대 모듈 640개 최상위 선언 중복 0건·문법 오류 0건, 헤드리스 크롬 CDP(`390×780` HTTP/file:// 및 `1280×800` HTTP)에서 `console.error` 0건 · `pageerror` 0건 · 로컬 404 0건 확인.
- **이전 기준선 (`cfca250` 개발환경 정비 2단계 · `b8f6075` 1단계 · `5dbc3bb` `V10.5.2`):**
  - 레거시 테스트 64개 `tests/archive/` 격리, `ARCHITECTURE.md` 기반 7대 핵심 도메인 스위트(`suite_01`~`suite_07`) 및 통합 러너, `내 캠페인 함` 다계정 격리·최신순 정렬, 관제탑 2탭 분리, 모바일 구글챗 1줄 6종 알림.

## [다음 세션 체크리스트]
- [ ] **Apps Script `Backend_Proxy.gs` & `Sheet_ControlTower_Magnifier.gs` 실서버 배포 업데이트 + GitHub `Push origin` 배포:** `Backend_Proxy.gs` 웹앱 새 버전 배포 및 시트 바인딩 `Sheet_ControlTower_Magnifier.gs` 반영 후, 실서버 스프레드시트에서 `🧹 작업중만 보기 (완료·비작업 숨김)` 1회 실행 + 다계정(`01022850851` `쿨팁` ↔ `01032590851` `QR 마스터`) 허브 격리·최신순 정렬·순수 1줄 구글챗 알림 최종 스모크 검수.
- [ ] **차기 원스톱 온보딩 로드맵 (`docs/PRD_HISTORY_ARCHIVE.md` Section 87):** 레거시 파트너센터 폐지 및 `InterviewBot.html` 원스톱 온보딩 통합(NICE 본인인증 일원화, 전용 URL 슬러그 실시간 등록, 토스페이먼츠 실결제·정기구독 일원화).
