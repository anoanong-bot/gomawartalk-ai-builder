# 🤝 다음 세션 인수인계서 (`HANDOFF_NEXT_SESSION.md`)

- **최종 갱신일시:** 2026-12-12 (KST · **V7.4 최종 UX 완결판 마감 완료 (`7bf5beb` 직결 후속): ① 신청페이지 스마트폰 목업 프레임(`#gmt-phone-frame` 6px 다크 베젤·`9:41` 상태바) & 5단 하단 `0px` 무여백 도킹(`#pe-gmt-preview-bar-wrap`/`#pe-gmt-phone-chin` 28px 라운드·홈 바·10px `#EEF2F6` 분리 쿠션, 메모창 기기 외부 분리) + ② `'클릭'` 터치 파동 브릿지(`#gmt-click-bridge`) + ③ 무설명 직관 수정 UX 3종(하단 2버튼 `✎ 문구·사진 수정`/`이대로 세팅 요청`, 탭1~5 섹션별 `✎ 수정` 직결 점프, 상단 `화면 보기 | ✎ 직접 수정`) + ④ 중앙 카카오 로그인 스타일 체험 모달(`#pe-kakao-preview-modal` → `tab2` 직행) + `.gs` 0바이트 무변경 & `V7.4` 배지 동기화**)
- **기준 버전:** Master PRD V7.4 / `InterviewBot.html` V7.4 / `LandingBuilder.html` V7.4 / `Backend_Proxy.gs` V7.2 (0바이트 무변경) / `Sheet_ControlTower_Magnifier.gs` V7.2 (0바이트 무변경) / `engines/RagInterviewEngine.js` V6.4 / `engines/ImageCapturer.js` V5.2.5 / `Proposal.html` V4.6 / `assets/gomawar-hand-only.png` V4.4.2 / `data/GomawartalkManual.js` V4.2
- **본체 프로젝트 완공 목표일:** **2026년 11월 30일(월)** *(개발 팀장님 본체 어드민 내 구글 폼·시트 연동 마감일 **12월 7일**과 별도 구분)*
- **핵심 워크스페이스:** `c:\gomawartalk-ai-builder`
- **실서버 배포 URL:** `https://anoanong-bot.github.io/gomawartalk-ai-builder/`
- **코드 검증 상태:** 전 수정 파일(`LandingBuilder.html`, `InterviewBot.html`, `tests/test_v74_phone_mockup_docking_and_zero_guide_ux.js` 및 `test_v54`~`test_v73` 정합화) 보안(`.gs` 0바이트 무변경·백틱 0건, 비밀키 0건, 금지어 0건, 구형 모델 0건) 통과 · **`tests/test_v74_phone_mockup_docking_and_zero_guide_ux.js`(35/35 PASS)** 및 `test_v54`~`test_v74` 전 20대 현행 스위트 **100% PASS · 0 FAIL**

---

## 1. 오늘(2026-11-25) 완료된 전체 마일스톤

1. **Phase V2.3-1 — `Backend_Proxy.gs` & 구글 시트 통합 관제탑 구축 *(완료)*:**
   - `setupV23ControlTowerSheet()` 15컬럼 통합 관제탑 시트(`파트너캠페인관제탑`)·상단 모바일 리모컨(1~3행)·드롭다운(`등급`, `세팅확정상태`) 자동 초기화
   - `verifyUserAndQuota`: 카카오싱크 검증, 시트 자동 기록, 등급별 서버단 횟수 강제 카운트(가망고객 누적 2회 / Starter 월 2회 / Pro 월 10회, `YYYY-MM` 월초 자동 리셋)
   - `doGet(action=load_proposal)`(PII 제거), `doGet(action=list_paid)`(`paidOnly=1` 호환, 유료 등급 전용 필터), `doPost(action=confirm_proposal)`(`결제·세팅요청` + 1회 수정메모 + Google Chat `HUMAN_QA_READY` 즉시 알림 + 3회 연속 오류 `CIRCUIT_BREAKER` 로그)
2. **Phase V2.3-2 — `InterviewBot.html` & `engines/RagInterviewEngine.js` *(완료)*:**
   - 카카오싱크 OAuth `?code=` 콜백 자동 감지 & 상단 등급·잔여 횟수 배지(`🎯 무료 체험` / `⭐ Starter` / `👑 Pro`) + 잔여 `0`회 한도 초과 차단 게이트
   - `skip_image_gen: true` 텍스트 5대 탭 전용 생성(이미지 생성 비용 0원) + 등급별 듀얼 트랙 완료 화면 분기
3. **Phase V2.3-4 — `LandingBuilder.html` 유료 전용 필터링 & 수정메모 포스트잇 *(완료)*:**
   - `doGet(action=list_paid&paidOnly=1)` 유료 등급(`Starter`/`Pro`) 전용 필터링 + 상단 `[🚩 95:5 검수 요약 & 고객 1회 수정메모 포스트잇]` 배너 탑재
   - 텍스트 전용 JSON 무오류 로드 + 원클릭 `[🎨 AI 실사 이미지 자동 채우기]` 연결 + 로컬 E2E 브릿지 완결 (V2.2 조종석 코어 100% 보존)
4. **GitHub Pages 실서버 배포 & 카카오 디벨로퍼스·카카오싱크 실전 정렬 *(완료)*:**
   - `https://anoanong-bot.github.io/gomawartalk-ai-builder/` 실서버 배포 완료 및 프론트엔드 GAS 웹 앱 URL·카카오 JS 키 연결, GAS 스크립트 속성 3종(`PROPOSAL_URL`, `BUILDER_URL`, `KAKAO_REDIRECT_URI`) 실서버 반영 완료
   - 카카오 디벨로퍼스 JS SDK Web 도메인·Redirect URI 등록 완료(`starplatform.co.kr` 미사용 레거시 2건 정리)
   - 기존 가입자 재동의 방지 및 `KOE205` 해결을 위해 `account_email` 완전 제거, 활성 필수 동의 5종(`profile_nickname,profile_image,name,phone_number,plusfriends`) 100% 일치화
   - REST API 호출 허용 IP(`220.88.183.131`, `210.95.241.214`) 등록 완료
5. **모바일 인터랙티브 제안서 `Proposal.html` V2.4 최종 고도화 *(완료)*:**
   - **설명 제로 · 고마워톡 순정 신청폼 모달 UI (Step 2):** 흰 모달, `✕`, 굵은 타이틀·안내, 빨간 `* 표시는 필수 질문임`, 구분선, 순수 원형 라디오(`#태그`/`@시트` 문구 배제), 약관 동의 박스(`☑ 모두 동의` / `☑ [필수] 개인정보 수집 및 이용동의 >`), 2열 `취소`/`#9945FF 제출하기` 버튼
   - **플라잉 꼬리표 스탬프 & 컬러 동기화:** Step 2~5 상단 다크 캡슐 고객 상태 바(`👤 체험고객 김민지 님`) + 설문 선택 시 고유 컬러 꼬리표(`🏷️ #꼬리표명`) 비행 부착 애니메이션 + Step 3·4·5 카톡 말풍선 동일 컬러 `🏷️ 맞춤 반영` 하이라이트 + Step 4 전체 설문 꼬리표 칩 0.2초 모핑 즉시 비교
   - **모드 버튼 제거 & 손가락 코치마크(`👆` + 동심원 파동):** `[▶ 자동 시연 / ⏸ 일시정지]` 버튼 제거(스텝 바 우측 아이콘형 `↻`만 유지), 실제 타겟 위 깜빡이는 `👆` 코치마크 스마트 하이브리드 유도(미조작 시 자동 진행 ➔ 터치 즉시 타이머 해제 후 다음 타겟 가이드만 유지)
   - **가드레일 100% 보존:** `?fileId=...` 드라이브 JSON 조회·`?demo=1` 폴백, 하단 `세팅 확정 신청하기` 폼(`confirm_proposal`, 14개 DOM ID, `EDIT_ONCE` 메모, 잠금 배너, `gmt_proposal_confirm` 브릿지), V2.7 실존 기능만 탑재
6. **STEP 3 Q1~Q5 세부 업종 100% 전용 예시 동적 생성 & GAS Gemini 프록시 안정화 *(완료)*:**
   - `InterviewBot.html` & `engines/RagInterviewEngine.js`: STEP 2 흐름 선택 시 `Consult.generateConsultExamplesBatch()`로 Q1~Q5 15개 맞춤 예시를 1회 JSON 프리패치, STEP 3 진입·질문 점프·다음 문항 전환 전체에 타 업종 혼입 0% 보장(로컬 키 없는 환경에서도 `Backend_Proxy.gs` 자동 라우팅)
   - `Backend_Proxy.gs`: `fetchAvailableGeminiModels_()` 비텍스트 모델(`image|vision|audio|tts|live|nano` 등) 제외 + `callGemini_()` 최대 4후보 순차 폴백 + `CacheService` 10분 활성 모델 캐시 + thinking 파트(`!p.thought`) 필터링 + `responseMimeType` 지원
   - `data/GomawartalkManual.js`: `subDomainPacks`에 `church_gathering` / `association_org` / `hobby_club` 3종 완전 분리 (`기독교 집회`·`협회`·`독서/러닝 모임` 폴백 혼입 원천 차단)
7. **자유 입력문 스마트 정제 · 정치/선거 도메인 가드레일 & 모바일 실서버 GAS 빈 응답 근본 해결 *(2026-11-26 완료)*:**
   - `engines/RagInterviewEngine.js` & `InterviewBot.html`: `sanitizeSubIndustryLabel()`(구어체 어미·목표 구절 제거 → 12자 이내 명사 라벨 + `extractedGoal` 분리), 구어체 원문 접두사 결합(`other` 섹터 `sub + ' ' + title`) 완전 제거, AI `{cleanIndustryLabel, extractedGoal, flows}` 파싱 및 STEP 3 Q1 목표 초안 칩 연동
   - `data/GomawartalkManual.js`: `politics_public` 도메인 전용 6대 카톡 흐름(① 지역구·관심 현안별 맞춤 공약 분기형 ② 개소식·출판기념회·간담회 리마인드형 ③ 주간 현장 행보·유튜브 쇼츠 연재형 ④ 시민 정책 제안·우리 동네 민원 접수형 ⑤ 자원봉사·서포터즈 참여 안내형 ⑥ 주요 의정활동·팩트체크 알림형) + 공직선거법 상업 금기어 차단(`cleanPoliticsText`, `전통시장`/`여성의원` 오탐 제외)
   - `Backend_Proxy.gs` (`V2.4-1`): 실서버 `{"ok":true,"reply":""}` 빈 응답 원인(Flash 모델 기본 thinking 토큰 출력 고갈 + 구버전 `parts[0]` 단일 추출) 규명 및 `thinkingConfig: { thinkingBudget: 0 }` 기본 적용 + `maxOutputTokens: 4096` 상향으로 응답 속도 단축 및 JSON 성공률 100% 확보
8. **V2.5 채널톡형 플로팅 위젯 & 모선(Mother-Hub) 3대 외부 플랫폼 소켓 완성 *(2026-11-26 완료)*:**
   - **우측 하단 플로팅 위젯 (`InterviewBot.html` & `Proposal.html`):** 하단 고정 CTA와 비충돌 위치(`bottom: calc(88px + env(safe-area-inset-bottom, 0px)); z-index: 950;`), 2-Tab 바텀시트(`💬 무엇이든 물어보기` / `🚨 1초 화면·문구 제보`) 탑재. `InterviewBot.html` STEP 3 기존 인라인 `#btn-open-qa` 제거 + AI 답변 `[📌 이 내용을 이번 설계에 반영]` 토글 ➔ STEP 5 칩·프롬프트·`pinned_consult_notes` 직결. `Proposal.html` `[✏️ 1회 수정 메모에 담기]` ➔ 하단 14개 확정 폼 DOM ID 무손실 보존 상태로 `EDIT_ONCE` 전환 및 `#confirm-memo-input` 자동 입력.
   - **블랙박스 1초 제보 배관 (`Backend_Proxy.gs` `V2.5-0`):** `action: "report_issue"` 추가. `파트너제보함` 시트 탭 9컬럼 자동 생성·기록 + 사유 1·2(AI 문구 불일치·버튼/화면 오류) 시 `[🚨파트너 현장 제보 도착]` 구글 챗 즉시 푸시(`try-catch`, 백틱 0건).
   - **모선 3대 외부 플랫폼 소켓 (`RagInterviewEngine.js` / `Backend_Proxy.gs` / `LandingBuilder.html`):**
     - Campaign JSON 최상위 슬롯 3종(`source_platform: "NATIVE"`, `credit_balance: null`, `external_mapping: null`) 기본 직렬화 및 레거시 JSON 자동 `"NATIVE"` 폴백.
     - `파트너캠페인관제탑` 시트 A~O 15컬럼·수식·드롭다운 무손실 유지 + 우측 P~R 3컬럼(`연동플랫폼`, `잔여크레딧`, `외부매핑상태`) 자동 확장(`ensureControlExtraColumns_`).
     - `LandingBuilder.html` 외부 플랫폼 어댑터 가드(`source_platform !== "NATIVE"` 시 상단 전용 배너 + 탭 4 자동 활성화, `"NATIVE"` 시 기존 5대 탭 100% 동일).
   - **Part 4 — `InterviewBot.html` 50대+ 시니어 친화 빅폰트 · 텍스트 대청소 · 전면 블러 로딩 전환 개편:**
     - **전면 블러 로딩 오버레이 (`#global-loading-overlay`, `blur(8px)`, `z-index: 2000`):** 카카오 로그인·인증 확인, STEP 1→2 흐름 생성, STEP 2→3 Q1~Q5 준비, STEP 5 제안서 생성 등 모든 전환 구간에서 뒷화면 터치를 잠그고 대형 스피너 + `21px` 제목 + `10px` 실시간 게이지 바(`0%→92%→100%`) 표시 후 완전 준비 시점에만 해제.
     - **상단 1줄 슬림 헤더 & 첫 화면 인트로 개편:** `텍스트 5대 탭 무료 설계` 내부 용어 및 중복 배지·영어 `STEP N/5` 제거, `[← 이전]` | 정제 업종명(`16px`) | `[처음부터]` + 한글 대형 위치(`질문 1 / 5` 등) + `8px` 진행 바 압축, 첫 화면 `'AI'` 표현 제거(`💬 고마워톡 맞춤 캠페인 설계`) 및 `60px`/`19.5px` 카카오 버튼 확대.
     - **50대+ 빅폰트 & 군더더기 해설 제거:** 질문 `22px`, 흐름 제목 `19.5px`(태그 2개 단순화), 예시 카드 `17.5px` + `[이 내용 채우기]` 버튼(`15.5px`), 입력창 `18px`, 하단 CTA `60px`/`19px` 확대 및 `#q-usage-hint` 기획자 해설 비노출 처리.
9. **V2.5-1 관제탑 1인 1행 무결성 · 위젯 로그인 노출 제어 · 24시간 검토 땡큐 페이지 · STEP 5 제출 4중 방어선 *(2026-11-26 완료)*:**
   - **Git 충돌 무손실 정렬:** 로컬 Part 1~4 코드 100% 보존 상태로 `origin/master` 분기 병합 완료(충돌 마커 0건, 이후 `--amend` 금지 및 일반 신규 커밋 원칙 적용).
   - **`Backend_Proxy.gs` 1인 1행 Strict Upsert & 아카이빙:** `파트너캠페인관제탑`에서 `kakao_user_id`(보조: `01000000000` 제외 유효 전화번호) 기준 무조건 1인 1행 제자리 업데이트(관리자 지정 `F열 등급` 절대 초기화 금지), 회차별 제안서·JSON 링크는 12컬럼 보조 탭 `캠페인접수이력`에 건별 기록(`confirm_proposal`·`load_proposal` 양쪽 탭 완벽 지원), `deduplicateControlTowerRows_()`로 기존 중복 행 자동 병합 정리(최고 등급·실제 횟수·통합 로그, GAS 백틱 0건).
   - **`InterviewBot.html` 플로팅 위젯 로그인 연동:** 로그인 전 첫 화면·한도 차단 화면·전면 블러 로딩 중에는 `#flt-launcher`/`#flt-sheet-backdrop`을 `display: none !important`로 완전 숨김, 로그인 완료 후 본 컨설팅(STEP 1~5·땡큐 페이지)에서만 노출(`syncFloatingWidgetVisibility()`).
   - **`InterviewBot.html` 24시간 전문가 검토 땡큐 페이지:** 고객 완료 화면에서 `[제안서 바로 보기]` 및 `Proposal.html` 링크 100% 제거(어드민 시트/드라이브/구글챗 배관은 유지), 첫 화면 3번 요약 `전문가 검토 후 24시간 내 카톡 발송` 교체, 3단계 로딩 연출 ➔ 3단계 시각 프로세스 바(2단계 펄스 강조) + `18.5px` 발송 안내 + `[처음 화면으로 돌아가기]` 버튼 완성.
   - **`InterviewBot.html` STEP 5 제출 4중 방어선:** 요약 완료 전 버튼 잠금(`ST.isSummaryLoading`), 중복 실행 차단 & `ST.summaryPromise` 직렬 대기(`ST.isSubmitting`/`ST.isSubmitted`), 시퀀스 번호(`ST.genSeq`) 기반 지연 콜백 덮어쓰기 차단, 통신 오류 시 로딩 해제 및 `'🔄 다시 제출하기'` 100% 복구.
10. **V2.5-2 모바일 실서버 UI 깨짐 · 상호명 필수 입력 · 플로팅 런처 보정 *(2026-11-26 완료, `Backend_Proxy.gs` 변경 없음)*:**
   - **2단계 흐름 카드 제목 세로 꺾임 해결 (`InterviewBot.html`):** 배지 문구를 `🔥 인기 1순위 · 가장 많이 선택`으로 간결화하고 `.flow-eyebrow` 상단 줄로 분리해 아래 카드 제목(`19.5px`)이 가로 폭 100% 사용.
   - **4단계 상호명·브랜드명 직접 입력칸 신설 & `'OOO 대표님'` 폴백 제거 (`InterviewBot.html`, `RagInterviewEngine.js`, `Proposal.html`, `LandingBuilder.html`):** 4단계 최상단 1번 항목(`#brand-name-input`, `18px`, 필수 가드·텍스트 로고 실시간 미리보기, 기존 1~3번 ➔ 2~4번) 신설 및 `meta.brand_name`·`partner_info.channel_name`·`tab1_basic_settings.channel_name`·`Proposal.html` 채널명 최우선 바인딩.
   - **단계 전환 상단 잘림 & 플로팅 런처 간섭 보정 (`InterviewBot.html`):** `goStage()` 즉시 `window.scrollTo(0, 0)` + `padding-top: 26px`, 플로팅 런처 `bottom: calc(124px + env(safe-area-inset-bottom, 0px))` 및 `질문·오류제보` 캡슐 3.5초 후·스크롤 시 자동 접힘.
11. **V2.6 구글 챗 즉시 알림 복구 · 플래그십 슬림 목업 · 순정 카톡 100% 복원 · 동적 발송 주기 & 월간 인터뷰 영상 시뮬레이터 *(2026-11-26 완료)*:**
   - **`Backend_Proxy.gs` (`V2.6-0`):** `handleSubmitCampaign_`(`save_intake` / `submit_campaign`) 시 등급 필터 없이 **전 등급(가망고객 포함) 즉시 `🔔 [신규 인터뷰 접수 — 24시간 내 제안서 검토·발송 대기]` 구글 챗 발송** 복구. 4종 알림 헤더 명확 구분, `getGoogleChatWebhookUrl_()` 다중 속성명(`GOOGLE_CHAT_WEBHOOK_URL` / `GCHAT_WEBHOOK_URL` / `CHAT_WEBHOOK_URL`) 지원, 미등록 시 시트 `O열 로그` 경고 기록, `doGet(action=ping)` `webhookConfigured` 불리언 진단 및 Apps Script 에디터 원클릭 `testGoogleChatWebhook()` 진단 함수 추가(백틱 0건).
   - **`Proposal.html` 플래그십 슬림 목업 & 100% 순정 카카오톡 복원:** 외곽 `332px` 슬림 고정폭(`border-radius: 44px`, 다크 티타늄 메탈릭 더블 베젤 · Dynamic Island · SVG 상태바 · Home Indicator, 내부 `598px` 세로 비율) 적용. 폰 화면 내부에서 상단 고객 태그 바·플라잉 태그·`맞춤 반영` 하이라이트·채팅방 내 조작 버튼 100% 제거, 순정 카톡 헤더·한국어 전체 날짜 캡슐·순정 말풍선·하단 `메시지 입력` 바(`.kk-input-bar`) 100% 복원.
   - **`Proposal.html` 외부 리모컨 · 외부 내비 · 독립 부가 기능 섹션 분리:** 폰 위 `[🎛️ 시뮬레이터 체험 리모컨]`(Step 1 방문자 전환 / Steps 3~5 고객 설문 자연어 버튼 `#ext-branch-pills`, `#태그` 코드 제거), 폰 아래 `[◀ 이전 장면]` / `[다음 발송 장면 보기 ▶]`(손가락 코치마크는 폰 내부 신청/설문 또는 외부 다음 버튼만 지목), 독립 섹션 `#sec-extra-features`(① 미친추 2회 자동 구제 다이어그램 ② 공용 vs Pro 내 로고 알림톡 좌우 비교 + Pro 확정 이동) 분리. 기존 14개 확정 폼 DOM ID 100% 보존.
   - **동적 발송 주기 & 16:9 유튜브 영상 카드 (`engines/RagInterviewEngine.js` & `Proposal.html`):** `+1일/+3일` 하드코딩 폐지, `MONTHLY`(`+1개월 뒤`/`+2개월 뒤`)·`WEEKLY`·`EVENT`·`SHORT` 4대 주기를 스텝 바·타임워프·카톡 날짜 캡슐·타임라인 카드에 동적 반영. 영상·유튜브·월간 인터뷰 캠페인 감지 시 Step 1 16:9 영상 프리뷰 및 Steps 4·5 16:9 유튜브 썸네일 카드 + `[▶ 유튜브에서 영상 바로 보기]` 버튼 자동 렌더링.
12. **V2.7 인터뷰봇 「5단 오픈 코스 UI + 간격/날짜 스마트 선택기 + AI 자동 토스」 및 `Proposal.html` 정각 예약 연동 *(2026-11-26 완료)*:**
    - **고마워톡 실제 5대 탭 1:1 매칭 질문 재설계 (`InterviewBot.html`, `engines/RagInterviewEngine.js`, `data/GomawartalkManual.js`):** Q1(`① 신청화면`: 대상+핵심 안내·혜택 통합) ➔ Q2(`② 신청질문`: 객관식 질문 + 원터치 패스 칩 `[⏭️ 추가 질문 없이 이름·연락처만 간단히 받기]`) ➔ Q3(`③ 첫카톡`: 1초 환영·접수확인 알림톡) ➔ Q4(`④ 며칠뒤 자동`: 일상 비유 배지 + 간격 프리셋 4종 `1일·3일` / `7일` / `30일` / `건너뛰기`) ➔ Q5(`⑤ 날짜지정`: 일상 비유 배지 + 3대 선택 카드 `1회 예약`/`매월·매주 정기`/`건너뛰기` + `18px` 고대비 달력·시각 픽커). 전 7대 분야 + 6대 세부 업종 팩 정적 폴백 15예시·AI 생성 프롬프트 100% 동기화.
    - **토스식 오픈 캔버스 · 5단 한글 코스 바 · 예고편 버튼 (`InterviewBot.html`):** STEP 3 상단에 추가 면적 소모 없이 **`[① 신청화면] ─ [② 신청질문] ─ [③ 첫카톡] ─ [④ 며칠뒤 자동] ─ [⑤ 날짜지정]`** 5단 한글 코스 바(`✓`/`●`/자유 점프) 탑재, 화이트 오픈 캔버스 + 입력창 상단 우선(Input-First) + 하단 예시 3종(`👇 막막하시면 예시를 눌러 바로 채워보세요`) + 예고편 CTA 버튼(`다음: ② 신청 질문 고르기 →` … `완료 · 브랜드 스타일 입력하기 →`) 구현.
    - **스마트 자동 토스(Auto-Toss) 엔진 (`RagInterviewEngine.js` & `InterviewBot.html`):** Q1~Q3 입력에서 미래 날짜·시각(`"12월 24일 오전 9시 30분..."`), 정기 날짜(`"매달 1일..."`), 간격(`"3일 간격..."`)을 `Consult.autoTossScheduleHints()`로 자동 감지해 Q4/Q5 픽커·초안을 미리 세팅하고 도착 시 안내 배지 노출(사용자 직접 수정 문항은 덮어쓰지 않음).
    - **`Proposal.html` 정각 날짜·시각 100% 동기화:** `meta.schedule_config`(`interval_config`, `date_reservation`) 및 `tab4_interval_messages`·`tab5_date_messages` 저장·연동. Q5 `ONCE`(`2026-12-24 09:30`) / `RECURRING`(`매월 1일 오전 10:00`) 설정 시 스텝 바 라벨(`12/24(목) 09:30 예약` / `매월 1일 10:00`), 타임워프(`🗓️ 지정하신 2026년 12월 24일 오전 9:30 정각 동시 발송`), 순정 카톡 날짜 캡슐(`2026년 12월 24일 목요일`), 말풍선 우측 하단 시각(`오전 9:30`) 100% 일치 렌더링(Q4 건너뛰기+Q5 지정 시 4스텝 직결 지원). 5종 테스트 스위트 전원 PASS.
13. **V2.8 통합 개편 — 고마워톡 실제 기능·카카오 심사 규정·시니어 친화 UI 100% 정렬 *(2026-11-26 완료)*:**
    - **인터뷰봇 4대 교정 (`InterviewBot.html`, `engines/RagInterviewEngine.js`, `data/GomawartalkManual.js`, `data/AlimtalkTemplates.js`, `data/IndustryPresets.js`):**
      - ① 생동감 있는 모션 로딩 모달(`.loading-motion-stage`) + 윗줄 `「상호명 또는 업종명」` 컬러 캡슐 배지(`#loading-subject-badge`)와 아랫줄 `맞춤 카톡 흐름을 설계하고 있어요` 줄 분리.
      - ② 카카오 야간 발송 제한 정확 교정(`20:30` 전면 제거 ➔ `20:00 ~ 08:00`, 정보성 알림톡 24시간 허용) + 입력 자동 분류 배지(`③ 첫카톡`: 24시간 정보성 알림톡 고정, `④ 며칠뒤 자동`·`⑤ 날짜지정`: 정보성 알림톡 비차단 vs 홍보·소식 카톡 `20:00~07:59` 선택 시에만 전용 대안 카드·원클릭 시각 보정).
      - ③ 알림톡 본문 내 `'채널 추가 유도 문구'` 전수 삭제 및 `stripAlimtalkChannelAddSolicitation` 후처리·AI 프롬프트 차단(카카오 심사 규정 엄수).
      - ④ `⑤ 날짜지정` 미지원 `매월/매주 반복`(`RECURRING`) 전면 삭제 + 기본 1개 `📅 1차 발송 날짜·시각 선택` 카드·`[+ 발송 날짜 하나 더 추가하기]`(초기 최대 3개 슬롯)·건너뛰기·무제한 추가 안심 배지(`#q5-unlimited-notice`) 구현(정기 연재 표현은 `④ 며칠뒤 자동`으로 자동 토스).
    - **제안서 5대 개편 & 관제탑 등급 실시간 연동 (`Proposal.html`, `Backend_Proxy.gs` `V2.8-0`):**
      - ① 밝은 실버·플래티넘 메탈릭 폰 목업(`332px` 슬림 유지) 적용 및 Step 1 `[처음/이미 신청한 고객]` 투머치 토글 완전 삭제.
      - ② 실제 카카오톡 알림톡 UI 100% 재현(노란 `알림톡 도착` 바 + 우상단 원형 `kakao` 배지 + 미친추 시스템 회색 안내 + 최상단 노란 `[Ch+ 채널 추가]` 버튼; 공용 감사 일러스트 배너+1버튼 vs Pro 브랜드 로고 락업 배너+전용 다중 버튼 2~3개).
      - ③ 설문 분기 체감도 극대화: 기계적 반복 문구 퇴출, 보기(A/B/C)별 구체적으로 달라지는 제목·`▶ 맞춤 안내`·버튼 + 상단 리모컨(`🎯 신청폼 선택에 따라 도착하는 카톡이 달라집니다` + 1줄 요약 배지) + 말풍선 포커스 전환 애니메이션.
      - ④ 하단 `#sec-extra-features` 제거로 산만함 해소, 시뮬레이터 `[🛡️ 미친추 고객이면 어떻게 되나요? (자동 구제 체험)]` 폰 내부 3단계 시연 신설, Q&A 상단 칩에 `👑 공용 알림톡 vs Pro 내 로고 맞춤 알림톡 차이`·`문자·일반 카톡과 무엇이 다른가요?` 및 시각적 미니 비교 카드 통합.
      - ⑤ `Backend_Proxy.gs` `handleLoadProposal_` 실시간 `F열 등급`(`liveTier`) 최우선 반환(이전 회차 `fileId` 포함) + `Proposal.html` 14개 DOM ID 보존 3단 분기(`가망고객` 요금 선택 / `Starter` 가입비 숨김+Pro 1줄 업그레이드 토글 / `Pro` 가격·결제·업그레이드 0%+Pro 맞춤 알림톡 자동 적용+전용 2버튼). 5종 테스트 스위트 전원 PASS(144/144 포함).
14. **V2.8.2 원포인트 맞춤 분기 & 용어·레이아웃 정돈 패치 *(2026-11-26 완료)*:**
    - **「단 1개 핵심 회차 × 2종 진짜 맞춤 원고」 (`engines/RagInterviewEngine.js` · `LandingBuilder.html`):**
      - `applyOnePointSpotlightBranch()`로 캠페인당 정확히 단 1개 핵심 단계(기본 `④ 간격발송 2회차`, ④ 미사용 시 `⑤ 날짜발송` 또는 `③ 첫카톡` 1곳)에만 `has_spotlight_branch: true` + `branch_pair: [원고A, 원고B]` 생성, 나머지 모든 회차는 `has_spotlight_branch: false` 공통 단일 원고 1개로 정리(Q2 설문 생략 시 0곳).
      - `[예]`/`[모름]`/`선택하신 「...」 기준에 맞춰`/`신청자 전용 가이드`/`집중 완성 로드맵` 기계식 단어 치환 100% 폐기(`isMechanicalBranchCopy` 가드 + `buildSpotlightBranchPair` 도메인·눈높이별 대비 원고 생성 + AI 프롬프트 강화).
      - `LandingBuilder.html` 조종석에서 공통 회차는 `💬 공통 단일 원고` + `[📋 복사]` 1개, 원포인트 분기 1개 회차에는 **`1순위 [태그: 선택지A] 맞춤 원고 복사`** ↔ **`2순위 [나머지 모두 (선택지B)] 맞춤 원고 복사`** 2칸 나란히 초고속 복붙 카드(`.spotlight-copy-grid`) 배치.
    - **`Proposal.html` 스포트라이트 A↔B 전환 연출 & 비분기 단계 완전 숨김:**
      - 공통 단계(①·② 및 분기 없는 ③·⑤ 등)에서 `#sim-remote-panel`을 `hidden` + `display: none`으로 완전 숨김.
      - 오직 분기되는 단 1개 스텝에만 상단 **`⚡맞춤분기`** 배지 표시 + 진입 시 **`⚡ 고마워톡 핵심 무기 · 신청폼 답변에 따라 전혀 다른 카톡이 자동 발송됩니다`** 스포트라이트 카드 오픈 + **`[🙋‍♀️ '선택지A' 고른 김민지 님 카톡]` ↔ `[🙋‍♂️ '선택지B' 고른 박준호 님 카톡]`** 스위치 + 첫 진입 1.2초 후 1회 자동 전환 시연 + 1.5초 슬라이드·포커스 광채(`bubbleFocusSwap 1.5s`) 연출(폰 액정 내부 100% 순정 카톡 유지).
    - **표준 용어 통일 & 우하단 비간섭 레이아웃 (`Proposal.html` · `LandingBuilder.html` · `RagInterviewEngine.js` · `GomawartalkManual.js`):**
      - 전체 코드·UI·매뉴얼에서 `미친추`·`미친구` 0건 퇴출 ➔ **`채널 추가 전`** / **`채널 추가 전 고객 2회 자동 안내`** / 시뮬레이터 버튼 **`🛡️ 채널 추가 안 한 고객은 어떻게 받나요?`** 통일 + 잔존 `20:30` 오기 0건 해소.
      - `Proposal.html` 우하단 `#flt-pill-label` 2.5초 후·스크롤 시 `0px` 자동 접힘(`collapseFloatingPill`) + 슬림 FAB(`48px`) + `.sim-ext-nav` `332px` 정렬 + `#btn-sim-next` 코치마크(`👆`) 좌측 중앙(`0.32`) 배치로 버튼 간섭 완전 해소. 5종 테스트 스위트 전원 PASS(`152/152` 포함).
15. **V2.9 최종 폴리싱 패치 — 50대+ 빅폰트·미니멀 클린 UI · 순수 챗봇·물음표 원형 아이콘(`300만 원+` VIP 맞춤구축 견적 통합) · 스포트라이트 분기 & 표준 용어 완성 *(2026-11-26 완료)*:**
    - **50대+ 시니어 친화 빅폰트 & 미니멀 클린 UI (`InterviewBot.html` · `Proposal.html`):**
      - 메인 질문·섹션 헤드라인 `24px~26px`(`font-weight: 800`, `line-height: 1.38`, `letter-spacing: -0.025em`), 본문·선택 카드·입력창·폼 라벨 `18px~19px`(`line-height: 1.55`), 상단 스텝 칩·탭 버튼·배지·도움말 최소 `16px~17px` 전면 상향(외부 UI `11~13.5px` 0건, `332px` 폰 액정 내부 순정 카톡만 실제 비율 유지), 메인 CTA `58px~60px` / `18.5px~19.5px` + 전 구간 `word-break: keep-all` & 중첩 테두리 제거.
    - **우측 하단 순수 챗봇·물음표 원형 아이콘(`52px`) & 하단 버튼 비간섭 + 3탭 모달 (`InterviewBot.html` · `Proposal.html`):**
      - 바깥 흰색 텍스트 캡슐(`#flt-pill-label` / `질문·오류제보`) 완전 삭제(`#flt-launcher` 외부 텍스트 0건), **챗봇+물음표(`?`) SVG 아이콘** `52px × 52px` 정원형 버튼 적용(로그인 전/로딩 중 숨김 유지). `Proposal.html` 하단 내비게이션 `.sim-ext-nav-wrap` `margin-bottom: 72px` 안전 여백 확보로 버튼·코치마크(`👆`) 간섭 0%.
      - 모달(`#flt-sheet`) 헤더 **`💬 무엇을 도와드릴까요?`**(`22px`) + **`궁금한 점 확인 · 맞춤 구축(300만 원+) 견적 · 화면 오류 제보`**(`16.5px`) 및 3개 탭(`자주 묻는 질문` / `맞춤구축 견적(300만+)` / `화면 오류제보`) 완성.
    - **`300만 원 이상` VIP 고급 구축 별도 견적 파이프라인 (`Proposal.html` · `InterviewBot.html` · `GomawartalkManual.js` · `RagInterviewEngine.js` · `Backend_Proxy.gs` `V2.9-0`):**
      - `300만 원 이상` 기준선 통일(`200만 원` 0건). FAQ 최상단 2대 VIP 칩(`💎 견적 프로그램 제작 · API 연동 · 풀파워 분기 의뢰`, `설문 답변별로 모든 카톡을 다 다르게 보낼 수 있나요?`) 답변 하단 **`[💎 맞춤 구축(300만 원+) 상담 신청하기 →]`** 버튼 ➔ 탭 2 즉시 이동.
      - 탭 2 폼(희망 4항목 체크 + 요청 내용 + 성함/연락처 자동 채움 + `300만 원 이상` 기준 확인 체크) 제출 ➔ `Backend_Proxy.gs`(`V2.9-0`, 백틱 0건) `report_issue`(`issueType: 'VIP_CUSTOM_QUOTE'`)에서 `파트너제보함` 시트 기록 + 대표님 구글챗 **`💎 [VIP 고액 맞춤구축·견적프로그램 문의 도착! (300만 원+)]`** 즉시 알림 발송.
    - **단 1회차 스포트라이트 분기 최종 정돈 & 5종 테스트 스위트 전원 PASS:**
      - `Proposal.html` 상단 스텝 칩 **`⚡맞춤`**(`16px`), 스포트라이트 헤더 **`⚡ 신청폼 선택에 따라 전혀 다른 맞춤 카톡이 발송됩니다`**, 스위치 **`[🙋‍♀️ '선택지A' 고른 김민지 님]` ↔ `[🙋‍♂️ '선택지B' 고른 박준호 님]`** 정돈, 이진 `(예 / 모름)` 설문 포함 기계식 치환 0건 및 전 파일 `미친추`·`미친구` 0건 확인. 5종 테스트 스위트 전원 PASS(`test_v25_widget_sockets.js` 188/188 포함).
