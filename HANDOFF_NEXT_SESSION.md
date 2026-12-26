# Handoff — V10.4 Minimal Step 1·2 UX & Free Benefit Swipe Deck · Plan A Strategic Blueprint & Security-Assured Event Gate · Submit/Hub/Webhook E2E Fix Completed (2026-12-26)

## [완료된 기능]
- **고마워톡 V10.4 실서버 UX 전면 정제 · A안 전략 설계도 & 보안 안심 무료 이벤트 페이지 · 제출/허브/관제탑/구글챗 파이프라인 복구 완료 (`Sheet_ControlTower_Magnifier.gs` & `Proposal.html` `git diff ea1c976` 0바이트 무변경 잠금 · `.gs` 백틱 0건 · 금지어 및 호칭 금지어 0건 · 공개 API 키 0건 · `gemini-3.8-flash` 및 V8.3/V9.5/V10.1/V10.3 보안·락·일일 슬롯·결제 가드 100% 유지):**
  1. **Step 1 「링크 분석 3줄 요약 카드」 미니멀 UI & 하단 채팅창 직접 수정 통합 (`InterviewBot.html`, `engines/RagInterviewEngine.js`):**
     - 내부 용어 `'추천 세일즈 트랙'` 및 값 끝 `'... 트랙'`을 제거하고 파트너 친화적인 **`③ 추천 설득 방향`**(`formatFriendlyPersuasionDirection`)으로 정제.
     - 기존 4개 중복 버튼·빨간 `⭕`을 전면 제거하고 좌측 원형 아이콘 뒤로가기 **`←`**(`#btn-summary-back-icon`, `aria-label="다시 입력"`) + 메인 솔리드 CTA **`이 내용으로 시작하기 →`**(`#btn-confirm-link-summary`)만 배치.
     - 요약 카드 표시 중에도 하단 채팅 입력창 상시 활성화(플레이스홀더: `"수정하거나 덧붙일 내용이 있다면 여기에 바로 적어주세요"`) 및 입력·전송 시 `applyV90ChatDirectSummaryEdit`로 요약 카드 즉시 갱신.
  2. **Step 2 원문항 자동 진행 & 무료 혜택 좌우 스와이프 카드 덱 (`InterviewBot.html`, `engines/RagInterviewEngine.js`):**
     - `'AI 자율 시나리오'` 배지 및 `'& 미니 신청폼'` 문구 삭제, `#ib-inline-form-editor` 기본 숨김(AI·전문가 자동 설계 + DOM/API 하위 호환 유지).
     - `renderStep2MicroStep(1|2|3)`로 한 화면 1질문(좌상단 **`←`** `#btn-step2-sub-back`): Q2-1 일반 행동 칩 탭 시 즉시 Q2-2 자동 전환(`특정 날짜 설명회·행사 참석`/`직접 입력` 시 추가 입력+`다음 →`), Q2-2 질문 톤 통일(`고객이 최종적으로 구매·신청하길 원하는 최종 상품과 가격대는 무엇인가요?`)·말줄임 없는 멀티라인 `#ib-turn-b-offer-name`·가격대 칩 탭 시 즉시 Q2-3 자동 전환, Q2-3 **`#ib-free-benefit-swipe-deck`**(`Consult.buildFreeBenefitRecommendations` 기반 AI 맞춤 3장 + 직접 다듬기 1장, `scroll-snap-type: x mandatory`, 화살표·점·인라인 다듬기·선택 시 즉시 STEP 3 전환).
  3. **A안 확정: 미연동/무료 고객용 「1장 맞춤 전략 설계도 (`#ib-strategic-blueprint-view`)」 & 취소선 심플 CTA (`InterviewBot.html`, `engines/RagInterviewEngine.js`):**
     - 미연동/무료 고객 Step 3 완료 시 `submit_campaign` 호출 0건 상태로 `#stage-blueprint` 렌더링(`Consult.buildStrategicBlueprintData`: 4단계 핵심 공식 배너, `aha_moment` 강조 카드, `#{@...}` 없는 3~5단계 설득 훅 타임라인, 전담 전문가 완성 안심 잠금 배지, 하단 고정 심플 CTA `#btn-open-free-event-page` `<span class="ib-cta-strike">149,000원</span> <strong>첫 전문가 세팅 무료 신청 →</strong>`).
     - 채널이 이미 연동된 유료 멤버십(`membership_monthly`/`membership_annual`)은 즉시 패스트트랙(24~48h) 세팅 접수로 직결, 완료 링크(`?p=<fileId>&review=1` / `expert_ready`)에서만 완성된 신청페이지·신청폼·카톡 타임머신·세팅 확정 풀코스 노출.
  4. **보안 안심형 「첫 전문가 세팅 무료 이벤트 안내 & 응모 페이지 (`#ib-kakao-channel-link-gate`)」 (`InterviewBot.html`):**
     - 섹션 1(`🎁 첫 캠페인 웰컴 이벤트 (정가 149,000원 → 0원)` + 일일 슬롯 배지 + 전문가 완성 3대 항목), 섹션 2(`#ib-security-assurance-box`: 발송망 연결 이유 + 소유권 100% 유지·비밀번호 미요구 + `we_actionlearn@naver.com` 연동 즉시 관리자 권한 자동 해제), 섹션 3(Step 1 관리자 초대 복사/체크 + Step 2 검색용 아이디 `#inp-channel-search-id`·연락처 `#inp-applicant-phone`·응모 버튼 `#btn-submit-linked-expert-request`).
  5. **제출 후 허브 증발 · 관제탑 미표시 · 구글챗 미발송 버그 근본 복구 (`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Backend_Proxy.gs`):**
     - 전략 설계도 생성 즉시 `localStorage`(`gmt_v104_local_blueprint_drafts`) 자동 백업 ➔ `← 처음으로` 이동 시에도 허브에 **`🎯 전략 설계 완료 · 무료 세팅 신청 대기`** 카드로 유지 및 원클릭 재오픈.
     - 로그인 파트너 식별자(`partnerName`, 예: `쿨팁`)와 인터뷰 브랜드명(`brandName`) 분리 보존, `TOSS.submitCampaign` 전 필드(`partnerName`, `brandName`, `v10PlanTier`, `paidOrderId`, `channelSearchId`, `applicantPhone`) 무손실 전송, `handleSubmitCampaign_` 관제탑 기록(`결제·세팅요청`) 및 `welcome_daily_slot`·`fast_track` 전수 구글챗 웹훅 발송(브랜드명·검색용 아이디 포함), `handleListPartnerCampaigns_` `handoff_status`·`brandName`·`channelSearchId` 반환, 실패 시 가짜 완료 차단 및 `[🔄 다시 제출하기]` 표시.
  6. **차기 파트너센터 흡수 로드맵 명문화 · 버전 동기화(`V10.4`) · 전 44개 스위트 44 PASS / 0 FAIL:**
     - `PRD.md` Section 87에 V10.4 변경사항 및 **레거시 파트너센터 폐지 ➔ 인터뷰봇 원스톱 온보딩 흡수 방향(NICE 본인인증 · URL 슬러그 · 채널명 등록 · 토스페이먼츠 결제 일원화)** 공식 명문화.
     - `LandingBuilder.html` `V10.4`, `InterviewBot.html` `v10.4`, 전 `?v=10.4`/`&v=10.4` 캐시 버스터 동기화, `tests/test_v104_minimal_ux_swipe_blueprint_security_gate_and_submit_fix.js` **22/22 PASS** + `test_v54`~`test_v104` 전 **44개 스위트 44 PASS / 0 FAIL** 달성.

