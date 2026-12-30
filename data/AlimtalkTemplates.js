/**
 * data/AlimtalkTemplates.js
 * [데이터 2] 고마워톡 어드민 실제 승인 알림톡 3대 유형 보관함 & DB 규격 1:1 매칭 데이터
 *
 * - 3대 유형:
 *   1) image_banner    : 공용 일러스트/고정 배너형 (FOR YOU / 감사 배너)
 *   2) emphasized_text : 상단 변수 포함 강조표기 텍스트형 (header_subtitle + header_title 내 #{변수} 지원)
 *   3) brand_logo      : 특정 브랜드 전용 로고 이미지형 (scope_type: "brand_dedicated", target_brand 지정)
 * - 일반 <script src> 로컬 file:// 실행 100% 호환 (window.* 전역 객체)
 * - 기존 어드민 DB 필드(template_id, template_name, body_text, public_scope 등) 100% 하위 호환 유지
 */

(function () {
  function extractAlimtalkTemplateVariables(headerTitle, rawBody) {
    var combined = [String(headerTitle || ''), String(rawBody || '')].join('\n');
    var re = /#\{([^{}\r\n]+)\}/g;
    var out = [];
    var m;
    while ((m = re.exec(combined)) !== null) {
      var k = String(m[1] || '').trim();
      if (k && out.indexOf(k) === -1) out.push(k);
    }
    return out;
  }

  function normalizeHeaderType(rawType, scopeType) {
    var t = String(rawType || '').trim();
    if (t === 'image_banner' || t === 'emphasized_text' || t === 'brand_logo' || t === 'none') return t;
    var up = t.toUpperCase();
    if (up === 'IMAGE') return scopeType === 'brand_dedicated' ? 'brand_logo' : 'image_banner';
    if (up === 'TEXT_VAR' || up === 'EMPHASIZED' || up === 'EMPHASIZED_TEXT') return 'emphasized_text';
    if (up === 'BRAND_LOGO' || up === 'LOGO') return 'brand_logo';
    if (up === 'NONE' || !up) return 'none';
    return 'none';
  }

  function normalizeAlimtalkButtons(rawButtons) {
    if (!Array.isArray(rawButtons)) return [];
    return rawButtons.filter(Boolean).map(function (b) {
      var lbl = String(b.label || b.btn_name || b.name || '').trim() || '자세히 보기';
      var rawType = String(b.link_type || b.btn_type || 'web_link').trim();
      var linkType = (rawType === 'AL' || rawType === 'app_link') ? 'web_link' : 'web_link';
      var btnType = (rawType === 'AL') ? 'AL' : 'WL';
      return {
        label: lbl,
        link_type: linkType,
        btn_name: lbl,
        btn_type: btnType,
        url: String(b.url || '').trim()
      };
    });
  }

  function normalizeAlimtalkTemplate(raw, idx) {
    var src = (raw && typeof raw === 'object') ? raw : {};
    var scopeType = (src.scope_type === 'brand_dedicated' || src.public_scope === '일부채널')
      ? 'brand_dedicated'
      : 'public';
    var targetBrand = scopeType === 'brand_dedicated'
      ? String(src.target_brand || '').trim()
      : '';
    var id = String(src.id || src.template_id || ('tpl_' + (idx || 0))).trim();
    var name = String(src.name || src.template_name || ('알림톡 템플릿 #' + ((idx || 0) + 1))).trim();
    var headerType = normalizeHeaderType(src.header_type, scopeType);
    var headerSubtitle = String(src.header_subtitle || '').trim();
    var headerTitle = String(src.header_title || '').trim();
    var headerImageUrl = String(src.header_image_url || src.sample_image_url || '').trim();
    var rawBody = String(src.raw_body !== undefined ? src.raw_body : (src.body_text || '')).replace(/\r\n/g, '\n');
    var extraInfo = String(src.extra_info || '').trim();
    var channelAddEnabled = src.channel_add_enabled !== undefined ? !!src.channel_add_enabled : true;
    var buttons = normalizeAlimtalkButtons(src.buttons);
    var extractedVars = extractAlimtalkTemplateVariables(headerTitle, rawBody);

    return {
      // 신규 3유형 보관함 표준 스키마
      id: id,
      name: name,
      scope_type: scopeType,
      target_brand: targetBrand,
      header_type: headerType,
      header_subtitle: headerSubtitle,
      header_title: headerTitle,
      header_image_url: headerImageUrl,
      raw_body: rawBody,
      extra_info: extraInfo,
      channel_add_enabled: channelAddEnabled,
      buttons: buttons,
      variables: extractedVars,
      // 기존 어드민 DB 하위 호환 필드
      template_id: id,
      template_name: name,
      use_yn: src.use_yn || 'O',
      group_name: src.group_name || (scopeType === 'brand_dedicated' ? 'Pro_맞춤_일부채널' : '공용_승인템플릿'),
      sort_order: typeof src.sort_order === 'number' ? src.sort_order : (idx || 0),
      public_scope: scopeType === 'brand_dedicated' ? '일부채널' : '전체채널',
      allowed_channel_ids: String(src.allowed_channel_ids || '').trim(),
      body_text: rawBody,
      sample_image_url: headerImageUrl,
      is_seed: src.is_seed !== false
    };
  }

  var RAW_SEEDS = [
    // ═══════════════════════════════════════════════════════════════
    // [실전 승인 시드 1] 공용 일러스트 이미지형 (신청 감사 · 콘텐츠 안내)
    // ═══════════════════════════════════════════════════════════════
    {
      id: 'seed_public_apply_thanks_banner',
      name: '[공용] 신청 감사 · 콘텐츠 안내 (일러스트 이미지형)',
      scope_type: 'public',
      target_brand: '',
      use_yn: 'O',
      group_name: '신청확인_공용',
      sort_order: 0,
      header_type: 'image_banner',
      header_subtitle: 'FOR YOU',
      header_title: '신청해 주셔서 감사합니다.',
      header_image_url: '',
      raw_body: '안녕하세요! #{이름}님,\n신청해 주셔서 감사합니다.\n\n▶제목 : #{콘텐츠 제목}\n▶소개 : #{콘텐츠 소개}',
      extra_info: '',
      channel_add_enabled: true,
      buttons: [
        { label: '신청페이지 바로가기', link_type: 'web_link' }
      ]
    },

    // ═══════════════════════════════════════════════════════════════
    // [실전 승인 시드 2] 상단 변수 포함 강조표기 텍스트형 (회차별 미션 · 핵심 안내)
    // ═══════════════════════════════════════════════════════════════
    {
      id: 'seed_public_session_mission_emph',
      name: '[공용] 회차별 미션 · 핵심 안내 (상단 변수 강조표기형)',
      scope_type: 'public',
      target_brand: '',
      use_yn: 'O',
      group_name: '회차안내_공용',
      sort_order: 1,
      header_type: 'emphasized_text',
      header_subtitle: '지금 확인하세요!',
      header_title: '#{n회차} 안내 알림',
      header_image_url: '',
      raw_body: '#{이름}님, 신청하신 \'#{프로그램명}\' 안내가 도착했습니다!\n\n📌 핵심 주제:\n#{핵심제목}\n\n아래 버튼을 눌러 상세 내용을 확인해 주세요.',
      extra_info: '※ 본 메시지는 수신자의 신청에 따라, 동의하신 기간 동안 발송됩니다.',
      channel_add_enabled: true,
      buttons: [
        { label: '내용 확인하기 ▶', link_type: 'web_link' },
        { label: '신청페이지 바로가기', link_type: 'web_link' }
      ]
    },

    // ═══════════════════════════════════════════════════════════════
    // 기존 어드민 호환 공용 시드 (전체 채널 공용)
    // ═══════════════════════════════════════════════════════════════
    {
      template_name: '신청 접수 및 안내자료 발송 완료',
      template_id: 'f5af8a838d06a71e678e565a513d34a61ffa7b1c',
      use_yn: 'O',
      group_name: '신청확인_공용',
      sort_order: 2,
      public_scope: '전체채널',
      allowed_channel_ids: '',
      header_type: 'image_banner',
      header_title: '신청 접수가 완료되었습니다.',
      body_text: '안녕하세요 #{이름}님!\n신청하신 [#{콘텐츠 제목}] 접수가 완료되었습니다.\n\n■ 상세 안내\n#{콘텐츠 소개}\n\n아래 버튼을 눌러 상세 내용을 확인해 주세요.',
      extra_info: '',
      channel_add_enabled: true,
      sample_image_url: '',
      buttons: [
        { btn_name: '상세 내용 확인하기', btn_type: 'WL' }
      ]
    },

    {
      template_name: '신청 완료 — 등록번호 발급',
      template_id: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0',
      use_yn: 'O',
      group_name: '신청확인_공용',
      sort_order: 3,
      public_scope: '전체채널',
      allowed_channel_ids: '',
      header_type: 'emphasized_text',
      header_subtitle: '접수 확인',
      header_title: '#{콘텐츠 제목} 신청 완료',
      body_text: '안녕하세요 #{이름}님!\n[#{콘텐츠 제목}] 신청이 정상적으로 접수되었습니다.\n\n■ 등록번호: #{등록번호}\n■ 신청일시: #{신청일시}\n\n#{안내 사항}\n\n문의사항은 채널 채팅으로 연락해 주세요.',
      extra_info: '',
      channel_add_enabled: true,
      sample_image_url: '',
      buttons: [
        { btn_name: '신청 내역 확인', btn_type: 'WL' },
        { btn_name: '채널 채팅 문의', btn_type: 'AL' }
      ]
    },

    {
      template_name: '행사·교육 일정 리마인드 (D-3)',
      template_id: 'b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1',
      use_yn: 'O',
      group_name: '일정안내_공용',
      sort_order: 4,
      public_scope: '전체채널',
      allowed_channel_ids: '',
      header_type: 'none',
      body_text: '안녕하세요 #{이름}님!\n신청하신 [#{행사명}]이 3일 뒤로 다가왔습니다.\n\n■ 일시: #{행사 일시}\n■ 장소: #{행사 장소}\n■ 준비물: #{준비물}\n\n일정을 미리 확인하시고, 편안하게 참석해 주세요!\n\n※ 취소·변경은 행사 전날까지 채널 채팅으로 연락해 주세요.',
      extra_info: '',
      channel_add_enabled: true,
      sample_image_url: '',
      buttons: [
        { btn_name: '행사 상세 안내 보기', btn_type: 'WL' }
      ]
    },

    {
      template_name: '행사·교육 일정 리마인드 (D-1 / 전날)',
      template_id: 'c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2',
      use_yn: 'O',
      group_name: '일정안내_공용',
      sort_order: 5,
      public_scope: '전체채널',
      allowed_channel_ids: '',
      header_type: 'none',
      body_text: '안녕하세요 #{이름}님!\n[#{행사명}]이 내일입니다! 최종 안내를 전해드립니다.\n\n■ 일시: #{행사 일시}\n■ 장소: #{행사 장소}\n■ 체크포인트: #{체크포인트}\n\n내일 뵙겠습니다! 오시는 길 미리 확인해 주세요.',
      extra_info: '',
      channel_add_enabled: true,
      sample_image_url: '',
      buttons: [
        { btn_name: '오시는 길 확인', btn_type: 'WL' }
      ]
    },

    {
      template_name: '당일 행사 최종 안내',
      template_id: 'd4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3',
      use_yn: 'O',
      group_name: '일정안내_공용',
      sort_order: 6,
      public_scope: '전체채널',
      allowed_channel_ids: '',
      header_type: 'none',
      body_text: '안녕하세요 #{이름}님!\n오늘 [#{행사명}] 당일입니다.\n\n■ 시작 시간: #{시작 시간}\n■ 장소: #{행사 장소}\n■ 입장 안내: #{입장 안내}\n\n오늘 함께해 주셔서 감사합니다!',
      extra_info: '',
      channel_add_enabled: true,
      sample_image_url: '',
      buttons: [
        { btn_name: '현장 안내 확인', btn_type: 'WL' }
      ]
    },

    {
      template_name: '상담·진단 예약 확인',
      template_id: 'e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4',
      use_yn: 'O',
      group_name: '진단_상담_공용',
      sort_order: 7,
      public_scope: '전체채널',
      allowed_channel_ids: '',
      header_type: 'none',
      body_text: '안녕하세요 #{이름}님!\n[#{상담 유형}] 예약이 완료되었습니다.\n\n■ 예약 일시: #{예약 일시}\n■ 담당: #{담당자}\n■ 사전 준비: #{사전 준비 사항}\n\n예약 변경·취소는 방문 전날까지 채널 채팅으로 연락해 주세요.',
      extra_info: '',
      channel_add_enabled: true,
      sample_image_url: '',
      buttons: [
        { btn_name: '예약 내역 확인', btn_type: 'WL' },
        { btn_name: '오시는 길', btn_type: 'WL' }
      ]
    },

    {
      template_name: '멤버십·모임 등록 완료',
      template_id: 'f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5',
      use_yn: 'O',
      group_name: '멤버십_등록_공용',
      sort_order: 8,
      public_scope: '전체채널',
      allowed_channel_ids: '',
      header_type: 'image_banner',
      header_title: '등록을 환영합니다.',
      body_text: '안녕하세요 #{이름}님!\n[#{모임·멤버십 명}] 등록을 환영합니다! 🎉\n\n#{환영 메시지}\n\n■ 안내 요약: #{안내 요약}\n\n아래 버튼에서 상세 안내를 확인해 주세요.',
      extra_info: '',
      channel_add_enabled: true,
      sample_image_url: '',
      buttons: [
        { btn_name: '상세 안내 확인', btn_type: 'WL' }
      ]
    },

    {
      template_name: '프리오더·신상품 알림 신청 확인',
      template_id: 'a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6',
      use_yn: 'O',
      group_name: '프리오더_커머스_공용',
      sort_order: 9,
      public_scope: '전체채널',
      allowed_channel_ids: '',
      header_type: 'image_banner',
      header_title: '사전 알림 신청 완료',
      body_text: '안녕하세요 #{이름}님!\n[#{상품명}] 사전 알림 신청이 완료되었습니다.\n\n■ 출시 예정일: #{출시 예정일}\n■ 사전 신청 안내: #{사전 안내}\n\n출시 시 카카오로 가장 먼저 안내해 드리겠습니다.',
      extra_info: '',
      channel_add_enabled: true,
      sample_image_url: '',
      buttons: [
        { btn_name: '상품 상세 보기', btn_type: 'WL' }
      ]
    },

    // ═══════════════════════════════════════════════════════════════
    // 그룹: Pro_맞춤_일부채널 (특정 브랜드 전용 로고 이미지형)
    // ═══════════════════════════════════════════════════════════════
    {
      template_name: '[전용] 장희지 수학학원 — 오답노트 자료집 접수 확인',
      template_id: 'b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7',
      scope_type: 'brand_dedicated',
      target_brand: '장희지 수학학원',
      use_yn: 'O',
      group_name: 'Pro_맞춤_일부채널',
      sort_order: 10,
      public_scope: '일부채널',
      allowed_channel_ids: '15',
      header_type: 'brand_logo',
      header_title: '장희지 수학학원 공식 안내',
      body_text: '안녕하세요 #{이름} 학부모님!\n장희지 수학학원 원장 직강 자료집 신청이 완료되었습니다. 📚\n\n■ 자료: #{콘텐츠 제목}\n■ 대상: #{@고객진단.학년} 학부모님 맞춤 자료\n\n아래 버튼을 눌러 1편 핵심 로드맵을 먼저 확인해 보세요!',
      extra_info: '※ 본 메시지는 자료집 신청 고객님께 발송되는 정보성 안내입니다.',
      channel_add_enabled: true,
      sample_image_url: '',
      buttons: [
        { btn_name: '1편 로드맵 바로보기', btn_type: 'WL' },
        { btn_name: '원장님 1:1 진단 예약', btn_type: 'WL' }
      ]
    },

    {
      template_name: '[전용] 의원·클리닉 — 검진·상담 예약 확인 및 사전 안내',
      template_id: 'c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8',
      scope_type: 'brand_dedicated',
      target_brand: '의원·클리닉',
      use_yn: 'O',
      group_name: 'Pro_맞춤_일부채널',
      sort_order: 11,
      public_scope: '일부채널',
      allowed_channel_ids: '22',
      header_type: 'brand_logo',
      header_title: '예약 확인 및 내원 안내',
      body_text: '안녕하세요 #{이름}님!\n#{병원명} 방문 예약이 완료되었습니다.\n\n■ 예약 일시: #{예약 일시}\n■ 진료 항목: #{진료 항목}\n■ 사전 주의사항:\n#{사전 주의사항}\n\n당일 10분 전까지 내원해 주시면 감사합니다.\n예약 변경 시 전날까지 채널 채팅으로 연락해 주세요.',
      extra_info: '※ 본 메시지는 예약 확인을 위한 정보성 안내입니다.',
      channel_add_enabled: true,
      sample_image_url: '',
      buttons: [
        { btn_name: '오시는 길 확인', btn_type: 'WL' },
        { btn_name: '예약 변경·취소 문의', btn_type: 'AL' }
      ]
    }
  ];

  window.extractAlimtalkTemplateVariables = extractAlimtalkTemplateVariables;
  window.normalizeAlimtalkTemplate = normalizeAlimtalkTemplate;
  window.GOMAWARTALK_ALIMTALK_TEMPLATES = RAW_SEEDS.map(normalizeAlimtalkTemplate);
  window.AlimtalkTemplates = window.GOMAWARTALK_ALIMTALK_TEMPLATES;
})();