16. **V3.0 최종 마감 폴리싱(9대 항목) — 공식 용어 4대 통일 · 실제 발송 메커니즘 · 시니어 타이포 강약 · 실제 랜딩 상하단 바 & 커튼 티저 *(2026-11-26 완료, `Backend_Proxy.gs` 변경 없음)*:**
    - **전 구간 공식 용어 4대 통일 (`InterviewBot.html`, `Proposal.html`, `engines/RagInterviewEngine.js`, `data/GomawartalkManual.js`, `data/IndustryPresets.js`, `LandingBuilder.html`):**
      - `대표님`·`사장님` 0건 ➔ **`파트너님`**, `홍보톡`·`홍보·소식 카톡`·화면 배지용 `브랜드메시지` 0건 ➔ **`알림톡`** vs **`광고`**, `미친추`/`미친구` 0건 ➔ **`채널 추가 전`** / **`채널 추가 안 한 고객`**, 확정 CTA ➔ 이모지·`Starter 파트너` 없는 깔끔한 1줄 **`세팅 확정 신청하기`**.
    - **인터뷰봇 4대 UX 폴리싱 & 땡큐 페이지 안심 안내 (`InterviewBot.html`):**
      - 3중 복합 로딩 제거 ➔ 단일 연필 드로잉 SVG(`#loading-svg-pencil`) / 최종 전달용 단일 종이비행기 SVG(`#loading-svg-plane`).
      - STEP 3 5단 코스 바 자동 중앙 스크롤(`centerActiveCourseChip` + `scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })`), 타이틀 `700~800 #0F172A` vs 본문·예시 `400 #334155/#475569` 타이포 강약 분리(`Proposal.html` 동일 적용).
      - 예시 카드 3종 기본 접힘 1줄 아코디언(`💡 요약 타이틀` + `▾` ➔ 클릭 시 전체 문장 + **`[이 내용 선택]`**), 하단 내비 아이콘형 `←`(`52px × 56px`) + 1줄 고정 CTA(`56px`, `white-space: nowrap`), 완료(땡큐) 페이지 **`초기 초안 안내 · 관리자 페이지 직접 수정 가능`** 박스(`#ty-reassure-box`) 추가.
    - **3D 글로시 입체 챗봇 아이콘(`52px`) & `300만+` 문구 절제 (`InterviewBot.html`, `Proposal.html`):**
      - 입체 3D 스피어 + 하이라이트 광택 + 입체 말풍선 오브제 SVG 교체(외부 텍스트 0건). 팝업 헤더 서브·탭 2(`맞춤구축 견적`)·기본 인사말에서 `300만+` 문구 제거, 탭 2 내부 및 VIP Q&A 본문에서만 차분히 안내.
    - **제안서 실제 고마워톡 랜딩 상·하단 바 · `① 신청페이지` 프로스티드 커튼 티저 · `알림톡 1 : 광고 3` & 3단 미수신 재발송 체험 · 화살표 플로우 카드 · 확정 폼 대청소 (`Proposal.html`, `RagInterviewEngine.js`):**
      - 상단 고정 바(`56px`, `#FFFFFF`, `1px solid #EEF2F6`): 좌 `[로고] 브랜드명` + 우 `34px` 원형 카톡 아이콘(`#btn-share-link`, `'설계안'`·`'🔗 링크 복사'`·중복 브랜드 캡슐 제거). 하단 고정 바: 좌 `48px` 원형 맨위로(`⌃`) + 우 1줄 `세팅 확정 신청하기`.
      - 핸드폰 액정 `① 신청페이지`: 실제 상단 바 + 하단 바(`⌃` + 신청 버튼 + 우상단 노란 `💬 카카오 로그인` 미니 배지) + 중앙 **프로스티드 커튼 티저**(`[✨ 터치해서 신청페이지 세팅 안내 열기]` ➔ `〈전문가 검수 초기 세팅 안내〉` + 핵심 3줄 요약).
      - **`알림톡 1 : 광고 3`** 6단계 시뮬레이터 확정 및 `[🛡️ 채널 추가 안 한 고객은 어떻게 받나요?]` 버튼을 **`광고` 단계(`④`~`⑥`)에서만 노출**(`③ 알림톡` 숨김), 클릭 시 **1단계 `미수신 안내 알림톡` + `[Ch+ 채널 추가]` 클릭 하이라이트** ➔ **2단계 `💛 고객이 [Ch+ 채널 추가] 클릭 완료`** ➔ **3단계 `다음 날 · 오전 09:00 자동 발송 성공` + `(광고)` 도착** 3단 정확 시연.
      - 말줄임표 박스 폐기 ➔ 인과 화살표(`▼ 신청하기 클릭` / `▼ 제출 즉시` / `▼ 약속한 간격 뒤` / `▼ 지정 시각 정각`) 독립 플로우 카드(`.flow-step-card`) + 하단 확정 폼(14개 DOM ID 보존, 중복 배지 제거, 100% 풀와이드 Starter Pro 체크박스 카드 `☐ 내 로고 · 전용 버튼 알림톡으로 변경 (Pro)`, `설계안 그대로 세팅` / `전문가가 검수 후 위 흐름대로 초기 세팅을 진행합니다.`). 5종 테스트 스위트 전원 PASS(`test_v25_widget_sockets.js` 199/199 포함).
17. **V3.1 최종 마감 패치(파싱·정책·스크롤 버그 4건 + 제안서·위젯 UI/UX 업그레이드 7건 = 총 11개 항목) *(2026-11-26 완료, `Backend_Proxy.gs` 변경 없음)*:**
    - **신청폼 객관식 파싱 버그 수정 & 엉뚱한 폴백 영구 제거 (`engines/RagInterviewEngine.js` · `Proposal.html`):** `extractSurveyOptionsFromText()`로 따옴표(`'...'`/`"..."`)·중첩 괄호·슬래시·`A와 B` 선택지 최우선 추출, `convertPartnerNarrativeToCustomerQuestion()`으로 파트너 서술문(`~할게요`/`~파악합니다`)을 실제 고객용 1줄 질문으로 변환, 기존 타 업종 폴백(`바로 적용할 실전 전략 희망`/`처음이라 쉬운 기초 안내부터`) 0건 영구 폐기.
    - **카카오 쿠폰 정책(`알림톡 쿠폰 불가 · 광고 전용`) 엄수 & 인터뷰 선택 내용 100% 반영 (`data/GomawartalkManual.js` · `engines/RagInterviewEngine.js` · `InterviewBot.html`):** 전 업종 `③ 첫카톡` 예시에서 `쿠폰`/`할인권`/`무료 증정` 100% 제거(쿠폰·혜택 예시는 `④`/`⑤` 광고로 이동), 파트너가 Q1/Q3에 쿠폰·할인을 직접 입력해도 `③ 알림톡`은 순수 정보성 접수 확인으로 정제(`stripAlimtalkPromoCopy`)하고 `extractPromoOfferFromAnswers()`로 추출한 쿠폰·혜택을 **`④ 첫 번째 광고 메시지` 본문·배지·버튼에 100% 자동 반영**.
    - **상단 회색 프로필 아이콘 · 불필요 커버 배지 제거 · `'캐로셀'` 명시 & 멀티카드 스와이프 (`Proposal.html` · `RagInterviewEngine.js`):** 상단 바(`34px`)·폰 상단 바(`24px`) 노란 카톡 아이콘 ➔ 연회색 원형(`#F1F5F9`) 회색 사람 프로필 실루엣 SVG(`#94A3B8`) 교체, 상단 여백 확보, `#cover-industry-chip`·`#cover-ratio-chip` 삭제, Step ⑤ 스텝·흐름 카드 배지 **`캐로셀`** 명시 + 우측 2·3번 카드가 살짝 보이는 실제 좌우 스와이프 카카오톡 멀티카드 캐로셀(`.kk-carousel-track`) 구현.
    - **`① 신청페이지` 빨간 벨벳 무대 커튼 티저 & 블러 랜딩 위 전문가 검수 글래스 카드 (`Proposal.html`):** 좌·우 입체 주름 크림슨-버건디 벨벳 무대 커튼 + 상단 스포트라이트 + `[🎭 터치해서 신청페이지 커튼 열기]` ➔ `0.65s` 양옆 오픈 ➔ 브랜드 컬러 블러 랜딩(`filter: blur(7px)`) 위 화이트 글래스 카드(`✨ 전담 전문가 초기 세팅 지원` · `세팅 확정 시 전문가 검수 후 맞춤 이미지·문구가 세팅됩니다` · `[다음: ② 신청폼 화면 보기 →]` · `커튼 닫기`).
    - **맞춤 분기 스크롤 0mm 토스식 1줄 세그먼트 스위치 (`Proposal.html`):** 부피 큰 보라색 박스·가짜 인명(`김민지 님`/`박준호 님`)·중복 요약 박스 제거, 분기 핵심 1단계 핸드폰 바로 위(`margin-bottom: 10px`)에 `⚡ 신청폼 선택에 따라 카톡 내용이 달라집니다 (눌러서 비교)` + `48px` 슬림 2분할 `●`/`○` 세그먼트 탭 배치(말줄임 없음).
    - **흐름 1줄 아코디언 & 비교 카드 가로 스와이프 (`Proposal.html`):** `#sec-summary` 보라색 `✓` 제거 + 기본 접힘 1줄 아코디언(클릭 시 70자 이내 요약 + `[위 핸드폰에서 화면 보기 ▶]`), `#sec-4` 보라색 `4` 제거 + `flex: 0 0 84%` 가로 스냅 스와이프 카드(`.diff-carousel-track`) + 동기화 인디케이터 점(`.diff-dots`).
    - **클릭 포인터 `48px` 확대 & `position: absolute` 버튼 내부 직부착 (`Proposal.html`):** `position: fixed`/`getBoundingClientRect()` 폐기, `#sim-coachmark`를 대상 버튼 내부에 직접 마운트(`z-index: 25`)해 스크롤 시 이탈·상하단 바 침범 0% 달성.
    - **슬림 토스식 AI 도우미 채팅 모달 (`Proposal.html` · `InterviewBot.html`):** `54px` 1줄 헤더(`💬 고마워톡 AI 도우미` + `[견적·오류접수]` + `[✕]`), 75~80% 채팅 스트림, 1줄 인사말, 입력창 위 1줄 가로 스크롤 FAQ 미니 칩(첫 질문 후 자동 접힘), 비절단 플레이스홀더(`궁금한 점을 편하게 물어보세요`, `17px`), `[견적·오류접수]` 2탭 전환(VIP 300만+ 견적·오류 제보 배관 100% 보존). 5종 테스트 스위트 전원 PASS.
18. **V3.2 폴리싱 패치 — 로딩 모달 2줄 리마인드 롤링 · `① 신청페이지` 풀스크린 블러 포스터 · 실제 카톡 `(광고)` 위치 고증 & 블러 이미지 프레임 · 혜택 단어 잘림 수정 · 땡큐 페이지 핵심 안심 카드 주인공화 *(2026-11-27 완료, `Backend_Proxy.gs` 변경 없음)*:**
    - **로딩 모달 「내 선택 2줄 리마인드 롤링(Context Echo Ticker)」 (`InterviewBot.html`):** 기존 단일 모션(`pencil`/`plane`)·`「상호명」` 캡슐·10px 게이지 바 유지 + 진행률별 3단계 타이틀 전환 + 높이 `68px` 소프트 페이드 슬롯(`#loading-echo-viewport`)에서 진행률(`18% → 42% → 66% → 88%`)에 맞춰 `✓` 완료 항목(`#64748B`) + `●` 진행 항목(`#0F172A`, `font-weight: 600`) 2줄 상향 슬라이드. `extractLoadingEchoKeyword()`·`buildLoadingEchoSteps()`로 핵심 키워드만 1줄 요약하고 건너뛴 단계(`②`/`④`/`⑤`)는 자동 생략해 브랜드 컬러 테마 적용 단계 노출.
    - **`① 신청페이지` 커튼 오픈 화면 개편 (`Proposal.html`):** 빨간 벨벳 무대 커튼(`0.65s`) 유지 + 뒷면 흰 여백 `0px` 100% 풀스크린 브랜드 컬러 모바일 포스터(`filter: blur(8px) saturate(1.15); transform: scale(1.08)`) + 중앙 화이트 글래스 카드 텍스트 대청소(상단 배지·중복 보조 문구 삭제, **`세팅 확정 시 전문가가 검수 후 실제 세팅해 드려요`** + **`[② 신청폼 보기 →]`** + 우상단 `커튼 닫기`만 집중).
    - **실제 카카오톡 `(광고)` 위치 100% 고증 · 블러 이미지 배지 · 상호 중복 & 앞글자 잘림 버그 수정 (`Proposal.html` · `engines/RagInterviewEngine.js`):** 모든 광고/캐로셀/미수신 재발송 3단계 익일 09:00 도착 광고의 발신자 헤더(`.kk-sender-row.ad-sender`)에 **`(광고) 채널명` + `✓` + 원형 채널홈 배지(`🏠`)** 배치 및 말풍선 본문 내부 중복 `(광고)`(`.kk-ad-badge`) 100% 삭제. `4:3` 밝은 브랜드 컬러 블러 썸네일 + **`🖼️ 세팅 시 맞춤 이미지 적용`** 글래스 캡슐 + 1줄 핵심 카피 적용. `extractPromoOfferFromAnswers()` 어절 경계 안전 추출로 `'단골'` ➔ `'골'` 잘림 버그 완전 수정 및 `stripDuplicateChannelCopy()`로 상호 3중 중복 정리.
    - **땡큐 페이지 2곳 핵심 안심 카드 주인공화 (`InterviewBot.html` · `Proposal.html`):** `InterviewBot.html`(`#ty-reassure-box`) 및 `Proposal.html`(`#done-assurance-card`) 양쪽에 **`초기 세팅 후 파트너님만의 캠페인으로 완성하세요`** / **`지금 보신 설계안은 빠른 시작을 돕는 초안입니다. 전문가가 검수해 초기 세팅을 마친 뒤, 고마워톡 파트너센터에서 문구와 이미지를 언제든 수정·보완해 파트너님만의 완전한 캠페인을 만드실 수 있습니다.`** 토스식 안심 카드 배치, 하단 확정 폼 보조 문구 1줄(`전문가가 검수 후 초기 세팅을 바로 도와드려요.`) 정돈(14개 DOM ID·3대 모선 소켓 100% 보존). 5종 테스트 스위트 전원 PASS(`test_v25_widget_sockets.js` 226/226 포함).
19. **V3.3 6대 UX 완성 및 공식 푸터 통합 패치 *(2026-11-27 완료, `Backend_Proxy.gs` V2.9-1 포함)*:**
    - **`'첫카톡'` ➔ `'첫 알림톡'` 직관적 용어 통일 (`InterviewBot.html` · `Proposal.html` · `engines/RagInterviewEngine.js`):** 5단 코스 칩(`③ 첫 알림톡`), 하단 1줄 진행 버튼(`다음: ③ 첫 알림톡 →`), 질문 안내·로딩 리마인드·제안서 단계 라벨 일괄 변경(`첫카톡` 0건) 및 `white-space: nowrap` 1줄 레이아웃 엄수.
    - **`Proposal.html` `[Ch+ 채널 추가]` 직접 클릭 인터랙티브 체험:** 초기 상태(`before_click`)는 미수신 안내 알림톡 + 펄스·`👆 직접 눌러보세요` 포인터가 달린 `[Ch+ 채널 추가]` 버튼만 노출(익일 광고 `hidden`) ➔ 클릭 즉시 `✓ 채널 추가 완료` + **`🎉 +1 구독(채널 친구)이 발생했습니다!`** 팝업 ➔ **`🌙 하루가 지나고... ➔ ☀️ 다음 날 오전 09:00`** 타임슬립(`~1.0s`) ➔ 익일 `(광고) 채널명` 카드 슬라이드 업 도착 + **`✨ 발송 실패했던 광고 메시지 자동 발송 성공!`** 배지 & **`[↻ 다시 체험하기]`** 리셋 버튼 구현.
    - **맞춤 구축 상담 신뢰 우선 개편 (`Proposal.html` · `InterviewBot.html` · `data/GomawartalkManual.js` · `engines/RagInterviewEngine.js` · `Backend_Proxy.gs`):** 전 파일 `300만` 0건, Q&A 본문·연결 버튼(`🛠️ 전문가 맞춤 제작 · 연동 상담 신청 →`) 가격 숫자 전면 제거, `[견적·오류접수]` > `맞춤구축 상담` 탭 4종 칩(`🧮 맞춤 견적 프로그램 제작·연동`, `🎟️ 우리 매장 스탬프·적립 프로그램`, `🔗 외부 결제·DB·API 연동`, `⚡ 정밀 다중 분기 설계`) 및 가격 확인 체크박스 제거, 오직 최종 버튼에만 **`전문가 전화 인터뷰 신청 (최소 견적 100만 원+)`** 표기. `Backend_Proxy.gs` 구글챗 알림 `100만 원+ · 전화인터뷰 요청` 동기화(백틱 0건).
    - **완료 화면 요청 요약 타이틀 아코디언 (`Proposal.html`):** `#done-summary-box`(`📋 내가 신청한 세팅 요청 내역 보기 ▾`) 기본 접힘(`#done-meta-box[hidden]`) 적용, 펼쳤을 때 `접수 상태: 전문가 검수 대기 (접수 완료)` 안심 표현 & 유료 파트너 연 요금 비강조 정리(14개 DOM ID 100% 보존).
    - **GPTers 핸드폰 상단 배치 + 하단 5.5초 컬러 게이지 단계 카드 (`Proposal.html`):** 상단 타이틀 간결화 ➔ 밝은 실버 핸드폰 목업 상단 중앙 + 프레임 위 1줄 장면 캡션 바(`#sim-scene-caption`) ➔ 하단 원형 숫자 없는 게이지 차오름(`stepGaugeFill 5.5s`) 단계 카드 배치 + 카드 클릭·폰 터치·커튼·분기 스위치·미수신 체험·캐로셀 스와이프 등 조작 시 즉시 Smart Pause.
    - **고마워톡 공식 웹페이지 접이식 푸터 공통 적용 (`Proposal.html` · `InterviewBot.html`):** 기본 접힘 1줄 바(`호스팅서비스 제공 : 고마워브라더(주)` · `서비스 약관` · `개인정보처리방침` · `사업자정보 ⌄`) ➔ 클릭 시 `사업자정보 ⌃` + 공식 중개자 고지·고객센터·운영시간·이메일·사업자정보·우하단 `카카오톡 1:1 상담` 펼침(하단 고정 CTA·3D 플로팅 아이콘 비간섭 여백 확보). 5종 테스트 스위트 전원 PASS.
20. **V3.4 실서버 8대 완성도 패치 (`Proposal` 4대 이슈 + `InterviewBot` 4대 버그·UX 해결) *(2026-11-27 완료, `Backend_Proxy.gs` 변경 없음)*:**
    - **`Proposal.html` `① 신청페이지` 업종별 13종 풀스크린 실사 블러 랜딩:** `LANDING_POSTER_THEMES`(12+ 업종 & 기본 테마, 고해상도 Unsplash URL + 오프라인 리치 CSS 그라데이션 백업, `resolveLandingPosterTheme()`) 적용. 핸드폰 상·하단 바 사이 전체 풀스크린(`filter: blur(6px) brightness(0.92) saturate(1.1); transform: scale(1.08)`, 흰 여백 0%) + 중앙 핵심 1문장 글래스 카드(`세팅 확정 시 전문가가 검수 후 실제 세팅해 드려요` + `[② 신청폼 보기 →]` + `커튼 닫기`) 구성.
    - **`Proposal.html` 중복 내비 삭제 · 5.0초 게이지 강조 · 스크롤 비간섭 전자동 고객 커서 시연 ➔ 클릭 수동 체험:** 중복 `[◀ 이전 장면]`/`[다음 장면 ▶]`(`#btn-sim-prev`/`#btn-sim-next`) 완전 삭제, 정확히 `5.0s`(`5000ms`) 컬러 채움 대비 강화 + 하단 `4px` 프로그레스 라인(`.step-gauge-line`) 및 활성 카드 중앙 자동 정렬. 핸드폰 위 터치/스크롤로 자동 시연이 멈추지 않도록 수정하고, `48px` 가상 고객 커서(`👆`)가 Step 1(1.1s 커튼 오픈)·Step 2(1.1s 2번 라디오 선택)·Step 3(버튼 포커스)·Step 4(1.8s 분기 A➔B 전환)·Step 5(1.6s 캐로셀 2번 카드 자동 슬라이드)를 자동 시연하며, 명시 조작 클릭 시에만 수동 모드 전환 및 `[▶ 자동시연]`(`#btn-sim-resume-auto`) 토글 표시.
    - **`Proposal.html` 풀스크린 「하루가 지났습니다」 미수신 재발송 전환:** 초기 상태(`before_click`)는 오직 `[미수신 안내 알림톡]` + 펄스 `[Ch+ 채널 추가]`만 노출 ➔ 클릭 시 Step A(`0.7s`, `✓ 채널 추가 완료` + 상단 `🎉 +1 구독(채널 친구)이 발생했습니다!`) ➔ Step B(`1.35s`, 핸드폰 액정 전체를 덮는 풀스크린 `#timewarp-overlay.rescue-sunrise` `🌙 하루가 지났습니다 ➔ ☀️ 다음 날 오전 09:00`) ➔ Step C(깨끗하게 갱신된 익일 09:00 카톡 화면 상단 정중앙에 본래 `(광고) 채널명` 전체 + `[↻ 미수신 알림톡부터 다시 체험]` 리셋 버튼).
    - **`Proposal.html` 3층 수직 배치 일원화:** 핸드폰 위 `#sim-scene-caption`·`#sim-remote-panel` 100% 제거 ➔ **1층 핸드폰 목업(`#sim-phone-shell`) ➔ 2층 5.0초 게이지 바(`#sim-steps-bar`) ➔ 3층 통합 컨트롤 도크(`#sim-action-dock`: `#sim-remote-panel` 분기 스위치 & `#btn-sim-rescue-toggle` 미수신 체험 버튼, `margin-bottom: 76px`)**로 핸드폰 상단 위치 고정.
    - **`InterviewBot.html` · `RagInterviewEngine.js` STEP 2 주관식 AI 추천 직행 및 원문 보존:** `Consult.recommendFlow()`가 주관식 입력(`customScenarioInput`) 기반 `CUSTOM_AI_FLOW`(`customScenarioData`)를 반환하고, `#flow-ai-result` 내 단일 직행 CTA `[이 흐름으로 바로 시작하기 →]` 클릭 즉시 STEP 3 진입(정형 6대 객관식으로 튀는 버그·중복 버튼 제거). `buildCustomScenarioExamples()`·`generateConsultExamplesBatch()`·`assembleCampaign()`·`generateCampaign()` 전 구간에서 파트너 주관식 목표 최우선 보존(엉뚱한 `거북목·골반 교정` 혼입 0%).
    - **`InterviewBot.html` 전환 팝업 실제 입력값 전용 리마인드 & 카카오 단일 심플 연결 화면:** `buildLoadingEchoSteps()`에서 6대 가짜/시스템 필러 문구 100% 삭제, 직전 단계 실제 입력·선택값만 리마인드. 카카오 로그인 클릭 시 버튼 자체만 `카카오 연결 중...`으로 변경하고 `?code=...` 복귀 시에만 연필·퍼센트 바 없는 단일 심플 카드(`#kakao-auth-overlay`: 단순 스피너 + `카카오 계정을 연결하고 있어요`) 표시.
    - **전역 용어 통일(`첫카톡` 0건, `신청화면` 0건) & `① 신청페이지` vs `② 신청질문` 목적·예시 완전 분리 (`InterviewBot.html` · `RagInterviewEngine.js` · `GomawartalkManual.js`):** 전 파일 `첫 알림톡`·`신청페이지` 100% 통일, `#q-purpose-guide` 1줄 목적 가이드 신설, Q1(고민·목표 랜딩 주제) vs Q2(`질문 — '선택지1' / '선택지2' / '선택지3'` 객관식 맞춤 분기) 질문·플레이스홀더·전 업종 예시 전면 분리. 5종 전수 테스트 전원 PASS(`test_v25_widget_sockets.js` 264/264 포함).
21. **V4.0 캠페인 본질 혁신 4대 페이즈 완결 (`InterviewBot.html` · `Proposal.html` · `LandingBuilder.html` · `engines/RagInterviewEngine.js` · `tests/test_v40_essence_upgrade.js`) *(2026-12-02 완료, `Backend_Proxy.gs` 미변경)*:**
    - **Phase 1 (KGM '렉스' 벤치마킹 인트로 & 로컬 1초 3등급 프리패스):** 전담 캠페인 매니저 입체 SVG 아바타 + 말풍선 웰컴 헤더 + 25px 헤드라인 + `누르면 이렇게 진행돼요` 3줄 화이트 라운드 안심 카드 + `localStorage` 미완료 초안 스마트 `[대화 이어하기 →]` / `처음부터 새로 하기` 복구 + 로컬 전용 3등급 원클릭 테스트 바(`[🧪 가망고객 모드로 테스트]` / `[⭐ Starter 모드로 테스트]` / `[👑 Pro 모드로 테스트]`) + 완료 화면 등급별 개발자 단축 버튼(`[🔎 방금 생성된 Proposal.html 바로 열기]` / `[🚀 조종석(LandingBuilder)에서 바로 열기]`).
    - **Phase 2 (유료 파트너 전용 단발·시리즈 메시지 퀵 모드 & 조종석 직결):** `Starter`/`Pro` 진입 시 풀 캠페인 vs `⚡ 단발 · 시리즈 메시지만 빠르게 세팅` 선택 화면(`#stage-mode`, 가망고객 자동 스킵) ➔ 3단계 1분 완성(`Q-Quick 1` 음성·주관식 ➔ `Consult.analyzeQuickMessages()` 알림톡/광고 자동 판별·초안 ➔ `Q-Quick 2` 날짜 최대 3슬롯/간격발송 & 20:00~08:00 광고 가드레일 ➔ `Q-Quick 3` 아코디언 수정·제출) ➔ `LandingBuilder.html` 로드 시 `⚡ 파트너 단발·시리즈 메시지 전용 세팅 요청 — 신청페이지 생략` 배너 노출 + 탭 4/탭 5(퀵 모드 ON) 자동 포커스 이동.
    - **Phase 3 (무료 브라우저 음성인식 `🎙️` + 자유 이야기 브레인 덤프 AI 컨설팅 & 5단 코스 자동 초안 채움):** 토큰 0원 `SpeechRecognition`(`ko-KR`) + 빨간 파동 애니메이션(미지원 브라우저 무오류 키보드 안내 토스트) + `Consult.analyzeBrainDump()`(오프라인 로컬 규칙 분석기 포함) ➔ 전담 매니저 컨설팅 브리핑 카드(① 핵심 의도 요약 ② `GOMAWARTALK_FEASIBILITY_RULES`·카카오 규정 실시간 다정 교정 ③ 5단 코스 `✓ 초안 채움` vs `보충 필요` + `[좋아요! 부족한 N가지만 더 채우기 →]` 빈칸 직행 점프 + 기존 7대 업종 목록 보조 전환 링크).
    - **Phase 4 (PC 데스크톱 `>= 1024px` 좌측 60% 맞춤형 앞단 미니 프로그램 4종 애니메이션 SVG 스플릿 쇼케이스):** `InterviewBot.html` & `Proposal.html` 양쪽 PC 화면 좌측에 4종 순수 애니메이션 SVG 슬라이더(`🧮 실시간 자동 견적 계산기` · `🩺 1분 자가진단 & 맞춤 처방전` · `🏃 챌린지 · 출석 스탬프 보드` · `🎯 미니 게임 · 현장 QR 1초 접수`, 5초 자동 순환 + 탭 전환) + 하단 `[🛠️ 우리 회사 전용 앞단 프로그램 제작 상담받기 →]` 클릭 시 우측 앱 프레임 내 `#flt-sheet` `맞춤구축 상담` 탭 즉시 오픈(모바일 `< 1024px` 0px 변화). 6종 전수 테스트 전원 100% PASS(`tests/test_v40_essence_upgrade.js` 76/76 포함).

---

## 1-B. 🚀 오후 2시 복귀 후 [5분 로컬 클릭 테스트 가이드]

로컬 PC 브라우저(Chrome 권장)에서 `c:\gomawartalk-ai-builder\InterviewBot.html`을 더블클릭(`file://`)으로 여시면 외부 카카오 로그인 없이 5분 만에 전 등급·전 기능을 바로 눌러 검증하실 수 있습니다:

1. **[1분 · Phase 1 & Phase 4 확인] 첫 화면 & PC 스플릿 SVG 쇼케이스:**
   - PC 큰 화면(`>= 1024px`)으로 열면 **좌측 60%**에 4종 앞단 미니 프로그램 애니메이션 SVG가 5초마다 순환됩니다. 탭 4개를 눌러 모션을 확인하고, 좌측 하단 **`[🛠️ 우리 회사 전용 앞단 프로그램 제작 상담받기 →]`**를 눌러 우측 앱 프레임 안에 `맞춤구축 상담` 탭이 깨짐 없이 뜨는지 확인하세요.
   - 우측 앱 첫 화면에서 **전담 매니저 SVG 아바타·말풍선**과 **`누르면 이렇게 진행돼요`** 3줄 카드를 확인하세요.
2. **[1.5분 · Phase 3 확인] `[🧪 가망고객 모드로 테스트]` ➔ 음성·자유 발화 AI 컨설팅 & 빈칸 점프:**
   - 하단 로컬 프리패스 바에서 **`[🧪 가망고객 모드로 테스트]`** 클릭 ➔ 유료 선택 화면을 스킵하고 **자유 이야기 보드**로 바로 입장합니다.
   - **`[🎙️ 눌러서 말하기]`**로 마이크 음성입력을 테스트하거나, 예시 또는 `"첫 알림톡으로 50% 할인 쿠폰과 고객별 맞춤 영상을 즉석 제작해서 보내고 싶어요"`를 입력하고 **`[내 이야기로 맞춤 캠페인 설계하기 →]`** 클릭!
   - **전담 매니저 컨설팅 브리핑 카드**에서 불가 기능 교정 조언 + 5단 코스 `✓ 초안 채움` / `보충 필요` 배지를 확인한 뒤 **`[좋아요! 부족한 N가지만 더 채우기 →]`**를 눌러 비어 있는 질문으로 바로 점프하는지 확인하세요.
   - (보너스 확인) 중간에 뒤로/새로고침하거나 홈으로 돌아가면 첫 화면 메인 버튼이 **`[대화 이어하기 →]`** + `처음부터 새로 하기`로 바뀌어 있습니다!
   - 끝까지 제출 후 완료 화면에서 **`[🔎 방금 생성된 Proposal.html 바로 열기]`** 클릭 ➔ PC 좌측 SVG 쇼케이스 + 우측 5.0초 게이지 제안서 시뮬레이터가 깔끔히 뜨는지 확인하세요.
3. **[1.5분 · Phase 2 확인] `[⭐ Starter 모드로 테스트]` / `[👑 Pro 모드로 테스트]` ➔ 단발·시리즈 퀵 모드 & 조종석 직결:**
   - **`[⭐ Starter 모드로 테스트]`** 또는 **`[👑 Pro 모드로 테스트]`** 클릭 ➔ 유료 파트너 전용 **시작 모드 선택 화면**이 뜹니다.
   - **`[⚡ 단발 · 시리즈 메시지만 빠르게 세팅]`** 클릭 ➔ `"추석 연휴 휴무 안내 알림톡 하나랑, 연휴 끝나고 가을 이벤트 할인 쿠폰 광고 메시지 하나 세팅해 주세요"` 입력 ➔ 1건은 **📢 알림톡**, 1건은 **🎁 광고**로 자동 판별되는지 확인하세요.
   - 발송 시각을 `21:00` 등으로 바꾸면 광고 카드에만 **야간 제한(20:00~08:00) 경고 + 원클릭 보정 버튼**이 뜨는지 확인 후 제출 ➔ **`[🚀 조종석(LandingBuilder)에서 바로 열기]`** 클릭!
   - `LandingBuilder.html` 상단에 초록 배너 **`⚡ 파트너 단발·시리즈 메시지 전용 세팅 요청 — 신청페이지 생략`**이 뜨고 **`[탭 5: 날짜발송]`(또는 `[탭 4: 간격발송]`) 퀵 모드 ON**으로 자동 이동하는지 확인하면 테스트 완료!

---

## 2. 투트랙(Two-Track) 사업 포지셔닝 & 일정 기준

- **본체 완공 목표일:** **2026년 11월 30일(월)** *(개발 팀장님의 고마워톡 본체 어드민 내 구글 폼·시트 기본 연동 마감일 **12월 7일**과 명확히 구분)*
- **Track A (고마워톡 본체 정식 구독):** 연 24만 원(Starter) / 연 40만 원(Pro) + 알림톡 6.5~8.5원 도매 단가, 어드민 내 구글 폼·시트 기본 연동 포함 전 기능 제공.
- **Track B (독자 외부 스토어 공식 앱 — 선불 크레딧 종량제):** 가입비 0원 + 건당 50원 선불 크레딧, 비구독 체험·소량 수요층 전용. 11/30 본체 완공 직후 대표님 보유 소스로 **Wave 1 구글 폼·시트 공식 부가기능**부터 착수하며 본체 탭 4·5 시나리오 생성 모듈과 조종석 3대 소켓을 100% 재사용.

---

## 3. 마지막 남은 최종 과제 (Next Priority Checklist — 외부 모바일 카카오 로그인/IP 개통)

1. **[최종 P0 · 외부 모바일 실서버 개통] 카카오 로그인 `phone_number` `01000000000` 폴백 정밀 파싱 & 유동 IP(`-401`) 영구 해결:**
   - [ ] `Backend_Proxy.gs`에서 카카오 사용자 정보 응답(`kakao_account.phone_number` 국제번호/하이픈 포맷 및 권한 미반환 케이스) 파싱 로직 정밀 진단 및 해소
   - [ ] Google Apps Script(`UrlFetchApp`) 아웃바운드 유동 IP 특성으로 인한 모바일 접속 시 카카오 REST API `-401` 차단 이슈 영구 해결(허용 IP 정책 정리 또는 고정 프록시/인증 흐름 확정)
2. **[P1 · 실서버 원격 Push & 최종 모바일 E2E]:**
   - [x] V4.1 커밋을 `origin/master`로 Push하여 GitHub Pages 실서버 반영 (2026-12-02)
   - [ ] 실전 스마트폰 카톡 인앱 브라우저에서 카카오싱크 로그인 ➔ V4.0 인터뷰봇 ➔ 제안서 ➔ 조종석 E2E 최종 검수 완료
3. **[Post 본체 · Wave 1 착수] 독자 외부 스토어 공식 앱 (Track B):**
   - [ ] Wave 1 구글 폼·시트 공식 부가기능(건당 50원 선불 크레딧) 착수 — 본체 탭 4·5 시나리오 생성 모듈 및 모선 3대 소켓(`source_platform: "GOOGLE_FORMS"`) 그대로 연결

---

## 4. [2026-12-02 V4.1 완료] PC 톤다운 · 구어체 정제 · ② 예시 보장 · 카카오 콜백 우선

### 완료된 기능
- **PC 좌측 정적 서브 안내판:** 영문 배지 / 애니메이션 SVG / 5초 슬라이더 / 탭 / 큰 검정 신청 버튼 전부 삭제(InterviewBot·Proposal 공통). 작은 한글 태그 + 정적 타이틀 + 1줄 보조문 + 무채색 4종 미니 카드 + 우하단 파란 말풍선(💬) 경로 안내 텍스트 박스만 남김. 좌측 클릭 버튼 0개.
- **모바일 문구 다이어트:** 시작 방식 선택 화면의 회색 반복 설명줄·풀 패키지 배지 제거, 카드 설명 1줄화.
- **브레인 덤프 구어체 정제:** `Consult.extractCampaignTopic`(1인칭·구어체 어미 제거) 신설. 업종/신분만 말하면 `q1:""`, `filled:false` -> ① 신청페이지 빈칸 질문. 로컬 분석기·AI 프롬프트·AI 응답 후처리 모두 적용. `cleanTopic` 반환 -> 봇 `customScenarioInput`에는 정제본만 저장.
- **② 신청질문 예시 100% 보장:** `renderCurrentQuestion()` 미정의 ReferenceError 수정, STEP 3 진입 전 `ensureStage3ExamplesBound()`로 Q1~Q5 15개 강제 바인딩, `Consult.ensureQ2Examples`로 어떤 경로든 객관식 3개 노출(병의원 팩 1번: `어떤 진료·상담 안내가 필요하신가요? — '초진·진료 예약' / '건강검진·접종 문의' / '시술·비용 안내'`).
- **카카오 콜백 최우선:** `kakaoCallbackPending` — URL에 `?code=`/`?state=`/`?error=`가 있으면 저장 초안(`gmt_interview_draft_v4`)이 있어도 [대화 이어하기]를 숨기고 `verifyUserAndQuotaWithBackend` 우선 실행. `Backend_Proxy.gs`/Proposal 확정폼 14개 ID 무변경.
- **테스트:** `node tests/test_v40_essence_upgrade.js` 132 PASS / 0 FAIL (구어체 차단·② 예시·콜백 우선 케이스 추가). `tests/phase1_selftest.js`는 브라우저(헤드리스 Chrome) 전용 LandingBuilder 자가진단.

### 다음 세션 체크리스트
- [ ] 실서버 HTTPS(`https://anoanong-bot.github.io/gomawartalk-ai-builder/InterviewBot.html`)에서 PC·스마트폰 카카오 로그인 ➔ `?code=` 복귀 ➔ 본 화면 진입 실기기 확인
- [ ] 위 기존 P0(`phone_number` 폴백 / `-401` 유동 IP) 지속
- [ ] `git`이 PATH에 없는 PC: GitHub Desktop 내장 git(`%LOCALAPPDATA%\GitHubDesktop\app-*\resources\app\git\cmd\git.exe`) 사용

