# Handoff — V8.0 Completed (2026-12-24)

## [완료된 기능]
- **V8.0 단일 포털 통합 · 마스터/관리자 작업자 정밀 추적 · 4단 배지 실시간 반영 핫픽스 완료:**
  1. **정식 권한자 전용 로그인 잠금 유지 & `Proposal.html` 리다이렉트 브릿지 통합** (`Proposal.html`, `Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs`):
     - 비로그인 공개 뷰(`?view=`) 미생성 유지, `PRO` 비공백 채널 팀원 및 타 채널 `운영자`(`adminPreview: true` 읽기 전용) 외 계정 `FORBIDDEN` 차단.
     - `Proposal.html`을 경량 리다이렉트 브릿지(`Proposal.html?fileId=<ID>` ➔ `location.replace('InterviewBot.html?edit=<ID>')`)로 교체하고, 백엔드/관제탑 신규 발급 링크 및 구글챗 알림 링크를 `InterviewBot.html?edit=<fileId>`로 통일.
  2. **`Proposal.html` 타임워프 여정 시뮬레이터의 `InterviewBot.html` (`#stage-self-edit`) 흡수 & 빈 사진 슬롯 마스킹** (`InterviewBot.html`, `LandingBuilder.html`, `engines/RagInterviewEngine.js`):
     - `#pe-top-control-bar` 3단 스위치(`🎬 체험 | 👀 보기 | ✏️ 수정`) 신설 및 `#pe-experience-pane`(밝은 실버 폰 목업, 5.0초 컬러 게이지 단계 카드, 가상 커서 + 수동 전환/`[▶ 자동시연]`, `🌙 하루가 지났습니다 · D+1 오전 09:00`/`🗓️ 지정일 정각` 타임워프, A↔B 맞춤 분기 1줄 스위치, 스와이프 `캐로셀`, 미친추 `[Ch+ 채널 추가]` ➔ `+1 구독` ➔ 익일 09:00 자동 재발송 3단 체험, 조종석 실물 미러 연동) 탑재.
     - `LandingBuilder.html` `embed-partner-preview` 모드에서 빈 사진 슬롯 제작자 플레이스홀더 숨김 및 브랜드 컬러 에디토리얼 비주얼 카드(`.pe-editorial-visual-mask`) 마스킹.
     - `가망고객` 진입 시 `🎬 체험` 기본 활성화 + `Starter(연 24만)`/`Pro(연 40만)` 요금제 선택 및 `이대로 고마워톡 시작 · 세팅 신청하기`(`confirm_proposal` ➔ `결제·세팅요청` + `HUMAN_QA_READY` 구글챗 발송) 연결; `Starter`/`PRO`/`운영자`는 `👀 보기` 기본 활성화 및 기존 Smart CTA 유지.
  3. **`👑 마스터` vs `↳ 관리자` 작업자(Actor) 정밀 귀속 & 관제탑·조종석·웹훅·캠페인함 즉시 식별** (`Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs`, `LandingBuilder.html`, `InterviewBot.html`, `engines/RagInterviewEngine.js`):
     - 5대 액션 실행자(`actorHistory`, `createdBy`, `lastModifiedBy`, `confirmedBy`) 구조화 기록, 유료 차감의 실행자 `본인 N` 정밀 귀속, 무료 수정·확정 참여 시 동일 PRO 채널 행 `사용횟수` 즉시 동기화(`1/10회 (본인 0 · 수정참여 1)` / `2/10회 (본인 1 · 수정참여 1)`).
     - 시트 `비고` 열 기존 수동 메모 보존 + `[작업: 최초 관리자 OOO → 수정 마스터 OOO(N건) → 확정 마스터 OOO]` 자동 요약, 돋보기 모달 `👥 채널 작업자 요약` 카드, 조종석 좌측 목록·QA 바·Diff 배너 역할 배지, 구글챗 `작업자: ... (최초 신청: ...)` 및 파트너 `#stage-hub`/`#stage-self-edit` 팀 작업자 바 반영.
  4. **4단 프로필 알약 배지(`profile.badges`) `수정 ➔ 보기(화면)` 실시간 반영 & 조종석 직접 클릭 편집 핫픽스** (`LandingBuilder.html`, `InterviewBot.html`, `engines/RagInterviewEngine.js`, `Backend_Proxy.gs`):
     - `extractPartnerProfileFromCampaignData`의 `/[대표님사장님]/g` 문자 훼손(`강사`→`강`) 및 원문 재추출 덮어쓰기 버그 제거, 3중 저장 경로(`tab1_landing.section4_trust.profile.badges`, `blocks_1000px[3].profile.badges`, `blocks_1000px[3].profile_badges`) 단일 진실 공급원 통일, 조종석 `.trust-profile-badge` `inline-block` 직접 클릭 편집 및 `CLOUD_SYNC_STATE` dirty 연동 수리, 조종석 버전 배지 `V8.0` 동기화.
- **회귀 테스트 전체 검증 완료:**
  - 신규 `tests/test_v80_unified_portal_and_actor_attribution.js` **39/39 PASS**
  - 전체 회귀 스위트(`test_v54` ~ `test_v80`) **23개 스위트 전원 PASS (0 FAIL)**
  - 정적 무결성: `.gs` 백틱 0건, 금지어 0건, 공개 파일 API 키 0건, 구형 Gemini 모델명 0건, 전 파일 V8 문법 통과.

## [다음 세션 체크리스트]
- [ ] GitHub `Push origin` 배포 (`Proposal.html`, `InterviewBot.html`, `LandingBuilder.html`, `engines/RagInterviewEngine.js`)
- [ ] Google Apps Script `Backend_Proxy.gs` 및 `Sheet_ControlTower_Magnifier.gs` 새 버전 배포 (`InterviewBot.html?edit=` 링크 통일, 작업자 정밀 귀속 및 `👥 채널 작업자 요약` 모달 반영)
- [ ] 실전 브라우저(모바일 + PC 조종석 + 구글 시트 관제탑)에서 `Proposal.html?fileId=` 리다이렉트, `🎬 체험` 시뮬레이터, `브랜딩포유` 작업자 표시, 4단 알약 배지 수정·보기 실시간 반영 최종 육안 검수
