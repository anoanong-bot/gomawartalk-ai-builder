# Handoff — V10.5-2 Lean Direct-Input & Hint Accordion UX, Copy Quality, Scroll-Top Lock, Branching 72h Closing Blueprint & PC CTA Alignment Completed (2026-12-26)

## [완료된 기능]
- **고마워톡 V10.5-2 2차 교정 시공 완료 (4개 파일 0바이트 무변경 잠금: `Sheet_ControlTower_Magnifier.gs`·`Proposal.html` vs `ea1c976` 0B, `LandingBuilder.html`·`Backend_Proxy.gs` vs `0236f05` 0B · 완성본 미러 뷰 `#stage-self-edit`/`?p=<fileId>&review=1` 무변형 · 금지어/호칭 금지어/공개 API 키 0건 · `gemini-3.8-flash` 유지):**
  1. **단계 2·3·4 군더더기 제거 ➔ 「직접 입력 기본 + 무혜택 패스 + 제목형 힌트 아코디언」 (`InterviewBot.html`):**
     - 전 단계 메타 배지(`'AI 맞춤 설계'`, `'마지막 단계'`, `'AI 추천'`), 모호 문구(`'카톡을 남기게'`), 장황한 훈계 설명 전량 삭제.
     - **단계 2 (`📄 2/4 · 신청페이지`):** 기본 `✓` **`✏️ 우리만의 첫 무료 혜택 직접 적기`**(`#ib-step2-mode-custom`, `#ib-step2-benefit-input`) + 원탭 패스 **`⚡ 별도 무료 혜택 없이 바로 신청·예약 받기`**(`#ib-step2-mode-none`, `lead_magnet_mode='direct_apply'` / `no_extra_lead_magnet=true`) 2카드만 노출 + 하단 기본 닫힘 아코디언 **`💡 아이디어 힌트가 필요하신가요?`**(`#ib-step2-hint-accordion`, 클릭 시 제목 3개만 표시, 탭 시 입력칸 자동 채움 & `✓` 활성화).
     - **단계 3 (`📋 3/4 · 신청폼`):** **`① 신청폼 맞춤 질문`** + **`② 전화 상담(해피콜)용 이름·휴대폰 번호 별도 수집 여부`** 2택 라디오로 다이어트.
     - **단계 4 (`💬 4/4 · 카톡 시리즈`):** **`✏️ 우리만의 강점·신뢰 근거 직접 적기`** 기본 입력 + 하단 기본 닫힘 아코디언 **`💡 아이디어 힌트가 필요하신가요?`**(`#ib-step4-hint-accordion`, 제목 3개, 탭 시 자동 입력) + 콤팩트 망설임·신뢰 자료 칩 구성.
  2. **어색한 문장 짜깁기 & `.slice()` 단어 중간 절단 원천 제거 (`engines/RagInterviewEngine.js`):**
     - `extractConciseTopicNoun`, `extractConciseHesitationNoun`, `ensureCompleteKoreanCopy` 도입으로 `"wiki를 만드는 방법을 알려주는 강의"` → `"위키 제작 강의"`, `"초보 유튜버를 위한 세무 기장 대행 해드립니다"` → `"유튜버 세무 기장"`, `"컴퓨터나 IT 지식을 잘 몰라도 강의를 따라갈 수 있을지 걱정됩니다."` → `"기초 지식 부족에 대한 부담"`으로 정제하여 기계적 결합(`"현장에서..."`, `"걱정됩니다. 해소"`) 및 단어 중간 절단(`"및 wi"`, `"가장 답답"`, `"바로 따라"`) 0건 달성.
     - `generateContextualInterviewFuelOptions` Gemini 프롬프트에 원문 문장 복사 결합 금지 및 14~24자 완결 단문 제목 작성 규칙 강제.
  3. **단계 전환 시 「첫 번째 질문 상단 스크롤 고정 (`scrollTop = 0`)」 (`InterviewBot.html`):**
     - `isV105FocusCardActive()` 가드 + `resetActiveStageScrollTop()`으로 포커스 인터뷰(Step 1~4) 및 `#stage-blueprint` 전환 시 비동기 `scrollChatToBottom()` 차단 및 즉시 `scrollTop = 0` 고정(`focus({ preventScroll: true })`).
     - 활성 질문 카드를 `#chat-stream` 최상단에 배치하고 완료 요약 스택(`#ib-focus-completed-stack`)을 카드 하단으로 정돈해 모바일(`390×780`) 전 단계 첫 질문/헤드라인 `top` **`140~205px`**(`0 <= top <= 220px`) 실측 달성.
  4. **참석·반응 자동 분기 & 72시간 클로징 설계도 + PC 분할 화면 CTA 중앙 정렬 복구 + 운영자 시선 전환 (`engines/RagInterviewEngine.js`, `InterviewBot.html`):**
     - 기존 4칸 복붙 그리드(`#ib-bp-formula-banner`)·노란 박스 폐기 ➔ 목표 유형별(`live_event` / `consultation` / `direct_offer` / `visit_retention`) **[Phase 1] 사전 예열·노쇼 방어 ➔ [분기 코어] ⚡ 고마워톡 뜰채 자동 분기 ➔ [Phase 2] 🟢 트랙 A (72시간 골든타임 결제 클로징) vs 🟠 트랙 B (미참석·관망 구제) + 1컷 카톡 미리보기(`#{@...}` 0건) + 전문가 세팅 3줄 체크**로 전면 교체.
     - `.ib-bp-sticky-cta-bar`를 `position: fixed; left: 50%`에서 우측 패널 내부 `position: sticky; bottom: 0; width: 100%`로 수정(PC `#mobile-shell .ib-chgate-backdrop { position: absolute; }`)하여 **PC `1280×800`(`diff=0px`, `btnCenterX=847.5 == panelCenterX=847.5`) 및 모바일 `390×780`(`diff=0px`)** 모두 정확히 정렬.
     - 운영자(`쿨팁`) 헤더 미니 토글 `#ib-operator-view-toggle`(`👀 가망고객 화면`[기본값, 설계도 직행] / `👑 유료회원 화면`) 추가.
  5. **버전·테스트·문서 동기화 (`v10.5-2`, 전 46개 스위트 46 PASS / 0 FAIL):**
     - `InterviewBot.html` 미니 배지 `v10.5-2` 및 `engines/RagInterviewEngine.js?v=10.5.2` 갱신, `PRD.md` Section 89 동기화.
     - 신규 모바일(`390×780`) + PC(`1280×800`) CDP 실측 스위트 `tests/test_v105_2_lean_accordion_scroll_top_and_branching_blueprint.js` **33/33 PASS** + `test_v54`~`test_v105_2` 전 **46개 스위트 46 PASS / 0 FAIL** 달성.

## [다음 세션 체크리스트]
- [ ] **GitHub `Push origin` 배포 & 실서버 모바일(`390×780`) + PC(`1280×800`) 2차 스모크 검수:** `쿨팁` 운영자 계정 로그인 상태로 상단 `👀 가망고객 화면` 기본 토글을 활용해 2·4단계 직접입력·무혜택 패스·힌트 아코디언, 단계별 상단 스크롤 고정, 참석/반응 분기 72시간 클로징 설계도 및 PC 분할 화면 CTA 중앙 정렬 최종 검수.
- [ ] **V10.5-3 후속 시공:** 유료회원용 독립 5단계 비주얼(로고·사진) 카드 및 가망고객 신청 후 비주얼 첨부 전용 화면 분리(`V10.5-3`), 그리고 `PRD.md` Section 87 로드맵에 따른 NICE 본인인증·전용 URL 슬러그·토스페이먼츠 실결제 일원화 착수.