---

## 5. [2026-12-02 V4.2 완료] KGM '렉스' 챗봇 UI · 밸런스 타이포 · 모바일 1줄 훅-반전 배너 · 용어/역할 통일

### 완료된 기능
- **역할 명확 분리 & 용어 통일 (`InterviewBot.html` · `Proposal.html` · `engines/RagInterviewEngine.js` · `data/GomawartalkManual.js`):**
  - CRM 캠페인 설계·초안 세팅 = `전담 매니저`, 사업장 전용 프로그램 제작·1:1 상담 = `전문가` (`전문가 인터뷰` 0건 ➔ `1:1 전화 상담`).
  - `'미니 프로그램'` 전면 폐지(0건) ➔ `'맞춤 프로그램'` 통일. 기존 금지어 전체 0건 유지, `Proposal.html` 확정 폼 필수 14개 DOM ID & 카카오 로그인 콜백 로직 100% 보존.
- **모바일(`< 1024px`) 레이아웃 깨짐 수정 & 최상단 1줄 훅-반전 패널 (`InterviewBot.html` · `Proposal.html` 공통):**
  - `@media (max-width: 1023px)`에서 `.pc-showcase-pane { display: none !important; }`로 모바일 상단 밀림·글자 붙음 버그 완전 해결.
  - 최상단 `38px` 1줄 티저 바(`✨ 랜딩을 넘는 맞춤 프로그램 ▾`) ➔ 터치 시 `0.28s cubic-bezier` 스르륵 반전 패널 오픈(4종 예시 `display: block` 분리 + `[맞춤 프로그램 제작 문의하기 →]` 클릭 시 패널 닫힘 & `#flt-sheet` `맞춤구축 상담` 탭 직행).
  - `Proposal.html` 초기 로드 시 `activePill.scrollIntoView` 세로 점프 및 `.mobile-hook-wrap` `z-index` 스태킹 버그까지 헤드리스 Chrome CDP 실측으로 교정 완료.
- **PC(`>= 1024px`) 좌측 정적 서브 안내판 교정 (`InterviewBot.html` · `Proposal.html` 공통):**
  - 상단 회색 캡슐 배지(`.pc-tag`) 삭제, 통일 카피 + `display: block` 분리 4종 예시 카드 + 클릭 가능한 하단 안내 카드(`#btn-pc-custom-note` ➔ `#flt-sheet` `맞춤구축 상담` 탭 직행).
- **KGM '렉스' 챗봇 벤치마킹 세련화 (`InterviewBot.html`):**
  - 고퀄리티 스마트 매니저 마스코트 SVG(`80px` 인트로 & `34px` 헤더/말풍선 아바타) 전면 교체, 과도한 빅폰트 해제 ➔ 밸런스 타이포그래피(`22px` 타이틀 / `15.5px` 본문 / `.kw-accent` 핵심어 컬러 강조).
  - 웜 아이보리(`#F3F2EE`) 인트로 + `0.5초` 점 3개 타이핑 말풍선(`▲` 꼬리) + `▼` 꼬리 3줄 진행 카드 + 2단 일체형 시작 버튼.
  - 본 인터뷰 `54px` 슬림 헤더(`<` + `34px` 아바타 + `전담 매니저`/`고마워톡 캠페인 설계` | `56px` 게이지 + `1/5` + `✕`) + 전 단계 `0.3초` 타이핑 화이트 라운드 말풍선 UI 적용.
- **검증:** `tests/test_v40_essence_upgrade.js` **164 PASS / 0 FAIL** + 헤드리스 Chrome CDP `390x844` / `1440x900` 시각·인터랙션 100% PASS.

### 다음 세션 체크리스트
- [ ] 실전 스마트폰(카톡 인앱 브라우저 포함)에서 모바일 1줄 훅 배너 ➔ 반전 패널 ➔ 맞춤구축 상담 진입 및 KGM 인트로·대화 UI 최종 체감 검수
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] 실서버 원격 Push 확인 (`origin/master` GitHub Pages 반영 상태 점검)

---

## 6. [2026-12-02 V4.3 완료] `고마워` 공식 로고/테마 · 음성 추임새 제거기 · KGM 2단 분리 채팅+바텀 시트 5단계 선택·수정 UX

### 완료된 기능
- **전담 매니저 `고마워` 브랜드 아이덴티티 & 원형 투명 로고 에셋 (`assets/gomawar-logo.png`, `InterviewBot.html`):**
  - 공식 로고(연보라 원형 `#B9A2F8` + 미소 짓는 흰색 손 + 네이비 라인 `#2C3553`)를 외곽 투명 원형 PNG(`assets/gomawar-logo.png`, 256×256)로 저장하고 `border-radius: 50%; overflow: hidden; object-fit: cover;` 적용(검은 사각 모서리 0%). 인트로(`80px`) · 헤더/말풍선(`36px`) 통일.
  - 헤더 `고마워` / 서브 `고마워톡 전담 매니저`, 말풍선 발신명 `고마워` 통일.
  - 고마워톡 로고 조화 컬러 팔레트 전면 적용: 배경 `#F5F4F9`, `.kw-accent` `#6342E8` bold, 메인 CTA `#2C3553`, 포인트 배지/선택 카드 `#F2EEFF` / `#5336D6`.
- **음성·구어체 추임새 제거 & 스마트 의미 추출기 (`engines/RagInterviewEngine.js`):**
  - `Consult.cleanSpeechFillers()` 신설 및 앞 2어절 기계 절단 로직 완전 삭제 + `Consult.extractSmartBusinessProfile()` 도입.
  - 실제 PC 조립 음성 발화(`"어 내 하고 싶은 거는 용산에서 PC 조립하는 전문가인데..."`) 입력 시 `[어 내]` 0% ➔ 배지 **`조립 PC · 전국 맞춤 견적`** & 고마워 정리 문장 자연 생성 확인. 업종만 발화(`"나는 병원으로 하는데"`) 시 `needsTopicFollowUp: true`로 자연 되묻기 지원.
- **KGM 2단 분리(`#chat-stream` + `#bottom-action-sheet`) & Phase A ➔ Phase B 선택·수정 UX (`InterviewBot.html` · `engines/RagInterviewEngine.js`):**
  - 상단 `#chat-stream`(날짜 캡슐 + `0.35초` `• • •` 순차 타이핑 말풍선 + 우측 사용자 말풍선)과 하단 `#bottom-action-sheet`(내부 스크롤 + 하단 고정 단일 메인 CTA 버튼 1개, 중복 버튼 0개) 완전 분리.
  - **Phase A:** 음성+주관식 입력 + 접이식 `'예시 보기 ▾'`(전송 후 영구 소멸) ➔ 고마워 2말풍선 제안·확인 ➔ `[네, 이 내용으로 5단계 세팅하기 →]` / `내용 조금 수정·보완하기` 반복 반영.
  - **Phase B (`1/5 ~ 5/5`):** `Consult.buildPhaseBStepOptions()`로 전 단계 맞춤 추천 보기 3종(+ `2/5`·`4/5`·`5/5` `'건너뛰기'`) 라디오 카드 제시 ➔ 카드 터치 시 바로 아래 `'선택 내용 다듬기'` 수정 드로어(`4/5` 간격 필 / `5/5` 날짜·시각 픽커 포함) 오픈 ➔ 단일 `[다음 (N/5) →]` 진행(유료 파트너 단발·시리즈 퀵 모드도 동일 KGM 채팅+바텀 시트 톤으로 통합).
- **잠금 파일 무변경 준수:** `Proposal.html`, `LandingBuilder.html`, `Backend_Proxy.gs` 100% 무변경 유지.
- **검증:** `tests/test_v40_essence_upgrade.js` **190 PASS / 0 FAIL** + 헤드리스 Chrome CDP(`390x844` 모바일 & `1440x900` PC) 인트로·Phase A 제안 확인·Phase B `1/5`/`5/5` 선택+수정 화면 실측 시각 검증 완료.

### 다음 세션 체크리스트
- [ ] 실전 스마트폰(카톡 인앱 브라우저 포함)에서 Phase A 음성 입력 ➔ 수정·보완 ➔ Phase B `1/5~5/5` 선택·수정 ➔ Stage 4/5 제출 E2E 체감 검수
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] 원격 저장소(`origin/master`) Push 및 GitHub Pages 실서버 반영 확인

---

## 7. [2026-12-02 V4.3.1 완료] KGM 글자 수 비례 타이핑·읽기 호흡 & 바텀 시트 지연 슬라이드 업 (`InterviewBot.html`)

### 완료된 기능
- **인트로(`#auth-gate`) KGM 순차 등장 호흡:** `playIntroBubbleTyping()` 개편 — 로고 아래 말풍선 `• • •` **`950ms`** ➔ 인사말 전환 ➔ **`250ms`** 호흡 ➔ 하단 메인 타이틀·안내 카드·시작 버튼 순차 상승(`.is-intro-staging` ➔ `.is-intro-ready`).
- **글자 수 비례 순차 말풍선 큐 (`calcBubblePacing` / `getPlainBubbleLength`):**
  - 첫 말풍선 `• • •`: `Math.min(1500, Math.max(750, 600 + currPlainLen * 18))`
  - 2번째 이후: 앞 말풍선 직후 **`280ms`** 숨 고르기 ➔ `nextDotsMs = Math.min(2600, Math.max(950, prevReadMs + currTypeMs))` (긴 Phase A 브리핑 기준 `~2.6초` 읽기 여유 확보)
  - 하단 바텀 시트(`#bottom-action-sheet`): `• • •` 진행 중 숨김 유지 ➔ 마지막 말풍선 후 `sheetDelayMs = Math.min(1500, Math.max(550, 400 + lastPlainLen * 24))` 대기 뒤 `0.32s cubic-bezier(0.22, 1, 0.36, 1)` 슬라이드 업.
- **전 구간 일관 적용 & 취소 가드(`chatSeqId`):** Phase A·Phase B(`1/5~5/5`)·브랜드 정보 확인(Stage 4)·유료 파트너 퀵 모드 전 구간 동일 페이싱 적용 + `cancelActiveChatSequence()`로 `<`/`✕`/단계 전환 시 잔여 타이머·`• • •` 즉시 취소 + `window.__GMT_FAST_CHAT === true` 배속 테스트 플래그 지원.
- **잠금 파일 무변경 준수:** `Proposal.html`, `engines/RagInterviewEngine.js`, `LandingBuilder.html`, `Backend_Proxy.gs` 100% 무변경.
- **검증:** `tests/test_v40_essence_upgrade.js` **200 PASS / 0 FAIL** + 헤드리스 Chrome CDP 실시간 타임라인 실측(인트로 `~1.02s -> ~1.29s`, Phase A 2번 `• • •` `2.64s`, 바텀 시트 지연 `1.48s`, `chatSeqId` 취소 잔여 0건) **100% PASS**.

### 다음 세션 체크리스트
- [ ] 실전 스마트폰(카톡 인앱 브라우저 포함)에서 V4.3.1 인트로 ➔ Phase A ➔ Phase B `1/5~5/5` 읽기 호흡 및 바텀 시트 타이밍 체감 확인
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] 원격 저장소(`origin/master`) Push 및 GitHub Pages 실서버 반영 확인

---

## 8. [2026-12-02 V4.4 완료] 앞단 `방향 잡기`(제미나이식 슬림 자동 확장 채팅바) ➔ 1.35초 전환 브릿지 ➔ 뒷단 `고마워톡 내용 채우기(1/5~5/5)` 완전 분리 (`InterviewBot.html`)

### 완료된 기능
- **상단 헤더(`#kgm-chat-header`) 모드 분리:**
  - Phase A(`방향 잡기`): 어색한 `0/5` 및 진행 바 숨김 ➔ 우측 연보라 캡슐 배지 **`방향 잡기`**(`#hdr-mode-badge`) + 서브 `고마워톡 전담 매니저`.
  - Phase B(`1/5~5/5`): `방향 잡기` 배지 숨김 ➔ 서브 **`고마워톡 내용 채우기`** + 슬림 진행 게이지 바 및 **`1/5`~`5/5`** 카운터 노출.
- **Phase A 제미나이(Gemini)식 슬림 자동 확장 채팅바(`.gemini-chat-bar`) & `예시 보기` 잘림 0% 해소:**
  - 기존 불필요 요소 4종(`편하게 말하거나 적어주세요`, `0자` 배지, 가로형 음성 버튼, 가로형 제출 버튼) 완전 삭제.
  - 1줄 알약 형태(`min-height: 50px`, `border-radius: 26px`, `고마워에게 말해주세요...`) ➔ 다줄 입력·음성 인식 시 위로 자동 확장(`.is-multiline`, `border-radius: 20px`, `max-height: 132px`) ➔ 삭제 시 1줄 원복 + 인라인 마이크(`#btn-gemini-mic`, 파동 애니메이션) + 원형 `↑` 전송 버튼(`#btn-gemini-send`, `#E4E1F0` ➔ `#583CF0`, Enter 전송 / Shift+Enter 줄바꿈).
  - 첫 턴 한정 상단 한 줄 캡슐 **`💡 예시 보기 ▾`** + **`📋 업종 목록에서 고르기`** 배치(모바일 `390x844` 잘림 0%, 첫 전송 즉시 DOM 영구 소멸).
  - 방향 제안 후 확정 도크 단순화: **`[이 방향으로 고마워톡 내용 채우기 →]`** 1개 + 바로 아래 **`보완·추가할 내용이 있다면 말해주세요...`** 제미나이 채팅바 배치(별도 수정 토글 버튼 삭제).
- **1.35초 모드 전환 브릿지(`#phase-bridge-overlay`) & Phase B 깨끗한 새 화면 완전 분리:**
  - 확정 클릭 시 `1,350ms` 전환 브릿지(`64px` 원형 로고 + `✓ 방향 잡기 완료` + `이제 고마워톡 내용 5가지만 골라 채워볼까요?` + `추천 보기를 톡 누르고, 내 사업장에 맞게 살짝 다듬기만 하면 끝나요.` + 진행 바) 연출과 병렬로 추천 보기 바인딩(`ensureStage3ExamplesBound({ silent: true })`).
  - 브릿지 후 `#chat-stream`을 깨끗이 비우고 새 화면에서 `1/5` 시작, Phase B에서는 `.gemini-chat-bar` 100% 비노출(기존 객관식 추천 보기 + `'선택 내용 다듬기'` + 단일 `[다음 (N/5) →]`만 작동).
  - `1/5` 상단 `<` 뒤로가기 시 Phase A 스냅샷(`phaseAChatSnapshotHtml`)으로 대화 말풍선 + `방향 잡기` 헤더 + 확정 버튼 + 제미나이 채팅바 무손실 복원(`restorePhaseAConfirmFromPhaseB()`).
  - 우측 플로팅 아이콘(`#flt-launcher`) KGM 상단 우측 안전 영역 재배치 + 말풍선 우측 `44px` 여백 확보로 겹침 0% 달성.
- **잠금 파일 및 V4.3.1 불변식 100% 보존:** `Proposal.html`, `engines/RagInterviewEngine.js`, `LandingBuilder.html`, `Backend_Proxy.gs` 무변경. `calcBubblePacing`, 원형 로고·컬러 시스템, 금지어 0건 유지.
- **검증:** `tests/test_v40_essence_upgrade.js` **210 PASS / 0 FAIL** + 헤드리스 Chrome CDP(`390x844` 모바일 & `1440x900` PC) 실측 시각·기하 검증 **100% PASS**.

### 다음 세션 체크리스트
- [ ] 원격 저장소(`origin/master`) Push 및 GitHub Pages 실서버 반영 후 스마트폰 카톡 인앱 브라우저에서 V4.4 Phase A(제미나이 채팅바) ➔ 1.35초 브릿지 ➔ Phase B `1/5~5/5` 최종 체감 검수
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] Wave 1 외부 스토어 공식 앱(Track B) 착수 준비

---

## 9. [2026-12-02 V4.4.1 완료] 실전 스마트폰 배포 3대 핫픽스 — 음성인식 UI 전면 제거 · `5/5` 요약 `[object Object]` 100% 박멸 · Phase B 상단 시야/`scrollTop = 0` 고정 (`InterviewBot.html` · `engines/RagInterviewEngine.js`)

### 완료된 기능
- **1. 음성인식(마이크) 기능 전면 제거 — 텍스트 입력 & 선택 집중 (`InterviewBot.html`):**
  - `.gemini-chat-bar` 우측 인라인 마이크 버튼(`#btn-gemini-mic`) 및 녹음 파동 UI(`.voice-status-bar`, `.voice-dot`), Phase B `#btn-sheet-voice`, 퀵 모드 `#btn-quick-voice`, 레거시 `#btn-q-voice`, `VOICE_CTRL`·`SpeechRecognition` 코드 전면 삭제(화면·코드 내 마이크 아이콘/음성 버튼 0건).
  - 제미나이 채팅바는 1줄➔다줄 자동 확장 `<textarea>` + 우측 끝 원형 전송 버튼(`#btn-gemini-send`, `↑`)만 깔끔하게 유지, 플레이스홀더를 **`고마워에게 편하게 적어주세요...`** / 보완 시 **`보완·추가할 내용을 적어주세요...`**로 정돈.
- **2. `5/5` 최종 요약 화면 `[object Object]` 버그 100% 박멸 (`InterviewBot.html` · `engines/RagInterviewEngine.js`):**
  - 실전 재현 원인(`CONSULT.localAnalyzeBrainDump`의 `customScenarioData.pills` 객체 배열이 `CONSULT.buildFlowPills`의 `tFirst(p)`에서 `String(p)` ➔ `"[object Object]"`로 변환)을 근본 수정.
  - 범용 정규화 헬퍼 **`toCleanDisplayText(val, fallback)`** 및 `normalizeAnswersMap()`을 `RagInterviewEngine.js`·`InterviewBot.html` 전 구간(`tFirst`, `sanitizeText`, `cleanPartnerText`, `buildFlowPills`, `formatConsultAnswers`, `localSummary`, `summarize`, `assembleCampaign`, `generateCampaign`, `shortLine`, `renderStage5SummaryCard`, `enterStage5Summary`, `generateAndSubmitCampaign`, `buildCampaignMasterJson`)에 적용해 객체/배열 답변(`q1~q5`)·간격·날짜지정 객체가 들어와도 요약 칩(`📋`·`💬`·`⏰`), `①~⑤ 상세/수정 ▾` 아코디언, 제출 JSON 어디에도 `"[object Object]"` 0건 보장.
- **3. Phase B (`1/5 ~ 5/5`) 상단 질문 말풍선 컴팩트화 + 선택지 시트 최대 상향 & `'✨ 추천 1'` 최상단 고정 (`InterviewBot.html` · `engines/RagInterviewEngine.js`):**
  - `#mobile-shell.is-phase-b #chat-stream`: 날짜 캡슐·이전 말풍선 누적·불필요 여백 제거 후 현재 단계 핵심 1~2줄 질문 말풍선 1개만 컴팩트 노출(`~74px`).
  - `#mobile-shell.is-phase-b #bottom-action-sheet:not(.is-sheet-collapsed)`: `max-height: calc(100dvh - 175px)` 적용으로 상단 질문 말풍선 바로 아래까지 바텀 시트 최대 확보(`390x844` 기준 `~632px`, 0% 겹침).
  - 전 단계(`1/5 ~ 5/5`)에서 `'✨ 추천 1'` 핵심 보기를 index 0에 고정하고, 단계 진입(및 재방문) 시 `'선택 내용 다듬기'` 드로어를 접어 둔 채(`phaseBEditDrawerOpen = false`) 객관식 카드 목록만 먼저 표시하며 `resetPhaseBSheetScrollTop()`으로 `scrollTop = 0` 강제 고정(초기 자동 포커스·하단 스크롤 납치 전면 제거). 보기를 터치할 때만 `'선택 내용 다듬기'` 드로어가 열림.
  - 모바일 캐시 무효화 쿼리 적용: `<script src="engines/RagInterviewEngine.js?v=4.4.1"></script>`.
- **4. 잠금 파일 무변경 & 검증 결과:**
  - `Proposal.html`, `LandingBuilder.html`, `Backend_Proxy.gs` 3개 파일 100% 무변경. V4.3.1~V4.4 불변식(`calcBubblePacing`, 원형 로고·컬러, 1.35초 전환 브릿지, 금지어 0건) 100% 보존.
  - `tests/test_v40_essence_upgrade.js` **228 PASS / 0 FAIL** + 헤드리스 Chrome CDP(`390x844` 모바일) 실측·스크린샷 시각 검증 **100% PASS**.

### 다음 세션 체크리스트
- [ ] 원격 저장소(`origin/master`) Push 및 GitHub Pages 실서버 반영 후 스마트폰에서 V4.4.1(마이크 제거 · Phase B 첫 화면 추천 1 즉시 노출 · `5/5` 요약 칩 3종 정상 한글 출력) 최종 확인
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] Wave 1 외부 스토어 공식 앱(Track B) 착수 준비

---

## 10. [2026-12-03 V4.4.2 완료] `'고마워'` 캐릭터 로고 2단 마이크로 애니메이션(오른쪽 눈 윙크 ➔ 손바닥 인사 3회) & 전환 브릿지 `1,850ms` 동기화 (`InterviewBot.html` · `assets/gomawar-hand-only.png`)

### 완료된 기능
- **원본 로고 픽셀 100% 보존 레이어 분리 (`assets/gomawar-hand-only.png`):**
  - `assets/gomawar-logo.png`(`256×256`) 픽셀 정밀 분석으로 원형 배경색 **`#C9ACFF`**, 다크 네이비 **`#314064`**, 오른쪽 눈 중심 **`(149.6, 152.0)`**을 추출.
  - 외곽 연보라 배경만 안티앨리어싱 언블렌딩 투명화한 투명 손바닥 PNG(`assets/gomawar-hand-only.png`, `256×256` RGBA, `?v=4.4.2`)를 `.gomawar-anim-logo`(`#C9ACFF`, `border-radius: 50%; overflow: hidden`) 내부 `scale(0.94)` / `transform-origin: 52% 84%`로 배치해 좌우 흔들림 시 손가락 잘림 0px 확보.
  - 손바닥과 동일 그룹(`.gomawar-anim-hand`) 내부에 `.gomawar-wink-overlay`(`#FFFFFF` 마스크 타원 `cx="149.6" cy="152" rx="10.2" ry="9.4"` + `#314064` `⌒` 윙크 라인) 배치로 윙크 시 이음새·잔상 0px 구현.
- **2단 캐릭터 모션 안무 & 적용 2곳 한정 (`InterviewBot.html`):**
  - 1단계(`~0.18s~0.50s`): 오른쪽 눈 `찡긋(⌒)` 윙크 + 손바닥 `scale(1.03) rotate(2deg)` 탄성 ➔ 2단계(`~0.52s~1.45s`): 손목 하단 축 인사 흔들기 3회(`0deg ➔ +14deg ➔ -11deg ➔ +13deg ➔ -8deg ➔ +4deg ➔ 0deg`, `cubic-bezier(0.42, 0, 0.58, 1)`).
  - `#auth-gate` `80px` 로고(`#rex-intro-avatar`, 진입 자동 재생 + 터치/클릭 재실행)와 `#phase-bridge-overlay` `64px` 로고(`#phase-bridge-logo`, 오픈 시마다 자동 재생) 딱 2곳만 적용, 본 채팅창·헤더 `36px` 아바타는 기존 정적 로고 유지.
- **전환 브릿지 `1,850ms` 동기화 & 검증:**
  - `#phase-bridge-overlay` 노출 시간 및 하단 프로그레스 바를 `1,350ms` ➔ **`1,850ms`**로 동기화(`window.__GMT_FAST_CHAT === true` 배속 모드 유지).
  - 잠금 파일 4종(`Proposal.html`, `engines/RagInterviewEngine.js`, `LandingBuilder.html`, `Backend_Proxy.gs`) 100% 무변경.
  - `tests/test_v40_essence_upgrade.js` **239 PASS / 0 FAIL** + 헤드리스 Chrome CDP(`390x844` 모바일, 3× 확대 프레임 포함) 실측 시각 검증 **100% PASS**.

### 다음 세션 체크리스트
- [ ] 원격 저장소(`origin/master`) Push 및 GitHub Pages 실서버 반영 후 스마트폰에서 V4.4.2 인트로/브릿지 윙크·손 흔들기 모션 및 `1.85초` 브릿지 호흡 실기기 확인
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] Wave 1 외부 스토어 공식 앱(Track B) 착수 준비

---

## 11. [2026-12-03 V4.5 완료] 품질 타협 없는 `1+1` 토큰 절감 · 무료/유료 횟수 제어 · 2-Track 실측 과금 장부 · 일 3,000원 서킷 브레이커 UX · 관제탑 실시간 계기판 & 시뮬레이터 (`Backend_Proxy.gs` · `engines/RagInterviewEngine.js` · `InterviewBot.html` · `LandingBuilder.html`)

### 완료된 기능
- **1. 품질 우선 토큰 절감 아키텍처 (`'1+1'` 호출 & 추론 토큰 캡 · 테스트 실서버 과금 차단):**
  - `gemini-3.8-flash` 품질 유지 + `MAX_THINKING_BUDGET = 512`(기본 `0`) 상한 클램핑 및 Phase A·배치 프롬프트 슬림화(`Backend_Proxy.gs`, `engines/RagInterviewEngine.js`).
  - 방향 확정 시(`1.85초` 브릿지) `ensureStage3ExamplesBound()` 1회 배치 생성·세션 캐싱(중복 호출 0회) + Phase B(`1/5~5/5`) ➔ Stage 4 ➔ `enterStage5Summary` (`Consult.localSummary`) ➔ `generateAndSubmitCampaign` (`Consult.assembleCampaign`) 전 구간 **Gemini API 0회(100% 로컬 0원)** 확정.
  - `file://`·`localhost`·`127.0.0.1` 및 `__GMT_FAST_CHAT` / `__GMT_MOCK_AI` 환경에서 유료 실서버 API 호출 원천 차단(`isLiveAiBlockedForTest`, `LOCAL_TEST_GUARD`).
- **2. 앞단 `방향 잡기` 등급별 횟수 제한 & `360px` 0px 잘림 초심플 플레이스홀더 (`InterviewBot.html` · `Backend_Proxy.gs`):**
  - 무료 회원 캠페인당 최대 **`3회`**(첫 입력 1회 + 보완 2회) + `✕` 초기화 연타 방지 **일일 무료 안전 상한 `6회`**(백엔드 + 클라이언트 이중 검증). 유료(`Starter`·`Pro`) 캠페인당 최대 **`10회`**(첫 입력 1회 + 보완 9회).
  - 확정 플레이스홀더: 무료 `보완할 내용을 적어주세요 (무료 잔여 2회)` ➔ `(무료 잔여 1회)` ➔ 잠금 `무료 대화가 끝났어요. 위 버튼으로 진행해 주세요` / 유료 `보완할 내용을 적어주세요 (잔여 9회)` … ➔ 잠금 `보완 대화가 완료되었어요. 위 버튼으로 진행해 주세요`.
  - 잔여 `0회` 시에도 상단 `[이 방향으로 고마워톡 내용 채우기 →]`(`#btn-phase-a-confirm`) 확정 버튼 100% 활성 유지. `360px` 모바일 실측 `overflowPx: -69.9px`(0px 잘림).
- **3. 2-Track 실측 토큰·과금 장부 (`Backend_Proxy.gs` `V4.5-0`, 백틱 0건):**
  - `usageMetadata`(`promptTokenCount`, `candidatesTokenCount`, `thoughtsTokenCount`, `totalTokenCount`) 및 이미지 장수 실측 추출 ➔ 모델별 USD 단가 × `1,450 KRW/USD` 기준 일·월별 집계 및 `AI토큰과금장부` 시트 자동 기록.
  - **트랙 A (`FREE_FUNNEL`):** 무료 인터뷰 봇 원가 — **단독으로 일일 3,000원 서킷 브레이커와 연동**.
  - **트랙 B (`PAID_PRODUCTION`):** 유료 텍스트 + 관제탑 수동 이미지 생성(횟수 무제한 · 무료 서킷 브레이커와 100% 격리).
- **4. 일일 3,000원 서킷 브레이커 UX (`InterviewBot.html` · `Backend_Proxy.gs`):**
  - 카카오 로그인 직후 자동 분기: 무료 회원 + 서킷 ON ➔ `#circuit-closed-gate`(`🔥 실시간 사용량 폭주` / `오늘 사용량 폭주로 무료 이용이 마감되었어요` / `내일 다시 방문해 주세요!` / `*유료 파트너는 제한 없이 이용 중입니다` / `[확인]`, `blockedFreeVisitorsToday` 카운트 + 백엔드 이중 차단) / 유료 회원 + 서킷 ON ➔ 즉시 진입 + `2.5초` 다크 네이비·바이올렛 배너(`#vip-fastlane-banner`: `⚡ 현재 사용량 폭주` / `유료 파트너 전용 라인으로 즉시 연결되었습니다.`).
  - Phase B(`1/5~5/5`)·Stage 4·Stage 5 진행 중(API 0원 구간) 사용자는 서킷 ON 중에도 끊김 없이 최종 접수 완료 보장.
- **5. 관제탑 실시간 토큰·과금 계기판 & 수치 조절 시뮬레이터 (`LandingBuilder.html`):**
  - 상단 3번째 대메뉴 `#menu-billing`(`⚡ AI 토큰·과금 관제` + 실시간 `#ct-nav-pill`) & `#ws-billing` 패널 구축(`1440px` 상단 네비 0px 잘림 정렬).
  - 트랙 A/B 분리 카드, 80% 주황·100% 레드 게이지 바, 인터뷰 1건당 평균 API 원가, 예치 크레딧 잔액 트래커, 오늘 폭주 마감 도달 무료 방문자 수, 시뮬레이터(일일 무료 한도 변경 · 테스트 강제 사용액 적용 시 실측 장부 무손실 보호 · `[실측값으로 복원 (테스트 해제)]`).
- **6. 잠금 보존 & 검증 결과:**
  - `Proposal.html` **100% 잠금 무변경**. `?v=4.5.0` 캐시 무효화 적용.
  - `tests/test_v45_token_guard_and_billing.js` **78 PASS / 0 FAIL**, `tests/test_v40_essence_upgrade.js` **239 PASS / 0 FAIL**, 헤드리스 Chrome CDP(`360x800` / `390x844` / `1440x900`) 실측·스크린샷 시각 검증 **100% PASS**.

### 다음 세션 체크리스트 & Apps Script 실서버 반영 가이드
- [ ] **Google Apps Script (`Backend_Proxy.gs` `V4.5-0`) 새 버전 배포 (필수):**
  1. Apps Script 에디터에 최신 `Backend_Proxy.gs` 전체 붙여넣기 후 저장
  2. 상단 **[배포] ➔ [배포 관리] ➔ 기존 웹 앱 우측 연필(수정) ➔ 버전: `새 버전` ➔ [배포]** (동일 웹 앱 URL 유지)
  3. 브라우저에서 `웹앱URL?action=ping` 호출 시 `"version": "V4.5-0"` 및 `circuitBreaker` JSON 응답 확인
- [ ] **원격 저장소(`origin/master`) Push & 스마트폰 실전 시뮬레이션 검증:**
  1. `LandingBuilder.html` ➔ `⚡ AI 토큰·과금 관제`에서 테스트 금액 `3100`원 적용
  2. 스마트폰에서 무료 카카오 계정 로그인 ➔ 폭주 마감 화면 & 관제탑 `오늘 폭주 마감 도달 무료 방문자 수 +1` 확인
  3. 유료(`Starter`/`Pro`) 계정 로그인 ➔ 즉시 진입 & `2.5초` VIP 배너 확인
  4. 관제탑 `[실측값으로 복원 (테스트 해제)]` 클릭 후 정상 복귀 확인
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] Wave 1 외부 스토어 공식 앱(Track B) 착수 준비

---

## 12. [2026-12-03 V4.6 완료] 고마워톡 실제 UI 동일 `3+3` 시리즈 메시지 빌더(제안서·관제탑 완전 연동) · 매뉴얼 기반 진짜 AI 컨설팅 복원 · 로그인/헤더/로딩 UX 개편 · 새로고침 6회 우회 차단 & 신청질문 경고 교정 (`InterviewBot.html` · `engines/RagInterviewEngine.js` · `Backend_Proxy.gs` · `Proposal.html` · `LandingBuilder.html`)

### 완료된 기능
- **1. 매뉴얼 기반 진짜 AI 컨설팅 대화 복원 & Phase B 컨셉 상속 (`engines/RagInterviewEngine.js` · `InterviewBot.html`):**
  - Phase A 보완 시 고정 템플릿 덮어쓰기를 전면 폐지하고 `[직전 초안 + 이전 발화 이력 + 이번 수정 요청 원문]`을 그대로 전달해 톤앤매너(`유쾌/재밌게`, `감성`, `혜택 강조` 등)가 실제 기획·요약에 반영되도록 개편.
  - 고마워톡 5대 실제 지원 무기 기반 친근한 역제안 말풍선 출력 + 전환 브릿지(`ensureStage3ExamplesBound`) 1회 배치 및 로컬 팩(`buildLocalQuestionPack`)으로 확정 컨셉·톤앤매너 100% 상속.
- **2. 음성 잔재 문구 0건 & 첫 채팅 말풍선 단일화 (`InterviewBot.html` · `engines/RagInterviewEngine.js`):**
  - `'들려주세요'`, `'들려주기'`, `'말해주세요'`, `'말하듯'` 전수 제거 ➔ `'적어주세요'` / `'알려주세요'` 통일.
  - 본 채팅방 진입 시 중복 자기소개 생략, 단일 확정 인사 말풍선(`반가워요 파트너님! 이번에 어떤 고객에게 무엇을 알리거나 신청받고 싶으신가요? 편하게 적어주세요.`) 적용.
- **3. 상단 헤더(`#kgm-chat-header.v46-process-header`) 프로세스 중심 개편 (`InterviewBot.html`):**
  - 헤더 내 원형 로고 및 `'고마워'` / `'고마워톡 전담 매니저'` 텍스트 제거(봇 말풍선 옆에만 아바타+`고마워` 단독 표기).
  - `< | [● 방향 잡기] ── [고마워톡 채우기 1~5] | ✕` (Phase B: `[✓ 방향 잡기] ── [● 고마워톡 채우기 N/5 · 단계명]` + 하단 슬림 게이지 바 / 최종 요약: `[✓ 방향 잡기] ── [✓ 고마워톡 채우기 완료]`) 단일 `51px` 헤더 구축(`360px` 0px 오버플로).
- **4. 첫 로그인 화면(`#auth-gate`) 3막 순차 애니메이션 & `'CRM'` 제거·2단계 단순화 (`InterviewBot.html`):**
  - 약 `1.3초` 비차단 3막 안무(`0.0s` 80px 로고 윙크+인사 ➔ `0.35s` 타이핑 점 `0.25s` 후 `안녕하세요! 바쁜 사장님 대신 고객 챙기는 일을 도와드리는 고마워톡 전담 매니저 고마워예요.` ➔ `0.85s` 메인 타이틀 `우리 사업장 맞춤 자동 카톡, 지금 시작해 볼까요?` + 2단계 카드 `편하게 이야기 적어주기(2분)` / `전담 매니저 초안 세팅` + 1줄 카카오 버튼 `💬 카카오로 3초 만에 시작하기`).
- **5. 카카오 계정 연결 로딩(`#kakao-auth-overlay`) 연속 손 흔들기 모션 (`InterviewBot.html`):**
  - 노란 스피너 제거 ➔ 중앙 `72px` 원형 `'고마워'` 로고(`#kakao-auth-logo.is-greeting-loop`) 윙크+연속 손 흔들기(`infinite`) 적용.
- **6. 무료 회원 주소창 새로고침 일일 6회 우회 원천 차단 (`InterviewBot.html` · `Backend_Proxy.gs` `V4.6-0`):**
  - `gmt_device_uid` + KST `gmt_free_daily_YYYYMMDD` + 정규화 카카오 사용자 ID 다중 키 결합 및 진입 전 `action=checkQuota` 서버·클라이언트 동기화(`DAILY_FREE_LIMIT_REACHED`).
  - 소진 시 `#daily-free-exhausted-gate`(`오늘 무료 대화를 모두 사용했어요`) 즉시 차단. 6번째 대화 완료 직후 진행 화면 확정 버튼 활성 유지 및 Phase B(`1/5~5/5`) 새로고침 작업 복원 2대 예외 보장.
- **7. `2/5 신청질문` 광고어 오탐 경고 & `'기능] 기능은'` 중복 오타 박멸 (`engines/RagInterviewEngine.js` · `InterviewBot.html`):**
  - `1/5, 2/5, 4/5, 5/5` 광고어 진행 차단 제거, `2/5` 카드 순수 질문·선택지 정화, `cleanUnsupportedReasonText`로 중복 오타 제거.
  - `3/5 첫 알림톡` 홍보·할인 단어 입력 시 진행을 막지 않는 비차단 소프트 팁(`💡 첫 알림톡은 신청 확인·안내 위주가...`) 표시.
