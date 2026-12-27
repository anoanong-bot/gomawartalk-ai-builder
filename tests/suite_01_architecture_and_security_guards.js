'use strict';

/**
 * Suite 01 — Architecture Constitution, Syntax, Security & Compliance Guards
 * Maps to: ARCHITECTURE.md §0 (Constitution) & §5 (Code Mapping & Module Budget)
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {
  ROOT,
  readInterviewBotBundle,
  readLandingBuilderBundle,
  readProposalBundle,
  checkBundleJsSyntax
} = require('./helpers/frontend_bundle');
const { createSuite, readUtf8 } = require('./helpers/test_runtime');

function validateMermaidBlocks(mdText) {
  const fenceMatches = mdText.match(/```/g) || [];
  const balancedFences = fenceMatches.length % 2 === 0;
  const blockRe = /```mermaid\r?\n([\s\S]*?)```/g;
  const blocks = [];
  let m;
  while ((m = blockRe.exec(mdText)) !== null) {
    blocks.push(m[1]);
  }
  const supportedHeaderRe = /^(?:flowchart\s+(?:LR|RL|TD|TB|BT)|graph\s+(?:LR|RL|TD|TB|BT)|sequenceDiagram|stateDiagram(?:-v2)?|classDiagram|erDiagram|xychart-beta)\b/;
  const invalidBlocks = [];
  blocks.forEach((body, idx) => {
    const firstLine = body.split(/\r?\n/).map(l => l.trim()).find(Boolean) || '';
    if (!supportedHeaderRe.test(firstLine)) {
      invalidBlocks.push({ idx, reason: 'Unsupported header: ' + firstLine });
    }
    if (body.trim().split(/\r?\n/).length < 3) {
      invalidBlocks.push({ idx, reason: 'Diagram body too short' });
    }
  });
  return { balancedFences, count: blocks.length, invalidBlocks };
}

async function run() {
  const t = createSuite('SUITE 01: ARCHITECTURE, SYNTAX & SECURITY GUARDS (§0 · §5)');

  // 1) GAS Backticks & Syntax Parsing
  t.section('[1] GAS Files: 0 Backticks, Strict JS Syntax & Model Policy');
  const bpSrc = readUtf8('Backend_Proxy.gs');
  const magSrc = readUtf8('Sheet_ControlTower_Magnifier.gs');
  t.assert((bpSrc.match(/`/g) || []).length === 0, 'Backend_Proxy.gs has strictly 0 backtick characters');
  t.assert((magSrc.match(/`/g) || []).length === 0, 'Sheet_ControlTower_Magnifier.gs has strictly 0 backtick characters');

  let bpSyntaxOk = false;
  let magSyntaxOk = false;
  try { new Function(bpSrc); bpSyntaxOk = true; } catch (e) {}
  try { new Function(magSrc); magSyntaxOk = true; } catch (e) {}
  t.assert(bpSyntaxOk, 'Backend_Proxy.gs passes Node new Function() syntax check');
  t.assert(magSyntaxOk, 'Sheet_ControlTower_Magnifier.gs passes Node new Function() syntax check');
  t.assert(
    bpSrc.includes('gemini-3.8-flash') && bpSrc.includes('/v1beta/models'),
    'Backend_Proxy.gs maintains gemini-3.8-flash default & /v1beta/models dynamic discovery fallback'
  );

  // 2) Frontend Bundles (Module-Split Ready via frontend_bundle.js)
  t.section('[2] Frontend Bundles (Module-Split Compatible): Local Assets, JS Syntax & Zero Hardcoded API Keys');
  const ibBundle = readInterviewBotBundle();
  const lbBundle = readLandingBuilderBundle();
  const prBundle = readProposalBundle();
  const imgCapSrc = readUtf8('engines/ImageCapturer.js');
  const ragSrc = readUtf8('engines/RagInterviewEngine.js');
  const manualSrc = readUtf8('data/GomawartalkManual.js');
  const alimSrc = readUtf8('data/AlimtalkTemplates.js');
  const presetsSrc = readUtf8('data/IndustryPresets.js');

  t.assert(
    ibBundle.missingPaths.length === 0 &&
    lbBundle.missingPaths.length === 0 &&
    prBundle.missingPaths.length === 0,
    'Zero missing local <link>/<script> asset paths across InterviewBot, LandingBuilder, Proposal'
  );
  t.assert(
    ibBundle.localScriptPaths.includes('engines/RagInterviewEngine.js') &&
    ibBundle.combinedInlineAndModuleJs.length > 10000,
    'readInterviewBotBundle() resolves local scripts & combinedInlineAndModuleJs seamlessly'
  );

  const ibSyn = checkBundleJsSyntax(ibBundle);
  const lbSyn = checkBundleJsSyntax(lbBundle);
  const prSyn = checkBundleJsSyntax(prBundle);
  t.assert(ibSyn.ok, 'InterviewBot bundle (all local modules + inline scripts) has 0 JS syntax errors' + (ibSyn.ok ? '' : ': ' + JSON.stringify(ibSyn.errors)));
  t.assert(lbSyn.ok, 'LandingBuilder bundle (all local modules + inline scripts) has 0 JS syntax errors' + (lbSyn.ok ? '' : ': ' + JSON.stringify(lbSyn.errors)));
  t.assert(prSyn.ok, 'Proposal bundle has 0 JS syntax errors');

  let standaloneSynOk = true;
  for (const [label, src] of [
    ['engines/ImageCapturer.js', imgCapSrc],
    ['engines/RagInterviewEngine.js', ragSrc],
    ['data/GomawartalkManual.js', manualSrc],
    ['data/AlimtalkTemplates.js', alimSrc],
    ['data/IndustryPresets.js', presetsSrc]
  ]) {
    try { new Function(src); } catch (e) { standaloneSynOk = false; t.assert(false, label + ' syntax error: ' + e.message); }
  }
  t.assert(standaloneSynOk, 'All engines/* and data/* files pass strict new Function() syntax check');

  const apiKeyRe = /AIzaSy[A-Za-z0-9_-]{20,}/;
  const publicBundleCombined = [
    ibBundle.fullBundleText,
    lbBundle.fullBundleText,
    prBundle.fullBundleText,
    imgCapSrc,
    ragSrc,
    manualSrc,
    alimSrc,
    presetsSrc
  ].join('\n');
  t.assert(!apiKeyRe.test(publicBundleCombined), 'Zero hardcoded real Gemini API keys (AIzaSy...) in public files');

  const legacyTextModelRe = /gemini-(?:1\.5|2\.0|2\.5)(?!-[a-z0-9-]*image)/i;
  t.assert(!legacyTextModelRe.test(publicBundleCombined + '\n' + bpSrc + '\n' + magSrc), 'Zero legacy gemini-1.5/2.0/2.5 text model references');

  // 3) Customer-Facing Forbidden Words & Honoree Guard + Tab 2 1,000px Invariant
  t.section('[3] Forbidden Words, Customer-Facing Honoree Guard & 1,000px Canvas Invariant');
  const allCodeText = publicBundleCombined + '\n' + bpSrc + '\n' + magSrc;
  const BANNED_NL = '\uB274\uC2A4\uB808\uD130';
  t.assert(!allCodeText.includes(BANNED_NL), 'Zero Kakao Alimtalk forbidden regular-newsletter term across entire codebase');
  t.assert(
    !allCodeText.includes('미친구') && !allCodeText.includes('첫카톡') && !allCodeText.includes('신청화면'),
    'Zero forbidden jargon terms (미친구, 첫카톡, 신청화면) across entire codebase'
  );
  t.assert(
    !alimSrc.includes('미친추') && !manualSrc.includes('미친추') && !presetsSrc.includes('미친추') &&
    !bpSrc.includes('미친추') && !magSrc.includes('미친추'),
    'Zero "미친추" jargon inside data templates/manuals or GAS backend scripts'
  );

  // Verify generated end-customer Kakao message bodies & landing copy contain 0 forbidden words ('미친추', '뉴스레터', '미친구', '첫카톡', '신청화면')
  const engBox = {
    window: null, console, Date, Math, JSON, Array, Object, String, Number, Boolean, RegExp, Error, Promise, setTimeout, clearTimeout,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    location: { protocol: 'file:', hostname: '' }
  };
  engBox.window = engBox;
  vm.createContext(engBox);
  vm.runInContext(manualSrc, engBox);
  vm.runInContext(alimSrc, engBox);
  vm.runInContext(ragSrc, engBox);
  const Eng = engBox.RagInterviewEngine;
  const sampleCoreCtx = {
    industry: '치과 임플란트 상담',
    brand_name: '청라미소치과',
    target_customer: '임플란트 통증이 걱정되는 50대 고객',
    core_offer: { name: '임플란트 정밀 진단', price_band: '100만 원 이상' },
    desired_customer_action: 'consult_visit',
    free_benefit: '3D CT 정밀 진단 체크리스트'
  };
  const sampleAdmin5 = (Eng && Eng.Consult && typeof Eng.Consult.assembleCampaign === 'function')
    ? Eng.Consult.assembleCampaign(null, {
        brandName: '청라미소치과',
        ownerName: '김원장',
        subIndustry: '치과 임플란트 상담',
        targetCustomer: '임플란트 통증이 걱정되는 50대 고객',
        coreOfferName: '임플란트 정밀 진단',
        freeBenefit: '3D CT 정밀 진단 체크리스트',
        campaignCoreContext: sampleCoreCtx
      })
    : null;
  t.assert(!!sampleAdmin5, 'RagInterviewEngine Consult.assembleCampaign builds deterministic customer campaign cleanly');
  if (sampleAdmin5) {
    const customerVisibleCopy = JSON.stringify({
      landing: sampleAdmin5.tab2_landing_content || sampleAdmin5.tab1_landing || {},
      first: sampleAdmin5.tab3_first_alimtalk || sampleAdmin5.tab3_immediate || {},
      delay: sampleAdmin5.tab4_interval_messages || sampleAdmin5.tab4_delay_series || {},
      date: sampleAdmin5.tab5_date_messages || sampleAdmin5.tab5_date_series || {}
    });
    const endUserBanned = [BANNED_NL, '미친추', '미친구', '첫카톡', '신청화면'];
    const hits = endUserBanned.filter(w => customerVisibleCopy.includes(w));
    t.assert(hits.length === 0, 'Generated end-customer landing & Kakao message copy has 0 forbidden terms (hits=' + hits.join(',') + ')');
  }

  // Customer-facing honoree addressing guard (대표님/사장님)
  const ibOwnedText = [
    ibBundle.rawHtml.replace('바쁜 사장님 대신 고객 챙기는 일을 도와드리는', ''),
    ...(ibBundle.externalStyleContents || []).map(x => x.content),
    ...(ibBundle.externalScriptContents || []).filter(x => x.path.startsWith('modules/')).map(x => x.content)
  ].join('\n');
  const ragWithoutAudienceRegex = ragSrc.replace(/사업자\|대표님\|원장님\|소상공인/g, '사업자|원장님|소상공인');
  const honoreeTargetText = [
    ibOwnedText,
    lbBundle.rawHtml,
    prBundle.rawHtml,
    ragWithoutAudienceRegex,
    manualSrc,
    alimSrc,
    presetsSrc
  ].join('\n');
  t.assert(
    !/대표님|사장님/.test(honoreeTargetText),
    'Zero unauthorized customer-facing honoree terms (대표님/사장님) across public frontend & data files'
  );

  // LandingBuilder Tab 2 1,000px canvas invariants (excluding safety comment lines)
  const lbNoComments = lbBundle.rawHtml.replace(/\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
  t.assert(
    lbBundle.combinedCss.includes('1000px') &&
    lbBundle.combinedCss.includes('56px') &&
    !lbBundle.fullBundleText.includes('pain-accent-bar') &&
    !lbNoComments.includes('보라색'),
    'LandingBuilder.html preserves 1,000px canvas, 56px side padding, 0 .pain-accent-bar, and 0 hardcoded "보라색" in UI/prompts'
  );

  // 4) ARCHITECTURE.md Existence, Line Budget (<= 360) & Mermaid Integrity
  t.section('[4] ARCHITECTURE.md Existence, Line-Count Budget (<= 360) & Mermaid Diagram Integrity');
  const archPath = path.join(ROOT, 'ARCHITECTURE.md');
  t.assert(fs.existsSync(archPath), 'ARCHITECTURE.md exists at repository root');
  const archText = fs.readFileSync(archPath, 'utf8');
  const archLines = archText.split(/\r?\n/).length;
  t.assert(archLines <= 360, 'ARCHITECTURE.md stays within line-count budget <= 360 lines (actual=' + archLines + ')');

  const mermaidReport = validateMermaidBlocks(archText);
  t.assert(
    mermaidReport.balancedFences && mermaidReport.count >= 5 && mermaidReport.invalidBlocks.length === 0,
    'ARCHITECTURE.md has balanced fences and >= 5 valid Mermaid diagrams (count=' + mermaidReport.count + ', invalid=' + mermaidReport.invalidBlocks.length + ')'
  );

  // 5) Phase 3 Module-Split Structure & Anti-Bloat Line-Budget Guards
  t.section('[5] InterviewBot.html Module-Split Integrity & Anti-Bloat Line-Budget Guards');
  const ibHtmlLines = ibBundle.rawHtml.split(/\r?\n/).length;
  t.assert(
    ibHtmlLines <= 2800,
    'InterviewBot.html shell stays within line-count budget <= 2,800 lines (actual=' + ibHtmlLines + ')'
  );

  const inlineStyleLines = (ibBundle.inlineStyleBlocks || []).reduce((sum, b) => sum + b.split(/\r?\n/).length, 0);
  const inlineScriptLines = (ibBundle.inlineScriptBlocks || []).reduce((sum, b) => sum + b.split(/\r?\n/).length, 0);
  t.assert(
    inlineStyleLines === 0 && inlineScriptLines === 0,
    'InterviewBot.html has 0 re-inserted inline <style> or <script> blocks (styleLines=' + inlineStyleLines + ', scriptLines=' + inlineScriptLines + ')'
  );
  t.assert(
    !/<script\b[^>]*\btype\s*=\s*["']?module["']?/i.test(ibBundle.rawHtml),
    'InterviewBot.html uses classic <script src> only (zero type="module" for 100% file:// compatibility)'
  );

  const requiredCssPath = 'styles/interview-bot.css';
  const requiredJsModules = [
    'modules/ib-core-state.js',
    'modules/ib-hub.js',
    'modules/ib-interview-v105.js',
    'modules/ib-partner-review.js'
  ];
  const allSplitFilesExist = [requiredCssPath, ...requiredJsModules].every(rel => fs.existsSync(path.join(ROOT, rel)));
  const allSplitFilesWired =
    ibBundle.localStylePaths.includes(requiredCssPath) &&
    requiredJsModules.every(rel => ibBundle.localScriptPaths.includes(rel));
  t.assert(
    allSplitFilesExist && allSplitFilesWired,
    'All 5 extracted InterviewBot assets (styles/interview-bot.css + 4 modules/ib-*.js) exist and are wired in InterviewBot.html'
  );

  for (const relMod of requiredJsModules) {
    const modSrc = readUtf8(relMod);
    const modLines = modSrc.split(/\r?\n/).length;
    t.assert(
      modLines <= 9500,
      relMod + ' stays within per-module line-count budget <= 9,500 lines (actual=' + modLines + ')'
    );
  }

  t.finish();
}

run().catch(err => {
  console.error('SUITE 01 FATAL:', err);
  process.exit(1);
});
