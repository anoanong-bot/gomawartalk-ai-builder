'use strict';

/**
 * tests/helpers/frontend_bundle.js
 * Module-split-ready frontend bundle loader for Phase 2 & Phase 3 compatibility.
 *
 * Automatically resolves an HTML entry file together with every local relative
 * <link rel="stylesheet" href="..."> and <script src="..."> asset (stripping
 * query strings like ?v=10.5.5 and #hashes) so static guards and symbol checks
 * keep working identically before and after physical CSS/JS file extraction.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

function isExternalOrSpecialRef(ref) {
  const s = String(ref || '').trim();
  if (!s) return true;
  if (/^(?:https?:)?\/\//i.test(s)) return true;
  if (/^(?:data|blob|mailto|tel|javascript):/i.test(s)) return true;
  if (s.startsWith('#')) return true;
  return false;
}

function normalizeLocalRef(htmlDirAbs, rawRef) {
  const cleaned = String(rawRef || '').trim().split('#')[0].split('?')[0].trim();
  if (!cleaned || isExternalOrSpecialRef(cleaned)) return null;
  const absPath = path.resolve(htmlDirAbs, cleaned);
  if (!absPath.startsWith(ROOT)) return null;
  return path.relative(ROOT, absPath).replace(/\\/g, '/');
}

function parseAttributes(tagOpen) {
  const attrs = {};
  const attrRe = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = attrRe.exec(tagOpen)) !== null) {
    const key = String(m[1] || '').toLowerCase();
    const val = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : ''));
    attrs[key] = val;
  }
  return attrs;
}

function stripHtmlComments(html) {
  return String(html || '').replace(/<!--[\s\S]*?-->/g, '');
}

function readHtmlBundle(relHtmlPath) {
  const normHtmlPath = String(relHtmlPath || 'InterviewBot.html').replace(/\\/g, '/');
  const absHtmlPath = path.join(ROOT, normHtmlPath);
  const htmlDirAbs = path.dirname(absHtmlPath);
  const rawHtml = fs.readFileSync(absHtmlPath, 'utf8');
  const htmlNoComments = stripHtmlComments(rawHtml);

  const localStylePaths = [];
  const localScriptPaths = [];
  const missingPaths = [];

  // 1) Collect local <link rel="stylesheet" href="..."> in document order
  const linkRe = /<link\b([^>]*)>/gi;
  let lm;
  while ((lm = linkRe.exec(htmlNoComments)) !== null) {
    const attrs = parseAttributes(lm[1]);
    const relTokens = String(attrs.rel || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!relTokens.includes('stylesheet') || !attrs.href) continue;
    const localRel = normalizeLocalRef(htmlDirAbs, attrs.href);
    if (localRel && !localStylePaths.includes(localRel)) {
      localStylePaths.push(localRel);
    }
  }

  // 2) Collect inline <style>...</style> blocks
  const inlineStyleBlocks = [];
  const styleBlockRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let sm;
  while ((sm = styleBlockRe.exec(htmlNoComments)) !== null) {
    inlineStyleBlocks.push(sm[1]);
  }

  // 3) Collect local <script src="..."> and inline <script>...</script> blocks
  const inlineScriptBlocks = [];
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let jsm;
  while ((jsm = scriptRe.exec(htmlNoComments)) !== null) {
    const attrs = parseAttributes(jsm[1]);
    const typeStr = String(attrs.type || '').trim().toLowerCase();
    const isNonJsType = typeStr && !/^(?:text\/javascript|application\/javascript|module)$/.test(typeStr);
    if (attrs.src) {
      const localRel = normalizeLocalRef(htmlDirAbs, attrs.src);
      if (localRel && !localScriptPaths.includes(localRel)) {
        localScriptPaths.push(localRel);
      }
    } else if (!isNonJsType && String(jsm[2] || '').trim()) {
      inlineScriptBlocks.push(jsm[2]);
    }
  }

  // 4) Load external local CSS files
  const externalStyleContents = [];
  for (const relCss of localStylePaths) {
    const absCss = path.join(ROOT, relCss);
    if (fs.existsSync(absCss) && fs.statSync(absCss).isFile()) {
      externalStyleContents.push({ path: relCss, content: fs.readFileSync(absCss, 'utf8') });
    } else {
      missingPaths.push(relCss);
    }
  }

  // 5) Load external local JS files
  const externalScriptContents = [];
  for (const relJs of localScriptPaths) {
    const absJs = path.join(ROOT, relJs);
    if (fs.existsSync(absJs) && fs.statSync(absJs).isFile()) {
      externalScriptContents.push({ path: relJs, content: fs.readFileSync(absJs, 'utf8') });
    } else {
      missingPaths.push(relJs);
    }
  }

  const combinedCss = [
    ...externalStyleContents.map(x => '/* FILE: ' + x.path + ' */\n' + x.content),
    ...inlineStyleBlocks
  ].join('\n');

  const combinedInlineAndModuleJs = [
    ...externalScriptContents
      .filter(x => !x.path.startsWith('vendor/'))
      .map(x => '/* FILE: ' + x.path + ' */\n' + x.content),
    ...inlineScriptBlocks
  ].join('\n');

  const fullBundleText = [
    rawHtml,
    ...externalStyleContents.map(x => x.content),
    ...externalScriptContents.filter(x => !x.path.startsWith('vendor/')).map(x => x.content)
  ].join('\n');

  return {
    htmlPath: normHtmlPath,
    rawHtml,
    combinedCss,
    combinedInlineAndModuleJs,
    fullBundleText,
    localScriptPaths,
    localStylePaths,
    inlineStyleBlocks,
    inlineScriptBlocks,
    externalStyleContents,
    externalScriptContents,
    missingPaths
  };
}

function readInterviewBotBundle() {
  return readHtmlBundle('InterviewBot.html');
}

function readLandingBuilderBundle() {
  return readHtmlBundle('LandingBuilder.html');
}

function readProposalBundle() {
  return readHtmlBundle('Proposal.html');
}

/**
 * Validates syntax of every non-vendor external script and every inline script
 * in a bundle returned by readHtmlBundle().
 */
function checkBundleJsSyntax(bundle) {
  const errors = [];
  for (const ext of (bundle.externalScriptContents || [])) {
    if (ext.path.startsWith('vendor/')) continue;
    try {
      new Function(ext.content);
    } catch (e) {
      errors.push({ source: ext.path, message: e && e.message ? e.message : String(e) });
    }
  }
  (bundle.inlineScriptBlocks || []).forEach((code, idx) => {
    try {
      new Function(code);
    } catch (e) {
      errors.push({ source: bundle.htmlPath + '#inline-' + idx, message: e && e.message ? e.message : String(e) });
    }
  });
  return { ok: errors.length === 0, errors };
}

module.exports = {
  ROOT,
  readHtmlBundle,
  readInterviewBotBundle,
  readLandingBuilderBundle,
  readProposalBundle,
  checkBundleJsSyntax
};