- **8. 고마워톡 실제 UI 동일 `3+3` 시리즈 메시지 빌더 & 제안서·관제탑 완전 연동 (`InterviewBot.html` · `engines/RagInterviewEngine.js` · `Proposal.html` · `LandingBuilder.html`):**
  - `4/5 며칠뒤 자동`: `⚡ 즉시` 앵커 + 최대 3개 후속 카드, 자동 누적 `신청 N일 후` 배지, 간격/시/분 드롭다운 + 직접 입력, AI 3추천 + 편집, `+ 메시지 추가` / `✓ 초기 세팅 3개 구성 완료` / 무제한 안내 / 건너뛰기.
  - `5/5 날짜지정`: `>= 2026` 미래 날짜 전용 자동 보정(`ensureFutureDateYmd`), 최대 3개 카드, `[📅 | YYYY-MM-DD | HH:mm | ×]` + `에 발송됩니다.`, AI 3추천 + 편집, 건너뛰기.
  - Stage 5 요약 · `Proposal.html`(`#proposal-series-timeline` 타임라인 + 무제한 안내) · `LandingBuilder.html` `[탭 4]`/`[탭 5]`(`#t4-partner-series-box`, `#t5-partner-series-box`, 1+3+3 최대 7개 원문 건별/일괄 원클릭 복사) 100% 동기화(`[탭 2]` 1,000px 캔버스 무변경).
- **9. 검증 결과:**
  - `tests/test_v46_series_builder_and_ux.js` **62 PASS / 0 FAIL**, `tests/test_v45_token_guard_and_billing.js` **78 PASS / 0 FAIL**, `tests/test_v40_essence_upgrade.js` **239 PASS / 0 FAIL** (총 **379 PASS / 0 FAIL**).
  - 헤드리스 Chrome CDP(`360x800` / `390x844` / `1440x900`) 8종 스크린샷 전수 실측·시각 검증 **100% PASS** (`0px` 오버플로 · `[object Object]` 0건).

### 다음 세션 체크리스트 & Apps Script 실서버 반영 가이드
- [ ] **Google Apps Script (`Backend_Proxy.gs` `V4.6-0`) 새 버전 배포 (필수):**
  1. Apps Script 에디터에 최신 `Backend_Proxy.gs` 전체 붙여넣기 후 저장
  2. 상단 **[배포] ➔ [배포 관리] ➔ 기존 웹 앱 수정 ➔ 버전: `새 버전` ➔ [배포]** (동일 웹 앱 URL 유지)
  3. `웹앱URL?action=ping` 호출 시 `"version": "V4.6-0"` 응답 및 `웹앱URL?action=checkQuota&deviceId=test` 정상 JSON 응답 확인
- [ ] **원격 저장소(`origin/master`) Push & 실기기 스마트폰 최종 체감 검수:**
  1. 로그인 3막 애니메이션 ➔ 카카오 연결 연속 손 흔들기 ➔ 단일 첫 인사 말풍선 확인
  2. Phase A `'더 재밌게 해줘'` 역제안 컨설팅 ➔ 6회 소진 후 주소창 새로고침 시 `#daily-free-exhausted-gate` 차단 확인
  3. Phase B `4/5 며칠뒤 자동`(3개 누적 배지) ➔ `5/5 날짜지정`(2026+ 미래 날짜 3개) ➔ `Proposal.html` 시리즈 타임라인 & `LandingBuilder.html` 탭 4·5 7개 일괄 복사 확인
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] Wave 1 외부 스토어 공식 앱(Track B) 착수 준비

---

## 13. [2026-12-03 V4.6.1 완료] 자동 이어하기 전면 폐지(무조건 첫 로그인 `#auth-gate` 시작 · 1회성 OAuth 핸드셰이크) + `✕` 버튼 옵션 B 인앱 확인 모달 (`InterviewBot.html`)

### 완료된 기능
- **1. 재접속 · 새로고침 · bfcache 복원 시 자동 이어하기 전면 폐지 (`InterviewBot.html`):**
  - 페이지 최초 진입, F5/모바일 당겨서 새로고침, 탭 종료 후 재접속, `pageshow` (`event.persisted`) bfcache 복원 시 이전 대화 내역·`Phase B (1/5~5/5)` 초안(`gmt_interview_draft_v4`)·이전 로그인 세션(`gmt_last_auth_session_v46`) 자동 복원 로직을 전면 제거(`purgeStaleDraftAndSessionStorage()`, `handlePageshowRestore()`).
  - 접속·새로고침 시 100% 예외 없이 `#auth-gate` 첫 로그인 화면과 3막 순차 인트로 모션(`playIntroBubbleTyping()`)으로 산뜻하게 시작.
- **2. 카카오 OAuth 콜백 1회성 정밀 핸드셰이크 (`sessionStorage['gmt_oauth_pending_ts']`, 120초 TTL):**
  - 사용자가 `#auth-gate`에서 `💬 카카오로 3초 만에 시작하기`를 직접 클릭할 때만 `markKakaoOAuthPending()` 발급 ➔ `?code=...` 복귀 직후 1회만 `consumeValidKakaoOAuthPending()` 소모 + `stripOAuthParamsFromUrl()`(`history.replaceState`)로 `?code`·`state` 제거 후 `[72px 손 흔들기 로딩 ➔ 서킷 브레이커 & 일일 6회 쿼터 검증 ➔ 새 채팅방 진입]` 수행. 이후 새로고침 시 핸드셰이크 부재로 즉시 `#auth-gate` 시작(무한 로그인 루프 및 이전 화면 갇힘 원천 차단).
- **3. 우측 상단 `✕` 버튼 옵션 B 스마트 확인 모달 (`#exit-confirm-modal`, `InterviewBot.html`):**
  - 초기 빈 상태(`hasInProgressWork() === false`): 확인창 없이 즉시 `#auth-gate` 복귀 + 3막 인트로 재실행.
  - 작성 중 상태(`hasInProgressWork() === true` — 입력 1글자 이상, Phase A 대화 진행, Phase B `1/5~5/5`, 4단계·최종 요약·업종 선택): 브라우저 `confirm()` 없이 커스텀 모달 `#exit-confirm-modal` 노출(`작성 중인 내용을 지우고 처음 화면으로 돌아갈까요?` / 좌측 `취소` / 우측 강조 `처음으로`). `취소` 시 작업 상태 그대로 유지, `처음으로` 시 대화·선택·초안·현재 로그인 세션을 완전 초기화하고 `#auth-gate` 복귀.
  - `#circuit-closed-gate` 및 `#daily-free-exhausted-gate`의 `[확인]` 버튼도 `returnToAuthGate()`로 일관 복귀.
- **4. 쿼터 · 서킷 브레이커 보안 데이터 100% 보존:**
  - `gmt_device_uid`, KST 일일 무료 누적 카운터(`gmt_free_daily_YYYYMMDD`), 백엔드 `action=checkQuota` 누적치(하루 무료 최대 `6회`), 일 3,000원 서킷 브레이커(`gmt_v45_billing_state`) 절대 삭제 금지 보장. 재로그인 시 6회 소진자는 즉시 `#daily-free-exhausted-gate` 차단, 4회 사용자는 새 방에서 `Math.min(3, 6 - 4) = 2회` 정확 차감.
- **5. 잠금 파일 엄수 · 캐시 갱신 & 검증 결과:**
  - `Backend_Proxy.gs`, `Proposal.html`, `LandingBuilder.html`, `engines/RagInterviewEngine.js` **100% 무변경**. `InterviewBot.html` 스크립트 캐시 버전 `?v=4.6.1` 갱신.
  - `tests/test_v46_series_builder_and_ux.js` **84/84**, `tests/test_v45_token_guard_and_billing.js` **78/78**, `tests/test_v40_essence_upgrade.js` **236/236** (총 **398/398 PASS**) + 헤드리스 Chrome CDP(`360x800` / `390x844`) **28/28 PASS** 및 4종 스크린샷(`0px` 잘림) 시각 검증 완료.

### 다음 세션 체크리스트
- [ ] **원격 저장소(`origin/master`) Push & 스마트폰 실기기 검증:**
  1. Phase A / Phase B(`2/5`, `4/5`) 진행 중 새로고침 및 모바일 뒤로가기 시 이전 화면에 갇히지 않고 즉시 `#auth-gate` 3막 인트로 시작 확인
  2. 초기 빈 상태에서 `✕` ➔ 즉시 `#auth-gate` 복귀 / 작성 중 `✕` ➔ `#exit-confirm-modal` ➔ `취소`(유지) 및 `처음으로`(초기화·복귀) 확인
  3. 무료 `4회` 사용 후 `처음으로` ➔ 재로그인 시 잔여 `2회` 차감 및 `6회` 소진 후 재로그인 시 `#daily-free-exhausted-gate` 차단 확인
- [ ] **Google Apps Script (`Backend_Proxy.gs` `V4.6-0`) 새 버전 배포 확인** (`웹앱URL?action=ping` ➔ `"version": "V4.6-0"`)
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] Wave 1 외부 스토어 공식 앱(Track B) 착수 준비

---

## 14. [2026-12-04 V4.6.2 완료] Phase A 첫 턴(Turn 1) 원샷 본질 추출(Signal vs. Noise) · 기계식 템플릿/URL 절단 버그 제거 & 하류 캠페인 JSON 직결 (`InterviewBot.html` · `engines/RagInterviewEngine.js`)

### 완료된 기능
- **1. 첫 턴(Turn 1) 기계식 고정 템플릿·하드코딩 프리셋 전면 폐지 & 원샷 컨설팅 직결:**
  - `engines/RagInterviewEngine.js`에서 기계식 문장 틀(`"{업종}에서 {주제} 중심으로 고객 신청을 받고, 카카오톡으로 첫 알림톡과 후속 안내를 자동 발송하는 캠페인이시군요!"`)과 Turn 1 하드코딩 `flowPreview` 프리셋 덮어쓰기를 완전 제거.
  - `InterviewBot.html` `runBrainDumpAnalysis()`에서 첫 턴 `consultingReply` 억제 조건(`wasRevise || toneStyle === '유쾌·위트형'`)을 제거해 Turn 1부터 공감·설계 제안 말풍선 + 맞춤 요약 카드를 단 1회 응답으로 출력.
- **2. Signal vs. Noise 4대 본질 원샷 추출 프롬프트 개편 (`CONSULT.analyzeBrainDump`):**
  - URL·전화번호·위치·원장/대표 직함·괄호 부가 메모를 배경 노이즈로 격리하고, `refinedCategory` · `targetPainPoint` · `coreOffer` · `keyPillars` 4대 본질을 첫 턴부터 구조화 추출(`thinkingBudget: 0` 유지, 로컬 `sector`/`sub` 편향 힌트 주입 제거).
- **3. 로컬 분석기 / 폴백 토크나이저 URL·괄호·업종 오탐 버그 완전 교정 (`engines/RagInterviewEngine.js`):**
  - `stripBackgroundNoiseForParsing`, `balanceAndCleanParens`, `splitSentencesSafe`, `trimPhraseClean`, `condensePainPointForSummary`, `extractCampaignEssenceLocal` 추가: URL(`www.cnaba.co.kr` 등)·소수점(`1.5`)·회차(`1-1.`) 마침표 절단 0건, 열린 괄호 0건, 어절 절단 0건 보장.
  - `detectSectorFromBrainDump`: `ABA`·`아동발달`·`언어치료`·`감각통합`·`심리상담`·`초등 영어 공부방` 최우선 분류 및 `'병원 진단 예약만 기다리며'` 대기 맥락 제외로 `병의원·클리닉` 오분류 0건 달성.
- **4. 하류(`1/5` 배치 생성 · `4/5` 시리즈 추천 · 최종 `assembleCampaign()` JSON) 본질 데이터 직결:**
  - `ST.phaseAConcept`에 `refinedCategory`, `targetPainPoint`, `coreOffer`, `keyPillars`를 보존해 `ensureStage3ExamplesBound()`, `generateConsultExamplesBatch()`, `buildLocalQuestionPack()`, `buildFollowUpSeriesRecommendations()`, `Consult.assembleCampaign()`(`meta.campaign_essence` 및 1,000px 랜딩 1~4단 블록 카피)까지 일괄 연결.
- **5. 잠금 파일 엄수 · 백엔드 무변경 · 캐시 갱신(`?v=4.6.2`) & 검증 결과:**
  - `Proposal.html`, `LandingBuilder.html`, `Backend_Proxy.gs` **100% 무변경**(Apps Script 재배포 불필요). `InterviewBot.html` 캐시 버전 `?v=4.6.2` 갱신.
  - `tests/test_v46_series_builder_and_ux.js` **95/95**, `tests/test_v45_token_guard_and_billing.js` **78/78**, `tests/test_v40_essence_upgrade.js` **236/236** (총 **409/409 PASS**) + 헤드리스 Chrome CDP(`390x844`) 청라ABA 1그룹 원문 단 1회 전송 실측·스크린샷 시각 검증 **100% PASS**.

### 다음 세션 체크리스트
- [ ] **원격 저장소(`origin/master`) Push & GitHub Pages 실서버 검증:**
  1. 실서버 `InterviewBot.html` Turn 1에 청라ABA 1그룹(`www.cnaba.co.kr` 포함) 원문 입력 시 단 1회 호출만으로 `✨ 아동발달·ABA센터` 배지 + 원샷 컨설팅 말풍선 + 맞춤 흐름 카드가 출력되는지 실기기 확인
  2. `[이 방향으로 고마워톡 내용 채우기 →]` 클릭 후 `1/5~5/5` 추천 보기 및 최종 접수 JSON(`LandingBuilder.html` 로드)에 핵심 타깃 고민·소재가 그대로 반영되는지 확인
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] Wave 1 외부 스토어 공식 앱(Track B) 착수 준비

---

## 15. [2026-12-04 V4.6.3 완료] 브랜드 컬러 HEX 직접 입력창 · 3개 HSL 컬러 바 · 로고 AI 추천 칩 양방향 실시간 동기화 (`InterviewBot.html`)

### 완료된 기능
- **1. 브랜드 컬러 HEX 직접 입력 스튜디오 UI 추가 (`InterviewBot.html`, `360x800` & `390x844` `0px` 오버플로):**
  - `4단계 · 브랜드 스타일` > `3. 원하는 브랜드 컬러 톤`(`#custom-color-panel`)에 실시간 스와치 미리보기(`#custom-color-swatch`), 명도 대비 자동 전환 배지(`#custom-color-preview-pill`), HEX 직접 입력창(`#custom-color-hex-input`, `placeholder="#1E3932"`, `maxlength="7"`, `spellcheck="false"`, `autocomplete="off"`, `autocapitalize="characters"`), 3개 HSL 컬러 슬라이더(`색상 H` · `채도 S` · `명도 L`), 로고 추출 AI 추천 컬러 칩(`#logo-ai-color-chips`, 최대 3색)을 통합 구축.
- **2. 양방향 실시간 동기화 & 커서 튕김 없는 스마트 정규화:**
  - `#1E3932` / `1e3932`(무기호·소문자) 입력 시 타이핑 중 커서 튕김 없이 유효 6자리 완성 즉시 3개 HSL 슬라이더(`164°/31%/17%`)·트랙 그라데이션·미리보기·`ST.brandAssets.primaryColor` 동시 동기화.
  - `blur`/`Enter` 시 `#` 보정·3자리 단축 코드 확장(`#1e3` ➔ `#11EE33`, `abc` ➔ `#AABBCC`)·대문자 정규화 및 잘못된 입력 시 직전 유효 HEX 안전 복원(`commitHexColorInput`).
  - 3개 HSL 슬라이더 드래그·로고 AI 추천 칩·5대 테마 카드 클릭 시 HEX 입력창 및 모든 미리보기·상태 실시간 동기화.
- **3. 명도 대비 가독성 보호 & 최종 캠페인 JSON 전달 검증:**
  - `getContrastTextForHex()`로 어두운 색(`#1E3932`) 및 밝은 파스텔(`#E6F4EA`) 모두 텍스트 명도 대비 자동 보장, 최종 `buildCampaignMasterJson()` / `Consult.assembleCampaign()`의 `brand_assets.primary_color === '#1E3932'` 무손실 전달 확인.
- **4. 잠금 파일 엄수 · 캐시 갱신(`?v=4.6.3`) & 검증 결과:**
  - 잠금 4종(`Backend_Proxy.gs`, `Proposal.html`, `LandingBuilder.html`, `engines/RagInterviewEngine.js`) **100% 무변경**. `InterviewBot.html` 캐시 버전 `?v=4.6.3` 갱신.
  - `tests/test_v46_series_builder_and_ux.js` **110/110**, `tests/test_v45_token_guard_and_billing.js` **78/78**, `tests/test_v40_essence_upgrade.js` **236/236** (총 **424/424 PASS**) + 헤드리스 Chrome CDP(`360x800` & `390x844`) `#1E3932` 실측·시각 검증 **100% PASS**.

### 다음 세션 체크리스트
- [ ] **원격 저장소(`origin/master`) Push & GitHub Pages 실서버 검증:**
  1. 실기기 모바일(`360px`/`390px`) Stage 4에서 로고 업로드 ➔ 로고 AI 추천 컬러 칩 탭 ➔ `#1E3932` 직접 입력 ➔ 3개 HSL 슬라이더 동기화 ➔ Stage 5 요약·접수 JSON 전달 확인
  2. Turn 1 청라ABA 1그룹 원문 원샷 본질 추출 실서버 확인
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] Wave 1 외부 스토어 공식 앱(Track B) 착수 준비

---

## 16. [2026-12-04 V4.7 완료] 조종석(`LandingBuilder.html`) 랜딩 페이지 3대 대수술 (내부 메타 라벨 박멸·시맨틱 분해 + 오피스 스톡 퇴출·한국인 인물 AI 강제 + 브랜드 컬러 `#1E3932` HEX 직접 입력 & 딥 그린 팔레트)

### 완료된 기능
- **1. [수술 1] 내부 메타 라벨 전수 박멸 · 시맨틱 분해 · 어절 절단 방지 (`LandingBuilder.html`):**
  - `sanitizeAndDecomposeCampaignJson()` / `stripInternalMetaLabels()` / `smartCompleteCopy()` 신설: 기존 인터뷰 봇 오염 JSON을 그대로 불러와도 `[신청페이지 핵심 구성]`, `[첫 알림톡 (신청 즉시 자동 발송)]`, `• 헤드라인:`, `• 부제:`, 열린 괄호 `(`, 깨진 `"아빠`/`전하` 절단 **0건** 보장.
  - 썸네일(`500x280`, 자동 폰트 스케일링) & `1,000px` 1~5단 역할 완전 분리(1단 헤드라인의 2·3·4단 복붙 **0건**): 2단 구체 고민 3종 + 공감 브릿지, 3단 전용 솔루션 타이틀 + `01~03` 기둥(청라ABA `호명·눈맞춤·가리키기` / `Social ABCs` / `EIBI·IEP`), 4단 추천 대상·즉시 혜택, 5단 고객 친화 4행 요약표.
- **2. [수술 2] 오피스 스톡 퇴출 + AI 이미지 '무조건 한국인(Korean)' 강제 + 3슬롯 직관 컨트롤 (`LandingBuilder.html`, `Backend_Proxy.gs`):**
  - 콘크리트 회의실·노트북 듀얼 모니터·어두운 오피스 회의 스톡 URL 전면 제거 및 CORS 안전(Tainted Canvas 0건) 브랜드 조화 웜 에디토리얼 아트워크(`generateWarmEditorialVisualDataUrl`) 적용.
  - `enforceKoreanVisualPrompt()`, `translateKoreanSceneHintsLocally()`, `buildDomainSlotPrompt()`로 썸네일·1단·3단·4단 3슬롯 스토리텔링 차별화 및 모든 AI 생성 경로에 `authentic Korean people` + `NO Western/Caucasian` + `NO text` 강제.
  - `Backend_Proxy.gs` `handleGenerateImageProxy_()`에 0-백틱 서버측 가드 `enforceKoreanImagePrompt_()` 최소 추가(V4.6 과금 장부·서킷 브레이커·쿼터 100% 보존).
  - 탭 1 썸네일 & 탭 2 3대 슬롯 컨트롤 덱(`#vslot-control-deck`)에 `🇰🇷 한국인 인물 자동 적용` 배지 + 인라인 프롬프트 입력칸 + `[🎨 AI 한국인 이미지 생성]` + `[📁 내 PC 사진 업로드]` 탑재.
- **3. [수술 3] 브랜드 컬러 HEX 직접 입력(`#1E3932`) & 스타벅스 스타일 딥 그린 조화 팔레트 (`LandingBuilder.html`):**
  - 사이드바 `HEX 코드 직접 입력`(`#c-primary-hex`, `#1E3932` / `1e3932` 즉시 정규화) + 명도 대비 배지 + `🔒 컬러 고정` 토글(`#btn-color-lock`) + `#1E3932,#F6F5F0` 1순위 스와치 구축.
  - `applyBrandColorHarmony()`로 `#1E3932` 순수 딥 포레스트 그린 + `#FFFFFF`/`#F3E7C9` 고대비 텍스트 + `#F6F5F0` 웜 아이보리 / `#F2F6F4` 소프트 세이지 서브 카드 + 순백 화이트 로고 패드 완성(로고 업로드 시 고정 HEX 100% 보존).
- **4. 파일 잠금 · 캐시 갱신(`?v=4.7.0`) & 전수 검증:**
  - `InterviewBot.html`, `Proposal.html`, `engines/RagInterviewEngine.js` **100% 무변경(잠금 유지)**. `LandingBuilder.html` 스크립트 캐시 `?v=4.7.0` 갱신.
  - `tests/test_v47_landing_quality_surgery.js`(52/52) 포함 총 4종 테스트 **476/476 PASS** + 헤드리스 Chrome CDP(`1440x900`) 청라ABA 1그룹 + `#1E3932` `500x280` 썸네일 & `1,000px` 1~5단 PNG 실측·시각 검수 **100% PASS**.

### 다음 세션 체크리스트
- [ ] **Google Apps Script (`Backend_Proxy.gs`) 새 버전 배포:** 프록시 경유 AI 이미지 생성 시 서버측 `enforceKoreanImagePrompt_()` 가드까지 활성화하려면 GAS 웹앱 새 버전 배포 권장 *(클라이언트 직접 키 경로는 `LandingBuilder.html`에서 이미 100% 강제 적용됨)*
- [ ] **원격 저장소(`origin/master`) Push & 청라ABA 4개 그룹 랜딩 실전 제작:** `LandingBuilder.html`에서 JSON 로드 ➔ `#1E3932` 입력 ➔ 로고 업로드 ➔ 3개 슬롯 한국인 AI 이미지 생성/PC 사진 업로드 ➔ `500x280` & `1,000px` PNG 다운로드
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] Wave 1 외부 스토어 공식 앱(Track B) 착수 준비

---

## 17. [2026-12-04 V4.8-Step2 완료] 조종석(`LandingBuilder.html`) 4대 랜딩 설득 스타일별 맞춤 5단 아키텍처 · 카피 · 한국인 비주얼 자동 분기 엔진

### 완료된 기능
- **1. JSON `meta.landing_style` 자동 인식 · 레거시 맥락 추론 & 조종석 상단 4대 설득 스타일 실시간 전환 바 (`LandingBuilder.html`):**
  - `normalizeLandingStyle()` / `inferLandingStyleFromContext()`로 `meta.landing_style`(`empathy_story` / `authority_expert` / `benefit_commerce` / `event_recruit`)을 로드 즉시 자동 세팅하며, 미기재 구버전 JSON도 캠페인 맥락(청라ABA 1그룹 ➔ `empathy_story`, 3그룹 타 기관 전원/수퍼비전 ➔ `authority_expert`, 커머스 ➔ `benefit_commerce`, 세미나·모집 ➔ `event_recruit`)으로 자동 추론.
  - 조종석 상단(`#persuasion-style-bar`, 탭 1·2 연동)에 4종 원클릭 전환 칩 + 5단 설득 흐름 스트립 + `🔒 수동 수정 문구 보존 ON`(`S.customEditedFields`) + `↻ 스타일 기본문구 전체 재조립` 배치, `toCampaignMaster()` 저장 시 `meta.landing_style` 보존.
- **2. 4대 설득 스타일별 `1,000px` 1~5단 & `500x280` 썸네일 설득 구조 완전 차별화 (`LandingBuilder.html`):**
  - `S.rawMaterial` 원본 캠페인 재료 보존 ➔ `buildStylePersuasionBundle()` · `applyLandingPersuasionStyle()`로 썸네일(`.t-dot` `STORY`/`EXPERT`/`BENEFIT`/`EVENT`)과 1~5단 아이브로우·헤드라인·스텝 넘버링(`01~03` / `Step 01~03` / `Part 01~03`)·안내표 헤더·강조 프레임·하단 CTA를 즉시 재조립.
  - V4.7 핵심 자산(내부 메타 라벨 0건, 문장 잘림 0건, 복붙 0건, 1,000px 1열 888px · 최소 폰트 `38px`, `#1E3932` 딥 그린 팔레트) 100% 회귀 유지.
- **3. 4대 설득 스타일 × 한국인(Korean) 인물 이미지 프롬프트 자동 연출 분기 (`LandingBuilder.html`):**
  - `buildDomainSlotPrompt()`가 V4.7 `KOREAN_VISUAL_MANDATE`를 유지한 채 스타일 전환 시 슬롯 1·2·3·썸네일 프롬프트를 한국 가정 원목 놀이(`empathy_story`) / 한국 전문 연구소 1:1 차트 상담(`authority_expert`) / 한국 라이프스타일 만족 경험(`benefit_commerce`) / 한국 소규모 세미나 브리핑(`event_recruit`) 톤으로 자동 동기화.
- **4. 파일 잠금 엄수 · 캐시 갱신(`?v=4.8.0`) & 전수 검증:**
  - `InterviewBot.html`, `engines/RagInterviewEngine.js`, `Proposal.html`, `Backend_Proxy.gs` **100% 무변경(`git diff` 0바이트)**. `LandingBuilder.html` 캐시 `?v=4.8.0` 갱신.
  - `tests/test_v48_persuasion_styles.js`(99/99) 포함 전체 5종 테스트 **575/575 PASS** + 헤드리스 Chrome CDP(`1440x900`) 청라ABA `#1E3932` `공감·스토리형` ↔ `권위·전문가형` 실측·시각 검수 **100% PASS**.

### 다음 세션 체크리스트
- [ ] **Google Apps Script (`Backend_Proxy.gs`) 새 버전 배포 (최우선):** `handleGenerateImageProxy_()`의 듀얼 프로토콜(`:generateContent` + `:predict`) 동적 탐색 및 폴백 워터폴이 실서버 프록시에서 즉시 동작하도록 Apps Script 웹앱 새 버전 배포
- [ ] **원격 저장소(`origin/master`) Push & GitHub Pages 실서버 검증:**
  1. 브라우저 API 키 미입력 상태 ➔ GAS 프록시 경유 한국인 AI 이미지 생성 정상 동작 확인
  2. 브라우저 API 키 직접 입력 상태 ➔ Gemini Native Image(`generateContent`) / Imagen(`predict`) 및 실패 시 GAS 프록시 2차 폴백 확인
  3. 청라ABA 4개 그룹(`1그룹 공감·스토리형`, `3그룹 권위·전문가형` 등)에서 `#1E3932` 적용 후 `500×280` 빅타이틀 썸네일 & `1,000px` 비주얼 퍼스트 랜딩 PNG 다운로드 확인
- [ ] 기존 P0 과제: `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] Wave 1 외부 스토어 공식 앱(Track B) 착수 준비

---

## 18. [2026-12-04 V4.8.1 완료 · 오늘 작업 마감] AI 이미지 생성 모델 탐색·호출 전면 복구 + `500×280` 공유 메타 빅타이틀 개편 + `1,000px` 텍스트 50% 다이어트 & 비주얼 퍼스트 리디자인

### 완료된 기능
- **1. [수술 1] AI 이미지 생성 듀얼 프로토콜(`:generateContent` + `:predict`) & GAS 프록시 자동 라우팅 (`LandingBuilder.html`, `Backend_Proxy.gs`):**
  - `LandingBuilder.html`에 `generateLandingAiImage()`, `discoverImageModelsDirect()`, `buildImageModelWaterfall()`, `callGeminiNativeImageDirect()`, `callImagenPredictDirect()`, `callGasImageProxy()` 구축: 클라이언트 API 키 미입력 시 즉시 GAS 프록시 위임, 직접 호출 403/CORS/404 실패 시 즉시 GAS 프록시 2차 폴백.
  - `Backend_Proxy.gs` `handleGenerateImageProxy_()` 최소 수정(백틱 0건, 기존 과금·서킷 브레이커·쿼터 100% 보존): `GET /v1beta/models` 실시간 탐색 + Gemini Native Image(`:generateContent`, HTTP 400 시 `["TEXT","IMAGE"]` ➔ `["IMAGE"]` 재시도, `inlineData`/`inline_data` 추출) + Imagen(`:predict`, `bytesBase64Encoded` 추출) + 검증된 6단계 하드코딩 폴백 워터폴 + 한국인 인물 강제 가드(`enforceKoreanImagePrompt_`) + 실패 시 HTTP 상태코드 및 실제 에러 사유 반환.
- **2. [수술 2] 어절 중간 절단(`원장의 즉`, `Social A`) 영구 박멸 (`LandingBuilder.html`):**
  - `isBrokenOrTruncatedText()`에서 잘린 영문 구문(`Social A` 등)과 공백 뒤 잘린 1음절 한글 조각(`원장의 즉` 등)을 전수 감지하고, `smartCompleteCopy()`에서 임의 `slice(0, maxLen)` 절단을 완전 폐지해 절·문장 경계 및 영문/괄호 보호 토큰화 + Auto-fit `font-size`로 대체.
- **3. [수술 3] `500×280` 공유 메타 썸네일 빅타이틀 전면 개편 (`LandingBuilder.html`):**
  - 하단 검정 캡슐 바(`STORY`/`EXPERT`/`BENEFIT`/`EVENT`/`OFFICIAL` + 작은 안내 문구) 및 좌상단 작은 캡슐 배지 완전 삭제, 순백 브랜드 로고 패드 + **`buildShortThumbTitle()` 14~24자 2줄 완결형 빅타이틀(`34~38px` ExtraBold, `#F3E7C9` 크림 골드 강조)** + 우측 **`192×212px`** 대형 비주얼 카드 + 탭 1 편집창 `#f-thumb-head` 실시간 동기화 구현.
- **4. [수술 4] `1,000px` 텍스트 50% 다이어트 & 비주얼 퍼스트 리디자인 (`LandingBuilder.html`):**
  - 1단 3열 핵심 가치 카드(`.hero-value-grid`) + 풀블리드 매거진 포스터 기본 아트워크 / 2단 `.sec-lead` 삭제 + 1줄 구어체 말풍선 카드 3개(`.pain-bubble-list`) / 3단 `880×460px` + `[넘버 배지 + 30px 제목 + 22px 1줄 부연]` 3-Step 카드 / 4단 1줄 철학 인용 배너 + 좌우 2열 그리드(`.trust-2col-grid`) / 5단 4행 표 삭제 + 3열 아이콘 요약 바(`.cue-3col-grid`) + `#1E3932` 대형 CTA 배너(크림 골드 원형 CSS 하향 화살표) 완성.
- **5. 파일 잠금 · 캐시 갱신(`?v=4.8.1`) & 전수 검증 결과:**
  - 잠금 3종(`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Proposal.html`) `git diff` 0바이트 엄수. `LandingBuilder.html` 캐시 `?v=4.8.1` 갱신.
  - 5대 테스트 스위트 **617/617 PASS** (`test_v48` 141/141, `test_v47` 52/52, `test_v46` 110/110, `test_v45` 78/78, `test_v40` 236/236) + 헤드리스 Chrome CDP(`1440×900`) `500×280` 썸네일 & `1,000px` 전체 랜딩(`공감·스토리형`/`권위·전문가형`) PNG 시각 검수 **100% PASS**.

### 다음 세션 체크리스트 (내일 할 일)
- [ ] **1순위 — Google Apps Script (`Backend_Proxy.gs`) 새 버전 배포:** 실서버에서 V4.8.1 듀얼 프로토콜 이미지 라우팅(`:generateContent` + `:predict`) 및 V4.9 `enforceKoreanImagePrompt_()`(1~2인 클로즈업 65%~75% + 비병원 흰 가운 배제) 즉시 활성화
- [ ] **2순위 — 원격 저장소(`origin/master`) Push & GitHub Pages 실서버 + 실제 스마트폰(`360~390px`) 최종 검수:**
  1. `LandingBuilder.html`에서 청라ABA 1그룹(`공감·스토리형` 아치 곡선·말풍선) & 3그룹(`권위·전문가형` 사선·세로 타임라인·`01~03` 넘버) `#1E3932` 적용 후 AI 한국인 클로즈업 사진 생성 확인
  2. `500×280` 풀블리드 포스터 썸네일 카카오톡 공유 메타 테스트 및 `1,000px` 전체 랜딩 PNG 실물 스마트폰 가독성 최종 확인
- [ ] **3순위 — 기존 P0 과제:** `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] **4순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 24. [2026-12-05 V5.1.1 마감] `InterviewBot.html` & `RagInterviewEngine.js` UI/UX 핀셋 정돈 (`?v=5.1.1`)

### 완료된 기능
- **`[×]` 닫기 & 3D `?` 플로팅 오브:** `#btn-loading-cancel` `32×32px` 원형 `[×]` SVG(`aria-label="닫기"`), `#flt-fab` `44×44px` 3D 블루 구체 + 화이트 3D `?` SVG(`<textarea>` 포커스 중 `opacity:0; pointer-events:none`, 하단 `[상세/수정]` 비간섭 여백 확보).
- **3대 방향 라벨 & 1일 뒤 기본 간격:** 요약 카드·로딩·프롬프트·폴백 라벨을 `① 타깃 고객`·`② 핵심 제안`·`③ 최종 목표`로 통일(`연결 목적` 0건), `4/5` 기본 간격 `1일 뒤` 전환 및 명시 주기(`7/2/3/10일`) 우선 반영(`메시지로부터`, `발송합니다.` 띄어쓰기 교정).
- **브랜드명 선행 수집:** `② 방향 잡기` 첫 말풍선에서 `브랜드명(상호·기관명)` 수집(선행 `@` 제거, API 0회·7회 미차감, 35자+ 장문은 즉시 분석 직행) ➔ 로딩 배지·`3/5~5/5` 인사말·완료 배지·아이덴티티 입력칸·`assembleCampaign()` JSON 연동 (`test_v51_step1_interviewbot_hitl.js` 104/104 PASS, 잠금 3종 무변경).

### 다음 세션 체크리스트
- [ ] **1순위:** `InterviewBot.html` V5.1.1 ↔ `LandingBuilder.html` V5.1-Step2 ↔ Gemini 스킬 E2E 드라이런 및 `origin/master` Push
- [ ] **2순위:** `Backend_Proxy.gs` 실서버 배포 확인 및 카카오 `phone_number` / 모바일 `-401` P0 과제 점검

---

## 19. [2026-12-04 V4.9 완료 · 오늘 작업 최종 마감] 모바일 빅타이포 헌법 + 1열 에디토리얼 오버랩 + 모노톤 SVG 시스템 + 4대 스타일별 곡선/사선 분위기 분리 + 풀블리드 포스터 썸네일 & 클로즈업 한국인 비주얼

### 완료된 기능
- **1. [수술 1] 모바일 절대 최소 폰트 헌법 (`LandingBuilder.html` `#lc` / `.landing-canvas-1000`):**
  - `1,000px` 캔버스 전 구간에서 `34px` 미만 콘텐츠 폰트 **0건** 강제(실제 Chrome DOM 계산값 최소 `36px`): 아이브로우·캡슐·Step 배지 `36px`, 본문·서브카피 `44px`, 카드 제목·핵심 문장 `44~50px`, 2·3·4단 섹션 헤드라인 `68px`, 1단 히어로 `78~82px`(`applyHeroAutoFitTypography()` 하한선 `66px >= 64px`).
- **2. [수술 2] 3열·2열 좁은 가로 박스 전면 퇴출 ➔ 1열 에디토리얼 리듬 변주 (`LandingBuilder.html`):**
  - `.hero-value-grid` / `.trust-2col-grid` / `.cue-3col-grid` 전면 폐지.
  - 1단(`900×620` 대형 비주얼 + `-60px` 오버랩 1열 약속 카드 `.hero-overlap-card`), 2단(`[ ! ]` 경고 아이콘 0건, `empathy_story` 좌·우 엇갈림 말풍선 + SVG 따옴표, `authority_expert` `60px` `01~03` 넘버 + 소프트 하이라이트 밑줄, 하단 `#1E3932` 2줄 브릿지 배너), 3단(`900×580` 비주얼 + `3px` 브랜드 컬러 수직 타임라인 척추선 `.sol-timeline-spine` 연결 `01 → 02 → 03`), 4단(`900×580` 비주얼 + `-56px` 오버랩 철학 카드 + 순백/소프트 틴트 1열 톤 대비 카드 2장 `.trust-1col-stack`), 5단(1열 3행 빅 리스트 `.cue-1col-list` + `#1E3932` 대형 포스터 CTA + `68×68px` 크림 골드 원형 솔리드 SVG 하향 화살표).
- **3. [수술 3] OS 이모지 0건 · 모노톤 SVG 시스템 & 4대 스타일별 곡선/사선 디바이더 (`LandingBuilder.html`):**
  - `#thumb`·`#lc`에서 OS 컬러 이모지(`📊🧭🩺🎯🎁✨💬` 등) **0건** 달성, 확정 HEX 기반 `renderEditorialSvgIcon(name, color, size)` 일원화.
  - `renderSectionDividerSvg()`(`viewBox="0 0 1000 84"`, `margin-top: -1px`)로 4대 스타일별 섹션 경계 및 비정형 사진 프레임 분기(`empathy_story` 아치/웨이브 곡선 + 아치/나뭇잎 프레임 + 배경 곡선 라인 아트 / `authority_expert` 사선 `<polygon>` + `#D8C394` 골드 라인 + `20px 88px 20px 20px` 프레임 / `benefit_commerce` S-커브 + `48px` 프레임 / `event_recruit` 오목 아치 + 포스터 프레임). `html2canvas` 깨짐 유발 CSS(`clip-path`/`mask-image`/`backdrop-filter`/`<foreignObject>`) 0건 엄수.
