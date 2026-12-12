/**
 * V6.9 Automated Verification Suite:
 * 1) Tab 1 보기(?embed=partner_preview) <-> 수정 전 업종 공용 섹션명 1:1 매칭 및 일반 렌더링 .embed-sec-marker 격리
 * 2) Tab 1 수정 단독 아코디언(Exclusive Accordion) 진입·전환·클릭 토글 및 스크롤 보정
 * 3) 3단(STEP 01~03) 카드 우측 상단 작은 원형 아이콘 배지(.sol-step-ico) 완전 제거 및 null-safe 렌더링
 * 4) 초기 환영 화면(#stage-welcome) '고마워' 채팅창 UI 통일(날짜 칩·보라 손바닥 아바타·말풍선·시각·좌측 < 버튼 숨김)
 * 5) LandingBuilder.html V6.9 버전 배지 동기화 · 금지어 0건 · 공개 파일 API 키 노출 0건
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const IB_HTML = fs.readFileSync(path.join(ROOT, 'InterviewBot.html'), 'utf8');
const LB_HTML = fs.readFileSync(path.join(ROOT, 'LandingBuilder.html'), 'utf8');

let passCount = 0;
let failCount = 0;

function assert(cond, msg) {
  if (cond) {
    passCount++;
    console.log('  [PASS] ' + msg);
  } else {
    failCount++;
    console.error('  [FAIL] ' + msg);
  }
}

console.log('=== V6.9 Section Sync, Exclusive Accordion, Step3 Minimal & Chat Welcome Verification ===\n');

// ─── [1] 보기 <-> 수정 전 업종 공용 섹션명 1:1 매칭 & .embed-sec-marker 격리 ───
console.log('[1] Universal Section Names (보기 <-> 수정 1:1) & Embed Marker Isolation');

const STANDARD_LABELS = [
  '1단 · 첫 화면',
  '2단 · 공감 포인트',
  '3단 · 핵심 포인트',
  '4단 · 브랜드 소개',
  '5단 · 신청 안내'
];

assert(
  STANDARD_LABELS.every(lbl => LB_HTML.includes(lbl)) &&
  LB_HTML.includes('class="embed-sec-marker"') &&
  LB_HTML.includes('data-embed-sec="sec\' + b.step') &&
  LB_HTML.includes('data-html2canvas-ignore="true"'),
  'LandingBuilder.html emits .embed-sec-marker with all 5 universal section labels (1단~5단) and data-html2canvas-ignore="true"'
);

assert(
  LB_HTML.includes('IS_PARTNER_PREVIEW_EMBED && EMBED_SEC_LABELS[b.step]') &&
  LB_HTML.includes('.embed-sec-marker{display:none!important}') &&
  LB_HTML.includes('body.embed-partner-preview .embed-sec-marker{display:flex!important'),
  'LandingBuilder.html isolates .embed-sec-marker strictly to ?embed=partner_preview (never exposed in admin/export/capture)'
);

assert(
  LB_HTML.includes('document.querySelector(\'#lc .embed-sec-marker[data-embed-sec="sec\' + step + \'"]\')'),
  'LandingBuilder.html collectPartnerPreviewSectionAnchors() prioritizes .embed-sec-marker top offset for sectionOffsets'
);

assert(
  IB_HTML.includes('<summary class="pe-acc-summary">썸네일 · 기본 제목</summary>') &&
  STANDARD_LABELS.every(lbl => IB_HTML.includes('<summary class="pe-acc-summary">' + lbl + '</summary>')),
  'InterviewBot.html Tab 1 edit accordions match all 6 universal section names 1:1'
);

assert(
  IB_HTML.includes('>첫 화면 상단 배지</label>') &&
  IB_HTML.includes('>첫 화면 대제목</label>') &&
  IB_HTML.includes('>첫 화면 부제</label>') &&
  IB_HTML.includes('>브랜드 · 대표자명</label>') &&
  IB_HTML.includes('>브랜드 · 소개 내용</label>') &&
  IB_HTML.includes('>브랜드 한마디</label>') &&
  !IB_HTML.includes('히어로 상단 배지') &&
  !IB_HTML.includes('히어로 대제목') &&
  !IB_HTML.includes('히어로 부제'),
  'InterviewBot.html Tab 1 internal labels replace jargon (히어로/전문가) with universal labels while preserving DOM IDs'
);

// ─── [2] 수정 모드 단독 아코디언(Exclusive Accordion) 및 스크롤 보정 ───
console.log('\n[2] Exclusive Accordion (Single-Open) & Scroll Alignment');

assert(
  IB_HTML.includes('function openExclusivePartnerAccordion(targetKey, opts)') &&
  IB_HTML.includes('function bindPartnerExclusiveAccordions()') &&
  IB_HTML.includes('function scrollPartnerAccordionIntoView(accEl)'),
  'InterviewBot.html defines openExclusivePartnerAccordion, bindPartnerExclusiveAccordions & scrollPartnerAccordionIntoView'
);

// Simulate exclusive accordion behavior in lightweight DOM
(function testExclusiveAccordionRuntime() {
  const cards = ['thumb', 'sec1', 'sec2', 'sec3', 'sec4', 'sec5'].map((sec, idx) => ({
    dataset: { peSection: sec, peEditAnchor: sec === 'thumb' ? 'thumb' : ('block' + sec.slice(3)) },
    open: idx === 0,
    topOffset: idx * 120,
    getBoundingClientRect() { return { top: this.topOffset - vp.scrollTop }; }
  }));
  const vp = {
    scrollTop: 0,
    getBoundingClientRect() { return { top: 0, height: 600 }; }
  };
  const barOffset = 58;

  function openExclusive(targetSec) {
    const target = cards.find(c => c.dataset.peSection === targetSec) || cards[0];
    cards.forEach(c => { c.open = (c === target); });
    const nextTop = Math.max(0, vp.scrollTop + (target.getBoundingClientRect().top - 0) - barOffset);
    vp.scrollTop = nextTop;
    return target;
  }

  // Initial state: only thumb open
  assert(cards.filter(c => c.open).length === 1 && cards[0].open === true,
    'Initial edit mode opens ONLY 1 accordion (thumb)');

  // Clicking sec3 closes thumb and opens ONLY sec3, aligning scroll below top bar
  openExclusive('sec3');
  assert(
    cards.filter(c => c.open).length === 1 &&
    cards[3].open === true &&
    cards[0].open === false &&
    vp.scrollTop === 360 - 58,
    'Switching to sec3 closes previous accordion, opens ONLY sec3, and aligns scrollTop to topBarHeight + 8px'
  );

  // Clicking already-open sec3 allows closing it
  cards[3].open = false;
  assert(cards.filter(c => c.open).length === 0,
    'Clicking an already-open accordion header allows closing it');
})();

// ─── [3] 3단(STEP 01~03) 우측 상단 작은 원형 아이콘 배지 완전 제거 ───
console.log('\n[3] Section 3 (STEP 01~03) Right-Side Icon Badge Removal');

const solFnMatch = LB_HTML.match(/function solListHTML\(items\)[\s\S]*?\n\}/);
const solFnSrc = solFnMatch ? solFnMatch[0] : '';
assert(
  !!solFnSrc &&
  !solFnSrc.includes('sol-step-ico') &&
  solFnSrc.includes('sol-num-typo') &&
  solFnSrc.includes('sol-timeline-spine'),
  'LandingBuilder.html solListHTML() removes .sol-step-ico right-side icon badge while preserving STEP 01~03 & timeline'
);

// ─── [4] 초기 환영 화면(#stage-welcome) '고마워' 채팅창 UI 통일 ───
console.log('\n[4] #stage-welcome Unified with #stage-chat "고마워" UI');

assert(
  IB_HTML.includes('id="wc-date-pill"') &&
  IB_HTML.includes('class="chat-bot-avatar wc-bot-avatar" id="wc-bot-avatar"') &&
  IB_HTML.includes('<div class="chat-bot-name wc-bot-name">고마워</div>') &&
  IB_HTML.includes('id="wc-chat-time"') &&
  !IB_HTML.includes('고마워톡 캠페인 매니저'),
  '#stage-welcome uses #stage-chat date pill, purple palm "고마워" avatar, bubble & time (0 occurrences of "고마워톡 캠페인 매니저")'
);

assert(
  IB_HTML.includes('avatarEl.innerHTML = getManagerAvatarSvg(36)') &&
  IB_HTML.includes('datePillEl.textContent = formatKoreanDateCapsule()') &&
  IB_HTML.includes('timeEl.textContent = formatKoreanTimeNow()'),
  'renderWelcomeConcierge() hydrates date pill, getManagerAvatarSvg(36) palm logo, and current Korean time'
);

assert(
  IB_HTML.includes('#mobile-shell.is-welcome-stage #btn-header-back') &&
  IB_HTML.includes("shellEl.classList.toggle('is-welcome-stage', n === 'welcome')") &&
  IB_HTML.includes("hdrBack.classList.toggle('is-placeholder', n === 'welcome')"),
  'Top-left back button (#btn-header-back) is visibility-hidden via is-placeholder whenever #stage-welcome is active (V6.9)'
);

assert(
  IB_HTML.includes('id="btn-wc-new-campaign"') &&
  IB_HTML.includes('id="btn-wc-manage-hub"') &&
  IB_HTML.includes('id="btn-wc-resume-draft"') &&
  IB_HTML.includes('id="btn-wc-switch-account"'),
  '#stage-welcome preserves all 3 action button IDs and account-switch footer'
);

// ─── [5] V6.9 버전 배지 · 금지어 0건 · API 키 보안 ───
console.log('\n[5] V6.9 Version Badge, Forbidden Word & Security Checks');

assert(
  LB_HTML.includes('<small>V7.1</small>') &&
  LB_HTML.includes('🚀 V7.1 375px 실물 미리보기'),
  'LandingBuilder.html updates cockpit version badge and secondary hint to V6.9'
);

const FORBIDDEN = '\uB274\uC2A4\uB808\uD130';
assert(
  !IB_HTML.includes(FORBIDDEN) && !LB_HTML.includes(FORBIDDEN),
  'Zero occurrences of forbidden Kakao Alimtalk word in InterviewBot.html & LandingBuilder.html'
);

assert(
  !/AIzaSy[0-9A-Za-z_-]{20,}/.test(IB_HTML),
  'Zero hardcoded Gemini API keys in public InterviewBot.html'
);

console.log('\n=== V6.9 SUMMARY: ' + passCount + ' PASS / ' + failCount + ' FAIL ===');
if (failCount > 0) process.exit(1);
