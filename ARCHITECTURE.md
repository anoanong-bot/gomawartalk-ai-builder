# 고마워톡 AI 캠페인 빌더 — 단일 시각 설계도 (`ARCHITECTURE.md`, SSOT)

> **기준 버전:** `V12.1` (Stage 21 3/3 조종석 최상단 `[홈페이지 작업실]` 물리 분리 모듈 `lb-home-cms.js`/`css` · 5섹션 직관 폼 + 4대 슬롯 `Gemini Nano Banana 3` 3모드 프롬프트 출력기 · GIF 무손실 업로드 · `?embed=home_preview` 실시간 미러 · 금지어 차단 · `navMenu`/`partnerCenter` 보존) | **로컬 미리보기:** `Ctrl+Shift+V`
> **역할:** 대표님 · Gemini · Antigravity가 **단일 시각 도면** 위에서 시공·검수하는 유일한 현행 설계 기준서(SSOT). (과거 V2.0~V10.5.2 이력은 [`docs/PRD_HISTORY_ARCHIVE.md`](docs/PRD_HISTORY_ARCHIVE.md) 보관)

## 0. 헌법 — AI 에이전트 4대 시공 판정 게이트 & 비대화 방지 규칙
모든 시공 지시·실행 전에 아래 도면의 해당 블록을 지목하고 **4대 판정 중 하나**를 먼저 선언합니다.

| 판정 태그 | 적용 조건 | 절대 준수 시공 규칙 |
| :--- | :--- | :--- |
| **`[수정(Modify)]`** | 기존 블록의 버그·문구·로직 교정 | 기존 함수 내부를 직접 교정한다. 새 우회 `if` 분기나 중복 헬퍼를 덧대어 코드 길이를 늘리지 않는다. |
| **`[교체(Replace)]`** | 기존 UI·렌더러·흐름의 구조적 전환 | 신규 구현 적용과 **동시에** 구형 렌더러·구형 CSS·구형 상태 분기를 즉시 삭제하여 줄 수 순증가를 억제한다. |
| **`[삭제(Delete)]`** | 폐기된 기능·죽은 코드(Dead Code) 제거 | 본체 HTML/JS/GS 코드와 해당 구형 테스트를 함께 제거한다. |
| **`[추가(Add)]`** | 도면에 없는 신규 블록 신설 | 대표님이 명시 승인한 신규 기능만 허용한다. 착수 전 소속 도면 구역과 예산 줄 수를 확정한다. |

