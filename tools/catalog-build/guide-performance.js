// Makes the Customer Implementation Guide open faster, especially from a Detailed deep link such as
// index.html#advanced/4.23 (which the Enablement Checklist links to).
//
// The guide is one file that embeds two complete documents (Simple and Detailed) as iframe srcdoc
// attributes. As generated, both documents are parsed and laid out on every visit, even though only one
// is visible, and nothing shows until the whole 2.5 MB file has arrived. This patch:
//
//   - Starts only the view being shown. The other view loads when its tab is selected (or on the first
//     hover, focus, or press of that tab), so a deep link no longer pays for the Simple view's 1.4 MB
//     of inline screenshots, and the Simple view no longer pays for the Detailed view.
//   - Puts the Detailed view first in the file and starts it from a tiny script right after it, so a
//     #advanced link renders and jumps to its step while the rest of the file is still downloading.
//   - Shows a "Loading the guide" message until the visible view has loaded, instead of a blank page.
//   - Lets the browser skip layout of off-screen task cards in the Detailed view (content-visibility).
//
// The guide is a generated single file, so, like guide-deeplinks.js, the change is a small repeatable patch:
//
//   node guide-performance.js          apply (or refresh) the patch in place
//   node guide-performance.js --check  fail if the guide is missing the patch or has drifted from it
//
// Each inserted block sits between cx-perf markers, so applying the patch again replaces a block instead
// of adding a second one. Run guide-deeplinks.js first (npm run patch:guide runs both); this patch keeps
// the deep-link script's anchors intact.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { guidePath } from './guide-deeplinks.js';

const escapeAttribute = text => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const script = id => ({ start: `/*cx-perf:${id}:start*/`, end: `/*cx-perf:${id}:end*/` });
const markup = id => ({ start: `<!--cx-perf:${id}:start-->`, end: `<!--cx-perf:${id}:end-->` });

// Replaces the block between a marker pair, or inserts the body once at the anchor. The anchor's offset is
// where the block goes relative to the start of the matched text.
function upsert(text, marker, body, anchor) {
  const wrapped = marker.start + body + marker.end;
  const startAt = text.indexOf(marker.start);
  if (startAt >= 0) {
    const endAt = text.indexOf(marker.end, startAt);
    if (endAt < 0) throw new Error(`The guide has a performance block ${marker.start} with no end marker.`);
    return text.slice(0, startAt) + wrapped + text.slice(endAt + marker.end.length);
  }
  const occurrences = text.split(anchor.find).length - 1;
  if (occurrences !== 1) {
    throw new Error(`The guide changed shape: expected one place to add the performance block ${marker.start} but found ${occurrences}. Update tools/catalog-build/guide-performance.js.`);
  }
  const at = text.indexOf(anchor.find) + anchor.offset;
  return text.slice(0, at) + wrapped + text.slice(at);
}

function removeBlock(text, marker) {
  const startAt = text.indexOf(marker.start);
  if (startAt < 0) return text;
  const endAt = text.indexOf(marker.end, startAt);
  if (endAt < 0) throw new Error(`The guide has a performance block ${marker.start} with no end marker.`);
  return text.slice(0, startAt) + text.slice(endAt + marker.end.length);
}

const wrapperCss = String.raw`
.cx-loading{position:absolute;top:0;right:0;bottom:0;left:0;z-index:2;display:flex;align-items:center;justify-content:center;gap:10px;padding:24px;background:var(--cx-bg);color:var(--cx-muted);font-size:14px;text-align:center}
.cx-loading[hidden]{display:none}
.cx-spin{flex:0 0 auto;width:16px;height:16px;border:2px solid var(--cx-border);border-top-color:var(--cx-accent);border-radius:50%;animation:cx-spin .8s linear infinite}
@keyframes cx-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.cx-spin{animation:none}}
`;

const loadingMarkup = '<div class="cx-loading" id="cxLoading"><span class="cx-spin" aria-hidden="true"></span><span>Loading the guide…</span></div>'
  + '<noscript><style>.cx-loading{display:none!important}.cx-needs-js{padding:24px}</style><p class="cx-needs-js">This guide needs JavaScript. Turn it on and reload the page.</p></noscript>';

// Runs while the file is still downloading, right after the Detailed view's iframe has been parsed. Only a
// #advanced address starts the Detailed view here; every other address waits for the main script below.
const earlyScript = String.raw`<script>(function(){
  var m=/^#advanced(?:\/(.+))?$/.exec(location.hash), f=document.getElementById("cxAdvanced");
  if(!m||!f||!f.hasAttribute("data-srcdoc"))return;
  var key=m[1]||"";
  var s=document.getElementById("cxTabSimple"), a=document.getElementById("cxTabAdvanced");
  if(s&&a){ s.setAttribute("aria-selected","false"); s.tabIndex=-1; a.setAttribute("aria-selected","true"); a.tabIndex=0; }
  f.hidden=false;
  f.addEventListener("load",function(){
    var l=document.getElementById("cxLoading"); if(l)l.hidden=true;
    if(key){ try{ f.contentWindow.postMessage({type:"cx-goto",key:key},"*"); }catch(e){} }
  });
  f.setAttribute("srcdoc",f.getAttribute("data-srcdoc")); f.removeAttribute("data-srcdoc");
})();</script>`;

