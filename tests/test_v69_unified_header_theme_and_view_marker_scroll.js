/**
 * V6.9 전 화면 52px 1줄 상단 헤더·색감(#182232)·'← 처음으로' 복귀 동선 완전 통일
 * + 보기 모드 섹션명(.embed-sec-marker) 정위치 스크롤 노출 수리 검증
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const ibHtml = fs.readFileSync(path.join(ROOT, 'InterviewBot.html'), 'utf8').replace(/\r\n/g, '\n');
const lbHtml = fs.readFileSync(path.join(ROOT, 'LandingBuilder.html'), 'utf8');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ✅', name);
  } catch (err) {
    console.error('  ❌', name);
    console.error('    ', err && err.stack ? err.stack : err);
    process.exitCode = 1;
  }
}

console.log('=== [V6.9] Unified 1-Row Header, #182232 Theme & View Marker Scroll Tests ===');

test('1) 전 화면 52px 1줄 3열 그리드 헤더 + 우측 [내 캠페인 함] 제거 + #stage-hub 2층 헤더 폐지', () => {
  assert.ok(
    ibHtml.includes('grid-template-columns: minmax(96px, 1fr) auto minmax(96px, 1fr)'),
    '1줄 3열 그리드 헤더 CSS가 존재해야 합니다'
  );
  assert.ok(
    ibHtml.includes('id="hdr-unified-title"'),
    '중앙 타이틀(#hdr-unified-title)이 존재해야 합니다'
  );
  assert.ok(
    !ibHtml.includes('id="btn-top-campaign-hub"'),
    '헤더 우측 [내 캠페인 함] 알약 버튼(#btn-top-campaign-hub)이 제거되어야 합니다'
  );
  assert.ok(
    !ibHtml.includes('id="btn-hub-back-welcome"'),
    '#stage-hub 2층 중복 서브헤더(#btn-hub-back-welcome)가 제거되어야 합니다'
  );
  assert.ok(
    ibHtml.includes('id="hub-meta-bar"'),
    '#stage-hub에 1줄 무채색 메타 바(#hub-meta-bar)가 존재해야 합니다'
  );
  assert.ok(
    ibHtml.includes("if (st === 'welcome') titleEl.textContent = '고마워톡'"),
    'welcome 화면 중앙 타이틀이 고마워톡이어야 합니다'
  );
  assert.ok(
    ibHtml.includes("else if (st === 'hub') titleEl.textContent = '내 캠페인 함'"),
    'hub 화면 중앙 타이틀이 내 캠페인 함이어야 합니다'
  );
  assert.ok(
    ibHtml.includes("else if (st === 'self-edit') titleEl.textContent = '시안 확인 · 수정'"),
    'self-edit 화면 중앙 타이틀이 시안 확인 · 수정이어야 합니다'
  );
  assert.ok(
    ibHtml.includes("else titleEl.textContent = '새 캠페인 만들기'"),
    'chat 화면 중앙 타이틀이 새 캠페인 만들기여야 합니다'
  );
});

test('2) 좌측 복귀 동선(← 처음으로 / ← 내 캠페인 함) 및 진행 중 이탈 확인 모달 분기', () => {
  assert.ok(
    ibHtml.includes("ST.selfEdit.entrySource"),
    'ST.selfEdit.entrySource로 진입 출처를 기록해야 합니다'
  );
  assert.ok(
    ibHtml.includes("entrySource === 'hub'") && ibHtml.includes("← 내 캠페인 함"),
    'hub에서 진입한 self-edit는 ← 내 캠페인 함을 표시해야 합니다'
  );
  assert.ok(
    ibHtml.includes("leave_chat_to_welcome"),
    '채팅 진행 중 ← 처음으로 클릭 시 이탈 확인 모달(leave_chat_to_welcome)을 거쳐야 합니다'
  );
  assert.ok(
    ibHtml.includes("leaveTarget === 'welcome'"),
    'self-edit dirty 이탈 모달 확인 시 entrySource에 따라 welcome/hub로 분기해야 합니다'
  );
});

test('3) 전 화면 #182232 다크 네이비 원톤 통일, #flt-launcher 전 화면 비노출, #stage-welcome 스크롤 여백', () => {
  assert.ok(
    ibHtml.includes('.wc-choice-card.is-primary {\n  background: #182232;'),
    '환영 홈 메인 액션 카드 배경이 #182232 다크 네이비로 통일되어야 합니다'
  );
  assert.ok(
    ibHtml.includes('#flt-launcher,\n.flt-launcher,') && ibHtml.includes('display: none !important;'),
    '#flt-launcher가 전 화면에서 display: none !important 처리되어야 합니다'
  );
  assert.ok(
    ibHtml.includes('overflow-y: auto;\n  -webkit-overflow-scrolling: touch;'),
    '#stage-welcome에 모바일 스크롤 및 하단 여백이 적용되어야 합니다'
  );
  assert.ok(
    ibHtml.includes('#stage-self-edit .pe-mirror-wrap') && ibHtml.includes('padding-bottom: 0;'),
    '#stage-self-edit 미리보기 하단 240px 공백이 V7.4 0px 도킹으로 제거되어야 합니다'
  );
  assert.ok(
    ibHtml.includes('.gemini-send-btn {\n  background: #182232;'),
    '#stage-chat 전송 버튼이 #182232로 통일되어야 합니다'
  );
});

test('4) LandingBuilder post-scale sectionOffsets(docTop 기준) + InterviewBot 뷰포트 좌표 차분(+10px) 스크롤 정렬', () => {
  assert.ok(
    lbHtml.includes('document.documentElement.getBoundingClientRect'),
    'LandingBuilder가 documentElement.getBoundingClientRect().top 기준으로 실측 좌표를 계산해야 합니다'
  );
  assert.ok(
    lbHtml.includes('applyPartnerPreviewResponsiveScale();') && lbHtml.includes('sectionOffsets: sectionOffsets'),
    'applyPartnerPreviewResponsiveScale() 직후 sectionOffsets를 전송해야 합니다'
  );
  assert.ok(
    ibHtml.includes('const desiredViewportY = topBarBottom + 10;') &&
    ibHtml.includes('targetViewportY - desiredViewportY'),
    '수정 -> 보기 전환 시 peTopControlBar.bottom + 10px 기준으로 스크롤 정렬해야 합니다'
  );
  assert.ok(
    ibHtml.includes('(topBarBottom + 28) - (Number(iframeRect.top) || 0)'),
    '보기 -> 수정 전환 시 topBarBottom + 28 기준선으로 현재 섹션을 판별해야 합니다'
  );
});

test('5) 조종석 V6.9 배지 갱신, 금지어 0건, 공개 파일 API 키 노출 0건 확인', () => {
  assert.ok(lbHtml.includes('<small>V10.2</small>'), '조종석 브랜드 배지가 V8.6여야 합니다');
  assert.ok(lbHtml.includes('🚀 V10.2 375px 실물 미리보기'), '조종석 보조 안내가 V7.4여야 합니다');
  const forbidden = '\uB274\uC2A4\uB808\uD130';
  assert.strictEqual(ibHtml.includes(forbidden), false, 'InterviewBot.html에 금지어가 없어야 합니다');
  assert.strictEqual(lbHtml.includes(forbidden), false, 'LandingBuilder.html에 금지어가 없어야 합니다');
  assert.strictEqual(/AIza[0-9A-Za-z_-]{30,}/.test(ibHtml), false, 'InterviewBot.html에 API 키가 하드코딩되지 않아야 합니다');
});

console.log(`\n🎉 V6.9 테스트 ${passed}/5 통과`);