## [다음 세션 체크리스트]
- [ ] **Google Apps Script 실서버 재배포 (필수):** `Backend_Proxy.gs`에 V10.4(`partnerName`/`brandName`/`channelSearchId`/`applicantPhone` 분리 보존, `handleListPartnerCampaigns_` `handoff_status` 반환, 구글챗 웹훅 검색용 아이디·브랜드명 전수 발송, 비로그인 무료 이벤트 응모 허용)이 반영되었으므로 Apps Script 새 버전으로 웹앱 재배포 실행.
- [ ] **GitHub `Push origin` 배포 & 모바일(`390×780`) 실서버 스모크 테스트:** Step 1 요약 카드 하단 채팅 직접 수정 ➔ Step 2 Q2-1/Q2-2 자동 전환 & Q2-3 무료 혜택 좌우 스와이프 ➔ Step 3 완료 후 A안 1장 전략 설계도 & `← 처음으로` 허브 임시저장 복원 ➔ 취소선 CTA ➔ 보안 안심 이벤트 페이지 응모 ➔ 관제탑 시트 행 + 구글챗 알림 + 허브 목록 유지 최종 점검.
- [ ] **차기 마일스톤(레거시 파트너센터 흡수 1단계):** `PRD.md` Section 87 로드맵에 따라 NICE 본인인증 연동, 전용 URL 슬러그 중복 검증, 토스페이먼츠 가맹점 심사 완료 후 `PARTNER_BOT_CONFIG.tossClientKey` 및 서버 `confirm_toss_payment` 결제 승인 확장 착수.
