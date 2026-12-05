/**
 * tests/test_v51_step2_cockpit_hitl.js
 * V5.1-Step2 「항상 열려 있는 고정 Gemini 마스터 명령어 콘솔 + 고마워톡 5대 탭 1:1 대칭 개편
 *             + 한글 기본 이미지 프롬프트(개별 생성 시 영문 자동 변환) + 파트너 필수/참고 이미지 스마트 처리(4단 세로 프로필 카드)
 *             + 76px 대형 24종 SVG & 무손실 크롭 제어」 통합 자동 검증 스위트
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
let pass = 0;
let fail = 0;
const logs = [];

function assert(cond, msg) {
  if (cond) {
    pass++;
    logs.push('  [PASS] ' + msg);
  } else {
    fail++;
    logs.push('  [FAIL] ' + msg);
  }
}

function readUtf8(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function findGitExe() {
  const cands = [
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.2\\resources\\app\\git\\cmd\\git.exe',
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.1\\resources\\app\\git\\cmd\\git.exe',
    'C:\\Program Files\\Git\\cmd\\git.exe',
    'git'
  ];
  for (const p of cands) {
    try {
      execFileSync(p, ['--version'], { stdio: 'ignore' });
      return p;
    } catch (e) {}
  }
  return null;
}

function bootLandingBuilderSandbox(lbHtml) {
  const m = lbHtml.match(/<script>\s*\(function \(\) \{([\s\S]*?)\}\)\(\);\s*<\/script>/);
  if (!m) throw new Error('LandingBuilder inline script not found');
  const scriptBody = m[1];

  const cssVars = {};
  const els = {};
  function mkEl(id) {
    return {
      id: id || '',
      value: '',
      textContent: '',
      innerText: '',
      innerHTML: '',
      checked: false,
      hidden: false,
      disabled: false,
      dataset: {},
      style: { setProperty: (k, v) => { cssVars[k] = v; }, getPropertyValue: k => cssVars[k] || '' },
      classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false },
      addEventListener: () => {},
      removeAttribute: () => {},
      setAttribute: (k, v) => { if (k === 'style') {} },
      getAttribute: () => '',
      hasAttribute: () => false,
      matches: () => false,
      closest: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild: () => {},
      remove: () => {},
      getContext: () => ({
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        fillRect: () => {},
        clearRect: () => {},
        drawImage: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        arc: () => {},
        ellipse: () => {},
        closePath: () => {},
        fill: () => {},
        stroke: () => {},
        save: () => {},
        restore: () => {}
      }),
      toDataURL: () => 'data:image/jpeg;base64,V51MOCKART'
    };
  }
  const docEl = {
    style: {
      setProperty: (k, v) => { cssVars[k] = v; },
      getPropertyValue: k => cssVars[k] || ''
    }
  };
  let fetchCalledCount = 0;
  const sandbox = {
    window: null,
    fetch: async () => {
      fetchCalledCount++;
      return {
        ok: true,
        status: 200,
        json: async () => ({ dataUrl: 'data:image/jpeg;base64,MOCKGENIMG', engine: 'mock-engine' })
      };
    },
    document: {
      readyState: 'loading',
      documentElement: docEl,
      body: mkEl('body'),
      activeElement: null,
      addEventListener: () => {},
      querySelector: s => {
        if (s && s.startsWith('#')) {
          if (!els[s]) els[s] = mkEl(s.slice(1));
          return els[s];
        }
        return mkEl('');
      },
      querySelectorAll: () => [],
      createElement: tag => mkEl(tag)
    },
    location: { protocol: 'file:', hostname: '', search: '', hash: '' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    requestAnimationFrame: fn => fn(),
    console: { log: () => {}, error: () => {}, warn: () => {} },
    setTimeout: () => 0,
    URL: { createObjectURL: () => '', revokeObjectURL: () => {} },
    Blob: function () {},
    FileReader: function () {},
    Image: function () {}
  };
  sandbox.window = sandbox;

  const testCode = scriptBody.replace(
    /if \(document\.readyState === 'loading'\) document\.addEventListener\('DOMContentLoaded', init\); else init\(\);/,
    `window.__V51 = {
      GOMAWARTALK_COCKPIT_SPEC_HEADER, EDITORIAL_SVG_ICON_KEYS_24,
      stateFromData, toCampaignMaster, blankState,
      buildGeminiMasterBriefing, parseGeminiCommandInput, applyGeminiMasterCommand, undoGeminiMasterCommand,
      classifyImageOrientation, applyMustUseImageToState, applyMustUseImageToSlot,
      buildKoreanSlotPrompt, getDefaultSlotPromptKo, buildSmartLocalKoToEnPrompt, translateKoreanPromptForSlot,
      runDirectSlotAiImage, renderInlineEmphasisHtml, getVisualImgInlineStyle,
      renderEditorialSvgIcon, blockHTML, painListHTML, solListHTML, visualSlotHTML, diversifyPainEndings,
      renderT1, renderT2, renderT3, renderTab3FirstAlimtalk, renderT4, renderT5,
      getTelemetryCounts: () => ({ translationCalls: LAST_TRANSLATION_CALL_COUNT, imageApiCalls: LAST_IMAGE_API_CALL_COUNT, undoDepth: GEMINI_UNDO_STACK.length }),
      resetTelemetryCounts: () => { LAST_TRANSLATION_CALL_COUNT = 0; LAST_IMAGE_API_CALL_COUNT = 0; },
      setState: st => { S = st; }, getState: () => S
    };`
  );
  vm.createContext(sandbox);
  vm.runInContext(testCode, sandbox, { filename: 'LandingBuilder.v51.test.js' });
  return { api: sandbox.__V51, els, getFetchCount: () => fetchCalledCount, resetFetchCount: () => { fetchCalledCount = 0; } };
}

async function run() {
  const lbHtml = readUtf8('LandingBuilder.html');
  const botHtml = readUtf8('InterviewBot.html');
  const engSrc = readUtf8('engines/RagInterviewEngine.js');
  const propHtml = readUtf8('Proposal.html');
  const gsSrc = readUtf8('Backend_Proxy.gs');

  logs.push('=== V5.1-Step2 Cockpit HITL Overhaul Verification ===');

  // [1] Static Integrity, Cache ?v=5.1.0 & STRICT 4-FILE LOCK
  logs.push('\n[1] Static Integrity, ?v=5.1.0, V5.1 Badge & Strict 4-File Lock (InterviewBot/RagInterviewEngine/Proposal/Backend_Proxy)');
  assert(lbHtml.includes('engines/ImageCapturer.js?v=5.1.0'), 'LandingBuilder.html loads ImageCapturer.js?v=5.1.0');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=5.1.0'), 'LandingBuilder.html loads RagInterviewEngine.js?v=5.1.0');
  assert(lbHtml.includes('<small>V5.1</small>'), 'Top nav badge displays V5.1');
  assert(!/\uB274\uC2A4\uB808\uD130/.test(lbHtml), '0 banned newsletter words in LandingBuilder.html');
  assert(!/gemini-(1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i.test(lbHtml), '0 legacy text Gemini 1.5/2.0/2.5 references in LandingBuilder.html');
  assert(!/\uB300\uD45C\uB2D8|\uC0AC\uC7A5\uB2D8/.test(lbHtml), '0 banned honoree words in LandingBuilder.html');

  const lbInline = lbHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert(!!lbInline, 'LandingBuilder.html inline script extracted cleanly');
  new vm.Script(lbInline[1], { filename: 'LandingBuilder.html' });
  assert(true, 'LandingBuilder.html inline script compiles cleanly in V8');

  const gitExe = findGitExe();
  assert(!!gitExe, 'Git executable located');
  if (gitExe) {
    ['InterviewBot.html', 'engines/RagInterviewEngine.js', 'Proposal.html', 'Backend_Proxy.gs'].forEach(f => {
      const unstaged = execFileSync(gitExe, ['diff', '--', f], { cwd: ROOT, encoding: 'utf8' });
      const staged = execFileSync(gitExe, ['diff', '--cached', '--', f], { cwd: ROOT, encoding: 'utf8' });
      assert(unstaged.length === 0 && staged.length === 0, 'STRICT FILE LOCK: ' + f + ' git diff is 0 bytes');
    });
  }

  // [2] Surgery 1: Always-Open Fixed Gemini Console & Zero-Base64 5-Tab Briefing Export
  logs.push('\n[2] Surgery 1: Always-Open Fixed Gemini Console & Zero-Base64 5-Tab Briefing Export');
  assert(lbHtml.includes('id="gemini-fixed-console" data-always-open="true"'), 'Always-open #gemini-fixed-console mounted at top of left control column');
  assert(lbHtml.includes('id="btn-copy-gemini-brief"') && lbHtml.includes('id="gemini-cmd-input"') && lbHtml.includes('id="btn-apply-gemini-cmd"') && lbHtml.includes('id="btn-undo-gemini-cmd"') && lbHtml.includes('id="verbatim-lock-badge"'), 'All fixed console controls mounted (brief copy, textarea, apply, undo, verbatim lock badge)');

  const { api, els, getFetchCount, resetFetchCount } = bootLandingBuilderSandbox(lbHtml);

  const fakeMustPortraitB64 = 'data:image/jpeg;base64,' + 'A'.repeat(240);
  const fakeMustShopB64 = 'data:image/jpeg;base64,' + 'B'.repeat(240);
  const fakeRefB64 = 'data:image/png;base64,' + 'C'.repeat(240);

  const step1Json = {
    meta: {
      schema_version: '2.0',
      brand_name: '모아 필라테스 성수',
      landing_style: 'empathy_story',
      hitl_draft_pack: {
        version: '5.1-step1',
        raw_interview_log: [
          { turn: 1, role: 'partner', text: '성수동 직장인 거북목 50분 무료체험 방문 예약 받고 싶어요.' },
          { turn: 2, role: 'partner', text: '원장님 세로 독사진은 신뢰 섹션에 꼭 넣어주세요.' }
        ],
        direction_brief: {
          category_6: 'store_visit',
          target_audience: '거북목·어깨 결림이 고민인 3040 직장인',
          core_offer: '점심 50분 1:1 체형 분석 무료체험',
          conversion_goal: '매장 방문 체험 후 정규 등록',
          internal_style_hint: 'empathy_story'
        }
      }
    },
    partner_info: { owner_name: '김모아', channel_name: '모아 필라테스 성수', current_plan: 'PRO' },
    brand_assets: { primary_color: '#1E3932', secondary_color: '#F7F5EF', logo_base64: 'data:image/png;base64,EXISTINGLOGO' },
    raw_interview_log: [
      { turn: 1, role: 'partner', text: '성수동 직장인 거북목 50분 무료체험 방문 예약 받고 싶어요.' },
      { turn: 2, role: 'partner', text: '원장님 세로 독사진은 신뢰 섹션에 꼭 넣어주세요.' }
    ],
    direction_brief: {
      category_6: 'store_visit',
      target_audience: '거북목·어깨 결림이 고민인 3040 직장인',
      core_offer: '점심 50분 1:1 체형 분석 무료체험',
      conversion_goal: '매장 방문 체험 후 정규 등록',
      internal_style_hint: 'empathy_story'
    },
    tabs_5_drafts: {
      tab1_landing: {
        draft_copy: '거북목 직장인을 위한 50분 체형 분석 무료체험 안내',
        partner_edited: true,
        partner_memo: '원장님 경력 10년 강조 부탁드려요',
        must_use_images: [
          { id: 'm1', dataUrl: fakeMustPortraitB64, roleTag: '인물/대표', width: 680, height: 1020, orientation: 'portrait', caption: '원장님 세로 프로필 사진' },
          { id: 'm2', dataUrl: fakeMustShopB64, roleTag: '매장/현장', width: 1200, height: 900, orientation: 'landscape', caption: '성수 스튜디오 전경' }
        ],
        reference_images: [
          { id: 'r1', dataUrl: fakeRefB64, roleTag: '분위기·색감', width: 1000, height: 1000, orientation: 'square', caption: '따뜻한 우드 톤 참고' }
        ]
      },
      tab2_questions: { draft_questions: "가장 불편한 부위는? — '거북목·어깨' / '허리·골반'", partner_edited: false, partner_memo: '객관식 1문항' },
      tab3_first_alimtalk: {
        draft_message: '안녕하세요 #{이름}님! 무료체험 신청이 정상 접수되었습니다.',
        partner_edited: true,
        partner_memo: '오시는 길 링크 필수',
        actual_links: [{ label: '오시는 길 안내', url: 'https://naver.me/moa-pilates' }],
        images: []
      },
      tab4_delay_alimtalk: {
        draft_series: [{ offsetDays: 3, message: '체험 후 스트레칭 루틴 안내드립니다.' }],
        partner_edited: false,
        partner_memo: '점심시간 전 발송',
        actual_links: [{ label: '후기 모음', url: 'https://example.com/reviews' }]
      },
      tab5_date_alimtalk: {
        draft_series: [],
        partner_edited: false,
        partner_memo: '이번엔 미사용',
        actual_links: []
      }
    },
    tab1_basic_settings: { channel_name: '모아 필라테스 성수', title_30chars: '모아 필라테스 무료체험', description: '성수동 직장인 체형 분석', thumbnail_500x280: { headline: '거북목 직장인\n50분 무료체험' } },
    tab2_landing_content: { output_mode: 'FULL', blocks_1000px: [] }
  };

  const st = api.stateFromData(step1Json, null);
  api.setState(st);

  // Verify portrait must_use auto-placement into Block 4 profile_card & landscape into Block 1 (reference NEVER injected!)
  assert(st.t2.blocks[3].visual_image === fakeMustPortraitB64 && st.t2.blocks[3].layout === 'profile_card' && st.t2.blocks[3].pos_y === 8 && st.t2.blocks[3].must_use_protected === true, 'Portrait must_use photo auto-places into Block 4, switches to profile_card (pos_y=8%), and enables overwrite protection');
  assert(st.t2.blocks[0].visual_image === fakeMustShopB64 && st.t2.blocks[0].frame_ratio === '4:3' && st.t2.blocks[0].must_use_protected === true, 'Landscape 매장/현장 must_use photo auto-places into Block 1 with 4:3 framing and protection');
  assert(st.t1.visual_image !== fakeRefB64 && st.t2.blocks.every(b => b.visual_image !== fakeRefB64), 'reference_images are NEVER auto-injected into landing visual slots');
  assert(st.t5.enabled === false, 'Tab 5 auto-detects disabled state when partner left tab5_date_alimtalk empty');

  // Verify briefing copy format & ZERO Base64 leakage
  const brief = api.buildGeminiMasterBriefing(st);
  assert(brief.startsWith('[GOMAWARTALK_COCKPIT_SPEC: V5.1 | SCHEMA: gmt-hitl-v5.1 | TABS: 5 | SLOTS: thumb,slot1,slot2,slot3]'), 'Briefing starts with exact V5.1 spec header');
  assert(brief.includes('성수동 직장인 거북목 50분 무료체험 방문 예약 받고 싶어요.') && brief.includes('원장님 세로 독사진은 신뢰 섹션에 꼭 넣어주세요.'), 'Briefing includes 100% lossless raw_interview_log');
  assert(brief.includes('store_visit') && brief.includes('거북목·어깨 결림이 고민인 3040 직장인') && brief.includes('원장님 경력 10년 강조 부탁드려요') && brief.includes('https://naver.me/moa-pilates'), 'Briefing includes direction_brief, 5-tab drafts, partner_memo & actual_links');
  assert(brief.includes('[must_use #0]') && brief.includes('680x1020px (portrait)') && brief.includes('[must_use #1]') && brief.includes('1200x900px (landscape)') && brief.includes('[reference #0]') && brief.includes('1000x1000px (square)'), 'Briefing includes must_use & reference image metadata (index, role, WxH, portrait/landscape/square, caption)');
  assert(!/data:image\/|AAAA{10,}|BBBB{10,}|CCCC{10,}/.test(brief), 'Briefing contains STRICTLY 0 Base64 image strings');

  // [3] Surgery 1-2: gmt-hitl-v5.1 Full & Patch Command, Markdown Fence Parsing, Verbatim Lock, Image Preservation, Undo & 0 Paid API Calls
  logs.push('\n[3] Surgery 1-2: gmt-hitl-v5.1 Full/Patch, Verbatim Lock (\\n & **hl**), Existing Image Preservation, Undo & 0 Image API Calls');
  st.t1.visual_image = 'data:image/jpeg;base64,EXISTING_THUMB_AI_PHOTO';
  api.resetTelemetryCounts();
  resetFetchCount();

  const fullMasterPayload = {
    schema: 'gmt-hitl-v5.1',
    mode: 'full',
    verbatim_lock: true,
    brand: { name: '모아 필라테스 성수', primary_color: '#1E3932', landing_style: 'empathy_story' },
    tab1_landing: {
      admin_title: '[성수] 점심 50분 거북목 체형 분석',
      admin_desc: '거북목과 어깨 뭉침을 50분 만에 정밀 체크해 드립니다.',
      thumb: {
        headline: '점심 50분이면\n**거북목 원인**이 보입니다',
        visual: { prompt_ko: '따스한 성수 스튜디오에서 미소 짓는 한국인 강사', prompt_en: 'Warm sunlit Seoul pilates studio portrait of smiling authentic Korean instructor on the right third', pos_x: 55, pos_y: 12, zoom: 110 }
      },
      hero: {
        eyebrow: '성수동 직장인 1:1 체형 점검',
        title: '하루 8시간 모니터 앞,\n**목과 어깨**는 이미 신호를 보내고 있습니다',
        subtitle: '복잡한 검사 없이 **점심 50분**으로 내 체형 기준을 확인하세요',
        promises: [
          { icon: 'clock', text: '점심시간 **50분** 집중 분석' },
          { icon: 'user', text: '물리치료사 출신 원장 **1:1 전담**' },
          { icon: 'gift', text: '첫 방문 체형 리포트 **무료 제공**' }
        ],
        visual: { prompt_ko: '밝은 성수 필라테스 스튜디오에서 자세를 점검하는 한국인 강사와 직장인', prompt_en: 'Sunlit modern Seoul pilates studio, authentic Korean instructor guiding Korean office worker posture', frame_ratio: '16:10', pos_x: 48, pos_y: 18, zoom: 105 }
      },
      section2_pain: {
        eyebrow: '혹시 이런 하루가 반복되시나요?',
        title: '퇴근길마다 무거워지는\n**어깨와 목**, 그냥 참고 계셨나요?',
        items: [
          { icon: 'heart', text: '오후 3시만 되면 **뒷목이 뻐근**해서 집중이 끊겨요' },
          { icon: 'clock', text: '마사지를 받아도 **이틀이면 원래대로** 돌아와요' },
          { icon: 'compass', text: '유튜브 스트레칭은 많은데 **내 몸에 맞는지** 모르겠어요' }
        ],
        bridge: '참지 말고 **정확한 내 체형 기준**부터\n딱 50분 만에 확인하세요.'
      },
      section3_solution: {
        eyebrow: '50분 체형 분석 프로그램',
        title: '단 한 번의 체험으로\n**내 몸의 사용설명서**를 드립니다',
        items: [
          { title: '정밀 체형 촬영·분석', desc: '거북목 각도와 **어깨 비대칭**을 눈으로 바로 확인해요' },
          { title: '맞춤 리포머 1:1 교정', desc: '굳은 근육을 풀고 **속근육 정렬**을 직접 체감해요' },
          { title: '사무실 3분 루틴 처방', desc: '퇴근 전 자리에서 바로 쓰는 **맞춤 스트레칭**을 보내드려요' }
        ],
        visual: { prompt_ko: '필라테스 리포머 위에서 교정 지도를 받는 한국인 직장인의 손과 자세 클로즈업', prompt_en: 'Close-up editorial shot of authentic Korean instructor hands adjusting posture on wooden pilates reformer', frame_ratio: '4:3', pos_x: 50, pos_y: 15, zoom: 100 }
      },
      section4_trust: {
        eyebrow: '전담 전문가 소개',
        title: '10년 임상 경험의 원장이\n**직접** 책임지고 봐드립니다',
        layout: 'profile_card',
        profile: {
          name: '김모아 대표 원장',
          badges: ['물리치료사 면허', '재활 필라테스 10년'],
          bio: '수천 명의 직장인 체형을 분석하며\n**통증의 진짜 원인**만 짚어왔습니다.',
          quote: '무리한 운동보다 **바른 정렬 10분**이 몸을 바꿉니다.'
        },
        rec1_icon: 'users',
        rec1_title: '이런 분께 추천합니다',
        rec1_body: '하루 6시간 이상 모니터를 보며 **목·어깨 결림**이 잦은 성수동 직장인',
        rec2_icon: 'award',
        rec2_title: '체험 즉시 제공 혜택',
        rec2_body: '50분 1:1 체형 분석 리포트 + **맞춤 스트레칭 영상** 카톡 즉시 발송',
        visual: { prompt_ko: '밝은 원목 스튜디오에서 미소 짓는 김모아 원장 세로 인물 사진', prompt_en: 'Warm vertical portrait of authentic Korean female pilates director smiling in sunlit wood studio', pos_x: 50, pos_y: 8, zoom: 100 }
      },
      section5_cue: {
        eyebrow: '간편 체험 신청 안내',
        rows: [
          { icon: 'map', label: '위치 안내', value: '성수역 3번 출구 도보 3분' },
          { icon: 'clock', label: '소요 시간', value: '점심·퇴근 후 **50분** 맞춤 예약' },
          { icon: 'phone', label: '신청 방식', value: '카카오 **3초 간편 접수**' }
        ],
        notice: '부담 없는 1회 체험이며 현장 강매는 절대 없습니다',
        cta_text: '아래 [신청하기] 버튼을 눌러\n**50분 체형 분석**을 예약하세요'
      }
    },
    tab2_questions: {
      form_title: '1:1 체형 분석 사전 질문',
      questions: [
        { type: 'choice', required: true, text: '가장 불편한 부위를 선택해 주세요', options: [{ text: '거북목·어깨', tag: '거북목' }, { text: '허리·골반', tag: '허리' }] },
        { type: 'short', required: false, text: '희망 방문 요일과 시간대를 적어 주세요' }
      ]
    },
    tab3_first_alimtalk: {
      title: '모아 필라테스 무료체험 접수 완료',
      body: '안녕하세요 #{이름}님!\n점심 50분 체형 분석 무료체험 신청이 정상 접수되었습니다.\n아래 버튼에서 오시는 길과 준비물을 확인해 주세요.',
      button_name: '오시는 길 확인하기',
      button_url: 'https://naver.me/moa-pilates'
    },
    tab4_delay_alimtalk: {
      items: [
        { day_offset: 3, send_time: '11:30', title: 'D+3 사무실 3분 거북목 루틴', body: '#{이름}님, 점심시간 전 3분만 따라 해보세요!', button_name: '루틴 영상 보기', button_url: 'https://example.com/routine' },
        { day_offset: 7, send_time: '11:30', title: 'D+7 직장인 회원 리얼 후기', body: '#{이름}님, 비슷한 고민을 해결한 회원님 후기를 확인해 보세요.', button_name: '후기 보러가기', button_url: 'https://example.com/reviews' }
      ]
    },
    tab5_date_alimtalk: { enabled: false, items: [] }
  };

  // Wrap in markdown ```json ... ``` + prose to test resilient parsing
  const wrappedCmdText = '안녕하세요! 아래는 완성된 V5.1 명령어입니다.\n\n```json\n' + JSON.stringify(fullMasterPayload, null, 2) + '\n```\n\n조종석에 바로 붙여넣어 적용해 보세요.';
  const resFull = api.applyGeminiMasterCommand(wrappedCmdText, { skipDomSync: true, silent: true });
  assert(resFull.ok && resFull.mode === 'full' && resFull.verbatim_lock === true, 'applyGeminiMasterCommand parses markdown-fenced JSON & applies mode=full with verbatim_lock=true');
  assert(api.getTelemetryCounts().imageApiCalls === 0 && getFetchCount() === 0, 'CRITICAL BILLING GUARD: Applying Gemini command triggers 0 paid AI image API calls');
  assert(st.t1.visual_image === 'data:image/jpeg;base64,EXISTING_THUMB_AI_PHOTO' && st.t2.blocks[3].visual_image === fakeMustPortraitB64 && st.brand.logo === 'data:image/png;base64,EXISTINGLOGO', 'mode=full preserves existing generated thumb photo, uploaded must_use portrait photo & brand logo');
  assert(st.t1.pos_x === 55 && st.t1.pos_y === 12 && st.t1.zoom === 110 && st.t2.blocks[0].frame_ratio === '16:10' && st.t2.blocks[0].zoom === 105, 'Visual frame_ratio, pos_x, pos_y, zoom synced bidirectionally from Gemini command');

  // Verify Verbatim rendering (\n -> <br> and **핵심어** -> <span class="hl-em">) with ZERO text mutation
  const renderedAllBlocks = st.t2.blocks.map(b => api.blockHTML(b)).join('\n');
  assert(renderedAllBlocks.includes('하루 8시간 모니터 앞,<br><span class="hl-em">목과 어깨</span>는 이미 신호를 보내고 있습니다'), 'Verbatim Lock renders exact hero text with <br> and <span class="hl-em"> (0 auto-truncation)');
  assert(renderedAllBlocks.includes('오후 3시만 되면 <span class="hl-em">뒷목이 뻐근</span>해서 집중이 끊겨요') && renderedAllBlocks.includes('마사지를 받아도 <span class="hl-em">이틀이면 원래대로</span> 돌아와요'), 'Verbatim Lock renders exact Block 2 items with inline highlights');
  assert(renderedAllBlocks.includes('data-b4-layout="profile_card"') && renderedAllBlocks.includes('김모아 대표 원장') && renderedAllBlocks.includes('물리치료사 면허') && renderedAllBlocks.includes('trust-profile-photo-wrap'), 'Block 4 renders vertical portrait profile_card layout (340x440 photo + 48px name + 36px badges + 40px bio/quote)');
  assert(renderedAllBlocks.includes('class="cue-row-badge-group"') && renderedAllBlocks.includes('class="cue-row-ico"') && renderedAllBlocks.includes('위치 안내') && renderedAllBlocks.includes('stroke-width="2.7"'), 'Block 5 separates 62px soft-tint circular SVG badge outside deep-green label-only capsule with stroke-width=2.7');
  assert(renderedAllBlocks.includes('width="38" height="38"') && renderedAllBlocks.includes('data-svg-icon="clock"') && renderedAllBlocks.includes('data-svg-icon="award"') && renderedAllBlocks.includes('data-svg-icon="map"'), '76px badges render crisp 38x38px SVGs using exact skill icon keys');

  // Verify mode: "patch" partial update + Undo restore
  const patchCmd = {
    schema: 'gmt-hitl-v5.1',
    mode: 'patch',
    tab1_landing: {
      admin_title: '[패치됨] 성수 50분 체형 분석',
      hero: { title: '패치된 헤드라인\n**지금 바로** 확인하세요' }
    }
  };
  const resPatch = api.applyGeminiMasterCommand(JSON.stringify(patchCmd), { skipDomSync: true, silent: true });
  assert(resPatch.ok && resPatch.mode === 'patch', 'mode=patch applied cleanly');
  assert(st.t1.title === '[패치됨] 성수 50분 체형 분석' && st.t2.blocks[0].title === '패치된 헤드라인\n**지금 바로** 확인하세요', 'mode=patch updates ONLY specified nested keys');
  assert(st.t2.blocks[1].title.includes('퇴근길마다') && st.t3.questions.length === 2 && st.t4.sequence.length === 2, 'mode=patch leaves untouched sections and tabs 2~5 100% intact');
  assert(api.getTelemetryCounts().imageApiCalls === 0 && getFetchCount() === 0, 'mode=patch also triggers strictly 0 image API calls');

  const didUndo = api.undoGeminiMasterCommand();
  const stAfterUndo = api.getState();
  assert(didUndo === true && stAfterUndo.t1.title === '[성수] 점심 50분 거북목 체형 분석' && stAfterUndo.t2.blocks[0].title.includes('하루 8시간 모니터 앞'), 'Undo restores exact pre-patch state cleanly');

  // Verify legacy Block 2 duplicate 1st & 3rd bubble bug fix
  const dupLegacy = api.diversifyPainEndings([
    '우리 아이 말이 늦어서 걱정이에요',
    '병원 대기만 수개월째 막막해요',
    '우리 아이 말이 늦어서 걱정이에요'
  ], 'child_dev_aba');
  assert(dupLegacy[0] !== dupLegacy[2], 'Legacy Block 2 duplicate 1st/3rd bubble bug eliminated: ' + dupLegacy.join(' | '));

  // [4] Surgery 2: 5 Symmetrical Tabs Verification
  logs.push('\n[4] Surgery 2: 5 Symmetrical Tabs (신청페이지·썸네일 / 신청질문 / 첫 알림톡 / 며칠뒤 / 날짜지정)');
  assert(lbHtml.includes('① 신청페이지 · 썸네일') && lbHtml.includes('② 신청질문 (폼)') && lbHtml.includes('③ 신청직후 첫 알림톡') && lbHtml.includes('④ 며칠뒤 알림톡 (시리즈)') && lbHtml.includes('⑤ 날짜지정 알림톡'), 'Top tabbar mounts all 5 symmetrical Gomawartalk tabs');
  assert(lbHtml.includes('id="tab1-partner-draft-card"') && lbHtml.includes('id="must-use-gallery-list"') && lbHtml.includes('id="reference-gallery-list"'), 'Tab 1 mounts collapsible partner draft card + must_use & reference image galleries');
  assert(lbHtml.includes('id="t2-partner-source"') && lbHtml.includes('id="btn-copy-all-questions"'), 'Tab 2 mounts partner 2/5 source view + copy-all questions button');
  assert(lbHtml.includes('id="t3-partner-source"') && lbHtml.includes('id="t3-kakao-preview"') && lbHtml.includes('id="t3-char-counter"') && lbHtml.includes('id="t3-btn-counter"'), 'Tab 3 mounts partner 3/5 source + Kakao preview + char/14-char counters');
  assert(lbHtml.includes('id="t4-partner-source"') && lbHtml.includes('id="t5-partner-source"') && lbHtml.includes('id="t5-enabled-toggle"') && lbHtml.includes('이번 캠페인은 날짜지정 발송 미사용'), 'Tabs 4 & 5 mount partner source views and Tab 5 disabled empty-state notice');

  // Render Tab 3 and verify #{이름} highlight
  api.renderTab3FirstAlimtalk();
  assert(els['#t3-prev-body'].innerHTML.includes('<span class="var-hl">#{이름}</span>'), 'Tab 3 Kakao preview highlights #{이름} variable');

  // [5] Surgery 3: Korean Primary Prompt UX (Path A 0-Translation vs Path B Auto Ko->En Translation) & Must-Use Protection
  logs.push('\n[5] Surgery 3: Korean Primary Prompt UX (Path A vs Path B Ko->En Translation) & Must-Use Protection');
  assert(lbHtml.includes('id="vprompt-ko-thumb"') && lbHtml.includes('id="vprompt-ko-1"') && lbHtml.includes('id="vprompt-ko-3"') && lbHtml.includes('id="vprompt-ko-4"'), 'All 4 visual slots expose Korean primary prompt textareas (#vprompt-ko-*)');
  assert(lbHtml.includes('영문 촬영 프롬프트 확인/편집') && lbHtml.includes('🎨 이 슬롯 사진 생성'), 'English prompt tucked inside toggle and individual [🎨 이 슬롯 사진 생성] button mounted');

  // Must-use protection blocks accidental overwrite on slot 4
  api.resetTelemetryCounts();
  resetFetchCount();
  const blocked4 = await api.runDirectSlotAiImage(4, { skipDomSync: true, localOnly: true });
  assert(blocked4 === false && api.getTelemetryCounts().imageApiCalls === 0, 'must_use_protected slot blocks accidental AI image overwrite until explicitly unlocked');

  // Path A: dirty_ko === false & prompt_en preset by Gemini -> 0 translation calls!
  const stNow = api.getState();
  stNow.t2.blocks[2].must_use_protected = false;
  stNow.t2.blocks[2].dirty_ko = false;
  stNow.t2.blocks[2].prompt_en = 'Close-up editorial shot of authentic Korean instructor hands on wooden pilates reformer';
  api.resetTelemetryCounts();
  await api.runDirectSlotAiImage(3, { skipDomSync: true, localOnly: true });
  assert(api.getTelemetryCounts().translationCalls === 0 && api.getTelemetryCounts().imageApiCalls === 1, 'Path A (dirty_ko=false): skips translation API (0 calls) and directly generates image using preset prompt_en');

  // Path B: user manually edits Korean prompt (dirty_ko = true) -> runs Ko->En translation first, updates prompt_en, then generates!
  stNow.t2.blocks[2].prompt_ko = '따스한 햇살 아래 한국인 엄마가 아이와 그림책을 보며 손가락으로 가리키는 장면';
  stNow.t2.blocks[2].dirty_ko = true;
  if (els['#vprompt-ko-3']) els['#vprompt-ko-3'].value = stNow.t2.blocks[2].prompt_ko;
  api.resetTelemetryCounts();
  await api.runDirectSlotAiImage(3, { skipDomSync: true, localOnly: true });
  assert(api.getTelemetryCounts().translationCalls === 1 && stNow.t2.blocks[2].dirty_ko === false && /Korean/i.test(stNow.t2.blocks[2].prompt_en) && /picture book|pointing/i.test(stNow.t2.blocks[2].prompt_en), 'Path B (dirty_ko=true): automatically translates Korean prompt to English studio prompt (1 translation call), updates prompt_en & clears dirty_ko');

  // [6] Surgery 4: All 24 Exact SVG Icon Keys + 76px/74px/62px Badge CSS + Profile Card Min-Font >= 36px
  logs.push('\n[6] Surgery 4: 24 Exact SVG Icon Keys, 76px/74px/62px Badges & Profile Card Font Floor (>=36px)');
  const expected24 = [
    'check', 'heart', 'chat', 'clock', 'calendar', 'gift',
    'shield', 'chart', 'book', 'target', 'sparkles', 'user',
    'users', 'store', 'map', 'phone', 'award', 'clipboard',
    'play', 'camera', 'star', 'bell', 'thumbsup', 'compass'
  ];
  assert(expected24.length === 24 && api.EDITORIAL_SVG_ICON_KEYS_24.length === 24, 'Exactly 24 skill-aligned SVG icon keys registered');
  let all24DistinctAndValid = true;
  const svgBodies = new Set();
  for (const key of expected24) {
    const svg = api.renderEditorialSvgIcon(key, '#1E3932', 38, 2.7);
    const hasKey = svg.includes('data-svg-icon="' + key + '"') && svg.includes('width="38" height="38"') && svg.includes('stroke-width="2.7"');
    const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    if (!hasKey || !inner || svgBodies.has(inner)) all24DistinctAndValid = false;
    svgBodies.add(inner);
  }
  assert(all24DistinctAndValid && svgBodies.size === 24, 'All 24 SVG icon keys render unique, valid 38x38px stroke-width=2.7 inline SVGs');

  assert(lbHtml.includes('.hero-promise-ico{width:76px;height:76px') && lbHtml.includes('.trust-card-ico{width:76px;height:76px') && lbHtml.includes('.pain-svg-badge{width:74px;height:74px') && lbHtml.includes('.cue-row-ico{width:62px;height:62px'), 'CSS upgrades icon badges to 76px (Hero/Trust), 74px (Pain), and 62px separated circular badge (Block 5)');
  assert(lbHtml.includes('.trust-profile-photo-wrap{position:relative;width:340px;height:440px') && lbHtml.includes('.trust-profile-name{font-family:var(--font-head);font-size:48px') && lbHtml.includes('.trust-profile-badge{') && lbHtml.includes('font-size:36px') && lbHtml.includes('.trust-profile-bio{font-family:var(--font-body);font-size:40px'), 'Block 4 profile_card enforces 340x440 portrait frame, 48px name, 36px badges, 40px bio (>=36px mobile floor)');

  console.log(logs.join('\n'));
  console.log('\n=== V5.1-Step2 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