// Inside the main script's scope, so it can use frames, tabs, and current().
const selectBlock = String.raw`
    cxStart(frames[k]); cxSync(k);
    `;
const wireBlock = String.raw`
  function cxStart(f){ if(f&&f.hasAttribute("data-srcdoc")){ f.setAttribute("srcdoc",f.getAttribute("data-srcdoc")); f.removeAttribute("data-srcdoc"); } }
  function cxLoaded(f){ try{ if(f.hasAttribute("data-srcdoc"))return false; var d=f.contentDocument; return !!(d&&d.readyState==="complete"&&d.body&&d.body.children.length); }catch(e){ return true; } }
  function cxSync(k){ var l=document.getElementById("cxLoading"), f=frames[k]; if(l&&f)l.hidden=cxLoaded(f); }
  Object.keys(frames).forEach(function(n){ var f=frames[n]; if(f)f.addEventListener("load",function(){ cxSync(current()); }); });
  tabs.forEach(function(t){ ["pointerenter","focus","pointerdown"].forEach(function(ev){ t.addEventListener(ev,function(){ cxStart(frames[t.getAttribute("data-exp")]); }); }); });
  cxSync(current());
`;

// Inside the Detailed view's own document. Cards are tall, so the placeholder height is close to a real one;
// printing always renders everything.
const detailedCss = String.raw`
.task-card{content-visibility:auto;contain-intrinsic-size:auto 1400px}
@media print{.task-card{content-visibility:visible}}
`;

function frameSpan(text, id) {
  const start = text.indexOf(`<iframe class="cx-frame" id="${id}"`);
  const attribute = start < 0 ? -1 : text.indexOf('srcdoc="', start);
  const valueEnd = attribute < 0 ? -1 : text.indexOf('"', attribute + 'srcdoc="'.length);
  const end = valueEnd < 0 ? -1 : text.indexOf('</iframe>', valueEnd);
  if (end < 0) throw new Error(`The guide has no view frame (id="${id}"); the performance patch cannot be applied.`);
  return { start, end: end + '</iframe>'.length };
}

// A frame keeps its document in data-srcdoc until it is started, and begins hidden.
function normalizeFrame(element) {
  const attribute = element.indexOf('srcdoc="');
  const head = element.slice(0, attribute);
  const valueEnd = element.indexOf('"', attribute + 'srcdoc="'.length) + 1;
  return `${head.endsWith('data-') ? head : `${head}data-`}${element.slice(attribute, valueEnd)} hidden></iframe>`;
}

function arrangeFrames(source) {
  const text = removeBlock(source, markup('early'));
  const simple = frameSpan(text, 'cxSimple');
  const advanced = frameSpan(text, 'cxAdvanced');
  const first = simple.start < advanced.start ? simple : advanced;
  const second = first === simple ? advanced : simple;
  if (first.end !== second.start) throw new Error('The guide changed shape: the two view frames are no longer adjacent. Update tools/catalog-build/guide-performance.js.');
  return text.slice(0, first.start)
    + normalizeFrame(text.slice(advanced.start, advanced.end))
    + markup('early').start + earlyScript + markup('early').end
    + normalizeFrame(text.slice(simple.start, simple.end))
    + text.slice(second.end);
}

function patchDetailed(source) {
  const open = source.indexOf('srcdoc="', source.indexOf('id="cxAdvanced"'));
  const from = open < 0 ? -1 : open + 'srcdoc="'.length;
  const to = from < 0 ? -1 : source.indexOf('"', from);
  if (to < 0) throw new Error('The guide has no Detailed view frame; the performance patch cannot be applied.');
  const frame = upsert(source.slice(from, to), script('detailed-css'), escapeAttribute(detailedCss), { find: '</style>', offset: 0 });
  return source.slice(0, from) + frame + source.slice(to);
}

export function patchGuide(source) {
  let next = arrangeFrames(source);
  next = upsert(next, script('css'), wrapperCss, { find: '</style></head><body><header class="cx-header">', offset: 0 });
  next = upsert(next, markup('loading'), loadingMarkup, { find: '<main class="cx-main">', offset: '<main class="cx-main">'.length });
  const hide = 'Object.keys(frames).forEach(function(n){var f=frames[n]; if(f){ f.hidden=(n!==k); }});';
  next = upsert(next, script('select'), selectBlock, { find: hide, offset: hide.length });
  const initial = 'select(current(),false);\n})();</script></body></html>';
  next = upsert(next, script('wire'), wireBlock, { find: initial, offset: 'select(current(),false);'.length });
  return patchDetailed(next);
}

export function checkGuide(source) {
  try {
    return patchGuide(source) === source
      ? { ok: true, problem: '' }
      : { ok: false, problem: 'The guide is missing the performance patch, or it is out of date. Run `npm run patch:guide` in tools/catalog-build and commit the result.' };
  } catch (error) {
    return { ok: false, problem: error.message };
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const source = readFileSync(guidePath, 'utf8');
  if (process.argv.includes('--check')) {
    const result = checkGuide(source);
    if (!result.ok) {
      console.error(result.problem);
      process.exitCode = 1;
    } else {
      console.log('The guide has the current performance patch.');
    }
  } else {
    const patched = patchGuide(source);
    if (patched === source) console.log('The guide already has the current performance patch.');
    else {
      writeFileSync(guidePath, patched);
      console.log('Added the performance patch to the guide.');
    }
  }
}