- **문서 비대화 방지(In-place Update):** 본 `ARCHITECTURE.md` 하단에 날짜별 섹션을 이어 붙이지 않고 해당 도면·표만 **제자리 덮어쓰기**하며, 변경 이력 한 줄 요약은 [`HANDOFF_NEXT_SESSION.md`](HANDOFF_NEXT_SESSION.md)에만 기록한다.
- **절대 불변 가드:** 로컬 `file://` 호환(`<script src>` + `window.*`), 카카오 알림톡 금지어 0건, `.gs` 백틱(`` ` ``) 0건, 공개 HTML API 키 하드코딩 0건, 기본 모델 `models/gemini-3.8-flash`(+404 동적 탐색 폴백), `LandingBuilder.html` 탭 2 `1,000px` 캔버스 규격(`888px` 본문·최소 `36px` 폰트).

## 1. [도면 1] 전체 시스템 & 클라우드 배관 항공 지도
```mermaid
flowchart LR
  subgraph FE["프론트엔드 (GitHub Pages / 로컬 file://)"]
    IB["InterviewBot.html<br/>파트너 앱 HTML 셸"]
    IB_CSS["styles/interview-bot.css<br/>파트너 앱 스타일시트"]
    IB_MOD["modules/ib-*.js (4대 모듈)<br/>코어·허브·인터뷰·리뷰미러"]
    LB["LandingBuilder.html<br/>홈페이지 작업실(lb-home-cms) + 5탭 조종석"]
    PR["Proposal.html<br/>V8.0 포털 링크 리다이렉트"]
    ENG["engines/RagInterviewEngine.js<br/>RAG 상담·동적 연료·5탭 빌더"]
    CAP["engines/ImageCapturer.js<br/>150KB 압축·고정 해상도 캡처·ZIP"]
    IB --> IB_CSS
    IB --> IB_MOD
    IB_MOD --> ENG
    IB_MOD --> CAP
    LB --> ENG
    LB --> CAP
    PR -. "?p=fileId 전달" .-> IB
    IB -. "?embed=partner_preview / home_preview" .-> LB
  end

  subgraph GAS["Google Apps Script 백엔드"]
    BP["Backend_Proxy.gs<br/>웹앱 라우터 (doGet / doPost)<br/>인증·쿼터·AI·저장·알림·홈CMS/GIF"]
    MG["Sheet_ControlTower_Magnifier.gs<br/>시트 메뉴·돋보기 모달<br/>onMagnifierSheetEdit 트리거"]
  end

  subgraph CLOUD["Google Workspace 저장소"]
    Q["시트: 파트너캠페인관제탑<br/>활성 작업 대기열 (완료행 숨김)"]
    L["시트: 회원·리드원장<br/>전체 고객·플랜·설계초안 원본"]
    H["시트: 캠페인접수이력<br/>세팅완료 아카이브"]
    B["시트: AI토큰과금장부<br/>2-Track 원가·일일 서킷브레이커"]
    D["Google Drive: 파트너접수함<br/>CampaignMaster JSON · 홈CMS JSON/gmt_home_media"]
  end

  subgraph EXT["외부 연동 API"]
    KKO["카카오싱크 OAuth<br/>(kakao_auth)"]
    GEM["Gemini API<br/>models/gemini-3.8-flash<br/>(404 동적 모델 탐색 폴백)"]
    GCH["대표님 모바일 구글챗<br/>순수 1줄 웹훅 (URL 0건)"]
  end

  IB <-->|"HTTPS JSON (doGet/doPost)"| BP
  LB <-->|"목록 조회·저장·상태변경"| BP
  BP <--> Q
  BP <--> L
  BP <--> H
  BP <--> B
  BP <--> D
  MG <--> Q
  MG <--> L
  MG <--> H
  MG -. "원본 JSON 링크" .-> D
  BP <--> KKO
  BP <--> GEM
  BP -->|"5대 시점 6종 1줄 알림"| GCH
```

## 2. [도면 2] 파트너 & 운영자 전체 화면 동선 지도 (`InterviewBot.html`)
```mermaid
flowchart TD
  HOME["앞단 소개 랜딩<br/>#ib-home-landing-root<br/>하단 고정 [나도 해보기]"]
  AUTH["로그인 게이트<br/>#auth-gate / unlockPartnerApp()"]
  WEL["환영 · 작업 선택<br/>#stage-welcome"]
  HUB["내 캠페인 함<br/>#stage-hub (계정 격리 · 최신순)"]

  HOME -->|"[나도 해보기] → 카카오 로그인"| AUTH
  HOME -. "postLogin=open_interview_step1<br/>(로그인 완료 즉시)" .-> E_GRP
  AUTH --> WEL
  WEL -->|"내 캠페인 관리"| HUB
  WEL -->|"새 캠페인 만들기"| E_GRP

  subgraph E_GRP["4대 시작 진입점 (#stage-brain)"]
    E1["① URL 링크 스캔"]
    E2["② 1~2줄 직접 입력"]
    E3["③ 예시 보기"]
    E4["④ 업종 고르기"]
  end

  MERGE["단일 통합 합류점<br/>enterV105UnifiedStep1()"]
  E1 --> MERGE
  E2 --> MERGE
  E3 --> MERGE
  E4 --> MERGE

  subgraph STEPS["풀폭 포커스 인터뷰 4단계"]
    S1["1/4 목표 상품<br/>renderStep1CommercialOfferCard()<br/>비상업 역질문: renderStep1NonCommercialReverseCard()"]
    S2["2/4 신청페이지 혜택 (#ib-persuasion-turn-b)<br/>renderStep2LandingBenefitCard()<br/>직접입력 · 무혜택패스 · 힌트아코디언"]
    S3["3/4 신청폼 · 해피콜 분리 (#ib-focus-step-3)<br/>renderStep3FormAndHappyCallCard()"]
    S4["4/4 카톡 시리즈 강점 (#ib-persuasion-turn-c)<br/>renderStep4KakaoSeriesCard()"]
    S1 --> S2 --> S3 --> S4
  end

  MERGE --> S1
  VIEW{"고객 시선 분기<br/>운영자 토글: #ib-operator-view-subbar"}
  S4 --> VIEW

  subgraph PROSPECT["가망고객 시선"]
    BP_UI["전략 설계도 (#stage-blueprint / #ib-strategic-blueprint-view)<br/>참석·반응 자동 분기 + 72시간 클로징<br/>sync_blueprint_lead 서버 초안 동기화"]
    CH_GATE["채널 연동 무료 세팅 신청<br/>#ib-kakao-channel-link-gate<br/>#ib-security-assurance-box"]
    DONE["신청 완료 (#ib-expert-handoff-complete)<br/>선택 로고·사진 업로드 → 동일 fileId 병합"]
    BP_UI --> CH_GATE --> DONE
  end

  subgraph PAID["유료회원 시선 (Starter / PRO / 운영자)"]
    S5["5/5 로고 · 사진 4슬롯 (#ib-focus-step5-visuals)<br/>renderStep5VisualUploadCard()<br/>이전 로고·프로필 1클릭 재사용"]
    FAST["패스트트랙 즉시 제출<br/>submit_campaign (멱등 clientDraftId)"]
    S5 --> FAST
  end

  VIEW -->|"가망고객 시선"| BP_UI
  VIEW -->|"유료회원 시선"| S5

  EDIT["세팅 완료 파트너 열람 · 수정 뷰<br/>#stage-self-edit / openPartnerSelfEditorByFileId()<br/>?edit=fileId 또는 ?p=fileId&review=1"]
  MIRROR["실물 미러 iframe<br/>LandingBuilder.html?embed=partner_preview"]
  HUB -->|"캠페인 클릭"| EDIT
  DONE -->|"허브 이동"| HUB
  FAST -->|"허브 이동"| HUB
  EDIT <-->|"썸네일·1000px 랜딩 실물 동기화"| MIRROR
```

### 2-B. [도면 2-B] 대표님 조종석 (`[홈페이지 작업실]` + `5대 탭 작업실`) & Gemini HITL 흐름도 (`LandingBuilder.html`)
```mermaid
flowchart LR
  HCMS["[홈페이지 작업실] lb-home-cms.js/css<br/>5섹션 폼 · Nano Banana 3 4x3 프롬프트<br/>GIF 무손실 업로드 · ?embed=home_preview 미러"]
  IN["Drive CampaignMaster JSON<br/>관제탑 로드"]
  WS["[고마워톡 5대 탭 작업실]<br/>탭 1~3 랜딩·신청폼 · 탭 4 간격 · 탭 5 날짜"]
  HCMS -->|"save_home_landing_config / upload_home_landing_media"| FIN
  IN --> WS
  subgraph HITL["HITL 두뇌 루프 (유료 API 0원)"]
    BR["좌측 Gemini 마스터 명령어 콘솔<br/>[브리핑 복사]"]
    GM["우측 Gemini 채팅창<br/>gomawartalk-ai-director"]
    AP["[명령어 적용 (mode: full)]<br/>gmt-hitl-v5.2 자동 반영"]
    BR --> GM --> AP
  end
  WS <--> HITL
  subgraph T45["탭 4·5 어드민 1:1 2단 UX (목록 · 카톡 흐름 · 공용 편집 모달)"]
    M1["① 시나리오 목록 & 카톡 흐름 (합산 15개 상한)"]
    M2["② 단일 공용 상세 편집 모달 (◀ 1/N ▶ · 연보라 변수칸)"]
    M3["③ 실물 폰 미리보기 & 캐러셀 파노라마 N분할"]
  end
  WS --> T45
  subgraph OUT["마감 · 납품 · 라이브 반영"]
    ZIP["ImageCapturer.js · ZIP 추출"]
    FIN["save_cockpit_final / save_home_landing_config"]
  end
  T45 --> ZIP
  T45 --> FIN
```

## 3. [도면 3] DB(시트 · 드라이브 JSON · 로컬스토리지) 구조 및 계정 격리 ERD
```mermaid
erDiagram
  MEMBER_LEDGER {
    string kakao_id PK "카카오ID (주 식별자)"
    string phone "연락처 (보조 식별자 · 숫자 정규화)"
    string last4 "전화 뒷4자리 (구글챗 표기)"
    string name "이름 (단독 매칭 절대 금지)"
    string channel_name "채널명"
    string plan "플랜 (가망고객/Starter/PRO/운영자)"
    string stage "현재진행단계 (설계완료·세팅요청 등)"
    string latest_file_id FK "최근파일ID (Drive JSON 참조)"
    string drafts_json "설계초안목록JSON (타 기기 복원)"
    datetime first_visit_at "최초방문일시"
    datetime last_active_at "최근활동일시"
  }
  ACTIVE_WORK_QUEUE {
    string file_id_in_meta PK "_SYS_META 내부 fileId"
    string kakao_id_in_meta FK "_SYS_META 내부 kakaoId"
    string channel_name "채널명 (12열 중 1열)"
    string role "역할 (마스터 / 관리자)"
    string name_and_nick "성함 · 카톡 닉네임"
    string phone "전화번호"
    string plan "플랜 (원장 양방향 동기화)"
    string usage_count "사용횟수 (PRO 채널 합산)"
    string setting_status "활성노출: 결제·세팅요청/수정요청/시안수정요청/미확인"
    datetime submitted_at "접수일시"
    boolean detail_and_done "상세보기(J) · 완료체크(K→이력이동)"
    string sys_meta_hidden "13열 숨김 _SYS_META JSON (완료행 hideRows)"
  }
  DRIVE_CAMPAIGN_JSON {
    string file_id PK "Drive 파일ID (파트너접수함 .json · 홈CMS gmt_home_landing_config.json)"
    string client_draft_id UK "멱등 키 (중복 제출·사진 병합 기준)"
    string owner_kakao_id FK "소유자 kakaoId (교차열람 차단)"
    string owner_phone_digits "소유자 연락처 숫자 (성함 단독매칭 금지)"
    json campaign_core_context "인터뷰 4단계 핵심 맥락·타겟·혜택"
    json admin_5tabs "고마워톡 어드민 5탭 1:1 데이터"
    json must_use_4slots "brand_logo/hero_cover/field_case/profile_photo · gmt_home_media(GIF)"
  }
  BROWSER_LOCAL_CACHE {
    string acct_scope PK "계정스코프 (kakaoId 또는 phoneDigits)"
    json gmt_hub_drafts "gmt_hub_drafts_acctScope (설계 초안)"
    json gmt_hub_submits "gmt_hub_submits_acctScope (제출 이력)"
    json gmt_hub_visuals "gmt_hub_visuals_acctScope (재사용 로고·사진)"
    json gmt_home_landing_cache "gmt_home_landing_cache_v1 (0ms SWR 홈랜딩 캐시)"
    number sort_ts_ms "createdAtMs/updatedAtMs 최신순 정렬키"
  }
  MEMBER_LEDGER ||--o{ ACTIVE_WORK_QUEUE : "kakao_id / phone 기준 1:N"
  MEMBER_LEDGER ||--o{ DRIVE_CAMPAIGN_JSON : "latest_file_id 및 drafts_json"
  ACTIVE_WORK_QUEUE ||--|| DRIVE_CAMPAIGN_JSON : "_SYS_META.fileId 1:1 원본"
  BROWSER_LOCAL_CACHE }o--|| MEMBER_LEDGER : "acctScope 물리 분리 (계정전환시 초기화)"
```

> **계정 격리 절대 원칙:** 서버(`canPartnerAccessCampaignRecord_`)와 클라이언트(`doesHubItemBelongToAccount`) 모두 **`kakaoId` 또는 정규화 `phoneDigits` 일치**로만 소유권을 판정하며 성함·브랜드명 단독 매칭을 금지한다. `파트너캠페인관제탑` 메인 시트는 활성 작업 4상태만 노출하고 `세팅완료`/비작업 행은 `hideRows`로 자동 숨김 처리한다(허브·미러 조회 100% 유지).

## 4. [도면 4] 고객 행동 단계별 DB 기록 & 모바일 구글챗 1줄 알림 타이밍도
```mermaid
sequenceDiagram
  autonumber
  actor User as 파트너(고객)
  participant IB as InterviewBot.html
  participant GAS as Backend_Proxy.gs
  participant Ledger as 시트: 회원·리드원장
  participant Queue as 시트: 파트너캠페인관제탑
  participant Drive as Drive JSON
  participant GChat as 모바일 구글챗(1줄)
  actor Admin as 대표님(조종석/시트)
  Note over User,GChat: ① 최초 로그인 (관제탑 행 추가 0건 · 원장 전용 기록)
  User->>IB: 카카오 로그인 (#auth-gate)
  IB->>GAS: doPost verifyUserAndQuota
  GAS->>Ledger: 회원 upsert (최초·최근방문, 플랜)
  GAS->>GChat: 👋 [첫방문] 이름(뒷4자리·채널명) · 플랜 로그인

  Note over User,GChat: ② 전략 설계도 도달 (관제탑 행 추가 0건 · 쿼터 차감 0건)
  User->>IB: 4단계 인터뷰 완료 → 설계도 진입
  IB->>GAS: doPost sync_blueprint_lead (clientDraftId)
  GAS->>Drive: 초안 JSON 저장/갱신
  GAS->>Ledger: 설계완료(신청대기) + 설계초안목록JSON 갱신
  GAS->>GChat: 👀 [설계완료] 이름(뒷4자리·채널명) · 캠페인명

  Note over User,GChat: ③ 무료 세팅 신청 vs 유료 패스트트랙 제출
  User->>IB: 채널 연동 신청(가망) 또는 5단계 제출(유료)
  IB->>GAS: doPost submit_campaign / request_admin_setting
  GAS->>Drive: 최종 CampaignMaster JSON 저장 (fileId 확정)
  GAS->>Queue: 활성 작업행 기록 (결제·세팅요청) + 최상단 정렬
  GAS->>Ledger: 진행단계·최근파일ID 동기화
  alt 가망고객 무료 첫 세팅
    GAS->>GChat: 🚨 [세팅요청] 이름(뒷4자리·채널명) · 캠페인명 (무료첫세팅)
  else 유료회원 패스트트랙
    GAS->>GChat: 👑 [유료의뢰] 이름(뒷4자리·채널명) · 캠페인명 (패스트트랙)
  end

  Note over User,GChat: ④ 완료 화면·허브에서 로고·사진 추가 등록 (동일 fileId 병합)
  User->>IB: 4슬롯 로고·사진 업로드
  IB->>GAS: doPost submit_campaign (동일 fileId/clientDraftId 병합)
  GAS->>Drive: must_use 4슬롯 병합 갱신 (행 중복 생성 0건)
  GAS->>GChat: 📸 [사진등록] 이름(뒷4자리·채널명) · 캠페인명 (사진 N장)

  Note over User,GChat: ⑤ 고객 시안·세팅 수정 요청
  User->>IB: 파트너 수정 뷰(#stage-self-edit)에서 수정 제출
  IB->>GAS: doPost submit_partner_revision
  GAS->>Drive: 수정 diff 및 새 버전 저장
  GAS->>Queue: 수정요청 상태 전환 + 활성 대기열 최상단 복귀
  GAS->>Ledger: 진행단계 수정요청 동기화
  GAS->>GChat: ✏️ [수정요청] 이름(뒷4자리·채널명) · 캠페인명

  Note over User,Admin: ⑥ 전문가 세팅 완료 (메인 작업열 자동 숨김 · 이력/원장 동기화)
  Admin->>GAS: 조종석 완료(save_cockpit_final) 또는 시트 상태변경(onMagnifierSheetEdit)
  GAS->>Queue: 세팅완료 전환 + hideRows 자동 숨김 (캠페인접수이력 연동)
  GAS->>Ledger: 진행단계 세팅완료 동기화 (파트너 허브·미러 열람 100% 보존)
```

> **구글챗 알림 포맷 규격:** `sanitizeSingleLineGChatMessage_`로 줄바꿈 0건 · URL 0건의 순수 1줄을 강제하며 `claimGChatAlertOnce_`(ScriptProperties `GMT_V1052_GCHAT_DEDUP`)로 중복 발송을 차단한다.

## 5. [도면 5 & 매핑표] 코드 파일별 역할 · 실측 줄 수 · 모듈 분리 완료 구조 & 비대화 방지 예산
### 5-1. 현행 핵심 코드 파일 실측 현황 (`V12.1`)

| 파일 경로 | 실측 줄 수 | 담당 도면 구역 | 핵심 역할 | 절대 불변 가드 |
| :--- | :---: | :--- | :--- | :--- |
| `InterviewBot.html` | **1,078줄** | 도면 2 (진입 셸) | 순수 HTML DOM 마크업 · CSS/5대 모듈 클래식 `<script src="?v=10.6.7">` 로더 셸 · `#ib-home-landing-root` · 듀오톤 SVG 토글/계정 전환 시트 · ROAS 모달 호스트 | **`<= 2,800줄`** · 인라인 `<style>`/`<script>` 0줄 · `file://` 호환 |
| `styles/interview-bot.css` | **14,512줄** | 도면 2 (스타일) | 파트너 앱 전체 CSS · 실물 4/4 카톡+상단 스카이블루 `[발송 의도 보기]`/`[수정]` 줄 · 6종 무문자 듀오톤 SVG 모션 키프레임(`114px` 스테이지)·`.gmt-ui-ico` 듀오톤 시인성·3단 미니멀 ROAS 모달 | 로컬 상대 `url()` 404 0건 · `LandingBuilder` 간섭 0건 |
| `styles/ib-home-landing.css` | **650줄** | 도면 2 (앞단 랜딩) | 앞단 소개 랜딩 모바일 퍼스트(`360px~`) 에디토리얼 스타일 · 4종 이미지/GIF/루프비디오 프레임(`object-fit:cover`) · `?embed=home_preview` 포커스 링/토스트 · 하단 고정 CTA 독 | **`<= 700줄`** · 금지어 0건 · 가로 넘침 0px |
| `modules/ib-core-state.js` | **7,274줄** | 도면 1 · 도면 2 · 도면 3 | `ST` 상태·`45~60s` 제출 타임아웃/중복접수 복원·계정 전환·단일 다크 히어로/네온 가로 바 ROAS 엔진·듀오톤 `gmtUiIcon`·`buildSlotBriefingSvgHtml`(무문자 대형 듀오톤 6종 모션 일러스트) | **`<= 9,500줄`** · API 키/금지어 0건 · `window.*` 호환 |
| `modules/ib-home-landing.js` | **724줄** | 도면 1 · 도면 2 · 도면 3 | `GMT_HOME_LANDING_CONFIG`(`gmt-home-cms-v1`+`navMenu`/`partnerCenter` 예약)·`mergeHomeLandingConfig` XSS URL 차단·`localStorage` 0ms SWR·GIF/비디오 2단 폴백·`?embed=home_preview` `postMessage` 브리지 | **`<= 750줄`** · 금지어 0건 · 중복 인증 로직 금지 |
| `modules/ib-hub.js` | **1,334줄** | 도면 2 · 도면 3 | `#stage-welcome` 환영 홈·`#stage-hub` 다계정 격리(`acctScope`)·최신순 정렬·복제·계정 전환 | **`<= 9,500줄`** · 성함 단독매칭 금지 · `sortTsMs` 내림차순 |
| `modules/ib-interview-v105.js` | **5,967줄** | 도면 2 · 도면 4 | 4대 진입점·1단계 단일 통합 가격 블록(8칩↔입력 양방향 동기화)+듀오톤 `상시/1회` 2택 칩·5단계 260KB 이미지 리사이즈·`45~60s` 멱등 제출/중복접수 복원 | **`<= 9,500줄`** · 0-LLM 제출 · `clientDraftId` 멱등성 |
| `modules/ib-partner-review.js` | **9,075줄** | 도면 2 · 도면 4 | `#stage-self-edit` 실물 미러·4/4 카톡 상단 유틸리티 줄·하단 독 듀오톤 `lock`/`list-menu`·`3.6초` RAF 인스타 스토리 타임워프·UI 크롬 이모지 0건·네온 바 ROAS | **`<= 9,500줄`** · 모든 모듈 로드 후 최하단 부트스트랩 |
| `engines/RagInterviewEngine.js` | **18,495줄** | 도면 1 · 도면 2 · 도면 3 | RAG 상담·동적 연료·5탭 빌더·15개 시리즈 하드 캡·객단가 파서(`parseActualTicketPriceKrw`)·`inferCampaignRecurrenceMode`(상시=간격발송 / 1회=D-3·D-1·직전 날짜발송) | `window.*` 전역 노출 유지 · 금지어 0건 · 쿼리 `?v=10.5.5` |
| `LandingBuilder.html` | **19,595줄** | 도면 1 · 도면 2-B · 도면 2(미러) | 최상단 `[홈페이지 작업실]` 스위처+마운트 로더 · 어드민 5탭 조종석(`V10.7` 브리핑·v8.0 친구톡/파노라마)·1,000px 랜딩·`?embed=partner_preview` | 탭 2 `1,000px`(`888px` 본문/최소 `36px` 폰트) · 금지어/API 키 0건 |
| `modules/lb-home-cms.js` | **1,035줄** | 도면 1 · 도면 2-B | 조종석 `[홈페이지 작업실]` 5섹션 직관 폼 · 4슬롯 `Gemini Nano Banana 3` 3모드 프롬프트 생성기 · GIF 무손실/정지 1,400px 업로드 · `?embed=home_preview` 실시간 미러 · 금지어 차단 · `navMenu`/`partnerCenter` 보존 | **`<= 1,100줄`** · 금지어/이모지 0건 · `file://` 호환 |
| `styles/lb-home-cms.css` | **249줄** | 도면 2-B (홈CMS) | 조종석 `[홈페이지 작업실]` 상단 툴바 · 좌측 5섹션 카드·프롬프트/드롭존 · 우측 모바일(`375px`)/PC 와이드 실시간 미리보기 분할 레이아웃 스타일 | **`<= 550줄`** · 기존 5탭·`partner_preview` 무간섭 |
| `Backend_Proxy.gs` | **14,107줄** | 도면 1 · 도면 3 · 도면 4 | GAS 웹앱 라우터(`doGet`/`doPost`) · 카카오 인증 · Gemini 프록시 · 2탭 시트 · 드라이브 · 1줄 챗 · 홈CMS 3종(`get/save_home_landing_config`, `upload_home_landing_media` GIF 무손실) | **백틱(`` ` ``) 0건** · `models/gemini-3.8-flash`(+404 폴백) · 성함 단독매칭 금지 |
| `Sheet_ControlTower_Magnifier.gs` | **2,866줄** | 도면 1 · 도면 3 · 도면 4 | 시트 메뉴(`🧹 작업중만 보기` / `👁️ 전체 보기`) · 740×660 돋보기 모달 · `onMagnifierSheetEdit` | **백틱(`` ` ``) 0건** · `MAG_`/`mag` 접두사 충돌 방지 · 단독 프로젝트 호환 |
| `engines/ImageCapturer.js` | **816줄** | 도면 1 · 도면 2(5단계) | 장당 150KB 이미지 압축 · 해상도 고정(`1400/2x`) 캡처 · 전체 ZIP 패키징 | 타 프로젝트 재활용 범용 엔진 유지 |
| `Proposal.html` | **113줄** | 도면 1 · 도면 2(진입) | V8.0 경량 포털 리다이렉트(`?p=<fileId>` → `InterviewBot.html`) | `ea1c976` 대비 0바이트 무변경 잠금 유지 |

### 5-2. 도면별 7대 현행 도메인 테스트 스위트 매핑 (`node tests/run_active_suites.js`)
| 활성 스위트 (`tests/`) | 검증 도면 구역 | 핵심 검증 범위 |
| :--- | :---: | :--- |
| `suite_01_architecture_and_security_guards.js` | 도면 §0 · §5 | `.gs` 백틱 0건 · JS 문법 · API 키/금지어 0건 · `ARCHITECTURE.md` · **`InterviewBot.html <= 2,800줄` / 모듈당 `<= 9,500줄` 가드** |
| `suite_02_auth_quota_and_billing_circuit.js` | 도면 §1 · §3 | 전화번호 미등록 선차단 · UTF-8 닉네임 무손실 · 등급/PRO 채널 합산 쿼터 · 2-Track 과금 서킷브레이커 |
| `suite_03_control_tower_ledger_and_gchat.js` | 도면 §3 · §4 | 원장 전용 기록 · 관제탑 활성 작업열 노출/`세팅완료` 자동 숨김/이력 복귀 · 6종 순수 1줄 구글챗 알림 |
| `suite_04_hub_isolation_and_welcome_routing.js` | 도면 §2 · §3 | 환영 홈 · 동명이인 다계정 허브/`gmt_hub_*` 격리 · 최신순 정렬 · 사본 복제(알림 0건) · 헤더 0px 비겹침 |
| `suite_05_v105_unified_interview_and_blueprint.js` | 도면 §2 | 4대 진입점 단일화(`enterV105UnifiedStep1`) · 풀폭 1~4단계 · `scrollTop=0` · 분기 72h 설계도 · PC CTA 정렬 |
| `suite_06_fast_submit_and_tiered_visuals.js` | 도면 §2 · §4 | 0-LLM 멱등 제출/1회 자동 재시도 · 유료 5단계/가망 완료·허브 4슬롯 경량 압축 병합(무료 슬롯 무차감) |
| `suite_07_cockpit_and_partner_review_mirror.js` | 도면 §1 · §2 | 조종석 4슬롯 매핑 · `gmt-hitl-v5.2` 비주얼 하드 락 · 1,000px 분할 슬라이싱 · 파트너 미러 뷰/`ADMIN_READONLY_PREVIEW` |

- **모듈 분리 호환 & 아카이브:** `tests/helpers/frontend_bundle.js`(`readInterviewBotBundle()`)로 분리된 CSS·4대 JS 모듈을 통합 검증하며, 과거 버전 누적 테스트(`test_v40`~`test_v105_5`, 64개)는 `tests/archive/`에 격리 보관한다.

### 5-3. `InterviewBot.html` 물리 모듈 분리 구조 & 비대화 방지 예산 (완료)
```mermaid
flowchart LR
  IB_SHELL["InterviewBot.html<br/>1,078줄 (<= 2,800줄)"]
  CSS["styles/interview-bot.css<br/>14,512줄"]
  CSS_HL["styles/ib-home-landing.css<br/>650줄 (<= 700줄)"]
  M1["modules/ib-core-state.js<br/>7,274줄 (<= 9,500줄)"]
  M2["modules/ib-hub.js<br/>1,334줄 (<= 9,500줄)"]
  M3["modules/ib-interview-v105.js<br/>5,967줄 (<= 9,500줄)"]
  M4["modules/ib-partner-review.js<br/>9,075줄 (<= 9,500줄)"]
  M5["modules/ib-home-landing.js<br/>724줄 (<= 750줄)"]
  IB_SHELL --> CSS
  IB_SHELL --> CSS_HL
  IB_SHELL --> M1
  M1 --> M2
  M2 --> M3
  M3 --> M4
  M4 --> M5
```

- **분리 원칙 & 영구 게이트:** ES Module(`type="module"`) 없이 `file://` 100% 호환되는 클래식 `<script src="modules/ib-*.js?v=10.6.7">` 순차 로드 + 최하단 부트스트랩 구조를 유지하며, `suite_01` 줄 수 상한 가드와 `node tests/run_active_suites.js` 7 PASS / 0 FAIL을 필수 게이트로 강제한다.