- **4. [수술 4] `500×280` 풀블리드 포스터 썸네일 & 모바일 1~2인 클로즈업 한국인 사진 강제 (`LandingBuilder.html`, `Backend_Proxy.gs`):**
  - `#thumb` 우측 네모 박스 테두리·바둑판 격자·블러 레터박스 띠 완전 삭제 ➔ 우측 `width: 62%; height: 280px` 풀블리드 사진(`.t-poster-photo`, `620×560`, `object-position: center 20%`) + `S.brand.primary` RGB 멀티스톱 페더링 그라데이션(`#t-poster-feather`) + 좌상단 순백 로고 패드 + 좌하단 `38~43px` ExtraBold 2~3줄 빅타이틀.
  - `LandingBuilder.html`(`KOREAN_CLOSEUP_COMPOSITION`, `NON_MEDICAL_ATTIRE_GUARD`, `enforceKoreanVisualPrompt`, `buildDomainSlotPrompt`) 및 `Backend_Proxy.gs`(`enforceKoreanImagePrompt_()` 최소 수정, 백틱 0건) 양쪽에 **1~2인 한국인 클로즈업(85mm f/1.8, 프레임 65%~75% 채움, 원거리 군중 배제)** + **비병원 업종 흰 의사 가운·청진기 배제** 강제 적용.
- **5. 파일 잠금 · 캐시 갱신(`?v=4.9.0`) · 자동화 테스트 & Chrome CDP `360px` 모바일 실측:**
  - 잠금 3종(`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Proposal.html`) `git diff` 0바이트 엄수. `LandingBuilder.html` 캐시 `?v=4.9.0` 갱신.
  - 6대 자동화 테스트 스위트 **727/727 PASS** (`test_v49` 110/110, `test_v48` 141/141, `test_v47` 52/52, `test_v46` 110/110, `test_v45` 78/78, `test_v40` 236/236) + 헤드리스 Chrome CDP `html2canvas` 실전 추출(`500×280` 썸네일 + `1,000px` 랜딩) 및 **`360px` 모바일 축소 캡처본 시각 검수 100% PASS**.

---

## 20. [2026-12-05 V4.9.1 완료] 인터뷰봇 카톡식 좌·우 말풍선 분리 + 모바일 더블서브밋·빈버블 완전 수정 + '방향 잡기' 자유 티키타카 개편 + 4대 랜딩 설득 스타일 JSON 직결

### 완료된 기능
- **1. [과제 1] 카카오톡 스타일 좌·우 말풍선 시선 분산 UI 교정 (`InterviewBot.html`):**
  - `#chat-stream` 좌우 대칭 패딩(`12px`) 통일 및 `.chat-bot-group`/`.chat-user-row`의 기존 우측 패딩(`44px`) 간섭 제거.
  - 고마워(AI · 좌측 끝 밀착, `max-width: 78%`, `border-radius: 4px 18px 18px 18px`, 타임스탬프 우측 하단) ↔ 파트너(사용자 · 우측 끝 밀착 `justify-content: flex-end; margin-left: auto;`, `max-width: 76%`, `border-radius: 18px 4px 18px 18px`, 타임스탬프 좌측 하단) 완벽 분리.
- **2. [과제 2] 모바일 중복 전송(더블 서브밋) + 고마워 빈 말풍선 잔류 버그 완전 박멸 (`InterviewBot.html`):**
  - 동기식 `ST.isSending` 잠금(`finally` 해제) + `#btn-gemini-send` `disabled`/`.is-loading` 동기화 + `1,500ms` 동일 텍스트 디바운스 + 한글 IME 조합 중 Enter 가드(`e.isComposing || e.keyCode === 229`) + 단일 핸들러 정리로 2중 출력·2회 차감 원천 차단.
  - `isBlankBubbleHtml()` 빈 메시지 DOM 생성 차단 + `cancelActiveChatSequence()`/`activeChatResolvers`/`cleanupEmptyBotGroups()`로 타이핑 취소 시 외부 `.chat-bot-group` 통째 제거(빈 `고마워` 아바타 행 0건).
- **3. [과제 3] '방향 잡기(Phase A)' 카톡 흐름 전면 퇴출 & 전문 디렉터 자유 티키타카 (`engines/RagInterviewEngine.js`, `InterviewBot.html`):**
  - Phase A AI 프롬프트·로컬 분석기·요약 카드 UI에서 `② 카톡 흐름`·`알림톡 여정`·`후속 발송` 언급 전면 제거(`stripPhaseAFlowMentions` 가드 포함).
  - 짧은 기관명·직함·자격증 소개 입력은 성급히 결론짓지 않고 타깃·고민을 자연스럽게 되묻고 빠른 답변 칩 2~3개 제공. 대상·컨셉 파악 시 `[말풍선 1: 핵심 이해 브리핑]` ➔ `[말풍선 2: 3요소 요약 카드(① 핵심 대상 · ② 핵심 컨셉 · ③ 랜딩 스타일)]` ➔ `[말풍선 3: 전문가 확인 질문 + 빠른 답변 칩]` 3단 구조 + 자유 티키타카 & 상시 `[이 방향으로 고마워톡 내용 채우기 →]` 유지.
- **4. [과제 4] 4대 랜딩 설득 스타일 원클릭 비교·선택 & 조종석 V4.9 JSON 직결 (`engines/RagInterviewEngine.js`, `InterviewBot.html`):**
  - `LANDING_STYLE_KEYS` / `LANDING_PERSUASION_STYLES` (`empathy_story`, `authority_expert`, `benefit_commerce`, `event_recruit`) + `normalizeLandingStyle()` + `recommendLandingStyle()` 탑재.
  - 카드 내 4대 스타일 칩 클릭 시 추가 API 0회로 5단 설득 흐름·CTA 톤 즉시 전환(`selectPhaseALandingStyle`), `1/5` 배치 생성 프롬프트 및 최종 `assembleCampaign()` JSON의 `meta.landing_style`·`tab2_landing_content.landing_style`·`meta.campaign_essence`에 직결해 조종석 V4.9와 100% 호환.
- **5. 파일 잠금 · 캐시 갱신(`?v=4.9.1`) · 7대 테스트 스위트 & Chrome CDP 모바일 실측:**
  - 잠금 3종(`LandingBuilder.html`, `Proposal.html`, `Backend_Proxy.gs`) `git diff` 0바이트 엄수. V4.6.3 HEX `#1E3932`, V4.6.1 `#auth-gate`/`✕` 모달, V4.6.2 노이즈 격리, `4/5`·`5/5` 시리즈 빌더, 무료 일일 쿼터·서킷 브레이커 100% 보존.
  - 7대 테스트 스위트 **786/786 PASS** (`test_v491` 59/59, `test_v49` 110/110, `test_v48` 141/141, `test_v47` 52/52, `test_v46` 110/110, `test_v45` 78/78, `test_v40` 236/236) + 헤드리스 Chrome CDP(`360×800`, `390×844`) 실측 100% PASS.

### 다음 세션 체크리스트
- [ ] **1순위 — 원격 저장소(`origin/master`) Push & GitHub Pages 실서버 실물 스마트폰(`360~390px`) 검수:**
  1. `InterviewBot.html` 실물 모바일에서 카톡식 좌·우 말풍선 분리, 1회 전송 시 중복/빈버블 0건, 3요소 요약 카드 + 4대 랜딩 스타일 칩 전환 확인
  2. 생성된 JSON을 `LandingBuilder.html` V4.9 조종석에 불러와 `meta.landing_style` 자동 세팅 및 `500×280` 썸네일·`1,000px` 랜딩 확인
- [ ] **2순위 — Google Apps Script (`Backend_Proxy.gs`) 새 버전 배포:** V4.8.1 듀얼 프로토콜 이미지 라우팅 및 V4.9 클로즈업 한국인 프롬프트 실서버 활성화
- [ ] **3순위 — 기존 P0 과제:** `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] **4순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 21. [2026-12-05 V5.0 완료] 상업 납품 99점 마감 — 미완결·외톨이 줄바꿈 영구 박멸 + 파트너 로고 자동 정규화 + AI 3컷 시각 다양성·헤드룸 25%·유령 0건 + 5단 명도 교차·선명한 SVG 시스템

### 완료된 기능
- **1. [수술 1] 미완결 헤드라인(`부모를 위한 민건홍`) & 외톨이 1단어 줄바꿈(Orphan) 영구 박멸 (`LandingBuilder.html`):**
  - `hasDanglingKoreanEnding()` & `composeBalancedHeroHeadline()` 구축으로 `위한 [이름]`, `원장의`, 조사·관형어 끝맺음 등 미완결 헤드라인을 전면 감지해 공백 포함 18~30자 완결형 2줄 카피로 자동 재조합(`applyHeroAutoFitTypography()` `maxLineLen >= 16 -> 68px` 추가).
  - `balanceKoreanLines()` + `word-break: keep-all; text-wrap: balance;` 전면 적용으로 `html2canvas` 추출에서도 1단어 외톨이 줄바꿈(`담았습니다.`, `세웁니다.`, `반복`, `불가`) **0건** 달성.
  - `diversifyPainEndings()`로 2단 공감 말풍선 3건 종결어미 중복 제거 및 `highlightPainKeyPhrase()`로 핵심 어구 크림 하이라이트 밑줄 자동 강조.
- **2. [수술 2] 파트너 로고 스마트 자동 정규화 엔진 (`LandingBuilder.html`):**
  - `normalizePartnerLogoCanvas()` + `processPartnerLogoPixels()` 구현: 4모서리 샘플링 기반 Flood-Fill 외곽 밝은 단색 배경(`R,G,B >= 225`)·회색 잔여 테두리 자동 투명화(내부 흰 픽셀 보존, 유색/어두운 엠블럼 원본 유지·씰 마감) + 스마트 바운딩 박스 크롭(`8%` 균등 패딩) + 비율 자동 분류(`square` 순백 원형 엠블럼 패드 `88×88`/`66×66`, `wide` 가로 적응형 필 배지, `tall` 슬림 라운드 배지).
  - 조종석 로고 컨트롤에 **`✨ 로고 배경 자동 투명화`** 토글(`#logo-auto-clean`, 기본 ON) + 비율 자동 배지(`#logo-shape-badge`) 탑재.
- **3. [수술 3] 생성형 AI 사진 품질 99점 수술 (`LandingBuilder.html`, `Backend_Proxy.gs`):**
  - 썸네일(`500×280`) `THUMB_SINGLE_FOCAL_GUARD` (`RIGHT THIRD` 단일 피사체 + `LEFT 45%` 클린 여백 + `ZERO second person`)로 좌측 그라데이션 뒤 '유령 인물' 원천 차단.
  - 본문 3컷 시각 다양성 분리(슬롯 1 업종 주인공 교감 / 슬롯 2 `SLOT2_DETAIL_COMPOSITION` 오버더숄더 손·교구·체크리스트 클로즈업 / 슬롯 3 `SLOT3_HEADROOM_GUARD` `16:9 wide-medium` + `25% headroom` + `NEVER crop forehead or top of head`) 및 CSS `object-position: center 15%`(4단 `12%`).
  - `Backend_Proxy.gs`: `enforceKoreanImagePrompt_(rawPrompt, slotRole)` 및 `handleGenerateImageProxy_()` `slotRole` 전달만 최소 보강(백틱 0건, 듀얼 프로토콜 라우팅·과금·서킷 브레이커 100% 보존).
- **4. [수술 4 & 5] 5단 명도 교차 배경 · 순백 4단 혜택 카드 · 풀블리드 CTA · 선명한 SVG & 단일 스텝 배지 (`LandingBuilder.html`):**
  - 5단 명도 교차(`#1E3932` → `#F7F5EF` → `#FFFFFF` → `#EDF3F0` → `#FFFFFF` + `#FFFFFF→#1E3932` 연결 디바이더 + `1,000px` 풀블리드 `#1E3932` CTA `.cue-fullbleed-cta`) 및 4단 순백 `.trust-benefit-card`(좌측 `8px` 브랜드 바 + 상단 `#D8C394` 골드 라인 + `#F7F5EF` 아이콘 배지).
  - 3단 숫자 없는 `26×26px` 이중 링 원형 SVG 타임라인 노드(`.sol-node-ring`) + 카드 내부 단일 스텝 배지(`STEP 01~03` / `01~03` / `PART 01~03`), 전 구간 `48×48px` 배지 내 `26×26px` `stroke-width="2.4"` SVG 통일, 5단 고대비 `#1E3932` 딥 그린 캡슐 + `#FFFFFF` `36px` Bold 라벨.
- **5. 파일 잠금 · 캐시 갱신(`?v=5.0.0`) · 전 8대 테스트 스위트 & Chrome CDP `360px` 시각 검수:**
  - 잠금 3종(`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Proposal.html`) **`git diff` 0바이트** 엄수. `LandingBuilder.html` 캐시 `?v=5.0.0` & 상단 배지 `V5.0` 갱신.
  - 8대 자동화 테스트 스위트 **888/888 PASS**(`test_v50` 105/105, `test_v491` 57/57, `test_v49` 109/109, `test_v48` 141/141, `test_v47` 52/52, `test_v46` 110/110, `test_v45` 78/78, `test_v40` 236/236) + 헤드리스 Chrome CDP 실전 `html2canvas` 추출(`empathy_story` & `authority_expert`, 정방형/가로형 로고 자동 정규화) & `360px` 시각 검수 **100% PASS**.

### 다음 세션 체크리스트
- [ ] **1순위 — Google Apps Script (`Backend_Proxy.gs`) 새 버전 배포:** V4.8.1 듀얼 프로토콜 이미지 라우팅 + V5.0 `enforceKoreanImagePrompt_(rawPrompt, slotRole)`(썸네일 우측 단일 포컬·좌측 45% 여백·본문 헤드룸 25%) 실서버 즉시 활성화
- [ ] **2순위 — 원격 저장소(`origin/master`) Push & GitHub Pages 실서버 + 실제 스마트폰(`360~390px`) 최종 검수:**
  1. `LandingBuilder.html` V5.0에서 흰 배경 정방형 JPG 로고 및 가로형 워드마크 로고 업로드 ➔ 자동 투명화 & 원형/필 배지 전환 확인
  2. 청라ABA 1그룹(`empathy_story`) & 3그룹(`authority_expert`) AI 실사 3컷(아이·엄마 교감 / 손·교구 클로즈업 / 전문가 헤드룸 25%) + `500×280` 유령 0건 썸네일 실전 생성 확인
- [ ] **3순위 — 기존 P0 과제:** `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] **4순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 22. [2026-12-05 V5.1-Step1 완료] 2단계 HITL 1단계 — ① 고마워톡 소개(건너뛰기) ➔ ② 전 업종 중립 방향 잡기 ➔ ③ 고마워톡 채우기 1~5 자산 수집 + 3대 UX 안전장치

### 완료된 기능
- **1. [수술 1] 3대 UX 안전장치 (`InterviewBot.html`, `engines/RagInterviewEngine.js`):**
  - **PC·모바일 `Enter` = 무조건 줄바꿈(`\n`) 고정:** `#gemini-chat-input`에서 단독/Shift/Ctrl/Meta `Enter` 모두 전송·단계 이동 차단, 우측 `[↑]` 버튼(`#btn-gemini-send`) 클릭/터치 시에만 전송.
  - **뒤로가기(`<` · `popstate`) 로그인 유지 & 단계별 복귀:** `sessionStorage`(`gmt_tab_auth_session_v51`) 탭 인증 유지로 `#auth-gate` 강제 복귀 0건, 단일 단계 스택(`팝업 먼저 닫기 ➔ 5/5→4/5→3/5→2/5→1/5→② 방향 잡기(대화 100% 보존)→① 소개→방식 선택→종료 모달`).
  - **로딩 팝업 우상단 `[✕ 중단]`(`#btn-loading-cancel`):** `AbortController.abort()`로 진행 중인 `fetch`/AI 요청 즉시 취소(로컬 폴백 미실행) + 입력창 원문 복원 + 미완료 말풍선 정리 + `방향 잡기` 잔여 횟수(7회) 미차감 복구.
- **2. [수술 2] 3단계 상단 진행 바 & 4컷 정적 『① 고마워톡 소개』 (`InterviewBot.html`):**
  - 상단 진행 바 **`① 소개` — `② 방향 잡기` — `③ 채우기 1~5`** 개편.
  - AI 호출 0회 4컷 게임 인트로(`#stage-intro`) + 우상단 `[건너뛰기 ⏭]` & 하단 `[건너뛰고 바로 방향 잡기 →]` 즉시 스킵, 4컷 플랜표(무료체험 총 2회 / Starter 월 2회 / Pro 월 10회) + 전 플랜 공통 `방향 잡기 최대 7회` 명시.
- **3. [수술 3] 우측 플로팅 파란 말풍선(`💬`) 정돈 (`InterviewBot.html`):**
  - 우측 하단(`right: 14px`, 하단 액션 바 바로 위) 단일 플로팅 버튼(`💬 질문`) 고정 + 모바일 `<textarea>` 포커스 시 `.is-typing-dim`(`opacity: 0.55`) 자동 전환.
  - 질문 도우미 창 상단에 **`💡 이곳에서의 질문은 방향 잡기 대화 횟수(7회)에서 차감되지 않으니 편하게 물어보세요.`** 배지(`#qa-free-quota-badge`) 추가.
- **4. [수술 4] 『② 방향 잡기』 전 업종 중립 · 4대 스타일 질문 제거 · 1턴 1결정 (`engines/RagInterviewEngine.js`, `InterviewBot.html`):**
  - 파트너 대상 4대 랜딩 스타일 선택 카드·질문 완전 제거(조종석 V5.0 호환용 `internalStyleHint` / `meta.landing_style`만 내부 추천 유지).
  - 강사 편향 제거 & 6대 중립 캠페인 방향(`CAMPAIGN_DIRECTION_CATEGORIES_6`) 전 업종 지원, 세부 카피/디자인 질문 금지(`stripPhaseACopywritingQuestions`), 오직 **3대 방향 팩트(`① 핵심 대상 · ② 핵심 제안 · ③ 연결 목적`)**만 요약.
  - 빠른 답변 칩 위 행동 안내 캡션(`.chat-quick-guide`), 긍정 확인 칩(`네, 이 방향이 맞아요`) 클릭 시 추가 토큰 0으로 `1/5` 즉시 이동, 전 플랜 공통 **7회 보장**(`PHASE_A_LIMIT_FREE = 7`, `PHASE_A_LIMIT_PAID = 7`), 7회차 마지막 턴 `?` 질문 0건 마무리.
- **5. [수술 5] 『③ 고마워톡 채우기 1~5』 자산 수집 & 무손실 JSON 직렬화 (`engines/RagInterviewEngine.js`, `InterviewBot.html`):**
  - `② 방향 잡기` 결과 기반 5개 탭 초안 자동 배치(`CONSULT.buildFiveTabHitlDrafts`) + 전 탭 `📝 전문가에게 전달할 요청 메모`(`partner_memo`).
  - `1/5`, `4/5`, `5/5` 이미지 이원화 수집(`📸 페이지에 꼭 넣을 사진 추가` `must_use` vs `👀 스타일·구성 참고용 이미지 추가` `reference` + 원클릭 용도 전환 + 역할 칩 + 메모; 최종 비주얼 슬롯에는 `must_use_images`만 바인딩).
  - `1/5`·`2/5` 링크 입력칸 `0개`, 오직 알림톡/발송 탭(`3/5`, `4/5`, `5/5`)에만 `🔗 알림톡에 실제 넣을 연결 링크 (선택)`(`actual_links`) 배치.
  - `CONSULT.assembleCampaign()`에 기존 레거시 호환 100% 유지 + `raw_interview_log`, `direction_brief`, `tabs_5_drafts`, `meta.hitl_draft_pack` 무손실 직렬화.
- **6. 파일 잠금 · 캐시 갱신(`?v=5.1.0`) · 전 9대 테스트 스위트 & Chrome CDP 모바일 검수:**
  - 잠금 3종(`LandingBuilder.html`, `Proposal.html`, `Backend_Proxy.gs`) **`git diff` 0바이트** 엄수.
  - 9대 자동화 테스트 스위트 **963/963 PASS**(`test_v51_step1` 82/82 포함) + 헤드리스 Chrome CDP(`360×800`, `390×844`) 8개 핵심 화면 시각·레이아웃·뒤로가기 세션 유지 실측 **100% PASS**.

### 다음 세션 체크리스트
- [ ] **1순위 — V5.1-Step2 착수 (`LandingBuilder.html` 조종석 · `Proposal.html` · `Backend_Proxy.gs` 개편):**
  1. `LandingBuilder.html`에서 1단계가 수집한 `raw_interview_log`, `direction_brief`, `tabs_5_drafts`(꼭 쓸 사진 `must_use_images` vs 참고 이미지 `reference_images` 갤러리 분리, 탭별 `partner_memo` 포스트잇, 3~5탭 `actual_links` 버튼 자동 바인딩)를 전문가 조종석에 완벽히 연동
  2. 전문가 주도 4대 랜딩 설득 스타일 확정 및 원클릭 카피·비주얼 최종 빌드 파이프라인 완성
- [ ] **2순위 — Google Apps Script (`Backend_Proxy.gs`) 새 버전 배포:** V4.8.1 듀얼 프로토콜 이미지 라우팅 + V5.0 `enforceKoreanImagePrompt_()` 실서버 활성화
- [ ] **3순위 — 원격 저장소(`origin/master`) Push & GitHub Pages 실서버 실물 스마트폰(`360~390px`) 검수:**
  1. `InterviewBot.html` V5.1-Step1에서 ① 소개 건너뛰기, 엔터 줄바꿈, 로딩 `[✕ 중단]`, 스마트폰 물리 뒤로가기 세션 유지, 1/5 사진 이원화·3/5 실제 링크 확인
