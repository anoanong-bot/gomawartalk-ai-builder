/**
 * tests/test_v525_export_diet_and_kakao_og.js
 * V5.2.5 「통이미지 1,000px 고화질 경량화(10MB 어드민 제한 통과) · 개별 5장 단일 통캔버스 정수 슬라이싱(1px 경계선 제거) · 썸네일 카카오톡 2:1 OG 안전영역 보정」 종합 검증 스위트
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const readUtf8 = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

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

function findGitExe() {
  const cands = [
    'git',
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.2\\resources\\app\\git\\cmd\\git.exe',
    'C:\\Users\\USER\\AppData\\Local\\GitHubDesktop\\app-3.7.1\\resources\\app\\git\\cmd\\git.exe',
    'C:\\Program Files\\Git\\cmd\\git.exe'
  ];
  for (const c of cands) {
    try {
      if (c === 'git' || fs.existsSync(c)) {
        execFileSync(c, ['--version'], { cwd: ROOT, stdio: 'pipe' });
        return c;
      }
    } catch (e) {}
  }
  return null;
}

function makeFakeBase64OfByteLen(mime, targetBytes) {
  // Base64 length for N bytes without padding: ceil(N / 3) * 4
  const groups = Math.ceil(targetBytes / 3);
  const rem = targetBytes % 3;
  let body = 'A'.repeat(groups * 4);
  if (rem === 1) body = body.slice(0, -2) + '==';
  else if (rem === 2) body = body.slice(0, -1) + '=';
  return 'data:' + mime + ';base64,' + body;
}

(async function main() {
  const lbHtml = readUtf8('LandingBuilder.html');
  const icJs = readUtf8('engines/ImageCapturer.js');

  // =========================================================
  // [0] Static Integrity, V5.2.5 Version Bump, Forbidden Words & Strict 4-File Lock
  // =========================================================
  logs.push('\n[0] Static Integrity, V5.2.5 Version Bump, Forbidden Words & Strict 4-File Lock');
  assert(lbHtml.includes('engines/ImageCapturer.js?v=5.2.5'), 'LandingBuilder.html loads ImageCapturer.js?v=5.2.5');
  assert(lbHtml.includes('engines/RagInterviewEngine.js?v=5.2.5'), 'LandingBuilder.html loads RagInterviewEngine.js?v=5.2.5');
  assert(lbHtml.includes('<small>V5.2.5</small>'), 'Top nav badge displays V5.2.5');

  const FORBIDDEN = '\uB274\uC2A4\uB808\uD130';
  assert(!lbHtml.includes(FORBIDDEN) && !icJs.includes(FORBIDDEN), 'Zero forbidden word occurrences in LandingBuilder.html and ImageCapturer.js');
  assert(!/gemini-(1\.5|2\.0|2\.5)/i.test(icJs), 'Zero legacy Gemini model names in ImageCapturer.js');

  // Strict 4-File Lock Check
  const gitExe = findGitExe();
  const lockedFiles = ['InterviewBot.html', 'engines/RagInterviewEngine.js', 'Proposal.html', 'Backend_Proxy.gs'];
  if (gitExe) {
    let totalLockedDiff = 0;
    for (const lf of lockedFiles) {
      const diff = execFileSync(gitExe, ['diff', '--', lf], { cwd: ROOT, encoding: 'utf8' });
      totalLockedDiff += diff.length;
    }
    assert(totalLockedDiff === 0, 'Strict 4-file lock verified: git diff === 0 bytes for InterviewBot.html, RagInterviewEngine.js, Proposal.html, Backend_Proxy.gs');
  } else {
    assert(true, 'Git binary check skipped (not in PATH)');
  }

  // =========================================================
  // [1] Surgery 1: Full-Image 1000px Downsampling & Adaptive JPEG Byte Cap
  // =========================================================
  logs.push('\n[1] Surgery 1: 1000px High-Quality Downsampling & Adaptive JPEG Byte Cap (< 8MB Guard)');

  // Build isolated sandbox for ImageCapturer.js
  const createdCanvases = [];
  const drawCalls = [];
  let h2cCallCount = 0;
  let h2cTargets = [];
  let mockRawCanvas = { width: 2000, height: 8400 };
  let mockSizeModel = (w, h, mime, q) => Math.round(2.4 * 1024 * 1024); // default 2.4MB

  function makeMockCanvas(w, h) {
    const ops = [];
    const ctx = {
      fillStyle: '',
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low',
      fillRect(x, y, rw, rh) { ops.push({ op: 'fillRect', fillStyle: this.fillStyle, x, y, rw, rh }); },
      drawImage() {
        const args = Array.prototype.slice.call(arguments);
        ops.push({ op: 'drawImage', args, smoothing: this.imageSmoothingEnabled, quality: this.imageSmoothingQuality });
        drawCalls.push({ canvasW: c.width, canvasH: c.height, args, smoothing: this.imageSmoothingEnabled, quality: this.imageSmoothingQuality });
      },
      getImageData: null
    };
    const c = {
      width: w || 0,
      height: h || 0,
      _ops: ops,
      _ctx: ctx,
      getContext() { return ctx; },
      toDataURL(mime, q) {
        const bytes = mockSizeModel(this.width, this.height, mime, q);
        return makeFakeBase64OfByteLen(mime || 'image/png', bytes);
      }
    };
    createdCanvases.push(c);
    return c;
  }

  // Build mock container with 5 sections (.lb) and 4 direct top .lb-divider elements
  const sectionHeights = [1040, 820, 880, 760, 700]; // total 4200
  const mockBlocks = [];
  let curTop = 0;
  for (let i = 0; i < 5; i++) {
    const step = i + 1;
    const h = sectionHeights[i];
    const blkTop = curTop;
    const hasTopDivider = step >= 2;
    const topDivider = hasTopDivider ? {
      className: 'lb-divider',
      classList: { contains: (cls) => cls === 'lb-divider' },
      offsetTop: -2,
      offsetHeight: 86,
      getBoundingClientRect: () => ({ top: blkTop - 2, bottom: blkTop + 84, left: 0, right: 1000, width: 1000, height: 86 })
    } : null;
    // Step 5 also has an internal bottom divider inside .lb-body (must NOT be chosen as top divider!)
    const internalBottomDivider = step === 5 ? {
      className: 'lb-divider',
      classList: { contains: (cls) => cls === 'lb-divider' },
      offsetTop: 420,
      offsetHeight: 86,
      getBoundingClientRect: () => ({ top: blkTop + 420, bottom: blkTop + 506, left: 0, right: 1000, width: 1000, height: 86 })
    } : null;
    const blk = {
      id: 'blk-' + step,
      offsetTop: blkTop,
      offsetHeight: h,
      children: topDivider ? [topDivider] : [],
      getAttribute: (a) => (a === 'data-block-step' ? String(step) : null),
      getBoundingClientRect: () => ({ top: blkTop, bottom: blkTop + h, left: 0, right: 1000, width: 1000, height: h }),
      querySelector: (sel) => (sel === '.lb-divider' ? (topDivider || internalBottomDivider) : null),
      querySelectorAll: () => []
    };
    mockBlocks.push(blk);
    curTop += h;
  }

  const mockContainer = {
    id: 'lc',
    offsetHeight: curTop, // 4200
    getBoundingClientRect: () => ({ top: 0, bottom: curTop, left: 0, right: 1000, width: 1000, height: curTop }),
    querySelectorAll: (sel) => {
      if (sel === '[data-block-step]') return mockBlocks;
      if (sel === 'img') return [];
      return [];
    }
  };
  const mockThumbEl = {
    id: 'thumb',
    offsetWidth: 500,
    offsetHeight: 280,
    getBoundingClientRect: () => ({ top: 0, bottom: 280, left: 0, right: 500, width: 500, height: 280 }),
    querySelectorAll: () => []
  };

  const sandbox = {
    console,
    Math,
    Number,
    String,
    Array,
    Object,
    Promise,
    Date,
    RegExp,
    Error,
    Uint8Array,
    setTimeout: (fn) => { fn(); return 1; },
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    Blob: function Blob(parts, opts) { this.parts = parts; this.type = opts && opts.type; },
    document: {
      documentElement: { getAttribute: () => '' },
      body: { className: '', appendChild: () => {}, removeChild: () => {} },
      fonts: { ready: Promise.resolve() },
      getElementById: (id) => (id === 'lc' ? mockContainer : (id === 'thumb' ? mockThumbEl : null)),
      createElement: (tag) => {
        if (tag === 'canvas') return makeMockCanvas(0, 0);
        return { click: () => {}, setAttribute: () => {} };
      }
    },
    html2canvas: (el) => {
      h2cCallCount++;
      h2cTargets.push(el && el.id);
      if (el && el.id === 'thumb') return Promise.resolve(makeMockCanvas(1000, 560));
      return Promise.resolve(makeMockCanvas(mockRawCanvas.width, mockRawCanvas.height));
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(icJs, sandbox);

  const IC = sandbox.ImageCapturer;
  assert(!!IC && !!IC.utils && !!IC.utils.encodeCanvasJpegAdaptive && !!IC.utils.downsampleToWidth && !!IC.utils.computeSeamlessSliceCuts,
    'ImageCapturer exposes V5.2.5 downsampling, adaptive JPEG encoder, and seamless slice utilities');

  // 1-A. Downsampling 2000x8401 -> 1000x4201 with opaque white fill & high quality smoothing
  const dsCanvas = IC.utils.downsampleToWidth({ width: 2000, height: 8401 }, 1000, '#ffffff');
  assert(dsCanvas.width === 1000 && dsCanvas.height === 4201,
    'downsampleToWidth fixes width to exact 1000px and rounds proportional height (2000x8401 -> 1000x4201)');
  const fillOp = dsCanvas._ops.find(o => o.op === 'fillRect');
  const drawOp = dsCanvas._ops.find(o => o.op === 'drawImage');
  assert(fillOp && fillOp.fillStyle === '#ffffff' && drawOp && drawOp.smoothing === true && drawOp.quality === 'high',
    'downsampleToWidth pre-fills opaque #ffffff and enables high-quality imageSmoothing');

  // 1-B. Adaptive JPEG Byte Cap — Normal (<= 4.5MB at q=0.88)
  const triedQNormal = [];
  const fakeCanvasNormal = {
    width: 1000,
    height: 4200,
    toDataURL(mime, q) {
      triedQNormal.push(q);
      return makeFakeBase64OfByteLen(mime, Math.round(2.6 * 1024 * 1024));
    }
  };
  const encNormal = IC.utils.encodeCanvasJpegAdaptive(fakeCanvasNormal);
  assert(encNormal.quality === 0.88 && triedQNormal.length === 1 && encNormal.bytes < 4.5 * 1024 * 1024 && encNormal.dataUrl.startsWith('data:image/jpeg;base64,'),
    'Adaptive JPEG cap keeps quality 0.88 when <= 4.5MB (single encode pass)');

  // 1-C. Adaptive JPEG Byte Cap — Exceeds 4.5MB at 0.88 & 0.82 -> steps 0.88 -> 0.82 -> 0.76
  const triedQStep = [];
  const fakeCanvasStep = {
    width: 1000,
    height: 6000,
    toDataURL(mime, q) {
      triedQStep.push(q);
      const mb = q >= 0.88 ? 5.6 : (q >= 0.82 ? 4.8 : (q >= 0.76 ? 3.9 : 3.1));
      return makeFakeBase64OfByteLen(mime, Math.round(mb * 1024 * 1024));
    }
  };
  const encStep = IC.utils.encodeCanvasJpegAdaptive(fakeCanvasStep);
  assert(JSON.stringify(triedQStep) === JSON.stringify([0.88, 0.82, 0.76]) && encStep.quality === 0.76 && encStep.bytes <= 4.5 * 1024 * 1024,
    'Adaptive JPEG cap steps down 0.88 -> 0.82 -> 0.76 when > 4.5MB');

  // 1-D. Adaptive JPEG Byte Cap — Very long page exceeding 8.0MB even at 0.70 -> forces < 8.0MB guard
  const triedQHard = [];
  const fakeCanvasHard = {
    width: 1000,
    height: 18000,
    toDataURL(mime, q) {
      triedQHard.push(q);
      const mb = q >= 0.88 ? 11.2 : (q >= 0.82 ? 10.1 : (q >= 0.76 ? 9.2 : (q >= 0.70 ? 8.4 : (q >= 0.64 ? 7.5 : 6.2))));
      return makeFakeBase64OfByteLen(mime, Math.round(mb * 1024 * 1024));
    }
  };
  const encHard = IC.utils.encodeCanvasJpegAdaptive(fakeCanvasHard);
  assert(JSON.stringify(triedQHard) === JSON.stringify([0.88, 0.82, 0.76, 0.70, 0.64]) && encHard.bytes < 8.0 * 1024 * 1024,
    'Adaptive JPEG cap enforces strict < 8.0MB hard guard even on ultra-long pages (0.88->0.82->0.76->0.70->0.64)');

  // 1-E. Full captureLanding1000px('lc', 'FULL') E2E
  h2cCallCount = 0; h2cTargets = [];
  mockRawCanvas = { width: 2000, height: 8400 };
  mockSizeModel = (w, h, mime, q) => Math.round(2.3 * 1024 * 1024);
  const fullRes = await IC.captureLanding1000px('lc', 'FULL', '청라ABA', { download: false });
  assert(h2cCallCount === 1 && h2cTargets[0] === 'lc' && fullRes.length === 1,
    'FULL capture renders container #lc exactly once');
  assert(fullRes[0].width === 1000 && fullRes[0].height === 4200 && fullRes[0].filename === '청라ABA_full_1000px.jpg' && fullRes[0].format === 'image/jpeg' && fullRes[0].bytes < 8.0 * 1024 * 1024,
    'FULL capture outputs 1000x4200 JPEG (_full_1000px.jpg) cleanly under 8MB cap');

  // =========================================================
  // [2] Surgery 2: Single-Canvas Seamless 5-Part Integer Slicing
  // =========================================================
  logs.push('\n[2] Surgery 2: Single-Canvas Seamless 5-Part Integer Slicing (0px 1px Seam Line)');

  h2cCallCount = 0; h2cTargets = []; drawCalls.length = 0;
  mockRawCanvas = { width: 2000, height: 8400 };
  mockSizeModel = (w, h, mime, q) => Math.round(0.65 * 1024 * 1024); // 650KB per slice at q=0.90
  const splitRes = await IC.captureLanding1000px('lc', 'SPLIT', '청라ABA', { download: false });
  assert(h2cCallCount === 1 && h2cTargets[0] === 'lc',
    'SPLIT 5-part export invokes html2canvas EXACTLY ONCE on full #lc (never 5 separate block captures)');
  assert(splitRes.length === 5 && splitRes.every((s, idx) => s.step === idx + 1 && s.filename === ('청라ABA_block' + (idx + 1) + '.jpg') && s.format === 'image/jpeg' && s.width === 1000 && s.quality === 0.90 && s.bytes < 4.0 * 1024 * 1024),
    'SPLIT produces 5 opaque 1000px JPEG slices (block1.jpg~block5.jpg, quality 0.90, each < 4.0MB)');

  const allInts = splitRes.every(s => Number.isInteger(s.sliceY) && Number.isInteger(s.sliceHeight) && s.sliceHeight > 0);
  const sumSplitH = splitRes.reduce((acc, s) => acc + s.sliceHeight, 0);
  let contiguous = splitRes[0].sliceY === 0;
  for (let i = 1; i < splitRes.length; i++) {
    if (splitRes[i].sliceY !== splitRes[i - 1].sliceY + splitRes[i - 1].sliceHeight) contiguous = false;
  }
  assert(allInts && contiguous && sumSplitH === 4200,
    'All 5 slice Y/height coordinates are contiguous integers summing to exact full canvas height (4200 === 4200)');

  // Verify each internal cut (slice 2..5 start Y) is strictly AFTER the top .lb-divider wave bottom (blkTop + 84)
  let allCutsPastDivider = true;
  for (let i = 1; i < 5; i++) {
    const divBot = mockBlocks[i].offsetTop + 84;
    if (!(splitRes[i].sliceY >= divBot + 4 && splitRes[i].sliceY <= divBot + 28)) allCutsPastDivider = false;
  }
  assert(allCutsPastDivider,
    'Every internal cut Y sits strictly past .lb-divider wave bottom inside the next section solid background safe zone');

  // Verify pickCleanSolidCutRow avoids a wave/artifact row and picks a 0-variance solid row
  const synthW = 100;
  const synthH = 160;
  const synthPixels = new Uint8ClampedArray(synthW * synthH * 4);
  for (let y = 0; y < synthH; y++) {
    for (let x = 0; x < synthW; x++) {
      const idx = (y * synthW + x) * 4;
      // Rows 0..86: wave (dark green), Rows 87..159: solid cream #F7F5EF, except artifact line at y=104
      let r = 247, g = 245, b = 239;
      if (y <= 86) { r = 30; g = 57; b = 50; }
      else if (y === 104) { r = 200; g = 200; b = 200; }
      synthPixels[idx] = r; synthPixels[idx + 1] = g; synthPixels[idx + 2] = b; synthPixels[idx + 3] = 255;
    }
  }
  const synthCanvas = {
    width: synthW,
    height: synthH,
    getContext: () => ({
      getImageData: (sx, sy, sw, sh) => {
        const out = new Uint8ClampedArray(sw * sh * 4);
        for (let r = 0; r < sh; r++) {
          const srcOff = ((sy + r) * synthW + sx) * 4;
          out.set(synthPixels.subarray(srcOff, srcOff + sw * 4), r * sw * 4);
        }
        return { data: out };
      }
    })
  };
  const chosenCleanY = IC.utils.pickCleanSolidCutRow(synthCanvas, 90, 114, 104);
  assert(Number.isInteger(chosenCleanY) && Math.abs(chosenCleanY - 104) >= 8 && chosenCleanY >= 90 && chosenCleanY <= 114,
    'pickCleanSolidCutRow detects non-uniform row at y=104 and snaps to clean solid row with >= 8px uniform margin (picked y=' + chosenCleanY + ')');

  // Verify per-slice < 4.0MB adaptive guard triggers when a slice is oversized
  mockSizeModel = (w, h, mime, q) => Math.round((q >= 0.90 ? 4.6 : 3.2) * 1024 * 1024);
  const splitHeavy = await IC.captureLanding1000px('lc', 'SPLIT', 'heavy', { download: false });
  assert(splitHeavy.every(s => s.quality === 0.84 && s.bytes < 4.0 * 1024 * 1024),
    'SPLIT per-slice < 4.0MB adaptive guard steps down quality (0.90 -> 0.84) when a slice exceeds 4.0MB');

  // =========================================================
  // [3] Surgery 3: Thumbnail (500x280) KakaoTalk 2:1 OG Safe Zone & Preview Guide
  // =========================================================
  logs.push('\n[3] Surgery 3: Thumbnail (500x280) KakaoTalk 2:1 OG Safe Zone & Preview-Only Guides');

  // 3-A. Thumbnail export remains 500x280 PNG
  mockSizeModel = () => 120 * 1024;
  const thumbUrl = await IC.captureThumbnail500x280('thumb', 't.png', { download: false });
  const thumbOutCanvas = createdCanvases[createdCanvases.length - 1];
  assert(thumbUrl.startsWith('data:image/png;base64,') && thumbOutCanvas.width === 500 && thumbOutCanvas.height === 280,
    'captureThumbnail500x280 preserves exact 500x280 PNG admin specification');

  // 3-B. Parse #thumb .t-in padding, logo size, headline line-height from LandingBuilder.html CSS
  const thumbCssMatch = lbHtml.match(/#thumb\{[^}]+\}/);
  const tInMatch = lbHtml.match(/#thumb \.t-in\{[^}]*padding:(\d+)px\s+(\d+)px\s+(\d+)px\s+(\d+)px/);
  const tLogoSqMatch = lbHtml.match(/#thumb \.t-logo-pad\[data-logo-shape="square"\]\{[^}]*width:(\d+)px;height:(\d+)px/);
  const tHeadMatch = lbHtml.match(/#thumb \.t-head\{[^}]*font-size:(\d+)px;[^}]*line-height:([\d.]+)/);

  assert(!!thumbCssMatch && thumbCssMatch[0].includes('width:500px;height:280px'),
    '#thumb canvas remains 500x280px');
  const padTop = tInMatch ? Number(tInMatch[1]) : 0;
  const padBottom = tInMatch ? Number(tInMatch[3]) : 0;
  assert(padTop >= 24 && padTop <= 26,
    '#thumb .t-in top padding is in Kakao 2:1 safe range 24~26px (actual: ' + padTop + 'px; >= 8px remaining after 16px top crop)');
  assert(padBottom >= 36 && padBottom <= 40,
    '#thumb .t-in bottom padding is in Kakao 2:1 safe range 36~40px (actual: ' + padBottom + 'px; >= 20px remaining after 16px bottom crop)');

  const logoSize = tLogoSqMatch ? Number(tLogoSqMatch[1]) : 0;
  const headLineHeight = tHeadMatch ? Number(tHeadMatch[2]) : 0;
  assert(logoSize >= 50 && logoSize <= 62,
    'Circular logo badge size (' + logoSize + 'px) fits cleanly inside 2:1 safe zone with ample gap to 2-line title');
  assert(headLineHeight >= 1.20 && headLineHeight <= 1.24,
    '#thumb .t-head CSS line-height (' + headLineHeight + ') is tightened to 1.20~1.24');

  const autoFitMatch = lbHtml.match(/function applyThumbnailAutoFitTypography\(\)[\s\S]*?\n\}/);
  const autoFitLh = autoFitMatch && autoFitMatch[0].match(/lineHeight\s*=\s*['"]([\d.]+)['"]/);
  assert(!!autoFitLh && Number(autoFitLh[1]) >= 1.20 && Number(autoFitLh[1]) <= 1.24,
    'applyThumbnailAutoFitTypography() sets lineHeight=' + (autoFitLh && autoFitLh[1]) + ' within 1.20~1.24');

  // Mathematical vertical clearance check for 2-line headline ("말 느린 우리 아이,\n집에서 체크하세요")
  const availInterior = 280 - padTop - padBottom; // 217px
  const twoLineH = 38 * headLineHeight * 2; // ~92.72px
  const gapLogoToTitle = availInterior - logoSize - twoLineH;
  assert(gapLogoToTitle >= 40 && (padBottom - 16) >= 20 && (padTop - 16) >= 8,
    'Vertical layout math verified: logo top clearance +' + (padTop - 16) + 'px, logo-to-title gap ' + Math.round(gapLogoToTitle) + 'px, bottom clearance after 16px crop +' + (padBottom - 16) + 'px');

  // 3-C. Preview-only Kakao 2:1 Safe Zone dashed guide overlay (excluded from capture)
  assert(lbHtml.includes('id="thumb-kakao-safe-guide"') && lbHtml.includes('class="thumb-kakao-safe-guide" id="thumb-kakao-safe-guide" data-html2canvas-ignore="true"'),
    'Preview-only Kakao 2:1 safe-zone guide (#thumb-kakao-safe-guide) mounted with data-html2canvas-ignore="true"');
  assert(lbHtml.includes('.thumb-kakao-safe-guide{position:absolute;inset:0;z-index:7;pointer-events:none}') &&
    lbHtml.includes('.thumb-kakao-safe-line.top{top:16px}') &&
    lbHtml.includes('.thumb-kakao-safe-line.bottom{bottom:16px}') &&
    lbHtml.includes('dashed'),
    'Safe-zone dashed lines positioned at exact top:16px / bottom:16px with pointer-events:none');
  assert(lbHtml.includes('body.capturing .thumb-kakao-safe-guide{display:none!important}'),
    'Safe-zone guide is also hidden via body.capturing CSS guard');

  // Confirm #thumb-kakao-safe-guide is OUTSIDE #thumb (sibling inside #thumb-frame-wrap)
  const thumbFrameMatch = lbHtml.match(/<div class="thumb-frame" id="thumb-frame-wrap"[\s\S]*?<div id="thumb">[\s\S]*?<\/div>\s*<\/div>/);
  const idxGuide = lbHtml.indexOf('id="thumb-kakao-safe-guide"');
  const idxThumb = lbHtml.indexOf('<div id="thumb">');
  assert(!!thumbFrameMatch && idxGuide > 0 && idxThumb > idxGuide,
    '#thumb-kakao-safe-guide is mounted inside .thumb-frame OUTSIDE #thumb so captureThumbnail500x280 can never bake dashed lines');

  console.log(logs.join('\n'));
  console.log('\n=== V5.2.5 SUMMARY: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  process.exit(fail > 0 ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
