# Handoff — V10.5-3 Fast Idempotent Submit, Tiered 4-Slot Visual Upload & Zero-Byte-Locked Cockpit Mapping Completed (2026-12-26)

## [완료된 기능]
- **고마워톡 V10.5-3 최종 마무리 시공 완료 (3개 파일 0바이트 무변경 잠금: `Sheet_ControlTower_Magnifier.gs`·`Proposal.html` vs `ea1c976` 0B, `LandingBuilder.html` vs `0236f05` 0B · `Backend_Proxy.gs` 백틱 0건 · 완성본 미러 뷰 `#stage-self-edit`/`?p=<fileId>&review=1` 무변형 · 금지어/호칭 금지어/공개 API 키 0건 · `gemini-3.8-flash` 유지):**
  1. **제출 92% 장기 대기 & 1회 실패 근본 해결 (`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Backend_Proxy.gs`):**
     - **무블로킹 초고속 제출 (`prebuildSubmissionSeedPayload`):** `#stage-blueprint`·`#ib-kakao-channel-link-gate`·유료 Step 5 진입 시 결정론적 `admin_5tabs` + 레거시 호환 시드 페이로드를 백그라운드 선조립하고, 제출 클릭 시 동기 `TOSS.callAI` 호출을 **0건**으로 차단하여 즉시 `TOSS.submitCampaign` 전송.
     - **Apps Script 사전 워밍업 (`TOSS.warmupProxy`):** 설계도·채널 게이트·유료 Step 5 진입 시 비차단 `get_daily_slot_status` 핑으로 콜드스타트 제거.
     - **35초 타임아웃 + `clientDraftId` 멱등 자동 1회 재시도(Silent Auto-Retry):** 일시적 타임아웃/네트워크/5xx/파싱/`SERVER_BUSY` 오류 시 `1200ms` 대기 후 동일 `clientDraftId`로 자동 1회 재시도(`● 서버 응답 지연으로 안전 재전송 중...` 표시). `Backend_Proxy.gs` `handleSubmitCampaign_`은 당일 동일 `clientDraftId` 행 존재 시 중복 행 생성 및 무료 슬롯 중복 차감 없이 기존 `fileId` 행을 안전 갱신·반환.
     - **자연스러운 진행률 감속 곡선 & 정직한 상태 문구:** `15% → 45% → 72% → 86% → 95% → 완료 즉시 100%` 감속 곡선 및 실제 단계 체크리스트(`✓ 인터뷰 전략 설계 데이터 패키징` / `● 파트너 관제탑 등록 및 전담 전문가 알림 전송`) 적용.
  2. **유료 고객 시선 (`👑 유료회원 화면` & 연동 완료 멤버십) — 독립 `🖼️ 5/5 · 신청페이지·메시지용 로고·사진` 포커스 카드 (`InterviewBot.html`):**
     - `isPaidMemberVisualStepFlow()` 활성 시 상단 진행 바 5단계(`1. 목표 상품 → 2. 신청페이지 → 3. 신청폼 → 4. 카톡 시리즈 → 5. 로고·사진`) 표시 및 Step 4 완료 시 풀폭 포커스 카드 `#ib-focus-step5-visuals`(`scrollTop = 0`) 오픈.
     - 일상어 4슬롯(`🏷️ 브랜드 로고`, `🌟 대표 표지 사진`, `📸 현장·사례 사진`, `👤 대표자·담당자 사진`, `1단/3단/4단` 내부 용어 0건), Canvas 자동 경량 압축(`compressVisualSlotImage`: 로고 `<= 600px` PNG, 사진 `<= 1200px` JPEG `0.82`, 슬롯당 `<= 300KB`), 이전 캠페인 로고·프로필 1클릭 불러오기(`#btn-reuse-prev-visual-assets`), 하단 2종 제출 액션(`#btn-submit-paid-fasttrack` / `#btn-skip-photos-paid-fasttrack`) 완성.
  3. **가망 고객 시선 (`👀 가망고객 화면` 기본) — 응모 완료 직후 & 허브에서 로고·사진 추가 등록 (`fileId` 동일 캠페인 병합) (`InterviewBot.html`, `Backend_Proxy.gs`):**
     - 응모 전 사진 허들 제로 유지, 접수 완료 화면(`#ib-expert-handoff-complete`, `390×780` 원스크린 `bottom <= 780px` 유지)에 `#ib-post-submit-visual-card` & `#btn-open-post-submit-visual-modal` 배치.
     - 공용 모달(`#ib-visual-asset-uploader-modal`) 저장 시 `Backend_Proxy.gs` `mergeVisualAssetsIntoCampaignJsonServer_`가 **동일 `fileId`** 드라이브 JSON과 시트 행에 병합 반영(신규 행 0건 · 일일 무료 슬롯 추가 차감 0건 · 배지 `✓ 로고·사진 N장 전달 완료`).
     - 허브 목록(`#hub-card-list`) 접수 캠페인 카드에 `.btn-hub-manage-visuals`(`📸 로고·사진 등록` / `📸 로고·사진 변경 (N)`) 버튼 제공 및 비로그인 가망고객 로컬 허브 폴백 보존.
  4. **조종석 (`LandingBuilder.html` 0바이트 무변경) 시각 슬롯 정밀 매핑 (`engines/RagInterviewEngine.js`, `InterviewBot.html`):**
     - `CONSULT.applyVisualAssetsToMasterPayload`로 `brand_logo` ➔ `brand.logo_url`·`brand_assets.logo_base64`·`admin_tab1_basic.brand_logo_url`·`campaign_core_context.brand_logo_url`·`pro_logo_header` 참조 필드 매핑, `hero_cover`·`field_case`·`profile_photo` ➔ `must_use`·`tabs_5_drafts.tab1_landing.must_use_images`·`admin_tab2_content`·`tab1_landing`(1단 히어로·3단 현장/사례·4단 `profile_card`) 정밀 매핑 및 헤드리스 크롬 `LandingBuilder.html` 실측 로드 검증 완료.
  5. **정식 배지(`v10.5`) · 테스트 · 문서 동기화 (전 47개 스위트 47 PASS / 0 FAIL):**
     - `InterviewBot.html` 미니 배지 `v10.5`, 엔진 로드 쿼리 `engines/RagInterviewEngine.js?v=10.5.3` 갱신, `PRD.md` Section 90 동기화.
     - 신규 `tests/test_v105_3_fast_idempotent_submit_and_tiered_visual_upload.js` **26/26 PASS** + `test_v54`~`test_v105_3` 전 **47개 스위트 47 PASS / 0 FAIL** 달성.

## [다음 세션 체크리스트]
- [ ] **Apps Script `Backend_Proxy.gs` 배포 업데이트 & GitHub `Push origin` 배포:** `Backend_Proxy.gs`의 `clientDraftId` 멱등성 가드 및 기존 `fileId` 비주얼 병합 로직을 실서버 Apps Script 웹앱 새 버전으로 배포하고, GitHub Pages 반영 후 실서버 모바일(`390×780`)·PC(`1280×800`)에서 가망고객/유료회원 양쪽 제출 속도(무블로킹)·로고/사진 4슬롯 업로드·조종석 자동 로드 최종 스모크 검수.
- [ ] **차기 로드맵 착수 (`PRD.md` Section 87):** 레거시 파트너센터 폐지 및 `InterviewBot.html` 원스톱 온보딩 통합(NICE 본인인증 일원화, 전용 URL 슬러그 실시간 등록, 토스페이먼츠 실결제·정기구독 일원화).