- [ ] **4순위 — 기존 P0 과제:** `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결

---

## 23. [2026-12-05 V5.1-Step2 완료] 2단계 HITL 최종 완결 — 고정 Gemini 마스터 콘솔 · 고마워톡 5대 탭 대칭 조종석 · 한글 이미지 프롬프트 · 4단 세로 프로필 카드 · 76px 24종 SVG (`LandingBuilder.html`)

### 완료된 기능
- **1. [수술 1] 항상 열려 있는 메인 고정 『⚡ Gemini 마스터 명령어 콘솔』 (`#gemini-fixed-console`):**
  - 좌측 컨트롤 컬럼 최상단 상시 개방 배치: `[📋 5탭 브리핑 복사 (Gemini 전달용)]`(`#btn-copy-gemini-brief`, 첫 줄 헤더 `[GOMAWARTALK_COCKPIT_SPEC: V5.1 | SCHEMA: gmt-hitl-v5.1 | TABS: 5 | SLOTS: thumb,slot1,slot2,slot3]`, `must_use_images`/`reference_images` 메타데이터 전용·Base64 0건), `<textarea id="gemini-cmd-input">`(순수 JSON·```` ```json ```` 코드블록·안내문 혼합 파싱), `[⚡ 명령어 적용]`, `[↩ Undo (최근 10단계)]`, `🔒 원문 잠금(Verbatim Lock)` 배지.
  - `gmt-hitl-v5.1` `mode: "full"` & `mode: "patch"` 딥-머지 완벽 지원 + `verbatim_lock: true`(`\n` → `<br>`, `**핵심어**` → `<span class="hl-em">` 원문 100% 유지, 레거시 2단 1·3번 말풍선 중복 버그 보정) + 기존 생성/업로드 사진·로고 보존 + **명령어 적용 시 유료 AI 이미지 API 호출 0건** 보장.
- **2. [수술 2] 고마워톡 5대 탭 1:1 대칭 개편 (`① 신청페이지 · 썸네일` ~ `⑤ 날짜지정 알림톡`):**
  - 공통 액션(`JSON 열기`, `관제탑 붙여넣기`, `JSON 내보내기`, `탭1·전체 ZIP`) 상단 글로벌 헤더 이동.
  - 탭 1(파트너 브리핑·초안·이원화 첨부 자산 갤러리 + 어드민 타이틀/설명문 복사 + `500×280` 썸네일·`1,000px` 신청페이지 통합 편집/다운로드), 탭 2(2/5 초안 대조 + 질문 카드/어드민 복사), 탭 3(3/5 초안·`actual_links` 대조 + 카카오 알림톡 실시간 미리보기·`#{이름}` 하이라이트·실시간 글자수·14자 버튼 가이드), 탭 4(`D+N` 시리즈 대조/복사), 탭 5(사용 토글 및 `이번 캠페인은 날짜지정 발송 미사용` 안내).
- **3. [수술 3] 한글 기본 이미지 프롬프트(`prompt_ko`) + 개별 생성 영문 자동 변환 + 필수/참고 이미지 스마트 처리:**
  - 전 슬롯(`thumb`, `1단`, `3단`, `4단`) `🇰🇷 이미지 생성 설명 (한글)` 기본 노출 + 영문 토글 보조 + 개별 `[🎨 이 슬롯 사진 생성]`(경로 A: `dirty_ko === false` & `prompt_en` 존재 시 번역 호출 0건 즉시 생성 / 경로 B: `dirty_ko === true` 수동 수정 시 `translateKoreanPromptForSlot` ➔ `buildSmartLocalKoToEnPrompt` 자동 변환 후 생성).
  - `must_use_images` 자동 맞춤 배치(세로형 `w/h < 0.92` 또는 `인물/대표` ➔ 4단 `profile_card` `pos_y: 8%` 자동 전환; 가로/정방형 ➔ 1단/3단 `4:3`/`auto`) + `📌 파트너 필수 사진 적용됨 (실수 덮어쓰기 방지)` 보호 배지. `reference_images` 자동 삽입 0건 + `[📋 이미지 클립보드 복사]`(`ClipboardItem` PNG Blob) & `[⬇ 원본 저장]`.
- **4. [수술 4] 4단 `profile_card` 레이아웃 · 무손실 크롭 제어 · 76px 대형 24종 SVG & 5단 아이콘 분리:**
  - 4단 `wide` / `profile_card`(좌 `340×440` 세로 인물 + 우 `48px` 이름·`36px` 배지·`40px` 소개글, 전 텍스트 `≥ 36px` 유지) 전환 및 전 슬롯 `frame_ratio`(`16:10`/`4:3`/`auto`)·`pos_x`/`pos_y`/`zoom` 슬라이더 + `html2canvas` 캡처 전 `bakeVisualSlotCropsForCapture` 오프스크린 크롭 베이킹.
  - `76×76px`(1단/4단) · `74×74px`(2단) 배지(`38×38px`, `stroke-width="2.7"`), 5단 딥 그린 캡슐 외부 `62×62px` 원형 SVG 배지 분리, Gemini 스킬 1:1 대응 **24종 SVG 아이콘 레지스트리** 완비.
- **5. 파일 잠금 · 캐시 갱신(`?v=5.1.0`) · 전 10대 테스트 스위트 & 헤드리스 Chrome CDP 시각 검수:**
  - 잠금 4종(`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Proposal.html`, `Backend_Proxy.gs`) **`git diff` 0바이트** 무변경 엄수.
  - 신규 `tests/test_v51_step2_cockpit_hitl.js`(**54/54 PASS**) 포함 전 10대 자동화 테스트 스위트 **1,016/1,016 PASS (0 FAIL)** + 헤드리스 Chrome CDP(`1440×900` 콘솔/5대 탭/알림톡 프리뷰 + `360px` 모바일 신청페이지·4단 `profile_card` 0 head-crop·5단 행 텍스트·62px 분리 SVG) 실측 및 시각 검수 **100% PASS**.

### 다음 세션 체크리스트
- [ ] **1순위 — 우측 모니터 Gemini 스킬(`gomawartalk-ai-director` v5.1) 최종 실전 E2E 드라이런:**
  1. `InterviewBot.html` V5.1-Step1에서 생성한 무손실 JSON을 `LandingBuilder.html` V5.1-Step2에 로드 ➔ `[📋 5탭 브리핑 복사]` ➔ 우측 Gemini 스킬에 붙여넣기 ➔ 출력된 `gmt-hitl-v5.1` JSON을 고정 콘솔에 붙여넣어 `[⚡ 명령어 적용]` ➔ 개별 슬롯 AI 사진 생성 및 ZIP 다운로드까지 전 구간 리허설
- [ ] **2순위 — Google Apps Script (`Backend_Proxy.gs`) 새 버전 배포 & 원격 저장소(`origin/master`) Push:**
  1. V4.8.1 듀얼 프로토콜 이미지 라우팅 + V5.0 `enforceKoreanImagePrompt_()` 실서버 활성화
  2. GitHub Pages 실서버(`InterviewBot.html` + `LandingBuilder.html`) 최종 확인
- [ ] **3순위 — 기존 P0 과제:** `Backend_Proxy.gs` 카카오 로그인 `phone_number` 폴백 정밀 파싱 및 모바일 `-401` 유동 IP 영구 해결
- [ ] **4순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 24. [2026-12-05 V5.1.1 마감] `InterviewBot.html` & `RagInterviewEngine.js` UI/UX 핀셋 정돈 (`?v=5.1.1`)

### 완료된 기능
- **`[×]` 닫기 & 3D `?` 플로팅 오브:** `#btn-loading-cancel` `32×32px` 원형 `[×]` SVG(`aria-label="닫기"`), `#flt-fab` `44×44px` 3D 블루 구체 + 화이트 3D `?` SVG(`<textarea>` 포커스 중 `opacity:0; pointer-events:none`, 하단 `[상세/수정]` 비간섭 여백 확보).
- **3대 방향 라벨 & 1일 뒤 기본 간격:** 요약 카드·로딩·프롬프트·폴백 라벨을 `① 타깃 고객`·`② 핵심 제안`·`③ 최종 목표`로 통일(`연결 목적` 0건), `4/5` 기본 간격 `1일 뒤` 전환 및 명시 주기(`7/2/3/10일`) 우선 반영(`메시지로부터`, `발송합니다.` 띄어쓰기 교정).
- **브랜드명 선행 수집:** `② 방향 잡기` 첫 말풍선에서 `브랜드명(상호·기관명)` 수집(선행 `@` 제거, API 0회·7회 미차감, 35자+ 장문은 즉시 분석 직행) ➔ 로딩 배지·`3/5~5/5` 인사말·완료 배지·아이덴티티 입력칸·`assembleCampaign()` JSON 연동 (`test_v51_step1_interviewbot_hitl.js` 104/104 PASS, 잠금 3종 무변경).

---

## 25. [2026-12-06 V5.1.2 마감] V5.1.1 전체 회귀 검증(10대 스위트 1,047/1,047 PASS) 및 헤드리스 Chrome 모바일(`360×800` · `390×844`) 시각 폴리싱 (`?v=5.1.2`)

### 완료된 기능
- **3D `?` 구체 오브 조형 고도화 & 전 화면 0px 겹침 도킹 (`InterviewBot.html`):**
  - `.flt-fab::before` 상단 좌측 스페큘러 광택 하이라이트 + 3중 레이어(딥인디고 드롭섀도·쿨블루 베벨·`3.3` 화이트 베지어 곡선·점) SVG 정교화.
  - `<textarea>`/`<input>` 포커스 시 JS(`focus`/`focusin`) + CSS `:has(:focus)` 이중 숨김(`opacity: 0; pointer-events: none; transform: scale(0.85)`) 적용 및 포커스 해제 시 복귀 확인.
  - `③ 채우기 1/5~5/5`(`.sheet-footer` `padding-right: 56px`) 및 `4~5단계`(`.sticky-cta-bar` `padding-right: 70px`) 하단 CTA 우측 레일에 `12px` 간격·세로 중앙 도킹(`syncFloatingButtonPosition()`)해 `[편집]`/`[삭제]` 카드 및 `채우기 완료` `[상세/수정]` 버튼과의 겹침을 전 스크롤 구간에서 `0px` 달성.
- **`360px` 1줄 타이포 밸런스 · 상단 브랜드 배지 · 띄어쓰기·주기 확장 (`InterviewBot.html`, `engines/RagInterviewEngine.js`):**
  - `.chat-bot-bubble.is-summary-card` 폭 `94%` 및 `.dir-sub-hint` `letter-spacing: -0.03em; white-space: nowrap;` 보정으로 `360px`에서 3대 방향 라벨·부제 3건 모두 1줄(`height 18px`, `overflow 0px`) 실측 검증.
  - `채우기 완료` 상단 히어로 카드(`.sum-hero-badges`)에 `#summary-brand-name-badge`(`「고마워톡」`) 배치, `4/5` 앵커 카드 `신청 시점으로부터` 띄어쓰기 교정, `extractExplicitIntervalDays` 확장(`7일 후`/`3일 주기`/`10일 뒤`/`2일 후`), `resetInMemorySessionAndDraftState` 상태 초기화 보완.
- **캐시 갱신(`?v=5.1.2`) · 파일 잠금 · 전 10대 스위트 & Chrome CDP 모바일 검수:**
  - 잠금 3종(`LandingBuilder.html`, `Proposal.html`, `Backend_Proxy.gs`) `git diff` **0바이트** 엄수.
  - **전 10대 자동화 테스트 스위트 1,047/1,047 PASS (0 FAIL)** (`test_v51_step1` 112/112, `test_v51_step2` 54/54, `test_v50` 103/103, `test_v491` 56/56, `test_v49` 107/107, `test_v48` 139/139, `test_v47` 52/52, `test_v46` 110/110, `test_v45` 78/78, `test_v40` 236/236) + 헤드리스 Chrome CDP(`360×800` & `390×844`) 6대 핵심 화면 실측·스크린샷 검수 **100% PASS** (`docOverflow === 0`, `gapCtaToOrb === 12px`).

### 다음 세션 체크리스트
- [ ] **1순위 — 원격 저장소(`origin/master`) Push & 실물 스마트폰(`360~390px`) GitHub Pages 검수:** `InterviewBot.html` V5.1.2(`?v=5.1.2`) ↔ `LandingBuilder.html` V5.1-Step2 ↔ Gemini 스킬 E2E 드라이런
- [ ] **2순위 — `Backend_Proxy.gs` 실서버 배포 확인 및 카카오 `phone_number` / 모바일 `-401` P0 과제 점검**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 26. [2026-12-06 V5.2 완료] 조종석 유료 이미지 API 완전 제거 · 초기 5탭 초안/버그 교정 · 프리뷰 클릭 단일 비주얼 스튜디오(순수 마우스 휠/드래그 Adjust · `Ctrl+V` 투입) · 필수/참고 복사·추가 · 현재 탭 전용 Gemini 콘솔 (`LandingBuilder.html` `?v=5.2.0`)

### 완료된 기능
- **[수술 1] 유료 이미지 생성 API 완전 제거 (과금 원천 차단):**
  - 탭 1 다크 요약 바 `[AI 실사 이미지 자동 채우기]`, 슬롯별 `[🎨 이 슬롯 사진 생성]`/`[🎨 전체 비주얼 AI 일괄 생성]`, 영문 프롬프트 토글 및 구버전 `#ai-img-modal` 완전 삭제 + 전 레거시 이미지 생성 함수 하드 가드 적용(`fetch` 및 유료 이미지 API 호출 **0건**).
- **[수술 2] 초기 5탭 완성형 초안 즉시 세팅 & 기존 바인딩 버그 2건 교정:**
  - 파트너 JSON 로드 즉시 5탭 초안 + 4개 슬롯별 맞춤 한글 장면 설명 `prompt_ko` 자동 세팅.
  - **버그 교정 A:** `isSlotMustUseActive()` 기준 정립으로 `source === "must_use"` + 유효 이미지 매핑 슬롯에만 보호 배지 표시(Gemini `source: "ai"` 지정 시 과거 배지/이미지 정상 해제), 빈 슬롯은 캡처 제외(`data-html2canvas-ignore="true"`) 에디토리얼 플레이스홀더 카드 렌더링.
  - **버그 교정 B:** `syncBlock4LayoutToggleUI()`로 `section4_trust.layout` (`wide` ↔ `profile_card`) 활성 상태를 메인 바·단일 스튜디오 팝업 양쪽에 100% 동기화.
- **[수술 3] 프리뷰 사진 클릭 『단일 비주얼 스튜디오 팝업』 (`#visual-slot-studio-modal`):**
  - 상단 3단 슬롯 제어 박스(`#vslot-control-deck`) 및 전 파일 `input[type="range"]` 슬라이더 **0개** 완전 제거.
  - 4개 프리뷰 슬롯(`thumb`, `1단`, `3단`, `4단`) 클릭 시 단일 팝업 오픈: 비율 칩(`16:9`·`4:3`·`3:4`·`1:1`·`원본 비율`), `Ctrl+V` 이미지 즉시 투입·드래그 앤 드롭·파일 선택·꼭 넣을 사진 빠른 칩, 순수 마우스 `pointer` 드래그 + `wheel`(`{ passive: false }`, `100%~220%`) 확대/축소, 빈틈 방지 수학적 경계 클램프(`computeSlotCropGeometry`) 및 `bakeVisualSlotCropsForCapture` 1px 동일 베이킹, 한글 단독 입력칸 + `[📋 제미나이 그림 생성용 복사]` 완비.
- **[수술 4] `📌 꼭 넣을 사진` & `👀 참고용 이미지` 클립보드 복사 · 직접 추가 완비:**
  - `must_use_images` 카드에도 `[📋 이미지 복사]`(`ClipboardItem` PNG)·`[⬇ 저장]`·`[×]` 삭제 추가, 양쪽 박스 상단 `[+ 사진 추가]` 및 박스 선택 후 `Ctrl+V` 클립보드 이미지 직접 추가(1,200px 자동 압축) 구현.
- **[수술 5] 『현재 탭 전용 브리핑 복사』 단일 버튼화 & 탭별 독립 조종:**
  - 단일 동적 버튼(`#btn-copy-gemini-brief`: `📋 현재 탭(1.신청페이지~5.날짜지정 알림톡) 브리핑 복사`)으로 일원화, V5.2 3단 브리핑(타 탭 데이터 0건, 실시간 `current_tab_json` Base64→`"[IMAGE_SET]"`), 단일 탭 JSON 적용 시 타 4탭 무변경·기존 슬롯 사진/로고 보존·대상 탭 자동 전환·10단계 `Undo`·`v5.1` 하위 호환 완성.
- **검증 및 파일 잠금:**
  - 잠금 4종(`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Proposal.html`, `Backend_Proxy.gs`) **`git diff` 0바이트** 엄수.
  - 신규 `tests/test_v52_cockpit_studio_overhaul.js`(**64/64**) 포함 **전 11대 테스트 스위트 1,111/1,111 PASS (0 FAIL)** + 헤드리스 Chrome CDP(`1440×900` & `360px`) 실제 `Ctrl+V`/휠 115%/드래그/베이킹 픽셀 검증(워터마크 `0px`, 빈 흰 가장자리 `0px`) **100% PASS**.

### 다음 세션 체크리스트
- [ ] **1순위 — 우측 웹 Gemini(`gomawartalk-ai-director`) ↔ `LandingBuilder.html` V5.2.1 실전 E2E 드라이런:** 탭 1~5별 현재 탭 브리핑 복사 ➔ 단일 탭 JSON 패치 ➔ 프리뷰 클릭 비율별(`3:4` 포함) 하이브리드 프롬프트 복사 ➔ 웹 Gemini 단일컷 실사 생성 확인 ➔ 팝업 `Ctrl+V` 붙여넣기·휠 115% 워터마크 제거 ➔ ZIP 다운로드 전 구간 리허설
- [ ] **2순위 — 원격 저장소(`origin/master`) Push & GitHub Pages 실서버 확인 + `Backend_Proxy.gs` 실서버 배포 점검**
- [ ] **3순위 — 카카오 `phone_number` / 모바일 `-401` P0 과제 점검 및 Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 27. [2026-12-07 V5.2.1 완료] 비주얼 스튜디오 `3:4` 분할·깨진 글자 원천 차단 하이브리드 복사 가드 & 초기 `prompt_ko` 순화 (`LandingBuilder.html` `?v=5.2.1`)

### 완료된 기능
- **[패치 1] 비율 칩 연동 『한글 장면 + 영문 촬영·분할방지 가드』 하이브리드 복사 포맷 (`buildGeminiImagePromptCopyText`):**
  - `<textarea id="vstudio-prompt-ko">` 1칸 유지 및 비율 칩(`16:9`·`4:3`·`3:4`·`1:1`·`원본 비율`) 전환 시 사용자 한글 원문 100% 보존.
  - 기존 분할·여백 충돌 유발 문구(`크롭 및 여백 조정이 편하도록`, `사방 가장자리 여백`, 무조건 `정수리 위 25%`) 완전 제거.
  - 선택 비율별 영문 `ratioDirective`(`3:4` 상하 분할·split-screen·diptych 금지 포함) + 단일 풀블리드·글자/체크리스트 선 금지 + `thumb` 전용 우측 1/3·좌측 45% 여백 영문 가드 결합 출력.
- **[패치 2] 실시간 비율 연동 상태 안내 UI (`#studio-ratio-sync-hint`):**
  - 팝업 하단에 현재 선택 비율 칩과 즉시 동기화되는 1줄 상태 배지(`16:9`/`4:3`/`3:4`/`1:1`/`auto`) 추가.
- **[패치 3] 초기 추천 `prompt_ko` 인쇄물 단어 순화 (`buildKoreanSlotPrompt`):**
  - `체크리스트`/`설문지`/`안내문` 표현 제거 ➔ `글자 없는 깔끔한 그림책`, `깨끗한 무지 노트` 등 시각 소품으로 교체.
- **검증 및 파일 잠금:**
  - 잠금 4종(`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Proposal.html`, `Backend_Proxy.gs`) **`git diff` 0바이트** 엄수.
  - `LandingBuilder.html` 버전 배지 `V5.2.1` / 캐시 쿼리 `?v=5.2.1` 갱신, 전 11대 자동화 테스트 스위트 **1,114/1,114 PASS (0 FAIL)** (`test_v52_cockpit_studio_overhaul.js` 67/67).

---

## 28. [2026-12-07 V5.2.2 완료] 『💛 공감·스토리형 (`empathy_story`)』 실전 출력 5대 시각·레이아웃 결함 교정 · 4단 `wide` 자격·이력 보드 상시 노출 & AI 원장님 프로필 · 스튜디오 『✨ 워터마크 1초 컷』 (`LandingBuilder.html` `?v=5.2.2`)

### 완료된 기능
- **[수술 1] 1단 약속 카드 단일 행 유지 & 흰 카드 고대비 강조 교정 + 웨이브 경계 `1px` 흰 실선 제거:**
  - `.lb.hero` 연노랑 강조 스코프를 어두운 배경 요소로만 한정하고, 흰색 약속 카드(`.hero-overlap-card`) 내부 본문 `#1E293B` + `.hl-em`/`strong`/`b` 고대비 `--brand-card-em` (`computeBrandHarmonyTokens().cardEm`, WCAG `>= 7:1` 보장, `#1E3932` 실측 `15.28:1`) + 브랜드 틴트·하단 밑줄·`keep-all` 적용(심플 단일 행 구조 유지).
  - `.lb.hero` 하단 `180deg` 솔리드 `gradEnd` 평탄화 + `.lb+.lb{margin-top:-2px}` + `.lb-divider` 상하 `-2px` 오버랩 및 풀블리드 `<rect>`/`y=88` 확장으로 `1,000px` 캡처 히어로-웨이브 경계 흰 실선 **`0px`** 달성.
- **[수술 2] `empathy_story` 2·3·5단 시각 리듬 및 모바일 줄바꿈 정돈:**
  - 2단 공감 체크 지그재그 오프셋 제거 ➔ 3개 카드 반듯한 일자 좌우 정렬(`painLeftDiff: 0`, `painWidthDiff: 0`) + 하단 다크 브릿지 박스 `keep-all` 균형 패딩.
  - 초기 기본 슬롯 비율 리듬 최적화: **1단 Hero `16:9` ➔ 3단 실천 가이드 `4:3` ➔ 4단 진심 동행 `4:3`(AI 인물) / `auto`(실물 `must_use` 와이드)** (스튜디오 수동 `3:4`/`1:1` 변경 유지).
  - 5단 안내 표 좌측 배지 컴팩트 고정 폭(`min-width: 168px`, `flex-shrink: 0`) + 우측 `value` 가용 폭 확장(`586px`, `44px` Pretendard, `keep-all`)으로 15~18자 문구 3행 모두 1줄(`59px`) 표시 달성.
- **[수술 3] 4단 `진심 동행` `wide`/`profile_card` 양쪽 자격·이력 보드 상시 노출 & AI 원장님 프로필:**
  - `wide` 모드에서도 ① 이름(`profile.name`) ➔ ② 핵심 자격 배지(`profile.badges`, `BCBA`/`QBA`/`KBA` 등 최대 6개) ➔ ③ 임상·경력 이력(`profile.bio`) ➔ ④ 철학 인용문(`stat_highlight`/`profile.quote`) 4대 계층 전수 렌더링(빈 필드만 조건부 숨김).
  - `extractPartnerProfileFromCampaignData()` 신설로 초기 JSON 로드 시 인터뷰 원문·파트너 소개의 자격증·학위·임상 경력 자동 추출 보강.
  - 실물 사진 부재 시(`source: "ai"`) 4단 초기 `prompt_ko`를 따뜻한 한국인 원장님/대표 전문가 1인 상반신 인물 프로필 실사로 세팅(비의료 의사 가운·청진기 배제 가드 유지, `must_use_images` 첨부 시 최우선 매핑 유지).
- **[수술 4] 스튜디오 팝업 `[✨ 워터마크 1초 컷]` (`#btn-studio-watermark-cut`) 추가:**
  - `[↺ 정위치 초기화]` 옆 버튼 1클릭(`applyStudioWatermarkCut`) 시 `zoom = Math.max(114, curZoom)` + `pos_x = 0, pos_y = 0` 즉시 적용(우측·하단 `>= 12.28%` 워터마크 구간 프레임 외곽 제거, 빈틈 `0px`), 상태 캡슐(`현재 114% · 워터마크 컷 적용`)·팝업·본문 프리뷰 동시 반영 + 직후 드래그 얼굴 높이 미세 조정 및 `bakeVisualSlotCropsForCapture()` 1:1 베이킹 완결.
- **검증 및 파일 잠금:**
  - 잠금 4종(`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Proposal.html`, `Backend_Proxy.gs`) **`git diff` 0바이트** 엄수.
  - 신규 `tests/test_v522_empathy_story_polish.js`(**51/51 PASS**) 포함 **전 12대 자동화 테스트 스위트 1,165/1,165 PASS (0 FAIL)**.
  - 헤드리스 Chrome CDP(`1440×900` & `1,000px` `html2canvas` 캡처) 청라ABA(`empathy_story`) 실측/육안 검수 + `thumb`/`slot 1` 워터마크 컷 베이킹 캔버스 픽셀 전수 검사(워터마크 픽셀 **`0`개**, 빈 여백 픽셀 **`0`개**) **100% PASS**.

### 다음 세션 체크리스트
- [ ] **1순위 — 나머지 3대 설득 유형(`권위·전문가형`, `혜택·상품판매형`, `이벤트·모집형`) 실전 출력 검수 및 우측 웹 Gemini ↔ `LandingBuilder.html` V5.2.3 풀 E2E 드라이런**
- [ ] **2순위 — 원격 저장소(`origin/master`) Push & GitHub Pages 실서버 확인 + `Backend_Proxy.gs` 실서버 배포 점검**
- [ ] **3순위 — 카카오 `phone_number` / 모바일 `-401` P0 과제 점검 및 Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 29. [2026-12-07 V5.2.3 완료] 조종석 프리뷰 ↔ `html2canvas` JPG 3대 렌더링 불일치 제거 (`안 A` 순수 Bold · 실 DOM `.pain-accent-bar` · 웨이브 0px 이음새) & 4단 초안 `bio` URL/중복 괄호 정제 (`LandingBuilder.html` `?v=5.2.3`)

### 완료된 기능
- **[패치 1] 1단 약속 카드 & 2단 공감 카드 『안 A — 초심플 고대비 Bold』 통일:**
  - `.hero-overlap-card` 및 `.lb.pain` 카드 내부 `.hl-em`/`strong`/`b`/`.pain-key-hl`/`.pain-auth-hl`에서 `html2canvas` 글자 덮임·줄바꿈 누락을 유발하던 `linear-gradient` 형광펜, 배경 박스, `border-bottom` 밑줄, 패딩, 그림자를 전면 제거(`background: transparent !important; background-image: none !important; border: none !important; padding: 0 !important; box-shadow: none !important;`).
  - 순수 고대비 타이포그래피 **`color: var(--brand-card-em)` (WCAG 7:1+) + `font-weight: 800`**으로 통일하고, 일반 카드 본문(`.hero-spec-v`, `.lb.pain .li-text`)을 `#334155` + `font-weight: 500`으로 조정해 2줄 이상 줄바꿈 시에도 조종석과 `html2canvas` JPG가 1px 오차 없이 동일 렌더링.
- **[패치 2] 조종석 프리뷰 ↔ 다운로드 이미지 시각 불일치 2곳 제거:**
  - **웨이브 경계선 상·하단 회색 가로선 `0px` 제거:** `renderSectionDividerSvg()` 풀블리드 `<rect>` 제거 및 상·하단 분리 패스(`y=-4` / `y=90`) + `viewBox="0 0 1000 86"` + `.lb-divider` `border: none; outline: none; box-shadow: none` + `.lb.pain`/`.lb.solution`/`.lb.trust`/`.lb.cue` 상단 `12px` 경계색 매칭 그라데이션으로 축소(`scale()`) 프리뷰와 `html2canvas` JPG 양쪽 모두 1px 실선 완전 소멸.
  - **2단 공감 카드 좌측 포인트 바 곡선 깨짐 해결:** `.pain-bubble-empathy`/`.pain-card-authority`에서 `border-left: 8px` 제거 ➔ `position: relative; overflow: hidden;` + 카드 첫 자식 실 DOM `<span class="pain-accent-bar" aria-hidden="true"></span>`(`width: 8px; background: var(--brand-primary, var(--brand));`) 적용 및 `--brand-primary` CSS 변수 동기화로 좌측 상·하단 라운드 클리핑 완벽 구현.
- **[패치 3] 4단 `extractPartnerProfileFromCampaignData()` 초안 `bio` URL 및 중복 괄호 정제:**
  - `sanitizeBioText()`로 클릭 불가능한 URL(`https?://...`, `www....`)과 이미 `profile.badges`에 추출된 중복 자격 괄호 표기(예: `(BCBA, QBA, KBA)`) 자동 제거·공백 정돈, 및 `bioSources` 분리로 마지막 `raw_interview_log` 항목 누락 버그 함께 교정.
- **검증 및 파일 잠금:**
  - 잠금 4종(`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Proposal.html`, `Backend_Proxy.gs`) **`git diff` 0바이트** 엄수.
  - `tests/test_v522_empathy_story_polish.js`(**55/55 PASS**) 포함 **전 12대 자동화 테스트 스위트 1,169/1,169 PASS (0 FAIL)**.
  - 헤드리스 Chrome CDP 청라ABA(`empathy_story`) 실측/육안 대조: 1·2단 6개 `.hl-em` 전원 `backgroundImage === "none"`, `backgroundColor === "rgba(0, 0, 0, 0)"`, `borderBottomWidth === "0px"`, `fontWeight === 800`, 웨이브 상·하단 회색 실선 `0px`, 2단 좌측 포인트 바 라운드 깨짐 `0건`, `bio` 내 `http`/`www.`/`(BCBA, QBA, KBA)` `0건`, 조종석 ↔ `html2canvas` JPG 100% 일치 확인.

### 다음 세션 체크리스트
- [ ] **1순위 — 나머지 3대 설득 유형(`권위·전문가형`, `혜택·상품판매형`, `이벤트·모집형`) 실전 출력 검수 및 우측 웹 Gemini ↔ `LandingBuilder.html` V5.2.3 풀 E2E 드라이런**
- [ ] **2순위 — 원격 저장소(`origin/master`) Push & GitHub Pages 실서버 확인 + `Backend_Proxy.gs` 실서버 배포 점검**
- [ ] **3순위 — 카카오 `phone_number` / 모바일 `-401` P0 과제 점검 및 Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 30. [2026-12-07 V5.2.4 완료] Pretendard 서체 단일화 · 왼쪽 세로 띠 0% 『🎨 디자인 테마 3종』(`soft_card` / `editorial_sheet` / `hairline_frame`) & JSON 적용 시 『🔒 내 사진·비율·구도 보호』 하드 락 (`LandingBuilder.html` `?v=5.2.4`)

### 완료된 기능
- **[수술 1] `🔤 폰트 테마` 폐지 ➔ Pretendard 단일 서체 고정 & `🎨 디자인 테마:` 3종 드롭다운 신설:**
  - 구형 외부 폰트(`GmarketSans`, `SCoreDream`, `MaruBuri`, `SUITE`)와 `[data-font-theme]` 드롭다운을 전면 제거하고, 신청페이지(`.lb`)와 썸네일(`500×280`) 전체 서체를 `'Pretendard Variable', 'Pretendard', -apple-system, BlinkMacSystemFont, 'Malgun Gothic', sans-serif` 하나로 단일 고정(`500`/`600`/`700`/`800` 굵기 대비).
  - 1,000px 툴바에 **`🎨 디자인 테마:`** (`#sel-design-theme`, `S.designTheme` / `brand.design_theme`, 기본값 `"soft_card"`) 3종 드롭다운 배치 및 `current_tab_json` · Gemini JSON 명령어 양방향 연동(과거 `font_theme`/`fontTheme` 키 무오류 무시).
- **[수술 2] 왼쪽 세로 색깔 띠(`.pain-accent-bar` · `border-left: 4~10px`) 100% 퇴출 & 3종 고급 에디토리얼 테마 구현:**
  - 2단 공감 카드·3단 스텝 카드·4단 바깥 프로필/스탯 카드·4단 안쪽 인용 박스·4단 혜택 카드에서 모든 좌측 세로 색깔 띠를 완전 제거하고 `applyBrandColorHarmony()` 브랜드 `rgba()` 토큰 기반 3종 테마(`soft_card` 톤온톤 소프트 카드 + 크림 인용면/`“` 오픈 따옴표 · `editorial_sheet` 1장 통합 시트+`01/02/03`+수평선+`40×2px` 노박스 인용문 · `hairline_frame` 무그림자 `1.5px` 프레임+상단 `3px` 탑 라인+아웃라인 배지+상하 헤어라인 인용문) 구현 및 `안 A` 순수 Bold 유지.
- **[수술 3] 스튜디오 사진 투입 시 `source: "custom"` 즉시 전환 & 콘솔 `🔒 내 사진·비율·구도 보호` (`#chk-lock-visual-state`, 기본 ON) 하드 락:**
  - 4개 슬롯(`thumb`, `1`, `3`, `4`)에 `Ctrl+V` / PC 파일 업로드·드롭 투입 즉시 `visual_source = "custom"`, `must_use_index = null`, `must_use_protected = false` 전환.
  - `#chk-lock-visual-state` 기본 ON 상태에서 `"mode": "full"`/`"patch"` Gemini JSON 적용 시 4개 슬롯 이미지·`source`·`must_use_index`·`frame_ratio`·`pos_x`/`pos_y`·`zoom`·`watermark_cut`·`show_visual`/`hidden`, 4단 `layout`, `brand.logo` 100% 보호(빈 슬롯 `prompt_ko` 및 텍스트/컬러/디자인 테마/프로필 이력만 반영). 잠금 해제 시에도 이미지 소스 불변 슬롯의 커스텀 크롭 비초기화 + 1클릭 `Undo` 복원 완결.
- **검증 및 파일 잠금:**
  - 잠금 4종(`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Proposal.html`, `Backend_Proxy.gs`) **`git diff` 0바이트** 엄수.
  - 신규 `tests/test_v524_design_themes_and_visual_lock.js`(**41/41 PASS**) 포함 **전 13대 자동화 테스트 스위트 1,210/1,210 PASS (0 FAIL)**.
  - 헤드리스 Chrome CDP(`1440×900` & `1,000px` `html2canvas` JPG) 청라ABA 3종 디자인 테마 실측/육안 검수 및 스튜디오 `Ctrl+V` → `3:4` → 워터마크 컷 → `mode: "full"` JSON 적용 후 무손실 유지 **100% PASS**.

### 다음 세션 체크리스트
- [ ] **1순위 — 나머지 3대 설득 유형(`권위·전문가형`, `혜택·상품판매형`, `이벤트·모집형`) × 3종 디자인 테마(`soft_card` · `editorial_sheet` · `hairline_frame`) 조합 실전 출력 검수 및 웹 Gemini ↔ `LandingBuilder.html` V5.2.4 풀 E2E 드라이런**
- [ ] **2순위 — 원격 저장소(`origin/master`) Push & GitHub Pages 실서버 확인 + `Backend_Proxy.gs` 실서버 배포 점검**
- [ ] **3순위 — 카카오 `phone_number` / 모바일 `-401` P0 과제 점검 및 Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 31. [2026-12-07 V5.2.5 최종 마감 패치 완료] 통이미지 `1,000px` 고화질 경량화(`10MB` 어드민 제한 통과) · 개별 5장 단일 통캔버스 무이음새 슬라이싱(`1px` 경계 실선 0건) · 썸네일 카카오톡 `2:1` OG 안전영역 보정 (`engines/ImageCapturer.js` · `LandingBuilder.html` `?v=5.2.5`)

### 완료된 기능
- **[수술 1] 통이미지 1장(`1,000px`) 고화질 경량화 — 어드민 `10MB` 제한 통과 (`engines/ImageCapturer.js`):**
  - `html2canvas` 2배율(`scale: 2`) 슈퍼샘플링 후 오프스크린 캔버스(`imageSmoothingEnabled: true`, `imageSmoothingQuality: 'high'`, 불투명 `#ffffff` 선채움)에서 고마워톡 표준 **`1,000px` 정밀 리사이즈**(`downsampleToWidth` + `trimOuterSubpixelEdge`).
  - **적응형 JPEG 바이트 상한 루프(`encodeCanvasJpegAdaptive`):** 기본 `image/jpeg` (`q=0.88`) ➔ `4.5MB` 초과 시 `0.82 → 0.76 → 0.70` 단계 하향 ➔ 초장문 페이지도 어드민 한도(`10MB`) 대비 **`8.0MB` 미만** 강제 보장(`_full_1000px.jpg`, ZIP 자동 연동).
- **[수술 2] 개별 5장 분할 다운로드 `1px` 경계 실선 제거 — 단일 통캔버스 정수 슬라이싱 (`engines/ImageCapturer.js` · `LandingBuilder.html`):**
  - 5개 섹션 개별 `html2canvas` 캡처 폐지 ➔ 이음새 없는 전체 통캔버스(`#lc`) **단 1회 렌더링** 후 정수 Y좌표(`Math.round`) 슬라이싱(`computeSeamlessSliceCuts`).
  - 직속 상단 `.lb-divider` 웨이브 패스가 끝난 다음 섹션 상단 단색(솔리드 배경) 안전 지점에서 상·하 `8px` 윈도우 RGB 편차 최소 행 자동 탐색(`pickCleanSolidCutRow`) + `.lb.cue` 하단 배경 `var(--brand-grad-end)` 연속화 ➔ 5장 모두 `1,000px` 불투명 JPEG(`0.90`, 장당 `< 4.0MB` 가드, `_block1.jpg ~ _block5.jpg`).
- **[수술 3] 대표 썸네일(`500×280`) 카카오톡 `2:1` OG 안전영역 보정 (`LandingBuilder.html`):**
  - 다운로드 해상도 `500×280` PNG 유지 + `#thumb .t-in` 패딩 `25px 24px 38px 24px`, 원형 로고 `58×58px`, 타이틀 `line-height: 1.22`(`34~40px`) 재배치로 카톡 상·하 `16px` 크롭(`500×248`) 후에도 상단 로고 `+9px`·하단 타이틀 `+22px` 여유 공간 확보.
  - 조종석 `.thumb-frame` 전용 상·하 `16px` 은은한 점선 안전선 가이드(`#thumb-kakao-safe-guide`, `data-html2canvas-ignore="true"`, `pointer-events: none`, `body.capturing` 숨김) 추가.
- **검증 및 파일 잠금:**
  - 잠금 4종(`InterviewBot.html`, `engines/RagInterviewEngine.js`, `Proposal.html`, `Backend_Proxy.gs`) **`git diff` 0바이트** 엄수.
  - 신규 `tests/test_v525_export_diet_and_kakao_og.js`(**32/32 PASS**) 포함 **전 14대 자동화 테스트 스위트 1,242/1,242 PASS (0 FAIL)**.
  - 헤드리스 Chrome CDP 청라ABA(실사 테스트 사진 4장 주입) 실측·육안 검수: 통이미지 `1000×9521` **`0.84MB`(`878,230B`, `q=0.88`)**, 개별 5장 높이 합 `9521===9521`·상하 `1px` 경계 이상 픽셀 **`0건`**, `500×280` 안전선 누출 **`0px`** 및 `500×248` 카톡 `2:1` 크롭 로고·2줄 타이틀 여유 배치 **100% PASS**.

### 다음 세션 체크리스트
- [ ] **1순위 — 원격 저장소(`origin/master`) Push & GitHub Pages 실서버 확인 (고마워톡 어드민 실제 10MB 업로드 및 카카오톡 공유 실물 테스트)**
- [ ] **2순위 — 나머지 3대 설득 유형(`권위·전문가형`, `혜택·상품판매형`, `이벤트·모집형`) × 3종 디자인 테마(`soft_card` · `editorial_sheet` · `hairline_frame`) 조합 실전 출력 검수**
- [ ] **3순위 — `Backend_Proxy.gs` 실서버 배포 점검 및 카카오 `phone_number` / 모바일 `-401` P0 과제, Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 32. [2026-12-08 긴급 패치 완료] `InterviewBot.html` 카카오 로그인 전용 REST API 키 전환 (`HTTP 401 ip mismatched` 해결)

### 완료된 기능
- **`InterviewBot.html` OAuth 인가 키 통일 및 표준 REST 리다이렉트 전환:**
  - `PARTNER_BOT_CONFIG`에서 기존 `KAKAO_JS_KEY` (`cccf4ab...`)를 인터뷰봇 전용 REST API 키 `KAKAO_REST_API_KEY` (`17227991c476d2ae9519c9c5b9436ab6`, 허용 IP 비움 · 클라이언트 시크릿 비활성화)로 교체.
  - `handleKakaoLoginClick()`을 카카오 JS SDK `Kakao.Auth.authorize` 대신 `https://kauth.kakao.com/oauth/authorize?client_id=...&redirect_uri=...&response_type=code&scope=profile_nickname,profile_image,name,phone_number,plusfriends` 표준 REST OAuth 리다이렉트로 전환해 인가-토큰 키 100% 일치 보장 (`markKakaoOAuthPending()` 120초 핸드셰이크 유지).
- **`Backend_Proxy.gs` 확인 (코드 수정 불필요):**
  - `exchangeKakaoCodeForToken_()`는 하드코딩 없이 `PropertiesService.getScriptProperties().getProperty("KAKAO_REST_API_KEY")`를 읽으며, `KAKAO_CLIENT_SECRET`이 비어 있을 때 `client_secret` 필드를 이미 생략하도록 구현되어 있음.
- **잠금 파일 무변경 엄수:** `LandingBuilder.html`, `Proposal.html`, `engines/RagInterviewEngine.js` `git diff` 0바이트.

### 다음 세션 체크리스트
- [ ] **1순위 (즉시 배포) — GitHub Desktop `Push origin` 실행 + Apps Script `프로젝트 설정 → 스크립트 속성`에서 `KAKAO_REST_API_KEY`를 `17227991c476d2ae9519c9c5b9436ab6`으로 변경(`KAKAO_CLIENT_SECRET` 비움/삭제) 후 LTE/5G 외부 IP에서 카카오 로그인 실테스트**
- [ ] **2순위 — 나머지 3대 설득 유형(`권위·전문가형`, `혜택·상품판매형`, `이벤트·모집형`) × 3종 디자인 테마 조합 실전 출력 검수**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 33. [2026-12-08 관제탑 시트 UX 패치 완료] `파트너캠페인관제탑` 36px·CLIP 고정 · `전화번호|업종` 틀 고정 · `S열` 돋보기(`🔍`) 상세 모달 (`Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs`)

### 완료된 기능
- **`Backend_Proxy.gs` 행 높이 36px · `CLIP` 영구 고정 & `전화번호|업종` 틀 고정:**
  - `enforceCompactControlTowerRow_(sheet, rowIdx)` 공용 헬퍼 추가 및 `파트너캠페인관제탑`·`캠페인접수이력` 모든 쓰기/업데이트 지점(`setupV23ControlTowerSheet`, `appendCampaignHistoryRow_`, `deduplicateControlTowerRows_`, `verifyUserAndQuota`, `handleSubmitCampaign_`, `handleConfirmProposal_`, `postGoogleChatWebhook_`, `recordCircuitBreakerError_`) 자동 연동.
  - `applyControlTowerFreeze_(sheet)` 추가: 4행 헤더에서 `"전화번호"` 열 동적 탐색(기본값 `4`, D열) → `setFrozenRows(4)` + `setFrozenColumns(phoneColIdx)` 적용.
  - `normalizeAllControlTowerRows()` 추가: 기존 전체 행 `36px`·`CLIP`·`middle`·`S열(19열)` 체크박스 일괄 적용 및 `4행 S열` 헤더(`"🔍상세"`, `64px`) 자동 세팅 (`A~R` 18컬럼 및 `P~R` 외부 소켓 인덱스 100% 보존).
- **`Sheet_ControlTower_Magnifier.gs` 신설 (`Backend_Proxy.gs` 공용/단독 겸용):**
  - `onOpen()` 커스텀 메뉴 **`🔍 관제탑 돋보기`** (`🔍 선택한 행 로그·메모 크게 보기` / `📏 행 높이 36px 통일 + 전화번호 틀 고정` / `⚙️ S열 돋보기 클릭 자동열기 설치 (최초 1회)`).
  - `installMagnifierEditTrigger()` 설치형 `onEdit` 트리거 1클릭 자동 등록(중복 제거 포함) 및 `onMagnifierSheetEdit(e)` `S열(19열)` 체크박스 클릭 감지 → 즉시 체크 해제 후 `openRowMagnifierModal_(sheet, row)` 실행.
  - `720×620` HTML 상세 모달(전 출력 텍스트 HTML 이스케이프): 상단 요약 바(실명·등급·세팅확정상태·전화번호·업종·누적/당월 횟수), 제안서(`J열`)/드라이브 JSON(`M열`) 새 탭 바로가기, 고객 1회 수정 메모(`L열`) 강조 카드, 진행상태·회로차단로그(`O열`) 모노스페이스 로그 뷰어(하단 최신 로그 자동 스크롤 + `[📋 전체 로그 복사]` 원클릭 버튼).
- **검증 및 파일 잠금:**
  - 잠금 4개 파일(`InterviewBot.html`, `LandingBuilder.html`, `Proposal.html`, `engines/RagInterviewEngine.js`) **`git diff` 0바이트** 엄수.
  - `Backend_Proxy.gs` 및 `Sheet_ControlTower_Magnifier.gs` Node 구문·백틱 0건·금지어 0건·모의 GAS 단위 테스트 PASS 및 기존 14대 자동화 테스트 스위트 전수 0 FAIL 검증 완료.

### 다음 세션 체크리스트
- [ ] **1순위 (구글 시트 즉시 반영) — `고마워톡_통합관제탑` > `확장 프로그램 > Apps Script`에 `Sheet_ControlTower_Magnifier.gs` 추가(및 `Backend_Proxy.gs` 웹앱 최신 배포) 후 시트 상단 `🔍 관제탑 돋보기` 메뉴에서 `⚙️ S열 돋보기 클릭 자동열기 설치` → `📏 행 높이 36px 통일 + 전화번호 틀 고정` 실행**
- [ ] **2순위 — GitHub Desktop `Push origin` 및 카카오 `KAKAO_REST_API_KEY` 스크립트 속성 적용 후 LTE/5G 외부 IP 카카오 로그인 실테스트**
- [ ] **3순위 — 나머지 3대 설득 유형 × 3종 디자인 테마 조합 실전 출력 검수 및 Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 34. [2026-12-08 완료] `InterviewBot.html` 사진·참고 이미지 `1/5 신청페이지` 단계 통합 · 꼬리(태그) 개편 · 마지막 4번 카드 비파괴 숨김

### 완료된 기능
- **[수술 2] `1/5 신청페이지(tab1_landing)` 사진·참고 이미지 UI 통합 및 UX 개편 (`InterviewBot.html`):**
  - 모호한 `'대표'` 표기(`'인물/대표'`, `'1번 · 대표 메인'`) 제거 및 중립·명확한 태그 칩(`메인/배경`, `본인 프로필`, `로고`, `매장/현장`, `상품/서비스`, `혜택/자료`, `후기/인증`) + 꼬리(태그) 직접 입력 필드(`data-img-custom-tag`) 적용(기존 배열 주석 보존).
  - 꼭 넣을 실제 사진 최대 3장(`MAX_LANDING_MUST_USE_PHOTOS = 3`) 업로드 제한 + 안내 문구 + `✨ 사진이 없어요 — 문구에 맞춰 AI 실사 자동 생성` 토글(`#btn-landing-ai-photo-mode`) 통합(0장 선택 토글 / 1~2장 우선 반영 + 빈 칸 AI 자동 보완 안내 / 3장 완료 표시).
  - 기존 `👀 참고 이미지(reference_images)` 영역 분리 유지(실제 삽입 슬롯 혼입 0건).
- **[수술 3] 마지막 단계(Stage 4) `4. 랜딩에 넣을 실제 사진 / 참고 이미지` 비파괴 숨김 & 순번 자동 정렬:**
  - `INTERVIEW_FEATURE_FLAGS.SHOW_FINAL_STEP_PHOTO_CARD: false` 및 `html.flag-hide-final-photo #stage4-photo-card { display: none !important; }` 적용, `applyFinalStepPhotoCardGuard()` · `syncStage4CardNumbers()`로 노출 카드 순번(`1.`, `2.`, `3.`, ...) 연속 정렬 및 Stage 5 편집 점프 버튼(`✏️ 신청페이지·사진 변경` / `✏️ 로고·컬러 변경`) 정렬.
- **[수술 4] 최종 요약(Stage 5) & 제출 JSON 페이로드 하위 호환 자동 동기화:**
  - `syncLandingPhotosToBrandAssets()` · `enrichMasterPhotoPayload(master)`로 `tab1_landing`의 `must_use_images`·`roleTag`·`reference_images`·`ai_photo_auto`를 `ST.brandAssets` 및 `master.brand_assets`(`partner_photos`, `photo_mode`, `partner_photo_tags`, `partner_photo_meta`, `ai_photo_auto`, `reference_image_count`)·`tabs_5_drafts.tab1_landing`·`meta.hitl_draft_pack`에 자동 동기화.
  - Stage 5 요약 바(`#summary-brand-bar`) 및 `① 신청페이지` 아코디언에 사진 썸네일+`#태그`, AI 실사 자동 보완/생성 상태, 참고 이미지 썸네일·장수 표시.
- **검증 및 파일 잠금:**
  - 잠금 4개 파일(`LandingBuilder.html`, `Proposal.html`, `engines/RagInterviewEngine.js`, `Backend_Proxy.gs`) **`git diff` 0바이트** 엄수 및 직전 커밋(`3851f85`, `7414b2d`) 카카오 REST OAuth · `INTERVIEW_FEATURE_FLAGS` 동작 유지.
  - `InterviewBot.html` 인라인 `<script>` 추출 `node --check` 구문 오류 `0건`, 신규 사진 통합 기능 검증 `30/30 PASS`, 기존 자동화 테스트 스위트 확인 완료.

### 다음 세션 체크리스트
- [ ] **1순위 — GitHub Desktop `Push origin` 실행 후 모바일/PC 실서버에서 `1/5 신청페이지` 사진(0~3장+태그+AI 토글)·참고 이미지 → Stage 4(1~3번 카드만 표시) → Stage 5 요약 → 제출 JSON E2E 실테스트**
- [ ] **2순위 — `고마워톡_통합관제탑` Apps Script에 `Sheet_ControlTower_Magnifier.gs` 반영 및 카카오 `KAKAO_REST_API_KEY` 스크립트 속성 적용 후 LTE/5G 로그인 실테스트**
- [ ] **3순위 — 기존 `test_v46` / `test_v51_step1` 테스트 하네스의 `INTERVIEW_FEATURE_FLAGS` 주입 정합화(선택) 및 Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 35. [2026-12-09 완료] V5.4 통합 관제탑 시트 & 백엔드 5대 구조 개편 (`Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs` · `InterviewBot.html` · `LandingBuilder.html`)

### 완료된 기능
- **PRO 마스터·관리자 역할 분리 및 채널 단위 10회 합산 쿼터 (`Backend_Proxy.gs`, `InterviewBot.html`):**
  - `Starter`/무료 체험은 `마스터` 고정, `PRO`는 정규화 `채널식별키`(`channelKey`) 기준 `마스터`+`관리자` 분리(기존 마스터가 있는 PRO 채널에 타 카카오 계정 합류 시 `관리자` 자동 매핑) 및 월 10회 합산 서버단 강제 검증(11회째 차단).
  - 별도 `최근사용월` 열 없이 `접수일시`(`YYYY-MM-DD HH:mm`)의 `YYYY-MM`에서 월초 리셋 자동 판별. `사용횟수` 열에 `10/10회 (본인 6)` / `10/10회 (본인 4)` 통합 표기.
- **동일 채널 연속 배치 & `마스터(위) ➔ 관리자(아래)` 자동 정렬 (`Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs`):**
  - `sortAndGroupControlTowerRows(sheet)` 구현: 그룹 간 최신 `접수일시` 내림차순 ➔ 동일 채널 내 `👑 마스터`(1) ➔ `↳ 관리자`(2) ➔ 등록 순, 정렬 후 `36px` 행 높이 고정.
  - `verifyUserAndQuota`, `submit_campaign`, `confirm_proposal`, 수동 `onEdit`(`채널명`/`역할`/`플랜`), 메뉴 `[🔄 채널별 마스터→관리자 정렬]` 자동 실행.
- **카톡 닉네임 전면 표시 & 심플 11열(+숨김 `_SYS_META`) 다이어트:**
  - `fetchKakaoProfileByAccessToken_` 및 서명 토큰에 `kakaoNickname` 저장·반환, 메인 시트 `채널명 | 역할 | 성함 | 카톡 닉네임 | 전화번호(5열 틀고정) | 플랜 | 사용횟수 | 세팅상태 | 접수일시 | 상세보기 | 비고` + 숨김 `_SYS_META`(`hideColumns(12)`).
  - 불필요 컬럼(`최근사용월`, `연동플랫폼`, `외부매핑상태`, `잔여크레딧`, 중복 진행상태) 제거.
- **헤더 이름 기반 동적 컬럼 매핑 & 업그레이드된 `[🔍 상세]` 모달 (`Sheet_ControlTower_Magnifier.gs`, `Backend_Proxy.gs`, `LandingBuilder.html`):**
  - 고정 `S열(19열)` 및 `COL_*` 인덱스 완전 제거, `buildRowMagnifierHtml_` 상단 핵심 요약(채널 합산 `마스터 N회 + 관리자 M회 / 총 10회`) · 중단 비즈니스 내용 · 하단 접이식 `<details>` `[⚙️ 시스템·연동 상세]`(`파일 ID` 드라이브 링크, `카카오 ID`, 회로차단/과금, 로그) 통합.
  - 조종석(`LandingBuilder.html`) `list_paid` 응답 100% 하위 호환 확인 및 `↳ 관리자` 배지/메타 연계 보강.
- **무손실 마이그레이션 & 회귀 테스트:**
  - `migrateControlTowerToSimpleV5()` 구현 및 상단 메뉴 `[✨ 관제탑 심플 컬럼 마이그레이션 (데이터 보존)]` 등록(`setupV23ControlTowerSheet`도 V5 스키마 생성).
  - `tests/test_v54_control_tower_overhaul.js` **62/62 PASS**, `test_v45` **78/78 PASS**, `test_v53` **59/59 PASS**, `test_v40` **236/236 PASS**, `test_v491` **56/56 PASS**.

---

## 36. [2026-12-09 V5.4 최종 핫픽스 & 마감 완료] 실서버 V2.3 19열 마이그레이션 누락 근본 수정 · 공백 채널 분리 가드 · 조종석 `V5.4` 배지 갱신 (`Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs` · `LandingBuilder.html` · `tests/test_v54_control_tower_overhaul.js`)

### 완료된 기능
- **[핫픽스 1] 실서버 V2.3 19열 마이그레이션 누락 근본 수정 & 2중 안전장치 (`Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs`):**
  - **2중 안전장치 구축:** 원본 수정 전 `백업_V23_YYYYMMDD_HHmm` 백업 탭 자동 복제(`sheet.copyTo(ss)`) + 변환 전/후 유효 행 수 일치 검증(`afterCount !== beforeCount` 시 덮어쓰기 즉시 중단·경고) 적용(V5 시트 재실행 시에도 안전 동작).
  - **런타임 타입 & 유효 행 판별 보강:** JS `Date` 객체(`Asia/Seoul` `Utilities.formatDate` 우선 + Node UTC+9 폴백), 숫자형 `kakao_user_id`/사용횟수, 체크박스 `Boolean(false/true)` 분리 처리. `실명`, `전화번호`, `kakao_user_id`, `접수일시`, `파일ID`, `드라이브JSON링크`, `고객1회수정메모`, `진행상태·회로차단로그` 등 식별·비즈니스 값 기반 유효 행 판별로 사전 등록 유료 고객·`ADMIN_LOCAL_TEST`·동명이인(`최성민` 다중 행) 100% 보존 및 빈 템플릿 행 정확히 제외.
  - **구 유효성 검사·컬럼 삭제 충돌 해결:** 쓰기 전 `clearDataValidations()`로 구 V2.3 엄격 드롭다운(구 `F열 Pro` · 구 `K열 세팅확정상태` ➔ 현 `K열 비고`) 선제 해제, 병합 셀 등으로 `deleteColumns` 실패 시 13열+ 강제 정리 및 고정 12열 스키마(`buildFixedV5Schema_`) 직렬화로 행 유실 원천 차단.
  - **채널명 자동 복원 & 기존 정보 100% 보존:** `'Pro'` ➔ `'PRO'` 정규화, `파일ID` 존재 행은 `try/catch` 내 드라이브 JSON(`brand.name` 등)에서 `채널명`·`카톡 닉네임` 복원, `채널명` 공백+`업종` 존재+`비고` 공백 시 `[업종: ...]` 표기, `_SYS_META`에 `industry`, `proposalUrl`, `revisionMemo`, `driveLink`, `fileId`, `statusLog`, `totalUsage`, `monthlyUsage`, `lastUsedMonth` 보관.
- **[핫픽스 2] `채널명` 공백 행 독립 분리 가드 & `접수일시` 공백 행 안전 정렬 (`Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs`):**
  - `resolveChannelAndRoleForUser_`, `computeChannelUsageMap_`, `sortAndGroupControlTowerRows`(및 단독 돋보기 동등 함수)에서 공백 `채널명`을 공용 채널 그룹에서 완전 제외하고 행별 고유 폴백 키(`__unassigned_<kakaoId || phone || rowIndex>`)로 독립 처리(사전 등록 PRO 고객 간 쿼터 합산·`↳ 관리자` 강제 전환 차단).
  - `serializeControlRow_`의 빈 `접수일시` 자동 덮어쓰기 제거 및 `Number.isFinite` 기반 `0` 폴백 정렬로 `접수일시` 공백 사전 등록 행이 날짜 행 하단에 원래 등록순으로 안정 배치.
- **[핫픽스 3] 조종석 상단 UI 버전 배지 `V5.4` 갱신 (`LandingBuilder.html`):**
  - 좌측 상단 `고마워톡 조종석 <small>V5.4</small>`로 업데이트 (`gmt-hitl-v5.2`, `GOMAWARTALK_COCKPIT_SPEC` 프로토콜 100% 보존).
- **실서버 미러링 회귀 테스트 & 전체 5대 스위트 통과:**
  - `tests/test_v54_control_tower_overhaul.js` **83/83 PASS** (실서버 V2.3 19열 7행→7행 보존, 자동 백업 탭, 공백 채널 PRO 마스터 독립, `deleteColumns` 오류 복원, 단독 돋보기 패리티, Node 날짜 폴백, 조종석 `V5.4` 배지 포함), `test_v53` **59/59 PASS**, `test_v45` **78/78 PASS**, `test_v40` **236/236 PASS**, `test_v491` **56/56 PASS** (**총 512/512 PASS · 0 FAIL**).

### 다음 세션 체크리스트
- [ ] **1순위 (GAS 실서버 반영) — Apps Script에 최신 `Backend_Proxy.gs` & `Sheet_ControlTower_Magnifier.gs` 반영 및 웹앱 새 버전 배포 ➔ 복원된 `고마워톡_통합관제탑`(V2.3 19열) 시트에서 `[✨ 관제탑 심플 컬럼 마이그레이션 (데이터 보존)]` 실행 ➔ 자동 생성된 `백업_V23_*` 탭과 7행 전원 보존 여부 최종 육안 확인**
- [ ] **2순위 — GitHub Desktop `Push origin` 후 실서버 조종석 `V5.4` 배지 및 `유료 파트너 접수 목록 새로고침`, 카카오 로그인 `카톡 닉네임` 표시 실동작 점검**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**


---

## 37. [2026-12-09 V5.5 마감 완료] 관제탑 ↔ 캠페인접수이력 양방향 워크플로우 & 전 시트 최신 날짜순 정렬 (`Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs` · `LandingBuilder.html` · `tests/test_v55_archive_and_sort_workflow.js`)

### 완료된 기능
- **관제탑 12열(+13열 숨김 `_SYS_META`) 확장 & `완료` ➔ `캠페인접수이력` 이동 (`Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs`):**
  - `CONTROL_HEADERS_V5` / `MAG_HEADERS_V5`에 `상세보기` 바로 오른쪽 `완료` 체크박스 열을 추가(총 12개 노출열 + 13열 숨김 `_SYS_META`, 5열 전화번호 틀고정, 기본 `FALSE`).
  - V5.4 2중 무손실 마이그레이션 안전장치(`백업_V23_YYYYMMDD_HHmm` 자동 복제, `beforeCount !== afterCount` 중단 가드, `clearDataValidations()`, `formatDateKst_`, 공백 `채널명` 독립 격리)를 유지하며 **V2.3(19열) / V5.4(12열) / V5.5(13열)** 어느 상태에서 실행해도 무손실 이관·정규화 완료.
  - `onMagnifierSheetEdit`에서 관제탑 `완료` 체크 시 `archiveControlTowerRowToHistory`(단독 폴백 포함) 실행: `_SYS_META.prevSettingStatus`·`completedAt`(KST) 기록 후 `세팅상태='세팅완료'` 전환 ➔ `캠페인접수이력` 이동(`관제탑 이동=FALSE`)·관제탑 행 삭제·양 시트 최신순 자동 정렬·`36px` 행 높이 유지.
- **`캠페인접수이력` 12열(+`_SYS_META`) 구조 통일 & `관제탑 이동` 복귀 + 조종석 `list_paid` 연동:**
  - `ensureCampaignHistorySheet_` · `migrateCampaignHistoryToSimpleV5_`로 `캠페인접수이력`을 `상세보기 | 관제탑 이동 | 비고 | _SYS_META(숨김)` 13열 스키마로 통일(구형 `캠페인접수이력` 존재 시 `백업_이력_YYYYMMDD_HHmm` 복제 후 무손실 변환).
  - `캠페인접수이력`에서도 `상세보기` 체크박스·메뉴로 동일한 `[🔍 상세]` 모달 지원, `관제탑 이동` 체크 시 `restoreHistoryRowToControlTower`로 원본 메타 보존 복귀(`완료=FALSE`, `'세팅완료'`는 이전 미완료 상태 또는 `'결제·세팅요청'` 복원) 및 조종석 `doGet(action=list_paid)` 즉시 재노출.
- **다중 캠페인 개별 보존 & 양 시트 통합 등급·10회 쿼터 무결성 (`Backend_Proxy.gs`):**
  - `handleSubmitCampaign_`: `fileId` 공백 행(사전등록·최초 로그인)은 제자리 갱신하고, 이미 `fileId`가 있는 기존 캠페인 이후 추가 제출 시 덮어쓰지 않고 **새 활성 캠페인 행으로 추가**(`deduplicateControlTowerRows_`도 동일 `fileId` 중복·빈 `fileId` 중복만 정리).
  - `findUserRowsAcrossSheets_` · `computeCombinedUserAndChannelUsage_`로 관제탑 + `캠페인접수이력` 양 시트 합산 조회 구현: 관제탑 0건 상태에서도 `캠페인접수이력`에서 `PRO`/`Starter`·역할·채널명 승계(`가망고객` 초기화 방지), 고유 `fileId` 중복 제거 + 레거시 보정 기반 당월 합산 쿼터(Starter 2회 / PRO 마스터+관리자 10회) 검증 및 양 시트 `사용횟수` 표기 동기화.
- **전 운영 시트 '최신 날짜 최상단(내림차순)' 정렬 통일 & 조종석 배지 `V5.5`:**
  - 관제탑(`sortAndGroupControlTowerRows`) 1차 채널 최신순 ➔ 2차 마스터(위)/관리자(아래) ➔ 3차 동일 역할 내 최신 `접수일시` 내림차순 정렬.
  - `캠페인접수이력`·`AI토큰과금장부`·`파트너제보함` 등 날짜/일시 보유 전 운영 시트(`sortSheetByLatestDateDesc_`, `sortAllOperationalSheetsByLatestDate`) 내림차순 자동 정렬(백업 탭 `백업_*` 제외) 및 상단 메뉴 **`🔄 전체 시트 최신 날짜순 정렬`** 등록.
  - `LandingBuilder.html` 좌측 상단 배지 `V5.4` ➔ `V5.5` 갱신(`gmt-hitl-v5.2`, `GOMAWARTALK_COCKPIT_SPEC` 보존) 및 `PRD.md` 44절 동기화.
- **테스트 검증 완료 (전 6대 스위트 580/580 PASS, 0 FAIL):**
  - `tests/test_v55_archive_and_sort_workflow.js` **68/68 PASS**, `tests/test_v54_control_tower_overhaul.js` **83/83 PASS**, `test_v53` **59/59 PASS**, `test_v45` **78/78 PASS**, `test_v40` **236/236 PASS**, `test_v491` **56/56 PASS**.

### 다음 세션 체크리스트
- [ ] **1순위 (GAS 실서버 반영) — Apps Script에 최신 `Backend_Proxy.gs` & `Sheet_ControlTower_Magnifier.gs` 반영 및 웹앱 새 버전 배포 ➔ `고마워톡_통합관제탑`에서 `[✨ 관제탑 심플 컬럼 마이그레이션 (데이터 보존)]` 실행(자동 백업 탭 + 12열 `완료` 체크박스 + 구 `캠페인접수이력` 변환 확인) ➔ `[🔄 전체 시트 최신 날짜순 정렬]` 및 `완료` ↔ `관제탑 이동` 양방향 실동작 점검**
- [ ] **2순위 — GitHub Desktop `Push origin` 후 실서버 조종석 `V5.5` 배지 및 `유료 파트너 접수 목록 새로고침`(완료 시 정리 / 관제탑 이동 시 재노출) 실동작 확인**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 38. [2026-12-09 V6.0 마감 완료] 파트너 셀프 수정 루프 & 조종석 클라우드 동기화 (`Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs` · `LandingBuilder.html` · `InterviewBot.html` · `engines/RagInterviewEngine.js` · `tests/test_v60_partner_self_edit_loop.js`)

### 완료된 기능
- **조종석 `[☁️ 최종본 클라우드 반영]` 대형 버튼 · `🔴` 미저장 감지 · 이탈 가드 (`LandingBuilder.html`, `Backend_Proxy.gs`, `RagInterviewEngine.js`):**
  - 최상단 헤더에 대형 `[☁️ 최종본 클라우드 반영]`(`#btn-cloud-save-final`) + `🔴` 미저장 배지 + `[🔗 파트너 전용 수정 링크 복사]` 배치 및 좌측 상단 배지 `V6.0` 갱신(`gmt-hitl-v5.2`, `GOMAWARTALK_COCKPIT_SPEC` 유지).
  - 텍스트·신청폼·알림톡 JSON/변수·설득 스타일·이미지 슬롯 변경 시 즉시 `🔴` 강조 전환, `save_cockpit_final`(관리자 인증 검증) 호출로 드라이브 JSON 덮어쓰기(전송용 사본 이미지만 `1600px` 고화질 WebP/JPEG 경량화, 로컬 PNG/JPG 품질 100% 보존) 및 `_SYS_META.cloudSavedAt` 기록 ➔ `✅ 클라우드 최신 반영됨 (HH:mm)` 전환. 미저장 시 타 건 로드/초기화/`beforeunload` 차단 가드 적용.
- **파트너 진입 경로 2종 (`내 캠페인 함` + `?edit=<fileId>` 직행 링크) & 월별 조회 (`InterviewBot.html`, `Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs`):**
  - `list_partner_campaigns`: 드라이브 파일 열람 0건(양 시트 메타 고속 조회), 최신순 10건 페이지네이션 + `YYYY-MM` 월별 필터 + `[이전 캠페인 더보기]`, PRO 비공백 `channelKey` 팀 공유(`👑 마스터`·`↳ 관리자`) 및 공백 `채널명` 타인 격리 구현.
  - `?edit=<fileId>`(OAuth `state=edit:<fileId>` + 스토리지 복원) 로그인 직후 소유권/동일 PRO 채널 검증(`get_partner_campaign`) ➔ 타인 계정 즉시 `FORBIDDEN` 차단, 조종석 및 관제탑 `[🔍 상세]` 모달에 `[🔗 파트너 전용 수정 링크 복사]` 버튼 탑재.
- **파트너 셀프 수정 에디터 (`InterviewBot.html`, `engines/RagInterviewEngine.js`):**
  - 4탭(`① 신청페이지` `admin_title` 30자 카운터/제한 · `② 신청폼(설문)` 태그/시트 보존 · `③ 알림톡 #{변수}` 고정 템플릿 영역 읽기 전용 잠금 + 카톡 말풍선 실시간 치환 미리보기 · `④ 실사 사진` 자동 압축 교체, AI 재생성·줌/크롭 미노출) + 하단 `[📝 전담 매니저에게 추가 요청 메모]` 구현.
- **세팅 완료 후 '7일(168h) 이내 1회 무료' 차감 엔진 & 원클릭 복제 생성 (`Backend_Proxy.gs`, `InterviewBot.html`, `RagInterviewEngine.js`):**
  - 완료 전(`0회`) / 완료 후 7일 이내 1회차(`0회`, `postCompleteEditCount=1`, `D-N`) / 2회차 이상 또는 7일 초과(`1회` 차감, 잔여 `0` 차단) 4대 분기 및 `_SYS_META.originalCreatedAt` 보존 + `paidRevisionHistory` 월별 합산 쿼터 무결성 완결.
  - `clone_partner_campaign`(`📋 이 내용 복사해서 새 캠페인으로 만들기 (1회 차감)`) 원클릭 복제 접수 지원.
- **수정 제출 시 관제탑 최상단 자동 복귀(`수정요청`) & 조종석 `[✏️ 파트너 수정됨]` 하이라이트 (`Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs`, `LandingBuilder.html`):**
  - `세팅상태` 드롭다운 4종(`미확인`, `결제·세팅요청`, `수정요청`, `세팅완료`) 확장. `submit_partner_revision` 시 이력 행 자동 관제탑 복귀(`세팅상태='수정요청'`, `완료=FALSE`) + 양 시트 최신순 정렬 + `_partner_revision` diff 저장.
  - 조종석 `list_paid` 최우선 주황색 `[✏️ 수정요청]` 배지, 상단 파트너 수정 메모·변경 건수 요약 배너(`#partner-diff-banner`), 변경 필드·사진 옆 `[✏️ 파트너 수정됨]` + `[📋 복사]` 하이라이트 제공.
- **테스트 검증 완료 (전 7대 스위트 645/645 PASS, 0 FAIL):**
  - `tests/test_v60_partner_self_edit_loop.js` **65/65 PASS**, `test_v55` **68/68 PASS**, `test_v54` **83/83 PASS**, `test_v53` **59/59 PASS**, `test_v45` **78/78 PASS**, `test_v40` **236/236 PASS**, `test_v491` **56/56 PASS**.

### 다음 세션 체크리스트
- [ ] **1순위 (GAS 실서버 배포) — Apps Script에 V6.0 `Backend_Proxy.gs` & `Sheet_ControlTower_Magnifier.gs` 반영 및 웹앱 새 버전 배포 ➔ 관제탑 시트에서 세팅상태 `수정요청` 드롭다운 및 `[🔍 상세]` 모달 `[🔗 파트너 전용 수정 링크 복사]` 실동작 확인**
- [ ] **2순위 (GitHub Pages 실서버 E2E) — `Push origin` 후 조종석 `[☁️ 최종본 클라우드 반영]`(`🔴` → `✅`) → `InterviewBot.html?edit=<fileId>` 파트너 셀프 수정 → 관제탑 최상단 `수정요청` 복귀 → 조종석 `[✏️ 파트너 수정됨]` 하이라이트 풀 루프 실테스트**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 39. [2026-12-09 V6.0.1 마감 완료] 전화번호 미등록 계정 접속 차단 + 회원 정보 양 시트 동기화 + 카톡 닉네임 자동 채움 (`Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs` · `InterviewBot.html` · `tests/test_v601_auth_guard_and_member_sync.js`)

### 완료된 기능
- **전화번호 없는(실명 미인증) 카카오 계정 로그인 즉시 차단 (`Backend_Proxy.gs`, `InterviewBot.html`):**
  - `verifyUserAndQuota`에서 카카오 프로필 조회 직후 정규화 전화번호(`isValidPhoneForMatch_`, 9자리 이상 유효 번호, 더미 `01000000000` 제외) 선검증 ➔ 미등록/무효 계정은 양 시트 유령 행 0건 · `userToken` 미발급 상태로 `{ ok: false, success: false, verified: false, allowed: false, code: 'PHONE_NUMBER_REQUIRED', message: '...' }` 즉시 반환.
  - `handleSubmitCampaign_`, `resolvePartnerCallerAuth_` (`submit_partner_revision`, `clone_partner_campaign`, `list_partner_campaigns`, `get_partner_campaign`)에서도 전화번호 누락 토큰/계정의 우회 호출을 동일 차단(바디 전화번호 스푸핑 차단 포함).
  - `InterviewBot.html`: `code === 'PHONE_NUMBER_REQUIRED'` 응답 시 `clearCachedKakaoAndLocalAuthSessions()`로 Kakao SDK 토큰·로컬/탭 세션을 즉시 비워 무한 재시도 방지, `#phone-required-gate` 차단 카드(`"전화번호가 없는 계정입니다"` + `[다른 카카오 계정으로 로그인]`) 노출, 클릭 시 `prompt=login` 강제 계정 전환 인가 URL 호출(`?edit=<fileId>` 진입 시 OAuth `state=edit:<fileId>` 보존).
- **관제탑 ➔ 캠페인접수이력 회원 정보(`채널명`·`역할`·`플랜`) 실시간 & 1클릭 일괄 동기화 (`Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs`):**
  - `onMagnifierSheetEdit`에서 관제탑 데이터 행 `채널명`/`역할`/`플랜` 수정 시 `syncMemberProfileAcrossSheets_` 실행: `kakaoId` 일치 최우선 ➔ 사전 등록 행은 정규화 유효 `전화번호` 폴백(`kakaoId`·`전화번호` 모두 공백인 행은 단독 행만 갱신 격리). 관제탑 타 행 + `캠페인접수이력` 과거 행 전체에 `채널명`·`역할`(`Starter`/`가망고객`은 `👑 마스터` 고정, `PRO`는 `👑 마스터`/`↳ 관리자`)·`플랜` 및 `_SYS_META`(`channelKey`, `role`, `plan`, `tier`) 동기화 후 양 시트 합산 사용횟수 갱신 및 자동 정렬(`sortAndGroupControlTowerRows`, `sortCampaignHistorySheet_`).
  - 상단 `🔍 관제탑 돋보기` 메뉴에 **`🔄 회원 정보(채널·역할·플랜) 양 시트 일괄 동기화`**(`syncAllMemberProfilesToHistoryMenu`, 단독 `Sheet_ControlTower_Magnifier.gs` 폴백 포함) 추가 및 보정 건수 알림창 표시.
- **기존 회원 재로그인/제출/수정 시 `카톡 닉네임` 양 시트 자동 채움(Backfill) (`Backend_Proxy.gs`):**
  - `backfillMemberKakaoNicknameAcrossSheets_` 구현: `verifyUserAndQuota`, `submit_campaign`, `submit_partner_revision`에서 비공백 `kakaoNickname`(`kakao_account.profile.nickname` 우선, `properties.nickname` 폴백) 수집 시 `kakaoId` 우선 ➔ 유효 `전화번호` 폴백으로 관제탑·`캠페인접수이력` 모든 행의 `카톡 닉네임` 셀 및 `_SYS_META.kakaoNickname` 자동 채움(중복 행 0건).
- **테스트 검증 완료 (전 8대 스위트 706/706 PASS, 0 FAIL):**
  - 신규 `tests/test_v601_auth_guard_and_member_sync.js` **61/61 PASS** + `test_v60` **65/65 PASS** + `test_v55` **68/68 PASS** + `test_v54` **83/83 PASS** + `test_v53` **59/59 PASS** + `test_v45` **78/78 PASS** + `test_v40` **236/236 PASS** + `test_v491` **56/56 PASS** (기존 테스트 픽스처 수정 없이 645/645 전원 정합성 통과).

### 다음 세션 체크리스트
- [ ] **1순위 (GAS 실서버 배포) — Apps Script에 V6.0.1 `Backend_Proxy.gs` & `Sheet_ControlTower_Magnifier.gs` 반영 및 웹앱 새 버전 배포 ➔ 관제탑 시트 상단 `🔍 관제탑 돋보기 > 🔄 회원 정보(채널·역할·플랜) 양 시트 일괄 동기화` 1회 실행으로 기존 불일치 이력 정리**
- [ ] **2순위 (GitHub Pages 실서버 E2E) — `Push origin` 후 전화번호 미등록 계정 차단 화면 및 `[다른 카카오 계정으로 로그인]`(`prompt=login`), 기존 회원 재로그인 시 `카톡 닉네임` 양 시트 자동 채움, 조종석→파트너 수정→관제탑 `수정요청` 풀 루프 실테스트**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 40. [2026-12-09 V6.1 마감 완료] 조종석(`LandingBuilder`) UI 다이어트 & '375px 좌측 실물 + 우측 통합 조종석' 레이아웃 전면 개편 (`LandingBuilder.html` · `engines/RagInterviewEngine.js` · `tests/test_v61_cockpit_layout_overhaul.js`)

### 완료된 기능
- **상단 헤더 바 버튼 겹침 근본 해결 & 버전 배지 `V6.1` 갱신 (`LandingBuilder.html`):**
  - 중앙 모드 탭(`.menus`) 겹침 유발 배치 제거 및 `#nav` 2-Row 반응형 플렉스 구조(`.nav-row-primary` + `.nav-row-secondary`, `flex-wrap: wrap`, `ResizeObserver` 동적 `--nav-h` 자동 보정) 적용으로 `1280px~1920px+` 전 해상도 겹침 0% 달성.
  - 좌측 상단 버전 배지 `<small>V6.1</small>` 갱신(`gmt-hitl-v5.2`, `GOMAWARTALK_COCKPIT_SPEC` 100% 호환 유지).
- **불필요한 4대 UI 영역 완전 제거 + 레거시 JSON 하위 호환 (`LandingBuilder.html`):**
  - ① 좌측 사이드바 `🏢 6대 주력 업종 샘플 불러오기`(`#industry`), ② `핀셋 AI 수정 지시창`(`#ai-text`, `ai-send`), ③ 탭 1 하단 `쇼츠(9:16) 자동시작 · 에디터 배경색 · 브랜치(관문형 6-B) 링크 가이드`, ④ 탭 1 하단 `도달 보장 스위치 체크 가이드` 완전 제거.
  - 좌측 사이드바를 `Gemini 마스터 명령어 콘솔` ➔ `파트너/채널 정보` ➔ `유료 파트너 접수 목록` 3단 핵심 구조로 다이어트하고, 구형 필드가 포함된 레거시 JSON 로드/저장 시 null-safe 무오류 호환 검증 완료.
- **탭 1 `① 썸네일 · 신청페이지` 1열/2열 워크스페이스 개편 (`LandingBuilder.html`):**
  - 탭 1 명칭 `① 썸네일 · 신청페이지` 변경(`scope: "tab1_landing"` 유지) 및 1열(`#tab1-row1-grid`: 좌 썸네일 미리보기·타이틀 편집·업로드/초기화/프롬프트 복사/PNG 다운로드 + 우 어드민 등록용 텍스트·30자 카운터·파트너 수정 diff 하이라이트 `#f-title`/`#f-desc`/`#f-apply` 정확 매핑) / 2열(`#tab1-row2-workspace`: 좌 `375px` 단일 실물 뷰 + 우 `position: sticky` 통합 조종 패널) 재편.
  - 구형 배율 전환 버튼(`#zoom-seg`) 제거 및 `375px`(`scale(0.375)`) 단일화, `withCapture()` 추출 시 공식 **`1,000px`** 고해상도 렌더링 파이프라인 100% 보존.
  - 우측 통합 조종 패널(`#tab1-cockpit-panel`)에 ① 설득 스타일·디자인 테마 3종·브랜드 컬러, ② 브랜드 로고 3종 컨트롤, ③ 단별(1단~5단) 비주얼·사진·구도·`must_use`·`frame_ratio`·미니 스테이지 드래그/휠 줌/워터마크 컷·한글 프롬프트 복사, ④ 신청페이지 통이미지(1,000px)/1~5단 분할 추출 액션 통합.
- **로고 3종 컨트롤(교체 · 제거 · `파트너 원본 로고 복구`) (`LandingBuilder.html`, `engines/RagInterviewEngine.js`):**
  - 캠페인 로드 및 `assembleCampaign()` 시 최초 파트너 로고를 `brand._original_partner_logo` / `brand_assets._original_partner_logo`로 자동 박제하고 클라우드 저장/재로드 왕복에도 보존.
  - 로고 교체(`replaceBrandLogo`) ➔ 제거(`clearBrandLogo`) ➔ 클라우드 저장/재로드 후 `[↺ 파트너 원본 로고 복구]`(`restorePartnerOriginalLogo`) 클릭 시 즉시 원복 및 클라우드 dirty(`🔴`) 갱신, 원본 로고 미제출 캠페인에는 `"파트너가 제출한 원본 로고가 없습니다"` 안내 제공.
- **`section2_pain` 렌더링 버그 3종 동시 핫픽스 (`LandingBuilder.html`, `engines/RagInterviewEngine.js`):**
  - ① `editorial_sheet` 테마에서 `.pain-check-badge` / `.pain-check-num-pill` 숨김 처리로 회색+강조색 `01 01` 번호 중복 완전 해소.
  - ② `normalizeSection2PainPatch` 도입으로 `gmt-hitl-v5.2` 패치의 `section2_pain.title`(및 타 섹션 `title` 별칭) ➔ `headline` 매핑 및 문자열 배열 `items` ➔ 기존 아이콘 보존 `{ icon, text }` 객체 배열 자동 정규화 구현.
  - ③ `.lb.pain .li-text` `display: block` 전환 + `#lc .hl-em / strong / b { display: inline }` 적용으로 `**강조**` 뒤 한국어 조사(`이/가/을/를`) 줄바꿈 끊김 원천 차단.
- **테스트 검증 완료 (전 9대 스위트 749/749 PASS, 0 FAIL):**
  - 신규 `tests/test_v61_cockpit_layout_overhaul.js` **43/43 PASS** + `test_v601` **61/61 PASS** + `test_v60` **65/65 PASS** + `test_v55` **68/68 PASS** + `test_v54` **83/83 PASS** + `test_v53` **59/59 PASS** + `test_v45` **78/78 PASS** + `test_v40` **236/236 PASS** + `test_v491` **56/56 PASS**.

### 다음 세션 체크리스트
- [ ] **1순위 (실브라우저 육안 점검 & GitHub Pages 배포) — `Push origin` 후 `1280px~1920px+` 데스크톱 해상도에서 V6.1 2-Row 헤더 비겹침, 1열(썸네일+어드민 텍스트) / 2열(좌 375px 실물 + 우 Sticky 통합 조종 패널), 로고 교체→제거→원본 복구, `editorial_sheet` 2단 단일 번호 및 `**강조**` 조사 인라인 렌더링 육안 확인**
- [ ] **2순위 (GAS 실서버 반영) — Apps Script에 V6.0.1 `Backend_Proxy.gs` & `Sheet_ControlTower_Magnifier.gs` 반영 및 웹앱 새 버전 배포 ➔ 관제탑 시트 상단 `🔍 관제탑 돋보기 > 🔄 회원 정보(채널·역할·플랜) 양 시트 일괄 동기화` 1회 실행**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 41. [2026-12-10 V6.1.1 마감 완료] 카카오 로그인 타임아웃(`signal is aborted`) 속도 최적화 & 한글 닉네임 `'???'` 인코딩 버그 핫픽스 (`Backend_Proxy.gs` · `InterviewBot.html` · `engines/RagInterviewEngine.js` · `tests/test_v611_login_fastpath_and_utf8_nickname.js`)

### 완료된 기능
- **한글 카톡 닉네임 `'???'` 깨짐 근본 수정 & 기존 `'???'` 양 시트 자동 복구 (`Backend_Proxy.gs`, `InterviewBot.html`):**
  - `getUtf8Charset_()`(`Utilities.Charset.UTF_8`) 도입 및 `signUserToken_`, `verifyUserToken_`, `verifyPartner` 내 문자열 인코딩·HMAC 서명 전수 UTF-8 강제(기존 ASCII 토큰 호환 유지), `fetchKakaoProfileByAccessToken_` 포함 모든 `UrlFetchApp.fetch` 응답 읽기에 `getContentText("UTF-8")` 전수 명시.
  - `sanitizeCorruptedText_(val)` 신설(`/^\?+$/` 및 `\uFFFD` 오염값 차단) ➔ `serializeControlRow_`, `buildSysMetaJson_`, `backfillMemberKakaoNicknameAcrossSheets_`에서 `'???'` 기록·덮어쓰기 원천 차단, 기존 관제탑·`캠페인접수이력`에 저장된 `'???'`는 재로그인(`verifyUserAndQuota`)·제출·수정 시 정상 UTF-8 한글/이모지 닉네임으로 양 시트 즉시 자동 복구(변경 셀만 최소 비용 업데이트).
  - `InterviewBot.html`: `isCorruptedNicknameText`, `decodeUserTokenPayloadClient`, `hasCorruptedAuthNickname` 적용으로 로컬/세션 스토리지 캐시 또는 `userToken` 페이로드 닉네임이 `/^\?+$/`이면 즉시 캐시 무효화 후 서버 재검증 유도.
- **카카오 로그인 `signal is aborted without reason` 해결 — 서버 Fast-Path 다이어트 + 클라이언트 타임아웃·재시도 (`Backend_Proxy.gs`, `InterviewBot.html`, `engines/RagInterviewEngine.js`):**
  - `isV5SheetHeaderReady_` / `ensureControlTowerV5Schema_` 신설 및 `ensureCampaignHistorySheet_` 경량 헤더 체크 적용으로 이미 13열 V5.5/V6.0 헤더가 준비된 시트에서는 `clearDataValidations`/`setDataValidation`/`setRowHeights`/`hideColumns`/`setFrozenColumns` 반복 호출 즉시 생략.
  - `verifyUserAndQuota` 기존 회원 Fast-Path 구현: 관제탑·이력 1회 읽기, 중복 존재 시에만 `deduplicateControlTowerRows_` 실행, 실제 변경 값이 없으면 시트 쓰기·드롭다운·행 높이·양 시트 전체 정렬·`SpreadsheetApp.flush()`·재읽기 전면 생략. 신규 행 삽입 등 정렬 필요 시에도 로그인 경로 `{ lightweight: true }`로 행별 `setRowHeights`/드롭다운 루프 배제.
  - `InterviewBot.html` & `engines/RagInterviewEngine.js`: `verifyUserAndQuota` 및 `list_partner_campaigns` 타임아웃 `25000ms`(25초) 상향 및 `controller.abort(new Error('AUTH_TIMEOUT'))` 사유 명시, `inFlightVerifyAuthPromise` 중복 요청 방지, 1차 `AbortError`/네트워크 오류 시 `"인증 확인을 마무리하고 있습니다. 잠시만 기다려 주세요..."` 표시 후 `700ms` 뒤 자동 1회 재시도, 최종 실패 시 영문 원시 에러 대신 `"서버 응답이 지연되고 있습니다. 아래 카카오 시작하기 버튼을 한 번 더 눌러 주세요."` 한글 안내 표시.
- **테스트 검증 완료 (전 10대 활성 스위트 818/818 PASS, 0 FAIL):**
  - 신규 `tests/test_v611_login_fastpath_and_utf8_nickname.js` **69/69 PASS** (엄격 GAS UTF-8 미지정 시 `'?'` 치환 모킹 + 스파이 카운트 0회 검증 + 클라이언트 VM 검증) + `test_v61` **43/43** + `test_v601` **61/61** + `test_v60` **65/65** + `test_v55` **68/68** + `test_v54` **83/83** + `test_v53` **59/59** + `test_v45` **78/78** + `test_v40` **236/236** + `test_v491` **56/56**.

### 다음 세션 체크리스트
- [ ] **1순위 (GAS 실서버 배포) — Apps Script에 V6.1.1 `Backend_Proxy.gs`(및 V6.0.1 `Sheet_ControlTower_Magnifier.gs`) 반영 후 웹앱 새 버전 배포 ➔ 모바일 카카오톡 인앱/브라우저 재로그인 시 체감 속도(Fast-Path) 및 기존 `'???'` 닉네임 행의 한글 자동 복구 실동작 확인**
- [ ] **2순위 (GitHub Pages 배포 & 육안 점검) — `Push origin` 후 `InterviewBot.html` 로그인 재시도/한글 지연 안내 및 V6.1 `LandingBuilder.html` 375px+우측 통합 조종석 실브라우저 확인**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**


## 42. [2026-12-10 V6.1.2 마감 완료] 조종석 탭 1 우측 통합 조종 패널 카드 하단 잘림 핫픽스
- [완료] #tab1-cockpit-panel 뷰포트 max-height/sticky/overflow 해제, 카드 4종 flex-shrink:0 + overflow:visible, 하단 패딩 64px (LandingBuilder.html만 수정).
- [완료] test_v61 회귀 테스트 보강 (52 PASS), 10개 스위트 전체 통과.
- [ ] 다음 세션: 실서버에서 1280~1920px 해상도 육안 확인, V6.1.1 GAS 배포 상태 점검.

---

## 43. [2026-12-10 V6.2 마감 완료] 파트너 5대 탭 실물 완성본 미리보기(Embed Mirror) ➔ 수정 전환 UX & 로그인 3갈래 무깜빡임 라우팅 (`LandingBuilder.html` · `InterviewBot.html` · `engines/RagInterviewEngine.js` · `tests/test_v62_partner_real_preview_5tabs.js`)

### 완료된 기능
- **로그인 직후 3갈래 무깜빡임 직행 라우팅 & 상단 인터뷰 스텝 바 숨김 (`InterviewBot.html`):**
  - `unlockPartnerApp()` ➔ `resolvePostLoginCampaignRoute()` 판정 완료 전까지 채널명 입력 화면을 렌더링하지 않고 `"캠페인 정보를 불러오는 중입니다..."` 로딩 상태 유지 후 ① `?edit=<fileId>` ➔ `#stage-self-edit` 직행, ② 기존 캠페인 1건 이상(PRO 팀 공유 포함) ➔ `#stage-hub` 직행(및 `[✨ + 새 캠페인 만들기]` 클릭 시 기존 채널명 자동 프리필), ③ 신규 0건 ➔ 첫 인터뷰 직행(상단 `[📂 내 캠페인 함]` 버튼 유지).
  - `#stage-hub` 및 `#stage-self-edit` 활성 시 상단 인터뷰용 스텝 배지(`#hdr-process-nav`, `#hdr-bottom-gauge`) 숨김, 실제 인터뷰 스테이지에서만 노출.
- **`LandingBuilder.html?embed=partner_preview` 읽기 전용 실물 미러 모드 (`LandingBuilder.html`):**
  - `#nav`, `#side`, `#tabbar`, `#tab1-cockpit-panel`, `#tab1-admin-text-card`, 호버 툴바, `contenteditable` 직접 편집 바인딩, 초기 샘플/프록시 자동 로드 전면 비활성화·숨김.
  - 모바일 `375px` 기준 반응형 스케일로 공유 썸네일(`#thumb`)과 신청페이지 1~5단 캔버스(`#lc`)만 읽기 전용 렌더링하고, 동일 origin 검증 하에 `GMT_PARTNER_PREVIEW_READY` / `GMT_PARTNER_PREVIEW_RENDER` / `GMT_PARTNER_PREVIEW_HEIGHT`(`ResizeObserver` + 이미지 `load` 연동, 이중 스크롤 0건) `postMessage` 브릿지 구현.
- **파트너 5대 탭 '👀 완성본 보기 우선 ➔ `[✏️ 수정하기]` 전환' UX (`InterviewBot.html`, `engines/RagInterviewEngine.js`):**
  - `내 캠페인 함` 카드 버튼 `[👀 완성본 보기 · 수정하기]` 적용 및 `#stage-self-edit` 5대 탭(`① 썸네일·신청페이지` ~ `⑤ 날짜지정 알림톡`) + 보기/수정 모드 토글(`#btn-pe-toggle-mode`) 구현.
  - 탭 ① 실물 미러 + 접이식 섹션·본인 실사 사진 교체 통합(수정 후 보기 복귀 시 즉시 미러 반영), 탭 ② 모바일 신청폼 실물 미리보기 + TAG/SHEET 보존 편집, 탭 ③~⑤ `#{변수}` 치환 카톡 말풍선 미리보기(탭 5 미사용 시 `"설정된 날짜지정 알림톡이 없습니다"` 안내) + `🔒 카카오 승인 템플릿 고정 영역 (수정 불가)` 잠금 및 `#{변수}` 전용 편집 구현.
  - `Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs` 무변경 엄수, 기존 10대 스위트 + 신규 `test_v62` **전 11대 스위트 880/880 PASS (0 FAIL)**.

### 다음 세션 체크리스트
- [ ] **1순위 (GitHub Pages 배포 & 모바일 실물 점검) — `Push origin` 후 모바일(375px) 및 데스크톱에서 로그인 3갈래 직행 라우팅(무깜빡임), 5대 탭 실물 미러 미리보기(이중 스크롤 0건) ➔ `[✏️ 이 탭 문구·사진 수정하기]` ➔ `[👀 완성본 화면으로 보기]` 실시간 반영 육안 확인**
- [ ] **2순위 (GAS 실서버 배포 확인) — Apps Script에 V6.1.1 `Backend_Proxy.gs` 최신 배포 상태 및 모바일 로그인 Fast-Path / 한글 닉네임 자동 복구 확인**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 44. [2026-12-10 V6.3 마감 완료] 모바일 파트너 뷰 좌우 잘림 완전 제거 + 조종석 우측 패널 Sticky 분리(사진 카드 제거) + 2단 아이콘·번호 중복 제거 (`LandingBuilder.html` · `InterviewBot.html` · `tests/test_v63_mobile_fit_and_sticky_cockpit.js`)

### 완료된 기능
- **모바일 파트너 검수·수정 화면(`#stage-self-edit`) 좌우 잘림 완전 제거 & 컴팩트 개편 (`InterviewBot.html`, `LandingBuilder.html`):**
  - `.stage-viewport`, `.stage-pane`, `#stage-hub`, `#stage-self-edit`, `#pe-editor-body`, `.pe-mirror-wrap`, `.pe-mirror-iframe`에 `width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; overflow-x: hidden;`(`#stage-hub`/`#stage-self-edit`은 `overflow-x: clip;` 병행) 적용으로 소형 모바일(320px~430px) 좌우 잘림 원천 봉쇄.
  - 5대 탭(`.pe-tabs`)을 2줄 6트랙 그리드(1줄: `① 썸네일·신청페이지` | `② 신청질문(폼)` 2등분, 2줄: `③ 첫 알림톡` | `④ 며칠뒤 알림톡` | `⑤ 지정일 알림톡` 3등분)로 전환해 접속 즉시 5탭 전체 노출.
  - 상단 안내·메타 카드 슬림화 + `.pe-mode-bar` 상단 `position: sticky` 슬림 액션 바(`✏️ 이 탭 문구·사진 수정하기` ↔ `👀 완성본 화면으로 보기`) 배치 + `#stage-hub`/`#stage-self-edit`에서 우측 하단 파란 `?` 플로팅 버튼(`#flt-launcher`) 완전 숨김.
  - `LandingBuilder.html?embed=partner_preview`에서 `availW = Math.max(240, Math.min(375, clientWidth - 16))` 기준으로 `#thumb`(`500px`)과 `#lc`(`1,000px`) 모두 동시 비율 축소 및 외곽 래퍼 실폭·실높이 보정(320px~430px 가로 스크롤·잘림 0px).
- **조종석 버전 `V6.3` 갱신 & 2단(`section2_pain`) 아이콘+번호 중복 제거 (`LandingBuilder.html`):**
  - 좌측 상단 `<small>V6.3</small>` 배지 및 상단 안내 바 `V6.3` 통일(`GOMAWARTALK_COCKPIT_SPEC`, `gmt-hitl-v5.2` 보존).
  - 전 4대 설득 스타일 × 3대 디자인 테마에서 2단 카드 중복 아이콘(`.li-ico`, `.pain-check-badge`, `.pain-svg-badge`, `.pain-empathy-quote-svg`, `.pain-ed-num`)을 숨김·제거하고 깔끔한 `01/02/03` 단일 번호(`.pain-check-num-pill`)만 렌더링(`375px` 미리보기 + `1,000px` PNG 추출 동일).
- **우측 `단별 비주얼·사진·구도 컨트롤` 카드 제거 & 좌측 375px 캔버스 직접 조작 보강 + `sticky` 스크롤 분리 (`LandingBuilder.html`):**
  - `#tab1-cockpit-panel`에서 `#cockpit-sec-slots` 제거 ➔ 3개 핵심 카드(`🎨 ① 설득 스타일·디자인 테마·브랜드 컬러`, `🏷️ ② 브랜드 로고 관리`, `📸 ③ 신청페이지 추출 액션`)만 유지.
  - 좌측 `375px` 캔버스 각 단 호버 툴바(`.block-tools`) & `#visual-slot-studio-modal`에서 사진 업로드/붙여넣기, 드래그·휠 줌, 워터마크 컷, 프레임 비율, 슬롯 숨기기 및 숨겨진 슬롯 다시 켜기(`[+ 사진 표시]`), 4단 와이드/프로필 전환, `[즉시 이미지 생성 요청]` 프롬프트 복사 100% 작동 보강.
  - `#main`/`#ws-admin`/`#tab1`/`.panel.on`/`#tab1-row2-workspace` `overflow: visible` + `#tab1-cockpit-panel` `display: block; position: sticky; top: calc(var(--nav-h,94px) + var(--tab-h,48px) + 12px); max-height: calc(100vh - var(--nav-h,94px) - var(--tab-h,48px) - 24px); overflow-y: auto; overflow-x: hidden;` + `.cockpit-card` `display: block; height: auto; max-height: none; overflow: visible; margin-bottom: 14px;` 적용으로 좌측 1~5단 스크롤 중 우측 3카드 패널 무잘림 고정·독립 스크롤 구현.
- **테스트 & 무결성 검증 (전 12대 스위트 총 913/913 PASS, 0 FAIL):**
  - `Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs` 변경 0바이트 확인, 신규 `tests/test_v63_mobile_fit_and_sticky_cockpit.js` **33/33 PASS** 포함 전 12대 스위트 전원 통과.

### 다음 세션 체크리스트
- [ ] **1순위 (GitHub Pages 배포 & 실기기 육안 점검) — `Push origin` 후 모바일(360~390px)에서 `#stage-self-edit` 2줄 5탭·슬림 `sticky` 바·썸네일/랜딩 0px 잘림·`?` 미노출 확인, 데스크톱(1280~1920px)에서 조종석 좌측 375px 스크롤 ↔ 우측 3카드 `sticky` 고정 및 2단 `01/02/03` 단일 표기 육안 점검**
- [ ] **2순위 (GAS 실서버 배포 확인) — Apps Script에 V6.1.1 `Backend_Proxy.gs` 최신 배포 상태 및 모바일 로그인 Fast-Path / 한글 닉네임 자동 복구 확인**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 45. [2026-12-10 V6.4 마감 완료] '내 캠페인 함' 무채색 미니멀 아코디언 개편(30일 노출 + 지난 캠페인 접기) & '시안 3회 무료 ➔ 세팅 요청 확정 ➔ 이후 1회 차감' 표준 프로세스 도입 (`Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs` · `InterviewBot.html` · `LandingBuilder.html` · `engines/RagInterviewEngine.js` · `tests/test_v64_minimal_hub_and_draft_confirm.js`)

### 완료된 기능
- **`내 캠페인 함` (`#stage-hub`) 초미니멀 2톤 & 아코디언 리스트 전면 개편 (`InterviewBot.html`, `Backend_Proxy.gs`, `engines/RagInterviewEngine.js`):**
  - `#stage-hub` 활성 시 상단 헤더 `#btn-top-campaign-hub` 자동 숨김(`.is-hub-only-stage` + `hidden=true` + `display:none`, `#stage-self-edit`/인터뷰 화면 복원), `#stage-hub` 내 이모티콘 0건·플로팅 `?` 숨김, `+ 새 캠페인 만들기` 단색 `#182232` 버튼 및 `#FFFFFF`/`#E5E7EB`/`#111827`/`#6B7280`/`#182232` 2톤 팔레트 적용.
  - 기존 월별 필터 드롭다운·카운트 바·더보기 버튼 제거, `list_partner_campaigns` 전체 조회(`all: true`) 후 프론트 `partitionPartnerHubCampaigns()`로 진행 중 전체 + `세팅완료` 30일(720h) 이내 기본 노출 vs 30일 경과 하단 **`지난 캠페인 보기 (N건)`** 접힘 토글 분리(`N === 0` 시 미노출).
  - 슬림 아코디언 행(기본 접힘)으로 개편: 제목 + 정확한 상태 1줄(`시안 검토중 · 무료 수정 N회 남음`, `세팅 요청됨 · 수정 시 1회 차감`, `세팅 완료 · 수정 시 1회 차감` — 기존 `세팅완료` 오표기 버그 교정) + SVG chevron, 펼침 시 깔끔한 날짜/PRO 작성자 메타 + **`수정하기`** / **`복사해 새로 만들기`** 버튼 노출.
- **표준 프로세스 백엔드/클라이언트 엔진 (`Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs`, `engines/RagInterviewEngine.js`):**
  - `evaluatePartnerRevisionPolicy_` 전면 개편: 시안 검토 단계(`!isPostSettingRequest`, 기존 pre-V6.4 행 안전 호환) `draftEditCount` 1~3회차 **0회 차감(무료)** ➔ 4회차~ **1회 차감**, 세팅 요청 확정(`settingConfirmed === true`) 또는 `세팅완료` 이후에는 예외 없이 **1회 차감**(`paidRevisionHistory` 기록 + 월 쿼터 합산, 잔여 0회 시 `QUOTA_EXCEEDED` 차단).
  - 신규 `doPost(action="request_admin_setting")` (`handleRequestAdminSetting_`, `TOSS.requestAdminSetting`) 구현: **0회 차감**, `_SYS_META.settingConfirmed = true`·`settingRequestedAt`·`settingRequestedBy` 기록(+ 드라이브 JSON 메타 동기화), `캠페인접수이력`에서 관제탑 최상단 `'결제·세팅요청'` 자동 복귀.
  - 시트 6종 상태값(`미확인`, `시안검토중`, `시안수정요청`, `결제·세팅요청`, `수정요청`, `세팅완료`) 확장 및 셀 기록 직전 레거시 4종 드롭다운 자동 보강(`ensureSettingStatusValidationV64_`, `magEnsureSettingStatusValidationV64_`).
- **파트너 5대 탭 화면(`#stage-self-edit`) & 조종석(`LandingBuilder.html`) 동기화:**
  - `#stage-self-edit` 상단 정책 배너(`#pe-policy-banner`)·2톤 모드 바(`완성본 미리보기` ↔ `이 탭 수정하기`) 정돈, 시안 단계 **`최종 확정 · 세팅 요청하기`**(`#btn-pe-request-setting`, 미저장 변경분 유실 방지 가드 + 확인 모달) 및 **`#btn-pe-submit-revision`** (`시안 수정 요청하기 (무료 N회 남음)` / `수정 요청하기 (1회 차감)` + 차감 확인 모달) 분리.
  - 조종석 `list_paid`에 `시안검토중`·`시안수정요청`·`settingConfirmed` 포함 조회 및 `[시안작업·검토중]`, `[시안수정요청]`, `[✅ 시안확정 · 세팅요청]`, `[세팅후 수정요청]` 배지 적용, 조종석 버전 **`V6.4`** 갱신.
- **테스트 & 무결성 검증 (전 13대 스위트 총 957/957 PASS, 0 FAIL):**
  - 신규 `tests/test_v64_minimal_hub_and_draft_confirm.js` **45/45 PASS** + 현행화 기존 12대 회귀 스위트 **912/912 PASS** (`.gs` 백틱 0건, 금지어 0건, API 키 노출 0건).

### 다음 세션 체크리스트
- [ ] **1순위 (GAS 실서버 배포 필수) — Apps Script에 V6.4 `Backend_Proxy.gs` 및 `Sheet_ControlTower_Magnifier.gs` 반영 후 웹앱 새 버전 배포 ➔ 신규 유료 접수 시 `'시안검토중'` 자동 기록·드롭다운 6종 자동 확장·`request_admin_setting` 실서버 동작 검증**
- [ ] **2순위 (GitHub Pages 배포 & 실기기 육안 점검) — `Push origin` 후 모바일에서 `#stage-hub` 무채색 아코디언·중복 헤더 숨김·30일/지난 캠페인 토글 및 `#stage-self-edit` `[최종 확정 · 세팅 요청하기]` ➔ 조종석 `[✅ 시안확정 · 세팅요청]` 배지 연동 확인**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 46. [2026-12-10 V6.5 마감 완료] 파트너 검수·수정 화면(`#stage-self-edit`) 초심플 원바(드롭다운 + 보기/수정 스위치) & 접이식 메모 & 하단 단일 스마트 버튼(Smart CTA) 전면 개편 (`InterviewBot.html` · `LandingBuilder.html` · `tests/test_v65_onebar_and_smart_cta.js`)

### 완료된 기능
- **상단 5층 과잉 요소 전면 제거 & 1줄 고정 컨트롤 바(`#pe-top-control-bar`) 도입 (`InterviewBot.html`):**
  - `#stage-self-edit` 내부 중복 `← 내 캠페인 함`/`복사해 새로 만들기` 줄, 4줄 정책 배너(`#pe-policy-banner`), 탭 1 상단 중복 요약 메타 카드(`#pe-tab1-meta-summary`), 구형 2줄 5탭 버튼 그리드 및 모드 바 완전 제거.
  - 목록 복귀는 최상단 앱 헤더 단일 버튼(`#btn-top-campaign-hub`, `#stage-self-edit` 진입 시 `← 내 캠페인 함`, `isDirty === true`일 때만 미저장 이탈 확인 모달 표시)으로 통일.
  - 높이 50px `position: sticky; top: 0; z-index: 40` 가로 플렉스 바(`#pe-top-control-bar`): 좌측 5대 탭 단일 드롭다운(`<select id="pe-tab-select">`: `tab1_landing` ~ `tab5_date_alimtalk`) + 우측 연회색 트랙(`#F1F5F9`) & 솔리드 다크 네이비(`#182232`) 2단 세그먼트 토글 스위치(`#pe-mode-switch`: `보기` | `수정`).
- **임베드 미리보기 제작자용 라벨 제거 & 조종석 `V6.5` 배지 갱신 (`LandingBuilder.html`):**
  - `body.embed-partner-preview`에서 `.embed-preview-section-lbl`(`🖼️ 공유 썸네일 미리보기`, `500×280 · 16:9` 등) CSS(`display:none!important`) 및 런타임(`hidden=true`) 양단 숨김 + 외곽 박스 여백 다이어트.
  - 조종석 상단 버전 배지 및 보조 안내 바 표기 **`V6.5`** 갱신.
- **접이식 요청 메모(`#pe-memo-accordion`) + 실시간 스냅샷 변경 감지(`isPartnerSelfEditDirty`) + 하단 고정 단일 스마트 버튼(`#pe-bottom-action-bar` / `#btn-pe-smart-cta`) (`InterviewBot.html`):**
  - `#pe-memo-accordion` 기본 1줄 접힘(`+ 매니저에게 추가 요청 메모 (선택)` + `▾`), 클릭 펼침, 입력 시 `작성됨` 배지 표시 및 펼침 유지.
  - 최초 스냅샷(`initialPatchSnapshot`) 대비 탭 1~5 문구·선택지·변수 수정, 실사 사진 교체, 또는 메모 입력 시 즉시 `isDirty = true`(원복·삭제 시 `isDirty = false` 즉시 복귀). 메모 단독 제출 시 `patch: {}` 전송으로 기존 V6.4 백엔드(`Backend_Proxy.gs` 무변경)에서 원본 필드 보존 + 무료/유료 차감 및 메모 저장 정상 처리 검증 완료.
  - 하단 단일 스마트 버튼(`#btn-pe-smart-cta`, `position: sticky; bottom: 0`): 시안 단계 `!isDirty` ➔ **`이대로 세팅 요청하기`** / `isDirty` ➔ **`수정 내용 반영 요청 (무료 N회 남음)`** 또는 **`수정 내용 반영 요청 (1회 차감)`**; 세팅 요청 확정 이후 `!isDirty` & `보기` ➔ 아웃라인 **`내용 수정하기 (제출 시 1회 차감)`**(즉시 `수정` 전환) / `!isDirty` & `수정` ➔ 비활성 **`수정할 내용이나 메모를 입력해 주세요`**(빈 제출 차감 차단) / `isDirty` ➔ 솔리드 다크 **`수정 내용 반영 요청 (1회 차감)`**(잔여 차감 확인 모달).
- **테스트 & 무결성 검증 (전 14대 스위트 총 993/993 PASS, 0 FAIL):**
  - 신규 `tests/test_v65_onebar_and_smart_cta.js` **36/36 PASS** + 현행화 기존 13대 회귀 스위트 **957/957 PASS** (`Backend_Proxy.gs`·`Sheet_ControlTower_Magnifier.gs` 무변경, `.gs` 백틱 0건, 금지어 0건, API 키 노출 0건).

### 다음 세션 체크리스트
- [ ] **1순위 (GitHub Pages 배포 & 모바일 실기기 육안 점검) — `Push origin` 후 모바일(360~390px)에서 `#stage-self-edit` 1줄 고정 원바(드롭다운 + `[보기 | 수정]` 스위치)·임베드 썸네일/랜딩 직결·접이식 메모·하단 단일 스마트 버튼 6가지 상태 전환 육안 확인**
- [ ] **2순위 (GAS 실서버 배포 상태 확인) — Apps Script에 V6.4 `Backend_Proxy.gs` 및 `Sheet_ControlTower_Magnifier.gs` 최신 배포 반영 및 메모 단독 제출·`request_admin_setting` 실서버 검증**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 47. [2026-12-10 V6.6 마감 완료] 파트너 시안 화면 Pro 업그레이드 카드 비노출 + 초기 로딩바 전환 + `'썸네일/신청페이지'` 공통 타이틀 + 보기↔수정 동일 영역 스크롤 동기화 (`LandingBuilder.html` · `InterviewBot.html` · `tests/test_v66_loading_titles_scrollsync.js`)

### 완료된 기능
- **파트너 시안 화면(`?embed=partner_preview`) Pro 업그레이드 카드 완전 비노출 (`LandingBuilder.html`):**
  - `#tab1` 하단 내부 어드민 Pro 제안 카드에 `id="tab1-pro-upgrade-card"`·`.tab1-pro-upgrade-card`를 부여(조종석 일반 모드 `#p-pro` 100% 보존)하고 `body.embed-partner-preview` CSS(`display:none!important`) 및 `stripPartnerPreviewInteractivity()`(`hidden=true`, `style.display='none'`) 양단 차단으로 파트너 화면 노출 0건 달성.
- **초기 로딩바 전환 & 조기 해제 방지 가드 (`InterviewBot.html`, `LandingBuilder.html`):**
  - `#pe-mirror-loading`을 단순 텍스트에서 2톤 진행률 로딩바 카드(`#pe-mirror-loading-label`, `#pe-mirror-loading-pct`, `role="progressbar"` `#pe-mirror-loading-bar`, `#pe-mirror-loading-fill`, 쉬머 애니메이션, `.is-error` 오류 복원 상태)로 전환하고 초기 로드 중 `.pe-mirror-iframe.is-loading`(`opacity:0; height:1px; width:100%`) 적용으로 빈 460px 여백 및 깜빡임 제거.
  - `LandingBuilder.html` `partnerPreviewRenderedOnce`·`body.is-awaiting-render` 가드로 최초 실제 렌더 전 `ResizeObserver` 조기 `GMT_PARTNER_PREVIEW_HEIGHT` 송신 차단 및 `18% → 68% → 76% → 100%` 단계별 진행 완결.
- **보기·수정 `'썸네일'` / `'신청페이지'` 공통 섹션 타이틀 & 조종석 `V6.6` 갱신 (`LandingBuilder.html`, `InterviewBot.html`):**
  - 제작자용 `.embed-preview-section-lbl`(`500×280 · 16:9`)은 비노출 유지하면서 보기(`#pe-preview-title-thumb`, `#pe-preview-title-landing`)와 수정(`#pe-edit-title-thumb`, `#pe-edit-title-landing`) 양쪽에 동일한 `.pe-common-section-title`(`썸네일` / `신청페이지`) 배치 및 임베드 반응형 폭(`availW`) 자동 정렬, 조종석 버전 배지 **`V6.6`** 갱신.
- **보기↔수정 동일 영역 양방향 스크롤 동기화 (`LandingBuilder.html`, `InterviewBot.html`):**
  - `collectPartnerPreviewSectionAnchors()`로 `thumb`, `landing`, `block1`~`block5` 실좌표를 `GMT_PARTNER_PREVIEW_HEIGHT.anchors`에 동봉 송신.
  - `capturePartnerModeScrollAnchor()` / `applyPartnerModeScrollAnchor()`로 `#stage-viewport` 스크롤 위치를 고정 컨트롤 바 하단 기준으로 양방향 동기화: 탭 ① `보기 → 수정` 시 해당 `<details>` 아코디언 자동 펼침 + 상단 정렬, `수정 → 보기` 시 즉시 이동 + 라이브 재렌더 완료 후 1회 정밀 보정(사진 교체 영역은 교체 대상 단으로 매핑), 탭 ②~⑤ 문항(`form_head`/`form_q_N`)·알림톡(`alim_N`) 앵커 매핑 및 비례 스크롤 폴백, 타 탭 전환 시 상단(`0px`) 초기화.
- **테스트 & 무결성 검증 (전 15대 스위트 총 1,027/1,027 PASS, 0 FAIL):**
  - 신규 `tests/test_v66_loading_titles_scrollsync.js` **34/34 PASS** + 현행화 기존 14대 회귀 스위트 **993/993 PASS** (`Backend_Proxy.gs`·`Sheet_ControlTower_Magnifier.gs` 무변경, `.gs` 백틱 0건, 금지어 0건, API 키 노출 0건).

### 다음 세션 체크리스트
- [ ] **1순위 (GitHub Pages 배포 & 모바일 실기기 육안 점검) — `Push origin` 후 모바일(360~390px)에서 `#stage-self-edit` Pro 카드 미노출, 초기 로딩바(`18%→100%`) 부드러운 전환, `'썸네일'`/`'신청페이지'` 공통 타이틀 정렬, 3단·4단 스크롤 후 `[보기 ↔ 수정]` 전환 시 동일 영역 즉시 정렬 육안 확인**
- [ ] **2순위 (GAS 실서버 배포 상태 확인) — Apps Script에 V6.4 `Backend_Proxy.gs` 및 `Sheet_ControlTower_Magnifier.gs` 최신 배포 반영 및 메모 단독 제출·`request_admin_setting` 실서버 검증**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 48. [2026-12-12 V7.0 + V7.1 마감 완료] 운영자 `?edit=` 읽기·체험 패스스루(V7.0) + 내 캠페인 함 잔여 횟수 복구·토스트 줄바꿈·'복사해 새로 만들기' 파이프라인 완전 수리(V7.1) (`InterviewBot.html` · `Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs` · `LandingBuilder.html` · `tests/test_v70_admin_readonly_passthrough.js` · `tests/test_v71_hub_quota_and_clone_fix.js`)

### 완료된 기능
- **V7.0 운영자 전용 `?edit=` 타 파트너 시안 읽기·체험 패스스루 (`4cd37e7`):**
  - 관제탑 시트(`파트너캠페인관제탑` / `고마워톡_통합관제탑`) **F열(`플랜`)**에 `PRO(운영자)`(또는 `ADMIN`/`운영자`/`MASTER`/`마스터` 포함) 입력 또는 GAS ScriptProperties `ADMIN_KAKAO_IDS` 등록으로 운영자 판별 + PRO 혜택 100% 계승.
  - 본인/팀 소유 우선(`Owner First ➔ Admin Passthrough`), 비소유 타 파트너 `?edit=` 시 `adminPreview: true` 읽기·체험 모드 진입 + `#pe-admin-preview-banner` 표시 + 쓰기 이중 잠금(`ADMIN_READONLY_PREVIEW`) + 캐시 격리.
- **V7.1 `#hub-meta-bar` 잔여 횟수 복구 & `.bot-toast` 자동 줄바꿈 (`InterviewBot.html`):**
  - `#hub-meta-bar`에 `#hub-quota-pill` 복구(`이번 달 남은 횟수 N / M회` / 소진 시 `이번 달 횟수 소진 (0 / M회)` `.is-exhausted`), `list_partner_campaigns`·복제·수정/세팅요청 제출 직후 `#hub-meta-bar` 및 `#stage-welcome` 즉시 동기화.
  - `.bot-toast` 1줄 말줄임 제거 ➔ `white-space: normal; word-break: keep-all; overflow: visible; text-overflow: clip; line-height: 1.45; max-width: min(420px, calc(100vw - 32px)); padding: 12px 16px; border-radius: 14px;` 적용.
- **V7.1 `복사해 새로 만들기` 근본 수리 & 구글챗 오발송 차단 (`InterviewBot.html`, `Backend_Proxy.gs`):**
  - 프론트 확인 모달(`캠페인 복사해 새로 만들기`) 및 `remaining <= 0` 0회 네트워크 사전 차단 + 요청 중 `복사 중...` 버튼 잠금.
  - 백엔드 `handleClonePartnerCampaign_`에서 ① 소유권/운영자 검증 ➔ ② 월간 한도 Fail-Fast(`QUOTA_EXCEEDED`, 드라이브 0건·시트 0건·구글챗 0건) ➔ ③ `buildClonedCampaignTitle_`(중복 `(사본)` 방지·무제 null-safe) + 5대 탭 깊은 복사 + `시안검토중`/`settingConfirmed: false`/무료 3회 초기화 ➔ ④ `isCloneSubmit: true` / `skipGoogleChatAlert: true`로 관제탑 구글챗 `[신규 인터뷰 접수]` 오발송 완전 차단.
  - 복제 성공 직후 `ST.hub.campaigns` 최상단 갱신 + 줄바꿈 토스트 + 새 사본 `campaignId`의 `#stage-self-edit`(`entrySource: 'hub'`) 자동 진입.
- **조종석 `V7.1` 배지 갱신 & 회귀 검증:**
  - `LandingBuilder.html` `V7.1` 배지 갱신, `test_v71_hub_quota_and_clone_fix.js` **26/26 PASS**, `test_v70_admin_readonly_passthrough.js` **39/39 PASS**, `test_v54`~`test_v71` 전 16대 현행 스위트 100% PASS (`.gs` 백틱 0건, 금지어 0건, API 키 노출 0건).

### 다음 세션 체크리스트
- [ ] **1순위 (V7.0 + V7.1 일괄 배포) — `git push origin master`로 GitHub Pages 배포 + Apps Script에 `Backend_Proxy.gs`·`Sheet_ControlTower_Magnifier.gs` 반영 후 웹앱 새 버전 배포**
- [ ] **2순위 (실서버 검증) — ① 관제탑 시트(`파트너캠페인관제탑`) F열(`플랜`)에 `PRO(운영자)` 입력 후 타 파트너 `?edit=` 읽기·체험 모드 확인 ② `#stage-hub` 잔여 횟수 배지·토스트 줄바꿈·`복사해 새로 만들기` 사본 생성 & 구글챗 미발송 & `#stage-self-edit` 자동 진입 확인**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**

---

## 49. [2026-12-12 V7.2 마감 완료] '운영자' 무제한 등급(`OPERATOR`) 완전 분리 · 관제탑 4종 드롭다운/G열 무제한/PRO KPI 분리 + 등급별 맞춤형 한도 소진 화면(`#182232` 2톤 통일) (`Backend_Proxy.gs` · `Sheet_ControlTower_Magnifier.gs` · `InterviewBot.html` · `LandingBuilder.html` · `tests/test_v72_operator_unlimited_and_tier_quota_ui.js`)

### 완료된 기능
- **`운영자` (`OPERATOR`) 무제한 등급 완전 분리 (`Backend_Proxy.gs`, `Sheet_ControlTower_Magnifier.gs` — 백틱 0건):**
  - F열 `운영자`/`ADMIN`/`MASTER`/`마스터`/하위 호환 `PRO(운영자)` 및 `ADMIN_KAKAO_IDS` 계정을 `TIER_OPERATOR = "OPERATOR"`로 승격하고, 당월 누적 생성·복사가 10회/11회/100회를 넘어도 `QUOTA_EXCEEDED` 없이 무제한 통과(`isUnlimited: true, limit: 9999, remaining: 9999, displayLabel: '무제한'`).
  - `PRO`(월 10회)·`Starter`(월 2회)·`가망고객`(체험 2회) 한도 차단 및 V7.0 타 파트너 `?edit=` 읽기 전용(`adminPreview: true`, `ADMIN_READONLY_PREVIEW`) 100% 보존.
- **관제탑 시트 4종 드롭다운 · `PRO(운영자)`→`운영자` 자동 정규화 · G열 무제한 표기 · 1행 PRO KPI 분리:**
  - F열 DataValidation 허용 목록을 4종(`가망고객`, `Starter`, `PRO`, `운영자`)으로 통일하고 기존 `PRO(운영자)` 셀은 동기화·정렬·마이그레이션·`onEdit` 시 자동으로 `운영자`로 정규화.
  - A1 `고마워톡 통합 관제탑 (V7.2)`, 3행 `F열 플랜: 가망고객 / Starter / PRO / 운영자`, 1행 `PRO` KPI `=COUNTIF(F5:F,"PRO")`(운영자 제외), G열 `운영자` 행 `{당월건수}회 (무제한)` 표기 적용.
- **프론트엔드 `운영자` 무제한 UX & 등급별 맞춤형 한도 소진 화면 개편 (`InterviewBot.html`, `LandingBuilder.html`):**
  - `운영자` 로그인 시 한도 소진 차단 게이트/모달 미노출, `#hub-team-pill`(`운영자 · {채널명}`), `#hub-quota-pill`(`제작 제한 없음 (이번 달 {used}건)`), `#stage-welcome` `"9999회"` 미노출, 복사 모달·토스트 운영자 무제한 안내 분기.
  - `#quota-blocked-gate`를 `#182232` 다크 네이비 + 화이트/슬레이트 2톤으로 통일(장식 이모티콘 0건): `PRO` 소진 시 2플랜 카드 완전 숨김(0개) + 담백 안내 + 2버튼(재확인 숨김) 및 0회 복사 모달 담백 문구, `Starter`는 `Pro` 카드 1개, `가망고객`은 2플랜 노출.
  - `LandingBuilder.html` 상단 배지 및 보조 안내 `V7.2` 동기화.
- **테스트 & 무결성 검증:**
  - `tests/test_v72_operator_unlimited_and_tier_quota_ui.js` **47/47 PASS** 및 `test_v54`~`test_v72` 전 18대 현행 스위트 100% PASS (`.gs` 백틱 0건, 금지어 0건, 공개 파일 API 키 0건).

### 다음 세션 체크리스트
- [ ] **1순위 (V7.0 ~ V7.2 일괄 배포) — `git push origin master`로 GitHub Pages 배포 + Apps Script에 `Backend_Proxy.gs`·`Sheet_ControlTower_Magnifier.gs` 반영 후 웹앱 새 버전 배포**
- [ ] **2순위 (실서버 육안 검증) — ① 관제탑 시트에서 `normalizeAllControlTowerRows()` 실행 후 F열 4종 드롭다운·`PRO(운영자)`→`운영자` 자동 변환·G열 `{N}회 (무제한)`·A1 `V7.2`·PRO KPI 분리 확인 ② 운영자 계정 로그인 시 `#hub-meta-bar` 무제한 표시 및 11회+ 캠페인 생성/복제 무제한 통과 확인 ③ 일반 `PRO` 10/10 소진 화면(카드 0개, `#182232` 원톤) 확인**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**


---

## 50. [2026-12-12 V7.3 마감 완료] `보기` 모드 실물화(카톡 공유 카드·연결 브릿지·상단 브랜드 헤더·2단 스티키 하단 바 + `^` 정보 시트) · `수정` 모드 사진 슬롯 섹션 내장 · PC 조종석 정리 (`LandingBuilder.html` · `InterviewBot.html` · `tests/test_v73_*.js`)

### 완료된 기능
- **`LandingBuilder.html` `?embed=partner_preview`:** `썸네일 · 카톡 공유` 카톡 채팅방 배경 + 흰색 공유 카드(`admin_title` / `admin_desc` / `gomawartalk.com`), `↓` 연결 브릿지, 신청페이지 상단 48px 브랜드 앱 헤더(브랜드명 + 고객 프로필 아이콘). `admin_desc`와 1단 부제는 독립. 세 요소 모두 `data-html2canvas-ignore="true"`·캡처 대상 바깥이라 PNG 오염 0.
- **`InterviewBot.html` 탭 1 `보기`:** `#pe-gmt-preview-bar`(`^` 토글 + 보라색 CTA + 노란 `카카오 로그인` 배지) + `#pe-gmt-info-drawer` 바텀시트(타이틀·조회수/신청자/날짜·좋아요/댓글/공유/신고) 2단 스티키. `수정` 모드·탭 2~5에서는 자동 숨김, CTA는 `cta_button` 실시간 연동, 제출 없이 토스트만.
- **`수정` 모드:** 하단 사진 박스·`업로드 시 자동 리사이징·압축` 문구 삭제, 4개 사진 슬롯을 썸네일/1단/3단/4단 아코디언 최상단 슬림 카드로 내장, `썸네일 · 카톡 공유`(타이틀+설명문구), `cta_button` 입력칸은 `5단 · 신청 안내` 맨 아래로 이동.
- **PC 조종석:** 썸네일 중복 조작부 삭제(`썸네일 PNG 다운로드`만 유지), 영문 변수 꼬리표·장식 이모티콘 라벨 정리, 배지 `V7.3`.
- **검증:** `test_v73_*.js` **85/85 PASS**, `test_v54`~`test_v73` 전 19대 PASS. `Backend_Proxy.gs`·`Sheet_ControlTower_Magnifier.gs` 0바이트 무변경.

### 다음 세션 체크리스트
- [ ] **1순위 (V7.0 ~ V7.3 일괄 배포) — `git push origin master`로 GitHub Pages 배포 (`.gs` 2종은 V7.2 상태 그대로이므로 V7.2 미반영 시에만 Apps Script 재배포)**
- [ ] **2순위 (실기기 육안 검증) — ① 파트너 `?edit=` 탭 1 `보기`에서 카톡 카드·브릿지·상단 헤더 ② 2단 스티키 `^` 시트 토글·`수정`/탭 전환 시 숨김 ③ `수정` 모드 사진 슬롯 업로드·`5단` 하단 신청 버튼 문구 입력 즉시 보라색 버튼 반영 ④ PC 조종석 썸네일 PNG 추출에 카톡 프레임이 찍히지 않는지**
- [ ] **3순위 — Wave 1 외부 스토어 공식 앱(Track B) 착수 준비**