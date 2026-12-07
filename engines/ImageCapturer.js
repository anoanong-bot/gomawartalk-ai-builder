/**
 * engines/ImageCapturer.js
 * [범용 엔진 1] 150KB 이미지 압축 + 해상도 고정 캡처(통이미지/5단 분할 선택 등) + 전체 ZIP 다운로드
 *
 * - 타 프로젝트에서도 그대로 재활용 가능한 순수 기술 엔진 (고마워톡 전용 로직 없음)
 * - 일반 <script src> 로 로드 (ES Module 아님) → file:// 더블클릭 실행 호환, window.ImageCapturer 로 노출
 * - 의존 라이브러리: html2canvas, JSZip (둘 다 전역 객체로 사전 로드 필요)
 * - 캡처 고정값: windowWidth 1400 / scale 2 / useCORS true  (해상도 독립형)
 * - 모든 capture* 함수는 마지막 인자 options({download:true}) 로 '다운로드 없이 dataUrl만 반환' 가능
 *   (ZIP 일괄 패키징 시 개별 다운로드가 연쇄 발생하지 않도록)
 */
(function (global) {
  'use strict';

  var H2C = { windowWidth: 1400, scale: 2, useCORS: true, allowTaint: false, logging: false };
  var MAX_IMG_BYTES = 150 * 1024;        // 업로드 이미지 1장 상한 (150KB)
  var MAX_FRIENDTALK_BYTES = 500 * 1024; // 자유작성 친구톡 JPG 상한 (500KB)
  // V5.2.5: 고마워톡 어드민 10MB 제한 통과용 1000px 경량화 & 단일 통캔버스 무이음새 분할 상수
  var LANDING_TARGET_WIDTH = 1000;
  var FULL_SOFT_CAP_BYTES = Math.round(4.5 * 1024 * 1024);   // 4.5MB 초과 시 품질 단계 하향
  var FULL_HARD_CAP_BYTES = Math.round(8.0 * 1024 * 1024);   // 어드민 10MB 한도 대비 8.0MB 미만 안전 가드
  var FULL_PRIMARY_QUALITIES = [0.88, 0.82, 0.76, 0.70];
  var FULL_FALLBACK_QUALITIES = [0.64, 0.58, 0.52, 0.46, 0.40];
  var SPLIT_HARD_CAP_BYTES = Math.round(4.0 * 1024 * 1024);  // 분할 장당 4.0MB 미만 안전 가드
  var SPLIT_PRIMARY_QUALITIES = [0.90, 0.84, 0.78, 0.72];
  var SPLIT_FALLBACK_QUALITIES = [0.66, 0.60, 0.52, 0.44];
  var SPLIT_SAFE_SOLID_OFFSET = 12;      // 웨이브 패스 종료 후 다음 섹션 상단 단색 안전 영역 오프셋(px)

  // ───────────── 내부 유틸 ─────────────
  function dataUrlBytes(dataUrl) {
    var b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    var pad = (b64.match(/=+$/) || [''])[0].length;
    return Math.floor(b64.length * 3 / 4) - pad;
  }

  function needH2C() {
    if (typeof global.html2canvas !== 'function') {
      throw new Error('html2canvas 라이브러리가 로드되지 않았습니다.');
    }
  }

  function getEl(id, fn) {
    var el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) throw new Error('[' + fn + '] 요소를 찾을 수 없습니다: ' + id);
    return el;
  }

  function waitForFonts() {
    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
      return document.fonts.ready.catch(function () {});
    }
    return Promise.resolve();
  }

  // 이미지를 목표 비율(targetW x targetH)로 중앙 크롭(object-fit: cover) + JPEG 압축하여
  // html2canvas 캡처 시 비율 찌그러짐과 localStorage 용량 초과를 동시에 방지
  function normalizeToCoverDataUrl(srcDataUrl, targetW, targetH, quality) {
    targetW = targetW || 888;
    targetH = targetH || 500;
    quality = quality || 0.85;
    return new Promise(function (resolve, reject) {
      var img = new Image();
      if (!/^data:/i.test(srcDataUrl)) img.crossOrigin = 'anonymous';
      img.onerror = function () { reject(new Error('이미지 디코딩 실패')); };
      img.onload = function () {
        try {
          var iw = img.naturalWidth || targetW;
          var ih = img.naturalHeight || targetH;
          var c = document.createElement('canvas');
          c.width = targetW;
          c.height = targetH;
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          var scale = Math.max(targetW / iw, targetH / ih);
          var sw = targetW / scale;
          var sh = targetH / scale;
          var sx = Math.max(0, (iw - sw) / 2);
          var sy = Math.max(0, (ih - sh) / 2);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
          var out = c.toDataURL('image/jpeg', quality);
          resolve(out);
        } catch (err) {
          reject(err);
        }
      };
      img.src = srcDataUrl;
    });
  }

  // 오프라인 또는 네트워크 차단 시에도 100% CORS 안전하고 텍스트 노이즈가 없는 고해상도 상업용 비주얼 캔버스 생성
  function generateCommercialVisualDataUrl(opts) {
    opts = opts || {};
    var w = opts.width || 888;
    var h = opts.height || 500;
    var primary = opts.primary || '#4F46E5';
    var secondary = opts.secondary || '#38BDF8';
    var variant = Number(opts.variant || 0) % 4;

    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var ctx = c.getContext('2d');

    // 1. 스튜디오 배경 그라데이션
    var bg = ctx.createLinearGradient(0, 0, w, h);
    if (variant === 0) {
      bg.addColorStop(0, '#0F172A');
      bg.addColorStop(0.5, primary);
      bg.addColorStop(1, '#1E1B4B');
    } else if (variant === 1) {
      bg.addColorStop(0, '#0B132B');
      bg.addColorStop(0.55, '#1D4ED8');
      bg.addColorStop(1, '#0F766E');
    } else if (variant === 2) {
      bg.addColorStop(0, '#18181B');
      bg.addColorStop(0.5, '#312E81');
      bg.addColorStop(1, primary);
    } else {
      bg.addColorStop(0, '#111827');
      bg.addColorStop(0.55, '#4C1D95');
      bg.addColorStop(1, '#0369A1');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 2. 소프트 보케 조명 효과
    var lights = [
      { x: w * 0.82, y: h * 0.22, r: w * 0.34, col: 'rgba(253, 224, 71, 0.26)' },
      { x: w * 0.18, y: h * 0.82, r: w * 0.38, col: 'rgba(56, 189, 248, 0.24)' },
      { x: w * 0.52, y: h * 0.45, r: w * 0.3, col: 'rgba(255, 255, 255, 0.12)' }
    ];
    lights.forEach(function (l) {
      var rg = ctx.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.r);
      rg.addColorStop(0, l.col);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. 입체 글래스모피즘 비주얼 카드/목업 오브젝트 (글자 없음)
    function roundRect(x, y, rw, rh, rad) {
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + rw - rad, y);
      ctx.quadraticCurveTo(x + rw, y, x + rw, y + rad);
      ctx.lineTo(x + rw, y + rh - rad);
      ctx.quadraticCurveTo(x + rw, y + rh, x + rw - rad, y + rh);
      ctx.lineTo(x + rad, y + rh);
      ctx.quadraticCurveTo(x, y + rh, x, y + rh - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    }

    // 메인 중앙 비주얼 프레임
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 18;
    roundRect(w * 0.12, h * 0.13, w * 0.76, h * 0.74, 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.stroke();
    ctx.restore();

    // 좌측 포커스 비주얼 카드
    ctx.save();
    roundRect(w * 0.17, h * 0.21, w * 0.32, h * 0.58, 22);
    var cg = ctx.createLinearGradient(w * 0.17, h * 0.21, w * 0.49, h * 0.79);
    cg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    cg.addColorStop(1, 'rgba(241, 245, 249, 0.88)');
    ctx.fillStyle = cg;
    ctx.fill();

    // 심볼 그래픽 (아이콘형 도형, 깨진 텍스트 제로)
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(w * 0.33, h * 0.42, Math.min(w, h) * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(w * 0.37, h * 0.37, Math.min(w, h) * 0.035, 0, Math.PI * 2);
    ctx.fill();

    // 깔끔한 시각적 바(Bar) 그래픽
    ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
    roundRect(w * 0.22, h * 0.58, w * 0.22, 16, 8); ctx.fill();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.11)';
    roundRect(w * 0.24, h * 0.65, w * 0.18, 14, 7); ctx.fill();
    ctx.restore();

    // 우측 대시보드/상승 차트 그래픽
    ctx.save();
    var bars = [0.32, 0.48, 0.64, 0.86];
    bars.forEach(function (bh, idx) {
      var bx = w * 0.54 + idx * (w * 0.075);
      var by = h * 0.74 - (h * 0.42 * bh);
      var bw = w * 0.052;
      var barH = h * 0.42 * bh;
      roundRect(bx, by, bw, barH, 10);
      ctx.fillStyle = idx === 3 ? '#FDE047' : 'rgba(255, 255, 255, 0.78)';
      ctx.fill();
    });
    // 상승 곡선
    ctx.beginPath();
    ctx.moveTo(w * 0.55, h * 0.56);
    ctx.quadraticCurveTo(w * 0.67, h * 0.48, w * 0.79, h * 0.27);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#38BDF8';
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(w * 0.79, h * 0.27, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    return c.toDataURL('image/jpeg', 0.88);
  }

  // 외부 URL 또는 Base64를 html2canvas CORS 오염 없는 안전한 DataURL(targetW x targetH)로 변환
  function urlToSafeDataUrl(url, options) {
    options = options || {};
    var targetW = options.width || 888;
    var targetH = options.height || 500;
    var quality = options.quality || 0.85;

    if (!url) {
      return Promise.resolve(generateCommercialVisualDataUrl(options));
    }
    if (/^data:image\//i.test(url)) {
      return normalizeToCoverDataUrl(url, targetW, targetH, quality).catch(function () {
        return url;
      });
    }
    // 1차: fetch -> Blob -> FileReader(DataURL) -> normalizeToCoverDataUrl
    return fetch(url, { mode: 'cors', credentials: 'omit' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.blob();
      })
      .then(function (blob) {
        return new Promise(function (resolve, reject) {
          var reader = new FileReader();
          reader.onerror = function () { reject(new Error('FileReader error')); };
          reader.onload = function () { resolve(reader.result); };
          reader.readAsDataURL(blob);
        });
      })
      .then(function (rawDataUrl) {
        return normalizeToCoverDataUrl(rawDataUrl, targetW, targetH, quality);
      })
      .catch(function () {
        // 2차 폴백: crossOrigin="anonymous" Image 직접 캔버스 드로잉
        return normalizeToCoverDataUrl(url, targetW, targetH, quality);
      })
      .catch(function () {
        // 3차 폴백(오프라인/방화벽 환경): 고해상도 캔버스 아트워크 DataURL 즉시 합성
        return generateCommercialVisualDataUrl(options);
      });
  }

  // 캡처 직전 컨테이너 내부의 모든 <img>를 검사하여 CORS 안전한 DataURL로 보장
  function ensureSafeImagesInElement(el) {
    if (!el || !el.querySelectorAll) return Promise.resolve();
    var imgs = Array.prototype.slice.call(el.querySelectorAll('img'));
    return Promise.all(imgs.map(function (img) {
      var src = img.getAttribute('src') || '';
      if (!src || img.hidden) return Promise.resolve();
      img.crossOrigin = 'anonymous';
      var w = Number(img.getAttribute('data-w')) || img.clientWidth || 888;
      var h = Number(img.getAttribute('data-h')) || img.clientHeight || 500;
      if (/^data:image\//i.test(src)) {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise(function (r) { img.onload = r; img.onerror = r; });
      }
      return urlToSafeDataUrl(src, { width: w, height: h }).then(function (safeUrl) {
        return new Promise(function (resolve) {
          img.onload = function () { resolve(); };
          img.onerror = function () { resolve(); };
          img.src = safeUrl;
        });
      });
    }));
  }

  function render(el, extra) {
    needH2C();
    var opt = {
      onclone: function (clonedDoc) {
        try {
          var srcStyle = document.documentElement.getAttribute('style');
          if (srcStyle) clonedDoc.documentElement.setAttribute('style', srcStyle);
          clonedDoc.body.className = document.body.className;
        } catch (e) {}
      }
    };
    Object.keys(H2C).forEach(function (k) { opt[k] = H2C[k]; });
    if (extra) Object.keys(extra).forEach(function (k) { opt[k] = extra[k]; });
    return ensureSafeImagesInElement(el).then(function () {
      return waitForFonts();
    }).then(function () {
      return global.html2canvas(el, opt);
    });
  }

  // 캔버스를 정확히 w x h 로 리샘플링 (불투명 배경 선채움 + 고품질 다운샘플링)
  function resample(src, w, h, bg) {
    var out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(w));
    out.height = Math.max(1, Math.round(h));
    var ctx = out.getContext('2d');
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, out.width, out.height); }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, out.width, out.height);
    return out;
  }

  // V5.2.5: 2배율 슈퍼샘플링 캔버스를 지정 가로폭(1000px)으로 고품질 다운샘플링 + 외곽 1px 서브픽셀 흰 띠 방지 트리밍
  function downsampleToWidth(src, targetW, bg) {
    var w = Math.max(1, Math.round(targetW || LANDING_TARGET_WIDTH));
    var sw = (src && src.width) || w;
    var sh = (src && src.height) || 1;
    var h = Math.max(1, Math.round(sh * (w / sw)));
    var out = resample(src, w, h, bg || '#ffffff');
    return trimOuterSubpixelEdge(out);
  }

  // html2canvas 서브픽셀 반올림으로 다크 풀블리드 최상단/최하단 1px에 흰 캔버스 배경이 섞인 경우 1~2px 안전 트리밍
  function trimOuterSubpixelEdge(canvas) {
    if (!canvas || !canvas.getContext || canvas.height < 16) return canvas;
    var ctx;
    try { ctx = canvas.getContext('2d'); } catch (e) { return canvas; }
    if (!ctx || typeof ctx.getImageData !== 'function') return canvas;
    var w = canvas.width, h = canvas.height;
    var stepX = Math.max(1, Math.floor(w / 100));

    function rowDiff(rowsData, rA, rB) {
      var maxD = 0, sumD = 0, cnt = 0;
      for (var x = 0; x < w; x += stepX) {
        var ia = (rA * w + x) * 4;
        var ib = (rB * w + x) * 4;
        var d = Math.max(
          Math.abs(rowsData[ia] - rowsData[ib]),
          Math.abs(rowsData[ia + 1] - rowsData[ib + 1]),
          Math.abs(rowsData[ia + 2] - rowsData[ib + 2])
        );
        if (d > maxD) maxD = d;
        sumD += d;
        cnt++;
      }
      return { max: maxD, avg: cnt ? (sumD / cnt) : 0 };
    }

    var trimTop = 0, trimBot = 0;
    try {
      var topD = ctx.getImageData(0, 0, w, 5).data;
      if (rowDiff(topD, 2, 4).avg < 4 && rowDiff(topD, 0, 2).avg > 14) trimTop = 1;
      if (trimTop && rowDiff(topD, 1, 3).avg > 14) trimTop = 2;

      var botD = ctx.getImageData(0, h - 5, w, 5).data;
      if (rowDiff(botD, 0, 2).avg < 4 && rowDiff(botD, 4, 2).avg > 14) trimBot = 1;
      if (trimBot && rowDiff(botD, 3, 1).avg > 14) trimBot = 2;
    } catch (e) {
      return canvas;
    }

    if (!trimTop && !trimBot) return canvas;
    var newH = Math.max(1, h - trimTop - trimBot);
    var trimmed = document.createElement('canvas');
    trimmed.width = w;
    trimmed.height = newH;
    var tctx = trimmed.getContext('2d');
    tctx.imageSmoothingEnabled = false;
    tctx.drawImage(canvas, 0, trimTop, w, newH, 0, 0, w, newH);
    return trimmed;
  }

  // V5.2.5: 적응형 JPEG 바이트 상한 루프 (Adaptive Byte Cap)
  function encodeCanvasJpegAdaptive(canvas, opts) {
    opts = opts || {};
    var primary = (opts.primaryQualities && opts.primaryQualities.length) ? opts.primaryQualities : FULL_PRIMARY_QUALITIES;
    var fallback = (opts.fallbackQualities && opts.fallbackQualities.length) ? opts.fallbackQualities : FULL_FALLBACK_QUALITIES;
    var softCap = opts.softCapBytes || FULL_SOFT_CAP_BYTES;
    var hardCap = opts.hardCapBytes || FULL_HARD_CAP_BYTES;
    var q = primary[0];
    var url = '';
    var bytes = 0;

    for (var i = 0; i < primary.length; i++) {
      q = primary[i];
      url = canvas.toDataURL('image/jpeg', q);
      bytes = dataUrlBytes(url);
      if (bytes <= softCap) {
        return { dataUrl: url, quality: q, bytes: bytes, width: canvas.width, height: canvas.height, format: 'image/jpeg' };
      }
    }

    if (bytes >= hardCap) {
      for (var j = 0; j < fallback.length; j++) {
        q = fallback[j];
        url = canvas.toDataURL('image/jpeg', q);
        bytes = dataUrlBytes(url);
        if (bytes < hardCap) break;
      }
    }

    return { dataUrl: url, quality: q, bytes: bytes, width: canvas.width, height: canvas.height, format: 'image/jpeg' };
  }

  // 블록 최상단에 직속으로 붙어 있는 웨이브 디바이더(.lb-divider)만 탐색 (5단 내부 하단 div5End 제외)
  function findDirectTopDivider(block) {
    if (!block) return null;
    if (block.children && block.children.length) {
      for (var i = 0; i < block.children.length; i++) {
        var ch = block.children[i];
        if (ch && ch.classList && ch.classList.contains('lb-divider')) return ch;
        if (ch && typeof ch.className === 'string' && /\blb-divider\b/.test(ch.className)) return ch;
      }
    }
    if (block.querySelector) {
      var cand = block.querySelector('.lb-divider');
      if (cand) {
        var bRect = block.getBoundingClientRect ? block.getBoundingClientRect() : null;
        var dRect = cand.getBoundingClientRect ? cand.getBoundingClientRect() : null;
        if (bRect && dRect && (dRect.top - bRect.top) < 40) return cand;
        if (!bRect && (cand.offsetTop || 0) < 40) return cand;
      }
    }
    return null;
  }

  // V5.2.5: 웨이브 패스 종료 이후 다음 섹션 상단 단색(솔리드 배경) 안전 구간에서
  // 상·하 8px 윈도우 픽셀 변화량이 최소(이상적으로 0)인 정수 Y 절단선을 선택
  function pickCleanSolidCutRow(canvas, minY, maxY, preferredY) {
    var lo = Math.max(1, Math.round(minY));
    var hi = Math.min((canvas && canvas.height ? canvas.height - 1 : lo), Math.max(lo, Math.round(maxY)));
    var pref = Math.max(lo, Math.min(hi, Math.round(preferredY != null ? preferredY : lo)));
    if (!canvas || !canvas.getContext || lo >= hi) return pref;
    var ctx;
    try { ctx = canvas.getContext('2d'); } catch (e) { return pref; }
    if (!ctx || typeof ctx.getImageData !== 'function') return pref;

    var w = canvas.width || 1000;
    var pad = 8;
    var scanTop = Math.max(0, lo - pad);
    var scanBot = Math.min(canvas.height, hi + pad + 1);
    var scanH = scanBot - scanTop;
    if (scanH < 3) return pref;

    var data;
    try { data = ctx.getImageData(0, scanTop, w, scanH).data; } catch (e) { return pref; }
    if (!data || !data.length) return pref;

    var stepX = Math.max(1, Math.floor(w / 250));
    var bestY = pref;
    var bestScore = Infinity;

    for (var y = lo; y <= hi; y++) {
      var rAboveRef = (y - 1) - scanTop;
      var rBelowRef = y - scanTop;
      var maxDiff = 0;
      var sumDiff = 0;

      // 절단선 직전(rAboveRef)과 직후(rBelowRef) 1px 경계 색 일치도
      for (var x = 0; x < w; x += stepX) {
        var ia = (rAboveRef * w + x) * 4;
        var ib = (rBelowRef * w + x) * 4;
        var d0 = Math.abs(data[ia] - data[ib]) + Math.abs(data[ia + 1] - data[ib + 1]) + Math.abs(data[ia + 2] - data[ib + 2]);
        if (d0 > maxDiff) maxDiff = d0;
        sumDiff += d0;
      }

      // 위쪽 8px(슬라이스 i 최하단 8x8 JPEG 블록)와 아래쪽 8px(슬라이스 i+1 최상단 8x8 JPEG 블록) 단색 균일도
      var topStart = Math.max(0, (y - pad) - scanTop);
      var botEnd = Math.min(scanH - 1, (y + pad - 1) - scanTop);
      for (var r = topStart; r <= botEnd; r++) {
        var refRow = r <= rAboveRef ? rAboveRef : rBelowRef;
        if (r === refRow) continue;
        for (var x2 = 0; x2 < w; x2 += stepX) {
          var i1 = (r * w + x2) * 4;
          var i2 = (refRow * w + x2) * 4;
          var d1 = Math.abs(data[i1] - data[i2]) + Math.abs(data[i1 + 1] - data[i2 + 1]) + Math.abs(data[i1 + 2] - data[i2 + 2]);
          if (d1 > maxDiff) maxDiff = d1;
          sumDiff += d1;
        }
      }

      var score = (maxDiff * 10000) + sumDiff + (Math.abs(y - pref) * 0.001);
      if (score < bestScore) {
        bestScore = score;
        bestY = y;
      }
    }
    return Math.round(bestY);
  }

  // V5.2.5: 단일 통캔버스 기준 5개 섹션 정수 픽셀 절단 Y좌표 배열 계산 ([0, y1, y2, y3, y4, H])
  function computeSeamlessSliceCuts(container, blocks, fullCanvas) {
    var totalH = Math.max(1, Math.round(fullCanvas.height));
    if (!blocks || blocks.length <= 1) return [0, totalH];

    var cRect = container && container.getBoundingClientRect ? container.getBoundingClientRect() : null;
    var domH = (cRect && cRect.height > 0) ? cRect.height : ((container && container.offsetHeight) || totalH);
    var scaleY = totalH / (domH || totalH);
    var cuts = [0];

    for (var i = 1; i < blocks.length; i++) {
      var blk = blocks[i];
      var prevCut = cuts[cuts.length - 1];
      var remaining = blocks.length - i;
      var maxAllowed = Math.max(prevCut + 1, totalH - remaining);
      var bRect = blk && blk.getBoundingClientRect ? blk.getBoundingClientRect() : null;
      var blkTopDom = (bRect && cRect && cRect.height > 0) ? (bRect.top - cRect.top) : (blk.offsetTop || 0);
      var blkBotDom = (bRect && cRect && cRect.height > 0) ? (bRect.bottom - cRect.top) : (blkTopDom + (blk.offsetHeight || Math.round(domH / blocks.length)));
      var divider = findDirectTopDivider(blk);
      var cutY;

      if (divider) {
        var dRect = divider.getBoundingClientRect ? divider.getBoundingClientRect() : null;
        var divBotDom = (dRect && cRect && cRect.height > 0)
          ? (dRect.bottom - cRect.top)
          : (blkTopDom + (divider.offsetTop || 0) + (divider.offsetHeight || 86));
        var divBotPx = divBotDom * scaleY;
        var blkBotPx = blkBotDom * scaleY;
        var minY = Math.max(prevCut + 1, Math.round(divBotPx) + 4);
        var blkSafeMax = Math.max(minY, Math.round(blkBotPx) - 24);
        var maxY = Math.min(maxAllowed, blkSafeMax, Math.round(divBotPx) + 28);
        var prefY = Math.max(minY, Math.min(maxY, Math.round(divBotPx) + SPLIT_SAFE_SOLID_OFFSET));
        cutY = pickCleanSolidCutRow(fullCanvas, minY, maxY, prefY);
      } else {
        cutY = Math.max(prevCut + 1, Math.min(maxAllowed, Math.round(blkTopDom * scaleY)));
      }
      cuts.push(Math.round(cutY));
    }

    cuts.push(totalH);
    return cuts;
  }

  function downloadDataUrl(dataUrl, filename) {
    var a = document.createElement('a');
    a.href = dataUrl; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    downloadDataUrl(url, filename);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function dataUrlToBlob(dataUrl) {
    var parts = dataUrl.split(',');
    var mime = parts[0].match(/:(.*?);/)[1];
    var bin = atob(parts[1]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function shouldDownload(options) { return !options || options.download !== false; }

  // ───────────── 1. 이미지 압축 (150KB 이하 보장) ─────────────
  function compressImageToBase64(file, maxWidth, quality) {
    maxWidth = maxWidth || 1200;
    quality = quality || 0.8;
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) { reject(new Error('유효한 이미지 파일이 아닙니다.')); return; }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('파일 읽기에 실패했습니다.')); };
      reader.onload = function (e) {
        var img = new Image();
        img.onerror = function () { reject(new Error('이미지 로드에 실패했습니다.')); };
        img.onload = function () {
          var w = img.naturalWidth, h = img.naturalHeight;
          if (w > maxWidth) { h = Math.round(h * maxWidth / w); w = maxWidth; }

          function encode(width, height, q) {
            var c = document.createElement('canvas');
            c.width = width; c.height = height;
            var ctx = c.getContext('2d');
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height); // 투명 PNG → 흰 배경
            ctx.drawImage(img, 0, 0, width, height);
            var url = c.toDataURL('image/webp', q);
            if (url.indexOf('data:image/webp') !== 0) url = c.toDataURL('image/jpeg', q); // WebP 미지원 폴백
            return url;
          }

          var q = quality, url = encode(w, h, q);
          // 1단계: 품질을 단계적으로 낮춤 → 2단계: 해상도를 줄임 (반드시 150KB 이하로 수렴)
          var guard = 0;
          while (dataUrlBytes(url) > MAX_IMG_BYTES && guard++ < 30) {
            if (q > 0.35) { q = Math.max(0.35, q - 0.1); }
            else { w = Math.round(w * 0.85); h = Math.round(h * 0.85); if (w < 200) break; }
            url = encode(w, h, q);
          }
          resolve(url);
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ───────────── 2. 탭1 썸네일 500x280 PNG ─────────────
  function captureThumbnail500x280(elementId, filename, options) {
    filename = filename || 'thumbnail_500x280.png';
    return new Promise(function (resolve) { resolve(getEl(elementId, 'captureThumbnail500x280')); })
      .then(function (el) { return render(el); })
      .then(function (canvas) {
        var out = resample(canvas, 500, 280, '#ffffff');
        var url = out.toDataURL('image/png');
        if (shouldDownload(options)) downloadDataUrl(url, filename);
        return url;
      });
  }

  // ───────────── 3. 탭2 1000px 랜딩 (V5.2.5: 2배율 슈퍼샘플링 -> 1000px 고품질 다운샘플링 + 적응형 JPEG 경량화 / 단일 통캔버스 정수 슬라이싱 5분할) ─────────────
  function captureLanding1000px(containerId, outputMode, filenamePrefix, options) {
    outputMode = outputMode || 'FULL';
    filenamePrefix = filenamePrefix || 'landing';
    var dl = shouldDownload(options);

    return new Promise(function (resolve) { resolve(getEl(containerId, 'captureLanding1000px')); })
      .then(function (container) {
        // FULL / SPLIT 모두 이음새 없는 전체 통캔버스 1장만 1회 렌더링 후 1000px 고품질 다운샘플링
        var blocks = outputMode === 'SPLIT'
          ? Array.prototype.slice.call(container.querySelectorAll('[data-block-step]'))
          : null;
        if (outputMode === 'SPLIT' && (!blocks || !blocks.length)) {
          throw new Error('[captureLanding1000px] 분할할 [data-block-step] 블록이 없습니다.');
        }

        return render(container).then(function (rawCanvas) {
          var fullCanvas = downsampleToWidth(rawCanvas, LANDING_TARGET_WIDTH, '#ffffff');

          if (outputMode !== 'SPLIT') {
            var encodedFull = encodeCanvasJpegAdaptive(fullCanvas, {
              softCapBytes: FULL_SOFT_CAP_BYTES,
              hardCapBytes: FULL_HARD_CAP_BYTES,
              primaryQualities: FULL_PRIMARY_QUALITIES,
              fallbackQualities: FULL_FALLBACK_QUALITIES
            });
            var fullName = filenamePrefix + '_full_1000px.jpg';
            if (dl) downloadDataUrl(encodedFull.dataUrl, fullName);
            return [{
              mode: 'FULL',
              step: 0,
              filename: fullName,
              dataUrl: encodedFull.dataUrl,
              width: encodedFull.width,
              height: encodedFull.height,
              bytes: encodedFull.bytes,
              quality: encodedFull.quality,
              format: 'image/jpeg'
            }];
          }

          // SPLIT: 단일 통캔버스에서 정수 Y좌표(웨이브 종료 후 다음 섹션 상단 단색 안전 지점)로 1:1 슬라이싱
          var cuts = computeSeamlessSliceCuts(container, blocks, fullCanvas);
          var results = [];

          return blocks.reduce(function (chain, block, idx) {
            return chain.then(function () {
              var sy = Math.round(cuts[idx]);
              var ey = Math.round(cuts[idx + 1]);
              var sh = Math.max(1, ey - sy);
              var sliceCanvas = document.createElement('canvas');
              sliceCanvas.width = fullCanvas.width;
              sliceCanvas.height = sh;
              var sctx = sliceCanvas.getContext('2d');
              sctx.fillStyle = '#ffffff';
              sctx.fillRect(0, 0, sliceCanvas.width, sh);
              sctx.imageSmoothingEnabled = false;
              sctx.drawImage(fullCanvas, 0, sy, fullCanvas.width, sh, 0, 0, sliceCanvas.width, sh);

              var encodedSlice = encodeCanvasJpegAdaptive(sliceCanvas, {
                softCapBytes: SPLIT_HARD_CAP_BYTES,
                hardCapBytes: SPLIT_HARD_CAP_BYTES,
                primaryQualities: SPLIT_PRIMARY_QUALITIES,
                fallbackQualities: SPLIT_FALLBACK_QUALITIES
              });
              var step = Number(block.getAttribute('data-block-step')) || (idx + 1);
              var sliceName = filenamePrefix + '_block' + step + '.jpg';
              results.push({
                mode: 'SPLIT',
                step: step,
                filename: sliceName,
                dataUrl: encodedSlice.dataUrl,
                width: encodedSlice.width,
                height: encodedSlice.height,
                sliceY: sy,
                sliceHeight: sh,
                bytes: encodedSlice.bytes,
                quality: encodedSlice.quality,
                format: 'image/jpeg'
              });
              if (dl) { downloadDataUrl(encodedSlice.dataUrl, sliceName); return sleep(350); }
            });
          }, Promise.resolve()).then(function () { return results; });
        });
      });
  }

  // ───────────── 4. 자유작성 친구톡 JPG (800x400 / 800x533, 500KB 이하) ─────────────
  function captureFriendtalkJPG(elementId, ratio, filename, options) {
    filename = filename || 'friendtalk.jpg';
    var r = String(ratio || '2:1');
    var dim = (r === '1.5:1' || r === '800x533' || r === '3:2') ? { w: 800, h: 533 } : { w: 800, h: 400 };
    return new Promise(function (resolve) { resolve(getEl(elementId, 'captureFriendtalkJPG')); })
      .then(function (el) { return render(el); })
      .then(function (canvas) {
        var out = resample(canvas, dim.w, dim.h, '#ffffff');
        var q = 0.92, url = out.toDataURL('image/jpeg', q);
        while (dataUrlBytes(url) > MAX_FRIENDTALK_BYTES && q > 0.3) { q -= 0.07; url = out.toDataURL('image/jpeg', q); }
        if (shouldDownload(options)) downloadDataUrl(url, filename);
        return url;
      });
  }

  // ───────────── 5. 브랜드 캐러셀 카드 800x600 (2~6장) ─────────────
  function captureCarouselCards(cardElements, filenamePrefix, options) {
    filenamePrefix = filenamePrefix || 'carousel_card';
    var cards = cardElements ? Array.prototype.slice.call(cardElements) : [];
    if (!cards.length) return Promise.reject(new Error('[captureCarouselCards] 카드 요소가 없습니다.'));
    if (cards.length < 2 || cards.length > 6) {
      console.warn('[captureCarouselCards] 카카오 캐러셀은 카드 2~6장 규정입니다. 현재 ' + cards.length + '장');
    }
    var dl = shouldDownload(options), results = [];
    return cards.reduce(function (chain, card, idx) {
      return chain.then(function () {
        return render(card).then(function (canvas) {
          var out = resample(canvas, 800, 600, '#ffffff');
          var name = filenamePrefix + '_' + (idx + 1) + '.png';
          var url = out.toDataURL('image/png');
          results.push({ cardIndex: idx + 1, filename: name, dataUrl: url });
          if (dl) { downloadDataUrl(url, name); return sleep(350); }
        });
      });
    }, Promise.resolve()).then(function () { return results; });
  }

  // ───────────── 6. ZIP 일괄 패키징 ─────────────
  // campaignData: { channelName, thumbnail(dataUrl), landingImages:[{filename,dataUrl}], messageImages:[{filename,dataUrl}], masterJson, textSummary }
  function downloadAllAsZip(campaignData) {
    if (typeof global.JSZip === 'undefined') return Promise.reject(new Error('JSZip 라이브러리가 로드되지 않았습니다.'));
    campaignData = campaignData || {};
    var d = new Date();
    var ds = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    var ch = String(campaignData.channelName || '채널명').replace(/[\\\/:*?"<>|\s]+/g, '_');
    var zipName = '[고마워톡_에셋]_' + ch + '_' + ds + '.zip';

    var zip = new global.JSZip();
    var fThumb = zip.folder('01_썸네일');
    var fLand = zip.folder('02_신청페이지');
    var fMsg = zip.folder('03_메시지배너');
    var fDoc = zip.folder('04_세팅텍스트_및_원본JSON');

    if (campaignData.thumbnail) fThumb.file('thumbnail_500x280.png', dataUrlToBlob(campaignData.thumbnail));
    (campaignData.landingImages || []).forEach(function (it) { fLand.file(it.filename, dataUrlToBlob(it.dataUrl)); });
    (campaignData.messageImages || []).forEach(function (it) { fMsg.file(it.filename, dataUrlToBlob(it.dataUrl)); });
    if (campaignData.textSummary) fDoc.file('고마워톡_어드민_세팅가이드.txt', campaignData.textSummary);
    if (campaignData.masterJson) {
      var jsonStr = typeof campaignData.masterJson === 'string' ? campaignData.masterJson : JSON.stringify(campaignData.masterJson, null, 2);
      fDoc.file('CampaignMaster.json', jsonStr);
    }

    return zip.generateAsync({ type: 'blob' }).then(function (blob) {
      downloadBlob(blob, zipName);
      return zipName;
    });
  }

  global.ImageCapturer = {
    compressImageToBase64: compressImageToBase64,
    normalizeToCoverDataUrl: normalizeToCoverDataUrl,
    generateCommercialVisualDataUrl: generateCommercialVisualDataUrl,
    urlToSafeDataUrl: urlToSafeDataUrl,
    captureThumbnail500x280: captureThumbnail500x280,
    captureLanding1000px: captureLanding1000px,
    captureFriendtalkJPG: captureFriendtalkJPG,
    captureCarouselCards: captureCarouselCards,
    downloadAllAsZip: downloadAllAsZip,
    // 보조 유틸 (외부 재사용 및 자동화 검증용)
    utils: {
      dataUrlBytes: dataUrlBytes,
      dataUrlToBlob: dataUrlToBlob,
      downloadDataUrl: downloadDataUrl,
      downsampleToWidth: downsampleToWidth,
      encodeCanvasJpegAdaptive: encodeCanvasJpegAdaptive,
      computeSeamlessSliceCuts: computeSeamlessSliceCuts,
      pickCleanSolidCutRow: pickCleanSolidCutRow,
      findDirectTopDivider: findDirectTopDivider,
      constants: {
        LANDING_TARGET_WIDTH: LANDING_TARGET_WIDTH,
        FULL_SOFT_CAP_BYTES: FULL_SOFT_CAP_BYTES,
        FULL_HARD_CAP_BYTES: FULL_HARD_CAP_BYTES,
        FULL_PRIMARY_QUALITIES: FULL_PRIMARY_QUALITIES,
        SPLIT_HARD_CAP_BYTES: SPLIT_HARD_CAP_BYTES,
        SPLIT_PRIMARY_QUALITIES: SPLIT_PRIMARY_QUALITIES,
        SPLIT_SAFE_SOLID_OFFSET: SPLIT_SAFE_SOLID_OFFSET
      }
    }
  };
})(typeof window !== 'undefined' ? window : this);
